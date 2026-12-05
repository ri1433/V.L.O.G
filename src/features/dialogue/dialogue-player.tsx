"use client";
import { useEffect, useRef, useState } from "react";
import { captionsVtt } from "./captions";
import type { TranscriptRecord } from "./schema";

export function moment(seconds: number) {
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}
export function DialoguePlayer({
  url,
  transcript,
  start,
}: {
  url: string;
  transcript?: TranscriptRecord;
  start: number | null;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [captions, setCaptions] = useState("");
  useEffect(() => {
    if (transcript?.status !== "ready" || !transcript.segments.length) return;
    const objectUrl = URL.createObjectURL(
      new Blob([captionsVtt(transcript)], { type: "text/vtt" }),
    );
    let canceled = false;
    queueMicrotask(() => {
      if (!canceled) setCaptions(objectUrl);
    });
    return () => {
      canceled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [transcript]);
  return (
    <>
      <video
        ref={video}
        src={url}
        controls
        autoPlay
        playsInline
        aria-label="Library video"
        onLoadedMetadata={() => {
          if (video.current && start !== null)
            video.current.currentTime = start;
        }}
      >
        {transcript?.status === "ready" && captions && (
          <track
            src={captions}
            kind="captions"
            srcLang="und"
            label="Automatic dialogue"
          />
        )}
      </video>
      {transcript?.status === "ready" && (
        <details className="dialogue-details">
          <summary>
            View dialogue{" "}
            {transcript.segments.length > 0 && "and jump to a moment"}
          </summary>
          <p className="dialogue-caution">
            Automatically transcribed on this device. Words and timestamps may
            contain errors. Check the original recording.
          </p>
          {transcript.segments.length ? (
            <ol>
              {transcript.segments.map((s, i) => (
                <li key={i}>
                  <button
                    type="button"
                    onClick={() => {
                      if (video.current) {
                        video.current.currentTime = s.start;
                        void video.current.play().catch(() => undefined);
                      }
                    }}
                    aria-label={`Play from ${moment(s.start)}`}
                  >
                    <time>{moment(s.start)}</time>
                    <span>{s.text}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p>No spoken words were found.</p>
          )}
        </details>
      )}
    </>
  );
}
