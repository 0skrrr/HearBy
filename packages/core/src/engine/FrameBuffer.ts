export class FrameBuffer {
  private readonly frameSize: number;
  private readonly hopSize: number;
  private readonly buffer: Float32Array;
  private filled = 0;

  constructor(frameSize: number, hopSize: number) {
    this.frameSize = frameSize;
    this.hopSize = hopSize;
    this.buffer = new Float32Array(frameSize);
  }

  push(chunk: Float32Array): Float32Array[] {
    const frames: Float32Array[] = [];
    for (const sample of chunk) {
      this.buffer[this.filled] = sample;
      this.filled += 1;
      if (this.filled === this.frameSize) {
        frames.push(this.buffer.slice());
        this.buffer.copyWithin(0, this.hopSize);
        this.filled = this.frameSize - this.hopSize;
      }
    }
    return frames;
  }

  reset(): void {
    this.buffer.fill(0);
    this.filled = 0;
  }
}
