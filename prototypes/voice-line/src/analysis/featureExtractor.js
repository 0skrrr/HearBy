import { FFT_SIZE, SAMPLE_RATE } from "../audio/audioEngine.js";
import { clamp, median, semitonesFromHz, hzFromSemitones } from "../math.js";
import { createEmptySoundFeatures, createEmptySignalInfo } from "./soundFeatures.js";
import {
  BIN_COUNT,
  HZ_PER_BIN,
  detectPitchYin,
  computeMfcc,
  computeChroma,
  countSpectralPeaks,
  harmonicEnergy,
} from "./spectralTools.js";

const HISTORY_MS = 3000;
const ONSET_HISTORY_MS = 8000;
const MFCC_HISTORY_MS = 2000;
const VAD_HANGOVER_FRAMES = 8;
const VAD_MARGIN_DB = 9;
const VAD_MIN_THRESHOLD_DB = -52;
const NOISE_FLOOR_RISE_PER_FRAME_DB = 0.03;
const ONSET_RISE_DB = 5;
const ONSET_REARM_DROP_DB = 3;
const NEAR_PEAK_DB = 3;
const PAUSE_FOR_BOUNDARY_MS = 350;
const NOVELTY_FOR_BOUNDARY = 0.55;
const DEFAULT_SPEAKER_HZ = 150;
const SINGLE_VOICE_MIN_CLARITY_DB = 7;

function createMemory() {
  return {
    noiseFloorDb: -60,
    hangoverFrames: 0,
    wasActive: false,
    pauseStartMs: null,
    lastBoundaryMs: 0,
    lastPauseMs: 0,
    smoothedFlux: 0,
    highFrequencyShare: 0,
    roomNoise: 0,
    recentPitchHz: [],
    smoothedSemitones: null,
    speakerBaselineSemitones: semitonesFromHz(DEFAULT_SPEAKER_HZ),
    baselineMeasuredFromFile: false,
    frames: [],
    onsetDetector: { armed: true, valleyDb: -100, peakDb: -100, peakTimeMs: 0, rising: false },
    onsetTimesMs: [],
    attacks: [],
    lastAttackMs: null,
    attackJustMeasured: false,
    previousDb: -100,
    previousFrameTime: null,
    smoothedEnvelopeSlope: 0,
    mfccFrames: [],
    sourceLabel: { current: "silence", candidate: null, candidateSinceMs: 0 },
  };
}

function readSpectrum(decibels, previousMagnitudes) {
  const magnitudes = new Float32Array(BIN_COUNT);
  const sums = { power: 0, weightedHz: 0, highPower: 0, bodyPower: 0, effortPower: 0, logPower: 0, flatnessPower: 0, flatnessBins: 0, flux: 0, magnitude: 0 };
  for (let bin = 1; bin < BIN_COUNT; bin++) {
    const hz = bin * HZ_PER_BIN;
    const power = Math.pow(10, decibels[bin] / 10);
    magnitudes[bin] = Math.sqrt(power);
    if (hz < 80 || hz > 8000) continue;
    sums.power += power;
    sums.weightedHz += power * hz;
    if (hz > 2000) sums.highPower += power;
    if (hz < 1000) sums.bodyPower += power;
    else if (hz < 5000) sums.effortPower += power;
    if (hz > 300 && hz < 6000) {
      sums.logPower += Math.log(power + 1e-20);
      sums.flatnessPower += power;
      sums.flatnessBins++;
    }
    const increase = magnitudes[bin] - previousMagnitudes[bin];
    if (increase > 0) sums.flux += increase;
    sums.magnitude += magnitudes[bin];
  }
  return { magnitudes, sums };
}

