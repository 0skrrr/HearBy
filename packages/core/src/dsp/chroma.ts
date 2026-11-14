const MIN_HZ = 50;
const MAX_HZ = 5000;
const A4 = 440;
const A_INDEX = 9;

export function pitchClass(frequency: number): number {
  const semitones = Math.round(12 * Math.log2(frequency / A4));
  return (((semitones + A_INDEX) % 12) + 12) % 12;
}

export function computeChroma(spectrum: Float32Array, sampleRate: number, frameSize: number): number[] {
  const chroma = new Array<number>(12).fill(0);
  for (let bin = 1; bin < spectrum.length; bin += 1) {
    const frequency = (bin * sampleRate) / frameSize;
    if (frequency < MIN_HZ || frequency > MAX_HZ) {
      continue;
    }
    const index = pitchClass(frequency);
    chroma[index] = chroma[index]! + spectrum[bin]! ** 2;
  }
  const peak = Math.max(...chroma);
  return peak > 0 ? chroma.map((value) => value / peak) : chroma;
}
