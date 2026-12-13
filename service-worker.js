const CACHE_NAME = 'sf-aim-trainer-v1.0.6';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './styles/main.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon.svg',
  './vendor/three/three.module.js',
  './vendor/three/three.core.js',
  './src/data/defaults.js',
  './src/storage/prefs.js',
  './src/storage/db.js',
  './src/audio/sfx.js',
  './src/engine/rangeBuilder.js',
  './src/engine/soldierTarget.js',
  './src/engine/weaponSystem.js',
  './src/engine/gameSession.js',
  './src/ui/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then((cached) => {
        if (cached) {
          // Background refresh if online, but return cached shell immediately for offline-first speed
          fetch(request)
            .then((resp) => {
              if (resp && resp.ok) {
                caches.open(CACHE_NAME).then((c) => c.put('./index.html', resp.clone()));
              }
            })
            .catch(() => {});
          return cached;
        }
        return fetch(request).catch(() => caches.match('./'));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return resp;
      });
    })
  );
});
