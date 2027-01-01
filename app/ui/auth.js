// The door: sign in; make an account, which ends with "you are signed up" and leads back to signing in; a forgotten password; the mail that proves the address; waiting, refused, stopped.
// Patterns from 21st.dev, all MIT, drawn again in the shop's own look: "Sign In Split Screen" by felipemenezes098 (picture beside the form),
// "Magic Link and OTP Code Login" by DHxWhy (the envelope that opens).
import { app, W, h, fill, btn, icon, field, val, codeOf, toast } from './dom.js';
import { mark } from './mark.js';
const code = e => { const c = codeOf(e); return c === 'no-account' || W().err[c] ? c : navigator.onLine === false ? 'offline' : 'unknown'; };
let step = 'in', joining = false, kept = '', who = '', note = '', timer = null, again = 0;
const MAILS = { 'gmail.com': ['Gmail', 'https://mail.google.com/'], 'icloud.com': ['iCloud', 'https://www.icloud.com/mail'], 'outlook.com': ['Outlook', 'https://outlook.live.com/mail/'], 'hotmail.com': ['Outlook', 'https://outlook.live.com/mail/'] };

/** Oak shelves with plain books, no titles: one book is out of its place and goes back in when the person comes in. */
const SHELF = [[19.4, 'r3.2 s2.6 i2 a3.6 o2.4 r2.8 s3.4 k2 c3 i2.6 r2.2 a2.4 o3.2 s2.2 k2.8 r3 c2.4'], [39, 'k2.4 r3 c2.8 a2.2 s3.2 o2.6 i3 r2.4 ?3.4 c2.2 s2.8 k2.2 r3.2 o2.4 a2.8 i2.4'], [57.6, 's3 o2.4 r2.6 i3.2 k2.4 a2.6 c3 r2.2 s2.8 o3 i2.2 k3'], [75.5, 'c2.6 a3 r2.4 s2.2 k3.2 i2.4 o2.8 r3 a2.2 s3']];
function shelf(on) {
  return h('div', { class: 'gshelf' + (on ? ' home' : ''), 'aria-hidden': 'true' }, h('div', { class: 'gcase' }, SHELF.map(([y, l], j) => h('div', { class: 'grow', style: `top:${y - 15}%` }, l.split(' ').map((x, i) => h('i', { class: 'b-' + (x[0] === '?' ? 'me' : x[0]), style: `width:${(+x.slice(1) * 1.32).toFixed(2)}%;height:${74 + (i * 37 + j * 53) % 23}%` }))))));
}
const hello = w => { const t = new Date().getHours(); return t < 12 ? w.morning : w.evening; };

let key = ''; /** Somebody pressed a link in one of our mails. */
export async function fromMail(mode, code_) {
  const a = app.store.auth; key = code_;
  try { if (mode === 'resetPassword') { kept = await a.resetFor(key); step = 'renew'; } else { await a.confirm(key); step = 'confirmed'; } } catch (e) { step = code(e) === 'offline' ? 'in' : 'stale'; }
}

