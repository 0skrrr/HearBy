import { mean } from "./stats";

export function spectralFlux(current: Float32Array, previous: Float32Array | null): number {
  let total = 0;
  let rise = 0;
  for (let i = 1; i < current.length; i += 1) {
    const value = current[i]!;
    total += value;
    const difference = value - (previous?.[i] ?? 0);
    if (difference > 0) {
      rise += difference;
    }
  }
  return total > 1e-6 ? rise / total : 0;
}

export interface OnsetDetectorOptions {
  baseThreshold: number;
  adaptiveFactor: number;
  minGapSeconds: number;
  memoryFrames: number;
}

export interface OnsetDetector {
  process(flux: number, time: number, loudEnough: boolean): boolean;
  reset(): void;
}

const defaultOptions: OnsetDetectorOptions = {
  baseThreshold: 0.25,
  adaptiveFactor: 1.5,
  minGapSeconds: 0.06,
  memoryFrames: 28,
};

export function createOnsetDetector(options: Partial<OnsetDetectorOptions> = {}): OnsetDetector {
  const settings = { ...defaultOptions, ...options };
  let recent: number[] = [];
  let wasAbove = false;
  let lastOnset = Number.NEGATIVE_INFINITY;
  return {
    process(flux, time, loudEnough) {
      const threshold = settings.baseThreshold + settings.adaptiveFactor * mean(recent);
      const above = loudEnough && flux >= threshold;
      const onset = above && !wasAbove && time - lastOnset >= settings.minGapSeconds;
      if (onset) {
        lastOnset = time;
      }
      wasAbove = above;
      recent.push(flux);
      if (recent.length > settings.memoryFrames) {
        recent.shift();
      }
      return onset;
    },
    reset() {
      recent = [];
      wasAbove = false;
      lastOnset = Number.NEGATIVE_INFINITY;
    },
  };
}
