import { z } from "zod";
import {
  openRecordingDatabase,
  transactionDone,
} from "../recording/draft-store";

export const videoSchema = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  title: z.string().trim().min(1).max(100),
  createdAt: z.number().finite().nonnegative(),
  durationSeconds: z.number().finite().nonnegative(),
  bytes: z.number().int().positive(),
  mimeType: z.string().min(1).max(100),
  complete: z.boolean(),
});
export type LocalVideo = z.infer<typeof videoSchema>;

export async function listVideos(ownerId: string): Promise<LocalVideo[]> {
  const db = await openRecordingDatabase();
  try {
    const transaction = db.transaction("library", "readonly");
    const done = transactionDone(transaction);
    const request = transaction
      .objectStore("library")
      .index("ownerId")
      .getAll(ownerId);
    const [rows] = await Promise.all([
      new Promise<unknown[]>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () =>
          reject(new Error("Could not read your library."));
      }),
      done,
    ]);
    return z
      .array(videoSchema)
      .parse(rows)
      .sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    db.close();
  }
}

export async function readVideo(id: string, ownerId: string): Promise<Blob> {
  const db = await openRecordingDatabase();
  try {
    const transaction = db.transaction(["library", "media"], "readonly");
    const done = transactionDone(transaction);
    const metadata = transaction.objectStore("library").get(id);
    const media = transaction.objectStore("media").get(id);
    await done;
    const video = videoSchema.parse(metadata.result);
    if (
      video.ownerId !== ownerId ||
      !(media.result instanceof Blob) ||
      media.result.size !== video.bytes
    )
      throw new Error("This video could not be read.");
    return media.result;
  } finally {
    db.close();
  }
}

export async function deleteVideo(id: string, ownerId: string): Promise<void> {
  const db = await openRecordingDatabase();
  try {
    const transaction = db.transaction(
      ["library", "media", "transcripts"],
      "readwrite",
    );
    const done = transactionDone(transaction);
    const request = transaction.objectStore("library").get(id);
    request.onsuccess = () => {
      const parsed = videoSchema.safeParse(request.result);
      if (!parsed.success || parsed.data.ownerId !== ownerId) {
        transaction.abort();
        return;
      }
      transaction.objectStore("library").delete(id);
      transaction.objectStore("media").delete(id);
      transaction.objectStore("transcripts").delete(id);
    };
    await done;
  } finally {
    db.close();
  }
}
