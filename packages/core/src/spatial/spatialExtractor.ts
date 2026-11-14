import type { EngineConfig } from "../config";
import type { Extractor, SpatialFeatures } from "../types";

function rms(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) {
    sum += sample * sample;
  }
  return samples.length > 0 ? Math.sqrt(sum / samples.length) : 0;
}

export function createSpatialExtractor(_config: EngineConfig): Extractor<SpatialFeatures> {
  return {
    process({ frame }) {
      return {
        channelCount: frame.channels.length,
        levels: frame.channels.map(rms),
        delaysMs: frame.channels.map(() => 0),
        azimuthDeg: null,
        elevationDeg: null,
        confidence: 0,
      };
    },
    reset() {},
  };
}
