import { createEngine, type EngineConfig, type SoundFeatures } from "../src";
import { SAMPLE_RATE } from "./signals";

export function analyze(signal: Float32Array | Float32Array[], overrides: Partial<EngineConfig> = {}): SoundFeatures[] {
  const engine = createEngine({ sampleRate: SAMPLE_RATE, ...overrides });
  const frames: SoundFeatures[] = [];
  engine.subscribe((features) => frames.push(features));
  const channels = signal instanceof Float32Array ? [signal] : signal;
  const length = channels[0]?.length ?? 0;
  for (let start = 0; start < length; start += 1024) {
    engine.push(channels.map((channel) => channel.subarray(start, start + 1024)));
  }
  return frames;
}

export function between(frames: readonly SoundFeatures[], from: number, to: number): SoundFeatures[] {
  return frames.filter((frame) => frame.time >= from && frame.time < to);
}

export function middle(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}

export function last(frames: readonly SoundFeatures[]): SoundFeatures {
  const frame = frames.at(-1);
  if (!frame) {
    throw new Error("no frames");
  }
  return frame;
}
