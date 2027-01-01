// The real store: Firebase Auth and Firestore behind the interface in PLAN.md. All rules are enforced by the server
// (rules/firestore.rules); nothing in this file protects the data, it only asks for it.
import { Engine, actions, Refused } from './engine.js';
import { commit } from './commit.js';
import { openLocal } from './local.js';
import { verifier, backHere } from './verify.js';
import { saleLine } from './wire.js';
import { aboutStore } from './about.js';
import { AI_A_DAY, aiDay } from './model.js';

const LIVE = ['rows', 'titles', 'archive', 'missing', 'requests', 'arrivals', 'warehouse', 'learn'], OVERLAP = 120000;
const AUTH = { 'auth/invalid-action-code': 'old-link', 'auth/expired-action-code': 'old-link', 'auth/invalid-credential': 'sign-in-failed', 'auth/wrong-password': 'sign-in-failed', 'auth/user-not-found': 'no-account', 'auth/invalid-login-credentials': 'sign-in-failed', 'auth/user-disabled': 'sign-in-failed', 'auth/email-already-in-use': 'exists', 'auth/invalid-email': 'bad-email', 'auth/missing-email': 'bad-email', 'auth/weak-password': 'weak-password', 'auth/missing-password': 'sign-in-failed', 'auth/password-does-not-meet-requirements': 'weak-password', 'auth/too-many-requests': 'many', 'auth/quota-exceeded': 'many', 'auth/network-request-failed': 'offline', 'auth/admin-restricted-operation': 'sign-up-closed', 'auth/operation-not-allowed': 'sign-up-closed', 'auth/requires-recent-login': 'sign-in-failed' };
const DENIED = c => c === 'permission-denied' || c === 'unauthenticated';
const tr = async p => { try { return await p; } catch (e) { if (e instanceof Refused) throw e; if (AUTH[e?.code]) throw new Refused(AUTH[e.code]); if (DENIED(e?.code)) throw new Refused('denied'); if (e?.code === 'unavailable') throw new Refused('offline'); console.warn(e?.code ?? e?.name); throw new Refused('failed'); } };
const ms = d => { const { at, ...x } = d; return { ...x, at: at?.toMillis?.() ?? 0 }; };

