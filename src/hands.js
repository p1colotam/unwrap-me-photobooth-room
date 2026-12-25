// Hand tracking -> what the hands are doing. Pure logic (no DOM), so it runs in
// Node tests with synthetic hands (test/hands.test.js, src/synth.js).
//
// Input each update: hands as 21 landmarks already in stage px (mirrored, so they
// line up with what you see), plus MediaPipe's 3D world landmarks when there are
// any. Distances are in units of `s`, the size of the palm, so the same thresholds
// work near or far. Landmarks: 0 wrist, 1-4 thumb, 5-8 index, 9-12 middle,
// 13-16 ring, 17-20 pinky.
//
// What comes out:
//   strokes  'tear' (pointing: your fingertip tears a line), 'rip' (a flat hand
//            swiped fast: a wide rip)
//   events   'pinch' / 'unpinch' (the thumb on any fingertip, or all four bunched
//            onto it: grab a scrap, or the bow's tail, and let go), 'scrunch' (a
//            pinch that closes into a bunch: crumple what you're holding),
//            'rattle' (a fist shaken side to side: each change of direction),
//            'ripOpen' (pinch or fist with both hands together, pull them apart),
//            'wrap' (two flat hands wide apart, swept in to the middle)

const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const D3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

export const CFG = {
  confirmFrames: 2,
  lostMs: 240,
  matchDist: 3.2,
  strokeGapMs: 300,
  penGraceMs: 220, // pointing keeps tearing through a brief pose flicker, then lets go
  // pinch: thumb and index tips together, the index not curled into a fist
  pinchOn: 0.32, // tip gap in palms (wider = pinch recognised sooner)
  pinchOff: 0.50,
  pinchIndexMin: 0.55, // finger straightness: below this it's a curled knuckle, not a pinch
  pinchOffFrames: 3,
  // all four fingertips bunched onto the thumb (a handful), the tips out in front, not curled into a fist
  bunchGap: 0.50,
  bunchOff: 0.68,
  bunchReach: 1.02,
  // rip: a flat hand moving at least this fast (palms per second)
  ripSpeed: 2.6, // flat-hand swipe speed that rips
  // shake: a fist going side to side
  shakeWindowMs: 650,
  shakeRate: 2.8,
  shakeReversals: 2,
  // rip it open: both hands grabbing close together, then pulled apart
  openClose: 3.6,
  openFar: 5.2,
  openFrac: 0.28,
  openWithinMs: 1100,
  openCooldownMs: 2000,
  // wrap up: two flat hands far apart swept together
  wrapFarFrac: 0.42,
  wrapClose: 3.2,
  wrapWithinMs: 1300,
  wrapCooldownMs: 2600,
};

const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
export function straightness(q, dist = D3) {
  return FINGERS.map(([m, p, d, t]) => dist(q[m], q[t]) / ((dist(q[m], q[p]) + dist(q[p], q[d]) + dist(q[d], q[t])) || 1));
}
export const STRAIGHT = { on: 0.82, curl: 0.72, indexOn: 0.78, indexOff: 0.68 };

export function features(p, w3 = null) {
  const s = (D(p[0], p[9]) + D(p[0], p[5]) + D(p[0], p[17]) + D(p[5], p[17]) * 1.3) / 4 || 1;
  const q = w3 ?? p;
  const dist = w3 ? D3 : D;
  const st = straightness(q, dist);
  // the pinch gap, in palms (3D when we have it: a pinch pointing at the camera still reads)
  const palm3 = (dist(q[0], q[9]) + dist(q[0], q[5]) + dist(q[0], q[17]) + dist(q[5], q[17]) * 1.3) / 4 || 1;
  const f = {
    s,
    st,
    gap: dist(q[4], q[8]) / palm3,
    // the thumb tip to each fingertip (index, middle, ring, pinky), in palms
    gaps: [8, 12, 16, 20].map((i) => dist(q[4], q[i]) / palm3),
    reach: [dist(q[0], q[8]), dist(q[0], q[12]), dist(q[0], q[16]), dist(q[0], q[20])],
    tipReach: ([8, 12, 16, 20].reduce((a, i) => a + dist(q[0], q[i]), 0) / 4) / palm3,
    ext: st.map((v) => v > STRAIGHT.on),
    curl: st.map((v) => v < STRAIGHT.curl),
    palm: {
      x: (p[0].x + p[5].x + p[9].x * 2 + p[13].x + p[17].x) / 6,
      y: (p[0].y + p[5].y + p[9].y * 2 + p[13].y + p[17].y) / 6,
    },
  };
  f.ext[0] = st[0] > STRAIGHT.indexOn;
  count(f);
  return f;
}
function count(f) {
  f.nExt = f.ext.filter(Boolean).length;
  f.nCurl = f.curl.filter(Boolean).length;
}

