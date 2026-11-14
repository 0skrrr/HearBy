import { EMOTIONS, CUE_NAMES, CUE_WEIGHTS, EMOTION_PROFILES, EMOTION_TIMING } from "../config/emotions.js";
import { clamp, lerp, median, average, semitonesFromHz, smoothingFactor } from "../math.js";
import { TILT_RELAXED_DB, combineTension, splitVoiceNoise } from "./voiceTension.js";

const ABSOLUTE_REFERENCE_SEMITONES = semitonesFromHz(150);
const LIVE_BASELINE_WEIGHT = 0.35;
const MEASURED_BASELINE_WEIGHT = 0.8;
const TREMOR_WINDOW = 4;

function pitchSpread(semitones) {
  const sorted = [...semitones].sort((a, b) => a - b);
  return (sorted[Math.floor(sorted.length * 0.85)] - sorted[Math.floor(sorted.length * 0.15)]) / 2.07;
}

function pitchTremor(voicedFrames) {
  const deviations = [];
  for (let index = TREMOR_WINDOW; index < voicedFrames.length - TREMOR_WINDOW; index++) {
    const windowSpanMs = voicedFrames[index + TREMOR_WINDOW].timeMs - voicedFrames[index - TREMOR_WINDOW].timeMs;
    if (windowSpanMs > 200) continue;
    let localSum = 0;
    for (let offset = -TREMOR_WINDOW; offset <= TREMOR_WINDOW; offset++) localSum += voicedFrames[index + offset].semitones;
    deviations.push(Math.abs(voicedFrames[index].semitones - localSum / (TREMOR_WINDOW * 2 + 1)));
  }
  return deviations.length ? median(deviations) * 1.4 : 0;
}

function largestPitchJump(voicedFrames) {
  let jump = 0;
  for (let from = 0; from < voicedFrames.length; from++) {
    for (let to = from + 1; to < voicedFrames.length && voicedFrames[to].timeMs - voicedFrames[from].timeMs < 500; to++) {
      jump = Math.max(jump, voicedFrames[to].semitones - voicedFrames[from].semitones);
    }
  }
  return jump;
}

export function measureCues(memory, nowMs) {
  const window = memory.frames.filter((frame) => nowMs - frame.timeMs < EMOTION_TIMING.cueWindowMs);
  const voiced = window.filter((frame) => frame.semitones != null);
  const active = window.filter((frame) => frame.isAboveNoiseFloor);
  const semitones = voiced.map((frame) => frame.semitones);

  const meanActiveDb = active.reduce((sum, frame) => sum + frame.db, 0) / Math.max(1, active.length);
  const tilts = voiced.map((frame) => frame.spectralTiltDb).filter((tilt) => tilt != null);
  const spectralTiltDb = tilts.length ? median(tilts) : TILT_RELAXED_DB;
  const flatness = voiced.length ? median(voiced.map((frame) => frame.flatness)) : 0;
  const syllablesPerSecond = memory.onsetTimesMs.filter((onsetMs) => nowMs - onsetMs < 2500).length / 2.5;
  const recentAttacks = memory.attacks.filter((attack) => nowMs - attack.timeMs < 3000);
  const meanAttackMs = recentAttacks.length ? average(recentAttacks.map((attack) => attack.attackMs)) : 100;
  const pausedShare = 1 - active.length / Math.max(1, window.length);
  const baselineWeight = memory.baselineMeasuredFromFile ? MEASURED_BASELINE_WEIGHT : LIVE_BASELINE_WEIGHT;
  const referenceSemitones = lerp(ABSOLUTE_REFERENCE_SEMITONES, memory.speakerBaselineSemitones, baselineWeight);
  const meanActiveLoudness = clamp((meanActiveDb + 46) / 40);
  const { breathiness } = splitVoiceNoise(flatness, meanActiveLoudness);

  return {
    voicedFrameCount: voiced.length,
    cues: {
      pitchLevel: clamp((median(semitones) - referenceSemitones + 7) / 16),
      pitchSpread: clamp((pitchSpread(semitones) - 0.3) / 3.2),
      speechRate: clamp(syllablesPerSecond / 6),
      loudness: meanActiveLoudness,
      vocalEffort: combineTension(spectralTiltDb, flatness, meanActiveLoudness),
      breathiness,
      attackSharpness: clamp(1 - (meanAttackMs - 35) / 130),
      pauseShare: clamp((pausedShare - 0.2) / 0.5),
      pitchTremor: clamp((pitchTremor(voiced) - 0.1) / 0.35),
      pitchJump: clamp((largestPitchJump(voiced) - 2) / 8),
    },
  };
}

