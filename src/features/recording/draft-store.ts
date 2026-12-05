import { z } from "zod";

export const DRAFT_DATABASE = "vlog-local-recordings-v1";
export const MAX_RECORDING_BYTES = 100 * 1024 * 1024;
export const MAX_RECORDING_SECONDS = 10 * 60;

const draftSchema = z.object({
  ownerId: z.uuid(),
  mimeType: z.enum(["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"]),
  createdAt: z.number().finite().nonnegative(),
  durationSeconds: z.number().finite().nonnegative(),
  chunkCount: z.number().int().nonnegative(),
  bytes: z.number().int().nonnegative(),
  complete: z.boolean(),
  prompt: z.string().trim().min(1).max(500).optional(),
});

export type LocalDraft = z.infer<typeof draftSchema>;
type Chunk = { ownerId: string; sequence: number; data: Blob };

export function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = transaction.onabort = () =>
      reject(new Error("Local recording storage failed."));
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error("Local recording storage failed."));
  });
}

/** One draft per verified account, with each chunk and its metadata committed atomically. */
export class DraftStore {
  private database: IDBDatabase | null = null;

  async open() {
    this.database = await openRecordingDatabase();
    this.database.onversionchange = () => this.close();
  }

  private transaction(mode: IDBTransactionMode) {
    if (!this.database)
      throw new Error("Local recording storage is unavailable.");
    return this.database.transaction(["drafts", "chunks"], mode);
  }

  async load(
    ownerId: string,
  ): Promise<{ draft: LocalDraft; chunks: Blob[] } | null> {
    const transaction = this.transaction("readonly");
    const done = transactionDone(transaction);
    const [raw, rows] = await Promise.all([
      result(
        transaction.objectStore("drafts").get(ownerId) as IDBRequest<unknown>,
      ),
      result(
        transaction
          .objectStore("chunks")
          .getAll(this.range(ownerId)) as IDBRequest<Chunk[]>,
      ),
      done,
    ]);
    if (raw === undefined && rows.length === 0) return null;
    const draft = draftSchema.parse(raw);
    if (
      draft.ownerId !== ownerId ||
      draft.chunkCount !== rows.length ||
      rows.some(
        (row, index) =>
          row.ownerId !== ownerId ||
          row.sequence !== index ||
          !(row.data instanceof Blob),
      ) ||
      rows.reduce((total, row) => total + row.data.size, 0) !== draft.bytes
    ) {
      throw new Error("The local recording could not be read safely.");
    }
    return { draft, chunks: rows.map((row) => row.data) };
  }

  async create(draft: LocalDraft) {
    const transaction = this.transaction("readwrite");
    const done = transactionDone(transaction);
    // add, never put: a pending draft must not be silently replaced.
    transaction.objectStore("drafts").add(draftSchema.parse(draft));
    await done;
  }

  async append(draft: LocalDraft, sequence: number, data: Blob) {
    const transaction = this.transaction("readwrite");
    const done = transactionDone(transaction);
    transaction
      .objectStore("chunks")
      .add({ ownerId: draft.ownerId, sequence, data } satisfies Chunk);
    transaction.objectStore("drafts").put(draftSchema.parse(draft));
    await done;
  }

  async finish(draft: LocalDraft) {
    const transaction = this.transaction("readwrite");
    const done = transactionDone(transaction);
    transaction.objectStore("drafts").put(draftSchema.parse(draft));
    await done;
  }

  async saveToLibrary(
    draft: LocalDraft,
    blob: Blob,
    title: string,
    id: string,
  ) {
    if (!this.database || !blob.size)
      throw new Error("There is no video to save.");
    const metadata = {
      id,
      ownerId: draft.ownerId,
      title: title.trim().slice(0, 100) || "An untitled moment",
      createdAt: draft.createdAt,
      durationSeconds: draft.durationSeconds,
      bytes: blob.size,
      mimeType: draft.mimeType,
      complete: draft.complete,
    };
    // The new copy and draft removal commit together; failure retains the draft.
    const transaction = this.database.transaction(
      ["drafts", "chunks", "library", "media"],
      "readwrite",
    );
    const done = transactionDone(transaction);
    transaction.objectStore("library").add(metadata);
    transaction.objectStore("media").add(blob, id);
    transaction.objectStore("drafts").delete(draft.ownerId);
    transaction.objectStore("chunks").delete(this.range(draft.ownerId));
    await done;
  }

  async remove(ownerId: string) {
    const transaction = this.transaction("readwrite");
    const done = transactionDone(transaction);
    transaction.objectStore("drafts").delete(ownerId);
    transaction.objectStore("chunks").delete(this.range(ownerId));
    await done;
  }

  private range(ownerId: string) {
    return IDBKeyRange.bound([ownerId, 0], [ownerId, Number.MAX_SAFE_INTEGER]);
  }

  close() {
    this.database?.close();
    this.database = null;
  }
}

/** Forward-only upgrade retains every existing v1 draft and chunk. */
export function openRecordingDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DRAFT_DATABASE, 3);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("drafts"))
        db.createObjectStore("drafts", { keyPath: "ownerId" });
      if (!db.objectStoreNames.contains("chunks"))
        db.createObjectStore("chunks", { keyPath: ["ownerId", "sequence"] });
      if (!db.objectStoreNames.contains("library"))
        db.createObjectStore("library", { keyPath: "id" }).createIndex(
          "ownerId",
          "ownerId",
        );
      if (!db.objectStoreNames.contains("media")) db.createObjectStore("media");
      if (!db.objectStoreNames.contains("transcripts"))
        db.createObjectStore("transcripts", { keyPath: "videoId" }).createIndex(
          "ownerId",
          "ownerId",
        );
    };
    request.onsuccess = () => {
      if (blocked) {
        request.result.close();
        return;
      }
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(new Error("Device storage is unavailable."));
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Close other VLOG tabs and try again."));
    };
  });
}
