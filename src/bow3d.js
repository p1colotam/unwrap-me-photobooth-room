// A real-looking bow. The ribbon is built as 3D strips (two loops, the knot, two tails
// with a V cut, or a twisted cord for baker's twine), lit like satin: a bright sheen
// running across the ribbon that slides along it as it bends, soft shadows the loops
// cast on each other, gathered pleats into the knot. It's rendered small in WebGL and
// handed back as a canvas, so the 2D stage draws it like a sprite.

const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- vectors -------------------------------------------------------------------------------
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rotAbout = (v, axis, ang) => { // Rodrigues
  const c = Math.cos(ang), s = Math.sin(ang);
  return add(add(mul(v, c), mul(cross(axis, v), s)), mul(axis, dot(axis, v) * (1 - c)));
};

const LIGHT = norm([-0.52, -0.54, 0.68]); // from the top left, like the paper's crinkles (even on both bands)

// ---- geometry ------------------------------------------------------------------------------

// A mesh being built: interleaved pos3 nor3 tan3 uv2 ao1.
function newMesh() { return { v: [], i: [], n: 0 }; }

// A ribbon strip. at(t) -> { p, b (across), w (width), ao, c (a point inside the curl, to
// say which way is "out") }. shape(s, t, f) -> how far to push each point out along the
// face normal (cupping, pleats, creases). notch: depth of a V cut at the far end (px).
function strip(m, rows, cols, at, { shape = null, notch = 0, aoS = null } = {}) {
  const P = [], F = [];
  for (let r = 0; r <= rows; r++) F.push(at(r / rows));
  let arc = 0;
  const arcs = [0];
  for (let r = 1; r <= rows; r++) { arc += Math.hypot(...sub(F[r].p, F[r - 1].p)); arcs.push(arc); }
  for (let r = 0; r <= rows; r++) {
    const f = F[r];
    const T = norm(sub(F[Math.min(rows, r + 1)].p, F[Math.max(0, r - 1)].p));
    const b = norm(sub(f.b, mul(T, dot(f.b, T))));
    let n = norm(cross(T, b));
    if (f.c && dot(n, sub(f.p, f.c)) < 0) n = mul(n, -1);
    const row = [];
    for (let j = 0; j < cols; j++) {
      const s = j / (cols - 1);
      let p = add(f.p, mul(b, (s - 0.5) * f.w));
      if (shape) p = add(p, mul(n, shape(s, r / rows, f)));
      if (notch && r === rows) p = sub(p, mul(T, notch * (1 - Math.abs(2 * s - 1))));
      if (notch && r === rows - 1) p = sub(p, mul(T, notch * 0.5 * (1 - Math.abs(2 * s - 1))));
      row.push({ p, s, t: arcs[r], ao: (f.ao ?? 1) * (aoS ? aoS(s, r / rows) : 1) });
    }
    P.push(row);
  }
  emitGrid(m, P, rows, cols, false);
}

// A round cord (twine). at(t) -> { p, r }.
function tube(m, rows, ring, at, { ao = null } = {}) {
  const P = [], C = [];
  for (let r = 0; r <= rows; r++) C.push(at(r / rows));
  let arc = 0;
  const arcs = [0];
  for (let r = 1; r <= rows; r++) { arc += Math.hypot(...sub(C[r].p, C[r - 1].p)); arcs.push(arc); }
  let n1prev = null;
  for (let r = 0; r <= rows; r++) {
    const T = norm(sub(C[Math.min(rows, r + 1)].p, C[Math.max(0, r - 1)].p));
    let n1 = n1prev ? norm(sub(n1prev, mul(T, dot(n1prev, T)))) : norm(cross(T, [0, 0, 1]));
    if (!isFinite(n1[0]) || Math.hypot(...n1) < 0.5) n1 = norm(cross(T, [0, 1, 0]));
    n1prev = n1;
    const n2 = cross(T, n1);
    const row = [];
    for (let j = 0; j <= ring; j++) {
      const th = (j / ring) * TAU;
      const dir = add(mul(n1, Math.cos(th)), mul(n2, Math.sin(th)));
      row.push({ p: add(C[r].p, mul(dir, C[r].r)), s: j / ring, t: arcs[r], ao: ao ? ao(r / rows) : 1, nrm: dir, tan: T, around: add(mul(n1, -Math.sin(th)), mul(n2, Math.cos(th))) });
    }
    P.push(row);
  }
  emitGrid(m, P, rows, ring + 1, true);
}

