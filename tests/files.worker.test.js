import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { fakeR2 } from './fake-r2.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';

const ORIGIN = 'https://lifehack.immotus.app';
async function setup({ files = true } = {}) {
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: ORIGIN, ...(files ? { FILES: fakeR2() } : {}) };
  await applyPending(env.DB);
  const call = async (method, path, { token, body, headers = {} } = {}) => {
    const h = { Origin: ORIGIN, ...headers };
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await worker.fetch(new Request('https://api.example' + path, { method, headers: h, body }), env);
    const ct = res.headers.get('Content-Type') || '';
    return { status: res.status, data: ct.includes('json') ? await res.json() : new Uint8Array(await res.arrayBuffer()) };
  };
  const hh = await call('POST', '/api/households', { headers: { 'X-Setup-Secret': 's3cret', 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'rw', recoveryAuth: 'ra-' + Math.random().toString(36).slice(2) }) });
  return { env, call, token: hh.data.token, householdId: hh.data.householdId };
}

test('a locked photo goes up, comes back the same, and is stored under her household', async () => {
  const { env, call, token, householdId } = await setup();
  const bytes = new Uint8Array([1, 2, 3, 250, 251]);
  const put = await call('PUT', '/api/files/receipt0001abc', { token, body: bytes });
  assert.equal(put.status, 200);
  assert.ok(env.FILES.objects.has(`${householdId}/receipt0001abc`));
  const got = await call('GET', '/api/files/receipt0001abc', { token });
  assert.deepEqual([...got.data], [...bytes]);
  const h = await healthCheck(env);
  assert.equal(h.files.n, 1); assert.equal(h.files.bytes, 5); assert.equal(h.filesBound, true);
  assert.equal((await call('DELETE', '/api/files/receipt0001abc', { token })).status, 200);
  assert.equal((await call('GET', '/api/files/receipt0001abc', { token })).status, 404);
  assert.equal((await healthCheck(env)).files.n, 0);
});

test('files need a device, a good id, and stay inside the household', async () => {
  const a = await setup();
  assert.equal((await a.call('GET', '/api/files/receipt0001abc')).status, 401);
  assert.equal((await a.call('PUT', '/api/files/bad id!', { token: a.token, body: new Uint8Array([1]) })).status, 404);
  assert.equal((await a.call('PUT', '/api/files/receipt0001abc', { token: a.token, body: new Uint8Array(0) })).status, 400);
  await a.call('PUT', '/api/files/receipt0001abc', { token: a.token, body: new Uint8Array([9]) });
  // Another household with the same file id gets its own, separate copy.
  const hh2 = await a.call('POST', '/api/households', { headers: { 'X-Setup-Secret': 's3cret', 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceName: 'Other', publicKey: 'pk', recoveryWrap: 'rw', recoveryAuth: 'other-ra' }) });
  assert.equal((await a.call('GET', '/api/files/receipt0001abc', { token: hh2.data.token })).status, 404);
});

test('without the photo bucket, files say so and nothing else breaks', async () => {
  const { call, token, env } = await setup({ files: false });
  const r = await call('PUT', '/api/files/receipt0001abc', { token, body: new Uint8Array([1]) });
  assert.equal(r.status, 503); assert.equal(r.data.error, 'files_not_set_up');
  assert.equal((await healthCheck(env)).filesBound, false);
});
