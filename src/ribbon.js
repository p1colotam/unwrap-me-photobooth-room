// The ribbon round the present: two bands crossing, a satin bow (or red and white
// baker's twine on the kraft paper), and a kraft gift tag swinging off the knot.
// Pinch a tail and pull to untie it. After the reveal the bow sits on your head.

import { bowImage, bandImage, shadowOf } from './bow3d.js';
import { F } from './fonts.js';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
const back = (t) => { t = clamp(t); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

function satin(c, x0, y0, x1, y1, rc, hi = 0.36) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, rc.dark);
  g.addColorStop(0.12, rc.base);
  g.addColorStop(Math.max(0.14, hi - 0.1), rc.base);
  g.addColorStop(hi, rc.light);
  g.addColorStop(Math.min(0.97, hi + 0.16), rc.base);
  g.addColorStop(0.88, rc.base);
  g.addColorStop(1, rc.dark);
  return g;
}

// a striped red-and-white string (baker's twine)
let twinePat = null;
function twine(c, rc, k) {
  if (!twinePat) {
    const p = document.createElement('canvas');
    p.width = p.height = 16;
    const x = p.getContext('2d');
    x.fillStyle = rc.light;
    x.fillRect(0, 0, 16, 16);
    x.strokeStyle = rc.base;
    x.lineWidth = 5;
    for (let i = -16; i < 32; i += 10) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 16); x.stroke(); }
    twinePat = p;
  }
  const pat = c.createPattern(twinePat, 'repeat');
  pat.setTransform?.(new DOMMatrix().scale(k * 0.7));
  return pat;
}

// ---- the bow ------------------------------------------------------------------------

