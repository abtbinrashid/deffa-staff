// The work list: six plain piles, each with its number, each with one main button per line.
import { app, W, h, fill, t, btn, iconBtn, icon, act, title, shelfName, toast, sheet, wait } from './dom.js';
import { face, alt } from './spine.js';
import { editSheet, rowItems, rowsFor } from './shelves.js';
import { openBook } from './find.js';
import { plain } from '../core/norm.js';
const place = (s, r) => W().place(shelfName(s), r);
export function rowsToCheck() { const S = app.snap, out = []; for (const s of S.shelves) for (const r of rowsFor(s).filter(r => r < 11)) { const i = rowItems(s.id, r); if (i.length) out.push({ s: s.id, r, n: i.reduce((a, x) => a + x.n, 0), at: +new Date(S.checked?.[`${s.id}-${r}`]?.at || 0) }); } return out.sort((a, b) => a.at - b.at); }
const old = x => Date.now() - x.at > 30 * 864e5;
const unclear = () => { const S = app.snap, out = []; for (const [k, items] of Object.entries(S.rows)) for (const i of items) { const b = S.titles.get(i.t); if (b?.unclear && !out.some(x => x.b.id === b.id)) { const [s, r] = k.split('-'); out.push({ b, s, r }); } } return out; };
const openReq = () => app.snap.requests.filter(r => r.state !== 'told');
export const piles = () => { const S = app.snap; return { fresh: S.raw.lines.reduce((n, l) => n + (l.state === 'done' ? 0 : 1), 0), jobs: S.jobs?.length || 0, requests: openReq().length, moves: S.moves?.length || 0, missing: S.missing.length, unclear: unclear().length, check: rowsToCheck().filter(old).length }; };
export const workCount = () => { const p = piles(); return p.fresh + p.jobs + p.requests + p.moves + p.missing + p.unclear; };
const IC = { fresh: 'get', jobs: 'pic', moves: 'move', unclear: 'pen', missing: 'flag', requests: 'people', check: 'check', archive: 'box' };
const book = (b, sub, ...rest) => h('li', { class: 'wk' }, h('span', { class: 'hs' }, face(b, 66, { min: 16 })), h('div', { class: 'hx' }, b ? h('button', { type: 'button', class: 'plainb', onclick: () => openBook(b.id) }, t(alt(b), 'ti')) : '', sub), h('div', { class: 'wa' }, rest));

