// Keeps the page itself on the device, so it opens at once and without internet. Never keeps book data: the store does that.
const VERSION = 'e26e97738063';
const FILES = ["index.html","manifest.webmanifest","icons/icon.svg","icons/icon-192.png","app/capture/ai.js","app/capture/barcode.js","app/capture/camera.js","app/capture/checks.js","app/capture/ean.js","app/capture/guide.js","app/capture/measure.js","app/capture/read.js","app/capture/review.js","app/core/arrivals.js","app/core/cashier.js","app/core/codes.js","app/core/columns.js","app/core/commit.js","app/core/compare.js","app/core/engine.js","app/core/excel.js","app/core/labels.js","app/core/layout.js","app/core/local.js","app/core/model.js","app/core/newbooks.js","app/core/norm.js","app/core/order.js","app/core/pic.js","app/core/search.js","app/core/sheet.js","app/core/store.js","app/core/verify.js","app/core/wire.js","app/style.css","app/ui/add.js","app/ui/arrivals.js","app/ui/auth.js","app/ui/bridge.js","app/ui/dom.js","app/ui/find.js","app/ui/main.js","app/ui/map.js","app/ui/mark.js","app/ui/more.js","app/ui/shelves.js","app/ui/spine.js","app/ui/voice.js","app/ui/work.js","app/vendor/ai.js","app/vendor/appcheck.js","app/vendor/auth.js","app/vendor/firestore.js","app/vendor/part-FAWA5Z6S.js","app/words.js","fonts/d-head.woff2","fonts/d-latin-bold.woff2","fonts/d-latin.woff2","fonts/d-text-bold.woff2","fonts/d-text.woff2"];
const NAME = 'deffa-shell-' + VERSION, scope = new URL('./', self.location).href;
self.addEventListener('install', e => e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(scope + f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('deffa-shell-') && n !== NAME).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(scope)) return;
  const key = e.request.mode === 'navigate' ? scope + 'index.html' : u.origin + u.pathname;
  if (!FILES.includes(key.slice(scope.length))) return;
  e.respondWith(caches.open(NAME).then(c => c.match(key)).then(r => r || fetch(e.request)));
});
