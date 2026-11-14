export interface Ema {
  push(value: number): number;
  reset(): void;
}

export function createEma(alpha: number): Ema {
  let state: number | null = null;
  return {
    push(value) {
      state = state === null ? value : state + alpha * (value - state);
      return state;
    },
    reset() {
      state = null;
    },
  };
}
