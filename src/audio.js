// Sound effects are synthesized with Web Audio; the background music is
// assets/music.mp3 (see music.js).
// Everything goes to the speakers and to recDest, which recordings use.
import { Music } from './music.js';

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);

export class Sound {
  constructor() {
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    this.master.connect(comp);
    comp.connect(ctx.destination);
    this.recDest = ctx.createMediaStreamDestination();
    comp.connect(this.recDest);
    const b = (this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate));
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // crackly noise: paper is mostly little clicks, not a smooth hiss
    const cb = (this.crackBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate));
    const cd = cb.getChannelData(0);
    let env = 0;
    for (let i = 0; i < cd.length; i++) {
      if (Math.random() < 0.0025) env = rnd(0.5, 1);
      env *= 0.985;
      cd[i] = (Math.random() * 2 - 1) * (0.12 + env);
    }
    this.layers = {};
    this.music = new Music(ctx, this.master, this.noiseBuf);
  }

  get t() { return this.ctx.currentTime + 0.005; }
  resume() { return this.ctx.resume(); }

  env(t, peak, attack, decay, dest = this.master) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }
  burst(t, { type = 'bandpass', freq = 2000, freq1 = null, q = 1, gain = 0.2, attack = 0.002, decay = 0.05, buf = this.noiseBuf }) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (freq1) f.frequency.exponentialRampToValueAtTime(freq1, t + attack + decay);
    f.Q.value = q;
    src.connect(f).connect(this.env(t, gain, attack, decay));
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + decay + 0.05);
  }
  tone(t, f0, f1, dur, gain, type = 'sine') {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.8);
    o.connect(this.env(t, gain, 0.004, dur));
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  // a looping noise that follows a level (tearing, the tissue fluttering)
  layer(name, { type, freq, q = 0.8, buf = this.crackBuf, max }) {
    if (this.layers[name]) return this.layers[name];
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(this.master);
    src.start();
    return (this.layers[name] = { g, f, max });
  }
  set(name, level, opts, smooth = 0.05) {
    const L = this.layer(name, opts);
    L.g.gain.setTargetAtTime(Math.max(0, Math.min(1, level)) * L.max, this.ctx.currentTime, smooth);
  }

  // tearing with a fingertip: a crackly rasp that follows how fast you go
  tearing(level) { this.set('tear', level, { type: 'bandpass', freq: 3200, q: 0.7, max: 0.55 }, 0.03); }
  // a flat-hand rip: one loud "rrrip"
  rip(big = 1) {
    const t = this.t;
    const dur = 0.16 + big * 0.22;
    this.burst(t, { buf: this.crackBuf, freq: 1600, freq1: 4200, q: 0.8, gain: 0.5 * big + 0.15, attack: 0.01, decay: dur });
    this.burst(t, { buf: this.crackBuf, type: 'highpass', freq: 5000, q: 0.5, gain: 0.12, attack: 0.005, decay: dur * 0.8 });
  }
  crinkle(n = 6, gain = 0.16) {
    const t = this.t;
    for (let i = 0; i < n; i++) this.burst(t + rnd(0, 0.18), { freq: rnd(2500, 6500), q: rnd(1, 3), gain: gain * rnd(0.5, 1), decay: rnd(0.01, 0.035) });
  }
  // the whole present rattling: a few wooden knocks and a soft box thud
  rattle(level = 0.6) {
    const t = this.t;
    this.burst(t, { type: 'lowpass', freq: 260, q: 0.6, gain: 0.25 * level + 0.08, decay: 0.09 });
    for (let i = 0; i < 3; i++) this.burst(t + rnd(0.01, 0.09), { freq: rnd(700, 1400), q: 6, gain: 0.18 * level + 0.05, decay: 0.04 });
    this.crinkle(3, 0.06);
  }
  // satin sliding: pulling the bow undone
  swish(len = 0.45) {
    const t = this.t;
    this.burst(t, { freq: 2400, freq1: 900, q: 0.9, gain: 0.12, attack: 0.08, decay: len });
  }
  untie() {
    this.swish(0.55);
    const t = this.t + 0.05;
    this.tone(t, 520, 780, 0.18, 0.05, 'triangle');
  }
  pop() {
    const t = this.t;
    this.tone(t, 380, 880, 0.12, 0.12, 'sine');
    this.burst(t, { type: 'highpass', freq: 3000, gain: 0.08, decay: 0.03 });
  }
  // ta-da: a little bell arpeggio and a confetti pop
  tada() {
    const t = this.t;
    this.burst(t, { type: 'highpass', freq: 1800, q: 0.5, gain: 0.4, attack: 0.002, decay: 0.12 });
    this.burst(t + 0.02, { buf: this.crackBuf, freq: 5000, q: 0.6, gain: 0.18, decay: 0.6 });
    [1046.5, 1318.5, 1568, 2093].forEach((f, i) => {
      const s = t + 0.06 + i * 0.09;
      this.tone(s, f, f, 1.1, 0.07, 'sine');
      this.tone(s, f * 2.01, f * 2.01, 0.5, 0.02, 'sine');
    });
  }
  // a bubble popping: a sharp little snap with a hollow body, a bit different each time
  bubblePop(gain = 0.3) {
    const t = this.t, f = rnd(500, 900);
    this.burst(t, { type: 'highpass', freq: rnd(1800, 3200), q: 0.7, gain, attack: 0.001, decay: 0.012 });
    this.burst(t, { freq: f, q: 3, gain: gain * 0.7, attack: 0.001, decay: 0.035 });
    this.tone(t, f * 1.6, f * 0.5, 0.05, gain * 0.12, 'sine');
  }
  // bubble wrap scrunched in your fist: a crackle of pops
  bubbleCrackle(n = 12) {
    for (let i = 0; i < n; i++) setTimeout(() => this.bubblePop(rnd(0.12, 0.3)), rnd(0, 260));
    this.crinkle(6, 0.12);
  }
  // the flat sheet sliding away
  plastic() {
    const t = this.t;
    this.burst(t, { buf: this.crackBuf, freq: 1800, freq1: 900, q: 0.5, gain: 0.18, attack: 0.05, decay: 0.6 });
  }
  // peeling a sticker off: a short sticky zip
  peel() {
    const t = this.t;
    this.burst(t, { buf: this.crackBuf, freq: 1400, freq1: 4200, q: 1.4, gain: 0.22, attack: 0.01, decay: 0.16 });
  }
  // a sticker landing on your cheek
  boop() {
    const t = this.t;
    this.tone(t, 520, 880, 0.12, 0.08, 'sine');
    this.tone(t + 0.07, 1046, 1046, 0.22, 0.04, 'triangle');
  }
  // tissue paper lifting: a soft crackly rustle (not a smooth hiss, which sounds like a fan)
  flutter(level) { this.set('flutter', level, { type: 'bandpass', freq: 2600, q: 0.9, buf: this.crackBuf, max: 0.11 }, 0.08); }
  // fresh paper sliding in from the sides, then a strip of tape
  wrap() {
    const t = this.t;
    this.burst(t, { buf: this.noiseBuf, type: 'lowpass', freq: 500, freq1: 2400, q: 0.6, gain: 0.16, attack: 0.15, decay: 0.5 });
    this.crinkle(10, 0.1);
    this.burst(t + 0.62, { buf: this.crackBuf, freq: 2200, freq1: 3600, q: 1.2, gain: 0.16, attack: 0.01, decay: 0.22 });
    this.tone(t + 1.05, 880, 880, 0.3, 0.04, 'sine');
  }
  shutter(soft = 1) {
    const t = this.t;
    this.burst(t, { freq: 2500, q: 1.5, gain: 0.25 * soft, decay: 0.03 });
    this.burst(t + 0.07, { freq: 1600, q: 1.5, gain: 0.2 * soft, decay: 0.05 });
  }
  // the photo booth's strip feeding out: a little motor whirring in steps
  whirr() {
    const t = this.t, ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 520;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 9; i++) {
      const at = t + (i * 1.6) / 9;
      g.gain.exponentialRampToValueAtTime(0.07, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.012, at + 0.15);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 1.8);
    for (let i = 0; i < 9; i++) this.burst(t + (i * 1.6) / 9, { freq: 3000, q: 2, gain: 0.05, decay: 0.015 });
  }
  recCue(start = true) {
    const t = this.t;
    this.tone(t, start ? 660 : 990, start ? 990 : 660, 0.22, 0.06, 'sine');
  }
  tick(high = false) { this.tone(this.t, high ? 1320 : 880, high ? 1320 : 880, 0.12, 0.06, 'sine'); }
}

