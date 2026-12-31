// How thick is a book, from a photo of its row: its spine in the picture against neighbours whose thickness we know.
// Pure numbers. When the picture cannot tell, it says why and gives no number.
//
// A row photographed at an angle is a plane seen in perspective. Along such a row, centimetres per pixel at x are
// 1 / (p + q*x)^2, so a spine from x0 to x1 is (x1 - x0) / ((p + q*x0)(p + q*x1)) cm thick: two numbers hold the whole view.
// A leaning phone or a leaning book makes every upright box wider by about the same amount (height x sin of the lean); that is `d`.
const mid = v => { v = [...v].sort((a, b) => a - b); const n = v.length; return n ? (v[(n - 1) >> 1] + v[n >> 1]) / 2 : NaN; };
const BIG = .5, SHARE = .22; // no number when it could be off by more than this: cm, and part of the thickness

/** Width of an upright book from the box around it when it leans by `lean` degrees. */
export function upright(w, h, lean = 0) { const a = Math.abs(lean) * Math.PI / 180; return a < .001 ? w : a > .6 ? NaN : (w - h * Math.sin(a)) / Math.cos(a); }

/** spines: right to left or left to right, [{x0, x1, h?, lean?, w?: known cm of one copy, n?: copies in the box, cut?: touches the edge of the picture}] ; x in any unit
 *  -> [{w, err, ok, why?: 'known'|'few'|'cut'|'lean'|'spread'|'odd'}] , w and err in cm for one copy */
export function thicknesses(spines, { edge = null } = {}) {
  const B = spines.map(s => { const x0 = Math.min(s.x0, s.x1), x1 = Math.max(s.x0, s.x1), raw = x1 - x0, px = upright(raw, s.h ?? 0, s.lean), c = (x0 + x1) / 2, cut = !!s.cut || !!edge && (x0 <= edge[0] || x1 >= edge[1]); return { s, n: Math.max(1, s.n ?? 1), px, x0: c - px / 2, x1: c + px / 2, c, cut, bad: !(px > 0) }; });
  const K = B.filter(b => b.s.w > .2 && b.s.w < 15 && !b.cut && !b.bad), no = why => ({ w: null, err: null, ok: false, why });
  const M = K.length ? view(K) : null;
  return B.map(b => {
    if (b.s.w > 0) return { w: b.s.w, err: 0, ok: true, why: 'known' }; if (b.cut) return no('cut'); if (b.bad) return no('lean'); if (!M) return no('few');
    const w = M.cm(b) / b.n, far = M.reach(b.c), px = 1.5 * Math.abs(w) / (b.px / b.n), err = Math.hypot(M.noise * w + M.base, px * .5) * far;
    if (!(w > .25 && w < 12)) return { ...no('odd'), w: null };
    const r = v => Math.round(v * 100) / 100; if (K.length < 2 || err > Math.max(BIG * Math.min(1, w / 2), .18) || err / w > SHARE) return { ...no(K.length < 2 ? 'few' : 'spread'), err: r(err) };
    return { w: r(w), err: r(err), ok: true };
  });
}
/** The view that explains the known spines best; wrong ones among them do not pull it. */
function view(K) {
  const fit = d => {
    // sqrt(pixels per cm) lies on a straight line along the row: slope = median of the slopes of all pairs
    const P = K.map(b => [b.c, Math.sqrt(b.px / (b.n * (b.s.w + d / b.n)))]), S = []; const lo = Math.min(...P.map(p => p[0])), hi = Math.max(...P.map(p => p[0]));
    if (K.length >= 4) for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (Math.abs(P[j][0] - P[i][0]) > (hi - lo) * .25) S.push((P[j][1] - P[i][1]) / (P[j][0] - P[i][0]));
    let q = S.length ? mid(S) : 0; let p = mid(P.map(([x, y]) => y - q * x)); if (P.some(([x]) => p + q * x <= 0)) { q = 0; p = mid(P.map(x => x[1])); }
    const cm = b => (b.x1 - b.x0) / ((p + q * b.x0) * (p + q * b.x1)) - d, off = K.map(b => cm(b) / b.n / b.s.w - 1), abs = off.map(Math.abs); return { p, q, d, cm, cost: mid(abs) + .15 * abs.sort((a, b) => a - b)[Math.floor(abs.length * .75)], off, lo, hi };
  };
  let best = fit(0); const w = K.map(b => b.s.w), range = Math.max(...w) - Math.min(...w);
  if (K.length >= 6 && range > .8) { let top = best; for (let d = .05; d <= 2.5; d += .05) { const f = fit(d); if (f.cost < top.cost) top = f; } if (top.cost < best.cost * .6) best = top; } // only when it clearly explains more
  const n = K.length, noise = n < 2 ? 1 : Math.max(.03, 1.4826 * mid(best.off.map(Math.abs))) * Math.sqrt(1 + 2 / n) * (n < 4 ? 1.6 : 1), len = Math.max(1e-9, best.hi - best.lo);
  return { ...best, noise, base: best.d ? .06 : .03, reach: x => 1 + Math.max(0, best.lo - x, x - best.hi) / len * (n >= 4 ? .8 : 1.5) };
}
/** Several pictures of one book: the middle of the good ones; when they disagree, none. */
export function together(list) {
  const ok = list.filter(x => x?.ok && x.w); if (!ok.length) return list.find(Boolean) ?? { w: null, ok: false, why: 'few' }; const w = mid(ok.map(x => x.w)), gap = Math.max(...ok.map(x => Math.abs(x.w - w)));
  if (ok.length > 1 && gap > Math.max(.35, w * .25)) return { w: null, err: Math.round(gap * 100) / 100, ok: false, why: 'spread' }; return { w: Math.round(w * 100) / 100, err: Math.round(Math.max(gap, Math.min(...ok.map(x => x.err))) * 100) / 100, ok: true };
}
/** pictures: [[{t, a, box: [top, left, bottom, right] 0..1000}]] as read, right to left; stand: [{t, a, n, w?: measured cm}] what the list says stands in the row;
 *  match(read, stand) from core/compare.js. -> Map index in `stand` -> {w, err, ok, why} for books without a measured thickness */
export function measureRow(pictures, stand, match) {
  const got = new Map();
  for (const pic of pictures) {
    const seen = pic.filter(x => x.box); if (seen.length < 2) continue; const cm = seen.map(() => ({}));
    // copies side by side are each their own spine: pair every reading with the entry it belongs to
    const one = []; seen.forEach((x, i) => { const l = one.at(-1); l && l.t && l.t === x.t ? l.at.push(i) : one.push({ t: x.t, a: x.a, at: [i] }); });
    for (const p of match(one.map(x => ({ title: x.t, author: x.a })), stand.map(x => ({ title: x.t, author: x.a }))).pairs) if (!p.moved || p.score > .9) for (const i of one[p.read].at) cm[i] = { at: p.stored, w: stand[p.stored].w };
    thicknesses(seen.map((x, i) => ({ x0: x.box[1], x1: x.box[3], w: cm[i].w })), { edge: [4, 996] }).forEach((r, i) => { const at = cm[i].at; if (at === undefined || cm[i].w) return; (got.get(at) ?? got.set(at, []).get(at)).push(r); });
  }
  return new Map([...got].map(([k, v]) => [k, together(v)]));
}
