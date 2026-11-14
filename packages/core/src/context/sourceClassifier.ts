import type { EngineConfig } from "../config";
import { mean, standardDeviation } from "../dsp/stats";
import type { ElementFeatures, HistoryView, SourceKind } from "../types";

const WINDOW_SECONDS = 1.5;
const SWITCH_AFTER_FRAMES = 8;

export interface SourceClassifier {
  classify(features: ElementFeatures, history: HistoryView): SourceKind;
  reset(): void;
}

export function guessSource(features: ElementFeatures, history: HistoryView): SourceKind {
  if (!features.form.isActive) {
    return "silence";
  }
  const frames: ElementFeatures[] = [
    ...history.recent(WINDOW_SECONDS).filter((item) => item.form.isActive),
    features,
  ];
  const voicedRatio = frames.filter((item) => item.pitch.f0 !== null).length / frames.length;
  const flatness = mean(frames.map((item) => item.texture.flatness));
  const loudnessSpread = standardDeviation(frames.map((item) => item.dynamics.db));
  if (flatness > 0.45 && voicedRatio < 0.3) {
    return "noise";
  }
  if (features.rhythm.bpm !== null) {
    return "music";
  }
  if (loudnessSpread < 4 && flatness < 0.3) {
    return "music";
  }
  if (voicedRatio > 0.15) {
    return "speech";
  }
  return "noise";
}

export function createSourceClassifier(_config: EngineConfig): SourceClassifier {
  let current: SourceKind = "silence";
  let candidate: SourceKind = "silence";
  let candidateFrames = 0;
  return {
    classify(features, history) {
      const guess = guessSource(features, history);
      if (guess === current) {
        candidateFrames = 0;
        return current;
      }
      if (guess === "silence" || current === "silence") {
        current = guess;
        candidateFrames = 0;
        return current;
      }
      candidateFrames = guess === candidate ? candidateFrames + 1 : 1;
      candidate = guess;
      if (candidateFrames >= SWITCH_AFTER_FRAMES) {
        current = guess;
        candidateFrames = 0;
      }
      return current;
    },
    reset() {
      current = "silence";
      candidate = "silence";
      candidateFrames = 0;
    },
  };
}
