// The door to the cashier. Today: files. A cashier program can be connected later by registering an adapter:
//   register({ id, name, write(books) -> Blob, read?(file) -> [{code?, isbn?, title?, n, price?}] })
// books: [{code, isbn, title, author, price, quantity}]. Everything after `read` (matching, preview, undo) stays the same.
import { writeCsv, writeXlsx, readTable } from './sheet.js';
import { findColumns } from './columns.js';
import { Refused } from './model.js';
import { plain, western } from './norm.js';
const FIELDS = ['code', 'isbn', 'title', 'author', 'price', 'quantity'];
const table = b => [FIELDS, ...b.map(x => FIELDS.map(f => x[f] ?? ''))];
const ADAPTERS = new Map(), D = { read: readSales };
export const register = a => { if (!a?.id || !a.name || typeof a.write !== 'function') throw new Error('bad adapter'); ADAPTERS.set(a.id, { ...D, ...a }); };
export const formats = () => [...ADAPTERS.values()].map(({ id, name }) => ({ id, name }));
register({ id: 'csv', name: 'CSV', write: b => new Blob([writeCsv(table(b))], { type: 'text/csv;charset=utf-8' }) });
register({ id: 'xlsx', name: 'Excel', write: async b => new Blob([await writeXlsx([{ name: 'books', rows: table(b), widths: [16, 16, 50, 30, 9, 9], filter: true }])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) });

export function books(s) {
  const n = new Map(); for (const k in s.rows) for (const x of s.rows[k]) n.set(x.t, (n.get(x.t) ?? 0) + x.n);
  return [...s.titles.values()].filter(t => !t.unclear).map(t => ({ code: t.code, isbn: t.isbn ?? '', title: t.t, author: t.a, price: t.price ?? '', quantity: n.get(t.id) ?? 0 })).sort((a, b) => a.title.localeCompare(b.title, 'ar'));
}
export async function exportBooks(s, format = 'csv') { const a = ADAPTERS.get(format); if (!a) throw new Refused('bad-format'); return a.write(books(s)); }

async function readSales(file, { columns } = {}) {
  const all = await readTable(file), rows = [...all.values()].sort((a, b) => b.length - a.length)[0] ?? [], { columns: C, first } = findColumns(rows, columns);
  if (C.title === undefined && C.code === undefined && C.isbn === undefined) throw new Refused('no-title-column');
  const g = (r, f) => C[f] === undefined ? '' : String(r[C[f]] ?? '').trim(), num = v => { v = western(v).replace(/[^\d.\-]/g, ''); return v === '' ? null : Number(v); };
  return { columns: C, sold: rows.slice(first).map(r => ({ code: g(r, 'code'), isbn: g(r, 'isbn'), title: g(r, 'title'), n: C.n === undefined ? 1 : num(g(r, 'n')), price: num(g(r, 'price')) })) };
}
const seen = { get() { try { return JSON.parse(localStorage.getItem('deffa-sales-files') ?? '[]'); } catch { return []; } }, add(h) { try { localStorage.setItem('deffa-sales-files', JSON.stringify([...this.get().filter(x => x !== h), h].slice(-60))); } catch { /* fine */ } } };
/** A file of sales -> what it would take off. Returns (a minus) put copies back. again: this very file was imported here before. */
export async function importSales(file, E, { columns, format = 'csv' } = {}) {
  const got = await ADAPTERS.get(format).read(file, { columns }), sold = Array.isArray(got) ? got : got.sold, s = E.snapshot(), sum = { add: 0, change: 0, remove: 0, unknown: 0 }, lines = [], list = [], total = new Map(), T = new Map();
  for (const [id, t] of s.titles) { const k = plain(t.t); T.has(k) ? T.get(k).push(id) : T.set(k, [id]); }
  const find = x => { for (const c of [x.code, x.isbn]) { const id = c && E.byCode(c)?.id; if (id) return id; } const l = T.get(plain(x.title)); if (l?.length === 1) return l[0]; if (l || !x.title) return null; const r = E.words(x.title, { limit: 2 }); return r[0]?.score > .93 && !(r[1]?.score > r[0].score - .05) ? r[0].id : null; };
  for (const x of sold) {
    if (!(x.title || x.code || x.isbn) || x.n === null || x.n === 0 || !Number.isInteger(x.n) || Math.abs(x.n) > 999) { if (x.title && x.n && /\p{L}/u.test(x.title)) { sum.unknown++; lines.push({ kind: 'unknown', text: `${x.title}: ${x.n}` }); } continue; }
    const id = find(x); if (!id) { if (/^(المجموع|الاجمالي|اجمالي|مجموع|total|grand total|subtotal)/.test(plain(x.title))) continue; sum.unknown++; lines.push({ kind: 'unknown', text: `${x.title || x.code || x.isbn}: ${x.n}` }); continue; }
    total.set(id, (total.get(id) ?? 0) + x.n);
  }
  for (const [id, n] of total) {
    const t = s.titles.get(id).t, P = s.where(id), have = P.reduce((a, p) => a + p.n, 0); if (!n) continue;
    if (n < 0) { if (P.length) { sum.add++; lines.push({ kind: 'add', text: `${t}: +${-n}` }); list.push(['setCount', { id: P[0].item, n: P[0].n - n }]); } else { sum.unknown++; lines.push({ kind: 'unknown', text: `${t}: +${-n}` }); } continue; }
    const m = Math.min(n, have); if (m) { sum.remove++; lines.push({ kind: 'remove', text: `${t}: ${have} ← ${have - m}` }); list.push(['sell', { titleId: id, n: m }]); } if (m < n) { sum.unknown++; lines.push({ kind: 'unknown', text: `${t}: بيع ${n} وعندنا ${have}` }); }
  }
  const b = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer()), hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');
  return { columns: got.columns, summary: sum, lines, list, again: seen.get().includes(hash), applied: () => seen.add(hash) };
}
