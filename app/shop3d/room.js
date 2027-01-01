// The room itself is a set of finished pictures with depth, made once in Blender. Any device only shows them; the books are drawn on top.
import * as THREE from './three.js';
import { POINTS } from './data.js';
export const TABLES = [21, 22, 23, 24, 31, 32, 33, 34, 41, 42];
export const RING = [1, 2, 3, 4, 5, 6, 12, 11, 10, 9, 8, 7]; // going left all the way round the shop
export function createRoom({ renderer, scene, cam, onLoad, onMiss = () => {} }) {
  const max = renderer.capabilities.maxTextureSize, have = new Map(); let pts = null, name = null, hold = null;
  const u = { col: { value: null }, dep: { value: null }, inv: { value: new THREE.Matrix4() }, vp: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, P: { value: new THREE.Matrix4() }, flat_: { value: 0 }, dim: { value: 1 } };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, toneMapped: false, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 p; uniform sampler2D col, dep; uniform mat4 inv, vp, P; uniform vec3 eye; uniform float flat_, dim;
    void main(){ vec4 w = inv * vec4(p, 1., 1.); vec3 d = normalize(w.xyz / w.w - eye); vec2 q; float out_ = 0.;
      if (flat_ > .5) { vec4 c = P * vec4(eye + d, 1.); q = c.xy / c.w * .5 + .5; vec2 o = max(-q, q - 1.); out_ = clamp(max(o.x, o.y) * 9., 0., 1.); q = 1. - abs(1. - abs(q)); if (c.w < 0.) out_ = 1.; }
      else q = vec2(atan(d.x, -d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5);
      vec3 k = texture2D(dep, q).rgb; float m = (k.r * 65280. + k.g * 255.) / 2048.; vec4 s = vp * vec4(eye + d * (m + .014), 1.); gl_FragDepth = clamp(s.z / s.w * .5 + .5, 0., 1.);
      vec3 a = textureLod(col, q, 0.).rgb; gl_FragColor = vec4(mix(a, vec3(.12, .1, .09), out_ * .94) * dim, 1.); }` }));
  bg.frustumCulled = false; bg.renderOrder = -10; bg.visible = false; scene.add(bg);
  const raw = new Map(), bytes = u => { if (!raw.has(u)) raw.set(u, fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.blob(); }).catch(e => { raw.delete(u); throw e; })); return raw.get(u); }; // kept small, as they came
  const tex = async (url, near) => { const b = await bytes(String(url)), i = await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), k = Math.min(1, max / Math.max(i.width, i.height));
    const t = new THREE.Texture(k < 1 ? await createImageBitmap(i, { resizeWidth: i.width * k | 0, resizeHeight: i.height * k | 0, resizeQuality: near ? 'pixelated' : 'high' }) : i); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = near ? THREE.NearestFilter : THREE.LinearFilter; t.needsUpdate = true; return t; };
  const load = n => { if (!have.has(n)) have.set(n, Promise.all([tex(new URL(`room/${n}.jpg`, import.meta.url)), tex(new URL(`room/${n}_d.webp`, import.meta.url), true)]).then(([col, dep]) => ({ n, col, dep, used: 0 }), () => { have.delete(n); return null; })); return have.get(n); };
  // the last picture stays on screen until the next one is ready, then melts away
  function keep() { if (!name || renderer.domElement.width < 9 || hold) return; const c = renderer.domElement, g = document.createElement('canvas'); g.width = c.width; g.height = c.height; renderer.render(scene, cam); g.getContext('2d').drawImage(c, 0, 0); g.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .4s'; hold = g; c.after(g); }
  function melt() { const g = hold; hold = null; if (g) requestAnimationFrame(() => requestAnimationFrame(() => { g.style.opacity = 0; setTimeout(() => g.remove(), 450); })); }
  function show(o) {
    name = o.n; o.used = performance.now(); const p = pts[name]; u.col.value = o.col; u.dep.value = o.dep; u.flat_.value = p.pano ? 0 : 1; bg.visible = true;
    if (!p.pano) { const c = new THREE.PerspectiveCamera(p.fov, p.w / p.h, .05, 40); c.position.set(...p.pos); c.lookAt(...p.target); c.updateMatrixWorld(); u.P.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
    const max_ = phone ? 5 : 12; if (have.size > max_) (async () => { const all = (await Promise.all(have.values())).filter(x => x && x.n !== name && x.n !== 'middle').sort((a, b) => a.used - b.used); for (const x of all.slice(0, have.size - max_)) { x.col.dispose(); x.dep.dispose(); have.delete(x.n); } })();
  }
  const phone = matchMedia('(pointer:coarse), (max-width:760px)').matches, onTable = n => n === 42 ? 'ctr' : n === 41 ? 'st' : n > 30 ? 'tB' + (n - 31) : n > 20 ? 'tA' + (n - 21) : 's' + n, picOf = v => v === 'shop' ? 'middle' : onTable(+v.slice(5)); let asked = null;
  /** The other bookcases, two at a time, while nobody waits for them. */
  async function warm() { const l = [10, 12, 1, 2, 3, ...RING, ...TABLES].map(k => picOf('shelf' + k)).filter((n, i, a) => pts?.[n] && a.indexOf(n) === i); await Promise.all([0, 1].map(async () => { while (l.length) { const n = l.shift(); await Promise.all([bytes(new URL(`room/${n}.jpg`, import.meta.url).href), bytes(new URL(`room/${n}_d.webp`, import.meta.url).href)]).catch(() => {}); } })); }
  return { object: bg, ring: RING, warm, preload: v => { const n = picOf(v); return pts?.[n] && load(n); },
    start() { pts = POINTS; const s = {}; for (const v of ['shop', ...[...RING, ...TABLES].map(k => 'shelf' + k)]) { const p = pts[picOf(v)]; if (p) s[v] = { p: p.pos }; } return s; },
    onStand(v) { const n = picOf(v); if (!pts?.[n]) return; asked = n; if (n === name) { hold && melt(); return; } keep(); load(n).then(o => { if (asked !== n) return; if (o) show(o); else { name = null; bg.visible = false; } melt(); o ? onLoad() : onMiss(); const k = RING.indexOf(+n.slice(1)); if (n[0] === 's' && k >= 0) setTimeout(() => { if (asked === n) for (const d of [1, -1]) { const m = 's' + RING[(k + d + RING.length) % RING.length]; if (pts[m]) load(m); } }, 500); }); },
    onCamera(c) { u.eye.value.copy(c.position); u.vp.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); u.inv.value.copy(u.vp.value).invert(); }, onDim(k) { u.dim.value = k; } };
}
