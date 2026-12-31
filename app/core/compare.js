// What a camera read in a row, against what the list says stands there.
import { plain } from './norm.js';
import { distance, stem } from './search.js';

const cache = new Map();
const cut = s => { let w = cache.get(s); if (!w) { w = plain(s).split(' ').filter(Boolean).map(stem); if (cache.size > 20000) cache.clear(); cache.set(s, w); } return w; };
const word = (a, b) => { if (a === b) return 1; const n = Math.max(a.length, b.length), x = distance(a, b, n * .45); return x === Infinity ? 0 : 1 - x / n; };
function overlap(A, B) {
  if (!A.length || !B.length) return 0; let hit = 0, all = 0; const free = new Set(B);
  for (const a of A) { let best = 0, at = null; for (const b of free) { const q = word(a, b); if (q > best) { best = q; at = b; } } all += a.length; if (best > .55) { hit += best * a.length; free.delete(at); } }
  let rest = 0; for (const b of free) rest += b.length;
  return 2 * hit / (2 * all + rest - (all - hit) + 1e-9);
}
/** 0..1: could these be the same book? Bears wrong letters, joined words and half-read titles. */
export function likeness(a, b) {
  const A = cut(a.title ?? a.t ?? ''), B = cut(b.title ?? b.t ?? ''); if (!A.length || !B.length) return 0;
  const ja = A.join(''), jb = B.join(''), n = Math.max(ja.length, jb.length);
  const x = n <= 60 ? distance(ja, jb, n * .45) : Infinity, t = Math.max(overlap(A, B), overlap(B, A), x === Infinity ? 0 : 1 - x / n);
  const short = Math.min(ja.length, jb.length), part = short >= 6 && (ja.startsWith(jb) || jb.startsWith(ja)) ? .8 : 0;
  let s = Math.max(t, part); const au = a.author ?? a.a, bu = b.author ?? b.a;
  if (au && bu) { const q = overlap(cut(au), cut(bu)); s = q > .7 ? Math.min(1, s + .12) : q < .25 ? s - .08 : s; }
  return s;
}

/** Longest run of pairs in the same order on both sides. */
function inOrder(pos) {
  const n = pos.length, len = Array(n).fill(1), prev = Array(n).fill(-1); let b = -1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) if (pos[j] < pos[i] && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; } if (b < 0 || len[i] > len[b]) b = i; }
  const s = new Set(); for (let i = b; i >= 0; i = prev[i]) s.add(i); return s;
}
/** read, stored: [{title, author}] right to left. -> {pairs: [{read, stored, score, moved}], fresh: [read index], gone: [stored index]} */
export function match(read, stored, least = .62) {
  const all = []; read.forEach((r, i) => stored.forEach((s, j) => { const q = likeness(r, s); if (q >= least) all.push({ read: i, stored: j, score: q, near: Math.abs(i / read.length - j / stored.length) }); }));
  all.sort((a, b) => (b.score - b.near * .08) - (a.score - a.near * .08));
  const R = new Set(), S = new Set(), pairs = []; for (const p of all) if (!R.has(p.read) && !S.has(p.stored)) { R.add(p.read); S.add(p.stored); pairs.push(p); }
  pairs.sort((a, b) => a.read - b.read); const ok = inOrder(pairs.map(p => p.stored));
  return { pairs: pairs.map(({ near, ...p }, i) => ({ ...p, moved: !ok.has(i) })), fresh: read.map((_, i) => i).filter(i => !R.has(i)), gone: stored.map((_, j) => j).filter(j => !S.has(j)) };
}

/** For the screens. read: [{t|title, a|author, n, sure, pic}] right to left.
 *  -> {items: [{kind:'same'|'moved'|'elsewhere'|'new', id?, title, author, n, sure, read, from?}], missing: [item id], gone: [{id, title, author, n, right}], extra: [index], order: [{itemId, after}]}
 *  `items` can go straight to checkRow once the unsure ones were answered. */
export function compareRow(snap, shelf, row, read) {
  const v = snap.rows[`${shelf}-${row}`] ?? [], book = x => ({ id: x.id, title: snap.titles.get(x.t)?.t ?? '', author: snap.titles.get(x.t)?.a ?? '', n: x.n });
  // several copies side by side are read one spine at a time: neighbours that are alike are one entry
  // ...unless the list knows both as two books (part 1, part 2)
  const own = new Set(v.map(x => plain(book(x).title))), two = (a, b) => plain(a.title) !== plain(b.title) && own.has(plain(a.title)) && own.has(plain(b.title));
  const R = []; for (const r of read) { const x = { title: r.title ?? r.t ?? '', author: r.author ?? r.a ?? '', n: r.n ?? 1, sure: Number(r.sure ?? 1), pic: r.pic, at: R.length }, l = R.at(-1); if (l && x.title && likeness(l, x) > .9 && !two(l, x)) { l.n += x.n; l.pic ??= x.pic; if (x.sure > l.sure) { l.title = x.title; l.author = x.author; l.sure = x.sure; } } else R.push(x); }
  const S = v.map(book), M = match(R, S), by = new Map(M.pairs.map(p => [p.read, p])), items = [];
  const others = M.fresh.length ? Object.keys(snap.rows).filter(k => k !== `${shelf}-${row}`).flatMap(k => snap.rows[k].map(x => ({ ...book(x), k }))).concat([...snap.S.missing].filter(([, d]) => d.off).map(([id, d]) => ({ id, title: snap.titles.get(d.t)?.t ?? '', author: snap.titles.get(d.t)?.a ?? '', n: d.n, k: `${d.shelf}-${d.row}`, off: true }))) : [];
  const taken = new Set();
  R.forEach((r, i) => {
    const p = by.get(i), q = { read: r.title, sure: r.sure, pic: r.pic, n: r.n };
    if (p) { const s = S[p.stored]; return items.push({ ...q, kind: p.moved ? 'moved' : 'same', id: s.id, title: s.title, author: s.author, was: s.n, score: p.score }); }
    let best = null, top = .82; if (r.sure >= .5) for (const o of others) if (!taken.has(o.id)) { const l = likeness(r, o) + (o.off ? .02 : 0); if (l > top) { top = l; best = o; } }
    if (best) { taken.add(best.id); return items.push({ ...q, kind: 'elsewhere', id: best.id, title: best.title, author: best.author, was: best.n, from: best.k, score: top }); }
    items.push({ ...q, kind: 'new', title: r.title, author: r.author });
  });
  return { items, missing: M.gone.map(j => S[j].id), gone: M.gone.map(j => ({ ...S[j], right: S[j - 1]?.title ?? null })),
    extra: items.flatMap((x, i) => x.kind === 'new' ? [i] : []), order: items.flatMap((x, i) => x.kind === 'moved' ? [{ itemId: x.id, after: items.slice(0, i).findLast(y => y.id)?.id ?? null }] : []) };
}
