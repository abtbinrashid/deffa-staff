// The shop itself: whole from the middle, or one bookcase straight from the front. Everything else in the app leads here.
// The picture is made once and kept while other screens are open; the books always come from the store's latest list.
import { app, W, h, fill, t, btn, iconBtn, icon, act, title, toast } from './dom.js';
import { alt, cloth, face, size } from './spine.js';
import { bookSheet, shelfBooks } from './shelves.js';
import { places, openBook, sayPlace, hearNow } from './find.js';
import { canSay } from './voice.js';
import { SIGNS } from '../core/layout.js';
import { PLACES } from '../shop3d/data.js';
import { createSide, moveOf, nextMove, didMove } from './side.js';

let V = null, making = null; // one window into the shop for as long as the page is open
const toRow = r => +r === 0 ? 11 : +r, toBoard = r => +r === 11 ? 0 : +r; // the top board is 0 in the drawing, 11 in the list
const shelfOf = k => app.snap?.shelves.find(s => +s.id === +k) ?? null, name = k => shelfOf(k)?.section || SIGNS[k - 1] || W().shelfN(k);
const whole = k => name(k).split('، الجهة')[0]; // a table by its name, without the side
export const forget = () => { if (!V) return; V.scene?.clear(); V.sig = ''; V.at = V.item = V.ids = null; };