// 'open' | 'point' | 'fist' | 'other'
export function classify(f) {
  const [i, m, r, k] = f.ext;
  if (f.nExt >= 4) return 'open';
  if (i && m && r) return 'open';
  if (i && !(r && k) && !m) return 'point';
  if (i && m && !r && !k) return 'point'; // two fingers tear too
  if (!i && f.nCurl >= 3) return 'fist';
  return 'other';
}

class OneEuro {
  constructor(minCutoff = 1.6, beta = 0.008, dCutoff = 1.2) {
    Object.assign(this, { minCutoff, beta, dCutoff, x: null, dx: 0, t: 0 });
  }
  static a(cutoff, dt) { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); }
  filter(v, t) {
    if (this.x == null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, (t - this.t) / 1000);
    this.t = t;
    const d = (v - this.x) / dt;
    this.dx += OneEuro.a(this.dCutoff, dt) * (d - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.a(cutoff, dt) * (v - this.x);
    return this.x;
  }
}
class Smooth2 {
  constructor(minCutoff, beta) { this.fx = new OneEuro(minCutoff, beta); this.fy = new OneEuro(minCutoff, beta); }
  at(pt, t) { return { x: this.fx.filter(pt.x, t), y: this.fy.filter(pt.y, t) }; }
}

// side-to-side motion over the last window: travel per second (palms) and reversals
function oscillation(hist, now, windowMs) {
  const h = hist.filter((e) => now - e.t <= windowMs);
  if (h.length < 4) return { rate: 0, rev: 0, lastRevAt: 0 };
  let tx = 0;
  for (let i = 1; i < h.length; i++) tx += Math.abs(h[i].c.x - h[i - 1].c.x) / h[i].s;
  let rev = 0, dir = 0, lastRevAt = 0;
  for (let i = 1; i < h.length; i++) {
    const d = (h[i].c.x - h[i - 1].c.x) / h[i].s;
    if (Math.abs(d) < 0.03) continue;
    const sg = Math.sign(d);
    if (dir && sg !== dir) { rev++; lastRevAt = h[i].t; }
    dir = sg;
  }
  const span = Math.max(0.15, (h[h.length - 1].t - h[0].t) / 1000);
  return { rate: tx / span, rev, lastRevAt };
}

// which way (and how fast) a hand was going just now, px per second
function velocity(t, now) {
  const h = t.hist.filter((e) => now - e.t < 160);
  if (h.length < 2) return { x: 0, y: 0 };
  const dt = Math.max(0.04, (h[h.length - 1].t - h[0].t) / 1000);
  return { x: (h[h.length - 1].c.x - h[0].c.x) / dt, y: (h[h.length - 1].c.y - h[0].c.y) / dt };
}

let nextId = 1;

export class GestureEngine {
  constructor(cfg = CFG) {
    this.cfg = cfg;
    this.tracks = new Map();
    this.sepHist = [];
    this.openCoolUntil = 0;
    this.wrapCoolUntil = 0;
    this.shake = { active: false, level: 0, x: 0, y: 0 };
  }

  reset() {
    this.tracks.clear();
    this.sepHist = [];
  }

