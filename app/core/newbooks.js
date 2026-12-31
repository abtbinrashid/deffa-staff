// What the screens can ask about new books and the warehouse, on top of the engine. The rules of the work are in arrivals.js.
import { readBook, readItems, joinSame, titleIndex, known, sectionsOf, sectionOf, guess, writersOf, plan, thickness, learnThickness, rowsToPhoto } from './arrivals.js';
import { Refused, newId } from './model.js';

/** Lookups for one snapshot, worked out once. */
export function facts(s) {
  return s.once('facts', [s.titles, s.rows, s.S.shop, s.S.learn], () => {
    const places = new Map(); for (const [id, v] of s.placesOf) places.set(id, v.map(p => p.shelf));
    const sections = sectionsOf(s.S.shop.shelves), ix = titleIndex(s.titles); return { sections, ix, places, learn: s.S.learn, writers: writersOf(s.titles, places, sections) };
  });
}
export const getters = {
  /** The sections of the shop: [{id, name, shelves, house}] ; id = the number of its first bookcase. */
  sections() { return facts(this).sections; },
  sectionOf(shelf) { return sectionOf(facts(this).sections, shelf); },
  /** [{id, title, author, n, cartons?, at, by, shelf: copies on the shelves}] */
  warehouse() { return this.once('warehouse', [this.S.warehouse, this.titles, this.rows], () => [...this.S.warehouse].map(([id, d]) => ({ id, t: id, ...d, ...this.named(id), shelf: this.onShelf(id) })).sort((a, b) => a.title.localeCompare(b.title, 'ar'))); },
  stock(id) { return this.S.warehouse.get(id)?.n ?? 0; },
  onShelf(id) { return (this.placesOf.get(id) ?? []).reduce((n, p) => n + p.n, 0); },
  /** One or none on the shelf, more in the warehouse. */
  low() { return this.warehouse.filter(x => x.n > 0 && x.shelf === 1); },
  lines() { return this.once('lines', [this.S.arrivals], () => [...this.S.arrivals].filter(([, l]) => l.state !== 'list').map(([id, l]) => ({ id, ...l }))); },
  /** Deliveries, newest first: [{id, name, at, by, total, done, ask, left}] (copies, `ask` in titles) */
  lists() { return this.once('lists', [this.S.arrivals], () => [...this.S.arrivals].filter(([, l]) => l.state === 'list').map(([id, l]) => { const v = this.lines.filter(x => x.l === id), sum = f => v.filter(f).reduce((n, x) => n + x.n, 0); return { id, name: l.t, own: l.src === 'w', at: l.at, by: l.by, titles: v.length, total: sum(() => true), done: sum(x => x.state === 'done'), ask: v.filter(x => x.state === 'ask').length, left: v.filter(x => x.state !== 'done').length }; }).sort((a, b) => b.at - a.at)); },
  /** What is left to carry. later: line ids put aside for now. */
  carry({ refused = new Set(), later = new Set(), sold = new Map() } = {}) {
    return this.once('carry', [this.S.arrivals, this.rows, this.titles, this.S.shop, sold, [...refused].join(), [...later].join()], () => {
      const since = new Map(); for (const l of this.lines) if (l.state === 'done' && l.tid) since.set(l.tid, l.at);
      return plan({ shelves: this.S.shop.shelves, rows: this.rows, titles: this.titles, lines: this.lines.filter(l => !later.has(l.id)) }, { refused, sold, since });
    });
  },
  toPhoto() { return this.once('toPhoto', [this.S.arrivals, this.checked], () => rowsToPhoto(this.lines, this.checked)); },
};

