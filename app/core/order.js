// The order rule on one shelf. A port of kept, place, fits, judge, settle and state() in shelf-3d/excel_link.py.
// rows: {row number: [id]} right to left. G: Map id -> {t title, x unclear, n copies, w width in cm of all copies}.
// waiting: Set of ids that still have to move ("pending" in the Python).
import { key, cmp, norm } from './norm.js';
// G.cap(row): centimetres of boards in that row; left out = a bookcase of 1.24 m. A row takes a tight squeeze; past that, room is made once, generously.
const CM = 123.7, capOf = (G, r) => G.cap?.(r) ?? CM;
export const fullCm = (G, r) => capOf(G, r) + 2.8;

export const rowsOf = rows => Object.keys(rows).map(Number).sort((a, b) => a - b);
/** Row 11 is the top board: with books on it, it comes before row 1. Row 12, the cupboard below, is no part of the alphabet. */
export const TOP = 11, STORE = 12, aside = r => +r >= TOP;
const rank = r => r === TOP ? 0 : r, byRow = (a, b) => rank(a) - rank(b);
const main = rows => rowsOf(rows).filter(r => r < TOP || r === TOP && rows[r].length).sort(byRow);
export const flat = rows => main(rows).flatMap(r => rows[r]);
export const copyRows = rows => Object.fromEntries(Object.entries(rows).map(([r, v]) => [r, [...v]]));
const wide = (v, G) => v.reduce((w, i) => w + G.get(i).w, 0);
const sameRows = (a, b) => { const f = o => rowsOf(o).filter(r => o[r].length).map(r => r + ':' + o[r].join(',')).join(';'); return f(a) === f(b); };

/** Heaviest run already in order. rank = where each id stands (its index when left out). */
export function kept(I, K, N, rank) {
  const at = rank ?? new Map(I.map((i, k) => [i, k])), W = new Map(), prev = new Map();
  let best = null;
  for (const i of I) {
    let w = 0, p = null;
    for (const j of I) if (at.get(j) < at.get(i) && W.has(j) && cmp(K.get(j), K.get(i)) <= 0 && W.get(j) > w) { w = W.get(j); p = j; }
    W.set(i, w + N.get(i)); prev.set(i, p);
  }
  for (const [i, w] of W) if (best === null || w > W.get(best)) best = i;
  const out = new Set();
  for (let i = best; i !== null && i !== undefined; i = prev.get(i)) out.add(i);
  return out;
}

export function order(rows, G, waiting) {
  const I = flat(rows).filter(i => !G.get(i).x), at = new Map(I.map((i, k) => [i, k]));
  // inside a letter: those standing keep their order; one still waiting goes beside its own other copies, else behind them all
  const twin = new Map(I.filter(i => !waiting.has(i)).map(i => [norm(G.get(i).t), at.get(i)])), spot = i => waiting.has(i) ? twin.get(norm(G.get(i).t)) ?? 1e9 : at.get(i);
  return I.sort((a, b) => cmp(key(G.get(a).t), key(G.get(b).t)) || spot(a) - spot(b) || waiting.has(a) - waiting.has(b) || (a < b ? -1 : a > b ? 1 : 0));
}

function relieve(rows, seq, r0, had, wide, cap) { // same as relieve() in excel_link.py
  const full = r => cap(r) + 2.8;
  for (const way of ['roomy', 'tight', 'back']) {
    const q = Object.fromEntries(Object.entries(rows).map(([r, v]) => [r, [...v]])), room = []; for (const r of seq) q[r] ??= [];
    let ok = true; const k0 = seq.indexOf(r0);
    for (const k of way === 'back' ? seq.slice(0, k0 + 1).map((_, i) => k0 - i) : seq.keys()) {
      const r = seq[k], cur = q[r], out = []; if (wide(cur) <= full(r) || wide(cur) <= (had[r] ?? 0) + 1e-6) continue;
      const to = seq[way === 'back' ? k - 1 : k + 1]; if (to === undefined) { ok = false; break; }
      while (cur.length > 1 && wide(cur) > (way === 'roomy' ? cap(r) - 5.7 : full(r))) way === 'back' ? out.push(cur.shift()) : out.unshift(cur.pop());
      q[to] = way === 'back' ? [...q[to], ...out] : [...out, ...q[to]]; room.push({ from: r, to, ids: out });
    }
    if (ok) { Object.assign(rows, q); return room; }
  }
  return []; // no row has a gap: it has to squeeze in
}
/** Put one title in its place (rows changed in place). -> [{from, to, ids}] carried to the row beside it to make room. */
export function place(rows, G, id, after, waitingAfter = new Map(), growOnly = true) {
  let a = after ?? null;
  while (a !== null && waitingAfter.has(a)) a = waitingAfter.get(a);
  const had = Object.fromEntries(main(rows).map(r => [r, wide(rows[r], G)]));
  for (const r of main(rows)) rows[r] = rows[r].filter(i => i !== id);
  let r = 1, at = 0;
  if (a !== null) {
    r = main(rows).find(k => rows[k].includes(a)); at = rows[r].indexOf(a) + 1;
    while (at < rows[r].length && G.get(rows[r][at]).x) at++;
  } else for (const k of main(rows)) { const j = rows[k].findIndex(i => !G.get(i).x && !waitingAfter.has(i)); if (j >= 0) { r = k; at = j; break; } }
  (rows[r] ??= []).splice(at, 0, id);
  const seq = [...new Set([...main(rows), 1, 2, 3, 4, 5])].sort(byRow);
  return relieve(rows, seq, r, had, v => wide(v, G), k => capOf(G, k)).map(m => ({ ...m, ids: m.ids.filter(i => i !== id) }));
}

