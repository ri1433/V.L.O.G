import { DEMO_OWNER_ID } from "./demo";
import {
  DraftStore,
  MAX_RECORDING_BYTES,
  MAX_RECORDING_SECONDS,
  type LocalDraft,
} from "./draft-store";

export type RecordingPhase =
  | "loading"
  | "idle"
  | "requesting"
  | "preview"
  | "recording"
  | "paused"
  | "stopping"
  | "review"
  | "unavailable";
export type RecordingState = Readonly<{
  phase: RecordingPhase;
  message: string;
  stream: MediaStream | null;
  playbackUrl: string | null;
  seconds: number;
  bytes: number;
  mimeType: string;
  hasDraft: boolean;
  prompt: string;
}>;

export const initialRecordingState: RecordingState = {
  phase: "loading",
  message: "Checking for a recording on this device…",
  stream: null,
  playbackUrl: null,
  seconds: 0,
  bytes: 0,
  mimeType: "",
  hasDraft: false,
  prompt: "",
};

function permissionMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (["NotAllowedError", "SecurityError"].includes(name))
    return "Camera or microphone access was denied. Allow both in your browser settings, then try again.";
  if (["NotFoundError", "OverconstrainedError"].includes(name))
    return "We couldn’t find both a camera and microphone. Connect them and try again.";
  return "Your camera or microphone could not start. Close other apps using them, then try again.";
}

/** Owns browser resources and serializes local writes independently of React renders. */
export class Recorder {
  private state = initialRecordingState;
  private store = new DraftStore();
  private disposed = false;
  private releaseLock: (() => void) | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private draft: LocalDraft | null = null;
  private chunks: Blob[] = [];
  private writes: Promise<void> = Promise.resolve();
  private storageFailed = false;
  private interrupted = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private startedAt: number | null = null;
  private elapsed = 0;
  private finishing: Promise<void> | null = null;
  private operation = 0;
  private creatingDraft = false;
  private lockRequest: AbortController | null = null;
  private libraryId: string | null = null;

  constructor(
    private ownerId: string,
    private changed: (state: RecordingState) => void,
  ) {}

  private update(change: Partial<RecordingState>) {
    this.state = { ...this.state, ...change };
    if (!this.disposed) this.changed(this.state);
  }

