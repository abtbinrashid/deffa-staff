// How things are written in the database. Small packed strings, so that the rules can check size and shape
// of every single entry (Firestore rules cannot loop over maps, but they can match a joined text).
import { splitKey, rowKey, emptyState } from './model.js';

const F = {
  titles: ['t', 'a', 'pub', 'isbn', 'code', 'price#', 'note', 'c', 'w#', 'h#', 'pic', 'unclear?', 'pages#', 'est?', 'tp'],
  archive: ['t', 'n#', 'w#', 'shelf', 'row#', 'after', 'why', 'at#', 'by'],
  missing: ['t', 'n#', 'w#', 'shelf', 'row#', 'after', 'off?', 'at#', 'by'],
  requests: ['t', 'a', 'n#', 'who', 'how', 'note', 'state', 'at#', 'by'],
  arrivals: ['l', 'state', 't', 'a', 'pub', 'isbn', 'n#', 'price#', 'pages#', 'sub', 'sec', 'sure?', 'why', 'tid', 'item', 'key', 'src', 'w#', 'at#', 'by'],
  warehouse: ['n#', 'cartons#', 'at#', 'by'],
  learn: ['k', 'key', 'sec', 'at#'],
  shelf: ['id', 'label', 'section', 'rows#', 'wall', 'x0#', 'x1#'],
  jobItem: ['t', 'a', 'n#', 'sure#', 'pic'],
};
export const PACKED = { titles: 300, archive: 200, missing: 200, requests: 200, arrivals: 200, warehouse: 400, learn: 400 };
export const CHUNK_CHARS = 120000;

