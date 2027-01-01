// The part of the store that is the same everywhere: the last known list, changes shown at once, a queue that
// survives being offline, undo, places, search. A transport does the talking (store.js: Firestore, store.demo.js: memory).
import { run, applyPatch, newId, rowKey, splitKey, shelfView, plainOf, Refused, LIMIT } from './model.js';
import { plan, fullCm, rowsOf, flat, spot } from './order.js';
import { Book } from './wire.js';
import { patchOfLog } from './commit.js';
import { plain, ownHouse } from './norm.js';
import { Search } from './search.js';
import { readCode } from './codes.js';
import { compareRow } from './compare.js';
import { getters, newBooks } from './newbooks.js';

export { Refused };
const IDS = { addBook: ['iid', 'tid'], archiveNew: ['iid', 'tid'], saveJob: ['id'], addRequest: ['id'], placeLine: ['iid', 'tid'], storeLine: ['tid'], addStock: ['tid'], sendLine: ['nid'], planOut: ['nid'], fromStore: ['nid'] };
const day = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const isBlob = x => typeof Blob !== 'undefined' && x instanceof Blob;

export class Engine {
  /** transport: {commit(entry, book) -> {written}, pic(id) -> {d}, online()} ; local: {load, saveDocs, saveQueue, clear} or null */
  constructor(transport, local = null) {
    this.t = transport; this.local = local; this.reset(); this.subs = new Set(); this.searcher = new Search(); this.pics = new Map();
  }
  reset() { this.book = new Book(); this.queue = []; this.view = this.book.state; this.done = new Map(); this.problems = []; this.sync = 'saved'; this.me = null; this.busy = false; this.redo = false; this.ready = false; clearTimeout(this.again); this.snap = null; this.gen = (this.gen ?? 0) + 1; }

  // -------- what the screens see
  live(cb) { this.subs.add(cb); if (this.ready) cb(this.snapshot()); return () => this.subs.delete(cb); }
  snapshot() { return this.snap ??= new Snapshot(this.view, this.sync, this.problems, this.queue.length, this); }
  emit() { if (this.waiting) return; this.waiting = true; queueMicrotask(() => { this.waiting = false; if (this.ready) for (const cb of [...this.subs]) try { cb(this.snapshot()); } catch (e) { console.error(e); } }); }
  setSync(s) { if (s !== this.sync) { this.sync = s; this.snap = null; this.emit(); } }
  refresh() { let S = this.book.state; for (const e of this.queue) try { S = applyPatch(S, run(S, e.op, e.args, this.ctx(e)).patch); } catch { /* reported when it is sent */ } this.view = S; this.snap = null; this.emit(); }
  absorb(list) { let any = false; for (const [p, d] of list) any = this.book.absorb(p, d) || any; if (any) this.refresh(); return any; }
  ctx(e) { return { now: e.now, day: e.day, who: this.me?.name ?? '' }; }

  // -------- changing
  async act(op, args, files = []) {
    if (!this.me || !['staff', 'owner'].includes(this.me.role)) throw new Refused('not-allowed');
    args = this.withIds(op, structuredClone(args));
    const now = Date.now(), e = { id: newId(16), op, args, now, day: day(now), files }, r = run(this.view, op, args, this.ctx(e));
    e.patch = r.patch; this.queue.push(e); this.view = applyPatch(this.view, r.patch); this.snap = null; this.sync = this.sync === 'offline' ? 'offline' : 'saving';
    const saved = new Promise((ok, bad) => { e.ok = ok; e.bad = bad; }); saved.catch(() => {});
    await this.keepQueue(); this.emit(); this.drain();
    return { ...r.out, id: e.id, saved, undo: () => this.act('undo', { ref: e.id, patch: this.done.get(e.id) ?? e.patch }) };
  }
  withIds(op, a) {
    for (const k of IDS[op] ?? []) a[k] ??= newId();
    if (op === 'batch') a.list = a.list.map(([o, x]) => [o, this.withIds(o, x)]);
    else if (Array.isArray(a.items) && op !== 'saveJob') a.items = a.items.map(x => ({ iid: newId(), tid: newId(), ...x }));
    return a;
  }
  keepQueue() { return this.local?.saveQueue(this.queue.map(({ ok, bad, ...e }) => e)); }
  async drain() {
    if (this.busy) { this.redo = true; return; } this.busy = true; this.redo = false; const gen = this.gen;
    while (this.queue.length && gen === this.gen && this.me) {
      const e = this.queue[0];
      if (e.op === 'undo' && this.done.has(e.args.ref)) e.args.patch = this.done.get(e.args.ref);
      try {
        const r = await this.t.commit(e, this.book); if (gen !== this.gen) return;
        this.queue.shift(); if (r.patch) { this.done.set(e.id, r.patch); if (this.done.size > 60) this.done.delete(this.done.keys().next().value); }
        for (const [p, d] of r.written) this.book.absorb(p, d);
        this.local?.saveDocs(r.written); this.keepQueue(); e.ok?.(r.out);
        this.sync = this.queue.length ? 'saving' : 'saved'; this.refresh();
      } catch (err) {
        if (gen !== this.gen) return;
        if (err?.offline) { if (this.redo) { this.redo = false; continue; } this.busy = false; this.setSync('offline'); clearTimeout(this.again); this.again = setTimeout(() => this.drain(), 8000); this.again.unref?.(); return; }
        this.queue.shift(); this.keepQueue(); this.problems = [...this.problems, { id: e.id, op: e.op, args: e.args, code: err?.code ?? 'unknown', why: err?.why ?? String(err?.message ?? '') }].slice(-20);
        this.sync = this.queue.length ? 'saving' : 'saved'; this.refresh(); e.bad?.(err);
        if (err?.denied) this.t.denied?.();
      }
    }
    if (gen === this.gen) this.busy = false;
  }
  clearProblems() { this.problems = []; this.snap = null; this.emit(); }

