// Start, addresses, the frame around every screen.
import { app, W, h, fill, iconBtn, icon, toast, pref, closeAll, btn } from './dom.js';
import { words } from '../words.js';
import { mark } from './mark.js';
import { authScreen, fromMail } from './auth.js';
import { bridge } from './bridge.js';

const root = document.getElementById('app'), arg = new URLSearchParams(location.search);
app.lang = words[pref('lang')] ? pref('lang') : 'ar'; app.open = document.documentElement.hasAttribute('data-open') && !arg.has('demo'); app.demo = arg.has('demo') ? arg.get('demo') || 'yes' : app.open ? 'noreader' : null; // open: the real list without sign-in, see core/open.js
let fresh = false, F = null, H = null, P = null, K = null, D = null, state = 'load', screen = null, main = null, hereNow = '', stopLive = null, scrolls = new Map();
/** The shop's screens come after the door: they are not needed for signing in. */
let inside; const enter = () => inside ??= Promise.all([import('./find.js'), import('./shelves.js'), import('./spine.js'), import('./work.js'), import('./add.js'), import('./shop.js')]).then(([f, s, p, k, a, d]) => { F = f; D = d; if (app.has3d()) import('../shop3d/scene.js').catch(() => {}); H = s; P = p; K = k; a.catchScanner(code => { if (!app.snap || document.querySelector('dialog.full,dialog.cam:not(.scancam)')) return; if (app.onScan) return app.onScan(code); closeAll(); a.scanned(code); }); }, e => { inside = null; throw e; });
const lazy = f => new Proxy({}, { get: (_, k) => (...a) => f().then(m => m[k](...a), () => toast(W().err.offline, { bad: 1 })) });
const addM = lazy(() => import('./add.js'));
app.add = c => addM.add(c); app.capture = c => addM.capture(c); app.scan = c => addM.scan(c); app.request = c => addM.request(c); let lib = null; app.librarian = q => import('./librarian.js').then(m => { lib = m; m.openLibrarian(q); }, () => toast(W().err.offline, { bad: 1 }));
app.go = (to, push) => { closeAll(); if (location.hash === to) return route(true); if (push || true) location.hash = to; };
app.swap = to => { closeAll(); history.replaceState(null, '', to); route(true); };
let gl; /** Can this device draw the shop? */
app.has3d = () => !app.no3d && (gl ??= (() => { try { const c = document.createElement('canvas').getContext('webgl2'); c?.getExtension('WEBGL_lose_context')?.loseContext(); return !!c; } catch { return false; } })());
app.setLang = l => { app.lang = l; pref('lang', l); dress(); if (['staff', 'owner'].includes(state)) frame(); else authScreen(root, state); };
app.signOut = async () => { lib?.forget(); if (app.snap?.raw.pending) toast(W().saving); P?.forgetPics(); D?.forget(); pref('recent', []); await app.store.auth.signOut(); };
app.forget = async () => { P?.forgetPics(); try { Object.keys(localStorage).filter(k => k.startsWith('deffa.')).forEach(k => localStorage.removeItem(k)); } catch { /* nothing kept */ } await app.store.forgetDevice(); };
function dress() { document.documentElement.lang = app.lang; document.documentElement.dir = W().dir; document.title = W().app; }

