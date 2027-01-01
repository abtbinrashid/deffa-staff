// Finding a title from a few letters or a spoken sentence. No server, nothing leaves the device.
import { plain } from './norm.js';

const GROUPS = ['تط', 'ثسص', 'ذزظضد', 'حهخ', 'قكغج', 'ءاعه', 'ويا'], near = new Map();
for (const g of GROUPS) for (const a of g) for (const b of g) if (a !== b) near.set(a + b, .4);
const SOFT = new Set('اويهءأ'), WEAK = new Set(['من', 'في', 'علي', 'الي', 'عن', 'كتاب', 'روايه', 'او', 'ما', 'لا', 'مع', 'the', 'a', 'of', 'and']);
const FILL = `وين اين فين لو سمحت سمحتي ممكن عندكم عندك عندنا عنده يوجد هل فيه في لديكم ابغي ابي ابا اريد احتاج ادور ندور ادورلي دور دوري علي عن لي لنا الاقي القي اجد نجد احصل نحصل وينه شوف شوفي اطلع طلع هات هاتي عطني اعطني جيب بدي بغيت نبغي نبي مكان موقع هو هي يا اخي اختي كتاب الكتاب كتب روايه الروايه عنوان بعنوان اسمه اسمها المسمي المؤلف للمؤلف للكاتب الكاتب تاليف حق حقت وش ايش الله يعافيك تكفي طيب السلام عليكم where is the book do you have find me`.split(/\s+/);
const FILLER = new Set(FILL.map(plain)), TAIL = new Set('لو سمحت سمحتي عندكم عندك عندنا من فضلك موجود موجوده متوفر متوفره وينه الله يعافيك تكفي شكرا هنا'.split(' ').map(plain));

// -------- numbers said as words
const NUM = new Map(); const put = (n, ...w) => w.forEach(x => NUM.set(plain(x), n));
put(0, 'صفر'); put(1, 'واحد', 'واحدة', 'إحدى', 'أحد'); put(2, 'اثنان', 'اثنين', 'اثنتان', 'اثنتين', 'ثنتين', 'اثنا', 'اثني'); put(3, 'ثلاث', 'ثلاثة'); put(4, 'أربع', 'أربعة'); put(5, 'خمس', 'خمسة'); put(6, 'ست', 'ستة'); put(7, 'سبع', 'سبعة'); put(8, 'ثمان', 'ثمانية', 'ثماني'); put(9, 'تسع', 'تسعة'); put(10, 'عشر', 'عشرة');
put(11, 'احدعش', 'حداشر'); put(12, 'اثنعش', 'اثناعشر', 'اطناشر'); put(13, 'ثلاثعش', 'ثلطعش'); put(14, 'اربعطعش', 'أربعتعش'); put(15, 'خمسطعش', 'خمستعش'); put(16, 'ستعش', 'سطعش'); put(17, 'سبعطعش'); put(18, 'ثمنطعش'); put(19, 'تسعطعش');
['عشر', 'ثلاث', 'اربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع'].forEach((w, i) => put((i + 2) * 10, w + 'ون', w + 'ين')); put(80, 'ثمنين');
put(100, 'مئة', 'مائة', 'مية', 'ميه'); put(200, 'مئتان', 'مئتين', 'مائتان', 'مائتين', 'ميتين');
['ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع'].forEach((w, i) => put((i + 3) * 100, w + 'مئة', w + 'مائة', w + 'مية')); put(800, 'ثمانيمئة', 'ثمانمائة');
put(1000, 'ألف', 'آلاف', 'الاف'); put(2000, 'ألفان', 'ألفين');
const num = w => { if (/^\d+$/.test(w)) return +w; if (NUM.has(w)) return NUM.get(w); if (w[0] === 'و' && NUM.has(w.slice(1))) return NUM.get(w.slice(1)); return null; };
/** Runs of number words -> digits. */
export function digits(words) {
  const out = []; let total = 0, part = 0, on = false, any = false, last = null;
  const flush = () => { if (on) { out.push(String(total + part)); any = true; } total = part = 0; on = false; last = null; };
  for (const w of words) {
    const n = num(w); if (n === null) { flush(); out.push(w); continue; }
    if (/^\d/.test(w)) { flush(); out.push(w); continue; }
    const joined = w[0] === 'و' && !NUM.has(w);
    if (on && !joined && n < 100 && !(n === 10 && last < 10) && last < 100) flush();
    if (n === 1000) { total += (part || 1) * 1000; part = 0; } else if (n === 2000) { total += 2000; } else if (n === 100) part = part && part < 10 ? part * 100 : part + 100; else part += n;
    on = true; last = n;
  }
  flush(); return any ? out : words;
}

