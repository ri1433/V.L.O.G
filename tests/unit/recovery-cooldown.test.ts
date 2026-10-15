import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { recentlyRequestedRecovery, rememberRecoveryRequest } from "@/lib/auth/recovery-cooldown";

const mocks = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => mocks) }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_ORIGIN", "https://vlog.example.test");
  mocks.get.mockReturnValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

it("keeps only a digest in a short-lived HTTP-only cookie and matches the same address", async () => {
  await rememberRecoveryRequest("synthetic@example.test");
  const [name, digest, options] = mocks.set.mock.calls[0];
  expect(digest).toMatch(/^[a-f0-9]{64}$/);
  expect(digest).not.toContain("synthetic");
  expect(options).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 60 });
  mocks.get.mockImplementation((key: string) => key === name ? { value: digest } : undefined);
  await expect(recentlyRequestedRecovery("SYNTHETIC@example.test")).resolves.toBe(true);
  await expect(recentlyRequestedRecovery("other@example.test")).resolves.toBe(false);
});

it("permits a new request once the browser has expired its retry cookie", async () => {
  await expect(recentlyRequestedRecovery("synthetic@example.test")).resolves.toBe(false);
});
