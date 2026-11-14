import { createTextTone } from "./textTone.js";
import { askLanguageModel } from "./languageModelTone.js";
import { combineToneEvidence, mergeLanguageModel, describeGuess } from "./toneRules.js";

const SETTINGS_KEY = "detrio-voice-line-tone";
export const TONE_MODES = ["off", "browser", "ai"];
const KEPT_LINES = 6;
const AI_CONTEXT_LINES = 3;
const HINT_VISIBLE_MS = 7000;

const MODEL_STATUS = {
  idle: "",
  loading: "Loading the text models…",
  downloading: "Downloading the text models (about 190 MB, only the first time)",
  ready: "Text models ready.",
  failed: "The text models could not be downloaded, so the word list is used instead.",
};

function loadMode() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    return TONE_MODES.includes(saved.mode) ? saved.mode : "off";
  } catch (error) {
    return "off";
  }
}

function saveMode(mode) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ mode }));
  } catch (error) {
    return;
  }
}

export function createToneCheck({ prosodyLog, getLanguage, onChange }) {
  const check = { mode: loadMode(), lines: [], modelStatus: "", hint: null };
  let nextLineId = 1;

  const publish = () => onChange(check);

  const textTone = createTextTone({
    onStatus: (state, detail) => {
      check.modelStatus = MODEL_STATUS[state] + (detail && state !== "failed" ? ` ${detail}` : "");
      if (state === "failed") check.modelStatus = MODEL_STATUS.failed;
      publish();
    },
  });

  const usesModels = () => check.mode !== "off" && getLanguage().startsWith("en");

  check.setMode = (mode) => {
    check.mode = TONE_MODES.includes(mode) ? mode : "off";
    saveMode(check.mode);
    if (usesModels()) textTone.load();
    publish();
  };

  const showHint = (line) => {
    const text = describeGuess(line.guess);
    if (!text) return;
    check.hint = { text, until: performance.now() + HINT_VISIBLE_MS };
  };

  const analyseLine = async (line) => {
    line.textScores = await textTone.analyse(line.text, { useModels: usesModels() });
    line.guess = combineToneEvidence({ textScores: line.textScores, voice: line.voice });
    publish();
    if (check.mode === "ai") {
      const context = check.lines.filter((other) => other.id !== line.id).slice(0, AI_CONTEXT_LINES).map((other) => other.text).reverse();
      line.ai = await askLanguageModel({
        text: line.text,
        context,
        voiceWords: line.voice ? line.voice.words : [],
        language: getLanguage(),
      });
      line.guess = mergeLanguageModel(line.guess, line.ai);
    }
    line.isPending = false;
    showHint(line);
    publish();
  };

  const addLine = (text, voice, isTyped) => {
    if (check.mode === "off" || !text.trim()) return;
    const line = { id: nextLineId++, text: text.trim(), voice, isTyped, textScores: null, guess: null, ai: null, isPending: true };
    check.lines.unshift(line);
    check.lines.length = Math.min(check.lines.length, KEPT_LINES);
    publish();
    analyseLine(line);
  };

  check.handleUtterance = ({ text, startedAtMs, endedAtMs }) => {
    addLine(text, prosodyLog.summarize(startedAtMs, endedAtMs), false);
  };

  check.checkTypedLine = (text) => {
    addLine(text, null, true);
  };

  check.currentHint = (nowMs) => (check.hint && nowMs < check.hint.until ? check.hint.text : "");

  check.clear = () => {
    check.lines = [];
    check.hint = null;
    publish();
  };

  if (usesModels()) textTone.load();
  return check;
}
