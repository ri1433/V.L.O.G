import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/api/session/route";
import { ApiError } from "@/lib/http/errors";

const mocks = vi.hoisted(() => ({ requireUser: vi.fn() }));

vi.mock("@/lib/auth/require-authenticated-user", () => ({
  requireAuthenticatedUser: mocks.requireUser,
}));

describe("GET /api/session", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns only the authenticated user ID without permitting caching", async () => {
    const id = "12345678-1234-4234-8234-123456789012";
    mocks.requireUser.mockResolvedValue({ id });

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: { id } });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it.each([
    ["UNAUTHENTICATED", 401],
    ["SERVICE_UNAVAILABLE", 503],
  ] as const)("fails closed with %s", async (code, status) => {
    mocks.requireUser.mockRejectedValue(new ApiError(code));
    const response = await GET();

    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("redacts unexpected errors from both responses and structured logs", async () => {
    const sensitive = "password=hunter2 private-story cookie=session-token";
    mocks.requireUser.mockRejectedValue(new Error(sensitive));

    const response = await GET();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "The request could not be completed.",
      },
    });
    expect(console.error).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalledWith(
      JSON.stringify({
        level: "error",
        event: "session_request_failed",
        code: "INTERNAL_ERROR",
        status: 500,
        requestId: response.headers.get("x-request-id"),
      }),
    );
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(sensitive);
  });

  it("generates a distinct request ID for each response", async () => {
    mocks.requireUser.mockRejectedValue(new ApiError("UNAUTHENTICATED"));

    const first = await GET();
    const second = await GET();

    expect(first.headers.get("x-request-id")).not.toBe(second.headers.get("x-request-id"));
  });
});
