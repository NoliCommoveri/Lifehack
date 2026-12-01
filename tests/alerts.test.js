// Fix 19: helper alerts, the helper's view of her phones, and app versions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { sendDue } from '../worker/src/push.js';
import { checkStale, ALERT_TEXT } from '../worker/src/alerts.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { APP_VERSION } from '../public/js/config.js';
// The app sends its version with every sync and reminder list (the server turns an older app's saves down).
const withVersion = (path, b) => (b && typeof b === 'object' && /^\/api\/(sync|reminders)$/.test(path) && !('appVersion' in b) ? { ...b, appVersion: APP_VERSION } : b);


const ORIGIN = 'https://lifehack.immotus.app';
const HOUR = 3600 * 1000;
const sha256 = async (t) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// A push service that answers `status` and remembers who it was sent to.
const pushService = (status = 201) => { const sent = []; return { sent, fetchFn: async (url) => { sent.push(url); return new Response(null, { status }); } }; };
async function realKey() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  return btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function setup() {
  const env = { DB: fakeD1(), SETUP_SECRET: 's', ALLOWED_ORIGIN: ORIGIN };
  await applyPending(env.DB);
  const call = async (method, path, { body, token, secret } = {}) => {
    const headers = { Origin: ORIGIN, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-Setup-Secret'] = secret;
    const res = await worker.fetch(new Request('https://x' + path, { method, headers, body: body ? JSON.stringify(withVersion(path, body)) : undefined }), env);
    return { status: res.status, data: await res.json() };
  };
  const hh = (await call('POST', '/api/households', { secret: 's', body: { deviceName: 'Samsung SM-S731U', publicKey: 'pk', recoveryWrap: 'w', recoveryAuth: 'a' + Math.random().toString(36).slice(2) } })).data;
  // Jen's phone: a helper, approved and past the 24-hour wait.
  const helperToken = 'helper-token-' + Math.random().toString(36).slice(2);
  await env.DB.prepare(`INSERT INTO devices (id, household_id, token_hash, name, kind, public_key, created_at, approved_at, key_available_at, added_by)
    VALUES ('jen-phone-0001', ?1, ?2, 'Pixel 9', 'helper', 'pk', 1, 1, 1, ?3)`).bind(hh.householdId, await sha256(helperToken), hh.deviceId).run();
  const subscribe = async (token, endpoint) => call('POST', '/api/push/subscribe', { token, body: { endpoint, p256dh: await realKey(), auth: 'YXV0aHNlY3JldDEyMzQ1Ng' } });
  return { env, call, token: hh.token, momId: hh.deviceId, helperToken, subscribe };
}

test('each device reports its app version when it syncs; the helper sees her phones', async () => {
  const { call, token, helperToken, subscribe } = await setup();
  await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [], appVersion: '0.8.0' } });
  await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [], appVersion: '<b>bad</b>' } });
  await subscribe(token, 'https://fcm.googleapis.com/fcm/send/mom');
  const { devices } = (await call('GET', '/api/devices', { token: helperToken })).data;
  const mom = devices.find((d) => d.kind === 'owner');
  assert.equal(mom.appVersion, '0.8.0', 'a bad version is ignored, the last good one kept');
  assert.equal(mom.pushOn, true);
  assert.ok(mom.lastSyncAt > 0);
  const r = (await call('GET', '/api/reminders', { token: helperToken })).data;
  assert.deepEqual([r.sentWeek, r.failedWeek, r.lastSentAt], [0, 0, null]);
});

test("her reminders go to her phones only, never to the helper's", async () => {
  const { env, call, token, helperToken, subscribe } = await setup();
  await subscribe(token, 'https://fcm.googleapis.com/fcm/send/mom');
  await subscribe(helperToken, 'https://fcm.googleapis.com/fcm/send/jen');
  await call('POST', '/api/reminders', { token, body: { reminders: [{ at: Date.now() - 1000, text: 'Appointment today at 10:30 am', tag: 'a1' }] } });
  const ps = pushService(201);
  assert.deepEqual(await sendDue(env, { fetchFn: ps.fetchFn }), { due: 1, sent: 1, failed: 0 });
  assert.deepEqual(ps.sent, ['https://fcm.googleapis.com/fcm/send/mom']);
  assert.equal((await call('GET', '/api/reminders', { token: helperToken })).data.sentWeek, 1);
});

