// Daylight for the finished pictures of the shop. For every standing point Blender worked out how much of the window's sky reaches each spot
// (shelf-3d/blender/out/day.py); the sunbeams are traced here against the heights of the furniture, for the sun as it stands now.
import * as THREE from './three.js';
export const day = { eye: { value: new THREE.Vector3() }, P: { value: new THREE.Matrix4() }, flat_: { value: 0 }, high: { value: null }, map: { value: null }, mapK: { value: 0 }, lampK: { value: 1 }, skyC: { value: new THREE.Vector3() }, seenC: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3() }, sunD: { value: new THREE.Vector3(1, 0, 0) } };
/** glsl: where in the picture a direction lies */
export const UV = `vec2 uvOf(vec3 d){ if (flat_ > .5) { vec4 c = P * vec4(eye + d, 1.); return c.xy / c.w * .5 + .5; } return vec2(atan(d.x, -d.z) / 6.2831853 + .5, asin(clamp(d.y, -1., 1.)) / 3.14159265 + .5); }`;
/** glsl: dayAt(uv) -> x: sky against lamps, y: paint against lamps; beam(point, normal) -> 0..1 */
export const DAY = `
uniform sampler2D high, map_; uniform float mapK, lampK; uniform vec3 skyC, seenC, sunC, sunD;
vec2 dayAt(vec2 q){ float s = texture2D(map_, vec2(q.x, .5 + q.y * .5)).r, i = texture2D(map_, vec2(q.x, q.y * .5)).r; s *= s; i *= i; return vec2(s / max(1. - s, .02), 6. * i / max(1. - i, .1)) * mapK; }
float pane(vec2 h, float z0, float z1, float y0, float y1, float s){ return smoothstep(z0 - s, z0 + s, h.x) * smoothstep(z1 + s, z1 - s, h.x) * smoothstep(y0 - s, y0 + s, h.y) * smoothstep(y1 + s, y1 - s, h.y); }
float beam(vec3 p, vec3 n){
  float c = dot(n, sunD); if (mapK < .01 || c < .01 || sunD.x > -.02 || sunC.r < .01 || p.x < -9.2) return 0.;
  p += n * (.035 + .05 * (1. - abs(n.y))) + sunD * .03; float t = (p.x + 9.25) / -sunD.x; vec3 h = p + sunD * t; if (h.y > 2.5) return 0.; float s = .006 + t * .007;
  float w = pane(h.zy, -.74, .145, .1, 2.3, s) + pane(h.zy, .205, 1.09, .1, 2.3, s) + pane(h.zy, 1.7, 2.45, .12, 2.24, s) + pane(h.zy, 2.6, 2.95, .05, 2.3, s); if (w < .01) return 0.;
  float far = min(t, max(0., 2.2 - p.y) / max(sunD.y, .001)), v = 1.;
  for (int i = 1; i <= 44; i++) { float k = far * pow(float(i) / 44., 1.35); vec3 q = p + sunD * k; float H = texture2D(high, vec2((q.x + 9.25) / 11.7, (q.z + .85) / 7.1)).r * 2.3, b = .012 + k * .012; v = min(v, smoothstep(-b, b, q.y - H)); if (v < .01) return 0.; }
  return w * v * c;
}`;
/** l: lightAt(moment) of core/sun.js. */
export function setDay(l) { day.lampK.value = l.lamp; day.skyC.value.set(...l.sky); day.seenC.value.set(...l.seen); day.sunC.value.set(...l.sun); day.sunD.value.set(...l.dir); }
