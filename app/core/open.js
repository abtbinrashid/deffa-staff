// The shop's real list, open to anyone with the address, until the private database is connected.
// The list and the spine pictures are plain files (data/, made by tools/export-open.mjs). What somebody changes stays in their own browser.
import { Memory, createDemoStore } from './store.demo.js';

const done = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function shelf() { try { const r = indexedDB.open('deffa-open', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs'); return await done(r); } catch { return null; } }

export async function createOpenStore({ role = 'owner' } = {}) {
  const [lib, db] = await Promise.all([fetch('data/library.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('library'); return r.json(); }), shelf()]);
  const memory = new Memory(), v = lib.made + '|'; for (const [p, d] of lib.docs) memory.docs.set(p, d);
  memory.members = new Map([['u-owner', { name: 'ضفة', email: '', role: 'owner', at: lib.at }]]);
  if (db) {
    try { const s = db.transaction('docs').objectStore('docs'), [keys, all] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]); keys.forEach((k, i) => { if (k.startsWith(v)) memory.docs.set(k.slice(v.length), all[i]); }); } catch { /* the plain list still opens */ }
    memory.keep = puts => { try { const s = db.transaction('docs', 'readwrite').objectStore('docs'); for (const [p, d] of puts) s.put(d, v + p); } catch { /* full or private window */ } };
  }
  for (const u of lib.spines?.files ?? []) new Image().src = u; // on their way while the rest of the page starts
  const store = createDemoStore({ memory, role, books: false, picture: async id => { const r = await fetch(`data/pics/${encodeURIComponent(id)}.webp`); return r.ok ? new Uint8Array(await r.arrayBuffer()) : null; } });
  return Object.assign(store, { made: lib.made, done: lib.done ?? [], spines: lib.spines }); // the moves already made when the list was written
}
