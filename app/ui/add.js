// Every way a book comes in: one big plus, then a picture, a row, typing, or a barcode.
import { app, W, h, fill, t, btn, icon, sheet, field, val, act, toast, title, shelfName, wait, why, codeOf } from './dom.js';
import { face, alt } from './spine.js';
import { placeSheet, rowItems } from './shelves.js';
import { places, openBook } from './find.js';
import { isDisplay } from '../core/layout.js';

export const spotText = c => { const w = W(); if (!c.shelf) return ''; const p = c.row ? w.place(shelfName(c.shelf), c.row) : w.shelfN(shelfName(c.shelf)); if (!c.near) return p; const [a, b] = c.near.map(title); return `${p}، ${a && b ? `${w.between} «${a.t}» ${w.andB}«${b.t}»` : a ? w.work.after(a.t) : w.firstRight}`; };

export function add(c = {}) {
  const w = W(); if (c.titleId || c.title && !c.shelf) return typeSheet(c);
  return sheet(w.addTitle, (box, close) => {
    // pictures, not words: video first and largest, it is how most rows come in. The words stay as labels for screen readers and on hover.
    const go = f => () => { close(); f(); }, pick = (name, ic, f, cls = '', size = 40) => h('button', { type: 'button', class: ('addic ' + cls).trim(), title: name, 'aria-label': name, onclick: go(f) }, icon(ic, size));
    fill(box, c.shelf ? h('p', { class: 'sub nm' }, spotText(c)) : null, h('div', { class: 'addics' }, pick(w.wholeRow, 'video', () => capture({ ...c, kind: 'row' }), 'first', 92), pick(w.oneBook, 'cam', () => capture({ ...c, kind: 'one' })), pick(w.type, 'pen', () => typeSheet(c)), pick(w.scanIt, 'scan', () => scan(c)), isDisplay(c.shelf) && pick(w.piece, 'piece', () => capture({ ...c, kind: 'one', piece: true }), 'wide')),
      h('button', { type: 'button', class: 'newopt how', onclick: go(() => app.go('#/guide' + (c.shelf ? `/${c.shelf}${c.row ? '/' + c.row : ''}` : ''))) }, icon('video', 34), h('b', null, w.lesson.title)),
      !c.row && h('button', { type: 'button', class: 'newopt', onclick: go(() => app.go('#/new')) }, icon('box', 34), h('b', null, w.nw.title), h('small', null, w.nw.how)));
  }, { cls: 'adds' });
}

export async function capture(c) {
  const w = W(), { camera } = await import('../capture/camera.js'), r = await camera({ kind: c.kind, where: spotText(c) }); if (!r) return;
  if (c.piece) { const pic = await thumb(r.blobs[0]), i = pic && await createImageBitmap(pic); return typeSheet({ ...c, pic, w: 14, h: i ? Math.max(12, Math.min(28, Math.round(14 * i.height / i.width))) : 14 }); } // it stands on the step as its own picture
  return c.kind === 'one' ? oneBook(c, r) : wholeRow(c, r);
}
const reading = async (blobs, o) => { const { readSpines } = await import('../capture/read.js'); return readSpines(blobs, o); };
/** Words while the reader works, with a way out. Resolves {items} or {err}. */
function readWait(job, n) {
  const w = W(); return new Promise(res => { let over = false; const end = v => { if (over) return; over = true; res(v); close?.(); }; let close;
    sheet(w.reading(n), (box, c) => { close = c; box.append(wait(w.reading(n)), h('div', { class: 'acts' }, btn(w.keepWait, 'sec', () => end({ err: 'later' })))); }, { cls: 'waitsheet' }).then(() => end({ err: 'later' }));
    job.then(items => end({ items }), e => end({ err: e?.code || 'unknown' })); });
}
async function oneBook(c, r) {
  const w = W(), job = reading(r.blobs, { hint: 'one' }), got = await readWait(job, 1), x = got.items?.[0];
  const pic = x?.pic || await (await import('../capture/read.js')).shrink(r.blobs[0], 560).catch(() => null);
  const note = got.err === 'none' ? w.noReader : got.err === 'later' ? '' : got.err ? w.err[got.err] || w.noneRead : !x?.t ? w.noneRead : '';
  typeSheet({ ...c, title: x?.t, author: x?.a, pic: await thumb(pic), c: x?.c, note, big: true });
}
async function thumb(b) { if (!b) return null; const { small } = await import('../capture/read.js'), i = await createImageBitmap(b), k = Math.min(1, 560 / i.height), cv = document.createElement('canvas'); cv.width = i.width * k; cv.height = i.height * k; cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); return small(cv); }