  async initialize() {
    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder ||
      !window.indexedDB ||
      !navigator.locks
    ) {
      this.update({
        phase: "unavailable",
        message:
          "Recording needs a current browser with camera, microphone and local storage support, on a secure connection.",
      });
      return;
    }
    try {
      // A short queued handoff lets React development remounts release their lock.
      // Genuine competing tabs still time out, without stealing their active draft.
      this.lockRequest = new AbortController();
      const timeout = setTimeout(() => this.lockRequest?.abort(), 1500);
      const acquired = await new Promise<boolean>((resolve, reject) => {
        void navigator.locks
          .request(
            `vlog-recording-${this.ownerId}`,
            { signal: this.lockRequest!.signal },
            async (lock) => {
              if (!lock || this.disposed) {
                resolve(false);
                return;
              }
              await new Promise<void>((release) => {
                this.releaseLock = release;
                resolve(true);
              });
            },
          )
          .catch((error: unknown) => {
            if (error instanceof DOMException && error.name === "AbortError")
              resolve(false);
            else reject(error);
          });
      }).finally(() => clearTimeout(timeout));
      if (this.disposed) return;
      if (!acquired) {
        this.update({
          phase: "unavailable",
          message:
            "This account’s recorder is open in another tab. Close it, then reload this page.",
        });
        return;
      }
      await this.store.open();
      if (this.disposed) {
        this.store.close();
        return;
      }
      const pending = await this.store.load(this.ownerId);
      if (this.disposed) return;
      if (pending) {
        this.draft = pending.draft;
        this.libraryId = crypto.randomUUID();
        this.chunks = pending.chunks;
        this.review(
          pending.draft.complete
            ? "Your local draft is ready to review. It has not been uploaded."
            : "Recording was interrupted. Review the recovered part; the ending may be missing or unplayable. Download it before discarding.",
        );
      } else {
        this.update({
          phase: "idle",
          message: "Ready when you are. Your camera and microphone are off.",
        });
      }
    } catch {
      this.update({
        phase: "unavailable",
        message:
          "We couldn’t open the recording stored on this device. Nothing was replaced. Check browser storage settings and reload.",
      });
    }
  }

  async enableCamera() {
    if (this.disposed || this.state.phase !== "idle") return;
    const operation = ++this.operation;
    this.update({
      phase: "requesting",
      message: "Waiting for camera and microphone permission…",
    });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user",
        },
        audio: true,
      });
      if (this.disposed || operation !== this.operation) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      if (!stream.getVideoTracks().length || !stream.getAudioTracks().length)
        throw new Error("Both inputs are required.");
      for (const track of stream.getTracks())
        track.addEventListener("ended", this.inputEnded);
      this.update({
        phase: "preview",
        stream,
        message: "Camera preview. Nothing is being recorded yet.",
      });
    } catch (error) {
      if (this.disposed || operation !== this.operation) return;
      this.releaseCamera();
      this.update({ phase: "idle", message: permissionMessage(error) });
    }
  }

  private inputEnded = () => {
    if (["recording", "paused"].includes(this.state.phase))
      this.stop(
        true,
        "Your camera or microphone disconnected. Review the recovered recording before continuing.",
      );
    else if (this.state.phase === "preview")
      this.turnOffCamera(
        "Your camera or microphone disconnected. Reconnect it and try again.",
      );
  };

  turnOffCamera(message = "Your camera and microphone are off.") {
    if (this.state.phase !== "preview") return;
    this.releaseCamera();
    this.update({ phase: "idle", message });
  }

  async start(prompt?: string) {
    if (this.state.phase !== "preview" || !this.stream || this.draft) return;
    const operation = ++this.operation;
    this.update({ phase: "requesting", message: "Preparing your recording…" });
    try {
      if (this.ownerId !== DEMO_OWNER_ID) {
        const response = await fetch("/api/session", {
          cache: "no-store",
          redirect: "error",
          signal: AbortSignal.timeout(10_000),
        });
        const session: unknown = response.ok ? await response.json() : null;
        if (
          !session ||
          typeof session !== "object" ||
          !("user" in session) ||
          !session.user ||
          typeof session.user !== "object" ||
          !("id" in session.user) ||
          session.user.id !== this.ownerId
        ) {
          throw new Error("Session unavailable.");
        }
      }
      if (this.disposed || operation !== this.operation) return;
      const mimeType = (
        ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"] as const
      ).find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error("No recording format.");
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType,
        videoBitsPerSecond: 1_500_000,
        audioBitsPerSecond: 96_000,
      });
      const draft: LocalDraft = {
        ownerId: this.ownerId,
        mimeType,
        createdAt: Date.now(),
        durationSeconds: 0,
        chunkCount: 0,
        bytes: 0,
        complete: false,
        prompt: prompt?.trim() || undefined,
      };
      this.creatingDraft = true;
      try {
        await this.store.create(draft);
      } finally {
        this.creatingDraft = false;
      }
      this.draft = draft;
      this.libraryId = crypto.randomUUID();
      if (this.disposed) {
        this.cleanup();
        return;
      }
      if (operation !== this.operation) {
        this.review("Recording preparation was interrupted.");
        return;
      }
      this.mediaRecorder.ondataavailable = (event) =>
        this.receiveChunk(event.data);
      this.mediaRecorder.onstop = () => {
        // A browser may stop without an application stop request (device failure).
        if (["recording", "paused"].includes(this.state.phase)) {
          this.interrupted = true;
          this.elapsed = this.seconds() * 1000;
          this.startedAt = null;
          if (this.timer) clearInterval(this.timer);
          this.timer = null;
          this.releaseCamera();
          this.update({
            phase: "stopping",
            message:
              "Recording stopped unexpectedly. Review the recovered part; the ending may be missing.",
          });
        }
        this.finalize();
      };
      this.mediaRecorder.onerror = () =>
        this.stop(
          true,
          "Recording stopped unexpectedly. Review and download the part we could recover.",
        );
      this.mediaRecorder.start(1000);
      this.startedAt = performance.now();
      this.timer = setInterval(() => this.tick(), 250);
      this.update({
        phase: "recording",
        hasDraft: true,
        mimeType,
        message: "Recording. A local draft is kept on this device.",
      });
    } catch {
      if (this.disposed) {
        this.cleanup();
        return;
      }
      if (operation !== this.operation) {
        this.update({
          phase: "idle",
          message:
            "Recording preparation was canceled. Your camera and microphone are off.",
        });
        return;
      }
      this.releaseCamera();
      this.update({
        phase: this.draft ? "review" : "idle",
        hasDraft: Boolean(this.draft),
        message:
          "Recording could not start. Check your connection, sign-in and available device storage, then try again.",
      });
    }
  }

  private seconds() {
    return (
      (this.elapsed +
        (this.startedAt !== null ? performance.now() - this.startedAt : 0)) /
      1000
    );
  }

  private tick() {
    this.update({ seconds: this.seconds() });
    if (this.seconds() >= MAX_RECORDING_SECONDS)
      this.stop(
        false,
        "The 10-minute preview limit was reached. Your local draft is ready to review.",
      );
  }

  pauseOrResume() {
    if (!this.mediaRecorder) return;
    try {
      if (this.state.phase === "recording") {
        this.mediaRecorder.pause();
        this.elapsed = this.seconds() * 1000;
        this.startedAt = null;
        this.mediaRecorder.requestData();
        this.update({
          phase: "paused",
          message:
            "Paused. Your camera and microphone are still on. Resume or stop to review.",
        });
      } else if (this.state.phase === "paused") {
        this.mediaRecorder.resume();
        this.startedAt = performance.now();
        this.update({
          phase: "recording",
          message: "Recording. A local draft is kept on this device.",
        });
      }
    } catch {
      this.stop(
        true,
        "This browser couldn’t pause or resume. Review the recovered recording.",
      );
    }
  }

  private receiveChunk(data: Blob) {
    if (!this.draft || data.size === 0) return;
    this.chunks.push(data);
    const sequence = this.draft.chunkCount;
    this.draft = {
      ...this.draft,
      chunkCount: sequence + 1,
      bytes: this.draft.bytes + data.size,
      durationSeconds: this.seconds(),
    };
    const snapshot = this.draft;
    this.update({ bytes: snapshot.bytes });
    this.writes = this.writes
      .then(async () => {
        if (!this.storageFailed)
          await this.store.append(snapshot, sequence, data);
      })
      .catch(() => {
        this.storageFailed = true;
        this.stop(
          true,
          "Device storage filled up or became unavailable. Download this recording now; its latest part may not survive a reload.",
        );
      });
    if (snapshot.bytes >= MAX_RECORDING_BYTES)
      this.stop(
        false,
        "The 100 MB preview limit was reached. Download or review your local draft.",
      );
  }

  stop(
    interrupted = false,
    message = "Your local draft is ready to review. It has not been uploaded.",
  ) {
    if (!["recording", "paused"].includes(this.state.phase)) return;
    this.interrupted ||= interrupted;
    this.elapsed = this.seconds() * 1000;
    this.startedAt = null;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.update({ phase: "stopping", seconds: this.elapsed / 1000, message });
    try {
      // When already inactive, the provider's final dataavailable/onstop events
      // are still pending. Wait for them rather than finalizing an empty draft.
      if (this.mediaRecorder?.state !== "inactive") this.mediaRecorder?.stop();
    } catch {
      this.finalize();
    }
    this.releaseCamera();
  }

  private finalize() {
    this.finishing ??= this.finish();
  }

  private async finish() {
    await this.writes;
    if (this.draft && !this.storageFailed) {
      this.draft = {
        ...this.draft,
        complete: !this.interrupted,
        durationSeconds: this.elapsed / 1000,
      };
      try {
        await this.store.finish(this.draft);
      } catch {
        this.storageFailed = true;
      }
    }
    this.review(
      this.storageFailed
        ? "Device storage is unavailable. Download this recording now; its latest part may not survive a reload."
        : this.state.message,
    );
    if (this.disposed) this.cleanup();
  }

  private review(message: string) {
    const blob = new Blob(this.chunks, { type: this.draft?.mimeType });
    if (this.state.playbackUrl) URL.revokeObjectURL(this.state.playbackUrl);
    const playbackUrl =
      blob.size && !this.disposed ? URL.createObjectURL(blob) : null;
    this.update({
      phase: "review",
      playbackUrl,
      stream: null,
      hasDraft: true,
      seconds: this.draft?.durationSeconds ?? 0,
      bytes: blob.size,
      mimeType: this.draft?.mimeType ?? "",
      prompt: this.draft?.prompt ?? "",
      message: blob.size
        ? message
        : "No video was recovered. Discard this empty draft to try again.",
    });
  }

  async saveToLibrary(title: string): Promise<boolean> {
    if (this.state.phase !== "review" || !this.draft || !this.chunks.length)
      return false;
    this.update({ phase: "stopping", message: "Saving to your device…" });
    try {
      await this.writes;
      const blob = new Blob(this.chunks, { type: this.draft.mimeType });
      this.libraryId ??= crypto.randomUUID();
      await this.store.saveToLibrary(
        this.draft,
        blob,
        title.trim() || this.draft.prompt || "A moment worth keeping",
        this.libraryId,
      );
      if (this.state.playbackUrl) URL.revokeObjectURL(this.state.playbackUrl);
      this.draft = null;
      this.chunks = [];
      this.libraryId = null;
      this.elapsed = 0;
      this.storageFailed = false;
      this.interrupted = false;
      this.finishing = null;
      this.update({
        ...initialRecordingState,
        phase: "idle",
        message: "Saved to your library on this device.",
      });
      return true;
    } catch {
      this.update({
        phase: "review",
        message:
          "Your library could not be saved. Your draft is still here. Download a copy or free some device space and try again.",
      });
      return false;
    }
  }

  async discard(): Promise<boolean> {
    if (this.state.phase !== "review") return false;
    this.update({ phase: "stopping", message: "Removing the local draft…" });
    try {
      await this.writes;
      await this.store.remove(this.ownerId);
      if (this.state.playbackUrl) URL.revokeObjectURL(this.state.playbackUrl);
      this.draft = null;
      this.chunks = [];
      this.libraryId = null;
      this.elapsed = 0;
      this.storageFailed = false;
      this.interrupted = false;
      this.finishing = null;
      this.update({
        ...initialRecordingState,
        phase: "idle",
        message: "Local draft discarded. Your camera and microphone are off.",
      });
      return true;
    } catch {
      this.update({
        phase: "review",
        message:
          "The local draft could not be removed. Download it if needed, then try again.",
      });
      return false;
    }
  }

  interrupt() {
    if (this.state.phase === "requesting") {
      // Permission and session/storage requests can resolve after backgrounding.
      // Invalidate them so a late result cannot turn capture back on.
      this.operation++;
      this.releaseCamera();
      this.update({
        phase: this.creatingDraft ? "stopping" : "idle",
        message:
          "Recording preparation was canceled. Your camera and microphone are off.",
      });
      return;
    }
    this.stop(
      true,
      "Recording stopped when this page was interrupted. Review the recovered part before continuing.",
    );
    this.turnOffCamera();
  }

  private releaseCamera() {
    this.stream?.getTracks().forEach((track) => {
      track.removeEventListener("ended", this.inputEnded);
      track.stop();
    });
    this.stream = null;
    this.update({ stream: null });
  }

  dispose() {
    this.disposed = true;
    this.lockRequest?.abort();
    this.interrupt();
    this.releaseCamera();
    if (this.timer) clearInterval(this.timer);
    // Keep the tab lock and database until the final dataavailable/write completes.
    if (this.state.phase !== "stopping") this.cleanup();
    else if (this.finishing) void this.finishing.finally(() => this.cleanup());
  }

  private cleanup() {
    if (this.state.playbackUrl) URL.revokeObjectURL(this.state.playbackUrl);
    this.store.close();
    this.releaseLock?.();
    this.releaseLock = null;
  }
}
