// A book's spine: its own picture when there is one, otherwise cloth in a steady colour with the title on it.
import { app, h, W } from './dom.js';
const CLOTH = ['#6b1f24', '#2b3a4d', '#d8c9a8', '#8a5a24', '#3f5a55', '#b5482f', '#e6dccb', '#4d3a52', '#5c673f', '#1f1a18', '#c79a3c', '#5b7486', '#9c4a52', '#efe8da', '#38502f'];
const hash = s => { let n = 7; for (const c of String(s)) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };
export const cloth = b => /^#[0-9a-f]{6}$/i.test(b?.c || '') ? b.c : CLOTH[hash(b?.id ?? b?.t) % CLOTH.length];
const lum = c => { const v = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
export const onCloth = c => { const l = lum(c); return (l + .05) / (.0102 + .05) > 1.05 / (l + .05) ? '#1f1a18' : '#fbf7ef'; };
export const size = b => { const n = hash(b?.id ?? b?.t); return { w: b?.w || 1.6 + n % 17 / 10, h: b?.h || 19 + (n >> 5) % 50 / 10 }; };

const seen = new Map(); // picId -> object URL
let eye;
const load = async e => { const id = e.dataset.pic; try { const u = seen.get(id) || await app.store.pic(id); if (!u) return; seen.set(id, u); e.style.backgroundImage = `url("${u}")`; e.classList.add('has'); } catch { /* the cloth spine stays */ } };
export const forgetPics = () => { seen.forEach(u => URL.revokeObjectURL(u)); seen.clear(); };
function watch(e) {
  if (seen.has(e.dataset.pic)) return load(e);
  eye ??= new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { eye.unobserve(x.target); load(x.target); } }), { rootMargin: '200px' });
  eye.observe(e);
}
/** Just the drawing, `tall` px for a 25 cm book. `src` shows a picture that is not saved yet. */
export function face(b, tall = 150, { n = 1, min = 30, src } = {}) {
  const long = (b?.t || '').length > (tall > 120 ? 24 : 12);
  const s = size(b), k = tall / 25, c = cloth(b), w = Math.round(Math.max(min, Math.min(76, s.w * k * 1.55))), hi = Math.round(Math.min(26, s.h) * k);
  const e = h('span', { class: 'spine' + (long ? ' ln' : '') + (n > 1 ? ' many' : ''), 'aria-hidden': 'true', style: `width:${w}px;height:${hi}px;--c:${c};--on:${onCloth(c)}` }, h('span', { class: 'sp-t' }, b?.unclear && !b.t ? '؟' : b?.t || '؟'), w > 44 && b?.a && h('span', { class: 'sp-a' }, b.a));
  if (src) { e.style.backgroundImage = `url("${src}")`; e.classList.add('has'); } else if (b?.pic) { e.dataset.pic = b.pic; watch(e); }
  if (n < 2) return e;
  const box = h('span', { class: 'stack', style: `--c:${c}` }, e);
  for (let i = 1; i < Math.min(n, 5); i++) box.append(h('i', { style: `height:${hi - (i % 2)}px` }));
  return box;
}
export const alt = b => b?.t || W().unclear;
