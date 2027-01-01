// The store speaks the shapes in PLAN.md; a few things are made simpler here for the screens.
const short = l => /^\D*?(\d+)\s*$/.exec(l ?? '')?.[1] ?? l ?? '';
export function snapOf(s, demo) {
  const memo = new WeakMap(), plainC = b => { if (!demo || !b || b.pic) return b; let x = memo.get(b); if (!x) { memo.set(b, x = { ...b }); delete x.c; } return x; }; // the demo paints every book the same: steady colours instead
  return { raw: s, sync: s.sync, problems: s.problems || [], pending: s.pending, rows: s.rows, checked: s.checked || {}, titles: { get: id => plainC(s.titles.get(id)), values: () => [...s.titles.values()].map(plainC), size: s.titles.size },
    shelves: s.shelves.map(x => ({ ...x, id: String(x.id), label: short(x.label), section: x.section || '' })), missing: s.missing, archive: s.archive, moves: s.moves, requests: s.requests, jobs: s.jobs };
}
export function bridge(core, { demo } = {}) {
  let last = null, snap = null; const one = { ...core, core };
  one.live = cb => core.live(s => { last = s; snap = snapOf(s, demo); cb(snap); });
  one.search = (q, o) => core.search(q, { limit: 30, guess: true, ...o }).map(r => ({ ...r, title: snap.titles.get(r.id) }));
  /** No `after` = its place in the alphabet of that shelf. */
  one.move = (id, to) => {
    if (to.after !== undefined) return core.move(id, to); let tid = null, key = '', v = []; for (const k in last.rows) if (last.rows[k].some(x => x.id === id)) { key = k; v = last.rows[k]; tid = v.find(x => x.id === id).t; }
    const at = last.placeFor(last.titles.get(tid)?.t ?? '', to.shelf); if (at.after === id) at.after = v[v.findIndex(x => x.id === id) - 1]?.id ?? null; return core.move(id, { shelf: String(to.shelf), row: at.row, after: at.after });
  };
  one.didMove = id => core.doStep(id);
  one.dropMissing = m => core.batch([...(m.off ? [['found', { id: m.id }]] : []), ['setCount', { id: m.id, n: 0 }]]);
  /** An empty row stays exactly as photographed; after a book they follow each other; otherwise each goes to its place. */
  one.addItems = (s, r, items, { after } = {}) => !(last.rows[`${s}-${r}`] || []).length ? core.checkRow(s, r, items) : core.addItems(s, r, items, after === undefined ? {} : { after });
  one.editTitle = (id, d) => core.editTitle(id, { ...d, unclear: false });
  one.importExcel = f => core.importExcel(f).then(look);
  one.cashier = { ...core.cashier, importSales: f => core.cashier.importSales(f).then(look) };
  return one;
}
/** Both imports as one simple picture: numbers, lines, apply. */
export function look(p) {
  if (p.summary) return p; const sum = { add: 0, change: 0, remove: 0, unknown: 0 }, lines = [], push = (kind, text) => { sum[kind]++; lines.push({ kind, text }); };
  const KIND = { add: 'add', new: 'add', added: 'add', addBook: 'add', remove: 'remove', gone: 'remove', removed: 'remove', archive: 'remove', sell: 'remove', sold: 'remove' };
  for (const c of p.changes || []) push(KIND[c.kind ?? c.op] || 'change', c.text || c.title || '');
  if (!p.changes) for (const l of p.lines || []) push(l.titleId || l.id ? 'remove' : 'unknown', `${l.title || l.code || ''}${l.n > 1 ? ' ×' + l.n : ''}`);
  for (const u of [...(p.unknown || []), ...(p.problems || [])]) push('unknown', typeof u === 'string' ? u : u.text || u.title || u.code || '');
  return { summary: sum, lines, apply: () => p.apply() };
}
