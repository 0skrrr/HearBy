import { LOOK_PRESETS, DEFAULT_LOOK, TENSION_SCALES, EMOTION_PALETTES } from "@voice-line/config/look.js";
import { scaleGradient } from "@voice-line/math.js";
import { SUBTITLE_LANGUAGES } from "@voice-line/speech/liveSubtitles.js";
import { byId, all, setPressed } from "../dom.js";
import { t, onLanguageChange } from "../i18n/language.js";
import { LINE_STYLE_ICONS, SECTION_ICONS, SLIDER_ICONS, SWITCH_ICONS, ENGINE_ICONS, sizeIcon } from "./customizeIcons.js";

const LINE_STYLES = ["ribbon", "line", "beads", "particles", "mirror"];
const BACKGROUND_COLORS = { dark: "#13130b", light: "#f7f7f7", black: "#000000", highContrast: "#000000" };
const PALETTES = ["default", "colorBlindSafe", "pastel", "singleColor"];

const SLIDERS = [
  { key: "thickness", min: 0.3, max: 2 },
  { key: "scrollSpeed", min: 0.4, max: 2 },
  { key: "glow", min: 0, max: 2 },
  { key: "jaggedness", min: 0, max: 2 },
  { key: "pitchZoom", min: 0.6, max: 2 },
];

const LOOK_SWITCHES = ["showGrid", "showBeats", "showPauses", "showRings", "showArrow", "showEmotionLabel"];
const SETTING_SWITCHES = ["showTension", "reduceMotion"];
const SIZES = ["small", "medium", "large"];
const ENGINES = ["model", "system"];

const WAVE = "M4 26 C 14 8, 24 8, 32 18 S 48 30, 60 12";

function presetPreview(key) {
  const preset = { ...DEFAULT_LOOK, ...LOOK_PRESETS[key] };
  const stops = TENSION_SCALES[preset.tensionScale].stops;
  const gradientId = `preset-gradient-${key}`;
  const width = 2.4 * preset.thickness;
  const dash = { beads: `stroke-dasharray="0 6" stroke-width="${width + 2.5}"`, particles: `stroke-dasharray="0 3" stroke-width="${width}"` }[preset.lineStyle] || `stroke-width="${preset.lineStyle === "line" ? 1.6 : width + 1.5}"`;
  const glow = preset.glow > 0.5 ? `<path d="${WAVE}" stroke="url(#${gradientId})" stroke-width="${width + 7}" opacity="0.25"/>` : "";
  const stopTags = stops.map((color, index) => `<stop offset="${index / (stops.length - 1)}" stop-color="${color}"/>`).join("");
  return `<svg viewBox="0 0 64 36" aria-hidden="true"><defs><linearGradient id="${gradientId}" x1="0" x2="1">${stopTags}</linearGradient></defs><rect width="64" height="36" rx="5" fill="${BACKGROUND_COLORS[preset.theme]}"/>${glow}<path d="${WAVE}" fill="none" stroke="url(#${gradientId})" stroke-linecap="round" ${dash}/></svg>`;
}

const tile = (attributes, visual, label, detail = "") =>
  `<button class="tile" ${attributes}><span class="tile-visual">${visual}</span><span class="tile-label">${label}</span>${detail ? `<span class="tile-detail">${detail}</span>` : ""}</button>`;

const switchRow = (attributes, icon, label) =>
  `<button class="switch-row" ${attributes}><span class="row-icon">${icon}</span><span class="row-label">${label}</span><i class="toggle" aria-hidden="true"></i></button>`;

const section = (icon, body, isOpen = false) =>
  `<details class="custom-section" data-section="${icon}"${isOpen ? " open" : ""}><summary><span class="row-icon">${SECTION_ICONS[icon]}</span>${t(`customize.section.${icon}`)}</summary>${body}</details>`;

const group = (key, body) => `<div class="custom-group"><span class="group-title">${t(`customize.group.${key}`)}</span>${body}</div>`;

