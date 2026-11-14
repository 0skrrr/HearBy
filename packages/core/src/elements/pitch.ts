import { PitchDetector } from "pitchy";
import type { EngineConfig } from "../config";
import { linearSlope, rootMeanSquare, toDecibels } from "../dsp/stats";
import { createMedianFilter } from "../smoothing/median";
import type { Extractor, PitchFeatures } from "../types";

const MIN_CLARITY = 0.8;
const MIN_DB = -50;
const CONTOUR_SECONDS = 1;
const SLOPE_SECONDS = 0.25;

function semitones(frequency: number): number {
  return 12 * Math.log2(frequency);
}

export function createPitchExtractor(config: EngineConfig): Extractor<PitchFeatures> {
  let detector = PitchDetector.forFloat32Array(config.frameSize);
  const smoother = createMedianFilter(3);
  return {
    process({ frame, current, history }) {
      if (detector.inputLength !== frame.samples.length) {
        detector = PitchDetector.forFloat32Array(frame.samples.length);
      }
      const db = current.dynamics?.db ?? toDecibels(rootMeanSquare(frame.samples));
      const loud = db > MIN_DB;
      const [raw, clarity] = loud ? detector.findPitch(frame.samples, frame.sampleRate) : [0, 0];
      const voiced = loud && clarity >= MIN_CLARITY && raw >= config.minPitchHz && raw <= config.maxPitchHz;
      if (!voiced) {
        smoother.reset();
      }
      const f0 = voiced ? smoother.push(raw) : null;
      const contour = history
        .recent(CONTOUR_SECONDS)
        .map((item) => item.pitch.f0)
        .filter((value): value is number => value !== null);
      if (f0 !== null) {
        contour.push(f0);
      }
      const slopePoints = history
        .recent(SLOPE_SECONDS)
        .filter((item) => item.pitch.f0 !== null)
        .map((item) => ({ time: item.time, f0: item.pitch.f0! }));
      if (f0 !== null) {
        slopePoints.push({ time: frame.time, f0 });
      }
      const slope =
        slopePoints.length >= 3
          ? linearSlope(
              slopePoints.map((point) => point.time),
              slopePoints.map((point) => semitones(point.f0)),
            )
          : 0;
      return { f0, confidence: loud ? clarity : 0, slope, contour };
    },
    reset() {
      smoother.reset();
    },
  };
}
