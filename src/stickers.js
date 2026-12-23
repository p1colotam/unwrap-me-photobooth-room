// The sticker on each paper ("do not open till the 25th"). Pinch it to peel it off;
// let go and it flies to the nearest free spot on your face (a cheek, your forehead,
// your chin) and stays there, following you. Each new paper brings a new one, so you can
// collect them. Pinch one on your face to peel it off again and move it.
import { drawSticker } from './paper.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const rnd = (a = 0, b = 1) => a + Math.random() * (b - a);
// where on a face a sticker can go, as face.spots keys (see app.js readFace)
const SPOTS = ['cheekA', 'cheekB', 'brow', 'chin'];
const MAX_ON_FACE = 4;

export function stickerSprite(spec, R) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(R * 2.4);
  drawSticker(cv.getContext('2d'), spec, cv.width / 2, cv.height / 2, R, 0);
  return { canvas: cv, R };
}

export class Stickers {
  constructor() {
    this.onPaper = null; // { sprite, x, y, rot, pop }
    this.held = new Map(); // hand id -> sticker
    this.placed = []; // on your face (or on the screen, if there was no face)
    this.loose = []; // falling off
  }
  resize(W, H) {
    this.W = W;
    this.H = H;
    this.k = Math.min(W, H) / 1080;
    this.onPaper = null;
    this.held.clear();
    this.placed = [];
    this.loose = [];
  }

  // a new paper: its sticker, stuck on at (x, y)
  setPaper(sprite, x, y, rot = -0.2, popIn = false) {
    this.onPaper = { sprite, x, y, rot, pop: popIn ? 0 : 1 };
  }

  // pinch here: peel the sticker off the paper, or one off your face
  grab(id, x, y, face) {
    const p = this.onPaper;
    if (p && Math.hypot(x - p.x, y - p.y) < p.sprite.R * 1.15) {
      this.onPaper = null;
      this.held.set(id, { sprite: p.sprite, x: p.x, y: p.y, rot: p.rot, ox: p.x - x, oy: p.y - y, peel: 0, scale: 1 });
      return 'paper';
    }
    for (let i = this.placed.length - 1; i >= 0; i--) {
      const s = this.placed[i];
      const at = this.where(s, face);
      if (Math.hypot(x - at.x, y - at.y) < at.r * 1.2) {
        this.placed.splice(i, 1);
        this.held.set(id, { sprite: s.sprite, x: at.x, y: at.y, rot: at.rot, ox: at.x - x, oy: at.y - y, peel: 0, scale: at.r / s.sprite.R });
        return 'face';
      }
    }
    return null;
  }
  move(id, x, y, dt) {
    const s = this.held.get(id);
    if (!s) return;
    s.ox *= Math.exp(-dt * 4); // it slides round to hang from your fingertips
    s.oy += (s.sprite.R * 0.7 - s.oy) * Math.min(1, dt * 4);
    s.x += (x + s.ox - s.x) * Math.min(1, dt * 20);
    s.y += (y + s.oy - s.y) * Math.min(1, dt * 20);
    s.peel = Math.min(1, s.peel + dt * 5);
  }
  // let go: off to your face
  release(id, face, now) {
    const s = this.held.get(id);
    if (!s) return false;
    this.held.delete(id);
    const fresh = face && now - face.at < 700;
    let spot = null;
    if (fresh) {
      const used = new Set(this.placed.map((p) => p.spot));
      const free = SPOTS.filter((k) => !used.has(k) && face.spots?.[k]);
      const pool = free.length ? free : SPOTS.filter((k) => face.spots?.[k]);
      spot = pool.sort((a, b) => Math.hypot(face.spots[a].x - s.x, face.spots[a].y - s.y) - Math.hypot(face.spots[b].x - s.x, face.spots[b].y - s.y))[0] ?? null;
      if (spot && !free.length) { const old = this.placed.findIndex((p) => p.spot === spot); if (old >= 0) this.dropOff(this.placed.splice(old, 1)[0], face); }
    }
    this.placed.push({ sprite: s.sprite, spot, from: { x: s.x, y: s.y, rot: s.rot, scale: s.scale }, t: 0, tilt: rnd(-0.35, 0.35), x: s.x, y: s.y });
    if (this.placed.length > MAX_ON_FACE) this.dropOff(this.placed.shift(), face);
    return true;
  }
  dropOff(s, face) {
    const at = this.where(s, face);
    this.loose.push({ sprite: s.sprite, x: at.x, y: at.y, rot: at.rot, r: at.r, vx: rnd(-150, 150) * this.k, vy: -200 * this.k, vr: rnd(-4, 4) });
  }
  // the paper under it got torn away (or ripped open): it falls with it
  fallFromPaper() {
    const p = this.onPaper;
    if (!p) return;
    this.onPaper = null;
    this.loose.push({ sprite: p.sprite, x: p.x, y: p.y, rot: p.rot, r: p.sprite.R, vx: rnd(-120, 120) * this.k, vy: -120 * this.k, vr: rnd(-3, 3) });
  }

