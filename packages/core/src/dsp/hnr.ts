const MIN_CLARITY = 0.001;
const MAX_CLARITY = 0.999;

export function harmonicToNoiseRatio(clarity: number): number {
  const bounded = Math.min(MAX_CLARITY, Math.max(MIN_CLARITY, clarity));
  return 10 * Math.log10(bounded / (1 - bounded));
}