// A satin bow around (0, 0), S = half its span. loops: 1 tied, -> 0 as it's pulled
// undone. pull: where the pulled tail ends (local coords), or null.
export function drawBow(c, S, rc, { loops = 1, pull = null, kind = 'satin' } = {}) {
  if (kind === 'twine') return drawTwineBow(c, S, rc, { loops, pull });
  const rw = S * 0.34;
  c.save();
  c.lineJoin = 'round';

  // tails, hanging down and out, with a V cut at the end
  const tail = (sx, end) => {
    const a = { x: sx * 0.06 * S, y: 0.08 * S };
    const ctl = { x: (a.x + end.x) / 2 + sx * 0.12 * S, y: (a.y + end.y) / 2 - 0.05 * S };
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, v = 1 - t;
      pts.push({ x: v * v * a.x + 2 * v * t * ctl.x + t * t * end.x, y: v * v * a.y + 2 * v * t * ctl.y + t * t * end.y });
    }
    const L = [], R = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(i + 1, 16)], o = pts[Math.max(i - 1, 0)];
      const dx = q.x - o.x, dy = q.y - o.y, len = Math.hypot(dx, dy) || 1;
      const w = rw * (0.42 + 0.08 * Math.sin(i * 0.5)) ;
      L.push({ x: p.x - (dy / len) * w, y: p.y + (dx / len) * w });
      R.push({ x: p.x + (dy / len) * w, y: p.y - (dx / len) * w });
    });
    const last = pts[16], prev = pts[14];
    const dl = Math.hypot(last.x - prev.x, last.y - prev.y) || 1;
    const notch = { x: last.x - ((last.x - prev.x) / dl) * rw * 0.45, y: last.y - ((last.y - prev.y) / dl) * rw * 0.45 };
    c.beginPath();
    c.moveTo(L[0].x, L[0].y);
    L.forEach((p) => c.lineTo(p.x, p.y));
    c.lineTo(notch.x, notch.y);
    for (let i = R.length - 1; i >= 0; i--) c.lineTo(R[i].x, R[i].y);
    c.closePath();
    c.fillStyle = satin(c, L[8].x, L[8].y, R[8].x, R[8].y, rc, sx < 0 ? 0.3 : 0.55);
    c.fill();
    c.strokeStyle = 'rgba(40,0,5,0.18)';
    c.lineWidth = S * 0.012;
    c.stroke();
    // a soft fold down the tail
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = S * 0.02;
    c.beginPath();
    pts.slice(2, 14).forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
  };
  tail(-1, { x: -0.5 * S, y: 0.95 * S });
  tail(1, pull ?? { x: 0.44 * S, y: 1.02 * S });

  // loops: plump teardrops out to each side, with the inside of the loop in shadow
  const L = loops;
  if (L > 0.02) {
    for (const sx of [-1, 1]) {
      c.save();
      c.scale(sx * (0.25 + 0.75 * L), 0.35 + 0.65 * L);
      const out = new Path2D();
      out.moveTo(-0.08 * S, -0.14 * S);
      out.bezierCurveTo(-0.38 * S, -0.82 * S, -1.08 * S, -0.72 * S, -1.02 * S, -0.12 * S);
      out.bezierCurveTo(-0.98 * S, 0.3 * S, -0.5 * S, 0.32 * S, -0.08 * S, 0.14 * S);
      out.closePath();
      const g = c.createLinearGradient(-0.2 * S, -0.7 * S, -0.7 * S, 0.3 * S);
      g.addColorStop(0, rc.base);
      g.addColorStop(0.3, rc.light);
      g.addColorStop(0.5, rc.base);
      g.addColorStop(1, rc.dark);
      c.fillStyle = g;
      c.fill(out);
      c.strokeStyle = 'rgba(40,0,5,0.2)';
      c.lineWidth = S * 0.014;
      c.stroke(out);
      // the opening of the loop
      const hole = new Path2D();
      hole.moveTo(-0.3 * S, -0.1 * S);
      hole.bezierCurveTo(-0.5 * S, -0.42 * S, -0.9 * S, -0.4 * S, -0.88 * S, -0.12 * S);
      hole.bezierCurveTo(-0.84 * S, 0.06 * S, -0.55 * S, 0.06 * S, -0.3 * S, -0.1 * S);
      const hg = c.createLinearGradient(-0.3 * S, -0.3 * S, -0.8 * S, 0);
      hg.addColorStop(0, rc.dark);
      hg.addColorStop(1, rc.base);
      c.fillStyle = hg;
      c.globalAlpha = 0.85;
      c.fill(hole);
      c.globalAlpha = 1;
      // folds running into the knot
      c.strokeStyle = 'rgba(30,0,4,0.22)';
      c.lineWidth = S * 0.018;
      c.lineCap = 'round';
      for (const [x1, y1] of [[-0.62, -0.55], [-0.72, 0.18]]) {
        c.beginPath();
        c.moveTo(-0.12 * S, 0);
        c.quadraticCurveTo(-0.35 * S, y1 * 0.4 * S, x1 * S, y1 * S);
        c.stroke();
      }
      c.strokeStyle = 'rgba(255,255,255,0.28)';
      c.lineWidth = S * 0.03;
      c.beginPath();
      c.moveTo(-0.3 * S, -0.42 * S);
      c.quadraticCurveTo(-0.62 * S, -0.68 * S, -0.9 * S, -0.48 * S);
      c.stroke();
      c.restore();
    }
  }

  // the knot
  c.beginPath();
  const kw = 0.19 * S, kh = 0.24 * S;
  c.ellipse(0, 0, kw, kh, 0, 0, TAU);
  const kg = c.createLinearGradient(-kw, -kh, kw, kh);
  kg.addColorStop(0, rc.light);
  kg.addColorStop(0.35, rc.base);
  kg.addColorStop(1, rc.dark);
  c.fillStyle = kg;
  c.fill();
  c.strokeStyle = 'rgba(40,0,5,0.25)';
  c.lineWidth = S * 0.014;
  c.stroke();
  c.strokeStyle = 'rgba(30,0,4,0.25)';
  c.beginPath();
  c.moveTo(-kw * 0.5, -kh * 0.7);
  c.quadraticCurveTo(-kw * 0.1, 0, -kw * 0.45, kh * 0.75);
  c.moveTo(kw * 0.45, -kh * 0.75);
  c.quadraticCurveTo(kw * 0.15, 0, kw * 0.5, kh * 0.7);
  c.stroke();
  c.restore();
}