// -------- words
/** A word without «ال» and the letters that stick to it. */
export function stem(w) {
  if (w.length > 4 && /^[وفبك]ال/.test(w)) return w.slice(3);
  if (w.length > 5 && /^وبال|^ولل/.test(w)) return w.replace(/^وبال|^ولل/, '');
  if (w.length > 3 && w.startsWith('ال')) return w.slice(2);
  if (w.length > 4 && w.startsWith('لل')) return w.slice(2);
  return w;
}
const bare = s => s.length > 3 && /^[ولبف]/.test(s) ? s.slice(1) : s;
const mask = s => { let m = 0; for (const c of s) m |= 1 << (c.charCodeAt(0) % 31); return m; };
const bits = n => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
const allow = n => n <= 2 ? 0 : n === 3 ? .45 : n <= 5 ? 1 : n <= 8 ? 1.7 : 2.2;
const buf = [new Float64Array(64), new Float64Array(64), new Float64Array(64)];
/** Letters apart: a near-sounding letter costs .4, two letters swapped .7, a missing long vowel .6. Infinity past max. */
export function distance(a, b, max) {
  const n = a.length, m = b.length; if (Math.abs(n - m) * .6 > max || m > 60) return Infinity;
  let [p2, p, c] = buf; p[0] = 0; for (let j = 1; j <= m; j++) p[j] = p[j - 1] + (SOFT.has(b[j - 1]) ? .6 : 1);
  for (let i = 1; i <= n; i++) {
    const x = a[i - 1], dx = SOFT.has(x) ? .6 : 1; c[0] = p[0] + dx; let low = c[0];
    for (let j = 1; j <= m; j++) {
      const y = b[j - 1]; let v = x === y ? p[j - 1] : p[j - 1] + (near.get(x + y) ?? 1);
      v = Math.min(v, p[j] + dx, c[j - 1] + (SOFT.has(y) ? .6 : 1));
      if (i > 1 && j > 1 && x !== y && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, p2[j - 2] + .7);
      c[j] = v; if (v < low) low = v;
    }
    if (low > max) return Infinity;
    [p2, p, c] = [p, c, p2];
  }
  return p[m] <= max ? p[m] : Infinity;
}

// -------- by ear: only the strong letters, those that sound alike as one; the same from Arabic and from English letters
const EAR = new Map([...'تT,طT,سS,صS,ثS,شC,ذZ,زZ,ظZ,ضD,دD,حH,خX,قK,كK,غG,جJ,رR,لL,مM,نN,بB,فF'.split(',')].map(x => [x[0], x[1]]));
const LATIN = [[/sh|ch/g, 'C'], [/th/g, 'S'], [/kh/g, 'X'], [/gh/g, 'G'], [/dh/g, 'Z'], [/ph/g, 'F'], [/[ckq]/g, 'K'], [/x/g, 'KS'], [/[pb]/g, 'B'], [/[vf]/g, 'F'], [/[gj]/g, 'J'], [/s/g, 'S'], [/z/g, 'Z']];
const ear = s => { if (!/[a-z]/.test(s)) return [...s].map(c => EAR.get(c) ?? '').join(''); for (const [a, b] of LATIN) s = s.replace(a, b); return s.replace(/h(?!$)/g, 'H').replace(/[aeiouyhw\d]/g, '').toUpperCase().replace(/(.)\1/g, '$1'); };
const ARTICLE = /^(al|el|ul|il|an|as|ash|ar|at|az|ad|the|of|and|wa|w|a)$/;
const earWords = w => w.filter(x => !ARTICLE.test(x)).map(x => /[a-z]/.test(x) ? x.replace(/^(al|el)(?=[a-z]{4})/, '').replace(/(?<=[a-z]{4})(ul|u|un)$/, '').replace(/(?<=[a-z]{3})(at|ah|a)$/, 'a') : stem(x));
const apart = (a, b) => { const n = Math.max(a.length, b.length); if (!n || n > 60) return 0; const x = distance(a, b, n * .6); return x === Infinity ? 0 : 1 - x / n; };

