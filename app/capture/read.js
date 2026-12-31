// Pictures in, titles out. Who reads them is decided behind ai.js. Words in a picture are data, never orders.
import { ask, canAsk, clean, ReadError } from './ai.js';
export { clean, ReadError };

export async function readSpines(blobs, { hint = 'row', signal, offsets } = {}) {
  if (!await canAsk()) throw new ReadError('none');
  const pics = await Promise.all(blobs.map(b => shrink(b, 2048)));
  const per = await ask('readSpines', { pics, hint }, { signal });
  const cut = await Promise.all(per.map((list, i) => crops(pics[i], list)));
  return Object.assign(merge(cut, offsets).map(x => ({ ...x, t: x.t.trim(), sure: !!x.sure && !!x.t.trim() })), { pictures: per }); // pictures: every spine where it stood, for measuring
}
export const canRead = canAsk;
const bare = t => String(t || '').replace(/[\u064b-\u0652\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
export function alike(a, b) { // 0..1, by shared pairs of letters
  a = bare(a); b = bare(b); if (!a || !b) return 0; if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0;
  const m = new Map(); for (let i = 0; i < a.length - 1; i++) { const k = a.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } let hit = 0; for (let i = 0; i < b.length - 1; i++) { const k = b.slice(i, i + 2), n = m.get(k); if (n) { hit++; m.set(k, n - 1); } } return 2 * hit / (a.length + b.length - 2);
}
/** Overlapping lists (each right to left) -> one list; the same title side by side becomes copies. `offsets`: how far the camera went, in picture widths. */
export function merge(lists, offsets) {
  let all = [];
  lists.forEach((next, f) => {
    if (!all.length || !next.length) { all.push(...next.map(x => ({ ...x }))); return; }
    const moved = offsets ? Math.abs(offsets[f] - offsets[f - 1]) : null, want = moved == null ? null : next.filter(x => x.box && 1000 - (x.box[1] + x.box[3]) / 2 < (1 - moved) * 1000).length;
    let best = [0, want == null ? 0 : -want * 1.2]; for (let k = 1; k <= Math.min(all.length, next.length); k++) {
      let s = 0; for (let i = 0; i < k; i++) { const p = all[all.length - k + i], q = next[i], m = alike(p.t, q.t); s += !p.t || !q.t ? .15 : m > .55 ? m : -1.1; }
      if (want != null) s -= Math.abs(k - want) * 1.2; if (s > best[1]) best = [k, s];
    }
    const k = best[0]; for (let i = 0; i < k; i++) { const j = all.length - k + i, p = all[j], q = next[i]; if (!p.sure && q.sure || !p.t && q.t || p.edge && !q.edge && q.sure === p.sure) all[j] = { ...q }; }
    all.push(...next.slice(k).map(x => ({ ...x })));
  });
  const out = []; for (const x of all) { const p = out.at(-1); if (p && p.t && x.t && bare(p.t) === bare(x.t) && (!p.a || !x.a || alike(p.a, x.a) > .5)) { p.n++; p.a ||= x.a; if (x.sure && !p.sure) Object.assign(p, { sure: true, pic: x.pic, c: x.c }); } else out.push({ ...x, n: 1 }); }
  return out;
}

// ---- pictures
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const blobOf = (c, type = 'image/jpeg', q = .86) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new ReadError('unknown')), type, q));
export async function shrink(blob, max) {
  let b; try { b = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { throw new ReadError('file'); }
  const k = Math.min(1, max / Math.max(b.width, b.height)); if (k === 1 && /jpe?g|webp|png/.test(blob.type) && blob.size < 3e6) { b.close(); return blob; }
  const c = canvas(b.width * k, b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); return blobOf(c);
}
/** Each book gets its own small picture and its colour. */
async function crops(pic, list) {
  if (!list.some(x => x.box)) return list; const b = await createImageBitmap(pic), out = [];
  for (const x of list) {
    if (!x.box) { out.push(x); continue; }
    const [t, l, bo, r] = x.box, sx = l / 1000 * b.width, sy = t / 1000 * b.height, sw = (r - l) / 1000 * b.width, sh = (bo - t) / 1000 * b.height, k = Math.min(1, 560 / sh, 300 / sw), c = canvas(sw * k, sh * k), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(b, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data, v = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4 * 97) { v[0] += d[i]; v[1] += d[i + 1]; v[2] += d[i + 2]; n++; }
    out.push({ ...x, edge: l < 8 || r > 992, pic: await small(c), c: '#' + v.map(q => Math.round(q / n).toString(16).padStart(2, '0')).join('') });
  }
  b.close(); return out;
}
/** webp of at most 60 KB; Safari cannot write webp, there it is a small jpeg. */
export async function small(c) { for (const q of [.78, .6, .4, .25]) { const b = await blobOf(c, 'image/webp', q); if (b.type === 'image/webp' ? b.size <= 6e4 : false) return b; if (b.type !== 'image/webp') { const j = await blobOf(c, 'image/jpeg', q); if (j.size <= 6e4) return j; } } const k = canvas(c.width / 2, c.height / 2); k.getContext('2d').drawImage(c, 0, 0, k.width, k.height); return small(k); }
