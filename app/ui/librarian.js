// The librarian: one box that knows every book and its place. It answers, shows books in the shop, and prepares changes.
// Nothing in the shop changes by itself: every change is a card with a button, and every change has undo.
import { app, W, h, fill, t, btn, iconBtn, icon, field, val, act, title, toast, calm, shelfName, sectionOf, closeAll, why, codeOf } from './dom.js';
import { alt, face } from './spine.js';
import { places, openBook } from './find.js';
import { landed } from './add.js';
import { lightBooks, openTopic } from './shop.js';
import { listen, canHear } from './voice.js';
import { rowsFor, shelfBooks, editSheet } from './shelves.js';
import { piles } from './work.js';
import { CONTROLS, pointAt, plainWish } from './hands.js';
import { aboutBook } from './about.js';
import { TOPICS, topicsOf, about, isPick, withPick } from '../core/topics.js';
import { named, wanted } from '../core/norm.js';

let P = null, sought = null, before = [], talk = [], turn = 0, running = null; // the small screen, what was said (this page only), and which question is the latest
const phone = matchMedia('(max-width:899px)');
export const forget = () => { P?.remove(); P = null; talk = []; before = []; sought = null; running = null; turn++; };
export function openLibrarian(q = '') {
  closeAll(); if (!P?.isConnected || P.lang_ !== app.lang) { P?.remove(); P = build(); document.body.append(P); }
  P.hidden = false; P.classList.remove('tucked'); if (q) P.ask(q); else P.box.focus();
}
const shut = () => { P.hidden = true; P.quiet(); };

