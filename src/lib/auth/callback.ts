import "server-only";

import { z } from "zod";

import { callProvider, ensureOwnProfile } from "@/lib/auth/profile";
import { requireAppOrigin } from "@/lib/config/app";
import { privateJson } from "@/lib/http/responses";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const codeSchema = z.string().min(1).max(2048).regex(/^[A-Za-z0-9_-]+$/);
const flowIdSchema = z.string().regex(/^[a-f0-9]{32}$/);

function redirect(location: string): Response {
  const headers = new Headers(privateJson(null).headers);
  headers.set("Location", location);
  return new Response(null, { status: 303, headers });
}

export async function handleAuthCallback(request: Request): Promise<Response> {
  try {
    const origin = requireAppOrigin();
    const query = new URL(request.url).searchParams;
    const code = codeSchema.safeParse(query.get("code"));
    const flowId = query.has("sb_flow_id") ? flowIdSchema.safeParse(query.get("sb_flow_id")) : undefined;
    // The provider supplies a PKCE code and optional opaque flow selector.
    // The selector locates a verifier; it grants no identity or redirect rights.
    // Never accept a submitted
    // destination, token hash, access token, or caller-selected callback type.
    if (!code.success || query.getAll("code").length !== 1 ||
      (flowId && !flowId.success) || query.getAll("sb_flow_id").length > 1 ||
      [...query.keys()].some((key) => key !== "code" && key !== "sb_flow_id")) {
      return redirect(`${origin}/auth/error`);
    }
    const client = await callProvider(() => createSupabaseServerClient());
    const { data, error } = await callProvider(() => flowId?.success
      ? client.auth.exchangeCodeForSession(code.data, { flowId: flowId.data })
      : client.auth.exchangeCodeForSession(code.data));
    if (error || !data.session) return redirect(`${origin}/auth/error`);
    await ensureOwnProfile(client);
    // redirectType is SDK flow state; it changes only navigation, never access.
    // auth-js exposes redirectType at runtime but its AuthTokenResponse type
    // currently omits it. Narrow the actual value rather than asserting a type.
    const recovery = "redirectType" in data && data.redirectType === "recovery";
    return redirect(`${origin}${recovery ? "/reset-password" : "/account"}`);
  } catch {
    // Relative fallback is fixed and safe even when APP_ORIGIN is unavailable.
    return redirect("/auth/error");
  }
}
