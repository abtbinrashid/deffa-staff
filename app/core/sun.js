// Where the sun stands over the shop, and what light that gives inside. Nothing is asked of anybody: a clock and a place are enough.
export const PLACE = { lat: 24.7375, lon: 46.6634, out: 246 }; // Olaya Street, Riyadh; the windows look a little south of west
const R = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
/** Height above the horizon and compass direction, in degrees. Good to a small part of a degree. */
export function sunAt(ms, { lat, lon } = PLACE) {
  const d = ms / 864e5 - 10957.5, g = (357.529 + .98560028 * d) * R, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, e = (23.439 - 3.6e-7 * d) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), H = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * R - ra, f = lat * R;
  const el = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H));
  return { el: el / R, az: (az / R % 360 + 360) % 360 };
}
/** Hour of the day in Riyadh, 0 to 24 (no summer time there). */
export const hourOf = ms => ((ms / 36e5 + 3) % 24 + 24) % 24;
/** The same day at another hour. */
export const atHour = (ms, h) => ms + (h - hourOf(ms)) * 36e5;
// by height of the sun: colour of the sky through the glass, colour of the sunlight (both as light, not as paint), what one sees outside
const SKY = [[-12, 0, 0, 0], [-7, .05, .07, .16], [-3.5, .3, .36, .62], [0, 1.05, .8, .78], [4, 1.7, 1.38, 1.15], [12, 2.5, 2.4, 2.35], [30, 3.2, 3.3, 3.5], [90, 3.6, 3.75, 4]];
const SUN = [[-.6, 0, 0, 0], [.6, 2.6, .8, .16], [4, 6.4, 2.6, .8], [10, 8.4, 4.9, 2.1], [22, 9.6, 7.4, 4.8], [45, 10.4, 9, 7], [90, 10.6, 9.4, 7.6]];
const pick = (T, x) => { if (x <= T[0][0]) return T[0].slice(1); for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i], k = (x - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => lerp(a[j], b[j], k)); } return T.at(-1).slice(1); };
/** -> dir: towards the sun in the shop's own axes (x away from the windows, y up, z from bookcase 1 to the sofa); sun, sky, lamp: strengths. */
export function lightAt(ms) {
  const { el, az } = sunAt(ms), h = hourOf(ms), a = (az - PLACE.out) * R, c = Math.cos(el * R), dir = [-c * Math.cos(a), Math.sin(el * R), c * Math.sin(-a)];
  const sky = pick(SKY, el), sun = dir[0] < 0 ? pick(SUN, el) : [0, 0, 0], day = clamp((el + 5) / 17, 0, 1), into = Math.max(0, -dir[0]); // straight in through the glass: it comes back from floor and walls
  const shut = h < 7 ? clamp(h / .5, 0, 1) * clamp((7 - h) / 1, 0, 1) : 0; // after closing a part of the lamps is off
  return { el, az, hour: h, dir, sun, sky: sky.map((v, i) => v + sun[i] * into * .12 * [1, .9, .75][i]), seen: sky, lamp: lerp(1, .6, day) * lerp(1, .74, shut), day };
}
