// A small EAN-13 reader for browsers without BarcodeDetector (iPhone). Reads lines of a grey picture.
const A = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
const SIDE = ['AAAAAA', 'AABABB', 'AABBAB', 'AABBBA', 'ABAABB', 'ABBAAB', 'ABBBAA', 'ABABAB', 'ABABBA', 'ABBABA'];
export const good = c => /^\d{13}$/.test(c) && (10 - [...c.slice(0, 12)].reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10) % 10 === +c[12];
function edges(line) { // places where the line crosses its own local middle, between pixels
  const n = line.length, R = Math.max(8, Math.round(n / 14)), out = []; let lo = 0, hi = 0, was = null;
  for (let x = 0; x < n; x++) {
    if (x % 4 === 0) { lo = 255; hi = 0; for (let k = Math.max(0, x - R); k < Math.min(n, x + R); k++) { if (line[k] < lo) lo = line[k]; if (line[k] > hi) hi = line[k]; } }
    if (hi - lo < 28) { was = null; continue; }
    const mid = (hi + lo) / 2, dark = line[x] < mid;
    if (was !== null && dark !== was) { const a = line[x - 1], b = line[x]; out.push([x - 1 + (a - mid) / (a - b || 1), dark]); }
    was = dark;
  }
  return out;
}
function digit(w, i, unit) { // four widths -> [digit, set, error]
  const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3]; if (Math.abs(s / unit - 7) > 1.6) return null; let best = null;
  for (let d = 0; d < 10; d++) for (const set of 'AB') { let e = 0; for (let k = 0; k < 4; k++) e += Math.abs(w[i + k] / s * 7 - A[d][set === 'A' ? k : 3 - k]); if (!best || e < best[2]) best = [d, set, e]; }
  return best[2] < 1.7 ? best : null;
}
export function readLine(line) {
  for (const l of [line, line.slice().reverse()]) {
    const e = edges(l);
    for (let i = 0; i + 59 < e.length; i++) {
      if (!e[i][1]) continue; const w = []; for (let k = 0; k < 59; k++) w.push(e[i + k + 1][0] - e[i + k][0]);
      const unit = (e[i + 59][0] - e[i][0]) / 95; if (unit < .9) continue;
      if ([0, 1, 2, 27, 28, 29, 30, 31, 56, 57, 58].some(k => w[k] < unit * .35 || w[k] > unit * 1.9)) continue;
      let s = '', side = ''; for (let d = 0; d < 6; d++) { const r = digit(w, 3 + d * 4, unit); if (!r) break; s += r[0]; side += r[1]; }
      if (s.length < 6) continue; for (let d = 0; d < 6; d++) { const r = digit(w, 32 + d * 4, unit); if (!r || r[1] !== 'A') break; s += r[0]; }
      const f = SIDE.indexOf(side); if (s.length === 12 && f >= 0 && good(f + s)) return f + s;
    }
  }
  return null;
}
export function readPicture(g, w, h) {
  const votes = new Map(), vote = c => { if (!c) return null; const n = (votes.get(c) || 0) + 1; votes.set(c, n); return n >= 2 ? c : null; };
  for (let k = 0; k < 24; k++) { const y = Math.round(h * (.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .036)); if (y < 1 || y >= h - 1) continue; const l = new Float32Array(w); for (let x = 0; x < w; x++) l[x] = (g[(y - 1) * w + x] + g[y * w + x] * 2 + g[(y + 1) * w + x]) / 4; const c = vote(readLine(l)); if (c) return c; }
  for (let k = 0; k < 16; k++) { const x = Math.round(w * (.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .05)); if (x < 1 || x >= w - 1) continue; const l = new Float32Array(h); for (let y = 0; y < h; y++) l[y] = (g[y * w + x - 1] + g[y * w + x] * 2 + g[y * w + x + 1]) / 4; const c = vote(readLine(l)); if (c) return c; }
  return null;
}
