export const dynamic = "force-dynamic";

/** Liveness only. This does not assert database or authentication readiness. */
export function GET(): Response {
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store", "X-Request-ID": crypto.randomUUID() } },
  );
}
