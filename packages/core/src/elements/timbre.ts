import type { EngineConfig } from "../config";
import { binFrequency } from "../engine/spectrum";
import { extractMfcc } from "../dsp/mfcc";
import { spectralFlux } from "../dsp/onset";
import type { Extractor, TimbreFeatures } from "../types";

export function spectralCentroid(spectrum: Float32Array, sampleRate: number): number {
  let weighted = 0;
  let total = 0;
  for (let bin = 1; bin < spectrum.length; bin += 1) {
    weighted += binFrequency(bin, sampleRate, spectrum.length) * spectrum[bin]!;
    total += spectrum[bin]!;
  }
  return total > 1e-9 ? weighted / total : 0;
}

export function createTimbreExtractor(_config: EngineConfig): Extractor<TimbreFeatures> {
  let previous: Float32Array | null = null;
  return {
    process({ frame }) {
      const flux = spectralFlux(frame.spectrum, previous);
      previous = frame.spectrum.slice();
      return {
        centroid: spectralCentroid(frame.spectrum, frame.sampleRate),
        flux,
        mfcc: extractMfcc(frame.samples, frame.sampleRate),
      };
    },
    reset() {
      previous = null;
    },
  };
}