  // where a placed sticker is drawn right now: on its spot on your face, or where it was left
  where(s, face) {
    const fresh = face && s.spot && face.spots?.[s.spot];
    if (!fresh) return { x: s.x, y: s.y, rot: s.tilt ?? 0, r: s.sprite.R * (s.from?.scale ?? 1) };
    const sp = face.spots[s.spot];
    const r = face.w * 0.15;
    return { x: sp.x, y: sp.y, rot: (face.roll ?? 0) + s.tilt, r };
  }

  update(dt, face, now, paperAt) {
    const p = this.onPaper;
    if (p) {
      p.pop = Math.min(1, p.pop + dt * 3);
      if (paperAt(p.x, p.y) < 0.3) this.fallFromPaper();
    }
    const fresh = face && now - face.at < 700 ? face : null;
    for (const s of this.placed) {
      s.t += dt;
      if (fresh && s.spot) { const at = this.where(s, fresh); s.x = at.x; s.y = at.y; }
    }
    this.face = fresh;
    const g = 1800 * this.k;
    for (const l of this.loose) { l.vy += g * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.rot += l.vr * dt; }
    this.loose = this.loose.filter((l) => l.y < this.H + l.r * 2);
  }

  drawOne(c, sprite, x, y, rot, scale, { lift = 0, curl = 0 } = {}) {
    const cv = sprite.canvas;
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.scale(scale, scale * (1 - curl * 0.18));
    if (lift) {
      c.shadowColor = 'rgba(30,15,5,0.35)';
      c.shadowBlur = 16 * lift * this.k;
      c.shadowOffsetY = 12 * lift * this.k;
    }
    c.drawImage(cv, -cv.width / 2, -cv.height / 2);
    c.restore();
  }

  // the one still stuck on the paper (drawn under the ribbon)
  drawPaper(c) {
    const p = this.onPaper;
    if (!p) return;
    const t = p.pop, s = t < 1 ? 1 + Math.sin(t * Math.PI) * 0.25 - (1 - t) * 0.6 : 1;
    if (s > 0.02) this.drawOne(c, p.sprite, p.x, p.y, p.rot, s);
  }

  // the ones in your fingers, on your face, and falling (drawn on top)
  drawTop(c) {
    for (const l of this.loose) this.drawOne(c, l.sprite, l.x, l.y, l.rot, l.r / l.sprite.R, { lift: 0.4 });
    for (const s of this.placed) {
      const at = this.where(s, this.face);
      // it flies from your fingers to its spot, then lands with a little squash
      const k = clamp(s.t / 0.35), e = 1 - Math.pow(1 - k, 3);
      const x = s.from.x + (at.x - s.from.x) * e, y = s.from.y + (at.y - s.from.y) * e;
      const r0 = s.sprite.R * s.from.scale;
      const r = r0 + (at.r - r0) * e;
      const squash = k < 1 ? 1 : 1 + Math.max(0, 0.15 * Math.sin((s.t - 0.35) * 20) * Math.exp(-(s.t - 0.35) * 8));
      this.drawOne(c, s.sprite, x, y, s.from.rot + (at.rot - s.from.rot) * e, (r / s.sprite.R) * squash, { lift: 1 - e });
    }
    for (const s of this.held.values()) this.drawOne(c, s.sprite, s.x, s.y, s.rot + Math.sin(s.peel * 3) * 0.05, s.scale * 1.06, { lift: 1, curl: s.peel });
  }
}
