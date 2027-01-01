// The work beside the shop, as on the shop's own computer: to move, unclear, done, archive. A press on a line goes to that book.
import { app, W, h, fill, t, btn, icon, act, title, pref } from './dom.js';
import { face, alt } from './spine.js';
import { PLACES } from '../shop3d/data.js';

const moved = () => { const m = pref('moved'); return m && m.made === app.store.made ? m.l : []; }; // done on this device since the list was made
const flips = new Set(), drafts = new Map();
/** Where every book stands now: item -> {t, n, s, r, from, to}. */
function standing() { const S = app.snap, at = new Map(); for (const k in S.rows) { const c = k.lastIndexOf('-'); let p = 1; for (const x of S.rows[k]) { at.set(x.id, { t: x.t, n: x.n, s: k.slice(0, c), r: +k.slice(c + 1), from: p, to: p + x.n - 1 }); p += x.n; } } return at; }
/** The steps already made and still standing. */
const finished = at => { const wait = new Set((app.snap.moves || []).map(m => m.id)); return [...new Set([...(app.store.done || []), ...moved()])].filter(i => at.has(i) && !wait.has(i)); };
export const nextMove = from => { const l = app.snap.moves || [], i = l.findIndex(m => m.id === from); return l.length ? l[(i + 1) % l.length] : null; };
export const moveOf = id => (app.snap.moves || []).find(m => m.id === id) ?? null;
export async function didMove(m, el) {
  const r = await act(() => app.store.didMove(m.id), W().work.did, el); if (r) pref('moved', { made: app.store.made, l: [...new Set([...moved(), m.id])] }); return r;
}