function emitGrid(m, P, rows, cols, analytic) {
  const base = m.n;
  for (let r = 0; r <= rows; r++) {
    for (let j = 0; j < cols; j++) {
      const q = P[r][j];
      let N, T;
      if (analytic) {
        N = q.nrm;
        // the fibres wind round the cord
        T = norm(add(mul(q.tan, 0.8), mul(q.around, 0.6)));
      } else {
        const dS = sub(P[r][Math.min(cols - 1, j + 1)].p, P[r][Math.max(0, j - 1)].p);
        const dT = sub(P[Math.min(rows, r + 1)][j].p, P[Math.max(0, r - 1)][j].p);
        N = norm(cross(dT, dS));
        T = norm(dT);
      }
      m.v.push(q.p[0], q.p[1], q.p[2], N[0], N[1], N[2], T[0], T[1], T[2], q.s, q.t, q.ao);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let j = 0; j < cols - 1; j++) {
      const a = base + r * cols + j, b = a + 1, c = a + cols, d = c + 1;
      m.i.push(a, c, b, b, c, d);
    }
  }
  m.n += (rows + 1) * cols;
}

// ---- the satin bow -------------------------------------------------------------------------

// S = half the bow's span (px). loops: 1 tied .. 0 pulled undone. pull: the pulled tail's
// end (local px) or null.
function satinBow(m, S, { loops = 1, pull = null, kind = 'satin' }) {
  const L = clamp(loops);
  const rw = S * 0.46; // the ribbon's width
  const lw = S * 0.5; // the loops look wider: they puff open
  const COLS = kind === 'gingham' ? 13 : 11;

  // the loops: the ribbon leaves the knot, goes out and up over the top, folds round at
  // the tip and comes back underneath. Its width is gathered into pleats at the knot.
  if (L > 0.02) {
    for (const sx of [-1, 1]) {
      // each loop is a teardrop-shaped band: pinched into the knot, round at the far end,
      // and leaning toward you at the top, so you see the satin on the outside of the top
      // and the shadowed inside of the loop through the bottom
      const len = S * 1.0 * (0.3 + 0.7 * L);
      const Hh = S * 0.5 * (0.4 + 0.6 * L);
      const ang = 0.36; // the loop points a little up
      const d = [sx * Math.cos(ang), -Math.sin(ang), 0];
      const e = [-sx * Math.sin(ang), -Math.cos(ang), 0]; // square to d, upward
      const rho = 0.98; // how far the loop leans toward you
      const e2 = add(mul(e, Math.cos(rho)), [0, 0, Math.sin(rho)]);
      const A = norm(cross(d, e2)); // the band's width runs this way
      const z0 = S * 0.04;
      const centre = add(mul(d, len * 0.55), [0, 0, z0]);
      const at = (t) => {
        const th = 0.2 + t * (TAU - 0.4);
        const a01 = (1 - Math.cos(th)) / 2;
        const sn = Math.sin(th);
        const h = Hh * sn * Math.pow(a01, 0.55);
        const p = add(add(mul(d, len * a01), mul(e2, h)), [0, S * 0.08 * a01 * a01, z0]);
        const gather = (0.34 + 0.66 * smooth(0.02, 0.5, a01)) * (0.45 + 0.55 * L);
        const ao = (0.5 + 0.5 * smooth(0.0, 0.42, a01)) * (0.84 + 0.16 * clamp(sn * 3, -1, 1));
        return { p, b: A, w: lw * gather, ao, c: centre, a01, sn };
      };
      strip(m, 80, COLS, at, {
        shape: (s, t, f) => {
          const pleat = (1 - smooth(0.02, 0.35, f.a01)) * S * 0.026 * Math.sin(s * Math.PI * 3 + sx);
          const cup = S * 0.035 * (1 - (2 * s - 1) ** 2) * smooth(0.05, 0.4, f.a01);
          const c0 = 0.3 + 0.4 * f.a01;
          const crease = -S * 0.018 * Math.exp(-(((s - c0) / 0.1) ** 2)) * Math.sin(Math.PI * clamp(f.a01 * 1.1));
          return pleat + cup + crease;
        },
        aoS: (s) => 0.86 + 0.14 * Math.sin(s * Math.PI),
      });
    }
  }

  // the tails: out from under the knot, hanging down and out, with a twist and a V cut
  for (const sx of [-1, 1]) {
    const end = sx > 0 && pull ? [pull.x, pull.y, -S * 0.04] : sx < 0 ? [-0.5 * S, 0.98 * S, -S * 0.06] : [0.44 * S, 1.04 * S, -S * 0.06];
    const a = [sx * 0.05 * S, 0.06 * S, S * 0.1];
    const ctl = [(a[0] + end[0]) / 2 + sx * 0.14 * S, (a[1] + end[1]) / 2 - 0.08 * S, S * 0.02];
    const pulled = sx > 0 && pull;
    const at = (t) => {
      const v = 1 - t;
      const p = [v * v * a[0] + 2 * v * t * ctl[0] + t * t * end[0], v * v * a[1] + 2 * v * t * ctl[1] + t * t * end[1], v * v * a[2] + 2 * v * t * ctl[2] + t * t * end[2]];
      const tx = 2 * v * (ctl[0] - a[0]) + 2 * t * (end[0] - ctl[0]);
      const ty = 2 * v * (ctl[1] - a[1]) + 2 * t * (end[1] - ctl[1]);
      const T = norm([tx, ty, 0]);
      let b = [-T[1], T[0], 0];
      const twist = sx * (pulled ? 0.25 : 0.15 + 0.85 * Math.sin(Math.PI * Math.min(1, t * 1.05)));
      b = rotAbout(b, T, twist);
      const gather = 0.5 + 0.5 * smooth(0, 0.22, t);
      return { p, b, w: rw * 0.92 * gather, ao: 0.62 + 0.38 * smooth(0, 0.3, t), c: add(p, [0, 0, -S]) };
    };
    strip(m, 48, COLS, at, {
      notch: rw * 0.36,
      shape: (s, t) => S * 0.022 * (1 - (2 * s - 1) ** 2) + (1 - smooth(0, 0.25, t)) * S * 0.02 * Math.sin(s * Math.PI * 4),
    });
  }

  // the knot: a short band wrapped round the middle, gathered and creased
  {
    const rx = S * (0.17 + 0.03 * L), rz = S * 0.12, zk = S * 0.13;
    const wk = rw * 0.8;
    strip(m, 40, COLS, (t) => {
      const th = -1.95 + t * 3.9;
      return {
        p: [rx * Math.sin(th), S * 0.01, zk + rz * Math.cos(th)],
        b: [0, 1, 0],
        w: wk * (1 - 0.26 * Math.sin(th) ** 2),
        ao: 0.55 + 0.45 * Math.cos(th) ** 2,
        c: [0, 0, zk - rz],
        th,
      };
    }, {
      shape: (s, t, f) => S * 0.04 * (1 - (2 * s - 1) ** 2) + S * 0.006 * Math.sin(s * Math.PI * 2.2 + f.th * 1.6),
      aoS: (s) => 0.7 + 0.3 * Math.sin(s * Math.PI),
    });
  }
}

