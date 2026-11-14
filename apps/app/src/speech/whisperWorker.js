import { env, pipeline } from "@huggingface/transformers";

const GPU_MODEL = { id: "onnx-community/whisper-small", device: "webgpu", dtype: { encoder_model: "q4", decoder_model_merged: "q4" } };
const CPU_MODEL = { id: "onnx-community/whisper-base", device: "wasm", dtype: { encoder_model: "q8", decoder_model_merged: "q8" } };
const GPU_RUNTIME = "ort-wasm-simd-threaded.asyncify";
const CPU_RUNTIME = "ort-wasm-simd-threaded";
const MODEL_SAMPLE_RATE = 16000;
const WARM_UP_SECONDS = 1;
const TOKENS_PER_SECOND = 7;
const EXTRA_TOKENS = 10;
const MOST_TOKENS = 160;
const NO_REPEAT_WORD_PIECES = 4;
const SPARE_CPU_THREADS = 2;
const MOST_CPU_THREADS = 8;

const origin = self.location.origin;

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = "/models/";
env.useBrowserCache = false;

let loading = null;

async function hasGpu() {
  try {
    return Boolean(self.navigator?.gpu && (await self.navigator.gpu.requestAdapter()));
  } catch (error) {
    return false;
  }
}

async function hasModelFiles(model) {
  try {
    const response = await fetch(`/models/${model.id}/onnx/encoder_model_${model.dtype.encoder_model === "q8" ? "quantized" : model.dtype.encoder_model}.onnx`, { method: "HEAD" });
    return response.ok && !(response.headers.get("content-type") || "").includes("text/html");
  } catch (error) {
    return false;
  }
}

function useRuntime(name) {
  env.backends.onnx.wasm.wasmPaths = { mjs: `${origin}/ort/${name}.mjs`, wasm: `${origin}/ort/${name}.wasm` };
  if (self.crossOriginIsolated) {
    const cores = self.navigator?.hardwareConcurrency || 4;
    env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(MOST_CPU_THREADS, cores - SPARE_CPU_THREADS));
  }
}

const transcribeWith = (recognise, audio, language) =>
  recognise(audio, {
    language,
    task: "transcribe",
    return_timestamps: false,
    max_new_tokens: Math.min(MOST_TOKENS, Math.ceil((audio.length / MODEL_SAMPLE_RATE) * TOKENS_PER_SECOND) + EXTRA_TOKENS),
    no_repeat_ngram_size: NO_REPEAT_WORD_PIECES,
  });

async function open(model) {
  const recognise = await pipeline("automatic-speech-recognition", model.id, { dtype: model.dtype, device: model.device });
  await transcribeWith(recognise, new Float32Array(MODEL_SAMPLE_RATE * WARM_UP_SECONDS), "en");
  return { recognise, model };
}

async function loadBest() {
  const gpu = (await hasGpu()) && (await hasModelFiles(GPU_MODEL));
  useRuntime(gpu ? GPU_RUNTIME : CPU_RUNTIME);
  if (gpu) {
    try {
      return await open(GPU_MODEL);
    } catch (error) {
      self.postMessage({ type: "note", message: `GPU model failed, using the CPU model: ${String(error?.message || error)}` });
    }
  }
  return open(CPU_MODEL);
}

const load = () => {
  loading ??= loadBest().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
};

self.addEventListener("message", async ({ data }) => {
  if (data.type === "load") {
    try {
      const started = performance.now();
      const { model } = await load();
      self.postMessage({
        type: "ready",
        loadMs: Math.round(performance.now() - started),
        device: model.device,
        model: model.id,
        threads: env.backends.onnx.wasm.numThreads ?? 1,
      });
    } catch (error) {
      self.postMessage({ type: "error", message: String(error?.message || error) });
    }
    return;
  }
  if (data.type === "transcribe") {
    try {
      const { recognise } = await load();
      const started = performance.now();
      const result = await transcribeWith(recognise, data.audio, data.language);
      self.postMessage({ type: "text", id: data.id, text: result.text, tookMs: Math.round(performance.now() - started) });
    } catch (error) {
      self.postMessage({ type: "text", id: data.id, text: "", error: String(error?.message || error) });
    }
  }
});
