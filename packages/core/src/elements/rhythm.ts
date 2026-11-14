import type { EngineConfig } from "../config";
import { createOnsetDetector } from "../dsp/onset";
import { SILENCE_DB } from "../dsp/stats";
import { estimateBpm } from "../dsp/tempo";
import type { Extractor, RhythmFeatures } from "../types";

const MIN_ONSET_DB = -55;
const TEMPO_WINDOW_SECONDS = 8;
const MIN_RATE_SPAN_SECONDS = 0.25;
const TEMPO_TIMEOUT_SECONDS = 3;

export function zeroCrossingRate(samples: Float32Array): number {
  if (samples.length < 2) {
    return 0;
  }
  let crossings = 0;
  for (let i = 1; i < samples.length; i += 1) {
    if (samples[i - 1]! >= 0 !== samples[i]! >= 0) {
      crossings += 1;
    }
  }
  return crossings / (samples.length - 1);
}

export function createRhythmExtractor(config: EngineConfig): Extractor<RhythmFeatures> {
  const detector = createOnsetDetector();
  let bpm: number | null = null;
  let lastOnset = Number.NEGATIVE_INFINITY;
  return {
    process({ frame, current, history }) {
      const flux = current.timbre?.flux ?? 0;
      const db = current.dynamics?.db ?? SILENCE_DB;
      const onset = detector.process(flux, frame.time, db > MIN_ONSET_DB);
      const rateWindow = history.recent(config.shortWindowSeconds).filter((item) => item.rhythm.onset);
      const span = Math.max(MIN_RATE_SPAN_SECONDS, Math.min(config.shortWindowSeconds, frame.time));
      const syllableRate = (rateWindow.length + (onset ? 1 : 0)) / span;
      if (onset) {
        lastOnset = frame.time;
        const onsetTimes = history
          .recent(TEMPO_WINDOW_SECONDS)
          .filter((item) => item.rhythm.onset)
          .map((item) => item.time);
        onsetTimes.push(frame.time);
        bpm = estimateBpm(onsetTimes);
      } else if (frame.time - lastOnset > TEMPO_TIMEOUT_SECONDS) {
        bpm = null;
      }
      return {
        onset,
        syllableRate,
        bpm,
        zcr: zeroCrossingRate(frame.samples),
      };
    },
    reset() {
      detector.reset();
      bpm = null;
      lastOnset = Number.NEGATIVE_INFINITY;
    },
  };
}
