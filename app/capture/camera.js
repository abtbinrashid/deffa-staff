// The camera: full screen, one hint at a time, only clear pictures leave it. Resolves {blobs, offsets} or null.
import { W, h, fill, btn, iconBtn, icon, wait, toast, pickFile } from '../ui/dom.js';
import { LOOK_W, grey, measure, slide, hint, Sweep, Eye, LIMITS } from './checks.js';
import { blobOf } from './read.js';
import * as G from './guide.js';

export async function openEye(video, { wide = 2560 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('none'), { name: 'NotFoundError' });
  const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: wide }, height: { ideal: Math.round(wide * 9 / 16) } } });
  video.srcObject = s; video.muted = true; video.playsInline = true; await video.play().catch(() => {});
  return s;
}
const shut = s => s?.getTracks().forEach(t => t.stop());
const canvas = () => document.createElement('canvas');

/** Tilt of the phone against the horizon, in degrees, when the phone tells us. */
function level(on) {
  const f = e => { if (e.beta == null) return; const a = screen.orientation?.angle ?? window.orientation ?? 0, b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, x = Math.sin(g) * Math.cos(b), y = Math.sin(b); if (Math.hypot(x, y) < .35) return on(null); let r = Math.atan2(x, y) * 180 / Math.PI + a; r = ((r + 540) % 360) - 180; on(r); };
  addEventListener('deviceorientation', f); return () => removeEventListener('deviceorientation', f);
}
async function askLevel() { try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* the level line just stays away */ } }

