import { describe, expect, it } from "vitest";
import { analyze, between, last, middle } from "./analyze";
import { fadeIn, silence, sine } from "./signals";

describe("3. Dynamics", () => {
  it("reports rms close to 0.707 and db close to -3 for a full-scale sine", () => {
    const frame = last(analyze(sine(440, 0.5)));
    expect(frame.dynamics.rms).toBeCloseTo(Math.SQRT1_2, 2);
    expect(frame.dynamics.db).toBeCloseTo(-3, 0);
  });

  it("reports db below -90 for silence", () => {
    expect(last(analyze(silence(0.5))).dynamics.db).toBeLessThan(-90);
  });

  it("reports a positive loudnessTrend during a fade in", () => {
    const trends = between(analyze(fadeIn(sine(440, 2), 2)), 0.8, 1.9).map((frame) => frame.dynamics.loudnessTrend);
    expect(middle(trends)).toBeGreaterThan(0);
  });

  it("reports a loudnessTrend near zero for a steady sine", () => {
    expect(Math.abs(last(analyze(sine(440, 1))).dynamics.loudnessTrend)).toBeLessThan(0.5);
  });
});
