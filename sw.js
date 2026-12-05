const CACHE_NAME = 'vinyl-music-shell-v1';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/main.css',
  './css/turntable.css',
  './css/components.css',
  './js/store.js',
  './js/color-engine.js',
  './js/audio-providers.js',
  './js/turntable-engine.js',
  './js/youtube-service.js',
  './js/app.js',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/covers/jazz-velvet.svg',
  './assets/covers/hanoi-sunset.svg',
  './assets/covers/rain-vinyl.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never intercept cross-origin requests (YouTube IFrame API, Google OAuth, YouTube Data API)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept HTTP Range requests so Safari iOS/macOS audio seeking works natively
  if (event.request.headers.has('range') || url.pathname.endsWith('.wav') || url.pathname.endsWith('.mp3')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.method === 'GET') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
