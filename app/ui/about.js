// «استكشف»: the shop's books by their front covers, and a page about one book with what can be done with it.
import { app, W, h, fill, t, btn, iconBtn, icon, act, title, toast, sheet, field, val, sectionOf, shelfName, pref, pickFile, why } from './dom.js';
import { face, cloth, onCloth, alt } from './spine.js';
import { places, openBook } from './find.js';
import { bookSheet } from './shelves.js';
import { openTopic, topicChip } from './shop.js';
import { TOPICS, topicsOf, isPick, withPick, alike } from '../core/topics.js';

let eye; const gone = new Map(); // books without a cover are not asked for again on this visit
const load = async e => { const id = e.dataset.cover; if (gone.has(id)) return; try { const u = await app.store.about.cover(id); if (!u) return gone.set(id, 1); const i = new Image(); i.alt = ''; i.onload = () => { if (e.dataset.cover === id) { e.querySelector('img')?.remove(); e.prepend(i); e.classList.add('has'); } }; i.src = u; } catch { /* the drawn cover stays */ } };
/** The front of a book. Until its picture is there: cloth in the colour of its spine, with title and writer on it. */
export function cover(b, cls = '') {
  const c = cloth(b), e = h('span', { class: ('cov ' + cls).trim(), 'aria-hidden': 'true', 'data-cover': b.id, style: `--c:${c};--on:${onCloth(c)}` }, h('span', { class: 'cov-t' }, alt(b)), b.a && h('span', { class: 'cov-a' }, b.a)); if (!app.store.about) return e;
  eye ??= new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { eye.unobserve(x.target); load(x.target); } }), { rootMargin: '150px' }); eye.observe(e); return e;
}
export const aboutBook = id => app.go('#/about/' + encodeURIComponent(id));
const tile = b => h('button', { type: 'button', class: 'covb', onclick: () => aboutBook(b.id) }, cover(b), h('b', null, t(alt(b))), h('small', null, t(b.a || ' ')));
const rail = (name, list, more) => list.length > 0 && h('section', { class: 'rail' }, h('div', { class: 'railh' }, h('h2', null, name), more && h('button', { type: 'button', class: 'link', onclick: more }, W().ab.all)), h('div', { class: 'railr' }, list.map(tile)));
const nm = k => TOPICS.get(k)[app.lang === 'en' ? 'en' : 'ar'];
/** The same order all day, another one tomorrow, so that there is always something new to see. */
const today = id => { let n = Math.floor(Date.now() / 864e5); for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 2654435761) >>> 0; return n; };
/** What the explore screen shows before anything is typed. */
export function explore(box) {
  const w = W(), a = w.ab, S = app.snap, by = new Map(), here = new Set(Object.values(S.rows).flat().map(x => x.t)), all = [...here].map(title).filter(b => b && !b.unclear && b.t && !b.t.startsWith('['));
  for (const b of all) for (const k of topicsOf(b)) by.has(k) ? by.get(k).push(b) : by.set(k, [b]); for (const l of by.values()) l.sort((x, y) => today(x.id) - today(y.id));
  const top = [...by.keys()].filter(k => k !== 'picks' && by.get(k).length >= 6).sort((x, y) => today(x) - today(y)).slice(0, 7), rec = (pref('recent') || []).map(title).filter(Boolean);
  fill(box, h('div', { class: 'tchips exk' }, [...by.keys()].filter(k => k !== 'picks').sort((x, y) => by.get(y).length - by.get(x).length).slice(0, 10).map(k => topicChip(k)), h('button', { type: 'button', class: 'tchip more', onclick: () => app.go('#/subjects') }, icon('kinds', 18), w.subj.title)),
    rail(w.news.picks, (by.get('picks') ?? []).slice(0, 14)), rail(w.recent, rec.slice(0, 8)), rail(a.today, [...all].sort((x, y) => today(x.id) - today(y.id)).slice(0, 14)), top.map(k => rail(nm(k), by.get(k).slice(0, 14), () => openTopic(nm(k)))));
}

