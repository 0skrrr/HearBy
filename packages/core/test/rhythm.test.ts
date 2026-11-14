import { describe, expect, it } from "vitest";
import { analyze, last } from "./analyze";
import { clickTrack, sine, syntheticSpeech, whiteNoise } from "./signals";

describe("2. Rhythm & Tempo", () => {
  it("fires exactly one onset per click in a click track", () => {
    const frames = analyze(clickTrack(0.25, 3));
    expect(frames.filter((frame) => frame.rhythm.onset).length).toBe(12);
  });

  it("estimates 120 bpm from clicks every 500 ms", () => {
    const bpm = last(analyze(clickTrack(0.5, 6))).rhythm.bpm;
    expect(bpm).not.toBeNull();
    expect(bpm!).toBeGreaterThan(117);
    expect(bpm!).toBeLessThan(123);
  });

  it("reports syllableRate close to 4 for clicks every 250 ms", () => {
    const rate = last(analyze(clickTrack(0.25, 3))).rhythm.syllableRate;
    expect(rate).toBeGreaterThan(3.4);
    expect(rate).toBeLessThan(4.6);
  });

  it("reports no bpm for irregular speech-like syllables", () => {
    expect(last(analyze(syntheticSpeech(6))).rhythm.bpm).toBeNull();
  });

  it("reports higher zcr for white noise than for a 220 Hz sine", () => {
    const noise = last(analyze(whiteNoise(0.2, 0.5))).rhythm.zcr;
    const tone = last(analyze(sine(220, 0.2, 0.5))).rhythm.zcr;
    expect(noise).toBeGreaterThan(0.3);
    expect(tone).toBeLessThan(0.02);
  });
});
