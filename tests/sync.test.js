// Two phones syncing through the real Worker code (Session 1: changes never get lost).
// Each phone is its own copy of core/store.js over an in-memory database (fake-dexie.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { phone } from './fake-dexie.js';
import { createClock } from '../public/js/core/hlc.js';
import { newHouseholdKey, encryptRecord } from '../public/js/core/crypto.js';
import { APP_VERSION } from '../public/js/config.js';

async function household() {
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: 'https://lifehack.immotus.app' };
  await applyPending(env.DB);
  let inFlight = 0;
  const seen = { maxInFlight: 0, bodies: [] };
  globalThis.fetch = async (url, opts = {}) => {
    inFlight++; seen.maxInFlight = Math.max(seen.maxInFlight, inFlight);
    try {
      if (typeof opts.body === 'string') seen.bodies.push(opts.body.length);
      return await worker.fetch(new Request('https://lifehack.test' + url, opts), env);
    } finally { inFlight--; }
  };
  const res = await worker.fetch(new Request('https://lifehack.test/api/households', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Setup-Secret': 's3cret' },
    body: JSON.stringify({ deviceName: 'Mom S26 FE', publicKey: 'pk', recoveryWrap: 'rwrap', recoveryAuth: 'auth-' + Math.random().toString(36).slice(2) }) }), env);
  const { token } = await res.json();
  const key = await newHouseholdKey();
  // A phone, unlocked, with its own clock (ms from `now()`).
  const open = async (name, now = () => Date.now()) => {
    const s = await phone();
    await s.openSession(key, createClock(name, now));
    return s;
  };
  const sync = (s, opts) => s.sync('', token, opts);
  // What the server has for a record, opened with the household key.
  const serverRecord = async (s, id) => {
    const r = await (await worker.fetch(new Request('https://lifehack.test/api/sync', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ cursor: 0 }) }), env)).json();
    const c = r.changes.find((x) => x.id === id);
    return c;
  };
  return { env, token, key, open, sync, seen, serverRecord };
}

test('step 2: a phone opened again keeps stamping after the newest edit it has, so its edit wins', async () => {
  const h = await household();
  const fast = await h.open('fast', () => Date.now() + 5 * 60 * 1000); // this phone's clock is 5 minutes fast
  await fast.put('events', { title: 'Dentist 9:00' }, { id: 'event-aaaaaaaa' });
  await h.sync(fast);
  let slow = await h.open('slow');
  await h.sync(slow);
  // The slow phone is locked and opened again: a new session, a new clock.
  slow.closeSession();
  await slow.openSession(h.key, createClock('slow'));
  await slow.put('events', { title: 'Dentist 10:30' }, { id: 'event-aaaaaaaa' });
  await h.sync(slow);
  assert.equal((await slow.get('event-aaaaaaaa')).data.title, 'Dentist 10:30');
  await h.sync(fast);
  assert.equal((await fast.get('event-aaaaaaaa')).data.title, 'Dentist 10:30', 'her later edit is the one kept everywhere');
});

