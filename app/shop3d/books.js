// The books of the whole shop, on their own: no room, no walls, no light passes. Give it the state and it builds the books in a few
// draw calls, stands them in their bookcases, moves them, and says which one a ray hits. Whoever owns the page owns camera and room.
//
//   const B = createBooks({ places, renderer, onChange, picture }); scene.add(B.group);
//   B.setState({ current, groups }); B.show(B.nowRows());   // current = { bookcase: { row: [gid, ...] } }, right to left
//   each frame: live = B.step(now, dt); B.look(cam, W, H, moving); renderer.render(scene, cam)
//
// Every bookcase has a flat front of its own (data.js): x to the right, y up, z towards the reader. `picture(id)` gives the address of a
// spine picture of the shop's own list, or nothing; without one the title is painted on the colour of the book.
// Taken from the shop's own 3D page and kept to what this app needs: no modelled books, no picture sheets.
import * as THREE from './three.js';

const CM = .01, D = .16, BOOK_Z = -.02, STORE = 12, FLAT = new THREE.Matrix4();
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
export const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973; };
const CLOTH = ['#5a2a2c', '#2f4558', '#3d5240', '#6d5636', '#39363f', '#7c3f2b', '#28545a', '#8a7a5c'];

// matrix element 3 is never used by a rigid body: it carries how far the book stands out of the shelf, so that it takes the room's light
const VERT = `
#include <common>
#include <batching_pars_vertex>
attribute vec4 tint, baked; uniform float uGain;
centroid varying vec2 vUv; centroid varying vec3 vT, vL, vN, vP; centroid varying float vTex, vOpen;
void main(){
  vUv = uv; vT = pow(tint.rgb, vec3(2.2)); vTex = tint.a;
  mat4 M = modelMatrix;
  #ifdef USE_BATCHING
    M = modelMatrix * getBatchingMatrix(getIndirectIndex(gl_DrawID));
  #endif
  vOpen = smoothstep(.015, .15, M[0].w); M[0].w = 0.;
  vN = normalize(mat3(M) * normal);
  vec3 room = vec3(.93, .9, .85) * (.86 + .16 * vN.y), b = baked.rgb * 2. * uGain;
  vL = mix(b, max(b, room), vOpen);
  vec4 w = M * vec4(position, 1.); vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `
