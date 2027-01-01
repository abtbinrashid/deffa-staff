// What the shop holds, subject by subject.
import { app, W, h, fill, icon } from './dom.js';
import { openTopic } from './shop.js';
import { TOPICS, topicsOf } from '../core/topics.js';
const GROUPS = ['us', 'lit', 'life', 'rel', 'phi', 'soc', 'his', 'sci', 'self'];
const nm = x => x[app.lang === 'en' ? 'en' : 'ar'];
const onShelf = () => { const m = new Map(); for (const k in app.snap.rows) for (const x of app.snap.rows[k]) m.set(x.t, (m.get(x.t) ?? 0) + x.n); return m; };
export function subjectsScreen(root) {
  const w = W(), s = w.subj, body = h('div'); fill(root, h('div', { class: 'page' }, h('div', { class: 'pagehead' }, h('a', { class: 'ib', href: '#/more', 'aria-label': w.back }, icon('back')), h('h1', null, s.title)), h('p', { class: 'sub pad' }, s.how), body)); let sig = null;
  return { draw: draw(), leave() {} };
  function draw() { const f = () => { if (sig === app.snap.rows) return; sig = app.snap.rows; const have = onShelf(), count = new Map(); for (const [id, n] of have) for (const k of topicsOf(app.snap.raw.titles.get(id))) { const c = count.get(k) ?? { n: 0, t: 0 }; c.n += n; c.t++; count.set(k, c); } const top = Math.sqrt(Math.max(1, ...[...count.values()].map(c => c.n)));
    fill(body, GROUPS.map(g => { const l = [...TOPICS.values()].filter(x => x.group === g && count.has(x.id)).sort((a, b) => count.get(b.id).n - count.get(a.id).n); return l.length ? h('section', { class: 'sgroup' }, h('h2', { class: 'lh' }, s.groups[g]), h('div', { class: 'sgrid' }, l.map(x => { const c = count.get(x.id); return h('button', { type: 'button', class: 'scard', onclick: () => openTopic(nm(x)) }, h('b', null, nm(x)), h('small', null, `${w.titles(c.t)} · ${w.books(c.n)}`), h('i', { style: `width:${Math.max(4, Math.round(Math.sqrt(c.n) / top * 100))}%` })); }))) : ''; })); }; f(); return f; }
}
