// Things that fly about on top: torn scraps (the one you're holding, and the ones
// falling), confetti, wisps of tissue, little "?" doodles when you shake it, and
// the brush-lettered "ta-da!".

import { F } from './fonts.js';

const TAU = Math.PI * 2;
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// a scrap of paper cut out of the sheet along a polygon (stage px)
export function makeScrap(paper, poly, k) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const pad = 6 * k;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const w = Math.max(4, Math.ceil(x1 - x0)), h = Math.max(4, Math.ceil(y1 - y0));
  const path = new Path2D();
  // jag the outline a little more, like a real tear
  const jag = [];
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    for (let j = 0; j < 4; j++) {
      const t = j / 4;
      jag.push([ax + (bx - ax) * t - x0 + rnd(-2.2, 2.2) * k, ay + (by - ay) * t - y0 + rnd(-2.2, 2.2) * k]);
    }
  }
  jag.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  const front = document.createElement('canvas');
  front.width = w;
  front.height = h;
  const f = front.getContext('2d');
  f.save();
  f.clip(path);
  f.drawImage(paper, x0, y0, w, h, 0, 0, w, h);
  f.restore();
  // the torn white edge
  f.save();
  f.clip(path);
  f.strokeStyle = 'rgba(252,249,242,0.95)';
  f.lineWidth = 5 * k;
  f.stroke(path);
  f.restore();
  const back = document.createElement('canvas');
  back.width = w;
  back.height = h;
  const b = back.getContext('2d');
  b.fillStyle = '#f7f3ec';
  b.fill(path);
  b.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 30; i++) b.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3) * k, rnd(1, 3) * k);
  return { front, back, w, h, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

// Little flaps along a tear: the paper folds back over the hole, white side up.
// They live on their own layer (over the paper), and go when that bit is torn away.
export class Flaps {
  constructor(W, H) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.k = Math.min(W, H) / 1080;
    this.acc = 0;
    this.empty = true;
  }
  clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); this.empty = true; }
  erase(x0, y0, x1, y1, r) {
    if (this.empty) return;
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.lineCap = 'round';
    c.lineWidth = r * 2;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1 + 0.01, y1);
    c.stroke();
    c.restore();
  }
  erasePoly(poly) {
    if (this.empty) return;
    const c = this.ctx;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath();
    poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.lineWidth = 14 * this.k;
    c.fill();
    c.stroke();
    c.restore();
  }
  // walk along a tear segment; every so often fold a flap back from one edge
  along(x0, y0, x1, y1, r, every = 46, size = 1) {
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.5) return;
    this.acc += len;
    const k = this.k;
    while (this.acc > every * k) {
      this.acc -= every * k * rnd(0.6, 1.3);
      const t = rnd(0, 1);
      const dx = (x1 - x0) / len, dy = (y1 - y0) / len;
      const side = Math.random() < 0.5 ? -1 : 1;
      const nx = -dy * side, ny = dx * side;
      const bx = x0 + (x1 - x0) * t + nx * r, by = y0 + (y1 - y0) * t + ny * r; // r: out to the torn edge
      const w = rnd(14, 26) * k * size, h = rnd(10, 19) * k * size;
      const lean = rnd(-0.6, 0.6) * w;
      this.flap(bx, by, dx, dy, nx, ny, w, h, lean);
    }
  }
  flap(bx, by, dx, dy, nx, ny, w, h, lean) {
    const c = this.ctx, k = this.k;
    const a = [bx - dx * w / 2, by - dy * w / 2], b = [bx + dx * w / 2, by + dy * w / 2];
    const tip = [bx - nx * h + dx * lean, by - ny * h + dy * lean];
    c.save();
    c.shadowColor = 'rgba(30,15,5,0.35)';
    c.shadowBlur = 4 * k;
    c.shadowOffsetX = -nx * 2 * k;
    c.shadowOffsetY = 3 * k;
    c.beginPath();
    c.moveTo(a[0], a[1]);
    c.quadraticCurveTo((a[0] + tip[0]) / 2 + rnd(-2, 2) * k, (a[1] + tip[1]) / 2 + rnd(-2, 2) * k, tip[0], tip[1]);
    c.quadraticCurveTo((b[0] + tip[0]) / 2 + rnd(-2, 2) * k, (b[1] + tip[1]) / 2 + rnd(-2, 2) * k, b[0], b[1]);
    c.closePath();
    const g = c.createLinearGradient(bx, by, tip[0], tip[1]);
    g.addColorStop(0, '#e9e3d8');
    g.addColorStop(0.45, '#fbf8f1');
    g.addColorStop(1, '#ffffff');
    c.fillStyle = g;
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = 'rgba(120,100,80,0.25)';
    c.lineWidth = 1 * k;
    c.stroke();
    c.restore();
    this.empty = false;
  }
}

