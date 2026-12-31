// Which column is which, from its heading or, failing that, from what stands in it.
import { plain } from './norm.js';
import { readCode } from './codes.js';
const WORDS = {
  isbn: ['isbn', 'ردمك', 'الرقم الدولي', 'رقم الايداع الدولي'],
  code: ['code', 'barcode', 'bar code', 'sku', 'item code', 'item no', 'ean', 'upc', 'product code', 'باركود', 'الباركود', 'رمز الصنف', 'رقم الصنف', 'كود', 'الكود', 'رمز', 'الرمز'],
  title: ['title', 'item', 'item name', 'name', 'product', 'product name', 'description', 'book', 'العنوان', 'عنوان الكتاب', 'اسم الكتاب', 'الكتاب', 'اسم الصنف', 'الصنف', 'المنتج', 'اسم المنتج', 'البيان', 'الوصف', 'الاسم'],
  author: ['author', 'writer', 'المؤلف', 'الكاتب', 'اسم المؤلف', 'تاليف'],
  n: ['quantity', 'qty', 'sold', 'units', 'count', 'copies', 'quantity sold', 'qty sold', 'net quantity', 'الكمية', 'كمية', 'العدد', 'عدد', 'عدد النسخ', 'النسخ', 'المباع', 'الكمية المباعة', 'المبيعات'],
  price: ['price', 'unit price', 'السعر', 'سعر', 'سعر الوحدة', 'سعر البيع'],
  shelf: ['shelf', 'الرف', 'رف', 'رقم الرف'], row: ['row', 'الصف', 'صف'], pub: ['publisher', 'الناشر', 'دار النشر', 'اسم الناشر', 'الدار'],
  pages: ['pages', 'no of pages', 'number of pages', 'page count', 'pp', 'الصفحات', 'صفحات', 'عدد الصفحات', 'عدد صفحات الكتاب'],
  sub: ['subject', 'category', 'genre', 'classification', 'topic', 'التصنيف', 'تصنيف الكتاب', 'الموضوع', 'موضوع الكتاب', 'الفئة', 'النوع', 'المجال'],
  cartons: ['cartons', 'boxes', 'carton', 'الكراتين', 'كراتين', 'عدد الكراتين', 'الكرتون', 'كرتون', 'الصناديق', 'عدد الصناديق'],
  serial: ['no', 'serial', 's n', 'sn', 'م', 'ت', 'الرقم', 'رقم', 'مسلسل', 'التسلسل', 'الرقم التسلسلي'],
};
const by = new Map(Object.entries(WORDS).flatMap(([k, v]) => v.map(w => [plain(w), k])));
/** A heading in other people's words: «العنوان / Title», «Price (SAR)», «الكمية المطلوبة». */
const LOOSE = Object.entries(WORDS).flatMap(([k, v]) => v.map(w => [` ${plain(w)} `, k])).filter(([w]) => w.trim().length > 2).sort((a, b) => b[0].length - a[0].length);
const loosely = v => { const p = ` ${plain(v)} `; return p.length > 42 ? undefined : LOOSE.find(([w]) => p.includes(w))?.[1]; };
export const isHeading = v => by.has(plain(v));
const counting = v => { let up = 0; for (let i = 1; i < v.length; i++) if (v[i] === v[i - 1] + 1) up++; return v.length > 2 && up / (v.length - 1) > .8; }; // 1, 2, 3 ... is a line number
/** rows -> {columns: {field: index}, first: index of the first data row}. loose: also headings that only contain a known word */
export function findColumns(rows, given, { loose = false } = {}) {
  if (given) return { columns: given, first: rows.findIndex(r => r.some(v => by.has(plain(v)))) + 1 };
  let best = { columns: {}, first: 0 };
  rows.slice(0, loose ? 40 : 15).forEach((r, i) => { const c = {}; r.forEach((v, k) => { const f = by.get(plain(v)); if (f && !(f in c)) c[f] = k; }); if (loose && r.filter(v => v !== null && v !== '').length > 1) r.forEach((v, k) => { if (typeof v !== 'string' || Object.values(c).includes(k)) return; const f = loosely(v); if (f && !(f in c)) c[f] = k; }); if (Object.keys(c).length > Object.keys(best.columns).length) best = { columns: c, first: i + 1 }; });
  const C = best.columns, data = rows.slice(best.first, best.first + 60), taken = new Set(Object.values(C)), wide = Math.max(0, ...data.map(r => r.length));
  const share = (k, f) => { const v = data.map(r => r[k]).filter(x => x !== null && x !== undefined && x !== ''); return v.length ? v.filter(f).length / v.length : 0; };
  for (let k = 0; k < wide; k++) if (!taken.has(k) && !('code' in C) && !('isbn' in C) && share(k, v => ['isbn', 'shop'].includes(readCode(v)?.kind)) > .5) { C.code = k; taken.add(k); }
  if (!('title' in C)) { let top = -1, len = 6; for (let k = 0; k < wide; k++) if (!taken.has(k)) { const l = share(k, v => /\p{L}{2}/u.test(v)) > .7 ? data.reduce((s, r) => s + String(r[k] ?? '').length, 0) / data.length : 0; if (l > len) { len = l; top = k; } } if (top >= 0) { C.title = top; taken.add(top); } }
  if (!('n' in C)) for (let k = 0; k < wide; k++) if (!taken.has(k) && share(k, v => /^-?\d{1,3}(\.0+)?$/.test(String(v))) > .9 && !counting(data.map(r => Number(r[k])).filter(Boolean))) { C.n = k; break; }
  return best;
}