  // hands: [{ p: [21 x {x, y}], w?: world landmarks }] in stage px.
  // ctx: { ref: camera width in stage px, busy, tearR }
  update(hands, now, ctx = {}) {
    const cfg = this.cfg;
    const events = [];
    const strokes = [];

    // ---- match hands to tracks ----
    const seen = new Set();
    for (const h of hands) {
      const f = features(h.p, h.w);
      let best = null, bd = Infinity;
      for (const t of this.tracks.values()) {
        if (seen.has(t.id)) continue;
        const d = D(t.c, f.palm) / Math.max(t.s, f.s);
        if (d < bd) { bd = d; best = t; }
      }
      let t = best && bd < cfg.matchDist ? best : null;
      if (!t) {
        t = { id: nextId++, pose: 'none', cand: null, candN: 0, hist: [], tip: new Smooth2(2.2, 0.02), palmF: new Smooth2(), pinchF: new Smooth2(1.4, 0.01), prev: null, pinching: false, pinchN: 0, firstSeen: now, lastRattle: 0 };
        this.tracks.set(t.id, t);
      }
      seen.add(t.id);
      t.p = h.p;
      t.f = f;
      t.s = f.s;
      t.c = f.palm;
      t.lastSeen = now;
      if (t.idxOn && f.st[0] > STRAIGHT.indexOff) { f.ext[0] = true; f.curl[0] = false; count(f); }
      t.idxOn = f.ext[0];
      t.raw = classify(f);
      if (t.raw === t.cand) t.candN++;
      else { t.cand = t.raw; t.candN = 1; }
      if (t.candN >= cfg.confirmFrames && t.pose !== t.cand) { t.pose = t.cand; t.poseSince = now; }
      // pinch: the thumb on any fingertip (that finger not curled into a fist), or all
      // four bunched onto it. With hysteresis: on fast, off only after a few frames apart.
      const bunchy = Math.max(...f.gaps) < cfg.bunchGap && f.tipReach > cfg.bunchReach;
      let finger = -1;
      f.gaps.forEach((g, i) => { if (g < cfg.pinchOn && f.st[i] > cfg.pinchIndexMin && (finger < 0 || g < f.gaps[finger])) finger = i; });
      const pointingNow = t.raw === 'point' && !bunchy;
      const pinchy = bunchy || (finger >= 0 && (!pointingNow || f.gaps[finger] < 0.2));
      const held = t.pinchFinger >= 0 ? t.pinchFinger : 0;
      const apart = t.grip === 'bunch'
        ? Math.max(...f.gaps) > cfg.bunchOff && f.gaps.every((g) => g > cfg.pinchOff)
        : f.gaps[held] > cfg.pinchOff || f.st[held] < cfg.pinchIndexMin * 0.8;
      if (!t.pinching) {
        t.pinchN = pinchy ? t.pinchN + 1 : 0;
        if (t.pinchN >= cfg.confirmFrames) {
          t.pinching = true; t.pinchN = 0; t.pinchStart = true;
          t.grip = bunchy ? 'bunch' : 'pinch';
          t.pinchFinger = bunchy ? -1 : finger;
        }
      } else {
        t.pinchN = apart ? t.pinchN + 1 : 0;
        if (t.pinchN >= cfg.pinchOffFrames) { t.pinching = false; t.pinchN = 0; t.pinchEnd = true; }
        // a pinch that closes into a bunch: scrunch what you're holding
        else if (t.grip === 'pinch' && bunchy) { t.bunchN = (t.bunchN ?? 0) + 1; if (t.bunchN >= cfg.confirmFrames) { t.grip = 'bunch'; t.pinchFinger = -1; t.scrunch = true; } }
        else t.bunchN = 0;
      }
      t.hist.push({ t: now, c: { ...f.palm }, s: f.s });
      while (t.hist.length && now - t.hist[0].t > 1200) t.hist.shift();
    }

    // ---- per hand ----
    for (const t of this.tracks.values()) {
      if (!seen.has(t.id)) {
        if (now - t.lastSeen > cfg.lostMs) {
          if (t.pinching) events.push({ type: 'unpinch', id: t.id, x: t.view?.pinch.x ?? t.c.x, y: t.view?.pinch.y ?? t.c.y, lost: true, v: velocity(t, t.lastSeen) });
          this.tracks.delete(t.id);
        }
        continue;
      }
      const tip = t.tip.at(t.p[8], now);
      const palm = t.palmF.at(t.c, now);
      // where the pinch is: between the thumb and that fingertip, or the middle of the bunch
      const fi = t.pinching && t.grip === 'pinch' && t.pinchFinger >= 0 ? [8, 12, 16, 20][t.pinchFinger] : 8;
      const pp = t.pinching && t.grip === 'bunch'
        ? { x: (t.p[4].x * 2 + t.p[8].x + t.p[12].x + t.p[16].x + t.p[20].x) / 6, y: (t.p[4].y * 2 + t.p[8].y + t.p[12].y + t.p[16].y + t.p[20].y) / 6 }
        : { x: (t.p[4].x + t.p[fi].x) / 2, y: (t.p[4].y + t.p[fi].y) / 2 };
      const pinch = t.pinchF.at(pp, now);
      t.view = { tip, palm, pinch };
      if (t.pinchStart) { t.pinchStart = false; events.push({ type: 'pinch', id: t.id, x: pinch.x, y: pinch.y, s: t.s, grip: t.grip, gap: t.grip === 'pinch' && t.pinchFinger >= 0 ? t.f.gaps[t.pinchFinger] : Math.min(...t.f.gaps), finger: t.pinchFinger }); }
      if (t.scrunch) { t.scrunch = false; events.push({ type: 'scrunch', id: t.id, x: pinch.x, y: pinch.y }); }
      if (t.pinchEnd) { t.pinchEnd = false; events.push({ type: 'unpinch', id: t.id, x: pinch.x, y: pinch.y, grip: t.grip, v: velocity(t, now) }); }

      // pointing tears a line; a flat hand swiped fast rips a wide strip
      if (t.pose === 'point' && !t.pinching) t.pointAt = now;
      const stop = t.pinching || ['fist', 'open'].includes(t.raw) || t.pose === 'open';
      const pointing = !stop && (t.pose === 'point' || now - (t.pointAt ?? -1e9) < cfg.penGraceMs);
      const ph = t.hist.filter((e) => now - e.t < 140);
      const palmSpeed = ph.length > 1 ? D(ph[0].c, ph[ph.length - 1].c) / Math.max(0.03, (ph[ph.length - 1].t - ph[0].t) / 1000) / t.s : 0;
      let kind = null, at = null, r = 0;
      if (!ctx.busy) {
        if (pointing) { kind = 'tear'; at = tip; r = ctx.tearR ?? t.s * 0.18; }
        else if (t.pose === 'open' && !t.pinching && palmSpeed > cfg.ripSpeed) { kind = 'rip'; at = palm; r = t.s * 0.45; } // a moderate strip, not a huge swathe
      }
      const cont = kind && t.prev && t.prev.kind === kind && now - t.prev.t < cfg.strokeGapMs && D(t.prev.at, at) < t.s * 4;
      const speed = cont ? D(t.prev.at, at) / Math.max(1, now - t.prev.t) * 1000 / t.s : 0;
      const seg = (a, b) => strokes.push({ id: t.id, kind, x0: a.x, y0: a.y, x1: b.x, y1: b.y, r, s: t.s, speed });
      if (kind === 'tear') {
        // a smooth curve through the fingertip samples, not straight jumps
        if (!cont) { t.pen = [at]; seg(at, at); }
        else {
          t.pen.push(at);
          if (t.pen.length > 3) t.pen.shift();
          const q = t.pen;
          const m01 = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 };
          if (q.length === 2) seg(q[0], m01);
          else {
            const a = m01, c = q[1], b = { x: (q[1].x + q[2].x) / 2, y: (q[1].y + q[2].y) / 2 };
            const n = Math.max(1, Math.min(24, Math.ceil((D(a, c) + D(c, b)) / Math.max(3, r * 0.6))));
            let prev = a;
            for (let i = 1; i <= n; i++) {
              const u = i / n, v = 1 - u;
              const pt = { x: v * v * a.x + 2 * v * u * c.x + u * u * b.x, y: v * v * a.y + 2 * v * u * c.y + u * u * b.y };
              seg(prev, pt);
              prev = pt;
            }
          }
        }
      } else if (kind) seg(cont ? t.prev.at : at, at);
      t.prev = kind ? { kind, at, t: now } : (t.prev && now - t.prev.t < cfg.strokeGapMs ? t.prev : null);

      // a fist shaken side to side: rattle the present
      if (t.pose === 'fist' && !t.pinching) {
        const o = oscillation(t.hist, now, cfg.shakeWindowMs);
        if (o.rate > cfg.shakeRate && o.rev >= cfg.shakeReversals && o.lastRevAt > t.lastRattle) {
          t.lastRattle = o.lastRevAt;
          events.push({ type: 'rattle', id: t.id, x: palm.x, y: palm.y, level: Math.min(1, o.rate / 8) });
        }
      }
    }

