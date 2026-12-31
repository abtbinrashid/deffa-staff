// What was read: unsure ones asked one at a time, then one list, one button.
import { app, W, h, fill, t, btn, iconBtn, icon, field, val, title, shelfName, act, toast, sheet } from '../ui/dom.js';
import { face, alt } from '../ui/spine.js';
import { measureRow } from './measure.js';
import { match } from '../core/compare.js';

/** items from readSpines; job = saved pictures instead of new ones. Resolves true when saved. */
export function review({ items, blobs = [], urls: given, shelf, row, after, whole, jobId, note, back }) {
  const w = W();
  return new Promise(resolve => {
    let saved = false, mode = whole ? 'row' : 'add'; const mine = blobs.map(b => URL.createObjectURL(b)), urls = given || mine, picUrl = new Map(), urlOf = x => { if (!x.pic || typeof x.pic === 'string') return null; if (!picUrl.has(x.pic)) picUrl.set(x.pic, URL.createObjectURL(x.pic)); return picUrl.get(x.pic); };
    const own = x => app.store.isOwnHouse({ title: x.t || '' }) && !app.store.isOwnHouse({ pub: app.snap.shelves.find(s => String(s.id) === String(shelf))?.section || '' }), list = items.map((x, i) => ({ ...x, key: i, own: own(x), on: !own(x), n: x.n || 1 })), has = (app.snap.rows[`${shelf}-${row}`] || []).length > 0;
    const body = h('div', { class: 'rv' }), d = h('dialog', { class: 'full', 'aria-label': w.review }, h('div', { class: 'fulltop' }, iconBtn(w.close, 'x', () => leave()), h('h2', null, w.review), h('span', { class: 'sub' }, w.place(shelfName(shelf), row))), body);
    d.addEventListener('cancel', e => { e.preventDefault(); leave(); });
    d.addEventListener('close', () => { [...mine, ...picUrl.values()].forEach(u => URL.revokeObjectURL(u)); d.remove(); resolve(saved); }, { once: true });
    document.body.append(d); d.showModal();
    async function leave() { // never lose the pictures
      if (saved || jobId || !blobs.length || !list.length && !blobs.length) return d.close();
      const r = await act(() => app.store.saveJob({ shelf, row, items: list.map(strip), pics: blobs }), w.kept); d.close(); return r;
    }
    const strip = ({ key, own: _, on, edge, box, unclear, ...x }) => unclear ? { ...x, t: x.t || w.unclear, unclear: true, sure: false } : x;
    const todo = () => list.filter(x => x.on && !x.sure && !x.unclear);
    const total = todo().length;
    function ask() {
      const x = todo()[0]; if (!x) return all();
      const known = h('div', { class: 'sugg' }), i = total - todo().length + 1, u = urlOf(x);
      const f = h('form', { class: 'askone', novalidate: true, onsubmit: e => { e.preventDefault(); const v = val(f, 't'); if (!v) { f.elements.t.focus(); return toast(w.needTitle, { bad: 1 }); } Object.assign(x, { t: v, a: val(f, 'a'), sure: true }); ask(); } },
        h('p', { class: 'step', role: 'status' }, w.askN(i, total)), h('div', { class: 'askpic' }, u ? h('img', { src: u, alt: '' }) : urls.length ? h('img', { src: urls[0], alt: '', class: 'widepic' }) : face(x, 220, { min: 60 })), h('h3', null, w.whatIs),
        field(w.title, { name: 't', value: x.t, dir: 'auto', maxlength: 300 }), known, field(w.author, { name: 'a', value: x.a, dir: 'auto', maxlength: 300 }, w.optional),
        h('div', { class: 'acts stick' }, h('button', { class: 'main' }, w.next), btn(w.cantRead, 'sec', () => { x.unclear = true; ask(); }), btn(w.notBook, 'link', () => { x.on = false; x.gone = true; ask(); })));
      const near = () => { const q = val(f, 't'), r = q.length > 1 ? app.store.search(q).filter(r => r.title && r.title.t !== q).slice(0, 3) : []; fill(known, r.map(r => h('button', { type: 'button', class: 'chip long', onclick: () => { Object.assign(x, { t: r.title.t, a: r.title.a, titleId: r.title.id, sure: true }); ask(); } }, t(r.title.t)))); };
      f.elements.t.addEventListener('input', near); fill(body, f); near(); body.scrollTop = 0; f.elements.t.focus({ preventScroll: true });
    }
    function all() {
      const live = () => list.filter(x => !x.gone), chosen = () => live().filter(x => x.on), books = () => chosen().reduce((n, x) => n + x.n, 0), save = h('button', { type: 'button', class: 'main', onclick: () => mode === 'row' && has ? check() : store() });
      const say = () => { const n = books(); save.textContent = n ? mode === 'row' && has ? w.next : w.saveN(n) : w.save; save.disabled = !n; };
      const line = x => { const box = h('input', { type: 'checkbox', 'aria-label': alt(x), onchange: () => { x.on = box.checked; el.classList.toggle('off', !x.on); say(); } }), n = h('b', { class: 'num' }, x.n); box.checked = x.on;
        const el = h('li', { class: x.on ? '' : 'off' }, h('label', { class: 'tick' }, box, h('i', { 'aria-hidden': 'true' }, icon('check', 20))), h('span', { class: 'hs' }, face(x, 62, { min: 16, src: urlOf(x) })), h('button', { type: 'button', class: 'hx', 'aria-label': `${w.edit}: ${alt(x)}`, onclick: () => edit(x) }, x.unclear ? h('b', { class: 'ti am' }, w.unclear) : t(x.t, 'ti'), x.own ? h('small', { class: 'am' }, w.ownBook) : x.a && t(x.a, 'by')), h('span', { class: 'mini' }, iconBtn(w.less, 'minus', () => { x.n = Math.max(1, x.n - 1); n.textContent = x.n; say(); }), n, iconBtn(w.plus1, 'plus', () => { x.n++; n.textContent = x.n; say(); }))); return el; };
      const ol = h('ol', { class: 'rvlist' }, live().map(line));
      const seg = has && after === undefined && h('div', { class: 'seg2', role: 'radiogroup', 'aria-label': w.onExisting }, [['add', w.addTo, ''], ['row', w.isWhole, w.wholeHow]].map(([m, l, s]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(mode === m), onclick: e => { mode = m; e.currentTarget.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); say(); } }, h('b', null, l), s && h('small', null, s))));
      fill(body, note && h('p', { class: 'notice' }, note), urls.length > 0 && h('div', { class: 'pics', dir: 'rtl', tabindex: 0, 'aria-label': w.photo }, urls.map(u => h('img', { src: u, alt: '' }))), seg, ol, btn(w.addLine, 'sec wideb', () => edit(null), 'plus'), h('div', { class: 'acts stick' }, save, !jobId && blobs.length > 0 && btn(w.later, 'sec', leave)));
      say(); body.scrollTop = 0;
      if (!live().length) edit(null);
    }
    const edit = x => sheet(x ? w.editBook : w.addLine, (box, close) => { const f = h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); const v = val(f, 't'); if (!v) { f.elements.t.focus(); return toast(w.needTitle, { bad: 1 }); } if (x) Object.assign(x, { t: v, a: val(f, 'a'), sure: true, unclear: false, titleId: undefined }); else list.push({ key: list.length, t: v, a: val(f, 'a'), sure: true, on: true, n: 1 }); close(); } }, field(w.title, { name: 't', value: x?.t || '', dir: 'auto', autofocus: true, maxlength: 300 }), field(w.author, { name: 'a', value: x?.a || '', dir: 'auto', maxlength: 300 }, w.optional), h('div', { class: 'acts' }, h('button', { class: 'main' }, w.save))); box.append(f); }).then(() => { if (d.open && list.some(x => !x.gone)) all(); });
    const chosen = () => list.filter(x => x.on && !x.gone).map(strip);
    async function store() {
      const it = chosen(), n = it.reduce((a, x) => a + x.n, 0), b = body.querySelector('.main');
      const r = await act(() => jobId ? app.store.acceptJob(jobId, it, { mode }) : app.store.addItems(shelf, row, it, { after }), null, b); if (r) finish(r, w.added(n, shelfName(shelf), row));
    }
    function finish(r, text) { saved = true; d.close(); app.go(back ?? (app.has3d() && +shelf <= 12 && /^(#\/shop|$)/.test(location.hash) ? '#/shop/' + shelf : `#/shelf/${encodeURIComponent(shelf)}/${row}`)); toast(text, { undo: r?.undo && (() => r.undo()) }); }
    function check() {
      const there = app.snap.rows[`${shelf}-${row}`] || [], c = app.store.compareRow(shelf, row, chosen()), k = w.check, pick = x => c.items.filter(i => i.kind === x), li = (x, sub) => h('li', null, t(x.title || w.unclear, 'ti'), sub && h('small', { class: 'am' }, sub));
      const part = (h2, rows, cls) => rows.length > 0 && h('section', { class: 'cmp ' + cls }, h('h3', null, h2, h('b', null, rows.length)), h('ul', null, rows)), bad = c.missing.length + c.items.filter(x => x.kind !== 'same').length;
      const from = x => { const [s, r] = String(x.from || '').split('-'); return s && r ? `${k.wasIn} ${w.place(shelfName(s), r)}` : ''; }, unclearAt = new Set(list.filter(x => x.unclear).map(x => x.t || w.unclear));
      const send = c.items.map(x => x.kind === 'new' && unclearAt.has(x.title) ? { ...x, unclear: true } : x);
      // thickness of the books whose measure is still a guess, from their neighbours in the same picture
      const cm = there.map(i => { const b = title(i.t); return i.w ?? (b?.est ? undefined : b?.w); }), got = items.pictures ? measureRow(items.pictures, there.map((i, q) => ({ t: title(i.t)?.t ?? '', a: title(i.t)?.a ?? '', n: i.n, w: cm[q] })), match) : new Map(); let ok = 0, open = 0;
      for (const [q, m] of got) { const x = send.find(y => y.id === there[q].id); if (x && m.ok) { x.w = m.w; ok++; } else open++; }
      fill(body, h('div', { class: 'cmpbox' }, h('h2', null, k.title), (ok > 0 || open > 0) && h('p', { class: 'sub' }, [ok > 0 && w.nw.measured(ok), open > 0 && w.nw.notMeasured(open)].filter(Boolean).join(' · ')), !bad && h('p', { class: 'fine' }, icon('check', 40), k.fine), there.length > 3 && c.missing.length > there.length * .4 && h('p', { class: 'notice' }, k.part), part(k.order, pick('moved').map(x => li(x)), 'o'), part(k.missing, c.missing.map(x => li({ title: title(there.find(i => i.id === (x.id ?? x))?.t)?.t })), 'm'), part(k.extra, pick('new').map(x => li(x)), 'e'), part(k.else_, pick('elsewhere').map(x => li(x, from(x))), 'x')), bad > 0 && h('p', { class: 'sub pad' }, k.saveHow), h('div', { class: 'acts stick' }, h('button', { type: 'button', class: 'main', onclick: async e => { const r = await act(() => jobId ? app.store.acceptJob(jobId, send, { mode: 'row' }) : app.store.checkRow(shelf, row, send), null, e.currentTarget); if (r) finish(r, k.done); } }, k.save), btn(w.back, 'sec', allAgain)));
      body.scrollTop = 0;
    }
    const allAgain = () => all();
    todo().length ? ask() : all();
  });
}
