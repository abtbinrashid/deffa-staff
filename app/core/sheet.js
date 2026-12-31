// A small reader and writer of .xlsx and .csv files. No library: an .xlsx is a zip of XML, and browsers can zip.
import { Refused } from './model.js';
const enc = new TextEncoder(), dec = new TextDecoder();
const MAX = 40 * 1024 * 1024; // unpacked; a file that claims more is refused (zip bombs)
const pump = async (bytes, T, max = Infinity) => {
  const r = new Blob([bytes]).stream().pipeThrough(T).getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > max) { r.cancel().catch(() => {}); throw new Refused('bad-file'); } parts.push(value); }
  const out = new Uint8Array(n); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return out;
};
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };

export async function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, body] of files) {
    const n = enc.encode(name), raw = typeof body === 'string' ? enc.encode(body) : body, z = await pump(raw, new CompressionStream('deflate-raw')), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), sum = crc(raw);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(8, 8, true); h.setUint16(12, 0x5a21, true); h.setUint32(14, sum, true); h.setUint32(18, z.length, true); h.setUint32(22, raw.length, true); h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(10, 8, true); c.setUint16(14, 0x5a21, true); c.setUint32(16, sum, true); c.setUint32(20, z.length, true); c.setUint32(24, raw.length, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true);
    parts.push(h, n, z); dir.push(c, n); at += 30 + n.length + z.length;
  }
  const size = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Uint8Array(await new Blob([...parts, ...dir, e]).arrayBuffer());
}
export async function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; while (e >= 0 && e > b.length - 66000 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Refused('bad-file');
  const n = v.getUint16(e + 10, true), out = new Map(); let p = v.getUint32(e + 16, true), total = 0; if (n > 2000) throw new Refused('bad-file');
  for (let i = 0; i < n; i++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw new Refused('bad-file');
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), name = dec.decode(b.subarray(p + 46, p + 46 + ln)), at = v.getUint32(p + 42, true);
    if (/\.(xml|rels)$/.test(name) && !/^xl\/(media|theme|drawings|charts)/.test(name)) out.set(name, async () => { const q = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), z = b.subarray(q, q + size), raw = how === 8 ? await pump(z, new DecompressionStream('deflate-raw'), MAX - total) : z; total += raw.length; if (total > MAX) throw new Refused('bad-file'); return dec.decode(raw); });
    p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

