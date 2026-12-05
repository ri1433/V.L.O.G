import {
  openRecordingDatabase,
  transactionDone,
} from "../recording/draft-store";
import { videoSchema } from "../library/library-store";
import { transcriptRecordSchema, type TranscriptRecord } from "./schema";

export async function listTranscripts(
  ownerId: string,
): Promise<TranscriptRecord[]> {
  const db = await openRecordingDatabase();
  try {
    const tx = db.transaction("transcripts");
    const done = transactionDone(tx);
    const request = tx
      .objectStore("transcripts")
      .index("ownerId")
      .getAll(ownerId);
    await done;
    return (request.result as unknown[]).flatMap((raw) => {
      const parsed = transcriptRecordSchema.safeParse(raw);
      return parsed.success && parsed.data.ownerId === ownerId
        ? [parsed.data]
        : [];
    });
  } finally {
    db.close();
  }
}

/** The existence check and write share a transaction so deletion cannot resurrect text. */
export async function storeTranscript(
  input: TranscriptRecord,
): Promise<boolean> {
  const record = transcriptRecordSchema.parse(input);
  const db = await openRecordingDatabase();
  let written = false;
  try {
    const tx = db.transaction(["library", "transcripts"], "readwrite");
    const done = transactionDone(tx);
    const request = tx.objectStore("library").get(record.videoId);
    request.onsuccess = () => {
      const video = videoSchema.safeParse(request.result);
      if (video.success && video.data.ownerId === record.ownerId) {
        tx.objectStore("transcripts").put(record);
        written = true;
      }
    };
    await done;
    return written;
  } finally {
    db.close();
  }
}
