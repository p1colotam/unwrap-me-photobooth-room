// WebGL2: the camera, the tissue over it, and the wrapping paper over that, with
// jagged torn edges (the white back of the paper shows as a fibrous rim), soft
// shadows, the two halves flying apart when you rip it open, and fresh paper
// sliding in from the sides when you wrap yourself up again.

const VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5); // y = 0 at the top, like the canvases
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
uniform sampler2D uVideo, uPaperA, uPaperB, uPaperMask, uTissueMask, uCrinkle;
uniform vec2 uRes;
uniform vec4 uCover;    // where the mirrored camera lands: ox, oy, dw, dh (stage px)
uniform float uHasVideo;
uniform float uK;       // stage scale (shorter side / 1080)
uniform float uWrap;    // < 0: not wrapping; else 0..1, the new paper sliding in
uniform float uRip;     // < 0: not ripping; else 0..1, the two halves flying apart
uniform float uRipX;    // where it rips (stage px)
uniform float uSheen;   // glossy paper
uniform float uTissueOn;
uniform sampler2D uBubbleMask, uPopped;
uniform vec4 uBubbleGrid;  // bubble spacing (px), -, columns, rows
uniform float uBubbleOn, uBubbleShift;
in vec2 vUv;
out vec4 outColor;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s;
}

vec3 cam(vec2 p, float lod) {
  if (uHasVideo < 0.5) {
    // no camera yet (the start screen): a soft warm blank
    return mix(vec3(0.95, 0.91, 0.85), vec3(0.86, 0.8, 0.72), length(p / uRes - 0.5));
  }
  vec2 uv = vec2(1.0 - (p.x - uCover.x) / uCover.z, (p.y - uCover.y) / uCover.w);
  return textureLod(uVideo, clamp(uv, 0.001, 0.999), lod).rgb;
}

// crinkle lighting: soft folds in the paper catching the light from the top left
float paperShade(vec2 uv, out vec3 n) {
  vec2 px = 1.0 / vec2(textureSize(uCrinkle, 0));
  float hl = texture(uCrinkle, uv - vec2(px.x, 0)).r, hr = texture(uCrinkle, uv + vec2(px.x, 0)).r;
  float hu = texture(uCrinkle, uv - vec2(0, px.y)).r, hd = texture(uCrinkle, uv + vec2(0, px.y)).r;
  n = normalize(vec3((hl - hr) * 1.6, (hu - hd) * 1.6, 1.0));
  vec3 L = normalize(vec3(-0.45, -0.6, 0.75));
  return 0.9 + 0.22 * dot(n, L) + 0.05 * (1.0 - uv.x * 0.6 - uv.y * 0.6);
}

// One sheet of paper at stage point q: its print, a white fibrous rim where it's torn,
// premultiplied. edgeM caps the cover (the rip line); the mask says where it's been torn.
vec4 paperAt(vec2 q, sampler2D pat, float edgeM, bool useMask) {
  vec2 uv = q / uRes;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  float m = useMask ? texture(uPaperMask, uv).a : 1.0;
  m = min(m, edgeM);
  if (m < 0.12) return vec4(0.0);
  // jagged at two scales: small teeth along a wavy line, plus fuzzy fibres right at the edge
  float n = (fbm(q / uK * 0.08) - 0.47) * 0.8 + (fbm(q / uK * 0.017 + 9.3) - 0.47) * 0.55;
  float nf = vnoise(q / uK * 0.8) + 0.5 * vnoise(q / uK * vec2(2.2, 0.5));
  // (well away from any tear the paper is simply whole: no white flecks in the print)
  float e = m + n + 0.55 * smoothstep(0.97, 1.0, m);
  float whole = smoothstep(0.47, 0.52, e + (nf - 0.75) * 0.1);
  if (whole <= 0.0) return vec4(0.0);
  // the white rim is uneven: thin in places, wider where the print layer peeled back
  float printed = smoothstep(0.5, 0.54, e - (0.1 + 0.2 * fbm(q / uK * 0.045 + 3.7)) + (vnoise(q / uK * 0.35) - 0.5) * 0.06);
  vec3 nrm;
  float sh = paperShade(uv, nrm);
  vec3 col = texture(pat, uv).rgb * sh;
  // glossy papers: a soft sheen across the folds
  col += uSheen * pow(max(0.0, dot(reflect(normalize(vec3(0.45, 0.6, -0.75)), nrm), vec3(0, 0, 1))), 24.0) * 0.35;
  // right at a tear the paper lifts a little: lighter, then the white back of it
  float lip = smoothstep(0.54, 0.8, e - 0.17);
  col *= mix(1.06, 1.0, lip);
  // the white back of the paper, a touch grey where it curls away from the light
  vec3 rim = vec3(1.0, 0.995, 0.98) * (0.86 + 0.14 * vnoise(q / uK * vec2(1.6, 0.35))) * mix(0.9, 1.0, smoothstep(0.5, 0.6, e - 0.06));
  vec3 c = mix(rim, col, printed);
  return vec4(c * whole, whole);
}

