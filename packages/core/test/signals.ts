export const SAMPLE_RATE = 48000;

export function sine(frequency: number, seconds: number, amplitude = 1, sampleRate = SAMPLE_RATE): Float32Array {
  const output = new Float32Array(Math.round(seconds * sampleRate));
  for (let i = 0; i < output.length; i += 1) {
    output[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
  }
  return output;
}

export function chord(frequencies: readonly number[], seconds: number, sampleRate = SAMPLE_RATE): Float32Array {
  const output = new Float32Array(Math.round(seconds * sampleRate));
  const amplitude = 1 / Math.max(1, frequencies.length);
  for (const frequency of frequencies) {
    const tone = sine(frequency, seconds, amplitude, sampleRate);
    for (let i = 0; i < output.length; i += 1) {
      output[i] = output[i]! + tone[i]!;
    }
  }
  return output;
}

export function whiteNoise(seconds: number, amplitude = 1, sampleRate = SAMPLE_RATE, seed = 1): Float32Array {
  const output = new Float32Array(Math.round(seconds * sampleRate));
  let state = seed;
  for (let i = 0; i < output.length; i += 1) {
    state = (state * 1664525 + 1013904223) % 4294967296;
    output[i] = amplitude * ((state / 4294967296) * 2 - 1);
  }
  return output;
}

export function silence(seconds: number, sampleRate = SAMPLE_RATE): Float32Array {
  return new Float32Array(Math.round(seconds * sampleRate));
}

export function clickTrack(intervalSeconds: number, seconds: number, sampleRate = SAMPLE_RATE): Float32Array {
  const output = new Float32Array(Math.round(seconds * sampleRate));
  const interval = Math.round(intervalSeconds * sampleRate);
  const clickLength = Math.round(0.005 * sampleRate);
  for (let start = 0; start < output.length; start += interval) {
    for (let i = 0; i < clickLength && start + i < output.length; i += 1) {
      output[start + i] = 1 - i / clickLength;
    }
  }
  return output;
}

export function concat(...parts: Float32Array[]): Float32Array {
  const output = new Float32Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

export function delay(signal: Float32Array, samples: number): Float32Array {
  const output = new Float32Array(signal.length);
  output.set(signal.subarray(0, Math.max(0, signal.length - samples)), samples);
  return output;
}

export function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

export function sweep(fromHz: number, toHz: number, seconds: number, sampleRate = SAMPLE_RATE): Float32Array {
  const output = new Float32Array(Math.round(seconds * sampleRate));
  let phase = 0;
  for (let i = 0; i < output.length; i += 1) {
    const frequency = fromHz * (toHz / fromHz) ** (i / output.length);
    phase += (2 * Math.PI * frequency) / sampleRate;
    output[i] = Math.sin(phase);
  }
  return output;
}

export function fadeIn(signal: Float32Array, seconds: number, sampleRate = SAMPLE_RATE): Float32Array {
  const output = signal.slice();
  const length = Math.round(seconds * sampleRate);
  for (let i = 0; i < Math.min(length, output.length); i += 1) {
    output[i] = output[i]! * (i / length);
  }
  return output;
}

export function syntheticSpeech(seconds: number, seed = 7, sampleRate = SAMPLE_RATE): Float32Array {
  const random = seededRandom(seed);
  const length = Math.round(seconds * sampleRate);
  const envelope = new Float32Array(length);
  const ramp = Math.round(0.02 * sampleRate);
  let position = 0;
  while (position < length) {
    const syllable = Math.round((0.1 + random() * 0.3) * sampleRate);
    const gap = Math.round((0.05 + random() * 0.1) * sampleRate);
    for (let i = 0; i < syllable && position + i < length; i += 1) {
      const edge = Math.min(1, i / ramp, (syllable - i) / ramp);
      envelope[position + i] = 0.05 + 0.95 * edge;
    }
    for (let i = 0; i < gap && position + syllable + i < length; i += 1) {
      envelope[position + syllable + i] = 0.05;
    }
    position += syllable + gap;
  }
  const output = new Float32Array(length);
  let phase = 0;
  for (let i = 0; i < length; i += 1) {
    const time = i / sampleRate;
    const f0 = 140 + 30 * Math.sin(2 * Math.PI * 0.7 * time);
    phase += (2 * Math.PI * f0) / sampleRate;
    let value = 0;
    for (let harmonic = 1; harmonic <= 10; harmonic += 1) {
      value += Math.sin(harmonic * phase) / harmonic;
    }
    output[i] = 0.3 * value * envelope[i]!;
  }
  return output;
}
