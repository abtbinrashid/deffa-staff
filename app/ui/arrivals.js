// New books: a list comes in, every book gets its place, the person only carries. And the warehouse.
import { app, W, h, fill, t, btn, iconBtn, icon, act, toast, title, shelfName, sheet, field, val, wait, why, pref, pickFile, digits } from './dom.js';
import { face } from './spine.js';
import { plan as floor } from './map.js';
import { plain } from '../core/norm.js';

const raw = () => app.snap.raw, clock = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const door = () => import('../capture/ai.js');
// what this person put aside or refused; forgotten with the lists
const later = new Set(), noPhoto = new Set(); let sold = new Map(), soldAsked = false;
const refused = () => new Set(pref('kept') || []);
const work = () => raw().carry({ refused: refused(), sold });
export const freshCount = () => raw().lines.filter(l => l.state !== 'done').length;
const spineOf = s => title(s.titleId) || { id: plain(s.t), t: s.t, a: s.a };
const secName = id => raw().sections.find(s => s.id === id)?.name || shelfName(id);
const EXT = '.xlsx,.csv,.xls,.pdf,application/pdf,image/*';

// ================================================================ the list comes in
export function newScreen(root) {
  const w = W(), k = w.nw, body = h('div'); let sig = '';
  fill(root, h('div', { class: 'page' }, h('div', { class: 'pagehead' }, h('h1', null, k.title), h('a', { class: 'link', href: '#/store' }, icon('box'), h('span', null, w.st.title))), body));
  const zone = small => { const z = h('div', { class: 'dropz' + (small ? ' small' : '') },
    h('button', { type: 'button', class: 'dropb', onclick: async () => { const f = await pickFile(EXT, true); if (f.length) takeFiles(f); } }, icon('get', small ? 30 : 54), h('b', null, k.drop), h('small', null, k.dropHow)),
    h('div', { class: 'opts' }, btn(k.shoot, 'sec', async () => { const f = await pickFile('image/*', false, 'environment'); if (f.length) takeFiles(f); }, 'cam'), btn(k.hand, 'sec', () => preview({ name: k.hand, items: [], skipped: [] }), 'pen')));
    z.addEventListener('dragover', e => { e.preventDefault(); z.classList.add('over'); }); z.addEventListener('dragleave', () => z.classList.remove('over')); z.addEventListener('drop', e => { e.preventDefault(); z.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) takeFiles(f); }); return z; };
  function draw() {
    const S = raw(), now = JSON.stringify([S.S.arrivals.size, S.lines.map(l => [l.state, l.n, l.sec]), S.toPhoto, [...refused()]]) + S.rows.length; if (now === sig) return; sig = now;
    const p = work(), ask = S.lines.filter(l => l.state === 'ask'), left = p.steps.filter(s => s.kind !== 'shift').reduce((n, s) => n + s.n, 0), photo = S.toPhoto, parts = [];
    if (p.offers.length && !soldAsked) { soldAsked = true; app.store.lastSales().then(m => { sold = m; sig = ''; if (body.isConnected) draw(); }, () => {}); }
    if (ask.length) parts.push(h('section', { class: 'todo1' }, h('h2', null, k.askN(ask.length)), h('p', { class: 'sub' }, ask.slice(0, 3).map(l => l.t).join('، ')), btn(k.askTitle, 'main tall', () => askSections())));
    if (p.offers.length || p.held.length) parts.push(offers(p));
    if (p.steps.length) parts.push(h('section', { class: 'todo1 go' }, h('h2', null, k.leftN(left)), where(p), btn(S.lists.some(l => l.done) ? k.goOn : k.start, ask.length || p.offers.length ? 'sec tall' : 'main tall', () => { later.clear(); app.go('#/carry'); })));
    if (photo.length) parts.push(h('section', { class: 'todo1' }, h('h2', null, k.photos), h('ul', { class: 'plainl' }, photo.map(x => h('li', null, h('span', null, w.place(shelfName(x.shelf), x.row)), btn(k.photoGo, 'sec', () => shoot(x, '#/new'), 'cam'))))));
    const lists = S.lists.filter(l => l.titles); fill(body, parts.length ? parts : lists.length ? h('p', { class: 'fine' }, icon('check', 40), k.allIn) : '', zone(parts.length > 0),
      lists.length > 0 && h('section', { class: 'lists' }, h('h2', { class: 'lh' }, k.lists), lists.map(l => h('div', { class: 'lst' }, h('div', { class: 'hx' }, l.own ? h('b', { class: 'ti' }, k.fromStore) : t(l.name, 'ti'), h('div', { class: 'bar', role: 'img', 'aria-label': k.stepOf(l.done, l.total) }, h('i', { style: `width:${Math.round(l.done / Math.max(1, l.total) * 100)}%` })), h('small', null, l.left ? `${k.stepOf(l.done, l.total)}${l.by ? ' · ' + l.by : ''}` : k.listDone)),
        l.left ? btn(k.dropList, 'link', () => sheet(k.sureDrop(l.left), (box, close) => box.append(h('div', { class: 'acts' }, btn(k.dropList, 'main', () => { close(); act(() => app.store.closeList(l.id, { drop: true }), k.closed); }), btn(w.back, 'sec', () => close()))))) : btn(k.close, 'sec', () => act(() => app.store.closeList(l.id), k.closed))))));
  }
  function where(p) { // which section gets how many, in walking order
    const by = new Map(); let room = 0; for (const s of p.steps) { if (s.kind === 'shift') { room++; continue; } const id = s.kind === 'place' ? s.section : s.kind; by.set(id, (by.get(id) ?? 0) + s.n); }
    return h('ul', { class: 'goes' }, [...by].map(([id, n]) => h('li', null, id === 'store' || id === 'out' ? h('span', null, id === 'store' ? w.st.title : k.sent) : h('span', { class: 'sn' }, h('b', { class: 'no' }, raw().sections.find(s => s.id === id).shelves.map(shelfName).join('، ')), secName(id)), h('b', null, n))), room > 0 && h('li', { class: 'am' }, h('span', null, k.shiftsN(room))));
  }
  function offers(p) {
    const say = o => o.last ? k.lastOne : o.why === 'extra' ? k.extra : k.slow, yes = (l, e) => act(() => app.store.many(l.map(o => o.line ? ['sendLine', { id: o.line, n: o.n }] : ['planOut', { item: o.item, n: o.n }])), k.sent, e.currentTarget), easy = p.offers.filter(o => !o.last), more = p.offers.length > 6 && !offers.all;
    return h('section', { class: 'todo1 full1' }, h('h2', null, p.offers.length ? k.offers : k.held(p.held.length)), p.offers.length > 0 && h('p', { class: 'sub' }, k.offersHow), easy.length > 1 && btn(k.yesAll, 'main tall', e => yes(easy, e)),
      h('ul', { class: 'offl' }, (more ? p.offers.slice(0, 5) : p.offers).map(o => h('li', null, h('div', { class: 'hx' }, t(o.t, 'ti'), h('small', { class: o.last ? 'am' : '' }, `${k.out(o.n, o.of)} · ${say(o)}`), h('small', null, o.line ? k.newOnes : w.place(shelfName(o.shelf), o.row))), h('div', { class: 'wa' }, btn(k.yes, o.last ? 'sec' : easy.length > 1 ? 'sec' : 'main', e => yes([o], e)), btn(k.no, 'link', () => { pref('kept', [...refused(), o.key]); draw(); }))))),
      more && btn(w.st.more(p.offers.length - 5), 'link', () => { offers.all = true; sig = ''; draw(); }),
      !p.offers.length && [h('p', { class: 'sub' }, p.held.slice(0, 4).map(x => x.t).join('، ')), btn(k.heldGo, 'sec tall', e => act(() => app.store.many(p.held.map(x => ['sendLine', { id: x.line }])), k.sent, e.currentTarget), 'box')]);
  }
  if (!freshCount()) pref('kept', []); draw(); return { draw };
}

