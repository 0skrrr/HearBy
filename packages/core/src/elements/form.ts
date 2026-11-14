import type { EngineConfig } from "../config";
import { mean } from "../dsp/stats";
import { createActivityDetector } from "../dsp/vad";
import type { ElementFeatures, Extractor, FormFeatures } from "../types";

const NOVELTY_WINDOW_SECONDS = 1;
const NOVELTY_THRESHOLD = 0.35;
const MIN_FRAMES_PER_HALF = 10;
const MIN_BOUNDARY_GAP_SECONDS = 1;
const NEW_PHRASE_PAUSE_SECONDS = 0.7;

type Describable = Pick<ElementFeatures, "dynamics" | "timbre" | "texture" | "rhythm">;

function describe(features: Describable): number[] {
  return [
    features.dynamics.db / 40,
    Math.log2(Math.max(features.timbre.centroid, 50) / 50) / 4,
    features.texture.flatness,
    features.rhythm.zcr * 2,
  ];
}

function averageVector(vectors: readonly number[][]): number[] {
  const size = vectors[0]?.length ?? 0;
  return Array.from({ length: size }, (_, index) => mean(vectors.map((vector) => vector[index]!)));
}

function distance(a: readonly number[], b: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) {
    sum += (a[i]! - (b[i] ?? 0)) ** 2;
  }
  return Math.sqrt(sum);
}

export function createFormExtractor(_config: EngineConfig): Extractor<FormFeatures> {
  const activity = createActivityDetector();
  let inactiveSince: number | null = null;
  let wasActive = false;
  let wasNovel = false;
  let lastBoundary = Number.NEGATIVE_INFINITY;

  return {
    process({ frame, current, history }) {
      const isActive = activity.update(current.dynamics?.db ?? Number.NEGATIVE_INFINITY);
      const pauseSeconds = inactiveSince === null ? 0 : frame.time - inactiveSince;
      if (isActive) {
        inactiveSince = null;
      } else if (inactiveSince === null) {
        inactiveSince = frame.time;
      }
      const pauseMs = isActive || inactiveSince === null ? 0 : (frame.time - inactiveSince) * 1000;

      let novelty = 0;
      if (isActive && current.dynamics && current.timbre && current.texture && current.rhythm) {
        const split = frame.time - NOVELTY_WINDOW_SECONDS;
        const active = history.recent(NOVELTY_WINDOW_SECONDS * 2).filter((item) => item.form.isActive);
        const before = active.filter((item) => item.time < split).map(describe);
        const after = active.filter((item) => item.time >= split).map(describe);
        after.push(
          describe({ dynamics: current.dynamics, timbre: current.timbre, texture: current.texture, rhythm: current.rhythm }),
        );
        if (before.length >= MIN_FRAMES_PER_HALF && after.length >= MIN_FRAMES_PER_HALF) {
          novelty = distance(averageVector(before), averageVector(after));
        }
      }

      const isNovel = novelty >= NOVELTY_THRESHOLD;
      const newPhrase = isActive && !wasActive && pauseSeconds >= NEW_PHRASE_PAUSE_SECONDS;
      const segmentBoundary =
        (newPhrase || (isNovel && !wasNovel)) && frame.time - lastBoundary >= MIN_BOUNDARY_GAP_SECONDS;
      if (segmentBoundary) {
        lastBoundary = frame.time;
      }
      wasNovel = isNovel;
      wasActive = isActive;
      return { isActive, pauseMs, segmentBoundary, novelty };
    },
    reset() {
      activity.reset();
      inactiveSince = null;
      wasActive = false;
      wasNovel = false;
      lastBoundary = Number.NEGATIVE_INFINITY;
    },
  };
}
