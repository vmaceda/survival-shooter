export class GameLoop {
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  private paused = false;

  public readonly fixedDt = 1 / 60;
  private readonly maxFrameDt = 0.05;

  private fpsSampleFrames = 0;
  private fpsSampleTime = 0;
  public currentFps = 60;
  public lastFrameMs = 16.6;

  constructor(
    private readonly onFixedUpdate: (dt: number) => void,
    private readonly onRender: (alpha: number, rawDt: number) => void,
    private readonly onAutoPause?: () => void,
  ) {
    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('blur', this.handleBlur);
  }

  private readonly handleVisibility = (): void => {
    if (document.hidden && this.running && !this.paused) {
      this.onAutoPause?.();
    }
  };

  private readonly handleBlur = (): void => {
    if (this.running && !this.paused) {
      this.onAutoPause?.();
    }
  };

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.accumulator = 0;
  }

  private readonly tick = (now: number): void => {
    if (!this.running) return;
    const rawDt = Math.min(this.maxFrameDt, Math.max(0, (now - this.lastTime) / 1000));
    this.lastFrameMs = now - this.lastTime;
    this.lastTime = now;

    this.fpsSampleFrames++;
    this.fpsSampleTime += Math.max(0.0001, this.lastFrameMs / 1000);
    if (this.fpsSampleTime >= 0.5) {
      this.currentFps = Math.round(this.fpsSampleFrames / this.fpsSampleTime);
      this.fpsSampleFrames = 0;
      this.fpsSampleTime = 0;
    }

    if (!this.paused) {
      this.accumulator += rawDt;
      while (this.accumulator >= this.fixedDt) {
        this.onFixedUpdate(this.fixedDt);
        this.accumulator -= this.fixedDt;
      }
    }

    this.onRender(this.accumulator / this.fixedDt, rawDt);
    this.rafId = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('blur', this.handleBlur);
  }
}
