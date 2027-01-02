// The window into the shop: one standing point in the middle, one straight before each bookcase. Names over the bookcases, a plus on every
// shelf, and a closer look at one book. Books come from books.js, the empty room from room.js. Nothing is drawn unless something changed.
import * as THREE from './three.js';
import { createBooks, clamp, lerp, ease } from './books.js';
import { createRoom, RING } from './room.js';
import { PLACES } from './data.js';
import { setDay } from './day.js';
import { lightAt } from '../core/sun.js';
export { RING };
export const STORE = 12;
const LOOK = .035;

export function createScene({ canvas, over, picture, pack, onCase, onBook, onAdd, onStore, onShown, warm = true }) {
  const places = structuredClone(PLACES), calm = matchMedia('(prefers-reduced-motion: reduce)'), ids = Object.keys(places).map(Number);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 1, .05, 40), V = (x, y, z) => new THREE.Vector3(x, y, z), P3 = V(0, 0, 0); scene.background = new THREE.Color('#d9d0c1');
  const B = createBooks({ places, renderer, picture, pack, onChange: () => invalidate() }); scene.add(B.group);
  let view = 'shop', sel = null, ready = false, shown = false, titleOf = () => '';

  // ---------- plain boards, only when a picture of the room could not be fetched
  let boards = null; function drawBoards() {
    if (boards) { boards.visible = true; return; } const M = [], C = [], O = new THREE.Object3D(), wood = new THREE.Color('#a8917c'), dark = new THREE.Color('#6f5d4e'), add = (b, x0, x1, y0, y1, z0, z1, c) => { O.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); O.scale.set(x1 - x0, y1 - y0, z1 - z0); O.updateMatrix(); M.push(O.matrix.clone().premultiply(B.matAt(b, (x0 + x1) / 2))); C.push(c); };
    for (const p of B.cases) { for (const r in p.rows) for (const [a, b] of p.seg[r]) { const n = p.bend ? Math.ceil((b - a) / .12) : 1, d = (b - a) / n; for (let i = 0; i < n; i++) { add(p.id, a + i * d, a + (i + 1) * d, p.rows[r] - .04, p.rows[r], -.3, 0, wood); add(p.id, a + i * d, a + (i + 1) * d, p.rows[r], p.rows[r] + .295, -.31, -.3, dark); } }
      if (!p.bend && !p.display) { add(p.id, p.x0 + .003, p.x1 - .003, .1, p.door[1], -.03, 0, wood); for (const x of [p.x0 - .02, p.x1]) add(p.id, x, x + .02, .1, 2.55, -.31, .002, wood); } }
    boards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), M.length); M.forEach((m, i) => { boards.setMatrixAt(i, m); boards.setColorAt(i, C[i]); }); boards.frustumCulled = false; scene.add(boards);
  }
  let opening = false; const first = () => { if (opening) return; opening = true; B.fill().catch(() => {}).then(() => { invalidate(); requestAnimationFrame(() => { shown = true; onShown(); if (warm) room.warm(); }); }); };
  const room = createRoom({ renderer, scene, cam, onLoad() { if (boards) boards.visible = false; invalidate(); requestAnimationFrame(first); }, onMiss() { drawBoards(); invalidate(); first(); } });

  // ---------- daylight: the real hour in Riyadh, or another hour somebody wants to see
  let moment = null; const sun = () => { setDay(lightAt(moment ?? Date.now())); invalidate(); }; setDay(lightAt(Date.now())); setInterval(() => { if (moment === null && canvas.isConnected && !document.hidden) sun(); }, 60e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) sun(); });

  // ---------- standing points
  const stands = { shop: { p: [-3.6, 1.62, 2.85], yaw: -.35, pitch: -.06, fov: 66, free: true } };
  for (const p of B.cases) stands['shelf' + p.id] = { case: p.id, p: V(p.mid, 1.36, p.bend ? 2.6 : Math.min(2.5, p.room)).applyMatrix4(p.M).toArray(), yaw: p.yaw, pitch: p.pitch ?? 0 };
  { const s = room.start(); for (const k in s) Object.assign(stands[k], s[k]); }
  const viewCase = () => +(/^shelf(\d+)$/.exec(view)?.[1] ?? 0);

  // ---------- on top of the picture: one name for a book, a plus for each shelf, names over the bookcases
  const layer = c => { const d = document.createElement('div'); d.className = c; over.append(d); return d; }, softL = layer('soft3 l'), softR = layer('soft3 r'), chipBox = layer('chips3'), plusBox = layer('plus3'), labBox = layer('labs3');
  const project = (b, x, y, z) => B.toWorld(b, P3.set(x, y, z)).project(cam), sx = () => (P3.x + 1) / 2 * W, sy = () => (1 - P3.y) / 2 * H;
  let lab = null, words = { add: '', store: String, row: String };
  function label(text, at) { lab?.el.remove(); lab = null; if (!text) return; const el = document.createElement('div'); el.className = 'lab3'; el.dir = 'auto'; el.textContent = text; labBox.append(el); lab = { el, at }; }
  function placeLabel() { const q = lab.at(); if (!q) { lab.el.style.visibility = 'hidden'; return; } project(...q); lab.el.style.visibility = P3.z > 1 ? 'hidden' : ''; const w = lab.w ??= lab.el.offsetWidth, h = lab.h ??= lab.el.offsetHeight, x = clamp(sx() - w / 2, 6, Math.max(6, W - w - 6)), y = clamp(sy() - h - 8, pad.t + 4, H - pad.b - h - 4); lab.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  let plus = [];
  function drawPlus() {
    plusBox.replaceChildren(); plus = []; const b = viewCase(); if (!b || !ready || sel !== null || !B.S.rows) return invalidate();
    for (const q of B.spots(b)) { const el = document.createElement('button'); el.type = 'button'; el.className = 'at-' + q.kind; el.dataset.r = q.r; el.title = words.add; el.setAttribute('aria-label', `${words.add}: ${words.row(b, q.r)}`); el.innerHTML = '<i></i>'; el.onclick = () => onAdd(b, q.r); plusBox.append(el); const p = { q, el }; if (q.kind === 'store' && q.n) { const t = document.createElement('button'); t.type = 'button'; t.className = 'tag'; t.textContent = words.store(q.n); t.onclick = () => onStore(b); plusBox.append(t); p.tag = t; } plus.push(p); }
    invalidate();
  }
  function placePlus() { for (const { q, el, tag } of plus) { project(q.b, q.x, q.y, q.z); const x = clamp(sx(), 20, W - 20), y = sy(), on = !glide && !lit.length && P3.z < 1 && Math.abs(sx() - x) < 40 && y > pad.t && y < H - pad.b + 30; el.style.display = on ? '' : 'none'; if (on) el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; if (tag) { project(q.b, q.tx, q.y, q.z); tag.style.display = on ? '' : 'none'; tag.style.transform = `translate(${sx().toFixed(1)}px,${sy().toFixed(1)}px) translate(-50%,-50%)`; } } }
  const chips = new Map(); for (const b of ids) { const el = document.createElement('button'); el.type = 'button'; el.dataset.k = b; el.onclick = () => onCase(litAt.get(b) ?? b); el.style.display = 'none'; chipBox.append(el); chips.set(b, el); }
  /** While a subject is lit: which bookcases have some of its books in sight. Only those keep their button, and it leads to the side with the most. */
  let litAt = new Map(); function findLit() {
    litAt = new Map(); const n = {}, c = lit.length ? B.S.state?.current : null; for (const b in c) for (const r in c[b]) if (+r !== STORE) for (const g of c[b][r]) if (litSet.has(g)) n[b] = (n[b] ?? 0) + 1;
    for (const b of Object.keys(n).sort((x, y) => n[x] - n[y])) litAt.set(places[b]?.side ? places[b].display : +b, +b); chipBox.classList.toggle('lit3', lit.length > 0); for (const el of chips.values()) el.w = el.h_ = 0;
  }
  let signOf = b => String(b); function setSigns(f) { signOf = b => f(b).name; for (const [k, b] of chips) { const n = f(k); b.innerHTML = '<b></b><i></i>'; b.firstChild.textContent = n.name; b.lastChild.textContent = n.sub; b.classList.toggle('lit', !!n.lit); b.classList.toggle('dull', !!n.dull); b.w = b.h_ = 0; } invalidate(); }
  /** Before a bookcase: the ones beside it are softly out of focus, so the eye stays on the one that was asked for. */
  function placeSoft() { const b = viewCase(), p = places[b], on = !!p && !p.display && !glide; for (const e of [softL, softR]) e.classList.toggle('on', on); if (!on) return; let a = 1e9, c = -1e9; for (const x of [p.x0 - .03, p.x1 + .03]) { project(b, x, 1.3, .01); a = Math.min(a, sx()); c = Math.max(c, sx()); } softL.style.width = Math.max(0, a).toFixed(1) + 'px'; softR.style.width = Math.max(0, W - c).toFixed(1) + 'px'; }
  function placeChips() { B.S.here = viewCase(); B.setOnly(places[B.S.here]?.display ?? 0); // the nearest bookcase keeps its place; a name that would lie on another steps down
    const show = view === 'shop' && !glide, used = [], list = [];
    for (const [k, el] of chips) { const p = places[k]; if (p.side || (lit.length && !litAt.has(k))) { el.style.display = 'none'; continue; } if (p.display) project(k, p.mid, p.low ?? (p.pitch ? 1.02 : 1.9), -p.depth); else project(k, p.mid, 2.62, .03); const x = sx(), y = sy(), on = show && P3.z < 1 && x > 20 && x < W - 20 && Math.abs(P3.y) < 1.2; el.style.display = on ? '' : 'none'; if (on) list.push({ el, x, y, d: P3.set(p.mid, 1.4, 0).applyMatrix4(p.M).distanceTo(cam.position) }); }
    for (const c of list.sort((a, b) => a.d - b.d)) { const w = c.el.w ||= c.el.offsetWidth, h = c.el.h_ ||= c.el.offsetHeight, x = clamp(c.x - w / 2, 6, Math.max(6, W - w - 6)); let y = clamp(c.y - h - 6, pad.t + 4, H - pad.b - 40); for (let i = 0; i < 8; i++) { const o = used.find(o => x < o[0] + o[2] + 4 && x + w + 4 > o[0] && y < o[1] + o[3] + 4 && y + h + 4 > o[1]); if (!o) break; y = o[1] + o[3] + 5; } used.push([x, y, w, h]); c.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
  }

  // ---------- camera: turns its head in the middle; before a bookcase always straight on, only the picture slides
  let W = 1, H = 1, pad = { t: 0, b: 0 }, glide = null, userCam = false, at = stands.shop; const cur = { x: 0, y: 1.4, z: 3, yaw: 0, pitch: 0, fov: 46, sx: 0, sy: 0 }, goal = { ...cur }, near1 = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b)), perPx = c => 2 * Math.tan(c.fov * Math.PI / 360) / H;
  function fence(c) { c.fov = clamp(c.fov, at.free ? 22 : 9, 84); if (at.free) c.pitch = clamp(c.pitch, -.6, .5); if (!at.free) { c.yaw = near1(at.yaw, c.yaw); c.pitch = at.pitch ?? 0; c.sx = clamp(c.sx, -.7, .7); c.sy = clamp(c.sy, -.65, .65); } return c; }
  function frame(st, pts) {
    const c = { x: st.p[0], y: st.p[1], z: st.p[2], yaw: st.yaw, pitch: st.pitch ?? 0, fov: 50, sx: 0, sy: 0 }, fw = Math.max(120, W - 16) / H, fh = Math.max(120, H - pad.t - pad.b - 12) / H, v = V(0, 0, 0), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -(st.pitch ?? 0)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -st.yaw)); let l = 9, m = -9, n = 9, o = -9;
    for (const p of pts) { v.copy(p); v.x -= c.x; v.y -= c.y; v.z -= c.z; v.applyQuaternion(q); const k = Math.max(.05, -v.z); l = Math.min(l, v.x / k); m = Math.max(m, v.x / k); n = Math.min(n, v.y / k); o = Math.max(o, v.y / k); }
    c.sx = (l + m) / 2; c.sy = (n + o) / 2; c.fov = clamp(2 * Math.atan(Math.max((m - l) / fw, (o - n) / fh) / 2) * 180 / Math.PI, 9, 84); return c;
  }
  const rect = (b, x0, x1, y0, y1, z = 0) => { const n = places[b].bend ? 6 : 1, out = []; for (let i = 0; i <= n; i++) for (const y of [y0, y1]) out.push(B.toWorld(b, V(lerp(x0, x1, i / n), y, z))); return out; };
  function viewCam() {
    const st = at = stands[view]; if (st.free) return { x: st.p[0], y: st.p[1], z: st.p[2], yaw: faced ?? st.yaw, pitch: st.pitch, sx: 0, sy: 0, fov: W < H * .8 ? 84 : st.fov };
    const p = places[st.case]; if (p.display) return frame(st, p.pitch ? [...rect(p.id, p.x0 - .04, p.x1 + .04, .2, .26), ...rect(p.id, p.mid - (p.x1 - p.mid) * .75, p.mid + (p.x1 - p.mid) * .75, 1.02, 1.12, -p.depth)] : rect(p.id, p.x0 - .12, p.x1 + .12, .1, p.low ?? 1.9)); const low = Object.keys(B.S.state?.current[p.id] ?? {}).some(r => +r !== STORE && p.rows[r] === undefined); return frame(st, rect(p.id, p.x0 - .11, p.x1 + .05, low ? 0 : .12, Math.max(...Object.values(p.rows)) + .3));
  }
  function closeUp(e) { const m = Math.max(0, (.42 - (e.x1 - e.x0)) / 2); return frame(at, rect(e.b, e.x0 - m, e.x1 + m, e.y - .05, e.y + .4, places[e.b].dz?.[e.r])); }
  function glideTo(c, ms = 900) { c.yaw = near1(c.yaw, cur.yaw); const far = Math.hypot(c.x - cur.x, c.z - cur.z) > .05; if (far) room.onStand(view); Object.assign(goal, c); userCam = false; if (calm.matches || !ms || far || !shown) { Object.assign(cur, goal); glide = null; } else glide = { t0: performance.now(), ms, from: { ...cur }, to: { ...goal } }; invalidate(); }
  function applyCam() { cam.position.set(cur.x, cur.y, cur.z); cam.rotation.set(cur.pitch, cur.yaw, 0, 'YXZ'); cam.fov = cur.fov; cam.aspect = W / H; const u = 1 / perPx(cur); cam.setViewOffset(W, H, cur.sx * u, -(pad.t - pad.b) / 2 - cur.sy * u, W, H); cam.updateMatrixWorld(); room.onCamera(cam); }
  function drag(dx, dy) { glide = null; const k = perPx(goal); if (at.free) { goal.yaw += Math.atan(dx * k); goal.pitch += Math.atan(dy * k); } else { goal.sx -= dx * k; goal.sy += dy * k; } fence(goal); if (!at.free) Object.assign(cur, goal); userCam = true; invalidate(); }
  function zoomAt(px, py, f) { glide = null; const x = px - W / 2, y = (H + pad.t - pad.b) / 2 - py, a = perPx(goal); goal.fov *= f; fence(goal); const b = perPx(goal); if (at.free) { goal.yaw -= Math.atan(x * a) - Math.atan(x * b); goal.pitch += Math.atan(y * a) - Math.atan(y * b); } else { goal.sx += x * (a - b); goal.sy += y * (a - b); } fence(goal); userCam = true; invalidate(); }

  // ---------- lit books answer a finger that lands near them, and zooming in goes towards them
  function nearLit(px, py, reach) { // the lit book nearest to a point of the picture, measured from its edges
    const c = viewCase(); let best = null, bd = reach; for (const g of litSet) for (const b of B.bookOf(g)) { if (b.gone || (c && b.at !== c)) continue; const p = b.pos, z = p.z; project(b.at, p.x, p.y, z); if (P3.z > 1) continue; const x = sx(), y0 = sy(); project(b.at, p.x, p.y + b.h, z); const y1 = sy(); if (x < 0 || x > W || y0 < pad.t || y1 > H - pad.b) continue; const d = Math.hypot(Math.max(0, Math.abs(px - x) - 3), Math.max(0, y1 - py, py - y0)); if (d < bd) { bd = d; best = { b, x, y: (y0 + y1) / 2 }; } }
    return best;
  }
  let pull = null, pullT = 0; function zoomTo(px, py, f) { zoomAt(px, py, f); if (f >= 1 || !litSet.size || sel !== null) return; const now = performance.now(); if (now - pullT > 500) pull = nearLit(px, py, W * .6)?.b ?? null; pullT = now; if (!pull) return; project(pull.at, pull.pos.x, pull.pos.y + pull.h / 2, pull.pos.z); if (P3.z > 1) return; const x = sx(), y = sy(), k = 1 / f - 1, m = (1 - f) * 1.5; drag((px - x) * k + (W / 2 - x) * m, (py - y) * k + ((H + pad.t - pad.b) / 2 - y) * m); }

  // ---------- pointer
  let litSet = new Set(); const ptr = new Map(), ray = new THREE.Raycaster(); let moved = 0, pinch = null, hoverAt = null; const aim = (x, y) => { ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, 1 - y / H * 2), cam); return ray.ray; }, xy = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const seen = b => { const c = viewCase(); return b && (!c || b.at === c) && (!litSet.size || litSet.has(b.g)) ? b : null; }; // while a subject is lit only its books answer; before a bookcase only its own books answer; the next one opens as a whole
  function setHover(b) { if (b === B.hover) return; B.setHover(b); canvas.classList.toggle('onbook', !!b); if (sel === null) label(b && titleOf(b.g), () => [b.at, b.pos.x, b.pos.y + b.h, b.pos.z]); }
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, xy(e)); moved = ptr.size === 1 ? 0 : 99; pinch = null; });
  canvas.addEventListener('pointermove', e => {
    const p = xy(e), o = ptr.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') { hoverAt = p; invalidate(); } return; } const dx = p[0] - o[0], dy = p[1] - o[1]; ptr.set(e.pointerId, p);
    if (ptr.size === 1) { moved += Math.hypot(dx, dy); if (moved > 6) { canvas.classList.add('drag'); setHover(null); drag(dx, dy); } }
    else { const [a, b] = [...ptr.values()], q = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; if (pinch) { zoomTo(q.x, q.y, pinch.d / Math.max(20, q.d)); drag(q.x - pinch.x, q.y - pinch.y); } pinch = q; }
  });
  function click(px, py, reach = 0) { const r = aim(px, py), b = seen(B.pick(r)) ?? (sel === null && litSet.size ? nearLit(px, py, reach)?.b : null); if (b) { touched = b.g; return onBook(b.g, b.at); } if (sel !== null) return onBook(null, viewCase()); const c = B.caseAt(r, 0); if (c && c.id !== viewCase()) onCase(c.id); }
  const up = e => { const had = ptr.delete(e.pointerId); pinch = null; canvas.classList.remove('drag'); if (had && e.type === 'pointerup' && moved <= 6 && e.button === 0) click(...xy(e), e.pointerType === 'mouse' && innerWidth > 899 ? 12 : 34); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { hoverAt = null; setHover(null); invalidate(); }); canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => { e.preventDefault(); const u = e.deltaMode === 1 ? 16 : 1; zoomTo(...xy(e), Math.exp(clamp(e.deltaY * u, -160, 160) * (e.ctrlKey ? .008 : .0016))); }, { passive: false });

  // ---------- what is shown
  const home = g => { const c = B.S.state?.current; for (const b in c) for (const r in c[b]) if (c[b][r].includes(g)) return { b: +b, r: +r }; return null; };
  let faced = null; function setView(b) { faced = null; const v = b ? 'shelf' + b : 'shop', same = v === view; clearSel(); if (same && ready && !userCam) { drawPlus(); return glideTo(viewCam(), 700); } view = v; setHover(null); if (lit.length) relight(); glideTo(viewCam()); drawPlus(); }
  function clearSel() { halt(); if (sel === null) return; const g = sel; sel = null; B.S.sel = null; label(null); relight(); noSlot(); if (planned) { planned = false; return B.show(B.nowRows(), { still: true }); } for (const b of B.bookOf(g)) { const p = B.S.target.get(b); if (p) B.send(b, p, { ms: 400 }); } }
  // "where is it": from the middle of the shop, turn to the bookcase, come nearer, stand before it. A touch on the way ends it.
  let way = [], touched = null; const halt = () => { const on = way.length > 0; way.forEach(clearTimeout); way = []; return on; }, then = (ms, f) => way.push(setTimeout(f, ms));
  const gone = t => t * t * (1.5 - .5 * t), come = t => 1 - (1 - t) ** 3, soft = t => .5 - .5 * Math.cos(Math.PI * t); // leaving the middle, settling before the bookcase, then gently in to the book
  function travel(b, end) {
    const v = 'shelf' + b, p = places[b], m = stands.shop.p, aimY = p.display ? .6 : 1.35, c = B.toWorld(b, V(p.mid, aimY, p.display ? -p.depth : 0)).clone(), dx = c.x - m[0], dz = c.z - m[2], d = Math.hypot(dx, dz), yaw = Math.atan2(-dx, -dz), wide = { x: m[0], y: m[1], z: m[2], yaw, pitch: -.05, fov: 72, sx: 0, sy: 0 };
    const sign = () => label(signOf(b), () => p.display ? [b, p.mid, p.low ?? (p.pitch ? 1.05 : 1.95), -p.depth] : [b, p.mid, 2.3, .05]);
    let ready_ = false; Promise.resolve(room.preload?.(v)).finally(() => { ready_ = true; }); const here = Math.hypot(cur.x - m[0], cur.z - m[2]) < .05 && !glide ? { ...cur } : { ...wide, yaw: yaw + (yaw > -.35 ? -.7 : .7) };
    view = 'shop'; at = stands.shop; drawPlus(); glideTo({ ...wide, pitch: Math.atan2(aimY - m[1], d), fov: clamp(2 * Math.atan(1.3 / d) * 180 / Math.PI, 20, 60) }); Object.assign(cur, here); goal.yaw = near1(goal.yaw, cur.yaw); glide = { t0: performance.now(), ms: 1100, e: gone, from: { ...cur }, to: { ...goal } }; invalidate(); sign();
    const since = performance.now(), arrive = () => { if (!ready_ && performance.now() - since < 4000) return then(50, arrive); view = v; const f = viewCam(); glideTo(f); cur.fov = Math.min(84, f.fov * 1.2); glide = { t0: performance.now(), ms: 700, e: come, from: { ...cur }, to: { ...goal } }; way = []; drawPlus(); then(850, () => { way = []; end(); }); }; then(1110, arrive); // never there before its picture is
  }
  // the step acted out: room is made first, the book comes out, its new neighbours part, and it goes in between them
  let planned = false, slotAt = null, slotK = 0, slotTo = 0; const slot = new THREE.Group(), slotM = new THREE.MeshBasicMaterial({ color: '#8f9c69', toneMapped: false }), [sL, sR, sB] = [0, 1, 2].map(() => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), slotM); slot.add(o); return o; }); slot.visible = false; slot.matrixAutoUpdate = false; scene.add(slot);
  function drawSlot() { // the green marker: a foot and two posts as wide as the book
    slot.visible = !!slotAt && slotK > 0; if (!slot.visible) return; const { b, r, x, y, x0, x1 } = slotAt, w = (x1 - x0) * slotK, h = .262, z = places[b].dz?.[r] ?? 0; slot.matrix.copy(B.matAt(b, x)); slot.matrixWorldNeedsUpdate = true;
    sB.scale.set(w + .006, .013, .008); sB.position.set(x, y - .013, z + .005); sL.scale.set(.0026, h * slotK, .003); sR.scale.copy(sL.scale); sL.position.set(x - w / 2 - .0015, y + h * slotK / 2, z + .003); sR.position.set(x + w / 2 + .0015, y + h * slotK / 2, z + .003);
  }
  const noSlot = () => { slotAt = null; slotK = slotTo = 0; }, pair = e => frame(at, rect(e.b, e.x0 - .1, e.x1 + .1, e.y - .03, e.y + .31, places[e.b].dz?.[e.r])); // near enough to read exactly which two
  function carry(g, m) {
    const rows = B.nowRows(), s = rows[m.b], mine = B.bookOf(g); let T = 0; const settle = (o, t, skip) => { for (const b of B.all) if (!skip.has(b.g) && t.get(b) && B.S.target.get(b)?.b === m.b) B.send(b, t.get(b), o); };
    planned = true; for (const q of m.room) { s[q.from] = s[q.from].filter(i => !q.ids.includes(i)); s[q.to] = q.to < q.from ? [...(s[q.to] ?? []), ...q.ids] : [...q.ids, ...(s[q.to] ?? [])]; const t = B.layout(structuredClone(rows)), set = new Set([...q.ids, g]); then(T, () => { B.setFocus(q.ids); glideTo(viewCam(), 700); if (glide) glide.e = soft; settle({ ms: 800, delay: 500 }, t, set); let i = 0; for (const id of q.ids) for (const b of B.bookOf(id)) B.send(b, t.get(b), { fly: true, ms: 1300, delay: 600 + i++ * 25, swell: .06 }); B.S.target = t; invalidate(); }); T += 2100 + 25 * q.ids.length; }
    for (const r in s) s[r] = s[r].filter(i => i !== g); const row = s[m.row] ??= [], at_ = m.after === null ? 0 : row.indexOf(m.after) + 1; row.splice(at_, 0, g); const near = [g, row[at_ - 1], row[at_ + 1]].filter(x => x !== undefined), t = B.layout(rows), dst = B.extent(g, t); if (!dst) return;
    const proud = b => ({ ...t.get(b), z: t.get(b).z + .028 }); if (calm.matches) { for (const b of B.all) if (t.get(b)) B.put(b, b.g === g ? proud(b) : t.get(b)); B.S.target = t; B.setFocus(near); glideTo(pair(dst), 0); slotAt = dst; slotK = slotTo = 1; return; }
    then(T, () => { B.setFocus(near); mine.forEach((b, i) => { const p = B.S.target.get(b); if (p) B.send(b, { ...p, z: p.z + .13 }, { ms: 500, delay: Math.min(i * 50, 250) }); }); invalidate(); }); // out it comes
    then(T + 750, () => { label(null); glideTo(pair(dst), 1300); if (glide) glide.e = soft; }); // to the two books, still side by side
    then(T + 2200, () => { settle({ ms: 800 }, t, new Set([g])); B.S.target = t; slotAt = dst; slotTo = 1; invalidate(); }); // they part, the green marker holds the place
    then(T + 3200, () => { mine.forEach((b, i) => B.send(b, proud(b), { fly: true, ms: 1400, delay: Math.min(i * 90, 450), swell: .05 })); invalidate(); }); // and in between them
    then(T + 4700, () => { way = []; label(m.say, () => { const x = B.extent(g); return x && [x.b, x.x, x.y + x.h, .05 + (places[x.b].dz?.[x.r] ?? 0)]; }); invalidate(); });
  }
  function select(g, move = null) { // go to the book, bring it a little forward, let the others step back
    const h = home(g); if (!h) return false; if (sel !== null && (sel !== g || planned)) clearSel(); const v = 'shelf' + h.b, e = B.extent(g); sel = g; B.S.sel = g; setHover(null); halt(); const walk = touched !== g && shown && !calm.matches && view !== v; touched = null; if (!walk) { view = v; at = stands[v]; drawPlus(); }
    if (!e) { const near = () => { glideTo(viewCam()); const q = B.spot(h.b, STORE, null); label(titleOf(g), () => [h.b, q.x, q.y + .1, .03]); }; walk ? travel(h.b, near) : near(); return true; } // behind the cupboard doors
    B.setFocus([g]); for (const b of B.bookOf(g)) { const p = B.S.target.get(b); if (p) B.send(b, { ...p, z: p.z + LOOK }, { ms: 450 }); } const near = () => { glideTo(closeUp(e), walk ? 1200 : 1000); if (glide) glide.e = soft; if (move) then(walk ? 1700 : 1500, () => { way = []; carry(g, move); }); label(titleOf(g), () => { const x = B.extent(g); return x && [x.b, x.x, x.y + x.h, .02 + (places[x.b].dz?.[x.r] ?? 0)]; }); }; walk ? travel(h.b, near) : near(); return true;
  }
  // a subject somebody asked for: its books keep their light until the subject is closed
  let lit = []; const relight = () => B.setFocus(lit, .2, lit.length ? view === 'shop' ? .85 : .6 : 0); // strong from afar, lighter where the titles are read
  function light(gids) { lit = gids; litSet = new Set(gids); pull = null; findLit(); if (sel === null) relight(); invalidate(); }
  /** From the middle: turn to where most of the lit books can be seen at once, each counted by how wide it looks from here. */
  function face() {
    if (view !== 'shop' || !lit.length) return; const m = stands.shop.p, seen_ = [], half = Math.atan(Math.tan(viewCam().fov * Math.PI / 360) * W / H) * .8;
    for (const g of lit) for (const b of B.bookOf(g)) { const p = B.S.target.get(b); if (!p) continue; const M = B.matAt(p.b, p.x).elements, x = M[0] * p.x + M[8] * p.z + M[12] - m[0], z = M[2] * p.x + M[10] * p.z + M[14] - m[2], d = Math.hypot(x, z), k = -(x * M[8] + z * M[10]) / d; if (k > .12) seen_.push([Math.atan2(-x, -z), k * b.w / d]); }
    let best = null, top = 0; for (let i = 0; i < 72; i++) { const y = i * Math.PI / 36; let n = 0; for (const [a, k] of seen_) { const o = Math.abs(Math.atan2(Math.sin(a - y), Math.cos(a - y))); if (o < half) n += k * (1 - .4 * o / half); } if (n > top) { top = n; best = y; } }
    if (best !== null) { faced = best; glideTo(viewCam(), 1300); }
  }
  let flashT = 0; function flash(gids) { if (sel !== null || !gids.length) return; clearTimeout(flashT); B.setFocus(gids, .45); if (gids.length === 1) label(titleOf(gids[0]), () => { const x = B.extent(gids[0]); return x && [x.b, x.x, x.y + x.h + .012, x.z]; }); flashT = setTimeout(() => { if (sel === null) { relight(); label(null); } }, 4000); }
  function setState(s, names) { titleOf = names; if (planned) { halt(); planned = false; noSlot(); } const first_ = !ready; B.setState(s); ready = true; findLit(); if (lit.length && sel === null) relight(); const keep = sel; B.show(B.nowRows(), { still: first_ || !canvas.isConnected }); if (keep !== null) { if (home(keep)) for (const b of B.bookOf(keep)) { const p = B.S.target.get(b); if (p) B.send(b, { ...p, z: p.z + LOOK }, { ms: 450 }); } } drawPlus(); if (first_) { room.onStand(view); Object.assign(goal, viewCam()); Object.assign(cur, goal); } invalidate(); }

  // ---------- drawing, only when something changes and only while the shop is on screen
  let raf = 0, last = 0, ms = 0, frames = 0; const invalidate = () => { if (!raf && canvas.isConnected) raf = requestAnimationFrame(tick); }, approach = (k, r) => { const d = goal[k] - cur[k]; if (Math.abs(d) < 1e-4) { cur[k] = goal[k]; return false; } cur[k] += d * r; return true; };
  function tick(now) {
    raf = 0; if (!canvas.isConnected) return; frames++; const t0 = performance.now(), dt = Math.min(.05, (now - last) / 1000 || .016); last = now; let live = false; const q = calm.matches ? 1 : 1 - Math.exp(-dt * 11);
    if (glide) { const g = glide, t = clamp((now - g.t0) / g.ms, 0, 1), k = (g.e ?? ease)(t); for (const i in cur) cur[i] = lerp(g.from[i], g.to[i], k); if (t >= 1) { glide = null; Object.assign(cur, goal); } live = true; } else for (const i in cur) live = approach(i, q) || live;
    applyCam(); if (hoverAt && !ptr.size) { if (glide) setHover(null); else setHover(B.busy() ? null : seen(B.pick(aim(...hoverAt)))); hoverAt = null; }
    live = B.step(now, dt) || live; if (slotK !== slotTo) { slotK += (slotTo - slotK) * q; if (Math.abs(slotTo - slotK) < .003) slotK = slotTo; live = true; } drawSlot(); const dim = lerp(1, B.dim.value, .8); room.onDim(dim); boards?.material.color.setScalar(dim); B.look(cam, W, H, live); renderer.render(scene, cam); if (lab) placeLabel(); if (plus.length) placePlus(); placeSoft(); placeChips(); ms = performance.now() - t0; if (live) invalidate();
  }
  function resize(p) { if (p) pad = p; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; if (w !== W || h !== H) { W = w; H = h; renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(W, H, false); } if (ready && !userCam && !way.length) { const e = sel !== null && B.extent(sel); const c = e ? planned ? pair(e) : closeUp(e) : viewCam(); c.yaw = near1(c.yaw, cur.yaw); Object.assign(goal, c); if (glide) Object.assign(glide.to, c); } invalidate(); }
  canvas.addEventListener('webglcontextrestored', invalidate);
  return { ids, resize, setTime(ms) { moment = ms; sun(); }, setView, select, setState, setSigns, flash, light, face, invalidate, setWords(w) { words = w; drawPlus(); }, turn(d) { if (view !== 'shop') return; goal.yaw += d; userCam = true; invalidate(); }, clear() { clearSel(); B.setState({ current: {}, groups: [] }); B.show({}, { still: true }); invalidate(); },
    get shown() { return shown; }, get view() { return viewCase(); }, get sel() { return sel; }, screen(g) { const e = B.extent(g); if (!e) return null; project(e.b, e.x, e.y + e.h / 2, e.z); return [sx(), sy()]; }, info: () => ({ frames, ms, live: !!raf, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, textures: renderer.info.memory.textures, ...B.info() }) };
}
