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

test('photos and reports are locked with the household key and bound to their id', async () => {
  const { newHouseholdKey, encryptBytes, decryptBytes } = await import('../public/js/core/crypto.js');
  const key = await newHouseholdKey();
  const bytes = new Uint8Array([37, 80, 68, 70, 1, 2, 3]);
  const locked = await encryptBytes(key, bytes, 'receipt0001');
  assert.ok(!Buffer.from(locked).includes(Buffer.from(bytes))); // not readable as sent
  assert.deepEqual([...await decryptBytes(key, locked, 'receipt0001')], [...bytes]);
  await assert.rejects(decryptBytes(key, locked, 'receipt0002')); // moved onto another id
  await assert.rejects(decryptBytes(await newHouseholdKey(), locked, 'receipt0001')); // another household
});

test("the phone's kept copy of her balances opens only with its own key", async () => {
  const { newDeviceKeyPair, sealBankSnapshot, openBankSnapshot } = await import('../public/js/core/crypto.js');
  const mine = await newDeviceKeyPair(), other = await newDeviceKeyPair();
  const sealed = await sealBankSnapshot(mine.publicKey, 'hh1', { v: 1, fetchedAt: 5, accounts: [{ id: 'A', balance: 10 }] });
  assert.equal((await openBankSnapshot(sealed, mine.privateKey, 'hh1')).accounts[0].balance, 10);
  await assert.rejects(openBankSnapshot(sealed, other.privateKey, 'hh1'));
  await assert.rejects(openBankSnapshot(sealed, mine.privateKey, 'hh2'));
});