  // -------- places
  placeText() { return this.snapshot(); }
  where(titleId) { return this.snapshot().where(titleId); }
  /** Titles for some words, or for a scanned number. why: 'title' | 'author' | 'code' | 'near' */
  search(q, opt) {
    const c = this.byCode(q); if (c?.id) { const s = this.snapshot(), t = s.titles.get(c.id); return [{ id: c.id, title: t, author: t.a, score: 1, why: 'code', places: s.where(c.id), stock: s.stock(c.id) }]; }
    return this.words(q, opt); }
  words(q, opt) { const s = this.snapshot(); this.searcher.update(s.titles); return this.searcher.find(q, opt).map(r => { const t = s.titles.get(r.id); return { ...r, title: t, author: t.a, places: s.where(r.id), stock: s.stock(r.id) }; }); }
  byCode(raw) { const c = readCode(raw); if (!c) return null; const s = this.snapshot(); for (const [id, t] of s.titles) if (t.code === c.code || t.isbn === c.code) return { ...c, id }; return { ...c, id: null }; }

  // -------- pictures
  async file(pic) {
    if (isBlob(pic)) { const { shrink } = await import('./pic.js'); pic = await shrink(pic); }
    const d = pic.d ?? pic; if (!(d instanceof Uint8Array) || !d.length || d.length > LIMIT.pic) throw new Refused('bad-picture');
    return { id: newId(), d, w: Math.round(pic.w ?? 1), h: Math.round(pic.h ?? 1) };
  }
  /** Swap every picture in the arguments for an id; the bytes travel beside the change. */
  async withPics(args) {
    const files = [], swap = async o => { if (o?.pic && typeof o.pic !== 'string') { const f = await this.file(o.pic); files.push(f); this.pics.set(f.id, f.d); return { ...o, pic: f.id }; } return o; };
    const a = { ...await swap(args) }; if (Array.isArray(a.items)) { a.items = []; for (const x of args.items) a.items.push(await swap(x)); }
    if (Array.isArray(a.pics)) { a.pics = []; for (const p of args.pics) a.pics.push(typeof p === 'string' ? p : (await swap({ pic: p })).pic); }
    return [a, files];
  }
  /** -> an object URL for an <img>, or null. Kept on the device after the first read. */
  async pic(id) {
    if (!id) return null; this.urls ??= new Map(); if (this.urls.has(id)) return this.urls.get(id);
    const p = (async () => { let d = this.pics.get(id) ?? await this.local?.pic(id); if (!d) { d = (await this.t.pic(id)); if (d) this.local?.savePic(id, d); } return d ? URL.createObjectURL(new Blob([d], { type: 'image/webp' })) : null; })();
    this.urls.set(id, p); p.then(u => u || this.urls.delete(id), () => this.urls.delete(id));
    if (this.urls.size > 600) { const [k, v] = this.urls.entries().next().value; this.urls.delete(k); v.then(u => u && setTimeout(() => URL.revokeObjectURL(u), 60000)).catch(() => {}); }
    return p;
  }
  dropPics() { for (const p of this.urls?.values() ?? []) p.then(u => u && URL.revokeObjectURL(u)).catch(() => {}); this.urls = new Map(); this.pics = new Map(); }
}

