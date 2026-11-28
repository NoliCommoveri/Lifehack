import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';

const ORIGIN = 'https://lifehack.meta-suchon66.workers.dev';
function setup() {
  const env = { DB: fakeD1(new URL('../worker/schema.sql', import.meta.url)), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: ORIGIN };
  const call = async (method, path, { body, token, secret } = {}) => {
    const headers = { Origin: ORIGIN, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-Setup-Secret'] = secret;
    const res = await worker.fetch(new Request('https://api.example' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, data: await res.json(), headers: res.headers };
  };
  return { env, call };
}
const newHousehold = (call) => call('POST', '/api/households', { secret: 's3cret', body: { deviceName: 'Mom S26 FE', publicKey: 'pk', recoveryWrap: 'r' } });
const hlc = (ms, dev = 'devA') => `${String(ms).padStart(13, '0')}-00000-${dev}`;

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

test('bad input is refused', async () => {
  const { call } = setup();
  const { token } = (await newHousehold(call)).data;
  assert.equal((await call('POST', '/api/sync', { token, body: { changes: [{ id: '../x', hlc: hlc(1), ct: 'a' }] } })).status, 400);
  assert.equal((await call('POST', '/api/sync', { token, body: { changes: [{ id: 'rec-cccccccc', hlc: 'yesterday', ct: 'a' }] } })).status, 400);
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
  assert.deepEqual(await health.json(), { ok: true, sync: false });
  const res = await worker.fetch(new Request('https://x.example/api/sync', { method: 'POST', body: '{}' }), {});
  assert.equal(res.status, 503);
});
