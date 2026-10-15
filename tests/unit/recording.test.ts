import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  DraftStore,
  MAX_RECORDING_BYTES,
  MAX_RECORDING_SECONDS,
} from "@/features/recording/draft-store";
import { Recorder, type RecordingState } from "@/features/recording/recorder";

const ownerId = "c77d9cd8-9a43-4477-90e3-45c1525b72ad";

class Input extends EventTarget {
  stop = vi.fn();
}

class SyntheticRecorder {
  static current: SyntheticRecorder;
  static isTypeSupported = () => true;
  state = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    SyntheticRecorder.current = this;
  }
  start() {
    this.state = "recording";
  }
  pause() {
    this.state = "paused";
  }
  resume() {
    this.state = "recording";
  }
  requestData() {
    this.ondataavailable?.({ data: new Blob(["synthetic media"]) });
  }
  stop() {
    this.state = "inactive";
    queueMicrotask(() => {
      this.requestData();
      this.onstop?.();
    });
  }
}

describe("local recording failure and resource boundaries", () => {
  let recorder: Recorder;
  let state: RecordingState;
  let inputs: Input[];
  let getUserMedia: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "performance"],
    });
    // performance.now() may legitimately be zero on the first frame. Start at a
    // nonzero value here; a separate test below covers that exact boundary.
    vi.advanceTimersByTime(1);
    inputs = [new Input(), new Input()];
    const stream = {
      getTracks: () => inputs,
      getVideoTracks: () => [inputs[0]],
      getAudioTracks: () => [inputs[1]],
    };
    getUserMedia = vi.fn().mockResolvedValue(stream);
    vi.stubGlobal("window", {
      isSecureContext: true,
      MediaRecorder: SyntheticRecorder,
      indexedDB: {},
    });
    vi.stubGlobal("MediaRecorder", SyntheticRecorder);
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia },
      locks: {
        request: (
          _name: string,
          _options: unknown,
          callback: (lock: object) => Promise<void>,
        ) => callback({}),
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ user: { id: ownerId } })),
    );
    vi.spyOn(DraftStore.prototype, "open").mockResolvedValue();
    vi.spyOn(DraftStore.prototype, "load").mockResolvedValue(null);
    vi.spyOn(DraftStore.prototype, "create").mockResolvedValue();
    vi.spyOn(DraftStore.prototype, "append").mockResolvedValue();
    vi.spyOn(DraftStore.prototype, "finish").mockResolvedValue();
    vi.spyOn(DraftStore.prototype, "saveToLibrary").mockResolvedValue();
    vi.spyOn(DraftStore.prototype, "remove").mockResolvedValue();
    vi.spyOn(DraftStore.prototype, "close").mockImplementation(() => undefined);
    recorder = new Recorder(ownerId, (next) => {
      state = next;
    });
    await recorder.initialize();
  });

  afterEach(() => {
    recorder.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function start() {
    await recorder.enableCamera();
    await recorder.start();
    expect(state.phase).toBe("recording");
  }

  async function settled() {
    // Drain event callbacks and serialized storage promises, without advancing
    // the recording clock or relying on wall time.
    for (let index = 0; index < 20; index++) await Promise.resolve();
  }

  it("refuses a changed or expired account before creating local content", async () => {
    vi.mocked(fetch).mockResolvedValue(
      Response.json({ user: { id: "another-account" } }),
    );
    await recorder.enableCamera();
    await recorder.start();
    expect(state.phase).toBe("idle");
    expect(DraftStore.prototype.create).not.toHaveBeenCalled();
    expect(inputs.every((input) => input.stop.mock.calls.length === 1)).toBe(
      true,
    );
  });

  it("never starts capture when initial draft persistence fails", async () => {
    vi.mocked(DraftStore.prototype.create).mockRejectedValue(
      new Error("Storage unavailable"),
    );
    await recorder.enableCamera();
    await recorder.start();
    expect(state.phase).toBe("idle");
    expect(SyntheticRecorder.current.state).toBe("inactive");
    expect(state.hasDraft).toBe(false);
    expect(state.stream).toBeNull();
  });

  it("automatically stops at the duration limit and commits the final chunk", async () => {
    await start();
    await vi.advanceTimersByTimeAsync(MAX_RECORDING_SECONDS * 1000);
    await settled();
    expect(state.phase).toBe("review");
    expect(state.message).toContain("10-minute");
    expect(state.seconds).toBeGreaterThanOrEqual(MAX_RECORDING_SECONDS);
    expect(DraftStore.prototype.finish).toHaveBeenCalledWith(
      expect.objectContaining({ complete: true, chunkCount: 1 }),
    );
    expect(state.playbackUrl).toBeTruthy();
    expect(state.stream).toBeNull();
  });

  it("measures duration even when the browser clock starts at zero", async () => {
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    await start();
    clock.mockReturnValue(3000);
    await vi.advanceTimersByTimeAsync(250);
    expect(state.seconds).toBe(3);
    recorder.stop();
    await settled();
    expect(state.seconds).toBe(3);
  });

  it("stops at the byte limit while preserving the chunk that reached it", async () => {
    await start();
    const chunk = new Blob(["synthetic large chunk"]);
    Object.defineProperty(chunk, "size", { value: MAX_RECORDING_BYTES });
    SyntheticRecorder.current.ondataavailable?.({ data: chunk });
    await settled();
    expect(state.phase).toBe("review");
    expect(state.message).toContain("100 MB");
    expect(DraftStore.prototype.append).toHaveBeenCalledTimes(2);
    expect(state.playbackUrl).toBeTruthy();
  });

  it("retains final data when a browser error precedes its data and stop events", async () => {
    await start();
    SyntheticRecorder.current.state = "inactive";
    SyntheticRecorder.current.onerror?.();
    expect(state.phase).toBe("stopping");
    SyntheticRecorder.current.requestData();
    SyntheticRecorder.current.onstop?.();
    await settled();
    expect(state.phase).toBe("review");
    expect(state.bytes).toBeGreaterThan(0);
    expect(DraftStore.prototype.finish).toHaveBeenCalledWith(
      expect.objectContaining({ complete: false, chunkCount: 1 }),
    );
  });

  it("stops on device loss and marks the draft interrupted", async () => {
    await start();
    inputs[0].dispatchEvent(new Event("ended"));
    await settled();
    expect(state.phase).toBe("review");
    expect(state.message).toContain("disconnected");
    expect(DraftStore.prototype.finish).toHaveBeenCalledWith(
      expect.objectContaining({ complete: false }),
    );
    expect(inputs.every((input) => input.stop.mock.calls.length === 1)).toBe(
      true,
    );
  });

  it("keeps in-memory media when the disk write fails without claiming persistence", async () => {
    vi.mocked(DraftStore.prototype.append).mockRejectedValue(
      new Error("Storage full"),
    );
    await start();
    SyntheticRecorder.current.requestData();
    await settled();
    expect(state.phase).toBe("review");
    expect(state.message).toContain("may not survive a reload");
    expect(state.playbackUrl).toBeTruthy();
    expect(DraftStore.prototype.finish).not.toHaveBeenCalled();
  });

  it("stops late permission grants after the page has been disposed", async () => {
    let resolve: (stream: unknown) => void = () => undefined;
    getUserMedia.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const pending = recorder.enableCamera();
    recorder.dispose();
    resolve({ getTracks: () => inputs });
    await pending;
    expect(inputs.every((input) => input.stop.mock.calls.length === 1)).toBe(
      true,
    );
    expect(DraftStore.prototype.create).not.toHaveBeenCalled();
  });

  it("closes a permission grant arriving after background interruption", async () => {
    let resolve: (stream: unknown) => void = () => undefined;
    getUserMedia.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const pending = recorder.enableCamera();
    recorder.interrupt();
    resolve({ getTracks: () => inputs });
    await pending;
    expect(state.phase).toBe("idle");
    expect(state.stream).toBeNull();
    expect(inputs.every((input) => input.stop.mock.calls.length === 1)).toBe(
      true,
    );
  });

  it("cancels preparation while session verification is pending", async () => {
    let resolve: (response: Response) => void = () => undefined;
    vi.mocked(fetch).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await recorder.enableCamera();
    const pending = recorder.start();
    recorder.interrupt();
    resolve(Response.json({ user: { id: ownerId } }));
    await pending;
    expect(state.phase).toBe("idle");
    expect(state.stream).toBeNull();
    expect(DraftStore.prototype.create).not.toHaveBeenCalled();
  });

  it("waits for an interrupted draft creation before allowing another attempt", async () => {
    let resolve: () => void = () => undefined;
    vi.mocked(DraftStore.prototype.create).mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    await recorder.enableCamera();
    const pending = recorder.start();
    await settled();
    recorder.interrupt();
    expect(state.phase).toBe("stopping");
    await recorder.enableCamera();
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    resolve();
    await pending;
    expect(state.phase).toBe("review");
    expect(state.hasDraft).toBe(true);
    expect(state.stream).toBeNull();
    expect(state.message).toContain("No video was recovered");
  });
  it("retains review and media after a library failure, and prevents duplicate saves", async () => {
    await start();
    recorder.stop();
    await settled();
    vi.mocked(DraftStore.prototype.saveToLibrary).mockRejectedValueOnce(
      new Error("Storage full"),
    );
    expect(await recorder.saveToLibrary("A memory")).toBe(false);
    expect(state.phase).toBe("review");
    expect(state.playbackUrl).toBeTruthy();
    const saving = recorder.saveToLibrary("A memory");
    expect(await recorder.saveToLibrary("Duplicate")).toBe(false);
    expect(await saving).toBe(true);
    expect(state.hasDraft).toBe(false);
    expect(state.playbackUrl).toBeNull();
    expect(DraftStore.prototype.remove).not.toHaveBeenCalled();
    expect(DraftStore.prototype.saveToLibrary).toHaveBeenCalledTimes(2);
    const ids = vi
      .mocked(DraftStore.prototype.saveToLibrary)
      .mock.calls.map((call) => call[3]);
    expect(ids[0]).toBe(ids[1]);
  });

  it("a late lock acquisition from a disposed instance never opens storage", async () => {
    recorder.dispose();
    vi.mocked(DraftStore.prototype.open).mockClear();
    let grant: (lock: object) => Promise<void> = async () => undefined;
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia },
      locks: {
        request: (_name: string, _options: unknown, callback: typeof grant) => {
          grant = callback;
          return Promise.resolve();
        },
      },
    });
    const pending = new Recorder(ownerId, () => undefined);
    const ready = pending.initialize();
    pending.dispose();
    await grant({});
    await ready;
    expect(DraftStore.prototype.open).not.toHaveBeenCalled();
  });
  it("persists the recording prompt and uses it for a whitespace-only title", async () => {
    const prompt = "What did home feel like when you were growing up?";
    await recorder.enableCamera();
    await recorder.start(prompt);
    expect(DraftStore.prototype.create).toHaveBeenCalledWith(
      expect.objectContaining({ prompt }),
    );
    recorder.stop();
    await settled();
    expect(state.prompt).toBe(prompt);
    expect(await recorder.saveToLibrary("   ")).toBe(true);
    expect(DraftStore.prototype.saveToLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ prompt }),
      expect.any(Blob),
      prompt,
      expect.any(String),
    );
  });

  it("keeps media after a failed discard and clears it only after successful removal", async () => {
    await start();
    recorder.stop();
    await settled();
    const url = state.playbackUrl;
    vi.mocked(DraftStore.prototype.remove).mockRejectedValueOnce(
      new Error("Disk unavailable"),
    );
    expect(await recorder.discard()).toBe(false);
    expect(state.phase).toBe("review");
    expect(state.hasDraft).toBe(true);
    expect(state.playbackUrl).toBe(url);
    expect(await recorder.discard()).toBe(true);
    expect(state.phase).toBe("idle");
    expect(state.hasDraft).toBe(false);
    expect(state.playbackUrl).toBeNull();
    expect(state.prompt).toBe("");
    expect(DraftStore.prototype.saveToLibrary).not.toHaveBeenCalled();
  });
});
