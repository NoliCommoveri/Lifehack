import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { APP_VERSION } from '../public/js/config.js';
// The app sends its version with every sync and reminder list (the server turns an older app's saves down).
const withVersion = (path, b) => (b && typeof b === 'object' && /^\/api\/(sync|reminders)$/.test(path) && !('appVersion' in b) ? { ...b, appVersion: APP_VERSION } : b);


const ORIGIN = 'https://lifehack.immotus.app';
function setup() {
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: ORIGIN };
  const migrated = applyPending(env.DB); // as Jen's Apply pending on /ops would
  const call = async (method, path, { body, token, secret, ip } = {}) => {
    const headers = { Origin: ORIGIN, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-Setup-Secret'] = secret;
    await migrated;
    if (ip) headers['CF-Connecting-IP'] = ip;
    const res = await worker.fetch(new Request('https://api.example' + path, { method, headers, body: body ? JSON.stringify(withVersion(path, body)) : undefined }), env);
    return { status: res.status, data: await res.json(), headers: res.headers };
  };
  return { env, call };
}
const newHousehold = (call, recoveryAuth = 'auth-' + Math.random().toString(36).slice(2)) =>
  call('POST', '/api/households', { secret: 's3cret', body: { deviceName: 'Mom S26 FE', publicKey: 'pk', recoveryWrap: 'rwrap', recoveryAuth } });
const hlc = (ms, dev = 'devA') => `${String(ms).padStart(13, '0')}-00000-${dev}`;

test('the setup link can be checked first, and guessing it is limited', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/api/invite/check', { secret: 's3cret', ip: '1.1.1.1' })).status, 200);
  assert.equal((await call('POST', '/api/invite/check', { secret: 'nope', ip: '1.1.1.1' })).data.error, 'not_invited');
  assert.equal((await call('POST', '/api/invite/check', { ip: '1.1.1.1' })).status, 403);
  for (let i = 0; i < 17; i++) await call('POST', '/api/invite/check', { secret: 'nope', ip: '1.1.1.1' });
  assert.equal((await call('POST', '/api/invite/check', { secret: 's3cret', ip: '1.1.1.1' })).status, 429);
  assert.equal((await call('POST', '/api/invite/check', { secret: 's3cret', ip: '2.2.2.2' })).status, 200);
});

test('creating a household needs the invite secret', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/api/households', { secret: 'wrong', body: {} })).status, 403);
  const r = await newHousehold(call);
  assert.equal(r.status, 201);
  assert.ok(r.data.token && r.data.householdId);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
});

test('sync needs a valid device token', async () => {
  const { call } = setup();
  assert.equal((await call('POST', '/api/sync', { body: {} })).status, 401);
  assert.equal((await call('POST', '/api/sync', { token: 'nope', body: {} })).status, 401);
});

test('push, pull, newer edit wins, tombstones, cursors', async () => {
  const { call } = setup();
  const { token } = (await newHousehold(call)).data;
  let r = await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [
    { id: 'rec-aaaaaaaa', hlc: hlc(1000), ct: 'v1.one' },
    { id: 'rec-bbbbbbbb', hlc: hlc(1000), ct: 'v1.two' },
  ] } });
  assert.equal(r.status, 200);
  assert.equal(r.data.changes.length, 2);
  const cursor = r.data.cursor;

  // An older edit from a phone with a slow clock does not overwrite.
  r = await call('POST', '/api/sync', { token, body: { cursor, changes: [{ id: 'rec-aaaaaaaa', hlc: hlc(500, 'devB'), ct: 'v1.stale' }] } });
  assert.equal(r.data.changes.length, 0);

  // A newer edit and a delete do.
  r = await call('POST', '/api/sync', { token, body: { cursor, changes: [
    { id: 'rec-aaaaaaaa', hlc: hlc(2000), ct: 'v1.newer' },
    { id: 'rec-bbbbbbbb', hlc: hlc(2000), deleted: true },
  ] } });
  const byId = Object.fromEntries(r.data.changes.map((c) => [c.id, c]));
  assert.equal(byId['rec-aaaaaaaa'].ct, 'v1.newer');
  assert.equal(byId['rec-bbbbbbbb'].deleted, true);
  assert.equal(byId['rec-bbbbbbbb'].ct, null);

  // A fresh device (cursor 0) gets the current state only.
  r = await call('POST', '/api/sync', { token, body: { cursor: 0 } });
  assert.equal(r.data.changes.length, 2);
});