const named = new WeakMap();
class Snapshot {
  constructor(S, sync, problems, pending, engine) {
    this.S = S; this.shop = S.shop.name; this.rows = S.rows; this.me = engine.me; this.checked = S.checked; this.sync = sync; this.problems = problems; this.pending = pending; this.engine = engine;
    this.memo = engine.memo ??= {}; Object.defineProperty(this, 'engine', { enumerable: false }); // (methods for new books and the warehouse: newbooks.js)
  }
  /** Work a thing out once for the same inputs. */
  once(name, deps, f) { const m = this.memo[name]; if (m && m.deps.length === deps.length && m.deps.every((d, i) => d === deps[i])) return m.v; const v = f(); this.memo[name] = { deps, v }; return v; }
  /** Map id -> {id, t, a, ...}; a title that did not change keeps the same object. */
  get titles() { return this.once('titles', [this.S.titles], () => { const M = new Map(); for (const [id, r] of this.S.titles) { let x = named.get(r); if (!x) named.set(r, x = Object.freeze({ id, ...r })); M.set(id, x); } return M; }); }
  named(id) { const t = this.titles.get(id); return { titleId: id, title: t?.t ?? '', author: t?.a ?? '', pic: t?.pic }; }
  get shelves() { return this.once('shelves', [this.S.shop, this.rows], () => { const n = {}; for (const k in this.rows) for (const x of this.rows[k]) n[splitKey(k)[0]] = (n[splitKey(k)[0]] ?? 0) + x.n; return this.S.shop.shelves.map(s => ({ ...s, books: n[s.id] ?? 0, state: n[s.id] ? 'counted' : 'empty' })); }); }
  get archive() { return this.list('archive'); }
  get missing() { return this.list('missing'); }
  list(c) { return this.once(c, [this.S[c], this.titles], () => [...this.S[c]].map(([id, d]) => ({ id, ...d, ...this.named(d.t) })).sort((a, b) => b.at - a.at)); }
  get jobs() { return this.once('jobs', [this.S.jobs], () => [...this.S.jobs].map(([id, d]) => ({ id, ...d, items: d.items.map(x => ({ ...x, a: x.a ?? '', sure: x.sure >= .7 })) })).sort((a, b) => b.at - a.at)); }
  /** match = a title now on the shelves that answers the request */
  get requests() { return this.once('requests', [this.S.requests, this.titles, this.rows], () => {
    const by = new Map(); for (const [id, t] of this.titles) { const k = plainOf(t).t; by.has(k) ? by.get(k).push(id) : by.set(k, [id]); }
    return [...this.S.requests].map(([id, d]) => { const a = plain(d.a), match = (by.get(plain(d.t)) ?? []).find(i => { const b = plainOf(this.titles.get(i)).a; return (!a || !b || b.includes(a) || a.includes(b)) && this.where(i).length; }) ?? null; return { ...d, id, title: d.t, author: d.a ?? '', match }; }).sort((x, y) => y.at - x.at);
  }); }
  get placesOf() { return this.once('places', [this.rows], () => { const M = new Map(); for (const k in this.rows) { const [shelf, row] = splitKey(k); let p = 1; this.rows[k].forEach((x, i, v) => { const o = { item: x.id, shelf, row, index: i, from: p, to: p + x.n - 1, n: x.n, right: v[i - 1]?.t ?? null, left: v[i + 1]?.t ?? null, wrong: !!x.p }; M.has(x.t) ? M.get(x.t).push(o) : M.set(x.t, [o]); p += x.n; }); } return M; }); }
  where(id) { return (this.placesOf.get(id) ?? []).map(p => ({ ...p, label: this.S.shop.shelves.find(s => s.id === p.shelf)?.label ?? p.shelf, rightTitle: this.titles.get(p.right)?.t ?? null, leftTitle: this.titles.get(p.left)?.t ?? null, missing: this.S.missing.has(p.item) })); }
  view(s) { return shelfView(this.rows, s, t => this.titles.get(t)); }
  /** Books to move: {id, titleId, title, n, from:{shelf,row,from}, to:{shelf,row}, after, before, room:[{from,to,n,first,last}]} */
  get steps() { return this.once('steps', [this.rows, this.titles], () => this.S.shop.shelves.flatMap(({ id: s }) => {
    const V = this.view(s); if (!V.waiting.size) return []; const nm = i => i === null ? null : this.titles.get(V.items.get(i).t)?.t ?? '';
    const rooms = l => l.map(m => ({ from: m.from, to: m.to, n: m.ids.reduce((q, i) => q + V.items.get(i).n, 0), ids: m.ids, first: nm(m.ids[0]), last: nm(m.ids.at(-1)) }));
    return plan(V.rows, V.G, V.waiting).steps.map(x => { const it = V.items.get(x.id), p = this.placesOf.get(it.t).find(q => q.item === x.id);
      return { id: x.id, ...this.named(it.t), n: it.n, from: { shelf: s, row: p.row, from: p.from, to: p.to }, to: { shelf: s, row: x.now.row }, right: x.now.right, after: nm(x.now.after), before: nm(x.now.before), afterItem: x.now.after, room: rooms(x.now.room),
        list: { row: x.row, endRow: x.endRow, after: nm(x.after), before: nm(x.before), room: rooms(x.room) } }; /* list: one after the other, as the Excel sheet tells it */ });
  })); }
  /** The same, in the short shape the work list uses. */
  get moves() { return this.once('moves', [this.steps], () => this.steps.map(x => ({ ...x, t: x.titleId, to: { ...x.to, after: x.afterItem === null ? null : this.itemTitle(x.afterItem), afterItem: x.afterItem } }))); }
  itemTitle(item) { for (const k in this.rows) for (const x of this.rows[k]) if (x.id === item) return x.t; return null; }
  get unclear() { return this.once('unclear', [this.titles, this.rows], () => [...this.titles].filter(([, t]) => t.unclear).flatMap(([id]) => this.where(id).map(p => ({ ...this.named(id), ...p })))); }
  /** Rows with books, the one checked longest ago first. */
  get toCheck() { return this.once('toCheck', [this.rows, this.checked], () => Object.keys(this.rows).filter(k => this.rows[k].length).map(k => { const [shelf, row] = splitKey(k); return { shelf, row, n: this.rows[k].reduce((a, x) => a + x.n, 0), at: this.checked[k]?.at ?? 0, by: this.checked[k]?.by ?? '' }; }).sort((a, b) => a.at - b.at || a.shelf.localeCompare(b.shelf, 'en', { numeric: true }) || a.row - b.row)); }
  /** Is a row as full as it can be? {cm, full} */
  width(shelf, row) { const V = this.view(shelf), cm = (V.rows[row] ?? []).reduce((w, i) => w + V.G.get(i).w, 0); return { cm: Math.round(cm * 10) / 10, full: cm > fullCm(V.G, row) }; }
  /** Where a new title would go: {row, after: item id or null, right, left} */
  placeFor(title, shelf, row) { const V = this.view(shelf), p = spot(V.rows, V.G, V.waiting, title, row), v = V.rows[p.row] ?? [], nm = i => i ? this.titles.get(V.items.get(i).t)?.t : null; return { shelf: String(shelf), row: p.row, after: v[p.at - 1] ?? null, right: nm(v[p.at - 1]), left: nm(v[p.at]) }; }
  get totals() { return this.once('totals', [this.rows], () => { let books = 0; const t = new Set(); for (const k in this.rows) for (const x of this.rows[k]) { books += x.n; t.add(x.t); } return { books, titles: t.size }; }); }
}

