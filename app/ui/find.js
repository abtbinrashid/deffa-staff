// Find: say it, type it or scan it. The answer is a place you can read at arm's length.
import { isDisplay } from '../core/layout.js';
import { app, W, h, fill, t, btn, iconBtn, icon, act, title, shelfName, sectionOf, pref, digits } from './dom.js';
import { face, alt } from './spine.js';
import { plan, elevation } from './map.js';
import { plain } from '../core/norm.js';
import { about } from '../core/topics.js';
import { openTopic, topicName } from './shop.js';
import { explore, aboutBook, cover } from './about.js';
import { listen, canHear, say, canSay, hush } from './voice.js';

let q = '', stop = null, asked = false, spoke = '';
export const setQuery = v => { q = v; };
let hearing = false; /** The next find screen starts listening at once (the microphone button of the shop). */
export const hearNow = () => { hearing = true; };
export const places = id => app.store.where(id) || [];
const placeText = (s, r) => W().place(shelfName(s), r);
const remember = id => pref('recent', [id, ...(pref('recent') || []).filter(x => x !== id)].slice(0, 5));

export function sayPlace(id) {
  const b = title(id); if (b?.t) say(b.t); // only the name: the place is on the screen
}
export function openBook(id, { loud = false } = {}) { remember(id); if (loud) spoke = id; if (pref('speak') !== false) sayPlace(id); app.go((app.has3d() && places(id).some(p => +p.shelf >= 1 && +p.shelf <= 12 || isDisplay(p.shelf)) ? '#/shop/book/' : '#/book/') + encodeURIComponent(id)); }

