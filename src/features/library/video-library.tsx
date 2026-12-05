"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Icon } from "@/components/icon";
import { useDialogueIndex } from "../dialogue/use-dialogue-index";
import { searchVideos } from "../dialogue/search";
import { DialoguePlayer, moment } from "../dialogue/dialogue-player";
import { DEMO_OWNER_ID } from "../recording/demo";
import {
  deleteVideo,
  listVideos,
  readVideo,
  type LocalVideo,
} from "./library-store";

const problems = {
  silent: "No audio signal. Check the microphone before recording again.",
  unrecognized:
    "Audio detected, but no words recognized. Listen back or retry.",
  decode: "This browser couldn’t read the audio. Try playing the original.",
  recognition: "Transcription failed. Check the model download and retry.",
  storage: "Couldn’t save the transcript. Check available storage.",
};
function duration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}
function Thumbnail({ video }: { video: LocalVideo }) {
  const [url, setUrl] = useState("");
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let objectUrl = "";
    let disposed = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void readVideo(video.id, DEMO_OWNER_ID)
          .then((blob) => {
            if (!disposed) {
              objectUrl = URL.createObjectURL(blob);
              setUrl(objectUrl);
            }
          })
          .catch(() => undefined);
      },
      { rootMargin: "100px" },
    );
    if (frame.current) observer.observe(frame.current);
    return () => {
      disposed = true;
      observer.disconnect();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [video.id]);
  return (
    <div ref={frame} className="video-thumbnail">
      {url ? (
        <video
          src={`${url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
      ) : (
        <Icon name="sound" size={40} />
      )}
      <span className="thumbnail-play">
        <Icon name="play" size={22} />
      </span>
      <span className="video-duration">{duration(video.durationSeconds)}</span>
    </div>
  );
}
export function VideoLibrary() {
  const [videos, setVideos] = useState<LocalVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<LocalVideo | null>(null);
  const [url, setUrl] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedStart, setSelectedStart] = useState<number | null>(null);
  const dialogue = useDialogueIndex(videos, DEMO_OWNER_ID);
  const dialog = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const refresh = useCallback(async () => {
    try {
      setVideos(await listVideos(DEMO_OWNER_ID));
      setError("");
    } catch {
      setError(
        "Your library couldn’t be opened. Close older VLOG tabs and check that browser storage is allowed, then try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    let canceled = false;
    void listVideos(DEMO_OWNER_ID)
      .then((rows) => {
        if (!canceled) {
          setVideos(rows);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!canceled) {
          setError(
            "Your library couldn’t be opened. Close older VLOG tabs and try again.",
          );
          setLoading(false);
        }
      });
    return () => {
      canceled = true;
    };
  }, []);
  useEffect(() => {
    if (!selected) return;
    let disposed = false;
    let objectUrl = "";
    void readVideo(selected.id, DEMO_OWNER_ID)
      .then((blob) => {
        if (disposed) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
        dialog.current?.showModal();
      })
      .catch(() => {
        if (!disposed)
          setError(
            "This video couldn’t be opened. Its local data may be missing or unavailable.",
          );
      });
    return () => {
      disposed = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selected]);
  function close() {
    dialog.current?.close();
    setSelected(null);
    setUrl("");
    setConfirmDelete(false);
  }
  const labels = new Map(
    dialogue.records.map((r) => [
      r.videoId,
      r.status === "failed" ? problems[r.error] : "Dialogue searchable",
    ]),
  );
  const filtered = searchVideos(videos, dialogue.records, query);
  const selectedTranscript = dialogue.records.find(
    (record) => record.videoId === selected?.id,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR PERSONAL COLLECTION</p>
          <h1>
            Life, <em>in your words.</em>
          </h1>
          <p>A home for the moments you’ve chosen to keep.</p>
        </div>
        <Link className="primary-button" href="/record?camera=1">
          <Icon name="plus" /> Record a story
        </Link>
      </div>
      <div className="library-toolbar">
        <div>
          <span className="library-tab">
            All stories <span>{videos.length}</span>
          </span>
          <span className="device-badge">
            <span className="tiny-light" /> On this device
          </span>
        </div>
        <label className="search-field">
          <span className="sr-only">Search stories</span>
          <input
            placeholder="Search titles or spoken words…"
            maxLength={300}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      {!loading && videos.length > 0 && (
        <section
          className="dialogue-search-status"
          aria-label="Dialogue search"
        >
          <div>
            <p className="eyebrow">FIND THE WORDS THAT STAYED WITH YOU</p>
            <p
              className="dialogue-status-text"
              role="status"
              aria-live="polite"
            >
              {dialogue.paused
                ? "Dialogue preparation is paused."
                : dialogue.status.phase === "preparing"
                  ? `Preparing dialogue for “${dialogue.status.title}”…`
                  : dialogue.status.phase === "transcribing"
                    ? `Listening to “${dialogue.status.title}”…`
                    : dialogue.status.phase === "waiting"
                      ? "Checking dialogue. Another library tab may be finishing first…"
                      : dialogue.status.phase === "unavailable"
                        ? "Dialogue search is unavailable in this browser right now."
                        : `${dialogue.ready} of ${videos.length} stories searchable by dialogue${dialogue.failed ? ` · ${dialogue.failed} need another try` : ""}.`}
            </p>
            <p className="dialogue-privacy">
              Keep the library open while your browser transcribes each story.
              The first use downloads a speech model. Your videos and
              transcripts stay on this device. Words and timings can be
              inaccurate.
            </p>
            {dialogue.failed > 0 && (
              <p className="dialogue-privacy">
                Some stories can only be found by title. Clear the search to see
                why on each card, or retry below.
              </p>
            )}
          </div>
          <div className="button-row">
            {dialogue.status.phase !== "unavailable" &&
              (dialogue.paused ||
                dialogue.ready + dialogue.failed < videos.length ||
                dialogue.status.phase !== "idle") && (
                <button
                  type="button"
                  className="quiet-button"
                  onClick={dialogue.togglePause}
                >
                  {dialogue.paused
                    ? "Resume dialogue preparation"
                    : "Pause dialogue preparation"}
                </button>
              )}
            {(dialogue.failed > 0 ||
              dialogue.status.phase === "unavailable") && (
              <button
                type="button"
                className="quiet-button"
                onClick={dialogue.retryFailed}
              >
                Retry dialogue preparation
              </button>
            )}
          </div>
        </section>
      )}
      {query.trim() && videos.length > 0 && (
        <p className="search-results-caption" role="status">
          {filtered.length} {filtered.length === 1 ? "story" : "stories"} found
          in titles and prepared dialogue.
        </p>
      )}
      {error && (
        <div role="alert" className="library-error">
          {error}{" "}
          <button className="text-action" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      )}
      {loading ? (
        <p role="status" className="library-loading">
          Opening your collection…
        </p>
      ) : videos.length === 0 && !error ? (
        <div className="library-empty">
          <div className="empty-frames" aria-hidden="true">
            <span />
            <span />
            <span>
              <Icon name="camera" size={34} />
            </span>
          </div>
          <p className="eyebrow">EVERY COLLECTION STARTS WITH ONE.</p>
          <h2>
            Your first story
            <br />
            <em>belongs here.</em>
          </h2>
          <p>Something funny. Something small. Something only you can tell.</p>
          <Link href="/record?camera=1" className="primary-button">
            <Icon name="camera" /> Record your first story
          </Link>
        </div>
      ) : (
        <div className="video-grid">
          {filtered.map(({ video, excerpt, start }, index) => (
            <motion.article
              key={video.id}
              className="video-card"
              initial={reduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index * 0.05, 0.3) }}
            >
              <button
                className="video-open"
                aria-label={`Play ${video.title}`}
                onClick={() => {
                  setSelectedStart(start);
                  setSelected(video);
                  setConfirmDelete(false);
                }}
              >
                <Thumbnail video={video} />
                <div className="video-info">
                  <h2>{video.title}</h2>
                  <p>
                    {new Date(video.createdAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                    <span>
                      {video.complete ? "Saved locally" : "Recovered recording"}
                    </span>
                  </p>
                  {excerpt ? (
                    <div className="dialogue-excerpt">
                      <span>
                        {start !== null
                          ? `Dialogue match · ${moment(start)}`
                          : "Dialogue match"}
                      </span>
                      <blockquote>“{excerpt}”</blockquote>
                    </div>
                  ) : (
                    !query.trim() && (
                      <span className="dialogue-card-status">
                        {labels.get(video.id) ?? "Dialogue pending"}
                      </span>
                    )
                  )}
                </div>
              </button>
            </motion.article>
          ))}
        </div>
      )}
      {!loading && videos.length > 0 && filtered.length === 0 && (
        <p className="library-loading">
          No matches for “{query}”. Try another word or phrase. Only prepared
          dialogue can be searched. Titles are always available.
        </p>
      )}
      <div className="library-notice">
        <Icon name="shield" />
        <p>
          Only in this browser. Videos aren’t uploaded or backed up, and other
          people using this device may access them. Download a copy of anything
          you want to keep.
        </p>
      </div>
      <dialog
        ref={dialog}
        className="playback-dialog"
        onCancel={close}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="dialog-inner">
          <div className="dialog-header">
            <div>
              <p className="eyebrow">FROM YOUR COLLECTION</p>
              <h2>{selected?.title}</h2>
            </div>
            <button
              className="icon-button"
              onClick={close}
              aria-label="Close video"
            >
              <Icon name="close" />
            </button>
          </div>
          {url && (
            <DialoguePlayer
              key={selected?.id}
              url={url}
              transcript={selectedTranscript}
              start={selectedStart}
            />
          )}
          {selected && !selected.complete && (
            <p className="muted">
              Recovered after an interruption. The ending may be missing or
              unplayable.
            </p>
          )}
          <div className="dialog-actions">
            <p className="muted">
              {selectedTranscript?.status === "ready"
                ? "Original video · Automatic dialogue available"
                : selectedTranscript?.status === "failed"
                  ? problems[selectedTranscript.error]
                  : "Original video · Dialogue not ready yet"}
            </p>
            <div className="button-row">
              {url && (
                <a
                  href={url}
                  download={`vlog-${selected?.id}.${selected?.mimeType.includes("mp4") ? "mp4" : "webm"}`}
                  className="quiet-button"
                >
                  <Icon name="download" />
                  Download
                </a>
              )}
              <button
                className="quiet-button"
                disabled={deleting}
                onClick={() => setConfirmDelete(true)}
              >
                <Icon name="trash" /> Delete
              </button>
            </div>
          </div>
          {confirmDelete && (
            <div className="delete-confirm">
              <p>Delete this story from this device? This cannot be undone.</p>
              <div className="button-row">
                <button
                  className="primary-button"
                  disabled={deleting}
                  onClick={async () => {
                    if (!selected) return;
                    setDeleting(true);
                    try {
                      await deleteVideo(selected.id, DEMO_OWNER_ID);
                      close();
                      await refresh();
                    } catch {
                      setError(
                        "The video could not be deleted. Please try again.",
                      );
                      close();
                    } finally {
                      setDeleting(false);
                    }
                  }}
                >
                  {deleting ? "Deleting…" : "Yes, delete story"}
                </button>
                <button
                  className="quiet-button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                >
                  Keep story
                </button>
              </div>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}
