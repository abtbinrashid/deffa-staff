// What the shop knows and every way it can change, with no server in it. Each op reads and writes through a Draft,
// so one change is one patch: {rows, titles, docs} before and after. The server store runs the same ops in a transaction.
import { plain, ownHouse, western } from './norm.js';
import { rowCm } from './layout.js';
import * as O from './order.js';
import { shopCode, isbn13 } from './codes.js';
import { lessons } from './arrivals.js';

export const COPY_CM = 1.9;
export const LISTS = ['archive', 'missing', 'requests', 'jobs', 'arrivals', 'warehouse', 'learn'];
/** A line of new books: ask = section not known yet, ok = to the shelf, out = to take off the shelf, store = to carry to the warehouse, done; list = the heading of one delivery. */
export const LINE_STATES = ['list', 'ask', 'ok', 'out', 'store', 'done'];
export const LIMIT = { title: 300, author: 300, pub: 120, note: 500, name: 60, who: 60, how: 80, copies: 999, rowItems: 200, rows: 15, jobItems: 120, stock: 99999, pic: 60 * 1024 };
/** Questions a day to the free AI, for the whole shop. The database refuses the next one (rules/firestore.rules has the same number). */
export const AI_A_DAY = 300, aiDay = (now = Date.now()) => new Date(now - 288e5).toISOString().slice(0, 10).replaceAll('-', '');
export const REQUEST_STATES = ['asked', 'ordered', 'arrived', 'told'];

/** .code is one of the few the screens have words for; .why is the exact reason. */
const CODES = { 'not-allowed': 'denied', 'own-house': 'publisher', 'row-full': 'full', 'too-big': 'full', 'too-many': 'full', gone: 'conflict', busy: 'conflict', 'not-enough': 'conflict', failed: 'unknown',
  'sign-in-failed': 'password', 'no-account': 'no-account', 'bad-email': 'email', 'weak-password': 'weak', exists: 'exists', many: 'many', offline: 'offline', denied: 'denied', 'sign-up-closed': 'closed', 'bad-code': 'code', quota: 'quota', 'not-verified': 'unverified' };
export class Refused extends Error { constructor(why, more) { super(why); this.name = 'Refused'; this.why = why; this.code = CODES[why] ?? 'bad'; Object.assign(this, more); } }
const no = (code, more) => { throw new Refused(code, more); };
export const newId = (n = 12) => { const a = crypto.getRandomValues(new Uint8Array(n)); return Array.from(a, x => 'abcdefghijklmnopqrstuvwxyz234567'[x & 31]).join(''); };

export const emptyState = () => ({ shop: { name: '', shelves: [] }, rows: {}, checked: {}, titles: new Map(), archive: new Map(), missing: new Map(), requests: new Map(), jobs: new Map(), sales: new Map(), arrivals: new Map(), warehouse: new Map(), learn: new Map() });

const text = (v, max) => western(v ?? '').replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/ +/g, ' ').trim().slice(0, max);
const words = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/ +/g, ' ').trim().slice(0, max);
const count = (n, min = 0) => { n = Number(n); return Number.isInteger(n) && n >= min && n <= LIMIT.copies ? n : no('bad-count'); };
const price = p => { if (p === undefined || p === null || p === '') return undefined; p = Number(western(p).replace(/,/g, '.')); return p >= 0 && p < 1e6 ? Math.round(p * 100) / 100 : no('bad-price'); };
const isbn = v => v ? isbn13(v) ?? no('bad-isbn') : undefined;
const clean = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const rowKey = (s, r) => `${s}-${r}`;
export const splitKey = k => { const [s, r] = k.split('-'); return [s, +r]; };