const keyOf = f => f.replace(/[#?]$/, '');
export const pack = (kind, o) => F[kind].map(f => { const v = o[keyOf(f)]; if (v === undefined || v === null || v === false) return ''; const s = f.endsWith('?') ? '1' : String(v); if (/[\t\n]/.test(s)) throw new Error('bad text'); return s; }).join('\t');
export function unpack(kind, s) {
  const v = String(s).split('\t'), o = {};
  F[kind].forEach((f, i) => { const x = v[i] ?? '', k = keyOf(f); if (x === '') { if (k === 'a' && kind === 'titles') o.a = ''; return; } o[k] = f.endsWith('#') ? Number(x) : f.endsWith('?') ? true : x; });
  return o;
}
export const packItem = x => [x.id, x.t, x.n, x.w === undefined ? '' : Math.round(x.w * 100) / 100, x.p ? 1 : ''].join('|');
export function unpackItem(s) { const [id, t, n, w, p] = s.split('|'), o = { id, t, n: +n }; if (w) o.w = +w; if (p) o.p = 1; return o; }

/** All the server's documents as last seen, and the state they add up to. */
export class Book {
  constructor() { this.docs = new Map(); this.state = emptyState(); this.chunk = new Map(); /* 'titles/id' -> chunk path */ }
  rev(path) { return this.docs.get(path)?.rev ?? 0; }
  /** Take in one document. Older than what we have -> ignored. */
  absorb(path, d) {
    const old = this.docs.get(path); if (old && (d.rev ?? 0) < (old.rev ?? 0)) return false;
    const [c, id] = path.split('/'), S = this.state;
    if (c === 'shop') { if (id !== 'main') return false; this.state = { ...S, shop: { name: d.name ?? '', shelves: (d.shelves ?? []).map(s => unpack('shelf', s)) } }; }
    else if (c === 'rows') {
      const rows = { ...S.rows }, checked = { ...S.checked };
      for (const k in rows) if (splitKey(k)[0] === id && !d.r?.[splitKey(k)[1]]) delete rows[k];
      for (const r in d.r) if (!old || !sameList(old.r?.[r], d.r[r])) rows[rowKey(id, r)] = Object.freeze(d.r[r].map(s => Object.freeze(unpackItem(s))));
      for (const r in d.ck ?? {}) { const [at, by] = d.ck[r].split('|'); checked[rowKey(id, r)] = { at: +at, by }; }
      this.state = { ...S, rows, checked };
    } else if (PACKED[c]) {
      const M = new Map(S[c]);
      for (const k in old?.m ?? {}) if (!(k in d.m) && this.chunk.get(c + '/' + k) === path) { M.delete(k); this.chunk.delete(c + '/' + k); }
      for (const k in d.m) { if (old?.m[k] !== d.m[k] || !M.has(k)) M.set(k, Object.freeze(unpack(c, d.m[k]))); this.chunk.set(c + '/' + k, path); }
      this.state = { ...S, [c]: M };
    } else if (c === 'jobs') {
      const M = new Map(S.jobs);
      if (d.gone) M.delete(id); else M.set(id, Object.freeze({ shelf: d.shelf, row: d.row, ...(d.note ? { note: d.note } : {}), pics: d.pics ?? [], items: d.i.map(s => unpack('jobItem', s)), at: d.on, by: d.who }));
      this.state = { ...S, jobs: M };
    } else if (c === 'sales') { const M = new Map(S.sales); M.set(id, { l: d.l }); this.state = { ...S, sales: M }; }
    else return false;
    this.docs.set(path, d); return true;
  }
  clone() { const b = new Book(); b.docs = new Map(this.docs); b.state = this.state; b.chunk = new Map(this.chunk); return b; }
  /** The chunk a new entry goes to. */
  roomIn(c, extra) {
    for (let k = 0; ; k++) { const p = `${c}/chunk-${k}`, m = this.docs.get(p)?.m; const used = extra.get(p) ?? 0;
      if (!m) { if (used < PACKED[c]) return p; continue; }
      if (Object.keys(m).length + used < PACKED[c] && (this.chars(p) + used * 200) < CHUNK_CHARS) return p; }
  }
  chars(p) { let n = 0; const m = this.docs.get(p)?.m; for (const k in m) n += m[k].length + 1; return n; }
  /** The documents a patch changes. -> Map path -> new body (without rev and stamps) */
  write(patch) {
    const out = new Map(), body = p => out.get(p) ?? structuredClone(strip(this.docs.get(p)));
    for (const k in patch.rows) { const [s, r] = splitKey(k), p = 'rows/' + s, d = body(p) ?? { r: {}, ck: {} }; d.r[r] = patch.rows[k][1].map(packItem); out.set(p, d); }
    for (const k in patch.checked ?? {}) { const [s, r] = splitKey(k), p = 'rows/' + s, d = body(p) ?? { r: {}, ck: {} }; d.ck[r] = patch.checked[k].at + '|' + String(patch.checked[k].by ?? '').replace(/\|/g, ' '); out.set(p, d); }
    const fresh = new Map(), packed = (c, id, v) => {
      let p = this.chunk.get(c + '/' + id); if (!p) { if (!v) return; p = this.roomIn(c, fresh); fresh.set(p, (fresh.get(p) ?? 0) + 1); }
      const d = body(p) ?? { m: {} }; if (v) d.m[id] = pack(c, v); else delete d.m[id]; out.set(p, d);
    };
    for (const id in patch.titles) packed('titles', id, patch.titles[id][1]);
    for (const k in patch.docs) {
      const [c, id] = k.split('/'), v = patch.docs[k][1];
      if (PACKED[c]) packed(c, id, v);
      else if (c === 'jobs') out.set(k, v ? { shelf: v.shelf, row: v.row, note: v.note ?? '', pics: v.pics ?? [], i: v.items.map(x => pack('jobItem', x)), on: v.at, who: v.by, gone: false } : { shelf: '', row: 1, note: '', pics: [], i: [], on: 0, who: '', gone: true });
      else if (c === 'sales') out.set(k, { l: v?.l ?? [] });
    }
    if (patch.shop) out.set('shop/main', { name: patch.shop[1].name, shelves: patch.shop[1].shelves.map(s => pack('shelf', s)) });
    return out;
  }
}
const strip = d => { if (!d) return d; const { rev, by, at, log, ...x } = d; return x; };
const sameList = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
export const saleLine = s => { const [at, titleId, n, price] = s.split('|'); return { at: +at, titleId, n: +n, ...(price ? { price: +price } : {}) }; };
