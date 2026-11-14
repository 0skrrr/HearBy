export interface MedianFilter {
  push(value: number): number;
  reset(): void;
}

export function createMedianFilter(size: number): MedianFilter {
  let window: number[] = [];
  return {
    push(value) {
      window.push(value);
      if (window.length > size) {
        window.shift();
      }
      const sorted = [...window].sort((a, b) => a - b);
      const middle = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
    },
    reset() {
      window = [];
    },
  };
}
