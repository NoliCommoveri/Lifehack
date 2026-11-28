// Lifehack's service worker, for now, only shows reminder pushes (Fix 3). It has no fetch
// handler and keeps no copy of the app, so a refresh always loads the latest version.
// Offline use and the Update button come with the install, at the end of the build (Fix 16, 18).
// It also deletes the app copies an earlier version saved.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lifehack-')).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data?.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Lifehack', {
    body: d.body || 'Open Lifehack to see what is coming up.',
    tag: d.tag || undefined,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: '/' },
  }));
});

// Tapping a reminder opens Lifehack (or brings it to the front).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('/');
  }));
});