/** Excel and CSV are read here; PDF and photos go to the reader. Then one look at the list, then save. */
export async function takeFiles(files) {
  const w = W(), k = w.nw, f = files[0], kind = x => /\.(xlsx|csv|tsv|txt|xls)$/i.test(x.name) ? 'table' : /\.pdf$/i.test(x.name) || x.type === 'application/pdf' ? 'pdf' : /^image\//.test(x.type) || /\.(jpe?g|png|webp|heic)$/i.test(x.name) ? 'pic' : null;
  if (!files.every(kind)) return toast(w.err.file, { bad: 1 }); const stop = new AbortController(); let close, line;
  sheet(k.title, (box, c) => { close = c; line = wait(k.reading); box.append(line, h('div', { class: 'acts' }, btn(k.stop, 'sec', () => { stop.abort(); c(); }))); }, { cls: 'waitsheet' }).then(() => stop.abort());
  try {
    let got; if (kind(f) === 'table') got = await app.store.readNew(f);
    else { const { ask } = await door(), { shrink } = await import('../capture/read.js'), sent = await Promise.all(files.slice(0, 8).map(x => kind(x) === 'pdf' ? new Blob([x], { type: 'application/pdf' }) : shrink(x, 2600)));
      const part = v => app.store.newFromRows([['title', 'author', 'publisher', 'isbn', 'quantity', 'price', 'pages', 'subject'], ...v.map(r => [r.title, r.author, r.publisher, r.isbn, r.quantity, r.price, r.pages, r.subject])], f.name);
      try { got = part(await ask('readList', { files: sent }, { signal: stop.signal, onPart: n => { line.lastChild.textContent = k.readN(n); } })); } catch (e) { if (!e.partial?.length || e.code === 'stop') throw e; got = part(e.partial); got.note = w.err[e.code] || w.err.unknown; } }
    if (stop.signal.aborted) return; close(); if (!got.items.length) return toast(k.noBooks, { bad: 1 }); preview(got);
  } catch (e) { if (stop.signal.aborted && e.code === 'stop') return; close?.(); const m = await door(); sheet(k.title, (box, c) => box.append(h('p', { class: 'notice' }, e.code === 'none' ? w.noReader : e.code === 'quota' ? k.listLater(clock(m.opensAt())) : why(e)), h('div', { class: 'acts' }, btn(k.drop, 'main', async () => { const x = await pickFile(EXT, true); c(); if (x.length) takeFiles(x); }, 'file'), btn(k.hand, 'sec', () => { c(); preview({ name: k.hand, items: [], skipped: [] }); }, 'pen')))); }
}

