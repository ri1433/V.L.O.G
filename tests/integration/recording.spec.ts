import { devices, expect, test, type Dialog, type Page } from "@playwright/test";

import { consumeEmail, originalPassword, signin, signout, signup, stage, syntheticEmail } from "./helpers";

async function enable(page: Page) {
  await page.getByRole("button", { name: "Enable camera and microphone", exact: true }).click();
  await expect(page.getByRole("button", { name: "Start recording", exact: true })).toBeVisible();
}

async function start(page: Page) {
  await enable(page);
  await page.getByRole("button", { name: "Start recording", exact: true }).click();
  await expect(page.getByRole("button", { name: "Stop and review", exact: true })).toBeVisible();
  await expect.poll(() => page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("vlog-local-recordings-v1");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("Local test storage unavailable."));
    });
    try {
      return await new Promise<number>((resolve) => {
        const request = database.transaction("chunks").objectStore("chunks").count();
        request.onsuccess = () => resolve(request.result);
      });
    } finally { database.close(); }
  })).toBeGreaterThan(0);
}

async function discard(page: Page) {
  await page.getByRole("button", { name: "Discard local draft", exact: true }).click();
  await page.getByRole("button", { name: "Yes, discard recording", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toBeVisible();
}

async function cameraOff(page: Page) {
  expect(await page.evaluate(() => {
    const video = document.querySelector<HTMLVideoElement>('video[aria-label="Camera preview"]');
    return video?.srcObject === null;
  })).toBe(true);
}

for (const mobile of [false, true]) {
  test(`synthetic ${mobile ? "mobile" : "desktop"} recording, interruption, recovery and local isolation`, async ({ browser }) => {
    const context = await browser.newContext(mobile ? { ...devices["Pixel 7"] } : {});
    const page = await context.newPage();
    // Intentional reloads/leave confirmations throughout this recovery suite.
    const allowLeave = (dialog: Dialog) => void dialog.accept();
    page.on("dialog", allowLeave);
    const email = syntheticEmail();
    try {
      await stage("a verified account reaches the recorder without automatically requesting devices", async () => {
        await signup(page, email);
        await consumeEmail(page, email, "signup");
        await page.getByRole("link", { name: "Try the recorder", exact: true }).click();
        await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toBeVisible();
        await cameraOff(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      });
      await stage("real MediaRecorder supports preview, pause, resume, stop, local playback and download", async () => {
        await start(page);
        await page.getByRole("button", { name: "Pause recording", exact: true }).click();
        await expect(page.getByRole("button", { name: "Resume recording", exact: true })).toBeVisible();
        const pausedDuration = await page.getByLabel(/^Recording duration/).getAttribute("aria-label");
        // A clock comparison verifies paused time is excluded from the duration.
        await page.waitForTimeout(1200);
        expect(await page.getByLabel(/^Recording duration/).getAttribute("aria-label")).toBe(pausedDuration);
        await page.getByRole("button", { name: "Resume recording", exact: true }).click();
        await page.getByRole("button", { name: "Stop and review", exact: true }).click();
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await cameraOff(page);
        await expect.poll(() => page.locator('video[aria-label="Review your recording"]').evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2);
        const downloadEvent = page.waitForEvent("download");
        await page.getByRole("link", { name: "Download recording", exact: true }).click();
        const download = await downloadEvent;
        try {
          const stream = await download.createReadStream();
          let bytes = 0;
          for await (const chunk of stream!) bytes += chunk.length;
          expect(bytes).toBeGreaterThan(0);
        } finally { await download.delete(); }
        await page.reload();
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toContainText("Your local draft is ready");
        await cameraOff(page);
      });
      await stage("another tab cannot replace the pending draft and discard requires confirmation", async () => {
        const other = await context.newPage();
        await other.goto("/account/record");
        await expect(other.getByRole("status")).toContainText("open in another tab");
        await expect(other.getByRole("button", { name: "Enable camera and microphone", exact: true })).toHaveCount(0);
        await other.close();
        await page.getByRole("button", { name: "Discard local draft", exact: true }).click();
        await page.getByRole("button", { name: "Keep recording", exact: true }).click();
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await discard(page);
      });
      await stage("a reload during recording retains committed chunks with an interruption warning", async () => {
        await start(page);
        await page.reload();
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toContainText("interrupted");
        await cameraOff(page);
        await discard(page);
      });
      await stage("canceling navigation keeps capture active and accepting preserves a recoverable draft", async () => {
        await start(page);
        page.off("dialog", allowLeave);
        page.once("dialog", (dialog) => void dialog.dismiss());
        await page.getByRole("link", { name: "VLOG home", exact: true }).click();
        await expect(page).toHaveURL(/\/account\/record$/);
        await expect(page.getByRole("button", { name: "Stop and review", exact: true })).toBeVisible();
        page.on("dialog", allowLeave);
        await page.getByRole("link", { name: "VLOG home", exact: true }).click();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Some momentsdeserve to stay.");
        await page.goto("/account/record");
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await cameraOff(page);
        await discard(page);
      });
      await stage("hiding the page stops capture and preserves a local draft", async () => {
        await start(page);
        await page.evaluate(() => {
          Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toContainText("interrupted");
        await cameraOff(page);
        await discard(page);
        await page.reload();
      });
      await stage("permission denial is actionable and does not create a draft", async () => {
        await page.evaluate(() => {
          navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("Synthetic denial", "NotAllowedError"));
        });
        await page.getByRole("button", { name: "Enable camera and microphone", exact: true }).click();
        await expect(page.getByRole("status")).toContainText("access was denied");
        await cameraOff(page);
        await page.reload();
        await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toBeVisible();
      });
      await stage("a storage failure stops capture while preserving an in-memory download", async () => {
        await start(page);
        await page.evaluate(() => {
          const original = IDBObjectStore.prototype.add;
          IDBObjectStore.prototype.add = function (...args) {
            if (this.name === "chunks") throw new DOMException("Synthetic full disk", "QuotaExceededError");
            return original.apply(this, args);
          };
        });
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toContainText("Download this recording now");
        await cameraOff(page);
        await page.reload();
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await expect(page.getByRole("status")).toContainText("interrupted");
      });
      await stage("another signed-in account sees none of this account's local draft", async () => {
        await page.goto("/account");
        await signout(page);
        const secondEmail = syntheticEmail();
        await signup(page, secondEmail);
        await consumeEmail(page, secondEmail, "signup");
        await page.goto("/account/record");
        await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toBeVisible();
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toHaveCount(0);
        await page.goto("/account");
        await signout(page);
        await signin(page, email, originalPassword, true);
        await page.goto("/account/record");
        await expect(page.getByRole("link", { name: "Download recording", exact: true })).toBeVisible();
        await discard(page);
        await page.reload();
        await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toBeVisible();
      });
      await stage("unsupported recording and unavailable browser storage fail without device access", async () => {
        await page.addInitScript(() => {
          indexedDB.open = () => { throw new DOMException("Synthetic unavailable storage", "SecurityError"); };
        });
        // A new mount in the same document exercises actual IndexedDB-open failure.
        await page.getByRole("link", { name: "VLOG home", exact: true }).click();
        await page.goto("/account/record");
        await expect(page.getByRole("status")).toContainText("Nothing was replaced");
        await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toHaveCount(0);
        await page.addInitScript(() => Object.defineProperty(window, "MediaRecorder", { value: undefined }));
        await page.reload();
        await expect(page.getByRole("status")).toContainText("current browser");
        await expect(page.getByRole("button", { name: "Enable camera and microphone", exact: true })).toHaveCount(0);
      });
    } finally {
      await context.close();
    }
  });
}
