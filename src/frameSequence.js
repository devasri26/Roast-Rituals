export class FrameSequencePlayer {
  constructor({ frameCount, fps, onFrame, onSkip = () => {}, requestFrame, cancelFrame }) {
    this.frameCount = frameCount;
    this.frameDuration = 1000 / Math.max(1, fps);
    this.onFrame = onFrame;
    this.onSkip = onSkip;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.frameIndex = 0;
    this.elapsed = 0;
    this.previousTime = null;
    this.running = false;
    this.disposed = false;
    this.raf = 0;
    this.tick = this.tick.bind(this);
  }

  start() {
    if (this.disposed || this.running || !this.frameCount) return;
    this.running = true;
    this.previousTime = null;
    this.elapsed = 0;
    this.onFrame(this.frameIndex);
    this.raf = this.requestFrame(this.tick);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.previousTime = null;
    this.elapsed = 0;
    this.cancelFrame(this.raf);
    this.raf = 0;
  }

  dispose() {
    this.stop();
    this.disposed = true;
  }

  tick(time) {
    if (!this.running || this.disposed) return;

    if (this.previousTime !== null) {
      const delta = Math.max(0, time - this.previousTime);
      this.elapsed += Math.min(delta, this.frameDuration);
    }
    this.previousTime = time;

    if (this.elapsed >= this.frameDuration) {
      const nextIndex = (this.frameIndex + 1) % this.frameCount;
      const result = this.onFrame(nextIndex);

      if (result === true || result === 'skip') {
        this.frameIndex = nextIndex;
        this.elapsed = 0;
        if (result === 'skip') this.onSkip(nextIndex);
      } else {
        // Keep the current image visible until the next exact sequence frame is decoded.
        this.elapsed = this.frameDuration;
      }
    }

    this.raf = this.requestFrame(this.tick);
  }
}
