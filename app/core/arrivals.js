// New books: read the publisher's list, find each book's exact place, make room, say what may go to the warehouse,
// and put it all into one list in walking order. Pure functions: nothing here saves, asks the AI or touches the screen.
import { key, cmp, plain, western, ownHouse } from './norm.js';
import { findColumns, isHeading } from './columns.js';
import { isbn13 } from './codes.js';

export const ROW_CM = 124, EASY_CM = 118, PAGE_CM = .0055, COVER_CM = .1, USUAL_CM = 1.9, KEEP = 2;

// ================================================================ the list
const str = v => v === null || v === undefined ? '' : western(v).replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/ +/g, ' ').trim();
/** The first whole number in a cell: «3 نسخ», "x3", 3.0 -> 3 */
const whole = v => { const m = /(\d[\d,٬]*)(?:[.٫]\d+)?/.exec(str(v)); return m ? parseInt(m[1].replace(/[,٬]/g, ''), 10) : null; };
const money = v => { let s = str(v).replace(/٫/g, '.').replace(/٬/g, ''); const m = /\d[\d.,]*/.exec(s); if (!m) return undefined; s = m[0].replace(/[.,]$/, ''); s = /,\d{1,2}$/.test(s) && !/\./.test(s) ? s.replace(',', '.') : s.replace(/,/g, ''); const n = Number(s); return n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : undefined; };
const SUM = /^(ال)?(مجموع|اجمالي)( |$)|^(grand |sub ?)?total( |$)|^sum$|^عدد (الكتب|العناوين|النسخ)( |$)/;

/** One sheet -> {items: [{t, a, pub, isbn, n, price, pages, sub, cartons, line, odd?}], skipped: [{line, text, why}], columns}. Nothing is dropped without a word. */
export function readItems(rows, { zero = false } = {}) {
  const { columns: C, first } = findColumns(rows, null, { loose: true }), items = [], skipped = []; if (C.title === undefined) return null;
  const get = (r, f) => C[f] === undefined ? '' : str(r[C[f]]), many = Object.keys(C).length >= 3; let sub = '';
  rows.forEach((r, i) => {
    if (i < first) return; const full = r.map(str), filled = full.filter(Boolean); if (!filled.length) return;
    const t = get(r, 'title').slice(0, 300), say = why => skipped.push({ line: i + 1, text: filled.join(' · ').slice(0, 120), why });
    if (filled.some(x => SUM.test(plain(x))) && !isbn13(get(r, 'isbn')) && (!get(r, 'author') || SUM.test(plain(get(r, 'author'))))) return say('total');
    if (filled.filter(isHeading).length >= 2) return say('heading');
    if (!/[\p{L}\p{N}]/u.test(t)) { if (filled.length === 1 && /\p{L}{2}/u.test(filled[0])) { sub = filled[0].slice(0, 80); return say('section'); } return say('no-title'); }
    const code = [get(r, 'isbn'), get(r, 'code')].map(x => isbn13(x)).find(Boolean), q = get(r, 'n'), n = q ? whole(q) : null;
    if (n === 0 && !zero) return say('none');
    const o = { t, a: get(r, 'author').slice(0, 300), n: Math.max(zero && n === 0 ? 0 : 1, Math.min(zero ? 99999 : 999, n ?? 1)), line: i + 1 }, p = whole(get(r, 'pages')), c = whole(get(r, 'cartons'));
    if (get(r, 'pub')) o.pub = get(r, 'pub').slice(0, 120); if (code) o.isbn = code; if (money(get(r, 'price'))) o.price = money(get(r, 'price')); if (p >= 4 && p <= 5000) o.pages = p; if (c > 0 && c < 1000) o.cartons = c;
    const s = get(r, 'sub') || sub; if (s) o.sub = s.slice(0, 80);
    if (many && filled.length === 1 || n > 999) o.odd = true; if (n === null && zero) o.blank = true; // only a title in a table with many columns: is it a book?
    items.push(o);
  });
  return { items: joinSame(items), skipped, columns: C };
}
/** A whole file (Map sheet name -> rows). Sheets without a title column are named, not read. */
export function readBook(book, o) {
  const out = { items: [], skipped: [], sheets: [] };
  for (const [name, rows] of book) { if (!rows.some(r => r.some(v => str(v)))) continue; const r = readItems(rows, o); if (!r) { out.skipped.push({ line: 0, text: name, why: 'sheet' }); continue; } out.sheets.push(name); out.items.push(...r.items); out.skipped.push(...r.skipped); }
  out.items = joinSame(out.items); return out;
}
const sameWriter = (a, b) => { a = plain(a); b = plain(b); return !a || !b || a === b; };
/** The same book on two lines of one list is one line with the copies of both. */
export function joinSame(items) {
  const by = new Map(), out = [];
  for (const x of items) {
    const k = plain(x.t), l = by.get(k) ?? by.set(k, []).get(k), had = l.find(y => sameWriter(y.a, x.a) && (!y.isbn || !x.isbn || y.isbn === x.isbn));
    if (!had) { const y = { ...x }; l.push(y); out.push(y); continue; }
    had.n = x.blank ? had.n : had.blank ? x.n : Math.min(99999, had.n + x.n); if (!x.blank) delete had.blank; if (x.cartons) had.cartons = (had.cartons ?? 0) + x.cartons; for (const f of ['a', 'pub', 'isbn', 'price', 'pages', 'sub']) if (!had[f] && x[f]) had[f] = x[f]; if (!x.odd) delete had.odd;
  }
  return out;
}
/** plain title -> [id], isbn -> id. titles: Map id -> {t, a, isbn, unclear} */
export function titleIndex(titles) { const t = new Map(), isbn = new Map(); for (const [id, r] of titles) { if (r.unclear) continue; const k = plain(r.t); t.has(k) ? t.get(k).push(id) : t.set(k, [id]); if (r.isbn) isbn.set(r.isbn, id); } return { t, isbn, titles }; }
const shareWord = (a, b) => { const B = new Set(plain(b).split(' ')); return plain(a).split(' ').some(w => w.length > 2 && B.has(w)) || plain(a) === plain(b); };
/** Do we know this book? -> title id or null. The number decides first (unless the titles have nothing in common: a wrong number), then title and author. */
export function known(ix, x) {
  const num = x.isbn && ix.isbn.get(x.isbn); if (num && shareWord(ix.titles.get(num).t, x.t)) return num;
  const a = plain(x.a); let near = null; for (const id of ix.t.get(plain(x.t)) ?? []) { const b = plain(ix.titles.get(id).a); if (a === b) return id; if (!a || !b) near ??= id; }
  return near;
}