function build() {
  const canvas = h('canvas', { tabindex: 0 }), over = h('div', { class: 'over3' }), v = { menu: false, sig: '', ids: null, at: null, item: null };
  const beside = side => { const b = h('button', { type: 'button', class: 'beside ' + side, hidden: true, onclick: () => go(+b.dataset.k) }, h('i'), h('span')); return b; };
  v.left = beside('left'); v.right = beside('right'); v.cases = h('div', { class: 'cases3', role: 'menu', hidden: true });
  v.mid = h('button', { type: 'button', class: 'mid', onclick: () => app.go('#/shop') }); v.pick = h('button', { type: 'button', class: 'pick', 'aria-haspopup': 'true', onclick: () => menu(!v.menu) }, h('span'), h('i'));
  v.input = h('input', { type: 'search', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' }); v.hits = h('ul', { hidden: true }); v.mic = h('button', { type: 'button', class: 'ib', onclick: () => { hearNow(); app.go('#/find'); } }, icon('mic')); v.list = h('a', { class: 'ib', href: '#/shelves' }, icon('more'));
  v.card = h('section', { class: 'card3', hidden: true, 'aria-live': 'polite' }); v.cover = h('div', { class: 'cover3' }, h('p', { class: 'wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('span')));
  v.tools = h('div', { class: 'tools3' }, h('div', { class: 'find3' }, icon('find', 20), v.input, v.mic, v.hits), h('div', { class: 'where3' }, h('div', { class: 'seg3' }, v.mid, v.pick, v.list), v.cases));
  v.el = h('div', { class: 'shop3' }, canvas, over, v.left, v.right, v.tools, v.cover); v.side = createSide({ name, pick: (id, tid) => toBook(id, tid), leave: () => wide.matches && go(V.at) }); v.wrap = h('div', { class: 'shopw' }, v.side.el, v.el); v.canvas = canvas; v.over = over;
  const found = () => v.input.value.trim() ? app.store.search(v.input.value).filter(x => x.title).slice(0, 12) : [];
  const search = () => { const w = W(), r = found(); v.hits.hidden = !v.input.value.trim(); fill(v.hits, r.length ? r.map(x => { const p = places(x.title.id)[0]; return h('li', null, h('button', { type: 'button', onclick: () => pick(x.title.id) }, t(alt(x.title), 'ti'), h('small', null, p ? `${name(p.shelf)} · ${w.rowN(p.row)}` : w.noPlace))); }) : h('li', null, h('p', null, w.noFound), h('button', { type: 'button', class: 'addit', onclick: () => { const q = v.input.value.trim(); pick(); app.add({ title: q }); } }, icon('plus', 20), w.addIt))); };
  const pick = id => { v.input.value = ''; v.hits.hidden = true; v.input.blur(); if (id) openBook(id); };
  v.input.addEventListener('input', search); v.input.addEventListener('focus', search);
  v.input.addEventListener('keydown', e => { if (e.key === 'Enter') { const r = found(); if (r.length) pick(r[0].title.id); } else if (e.key === 'Escape') pick(); else if (e.key === 'ArrowDown') { e.preventDefault(); v.hits.querySelector('button')?.focus(); } });
  v.hits.addEventListener('keydown', e => { const b = [...v.hits.querySelectorAll('button')], i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); (b[i + (e.key === 'ArrowDown' ? 1 : -1)] || v.input).focus(); } else if (e.key === 'Escape') pick(); });
  v.el.addEventListener('pointerdown', e => { if (v.menu && !v.cases.contains(e.target) && !v.pick.contains(e.target)) menu(false); if (!v.hits.hidden && !v.tools.contains(e.target)) { v.hits.hidden = true; v.input.blur(); } }, true);
  document.addEventListener('keydown', e => {
    if (!v.el.isConnected || document.querySelector('dialog[open]') || e.target.matches?.('input,textarea,select')) return;
    if (e.key === 'Escape') { if (v.menu) { menu(false); v.pick.focus(); } else if (v.item !== null) go(v.at); else if (v.at) app.go('#/shop'); }
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !v.menu) { e.preventDefault(); if (v.at) (e.key === 'ArrowLeft' ? v.left : v.right).click(); else v.scene?.turn(e.key === 'ArrowLeft' ? .35 : -.35); }
  });
  const seat = () => { (wide.matches ? v.side.slot : v.el).append(v.card); fit(); }; seat(); wide.addEventListener('change', seat); new ResizeObserver(() => fit()).observe(v.el); // beside the shop on a big screen, under it on a phone
  return v;
}
const wide = matchMedia('(min-width:900px)'); // the same width as the style sheet
const toBook = (id, tid) => { const to = `#/shop/book/${encodeURIComponent(tid)}/${id}`; if (location.hash === to) V.scene?.select(id, script(id)); else app[V.item === null ? 'go' : 'swap'](to); };
/** The two books it will really stand between, on its new shelf: right, left. */
const between = m => { const v = (app.snap.rows[`${m.to.shelf}-${m.to.row}`] || []).filter(x => x.id !== m.id), i = m.to.afterItem === null ? 0 : v.findIndex(x => x.id === m.to.afterItem) + 1; return [v[i - 1] ?? null, v[i] ?? null]; };
const spines = m => { const w = W(), [r, l] = between(m), one = (i, c, none) => h('figure', { class: c }, i ? face(title(i.t), 92, { min: 15 }) : '', h('figcaption', null, i ? t(alt(title(i.t))) : none)); return h('div', { class: 'nb3' }, one(r, 'r', w.atStart), one({ t: m.t }, 'nbme', ''), one(l, 'l', w.atEnd)); };
/** What the drawing acts out for a book that has to move. */
const script = id => { const m = moveOf(id), s = x => { const q = x.length > 24 ? x.slice(0, 23) + '…' : x; return q; }; return m && { b: +m.to.shelf, row: toBoard(m.to.row), after: m.to.afterItem ?? null, room: (m.room || []).map(r => ({ from: toBoard(r.from), to: toBoard(r.to), ids: r.ids })), say: W().side.between(...between(m).map(i => s(i ? alt(title(i.t)) : ''))) }; };
/** From bookcase to bookcase without filling the way back with every step. */
const go = k => app[V.at ? 'swap' : 'go']('#/shop/' + k);
function menu(on) {
  const w = W(); V.menu = on; V.cases.hidden = !on; V.pick.setAttribute('aria-expanded', String(on)); if (!on) return;
  fill(V.cases, Object.values(PLACES).filter(p => !p.side).map(p => p.id).map(k => { const s = shelfOf(k), n = app.snap.shelves.reduce((m, q) => m + (+q.id === k || PLACES[q.id]?.display === k ? shelfBooks(q) : 0), 0); return h('button', { type: 'button', role: 'menuitem', 'aria-current': String(k === V.at || !!V.at && PLACES[V.at]?.display === k), onclick: () => { menu(false); go(k); } }, h('b', null, k > 20 ? '◆' : s?.label ?? k), h('span', null, whole(k)), h('small', null, n ? w.books(n) : w.empty)); }));
  V.cases.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
}
const fit = () => { if (!V?.scene || !V.el.isConnected) return; const phone = !wide.matches, card = V.card.hidden || wide.matches ? 0 : V.card.offsetHeight; V.scene.resize({ t: V.tools.offsetHeight + 16, b: phone ? card ? card + 8 : V.at ? 66 : 8 : V.at ? 14 : 8 }); };

const tOf = id => { for (const k in app.snap.rows) { const i = app.snap.rows[k].find(x => x.id === id); if (i) return i.t; } return ''; };
const find = id => { for (const k in app.snap.rows) { const v = app.snap.rows[k], i = v.findIndex(x => x.id === id); if (i >= 0) { const c = k.lastIndexOf('-'); return { item: v[i], s: k.slice(0, c), r: +k.slice(c + 1), from: v.slice(0, i).reduce((n, x) => n + x.n, 0) + 1 }; } } return null; };
const open3d = () => V.scene ? Promise.resolve() : making ??= (async () => {
  const v = V, [{ createScene, RING }] = await Promise.all([import('../shop3d/scene.js'), document.fonts.load('700 20px "D Head"', 'ضفة').catch(() => {}), document.fonts.load('700 20px "D Latin"', 'deffa').catch(() => {})]); v.ring = RING;
  v.scene = createScene({ canvas: v.canvas, over: v.over, picture: id => app.store.pic(id), pack: app.store.spines, onCase: k => go(k), onStore: b => app.go(`#/shelf/${b}/12`), onShown: () => v.cover.classList.add('off'),
    onBook: (id, b) => id === null ? go(b) : app[v.item === null ? 'go' : 'swap'](`#/shop/book/${encodeURIComponent(tOf(id))}/${id}`),
    onAdd: (b, r) => shelfOf(b) ? app.add({ shelf: String(b), row: toRow(r) }) : toast(W().err.unknown, { bad: 1 }) }); // the same add as everywhere, bookcase and shelf already known
})().finally(() => { making = null; });

/** The store's list as the drawing wants it: which book stands on which board, and what its spine looks like. */
function books() {
  const S = app.snap, current = {}, groups = [], names = new Map();
  for (const key in S.rows) {
    const c = key.lastIndexOf('-'), b = +key.slice(0, c), r = +key.slice(c + 1); if (!PLACES[b] || !S.rows[key].length) continue; (current[b] ??= {})[toBoard(r)] = S.rows[key].map(x => x.id);
    for (const x of S.rows[key]) { const T = title(x.t) || { id: x.t, t: '' }, z = size(T); names.set(x.id, alt(T)); groups.push({ gid: x.id, added: true, b, n: x.n, t: T.t || '', a: T.a || '', look: [{ w: x.w || z.w, h: Math.min(28, Math.max(12, z.h)), c: cloth(T), ...(T.pic ? { img: T.pic } : {}) }] }); }
  }
  return { current, groups, names };
}
function feed() {
  const { current, groups, names } = books(), sig = JSON.stringify([current, groups]); if (sig === V.sig) return; V.sig = sig; V.scene.setState({ current, groups }, g => names.get(g) ?? '');
  const now = new Map(); for (const b in current) for (const r in current[b]) for (const i of current[b][r]) now.set(i, b + '-' + r);
  if (V.ids && V.at) { const fresh = [...now].filter(([i, k]) => V.ids.get(i) !== k && k.startsWith(V.at + '-')).map(([i]) => i); if (fresh.length && fresh.length < 41) V.scene.flash(fresh); } V.ids = now;
}
function chrome() {
  const w = W(), x = w.s3, k = V.at, says = (e, l) => { e.title = l; e.setAttribute('aria-label', l); }; V.el.dir = w.dir; V.canvas.setAttribute('aria-label', x.label); V.canvas.setAttribute('role', 'img'); V.input.placeholder = x.find; V.input.setAttribute('aria-label', x.find); says(V.mic, w.tapSay); says(V.list, x.list);
  V.cover.querySelector('span').textContent = x.opening; V.mid.textContent = x.middle; V.mid.setAttribute('aria-pressed', String(!k)); V.pick.setAttribute('aria-pressed', String(!!k)); V.pick.firstChild.textContent = V.pick.title = k ? name(k) : x.pick;
  const table = PLACES[k]?.pitch ? k - PLACES[k].side : 0, ring = table ? [3, 2, 1, 0].map(i => table + i) : V.ring ?? [], at = ring.indexOf(k); for (const [el, d, say] of [[V.left, 1, x.left], [V.right, -1, x.right]]) { el.hidden = at < 0; if (at >= 0) { const n = ring[(at + d + ring.length) % ring.length]; el.dataset.k = n; el.classList.toggle('turn', !!table); el.lastChild.textContent = table ? x.turn : name(n); el.setAttribute('aria-label', say(name(n))); } }
  V.el.classList.toggle('with', V.item !== null);
  if (!V.scene) return; const sig = JSON.stringify([app.lang, app.snap.shelves.map(s => [s.id, s.label, s.section, shelfBooks(s)])]); if (sig === V.signs) return; V.signs = sig;
  V.scene.setSigns(b => { const n = app.snap.shelves.reduce((m, s) => m + (+s.id === b || PLACES[s.id]?.display === b ? shelfBooks(s) : 0), 0); return { name: whole(b), sub: n ? w.books(n) : w.empty }; }); V.scene.setWords({ add: w.addHere, store: x.inStore, row: (b, r) => w.place(shelfOf(b)?.label ?? b, toRow(r)) });
}
function card() {
  const w = W(), f = V.item !== null && find(V.item), b = f && title(f.item.t), mv = b && moveOf(V.item); V.side.draw(V.item); V.card.hidden = !b; if (!b) { V.cardSig = ''; return; }
  const lost = app.snap.missing.find(m => m.id === f.item.id), sig = JSON.stringify([app.lang, f, b, lost?.id, name(f.s), mv && [mv.to, mv.after, mv.room]]); if (sig === V.cardSig) return; V.cardSig = sig; const id = f.item.id;
  fill(V.card, h('div', { class: 'in3' }, iconBtn(w.close, 'x', () => go(V.at), 'x3'), h('h2', null, t(alt(b))), b.a && h('p', { class: 'sub' }, t(b.a)),
    h('p', { class: 'at3' }, h('b', null, name(f.s), +f.s < 21 && `، ${w.shelfN(f.s)}`), h('span', null, w.rowN(f.r) + (f.r === 12 ? '' : ` · ${w.s3.nth(f.from, f.from + f.item.n - 1)}`)), h('span', null, w.copies(f.item.n)), lost && h('span', { class: 'am' }, w.isMissing)),
    mv ? [h('p', { class: 'way3' }, V.side.way(mv)), spines(mv), (mv.room || []).map(x => h('p', { class: 'room' }, w.work.room(x.n, x.from, x.to))), h('div', { class: 'acts' }, btn(w.work.did, 'main', e => done(mv, e.currentTarget), 'check'), btn(w.side.again, 'sec', () => toBook(id, b.id)), app.snap.moves.length > 1 && btn(w.side.next, 'sec', () => { const n = nextMove(id); toBook(n.id, n.t); }), btn(w.s3.more, 'sec', () => { const n = find(id); if (n) bookSheet(n.item, n.s, n.r); }))] :
    h('div', { class: 'acts' }, btn(w.took, 'main', e => act(() => app.store.sell(b.id, 1, { itemId: id }), w.tookDone(alt(b)), e.currentTarget)), lost ? btn(w.work.foundIt, 'sec', e => act(() => app.store.found(lost.id), w.work.foundDone, e.currentTarget)) : btn(w.notHere, 'sec', e => act(() => app.store.markMissing(id), w.notHereDone(alt(b)), e.currentTarget)), btn(w.s3.more, 'sec', () => { const n = find(id); if (n) bookSheet(n.item, n.s, n.r); })),
    h('div', { class: 'links3' }, canSay && btn(w.hear, 'link', () => sayPlace(b.id), 'say'), h('a', { class: 'link', href: '#/book/' + encodeURIComponent(b.id) }, h('span', null, w.s3.map)))));
}

/** One step done: straight on to the next book. */
async function done(m, el) { const n = nextMove(m.id); if (await didMove(m, el) && V.item === m.id) { if (n && n.id !== m.id) toBook(n.id, n.t); else go(V.at); } }

/** #/shop, #/shop/<bookcase>, #/shop/book/<title>[/<which one of its places>] */
export function shopScreen(root, a, b, c) {
  V ??= build(); let gone = false, k = null, item = null; const away = to => { queueMicrotask(() => app.swap(to)); return { draw() {} }; };
  if (a === 'book') { const all = Object.values(app.snap.rows).flat(), i = all.find(x => c && x.id === c) ?? all.find(x => x.id === places(b)[0]?.item) ?? all.find(x => x.t === b), f = i && find(i.id); if (!f || !PLACES[f.s]) return away(b ? '#/book/' + encodeURIComponent(b) : '#/shop'); item = f.item.id; k = +f.s; }
  else if (PLACES[a]) k = +a; else if (a) return away('#/shop');
  V.at = k; V.item = item; menu(false); V.hits.hidden = true; if (V.wrap.parentNode !== root) fill(root, V.wrap); if (item !== null) V.side.follow(item); chrome(); card(); V.side.reveal();
  const show = () => { if (gone) return; chrome(); feed(); fit(); if (item !== null) V.scene.select(item, script(item)); else V.scene.setView(k); };
  if (V.scene) show(); else open3d().then(show, e => { console.error(e); if (!gone) { V = null; app.no3d = true; app.swap('#/shelves'); } });
  return {
    draw() { if (gone || !V?.scene) return; if (V.item !== null) { const f = find(V.item); if (!f) return app.swap('#/shop/' + V.at); if (+f.s !== V.at) { V.at = +f.s; feed(); chrome(); card(); V.scene.select(V.item); return fit(); } } feed(); chrome(); card(); fit(); if (V.menu) menu(true); },
    leave() { gone = true; menu(false); },
  };
}
