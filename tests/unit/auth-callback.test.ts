import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/auth/callback/route";

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), exchange: vi.fn(), getUser: vi.fn(), from: vi.fn(), upsert: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createClient }));

const origin = "https://vlog.example";
const id = "12345678-1234-4234-8234-123456789012";

describe("email PKCE callback", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("APP_ORIGIN", origin);
    mocks.createClient.mockResolvedValue({ auth: { exchangeCodeForSession: mocks.exchange, getUser: mocks.getUser }, from: mocks.from });
    mocks.exchange.mockResolvedValue({ data: { session: { user: { id: "untrusted-session-id" } }, redirectType: null }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id, email_confirmed_at: "2026-10-09T00:00:00Z" } }, error: null });
    mocks.from.mockReturnValue({ upsert: mocks.upsert });
    mocks.upsert.mockResolvedValue({ error: null });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("exchanges the code and verifies identity before idempotent profile creation", async () => {
    const response = await GET(new Request(`${origin}/auth/callback?code=valid-pkce-code`));
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`${origin}/account`);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(mocks.exchange).toHaveBeenCalledExactlyOnceWith("valid-pkce-code");
    expect(mocks.getUser).toHaveBeenCalledExactlyOnceWith();
    expect(mocks.upsert).toHaveBeenCalledExactlyOnceWith({ user_id: id }, { onConflict: "user_id", ignoreDuplicates: true });
  });

  it("uses SDK recovery flow state only to select the fixed reset destination", async () => {
    mocks.exchange.mockResolvedValue({ data: { session: {}, redirectType: "recovery" }, error: null });
    const response = await GET(new Request("https://attacker.example/auth/callback?code=valid-code", { headers: { host: "attacker.example" } }));
    expect(response.headers.get("location")).toBe(`${origin}/reset-password`);
  });

  it("passes a validated flow selector to the SDK without using it as identity", async () => {
    const flowId = "a".repeat(32);
    const response = await GET(new Request(`${origin}/auth/callback?code=valid-code&sb_flow_id=${flowId}`));
    expect(response.headers.get("location")).toBe(`${origin}/account`);
    expect(mocks.exchange).toHaveBeenCalledExactlyOnceWith("valid-code", { flowId });
    expect(mocks.getUser).toHaveBeenCalledOnce();
  });

  it.each(["?code=abc&sb_flow_id=bad", `?code=abc&sb_flow_id=${"a".repeat(32)}&sb_flow_id=${"b".repeat(32)}`])("rejects an ambiguous or malformed flow selector %#", async (query) => {
    const response = await GET(new Request(`${origin}/auth/callback${query}`));
    expect(response.headers.get("location")).toBe(`${origin}/auth/error`);
    expect(mocks.exchange).not.toHaveBeenCalled();
  });

  it.each(["", "?code=", "?code=abc&code=def", "?code=abc&next=https://attacker.example", "?code=abc&type=recovery", "?token_hash=secret&type=recovery", "?error_description=private-email", "?code=bad%20code"])(
    "rejects missing/unsafe callback input before touching credentials %#", async (query) => {
      const response = await GET(new Request(`${origin}/auth/callback${query}`));
      expect(response.headers.get("location")).toBe(`${origin}/auth/error`);
      expect(mocks.exchange).not.toHaveBeenCalled();
      expect(await response.text()).toBe("");
    },
  );

  it("maps expired, replayed, or missing-verifier links to a fixed error destination", async () => {
    mocks.exchange.mockResolvedValue({ data: { session: null }, error: { status: 400, message: "private-token expired" } });
    const response = await GET(new Request(`${origin}/auth/callback?code=expired-code`));
    expect(response.headers.get("location")).toBe(`${origin}/auth/error`);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("does not accept an exchanged but unverified email identity", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { id, email_confirmed_at: null } }, error: null });
    const response = await GET(new Request(`${origin}/auth/callback?code=valid-code`));
    expect(response.headers.get("location")).toBe("/auth/error");
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("uses a safe relative failure redirect when canonical configuration is absent", async () => {
    vi.stubEnv("APP_ORIGIN", "");
    const response = await GET(new Request("https://attacker.example/auth/callback?code=abc"));
    expect(response.headers.get("location")).toBe("/auth/error");
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
