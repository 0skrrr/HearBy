import type { EngineConfig } from "../config";
import { linearSlope, rootMeanSquare, toDecibels } from "../dsp/stats";
import type { DynamicsFeatures, Extractor } from "../types";

const TREND_WINDOW_SECONDS = 0.5;

export function createDynamicsExtractor(_config: EngineConfig): Extractor<DynamicsFeatures> {
  return {
    process({ frame, history }) {
      const rms = rootMeanSquare(frame.samples);
      const db = toDecibels(rms);
      const recent = history.recent(TREND_WINDOW_SECONDS);
      const times = [...recent.map((item) => item.time), frame.time];
      const levels = [...recent.map((item) => item.dynamics.db), db];
      return { rms, db, loudnessTrend: linearSlope(times, levels) };
    },
    reset() {},
  };
}