// -------- writing
const x = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const col = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
/** sheets: [{name, rows: [[value | {f: formula}]], fills: [colour per row], widths, hide: [col], head, tick: true (✓ list in A), merge, heights, hidden}] */
export async function writeXlsx(sheets) {
  const fills = ['1F3864', ...new Set(sheets.flatMap(s => (s.fills ?? []).filter(Boolean)))];
  const al = '<alignment horizontal="right" vertical="center" wrapText="1" readingOrder="2"/>';
  const styles = `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.map(f => `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/></patternFill></fill>`).join('')}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${fills.length + 2}"><xf applyAlignment="1">${al}</xf><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1">${al}</xf>${fills.map((_, i) => `<xf fillId="${i + 2}" applyFill="1" applyAlignment="1">${al}</xf>`).join('')}</cellXfs></styleSheet>`;
  const cell = (v, r, c, s) => { const at = `r="${col(c)}${r}" s="${s}"`; return v === null || v === undefined || v === '' ? `<c ${at}/>` : typeof v === 'number' ? `<c ${at}><v>${v}</v></c>` : v.f ? `<c ${at}><f>${x(v.f)}</f></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; };
  const body = s => { const n = Math.max(...s.rows.map(r => r.length), 1), end = Math.max(s.rows.length, 1);
    return `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="1" workbookViewId="0">${s.head === false ? '' : '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>${s.widths ? `<cols>${Array.from({ length: n }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${s.widths[i] ?? 12}" customWidth="1"${s.hide?.includes(i) ? ' hidden="1"' : ''}/>`).join('')}</cols>` : ''}<sheetData>${s.rows.map((r, i) => `<row r="${i + 1}"${s.heights?.[i] ? ` ht="${s.heights[i]}" customHeight="1"` : ''}>${r.map((v, c) => cell(v, i + 1, c, i === 0 && s.head !== false ? 1 : s.fills?.[i] ? fills.indexOf(s.fills[i]) + 2 : 0)).join('')}</row>`).join('')}</sheetData>${s.filter ? `<autoFilter ref="A1:${col(n - 1)}${end}"/>` : ''}${s.merge?.length ? `<mergeCells count="${s.merge.length}">${s.merge.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${s.tick && end > 1 ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" sqref="A2:A${end}"><formula1>"✓"</formula1></dataValidation></dataValidations>` : ''}<pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`; };
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006';
  return zip([
    ['[Content_Types].xml', `${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', H + styles], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, H + body(s)]),
  ]);
}

// -------- reading
const un = s => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, h, d, n) => n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCodePoint(Math.min(h ? parseInt(h, 16) : +d, 0x10ffff))).replace(/_x([0-9A-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const attr = (s, a) => { const m = new RegExp(`(?:^|\\s)(?:\\w+:)?${a}="([^"]*)"`).exec(s); return m ? un(m[1]) : null; };
const texts = s => { let o = ''; const clean = s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ''); for (const m of clean.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)) o += un(m[1]); return o; };
/** -> Map sheet name -> [[value]] (numbers as numbers, everything else as text; formulas give their last result) */
export async function readXlsx(bytes) {
  const Z = await unzip(bytes), get = async n => Z.has(n) ? Z.get(n)() : '', book = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels'); if (!book) throw new Refused('bad-file');
  const S = []; for (const m of (await get('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\s*\/>/g)) S.push(m[1] ? texts(m[1]) : '');
  const to = new Map([...rels.matchAll(/<Relationship\s([^>]*)>/g)].map(m => [attr(m[1], 'Id'), attr(m[1], 'Target')])), out = new Map();
  for (const m of book.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    const t = to.get(/r:id="([^"]*)"/.exec(m[1])?.[1] ?? attr(m[1], 'id')) ?? '', xml = await get(t.startsWith('/') ? t.slice(1) : 'xl/' + t), rows = []; let r = 0;
    for (const q of xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      const at = +(attr(q[1] ?? '', 'r') ?? r + 1); if (at > 200000) break; r = at; const row = []; let c = 0;
      for (const k of (q[2] ?? '').matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = attr(k[1] ?? '', 'r')?.match(/^[A-Z]+/)?.[0], i = ref ? [...ref].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : c; c = i + 1; if (!k[2] || i > 200) continue;
        const type = attr(k[1] ?? '', 't'), v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(k[2])?.[1];
        row[i] = type === 's' ? S[+v] ?? '' : type === 'inlineStr' ? texts(k[2]) : v === undefined ? null : type === 'str' || type === 'e' ? un(v) : type === 'b' ? v === '1' : Number(v);
      }
      while (rows.length < at - 1) rows.push([]); rows.push(Array.from(row, v => v ?? null));
    }
    out.set(attr(m[1], 'name'), rows);
  }
  return out;
}

export function decode(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('windows-1256').decode(b); } // old Arabic programs
}
export function readCsv(s) {
  s = s.replace(/^\ufeff/, ''); const first = s.slice(0, 4000).split(/\r?\n/).find(l => /[,;\t|]/.test(l)) ?? '', d = [',', ';', '\t', '|'].map(c => [first.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const rows = []; let row = [], v = '', q = false;
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; }
    else if (c === '"' && !v.trim()) { q = true; v = ''; } else if (c === d) { row.push(v.trim()); v = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(v.trim()); if (row.some(Boolean)) rows.push(row); row = []; v = ''; } else v += c; }
  row.push(v.trim()); if (row.some(Boolean)) rows.push(row); return rows;
}
/** Text that a spreadsheet program would run as a formula gets a quote in front. */
const safe = v => typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
export const writeCsv = rows => enc.encode('\ufeff' + rows.map(r => r.map(v => { v = String(safe(v ?? '')); return /[",\r\n;\t]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n') + '\r\n');
/** Any file a person picks -> Map name -> rows */
export async function readTable(file) {
  const b = file instanceof Uint8Array ? file : new Uint8Array(await file.arrayBuffer()); if (b.length > 20e6) throw new Refused('bad-file');
  if (b[0] === 0x50 && b[1] === 0x4b) return readXlsx(b); if (b[0] === 0xd0 && b[1] === 0xcf) throw new Refused('old-excel');
  return new Map([['csv', readCsv(decode(b))]]);
}
