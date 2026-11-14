import Meyda from "meyda";

export function configureMeyda(bufferSize: number, sampleRate: number): void {
  if (Meyda.bufferSize !== bufferSize) {
    Meyda.bufferSize = bufferSize;
  }
  if (Meyda.sampleRate !== sampleRate) {
    Meyda.sampleRate = sampleRate;
  }
}

export function computeSpectrum(samples: Float32Array, sampleRate = 48000): Float32Array {
  configureMeyda(samples.length, sampleRate);
  const result = Meyda.extract("amplitudeSpectrum", samples);
  if (result instanceof Float32Array) {
    return result;
  }
  return new Float32Array(samples.length / 2);
}

export function binFrequency(bin: number, sampleRate: number, spectrumLength: number): number {
  return (bin * sampleRate) / (spectrumLength * 2);
}