function renderFields() {
  const presets = Object.keys(LOOK_PRESETS).map((key) => tile(`data-preset="${key}"`, presetPreview(key), t(`preset.${key}`))).join("");
  const styles = LINE_STYLES.map((value) => tile(`data-choice="lineStyle" data-value="${value}"`, LINE_STYLE_ICONS[value], t(`lineStyle.${value}`))).join("");
  const backgrounds = Object.entries(BACKGROUND_COLORS).map(([value, color]) =>
    tile(`data-choice="theme" data-value="${value}"`, `<i class="swatch-circle${value === "highContrast" ? " contrast" : ""}" style="background:${color}"></i>`, t(`background.${value}`))).join("");
  const tensions = Object.entries(TENSION_SCALES).map(([value, scale]) =>
    tile(`data-choice="tensionScale" data-value="${value}"`, `<i class="swatch-bar" style="background:${scaleGradient(scale.stops)}"></i>`, t(`tensionScale.${value}`))).join("");
  const palettes = PALETTES.map((value) => {
    const dots = Object.values(EMOTION_PALETTES[value]).slice(0, 5).map((color) => `<i style="background:${color}"></i>`).join("");
    return tile(`data-choice="palette" data-value="${value}"`, `<span class="swatch-dots">${dots}</span>`, t(`palette.${value}`));
  }).join("");
  const sliders = SLIDERS.map((slider) =>
    `<label class="slider-row"><span class="row-icon">${SLIDER_ICONS[slider.key]}</span><span class="row-label">${t(`slider.${slider.key}`)}</span><input type="range" min="${slider.min}" max="${slider.max}" step="0.05" data-slider="${slider.key}"><b data-slider-value="${slider.key}"></b></label>`).join("");
  const switches = [
    ...LOOK_SWITCHES.map((value) => switchRow(`data-switch="${value}"`, SWITCH_ICONS[value], t(`switch.${value}`))),
    ...SETTING_SWITCHES.map((value) => switchRow(`data-setting="${value}"`, SWITCH_ICONS[value], t(`switch.${value}`))),
  ].join("");
  const languages = SUBTITLE_LANGUAGES.map((language) =>
    tile(`data-subtitle-language="${language.code}"`, `<span class="language-code">${language.code.slice(0, 2).toUpperCase()}</span>`, language.name)).join("");
  const engines = ENGINES.map((value) => tile(`data-subtitle-engine="${value}"`, ENGINE_ICONS[value], t(`engine.${value}`), t(`engine.${value}Detail`))).join("");
  const sizes = SIZES.map((value) => tile(`data-size="${value}"`, sizeIcon(value), t(`size.${value}`))).join("");

  return [
    section("presets", `<div class="tile-grid wide-tiles">${presets}</div>`, true),
    section("look", [
      group("lineStyle", `<div class="tile-grid">${styles}</div>`),
      group("background", `<div class="tile-grid">${backgrounds}</div>`),
      group("tension", `<div class="tile-grid">${tensions}</div>`),
      group("palette", `<div class="tile-grid">${palettes}</div>`),
    ].join("")),
    section("tune", `<div class="row-list">${sliders}</div>`),
    section("show", `<div class="row-list">${switches}</div>`),
    section("subtitles", [
      `<div class="row-list">${switchRow("data-subtitles-toggle", SWITCH_ICONS.subtitles, t("switch.subtitles"))}</div>`,
      group("language", `<div class="tile-grid">${languages}</div>`),
      group("engine", `<div class="tile-grid">${engines}</div>`),
    ].join("")),
    section("camera", group("size", `<div class="tile-grid">${sizes}</div>`)),
  ].join("");
}

export function createCustomizeScreen({ graph, look, settings, saveLook, saveSettings, onFinishOnboarding }) {
  const fields = byId("customize-fields");
  fields.innerHTML = renderFields();
  let activePreset = null;
  let cameFromSettings = false;

  const refresh = () => {
    for (const button of all("[data-preset]", fields)) setPressed(button, button.dataset.preset === activePreset);
    for (const button of all("[data-choice]", fields)) setPressed(button, look[button.dataset.choice] === button.dataset.value);
    for (const button of all("[data-switch]", fields)) setPressed(button, Boolean(look[button.dataset.switch]));
    for (const button of all("[data-setting]", fields)) setPressed(button, Boolean(settings[button.dataset.setting]));
    for (const button of all("[data-size]", fields)) setPressed(button, button.dataset.size === settings.overlaySize);
    for (const slider of all("[data-slider]", fields)) slider.value = look[slider.dataset.slider];
    for (const label of all("[data-slider-value]", fields)) label.textContent = `${Number(look[label.dataset.sliderValue]).toFixed(1)}×`;
    graph.applyTheme(look.theme);
  };

  const changeLook = (changes, { keepPreset = false } = {}) => {
    Object.assign(look, changes);
    if (!keepPreset) activePreset = null;
    saveLook(look);
    refresh();
  };

  const changeSettings = (changes) => {
    Object.assign(settings, changes);
    saveSettings(settings);
    refresh();
  };

  fields.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.preset) {
      activePreset = button.dataset.preset;
      changeLook({ ...DEFAULT_LOOK, view: look.view, ...LOOK_PRESETS[activePreset] }, { keepPreset: true });
    } else if (button.dataset.choice) changeLook({ [button.dataset.choice]: button.dataset.value });
    else if (button.dataset.switch) changeLook({ [button.dataset.switch]: !look[button.dataset.switch] });
    else if (button.dataset.setting) changeSettings({ [button.dataset.setting]: !settings[button.dataset.setting] });
    else if (button.dataset.size) changeSettings({ overlaySize: button.dataset.size });
  });
  fields.addEventListener("input", (event) => {
    const slider = event.target.closest("[data-slider]");
    if (slider) changeLook({ [slider.dataset.slider]: Number(slider.value) });
  });

  byId("customize-actions").addEventListener("click", (event) => {
    if (event.target.closest("[data-finish]")) onFinishOnboarding();
  });

  const renderActions = () => {
    byId("customize-actions").innerHTML = cameFromSettings
      ? `<button class="primary" data-go="settings">${t("common.back")}</button>`
      : `<button class="ghost" data-go="legend">${t("common.back")}</button><button class="primary" data-finish>${t("common.start")}</button>`;
  };

  onLanguageChange(() => {
    const openSections = new Set(all("details[open]", fields).map((section) => section.dataset.section));
    fields.innerHTML = renderFields();
    for (const section of all("details", fields)) section.open = openSections.has(section.dataset.section);
    renderActions();
    refresh();
  });

  return {
    enter: ({ from }) => {
      cameFromSettings = from === "settings";
      byId("customize-step").hidden = cameFromSettings;
      renderActions();
      graph.mount(document.querySelector('[data-graph-slot="customize"]'));
      if (!graph.isRunning) graph.playDemo("happy");
      refresh();
    },
  };
}
