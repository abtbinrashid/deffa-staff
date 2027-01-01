// What nobody has to ask for: a book that came in new gets its categories, its introduction and, when a free catalogue has one, its cover.
// It works quietly while somebody has the app open, a few books at a time, and leaves most of the day's free AI questions to the staff.
// Every change to the list goes through the same door as everybody's: it is in the history and can be undone.
import { app } from './dom.js';
import { ask, canAsk, budget } from '../capture/ai.js';
const KEEP_FOR_STAFF = 120, AT_ONCE = 8, later = ms => new Promise(r => setTimeout(r, ms));
let timer = 0, busy = false, tried = new Set(), stopFor = 0;
/** On a shelf, with a readable title, and nobody looked after it yet (`tp` is empty). */
export const needsCare = () => { const S = app.snap, out = [], seen = new Set(); for (const k in S?.rows ?? {}) for (const x of S.rows[k]) { if (seen.has(x.t)) continue; seen.add(x.t); const b = S.raw.titles.get(x.t); if (b && !b.tp && !b.unclear && b.t && !b.t.startsWith('[') && !tried.has(b.id)) out.push(b); } return out; };
/** Called after every change; waits for quiet, so that a row being added is finished first. */
export function care(wait = 20000) { clearTimeout(timer); if (!app.store?.about || app.demo) return; timer = setTimeout(() => work().catch(e => console.warn('caretaker', e?.code ?? e)), wait + Math.random() * 15000); }
export const rest = () => { clearTimeout(timer); tried = new Set(); stopFor = 0; };
async function work() {
  if (busy || document.hidden || navigator.onLine === false || Date.now() < stopFor) return; const list = needsCare().slice(0, AT_ONCE); if (!list.length) return;
  busy = true; try {
    if (!await canAsk()) return; const b = await budget(); if (!b || b.full || b.left < KEEP_FOR_STAFF) { stopFor = Date.now() + 36e5; return; }
    let got; try { got = await ask('describe', { titles: list }); } catch (e) { stopFor = Date.now() + (e.code === 'busy' || e.code === 'offline' ? 3e5 : 36e5); throw e; }
    for (const [i, b] of list.entries()) { const a = got[i]; tried.add(b.id); if (!a || app.snap?.raw.titles.get(b.id)?.tp) continue; // somebody else was faster
      if (!await app.store.about.get(b.id).catch(() => null)) await app.store.about.set(b.id, a).catch(e => console.warn('introduction', e?.code ?? e));
      await app.store.core.editTitle(b.id, { tp: a.subjects.join(',') || 'x' }); findCover(b).catch(() => {}); await later(300); }
  } finally { busy = false; }
  if (needsCare().length) care(60000);
}
/** A front cover from Open Library, a free public catalogue, only when title and author are the same. Otherwise somebody photographs it. */
async function findCover(b) {
  if (await app.store.about.cover(b.id)) return true; const { plain } = await import('../core/norm.js'), same = (x, y) => plain(x) === plain(y);
  const r = await fetch('https://openlibrary.org/search.json?' + new URLSearchParams({ title: b.t, ...(b.a ? { author: b.a } : {}), limit: 5, fields: 'title,author_name,cover_i' })); if (!r.ok) return false;
  const hit = (await r.json()).docs?.find(d => d.cover_i && same(d.title, b.t) && (!b.a || d.author_name?.some(a => same(a, b.a)))); if (!hit) return false;
  const p = await fetch(`https://covers.openlibrary.org/b/id/${hit.cover_i}-L.jpg`); if (!p.ok) return false; await saveCover(b.id, await p.blob()); return true;
}
/** Any picture of a front cover -> small enough to keep. */
export async function saveCover(id, blob) {
  const { small } = await import('../capture/read.js'), i = await createImageBitmap(blob), k = Math.min(1, 480 / i.height), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
  await app.store.about.setCover(id, { d: new Uint8Array(await (await small(c)).arrayBuffer()), w: c.width, h: c.height });
}
