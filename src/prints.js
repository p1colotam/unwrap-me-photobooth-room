// Three printed papers in a more real, illustrated style (drawn here, nothing copied):
//   cherries:  glossy cherry pairs tied with little pink satin bows, candy canes, gold
//              snowflakes and stars, pearls, on cream
//   nordic:    deep green with gold octagon tiles and cream eight-point stars
//   christmas: red gingham bows on pine, candy canes, baubles, holly, gingerbread men
// The bows and candy canes are rendered by bow3d.js, so they match the real ribbon.

import { bowImage, caneImage } from './bow3d.js';

const TAU = Math.PI * 2;

function sprite(c, img, x, y, scale, rot = 0, shadow = 0.25, k = 1) {
  if (!img) return;
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.scale(scale, scale);
  if (shadow) {
    c.shadowColor = `rgba(70,25,15,${shadow})`;
    c.shadowBlur = 6 * k;
    c.shadowOffsetX = 2 * k;
    c.shadowOffsetY = 3 * k;
  }
  c.drawImage(img.canvas, img.x, img.y, img.w, img.h);
  c.restore();
}

function softShadow(c, a, blur, dx, dy) {
  c.shadowColor = `rgba(70,20,15,${a})`;
  c.shadowBlur = blur;
  c.shadowOffsetX = dx;
  c.shadowOffsetY = dy;
}
const noShadow = (c) => { c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = c.shadowOffsetY = 0; };

// ---- little things -----------------------------------------------------------------------

// a faceted gold star (each arm half light, half shade)
function goldStar(c, x, y, R, rot) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  softShadow(c, 0.22, R * 0.4, R * 0.1, R * 0.2);
  const pt = (i, rr) => [Math.cos(-Math.PI / 2 + (i * TAU) / 10) * rr, Math.sin(-Math.PI / 2 + (i * TAU) / 10) * rr];
  c.beginPath();
  for (let i = 0; i <= 10; i++) { const [px, py] = pt(i, i % 2 ? R * 0.45 : R); i ? c.lineTo(px, py) : c.moveTo(px, py); }
  c.fillStyle = '#d9ad4f';
  c.fill();
  noShadow(c);
  for (let i = 0; i < 5; i++) {
    const tip = pt(i * 2, R), l = pt(i * 2 - 1, R * 0.45), r = pt(i * 2 + 1, R * 0.45);
    c.fillStyle = '#f6dd94';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(l[0], l[1]); c.lineTo(tip[0], tip[1]); c.closePath(); c.fill();
    c.fillStyle = '#b8862f';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(tip[0], tip[1]); c.lineTo(r[0], r[1]); c.closePath(); c.fill();
  }
  c.restore();
}

// a fine gold snowflake (printed foil)
function goldFlake(c, x, y, R, rot, k) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  const g = c.createLinearGradient(-R, -R, R, R);
  g.addColorStop(0, '#b48a34');
  g.addColorStop(0.45, '#f1d78c');
  g.addColorStop(1, '#a87d2c');
  c.strokeStyle = g;
  c.lineCap = 'round';
  c.lineWidth = Math.max(1.2, R * 0.055);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(ca * R, sa * R); c.stroke();
    for (const [at, len] of [[0.38, 0.26], [0.62, 0.2], [0.82, 0.12]]) {
      for (const s of [-1, 1]) {
        const b = a + s * 0.7;
        c.beginPath();
        c.moveTo(ca * R * at, sa * R * at);
        c.lineTo(ca * R * at + Math.cos(b) * R * len, sa * R * at + Math.sin(b) * R * len);
        c.stroke();
      }
    }
  }
  c.restore();
}

function pearl(c, x, y, R) {
  c.save();
  softShadow(c, 0.25, R * 0.8, R * 0.2, R * 0.35);
  const g = c.createRadialGradient(x - R * 0.35, y - R * 0.4, R * 0.05, x, y, R * 1.05);
  g.addColorStop(0, '#fffdf8');
  g.addColorStop(0.45, '#f3e8de');
  g.addColorStop(0.8, '#dccbbd');
  g.addColorStop(1, '#bba796');
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
  noShadow(c);
  // a faint pink-gold sheen
  const s = c.createRadialGradient(x + R * 0.3, y + R * 0.35, 0, x + R * 0.3, y + R * 0.35, R * 0.8);
  s.addColorStop(0, 'rgba(250,200,200,0.35)');
  s.addColorStop(1, 'rgba(250,200,200,0)');
  c.fillStyle = s;
  c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.beginPath(); c.ellipse(x - R * 0.35, y - R * 0.38, R * 0.18, R * 0.12, -0.6, 0, TAU); c.fill();
  c.restore();
}

