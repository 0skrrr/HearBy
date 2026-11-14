export interface DelayEstimate {
  delaySamples: number;
  confidence: number;
}

export function estimateDelay(_reference: Float32Array, _other: Float32Array, _maxDelaySamples: number): DelayEstimate {
  return { delaySamples: 0, confidence: 0 };
}