function frame() {
  const w = W(), tab = (k, to, ic) => h('a', { href: to, 'data-k': k }, icon(ic, 26), h('span', null, w.nav[k]), (k === 'work' || k === 'more') && h('b', { class: 'dot', hidden: true }));
  main = h('main', { id: 'main', tabindex: -1 });
  fill(root, h('div', { class: 'frame-app' }, h('header', { class: 'top' }, h('a', { href: '#/shop', class: 'home', 'aria-label': w.view3d }, mark()), h('span', { id: 'sync', role: 'status' }), h('button', { type: 'button', class: 'libtop', onclick: () => app.librarian() }, icon('bulb', 22), h('span', null, w.lib.title)), app.me?.role === 'owner' && !app.demo && h('a', { href: '#/more/people', class: 'who3', 'aria-label': w.more.people }, icon('people', 22), h('span', null, w.more.people), h('b', { hidden: true })), h('button', { type: 'button', class: 'lang', lang: w.otherCode, 'aria-label': w.other, onclick: () => app.setLang(w.otherCode) }, w.otherCode === 'en' ? 'EN' : 'ع')),
    main, h('nav', { class: 'tabs', 'aria-label': w.app }, tab('shelves', '#/shop', 'shelves'), tab('find', '#/find', 'explore'), h('button', { type: 'button', class: 'plus', 'aria-label': w.nav.add, onclick: () => app.add(here()) }, h('i', null, icon('plus', 34)), h('span', null, w.nav.add)), tab('work', '#/work', 'work'), tab('more', '#/more', 'more'))));
  hereNow = ''; route(true); marks();
}
/** The big plus knows which shelf you are looking at. */
const here = () => { const p = parts(); if (p[0] === 'shop' && p[1] === 'book') { const x = app.store.where(p[2])?.[0]; return x ? { shelf: x.shelf } : {}; } return p[0] === 'shelf' || p[0] === 'shop' && app.snap?.shelves.some(s => s.id === p[1]) ? { shelf: p[1] } : {}; };
const parts = () => location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
async function route(again) {
  if (fresh && !document.querySelector('dialog[open]')) return location.reload(); // a new version arrived: never mix old and new files
  if (!main) return; const key = location.hash || '#/shop'; if (key === hereNow && !again) return;
  if (hereNow) scrolls.set(hereNow, main.scrollTop); hereNow = key; screen?.leave?.(); screen = null;
  let [a, b, c, d] = parts(), s; if (!a) a = 'shop'; if (a === 'shop' && !app.has3d()) a = 'shelves';
  try {
    if (a === 'shop') s = D.shopScreen(main, b, c, d); else if (a === 'shelves') s = H.shelvesScreen(main); else if (a === 'shelf') s = H.shelfScreen(main, b, c, d); else if (a === 'book') s = F.findScreen(main, b);
    else if (a === 'new' || a === 'carry' || a === 'store') { const m = await import('./arrivals.js'); if (hereNow !== key) return; s = m[a === 'new' ? 'newScreen' : a === 'carry' ? 'carryScreen' : 'storeScreen'](main); }
    else if (a === 'work' || a === 'more') { const m = await import(a === 'work' ? './work.js' : './more.js'); if (hereNow !== key) return; s = a === 'work' ? m.workScreen(main, b) : m.moreScreen(main, b, c); }
    else if (a === 'guide') { const m = await import('./lesson.js'); if (hereNow !== key) return; s = m.lessonScreen(main, () => b ? app.add({ shelf: b, ...(c ? { row: +c } : {}) }) : app.go('#/shop')); }
    else if (a === 'subjects') { const m = await import('./subjects.js'); if (hereNow !== key) return; s = m.subjectsScreen(main); }
    else if (a === 'about') { const m = await import('./about.js'); if (hereNow !== key) return; s = m.aboutScreen(main, b); }
    else s = F.findScreen(main);
  } catch (e) { console.error(e); fill(main, h('div', { class: 'page' }, h('p', { class: 'empty', role: 'alert' }, navigator.onLine ? W().err.unknown : W().err.offline), btn(W().again, 'main wideb', () => route(true)))); }
  screen = s; const k = { book: 'find', about: 'find', shop: 'shelves', shelf: 'shelves', new: 'work', carry: 'work', store: 'more', guide: 'more', subjects: 'more' }[a] || a; root.querySelectorAll('.tabs a').forEach(e => e.dataset.k === k ? e.setAttribute('aria-current', 'page') : e.removeAttribute('aria-current'));
  if (a !== 'shelf' || !c) main.scrollTop = again ? main.scrollTop : a === 'book' || a === 'about' ? 0 : scrolls.get(key) || 0;
}
function marks() {
  const w = W(), s = app.snap, e = document.getElementById('sync'); if (!s || !e) return;
  const off = s.sync === 'offline' || navigator.onLine === false; e.className = off ? 'offline' : s.sync; e.textContent = w.sync[off ? 'offline' : s.sync]; e.title = off ? w.offlineLong : '';
  const dot = (k, n) => { const d = root.querySelector(`.tabs a[data-k=${k}] .dot`); if (d) { d.hidden = !n; d.textContent = n > 99 ? '99+' : n; } }; dot('work', K.workCount()); dot('more', app.waiting || 0); const q = root.querySelector('.who3 b'); if (q) { q.hidden = !app.waiting; q.textContent = app.waiting || ''; }
}
/** The owner sees at once who wants to come in: a line over the shop says so and leads there. */
let door = null;
function watchDoor() {
  door?.(); door = null; app.waiting = 0; if (app.me?.role !== 'owner') return;
  door = app.store.members.waiting?.(l => { const more = l.length > app.waiting; app.waiting = l.length; if (more) { if (!location.hash.startsWith('#/more/people')) toast(W().people.count(l.length), { go: () => app.go('#/more/people') }); } if (main && app.snap) { marks(); screen?.draw?.(); } });
}
let arrived = null;
/** A customer's book is here: said once, after whatever is being said now. */
const tellLater = r => { const box = document.getElementById('toast'), f = () => box.hidden && !document.querySelector('dialog[open]') ? toast(`${W().req.here}: ${r.title}`, { go: () => app.go('#/work/requests') }) : setTimeout(f, 1500); setTimeout(f, 800); };
function live(s) {
  const first = !app.snap; app.snap = s; if (!main) return frame();
  const hit = s.requests.filter(r => r.match && r.state !== 'told').map(r => r.id); if (arrived && hit.some(i => !arrived.has(i))) { const r = s.requests.find(r => !arrived.has(r.id) && hit.includes(r.id)); tellLater(r); } arrived = new Set(hit);
  screen?.draw?.(); marks(); import('./caretaker.js').then(m => m.care(), () => {}); // new books are looked after when it is quiet
}
function gate({ state: st, me }) {
  const was = state, wasOwner = app.me?.role === 'owner'; state = st; app.me = me; if ((st === 'owner') !== (wasOwner && !!door)) watchDoor();
  if (st === 'staff' || st === 'owner') { if (was === st && main) return; if (!stopLive) { fill(root, splash(W().loading)); stopLive = () => {}; enter().then(() => { if (['staff', 'owner'].includes(state)) stopLive = app.store.live(live); }, broken); } return; }
  stopLive?.(); stopLive = null; lib?.forget(); D?.forget(); app.snap = null; main = null; screen = null; arrived = null; closeAll(); authScreen(root, st); if (!['removed', 'refused'].includes(st)) setTimeout(() => enter().catch(() => {}), 2500); // while they type
}
const broken = e => { console.error(e); stopLive = null; fill(root, h('div', { class: 'splash' }, mark('big'), h('p', { role: 'alert' }, navigator.onLine ? W().err.unknown : W().err.offline), btn(W().again, 'main tall', () => location.reload()))); };
const splash = text => h('div', { class: 'splash' }, mark('big'), h('p', { role: 'status' }, text));

