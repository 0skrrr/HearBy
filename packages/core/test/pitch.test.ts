import { describe, expect, it } from "vitest";
import { analyze, between, middle } from "./analyze";
import { sine, sweep, whiteNoise } from "./signals";

function voicedF0(signal: Float32Array): number[] {
  return between(analyze(signal), 0.1, 10)
    .map((frame) => frame.pitch.f0)
    .filter((value): value is number => value !== null);
}

describe("1. Pitch & Melody", () => {
  it("detects a 220 Hz sine as f0 close to 220", () => {
    const values = voicedF0(sine(220, 1, 0.5));
    expect(values.length).toBeGreaterThan(50);
    expect(middle(values)).toBeCloseTo(220, 0);
  });

  it("detects a 55 Hz sine and a 3000 Hz sine inside the full range", () => {
    expect(middle(voicedF0(sine(55, 1, 0.5)))).toBeGreaterThan(54);
    expect(middle(voicedF0(sine(55, 1, 0.5)))).toBeLessThan(56);
    expect(middle(voicedF0(sine(3000, 1, 0.5)))).toBeGreaterThan(2940);
    expect(middle(voicedF0(sine(3000, 1, 0.5)))).toBeLessThan(3060);
  });

  it("returns null f0 for white noise", () => {
    const frames = analyze(whiteNoise(1, 0.5));
    const voiced = frames.filter((frame) => frame.pitch.f0 !== null).length;
    expect(voiced / frames.length).toBeLessThan(0.05);
  });

  it("reports a positive slope of about 6 semitones per second for an octave sweep over 2 s", () => {
    const slopes = between(analyze(sweep(200, 400, 2)), 0.3, 1.9).map((frame) => frame.pitch.slope);
    expect(middle(slopes)).toBeGreaterThan(4.5);
    expect(middle(slopes)).toBeLessThan(7.5);
  });

  it("fills the contour with the last second of f0 values", () => {
    const frames = analyze(sine(220, 2, 0.5));
    const contour = frames.at(-1)!.pitch.contour;
    expect(contour.length).toBeGreaterThan(80);
    expect(middle(contour)).toBeCloseTo(220, 0);
  });
});