// ---- the twine bow (baker's twine on kraft paper) -------------------------------------------

function twineBow(m, S, { loops = 1, pull = null }) {
  const L = clamp(loops);
  const r = S * 0.03;
  const bez = (p0, p1, p2, p3) => (t) => {
    const v = 1 - t;
    return [0, 1, 2].map((k) => v * v * v * p0[k] + 3 * v * v * t * p1[k] + 3 * v * t * t * p2[k] + t * t * t * p3[k]);
  };
  if (L > 0.02) {
    for (const sx of [-1, 1]) {
      const k = S * L;
      const up = bez([0, 0, S * 0.04], [sx * 0.3 * k, -0.7 * k, S * 0.1], [sx * 0.95 * k, -0.55 * k, S * 0.08], [sx * 0.8 * k, -0.05 * S, S * 0.05]);
      const dn = bez([sx * 0.8 * k, -0.05 * S, S * 0.05], [sx * 0.7 * k, 0.22 * k, S * 0.02], [sx * 0.3 * k, 0.12 * S, S * 0.03], [0, 0, S * 0.03]);
      tube(m, 40, 10, (t) => ({ p: t < 0.5 ? up(t * 2) : dn(t * 2 - 1), r }), { ao: (t) => 0.7 + 0.3 * Math.sin(Math.PI * t) });
    }
  }
  for (const [sx, end] of [[-1, [-0.42 * S, 0.85 * S, -S * 0.02]], [1, pull ? [pull.x, pull.y, 0] : [0.36 * S, 0.92 * S, -S * 0.02]]]) {
    const c = bez([0, 0, S * 0.03], [sx * 0.2 * S, 0.3 * S, S * 0.02], [end[0] - sx * 0.2 * S, end[1] - 0.3 * S, 0], end);
    tube(m, 36, 10, (t) => ({ p: c(t), r }), { ao: (t) => 0.7 + 0.3 * smooth(0, 0.3, t) });
  }
  // the knot: a couple of wraps
  tube(m, 40, 10, (t) => {
    const a = t * TAU * 1.6;
    return { p: [Math.cos(a) * S * 0.045, Math.sin(a) * S * 0.03 + (t - 0.5) * S * 0.04, S * 0.06 + Math.sin(a) * S * 0.02], r: r * 1.05 };
  });
}