for (const [k, f] of Object.entries(getters)) Object.defineProperty(Snapshot.prototype, k, ['sectionOf', 'stock', 'onShelf', 'carry'].includes(k) ? { value: f } : { get: f });

/** What the screens call an entry -> what the model calls it. */
const entry = a => { const { t, a: au, titleId, sure, was, kind, read, score, from, moved, at, ...x } = a; return { ...x, title: a.title ?? t, author: a.author ?? au ?? '', ...(titleId ? { titleId } : {}) }; };
/** Every action the screens can call, on top of an engine. */
export function actions(E) {
  const A = {}, obj = v => typeof v === 'object' && v !== null && !Array.isArray(v), two = (a, f) => obj(a) ? a : f, all = v => [].concat(v), withPic = (op, f = x => x) => async (...v) => { const [b, files] = await E.withPics(f(...v)); return E.act(op, b, files); };
  A.addBook = withPic('addBook', entry); A.archiveNew = withPic('archiveNew', entry);
  A.editTitle = withPic('editTitle', (id, d) => { const { t, a, ...x } = obj(id) ? id : { ...d, id }; return { ...x, ...(t === undefined ? {} : { title: t }), ...(a === undefined ? {} : { author: a }) }; });
  A.saveJob = withPic('saveJob');
  A.addItems = withPic('addItems', (shelf, row, items, o = {}) => ({ shelf: String(shelf), row: +row, items: items.map(entry), ...o }));
  A.move = (id, to) => E.act('move', obj(id) ? { ...id, ids: all(id.ids ?? id.id) } : { ...to, after: to.after ?? null, ids: all(id) });
  A.doStep = A.moved = id => E.act('doStep', { id: id?.id ?? id });
  A.setCount = (id, n) => E.act('setCount', two(id, { id, n }));
  A.sell = (titleId, n = 1, o) => E.act('sell', two(titleId, { titleId, n, item: o?.itemId ?? o }));
  A.archive = (ids, why) => E.act('archive', two(ids, { ids: all(ids), why }));
  A.restore = (id, at = {}) => E.act('restore', two(id, { id, ...at }));
  A.markMissing = id => E.act('markMissing', two(id, { id }));
  A.found = (id, at = {}) => E.act('found', two(id, { id, ...at }));
  /** A spine picture is only sent when it is wanted: a known book that has one keeps it. */
  const lean = x => { const e = entry(x); if (e.id && e.pic && typeof e.pic !== 'string') { const t = E.snapshot().titles.get(E.snapshot().itemTitle(e.id)); if (t?.pic) delete e.pic; } return e; };
  A.checkRow = withPic('checkRow', (shelf, row, items) => ({ shelf: String(shelf), row: +row, items: items.map(lean) }));
  A.compareRow = (shelf, row, read) => compareRow(E.snapshot(), String(shelf), +row, read);
  A.acceptJob = withPic('acceptJob', (jobId, items, o = {}) => ({ jobId, items: items.map(lean), ...o }));
  A.dropJob = jobId => E.act('dropJob', { jobId });
  A.jobPics = async id => (await Promise.all((E.view.jobs.get(id)?.pics ?? []).map(p => E.pic(p)))).filter(Boolean);
  A.addRequest = a => E.act('addRequest', a);
  A.setRequest = (id, a) => E.act('setRequest', two(id, { id, ...a }));
  A.addShelf = (a = {}) => E.act('addShelf', a);
  A.setShelf = (id, a) => E.act('setShelf', two(id, { id, ...a }));
  A.setShop = a => E.act('setShop', a);
  A.batch = list => E.act('batch', { list });
  /** A long list in pieces the database takes; one undo for all of it. */
  A.many = async list => { const done = []; for (let i = 0; i < list.length; i += 120) done.push(await A.batch(list.slice(i, i + 120))); return { count: list.length, saved: Promise.all(done.map(r => r.saved)), undo: async () => { for (const r of done.toReversed()) await r.undo(); } }; };
  A.undoLog = l => E.act('undo', { ref: l.id, patch: patchOfLog(l) });
  A.where = id => E.where(id); A.search = (q, o) => E.search(q, o); A.byCode = c => E.byCode(c)?.id ?? null; A.scan = c => E.byCode(c); A.pic = id => E.pic(id); A.live = cb => E.live(cb); A.isOwnHouse = ownHouse;
  newBooks(E, A);
  A.clearProblems = () => E.clearProblems(); A.retry = () => E.drain();
  // loaded only when used
  A.exportExcel = async () => (await import('./excel.js')).exportShop(E.snapshot());
  A.importExcel = async (file, o) => { const p = await (await import('./excel.js')).importShop(file, E.snapshot(), o); return { ...p, apply: () => A.many(p.list) }; };
  A.labels = async (ids, o) => (await import('./labels.js')).labelPage(ids.map(i => ({ id: i, ...E.snapshot().titles.get(i) })), o);
  A.cashier = {
    formats: [{ id: 'csv', name: 'CSV' }, { id: 'xlsx', name: 'Excel' }],
    export: async (format = 'csv', o) => (await import('./cashier.js')).exportBooks(E.snapshot(), format, o),
    importSales: async (file, o) => { const { applied, ...p } = await (await import('./cashier.js')).importSales(file, E, o); return { ...p, apply: async () => { const r = await A.many(p.list); applied(); return r; } }; },
  };
  return A;
}
export { flat, rowsOf, rowKey };
