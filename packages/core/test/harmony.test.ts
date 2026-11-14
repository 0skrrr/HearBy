import { describe, expect, it } from "vitest";
import { analyze, between, last, middle } from "./analyze";
import { chord, sine, whiteNoise } from "./signals";

function topClasses(chroma: number[], count: number): number[] {
  return chroma
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
    .map((item) => item.index)
    .sort((a, b) => a - b);
}

describe("5. Harmony & Tonality", () => {
  it("reports high hnr for a pure sine and low hnr for white noise", () => {
    const tone = middle(between(analyze(sine(220, 1, 0.5)), 0.1, 1).map((frame) => frame.harmony.hnr));
    const noise = middle(between(analyze(whiteNoise(1, 0.5)), 0.1, 1).map((frame) => frame.harmony.hnr));
    expect(tone).toBeGreaterThan(15);
    expect(noise).toBeLessThan(5);
  });

  it("puts the chroma peak on A for a 440 Hz sine", () => {
    expect(topClasses(last(analyze(sine(440, 0.5))).harmony.chroma, 1)).toEqual([9]);
  });

  it("lights C, E and G in chroma for a C major chord", () => {
    const frame = last(analyze(chord([261.63, 329.63, 392], 0.5)));
    expect(topClasses(frame.harmony.chroma, 3)).toEqual([0, 4, 7]);
  });

  it("reports a higher peakRatio for a sine than for white noise", () => {
    expect(last(analyze(sine(440, 0.5))).harmony.peakRatio).toBeGreaterThan(
      last(analyze(whiteNoise(0.5))).harmony.peakRatio * 10,
    );
  });
});
