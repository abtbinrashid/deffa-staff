// One change, made on fresh documents inside a transaction. Used by the Firestore store, the demo store and tools.
import { run, forLog, isEmpty, Refused } from './model.js';
import { PACKED } from './wire.js';

const LOG_MAX = 200000;
/** What the log keeps: only what changed, before and after. */
export function logBody(entry, patch, who) {
  const p = forLog(patch), side = i => { const o = {}; for (const c of ['rows', 'titles', 'docs']) if (Object.keys(p[c]).length) o[c] = Object.fromEntries(Object.entries(p[c]).map(([k, v]) => [k, v[i]])); if (p.shop) o.shop = p.shop[i]; return JSON.stringify(o); };
  const b = side(0), a = side(1);
  if (b.length > LOG_MAX || a.length > LOG_MAX) throw new Refused('too-big');
  return { op: entry.op, b, a, who };
}
export function patchOfLog(l) {
  const b = JSON.parse(l.b), a = JSON.parse(l.a), p = { rows: {}, titles: {}, docs: {} };
  for (const c of ['rows', 'titles', 'docs']) for (const k of new Set([...Object.keys(b[c] ?? {}), ...Object.keys(a[c] ?? {})])) p[c][k] = [b[c]?.[k] ?? (c === 'rows' ? [] : null), a[c]?.[k] ?? (c === 'rows' ? [] : null)];
  if (a.shop) p.shop = [b.shop, a.shop];
  return p;
}
const docOf = (book, s) => { const [c, id] = s.split('/'); return c === 'rows' ? 'rows/' + id.split('-')[0] : PACKED[c] ? book.chunk.get(s) ?? null : s; };

/** tx: {get(path) -> body|null, set(path, body), stamp} ; known: Book as last seen. -> {written: [[path, body]], patch, out} */
export async function commit(tx, entry, known, who) {
  if (await tx.get('log/' + entry.id)) return { written: [], patch: null, out: {}, again: true };
  const book = known.clone(), read = new Set();
  const refresh = async paths => { const need = [...paths].filter(p => p && !read.has(p)); need.forEach(p => read.add(p));
    (await Promise.all(need.map(p => tx.get(p)))).forEach((d, i) => { if (d) { const o = book.docs.get(need[i]); if (o) book.docs.set(need[i], { ...o, rev: 0 }); book.absorb(need[i], d); } }); return need.length; };
  for (let round = 0; round < 12; round++) {
    const r = run(book.state, entry.op, entry.args, { now: entry.now, day: entry.day, who });
    const body = isEmpty(r.patch) ? new Map() : book.write(r.patch);
    if (await refresh(new Set([...body.keys(), ...[...r.seen].map(s => docOf(book, s))]))) continue;
    const written = [];
    for (const f of entry.files ?? []) tx.set('pics/' + f.id, { d: f.d, w: f.w, h: f.h, rev: 1, log: entry.id });
    for (const [p, d] of body) { const x = { ...d, rev: book.rev(p) + 1, log: entry.id }; tx.set(p, x); written.push([p, x]); }
    if (written.length || entry.files?.length) tx.set('log/' + entry.id, logBody(entry, r.patch, who));
    return { written, patch: r.patch, out: r.out };
  }
  throw new Refused('busy');
}
