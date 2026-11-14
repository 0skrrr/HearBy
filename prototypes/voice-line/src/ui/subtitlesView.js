import { byId } from "./dom.js";

function fillBox(box, subtitles, isEnabled) {
  const hasText = Boolean(subtitles.finalText || subtitles.interimText);
  box.hidden = !isEnabled || (!hasText && !subtitles.note);
  box.querySelector(".subtitle-final").textContent = hasText ? subtitles.finalText : "";
  box.querySelector(".subtitle-interim").textContent = hasText ? subtitles.interimText : "";
  box.querySelector(".subtitle-note").textContent = hasText ? "" : subtitles.note;
}

export function createSubtitlesView(isEnabled) {
  const boxes = [byId("stage-subtitles"), byId("camera-subtitles")];
  return (subtitles) => {
    for (const box of boxes) if (!box.dataset.demo) fillBox(box, subtitles, isEnabled());
  };
}