// breath into the mic: a low, noisy roar (copied from the snow window)
export class BlowDetector {
  constructor(ctx, stream) {
    this.src = ctx.createMediaStreamSource(stream);
    this.an = ctx.createAnalyser();
    this.an.fftSize = 1024;
    this.an.smoothingTimeConstant = 0.2;
    this.src.connect(this.an); // analysis only: never to the speakers
    this.time = new Float32Array(this.an.fftSize);
    this.freq = new Float32Array(this.an.frequencyBinCount);
    this.hz = ctx.sampleRate / this.an.fftSize;
    this.on = 0;
    this.level = 0;
    this.floor = 0.01; // the room's steady background (a fan, the fridge): learned, then ignored
    this.age = 0;
    this.hist = []; // recent loudness, for the floor
  }
  read(dt) {
    this.an.getFloatTimeDomainData(this.time);
    let sum = 0;
    for (const v of this.time) sum += v * v;
    const rms = Math.sqrt(sum / this.time.length);
    this.an.getFloatFrequencyData(this.freq);
    const cut = Math.round(400 / this.hz), top = Math.round(4000 / this.hz);
    let low = 0, high = 0, logSum = 0, n = 0;
    for (let i = 1; i < top; i++) {
      const p = Math.pow(10, this.freq[i] / 10) + 1e-12;
      if (i < cut) low += p; else high += p;
      logSum += Math.log(p);
      n++;
    }
    const lowShare = low / (low + high);
    const flat = Math.exp(logSum / n) / ((low + high) / n);
    // the floor is the quietest the room has been in the last 4 s: a fan or a hum is always
    // there, so it sets the floor; a breath comes and goes, so it never does. A blow has to
    // stand well clear of it.
    this.age += dt;
    this.hist.push([this.age, rms]);
    while (this.hist.length && this.hist[0][0] < this.age - 4) this.hist.shift();
    this.floor = this.hist.reduce((m, h) => Math.min(m, h[1]), Infinity);
    const clear = this.age > 0.6 && rms > Math.max(0.035, this.floor * 2.6);
    const blowing = clear && (lowShare > 0.55 || flat > 0.25);
    // stop quickly when the breath stops
    this.on = blowing ? this.on + dt : Math.max(0, Math.min(this.on, 0.25) - dt * 2);
    const target = this.on > 0.1 ? Math.min(1, 0.4 + rms * 6) : 0;
    this.level += (target - this.level) * Math.min(1, dt * 8);
    return this.level;
  }
}
