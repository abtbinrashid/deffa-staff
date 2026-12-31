// Two drawings: where the shelf stands in the shop, and which row of it.
import { app, h, svg, W, pref } from './dom.js';
import { cloth, size } from './spine.js';
const ROOM = { x0: -9.25, x1: 2.4, z1: 6.2 }, K = 26;
const X = x => (x + 11.1) * K + 8, Z = z => z * K + 20;
const D = .32;
export function spots(shelves) { // rectangle of each shelf on the plan, and the point in front of it
  const out = new Map();
  for (const s of shelves) {
    if (!Number.isFinite(s.x0) || !Number.isFinite(s.x1)) continue;
    const a = Math.min(s.x0, s.x1), b = Math.max(s.x0, s.x1), m = (a + b) / 2;
    if (s.wall === 'a') out.set(String(s.id), { x: X(a), y: Z(-D), w: (b - a) * K, h: D * K, px: X(m), py: Z(.55), way: 'a' });
    else if (s.wall === 'c') out.set(String(s.id), { x: X(a), y: Z(5.88), w: (b - a) * K, h: D * K, px: X(m), py: Z(5.35), way: 'c' });
    else if (s.wall === 'd') out.set(String(s.id), { x: X(a), y: Z(3.75), w: (b - a) * K, h: D * K, px: X(m), py: Z(4.6), way: 'd' }); // right side of the reading corner, facing 'c'
    else if (s.wall === 'e') out.set(String(s.id), { x: X(-11.05), y: Z(a), w: D * K, h: (b - a) * K, px: X(-10.2), py: Z(m), way: 'e' });
  }
  return out;
}
/** Floor plan; `lit` = shelf id. The dotted woven line is the way from the counter (or the door). */
export function plan(shelves, lit, { label } = {}) {
  const at = spots(shelves), L = at.get(String(lit)), w = W();
  if (lit != null && !L || !at.size) return null;
  const from = pref('from') === 'door' ? 'door' : 'counter';
  let way = '';
  if (L) {
    const S = from === 'door' ? [X(-8.7), Z(2.05)] : [X(.15), Z(1.15)];
    const lane = L.way === 'a' ? .85 : L.way === 'c' ? 5.0 : L.way === 'd' ? 5.1 : 4.9;
    const pts = [S, [S[0], Z(lane)], [L.px, Z(lane)], [L.px, L.py]], len = []; let sum = 0;
    for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); len.push(d); sum += d; }
    const step = 9; for (let g = 2; g < sum - 3; g += step) { let r = g, i = 0; while (r > len[i]) r -= len[i++]; const [p, q] = [pts[i], pts[i + 1]], f = len[i] ? r / len[i] : 0, x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f; way += `M${x.toFixed(1)} ${(y - 2.6).toFixed(1)}l2.6 2.6-2.6 2.6-2.6-2.6z`; }
  }
  const box = [...at].map(([id, r]) => { const on = id === String(lit), s = shelves.find(q => String(q.id) === id), tx = r.x + r.w / 2, ty = r.y + r.h / 2;
    return `<rect x="${r.x.toFixed(1)}" y="${r.y.toFixed(1)}" width="${(r.w - 1.5).toFixed(1)}" height="${r.h.toFixed(1)}" class="${on ? 'on' : s.state === 'empty' ? 'em' : ''}"/>` + (lit == null ? `<text class="no" x="${(r.way === 'e' ? r.x + r.w + 10 : s.x1 <= -9 ? tx + 14 : tx).toFixed(1)}" y="${(r.way === 'a' || r.way === 'd' ? r.y + r.h + (r.way === 'd' ? 17 : 21) : r.way === 'c' ? r.y - 9 : ty + 5).toFixed(1)}">${/^\d+$/.test(s.label) ? +s.label : ''}</text>` : ''); }).join('');
  const num = L ? (() => { const s = shelves.find(q => String(q.id) === String(lit)), up = L.way === 'a' || L.way === 'd', cx = L.way === 'e' ? L.x + 34 : L.px, cy = up ? L.y + 34 : L.way === 'c' ? L.y - 25 : L.py; return `<g class="flag"><path d="M${cx} ${cy - 22}l22 22-22 22-22-22z"/><text x="${cx}" y="${cy + 8}">${Number(s.label) ? +s.label : ''}</text></g>`; })() : '';
  const e = svg(`<svg class="plan" viewBox="0 0 ${Math.ceil(X(ROOM.x1) + 8)} ${Math.ceil(Z(ROOM.z1) + 8)}" role="img">
  <path class="floor" d="M${X(-9.25)} ${Z(-D)}H${X(2.4)}V${Z(6.2)}H${X(-11.1)}V${Z(3.75)}H${X(-9.25)}z"/>
  <path class="wall" d="M${X(-9.25)} ${Z(2.55)}V${Z(3.75)}H${X(-11.1)}V${Z(6.2)}H${X(2.4)}V${Z(-D)}H${X(-9.25)}V${Z(1.6)}"/>
  <path class="counter" d="M${X(.5)} ${Z(5.6)}V${Z(1.9)}Q${X(.55)} ${Z(1.55)} ${X(1.1)} ${Z(1.6)}V${Z(5.6)}z"/>
  <path class="table" d="M${X(-7)} ${Z(3.1)}h${2.4 * K}v${.9 * K}h${-2.4 * K}zM${X(-6.2)} ${Z(1.5)}h${1.5 * K}v${.55 * K}h${-1.5 * K}zM${X(-2.9)} ${Z(1.5)}h${1.4 * K}v${.55 * K}h${-1.4 * K}z"/>
  ${box}<path class="way" d="${way}"/>${num}
  <text class="nm" x="${X(1.6)}" y="${Z(3.6)}" transform="rotate(90 ${X(1.6)} ${Z(3.6)})">${w.mapCounter}</text><text class="nm" x="${X(-9.75)}" y="${Z(2.05)}" transform="rotate(-90 ${X(-9.75)} ${Z(2.05)})">${w.mapDoor}</text></svg>`);
  e.setAttribute('aria-label', label || w.mapLabel(lit)); return e;
}
/** The shelf from the front: rows from the top, the row lit, the book's place marked. */
export function elevation(shelf, row, frac, w = 120, ht = 168) {
  const n = Math.max(1, shelf.rows || 6), rh = (ht - 10) / n; let s = '';
  for (let r = 1; r <= n; r++) {
    const y = 5 + (r - 1) * rh, on = r === row, its = app.snap.rows[`${shelf.id}-${r}`] || [];
    if (on) s += `<rect x="5" y="${y}" width="${w - 10}" height="${rh}" class="lit"/>`;
    s += bars(its, w - 5, y + rh - 3, w - 10, rh - 5, on);
    s += `<path class="board" d="M5 ${(y + rh - 1.5).toFixed(1)}H${w - 5}"/>`;
    if (on) { const x = w - 5 - frac * (w - 10); s += `<path class="here" d="M${x.toFixed(1)} ${(y - 1).toFixed(1)}l-7-9h14z"/>`; }
  }
  const e = svg(`<svg class="elev" viewBox="0 -8 ${w} ${ht + 8}" role="img">${s}<rect class="case" x="2.5" y="2.5" width="${w - 5}" height="${ht - 5}"/></svg>`);
  e.setAttribute('aria-label', W().elevLabel(shelf.label ?? shelf.id, row)); return e;
}
/** Books of a row as thin bars, right to left, in their own colours. */
export function bars(items, right, base, width, high, strong = true) {
  let total = 0; const T = app.snap.titles, list = items.map(i => { const b = T.get(i.t), z = size(b), w = z.w * i.n; total += w; return [cloth(b), w, z.h]; });
  const k = Math.min(width / Math.max(total, 1), width / 60); let x = right, s = '', run = '';
  for (const [c, w, t] of list) { const q = w * k, hh = Math.min(1, t / 26) * high; x -= q; run += `<path fill="${c}" d="M${x.toFixed(1)} ${(base - hh).toFixed(1)}h${Math.max(.6, q - .4).toFixed(1)}v${hh.toFixed(1)}h-${Math.max(.6, q - .4).toFixed(1)}z"/>`; }
  s = `<g opacity="${strong ? 1 : .45}">${run}</g>`; return s;
}
export const miniCase = (shelf, w = 104, ht = 150) => {
  const n = Math.max(1, shelf.rows || 6), rh = (ht - 8) / n; let s = '';
  for (let r = 1; r <= n; r++) { const y = 4 + (r - 1) * rh; s += bars(app.snap.rows[`${shelf.id}-${r}`] || [], w - 4, y + rh - 2, w - 8, rh - 4) + `<path class="board" d="M4 ${(y + rh - 1).toFixed(1)}H${w - 4}"/>`; }
  return svg(`<svg class="elev" viewBox="0 0 ${w} ${ht}" aria-hidden="true">${s}<rect class="case" x="2" y="2" width="${w - 4}" height="${ht - 4}"/></svg>`);
};