// one glossy cherry, (x, y) its middle
function cherryBody(c, x, y, R) {
  c.save();
  softShadow(c, 0.3, R * 0.5, R * 0.14, R * 0.28);
  const body = new Path2D();
  body.moveTo(x, y - R * 0.74);
  body.bezierCurveTo(x + R * 0.35, y - R * 1.04, x + R * 1.02, y - R * 0.86, x + R * 1.0, y - R * 0.05);
  body.bezierCurveTo(x + R * 0.98, y + R * 0.76, x + R * 0.45, y + R * 1.0, x, y + R * 0.98);
  body.bezierCurveTo(x - R * 0.45, y + R * 1.0, x - R * 0.98, y + R * 0.76, x - R * 1.0, y - R * 0.05);
  body.bezierCurveTo(x - R * 1.02, y - R * 0.86, x - R * 0.35, y - R * 1.04, x, y - R * 0.74);
  const g = c.createRadialGradient(x - R * 0.32, y - R * 0.34, R * 0.05, x, y, R * 1.25);
  g.addColorStop(0, '#ec5364');
  g.addColorStop(0.28, '#c91d34');
  g.addColorStop(0.66, '#950c22');
  g.addColorStop(1, '#4e0510');
  c.fillStyle = g;
  c.fill(body);
  noShadow(c);
  c.save();
  c.clip(body);
  // light bouncing back up from the paper, low on the right
  const b = c.createRadialGradient(x + R * 0.45, y + R * 0.75, 0, x + R * 0.45, y + R * 0.75, R * 0.8);
  b.addColorStop(0, 'rgba(255,120,130,0.32)');
  b.addColorStop(1, 'rgba(255,120,130,0)');
  c.fillStyle = b;
  c.fillRect(x - R, y - R, R * 2, R * 2);
  // the dimple where the stem goes in
  const d = c.createRadialGradient(x, y - R * 0.72, 0, x, y - R * 0.72, R * 0.4);
  d.addColorStop(0, 'rgba(50,0,8,0.55)');
  d.addColorStop(1, 'rgba(50,0,8,0)');
  c.fillStyle = d;
  c.fillRect(x - R, y - R, R * 2, R * 2);
  c.restore();
  // highlights: a soft window and a sharp glint
  const h = c.createRadialGradient(x - R * 0.42, y - R * 0.36, 0, x - R * 0.42, y - R * 0.36, R * 0.42);
  h.addColorStop(0, 'rgba(255,255,255,0.75)');
  h.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = h;
  c.beginPath(); c.ellipse(x - R * 0.42, y - R * 0.36, R * 0.42, R * 0.26, -0.7, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.95)';
  c.beginPath(); c.ellipse(x - R * 0.46, y - R * 0.42, R * 0.12, R * 0.07, -0.7, 0, TAU); c.fill();
  c.restore();
}

function stem(c, x0, y0, x1, y1, bend, w) {
  c.save();
  c.lineCap = 'round';
  const mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2;
  const g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#7b6a2a');
  g.addColorStop(1, '#9a7b36');
  softShadow(c, 0.2, w * 2, w * 0.6, w);
  c.strokeStyle = g;
  c.lineWidth = w;
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(mx, my, x1, y1); c.stroke();
  noShadow(c);
  c.strokeStyle = 'rgba(255,240,190,0.45)';
  c.lineWidth = w * 0.3;
  c.beginPath(); c.moveTo(x0 - w * 0.2, y0); c.quadraticCurveTo(mx - w * 0.2, my, x1 - w * 0.2, y1); c.stroke();
  c.restore();
}

function cherries(c, x, y, R, rot, bow, k) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  const J = [R * 0.15, -R * 2.5];
  const A = [-R * 0.95, 0], B = [R * 0.98, R * 0.3];
  stem(c, A[0], A[1] - R * 0.7, J[0], J[1], -R * 0.35, R * 0.11);
  stem(c, B[0], B[1] - R * 0.7, J[0], J[1], R * 0.25, R * 0.11);
  cherryBody(c, A[0], A[1], R);
  cherryBody(c, B[0], B[1], R * 0.97);
  // the little pink bow where the stems meet
  if (bow) sprite(c, bow, J[0], J[1] + R * 0.05, (R * 1.0) / 90, -0.15, 0.3, k);
  c.restore();
}

