import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptPayload, vapidHeader, vapidKeys, b64u, unb64u, allowedEndpoint, sendDue } from '../worker/src/push.js';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { APP_VERSION } from '../public/js/config.js';
// The app sends its version with every sync and reminder list (the server turns an older app's saves down).
const withVersion = (path, b) => (b && typeof b === 'object' && /^\/api\/(sync|reminders)$/.test(path) && !('appVersion' in b) ? { ...b, appVersion: APP_VERSION } : b);


const enc = new TextEncoder();
async function hkdf(salt, ikm, info, n) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8));
}
// What the phone's browser does with a push (RFC 8291), written separately from the sender.
async function phone() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: b64u(pub), auth: b64u(auth),
    async open(body) {
      const salt = body.slice(0, 16), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
      assert.equal(new DataView(body.buffer, body.byteOffset).getUint32(16), 4096);
      const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, pair.privateKey, 256));
      const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...pub, ...asPub]);
      const ikm = await hkdf(auth, shared, info, 32);
      const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
      const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
      const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
      const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ct));
      assert.equal(plain[plain.length - 1], 2, 'last-record delimiter');
      return new TextDecoder().decode(plain.slice(0, -1));
    },
  };
}

test('a push payload opens on the phone, and only there', async () => {
  const p = await phone(), other = await phone();
  const body = await encryptPayload('{"body":"Appointment today at 10:30 am"}', p.p256dh, p.auth);
  assert.equal(await p.open(body), '{"body":"Appointment today at 10:30 am"}');
  await assert.rejects(() => other.open(body));
});

test('VAPID: keys are made once and kept; the signature checks out', async () => {
  const db = fakeD1(); await applyPending(db);
  const k1 = await vapidKeys(db), k2 = await vapidKeys(db);
  assert.equal(k1.publicKey, k2.publicKey);
  const h = await vapidHeader('https://fcm.googleapis.com/fcm/send/abc', k1, 'https://lifehack.immotus.app', 1_800_000_000_000);
  const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(h);
  assert.equal(k, k1.publicKey);
  const [hd, cl, sig] = jwt.split('.');
  const claims = JSON.parse(new TextDecoder().decode(unb64u(cl)));
  assert.deepEqual(claims, { aud: 'https://fcm.googleapis.com', exp: 1_800_000_000 + 12 * 3600, sub: 'https://lifehack.immotus.app' });
  const pub = await crypto.subtle.importKey('raw', unb64u(k1.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64u(sig), enc.encode(`${hd}.${cl}`)));
});

test('only real push services can be subscribed', () => {
  assert.ok(allowedEndpoint('https://fcm.googleapis.com/fcm/send/xyz'));
  assert.ok(!allowedEndpoint('https://evil.example/fcm.googleapis.com'));
  assert.ok(!allowedEndpoint('http://fcm.googleapis.com/x'));
  assert.ok(!allowedEndpoint('https://169.254.169.254/'));
});

// ---------- through the Worker ----------
const ORIGIN = 'https://lifehack.immotus.app';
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
  const hh = (await call('POST', '/api/households', { secret: 's', body: { deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'w', recoveryAuth: 'a' + Math.random().toString(36).slice(2) } })).data;
  return { env, call, token: hh.token };
}

test('her phone subscribes, uploads its list, and the 5-minute sender sends what is due', async () => {
  const { env, call, token } = await setup();
  const p = await phone();
  assert.equal((await call('GET', '/api/push/key', { token })).data.publicKey.length, 87);
  assert.equal((await call('POST', '/api/push/subscribe', { token, body: { endpoint: 'https://evil.example/x', p256dh: p.p256dh, auth: p.auth } })).status, 400);
  assert.equal((await call('POST', '/api/push/subscribe', { token, body: { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: p.p256dh, auth: p.auth } })).status, 200);

  const now = Date.now();
  assert.equal((await call('POST', '/api/reminders', { token, body: { reminders: [{ at: now + 60_000, text: 'Dr. Patel <script>', tag: 't1' }] } })).data.error, 'bad_reminder');
  const list = [
    { at: now - 60_000, text: 'Appointment today at 10:30 am', tag: 'a1' },
    { at: now + 3_600_000, text: 'Something to do today', tag: 'a2' },
  ];
  assert.equal((await call('POST', '/api/reminders', { token, body: { reminders: list } })).status, 200);
  assert.equal((await call('GET', '/api/reminders', { token })).data.queued, 2);

  const sent = [];
  const fetchFn = async (url, init) => { sent.push({ url, init }); return new Response(null, { status: 201 }); };
  const r = await sendDue(env, { fetchFn });
  assert.deepEqual(r, { due: 1, sent: 1, failed: 0 });
  assert.equal(sent[0].url, 'https://fcm.googleapis.com/fcm/send/abc');
  assert.match(sent[0].init.headers.Authorization, /^vapid t=/);
  assert.deepEqual(JSON.parse(await p.open(new Uint8Array(sent[0].init.body))), { title: 'Lifehack', body: 'Appointment today at 10:30 am', tag: 'a1' });
  assert.deepEqual(await sendDue(env, { fetchFn }), { due: 0, sent: 0, failed: 0 }, 'never sent twice');

  // Uploading the same list again doesn't queue the one already sent.
  await call('POST', '/api/reminders', { token, body: { reminders: list } });
  assert.equal((await call('GET', '/api/reminders', { token })).data.queued, 1);
});

test('a phone whose push address is gone is dropped; very late reminders are not sent', async () => {
  const { env, call, token } = await setup();
  const p = await phone();
  await call('POST', '/api/push/subscribe', { token, body: { endpoint: 'https://fcm.googleapis.com/fcm/send/gone', p256dh: p.p256dh, auth: p.auth } });
  await call('POST', '/api/reminders', { token, body: { reminders: [{ at: Date.now() - 1000, text: 'Event today at 5:00 pm', tag: 'b1' }] } });
  const r = await sendDue(env, { fetchFn: async () => new Response(null, { status: 410 }) });
  assert.deepEqual(r, { due: 1, sent: 0, failed: 1 });
  assert.equal((await call('GET', '/api/reminders', { token })).data.subscribed, false);
  const late = await sendDue(env, { now: Date.now() + 7 * 3600 * 1000, fetchFn: async () => assert.fail('nothing to send') });
  assert.equal(late.due, 0);
});

test('helper phones can get pushes but only her phones upload the list', async () => {
  const { env, call, token } = await setup();
  await env.DB.prepare("UPDATE devices SET kind = 'helper'").run();
  assert.equal((await call('POST', '/api/reminders', { token, body: { reminders: [] } })).data.error, 'owner_only');
  assert.equal((await call('GET', '/api/reminders', { token })).status, 200);
});
