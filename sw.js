const CACHE = 'rps-pages-v2';
const FILES = [
  './',
  'index.html',
  'rps3d.js?v=1',
  'three-0.160.module.min.js',
  'manifest.json',
  'music.js',
  'rps-icon-180.png',
  'rps-icon-192.png',
  'rps-icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith('rps-pages-') && key !== CACHE)
        .map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method === 'GET' && /\/three-[\w.]+\.module\.min\.js$/.test(new URL(event.request.url).pathname)) return event.respondWith(bigFile(event.request));
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
      }
      return response;
    }).catch(async () =>
      (await caches.match(event.request)) ||
      (await caches.match(event.request, { ignoreSearch: true })) ||
      Response.error()
    )
  );
});

// three.js: big and never changes. Use the saved copy first; read it whole before saving (streaming to page + cache at once could stall)
async function bigFile(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (!res.ok) return res;
  const body = await res.arrayBuffer(), init = { status: 200, headers: { 'Content-Type': 'text/javascript' } };
  try { await (await caches.open(CACHE)).put(req, new Response(body, init)); } catch (_) {}
  return new Response(body, init);
}
