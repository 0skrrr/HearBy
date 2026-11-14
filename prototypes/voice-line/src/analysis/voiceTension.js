import { clamp, median } from "../math.js";

export const TILT_RELAXED_DB = -14;
export const TILT_TENSE_DB = -3;
const WINDOW_MS = 600;
const MIN_FRAMES = 4;

export function tiltToEffort(spectralTiltDb) {
  return clamp((spectralTiltDb - TILT_RELAXED_DB) / (TILT_TENSE_DB - TILT_RELAXED_DB));
}

export function splitVoiceNoise(flatness, loudness) {
  const voiceNoise = clamp((flatness - 0.012) / 0.07);
  const loudVoiceShare = clamp((loudness - 0.35) / 0.4);
  return { breathiness: voiceNoise * (1 - loudVoiceShare), roughness: voiceNoise * loudVoiceShare };
}

export function combineTension(spectralTiltDb, flatness, loudness) {
  const { breathiness, roughness } = splitVoiceNoise(flatness, loudness);
  return clamp(tiltToEffort(spectralTiltDb) * (1 - breathiness * 0.5) + roughness * 0.5);
}

export function measureRecentTension(memory, nowMs) {
  const recent = memory.frames.filter(
    (frame) => nowMs - frame.timeMs < WINDOW_MS && frame.isAboveNoiseFloor && frame.spectralTiltDb != null,
  );
  if (recent.length < MIN_FRAMES) return null;
  const loudness = clamp((median(recent.map((frame) => frame.db)) + 46) / 40);
  return combineTension(
    median(recent.map((frame) => frame.spectralTiltDb)),
    median(recent.map((frame) => frame.flatness)),
    loudness,
  );
}