function preview({ name, items, skipped, note }) {
  const w = W(), k = w.nw, list = items.map((x, i) => ({ ...x, key: i, on: !x.odd })).sort((a, b) => !!b.odd - !!a.odd); let seq = list.length;
  const body = h('div', { class: 'rv' }), d = h('dialog', { class: 'full', 'aria-label': k.preview }, h('div', { class: 'fulltop' }, iconBtn(w.close, 'x', () => d.close()), h('h2', null, k.preview)), body);
  d.addEventListener('close', () => d.remove(), { once: true }); document.body.append(d); d.showModal();
  const save = h('button', { type: 'button', class: 'main', onclick: go }), say = () => { const n = list.filter(x => x.on).reduce((s, x) => s + x.n, 0); save.textContent = k.saveN(n); save.disabled = !n; };
  function line(x) {
    const box = h('input', { type: 'checkbox', 'aria-label': x.t, onchange: () => { x.on = box.checked; el.classList.toggle('off', !x.on); say(); } }), n = h('b', { class: 'num' }, x.n); box.checked = x.on; const step = q => { x.n = Math.max(1, Math.min(999, x.n + q)); n.textContent = x.n; say(); };
    const info = [x.have ? k.have(x.have) : '', x.stock ? k.stock(x.stock) : '', !x.have && x.sec ? secName(x.sec) : ''].filter(Boolean).join(' · ');
    const el = h('li', { class: x.on ? '' : 'off' }, h('label', { class: 'tick' }, box, h('i', { 'aria-hidden': 'true' }, icon('check', 20))), h('button', { type: 'button', class: 'hx', 'aria-label': `${w.edit}: ${x.t}`, onclick: () => edit(x) }, t(x.t, 'ti'), x.odd ? h('small', { class: 'am' }, k.odd) : x.a && t(x.a, 'by'), info && h('small', { class: 'sg' }, info)), h('span', { class: 'mini' }, iconBtn(w.less, 'minus', () => step(-1)), n, iconBtn(w.plus1, 'plus', () => step(1)))); return el;
  }
  function draw() {
    fill(body, name && name !== k.hand && h('p', { class: 'sub' }, t(name)), note && h('p', { class: 'notice' }, note), h('ol', { class: 'rvlist' }, list.map(line)), btn(w.addLine, 'sec wideb', () => edit(null), 'plus'),
      skipped.length > 0 && h('details', { class: 'skipd' }, h('summary', null, k.left(skipped.length)), h('ul', null, skipped.slice(0, 60).map(s => h('li', null, h('small', null, k.why[s.why] || s.why), ' ', t(s.text))))), h('div', { class: 'acts stick' }, save)); say();
  }
  const edit = x => sheet(x ? w.editBook : w.addLine, (box, close) => { const f = h('form', { novalidate: true, onsubmit: e => { e.preventDefault(); const v = val(f, 't'); if (!v) { f.elements.t.focus(); return toast(w.needTitle, { bad: 1 }); } const p = +digits(val(f, 'pages')), y = { t: v, a: val(f, 'a'), pub: val(f, 'pub') || undefined, pages: p > 3 ? p : undefined }, { tid, have, stock, sec, sure, by, odd, ...old } = x ?? { n: 1, key: seq++, on: true }, [z] = app.store.enrich([{ ...old, ...y, on: true }]); if (x) { for (const q of ['tid', 'have', 'stock', 'sec', 'sure', 'by', 'odd']) delete x[q]; Object.assign(x, z); } else list.push(z); close(); draw(); } },
    field(w.title, { name: 't', value: x?.t || '', dir: 'auto', autofocus: true, maxlength: 300 }), field(w.author, { name: 'a', value: x?.a || '', dir: 'auto', maxlength: 300 }, w.optional), h('div', { class: 'two' }, field(k.pub, { name: 'pub', value: x?.pub || '', dir: 'auto', maxlength: 120 }, w.optional), field(k.pages, { name: 'pages', value: x?.pages || '', inputmode: 'numeric', dir: 'ltr' }, w.optional)), h('div', { class: 'acts' }, h('button', { class: 'main' }, w.save))); box.append(f); });
  async function go() { const v = list.filter(x => x.on), n = v.reduce((s, x) => s + x.n, 0), r = await act(() => app.store.saveNew(name || k.title, v), k.took(n), save); if (r) { d.close(); app.go('#/new'); await sortOut(); } }
  draw(); if (!list.length) edit(null);
}

