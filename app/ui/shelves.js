// The shop as shelves, one shelf as rows of real spines, and everything you can do to a book that stands there.
import { app, W, h, fill, t, btn, iconBtn, icon, act, toast, title, shelfName, sheet, field, val, calm, closeAll, svg } from './dom.js';
import { face, alt } from './spine.js';
import { miniCase } from './map.js';
import { places } from './find.js';
const count = items => items.reduce((n, i) => n + i.n, 0);
export const rowItems = (s, r) => app.snap.rows[`${s}-${r}`] || [];
/** Its rows from the top; the top board and the cupboard only when something is in them. */
export const rowsFor = s => { if (s.wall === 't') return [13, 14, 15]; const n = s.rows || 6, v = [...Array(Math.min(n, 10)).keys()].map(i => i + 1); for (let r = v.length + 1; r < 11; r++) if (rowItems(s.id, r).length) v.push(r); if (rowItems(s.id, 11).length || n > 10) v.unshift(11); if (rowItems(s.id, 12).length || n > 11) v.push(12); return v; };
export const shelfBooks = s => rowsFor(s).reduce((n, r) => n + count(rowItems(s.id, r)), 0);

/** All sections in one drop-down: opens any bookcase directly. */
export function sectionMenu(now) {
  const w = W(), s = h('select', { 'aria-label': w.sections, onchange: () => { if (s.value) app.go('#/shelf/' + encodeURIComponent(s.value)); } }, !now && h('option', { value: '' }, w.sections), app.snap.shelves.map(x => h('option', { value: x.id, selected: String(x.id) === String(now) }, `${x.label}${x.section ? ' · ' + x.section : ''}`)));
  return h('label', { class: 'sections' + (now ? ' tight' : '') }, h('span', { 'aria-hidden': 'true' }, w.sections), icon('down', 20), s);
}
export function shelvesScreen(root) {
  const body = h('div', { class: 'cases' }); let sig = '';
  const link3d = app.has3d() && h('a', { class: 'sec', href: '#/shop' }, icon('cube'), h('span', null, W().view3d));
  fill(root, h('div', { class: 'page wide' }, h('div', { class: 'pagehead' }, h('h1', null, W().allShelves), link3d, sectionMenu()), body));
  function draw() {
    const w = W(), S = app.snap, now = JSON.stringify([S.shelves, S.shelves.map(shelfBooks), S.shelves.map(s => rowItems(s.id, 1).length)]); if (now === sig) return; sig = now;
    const groups = new Map(); for (const s of S.shelves) { const k = s.wall || ''; (groups.get(k) || groups.set(k, []).get(k)).push(s); }
    fill(body, [...groups.values()].map(g => h('div', { class: 'wallrow', dir: 'rtl' }, g.map(s => {
      const n = shelfBooks(s), name = /^\d+$/.test(s.label) ? w.shelfN(s.label) : s.label;
      return h('a', { class: 'case' + (n ? '' : ' none'), href: `#/shelf/${encodeURIComponent(s.id)}`, 'aria-label': `${name}${s.section ? '، ' + s.section : ''}، ${n ? w.books(n) : w.empty}` },
        h('span', { class: 'sign' }, h('b', null, s.label), h('small', null, s.section || ' ')), h('span', { class: 'cs' }, miniCase(s), !n && h('span', { class: 'bigplus' }, icon('plus', 44))), h('span', { class: 'cn' }, n ? w.books(n) : w.empty));
    }))), app.me?.role === 'owner' && btn(w.addShelf, 'sec wideb', () => shelfSheet(), 'plus'));
  }
  draw(); return { draw };
}
export function shelfSheet(s) {
  const w = W();
  return sheet(s ? w.shelfSet : w.addShelf, (b, close) => {
    const f = h('form', { onsubmit: async e => { e.preventDefault(); const d = { label: val(f, 'label'), section: val(f, 'section'), rows: +val(f, 'rows') || 6 }; if (await act(() => s ? app.store.setShelf(s.id, d) : app.store.addShelf(d), w.saved, f.querySelector('.main'))) close(); } },
      field(w.shelfName, { name: 'label', required: true, value: s?.label ?? String(app.snap.shelves.length + 1), maxlength: 40 }), field(w.section, { name: 'section', value: s?.section ?? '', maxlength: 60 }, w.optional), field(w.rowsCount, { name: 'rows', type: 'number', min: 1, max: 10, inputmode: 'numeric', value: s?.rows ?? 6, dir: 'ltr' }), h('div', { class: 'acts' }, h('button', { class: 'main' }, w.save)));
    b.append(f);
  });
}