function updateVoiceActivity(memory, db, timeMs, form) {
  if (db < memory.noiseFloorDb) memory.noiseFloorDb = memory.noiseFloorDb * 0.7 + db * 0.3;
  else memory.noiseFloorDb = Math.min(db, memory.noiseFloorDb + NOISE_FLOOR_RISE_PER_FRAME_DB);

  const isAboveNoiseFloor = db > Math.max(VAD_MIN_THRESHOLD_DB, memory.noiseFloorDb + VAD_MARGIN_DB);
  memory.hangoverFrames = isAboveNoiseFloor ? VAD_HANGOVER_FRAMES : Math.max(0, memory.hangoverFrames - 1);
  const isActive = isAboveNoiseFloor || memory.hangoverFrames > 0;

  let pauseEnded = false;
  if (isActive) {
    if (!memory.wasActive && memory.pauseStartMs !== null) {
      const pauseMs = timeMs - memory.pauseStartMs;
      if (pauseMs > PAUSE_FOR_BOUNDARY_MS && timeMs - memory.lastBoundaryMs > 300) {
        pauseEnded = true;
        memory.lastBoundaryMs = timeMs;
        memory.lastPauseMs = pauseMs;
      }
    }
    memory.pauseStartMs = null;
  } else if (memory.wasActive || memory.pauseStartMs === null) {
    memory.pauseStartMs = memory.pauseStartMs ?? timeMs;
  }
  memory.wasActive = isActive;

  form.isActive = isActive;
  form.pauseMs = isActive ? 0 : Math.round(timeMs - (memory.pauseStartMs ?? timeMs));
  return { isAboveNoiseFloor, pauseEnded };
}

function updateSpectralShape(memory, features, previous, spectrum, decibels, isAboveNoiseFloor) {
  const { magnitudes, sums } = spectrum;
  if (sums.power > 0 && isAboveNoiseFloor) {
    features.timbre.centroid = sums.weightedHz / sums.power;
    memory.smoothedFlux = memory.smoothedFlux * 0.6 + clamp(sums.flux / (sums.magnitude + 1e-9)) * 0.4;
    features.timbre.flux = Number(memory.smoothedFlux.toFixed(3));
    features.texture.flatness = Math.exp(sums.logPower / sums.flatnessBins) / (sums.flatnessPower / sums.flatnessBins + 1e-20);
    memory.highFrequencyShare = memory.highFrequencyShare * 0.7 + (sums.highPower / sums.power) * 0.3;
    features.timbre.mfcc = computeMfcc(magnitudes);
    features.texture.peakCount = countSpectralPeaks(decibels);
    features.harmony.chroma = computeChroma(magnitudes);
  } else {
    features.timbre.mfcc = previous.timbre.mfcc.map((value) => value * 0.9);
    features.harmony.chroma = previous.harmony.chroma.map((value) => value * 0.9);
    features.timbre.centroid = previous.timbre.centroid;
    features.texture.flatness = previous.texture.flatness * 0.95;
  }
}

function updatePitch(memory, features, previous, samples, spectrum, isAboveNoiseFloor) {
  let detection = { frequencyHz: 0, clarity: 0 };
  if (isAboveNoiseFloor) detection = detectPitchYin(samples);
  const isVoiced = detection.frequencyHz > 65 && detection.frequencyHz < 700 && detection.clarity > 0.65;
  features.pitch.confidence = Number(detection.clarity.toFixed(3));
  if (!isVoiced) return false;

  memory.recentPitchHz.push(detection.frequencyHz);
  if (memory.recentPitchHz.length > 3) memory.recentPitchHz.shift();
  const semitones = semitonesFromHz(median(memory.recentPitchHz));
  const continuesVoicedRun = previous.pitch.f0 != null && memory.smoothedSemitones != null;
  memory.smoothedSemitones = continuesVoicedRun ? memory.smoothedSemitones * 0.6 + semitones * 0.4 : semitones;
  memory.speakerBaselineSemitones += (memory.smoothedSemitones - memory.speakerBaselineSemitones) * 0.0006;

  features.pitch.f0 = hzFromSemitones(memory.smoothedSemitones);
  features.harmony.peakRatio = clamp(harmonicEnergy(spectrum.magnitudes, features.pitch.f0) / (spectrum.sums.power + 1e-12));
  features.harmony.hnr = clamp(10 * Math.log10(detection.clarity / (1 - detection.clarity + 1e-4)), -5, 35);
  return true;
}