// a scrap scrunched into a ball of paper: solid all the way through. Folded facets of
// its print at different angles, a couple of bits of the white back showing, creases,
// and shading like a lumpy ball.
export function makeBall(sprite, k, paper = null) {
  const B = Math.ceil(Math.max(sprite.w, sprite.h) * 0.5 + 8 * k);
  const cv = document.createElement('canvas');
  cv.width = cv.height = B;
  const c = cv.getContext('2d');
  const r = B / 2 - 3 * k;
  const cx = B / 2, cy = B / 2;
  const outline = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU, rr = r * (i % 2 ? rnd(0.86, 0.95) : rnd(0.94, 1));
    outline.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  const path = new Path2D();
  outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  // the print as a square tile: the paper round where you grabbed it (so you see its
  // pattern), or failing that the middle of the scrap (always solid there)
  const tile = document.createElement('canvas');
  const tc = tile.getContext('2d');
  if (paper) {
    const D = Math.min(paper.width, paper.height, Math.max(sprite.w, sprite.h) * 2.2);
    const x0 = clamp(sprite.cx - D / 2, 0, paper.width - D), y0 = clamp(sprite.cy - D / 2, 0, paper.height - D);
    tile.width = tile.height = Math.max(8, Math.ceil(D));
    tc.drawImage(paper, x0, y0, D, D, 0, 0, tile.width, tile.height);
  } else {
    const sw = sprite.w * 0.46, sh = sprite.h * 0.46, sx = (sprite.w - sw) / 2, sy = (sprite.h - sh) / 2;
    tile.width = tile.height = Math.max(8, Math.ceil(Math.min(sw, sh)));
    tc.drawImage(sprite.front, sx, sy, sw, sh, 0, 0, tile.width, tile.height);
  }
  // the paper colour underneath everything, so nothing ever shows through
  const px = tc.getImageData(tile.width >> 1, tile.height >> 1, 1, 1).data;
  c.save();
  c.clip(path);
  c.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
  c.fillRect(0, 0, B, B);
  // facets: wedges round a few fold points, each a bit of the print turned another way,
  // lit or shaded by which way it faces
  const centres = [[cx + rnd(-0.15, 0.15) * r, cy + rnd(-0.15, 0.15) * r]];
  for (let i = 0; i < 6; i++) centres.push([cx + rnd(-0.7, 0.7) * r, cy + rnd(-0.7, 0.7) * r]);
  for (const [fx0, fy0] of centres) {
    const n = 6 + Math.floor(rnd(0, 3));
    let a0 = rnd(0, TAU);
    for (let i = 0; i < n; i++) {
      const a1 = a0 + (TAU / n) * rnd(0.75, 1.25);
      const R1 = r * rnd(0.4, 0.85);
      c.save();
      c.beginPath();
      c.moveTo(fx0, fy0);
      c.lineTo(fx0 + Math.cos(a0) * R1, fy0 + Math.sin(a0) * R1);
      c.lineTo(fx0 + Math.cos((a0 + a1) / 2) * R1 * 1.15, fy0 + Math.sin((a0 + a1) / 2) * R1 * 1.15);
      c.lineTo(fx0 + Math.cos(a1) * R1, fy0 + Math.sin(a1) * R1);
      c.closePath();
      c.clip();
      if (Math.random() < 0.12) {
        c.fillStyle = '#f3eee5'; // the white back of the paper
        c.fillRect(0, 0, B, B);
      } else {
        c.translate(fx0, fy0);
        c.rotate(rnd(0, TAU));
        // the print about half size (folded away from you), a different bit on each facet
        const sc = paper ? rnd(0.45, 0.62) : rnd(0.55, 0.85) * (B / tile.width);
        c.scale(sc, sc * rnd(0.75, 1));
        const o = paper ? tile.width * 0.28 : 0;
        c.drawImage(tile, -tile.width / 2 + rnd(-o, o), -tile.height / 2 + rnd(-o, o));
        c.setTransform(1, 0, 0, 1, 0, 0);
      }
      // which way this facet faces: light from the top left
      const face = Math.cos((a0 + a1) / 2 + 2.3) * 0.45 + rnd(-0.3, 0.3);
      c.fillStyle = face > 0 ? `rgba(255,252,245,${face * 0.3})` : `rgba(45,22,12,${-face * 0.3})`;
      c.fillRect(0, 0, B, B);
      c.restore();
      a0 = a1;
    }
  }
  // creases along the folds: a dark line with a light edge beside it
  for (let i = 0; i < 18; i++) {
    const [fx0, fy0] = centres[i % centres.length];
    const b = rnd(0, TAU), L = r * rnd(0.4, 1.05);
    c.lineCap = 'round';
    c.strokeStyle = `rgba(40,20,10,${rnd(0.18, 0.34)})`;
    c.lineWidth = rnd(0.8, 1.8) * k;
    c.beginPath(); c.moveTo(fx0, fy0); c.lineTo(fx0 + Math.cos(b) * L, fy0 + Math.sin(b) * L); c.stroke();
    c.strokeStyle = `rgba(255,255,255,${rnd(0.25, 0.45)})`;
    c.beginPath(); c.moveTo(fx0 + 1.4 * k, fy0 + 1.4 * k); c.lineTo(fx0 + Math.cos(b) * L + 1.4 * k, fy0 + Math.sin(b) * L + 1.4 * k); c.stroke();
  }
  // round, like a ball: lit top left, in shadow bottom right
  const g = c.createRadialGradient(B * 0.36, B * 0.32, B * 0.05, cx, cy, r * 1.08);
  g.addColorStop(0, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.55, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(40,20,10,0.42)');
  c.fillStyle = g;
  c.fillRect(0, 0, B, B);
  c.restore();
  c.strokeStyle = 'rgba(60,30,15,0.25)';
  c.lineWidth = 1.2 * k;
  c.stroke(path);
  return { canvas: cv, B };
}

// a handful of bubble wrap scrunched into a ball: clear, lumpy, full of little domes
export function makeBubbleBall(R, k) {
  const B = Math.ceil(R * 2 + 8 * k);
  const cv = document.createElement('canvas');
  cv.width = cv.height = B;
  const c = cv.getContext('2d');
  const path = new Path2D();
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * TAU, rr = R * rnd(0.8, 1);
    i ? path.lineTo(B / 2 + Math.cos(a) * rr, B / 2 + Math.sin(a) * rr) : path.moveTo(B / 2 + Math.cos(a) * rr, B / 2 + Math.sin(a) * rr);
  }
  path.closePath();
  c.fillStyle = 'rgba(235,240,245,0.55)';
  c.fill(path);
  c.save();
  c.clip(path);
  for (let i = 0; i < 26; i++) {
    const a = rnd(0, TAU), d = R * Math.sqrt(rnd(0, 1)) * 0.9, x = B / 2 + Math.cos(a) * d, y = B / 2 + Math.sin(a) * d, r = rnd(5, 10) * k;
    c.strokeStyle = 'rgba(120,130,140,0.35)';
    c.lineWidth = 1.2 * k;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.28, 0, TAU); c.fill();
  }
  for (let i = 0; i < 8; i++) {
    c.strokeStyle = 'rgba(255,255,255,0.6)';
    c.lineWidth = 2 * k;
    c.beginPath();
    const a = rnd(0, TAU);
    c.moveTo(B / 2 + Math.cos(a) * R * 0.2, B / 2 + Math.sin(a) * R * 0.2);
    c.lineTo(B / 2 + Math.cos(a + 0.4) * R * 0.85, B / 2 + Math.sin(a + 0.4) * R * 0.85);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(150,160,170,0.6)';
  c.lineWidth = 1.5 * k;
  c.stroke(path);
  return { canvas: cv, B };
}

