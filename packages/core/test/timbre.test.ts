import { describe, expect, it } from "vitest";
import { analyze, between, last, middle } from "./analyze";
import { concat, sine, whiteNoise } from "./signals";

describe("4. Timbre", () => {
  it("reports centroid close to 1000 Hz for a 1 kHz sine", () => {
    const centroid = last(analyze(sine(1000, 0.5))).timbre.centroid;
    expect(centroid).toBeGreaterThan(950);
    expect(centroid).toBeLessThan(1050);
  });

  it("reports a higher centroid for white noise than for a 200 Hz sine", () => {
    expect(last(analyze(whiteNoise(0.5))).timbre.centroid).toBeGreaterThan(
      last(analyze(sine(200, 0.5))).timbre.centroid * 10,
    );
  });

  it("returns 13 finite mfcc coefficients", () => {
    const mfcc = last(analyze(sine(440, 0.5))).timbre.mfcc;
    expect(mfcc).toHaveLength(13);
    expect(mfcc.every(Number.isFinite)).toBe(true);
  });

  it("reports a flux spike when the signal switches from sine to noise", () => {
    const frames = analyze(concat(sine(440, 1, 0.5), whiteNoise(0.5, 0.5)));
    const steady = middle(between(frames, 0.3, 0.9).map((frame) => frame.timbre.flux));
    const spike = Math.max(...between(frames, 0.95, 1.1).map((frame) => frame.timbre.flux));
    expect(steady).toBeLessThan(0.05);
    expect(spike).toBeGreaterThan(0.3);
  });
});
