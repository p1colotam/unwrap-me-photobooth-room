// A sheet of puffy stickers (all designs drawn here). Each one is domed and glossy with a
// white die-cut edge: its flat art is turned into a height map (rounded at the edges,
// puffed up in the middle) and lit, with a little glitter on some. The sheet slides in
// from the side; pinch a sticker to peel it off, carry it, and let go on your face: it
// sticks right there and moves with you (anywhere else, it sticks to the screen, and back
// on the sheet it goes back in its place). Pinch one on your face to move it again.
// No pinch needed, either: rest a fingertip on a sticker and it peels off onto your finger;
// hold still on your face for a moment and it presses on.

import { F } from './fonts.js';

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

// ---- the designs (drawn in units: about -1..1) ---------------------------------------------

const INK = '#3a2418';
function cuteFace(c, x, y, s = 1) {
  c.fillStyle = 'rgba(240,120,130,0.55)';
  for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(x + sx * 0.27 * s, y + 0.1 * s, 0.09 * s, 0.055 * s, 0, 0, TAU); c.fill(); }
  c.fillStyle = INK;
  for (const sx of [-1, 1]) { c.beginPath(); c.arc(x + sx * 0.15 * s, y - 0.02 * s, 0.05 * s, 0, TAU); c.fill(); }
  c.strokeStyle = INK;
  c.lineWidth = 0.035 * s;
  c.beginPath(); c.arc(x, y + 0.06 * s, 0.065 * s, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
}
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function star5(c, x, y, R, r = R * 0.48, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i <= 10; i++) { const a = rot + (i * TAU) / 10, rr2 = i % 2 ? r : R; i ? c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2) : c.moveTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  c.closePath();
}
function miniBow(c, x, y, s, col) {
  c.fillStyle = col;
  for (const sx of [-1, 1]) { c.beginPath(); c.ellipse(x + sx * 0.13 * s, y, 0.14 * s, 0.08 * s, sx * 0.35, 0, TAU); c.fill(); }
  c.beginPath(); c.moveTo(x - 0.03 * s, y); c.lineTo(x - 0.12 * s, y + 0.2 * s); c.lineTo(x - 0.02 * s, y + 0.17 * s); c.fill();
  c.beginPath(); c.moveTo(x + 0.03 * s, y); c.lineTo(x + 0.12 * s, y + 0.2 * s); c.lineTo(x + 0.02 * s, y + 0.17 * s); c.fill();
  c.beginPath(); c.arc(x, y, 0.05 * s, 0, TAU); c.fill();
}

