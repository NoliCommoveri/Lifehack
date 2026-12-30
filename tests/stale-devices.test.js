// A phone or tablet hardly ever opened (Jen, Dec 1): opened after a month, running an older
// Lifehack than the server, with changes made on it before it has caught up. Nothing another phone
// saved is written over, and nothing it saved itself is dropped. Each phone is its own copy of
// core/store.js over an in-memory database, syncing through the real Worker code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { olderApp } from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { phone } from './fake-dexie.js';
import { createClock } from '../public/js/core/hlc.js';
import { newHouseholdKey, encryptRecord } from '../public/js/core/crypto.js';
import { APP_VERSION } from '../public/js/config.js';
import { FakeDexie } from './fake-dexie.js';

const DAY = 24 * 3600 * 1000;
async function household() {
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: 'https://lifehack.immotus.app' };
  await applyPending(env.DB);
  globalThis.fetch = async (url, opts = {}) => worker.fetch(new Request('https://lifehack.test' + url, opts), env);
  const res = await worker.fetch(new Request('https://lifehack.test/api/households', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Setup-Secret': 's3cret' },
    body: JSON.stringify({ deviceName: 'Mom S26 FE', publicKey: 'pk', recoveryWrap: 'rwrap', recoveryAuth: 'auth-' + Math.random().toString(36).slice(2) }) }), env);
  const { token } = await res.json();
  const key = await newHouseholdKey();
  const open = async (name, now = () => Date.now()) => { const s = await phone(); await s.openSession(key, createClock(name, now)); return Object.assign(Object.create(s), { name }); };
  const sync = (s, opts) => s.sync('', token, opts);
  // A change saved by an older Lifehack (before Dec 1): no base, no `by`, written straight to the
  // phone's database the way that version did, with a stamp from this phone's clock.
  const oldSave = async (s, table, data, id, stamp = Date.now()) => {
    const hlc = `${String(stamp).padStart(13, '0')}-00000-${s.name}`;
    await s.db.records.put({ id, table, date: '', hlc, deleted: 0, enc: await encryptRecord(key, { table, date: '', data }, id), dirty: 1 });
  };
  const oldDelete = async (s, id, stamp = Date.now()) => {
    const r = await s.db.records.get(id);
    await s.db.records.put({ id, table: r.table, date: '', hlc: `${String(stamp).padStart(13, '0')}-00000-${s.name}`, deleted: 1, enc: null, dirty: 1 });
  };
  const reminders = (appVersion) => worker.fetch(new Request('https://lifehack.test/api/reminders', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ reminders: [], ...(appVersion ? { appVersion } : {}) }) }), env);
  return { open, sync, oldSave, oldDelete, reminders, token, env };
}