// ---- the flat bands round the present ----------------------------------------------------

// a straight length of ribbon lying on the paper, along x, with soft waves in it
function bandStrip(m, length, w, kind, seed, vertical) {
  const at = (u, a, z) => (vertical ? [a, u, z] : [u, a, z]);
  if (kind === 'twine') {
    tube(m, Math.ceil(length / 12), 10, (t) => ({ p: at(t * length, Math.sin(t * 9 + seed) * 0.8, 0), r: w / 2 }));
    return;
  }
  strip(m, Math.ceil(length / 10), kind === 'gingham' ? 13 : 9, (t) => {
    const u = t * length;
    const wave = Math.sin(u / 95 + seed) * 6 + Math.sin(u / 37 + seed * 2.3) * 2.6;
    return { p: at(u, 0, wave), b: vertical ? [1, 0, 0] : [0, 1, 0], w, ao: 1, c: at(u, 0, -1000) };
  }, { shape: (s) => w * 0.035 * (1 - (2 * s - 1) ** 2) });
}

// ---- WebGL ---------------------------------------------------------------------------------

const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec3 aTan; in vec2 aUv; in float aAo;
uniform mat4 uProj, uLightProj;
out vec3 vNor; out vec3 vTan; out vec2 vUv; out float vAo; out vec4 vLight;
void main() {
  vNor = aNor; vTan = aTan; vUv = aUv; vAo = aAo;
  vLight = uLightProj * vec4(aPos, 1.0);
  gl_Position = uProj * vec4(aPos, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 vNor; in vec3 vTan; in vec2 vUv; in float vAo; in vec4 vLight;
uniform sampler2DShadow uShadow;
uniform float uShadowPx;
uniform vec3 uBase, uDark, uHi, uEdge;
uniform float uKind;     // 0 satin, 1 gingham, 2 organza, 3 cord
uniform float uEdgeW;    // the woven edge, as a share of the width
uniform float uWidthPx;  // the ribbon's width in px
uniform vec3 uL;
out vec4 o;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}

float shadowAt(vec3 n) {
  vec3 sc = vLight.xyz / vLight.w * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0) return 1.0;
  float bias = 0.002 + 0.006 * (1.0 - abs(dot(n, uL)));
  float s = 0.0;
  for (int x = -2; x <= 2; x++)
    for (int y = -2; y <= 2; y++)
      s += texture(uShadow, vec3(sc.xy + vec2(x, y) * uShadowPx * 1.6, sc.z - bias));
  return s / 25.0;
}

