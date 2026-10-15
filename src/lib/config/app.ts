import "server-only";

import { ApiError } from "@/lib/http/errors";

const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Canonical application origin; request Host/forwarded headers are never trusted. */
export function requireAppOrigin(value = process.env.APP_ORIGIN): string {
  try {
    if (!value || value.length > 2048) throw new Error();
    const url = new URL(value);
    if (
      url.username || url.password || url.search || url.hash ||
      url.pathname !== "/" ||
      !(url.protocol === "https:" || (url.protocol === "http:" && loopbackHosts.has(url.hostname)))
    ) throw new Error();
    return url.origin;
  } catch {
    // Configuration values may be secrets placed in the wrong setting.
    throw new ApiError("SERVICE_UNAVAILABLE");
  }
}

export const getAppOrigin = requireAppOrigin;
