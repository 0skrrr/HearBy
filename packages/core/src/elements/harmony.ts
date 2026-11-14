import type { EngineConfig } from "../config";
import { computeChroma } from "../dsp/chroma";
import { harmonicToNoiseRatio } from "../dsp/hnr";
import type { Extractor, HarmonyFeatures } from "../types";

export function peakPowerRatio(spectrum: Float32Array): number {
  let peak = 0;
  let total = 0;
  for (let bin = 1; bin < spectrum.length; bin += 1) {
    const power = spectrum[bin]! ** 2;
    peak = Math.max(peak, power);
    total += power;
  }
  return total > 0 ? peak / total : 0;
}

export function createHarmonyExtractor(_config: EngineConfig): Extractor<HarmonyFeatures> {
  return {
    process({ frame, current }) {
      return {
        hnr: harmonicToNoiseRatio(current.pitch?.confidence ?? 0),
        peakRatio: peakPowerRatio(frame.spectrum),
        chroma: computeChroma(frame.spectrum, frame.sampleRate, frame.samples.length),
      };
    },
    reset() {},
  };
}
