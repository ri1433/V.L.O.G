import { expect, test } from "@playwright/test";

test("landing is honest about recording availability and does not request camera access", async ({
  page,
}) => {
  const browserErrors: string[] = [];
  page.on("pageerror", (error) => browserErrors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: () => {
        throw new Error("Unexpected camera or microphone access");
      },
    });
  });
  await page.goto("/");
  await expect(page).toHaveTitle("VLOG — Leave something behind.");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Some momentsdeserve to stay.",
  );
  await expect(
    page.getByRole("link", { name: "Record a story", exact: true }),
  ).toHaveAttribute("href", "/record?camera=1");
  await expect(
    page.getByText("No sign-up needed", { exact: false }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(browserErrors).toEqual([]);
});

test("keyboard users can skip navigation and read the privacy commitments", async ({
  page,
}) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page
    .getByRole("link", { name: "Our promise", exact: false })
    .last()
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Your storybelongs to you.",
  );
  await expect(
    page.getByText("Browser storage isn’t a backup", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Back to VLOG" }).click();
  await expect(page).toHaveURL("/");
});

test("health is live and protected APIs fail closed without backend configuration", async ({
  request,
}) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok" });
  const session = await request.get("/api/session");
  expect(session.status()).toBe(503);
  expect(session.headers()["cache-control"]).toContain("no-store");
  expect(session.headers()["x-content-type-options"]).toBe("nosniff");
  expect(session.headers()["x-frame-options"]).toBe("DENY");
  expect(JSON.stringify(await session.json())).not.toContain("SUPABASE");
});
