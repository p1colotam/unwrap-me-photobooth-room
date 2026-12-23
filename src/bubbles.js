// The bubble wrap under the paper: a sheet (a Cover, so handfuls can be scrunched out of
// it) plus which bubbles are still intact. The renderer draws the bubbles from the same
// hex grid (render.js bubbleWrap), reading `img` (red 255 = intact) as a tiny texture.
import { Cover } from './paper.js';

export class Bubbles {
  constructor(W, H) {
    this.W = W;
    this.H = H;
    this.k = Math.min(W, H) / 1080;
    this.sx = 62 * this.k; // bubble spacing
    this.sy = this.sx * 0.866;
    this.R = this.sx * 0.41; // bubble radius (the shader uses the same)
    this.cols = Math.ceil(W / this.sx) + 2;
    this.rows = Math.ceil(H / this.sy) + 2;
    this.intact = new Uint8Array(this.cols * this.rows);
    this.img = new ImageData(this.cols, this.rows);
    this.sheet = new Cover(W, H, 0.25, 8 * this.k);
    this.reset();
  }

  reset() {
    this.intact.fill(1);
    this.img.data.fill(255);
    this.sheet.fill(1);
    this.version = (this.version ?? 0) + 1;
    this.shift = 0;
    this.speed = 0;
    this.sliding = false;
    this.gone = false;
  }

  centre(i, j) { return { x: i * this.sx + (j % 2) * 0.5 * this.sx, y: j * this.sy }; }

  // is the sheet here (and not on its way out)?
  here(x, y) { return !this.gone && !this.sliding && this.sheet.at(x, y) > 0.5; }
  get done() { return this.gone || this.sheet.left() < 0.05; }

  pop(i, j) {
    const n = j * this.cols + i;
    if (!this.intact[n]) return false;
    this.intact[n] = 0;
    this.img.data[n * 4] = 0;
    this.version++;
    return true;
  }

  // pop every intact bubble within r of the segment (x0, y0)-(x1, y1), where ok(x, y)
  // says it's reachable (no paper over it). Returns the centres popped.
  popAlong(x0, y0, x1, y1, r, ok = () => true) {
    if (this.gone || this.sliding) return [];
    const out = [];
    const reach = r + this.R * 0.45;
    const j0 = Math.max(0, Math.floor((Math.min(y0, y1) - reach) / this.sy)), j1 = Math.min(this.rows - 1, Math.ceil((Math.max(y0, y1) + reach) / this.sy));
    const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - reach) / this.sx) - 1), i1 = Math.min(this.cols - 1, Math.ceil((Math.max(x0, x1) + reach) / this.sx) + 1);
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (!this.intact[j * this.cols + i]) continue;
      const c = this.centre(i, j);
      const t = Math.max(0, Math.min(1, ((c.x - x0) * dx + (c.y - y0) * dy) / L2));
      if (Math.hypot(c.x - (x0 + dx * t), c.y - (y0 + dy * t)) > reach) continue;
      if (this.sheet.at(c.x, c.y) < 0.5 || !ok(c.x, c.y)) continue;
      this.pop(i, j);
      out.push(c);
    }
    return out;
  }

  // pop the one bubble nearest (x, y), within r
  popNear(x, y, r, ok = () => true) {
    if (this.gone || this.sliding) return null;
    let best = null, bd = Infinity;
    const j0 = Math.max(0, Math.floor((y - r) / this.sy)), j1 = Math.min(this.rows - 1, Math.ceil((y + r) / this.sy));
    for (let j = j0; j <= j1; j++) for (let i = Math.max(0, Math.floor((x - r) / this.sx) - 1); i <= Math.min(this.cols - 1, Math.ceil((x + r) / this.sx) + 1); i++) {
      if (!this.intact[j * this.cols + i]) continue;
      const c = this.centre(i, j);
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bd && d < r && this.sheet.at(c.x, c.y) > 0.5 && ok(c.x, c.y)) { bd = d; best = { i, j, ...c }; }
    }
    if (best) this.pop(best.i, best.j);
    return best;
  }

  // how much of what's left of the sheet has been popped (0..1)
  poppedShare() {
    let n = 0, p = 0;
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < this.cols; i++) {
      const c = this.centre(i, j);
      if (c.x < 0 || c.y < 0 || c.x > this.W || c.y > this.H || this.sheet.at(c.x, c.y) < 0.5) continue;
      n++;
      if (!this.intact[j * this.cols + i]) p++;
    }
    return n ? p / n : 1;
  }

  // all popped: the flat sheet slides down and away
  slideAway() { if (!this.gone && !this.sliding) { this.sliding = true; this.speed = 200 * this.k; } }
  update(dt) {
    if (!this.sliding) return;
    this.speed += 2600 * this.k * dt;
    this.shift += this.speed * dt;
    if (this.shift > this.H * 1.05) { this.sliding = false; this.gone = true; this.sheet.fill(0); }
  }
}
