// The shop as a workbook, sheet for sheet like the owner's library-books.xlsx, and back.
import { writeXlsx, readTable, col } from './sheet.js';
import { findColumns } from './columns.js';
import { Refused, plainOf } from './model.js';
import { norm, plain, western } from './norm.js';
import { isbn13 } from './codes.js';

const TODO = 'المطلوب', UNC = 'غير واضح', ARCH = 'الأرشيف', SUM = 'ملخص', BASE = '_app';
const HEAD = {
  [TODO]: ['تم', 'الرف', 'العنوان', 'عدد النسخ', 'من (الصف / الموضع)', 'إلى الصف', 'ضعه بعد', 'ضعه قبل', 'gid', 'key'],
  shelf: ['الصف', 'الموضع من اليمين', 'العنوان', 'المؤلف', 'عدد النسخ', 'الترتيب', 'أين يوضع', 'ملاحظة', 'gid', 'key'],
  [UNC]: ['الرف', 'الصف', 'الموضع من اليمين', 'أقرب قراءة', 'العنوان الصحيح (اكتبه هنا)', 'المؤلف الصحيح', 'عدد النسخ', 'صورة الكعب', 'gid', 'key'],
  [ARCH]: ['أعده إلى الرف', 'العنوان', 'المؤلف', 'عدد النسخ', 'الرف', 'كان في (الصف / الموضع)', 'تاريخ الأرشفة', 'ملاحظة', 'gid', 'key'],
};
const WIDTH = { [TODO]: [8, 7, 52, 11, 20, 10, 46, 46], shelf: [9, 16, 54, 36, 11, 16, 58, 36], [UNC]: [7, 7, 14, 46, 40, 30, 11, 48], [ARCH]: [14, 54, 36, 11, 7, 22, 20, 44] };
const EDIT = { [TODO]: { 0: 'done', 2: 't', 3: 'n' }, shelf: { 0: 'r', 1: 'p', 2: 't', 3: 'a', 4: 'n', 5: 'st', 7: 'note' }, [ARCH]: { 0: 'back' }, [UNC]: { 4: 'fix_t', 5: 'fix_a', 6: 'n' } };
const COLOUR = { move: 'F8CBAD', unclear: 'FFE699' }, STATUS = { ok: 'صحيح', move: 'في غير مكانه', unclear: 'غير واضح' };
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const span = p => p.from === p.to ? String(p.from) : `${p.from}-${p.to}`, text = v => v === null || v === undefined ? '' : String(v).trim();
const date = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const shelfOf = n => /^رف ([a-z0-9]{1,8})$/.exec(n)?.[1] ?? null;

/** {sheet: [[row values, colour]]} */
function sheets(s) {
  const out = new Map(), t = id => s.titles.get(id), steps = new Map(s.steps.map(x => [x.id, x]));
  const later = x => x.list.row === x.list.endRow ? '' : ` (ثم ينتقل لاحقًا إلى صف ${x.list.endRow} لإفساح المكان)`;
  out.set(TODO, s.steps.map(x => [[null, num(x.from.shelf), x.title, x.n, `صف ${x.from.row} / ${span(x.from)}`, x.list.row, (x.list.after ?? 'أول الرف') + (later(x) && `\nضعه الآن في صف ${x.list.row}${later(x)}`) + x.list.room.map((m, k) => m.to === 11 || m.to < m.from % 11 ? `\nأفسح مكانًا أولًا (${k + 1}): انقل من يمين صف ${m.from} الكتب من «${m.first}» إلى «${m.last}» (عددها ${m.n}) إلى آخر صف ${m.to} من اليسار، بالترتيب نفسه.` : `\nأفسح مكانًا أولًا (${k + 1}): انقل من يسار صف ${m.from} الكتب من «${m.first}» إلى «${m.last}» (عددها ${m.n}) إلى أول صف ${m.to} من اليمين، بالترتيب نفسه.`).join(''), x.list.before ?? 'آخر الرف', x.id, x.id], null]));
  for (const sh of s.shelves) {
    const lines = new Map(); // one line for a title, however many places it stands in on this shelf
    for (let r = 1; r <= 15; r++) { let p = 1; for (const x of s.rows[`${sh.id}-${r}`] ?? []) { const l = lines.get(x.t) ?? lines.set(x.t, []).get(x.t); l.push({ ...x, r, from: p, to: p + x.n - 1 }); p += x.n; } }
    if (sh.books || lines.size) out.set(`رف ${sh.id}`, [...lines].map(([id, v]) => { const rs = v.map(x => x.r), st = t(id)?.unclear ? 'unclear' : v.some(x => x.p) ? 'move' : 'ok', ids = v.map(x => x.id);
      const where = v.map(x => steps.get(x.id)).filter(Boolean).map(x => (x.list.after ? `صف ${x.list.row}: بعد «${x.list.after}»` : `صف ${x.list.row}: أول الرف`) + later(x)).join('\n');
      return [[new Set(rs).size === 1 ? rs[0] : rs.join('، '), v.map(span).join('، '), t(id)?.t ?? '', t(id)?.a || null, v.reduce((n, x) => n + x.n, 0), STATUS[st], where || null, t(id)?.note ?? null, ids.join(','), ids.join('\n')], COLOUR[st]]; }));
  }
  out.set(UNC, s.unclear.map(p => [[num(p.shelf), p.row, span(p), p.title, null, null, p.n, null, p.item, p.item], 'FFE699']));
  out.set(ARCH, [...s.archive].reverse().map(d => [[null, d.title, d.author || null, d.n, d.shelf ? num(d.shelf) : null, d.row ? `صف ${d.row}` : null, date(d.at), d.why ?? null, d.id, d.id], null]));
  return out;
}
const num = s => /^\d+$/.test(s) ? +s : s;
function cellsOf(data) { const c = {}; for (const [name, rows] of data) for (const [v] of rows) for (const [k, f] of Object.entries(EDIT[shelfOf(name) ? 'shelf' : name])) c[`${name}|${v[9]}|${f}`] = text(v[k]); return c; }

