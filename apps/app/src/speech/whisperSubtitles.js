import { appendWithoutRepeat, collapseRepeats } from "@voice-line/speech/repeats.js";

const MODEL_SAMPLE_RATE = 16000;
const PROCESSOR_FRAMES = 4096;
const FIRST_UPDATE_AFTER_MS = 500;
const SHORTEST_UPDATE_GAP_MS = 400;
const UPDATE_GAP_PER_TRANSCRIBE = 1.3;
const UPDATE_CHECK_MS = 100;
const SILENCE_ENDS_PHRASE_MS = 450;
const LONGEST_PHRASE_SECONDS = 8;
const PRE_ROLL_SECONDS = 0.4;
const SHORTEST_SPEECH_MS = 250;
const LOWEST_SPEECH_RMS = 0.006;
const SPEECH_OVER_NOISE = 2.5;
const NOISE_FLOOR_SMOOTHING = 0.02;
const PEAK_TARGET = 0.9;
const KEPT_FINAL_CHARACTERS = 140;
const TEXT_HOLD_MS = 6000;

const WHISPER_LANGUAGE = { "en-US": "en", "cs-CZ": "cs", "sk-SK": "sk", "de-DE": "de" };

const PHANTOM_LINES = [
  /thanks? (you )?for watching/i,
  /^thank you\.?$/i,
  /^you\.?$/i,
  /subtitles? (by|from)/i,
  /amara\.org/i,
  /titulky vytvořil/i,
  /titulky z/i,
  /untertitel/i,
  /^\[.*\]$/,
  /^\(.*\)$/,
  /^[.…\s-]*$/,
];

function keepRecentWords(text) {
  if (text.length <= KEPT_FINAL_CHARACTERS) return text;
  const tail = text.slice(-KEPT_FINAL_CHARACTERS);
  const firstSpace = tail.indexOf(" ");
  return `…${firstSpace >= 0 ? tail.slice(firstSpace + 1) : tail}`;
}

const cleanText = (text) => {
  const trimmed = collapseRepeats(text);
  return PHANTOM_LINES.some((pattern) => pattern.test(trimmed)) ? "" : trimmed;
};

function downsample(samples, fromRate) {
  if (fromRate === MODEL_SAMPLE_RATE) return Float32Array.from(samples);
  const ratio = fromRate / MODEL_SAMPLE_RATE;
  const output = new Float32Array(Math.floor(samples.length / ratio));
  for (let index = 0; index < output.length; index++) {
    const start = Math.floor(index * ratio);
    const end = Math.min(samples.length, Math.floor((index + 1) * ratio));
    let sum = 0;
    for (let sample = start; sample < end; sample++) sum += samples[sample];
    output[index] = sum / Math.max(1, end - start);
  }
  return output;
}

function joinChunks(chunks) {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const joined = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    joined.set(chunk, offset);
    offset += chunk.length;
  }
  let peak = 0;
  for (const sample of joined) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0) for (let index = 0; index < joined.length; index++) joined[index] *= PEAK_TARGET / peak;
  return joined;
}

const rootMeanSquare = (samples) => {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / Math.max(1, samples.length));
};

