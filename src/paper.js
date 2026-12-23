// The wrapping paper: printed papers (hand-drawn doodles), the crinkle under them,
// and the masks that say where the paper and the tissue still are.

import { drawPrint } from './prints.js';
import { F } from './fonts.js';

const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// A seeded random, so a paper looks the same every time it's drawn.
export function seeded(seed = 1) {
  let s = seed >>> 0 || 1;
  return (a = 0, b = 1) => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return a + (s / 4294967296) * (b - a);
  };
}

// the papers, one after the other each time you wrap yourself up again (?paper=id to
// start on one): Stella's three reference papers (illustrated prints). The original
// doodle, red and kraft papers were dropped on 2026-12-17 (she didn't like them); the
// doodle drawing below is only a fallback now.
export const PAPERS = [
  {
    id: 'christmas', print: 'christmas', bg: '#fbf2e4', ink: '#c42430', grain: 0.035,
    ribbon: { kind: 'gingham', base: '#c42430', dark: '#7a1219', light: '#f7d8d2' },
    sticker: ['nice list', 'certified'], stickerInk: '#c42430', stickerBg: '#fffaf0',
    tagFront: 'to: you', tagBack: 'from: me',
  },
  {
    id: 'cherries', print: 'cherries', bg: '#f8efe3', ink: '#b4566f', grain: 0.035,
    ribbon: { kind: 'satin', base: '#efa1b2', dark: '#b4566f', light: '#ffe6ec' },
    sticker: ['handle', 'with love'], stickerInk: '#b4566f', stickerBg: '#fff8f4',
    tagFront: 'to: you', tagBack: 'from: me',
  },
  {
    id: 'nordic', print: 'nordic', bg: '#3b5c2c', ink: '#ece2c2', grain: 0.05,
    ribbon: { kind: 'organza', base: '#4f7d35', dark: '#1f3a17', light: '#c2dca2', edge: '#d9b95c', edgeW: 0.06 },
    sticker: ['no peeking', '♡'], stickerInk: '#3b5c2c', stickerBg: '#fbf4e6',
    tagFront: 'to: you', tagBack: 'from: me',
  },
];

// ---- the hand-drawn doodles ------------------------------------------------------

// a wobbly pen line through points: slight jitter, round ends, like a fine marker
function pen(c, pts, w, r, closed = false) {
  if (pts.length < 2) return;
  const jit = w * 0.35; // about a third of the line's width: a steady hand, not a scribble
  const j = pts.map(([x, y]) => [x + r(-jit, jit), y + r(-jit, jit)]);
  c.lineWidth = w * r(0.85, 1.12);
  c.beginPath();
  c.moveTo(j[0][0], j[0][1]);
  for (let i = 1; i < j.length - 1; i++) {
    const mx = (j[i][0] + j[i + 1][0]) / 2, my = (j[i][1] + j[i + 1][1]) / 2;
    c.quadraticCurveTo(j[i][0], j[i][1], mx, my);
  }
  const last = j[j.length - 1];
  if (closed) { c.quadraticCurveTo(last[0], last[1], (last[0] + j[0][0]) / 2, (last[1] + j[0][1]) / 2); c.lineTo(j[0][0] + r(-jit, jit), j[0][1] + r(-jit, jit)); }
  else c.lineTo(last[0], last[1]);
  c.stroke();
}
const circlePts = (rx, ry = rx, n = 18, a0 = 0, cx = 0, cy = 0) => Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + (i / n) * TAU) * rx, cy + Math.sin(a0 + (i / n) * TAU) * ry]);

