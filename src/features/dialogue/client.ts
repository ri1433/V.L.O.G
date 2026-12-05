import { decodeSpeech } from "./audio";
import { recognitionOutputSchema, workerMessageSchema } from "./schema";
import type { z } from "zod";

export type SpeechProgress = {
  stage: "download" | "recognition";
  progress: number;
};
export interface TranscriptionProvider {
  transcribe(
    blob: Blob,
    progress: (value: SpeechProgress) => void,
  ): Promise<z.infer<typeof recognitionOutputSchema>>;
  dispose(): void;
}
export class LocalTranscriptionProvider implements TranscriptionProvider {
  private worker: Worker | null = null;
  private reject: ((error: Error) => void) | null = null;
  private disposed = false;
  async transcribe(blob: Blob, progress: (value: SpeechProgress) => void) {
    if (this.disposed) throw new Error("Recognition canceled.");
    let audio: Float32Array<ArrayBuffer>;
    try {
      audio = await decodeSpeech(blob);
    } catch {
      throw new Error("decode");
    }
    if (this.disposed) throw new Error("Recognition canceled.");
    // Normalize only the decoded working copy. Preserve the source media and timing.
    let peak = 0;
    for (const sample of audio) peak = Math.max(peak, Math.abs(sample));
    if (!Number.isFinite(peak)) throw new Error("decode");
    if (peak <= 0.000001) throw new Error("silent");
    if (peak < 0.25) {
      const gain = Math.min(2048, 0.25 / peak);
      for (let i = 0; i < audio.length; i++) audio[i] *= gain;
    }
    this.worker ??= new Worker(
      new URL("./transcription.worker.ts", import.meta.url),
      { type: "module" },
    );
    const worker = this.worker;
    return new Promise<z.infer<typeof recognitionOutputSchema>>(
      (resolve, reject) => {
        const timer = setTimeout(
          () => {
            fail();
          },
          20 * 60 * 1000,
        );
        const finish = () => {
          clearTimeout(timer);
          worker.onmessage = null;
          worker.onerror = null;
          this.reject = null;
        };
        const fail = () => {
          finish();
          worker.terminate();
          this.worker = null;
          reject(new Error("recognition"));
        };
        this.reject = (error) => {
          finish();
          reject(error);
        };
        worker.onmessage = (event: MessageEvent<unknown>) => {
          const parsed = workerMessageSchema.safeParse(event.data);
          if (!parsed.success) {
            fail();
            return;
          }
          const message = parsed.data;
          if (message.type === "progress") progress(message);
          else if (message.type === "result") {
            finish();
            const chunks = message.output.chunks.filter((c) => c.text.trim());
            const text =
              message.output.text.trim() ||
              chunks
                .map((c) => c.text)
                .join(" ")
                .trim();
            if (text) resolve({ text, chunks });
            else reject(new Error("unrecognized"));
          } else {
            fail();
          }
        };
        worker.onerror = (event) => {
          event.preventDefault();
          fail();
        };
        try {
          worker.postMessage({ audio }, [audio.buffer]);
        } catch {
          fail();
        }
      },
    );
  }
  dispose() {
    this.disposed = true;
    this.reject?.(new Error("Recognition canceled."));
    this.worker?.terminate();
    this.worker = null;
  }
}
