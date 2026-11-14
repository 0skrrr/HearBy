import { appendWithoutRepeat, collapseRepeats } from "./repeats.js";

const RESTART_DELAY_MS = 250;
const RESTART_AFTER_NETWORK_ERROR_MS = 3000;
const KEPT_FINAL_CHARACTERS = 140;
const TEXT_HOLD_MS = 6000;
const AVAILABILITY_TIMEOUT_MS = 3000;
const INSTALL_TIMEOUT_MS = 90000;
const NETWORK_FAILURES_BEFORE_GIVING_UP = 2;
const SETTINGS_KEY = "detrio-voice-line-subtitles";
const ESTIMATED_MS_PER_WORD = 350;
const INTERIM_DELAY_MS = 300;

export const SUBTITLE_LANGUAGES = [
  { code: "en-US", name: "English" },
  { code: "cs-CZ", name: "Čeština" },
  { code: "sk-SK", name: "Slovenčina" },
  { code: "de-DE", name: "Deutsch" },
];

const DEFAULT_SETTINGS = { enabled: false, language: "en-US" };

const STOPPING_ERRORS = {
  "not-allowed": "Subtitles were blocked. Allow the microphone and open the page from localhost or HTTPS.",
  "service-not-allowed": "This browser does not allow speech recognition on this page.",
  "language-not-supported": "This browser cannot transcribe that language. Pick another one.",
  "audio-capture": "No microphone was found for subtitles.",
};

const CLOUD_UNREACHABLE_NOTE =
  "This browser can't reach its speech service and has no on-device model for this language. Use Google Chrome or Edge, check the internet or VPN, or pick English.";

const IGNORED_ERRORS = new Set(["no-speech", "aborted"]);

export function loadSubtitleSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    const language = SUBTITLE_LANGUAGES.some((option) => option.code === saved.language) ? saved.language : DEFAULT_SETTINGS.language;
    return { enabled: saved.enabled === true, language };
  } catch (error) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSubtitleSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    settings.notSaved = true;
  }
}

function withTimeout(promise, milliseconds, fallback) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), milliseconds))]).catch(() => fallback);
}

async function onDeviceStatus(Recognition, language) {
  if (typeof Recognition.available !== "function") return "unavailable";
  return withTimeout(Recognition.available({ langs: [language], processLocally: true }), AVAILABILITY_TIMEOUT_MS, "unavailable");
}

async function installOnDevice(Recognition, language) {
  if (typeof Recognition.install !== "function") return false;
  return withTimeout(Recognition.install({ langs: [language], processLocally: true }), INSTALL_TIMEOUT_MS, false);
}

function keepRecentWords(text) {
  if (text.length <= KEPT_FINAL_CHARACTERS) return text;
  const tail = text.slice(-KEPT_FINAL_CHARACTERS);
  const firstSpace = tail.indexOf(" ");
  return `…${firstSpace >= 0 ? tail.slice(firstSpace + 1) : tail}`;
}

