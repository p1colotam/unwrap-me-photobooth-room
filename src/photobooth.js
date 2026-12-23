// Photobooth frames: decorative animated borders you can pick, pose inside
// (the same drawing is shown live over the stage while the countdown runs),
// and get baked into the saved photo. Everything is drawn with canvas shapes,
// no image assets. Decorations are seeded per frame so they don't jitter
// between animation frames; `time` (seconds) drives the twinkle/pulse/spin.

import { F } from './fonts.js';

export const BOOTH_FRAMES = [
  { id: 'classic',  name: 'classic cream',    caption: 'unwrap me ♡',    band: '#fbf6ec', line: '#c3303a', ink: '#c3303a', decor: 'stars',    corner: 'tape' },
  { id: 'christmas',name: 'christmas red',  caption: 'merry christmas',band: '#b3232e', line: '#f7d8d2', ink: '#fffaf0', decor: 'snow',     corner: 'holly' },
  { id: 'nordic',   name: 'nordic pine',     caption: 'unwrap me ♡',    band: '#2e4a26', line: '#d9b95c', ink: '#ece2c2', decor: 'snow',     corner: 'bow' },
  { id: 'candy',    name: 'candy pink',       caption: 'sweet present ♡',band: '#f6c9d4', line: '#c94f6d', ink: '#a8324f', decor: 'hearts',   corner: 'bow', pattern: 'candy' },
  { id: 'gingham',  name: 'red gingham',        caption: 'to: you ♡',      band: '#faf5ea', line: '#c3303a', ink: '#a31f28', decor: 'stars',    corner: 'tape', pattern: 'gingham' },
  { id: 'pastel',   name: 'pastel bubbles',caption: 'unwrap me ♡',   band: '#f3d9e8', line: '#ffffff', ink: '#8a4a72', decor: 'bubbles',  corner: 'hearts' },
  { id: 'confetti', name: 'party confetti',  caption: 'ta-da! ♡',       band: '#fbf6ec', line: '#2a1c14', ink: '#c3303a', decor: 'confetti', corner: 'stars' },
  { id: 'film',     name: 'black film',       caption: 'unwrap me',      band: '#17120e', line: '#fbf6ec', ink: '#fbf6ec', decor: 'film',     corner: 'none' },
];
export const boothFrame = (id) => BOOTH_FRAMES.find((f) => f.id === id) ?? BOOTH_FRAMES[0];

// deterministic rng so a frame's decorations sit still between redraws
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s) => [...s].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);

function star(c, x, y, r, rot, color, alpha = 1) {
  c.save();
  c.translate(x, y); c.rotate(rot); c.globalAlpha = alpha; c.fillStyle = color;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
    i ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  c.closePath(); c.fill(); c.restore();
}
function heart(c, x, y, r, color, alpha = 1) {
  c.save();
  c.translate(x, y); c.globalAlpha = alpha; c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, r * 0.9);
  c.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.7, -r * 1.1, 0, -r * 0.35);
  c.bezierCurveTo(r * 0.7, -r * 1.1, r * 1.3, -r * 0.1, 0, r * 0.9);
  c.fill(); c.restore();
}
function snowflake(c, x, y, r, rot, color, alpha = 1) {
  c.save();
  c.translate(x, y); c.rotate(rot); c.globalAlpha = alpha;
  c.strokeStyle = color; c.lineWidth = Math.max(1.2, r * 0.16); c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    c.save(); c.rotate((i / 6) * Math.PI * 2);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r);
    c.moveTo(0, -r * 0.55); c.lineTo(-r * 0.3, -r * 0.85);
    c.moveTo(0, -r * 0.55); c.lineTo(r * 0.3, -r * 0.85);
    c.stroke(); c.restore();
  }
  c.restore();
}
function peppermint(c, x, y, r, rot) {
  c.save();
  c.translate(x, y); c.rotate(rot);
  c.fillStyle = '#fffaf0';
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#c42430';
  for (let i = 0; i < 6; i++) {
    c.save(); c.rotate((i / 6) * Math.PI * 2);
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, -0.32, 0.32); c.closePath(); c.fill();
    c.restore();
  }
  c.strokeStyle = 'rgba(120,20,30,.35)'; c.lineWidth = Math.max(1, r * 0.08);
  c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.stroke();
  c.restore();
}
function holly(c, x, y, r, flip = 1) {
  c.save();
  c.translate(x, y); c.scale(flip, 1);
  c.fillStyle = '#2e6b34';
  for (const a of [-0.7, 0.15, 0.9]) {
    c.save(); c.rotate(a);
    c.beginPath(); c.ellipse(r * 0.75, 0, r * 0.85, r * 0.34, 0, 0, Math.PI * 2); c.fill();
    c.restore();
  }
  c.fillStyle = '#c42430';
  for (const [dx, dy] of [[0, 0], [r * 0.42, r * 0.3], [r * 0.1, r * 0.52]]) {
    c.beginPath(); c.arc(dx, dy, r * 0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.75)';
    c.beginPath(); c.arc(dx - r * 0.1, dy - r * 0.1, r * 0.09, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c42430';
  }
  c.restore();
}
function bow(c, x, y, r, color = '#c42430') {
  c.save();
  c.translate(x, y); c.fillStyle = color;
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1); c.rotate(-0.35);
    c.beginPath(); c.ellipse(r * 0.85, 0, r * 0.9, r * 0.5, 0, 0, Math.PI * 2); c.fill();
    c.restore();
    c.save(); c.scale(s, 1); c.rotate(0.5);
    c.fillRect(0, 0, r * 0.42, r * 1.05);
    c.restore();
  }
  c.beginPath(); c.arc(0, 0, r * 0.42, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,.35)';
  c.beginPath(); c.arc(-r * 0.12, -r * 0.12, r * 0.16, 0, Math.PI * 2); c.fill();
  c.restore();
}
function tapeStrip(c, x, y, w, h, rot) {
  c.save();
  c.translate(x, y); c.rotate(rot);
  for (let i = 0; i < 10; i++) {
    c.fillStyle = i % 2 ? 'rgba(250,245,234,.9)' : 'rgba(195,48,58,.65)';
    c.fillRect(-w / 2 + (i * w) / 10, -h / 2, w / 10, h);
  }
  c.restore();
}