function cane(c, x, y, len, rot, k) {
  const img = caneImage(120);
  sprite(c, img, x, y, len / 120, rot, 0.28, k);
}

// ---- christmas things ---------------------------------------------------------------------

function bauble(c, x, y, R, rot, cream, k) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  // the gold cap and the loop it hangs from
  c.strokeStyle = '#c6a254';
  c.lineWidth = R * 0.07;
  c.beginPath(); c.ellipse(0, -R * 1.18, R * 0.12, R * 0.14, 0, 0, TAU); c.stroke();
  softShadow(c, 0.3, R * 0.4, R * 0.12, R * 0.25);
  const g = c.createRadialGradient(-R * 0.35, -R * 0.4, R * 0.05, 0, 0, R * 1.05);
  if (cream) { g.addColorStop(0, '#fffdf6'); g.addColorStop(0.5, '#f1e7d4'); g.addColorStop(0.85, '#d3c3a6'); g.addColorStop(1, '#aa977a'); }
  else { g.addColorStop(0, '#f2646f'); g.addColorStop(0.3, '#cf2331'); g.addColorStop(0.75, '#99111d'); g.addColorStop(1, '#560811'); }
  c.fillStyle = g;
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill();
  noShadow(c);
  c.save();
  c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip();
  if (cream) {
    // a painted red band round the middle with gold dots either side
    c.save();
    c.scale(1, 0.42);
    c.strokeStyle = 'rgba(190,32,44,0.9)';
    c.lineWidth = R * 0.34;
    c.beginPath(); c.arc(0, -R * 0.2, R * 1.02, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
    c.fillStyle = 'rgba(200,160,70,0.95)';
    for (let i = -3; i <= 3; i++) {
      const px = i * R * 0.26;
      for (const oy of [-0.12, 0.42]) { c.beginPath(); c.arc(px, R * oy + Math.abs(i) * R * 0.03 * (oy < 0 ? -1 : 1), R * 0.045, 0, TAU); c.fill(); }
    }
  } else {
    // a white snowflake painted on, curving with the ball
    c.save();
    c.scale(0.92, 0.88);
    c.strokeStyle = 'rgba(255,246,236,0.9)';
    c.lineCap = 'round';
    c.lineWidth = R * 0.05;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(ca * R * 0.62, sa * R * 0.62); c.stroke();
      for (const s of [-1, 1]) {
        const b = a + s * 0.75;
        c.beginPath(); c.moveTo(ca * R * 0.36, sa * R * 0.36); c.lineTo(ca * R * 0.36 + Math.cos(b) * R * 0.16, sa * R * 0.36 + Math.sin(b) * R * 0.16); c.stroke();
      }
    }
    c.restore();
  }
  c.restore();
  // the window glint
  const h = c.createRadialGradient(-R * 0.4, -R * 0.42, 0, -R * 0.4, -R * 0.42, R * 0.45);
  h.addColorStop(0, 'rgba(255,255,255,0.8)');
  h.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = h;
  c.beginPath(); c.ellipse(-R * 0.4, -R * 0.42, R * 0.42, R * 0.28, -0.7, 0, TAU); c.fill();
  // cap
  const cg = c.createLinearGradient(-R * 0.2, 0, R * 0.2, 0);
  cg.addColorStop(0, '#8a6a2a'); cg.addColorStop(0.45, '#f4dc98'); cg.addColorStop(1, '#8a6a2a');
  c.fillStyle = cg;
  c.fillRect(-R * 0.19, -R * 1.08, R * 0.38, R * 0.17);
  c.fillStyle = 'rgba(90,60,20,0.35)';
  for (let i = 1; i < 4; i++) c.fillRect(-R * 0.19 + (i * R * 0.38) / 4, -R * 1.08, R * 0.02, R * 0.17);
  c.restore();
}

function hollyLeaf(c, len, wid) {
  const p = new Path2D();
  const n = 4;
  p.moveTo(0, 0);
  for (let i = 1; i <= n; i++) { const t = i / n; p.quadraticCurveTo(len * (t - 0.5 / n), -wid * (0.55 + 0.45 * Math.sin(t * Math.PI)) * 0.7, len * t, -wid * Math.sin(t * Math.PI) * 0.9 * (i === n ? 0 : 1) - (i === n ? 0 : wid * 0.12)); }
  for (let i = n - 1; i >= 0; i--) { const t = i / n; p.quadraticCurveTo(len * (t + 0.5 / n), wid * (0.55 + 0.45 * Math.sin(t * Math.PI)) * 0.7, len * t, wid * Math.sin(t * Math.PI) * 0.9 + (i === 0 ? 0 : wid * 0.12)); }
  p.closePath();
  return p;
}

