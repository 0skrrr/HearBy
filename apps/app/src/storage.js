import { loadLook, saveLook } from "@voice-line/config/look.js";

const APP_SETTINGS_KEY = "detrio-app-settings";
const DEFAULT_APP_SETTINGS = {
  hasFinishedOnboarding: false,
  overlaySize: "medium",
  hasSeenOverlayHint: false,
  showTension: true,
  reduceMotion: false,
  playSound: true,
  cameraFacing: "environment",
  elementsOn: {
    pitch: true, rhythm: true, dynamics: true, timbre: true, harmony: true,
    articulation: true, texture: true, form: true, emotion: true,
  },
};

export function loadAppSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(APP_SETTINGS_KEY) || "{}");
    return { ...DEFAULT_APP_SETTINGS, ...saved, elementsOn: { ...DEFAULT_APP_SETTINGS.elementsOn, ...saved.elementsOn } };
  } catch (error) {
    return { ...DEFAULT_APP_SETTINGS, elementsOn: { ...DEFAULT_APP_SETTINGS.elementsOn } };
  }
}

export function saveAppSettings(settings) {
  try {
    localStorage.setItem(APP_SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    return;
  }
}

export { loadLook, saveLook };
