import { copyFileSync, createWriteStream, existsSync, mkdirSync, realpathSync, renameSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const SHARED_FILES = [
  "config.json",
  "generation_config.json",
  "preprocessor_config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "added_tokens.json",
  "special_tokens_map.json",
  "normalizer.json",
];

const MODELS = [
  {
    id: "onnx-community/whisper-base",
    revision: "27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c",
    files: [...SHARED_FILES, "onnx/encoder_model_quantized.onnx", "onnx/decoder_model_merged_quantized.onnx"],
    isRequired: true,
  },
  {
    id: "onnx-community/whisper-small",
    revision: "main",
    files: [...SHARED_FILES, "onnx/encoder_model_q4.onnx", "onnx/decoder_model_merged_q4.onnx"],
    isRequired: false,
  },
];

const RUNTIME_FILES = [
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
];

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const runtimeFolder = join(appRoot, "public/ort");

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

async function download(model, file) {
  const target = join(appRoot, "public/models", model.id, file);
  if (existsSync(target) && statSync(target).size > 0) return statSync(target).size;
  mkdirSync(dirname(target), { recursive: true });
  const url = `https://huggingface.co/${model.id}/resolve/${model.revision}/${file}`;
  console.log(`  downloading ${model.id}/${file}…`);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${model.id}/${file}: HTTP ${response.status}`);
  const partial = `${target}.partial`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(partial));
  renameSync(partial, target);
  const size = statSync(target).size;
  console.log(`  downloaded ${model.id}/${file} (${megabytes(size)})`);
  return size;
}

async function fetchModel(model) {
  let bytes = 0;
  for (const file of model.files) bytes += await download(model, file);
  return bytes;
}

function copyRuntime() {
  const transformers = realpathSync(join(appRoot, "node_modules/@huggingface/transformers"));
  const runtimeDist = join(transformers, "../../onnxruntime-web/dist");
  mkdirSync(runtimeFolder, { recursive: true });
  let total = 0;
  for (const file of RUNTIME_FILES) {
    copyFileSync(join(runtimeDist, file), join(runtimeFolder, file));
    total += statSync(join(runtimeFolder, file)).size;
  }
  return total;
}

for (const model of MODELS) {
  try {
    const bytes = await fetchModel(model);
    console.log(`Speech model ready: ${model.id} ${megabytes(bytes)}`);
  } catch (error) {
    if (model.isRequired) throw error;
    console.warn(`Speech model ${model.id} not downloaded (${error.message}). Subtitles use the smaller model until it is.`);
  }
}
console.log(`Speech runtime ready: ${megabytes(copyRuntime())}`);