test('bad changes are refused one by one, and the rest are kept (Session 1 step 3)', async () => {
  const { call } = setup();
  const { token } = (await newHousehold(call)).data;
  const r = await call('POST', '/api/sync', { token, body: { changes: [
    { id: '../x', hlc: hlc(1), ct: 'a' },
    { id: 'rec-cccccccc', hlc: 'yesterday', ct: 'a' },
    { id: 'rec-big00000', hlc: hlc(1), ct: 'v1.' + 'x'.repeat(64 * 1024) },
    { id: 'rec-badbase0', hlc: hlc(1), ct: 'v1.a', base: 'nope' },
    { id: 'rec-fine0000', hlc: hlc(1), ct: 'v1.fine' },
  ] } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.refused, ['../x', 'rec-cccccccc', 'rec-big00000', 'rec-badbase0']);
  assert.deepEqual(r.data.changes.map((c) => c.id), ['rec-fine0000']);
});

test('a change sent with the version it was made from is kept only if that is still the stored one', async () => {
  const { call } = setup();
  const { token } = (await newHousehold(call)).data;
  const send = async (c) => (await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [c] } })).data;
  let r = await send({ id: 'bill-aaaaaaaa', hlc: hlc(1000, 'a'), ct: 'v1.a1', base: '' });
  assert.deepEqual(r.rejected, []);
  // A second phone also adding it new is turned down, and gets the first one back.
  r = await send({ id: 'bill-aaaaaaaa', hlc: hlc(2000, 'b'), ct: 'v1.b1', base: '' });
  assert.deepEqual(r.rejected.map((x) => x.ct), ['v1.a1']);
  // Made from the stored version: kept.
  r = await send({ id: 'bill-aaaaaaaa', hlc: hlc(3000, 'b'), ct: 'v1.b2', base: hlc(1000, 'a') });
  assert.deepEqual(r.rejected, []);
  // Made from an older one: turned down, even with a newer stamp.
  r = await send({ id: 'bill-aaaaaaaa', hlc: hlc(4000, 'a'), ct: 'v1.a2', base: hlc(1000, 'a') });
  assert.deepEqual(r.rejected.map((x) => [x.hlc, x.ct]), [[hlc(3000, 'b'), 'v1.b2']]);
});

test('households are kept apart', async () => {
  const { call } = setup();
  const a = (await newHousehold(call)).data.token, b = (await newHousehold(call)).data.token;
  await call('POST', '/api/sync', { token: a, body: { changes: [{ id: 'rec-dddddddd', hlc: hlc(1), ct: 'v1.mom' }] } });
  const r = await call('POST', '/api/sync', { token: b, body: { cursor: 0 } });
  assert.equal(r.data.changes.length, 0);
});

test('pages outside /api/ are served from the app files', async () => {
  const env = { ASSETS: { fetch: async (r) => new Response('app:' + new URL(r.url).pathname) } };
  const res = await worker.fetch(new Request('https://x.example/index.html'), env);
  assert.equal(await res.text(), 'app:/index.html');
});

test('without the sync database, the API says sync is not set up', async () => {
  const health = await worker.fetch(new Request('https://x.example/api/health'), {});
  assert.deepEqual(await health.json(), { ok: true, sync: false, maintenance: false });
  const res = await worker.fetch(new Request('https://x.example/api/sync', { method: 'POST', body: '{}' }), {});
  assert.equal(res.status, 503);
});

// ---------- restore and recovery sheet (Fix 1, 16) ----------

