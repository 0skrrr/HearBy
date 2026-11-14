const MIN_ONSETS = 8;
const MIN_PERIOD_SECONDS = 0.25;
const MAX_PERIOD_SECONDS = 1.5;
const PERIOD_STEP_SECONDS = 0.005;
const TOLERANCE_SECONDS = 0.03;
const MIN_ALIGNED_RATIO = 0.8;
const MIN_BPM = 60;
const MAX_BPM = 200;

function alignedRatio(onsetTimes: readonly number[], period: number): number {
  let best = 0;
  for (const anchor of onsetTimes) {
    let aligned = 0;
    for (const time of onsetTimes) {
      const offset = Math.abs(time - anchor) % period;
      if (Math.min(offset, period - offset) <= TOLERANCE_SECONDS) {
        aligned += 1;
      }
    }
    best = Math.max(best, aligned);
  }
  return best / onsetTimes.length;
}

export function estimateBpm(onsetTimes: readonly number[]): number | null {
  if (onsetTimes.length < MIN_ONSETS) {
    return null;
  }
  let bestPeriod = 0;
  let bestRatio = 0;
  for (let period = MAX_PERIOD_SECONDS; period >= MIN_PERIOD_SECONDS; period -= PERIOD_STEP_SECONDS) {
    const ratio = alignedRatio(onsetTimes, period);
    if (ratio > bestRatio) {
      bestRatio = ratio;
      bestPeriod = period;
    }
  }
  if (bestRatio < MIN_ALIGNED_RATIO) {
    return null;
  }
  let bpm = 60 / bestPeriod;
  while (bpm < MIN_BPM) {
    bpm *= 2;
  }
  while (bpm >= MAX_BPM) {
    bpm /= 2;
  }
  return bpm;
}
