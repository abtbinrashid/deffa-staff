// Small helpers: build elements safely (text is always text), icons, sheets, toast, one way to run an action.
import { words } from '../words.js';
export const app = { lang: 'ar', store: null, snap: null, me: null, go: null };
export const W = () => words[app.lang];
const mem = {}; // private windows can refuse localStorage
export const pref = (k, v) => { k = 'deffa.' + k; try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch { if (v === undefined) return mem[k] ?? null; mem[k] = v; } };
export const digits = s => String(s ?? '').replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x6f0);

export function h(tag, at, ...kids) {
  const e = document.createElement(tag);
  for (const k in at || {}) {
    const v = at[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids);
  return e;
}
const add = (e, k) => { for (const x of k) if (Array.isArray(x)) add(e, x); else if (x != null && x !== false) e.append(x); };
export const fill = (e, ...kids) => { e.replaceChildren(); add(e, kids); return e; };
export const t = (s, cls = '') => h('bdi', { class: ('t ' + cls).trim() }, s); // book titles keep their own direction

const P = { // drawn for this app: square ends, 2 px lines, like the shop's black metal frames
  piece: 'M8 10h11v7a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3zM8 12H6a2 2 0 0 0 0 5h2M11 3v3M15 3v3', find: 'M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM14.5 14.5 20 20', shelves: 'M4 3v18M20 3v18M4 12h16M4 20h16M8 12V6M11 12V5M14 12V7M8 20v-5M11 20v-4M16 20l-2-5', plus: 'M12 4v16M4 12h16', minus: 'M4 12h16', work: 'M4 6l2 2 3-4M4 14l2 2 3-4M12 6h8M12 15h8', more: 'M4 6h16M4 12h16M4 18h16',
  help: 'M8 9a4 4 0 1 1 5.5 3.7L12 14v2M12 19v2', get: 'M12 3v12M7 10l5 5 5-5M4 16v5h16v-5', put: 'M12 15V3M7 8l5-5 5 5M4 16v5h16v-5', mic: 'M9 4h6v9H9zM5 11v2a7 5 0 0 0 14 0v-2M12 18v3M8 21h8', scan: 'M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 8v8M10 8v8M13 8v8M17 8v8', cam: 'M3 7h5l2-3h4l2 3h5v13H3zM12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z', video: 'M3 6h12v12H3zM15 11l6-4v10l-6-4', pen: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', pic: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 5M15 8h2', say: 'M4 9h4l5-5v16l-5-5H4zM16 9c1.5 2 1.5 4 0 6M18.5 6c3 4 3 8 0 12',
  sun: 'M12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M4.900 4.900l1.800 1.800M17.300 17.300l1.800 1.800M4.900 19.100l1.800-1.800M17.300 6.700l1.800-1.800', moon: 'M20 14.500A8.500 8.500 0 1 1 9.500 4a7 7 0 0 0 10.500 10.500z', explore: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.800 8.200l-2.100 5.500-5.500 2.100 2.100-5.500z', star: 'M12 3.500l2.600 5.300 5.900.9-4.300 4.100 1 5.800L12 16.900l-5.200 2.700 1-5.800L3.500 9.700l5.900-.9z', kinds: 'M4 4h6.500v6.500H4zM13.500 7.250a3.250 3.250 0 1 0 6.500 0a3.250 3.250 0 1 0-6.500 0zM4 13.500h6.500V20H4zM16.750 13l3.750 7h-7.500z', bulb: 'M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.700 1-2.500A6 6 0 0 0 12 3zM9.500 19h5M10.500 21.500h3', x: 'M5 5l14 14M19 5 5 19', back: 'M9 5l7 7-7 7', check: 'M4 12l5 6L20 5', move: 'M4 8h14l-4-4M20 16H6l4 4', undo: 'M4 9h10a5 5 0 0 1 0 10H8M8 5 4 9l4 4', box: 'M3 8h18v12H3zM5 4h14l2 4H3zM9 12h6', tag: 'M3 11V4h7l11 11-7 7zM7 8h.01', people: 'M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3 20v-3l3-3h6l3 3v3M16 5a3 3 0 0 1 0 6M18 14l3 3v3', file: 'M5 3h9l5 5v13H5zM14 3v5h5M9 12l6 6M15 12l-6 6', cash: 'M3 10h18v10H3zM6 10V4h12v6M9 14h.01M12 14h.01M15 14h.01M8 17h8', gear: 'M5 7h9M18 7h1M14 5v4M5 12h2M11 12h8M7 10v4M5 17h7M16 17h3M12 15v4', out: 'M10 4H4v16h6M9 12h11M16 8l4 4-4 4', call: 'M5 4h4l2 5-2 2 4 4 2-2 5 2v4c-8 2-17-7-15-15z', cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9', lamp: 'M9 3h6l3 9H6zM12 12v7M8 20h8', down: 'M5 9l7 7 7-7', clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l4 2', flag: 'M6 21V4h12l-3 4 3 4H6'
};
export function icon(n, size = 24) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'aria-hidden': 'true', class: 'ic ic-' + n })) s.setAttribute(k, v);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', P[n] || P.plus); s.append(p); return s;
}
// `markup` is only ever our own constant drawings with numbers in them
export function svg(markup) { const d = document.createElement('div'); d.innerHTML = markup; return d.firstElementChild; }