export class FX {
  constructor() {
    this.scraps = [];
    this.held = new Map();
    this.confetti = [];
    this.wisps = [];
    this.marks = [];
    this.pops = [];
    this.tada = null;
  }
  resize(W, H) {
    this.W = W;
    this.H = H;
    this.k = Math.min(W, H) / 1080;
    this.scraps = [];
    this.held.clear();
    this.confetti = [];
    this.wisps = [];
    this.marks = [];
  }

  // ---- scraps ----
  // pick a scrap up: it follows the hand (id) until it's let go
  hold(id, sprite, hx, hy) {
    this.held.set(id, { ...sprite, x: sprite.cx, y: sprite.cy, ox: sprite.cx - hx, oy: sprite.cy - hy, rot: 0, vx: 0, vy: 0, lift: 0, flip: 0, hx, hy, t: 0 });
  }
  // scrunch the scrap you're holding into a ball
  crumple(id) {
    const s = this.held.get(id);
    if (!s || s.ball) return false;
    s.ball = makeBall(s, this.k, this.paper);
    s.crumpleT = 0;
    s.ox *= 0.3;
    s.oy *= 0.3;
    return true;
  }
  moveHeld(id, hx, hy, dt) {
    const s = this.held.get(id);
    if (!s) return;
    const tx = hx + s.ox * 0.85, ty = hy + s.oy * 0.85;
    const nx = s.x + (tx - s.x) * Math.min(1, dt * 18), ny = s.y + (ty - s.y) * Math.min(1, dt * 18);
    s.vx = (nx - s.x) / Math.max(dt, 1e-3);
    s.vy = (ny - s.y) / Math.max(dt, 1e-3);
    s.rot += (clamp(s.vx / (2500 * this.k), -0.4, 0.4) - s.rot) * Math.min(1, dt * 6);
    s.x = nx;
    s.y = ny;
  }
  // let go: a flat scrap flutters down; a ball is tossed the way your hand was going
  drop(id, v = null) {
    const s = this.held.get(id);
    if (!s) return null;
    this.held.delete(id);
    if (s.ball) {
      // a toss, not a cannon: the hand's speed, capped so the ball stays on screen a while
      let vx = (v?.x ?? s.vx) * 0.9, vy = (v?.y ?? s.vy) * 0.9;
      const sp = Math.hypot(vx, vy), cap = 1500 * this.k;
      if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
      vy -= 420 * this.k;
      this.scraps.push({ ...s, vx, vy, vr: rnd(-6, 6) + vx / (300 * this.k), flip: 0, vf: 0, t: 0, bounces: 0 });
      return s;
    }
    this.fall(s, s.vx * 0.6, s.vy * 0.6);
    return s;
  }
  dropAll() { for (const id of [...this.held.keys()]) this.drop(id); }
  // a ball you're already holding (a scrunched handful of bubble wrap)
  holdBall(id, ball, hx, hy) {
    this.held.set(id, { front: ball.canvas, back: ball.canvas, w: ball.B, h: ball.B, cx: hx, cy: hy, ball, crumpleT: 1, x: hx, y: hy, ox: 0, oy: 0, rot: 0, vx: 0, vy: 0, flip: 0, t: 0 });
  }
  fall(sprite, vx = rnd(-120, 120) * this.k, vy = rnd(-260, -60) * this.k) {
    this.scraps.push({ ...sprite, x: sprite.x ?? sprite.cx, y: sprite.y ?? sprite.cy, vx, vy, rot: sprite.rot ?? 0, vr: rnd(-3, 3), flip: rnd(0, TAU), vf: rnd(2.5, 6) * (Math.random() < 0.5 ? -1 : 1), sway: rnd(0, TAU), t: 0, lift: 0 });
    if (this.scraps.length > 70) this.scraps.shift();
  }