// geometry of a frame at a given size (shared by preview, live overlay, photo)
export function frameGeo(w, h, frame) {
  const k = Math.min(w, h) / 720;
  const side = (frame.decor === 'film' ? 66 : 44) * k;
  const top = 44 * k, bottom = 96 * k;
  return { k, side, top, bottom, ix: side, iy: top, iw: w - side * 2, ih: h - top - bottom };
}

export function drawBoothFrame(c, w, h, frame, time = 0, date = new Date()) {
  const { k, side, top, bottom, ix, iy, iw, ih } = frameGeo(w, h, frame);
  const rand = rng(seedOf(frame.id));
  c.save();
  // the band (everything outside the inner window)
  c.beginPath();
  c.rect(0, 0, w, h);
  c.rect(ix, iy, iw, ih);
  c.clip('evenodd');
  if (frame.id === 'pastel') {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f6c9dd'); g.addColorStop(0.5, '#e3d4f5'); g.addColorStop(1, '#cdeeda');
    c.fillStyle = g;
  } else c.fillStyle = frame.band;
  c.fillRect(0, 0, w, h);
  if (frame.pattern === 'gingham') {
    c.fillStyle = 'rgba(195,48,58,.20)';
    const s = 34 * k;
    for (let x = 0; x < w; x += s * 2) c.fillRect(x, 0, s, h);
    for (let y = 0; y < h; y += s * 2) c.fillRect(0, y, w, s);
  }
  if (frame.pattern === 'candy') {
    c.save();
    c.translate(w / 2, h / 2); c.rotate(-0.6);
    const s = 30 * k, diag = Math.hypot(w, h);
    for (let x = -diag / 2, i = 0; x < diag / 2; x += s, i++) {
      c.fillStyle = i % 2 ? 'rgba(255,250,240,.55)' : 'rgba(201,79,109,.28)';
      c.fillRect(x, -diag / 2, s, diag);
    }
    c.restore();
  }
  // decorations around the band's centreline
  const cx0 = side / 2, cx1 = w - side / 2, cy0 = top / 2, cy1 = h - bottom / 2;
  const per = 2 * ((cx1 - cx0) + (cy1 - cy0));
  const N = frame.decor === 'film' ? 0 : 52;
  const palette = ['#c3303a', '#e9a13b', '#2e7d5b', '#4a7fb5', '#c94f6d', '#7a5fb0'];
  for (let i = 0; i < N; i++) {
    let d = (i / N) * per + rand() * 14 * k;
    let x, y;
    if (d < cx1 - cx0) { x = cx0 + d; y = cy0; }
    else if ((d -= cx1 - cx0) < cy1 - cy0) { x = cx1; y = cy0 + d; }
    else if ((d -= cy1 - cy0) < cx1 - cx0) { x = cx1 - d; y = cy1; }
    else { d -= cx1 - cx0; x = cx0; y = cy1 - d; }
    // keep the caption readable
    if (y > h - bottom && x > w * 0.3 && x < w * 0.7) continue;
    const phase = rand() * Math.PI * 2, pick = rand();
    const r = (9 + rand() * 7) * k;
    if (frame.decor === 'stars') {
      const tw = 0.55 + 0.45 * Math.sin(time * 2.6 + phase);
      star(c, x, y, r, time * 0.35 + phase, pick < 0.6 ? frame.ink : '#e9a13b', tw);
    } else if (frame.decor === 'snow') {
      if (pick < 0.3) peppermint(c, x, y, r * 0.95, time * 0.5 + phase);
      else snowflake(c, x, y + Math.sin(time * 1.4 + phase) * 3 * k, r, time * 0.25 + phase, '#fffaf0', 0.75 + 0.25 * Math.sin(time * 2 + phase));
    } else if (frame.decor === 'hearts') {
      const pulse = 1 + 0.16 * Math.sin(time * 3.2 + phase);
      if (pick < 0.72) heart(c, x, y, r * pulse, pick < 0.36 ? '#c94f6d' : '#fffaf0', 0.95);
      else star(c, x, y, r * 0.8, phase, '#e9a13b', 0.9);
    } else if (frame.decor === 'bubbles') {
      const rr = r * (1 + 0.12 * Math.sin(time * 2.2 + phase));
      c.save();
      c.globalAlpha = 0.5; c.strokeStyle = '#ffffff'; c.lineWidth = 2.4 * k;
      c.beginPath(); c.arc(x, y, rr, 0, Math.PI * 2); c.stroke();
      c.globalAlpha = 0.85; c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(x - rr * 0.35, y - rr * 0.35, rr * 0.18, 0, Math.PI * 2); c.fill();
      c.restore();
      if (pick < 0.3) heart(c, x, y, r * 0.55, '#c94f6d', 0.85);
    } else if (frame.decor === 'confetti') {
      c.save();
      c.translate(x, y + Math.sin(time * 2.4 + phase) * 4 * k);
      c.rotate(phase + time * (0.6 + pick));
      c.fillStyle = palette[i % palette.length];
      if (pick < 0.5) c.fillRect(-r * 0.7, -r * 0.28, r * 1.4, r * 0.56);
      else { c.beginPath(); c.arc(0, 0, r * 0.45, 0, Math.PI * 2); c.fill(); }
      c.restore();
    }
  }
  if (frame.decor === 'film') {
    // sprocket holes down both sides
    c.fillStyle = '#fbf6ec';
    const hw = 30 * k, hh = 20 * k, gap = 52 * k;
    for (let y = gap * 0.6; y < h - hh; y += gap) {
      for (const x of [side / 2 - hw / 2, w - side / 2 - hw / 2]) {
        c.beginPath();
        c.roundRect(x, y, hw, hh, 5 * k);
        c.fill();
      }
    }
    c.fillStyle = 'rgba(251,246,236,.75)';
    c.font = F.type(19 * k);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('▶ 22A', side / 2, top / 2);
    c.fillText('22A ◀', w - side / 2, top / 2);
  }
  c.restore();

  // inner window edge
  c.save();
  c.strokeStyle = frame.line; c.lineWidth = 3.2 * k;
  c.strokeRect(ix, iy, iw, ih);
  c.globalAlpha = 0.55; c.lineWidth = 1.4 * k;
  c.strokeRect(ix + 7 * k, iy + 7 * k, iw - 14 * k, ih - 14 * k);
  c.restore();

  // corners
  const cr = 30 * k;
  if (frame.corner === 'holly') { holly(c, side * 0.9, top * 0.9, cr); holly(c, w - side * 0.9, top * 0.9, cr, -1); }
  else if (frame.corner === 'bow') { bow(c, side, top, cr * 0.95); bow(c, w - side, top, cr * 0.95); }
  else if (frame.corner === 'tape') { tapeStrip(c, side + 18 * k, top, 120 * k, 30 * k, -0.6); tapeStrip(c, w - side - 18 * k, top, 120 * k, 30 * k, 0.55); }
  else if (frame.corner === 'hearts') { heart(c, side, top, cr, '#c94f6d'); heart(c, w - side, top, cr, '#c94f6d'); }
  else if (frame.corner === 'stars') { star(c, side, top, cr, time * 0.4, '#e9a13b'); star(c, w - side, top, cr, -time * 0.4, '#c3303a'); }

  // caption + date on the bottom band
  c.save();
  c.fillStyle = frame.ink;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = frame.decor === 'film' ? F.type(34 * k) : F.brush(52 * k);
  c.fillText(frame.caption, w / 2, h - bottom / 2);
  c.globalAlpha = 0.75;
  c.font = F.type(19 * k);
  c.textAlign = 'right';
  c.fillText(date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).toLowerCase(), w - side - 6 * k, h - bottom / 2);
  c.restore();
}

