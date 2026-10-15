import "server-only";

import { getAppOrigin } from "@/lib/config/app";

/** Account operations run on the server; browser JavaScript never needs tokens. */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: new URL(getAppOrigin()).protocol === "https:",
    path: "/",
  };
}
