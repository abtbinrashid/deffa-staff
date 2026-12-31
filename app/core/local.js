// The copy kept on this device, so the list opens at once and works without internet. Cleared on sign-out.
const NAME = 'deffa-staff', DAYS = 14 * 864e5, PICS = 400;
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = t => new Promise((ok, no) => { t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error); });

export async function openLocal(project) {
  if (typeof indexedDB === 'undefined') return null;
  const name = `${NAME}-${project}`; let db;
  try { const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of ['docs', 'meta', 'pics']) r.result.createObjectStore(s); }; db = await ask(r); } catch { return null; } // private window: works, just keeps nothing
  db.onversionchange = () => db.close();
  let last = Promise.resolve(), off = false;
  const write = (stores, f) => (last = last.then(async () => { if (off) return; const t = db.transaction(stores, 'readwrite'); f(...stores.map(s => t.objectStore(s))); await done(t); }).catch(() => {}));
  return {
    /** What was kept for this person, or null. Older than 14 days without a check by the server: thrown away. */
    async load(uid) {
      const t = db.transaction(['docs', 'meta']), D = t.objectStore('docs'), M = t.objectStore('meta');
      const [k, v, me, ok, q] = await Promise.all([ask(D.getAllKeys()), ask(D.getAll()), ask(M.get('me')), ask(M.get('ok')), ask(M.get('queue'))]);
      if (!me) return null;
      if (me.uid !== uid || !(ok > Date.now() - DAYS)) { await this.wipe(); return null; }
      return { me, docs: k.map((p, i) => [p, v[i]]), queue: q ?? [] };
    },
    saveMe: me => write(['meta'], M => { M.put(me, 'me'); M.put(Date.now(), 'ok'); }),
    saveDocs: list => list.length ? write(['docs'], D => { for (const [p, d] of list) D.put(d, p); }) : last,
    saveQueue: q => write(['meta'], M => M.put(q, 'queue')),
    async pic(id) { try { return (await ask(db.transaction('pics').objectStore('pics').get(id)))?.d ?? null; } catch { return null; } },
    savePic: (id, d) => write(['pics'], P => { P.put({ d, at: Date.now() }, id); if (Math.random() < .05) ask(P.count()).then(n => { if (n > PICS) { let k = n - PICS; const c = P.openKeyCursor(); c.onsuccess = () => { if (c.result && k-- > 0) { P.delete(c.result.primaryKey); c.result.continue(); } }; } }); }),
    wipe: () => write(['docs', 'meta', 'pics'], (...S) => S.forEach(s => s.clear())),
    /** Remove everything, for good. */
    async destroy() { await this.wipe(); off = true; db.close(); await new Promise(r => { const q = indexedDB.deleteDatabase(name); q.onsuccess = q.onerror = q.onblocked = r; }); },
  };
}