export function workScreen(root, kind) {
  const w = W(), k = w.work, body = h('div'); let sig = '';
  if (!kind) fill(root, h('div', { class: 'page' }, h('div', { class: 'pagehead' }, h('h1', null, k.title)), body));
  else fill(root, h('div', { class: 'page' }, h('div', { class: 'pagehead' }, h('a', { class: 'ib', href: kind === 'archive' ? '#/more' : '#/work', 'aria-label': w.back }, icon('back')), h('h1', null, k[kind] ?? k.title), kind === 'requests' && iconBtn(w.req.add, 'plus', () => app.request(), 'rowplus')), body));
  function draw() {
    const S = app.snap, now = JSON.stringify([kind, piles(), S.jobs, S.moves, S.missing, S.requests, S.archive, S.checked, [...S.titles.values()].filter(b => b.unclear).map(b => [b.id, b.t])]); if (now === sig) return; sig = now;
    if (!kind) { const p = piles(), sum = Object.values(p).reduce((a, b) => a + b, 0); return fill(body, !sum && h('p', { class: 'fine' }, icon('check', 40), k.allDone), h('nav', { class: 'piles' }, Object.entries(p).map(([n, c]) => h('a', { href: n === 'fresh' ? '#/new' : '#/work/' + n, class: c ? '' : 'zero' }, icon(IC[n], 28), h('span', null, k[n]), h('b', null, c || icon('check')))))); }
    fill(body, ({ jobs, moves, unclear: unc, missing, requests, check, archive })[kind]?.() ?? '');
  }
  const none = s => h('p', { class: 'fine' }, icon('check', 40), s), ul = l => h('ul', { class: 'wlist' }, l);
  const jobs = () => app.snap.jobs?.length ? ul(app.snap.jobs.map(j => h('li', { class: 'wk' }, h('div', { class: 'hx' }, h('b', { class: 'ti' }, place(j.shelf, j.row)), h('small', null, j.items?.length ? w.books(j.items.length) : w.noReader && k.jobs, j.by && ` · ${k.by} ${j.by}`)), h('div', { class: 'wa' }, btn(w.open, 'main', e => openJob(j, e.currentTarget)), btn(k.drop, 'link', () => act(() => app.store.dropJob(j.id), k.dropDone)))))) : none(k.noJobs);
  const moves = () => app.snap.moves?.length ? ul(app.snap.moves.map(m => { const b = title(m.t); return h('li', { class: 'wk mv' }, h('span', { class: 'hs' }, face(b, 96, { min: 20 })), h('div', { class: 'hx' }, h('button', { type: 'button', class: 'plainb', onclick: () => openBook(m.t) }, t(alt(b), 'ti')), h('p', null, h('small', null, k.from), ' ', place(m.from.shelf, m.from.row), m.n > 1 && ` · ${w.copies(m.n)}`), h('p', { class: 'am' }, h('small', null, k.to), ' ', place(m.to.shelf, m.to.row), '، ', k.after(m.after || '')), (m.room || []).map(x => h('p', { class: 'room' }, k.room(x.n, x.from, x.to)))), h('div', { class: 'wa' }, btn(k.did, 'main', e => act(() => app.store.didMove(m.id), k.did, e.currentTarget), 'check'), btn(w.showRow, 'sec', () => openBook(m.t), 'cube'))); })) : none(k.noMoves);
  const unc = () => { const l = unclear(); return l.length ? ul(l.map(x => book(x.b, h('small', null, place(x.s, x.r)), btn(w.ab.again, 'main', () => readAgain(x.b), 'cam'), btn(w.type, 'sec', () => editSheet(x.b), 'pen'), h('a', { class: 'link', href: `#/shelf/${x.s}/${x.r}/${encodeURIComponent(x.b.id)}` }, w.showRow)))) : none(k.noUnclear); };
  const missing = () => app.snap.missing.length ? ul(app.snap.missing.map(m => { const b = title(m.t); return book(b, h('small', null, `${k.was} ${place(m.shelf, m.row)}`), btn(k.foundIt, 'main', e => act(() => app.store.found(m.id), k.foundDone, e.currentTarget), 'check'), btn(k.giveUp, 'link', () => act(() => app.store.dropMissing(m), w.saved))); })) : none(k.noMissing);
  const requests = () => { const q = w.req, S = app.snap, l = S.requests; const many = [...l.reduce((m, r) => { const k = plain(r.title); (m.get(k) ?? m.set(k, []).get(k)).push(r.title); return m; }, new Map()).values()].filter(x => x.length > 1).sort((a, b) => b.length - a.length); return l.length ? [many.length > 0 && h('div', { class: 'wanted' }, h('h2', { class: 'lh' }, q.most), h('ul', null, many.slice(0, 5).map(x => h('li', null, h('b', null, x.length), t(x[0]))))), ul(l.map(r => { const nx = q.nextB[r.state], go = { asked: 'ordered', ordered: 'arrived', arrived: 'told' }[r.state], hit = r.match && r.state !== 'told'; return h('li', { class: 'wk rq' + (hit ? ' hit' : '') }, h('div', { class: 'hx' }, t(r.title, 'ti'), h('p', null, [r.who, r.how].filter(Boolean).length ? [t(r.who || ''), r.how && [' ', h('a', { href: 'tel:' + r.how.replace(/[^\d+]/g, ''), class: 'link', dir: 'ltr', 'aria-label': `${q.call} ${r.how}` }, r.how)]] : ''), hit ? h('b', { class: 'am' }, q.here) : h('small', { class: 'stt' }, q.state[r.state])), h('div', { class: 'wa' }, hit ? [btn(q.nextB.arrived, 'main', e => act(() => app.store.setRequest(r.id, { state: 'told' }), q.state.told, e.currentTarget), 'check'), btn(w.nav.find, 'link', () => openBook(r.match))] : nx && btn(nx, 'main', e => act(() => app.store.setRequest(r.id, { state: go }), q.state[go], e.currentTarget)), btn(q.finish, 'link', () => act(() => app.store.setRequest(r.id, { gone: true }), q.gone)))); }))] : h('div', null, none(k.noReq), btn(w.req.add, 'main wideb', () => app.request(), 'plus')); };
  const check = () => { const l = rowsToCheck(); return ul(l.map((x, i) => h('li', { class: 'wk' + (i ? '' : ' firstup') }, h('div', { class: 'hx' }, !i && h('small', { class: 'am' }, k.suggest), h('b', { class: 'ti' }, place(x.s, x.r)), h('small', null, `${w.books(x.n)} · ${x.at ? k.ago(Math.floor((Date.now() - x.at) / 864e5)) : k.never}`)), h('div', { class: 'wa' }, btn(w.checkRow, i ? 'sec' : 'main', () => app.capture({ kind: 'row', shelf: x.s, row: x.r, whole: true }), 'cam'))))); };
  const archive = () => app.snap.archive.length ? ul(app.snap.archive.map(a => { const b = title(a.t); return book(b, h('small', null, `${w.copies(a.n)}${a.shelf ? ` · ${k.was} ${place(a.shelf, a.row)}` : ''}`), btn(k.restore, 'sec', e => act(() => app.store.restore(a.id), k.restored, e.currentTarget), 'undo')); })) : none(k.noArch);
  draw(); return { draw };
}
/** A title nobody could read: one close picture, the reader fills the form, a person checks it. */
async function readAgain(b) {
  const w = W(), { camera } = await import('../capture/camera.js'), r = await camera({ kind: 'one', where: '' }); if (!r) return; let close, got = null;
  sheet(w.reading(1), (box, c) => { close = c; box.append(wait(w.reading(1))); }); try { const { readSpines } = await import('../capture/read.js'); got = (await readSpines(r.blobs, { hint: 'one' }))[0]; } catch (e) { toast(w.err[e?.code] || w.noneRead, { bad: 1 }); } close?.();
  editSheet({ ...b, ...(got?.t ? { t: got.t, a: got.a || b.a, unclear: false } : {}) });
}
async function openJob(j, b) {
  const w = W(); b.disabled = true; let urls = []; try { urls = await app.store.jobPics(j.id); } catch { /* the list still opens */ } b.disabled = false;
  let items = j.items || [], note = '';
  if (!items.length && urls.length) {
    const { canRead, readSpines } = await import('../capture/read.js');
    if (await canRead().catch(() => false)) {
      let close; sheet(w.reading(urls.length), (box, c) => { close = c; box.append(wait(w.reading(urls.length))); });
      try { items = await readSpines(await Promise.all(urls.map(async u => (await fetch(u)).blob())), { hint: 'row' }); } catch (e) { note = w.err[e.code] || w.noneRead; } close?.();
    } else note = w.noReader;
  }
  const { review } = await import('../capture/review.js'); review({ items, urls, shelf: j.shelf, row: j.row, jobId: j.id, note });
}
