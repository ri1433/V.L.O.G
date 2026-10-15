import { randomUUID } from "node:crypto";

import { expect, test, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import type { Database } from "../../src/lib/db/database.types";
import { appOrigin, localIntegrationConfig, mailOrigin } from "./config";

// These are public test fixtures for disposable local accounts, not credentials
// for any existing account. Never use integration accounts with real content.
export const originalPassword = "Local-only-example-password-42".repeat(3).slice(0, 72);
export const replacementPassword = "Replacement-example-password-73";
export const rejectedPassword = "Cross-origin-example-password-61";

export function syntheticEmail() {
  return `vlog-integration-${randomUUID()}@example.test`;
}

export function check(condition: unknown, label: string): asserts condition {
  if (!condition) {
    test.info().annotations.push({ type: "integration-failure", description: label });
    throw new Error(`Integration check failed: ${label}`);
  }
}

/** Discard raw Playwright/provider errors before automatic failure artifacts. */
export async function stage<T>(label: string, operation: () => Promise<T>): Promise<T> {
  test.info().annotations.push({ type: "integration-stage", description: label });
  try {
    return await operation();
  } catch {
    throw new Error(`Integration check failed: ${label}`);
  }
}

export async function authPost(request: APIRequestContext, action: string, data: Record<string, string>, origin = appOrigin) {
  return request.post(`${appOrigin}/api/auth/${action}`, {
    headers: { Origin: origin, "Sec-Fetch-Site": origin === appOrigin ? "same-origin" : "cross-site" },
    data,
    timeout: 15_000,
    maxRedirects: 0,
  });
}

export async function sessionId(context: BrowserContext) {
  const response = await context.request.get(`${appOrigin}/api/session`, { timeout: 15_000 });
  check(response.status() === 200, "verified session is available");
  check(response.headers()["cache-control"]?.includes("no-store"), "session response cannot be cached");
  const body: unknown = await response.json();
  check(body !== null && typeof body === "object" && "user" in body, "session response shape");
  const user = body.user;
  check(user !== null && typeof user === "object" && "id" in user && typeof user.id === "string", "session identity shape");
  check(/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(user.id), "verified UUID identity");
  check(Object.keys(body).length === 1 && Object.keys(user).length === 1, "session exposes only an identifier");
  return user.id;
}

export async function assertAnonymous(context: BrowserContext) {
  const response = await context.request.get(`${appOrigin}/api/session`, { timeout: 15_000 });
  check(response.status() === 401, "anonymous session is denied");
  const body: unknown = await response.json();
  check(body !== null && typeof body === "object" && !("user" in body), "denial exposes no identity");
  const cookies = await context.cookies(appOrigin);
  check(!cookies.some((cookie) => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name)), "session cookies were removed");
}

export async function assertPrivateCookies(context: BrowserContext, page: Page) {
  const cookies = (await context.cookies(appOrigin)).filter((cookie) => /^sb-.+-auth-token(?:\.\d+)?$/.test(cookie.name));
  check(cookies.length > 0, "authentication set session cookies");
  check(cookies.every((cookie) => cookie.httpOnly && cookie.sameSite === "Lax" && cookie.path === "/"), "session cookies have safe flags");
  const exposed = await page.evaluate(() => document.cookie.split(";").some((entry) => /^\s*sb-.+-auth-token(?:\.\d+)?=/.test(entry)));
  check(!exposed, "browser JavaScript cannot read session cookies");
}

export async function signup(page: Page, email: string, password = originalPassword) {
  check(email.endsWith("@example.test"), "only synthetic recipients are allowed");
  await page.goto("/sign-up");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("If your email can be registered, a confirmation link is on its way. Open it in this browser to continue.");
  await assertAnonymous(page.context());
}

export async function signin(page: Page, email: string, password: string, succeeds: boolean) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  if (succeeds) {
    await expect(page).toHaveURL(`${appOrigin}/account`);
    await expect(page.getByRole("heading", { name: "Your account.", exact: true })).toBeVisible();
  } else {
    await expect(page.getByRole("main").getByRole("alert")).toHaveText("Check your email and password. Confirm your email before signing in.");
    await assertAnonymous(page.context());
  }
}

export async function signout(page: Page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(`${appOrigin}/sign-in`);
  await assertAnonymous(page.context());
}

