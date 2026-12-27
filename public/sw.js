// Guarda o aplicativo no aparelho. A versão é trocada a cada build.
const CACHE = 'vyra-__VERSAO__';
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.add('./')).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('vyra-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e; const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const guarda = (r) => { if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copia))); } return r; };
  if (request.mode === 'navigate') { e.respondWith(fetch(request).then(guarda).catch(() => caches.match(request, { ignoreSearch: true }).then((r) => r ?? caches.match('./')))); return; }
  e.respondWith(caches.match(request).then((r) => r ?? fetch(request).then(guarda)));
});