export function createSide({ pick, name, leave }) {
  let tab = 'move', sig = '', open = false; const head = h('div', { class: 'sidehead' }), tabs = h('div', { class: 'sidetabs', role: 'tablist' }), list = h('div', { class: 'sidelist' }), slot = h('div', { class: 'sidecard' }), foot = h('div', { class: 'sidefoot' });
  const el = h('aside', { class: 'side3' }, head, tabs, list, slot, foot), order = Object.keys(PLACES).map(String);
  const show = on => { open = on; el.classList.toggle('open', on); marks(); }, marks = () => tabs.querySelectorAll('[role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === tab)));
  const go = (id, tid) => { show(false); pick(id, tid); };
  const grouped = (l, shelf, count, line) => order.map(s => { const a = l.filter(x => shelf(x) === s); return a.length ? [h('h2', null, h('span', null, name(s), +s < 21 && h('small', null, W().shelfN(s))), h('span', null, count(s, a))), a.map(line)] : ''; });
  async function strip(c) { // the spine laid down, so the title reads right to left; a press turns it over
    const u = await app.store.pic(c.dataset.pic).catch(() => null); if (!u) return; const i = new Image(); i.src = u; try { await i.decode(); } catch { return; }
    const d = () => { c.width = i.naturalHeight; c.height = i.naturalWidth; const x = c.getContext('2d'); if (flips.has(c.dataset.pic)) { x.translate(0, c.height); x.rotate(-Math.PI / 2); } else { x.translate(c.width, 0); x.rotate(Math.PI / 2); } x.drawImage(i, 0, 0); }; d();
    c.parentNode.onclick = () => { flips.has(c.dataset.pic) ? flips.delete(c.dataset.pic) : flips.add(c.dataset.pic); d(); };
  }
  const eye = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { eye.unobserve(x.target); strip(x.target); } }), { rootMargin: '300px' });

  function draw(sel) {
    const w = W(), x = w.side, S = app.snap, where = standing(), moves = S.moves || [], done = finished(where), unclear = [...where].filter(([, p]) => S.titles.get(p.t)?.unclear), busy = list.contains(document.activeElement) && document.activeElement.matches('input');
    const now = JSON.stringify([app.lang, tab, sel, moves.map(m => [m.id, m.to, m.from]), done.length, unclear.map(([i, p]) => [i, p]), S.archive, order.map(name)]); if (now === sig || busy && sig && JSON.parse(sig)[1] === tab && JSON.parse(sig)[0] === app.lang) return; const top = sig && JSON.parse(sig)[1] === tab ? list.scrollTop : 0; sig = now;
    const all = moves.length + done.length, of = s => [done.filter(i => where.get(i).s === s).length, moves.filter(m => String(m.from.shelf) === s).length];
    fill(head, h('p', null, h('b', null, String(done.length)), ' ', x.moved(all)), h('div', { class: 'dots', 'aria-hidden': 'true' }, order.map(s => { const [a, b] = of(s); return a + b ? h('div', { title: `${name(s)}: ${x.of(a, a + b)}` }, h('em', null, +s > 20 ? '◆' : s), [...Array(a + b).keys()].map(i => h('i', { class: i < a ? 'y' : '' }))) : ''; })));
    fill(tabs, [['move', moves.length], ['un', unclear.length], ['done', done.length], ['arch', S.archive.length]].map(([k, n]) => h('button', { type: 'button', role: 'tab', 'data-t': k, onclick: () => { const same = tab === k; tab = k; if (same) show(!open); else { show(true); if (sel !== null) leave(); draw(null); list.scrollTop = 0; } } }, x[k], h('b', null, String(n)))), h('button', { type: 'button', class: 'shut', 'aria-label': w.close, onclick: () => show(false) }, icon('x'))); marks();
    const none = s => h('p', { class: 'fine' }, icon('check', 36), s), meta = (...k) => h('span', { class: 'mt' }, k);
    if (tab === 'move') fill(list, moves.length ? grouped(moves, m => String(m.from.shelf), s => { const [a, b] = of(s); return x.of(a, a + b); }, m => { const b = title(m.t); return h('button', { type: 'button', class: 'ln3', 'aria-current': String(m.id === sel), onclick: () => go(m.id, m.t) }, h('span', { class: 'hs' }, face(b, 60, { min: 14 })), h('span', null, t(alt(b), 'ti'), meta(w.copies(m.n)), h('span', { class: 'mt am' }, way(m), '، ', w.work.after(m.after || '')))); }) : none(w.work.noMoves));
    else if (tab === 'done') fill(list, done.length ? grouped(done, i => where.get(i).s, s => { const [a, b] = of(s); return x.of(a, a + b); }, i => { const p = where.get(i), b = title(p.t); return h('button', { type: 'button', class: 'ln3 ok', 'aria-current': String(i === sel), onclick: () => go(i, p.t) }, h('i'), h('span', null, t(alt(b), 'ti'), meta(`${w.rowN(p.r)}، ${w.copies(p.n)}`))); }) : none(x.noneDone));
    else if (tab === 'arch') fill(list, S.archive.length ? S.archive.map(a => h('div', { class: 'ln3 ar' }, h('span', null, t(alt(title(a.t)), 'ti'), meta(w.copies(a.n), a.shelf ? `، ${w.work.was} ${name(a.shelf)}، ${w.rowN(a.row)}` : '')), btn(w.work.restore, 'link', e => act(() => app.store.restore(a.id), w.work.restored, e.currentTarget)))) : none(w.work.noArch));
    else {
      fill(list, unclear.length ? grouped(unclear, u => u[1].s, (s, a) => String(a.length), ([id, p]) => { const b = title(p.t), d = drafts.get(id) ?? { t: /^\s*\[/.test(b.t) ? '' : b.t.replace(/\s*\(؟\)/g, ''), a: (b.a || '').replace(/\s*\(؟\)/g, '') }, c = b.pic && h('canvas', { 'data-pic': b.pic });
        const inp = (k, label) => h('label', null, label, h('input', { name: k, value: d[k], dir: 'rtl', maxlength: 300, autocomplete: 'off', oninput: e => drafts.set(id, { ...d, ...drafts.get(id), [k]: e.target.value }) }));
        if (c) eye.observe(c);
        return h('form', { class: 'un3', novalidate: true, 'aria-current': String(id === sel), onsubmit: async e => { e.preventDefault(); const f = e.currentTarget, n = f.elements.t.value.trim(); if (!n) return f.elements.t.focus(); document.activeElement?.blur(); if (await act(() => app.store.editTitle(p.t, { t: n, a: f.elements.a.value.trim() }), w.saved, f.querySelector('.sec'))) drafts.delete(id); } },
          h('p', { class: 'hd' }, h('b', null, `${w.rowN(p.r)}، ${w.s3.nth(p.from, p.to)}`), btn(x.show, 'link', () => go(id, p.t))), c ? h('div', { class: 'strip', title: x.flip }, c) : h('p', { class: 'mt' }, x.noPic), inp('t', w.title), inp('a', w.author),
          h('div', { class: 'acts' }, h('button', { class: 'sec' }, w.save), btn(w.arch, 'link', e => act(() => app.store.archive(id), w.archDone(alt(b)), e.currentTarget)))); }) : none(w.work.noUnclear));
    }
    list.scrollTop = top; slot.hidden = tab === 'un' && sel !== null && !!S.titles.get(where.get(sel)?.t)?.unclear; // its own lines already say everything
    fill(foot, sel === null && moves.length ? btn(x.first, 'main', () => { tab = 'move'; go(moves[0].id, moves[0].t); }) : ''); foot.hidden = !foot.childNodes.length;
  }
  const way = m => { const w = W(); return m.from.row === m.to.row ? w.side.same(w.rowN(m.to.row), m.right) : `${w.rowN(m.from.row)} ${app.lang === 'ar' ? '←' : '→'} ${w.rowN(m.to.row)}`; };
  return { el, slot, way, draw, shut: () => show(false), reveal(id) { const e = list.querySelector('[aria-current=true]'); if (e) { const r = e.getBoundingClientRect(), q = list.getBoundingClientRect(); if (r.top < q.top + 30 || r.bottom > q.bottom) list.scrollTop += r.top - q.top - q.height / 2 + r.height / 2; } },
    follow(id) { if (moveOf(id)) tab = 'move'; } };
}
