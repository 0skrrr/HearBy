import { clamp } from "../math.js";

export const SARCASM_SHOWN_FROM = 0.55;
const SHORT_LINE_WORDS = 4;
const IRONY_WEIGHT = 0.7;
const MISMATCH_WEIGHT = 0.8;
const SHORT_LINE_BOOST = 1.2;
const LANGUAGE_MODEL_WEIGHT = 0.6;

function voiceOddness(cues, reasons) {
  if (!cues) return 0;
  const lowSlowFlat = clamp((cues.slower + cues.lower + cues.flatter) / 2.2);
  const exaggerated = cues.exaggerated * 0.85;
  if (lowSlowFlat >= exaggerated) {
    if (cues.slower > 0.4) reasons.push("slower than usual");
    if (cues.lower > 0.4) reasons.push("lower than usual");
    if (cues.flatter > 0.4) reasons.push("flat melody");
  } else if (exaggerated > 0.3) {
    reasons.push("exaggerated melody");
  }
  return Math.max(lowSlowFlat, exaggerated);
}

export function combineToneEvidence({ textScores, voice }) {
  const reasons = [];
  const wordsPositive = clamp((textScores.positive - 0.55) / 0.35);
  const voiceReasons = [];
  const oddness = voiceOddness(voice ? voice.cues : null, voiceReasons);
  const mismatch = wordsPositive * oddness;
  if (mismatch > 0.2) reasons.push("positive words", ...voiceReasons);
  if (textScores.irony > 0.55) reasons.push(textScores.hasIronyPhrase ? "a typical sarcastic phrase" : "the words read as ironic");
  const boost = textScores.wordCount <= SHORT_LINE_WORDS ? SHORT_LINE_BOOST : 1;
  const fromWords = clamp(textScores.irony * IRONY_WEIGHT);
  const fromMismatch = clamp(mismatch * MISMATCH_WEIGHT * boost);
  const score = 1 - (1 - fromWords) * (1 - fromMismatch);
  return {
    score,
    isSarcasmGuess: score >= SARCASM_SHOWN_FROM,
    reasons: [...new Set(reasons)],
    mismatch,
    voiceOddness: oddness,
    wordsPositive,
  };
}

export function mergeLanguageModel(guess, answer) {
  if (!answer || answer.error) return guess;
  const score = clamp(guess.score * (1 - LANGUAGE_MODEL_WEIGHT) + answer.sarcasm * LANGUAGE_MODEL_WEIGHT);
  return {
    ...guess,
    score,
    isSarcasmGuess: score >= SARCASM_SHOWN_FROM,
    emotion: answer.emotion || null,
    aiReason: answer.reason || "",
  };
}

export function describeGuess(guess) {
  if (!guess.isSarcasmGuess) return "";
  const why = guess.aiReason || guess.reasons.slice(0, 3).join(", ");
  return why ? `maybe sarcastic? · ${why}` : "maybe sarcastic?";
}