/** One change being made. Nothing in the state itself is touched until commit(). */
export class Draft {
  constructor(S, ctx) { this.S = S; this.ctx = ctx; this.rows = new Map(); this.titles = new Map(); this.docs = new Map(); this.marks = new Map(); this.shop = null; this.seen = new Set(); }
  row(k) { this.seen.add('rows/' + k); return this.rows.has(k) ? this.rows.get(k) : this.S.rows[k] ?? []; }
  setRow(k, v) { if (v.length > LIMIT.rowItems) no('row-full'); this.rows.set(k, v); }
  title(id) { return this.titles.has(id) ? this.titles.get(id) : this.S.titles.get(id) ?? null; }
  setTitle(id, rec) { this.titles.set(id, rec && Object.freeze(rec)); if (rec && this.ix) this.note(id, rec); }
  /** plain title -> ids, and every code in use; built once per change. */
  index() { if (!this.ix) { this.ix = new Map(); this.codes = new Set(); for (const [id, t] of this.allTitles()) this.note(id, t); } return this.ix; }
  note(id, t) { const k = plainOf(t).t, v = this.ix.get(k); v ? v.includes(id) || v.push(id) : this.ix.set(k, [id]); this.codes.add(t.code); }
  *allTitles() { for (const [id, t] of this.S.titles) if (!this.titles.has(id)) yield [id, t]; for (const [id, t] of this.titles) if (t) yield [id, t]; }
  doc(c, id) { const k = c + '/' + id; this.seen.add(k); return this.docs.has(k) ? this.docs.get(k) : this.S[c].get(id) ?? null; }
  setDoc(c, id, v) { this.docs.set(c + '/' + id, v); }
  *list(c) { for (const [id, v] of this.S[c]) if (!this.docs.has(c + '/' + id)) yield [id, v]; for (const [k, v] of this.docs) if (v && k.startsWith(c + '/')) yield [k.slice(c.length + 1), v]; }
  shopDoc() { return this.shop ?? this.S.shop; }
  shelf(id) { return this.shopDoc().shelves.find(s => s.id === String(id)) ?? no('no-shelf'); }
  keysOf(s) { const p = s + '-', k = new Set(); for (const x of Object.keys(this.S.rows)) if (x.startsWith(p)) k.add(x); for (const x of this.rows.keys()) if (x.startsWith(p)) k.add(x); return [...k]; }
  *keys() { const k = new Set([...Object.keys(this.S.rows), ...this.rows.keys()]); yield* k; }
  where(item) { for (const k of this.keys()) { const v = this.rows.get(k) ?? this.S.rows[k], i = v.findIndex(x => x.id === item); if (i >= 0) { this.seen.add('rows/' + k); return { k, i, row: v, it: v[i] }; } } return null; }
  patch() {
    const p = { rows: {}, titles: {}, docs: {} };
    for (const [k, v] of this.rows) if (!same(this.S.rows[k] ?? [], v)) p.rows[k] = [this.S.rows[k] ?? [], v];
    for (const [k, v] of this.titles) if (!same(this.S.titles.get(k), v)) p.titles[k] = [this.S.titles.get(k) ?? null, v];
    for (const [k, v] of this.docs) { const [c, id] = k.split('/'), old = this.S[c].get(id) ?? null; if (!same(old, v)) p.docs[k] = [old, v]; }
    if (this.shop && !same(this.S.shop, this.shop)) p.shop = [this.S.shop, this.shop];
    if (this.marks.size) p.checked = Object.fromEntries(this.marks);
    return p;
  }
}
export const isEmpty = p => !p.shop && !p.checked && !Object.keys(p.rows).length && !Object.keys(p.titles).length && !Object.keys(p.docs).length;
/** A new state with the patch on it; everything untouched is shared with the old one. */
export function applyPatch(S, p) {
  const N = { ...S };
  if (Object.keys(p.rows).length) { N.rows = { ...S.rows }; for (const k in p.rows) N.rows[k] = p.rows[k][1]; }
  if (p.checked) N.checked = { ...S.checked, ...p.checked };
  if (Object.keys(p.titles).length) { N.titles = new Map(S.titles); for (const k in p.titles) p.titles[k][1] ? N.titles.set(k, p.titles[k][1]) : N.titles.delete(k); }
  for (const k in p.docs) { const [c, id] = k.split('/'); if (N[c] === S[c]) N[c] = new Map(S[c]); p.docs[k][1] ? N[c].set(id, p.docs[k][1]) : N[c].delete(id); }
  if (p.shop) N.shop = p.shop[1];
  return N;
}

// -------- one shelf at a time, as the order rule sees it
export function shelfView(rowsByKey, s, title) {
  const rows = {}, G = new Map(), waiting = new Set(), items = new Map();
  for (const k in rowsByKey) {
    const [sh, r] = splitKey(k); if (sh !== String(s)) continue;
    rows[r] = rowsByKey[k].map(x => {
      const t = title(x.t); items.set(x.id, x); if (x.p) waiting.add(x.id);
      G.set(x.id, { t: t?.t ?? '', x: !!t?.unclear, n: x.n, w: (x.w ?? t?.w ?? COPY_CM) * x.n }); return x.id;
    });
  }
  G.cap = r => rowCm(s, r); return { rows, G, waiting, items };
}
function open(D, s) { D.shelf(s); return shelfView(Object.fromEntries(D.keysOf(s).map(k => [k, D.row(k)])), s, t => D.title(t)); }
function close(D, s, V) {
  for (const r of O.rowsOf(V.rows)) {
    const old = D.row(rowKey(s, r)), v = V.rows[r].map(id => { const { p, ...x } = V.items.get(id); return V.waiting.has(id) ? { ...x, p: 1 } : x; });
    if (r > LIMIT.rows) { if (v.length) no('no-row'); continue; }
    if (!same(old, v)) D.setRow(rowKey(s, r), v);
  }
}
const goodRow = r => { r = Number(r); return Number.isInteger(r) && r >= 1 && r <= LIMIT.rows ? r : no('no-row'); };
const add = (D, V, it) => { const t = D.title(it.t); V.items.set(it.id, it); V.G.set(it.id, { t: t.t, x: !!t.unclear, n: it.n, w: (it.w ?? t.w ?? COPY_CM) * it.n }); };
const lift = (D, id) => { const w = D.where(id); if (!w) return null; D.setRow(w.k, w.row.filter(x => x.id !== id)); return { ...w, after: w.row[w.i - 1]?.id ?? null }; };
const settled = (D, s, V, ids) => { O.judge(V.rows, V.G, V.waiting, ids); O.settle(V.rows, V.G, V.waiting); close(D, s, V); };

