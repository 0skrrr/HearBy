import { clamp, smoothingFactor, semitonesFromHz, colorOnScale } from "../math.js";
import { THEMES, tensionStops } from "../config/look.js";
import { measureRecentTension } from "../analysis/voiceTension.js";

export const PITCH_DISPLAY_LOW_SEMITONES = semitonesFromHz(70);
export const PITCH_DISPLAY_HIGH_SEMITONES = semitonesFromHz(420);
const NEUTRAL_COLOR = "#f7f7f7";

export function pitchToDisplayHeight(hz) {
  return clamp((semitonesFromHz(hz) - PITCH_DISPLAY_LOW_SEMITONES) / (PITCH_DISPLAY_HIGH_SEMITONES - PITCH_DISPLAY_LOW_SEMITONES));
}

export function createVisualState() {
  return {
    height: 0.5,
    pitchHeight: 0.5,
    width: 2,
    loudness: 0,
    roughness: 0,
    glow: 0,
    gloss: 0,
    shimmer: 0,
    scrollSpeed: 80,
    pulse: 0,
    pitchTrend: 0,
    novelty: 0,
    tension: 0,
    color: NEUTRAL_COLOR,
    smoothedChroma: new Array(12).fill(0),
    strongestNote: null,
  };
}

const TENSION_SMOOTHING_SECONDS = 0.7;

function trackStrongestNote(visual, features) {
  if (features.source === "music") {
    features.harmony.chroma.forEach((value, index) => {
      visual.smoothedChroma[index] = visual.smoothedChroma[index] * 0.95 + value * 0.05;
    });
    let strongest = 0;
    let strongestIndex = 0;
    visual.smoothedChroma.forEach((value, index) => {
      if (value > strongest) {
        strongest = value;
        strongestIndex = index;
      }
    });
    visual.strongestNote = strongestIndex;
  }
}

function updateTension(visual, memory, nowMs, isSounding, deltaSeconds) {
  const measured = isSounding ? measureRecentTension(memory, nowMs) : null;
  if (measured == null) return;
  visual.tension += (measured - visual.tension) * smoothingFactor(deltaSeconds, TENSION_SMOOTHING_SECONDS);
}

export function updateVisualState(visual, { features, signal, memory, nowMs, look, mappings, isRunning, deltaSeconds }) {
  const fast = smoothingFactor(deltaSeconds, 0.06);
  const slow = smoothingFactor(deltaSeconds, 0.25);

  if (features.pitch.f0) visual.pitchHeight = pitchToDisplayHeight(features.pitch.f0);
  visual.height += ((mappings.pitch ? visual.pitchHeight : 0.5) - visual.height) * fast;

  const loudness = clamp((features.dynamics.db + 50) / 45) * (features.form.isActive ? 1 : 0.3);
  visual.loudness += (loudness - visual.loudness) * fast;
  const swell = mappings.dynamics ? clamp(features.dynamics.loudnessTrend / 60, -0.3, 0.3) : 0;
  let targetWidth = 1.5;
  if (isRunning) {
    if (mappings.dynamics) targetWidth = 1.5 + Math.pow(visual.loudness, 1.4) * 46 * (1 + swell) * look.thickness;
    else targetWidth = visual.loudness > 0.15 ? 10 * look.thickness : 1.5;
  }
  visual.width += (targetWidth - visual.width) * fast;

  const isSounding = features.form.isActive && signal.isAboveNoiseFloor;
  const harshness = isSounding ? clamp((signal.highFrequencyShare - 0.06) / 0.16) : 0;
  const breathiness = isSounding ? clamp((features.texture.flatness - 0.015) / 0.07) : 0;
  visual.roughness += ((mappings.timbre ? harshness * (1 - breathiness * 0.85) : 0) - visual.roughness) * slow;
  visual.shimmer += ((mappings.timbre && isSounding ? features.timbre.flux : 0) - visual.shimmer) * fast;

  const clarity = clamp((features.harmony.hnr - 2) / 20);
  const targetGlow = mappings.harmony && isSounding ? clamp(breathiness * 0.8 + (signal.isVoiced ? (1 - clarity) * 0.4 : 0)) : 0;
  visual.glow += (targetGlow - visual.glow) * slow;
  const targetGloss = mappings.harmony && signal.isVoiced ? clamp(clarity * 1.1 - breathiness * 0.6) : 0;
  visual.gloss += (targetGloss - visual.gloss) * slow;

  const targetSpeed = (mappings.rhythm ? clamp(55 + features.rhythm.syllableRate * 28, 50, 230) : 90) * look.scrollSpeed;
  visual.scrollSpeed += (targetSpeed - visual.scrollSpeed) * smoothingFactor(deltaSeconds, 0.5);
  if (features.rhythm.onset && mappings.rhythm) visual.pulse = 1;
  visual.pulse *= Math.exp(-deltaSeconds / 0.12);

  visual.novelty = Math.max(visual.novelty * Math.exp(-deltaSeconds / 0.5), mappings.form ? features.form.novelty : 0);
  const targetTrend = features.pitch.f0 ? features.pitch.slope * 0.5 : visual.pitchTrend * 0.8;
  visual.pitchTrend += (targetTrend - visual.pitchTrend) * fast;

  trackStrongestNote(visual, features);
  updateTension(visual, memory, nowMs, isRunning && isSounding, deltaSeconds);
  visual.color = mappings.tension ? colorOnScale(tensionStops(look), visual.tension) : THEMES[look.theme]?.neutralColor || NEUTRAL_COLOR;
}
