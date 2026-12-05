import { expect, test } from "@playwright/test";

test("indexes an existing v2 recording, retries, seeks after reload, and deletes derived text", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("vlog-local-recordings-v1", 2);
      r.onupgradeneeded = () => {
        r.result
          .createObjectStore("library", { keyPath: "id" })
          .createIndex("ownerId", "ownerId");
        r.result.createObjectStore("media");
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    // Short playable PCM fixture. Only the speech model is mocked.
    const size = 8000 * 8 * 2;
    const data = new Uint8Array(size + 44);
    const v = new DataView(data.buffer);
    function label(i: number, s: string) {
      data.set(new TextEncoder().encode(s), i);
    }
    label(0, "RIFF");
    v.setUint32(4, 36 + size, true);
    label(8, "WAVEfmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true);
    v.setUint32(28, 16000, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    label(36, "data");
    v.setUint32(40, size, true);
    for (let i = 44; i < data.length; i += 2)
      v.setInt16(i, 500 * Math.sin(i / 6), true);
    const blob = new Blob([data], { type: "audio/wav" });
    const id = crypto.randomUUID();
    const tx = db.transaction(["library", "media"], "readwrite");
    tx.objectStore("library").put({
      id,
      ownerId: "00000000-0000-0000-0000-000000000000",
      title: "Sunday",
      createdAt: Date.now(),
      durationSeconds: 8,
      bytes: blob.size,
      mimeType: blob.type,
      complete: true,
    });
    tx.objectStore("media").put(blob, id);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  });
  await page.addInitScript(() => {
    class TestWorker {
      onmessage?: (e: MessageEvent) => void;
      terminate() {}
      postMessage() {
        const attempts = Number(sessionStorage.getItem("attempts")) + 1;
        sessionStorage.setItem("attempts", String(attempts));
        if (attempts === 1) return; // Pause cancels this request.
        const text = "Remember the blue bakery?";
        this.onmessage?.(
          new MessageEvent("message", {
            data:
              attempts === 2
                ? { type: "error" }
                : {
                    type: "result",
                    output: { text, chunks: [{ text, timestamp: [4, 7] }] },
                  },
          }),
        );
      }
    }
    Object.defineProperty(window, "Worker", { value: TestWorker });
  });
  await page.goto("/library");
  const attempts = () =>
    page.evaluate(() => sessionStorage.getItem("attempts"));
  await expect.poll(attempts).toBe("1");
  await page.getByRole("button", { name: /Pause dialogue/ }).click();
  await page.getByRole("button", { name: /Resume dialogue/ }).click();
  await page.getByRole("button", { name: /Retry dialogue/ }).click();
  await expect(
    page.getByText("Dialogue searchable", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByLabel("Search stories").fill("blue bakery");
  await expect(page.getByText(/Dialogue match · 0:04/)).toBeVisible();
  expect(await attempts()).toBe("3");
  // A former library could permanently cache empty text as a success.
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open("vlog-local-recordings-v1");
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction("transcripts", "readwrite");
    const cursor = tx.objectStore("transcripts").openCursor();
    cursor.onsuccess = () =>
      cursor.result!.update({
        ...cursor.result!.value,
        version: "whisper-tiny-q8-v1",
        text: "",
        segments: [],
      });
    await new Promise<void>((resolve) => (tx.oncomplete = () => resolve()));
    db.close();
  });
  await page.reload();
  await page.getByLabel("Search stories").fill("blue bakery");
  await expect(page.getByText(/Dialogue match · 0:04/)).toBeVisible();
  expect(await attempts()).toBe("4");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Play Sunday" }).click();
  await expect
    .poll(
      () =>
        page
          .getByLabel("Library video")
          .evaluate((v: HTMLVideoElement) => v.currentTime),
      { timeout: 2500 },
    )
    .toBeGreaterThanOrEqual(4);
  await page.getByText(/View dialogue/).click();
  await expect(
    page.getByRole("button", { name: "Play from 0:04" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete story" }).click();
  await expect(
    page.getByRole("link", { name: "Record your first story" }),
  ).toBeVisible();
  expect(
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const r = indexedDB.open("vlog-local-recordings-v1");
        r.onsuccess = () => resolve(r.result);
      });
      const stores = ["media", "transcripts", "library"];
      const tx = db.transaction(stores);
      const counts = stores.map((s) => tx.objectStore(s).count());
      await new Promise<void>((resolve) => (tx.oncomplete = () => resolve()));
      db.close();
      return counts.map((r) => r.result);
    }),
  ).toEqual([0, 0, 0]);
});