const DESIGNS = [
  {
    id: 'gingerbread',
    draw(c) {
      c.fillStyle = c.strokeStyle = '#c8803f';
      c.beginPath(); c.arc(0, -0.52, 0.36, 0, TAU); c.fill();
      rr(c, -0.36, -0.24, 0.72, 0.78, 0.3); c.fill();
      c.lineWidth = 0.3;
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(s * 0.28, -0.1); c.lineTo(s * 0.76, -0.24); c.stroke();
        c.beginPath(); c.moveTo(s * 0.18, 0.42); c.lineTo(s * 0.36, 0.86); c.stroke();
      }
      c.strokeStyle = '#fffaf2';
      c.lineWidth = 0.05;
      for (const s of [-1, 1]) {
        c.beginPath(); c.moveTo(s * 0.68, -0.36); c.lineTo(s * 0.62, -0.3); c.lineTo(s * 0.72, -0.22); c.lineTo(s * 0.66, -0.15); c.stroke();
        c.beginPath(); c.moveTo(s * 0.22, 0.8); c.lineTo(s * 0.3, 0.74); c.lineTo(s * 0.36, 0.82); c.lineTo(s * 0.46, 0.76); c.stroke();
      }
      cuteFace(c, 0, -0.52, 1);
      miniBow(c, 0, -0.17, 1, '#d8344a');
      c.fillStyle = '#3f8a52'; c.beginPath(); c.arc(0, 0.08, 0.06, 0, TAU); c.fill();
      c.fillStyle = '#d8344a'; c.beginPath(); c.arc(0, 0.3, 0.06, 0, TAU); c.fill();
    },
  },
  {
    id: 'snowman',
    draw(c) {
      const snow = (x, y, r) => {
        const g = c.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d8e8f4');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      };
      snow(0, 0.38, 0.5);
      snow(0, -0.3, 0.37);
      // a red beanie with a pompom
      c.fillStyle = '#d8434f';
      c.beginPath(); c.moveTo(-0.36, -0.42); c.quadraticCurveTo(-0.34, -0.86, 0, -0.88); c.quadraticCurveTo(0.34, -0.86, 0.36, -0.42); c.closePath(); c.fill();
      c.fillStyle = '#ffffff'; rr(c, -0.4, -0.5, 0.8, 0.13, 0.06); c.fill();
      c.beginPath(); c.arc(0, -0.92, 0.11, 0, TAU); c.fill();
      cuteFace(c, 0, -0.3, 0.92);
      c.fillStyle = '#f08a2c'; c.beginPath(); c.moveTo(-0.02, -0.25); c.lineTo(0.2, -0.21); c.lineTo(-0.02, -0.17); c.closePath(); c.fill();
      // scarf
      c.fillStyle = '#5aa6b8'; rr(c, -0.38, -0.02, 0.76, 0.14, 0.07); c.fill();
      rr(c, 0.12, 0.02, 0.15, 0.4, 0.06); c.fill();
      c.fillStyle = '#d8434f';
      for (const x of [-0.25, -0.05, 0.15]) c.fillRect(x, -0.02, 0.06, 0.14);
      c.fillRect(0.12, 0.2, 0.15, 0.05);
      c.fillStyle = INK;
      for (const y of [0.3, 0.5]) { c.beginPath(); c.arc(-0.04, y, 0.04, 0, TAU); c.fill(); }
    },
  },
  {
    id: 'cane',
    draw(c) {
      const path = () => { c.beginPath(); c.moveTo(0.22, 0.9); c.lineTo(0.22, -0.32); c.arc(-0.12, -0.32, 0.34, 0, Math.PI, true); c.lineTo(-0.46, -0.16); };
      c.lineCap = 'round';
      c.lineWidth = 0.3;
      c.strokeStyle = '#fffaf4'; path(); c.stroke();
      c.strokeStyle = '#d8344a'; c.setLineDash([0.12, 0.13]); path(); c.stroke(); c.setLineDash([]);
      miniBow(c, 0.24, -0.18, 1.3, '#3f8a52');
    },
  },
  {
    id: 'gift',
    glitter: true,
    draw(c) {
      c.fillStyle = '#7db6d6'; rr(c, -0.6, -0.28, 1.2, 1.0, 0.1); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 10; i++) { const x = -0.48 + (i % 4) * 0.32 + ((i / 4) | 0) % 2 * 0.16, y = -0.1 + ((i / 4) | 0) * 0.3; c.beginPath(); c.arc(x, y, 0.04, 0, TAU); c.fill(); }
      c.fillStyle = '#8fc4e0'; rr(c, -0.7, -0.42, 1.4, 0.26, 0.07); c.fill();
      c.fillStyle = '#fbfdff'; c.fillRect(-0.1, -0.42, 0.2, 1.14);
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.23, -0.6, 0.25, 0.14, s * 0.35, 0, TAU); c.fill(); }
      c.beginPath(); c.arc(0, -0.52, 0.09, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(120,170,200,0.7)'; c.lineWidth = 0.03;
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 0.23, -0.6, 0.12, 0.05, s * 0.35, 0, TAU); c.stroke(); }
    },
  },
  {
    id: 'tree',
    draw(c) {
      c.fillStyle = '#8a5a34'; c.fillRect(-0.1, 0.66, 0.2, 0.24);
      const tier = (y0, y1, w) => {
        c.fillStyle = '#4f9a6a';
        c.beginPath(); c.moveTo(0, y0); c.quadraticCurveTo(w * 0.3, (y0 + y1) / 2, w, y1); c.quadraticCurveTo(0, y1 + 0.08, -w, y1); c.quadraticCurveTo(-w * 0.3, (y0 + y1) / 2, 0, y0); c.fill();
        c.fillStyle = '#ffffff';
        for (let i = 0; i <= 6; i++) { const x = -w + (i / 6) * 2 * w; c.beginPath(); c.arc(x, y1 + 0.01 - Math.abs(x / w) * 0.02, 0.07, 0, TAU); c.fill(); }
      };
      tier(-0.7, -0.12, 0.44);
      tier(-0.36, 0.3, 0.6);
      tier(-0.02, 0.68, 0.76);
      for (const [x, y, col] of [[-0.15, -0.3, '#d8344a'], [0.18, -0.02, '#f2c14e'], [-0.3, 0.2, '#7db6d6'], [0.08, 0.38, '#d8344a'], [0.4, 0.5, '#f2c14e'], [-0.42, 0.55, '#d8344a']]) {
        c.fillStyle = col; c.beginPath(); c.arc(x, y, 0.065, 0, TAU); c.fill();
      }
      c.fillStyle = '#f5c84c'; star5(c, 0, -0.78, 0.2); c.fill();
    },
  },
  {
    id: 'cocoa',
    draw(c) {
      // steam
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.08; c.lineCap = 'round';
      for (const x of [-0.25, 0.05]) { c.beginPath(); c.moveTo(x, -0.5); c.bezierCurveTo(x - 0.12, -0.65, x + 0.12, -0.75, x, -0.92); c.stroke(); }
      c.strokeStyle = '#d23b4b'; c.lineWidth = 0.13; c.beginPath(); c.arc(0.46, 0.18, 0.22, -1.2, 1.2); c.stroke();
      c.fillStyle = '#d23b4b'; rr(c, -0.58, -0.28, 0.98, 0.98, 0.16); c.fill();
      // whipped cream and marshmallows
      c.fillStyle = '#fff7ec';
      for (const [x, y, r] of [[-0.42, -0.32, 0.15], [-0.2, -0.38, 0.18], [0.06, -0.37, 0.17], [0.28, -0.31, 0.14]]) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
      c.fillRect(-0.56, -0.34, 0.94, 0.08);
      c.fillStyle = '#f6c3cf'; rr(c, -0.3, -0.56, 0.14, 0.12, 0.03); c.fill();
      c.fillStyle = '#ffffff'; rr(c, 0.02, -0.55, 0.14, 0.12, 0.03); c.fill();
      // a white heart on the mug
      c.fillStyle = '#fff3f0';
      c.beginPath(); c.moveTo(-0.09, 0.42); c.bezierCurveTo(-0.38, 0.22, -0.26, -0.02, -0.09, 0.12); c.bezierCurveTo(0.08, -0.02, 0.2, 0.22, -0.09, 0.42); c.fill();
    },
  },
  {
    id: 'mitten',
    draw(c) {
      c.fillStyle = '#d94452';
      c.beginPath();
      c.moveTo(-0.42, 0.5); c.lineTo(-0.48, -0.3); c.quadraticCurveTo(-0.46, -0.82, 0.02, -0.84); c.quadraticCurveTo(0.42, -0.82, 0.42, -0.36);
      c.lineTo(0.44, -0.12); c.quadraticCurveTo(0.72, -0.3, 0.78, -0.08); c.quadraticCurveTo(0.8, 0.12, 0.46, 0.3); c.lineTo(0.42, 0.5); c.closePath(); c.fill();
      c.fillStyle = '#ffffff';
      rr(c, -0.52, 0.42, 1.0, 0.36, 0.16); c.fill();
      for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(-0.44 + i * 0.17, 0.78, 0.07, 0, TAU); c.fill(); }
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.05;
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.beginPath(); c.moveTo(-0.03, -0.3); c.lineTo(-0.03 + Math.cos(a) * 0.2, -0.3 + Math.sin(a) * 0.2); c.stroke(); }
    },
  },
  {
    id: 'stocking',
    draw(c) {
      c.fillStyle = '#7cc3b4';
      c.beginPath();
      c.moveTo(-0.34, -0.66); c.lineTo(0.3, -0.66); c.lineTo(0.3, 0.2); c.quadraticCurveTo(0.34, 0.36, 0.58, 0.42); c.quadraticCurveTo(0.84, 0.52, 0.76, 0.76);
      c.quadraticCurveTo(0.66, 0.92, 0.3, 0.88); c.lineTo(-0.08, 0.84); c.quadraticCurveTo(-0.4, 0.8, -0.38, 0.4); c.closePath(); c.fill();
      c.fillStyle = '#fff7ec';
      c.beginPath(); c.moveTo(0.42, 0.88); c.quadraticCurveTo(0.84, 0.92, 0.78, 0.56); c.quadraticCurveTo(0.62, 0.66, 0.42, 0.88); c.fill();
      c.beginPath(); c.moveTo(-0.38, 0.5); c.quadraticCurveTo(-0.38, 0.84, -0.04, 0.85); c.quadraticCurveTo(-0.22, 0.64, -0.38, 0.5); c.fill();
      rr(c, -0.44, -0.86, 0.86, 0.32, 0.12); c.fill();
      c.fillStyle = '#d8344a';
      c.beginPath(); c.moveTo(-0.02, 0.2); c.bezierCurveTo(-0.26, 0.04, -0.16, -0.16, -0.02, -0.04); c.bezierCurveTo(0.12, -0.16, 0.22, 0.04, -0.02, 0.2); c.fill();
    },
  },
  {
    id: 'bauble',
    glitter: true,
    draw(c) {
      c.strokeStyle = '#c9a24a'; c.lineWidth = 0.05; c.beginPath(); c.arc(0, -0.78, 0.1, 0, TAU); c.stroke();
      const g = c.createRadialGradient(-0.2, -0.05, 0.05, 0, 0.14, 0.66);
      g.addColorStop(0, '#f4cf7a'); g.addColorStop(1, '#c98a2e');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0.14, 0.64, 0, TAU); c.fill();
      c.save(); c.beginPath(); c.arc(0, 0.14, 0.64, 0, TAU); c.clip();
      c.strokeStyle = '#fff6e6'; c.lineWidth = 0.06;
      for (const y of [-0.08, 0.36]) { c.beginPath(); for (let i = 0; i <= 12; i++) { const x = -0.7 + i * 0.117; i ? c.lineTo(x, y + (i % 2 ? -0.07 : 0.07)) : c.moveTo(x, y); } c.stroke(); }
      c.fillStyle = '#fff6e6';
      for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(-0.48 + i * 0.24, 0.14, 0.045, 0, TAU); c.fill(); }
      c.restore();
      c.fillStyle = '#d8b05a'; rr(c, -0.17, -0.66, 0.34, 0.18, 0.04); c.fill();
      miniBow(c, 0, -0.6, 1.2, '#d8344a');
    },
  },
  {
    id: 'star',
    glitter: true,
    draw(c) {
      c.fillStyle = '#f5c84c'; c.strokeStyle = '#f5c84c'; c.lineWidth = 0.16; c.lineJoin = 'round';
      star5(c, 0, 0.05, 0.86, 0.44); c.fill(); c.stroke();
      cuteFace(c, 0, 0.08, 1);
    },
  },
  {
    id: 'heart',
    draw(c) {
      const heart = () => { c.beginPath(); c.moveTo(0, 0.78); c.bezierCurveTo(-1.02, 0.12, -0.66, -0.86, 0, -0.36); c.bezierCurveTo(0.66, -0.86, 1.02, 0.12, 0, 0.78); c.closePath(); };
      heart(); c.fillStyle = '#fff8f6'; c.fill();
      c.save(); heart(); c.clip();
      c.fillStyle = 'rgba(214,52,74,0.5)';
      for (let x = -1; x < 1; x += 0.24) c.fillRect(x, -1, 0.12, 2);
      for (let y = -1; y < 1; y += 0.24) c.fillRect(-1, y, 2, 0.12);
      c.restore();
    },
  },
  {
    id: 'cookie',
    glitter: true,
    draw(c) {
      const flake = (R, r) => { c.beginPath(); for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU; const rr2 = R + r * Math.cos(a * 6); i ? c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2) : c.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2); } c.closePath(); };
      flake(0.72, 0.16); c.fillStyle = '#d9a35f'; c.fill();
      flake(0.6, 0.13); c.fillStyle = '#cfe6f3'; c.fill();
      c.strokeStyle = '#ffffff'; c.lineWidth = 0.05;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, ca = Math.cos(a), sa = Math.sin(a);
        c.beginPath(); c.moveTo(0, 0); c.lineTo(ca * 0.5, sa * 0.5); c.stroke();
        for (const s of [-1, 1]) { const b = a + s * 0.7; c.beginPath(); c.moveTo(ca * 0.28, sa * 0.28); c.lineTo(ca * 0.28 + Math.cos(b) * 0.14, sa * 0.28 + Math.sin(b) * 0.14); c.stroke(); }
      }
      c.fillStyle = '#e9eef2';
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52; c.beginPath(); c.arc(Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0.035, 0, TAU); c.fill(); }
    },
  },
];

