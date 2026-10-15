import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAuthenticatedUser } from "@/lib/auth/require-authenticated-user";
import { ConfigurationError } from "@/lib/config/supabase";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createClient,
}));

const verifiedId = "12345678-1234-4234-8234-123456789012";

describe("server authentication boundary", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.createClient.mockResolvedValue({
      auth: { getUser: mocks.getUser, getSession: mocks.getSession },
    });
  });

  it("returns only the provider-verified identity, excluding profile and metadata", async () => {
    mocks.getUser.mockResolvedValue({
      data: {
        user: {
          id: verifiedId,
          email_confirmed_at: "2026-10-09T00:00:00Z",
          email: "private@example.test",
          user_metadata: { id: "attacker-controlled-id", role: "admin" },
        },
      },
      error: null,
    });

    await expect(requireAuthenticatedUser()).resolves.toEqual({ id: verifiedId });
    expect(mocks.getUser).toHaveBeenCalledOnce();
    expect(mocks.getUser).toHaveBeenCalledWith();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("rejects a local session when the provider does not verify its user", async () => {
    mocks.getSession.mockResolvedValue({
      data: { session: { user: { id: verifiedId } } },
      error: null,
    });
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });

    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
    });
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("rejects an unverified email even when the provider returns an identity", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: verifiedId, email_confirmed_at: null } }, error: null });
    await expect(requireAuthenticatedUser()).rejects.toMatchObject({ code: "UNAUTHENTICATED", status: 401 });
  });

  it.each([
    { status: 400, code: "refresh_token_not_found" },
    { status: 401, code: "bad_jwt" },
    { status: 403, code: "session_expired" },
  ])("rejects invalid or expired credentials case %#", async (error) => {
    mocks.getUser.mockResolvedValue({
      data: { user: { id: verifiedId } },
      error: { ...error, message: "sensitive provider error" },
    });

    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      code: "UNAUTHENTICATED",
      status: 401,
      message: "Sign in to continue.",
    });
  });

  it.each([{ status: 503 }, { status: 429 }, { status: 0 }])(
    "fails closed on provider outage case %#",
    async (error) => {
      mocks.getUser.mockResolvedValue({ data: { user: null }, error });
      await expect(requireAuthenticatedUser()).rejects.toMatchObject({
        code: "SERVICE_UNAVAILABLE",
        status: 503,
      });
    },
  );

  it("fails closed when configuration is unavailable", async () => {
    mocks.createClient.mockRejectedValue(new ConfigurationError());
    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      status: 503,
    });
    expect(mocks.getUser).not.toHaveBeenCalled();
  });

  it("does not expose network exception details", async () => {
    mocks.getUser.mockRejectedValue(new Error("token=private-user-token"));
    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: "Authentication is not available. Please try again later.",
    });
  });

  it("fails closed on a malformed identity from the provider", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "" } }, error: null });
    await expect(requireAuthenticatedUser()).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      status: 503,
    });
  });
});
