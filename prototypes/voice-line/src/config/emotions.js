export const EMOTIONS = [
  { key: "calm", name: "Calm", color: "#4fd1c5", sounds: "mid pitch, moderate speed and volume, smooth voice" },
  { key: "happy", name: "Happy", color: "#ffd84d", sounds: "raised, lively pitch, quicker pace, clear voice" },
  { key: "excited", name: "Excited", color: "#ff9b3d", sounds: "high, very lively pitch, fast and loud" },
  { key: "angry", name: "Angry", color: "#ff4a4a", sounds: "loud, harsh/tense voice, sharp hard attacks" },
  { key: "fear", name: "Afraid", color: "#b07cff", sounds: "high, shaky (trembling) pitch, fast, not loud" },
  { key: "surprise", name: "Surprised", color: "#ff7ad1", sounds: "sudden big jump up in pitch" },
  { key: "sad", name: "Sad", color: "#4f7dff", sounds: "low, flat pitch, slow, quiet, breathy, long pauses" },
  { key: "bored", name: "Bored", color: "#9aa3b5", sounds: "monotone pitch, slow, little energy" },
  { key: "tender", name: "Tender", color: "#86e08a", sounds: "soft, quiet, breathy and gentle, slow" },
];

export function findEmotion(key) {
  return EMOTIONS.find((emotion) => emotion.key === key);
}

export const CUE_NAMES = [
  "pitchLevel",
  "pitchSpread",
  "speechRate",
  "loudness",
  "vocalEffort",
  "breathiness",
  "attackSharpness",
  "pauseShare",
  "pitchTremor",
  "pitchJump",
];

export const CUE_WEIGHTS = {
  pitchLevel: 1.3,
  pitchSpread: 1.0,
  speechRate: 1.0,
  loudness: 1.3,
  vocalEffort: 2.0,
  breathiness: 0.9,
  attackSharpness: 0.6,
  pauseShare: 0.4,
  pitchTremor: 0.6,
  pitchJump: 0.8,
};

const profile = (values) => Object.fromEntries(CUE_NAMES.map((name, index) => [name, values[index]]));

export const EMOTION_PROFILES = {
  calm: profile([0.28, 0.27, 0.36, 0.45, 0.33, 0.03, 0.36, 0.45, 0.04, 0.16]),
  happy: profile([0.84, 0.62, 0.54, 0.6, 0.42, 0.02, 0.62, 0.25, 0.28, 0.42]),
  excited: profile([0.98, 0.85, 0.62, 0.76, 0.38, 0.02, 0.74, 0.18, 0.85, 0.7]),
  angry: profile([0.64, 0.5, 0.47, 0.78, 0.9, 0.03, 0.72, 0.15, 0.45, 0.55]),
  fear: profile([0.98, 0.2, 0.5, 0.46, 0.48, 0.32, 0.57, 0.32, 0.6, 0.18]),
  surprise: profile([0.98, 0.35, 0.2, 0.7, 0.45, 0.02, 0.3, 0.75, 0.08, 0.5]),
  sad: profile([0.02, 0.26, 0.19, 0.22, 0.4, 0.97, 0.25, 0.55, 0.06, 0.15]),
  bored: profile([0.16, 0.03, 0.27, 0.39, 0.18, 0.04, 0.1, 0.5, 0.01, 0.02]),
  tender: profile([0.45, 0.38, 0.21, 0.3, 0.34, 0.45, 0.02, 0.6, 0.12, 0.5]),
};

export const EMOTION_TIMING = {
  cueWindowMs: 2500,
  minimumVoicedFrames: 12,
  profileWidth: 0.09,
  probabilitySmoothingSeconds: 0.6,
  silenceFadeSeconds: 1.2,
  labelSwitchDelayMs: 700,
  labelSwitchMargin: 0.04,
  unsureBelowMatch: 0.02,
};
