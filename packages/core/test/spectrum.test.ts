import { describe, expect, it } from "vitest";
import { computeSpectrum } from "../src/engine/spectrum";
import { SAMPLE_RATE, sine } from "./signals";

describe("computeSpectrum", () => {
  it("returns frameSize / 2 bins with the peak at the sine frequency", () => {
    const frameSize = 2048;
    const spectrum = computeSpectrum(sine(1000, frameSize / SAMPLE_RATE));
    expect(spectrum.length).toBe(frameSize / 2);
    let peak = 0;
    for (let i = 1; i < spectrum.length; i += 1) {
      if (spectrum[i]! > spectrum[peak]!) {
        peak = i;
      }
    }
    expect((peak * SAMPLE_RATE) / frameSize).toBeCloseTo(1000, -2);
  });
});
