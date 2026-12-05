"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { DEMO_OWNER_ID } from "./demo";
import { initialRecordingState, Recorder } from "./recorder";

import { prompts } from "./prompts";
import { MicLevel } from "./mic-level";

function time(seconds: number) {
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0")}`;
}
export function RecordingScreen({
  ownerId,
  autoCamera = false,
}: {
  ownerId: string;
  autoCamera?: boolean;
}) {
  const router = useRouter();
  const [state, setState] = useState(initialRecordingState);
  const [attempt, setAttempt] = useState(0);
  const [prompt, setPrompt] = useState(0);
  const [title, setTitle] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [discardError, setDiscardError] = useState("");
  const discardDialog = useRef<HTMLDialogElement | null>(null);
  const keepDraft = useRef<HTMLButtonElement | null>(null);
  const enableCamera = useRef<HTMLButtonElement | null>(null);
  const recorder = useRef<Recorder | null>(null);
  const preview = useRef<HTMLVideoElement | null>(null);
  const needsWarning =
    state.hasDraft ||
    ["requesting", "recording", "paused", "stopping"].includes(state.phase);
  useEffect(() => {
    const instance = new Recorder(ownerId, setState);
    recorder.current = instance;
    void instance.initialize().then(() => {
      if (autoCamera) {
        const index = Number(window.location.hash.slice(1));
        if (
          attempt === 0 &&
          Number.isInteger(index) &&
          index >= 0 &&
          index < prompts.length
        )
          setPrompt(index);
        return instance.enableCamera();
      }
    });
    const visibility = () => {
      if (document.visibilityState === "hidden") instance.interrupt();
    };
    const pageHide = () => instance.interrupt();
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pageHide);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pageHide);
      instance.dispose();
      recorder.current = null;
    };
  }, [ownerId, autoCamera, attempt]);
  useEffect(() => {
    const element = preview.current;
    if (element) {
      element.srcObject = state.stream;
      if (state.stream) void element.play().catch(() => undefined);
    }
    return () => {
      if (element) element.srcObject = null;
    };
  }, [state.stream]);
  useEffect(() => {
    if (!needsWarning) return;
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const navigate = (event: MouseEvent) => {
      const anchor =
        event.target instanceof Element ? event.target.closest("a") : null;
      if (!anchor || anchor.hasAttribute("download") || event.defaultPrevented)
        return;
      if (
        !window.confirm(
          "Leave this recording? Your local draft will remain on this device where possible.",
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", navigate, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", navigate, true);
    };
  }, [needsWarning]);
  useEffect(() => {
    const dialog = discardDialog.current;
    if (!dialog) return;
    if (confirmDiscard) {
      dialog.showModal();
      keepDraft.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [confirmDiscard]);

  async function discardDraft() {
    if (discarding) return;
    setDiscarding(true);
    setDiscardError("");
    const removed = await recorder.current?.discard();
    setDiscarding(false);
    if (removed) {
      setTitle("");
      setConfirmDiscard(false);
      requestAnimationFrame(() => enableCamera.current?.focus());
    } else {
      setDiscardError(
        "We couldn’t discard this draft. It is still available. Try again, or keep it and download a copy.",
      );
    }
  }

  const capturing = state.phase === "recording" || state.phase === "paused";
  const busy = ["loading", "requesting", "stopping"].includes(state.phase);
  return (
    <section aria-label="Story recorder">
      <div className="page-heading">
        <div>
          <p className="eyebrow">THE RECORDING ROOM</p>
          <h1>
            {state.phase === "review" ? (
              <>
                A moment <em>captured.</em>
              </>
            ) : (
              <>
                A little space <em>for you.</em>
              </>
            )}
          </h1>
          <p>Take your time. There’s nothing to rehearse.</p>
        </div>
        <Link href="/library" className="quiet-button">
          <Icon name="grid" /> Your library
        </Link>
      </div>
      <div className="studio-grid">
        <div className="camera-panel">
          <div className="camera-top">
            <span>
              <i className={capturing ? "live-dot" : "neutral-dot"} />
              {state.phase === "recording"
                ? "RECORDING"
                : state.phase === "paused"
                  ? "PAUSED"
                  : state.phase === "review"
                    ? "YOUR MOMENT"
                    : "CAMERA PREVIEW"}
            </span>
            <span aria-label={`Recording duration ${time(state.seconds)}`}>
              {time(state.seconds)} / 10:00
            </span>
          </div>
          {state.stream && <MicLevel stream={state.stream} />}
          <div className="viewfinder">
            <video
              ref={preview}
              aria-label="Camera preview"
              muted
              playsInline
              autoPlay
              hidden={!state.stream}
              className="camera-video"
            />
            {state.playbackUrl && (
              <video
                aria-label="Review your recording"
                src={state.playbackUrl}
                controls
                playsInline
                preload="metadata"
                className="review-video"
              />
            )}
            {!state.stream && !state.playbackUrl && (
              <div className="camera-empty">
                <span className={`camera-symbol ${busy ? "is-loading" : ""}`}>
                  <Icon name="camera" size={36} />
                </span>
                <h2>
                  {busy
                    ? "Making room for your story…"
                    : "Your story starts here."}
                </h2>
                <p>
                  {state.phase === "requesting"
                    ? "Allow camera and microphone access in your browser."
                    : "Just you, your voice, and a moment worth keeping."}
                </p>
                {state.phase === "idle" && (
                  <button
                    className="primary-button"
                    ref={enableCamera}
                    onClick={() => void recorder.current?.enableCamera()}
                  >
                    <Icon name="camera" /> Enable camera and microphone
                  </button>
                )}
                {state.phase === "unavailable" && (
                  <button
                    className="primary-button"
                    onClick={() => setAttempt((value) => value + 1)}
                  >
                    Try again
                  </button>
                )}
              </div>
            )}
            <span className="view-corner corner-tl" aria-hidden="true" />
            <span className="view-corner corner-br" aria-hidden="true" />
          </div>
          <div className="capture-controls">
            {state.phase === "preview" && (
              <>
                <button
                  className="quiet-button"
                  onClick={() => recorder.current?.turnOffCamera()}
                >
                  Turn camera off
                </button>
                <button
                  className="primary-button"
                  onClick={() => void recorder.current?.start(prompts[prompt])}
                >
                  <span className="record-dot" /> Start recording
                </button>
              </>
            )}
            {capturing && (
              <>
                <button
                  className="quiet-button"
                  onClick={() => recorder.current?.pauseOrResume()}
                >
                  <Icon name={state.phase === "paused" ? "play" : "pause"} />
                  {state.phase === "paused"
                    ? "Resume recording"
                    : "Pause recording"}
                </button>
                <button
                  className="primary-button"
                  onClick={() => recorder.current?.stop()}
                >
                  <Icon name="stop" />
                  Stop and review
                </button>
              </>
            )}
            {busy && (
              <span className="muted">
                {state.phase === "stopping"
                  ? "Keeping your moment safe…"
                  : "Camera and microphone permission is required."}
              </span>
            )}
            {state.phase === "review" && (
              <span className="muted">
                {(state.bytes / (1024 * 1024)).toFixed(1)} MB · Original
                recording · Ready to review
              </span>
            )}
            {["idle", "unavailable"].includes(state.phase) && (
              <span className="muted">
                <Icon name="shield" size={16} /> Your camera is off
              </span>
            )}
          </div>
        </div>
        <aside className="recording-aside">
          {state.phase === "review" ? (
            <div className="prompt-panel">
              <p className="eyebrow">ONE FOR YOUR COLLECTION</p>
              <h2>
                Give this moment
                <br />
                <em>a place to stay.</em>
              </h2>
              <label htmlFor="story-title">
                Story title <span className="muted">(optional)</span>
              </label>
              <input
                id="story-title"
                maxLength={100}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={state.prompt || prompts[prompt]}
                className="story-input"
                aria-describedby="story-title-hint"
              />
              <p id="story-title-hint">
                Leave blank to use your recording prompt.
              </p>
              {state.playbackUrl && ownerId === DEMO_OWNER_ID && (
                <button
                  className="primary-button full-width"
                  onClick={async () => {
                    if (
                      await recorder.current?.saveToLibrary(
                        title.trim() || state.prompt || prompts[prompt],
                      )
                    )
                      router.push("/library");
                  }}
                >
                  <Icon name="plus" /> Save to library
                </button>
              )}
              {state.playbackUrl && (
                <a
                  className="quiet-button full-width"
                  href={state.playbackUrl}
                  download={`vlog-recording.${state.mimeType.includes("mp4") ? "mp4" : "webm"}`}
                >
                  <Icon name="download" /> Download recording
                </a>
              )}
              <button
                className="text-action muted"
                onClick={() => {
                  setDiscardError("");
                  setConfirmDiscard(true);
                }}
              >
                <Icon name="trash" size={16} /> Discard local draft
              </button>
            </div>
          ) : (
            <div className="prompt-panel">
              <p className="eyebrow">A LITTLE INSPIRATION</p>
              <span className="quote-mark" aria-hidden="true">
                “
              </span>
              <h2>{prompts[prompt]}</h2>
              <p>Follow this thought, or go somewhere entirely your own.</p>
              <button
                className="text-action"
                disabled={capturing || busy}
                onClick={() =>
                  setPrompt((value) => (value + 1) % prompts.length)
                }
              >
                Another thought <Icon name="arrow" size={16} />
              </button>
            </div>
          )}
          <div className="device-note">
            <Icon name="shield" size={20} />
            <div>
              <h3>Just on this device.</h3>
              <p>
                Your videos stay in this browser. Download a copy to keep them
                beyond this demo.
              </p>
            </div>
          </div>
          <p className="studio-limit">
            Up to 10 minutes / 100 MB per story.
            <br />
            Switching away stops recording. Live captions aren’t available.
          </p>
        </aside>
      </div>
      <p className="recorder-status" role="status" aria-live="polite">
        {state.message}
      </p>
      <dialog
        ref={discardDialog}
        className="playback-dialog discard-dialog"
        aria-labelledby="discard-heading"
        aria-describedby="discard-description"
        aria-busy={discarding}
        onCancel={(event) => {
          if (discarding) event.preventDefault();
          else setConfirmDiscard(false);
        }}
        onClose={() => setConfirmDiscard(false)}
      >
        <div className="dialog-inner">
          <h2 id="discard-heading">Discard this recording?</h2>
          <p id="discard-description">
            This removes the local draft and cannot be undone. Videos saved to
            your library and downloaded copies will remain.
          </p>
          {discardError && <p role="alert">{discardError}</p>}
          <div className="button-row">
            <button
              type="button"
              className="primary-button"
              disabled={discarding}
              onClick={() => void discardDraft()}
            >
              {discarding ? "Discarding…" : "Yes, discard recording"}
            </button>
            <button
              ref={keepDraft}
              type="button"
              className="quiet-button"
              disabled={discarding}
              onClick={() => setConfirmDiscard(false)}
            >
              Keep recording
            </button>
          </div>
        </div>
      </dialog>
      <noscript>
        Turn on JavaScript to use the camera and your local library.
      </noscript>
    </section>
  );
}
