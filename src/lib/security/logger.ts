import "server-only";

import type { ApiErrorCode } from "@/lib/http/errors";

/** Allowlisted fields only: never pass requests, provider errors, or user content. */
export function logSessionFailure(
  code: ApiErrorCode,
  status: number,
  requestId: string,
): void {
  console.error(
    JSON.stringify({
      level: "error",
      event: "session_request_failed",
      code,
      status,
      requestId,
    }),
  );
}
