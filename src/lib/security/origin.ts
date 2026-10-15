import "server-only";

import { requireAppOrigin } from "@/lib/config/app";
import { ApiError } from "@/lib/http/errors";

export function requireSameOrigin(request: Request): string {
  const origin = requireAppOrigin();
  if (request.headers.get("origin") !== origin) throw new ApiError("FORBIDDEN");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new ApiError("FORBIDDEN");
  }
  return origin;
}