// ================================================================ in which section?
/** The helper answers what it can; only what it is not sure of is asked. */
async function sortOut() {
  const w = W(), k = w.nw, open = raw().lines.filter(l => l.state === 'ask' && !l.sec); let note = '';
  if (open.length) {
    const { ask, opensAt } = await door(), secs = raw().sections.filter(s => !s.house).map(({ id, name }) => ({ id, name })), stop = new AbortController(); let close, line, got = [];
    sheet(k.title, (box, c) => { close = c; line = wait(k.sorting); box.append(line, h('div', { class: 'acts' }, btn(k.stop, 'sec', () => c()))); }, { cls: 'waitsheet' }).then(() => stop.abort());
    try { got = await ask('chooseSection', { titles: open.map(({ t: x, a, pub, sub }) => ({ t: x, a, pub, sub })), sections: secs }, { signal: stop.signal, onPart: (n, all) => { line.lastChild.textContent = `${k.sorting} ${k.stepOf(n, all)}`; } }); }
    catch (e) { got = e.partial ?? []; note = e.code === 'none' ? k.noAi : e.code === 'quota' ? k.aiLater(clock(opensAt())) : e.code === 'stop' ? '' : w.err[e.code] || w.err.unknown; }
    const put = open.flatMap((l, i) => got[i]?.sec ? [['setLine', { id: l.id, sec: got[i].sec, sure: got[i].sure, why: got[i].why }]] : []); if (put.length) await act(() => app.store.many(put)); close(); await new Promise(r => setTimeout(r, 30));
  }
  if (raw().lines.some(l => l.state === 'ask')) askSections(note);
}
/** One book at a time: our guess is the big button, the other sections stand under it. */
export function askSections(note = '') {
  const w = W(), k = w.nw, all = raw().lines.filter(l => l.state === 'ask'), total = all.length; let i = 0; if (!total) return;
  const body = h('div', { class: 'rv' }), d = h('dialog', { class: 'full', 'aria-label': k.askTitle }, h('div', { class: 'fulltop' }, iconBtn(w.close, 'x', () => d.close()), h('h2', null, k.askTitle)), body); d.addEventListener('close', () => d.remove(), { once: true }); document.body.append(d); d.showModal();
  if (all.some(l => !l.sec) && !note) door().then(m => m.canAsk()).then(y => { if (y && d.open) body.querySelector('.tryai')?.removeAttribute('hidden'); }, () => {});
  function one() {
    const l = all[i]; if (!l) return d.close(); const secs = raw().sections, g = l.sec && secs.find(s => s.id === l.sec), next = async (f, text) => { const r = await act(f, text); if (r) { i++; one(); } };
    const pick = s => next(() => app.store.setLine(l.id, { sec: s.id, sure: true, learn: true, why: '' }), k.secDone(l.t, s.name));
    fill(body, h('div', { class: 'askone' }, h('p', { class: 'step', role: 'status' }, k.stepOf(i + 1, total)), note && i === 0 && h('p', { class: 'notice' }, note),
      h('div', { class: 'askbook' }, h('span', { class: 'hs' }, face(spineOf(l), 96, { min: 26 })), h('div', null, h('h3', null, t(l.t)), l.a && h('p', null, t(l.a)), (l.pub || l.sub) && h('small', null, [l.pub, l.sub].filter(Boolean).join(' · ')))),
      g && [h('button', { type: 'button', class: 'guess', onclick: () => pick(g) }, h('small', null, k.guess), h('b', null, g.name), l.why && h('small', null, l.why)), h('p', { class: 'fl' }, k.others)],
      h('div', { class: 'secs' }, secs.filter(s => s !== g).map(s => h('button', { type: 'button', class: 'secb', onclick: () => pick(s) }, h('b', { dir: 'rtl' }, s.shelves.map(shelfName).join('، ')), h('span', null, s.name)))),
      l.a && h('p', { class: 'sub' }, k.learn), h('div', { class: 'acts' }, btn(k.tryAi, 'sec tryai', () => { d.close(); sortOut(); }, null, { hidden: true }), btn(k.toStore, 'link', () => next(() => app.store.sendOff({ line: l.id, n: l.n }), k.sent), 'box'), btn(k.notComing, 'link', () => next(() => app.store.dropLine(l.id), k.gone(l.t)), 'x')))); body.scrollTop = 0;
  }
  one();
}