function drawTwineBow(c, S, rc, { loops = 1, pull = null }) {
  const k = S / 170;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = 9 * k;
  c.strokeStyle = twine(c, rc, k);
  const L = loops;
  if (L > 0.02) {
    for (const sx of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(sx * 0.3 * S * L, -0.7 * S * L, sx * 0.95 * S * L, -0.55 * S * L, sx * 0.8 * S * L, -0.05 * S);
      c.bezierCurveTo(sx * 0.7 * S * L, 0.22 * S * L, sx * 0.3 * S * L, 0.12 * S, 0, 0);
      c.stroke();
    }
  }
  for (const [sx, end] of [[-1, { x: -0.42 * S, y: 0.85 * S }], [1, pull ?? { x: 0.36 * S, y: 0.92 * S }]]) {
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(sx * 0.2 * S, 0.3 * S, end.x - sx * 0.2 * S, end.y - 0.3 * S, end.x, end.y);
    c.stroke();
  }
  c.fillStyle = rc.base;
  c.beginPath();
  c.arc(0, 0, 11 * k, 0, TAU);
  c.fill();
  c.restore();
}

// ---- the gift tag ------------------------------------------------------------------------

function drawTag(c, w, front, back, flip) {
  const h = w * 0.62;
  const sx = Math.cos(flip); // spins round: front, edge-on, back
  const text = sx >= 0 ? front : back;
  c.save();
  c.scale(Math.max(0.04, Math.abs(sx)), 1);
  c.shadowColor = 'rgba(40,20,5,0.3)';
  c.shadowBlur = w * 0.08;
  c.shadowOffsetY = w * 0.04;
  c.beginPath();
  // a luggage tag hanging by its point: clipped corners at the top
  c.moveTo(-w * 0.32, 0);
  c.lineTo(w * 0.32, 0);
  c.lineTo(w * 0.5, h * 0.25);
  c.lineTo(w * 0.5, h * 1.55);
  c.lineTo(-w * 0.5, h * 1.55);
  c.lineTo(-w * 0.5, h * 0.25);
  c.closePath();
  c.fillStyle = sx >= 0 ? '#d8b183' : '#cfa676';
  c.fill();
  c.shadowColor = 'transparent';
  // speckles of kraft
  c.fillStyle = 'rgba(80,45,15,0.12)';
  for (let i = 0; i < 26; i++) c.fillRect(((i * 37) % 100) / 100 * w * 0.9 - w * 0.45, ((i * 53) % 100) / 100 * h * 1.45 + h * 0.06, w * 0.012, w * 0.03);
  // reinforcement ring + hole
  c.fillStyle = '#efe3cf';
  c.beginPath();
  c.arc(0, h * 0.2, w * 0.075, 0, TAU);
  c.fill();
  c.fillStyle = 'rgba(40,25,10,0.55)';
  c.beginPath();
  c.arc(0, h * 0.2, w * 0.035, 0, TAU);
  c.fill();
  // handwriting
  c.fillStyle = '#2a1c14';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = F.hand(w * 0.27);
  c.fillText(text, 0, h * 0.82);
  // a little red heart
  c.strokeStyle = '#c3303a';
  c.lineWidth = w * 0.025;
  c.lineCap = 'round';
  c.beginPath();
  const hx = 0, hy = h * 1.22, s = w * 0.07;
  c.moveTo(hx, hy + s);
  c.bezierCurveTo(hx - s * 2, hy - s * 0.4, hx - s * 0.7, hy - s * 1.6, hx, hy - s * 0.4);
  c.bezierCurveTo(hx + s * 0.7, hy - s * 1.6, hx + s * 2, hy - s * 0.4, hx, hy + s);
  c.stroke();
  c.restore();
}

