import { byId, all, setPressed } from "./dom.js";
import { DEFAULT_LOOK, LOOK_PRESETS, saveLook, emotionColor, tensionStops } from "../config/look.js";
import { scaleGradient } from "../math.js";
import { EMOTIONS } from "../config/emotions.js";
import { VOICE_SCENARIOS } from "../config/demoVoices.js";
import { describeView } from "./panels.js";

const THEME_CLASSES = ["theme-light", "theme-black", "theme-highContrast"];

export function applyLook(look, { save = true } = {}) {
  document.body.classList.remove(...THEME_CLASSES);
  if (look.theme !== "dark") document.body.classList.add(`theme-${look.theme}`);

  for (const group of all("[data-look-choice]")) {
    for (const button of group.querySelectorAll("button")) setPressed(button, button.dataset.value === look[group.dataset.lookChoice]);
  }
  for (const slider of all("[data-look-slider]")) {
    const key = slider.dataset.lookSlider;
    slider.value = look[key];
    byId(`slider-value-${key}`).textContent = `×${Number(look[key]).toFixed(2)}`;
  }
  for (const checkbox of all("[data-look-switch]")) checkbox.checked = Boolean(look[checkbox.dataset.lookSwitch]);

  for (const emotion of EMOTIONS) {
    byId(`emotion-bar-${emotion.key}`).querySelector("i").style.background = emotionColor(look, emotion.key);
  }
  for (const button of all("[data-demo]")) {
    const voice = VOICE_SCENARIOS[button.dataset.demo];
    if (voice && voice.emotion) button.querySelector(".dot").style.background = emotionColor(look, voice.emotion);
  }
  for (const button of all("[data-view]")) setPressed(button, button.dataset.view === look.view);
  byId("tension-legend-scale").style.background = scaleGradient(tensionStops(look));
  describeView(look.view);
  if (save) saveLook(look);
}

export function connectCustomizePanel(app) {
  byId("customize-toggle").addEventListener("click", (event) => {
    const panel = byId("customize-panel");
    panel.classList.toggle("open");
    setPressed(event.currentTarget, panel.classList.contains("open"));
  });

  for (const button of all("[data-look-choice] button")) {
    button.addEventListener("click", () => {
      app.look[button.closest("[data-look-choice]").dataset.lookChoice] = button.dataset.value;
      applyLook(app.look);
    });
  }
  for (const slider of all("[data-look-slider]")) {
    slider.addEventListener("input", () => {
      app.look[slider.dataset.lookSlider] = Number(slider.value);
      applyLook(app.look);
    });
  }
  for (const checkbox of all("[data-look-switch]")) {
    checkbox.addEventListener("change", () => {
      app.look[checkbox.dataset.lookSwitch] = checkbox.checked;
      applyLook(app.look);
    });
  }
  for (const button of all("[data-preset]")) {
    button.addEventListener("click", () => {
      app.look = { ...DEFAULT_LOOK, view: app.look.view, ...LOOK_PRESETS[button.dataset.preset] };
      applyLook(app.look);
      for (const other of all("[data-preset]")) setPressed(other, other === button);
    });
  }
  for (const button of all("[data-view]")) {
    button.addEventListener("click", () => {
      app.look.view = button.dataset.view;
      applyLook(app.look);
    });
  }
}
