import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../public/js/core/crypto.js';

test('records round-trip and are bound to their id', async () => {
  const k = await c.newHouseholdKey();
  const rec = { table: 'glucose_readings', date: '2026-11-27', mgdl: 113 };
  const blob = await c.encryptRecord(k, rec, 'id-1');
  assert.ok(blob.startsWith('v1.') && !blob.includes('113'));
  assert.deepEqual(await c.decryptRecord(k, blob, 'id-1'), rec);
  await assert.rejects(c.decryptRecord(k, blob, 'id-2')); // moved onto another record
  await assert.rejects(c.decryptRecord(k, 'v2.abc', 'id-1'), /UPDATE_APP/);
});

test('PIN wraps and unwraps the household key; wrong PIN fails', async () => {
  const k = await c.newHouseholdKey();
  const salt = c.randomBytes(16);
  const wk = await c.pinWrappingKey('482913', salt, 1000);
  const w = await c.wrapHouseholdKey(wk, k, 'pin');
  const k2 = await c.unwrapHouseholdKey(await c.pinWrappingKey('482913', salt, 1000), w, 'pin');
  const blob = await c.encryptRecord(k, { a: 1 }, 'x');
  assert.deepEqual(await c.decryptRecord(k2, blob, 'x'), { a: 1 });
  await assert.rejects(c.unwrapHouseholdKey(await c.pinWrappingKey('000000', salt, 1000), w, 'pin'));
});

test('recovery key: format, parse back (even with misreads), and unwrap', async () => {
  const raw = c.newRecoveryKey();
  const text = c.formatRecoveryKey(raw);
  assert.equal(text.split(' ').length, 13);
  const misread = text.toLowerCase().replace(/0/g, 'o').replace(/1/g, 'l');
  assert.deepEqual(c.parseRecoveryKey(misread), raw);
  const k = await c.newHouseholdKey();
  const w = await c.wrapHouseholdKey(await c.recoveryWrappingKey(raw), k, 'recovery');
  const k2 = await c.unwrapHouseholdKey(await c.recoveryWrappingKey(c.parseRecoveryKey(text)), w, 'recovery');
  assert.deepEqual(await c.decryptRecord(k2, await c.encryptRecord(k, 'hi', 'r'), 'r'), 'hi');
});

test('device pairing: wrap for a new device, codes match only for the real key', async () => {
  const hh = 'household-123';
  const k = await c.newHouseholdKey();
  const newDev = await c.newDeviceKeyPair();
  const pub = await c.exportPublicKey(newDev.publicKey);
  const wrapped = await c.wrapForDevice(k, pub, hh);
  const k2 = await c.unwrapForDevice(wrapped, newDev.privateKey, hh);
  assert.deepEqual(await c.decryptRecord(k2, await c.encryptRecord(k, 7, 'z'), 'z'), 7);

  const code = await c.pairingCode(pub, hh);
  assert.match(code, /^\d{6}$/);
  assert.equal(code, await c.pairingCode(pub, hh));
  const attacker = await c.exportPublicKey((await c.newDeviceKeyPair()).publicKey);
  assert.notEqual(code, await c.pairingCode(attacker, hh));
});

test('base64url round trip', () => {
  const b = c.randomBytes(1000);
  assert.deepEqual(c.unb64(c.b64(b)), b);
});

test('the sheet gives a separate login secret that cannot open the household key', async () => {
  const raw = c.newRecoveryKey();
  const auth = await c.recoveryAuth(raw);
  assert.equal(auth, await c.recoveryAuth(c.parseRecoveryKey(c.formatRecoveryKey(raw))));
  assert.notEqual(auth, await c.recoveryAuth(c.newRecoveryKey()));
  // Used as if it were the sheet, it does not unwrap the key.
  const k = await c.newHouseholdKey();
  const w = await c.wrapHouseholdKey(await c.recoveryWrappingKey(raw), k, 'recovery');
  await assert.rejects(c.unwrapHouseholdKey(await c.recoveryWrappingKey(c.unb64(auth)), w, 'recovery'));
});
