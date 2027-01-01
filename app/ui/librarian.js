// The librarian: one box that knows every book and its place. It answers, shows books in the shop, and prepares changes.
// Nothing in the shop changes by itself: every change is a card with a button, and every change has undo.
import { app, W, h, fill, t, btn, iconBtn, icon, field, val, act, title, toast, shelfName, sectionOf, closeAll, why, codeOf } from './dom.js';
import { alt, face } from './spine.js';
import { places, openBook } from './find.js';
import { landed } from './add.js';
import { lightBooks } from './shop.js';
import { listen, canHear } from './voice.js';
import { rowsFor, shelfBooks, editSheet } from './shelves.js';
import { aboutBook } from './about.js';
import { isPick, withPick } from '../core/topics.js';

let P = null, talk = [], turn = 0; // the small screen, what was said (this page only), and which question is the latest
const phone = matchMedia('(max-width:899px)');
export const forget = () => { P?.remove(); P = null; talk = []; turn++; };
export function openLibrarian(q = '') {
  closeAll(); if (!P?.isConnected || P.lang_ !== app.lang) { P?.remove(); P = build(); document.body.append(P); }
  P.hidden = false; if (q) P.ask(q); else P.box.focus();
}
const shut = () => { P.hidden = true; P.quiet(); };

function build() {
  const w = W(), l = w.lib, log = h('div', { class: 'liblog', 'aria-live': 'polite' }), box = h('textarea', { rows: 1, maxlength: 400, placeholder: l.ask, 'aria-label': l.ask, dir: 'auto' });
  let stop = null; const mic = canHear && iconBtn(w.tapSay, 'mic', () => stop ? stop() : hear(), 'libmic');
  const el = h('section', { class: 'lib', role: 'dialog', 'aria-label': l.title, dir: w.dir }, h('header', null, icon('bulb', 26), h('h2', null, l.title), iconBtn(w.close, 'x', shut)), log,
    h('form', { onsubmit: e => { e.preventDefault(); ask(box.value); } }, box, mic, h('button', { class: 'main', 'aria-label': l.send }, icon('back', 24))));
  el.lang_ = app.lang; el.box = box; el.ask = ask; el.quiet = () => { stop?.(); };
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(box.value); } });
  el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') shut(); });
  const put = (...x) => { const d = h('div', { class: 'libsay' }, ...x); log.append(d); log.scrollTop = log.scrollHeight; return d; };
  const first = () => put(h('p', null, l.hello), h('div', { class: 'tchips' }, [[l.add, () => card({ action: 'add', books: [] })], ...l.tries.map(x => [x, () => ask(x)])].map(([x, go]) => h('button', { type: 'button', class: 'tchip', onclick: go }, x))), h('small', null, l.note));
  function hear() { mic.classList.add('on'); stop = listen(e => { if (e.state === 'words') box.value = e.text; if (e.state === 'end' || e.state === 'no') { stop = null; mic.classList.remove('on'); } if (e.state === 'no' && e.why) toast(w[e.why], { bad: 1 }); if (e.state === 'end') ask(e.text); }); }

  async function ask(text) {
    text = text.trim(); if (!text) return box.focus(); box.value = ''; const me = ++turn; log.append(h('p', { class: 'libme' }, t(text)));
    const r = app.store.search(text, { guess: false }).filter(x => x.title)[0]; if (r && r.score >= .95 && r.why !== 'author' && !l.verbs.test(text)) { put(h('p', null, l.here), books([r.title.id])); return show(r.title.id); } // a plain title needs no question
    const wait = put(h('p', { class: 'wait' }, h('i', { 'aria-hidden': 'true' }), h('span', null, l.thinking)));
    try {
      const list = catalogue(), a = await (await import('../capture/ai.js')).ask('librarian', { q: text, talk: talk.slice(-6), books: list.lines, shelves: app.snap.shelves.map(s => ({ id: s.id, name: s.section || s.label, rows: rowsFor(s) })), today: { moves: app.snap.moves.length, requests: app.snap.requests.filter(x => x.state !== 'told').length, missing: app.snap.missing.length, unclear: app.snap.unclear?.length ?? 0 } });
      if (me !== turn || !el.isConnected) return wait.remove(); a.books = a.books.map(i => list.ids[i]).filter(i => title(i)); talk.push({ who: 'staff', text }, { who: 'you', text: a.say });
      wait.remove(); card(a);
    } catch (e) { wait.remove(); if (me !== turn) return; const c = e?.code, near = app.store.search(text).filter(x => x.title).slice(0, 5).map(x => x.title.id); put(h('p', { class: 'am' }, w.err[c] || (c === 'none' ? l.off : w.err.unknown)), near.length > 0 && h('p', null, l.near), near.length > 0 && books(near)); }
  }
  /** An answer, and under it what can be done with it. */
  function card(a) {
    const say = a.say && h('p', null, t(a.say)), b = a.books, one = b[0];
    if (a.action === 'add') return put(say, addCard(a));
    if (a.action === 'request') return put(say, btn(w.req.add, 'main', () => app.request({ title: a.title || alt(title(one)) }), 'plus'));
    if (a.action === 'about' && one) { put(say, books([one])); if (phone.matches) shut(); return aboutBook(one); }
    if (a.action === 'edit' && one) { const x = title(one); return put(say, books([one]), btn(w.editBook, 'main', () => editSheet({ ...x, unclear: false, t: a.title || x.t, a: a.author || x.a }), 'pen')); }
    if (a.action === 'star' && one) return put(say, b.slice(0, 6).map(id => { const x = title(id), on = isPick(x), c = h('div', { class: 'libcard' }, h('h3', null, t(alt(x))), btn(on ? w.topic.unpicked : w.topic.pick, 'main', async e => { const s = on ? w.topic.unpicked : w.topic.picked; if (await act(() => app.store.editTitle(id, { tp: withPick(x, !on) }), s, e.currentTarget)) finish(c, s); }, 'star')); return c; }));
    if (a.action === 'photo') return put(say, h('div', { class: 'acts' }, btn(w.oneBook, 'main', () => app.capture({ kind: 'one', ...at(a) }), 'cam'), btn(w.wholeRow, 'sec', () => app.capture({ kind: 'row', ...at(a) }), 'video')));
    if (a.action === 'open' && PAGES[a.page]) { put(say, btn(w.open, 'sec', () => leave(PAGES[a.page]), 'shelves')); return leave(PAGES[a.page]); }
    if (['move', 'sold', 'missing', 'archive', 'count'].includes(a.action) && one) return put(say, b.slice(0, 4).map(id => changeCard(a, id)));
    put(say, b.length > 0 && books(b)); if (b.length === 1 && a.action === 'show') show(one); else if (b.length > 1 && app.has3d()) { lightBooks(b); if (phone.matches && a.action === 'light') shut(); }
  }
  const leave = to => { if (phone.matches) shut(); app.go(to); }, show = id => { if (phone.matches) shut(); openBook(id); };
  const books = ids => h('ul', { class: 'libbooks' }, ids.slice(0, 24).map(id => { const b = title(id), p = places(id)[0]; return h('li', null, h('button', { type: 'button', onclick: () => show(id) }, h('span', { class: 'hs' }, face(b, 54, { min: 12 })), h('span', null, t(alt(b), 'ti'), h('small', null, [b.a, p ? `${sectionOf(p.shelf) || w.shelfN(shelfName(p.shelf))} · ${w.rowN(p.row)}` : w.noPlace].filter(Boolean).join(' · '))))); }));
  const shelfPick = (v, name) => h('label', { class: 'field' }, h('span', { class: 'fl' }, w.shelf), h('select', { name }, h('option', { value: '' }, l.pick), app.snap.shelves.map(s => h('option', { value: s.id, selected: String(s.id) === String(v) }, `${s.label} · ${s.section || ''}`))));
  /** The row is only asked where the alphabet does not decide it: an empty shelf, or the steps of a table. */
  const rowPick = (sel, v) => { const r = h('select', { name: 'row' }), f = h('label', { class: 'field' }, h('span', { class: 'fl' }, w.row), r), o = h('p', { class: 'sub' }, l.byOrder), draw = x => { const s = app.snap.shelves.find(q => String(q.id) === sel.value), free = s && (s.wall === 't' || !shelfBooks(s)); fill(r, free ? rowsFor(s).map(n => h('option', { value: n, selected: n === x }, w.rowN(n))) : h('option', { value: '' })); f.hidden = !free; o.hidden = free || !s; }; draw(v); sel.addEventListener('change', () => draw()); return h('div', null, f, o); };
  const counter = n => { const b = h('b', { class: 'num' }, n), set = v => { n = Math.max(1, Math.min(999, v)); b.textContent = n; }; return { el: h('div', { class: 'stepper' }, h('span', null, w.count), iconBtn(w.less, 'minus', () => set(n - 1), 'st'), b, iconBtn(w.plus1, 'plus', () => set(n + 1), 'st')), get n() { return n; } }; };
  const finish = (c, text) => fill(c, h('p', { class: 'libok' }, icon('check', 22), h('span', null, text)));
  function addCard(a) {
    const had = a.books[0] && title(a.books[0]), n = counter(a.copies || 1), sh = shelfPick(a.shelf || (had && places(had.id)[0]?.shelf), 'shelf'), err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: 'main' }, l.addIt);
    const f = h('form', { class: 'libcard', novalidate: true, onsubmit: async e => {
      e.preventDefault(); const v = val(f, 't'), s = f.elements.shelf.value, r = +f.elements.row.value; if (!v) { err.textContent = w.needTitle; return f.elements.t.focus(); } if (!s) { err.textContent = l.needShelf; return f.elements.shelf.focus(); } err.textContent = ''; go.disabled = true;
      const b = { title: v, author: val(f, 'a'), n: n.n, shelf: s, ...(r ? { row: r } : {}), titleId: had && v === had.t ? had.id : undefined };
      try { const r = await app.store.addBook(b); finish(f, l.added(v)); if (phone.matches) shut(); landed(b, r); } catch (x) { go.disabled = false; err.textContent = codeOf(x) === 'publisher' ? w.err.publisher : why(x); }
    } }, h('h3', null, l.add), field(w.title, { name: 't', value: a.title || had?.t || '', dir: 'auto', maxlength: 300 }), field(w.author, { name: 'a', value: a.author || had?.a || '', dir: 'auto', maxlength: 300 }, w.optional), h('div', { class: 'two' }, sh, rowPick(sh.querySelector('select'), a.row)), n.el, err, h('div', { class: 'acts' }, go, btn(l.photo, 'sec', () => app.capture({ kind: 'one', ...(f.elements.shelf.value ? { shelf: f.elements.shelf.value } : {}) }), 'cam')));
    return f;
  }
  function changeCard(a, id) {
    const b = title(id), L = places(id), box = h('div', { class: 'libcard' }, h('h3', null, t(alt(b)))); if (!L.length) { box.append(h('p', null, w.noPlace)); return box; }
    for (const p of L.slice(0, 4)) {
      const from = h('p', { class: 'sub' }, `${sectionOf(p.shelf) || ''} · ${w.place(shelfName(p.shelf), p.row)} · ${w.copies(p.n)}`), part = h('div', null, from), run = (f, said) => async e => { if (await act(f, said, e.currentTarget)) finish(part, said); };
      if (a.action === 'move') { const s = shelfPick(a.shelf, 'shelf'), sel = s.querySelector('select'), r = rowPick(sel, a.row); part.append(h('div', { class: 'two' }, s, r), btn(w.move, 'main', e => { if (!sel.value) return toast(l.needShelf, { bad: 1 }); const x = +r.querySelector('select').value; return run(() => app.store.move(p.item, { shelf: sel.value, ...(x ? { row: x } : {}) }), l.moved)(e); }, 'move')); }
      if (a.action === 'sold') { const n = counter(Math.min(a.copies || 1, p.n)); part.append(n.el, btn(w.sell, 'main', e => run(() => app.store.sell(id, Math.min(n.n, p.n), { itemId: p.item }), w.sellDone(alt(b)))(e), 'cash')); }
      if (a.action === 'count') { const n = counter(a.copies || p.n); part.append(n.el, btn(w.save, 'main', e => run(() => app.store.setCount(p.item, n.n), w.countDone)(e), 'check')); }
      if (a.action === 'missing') part.append(btn(w.notHere, 'main', run(() => app.store.markMissing(p.item), w.notHereDone(alt(b))), 'flag'));
      if (a.action === 'archive') part.append(btn(w.archiveIt, 'main', run(() => app.store.archive(p.item), w.archDone(alt(b))), 'box'));
      box.append(part);
    }
    return box;
  }
  first(); return el;
}
const at = a => a.shelf ? { shelf: a.shelf, ...(a.row ? { row: a.row } : {}) } : {};
const PAGES = { work: '#/work', moves: '#/work', requests: '#/work/requests', warehouse: '#/store', newbooks: '#/new', guide: '#/guide', shelves: '#/shelves', counter: '#/shop/42', subjects: '#/subjects', explore: '#/find', missing: '#/work/missing', unclear: '#/work/unclear', check: '#/work/check', archive: '#/work/archive', excel: '#/more/excel', cashier: '#/more/cashier', labels: '#/more/labels', history: '#/more/history', people: '#/more/people', settings: '#/more/settings', more: '#/more' };

/** The whole list in short lines: number|title|author|shelf.row:from-to ... No people, prices or notes. */
let made = null;
function catalogue() {
  const s = app.snap; if (made?.rows === s.rows && made.titles === s.raw.titles && made.missing === s.missing) return made.out; const ids = [], lines = [], lost = new Set(s.missing.map(m => m.t)), where = new Map();
  for (const k in s.rows) { const c = k.lastIndexOf('-'); let n = 1; for (const x of s.rows[k]) { if (!where.has(x.t)) where.set(x.t, []); where.get(x.t).push(`${k.slice(0, c)}.${k.slice(c + 1)}:${n}-${n + x.n - 1}`); n += x.n; } }
  const cut = (x, n) => String(x ?? '').replace(/[|\n]/g, ' ').slice(0, n); for (const b of s.raw.titles.values()) { if (!where.has(b.id) && !lost.has(b.id)) continue; lines.push(`${ids.length}|${cut(b.t, 90)}|${cut(b.a, 50)}|${(where.get(b.id) ?? []).join(' ')}${lost.has(b.id) ? ' missing' : ''}`); ids.push(b.id); }
  made = { rows: s.rows, titles: s.raw.titles, missing: s.missing, out: { ids, lines } }; return made.out;
}
