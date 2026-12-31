// Hearing (SpeechRecognition) and saying (speechSynthesis). Both belong to the browser; nothing is loaded.
import { app, W } from './dom.js';
const SR = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
export const canHear = !!SR;
/** on({state:'on'|'words'|'end'|'no', text, all, why}) ; returns stop() */
export function listen(on) {
  if (!SR) { on({ state: 'no', why: 'noVoice' }); return () => {}; }
  hush();
  const r = new SR(); let got = null, last = '', bad = '', over = false;
  r.lang = app.lang === 'ar' ? 'ar-SA' : 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 5;
  const quiet = setTimeout(() => { if (!last) { bad = 'noSpeech'; end(); } }, 9000), long = setTimeout(() => stop(), 15000);
  r.onresult = e => { const x = e.results[e.results.length - 1]; last = [...e.results].map(q => q[0].transcript).join(' ').trim(); if (x.isFinal) got = e.results.length === 1 ? [...x].map(a => a.transcript.trim()) : [last]; on({ state: 'words', text: last }); if (got) end(); };
  r.onerror = e => { bad = { 'not-allowed': 'micDenied', 'service-not-allowed': 'micDenied', 'no-speech': 'noSpeech', network: 'voiceNet', 'audio-capture': 'noMic', 'language-not-supported': 'noVoice', aborted: '' }[e.error] ?? 'noSpeech'; };
  r.onend = () => end();
  function end() { if (over) return; over = true; clearTimeout(quiet); clearTimeout(long); try { r.stop(); } catch { /* already stopped */ } const all = got || (last ? [last] : []); all.length ? on({ state: 'end', text: all[0], all }) : on({ state: 'no', why: bad }); }
  function stop() { try { r.stop(); } catch { end(); } setTimeout(end, 1200); }
  try { r.start(); on({ state: 'on' }); } catch { bad = 'noVoice'; end(); }
  return stop;
}
export const canSay = 'speechSynthesis' in globalThis;
export function say(text) {
  if (!canSay) return false;
  const s = speechSynthesis, u = new SpeechSynthesisUtterance(text), l = app.lang === 'ar' ? 'ar' : 'en', v = s.getVoices().filter(x => x.lang.toLowerCase().startsWith(l));
  u.lang = l === 'ar' ? 'ar-SA' : 'en-GB'; u.voice = v.find(x => /SA/i.test(x.lang)) || v[0] || null; u.rate = .95;
  s.cancel(); s.speak(u); return true;
}
export const hush = () => { try { speechSynthesis.cancel(); } catch { /* no voice here */ } };
if (canSay) speechSynthesis.getVoices(); // some browsers only fill the list after the first question
