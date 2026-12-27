// Phase 9: bank and card balances through SimpleFIN (worker/src/bank.js). SimpleFIN is a fake
// server here (tools/fake-simplefin.mjs), so the tests never touch a real bank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { housekeeping } from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';
import * as bank from '../worker/src/bank.js';
import { fakeSimplefin, SAMPLE_TOKEN } from '../tools/fake-simplefin.mjs';
import { newDeviceKeyPair, exportPublicKey, openBankSnapshot } from '../public/js/core/crypto.js';
import { b64u } from '../worker/src/lib/util.js';

const ORIGIN = 'https://lifehack.immotus.app';
const KEY = 'test-bank-key-0123456789-0123456789-abc';
const sha256 = async (t) => b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

async function setup({ bankKey = KEY } = {}) {
  const sf = fakeSimplefin();
  const env = { DB: fakeD1(), SETUP_SECRET: 's', ALLOWED_ORIGIN: ORIGIN, BANK_KEY: bankKey, bankFetch: sf.fn };
  await applyPending(env.DB);
  const call = async (method, path, { body, token, secret } = {}) => {
    const headers = { Origin: ORIGIN, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-Setup-Secret'] = secret;
    const res = await worker.fetch(new Request('https://x' + path, { method, headers, body: body ? JSON.stringify(body) : undefined }), env);
    return { status: res.status, data: await res.json() };
  };
  const keys = await newDeviceKeyPair();
  const hh = (await call('POST', '/api/households', { secret: 's', body: { deviceName: 'Samsung', publicKey: await exportPublicKey(keys.publicKey), recoveryWrap: 'w', recoveryAuth: 'a' + Math.random().toString(36).slice(2) } })).data;
  // Jen's phone: a helper, approved. with a real key too.
  const helperToken = 'helper-token-' + Math.random().toString(36).slice(2), hkeys = await newDeviceKeyPair();
  await env.DB.prepare(`INSERT INTO devices (id, household_id, token_hash, name, kind, public_key, created_at, approved_at, key_available_at, added_by)
    VALUES ('jen-phone-0001', ?1, ?2, 'Pixel 9', 'helper', ?3, 1, 1, 1, ?4)`).bind(hh.householdId, await sha256(helperToken), await exportPublicKey(hkeys.publicKey), hh.deviceId).run();
  const open = (state) => openBankSnapshot(state.snapshot, keys.privateKey, hh.householdId);
  return { env, call, sf, token: hh.token, hh, keys, helperToken, open };
}

test('the setup token is read, and only SimpleFIN addresses are accepted', () => {
  assert.equal(bank.claimUrlOf(SAMPLE_TOKEN), 'https://beta-bridge.simplefin.org/simplefin/claim/demo-token');
  assert.equal(bank.claimUrlOf(`  ${SAMPLE_TOKEN}\n`), 'https://beta-bridge.simplefin.org/simplefin/claim/demo-token');
  assert.equal(bank.claimUrlOf(btoa('https://evil.example/claim/x')), null);
  assert.equal(bank.claimUrlOf(btoa('http://bridge.simplefin.org/claim/x')), null);
  assert.equal(bank.claimUrlOf(btoa('https://simplefin.org.evil.example/claim/x')), null);
  assert.equal(bank.claimUrlOf('not a token!'), null);
  assert.equal(bank.readAccessUrl('https://u:p@bridge.simplefin.org/simplefin'), 'https://u:p@bridge.simplefin.org/simplefin');
  assert.equal(bank.readAccessUrl('https://bridge.simplefin.org/simplefin'), null); // no credentials
  assert.equal(bank.readAccessUrl('https://u:p@127.0.0.1/simplefin'), null);
});

test('she connects with the token: the balances come in, locked so only her phone opens them', async () => {
  const { call, token, sf, open, env, hh } = await setup();
  assert.deepEqual((await call('GET', '/api/bank', { token })).data, { connected: false, ready: true });
  const r = await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.connected, true);
  assert.equal(r.data.status, 'ok');
  // One claim, then the accounts, with the password as Basic auth and never in the address.
  assert.equal(sf.state.seen[0].method, 'POST');
  assert.match(sf.state.seen[1].url, /^https:\/\/beta-bridge\.simplefin\.org\/simplefin\/accounts\?version=2&pending=1&start-date=\d+$/);
  assert.equal(sf.state.seen[1].auth, 'Basic ' + btoa('user:secret'));
  const snap = await open(r.data);
  assert.equal(snap.accounts.length, 3);
  const wf = snap.accounts.find((a) => a.id === 'ACT-wf1');
  assert.equal(wf.org, 'Wells Fargo');
  assert.equal(wf.balance, 1385.22);
  assert.equal(wf.tx[0].desc, 'KROGER #123 OOLTEWAH TN'); // newest first
  assert.equal(snap.accounts.find((a) => a.id === 'ACT-ch1').tx[0].pending, true);
  // Nothing readable in the database: the access address is locked, the snapshot too.
  const row = await env.DB.prepare('SELECT * FROM bank_connections').first();
  assert.ok(!row.access_ct.includes('secret') && !row.access_ct.includes('simplefin'));
  const s = await env.DB.prepare('SELECT data FROM bank_snapshots').first();
  assert.ok(!s.data.includes('1385') && !s.data.includes('KROGER'));
  assert.equal(await bank.openAccess(env, hh.householdId, row.access_ct), 'https://user:secret@beta-bridge.simplefin.org/simplefin');
  // A setup token works once.
  const again = await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  assert.deepEqual([again.status, again.data.error], [400, 'token_used']);
  const bad = await call('POST', '/api/bank/connect', { token, body: { token: 'hello', tz: 'America/New_York' } });
  assert.deepEqual([bad.status, bad.data.error], [400, 'bad_token']);
});