const plains = new WeakMap();
/** The comparing form of a title record, worked out once per record. */
export function plainOf(r) { let p = plains.get(r); if (!p) plains.set(r, p = { t: plain(r.t), a: plain(r.a) }); return p; }
/** Same title and author -> the title we already have, or null. */
function findTitle(D, title, author) {
  const t = plain(title), a = plain(author); let near = null;
  for (const id of D.index().get(t) ?? []) { const r = D.title(id); if (!r || r.unclear || plainOf(r).t !== t) continue; const b = plainOf(r).a; if (a === b) return id; if (!a || !b) near ??= id; }
  return near;
}
function giveTitle(D, a) {
  const t = words(a.title, LIMIT.title); if (!t) no('no-title');
  const pub = words(a.pub, LIMIT.pub);
  if (!a.anyway && ownHouse({ title: t, pub })) no('own-house');
  const code = isbn(a.isbn), had = a.titleId && D.title(a.titleId) ? a.titleId : a.unclear ? null : findTitle(D, t, a.author);
  const extra = clean({ pub, isbn: code, price: price(a.price), note: words(a.note, LIMIT.note), c: /^#[0-9a-f]{6}$/i.test(a.c) ? a.c : undefined, w: a.w > 0 && a.w < 30 ? +a.w : undefined, est: a.w > 0 && a.est ? true : undefined, pages: a.pages > 3 && a.pages <= 5000 ? Math.round(a.pages) : undefined, h: a.h > 0 && a.h < 60 ? +a.h : undefined, pic: a.pic });
  if (had) {
    const old = D.title(had), fill = Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'est' && (old[k] === undefined || k === 'price' || (k === 'pic'))));
    if (fill.w && extra.est) fill.est = true; const real = extra.w && !extra.est && old.est; if (real) fill.w = extra.w;
    const au = !old.a && words(a.author, LIMIT.author); if (au) fill.a = au;
    if (Object.keys(fill).length) { const next = { ...old, ...fill }; if (real) delete next.est; D.setTitle(had, next); }
    return had;
  }
  const id = a.tid ?? no('bad-id'); D.index();
  D.setTitle(id, { t, a: words(a.author, LIMIT.author), code: shopCode(id, c => D.codes.has(c)), ...extra, ...(a.unclear ? { unclear: true } : {}) });
  return id;
}
const forgetMissing = (D, id) => { if (D.doc('missing', id)) D.setDoc('missing', id, null); };
const line = (D, ...v) => { const day = D.ctx.day, d = D.doc('sales', day); D.setDoc('sales', day, { l: [...(d?.l ?? []), [D.ctx.now, ...v].join('|')] }); };

