// How to film the shelves, acted out: seven short scenes that play by themselves. Nothing to read unless somebody wants to.
import { W, h, fill, svg, icon, btn, iconBtn, pref } from './dom.js';
const C = ['#2f5d57', '#e7d9bd', '#a5342f', '#d9a441', '#3b4f76', '#8a5a33', '#efe6d6', '#6f7f4d', '#b5695c', '#26384a', '#d7b98d', '#7a2f4b', '#4d7c8a', '#e3c7a0', '#593d2b'];
const books = (x0, x1, y, seed = 0) => { let s = '', x = x0, i = seed; while (x < x1 - 12) { const w = 12 + (i * 7) % 11, hh = 62 + (i * 13) % 19; if (x + w > x1) break; s += `<g><rect x="${x}" y="${y - hh}" width="${w - 1}" height="${hh}" rx="1.500" fill="${C[i % C.length]}"/><path d="M${x + 3} ${y - hh + 9}h${w - 7}M${x + 3} ${y - 10}h${w - 7}" stroke="#ffffff80" stroke-width="1.500"/></g>`; x += w; i++; } return s; };
const shelf = (y, seed) => `${books(26, 374, y, seed)}<rect x="14" y="${y}" width="372" height="8" rx="1" fill="#b8926c"/><rect x="14" y="${y + 8}" width="372" height="4" fill="#00000026"/>`;
const wood = `<rect width="400" height="300" fill="#7d5d43"/><rect x="14" width="372" height="300" fill="#9b7556"/>`;
/** The last step is drawn; the others are pictures and a film of a hand filming a shelf of ours (made with shelf-3d/film-guide). */
const PLUS = `${wood}${shelf(138, 9)}${shelf(252, 1)}<g class="plusb" transform="translate(44 92)"><circle r="24" fill="#f8d1a9"/><path d="M-10 0h20M0-10v20" stroke="#231f20" stroke-width="5"/></g><g class="clip" transform="translate(290 236)"><rect x="-44" y="-29" width="88" height="58" rx="10" fill="#231f20" stroke="#faf7f2" stroke-width="3"/><path d="M-9-13 15 0-9 13z" fill="#f8d1a9"/></g><g class="done" transform="translate(200 150)"><circle r="40" fill="#5f6b3c"/><path d="M-17 0l12 14 22-27" stroke="#fff" stroke-width="8" fill="none"/></g>`;
const AT = new URL('../shop3d/guide/', import.meta.url).href, SCENES = [{ pic: 'hd' }, { pic: 'flash' }, { film: 'angle', still: 'angle', turn: 3.3, ms: 5500 }, { pic: 'fit', ok: 1 }, { film: 'sweep', still: 'sweep', ms: 6000 }, { pic: 'rows', rows: 1 }, { draw: PLUS }];
const MS = 6000;
/** start: what the last button does. -> a screen */
export function lessonScreen(root, start) {
  const w = W(), l = w.lesson; let i = 0, t = 0, on = true; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pic = h('div', { class: 'lpic' }), no = h('b', { class: 'lno' }), head = h('h1', { 'aria-live': 'polite' }), sub = h('p'), bars = h('div', { class: 'lbars' }, SCENES.map((_, k) => h('button', { type: 'button', 'aria-label': `${k + 1}`, onclick: () => show(k) }, h('i'))));
  const next = btn(l.next, 'main tall', () => i === SCENES.length - 1 ? (pref('guide', 1), start()) : show(i + 1)), back = btn(l.back, 'link', () => show(i - 1)), play = btn(l.pause, 'link', () => { on = !on; play.lastChild.textContent = on ? l.pause : l.play; box.classList.toggle('still', !on); tick(); });
  const box = h('div', { class: 'lesson' }, bars, pic, h('div', { class: 'ltext' }, no, h('div', null, head, sub)), h('div', { class: 'lacts' }, next, h('div', null, back, !calm && play)));
  const tick = () => { clearTimeout(t); if (on && !calm && i < SCENES.length - 1) t = setTimeout(() => show(i + 1), SCENES[i].ms ?? MS); const v = pic.querySelector('video'); if (v) on && !calm ? v.play().catch(() => {}) : v.pause(); };
  function scene(s) {
    if (s.draw) return svg(`<svg viewBox="0 0 400 300" class="l6" aria-hidden="true">${s.draw}</svg>`);
    const sign = (s.turn || s.ok) && h('div', { class: 'lsign' + (s.ok ? ' ok' : '') }, icon(s.ok ? 'check' : 'x', 20), h('span', null, s.ok ? l.clear : l.shiny));
    const good = y => { if (!sign || sign.classList.contains('ok') === y) return; sign.classList.toggle('ok', y); sign.replaceChildren(icon(y ? 'check' : 'x', 20), h('span', null, y ? l.clear : l.shiny)); };
    const v = s.film && !calm ? h('video', { src: `${AT}${s.film}.mp4`, poster: `${AT}${s.still}.webp`, muted: true, loop: true, playsinline: true, preload: 'auto', 'aria-hidden': 'true', ontimeupdate: () => s.turn && good(v.currentTime > s.turn) }) : h('img', { src: `${AT}${s.still ?? s.pic}.webp`, alt: '' });
    if (s.film && !calm) v.muted = true; if (calm && s.turn) good(true); return h('div', { class: 'lshot' }, v, sign, s.rows && h('i', { class: 'lrow' }));
  }
  function show(k) { i = Math.max(0, Math.min(SCENES.length - 1, k)); pic.replaceChildren(scene(SCENES[i])); bars.style.setProperty('--t', (SCENES[i].ms ?? MS) + 'ms'); no.textContent = i + 1; head.textContent = l.steps[i][0]; sub.textContent = l.steps[i][1]; next.lastChild.textContent = i === SCENES.length - 1 ? l.go : l.next; back.style.visibility = i ? '' : 'hidden'; play.hidden = i === SCENES.length - 1; [...bars.children].forEach((b, n) => { b.className = n < i ? 'was' : n === i ? 'now' : ''; }); tick(); }
  let x0 = null; pic.addEventListener('pointerdown', e => { x0 = e.clientX; }); pic.addEventListener('pointerup', e => { if (x0 === null) return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) > 40) show(i + (d > 0 === (w.dir === 'rtl') ? 1 : -1)); });
  fill(root, h('div', { class: 'page lpage' }, h('div', { class: 'pagehead' }, iconBtn(w.back, 'back', () => history.length > 1 ? history.back() : location.hash = '#/shop'), h('h2', null, l.title)), box)); show(0);
  return { draw() {}, leave() { clearTimeout(t); } };
}
