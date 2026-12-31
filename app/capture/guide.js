// Four small drawings: how to film a row. Drawn here, moved only when the person allows motion.
import { W, h, svg, btn, pref } from '../ui/dom.js';
const BOOKS = (x, y, k = 1, c = '#f8f1e6') => [9, 7, 11, 6, 10, 8, 12, 7, 9].map((w, i, a) => { const at = a.slice(0, i).reduce((s, v) => s + v + 1.5, 0), t = [0, 5, 2, 8, 3, 6, 0, 4, 2][i]; return `<path d="M${x + at * k} ${y + t}v${42 - t}h${w * k}v-${42 - t}z" fill="${i % 3 === 1 ? '#b5695c' : i % 4 === 2 ? '#8f9c69' : c}"/>`; }).join('');
const phone = (x, y, cls = '') => `<g class="${cls}" transform="translate(${x} ${y})"><rect x="0" y="0" width="62" height="36" fill="#1f1a18" stroke="#f8f1e6" stroke-width="3"/><path d="M53 13v10" stroke="#f8f1e6" stroke-width="2"/></g>`;
const board = y => `<path d="M8 ${y}h144" stroke="#cdbfae" stroke-width="6"/>`;
const DRAW = [
  `<path d="M30 8h30l10 22H20zM100 8h30l10 22H90z" fill="#d9952b"/><path d="M45 38v8M27 36l-5 8M63 36l5 8M115 38v8M97 36l-5 8M133 36l5 8" stroke="#d9952b" stroke-width="3"/>${BOOKS(36, 58)}${board(103)}`,
  `${BOOKS(36, 10)}${board(55)}${phone(49, 74)}<path d="M80 70v-8M76 66l4-5 4 5" stroke="#d9952b" stroke-width="3" fill="none"/><path d="M28 92h12M120 92h12" stroke="#d9952b" stroke-width="3"/>`,
  `${BOOKS(36, 10)}${board(55)}${phone(86, 66, 'sweep')}<path d="M118 112H42M50 106l-8 6 8 6" stroke="#d9952b" stroke-width="3" fill="none"/>`,
  `${BOOKS(36, 6)}${board(51)}<rect x="24" y="2" width="112" height="54" fill="none" stroke="#d9952b" stroke-width="3" stroke-dasharray="8 5"/><g opacity=".35">${BOOKS(36, 66)}${board(111)}</g>`
];
export const seen = () => !!pref('guide');
export function guide(box, done) {
  const w = W();
  box.replaceChildren(h('div', { class: 'guide' }, h('h2', null, w.guide), h('ol', null, w.guideSteps.map((s, i) => h('li', null, svg(`<svg viewBox="0 0 160 120" aria-hidden="true">${DRAW[i]}</svg>`), h('span', null, s)))), btn(w.gotIt, 'main tall', () => { pref('guide', 1); done(); }, 'cam', { autofocus: true })));
  box.querySelector('button').focus();
}
