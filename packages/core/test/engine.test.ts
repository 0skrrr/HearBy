import { describe, expect, it } from "vitest";
import { createEngine, type SoundFeatures } from "../src";
import { delay, SAMPLE_RATE, sine } from "./signals";

function collect(signal: Float32Array): SoundFeatures[] {
  const engine = createEngine({ sampleRate: SAMPLE_RATE });
  const frames: SoundFeatures[] = [];
  engine.subscribe((features) => frames.push(features));
  for (let start = 0; start < signal.length; start += 1024) {
    engine.push(signal.subarray(start, start + 1024));
  }
  return frames;
}

describe("FeatureEngine", () => {
  it("emits one frame per hop once the first frame is full", () => {
    const frames = collect(sine(220, 1));
    const expected = Math.floor((SAMPLE_RATE - 2048) / 512) + 1;
    expect(frames.length).toBe(expected);
  });

  it("emits all eight elements and a source on every frame", () => {
    const [first] = collect(sine(220, 0.1));
    expect(first).toBeDefined();
    expect(Object.keys(first!).sort()).toEqual(
      ["articulation", "dynamics", "form", "harmony", "pitch", "rhythm", "source", "spatial", "texture", "time", "timbre"].sort(),
    );
  });

  it("advances time by hopSize / sampleRate", () => {
    const frames = collect(sine(220, 0.2));
    expect(frames[1]!.time - frames[0]!.time).toBeCloseTo(512 / SAMPLE_RATE, 6);
  });

  it("stops notifying after unsubscribe", () => {
    const engine = createEngine({ sampleRate: SAMPLE_RATE });
    let count = 0;
    const unsubscribe = engine.subscribe(() => {
      count += 1;
    });
    unsubscribe();
    engine.push(sine(220, 0.2));
    expect(count).toBe(0);
  });

  it("frames every channel and reports the channel count", () => {
    const engine = createEngine({ sampleRate: SAMPLE_RATE });
    const frames: SoundFeatures[] = [];
    engine.subscribe((features) => frames.push(features));
    const left = sine(440, 0.2);
    const right = delay(left, 10);
    const quiet = sine(440, 0.2, 0.1);
    engine.push([left, right, quiet]);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames[0]!.spatial.channelCount).toBe(3);
    expect(frames[0]!.spatial.levels[2]!).toBeLessThan(frames[0]!.spatial.levels[0]!);
  });
});
