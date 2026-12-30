// Lifehack's service worker: the copy of the app on her phone, so it opens from the home screen
// with no signal (the install, Fix 16), app updates (Fix 18), and reminder pushes (Fix 3).
//
// - At install it copies every app file (FILES) onto the phone. Lifehack then opens from that
//   copy, offline or not, so it never shows half of an old version and half of a new one.
// - Any change to any file makes a new VERSION (tools/build-sw.mjs), so Chrome finds a new
//   service worker, copies the new version in the background and keeps it waiting. Today shows
//   (Dec 1) starts it as soon as it's copied: a locked Lifehack reopens in it, an open one shows
//   "Lifehack needs to update" with only Update now, and an older one is reopened in it.
// - Her information never goes through here: /api/ (sync, pairing, balances) always goes to the
//   server, and nothing she saves is ever in this copy.
// - The photo and PDF readers (BIG) are copied the first time she uses them and kept through
//   updates until the file itself changes.
// ---- made by tools/build-sw.mjs: do not edit by hand ----
const VERSION = '0.71.3-f34e729b4c';
const FILES = [ "/check", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png", "/", "/js/app.js", "/js/check.js", "/js/config.js", "/js/core/account.js", "/js/core/activity.js", "/js/core/addflow.js", "/js/core/anniversaries.js", "/js/core/backspot.js", "/js/core/bank.js", "/js/core/bible.js", "/js/core/birthdays.js", "/js/core/car.js", "/js/core/cash.js", "/js/core/checks.js", "/js/core/collection.js", "/js/core/contacts.js", "/js/core/crypto.js", "/js/core/datause.js", "/js/core/dates.js", "/js/core/desserts.js", "/js/core/events.js", "/js/core/expenses.js", "/js/core/families.js", "/js/core/feast.js", "/js/core/feel.js", "/js/core/grocery.js", "/js/core/hlc.js", "/js/core/holydays.js", "/js/core/invite.js", "/js/core/keep.js", "/js/core/keyring.js", "/js/core/labs.js", "/js/core/leaving.js", "/js/core/meds.js", "/js/core/merge.js", "/js/core/money.js", "/js/core/moves.js", "/js/core/pay.js", "/js/core/payments.js", "/js/core/people.js", "/js/core/photos.js", "/js/core/pto.js", "/js/core/purchases.js", "/js/core/quiz.js", "/js/core/recipes.js", "/js/core/recurrence.js", "/js/core/redraw.js", "/js/core/reminders.js", "/js/core/services.js", "/js/core/store.js", "/js/core/study.js", "/js/core/sugar.js", "/js/core/sunset.js", "/js/core/tithes.js", "/js/core/unlock.js", "/js/core/visits.js", "/js/core/weight.js", "/js/core/whichcard.js", "/js/core/work.js", "/js/icons.js", "/js/qr.js", "/js/quiz/index.js", "/js/screens/balances.js", "/js/screens/bdayview.js", "/js/screens/budgetview.js", "/js/screens/buyview.js", "/js/screens/calendar.js", "/js/screens/car.js", "/js/screens/cardview.js", "/js/screens/carview.js", "/js/screens/cash.js", "/js/screens/collection.js", "/js/screens/collview.js", "/js/screens/contacts.js", "/js/screens/contactview.js", "/js/screens/feast.js", "/js/screens/feastview.js", "/js/screens/files.js", "/js/screens/food.js", "/js/screens/health.js", "/js/screens/healthview.js", "/js/screens/install.js", "/js/screens/money.js", "/js/screens/people.js", "/js/screens/peopleview.js", "/js/screens/places.js", "/js/screens/purchases.js", "/js/screens/quizview.js", "/js/screens/records.js", "/js/screens/services.js", "/js/screens/session.js", "/js/screens/settings.js", "/js/screens/setup.js", "/js/screens/study.js", "/js/screens/studyview.js", "/js/screens/svcview.js", "/js/screens/tithes.js", "/js/screens/today.js", "/js/screens/ui.js", "/js/screens/wellness.js", "/js/screens/work.js", "/js/screens/workview.js", "/manifest.webmanifest", "/theme.css", "/vendor/dexie.min.js", "/vendor/fonts/atkinson-hyperlegible-latin-400-normal.woff2", "/vendor/fonts/atkinson-hyperlegible-latin-700-normal.woff2", "/vendor/qrcode.js" ];
const BIG = { "/js/core/cogwa.js": "28c265d1290a", "/js/core/fi.js": "8a30704ed55e", "/js/quiz/deuteronomy.js": "6e46557d0089", "/js/quiz/esther.js": "1c20ff919891", "/js/quiz/exodus.js": "8d3ea2524ff0", "/js/quiz/ezra-nehemiah.js": "ee4e4105b339", "/js/quiz/genesis.js": "406393bb7125", "/js/quiz/jeremiah.js": "b0b210140024", "/js/quiz/joshua-and-judges.js": "161b3353486d", "/js/quiz/ruth.js": "300e974fcb1f", "/vendor/pdfjs/pdf.min.mjs": "27fc2a057a00", "/vendor/pdfjs/pdf.worker.min.mjs": "1baa1844c89c", "/vendor/tesseract/eng.traineddata": "5dc5d8d640a2", "/vendor/tesseract/tesseract-core-lstm.wasm.js": "8f04aa0cc81e", "/vendor/tesseract/tesseract-core-simd-lstm.wasm.js": "ce20eda9533c", "/vendor/tesseract/tesseract.esm.min.js": "2537be686335", "/vendor/tesseract/worker.min.js": "aca1229639fc", "/vendor/zxing/barcode-detector.js": "2d242ac5dda2", "/vendor/zxing/zxing-exported.js": "2e23fda13d34", "/vendor/zxing/zxing_reader.wasm": "8451d7fe72f3" };
// ---- end of the made part ----

const APP = 'lifehack-app-' + VERSION;
const KEEP = 'lifehack-big';
const PAGES = { '/': '/', '/index.html': '/', '/check': '/check', '/check.html': '/check' };
// Never from the copy: the sync API and /ops go to the server; the prototype stays a web page.
const ALWAYS_ONLINE = /^\/(api|ops|prototype)(\/|$)/;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    // A phone that had no copy yet (the first install, or the reminders-only worker from before
    // the install) starts using this one right away. A phone with an older copy keeps it until
    // she taps Update or closes Lifehack.
    // Since Dec 1 every new version starts as soon as it's copied, and any older Lifehack open on
    // the phone is reopened in it (activate): an old version never keeps running, because it
    // could drop what a newer one saved (Jen: a tablet opened after a month).
    const c = await caches.open(APP);
    await c.addAll(FILES.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  let older = false;
  e.waitUntil((async () => {
    older = (await caches.keys()).some((k) => k.startsWith('lifehack-app-') && k !== APP);
    for (const k of await caches.keys()) if (k.startsWith('lifehack-') && k !== APP && k !== KEEP) await caches.delete(k);
    // A reader file that changed in this version is fetched again the next time she uses it.
    const big = await caches.open(KEEP);
    for (const r of await big.keys()) {
      const u = new URL(r.url);
      if (BIG[u.pathname] !== u.searchParams.get('v')) await big.delete(r);
    }
    await self.clients.claim();
  })().then(() => { if (older) reopenAll(); }));
});

