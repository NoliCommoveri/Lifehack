// Talking to the sync Worker about the household itself: creating it, restoring a phone
// from the recovery sheet (Fix 1, 16), pairing a new device (Fix 2), and the device list.
// No page code here; app.js shows the screens.
import * as c from './crypto.js';
import { getMeta, setMeta, db, countedFetch } from './store.js';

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
    recoveryWrap: made.recoveryWrap, recoveryAuth: await c.recoveryAuth(made.recovery),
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
  let key;
  try { key = await c.unwrapHouseholdKey(await c.recoveryWrappingKey(bytes), out.recoveryWrap, 'recovery'); }
  catch { throw new Error('NO_HOUSEHOLD'); }
  return { key, deviceKeys, recoveryWrap: out.recoveryWrap, login: { token: out.token, householdId: out.householdId, deviceId: out.deviceId, kind: 'owner' } };
}

// Unlock this phone with the sheet. If the sheet was reprinted on another phone, this
// phone's copy is old, so ask the server for the current one.
export async function unlockWithSheet(text) {
  const wk = await c.recoveryWrappingKey(readSheet(text));
  try { return await c.unwrapHouseholdKey(wk, await getMeta('recoveryWrap'), 'recovery'); } catch (e) {
    const token = await getMeta('token');
    if (!token) throw e;
    const { recoveryWrap } = await api('/api/recovery', { token });
    const key = await c.unwrapHouseholdKey(wk, recoveryWrap, 'recovery');
    await setMeta('recoveryWrap', recoveryWrap);
    return key;
  }
}

// Settings → Test my recovery sheet: checks it opens Lifehack, here and on the server,
// without changing anything (Fix 1).
export async function testSheet(text, key) {
  const wk = await c.recoveryWrappingKey(readSheet(text));
  const opens = async (wrap) => {
    try {
      const k = await c.unwrapHouseholdKey(wk, wrap, 'recovery');
      const probe = await c.encryptRecord(key, 'ok', 'probe');
      return (await c.decryptRecord(k, probe, 'probe')) === 'ok';
    } catch { return false; }
  };
  const token = await getMeta('token');
  if (token) {
    const { recoveryWrap } = await api('/api/recovery', { token });
    const ok = await opens(recoveryWrap);
    if (ok) await setMeta('recoveryWrap', recoveryWrap);
    return ok;
  }
  return opens(await getMeta('recoveryWrap'));
}

// A new sheet: new recovery key, saved on the server first (when syncing), so a failed
// upload never leaves her holding a sheet that doesn't work.
// Session 1 step 4: the old sheet stops working as soon as the new one is saved, so the new
// one is kept on this phone (locked with the household key) until she taps "I printed it or
// wrote it down". It's kept before the upload, so closing the phone at any moment can't lose it.
export async function newSheet(key) {
  const bytes = c.newRecoveryKey();
  const recoveryWrap = await c.wrapHouseholdKey(await c.recoveryWrappingKey(bytes), key, 'recovery');
  const text = c.formatRecoveryKey(bytes);
  await keepSheet(key, text, recoveryWrap);
  const token = await getMeta('token');
  if (token) await api('/api/recovery', { method: 'POST', token, body: { recoveryWrap, recoveryAuth: await c.recoveryAuth(bytes) } });
  await setMeta('recoveryWrap', recoveryWrap);
  return text;
}

const PENDING_SHEET = 'pendingSheet';
// `setup`: the sheet from first setup, which then goes on to the pay schedule.
export async function keepSheet(key, text, recoveryWrap, { setup = false } = {}) {
  await setMeta(PENDING_SHEET, { recoveryWrap, enc: await c.encryptRecord(key, { text, setup }, 'pending-sheet') });
}
// The sheet to show again when she opens Lifehack: { text, setup }, or null. Shown only if it's
// the sheet that works now (the server has it); one that never reached the server is dropped,
// because her old sheet still works. Offline, it waits for the next time.
export async function sheetToShow(key) {
  const p = await getMeta(PENDING_SHEET);
  if (!p) return null;
  const token = await getMeta('token');
  const current = token ? (await api('/api/recovery', { token })).recoveryWrap : await getMeta('recoveryWrap');
  if (current !== p.recoveryWrap) { await db.meta.delete(PENDING_SHEET); return null; }
  await setMeta('recoveryWrap', current);
  return c.decryptRecord(key, p.enc, 'pending-sheet');
}
// She tapped "I printed it or wrote it down".
export const sheetPrinted = () => db.meta.delete(PENDING_SHEET);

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

export async function cancelPair() {
  await db.meta.delete('pairPending');
  await db.meta.delete('deviceKeys');
}

// How is the request going? 'waiting' | 'approved' (helper, key comes later) | 'ready' | 'refused'.
export async function pairProgress() {
  const p = await getMeta('pairPending');
  if (!p) return { state: 'none' };
  const s = await api('/api/pair/status', { token: p.token });
  const out = { state: s.state, kind: s.kind, keyAvailableAt: s.keyAvailableAt, match: await c.pairingCode(p.publicKey, p.householdId) };
  if (s.state === 'ready') {
    const deviceKeys = await getMeta('deviceKeys');
    out.key = await c.unwrapForDevice(s.wrap, deviceKeys.privateKey, p.householdId);
    out.deviceKeys = deviceKeys;
    out.recoveryWrap = s.recoveryWrap;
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

export async function approveDevice(device, key) {
  const hh = await getMeta('householdId');
  const wrap = await c.wrapForDevice(key, device.publicKey, hh);
  return api('/api/pair/approve', { method: 'POST', token: await getMeta('token'), body: { deviceId: device.id, wrap } });
}

export async function refuseDevice(device) {
  return api('/api/pair/refuse', { method: 'POST', token: await getMeta('token'), body: { deviceId: device.id } });
}

export async function listDevices() {
  return (await api('/api/devices', { token: await getMeta('token') })).devices;
}

export async function removeDevice(id) {
  return api('/api/devices/remove', { method: 'POST', token: await getMeta('token'), body: { deviceId: id } });
}
