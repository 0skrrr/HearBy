import { describe, expect, it } from "vitest";
import { analyze, between, last } from "./analyze";
import { concat, silence, sine, whiteNoise } from "./signals";

describe("8. Form", () => {
  it("reports isActive false during silence and true during a tone", () => {
    expect(last(analyze(silence(0.5))).form.isActive).toBe(false);
    expect(last(analyze(sine(440, 0.5, 0.5))).form.isActive).toBe(true);
  });

  it("grows pauseMs while silence continues", () => {
    const frames = analyze(concat(sine(440, 1, 0.5), silence(1.5)));
    const early = between(frames, 1.5, 1.6)[0]!.form.pauseMs;
    const late = last(frames).form.pauseMs;
    expect(early).toBeGreaterThan(300);
    expect(late).toBeGreaterThan(early + 800);
    expect(between(frames, 0.2, 0.9).every((frame) => frame.form.pauseMs === 0)).toBe(true);
  });

  it("fires segmentBoundary when the signal switches from sine to noise", () => {
    const frames = analyze(concat(sine(440, 2, 0.5), whiteNoise(1.5, 0.5)));
    const boundaries = frames.filter((frame) => frame.form.segmentBoundary).map((frame) => frame.time);
    expect(boundaries.filter((time) => time < 2)).toEqual([]);
    expect(boundaries.some((time) => time >= 2 && time < 3)).toBe(true);
  });

  it("fires segmentBoundary when sound starts again after a long pause", () => {
    const frames = analyze(concat(sine(440, 1, 0.5), silence(1), sine(440, 1, 0.5)));
    const boundaries = frames.filter((frame) => frame.form.segmentBoundary).map((frame) => frame.time);
    expect(boundaries.some((time) => time >= 1.9 && time < 2.1)).toBe(true);
  });
});
