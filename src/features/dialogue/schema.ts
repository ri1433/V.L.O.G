import { z } from "zod";

export const TRANSCRIPTION_MODEL = "onnx-community/whisper-tiny";
export const TRANSCRIPTION_REVISION =
  "ff4177021cc41f7db950912b73ea4fdf7d01d8e7";
export const TRANSCRIPTION_VERSION = "whisper-tiny-q8-v2";
export const SAMPLE_RATE = 16000;
export const segmentSchema = z
  .object({
    text: z.string().max(10000),
    start: z.number().finite().nonnegative(),
    end: z.number().finite().nonnegative().nullable(),
  })
  .refine((s) => s.end === null || s.end >= s.start);
const base = z.object({
  videoId: z.uuid(),
  ownerId: z.uuid(),
  version: z.enum([TRANSCRIPTION_VERSION, "whisper-tiny-q8-v1"]),
  updatedAt: z.number().finite().nonnegative(),
});
export const transcriptSchema = base
  .extend({
    status: z.literal("ready"),
    model: z.literal(TRANSCRIPTION_MODEL),
    revision: z.literal(TRANSCRIPTION_REVISION),
    text: z.string().max(100000),
    segments: z.array(segmentSchema).max(3000),
  })
  .refine((r) => r.text.trim() || r.segments.some((s) => s.text.trim()));
export const transcriptRecordSchema = z.union([
  transcriptSchema,
  base.extend({
    status: z.literal("failed"),
    error: z.enum([
      "decode",
      "recognition",
      "storage",
      "silent",
      "unrecognized",
    ]),
  }),
]);
export type Transcript = z.infer<typeof transcriptSchema>;
export type TranscriptRecord = z.infer<typeof transcriptRecordSchema>;
export const recognitionOutputSchema = z.object({
  text: z.string().max(100000),
  chunks: z
    .array(
      z.object({
        text: z.string().max(10000),
        timestamp: z.tuple([
          z.number().finite().nonnegative(),
          z.number().finite().nonnegative().nullable(),
        ]),
      }),
    )
    .max(3000),
});
export const workerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("progress"),
    stage: z.enum(["download", "recognition"]),
    progress: z.number().finite().min(0).max(100),
  }),
  z.object({ type: z.literal("result"), output: recognitionOutputSchema }),
  z.object({ type: z.literal("error") }),
]);