export const btn = (label, cls, onclick, ic, more) => h('button', { type: 'button', class: cls, onclick, ...more }, ic && icon(ic), h('span', null, label));
export const iconBtn = (label, ic, onclick, cls = '', more) => h('button', { type: 'button', class: ('ib ' + cls).trim(), 'aria-label': label, title: label, onclick, ...more }, icon(ic));
export function field(label, at = {}, extra) {
  const { area, ...a } = at, input = h(area ? 'textarea' : 'input', { autocomplete: 'off', ...a });
  return h('label', { class: 'field' }, h('span', { class: 'fl' }, label, extra && h('small', null, ' ' + extra)), input);
}
export const val = (form, name) => form.elements[name]?.value.trim() ?? '';
export const wait = text => h('p', { class: 'wait', role: 'status' }, h('i', { 'aria-hidden': 'true' }), text);

/** A sheet from the bottom of the phone, a sign in the middle of the laptop. build(body, close) */
export function sheet(title, build, { cls = '', onclose } = {}) {
  const d = h('dialog', { class: 'sheet ' + cls, 'aria-label': title }), close = v => { d.returnValue = ''; result = v; if (d.open) d.close(); };
  let result;
  const body = h('div', { class: 'sh-body' });
  d.append(h('div', { class: 'sh-in' }, h('div', { class: 'sh-top' }, h('h2', null, title), iconBtn(W().close, 'x', () => close())), body));
  d.addEventListener('click', e => { if (e.target === d) close(); });
  d.close_ = close;
  const done = new Promise(r => d.addEventListener('close', () => { d.remove(); onclose?.(result); r(result); }, { once: true }));
  document.body.append(d); build(body, close, d); d.showModal();
  if (!body.querySelector('[autofocus]')) d.querySelector('.sh-top h2').tabIndex = -1, d.querySelector('.sh-top h2').focus({ preventScroll: true });
  return done;
}
export const closeAll = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());

let toastTimer;
export function toast(text, { undo, bad, ms, go } = {}) {
  let box = document.getElementById('toast'); clearTimeout(toastTimer);
  const host = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (box.parentNode !== host) host.append(box);
  fill(box, h('span', null, text), undo && btn(W().undo, 'link', async () => { toast(W().undoing); try { await undo(); toast(W().undone); } catch (e) { toast(why(e), { bad: 1 }); } }, 'undo'), go && btn(W().open, 'link', () => { hide(); go(); }), !undo && !go && iconBtn(W().close, 'x', hide));
  box.className = bad ? 'bad' : ''; box.hidden = false;
  toastTimer = setTimeout(hide, ms || (undo || bad || go ? 9000 : 3500));
  function hide() { clearTimeout(toastTimer); box.hidden = true; if (box.parentNode !== document.body) document.body.append(box); }
}
/** A sheet that closes takes its toast box with it; bring it home first. */
document.addEventListener('close', e => { const b = document.getElementById('toast'); if (b && e.target.contains?.(b)) document.body.append(b); }, true);
const SAID = { 'own-house': 'publisher', 'row-full': 'full', gone: 'conflict', 'not-allowed': 'denied', 'not-verified': 'denied', 'no-title': 'bad', 'no-row': 'bad', 'no-shelf': 'bad', 'bad-count': 'bad', 'bad-picture': 'bad', 'bad-price': 'price', 'bad-isbn': 'isbn', 'not-enough': 'enough', 'sign-in-failed': 'password', 'bad-email': 'email', 'weak-password': 'weak', 'sign-up-closed': 'closed', 'bad-code': 'code', 'not-yourself': 'self' };
export const codeOf = e => SAID[e?.code] || e?.code || 'unknown';
export const why = e => { const m = W().err; return m[e?.why] || m[codeOf(e)] || (navigator.onLine === false ? m.offline : m.unknown); };
/** Run a store action: says it is saving if slow, then what happened with undo, or what to do next. */
export async function act(run, said, button) {
  const slow = setTimeout(() => toast(W().saving, { ms: 60000 }), 350);
  if (button) button.disabled = true;
  try { const r = await run(); clearTimeout(slow); r?.saved?.catch?.(e => toast(why(e), { bad: 1 })); if (said) toast(typeof said === 'function' ? said(r) : said, { undo: r?.undo && (() => r.undo()) }); else if (document.getElementById('toast').textContent.startsWith(W().saving)) document.getElementById('toast').hidden = true; return r ?? true; }
  catch (e) { clearTimeout(slow); console.warn('action', e?.code || e?.message); toast(why(e), { bad: 1 }); return null; }
  finally { if (button) button.disabled = false; }
}
export function pickFile(accept, multiple, capture) {
  return new Promise(res => { const i = h('input', { type: 'file', accept, multiple, capture }); i.addEventListener('change', () => res([...i.files])); i.addEventListener('cancel', () => res([])); i.click(); });
}
export function saveFile(blob, name) { const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const title = id => app.snap?.titles.get(id);
export const sectionOf = id => app.snap?.shelves.find(s => String(s.id) === String(id))?.section || '';
export const shelfName = id => app.snap?.shelves.find(s => String(s.id) === String(id))?.label ?? id;
export const today = () => new Date().toISOString().slice(0, 10);