export function aboutScreen(root, id) {
  const w = W(), a = w.ab, body = h('div', { class: 'abw' }); let sig = '', info, over = false;
  fill(root, h('div', { class: 'page abp' }, h('div', { class: 'pagehead' }, iconBtn(w.back, 'back', () => history.length > 1 ? history.back() : app.go('#/find')), h('h1', null, a.title)), body));
  const off = app.store.about?.onChange(x => { if (x === null || x === id) { gone.delete(id); info = undefined; sig = ''; read(); } });
  async function read() { try { info = await app.store.about?.get(id) ?? null; } catch (e) { info = { bad: why(e) }; } if (!over) draw(); }
  function draw() {
    const b = title(id), ps = b ? places(id) : [], S = app.snap, now = JSON.stringify([app.lang, b, ps, info, S.missing.length]); if (now === sig) return; sig = now; if (!b) return fill(body, h('p', { class: 'empty' }, w.noFound));
    const p = ps[0], item = p && (S.rows[`${p.shelf}-${p.row}`] || []).find(i => i.t === id), i = info && !info.bad ? info : null, n = ps.reduce((m, x) => m + x.n, 0);
    const facts = i ? [i.kind, i.year, i.pages && a.pages(i.pages), i.pub].filter(Boolean) : [], same = b.a ? [...S.raw.titles.values()].filter(x => x.id !== id && x.a === b.a && places(x.id).length).slice(0, 14) : [], near = alike(id, S.raw.titles, 20).filter(x => places(x).length && !same.some(s => s.id === x)).map(title).slice(0, 14);
    fill(body, h('article', { class: 'abx' },
      h('div', { class: 'abc' }, cover(b, 'big'), b.pic && h('div', { class: 'absp' }, face(b, 200, { min: 24 }))),
      h('div', { class: 'abt' }, h('h2', null, t(alt(b))), b.a && h('p', { class: 'aba' }, t(b.a)), facts.length > 0 && h('p', { class: 'abf' }, facts.join(' · ')), i?.orig && h('p', { class: 'sub' }, a.orig, ' ', h('bdi', { dir: 'auto' }, i.orig)),
        info === undefined ? h('p', { class: 'wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), w.loading) : h('p', { class: 'abi' }, i?.intro ? t(i.intro) : info?.bad ?? a.none), i?.intro && i.made === 'ai' && h('p', { class: 'sub abai' }, icon('bulb', 18), a.byAi),
        topicsOf(b).length > 0 && h('div', { class: 'tchips' }, topicsOf(b).filter(k => k !== 'picks').map(k => topicChip(k))),
        h('div', { class: 'abd' }, p ? [h('p', { class: 'abw1' }, icon('shelves', 22), h('span', null, h('b', null, sectionOf(p.shelf) || w.shelfN(shelfName(p.shelf))), ` ${w.rowN(p.row)} · ${w.copies(n)}`)), h('div', { class: 'acts' }, btn(a.show, 'main', () => openBook(id), 'cube'), item && btn(a.more, 'sec', () => bookSheet(item, p.shelf, p.row), 'pen'))] : [h('p', { class: 'abw1' }, icon('flag', 22), w.noPlace), h('div', { class: 'acts' }, btn(w.reqIt, 'main', () => app.request({ title: b.t, author: b.a }), 'flag'), btn(w.addIt, 'sec', () => app.add({ titleId: id, title: b.t, author: b.a }), 'plus'))]),
        h('div', { class: 'links3 abl' }, h('button', { type: 'button', class: 'pickit', 'aria-pressed': String(isPick(b)), onclick: e => act(() => app.store.editTitle(id, { tp: withPick(b, !isPick(b)) }), isPick(b) ? w.topic.unpicked : w.topic.picked, e.currentTarget) }, icon('star', 20), w.topic.pick), p && btn(a.ask, 'link', () => app.request({ title: b.t, author: b.a }), 'people'), i?.link && h('a', { class: 'link', href: i.link, target: '_blank', rel: 'noopener noreferrer' }, icon('find', 20), h('span', null, a.read)), app.store.about && btn(a.photo, 'link', shoot, 'cam'), app.store.about && btn(a.edit, 'link', () => edit(b, i), 'pen')))),
      rail(a.same(b.a), same), rail(w.topic.near, near, () => app.go('#/shop/like/' + encodeURIComponent(id))));
  }
  async function shoot() { const [f] = await pickFile('image/*', false, 'environment'); if (f) await act(async () => { const { saveCover } = await import('./caretaker.js'); await saveCover(id, f); }, a.photoDone); }
  const edit = (b, i) => sheet(a.edit, (box, close) => { const f = h('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); const x = { ...(i ?? {}), intro: val(f, 'intro'), kind: val(f, 'kind'), sure: 'high', made: 'staff' }; if (await act(() => app.store.about.set(id, x), w.saved, f.querySelector('.main'))) close(); } },
    h('label', { class: 'field' }, h('span', { class: 'fl' }, a.intro), h('textarea', { name: 'intro', rows: 7, maxlength: 1500, dir: 'auto', value: i?.intro ?? '' })), field(a.kind, { name: 'kind', value: i?.kind ?? '', dir: 'auto', maxlength: 80 }, w.optional), h('div', { class: 'acts' }, h('button', { class: 'main' }, w.save))); box.append(f); });
  draw(); read(); return { draw, leave() { over = true; off?.(); } };
}