uniform sampler2D map, env; uniform vec4 uRect; uniform float uDim, uOn;
centroid varying vec2 vUv; centroid varying vec3 vT, vL, vN, vP; centroid varying float vTex, vOpen;
#include <common>
void main(){
  vec3 a = mix(vT, texture2D(map, (vUv - uRect.xy) / (uRect.zw - uRect.xy)).rgb, vTex * uOn);
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP), R = reflect(-V, N);
  vec2 e = vec2(atan(R.z, R.x) * .15915494 + .5, 1. - acos(clamp(R.y, -1., 1.)) * .31830989);
  float f = .025 + .35 * pow(1. - max(dot(N, V), 0.), 5.);
  vec3 s = textureLod(env, e, 4.).rgb * f * vTex * clamp(dot(vL, vec3(.4)), .15, 1.2);
  gl_FragColor = vec4(max(a * vL + s, 0.) * uDim, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createBooks({ places, renderer, gain = 1, onChange = () => {}, picture: address = async () => null }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), cases = Object.values(places), group = new THREE.Group();
  const TL = new THREE.TextureLoader(), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), small = matchMedia('(pointer:coarse), (max-width:760px)').matches;
  const tune = t => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso; t.needsUpdate = true; return t; };
  const loadTex = u => new Promise((ok, no) => TL.load(u, t => ok(tune(t)), undefined, no));

  // ---------- where a point of a bookcase's own front really is
  const inv = new THREE.Matrix4(), P3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  for (const p of cases) { p.M = new THREE.Matrix4().makeRotationY(p.yaw).setPosition(p.off * p.faces[0], 0, p.off * p.faces[1]); p.I = p.M.clone().invert(); }
  const bendAt = (p, x) => { const { flat, r } = p.bend, u = clamp(x, p.x0, p.x1) - p.mid, a = Math.sign(u) * Math.max(0, Math.abs(u) - flat) / r; return { x: p.mid + clamp(u, -flat, flat) + r * Math.sin(a), z: r * (1 - Math.cos(a)), a: -a }; };
  function matAt(b, x, out = new THREE.Matrix4()) { // front -> shop, right for everything near x (only the half circle turns along its length)
    const p = places[b]; if (!p) return out.copy(FLAT); if (!p.bend) return out.copy(p.M); const q = bendAt(p, x), c = Math.cos(q.a), s = Math.sin(q.a);
    return out.set(c, 0, s, q.x - c * x, 0, 1, 0, 0, -s, 0, c, q.z + s * x, 0, 0, 0, 1).premultiply(p.M);
  }
  const mA = new THREE.Matrix4(), toWorld = (b, v) => v.applyMatrix4(matAt(b, v.x, mA));
  const rowY = (b, r) => { const y = places[b]?.rows ?? {}, last = Math.max(...Object.keys(y)); return y[r] ?? .01; };
  const segs = (b, r) => places[b].seg[r] ?? [[places[b].x0, places[b].x1]];
  const cap = (b, r) => segs(b, r).reduce((s, [a, c]) => s + c - a - .003, 0) * 100;
  const isStore = (b, r) => +r === STORE || !!places[b]?.loose;

  // ---------- materials
  const uEnv = { value: plainEnv() }, dim = { value: 1 }, dimNone = { value: 1 }, uGain = { value: gain }, white = tune(new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1));
  const mat = (map, d = dim, rect = [0, 0, 1, 1], on = 1, g = uGain) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, extensions: { multiDraw: true },
    uniforms: { map: { value: map }, env: uEnv, uDim: d, uOn: { value: on }, uGain: g, uRect: { value: new THREE.Vector4(...rect) } } });
  const twins = new Map(), brightOf = m => { if (!twins.has(m)) { const t = mat(null, dimNone, undefined, 1, m.uniforms.uGain); t.uniforms.map = m.uniforms.map; t.uniforms.uOn = m.uniforms.uOn; twins.set(m, t); } return twins.get(m); };
  function plainEnv() {
    const w = 64, h = 32, d = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = 95 + 130 * ss(.35, .95, y / h); d.set([k, k * .95, k * .87, 255], (y * w + x) * 4); }
    const t = new THREE.DataTexture(d, w, h); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t;
  }

  // ---------- one record for every copy
  const fresh = o => ({ z: BOOK_Z - .006 * hash(o.id), pos: new THREE.Vector3(0, -50, 0), at: 1, hov: 0, rot: 0, lt: 0, lean: 0, lie: 0, lieT: 0, gone: true, free: null, anim: null, mesh: null, q: null, home: null, ...o });
  let books = [];
  const byG = new Map(), widths = new Map(), awake = new Set(), wake = b => { awake.add(b); };
  const index = g => { widths.set(g, byG.get(g).reduce((s, b) => s + b.w / CM, 0)); };

  // ---------- shapes
  const geo = (P, N, U, T, K, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('tint', new THREE.BufferAttribute(T, 4, true)); g.setAttribute('baked', new THREE.BufferAttribute(K, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; };
  const glows = new Map(); let glow = .86; // light on the modelled spines, by row: drawn books take the same
  function drawn(b) { // a book nobody modelled: softly rounded spine, boards, page block, light that falls off into the shelf
    const P = [], N = [], U = [], T = [], K = [], I = [], c = new THREE.Color(b.c).getRGB({}, THREE.SRGBColorSpace), pg = { r: .9, g: .86, b: .77 }, w = b.w / 2 - .0002, h = b.h, r = Math.min(.004, b.w * .17), t = Math.min(.0018, b.w * .14), back = -D + .004, lit = b.glow ?? glow, [, u0, v0, u1, v1] = b.uv ?? [0, 0, 0, 1, 1];
    const add = (x, y, z, n, k, l, tex, u = 0, v = 0) => { P.push(x, y, z); N.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); T.push(k.r * 255, k.g * 255, k.b * 255, tex ? 255 : 0); l *= lit / .86 * 127; K.push(clamp(l, 0, 255), clamp(l * .965, 0, 255), clamp(l * .91, 0, 255), 255); U.push(lerp(u0, u1, u), lerp(v0, v1, v)); return P.length / 3 - 1; };
    const quad = (a, b, c, d) => I.push(a, b, c, a, c, d), S = small ? 6 : 8, zAt = x => -r * (1 - Math.sqrt(Math.max(0, 1 - (x / w) ** 2 * .96))) / .8;
    let last = null; for (let i = 0; i <= S; i++) { // the spine
      const a = i / S * 2 - 1, x = w * Math.sin(a * Math.PI / 2 * .92) / Math.sin(Math.PI / 2 * .92), z = zAt(x), f = Math.abs(a), n = [a * .62, 0, Math.sqrt(1 - (a * .62) ** 2)], e = 1 - .3 * f ** 5;
      const col = [0, .06, .55, 1].map(y => add(x, y * h, z, n, c, lerp(.98, .74, y) * e * (y ? 1 : .8), 1, (x / w + 1) / 2, 1 - y)); if (last) for (let k = 0; k < 3; k++) quad(last[k], col[k], col[k + 1], last[k + 1]); last = col;
    }
    const ze = zAt(w); for (const s of [-1, 1]) { // the two boards, darker further in, and their thin upper edge
      const a = add(s * w, 0, ze, [s, 0, 0], c, .34, 0), b_ = add(s * w, h, ze, [s, 0, 0], c, .34, 0), c_ = add(s * w, h, back, [s, 0, 0], c, .1, 0), d = add(s * w, 0, back, [s, 0, 0], c, .1, 0); s > 0 ? quad(a, d, c_, b_) : quad(a, b_, c_, d);
      const e = [[s * w, ze, .46], [s * w, back, .14], [s * (w - t), back, .14], [s * (w - t), ze, .46]].map(([x, z, l]) => add(x, h, z, [0, 1, 0], c, l, 0)); s > 0 ? quad(e[0], e[1], e[2], e[3]) : quad(e[3], e[2], e[1], e[0]);
    }
    const lip = [-1, -.5, 0, .5, 1].map(x => [add(x * w, h, zAt(x * w), [0, 1, 0], c, .5, 0), add(x * (w - t), h, ze - t - .001, [0, 1, 0], c, .42, 0)]); for (let i = 0; i < 4; i++) quad(lip[i][0], lip[i + 1][0], lip[i + 1][1], lip[i][1]);
    const top = h - Math.min(.003, h * .02), pq = (y, l0, l1, up) => { const e = [[-(w - t), ze - t], [w - t, ze - t], [w - t, back + .003], [-(w - t), back + .003]].map(([x, z], i) => add(x, y, z, [0, up, 0], pg, i < 2 ? l0 : l1, 0)); up > 0 ? quad(...e) : quad(e[3], e[2], e[1], e[0]); }; pq(top, .4, .12, 1); pq(.003, .2, .1, -1);
    const f = [[-w + t, 0], [w - t, 0], [w - t, top], [-w + t, top]].map(([x, y]) => add(x, y, back + .003, [0, 0, -1], pg, .3, 0)); quad(f[1], f[0], f[3], f[2]);
    return geo(new Float32Array(P), new Int8Array(N), new Float32Array(U), new Uint8Array(T), new Uint8Array(K), new Uint16Array(I));
  }
  const geoOf = b => b.geo ??= drawn(b);

  // ---------- drawn together: one call for each picture sheet
  const sheets = new Map(), batches = new Map(); // material -> BatchedMesh
  const solo = b => { if (!b.mesh) { b.mesh = new THREE.Mesh(geoOf(b), b.base); b.mesh.matrixAutoUpdate = false; b.mesh.frustumCulled = false; b.mesh.visible = false; group.add(b.mesh); b.placed = null; wake(b); } return b.mesh; };
  function batch(m, list) {
    const old = batches.get(m); if (old) { old.removeFromParent(); old.dispose(); batches.delete(m); } if (!list.length) return;
    let nv = 0, ni = 0; for (const b of list) { const g = geoOf(b); nv += g.attributes.position.count; ni += g.index.count; }
    const o = new THREE.BatchedMesh(list.length, nv, ni, m); o.sortObjects = false; o.frustumCulled = false; batches.set(m, o); group.add(o);
    for (const b of list) { b.batch = o; b.bi = o.addInstance(o.addGeometry(geoOf(b))); b.base = m; b.placed = null; if (!b.mesh) b.geo = null; dress(b); wake(b); }
  }
  function drop(b) { b.mesh?.removeFromParent(); b.sharp?.t.dispose(); awake.delete(b); b.sharp = null; b.dead = true; }

  // ---------- books added on the page: their spines share one sheet for each bookcase, painted when the bookcase is first seen
  const CELL = 320, WIDE = 2048;
  function setState(state) {
    S.state = state; const home = new Map(); for (const b in state.current) for (const r in state.current[b]) for (const g of state.current[b][r]) home.set(g, +b);
    const want = new Map(), dirty = new Set(), alive = new Set(); for (const g of state.groups) if (g.added) {
      alive.add(g.gid); const at = home.get(g.gid), look = g.look?.length ? g.look : [{ w: g.width_cm / Math.max(1, g.n) || 1.9 }], old = byG.get(g.gid) ?? [], sig = JSON.stringify([look, g.n, g.t, g.a]); const c = at ?? old[0]?.sheet ?? g.b;
      if (old.sig !== sig || (old[0] && old[0].sheet !== c)) {
        const a = old.sig === sig ? old : Array.from({ length: Math.max(g.n, 1) }, (_, k) => { const l = look[k % look.length], id = `n${g.gid}-${k + 1}`, was = old[k]; const n = fresh({ id, g: g.gid, i: k + 1, added: true, w: l.w * CM, h: (l.h ?? 19.5 + 4 * hash(g.t)) * CM, c: l.c ?? CLOTH[Math.floor(hash(g.t + g.a) * CLOTH.length)], img: l.img, t: g.status === 'unclear' ? '' : g.t, a: g.a }); if (was) Object.assign(n, { pos: was.pos, at: was.at, gone: was.gone }); return n; });
        if (a !== old) { old.forEach(drop); a.sig = sig; byG.set(g.gid, a); index(g.gid); if (g.n < 1) widths.set(g.gid, 0); } else dirty.add(old[0].sheet); for (const b of a) b.sheet = c; dirty.add(c);
      }
    }
    for (const [g, a] of byG) if (a[0]?.added && !alive.has(g)) { a.forEach(drop); dirty.add(a[0].sheet); byG.delete(g); widths.delete(g); }
    if (!dirty.size) return; books = books.filter(b => !b.added).concat([...byG.values()].flat().filter(b => b.added));
    for (const c of dirty) sheet(c);
  }
  function sheet(c) { // lay the spines of one bookcase out, books of one height, in lines
    const list = books.filter(b => b.added && b.sheet === c), s = sheets.get(c) ?? sheets.set(c, { m: mat(white, dim, undefined, 0), of: new Set([c]), level: 0 }).get(c); let x = 0, y = 0;
    for (const b of list) { b.cw = clamp(Math.round(b.w / b.h * CELL), 8, 300); if (x + b.cw + 4 > WIDE) { x = 0; y += CELL + 4; } b.cx = x + 2; b.cy = y + 2; x += b.cw + 4; }
    s.h = y + CELL + 4; s.list = list; s.tex?.dispose(); s.tex = null; s.level = 0; s.m.uniforms.uOn.value = 0; s.job = (s.job ?? 0) + 1; s.was = null;
    for (const b of list) { b.uv = ['s', b.cx / WIDE, b.cy / s.h, (b.cx + b.cw) / WIDE, (b.cy + CELL) / s.h]; b.glow = glows.get(b.sheet + '-' + whereRow(b)) ?? glow; b.mesh?.removeFromParent(); b.mesh = null; b.geo = null; if (b.sharp) { b.sharp.t.dispose(); b.sharp = null; } }
    batch(s.m, list);
  }
  const whereRow = b => { for (const r in S.state.current[b.sheet] ?? {}) if (S.state.current[b.sheet][r].includes(b.g)) return r; };
  const pics = new Map(), picture = u => { if (!pics.has(u)) { pics.set(u, address(u).then(a => { if (!a) return null; const i = new Image(); i.src = a; return i.decode().then(() => i); }).catch(() => null)); if (pics.size > 400) pics.delete(pics.keys().next().value); } return pics.get(u); };
  function typeset(x, b, X, Y, w, h) { // a spine nobody photographed: its title in type on its own colour
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = b.c; x.fillRect(X, Y, w, h); const c = new THREE.Color(b.c), dark = .3 * c.r + .59 * c.g + .11 * c.b < .22, ink = dark ? '#f1e8d6' : '#2a211b'; x.fillStyle = ink; x.globalAlpha = .5; for (const f of [.045, .06, .94, .955]) x.fillRect(X, Y + h * f, w, Math.max(1, h * .003)); x.globalAlpha = 1;
    x.translate(X + w / 2, Y + h / 2); x.rotate(-Math.PI / 2); x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle'; const write = (t, at, room, big, bold) => { if (!t) return; let s = big; const f = () => { x.font = `${bold} ${s}px "D Head","Noto Kufi Arabic","Noto Sans Arabic",sans-serif`; }; f(); s = Math.max(4, Math.min(s, s * room / x.measureText(t).width)); f(); x.fillText(t, at, 0, room); };
    write(b.t.split(':')[0], b.a ? h * .1 : 0, h * (b.a ? .56 : .8), Math.min(w * .52, h * .075), 700); write(b.a, -h * .32, h * .22, Math.min(w * .34, h * .042), 700); x.restore();
  }
  async function paint(s, level) { // level .4 from far away, 1 from near by
    s.level = level; const job = ++s.job, h = Math.ceil(s.h * level), k = Math.min(level, 4096 / s.h), cv = document.createElement('canvas'); cv.width = WIDE * k; cv.height = Math.min(h, 4096); const x = cv.getContext('2d'); x.scale(k, k);
    for (const b of s.list) { x.fillStyle = b.c; x.fillRect(b.cx - 2, b.cy - 2, b.cw + 4, CELL + 4); typeset(x, b, b.cx - 1, b.cy - 1, b.cw + 2, CELL + 2); }
    const t = tune(new THREE.CanvasTexture(cv)), old = s.tex, ready = () => { s.tex = t; s.m.uniforms.map.value = t; s.m.uniforms.uOn.value = 1; old?.dispose(); onChange(); };
    const todo = s.list.filter(b => b.img && (level === 1 || pics.has(b.img))); /* from far away the painted spine does; a picture is fetched when its bookcase is looked at */ if (!old) ready(); let n = 0;
    await Promise.all(Array.from({ length: 6 }, async () => { while (n < todo.length) { const b = todo[n++], i = await picture(b.img); if (s.job !== job) return; if (i) x.drawImage(i, b.cx - 1, b.cy - 1, b.cw + 2, CELL + 2); } }));
    if (s.job !== job) return t === s.tex || t.dispose(); t.needsUpdate = true; ready();
  }

  // ---------- where every copy rests
  function layout(rows) {
    const out = new Map(); for (const c in rows) { const b = +c, p = places[b]; if (!p) continue; for (const r in rows[c]) {
      const list = rows[c][r].flatMap(g => byG.get(g) ?? []); if (!list.length) continue;
      if (p.loose) { let i = 0; for (const [sx, y, z, n] of p.spots) { const part = list.slice(i, i += n), w = part.reduce((s, q) => s + q.w, 0); let x = p.mid + sx + w / 2, up = y; for (const q of part) if (p.lie) { out.set(q, { x: p.mid + sx + q.h / 2 + .012 * (hash(q.id) - .5), y: up + q.w / 2, z: z - .012 * hash(q.id), r: +r, b, lie: 1 }); up += q.w; } else { out.set(q, { x: x - q.w / 2, y, z, r: +r, b }); x -= q.w; } } continue; }
      if (+r === STORE) continue; // behind the cupboard doors
      const ss_ = segs(b, r), sum = list.reduce((s, k) => s + k.w, 0), room = cap(b, r) / 100, y = rowY(b, r);
      const k = Math.min(1, room / sum); let j = 0, x = ss_[0][1] - .002; for (const q of list) { const w = q.w * k; if (j < ss_.length - 1 && x - w < ss_[j][0]) { j++; x = ss_[j][1] - .002; } out.set(q, { x: x - w / 2, y, z: p.rows[r] === undefined ? .2 : q.z + (p.dz?.[r] ?? 0), r: +r, b }); x -= w; }
    } } return out;
  }
  const S = { state: null, rows: null, target: new Map(), focus: new Set(), dimTo: 1, sel: null };
  const extent = (gid, t = S.target) => { let e = null; for (const q of byG.get(gid) ?? []) { const p = t.get(q); if (!p) continue; const a = p.lie ? p.x - q.h : p.x - q.w / 2, b = p.lie ? p.x : p.x + q.w / 2, h = p.lie ? q.w / 2 : q.h; e = e ? { ...e, x0: Math.min(e.x0, a), x1: Math.max(e.x1, b), h: Math.max(e.h, p.y + h - e.y) } : { b: p.b, r: p.r, x0: a, x1: b, y: p.y, h, z: p.z }; } if (e) e.x = (e.x0 + e.x1) / 2; return e; };
  const nowRows = () => structuredClone(S.state.current);

  // ---------- movement: only books that are awake cost anything in a frame
  function put(b, p) { b.anim = null; b.free = null; b.rot = 0; b.gone = !p; wake(b); if (!p) { b.lt = b.lean = 0; b.pos.set(0, -50, 0); return; } b.at = p.b; b.lt = b.lean = p.lean ?? 0; b.lieT = b.lie = p.lie ?? 0; b.pos.set(p.x, p.y, p.z); }
  const front = (b, c) => b === c || (!places[b].bend && !places[c].bend && places[b].yaw === places[c].yaw && places[b].off === places[c].off);
  function send(b, p, { delay = 0, ms = 1100, fly = false, swell = .05 } = {}) {
    if (!p) return put(b); if (b.gone) { put(b, { ...p, z: p.z + .22 }); fly = false; } P3.set(p.x, p.y, p.z); // a new one slides in from the front
    b.lt = p.lean ?? 0; b.lieT = p.lie ?? 0; const near = !b.free && front(b.at, p.b); if (b.anim && b.anim.b === p.b && b.anim.to.distanceToSquared(P3) < 1e-9) return;
    if (near) b.at = p.b; if (near && !b.anim && b.pos.distanceToSquared(P3) < 1e-9) return; if (calm.matches) return put(b, p);
    b.anim = { t0: performance.now() + delay, ms, from: null, b: p.b, to: P3.clone(), fly, swell }; if (!near) { const o = pose(b), M = matAt(p.b, p.x); Object.assign(b.anim, { p0: o.p, q0: o.q, p1: P3.clone().applyMatrix4(M), q1: new THREE.Quaternion().setFromRotationMatrix(M), n0: b.free ? 0 : D + .05, ms: ms * 1.25 }); } wake(b);
  }
  const pose = b => { if (b.free) return { p: b.free.p.clone(), q: b.free.q.clone() }; const M = matAt(b.at, b.pos.x); return { p: b.pos.clone().applyMatrix4(M), q: new THREE.Quaternion().setFromRotationMatrix(M) }; }, FW = new THREE.Vector3();
  function stepBook(b, now) {
    const a = b.anim; if (!a || now < a.t0) return; const t = clamp((now - a.t0) / a.ms, 0, 1), g = a.to;
    if (a.p0) { // from one wall to another: out, across the shop, in
      const f = b.free ??= { p: new THREE.Vector3(), q: new THREE.Quaternion() }, k = ease(clamp((t - .12) / .7, 0, 1)); f.q.copy(a.q0).slerp(a.q1, k); f.p.copy(a.p0).addScaledVector(FW.set(0, 0, 1).applyQuaternion(a.q0), a.n0 * ss(0, .14, t)); P3.copy(a.p1).addScaledVector(FW.set(0, 0, 1).applyQuaternion(a.q1), D + .05); f.p.lerp(P3, k); if (t > .82) f.p.lerpVectors(P3, a.p1, ss(.82, 1, t)); f.open = t < .82 ? Math.min(1, t * 6) : 1 - ss(.82, 1, t);
      if (t >= 1) { b.free = null; b.at = a.b; b.pos.copy(g); b.anim = null; } return;
    }
    a.from ??= b.pos.clone(); const f = a.from;
    if (a.fly) {
      const k = ease(ss(.14, .84, t) * .5 + clamp((t - .14) / .7, 0, 1) * .5), out = BOOK_Z + D + .045; b.pos.x = lerp(f.x, g.x, k); b.pos.y = lerp(f.y, g.y, k) + Math.sin(Math.PI * k) * .035;
      b.pos.z = (t < .5 ? lerp(f.z, out, ss(0, .24, t)) : lerp(out, g.z, ss(.78, 1, t))) + Math.sin(Math.PI * clamp((t - .1) / .75, 0, 1)) * a.swell; b.rot = Math.sin(Math.PI * clamp((t - .12) / .7, 0, 1)) * clamp((g.x - f.x) * .5, -.3, .3);
    } else { b.pos.lerpVectors(f, g, ease(t)); b.rot = 0; }
    if (t >= 1) { b.pos.copy(g); b.rot = 0; b.anim = null; }
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), I4 = new THREE.Quaternion(), LIE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), near0 = (b, k, to, q) => { const d = to - b[k]; if (!d) return false; b[k] = Math.abs(d) < .01 ? to : b[k] + d * q; return true; };
  function step(now, dt) { // -> true while something still moves
    const q = calm.matches ? 1 : 1 - Math.exp(-dt * 11); let live = false;
    for (const b of awake) {
      let more = false; if (b.anim) { stepBook(b, now); more = !!b.anim; } more = near0(b, 'hov', b === hover && !b.anim ? 1 : 0, q) || more; if (b.q) more = near0(b, 'lean', b.lt, q * .6) || more; more = near0(b, 'lie', b.lieT, q * .6) || more;
      let open; if (b.free) { m4.compose(b.free.p, b.free.q, ONE); open = b.free.open ?? 1; more = more || !!b.anim; } else {
        q4.identity(); if (b.q && b.lean) q4.slerp(b.q, b.lean); if (b.rot) q4.multiply(q5.setFromAxisAngle(UP, b.rot)); if (b.lie) q4.multiply(q5.copy(I4).slerp(LIE, b.lie));
        P3.set(b.pos.x, b.pos.y + .006 * b.hov, b.pos.z + .022 * b.hov); m4.compose(P3, q4, ONE).premultiply(matAt(b.at, b.pos.x, mA)); open = Math.max(0, P3.z - (places[b.at]?.loose ? -.17 : BOOK_Z)); }
      m4.elements[3] = open; if (b.batch) b.batch.setMatrixAt(b.bi, m4); if (b.mesh) { b.mesh.matrix.copy(m4); b.mesh.matrixWorldNeedsUpdate = true; } if (more) live = true; else awake.delete(b);
    }
    return near0(dim, 'value', S.dimTo, q * .7) || live;
  }
  const busy = () => { for (const b of awake) if (b.anim) return true; return false; };
  function show(plan, { spread = 0, move = null, still = false } = {}) { // send every book to its place in plan
    const t = layout(plan); let i = 0; for (const b of books) { const p = t.get(b), o = S.target.get(b); if (still) { put(b, p); continue; } if (!p) { if (!b.gone) put(b); continue; } const jump = !!o && (o.r !== p.r || o.b !== p.b) || !!move?.has(b.g) && !!o && Math.hypot(o.x - p.x, o.y - p.y) > .05; send(b, p, jump ? { fly: true, ms: spread ? 1250 : 1900, delay: spread ? (i++ % 24) * spread : 0, swell: .02 + .1 * hash(b.id) } : { ms: b.gone ? 1200 : 900, delay: b.gone ? Math.min(900, (b.i - 1) * 60) : spread ? 250 : 0 }); }
    S.target = t; S.rows = plan; if (S.only) books.forEach(dress); onChange();
  }

  // ---------- standing out: chosen books keep their light, the rest dims
  let hover = null; const setHover = b => { if (b === hover) return; if (hover) wake(hover); hover = b; if (b) wake(b); onChange(); };
  function dress(b) { const here = !S.only || places[S.target.get(b)?.b ?? b.at]?.display === S.only; const f = S.focus.has(b.g), alone = !!b.sharp || f; if (alone) solo(b).material = b.sharp ? (f ? b.sharp.hi : b.sharp.lo) : brightOf(b.base); if (b.mesh) b.mesh.visible = alone && here; b.batch?.setVisibleAt(b.bi, !alone && here); }
  function setOnly(k) { if ((S.only ?? 0) === k) return; S.only = k; books.forEach(dress); onChange(); } // before a table only what stands on that table
  function setFocus(gids, d = .5) { const old = S.focus; S.focus = new Set(gids); for (const g of new Set([...old, ...S.focus])) byG.get(g)?.forEach(dress); S.dimTo = gids.length ? d : 1; onChange(); }

  // ---------- rays
  const local = new Map(), box = new THREE.Box3(), hit = new THREE.Vector3(), r2 = new THREE.Ray();
  const rayOf = (ray, p) => r2.copy(ray).applyMatrix4(p.I);
  function pick(ray) { // the book under a ray
    let best = null, bd = 1e9; local.clear(); for (const p of cases) { const r = rayOf(ray, p); box.min.set(p.x0 - .1, 0, -.4); box.max.set(p.x1 + .1, 2.95, .75); if (r.intersectBox(box, hit) || box.containsPoint(r.origin)) local.set(p.id, r.clone()); }
    for (const b of books) { let r = local.get(b.at); if (!r || b.gone || b.free) continue; if (places[b.at].bend) r = r2.copy(ray).applyMatrix4(inv.copy(matAt(b.at, b.pos.x, mA)).invert()); const p = b.pos; if (b.lieT) { box.min.set(p.x - b.h, p.y - b.w / 2, p.z - D); box.max.set(p.x, p.y + b.w / 2, p.z); } else { box.min.set(p.x - b.w / 2, p.y, p.z - D); box.max.set(p.x + b.w / 2, p.y + b.h, p.z); } if (r.intersectBox(box, hit)) { const d = hit.distanceToSquared(r.origin); if (d < bd) { bd = d; best = b; } } }
    return best;
  }
  function onFront(ray, p, z = BOOK_Z) { // the point of one bookcase's front under a ray, in its own measure
    const go = r => { const t = (z - r.origin.z) / r.direction.z; return t > .05 && r.direction.z < 0 ? { t, x: r.origin.x + r.direction.x * t, y: r.origin.y + r.direction.y * t } : null; };
    if (!p.bend) return go(rayOf(ray, p)); let best = null; const n = 24, d = (p.x1 - p.x0) / n; for (let i = 0; i < n; i++) { const x = p.x0 + (i + .5) * d, h = go(r2.copy(ray).applyMatrix4(inv.copy(matAt(p.id, x, mA)).invert())); if (h && Math.abs(h.x - x) <= d * .6 && (!best || h.t < best.t)) best = h; } return best;
  }
  function caseAt(ray, z) { let best = null; for (const p of cases) { const h = onFront(ray, p, z), [y0, y1] = p.y ?? [.08, 2.75]; if (h && !(p.display && S.here && p.id !== S.here) && h.x > p.x0 - .0225 && h.x < p.x1 + .0225 && h.y > y0 && h.y < y1 && (!best || h.t < best.t)) best = { ...h, id: p.id }; } return best; }
  function spot(b, r, after, t = S.target) { const p = places[b], e = after === null ? null : extent(after, t); if (isStore(b, r)) return { b, r, after, store: true, x: p.mid + .02, y: p.loose ? p.tag : .2 }; const s = segs(b, r); let x = e ? e.x0 : s[0][1] - .002; if (e && s.length > 1 && x < s[0][0] + .02 && x > s[1][1]) x = s[1][1] - .002; return { b, r, after, x, y: rowY(b, r), z: p.dz?.[r] ?? 0 }; }
  // where something can be added in one bookcase: one plus for each shelf, on the upright at its left end, and one for the cupboard
  function spots(b) {
    const p = places[b], cur = S.rows?.[b] ?? {}, n = r => (cur[r] ?? []).reduce((k, g) => k + (S.state.groups.find(x => x.gid === g)?.n ?? 0), 0), x = p.x0 - .035;
    if (p.display) return Object.keys(p.rows).map(r => ({ kind: 'row', b, r: +r, n: n(r), x: p.seg[r].at(-1)[0] + .07, y: p.rows[r] + .06, z: p.dz[r] }));
    return [...Object.keys(p.rows).map(r => ({ kind: 'row', b, r: +r, n: n(r), x, y: p.rows[r] + .125, z: .01 })), { kind: 'store', b, r: STORE, n: n(STORE), x, y: .3, z: .02, tx: p.mid }];
  }
  // ---------- pictures come when their bookcase is first seen, sharp ones when the reader is close
  const sharpOn = new Set(); let loading = 0;
  function look(cam, W, H, moving) {
    const px = H / (2 * Math.tan(cam.fov * Math.PI / 360)), seen = new Map(); for (const p of cases) { P3.set(p.mid, 1.3, 0).applyMatrix4(p.M); const dx = cam.position.x - P3.x, dz = cam.position.z - P3.z, out = dx * p.faces[0] + dz * p.faces[1]; if (out < .1) continue; let on = false; for (const x of [p.x0, p.mid, p.x1]) for (const y of [.4, 1.3, 2.2]) { P3.set(x, y, 0).applyMatrix4(p.M).project(cam); if (P3.z < 1 && Math.abs(P3.x) < 1.05 && Math.abs(P3.y) < 1.05) on = true; } if (on) seen.set(p.id, px / Math.hypot(dx, dz)); }
    for (const [c, s] of sheets) { if (!seen.has(c) || !s.list.length) continue; const want = seen.get(c) * .21 * renderer.getPixelRatio() > 130 ? 1 : .4; s.used = performance.now(); if (want > s.level && !(moving && s.level)) { paint(s, want); if (want === 1) [...sheets.values()].filter(o => o.level === 1 && o !== s).sort((a, b) => b.used - a.used).slice(2).forEach(o => paint(o, .4)); } }
    if (moving) return; const near = []; for (const b of books) { const f = S.sel === b.g, d = seen.get(b.at); if (!d || b.gone || b.free || (!f && d * renderer.getPixelRatio() < 2000) || !b.img || b.noSharp) continue; P3.set(b.pos.x, b.pos.y + b.h / 2, b.pos.z).applyMatrix4(matAt(b.at, b.pos.x, mA)).project(cam); const r = Math.hypot(P3.x, P3.y); if (f || r < 1.1) near.push([f ? -1 : r, b]); }
    near.sort((a, b) => a[0] - b[0]); const now = performance.now(); for (const [, b] of near.slice(0, 30)) { b.seen = now; if (b.sharp || b.asked || loading > 5) continue; b.asked = true; loading++; address(b.img).then(u => u ? loadTex(u) : Promise.reject()).then(t => { if (b.dead) return t.dispose(); const r = b.uv.slice(1); b.sharp = { t, hi: mat(t, dimNone, r), lo: mat(t, dim, r) }; sharpOn.add(b); dress(b); }).catch(() => { b.noSharp = true; }).finally(() => { loading--; b.asked = false; onChange(); }); }
    const have = [...sharpOn].filter(b => b.sharp || (sharpOn.delete(b), false)); if (have.length > 48) have.sort((a, b) => a.seen - b.seen).slice(0, have.length - 40).forEach(b => { b.sharp.t.dispose(); b.sharp.hi.dispose(); b.sharp.lo.dispose(); b.sharp = null; sharpOn.delete(b); dress(b); });
  }

  return { group, S, dim, places, cases, widths, setState, layout, show, put, send, step, busy, nowRows, extent, setHover, setFocus, setOnly, dress, get hover() { return hover; }, pick, onFront, caseAt, spot, spots, look, matAt, toWorld, isStore, rowY, cap, wake, bookOf: g => byG.get(g) ?? [], has: g => byG.has(g), get all() { return books; }, D, BOOK_Z,
    info: () => ({ books: books.length, batches: batches.size, awake: awake.size, sheets: [...sheets].map(([c, s]) => [c, s.level, s.list.length]) }) };
}
