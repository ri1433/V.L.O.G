import {
  env,
  LogLevel,
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
} from "@huggingface/transformers";
import {
  recognitionOutputSchema,
  TRANSCRIPTION_MODEL,
  TRANSCRIPTION_REVISION,
} from "./schema";

env.logLevel = LogLevel.NONE;
env.allowLocalModels = false;
env.useBrowserCache = true;
if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.proxy = false;
  env.backends.onnx.wasm.wasmPaths = new URL(
    "/speech-runtime/",
    self.location.origin,
  ).href;
}
let recognizer: Promise<AutomaticSpeechRecognitionPipeline> | null = null;
self.onmessage = async (event: MessageEvent<unknown>) => {
  if (
    !event.data ||
    typeof event.data !== "object" ||
    !("audio" in event.data) ||
    !(event.data.audio instanceof Float32Array)
  )
    return;
  const audio = event.data.audio;
  if (!audio.length || audio.length > 16000 * 620) {
    self.postMessage({ type: "error" });
    return;
  }
  try {
    recognizer ??= pipeline(
      "automatic-speech-recognition",
      TRANSCRIPTION_MODEL,
      {
        device: "wasm",
        dtype: "q8",
        revision: TRANSCRIPTION_REVISION,
        progress_callback: (value: unknown) => {
          if (
            value &&
            typeof value === "object" &&
            "progress" in value &&
            typeof value.progress === "number" &&
            Number.isFinite(value.progress)
          )
            self.postMessage({
              type: "progress",
              stage: "download",
              progress: Math.max(0, Math.min(100, value.progress)),
            });
        },
      },
    );
    const transcribe = await recognizer;
    self.postMessage({ type: "progress", stage: "recognition", progress: 0 });
    const result = await transcribe(audio, {
      task: "transcribe",
      return_timestamps: true,
      chunk_length_s: 30,
      stride_length_s: 5,
    });
    let output = recognitionOutputSchema.parse(result);
    // Short utterances can yield only timestamp tokens. Try plain decoding
    // without inventing a timestamp for the recovered words.
    if (
      !output.text.trim() &&
      !output.chunks.some((c) => c.text.trim()) &&
      audio.length <= 30 * 16000
    ) {
      const plain = await transcribe(audio, {
        task: "transcribe",
        return_timestamps: false,
      });
      output = recognitionOutputSchema.parse({ ...plain, chunks: [] });
    }
    self.postMessage({ type: "result", output });
  } catch {
    recognizer = null;
    self.postMessage({ type: "error" });
  }
};
