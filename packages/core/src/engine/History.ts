import type { HistoryView, SoundFeatures } from "../types";

export class History implements HistoryView {
  private readonly maxSeconds: number;
  private items: SoundFeatures[] = [];

  constructor(maxSeconds: number) {
    this.maxSeconds = maxSeconds;
  }

  add(features: SoundFeatures): void {
    this.items.push(features);
    const cutoff = features.time - this.maxSeconds;
    while (this.items.length > 0 && this.items[0]!.time < cutoff) {
      this.items.shift();
    }
  }

  recent(seconds: number): readonly SoundFeatures[] {
    const last = this.items.at(-1);
    if (!last) {
      return [];
    }
    const cutoff = last.time - seconds;
    return this.items.filter((item) => item.time >= cutoff);
  }

  clear(): void {
    this.items = [];
  }
}
