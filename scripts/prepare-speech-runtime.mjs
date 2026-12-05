import { copyFile, mkdir, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const fromTransformers = createRequire(
  require.resolve("@huggingface/transformers"),
);
const runtime = dirname(fromTransformers.resolve("onnxruntime-web"));
const target = fileURLToPath(
  new URL("../public/speech-runtime/", import.meta.url),
);
const files = (await readdir(runtime)).filter((name) =>
  /^ort-wasm-simd-threaded(?:\.[a-z]+)?\.(?:wasm|mjs)$/.test(name),
);
if (!files.some((name) => name.endsWith(".wasm")))
  throw new Error("The locked speech runtime is missing.");
await mkdir(target, { recursive: true });
await Promise.all(
  files.map((name) => copyFile(join(runtime, name), join(target, name))),
);