float tearX(float y) {
  return uRipX + (22.0 * sin(y / uK * 0.011 + 1.3) + 12.0 * sin(y / uK * 0.041 + 0.4) + (fbm(vec2(y / uK * 0.03, 7.0)) - 0.47) * 46.0) * uK;
}
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }

// what's under the bubble wrap: you, with the tissue over you
vec3 underAt(vec2 p) {
  vec2 uv = p / uRes;
  vec3 col = cam(p, 0.0);
  if (uTissueOn > 0.5) {
    float tm = texture(uTissueMask, uv).a;
    if (tm > 0.02) {
      float tn = fbm(p / uK * 0.011 + 3.1);
      float ta = smoothstep(0.32, 0.68, tm + (tn - 0.47) * 0.75);
      // a thin crumpled veil: you can see yourself through it, softly
      float crease = (texture(uCrinkle, uv * 1.7).g - 0.5) * 2.0;
      vec3 soft = cam(p, 2.0);
      vec3 under = mix(col, soft, ta * 0.7);
      vec3 tissue = vec3(1.0, 0.985, 0.975);
      float a = ta * (0.36 + 0.14 * crease);
      col = mix(under, tissue, a) + ta * crease * 0.07;
    }
  }
  return col;
}

// Bubble wrap: a hex grid of little clear domes that magnify what's under them and
// catch a highlight, until they're popped (crumpled flat plastic). uBubbleShift slides
// the whole sheet down and away once it's all popped.
vec3 bubbleWrap(vec2 p0, vec3 col) {
  vec2 p = p0 - vec2(0.0, uBubbleShift);
  vec2 uv = p / uRes;
  if (uv.y < 0.0 || uv.y > 1.0) return col;
  float bm = texture(uBubbleMask, uv).a;
  if (bm < 0.03) return col;
  float ba = smoothstep(0.38, 0.62, bm);
  float sx = uBubbleGrid.x, sy = uBubbleGrid.x * 0.866;
  float j0 = floor(p.y / sy + 0.5);
  float best = 1e9;
  vec2 bc = vec2(0.0), bij = vec2(0.0);
  for (int dj = -1; dj <= 1; dj++) {
    float j = j0 + float(dj);
    float off = mod(j, 2.0) * 0.5 * sx;
    float i = floor((p.x - off) / sx + 0.5);
    vec2 c = vec2(i * sx + off, j * sy);
    float d = length(p - c);
    if (d < best) { best = d; bc = c; bij = vec2(i, j); }
  }
  float R = sx * 0.41;
  float r = best / R;
  float intact = texelFetch(uPopped, ivec2(clamp(bij, vec2(0.0), uBubbleGrid.zw - 1.0)), 0).r;
  vec3 outc;
  if (r < 1.0 && intact > 0.5) {
    float h = sqrt(max(0.0, 1.0 - r * r));
    vec2 q = bc + (p - bc) * (0.55 + 0.45 * r) + vec2(0.0, uBubbleShift);
    vec3 lens = underAt(q);
    vec3 n = normalize(vec3((p - bc) / R, h));
    float spec = pow(max(0.0, dot(n, normalize(vec3(-0.5, -0.6, 0.65)))), 18.0);
    float rim = smoothstep(0.62, 1.0, r);
    lens = lens * (1.0 - 0.2 * rim) + vec3(0.14) * rim + 0.035;
    outc = lens + spec * 0.85 + smoothstep(0.9, 1.0, r) * 0.1;
  } else {
    // flat plastic, a touch hazy, with the domes' soft shadows on it
    vec3 flat_ = col * 0.965 + 0.05;
    float rs = length(p - bc - vec2(4.0, 6.0) * uK) / R;
    if (r >= 1.0 && intact > 0.5) flat_ *= 1.0 - 0.12 * (1.0 - smoothstep(0.95, 1.25, rs));
    if (r < 1.0) { // a popped bubble: crinkled and flat, with its old outline
      float wr = (vnoise(p / uK * 0.3) - 0.5) * 0.16 + (vnoise(p / uK * 0.9) - 0.5) * 0.08;
      flat_ += wr * (1.0 - r * 0.5) + 0.025;
      flat_ = mix(flat_, flat_ * 0.9 + 0.08, smoothstep(0.8, 0.96, r));
    }
    outc = flat_;
  }
  // the cut edge of the sheet catches the light
  outc += smoothstep(0.38, 0.5, bm) * (1.0 - smoothstep(0.5, 0.7, bm)) * 0.16;
  return mix(col, outc, ba);
}