// ---- making one puffy ----------------------------------------------------------------------

// distance (px) from each inside pixel to the outside, two-pass chamfer
function distance(mask, W, H) {
  const d = new Float32Array(W * H);
  const BIG = 1e6;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? BIG : 0;
  const D2 = Math.SQRT2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!d[i]) continue;
    let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 1); else v = Math.min(v, 1);
    if (y > 0) {
      v = Math.min(v, d[i - W] + 1);
      if (x > 0) v = Math.min(v, d[i - W - 1] + D2);
      if (x < W - 1) v = Math.min(v, d[i - W + 1] + D2);
    } else v = Math.min(v, 1);
    d[i] = v;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x;
    if (!d[i]) continue;
    let v = d[i];
    if (x < W - 1) v = Math.min(v, d[i + 1] + 1);
    if (y < H - 1) {
      v = Math.min(v, d[i + W] + 1);
      if (x < W - 1) v = Math.min(v, d[i + W + 1] + D2);
      if (x > 0) v = Math.min(v, d[i + W - 1] + D2);
    }
    d[i] = v;
  }
  return d;
}
const dome = (d, R) => { const t = 1 - Math.min(d / R, 1); return Math.sqrt(1 - t * t); };

function makePuffy(design, S) {
  const u = S * 0.4; // px per design unit
  const bw = S * 0.055; // the white die-cut edge
  const art = canvas(S, S);
  const a = art.getContext('2d');
  a.translate(S / 2, S / 2);
  a.scale(u, u);
  a.lineCap = a.lineJoin = 'round';
  design.draw(a);
  // the die cut: the art's outline grown outwards, in white
  const cut = canvas(S, S);
  const k = cut.getContext('2d');
  k.drawImage(art, 0, 0);
  for (let i = 0; i < 28; i++) {
    const ang = (i / 28) * TAU;
    for (const r of [bw, bw * 0.55]) k.drawImage(art, Math.cos(ang) * r, Math.sin(ang) * r);
  }
  k.globalCompositeOperation = 'source-in';
  k.fillStyle = '#fffdf9';
  k.fillRect(0, 0, S, S);
  const A = a.getImageData(0, 0, S, S).data;
  const C = k.getImageData(0, 0, S, S).data;
  const N = S * S;
  const mOut = new Uint8Array(N), mArt = new Uint8Array(N);
  for (let i = 0; i < N; i++) { mOut[i] = C[i * 4 + 3] > 127 ? 1 : 0; mArt[i] = A[i * 4 + 3] > 127 ? 1 : 0; }
  const dOut = distance(mOut, S, S), dArt = distance(mArt, S, S);
  // height: a rounded rim at the cut edge, the art puffed up in the middle
  const h = new Float32Array(N);
  const R1 = bw * 1.2, R2 = S * 0.12, R3 = S * 0.3, HS = S * 0.085;
  for (let i = 0; i < N; i++) {
    if (!mOut[i]) continue;
    h[i] = HS * (0.32 * dome(dOut[i], R1) + 0.55 * dome(dArt[i], R2) + 0.25 * Math.min(dArt[i] / R3, 1));
  }
  const out = canvas(S, S);
  const o = out.getContext('2d');
  const img = o.createImageData(S, S);
  const P = img.data;
  const L = [-0.45, -0.6, 0.66], Ln = Math.hypot(...L);
  const l0 = L[0] / Ln, l1 = L[1] / Ln, l2 = L[2] / Ln;
  const hx = l0, hy = l1, hz = l2 + 1, hn = Math.hypot(hx, hy, hz);
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x;
    const ca = C[i * 4 + 3];
    if (!ca) continue;
    const dx = (h[i + 1] - h[i - 1]) / 2, dy = (h[i + S] - h[i - S]) / 2;
    const nl = Math.hypot(dx, dy, 1);
    const nx = -dx / nl, ny = -dy / nl, nz = 1 / nl;
    const ndl = nx * l0 + ny * l1 + nz * l2;
    const diff = clamp(0.5 + 0.6 * ndl, 0.3, 1.15) * (0.86 + 0.14 * nz);
    const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hn);
    const spec = Math.pow(ndh, 80) * 230 + Math.pow(ndh, 14) * 22;
    const aa = A[i * 4 + 3] / 255;
    let r = A[i * 4] * aa + 255 * (1 - aa), g = A[i * 4 + 1] * aa + 253 * (1 - aa), b = A[i * 4 + 2] * aa + 249 * (1 - aa);
    r = r * diff + spec; g = g * diff + spec; b = b * diff + spec;
    if (design.glitter && mArt[i] && Math.random() < 0.02) {
      // a fleck of holographic glitter
      const hue = Math.random() * TAU, s = rnd(70, 140);
      r += s * (0.6 + 0.4 * Math.cos(hue)); g += s * (0.6 + 0.4 * Math.cos(hue + 2.1)); b += s * (0.6 + 0.4 * Math.cos(hue + 4.2));
    }
    P[i * 4] = Math.min(255, r);
    P[i * 4 + 1] = Math.min(255, g);
    P[i * 4 + 2] = Math.min(255, b);
    P[i * 4 + 3] = ca;
  }
  o.putImageData(img, 0, 0);
  // the shiny backing where it was peeled off: just its outline
  const ghost = canvas(S, S);
  const gc = ghost.getContext('2d');
  gc.drawImage(cut, 0, 0);
  gc.globalCompositeOperation = 'source-in';
  gc.fillStyle = 'rgba(250,252,255,0.75)';
  gc.fillRect(0, 0, S, S);
  return { id: design.id, canvas: out, ghost, S };
}

