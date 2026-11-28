// On-device database (IndexedDB through Dexie, loaded as /vendor/dexie.min.js).
// Every record body is encrypted; only a few index fields stay plain, and those
// never leave the phone (Fix 4: "decrypt only what's on screen").
import { encryptRecord, decryptRecord, encryptBytes, decryptBytes, randomBytes, b64 } from './crypto.js';
import { addUse, monthOf, HEADER_BYTES } from './datause.js';

const Dexie = globalThis.Dexie;
export const db = new Dexie('lifehack');

// Fix 17: never edit a past version; add db.version(2)… with an upgrade step.
db.version(1).stores({
  records: 'id, [table+date], table, dirty',  // { id, table, date, hlc, deleted, enc, dirty: 0|1 }
  meta: 'k',                                  // device-only settings and wrapped keys
});

// Phase 6: photos and reports. Each file is kept here locked (encrypted), as it is in R2.
// { id, enc: Uint8Array, pending: 0 | 1 (to send), gone: 0 | 1 (to delete there) }
db.version(2).stores({
  records: 'id, [table+date], table, dirty',
  meta: 'k',
  files: 'id, pending',
});

export const getMeta = async (k) => (await db.meta.get(k))?.v;
export const setMeta = (k, v) => db.meta.put({ k, v });

export function newRecordId() { return b64(randomBytes(12)); }

let session = null; // { key, clock } while unlocked; cleared on lock
export function openSession(key, clock) { session = { key, clock }; }
export function closeSession() { session = null; }
export const isUnlocked = () => !!session;
function need() { if (!session) throw new Error('LOCKED'); return session; }

// Told about every save and delete, so a helper's phone can list its changes in the
// activity list (Fix 7). Set by app.js; null on her own phones.
let onWrite = null;
export function setOnWrite(fn) { onWrite = fn; }
async function told(change) {
  try { await onWrite?.(change); } catch { /* the activity list never stops a save */ }
}

// Save a record. `date` is the plain local index (YYYY-MM-DD) for day lookups.
export async function put(table, data, { id = newRecordId(), date = '' } = {}) {
  const { key, clock } = need();
  const before = onWrite ? (await get(id))?.data ?? null : null;
  const body = { table, date, data };
  await db.records.put({ id, table, date, hlc: clock.now(), deleted: 0, enc: await encryptRecord(key, body, id), dirty: 1 });
  if (onWrite) await told({ table, id, date, data, before, deleted: false });
  return id;
}

export async function get(id) {
  const { key } = need();
  const r = await db.records.get(id);
  if (!r || r.deleted) return null;
  return { id, ...(await decryptRecord(key, r.enc, id)) };
}

// Records of one table between two dates (inclusive). Decrypts only those.
export async function range(table, from, to) {
  const { key } = need();
  const rows = await db.records.where('[table+date]').between([table, from], [table, to], true, true).toArray();
  return Promise.all(rows.filter((r) => !r.deleted).map(async (r) => ({ id: r.id, ...(await decryptRecord(key, r.enc, r.id)) })));
}

export async function all(table) {
  const { key } = need();
  const rows = await db.records.where('table').equals(table).toArray();
  return Promise.all(rows.filter((r) => !r.deleted).map(async (r) => ({ id: r.id, ...(await decryptRecord(key, r.enc, r.id)) })));
}

// Deletes keep a tombstone so other devices learn about it. (The 30-day trash
// with undo is a view on top of this, in Phase 1.)
export async function remove(id) {
  const { clock } = need();
  const r = await db.records.get(id);
  if (!r) return;
  const before = onWrite && !r.deleted ? await get(id) : null;
  await db.records.put({ ...r, deleted: 1, enc: null, hlc: clock.now(), dirty: 1 });
  if (before) await told({ table: r.table, id, date: r.date, data: null, before: before.data, deleted: true });
}

// Settings live in one encrypted record.
const SETTINGS_ID = 'settings-main';
export async function getSettings() { return (await get(SETTINGS_ID))?.data ?? null; }
export async function saveSettings(s) { return put('settings', s, { id: SETTINGS_ID }); }

// ---------- data use (Fix 4): counted on this phone, never synced ----------
let queue = Promise.resolve();
// Her time zone, kept in device meta so the lock screen and data use have it before unlock.
export const homeZone = async () => (await getMeta('homeTz')) || Intl.DateTimeFormat().resolvedOptions().timeZone;
function countUse(up, down) {
  queue = queue.then(async () => setMeta('dataUse', addUse(await getMeta('dataUse'), up, down, new Date(), await homeZone()))).catch(() => {});
  return queue;
}

export async function dataUseThisMonth(now = new Date()) {
  const u = await getMeta('dataUse');
  const month = monthOf(now, await homeZone());
  if (!u) return { month, up: 0, down: 0, requests: 0, last: null };
  if (u.month === month) return u;
  return { month, up: 0, down: 0, requests: 0, last: { month: u.month, up: u.up, down: u.down, requests: u.requests } };
}

