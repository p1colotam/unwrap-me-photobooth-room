// Synthetic hands (21 landmarks in stage px) for debug mode and the tests.
// Fingers point up; units are palms (wrist -> middle knuckle).

const OPEN = [
  [0, 0], [-0.35, -0.2], [-0.6, -0.45], [-0.82, -0.68], [-0.98, -0.88], // thumb
  [-0.32, -0.95], [-0.38, -1.38], [-0.41, -1.62], [-0.44, -1.84], // index
  [0, -1.0], [0, -1.48], [0, -1.75], [0, -1.98], // middle
  [0.26, -0.94], [0.3, -1.36], [0.33, -1.6], [0.35, -1.8], // ring
  [0.48, -0.84], [0.56, -1.14], [0.61, -1.32], [0.65, -1.5], // pinky
];
const CURLED = {
  1: [[-0.36, -1.25], [-0.3, -1.05], [-0.26, -0.9]],
  2: [[0, -1.3], [0.02, -1.08], [0.03, -0.92]],
  3: [[0.28, -1.24], [0.27, -1.04], [0.25, -0.9]],
  4: [[0.52, -1.06], [0.5, -0.92], [0.47, -0.8]],
};
const POSES = {
  open: [true, true, true, true],
  point: [true, false, false, false],
  two: [true, true, false, false],
  three: [true, true, true, false],
  fist: [false, false, false, false],
  pinch: [true, false, false, false], // the index is set by hand below
  bunch: [true, true, true, true], // all four fingertips onto the thumb, set below
};

// anchor: where (x, y) is: 'tip' = index fingertip, 'pen' = between thumb and index tips, 'palm' = palm centre
export function makeHand(x, y, s, pose = 'open', { flip = false, anchor = 'palm', tilt = 0 } = {}) {
  const pts = OPEN.map((q) => [...q]);
  const fingers = POSES[pose] ?? POSES.open;
  fingers.forEach((up, i) => {
    if (up) return;
    const base = 5 + i * 4;
    CURLED[i + 1].forEach((q, j) => (pts[base + 1 + j] = [...q]));
  });
  if (pose === 'fist') { pts[3] = [-0.55, -0.7]; pts[4] = [-0.3, -0.8]; }
  if (pose === 'pinch') { // thumb and index tips touching, the others relaxed
    [[2, -0.6, -0.5], [3, -0.72, -0.86], [4, -0.66, -1.24], [6, -0.46, -1.3], [7, -0.6, -1.38], [8, -0.68, -1.3]].forEach(([j, a, b]) => (pts[j] = [a, b]));
  }
  if (pose === 'bunch') { // a handful: every fingertip meets the thumb in front of the palm
    [[2, -0.55, -0.55], [3, -0.55, -0.88], [4, -0.36, -1.12],
      [6, -0.36, -1.36], [7, -0.4, -1.32], [8, -0.34, -1.2],
      [10, 0, -1.45], [11, -0.12, -1.42], [12, -0.24, -1.24],
      [14, 0.28, -1.32], [15, 0.14, -1.34], [16, -0.1, -1.24],
      [18, 0.52, -1.1], [19, 0.36, -1.18], [20, 0.04, -1.16]].forEach(([j, a, b]) => (pts[j] = [a, b]));
  }
  const c = Math.cos(tilt), sn = Math.sin(tilt);
  const local = pts.map(([px, py]) => {
    const fx = flip ? -px : px;
    return { x: (fx * c - py * sn) * s, y: (fx * sn + py * c) * s };
  });
  const a = anchor === 'tip'
    ? local[8]
    : anchor === 'pen' && pose === 'bunch'
    ? { x: (local[4].x * 2 + local[8].x + local[12].x + local[16].x + local[20].x) / 6, y: (local[4].y * 2 + local[8].y + local[12].y + local[16].y + local[20].y) / 6 }
    : anchor === 'pen'
    ? { x: (local[4].x + local[8].x) / 2, y: (local[4].y + local[8].y) / 2 }
    : { x: (local[0].x + local[5].x + local[9].x * 2 + local[13].x + local[17].x) / 6, y: (local[0].y + local[5].y + local[9].y * 2 + local[13].y + local[17].y) / 6 };
  return local.map((q) => ({ x: x + q.x - a.x, y: y + q.y - a.y }));
}

// Scripted gestures for debug mode. Each returns the hands at time t (ms since
// start), or null once it's over.
export const SCRIPTS = {
  // fist (scoop), push it at the screen (it grows), open: a throw
  throw: (t, at, s) => {
    if (t > 640) return null;
    if (t < 180) return [makeHand(at.x, at.y, s, 'fist')];
    if (t < 480) return [makeHand(at.x, at.y, s * (1 + 0.5 * (t - 180) / 300), 'fist')];
    return [makeHand(at.x, at.y, s * 1.5, 'open')];
  },
  // fist held, then opened without a push: a lob
  lob: (t, at, s) => {
    if (t > 760) return null;
    return [makeHand(at.x, at.y, s, t < 560 ? 'fist' : 'open')];
  },
  // two hands close together moving fast up and down against each other
  rub: (t, at, s) => {
    const o = Math.sin((t / 1000) * 2 * Math.PI * 3.2) * 0.42 * s;
    return [
      makeHand(at.x - 0.55 * s, at.y + o, s, 'open', { tilt: 0.5 }),
      makeHand(at.x + 0.55 * s, at.y - o, s, 'open', { flip: true, tilt: -0.5 }),
    ];
  },
  // both open palms together in the middle, then swept apart
  open: (t, at, s, ref) => {
    if (t > 820) return null;
    const k = Math.min(1, Math.max(0, (t - 260) / 420));
    const e = k * k * (3 - 2 * k);
    const half = 0.9 * s + e * (ref * 0.3 - 0.9 * s);
    return [
      makeHand(at.x - half, at.y, s, 'open'),
      makeHand(at.x + half, at.y, s, 'open', { flip: true }),
    ];
  },
};