    // ---- both hands ----
    const live = [...this.tracks.values()].filter((t) => now - t.lastSeen < 120).sort((a, b) => b.s - a.s);
    let ripReady = null, wrapReady = null;
    if (live.length >= 2) {
      const [a, b] = live.slice(0, 2).sort((u, v) => u.c.x - v.c.x); // left, right on screen
      const s = (a.s + b.s) / 2;
      const sep = (b.c.x - a.c.x) / s;
      const frac = ctx.ref ? (b.c.x - a.c.x) / ctx.ref : 1;
      const grabbing = (t) => t.pinching || t.pose === 'fist' || t.raw === 'fist';
      const flat = (t) => !t.pinching && (t.raw === 'open' || t.f.nExt >= 3);
      const g = grabbing(a) && grabbing(b), o = flat(a) && flat(b);
      this.sepHist.push({ t: now, sep, frac, ax: a.c.x, bx: b.c.x, g, o, s });
      while (this.sepHist.length && now - this.sepHist[0].t > Math.max(cfg.openWithinMs, cfg.wrapWithinMs)) this.sepHist.shift();
      if (g && sep < cfg.openClose) ripReady = { x: (a.c.x + b.c.x) / 2, y: (a.c.y + b.c.y) / 2, s };
      if (o && frac > cfg.wrapFarFrac) wrapReady = { ax: a.c.x, bx: b.c.x, y: (a.c.y + b.c.y) / 2, s };

      // rip it open
      const gStart = this.sepHist.find((h) => h.g && h.sep < cfg.openClose && now - h.t <= cfg.openWithinMs);
      if (
        !ctx.busy && g && gStart && sep > cfg.openFar && frac > cfg.openFrac &&
        a.c.x < gStart.ax - 0.8 * s && b.c.x > gStart.bx + 0.8 * s && now > this.openCoolUntil
      ) {
        this.openCoolUntil = now + cfg.openCooldownMs;
        this.sepHist = [];
        events.push({ type: 'ripOpen', x: (gStart.ax + gStart.bx) / 2, y: (a.c.y + b.c.y) / 2, s, ids: [a.id, b.id] });
      }
      // wrap yourself up
      const oStart = this.sepHist.find((h) => h.o && h.frac > cfg.wrapFarFrac && now - h.t <= cfg.wrapWithinMs);
      if (
        !ctx.busy && o && oStart && sep < cfg.wrapClose &&
        a.c.x > oStart.ax + 1.2 * s && b.c.x < oStart.bx - 1.2 * s && now > this.wrapCoolUntil
      ) {
        this.wrapCoolUntil = now + cfg.wrapCooldownMs;
        this.sepHist = [];
        events.push({ type: 'wrap', x: (a.c.x + b.c.x) / 2, y: (a.c.y + b.c.y) / 2 });
      }
    } else if (this.sepHist.length && now - this.sepHist[this.sepHist.length - 1].t > 400) {
      this.sepHist = [];
    }

    const out = [...this.tracks.values()].filter((t) => seen.has(t.id)).map((t) => ({
      id: t.id, pose: t.pose, raw: t.raw, s: t.s, p: t.p, c: t.c, view: t.view, st: t.f.st, gap: t.f.gap, gaps: t.f.gaps, pinching: t.pinching, grip: t.pinching ? t.grip : null,
    }));
    return { events, strokes, hands: out, ripReady, wrapReady };
  }
}
