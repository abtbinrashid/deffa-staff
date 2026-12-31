// Looks at small grey copies of the camera picture and says what is wrong. Pure numbers, runs on the device.
export const LOOK_W = 320;
export function grey(rgba, w, h) { const g = new Uint8Array(w * h); for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8; return g; }
/** {mean, clip, sharp, band:[top,bottom] (0..1), cols} */
export function measure(g, w, h) {
  let sum = 0, sq = 0, clip = 0; for (const v of g) { sum += v; sq += v * v; if (v > 250) clip++; }
  const N = g.length, mean = sum / N, varc = sq / N - mean * mean;
  let ls = 0, l2 = 0, n = 0; const cols = new Float32Array(w), rows = new Float32Array(h);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    const l = 2 * g[i] - g[i - 1] - g[i + 1]; // across the spines: a sideways shake shows here first
    ls += l; l2 += l * l; n++;
    rows[y] += Math.abs(g[i + 1] - g[i - 1]); cols[x] += g[i];
  }
  const lv = l2 / n - (ls / n) ** 2, m = cols.reduce((a, b) => a + b, 0) / w;
  for (let x = 0; x < w; x++) cols[x] = (cols[x] - m) / h;
  return { mean, clip: clip / N, sharp: lv / (varc + 60), band: band(rows), cols };
}
/** The tallest stretch of picture lines full of upright edges: where the spines are. */
function band(rows) {
  const h = rows.length, s = Array.from(rows, (_, i) => { let a = 0, n = 0; for (let k = -3; k <= 3; k++) if (rows[i + k] !== undefined) { a += rows[i + k]; n++; } return a / n; }), top = [...s].sort((a, b) => a - b)[Math.floor(h * .85)] || 1, on = s.map(v => v > top * .2);
  let best = [0, 0], at = -1, hole = 0; for (let y = 0; y <= h; y++) { if (on[y]) { if (at < 0) at = y; hole = 0; } else if (at >= 0 && ++hole > h * .04 || y === h) { if (at >= 0 && y - hole - at > best[1] - best[0]) best = [at, y - hole]; at = -1; hole = 0; } }
  return [best[0] / h, Math.min(1, best[1] / h)];
}
/** How far the picture slid sideways since last time, as a part of its width. Plus = the shelf slid right = the camera went left. */
export function slide(a, b, reach = .4) {
  if (!a || !b) return 0; const w = a.length, R = Math.floor(w * reach); let best = 0, low = Infinity, zero = 0;
  for (let d = -R; d <= R; d++) { let s = 0, n = 0; for (let x = Math.max(2, 2 + d); x < Math.min(w - 2, w - 2 + d); x += 1) { s += Math.abs(b[x] - a[x - d]); n++; } s = s / n * (1 + Math.abs(d) / w * .25); if (!d) zero = s; if (s < low) { low = s; best = d; } }
  return zero - low < .25 ? 0 : best / w;
}
export const LIMITS = { dark: 58, glare: .2, sharp: .055, fast: .75, tilt: 7, far: .4, near: .985 };
/** One hint at a time, the most useful first. `v` = {mean, clip, sharp, band, speed, tilt, portrait, kind, filming} */
export function hint(v, L = LIMITS) {
  if (v.mean < L.dark) return 'dark';
  if (v.kind === 'row' && v.portrait) return 'side';
  if (Math.abs(v.speed) > L.fast) return 'fast';
  if (v.clip > L.glare) return 'glare';
  if (v.tilt != null && Math.abs(v.tilt) > L.tilt) return 'tilt';
  if (v.missed) return 'back';
  if (v.sharp < L.sharp) return 'blur';
  if (v.kind === 'row' && v.band) { const t = v.band[1] - v.band[0]; if (t < L.far) return 'far'; if (t >= L.near) return 'near'; }
  return v.filming ? 'readyV' : 'ready';
}
/** Lamps, lenses and matt covers differ: "sharp" is also judged against the best this camera showed just now. */
export class Eye { constructor() { this.peak = 0; } need(sharp) { this.peak = Math.max(sharp, this.peak * .985); return Math.max(.012, Math.min(LIMITS.sharp, this.peak * .5)); } }
/** Choose frames while the camera slides: the sharpest one of every stretch, next ones overlapping by about half. */
export class Sweep {
  constructor({ step = .5, from = .32, lost = .72, min = LIMITS.sharp, max = 12 } = {}) { Object.assign(this, { step, from, lost, min, max, pos: 0, kept: [], best: null, eye: new Eye() }); }
  /** slid = part of the width since the last look; grab() copies the picture now, keep(copy) stores it. */
  look(slid, sharp, grab) {
    this.pos += slid; const last = this.kept.at(-1), gone = last ? Math.abs(this.pos - last.pos) : Infinity;
    if (this.kept.length >= this.max) return this;
    if (sharp >= Math.min(this.min, this.eye.need(sharp)) && (gone >= this.from) && (!this.best || sharp > this.best.sharp)) this.best = { pos: this.pos, sharp, copy: grab() };
    if (this.best && (!last ? true : gone >= this.step)) this.take();
    this.missed = !!last && !this.best && gone > this.lost; return this;
  }
  take() { this.kept.push(this.best); this.best = null; }
  end() { if (this.best && this.kept.length < this.max && Math.abs(this.best.pos - (this.kept.at(-1)?.pos ?? -9)) > .12) this.take(); this.best = null; return this.kept; }
}
