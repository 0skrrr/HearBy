import type { SoundFeatures } from "@detrio/core";

const PANEL_KEYS = [
  "source",
  "pitch",
  "rhythm",
  "dynamics",
  "timbre",
  "harmony",
  "articulation",
  "texture",
  "form",
  "spatial",
] as const;

function format(value: unknown): string {
  return JSON.stringify(
    value,
    (_key, item: unknown) => (typeof item === "number" ? Number(item.toFixed(3)) : item),
    2,
  );
}

export function renderPanels(container: HTMLElement, features: SoundFeatures): void {
  if (container.childElementCount !== PANEL_KEYS.length) {
    container.replaceChildren(
      ...PANEL_KEYS.map((key) => {
        const panel = document.createElement("section");
        panel.className = "panel";
        panel.dataset.key = key;
        const title = document.createElement("h2");
        title.textContent = key;
        panel.append(title, document.createElement("pre"));
        return panel;
      }),
    );
  }
  for (const key of PANEL_KEYS) {
    const output = container.querySelector(`[data-key="${key}"] pre`);
    if (output) {
      output.textContent = format(features[key]);
    }
  }
}