export function shelfScreen(root, id, row, focusTitle) {
  const w = W(), sigs = new Map(); let known = null, first = true;
  const s0 = app.snap.shelves.find(s => String(s.id) === String(id));
  if (!s0) { fill(root, h('p', { class: 'empty' }, w.none)); return { draw() {} }; }
  const n = h('small'), rowsBox = h('div', { class: 'rows' }), pick = app.picking;
  const nav = h('nav', { class: 'jump', 'aria-label': w.allShelves, dir: 'rtl' }, app.snap.shelves.map(s => h('a', { href: `#/shelf/${encodeURIComponent(s.id)}`, 'aria-current': String(s.id) === String(id) ? 'page' : null, class: shelfBooks(s) ? '' : 'none', 'aria-label': w.shelfN(s.label) }, s.label)));
  fill(root, h('div', { class: 'page wide shelfpage' + (pick ? ' picking' : '') },
    pick && h('div', { class: 'pickbar', role: 'status' }, h('div', null, h('b', null, pick.text), h('span', null, t(pick.name))), btn(w.cancel, 'sec', () => { app.picking = null; pick.cancel?.(); history.back(); })),
    h('div', { class: 'pagehead' }, h('a', { class: 'ib', href: '#/shelves', 'aria-label': w.allShelves }, icon('back')), h('h1', null, w.shelfN(s0.label), s0.section && n), !pick && sectionMenu(s0.id), app.me?.role === 'owner' && !pick && iconBtn(w.shelfSet, 'gear', () => shelfSheet(app.snap.shelves.find(s => s.id === s0.id)))), nav, rowsBox));

  function draw() {
    const s = app.snap.shelves.find(x => x.id === s0.id) || s0, total = shelfBooks(s); fill(n, s.section && h('b', null, t(s.section)), s.section && ' · ', total ? w.books(total) : w.empty);
    if (!total && !pick) {
      if (sigs.get('empty')) return; sigs.clear(); sigs.set('empty', 1);
      return fill(rowsBox, h('div', { class: 'emptycase' }, h('button', { type: 'button', class: 'hugeplus', onclick: () => app.add({ shelf: s.id, row: 1 }), 'aria-label': `${w.addHere}، ${w.shelfN(s.label)}` }, icon('plus', 110)), h('h2', null, w.emptyShelf), h('p', null, w.emptyHow)));
    }
    if (sigs.has('empty')) { sigs.clear(); fill(rowsBox); }
    const R = rowsFor(s); rowsBox.querySelectorAll('[data-row]').forEach(e => { if (!R.includes(+e.dataset.row)) { e.remove(); sigs.delete(+e.dataset.row); } });
    for (const r of R) {
      const items = rowItems(s.id, r), sig = JSON.stringify([items, items.map(i => { const b = title(i.t); return [b?.t, b?.pic, b?.c, b?.unclear, app.snap.missing.some(m => m.id === i.id)]; }), app.snap.checked?.[`${s.id}-${r}`]?.at]);
      if (sigs.get(r) === sig) continue; sigs.set(r, sig);
      const old = rowsBox.querySelector(`[data-row="${r}"]`), at = old?.querySelector('.run')?.scrollLeft, el = rowEl(s, r, items);
      old ? old.replaceWith(el) : rowsBox.insertBefore(el, r === 11 ? rowsBox.firstChild : null);
      const run = el.querySelector('.run'); if (at) run.scrollLeft = at;
      const fresh = known && !first && el.querySelectorAll('.bk.new'); if (fresh?.length) fresh[0].scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
    }
    known = new Set(Object.values(app.snap.rows).flat().map(i => i.id));
    if (first) { first = false; if (row) requestAnimationFrame(() => { const e = rowsBox.querySelector(`[data-row="${row}"]`); e?.scrollIntoView({ block: 'center' }); const b = focusTitle && e?.querySelector(`[data-t="${CSS.escape(focusTitle)}"]`); if (b) { b.scrollIntoView({ inline: 'center', block: 'nearest' }); b.classList.add('lit'); b.focus({ preventScroll: true }); } }); }
  }
  function rowEl(s, r, items) {
    const k = count(items), ck = app.snap.checked?.[`${s.id}-${r}`], days = ck && Math.max(0, Math.floor((Date.now() - +new Date(ck.at)) / 864e5));
    const head = h('div', { class: 'rowhead' }, h('span', { class: 'sign' }, h('b', null, w.rowN(r)), h('small', null, k ? w.books(k) : w.empty)), !pick && k > 0 && h('small', { class: 'ck' }, ck ? w.work.ago(days) : ''), !pick && k > 0 && btn(w.checkRow, 'link', () => app.capture({ kind: 'row', shelf: s.id, row: r, whole: true })), !pick && k > 0 && iconBtn(w.addRow, 'plus', () => app.add({ shelf: s.id, row: r }), 'rowplus'));
    const el = h('section', { class: 'shrow', 'data-row': r, 'aria-label': w.rowN(r) }, head);
    if (!items.length) { el.append(h('button', { type: 'button', class: 'emptyrow', onclick: () => pick ? done(s, r, null) : app.add({ shelf: s.id, row: r }) }, icon('plus', 34), h('span', null, w.emptyRow))); return el; }
    const run = h('div', { class: 'run', dir: 'rtl', tabindex: -1 }), gap = (a, b) => h('button', { type: 'button', class: 'gap', 'aria-label': w.gap(a && alt(title(a.t)), b && alt(title(b.t))), onclick: () => pick ? done(s, r, a?.id ?? null) : app.add({ shelf: s.id, row: r, after: a?.id ?? null, near: [a?.t, b?.t] }) }, icon('plus', 18));
    let pos = 0; run.append(h('span', { class: 'unit start' }, gap(null, items[0])));
    items.forEach((i, x) => {
      const b = title(i.t) || { id: i.t, t: '' }, from = pos + 1, gone = app.snap.missing.some(m => m.id === i.id); pos += i.n;
      const bk = h('button', { type: 'button', class: 'bk' + (known && !known.has(i.id) ? ' new' : '') + (gone ? ' gone' : ''), 'data-t': i.t, 'aria-label': `${alt(b)}، ${w.book} ${from}، ${w.copies(i.n)}${gone ? '، ' + w.isMissing : ''}`, onclick: () => pick ? done(s, r, i.id) : bookSheet(i, s.id, r) }, face(b, 168, { n: i.n, min: 44 }), i.n > 1 && h('span', { class: 'cnt' }, i.n), gone && h('span', { class: 'q' }, icon('flag', 16)));
      bk.addEventListener('contextmenu', e => { if (pick) return; e.preventDefault(); bookSheet(i, s.id, r); });
      run.append(h('span', { class: 'unit' }, bk, gap(i, items[x + 1])));
    });
    run.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; const all = [...run.querySelectorAll('.bk')], i = all.indexOf(document.activeElement); if (i < 0) return; e.preventDefault(); all[i + (e.key === 'ArrowLeft' ? 1 : -1)]?.focus(); });
    run.addEventListener('wheel', e => { if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; }, { passive: true });
    el.append(run); return el;
  }
  function done(s, r, after) { app.picking = null; pick.done({ shelf: s.id, row: r, after }); }
  draw(); return { draw };
}