test("a reminder that doesn't reach her phone alerts the helper, at most once a day", async () => {
  const { env, call, token, helperToken, subscribe } = await setup();
  await subscribe(token, 'https://fcm.googleapis.com/fcm/send/mom');
  await subscribe(helperToken, 'https://fcm.googleapis.com/fcm/send/jen');
  const now = Date.now();
  await call('POST', '/api/reminders', { token, body: { reminders: [{ at: now - 1000, text: 'Event today at 5:00 pm', tag: 'b1' }, { at: now + 60_000, text: 'Event today at 6:00 pm', tag: 'b2' }] } });
  const sent = [];
  // Her phone's push service is failing (500); Jen's works.
  const fetchFn = async (url) => { sent.push(url); return new Response(null, { status: url.endsWith('/mom') ? 500 : 201 }); };
  assert.deepEqual(await sendDue(env, { now, fetchFn }), { due: 1, sent: 0, failed: 1 });
  assert.deepEqual(sent, ['https://fcm.googleapis.com/fcm/send/mom', 'https://fcm.googleapis.com/fcm/send/jen']);
  sent.length = 0;
  await sendDue(env, { now: now + 2 * 60_000, fetchFn });
  assert.deepEqual(sent, ['https://fcm.googleapis.com/fcm/send/mom'], 'no second alert the same day');
  const { devices } = (await call('GET', '/api/devices', { token: helperToken })).data;
  assert.ok(devices.find((d) => d.kind === 'owner').pushErrorAt);
  assert.equal((await call('GET', '/api/reminders', { token: helperToken })).data.failedWeek, 2);
});

test('a phone of hers that stops syncing for 48 hours alerts the helper once, until it syncs again', async () => {
  const { env, call, token, momId, helperToken, subscribe } = await setup();
  await call('POST', '/api/sync', { token, body: { cursor: 0, changes: [] } });
  const ps = pushService(201);
  // No helper signed up for alerts: nothing to send, nothing remembered.
  assert.equal(await checkStale(env, { now: Date.now() + 49 * HOUR, fetchFn: ps.fetchFn }), 0);
  await subscribe(helperToken, 'https://fcm.googleapis.com/fcm/send/jen');
  assert.equal(await checkStale(env, { now: Date.now() + 47 * HOUR, fetchFn: ps.fetchFn }), 0, 'not yet');
  assert.equal(await checkStale(env, { now: Date.now() + 49 * HOUR, fetchFn: ps.fetchFn }), 1);
  assert.deepEqual(ps.sent, ['https://fcm.googleapis.com/fcm/send/jen']);
  assert.equal(await checkStale(env, { now: Date.now() + 60 * HOUR, fetchFn: ps.fetchFn }), 0, 'once per problem');
  // It syncs again, then goes quiet again: a new alert.
  await env.DB.prepare('UPDATE devices SET last_sync_at = ?1 WHERE id = ?2').bind(Date.now() + 61 * HOUR, momId).run();
  assert.equal(await checkStale(env, { now: Date.now() + 100 * HOUR, fetchFn: ps.fetchFn }), 0);
  assert.equal(await checkStale(env, { now: Date.now() + 110 * HOUR, fetchFn: ps.fetchFn }), 1);
  // A helper's own phone going quiet never alerts anyone.
  await env.DB.prepare("UPDATE devices SET last_sync_at = 5 WHERE kind = 'helper'").run();
  assert.equal(await checkStale(env, { now: Date.now() + 111 * HOUR, fetchFn: ps.fetchFn }), 0);
});

test('alert words are generic: no names, no titles', () => {
  for (const t of Object.values(ALERT_TEXT)) {
    assert.doesNotMatch(t, /Samsung|Pixel|Dr\.|appointment/i);
    assert.ok(t.length < 120);
  }
});

test('the Help button pushes every helper phone with the screen name only, and is kept for her helper', async () => {
  const { env, call, token, helperToken, subscribe } = await setup();
  // No helper phone has alerts on yet: nothing reached, and she's told so.
  let r = await call('POST', '/api/help', { token, body: { screen: 'Today' } });
  assert.equal(r.status, 200);
  assert.deepEqual([r.data.reached, r.data.helpers], [0, 0]);
  await subscribe(token, 'https://fcm.googleapis.com/fcm/send/mom');
  await subscribe(helperToken, 'https://fcm.googleapis.com/fcm/send/jen');
  const ps = pushService(201);
  env.pushFetch = ps.fetchFn;
  r = await call('POST', '/api/help', { token, body: { screen: 'Medications' } });
  assert.deepEqual([r.data.reached, r.data.helpers], [1, 1]);
  assert.deepEqual(ps.sent, ['https://fcm.googleapis.com/fcm/send/jen'], 'never to her own phones');
  // A strange screen name is replaced, so nothing else rides along.
  await call('POST', '/api/help', { token, body: { screen: 'Dr. Patel <b>' } });
  const list = (await call('GET', '/api/help', { token: helperToken })).data.requests;
  assert.deepEqual(list.map((x) => [x.screen, x.reached]), [['Lifehack', 1], ['Medications', 1], ['Today', 0]]);
  // Only her own phones ask for help.
  assert.equal((await call('POST', '/api/help', { token: helperToken, body: { screen: 'Today' } })).status, 403);
});

test('a helper phone can save changes once it says so', async () => {
  const { call, helperToken } = await setup();
  const change = { id: 'rec-helper-0001', hlc: '1764600000000-00000-jen', deleted: false, ct: 'Y2lwaGVy' };
  assert.equal((await call('POST', '/api/sync', { token: helperToken, body: { cursor: 0, changes: [change] } })).status, 403);
  const ok = await call('POST', '/api/sync', { token: helperToken, body: { cursor: 0, helperEdit: true, changes: [change] } });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.changes.some((c) => c.id === 'rec-helper-0001'));
});