function holly(c, x, y, R, rot, k) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  for (const [a, l] of [[-2.6, 1], [-0.4, 0.95], [1.3, 0.8]]) {
    c.save();
    c.rotate(a);
    const leaf = hollyLeaf(c, R * 1.25 * l, R * 0.5 * l);
    softShadow(c, 0.28, R * 0.25, R * 0.06, R * 0.12);
    const g = c.createLinearGradient(0, -R * 0.4, 0, R * 0.4);
    g.addColorStop(0, '#5a8a48'); g.addColorStop(0.5, '#33602f'); g.addColorStop(1, '#1f3e1f');
    c.fillStyle = g;
    c.fill(leaf);
    noShadow(c);
    c.strokeStyle = 'rgba(200,225,170,0.55)';
    c.lineWidth = R * 0.035;
    c.beginPath(); c.moveTo(R * 0.05, 0); c.quadraticCurveTo(R * 0.6 * l, -R * 0.04, R * 1.15 * l, 0); c.stroke();
    c.restore();
  }
  for (const [bx, by, br] of [[-0.12, -0.08, 0.2], [0.16, -0.02, 0.19], [0.0, 0.2, 0.2]]) {
    const px = bx * R, py = by * R, r = br * R;
    softShadow(c, 0.3, r * 0.6, r * 0.2, r * 0.35);
    const g = c.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.05, px, py, r);
    g.addColorStop(0, '#f45a64'); g.addColorStop(0.45, '#c81c2c'); g.addColorStop(1, '#6d0814');
    c.fillStyle = g;
    c.beginPath(); c.arc(px, py, r, 0, TAU); c.fill();
    noShadow(c);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.ellipse(px - r * 0.35, py - r * 0.38, r * 0.2, r * 0.13, -0.6, 0, TAU); c.fill();
  }
  c.restore();
}

function pineSprig(c, x, y, len, rot, r) {
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  c.lineCap = 'round';
  c.strokeStyle = '#6b4a2e';
  c.lineWidth = len * 0.025;
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.5, -len * 0.05, len, 0); c.stroke();
  const greens = ['#2f5530', '#3f6a3a', '#547f48', '#6d9459'];
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const px = len * t, py = -len * 0.05 * Math.sin(t * Math.PI);
    const L = len * (0.16 + 0.1 * Math.sin(t * Math.PI)) * (0.85 + r() * 0.3);
    for (const s of [-1, 1]) {
      const a = s * (0.75 + r() * 0.25) - 0.15;
      c.strokeStyle = greens[Math.floor(r() * greens.length)];
      c.lineWidth = len * 0.012;
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(a) * L * 0.6, py + Math.sin(a) * L); c.stroke();
    }
  }
  c.restore();
}