// ================================================================ sections
/** Bookcases with the same sign are one section. -> [{id: first bookcase, name, shelves: [id], house}] */
export function sectionsOf(shelves) {
  const by = new Map(); for (const s of shelves) { if (s.wall === 't') continue; const k = plain(s.section) || '#' + s.id; by.has(k) ? by.get(k).shelves.push(s.id) : by.set(k, { id: s.id, name: s.section || s.label || s.id, shelves: [s.id], house: ownHouse({ pub: s.section ?? '' }) }); }
  return [...by.values()];
}
export const sectionOf = (sections, shelf) => sections.find(s => s.shelves.includes(String(shelf))) ?? null;
const short = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const ch of s) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((a >>> 0).toString(36) + (b >>> 0).toString(36)).slice(0, 14); };
/** What to remember when a person says "this belongs there". -> [[id, {k, key, sec}]] */
export function lessons({ a, pub, sub }, sec) {
  const out = [], put = (k, key) => out.push([k + short(k + key), { k, key: key.slice(0, 200), sec }]);
  if (plain(a)) put('a', plain(a)); if (plain(sub)) put('s', `${plain(pub)}|${plain(sub)}`); return out;
}
/** Everything we can tell without asking anybody. -> {sec, sure: true, by: 'shelf'|'house'|'author'|'publisher'|'same'} or null
 *  D: {sections, ix (titleIndex), places: Map titleId -> [shelf], learn: Map id -> {sec}, writers: from writersOf()} */