export function authScreen(root, state) {
  if (joining) return; // the account is just being made: no screen in between
  const w = W(), g = w.gate, a = app.store?.auth; clearInterval(timer); timer = null;
  const frame = (cls, home, ...k) => { const box = h('div', { class: 'gbox ' + cls }, k); fill(root, h('main', { class: 'gate' }, shelf(home), h('section', { class: 'gside' }, h('div', { class: 'ghead' }, mark(), h('button', { type: 'button', class: 'lang', lang: w.otherCode, onclick: () => app.setLang(w.otherCode) }, w.other)), box, h('p', { class: 'gfoot' }, app.config?.emulator ? [g.tryNote, ' ', h('a', { href: '/mailbox', target: '_blank', rel: 'noopener' }, g.tryMail)] : w.staffOnly)))); return box; };
  const out = () => btn(w.signOut, 'link', () => { step = 'in'; a.signOut(); }), seal = (name, cls = '') => h('div', { class: 'gseal ' + cls, 'aria-hidden': 'true' }, icon(name, 34));
  if (state === 'config') return frame('', false, h('h1', null, w.noConfig), h('p', null, w.noConfigHow));
  if (state === 'waiting' && app.me?.verified === false) return mailed();
  if (state === 'waiting' && app.me?.closed) return frame('', false, seal('x'), h('h1', { role: 'status' }, w.closedTitle), h('p', null, w.closedText), h('div', { class: 'glinks' }, out()));
  if (['waiting', 'refused', 'removed'].includes(state)) return frame('', false, seal(state === 'waiting' ? 'check' : 'x', state === 'waiting' ? 'good' : ''), h('h1', { role: 'status' }, w[{ waiting: 'waitTitle', refused: 'refusedTitle', removed: 'removedTitle' }[state]]), h('p', null, w[{ waiting: 'waitText', refused: 'refusedText', removed: 'removedText' }[state]]), h('div', { class: 'glinks' }, out()));

  function box1(m) { return app.config?.emulator ? [g.tryMail, '/mailbox'] : MAILS[m.split('@')[1]?.toLowerCase()]; } // where this person's mail is read
  /** The copy on this computer sends no real mail: say so, and lead straight to the link. */
  function trial(m) { return app.config?.emulator ? h('div', { class: 'gtrial' }, h('p', null, g.trial), h('a', { class: 'main tall', href: '/mailbox?to=' + encodeURIComponent(m.toLowerCase()) }, g.trialGo)) : ''; }
  /** The envelope. The page looks by itself whether the link was opened, so nobody has to press anything. */
  function mailed() {
    const mail = app.me.email || kept, way = box1(mail), looking = { busy: false }; if (!again) again = Date.now() + 30000;
    const look = async loud => { if (looking.busy) return; looking.busy = true; try { if (!await a.recheck() && loud) toast(w.notYet, { bad: 1 }); } catch (e) { if (loud) toast(w.err[code(e)], { bad: 1 }); } finally { looking.busy = false; } };
    const re = btn(w.resend, 'link', async () => { try { await a.resend(); again = Date.now() + 30000; count(); toast(w.resent); } catch (e) { toast(w.err[code(e)], { bad: 1 }); } }), label = re.lastChild;
    const count = () => { const s = Math.ceil((again - Date.now()) / 1000); re.disabled = s > 0; label.textContent = s > 0 ? g.resendIn(s) : w.resend; };
    const box = frame('gmail', false, h('div', { class: 'env', 'aria-hidden': 'true' }, h('i', { class: 'back' }), h('i', { class: 'paper' }, icon('check', 30)), h('i', { class: 'front' }), h('i', { class: 'flap' })), h('h1', { role: 'status' }, w.verifyTitle), h('p', null, g.sentTo, ' ', h('b', { dir: 'ltr' }, mail), '. ', g.openIt),
      trial(mail) || (way ? h('a', { class: 'main tall', href: way[1], target: '_blank', rel: 'noopener' }, g.openMail(way[0])) : ''), btn(w.verified, way ? 'sec tall' : 'main tall', () => look(true), 'check'), !app.config?.emulator && h('p', { class: 'gspam' }, g.spam), h('div', { class: 'glinks' }, re, out()));
    count(); let n = 0; timer = setInterval(() => { if (!box.isConnected) return clearInterval(timer); count(); if (++n % 5 === 0 && !document.hidden) look(); }, 1000);
    const back = () => { if (!box.isConnected) return document.removeEventListener('visibilitychange', back); if (!document.hidden) look(); }; document.addEventListener('visibilitychange', back);
  }

  const to = (x, m = '') => { step = x; note = m; authScreen(root, state); }, err = h('p', { class: 'err', role: 'alert' }, note); note = '';
  const mailField = () => field(w.email, { name: 'email', type: 'email', autocomplete: 'username', inputmode: 'email', autocapitalize: 'off', spellcheck: 'false', dir: 'ltr', value: kept, placeholder: 'name@mail.com' });
  const pass = (name, label, auto) => { const eye = h('button', { type: 'button', class: 'link eye', 'aria-pressed': 'false', onclick: () => { const i = eye.parentNode.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; eye.textContent = on ? w.hide : w.show; eye.setAttribute('aria-pressed', String(on)); i.focus(); } }, w.show); return h('div', { class: 'pw' }, field(label, { name, type: 'password', autocomplete: auto, dir: 'ltr' }), eye); };
  const isMail = v => /^\S+@\S+\.\S+$/.test(v);
  /** One form: what it asks, what must be right before sending, what it does. Only one press counts. */
  const form = (title, sub, body, text, busy, check, run, fail, links) => {
    const b = h('button', { class: 'main tall' }, h('span', null, text)), bar = on => root.querySelector('.gshelf')?.classList.toggle('home', on);
    const f = h('form', { novalidate: true, onsubmit: async e => { e.preventDefault(); if (b.disabled) return; err.textContent = ''; kept = f.elements.email ? val(f, 'email') : kept;
      const bad = check(f); if (bad) { err.textContent = bad[1]; return f.elements[bad[0]].focus(); }
      b.disabled = true; b.firstChild.textContent = busy; bar(true);
      try { await run(f); } catch (x) { bar(false); if (!fail?.(code(x))) err.textContent = w.err[code(x)]; } finally { b.disabled = false; b.firstChild.textContent = text; } } }, body, err, b);
    frame('s-' + step, false, h('h1', null, title), sub && h('p', { class: 'gsub' }, sub), f, links); const x = [...f.querySelectorAll('input:not([type=checkbox])')]; (x.find(i => !i.value) ?? x[0])?.focus({ preventScroll: true }); return f;
  };
  const other = (ask, text, go) => h('p', { class: 'gother' }, ask, ' ', btn(text, 'link', go));

  const said = (good, title, text) => frame('gmail', good, seal(good ? 'check' : 'x', good ? 'good' : ''), h('h1', { role: 'status' }, title), h('p', null, text), btn(g.goIn, 'main tall', () => to('in')));
  if (step === 'confirmed') return said(true, g.confTitle, g.confText);
  if (step === 'changed') return said(true, g.newDone, g.newDoneText);
  // no such account: said plainly, with the way to make one. The address is carried along.
  if (step === 'none') return frame('gmail', false, seal('people'), h('h1', { role: 'status' }, g.noneTitle), h('p', null, h('b', { dir: 'ltr' }, kept), ' ', g.noneText), btn(g.goUp, 'main tall', () => to('up')), btn(g.otherMail, 'sec tall', () => to('in')));
  if (step === 'stale') return said(false, g.staleTitle, g.staleText);
  if (step === 'renew') return form(g.renewTitle, kept, [pass('password', g.choose, 'new-password'), pass('again', g.twice, 'new-password')], w.save, w.saving,
    f => f.elements.password.value.length < 10 ? ['password', g.short] : f.elements.again.value !== f.elements.password.value ? ['again', g.differ] : null,
    async f => { await a.renew(key, f.elements.password.value); to('changed'); }, c => c === 'unknown' && (to('stale'), true), null);
  if (step === 'done') return frame('gmail', true, seal('check', 'good'), h('h1', { role: 'status' }, g.doneTitle), h('p', null, g.doneMail, ' ', h('b', { dir: 'ltr' }, kept), '. ', g.doneNext), trial(kept), btn(g.goIn, app.config?.emulator ? 'sec tall' : 'main tall', () => to('in')), !app.config?.emulator && box1(kept) && h('a', { class: 'sec tall', href: box1(kept)[1], target: '_blank', rel: 'noopener' }, g.openMail(box1(kept)[0])));
  if (step === 'up') {
    const bar = h('div', { class: 'gbar', role: 'status' }, h('i'), h('i'), h('i'), h('span')), rate = v => { const n = v.length < 10 ? 0 : v.length >= 14 || /\d/.test(v) && /\D/.test(v) && /[^\p{L}\p{N}]/u.test(v) ? 3 : /\d/.test(v) && /\D/.test(v) ? 2 : 1; bar.dataset.n = n; bar.lastChild.textContent = !v ? g.ten : n ? g.strong[n - 1] : g.more(10 - v.length); };
    const P = pass('password', g.choose, 'new-password'); P.querySelector('input').addEventListener('input', e => rate(e.target.value)); rate('');
    return form(g.upTitle, g.upSub, [field(w.name, { name: 'name', autocomplete: 'name', maxlength: 60, dir: 'auto', value: who }), mailField(), P, bar, pass('again', g.twice, 'new-password')], g.make, g.making,
      f => { who = val(f, 'name'); return !who ? ['name', g.needName] : !isMail(kept) ? ['email', w.err['bad-email'] ?? w.err.email] : f.elements.password.value.length < 10 ? ['password', g.short] : f.elements.again.value !== f.elements.password.value ? ['again', g.differ] : null; },
      // made, then out again: everybody comes in through the same door, with the password they have just chosen
      async f => { joining = true; try { await a.signUp({ name: who, email: kept, password: f.elements.password.value }); await a.signOut(); step = 'done'; } finally { joining = false; } authScreen(root, 'out'); },
      c => c === 'exists' && (to('in', w.err.exists), true), other(g.haveOne, w.signIn, () => to('in')));
  }
  if (step === 'forgot') return form(w.forgot, g.forgotSub, [mailField()], w.resetGo, w.sending, () => isMail(kept) ? null : ['email', w.err['bad-email'] ?? w.err.email],
    async () => { await a.reset(kept); to('sent'); }, c => c === 'no-account' && (to('none'), true), other('', g.backIn, () => to('in')));
  if (step === 'sent') return frame('gmail', false, seal('check', 'good'), h('h1', { role: 'status' }, g.sentTitle), h('p', null, w.resetSent), btn(g.goIn, 'main tall', () => to('in')));
  return form(hello(g), g.inSub, [mailField(), pass('password', w.pass, 'current-password'), h('div', { class: 'gline' }, h('label', { class: 'tick rem' }, h('input', { type: 'checkbox', name: 'shared' }), h('i', { 'aria-hidden': 'true' }, icon('check', 18)), h('span', null, w.remember)), btn(w.forgot, 'link', () => { const i = root.querySelector('[name=email]'); kept = i?.value.trim() || kept; to('forgot'); }))], w.signIn, w.signingIn,
    f => !isMail(kept) ? ['email', w.err['bad-email'] ?? w.err.email] : !f.elements.password.value ? ['password', g.needPass] : null,
    async f => { a.rememberDevice?.(!f.elements.shared.checked); await a.signIn(kept, f.elements.password.value); }, c => c === 'no-account' ? (to('none'), true) : c === 'password' && (err.textContent = g.wrong, true), other(g.newHere, g.goUp, () => { const i = root.querySelector('[name=email]'); kept = i?.value.trim() || kept; to('up'); }));
}
