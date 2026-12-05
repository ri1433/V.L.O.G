import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ context }) => {
  await context.route("https://huggingface.co/**", (route) => route.abort());
});

async function record(page: Page, title: string, anotherThought = false) {
  await page.goto("/record");
  await expect(
    page.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  if (anotherThought)
    await page.getByRole("button", { name: "Another thought" }).click();
  const prompt = await page.locator(".prompt-panel h2").innerText();
  await page
    .getByRole("button", { name: "Start recording", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Recording. A local draft",
  );
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve) => {
          const r = indexedDB.open("vlog-local-recordings-v1");
          r.onsuccess = () => resolve(r.result);
        });
        try {
          return await new Promise<number>((resolve) => {
            const r = db
              .transaction("drafts")
              .objectStore("drafts")
              .get("00000000-0000-0000-0000-000000000000");
            r.onsuccess = () => resolve(r.result?.bytes ?? 0);
          });
        } finally {
          db.close();
        }
      }),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Stop and review" }).click();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  await page.getByLabel("Story title").fill(title);
  return prompt;
}

test("no-account recording saves multiple playable videos across reload, downloads and deletes", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("link", { name: "Record a story", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await record(page, "A first memory");
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page).toHaveURL("/library");
  await expect(
    page.getByRole("button", { name: "Play A first memory" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Play A first memory" }).click();
  await expect(page.getByLabel("Library video")).toBeVisible();
  await expect
    .poll(() =>
      page
        .getByLabel("Library video")
        .evaluate((v: HTMLVideoElement) => v.readyState),
    )
    .toBeGreaterThanOrEqual(2);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download", exact: true }).click();
  const download = await downloadEvent;
  expect(await download.failure()).toBeNull();
  await download.delete();
  await page.getByRole("button", { name: "Close video" }).click();
  await record(page, "A second memory");
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page.getByRole("button", { name: /^Play A/ })).toHaveCount(2);
  await page.getByLabel("Search stories").fill("second");
  await expect(page.getByRole("button", { name: /^Play A/ })).toHaveCount(1);
  await page.getByLabel("Search stories").fill("");
  await page.getByRole("button", { name: "Play A first memory" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Keep story" }).click();
  await expect(page.getByLabel("Library video")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete story" }).click();
  await expect(
    page.getByRole("button", { name: "Play A first memory" }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Play A first memory" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Play A second memory" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});

test("tab lock recovers with retry and camera denial gives actionable feedback", async ({
  page,
  context,
}) => {
  await page.goto("/record");
  await expect(
    page.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  const second = await context.newPage();
  await second.goto("/record");
  await expect(second.getByRole("status")).toContainText("another tab");
  await page.close();
  await second.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    second.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await second.goto("/library");
  await second.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
  });
  await second.goto("/record");
  await expect(second.getByRole("status")).toContainText("access was denied");
  await expect(
    second.getByRole("button", { name: "Enable camera and microphone" }),
  ).toBeVisible();
});

test("failed library save retains a recoverable draft and never reports success", async ({
  page,
}) => {
  await record(page, "Keep me safe");
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      const request = add.apply(this, args);
      if (this.name === "library") this.transaction.abort();
      return request;
    };
  });
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Your draft is still here",
  );
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Download recording" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page).toHaveURL("/library");
  await expect(page.getByRole("button", { name: /^Play / })).toHaveCount(1);
});

test("upgrading a v1 draft keeps its bytes and moves it atomically into the library", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("vlog-local-recordings-v1", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("drafts", { keyPath: "ownerId" });
        r.result.createObjectStore("chunks", {
          keyPath: ["ownerId", "sequence"],
        });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const blob = new Blob(["legacy draft bytes"], { type: "video/webm" });
    const ownerId = "00000000-0000-0000-0000-000000000000";
    const tx = db.transaction(["drafts", "chunks"], "readwrite");
    tx.objectStore("drafts").add({
      ownerId,
      mimeType: "video/webm",
      createdAt: Date.now(),
      durationSeconds: 2,
      chunkCount: 1,
      bytes: blob.size,
      complete: false,
    });
    tx.objectStore("chunks").add({ ownerId, sequence: 0, data: blob });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
  await page.goto("/record");
  await expect(page.getByRole("status")).toContainText("interrupted");
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page).toHaveURL("/library");
  expect(
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const r = indexedDB.open("vlog-local-recordings-v1");
        r.onsuccess = () => resolve(r.result);
      });
      const tx = db.transaction(["drafts", "chunks", "media"]);
      const drafts = tx.objectStore("drafts").count();
      const chunks = tx.objectStore("chunks").count();
      const media = tx.objectStore("media").getAll();
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
      });
      db.close();
      return {
        version: db.version,
        drafts: drafts.result,
        chunks: chunks.result,
        bytes: await (media.result[0] as Blob).text(),
      };
    }),
  ).toEqual({ version: 3, drafts: 0, chunks: 0, bytes: "legacy draft bytes" });
});