function profileMatch(cues, profile) {
  let distanceSquared = 0;
  for (const name of CUE_NAMES) distanceSquared += CUE_WEIGHTS[name] * (cues[name] - profile[name]) ** 2;
  return Math.exp(-distanceSquared / (2 * EMOTION_TIMING.profileWidth));
}

export function createEmotionEstimator() {
  const estimator = {
    probabilities: Object.fromEntries(EMOTIONS.map((emotion) => [emotion.key, 0])),
    current: null,
    candidate: null,
    candidateSince: 0,
    cues: null,
    bestMatch: 0,
    isUnsure: false,
  };

  const fadeOut = (deltaSeconds) => {
    for (const emotion of EMOTIONS) estimator.probabilities[emotion.key] *= Math.exp(-deltaSeconds / EMOTION_TIMING.silenceFadeSeconds);
  };

  const updateLabel = (now) => {
    const probabilities = estimator.probabilities;
    const best = EMOTIONS.reduce((leader, emotion) => (probabilities[emotion.key] > probabilities[leader.key] ? emotion : leader), EMOTIONS[0]).key;
    if (estimator.current === null) {
      estimator.current = best;
      return;
    }
    if (best === estimator.current) {
      estimator.candidate = null;
      return;
    }
    if (estimator.candidate !== best) {
      estimator.candidate = best;
      estimator.candidateSince = now;
      return;
    }
    const heldLongEnough = now - estimator.candidateSince > EMOTION_TIMING.labelSwitchDelayMs;
    const clearlyAhead = probabilities[best] > probabilities[estimator.current] + EMOTION_TIMING.labelSwitchMargin;
    if (heldLongEnough && clearlyAhead) {
      estimator.current = best;
      estimator.candidate = null;
    }
  };

  estimator.update = ({ memory, features, isRunning, isEnabled, nowMs, now, deltaSeconds }) => {
    const { voicedFrameCount, cues } = measureCues(memory, nowMs);
    const soundsLikeSpeech = features.source === "speech" || (features.source !== "music" && voicedFrameCount > EMOTION_TIMING.minimumVoicedFrames);
    if (!isRunning || !soundsLikeSpeech || voicedFrameCount < EMOTION_TIMING.minimumVoicedFrames || !isEnabled) {
      fadeOut(deltaSeconds);
      if (!isRunning || features.source === "music" || !isEnabled) {
        estimator.current = null;
        estimator.isUnsure = false;
      }
      return;
    }
    estimator.cues = cues;
    const matches = {};
    let total = 0;
    for (const emotion of EMOTIONS) {
      matches[emotion.key] = profileMatch(cues, EMOTION_PROFILES[emotion.key]);
      total += matches[emotion.key];
    }
    const bestMatch = Math.max(...Object.values(matches));
    estimator.bestMatch += (bestMatch - estimator.bestMatch) * smoothingFactor(deltaSeconds, EMOTION_TIMING.probabilitySmoothingSeconds);
    estimator.isUnsure = estimator.bestMatch < EMOTION_TIMING.unsureBelowMatch;
    const blend = smoothingFactor(deltaSeconds, EMOTION_TIMING.probabilitySmoothingSeconds);
    for (const emotion of EMOTIONS) {
      estimator.probabilities[emotion.key] += (matches[emotion.key] / total - estimator.probabilities[emotion.key]) * blend;
    }
    updateLabel(now);
  };

  estimator.ranked = () => [...EMOTIONS].sort((a, b) => estimator.probabilities[b.key] - estimator.probabilities[a.key]);

  return estimator;
}
