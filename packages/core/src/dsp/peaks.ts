const NEIGHBOURS = 2;
const ABSOLUTE_FLOOR = 1e-3;

export function findPeaks(spectrum: Float32Array, relativeThreshold = 0.1): number[] {
  let maximum = 0;
  for (let i = 1; i < spectrum.length; i += 1) {
    maximum = Math.max(maximum, spectrum[i]!);
  }
  const floor = Math.max(ABSOLUTE_FLOOR, maximum * relativeThreshold);
  const peaks: number[] = [];
  for (let i = 1 + NEIGHBOURS; i < spectrum.length - NEIGHBOURS; i += 1) {
    const value = spectrum[i]!;
    if (value < floor) {
      continue;
    }
    let isPeak = true;
    for (let offset = 1; offset <= NEIGHBOURS && isPeak; offset += 1) {
      isPeak = value > spectrum[i - offset]! && value >= spectrum[i + offset]!;
    }
    if (isPeak) {
      peaks.push(i);
    }
  }
  return peaks;
}
