// Unlocking (fingerprint via passkey PRF, or PIN) and first-time setup.
// The household key is never stored in the clear: only wrapped by the PIN key,
// the passkey's PRF secret, the recovery key, and this device's key pair.
// Session 2: her PIN and fingerprint open one key (unlockVersion); every other key this phone
// has comes from it (keyring.js). Unlocking returns all of them, as a ring.
import * as c from './crypto.js';
import { getMeta, setMeta, ringFromMeta, db } from './store.js';
import { asRing, ringKey } from './keyring.js';

const RP_NAME = 'Lifehack';
const PRF_SALT = new TextEncoder().encode('lifehack-unlock-v1'); // fixed: same secret every unlock

// ---------- PIN wait after wrong tries (Fix 6) ----------
// 5 free tries; then 1 minute, doubling; after 10, only fingerprint or recovery sheet.
export async function pinWait() {
  const f = (await getMeta('pinFails')) || { n: 0, until: 0 };
  if (f.n >= 10) return { blocked: true };
  return { blocked: false, waitMs: Math.max(0, f.until - Date.now()), fails: f.n };
}
async function recordPinFail() {
  const f = (await getMeta('pinFails')) || { n: 0, until: 0 };
  f.n++;
  f.until = f.n >= 5 ? Date.now() + 60000 * 2 ** (f.n - 5) : 0;
  await setMeta('pinFails', f);
}

export async function unlockWithPin(pin) {
  const w = await pinWait();
  if (w.blocked) throw new Error('PIN_BLOCKED');
  if (w.waitMs > 0) throw new Error('PIN_WAIT');
  const salt = c.unb64(await getMeta('pinSalt'));
  try {
    const key = await c.unwrapHouseholdKey(await c.pinWrappingKey(pin, salt, await getMeta('pinRounds')), await getMeta('pinWrap'), 'pin');
    await setMeta('pinFails', { n: 0, until: 0 });
    return ringFromMeta(key);
  } catch {
    await recordPinFail();
    throw new Error('PIN_WRONG');
  }
}

// ---------- passkey + PRF ----------
export async function platformPasskeyAvailable() {
  return !!(globalThis.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.());
}

export async function createPasskey(userName) {
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: RP_NAME }, // rp.id defaults to this site's address
    user: { id: c.randomBytes(16), name: userName, displayName: userName },
    challenge: c.randomBytes(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
    extensions: { prf: { eval: { first: PRF_SALT } } },
  } });
  const ext = cred.getClientExtensionResults().prf || {};
  return { credId: c.b64(cred.rawId), prfEnabled: !!ext.enabled, prfAtCreate: ext.results?.first ? new Uint8Array(ext.results.first) : null };
}

// Returns the 32-byte PRF secret, or null if this phone/browser doesn't support PRF.
export async function passkeyPrf(credId) {
  const a = await navigator.credentials.get({ publicKey: {
    challenge: c.randomBytes(32),
    allowCredentials: credId ? [{ type: 'public-key', id: c.unb64(credId) }] : [],
    userVerification: 'required',
    extensions: { prf: { eval: { first: PRF_SALT } } },
  } });
  const r = a.getClientExtensionResults().prf?.results?.first;
  return r ? new Uint8Array(r) : null;
}

export async function unlockWithFingerprint() {
  const prf = await passkeyPrf(await getMeta('credId'));
  if (!prf) throw new Error('NO_PRF');
  return ringFromMeta(await c.unwrapHouseholdKey(await c.prfWrappingKey(prf), await getMeta('prfWrap'), 'prf'));
}

// ---------- setting up this device ----------
// Saves everything this phone needs to unlock: the newest household key wrapped by her PIN
// and (later) her fingerprint, the key chain that opens the older ones, her device key pair,
// and the recovery wrap.
async function saveLocalUnlock({ ring, pin, deviceKeys, recoveryWrap, recoveryVersion = 1, chain = {} }) {
  ring = asRing(ring);
  const salt = c.randomBytes(16);
  const rounds = c.PIN_ROUNDS;
  await setMeta('deviceId', c.b64(c.randomBytes(9))); // for edit stamps (hlc), not the server's id
  await setMeta('pinSalt', c.b64(salt));
  await setMeta('pinRounds', rounds);
  await setMeta('pinWrap', await c.wrapHouseholdKey(await c.pinWrappingKey(pin, salt, rounds), ringKey(ring), 'pin'));
  await setMeta('unlockVersion', ring.version);
  await setMeta('keyChain', chain);
  await db.meta.delete('newestKey');
  await setMeta('pinFails', { n: 0, until: 0 });
  await setMeta('deviceKeys', deviceKeys); // CryptoKey objects store directly in IndexedDB
  if (recoveryWrap) { await setMeta('recoveryWrap', recoveryWrap); await setMeta('recoveryVersion', recoveryVersion); }
  await setMeta('setupDone', true);
}

