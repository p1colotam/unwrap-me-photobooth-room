// Chill lo-fi Christmas music: two public-domain carols (Jingle Bells, Deck the
// Halls) arranged here with jazzy chords and played live with Web Audio. Mellow
// Rhodes chords, a soft bass, a celesta melody with a little echo, lazy brushed
// drums with sleigh bells, and a touch of vinyl crackle. Nothing recorded ships.

const BPM = 76;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midi(name) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  return 12 * (+m[3] + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

const QUALITY = {
  maj7: [0, 4, 7, 11], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9], 69: [0, 4, 9, 14],
  '7sus': [0, 5, 7, 10], m6: [0, 3, 7, 9], maj9: [0, 4, 11, 14],
};
function chord(sym) {
  const m = /^([A-G][#b]?)(.*)$/.exec(sym);
  return { root: midi(`${m[1]}2`) % 12, tones: QUALITY[m[2]] ?? QUALITY.maj7 };
}

// melody bars: "note:beats" ('r' = rest); chords: one or two per bar (halves)
const JINGLE = {
  bells: true,
  melody: [
    'E5:1 E5:1 E5:2', 'E5:1 E5:1 E5:2', 'E5:1 G5:1 C5:1.5 D5:0.5', 'E5:4',
    'F5:1 F5:1 F5:1.5 F5:0.5', 'F5:1 E5:1 E5:1 E5:0.5 E5:0.5', 'E5:1 D5:1 D5:1 E5:1', 'D5:2 G5:2',
    'E5:1 E5:1 E5:2', 'E5:1 E5:1 E5:2', 'E5:1 G5:1 C5:1.5 D5:0.5', 'E5:4',
    'F5:1 F5:1 F5:1.5 F5:0.5', 'F5:1 E5:1 E5:1 E5:0.5 E5:0.5', 'G5:1 G5:1 F5:1 D5:1', 'C5:4',
  ],
  chords: [
    'Cmaj7', 'Cmaj7', 'Cmaj7 Am7', 'C6 C7', 'Fmaj7', 'Fmaj7 Em7', 'D7', 'G7',
    'Cmaj7', 'Cmaj7', 'Cmaj7 Am7', 'C6 C7', 'Fmaj7', 'Fmaj7 Em7', 'G7sus G7', 'C69',
  ],
};
const DECK = {
  bells: false,
  melody: [
    'G5:1.5 F5:0.5 E5:1 D5:1', 'C5:1 D5:1 E5:1 C5:1', 'D5:0.5 E5:0.5 F5:0.5 D5:0.5 E5:1.5 D5:0.5', 'C5:1 B4:1 C5:2',
    'G5:1.5 F5:0.5 E5:1 D5:1', 'C5:1 D5:1 E5:1 C5:1', 'D5:0.5 E5:0.5 F5:0.5 D5:0.5 E5:1.5 D5:0.5', 'C5:1 B4:1 C5:2',
    'D5:1.5 E5:0.5 F5:1 D5:1', 'E5:1.5 F5:0.5 G5:1 D5:1', 'E5:0.5 F#5:0.5 G5:1 A5:0.5 B5:0.5 C6:1', 'B5:1 A5:1 G5:2',
    'G5:1.5 F5:0.5 E5:1 D5:1', 'C5:1 D5:1 E5:1 C5:1', 'A5:0.5 A5:0.5 A5:0.5 A5:0.5 G5:1.5 F5:0.5', 'E5:1 D5:1 C5:2',
  ],
  chords: [
    'Cmaj7', 'Am7', 'Dm7 G7', 'C6 G7', 'Cmaj7', 'Am7', 'Dm7 G7', 'C6 A7',
    'Dm7 G7', 'Cmaj7 G7', 'Am7 D7', 'Gmaj7 G7', 'Cmaj7', 'Am7', 'Fmaj7', 'G7 C69',
  ],
};
// a breather between the carols: just the chords, with the minor iv lo-fi loves
const DRIFT = {
  bells: false,
  melody: null,
  chords: ['Fmaj7', 'Em7 A7', 'Dm7', 'G7sus G7', 'Fmaj7', 'Fm6', 'Em7 A7', 'Dm7 G7'],
};
const SONG = [JINGLE, DRIFT, DECK, DRIFT];
const BARS = SONG.reduce((n, s) => n + s.chords.length, 0);
function barAt(i) {
  let k = i % BARS;
  for (const s of SONG) {
    if (k < s.chords.length) return { s, k };
    k -= s.chords.length;
  }
  return { s: SONG[0], k: 0 };
}

export class Music {
  constructor(ctx, dest, noise) {
    this.ctx = ctx;
    this.noise = noise;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    const warm = ctx.createBiquadFilter(); // lo-fi: roll off the top
    warm.type = 'lowpass';
    warm.frequency.value = 6500;
    this.out.connect(warm).connect(dest);
    // keys bus with a gentle tremolo
    this.keys = ctx.createGain();
    this.keys.gain.value = 1;
    const trem = ctx.createOscillator();
    const tremDepth = ctx.createGain();
    trem.frequency.value = 4.2;
    tremDepth.gain.value = 0.12;
    trem.connect(tremDepth).connect(this.keys.gain);
    trem.start();
    const keysTone = ctx.createBiquadFilter();
    keysTone.type = 'lowpass';
    keysTone.frequency.value = 2400;
    this.keys.connect(keysTone).connect(this.out);
    // a little echo for the melody
    this.lead = ctx.createGain();
    const echo = ctx.createDelay(1);
    echo.delayTime.value = BEAT * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.lead.connect(this.out);
    this.lead.connect(echo);
    echo.connect(fb).connect(echo);
    echo.connect(wet).connect(this.out);
    this.on = false;
    this.voicing = null;
  }

  start() {
    if (this.on) return;
    this.on = true;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0.8, t + 2.5);
    this.t0 = t + 0.15;
    this.next = 0;
    this.timer = setInterval(() => this.pump(), 100);
    this.pump();
  }

  stop() {
    if (!this.on) return;
    this.on = false;
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + 0.8);
    clearInterval(this.timer);
  }

  toggle() { this.on ? this.stop() : this.start(); return this.on; }

  // schedule whole bars a little ahead of time
  pump() {
    const now = this.ctx.currentTime;
    // fell behind (a sleeping tab): skip to now rather than burst
    if (this.t0 + this.next * BAR < now - 0.05) this.next = Math.ceil((now - this.t0) / BAR);
    while (this.t0 + this.next * BAR < now + 1.2) {
      this.bar(this.next, this.t0 + this.next * BAR);
      this.next++;
    }
  }

  bar(i, t) {
    const { s, k } = barAt(i);
    const halves = s.chords[k].split(' ');
    halves.forEach((sym, h) => {
      const at = t + (h * BAR) / halves.length;
      const c = chord(sym);
      this.chordHit(c, at, 1);
      if (halves.length === 1) this.chordHit(c, at + BEAT * 2.5, 0.45); // a lazy re-strike
      this.bass(c, at, halves.length === 1 ? BEAT * 2.5 : BEAT * 1.5);
      if (halves.length === 1) this.bass(c, at + BEAT * 2.5, BEAT * 1.4, 7);
    });
    if (s.melody) {
      let b = 0;
      for (const tok of s.melody[k].split(' ')) {
        const [n, d] = tok.split(':');
        const dur = +d;
        if (n !== 'r') this.celesta(hz(midi(n)), t + b * BEAT + (Math.random() - 0.5) * 0.012, dur * BEAT);
        b += dur;
      }
    }
    this.drums(t, s.bells);
    this.crackle(t);
  }

  // close voicing between A3 and G#4: warm, in the middle of the keyboard
  chordHit(c, t, vel) {
    const notes = c.tones.map((iv) => {
      let m = 57 + ((c.root + iv - 57) % 12 + 12) % 12;
      if (m > 69) m -= 12;
      return m;
    }).sort((a, b) => a - b);
    notes.forEach((m, j) => this.rhodes(hz(m), t + j * 0.018, 0.05 * vel));
  }

  rhodes(f, t, gain) {
    const ctx = this.ctx;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    car.frequency.value = f;
    mod.frequency.value = f;
    modGain.gain.setValueAtTime(f * 1.1, t);
    modGain.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.5);
    mod.connect(modGain).connect(car.frequency);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    env.gain.exponentialRampToValueAtTime(gain * 0.35, t + 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    car.connect(env).connect(this.keys);
    for (const o of [car, mod]) { o.start(t); o.stop(t + 2.7); }
  }

  bass(c, t, dur, up = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz(36 + ((c.root + up) % 12));
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.08, t + dur * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp).connect(env).connect(this.out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // celesta / music box: a few bright sine partials
  celesta(f, t, dur) {
    const ctx = this.ctx;
    const len = Math.min(2.2, Math.max(0.6, dur * 1.6));
    for (const [r, a, d] of [[1, 1, 1], [2, 0.3, 0.5], [3, 0.12, 0.3], [5.4, 0.04, 0.15]]) {
      const o = ctx.createOscillator();
      o.frequency.value = f * r;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(0.075 * a, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, t + len * d);
      o.connect(env).connect(this.lead);
      o.start(t);
      o.stop(t + len * d + 0.05);
    }
  }

  hit(t, { type = 'bandpass', freq, q = 0.8, gain, decay, attack = 0.002 }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f).connect(env).connect(this.out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + decay + 0.05);
  }

  drums(t, bells) {
    const ctx = this.ctx;
    // soft kick on 1 and the "and" of 3
    for (const b of [0, 2.5]) {
      const at = t + b * BEAT;
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(110, at);
      o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(0.32, at + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
      o.connect(env).connect(this.out);
      o.start(at);
      o.stop(at + 0.35);
    }
    // brushed snare on 2 and 4
    for (const b of [1, 3]) {
      this.hit(t + b * BEAT, { freq: 1900, q: 0.6, gain: 0.07, decay: 0.16, attack: 0.008 });
      this.hit(t + b * BEAT, { type: 'lowpass', freq: 400, gain: 0.05, decay: 0.07 });
    }
    // swung hats, and sleigh bells in the jingle bells part
    for (let e = 0; e < 8; e++) {
      const at = t + (e + (e % 2 ? 0.16 : 0)) * BEAT * 0.5;
      this.hit(at, { type: 'highpass', freq: 7500, q: 0.5, gain: e % 2 ? 0.018 : 0.026, decay: 0.03 });
      if (bells) for (let j = 0; j < 3; j++) this.hit(at + j * 0.022, { freq: 8800 + Math.random() * 2400, q: 2, gain: 0.02 * (1 - j * 0.25), decay: 0.06 });
    }
  }

  // vinyl: a few soft clicks per bar
  crackle(t) {
    const n = 4 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) {
      this.hit(t + Math.random() * BAR, { type: 'highpass', freq: 2500 + Math.random() * 3000, q: 0.5, gain: 0.006 + Math.random() * 0.012, decay: 0.003 + Math.random() * 0.006, attack: 0.001 });
    }
  }
}