function recordFrame(memory, features, db, timeMs, isVoiced, isAboveNoiseFloor, frameTiltDb) {
  memory.frames.push({
    timeMs,
    semitones: isVoiced ? memory.smoothedSemitones : null,
    db,
    isAboveNoiseFloor,
    highFrequencyShare: memory.highFrequencyShare,
    spectralTiltDb: frameTiltDb,
    flatness: features.texture.flatness,
    hnr: features.harmony.hnr,
    peakRatio: features.harmony.peakRatio,
  });
  while (memory.frames.length && timeMs - memory.frames[0].timeMs > HISTORY_MS) memory.frames.shift();
}

function updatePitchMovement(memory, features, timeMs) {
  const voicedFrames = memory.frames.filter((frame) => frame.semitones != null);
  const recent = voicedFrames.filter((frame) => timeMs - frame.timeMs < 300);
  if (recent.length > 4) {
    const first = recent[0];
    const last = recent[recent.length - 1];
    const seconds = (last.timeMs - first.timeMs) / 1000 + 1e-3;
    features.pitch.slope = Number(((last.semitones - first.semitones) / seconds).toFixed(2));
  }
  features.pitch.contour = voicedFrames.slice(-32).map((frame) => Number(frame.semitones.toFixed(2)));
}

function measureAttackTime(memory) {
  const frames = memory.frames;
  const { peakDb, peakTimeMs } = memory.onsetDetector;
  let peakIndex = frames.length - 1;
  while (peakIndex > 0 && frames[peakIndex].timeMs > peakTimeMs) peakIndex--;
  let valleyIndex = peakIndex;
  while (
    valleyIndex > 0 &&
    frames[valleyIndex - 1].db <= frames[valleyIndex].db + 0.3 &&
    peakTimeMs - frames[valleyIndex - 1].timeMs < 400
  ) {
    valleyIndex--;
  }
  const startThresholdDb = frames[valleyIndex].db + 0.25 * (peakDb - frames[valleyIndex].db);
  let riseStartMs = frames[valleyIndex].timeMs;
  for (let index = peakIndex; index >= valleyIndex; index--) {
    if (frames[index].db < startThresholdDb) {
      riseStartMs = frames[index].timeMs;
      break;
    }
  }
  let nearPeakMs = peakTimeMs;
  for (let index = valleyIndex; index <= peakIndex; index++) {
    if (frames[index].timeMs >= riseStartMs && frames[index].db >= peakDb - NEAR_PEAK_DB) {
      nearPeakMs = frames[index].timeMs;
      break;
    }
  }
  return Math.round(Math.max(5, nearPeakMs - riseStartMs));
}

function updateOnsetsAndAttacks(memory, db, timeMs, isAboveNoiseFloor) {
  const detector = memory.onsetDetector;
  let onset = false;
  if (detector.armed) {
    detector.valleyDb = Math.min(detector.valleyDb, db);
    if (db > detector.valleyDb + ONSET_RISE_DB && isAboveNoiseFloor) {
      onset = true;
      detector.armed = false;
      detector.peakDb = db;
      detector.peakTimeMs = timeMs;
      detector.rising = true;
      memory.onsetTimesMs.push(timeMs);
    }
  } else {
    if (db > detector.peakDb) {
      detector.peakDb = db;
      detector.peakTimeMs = timeMs;
    } else if (detector.rising && db < detector.peakDb - 0.5) {
      detector.rising = false;
      memory.lastAttackMs = measureAttackTime(memory);
      memory.attackJustMeasured = true;
      memory.attacks.push({ timeMs, attackMs: memory.lastAttackMs });
    }
    if (db < detector.peakDb - ONSET_REARM_DROP_DB) {
      detector.armed = true;
      detector.valleyDb = db;
    }
  }
  while (memory.onsetTimesMs.length && timeMs - memory.onsetTimesMs[0] > ONSET_HISTORY_MS) memory.onsetTimesMs.shift();
  return onset;
}