// a rendered ribbon sprite on the paper: a wide soft shadow, a tight contact shadow,
// then the ribbon (away from the light: down and to the right)
function drawSprite(c, img, k, { soft = 1, alpha = 1, transient = false } = {}) {
  c.save();
  if (transient) {
    // a new picture every frame (it's being pulled): one plain shadow, no blurred copies
    c.globalAlpha = alpha;
    c.shadowColor = 'rgba(40,12,6,0.4)';
    c.shadowBlur = 8 * k;
    c.shadowOffsetX = 3 * k;
    c.shadowOffsetY = 5 * k;
    c.drawImage(img.canvas, img.x, img.y, img.w, img.h);
    c.restore();
    return;
  }
  c.globalAlpha = alpha * 0.34 * soft;
  const wide = shadowOf(img, 16 * k);
  c.drawImage(wide.canvas, wide.x + 9 * k, wide.y + 13 * k, wide.w, wide.h);
  c.globalAlpha = alpha * 0.42;
  const near = shadowOf(img, 3.5 * k);
  c.drawImage(near.canvas, near.x + 2 * k, near.y + 3 * k, near.w, near.h);
  c.globalAlpha = alpha;
  c.drawImage(img.canvas, img.x, img.y, img.w, img.h);
  c.restore();
}

// ---- the whole ribbon -------------------------------------------------------------------

export class Ribbon {
  constructor() {
    this.state = 'tied'; // tied | pulling | falling | flying | gone | wrapping
    this.pull = null; // local coords of the pulled tail end
    this.untie = 0;
    this.t = 0;
    this.swing = { a: 0.08, v: 0 };
    this.flip = { a: 0, v: 0 };
    this.offset = { x: 0, y: 0, rot: 0, vx: 0, vy: 0, vr: 0 };
    this.bands = { v: 1, h: 1 };
  }

  layout(W, H, spec) {
    this.W = W;
    this.H = H;
    this.spec = spec;
    const MIN = Math.min(W, H);
    this.k = MIN / 1080;
    const tall = H > W;
    // tall (phone): keep the bow inside the side crop of a 19.5:9 screen
    // and below the hint note, so it is never covered or clipped
    this.x = W * (tall ? 0.6 : 0.7);
    this.y = H * (tall ? 0.27 : 0.3);
    this.S = MIN * (tall ? 0.2 : 0.165);
    this.bw = spec.ribbon.kind === 'twine' ? 12 * this.k : this.S * 0.34;
  }

  reset(spec) {
    this.spec = spec;
    this.layout(this.W, this.H, spec);
    this.state = 'tied';
    this.pull = null;
    this.untie = 0;
    this.bands = { v: 1, h: 1 };
    this.offset = { x: 0, y: 0, rot: 0, vx: 0, vy: 0, vr: 0 };
    twinePat = null;
  }

  get tied() { return this.state === 'tied' || this.state === 'pulling' || this.state === 'wrapping'; }

  // is (x, y) on the bow or its tails? (for a pinch)
  hit(x, y, R) {
    if (this.state !== 'tied') return false;
    const dx = x - this.x, dy = y - this.y;
    return Math.hypot(dx / 1.25, dy - this.S * 0.25) < this.S * 1.18 + R;
  }

  grab() {
    if (this.state !== 'tied') return false;
    this.state = 'pulling';
    this.untie = 0;
    return true;
  }

  // the pinch moved: the tail follows it; pulled far enough and it comes undone
  drag(x, y) {
    if (this.state !== 'pulling') return false;
    const lx = x - this.x, ly = y - this.y;
    const d = Math.hypot(lx, ly);
    this.pull = { x: lx, y: ly };
    this.untie = clamp((d - this.S * 0.45) / (this.S * 1.05)); // a shorter pull unties it
    if (this.untie >= 1) {
      this.state = 'falling';
      this.t = 0;
      this.offset.vx = (Math.random() - 0.5) * 120 * this.k;
      this.offset.vy = -200 * this.k;
      this.offset.vr = (Math.random() - 0.5) * 2;
      return true; // untied!
    }
    return false;
  }