let gingerSprite = null;
function gingerbread(c, x, y, R, rot, k) {
  if (!gingerSprite) {
    const S = 200;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S * 1.15;
    const g = cv.getContext('2d');
    g.translate(S / 2, S * 0.55);
    const u = S * 0.42;
    g.fillStyle = '#c98a4b';
    g.strokeStyle = '#c98a4b';
    g.lineCap = 'round';
    g.beginPath(); g.arc(0, -u * 0.72, u * 0.33, 0, TAU); g.fill(); // head
    g.beginPath(); g.ellipse(0, 0, u * 0.4, u * 0.5, 0, 0, TAU); g.fill(); // body
    g.lineWidth = u * 0.34;
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * u * 0.2, -u * 0.22); g.lineTo(s * u * 0.72, -u * 0.32); g.stroke(); // arms
      g.beginPath(); g.moveTo(s * u * 0.18, u * 0.3); g.lineTo(s * u * 0.42, u * 0.92); g.stroke(); // legs
    }
    // baked: lighter in the middle, darker round the edge
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createRadialGradient(-u * 0.15, -u * 0.3, u * 0.1, 0, 0, u * 1.2);
    sh.addColorStop(0, 'rgba(255,220,170,0.45)');
    sh.addColorStop(0.6, 'rgba(255,220,170,0)');
    sh.addColorStop(1, 'rgba(110,55,20,0.55)');
    g.fillStyle = sh;
    g.fillRect(-S, -S, S * 2, S * 2);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,60,20' : '255,230,190'},0.18)`; g.fillRect((Math.random() - 0.5) * S, (Math.random() - 0.55) * S, 1.6, 1.6); }
    g.globalCompositeOperation = 'source-over';
    // icing
    g.strokeStyle = '#fffaf2';
    g.lineWidth = u * 0.045;
    const zig = (x0, y0, x1, y1, n) => {
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
        const nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny);
        const o = (i % 2 ? 1 : -1) * u * 0.06;
        i ? g.lineTo(px + (nx / l) * o, py + (ny / l) * o) : g.moveTo(px + (nx / l) * o, py + (ny / l) * o);
      }
      g.stroke();
    };
    for (const s of [-1, 1]) {
      zig(s * u * 0.66, -u * 0.48, s * u * 0.76, -u * 0.16, 4);
      zig(s * u * 0.26, u * 0.82, s * u * 0.58, u * 0.78, 4);
    }
    g.fillStyle = '#3a2216';
    for (const s of [-1, 1]) { g.beginPath(); g.arc(s * u * 0.12, -u * 0.78, u * 0.045, 0, TAU); g.fill(); }
    g.beginPath(); g.arc(0, -u * 0.7, u * 0.14, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
    // bow tie and buttons
    g.fillStyle = '#c81e2e';
    g.beginPath(); g.moveTo(0, -u * 0.36); g.lineTo(-u * 0.13, -u * 0.44); g.lineTo(-u * 0.13, -u * 0.28); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, -u * 0.36); g.lineTo(u * 0.13, -u * 0.44); g.lineTo(u * 0.13, -u * 0.28); g.closePath(); g.fill();
    g.fillStyle = '#2e6b3a';
    g.beginPath(); g.arc(0, -u * 0.08, u * 0.05, 0, TAU); g.fill();
    g.fillStyle = '#c81e2e';
    g.beginPath(); g.arc(0, u * 0.12, u * 0.05, 0, TAU); g.fill();
    gingerSprite = cv;
  }
  c.save();
  c.translate(x, y);
  c.rotate(rot);
  softShadow(c, 0.25, R * 0.12, R * 0.05, R * 0.08);
  const s = (R * 2) / gingerSprite.width;
  c.drawImage(gingerSprite, -gingerSprite.width * s / 2, -gingerSprite.height * s * 0.48, gingerSprite.width * s, gingerSprite.height * s);
  c.restore();
}

// ---- the papers ---------------------------------------------------------------------------

const PINK = { kind: 'satin', base: '#efa1b2', dark: '#b4566f', light: '#ffe6ec' };
const GINGHAM = { kind: 'gingham', base: '#c42430', dark: '#7a1219', light: '#f7d8d2' };

