import { SAMPLE_RATE } from "./schema";

/** Decode the saved original locally. This never opens the microphone or uploads media. */
export async function decodeSpeech(
  blob: Blob,
): Promise<Float32Array<ArrayBuffer>> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    if (
      !Number.isFinite(decoded.duration) ||
      decoded.duration <= 0 ||
      decoded.duration > 620
    )
      throw new Error("Unsupported recording duration.");
    const offline = new OfflineAudioContext(
      1,
      Math.ceil(decoded.duration * SAMPLE_RATE),
      SAMPLE_RATE,
    );
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    const mono = await offline.startRendering();
    return mono.getChannelData(0).slice();
  } finally {
    await context.close();
  }
}