// Each Lifehack open on the phone: a version that knows (Dec 1 on) answers and shows "Lifehack
// needs to update" over everything, or reopens at once if it's locked; one that doesn't answer
// (older) is reopened now, in the new version. Only once this version has started: a page can't
// open through a version that's still starting, so reopening from inside activate would wait forever.
async function reopenAll() {
  for (const c of await self.clients.matchAll({ type: 'window' })) {
    const ch = new MessageChannel();
    const heard = await new Promise((done) => {
      const t = setTimeout(() => done(false), 3000);
      ch.port1.onmessage = () => { clearTimeout(t); done(true); };
      try { c.postMessage({ type: 'newVersion' }, [ch.port2]); } catch { clearTimeout(t); done(false); }
    });
    ch.port1.close();
    if (!heard) c.navigate(c.url).catch(() => {});
  }
}

// Update, tapped on Today.
self.addEventListener('message', (e) => {
  if (e.data?.type === 'update') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || ALWAYS_ONLINE.test(u.pathname)) return;
  if (r.mode === 'navigate') {
    const page = PAGES[u.pathname];
    if (page) e.respondWith(fromCopy(page, r));
    return;
  }
  if (BIG[u.pathname]) return e.respondWith(reader(u.pathname, r, e));
  if (FILES.includes(u.pathname)) e.respondWith(fromCopy(u.pathname, r));
});

// From the copy on the phone; from the server only if the copy is missing (Chrome cleared it).
async function fromCopy(path, req) {
  const hit = await (await caches.open(APP)).match(path);
  return hit || fetch(req);
}

async function reader(path, req, e) {
  const key = `${path}?v=${BIG[path]}`;
  const c = await caches.open(KEEP);
  const hit = await c.match(key);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) e.waitUntil(c.put(key, res.clone()));
  return res;
}

// ---------- reminder pushes (Fix 3) ----------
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

// Tapping a reminder opens Lifehack (or brings it to the front). The Feast's night-before reminder
// (tag feastplan-20271018, 0.61.0) opens tomorrow's page on the planner (…/#plan=2027-10-18), and a
// service's (tag svc-20270109, 0.71.0) opens that day's service (…/#svc=2027-01-09).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const m = /^(feastplan|svc)-(\d{4})(\d{2})(\d{2})$/.exec(e.notification.tag || '');
  const url = m ? `/#${m[1] === 'svc' ? 'svc' : 'plan'}=${m[2]}-${m[3]}-${m[4]}` : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (!('focus' in c)) continue;
      if (m && 'navigate' in c) return c.focus().then(() => c.navigate(url)).catch(() => c.focus());
      return c.focus();
    }
    return self.clients.openWindow(url);
  }));
});
