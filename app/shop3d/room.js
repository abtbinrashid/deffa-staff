// The room itself is a set of finished pictures with depth, made once in Blender. Any device only shows them; the books are drawn on top.
import * as THREE from './three.js';
import { POINTS } from './data.js';
import { day, DAY, UV } from './day.js';
export const TABLES = [21, 22, 23, 24, 31, 32, 33, 34, 41, 42];
export const RING = [1, 2, 3, 4, 5, 6, 12, 11, 10, 9, 8, 7]; // going left all the way round the shop
export function createRoom({ renderer, scene, cam, onLoad, onMiss = () => {} }) {
  const max = renderer.capabilities.maxTextureSize, have = new Map(); let pts = null, name = null, hold = null;
  const u = { col: { value: null }, dep: { value: null }, inv: { value: new THREE.Matrix4() }, vp: { value: new THREE.Matrix4() }, eye: day.eye, P: day.P, flat_: day.flat_, dim: { value: 1 }, px: { value: new THREE.Vector2(.002, .002) }, high: day.high, map_: day.map, mapK: day.mapK, lampK: day.lampK, skyC: day.skyC, seenC: day.seenC, sunC: day.sunC, sunD: day.sunD };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, toneMapped: false, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 p; uniform sampler2D col, dep; uniform mat4 inv, vp, P; uniform vec3 eye; uniform vec2 px; uniform float flat_, dim; ${UV} ${DAY}
    vec3 ray(vec2 c){ vec4 w = inv * vec4(c, 1., 1.); return normalize(w.xyz / w.w - eye); }
    float deep(vec2 q){ vec3 k = texture2D(dep, q).rgb; return (k.r * 65280. + k.g * 255.) / 2048.; }
    vec3 at(vec2 c){ vec3 d = ray(c); return eye + d * deep(uvOf(d)); }
    vec3 side(vec3 o, vec2 e){ vec3 a = at(p + e) - o, b = o - at(p - e); return dot(a, a) < dot(b, b) ? a : b; }
    void main(){ vec3 d = ray(p); vec2 q = uvOf(d); float out_ = 0.;
      if (flat_ > .5) { vec2 o = max(-q, q - 1.); out_ = clamp(max(o.x, o.y) * 9., 0., 1.); q = 1. - abs(1. - abs(q)); if ((P * vec4(eye + d, 1.)).w < 0.) out_ = 1.; }
      float m = deep(q); vec4 s = vp * vec4(eye + d * (m + .014), 1.); gl_FragDepth = clamp(s.z / s.w * .5 + .5, 0., 1.);
      vec3 a = textureLod(col, q, 0.).rgb;
      if (mapK > .001) { vec3 o = eye + d * m; vec2 g = dayAt(q); vec3 l = min(pow(a, vec3(2.2)), .995), k = vec3(mix(1., lampK, mapK)) + g.x * skyC;
        if (g.y > 0. && sunC.r > .01) { vec3 n = normalize(cross(side(o, vec2(px.x, 0.)), side(o, vec2(0., px.y)))); vec3 v = abs(n), w = step(.72, v); if (w.x + w.y + w.z > .5) n = sign(n) * w; k += g.y * sunC * beam(o, dot(n, d) > 0. ? -n : n); } // flat things are exactly flat
        l = 1. - pow(1. - l, k);
float t = (-9.25 - eye.x) / d.x; vec3 h = eye + d * t;
        if (t > 0. && d.x < 0. && h.z > -.85 && h.z < 3.02 && h.y > 0. && h.y < 2.4) { float n = 0.; for (int i = 0; i < 9; i++) { vec2 e = vec2(float(i - i / 3 * 3) - 1., float(i / 3) - 1.) * .00032 * (1. + 2. * flat_); float z = deep(q + e); n += step(z, .05) + step(.05, z) * step(eye.x + d.x * z, -9.34); } // glass: through it one sees the sky and a bright street, out of focus
          n = n / 9.; n = max(smoothstep(.2, .75, n), step(.05, n) * step(dot(a, vec3(1.)), .16)); l = mix(l, 1. - exp(-seenC * mix(vec3(.34, .31, .28), vec3(1.15), smoothstep(-.12, .12, d.y)) * (.9 + .3 * d.y)), n * mapK); }
        a = pow(l, vec3(.4545)); }
      gl_FragColor = vec4(mix(a, vec3(.12, .1, .09), out_ * .94) * dim, 1.); }` }));
  bg.frustumCulled = false; bg.renderOrder = -10; bg.visible = false; scene.add(bg);
  const raw = new Map(), bytes = u => { if (!raw.has(u)) raw.set(u, fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.blob(); }).catch(e => { raw.delete(u); throw e; })); return raw.get(u); }; // kept small, as they came
  const tex = async (url, near) => { const b = await bytes(String(url)), i = await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), k = Math.min(1, max / Math.max(i.width, i.height));
    const t = new THREE.Texture(k < 1 ? await createImageBitmap(i, { resizeWidth: i.width * k | 0, resizeHeight: i.height * k | 0, resizeQuality: near ? 'pixelated' : 'high' }) : i); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = near ? THREE.NearestFilter : THREE.LinearFilter; t.needsUpdate = true; return t; };
  let high = null; const at_ = n => new URL(`room/${n}.webp`, import.meta.url).href;
  const load = n => { if (!have.has(n)) have.set(n, Promise.all([tex(at_(n)), tex(at_(n + '_d'), true), tex(at_(n + '_l')).catch(() => null), high ??= tex(at_('heights')).then(t => { day.high.value = t; }, () => {})]).then(([col, dep, lit]) => ({ n, col, dep, lit, used: 0 }), () => { have.delete(n); return null; })); return have.get(n); };
  // the last picture stays on screen until the next one is ready, then melts away
  function keep() { if (!name || renderer.domElement.width < 9 || hold) return; const c = renderer.domElement, g = document.createElement('canvas'); g.width = c.width; g.height = c.height; renderer.render(scene, cam); g.getContext('2d').drawImage(c, 0, 0); g.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;transition:opacity .4s'; hold = g; c.after(g); }
  function melt() { const g = hold; hold = null; if (g) requestAnimationFrame(() => requestAnimationFrame(() => { g.style.opacity = 0; setTimeout(() => g.remove(), 450); })); }
  function show(o) {
    name = o.n; o.used = performance.now(); const p = pts[name]; u.col.value = o.col; u.dep.value = o.dep; day.map.value = o.lit; day.mapK.value = o.lit && day.high.value ? 1 : 0; u.flat_.value = p.pano ? 0 : 1; bg.visible = true;
    if (!p.pano) { const c = new THREE.PerspectiveCamera(p.fov, p.w / p.h, .05, 40); c.position.set(...p.pos); c.lookAt(...p.target); c.updateMatrixWorld(); u.P.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); }
    const max_ = phone ? 5 : 12; if (have.size > max_) (async () => { const all = (await Promise.all(have.values())).filter(x => x && x.n !== name && x.n !== 'middle').sort((a, b) => a.used - b.used); for (const x of all.slice(0, have.size - max_)) { x.col.dispose(); x.dep.dispose(); x.lit?.dispose(); have.delete(x.n); } })();
  }
  const phone = matchMedia('(pointer:coarse), (max-width:760px)').matches, onTable = n => n === 42 ? 'ctr' : n === 41 ? 'st' : n > 30 ? 'tB' + (n - 31) : n > 20 ? 'tA' + (n - 21) : 's' + n, picOf = v => v === 'shop' ? 'middle' : onTable(+v.slice(5)); let asked = null;
  /** The other bookcases, two at a time, while nobody waits for them. */
  async function warm() { const l = [10, 12, 1, 2, 3, ...RING, ...TABLES].map(k => picOf('shelf' + k)).filter((n, i, a) => pts?.[n] && a.indexOf(n) === i); await Promise.all([0, 1].map(async () => { while (l.length) { const n = l.shift(); await Promise.all(['', '_d', '_l'].map(k => bytes(at_(n + k)))).catch(() => {}); } })); }
  return { object: bg, ring: RING, warm, preload: v => { const n = picOf(v); return pts?.[n] && load(n); },
    start() { pts = POINTS; const s = {}; for (const v of ['shop', ...[...RING, ...TABLES].map(k => 'shelf' + k)]) { const p = pts[picOf(v)]; if (p) s[v] = { p: p.pos }; } return s; },
    onStand(v) { const n = picOf(v); if (!pts?.[n]) return; asked = n; if (n === name) { hold && melt(); return; } keep(); load(n).then(o => { if (asked !== n) return; if (o) show(o); else { name = null; bg.visible = false; } melt(); o ? onLoad() : onMiss(); const k = RING.indexOf(+n.slice(1)); if (n[0] === 's' && k >= 0) setTimeout(() => { if (asked === n) for (const d of [1, -1]) { const m = 's' + RING[(k + d + RING.length) % RING.length]; if (pts[m]) load(m); } }, 500); }); },
    onCamera(c) { u.eye.value.copy(c.position); u.vp.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); u.inv.value.copy(u.vp.value).invert(); u.px.value.set(8 / renderer.domElement.width, 8 / renderer.domElement.height); }, onDim(k) { u.dim.value = k; } };
}