// each doodle is drawn around (0, 0), about 1 unit across (scaled by the caller)
const DOODLES = {
  star(c, w, r) {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * TAU;
      const rr = i % 2 ? 0.2 : 0.48 * r(0.92, 1.05);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    pen(c, pts, w, r);
  },
  flake(c, w, r) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.1;
      const ca = Math.cos(a), sa = Math.sin(a);
      pen(c, [[0, 0], [ca * 0.25, sa * 0.25], [ca * 0.46, sa * 0.46]], w, r);
      const bx = ca * 0.27, by = sa * 0.27;
      for (const s of [-1, 1]) {
        const b = a + s * 0.75;
        pen(c, [[bx, by], [bx + Math.cos(b) * 0.13, by + Math.sin(b) * 0.13]], w, r);
      }
    }
  },
  holly(c, w, r, ink) {
    for (const s of [-1, 1]) {
      // a spiky leaf going out to the side
      const pts = [];
      const n = 7;
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([s * (0.05 + t * 0.48), -0.02 - Math.sin(t * Math.PI) * (i % 2 ? 0.2 : 0.13) - t * 0.08]); }
      for (let i = n; i >= 0; i--) { const t = i / n; pts.push([s * (0.05 + t * 0.48), 0.02 + Math.sin(t * Math.PI) * (i % 2 ? 0.16 : 0.09) - t * 0.08]); }
      pen(c, pts, w, r, true);
      pen(c, [[s * 0.06, 0], [s * 0.42, -0.07]], w * 0.8, r);
    }
    c.save();
    c.fillStyle = ink;
    for (const [x, y] of [[-0.06, 0.1], [0.07, 0.12], [0, 0.22]]) { c.beginPath(); c.arc(x, y, 0.065, 0, TAU); c.fill(); }
    c.restore();
  },
  tree(c, w, r) {
    pen(c, [[0, -0.48], [-0.2, -0.18], [-0.1, -0.2], [-0.3, 0.12], [-0.14, 0.1], [-0.36, 0.38], [0.36, 0.38], [0.14, 0.1], [0.3, 0.12], [0.1, -0.2], [0.2, -0.18], [0, -0.48]], w, r);
    pen(c, [[-0.05, 0.38], [-0.05, 0.5], [0.05, 0.5], [0.05, 0.38]], w, r);
    for (const [x, y] of [[-0.06, -0.08], [0.1, 0.06], [-0.14, 0.24], [0.16, 0.28]]) pen(c, circlePts(0.025, 0.025, 6, 0, x, y), w * 0.9, r);
  },
  cane(c, w, r) {
    const pts = [[0.12, 0.48], [0.12, -0.18]];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push([-0.04 + Math.cos(a) * 0.16, -0.18 - Math.sin(a) * 0.2]); }
    pts.push([-0.2, -0.04]);
    pen(c, pts, w, r);
    const inner = [[-0.06, 0.48], [-0.06, -0.18]];
    pen(c, [[0.12, 0.48], [-0.06, 0.48]], w, r);
    pen(c, inner, w, r);
    for (let y = 0.38; y > -0.14; y -= 0.13) pen(c, [[-0.06, y + 0.06], [0.12, y - 0.04]], w * 0.85, r);
  },
  mitten(c, w, r) {
    pen(c, [[-0.18, 0.28], [-0.2, -0.12], [-0.18, -0.34], [0, -0.44], [0.18, -0.34], [0.22, -0.06], [0.3, -0.12], [0.38, -0.04], [0.26, 0.1], [0.2, 0.28]], w, r);
    pen(c, [[-0.22, 0.28], [0.24, 0.28], [0.24, 0.44], [-0.22, 0.44], [-0.22, 0.28]], w, r);
    pen(c, [[-0.12, -0.1], [-0.04, -0.02], [0.04, -0.1], [0.12, -0.02]], w * 0.8, r);
  },
  heart(c, w, r) {
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) * TAU;
      pts.push([0.026 * 16 * Math.pow(Math.sin(t), 3), -0.026 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
    }
    pen(c, pts, w, r);
  },
  bauble(c, w, r) {
    pen(c, circlePts(0.3, 0.3, 22, r(0, 1), 0, 0.08), w, r);
    pen(c, [[-0.08, -0.22], [-0.08, -0.3], [0.08, -0.3], [0.08, -0.22]], w, r);
    pen(c, [[0, -0.3], [-0.04, -0.38], [0, -0.44], [0.05, -0.38]], w * 0.8, r);
    pen(c, [[-0.29, 0.02], [-0.1, 0.06], [0.1, 0.02], [0.29, 0.06]], w * 0.85, r);
    pen(c, [[-0.26, 0.2], [-0.1, 0.16], [0.08, 0.2], [0.26, 0.16]], w * 0.85, r);
  },
  gift(c, w, r) {
    pen(c, [[-0.3, -0.08], [0.3, -0.08], [0.3, 0.36], [-0.3, 0.36], [-0.3, -0.08]], w, r);
    pen(c, [[0, -0.08], [0, 0.36]], w, r);
    pen(c, [[0, -0.1], [-0.18, -0.3], [-0.24, -0.16], [0, -0.1], [0.18, -0.3], [0.24, -0.16], [0, -0.1]], w, r);
  },
  sprig(c, w, r) {
    pen(c, [[-0.4, 0.3], [-0.1, 0.05], [0.2, -0.2], [0.42, -0.36]], w, r);
    for (let i = 0; i < 6; i++) {
      const t = 0.12 + i * 0.14;
      const x = -0.4 + t * 0.82, y = 0.3 - t * 0.66;
      for (const s of [-1, 1]) pen(c, [[x, y], [x + s * 0.12 + 0.06, y + s * 0.1 - 0.06]], w * 0.85, r);
    }
  },
  twinkle(c, w, r) {
    pen(c, [[0, -0.26], [0, 0.26]], w, r);
    pen(c, [[-0.26, 0], [0.26, 0]], w, r);
    pen(c, [[-0.1, -0.1], [0.1, 0.1]], w * 0.7, r);
    pen(c, [[0.1, -0.1], [-0.1, 0.1]], w * 0.7, r);
  },
};
const BIG = ['star', 'flake', 'holly', 'tree', 'cane', 'mitten', 'heart', 'bauble', 'gift', 'sprig'];