test("discard confirmation is visible, cancel preserves the draft and confirm keeps saved videos", async ({
  page,
}) => {
  await record(page, "Already saved");
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page).toHaveURL("/library");
  await record(page, "Discard this draft");
  await page.getByRole("button", { name: "Discard local draft" }).click();
  const confirmation = page.getByRole("dialog", {
    name: "Discard this recording?",
  });
  await expect(confirmation).toBeVisible();
  await expect(confirmation).toBeInViewport();
  await expect(
    confirmation.getByRole("button", { name: "Keep recording" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(confirmation).not.toBeVisible();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  await page.getByRole("button", { name: "Discard local draft" }).click();
  await confirmation.getByRole("button", { name: "Keep recording" }).click();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  await page.getByRole("button", { name: "Discard local draft" }).click();
  await confirmation
    .getByRole("button", { name: "Yes, discard recording" })
    .click();
  await expect(confirmation).not.toBeVisible();
  await expect(page.getByRole("status")).toContainText("Local draft discarded");
  await expect(
    page.getByRole("button", { name: "Enable camera and microphone" }),
  ).toBeFocused();
  expect(
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const r = indexedDB.open("vlog-local-recordings-v1");
        r.onsuccess = () => resolve(r.result);
      });
      const tx = db.transaction(["drafts", "chunks", "library", "media"]);
      const requests = ["drafts", "chunks", "library", "media"].map((name) =>
        tx.objectStore(name).count(),
      );
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
      });
      db.close();
      return requests.map((r) => r.result);
    }),
  ).toEqual([0, 0, 1, 1]);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Start recording", exact: true }),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.getByLabel("Review your recording")).toHaveCount(0);
  await page.goto("/library");
  await expect(
    page.getByRole("button", { name: "Play Already saved" }),
  ).toBeVisible();
});

test("a failed discard retains the draft and permits retry", async ({
  page,
}) => {
  await record(page, "Recoverable draft");
  await page.evaluate(() => {
    const remove = IDBObjectStore.prototype.delete;
    IDBObjectStore.prototype.delete = function (...args) {
      const request = remove.apply(this, args);
      if (this.name === "drafts") this.transaction.abort();
      return request;
    };
  });
  await page.getByRole("button", { name: "Discard local draft" }).click();
  const confirmation = page.getByRole("dialog", {
    name: "Discard this recording?",
  });
  await confirmation
    .getByRole("button", { name: "Yes, discard recording" })
    .click();
  await expect(confirmation.getByRole("alert")).toContainText(
    "couldn’t discard",
  );
  await expect(
    confirmation.getByRole("button", { name: "Yes, discard recording" }),
  ).toBeEnabled();
  await confirmation.getByRole("button", { name: "Keep recording" }).click();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  await page.getByRole("button", { name: "Discard local draft" }).click();
  await confirmation
    .getByRole("button", { name: "Yes, discard recording" })
    .click();
  await expect(page.getByRole("status")).toContainText("Local draft discarded");
});

test("blank titles use the original recording prompt even after draft recovery", async ({
  page,
}) => {
  const prompt = await record(page, "   ", true);
  expect(prompt).toBe("What did home feel like when you were growing up?");
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(page.getByLabel("Review your recording")).toBeVisible();
  await expect(page.getByLabel("Story title")).toHaveAttribute(
    "placeholder",
    prompt,
  );
  await page.getByLabel("Story title").fill("   ");
  await page.getByRole("button", { name: "Save to library" }).click();
  await expect(page).toHaveURL("/library");
  await expect(
    page.getByRole("button", { name: `Play ${prompt}` }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: `Play ${prompt}` }),
  ).toBeVisible();
});
