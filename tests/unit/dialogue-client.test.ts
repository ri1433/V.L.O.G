import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LocalTranscriptionProvider } from "@/features/dialogue/client";
import { decodeSpeech } from "@/features/dialogue/audio";
vi.mock("@/features/dialogue/audio", () => ({ decodeSpeech: vi.fn() }));
class FakeWorker {
  static current: FakeWorker;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminate = vi.fn();
  postMessage = vi.fn();
  constructor() {
    FakeWorker.current = this;
  }
  emit(data: unknown) {
    this.onmessage?.(new MessageEvent("message", { data }));
  }
}
let provider: LocalTranscriptionProvider;
beforeEach(() => {
  vi.stubGlobal("Worker", FakeWorker);
  vi.mocked(decodeSpeech).mockResolvedValue(new Float32Array([0.2, 0.4]));
  provider = new LocalTranscriptionProvider();
});
afterEach(() => {
  provider.dispose();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
it("accepts validated recognition and progress without uploading audio", async () => {
  const progress = vi.fn();
  const pending = provider.transcribe(new Blob(["test"]), progress);
  await Promise.resolve();
  FakeWorker.current.emit({
    type: "progress",
    stage: "recognition",
    progress: 20,
  });
  FakeWorker.current.emit({
    type: "result",
    output: {
      text: "A memory",
      chunks: [{ text: "A memory", timestamp: [0, 2] }],
    },
  });
  expect(await pending).toMatchObject({ text: "A memory" });
  expect(progress).toHaveBeenCalledWith(
    expect.objectContaining({ stage: "recognition" }),
  );
  expect(FakeWorker.current.postMessage).toHaveBeenCalledTimes(1);
});
it("rejects malformed worker responses", async () => {
  const pending = provider.transcribe(new Blob(["test"]), () => undefined);
  await Promise.resolve();
  FakeWorker.current.emit({
    type: "result",
    output: { text: "Missing source timestamps" },
  });
  await expect(pending).rejects.toThrow("recognition");
});
it("terminates in-flight recognition on pause or navigation", async () => {
  const pending = provider.transcribe(new Blob(["test"]), () => undefined);
  await Promise.resolve();
  provider.dispose();
  await expect(pending).rejects.toThrow("canceled");
  expect(FakeWorker.current.terminate).toHaveBeenCalled();
});
it("marks unsupported media as a decode failure", async () => {
  vi.mocked(decodeSpeech).mockRejectedValue(new Error("Unsupported media"));
  await expect(
    provider.transcribe(new Blob(["bad"]), () => undefined),
  ).rejects.toThrow("decode");
});

it("boosts very quiet speech before recognition and recovers segment-only text", async () => {
  const audio = new Float32Array([0.00025, -0.0005]);
  vi.mocked(decodeSpeech).mockResolvedValue(audio);
  const pending = provider.transcribe(new Blob(), () => {});
  await Promise.resolve();
  expect(audio[1]).toBeCloseTo(-0.25);
  FakeWorker.current.emit({
    type: "result",
    output: { text: "", chunks: [{ text: "Quiet", timestamp: [0, 2] }] },
  });
  expect((await pending).text).toBe("Quiet");
});
it("distinguishes silence from empty model output and never reports either as ready", async () => {
  vi.mocked(decodeSpeech).mockResolvedValueOnce(new Float32Array(200));
  await expect(provider.transcribe(new Blob(), () => {})).rejects.toThrow(
    "silent",
  );
  const pending = provider.transcribe(new Blob(), () => {});
  await Promise.resolve();
  FakeWorker.current.emit({
    type: "result",
    output: { text: "  ", chunks: [] },
  });
  await expect(pending).rejects.toThrow("unrecognized");
});