  letGo() {
    if (this.state === 'pulling') { this.state = 'tied'; this.pull = null; this.untie = 0; }
  }

  // rip it open: the bow pops off
  fly() {
    if (!['tied', 'pulling', 'wrapping'].includes(this.state)) return;
    this.state = 'flying';
    this.t = 0;
    this.offset.vx = (Math.random() < 0.5 ? -1 : 1) * 380 * this.k;
    this.offset.vy = -900 * this.k;
    this.offset.vr = (Math.random() - 0.5) * 9;
  }

  // a new ribbon wraps round: the bands draw on, then the bow pops in
  wrapIn() {
    this.reset(this.spec);
    this.state = 'wrapping';
    this.t = 0;
    this.bands = { v: 0, h: 0 };
  }

  kick(amount) { // a shake: the tag swings and spins
    this.swing.v += (Math.random() < 0.5 ? -1 : 1) * amount * 6;
    this.flip.v += amount * 14;
  }

  update(dt) {
    this.t += dt;
    // the tag on its string: a damped pendulum, and a spin that settles front or back
    const s = this.swing;
    s.v += (-9 * Math.sin(s.a) - 1.6 * s.v) * dt;
    s.a += s.v * dt;
    const f = this.flip;
    const target = Math.round(f.a / Math.PI) * Math.PI;
    f.v += ((target - f.a) * 10 - 2.4 * f.v) * dt;
    f.a += f.v * dt;
    if (this.state === 'wrapping') {
      this.bands.v = ease(this.t / 0.5);
      this.bands.h = ease((this.t - 0.25) / 0.5);
      if (this.t > 1.25) { this.state = 'tied'; this.swing.v = 3; }
    }
    if (this.state === 'falling' || this.state === 'flying') {
      const o = this.offset;
      o.vy += 1800 * this.k * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += o.vr * dt;
      if (this.state === 'falling') {
        this.bands.v = Math.max(0, 1 - this.t / 0.55);
        this.bands.h = Math.max(0, 1 - this.t / 0.45);
      } else this.bands = { v: Math.max(0, 1 - this.t * 4), h: Math.max(0, 1 - this.t * 4) };
      if (this.y + o.y > this.H + this.S * 2) this.state = 'gone';
    }
  }

