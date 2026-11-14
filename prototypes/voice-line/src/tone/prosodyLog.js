import { clamp, median, semitonesFromHz } from "../math.js";

const LOG_MS = 90000;
const UTTERANCE_LEAD_MS = 400;
const MIN_ACTIVE_FRAMES = 10;
const MIN_PITCH_FRAMES = 6;
const MIN_BASELINE_ACTIVE_SECONDS = 6;

function percentile(sortedValues, share) {
  const index = Math.min(sortedValues.length - 1, Math.max(0, Math.round(share * (sortedValues.length - 1))));
  return sortedValues[index];
}

function describeFrames(frames) {
  const active = frames.filter((frame) => frame.isActive);
  if (active.length < MIN_ACTIVE_FRAMES || frames.length < 2) return null;
  const frameSeconds = (frames[frames.length - 1].timeMs - frames[0].timeMs) / 1000 / (frames.length - 1);
  const activeSeconds = Math.max(0.2, active.length * frameSeconds);
  const pitches = active.map((frame) => frame.semitones).filter((value) => value != null);
  const sortedPitches = [...pitches].sort((first, second) => first - second);
  const hasPitch = pitches.length >= MIN_PITCH_FRAMES;
  const third = Math.floor(pitches.length / 3);
  return {
    activeSeconds,
    rate: active.filter((frame) => frame.onset).length / activeSeconds,
    pitch: hasPitch ? median(pitches) : null,
    spread: hasPitch ? percentile(sortedPitches, 0.85) - percentile(sortedPitches, 0.15) : null,
    loudness: median(active.map((frame) => frame.db)),
    tension: median(active.map((frame) => frame.tension)),
    endingSemitones: hasPitch && third >= 2 ? median(pitches.slice(-third)) - median(pitches.slice(third, 2 * third)) : 0,
  };
}

function compareWithBaseline(utterance, baseline) {
  if (!baseline || baseline.activeSeconds < MIN_BASELINE_ACTIVE_SECONDS) return null;
  return {
    pitchDifference: utterance.pitch != null && baseline.pitch != null ? utterance.pitch - baseline.pitch : 0,
    spreadRatio: utterance.spread != null && baseline.spread != null ? utterance.spread / Math.max(1, baseline.spread) : 1,
    loudnessDifference: utterance.loudness - baseline.loudness,
    rateRatio: baseline.rate > 0.5 ? utterance.rate / baseline.rate : 1,
  };
}

function cuesFrom(relative) {
  if (!relative) return null;
  return {
    slower: clamp((0.9 - relative.rateRatio) / 0.35),
    faster: clamp((relative.rateRatio - 1.2) / 0.4),
    lower: clamp((-relative.pitchDifference - 0.7) / 2.5),
    higher: clamp((relative.pitchDifference - 0.7) / 2.5),
    flatter: clamp((0.8 - relative.spreadRatio) / 0.45),
    exaggerated: clamp((relative.spreadRatio - 1.35) / 0.8),
    louder: clamp((relative.loudnessDifference - 3) / 6),
    quieter: clamp((-relative.loudnessDifference - 3) / 6),
  };
}

const CUE_WORDS = [
  ["slower", "slower than usual"],
  ["faster", "faster than usual"],
  ["lower", "lower than usual"],
  ["higher", "higher than usual"],
  ["flatter", "flat melody"],
  ["exaggerated", "exaggerated melody"],
  ["louder", "louder than usual"],
  ["quieter", "quieter than usual"],
];

function wordsFor(cues, utterance) {
  const words = cues ? CUE_WORDS.filter(([key]) => cues[key] > 0.4).map(([, text]) => text) : [];
  if (utterance.endingSemitones > 1.5) words.push("ends rising");
  else if (utterance.endingSemitones < -1.5) words.push("ends falling");
  if (utterance.tension > 0.65) words.push("tense voice");
  return words;
}

export function createProsodyLog() {
  const log = { frames: [] };

  log.reset = () => {
    log.frames = [];
  };

  log.record = (nowMs, features, visual) => {
    log.frames.push({
      timeMs: nowMs,
      isActive: features.form.isActive,
      db: features.dynamics.db,
      semitones: features.pitch.f0 ? semitonesFromHz(features.pitch.f0) : null,
      onset: features.rhythm.onset,
      tension: visual.tension,
    });
    while (log.frames.length && nowMs - log.frames[0].timeMs > LOG_MS) log.frames.shift();
  };

  log.summarize = (startedAtMs, endedAtMs) => {
    const windowFrames = log.frames.filter((frame) => frame.timeMs >= startedAtMs - UTTERANCE_LEAD_MS && frame.timeMs <= endedAtMs);
    const utterance = describeFrames(windowFrames);
    if (!utterance) return null;
    const baseline = describeFrames(log.frames);
    const relative = compareWithBaseline(utterance, baseline);
    const cues = cuesFrom(relative);
    return { ...utterance, relative, cues, isLearning: !relative, words: wordsFor(cues, utterance) };
  };

  return log;
}