function estimateBeatsPerMinute(onsetTimesMs) {
  if (onsetTimesMs.length < 5) return null;
  const intervals = [];
  for (let index = 1; index < onsetTimesMs.length; index++) intervals.push(onsetTimesMs[index] - onsetTimesMs[index - 1]);
  const typical = median(intervals);
  const spread = Math.sqrt(intervals.reduce((sum, interval) => sum + (interval - typical) ** 2, 0) / intervals.length) / typical;
  if (spread >= 0.3) return null;
  let bpm = 60000 / typical;
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm /= 2;
  return Math.round(bpm);
}

function updateRhythm(memory, features, timeMs, elapsedSeconds) {
  const lastFourSeconds = memory.onsetTimesMs.filter((onsetMs) => timeMs - onsetMs < 4000);
  features.rhythm.syllableRate = Number((lastFourSeconds.length / Math.min(4, Math.max(1, elapsedSeconds))).toFixed(2));
  features.rhythm.bpm = estimateBeatsPerMinute(memory.onsetTimesMs);
}

function updateArticulation(memory, features, db, now) {
  features.articulation.attackTimeMs = memory.lastAttackMs;
  const frameSeconds = (now - (memory.previousFrameTime ?? now)) / 1000 || 1 / 60;
  const slope = (db - memory.previousDb) / frameSeconds;
  memory.previousDb = db;
  memory.previousFrameTime = now;
  memory.smoothedEnvelopeSlope = memory.smoothedEnvelopeSlope * 0.8 + clamp(slope, -400, 400) * 0.2;
  features.articulation.envelopeSlope = Math.round(memory.smoothedEnvelopeSlope);
}

function updateLoudnessTrend(memory, features, timeMs) {
  const active = memory.frames.filter((frame) => frame.isAboveNoiseFloor && timeMs - frame.timeMs < 600);
  if (active.length <= 6) return;
  const meanDb = (frames) => frames.reduce((sum, frame) => sum + frame.db, 0) / frames.length;
  features.dynamics.loudnessTrend = Number(((meanDb(active.slice(-3)) - meanDb(active.slice(0, 3))) / 0.6).toFixed(1));
}

function averageMfcc(frames) {
  const result = new Array(13).fill(0);
  for (const frame of frames) frame.mfcc.forEach((value, index) => (result[index] += value / frames.length));
  return result;
}

function updateNovelty(memory, features, timeMs, isAboveNoiseFloor) {
  if (isAboveNoiseFloor) memory.mfccFrames.push({ timeMs, mfcc: features.timbre.mfcc });
  while (memory.mfccFrames.length && timeMs - memory.mfccFrames[0].timeMs > MFCC_HISTORY_MS) memory.mfccFrames.shift();
  const recent = memory.mfccFrames.filter((frame) => timeMs - frame.timeMs < 250);
  const older = memory.mfccFrames.filter((frame) => timeMs - frame.timeMs >= 250);
  if (recent.length <= 3 || older.length <= 10) return;
  const recentShape = averageMfcc(recent);
  const olderShape = averageMfcc(older);
  let distanceSquared = 0;
  for (let index = 1; index < 13; index++) distanceSquared += (recentShape[index] - olderShape[index]) ** 2;
  features.form.novelty = Number(clamp(Math.sqrt(distanceSquared) / 25).toFixed(3));
}