export function camera({ kind = 'one', where = '' } = {}) {
  const w = W();
  return new Promise(resolve => {
    const eye = new Eye(); let stream, stopLevel, loop, tilt = null, sweep = null, last = null, lastAt = 0, result = null, mode = 'photo', smooth = { sharp: 0, speed: 0 }, holdHint = ['', 0], busy = false, track;
    const video = h('video', { playsinline: true, muted: true, 'aria-label': w.cam }), look = canvas(), frame = h('div', { class: 'frame f-' + kind, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), line = h('div', { class: 'levelline', 'aria-hidden': 'true', hidden: true }, h('i'));
    const say = h('p', { class: 'camsay', role: 'status' }), got = h('p', { class: 'got', 'aria-live': 'polite' }), strip = h('div', { class: 'filmstrip', 'aria-hidden': 'true' });
    const shoot = h('button', { type: 'button', class: 'shutter', 'aria-label': w.shoot, onclick: () => mode === 'photo' ? snap() : sweep ? finish() : start() }, h('i'));
    const label = h('b', { class: 'shl' }, w.shoot), lamp = iconBtn(w.light, 'lamp', async () => { const on = lamp.getAttribute('aria-pressed') !== 'true'; try { await track.applyConstraints({ advanced: [{ torch: on }] }); lamp.setAttribute('aria-pressed', on); } catch { lamp.hidden = true; } }, '', { hidden: true, 'aria-pressed': 'false' });
    const modes = kind === 'row' && h('div', { class: 'modes', role: 'radiogroup', 'aria-label': w.cam }, ['photo', 'video'].map(m => h('button', { type: 'button', role: 'radio', 'aria-checked': String(m === mode), 'data-m': m, onclick: () => setMode(m) }, w[m])));
    const file = btn(w.pickFile, 'camfile', async () => { const f = await pickFile(kind === 'row' ? 'image/*,video/*' : 'image/*', kind === 'row'); if (f.length) fromFiles(f); }, 'pic');
    const shots = [], done = btn(w.readShots, 'main camdone', async () => { result = { blobs: await Promise.all(shots) }; d.close(); }, null, { hidden: true });
    const stage = h('div', { class: 'stage' }, video, frame, line), over = h('div', { class: 'over', hidden: true });
    const d = h('dialog', { class: 'cam', 'aria-label': w.cam }, stage, h('div', { class: 'camtop' }, iconBtn(w.close, 'x', () => d.close()), h('span', { class: 'camwhere' }, where), kind === 'row' && iconBtn(w.guide, 'help', () => showGuide()), lamp), say, h('div', { class: 'camfoot' }, strip, got, modes, h('div', { class: 'keys' }, file, h('div', { class: 'shbox' }, shoot, label), done)), over);
    d.addEventListener('close', () => { cancelAnimationFrame(loop); shut(stream); stopLevel?.(); document.removeEventListener('visibilitychange', wake); d.remove(); resolve(result); }, { once: true });
    document.body.append(d); d.showModal(); document.addEventListener('visibilitychange', wake);
    const setMode = m => { if (sweep) return; mode = m; done.hidden = m !== 'photo' || !shots.length; modes && modes.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.m === m))); shoot.className = 'shutter ' + m; label.textContent = m === 'photo' ? w.shoot : w.film; shoot.setAttribute('aria-label', label.textContent); };
    const showGuide = () => { over.hidden = false; G.guide(over, () => { over.hidden = true; askLevel(); if (!stream) begin(); shoot.focus(); }); };
    if (kind === 'row' && !G.seen()) showGuide(); else { askLevel(); begin(); }

    async function begin() {
      say.className = 'camsay plain'; say.textContent = w.camOpening;
      try { stream = await openEye(video); if (!d.open) return shut(stream); track = stream.getVideoTracks()[0]; lamp.hidden = !track.getCapabilities?.().torch; track.addEventListener('ended', () => broken()); stopLevel = level(v => { tilt = v; }); shoot.disabled = false; shoot.focus(); tick(); }
      catch (e) { broken(e); }
    }
    function broken(e) {
      cancelAnimationFrame(loop); stage.classList.add('off'); shoot.disabled = true; say.className = 'camsay plain'; say.textContent = '';
      over.hidden = false; fill(over, h('div', { class: 'nocam' }, icon('cam', 56), h('p', { role: 'alert' }, e?.name === 'NotAllowedError' ? w.camDenied : w.camNone), btn(w.pickFile, 'main tall', () => file.click(), 'pic'), e?.name === 'NotAllowedError' && btn(w.again, 'sec tall', () => { over.hidden = true; stage.classList.remove('off'); begin(); })));
    }
    async function wake() { if (document.visibilityState === 'visible' && stream && track?.readyState === 'ended') { stage.classList.remove('off'); begin(); } }
    function read() {
      const vw = video.videoWidth, vh = video.videoHeight; if (!vw) return null; const lh = Math.round(LOOK_W * vh / vw); if (look.width !== LOOK_W || look.height !== lh) { look.width = LOOK_W; look.height = lh; }
      const g = look.getContext('2d', { willReadFrequently: true }); g.drawImage(video, 0, 0, LOOK_W, lh); return { ...measure(grey(g.getImageData(0, 0, LOOK_W, lh).data, LOOK_W, lh), LOOK_W, lh), portrait: innerHeight > innerWidth && matchMedia('(pointer:coarse)').matches };
    }
    function tick(now = performance.now()) {
      loop = requestAnimationFrame(tick); if (now - lastAt < (sweep ? 90 : 140) || busy || !over.hidden) return;
      const m = read(); if (!m) return; const dt = Math.min(1, (now - lastAt) / 1000), s = last ? slide(last.cols, m.cols) : 0; last = m; lastAt = now;
      smooth.sharp = smooth.sharp * .5 + m.sharp * .5; smooth.speed = smooth.speed * .6 + s / dt * .4;
      if (sweep) { const n = sweep.kept.length; sweep.look(s, m.sharp, grab); if (sweep.kept.length > n) kept(sweep.kept.at(-1)); if (sweep.kept.length >= sweep.max) return finish(); }
      line.hidden = tilt == null; if (tilt != null) { line.firstChild.style.transform = `rotate(${Math.max(-25, Math.min(25, -tilt))}deg)`; line.classList.toggle('ok', Math.abs(tilt) < 5); }
      const k = hint({ ...m, sharp: smooth.sharp, speed: smooth.speed, tilt, kind, filming: !!sweep, missed: sweep?.missed }, { ...LIMITS, sharp: eye.need(m.sharp) * .8 });
      if (k !== holdHint[0] && now - holdHint[1] > 450) { holdHint = [k, now]; say.textContent = k === 'ready' && mode === 'video' ? w.hint.start : w.hint[k]; say.className = 'camsay ' + (/^ready/.test(k) ? 'good' : 'warn'); frame.classList.toggle('good', /^ready/.test(k)); }
    }
    /** For one book only what the person sees on the glass; for a row the whole picture. */
    function grab() {
      let sx = 0, sy = 0, sw = video.videoWidth, sh = video.videoHeight; const b = video.getBoundingClientRect();
      if (kind === 'one' && b.width && b.height) { const z = Math.max(b.width / sw, b.height / sh), w0 = Math.min(sw, b.width / z), h0 = Math.min(sh, b.height / z); sx = (sw - w0) / 2; sy = (sh - h0) / 2; sw = w0; sh = h0; }
      const c = canvas(), k = Math.min(1, 2048 / Math.max(sw, sh)); c.width = sw * k; c.height = sh * k; c.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height); return c;
    }
    function thumb(c) { const t = canvas(); t.height = 52; t.width = Math.round(52 * c.width / c.height); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); strip.append(t); }
    function kept(f) { thumb(f.copy); f.blob = blobOf(f.copy); f.copy = null; got.textContent = w.frames(sweep.kept.length); }
    async function snap() {
      if (busy) return; busy = true; d.classList.add('flash');
      // three looks, the sharpest one wins: a finger on the glass shakes the phone
      let best = null; for (let i = 0; i < 3; i++) { const m = read(); if (m && (!best || m.sharp > best.s)) best = { s: m.sharp, c: grab() }; if (i < 2) await new Promise(r => setTimeout(r, 90)); }
      if (!best) { busy = false; d.classList.remove('flash'); return; }
      const blob = blobOf(best.c, 'image/jpeg', .9);
      if (kind === 'one') { result = { blobs: [await blob] }; return d.close(); }
      // a row rarely fits in one picture: take as many as it needs, right to left
      shots.push(blob); thumb(best.c); got.textContent = w.photosN(shots.length); done.hidden = false; setTimeout(() => d.classList.remove('flash'), 320); busy = false; if (shots.length >= 12) done.click();
    }
    function start() { shots.length = 0; done.hidden = true; sweep = new Sweep(); last = null; strip.replaceChildren(); got.textContent = ''; d.classList.add('filming'); label.textContent = w.stopFilm; shoot.setAttribute('aria-label', w.stopFilm); holdHint = ['', 0]; }
    async function finish() {
      if (busy) return; busy = true; const s = sweep, n = s.kept.length; s.end(); if (s.kept.length > n) kept(s.kept.at(-1)); sweep = null; d.classList.remove('filming'); label.textContent = w.film; shoot.setAttribute('aria-label', w.film); busy = false;
      if (!s.kept.length) return toast(w.noFrames, { bad: 1 });
      result = { blobs: await Promise.all(s.kept.map(f => f.blob)), offsets: s.kept.map(f => f.pos) }; d.close();
    }
    async function fromFiles(files) {
      cancelAnimationFrame(loop); over.hidden = false; const vids = files.filter(f => f.type.startsWith('video/')), pics = files.filter(f => f.type.startsWith('image/'));
      if (!vids.length && pics.length) { result = { blobs: pics.slice(0, 12) }; return d.close(); }
      if (!vids.length) { over.hidden = true; if (stream) tick(); return toast(w.badFile, { bad: 1 }); }
      fill(over, wait(w.readingV));
      try { const r = await fromVideo(vids[0]); if (!d.open) return; if (!r.blobs.length) throw 0; result = r; d.close(); }
      catch (e) { over.hidden = true; toast(e === 0 ? w.noFrames : w.badFile, { bad: 1 }); if (stream) tick(); else broken(); }
    }
  });
}
/** A video that was filmed before: the same choosing, by stepping through it. */
export async function fromVideo(file) {
  const v = h('video', { muted: true, playsinline: true, preload: 'auto' }), u = URL.createObjectURL(file); v.muted = true;
  try {
    v.src = u; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 15000); });
    const lw = LOOK_W, lh = Math.round(lw * v.videoHeight / v.videoWidth), c = canvas(); c.width = lw; c.height = lh; const g = c.getContext('2d', { willReadFrequently: true });
    const s = new Sweep(), end = Math.min(v.duration || 0, 90), step = Math.max(.14, end / 260); let last = null; const jobs = [];
    const grab = () => { const x = canvas(), k = Math.min(1, 2048 / Math.max(v.videoWidth, v.videoHeight)); x.width = v.videoWidth * k; x.height = v.videoHeight * k; x.getContext('2d').drawImage(v, 0, 0, x.width, x.height); return x; };
    for (let t = 0; t < end; t += step) {
      await new Promise(ok => { const f = () => { v.removeEventListener('seeked', f); ok(); }; v.addEventListener('seeked', f); v.currentTime = Math.max(.001, t); setTimeout(ok, 1500); });
      g.drawImage(v, 0, 0, lw, lh); const m = measure(grey(g.getImageData(0, 0, lw, lh).data, lw, lh), lw, lh), n = s.kept.length; s.look(last ? slide(last, m.cols) : 0, m.sharp, grab); last = m.cols;
      for (const f of s.kept.slice(n)) { jobs.push(blobOf(f.copy)); f.copy = null; }
    }
    const n = s.kept.length; s.end(); for (const f of s.kept.slice(n)) jobs.push(blobOf(f.copy));
    return { blobs: await Promise.all(jobs), offsets: s.kept.map(f => f.pos) };
  } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); }
}