async function wholeRow(c, r) {
  const w = W(), job = reading(r.blobs, { hint: 'row', offsets: r.offsets }); job.catch(() => {});
  if (!c.row) { const p = await placeSheet({ heading: w.putTo, shelf: c.shelf, rowOnly: true }); if (!p) { return toast(w.cancel); } c = { ...c, shelf: p.shelf, row: p.row }; }
  const got = await readWait(job, r.blobs.length), { review } = await import('../capture/review.js');
  if (got.err === 'later') return act(() => app.store.saveJob({ shelf: c.shelf, row: c.row, items: [], pics: r.blobs }), w.kept);
  if (got.err === 'file') return toast(w.badFile, { bad: 1 });
  if (got.err || !got.items.length) {
    const kept = await act(() => app.store.saveJob({ shelf: c.shelf, row: c.row, items: [], pics: r.blobs }));
    const text = got.err === 'none' ? w.noReader : got.err ? w.err[got.err] || w.err.unknown : w.noneRead;
    return sheet(text, (box, close) => box.append(kept ? h('p', { class: 'sub' }, w.kept) : '', h('div', { class: 'acts' }, btn(w.typeNow, 'main', () => { close(); review({ ...c, items: [], blobs: r.blobs, jobId: kept?.id }); }, 'pen'), btn(w.later, 'sec', () => close()))));
  }
  return review({ ...c, items: got.items, blobs: r.blobs });
}