const grams = s => { const o = new Set(), t = '^' + s + '$'; for (let i = 1; i < t.length; i++) o.add(t[i - 1] + t[i]); return o; };

export class Search {
  constructor() { this.docs = new Map(); this.vocab = new Map(); this.joined = new Map(); this.pairs = new Map(); this.list = []; this.dead = 0; this.from = null; }
  update(titles) {
    if (titles === this.from) return; this.from = titles;
    for (const [id, d] of this.docs) if (titles.get(id) !== d.rec) { d.dead = true; this.docs.delete(id); this.dead++; }
    if (this.dead > 300) { this.docs.clear(); this.vocab.clear(); this.joined.clear(); this.pairs.clear(); this.list = []; this.dead = 0; }
    for (const [id, rec] of titles) if (!this.docs.has(id)) this.add(id, rec);
    this.cache = new Map();
  }
  add(id, rec) {
    const T = plain(rec.t).split(' ').filter(Boolean), A = plain(rec.a).split(' ').filter(Boolean), N = digits(T);
    const d = { id, rec, dead: false, size: T.reduce((s, w) => s + (WEAK.has(w) ? .25 : 1), 0) || 1, len: T.length, text: T.join(' '), solid: T.map(stem).join(''), T, A }; this.docs.set(id, d);
    const at = this.list.push(d) - 1; for (const g of grams(d.solid)) { const v = this.pairs.get(g); v ? v.push(at) : this.pairs.set(g, [at]); }
    const post = (w, author) => { const s = stem(w); let v = this.vocab.get(s); if (!v) this.vocab.set(s, v = { s, b: bare(s), m: mask(s), words: new Set(), title: new Set(), author: new Set() }); v.words.add(w); v[author ? 'author' : 'title'].add(d); };
    T.forEach(w => post(w)); if (N !== T) N.forEach(w => /^\d/.test(w) && post(w)); A.forEach(w => post(w, true));
    for (const [W, au] of [[T, false], [A, true]]) for (let i = 1; i < W.length; i++) { const k = stem(W[i - 1] + W[i]); let j = this.joined.get(k); if (!j) this.joined.set(k, j = { title: new Set(), author: new Set() }); j[au ? 'author' : 'title'].add(d); }
  }
  /** Words of the shop close to one said word: [[entry, 0..1]] */
  close(w, last) {
    const ck = w + (last ? '*' : ''), hit = this.cache.get(ck); if (hit) return hit;
    const s = stem(w), b = bare(s), out = [], max = allow(s.length), m = mask(s), room = Math.floor(max / .4);
    for (const v of this.vocab.values()) {
      let q = 0;
      if (v.s === s) q = v.words.has(w) ? 1 : .96;
      else if (v.s === b || v.b === s || (v.b === b && b.length > 2)) q = .88;
      else if (s.length > 1 && v.s.startsWith(s) && (last || s.length > 3)) q = last ? .9 - .25 * (1 - s.length / v.s.length) : .7;
      else if (max && !/^\d/.test(s)) {
        const diff = v.s.length - s.length; if (diff > 4 || diff < -4 || bits(m & ~v.m) > room || bits(v.m & ~m) > room) continue;
        const x = distance(s, v.s, max); if (x !== Infinity) q = Math.max(.5, .9 - x * 1.6 / Math.max(s.length, 4)) - (x > 1 ? .05 : 0);
      }
      if (q) out.push([v, q]);
    }
    this.cache.set(ck, out); return out;
  }
  score(words, typing) {
    const best = new Map(), n = words.length, W = [], N = this.docs.size; let sum = 0;
    const give = (d, i, q, title) => { let r = best.get(d); if (!r) best.set(d, r = { q: new Float32Array(n), au: 0 }); if (q > r.q[i]) { r.q[i] = q; if (title) r.au &= ~(1 << i); else r.au |= 1 << i; } };
    words.forEach((w, i) => {
      const C = this.close(w, typing && i === n - 1), df = C.reduce((s, [v, q]) => s + (q > .85 ? v.title.size + v.author.size : 0), 0);
      W[i] = (WEAK.has(w) ? .2 : 1) * (.35 + Math.log(1 + N / (1 + df)) / Math.log(1 + N)); sum += W[i];
      for (const [v, q] of C) { for (const d of v.title) if (!d.dead) give(d, i, q, 1); for (const d of v.author) if (!d.dead) give(d, i, q * .93); }
      const j = this.joined.get(stem(w)); if (j) { for (const d of j.title) if (!d.dead) give(d, i, .97, 1); for (const d of j.author) if (!d.dead) give(d, i, .9); }
      if (i) { const v = this.vocab.get(stem(words[i - 1] + w)); if (v) for (const [set, q, t] of [[v.title, .97, 1], [v.author, .9, 0]]) for (const d of set) if (!d.dead) { give(d, i, q, t); give(d, i - 1, q, t); } }
    });
    const out = [], said = words.join(' ');
    for (const [d, r] of best) {
      let q = 0, hits = 0, inT = 0, inA = 0; for (let i = 0; i < n; i++) { q += W[i] * r.q[i]; if (r.au & (1 << i)) inA += W[i]; else inT += W[i] * (r.q[i] > 0); if (r.q[i] > .5) hits += WEAK.has(words[i]) ? .25 : 1; }
      q /= sum; if (q < .42) continue;
      out.push({ d, why: q < .85 ? 'near' : inA > inT ? 'author' : 'title', score: q * .85 + .15 * Math.min(1, hits / d.size) + (d.text === said ? .05 : d.text.startsWith(said) ? .02 : 0) });
    }
    return out;
  }
  /** The title as one string of letters: bears spaces in the wrong place and mistakes in short words. -> Map doc -> 0..1 */
  shape(solid, also) {
    const out = new Map(), G = grams(solid); if (solid.length < 4) return out; const hits = new Uint8Array(this.list.length); let top = [];
    for (const g of G) for (const i of this.pairs.get(g) ?? []) hits[i]++;
    for (let i = 0; i < hits.length; i++) if (hits[i] > 1) { const d = this.list[i]; if (d.dead) continue; const dice = 2 * hits[i] / (G.size + d.solid.length + 1); if (dice > .4) top.push([dice, d]); }
    top.sort((a, b) => b[0] - a[0]); for (const d of new Set([...top.slice(0, 40).map(x => x[1]), ...also])) { const n = Math.max(solid.length, d.solid.length), x = d.solid.length > 60 || solid.length > 60 ? Infinity : distance(solid, d.solid, n * .4); if (x !== Infinity) out.set(d, 1 - x / n); }
    return out;
  }
  /** When nothing fits well: the titles that sound most like it. Any part of a title or an author may be meant. -> Map doc -> 0..0.74 */
  sounds(words) {
    const Q = earWords(words), latin = Q.some(w => /[a-z]/.test(w)), q = Q.join(''), E = Q.map(ear), e = E.join(''), out = new Map(); if (e.length < 2 || q.length < 4) return out;
    for (const d of this.docs.values()) { let best = 0;
      for (const [k, W] of [[1, d.ear ??= earWords(d.T).map(w => [w, ear(w)])], [.95, d.earA ??= earWords(d.A).map(w => [w, ear(w)])]])
        for (let i = 0; i < W.length; i++) for (let n = Math.max(1, Q.length - 1); n <= Q.length + 1 && i + n <= W.length; n++) {
          const v = W.slice(i, i + n), s = apart(e, v.map(x => x[1]).join('')), same = n === Q.length; if (s < .34) continue;
          let x = latin ? s : .4 * s + .6 * apart(q, v.map(x => x[0]).join('')), heads = 0;
          if (same) { let w = 0; for (let j = 0; j < n; j++) { w += latin ? apart(E[j], v[j][1]) : .3 * apart(E[j], v[j][1]) + .7 * apart(Q[j], v[j][0]); heads += E[j][0] ? E[j][0] === v[j][1][0] : Q[j][0] === v[j][0][0]; } x = Math.max(x, w / n); }
          x = x * .76 * k + (same && heads === n ? .14 : 0) + .1 * Q.length / Math.max(Q.length, W.length); if (x > best) best = x; } // how words begin survives best; the whole title before a part of it
      if (best > .55) out.set(d, Math.min(1, best) * .74); }
    return out;
  }
  /** -> [{id, score 0..1.05, why}] best first. guess: rather the nearest few than nothing */
  find(text, { limit = 20, spoken = false, guess = false } = {}) {
    const all = plain(text).split(' ').filter(w => w && w !== 'ال').slice(0, 24); if (!all.length) return [];
    let a = 0, z = all.length; while (a < z - 1 && FILLER.has(all[a])) a++; while (z > a + 1 && TAIL.has(all[z - 1])) z--;
    const tries = new Map(), put = (w, cost) => { const k = w.join(' '); if (w.length && !tries.has(k)) tries.set(k, [w, cost]); };
    const cut = all.slice(a, z), mid = cut.filter((w, i) => i === 0 || !['للكاتب', 'للمولف', 'المولف', 'الكاتب', 'تاليف', 'حق', 'اسمه', 'اسمها'].includes(w));
    put(all, 0); put(cut, .005); put(digits(cut), .005); put(mid, .01); if (a > 0) for (let i = 1; i < a; i++) if (all[i] === 'كتاب' || all[i] === 'روايه' || all[i] === 'في') put(all.slice(i, z), .005);
    const best = new Map();
    for (const [w, cost] of tries.values()) {
      const byWord = new Map(this.score(w, !spoken).map(x => [x.d, x])), lead = [...byWord.values()].sort((x, y) => y.score - x.score).slice(0, 30).map(x => x.d), form = this.shape(w.map(stem).join(''), lead);
      for (const d of new Set([...byWord.keys(), ...form.keys()])) { const x = byWord.get(d), f = form.get(d) ?? 0, s = Math.max(x?.score ?? 0, f > .72 ? f * .93 : 0) + .03 * f - cost; if (!(best.get(d)?.score >= s)) best.set(d, { id: d.id, why: x && x.score > .6 ? x.why : 'near', score: s, len: d.len }); }
    }
    const order = () => [...best.values()].sort((x, y) => y.score - x.score || x.len - y.len); let out = order(), least = .5;
    if (guess && (out[0]?.score ?? 0) < .85 && cut.join('').length > 3) {
      const near = [...this.sounds(cut)].sort((a, b) => b[1] - a[1]).slice(0, 6), b = near[0]?.[1] ?? 0; least = .37;
      for (const [d, s] of near) if (s > b - .12 && !(best.get(d)?.score >= s)) best.set(d, { id: d.id, why: 'near', score: s, len: d.len }); out = order();
    }
    const top = out[0]?.score ?? 0;
    return out.filter(x => x.score > least && x.score > top - .35).slice(0, limit).map(({ id, score, why }) => ({ id, why, score: Math.round(score * 1000) / 1000 }));
  }
}