// ================================================================ carrying: one thing at a time, one big button
export function carryScreen(root) {
  const w = W(), k = w.nw, body = h('div', { class: 'carry' }); let sig = '', prev = null, did = 0;
  fill(root, body);
  const box = document.getElementById('toast'); if (box) box.hidden = true; // here every step has its own undo under the button
  const steps = () => { const v = work().steps, now = v.filter(s => !later.has(s.key)); return [now, v.length - now.length]; };
  async function done(f, text, e, n = 1) { const b = e.currentTarget; const r = await act(f, null, b); if (!r) { sig = ''; return draw(); } prev = { go: r.undo, n, text }; did += n; sig = ''; draw(); }
  function draw() {
    const [v, put] = steps(), s = v[0], photo = raw().toPhoto.find(x => !noPhoto.has(x.shelf + '-' + x.row) && !v.some(q => q.kind !== 'store' && (q.kind === 'shift' ? [q.from, q.to] : [q]).some(y => y.shelf === x.shelf && y.row === x.row)) && (!s || did > 0));
    const now = JSON.stringify([s?.key, s?.n, s?.after, s?.row, photo, v.length, put, app.lang]); if (now === sig) return; sig = now; root.scrollTop = 0;
    const left = v.filter(x => x.kind === 'place').length;
    const top = h('div', { class: 'ctop' }, h('a', { class: 'ib', href: '#/new', 'aria-label': w.back }, icon('back')), h('div', { class: 'bar', role: 'progressbar', 'aria-label': k.leftN(left), 'aria-valuemin': 0, 'aria-valuemax': did + v.length, 'aria-valuenow': did }, h('i', { style: `width:${Math.round(did / Math.max(1, did + v.length) * 100)}%` })), h('b', null, v.length ? k.stepOf(did + 1, did + v.length) : ''));
    const foot = (big, ...more) => h('div', { class: 'acts stick cfoot' }, big, more, prev && h('div', { class: 'prev' }, h('span', { role: 'status' }, icon('check', 18), t(prev.text)), btn(w.undo, 'link', async () => { const u = prev; prev = null; did = Math.max(0, did - u.n); noPhoto.clear(); sig = ''; await act(u.go); draw(); }, 'undo'))), aside = key => btn(k.later, 'sec', () => { later.add(key); sig = ''; draw(); });
    if (photo) return fill(body, top, h('div', { class: 'cin mid' }, icon('cam', 64), h('h1', null, k.photo(shelfName(photo.shelf), photo.row)), h('p', { class: 'sub' }, k.photoHow)), foot(btn(k.photoGo, 'main', () => shoot(photo, '#/carry'), 'cam'), btn(k.later, 'sec', () => { noPhoto.add(photo.shelf + '-' + photo.row); sig = ''; draw(); })));
    if (!s) return fill(body, top, h('div', { class: 'cin mid' }, h('p', { class: 'fine' }, icon('check', 64), put ? k.laterN(put) : k.allIn)), foot(put ? btn(k.goOn, 'main', () => { later.clear(); sig = ''; draw(); }) : h('a', { class: 'main', href: '#/new' }, w.ok)));
    if (s.kind === 'store') { const g = v.filter(x => x.kind === 'store'); return fill(body, top, h('div', { class: 'cin' }, h('h1', { class: 'ch' }, icon('box', 34), k.carry), h('ul', { class: 'offl' }, g.map(x => h('li', null, h('span', { class: 'hs' }, face(spineOf(x), 60, { min: 16 })), h('div', { class: 'hx' }, t(x.t, 'ti'), h('small', null, k.copies(x.n))))))), foot(btn(k.carriedB, 'main', e => done(() => app.store.many(g.map(x => ['storeLine', { id: x.line }])), k.carried, e, g.length), 'check'))); }
    if (s.kind === 'shift') return fill(body, top, h('div', { class: 'cin' }, sign(s.from), h('h1', { class: 'ch' }, icon('move', 34), k.room), h('p', { class: 'big1' }, k.take(s.n, s.end, s.from.row)), h('p', null, k.fromTo(s.first, s.last)), h('p', { class: 'big1 am' }, k.giveTo(s.end, shelfName(s.to.shelf), s.to.row, s.to.shelf !== s.from.shelf)), rowsPic(s)), foot(btn(k.moved, 'main', e => done(() => app.store.didStep(s), k.movedDone, e), 'check'), aside(s.key)));
    const b = spineOf(s), out = s.kind === 'out';
    fill(body, top, h('div', { class: 'cin' }, sign(s), h('div', { class: 'who' }, h('h1', null, t(s.t)), (b.a || s.n > 1) && h('p', null, b.a && t(b.a), s.n > 1 && h('b', { class: 'many1' }, k.copies(s.n)))), out ? h('p', { class: 'big1' }, k.takeOffN(s.n)) : s.join ? h('p', { class: 'big1' }, k.join(s.have)) : s.right || s.left ? h('p', { class: 'btw' }, s.right && s.left ? [w.between, ' ', q(s.right), ' ', w.andB, app.lang === 'ar' ? '' : ' ', q(s.left)] : s.right ? w.work.after(s.right) : [w.firstRight, ' · ', k.before, ' ', q(s.left)]) : '', !out && !s.counted && !s.join && h('p', { class: 'notice' }, k.uncounted), !out && (s.right || s.left || s.join) && scene(s, b), !out && !(s.right || s.left || s.join) && h('div', { class: 'alone' }, face(b, 110, { min: 34, n: s.n })), h('div', { class: 'cmap' }, floor(app.snap.shelves, s.shelf))),
      foot(btn(out ? k.off : k.put(s.n), 'main', e => done(() => app.store.didStep(s), out ? k.offDone : k.putDone(s.t), e), 'check'), aside(s.key)));
  }
  const q = x => h('b', null, '«', t(x), '»');
  function sign(p) { return h('div', { class: 'place two' }, raw().S.shop.shelves.find(x => x.id === p.shelf)?.section && h('span', { class: 'sect' }, raw().S.shop.shelves.find(x => x.id === p.shelf).section), cell(w.shelf, shelfName(p.shelf), ''), cell(w.row, p.row, w.fromTop)); }
  const cell = (a, n, c) => h('span', { class: 'cell' }, h('small', null, a), h('b', null, n), h('small', null, c || ' '));
  function scene(s, b) { const side = (id, name, where, none) => h('div', { class: 'nb ' + (name ? '' : 'none') }, name ? face(title(id) || { id: name, t: name }, 104, { min: 24 }) : h('i', { class: 'wood' }), h('span', { class: 'cap' }, name ? [h('small', null, where), t(name)] : h('small', null, none)));
    return h('div', { class: 'scene', dir: 'rtl' }, side(s.rightId, s.right, w.rightOf, w.edge), h('div', { class: 'nb me' }, face(b, 122, { min: 34, n: s.n + s.have }), h('span', { class: 'cap' })), side(s.leftId, s.left, w.leftOf, w.rowEnd)); }
  function rowsPic(s) { const v = s.ids.slice(0, 7).map(id => raw().itemTitle(id)).map(title).filter(Boolean); return h('div', { class: 'handful', dir: 'rtl', 'aria-hidden': 'true' }, v.map(b => face(b, 92, { min: 20 }))); }
  draw(); return { draw };
}
/** A photo of a finished row: order, spines and thickness; then back to where we were. */
const shoot = (x, to) => app.capture({ kind: 'row', shelf: x.shelf, row: x.row, whole: true, back: to });

