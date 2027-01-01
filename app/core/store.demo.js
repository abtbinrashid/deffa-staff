// The whole store in memory with invented books: for building screens and for trying the app without a server.
// Same interface as store.js. Extra: store.demo.as('staff'|'owner'|'waiting'|'out'), store.demo.offline(true).
import { Engine, actions, Refused } from './engine.js';
import { commit } from './commit.js';
import { newId, AI_A_DAY } from './model.js';
import { saleLine } from './wire.js';
import { aboutStore } from './about.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
/** A small stand-in for the database: whole documents, one writer at a time. */
export class Memory {
  constructor() { this.docs = new Map(); this.lock = Promise.resolve(); this.listeners = new Set(); this.down = false; this.delay = 0; }
  transaction(by, f) {
    const p = this.lock.then(async () => {
      if (this.delay) await wait(this.delay); if (this.down) throw Object.assign(new Error('offline'), { offline: true });
      const puts = [], out = await f({ get: async p => structuredClone(this.docs.get(p) ?? null), set: (p, d) => puts.push([p, structuredClone({ ...d, by, at: Date.now() })]) });
      for (const [p, d] of puts) this.docs.set(p, d); this.keep?.(puts);
      for (const cb of this.listeners) cb(puts.filter(([p]) => !/^(log|pics|sales|about|covers)\//.test(p)));
      return out;
    });
    this.lock = p.catch(() => {}); return p;
  }
}

export function createDemoStore({ memory = new Memory(), delay = 0, books = true, role = 'out', picture = null } = {}) {
  memory.delay = delay; let me = null, subs = new Set(), state = 'out';
  if (!memory.members) memory.members = new Map([['u-owner', { name: 'نورة', email: 'owner@example.test', role: 'owner', at: Date.now() - 9e8 }], ['u-staff', { name: 'سالم', email: 'staff@example.test', role: 'staff', at: Date.now() - 5e8 }], ['u-wait', { name: 'هدى', email: 'waiting@example.test', role: 'waiting', at: Date.now() - 3e6 }]]);
  if (books && !memory.docs.size) seed(memory);
  const E = new Engine({ commit: (e, book) => memory.transaction(me.uid, tx => commit(tx, e, book, me.name)), pic: async id => memory.docs.get('pics/' + id)?.d ?? await picture?.(id) ?? null });
  memory.listeners.add(list => { if (E.ready) E.absorb(structuredClone(list)); });
  const tell = () => { for (const cb of subs) cb({ state, me: me && { ...me } }); };
  const enter = uid => {
    E.dropPics(); E.reset(); const m = uid && memory.members.get(uid); me = m ? { uid, name: m.name, email: m.email, role: m.role, verified: true, asked: true } : null; state = me ? me.role : 'out';
    if (['staff', 'owner'].includes(state)) { E.me = me; for (const [p, d] of memory.docs) if (!/^(log|pics|sales|about|covers)\//.test(p)) E.book.absorb(p, structuredClone(d)); E.ready = true; E.refresh(); }
    E.snap = null; tell();
  };
  const owner = () => { if (me?.role !== 'owner') throw new Refused('not-allowed'); };
  const ring = () => { const w = [...memory.members].filter(([, m]) => m.role === 'waiting').map(([uid, m]) => ({ uid, ...m })); for (const cb of memory.doors ?? []) cb(w); };
  const setRole = async (uid, r) => { owner(); const m = memory.members.get(uid); if (!m) throw new Refused('gone'); if (uid === me.uid) throw new Refused('not-yourself'); if (!['staff', 'owner', 'refused', 'removed'].includes(r)) throw new Refused('bad-role'); if (r === 'owner' && !['staff', 'owner'].includes(m.role)) throw new Refused('denied'); m.role = r; ring(); };
  const by = email => [...memory.members].find(([, m]) => m.email === String(email).trim().toLowerCase())?.[0];
  let gate = { open: true };
  const store = { ...actions(E), kind: 'demo',
    auth: {
      onChange(cb) { subs.add(cb); cb({ state, me: me && { ...me } }); return () => subs.delete(cb); },
      async signUp({ name, email, password }) { await wait(delay); if (!/^\S+@\S+\.\S+$/.test(email)) throw new Refused('bad-email'); if (String(password).length < 10) throw new Refused('weak-password'); if (!gate.open) throw new Refused('sign-up-closed'); if (by(email)) throw new Refused('exists'); const uid = 'u-' + newId(6); memory.members.set(uid, { name: String(name).slice(0, 60), email: email.trim().toLowerCase(), role: 'waiting', at: Date.now() }); ring(); enter(uid); },
      async signIn(email, password) { await wait(delay); if (!password) throw new Refused('sign-in-failed'); enter(by(email) ?? (/^new/i.test(email) ? 'u-wait' : 'u-owner')); },
      async reset() { await wait(delay); }, async signOut() { enter(null); },
      check: 'link', async resend() {}, async recheck() { tell(); return true; }, rememberDevice() {},
    },
    members: {
      async list() { owner(); return [...memory.members].map(([uid, m]) => ({ uid, ...m })).sort((a, b) => (a.role !== 'waiting') - (b.role !== 'waiting') || b.at - a.at); },
      waiting(cb) { if (me?.role !== 'owner') return () => {}; const d = memory.doors ??= new Set(); d.add(cb); ring(); return () => d.delete(cb); },
      approve: uid => setRole(uid, 'staff'), refuse: uid => setRole(uid, 'refused'), remove: uid => setRole(uid, 'removed'), setRole,
      async handOver(uid) { const mine = me.uid; await setRole(uid, 'owner'); memory.members.get(mine).role = 'staff'; enter(mine); },
      async forget(uid) { owner(); if (!['refused', 'removed'].includes(memory.members.get(uid)?.role)) throw new Refused('denied'); memory.members.delete(uid); },
      async signups(set) { owner(); if (set) gate = { open: !!set.open }; return { ...gate }; },
    },
    async log({ limit = 50 } = {}) { return [...memory.docs].filter(([p]) => p.startsWith('log/')).map(([p, d]) => ({ id: p.slice(4), ...d })).sort((a, b) => b.at - a.at).slice(0, limit); },
    async sales(day) { return (memory.docs.get('sales/' + day)?.l ?? []).map(saleLine); },
    async lastSales() { const M = new Map(); for (const [p, d] of memory.docs) if (p.startsWith('sales/')) for (const l of d.l.map(saleLine)) M.set(l.titleId, Math.max(l.at, M.get(l.titleId) ?? 0)); return M; },
    helper: { n: 0, full: false, async left() { return { most: AI_A_DAY, full: this.full || this.n >= AI_A_DAY, left: this.full ? 0 : AI_A_DAY - this.n }; }, async take() { if (this.full || this.n >= AI_A_DAY) throw new Refused('quota'); this.n++; }, async stop() { this.full = true; } },
    about: aboutStore({ get: async p => memory.docs.get(p) ?? null, set: async puts => { for (const [p, d] of puts) memory.docs.set(p, { ...d }); } }),
    async forgetDevice() { enter(null); }, close() {},
    demo: { as: r => enter({ owner: 'u-owner', staff: 'u-staff', waiting: 'u-wait' }[r] ?? null), offline(v) { memory.down = v; if (!v) E.drain(); }, memory, engine: E },
  };
  if (role && role !== 'out') store.demo.as(role);
  return store;
}
export const createStore = createDemoStore;

// -------- invented books. None of these titles or people exist.
import { run, applyPatch, emptyState } from './model.js';
import { Book } from './wire.js';
import { cmp, key } from './norm.js';
import { LAYOUT, DISPLAY } from './layout.js';
const THINGS = 'أمطار|القافلة|بيت الطين|حارس المنارة|دفاتر البحر|الزيتونة الأخيرة|رسائل إلى نجمة|سوق الورق|شتاء المدينة|صانع المرايا|ضوء النافذة|طريق النخيل|ظل الغيمة|عاصمة الملح|غرفة الخرائط|الفنار القديم|قهوة الصباح|كتاب الرمال الهادئة|لغة الطيور البعيدة|مدينة الأبواب'.split('|');
const TAILS = ['', ' في الجنوب', ' قبل الفجر', ' والعودة', ' حكاية جد', ' دليل المبتدئ'];
const PEOPLE = 'سلمان الوردي|هند القمري|راشد البيدر|ليان السحاب|مازن الفنار|ريم الياقوت|ناصر الدلة|جود المرجان|تركي النسيم|عبير الساحل'.split('|');
const PUBS = ['دار الغيمة', 'دار المنارة', 'بيت الورق', ''];
function seed(mem) {
  const ctx = { now: Date.now() - 864e5, day: '2026-01-01', who: 'نورة' }, B = new Book(); let S = emptyState(), k = 0, seedN = 7;
  const rnd = n => (seedN = (seedN * 1103515245 + 12345) % 2147483648) % n, id = p => p + String(++k).padStart(5, '0'), go = (op, a) => { const r = run(S, op, a, ctx); S = applyPatch(S, r.patch); return r.out; };
  go('setShop', { name: 'مكتبة التجربة' });
  [...LAYOUT, ...DISPLAY].forEach(x => go('addShelf', x));
  const list = THINGS.flatMap((t, i) => TAILS.map((x, j) => ({ title: t + x, author: PEOPLE[(i + j * 3) % PEOPLE.length], pub: PUBS[(i * 3 + j) % 4], n: 1 + (rnd(5) === 0 ? 3 : rnd(3)), price: 25 + rnd(12) * 5, c: '#' + ['7a2e2a', '2f4a3f', '1f3350', 'c9a25a', 'e7dfcf', '4b2a4d', '8a5a2b', '2b2b2b'][rnd(8)], w: 1.2 + rnd(24) / 10, h: 19 + rnd(60) / 10 })));
  [1, 2, 3].forEach(s => { const mine = list.filter((_, i) => i % 3 === s - 1).sort((a, b) => cmp(key(a.title), key(b.title))), rows = 4; for (let r = 1; r <= rows; r++) go('checkRow', { shelf: s, row: r, items: mine.slice((r - 1) * 10, r * 10).map(x => ({ ...x, iid: id('b'), tid: id('t') })) }); });
  // a few things to do: two books out of place, one unreadable, one missing, one archived, requests, a filmed row
  const at = (r, i) => S.rows[r][i].id;
  go('move', { ids: [at('1-1', 2)], shelf: '1', row: 3, after: at('1-3', 4) }); go('move', { ids: [at('2-4', 1)], shelf: '2', row: 1, after: at('2-1', 0) });
  go('addBook', { iid: id('b'), tid: id('t'), title: 'عنوان باهت بخط أحمر', author: '', unclear: true, shelf: '3', row: 2, after: at('3-2', 3) });
  go('markMissing', { id: at('2-2', 5) }); go('archive', { ids: [at('3-4', 9)], why: 'نسخة تالفة' });
  go('addRequest', { id: id('r'), title: 'خرائط الضباب', author: 'ليان السحاب', who: 'عميل', how: '0500000000' }); go('addRequest', { id: id('r'), title: 'سوق الورق', how: 'reader@example.test' });
  go('saveJob', { id: id('j'), shelf: '4', row: 1, items: [{ t: 'أبواب المطر', a: 'هند القمري', n: 1, sure: .95 }, { t: 'أجراس الوادي', a: 'مازن الفنار', n: 2, sure: .9 }, { t: 'بحيرة الـ...', a: '', n: 1, sure: .35 }] });
  const tid = (r, i) => S.rows[r][i].t; [['1-2', 3, 12, 1], ['2-1', 6, 40, 3], ['3-3', 1, 6]].forEach(([r, i, n, cartons]) => go('setStock', { id: tid(r, i), n, cartons })); // the warehouse
  const patch = { rows: Object.fromEntries(Object.entries(S.rows).map(([q, v]) => [q, [[], v]])), checked: S.checked, titles: Object.fromEntries([...S.titles].map(([q, v]) => [q, [null, v]])), shop: [null, S.shop], docs: Object.fromEntries(['archive', 'missing', 'requests', 'jobs', 'warehouse'].flatMap(c => [...S[c]].map(([q, v]) => [c + '/' + q, [null, v]]))) };
  for (const [p, d] of B.write(patch)) mem.docs.set(p, { ...d, rev: 1, by: 'u-owner', at: Date.now() });
}