test("a helper's phone gets no balances and can't connect, check or stop", async () => {
  const { call, token, helperToken, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  for (const [m, p] of [['GET', '/api/bank'], ['POST', '/api/bank/connect'], ['POST', '/api/bank/refresh'], ['POST', '/api/bank/disconnect']]) {
    const r = await call(m, p, { token: helperToken, body: m === 'GET' ? undefined : {} });
    assert.deepEqual([r.status, r.data.error], [403, 'owner_only'], p);
  }
  // No copy was ever made for the helper's phone.
  const rows = (await env.DB.prepare('SELECT device_id FROM bank_snapshots').all()).results;
  assert.deepEqual(rows.map((x) => x.device_id).includes('jen-phone-0001'), false);
  assert.equal(rows.length, 1);
});

test('without BANK_KEY, bank sync is off and says so', async () => {
  const { call, token, env } = await setup({ bankKey: '' });
  assert.deepEqual((await call('GET', '/api/bank', { token })).data, { connected: false, ready: false });
  const r = await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN } });
  assert.deepEqual([r.status, r.data.error], [503, 'bank_off']);
  env.OPS_TOKEN = 'o';
  const h = await healthCheck(env);
  assert.equal(h.bank.keySet, false);
  assert.equal(h.secrets.BANK_KEY, false);
});