// ================================================================ the warehouse
export function storeScreen(root) {
  const w = W(), k = w.st, out = h('div'), sum = h('small'), q = h('input', { type: 'search', placeholder: k.find, 'aria-label': k.find, autocomplete: 'off' }); let sig = '', most = 60;
  fill(root, h('div', { class: 'page' }, h('div', { class: 'pagehead' }, h('a', { class: 'ib', href: '#/more', 'aria-label': w.back }, icon('back')), h('h1', null, k.title, sum), h('a', { class: 'link', href: '#/new' }, h('span', null, w.nw.title))), h('div', { class: 'askbox stf' }, icon('find'), q), out)); q.addEventListener('input', () => { most = 60; draw(); });
  const row = x => h('li', null, h('button', { type: 'button', class: 'strow', onclick: () => stockSheet(x.id) }, h('span', { class: 'hx' }, t(x.title, 'ti'), h('small', { class: x.shelf === 1 ? 'am' : '' }, [k.onShelf(x.shelf), x.cartons && k.cartons(x.cartons)].filter(Boolean).join(' · '))), h('b', { class: 'num' }, x.n)));
  function draw() {
    const all = raw().warehouse, v = plain(q.value), hit = v ? all.filter(x => v.split(' ').every(p => plain(x.title + ' ' + x.author).includes(p))) : all, now = JSON.stringify([all.map(x => [x.id, x.n, x.shelf, x.cartons]), v, most]); if (now === sig) return; sig = now;
    sum.textContent = all.length ? k.total(all.length, all.reduce((n, x) => n + x.n, 0)) : ''; q.parentNode.hidden = !all.length; const low = v ? [] : raw().low, bring = btn(k.in, all.length ? 'sec wideb' : 'main wideb', importStock, 'file');
    fill(out, !all.length && h('div', { class: 'empty' }, icon('box', 48), h('p', null, k.none), h('small', null, k.noneHow)), low.length > 0 && [h('h2', { class: 'lh' }, k.low), h('ul', { class: 'stl' }, low.slice(0, 8).map(row))], all.length > 0 && !hit.length && h('p', { class: 'empty' }, k.noHit), hit.length > 0 && [low.length > 0 && h('h2', { class: 'lh' }, k.title), h('ul', { class: 'stl' }, hit.filter(x => !low.slice(0, 8).includes(x)).slice(0, most).map(row))], hit.length > most && btn(k.more(Math.min(60, hit.length - most)), 'link wideb', () => { most += 60; draw(); }), bring);
  }
  draw(); return { draw };
}
const stepper = (label, n, lo, hi, on) => { const b = h('input', { class: 'num', inputmode: 'numeric', dir: 'ltr', value: n, 'aria-label': label, onchange: () => set(+digits(b.value)) }), set = v => { n = Math.max(lo, Math.min(hi, Number.isInteger(v) ? v : n)); b.value = n; on?.(n); }; return Object.assign(h('div', { class: 'stepper' }, h('span', null, label), iconBtn(W().less, 'minus', () => set(n - 1), 'st'), b, iconBtn(W().plus1, 'plus', () => set(n + 1), 'st')), { get: () => { set(+digits(b.value)); return n; } }); };
/** One title in the warehouse: bring some to the shelf, or put the count right. */
export function stockSheet(id) {
  const w = W(), k = w.st, b = title(id), d = raw().S.warehouse.get(id); if (!b || !d) return;
  return sheet(k.title, (box, close) => {
    const go = btn(k.bringN(1), 'main tall', async e => { const r = await act(() => app.store.fromStore(id, n.get()), null, e.currentTarget); if (!r) return; close(); toast(k.brought, { undo: () => r.undo() }); app.go('#/new'); await new Promise(q => setTimeout(q, 30)); if (raw().lines.some(l => l.state === 'ask' && l.tid === id)) askSections(); }), n = stepper(k.howMany, 1, 1, Math.min(999, d.n), v => { go.lastChild.textContent = k.bringN(v); });
    const c = stepper(k.count, d.n, 0, 99999), ct = stepper(k.cartonsL, d.cartons ?? 0, 0, 999);
    box.append(h('div', { class: 'bs' }, face(b, 110, { min: 30 }), h('div', null, h('h3', null, t(b.t)), b.a && h('p', null, t(b.a)), h('p', { class: 'sub' }, `${w.nw.stock(d.n)} · ${k.onShelf(raw().onShelf(id))}`))), n, h('div', { class: 'acts' }, go), h('details', { class: 'skipd' }, h('summary', null, k.count), c, ct, h('div', { class: 'acts' }, btn(k.saveCount, 'sec tall', async e => { if (await act(() => app.store.setStock(id, c.get(), ct.get()), k.counted, e.currentTarget)) close(); }))));
  }, { cls: 'book' });
}
/** From a book on the shelf: some or all copies go to the warehouse. */
export function sendSheet(item) {
  const w = W(), k = w.st, b = title(item.t); return sheet(k.send, (box, close) => { const go = btn(k.sendN(1), 'main tall', async e => { if (await act(() => app.store.toStore(item.id, n.get()), k.sentDone(b.t), e.currentTarget)) close(); }), last = h('p', { class: 'notice', hidden: item.n > 1 }, w.nw.lastOne), n = stepper(k.howMany, 1, 1, item.n, v => { go.lastChild.textContent = k.sendN(v); last.hidden = v < item.n; }); box.append(h('h3', null, t(b.t)), n, last, h('div', { class: 'acts' }, go)); });
}
async function importStock() {
  const w = W(), x = w.xl, [f] = await pickFile('.xlsx,.csv', false); if (!f) return; let p; try { p = await app.store.importStock(f); } catch (e) { return toast(w.err[e.why] || x.badFile, { bad: 1 }); }
  sheet(w.st.in, (box, close) => { const n = p.summary, any = n.add + n.change + n.remove; box.append(h('div', { class: 'sums' }, ['add', 'change', 'remove', 'unknown'].map(q => h('div', { class: `sum ${q}${n[q] ? '' : ' zero'}` }, h('b', null, n[q]), h('span', null, x[q])))), any ? '' : h('p', { class: 'fine' }, x.nothing), h('ul', { class: 'imp' }, p.lines.slice(0, 80).map(l => h('li', { class: l.kind }, t(l.text)))), h('div', { class: 'acts stick' }, any > 0 && btn(x.apply, 'main', async e => { if (await act(() => p.apply(), x.done, e.currentTarget)) close(); }))); });
}
