"use client";
import { useEffect, useRef, useState } from "react";
import { readVideo, type LocalVideo } from "../library/library-store";
import { LocalTranscriptionProvider } from "./client";
import {
  TRANSCRIPTION_MODEL,
  TRANSCRIPTION_REVISION,
  TRANSCRIPTION_VERSION,
  transcriptSchema,
  type TranscriptRecord,
} from "./schema";
import { listTranscripts, storeTranscript } from "./transcript-store";

type IndexStatus = {
  phase: "idle" | "waiting" | "preparing" | "transcribing" | "unavailable";
  title: string;
};
const idle: IndexStatus = { phase: "idle", title: "" };
export function useDialogueIndex(videos: LocalVideo[], ownerId: string) {
  const [records, setRecords] = useState<TranscriptRecord[]>([]);
  const [status, setStatus] = useState<IndexStatus>(idle);
  const [paused, setPaused] = useState(false);
  const [retry, setRetry] = useState(0);
  const lastRetry = useRef(0);
  useEffect(() => {
    let canceled = false;
    const controller = new AbortController();
    const provider = new LocalTranscriptionProvider();
    const force = retry !== lastRetry.current;
    lastRetry.current = retry;
    void listTranscripts(ownerId)
      .then(async (stored) => {
        if (canceled) return;
        setRecords(stored);
        if (paused || !videos.length) {
          setStatus(idle);
          return;
        }
        if (
          !window.Worker ||
          !window.AudioContext ||
          !window.OfflineAudioContext ||
          !navigator.locks
        ) {
          setStatus({ ...idle, phase: "unavailable" });
          return;
        }
        setStatus({ ...idle, phase: "waiting" });
        await navigator.locks.request(
          `vlog-dialogue-${ownerId}`,
          { signal: controller.signal },
          async () => {
            if (canceled) return;
            stored = await listTranscripts(ownerId);
            if (canceled) return;
            setRecords(stored);
            for (const video of videos) {
              if (canceled) break;
              const prior = stored.find((r) => r.videoId === video.id);
              if (
                prior?.status === "ready" ||
                (prior?.status === "failed" && !force)
              )
                continue;
              setStatus({ phase: "preparing", title: video.title });
              let record: TranscriptRecord;
              try {
                const blob = await readVideo(video.id, ownerId);
                if (canceled) break;
                const output = await provider.transcribe(blob, ({ stage }) => {
                  if (!canceled)
                    setStatus({
                      phase:
                        stage === "download" ? "preparing" : "transcribing",
                      title: video.title,
                    });
                });
                record = transcriptSchema.parse({
                  videoId: video.id,
                  ownerId,
                  version: TRANSCRIPTION_VERSION,
                  model: TRANSCRIPTION_MODEL,
                  revision: TRANSCRIPTION_REVISION,
                  updatedAt: Date.now(),
                  status: "ready",
                  text: output.text.trim(),
                  segments: output.chunks.map((chunk) => ({
                    text: chunk.text.trim(),
                    start: chunk.timestamp[0],
                    end: chunk.timestamp[1],
                  })),
                });
              } catch (error) {
                if (canceled) break;
                record = {
                  videoId: video.id,
                  ownerId,
                  version: TRANSCRIPTION_VERSION,
                  updatedAt: Date.now(),
                  status: "failed",
                  error:
                    error instanceof Error &&
                    (error.message === "silent" ||
                      error.message === "unrecognized" ||
                      error.message === "decode")
                      ? error.message
                      : "recognition",
                };
              }
              if (canceled) break;
              try {
                const written = await storeTranscript(record);
                if (canceled) break;
                if (written) {
                  stored = [
                    ...stored.filter((r) => r.videoId !== video.id),
                    record,
                  ];
                  setRecords(stored);
                }
              } catch {
                if (!canceled)
                  setRecords(
                    (stored = [
                      ...stored.filter((r) => r.videoId !== video.id),
                      {
                        videoId: video.id,
                        ownerId,
                        version: TRANSCRIPTION_VERSION,
                        updatedAt: Date.now(),
                        status: "failed",
                        error: "storage",
                      },
                    ]),
                  );
              }
            }
            if (!canceled) setStatus(idle);
          },
        );
      })
      .catch(() => {
        if (!canceled) setStatus({ ...idle, phase: "unavailable" });
      })
      .finally(() => provider.dispose());
    return () => {
      canceled = true;
      controller.abort();
      provider.dispose();
    };
  }, [videos, ownerId, paused, retry]);
  const relevant = records.filter((record) =>
    videos.some((v) => v.id === record.videoId),
  );
  return {
    records: relevant,
    status,
    paused,
    ready: relevant.filter((r) => r.status === "ready").length,
    failed: relevant.filter((r) => r.status === "failed").length,
    togglePause: () => setPaused((value) => !value),
    retryFailed: () => {
      setPaused(false);
      setRetry((n) => n + 1);
    },
  };
}
