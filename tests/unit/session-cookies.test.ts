import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";

import { createSupabaseServerClient } from "@/lib/supabase/server";

const mocks = vi.hoisted(() => ({ getAll: vi.fn(), set: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn(() => ({})) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => mocks) }));

describe("server-only session cookies", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_configuration_key");
    vi.stubEnv("APP_ORIGIN", "https://vlog.example.test");
    mocks.getAll.mockReturnValue([{ name: "test-session", value: "synthetic-session" }]);
  });
  afterEach(() => vi.unstubAllEnvs());

  function options() {
    return vi.mocked(createServerClient).mock.calls.at(-1)![2];
  }

  it("uses HTTP-only, HTTPS-secure, same-site cookies without browser token access", async () => {
    await createSupabaseServerClient();
    expect(options().cookieOptions).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    expect(await options().cookies.getAll()).toEqual([{ name: "test-session", value: "synthetic-session" }]);
    await options().cookies.setAll!([{ name: "test-session", value: "refreshed", options: { httpOnly: true, secure: true } }], {});
    expect(mocks.set).toHaveBeenCalledWith("test-session", "refreshed", { httpOnly: true, secure: true });
  });

  it("supports insecure transport only for a configured loopback origin", async () => {
    vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
    await createSupabaseServerClient();
    expect(options().cookieOptions).toMatchObject({ httpOnly: true, secure: false });
    vi.stubEnv("APP_ORIGIN", "http://vlog.example.test");
    await expect(createSupabaseServerClient()).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("fails closed instead of losing cookie writes during Server Component rendering", async () => {
    await createSupabaseServerClient({ readOnly: true });
    expect(() => options().cookies.setAll!([{ name: "test-session", value: "changed", options: {} }], {}))
      .toThrow("Session cookies require refresh before rendering.");
    expect(mocks.set).not.toHaveBeenCalled();
  });

  it("constructs a different client for every request", async () => {
    await createSupabaseServerClient();
    await createSupabaseServerClient();
    expect(createServerClient).toHaveBeenCalledTimes(2);
  });
});