/** Type a book, or correct what was read. One screen, one button. */
export function typeSheet(c = {}) {
  const w = W(); let pic = c.pic, url = pic && URL.createObjectURL(pic), n = 1, had = c.titleId ? title(c.titleId) : null;
  return sheet(w.addTitle.replace(/[؟?]/, '') && (c.shelf ? spotText({ ...c, near: null }) : w.oneBook), (box, close) => {
    const known = h('div', { class: 'sugg', 'aria-live': 'polite' }), err = h('p', { class: 'err', role: 'alert' }), num = h('b', { class: 'num' }, n), set = v => { n = Math.max(1, v); num.textContent = n; };
    const f = h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); save(); } },
      c.note && h('p', { class: 'notice' }, c.note), url && h('div', { class: 'askpic' }, h('img', { src: url, alt: '' })),
      field(w.title, { name: 't', value: c.title || '', dir: 'auto', maxlength: 300, autofocus: !c.title }), known, field(w.author, { name: 'a', value: c.author || '', dir: 'auto', maxlength: 300 }, w.optional),
      h('div', { class: 'two' }, field(w.isbn, { name: 'isbn', value: c.isbn || '', inputmode: 'numeric', dir: 'ltr' }, w.optional), field(w.price, { name: 'price', inputmode: 'decimal', dir: 'ltr' }, w.optional)),
      h('div', { class: 'stepper' }, h('span', null, w.count), h('button', { type: 'button', class: 'ib st', 'aria-label': w.less, onclick: () => set(n - 1) }, icon('minus')), num, h('button', { type: 'button', class: 'ib st', 'aria-label': w.plus1, onclick: () => set(n + 1) }, icon('plus'))),
      err, h('div', { class: 'acts stick' }, h('button', { class: 'main' }, c.shelf ? w.save : w.putTo.replace(/[؟?]/, ''))));
    const near = () => { const q = val(f, 't'), r = !had && q.length > 1 ? app.store.search(q, { guess: false }).filter(r => r.title).slice(0, 3) : []; fill(known, r.map(r => h('button', { type: 'button', class: 'chip long', onclick: () => { had = r.title; f.elements.t.value = had.t; f.elements.a.value = had.a || ''; fill(known, h('p', { class: 'sub' }, w.haveIt)); } }, t(r.title.t)))); };
    f.elements.t.addEventListener('input', () => { had = null; near(); }); box.append(f); near();
    async function save(place) {
      const v = val(f, 't'); if (!v) { err.textContent = w.needTitle; f.elements.t.focus(); return; } err.textContent = '';
      let at = place || c; if (!at.shelf) { at = await placeSheet({ heading: w.putTo, name: v }); if (!at) return; if (!box.isConnected) document.body.append(box.closest('dialog') || box); }
      const b = { title: v, author: val(f, 'a'), n, shelf: at.shelf, isbn: val(f, 'isbn') || undefined, price: val(f, 'price') || undefined, pic: pic || undefined, c: c.c, ...(c.piece ? { w: c.w, h: c.h, anyway: true } : {}), titleId: had?.id, ...(at.own || String(at.shelf) === ownShelf()?.id ? { anyway: true } : {}) }; if (at.row) b.row = at.row; if (at.after !== undefined) b.after = at.after;
      const go = f.querySelector('.main'); go.disabled = true; go.textContent = w.saving;
      try { const r = await app.store.addBook(b); close(true); landed(b, r); }
      catch (e) { go.disabled = false; go.textContent = w.save; fill(err, why(e), codeOf(e) === 'publisher' && ownShelf() && btn(w.toOwn(shelfName(ownShelf().id)), 'link', () => save({ shelf: ownShelf().id, own: true }), 'shelves'), codeOf(e) === 'publisher' && btn(w.archiveIt, 'link', async () => { if (await act(() => app.store.archiveNew(b), w.archDone(v))) close(); })); }
    }
  }, { cls: 'typing', onclose: () => { if (url) URL.revokeObjectURL(url); } });
}
/** «منشورات ضفة» have a shelf of their own. */
export const ownShelf = () => app.snap.shelves.find(s => app.store.isOwnHouse({ pub: s.section || '' }));
/** Added from the shop: stay in the shop and watch it arrive. */
export const inShop = () => app.has3d() && /^(#\/shop|$)/.test(location.hash);
export function landed(b, r) {
  const w = W(), id = r?.titleId, p = (id && places(id).find(x => String(x.shelf) === String(b.shelf))) || b; app.lastShelf = b.shelf;
  if (inShop() && (+p.shelf <= 12 || isDisplay(p.shelf))) app.go('#/shop/' + p.shelf); else app.go(`#/shelf/${encodeURIComponent(p.shelf)}/${p.row || 1}${id ? '/' + encodeURIComponent(id) : ''}`);
  toast(w.added(b.n, shelfName(p.shelf), p.row || 1), { undo: r?.undo && (() => r.undo()) });
}

export async function scan(c) { const { scanCode } = await import('../capture/barcode.js'), code = await scanCode(); if (code) scanned(code, c); }
/** A code from the camera or from a USB scanner. */
export function scanned(code, c) {
  const w = W(), id = app.store.byCode(code);
  if (id && c) return typeSheet({ ...c, titleId: id, title: title(id)?.t, author: title(id)?.a });
  if (id) return openBook(id, { loud: true });
  if (c) return typeSheet({ ...c, isbn: code, note: w.newCodeHow });
  sheet(w.newCode, (box, close) => box.append(h('p', { class: 'code' }, h('bdi', { dir: 'ltr' }, code)), h('p', { class: 'sub' }, w.newCodeHow), h('div', { class: 'acts' }, btn(w.addIt, 'main', () => { close(); typeSheet({ isbn: code }); }, 'plus'), btn(w.cancel, 'sec', () => close()))));
}
/** Scanners on a cable type very fast and end with Enter. Caught anywhere; typed letters are left alone. */
export function catchScanner(onCode) {
  let buf = '', at = 0, from = null, was = '';
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return; const now = e.timeStamp, el = e.target, inp = el?.matches?.('input,textarea') ? el : null, m = /^(Digit|Numpad)(\d)$/.exec(e.code), d = m && !e.shiftKey ? m[2] : /^\d$/.test(e.key) ? e.key : null;
    if (d !== null) { if (now - at > 60 || !buf) { buf = ''; from = inp; was = inp?.value ?? ''; } buf += d; at = now; return; }
    if (e.key === 'Enter' || e.key === 'Tab') { if (buf.length >= 8 && now - at < 120) { e.preventDefault(); e.stopImmediatePropagation(); const c = buf; buf = ''; if (from && from.name !== 'isbn' && from.name !== 'c') { from.value = was; from.dispatchEvent(new Event('input', { bubbles: true })); } if (from?.name === 'isbn') return; onCode(c); } buf = ''; return; }
    if (e.key.length === 1) buf = '';
  }, true);
}
/** A customer wants a book. */
export function request(c = {}) {
  const w = W(), q = w.req;
  return sheet(q.add, (box, close) => { const f = h('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); if (!val(f, 'title')) { f.elements.title.focus(); return toast(w.needTitle, { bad: 1 }); } if (await act(() => app.store.addRequest({ title: val(f, 'title'), author: c.author, who: val(f, 'who'), how: val(f, 'how'), n: 1 }), q.done, f.querySelector('.main'))) close(true); } }, field(q.title, { name: 'title', value: c.title || '', dir: 'auto', autofocus: !c.title, maxlength: 300 }), field(q.who, { name: 'who', dir: 'auto', maxlength: 60, autofocus: !!c.title }), field(q.how, { name: 'how', type: 'tel', inputmode: 'tel', dir: 'ltr', maxlength: 40 }), h('p', { class: 'sub' }, q.privacy), h('div', { class: 'acts' }, h('button', { class: 'main' }, w.save))); box.append(f); });
}
