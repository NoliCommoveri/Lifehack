// Faults found in code this app shares with Jen's other app (its Dec 29 audit), checked here too:
// a bank answer or a reminder that goes wrong partway, and what's read before it's refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { network } from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import * as bank from '../worker/src/bank.js';
import { sendDue } from '../worker/src/push.js';
import { b64u } from '../worker/src/lib/util.js';
import { lockDue } from '../public/js/core/leaving.js';

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const START = Date.UTC(2026, 11, 29, 0, 0);
const rawKey = async () => {
  const k = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return b64u(await crypto.subtle.exportKey('raw', k.publicKey));
};
async function home() {
  const env = { DB: fakeD1(), BANK_KEY: 'test-bank-key-0123456789-0123456789-abc' };
  await applyPending(env.DB);
  await env.DB.prepare("INSERT INTO households (id, recovery_auth_hash, created_at) VALUES ('hh', 'x', 1)").bind().run();
  await env.DB.prepare(`INSERT INTO devices (id, household_id, token_hash, name, kind, public_key, created_at, approved_at, key_available_at, added_by)
    VALUES ('d1', 'hh', 't', 'Samsung', 'owner', ?1, 1, 1, 1, 'setup')`).bind(await rawKey()).run();
  return env;
}
async function connected() {
  const env = await home();
  await env.DB.prepare(`INSERT INTO bank_connections (household_id, provider, access_ct, time_zone, minute, created_at, next_check_at, status)
    VALUES ('hh', 'simplefin', ?1, 'America/Chicago', 0, ?2, ?2, 'new')`).bind(await bank.lockAccess(env, 'hh', 'https://u:p@bridge.simplefin.org/simplefin'), START).run();
  return env;
}
const row = (env) => env.DB.prepare('SELECT * FROM bank_connections').bind().first();
const answer = (accounts) => new Response(JSON.stringify({ connections: [null], errlist: [null], accounts }));
const good = { id: 'A1', name: 'Checking', balance: '100.00', 'balance-date': START / 1000, transactions: [null, { id: 't1', amount: '-5', description: 'SHOP', posted: START / 1000 }] };

test('an empty entry in the bank answer is left out, and the rest is kept', async () => {
  const env = await connected();
  assert.deepEqual(await bank.runBankChecks(env, { now: START, fetchFn: async () => answer([null, good, 'x']) }), ['ok']);
  const r = await row(env);
  assert.equal(r.kept_accounts, 1); assert.equal(r.checks_today, 1);
});

test('an answer that can\'t be saved is a failed check: counted, tried an hour later, never past the day\'s limit', async () => {
  const env = await connected();
  const batch = env.DB.batch.bind(env.DB);
  env.DB.batch = () => { throw new Error('too big'); };
  let asked = 0;
  for (let t = START; t < START + DAY; t += 5 * MIN) await bank.runBankChecks(env, { now: t, fetchFn: async () => { asked++; return answer([good]); } }).catch(() => {});
  assert.ok(asked <= bank.DAY_CAP, `asked ${asked} times`);
  const r = await row(env);
  assert.equal(r.status, 'failed'); assert.ok(r.fails_today > 0);
  env.DB.batch = batch;
});

test('many checks at once ask SimpleFIN once', async () => {
  const env = await connected();
  let asked = 0;
  const fetchFn = async () => { asked++; await new Promise((r) => setTimeout(r, 5)); return answer([good]); };
  await Promise.all(Array.from({ length: 12 }, () => bank.refresh(env, { id: 'd1', household_id: 'hh' }, { now: START, fetchFn })));
  assert.equal(asked, 1);
  assert.equal((await row(env)).checks_today, 1);
});

test('the bank and push requests have a time limit', async () => {
  const env = await connected();
  await bank.runBankChecks(env, { now: START, fetchFn: async (_u, o) => { assert.ok(o.signal instanceof AbortSignal); return answer([good]); } });
  assert.equal((await row(env)).status, 'ok');
});