// This device starts a new household. Everything is made in memory first; `register`
// (the server step) runs before anything is saved, so if it fails the phone is left
// exactly as it was and setup can simply be tried again.
export async function newHouseholdKeys() {
  const key = await c.newHouseholdKey();
  const recovery = c.newRecoveryKey();
  const recoveryWrap = await c.recoveryWrapFor(key, recovery, 1);
  const lockKey = (await c.sheetLockKeys(recovery)).publicKey; // Session 2 step 9: from the start
  return {
    key, ring: asRing(key), recovery, recoveryText: c.formatRecoveryKey(recovery), deviceKeys: await c.newDeviceKeyPair(), recoveryWrap,
    sheetLock: { lockKey, v: 1, seal: await c.sealSheetLock(key, lockKey, 1, recoveryWrap) },
  };
}
export async function saveNewHousehold(made, pin) {
  await saveLocalUnlock({ ring: made.ring, pin, deviceKeys: made.deviceKeys, recoveryWrap: made.recoveryWrap });
}

// This device joins her household (paired, or restored from the sheet) with its own PIN.
export async function setUpJoinedDevice({ ring, pin, deviceKeys, recoveryWrap, recoveryVersion, chain }) {
  await saveLocalUnlock({ ring, pin, deviceKeys, recoveryWrap, recoveryVersion, chain });
}

// Adds fingerprint unlock after setup. Returns false if PRF isn't supported (PIN stays the lock).
// The fingerprint opens the same key as her PIN.
export async function addFingerprint(ring, userName) {
  const key = asRing(ring).keys.get((await getMeta('unlockVersion')) || 1);
  const made = await createPasskey(userName);
  await setMeta('credId', made.credId);
  const prf = made.prfAtCreate || (made.prfEnabled ? await passkeyPrf(made.credId) : null);
  if (!prf) { await setMeta('prf', false); return false; }
  await setMeta('prfWrap', await c.wrapHouseholdKey(await c.prfWrappingKey(prf), key, 'prf'));
  await setMeta('prf', true);
  return true;
}

// ---------- staying open (Jen, Dec 2) ----------
// Her phone closes Lifehack in the background when she opens the camera or another app. So that
// doesn't mean unlocking again, each unlock keeps a pass on this phone: her unlock key, locked
// with a key that can't be read out of the browser (crypto.newStayKey), and when she last left.
// Opening again before "Lock Lifehack after" runs out (leaving.js) opens without her PIN or
// fingerprint. Locking, by the time running out or Lock Lifehack now, throws the pass away.
export async function keepOpen(ring, { now, today }) {
  const version = (await getMeta('unlockVersion')) || 1;
  const key = asRing(ring).keys.get(version);
  if (!key) return;
  const stayKey = await c.newStayKey();
  await setMeta('stay', { stayKey, wrap: await c.wrapHouseholdKey(stayKey, key, 'stay'), version, leftAt: now, leftDay: today });
}
// She's leaving (or still here): the time runs from now.
export async function stillHere({ now, today }) {
  const s = await getMeta('stay');
  if (s) await setMeta('stay', { ...s, leftAt: now, leftDay: today });
}
export const dropStay = () => db.meta.delete('stay');
// Opening again: every key, if the pass is still good; otherwise null (the lock screen).
export async function reopen({ now, today, after, lockDue }) {
  const s = await getMeta('stay');
  if (!s) return null;
  if (lockDue({ after, leftAt: s.leftAt, leftDay: s.leftDay, now, today })) { await dropStay(); return null; }
  try { return await ringFromMeta(await c.unwrapHouseholdKey(s.stayKey, s.wrap, 'stay'), s.version); }
  catch { await dropStay(); return null; }
}