export function createWhisperSubtitles({ onChange }) {
  const subtitles = {
    isSupported: typeof Worker !== "undefined" && typeof WebAssembly !== "undefined",
    isListening: false,
    finalText: "",
    interimText: "",
    note: "",
    isOnDevice: true,
    isModelReady: false,
    modelDevice: null,
    modelName: null,
    lastTranscribeMs: null,
    input: { level: 0, threshold: 0, contextState: "closed", phraseMs: 0 },
  };
  let worker = null;
  let modelReady = null;
  let nextRequestId = 1;
  const pendingRequests = new Map();
  let capture = null;
  let session = 0;
  let clearTimer = 0;

  const publish = () => onChange(subtitles);

  const holdTextThenClear = () => {
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      subtitles.finalText = "";
      subtitles.interimText = "";
      publish();
    }, TEXT_HOLD_MS);
  };

  const startWorker = () => {
    if (modelReady) return modelReady;
    worker = new Worker(new URL("./whisperWorker.js", import.meta.url), { type: "module" });
    modelReady = new Promise((resolve, reject) => {
      worker.addEventListener("message", ({ data }) => {
        if (data.type === "ready") {
          subtitles.isModelReady = true;
          subtitles.modelDevice = data.device;
          subtitles.modelName = data.model;
          resolve(data);
        } else if (data.type === "error") {
          reject(new Error(data.message));
        } else if (data.type === "text") {
          subtitles.lastTranscribeMs = data.tookMs ?? null;
          subtitles.lastError = data.error ?? null;
          pendingRequests.get(data.id)?.(data.text || "");
          pendingRequests.delete(data.id);
        }
      });
    });
    worker.postMessage({ type: "load" });
    return modelReady;
  };

  const transcribe = (audio, language) =>
    new Promise((resolve) => {
      const id = nextRequestId++;
      pendingRequests.set(id, resolve);
      worker.postMessage({ type: "transcribe", id, audio, language: WHISPER_LANGUAGE[language] || "en" }, [audio.buffer]);
    });

  const stopCapture = () => {
    if (!capture) return;
    clearInterval(capture.timer);
    capture.processor.onaudioprocess = null;
    try {
      capture.source.disconnect();
      capture.processor.disconnect();
      capture.silent.disconnect();
    } catch (error) {
      capture.disconnected = true;
    }
    capture.context.close().catch(() => null);
    capture = null;
  };

  const startCapture = (audioTrack, language, currentSession) => {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const source = context.createMediaStreamSource(new MediaStream([audioTrack]));
    const processor = context.createScriptProcessor(PROCESSOR_FRAMES, 1, 1);
    const silent = context.createGain();
    silent.gain.value = 0;
    source.connect(processor);
    processor.connect(silent);
    silent.connect(context.destination);
    context.resume().catch(() => null);

    const phrase = { chunks: [], speechMs: 0, lastSpeechAt: 0, startedAt: 0 };
    const preRoll = [];
    let noiseFloor = LOWEST_SPEECH_RMS;
    let workerBusy = false;
    let finalWaiting = null;
    let lastUpdateAt = 0;

    const resetPhrase = () => {
      phrase.chunks = [];
      phrase.speechMs = 0;
      phrase.startedAt = 0;
    };

    const runFinal = async (audio) => {
      workerBusy = true;
      const text = cleanText(await transcribe(audio, language));
      workerBusy = false;
      if (currentSession !== session) return;
      if (text) subtitles.finalText = keepRecentWords(appendWithoutRepeat(subtitles.finalText, text));
      if (!phrase.chunks.length) subtitles.interimText = "";
      holdTextThenClear();
      publish();
      runWaitingFinal();
    };

    const runWaitingFinal = () => {
      if (!finalWaiting || workerBusy) return;
      const audio = finalWaiting;
      finalWaiting = null;
      runFinal(audio);
    };

    const finishPhrase = () => {
      if (!phrase.chunks.length || phrase.speechMs < SHORTEST_SPEECH_MS) {
        resetPhrase();
        return;
      }
      const audio = joinChunks(phrase.chunks);
      resetPhrase();
      finalWaiting = finalWaiting ? joinChunks([finalWaiting, audio]) : audio;
      runWaitingFinal();
    };

    const updateInterim = async () => {
      if (workerBusy || finalWaiting || !phrase.chunks.length || phrase.speechMs < SHORTEST_SPEECH_MS) return;
      const now = performance.now();
      if (now - phrase.startedAt < FIRST_UPDATE_AFTER_MS) return;
      const gap = Math.max(SHORTEST_UPDATE_GAP_MS, (subtitles.lastTranscribeMs || 0) * UPDATE_GAP_PER_TRANSCRIBE);
      if (now - lastUpdateAt < gap) return;
      lastUpdateAt = now;
      workerBusy = true;
      const startedFor = phrase.startedAt;
      const text = cleanText(await transcribe(joinChunks(phrase.chunks), language));
      workerBusy = false;
      if (currentSession === session && phrase.chunks.length && phrase.startedAt === startedFor) {
        subtitles.interimText = text;
        subtitles.note = "";
        holdTextThenClear();
        publish();
      }
      runWaitingFinal();
    };

    processor.onaudioprocess = (event) => {
      const samples = downsample(event.inputBuffer.getChannelData(0), context.sampleRate);
      const chunkMs = (samples.length / MODEL_SAMPLE_RATE) * 1000;
      const level = rootMeanSquare(samples);
      const threshold = Math.max(LOWEST_SPEECH_RMS, noiseFloor * SPEECH_OVER_NOISE);
      const isSpeech = level > threshold;
      subtitles.input = { level, threshold, contextState: context.state, phraseMs: phrase.speechMs };
      if (!isSpeech) noiseFloor += (level - noiseFloor) * NOISE_FLOOR_SMOOTHING;
      const now = performance.now();

      if (isSpeech) {
        if (!phrase.chunks.length) {
          phrase.chunks.push(...preRoll);
          phrase.startedAt = now;
        }
        phrase.speechMs += chunkMs;
        phrase.lastSpeechAt = now;
      }
      if (phrase.chunks.length) {
        phrase.chunks.push(samples);
        const phraseSeconds = (now - phrase.startedAt) / 1000;
        if (now - phrase.lastSpeechAt > SILENCE_ENDS_PHRASE_MS || phraseSeconds > LONGEST_PHRASE_SECONDS) finishPhrase();
      } else {
        preRoll.push(samples);
        while (preRoll.reduce((sum, chunk) => sum + chunk.length, 0) > PRE_ROLL_SECONDS * MODEL_SAMPLE_RATE) preRoll.shift();
      }
    };

    capture = { context, source, processor, silent, timer: setInterval(updateInterim, UPDATE_CHECK_MS) };
  };

  subtitles.stop = () => {
    session++;
    stopCapture();
    subtitles.isListening = false;
    subtitles.interimText = "";
    subtitles.note = "";
    publish();
  };

  subtitles.start = async ({ language, audioTrack, note = "Listening for speech…" }) => {
    subtitles.stop();
    subtitles.finalText = "";
    const currentSession = session;
    if (!subtitles.isSupported) {
      subtitles.note = "This device can't run the built-in speech model.";
      publish();
      return;
    }
    if (!audioTrack) {
      subtitles.note = "No sound to subtitle yet.";
      publish();
      return;
    }
    if (!subtitles.isModelReady) {
      subtitles.note = "Loading the built-in speech model (the first time takes a moment)…";
      publish();
    }
    try {
      await startWorker();
    } catch (error) {
      subtitles.note = "The built-in speech model could not load. Switch to system speech in customization.";
      publish();
      return;
    }
    if (currentSession !== session) return;
    startCapture(audioTrack, language, currentSession);
    subtitles.isListening = true;
    subtitles.note = `${note} · ${subtitles.modelDevice === "webgpu" ? "built-in model (GPU)" : "built-in model"}`;
    publish();
  };

  subtitles.showNote = (note) => {
    subtitles.note = note;
    publish();
  };

  subtitles.preload = () => {
    if (subtitles.isSupported) startWorker().catch(() => null);
  };

  return subtitles;
}
