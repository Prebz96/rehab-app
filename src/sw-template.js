// Service worker. Fylles ut ved bygging (se vite.config.js).
const CACHE = 'rehab-__VERSION__';
const FILES = __FILES__;
const MODEL_CACHE = 'rehab-mediapipe'; // beholdes mellom oppdateringer (stor nedlasting)

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  // Sider: prøv nettet først (for oppdateringer), ellers lagret versjon.
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('./')));
    return;
  }
  // Alt annet: lagret versjon først. Nye filer (f.eks. kamera-modellen) lagres ved første bruk.
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok && res.status === 200) {
      const copy = res.clone();
      const name = req.url.includes('/mediapipe/') ? MODEL_CACHE : CACHE;
      caches.open(name).then((c) => c.put(req, copy));
    }
    return res;
  })));
});