type MailListing = { messages?: Array<{ ID: string; To?: Array<{ Address?: string }> }> };
type CapturedMessage = { HTML?: string; Text?: string };

async function captureJson(path: string): Promise<unknown> {
  const response = await fetch(`${mailOrigin}${path}`, { signal: AbortSignal.timeout(5_000), redirect: "error" });
  check(response.ok, "local mail capture is available");
  return response.json();
}

/** Parse links privately and reject any destination outside this local stack. */
function verificationLink(message: CapturedMessage, kind: "signup" | "recovery") {
  const content = `${message.HTML ?? ""}\n${message.Text ?? ""}`;
  const links = content.match(/https?:\/\/[^\s<>"']+/g) ?? [];
  for (const value of links) {
    let url: URL;
    try {
      url = new URL(value.replaceAll("&amp;", "&"));
    } catch {
      continue;
    }
    if (url.pathname !== "/auth/v1/verify" || url.searchParams.get("type") !== kind) continue;
    check(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.port === "54321", "verification link uses local Auth");
    check(!url.username && !url.password && !url.hash, "verification link has no alternate authority");
    const destination = new URL(url.searchParams.get("redirect_to") ?? "");
    check(destination.origin === appOrigin && destination.pathname === "/auth/callback" &&
      !destination.username && !destination.password && !destination.hash,
    "verification returns to the integration application");
    check([...destination.searchParams.keys()].every((key) => key === "sb_flow_id") &&
      destination.searchParams.getAll("sb_flow_id").length === 1 &&
      /^[a-f0-9]{32}$/.test(destination.searchParams.get("sb_flow_id") ?? ""),
    "verification uses a scoped PKCE flow");
    check(Boolean(url.searchParams.get("token") || url.searchParams.get("token_hash")), "verification link includes a token");
    return url.href;
  }
  return null;
}

export async function capturedLink(email: string, kind: "signup" | "recovery") {
  check(email.endsWith("@example.test"), "mail lookup uses only a synthetic recipient");
  const deadline = Date.now() + 60_000;
  do {
    const listing = await captureJson("/api/v1/messages?limit=100") as MailListing;
    check(Array.isArray(listing.messages), "mail listing shape");
    for (const entry of listing.messages) {
      if (!entry.To?.some((recipient) => recipient.Address?.toLowerCase() === email)) continue;
      check(typeof entry.ID === "string" && /^[a-zA-Z0-9-]+$/.test(entry.ID), "mail identifier shape");
      const message = await captureJson(`/api/v1/message/${entry.ID}`) as CapturedMessage;
      const link = verificationLink(message, kind);
      if (link) return link;
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  } while (Date.now() < deadline);
  throw new Error("The local capture did not receive the required email within 60 seconds.");
}

/** Navigation runs in the browser that requested the email, retaining PKCE. */
export async function consumeEmail(page: Page, email: string, kind: "signup" | "recovery") {
  const link = await capturedLink(email, kind);
  let callback = "";
  const observe = (request: { url(): string }) => {
    const url = new URL(request.url());
    if (url.origin === appOrigin && url.pathname === "/auth/callback" && url.searchParams.has("code")) callback = url.href;
  };
  page.on("request", observe);
  try {
    await page.goto(link);
    const expectedPath = kind === "recovery" ? "/reset-password" : "/account";
    const actual = new URL(page.url());
    if (["/account", "/reset-password", "/auth/error", "/sign-in"].includes(actual.pathname)) {
      test.info().annotations.push({ type: "integration-stage", description: `${kind} callback reached ${actual.pathname}` });
    }
    check(actual.origin === appOrigin && actual.pathname === expectedPath, "email callback reaches its expected authenticated page");
    check(Boolean(callback), "verification used a PKCE callback");
    return callback;
  } finally {
    page.off("request", observe);
  }
}

export function anonymousDatabaseClient() {
  const { apiOrigin, publishableKey } = localIntegrationConfig();
  return createClient<Database>(apiOrigin, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function authenticatedDatabaseClient(email: string, password: string) {
  const client = anonymousDatabaseClient();
  const result = await client.auth.signInWithPassword({ email, password });
  check(result.error === null && result.data.user?.email_confirmed_at, "real provider verified the database test account");
  return { client, userId: result.data.user.id };
}