test('a changed BANK_KEY: the connection reads as needing to connect again', async () => {
  const { call, token, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  env.BANK_KEY = 'a-different-key-0123456789-0123456789-xyz';
  env.bankFetch = async () => { throw new Error('must not be asked'); };
  await env.DB.prepare('UPDATE bank_connections SET last_check_at = 1').run();
  const r = await call('POST', '/api/bank/refresh', { token });
  assert.equal(r.data.status, 'nokey');
  assert.ok(r.data.snapshot, 'the last copy stays');
});

test('Check now: once every 15 minutes, and never more than 20 checks a day', async () => {
  const { env, hh, sf } = await setup();
  const dev = { household_id: hh.householdId, id: hh.deviceId };
  const t0 = Date.UTC(2026, 11, 2, 15, 0);
  assert.ok((await bank.connect(env, dev, { token: SAMPLE_TOKEN, tz: 'America/New_York' }, { now: t0, fetchFn: sf.fn })).state);
  const soon = await bank.refresh(env, dev, { now: t0 + 5 * 60000, fetchFn: sf.fn });
  assert.deepEqual([soon.error, soon.retryAt], ['too_soon', t0 + 15 * 60000]);
  assert.ok((await bank.refresh(env, dev, { now: t0 + 16 * 60000, fetchFn: sf.fn })).state);
  await env.DB.prepare('UPDATE bank_connections SET checks_today = 20').run();
  const cap = await bank.refresh(env, dev, { now: t0 + 40 * 60000, fetchFn: sf.fn });
  assert.equal(cap.error, 'too_many_today');
  // A new day starts the count again.
  assert.ok((await bank.refresh(env, dev, { now: t0 + 86400000, fetchFn: sf.fn })).state);
});

test('the 5-minute run checks every hour from 7 am to 11 pm her time', async () => {
  // 10:00 am in New York is 15:00 UTC on Dec 2; minute 0 for the test.
  const ten = Date.UTC(2026, 11, 2, 15, 0);
  assert.equal(bank.nextCheck(ten, 'America/New_York', 0), Date.UTC(2026, 11, 2, 16, 0)); // 11 am
  assert.equal(bank.nextCheck(ten, 'America/New_York', 17), Date.UTC(2026, 11, 2, 15, 17));
  assert.equal(bank.nextCheck(Date.UTC(2026, 11, 3, 4, 30), 'America/New_York', 0), Date.UTC(2026, 11, 3, 12, 0)); // 11:30 pm → 7 am
  assert.equal(bank.DAY_CAP - bank.CHECK_HOURS.length, 3, 'room for Check now');
  const { env, hh, sf } = await setup();
  const dev = { household_id: hh.householdId, id: hh.deviceId };
  await bank.connect(env, dev, { token: SAMPLE_TOKEN, tz: 'America/New_York' }, { now: ten, fetchFn: sf.fn });
  await env.DB.prepare('UPDATE bank_connections SET minute = 0, next_check_at = ?1').bind(Date.UTC(2026, 11, 2, 16, 0)).run();
  const asked = () => sf.state.seen.filter((x) => x.url.includes('/accounts')).length;
  const before = asked();
  assert.deepEqual(await bank.runBankChecks(env, { now: Date.UTC(2026, 11, 2, 15, 55), fetchFn: sf.fn }), []);
  assert.deepEqual(await bank.runBankChecks(env, { now: Date.UTC(2026, 11, 2, 16, 0), fetchFn: sf.fn }), ['ok']);
  assert.equal(asked(), before + 1);
  const row = await env.DB.prepare('SELECT next_check_at FROM bank_connections').first();
  assert.equal(row.next_check_at, Date.UTC(2026, 11, 2, 17, 0)); // noon
});

test("SimpleFIN's problems: renew, access turned off, a bank asking her to sign in again", async () => {
  const { call, token, sf, open, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  const t = Date.now() + 20 * 60000;
  const row = () => env.DB.prepare('SELECT * FROM bank_connections').first();
  sf.state.errlist = [{ code: 'con.auth', msg: 'Chime needs you to sign in again.', conn_id: 'CON-ch' }];
  assert.equal(await bank.checkOne(env, await row(), { now: t, fetchFn: sf.fn }), 'warning');
  const snap = await open((await call('GET', '/api/bank', { token })).data);
  assert.deepEqual(snap.errors, [{ code: 'con.auth', msg: 'Chime needs you to sign in again.', conn: 'CON-ch', acct: '' }]);
  sf.state.status = 402;
  assert.equal(await bank.checkOne(env, await row(), { now: t + 1, fetchFn: sf.fn }), 'renew');
  sf.state.status = 403;
  assert.equal(await bank.checkOne(env, await row(), { now: t + 2, fetchFn: sf.fn }), 'disabled');
  // A turned-off connection isn't asked again until she connects again.
  await env.DB.prepare('UPDATE bank_connections SET next_check_at = 0').run();
  assert.deepEqual(await bank.runBankChecks(env, { now: t + 3, fetchFn: sf.fn }), []);
  // The last balances she had stay readable meanwhile.
  assert.equal((await open((await call('GET', '/api/bank', { token })).data)).accounts.length, 3);
  const h = await bank.bankHealth(env, t);
  assert.equal(h.connected, 1);
  assert.equal(h.attention, 1);
});

test('Stop checking my banks deletes the connection and every copy', async () => {
  const { call, token, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  const r = await call('POST', '/api/bank/disconnect', { token });
  assert.equal(r.data.connected, false);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM bank_connections').first()).n, 0);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM bank_snapshots').first()).n, 0);
});

