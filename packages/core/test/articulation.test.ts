import { describe, expect, it } from "vitest";
import { analyze, between, last, middle } from "./analyze";
import { clickTrack, concat, fadeIn, silence, sine } from "./signals";

describe("6. Articulation", () => {
  it("reports a short attackTimeMs for a click", () => {
    const attack = last(analyze(clickTrack(0.25, 2))).articulation.attackTimeMs;
    expect(attack).not.toBeNull();
    expect(attack!).toBeLessThan(60);
  });

  it("reports a long attackTimeMs for a slow fade in", () => {
    const attack = last(analyze(fadeIn(sine(440, 2.5), 1))).articulation.attackTimeMs;
    expect(attack).not.toBeNull();
    expect(attack!).toBeGreaterThan(600);
  });

  it("reports a negative envelopeSlope when a tone stops", () => {
    const frames = analyze(concat(sine(440, 1, 0.5), silence(0.5)));
    const slopes = between(frames, 1, 1.06).map((frame) => frame.articulation.envelopeSlope);
    expect(Math.min(...slopes)).toBeLessThan(-100);
    expect(Math.abs(middle(between(frames, 0.3, 0.9).map((frame) => frame.articulation.envelopeSlope)))).toBeLessThan(1);
  });
});
