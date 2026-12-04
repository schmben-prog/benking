/* benking – service worker: offline app shell + share-sheet target */
const CACHE = 'benking-v1';
const SHARE_CACHE = 'benking-share';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/core.js',
  './js/xlsx.js',
  './js/db.js',
  './js/charts.js',
  './js/lock.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon.svg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys
      .filter(k => k !== CACHE && k !== SHARE_CACHE)
      .map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// OS share sheet: receive a file via POST and stash it for the app to import
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith(
      e.request.formData().then(async (form) => {
        const file = form.get('file');
        if (file && typeof file === 'object' && file.arrayBuffer) {
          const cache = await caches.open(SHARE_CACHE);
          const res = new Response(file, { headers: { 'x-file-name': file.name || 'import.csv' } });
          await cache.put('/share-target', res);
        }
        return Response.redirect('./index.html', 303);
      })
    );
    return;
  }
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        if (res.ok && e.request.url.startsWith(self.location.origin)) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => cached);
    })
  );
});
