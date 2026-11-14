import { EMOTIONS } from "@voice-line/config/emotions.js";
import { buildDetrioFile } from "./detrioFormat.js";
import { renderPreviewBlob } from "./overview.js";

const FRAME_STEP_MS = 33;
const SPEECH_BITS_PER_SECOND = 24000;
const AUDIO_TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];

const emotionIndex = (key) => {
  const index = EMOTIONS.findIndex((emotion) => emotion.key === key);
  return index < 0 ? null : index;
};

export function frameToRecord(frame, timeMs) {
  const { features, visual, emotion, signal } = frame;
  return {
    timeMs,
    f0: features.pitch.f0,
    centroid: features.timbre.centroid,
    db: features.dynamics.db,
    tension: visual.tension,
    isActive: features.form.isActive,
    onset: features.rhythm.onset,
    segmentBoundary: features.form.segmentBoundary,
    isVoiced: signal.isVoiced,
    syllableRate: features.rhythm.syllableRate,
    hnr: features.harmony.hnr,
    flatness: features.texture.flatness,
    attackMs: features.articulation.attackTimeMs,
    source: features.source,
    emotionIndex: emotion.current ? emotionIndex(emotion.current) : null,
  };
}

export function canCaptureAudio() {
  return typeof MediaRecorder !== "undefined" && AUDIO_TYPES.some((type) => MediaRecorder.isTypeSupported(type));
}

export function createGraphCapture({ graph, subtitles, getLook }) {
  const capture = { isCapturing: false, startedAt: 0 };
  let frames = [];
  let captions = [];
  let lastFrameMs = -Infinity;
  let lastCaption = "";
  let recorder = null;
  let chunks = [];
  let stopFrames = null;
  let stopCaptions = null;
  let options = {};

  const addFrame = (frame) => {
    const timeMs = frame.now - capture.startedAt;
    if (timeMs - lastFrameMs < FRAME_STEP_MS) return;
    lastFrameMs = timeMs;
    frames.push(frameToRecord(frame, timeMs));
  };

  const addCaption = (state) => {
    const text = `${state.finalText} ${state.interimText}`.trim();
    if (text === lastCaption) return;
    lastCaption = text;
    captions.push({ timeMs: Math.round(performance.now() - capture.startedAt), text });
  };

  capture.start = ({ audioTrack = null, source, sourceName } = {}) => {
    frames = [];
    captions = [];
    chunks = [];
    lastFrameMs = -Infinity;
    lastCaption = "";
    options = { source, sourceName };
    capture.startedAt = performance.now();
    capture.isCapturing = true;
    stopFrames = graph.onFrame(addFrame);
    stopCaptions = subtitles.onText(addCaption);
    if (audioTrack && canCaptureAudio()) {
      const mimeType = AUDIO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      recorder = new MediaRecorder(new MediaStream([audioTrack]), { mimeType, audioBitsPerSecond: SPEECH_BITS_PER_SECOND });
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.start(500);
    }
  };

  const stopRecorder = () =>
    new Promise((resolve) => {
      if (!recorder) return resolve(null);
      const finished = recorder;
      recorder = null;
      finished.addEventListener("stop", () => resolve(new Blob(chunks, { type: finished.mimeType })));
      finished.stop();
    });

  capture.stop = async ({ audioBlob = null } = {}) => {
    if (!capture.isCapturing) return null;
    capture.isCapturing = false;
    stopFrames?.();
    stopCaptions?.();
    const recorded = await stopRecorder();
    const sound = audioBlob || recorded;
    if (!sound || !frames.length) return null;
    const look = getLook();
    const previewBlob = await renderPreviewBlob(frames, look.tensionScale);
    return buildDetrioFile({
      audioBlob: sound,
      frames,
      subtitles: captions,
      look,
      source: options.source,
      sourceName: options.sourceName,
      language: subtitles.settings.language,
      previewBlob,
    });
  };

  capture.cancel = () => {
    capture.isCapturing = false;
    stopFrames?.();
    stopCaptions?.();
    stopRecorder();
  };

  return capture;
}