function readStereoDirection(engine, buffers, db, rms, isAboveNoiseFloor, isStereo) {
  if (!isStereo) {
    return { channelCount: 1, levels: [Number(rms.toFixed(4))], delaysMs: [0], azimuthDeg: null, elevationDeg: null, confidence: 0 };
  }
  engine.leftAnalyser.getFloatTimeDomainData(buffers.left);
  engine.rightAnalyser.getFloatTimeDomainData(buffers.right);
  let leftPower = 0;
  let rightPower = 0;
  for (let index = 0; index < FFT_SIZE; index++) {
    leftPower += buffers.left[index] ** 2;
    rightPower += buffers.right[index] ** 2;
  }
  const leftLevel = Math.sqrt(leftPower / FFT_SIZE);
  const rightLevel = Math.sqrt(rightPower / FFT_SIZE);

  let bestCorrelation = 0;
  let bestLag = 0;
  for (let lag = -48; lag <= 48; lag += 2) {
    let correlation = 0;
    for (let index = 64; index < FFT_SIZE - 64; index += 2) correlation += buffers.left[index] * buffers.right[index + lag];
    if (correlation > bestCorrelation) {
      bestCorrelation = correlation;
      bestLag = lag;
    }
  }
  const levelDifferenceDb = 20 * Math.log10((rightLevel + 1e-9) / (leftLevel + 1e-9));
  return {
    channelCount: 2,
    levels: [Number(leftLevel.toFixed(4)), Number(rightLevel.toFixed(4))],
    delaysMs: [0, Number(((bestLag / SAMPLE_RATE) * 1000).toFixed(3))],
    azimuthDeg: isAboveNoiseFloor ? Math.round(clamp(levelDifferenceDb / 14, -1, 1) * 90) : null,
    elevationDeg: null,
    confidence: isAboveNoiseFloor ? Number(clamp((db + 50) / 30).toFixed(2)) : 0,
  };
}

function classifySource(memory, timeMs, elapsedSeconds) {
  const window = memory.frames.filter((frame) => timeMs - frame.timeMs < 1500);
  const frameCount = window.length || 1;
  const voiced = window.filter((frame) => frame.semitones != null);
  const activeShare = window.filter((frame) => frame.isAboveNoiseFloor).length / frameCount;
  const voicedShare = voiced.length / frameCount;
  const meanPeakRatio = voiced.reduce((sum, frame) => sum + frame.peakRatio, 0) / Math.max(1, voiced.length);
  const typicalClarityDb = voiced.length ? median(voiced.map((frame) => frame.hnr)) : 0;

  let longestGap = 0;
  let gap = 0;
  for (const frame of memory.frames) {
    if (!frame.isAboveNoiseFloor) {
      gap++;
      longestGap = Math.max(longestGap, gap);
    } else {
      gap = 0;
    }
  }

  let detected = "silence";
  if (activeShare > 0.2) {
    const isContinuousTone = activeShare > 0.95 && voicedShare > 0.6 && meanPeakRatio > 0.25 && longestGap < 10 && elapsedSeconds > 2.5;
    const soundsLikeOneVoice = typicalClarityDb >= SINGLE_VOICE_MIN_CLARITY_DB;
    if (isContinuousTone && !soundsLikeOneVoice) detected = "music";
    else if (voicedShare > 0.2) detected = "speech";
    else detected = "noise";
  }

  const label = memory.sourceLabel;
  if (detected === label.current) {
    label.candidate = null;
  } else if (label.candidate !== detected) {
    label.candidate = detected;
    label.candidateSinceMs = timeMs;
  } else if (timeMs - label.candidateSinceMs > 500) {
    label.current = detected;
    label.candidate = null;
  }
  return label.current;
}