function summary(ids) {
  const q = s => `'رف ${s}'!`, T = `'${TODO}'!`, U = `'${UNC}'!`, A = `'${ARCH}'!`, last = col(ids.length);
  const lines = [['عدد الكتب', s => `SUM(${q(s)}E2:E2000)`], ['عدد العناوين', s => `COUNTIF(${q(s)}E2:E2000,">0")`], ['خطوات النقل', s => `COUNTIF(${T}B2:B2000,${s})`], ['كتب تحتاج نقلًا', s => `SUMIF(${T}B2:B2000,${s},${T}D2:D2000)`], ['خطوات تمت', s => `COUNTIFS(${T}B2:B2000,${s},${T}A2:A2000,"✓")`], ['خطوات متبقية', null],
    ['مجموعات غير واضحة', s => `COUNTIFS(${U}A2:A2000,${s},${U}E2:E2000,"",${U}G2:G2000,">0")`], ['كتب في الأرشيف', s => `SUMIF(${A}E2:E2000,${s},${A}D2:D2000)`]];
  const rows = [['البند', ...ids.map(s => `رف ${s}`), 'المجموع'], ...lines.map(([l, f], i) => { const n = i + 2; return [l, ...ids.map((s, k) => ({ f: f ? f(s) : `${col(k + 1)}${n - 3}-${col(k + 1)}${n - 1}` })), { f: ids.length ? `SUM(B${n}:${last}${n})` : '0' }]; }), []];
  const notes = ['قاعدة الترتيب: أ ب ت ث من اليمين إلى اليسار، وكل رف يُرتَّب وحده.', 'الحرف الأول وحده هو المهم: كل ألف حرف واحد (أ = إ = آ = ا، ومعها «ال»)، ولا يهم الترتيب داخل الحرف الواحد.', 'للتأشير على خطوة منفّذة: اختر ✓ في ورقة «المطلوب» ثم احفظ الملف وأدخله في التطبيق.', 'لإخراج كتاب من الرفوف كلها: اكتب «أرشيف» في عمود الترتيب في ورقة الرف. ولإعادته: اختر ✓ في ورقة «الأرشيف».', 'إذا تغيّر مكان كتاب: اكتب الصف والموضع الجديدين في ورقة الرف. ولكتاب جديد: سطر جديد فيه العنوان والصف والموضع.'];
  const heights = [], merge = []; for (const n of notes) { rows.push([n]); heights[rows.length - 1] = 40; merge.push(`A${rows.length}:${col(ids.length + 1)}${rows.length}`); }
  return { name: SUM, rows, heights, merge, widths: [34, ...Array(ids.length + 1).fill(14)] };
}
export async function exportShop(s) {
  const data = sheets(s), out = [];
  for (const [name, rows] of data) { const k = shelfOf(name) ? 'shelf' : name; out.push({ name, rows: [HEAD[k], ...rows.map(r => r[0])], fills: [null, ...rows.map(r => r[1])], widths: WIDTH[k], hide: [8, 9], filter: true, tick: name === TODO || name === ARCH }); }
  out.push(summary([...data.keys()].map(shelfOf).filter(Boolean)));
  const blob = JSON.stringify(cellsOf(data)), rows = []; for (let i = 0; i < blob.length; i += 30000) rows.push([blob.slice(i, i + 30000)]);
  out.push({ name: BASE, rows, head: false, hidden: true });
  return new Blob([await writeXlsx(out)], { type: TYPE });
}