export function guess(x, D) {
  const ok = sec => sec && D.sections.some(s => s.id === sec) ? sec : null, tid = x.tid ?? known(D.ix, x), at = tid && D.places.get(tid)?.map(s => sectionOf(D.sections, s)?.id).find(Boolean);
  if (at) return { sec: at, sure: true, by: 'shelf' };
  const house = D.sections.find(s => s.house); if (house && ownHouse({ title: x.t, pub: x.pub })) return { sec: house.id, sure: true, by: 'house' };
  for (const [id, l] of lessons(x, '')) { const sec = ok(D.learn.get(id)?.sec); if (sec) return { sec, sure: true, by: l.k === 'a' ? 'author' : 'publisher' }; }
  const w = plain(x.a) && D.writers?.get(plain(x.a)); if (w && w.n >= 3 && w.secs.size === 1) return { sec: [...w.secs][0], sure: true, by: 'same' };
  return null;
}
/** Which sections each author already stands in: three titles in one single section are as good as knowing. */
export function writersOf(titles, places, sections) {
  const W = new Map(); for (const [id, t] of titles) { const a = plain(t.a), at = places.get(id); if (!a || !at || t.unclear) continue; const w = W.get(a) ?? W.set(a, { n: 0, secs: new Set() }).get(a); w.n++; for (const s of at) { const q = sectionOf(sections, s); if (q) w.secs.add(q.id); } } return W;
}

// ================================================================ thickness
const mid = v => { v = [...v].sort((a, b) => a - b); const n = v.length; return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : NaN; };
const byPages = p => p * PAGE_CM + COVER_CM;
/** What measured books teach: how much thicker or thinner than the rule our books are, and the usual book of each section. */
export function learnThickness(titles, rows = {}, sections = []) {
  const r = []; for (const t of titles.values()) if (t.w && t.pages && !t.est) r.push(t.w / byPages(t.pages));
  const n = r.length, m = n ? mid(r) : 1, k = Math.max(.5, Math.min(2, (m * n + 4) / (n + 4))), usual = new Map(), all = []; // few books say little: start from the rule
  const at = new Map(); for (const key in rows) { const q = key.split('-')[0], s = sectionOf(sections, q)?.id ?? q; for (const x of rows[key]) { const t = titles.get(x.t), w = x.w ?? (t?.est ? null : t?.w); if (w) { (at.get(s) ?? at.set(s, []).get(s)).push(w); all.push(w); } } }
  for (const [s, v] of at) if (v.length >= 5) usual.set(s, mid(v)); return { k, n, usual, all: all.length >= 5 ? mid(all) : USUAL_CM };
}
/** One copy in cm. -> {w, how: 'measured'|'pages'|'section'} ; everything but 'measured' is an estimate */
export function thickness(x, L, shelf) {
  const r = v => Math.round(v * 100) / 100; if (x.w > 0 && !x.est) return { w: x.w, how: 'measured' };
  if (x.w > 0) return { w: x.w, how: 'pages' };
  if (x.pages) return { w: r(Math.max(.3, Math.min(9, byPages(x.pages) * L.k))), how: 'pages' };
  return { w: r(L.usual.get(String(shelf)) ?? L.all), how: 'section' };
}

// ================================================================ the plan
const EPS = 1e-6, wide = e => (e.n - e.out) * e.w + e.add.reduce((s, x) => s + x.n * x.w, 0), gone = e => e.n - e.out <= 0 && !e.add.length;
/** Bookcases of one section as one run, as long as their books really go on from one to the next. */
function runsOf(section, S, K) {
  const out = []; let last = null;
  for (const id of section.shelves) {
    const s = S.shelves.find(x => x.id === id), keys = []; for (let r = 1; r <= s.rows; r++) for (const x of S.rows[`${id}-${r}`] ?? []) if (!x.p && !S.titles.get(x.t)?.unclear) keys.push(K(x.t));
    if (!out.length || last && keys.length && cmp(last, keys[0]) > 0) out.push([s]); else out.at(-1).push(s); if (keys.length) last = keys.at(-1);
  }
  return out;
}
/** Everything still to do for the new books.
 *  S: {shelves: [{id, rows, section}], rows: {'2-3': [{id, t, n, w?, p?}]}, titles: Map, lines: [{id, state, t, a, tid?, n, sec?, item?, pages?, w?, isbn?}]}
 *  lines: 'ok' = to the shelf, 'out' = take off the shelf, 'store' = carry to the warehouse. Others are ignored.
 *  opt: {refused: Set of 'line:id' | 'item:id', sold: Map titleId -> time of the last sale, since: Map titleId -> time it came}
 *  -> {steps, offers: [{key, line?|item?, titleId, t, n, of, why: 'extra'|'slow', last, section}], held: [{line, n, section}], unsorted: [line id]} */