  drawBands(c) {
    const { W, H, bw, spec } = this;
    const rc = spec.ribbon;
    if (this.state === 'gone') return;
    c.save();
    c.shadowColor = 'rgba(30,10,5,0.32)';
    c.shadowBlur = 10 * this.k;
    c.shadowOffsetY = 4 * this.k;
    c.shadowOffsetX = -2 * this.k;
    const fall = this.state === 'falling' ? Math.pow(this.t, 2) * 1400 * this.k : 0;
    if (rc.kind === 'twine' && bandImage(16, bw, rc, false, 1)) {
      // (handled by the rendered path below)
    } else if (rc.kind === 'twine') {
      c.strokeStyle = twine(c, rc, this.k);
      c.lineWidth = bw;
      c.lineCap = 'butt';
      if (this.bands.v > 0) {
        c.beginPath();
        if (this.state === 'wrapping') { c.moveTo(this.x, 0); c.lineTo(this.x, H * this.bands.v); }
        else { c.moveTo(this.x, fall); c.lineTo(this.x, H + fall); }
        c.globalAlpha = this.state === 'wrapping' ? 1 : this.bands.v > 0 ? 1 : 0;
        c.stroke();
      }
      if (this.bands.h > 0) {
        c.beginPath();
        if (this.state === 'wrapping') { c.moveTo(0, this.y); c.lineTo(W * this.bands.h, this.y); }
        else { c.moveTo(fall * 0.6, this.y + fall * 0.4); c.lineTo(W + fall * 0.6, this.y + fall * 0.4); }
        c.stroke();
      }
      c.restore();
      return;
    }
    const alpha0 = this.state === 'falling' ? clamp(1 - this.t / 0.6) : this.state === 'flying' ? clamp(1 - this.t * 4) : 1;
    const real = (vertical, amount) => {
      const len = vertical ? H : W;
      const img = bandImage(len + 8, bw, rc, vertical, vertical ? 3 : 7);
      if (!img) return false;
      if (amount <= 0) return true;
      const q = img.canvas.width / img.w;
      const shown = this.state === 'wrapping' ? len * amount : len + 8;
      c.save();
      c.shadowColor = 'transparent';
      c.globalAlpha = alpha0;
      if (vertical) {
        const ox = this.x, oy = this.state === 'wrapping' ? 0 : fall;
        const near = shadowOf(img, 3 * this.k), wide = shadowOf(img, 9 * this.k);
        c.globalAlpha = alpha0 * 0.3;
        c.drawImage(wide.canvas, 0, 0, wide.canvas.width, (shown - wide.y) * q, ox + wide.x + 5 * this.k, oy + wide.y + 2 * this.k, wide.w, shown - wide.y);
        c.globalAlpha = alpha0 * 0.4;
        c.drawImage(near.canvas, 0, 0, near.canvas.width, (shown - near.y) * q, ox + near.x + 1.5 * this.k, oy + near.y + 1.5 * this.k, near.w, shown - near.y);
        c.globalAlpha = alpha0;
        c.drawImage(img.canvas, 0, 0, img.canvas.width, (shown - img.y) * q, ox + img.x, oy + img.y, img.w, shown - img.y);
      } else {
        const ox = this.state === 'wrapping' ? 0 : fall * 0.6, oy = this.y + (this.state === 'wrapping' ? 0 : fall * 0.4);
        const near = shadowOf(img, 3 * this.k), wide = shadowOf(img, 9 * this.k);
        c.globalAlpha = alpha0 * 0.3;
        c.drawImage(wide.canvas, 0, 0, (shown - wide.x) * q, wide.canvas.height, ox + wide.x + 3 * this.k, oy + wide.y + 5 * this.k, shown - wide.x, wide.h);
        c.globalAlpha = alpha0 * 0.4;
        c.drawImage(near.canvas, 0, 0, (shown - near.x) * q, near.canvas.height, ox + near.x + 1 * this.k, oy + near.y + 2 * this.k, shown - near.x, near.h);
        c.globalAlpha = alpha0;
        c.drawImage(img.canvas, 0, 0, (shown - img.x) * q, img.canvas.height, ox + img.x, oy + img.y, shown - img.x, img.h);
      }
      c.restore();
      return true;
    };
    if (real(false, this.bands.h) && real(true, this.bands.v)) { c.restore(); return; }
    const band = (vertical, amount) => {
      if (amount <= 0) return;
      if (vertical) {
        const x0 = this.x - bw / 2;
        const y0 = this.state === 'wrapping' ? 0 : fall, y1 = this.state === 'wrapping' ? H * amount : H + fall;
        c.fillStyle = satin(c, x0, 0, x0 + bw, 0, rc, 0.32);
        c.fillRect(x0, y0, bw, y1 - y0);
      } else {
        const y0 = this.y - bw / 2;
        const x0 = this.state === 'wrapping' ? 0 : fall * 0.6, x1 = this.state === 'wrapping' ? W * amount : W + fall * 0.6;
        c.fillStyle = satin(c, 0, y0, 0, y0 + bw, rc, 0.3);
        c.fillRect(x0, y0 + fall * 0.4, x1 - x0, bw);
      }
    };
    const alpha = this.state === 'falling' ? clamp(1 - this.t / 0.6) : this.state === 'flying' ? clamp(1 - this.t * 4) : 1;
    c.globalAlpha = alpha;
    band(false, this.bands.h);
    band(true, this.bands.v);
    // satin sheen: soft lighter patches along the bands
    c.shadowColor = 'transparent';
    c.globalAlpha = alpha * 0.18;
    c.fillStyle = '#fff';
    if (this.state === 'tied' || this.state === 'pulling') {
      for (let i = 0; i < 5; i++) {
        const yy = (H * (i + 0.3)) / 5;
        const g = c.createLinearGradient(0, yy - 60 * this.k, 0, yy + 60 * this.k);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(this.x - bw * 0.15, yy - 60 * this.k, bw * 0.3, 120 * this.k);
      }
    }
    c.restore();
  }

