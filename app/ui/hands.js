// The librarian's hands: every button it can show or press for somebody, and how it points at one on a page that is still opening.
import { app, pref, calm } from './dom.js';
/** page + the words on the button. now: pressed for them, it only reads. run: done here. owner: only the owner has it. */
export const CONTROLS = {
  invite: { owner: 1, page: '#/more/people', label: w => [w.people.approve, w.people.door] }, allow: { owner: 1, page: '#/more/people', label: w => [w.people.approve] },
  excel_out: { page: '#/more/excel', label: w => [w.xl.out], now: 1 }, excel_in: { page: '#/more/excel', label: w => [w.xl.in] }, till: { page: '#/more/cashier', label: w => [w.cash.camScan] }, sales_in: { page: '#/more/cashier', label: w => [w.cash.in] },
  labels: { page: '#/more/labels', label: w => [w.lb.printNone] }, undo: { owner: 1, page: '#/more/history', label: w => [w.undo] }, sign_out: { page: '#/more', label: w => [w.signOut] }, scan: {},
  arabic: { run: () => app.setLang('ar') }, english: { run: () => app.setLang('en') }, voice_on: { run: () => pref('speak', true) }, voice_off: { run: () => pref('speak', false) },
};
let round = 0;
/** Waits for the page, then rings the first of these buttons until it is pressed. */
export async function pointAt(labels, press) {
  const me = ++round, from = Date.now(); document.querySelectorAll('.spot').forEach(e => e.classList.remove('spot')); let e = null;
  while (!e && Date.now() - from < 6000) { await new Promise(r => setTimeout(r, 120)); if (me !== round) return; const all = [...document.querySelectorAll('#main button, #main a, #main h2')].filter(x => x.offsetParent); for (const l of labels) if (e ??= all.find(x => x.textContent.trim() === l)) break; if (e?.disabled) break; if (labels.length > 1 && e?.textContent.trim() !== labels[0] && Date.now() - from < 1500) e = null; }
  if (!e || me !== round) return; if (e.tagName === 'H2') e = e.parentElement; e.scrollIntoView({ block: matchMedia('(max-width:899px)').matches ? 'start' : 'center', behavior: calm() ? 'auto' : 'smooth' }); e.classList.add('spot'); const off = () => e.classList.remove('spot'); e.addEventListener('click', off, { once: true }); setTimeout(off, 14000); if (press) e.click();
}
/** Wishes so plain that no AI is needed: the whole sentence is the wish, never a part of a longer question. */
const WISH = [[/^(ممكن |ابي |ابغى |أبي |أبغى |can you |please )*(ت?[أاض]?ضيف|أضف|اضف|add|i want to add)( لي| a| an)*( new)? ?(موظفة?|أمين(ة)?( مكتبة)?|امين(ه|ة)?( مكتب[هة])?|عامل|librarian|staff member|employee|staff)( جديد[ةه]?)?( for me)?$/i, { press: 'invite' }], [/^(نز[ّ]?ل|حم[ّ]?ل|download)( لي| the)? ?(ملف )?(ال)?(اكسل|إكسل|excel)$/i, { press: 'excel_out' }], [/^(رجع|ارجع|تراجع|undo)( عن)?( آخر| اخر| the last)?( تغيير| change)?$/i, { press: 'undo' }], [/^(حول|غير|خل)?.{0,14}(اللغة|language).{0,8}(انجليزي|إنجليزي|english)$/i, { press: 'english' }]];
const OPEN = /^(افتح|افتحي|ورني|وريني|وديني|روح|open|show me|go to)( لي| على| إلى| the)? /i, PAGE = [[/مستودع|warehouse/i, 'warehouse'], [/طلبات|customer requests/i, 'requests'], [/إعدادات|اعدادات|settings/i, 'settings'], [/^(ال)?(اكسل|إكسل|excel)$/i, 'excel'], [/كاشير|cashier/i, 'cashier'], [/باركود|ملصقات|barcodes?|labels/i, 'labels'], [/موظفين|الموظفون|staff/i, 'people'], [/أصناف|اصناف|categories|subjects/i, 'subjects'], [/مهام|tasks/i, 'work'], [/أرشيف|ارشيف|archive/i, 'archive'], [/مفقود|missing/i, 'missing'], [/تغييرات|history/i, 'history']];
export function plainWish(q, shelves = []) {
  q = q.trim().replace(/[؟?.!،]+$/, ''); const hit = WISH.find(([r]) => r.test(q)); if (hit) return { action: 'open', ...hit[1] }; if (!OPEN.test(q)) return null; const rest = q.replace(OPEN, '').replace(/^(صفحة|شاشة|page) /, '');
  const sec = /^(خزانة|خزانه|قسم|رف|bookcase|section) (.+)$/i.exec(rest); if (sec) { const p = s => s.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/(^| )ال/g, '$1').trim(), a = p(sec[2]), s = shelves.filter(x => String(x.label) === a || a.length > 2 && p(x.section ?? '').includes(a)); return s.length === 1 || s.length && new Set(s.map(x => x.section)).size === 1 ? { action: 'open', page: 'shelf', shelf: s[0].id } : null; }
  const pg = rest.split(' ').length < 4 && PAGE.find(([r]) => r.test(rest)); return pg ? { action: 'open', page: pg[1] } : null;
}
