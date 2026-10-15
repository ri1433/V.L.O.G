import "server-only";

import { asApiError } from "@/lib/http/errors";
import { logSessionFailure } from "@/lib/security/logger";

const privateResponseHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  Pragma: "no-cache",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

export function privateJson(
  body: unknown,
  status = 200,
  requestId = crypto.randomUUID(),
): Response {
  return Response.json(body, {
    status,
    headers: { ...privateResponseHeaders, "X-Request-ID": requestId },
  });
}

export function sessionErrorResponse(error: unknown): Response {
  const safe = asApiError(error);
  const requestId = crypto.randomUUID();
  if (safe.status >= 500) logSessionFailure(safe.code, safe.status, requestId);

  return privateJson(
    { error: { code: safe.code, message: safe.message } },
    safe.status,
    requestId,
  );
}