// fetch, counted. Returns { res, text } so the caller doesn't read the body twice.
export async function countedFetch(url, opts = {}) {
  const res = await fetch(url, opts);
  const text = await res.text();
  const up = typeof opts.body === 'string' ? new TextEncoder().encode(opts.body).length : 0;
  countUse(up + HEADER_BYTES / 2, new TextEncoder().encode(text).length + HEADER_BYTES / 2);
  return { res, text };
}

// ---------- sync (Fix 5) ----------
// Push dirty records, pull everything after the cursor, keep the newer edit.
// A helper's phone sends its changes too (Phase 3), marked helperEdit so the Worker knows
// it means to; readOnly only pulls.
export async function sync(apiUrl, token, { readOnly = false, helperEdit = false, appVersion } = {}) {
  const { key, clock } = need();
  if (!token) return { skipped: true }; // apiUrl '' means this same site
  let cursor = (await getMeta('cursor')) || 0, pushed = 0, pulled = 0, more = true;
  let dirty = readOnly ? [] : await db.records.where('dirty').equals(1).toArray();
  while (more || dirty.length) {
    const batch = dirty.splice(0, 500);
    const { res, text } = await countedFetch(apiUrl + '/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ cursor, appVersion, ...(helperEdit ? { helperEdit: true } : {}), changes: batch.map((r) => ({ id: r.id, hlc: r.hlc, deleted: !!r.deleted, ct: r.enc })) }),
    });
    if (!res.ok) throw new Error(`Sync failed (${res.status})`);
    const out = JSON.parse(text);
    await db.transaction('rw', db.records, async () => {
      for (const r of batch) {
        const now = await db.records.get(r.id);
        if (now && now.hlc === r.hlc) await db.records.update(r.id, { dirty: 0 }); // unchanged since we sent it
      }
    });
    for (const c of out.changes) {
      clock.receive(c.hlc);
      const local = await db.records.get(c.id);
      if (local && local.hlc >= c.hlc) continue; // ours is the same or newer
      if (c.deleted) {
        await db.records.put({ id: c.id, table: local?.table ?? '', date: local?.date ?? '', hlc: c.hlc, deleted: 1, enc: null, dirty: 0 });
      } else {
        const body = await decryptRecord(key, c.ct, c.id); // needed to rebuild the local index
        await db.records.put({ id: c.id, table: body.table, date: body.date || '', hlc: c.hlc, deleted: 0, enc: c.ct, dirty: 0 });
      }
      pulled++;
    }
    pushed += batch.length;
    cursor = out.cursor;
    more = out.more;
    await setMeta('cursor', cursor);
  }
  await setMeta('lastSync', Date.now());
  return { pushed, pulled };
}

// ---------- photos and reports (Phase 6) ----------
// Locked on the phone with the household key, kept here, and sent to R2 when it can.
export async function putFile(bytes, id = newRecordId()) {
  const { key } = need();
  await db.files.put({ id, enc: await encryptBytes(key, bytes, id), pending: 1, gone: 0 });
  return id;
}
// Opens a file: from this phone, or fetched once from R2 and kept. null if it can't be had.
export async function getFile(id, apiUrl, token) {
  const { key } = need();
  let row = await db.files.get(id);
  if (!row || row.gone) {
    if (!token || row?.gone) return null;
    const res = await fetch(`${apiUrl}/api/files/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const enc = new Uint8Array(await res.arrayBuffer());
    countUse(HEADER_BYTES / 2, enc.length + HEADER_BYTES / 2);
    row = { id, enc, pending: 0, gone: 0 };
    await db.files.put(row);
  }
  return decryptBytes(key, row.enc, id);
}
export async function removeFile(id) {
  if (!id) return;
  const row = await db.files.get(id);
  if (row && row.pending && !row.gone) return db.files.delete(id); // never sent: nothing to delete there
  await db.files.put({ id, enc: null, pending: 1, gone: 1 });
}
export const filesWaiting = async () => db.files.where('pending').equals(1).count();
// Sends files waiting on this phone. Returns how many went.
export async function sendFiles(apiUrl, token, { helperEdit = false } = {}) {
  if (!token) return 0;
  let sent = 0;
  for (const row of await db.files.where('pending').equals(1).toArray()) {
    const headers = { Authorization: `Bearer ${token}`, ...(helperEdit ? { 'X-Helper-Edit': '1' } : {}) };
    if (row.gone) {
      const res = await fetch(`${apiUrl}/api/files/${encodeURIComponent(row.id)}`, { method: 'DELETE', headers });
      if (res.ok || res.status === 404) await db.files.update(row.id, { pending: 0 });
      continue;
    }
    const res = await fetch(`${apiUrl}/api/files/${encodeURIComponent(row.id)}`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: row.enc });
    if (!res.ok) throw new Error(`Photo upload failed (${res.status})`);
    countUse(row.enc.length + HEADER_BYTES / 2, HEADER_BYTES / 2);
    await db.files.update(row.id, { pending: 0 }); sent++;
  }
  return sent;
}
