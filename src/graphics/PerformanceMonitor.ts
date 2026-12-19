/**
 * Lightweight rolling FPS & frame-time monitor with zero per-frame allocations.
 */
export class PerformanceMonitor {
  private readonly samples = new Float32Array(45);
  private index = 0;
  private filled = 0;
  private lastSampleTime = 0;
  private accumTime = 0;
  private accumFrames = 0;

  public currentFps = 60;
  public avgFrameMs = 16.6;

  public recordFrame(dtSeconds: number): void {
    const ms = Math.max(1, Math.min(250, dtSeconds * 1000));
    this.samples[this.index] = ms;
    this.index = (this.index + 1) % this.samples.length;
    if (this.filled < this.samples.length) this.filled++;

    this.accumTime += dtSeconds;
    this.accumFrames++;
    if (this.accumTime >= 0.45) {
      let sum = 0;
      for (let i = 0; i < this.filled; i++) sum += this.samples[i];
      this.avgFrameMs = sum / Math.max(1, this.filled);
      this.currentFps = Math.max(1, Math.round(1000 / this.avgFrameMs));
      this.accumTime = 0;
      this.accumFrames = 0;
      this.lastSampleTime = performance.now();
    }
  }

  public reset(): void {
    this.filled = 0;
    this.index = 0;
    this.accumTime = 0;
    this.accumFrames = 0;
  }

  public getLastUpdateTime(): number {
    return this.lastSampleTime;
  }
}
