import { SAMPLE_RATE, FFT_SIZE } from "../audio/audioEngine.js";

export const BIN_COUNT = FFT_SIZE / 2;
export const HZ_PER_BIN = SAMPLE_RATE / FFT_SIZE;

const MIN_PITCH_HZ = 65;
const MAX_PITCH_HZ = 700;
const YIN_THRESHOLD = 0.18;
const YIN_FALLBACK_THRESHOLD = 0.35;

export function detectPitchYin(samples) {
  const windowSize = FFT_SIZE / 2;
  const minLag = Math.floor(SAMPLE_RATE / MAX_PITCH_HZ);
  const maxLag = Math.floor(SAMPLE_RATE / MIN_PITCH_HZ);
  const difference = new Float32Array(maxLag + 2);

  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let index = 0; index < windowSize; index++) {
      const delta = samples[index] - samples[index + lag];
      sum += delta * delta;
    }
    difference[lag] = sum;
  }

  let runningSum = 0;
  difference[0] = 1;
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    runningSum += difference[lag];
    difference[lag] = runningSum ? (difference[lag] * lag) / runningSum : 1;
  }

  let bestLag = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (difference[lag] < YIN_THRESHOLD) {
      while (lag + 1 <= maxLag && difference[lag + 1] < difference[lag]) lag++;
      bestLag = lag;
      break;
    }
  }
  if (bestLag < 0) {
    let lowest = 1;
    let lowestLag = -1;
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (difference[lag] < lowest) {
        lowest = difference[lag];
        lowestLag = lag;
      }
    }
    if (lowest >= YIN_FALLBACK_THRESHOLD) return { frequencyHz: 0, clarity: 0 };
    bestLag = lowestLag;
  }

  const before = difference[bestLag - 1];
  const at = difference[bestLag];
  const after = difference[bestLag + 1];
  const curvature = before + after - 2 * at;
  const shift = curvature ? (0.5 * (before - after)) / curvature : 0;
  return { frequencyHz: SAMPLE_RATE / (bestLag + shift), clarity: 1 - at };
}

function createMelFilterbank(filterCount = 26, lowHz = 80, highHz = 8000) {
  const toMel = (hz) => 2595 * Math.log10(1 + hz / 700);
  const fromMel = (mel) => 700 * (Math.pow(10, mel / 2595) - 1);
  const edges = [];
  for (let index = 0; index < filterCount + 2; index++) {
    const mel = toMel(lowHz) + ((toMel(highHz) - toMel(lowHz)) * index) / (filterCount + 1);
    edges.push(Math.round(fromMel(mel) / HZ_PER_BIN));
  }
  const filters = [];
  for (let filter = 1; filter <= filterCount; filter++) {
    const start = edges[filter - 1];
    const peak = edges[filter];
    const end = edges[filter + 1];
    const weights = [];
    for (let bin = start; bin <= end; bin++) {
      const weight = bin < peak ? (bin - start) / Math.max(1, peak - start) : (end - bin) / Math.max(1, end - peak);
      weights.push([bin, weight]);
    }
    filters.push(weights);
  }
  return filters;
}

const MEL_FILTERBANK = createMelFilterbank();

export function computeMfcc(magnitudes, coefficientCount = 13) {
  const logEnergies = MEL_FILTERBANK.map((weights) => {
    let energy = 0;
    for (const [bin, weight] of weights) energy += weight * magnitudes[bin] * magnitudes[bin];
    return Math.log(energy + 1e-12);
  });
  const coefficients = [];
  for (let coefficient = 0; coefficient < coefficientCount; coefficient++) {
    let value = 0;
    for (let band = 0; band < logEnergies.length; band++) {
      value += logEnergies[band] * Math.cos((Math.PI * coefficient * (band + 0.5)) / logEnergies.length);
    }
    coefficients.push(value);
  }
  return coefficients;
}

export function computeChroma(magnitudes) {
  const chroma = new Array(12).fill(0);
  for (let bin = 1; bin < BIN_COUNT; bin++) {
    const hz = bin * HZ_PER_BIN;
    if (hz < 60 || hz > 5000) continue;
    const pitchClass = ((Math.round(12 * Math.log2(hz / 261.63)) % 12) + 12) % 12;
    chroma[pitchClass] += magnitudes[bin] * magnitudes[bin];
  }
  const strongest = Math.max(...chroma) || 1;
  return chroma.map((value) => value / strongest);
}

export function countSpectralPeaks(decibels) {
  let loudest = -200;
  for (let bin = 2; bin < BIN_COUNT - 2; bin++) loudest = Math.max(loudest, decibels[bin]);
  let peaks = 0;
  for (let bin = 3; bin < BIN_COUNT - 3; bin++) {
    const hz = bin * HZ_PER_BIN;
    if (hz < 80 || hz > 8000) continue;
    const level = decibels[bin];
    const isLocalPeak = level > decibels[bin - 1] && level > decibels[bin + 1];
    const isProminent = level > decibels[bin - 3] + 6 && level > decibels[bin + 3] + 6;
    if (level > loudest - 45 && isLocalPeak && isProminent) peaks++;
  }
  return peaks;
}

export function harmonicEnergy(magnitudes, fundamentalHz) {
  let energy = 0;
  for (let harmonic = 1; harmonic * fundamentalHz < 8000; harmonic++) {
    const centerBin = Math.round((harmonic * fundamentalHz) / HZ_PER_BIN);
    for (let bin = centerBin - 1; bin <= centerBin + 1; bin++) {
      if (bin > 0 && bin < BIN_COUNT) energy += magnitudes[bin] * magnitudes[bin];
    }
  }
  return energy;
}
