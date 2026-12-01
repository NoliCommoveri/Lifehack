// The install (Fix 16, 18): the copy of Lifehack on her phone (public/sw.js). These run the real
// service worker against stand-ins for Chrome's caches and the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { current, made } from '../tools/build-sw.mjs';

const src = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('sw.js lists the files as they are now (run node tools/build-sw.mjs)', () => {
  const { src: now, next } = current();
  assert.equal(now, next, 'sw.js is out of date: a change would never reach her phone');
});

test('the copy holds the whole app, and nothing of hers or the prototype', () => {
  const FILES = JSON.parse(/const FILES = (\[.*\]);/.exec(made())[1]);
  for (const f of ['/', '/check', '/js/app.js', '/js/config.js', '/theme.css', '/manifest.webmanifest', '/vendor/dexie.min.js', '/vendor/fonts/atkinson-hyperlegible-latin-400-normal.woff2', '/icons/icon-192.png', '/js/screens/install.js']) assert.ok(FILES.includes(f), f);
  for (const f of FILES) {
    assert.doesNotMatch(f, /prototype|_headers|sw\.js|\.txt$|\/api\//, f);
    const file = f === '/' ? 'index.html' : f === '/check' ? 'check.html' : f.slice(1);
    assert.ok(existsSync(new URL('../public/' + file, import.meta.url)), `${f} exists`);
  }
  // Every script the app imports is in the copy, so nothing is missing offline.
  const app = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  for (const m of app.matchAll(/(?:src|href)="([^"#]+)"/g)) assert.ok(FILES.includes('/' + m[1]), m[1]);
});

test('the manifest names Lifehack, opens on its own, and has the icon in every size', () => {
  const m = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(m.name, 'Lifehack'); assert.equal(m.short_name, 'Lifehack');
  assert.equal(m.display, 'standalone'); assert.equal(m.start_url, '/');
  assert.ok(m.icons.some((i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && !i.purpose));
});

// ---------- the service worker itself, in a stand-in for Chrome ----------
function chrome({ online = true } = {}) {
  const stores = new Map(), handlers = {}, fetched = [];
  const key = (r) => { const u = new URL(typeof r === 'string' ? r : r.url, 'https://lifehack.immotus.app'); return u.pathname + u.search; };
  const cache = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      match: async (r) => m.get(key(r))?.clone(),
      put: async (r, res) => { m.set(key(r), res); },
      addAll: async (reqs) => { for (const r of reqs) { const res = await net(r); if (!res.ok) throw new Error('404 ' + r.url); m.set(key(r), res); } },
      keys: async () => [...m.keys()].map((k) => ({ url: 'https://lifehack.immotus.app' + k })),
      delete: async (r) => m.delete(key(r)),
    };
  };
  const state = { online, skipped: false, claimed: false, windows: [] };
  async function net(r) {
    const u = typeof r === 'string' ? r : r.url;
    fetched.push(key(u));
    if (!state.online) throw new TypeError('Failed to fetch');
    return new Response('from server: ' + key(u), { status: 200 });
  }
  const self = {
    location: new URL('https://lifehack.immotus.app/sw.js'),
    addEventListener: (t, f) => { handlers[t] = f; },
    skipWaiting: async () => { state.skipped = true; },
    clients: { claim: async () => { state.claimed = true; }, matchAll: async () => state.windows },
    registration: {},
  };
  const caches = {
    open: async (n) => cache(n),
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
  };
  const Request = class { constructor(url, o = {}) { this.url = new URL(url, 'https://lifehack.immotus.app').href; this.method = o.method || 'GET'; this.mode = o.mode || 'cors'; } };
  new Function('self', 'caches', 'fetch', 'Request', src)(self, caches, net, Request);
  const run = async (type, extra = {}) => { const waits = []; const e = { ...extra, waitUntil: (p) => waits.push(p) }; await handlers[type](e); await Promise.all(waits); return e; };
  const get = async (path, mode = 'cors', method = 'GET') => {
    let out = null; const waits = [];
    handlers.fetch({ request: new Request(path, { mode, method }), respondWith: (p) => { out = p; }, waitUntil: (p) => waits.push(p) });
    if (!out) return null; // not answered here: Chrome asks the server itself
    const res = await out; await Promise.all(waits); return res ? await res.text() : null;
  };
  return { state, stores, fetched, run, get, caches };
}

test('installs the whole copy, then opens offline from it', async () => {
  const c = chrome();
  await c.run('install');
  assert.ok(c.state.skipped, 'the first copy starts right away');
  await c.run('activate');
  c.state.online = false;
  assert.equal(await c.get('/', 'navigate'), 'from server: /');
  assert.equal(await c.get('/?from=home', 'navigate'), 'from server: /', 'the home screen icon opens the copy');
  assert.equal(await c.get('/js/app.js'), 'from server: /js/app.js');
  assert.equal(await c.get('/check', 'navigate'), 'from server: /check');
});

test('her information and the prototype always go to the server, never the copy', async () => {
  const c = chrome();
  await c.run('install'); await c.run('activate');
  assert.equal(await c.get('/api/sync'), null);
  assert.equal(await c.get('/api/sync', 'cors', 'POST'), null);
  assert.equal(await c.get('/ops', 'navigate'), null);
  assert.equal(await c.get('/prototype/', 'navigate'), null);
  assert.equal(await c.get('https://example.com/x.js'), null);
});

// Jen, Dec 1: no older Lifehack keeps running. A new version starts as soon as it's copied; a
// Lifehack open on the phone that knows (Dec 1 on) is told, and shows the update she can't skip;
// an older one, which can't answer, is reopened in the new version at once.
const win = (answers) => {
  const w = { url: 'https://lifehack.immotus.app/', told: 0, reopened: 0 };
  w.postMessage = (m, [port]) => { if (m.type === 'newVersion') { w.told++; if (answers) port.postMessage('ok'); } };
  w.navigate = async (u) => { w.reopened++; return w; };
  return w;
};
test('a new version starts at once: an open new Lifehack is told, an older one is reopened in it', async () => {
  const c = chrome();
  await c.run('install'); await c.run('activate');
  const d = chrome();
  for (const [n, m] of c.stores) d.stores.set(n.replace(/-app-.*/, '-app-0.0.1-old'), new Map(m));
  const knows = win(true), old = win(false);
  d.state.windows = [knows, old];
  await d.run('install');
  assert.ok(d.state.skipped, 'starts as soon as it is copied, without waiting for a tap');
  await d.run('activate');
  await new Promise((r) => setTimeout(r, 3300)); // just after it has started: a page can't open through one still starting
  assert.deepEqual([...d.stores.keys()].filter((k) => k.includes('-app-')).length, 1, 'only the new copy is kept');
  assert.ok(d.state.claimed);
  assert.equal(knows.told, 1); assert.equal(knows.reopened, 0, 'a version that knows shows the popup itself');
  assert.equal(old.reopened, 1, 'an older version is reopened in the new one');
});

test('the very first copy reopens nothing', async () => {
  const c = chrome();
  const w = win(false);
  c.state.windows = [w];
  await c.run('install'); await c.run('activate');
  assert.equal(w.told + w.reopened, 0);
});

test('the photo and PDF readers are kept after the first use, and only fetched again when they change', async () => {
  const c = chrome();
  await c.run('install'); await c.run('activate');
  const BIG = JSON.parse(/const BIG = (\{.*\});/.exec(made())[1]);
  const path = Object.keys(BIG).find((p) => p.endsWith('eng.traineddata'));
  assert.ok(!c.fetched.includes(path), 'not copied at install (15 MB)');
  await c.get(path);
  c.state.online = false;
  assert.equal(await c.get(path), 'from server: ' + path, 'kept for offline');
  // An old copy of a reader (a different fingerprint) goes at the next update.
  const keep = (await c.caches.open('lifehack-big'));
  await keep.put(path + '?v=old', new Response('old'));
  await c.run('activate');
  assert.equal(await keep.match(path + '?v=old'), undefined);
  assert.ok(await keep.match(`${path}?v=${BIG[path]}`));
});

test('the app starts the copy for every phone, and turning reminders off keeps it', () => {
  const session = readFileSync(new URL('../public/js/screens/session.js', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../public/js/screens/settings.js', import.meta.url), 'utf8');
  assert.match(session, /startInstall\(\)/);
  assert.doesNotMatch(session + settings, /\.unregister\(\)/, 'nothing removes the service worker');
});