// a picker thumbnail: a pretend photo (warm gradient, a head, paper dots)
// with the frame over it, animated by the same time as the live overlay
export function drawFramePreview(cv, frame, time = 0) {
  const w = cv.width, h = cv.height, c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f3e3cf'); g.addColorStop(1, '#e2c9ac');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(195,48,58,.16)';
  for (let y = 12; y < h; y += 24) for (let x = 12; x < w; x += 24) { c.beginPath(); c.arc(x, y, 2, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#8a5a3b';
  c.beginPath(); c.ellipse(w / 2, h * 1.02, w * 0.3, h * 0.42, 0, Math.PI, Math.PI * 2); c.fill();
  c.fillStyle = '#f0c8a0';
  c.beginPath(); c.arc(w / 2, h * 0.46, h * 0.21, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a2a1e';
  c.beginPath(); c.arc(w / 2, h * 0.4, h * 0.215, Math.PI * 1.02, Math.PI * 1.98); c.fill();
  bow(c, w / 2 + h * 0.14, h * 0.27, h * 0.07);
  drawBoothFrame(c, w, h, frame, time);
}

// the saved photo: the whole stage (what you saw inside the frame overlay),
// scaled down a touch, with the frame baked in
export function composeBoothPhoto(stage, frame, time = 0) {
  const tall = stage.height > stage.width;
  const w = tall ? 720 : 1280, h = tall ? 1280 : 720;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.drawImage(stage, 0, 0, w, h);
  drawBoothFrame(c, w, h, frame, time);
  return cv;
}

// ---- multi-photo layouts -------------------------------------------------------
// Pick how many photos, then a layout (strip, grid...), then a frame style.
// The layout is the whole printed sheet; the decorative frame borders it and
// the photos sit in cells inside, like the black "may" templates.
export const BOOTH_COUNTS = [1, 2, 3, 4, 6];
export const BOOTH_LAYOUTS = [
  { id: 'single',   name: 'single',         count: 1, cols: 1, rows: 1, w: 1280, h: 720 },
  { id: 'duo-side', name: 'side by side',   count: 2, cols: 2, rows: 1, w: 1440, h: 900 },
  { id: 'duo-stack',name: 'stacked pair',   count: 2, cols: 1, rows: 2, w: 900,  h: 1440 },
  { id: 'strip-3',  name: 'strip of 3',     count: 3, cols: 1, rows: 3, w: 680,  h: 1500 },
  { id: 'row-3',    name: 'row of 3',       count: 3, cols: 3, rows: 1, w: 1500, h: 680 },
  { id: 'strip-4',  name: 'strip of 4',     count: 4, cols: 1, rows: 4, w: 680,  h: 1880 },
  { id: 'grid-4',   name: 'grid of 4',      count: 4, cols: 2, rows: 2, w: 1120, h: 1480 },
  { id: 'grid-6',   name: 'grid of 6',      count: 6, cols: 2, rows: 3, w: 1120, h: 1640 },
  { id: 'wide-6',   name: 'wide grid of 6', count: 6, cols: 3, rows: 2, w: 1640, h: 1120 },
];
export const layoutsForCount = (n) => BOOTH_LAYOUTS.filter((l) => l.count === n);
export const boothLayout = (id) => BOOTH_LAYOUTS.find((l) => l.id === id) ?? BOOTH_LAYOUTS[0];

// cell rectangles inside the frame's inner window, in layout (output) pixels
export function layoutCells(layout, frame) {
  const { k, ix, iy, iw, ih } = frameGeo(layout.w, layout.h, frame);
  const gutter = 16 * k;
  const cw = (iw - gutter * (layout.cols - 1)) / layout.cols;
  const ch = (ih - gutter * (layout.rows - 1)) / layout.rows;
  const cells = [];
  for (let r = 0; r < layout.rows; r++)
    for (let c = 0; c < layout.cols; c++)
      cells.push({ x: ix + c * (cw + gutter), y: iy + r * (ch + gutter), w: cw, h: ch });
  return cells;
}

// where the layout sheet sits on the stage while posing (contain-fit, centred)
export function layoutRectOnStage(layout, stageW, stageH) {
  const s = Math.min((stageW * 0.97) / layout.w, (stageH * 0.97) / layout.h);
  const w = layout.w * s, h = layout.h * s;
  return { x: (stageW - w) / 2, y: (stageH - h) / 2, w, h, s };
}
export function cellsOnStage(layout, frame, stageW, stageH) {
  const rect = layoutRectOnStage(layout, stageW, stageH);
  return {
    rect,
    cells: layoutCells(layout, frame).map((c) => ({
      x: rect.x + c.x * rect.s, y: rect.y + c.y * rect.s, w: c.w * rect.s, h: c.h * rect.s,
    })),
  };
}

function pretendPhoto(c, x, y, w, h, seed) {
  const g = c.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#f3e3cf'); g.addColorStop(1, '#e2c9ac');
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = 'rgba(195,48,58,.16)';
  for (let yy = y + 12; yy < y + h; yy += 24)
    for (let xx = x + 12; xx < x + w; xx += 24) { c.beginPath(); c.arc(xx, yy, 2, 0, Math.PI * 2); c.fill(); }
  const cx = x + w / 2, headR = Math.min(w, h) * 0.21;
  c.fillStyle = '#8a5a3b';
  c.beginPath(); c.ellipse(cx, y + h * 1.02, w * 0.3, h * 0.42, 0, Math.PI, Math.PI * 2); c.fill();
  c.fillStyle = '#f0c8a0';
  c.beginPath(); c.arc(cx, y + h * 0.46, headR, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#3a2a1e';
  c.beginPath(); c.arc(cx, y + h * 0.4, headR * 1.02, Math.PI * 1.02, Math.PI * 1.98); c.fill();
  if (seed % 2 === 0) bow(c, cx + headR * 0.7, y + h * 0.27, headR * 0.34);
  c.restore();
}

// a layout picker thumbnail: pretend photos in the cells, frame over the top
export function drawLayoutPreview(cv, layout, frame, time = 0) {
  const c = cv.getContext('2d');
  const sx = cv.width / layout.w, sy = cv.height / layout.h;
  c.save();
  c.scale(sx, sy);
  c.fillStyle = frame.band;
  c.fillRect(0, 0, layout.w, layout.h);
  layoutCells(layout, frame).forEach((cell, i) => pretendPhoto(c, cell.x, cell.y, cell.w, cell.h, i));
  drawBoothFrame(c, layout.w, layout.h, frame, time);
  c.restore();
}

// the finished multi-photo sheet: shots in their cells, frame around it all
export function composeLayoutPhoto(shots, layout, frame, time = 0) {
  const cv = document.createElement('canvas');
  cv.width = layout.w; cv.height = layout.h;
  const c = cv.getContext('2d');
  c.fillStyle = frame.band;
  c.fillRect(0, 0, layout.w, layout.h);
  layoutCells(layout, frame).forEach((cell, i) => {
    const shot = shots[i];
    if (shot) {
      // cover-crop the shot into the cell
      const s = Math.max(cell.w / shot.width, cell.h / shot.height);
      const dw = shot.width * s, dh = shot.height * s;
      c.save();
      c.beginPath(); c.rect(cell.x, cell.y, cell.w, cell.h); c.clip();
      c.drawImage(shot, cell.x + (cell.w - dw) / 2, cell.y + (cell.h - dh) / 2, dw, dh);
      c.restore();
    } else {
      c.fillStyle = '#fbf6ec';
      c.fillRect(cell.x, cell.y, cell.w, cell.h);
    }
    c.strokeStyle = 'rgba(20,12,8,.55)';
    c.lineWidth = Math.max(2, Math.min(layout.w, layout.h) / 360);
    c.strokeRect(cell.x, cell.y, cell.w, cell.h);
  });
  drawBoothFrame(c, layout.w, layout.h, frame, time);
  return cv;
}
