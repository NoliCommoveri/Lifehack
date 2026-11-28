// Lifehack service worker: keeps the app working offline and updates only when she taps Update.
// When you add or rename a file, add it to FILES and bump VERSION. A test checks this list.
const VERSION = '0.5.0';
const CACHE = `lifehack-${VERSION}`;
// Pages are listed by the address Cloudflare serves them at (/check, not /check.html).
const FILES = [
  './', 'check', 'theme.css', 'manifest.webmanifest',
  'js/app.js', 'js/check.js', 'js/config.js', 'js/icons.js',
  'js/core/crypto.js', 'js/core/dates.js', 'js/core/hlc.js', 'js/core/money.js', 'js/core/pay.js',
  'js/core/recurrence.js', 'js/core/store.js', 'js/core/sunset.js', 'js/core/unlock.js', 'js/core/work.js',
  'vendor/dexie.min.js',
  'vendor/fonts/atkinson-hyperlegible-latin-400-normal.woff2', 'vendor/fonts/atkinson-hyperlegible-latin-700-normal.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('lifehack-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

// App files: from the cache first (fast, offline). Everything else (the API) goes to the network.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
