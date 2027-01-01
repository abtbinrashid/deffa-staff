// People, Excel, labels, cashier, settings.
import { app, W, h, fill, t, btn, icon, act, title, sheet, toast, pref, pickFile, saveFile, wait, today, field, why } from './dom.js';
import { face, alt } from './spine.js';
import { shelfBooks, rowItems, rowsFor } from './shelves.js';
import { places } from './find.js';
import { plain } from '../core/norm.js';

export function moreScreen(root, kind, arg) {
  const w = W(), m = w.more, body = h('div'), owner = app.me?.role === 'owner';
  const head = kind ? h('div', { class: 'pagehead' }, h('a', { class: 'ib', href: '#/more', 'aria-label': w.back }, icon('back')), h('h1', null, m[kind] || m.title)) : h('div', { class: 'pagehead' }, h('h1', null, m.title), app.me?.name && h('span', { class: 'sub' }, t(app.me.name)));
  fill(root, h('div', { class: 'page' }, head, body));
  if (!kind) {
    const rows = [owner && ['people', 'people'], ['subjects', 'kinds', '#/subjects'], ['lesson', 'video', '#/guide'], ['excel', 'file'], ['store', 'box', '#/store'], ['labels', 'tag'], ['cashier', 'cash'], ['archive', 'flag', '#/work/archive'], owner && ['history', 'clock'], ['settings', 'gear']].filter(Boolean);
    fill(body, h('nav', { class: 'piles' }, rows.map(([k, ic, to]) => h('a', { href: to || '#/more/' + k }, icon(ic, 28), h('span', null, k === 'subjects' ? w.subj.title : k === 'lesson' ? w.lesson.title : m[k]), k === 'people' && h('b', { class: 'wn', hidden: true }), icon('back')))), btn(w.signOut, 'sec wideb', () => app.signOut(), 'out'));
    const count = () => { const n = app.waiting || 0, e = body.querySelector('.wn'); if (e) { e.hidden = !n; e.textContent = n; } }; count();
    return { draw: count };
  }
  return ({ people, excel, labels, cashier, history: changes, settings })[kind]?.(body, arg) || { draw() {} };
}
function people(body) {
  const w = W(), p = w.people; if (app.me?.role !== 'owner') { fill(body, h('p', { class: 'empty' }, w.err.denied)); return; } fill(body, wait(p.loading));
  const row = (x, ...a) => h('li', { class: 'wk' }, h('div', { class: 'hx' }, t(x.name || x.email, 'ti'), h('small', { dir: 'ltr' }, x.email)), h('div', { class: 'wa' }, a)), S = app.store.members, me = x => x.uid === app.me?.uid, nm = x => x.name || x.email;
  const when = at => new Date(at).toLocaleString(app.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const go = async (f, b) => { if (await act(f, p.done, b)) load(); };
  const asks = x => h('li', { class: 'wk' }, h('div', { class: 'hx' }, h('b', { class: 'ti', dir: 'auto' }, p.wants(nm(x))), h('small', { dir: 'ltr' }, x.email), h('small', null, `${p.asked} ${when(x.at)}`)), h('div', { class: 'wa' }, btn(p.approve, 'main', e => go(() => S.approve(x.uid), e.currentTarget), 'check'), btn(p.refuse, 'link', () => go(() => S.refuse(x.uid)))));
  async function load() {
    let l; try { l = await S.list(); } catch (e) { return fill(body, h('p', { class: 'empty', role: 'alert' }, why(e)), btn(w.again, 'main wideb', load)); }
    const of = (...r) => l.filter(x => r.includes(x.role)), wt = of('waiting'), tm = of('owner', 'staff'), door = await S.signups().catch(() => null);
    const out = (k, label) => of(k).length > 0 && [h('h2', { class: 'lh' }, label), h('ul', { class: 'wlist' }, of(k).map(x => row(x, btn(p.approve, 'link', () => go(() => S.approve(x.uid))), btn(p.again, 'link', () => go(() => S.forget(x.uid))))))];
    fill(body, h('h2', { class: 'lh', role: 'status' }, wt.length ? p.count(wt.length) : p.waiting), wt.length ? h('ul', { class: 'wlist' }, wt.map(asks)) : h('p', { class: 'sub pad' }, p.nobody),
      h('h2', { class: 'lh' }, p.team), h('ul', { class: 'wlist' }, tm.map(x => row(x, h('b', { class: 'stt' }, me(x) ? `${p[x.role]}، ${p.you}` : p[x.role]), !me(x) && [btn(x.role === 'owner' ? p.makeStaff : p.makeOwner, 'link', () => go(() => S.setRole(x.uid, x.role === 'owner' ? 'staff' : 'owner'))), btn(p.handOver, 'link', () => sure(p.sureHand(nm(x)), p.handOver, () => act(() => S.handOver(x.uid), p.done).then(ok => { if (ok) app.go('#/find'); }))), btn(p.remove, 'link', () => sure(p.sure(nm(x)), p.remove, () => go(() => S.remove(x.uid))))]))),
      out('refused', p.refused), out('removed', p.removed), door && doorBox(door));
  }
  load(); let first = true, ids = ''; const stop = S.waiting?.(l => { const k = l.map(x => x.uid).join(); if (!first && k !== ids) load(); first = false; ids = k; });
  return { draw() {}, leave() { stop?.(); } };
  function doorBox(d) {
    const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': p.door }, [[true, p.doorOpen], [false, p.doorShut]].map(([v, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === d.open), onclick: async e => { const b = e.currentTarget; if (await act(() => S.signups({ open: v }), w.saved, b)) seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b))); } }, l)));
    return h('div', { class: 'forget' }, h('h2', null, p.door), seg);
  }
}
function excel(body) {
  const w = W(), x = w.xl, out = h('div', { class: 'preview' });
  fill(body, act2('get', x.out, x.outHow, () => making(() => app.store.exportExcel(), `deffa-${today()}.xlsx`)), act2('put', x.in, x.inHow, async () => { const [f] = await pickFile('.xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv'); if (f) preview(() => app.store.importExcel(f), out); }), out,
    app.me?.role === 'owner' && app.store.about && act2('put', w.ab.file, w.ab.fileHow, async () => { const [f] = await pickFile('.json,application/json'); if (f) bringAbout(f, out); }));
}
function cashier(body) {
  const w = W(), c = w.cash, out = h('div', { class: 'preview' }), sold = h('ol', { class: 'wlist soldlist' });
  let total = 0; const num = h('b', { class: 'bignum' }, 0);
  const sell = async code => { const id = app.store.byCode(code); if (!id) return toast(c.noCode(code), { bad: 1 }); if (!places(id).length) return toast(`${c.noneLeft}: ${alt(title(id))}`, { bad: 1 }); const b = title(id), r = await act(() => app.store.sell(id, 1)); if (!r) return; total++; num.textContent = total; const li = h('li', { class: 'wk' }, h('span', { class: 'hs' }, face(b, 54, { min: 14 })), h('div', { class: 'hx' }, t(alt(b), 'ti'), b.price != null && h('small', null, b.price)), h('div', { class: 'wa' }, btn(w.undo, 'link', async e => { e.currentTarget.disabled = true; try { await r.undo(); li.remove(); total--; num.textContent = total; } catch (x) { toast(why(x), { bad: 1 }); } }, 'undo'))); sold.prepend(li); };
  app.onScan = sell; const f = app.store.cashier.formats || [];
  const sel = f.length > 1 && h('label', { class: 'field' }, h('span', { class: 'fl' }, c.format), h('select', { name: 'fmt' }, f.map(x => h('option', { value: x.id }, x.name))));
  fill(body, h('section', { class: 'till' }, h('div', null, h('h2', null, c.sellMode), h('p', { class: 'sub' }, c.sellHow)), num, btn(c.camScan, 'main', async () => { const { scanCode } = await import('../capture/barcode.js'); scanCode({ again: true, onCode: sell }); }, 'scan')), sold,
    act2('put', c.in, c.inHow, async () => { const [x] = await pickFile('.csv,.xlsx,.txt,text/csv'); if (x) preview(() => app.store.cashier.importSales(x), out); }), out, sel, act2('get', c.out, c.outHow, () => { const id = sel ? sel.querySelector('select').value : f[0]?.id; making(() => app.store.cashier.export(id), `deffa-cashier-${today()}.csv`); }));
  return { draw() {}, leave() { app.onScan = null; } };
}
function labels(body, one) {
  const w = W(), l = w.lb, on = new Set(one ? [one] : []), S = app.snap.shelves.filter(shelfBooks); let s = one ? S.find(x => String(x.id) === String(places(one)[0]?.shelf)) || S[0] : S[0];
  const chips = h('div', { class: 'chips', dir: 'rtl', role: 'radiogroup', 'aria-label': w.shelf }), list = h('ul', { class: 'wlist lab' }), go = btn('', 'main', print, 'tag'), all = h('input', { type: 'checkbox' });
  const ids = () => { const o = []; for (const r of s ? rowsFor(s) : []) for (const i of rowItems(s.id, r)) if (!o.includes(i.t)) o.push(i.t); return o; };
  const say = () => { go.querySelector('span').textContent = on.size ? l.print(on.size) : l.printNone; go.disabled = !on.size; all.checked = ids().every(i => on.has(i)); };
  const tick = (b, lab) => h('label', { class: 'tick' }, b, h('i', { 'aria-hidden': 'true' }, icon('check', 20)), lab);
  function paint() {
    fill(chips, S.map(x => h('button', { type: 'button', role: 'radio', class: 'chip', 'aria-checked': String(x === s), 'aria-label': w.shelfN(x.label), onclick: () => { s = x; paint(); } }, x.label)));
    const L = ids(); if (one && L.includes(one)) L.splice(L.indexOf(one), 1), L.unshift(one);
    fill(list, L.map(id => { const b = title(id), c = h('input', { type: 'checkbox', onchange: () => { c.checked ? on.add(id) : on.delete(id); say(); } }); c.checked = on.has(id); return h('li', { class: 'wk' }, tick(c, h('span', { class: 'hx' }, t(alt(b), 'ti'), h('small', { dir: 'ltr' }, b?.isbn || b?.code || l.noCode)))); })); say();
  }
  all.addEventListener('change', () => { ids().forEach(i => all.checked ? on.add(i) : on.delete(i)); paint(); });
  async function print() { const p = open('', '_blank'); if (!p) return toast(l.popup, { bad: 1 }); p.document.write(`<p style="font:20px sans-serif">${l.making}</p>`); try { const html = await app.store.labels([...on]); p.document.open(); p.document.write(html); p.document.close(); p.addEventListener('load', () => p.print()); setTimeout(() => { try { p.print(); } catch { /* closed */ } }, 500); } catch (e) { p.close(); toast(why(e), { bad: 1 }); } }
  if (!S.length) { fill(body, h('p', { class: 'empty' }, w.none)); return; }
  fill(body, h('p', { class: 'sub pad' }, l.how), chips, h('div', { class: 'wk allof' }, tick(all, h('b', { class: 'ti' }, l.pickShelf))), list, h('div', { class: 'acts stick' }, go)); paint();
}
function settings(body) {
  const w = W(), s = w.set, seg = (label, opts, cur, f) => h('div', { class: 'setrow' }, h('span', { id: 'l' + label.length }, label), h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }, opts.map(([v, l]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === cur), onclick: e => { e.currentTarget.parentNode.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); f(v); } }, l))));
  fill(body, seg(s.lang, [['ar', 'العربية'], ['en', 'English']], app.lang, v => app.setLang(v)), seg(s.speak, [[true, s.on], [false, s.off]], pref('speak') !== false, v => pref('speak', v)), seg(s.from, [['counter', w.mapCounter], ['door', w.mapDoor]], pref('from') === 'door' ? 'door' : 'counter', v => pref('from', v)),
    h('div', { class: 'setrow' }, h('span', null, s.guideAgain), btn(w.yes, 'sec', () => { pref('guide', 0); toast(s.guideOn); })), h('p', { class: 'sub pad' }, s.voiceNote),
    h('div', { class: 'forget' }, h('p', null, s.forgetHow), btn(s.forget, 'sec', () => sure(s.forget + '؟'.repeat(app.lang === 'ar' ? 1 : 0), s.forgetGo, () => app.forget()), 'out')));
}
/** Introductions and covers made elsewhere: {books: [{id, t, a, about, cover: {d: base64, w, h}}]}. A book is found by its number, or by title and author. */
async function bringAbout(file, out) {
  const w = W(), a = w.ab, say = h('p', { class: 'wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), h('span', null, w.xl.readingF)); fill(out, say);
  try {
    const list = JSON.parse(await file.text()).books, T = app.snap.raw.titles, key = (t, a) => plain(t) + '|' + plain(a ?? ''), by = new Map([...T.values()].map(b => [key(b.t, b.a), b.id])), put = [];
    for (const x of list) { const id = T.has(x.id) ? x.id : by.get(key(x.t, x.a)); if (id) put.push({ id, about: x.about, ...(x.cover ? { cover: { d: Uint8Array.from(atob(x.cover.d), c => c.charCodeAt(0)), w: x.cover.w, h: x.cover.h } } : {}) }); }
    await app.store.about.many(put, (i, n) => { say.lastChild.textContent = a.fileAt(i, n); }); fill(out, h('p', { class: 'fine' }, icon('check', 40), a.fileDone(put.length)));
  } catch (e) { console.warn('file', e); fill(out, h('p', { class: 'empty', role: 'alert' }, e instanceof SyntaxError || e instanceof TypeError ? w.xl.badFile : why(e))); }
}
/** Who changed what, newest first, each with its way back. What the librarian does by itself stands here too. */
function changes(body) {
  const w = W(), c = w.chg; fill(body, wait(w.loading)); let over = false;
  const names = l => { const b = JSON.parse(l.b), a = JSON.parse(l.a), ids = new Set([...Object.keys(a.titles ?? {}), ...Object.keys(b.titles ?? {})]); for (const k of new Set([...Object.keys(a.rows ?? {}), ...Object.keys(b.rows ?? {})])) { const at = v => new Map((v ?? []).map(x => [x.id, x])), A = at(a.rows?.[k]), B = at(b.rows?.[k]); for (const [i, x] of [...A, ...B]) if (A.get(i)?.n !== B.get(i)?.n) ids.add(x.t); } return [...ids].map(title).filter(Boolean).map(alt); };
  const when = at => new Date(at).toLocaleString(app.lang === 'ar' ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  async function load() {
    let l; try { l = await app.store.log({ limit: 60 }); } catch (e) { return fill(body, h('p', { class: 'empty', role: 'alert' }, why(e)), btn(w.again, 'main wideb', load)); } if (over) return;
    fill(body, l.length ? h('ul', { class: 'wlist' }, l.map(x => { let n = []; try { n = names(x); } catch { /* an old line */ } return h('li', { class: 'wk' }, h('div', { class: 'hx' }, h('b', { class: 'ti' }, c.ops[x.op] ?? c.other), n.length > 0 && h('p', null, t(n.slice(0, 3).join('، ') + (n.length > 3 ? ` +${n.length - 3}` : ''))), h('small', null, `${x.who} · ${when(x.at)}`)), h('div', { class: 'wa' }, x.op !== 'undo' && btn(w.undo, 'link', async e => { if (await act(() => app.store.undoLog(x), w.undone, e.currentTarget)) load(); }, 'undo'))); })) : h('p', { class: 'empty' }, c.none));
  }
  load(); return { draw() {}, leave() { over = true; } };
}
// ---------- small helpers of this screen
/** A big button with one line under it that says what it does. */
const act2 = (ic, label, how, f) => h('div', { class: 'act2' }, btn(label, 'main tall', f, ic), h('p', { class: 'sub' }, how));
/** Ask once before something that is hard to take back. */
const sure = (question, label, go) => sheet(question, (box, close) => box.append(h('div', { class: 'acts' }, btn(label, 'main', () => { close(); go(); }), btn(W().cancel ?? W().close, 'link', () => close()))));
/** Make a file and hand it over. */
async function making(run, name) {
  const x = W().xl; toast(x.making, { ms: 60000 });
  try { const f = await run(); saveFile(f instanceof Blob ? f : new Blob([f]), name); toast(x.ready); } catch (e) { console.warn('file', e); toast(why(e), { bad: 1 }); }
}
/** Read a file, show what it would change, and change it only when somebody accepts. */
async function preview(read, out) {
  const x = W().xl; fill(out, wait(x.readingF)); let p; try { p = await read(); } catch (e) { console.warn('file', e); return fill(out, h('p', { class: 'empty', role: 'alert' }, x.badFile)); }
  const n = p.summary, kinds = ['add', 'change', 'remove', 'unknown'].filter(k => n[k]), seen = p.again && h('p', { class: 'sub', role: 'alert' }, x.again);
  if (!kinds.length) return fill(out, h('p', { class: 'empty' }, x.nothing));
  const ok = btn(x.apply, 'main', async () => { if (await act(() => p.apply(), x.done, ok)) fill(out); }, 'check');
  fill(out, seen, kinds.map(k => [h('h2', { class: 'lh' }, `${x[k]} (${n[k]})`), h('ul', { class: 'wlist' }, p.lines.filter(l => l.kind === k).slice(0, 200).map(l => h('li', { class: 'wk' }, t(l.text, 'hx'))))]), h('div', { class: 'acts stick' }, p.list.length > 0 && ok, btn(W().cancel ?? W().close, 'link', () => fill(out))));
  out.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
