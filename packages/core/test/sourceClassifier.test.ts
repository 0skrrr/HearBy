import { describe, expect, it } from "vitest";
import type { SourceKind } from "../src";
import { analyze, between } from "./analyze";
import { chord, silence, syntheticSpeech, whiteNoise } from "./signals";

function dominant(signal: Float32Array, from: number, to: number): SourceKind {
  const counts = new Map<SourceKind, number>();
  for (const frame of between(analyze(signal), from, to)) {
    counts.set(frame.source, (counts.get(frame.source) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

describe("sourceClassifier", () => {
  it("returns silence for silence", () => {
    expect(dominant(silence(1), 0, 1)).toBe("silence");
  });

  it("returns noise for white noise", () => {
    expect(dominant(whiteNoise(2, 0.3), 1, 2)).toBe("noise");
  });

  it("returns music for a sustained chord", () => {
    expect(dominant(chord([261.63, 329.63, 392], 3), 2, 3)).toBe("music");
  });

  it("returns speech for speech-like syllables", () => {
    expect(dominant(syntheticSpeech(4), 2, 4)).toBe("speech");
  });
});
