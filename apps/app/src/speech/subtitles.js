import { Capacitor } from "@capacitor/core";
import {
  SUBTITLE_LANGUAGES,
  createLiveSubtitles,
  loadSubtitleSettings,
  saveSubtitleSettings,
} from "@voice-line/speech/liveSubtitles.js";
import { createSubtitlesView } from "@voice-line/ui/subtitlesView.js";
import { all, setPressed } from "../dom.js";
import { createNativeSubtitles } from "./nativeSubtitles.js";
import { createWhisperSubtitles } from "./whisperSubtitles.js";
import { t, translateNote, currentLanguage, onLanguageChange } from "../i18n/language.js";

const SUBTITLE_SETTINGS_KEY = "detrio-voice-line-subtitles";
const SUBTITLE_LANGUAGE_FOR_APP = { cs: "cs-CZ", en: "en-US" };
const ENGINE_KEY = "detrio-app-subtitle-engine";
const ENGINES = ["model", "system"];
const STATUS_TIMEOUT_MS = 3000;
const INSTALL_TIMEOUT_MS = 180000;

const withTimeout = (promise, milliseconds, fallback) =>
  Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(fallback), milliseconds))]).catch(() => fallback);

const defaultEngine = () => (Capacitor.isNativePlatform() ? "system" : "model");

function loadEngineChoice() {
  try {
    const saved = localStorage.getItem(ENGINE_KEY);
    return ENGINES.includes(saved) ? saved : defaultEngine();
  } catch (error) {
    return defaultEngine();
  }
}

function saveEngineChoice(choice) {
  try {
    localStorage.setItem(ENGINE_KEY, choice);
  } catch (error) {
    return;
  }
}

function hasSavedSubtitleSettings() {
  try {
    return Boolean(localStorage.getItem(SUBTITLE_SETTINGS_KEY));
  } catch (error) {
    return false;
  }
}

async function installAllLanguages(showNote) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (typeof Recognition?.available !== "function" || typeof Recognition?.install !== "function") return;
  const codes = SUBTITLE_LANGUAGES.map((language) => language.code);
  const statuses = await Promise.all(
    codes.map((code) => withTimeout(Recognition.available({ langs: [code], processLocally: true }), STATUS_TIMEOUT_MS, "unavailable")),
  );
  const missing = codes.filter((code, index) => statuses[index] === "downloadable" || statuses[index] === "downloading");
  if (!missing.length) return;
  showNote(t("note.install"));
  await withTimeout(Recognition.install({ langs: missing, processLocally: true }), INSTALL_TIMEOUT_MS, false);
}

export function createSubtitles({ graph }) {
  const settings = loadSubtitleSettings();
  if (!hasSavedSubtitleSettings()) settings.language = SUBTITLE_LANGUAGE_FOR_APP[currentLanguage()] || settings.language;
  const isNative = Capacitor.isNativePlatform();
  const showSubtitles = createSubtitlesView(() => settings.enabled);
  const textListeners = new Set();
  let lastState = null;
  const showText = (state) => {
    lastState = state;
    const shown = { ...state, note: translateNote(state.note) };
    showSubtitles(shown);
    for (const listener of textListeners) listener(shown);
  };
  onLanguageChange(() => {
    const matching = SUBTITLE_LANGUAGE_FOR_APP[currentLanguage()];
    if (matching && matching !== settings.language) {
      settings.language = matching;
      saveSubtitleSettings(settings);
      syncedState = "";
      queueMicrotask(() => subtitles.sync());
    }
    if (lastState) showText(lastState);
    queueMicrotask(() => refreshControls());
  });
  const engines = {
    model: () => createWhisperSubtitles({ onChange: showText }),
    system: () => (isNative ? createNativeSubtitles({ onChange: showText }) : createLiveSubtitles({ onChange: showText })),
  };
  const createdEngines = {};
  const engineFor = (choice) => (createdEngines[choice] ??= engines[choice]());
  let engineChoice = loadEngineChoice();
  let engine = engineFor(engineChoice);
  const subtitles = { settings, languages: SUBTITLE_LANGUAGES, engine, engineChoice };
  let syncedState = "";
  let languagesReady = null;

  const refreshControls = () => {
    for (const button of all("[data-subtitles-toggle]")) setPressed(button, settings.enabled);
    const chevron = document.getElementById("overlay-subtitle-languages");
    if (chevron) chevron.hidden = !settings.enabled;
    const menu = document.getElementById("overlay-language-menu");
    if (menu && !settings.enabled) menu.hidden = true;
    for (const button of all("[data-subtitle-language]")) setPressed(button, button.dataset.subtitleLanguage === settings.language);
    for (const button of all("[data-subtitle-engine]")) setPressed(button, button.dataset.subtitleEngine === engineChoice);
  };

  const audioTrack = () => {
    if (graph.sourceMode === "microphone" && graph.engine.microphoneStream) return graph.engine.microphoneStream.getAudioTracks()[0];
    return graph.engine.subtitleTrack();
  };

  const apply = () => {
    if (!settings.enabled) {
      engine.stop();
      return;
    }
    if (engineChoice === "model") engine.preload();
    if (!graph.isRunning) {
      engine.stop();
      engine.showNote(t("note.idle"));
      return;
    }
    if (graph.sourceMode === "lesson") {
      engine.stop();
      return;
    }
    if (graph.sourceMode === "demo") {
      engine.stop();
      engine.showNote(t("note.demo"));
      return;
    }
    if (engineChoice === "model") {
      engine.start({ language: settings.language, audioTrack: audioTrack() });
      return;
    }
    if (isNative && graph.sourceMode !== "microphone") {
      engine.stop();
      engine.showNote(t("note.nativeFile"));
      return;
    }
    if (isNative) {
      engine.start({ language: settings.language, audioTrack: null });
      return;
    }
    const startedFor = syncedState;
    languagesReady ??= installAllLanguages((note) => engine.showNote(note));
    languagesReady.then(() => {
      if (startedFor === syncedState) engine.start({ language: settings.language, audioTrack: audioTrack() });
    });
  };

  subtitles.sync = () => {
    const state = [settings.enabled, settings.language, engineChoice, graph.isRunning, graph.sourceMode, graph.startTime].join("|");
    if (state === syncedState) return;
    syncedState = state;
    refreshControls();
    apply();
  };

  subtitles.onText = (listener) => {
    textListeners.add(listener);
    return () => textListeners.delete(listener);
  };

  subtitles.toggle = () => {
    settings.enabled = !settings.enabled;
    saveSubtitleSettings(settings);
    subtitles.sync();
  };

  subtitles.setLanguage = (language) => {
    settings.language = language;
    saveSubtitleSettings(settings);
    subtitles.sync();
  };

  subtitles.setEngine = (choice) => {
    if (!ENGINES.includes(choice) || choice === engineChoice) return;
    engine.stop();
    engineChoice = choice;
    engine = engineFor(choice);
    subtitles.engine = engine;
    subtitles.engineChoice = choice;
    saveEngineChoice(choice);
    subtitles.sync();
  };

  document.addEventListener("click", (event) => {
    const engineButton = event.target.closest("[data-subtitle-engine]");
    if (engineButton) subtitles.setEngine(engineButton.dataset.subtitleEngine);
    if (event.target.closest("[data-subtitles-toggle]")) subtitles.toggle();
    const languageButton = event.target.closest("[data-subtitle-language]");
    if (languageButton) subtitles.setLanguage(languageButton.dataset.subtitleLanguage);
  });

  graph.onFrame(subtitles.sync);
  refreshControls();
  return subtitles;
}
