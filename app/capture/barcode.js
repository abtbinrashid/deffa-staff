// Scan with the camera: the browser's own reader when it has one, otherwise our small one. Resolves a code or null.
import { W, h, fill, iconBtn, btn, digits, icon } from '../ui/dom.js';
import { openEye } from './camera.js';
import { grey } from './checks.js';
async function eye() {
  try { if ('BarcodeDetector' in globalThis && (await BarcodeDetector.getSupportedFormats()).includes('ean_13')) { const d = new BarcodeDetector({ formats: ['ean_13'] }); return async v => (await d.detect(v))[0]?.rawValue || null; } } catch { /* ours then */ }
  const { readPicture } = await import('./ean.js'), c = document.createElement('canvas');
  return async v => { const W0 = 800, H = Math.round(W0 * v.videoHeight / v.videoWidth); if (c.width !== W0 || c.height !== H) { c.width = W0; c.height = H; } const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, W0, H); return readPicture(grey(g.getImageData(0, 0, W0, H).data, W0, H), W0, H); };
}
export function scanCode({ again, onCode } = {}) {
  const w = W();
  return new Promise(resolve => {
    let stream, out = null, timer, prev = '', prevAt = 0;
    const video = h('video', { playsinline: true, muted: true, 'aria-label': w.scanning }), say = h('p', { class: 'camsay plain', role: 'status' }, w.camOpening), err = h('p', { class: 'camerr', role: 'alert' });
    const form = h('form', { class: 'codeform', novalidate: true, onsubmit: e => { e.preventDefault(); const c = digits(form.elements.c.value).replace(/[^\dXx]/g, ''); if (![8, 10, 13].includes(c.length)) { err.textContent = w.scanBad; return; } err.textContent = ''; form.reset(); got(c); } }, h('label', null, h('span', null, w.scanType), h('input', { name: 'c', inputmode: 'numeric', dir: 'ltr', autocomplete: 'off' })), h('button', { class: 'main' }, w.ok));
    const d = h('dialog', { class: 'cam scancam', 'aria-label': w.scan }, h('div', { class: 'stage' }, video, h('div', { class: 'frame f-code', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'))), h('div', { class: 'camtop' }, iconBtn(w.close, 'x', () => d.close()), h('span', { class: 'camwhere' }, w.scan)), say, h('div', { class: 'camfoot' }, err, form));
    d.addEventListener('close', () => { clearTimeout(timer); timer = -1; stream?.getTracks().forEach(t => t.stop()); d.remove(); resolve(out); }, { once: true });
    document.body.append(d); d.showModal(); d.querySelector('.ib').focus();
    function got(c) { navigator.vibrate?.(40); if (!again) { out = c; return d.close(); } if (c === prev && Date.now() - prevAt < 2500) return; prev = c; prevAt = Date.now(); onCode(c); }
    (async () => {
      try { stream = await openEye(video, { wide: 1280 }); if (!d.open) return stream.getTracks().forEach(t => t.stop()); }
      catch (e) { d.querySelector('.stage').classList.add('off'); say.textContent = e?.name === 'NotAllowedError' ? w.camDenied.split('،')[0] + '.' : w.camNone.split('.')[0] + '.'; form.elements.c.focus(); return; }
      say.textContent = w.scanning; const see = await eye(); let twice = '';
      const tick = async () => { if (timer === -1) return; try { if (video.readyState >= 2) { const c = await see(video); if (c && c === twice) got(c); twice = c || twice; } } catch { /* next picture */ } if (timer !== -1) timer = setTimeout(tick, 110); }; tick();
    })();
  });
}