const YES = v => !['', '0', 'false', 'no', 'لا'].includes(v.toLowerCase());
const whole = v => { v = western(text(v)); return /^\d{1,3}(\.0+)?$/.test(v) ? parseInt(v, 10) : null; };
const many = v => { const o = western(text(v)).split(/[،,;]/).filter(x => x.trim()).map(x => whole(x.split(/[-–]/)[0])); return o.includes(null) ? [] : o; };
/** What a changed workbook (ours, the owner's older one, or any list with a title column) would do. Nothing is saved yet.
 *  -> {summary: {add, change, remove, unknown}, lines: [{text, kind}], list: [[op, args]]} */
export async function importShop(file, s, { shelf } = {}) {
  const book = await readTable(file), list = [], lines = [], sum = { add: 0, change: 0, remove: 0, unknown: 0 };
  const say = (kind, t, op, args) => { sum[kind]++; lines.push({ kind, text: t }); if (op) list.push([op, args]); };
  const item = new Map(); for (const k in s.rows) for (const x of s.rows[k]) item.set(x.id, { ...x, k }); const name = id => s.titles.get(id)?.t ?? '';
  let base = null; try { base = book.has(BASE) ? JSON.parse(book.get(BASE).map(r => text(r[0])).join('')) : null; } catch { throw new Refused('bad-file'); }
  const moves = [], done = new Set(), known = new Set(s.shelves.map(x => x.id));
  const after = (sh, r, p, me) => { let a = null, at = 1; for (const x of s.rows[`${sh}-${r}`] ?? []) { if (me.includes(x.id)) continue; if (at >= p) break; a = x.id; at += x.n; } return a; };
  const add = (o, where) => { const id = isbn13(o.isbn); if (o.isbn && !id) delete o.isbn; say('add', `${o.title}: ${where}`, 'addBook', o); };
  if (!book.has(TODO) && ![...book.keys()].some(shelfOf)) { // some other list
    const [, rows] = [...book].sort((a, b) => b[1].length - a[1].length)[0] ?? [, []], { columns: C, first } = findColumns(rows); if (C.title === undefined) throw new Refused('no-title-column');
    for (const r of rows.slice(first)) { const t = text(r[C.title]); if (!t) continue; const sh = C.shelf === undefined ? shelf : western(text(r[C.shelf])).replace(/^(الرف|رف)\s*/, ''), g = f => C[f] === undefined ? undefined : text(r[C[f]]) || undefined, row = whole(r[C.row]);
      if (!sh || !known.has(String(sh))) { say('unknown', `${t}: بلا رف`); continue; }
      const pr = Number(western(g('price') ?? '').replace(/[^\d.]/g, '')); add({ title: t, author: g('author') ?? '', n: whole(r[C.n]) || 1, shelf: String(sh), row: row >= 1 && row <= 15 ? row : undefined, isbn: g('isbn'), price: pr > 0 ? pr : undefined, pub: g('pub') }, `الرف ${sh}`); }
    return { summary: sum, lines, list };
  }
  for (const [sheet, all] of book) {
    const sh = shelfOf(sheet), kind = sh ? 'shelf' : sheet; if (!EDIT[kind]) continue;
    for (const r of all.slice(1)) {
      const k = text(r[9]).replace(/\r/g, ''), v = Object.fromEntries(Object.entries(EDIT[kind]).map(([c, f]) => [f, text(r[c])]));
      if (base && k) {
        const was = f => base[`${sheet}|${k}|${f}`], changed = f => was(f) !== undefined && v[f] !== was(f), ids = k.split('\n'), here = ids.filter(i => item.has(i)); if (!Object.keys(v).some(changed)) continue;
        if (kind === ARCH) { if (changed('back') && YES(v.back) && s.S.archive.has(k)) say('change', `${text(r[1])}: يعود إلى الرف`, 'restore', { id: k }); continue; }
        if (!here.length) { say('unknown', `${text(r[kind === UNC ? 3 : 2])}: لم يعد هنا`); continue; }
        const tid = item.get(here[0]).t, t = name(tid);
        if (kind === UNC) { if (changed('fix_t') && v.fix_t) say('change', `${t} ← ${v.fix_t}`, 'editTitle', { id: tid, title: v.fix_t, ...(v.fix_a ? { author: v.fix_a } : {}) }); else if (changed('fix_a') && v.fix_a) say('change', `${t}: ${v.fix_a}`, 'editTitle', { id: tid, author: v.fix_a }); }
        const e = {}; if (changed('t') && v.t) e.title = v.t; if (changed('a')) e.author = v.a; if (changed('note')) e.note = v.note; if (Object.keys(e).length) say('change', `${t}: ${Object.values(e).join('، ')}`, 'editTitle', { id: tid, ...e });
        if (changed('n') && whole(v.n) !== null && whole(was('n')) !== null) { let d = whole(v.n) - whole(was('n')); for (const i of [...here].reverse()) { const n = Math.max(0, item.get(i).n + d); d -= n - item.get(i).n; if (n !== item.get(i).n) list.push(['setCount', { id: i, n }]); } say(whole(v.n) ? 'change' : 'remove', `${t}: ${was('n')} ← ${v.n}`); }
        if (changed('done') && YES(v.done) && item.get(k)?.p) say('change', `${t}: نُقل`, 'doStep', { id: k });
        if (changed('st') && /^(ال|في ال)?ارشيف$|^archive$/.test(norm(v.st))) { say('remove', `${t}: إلى الأرشيف`, 'archive', { ids: here }); continue; }
        if (changed('r') || changed('p')) { const R = many(v.r), P = many(v.p), R0 = many(was('r')), P0 = many(was('p')), each = (l, i) => l.length === ids.length ? l[i] : l[0]; if (!R.length && !P.length) continue;
          const to = ids.map((i, q) => [i, each(R, q) ?? each(R0, q), each(P, q) ?? each(P0, q) ?? 1, each(R0, q), each(P0, q)]).filter(([i, a, b, c, d]) => item.has(i) && a >= 1 && a <= 15 && (a !== c || b !== d)); for (const [i, a, b] of to) moves.push({ i, sh, r: a, p: b, t }); }
        done.add(k); continue;
      }
      const t = text(r[kind === 'shelf' ? 2 : kind === ARCH ? 1 : 3]); if (kind !== 'shelf' || !t) continue;
      if (!known.has(sh)) { say('unknown', `${t}: لا يوجد رف ${sh}`); continue; }
      const row = many(v.r)[0], pos = many(v.p)[0], n = whole(v.n);
      if (!base) { const have = [...item.values()].filter(x => x.k.split('-')[0] === sh && plainOf(s.titles.get(x.t)).t === plain(t)); if (have.length) { const total = have.reduce((q, x) => q + x.n, 0); if (n !== null && n !== total && have.length === 1) say(n ? 'change' : 'remove', `${t}: ${total} ← ${n}`, 'setCount', { id: have[0].id, n }); continue; } }
      if (n === 0) continue; add({ title: t, author: v.a, n: n ?? 1, shelf: sh, row: row >= 1 && row <= 15 ? row : undefined, note: v.note || undefined, ...(base && row && pos ? { after: after(sh, row, pos, []) } : {}) }, `الرف ${sh}${row ? `، الصف ${row}` : ''}`);
    }
  }
  moves.sort((a, b) => a.sh.localeCompare(b.sh) || a.r - b.r || a.p - b.p); const all = moves.map(m => m.i), prev = new Map();
  for (const m of moves) { let a = after(m.sh, m.r, m.p, all); const l = prev.get(m.sh + m.r); if (l && l.a === a) a = l.i; say('change', `${m.t}: الصف ${m.r}، الموضع ${m.p}`, 'move', { ids: [m.i], shelf: m.sh, row: m.r, after: a }); prev.set(m.sh + m.r, { a: after(m.sh, m.r, m.p, all), i: m.i }); }
  return { summary: sum, lines, list };
}