async function start() {
  dress(); addEventListener('hashchange', () => route()); addEventListener('online', marks); addEventListener('offline', marks);
  document.addEventListener('keydown', e => { if (e.key === '/' && main && !e.target.matches('input,textarea,select') && !document.querySelector('dialog[open]')) { e.preventDefault(); location.hash = '#/find'; setTimeout(() => document.getElementById('q')?.focus(), 30); } });
  if ('serviceWorker' in navigator && !app.demo && isSecureContext) { if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { fresh = true; }); navigator.serviceWorker.register('sw.js').catch(() => {}); }
  try {
    if (app.open) app.store = bridge(await (await import('../core/open.js')).createOpenStore());
    else if (app.demo) app.store = bridge((await import('../core/store.demo.js')).createStore({ role: arg.get('as') || 'owner' }), { demo: true });
    else {
      let config = null; try { config = (await import('../config.js')).default; } catch { /* not connected yet */ }
      if (!config?.firebase) return authScreen(root, 'config');
      app.config = config; app.store = bridge((await import('../core/store.js')).createStore({ config, emulator: config.emulator }));
    }
  } catch (e) { return broken(e); }
  const mode = arg.get('mode'), key = arg.get('oobCode'); if (mode && key && app.store.auth.confirm) { history.replaceState(null, '', location.pathname); await fromMail(mode, key); }
  const w = app.config?.emulator && app.config.walkIn; if (!w) return app.store.auth.onChange(gate);
  // the copy on this computer, started with --no-login: straight in, no door. Never on the real site: it has no emulator.
  let tried = 0; const walk = () => { if (Date.now() - tried < 4000) return; tried = Date.now(); app.store.auth.signIn(w.email, w.password).catch(() => setTimeout(walk, 4500)); };
  app.store.auth.onChange(x => { if (x.me?.email === w.email && ['staff', 'owner'].includes(x.state)) gate(x); else if (x.me?.email !== w.email) walk(); });
}
if (app.demo) globalThis.deffa = app;
start();
