import { describe, expect, it } from "vitest";
import { defaultConfig } from "../src/config";
import { createSpatialExtractor } from "../src/spatial/spatialExtractor";
import { SAMPLE_RATE, sine } from "./signals";

describe("spatial", () => {
  it("reports channel count and per-channel levels", () => {
    const extractor = createSpatialExtractor(defaultConfig);
    const loud = sine(440, 2048 / SAMPLE_RATE);
    const quiet = sine(440, 2048 / SAMPLE_RATE, 0.25);
    const result = extractor.process({
      frame: { samples: loud, channels: [loud, quiet], spectrum: new Float32Array(1024), sampleRate: SAMPLE_RATE, time: 0 },
      current: {},
      previous: null,
      history: { recent: () => [] },
    });
    expect(result.channelCount).toBe(2);
    expect(result.levels[0]!).toBeCloseTo(Math.SQRT1_2, 2);
    expect(result.levels[1]!).toBeCloseTo(Math.SQRT1_2 / 4, 2);
  });
  it.todo("gccPhat estimates a 10 sample delay between noise and its delayed copy");
  it.todo("gccPhat reports low confidence for two unrelated noise signals");
  it.todo("directionFromDelays returns azimuth 0 for zero delay on a two mic pair");
  it.todo("directionFromDelays returns azimuth 90 for the maximum delay on a two mic pair");
  it.todo("returns null direction for a single microphone");
  it.todo("returns null direction when micLayout length does not match the channel count");
});