export function drawPrint(c, spec, W, H, k, r) {
  if (spec.print === 'cherries') {
    const bow = bowImage(90, PINK);
    const cell = 250 * k;
    const cols = Math.ceil(W / cell) + 1, rows = Math.ceil(H / cell) + 1;
    // little things first, under the cherries
    for (let i = 0; i < (W * H) / (cell * cell) * 2.4; i++) {
      const x = r(0, W), y = r(0, H), t = r();
      if (t < 0.38) goldStar(c, x, y, r(6, 10) * k, r(0, TAU));
      else if (t < 0.68) pearl(c, x, y, r(6, 9) * k);
      else goldFlake(c, x, y, r(14, 30) * k, r(0, TAU), k);
    }
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = (gx + (gy % 2) * 0.5 + r(-0.12, 0.12)) * cell;
        const y = (gy + r(-0.12, 0.12)) * cell;
        const pick = (gx * 7 + gy * 3) % 5;
        if (pick < 3) cherries(c, x, y + 50 * k, 40 * k * r(0.92, 1.08), r(-0.35, 0.35), bow, k);
        else if (pick === 3) cane(c, x, y, 150 * k * r(0.9, 1.1), r(-0.6, 0.6), k);
        else goldFlake(c, x, y, 58 * k, r(0, TAU), k);
      }
    }
    return true;
  }
  if (spec.print === 'nordic') {
    const T = 124 * k;
    const gold = '#d5c24f', cream = '#ece2c2';
    const cols = Math.ceil(W / T) + 1, rows = Math.ceil(H / T) + 1;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const cx = (gx + 0.5) * T, cy = (gy + 0.5) * T;
        const h = T * 0.5 - T * 0.045, q = T * 0.15;
        // the octagon, a printed gold line
        c.strokeStyle = gold;
        c.lineWidth = 2.6 * k;
        c.beginPath();
        c.moveTo(cx - h + q, cy - h); c.lineTo(cx + h - q, cy - h); c.lineTo(cx + h, cy - h + q); c.lineTo(cx + h, cy + h - q);
        c.lineTo(cx + h - q, cy + h); c.lineTo(cx - h + q, cy + h); c.lineTo(cx - h, cy + h - q); c.lineTo(cx - h, cy - h + q);
        c.closePath();
        c.stroke();
        // the eight-point star
        c.fillStyle = cream;
        const ri = T * 0.045, rm = T * 0.19, ro = T * 0.34, sp = 0.36;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          c.beginPath();
          c.moveTo(cx + Math.cos(a) * ri, cy + Math.sin(a) * ri);
          c.lineTo(cx + Math.cos(a - sp) * rm, cy + Math.sin(a - sp) * rm);
          c.lineTo(cx + Math.cos(a) * ro, cy + Math.sin(a) * ro);
          c.lineTo(cx + Math.cos(a + sp) * rm, cy + Math.sin(a + sp) * rm);
          c.closePath();
          c.fill();
        }
        // little squares where four tiles meet
        const kx = gx * T, ky = gy * T, d = T * 0.05;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) c.fillRect(kx + i * d * 1.5 - d * 0.42, ky + j * d * 1.5 - d * 0.42, d * 0.84, d * 0.84);
      }
    }
    // the print is a touch uneven, like real ink on paper
    for (let i = 0; i < (W * H) / 500; i++) {
      c.fillStyle = r() < 0.5 ? 'rgba(20,40,15,0.12)' : 'rgba(255,250,220,0.06)';
      c.fillRect(r(0, W), r(0, H), r(1, 3) * k, r(1, 3) * k);
    }
    return true;
  }
  if (spec.print === 'christmas') {
    const bow = bowImage(90, GINGHAM);
    const cell = 245 * k;
    const cols = Math.ceil(W / cell) + 1, rows = Math.ceil(H / cell) + 1;
    for (let i = 0; i < (W * H) / (cell * cell) * 3; i++) {
      const x = r(0, W), y = r(0, H);
      if (r() < 0.5) goldStar(c, x, y, r(7, 12) * k, r(0, TAU));
      else {
        // a tiny red berry sprig
        c.save();
        c.translate(x, y);
        c.rotate(r(0, TAU));
        c.strokeStyle = '#7b4a30';
        c.lineWidth = 1.6 * k;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(16 * k, -10 * k); c.stroke();
        for (const [bx, by] of [[16, -10], [10, -12], [12, -4]]) {
          const g = c.createRadialGradient(bx * k - 1.5 * k, by * k - 1.5 * k, 0, bx * k, by * k, 4 * k);
          g.addColorStop(0, '#f25c66'); g.addColorStop(1, '#a3121f');
          c.fillStyle = g;
          c.beginPath(); c.arc(bx * k, by * k, 3.6 * k, 0, TAU); c.fill();
        }
        c.restore();
      }
    }
    const kinds = ['bow', 'cane', 'bauble', 'ginger', 'holly', 'cream', 'bow', 'holly', 'cane', 'ginger'];
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const x = (gx + (gy % 2) * 0.5 + r(-0.12, 0.12)) * cell;
        const y = (gy + r(-0.12, 0.12)) * cell;
        const kind = kinds[(gx * 3 + gy * 7) % kinds.length];
        const rot = r(-0.4, 0.4);
        if (kind === 'bow') {
          pineSprig(c, x - 75 * k, y + 12 * k, 150 * k, r(-0.3, 0.3), r);
          pineSprig(c, x + 62 * k, y + 24 * k, 112 * k, Math.PI + r(-0.4, 0.4), r);
          sprite(c, bow, x, y, (80 * k) / 90, rot * 0.5, 0.3, k);
        } else if (kind === 'cane') {
          pineSprig(c, x - 25 * k, y + 38 * k, 100 * k, -0.6, r);
          cane(c, x, y, 160 * k, rot, k);
        } else if (kind === 'bauble' || kind === 'cream') bauble(c, x, y, 54 * k, rot * 0.5, kind === 'cream', k);
        else if (kind === 'ginger') gingerbread(c, x, y, 76 * k, rot, k);
        else holly(c, x, y, 58 * k, r(0, TAU), k);
      }
    }
    return true;
  }
  return false;
}
