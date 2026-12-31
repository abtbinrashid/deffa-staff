// Sign in, ask for an account, waiting, forgot the password, stopped.
import { app, W, h, fill, btn, icon, field, val, codeOf, toast } from './dom.js';
import { mark } from './mark.js';
const code = e => { const c = codeOf(e); return W().err[c] ? c : navigator.onLine === false ? 'offline' : 'unknown'; };
let kind = 'in', kept = '';
export function authScreen(root, state) {
  const w = W(), a = app.store?.auth, wrap = (...k) => fill(root, h('main', { class: 'gate' }, h('div', { class: 'gatetop' }, h('div', { class: 'langline' }, h('button', { type: 'button', class: 'lang', lang: w.otherCode, onclick: () => app.setLang(w.otherCode) }, w.other)), mark('big')), h('div', { class: 'gatebox' }, k)));
  if (state === 'config') return wrap(h('h1', null, w.noConfig), h('p', null, w.noConfigHow));
  if (state === 'waiting' && app.me?.verified === false) return wrap(h('h1', { role: 'status' }, w.verifyTitle), h('p', null, w.verifyText), btn(w.verified, 'main tall', async () => { try { if (!await a.recheck()) toast(w.notYet, { bad: 1 }); } catch (e) { toast(w.err[code(e)], { bad: 1 }); } }, 'check'), btn(w.resend, 'sec tall', async () => { try { await a.resend(); toast(w.resent); } catch (e) { toast(w.err[code(e)], { bad: 1 }); } }), btn(w.signOut, 'link', () => a.signOut()));
  if (state === 'waiting' && app.me?.closed) return wrap(h('h1', { role: 'status' }, w.closedTitle), h('p', null, w.closedText), btn(w.signOut, 'sec tall', () => a.signOut(), 'out'));
  if (['waiting', 'refused', 'removed'].includes(state)) return wrap(h('h1', { role: 'status' }, w[{ waiting: 'waitTitle', refused: 'refusedTitle', removed: 'removedTitle' }[state]]), h('p', null, w[{ waiting: 'waitText', refused: 'refusedText', removed: 'removedText' }[state]]), btn(w.signOut, 'sec tall', () => a.signOut(), 'out'));
  const err = h('p', { class: 'err', role: 'alert' }), swap = k => () => { kept = val(f, 'email') || kept; kind = k; authScreen(root, state); };
  const eye = h('button', { type: 'button', class: 'link eye', 'aria-pressed': 'false', onclick: () => { const i = f.elements.password, on = i.type === 'password'; i.type = on ? 'text' : 'password'; eye.textContent = on ? w.hide : w.show; eye.setAttribute('aria-pressed', on); } }, w.show);
  const busy = { in: w.signingIn, up: w.sending, forgot: w.sending }[kind], label = { in: w.signIn, up: w.signUpGo, forgot: w.resetGo }[kind], go = h('button', { class: 'main tall' }, label);
  const f = h('form', { novalidate: true, onsubmit: async e => {
    e.preventDefault(); const mail = val(f, 'email'), pw = f.elements.password?.value ?? '', bad = (n, m) => { err.textContent = m; f.elements[n].focus(); };
    if (kind === 'up' && !val(f, 'name')) return bad('name', w.err.bad); if (!/^\S+@\S+\.\S+$/.test(mail)) return bad('email', w.err.email); if (kind === 'up' && pw.length < 10) return bad('password', w.err.weak); if (kind === 'in' && !pw) return bad('password', w.err.password);
    err.textContent = ''; go.disabled = true; go.textContent = busy;
    try { if (kind === 'in') { a.rememberDevice?.(!f.elements.shared.checked); await a.signIn(mail, pw); } else if (kind === 'up') await a.signUp({ name: val(f, 'name'), email: mail, password: pw }); else { await a.reset(mail); fill(f, h('p', { class: 'okline', role: 'status' }, w.resetSent)); } }
    catch (x) { err.textContent = w.err[code(x)]; } finally { go.disabled = false; go.textContent = label; }
  } },
  kind === 'up' && field(w.name, { name: 'name', autocomplete: 'name', maxlength: 60, dir: 'auto' }), field(w.email, { name: 'email', type: 'email', autocomplete: 'username', inputmode: 'email', dir: 'ltr', value: kept }),
  kind !== 'forgot' && h('div', { class: 'pw' }, field(kind === 'up' ? w.passNew : w.pass, { name: 'password', type: 'password', autocomplete: kind === 'up' ? 'new-password' : 'current-password', dir: 'ltr' }), eye), kind === 'in' && h('label', { class: 'tick rem' }, h('input', { type: 'checkbox', name: 'shared' }), h('i', { 'aria-hidden': 'true' }, icon('check', 18)), h('span', null, w.remember)), err, go);
  wrap(h('h1', null, { in: w.signIn, up: w.signUp, forgot: w.forgot }[kind]), f, h('div', { class: 'swaps' }, kind === 'in' ? [btn(w.signUp, 'link', swap('up')), btn(w.forgot, 'link', swap('forgot'))] : btn(w.haveOne, 'link', swap('in'))), h('p', { class: 'sub only' }, w.staffOnly));
}
