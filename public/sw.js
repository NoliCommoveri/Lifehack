// Lifehack has no service worker until the end of the build (no offline use, no version bumps).
// This file only removes the one that phones picked up earlier: it deletes the saved copy of the
// app and unregisters itself, so the next refresh loads the latest version from the site.
// At the end, the real service worker (offline use, Update button) comes back here.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lifehack-')).map((k) => caches.delete(k))))
    .then(() => self.registration.unregister()));
});
