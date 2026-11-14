import type { EngineConfig } from "../config";
import { linearSlope } from "../dsp/stats";
import type { ArticulationFeatures, Extractor } from "../types";

const SLOPE_WINDOW_SECONDS = 0.1;
const MAX_ATTACK_SECONDS = 1.5;
const RELEASE_RATIO = 0.9;

interface Attack {
  start: number;
  peakRms: number;
  peakTime: number;
}

export function createArticulationExtractor(_config: EngineConfig): Extractor<ArticulationFeatures> {
  let tracking: Attack | null = null;
  let lastAttackMs: number | null = null;

  function finish(): void {
    if (tracking) {
      lastAttackMs = (tracking.peakTime - tracking.start) * 1000;
      tracking = null;
    }
  }

  return {
    process({ frame, current, history }) {
      const rms = current.dynamics?.rms ?? 0;
      const db = current.dynamics?.db ?? 0;
      if (current.rhythm?.onset) {
        finish();
        tracking = { start: frame.time, peakRms: rms, peakTime: frame.time };
      } else if (tracking) {
        if (rms > tracking.peakRms) {
          tracking.peakRms = rms;
          tracking.peakTime = frame.time;
        }
        if (rms < tracking.peakRms * RELEASE_RATIO || frame.time - tracking.start > MAX_ATTACK_SECONDS) {
          finish();
        }
      }
      const recent = history.recent(SLOPE_WINDOW_SECONDS);
      const envelopeSlope = linearSlope(
        [...recent.map((item) => item.time), frame.time],
        [...recent.map((item) => item.dynamics.db), db],
      );
      return { attackTimeMs: lastAttackMs, envelopeSlope };
    },
    reset() {
      tracking = null;
      lastAttackMs = null;
    },
  };
}
