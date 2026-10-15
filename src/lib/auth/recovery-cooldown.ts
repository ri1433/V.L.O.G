import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";

import { sessionCookieOptions } from "@/lib/supabase/cookie-options";

const name = "vlog-recovery-request";

function fingerprint(email: string) {
  return createHash("sha256").update(email.toLowerCase()).digest("hex");
}

/**
 * Browser-local retry protection, never authorization or an abuse-rate limit.
 * GoTrue creates a new PKCE flow before checking its 60-second email throttle;
 * repeating a request can therefore invalidate a link that is already in flight.
 * A forged cookie can only suppress that browser's own request, not grant access.
 */
export async function recentlyRequestedRecovery(email: string): Promise<boolean> {
  return (await cookies()).get(name)?.value === fingerprint(email);
}

export async function rememberRecoveryRequest(email: string): Promise<void> {
  (await cookies()).set(name, fingerprint(email), { ...sessionCookieOptions(), maxAge: 60 });
}