test('the recovery sheet finds the household and adds this phone as hers', async () => {
  const { call } = setup();
  const { householdId, token } = (await newHousehold(call, 'sheet-secret')).data;
  await call('POST', '/api/sync', { token, body: { changes: [{ id: 'rec-eeeeeeee', hlc: hlc(1), ct: 'v1.data' }] } });

  assert.equal((await call('POST', '/api/restore', { body: { recoveryAuth: 'wrong-secret', deviceName: 'New phone', publicKey: 'pk2' } })).status, 404);
  const r = await call('POST', '/api/restore', { body: { recoveryAuth: 'sheet-secret', deviceName: 'New phone', publicKey: 'pk2' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.householdId, householdId);
  assert.equal(r.data.recoveryWrap, 'rwrap');
  const pulled = await call('POST', '/api/sync', { token: r.data.token, body: { cursor: 0 } });
  assert.equal(pulled.data.changes[0].ct, 'v1.data');
  const { devices } = (await call('GET', '/api/devices', { token })).data;
  assert.deepEqual(devices.map((d) => [d.name, d.addedBy]), [['Mom S26 FE', 'setup'], ['New phone', 'recovery']]);
});

test('restoring is limited to 10 tries an hour from one address', async () => {
  const { call } = setup();
  for (let i = 0; i < 10; i++) assert.equal((await call('POST', '/api/restore', { ip: '1.2.3.4', body: { recoveryAuth: 'guess' + i, deviceName: 'x', publicKey: 'pk' } })).status, 404);
  assert.equal((await call('POST', '/api/restore', { ip: '1.2.3.4', body: { recoveryAuth: 'guess', deviceName: 'x', publicKey: 'pk' } })).status, 429);
  assert.equal((await call('POST', '/api/restore', { ip: '5.6.7.8', body: { recoveryAuth: 'guess', deviceName: 'x', publicKey: 'pk' } })).status, 404);
});

test('a new sheet replaces the old one everywhere', async () => {
  const { call } = setup();
  const { token } = (await newHousehold(call, 'old-sheet')).data;
  assert.equal((await call('POST', '/api/recovery', { token, body: { recoveryAuth: 'new-sheet', recoveryWrap: 'newwrap' } })).status, 200);
  assert.equal((await call('GET', '/api/recovery', { token })).data.recoveryWrap, 'newwrap');
  assert.equal((await call('POST', '/api/restore', { body: { recoveryAuth: 'old-sheet', deviceName: 'x', publicKey: 'pk' } })).status, 404);
  assert.equal((await call('POST', '/api/restore', { body: { recoveryAuth: 'new-sheet', deviceName: 'x', publicKey: 'pk' } })).data.recoveryWrap, 'newwrap');
});

// ---------- pairing (Fix 2) ----------

async function invite(call, token, kind = 'owner') { return (await call('POST', '/api/pair/invite', { token, body: { kind } })).data; }
const claim = (call, code, name = 'Tablet') => call('POST', '/api/pair/claim', { body: { code, deviceName: name, publicKey: 'newpk' } });

test('pairing: code, claim, her Yes, then the new device gets its key and syncs', async () => {
  const { call } = setup();
  const mom = (await newHousehold(call)).data;
  const inv = await invite(call, mom.token);
  assert.match(inv.code, /^[0-9A-HJKMNP-TV-Z]{8}$/);

  // Typed in lower case with a space, and with an O for a 0: still works.
  const typed = (inv.code.slice(0, 4) + ' ' + inv.code.slice(4)).toLowerCase().replace(/0/g, 'o');
  const c = await claim(call, typed);
  assert.equal(c.status, 201);
  assert.equal(c.data.householdId, mom.householdId);
  assert.equal((await claim(call, inv.code)).status, 404, 'a code works once');

  // Waiting: can't sync yet, and her phone sees it with its public key.
  assert.equal((await call('GET', '/api/pair/status', { token: c.data.token })).data.state, 'waiting');
  assert.equal((await call('POST', '/api/sync', { token: c.data.token, body: {} })).data.error, 'not_approved');
  const pending = (await call('GET', '/api/pair/pending', { token: mom.token })).data.devices;
  assert.deepEqual(pending.map((d) => [d.name, d.publicKey, d.kind]), [['Tablet', 'newpk', 'owner']]);

  const ok = await call('POST', '/api/pair/approve', { token: mom.token, body: { deviceId: c.data.deviceId, wrap: { epk: 'epk1', data: 'wrapped1' } } });
  assert.equal(ok.status, 200);
  const st = (await call('GET', '/api/pair/status', { token: c.data.token })).data;
  assert.equal(st.state, 'ready');
  assert.deepEqual(st.wrap, { epk: 'epk1', data: 'wrapped1' });
  assert.equal(st.recoveryWrap, 'rwrap');
  assert.equal((await call('POST', '/api/sync', { token: c.data.token, body: {} })).status, 200);
  assert.equal((await call('GET', '/api/pair/pending', { token: mom.token })).data.devices.length, 0);
});

test('a helper gets the key as soon as she says Yes (no wait, Jen, Dec 2), and is read-only', async () => {
  const { call } = setup();
  const mom = (await newHousehold(call)).data;
  const c = (await claim(call, (await invite(call, mom.token, 'helper')).code, "Jen's phone")).data;
  assert.equal(c.kind, 'helper');
  const ok = (await call('POST', '/api/pair/approve', { token: mom.token, body: { deviceId: c.deviceId, wrap: { epk: 'e', data: 'w' } } })).data;
  assert.ok(ok.keyAvailableAt <= Date.now());
  const st = (await call('GET', '/api/pair/status', { token: c.token })).data;
  assert.equal(st.state, 'ready');
  assert.equal(st.wrap.data, 'w');
  assert.equal((await call('POST', '/api/sync', { token: c.token, body: {} })).status, 200);
  assert.equal((await call('POST', '/api/sync', { token: c.token, body: { changes: [{ id: 'rec-ffffffff', hlc: hlc(1), ct: 'x' }] } })).data.error, 'helper_read_only');
  assert.equal((await call('POST', '/api/pair/invite', { token: c.token, body: {} })).data.error, 'owner_only');
  // Having had the key, it can only be removed with a new key.
  assert.equal((await call('POST', '/api/devices/remove', { token: mom.token, body: { deviceId: c.deviceId } })).data.error, 'rekey_needed');
});

test('a helper asks from their own phone, and she taps Accept or No thanks (Jen, Dec 2)', async (t) => {
  const { call } = setup();
  const mom = (await newHousehold(call)).data, other = (await newHousehold(call)).data;
  const ask = (await call('POST', '/api/pair/ask', { body: { deviceName: "Jen's phone", publicKey: 'pubJen' } })).data;
  assert.equal(ask.code.length, 8);
  assert.equal((await call('GET', '/api/pair/status', { token: ask.token })).data.state, 'waiting');
  // A wrong code, or anyone but her own phone, finds nothing.
  assert.equal((await call('POST', '/api/pair/asked', { token: mom.token, body: { code: 'ZZZZZZZZ' } })).status, 404);
  const who = (await call('POST', '/api/pair/asked', { token: mom.token, body: { code: ask.code.toLowerCase() } })).data;
  assert.deepEqual(who, { name: "Jen's phone", publicKey: 'pubJen' });
  // Accept: the phone joins her household, and gets the key once her phone locks it for it.
  const took = (await call('POST', '/api/pair/answer', { token: mom.token, body: { code: ask.code, accept: true } })).data;
  assert.deepEqual(took.device, { id: ask.deviceId, name: "Jen's phone", kind: 'helper', publicKey: 'pubJen' });
  assert.equal((await call('POST', '/api/pair/answer', { token: other.token, body: { code: ask.code, accept: true } })).status, 404, 'taken once');
  assert.equal((await call('GET', '/api/pair/status', { token: ask.token })).data.state, 'waiting');
  await call('POST', '/api/pair/approve', { token: mom.token, body: { deviceId: ask.deviceId, wrap: { epk: 'e', data: 'w' } } });
  const st = (await call('GET', '/api/pair/status', { token: ask.token })).data;
  assert.equal(st.state, 'ready');
  assert.equal(st.householdId, mom.householdId);
  assert.equal(st.wrap.data, 'w');
  assert.equal((await call('POST', '/api/sync', { token: ask.token, body: {} })).status, 200);
  const listed = (await call('GET', '/api/devices', { token: mom.token })).data.devices.find((d) => d.id === ask.deviceId);
  assert.equal(listed.kind, 'helper');
  // The helper's phone can't answer for her.
  const ask2 = (await call('POST', '/api/pair/ask', { body: { deviceName: 'Someone', publicKey: 'pubX' } })).data;
  assert.equal((await call('POST', '/api/pair/answer', { token: ask.token, body: { code: ask2.code, accept: true } })).data.error, 'owner_only');
  // No thanks: the asking phone hears No, and the link stops working.
  assert.equal((await call('POST', '/api/pair/answer', { token: mom.token, body: { code: ask2.code, accept: false } })).status, 200);
  assert.equal((await call('GET', '/api/pair/status', { token: ask2.token })).data.state, 'refused');
  assert.equal((await call('POST', '/api/pair/asked', { token: mom.token, body: { code: ask2.code } })).status, 404);
  // A link works for 3 days.
  const ask3 = (await call('POST', '/api/pair/ask', { body: { deviceName: 'Late', publicKey: 'pubL' } })).data;
  const realNow = Date.now;
  t.after(() => { Date.now = realNow; });
  Date.now = () => realNow() + 3 * 24 * 3600 * 1000 + 1000;
  assert.equal((await call('POST', '/api/pair/asked', { token: mom.token, body: { code: ask3.code } })).status, 404);
  assert.equal((await call('GET', '/api/pair/status', { token: ask3.token })).data.state, 'expired');
});

test('saying No, expired codes, and other households', async (t) => {
  const { call } = setup();
  const mom = (await newHousehold(call)).data, other = (await newHousehold(call)).data;
  const c = (await claim(call, (await invite(call, mom.token)).code)).data;

  // Another household can't approve or see it.
  assert.equal((await call('POST', '/api/pair/approve', { token: other.token, body: { deviceId: c.deviceId, wrap: { epk: 'e', data: 'w' } } })).status, 404);
  assert.equal((await call('GET', '/api/pair/pending', { token: other.token })).data.devices.length, 0);

  assert.equal((await call('POST', '/api/pair/refuse', { token: mom.token, body: { deviceId: c.deviceId } })).status, 200);
  assert.equal((await call('GET', '/api/pair/status', { token: c.token })).data.state, 'refused');
  assert.equal((await call('POST', '/api/devices/remove', { token: mom.token, body: { deviceId: mom.deviceId } })).data.error, 'cannot_remove_self');

  const inv = await invite(call, mom.token);
  const realNow = Date.now;
  t.after(() => { Date.now = realNow; });
  Date.now = () => realNow() + 16 * 60 * 1000;
  assert.equal((await claim(call, inv.code)).status, 404, 'codes run out after 15 minutes');
});

test('claiming codes is limited per address', async () => {
  const { call } = setup();
  for (let i = 0; i < 20; i++) await call('POST', '/api/pair/claim', { ip: '9.9.9.9', body: { code: 'AAAAAAAA', deviceName: 'x', publicKey: 'pk' } });
  assert.equal((await call('POST', '/api/pair/claim', { ip: '9.9.9.9', body: { code: 'AAAAAAAA', deviceName: 'x', publicKey: 'pk' } })).status, 429);
});

test('sync counts its data use by month, sizes only, for /ops', async () => {
  const { env, call } = setup();
  const { token } = (await newHousehold(call)).data;
  await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [{ id: 'rec-cccccccc', hlc: hlc(5000), ct: 'v1.' + 'x'.repeat(300) }] } });
  await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [] } });
  const row = await env.DB.prepare('SELECT * FROM sync_usage').first();
  assert.equal(row.month, new Date().toISOString().slice(0, 7));
  assert.equal(row.syncs, 2);
  assert.ok(row.bytes_in > 300 && row.bytes_out > 600);
});