// a full-stage sheet of printed paper (the pattern scales with the shorter side)
export function makePaper(spec, W, H, seed = 7) {
  const r = seeded(seed);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  const k = Math.min(W, H) / 1080;
  c.fillStyle = spec.bg;
  c.fillRect(0, 0, W, H);

  // paper grain: soft blotches and fine fibres
  for (let i = 0; i < (W * H) / 900; i++) {
    const light = r() < 0.5;
    c.fillStyle = light ? `rgba(255,255,255,${spec.grain * r(0.2, 0.7)})` : `rgba(60,30,10,${spec.grain * r(0.2, 0.7)})`;
    const x = r(0, W), y = r(0, H);
    if (spec.id === 'kraft' && r() < 0.5) {
      c.fillRect(x, y, r(4, 16) * k, r(0.6, 1.4) * k); // kraft has long fibres
    } else c.fillRect(x, y, r(1, 2.6) * k, r(1, 2.6) * k);
  }

  if (drawPrint(c, spec, W, H, k, r)) return cv;

  c.strokeStyle = spec.ink;
  c.lineCap = c.lineJoin = 'round';
  if (spec.id === 'green') {
    // little cream stars and dots in a loose grid, with a fine stripe
    c.globalAlpha = 0.16;
    c.lineWidth = 2 * k;
    for (let x = 0; x < W + 60; x += 46 * k) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    c.globalAlpha = 1;
  }

  // doodles on a jittered grid, with little dots and twinkles between them
  const cell = (spec.id === 'green' ? 120 : 150) * k;
  const cols = Math.ceil(W / cell) + 1, rows = Math.ceil(H / cell) + 1;
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x = (gx + (gy % 2) * 0.5 + r(-0.18, 0.18)) * cell;
      const y = (gy + r(-0.18, 0.18)) * cell;
      const kind = spec.id === 'green' ? (r() < 0.6 ? 'star' : 'twinkle') : spec.id === 'kraft' ? (r() < 0.55 ? 'flake' : r() < 0.5 ? 'star' : 'twinkle') : BIG[Math.floor(r(0, BIG.length))];
      const size = (spec.id === 'green' ? 46 : 74) * k * r(0.85, 1.15);
      c.save();
      c.translate(x, y);
      c.rotate(r(-0.45, 0.45));
      c.scale(size, size);
      c.strokeStyle = spec.ink;
      DOODLES[kind](c, (2.6 * k) / size, r, spec.ink);
      c.restore();
      // fillers
      for (let i = 0; i < 2; i++) {
        const fx = x + cell * r(0.3, 0.7), fy = y + cell * r(0.25, 0.75);
        c.save();
        c.fillStyle = spec.ink;
        if (r() < 0.55) { c.beginPath(); c.arc(fx, fy, r(2, 3.4) * k, 0, TAU); c.fill(); }
        else { c.translate(fx, fy); const s = 22 * k; c.scale(s, s); DOODLES.twinkle(c, (2.2 * k) / s, r); }
        c.restore();
      }
    }
  }
  return cv;
}