  // ---- confetti, the ta-da ----
  burst(x, y, n = 160, spread = 1) {
    const cols = ['#c42430', '#f6ecd9', '#d9a441', '#2e5a46', '#e8828a', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const a = rnd(-Math.PI * 0.95, -Math.PI * 0.05), sp = rnd(500, 1500) * this.k * spread;
      this.confetti.push({
        x: x + rnd(-40, 40) * this.k, y: y + rnd(-20, 20) * this.k, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        c: cols[i % cols.length], w: rnd(7, 13) * this.k, h: rnd(12, 22) * this.k, round: Math.random() < 0.25,
        rot: rnd(0, TAU), vr: rnd(-8, 8), flip: rnd(0, TAU), vf: rnd(6, 14), t: 0,
      });
    }
  }
  tadaText(x, y) { this.tada = { x, y, t: 0 }; }

  // ---- tissue: wisps that float away when you blow ----
  wisp(x, y, dirX, dirY) {
    const pts = [];
    const n = 9, R = rnd(30, 70) * this.k;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; pts.push([Math.cos(a) * R * rnd(0.55, 1.15), Math.sin(a) * R * rnd(0.55, 1.15)]); }
    this.wisps.push({ x, y, vx: dirX * rnd(200, 520) * this.k + rnd(-80, 80) * this.k, vy: dirY * rnd(200, 520) * this.k - rnd(40, 160) * this.k, pts, rot: rnd(0, TAU), vr: rnd(-2, 2), t: 0, life: rnd(1.6, 2.6), R });
    if (this.wisps.length > 60) this.wisps.shift();
  }

  // ---- "?" when you shake it, "pop!" now and then when you pop the bubble wrap ----
  mark(x, y, ch = null, s = null, spread = 1) {
    this.marks.push({ x: x + rnd(-1, 1) * 160 * this.k * spread, y: y + rnd(-1, 1) * 110 * this.k * spread, t: 0, rot: rnd(-0.4, 0.4), s: s ?? rnd(0.8, 1.25), ch: ch ?? (Math.random() < 0.75 ? '?' : '!') });
    if (this.marks.length > 10) this.marks.shift();
  }
  // a popped bubble: a few little lines burst out of it
  popBurst(x, y) {
    this.pops.push({ x, y, t: 0, a: rnd(0, TAU) });
    if (this.pops.length > 80) this.pops.shift();
  }

  update(dt) {
    const g = 1500 * this.k;
    for (const s of this.held.values()) if (s.ball) s.crumpleT += dt;
    for (const s of this.scraps) {
      if (s.ball) { // a paper ball: it arcs, and bounces off the bottom once or twice
        s.t += dt;
        s.crumpleT = (s.crumpleT ?? 1) + dt;
        s.vy += g * dt;
        s.vx *= Math.exp(-dt * 0.4);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vr * dt;
        const floor = this.H - s.ball.B * 0.45;
        if (s.y > floor && s.vy > 0 && s.bounces < 2) { s.y = floor; s.vy *= -0.42; s.vx *= 0.8; s.bounces++; this.onBounce?.(s); }
        continue;
      }
      s.t += dt;
      s.vy += g * 0.55 * dt;
      s.vx *= Math.exp(-dt * 1.6);
      s.vy *= Math.exp(-dt * 1.9); // paper falls slowly, fluttering
      s.x += (s.vx + Math.sin(s.t * 3.2 + s.sway) * 140 * this.k) * dt;
      s.y += s.vy * dt;
      s.rot += s.vr * dt;
      s.flip += s.vf * dt;
    }
    this.scraps = this.scraps.filter((s) => s.y - Math.max(s.w, s.h) < this.H + 40 && s.x > -400 * this.k && s.x < this.W + 400 * this.k);
    for (const p of this.confetti) {
      p.t += dt;
      p.vy += g * 0.5 * dt;
      p.vx *= Math.exp(-dt * 2.4);
      p.vy *= Math.exp(-dt * 2.0);
      p.x += (p.vx + Math.sin(p.t * 5 + p.flip) * 40 * this.k) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
    }
    this.confetti = this.confetti.filter((p) => p.y < this.H + 40 && p.t < 9);
    for (const w of this.wisps) {
      w.t += dt;
      w.vx *= Math.exp(-dt * 1.3);
      w.vy = w.vy * Math.exp(-dt * 1.3) - 30 * this.k * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.rot += w.vr * dt;
    }
    this.wisps = this.wisps.filter((w) => w.t < w.life);
    for (const m of this.marks) m.t += dt;
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < 0.28);
    this.marks = this.marks.filter((m) => m.t < 1.1);
    if (this.tada) { this.tada.t += dt; if (this.tada.t > 3.2) this.tada = null; }
  }

  drawScrap(c, s, held) {
    if (s.ball) {
      const p = clamp((s.crumpleT ?? 1) / 0.28);
      const B = s.ball.B;
      c.save();
      c.translate(s.x, s.y);
      c.rotate(s.rot);
      c.shadowColor = 'rgba(30,15,5,0.35)';
      c.shadowBlur = (held ? 18 : 10) * this.k;
      c.shadowOffsetY = (held ? 12 : 6) * this.k;
      if (p < 0.45) { // squashing down into the ball (solid, no fading)
        const q = p / 0.45;
        const sc = 1 - 0.5 * q;
        c.scale(sc * (1 + 0.15 * Math.sin(q * 9)), sc);
        c.drawImage(s.front, -s.w / 2, -s.h / 2);
        c.restore();
        return;
      }
      const bs = (0.75 + 0.25 * p) * (held ? 1.05 : 1);
      c.scale(bs, bs);
      c.drawImage(s.ball.canvas, -B / 2, -B / 2);
      c.restore();
      return;
    }
    const fl = Math.cos(s.flip ?? 0);
    c.save();
    c.translate(s.x, s.y);
    c.rotate(s.rot);
    c.scale((held ? 1.06 : 1) * Math.max(0.06, Math.abs(fl)), held ? 1.06 : 1);
    c.shadowColor = 'rgba(30,15,5,0.35)';
    c.shadowBlur = (held ? 22 : 10) * this.k;
    c.shadowOffsetY = (held ? 16 : 6) * this.k;
    c.drawImage(fl >= 0 ? s.front : s.back, -s.w / 2, -s.h / 2);
    c.restore();
  }

  draw(c) {
    const k = this.k;
    for (const w of this.wisps) {
      const a = clamp(1 - w.t / w.life) * 0.8;
      c.save();
      c.translate(w.x, w.y);
      c.rotate(w.rot);
      c.globalAlpha = a;
      c.fillStyle = 'rgba(255,252,248,0.85)';
      c.strokeStyle = 'rgba(200,190,180,0.5)';
      c.lineWidth = 1.2 * k;
      c.beginPath();
      w.pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fill();
      c.beginPath();
      c.moveTo(w.pts[0][0] * 0.6, w.pts[0][1] * 0.6);
      c.lineTo(w.pts[4][0] * 0.5, w.pts[4][1] * 0.5);
      c.moveTo(w.pts[2][0] * 0.5, w.pts[2][1] * 0.5);
      c.lineTo(w.pts[6][0] * 0.6, w.pts[6][1] * 0.6);
      c.stroke();
      c.restore();
    }
    for (const s of this.scraps) this.drawScrap(c, s, false);
    for (const s of this.held.values()) this.drawScrap(c, s, true);
    for (const p of this.confetti) {
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      const fs = Math.cos(p.flip);
      c.scale(1, Math.max(0.08, Math.abs(fs)));
      c.fillStyle = p.c;
      if (p.round) { c.beginPath(); c.arc(0, 0, p.w * 0.6, 0, TAU); c.fill(); }
      else c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      if (fs < 0) { c.fillStyle = 'rgba(0,0,0,0.12)'; p.round ? c.fill() : c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      c.restore();
    }
    for (const p of this.pops) {
      const t = p.t / 0.28;
      c.save();
      c.strokeStyle = `rgba(255,255,255,${0.95 * (1 - t)})`;
      c.lineWidth = 2.6 * k;
      c.lineCap = 'round';
      c.shadowColor = 'rgba(40,20,10,0.35)';
      c.shadowBlur = 3 * k;
      for (let i = 0; i < 6; i++) {
        const a = p.a + (i / 6) * TAU, r0 = (10 + t * 22) * k, r1 = r0 + (8 - t * 5) * k;
        c.beginPath();
        c.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0);
        c.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1);
        c.stroke();
      }
      c.restore();
    }
    for (const m of this.marks) {
      const t = m.t / 1.1;
      c.save();
      c.translate(m.x, m.y - t * 40 * k);
      c.rotate(m.rot);
      const sc = m.s * (t < 0.2 ? 0.5 + t * 2.5 : 1);
      c.scale(sc, sc);
      c.globalAlpha = clamp((1 - t) * 2);
      c.font = F.hand((m.ch.length > 1 ? 64 : 92) * k, 700);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineWidth = 8 * k;
      c.strokeStyle = 'rgba(255,250,240,0.9)';
      c.strokeText(m.ch, 0, 0);
      c.fillStyle = '#c3303a';
      c.fillText(m.ch, 0, 0);
      c.restore();
    }
    if (this.tada) this.drawTada(c);
  }

  // "ta-da!" in brush script: white with a red offset shadow, written on left to right
  drawTada(c) {
    const { t } = this.tada;
    const k = this.k;
    const size = 250 * k;
    c.save();
    c.font = F.brush(size);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const text = 'ta-da!';
    const w = c.measureText(text).width;
    // always the whole word on screen
    const x = clamp(this.tada.x, w / 2 + 30 * k, this.W - w / 2 - 30 * k), y = this.tada.y;
    const reveal = clamp(t / 0.6);
    c.globalAlpha = clamp((3.2 - t) / 0.5);
    c.beginPath();
    c.rect(x - w / 2 - 40 * k, y - size, (w + 80 * k) * reveal, size * 2);
    c.clip();
    c.translate(x, y);
    c.rotate(-0.08);
    c.scale(1 + 0.06 * Math.sin(clamp(t / 0.5) * Math.PI), 1 + 0.06 * Math.sin(clamp(t / 0.5) * Math.PI));
    c.lineJoin = 'round';
    // a red offset shadow, then thick white brush strokes on top
    c.fillStyle = c.strokeStyle = '#c3303a';
    c.lineWidth = 7 * k;
    for (let i = 0; i < 4; i++) { c.strokeText(text, 6 * k + i * 0.8 * k, 7 * k + i * 0.8 * k); c.fillText(text, 6 * k + i * 0.8 * k, 7 * k + i * 0.8 * k); }
    c.fillStyle = c.strokeStyle = '#fffaf2';
    c.lineWidth = 6 * k;
    c.strokeText(text, 0, 0);
    c.fillText(text, 0, 0);
    c.restore();
  }
}