/** What a photo of the row shows of a book we know: its thickness when that was only a guess, its spine when there was none. */
function look(D, it, x) {
  const t = D.title(it.t); if (!t) return; const next = { ...t };
  if (x.w > 0 && x.w < 30 && (t.est || !t.w)) { next.w = +x.w; delete next.est; } if (x.pic && !t.pic) { next.pic = x.pic; if (/^#[0-9a-f]{6}$/i.test(x.c)) next.c = x.c; }
  if (!same(t, next)) D.setTitle(it.t, next);
}
// -------- new books and the warehouse
const lineRec = a => clean({ l: String(a.l ?? '') || no('bad-id'), state: LINE_STATES.includes(a.state) ? a.state : no('bad-state'), t: words(a.t ?? a.title, LIMIT.title) || no('no-title'), a: words(a.a ?? a.author, LIMIT.author), pub: words(a.pub, LIMIT.pub), isbn: isbn(a.isbn),
  n: count(a.n ?? 1), price: price(a.price), pages: a.pages > 3 && a.pages <= 5000 ? Math.round(a.pages) : undefined, sub: words(a.sub, 80), sec: a.sec ? String(a.sec) : undefined, sure: !!a.sure, why: words(a.why, 80), tid: a.tid, item: a.item, key: a.key, src: a.src, w: a.w > 0 && a.w < 30 ? +a.w : undefined, at: a.at, by: a.by });
const lineOf = (D, id, ...states) => { const l = D.doc('arrivals', id) ?? no('gone'); return states.includes(l.state) ? l : no('gone'); };
const stockOf = (D, id) => D.doc('warehouse', id)?.n ?? 0;
function setStock(D, id, n, more) {
  D.title(id) ?? no('gone'); if (!Number.isInteger(n) || n < 0) no(n < 0 ? 'not-enough' : 'bad-count'); if (n > LIMIT.stock) no('bad-count'); const old = D.doc('warehouse', id);
  D.setDoc('warehouse', id, n ? clean({ ...old, ...more, n, at: D.ctx.now, by: D.ctx.who }) : null); if (!n) dropIfUnused(D, id);
}
/** The delivery a line belongs to when it did not come from a publisher: one lasting list. */
const ownList = (D, l) => { if (!D.doc('arrivals', l)) D.setDoc('arrivals', l, lineRec({ l, state: 'list', t: 'warehouse', n: 0, src: 'w', at: D.ctx.now, by: D.ctx.who })); return l; };
const newLine = (D, id, a) => { if (!id || D.doc('arrivals', id)) no('bad-id'); D.setDoc('arrivals', id, lineRec({ at: D.ctx.now, by: D.ctx.who, ...a })); };

function takeCopies(D, tid, n, item) {
  const all = []; for (const k of D.keys()) for (const x of D.rows.get(k) ?? D.S.rows[k]) if (x.t === tid) all.push(x);
  all.sort((a, b) => (b.id === item) - (a.id === item));
  if (all.reduce((s, x) => s + x.n, 0) < n) no('not-enough', { have: all.reduce((s, x) => s + x.n, 0) });
  for (const x of all) { const m = Math.min(n, x.n); if (m) OPS.setCount(D, { id: x.id, n: x.n - m }); n -= m; }
}

export const OPS = {
  addBook(D, a) {
    const n = count(a.n ?? 1, 1), s = String(a.shelf); D.shelf(s);
    const wish = a.row === undefined || a.row === null ? undefined : goodRow(a.row), tid = giveTitle(D, a), V = open(D, s);
    if (a.after === undefined && !a.at && !O.aside(wish)) {
      const twin = O.flat(V.rows).find(i => V.items.get(i).t === tid && !V.waiting.has(i));
      if (twin) { const w = D.where(twin); OPS.setCount(D, { id: twin, n: w.it.n + n }); forgetMissing(D, twin); return { item: twin, titleId: tid, joined: true }; }
    }
    const it = clean({ id: a.iid ?? no('bad-id'), t: tid, n, w: a.w > 0 && a.w < 30 ? +a.w : undefined });
    if (a.after === undefined) {
      const at = O.spot(V.rows, V.G, V.waiting, D.title(tid).t, wish); add(D, V, it); (V.rows[at.row] ??= []).splice(at.at, 0, it.id); close(D, s, V);
    } else {
      const v = V.rows[wish ?? no('no-row')] ??= [], k = a.after === null ? 0 : v.indexOf(a.after) + 1;
      if (a.after !== null && !k) no('gone', { what: 'after' });
      add(D, V, it); v.splice(k, 0, it.id); settled(D, s, V, [it.id]);
    }
    return { item: it.id, titleId: tid };
  },
  move(D, { ids, shelf, row, after = null }) {
    row = goodRow(row); D.shelf(shelf);
    if (!ids?.length || new Set(ids).size !== ids.length || ids.includes(after)) no('bad-id');
    const from = new Set(), its = ids.map(i => { const w = lift(D, i) ?? no('gone'); from.add(splitKey(w.k)[0]); return w.it; });
    const V = open(D, shelf), v = V.rows[row] ??= [], k = after === null ? 0 : v.indexOf(after) + 1;
    if (after !== null && !k) no('gone', { what: 'after' });
    its.forEach(x => add(D, V, x)); v.splice(k, 0, ...ids); settled(D, shelf, V, ids);
    for (const s of from) if (s !== String(shelf)) settled(D, s, open(D, s), []);
    ids.forEach(i => forgetMissing(D, i));
  },
  doStep(D, { id }) {
    const w = D.where(id) ?? no('gone'), s = splitKey(w.k)[0], V = open(D, s);
    if (!V.waiting.has(id)) no('no-step');
    const room = O.tick(V.rows, V.G, V.waiting, id); close(D, s, V);
    return { room };
  },
  setCount(D, { id, n }) {
    n = count(n); const w = D.where(id) ?? no('gone');
    if (!n) { D.setRow(w.k, w.row.filter(x => x.id !== id)); forgetMissing(D, id); }
    else D.setRow(w.k, w.row.map(x => x.id === id ? { ...x, n } : x));
  },
  editTitle(D, a) {
    const old = D.title(a.id) ?? no('gone'), next = { ...old };
    if (a.title !== undefined) { next.t = words(a.title, LIMIT.title) || no('no-title'); if (next.t !== old.t) delete next.unclear; }
    if (a.author !== undefined) next.a = words(a.author, LIMIT.author);
    if (a.pub !== undefined) next.pub = words(a.pub, LIMIT.pub);
    if (a.note !== undefined) next.note = words(a.note, LIMIT.note);
    if (a.isbn !== undefined) next.isbn = isbn(a.isbn);
    if (a.price !== undefined) next.price = price(a.price);
    if (a.pic !== undefined) next.pic = a.pic;
    if (a.unclear !== undefined) next.unclear = !!a.unclear;
    if (a.tp !== undefined) { if (!/^[a-z0-9,]{0,80}$/.test(a.tp)) no('bad-text'); next.tp = a.tp; }
    if (!a.anyway && (next.t !== old.t || next.pub !== old.pub) && ownHouse({ title: next.t, pub: next.pub })) no('own-house');
    const { t, a: au, code, ...rest } = next;
    D.setTitle(a.id, { t, a: au, code, ...clean(rest) });
    if (next.t !== old.t || !!next.unclear !== !!old.unclear) for (const s of D.shopDoc().shelves) {
      if (![...D.keys()].some(k => splitKey(k)[0] === s.id && (D.rows.get(k) ?? D.S.rows[k]).some(x => x.t === a.id))) continue;
      const V = open(D, s.id), mine = O.flat(V.rows).filter(i => V.items.get(i).t === a.id);
      if (mine.length) settled(D, s.id, V, mine);
    }
  },
  sell(D, { titleId, n = 1, item }) {
    n = count(n, 1); const t = D.title(titleId) ?? no('gone');
    takeCopies(D, titleId, n, item);
    line(D, titleId, n, t.price ?? '');
  },
  archive(D, { ids, why }) {
    if (!ids?.length) no('bad-id');
    for (const id of ids) {
      const w = lift(D, id) ?? no('gone'), [s, r] = splitKey(w.k);
      D.setDoc('archive', id, clean({ t: w.it.t, n: w.it.n, w: w.it.w, shelf: s, row: r, after: w.after, why: words(why, LIMIT.note), at: D.ctx.now, by: D.ctx.who })); forgetMissing(D, id);
    }
  },
  /** For a book that never came to the shelf: written straight into the archive. */
  archiveNew(D, a) {
    const tid = giveTitle(D, { ...a, anyway: true });
    D.setDoc('archive', a.iid ?? no('bad-id'), clean({ t: tid, n: count(a.n ?? 1, 1), why: words(a.why, LIMIT.note), at: D.ctx.now, by: D.ctx.who }));
    return { titleId: tid };
  },
  restore(D, { id, shelf, row }) {
    const d = D.doc('archive', id) ?? no('gone'), s = String(shelf ?? d.shelf ?? no('no-shelf')); D.setDoc('archive', id, null);
    return putBack(D, s, row ?? (shelf === undefined || s === d.shelf ? d.row : undefined), clean({ id, t: d.t, n: d.n, w: d.w }));
  },
  markMissing(D, { id }) {
    const w = D.where(id) ?? no('gone'), [s, r] = splitKey(w.k);
    D.setDoc('missing', id, clean({ t: w.it.t, n: w.it.n, w: w.it.w, shelf: s, row: r, after: w.row[w.i - 1]?.id, at: D.ctx.now, by: D.ctx.who }));
  },
  found(D, { id, shelf, row, after }) {
    const d = D.doc('missing', id) ?? no('gone'); D.setDoc('missing', id, null);
    if (D.where(id)) { if (shelf !== undefined && after !== undefined) OPS.move(D, { ids: [id], shelf, row, after }); return; }
    const it = clean({ id, t: d.t, n: d.n, w: d.w });
    if (after === undefined) return putBack(D, String(shelf ?? d.shelf), row ?? d.row, it);
    const V = open(D, shelf), v = V.rows[goodRow(row)] ??= [], k = after === null ? 0 : v.indexOf(after) + 1; if (after !== null && !k) no('gone');
    add(D, V, it); v.splice(k, 0, id); settled(D, shelf, V, [id]);
  },
  /** Several books at once. after: item id or null = in this order, from there on; left out = each in its alphabetical place. */
  addItems(D, { shelf, row, items, after }) {
    let a = after; const out = [];
    for (const x of items) { const r = OPS.addBook(D, { ...x, shelf, row, after: a }); out.push(r.item); if (a !== undefined) a = r.item; }
    return { items: out };
  },
  /** What really stands in a row now, right to left. Known books carry `id`; the rest are new. Not seen = missing. */
  checkRow(D, { shelf, row, items }) {
    row = goodRow(row); const s = String(shelf), k = rowKey(s, row), was = D.row(k), now = []; D.shelf(s);
    const from = new Set(), used = new Set();
    for (const x of items) {
      let it = x.id && D.where(x.id)?.it;
      if (x.id && used.has(x.id)) no('bad-id');
      if (!it && x.id && D.doc('missing', x.id)) { const d = D.doc('missing', x.id); it = clean({ id: x.id, t: d.t, n: d.n, w: d.w }); }
      if (it) { const w = D.where(it.id); if (w && w.k !== k) { lift(D, it.id); from.add(splitKey(w.k)[0]); } look(D, it, x); now.push({ ...it, ...(x.w > 0 && x.w < 30 ? { w: +x.w } : {}), n: count(x.n ?? it.n, 1) }); used.add(it.id); forgetMissing(D, it.id); }
      else now.push(clean({ id: x.iid ?? no('bad-id'), t: giveTitle(D, x), n: count(x.n ?? 1, 1), w: x.w }));
    }
    const ids = new Set(now.map(x => x.id)), gone = was.filter(x => !ids.has(x.id));
    gone.forEach(x => D.setDoc('missing', x.id, clean({ t: x.t, n: x.n, w: x.w, shelf: s, row, after: was[was.indexOf(x) - 1]?.id, off: true, at: D.ctx.now, by: D.ctx.who })));
    const pos = new Map(was.map((x, i) => [x.id, i])); let first = !D.keysOf(s).some(q => D.row(q).length);
    D.setRow(k, now); const V = open(D, s);
    if (first) O.repair(V.rows, V.G, V.waiting);
    else { // only books that are new here or changed place against their neighbours are judged again
      const seen = now.filter(x => pos.has(x.id)).map(x => x.id), stay = steady(seen, pos);
      O.judge(V.rows, V.G, V.waiting, now.map(x => x.id).filter(i => !stay.has(i) || V.waiting.has(i)));
    }
    O.settle(V.rows, V.G, V.waiting); close(D, s, V);
    for (const f of from) if (f !== s) settled(D, f, open(D, f), []);
    D.marks.set(k, { at: D.ctx.now, by: D.ctx.who });
    return { missing: gone.map(x => x.id), wrong: now.filter(x => V.waiting.has(x.id)).map(x => x.id) };
  },
  saveJob(D, { id, shelf, row, items = [], pics = [], note }) {
    if (items.length > LIMIT.jobItems || pics.length > 12) no('too-many'); D.shelf(shelf);
    D.setDoc('jobs', id ?? no('bad-id'), clean({ shelf: String(shelf), row: goodRow(row), note: words(note, LIMIT.note), pics, at: D.ctx.now, by: D.ctx.who,
      items: items.map(x => clean({ t: words(x.t ?? x.title, LIMIT.title), a: words(x.a ?? x.author, LIMIT.author), n: count(x.n ?? 1, 1), sure: Math.max(0, Math.min(1, Number(x.sure) || 0)), pic: x.pic })) }));
  },
  /** mode 'row' = this is the whole row (as checkRow); 'add' = put each one in its alphabetical place. */
  acceptJob(D, { jobId, items, mode = 'row' }) {
    const j = D.doc('jobs', jobId) ?? no('gone'); D.setDoc('jobs', jobId, null);
    if (mode === 'add') return OPS.addItems(D, { shelf: j.shelf, row: j.row, items });
    return OPS.checkRow(D, { shelf: j.shelf, row: j.row, items });
  },
  dropJob(D, { jobId }) { D.doc('jobs', jobId) ?? no('gone'); D.setDoc('jobs', jobId, null); },
  addRequest(D, a) {
    const t = words(a.title, LIMIT.title) || no('no-title');
    D.setDoc('requests', a.id ?? no('bad-id'), clean({ t, a: words(a.author, LIMIT.author), n: count(a.n ?? 1, 1), who: words(a.who, LIMIT.who), how: words(a.how, LIMIT.how), note: words(a.note, LIMIT.note), state: 'asked', at: D.ctx.now, by: D.ctx.who }));
  },
  /** Once the customer was told, who they are and how to reach them is erased. */
  setRequest(D, { id, state, title, author, who, how, note, n, gone }) {
    const d = D.doc('requests', id) ?? no('gone'); if (gone) return D.setDoc('requests', id, null);
    if (state !== undefined && !REQUEST_STATES.includes(state)) no('bad-state');
    const set = (v, max, old) => v === undefined ? old : words(v, max);
    const x = { ...d, t: title === undefined ? d.t : words(title, LIMIT.title) || no('no-title'), a: set(author, LIMIT.author, d.a), who: set(who, LIMIT.who, d.who), how: set(how, LIMIT.how, d.how), note: set(note, LIMIT.note, d.note), n: n === undefined ? d.n : count(n, 1), state: state ?? d.state };
    if (x.state === 'told') { delete x.who; delete x.how; }
    D.setDoc('requests', id, clean(x));
  },
  // ---- new books. One line for each title; every step below takes one line one step further, so undo is always one line back.
  saveList(D, { id, name, items }) {
    if (!items?.length) no('no-title'); if (items.length > 200) no('too-many');
    if (!D.doc('arrivals', id)) newLine(D, id, { l: id, state: 'list', t: words(name, 120) || '-', n: 0 });
    for (const x of items) newLine(D, x.iid, { ...x, tid: D.title(x.tid) ? x.tid : undefined, n: count(x.n ?? 1, 1), l: id, state: x.sec ? 'ok' : 'ask', at: D.ctx.now, by: D.ctx.who });
    return { list: id };
  },
  /** learn: a person said so; the author and the subject are remembered for next time. */
  setLine(D, { id, learn, ...a }) {
    const l = lineOf(D, id, 'ask', 'ok'), next = { ...l }; for (const [k, f] of Object.entries({ title: 't', author: 'a', pub: 'pub', isbn: 'isbn', price: 'price', pages: 'pages', sub: 'sub', sec: 'sec', sure: 'sure', why: 'why', n: 'n' })) if (a[k] !== undefined) next[f] = a[k];
    if (a.title !== undefined || a.author !== undefined) delete next.tid; if (a.tid !== undefined) next.tid = a.tid; if (next.sec && !D.shopDoc().shelves.some(s => s.id === String(next.sec))) no('no-shelf');
    next.state = next.sec && next.sure ? 'ok' : 'ask'; if (!next.n) no('bad-count'); D.setDoc('arrivals', id, lineRec(next));
    if (learn && next.sec) for (const [k, v] of lessons(next, String(next.sec))) D.setDoc('learn', k, { ...v, at: D.ctx.now });
  },
  /** Not coming after all. What was brought from the warehouse goes back to its count. */
  dropLine(D, { id }) { const l = lineOf(D, id, 'ask', 'ok', 'out'); D.setDoc('arrivals', id, null); if (l.src === 'w' && l.state !== 'out') setStock(D, l.tid, stockOf(D, l.tid) + l.n); },
  /** «وضعته»: the book stands in its place now. */
  placeLine(D, { id, shelf, row, after = null, join, iid, tid, w, est, anyway = true }) {
    const l = lineOf(D, id, 'ok'); let item = join, titleId, key;
    if (join) { const at = D.where(join) ?? no('gone'); titleId = at.it.t; if (l.tid && l.tid !== titleId) no('gone'); giveTitle(D, { ...titleArgs(l), titleId, anyway }); OPS.setCount(D, { id: join, n: count(at.it.n + l.n) }); forgetMissing(D, join); key = at.k; }
    else { const r = OPS.addBook(D, { ...titleArgs(l), titleId: l.tid, w, est, n: l.n, shelf, row, after, iid, tid, anyway }); item = r.item; titleId = r.titleId; key = D.where(item).k; const it = D.where(item); if (est) D.setRow(it.k, it.row.map(x => { if (x.id !== item) return x; const { w: _, ...y } = x; return y; })); }
    D.setDoc('arrivals', id, lineRec({ ...l, state: 'done', tid: titleId, item, key, at: D.ctx.now, by: D.ctx.who })); return { item, titleId };
  },
  /** n copies of a line never go to the shelf: they are carried to the warehouse. */
  sendLine(D, { id, n, nid }) {
    const l = lineOf(D, id, 'ask', 'ok'); n = count(n ?? l.n, 1); if (n > l.n) no('not-enough');
    if (n === l.n) D.setDoc('arrivals', id, lineRec({ ...l, state: 'store' })); else { D.setDoc('arrivals', id, lineRec({ ...l, n: l.n - n })); newLine(D, nid, { ...l, n, state: 'store' }); }
  },
  /** Somebody said yes: these copies are to be taken off the shelf. */
  planOut(D, { item, n, list, nid }) {
    const w = D.where(item) ?? no('gone'), t = D.title(w.it.t); n = count(n, 1); let have = w.it.n; for (const [, l] of D.list('arrivals')) if (l.state === 'out' && l.item === item) have -= l.n; if (n > have) no('not-enough');
    newLine(D, nid, { l: list && D.doc('arrivals', list) ? list : ownList(D, 'warehouse'), state: 'out', t: t.t, a: t.a, tid: w.it.t, item, key: w.k, n });
  },
  takeOut(D, { id }) { const l = lineOf(D, id, 'out'), w = D.where(l.item) ?? no('gone'); if (w.it.n < l.n) no('not-enough'); D.setDoc('arrivals', id, lineRec({ ...l, state: 'store', key: undefined })); OPS.setCount(D, { id: l.item, n: w.it.n - l.n }); },
  /** The copies are in the warehouse now. */
  storeLine(D, { id, tid }) {
    const l = lineOf(D, id, 'store'), t = giveTitle(D, { ...titleArgs(l), titleId: l.tid, tid, anyway: true });
    D.setDoc('arrivals', id, lineRec({ ...l, state: 'done', tid: t, item: undefined, key: undefined, at: D.ctx.now, by: D.ctx.who })); setStock(D, t, stockOf(D, t) + l.n); return { titleId: t };
  },
  /** The list is finished: its done lines go. With drop also what nobody carried. */
  closeList(D, { id, drop }) {
    for (const [k, l] of [...D.list('arrivals')]) if (l.l === id && k !== id) { if (l.state === 'done') D.setDoc('arrivals', k, null); else if (drop && l.state !== 'store') OPS.dropLine(D, { id: k }); }
    if (![...D.list('arrivals')].some(([k, l]) => l.l === id && k !== id)) D.setDoc('arrivals', id, null);
  },
  // ---- the warehouse: its own counts, never part of the shelves
  setStock(D, { id, n, cartons }) { setStock(D, id, n, cartons === undefined ? {} : { cartons: cartons > 0 && cartons <= LIMIT.stock ? Math.round(cartons) : undefined }); },
  /** From a sheet: the counts in the sheet are the truth. */
  addStock(D, a) { const id = giveTitle(D, { ...a, anyway: true }); setStock(D, id, a.n, a.cartons ? { cartons: a.cartons } : {}); return { titleId: id }; },
  toStore(D, { item, n }) { const w = D.where(item) ?? no('gone'); n = count(n, 1); if (n > w.it.n) no('not-enough'); setStock(D, w.it.t, stockOf(D, w.it.t) + n); OPS.setCount(D, { id: item, n: w.it.n - n }); },
  /** Bring copies back: they get a place and a line in the to-do list like any new book. */
  fromStore(D, { id, n, sec, sure, nid }) {
    const t = D.title(id) ?? no('gone'); n = count(n, 1); if (n > stockOf(D, id)) no('not-enough');
    newLine(D, nid, { ...t, w: undefined, l: ownList(D, 'warehouse'), state: sec && sure ? 'ok' : 'ask', n, tid: id, sec, sure, src: 'w' }); setStock(D, id, stockOf(D, id) - n);
  },
  addShelf(D, a) {
    const S = D.shopDoc(), id = String(a.id ?? Math.max(0, ...S.shelves.map(s => +s.id || 0)) + 1); if (!/^[a-z0-9]{1,8}$/.test(id) || S.shelves.some(s => s.id === id) || S.shelves.length >= 60) no('bad-id');
    D.shop = { ...S, shelves: [...S.shelves, shelfRec({ id, rows: 5, label: 'الرف ' + id, ...a, })] }; return { id };
  },
  setShelf(D, a) { const S = D.shopDoc(); D.shelf(a.id); D.shop = { ...S, shelves: S.shelves.map(s => s.id === String(a.id) ? shelfRec({ ...s, ...a }) : s) }; },
  setShop(D, { name }) { D.shop = { ...D.shopDoc(), name: words(name, 80) }; },
  batch(D, { list }) { return list.map(([op, a]) => { if (op === 'batch' || !Object.hasOwn(OPS, op)) no('bad-op'); return OPS[op](D, a); }); },
  /** Take one change back. What others did since then stays. */
  undo(D, { patch: p }) {
    for (const k in p.titles) { const [was, now] = p.titles[k], cur = D.title(k); if (!cur || !now) { if (was && !cur) D.setTitle(k, was); continue; }
      if (was) { const x = { ...cur }; for (const f of new Set([...Object.keys(was), ...Object.keys(now)])) if (!same(was[f], now[f]) && same(cur[f], now[f])) { if (was[f] === undefined) delete x[f]; else x[f] = was[f]; } D.setTitle(k, x); } }
    const back = new Map(), nowAt = new Map(); // item -> where it was before / after the change
    for (const k in p.rows) { p.rows[k][0].forEach((x, i, v) => back.set(x.id, { k, x, right: v.slice(0, i).map(y => y.id) })); p.rows[k][1].forEach(x => nowAt.set(x.id, { k, x })); }
    const exact = Object.keys(p.rows).every(k => same(D.row(k), p.rows[k][1]));
    if (exact) for (const k in p.rows) D.setRow(k, p.rows[k][0]);
    else {
      const touched = new Set(), shift = new Map();
      for (const k in p.rows) { const A = p.rows[k][0].map(x => x.id), B = p.rows[k][1].map(x => x.id), pos = new Map(A.map((i, q) => [i, q])); shift.set(k, steady(B.filter(i => pos.has(i)), pos)); }
      for (const [id, n] of nowAt) if (!back.has(id)) { const w = D.where(id); if (!w) continue; const left = w.it.n - n.x.n; D.setRow(w.k, left > 0 ? w.row.map(x => x.id === id ? { ...x, n: left } : x) : w.row.filter(x => x.id !== id)); touched.add(splitKey(w.k)[0]); }
      for (const [id, b] of back) {
        const n = nowAt.get(id), w = D.where(id), s = splitKey(b.k)[0]; touched.add(s);
        if (n && !w) continue; // someone took it off since
        if (n && n.k === b.k && shift.get(b.k).has(id)) { if (n.x.n !== b.x.n) { const m = w.it.n + b.x.n - n.x.n; D.setRow(w.k, m > 0 ? w.row.map(x => x.id === id ? { ...x, n: Math.min(m, LIMIT.copies) } : x) : w.row.filter(x => x.id !== id)); } continue; }
        if (n && w.k !== n.k) continue; // someone moved it on since
        if (!n && w) continue;
        if (w) lift(D, id);
        const v = D.row(b.k), near = b.right.findLast(i => v.some(x => x.id === i)), at = near ? v.findIndex(x => x.id === near) + 1 : 0, m = n ? w.it.n + b.x.n - n.x.n : b.x.n;
        if (m > 0) D.setRow(b.k, v.toSpliced(at, 0, { ...b.x, n: Math.min(m, LIMIT.copies) }));
      }
      for (const s of touched) { const V = open(D, s); settled(D, s, V, O.flat(V.rows).filter(i => back.has(i) || nowAt.has(i))); }
    }
    for (const k in p.docs) { const [c, id] = k.split('/'), [was, now] = p.docs[k], cur = D.doc(c, id);
      if (c === 'sales') { const mine = (now?.l ?? []).filter(x => !(was?.l ?? []).includes(x)); if (cur) D.setDoc(c, id, { l: cur.l.filter(x => !mine.includes(x)) }); }
      else if (c === 'requests' && cur && now) { const { who, how, ...x } = cur, { who: _, how: __, ...y } = now; if (same(clean(x), clean(y))) D.setDoc(c, id, was && clean({ ...was, who: was.who ?? who, how: was.how ?? how })); }
      else if (c === 'warehouse' && cur && !same(cur, now)) { const n = cur.n + (was?.n ?? 0) - (now?.n ?? 0); D.setDoc(c, id, n > 0 ? { ...cur, n } : null); } // others counted since: only our own copies go back
      else if (same(cur, now)) D.setDoc(c, id, was); }
    if (p.shop && same(D.shopDoc(), p.shop[1])) D.shop = p.shop[0];
    for (const [id, x] of [...D.titles]) if (x && p.titles[id] && !p.titles[id][0]) dropIfUnused(D, id);
    for (const id in p.titles) if (!p.titles[id][0]) dropIfUnused(D, id);
  },
};
const titleArgs = l => ({ title: l.t, author: l.a, pub: l.pub, isbn: l.isbn, price: l.price, pages: l.pages });
function dropIfUnused(D, id) {
  if (!D.title(id)) return;
  for (const k of D.keys()) if ((D.rows.get(k) ?? D.S.rows[k]).some(x => x.t === id)) return;
  for (const c of ['archive', 'missing']) for (const [, v] of D.list(c)) if (v.t === id) return;
  if (D.doc('warehouse', id)) return; for (const [, v] of D.list('arrivals')) if (v.tid === id && v.state !== 'done') return;
  D.setTitle(id, null);
}
/** Of books seen in this order, those that kept their order among themselves (longest run). */
function steady(ids, pos) {
  const n = ids.length, len = Array(n).fill(1), prev = Array(n).fill(-1); let best = -1;
  for (let i = 0; i < n; i++) { for (let j = 0; j < i; j++) if (pos.get(ids[j]) < pos.get(ids[i]) && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; } if (best < 0 || len[i] > len[best]) best = i; }
  const out = new Set(); for (let i = best; i >= 0; i = prev[i]) out.add(ids[i]); return out;
}
function putBack(D, s, row, it) {
  const V = open(D, s), at = O.spot(V.rows, V.G, V.waiting, D.title(it.t)?.t ?? no('gone'), row ? goodRow(row) : undefined);
  if (D.where(it.id)) no('bad-id');
  add(D, V, it); (V.rows[at.row] ??= []).splice(at.at, 0, it.id); close(D, s, V); return { item: it.id };
}
function shelfRec(a) {
  const num = v => v === undefined || v === null || v === '' ? undefined : Number.isFinite(+v) ? Math.round(+v * 1000) / 1000 : undefined, rows = Number(a.rows);
  if (!(Number.isInteger(rows) && rows >= 1 && rows <= LIMIT.rows)) no('no-row');
  return clean({ id: String(a.id), label: words(a.label, 60), section: words(a.section, 60), rows, wall: words(a.wall, 20), x0: num(a.x0) , x1: num(a.x1) });
}

/** Run one op on a state. -> {patch, out, seen} */
export function run(S, op, args, ctx) {
  const D = new Draft(S, ctx);
  if (!Object.hasOwn(OPS, op)) no('bad-op');
  const out = OPS[op](D, args) ?? {};
  return { patch: D.patch(), out, seen: D.seen };
}
/** What goes into the log: never who a customer is or how to reach them. */
export function forLog(p) {
  const q = structuredClone(p);
  for (const k in q.docs) if (k.startsWith('requests/')) q.docs[k] = q.docs[k].map(d => { if (d) { delete d.who; delete d.how; } return d; });
  delete q.checked; return q;
}
export { text };