export function findScreen(root, id) {
  const w = W(), input = h('input', { type: 'search', id: 'q', value: q, placeholder: w.ask, 'aria-label': w.ask, autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
  const list = h('div', { class: 'hits', 'aria-live': 'polite' }), hero = h('div', { class: 'hero' }), out = h('div', { class: 'answer' }), msg = h('p', { class: 'hear', role: 'status' });
  const clear = iconBtn(w.clear, 'x', () => { q = input.value = ''; asked = false; input.focus(); if (id) app.go('#/find'); else draw(); }, 'clr'), smallMic = iconBtn(w.tapSay, 'mic', () => hear(), 'mic2');
  const bar = h('form', { class: 'ask', role: 'search', onsubmit: e => { e.preventDefault(); const r = hits(); if (r.length) openBook(r[0].title.id); } }, h('div', { class: 'askbox' }, icon('find'), input, clear), smallMic, iconBtn(w.scan, 'scan', () => app.scan(), 'scan'));
  const mic = h('button', { type: 'button', class: 'bigmic', 'aria-label': w.tapSay, onclick: () => stop ? stop() : hear() }, h('span', { class: 'dia d1' }), h('span', { class: 'dia d2' }), h('span', { class: 'dia d3' }, icon('mic', 60)));
  const micText = h('b', { class: 'mictext' }, w.tapSay);
  hero.append(mic, micText);
  fill(root, h('div', { class: 'find' + (id ? ' has' : '') }, h('div', { class: 'findside' }, bar, msg, hero, list), out));
  const hits = () => q.trim() ? app.store.search(q).filter(x => x.title) : [], far = r => r.why === 'near' || r.score < .75;
  let shown = '';
  input.addEventListener('input', () => { q = input.value; asked = false; msg.textContent = ''; if (id && innerWidth < 900) { id = null; root.firstChild.classList.remove('has'); history.replaceState(null, '', '#/find'); fill(out); } draw(); });
  input.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); } });
  list.addEventListener('keydown', e => { const b = [...list.querySelectorAll('.hit')], i = b.indexOf(document.activeElement); if (i >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); (b[i + (e.key === 'ArrowDown' ? 1 : -1)] || input).focus(); } });

  function hear() {
    msg.textContent = ''; asked = true;
    stop = listen(e => {
      const on = e.state === 'on' || e.state === 'words'; root.firstChild?.classList.toggle('listening', on);
      if (e.state === 'on') { micText.textContent = w.listening; mic.setAttribute('aria-label', w.stopMic); if (id) msg.textContent = w.listening; }
      if (e.state === 'words') { input.value = e.text; micText.textContent = `«${e.text}»`; if (id) msg.textContent = `«${e.text}»`; }
      if (e.state === 'end' || e.state === 'no') { stop = null; micText.textContent = w.tapSay; mic.setAttribute('aria-label', w.tapSay); }
      if (e.state === 'no') { input.value = q; msg.textContent = e.why ? w[e.why] : ''; if (['noVoice', 'micDenied', 'noMic', 'voiceNet'].includes(e.why)) input.focus(); }
      if (e.state === 'end') heard(e.all);
    });
  }
  function heard(all) {
    let best = null; for (const s of all) { const r = app.store.search(digits(s)).filter(x => x.title); if (r.length && (!best || (r[0].score ?? 0) > (best.r[0].score ?? 0))) best = { s, r }; }
    q = input.value = best?.s ?? all[0]; msg.textContent = `${w.heard} ${all[0]}`;
    const A = app.has3d() ? about(best?.s ?? all[0], app.snap.raw.titles) : { list: [] }; if (A.list.length && !(best?.r[0].score >= .93 && best.r[0].why !== 'author')) { if (pref('speak') !== false) say(w.topic.say(topicName(A), A.list.length)); return openTopic(best?.s ?? all[0]); } // a subject, not a title
    if (!best) { if (pref('speak') !== false) say(w.sayNone(all[0])); return draw(); }
    const [a, b] = best.r, said = ` ${plain(best.s)} `, whole = best.r.filter(x => x.title.t && said.includes(` ${plain(x.title.t)} `)).sort((x, y) => y.title.t.length - x.title.t.length); // the full title was spoken
    if (whole[0] && plain(whole[0].title.t) !== plain(whole[1]?.title.t) && !far(whole[0])) return openBook(whole[0].title.id, { loud: true });
    if (!b || !far(a) && a.why !== 'author' && (a.score ?? 1) >= (b.score ?? 0) * 1.25) return openBook(a.title.id, { loud: true });
    if (pref('speak') !== false) say(w.sayMany(best.r.length)); draw();
  }
  function hit(b, sub) { return h('button', { type: 'button', class: 'hit' + (b.id === id ? ' on' : ''), onclick: () => openBook(b.id) }, h('span', { class: 'hs' }, face(b, 54, { min: 12 })), h('span', { class: 'hx' }, t(alt(b), 'ti'), b.a && t(b.a, 'by')), sub); }
  const at = id => { const p = places(id); return h('span', { class: 'hp' }, p.length ? [h('b', null, W().shelfN(shelfName(p[0].shelf))), h('b', null, W().rowN(p[0].row))] : h('small', null, state(id))); };
  function state(id) { const s = app.snap; return s.missing.some(m => m.t === id) ? w.isMissing : s.raw.stock(id) ? w.st.off(s.raw.stock(id)) : s.archive.some(a => a.t === id) ? w.inArch : w.noPlace; }
  function topicLine() { const a = app.has3d() ? about(q, app.snap.raw.titles) : { list: [] }; return a.list.length ? h('button', { type: 'button', class: 'atopic wideb', onclick: () => openTopic(q.trim()) }, icon('kinds', 26), h('span', null, h('b', null, w.topic.light(topicName(a))), h('small', null, w.titles(a.list.length)))) : ''; }
  function draw() {
    const r = hits(), typed = !!q.trim(); clear.hidden = !typed; root.firstChild.classList.toggle('typed', typed);
    const rec = (pref('recent') || []).map(title).filter(Boolean);
    const sig = JSON.stringify([q, id, r.slice(0, 30).map(x => [x.title.id, places(x.title.id)[0]]), typed || rec.map(b => [b.id, places(b.id)[0]])]);
    if (sig !== shown) {
      shown = sig;
      if (typed && !r.length) fill(list, topicLine() || h('div', { class: 'nohit' }, h('h2', null, w.noFound), h('p', null, w.noFoundHow), h('div', { class: 'acts' }, btn(w.reqIt, 'main', () => app.request({ title: q }), 'flag'), btn(w.addIt, 'sec', () => app.add({ title: q }), 'plus'))));
      else if (typed) fill(list, topicLine(), h('h2', { class: 'lh' }, far(r[0]) ? w.near : w.which), r.slice(0, 30).map(x => hit(x.title, at(x.title.id))));
      else if (!id) explore(list); else fill(list, rec.length > 0 && [h('h2', { class: 'lh' }, w.recent), rec.map(b => hit(b, at(b.id)))]);
    }
    root.firstChild.classList.toggle('exp', !id); if (id) answer();
  }
  let sigA = '';
  function answer() {
    const b = title(id), ps = b ? places(id) : [], sig = JSON.stringify([b, ps, app.snap.raw.stock(id), app.snap.missing.filter(m => m.t === id).length, app.snap.shelves.length, ps.map(p => [title(p.right)?.t, title(p.left)?.t])]);
    if (sig === sigA) return; sigA = sig;
    if (!b) return fill(out, h('p', { class: 'empty' }, w.noFound));
    fill(out, bookCard(b, ps, state(id)));
    if (spoke === id) spoke = '';
  }
  draw();
  if (hearing) { hearing = false; hear(); } else if (!id && innerWidth >= 900) input.focus();
  return { draw, leave() { stop?.(); stop = null; hush(); } };
}
const cell = (name, num, tail, long) => h('span', { class: 'cell' }, h('small', null, name), h('b', { class: long ? 'long' : '' }, num), h('small', null, tail || ' '));
export function bookCard(b, ps, state) {
  const w = W(), p = ps[0], card = h('article', { class: 'card' });
  const head = h('div', { class: 'who' }, h('h1', null, t(alt(b))), b.a && h('p', null, t(b.a)));
  if (!p) return fill(card, h('div', { class: 'in' }, h('p', { class: 'off' }, state), head, h('div', { class: 'acts' }, app.snap.raw.stock(b.id) > 0 && btn(w.st.bringN(1), 'main', async () => (await import('./arrivals.js')).stockSheet(b.id), 'get'), btn(w.addIt, app.snap.raw.stock(b.id) ? 'sec' : 'main', () => app.add({ titleId: b.id, title: b.t, author: b.a }), 'plus'), btn(w.reqIt, 'sec', () => app.request({ title: b.t, author: b.a }), 'flag')))), card;
  const shelf = app.snap.shelves.find(s => String(s.id) === String(p.shelf)), items = app.snap.rows[`${p.shelf}-${p.row}`] || [], total = items.reduce((n, i) => n + i.n, 0), item = items.find(i => i.t === b.id);
  const span = p.to > p.from ? `${p.from}-${p.to}` : p.from, R = title(p.right), L = title(p.left);
  const side = (x, where, none) => h('div', { class: 'nb ' + (x ? '' : 'none') }, x ? face(x, 112, { min: 24 }) : h('i', { class: 'wood' }), h('span', { class: 'cap' }, x ? [h('small', null, where), t(alt(x))] : h('small', null, none)));
  const lost = item && app.snap.missing.find(m => m.id === item.id), map = plan(app.snap.shelves, p.shelf);
  const n = ps.reduce((a, x) => a + x.n, 0);
  fill(card, h('div', { class: 'in' },
    h('button', { type: 'button', class: 'place', 'aria-label': `${w.say(shelfName(p.shelf), p.row, p.from, p.to)} ${canSay ? w.hear : ''}`, onclick: () => sayPlace(b.id) }, shelf?.section && h('span', { class: 'sect' }, t(shelf.section)), cell(w.shelf, shelfName(p.shelf), ''), cell(w.row, p.row > 10 ? w.rowN(p.row) : p.row, p.row > 10 ? '' : w.fromTop, p.row > 10), cell(p.to > p.from ? w.booksL : w.book, h('bdi', { dir: 'ltr' }, p.to > p.from ? `${p.to}-${p.from}` : span), w.fromRight, String(span).length > 3)),
    lost && h('p', { class: 'lost' }, icon('flag', 22), w.isMissing),
    h('div', { class: 'headrow' }, head, canSay && iconBtn(w.hear, 'say', () => sayPlace(b.id), 'hearit')),
    h('button', { type: 'button', class: 'aboutb', onclick: () => aboutBook(b.id) }, cover(b, 'mini'), h('b', null, w.ab.open), icon('back', 20)),
    h('div', { class: 'both' }, h('div', { class: 'scene', dir: 'rtl' }, side(R, w.rightOf, w.edge), h('div', { class: 'nb me' }, face(b, 132, { min: 34 }), h('span', { class: 'cap' }, h('b', null, w.copies(n)), app.snap.raw.stock(b.id) > 0 && h('small', null, w.st.also(app.snap.raw.stock(b.id))))), side(L, w.leftOf, w.rowEnd)),
    h('div', { class: 'maps' }, map, shelf && elevation(shelf, p.row, (((p.from + p.to) / 2) - .5) / Math.max(1, total)))),
    ps.length > 1 && h('div', { class: 'also' }, h('h2', null, w.also), ps.slice(1).map(x => h('a', { href: `#/shelf/${x.shelf}/${x.row}/${encodeURIComponent(b.id)}` }, `${placeText(x.shelf, x.row)}، ${w.book} ${x.from}`))),
    h('div', { class: 'acts stick' }, btn(w.took, 'main', e => act(() => app.store.sell(b.id, 1, { itemId: item?.id }), w.tookDone(alt(b)), e.currentTarget)), lost ? btn(w.work.foundIt, 'sec', e => act(() => app.store.found(lost.id), w.work.foundDone, e.currentTarget)) : btn(w.notHere, 'sec', e => act(() => app.store.markMissing(item.id), w.notHereDone(alt(b)), e.currentTarget)), app.has3d() && +p.shelf <= 12 ? h('a', { class: 'sec', href: `#/shop/book/${encodeURIComponent(b.id)}` }, w.view3) : h('a', { class: 'sec', href: `#/shelf/${encodeURIComponent(p.shelf)}/${p.row}/${encodeURIComponent(b.id)}` }, w.showRow))));
  return card;
}
