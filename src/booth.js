// The peek booth: as you unwrap, it quietly takes four photos (all wrapped, your face
// first peeking through, behind the tissue, ta-da), then a photo booth strip slides out at
// the edge of the frame, dangles a while, and goes into your card to save.

import { F } from './fonts.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
export const SHOTS = ['wrapped', 'peek', 'tissue', 'tada'];
const LABEL = { wrapped: 'wrapped', peek: 'peeking', tissue: 'almost…', tada: 'ta-da!' };

const FW = 600, FH = 450; // one frame of the strip
const SW = 680, GAP = 26, TOP = 40, FOOT = 150;
const SH = TOP + FH * 4 + GAP * 3 + FOOT;

export class PeekBooth {
  constructor() {
    this.reset();
  }
  reset() {
    this.frames = {};
    this.strip = null;
    this.print = null; // { at } while it's out on the screen
  }
  has(k) { return !!this.frames[k]; }
  get count() { return SHOTS.filter((k) => this.frames[k]).length; }

  // a 4:3 frame from the stage, centred on you
  grab(k, stage, focus) {
    const W = stage.width, H = stage.height;
    let cw, ch;
    if (W > H) { ch = H * 0.86; cw = ch * (FW / FH); } else { cw = W; ch = cw * (FH / FW); }
    const x = clamp((focus?.x ?? W / 2) - cw / 2, 0, W - cw);
    const y = clamp((focus?.y ?? H / 2) - ch * 0.48, 0, H - ch);
    const cv = document.createElement('canvas');
    cv.width = FW;
    cv.height = FH;
    cv.getContext('2d').drawImage(stage, x, y, cw, ch, 0, 0, FW, FH);
    this.frames[k] = cv;
  }

  // the strip: four frames on cream booth paper, with a little label at the foot
  build(date = new Date()) {
    const cv = document.createElement('canvas');
    cv.width = SW;
    cv.height = SH;
    const c = cv.getContext('2d');
    c.fillStyle = '#fbf6ec';
    c.fillRect(0, 0, SW, SH);
    for (let i = 0; i < 1400; i++) { c.fillStyle = `rgba(80,45,15,${rnd(0.02, 0.06)})`; c.fillRect(rnd(0, SW), rnd(0, SH), rnd(1, 2.6), rnd(1, 2.6)); }
    // any we missed: the one before it (or after it) stands in
    const got = SHOTS.map((k) => this.frames[k]);
    for (let i = 0; i < 4; i++) if (!got[i]) got[i] = got.slice(0, i).reverse().find(Boolean) ?? got.slice(i).find(Boolean);
    SHOTS.forEach((k, i) => {
      const f = got[i];
      const x = (SW - FW) / 2, y = TOP + i * (FH + GAP);
      c.fillStyle = '#1d1712';
      c.fillRect(x - 3, y - 3, FW + 6, FH + 6);
      if (f) {
        // a booth's look: a touch warm and soft, a vignette, a little grain
        c.save();
        c.filter = 'saturate(0.82) contrast(1.06) sepia(0.12)';
        c.drawImage(f, x, y);
        c.restore();
        const g = c.createRadialGradient(x + FW / 2, y + FH / 2, FH * 0.35, x + FW / 2, y + FH / 2, FW * 0.62);
        g.addColorStop(0, 'rgba(20,10,5,0)');
        g.addColorStop(1, 'rgba(20,10,5,0.32)');
        c.fillStyle = g;
        c.fillRect(x, y, FW, FH);
        for (let j = 0; j < 500; j++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,250,240' : '20,10,5'},0.06)`; c.fillRect(x + rnd(0, FW), y + rnd(0, FH), 2, 2); }
      }
      // a little caption in the corner
      c.save();
      c.font = F.hand(30);
      c.textBaseline = 'alphabetic';
      c.fillStyle = 'rgba(255,250,240,0.95)';
      c.shadowColor = 'rgba(0,0,0,0.55)';
      c.shadowBlur = 6;
      c.fillText(LABEL[k], x + 18, y + FH - 18);
      c.restore();
    });
    // the foot: "unwrapped" and the date
    c.fillStyle = '#c3303a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = F.brush(70);
    c.fillText('unwrapped', SW / 2, SH - FOOT / 2 - 14);
    c.fillStyle = 'rgba(42,28,20,0.6)';
    c.font = F.type(22);
    c.fillText(date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase(), SW / 2, SH - 34);
    this.strip = cv;
    return cv;
  }

  printOut(now) { if (this.strip) this.print = { at: now }; }

  // the strip on the stage: it feeds down from the top edge in little jerks, sways, and
  // after a while slides back up (it's in your card now)
  draw(c, now, W, H, safeX = 0) {
    const p = this.print;
    if (!p || !this.strip) return;
    const t = (now - p.at) / 1000;
    if (t > 9.5) { this.print = null; return; }
    const k = Math.min(W, H) / 1080, tall = H > W;
    const s = tall ? (W * 0.25) / SW : (H * 0.82) / SH;
    const w = SW * s, h = SH * s;
    const x = (tall ? W - w - 26 * k : W - w - 70 * k) - safeX;
    // feeding out: steps, like a motor
    const feed = t < 1.6 ? Math.floor((t / 1.6) * 9) / 9 * 0.6 + (t / 1.6) * 0.4 : 1;
    const away = t > 8.6 ? clamp((t - 8.6) / 0.9) : 0;
    const y = -h + (h + (tall ? 150 : 60) * k) * clamp(feed) - away * (h + 200 * k);
    const sway = Math.sin(t * 2.4) * 0.025 * Math.exp(-Math.max(0, t - 1.6) * 0.6);
    c.save();
    c.translate(x + w / 2, y);
    c.rotate(sway + 0.02);
    c.shadowColor = 'rgba(30,15,5,0.35)';
    c.shadowBlur = 18 * k;
    c.shadowOffsetX = 6 * k;
    c.shadowOffsetY = 10 * k;
    c.drawImage(this.strip, -w / 2, 0, w, h);
    c.restore();
  }
}