function build() {
  const w = W(), l = w.lib, log = h('div', { class: 'liblog', 'aria-live': 'polite' }), box = h('textarea', { rows: 1, maxlength: 400, placeholder: l.ask, 'aria-label': l.ask, dir: 'auto' });
  let stop = null; const mic = canHear && iconBtn(w.tapSay, 'mic', () => stop ? stop() : hear(), 'libmic');
  const el = h('section', { class: 'lib', role: 'dialog', 'aria-label': l.title, dir: w.dir }, h('header', { onclick: e => { if (!e.target.closest('button')) el.classList.remove('tucked'); } }, icon('bulb', 26), h('h2', null, l.title), iconBtn(l.wider, 'more', () => el.classList.remove('tucked'), 'libup'), iconBtn(w.close, 'x', shut)), log,
    h('form', { onsubmit: e => { e.preventDefault(); ask(box.value); } }, box, mic, h('button', { class: 'main', 'aria-label': l.send }, icon('back', 24))));
  el.lang_ = app.lang; el.box = box; el.ask = ask; el.quiet = () => { stop?.(); };
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(box.value); } });
  el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') shut(); });
  const put = (...x) => { const d = h('div', { class: 'libsay' }, ...x); log.append(d); log.scrollTop = log.scrollHeight; return d; };
  const first = () => put(h('p', null, l.hello), h('div', { class: 'tchips' }, [[l.add, () => card({ action: 'add', books: [] })], ...l.tries.map(x => [x, () => ask(x)])].map(([x, go]) => h('button', { type: 'button', class: 'tchip', onclick: go }, x))), h('small', null, l.note));
  function hear() { mic.classList.add('on'); stop = listen(e => { if (e.state === 'words') box.value = e.text; if (e.state === 'end' || e.state === 'no') { stop = null; mic.classList.remove('on'); } if (e.state === 'no' && e.why) toast(w[e.why], { bad: 1 }); if (e.state === 'end') ask(e.text); }); }

  async function ask(text) {
    text = text.trim(); if (!text) return box.focus(); box.value = ''; if (running?.text === text) return; running?.scan.stop(); running = null; // the same question twice is one question; a new one ends the old search
    const me = ++turn; log.append(h('p', { class: 'libme' }, t(text)));
    const subj = /^(كتب|الكتب|books)\s/i.test(text) && about(text, app.snap.raw.titles); if (subj && subj.list.length && !subj.rest.length && !subj.wide) return card({ say: '', books: [], action: 'subject', title: text });
    const r = app.store.search(text, { guess: false }).filter(x => x.title)[0]; if (r && r.score >= .95 && r.why !== 'author' && !l.verbs.test(text) && !/(^|\s)(عن|حول|about)\s/i.test(text)) { put(h('p', null, l.here), books([r.title.id])); return show(r.title.id); } // a plain title needs no question
    const clear = plainWish(text, app.snap.shelves); if (clear) return card({ say: '', books: [], page: 'none', press: 'none', ...clear }); // «add a staff member», «open Excel»: nobody has to be asked
    const scan = scanning(); running = { text, scan };
    try {
      await pace(); if (me !== turn) return scan.stop(); const list = partFor(text); let a = await (await import('../capture/ai.js')).ask('librarian', { q: text, talk: talk.slice(-6), books: list.lines, totals: totals(), shelves: app.snap.shelves.map(s => ({ id: s.id, name: s.section || s.label, rows: rowsFor(s) })), today: { moves: app.snap.moves.length, requests: app.snap.requests.filter(x => x.state !== 'told').length, missing: app.snap.missing.length, unclear: piles().unclear } });
      if (me !== turn || !el.isConnected) return scan.stop(); a.books = a.books.map(i => list.ids[i]).filter(i => title(i));
      // books that only sound like the one named are not that book: the app checks every title itself
      const said = wanted(text), want = /^(كتب|books)\s/i.test(text) ? '' : said || a.title; if (want && (said || a.books.length) && ['none', 'show', 'light', 'about', ...(said ? ['subject'] : [])].includes(a.action) && !a.books.some(i => [want, ...a.look].some(n => named(title(i).t, n) || named(alt(title(i)), n)))) a = { ...a, action: 'find', title: want, look: [...new Set([want, ...a.look])] };
      // a promise to look is not an answer: then the app looks
      if (a.action === 'find' || !a.books.length && ['none', 'show', 'light', 'about'].includes(a.action) && (a.look.length || a.writers.length || PROMISE.test(a.say))) { const said = await hunt(a, text, scan, me); if (said) talk.push({ who: 'staff', text }, { who: 'you', text: said }); return; }
      scan.stop(); before = a.books; talk.push({ who: 'staff', text }, { who: 'you', text: a.say }); card(a);
    } catch (e) {
      if (me !== turn) return scan.stop(); const c = e?.code, about_ = about(text, app.snap.raw.titles); if (!['quota', 'none', 'busy', 'paid', 'offline'].includes(c)) { scan.stop(); return put(h('p', { class: 'am' }, w.err[c] || w.err.unknown)); }
      if (about_.list.length && !about_.rest.length) { scan.stop(); return card({ say: l.rest, books: [], action: 'subject', title: text }); } // without the AI: a subject, or the words as they were typed
      const r = app.store.search(text, { guess: true }).filter(x => x.title && x.score > .62), good = r.filter(x => x.score > .8); await scan.look([text]); scan.stop(); if (me !== turn) return;
      put(h('p', { class: 'am' }, l.rest), good.some(x => named(x.title.t, text)) ? h('p', null, l.got(good.length)) : h('p', null, r.length ? l.near : l.nothing), r.length > 0 && books((good.length ? good : r.slice(0, 5)).map(x => x.title.id)));
    } finally { if (running?.scan === scan) running = null; }
  }
  /** What is seen while it works: spines of this shop pass by, and every name is ticked off when it was really searched. */
  function scanning() {
    const all = [...app.snap.raw.titles.values()].filter(b => b.t && !b.unclear), n = Math.min(26, all.length), from = Math.floor(Math.random() * Math.max(1, all.length - n)), row = all.slice(from, from + n).map(b => face({ ...b, pic: null }, 62, { min: 15 }));
    const say = h('span', null, l.busy[0]), done = h('ul', { class: 'libnames' }), d = put(h('div', { class: 'libscan', 'aria-hidden': 'true' }, h('div', { class: 'librun' }, row, row.map(x => x.cloneNode(true))), h('i')), h('p', { class: 'wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), say), done);
    let k = 0; const timer = setInterval(() => { if (!d.isConnected) return clearInterval(timer); say.textContent = l.busy[++k % l.busy.length]; }, 1500);
    return { stop() { clearInterval(timer); d.remove(); },
      /** -> ids, best first. strong: only what fits well. */
      async look(names, strong) { const best = new Map(); for (const q of names) { const r = app.store.search(q, { guess: !strong }).filter(x => x.title && (!strong || x.score >= .84)); for (const x of r) if (!(best.get(x.title.id)?.score >= x.score)) best.set(x.title.id, x);
        done.append(h('li', { class: r.length ? 'yes' : '' }, icon(r.length ? 'check' : 'minus', 16), t(q))); log.scrollTop = log.scrollHeight; await new Promise(x => setTimeout(x, calm() ? 0 : 260)); } return [...best.values()].sort((a, b) => b.score - a.score); } };
  }
  /** The whole list, once for every name the book may carry. Says only what was found: the book itself, or others by its writer. */
  async function hunt(a, text, scan, me) {
    if (a.look.length || a.writers.length || a.title) sought = { look: a.look, writers: a.writers, title: a.title }; else if (sought) a = { ...a, ...sought }; else { scan.stop(); put(h('p', null, l.none)); return l.none; } // «look for it» means what was asked before
    const names = a.look.length || a.writers.length ? a.look : [a.title], T = (await scan.look(names, true)).filter(x => x.why !== 'author'), A = (await scan.look(a.writers, true)).filter(x => x.why !== 'title').map(x => x.title.id), asked = a.title || names[0]; if (me !== turn) { scan.stop(); return ''; }
    // «Crime and Punishment» is not «Crime and Punishment in Islamic law»: a longer title counts only when its writer is the right one
    const by = new Set(A), is = x => names.some(n => named(x.title.t, n, by.has(x.title.id)) || named(alt(x.title), n, by.has(x.title.id))), it = names.length ? T.filter(is).map(x => x.title.id) : A;
    const show24 = ids => { before = ids.slice(0, 24); return books(ids); }, tried = [...names, ...a.writers]; scan.stop();
    if (it.length) { put(h('p', null, l.got(it.length)), show24(it), h('small', null, l.looked(catalogue().ids.length, tried.join('، ')))); if (it.length === 1) show(it[0]); else if (app.has3d() && !phone.matches) lightBooks(it.slice(0, 24)); return `${l.got(it.length)} ${it.slice(0, 5).map(i => alt(title(i))).join('، ')}`; }
    const other = A.filter(i => !it.includes(i)).slice(0, 5), like = T.filter(x => x.why === 'title').map(x => x.title.id), near = [...new Set([...other.slice(0, like.length ? 3 : 5), ...like])].slice(0, 5), dim = piles().unclear;
    put(h('p', null, l.lost(asked || a.writers[0])), h('ul', { class: 'libnames' }, tried.map(q => h('li', null, icon('minus', 16), t(q)))), near.length > 0 && h('p', { class: 'am' }, l.close), near.length > 0 && show24(near), near.length > 0 && app.has3d() && btn(l.onShelf, 'sec', () => { if (phone.matches) shut(); lightBooks(near, asked); }, 'shelves'), btn(l.ask4, 'main', () => app.request({ title: asked || a.writers[0] }), 'plus'), dim > 0 && h('p', { class: 'sub' }, l.dim(dim), ' ', btn(l.dimGo, 'link', () => leave(PAGES.unclear))));
    if (near.length && app.has3d() && !phone.matches) lightBooks(near, asked);
    return `${l.lost(asked)} ${tried.join('، ')}`;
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
    if (a.action === 'subject' && a.title) { put(say || h('p', null, l.subj)); if (phone.matches) shut(); return openTopic(a.title); }
    if (a.action === 'open' && (a.press ?? 'none') !== 'none') return press(a, say);
    if (a.action === 'open' && a.page === 'shelf' && a.shelf) { put(say || h('p', null, l.opened)); return leave(a.row || !app.has3d() ? `#/shelf/${a.shelf}${a.row ? '/' + a.row : ''}` : '#/shop/' + a.shelf); }
    if (a.action === 'open' && PAGES[a.page]) { put(say || h('p', null, l.opened), btn(w.open, 'sec', () => leave(PAGES[a.page]), 'shelves')); return leave(PAGES[a.page]); }
    if (['move', 'sold', 'missing', 'archive', 'count'].includes(a.action) && one) return put(say, b.slice(0, 4).map(id => changeCard(a, id)));
    put(say || !b.length && h('p', null, l.none), b.length > 0 && books(b)); if (b.length === 1 && a.action === 'show') show(one); else if (b.length > 1 && app.has3d()) { lightBooks(b); if (phone.matches && a.action === 'light') shut(); }
  }
  /** A button somewhere in the app: its page opens and the button is shown, or pressed when nothing can go wrong. */
  function press(a, say) {
    const c = CONTROLS[a.press], one = a.books[0]; if (c.owner && app.me?.role !== 'owner') return put(h('p', null, a.press === 'invite' ? l.inv.owner : w.err.denied));
    if (c.run) { c.run(); if (P !== el || el.lang_ !== app.lang) { openLibrarian(); return P.tell(a.say); } return put(say || h('p', null, w.saved)); }
    if (a.press === 'scan') return put(say, btn(w.scan ?? w.cash.camScan, 'main', () => { shut(); app.scan(); }, 'scan'));
    const again = () => { leave(c.page + (a.press === 'labels' && one ? '/' + encodeURIComponent(one) : '')); pointAt(c.label(W()), c.now); };
    put(a.press !== 'invite' && (say || h('p', null, l.opened)), a.press === 'invite' ? inviteCard() : btn(w.open, 'sec', again, 'shelves')); again();
  }
  function inviteCard() {
    const v = l.inv, link = location.origin + location.pathname, door = h('div'), S = app.store.members, c = h('div', { class: 'libcard' }, h('h3', null, v.title), h('ol', null, v.steps.map(x => h('li', null, x))), door, btn(v.link, 'main', async () => { try { if (phone.matches && navigator.share) return await navigator.share({ url: link }); await navigator.clipboard.writeText(link); toast(v.copied); } catch (e) { if (e?.name !== 'AbortError') toast(link, { ms: 15000 }); } }, 'people'));
    S.signups?.().then(d => { if (!d.open) fill(door, h('p', { class: 'am' }, v.shut), btn(v.open, 'sec', async e => { if (await act(() => S.signups({ open: true }), w.saved, e.currentTarget)) { fill(door); app.go('#/more/people'); } })); }, () => {}); return c;
  }
  el.tell = text => put(h('p', null, t(text || w.saved)));
  const small = () => { if (phone.matches) { el.classList.add('tucked'); box.blur(); log.scrollTop = log.scrollHeight; } };
  const leave = to => { small(); app.go(to); }, show = id => { if (phone.matches) shut(); openBook(id); };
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
/** «I will look for it», in the ways it is said. */
const PROMISE = /(^|\s)(ب|بأ|أ|ا|سأ|نـ?)(دور|بحث)(ها|ه|لك)?(?=[\s.،!…]|$)|search(ing)? for|look(ing)? for|let me (look|check|search)/i;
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
/** What the AI gets to see: what fits the words, the subject asked for, and what was just talked about; a question without a subject gets a mixture of the whole shop. */
function partFor(text) {
  const all = catalogue(), at = new Map(all.ids.map((id, i) => [id, i])), last = talk.filter(x => x.who === 'staff').at(-1)?.text ?? '', T = app.snap.raw.titles, want = new Set([...app.store.search(text, { limit: 40 }).map(x => x.id), ...before]);
  let of = about(text, T).list; if (!of.length && last) of = about(last, T).list; if (!of.length) of = all.ids.filter((_, i) => i % Math.ceil(all.ids.length / 120) === 0); const step = Math.max(1, of.length / 150); for (let i = 0; i < of.length; i += step) want.add(of[Math.floor(i)]);
  const ids = [...want].filter(i => at.has(i)); return { ids, lines: ids.map((id, n) => n + all.lines[at.get(id)].replace(/^\d+/, '')) };
}
function totals() { const by = {}, S = app.snap, ids = catalogue().ids; for (const id of ids) for (const k of topicsOf(S.raw.titles.get(id))) by[TOPICS.get(k).ar] = (by[TOPICS.get(k).ar] ?? 0) + 1; return { titles: ids.length, copies: Object.values(S.rows).reduce((n, v) => n + v.reduce((a, x) => a + x.n, 0), 0), subjects: by }; }
/** Google counts by the minute too, and its first «limit» stops the day: never more than eight questions a minute from here. */
const asked = []; async function pace() { while (asked.length && Date.now() - asked[0] > 6e4) asked.shift(); const t = asked.length > 7 ? asked.at(-8) + 6e4 - Date.now() : 0; asked.push(Date.now() + Math.max(0, t)); if (t > 0) await new Promise(r => setTimeout(r, t)); }
