import { EMOTIONS } from "./emotions.js";

export const EMOTION_PALETTES = {
  default: Object.fromEntries(EMOTIONS.map((emotion) => [emotion.key, emotion.color])),
  colorBlindSafe: {
    calm: "#009E73", happy: "#F0E442", excited: "#E69F00", angry: "#D55E00", fear: "#CC79A7",
    surprise: "#56B4E9", sad: "#0072B2", bored: "#999999", tender: "#B8E186",
  },
  pastel: {
    calm: "#9fe3dc", happy: "#fff0a8", excited: "#ffc99a", angry: "#ff9e9e", fear: "#d6bdff",
    surprise: "#ffb8e6", sad: "#a9bfff", bored: "#c6cbd6", tender: "#bdeebf",
  },
  singleColor: Object.fromEntries(EMOTIONS.map((emotion) => [emotion.key, "#7cc4ff"])),
};

export const THEMES = {
  dark: { neutralColor: "#f7f7f7", gridRgb: "247,247,247", chipRgb: "19,19,11", silenceColor: "rgb(98,92,88)" },
  light: { neutralColor: "#1d1d11", gridRgb: "29,29,17", chipRgb: "247,247,247", silenceColor: "rgb(200,194,190)" },
  black: { neutralColor: "#f7f7f7", gridRgb: "160,160,160", chipRgb: "0,0,0", silenceColor: "rgb(55,55,55)" },
  highContrast: { neutralColor: "#ffffff", gridRgb: "255,255,255", chipRgb: "0,0,0", silenceColor: "rgb(150,150,150)", brightGlow: true },
};

export const TENSION_SCALES = {
  brand: { name: "Detrio", stops: ["#9C928B", "#F7F7F7", "#FFB07A", "#FF6200"], lightStops: ["#B3AAA3", "#4A443F", "#D95300", "#FF6200"] },
  coolToOrange: { name: "Cool to orange", stops: ["#3E6FA8", "#8FB3E8", "#F2C14E", "#FF6200"] },
  tealToCoral: { name: "Teal to coral", stops: ["#2F8F8A", "#9FD8CF", "#F7B58B", "#FF7A59"] },
  singleHue: { name: "Single orange", stops: ["#5A4A2A", "#FF6200"] },
  highContrast: { name: "High contrast", stops: ["#00E5FF", "#FFFFFF", "#FFE600"] },
};

export const VIEW_IDS = ["line", "halo", "ripples", "compass"];

export const DEFAULT_LOOK = {
  view: "line",
  showPerson: true,
  lineStyle: "ribbon",
  theme: "dark",
  palette: "default",
  thickness: 1,
  scrollSpeed: 1,
  glow: 1,
  jaggedness: 1,
  pitchZoom: 1,
  showGrid: true,
  showBeats: true,
  showPauses: true,
  showRings: true,
  showArrow: true,
  showEmotionLabel: true,
  tensionScale: "brand",
};

export const LOOK_PRESETS = {
  default: {},
  minimal: { lineStyle: "line", showGrid: false, showBeats: false, showPauses: false, showRings: false, glow: 0.3, jaggedness: 0.5 },
  lowStimulation: { lineStyle: "ribbon", palette: "pastel", tensionScale: "tealToCoral", showRings: false, scrollSpeed: 0.7, glow: 0.5, jaggedness: 0.4, thickness: 0.8 },
  smartGlasses: { theme: "black", tensionScale: "singleHue", lineStyle: "line", thickness: 1.4, showGrid: false, showBeats: true, showPauses: false, showRings: false, glow: 0.6 },
  highContrast: { theme: "highContrast", tensionScale: "highContrast", palette: "colorBlindSafe", lineStyle: "ribbon", glow: 1.2, thickness: 1.5, showRings: false },
  playful: { lineStyle: "particles", palette: "default", glow: 1.6, jaggedness: 1.4, thickness: 1.3, scrollSpeed: 1.2 },
};

const STORAGE_KEY = "detrio-voice-line-look";
const LOOK_VERSION = 2;

export function loadLook() {
  let look = { ...DEFAULT_LOOK };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved) look = { ...DEFAULT_LOOK, ...saved };
    if (saved && saved.version !== LOOK_VERSION && look.tensionScale === "coolToOrange") look.tensionScale = "brand";
  } catch (error) {
    look = { ...DEFAULT_LOOK };
  }
  if (!VIEW_IDS.includes(look.view)) look.view = "line";
  return look;
}

export function saveLook(look) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...look, version: LOOK_VERSION }));
  } catch (error) {
    return;
  }
}

export function tensionStops(look) {
  const scale = TENSION_SCALES[look.tensionScale] || TENSION_SCALES.brand;
  return look.theme === "light" && scale.lightStops ? scale.lightStops : scale.stops;
}

export function emotionColor(look, emotionKey) {
  return EMOTION_PALETTES[look.palette][emotionKey];
}