test('the server knows which app versions are older than itself', async () => {
  globalThis.Dexie = FakeDexie;
  globalThis.document ||= { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { isNewer } = await import('../public/js/screens/install.js');
  assert.equal(olderApp(APP_VERSION), false);
  assert.equal(olderApp('0.40.0'), true);
  assert.equal(olderApp('0.45.0', '0.45.1'), true);
  assert.equal(olderApp('0.45.10', '0.45.9'), false);
  assert.equal(olderApp(undefined), true, 'an app too old to say is older');
  assert.equal(olderApp('<b>'), true);
  assert.equal(isNewer('0.46.0', '0.45.9'), true);
  assert.equal(isNewer('0.45.1', '0.45.1'), false);
});

test("an older Lifehack can read, but its saves wait on the phone until it's updated", async () => {
  const h = await household();
  const phoneA = await h.open('phoneA');
  await phoneA.put('events', { title: 'Dentist' }, { id: 'event-dentist1' });
  await h.sync(phoneA);
  const tablet = await h.open('tablet');
  await h.sync(tablet, { appVersion: '0.40.0' }); // nothing to send: it reads
  assert.equal((await tablet.get('event-dentist1')).data.title, 'Dentist');
  await tablet.put('events', { title: 'Dentist 3pm' }, { id: 'event-dentist1' });
  await assert.rejects(h.sync(tablet, { appVersion: '0.40.0' }), (e) => e.code === 'update_needed');
  assert.equal((await tablet.db.records.get('event-dentist1')).dirty, 1, 'still waiting on the tablet');
  await h.sync(phoneA);
  assert.equal((await phoneA.get('event-dentist1')).data.title, 'Dentist', 'not saved over anything yet');
  // Updated: it goes.
  await h.sync(tablet);
  await h.sync(phoneA);
  assert.equal((await phoneA.get('event-dentist1')).data.title, 'Dentist 3pm');
  // Its reminder list (which replaces the household's) is turned down too.
  assert.equal((await h.reminders('0.40.0')).status, 409);
  assert.equal((await h.reminders()).status, 409, 'an app too old to send its version');
  assert.notEqual((await h.reminders(APP_VERSION)).status, 409);
});

test('a change from an older version keeps the fields it did not know, and her change', async () => {
  const h = await household();
  const phoneA = await h.open('phoneA');
  // A newer version saved a bill with a field the old one doesn't know (accountId).
  await phoneA.put('bills', { name: 'Electric', amount: 118, accountId: 'b', payments: [{ due: '2026-11-07', paidOn: '2026-11-07', amount: 118, tx: 'wf|9' }] }, { id: 'bill-electric1' });
  await h.sync(phoneA);
  const tablet = await h.open('tablet');
  await h.sync(tablet);
  // The old tablet changes the amount; its save rebuilds the bill without accountId or tx.
  await h.oldSave(tablet, 'bills', { name: 'Electric', amount: 125, payments: [{ due: '2026-11-07', paidOn: '2026-11-07', amount: 118 }] }, 'bill-electric1');
  await h.sync(tablet); // after its update
  await h.sync(phoneA);
  assert.deepEqual((await phoneA.get('bill-electric1')).data, { name: 'Electric', amount: 125, accountId: 'b', payments: [{ id: 'due:2026-11-07', due: '2026-11-07', paidOn: '2026-11-07', amount: 118, tx: 'wf|9' }] });
  assert.deepEqual((await tablet.get('bill-electric1')).data, (await phoneA.get('bill-electric1')).data, 'the same on both');
});

test("a tablet a month behind: its old change never writes over what her phone changed since", async () => {
  const h = await household();
  const phoneA = await h.open('phoneA');
  await phoneA.put('contacts', { name: 'Dr. Patel', phone: '423-555-0100', note: '' }, { id: 'contact-patel01' });
  await phoneA.put('settings', { key: 'pay', value: { frequency: 'biweekly', lastPaid: '2026-10-30' } }, { id: 'settings-p-pay' });
  await h.sync(phoneA);
  const tablet = await h.open('tablet', () => Date.now() - 31 * DAY);
  await h.sync(tablet);
  // A month of changes on her phone, more than one page of them.
  for (let i = 0; i < 620; i++) await phoneA.put('sugar', { value: 100 + (i % 40) }, { id: `sugar-${String(i).padStart(6, '0')}` });
  await phoneA.put('contacts', { name: 'Dr. Patel', phone: '423-555-0199', note: 'New number' }, { id: 'contact-patel01' });
  await phoneA.put('settings', { key: 'pay', value: { frequency: 'biweekly', lastPaid: '2026-11-27' } }, { id: 'settings-p-pay' });
  await h.sync(phoneA);
  // The tablet's old version changes the contact before it has caught up (a stamp from "now").
  await h.oldSave(tablet, 'contacts', { name: 'Dr. Patel, eye doctor', phone: '423-555-0100', note: '' }, 'contact-patel01');
  const out = await h.sync(tablet);
  assert.ok(out.pulled >= 620, 'every page of the month came in');
  assert.equal((await tablet.all('sugar')).length, 620);
  await h.sync(phoneA);
  const c = (await phoneA.get('contact-patel01')).data;
  assert.equal(c.phone, '423-555-0199', "her phone's newer number is kept");
  assert.equal(c.note, 'New number');
  assert.equal((await phoneA.get('settings-p-pay')).data.value.lastPaid, '2026-11-27');
  assert.deepEqual((await tablet.get('contact-patel01')).data, c, 'the tablet shows the same');
});

test('the current version: a change made before catching up is merged, field by field', async () => {
  const h = await household();
  const phoneA = await h.open('phoneA');
  await phoneA.put('meds', { name: 'Metformin', perDay: 2, supply: 60, fills: [] }, { id: 'med-metformin' });
  await h.sync(phoneA);
  const tablet = await h.open('tablet');
  await h.sync(tablet);
  await phoneA.put('meds', { name: 'Metformin', perDay: 2, supply: 90, fills: [{ date: '2026-11-30', qty: 90 }] }, { id: 'med-metformin' });
  await h.sync(phoneA);
  await tablet.put('meds', { name: 'Metformin', perDay: 3, supply: 60, fills: [] }, { id: 'med-metformin' }); // before it pulled
  await h.sync(tablet);
  await h.sync(phoneA);
  assert.deepEqual((await phoneA.get('med-metformin')).data, { name: 'Metformin', perDay: 3, supply: 90, fills: [{ date: '2026-11-30', qty: 90 }] });
});

test('a record saved fresh on a phone that has never pulled it does not replace the one there', async () => {
  const h = await household();
  const phoneA = await h.open('phoneA');
  await phoneA.put('health', { range: { lo: 80, hi: 130 }, allergies: 'Penicillin' }, { id: 'health-setup' });
  await h.sync(phoneA);
  const tablet = await h.open('tablet');
  await tablet.put('health', { range: { lo: 70, hi: 140 } }, { id: 'health-setup' }); // never saw hers
  await h.sync(tablet);
  await h.sync(phoneA);
  const d = (await phoneA.get('health-setup')).data;
  assert.equal(d.allergies, 'Penicillin', 'her allergies are kept');
  assert.deepEqual(d.range, { lo: 80, hi: 130 }, 'what the tablet never saw is not replaced by its defaults');
});

test('a change and a delete at once: the change is kept either way', async () => {
  const h = await household();
  const phoneA = await h.open('phoneA');
  await phoneA.put('events', { title: 'Eye doctor' }, { id: 'event-eyedoc01' });
  await phoneA.put('events', { title: 'Haircut' }, { id: 'event-haircut1' });
  await h.sync(phoneA);
  const tablet = await h.open('tablet');
  await h.sync(tablet);
  // Her phone deletes the eye doctor; the tablet, not caught up, adds a note to it.
  await phoneA.remove('event-eyedoc01');
  // The tablet deletes the haircut; her phone had changed its time since.
  await phoneA.put('events', { title: 'Haircut', time: '14:00' }, { id: 'event-haircut1' });
  await h.sync(phoneA);
  await tablet.put('events', { title: 'Eye doctor', note: 'Bring glasses' }, { id: 'event-eyedoc01' });
  await tablet.remove('event-haircut1');
  await h.sync(tablet);
  await h.sync(phoneA);
  assert.deepEqual((await phoneA.get('event-eyedoc01'))?.data, { title: 'Eye doctor', note: 'Bring glasses' }, 'the note brings it back');
  assert.deepEqual((await phoneA.get('event-haircut1'))?.data, { title: 'Haircut', time: '14:00' }, 'the newer change stays');
  // An older version's delete of something nobody changed since does go through.
  await h.sync(tablet);
  await h.oldDelete(tablet, 'event-eyedoc01');
  await h.sync(tablet); await h.sync(phoneA);
  assert.equal(await phoneA.get('event-eyedoc01'), null);
});

test('things that save by themselves wait until the phone has pulled this session', async () => {
  const h = await household();
  const tablet = await h.open('tablet');
  assert.equal(tablet.hasPulled(), false);
  let ran = false;
  const waiting = tablet.afterFirstPull().then(() => { ran = true; });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(ran, false, 'not before');
  await h.sync(tablet, { appVersion: '0.40.0' }).catch(() => {});
  await h.sync(tablet);
  await waiting;
  assert.equal(ran, true);
  assert.equal(tablet.hasPulled(), true);
  // A failed sync doesn't count.
  const other = await h.open('other');
  await other.put('events', { title: 'x' }, { id: 'event-xxxxxxxx' });
  await other.sync('', h.token, { appVersion: '0.40.0' }).catch(() => {});
  assert.equal(other.hasPulled(), false);
});

test('the reminder upload and the automatic bank matching wait for a pull (screens)', async () => {
  const { readFileSync } = await import('node:fs');
  const settings = readFileSync(new URL('../public/js/screens/settings.js', import.meta.url), 'utf8');
  const balances = readFileSync(new URL('../public/js/screens/balances.js', import.meta.url), 'utf8');
  assert.match(settings, /!store\.hasPulled\(\)\) return;/);
  assert.match(settings, /appVersion: APP_VERSION/);
  assert.match(balances, /for \(const f of afterSnapshot\(\)\) store\.afterFirstPull\(\)\.then\(f\)/);
});