// ---- the sheet -----------------------------------------------------------------------------

const MAX_PLACED = 14;
const SPRITE = 256;

export class Puffy {
  constructor() {
    this.sprites = null;
    this.open = false;
    this.slide = 0; // 0 away .. 1 out
    this.held = new Map(); // hand id -> sticker
    this.placed = [];
    this.loose = [];
    this.everOpened = false;
    this.dwell = new Map(); // hand id -> { key, t }: a fingertip resting on a sticker
    this.tips = new Map(); // hand id -> last fingertip, for how fast it's moving
    this.block = new Map(); // hand id -> { x, y, until }: just put one down, so it can't pick up till it moves away
    this.frAt = 0;
  }
  ready() {
    if (!this.sprites) this.sprites = DESIGNS.map((d) => makePuffy(d, SPRITE));
    return this.sprites;
  }
  resize(W, H) {
    this.W = W;
    this.H = H;
    this.k = Math.min(W, H) / 1080;
    this.slots = [];
    this.layout();
    this.held.clear();
    this.placed = [];
    this.loose = [];
  }
  // how much of each side the window crops off (stage px): keep the sheet inside it
  // bottom: where the buttons start (stage px), so the sheet stays above them
  setSafe(sx, bottom = Infinity) {
    if (Math.abs(sx - (this.safeX ?? 0)) < 1 && Math.abs((bottom - (this.safeBottom ?? Infinity)) || 0) < 1) return;
    this.safeX = sx;
    this.safeBottom = bottom;
    if (this.W) this.layout();
  }
  layout() {
    const { W, H, k } = this, tall = H > W, sx = this.safeX ?? 0;
    // wide: a tall sheet on the left; tall: on a phone your face fills the frame, so it's a
    // short strip across your chest, clear of the buttons
    const cols = tall ? 6 : 3, rows = tall ? 2 : 4;
    const head = (tall ? 62 : 70) * k, pad = 22 * k;
    let cell = (tall ? 152 : 150) * k;
    if (tall) cell = Math.min(cell, (W - sx * 2 - 24 * k - pad * 2) / cols);
    // keep it above the buttons (and, wide, below the top edge with room for its tab)
    const bottom = Math.min(tall ? H * 0.83 : H - 24 * k, (this.safeBottom ?? Infinity) - 14 * k);
    const top = tall ? H * 0.5 : 84 * k;
    if (rows * cell + head + pad * 1.4 > bottom - top) cell = Math.max(90 * k, (bottom - top - head - pad * 1.4) / rows);
    const w = cols * cell + pad * 2, h = rows * cell + head + pad * 1.4;
    // (wide: in from the edge, where hands track well and you can reach it; it sits just above
    // the buttons, so there's no awkward gap under it)
    this.panel = tall ? { x: (W - w) / 2, y: bottom - h, w, h } : { x: Math.max(W * 0.36 - w, sx + 20 * k), y: Math.max(top, bottom - h), w, h };
    this.size = cell * 0.92; // a sticker on the sheet
    const old = this.slots;
    this.slots = [];
    for (let i = 0; i < cols * rows; i++) {
      const c = i % cols, r = Math.floor(i / cols);
      this.slots.push({ i, x: pad + (c + 0.5) * cell, y: head + (r + 0.5) * cell, rot: old[i]?.rot ?? rnd(-0.12, 0.12), peeled: old[i]?.peeled ?? false });
    }
    for (const h2 of this.held.values()) if (h2.slot) h2.slot = this.slots[h2.slot.i];
    for (const p of this.placed) if (p.slot) p.slot = this.slots[p.slot.i];
    this.backing = null;
  }
  toggle(open = !this.open) {
    this.open = open;
    if (open) {
      this.ready();
      this.everOpened = true;
      if (this.slots.every((s) => s.peeled)) for (const s of this.slots) s.peeled = false; // a fresh sheet
    }
    return this.open;
  }
  get visible() { return this.slide > 0.01; }
  // is (x, y) on the sheet? (so pointing at it doesn't tear the paper behind)
  covers(x, y) {
    if (!this.open || this.slide < 0.5) return false;
    const p = this.panel, o = this.offset();
    return x > p.x + o.x && x < p.x + o.x + p.w && y > p.y + o.y - 60 * this.k && y < p.y + o.y + p.h;
  }
  isTouch(id) { return this.held.get(id)?.mode === 'touch'; }
  // is there a sticker stuck on the paper here? (pointing at it doesn't tear under it)
  onPaperAt(x, y) { return this.placed.some((p) => p.onPaper && Math.hypot(x - p.last.x, y - p.last.y) < p.last.size * 0.5); }
  // your face, or (for a few seconds) where it last was: your hand is often in the way
  // when you put a sticker on
  faceNow(face, now) {
    if (face && now - face.at < 700) return this.frame(face);
    return this.fr && now - this.frAt < 4000 ? this.fr : null;
  }
  // the sheet's offset as it slides in or out
  offset() {
    const e = ease(this.slide), tall = this.H > this.W;
    return tall ? { x: 0, y: (1 - e) * (this.H - this.panel.y + 40 * this.k) } : { x: -(1 - e) * (this.panel.x + this.panel.w + 40 * this.k), y: 0 };
  }
  slotAt(s) {
    const o = this.offset();
    return { x: this.panel.x + o.x + s.x, y: this.panel.y + o.y + s.y };
  }