/** Everything about one standing book. */
export function bookSheet(item, s, r) {
  const b = title(item.t) || {}, w = W();
  return sheet(w.place(shelfName(s), r), (box, close) => {
    const n = h('b', { class: 'num', 'aria-live': 'polite' }, item.n); let now = item.n, timer, before = item.n;
    const flush = async () => { clearTimeout(timer); if (now !== before) { const to = now; before = now; await act(() => app.store.setCount(item.id, to), w.countDone); } };
    const step = d => { now = Math.max(0, now + d); n.textContent = now; clearTimeout(timer); timer = setTimeout(flush, 900); };
    const go = (f, said, el) => { close(); return act(f, said, el); }, name = alt(b), missing = app.snap.missing.find(m => m.id === item.id);
    box.append(h('div', { class: 'bs' }, face(b, 128, { min: 34 }), h('div', null, h('h3', null, t(name)), b.a && h('p', null, t(b.a)), b.price != null && h('p', { class: 'sub' }, `${w.price}: ${b.price}`), b.note && h('p', { class: 'sub' }, t(b.note)))),
      h('div', { class: 'stepper' }, h('span', null, w.count), iconBtn(w.less, 'minus', () => step(-1), 'st'), n, iconBtn(w.plus1, 'plus', () => step(1), 'st')),
      h('div', { class: 'menu' },
        missing && btn(w.work.foundIt, '', () => go(() => app.store.found(missing.id), w.work.foundDone), 'check'),
        btn(w.sell, '', () => go(() => app.store.sell(b.id, 1, { itemId: item.id }), w.sellDone(name)), 'cash'),
        btn(w.move, '', () => { close(); moveFlow(item); }, 'move'),
        btn(w.editBook, '', () => { close(); editSheet(b); }, 'pen'),
        !missing && btn(w.notHere, '', () => go(() => app.store.markMissing(item.id), w.notHereDone(name)), 'flag'),
        btn(w.label, '', () => { close(); app.go('#/more/labels/' + encodeURIComponent(b.id)); }, 'tag'),
        btn(w.st.send, '', async () => { close(); (await import('./arrivals.js')).sendSheet(item); }, 'get'),
        btn(w.arch, '', () => go(() => app.store.archive(item.id), w.archDone(name)), 'box')));
    box.closest('dialog').addEventListener('close', flush);
  }, { cls: 'book' });
}
export async function moveFlow(item) {
  const b = title(item.t), w = W(), to = await placeSheet({ heading: w.moveTo, name: alt(b) });
  if (to) act(() => app.store.move(item.id, to), () => { const p = places(item.t).find(x => String(x.shelf) === String(to.shelf)) || to; return w.moveDone(alt(b), shelfName(p.shelf), p.row); });
}
export function editSheet(b) {
  const w = W();
  return sheet(w.editBook, (box, close) => {
    const err = h('p', { class: 'err', role: 'alert' }), f = h('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); if (!val(f, 't')) { err.textContent = w.needTitle; f.elements.t.focus(); return; } const d = { t: val(f, 't'), a: val(f, 'a'), isbn: val(f, 'isbn'), price: val(f, 'price'), note: val(f, 'note') }; if (await act(() => app.store.editTitle(b.id, d), w.saved, f.querySelector('.main'))) close(true); } },
      field(w.title, { name: 't', value: b.unclear && !b.t ? '' : b.t, dir: 'auto', autofocus: true, maxlength: 300 }), field(w.author, { name: 'a', value: b.a || '', dir: 'auto', maxlength: 300 }, w.optional), h('div', { class: 'two' }, field(w.isbn, { name: 'isbn', value: b.isbn || '', inputmode: 'numeric', dir: 'ltr' }, w.optional), field(w.price, { name: 'price', value: b.price ?? '', inputmode: 'decimal', dir: 'ltr' }, w.optional)), field(w.note, { name: 'note', value: b.note || '', dir: 'auto', maxlength: 500 }, w.optional), err, h('div', { class: 'acts' }, h('button', { class: 'main' }, w.save)));
    box.append(b.pic ? h('div', { class: 'bs' }, face(b, 150, { min: 34 })) : '', f);
  });
}

