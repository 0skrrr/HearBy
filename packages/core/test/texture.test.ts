import { describe, expect, it } from "vitest";
import { analyze, last } from "./analyze";
import { chord, silence, sine, whiteNoise } from "./signals";

describe("7. Texture", () => {
  it("reports flatness close to 1 for white noise and close to 0 for a sine", () => {
    expect(last(analyze(whiteNoise(0.5, 0.5))).texture.flatness).toBeGreaterThan(0.7);
    expect(last(analyze(sine(440, 0.5))).texture.flatness).toBeLessThan(0.05);
  });

  it("reports peakCount of 3 for a three note chord", () => {
    expect(last(analyze(chord([261.63, 329.63, 392], 0.5))).texture.peakCount).toBe(3);
  });

  it("reports zero flatness and no peaks for silence", () => {
    const frame = last(analyze(silence(0.5)));
    expect(frame.texture.flatness).toBe(0);
    expect(frame.texture.peakCount).toBe(0);
  });
});
