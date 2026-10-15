import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { NextRequest } from "next/server";

import { proxy } from "@/proxy";

const mocks = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: vi.fn(() => ({ auth: { getUser: mocks.getUser } })) }));

describe("session refresh proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_configuration_key");
    vi.stubEnv("APP_ORIGIN", "https://vlog.example.test");
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("forwards refreshed cookies to rendering and retains all response updates and cache headers", async () => {
    mocks.getUser.mockImplementation(async () => {
      const options = vi.mocked(createServerClient).mock.calls[0][2];
      await options.cookies.setAll!([
        { name: "session", value: "new-test-value", options: { httpOnly: true, secure: true, sameSite: "lax" } },
        { name: "old-chunk", value: "", options: { maxAge: 0 } },
      ], { "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0", Expires: "0" });
      await options.cookies.setAll!([{ name: "pkce", value: "", options: { maxAge: 0 } }], {});
      return { data: { user: null }, error: null };
    });
    const request = new NextRequest("https://vlog.example.test/account");
    const response = await proxy(request);
    expect(request.cookies.get("session")?.value).toBe("new-test-value");
    expect(response.cookies.get("session")).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax" });
    expect(response.cookies.get("old-chunk")?.maxAge).toBe(0);
    expect(response.cookies.get("pkce")?.maxAge).toBe(0);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("Expires")).toBe("0");
    expect(response.headers.get("Vary")).toContain("Cookie");
  });

  it("does not authenticate or invent a user when backend configuration is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const response = await proxy(new NextRequest("https://vlog.example.test/account"));
    expect(createServerClient).not.toHaveBeenCalled();
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });

  it("leaves final authorization to the page and never logs provider failures", async () => {
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.getUser.mockRejectedValue(new Error("private provider value"));
    const response = await proxy(new NextRequest("https://vlog.example.test/account"));
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(errorLog).not.toHaveBeenCalled();
  });
});
