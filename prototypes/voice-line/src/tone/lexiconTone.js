import { NEGATIVE_WORDS, POSITIVE_WORDS, IRONY_PHRASES } from "./wordLists.js";

const POSITIVE = new Set(POSITIVE_WORDS);
const NEGATIVE = new Set(NEGATIVE_WORDS);

export function normalizeText(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function readWordsTone(text) {
  const normalized = normalizeText(text);
  const words = normalized ? normalized.split(" ") : [];
  const positiveCount = words.filter((word) => POSITIVE.has(word)).length;
  const negativeCount = words.filter((word) => NEGATIVE.has(word)).length;
  let positive = 0.5;
  if (positiveCount > negativeCount) positive = Math.min(0.95, 0.65 + 0.1 * (positiveCount - negativeCount));
  else if (negativeCount > positiveCount) positive = Math.max(0.05, 0.3 - 0.1 * (negativeCount - positiveCount));
  const padded = ` ${normalized} `;
  const hasIronyPhrase = IRONY_PHRASES.some((phrase) => padded.includes(` ${phrase} `));
  return {
    source: "word list",
    positive,
    irony: hasIronyPhrase ? 0.6 : 0.1,
    hasIronyPhrase,
    wordCount: words.length,
  };
}