test('step 2: the server sends back the version it kept for an edit it turns down', async () => {
  const h = await household();
  const send = async (changes) => (await globalThis.fetch('/api/sync', { method: 'POST', headers: { Authorization: `Bearer ${h.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cursor: 0, changes, appVersion: APP_VERSION }) })).json();
  await send([{ id: 'event-bbbbbbbb', hlc: `${Date.now() + 300000}-00000-fast`, ct: 'v1.fromfast' }]);
  const out = await send([{ id: 'event-bbbbbbbb', hlc: `${Date.now()}-00000-slow`, ct: 'v1.fromslow' }]);
  assert.deepEqual(out.rejected.map((r) => [r.id, r.ct]), [['event-bbbbbbbb', 'v1.fromfast']]);
});

test('step 2 (Dec 1): an edit turned down is merged with the version the server kept; neither is lost', async () => {
  const h = await household();
  const fast = await h.open('fast', () => Date.now() + 5 * 60 * 1000);
  const slow = await h.open('slow');
  await slow.put('events', { title: 'Old', time: '09:00', note: '' }, { id: 'event-bbbbbbbb' });
  await h.sync(slow);
  await h.sync(fast);
  await fast.put('events', { title: 'From the fast phone', time: '09:00', note: '' }, { id: 'event-bbbbbbbb' });
  await h.sync(fast);
  // The slow phone edits before it has seen that change; its stamp is older, so the server turns it
  // down. Before Dec 1 the slow phone's whole edit was dropped; now the two are merged.
  await slow.put('events', { title: 'Old', time: '10:30', note: 'Bring the card' }, { id: 'event-bbbbbbbb' });
  const out = await h.sync(slow);
  assert.deepEqual((await slow.get('event-bbbbbbbb')).data, { title: 'From the fast phone', time: '10:30', note: 'Bring the card' });
  assert.ok(out.pulled >= 1, 'counted as a change, so the screens reload');
  await h.sync(fast);
  assert.deepEqual((await fast.get('event-bbbbbbbb')).data, { title: 'From the fast phone', time: '10:30', note: 'Bring the card' }, 'the same on both');
});

test('step 3: a record over 64 KB is set aside and everything else keeps syncing', async () => {
  const h = await household();
  const a = await h.open('a');
  await a.put('labs', { notes: 'x'.repeat(70 * 1024) }, { id: 'lab-bigbigbig' });
  await a.put('events', { title: 'Eye doctor' }, { id: 'event-cccccccc' });
  const out = await h.sync(a);
  assert.deepEqual(out.held, [{ table: 'labs', why: 'too_big' }]);
  const b = await h.open('b');
  await h.sync(b);
  assert.equal((await b.get('event-cccccccc')).data.title, 'Eye doctor');
  // Later edits keep going too.
  await a.put('events', { title: 'Eye doctor 2pm' }, { id: 'event-cccccccc' });
  await h.sync(a); await h.sync(b);
  assert.equal((await b.get('event-cccccccc')).data.title, 'Eye doctor 2pm');
});

test("step 3: a record that won't open is set aside, not a reason to stop syncing", async () => {
  const h = await household();
  const a = await h.open('a');
  await a.put('events', { title: 'Before' }, { id: 'event-dddddddd' });
  await h.sync(a);
  // A record locked with a key this phone doesn't have (as right after a re-key, Session 2).
  const other = await newHouseholdKey();
  await globalThis.fetch('/api/sync', { method: 'POST', headers: { Authorization: `Bearer ${h.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ cursor: 0, appVersion: APP_VERSION, changes: [{ id: 'event-eeeeeeee', hlc: `${Date.now()}-00000-zz`, ct: await encryptRecord(other, { table: 'events', date: '', data: {} }, 'event-eeeeeeee') }] }) });
  const b = await h.open('b');
  const out = await h.sync(b);
  assert.equal((await b.get('event-dddddddd')).data.title, 'Before');
  assert.deepEqual(out.held, [{ table: '', why: 'wont_open' }]);
  assert.deepEqual(await b.all('events').then((l) => l.map((r) => r.id)), ['event-dddddddd'], 'not shown until it opens');
  await b.put('events', { title: 'After' }, { id: 'event-dddddddd' });
  await h.sync(b); await h.sync(a);
  assert.equal((await a.get('event-dddddddd')).data.title, 'After');
});

test('step 3: changes go in batches under the 2 MB limit', async () => {
  const h = await household();
  const a = await h.open('a');
  for (let i = 0; i < 40; i++) await a.put('recipe', { text: 'y'.repeat(40 * 1024) }, { id: 'recipe-' + String(i).padStart(4, '0') });
  const out = await h.sync(a);
  assert.equal(out.pushed, 40);
  assert.ok(Math.max(...h.seen.bodies) < 2 * 1024 * 1024);
  assert.ok(h.seen.bodies.length >= 2, 'more than one batch');
  const b = await h.open('b');
  await h.sync(b);
  assert.equal((await b.all('recipe')).length, 40);
});

test('step 1: only one sync runs at a time, and a second one asked for meanwhile still runs', async () => {
  const h = await household();
  const a = await h.open('a');
  await a.put('events', { title: 'One' }, { id: 'event-ffffffff' });
  const first = h.sync(a);
  await a.put('events', { title: 'Two' }, { id: 'event-gggggggg' });
  const second = h.sync(a);
  await Promise.all([first, second, h.sync(a)]);
  assert.equal(h.seen.maxInFlight, 1);
  const b = await h.open('b');
  await h.sync(b);
  assert.equal((await b.all('events')).length, 2);
});

test('step 7: two phones changing the same bill at once both count', async () => {
  const h = await household();
  const a = await h.open('a'), b = await h.open('b');
  const bill = { name: 'Phone', amount: 65, every: 1, nextDue: '2026-11-26', payments: [] };
  await a.put('bills', bill, { id: 'bill-phone01' });
  await h.sync(a); await h.sync(b);
  // Her phone marks it paid; Jen's phone changes the amount, before either syncs.
  await a.put('bills', { ...bill, nextDue: '2026-12-26', payments: [{ due: '2026-11-26', paidOn: '2026-11-25', amount: 65 }] }, { id: 'bill-phone01' });
  await b.put('bills', { ...bill, amount: 70 }, { id: 'bill-phone01' });
  await h.sync(a); await h.sync(b); await h.sync(a);
  for (const s of [a, b]) {
    const d = (await s.get('bill-phone01')).data;
    assert.equal(d.amount, 70);
    assert.equal(d.nextDue, '2026-12-26');
    assert.deepEqual(d.payments, [{ due: '2026-11-26', paidOn: '2026-11-25', amount: 65 }]);
  }
});

test('step 7: settings changed on two phones at once keep both changes', async () => {
  const h = await household();
  const a = await h.open('a'), b = await h.open('b');
  await a.saveSettings({ home: { zip: '37601' }, name: 'Mom' });
  await h.sync(a); await h.sync(b);
  const sa = await a.getSettings(), sb = await b.getSettings();
  await a.saveSettings({ ...sa, pay: { frequency: 'biweekly', lastPaid: '2026-11-20' } });
  await b.saveSettings({ ...sb, home: { zip: '37604' } });
  await h.sync(a); await h.sync(b); await h.sync(a);
  for (const s of [a, b]) {
    const got = await s.getSettings();
    assert.equal(got.home.zip, '37604');
    assert.equal(got.pay.frequency, 'biweekly');
    assert.equal(got.name, 'Mom');
  }
});

test('step 7: settings saved as one record by an earlier version still open', async () => {
  const h = await household();
  const a = await h.open('a');
  await a.put('settings', { home: { zip: '37601' }, name: 'Mom', sunsetBuffer: 30 }, { id: 'settings-main' });
  assert.deepEqual(await a.getSettings(), { home: { zip: '37601' }, name: 'Mom', sunsetBuffer: 30 });
  const s = await a.getSettings();
  delete s.sunsetBuffer; s.name = 'Mother';
  await a.saveSettings(s);
  assert.deepEqual(await a.getSettings(), { home: { zip: '37601' }, name: 'Mother' });
});
