import { z } from "zod";

type AuthAction = "sign-in" | "sign-up" | "forgot-password" | "reset-password" | "sign-out";

const redirectResponse = z.object({
  ok: z.literal(true),
  // A response can never send the browser to an arbitrary destination.
  redirectTo: z.enum(["/account", "/sign-in"]),
});
const messageResponse = z.object({ ok: z.literal(true), message: z.string().min(1).max(500) });
const errorResponse = z.object({
  error: z.object({ code: z.string().min(1).max(64), message: z.string().min(1).max(500) }),
});

type AuthResult =
  | { ok: true; redirectTo: "/account" | "/sign-in" }
  | { ok: true; message: string }
  | { ok: false; message: string };

/** Credentials travel only to the same-origin API and are never persisted here. */
export async function submitAuth(action: AuthAction, fields: Record<string, string>): Promise<AuthResult> {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(fields),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return { ok: false, message: "We couldn’t confirm the result. Check your connection and try again." };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, message: "We couldn’t confirm the result. Please try again." };
  }

  if (!response.ok) {
    const error = errorResponse.safeParse(body);
    return {
      ok: false,
      message: error.success
        ? error.data.error.code === "SERVICE_UNAVAILABLE"
          ? "Account access is unavailable right now. Please try again later."
          : error.data.error.message
        : "We couldn’t complete your request. Please try again.",
    };
  }

  if (action === "sign-up" || action === "forgot-password") {
    const result = messageResponse.safeParse(body);
    if (result.success) return result.data;
  } else {
    const result = redirectResponse.safeParse(body);
    const expectedDestination = action === "sign-out" ? "/sign-in" : "/account";
    if (result.success && result.data.redirectTo === expectedDestination) return result.data;
  }

  return { ok: false, message: "We couldn’t confirm the result. Please try again." };
}
