import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from './fake-d1.js';
import worker from '../worker/src/index.js';

const go = (env, path, { method = 'GET', form, cookie } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  const body = form ? new URLSearchParams(form) : undefined;
  return worker.fetch(new Request('https://lifehack.example' + path, { method, headers, body, redirect: 'manual' }), env);
};
async function signIn(env) {
  const res = await go(env, '/ops/login', { method: 'POST', form: { token: env.OPS_TOKEN } });
  assert.equal(res.status, 303);
  return res.headers.get('set-cookie').split(';')[0];
}

test('/ops stays closed until OPS_TOKEN is set, and says how to set it', async () => {
  const res = await go({ DB: fakeD1() }, '/ops');
  assert.equal(res.status, 503);
  assert.match(await res.text(), /Variables and Secrets/);
});

test('/ops needs the token; a wrong one is refused', async () => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken' };
  assert.match(await (await go(env, '/ops')).text(), /Ops token/);
  assert.match(await (await go(env, '/ops/login', { method: 'POST', form: { token: 'nope' } })).text(), /did not match/);
  assert.match(await (await go(env, '/ops', { cookie: 'ops_session=123.abc' })).text(), /Ops token/);
  const cookie = await signIn(env);
  assert.match(cookie, /^ops_session=\d+\.[0-9a-f]{64}$/);
});

test('opening /ops applies new migrations by itself, then shows health and counts', async () => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken', SETUP_SECRET: 's' };
  const cookie = await signIn(env);
  let html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /Database is up to date/);
  assert.match(html, /0001<\/code><\/td><td>schema<\/td>\s*<td class="ok">applied/);
  assert.match(html, /Apply pending \(0\)/);
  assert.match(html, /Secret <code>SETUP_SECRET<\/code> set<\/td><td><span class="ok">yes/);
  assert.match(html, /Not synced in 48 hours/);

  const created = await worker.fetch(new Request('https://x.example/api/households', { method: 'POST', headers: { 'X-Setup-Secret': 's' },
    body: JSON.stringify({ deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'w', recoveryAuth: 'a' }) }), env);
  assert.equal(created.status, 201);
  html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /<code>households<\/code><\/td><td>1</);
  assert.doesNotMatch(html, /Phone/, 'no device names on /ops');
});

test('when a migration failed by itself, /ops says so and Apply pending shows the error', async (t) => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken' };
  await env.DB.prepare('CREATE TABLE records (household_id TEXT, id TEXT)').run();
  t.mock.method(console, 'error', () => {});
  const cookie = await signIn(env);
  let html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /one still pending here failed/);
  assert.match(html, /Apply pending \(13\)/); // 0001 failed, so the later ones wait behind it
  html = await (await go(env, '/ops/migrate', { method: 'POST', cookie })).text();
  assert.match(html, /Failed on <code>0001<\/code>/);
  assert.match(html, /no such column: seq/);
});

test('/ops allows no script', async () => {
  const res = await go({ OPS_TOKEN: 't' }, '/ops');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
  assert.doesNotMatch(res.headers.get('content-security-policy'), /script-src/);
});

test('/ops shows sync data use by month, sizes only', async () => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken' };
  const cookie = await signIn(env);
  await go(env, '/ops', { cookie }); // builds the tables
  await env.DB.prepare("INSERT INTO sync_usage (month, syncs, bytes_in, bytes_out) VALUES ('2026-11', 40, 20480, 1048576)").run();
  const html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /Data use \(sync\)/);
  assert.match(html, /2026-11<\/td><td>40<\/td><td>20.0 KB<\/td><td>1.00 MB/);
});

test('/ops shows reminder health, counts only', async () => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken' };
  const cookie = await signIn(env);
  await go(env, '/ops', { cookie });
  const html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /<h2>Reminders<\/h2>/);
  assert.match(html, /Reminders waiting to send<\/td><td>0/);
  assert.match(html, /Reminder sender last ran<\/td><td><span class="muted">not yet/);
});

test('/ops shows the Help button, counts only', async () => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken' };
  const cookie = await signIn(env);
  await go(env, '/ops', { cookie });
  await env.DB.prepare("INSERT INTO households (id, seq, recovery_auth_hash, created_at) VALUES ('h1', 0, 'x', 1)").run();
  await env.DB.prepare("INSERT INTO help_requests (household_id, device_id, screen, at, reached) VALUES ('h1', 'd1', 'Today', ?1, 0)").bind(Date.now()).run();
  const html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /Help asked for in the last 7 days<\/td><td>1/);
  assert.match(html, /reached no helper phone<\/td><td><span class="bad">1/);
  assert.doesNotMatch(html, /Today/);
});

test('/ops shows photos and reports: connected, how many, how much space', async () => {
  const { fakeR2 } = await import('./fake-r2.js');
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken', FILES: fakeR2() };
  const cookie = await signIn(env);
  await go(env, '/ops', { cookie }); // builds the tables
  await env.DB.prepare("INSERT INTO households (id, created_at, seq) VALUES ('h1', 1, 0)").run().catch(() => {});
  await env.DB.prepare("INSERT INTO files (household_id, id, size, created_at) VALUES ('h1', 'abcdefgh', 2097152, 1)").run();
  const html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /Photos and reports/);
  assert.match(html, /Photo storage \(<code>lifehack-photos<\/code>\) connected<\/td><td><span class="ok">yes/);
  assert.match(html, /2\.00 MB/);
  const off = await (await go({ ...env, FILES: undefined }, '/ops', { cookie })).text();
  assert.match(off, /connected<\/td><td><span class="bad">no/);
});

test('/ops shows how many recovery sheets are not checked yet (Jen, Dec 1), a count only', async () => {
  const env = { DB: fakeD1(), OPS_TOKEN: 'opstoken' };
  const cookie = await signIn(env);
  await go(env, '/ops', { cookie });
  await env.DB.prepare("INSERT INTO households (id, seq, recovery_auth_hash, created_at) VALUES ('h1', 0, 'x', 1)").run();
  let html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /Recovery sheets not checked yet \(her phones ask, Dec 1\)<\/td><td><span class="bad">1/);
  await env.DB.prepare("INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) VALUES ('h1', 'sheetlock', 0, '{\"lockKey\":\"secret-lock\"}')").run();
  html = await (await go(env, '/ops', { cookie })).text();
  assert.match(html, /Recovery sheets not checked yet \(her phones ask, Dec 1\)<\/td><td><span class="ok">0/);
  assert.doesNotMatch(html, /secret-lock/);
});