  // face frame: the middle of your eyes, your face's width, its tilt
  frame(face) {
    if (!face) return null;
    return { x: (face.eyeA.x + face.eyeB.x) / 2, y: (face.eyeA.y + face.eyeB.y) / 2, w: face.w, roll: face.roll ?? 0 };
  }
  where(p) {
    if (p.local && this.fr) {
      const f = this.fr, c = Math.cos(f.roll), s = Math.sin(f.roll);
      const lx = p.local.x * f.w, ly = p.local.y * f.w;
      p.last = { x: f.x + lx * c - ly * s, y: f.y + lx * s + ly * c, rot: f.roll + p.local.rot, size: p.local.size * f.w };
    }
    return p.last;
  }

  // the sticker nearest (x, y) you could pinch: hand tracking wobbles, so it's generous
  // (most of a sticker's width either way), and the nearest one wins
  nearest(x, y) {
    let best = null, bd = Infinity;
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const at = this.where(this.placed[i]), d = Math.hypot(x - at.x, y - at.y);
      if (d < Math.max(at.size * 0.8, 60 * this.k) && d < bd) { bd = d; best = { kind: 'placed', i }; }
    }
    if (this.open && this.slide > 0.8) {
      for (const s of this.slots) {
        if (s.peeled) continue;
        const at = this.slotAt(s), d = Math.hypot(x - at.x, y - at.y);
        if (d < this.size * 0.8 && d < bd) { bd = d; best = { kind: 'slot', s }; }
      }
    }
    return best;
  }
  grab(id, x, y, mode = 'pinch', n = this.nearest(x, y)) {
    if (!n) return null;
    if (n.kind === 'placed') {
      const p = this.placed.splice(n.i, 1)[0], at = p.last;
      this.held.set(id, { sp: p.sp, slot: p.slot, x: at.x, y: at.y, rot: at.rot, size: at.size, ox: at.x - x, oy: at.y - y, t: 0, mode, still: 0, lost: 0, back: { ...p } });
      return 'moved';
    }
    const s = n.s, at = this.slotAt(s);
    s.peeled = true;
    this.held.set(id, { sp: this.sprites[s.i % this.sprites.length], slot: s, x: at.x, y: at.y, rot: s.rot, size: this.size, ox: at.x - x, oy: at.y - y, t: 0, mode, still: 0, lost: 0 });
    return 'peeled';
  }

  // fingertips (no pinch): rest one on a sticker and it comes off onto your finger; carry it
  // to your face and hold still and it presses on. hands: [{ id, tip, pinching, pose }].
  // Returns what happened: [{ type: 'grab' | 'stick' | 'back', id, where }]
  touch(hands, dt0, now, face) {
    const ev = [];
    const seen = new Set();
    const k = this.k;
    // real time since last time: with a camera this runs at its frame rate, not the screen's
    const dt = clamp(this.lastTouch ? (now - this.lastTouch) / 1000 : dt0, 0, 0.1);
    this.lastTouch = now;
    for (const h of hands) {
      seen.add(h.id);
      const prev = this.tips.get(h.id);
      const step = prev ? Math.max(dt, 1 / 60) : 1;
      const speed = prev ? Math.hypot(h.tip.x - prev.x, h.tip.y - prev.y) / step : 0;
      this.tips.set(h.id, { x: h.tip.x, y: h.tip.y, speed: prev ? prev.speed + (speed - prev.speed) * Math.min(1, step * 8) : 0 });
      const sp = this.tips.get(h.id).speed;
      const held = this.held.get(h.id);
      if (held) {
        if (held.mode !== 'touch') continue;
        held.lost = 0;
        // it has to leave the sheet first (on a phone your face is right above it)
        if (!held.away && !this.covers(held.x, held.y) && Math.hypot(held.x - (held.fromX ?? held.x), held.y - (held.fromY ?? held.y)) > held.size * 0.6) held.away = true;
        // over your face (eyes to chin, cheek to cheek) and still: pressing it on
        const f = this.faceNow(face, now);
        const onFace = held.away && f && !this.covers(held.x, held.y) && Math.hypot((held.x - f.x) / 1.1, held.y - f.y - f.w * 0.2) < f.w * 0.95;
        // (or anywhere on the wrapping paper, while you're still wrapped: it goes on the present)
        const onPaper = held.away && !this.covers(held.x, held.y) && this.coverAt?.(held.x, held.y) > 0.5;
        if ((onFace || onPaper) && sp < Math.max(260 * k, (f?.w ?? 300) * 0.9)) held.still += dt;
        else held.still = Math.max(0, held.still - dt * 2);
        if (held.still > 0.5) { ev.push({ type: 'stick', id: h.id, where: this.release(h.id, face, now) }); this.dwell.delete(h.id); }
        continue;
      }
      if (h.pinching || h.pose === 'fist' || !this.open && !this.placed.length) { this.dwell.delete(h.id); continue; }
      const b = this.block.get(h.id);
      if (b) {
        if (now < b.until && Math.hypot(h.tip.x - b.x, h.tip.y - b.y) < b.r) { this.dwell.delete(h.id); continue; }
        this.block.delete(h.id);
      }
      // a fingertip resting on a sticker (a little still): a ring fills, then it peels off
      const n = this.nearest(h.tip.x, h.tip.y);
      const key = n ? (n.kind === 'slot' ? n.s : this.placed[n.i]) : null;
      const d = this.dwell.get(h.id);
      if (!key || sp > 650 * k) { this.dwell.delete(h.id); continue; }
      if (!d || d.key !== key) { this.dwell.set(h.id, { key, t: 0 }); continue; }
      d.t += dt;
      if (d.t > 0.45) {
        this.dwell.delete(h.id);
        if (this.grab(h.id, h.tip.x, h.tip.y, 'touch', n)) {
          const g = this.held.get(h.id);
          g.fromX = g.x; g.fromY = g.y;
          ev.push({ type: 'grab', id: h.id });
        }
      }
    }
    // a finger carrying one went out of sight: it goes back where it came from
    for (const [id, s] of this.held) {
      if (s.mode !== 'touch' || seen.has(id)) continue;
      s.lost += dt;
      if (s.lost > 0.8) {
        this.held.delete(id);
        if (s.back) this.placed.push({ ...s.back, t: 1 });
        else if (s.slot) s.slot.peeled = false;
        ev.push({ type: 'back', id });
      }
    }
    for (const id of this.dwell.keys()) if (!seen.has(id)) this.dwell.delete(id);
    for (const id of this.tips.keys()) if (!seen.has(id) && !this.held.has(id)) this.tips.delete(id);
    for (const [id, b] of this.block) if (now > b.until) this.block.delete(id);
    return ev;
  }
  // where your fingers are (not holding anything): the sticker they'd pinch lifts a little
  hover(points) {
    this.hot = new Set();
    for (const p of points) {
      const n = this.nearest(p.x, p.y);
      if (n) this.hot.add(n.kind === 'slot' ? n.s : this.placed[n.i]);
    }
  }
  move(id, x, y, dt) {
    const s = this.held.get(id);
    if (!s) return;
    s.t += dt;
    s.ox *= Math.exp(-dt * 5);
    // it hangs from your fingertips (on a fingertip, it sits just on the tip)
    s.oy += ((s.mode === 'touch' ? s.size * 0.1 : s.size * 0.25) - s.oy) * Math.min(1, dt * 5);
    s.x += (x + s.ox - s.x) * Math.min(1, dt * 22);
    s.y += (y + s.oy - s.y) * Math.min(1, dt * 22);
  }
  // let go: on your face it sticks to you; on the sheet it goes back; anywhere else it
  // sticks to the screen. Returns 'face' | 'sheet' | 'screen'.
  release(id, face, now) {
    const s = this.held.get(id);
    if (!s) return null;
    this.held.delete(id);
    this.block.set(id, { x: s.x, y: s.y, until: now + 3000, r: s.size * 0.9 });
    if (this.open && this.slide > 0.8 && s.slot) {
      const p = this.panel, o = this.offset();
      if (s.x > p.x + o.x && s.x < p.x + o.x + p.w && s.y > p.y + o.y && s.y < p.y + o.y + p.h) { s.slot.peeled = false; return 'sheet'; }
    }
    const fresh = this.faceNow(face, now);
    const placed = { sp: s.sp, slot: s.slot, t: 0, from: { x: s.x, y: s.y, rot: s.rot, size: s.size }, last: { x: s.x, y: s.y, rot: s.rot, size: s.size } };
    let where = 'screen';
    // still wrapped there? then it goes on the present (and comes off with that bit of paper)
    if (this.coverAt && this.coverAt(s.x, s.y) > 0.5) { placed.onPaper = true; where = 'paper'; }
    else if (fresh && Math.hypot(s.x - fresh.x, s.y - fresh.y) < fresh.w * 1.3) {
      // into your face's own frame, so it moves, tilts and scales with you
      const c = Math.cos(-fresh.roll), sn = Math.sin(-fresh.roll);
      const dx = s.x - fresh.x, dy = s.y - fresh.y;
      placed.local = { x: (dx * c - dy * sn) / fresh.w, y: (dx * sn + dy * c) / fresh.w, rot: s.rot - fresh.roll + rnd(-0.15, 0.15), size: 0.42 };
      where = 'face';
    }
    this.placed.push(placed);
    if (this.placed.length > MAX_PLACED) {
      const old = this.placed.shift(), at = old.last;
      this.loose.push({ sp: old.sp, x: at.x, y: at.y, rot: at.rot, size: at.size, vx: rnd(-150, 150) * this.k, vy: -200 * this.k, vr: rnd(-4, 4) });
    }
    return where;
  }
  update(dt, face, now) {
    this.slide = clamp(this.slide + (this.open ? dt * 3.2 : -dt * 4));
    if (face && now - face.at < 700) { this.fr = this.frame(face); this.frAt = now; }
    for (const p of this.placed) { p.t += dt; this.where(p); }
    // ones on the present: when that bit of paper's torn away, they fall with it
    if (this.coverAt) this.placed = this.placed.filter((p) => {
      if (!p.onPaper || p.t < 0.3 || this.coverAt(p.last.x, p.last.y) > 0.3) return true;
      this.loose.push({ sp: p.sp, x: p.last.x, y: p.last.y, rot: p.last.rot, size: p.last.size, vx: rnd(-120, 120) * this.k, vy: -120 * this.k, vr: rnd(-3, 3) });
      return false;
    });
    const g = 1800 * this.k;
    for (const l of this.loose) { l.vy += g * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.rot += l.vr * dt; }
    this.loose = this.loose.filter((l) => l.y < this.H + l.size);
  }

  one(c, sp, x, y, rot, size, { lift = 0, squash = 1, alpha = 1 } = {}) {
    const s = size / (sp.S * 0.98);
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    c.rotate(rot);
    c.scale(s * (2 - squash), s * squash);
    c.shadowColor = `rgba(40,20,10,${0.22 + lift * 0.18})`;
    c.shadowBlur = (4 + lift * 16) * this.k;
    c.shadowOffsetX = (1.5 + lift * 4) * this.k;
    c.shadowOffsetY = (2.5 + lift * 12) * this.k;
    c.drawImage(sp.canvas, -sp.S / 2, -sp.S / 2);
    c.restore();
  }

  // a new paper wraps over the old one: the stickers on the old paper go under with it
  paperCovered() { this.placed = this.placed.filter((p) => !p.onPaper); }

  // the backing card, drawn once per layout
  drawBacking() {
    const { w, h } = this.panel, k = this.k;
    const m = 40 * k;
    const cv = canvas(w + m * 2, h + m * 2 + 60 * k);
    const c = cv.getContext('2d');
    c.translate(m, m + 60 * k);
    // the hanging tab, with its hole
    c.fillStyle = '#f3e3e6';
    c.beginPath(); c.roundRect(w / 2 - 80 * k, -52 * k, 160 * k, 70 * k, 18 * k); c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.ellipse(w / 2, -30 * k, 26 * k, 9 * k, 0, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    // the card
    c.shadowColor = 'rgba(40,25,15,0.28)';
    c.shadowBlur = 26 * k;
    c.shadowOffsetY = 12 * k;
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f7dfe4');
    g.addColorStop(1, '#efcbd3');
    c.fillStyle = g;
    c.beginPath(); c.roundRect(0, 0, w, h, 24 * k); c.fill();
    c.shadowColor = 'transparent';
    // tiny printed hearts and dots on the backing
    c.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 46; i++) { c.beginPath(); c.arc(rnd(14, w - 14) * 1, rnd(60, h - 10), rnd(1.5, 3) * k, 0, TAU); c.fill(); }
    // the clear plastic over it: a white edge and a diagonal shine
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.lineWidth = 3 * k;
    c.beginPath(); c.roundRect(8 * k, 8 * k, w - 16 * k, h - 16 * k, 18 * k); c.stroke();
    c.save();
    c.beginPath(); c.roundRect(0, 0, w, h, 24 * k); c.clip();
    const sh = c.createLinearGradient(0, 0, w, h * 0.6);
    sh.addColorStop(0.25, 'rgba(255,255,255,0)');
    sh.addColorStop(0.38, 'rgba(255,255,255,0.32)');
    sh.addColorStop(0.5, 'rgba(255,255,255,0)');
    c.fillStyle = sh;
    c.fillRect(0, 0, w, h);
    c.restore();
    // the label
    c.fillStyle = '#c3303a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = F.brush((this.H > this.W ? 40 : 46) * k);
    c.fillText('puffy stickers', w / 2, (this.H > this.W ? 33 : 38) * k);
    this.backing = { canvas: cv, ox: -m, oy: -m - 60 * k };
  }

  drawSheet(c) {
    if (!this.visible || !this.sprites) return;
    if (!this.backing) this.drawBacking();
    const o = this.offset(), p = this.panel;
    c.drawImage(this.backing.canvas, p.x + o.x + this.backing.ox, p.y + o.y + this.backing.oy);
    for (const s of this.slots) {
      const sp = this.sprites[s.i % this.sprites.length];
      const at = this.slotAt(s);
      if (s.peeled) {
        const sc = this.size / (sp.S * 0.98);
        c.save();
        c.translate(at.x, at.y);
        c.rotate(s.rot);
        c.scale(sc, sc);
        c.drawImage(sp.ghost, -sp.S / 2, -sp.S / 2);
        c.restore();
      } else {
        const hot = this.hot?.has(s);
        this.one(c, sp, at.x, at.y - (hot ? 6 * this.k : 0), s.rot, this.size * (hot ? 1.1 : 1), { lift: hot ? 0.45 : 0 });
      }
    }
  }
  // the ones on you (under the sheet)
  drawPlaced(c, coverAt) {
    for (const l of this.loose) this.one(c, l.sp, l.x, l.y, l.rot, l.size, { lift: 0.5 });
    for (const p of this.placed) {
      const at = p.last;
      // it flies from your fingers to the spot, then lands with a squish
      const k = clamp(p.t / 0.22), e = ease(k);
      const x = p.from.x + (at.x - p.from.x) * e, y = p.from.y + (at.y - p.from.y) * e;
      const size = p.from.size + (at.size - p.from.size) * e;
      const rot = p.from.rot + (at.rot - p.from.rot) * e;
      const after = p.t - 0.22;
      const squash = after > 0 ? 1 - 0.16 * Math.sin(after * 22) * Math.exp(-after * 9) : 1;
      // under the wrapping paper, you can't see them
      const alpha = p.local && !p.onPaper && coverAt ? clamp(1 - coverAt(at.x, at.y) * 1.5) : 1;
      const hot = this.hot?.has(p);
      if (alpha > 0.01) this.one(c, p.sp, x, y, rot, size * (hot ? 1.08 : 1), { lift: Math.max((1 - e) * 0.6, hot ? 0.35 : 0), squash, alpha });
    }
  }
  drawHeld(c) {
    for (const s of this.held.values()) {
      const wob = Math.sin(s.t * 9) * 0.04 * Math.exp(-s.t * 2);
      this.one(c, s.sp, s.x, s.y, s.rot + wob, s.size * (1.08 - 0.06 * clamp(s.still / 0.5)), { lift: 1 - 0.6 * clamp(s.still / 0.5) });
      if (s.mode === 'touch' && s.still > 0.04) this.ring(c, s.x, s.y, s.size * 0.62, s.still / 0.5);
    }
    for (const d of this.dwell.values()) {
      if (d.t < 0.05) continue;
      const at = d.key.last ?? this.slotAt(d.key); // a sticker on you, or one on the sheet
      this.ring(c, at.x, at.y, (at.size ?? this.size) * 0.62, d.t / 0.45);
    }
  }
  // a little progress ring: white with a red sweep
  ring(c, x, y, r, t) {
    c.save();
    c.lineCap = 'round';
    c.lineWidth = 5 * this.k;
    c.strokeStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.strokeStyle = '#c3303a';
    c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(t)); c.stroke();
    c.restore();
  }
}
