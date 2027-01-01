// About a book: a short introduction in our own words and its front cover. Kept apart from the list of books, read one by one when somebody looks.
// io: {get(path) -> data | null, set([[path, data]])}, both for plain documents; keep: the copy on this device.
const text = (v, most) => String(v ?? '').replace(/[\u0000-\u001f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, most), int = (v, most) => Number.isInteger(+v) && +v > 0 && +v <= most ? +v : 0;
export const SURE = ['high', 'mid', 'low'], MADE = ['web', 'ai', 'staff'];
export const packAbout = a => ({ i: text(a.intro, 1500), k: text(a.kind, 80), o: text(a.orig, 200), y: int(a.year, 2100), p: text(a.pub, 120), n: int(a.pages, 9999), l: /^https:\/\/[^ ]+$/.test(a.link ?? '') ? a.link.slice(0, 500) : '', s: SURE.includes(a.sure) ? a.sure : 'low', m: MADE.includes(a.made) ? a.made : 'staff' });
export const readAbout = d => d && ({ intro: d.i, kind: d.k, orig: d.o, year: d.y || null, pub: d.p, pages: d.n || null, link: d.l, sure: d.s, made: d.m });
/** A shop whose rules do not know this part yet: the same as nothing written. */
const shut = e => { if (/denied|permission/.test(`${e?.code} ${e?.message}`)) return null; throw e; };
export function aboutStore(io, keep = () => null) {
  const facts = new Map(), urls = new Map(), subs = new Set(), tell = id => { for (const f of subs) f(id); };
  const url = d => d ? URL.createObjectURL(new Blob([d], { type: 'image/webp' })) : null, drop = id => { urls.get(id)?.then(u => u && setTimeout(() => URL.revokeObjectURL(u), 60000), () => {}); urls.delete(id); };
  const S = {
    /** -> {intro, kind, orig, year, pub, pages, link, sure, made} or null */
    get(id) { if (!facts.has(id)) { const p = io.get('about/' + id).then(readAbout, shut); facts.set(id, p); p.catch(() => facts.delete(id)); } return facts.get(id); },
    async set(id, a) { await io.set([['about/' + id, packAbout(a)]]); facts.delete(id); tell(id); },
    /** -> an object URL for an <img>, or null when there is no cover yet. */
    cover(id) {
      if (!urls.has(id)) { const p = (async () => { let d = await keep()?.pic('cover-' + id); if (!d) { d = (await io.get('covers/' + id).catch(shut))?.d ?? null; if (d) keep()?.savePic('cover-' + id, d); } return url(d); })(); urls.set(id, p); p.catch(() => urls.delete(id)); }
      return urls.get(id);
    },
    async setCover(id, { d, w, h }) { await io.set([['covers/' + id, { d, w, h }]]); await keep()?.savePic('cover-' + id, d); drop(id); tell(id); },
    /** Many at once, from a file made elsewhere: [{id, about?, cover?: {d, w, h}}]. Goes on where it stopped when it is started again. */
    async many(list, on = () => {}) {
      const puts = list.flatMap(x => [...(x.about ? [['about/' + x.id, packAbout(x.about)]] : []), ...(x.cover ? [['covers/' + x.id, x.cover]] : [])]);
      for (let i = 0; i < puts.length; i += 80) { await io.set(puts.slice(i, i + 80)); on(Math.min(puts.length, i + 80), puts.length); } for (const x of list) { facts.delete(x.id); drop(x.id); } tell(null); return puts.length;
    },
    onChange(f) { subs.add(f); return () => subs.delete(f); },
    forget() { for (const id of [...urls.keys()]) drop(id); facts.clear(); },
  };
  return S;
}