void main() {
  vec3 N = normalize(vNor);
  if (N.z < 0.0) N = -N; // the side facing you
  vec3 T = normalize(vTan);
  vec3 V = vec3(0.0, 0.0, 1.0);
  float s = vUv.x, t = vUv.y;
  vec3 alb = uBase;
  float alpha = 1.0, metal = 0.0, gloss = 1.0;

  if (uKind == 1.0) {
    // gingham: woven checks, one colour stripe each way, darker where they cross
    float n = 6.0;
    float cs = step(0.5, fract(s * n));
    float ct = step(0.5, fract(t / (uWidthPx / n)));
    float k = (cs + ct) * 0.5;
    alb = mix(vec3(0.94, 0.92, 0.88), uBase, k * 0.92);
    alb *= 0.96 + 0.04 * hash(floor(vec2(s * 90.0, t * 0.6)));
    gloss = 0.35;
  } else if (uKind == 3.0) {
    // baker's twine: two colours of ply twisted together, a bit fuzzy
    float ph = fract(t / (uWidthPx * 2.6) + s * 2.0);
    float red = smoothstep(0.42, 0.5, ph) * (1.0 - smoothstep(0.92, 1.0, ph));
    alb = mix(uHi, uBase, red);
    alb *= 0.85 + 0.25 * vnoise(vec2(t * 0.9, s * 30.0));
    gloss = 0.3;
  } else if (uKind == 4.0) {
    // a candy cane: clean twisted stripes, glossy
    float ph = fract(t / (uWidthPx * 3.0) + s * 1.0);
    float red = smoothstep(0.47, 0.5, ph) * (1.0 - smoothstep(0.84, 0.87, ph));
    float thin = smoothstep(0.12, 0.14, ph) * (1.0 - smoothstep(0.2, 0.22, ph));
    alb = mix(uHi, uBase, max(red, thin * 0.9));
    gloss = 1.6;
  } else if (uKind == 2.0) {
    // organza: sheer, a fine cross weave you can just see
    float wx = abs(fract(s * uWidthPx * 0.33) - 0.5), wy = abs(fract(t * 0.33) - 0.5);
    alpha = 0.8 + 0.12 * smoothstep(0.32, 0.5, max(wx, wy));
  }

  // the woven edge (a gold wire on organza, a finer line on satin)
  float ed = min(s, 1.0 - s);
  float edge = uEdgeW > 0.0 ? 1.0 - smoothstep(uEdgeW * 0.55, uEdgeW, ed) : 0.0;
  if (uKind == 2.0) { alb = mix(alb, uEdge, edge); alpha = mix(alpha, 1.0, edge); metal = edge; }
  else if (uEdgeW > 0.0) alb = mix(alb, uEdge, edge * 0.85);

  float sh = shadowAt(N);
  if (uKind == 2.0) sh = mix(1.0, sh, 0.6);
  float ndl = dot(N, uL);
  float diff = max(0.0, ndl * 0.7 + 0.3);
  // sky from above, the paper bouncing a little warm light up from below
  vec3 amb = mix(vec3(0.5, 0.44, 0.42), vec3(0.62, 0.62, 0.66), clamp(-N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 col = alb * (amb * vAo * 0.62 + vec3(1.0, 0.97, 0.92) * 0.82 * diff * sh * mix(1.0, vAo, 0.45));
  // deep in the folds satin goes richer, not grey
  col = mix(col, uDark * (0.35 + 0.65 * diff), (1.0 - vAo) * 0.35 * (1.0 - metal));

  // satin sheen: the fibres run along the ribbon, so the shine is a band across it
  vec3 H = normalize(uL + V);
  float th = dot(T, H);
  float sinTH = sqrt(max(0.0, 1.0 - th * th));
  float facing = smoothstep(-0.1, 0.3, ndl) * smoothstep(0.0, 0.35, N.z);
  float streak = 0.9 + 0.1 * vnoise(vec2(t * 0.05, s * 60.0));
  vec3 specC = mix(vec3(1.0), uHi, 0.45);
  float sp1 = pow(sinTH, 120.0) * 1.1, sp2 = pow(sinTH, 14.0) * 0.22;
  // a soft window above: a second, broader sheen with no shadow
  vec3 H2 = normalize(normalize(vec3(0.25, -0.85, 0.45)) + V);
  float th2 = dot(T, H2);
  float sp3 = pow(sqrt(max(0.0, 1.0 - th2 * th2)), 220.0) * 0.4 * smoothstep(0.0, 0.5, -N.y * 0.6 + N.z * 0.5);
  col += (specC * sp1 * streak + mix(alb, uHi, 0.2) * sp2) * facing * sh * gloss;
  col += specC * sp3 * vAo * gloss;
  // the gold wire: a hard metallic glint
  if (metal > 0.0) {
    float bl = pow(max(0.0, dot(N, H)), 60.0);
    col += uEdge * metal * (bl * 2.2 + sp1 * 1.2) * sh;
  }
  if (uKind == 4.0) col += vec3(1.0) * pow(max(0.0, dot(N, H)), 90.0) * 0.9 * sh;
  // a little cool rim where the ribbon turns away
  col += mix(alb, uHi, 0.5) * pow(1.0 - N.z, 3.0) * 0.12 * vAo;

  col = clamp(col, 0.0, 1.0);
  col = pow(col, vec3(1.0 / 2.2));
  o = vec4(col * alpha, alpha);
}`;

const DVS = `#version 300 es
in vec3 aPos;
uniform mat4 uLightProj;
void main() { gl_Position = uLightProj * vec4(aPos, 1.0); }`;
const DFS = `#version 300 es
precision mediump float;
void main() {}`;

const lin = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2));
};

class RibbonGL {
  constructor() {
    const cv = (this.canvas = document.createElement('canvas'));
    cv.width = cv.height = 16;
    const gl = (this.gl = cv.getContext('webgl2', { antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true, alpha: true }));
    if (!gl) throw new Error('no webgl2');
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'aPos');
      gl.bindAttribLocation(p, 1, 'aNor');
      gl.bindAttribLocation(p, 2, 'aTan');
      gl.bindAttribLocation(p, 3, 'aUv');
      gl.bindAttribLocation(p, 4, 'aAo');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    this.main = prog(VS, FS);
    this.depth = prog(DVS, DFS);
    this.u = {};
    for (const n of ['uProj', 'uLightProj', 'uShadow', 'uShadowPx', 'uBase', 'uDark', 'uHi', 'uEdge', 'uKind', 'uEdgeW', 'uWidthPx', 'uL']) this.u[n] = gl.getUniformLocation(this.main, n);
    this.du = { uLightProj: gl.getUniformLocation(this.depth, 'uLightProj') };
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.vbo = gl.createBuffer();
    this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    const st = 12 * 4;
    [[0, 3, 0], [1, 3, 3], [2, 3, 6], [3, 2, 9], [4, 1, 11]].forEach(([loc, n, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, st, off * 4);
    });
    // the shadow map
    this.SM = 1024;
    this.smTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.smTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.SM, this.SM);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.smTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // draw a mesh, return a 2D canvas copy and where its corner sits (local px)
  render(m, mat, q = 1.5) {
    const gl = this.gl;
    const V = new Float32Array(m.v);
    // bounds in the picture, and in the light's view
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, zr = 1;
    const lz = LIGHT, lx = norm(cross([0, -1, 0], lz)), ly = cross(lz, lx);
    let a0 = Infinity, b0 = Infinity, c0 = Infinity, a1 = -Infinity, b1 = -Infinity, c1 = -Infinity;
    for (let i = 0; i < V.length; i += 12) {
      const x = V[i], y = V[i + 1], z = V[i + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      zr = Math.max(zr, Math.abs(z));
      const a = x * lx[0] + y * lx[1] + z * lx[2], b = x * ly[0] + y * ly[1] + z * ly[2], c = x * lz[0] + y * lz[1] + z * lz[2];
      if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; if (c < c0) c0 = c; if (c > c1) c1 = c;
    }
    const pad = 3;
    x0 = Math.floor(x0 - pad); y0 = Math.floor(y0 - pad); x1 = Math.ceil(x1 + pad); y1 = Math.ceil(y1 + pad);
    const w = x1 - x0, h = y1 - y0;
    const pw = Math.ceil(w * q), ph = Math.ceil(h * q);
    if (this.canvas.width < pw || this.canvas.height < ph) {
      this.canvas.width = Math.max(this.canvas.width, pw);
      this.canvas.height = Math.max(this.canvas.height, ph);
    }
    zr *= 1.2;
    const hw = w / 2, hh = h / 2, cx = x0 + hw, cy = y0 + hh;
    const proj = [1 / hw, 0, 0, 0, 0, -1 / hh, 0, 0, 0, 0, -1 / zr, 0, -cx / hw, cy / hh, 0, 1];
    const ha = (a1 - a0) / 2 + 2, hb = (b1 - b0) / 2 + 2, hc = (c1 - c0) / 2 + 2;
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2, cc = (c0 + c1) / 2;
    const lp = [lx[0] / ha, ly[0] / hb, -lz[0] / hc, 0, lx[1] / ha, ly[1] / hb, -lz[1] / hc, 0, lx[2] / ha, ly[2] / hb, -lz[2] / hc, 0, -ca / ha, -cb / hb, cc / hc, 1];

    let I = m.i;
    if (mat.kind === 'organza') {
      // sheer: draw back to front
      const tris = [];
      for (let k = 0; k < I.length; k += 3) tris.push([V[I[k] * 12 + 2] + V[I[k + 1] * 12 + 2] + V[I[k + 2] * 12 + 2], I[k], I[k + 1], I[k + 2]]);
      tris.sort((A, B) => A[0] - B[0]);
      I = tris.flatMap((t) => [t[1], t[2], t[3]]);
    }
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, V, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.DYNAMIC_DRAW);

    // 1. depth from the light
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.SM, this.SM);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    gl.useProgram(this.depth);
    gl.uniformMatrix4fv(this.du.uLightProj, false, lp);
    gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_INT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 2. the ribbon
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, this.canvas.height - ph, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.main);
    const u = this.u;
    gl.uniformMatrix4fv(u.uProj, false, proj);
    gl.uniformMatrix4fv(u.uLightProj, false, lp);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.smTex);
    gl.uniform1i(u.uShadow, 0);
    gl.uniform1f(u.uShadowPx, 1 / this.SM);
    gl.uniform3fv(u.uBase, lin(mat.base));
    gl.uniform3fv(u.uDark, lin(mat.dark));
    gl.uniform3fv(u.uHi, lin(mat.light));
    gl.uniform3fv(u.uEdge, lin(mat.edge ?? mat.dark));
    gl.uniform1f(u.uKind, { satin: 0, gingham: 1, organza: 2, twine: 3, candy: 4 }[mat.kind] ?? 0);
    gl.uniform1f(u.uEdgeW, mat.edgeW ?? 0.035);
    gl.uniform1f(u.uWidthPx, mat.widthPx);
    gl.uniform3fv(u.uL, LIGHT);
    if (mat.kind === 'organza') {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
    }
    gl.drawElements(gl.TRIANGLES, I.length, gl.UNSIGNED_INT, 0);

    const out = document.createElement('canvas');
    out.width = pw;
    out.height = ph;
    out.getContext('2d').drawImage(this.canvas, 0, 0, pw, ph, 0, 0, pw, ph);
    return { canvas: out, x: x0, y: y0, w, h };
  }
}

let R = null, failed = false;
function gl() {
  if (R || failed) return R;
  try { R = new RibbonGL(); } catch (e) { failed = true; console.warn('bow: falling back to the flat drawing', e); }
  return R;
}
export const bowGLReady = () => !!gl();

// ---- what the stage calls ------------------------------------------------------------------

const cache = new Map();
function remember(key, make) {
  if (cache.has(key)) return cache.get(key);
  const v = make();
  cache.set(key, v);
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  return v;
}

// the bow, as a sprite whose (0, 0) is the knot. null when there's no WebGL2.
export function bowImage(S, rc, { loops = 1, pull = null } = {}) {
  const r = gl();
  if (!r) return null;
  const key = `bow|${Math.round(S)}|${rc.kind}|${rc.base}|${rc.edge ?? ''}|${loops.toFixed(2)}|${pull ? `${Math.round(pull.x)},${Math.round(pull.y)}` : '-'}`;
  // while it's being pulled, every frame is new: don't fill the cache with them
  const make = () => {
    const m = newMesh();
    if (rc.kind === 'twine') twineBow(m, S, { loops, pull });
    else satinBow(m, S, { loops, pull, kind: rc.kind });
    return r.render(m, { ...rc, widthPx: rc.kind === 'twine' ? S * 0.06 : S * 0.46 });
  };
  return pull ? make() : remember(key, make);
}

// a band of the same ribbon lying flat across the paper, length px along x
export function bandImage(length, w, rc, vertical = false, seed = 1) {
  const r = gl();
  if (!r) return null;
  const key = `band|${Math.round(length)}|${Math.round(w)}|${rc.kind}|${rc.base}|${vertical}|${seed}`;
  return remember(key, () => {
    const m = newMesh();
    bandStrip(m, length, w, rc.kind, seed, vertical);
    return r.render(m, { ...rc, widthPx: w }, 1);
  });
}

// a soft shadow of a sprite (same scale as the sprite), cached on it
export function shadowOf(img, blur, colour = 'rgba(40,12,6,1)') {
  img.shadows ??= {};
  const key = `${Math.round(blur)}|${colour}`;
  if (img.shadows[key]) return img.shadows[key];
  const q = img.canvas.width / img.w;
  const M = Math.ceil(blur * 2.2 * q);
  const cv = document.createElement('canvas');
  cv.width = img.canvas.width + M * 2;
  cv.height = img.canvas.height + M * 2;
  const c = cv.getContext('2d');
  const off = cv.width + 50;
  c.shadowColor = colour;
  c.shadowBlur = blur * q;
  c.shadowOffsetX = off;
  c.drawImage(img.canvas, M - off, M);
  const out = { canvas: cv, x: img.x - M / q, y: img.y - M / q, w: cv.width / q, h: cv.height / q };
  img.shadows[key] = out;
  return out;
}

// a candy cane, about S tall: the hook at the top curling to the left
export function caneImage(S, rc = { kind: 'candy', base: '#c8202e', dark: '#7a0f18', light: '#fbf4ea' }) {
  const r = gl();
  if (!r) return null;
  return remember(`cane|${Math.round(S)}|${rc.base}`, () => {
    const m = newMesh();
    const rad = S * 0.07, hook = S * 0.2;
    tube(m, 60, 14, (t) => {
      const straight = 0.62;
      if (t < straight) return { p: [0, S * 0.5 - (t / straight) * S * 0.72, 0], r: rad };
      const a = ((t - straight) / (1 - straight)) * Math.PI * 1.05;
      return { p: [-hook + Math.cos(a) * hook, -S * 0.22 - Math.sin(a) * hook, 0], r: rad };
    });
    return r.render(m, { ...rc, widthPx: rad * 2 }, 1.5);
  });
}
