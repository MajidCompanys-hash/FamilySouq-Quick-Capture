/* FamilySouq Quick Capture — offline service worker */
const CACHE = 'fsqc-v1.3.0';
const SHELL = ['./', './index.html', './core.js', './ui.js', './views.js', './sync.js', './ai.js', './nav.js', './jszip.min.js', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-180.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    // app shell: cache first, update in background
    e.respondWith(caches.match(r, { ignoreSearch: true }).then(hit => { const net = fetch(r).then(res => { if (res.ok) caches.open(CACHE).then(c => c.put(r, res.clone())); return res }).catch(() => hit || caches.match('./index.html')); return hit || net }));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.host)) {
    e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { caches.open(CACHE).then(c => c.put(r, res.clone())); return res })));
  }
});