export function createFeatureExtractor(engine) {
  const buffers = {
    samples: new Float32Array(FFT_SIZE),
    decibels: new Float32Array(BIN_COUNT),
    left: new Float32Array(FFT_SIZE),
    right: new Float32Array(FFT_SIZE),
  };
  const extractor = {
    memory: createMemory(),
    features: createEmptySoundFeatures(),
    signal: createEmptySignalInfo(),
    previousMagnitudes: new Float32Array(BIN_COUNT),
  };

  extractor.reset = () => {
    extractor.memory = createMemory();
    extractor.features = createEmptySoundFeatures();
    extractor.signal = createEmptySignalInfo();
  };

  extractor.setSpeakerBaseline = (semitones) => {
    extractor.memory.speakerBaselineSemitones = semitones;
    extractor.memory.baselineMeasuredFromFile = true;
  };

  extractor.markSilent = () => {
    const features = extractor.features;
    features.form.isActive = false;
    features.rhythm.onset = false;
    features.pitch.f0 = null;
    features.dynamics.db = -100;
  };

  extractor.analyse = (now, startTime, { isStereo }) => {
    const memory = extractor.memory;
    const previous = extractor.features;
    const features = createEmptySoundFeatures();
    const elapsedSeconds = (now - startTime) / 1000;
    const timeMs = elapsedSeconds * 1000;
    features.time = Number(elapsedSeconds.toFixed(3));

    engine.analyser.getFloatTimeDomainData(buffers.samples);
    engine.analyser.getFloatFrequencyData(buffers.decibels);

    let power = 0;
    let zeroCrossings = 0;
    for (let index = 0; index < FFT_SIZE; index++) {
      power += buffers.samples[index] ** 2;
      if (index && buffers.samples[index] >= 0 !== buffers.samples[index - 1] >= 0) zeroCrossings++;
    }
    const rms = Math.sqrt(power / FFT_SIZE);
    const db = Math.max(-100, 20 * Math.log10(rms + 1e-9));
    features.dynamics.rms = rms;
    features.dynamics.db = db;
    features.rhythm.zcr = Number((zeroCrossings / FFT_SIZE).toFixed(4));

    const spectrum = readSpectrum(buffers.decibels, extractor.previousMagnitudes);
    extractor.previousMagnitudes = spectrum.magnitudes;

    const { isAboveNoiseFloor, pauseEnded } = updateVoiceActivity(memory, db, timeMs, features.form);
    updateSpectralShape(memory, features, previous, spectrum, buffers.decibels, isAboveNoiseFloor);
    const isVoiced = updatePitch(memory, features, previous, buffers.samples, spectrum, isAboveNoiseFloor);

    if (memory.sourceLabel.current !== "music") {
      memory.roomNoise = memory.roomNoise * 0.97 + clamp((memory.noiseFloorDb + 62) / 22) * 0.03;
    }

    const frameTiltDb = spectrum.sums.bodyPower > 0 ? 10 * Math.log10((spectrum.sums.effortPower + 1e-12) / spectrum.sums.bodyPower) : null;
    recordFrame(memory, features, db, timeMs, isVoiced, isAboveNoiseFloor, frameTiltDb);
    updatePitchMovement(memory, features, timeMs);
    features.rhythm.onset = updateOnsetsAndAttacks(memory, db, timeMs, isAboveNoiseFloor);
    updateRhythm(memory, features, timeMs, elapsedSeconds);
    updateArticulation(memory, features, db, now);
    updateLoudnessTrend(memory, features, timeMs);
    updateNovelty(memory, features, timeMs, isAboveNoiseFloor);

    let segmentBoundary = pauseEnded;
    if (features.form.novelty > NOVELTY_FOR_BOUNDARY && timeMs - memory.lastBoundaryMs > 1500) {
      segmentBoundary = true;
      memory.lastBoundaryMs = timeMs;
    }
    features.form.segmentBoundary = segmentBoundary;

    features.spatial = readStereoDirection(engine, buffers, db, rms, isAboveNoiseFloor, isStereo);
    features.source = classifySource(memory, timeMs, elapsedSeconds);

    extractor.features = features;
    extractor.signal = { isVoiced, isAboveNoiseFloor, highFrequencyShare: memory.highFrequencyShare };
    return features;
  };

  return extractor;
}
