import { SpeechRecognition } from "@capacitor-community/speech-recognition";
import { appendWithoutRepeat, collapseRepeats } from "@voice-line/speech/repeats.js";

const WATCH_INTERVAL_MS = 700;
const QUICK_RESTARTS_BEFORE_PAUSE = 4;
const QUICK_RESTART_MS = 2500;
const PAUSE_AFTER_FAILURES_MS = 4000;
const KEPT_FINAL_CHARACTERS = 140;
const TEXT_HOLD_MS = 6000;

function keepRecentWords(text) {
  if (text.length <= KEPT_FINAL_CHARACTERS) return text;
  const tail = text.slice(-KEPT_FINAL_CHARACTERS);
  const firstSpace = tail.indexOf(" ");
  return `…${firstSpace >= 0 ? tail.slice(firstSpace + 1) : tail}`;
}

export function createNativeSubtitles({ onChange }) {
  const subtitles = {
    isSupported: true,
    isListening: false,
    finalText: "",
    interimText: "",
    note: "",
    isOnDevice: true,
  };
  let request = null;
  let watchTimer = 0;
  let clearTimer = 0;
  let pausedUntil = 0;
  let lastStartAt = 0;
  let quickRestarts = 0;
  let listenersReady = null;

  const publish = () => onChange(subtitles);

  const holdTextThenClear = () => {
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      subtitles.finalText = "";
      subtitles.interimText = "";
      publish();
    }, TEXT_HOLD_MS);
  };

  const commitPhrase = () => {
    if (!subtitles.interimText) return;
    subtitles.finalText = keepRecentWords(appendWithoutRepeat(subtitles.finalText, subtitles.interimText));
    subtitles.interimText = "";
    holdTextThenClear();
  };

  const connectListeners = () => {
    listenersReady ??= Promise.all([
      SpeechRecognition.addListener("partialResults", ({ matches }) => {
        const words = (matches?.[0] || "").trim();
        if (!request || !words) return;
        subtitles.interimText = collapseRepeats(words);
        subtitles.note = "";
        quickRestarts = 0;
        holdTextThenClear();
        publish();
      }),
      SpeechRecognition.addListener("listeningState", ({ status }) => {
        subtitles.isListening = status === "started";
        publish();
      }),
    ]);
    return listenersReady;
  };

  const listenOnce = async () => {
    if (!request) return;
    const now = Date.now();
    quickRestarts = now - lastStartAt < QUICK_RESTART_MS ? quickRestarts + 1 : 0;
    lastStartAt = now;
    if (quickRestarts >= QUICK_RESTARTS_BEFORE_PAUSE) {
      quickRestarts = 0;
      pausedUntil = now + PAUSE_AFTER_FAILURES_MS;
      subtitles.note = "No speech heard. Still listening…";
      publish();
      return;
    }
    try {
      await SpeechRecognition.start({ language: request.language, maxResults: 1, partialResults: true, popup: false });
    } catch (error) {
      pausedUntil = Date.now() + PAUSE_AFTER_FAILURES_MS;
      subtitles.note = "Subtitles paused. Retrying…";
      publish();
    }
  };

  const watch = async () => {
    if (!request || Date.now() < pausedUntil) return;
    const { listening } = await SpeechRecognition.isListening().catch(() => ({ listening: false }));
    if (!request || listening) return;
    commitPhrase();
    publish();
    listenOnce();
  };

  subtitles.stop = () => {
    request = null;
    clearInterval(watchTimer);
    SpeechRecognition.stop().catch(() => null);
    subtitles.isListening = false;
    commitPhrase();
    subtitles.note = "";
    publish();
  };

  subtitles.start = async ({ language, note = "Listening for speech…" }) => {
    subtitles.stop();
    subtitles.finalText = "";
    subtitles.interimText = "";
    const { available } = await SpeechRecognition.available().catch(() => ({ available: false }));
    if (!available) {
      subtitles.note = "This phone has no speech recognition service. Install or enable Google speech services.";
      publish();
      return;
    }
    const permission = await SpeechRecognition.requestPermissions().catch(() => ({ speechRecognition: "denied" }));
    if (permission.speechRecognition !== "granted") {
      subtitles.note = "Subtitles need microphone access. Allow it for HearBy in the phone's settings.";
      publish();
      return;
    }
    await connectListeners();
    request = { language };
    pausedUntil = 0;
    quickRestarts = 0;
    subtitles.note = note;
    publish();
    listenOnce();
    watchTimer = setInterval(watch, WATCH_INTERVAL_MS);
  };

  subtitles.showNote = (note) => {
    subtitles.note = note;
    publish();
  };

  return subtitles;
}
