// Background music: a 20-minute Christmas track (assets/music.mp3), looped.
// It plays through the app's master gain, so recordings pick it up too, and
// the dock's music button / the M key fade it in and out.

const TRACK = 'assets/music.mp3';
const LEVEL = 0.4; // the track is mastered loud; keep it under the sound effects

export class Music {
  constructor(ctx, dest) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(dest);
    const el = (this.el = new Audio());
    el.src = TRACK;
    el.loop = true;
    el.preload = 'auto';
    // same-origin file, so routing it through Web Audio is safe
    ctx.createMediaElementSource(el).connect(this.out);
    this.on = false;
    this.pauseTimer = null;
  }

  start() {
    if (this.on) return;
    this.on = true;
    clearTimeout(this.pauseTimer);
    this.ctx.resume?.();
    this.el.play().catch(() => { /* autoplay refused: the next toggle retries */ });
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(LEVEL, t + 1.5);
  }

  stop() {
    if (!this.on) return;
    this.on = false;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + 0.8);
    // pause once faded out, keeping the position for the next start
    this.pauseTimer = setTimeout(() => { if (!this.on) this.el.pause(); }, 900);
  }

  toggle() { this.on ? this.stop() : this.start(); return this.on; }
}
