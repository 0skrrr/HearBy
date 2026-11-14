import type { EngineConfig } from "../config";
import { findPeaks } from "../dsp/peaks";
import type { Extractor, TextureFeatures } from "../types";

const EPSILON = 1e-10;

export function spectralFlatness(spectrum: Float32Array): number {
  let logSum = 0;
  let sum = 0;
  const count = spectrum.length - 1;
  for (let bin = 1; bin < spectrum.length; bin += 1) {
    const value = spectrum[bin]!;
    logSum += Math.log(value + EPSILON);
    sum += value;
  }
  if (count <= 0 || sum / count < 1e-9) {
    return 0;
  }
  return Math.exp(logSum / count) / (sum / count);
}

export function createTextureExtractor(_config: EngineConfig): Extractor<TextureFeatures> {
  return {
    process({ frame }) {
      return {
        flatness: spectralFlatness(frame.spectrum),
        peakCount: findPeaks(frame.spectrum).length,
      };
    },
    reset() {},
  };
}
