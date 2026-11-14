import { byId, all, setPressed } from "./dom.js";

const MODE_NOTES = {
  off: "Off. Pick a mode to check each subtitle line for sarcasm.",
  browser: "Each subtitle line is checked in this browser: text models (English) or a word list, plus the voice compared with the speaker's usual voice.",
  ai: "Like In this browser, plus an AI check of the words, the last lines and the voice. Needs the page served by serve_https.py with GROQ_API_KEY set.",
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function verdictText(line) {
  if (line.isPending && !line.guess) return "checking…";
  if (!line.guess) return "";
  const percent = Math.round(line.guess.score * 100);
  const label = line.guess.isSarcasmGuess ? "maybe sarcastic?" : "sounds sincere";
  return `${label} ${percent} %${line.isPending ? " · asking AI…" : ""}`;
}

function detailText(line) {
  const parts = [];
  if (line.isTyped) parts.push("typed, no voice");
  else if (!line.voice) parts.push("voice too short to read");
  else if (line.voice.isLearning) parts.push("still learning this voice");
  if (line.voice && line.voice.words.length) parts.push(line.voice.words.join(", "));
  if (line.textScores) {
    const positive = Math.round(line.textScores.positive * 100);
    parts.push(`words ${positive} % positive (${line.textScores.source})`);
  }
  if (line.guess && line.guess.emotion) parts.push(`AI: ${line.guess.emotion}`);
  if (line.ai && line.ai.error) parts.push(`AI check: ${line.ai.error}`);
  return parts.join(" · ");
}

function reasonText(line) {
  if (!line.guess || !line.guess.isSarcasmGuess) return "";
  return line.guess.aiReason || line.guess.reasons.join(", ");
}

export function createToneView() {
  const list = byId("tone-lines");
  const status = byId("tone-status");
  return (check, { subtitlesOn }) => {
    for (const button of all("[data-tone-mode]")) setPressed(button, button.dataset.toneMode === check.mode);
    let note = MODE_NOTES[check.mode];
    if (check.mode !== "off" && !subtitlesOn) note = "Turn on Subtitles so there are words to check, or type a line below.";
    status.textContent = [note, check.mode !== "off" ? check.modelStatus : ""].filter(Boolean).join(" ");
    list.replaceChildren(
      ...check.lines.map((line) => {
        const item = element("li", line.guess && line.guess.isSarcasmGuess ? "tone-line flagged" : "tone-line");
        item.append(element("q", "", line.text));
        item.append(element("div", "tone-verdict", verdictText(line)));
        const reason = reasonText(line);
        if (reason) item.append(element("div", "tone-reason", reason));
        item.append(element("div", "tone-detail", detailText(line)));
        return item;
      }),
    );
  };
}

export function showToneHint(text) {
  for (const hint of [byId("stage-tone-hint"), byId("camera-tone-hint")]) {
    hint.hidden = !text;
    if (text && hint.textContent !== text) hint.textContent = text;
  }
}
