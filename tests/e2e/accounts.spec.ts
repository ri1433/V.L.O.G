import { expect, test } from "@playwright/test";

test("account navigation is accessible on a narrow screen and by keyboard", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page).toHaveURL("/sign-in");
  await expect(page).toHaveTitle("Sign in · VLOG");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back.");
  await expect(page.getByLabel("Email address")).toHaveAttribute("autocomplete", "email");
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("autocomplete", "current-password");
  await expect(page.getByRole("form", { name: "Sign in", exact: true })).toHaveAttribute("method", "post");

  await page.goto("/sign-in");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email address")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Password", { exact: true })).toBeFocused();

  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL("/sign-up");
  await expect(page.getByLabel("Confirm password")).toHaveAttribute("autocomplete", "new-password");
  await expect(page.getByText("Try a test recording on this device", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  for (const control of await page.getByRole("main").locator("input, button, a").all()) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(48);
  }

  await page.getByRole("link", { name: "Back to sign in" }).click();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page).toHaveURL("/forgot-password");
  await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
});

test("signup validates email, password length, and confirmation before sending credentials", async ({ page }) => {
  const authRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/auth/")) authRequests.push(request.url());
  });
  await page.goto("/sign-up");
  await page.getByLabel("Email address").fill("invalid");
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByLabel("Confirm password").fill("different");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByLabel("Email address")).toBeFocused();
  await expect(page.getByLabel("Email address")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Email address")).toHaveAccessibleDescription("Enter a valid email address.");
  await expect(page.getByText("Use at least 12 characters for your password.")).toBeVisible();
  await expect(page.getByText("Enter the same password again.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Please check the fields below.");
  expect(authRequests).toEqual([]);
});

test("sign in accepts an existing shorter password and honestly reports unavailable account access", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("synthetic@example.test");
  await page.getByLabel("Password", { exact: true }).fill("oldpass");
  const responsePromise = page.waitForResponse("**/api/auth/sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(503);
  expect(response.headers()["cache-control"]).toContain("no-store");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Account access is unavailable right now. Please try again later.");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await expect(page).toHaveURL("/sign-in");
});

test("signup and recovery do not claim an email was sent when account access is unavailable", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Email address").fill("synthetic@example.test");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-test-password");
  await page.getByLabel("Confirm password").fill("synthetic-test-password");
  const signupResponse = page.waitForResponse("**/api/auth/sign-up");
  await page.getByRole("button", { name: "Create account" }).click();
  expect((await signupResponse).status()).toBe(503);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Account access is unavailable");
  await expect(page.getByRole("status")).toBeEmpty();

  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill("synthetic@example.test");
  const recoveryResponse = page.waitForResponse("**/api/auth/forgot-password");
  await page.getByRole("button", { name: "Send reset link" }).click();
  expect((await recoveryResponse).status()).toBe(503);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Account access is unavailable");
  await expect(page.getByRole("status")).toBeEmpty();
});

test("account and password pages fail closed without account configuration", async ({ page }) => {
  for (const route of ["/account", "/account/record", "/reset-password"]) {
    await page.goto(route);
    await expect(page).toHaveURL("/auth/error?reason=unavailable");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Please try again later.");
    await expect(page.getByText("You’re signed in to VLOG.")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save new password" })).toHaveCount(0);
  }
});

test("an unusable email link offers a clear recovery route without reflecting query input", async ({ page }) => {
  await page.goto("/auth/error?reason=arbitrary-secret-value");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Let’s try another link.");
  await expect(page.getByText("arbitrary-secret-value")).toHaveCount(0);
  await page.getByRole("link", { name: "Request a new reset link" }).click();
  await expect(page).toHaveURL("/forgot-password");
});

test("simulated connection failure and an unsafe response remain recoverable errors", async ({ page }) => {
  await page.route("**/api/auth/sign-in", (route) => route.abort("failed"));
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("synthetic@example.test");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Check your connection and try again.");
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();

  await page.unroute("**/api/auth/sign-in");
  await page.route("**/api/auth/sign-in", (route) => route.fulfill({
    json: { ok: true, redirectTo: "https://example.invalid/steal-session" },
  }));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("We couldn’t confirm the result. Please try again.");
  await expect(page).toHaveURL("/sign-in");
});

test("pending submissions disable controls and announce progress", async ({ page }) => {
  let finishRequest: (() => void) | undefined;
  const pendingResponse = new Promise<void>((resolve) => { finishRequest = resolve; });
  await page.route("**/api/auth/sign-in", async (route) => {
    await pendingResponse;
    await route.fulfill({
      status: 503,
      json: { error: { code: "SERVICE_UNAVAILABLE", message: "Account access is unavailable." } },
    });
  });
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill("synthetic@example.test");
  await page.getByLabel("Password", { exact: true }).fill("synthetic-test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Please wait…" })).toBeDisabled();
  await expect(page.getByLabel("Email address")).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Please wait while we complete your request.");
  finishRequest?.();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Account access is unavailable");
});
