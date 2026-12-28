// public/sw.js — Service Worker offline minimalista para KidsWii
// Cache-First en estáticos (sin interceptar MP3/MP4 ni peticiones Range para que seek funcione perfecto)
const CACHE = 'kidwii-v1.1.10';
const PRECACHE = ['/', '/manifest.webmanifest', '/favicon.ico', '/repowii/logo.jpg'];
const STATIC_PREFIXES = ['/_astro/', '/google/', '/fontawesome/'];
const MEDIA_EXT = /\.(mp3|m4a|wav|ogg|mp4|webm)$/i;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE).catch(() => {})).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // No interceptar streaming de audio/video (dejar que el navegador use Range + caché HTTP 1 año)
  if (MEDIA_EXT.test(url.pathname)) return;

  const isRepowiiImg = url.pathname.startsWith('/repowii/') && /\.(jpe?g|png|webp|svg)$/i.test(url.pathname);
  const isStatic = STATIC_PREFIXES.some((p) => url.pathname.startsWith(p))
    || isRepowiiImg
    || url.pathname === '/favicon.ico'
    || url.pathname === '/manifest.webmanifest';

  if (isStatic) {
    e.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        }).catch(() => cached || Response.error());
      })
    );
    return;
  }

  // Navegaciones HTML: Network-First con respaldo offline
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req).then((m) => m || caches.match('/')))
    );
  }
});