const afterMap = (ord, waiting, but) => new Map(ord.flatMap((j, q) => waiting.has(j) && j !== but ? [[j, q ? ord[q - 1] : null]] : []));

export function fits(rows, G, waiting, id, skip = new Set()) {
  const seq = flat(rows).filter(x => x === id || (!G.get(x).x && !waiting.has(x) && !skip.has(x))), k = seq.indexOf(id), me = key(G.get(id).t);
  return (!k || cmp(key(G.get(seq[k - 1]).t), me) <= 0) && (k + 1 === seq.length || cmp(me, key(G.get(seq[k + 1]).t)) <= 0);
}
/** Titles that just changed: waiting to move, or in place. `waiting` is changed in place. */
export function judge(rows, G, waiting, ids) {
  ids.forEach(i => waiting.delete(i));
  const on = new Set(flat(rows)), later = new Set(ids);
  for (const i of ids) { later.delete(i); if (on.has(i) && !G.get(i).x && !fits(rows, G, waiting, i, later)) waiting.add(i); }
}
/** A step that would now change nothing is no step. */
export function settle(rows, G, waiting) {
  const ord = order(rows, G, waiting);
  ord.forEach((i, k) => {
    if (!waiting.has(i)) return;
    const trial = copyRows(rows);
    place(trial, G, i, k ? ord[k - 1] : null, afterMap(ord, waiting, i));
    if (sameRows(trial, rows)) waiting.delete(i);
  });
}
/** Whatever is not waiting must be in order (a shelf seen for the first time). */
export function repair(rows, G, waiting, rank) {
  const I = flat(rows).filter(i => !G.get(i).x && !waiting.has(i));
  const stay = kept(I, new Map(I.map(i => [i, key(G.get(i).t)])), new Map(I.map(i => [i, G.get(i).n + 1 / 1024])), rank);
  I.forEach(i => { if (!stay.has(i)) waiting.add(i); });
}
/** Do one step now. -> room */
export function tick(rows, G, waiting, id) {
  const ord = order(rows, G, waiting), k = ord.indexOf(id);
  const room = place(rows, G, id, k ? ord[k - 1] : null, afterMap(ord, waiting, id));
  waiting.delete(id);
  return room;
}
/** Every step still to do on one shelf, in order, and how it looks at the end. */
export function plan(rows0, G, waiting) {
  const rows = copyRows(rows0), ord = order(rows0, G, waiting), left = afterMap(ord, waiting), steps = [];
  ord.forEach((id, k) => {
    if (!waiting.has(id)) return;
    left.delete(id);
    const after = k ? ord[k - 1] : null, room = place(rows, G, id, after, left);
    steps.push({ id, after, before: ord.slice(k + 1).find(j => !waiting.has(j)) ?? null, row: rowsOf(rows).find(r => rows[r].includes(id)), room: room.filter(m => m.ids.length).reverse() });
  });
  const all = afterMap(ord, waiting); // `now`: what to do with one title if it is the next one moved: never a neighbour that is itself waiting
  for (const s of steps) {
    let a = s.after; while (a !== null && waiting.has(a)) a = all.get(a);
    const r = copyRows(rows0), room = place(r, G, s.id, a, afterMap(ord, waiting, s.id)), row = rowsOf(r).find(k => r[k].includes(s.id));
    s.now = { row, after: a, before: r[row][r[row].indexOf(s.id) + 1] ?? null, room: room.filter(m => m.ids.length).reverse() };
    const from = v => v.slice(0, v.indexOf(s.id)).reduce((n, i) => n + G.get(i).n, 0); if (rows0[row]?.includes(s.id)) s.now.right = from(rows0[row]) - from(r[row]); // books it passes, to the right (+) or the left (-)
  }
  const last = new Map(rowsOf(rows).flatMap(r => rows[r].map(i => [i, r])));
  steps.forEach(s => { s.endRow = last.get(s.id); }); // a later step may carry it on to make room
  return { steps, final: rows };
}
/** The right alphabetical spot for a new title: {row, at}. `wish` = the row the person stands at. */
export function spot(rows, G, waiting, title, wish) {
  const me = key(title), seq = main(rows).flatMap(r => rows[r].map((i, k) => ({ r, k, i }))).filter(x => !G.get(x.i).x && !waiting.has(x.i));
  if (aside(wish)) return { row: wish, at: rows[wish]?.length ?? 0 };
  let k = -1; while (k + 1 < seq.length && cmp(key(G.get(seq[k + 1].i).t), me) <= 0) k++;
  const a = seq[k], b = seq[k + 1];
  if (!a && !b) return { row: wish ?? 1, at: rows[wish ?? 1]?.length ?? 0 };
  if (!a) return wish && wish < b.r && !rows[wish]?.length ? { row: wish, at: 0 } : { row: b.r, at: b.k };
  let at = a.k + 1; while (at < rows[a.r].length && G.get(rows[a.r][at]).x) at++;
  if (wish > a.r && at === rows[a.r].length) {
    if (b && b.r === wish) return { row: wish, at: b.k };
    if (!b || b.r > wish) return { row: wish, at: rows[wish]?.length ?? 0 };
  }
  return { row: a.r, at };
}
