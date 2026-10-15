import "server-only";

import type { AuthError } from "@supabase/supabase-js";
import { z } from "zod";

import { callProvider, ensureOwnProfile, verifiedAccountId } from "@/lib/auth/profile";
import { recentlyRequestedRecovery, rememberRecoveryRequest } from "@/lib/auth/recovery-cooldown";
import { forgotPasswordSchema, resetPasswordSchema, signInSchema, signOutSchema, signUpSchema } from "@/lib/auth/schemas";
import { ApiError } from "@/lib/http/errors";
import { privateJson, sessionErrorResponse } from "@/lib/http/responses";
import { requireSameOrigin } from "@/lib/security/origin";
import { readAuthJson } from "@/lib/security/request-body";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthAction = "sign-in" | "sign-up" | "forgot-password" | "reset-password" | "sign-out";
const recoveryReply = { ok: true, message: "If an account matches that email, a reset link is on its way. Open it in this browser to continue." };

function validate<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) throw new ApiError("INVALID_INPUT");
  return result.data;
}

function handleProviderError(error: AuthError | null, enumerationSafe = false, changingPassword = false): void {
  if (!error) return;
  // This per-address limit is reached only after GoTrue finds a real account.
  // Preserve provider enforcement while returning the same public response.
  if (enumerationSafe && error.code === "over_email_send_rate_limit") return;
  if (error.status === 429) throw new ApiError("RATE_LIMITED");
  if (["signup_disabled", "email_provider_disabled"].includes(error.code ?? "")) {
    throw new ApiError("SERVICE_UNAVAILABLE");
  }
  if ((enumerationSafe || changingPassword) && error.code === "weak_password") {
    throw new ApiError("PASSWORD_REJECTED");
  }
  if (changingPassword && error.code === "same_password") throw new ApiError("PASSWORD_REJECTED");
  if ((enumerationSafe || changingPassword) && error.code === "validation_failed") {
    throw new ApiError("INVALID_INPUT");
  }
  if ([400, 401, 403, 422].includes(error.status ?? 0)) {
    if (enumerationSafe) return;
    throw new ApiError("INVALID_CREDENTIALS");
  }
  throw new ApiError("SERVICE_UNAVAILABLE");
}

export async function handleAuthPost(request: Request, action: AuthAction): Promise<Response> {
  try {
    const origin = requireSameOrigin(request);
    const body = await readAuthJson(request);
    // Validate before creating the provider client or changing session cookies.
    const schemas = { "sign-in": signInSchema, "sign-up": signUpSchema, "forgot-password": forgotPasswordSchema, "reset-password": resetPasswordSchema, "sign-out": signOutSchema };
    validate(schemas[action], body);
    if (action === "forgot-password") {
      const { email } = validate(forgotPasswordSchema, body);
      if (await recentlyRequestedRecovery(email)) return privateJson(recoveryReply);
    }
    const client = await callProvider(() => createSupabaseServerClient());

    switch (action) {
      case "sign-in": {
        const input = validate(signInSchema, body);
        const { error } = await callProvider(() => client.auth.signInWithPassword(input));
        handleProviderError(error);
        await ensureOwnProfile(client);
        return privateJson({ ok: true, redirectTo: "/account" });
      }
      case "sign-up": {
        const { email, password } = validate(signUpSchema, body);
        const { data, error } = await callProvider(() => client.auth.signUp({
          email, password, options: { emailRedirectTo: `${origin}/auth/callback` },
        }));
        handleProviderError(error, true);
        // Registration always leads to email verification. A misconfigured
        // auto-confirm provider must not leave an unexpected active session.
        if (data.session) {
          const result = await callProvider(() => client.auth.signOut({ scope: "local" }));
          handleProviderError(result.error);
        }
        return privateJson({ ok: true, message: "If your email can be registered, a confirmation link is on its way. Open it in this browser to continue." });
      }
      case "forgot-password": {
        const { email } = validate(forgotPasswordSchema, body);
        const { error } = await callProvider(() => client.auth.resetPasswordForEmail(email, {
          redirectTo: `${origin}/auth/callback`,
        }));
        handleProviderError(error, true);
        await rememberRecoveryRequest(email);
        return privateJson(recoveryReply);
      }
      case "reset-password": {
        const { password } = validate(resetPasswordSchema, body);
        // Standard Supabase self-service password update: any verified session
        // can update its own password, including one created by recovery PKCE.
        // This is not a claim of recent email recovery or password reauthentication.
        await verifiedAccountId(client);
        const { error } = await callProvider(() => client.auth.updateUser({ password }));
        handleProviderError(error, false, true);
        return privateJson({ ok: true, redirectTo: "/account" });
      }
      case "sign-out": {
        const { error } = await callProvider(() => client.auth.signOut({ scope: "local" }));
        handleProviderError(error);
        return privateJson({ ok: true, redirectTo: "/sign-in" });
      }
    }
  } catch (error) {
    const response = sessionErrorResponse(error);
    // Auth applies shared provider limits. Do not invent an in-memory limiter
    // or forward untrusted provider headers; the SDK exposes no Retry-After.
    if (error instanceof ApiError && error.code === "RATE_LIMITED") response.headers.set("Retry-After", "60");
    return response;
  }
}