export function newBooks(E, A) {
  const snap = () => E.snapshot(), files = f => import('./sheet.js').then(m => m.readTable(f));
  /** Each book with what we know of it: tid, have (on the shelves), stock, and the section when nobody has to be asked. */
  const enrich = items => { const s = snap(), D = facts(s); return items.map(x => { const tid = known(D.ix, x), g = guess({ ...x, tid }, D); return { ...x, ...(tid ? { tid, have: s.onShelf(tid), stock: s.stock(tid) } : {}), ...(g ? { sec: g.sec, sure: true, by: g.by } : {}) }; }); };
  A.enrich = enrich;
  /** Excel or CSV -> {name, items, skipped}. Nothing is saved. */
  A.readNew = async file => { const b = readBook(await files(file)); if (!b.sheets.length) throw new Refused('no-title-column'); return { name: file.name ?? '', items: enrich(b.items), skipped: b.skipped }; };
  /** Rows the AI copied from a PDF or a photo go the same way as rows from a sheet. */
  A.newFromRows = (rows, name = '') => { const b = readItems(rows); return { name, items: enrich(b?.items ?? []), skipped: b?.skipped ?? [] }; };
  A.saveNew = async (name, items) => {
    const id = newId(), done = [], L = learnThickness(snap().titles, snap().rows, facts(snap()).sections); items = joinSame(items); if (!items.length) throw new Refused('no-title');
    try { for (let i = 0; i < items.length; i += 150) done.push(await E.act('saveList', { id, name, items: items.slice(i, i + 150).map(({ line, odd, have, stock, by, cartons, on, key, state, ...x }) => ({ ...x, w: thickness({ pages: x.pages }, L, x.sec).w, sec: x.sure ? x.sec : undefined, n: Math.min(999, x.n), tid: x.tid ?? null })) })); }
    catch (e) { for (const r of done.reverse()) await r.undo(); throw e; }
    return { list: id, saved: Promise.all(done.map(r => r.saved)), undo: async () => { const u = []; for (const r of [...done].reverse()) u.push(await r.undo()); return { saved: Promise.all(u.map(x => x.saved)) }; } };
  };
  A.setLine = (id, d) => E.act('setLine', { id, ...d }); A.dropLine = id => E.act('dropLine', { id });
  /** Do one step of carry(). */
  A.didStep = s => s.kind === 'place' ? E.act('placeLine', { id: s.line, ...(s.join ? { join: s.join } : { shelf: s.shelf, row: s.row, after: s.after, w: s.w, est: s.how !== 'measured' }) })
    : s.kind === 'shift' ? E.act('move', { ids: s.ids, shelf: s.to.shelf, row: s.to.row, after: s.after }) : s.kind === 'out' ? E.act('takeOut', { id: s.line }) : E.act('storeLine', { id: s.line });
  /** The answer to an offer was yes: these copies go to the warehouse. */
  A.sendOff = o => o.line ? E.act('sendLine', { id: o.line, n: o.n }) : E.act('planOut', { item: o.item, n: o.n, list: o.list });
  A.closeList = (id, o = {}) => E.act('closeList', { id, ...o });
  A.setStock = (id, n, cartons) => E.act('setStock', { id, n, cartons });
  A.toStore = (item, n) => E.act('toStore', { item, n });
  A.fromStore = (id, n) => { const D = facts(snap()), t = snap().titles.get(id), g = t && guess({ ...t, tid: id }, D); return E.act('fromStore', { id, n, ...(g ? { sec: g.sec, sure: true } : {}) }); };
  A.thickness = (x, sec) => thickness(x, learnThickness(snap().titles, snap().rows, facts(snap()).sections), sec);
  /** The warehouse sheet: title, quantity, cartons. The counts in the sheet replace ours; titles not in it stay as they are. */
  A.importStock = async file => {
    const b = readBook(await files(file), { zero: true }); if (!b.sheets.length) throw new Refused('no-title-column'); const s = snap(), D = facts(s), sum = { add: 0, change: 0, remove: 0, unknown: 0 }, lines = [], list = [], say = (kind, text) => { sum[kind]++; lines.push({ kind, text }); };
    for (const x of b.items) { if (x.blank) { say('unknown', `${x.t}: ?`); continue; } const id = known(D.ix, x), old = id ? s.S.warehouse.get(id) : null; if (old ? old.n === x.n && (!x.cartons || old.cartons === x.cartons) : !x.n) continue;
      say(!old ? 'add' : x.n ? 'change' : 'remove', old ? `${x.t}: ${old.n} ← ${x.n}` : `${x.t}: ${x.n}`); list.push(id && !x.n ? ['setStock', { id, n: 0 }] : ['addStock', { title: x.t, author: x.a, pub: x.pub, isbn: x.isbn, titleId: id ?? undefined, n: x.n, cartons: x.cartons }]); }
    for (const x of b.skipped) if (!['total', 'heading', 'section'].includes(x.why)) say('unknown', x.text);
    return { summary: sum, lines, list, apply: () => A.many(list) };
  };
}