async function reminder() {
  const env = await home();
  const p = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  await env.DB.prepare(`INSERT INTO push_subscriptions (device_id, household_id, endpoint, p256dh, auth, created_at) VALUES ('d1', 'hh', 'https://fcm.googleapis.com/x', ?1, ?2, 1)`)
    .bind(b64u(await crypto.subtle.exportKey('raw', p.publicKey)), b64u(crypto.getRandomValues(new Uint8Array(16)))).run();
  await env.DB.prepare("INSERT INTO reminder_queue (household_id, fire_at, text, tag) VALUES ('hh', ?1, 'Take your pills', 'm')").bind(START).run();
  return env;
}
test('a reminder that was going out when the Worker stopped is sent by a later run, once', async () => {
  const env = await reminder();
  let hung = () => {};
  const started = new Promise((r) => { hung = r; });
  sendDue(env, { now: START, fetchFn: () => { hung(); return new Promise(() => {}); } }); // the Worker stops here
  await started;
  let sent = 0;
  const fetchFn = async (_u, o) => { assert.ok(o.signal instanceof AbortSignal); sent++; return new Response(null, { status: 201 }); };
  await sendDue(env, { now: START + 5 * MIN, fetchFn });
  assert.equal(sent, 0, 'the first run may still have it');
  await sendDue(env, { now: START + 15 * MIN, fetchFn });
  await sendDue(env, { now: START + 30 * MIN, fetchFn });
  assert.equal(sent, 1);
});
test('a reminder no phone took is failed and stays that way', async () => {
  const env = await reminder();
  let tries = 0;
  const fetchFn = async () => { tries++; return new Response(null, { status: 500 }); };
  await sendDue(env, { now: START, fetchFn }); await sendDue(env, { now: START + 30 * MIN, fetchFn });
  assert.equal(tries, 1);
  assert.equal((await env.DB.prepare('SELECT failed FROM reminder_queue').bind().first()).failed, 1);
});

test('a request over the limit is refused without reading all of it', async () => {
  const env = { ...(await home()), ALLOWED_ORIGIN: 'https://x' };
  let read = 0;
  const body = new ReadableStream({ pull(c) { read++; if (read > 60) return c.close(); c.enqueue(new Uint8Array(1024 * 1024).fill(32)); } });
  const res = await worker.fetch(new Request('https://x/api/pair/claim', { method: 'POST', headers: { Origin: 'https://x' }, body, duplex: 'half' }), env);
  assert.equal(res.status, 413);
  assert.ok(read < 10, `read ${read} MB`);
});

test('guessing limits count an IPv6 home network as one', () => {
  assert.equal(network('2001:db8:1:2:aaaa::1'), network('2001:0DB8:1:2:ffff:1:2:3'));
  assert.notEqual(network('2001:db8:1:2::1'), network('2001:db8:1:3::1'));
  assert.equal(network('203.0.113.9'), '203.0.113.9');
  assert.equal(network(null), 'unknown');
});

test('setting the phone\'s clock back doesn\'t keep Lifehack open', () => {
  const left = { leftAt: START, leftDay: '2026-12-28', today: '2026-12-28' };
  assert.equal(lockDue({ after: 60, now: START - HOUR, ...left }), true);
  assert.equal(lockDue({ after: 60, now: START - 5000, ...left }), false, 'a phone correcting its clock by seconds');
});

test('a record that came without its day or name is left out, so Today still opens', async () => {
  const { phone } = await import('./fake-dexie.js');
  const { newHouseholdKey } = await import('../public/js/core/crypto.js');
  const { createClock } = await import('../public/js/core/hlc.js');
  const s = await phone(); await s.openSession(await newHouseholdKey(), createClock('p'));
  await s.put('birthdays', {}, { id: 'bday-empty01' }); await s.put('birthdays', { name: 'Mia', date: '2015-03-02' }, { id: 'bday-mia0001' });
  assert.deepEqual((await s.allWith('birthdays', 'date')).map((r) => r.id), ['bday-mia0001']);
  const { readFileSync } = await import('node:fs');
  const src = (f) => readFileSync(new URL('../public/js/screens/' + f, import.meta.url), 'utf8');
  for (const [f, t] of [['records.js', 'birthdays'], ['records.js', 'anniversaries'], ['car.js', 'car_reminders'], ['collection.js', 'collection_buckets']]) assert.match(src(f), new RegExp(`allWith\\('${t}'`), t);
});
