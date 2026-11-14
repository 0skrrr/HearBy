import { EMOTIONS } from "@voice-line/config/emotions.js";
import { currentLanguage } from "../i18n/language.js";

const TONE_ENDPOINT = "/api/tone";
const REQUEST_TIMEOUT_MS = 8000;
const ANSWER_KEEPS_MS = 9000;
const KEPT_CONTEXT_LINES = 3;
const SHORTEST_LINE_CHARACTERS = 4;
const RETRY_AFTER_FAILURE_MS = 60000;
const EMOTION_KEYS = new Set(EMOTIONS.map((emotion) => emotion.key));

function newestLine(previous, next) {
  if (!next || next === previous) return "";
  const shared = previous.replace(/^…/, "");
  const trimmed = next.replace(/^…/, "");
  if (shared && trimmed.startsWith(shared)) return trimmed.slice(shared.length).trim();
  const overlap = shared.slice(-40);
  const at = overlap ? trimmed.lastIndexOf(overlap) : -1;
  return (at >= 0 ? trimmed.slice(at + overlap.length) : trimmed).trim();
}

function voiceWords(frame) {
  const words = [];
  const estimate = frame?.emotion;
  if (estimate?.current && !estimate.isUnsure) words.push(`sounds ${estimate.current} by voice alone`);
  const tension = frame?.visual?.tension;
  if (tension != null) words.push(tension > 0.6 ? "tense, pushed voice" : tension < 0.3 ? "relaxed voice" : "medium tension");
  return words;
}

export function createAiTone({ subtitles, graph }) {
  const ai = { answer: null, isAvailable: true };
  const context = [];
  let previousFinal = "";
  let pausedUntil = 0;
  let lastFrame = null;

  graph.onFrame((frame) => {
    lastFrame = frame;
  });

  const ask = async (line) => {
    if (Date.now() < pausedUntil) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(TONE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: line,
          context: context.slice(-KEPT_CONTEXT_LINES),
          voice: voiceWords(lastFrame),
          language: currentLanguage(),
        }),
        signal: controller.signal,
      });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok || !EMOTION_KEYS.has(answer.emotion)) throw new Error(answer.error || `status ${response.status}`);
      ai.answer = { emotion: answer.emotion, sarcasm: Number(answer.sarcasm) || 0, at: performance.now() };
      ai.isAvailable = true;
    } catch (error) {
      ai.isAvailable = false;
      pausedUntil = Date.now() + RETRY_AFTER_FAILURE_MS;
    } finally {
      clearTimeout(timer);
      context.push(line);
      if (context.length > KEPT_CONTEXT_LINES) context.shift();
    }
  };

  subtitles.onText((state) => {
    const finalText = state.finalText || "";
    const line = newestLine(previousFinal, finalText);
    previousFinal = finalText;
    if (line.length >= SHORTEST_LINE_CHARACTERS) ask(line);
  });

  ai.current = (now = performance.now()) => {
    if (!ai.answer || now - ai.answer.at > ANSWER_KEEPS_MS) return null;
    return { ...ai.answer, weight: 1 - (now - ai.answer.at) / ANSWER_KEEPS_MS };
  };

  return ai;
}
