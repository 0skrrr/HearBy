export interface Hysteresis {
  update(value: number): boolean;
  reset(): void;
}

export function createHysteresis(onThreshold: number, offThreshold: number): Hysteresis {
  let active = false;
  return {
    update(value) {
      if (active && value < offThreshold) {
        active = false;
      } else if (!active && value >= onThreshold) {
        active = true;
      }
      return active;
    },
    reset() {
      active = false;
    },
  };
}