// A sticker stuck on the paper ("do not open till the 25th"): scalloped edge, handwritten.
export function drawSticker(c, spec, x, y, R, rot = -0.18) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.shadowColor = 'rgba(40,20,10,0.25)';
  c.shadowBlur = R * 0.08;
  c.shadowOffsetY = R * 0.03;
  c.beginPath();
  const n = 22;
  for (let i = 0; i <= n * 4; i++) {
    const a = (i / (n * 4)) * TAU;
    const rr = R * (1 + 0.035 * Math.cos(a * n));
    i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.fillStyle = spec.stickerBg;
  c.fill();
  c.shadowColor = 'transparent';
  c.strokeStyle = spec.stickerInk;
  c.lineWidth = R * 0.035;
  c.beginPath();
  c.arc(0, 0, R * 0.84, 0, TAU);
  c.setLineDash([R * 0.06, R * 0.05]);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = spec.stickerInk;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const [a, b] = spec.sticker;
  c.font = F.hand(R * 0.36);
  c.fillText(a, 0, -R * 0.2);
  c.font = F.hand(R * (b.length > 12 ? 0.27 : 0.34));
  c.fillText(b, 0, R * 0.22);
  c.restore();
}

// the seam where the paper was folded over and taped (the middle, after a rewrap)
export function drawSeam(c, W, H, k, r = Math.random) {
  const x = W / 2;
  const g = c.createLinearGradient(x - 10 * k, 0, x + 14 * k, 0);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.45, 'rgba(40,20,10,0.16)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.32)');
  g.addColorStop(0.6, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(x - 10 * k, 0, 24 * k, H);
  // three bits of clear tape across the seam
  for (const fy of [0.16, 0.52, 0.86]) {
    c.save();
    c.translate(x + r() * 6 * k - 3 * k, H * fy);
    c.rotate((r() - 0.5) * 0.25);
    c.fillStyle = 'rgba(255,255,250,0.32)';
    c.strokeStyle = 'rgba(255,255,255,0.4)';
    c.lineWidth = 1;
    const tw = 70 * k, th = 26 * k;
    c.beginPath();
    c.moveTo(-tw / 2, -th / 2);
    for (let i = 0; i <= 6; i++) c.lineTo(tw / 2 + (i % 2 ? 2 : -1) * k, -th / 2 + (i / 6) * th);
    for (let i = 6; i >= 0; i--) c.lineTo(-tw / 2 + (i % 2 ? -2 : 1) * k, -th / 2 + (i / 6) * th);
    c.fill();
    c.stroke();
    c.restore();
  }
}

