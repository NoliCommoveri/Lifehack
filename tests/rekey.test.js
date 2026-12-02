// Session 2 of the review fixes: removing a phone locks it out (Phase 3's Fix 7).
// Her phones, a helper's phone, a restored phone and the recovery sheet, each with its own copy
// of the phone code (store.js, account.js, unlock.js, crypto.js) and its own database, talking
// to the real Worker code over an in-memory D1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { FakeDexie } from './fake-dexie.js';
import * as c from '../public/js/core/crypto.js';
import { openRing, addKey, asRing } from '../public/js/core/keyring.js';

// Each phone loads the core files as its own modules: an import from a file loaded with
// ?phone=N gets ?phone=N too.
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  const r = await next(spec, ctx);
  const m = /[?&](phone=\\d+)/.exec(ctx.parentURL || '');
  if (m && spec.startsWith('./') && r.url.includes('/public/js/core/')) return { ...r, url: r.url.split('?')[0] + '?' + m[1] };
  return r;
}`));

const PIN = '482913';
let phones = 0;
async function newPhone() {
  globalThis.Dexie = FakeDexie;
  const q = `?phone=${++phones}`;
  const [store, account, unlock, hlc] = await Promise.all([
    import('../public/js/core/store.js' + q), import('../public/js/core/account.js' + q),
    import('../public/js/core/unlock.js' + q), import('../public/js/core/hlc.js'),
  ]);
  const p = { store, account, unlock, name: 'phone' + phones };
  p.open = (ring) => store.openSession(ring, hlc.createClock(p.name));
  p.ring = () => store.sessionRing();
  p.sync = async () => store.sync('', await store.getMeta('token'));
  p.token = () => store.getMeta('token');
  p.id = () => store.getMeta('serverDeviceId');
  return p;
}

function server() {
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: 'https://lifehack.immotus.app' };
  globalThis.fetch = (url, opts) => worker.fetch(new Request('https://lifehack.test' + url, opts), env);
  return applyPending(env.DB).then(() => env);
}
const call = async (method, path, token, body) => {
  const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json() };
};
// Everything the server holds for a record, raw (as anyone who read the database would see it).
const serverCt = async (token, id) => (await call('POST', '/api/sync', token, { cursor: 0 })).data.changes.find((x) => x.id === id)?.ct;

// Her phone sets up the household (as the setup link does).
async function mom() {
  const a = await newPhone();
  const made = await a.unlock.newHouseholdKeys();
  await a.account.registerNewHousehold('s3cret', made);
  await a.unlock.saveNewHousehold(made, PIN);
  await a.open(made.ring);
  return { a, sheet: made.recoveryText };
}
// A phone paired from her phone (`kind` owner or helper).
async function pair(a, kind = 'owner', later = () => {}) {
  const b = await newPhone();
  const inv = await a.account.createInvite(kind);
  await b.account.claimInvite(inv.code);
  const [d] = await a.account.waitingDevices();
  await a.account.approveDevice(d, a.ring());
  return finishPair(b, later);
}
async function finishPair(b, later = () => {}) {
  later();
  const p = await b.account.pairProgress();
  assert.equal(p.state, 'ready');
  await b.unlock.setUpJoinedDevice({ ring: p.ring, pin: PIN, deviceKeys: p.deviceKeys, recoveryWrap: p.recoveryWrap, recoveryVersion: p.recoveryVersion, chain: p.chain });
  await b.account.finishJoin(p.login);
  await b.open(p.ring);
  await b.sync();
  return b;
}
const DAY = 24 * 3600 * 1000;
function timeTravel(t) {
  const real = Date.now;
  let ahead = 0;
  Date.now = () => real() + ahead;
  t.after(() => { Date.now = real; });
  return (ms) => { ahead += ms; };
}

// ---------- the encryption pieces ----------
test('step 8: each record and file says which key locked it; key 1 keeps the old format', async () => {
  const k1 = await c.newHouseholdKey(), k2 = await c.newHouseholdKey();
  const old = await c.encryptRecord(k1, { a: 1 }, 'event-1');
  assert.ok(old.startsWith('v1.'));
  assert.equal(c.recordKeyNumber(old), 1);
  const now = await c.encryptRecord(k2, { a: 2 }, 'event-1', 2);
  assert.ok(now.startsWith('k2.'));
  assert.equal(c.recordKeyNumber(now), 2);
  const keys = new Map([[1, k1], [2, k2]]);
  assert.deepEqual(await c.decryptRecord(keys, old, 'event-1'), { a: 1 });
  assert.deepEqual(await c.decryptRecord(keys, now, 'event-1'), { a: 2 });
  await assert.rejects(c.decryptRecord(k1, now, 'event-1'), /NO_KEY/, 'a phone with only key 1 has nothing to open it with');
  await assert.rejects(c.decryptRecord(new Map([[2, k1]]), now, 'event-1'), 'key 1 under the number 2 fails');
  await assert.rejects(c.decryptRecord(keys, 'k2' + old.slice(2), 'event-1'), 'the number is bound in: relabelling an old record fails');
  assert.equal(c.recordKeyNumber('v9.x'), 0);

  const bytes = new Uint8Array([1, 2, 3, 4]);
  const f1 = await c.encryptBytes(k1, bytes, 'photo-1'), f2 = await c.encryptBytes(k2, bytes, 'photo-1', 2);
  assert.equal(c.fileKeyNumber(f1), 1);
  assert.equal(c.fileKeyNumber(f2), 2);
  assert.deepEqual([...await c.decryptBytes(keys, f1, 'photo-1')], [1, 2, 3, 4]);
  assert.deepEqual([...await c.decryptBytes(keys, f2, 'photo-1')], [1, 2, 3, 4]);
  await assert.rejects(c.decryptBytes(k1, f2, 'photo-1'), /NO_KEY/);
});

test("step 9: the sheet's lock-only key locks a new key that only the sheet opens", async () => {
  const sheet = c.newRecoveryKey(), hh = 'household-1';
  const lock = await c.sheetLockKeys(sheet);
  assert.equal(lock.publicKey, (await c.sheetLockKeys(sheet)).publicKey, 'the same sheet always gives the same lock-only key');
  const k2 = await c.newHouseholdKey();
  const wrap = JSON.stringify(await c.wrapForSheet(k2, lock.publicKey, hh, 2));
  assert.ok(await c.sameKey(await c.openRecoveryWrap(sheet, wrap, hh, 2), k2));
  await assert.rejects(c.openRecoveryWrap(c.newRecoveryKey(), wrap, hh, 2), 'another sheet');
  await assert.rejects(c.openRecoveryWrap(sheet, wrap, hh, 3), 'another key number');
  // The older format (key 1, and a sheet printed on a phone) still opens.
  const k1 = await c.newHouseholdKey();
  assert.ok(await c.sameKey(await c.openRecoveryWrap(sheet, await c.recoveryWrapFor(k1, sheet, 1), hh, 1), k1));
  assert.equal(await c.recoveryWrapFor(k1, sheet, 1).then((w) => typeof w), 'string');
});

test('step 11: a new key is taken only if it leads back to the keys the phone has', async () => {
  const hh = 'household-1', k1 = await c.newHouseholdKey(), k2 = await c.newHouseholdKey(), k3 = await c.newHouseholdKey();
  const chain = { 2: await c.wrapPreviousKey(k2, k1, hh, 2), 3: await c.wrapPreviousKey(k3, k2, hh, 3) };
  const ring = asRing(k1);
  assert.equal(await addKey(ring, k3, 3, { householdId: hh, chain }), true, 'two re-keys while this phone was off');
  assert.equal(ring.version, 3);
  assert.deepEqual([...ring.keys.keys()].sort(), [1, 2, 3]);
  const stranger = await c.newHouseholdKey();
  await assert.rejects(addKey(asRing(k1), stranger, 2, { householdId: hh, chain: {} }), /KEY_MISMATCH/);
  const full = await openRing({ key: k3, version: 3, householdId: hh, chain });
  assert.ok(await c.sameKey(full.keys.get(1), k1), 'the newest key opens every older one');
});

// ---------- the whole thing, phone to phone ----------
test('steps 8-12: a removed phone opens nothing saved afterwards; her phones, a waiting helper and the sheet open everything', async (t) => {
  await server();
  const later = timeTravel(t);
  const { a, sheet } = await mom();
  const tablet = await pair(a, 'owner');
  const jen = await pair(a, 'helper', () => later(DAY + 60000));
  const jenRing = jen.ring(), jenToken = await jen.token();
  await a.store.put('events', { title: 'Dentist, before' }, { id: 'event-before01' });
  const photoBefore = await a.store.putFile(new Uint8Array([9, 9, 9]), 'photo-before01');
  await a.sync();
  await jen.sync();
  assert.equal((await jen.store.get('event-before01')).data.title, 'Dentist, before', 'Jen had seen it');

  // A second helper's phone, approved but not yet set up when Jen's phone is removed.
  const waiting = await newPhone();
  await waiting.account.claimInvite((await a.account.createInvite('helper')).code);
  const [w] = await a.account.waitingDevices();
  await a.account.approveDevice(w, a.ring());

  // She removes Jen's phone.
  const jenId = await jen.id();
  await a.account.removeDevice(jenId);
  assert.equal(a.ring().version, 2);
  assert.equal((await call('POST', '/api/sync', jenToken, {})).status, 401, 'it stops syncing');

  // Saved afterwards: a record and a photo, both under key 2.
  await a.store.put('events', { title: 'Eye doctor, after' }, { id: 'event-after001' });
  await a.store.putFile(new Uint8Array([7, 7, 7]), 'photo-after001');
  await a.sync();
  const ct = await serverCt(await a.token(), 'event-after001');
  assert.equal(c.recordKeyNumber(ct), 2);
  await assert.rejects(c.decryptRecord(jenRing.keys, ct, 'event-after001'), 'Jen\'s phone has no key that opens it');
  for (const k of jenRing.keys.values()) await assert.rejects(c.decryptRecord(new Map([[2, k]]), ct, 'event-after001'));
  const file = await a.store.db.files.get('photo-after001');
  assert.equal(c.fileKeyNumber(file.enc), 2);
  await assert.rejects(c.decryptBytes(jenRing.keys, file.enc, 'photo-after001'));
  assert.ok(photoBefore);

  // Her tablet picks up the new key by itself at its next sync, and opens everything.
  const out = await tablet.sync();
  assert.equal(out.newKey, true);
  assert.equal(tablet.ring().version, 2);
  assert.equal((await tablet.store.get('event-after001')).data.title, 'Eye doctor, after');
  assert.equal((await tablet.store.get('event-before01')).data.title, 'Dentist, before');
  await tablet.store.put('events', { title: 'From the tablet' }, { id: 'event-tablet01' });
  await tablet.sync();
  assert.equal(c.recordKeyNumber(await serverCt(await a.token(), 'event-tablet01')), 2, 'its saves use the new key');

  // Locked and opened again with her PIN, with no network: the new key is still there.
  tablet.store.closeSession();
  const net = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new Error('offline'));
  const ring = await tablet.unlock.unlockWithPin(PIN);
  globalThis.fetch = net;
  assert.equal(ring.version, 2);
  await tablet.open(ring);
  assert.equal((await tablet.store.get('event-after001')).data.title, 'Eye doctor, after');

  // The helper that was waiting gets the new key when its wait ends, and the older ones with it.
  const helper = await finishPair(waiting, () => later(DAY + 60000));
  assert.equal(helper.ring().version, 2);
  assert.equal((await helper.store.get('event-before01')).data.title, 'Dentist, before');
  assert.equal((await helper.store.get('event-after001')).data.title, 'Eye doctor, after');

  // Her recovery sheet still works, without her having scanned it: a phone restored from it
  // opens what was saved before and after.
  const restored = await newPhone();
  const j = await restored.account.restoreFromSheet(sheet);
  await restored.account.finishJoin(j.login);
  await restored.open(j.ring);
  await restored.sync();
  assert.equal(restored.ring().version, 2);
  assert.equal((await restored.store.get('event-before01')).data.title, 'Dentist, before');
  assert.equal((await restored.store.get('event-after001')).data.title, 'Eye doctor, after');
  assert.equal(await a.account.testSheet(sheet, a.ring()), true, 'Test my recovery sheet says it works');
});

test('step 10: a phone that never got the key is cancelled; one that had it is removed only with a new key', async (t) => {
  await server();
  const { a } = await mom();
  const tablet = await pair(a, 'owner');
  const helper = await newPhone();
  await helper.account.claimInvite((await a.account.createInvite('helper')).code);
  const [w] = await a.account.waitingDevices();
  // Claimed but not yet approved: Cancel signs it out, nothing more.
  assert.equal((await call('POST', '/api/devices/remove', await a.token(), { deviceId: w.id })).status, 200, 'Cancel before Yes');
  assert.equal((await helper.account.pairProgress()).state, 'refused');
  assert.equal(a.ring().version, 1, 'no new key needed');
  // A helper approved has the key at once (no wait, Jen, Dec 2), like her tablet.
  const h2 = await pair(a, 'helper');
  for (const id of [await tablet.id(), await h2.id()]) assert.equal((await call('POST', '/api/devices/remove', await a.token(), { deviceId: id })).data.error, 'rekey_needed');
});

test('step 10: two phones removing at once end with one key', async (t) => {
  await server();
  const later = timeTravel(t);
  const { a } = await mom();
  const tablet = await pair(a, 'owner');
  const x = await pair(a, 'helper', () => later(DAY + 60000));
  const y = await pair(a, 'owner');
  await tablet.sync();
  await Promise.all([a.account.removeDevice(await x.id()), tablet.account.removeDevice(await y.id())]);
  await a.sync(); await tablet.sync();
  assert.equal(a.ring().version, 3);
  assert.equal(tablet.ring().version, 3);
  assert.ok(await c.sameKey(a.ring().keys.get(3), tablet.ring().keys.get(3)), 'the same newest key on both');
  const devices = (await call('GET', '/api/devices', await a.token())).data.devices.map((d) => d.id).sort();
  assert.deepEqual(devices, [await a.id(), await tablet.id()].sort());

  // On the server: two switches made at the same moment, from the same key. One wins.
  const ring = a.ring(), hh = await a.store.getMeta('householdId'), keys = (await call('GET', '/api/keys', await a.token())).data;
  const lockKey = keys.sheetLock.lockKey;
  const z1 = await pair(a, 'owner'), z2 = await pair(a, 'owner');
  const attempt = async (z) => {
    const k = await c.newHouseholdKey(), wraps = {};
    for (const d of (await call('GET', '/api/keys', await a.token())).data.devices) if (d.id !== await z.id()) wraps[d.id] = await c.wrapForDevice(k, d.publicKey, hh, 4);
    const w = await c.wrapForSheet(k, lockKey, hh, 4);
    return { deviceId: await z.id(), keyVersion: 4, wraps, chain: await c.wrapPreviousKey(k, ring.keys.get(3), hh, 4), recoveryWrap: w,
      sheetLock: { lockKey, v: 4, seal: await c.sealSheetLock(k, lockKey, 4, JSON.stringify(w)) } };
  };
  const [b1, b2] = [await attempt(z1), await attempt(z2)];
  const r = await Promise.all([call('POST', '/api/devices/rekey', await a.token(), b1), call('POST', '/api/devices/rekey', await tablet.token(), b2)]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
  assert.equal(r.find((x) => x.status === 409).data.error, 'new_key', 'the second is told to start again from the newer key');
  assert.equal((await call('GET', '/api/keys', await a.token())).data.keyVersion, 4);
});

const noLock = (env) => env.DB.prepare("DELETE FROM key_wraps WHERE wrapped_for = 'sheetlock'").run();
test('step 9: a phone with no lock-only key asks for the sheet once; an older sheet is refused', async () => {
  const env = await server();
  const { a, sheet } = await mom();
  const tablet = await pair(a, 'owner');
  const other = await pair(a, 'owner');
  // As if her setup happened before Session 2: no lock-only key anywhere.
  await noLock(env);
  await assert.rejects(a.account.removeDevice(await tablet.id()), (e) => e.code === 'need_sheet');
  await assert.rejects(a.account.removeDevice(await tablet.id(), { sheetText: c.formatRecoveryKey(c.newRecoveryKey()) }), (e) => e.code === 'wrong_sheet');
  assert.equal(a.ring().version, 1, 'nothing changed');
  await a.account.removeDevice(await tablet.id(), { sheetText: sheet });
  assert.equal(a.ring().version, 2);
  // Only once: the next Remove doesn't ask.
  await a.account.removeDevice(await other.id());
  assert.equal(a.ring().version, 3);
  const restored = await newPhone();
  const j = await restored.account.restoreFromSheet(sheet);
  assert.equal(j.ring.version, 3);
  assert.deepEqual([...j.ring.keys.keys()].sort(), [1, 2, 3]);
});

test('step 9: Test my recovery sheet keeps its lock-only key, so Remove never has to ask', async () => {
  const env = await server();
  const { a, sheet } = await mom();
  const tablet = await pair(a, 'owner');
  await noLock(env);
  await assert.rejects(a.account.removeDevice(await tablet.id()), (e) => e.code === 'need_sheet');
  assert.equal(await a.account.testSheet(sheet, a.ring()), true);
  await a.account.removeDevice(await tablet.id());
  assert.equal(a.ring().version, 2);
});

test('a new sheet printed after a re-key opens every key; a phone approving with an old key catches up', async (t) => {
  await server();
  const later = timeTravel(t);
  const { a } = await mom();
  const tablet = await pair(a, 'owner');
  const jen = await pair(a, 'helper', () => later(DAY + 60000));
  await a.store.put('events', { title: 'Before' }, { id: 'event-before01' });
  await a.sync();
  await a.account.removeDevice(await jen.id());
  // The tablet hasn't synced since. It adds a phone: it fetches the new key first, by itself.
  const fresh = await newPhone();
  await fresh.account.claimInvite((await tablet.account.createInvite('owner')).code);
  const [d] = await tablet.account.waitingDevices();
  await tablet.account.approveDevice(d, tablet.ring());
  assert.equal(tablet.ring().version, 2);
  const f = await finishPair(fresh);
  assert.equal(f.ring().version, 2);
  assert.equal((await f.store.get('event-before01')).data.title, 'Before');
  // A new sheet, printed on her phone now.
  const text = await a.account.newSheet(a.ring());
  const r = await newPhone();
  const j = await r.account.restoreFromSheet(text);
  await r.account.finishJoin(j.login);
  await r.open(j.ring);
  await r.sync();
  assert.equal((await r.store.get('event-before01')).data.title, 'Before');
  // And the next Remove locks the new key for the new sheet.
  await a.account.removeDevice(await f.id());
  const r2 = await newPhone();
  assert.equal((await r2.account.restoreFromSheet(text)).ring.version, 3);
});

test('step 10: the switch changes nothing if a phone was added, or a sheet printed, at the same moment', async () => {
  const env = await server();
  const { a } = await mom();
  const tablet = await pair(a, 'owner');
  const hh = await a.store.getMeta('householdId');
  const realBatch = env.DB.batch.bind(env.DB);
  const unchanged = async () => {
    assert.equal((await call('GET', '/api/keys', await a.token())).data.keyVersion, 1, 'still key 1');
    assert.equal((await call('POST', '/api/sync', await tablet.token(), {})).status, 200, 'the tablet is not removed');
    assert.equal(a.ring().version, 1);
  };
  // Something happens on another phone between her phone's look and the switch itself, every try.
  const everyTry = (sql) => { env.DB.batch = async (list) => { if (list.length > 3) await env.DB.prepare(sql()).bind(hh).run(); return realBatch(list); }; };

  // A phone approved meanwhile: it has no copy of the new key.
  let n = 0;
  const pk = await c.exportPublicKey((await c.newDeviceKeyPair()).publicKey);
  everyTry(() => `INSERT INTO devices (id, household_id, token_hash, name, kind, public_key, created_at, approved_at, key_available_at)
    VALUES ('late-phone-${++n}', ?1, 'h${n}', 'Late', 'owner', '${pk}', 1, 1, 1)`);
  await assert.rejects(a.account.removeDevice(await tablet.id()), (e) => e.code === 'try_again');
  env.DB.batch = realBatch;
  await unchanged();
  await env.DB.prepare("UPDATE devices SET removed_at = 1 WHERE id LIKE 'late-phone-%'").run();

  // A new sheet printed meanwhile: the lock-only key her phone used is the old sheet's.
  everyTry(() => "UPDATE key_wraps SET data = json_set(data, '$.lockKey', 'another-sheet') WHERE household_id = ?1 AND wrapped_for = 'sheetlock'");
  await assert.rejects(a.account.removeDevice(await tablet.id()), (e) => e.code === 'need_sheet' || e.code === 'try_again');
  env.DB.batch = realBatch;
  await unchanged();
});

// Jen, Dec 1: her household was set up before the lock-only key and the sheet was never checked,
// with Lifehack on several phones since. Nothing is lost; Today asks on her phones (not a
// helper's) until any one of them checks the sheet, and then on none of them.
test("Check your recovery sheet once: her phones ask until one checks it; nothing was at risk meanwhile", async (t) => {
  const env = await server();
  const later = timeTravel(t);
  const { a, sheet } = await mom();
  const tablet = await pair(a, 'owner');
  const jen = await pair(a, 'helper', () => later(DAY + 60000));
  await noLock(env);
  // Several phones, no check: everything still syncs both ways and the sheet still restores it all.
  await a.store.put('events', { title: 'Dentist' }, { id: 'event-dentist1' });
  await a.sync();
  await tablet.sync();
  assert.equal((await tablet.store.get('event-dentist1')).data.title, 'Dentist');
  await tablet.store.put('events', { title: 'Eye doctor' }, { id: 'event-eyedoc01' });
  await tablet.sync();
  await a.sync();
  assert.equal((await a.store.get('event-eyedoc01')).data.title, 'Eye doctor');
  const restored = await newPhone();
  const j = await restored.account.restoreFromSheet(sheet);
  await restored.open(j.ring);
  await restored.unlock.setUpJoinedDevice({ ring: j.ring, pin: PIN, deviceKeys: j.deviceKeys, recoveryWrap: j.recoveryWrap, recoveryVersion: j.recoveryVersion, chain: j.chain });
  await restored.account.finishJoin(j.login);
  await restored.sync();
  assert.equal((await restored.store.get('event-eyedoc01')).data.title, 'Eye doctor', 'the sheet brings it all back');
  // The restore itself left the lock-only key, so the check is done: start again without it.
  await noLock(env);
  for (const p of [a, tablet, restored]) await p.store.setMeta('sheetChecked', null);
  assert.equal(await a.account.sheetNeedsCheck(a.ring()), true, 'her phone asks');
  assert.equal(await tablet.account.sheetNeedsCheck(tablet.ring()), true, 'her tablet asks');
  assert.equal(await jen.account.sheetNeedsCheck(jen.ring()), false, "Jen's phone never asks");
  // She checks it on the tablet: every phone stops asking, and Remove doesn't need the sheet.
  assert.equal(await tablet.account.testSheet(sheet, tablet.ring()), true);
  assert.equal(await tablet.account.sheetNeedsCheck(tablet.ring()), false);
  assert.equal(await a.account.sheetNeedsCheck(a.ring()), false);
  assert.equal(await a.store.getMeta('sheetChecked'), true, 'remembered, so it stops asking the server');
  await a.account.removeDevice(await restored.id());
  assert.equal(a.ring().version, 2);
  // The printed copy is the same sheet: it still opens everything after the re-key.
  assert.equal(a.account.sheetText(sheet.toLowerCase()), sheet);
  const again = await newPhone();
  const k = await again.account.restoreFromSheet(a.account.sheetText(sheet));
  assert.deepEqual([...k.ring.keys.keys()].sort(), [1, 2]);
});