  drawBow(c, now) {
    if (this.state === 'gone') return;
    const { S, spec } = this;
    let scale = 1;
    if (this.state === 'wrapping') scale = this.t < 0.75 ? 0 : back((this.t - 0.75) / 0.45);
    if (scale <= 0.001) return;
    const o = this.offset;
    c.save();
    c.translate(this.x + o.x, this.y + o.y);
    c.rotate(o.rot);
    c.scale(scale, scale);
    // the tag first (it hangs behind the bow)
    if (this.state !== 'flying') {
      c.save();
      c.translate(S * 0.05, S * 0.12);
      c.rotate(this.swing.a + 0.12);
      const len = S * 0.9;
      c.strokeStyle = '#8a6b4c';
      c.lineWidth = 2.4 * this.k;
      c.beginPath();
      c.moveTo(0, 0);
      c.quadraticCurveTo(S * 0.06, len * 0.5, 0, len);
      c.stroke();
      const tw = S * 0.78;
      c.translate(0, len - tw * 0.62 * 0.2); // the string goes through the tag's hole
      drawTag(c, tw, spec.tagFront, spec.tagBack, this.flip.a);
      c.restore();
    }
    const img = bowImage(S, spec.ribbon, { loops: 1 - this.untie, pull: this.pull });
    if (img) drawSprite(c, img, this.k, { soft: this.state === 'flying' || this.state === 'falling' ? 0.5 : 1, transient: !!this.pull && this.state === 'pulling' });
    else {
      c.shadowColor = 'rgba(30,8,4,0.35)';
      c.shadowBlur = 14 * this.k;
      c.shadowOffsetY = 6 * this.k;
      drawBow(c, S, spec.ribbon, { loops: 1 - this.untie, pull: this.pull, kind: spec.ribbon.kind });
    }
    c.restore();
  }
}

// a bow sprite (for your head), drawn once per paper
export function bowSprite(spec, S) {
  const img = bowImage(S, spec.ribbon);
  if (img) {
    // the bow with a soft shadow under it, (ax, ay) = the knot, in sprite px; k px per unit
    const q = img.canvas.width / img.w;
    const sh = shadowOf(img, S * 0.07);
    const x0 = Math.min(img.x, sh.x + S * 0.02), y0 = Math.min(img.y, sh.y + S * 0.04);
    const x1 = Math.max(img.x + img.w, sh.x + sh.w + S * 0.02), y1 = Math.max(img.y + img.h, sh.y + sh.h + S * 0.04);
    const cv = document.createElement('canvas');
    cv.width = Math.ceil((x1 - x0) * q);
    cv.height = Math.ceil((y1 - y0) * q);
    const c = cv.getContext('2d');
    c.scale(q, q);
    c.translate(-x0, -y0);
    c.globalAlpha = 0.3;
    c.drawImage(sh.canvas, sh.x + S * 0.02, sh.y + S * 0.04, sh.w, sh.h);
    c.globalAlpha = 1;
    c.drawImage(img.canvas, img.x, img.y, img.w, img.h);
    return { canvas: cv, ax: -x0 * q, ay: -y0 * q, k: q };
  }
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(S * 2.6);
  cv.height = Math.ceil(S * 2.4);
  const c = cv.getContext('2d');
  c.translate(cv.width / 2, cv.height * 0.36);
  c.shadowColor = 'rgba(30,8,4,0.3)';
  c.shadowBlur = S * 0.08;
  c.shadowOffsetY = S * 0.03;
  drawBow(c, S, spec.ribbon, { kind: spec.ribbon.kind });
  return { canvas: cv, ax: cv.width / 2, ay: cv.height * 0.36 };
}
