// Talking to the sync Worker about the household itself: creating it, restoring a phone
// from the recovery sheet (Fix 1, 16), pairing a new device (Fix 2), and the device list.
// No page code here; app.js shows the screens.
import * as c from './crypto.js';
import { getMeta, setMeta, db, countedFetch, sessionRing, adoptKey, learnKeys, ringFromMeta } from './store.js';
import { asRing, ringKey, openRing } from './keyring.js';

let base = ''; // '' = this same site
export function setApiBase(url) { base = url || ''; }

export async function api(path, { method = 'GET', body, token, secret } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (secret) headers['X-Setup-Secret'] = secret;
  let res, text;
  try {
    ({ res, text } = await countedFetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
  } catch {
    throw Object.assign(new Error('OFFLINE'), { code: 'offline' });
  }
  let data = {};
  try { data = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP_${res.status}`), { code: data.error || `http_${res.status}`, status: res.status });
  return data;
}

// The device's own name, shown on her other phone when it asks to be added.
// Chrome hides the model in its user agent ("K"), but gives it when asked (Samsung: "SM-S731U").
export function deviceName(ua = globalThis.navigator?.userAgent || '', model = '') {
  const m = /Android [\d.]+; ([^)]+)\)/.exec(ua);
  let name = (model || (m ? m[1].replace(/ Build.*/, '') : '')).trim();
  if (name === 'K') name = '';
  if (/^SM-/.test(name)) name = 'Samsung ' + name;
  if (name) return name;
  return /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /iPhone|iPad/.test(ua) ? 'iPhone or iPad' : 'Computer';
}
async function thisDeviceName() {
  let model = '';
  try { model = (await globalThis.navigator?.userAgentData?.getHighEntropyValues?.(['model']))?.model || ''; } catch { /* not offered */ }
  return deviceName(undefined, model);
}

async function saveServerLogin({ token, householdId, deviceId, kind }) {
  await setMeta('token', token);
  await setMeta('householdId', householdId);
  await setMeta('serverDeviceId', deviceId);
  await setMeta('kind', kind || 'owner');
}

export const isSynced = async () => !!(await getMeta('token'));
export const isHelper = async () => (await getMeta('kind')) === 'helper';

// ---------- a brand-new household (first setup, from the invite link) ----------
// `made` is from unlock.newHouseholdKeys(): nothing is on the phone yet. The server login
// is saved only once the server has the household.
export async function registerNewHousehold(invite, made) {
  const out = await api('/api/households', { method: 'POST', secret: invite, body: {
    deviceName: await thisDeviceName(), publicKey: await c.exportPublicKey(made.deviceKeys.publicKey),
    recoveryWrap: made.recoveryWrap, recoveryAuth: await c.recoveryAuth(made.recovery), sheetLock: made.sheetLock,
  } });
  await saveServerLogin({ ...out, kind: 'owner' });
  return out;
}

// Checks the setup link before she picks a PIN. Creates nothing.
export const checkInvite = (invite) => api('/api/invite/check', { method: 'POST', secret: invite });

export { inviteFromHash } from './invite.js';

// ---------- recovery sheet ----------
// Accepts what she typed or what the QR code held.
export function readSheet(text) {
  const t = String(text || '').trim();
  return c.parseRecoveryKey(t.startsWith(c.RECOVERY_QR_PREFIX) ? t.slice(c.RECOVERY_QR_PREFIX.length) : t);
}
export const sheetQrText = (recoveryText) => c.RECOVERY_QR_PREFIX + recoveryText.replace(/ /g, '');

// "My phone forgot everything": find the household with the sheet, join it as her own
// device, and open the household key. Returns what the new phone needs to finish setup.
// Session 2: the server also sends the key number the sheet's wrap is for, and the key chain,
// so the restored phone opens records saved under every earlier key too.
export async function restoreFromSheet(text) {
  const bytes = readSheet(text);
  const deviceKeys = await c.newDeviceKeyPair();
  let out;
  try {
    out = await api('/api/restore', { method: 'POST', body: {
      recoveryAuth: await c.recoveryAuth(bytes), deviceName: await thisDeviceName(), publicKey: await c.exportPublicKey(deviceKeys.publicKey),
    } });
  } catch (e) {
    if (e.code === 'no_household') throw new Error('NO_HOUSEHOLD');
    throw e;
  }
  const version = out.keyVersion || 1, chain = out.chain || {};
  let key;
  try { key = await c.openRecoveryWrap(bytes, out.recoveryWrap, out.householdId, version); }
  catch { throw new Error('NO_HOUSEHOLD'); }
  const ring = await openRing({ key, version, householdId: out.householdId, chain });
  // This is the sheet that works now: its lock-only key goes to the server (step 9).
  await api('/api/recovery/lock', { method: 'POST', token: out.token, body: {
    sheetLock: await lockFor(key, version, bytes, out.recoveryWrap), recoveryAuth: await c.recoveryAuth(bytes) } }).then(() => setMeta(SHEET_CHECKED, true)).catch(() => {});
  return { ring, deviceKeys, recoveryWrap: out.recoveryWrap, recoveryVersion: version, chain,
    login: { token: out.token, householdId: out.householdId, deviceId: out.deviceId, kind: 'owner' } };
}

// The sheet's wrap that works now, from the server (when syncing) or this phone.
async function currentRecovery() {
  const token = await getMeta('token');
  if (token) {
    const r = await api('/api/recovery', { token });
    return { recoveryWrap: r.recoveryWrap, version: r.keyVersion || 1, chain: r.chain || {} };
  }
  return { recoveryWrap: await getMeta('recoveryWrap'), version: (await getMeta('recoveryVersion')) || 1, chain: null };
}
const householdId = async () => (await getMeta('householdId')) || '';

// Unlock this phone with the sheet. If the sheet was reprinted on another phone, or her
// information has a newer key, this phone's copy is old, so ask the server for the current one.
export async function unlockWithSheet(text) {
  const bytes = readSheet(text), hh = await householdId();
  let key, version = (await getMeta('recoveryVersion')) || 1;
  try { key = await c.openRecoveryWrap(bytes, await getMeta('recoveryWrap'), hh, version); } catch (e) {
    if (!(await getMeta('token'))) throw e;
    const r = await currentRecovery();
    key = await c.openRecoveryWrap(bytes, r.recoveryWrap, hh, r.version);
    version = r.version;
    await setMeta('recoveryWrap', r.recoveryWrap); await setMeta('recoveryVersion', r.version);
    await setMeta('keyChain', { ...((await getMeta('keyChain')) || {}), ...r.chain });
  }
  return ringFromMeta(key, version);
}

// Does the sheet open the newest key? Probe: a record locked with the key it opens, read back
// with the ring's key of that number.
async function sheetOpens(text, wrap, version, ring) {
  try {
    const k = await c.openRecoveryWrap(readSheet(text), wrap, await householdId(), version);
    const mine = ring.keys.get(version);
    return !!mine && (await c.decryptRecord(mine, await c.encryptRecord(k, 'ok', 'probe'), 'probe')) === 'ok';
  } catch { return false; }
}

// Settings → Test my recovery sheet: checks it opens Lifehack, here and on the server,
// without changing anything she sees (Fix 1). Session 2 step 9: a sheet that works also
// leaves its lock-only key on this phone and the server, so Remove never has to ask for it.
export async function testSheet(text, ring) {
  ring = asRing(ring);
  const bytes = readSheet(text);
  const r = await currentRecovery();
  const ok = await sheetOpens(text, r.recoveryWrap, r.version, ring);
  if (!ok) return false;
  await setMeta('recoveryWrap', r.recoveryWrap); await setMeta('recoveryVersion', r.version);
  const token = await getMeta('token');
  if (token && !(await isHelper())) {
    await api('/api/recovery/lock', { method: 'POST', token, body: {
      sheetLock: await lockFor(ring.keys.get(r.version), r.version, bytes, r.recoveryWrap), recoveryAuth: await c.recoveryAuth(bytes) } }).then(() => setMeta(SHEET_CHECKED, true)).catch(() => {});
  }
  return true;
}

// A new sheet: new recovery key, saved on the server first (when syncing), so a failed
// upload never leaves her holding a sheet that doesn't work.
// Session 1 step 4: the old sheet stops working as soon as the new one is saved, so the new
// one is kept on this phone (locked with the household key) until she taps "I printed it or
// wrote it down". It's kept before the upload, so closing the phone at any moment can't lose it.
export async function newSheet(ring) {
  ring = asRing(ring);
  const bytes = c.newRecoveryKey();
  const recoveryWrap = await c.recoveryWrapFor(ringKey(ring), bytes, ring.version);
  const text = c.formatRecoveryKey(bytes);
  await keepSheet(ring, text, recoveryWrap);
  const token = await getMeta('token');
  if (token) {
    await api('/api/recovery', { method: 'POST', token, body: { recoveryWrap, recoveryAuth: await c.recoveryAuth(bytes), keyVersion: ring.version,
      sheetLock: await lockFor(ringKey(ring), ring.version, bytes, recoveryWrap) } });
    await setMeta(SHEET_CHECKED, true);
  }
  await setMeta('recoveryWrap', recoveryWrap); await setMeta('recoveryVersion', ring.version);
  return text;
}

const PENDING_SHEET = 'pendingSheet';
// `setup`: the sheet from first setup, which then goes on to the pay schedule.
export async function keepSheet(ring, text, recoveryWrap, { setup = false } = {}) {
  ring = asRing(ring);
  await setMeta(PENDING_SHEET, { recoveryWrap, enc: await c.encryptRecord(ringKey(ring), { text, setup }, 'pending-sheet', ring.version) });
}
// The sheet to show again when she opens Lifehack: { text, setup }, or null. Shown only if it's
// the sheet that works now (it opens what the server has); one that never reached the server is
// dropped, because her old sheet still works. Offline, it waits for the next time.
export async function sheetToShow(ring) {
  ring = asRing(ring);
  const p = await getMeta(PENDING_SHEET);
  if (!p) return null;
  const sheet = await c.decryptRecord(ring.keys, p.enc, 'pending-sheet');
  const r = await currentRecovery();
  if (r.recoveryWrap !== p.recoveryWrap && !(await sheetOpens(sheet.text, r.recoveryWrap, r.version, ring))) { await db.meta.delete(PENDING_SHEET); return null; }
  await setMeta('recoveryWrap', r.recoveryWrap); await setMeta('recoveryVersion', r.version);
  return sheet;
}
// She tapped "I printed it or wrote it down".
export const sheetPrinted = () => db.meta.delete(PENDING_SHEET);

// ---------- the sheet's lock-only key (Session 2 step 9) ----------
// The server keeps the public half of the sheet's lock-only key, sealed with the household key
// it goes with (crypto.js sealSheetLock). Every one of her phones can check it, and uses it only
// when the seal opens with its newest key and the sheet's wrap the server has now. Saved at
// setup, a new sheet, a restore and Test my recovery sheet, and sealed again at each re-key.
const lockFor = async (key, n, sheetBytesOrLockKey, recoveryWrap) => {
  const lockKey = typeof sheetBytesOrLockKey === 'string' ? sheetBytesOrLockKey : (await c.sheetLockKeys(sheetBytesOrLockKey)).publicKey;
  return { lockKey, v: n, seal: await c.sealSheetLock(key, lockKey, n, recoveryWrap) };
};
async function trustedSheetLock(ring, k) {
  const l = k.sheetLock;
  if (!l || l.v !== ring.version || k.keyVersion !== ring.version || !ring.keys.has(l.v)) return '';
  try { return (await c.openSheetLock(ring.keys.get(l.v), l.seal, l.v, k.recoveryWrap)) === l.lockKey ? l.lockKey : ''; } catch { return ''; }
}

// Check your recovery sheet once (Jen, Dec 1). Her household was set up before the lock-only
// key existed, so the server has none until a sheet is checked on any one of her phones; until
// then Remove has to ask for the sheet. The key can only come from the sheet itself (nothing on
// a phone or the server holds it), so Today asks her to check it, on her phones only. Once any
// phone has, every phone sees the server's copy and the card goes. A phone that hasn't picked up
// a newer key yet, or no signal, never shows it.
const SHEET_CHECKED = 'sheetChecked';
export async function sheetNeedsCheck(ring) {
  const token = await getMeta('token');
  if (!token || (await isHelper()) || (await getMeta(SHEET_CHECKED))) return false;
  ring = asRing(ring);
  const k = await api('/api/keys', { token });
  if (k.keyVersion !== ring.version) return false;
  if (await trustedSheetLock(ring, k)) { await setMeta(SHEET_CHECKED, true); return false; }
  return true;
}
// The sheet in its 13 groups, from what she typed, scanned or opened.
export const sheetText = (text) => c.formatRecoveryKey(readSheet(text));

// ---------- pairing: the new device ----------
export async function claimInvite(code) {
  const deviceKeys = await c.newDeviceKeyPair();
  const publicKey = await c.exportPublicKey(deviceKeys.publicKey);
  const out = await api('/api/pair/claim', { method: 'POST', body: { code, deviceName: await thisDeviceName(), publicKey } });
  await setMeta('deviceKeys', deviceKeys);
  await setMeta('pairPending', { token: out.token, householdId: out.householdId, deviceId: out.deviceId, kind: out.kind, publicKey });
  return { kind: out.kind, match: await c.pairingCode(publicKey, out.householdId) };
}

export const pendingPair = () => getMeta('pairPending');

// ---------- a helper asks from their own phone (Jen, Dec 2) ----------
// The helper's phone (not set up yet) makes a request and texts her a link. The link holds the
// code and a fingerprint of this phone's key; her phone checks the fingerprint before it locks
// anything for it, so nobody between the two phones can swap in another phone.
export const keyFingerprint = async (publicKey) => (await c.sha256b64(publicKey)).slice(0, 16);
export const helpLink = (origin, code, fp) => `${origin}#help=${code}.${fp}`;
// '…#help=CODE.FP' (or the link's text) → { code, fp }, or null.
export function helpFromLink(text) {
  const m = /help=([A-Za-z0-9]{8})\.([A-Za-z0-9_-]{16})/.exec(String(text || ''));
  return m ? { code: m[1], fp: m[2] } : null;
}
export async function askToHelp(name, origin) {
  const deviceKeys = await c.newDeviceKeyPair();
  const publicKey = await c.exportPublicKey(deviceKeys.publicKey);
  const who = String(name || '').trim().slice(0, 40);
  const deviceName = who ? `${who}'s phone` : await thisDeviceName();
  const out = await api('/api/pair/ask', { method: 'POST', body: { deviceName, publicKey } });
  const link = helpLink(origin, out.code, await keyFingerprint(publicKey));
  await setMeta('deviceKeys', deviceKeys);
  await setMeta('pairPending', { token: out.token, householdId: null, deviceId: out.deviceId, kind: 'helper', publicKey, ask: { link, name: who, expiresAt: out.expiresAt } });
  return { link };
}
// Her phone, opening the link: who is asking. Throws { code: 'bad_code' } for a link that was
// answered, ran out or was changed.
export async function lookAsk({ code, fp }) {
  const who = await api('/api/pair/asked', { method: 'POST', token: await getMeta('token'), body: { code } });
  if ((await keyFingerprint(who.publicKey)) !== fp) throw Object.assign(new Error('bad_code'), { code: 'bad_code' });
  return { name: who.name };
}
// Accept: the phone joins her household, and this phone locks the key for it (as Yes does).
export async function acceptAsk({ code, fp }, ring) {
  const token = await getMeta('token');
  const { device } = await api('/api/pair/answer', { method: 'POST', token, body: { code, accept: true } });
  if ((await keyFingerprint(device.publicKey)) !== fp) {
    await api('/api/pair/refuse', { method: 'POST', token, body: { deviceId: device.id } }).catch(() => {});
    throw Object.assign(new Error('bad_code'), { code: 'bad_code' });
  }
  await approveDevice(device, ring);
  return { name: device.name };
}
export const declineAsk = async ({ code }) => api('/api/pair/answer', { method: 'POST', token: await getMeta('token'), body: { code, accept: false } });

export async function cancelPair() {
  await db.meta.delete('pairPending');
  await db.meta.delete('deviceKeys');
}

// How is the request going? 'waiting' | 'ready' | 'refused' | 'removed' | 'expired' (a helper's request link ran out).
export async function pairProgress() {
  const p = await getMeta('pairPending');
  if (!p) return { state: 'none' };
  const s = await api('/api/pair/status', { token: p.token });
  const out = { state: s.state, kind: s.kind, ask: p.ask || null, match: p.householdId ? await c.pairingCode(p.publicKey, p.householdId) : '' };
  if (s.state === 'ready') {
    p.householdId = s.householdId; // a helper's request learns her household once she accepts
    const deviceKeys = await getMeta('deviceKeys');
    const version = s.keyVersion || 1, chain = s.chain || {};
    const key = await c.unwrapForDevice(s.wrap, deviceKeys.privateKey, p.householdId, version);
    out.ring = await openRing({ key, version, householdId: p.householdId, chain });
    out.chain = chain;
    out.deviceKeys = deviceKeys;
    out.recoveryWrap = s.recoveryWrap;
    out.recoveryVersion = s.recoveryVersion || version;
    out.login = { token: p.token, householdId: p.householdId, deviceId: p.deviceId, kind: p.kind };
  }
  return out;
}

// After the new phone has its PIN: keep the server login and forget the pending request.
export async function finishJoin(login) {
  await saveServerLogin(login);
  await db.meta.delete('pairPending');
}

// ---------- pairing: her phone, approving ----------
export async function createInvite(kind) {
  return api('/api/pair/invite', { method: 'POST', token: await getMeta('token'), body: { kind } });
}

// Devices waiting for a Yes, each with the 6 digits her screen should show.
export async function waitingDevices() {
  const hh = await getMeta('householdId');
  const { devices } = await api('/api/pair/pending', { token: await getMeta('token') });
  return Promise.all(devices.map(async (d) => ({ ...d, match: await c.pairingCode(d.publicKey, hh) })));
}

// Gives the new phone the newest key. If her information got a newer key on another phone
// meanwhile, this phone fetches it and tries once more.
export async function approveDevice(device, ring) {
  ring = asRing(ring);
  const hh = await getMeta('householdId'), token = await getMeta('token');
  for (let tries = 0; ; tries++) {
    const wrap = await c.wrapForDevice(ringKey(ring), device.publicKey, hh, ring.version);
    try { return await api('/api/pair/approve', { method: 'POST', token, body: { deviceId: device.id, wrap, keyVersion: ring.version } }); }
    catch (e) { if (e.code !== 'new_key' || tries || !(await learnKeys(base, token))) throw e; }
  }
}

export async function refuseDevice(device) {
  return api('/api/pair/refuse', { method: 'POST', token: await getMeta('token'), body: { deviceId: device.id } });
}

export async function listDevices() {
  return (await api('/api/devices', { token: await getMeta('token') })).devices;
}

// A phone that never got the key: signed out, nothing more.
export async function cancelDevice(id) {
  return api('/api/devices/remove', { method: 'POST', token: await getMeta('token'), body: { deviceId: id } });
}

// ---------- removing a phone: a new key (Session 2 step 10) ----------
// Her phone makes a new household key and locks it for each phone that stays, for the recovery sheet (with its lock-only key) and with the key chain.
// The server switches over in one step; the removed phone gets nothing. Saves from then on use
// the new key; records saved before stay on the old one, which the removed phone had seen.
// Throws { code: 'need_sheet' } when this phone has no lock-only key for the sheet that works
// now: the app asks her to scan it once, and calls again with `sheetText`.
export async function removeDevice(id, { sheetText = '' } = {}) {
  const token = await getMeta('token'), hh = await householdId();
  const bytes = sheetText ? readSheet(sheetText) : null;
  const recoveryAuth = bytes ? await c.recoveryAuth(bytes) : undefined;
  for (let tries = 0; ; tries++) {
    await learnKeys(base, token); // the newest key first, if another phone made one
    const ring = sessionRing();
    const k = await api('/api/keys', { token });
    const lockKey = bytes ? (await c.sheetLockKeys(bytes)).publicKey : await trustedSheetLock(ring, k);
    if (!lockKey) throw Object.assign(new Error('NEED_SHEET'), { code: 'need_sheet' });
    const n = ring.version + 1, key = await c.newHouseholdKey();
    const wraps = {};
    for (const d of k.devices) if (d.id !== id) wraps[d.id] = await c.wrapForDevice(key, d.publicKey, hh, n);
    const chain = await c.wrapPreviousKey(key, ringKey(ring), hh, n);
    const w = await c.wrapForSheet(key, lockKey, hh, n);
    const recoveryWrap = JSON.stringify({ epk: w.epk, data: w.data }); // as the server keeps it
    try {
      const out = await api('/api/devices/rekey', { method: 'POST', token, body: {
        deviceId: id, keyVersion: n, wraps, chain, recoveryWrap: w, sheetLock: await lockFor(key, n, lockKey, recoveryWrap), ...(recoveryAuth ? { recoveryAuth } : {}),
      } });
      await adoptKey(key, n, { chain: { [n]: chain }, recoveryWrap: out.recoveryWrap });
      await setMeta(SHEET_CHECKED, true);
      return out;
    } catch (e) {
      // Another phone re-keyed or added a phone at the same moment: start again from the newest key.
      if ((e.code === 'new_key' || e.code === 'try_again') && tries < 3) continue;
      if (e.code === 'scan_sheet') throw Object.assign(new Error('NEED_SHEET'), { code: 'need_sheet' });
      throw e;
    }
  }
}