export function plan(S, { refused = new Set(), sold = new Map(), since = new Map() } = {}) {
  const sections = sectionsOf(S.shelves), L = learnThickness(S.titles, S.rows, sections), ix = titleIndex(S.titles), keys = new Map(), K = id => { let k = keys.get(id); if (!k) keys.set(id, k = key(S.titles.get(id)?.t ?? '')); return k; };
  const out = { steps: [], offers: [], held: [], unsorted: [] }, bySec = new Map(), outs = new Map(), at = new Map(), house = sections.find(s => s.house);
  for (const k in S.rows) for (const x of S.rows[k]) at.set(x.id, k);
  for (const l of S.lines) {
    if (l.state === 'out' && at.has(l.item)) outs.set(l.item, [...(outs.get(l.item) ?? []), l]);
    if (l.state !== 'ok') continue; const sec = sections.find(s => s.id === l.sec) ?? sectionOf(sections, l.sec);
    if (!sec) { out.unsorted.push(l.id); continue; } (bySec.get(sec) ?? bySec.set(sec, []).get(sec)).push({ ...l, tid: S.titles.has(l.tid) ? l.tid : known(ix, l) });
  }
  for (const sec of sections) {
    const lines = bySec.get(sec) ?? [], runs = runsOf(sec, S, K).map(shelves => makeRun(shelves, S, L, K, outs)); if (!lines.length && !runs.some(r => r.outs)) continue;
    for (const l of lines) { // beside its own copies; otherwise the run with the most air
      const run = runs.find(r => r.els.some(e => e.old && e.t === l.tid)) ?? [...runs].sort((a, b) => b.free() - a.free())[0]; const t = S.titles.get(l.tid); run.put(l, thickness(t?.w ? t : { w: l.w, est: true, pages: l.pages ?? t?.pages }, L, sec.id));
    }
    for (const run of runs) if (run.outs || run.els.some(e => e.add.length)) solve(run, S, out, { refused, sold, since, sec, house });
  }
  for (const l of S.lines) if (l.state === 'store') out.steps.push({ kind: 'store', key: 'store:' + l.id, line: l.id, t: l.t, titleId: l.tid ?? null, n: l.n });
  return out;
}
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
function makeRun(shelves, S, L, K, outs) {
  const R = [], els = [], thick = x => thickness({ ...(S.titles.get(x.t) ?? {}), ...(x.w ? { w: x.w, est: false } : {}) }, L, '').w;
  for (const s of shelves) for (const r of [...(S.rows[`${s.id}-11`]?.length ? [11] : []), ...Array.from({ length: s.rows }, (_, k) => k + 1)]) { R.push({ shelf: s.id, row: r, had: 0 }); for (const x of S.rows[`${s.id}-${r}`] ?? []) { const v = outs.get(x.id) ?? [], e = { old: true, id: x.id, t: x.t, key: K(x.t), n: x.n, out: Math.min(x.n, v.reduce((q, l) => q + l.n, 0)), lines: v, w: thick(x), add: [], row: R.length - 1, wait: !!x.p, loose: !!x.p || !!S.titles.get(x.t)?.unclear }; R.at(-1).had += e.n * e.w; els.push(e); } }
  // a row that is over already may stay, but never grows
  for (const r of R) r.cap = Math.max(ROW_CM, r.had); for (const e of els) if (e.wait) { R[e.row].cap -= (e.n - e.out) * e.w; R[e.row].wait = true; } // a book that waits for its own move keeps its room where it stands
  return { R, els, outs: els.some(e => e.lines.length), counted: els.length > 0,
    free() { return R.reduce((s, r) => s + r.cap - r.had, 0) - els.reduce((s, e) => s + e.add.reduce((q, x) => q + x.n * x.w, 0), 0); },
    put(l, { w, how }) {
      const twin = els.find(e => e.old && e.t === l.tid && !e.wait); if (twin) { twin.add.push({ line: l, n: l.n, w: twin.w }); return; }
      const me = key(S.titles.get(l.tid)?.t ?? l.t); let i = -1, k = 0; for (; k < els.length; k++) { const e = els[k]; if (e.loose) continue; if (cmp(e.key, me) > 0) break; i = k; }
      if (i < 0 && k === els.length) k = els.length; else if (i >= 0) { k = i + 1; if (els[i].old) while (k < els.length && els[k].loose && els[k].row === els[i].row) k++; }
      els.splice(k, 0, { old: false, id: null, t: l.tid, name: l.t, key: me, n: 0, out: 0, lines: [], w, how, add: [{ line: l, n: l.n, w }], row: null, loose: false });
    } };
}
/** Can these stand in the rows in this order at all? */
function fitsIn(els, R) { let i = 0; for (const r of R) { let w = 0; while (i < els.length) { const q = wide(els[i]); if (w + q > r.cap + EPS) break; w += q; i++; } } return i === els.length; }
/** Fewest books carried to another row; then rows that are not packed to the last centimetre; then the earlier row. -> row of each */
function share(els, R) {
  const N = els.length, M = R.length, W = els.map(wide), back = Array.from({ length: M }, () => new Int32Array(N + 1)); let f = new Float64Array(N + 1).fill(Infinity); f[0] = 0;
  for (let r = 0; r < M; r++) {
    const g = new Float64Array(N + 1);
    for (let j = 0; j <= N; j++) {
      let best = Infinity, from = j, w = 0, move = 0;
      for (let i = j; i >= 0; i--) {
        if (i < j) { const e = els[i]; w += W[i]; if (w > R[r].cap + EPS) break; move += e.old ? (e.row === r ? 0 : (e.n - e.out) * 1000 + 1) : r * 1e-4; }
        const c = f[i] + move + (w > EASY_CM ? (w - EASY_CM) * .1 : 0); if (c < best - 1e-9) { best = c; from = i; }
      }
      g[j] = best; back[r][j] = from;
    }
    f = g;
  }
  if (f[N] === Infinity) return null; const at = new Int32Array(N); let j = N; for (let r = M - 1; r >= 0; r--) { const i = back[r][j]; for (let q = i; q < j; q++) at[q] = r; j = i; } return at;
}
function solve(run, S, out, { refused, sold, since, sec, house }) {
  const { R } = run, live = () => run.els.filter(e => !gone(e) && !e.wait); const base = { section: sec.id, name: sec.name };
  if (!fitsIn(live(), R)) {
    // ---- what might leave, in this order: copies above two, then what has not sold for longest; the last copy at the very end
    const cand = [], seen = e => [sold.get(e.t) ?? 0, since.get(e.t) ?? 0]; const age = (a, b) => { const x = seen(a), y = seen(b); return x[0] - y[0] || x[1] - y[1] || b.w - a.w; };
    for (const e of run.els) for (const a of e.add) { const more = Math.min(a.n, e.n - e.out + e.add.reduce((s, x) => s + x.n, 0) - KEEP); if (more > 0) cand.push({ e, a, most: more, why: 'extra' }); }
    cand.sort((x, y) => y.most * y.e.w - x.most * x.e.w);
    const old = run.els.filter(e => e.old && !e.loose && e.n - e.out > 0), rest = new Map(old.map(e => [e, e.n - e.out]));
    for (const e of [...old].sort((a, b) => (b.n - b.out) * b.w - (a.n - a.out) * a.w)) if (rest.get(e) > KEEP) { cand.push({ e, most: rest.get(e) - KEEP, why: 'extra' }); rest.set(e, KEEP); }
    const slow = old.filter(e => !e.add.length).sort(age); for (const e of slow) if (rest.get(e) > 1) cand.push({ e, most: rest.get(e) - 1, why: 'slow' }); for (const e of slow) cand.push({ e, most: 1, why: 'slow', last: true });
    const ok = cand.filter(c => !refused.has(c.a ? 'line:' + c.a.line.id : 'item:' + c.e.id)), take = (c, n) => { if (c.a) c.a.n -= n; else c.e.out += n; }, was = [], fine = () => fitsIn(live(), R);
    for (const c of ok) { c.got = c.most; take(c, c.most); was.push(c); if (fine()) break; }
    const enough = fine(); if (enough) for (const c of [...was].reverse()) { let lo = 0, hi = c.got; while (lo < hi) { const m = (lo + hi) >> 1; take(c, m - c.got); const good = fine(); take(c, c.got - m); good ? hi = m : lo = m + 1; } take(c, lo - c.got); c.got = lo; }
    // when even that is not enough only the spare copies are worth asking about
    const ask = new Map(); for (const c of was) { if (c.got > 0 && (enough || c.why === 'extra')) { const k = c.a ? 'line:' + c.a.line.id : 'item:' + c.e.id, o = ask.get(k); if (o) { o.n += c.got; o.last ||= !!c.last; o.why = c.why; } else ask.set(k, { key: k, ...(c.a ? { line: c.a.line.id } : { item: c.e.id }), titleId: c.e.t, t: S.titles.get(c.e.t)?.t ?? c.a.line.t, n: c.got, of: c.a ? c.a.line.n : c.e.n - c.e.out + c.got, why: c.why, last: !!c.last, shelf: c.e.old ? R[c.e.row].shelf : null, row: c.e.old ? R[c.e.row].row : null, ...base }); } }
    for (const c of was) take(c, -c.got); out.offers.push(...ask.values());
    // ---- until somebody says yes: the books that fit are carried, the others wait
    while (!fine()) {
      let worst = null; for (const e of run.els) for (const a of e.add) if (!worst || a.n * a.w > worst.a.n * worst.a.w) worst = { e, a }; if (!worst) break;
      worst.e.add = worst.e.add.filter(x => x !== worst.a); out.held.push({ line: worst.a.line.id, t: worst.a.line.t, n: worst.a.n, ...base });
    }
  }
  const els = live(), to = share(els, R); els.forEach((e, i) => { e.i = i; e.to = to ? to[i] : e.row; });
  const nm = e => e && (S.titles.get(e.t)?.t ?? e.name ?? ''), P = r => ({ shelf: R[r].shelf, row: R[r].row });
  for (const e of run.els) for (const l of e.lines) out.steps.push({ kind: 'out', key: 'out:' + l.id, line: l.id, item: e.id, titleId: e.t, t: nm(e), n: Math.min(l.n, e.n), of: e.n, ...P(e.row), ...base });
  // ---- room: whole ends of rows go on to the next one; a row gives before it takes, so none is ever too full on the way
  const phys = R.map((_, r) => els.filter(e => e.old && e.row === r)), groups = new Map(); for (const e of els) if (e.old && e.to !== e.row) { const k = e.row * 100 + e.to; (groups.get(k) ?? groups.set(k, { from: e.row, to: e.to, v: [] }).get(k)).v.push(e); }
  const left = [...groups.values()];
  while (left.length) { let q = left.findIndex(g => !left.some(o => o !== g && o.from === g.to)); if (q < 0) q = 0; const [g] = left.splice(q, 1);
    phys[g.from] = phys[g.from].filter(e => !g.v.includes(e)); const v = phys[g.to]; let p = v.findIndex(e => e.i > g.v[0].i); if (p < 0) p = v.length;
    out.steps.push({ kind: 'shift', key: 'shift:' + g.v.map(e => e.id).join('+'), ids: g.v.map(e => e.id), n: g.v.reduce((s, e) => s + e.n - e.out, 0), from: P(g.from), to: P(g.to), after: v[p - 1]?.id ?? null, end: g.to > g.from ? 'last' : 'first', first: nm(g.v[0]), last: nm(g.v.at(-1)), ...base }); v.splice(p, 0, ...g.v); }
  for (const e of els) for (const a of e.add) {
    const v = phys[e.to]; let p = v.indexOf(e); const join = p >= 0; if (!join) { p = v.findIndex(x => x.i > e.i); if (p < 0) p = v.length; }
    const near = v[p - 1], next = v[join ? p + 1 : p], first = v.slice(0, p).reduce((s, x) => s + x.n - x.out + (x.put ?? 0), 0) + 1 + (join ? e.n - e.out + (e.put ?? 0) : 0);
    out.steps.push({ kind: 'place', key: 'place:' + a.line.id, line: a.line.id, titleId: e.t ?? null, t: nm(e), a: S.titles.get(e.t)?.a || a.line.a || '', n: a.n, ...P(e.to), after: near?.id ?? null, right: nm(near) || null, left: nm(next) || null, rightId: near?.t ?? null, leftId: next?.t ?? null, at: R[e.to].wait ? null : first, join: join ? e.id : null, have: join ? e.n - e.out + (e.put ?? 0) : 0, w: a.w, how: join ? 'measured' : e.how, counted: run.counted, house: sec === house, ...base });
    e.put = (e.put ?? 0) + a.n; if (!join) v.splice(p, 0, e);
  }
}
/** Rows that got new books since they were last photographed. lines: done ones, with `at` and `key` ('3-2'). */
export function rowsToPhoto(lines, checked) { const M = new Map(); for (const l of lines) if (l.state === 'done' && l.key && l.at > (checked[l.key]?.at ?? 0)) M.set(l.key, (M.get(l.key) ?? 0) + l.n); return [...M].map(([key, n]) => { const [shelf, row] = key.split('-'); return { shelf, row: +row, n }; }); }