test("a removed phone's copy goes in the housekeeping run", async () => {
  const { call, token, env, hh } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  await env.DB.prepare('UPDATE devices SET removed_at = 1 WHERE id = ?1').bind(hh.deviceId).run();
  await housekeeping(env);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) AS n FROM bank_snapshots').first()).n, 0);
});

test('the helper hears, in generic words, when a connection needs attention; at most every 3 days', async () => {
  const { call, token, sf, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  const row = () => env.DB.prepare('SELECT * FROM bank_connections').first();
  sf.state.status = 402;
  const t = Date.now() + 20 * 60000;
  await bank.checkOne(env, await row(), { now: t, fetchFn: sf.fn, pushFetch: async () => new Response('', { status: 201 }) });
  const a = (await row()).alerted_at;
  assert.equal(a, t);
  await bank.checkOne(env, await row(), { now: t + 3600000, fetchFn: sf.fn });
  assert.equal((await row()).alerted_at, a, 'not again within 3 days');
  sf.state.status = 200;
  await bank.checkOne(env, await row(), { now: t + 7200000, fetchFn: sf.fn });
  assert.equal((await row()).alerted_at, null, 'cleared once it works');
  assert.ok(!/Wells|Chime|Discover/.test(bank.ALERT_TEXT));
});

test('/ops shows counts and times only, and a value to copy while BANK_KEY is missing', async () => {
  const { call, token, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  const h = await bank.bankHealth(env);
  assert.deepEqual([h.keySet, h.connected, h.checksToday, h.failsToday, h.attention], [true, 1, 1, 0, 0]);
  assert.match(bank.newBankKey(), /^[A-Za-z0-9_-]{43}$/);
});

// Jen, Dec 4: SimpleFIN sent an answer with no accounts while her banks were fine.
test('an answer with no accounts, after one with some, is a failed check: her balances stay', async () => {
  const { call, token, sf, open, env } = await setup();
  await call('POST', '/api/bank/connect', { token, body: { token: SAMPLE_TOKEN, tz: 'America/New_York' } });
  const row = () => env.DB.prepare('SELECT * FROM bank_connections').first();
  assert.equal((await row()).kept_accounts, 3);
  const t = Date.now() + 20 * 60000;
  sf.state.accounts = [];
  assert.equal(await bank.checkOne(env, await row(), { now: t, fetchFn: sf.fn }), 'failed');
  assert.equal((await open((await call('GET', '/api/bank', { token })).data)).accounts.length, 3);
  const r = await row();
  assert.deepEqual([r.last_accounts, r.kept_accounts, r.status], [0, 3, 'failed']);
  // A one-time miss on an account isn't a warning, and no helper alert; a sign-in problem is.
  sf.state.accounts = null;
  sf.state.errlist = [{ code: 'act.failed', msg: 'Try again later.', account_id: 'ACT-ch1' }, { code: 'act.failed', msg: 'x', account_id: 'ACT-dc1' }];
  assert.equal(await bank.checkOne(env, await row(), { now: t + 1, fetchFn: sf.fn }), 'ok');
  assert.equal((await row()).last_codes, 'act.failed ×2');
  sf.state.errlist = [{ code: 'con.auth', msg: 'Sign in again.', conn_id: 'CON-ch' }];
  assert.equal(await bank.checkOne(env, await row(), { now: t + 2, fetchFn: sf.fn }), 'warning');
  // SimpleFIN's words say she's needed even when the code doesn't (Sam's Club, Jen, Dec 4).
  assert.equal(bank.isSignIn({ code: 'con.', msg: "Your attention is needed at this institution's website." }), true);
  assert.equal(bank.isSignIn({ code: 'act.failed', msg: 'Failed to get account information. Try again later.' }), false);
  const h = await bank.bankHealth(env, t);
  assert.deepEqual([h.lastAccounts, h.keptAccounts, h.lastCodes], [3, 3, 'con.auth']);
});