// Crinkle height: R = soft folds of the paper, G = sharp creases for the tissue.
export function makeCrinkle(w = 480, h = 270, seed = 3) {
  const r = seeded(seed);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d');
  const img = c.createImageData(w, h);
  const A = new Float32Array(w * h), B = new Float32Array(w * h);
  // paper: a few long soft folds plus low bumps
  for (let i = 0; i < 9; i++) {
    const a = r(0, Math.PI), ca = Math.cos(a), sa = Math.sin(a);
    const off = r(0, w), amp = r(0.15, 0.45), wid = r(28, 70);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = x * ca + y * sa - off;
      A[y * w + x] += amp * Math.exp(-(d * d) / (wid * wid)) * (d > 0 ? 1 : 0.6);
    }
  }
  // tissue: lots of crumpled facets (folded lines in every direction)
  for (let i = 0; i < 46; i++) {
    const a = r(0, Math.PI), ca = Math.cos(a), sa = Math.sin(a);
    const cx = r(0, w), cy = r(0, h), len = r(40, 160), amp = r(0.3, 1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      const along = dx * ca + dy * sa, across = -dx * sa + dy * ca;
      if (Math.abs(along) > len) continue;
      const fall = 1 - Math.abs(along) / len;
      B[y * w + x] += amp * fall * Math.max(0, 1 - Math.abs(across) / 22) * (across > 0 ? 1 : -0.4);
    }
  }
  let ma = 0, mb = 0;
  for (let i = 0; i < A.length; i++) { ma = Math.max(ma, A[i]); mb = Math.max(mb, Math.abs(B[i])); }
  for (let i = 0; i < A.length; i++) {
    img.data[i * 4] = (A[i] / ma) * 255;
    img.data[i * 4 + 1] = (0.5 + (0.5 * B[i]) / mb) * 255;
    img.data[i * 4 + 2] = r(0, 255);
    img.data[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

// ---- where the paper (and the tissue) still is ----------------------------------------

// A mask at half the stage size (alpha 1 = covered), plus a coarse grid of how much is
// left, for "is there paper here?" and "is it all unwrapped yet?".
export class Cover {
  constructor(W, H, scale = 0.5, feather = 24) {
    this.W = W;
    this.H = H;
    this.s = scale;
    this.feather = feather; // stage px: how soft a tear's edge is (the shader makes it jagged)
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(W * scale);
    this.canvas.height = Math.round(H * scale);
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    this.gw = 64;
    this.gh = Math.round((64 * H) / W);
    this.grid = new Float32Array(this.gw * this.gh);
    this.version = 0;
    this.sent = -1;
    this.fill(1);
  }
  fill(v = 1) {
    const c = this.ctx;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (v > 0) { c.fillStyle = `rgba(255,255,255,${v})`; c.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    this.grid.fill(v);
    this.version++;
  }
  // how much is left at a stage point (0..1, from the grid)
  at(x, y) {
    const gx = Math.floor((x / this.W) * this.gw), gy = Math.floor((y / this.H) * this.gh);
    if (gx < 0 || gy < 0 || gx >= this.gw || gy >= this.gh) return 0;
    return this.grid[gy * this.gw + gx];
  }
  // the share of the sheet still covered
  left() {
    let n = 0;
    for (const v of this.grid) n += v > 0.5 ? 1 : 0;
    return n / this.grid.length;
  }
  near(x, y, R) { // is there paper anywhere around here?
    let best = 0;
    for (const [dx, dy] of [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R]]) best = Math.max(best, this.at(x + dx, y + dy));
    return best;
  }
  markGrid(x, y, R, amount = 1) {
    const cw = this.W / this.gw, ch = this.H / this.gh;
    const x0 = Math.max(0, Math.floor((x - R) / cw)), x1 = Math.min(this.gw - 1, Math.floor((x + R) / cw));
    const y0 = Math.max(0, Math.floor((y - R) / ch)), y1 = Math.min(this.gh - 1, Math.floor((y + R) / ch));
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const d = Math.hypot((gx + 0.5) * cw - x, (gy + 0.5) * ch - y);
      if (d < R * 0.85) this.grid[gy * this.gw + gx] = Math.max(0, this.grid[gy * this.gw + gx] - amount);
    }
  }
  // tear a soft-edged line from (x0, y0) to (x1, y1), radius R in stage px
  tear(x0, y0, x1, y1, R, amount = 1) {
    const c = this.ctx, s = this.s, F = this.feather;
    c.globalCompositeOperation = 'destination-out';
    const len = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(2, R * 0.35);
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      const outer = (R + F) * s;
      const g = c.createRadialGradient(x * s, y * s, 0, x * s, y * s, outer);
      g.addColorStop(0, `rgba(0,0,0,${amount})`);
      g.addColorStop(Math.max(0.01, R / (R + F)), `rgba(0,0,0,${amount})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect((x - R - F) * s, (y - R - F) * s, outer * 2, outer * 2);
      this.markGrid(x, y, R + F * 0.5, amount);
    }
    c.globalCompositeOperation = 'source-over';
    this.version++;
  }
  // tear along a whole polyline in one stroke (so overlapping bits don't eat the soft edge)
  tearPath(pts, R, amount = 1) {
    if (!pts.length) return;
    const c = this.ctx, s = this.s;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = 2 * R * s;
    c.strokeStyle = c.shadowColor = `rgba(0,0,0,${amount})`;
    c.shadowBlur = this.feather * s;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
    if (pts.length === 1) c.lineTo(pts[0][0] * s + 0.01, pts[0][1] * s);
    c.stroke();
    c.restore();
    pts.forEach(([x, y], i) => {
      const [px, py] = pts[Math.max(0, i - 1)];
      const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / 12));
      for (let j = 1; j <= n; j++) this.markGrid(px + ((x - px) * j) / n, py + ((y - py) * j) / n, R + this.feather * 0.4, amount);
    });
    this.version++;
  }
  // cut out a polygon (a grabbed scrap), feathered
  cut(poly, blur = 6) {
    const c = this.ctx, s = this.s;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.filter = `blur(${blur * s}px)`;
    c.fillStyle = '#000';
    c.beginPath();
    poly.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
    c.closePath();
    c.fill();
    c.restore();
    // grid: everything inside the polygon
    const cw = this.W / this.gw, ch = this.H / this.gh;
    for (let gy = 0; gy < this.gh; gy++) for (let gx = 0; gx < this.gw; gx++) {
      if (inPoly((gx + 0.5) * cw, (gy + 0.5) * ch, poly)) this.grid[gy * this.gw + gx] = 0;
    }
    this.version++;
  }
  // soft, slow clearing (blowing on the tissue): lowers the cover around a point
  thin(x, y, R, amount) {
    const c = this.ctx, s = this.s;
    c.globalCompositeOperation = 'destination-out';
    const g = c.createRadialGradient(x * s, y * s, 0, x * s, y * s, R * s);
    g.addColorStop(0, `rgba(0,0,0,${amount})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect((x - R) * s, (y - R) * s, R * 2 * s, R * 2 * s);
    c.globalCompositeOperation = 'source-over';
    // the grid follows the same falloff as the gradient
    const cw = this.W / this.gw, ch = this.H / this.gh;
    for (let gy = 0; gy < this.gh; gy++) for (let gx = 0; gx < this.gw; gx++) {
      const d = Math.hypot((gx + 0.5) * cw - x, (gy + 0.5) * ch - y);
      if (d < R) this.grid[gy * this.gw + gx] = Math.max(0, this.grid[gy * this.gw + gx] - amount * (1 - d / R));
    }
    this.version++;
  }
  // the grid cells that still have cover (for crumbling the last bits away)
  cells() {
    const out = [];
    const cw = this.W / this.gw, ch = this.H / this.gh;
    for (let gy = 0; gy < this.gh; gy++) for (let gx = 0; gx < this.gw; gx++) if (this.grid[gy * this.gw + gx] > 0.5) out.push({ x: (gx + 0.5) * cw, y: (gy + 0.5) * ch });
    return out;
  }
}

export function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// a ragged strip from (x0, y0) to (x1, y1), about R either side (a flat-hand rip)
export function ripShape(x0, y0, x1, y1, R) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  const dx = (x1 - x0) / len, dy = (y1 - y0) / len, nx = -dy, ny = dx;
  const n = Math.max(2, Math.ceil(len / (R * 0.5)));
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    left.push([x + nx * R * rnd(0.65, 1.15), y + ny * R * rnd(0.65, 1.15)]);
    right.push([x - nx * R * rnd(0.65, 1.15), y - ny * R * rnd(0.65, 1.15)]);
  }
  const cap = (cx, cy, sx, sy, from) => {
    const out = [];
    for (let i = 1; i < 6; i++) {
      const a = from + (i / 6) * Math.PI, rr = R * rnd(0.6, 1.1);
      out.push([cx + (Math.cos(a) * nx + Math.sin(a) * sx) * rr, cy + (Math.cos(a) * ny + Math.sin(a) * sy) * rr]);
    }
    return out;
  };
  return [...left, ...cap(x1, y1, dx, dy, 0), ...right.reverse(), ...cap(x0, y0, -dx, -dy, 0)];
}

// a jagged blob for a scrap you tear off (stage px)
export function scrapShape(x, y, R, n = 15, stretch = 1.35, ang = rnd(0, Math.PI)) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rnd(-0.12, 0.12);
    const rr = R * rnd(0.62, 1.12) * (i % 2 ? 0.88 : 1);
    const lx = Math.cos(a) * rr * stretch, ly = Math.sin(a) * rr;
    pts.push([x + lx * ca - ly * sa, y + lx * sa + ly * ca]);
  }
  return pts;
}