/** Where does it go? -> {shelf, row?, after?} or undefined. No row and no after = its place in the alphabet. */
export function placeSheet({ heading, name = '', shelf, whole, rowOnly } = {}) {
  const w = W();
  return new Promise(res => {
    let out, away = false;
    sheet(heading || w.putTo, (box, close) => {
      const S = app.snap.shelves; let s = S.find(x => String(x.id) === String(shelf)) || S.find(x => String(x.id) === String(app.lastShelf)) || S.find(shelfBooks) || S[0];
      const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': w.shelf, dir: 'rtl' }), next = h('div', { class: 'where' });
      const end = v => { app.lastShelf = v.shelf; out = v; close(); };
      function paint() {
        fill(chips, S.map(x => h('button', { type: 'button', role: 'radio', 'aria-checked': String(x === s), class: 'chip' + (shelfBooks(x) ? '' : ' none'), 'aria-label': w.shelfN(x.label), onclick: () => { s = x; paint(); chips.querySelector('[aria-checked=true]').focus(); } }, x.label)));
        const rows = s.wall === 't' ? rowsFor(s) : [...new Set([...rowsFor(s), 12])], full = shelfBooks(s) > 0;
        fill(next, h('p', { class: 'sub' }, w.shelfN(s.label), s.section && [' · ', h('b', null, s.section)]),
          !rowOnly && full && btn(w.byOrder, 'main tall', () => end({ shelf: s.id }), 'check', { 'data-order': 1 }),
          !rowOnly && full && btn(w.afterBook, 'sec tall', () => { away = true; close(); app.picking = { text: w.pickAfter, name, done: v => { app.lastShelf = v.shelf; closeAll(); history.back(); res(v); }, cancel: () => res() }; app.go(`#/shelf/${encodeURIComponent(s.id)}`, true); }),
          (rowOnly || !full) && h('div', { class: 'rowpick' }, rows.map(r => btn(w.rowN(r), 'sec', () => end({ shelf: s.id, row: r, ...(rowOnly ? {} : { after: null }) }), null, { 'data-r': r }))));
        if (rowOnly) next.querySelectorAll('[data-r]').forEach(e => { const n = count(rowItems(s.id, +e.dataset.r)); e.append(h('small', null, n ? w.books(n) : w.empty)); });
      }
      box.append(name ? h('p', { class: 'sub nm' }, t(name)) : '', h('h3', { class: 'fl' }, w.shelf), chips, next); paint();
    }).then(() => { if (!away) res(out); });
  });
}