export function createLiveSubtitles({ onChange, onUtterance = () => {} }) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const subtitles = {
    isSupported: Boolean(Recognition),
    isListening: false,
    finalText: "",
    interimText: "",
    note: "",
    isOnDevice: false,
  };
  let request = null;
  let recognition = null;
  let session = 0;
  let restartTimer = 0;
  let clearTimer = 0;
  let restartDelayMs = RESTART_DELAY_MS;
  let networkFailures = 0;
  let segmentStartedAtMs = null;

  const publish = () => onChange(subtitles);

  const clearText = () => {
    subtitles.finalText = "";
    subtitles.interimText = "";
  };

  const holdTextThenClear = () => {
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      clearText();
      publish();
    }, TEXT_HOLD_MS);
  };

  const handleResult = (event) => {
    let interim = "";
    const nowMs = performance.now();
    for (let index = event.resultIndex; index < event.results.length; index++) {
      const result = event.results[index];
      const words = result[0].transcript.trim();
      if (!words) continue;
      if (result.isFinal) {
        subtitles.finalText = keepRecentWords(appendWithoutRepeat(subtitles.finalText, words));
        const startedAtMs = segmentStartedAtMs ?? nowMs - words.split(" ").length * ESTIMATED_MS_PER_WORD;
        segmentStartedAtMs = null;
        onUtterance({ text: words, startedAtMs, endedAtMs: nowMs });
      } else {
        interim = `${interim} ${words}`.trim();
        if (segmentStartedAtMs == null) segmentStartedAtMs = nowMs - INTERIM_DELAY_MS;
      }
    }
    subtitles.interimText = collapseRepeats(interim);
    subtitles.note = "";
    restartDelayMs = RESTART_DELAY_MS;
    networkFailures = 0;
    holdTextThenClear();
    publish();
  };

  const handleError = (event) => {
    if (IGNORED_ERRORS.has(event.error)) return;
    if (STOPPING_ERRORS[event.error]) {
      request = null;
      subtitles.note = STOPPING_ERRORS[event.error];
    } else if (event.error === "network") {
      networkFailures++;
      restartDelayMs = RESTART_AFTER_NETWORK_ERROR_MS;
      if (networkFailures >= NETWORK_FAILURES_BEFORE_GIVING_UP) request = null;
      subtitles.note = request ? "Can't reach the speech service. Retrying…" : CLOUD_UNREACHABLE_NOTE;
    } else {
      restartDelayMs = RESTART_AFTER_NETWORK_ERROR_MS;
      subtitles.note = `Subtitles paused (${event.error}). Retrying…`;
    }
    publish();
  };

  const startRecognition = () => {
    if (!request) return;
    const current = ++session;
    const instance = new Recognition();
    instance.lang = request.language;
    instance.continuous = true;
    instance.interimResults = true;
    instance.maxAlternatives = 1;
    if (request.processLocally) instance.processLocally = true;
    instance.onstart = () => {
      if (current !== session) return;
      subtitles.isListening = true;
      publish();
    };
    instance.onresult = (event) => {
      if (current === session) handleResult(event);
    };
    instance.onerror = (event) => {
      if (current === session) handleError(event);
    };
    instance.onend = () => {
      if (current !== session) return;
      subtitles.isListening = false;
      if (request) restartTimer = setTimeout(startRecognition, restartDelayMs);
      publish();
    };
    recognition = instance;
    try {
      if (request.audioTrack) instance.start(request.audioTrack);
      else instance.start();
    } catch (trackError) {
      try {
        instance.start();
      } catch (error) {
        request = null;
        subtitles.note = "Subtitles could not start in this browser.";
        publish();
      }
    }
  };

  subtitles.stop = () => {
    request = null;
    session++;
    clearTimeout(restartTimer);
    if (recognition) {
      try {
        recognition.abort();
      } catch (error) {
        recognition.aborted = true;
      }
      recognition = null;
    }
    subtitles.isListening = false;
    subtitles.interimText = "";
    subtitles.note = "";
    publish();
  };

  const chooseOnDevice = async (language, isCurrent) => {
    const status = await onDeviceStatus(Recognition, language);
    if (status === "available") return true;
    if (status !== "downloadable" && status !== "downloading") return false;
    subtitles.note = "Downloading the on-device speech model…";
    publish();
    const installed = await installOnDevice(Recognition, language);
    return Boolean(installed) && isCurrent() && (await onDeviceStatus(Recognition, language)) === "available";
  };

  subtitles.start = async ({ language, audioTrack, note = "Listening for speech…" }) => {
    subtitles.stop();
    clearText();
    if (!Recognition) {
      subtitles.note = "This browser has no speech recognition. Use Chrome, Edge or Safari for subtitles.";
      publish();
      return;
    }
    const startedSession = session;
    const isCurrent = () => startedSession === session;
    const processLocally = await chooseOnDevice(language, isCurrent);
    if (!isCurrent()) return;
    request = { language, audioTrack, processLocally };
    subtitles.isOnDevice = processLocally;
    restartDelayMs = RESTART_DELAY_MS;
    networkFailures = 0;
    subtitles.note = processLocally ? `${note} · on this device` : note;
    publish();
    startRecognition();
  };

  subtitles.showNote = (note) => {
    subtitles.note = note;
    publish();
  };

  return subtitles;
}