export function createStore({ config, emulator, name } = {}) {
  const fb = config?.firebase ?? config; if (!fb?.projectId) throw new Error('no Firebase configuration');
  const verify = verifier(config.verify);
  let A, F, app, auth, db, local = null, member = null, off = [], doors = new Set(), user = null, state = null, remember = true, subs = new Set(), reads = 0, round = 0;

  const E = new Engine({
    async commit(e, book) {
      if (globalThis.navigator?.onLine === false) throw Object.assign(new Error('offline'), { offline: true });
      try { await loadDb(); } catch { throw Object.assign(new Error('offline'), { offline: true }); }
      const once = () => F.runTransaction(db, t => commit({
        get: async p => { reads++; const s = await t.get(F.doc(db, p)); return s.exists() ? ms(s.data()) : null; },
        set: (p, d) => t.set(F.doc(db, p), { ...d, ...(d.d ? { d: F.Bytes.fromUint8Array(d.d) } : {}), by: user.uid, at: F.serverTimestamp() }),
      }, e, book, E.me.name));
      try {
        // When a colleague saved the same shelf a moment earlier the rules refuse our version number: read again and retry.
        for (let i = 0; ; i++) try { return await once(); } catch (x) { if (!DENIED(x?.code) || i === 5 || !E.me) throw x; await new Promise(r => setTimeout(r, 60 * (i + 1) * (1 + Math.random()))); }
      } catch (x) {
        if (x instanceof Refused) throw x;
        if (DENIED(x?.code)) throw Object.assign(new Refused('denied'), { denied: true });
        if (['invalid-argument', 'out-of-range', 'not-found'].includes(x?.code)) throw new Refused('failed');
        throw Object.assign(new Error(x?.code ?? 'offline'), { offline: true }); // no network, busy, or today's free quota is used up: kept and tried again
      }
    },
    async pic(id) { await loadDb(); reads++; const s = await F.getDoc(F.doc(db, 'pics/' + id)); return s.exists() ? s.data().d.toUint8Array() : null; },
    denied: () => checkMe(),
  });

  const tell = () => { if (state) for (const cb of subs) cb({ state, me: E.meNow }); };
  const set = (s, me) => { const n = JSON.stringify([s, me]); if (n === set.last) return; set.last = n; state = s; E.meNow = me; tell(); };
  const stop = () => { off.forEach(f => f()); off = []; for (const f of [...doors]) f(); };

  // The copy on this computer keeps its own people and books, but the free Gemini answers from the library's project: a second connection, for questions only.
  let asker = null; const aiApp = async () => { const r = config.reader; if (!emulator || !r.firebase) return app; return asker ??= (async () => { const x = A.initializeApp(r.firebase, 'ask-' + (name ?? 'here')), C = await import('../vendor/appcheck.js'); globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = r.pass; C.initializeAppCheck(x, { provider: new C.ReCaptchaV3Provider('local'), isTokenAutoRefreshEnabled: false }); return x; })(); };
  const ready = (async () => {
    A = await import('../vendor/auth.js'); app = A.initializeApp(fb, name);
    if (config.appCheck?.key && !emulator) { const C = await import('../vendor/appcheck.js'); C.initializeAppCheck(app, { provider: config.appCheck.enterprise ? new C.ReCaptchaEnterpriseProvider(config.appCheck.key) : new C.ReCaptchaV3Provider(config.appCheck.key), isTokenAutoRefreshEnabled: true }); }
    const kept = typeof indexedDB === 'undefined' ? [A.inMemoryPersistence] : [A.indexedDBLocalPersistence, A.browserSessionPersistence, A.inMemoryPersistence];
    auth = A.initializeAuth(app, { persistence: kept }); auth.languageCode = globalThis.document?.documentElement.lang === 'en' ? 'en' : 'ar'; // the mails and Google's page
    if (emulator) A.connectAuthEmulator(auth, `http://${emulator.host ?? '127.0.0.1'}:${emulator.auth}`, { disableWarnings: true });
    A.onAuthStateChanged(auth, u => { enter(u); });
  })();
  ready.catch(e => console.error('Firebase did not start', e?.message));

  async function loadDb() {
    if (db) return; F = await import('../vendor/firestore.js');
    db ??= F.initializeFirestore(app, { localCache: F.memoryLocalCache(), ignoreUndefinedProperties: true });
    if (emulator && !loadDb.done) { loadDb.done = true; F.connectFirestoreEmulator(db, emulator.host ?? '127.0.0.1', emulator.firestore); }
  }
  const forget = async () => { stop(); member?.(); member = null; E.reset(); E.dropPics(); E.local = null; const l = local; local = null; await l?.destroy(); about.forget(); };

  async function enter(u) {
    const me = ++round; user = u; arrive.tried = null; stop(); member?.(); member = null;
    if (!u) { local ??= await openLocal(fb.projectId); await forget(); if (me === round) set('out', null); return; }
    E.reset(); if (remember) { local = await openLocal(fb.projectId); if (me !== round) return; }
    const old = await local?.load(u.uid).catch(() => null); if (me !== round) return;
    if (old && ['staff', 'owner'].includes(old.me.role)) { open(old.me, old); set(old.me.role, old.me); }
    for (;;) { try { await loadDb(); break; } catch { if (E.ready) E.setSync('offline'); await new Promise(r => setTimeout(r, 5000)); } if (me !== round) return; } if (me !== round) return;
    reads++;
    member = F.onSnapshot(F.doc(db, 'members/' + u.uid), { includeMetadataChanges: true }, s => { if (me === round && !s.metadata.fromCache && !s.metadata.hasPendingWrites) known(s.exists() ? s.data() : null, u); }, e => { if (me === round && DENIED(e.code)) shut('removed'); });
  }
  /** Not (or no longer) allowed: nothing stays on this device. */
  async function shut(s, m) { stop(); E.reset(); E.dropPics(); E.local = null; E.snap = null; const l = local; if (l) await l.wipe(); set(s, m ?? E.meNow ?? null); }
  function known(m, u) {
    const me = { uid: u.uid, name: m?.name ?? u.displayName ?? '', email: u.email, role: m?.role ?? 'waiting', verified: !!m || u.emailVerified, asked: !!m, ...(!m && E.meNow?.uid === u.uid && E.meNow.closed ? { closed: true } : {}) };
    if (!['staff', 'owner'].includes(me.role)) { shut(['removed', 'refused'].includes(me.role) ? me.role : 'waiting', me); if (m) arrive.tried = null; else if (u.emailVerified && arrive.tried !== u.uid) arrive(u); return; }
    if (!off.length) listen(me); else E.me = me;
    local?.saveMe(me); E.snap = null; set(me.role, me);
  }
  /** First visit with a checked address: an owner named in the database comes in as owner, everybody else as a request. */
  function arrive(u) {
    arrive.tried = u.uid; // once: a refusal is final until the page is opened again or the person presses the button
    return arrive.now ??= (async () => {
      await loadDb(); await u.getIdToken(true); const mail = u.email.toLowerCase(), name = (u.displayName ?? '').trim().slice(0, 60) || mail.split('@')[0].slice(0, 60);
      const come = (role, slot) => { const b = F.writeBatch(db), at = F.serverTimestamp(); b.set(F.doc(db, 'members/' + u.uid), { name, email: mail, role, at }); b.set(F.doc(db, 'asked/' + mail), { uid: u.uid, at }); if (slot) b.update(F.doc(db, 'access/' + slot), { claimed: u.uid }); return b.commit(); };
      const claim = slot => come('owner', slot).then(() => true, e => { if (DENIED(e?.code) || e?.code === 'not-found') return false; throw e; });
      if (!await claim('owner') && !await claim('owner2') && !await claim('owner3')) { await come('waiting').catch(x => { if (!DENIED(x?.code)) throw x; if (user?.uid === u.uid && E.meNow?.role === 'waiting' && !E.meNow.asked) set('waiting', { ...E.meNow, closed: true }); }); }
    })().catch(e => console.warn(e?.code ?? e?.name)).finally(() => { arrive.now = null; });
  }
  async function checkMe() { try { await loadDb(); reads++; const s = await F.getDoc(F.doc(db, 'members/' + user.uid)); known(s.exists() ? s.data() : null, user); } catch (e) { if (DENIED(e?.code)) shut('removed'); } }

  function open(me, old) {
    E.me = me; E.local = local; for (const [p, d] of old.docs) E.book.absorb(p, d);
    E.queue = old.queue; E.sync = old.queue.length ? 'saving' : 'saved'; E.ready = true; E.refresh();
  }
  /** Live lists. With a copy on the device only what changed since is read; without one, everything once. */
  function listen(me) {
    if (!E.ready) { E.me = me; E.local = local; } else E.me = me;
    const waiting = new Set(['shop', 'jobs', ...LIVE]), turn = round;
    const got = (c, list, s) => { if (turn !== round) return;
      E.absorb(list); if (list.length) local?.saveDocs(list);
      if (!s.metadata.fromCache && waiting.delete(c) && !waiting.size) { E.ready = true; E.snap = null; E.refresh(); E.drain(); }
      if (!s.metadata.fromCache && E.sync === 'offline') { E.setSync(E.queue.length ? 'saving' : 'saved'); E.drain(); } };
    const bad = e => { if (turn === round && DENIED(e.code)) checkMe(); };
    const have = c => { let t = 0, any = false; for (const [p, d] of E.book.docs) if (p.startsWith(c + '/')) { any = true; t = Math.max(t, d.at ?? 0); } return any && t ? F.Timestamp.fromMillis(t - OVERLAP) : null; };
    const fresh = !E.ready;
    off.push(F.onSnapshot(F.doc(db, 'shop/main'), { includeMetadataChanges: true }, s => { if (!s.metadata.fromCache) reads++; got('shop', s.exists() ? [['shop/main', ms(s.data())]] : [], s); }, bad));
    for (const c of [...LIVE, 'jobs']) {
      const since = fresh ? null : have(c), C = F.collection(db, c), q = since ? F.query(C, F.where('at', '>', since)) : c === 'jobs' ? F.query(C, F.where('gone', '==', false)) : C;
      off.push(F.onSnapshot(q, { includeMetadataChanges: true }, s => { const ch = s.docChanges(); if (!s.metadata.fromCache) reads += ch.length || (waiting.has(c) ? 1 : 0); got(c, ch.flatMap(x => { const d = ms(x.doc.data()), p = c + '/' + x.doc.id; return x.type !== 'removed' ? [[p, d]] : c === 'jobs' ? [[p, { ...d, gone: true, rev: d.rev + 1 }]] : []; }), s); }, bad));
    }
  }
  globalThis.addEventListener?.('online', () => E.drain()); globalThis.addEventListener?.('offline', () => { if (E.ready) E.setSync('offline'); });

  const back = () => { if (state === 'waiting' && user && !user.emailVerified && globalThis.document?.visibilityState !== 'hidden') verify.check(A, user).then(ok => ok && arrive(user), () => {}); };
  globalThis.document?.addEventListener('visibilitychange', back); globalThis.addEventListener?.('focus', back);

  const mail = v => String(v ?? '').trim().toLowerCase(), owner = () => { if (E.me?.role !== 'owner') throw new Refused('denied'); };
  const setRole = (uid, role) => tr((async () => { owner(); await loadDb(); if (uid === user.uid) throw new Refused('not-yourself'); await F.updateDoc(F.doc(db, 'members/' + uid), { role, roleAt: F.serverTimestamp(), roleBy: user.uid }); })());
  const person = d => ({ uid: d.id, ...ms(d.data()) }), waitingQ = () => F.query(F.collection(db, 'members'), F.where('role', '==', 'waiting'), F.limit(100));

  /** Introductions and covers: plain documents, stamped with who and when. */
  const about = aboutStore({
    get: path => tr((async () => { await loadDb(); reads++; const s = await F.getDoc(F.doc(db, path)); if (!s.exists()) return null; const d = s.data(); return d.d ? { ...d, d: d.d.toUint8Array() } : d; })()),
    set: puts => tr((async () => { await loadDb(); const b = F.writeBatch(db); for (const [p, d] of puts) b.set(F.doc(db, p), { ...d, ...(d.d ? { d: F.Bytes.fromUint8Array(d.d) } : {}), by: user.uid, at: F.serverTimestamp() }); await b.commit(); })()),
  }, () => local);

  return { ...actions(E), kind: 'firebase',
    auth: {
      onChange(cb) { subs.add(cb); if (state) cb({ state, me: E.meNow }); return () => subs.delete(cb); },
      /** Makes the sign-in and sends the mail. The request reaches the owner by itself once the address is checked. */
      signUp: ({ name, email, password }) => tr((async () => {
        await ready; if (!/^\S+@\S+\.\S+$/.test(mail(email))) throw new Refused('bad-email'); if (String(password ?? '').length < 10) throw new Refused('weak-password');
        const { user: u } = await A.createUserWithEmailAndPassword(auth, mail(email), password);
        await A.updateProfile(u, { displayName: String(name ?? '').trim().slice(0, 60) }).catch(() => {}); await verify.send(A, u).catch(() => {});
      })()),
      signIn: (email, password) => tr((async () => { await ready; await A.signInWithEmailAndPassword(auth, mail(email), password); })()),
      // the answer is the same whether or not the address has an account
      reset: email => tr((async () => { await ready; await A.sendPasswordResetEmail(auth, mail(email), backHere()); })()),
      /** The links in our mails lead back to our own page: confirm an address, or choose a new password. */
      confirm: code => tr((async () => { await ready; await A.applyActionCode(auth, code); await auth.authStateReady(); if (auth.currentUser) { await auth.currentUser.reload(); if (auth.currentUser.emailVerified && user) await arrive(user); } })()),
      resetFor: code => tr((async () => { await ready; return A.verifyPasswordResetCode(auth, code); })()),
      renew: (code, password) => tr((async () => { await ready; await A.confirmPasswordReset(auth, code, password); })()),
      signOut: () => tr((async () => { await ready; await forget(); await A.signOut(auth); })()),
      check: verify.kind, // 'link' or 'code': what the screen asks for
      resend: () => tr(verify.send(A, user)),
      /** Has the address been checked? With a code: recheck('123456'). When it has, the request goes out. */
      recheck: code => tr((async () => { const ok = await verify.check(A, user, code); if (ok) { await arrive(user); await checkMe(); } return ok; })()),
      async rememberDevice(v) { remember = !!v; await ready; await A.setPersistence(auth, v && typeof indexedDB !== 'undefined' ? A.indexedDBLocalPersistence : typeof sessionStorage !== 'undefined' ? A.browserSessionPersistence : A.inMemoryPersistence); },
    },
    members: {
      list: () => tr((async () => { owner(); await loadDb(); const [k, w] = await Promise.all([F.getDocs(F.query(F.collection(db, 'members'), F.where('role', 'in', ['owner', 'staff', 'refused', 'removed']), F.limit(200))), F.getDocs(waitingQ())]); reads += k.size + w.size; return [...w.docs.map(person).sort((a, b) => a.at - b.at), ...k.docs.map(person).sort((a, b) => b.at - a.at)]; })()),
      /** The people who want to come in, now and whenever somebody new asks. Owner only. -> stop() */
      waiting(cb) {
        if (E.me?.role !== 'owner') return () => {}; let f = null, gone = false; const turn = round, end = () => { gone = true; f?.(); doors.delete(end); }; doors.add(end);
        loadDb().then(() => { if (!gone && turn === round) f = F.onSnapshot(waitingQ(), s => { if (!s.metadata.fromCache) reads += s.docChanges().length; cb(s.docs.map(person).sort((a, b) => a.at - b.at)); }, () => {}); }).catch(() => {}); return end;
      },
      approve: uid => setRole(uid, 'staff'), refuse: uid => setRole(uid, 'refused'), remove: uid => setRole(uid, 'removed'), setRole,
      /** Make somebody else the owner and become staff yourself, in one step. */
      handOver: uid => tr((async () => { owner(); await loadDb(); if (uid === user.uid) throw new Refused('not-yourself'); const b = F.writeBatch(db), r = { roleAt: F.serverTimestamp(), roleBy: user.uid }; b.update(F.doc(db, 'members/' + uid), { role: 'owner', ...r }); b.update(F.doc(db, 'members/' + user.uid), { role: 'staff', heir: uid, ...r }); await b.commit(); })()),
      /** Refused or stopped by mistake, and they need to ask again with a new account. */
      forget: uid => tr((async () => { owner(); await loadDb(); const m = await F.getDoc(F.doc(db, 'members/' + uid)), b = F.writeBatch(db); if (!m.exists()) throw new Refused('gone'); b.delete(F.doc(db, 'members/' + uid)); b.delete(F.doc(db, 'asked/' + m.data().email)); await b.commit(); })()),
      signups: v => tr((async () => { owner(); await loadDb(); const r = F.doc(db, 'gate/main'), s = await F.getDoc(r), open = v?.open ?? (s.exists() && s.data().open); if (v) await F.setDoc(r, { open: !!open, by: user.uid, at: F.serverTimestamp() }); return { open: !!open }; })()),
    },
    log: ({ limit = 50 } = {}) => tr((async () => { await loadDb(); const s = await F.getDocs(F.query(F.collection(db, 'log'), F.orderBy('at', 'desc'), F.limit(Math.min(limit, 200)))); reads += s.size; return s.docs.map(d => ({ id: d.id, ...ms(d.data()) })); })()),
    sales: day => tr((async () => { await loadDb(); reads++; const s = await F.getDoc(F.doc(db, 'sales/' + day)); return s.exists() ? s.data().l.map(saleLine) : []; })()),
    /** Title -> when it was last sold, from the newest days with sales. Read only when room is needed. */
    lastSales: () => tr((async () => { await loadDb(); const s = await F.getDocs(F.query(F.collection(db, 'sales'), F.orderBy('at', 'desc'), F.limit(120))), M = new Map(); reads += s.size; for (const d of s.docs) for (const l of d.data().l.map(saleLine)) M.set(l.titleId, Math.max(l.at, M.get(l.titleId) ?? 0)); return M; })()),
    /** The count of free AI questions, shared by everybody. take() = one more, before asking; stop() = none any more today. */
    helper: {
      left: () => tr((async () => { await loadDb(); reads++; const s = await F.getDoc(F.doc(db, 'usage/' + aiDay())), d = s.exists() ? s.data() : { n: 0, full: false }; return { most: AI_A_DAY, full: d.full || d.n >= AI_A_DAY, left: d.full ? 0 : Math.max(0, AI_A_DAY - d.n) }; })()),
      take: () => tr((async () => { await loadDb(); await F.runTransaction(db, async t => { const r = F.doc(db, 'usage/' + aiDay()), s = await t.get(r), d = s.exists() ? s.data() : { n: 0, full: false }; if (d.full || d.n >= AI_A_DAY) throw new Refused('quota'); t.set(r, { n: d.n + 1, full: false, by: user.uid, at: F.serverTimestamp() }); }); })()),
      stop: () => tr((async () => { await loadDb(); await F.runTransaction(db, async t => { const r = F.doc(db, 'usage/' + aiDay()), s = await t.get(r); if (s.exists() && s.data().full) return; t.set(r, { n: s.exists() ? s.data().n : 0, full: true, by: user.uid, at: F.serverTimestamp() }); }); })()),
    },
    about,
    /** For screens that read pictures with Firebase AI Logic. */
    ai: async () => { if (!config.reader) return null; await ready; return { app: await aiApp(), mod: await import('../vendor/ai.js') }; },
    async forgetDevice() { await ready; await forget(); await A.signOut(auth); },
    get reads() { return reads; }, ready,
    async close() { stop(); member?.(); member = null; clearTimeout(E.again); round++; if (db) await F.terminate(db); if (app) await A.deleteApp(app); },
  };
}