void main() {
  vec2 p = vUv * uRes;
  vec2 uv = vUv;

  // ---- under everything: you, then the tissue, then the bubble wrap ----
  vec3 col = underAt(p);
  if (uBubbleOn > 0.5) col = bubbleWrap(p, col);

  // ---- the paper's shadow on what's under it ----
  float shadowSrc = textureLod(uPaperMask, (p + vec2(-6.0, 11.0) * uK) / uRes, 2.5).a;
  if (uRip >= 0.0 || uWrap >= 0.0) shadowSrc = 0.0;

  // ---- the paper ----
  vec4 pa = vec4(0.0);
  if (uRip >= 0.0) {
    // two halves, torn down the middle, flying off to the sides
    float e = uRip;
    float d = e * e * uRes.x * 0.72, dy = e * e * uRes.y * 0.22, a = e * 0.32;
    vec2 pvL = vec2(0.0, uRes.y * 0.5), pvR = vec2(uRes.x, uRes.y * 0.5);
    vec2 qL = rot(-a) * (p - pvL - vec2(-d, dy)) + pvL;
    vec2 qR = rot(a) * (p - pvR - vec2(d, dy)) + pvR;
    float tl = tearX(qL.y), tr = tearX(qR.y);
    if (qL.x < tl + 30.0 * uK) pa = paperAt(qL, uPaperA, clamp((tl - qL.x) / (22.0 * uK) + 0.15, 0.0, 1.0), true);
    if (qR.x > tr - 30.0 * uK) { vec4 r = paperAt(qR, uPaperA, clamp((qR.x - tr) / (22.0 * uK) + 0.15, 0.0, 1.0), true); pa = r + pa * (1.0 - r.a); }
  } else {
    pa = paperAt(p, uPaperA, 1.0, true);
  }
  // a soft shadow, plus a crisp one right under the torn edge
  float contact = (uRip >= 0.0 || uWrap >= 0.0) ? 0.0 : texture(uPaperMask, (p + vec2(-2.5, 5.0) * uK) / uRes).a;
  col *= (1.0 - 0.32 * shadowSrc * (1.0 - pa.a)) * (1.0 - 0.3 * smoothstep(0.25, 0.75, contact) * (1.0 - pa.a));
  col = pa.rgb + col * (1.0 - pa.a);

  // ---- fresh paper sliding in from both sides ----
  if (uWrap >= 0.0) {
    float e = 1.0 - pow(1.0 - uWrap, 3.0);
    float half_ = uRes.x * 0.5, ov = 8.0 * uK, travel = half_ + 80.0 * uK;
    vec2 qL = p + vec2((1.0 - e) * travel, 0.0);
    vec2 qR = p - vec2((1.0 - e) * travel, 0.0);
    // shadows the incoming edges cast
    float sL = smoothstep(34.0 * uK, 0.0, qL.x - (half_ + ov)) * step(half_ + ov, qL.x);
    float sR = smoothstep(34.0 * uK, 0.0, (half_ - ov) - qR.x) * step(qR.x, half_ - ov);
    col *= 1.0 - 0.3 * max(sL, sR);
    if (qL.x < half_ + ov) {
      vec4 l = paperAt(qL, uPaperB, 1.0, false);
      float fold = smoothstep(10.0 * uK, 0.0, half_ + ov - qL.x);
      l.rgb *= 1.0 - 0.12 * fold;
      col = l.rgb + col * (1.0 - l.a);
    }
    if (qR.x > half_ - ov) {
      vec4 r = paperAt(qR, uPaperB, 1.0, false);
      float fold = smoothstep(10.0 * uK, 0.0, qR.x - (half_ - ov));
      r.rgb = mix(r.rgb, r.rgb * 1.12 + 0.03, fold);
      col = r.rgb + col * (1.0 - r.a);
    }
  }

  outColor = vec4(col, 1.0);
}`;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = (this.gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false }));
    if (!gl) throw new Error('WebGL2 is not available');
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = (this.prog = gl.createProgram());
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ['uVideo', 'uPaperA', 'uPaperB', 'uPaperMask', 'uTissueMask', 'uCrinkle', 'uRes', 'uCover', 'uHasVideo', 'uK', 'uWrap', 'uRip', 'uRipX', 'uSheen', 'uTissueOn', 'uBubbleMask', 'uPopped', 'uBubbleGrid', 'uBubbleOn', 'uBubbleShift']) this.u[n] = gl.getUniformLocation(prog, n);
    this.tex = {};
    const units = { video: 0, paperA: 1, paperB: 2, paperMask: 3, tissueMask: 4, crinkle: 5, bubbleMask: 6, popped: 7 };
    this.units = units;
    for (const [name, unit] of Object.entries(units)) {
      const t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      const wrap = name === 'crinkle' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      this.tex[name] = t;
    }
    gl.uniform1i(this.u.uVideo, units.video);
    gl.uniform1i(this.u.uPaperA, units.paperA);
    gl.uniform1i(this.u.uPaperB, units.paperB);
    gl.uniform1i(this.u.uPaperMask, units.paperMask);
    gl.uniform1i(this.u.uTissueMask, units.tissueMask);
    gl.uniform1i(this.u.uCrinkle, units.crinkle);
    gl.uniform1i(this.u.uBubbleMask, units.bubbleMask);
    gl.uniform1i(this.u.uPopped, units.popped);
  }

  resize(W, H) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.gl.viewport(0, 0, W, H);
    this.W = W;
    this.H = H;
  }

  // mip: build mipmaps (the camera, for the blur behind the tissue; the paper mask, for its shadow)
  upload(name, source, mip = false) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + this.units[name]);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[name]);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }

  // swap paper B into A (after a rewrap) without uploading it again
  swapPapers() {
    [this.tex.paperA, this.tex.paperB] = [this.tex.paperB, this.tex.paperA];
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + this.units.paperA);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.paperA);
    gl.activeTexture(gl.TEXTURE0 + this.units.paperB);
    gl.bindTexture(gl.TEXTURE_2D, this.tex.paperB);
  }

  render(s) {
    const gl = this.gl, u = this.u;
    gl.uniform2f(u.uRes, this.W, this.H);
    const c = s.cover ?? { ox: 0, oy: 0, dw: this.W, dh: this.H };
    gl.uniform4f(u.uCover, c.ox, c.oy, c.dw, c.dh);
    gl.uniform1f(u.uHasVideo, s.hasVideo ? 1 : 0);
    gl.uniform1f(u.uK, Math.min(this.W, this.H) / 1080);
    gl.uniform1f(u.uWrap, s.wrap ?? -1);
    gl.uniform1f(u.uRip, s.rip ?? -1);
    gl.uniform1f(u.uRipX, s.ripX ?? this.W / 2);
    gl.uniform1f(u.uSheen, s.sheen ?? 0);
    gl.uniform1f(u.uTissueOn, s.tissue === false ? 0 : 1);
    const bw = s.bubbles;
    gl.uniform1f(u.uBubbleOn, bw ? 1 : 0);
    if (bw) {
      gl.uniform4f(u.uBubbleGrid, bw.sx, 0, bw.cols, bw.rows);
      gl.uniform1f(u.uBubbleShift, bw.shift ?? 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
