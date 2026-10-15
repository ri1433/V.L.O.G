import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as forgotPassword } from "@/app/api/auth/forgot-password/route";
import { POST as resetPassword } from "@/app/api/auth/reset-password/route";
import { POST as signIn } from "@/app/api/auth/sign-in/route";
import { POST as signOut } from "@/app/api/auth/sign-out/route";
import { POST as signUp } from "@/app/api/auth/sign-up/route";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(), getUser: vi.fn(), signInWithPassword: vi.fn(), signUp: vi.fn(),
  resetPasswordForEmail: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), from: vi.fn(), upsert: vi.fn(),
  recentRecovery: vi.fn(), rememberRecovery: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createClient }));
vi.mock("@/lib/auth/recovery-cooldown", () => ({ recentlyRequestedRecovery: mocks.recentRecovery, rememberRecoveryRequest: mocks.rememberRecovery }));

const origin = "https://vlog.example";
const id = "12345678-1234-4234-8234-123456789012";
const email = "person@example.test";
const password = "a sufficiently long password";
const credentials = { email, password };

function request(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`${origin}/api/auth/test`, {
    method: "POST", headers: { origin, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("account POST routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("APP_ORIGIN", origin);
    mocks.recentRecovery.mockResolvedValue(false);
    mocks.rememberRecovery.mockResolvedValue(undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.createClient.mockResolvedValue({ auth: {
      getUser: mocks.getUser, signInWithPassword: mocks.signInWithPassword, signUp: mocks.signUp,
      resetPasswordForEmail: mocks.resetPasswordForEmail, updateUser: mocks.updateUser, signOut: mocks.signOut,
    }, from: mocks.from });
    mocks.getUser.mockResolvedValue({ data: { user: { id, email_confirmed_at: "2026-10-09T00:00:00Z", user_metadata: { id: "victim", role: "admin" } } }, error: null });
    mocks.signInWithPassword.mockResolvedValue({ data: {}, error: null });
    mocks.signUp.mockResolvedValue({ data: { session: null, user: null }, error: null });
    mocks.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    mocks.updateUser.mockResolvedValue({ data: {}, error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.from.mockReturnValue({ upsert: mocks.upsert });
    mocks.upsert.mockResolvedValue({ error: null });
  });

  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  const handlers = [signIn, signUp, forgotPassword, resetPassword, signOut];
  it("keeps a browser retry from replacing a pending recovery verifier", async () => {
    const first = await forgotPassword(request({ email }));
    expect(mocks.rememberRecovery).toHaveBeenCalledWith(email);
    mocks.createClient.mockClear();
    mocks.resetPasswordForEmail.mockClear();
    mocks.recentRecovery.mockResolvedValue(true);
    const retry = await forgotPassword(request({ email }));
    expect(retry.status).toBe(first.status);
    expect(await retry.json()).toEqual(await first.json());
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.resetPasswordForEmail).not.toHaveBeenCalled();
  });
  it.each(handlers)("rejects missing or foreign Origin before any SDK operation %#", async (handler) => {
    for (const supplied of ["", "null", "https://attacker.example", `${origin}/`, `${origin}, https://attacker.example`]) {
      const response = await handler(request({}, { origin: supplied }));
      expect(response.status).toBe(403);
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("does not trust a spoofed Host or forwarded header", async () => {
    const response = await signIn(request(credentials, {
      origin: "https://attacker.example", host: "attacker.example", "x-forwarded-host": "attacker.example",
    }));
    expect(response.status).toBe(403);
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });

  it("rejects cross-site Fetch Metadata even with the expected Origin", async () => {
    expect((await signOut(request({}, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("fails closed on missing canonical configuration", async () => {
    vi.stubEnv("APP_ORIGIN", "");
    const response = await signIn(request(credentials));
    expect(response.status).toBe(503);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("rejects malformed JSON, forms, and oversized input before the provider", async () => {
    const malformed = new Request(`${origin}/api/auth/sign-in`, {
      method: "POST", headers: { origin, "content-type": "application/json" }, body: "{invalid",
    });
    expect((await signIn(malformed)).status).toBe(400);
    expect((await signIn(request(credentials, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await signIn(request({ ...credentials, password: "x".repeat(9000) }))).status).toBe(413);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  it("creates only the verified user's profile without overwriting existing data", async () => {
    const first = await signIn(request(credentials));
    const second = await signIn(request(credentials));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, redirectTo: "/account" });
    expect(mocks.signInWithPassword).toHaveBeenCalledWith(credentials);
    expect(mocks.from).toHaveBeenCalledWith("profiles");
    expect(mocks.upsert).toHaveBeenNthCalledWith(1, { user_id: id }, { onConflict: "user_id", ignoreDuplicates: true });
    expect(mocks.upsert).toHaveBeenNthCalledWith(2, { user_id: id }, { onConflict: "user_id", ignoreDuplicates: true });
    expect(first.headers.get("x-request-id")).not.toBe(second.headers.get("x-request-id"));
    expect(first.headers.get("cache-control")).toContain("no-store");
  });

  it("requires verified email and does not accept identities from sign-in payloads", async () => {
    mocks.signInWithPassword.mockResolvedValue({ data: { user: { id, email_confirmed_at: "confirmed" } }, error: null });
    mocks.getUser.mockResolvedValue({ data: { user: { id, email_confirmed_at: null } }, error: null });
    expect((await signIn(request(credentials))).status).toBe(401);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403, 422])("returns a generic credential failure for provider status %i", async (status) => {
    mocks.signInWithPassword.mockResolvedValue({ error: { status, message: `${email} exists; password=${password}` } });
    const response = await signIn(request(credentials));
    expect(response.status).toBe(401);
    const text = await response.text();
    expect(text).toContain("INVALID_CREDENTIALS");
    expect(text).not.toContain(email);
    expect(text).not.toContain(password);
  });

  it("preserves managed provider throttling without leaking its response", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { status: 429, message: `email=${email}` } });
    const response = await signIn(request(credentials));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(await response.text()).not.toContain(email);
  });

  it.each(["signup", "recovery"])("keeps %s responses enumeration-resistant", async (kind) => {
    const handler = kind === "signup" ? signUp : forgotPassword;
    const operation = kind === "signup" ? mocks.signUp : mocks.resetPasswordForEmail;
    const body = kind === "signup" ? { ...credentials, confirmPassword: password } : { email };
    const success = await handler(request(body));
    operation.mockResolvedValue({ data: { session: null }, error: { status: 400, message: "This account already exists" } });
    const unavailable = await handler(request(body));
    expect(unavailable.status).toBe(success.status);
    expect(await unavailable.json()).toEqual(await success.json());
  });

  it.each(["signup", "recovery"])("does not expose an account-specific email throttle in %s", async (kind) => {
    const handler = kind === "signup" ? signUp : forgotPassword;
    const operation = kind === "signup" ? mocks.signUp : mocks.resetPasswordForEmail;
    const body = kind === "signup" ? { ...credentials, confirmPassword: password } : { email };
    const normal = await handler(request(body));
    operation.mockResolvedValue({ data: { session: null }, error: { status: 429, code: "over_email_send_rate_limit" } });
    const throttled = await handler(request(body));
    expect(throttled.status).toBe(normal.status);
    expect(await throttled.json()).toEqual(await normal.json());
    expect(throttled.headers.has("retry-after")).toBe(false);
  });

  it.each([
    ["weak_password", 400, "PASSWORD_REJECTED"],
    ["validation_failed", 400, "INVALID_INPUT"],
    ["signup_disabled", 503, "SERVICE_UNAVAILABLE"],
    ["email_provider_disabled", 503, "SERVICE_UNAVAILABLE"],
    ["over_request_rate_limit", 429, "RATE_LIMITED"],
  ] as const)("reports account-independent signup failure %s safely", async (code, status, expectedCode) => {
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: { status: code === "over_request_rate_limit" ? 429 : 400, code, message: "sensitive provider detail" } });
    const response = await signUp(request({ ...credentials, confirmPassword: password }));
    expect(response.status).toBe(status);
    const body = await response.text();
    expect(body).toContain(expectedCode);
    expect(body).not.toContain("sensitive provider detail");
  });

  it("gives a safe password validation error for an unchanged password", async () => {
    mocks.updateUser.mockResolvedValue({ error: { status: 422, code: "same_password" } });
    const response = await resetPassword(request({ password, confirmPassword: password }));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("PASSWORD_REJECTED");
  });

  it("uses canonical verification/recovery destinations and never sends confirmation or metadata", async () => {
    await signUp(request({ ...credentials, confirmPassword: password }, { host: "attacker.example" }));
    await forgotPassword(request({ email }, { "x-forwarded-host": "attacker.example" }));
    expect(mocks.signUp).toHaveBeenCalledWith({ ...credentials, options: { emailRedirectTo: `${origin}/auth/callback` } });
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith(email, { redirectTo: `${origin}/auth/callback` });
  });

  it("clears an unexpected registration session from an auto-confirm provider", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: { access_token: "sensitive" } }, error: null });
    const response = await signUp(request({ ...credentials, confirmPassword: password }));
    expect(response.status).toBe(200);
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(await response.text()).not.toContain("sensitive");
  });

  it("changes only the verified current session's password", async () => {
    const response = await resetPassword(request({ password, confirmPassword: password }));
    expect(response.status).toBe(200);
    expect(mocks.getUser).toHaveBeenCalledExactlyOnceWith();
    expect(mocks.updateUser).toHaveBeenCalledExactlyOnceWith({ password });
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    const forged = await resetPassword(request({ password, confirmPassword: password, userId: "victim" }));
    expect(forged.status).toBe(400);
    expect(mocks.updateUser).toHaveBeenCalledOnce();
  });

  it("rejects expired/revoked sessions before password changes", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: { status: 401 } });
    expect((await resetPassword(request({ password, confirmPassword: password }))).status).toBe(401);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("signs out this session with a fixed destination", async () => {
    const response = await signOut(request({}));
    expect(await response.json()).toEqual({ ok: true, redirectTo: "/sign-in" });
    expect(mocks.signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
  });

  it("redacts provider exceptions and profile errors from responses and logs", async () => {
    const sensitive = `token=private-token email=${email} password=${password}`;
    mocks.signInWithPassword.mockRejectedValueOnce(new Error(sensitive));
    const outage = await signIn(request(credentials));
    expect(outage.status).toBe(503);
    expect(await outage.text()).not.toContain(sensitive);
    mocks.upsert.mockResolvedValue({ error: { message: sensitive } });
    const profileError = await signIn(request(credentials));
    expect(profileError.status).toBe(503);
    expect(await profileError.text()).not.toContain(sensitive);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(sensitive);
  });
});
