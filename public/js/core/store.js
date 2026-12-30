// On-device database (IndexedDB through Dexie, loaded as /vendor/dexie.min.js).
// Every record body is encrypted; only a few index fields stay plain, and those
// never leave the phone (Fix 4: "decrypt only what's on screen").
import { encryptRecord, decryptRecord, encryptBytes, decryptBytes, randomBytes, b64, recordKeyNumber, fileKeyNumber, unwrapForDevice, wrapNewestKey } from './crypto.js';
import { asRing, ringKey, openRing, addKey } from './keyring.js';
import { addUse, monthOf, HEADER_BYTES } from './datause.js';
import { merge3, fillMissing, sameBlanks } from './merge.js';
import { APP_VERSION } from '../config.js';
import { filesToForget, FILE_CACHE_BYTES } from './photos.js';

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

// Pulled records that won't open yet are kept under this table, still locked (see sync).
const HELD = '_held';

export function newRecordId() { return b64(randomBytes(12)); }

let session = null; // { ring, clock } while unlocked; cleared on lock
// The edit clock starts after the newest edit already on this phone (Session 1 step 2), so a
// phone opened again never stamps an edit older than one it has already seen from a phone
// whose clock runs fast.
// `ring` is every household key this phone has (keyring.js); a single key is key 1.
export async function openSession(ring, clock) {
  session = { ring: asRing(ring), clock };
  pulledOnce = false; forgetVersions();
  let top = '';
  for (const r of await db.records.toArray()) if (r.hlc > top) top = r.hlc;
  if (top) clock.receive(top);
}
export function closeSession() { session = null; settingsSeen = null; pulledOnce = false; waiting = []; forgetVersions(); }
// Things that write by themselves (marking a check cleared from the bank, a card payment, a
// second tithe move) wait until this phone has pulled what her other phones changed since it
// was last opened, so they never start from information a month old (Jen, Dec 1).
let pulledOnce = false, waiting = [];
export const hasPulled = () => pulledOnce;
export const afterFirstPull = () => (pulledOnce ? Promise.resolve() : new Promise((r) => waiting.push(r)));
export const isUnlocked = () => !!session;
function need() { if (!session) throw new Error('LOCKED'); return session; }
// The keys of the open session (the app passes them to account.js for the sheet and pairing).
export const sessionRing = () => need().ring;
const seal = (ring, body, id) => encryptRecord(ringKey(ring), body, id, ring.version);

// ---------- the household's keys on this phone (Session 2) ----------
// Meta: unlockVersion (the key her PIN and fingerprint open; 1 before re-keying existed),
// newestKey ({ version, from, data }: the newest key, locked with that one), keyChain
// ({ n: key n-1 locked with key n }, as the server has it), householdId.
export async function ringFromMeta(key, version) {
  return openRing({ key, version: version ?? ((await getMeta('unlockVersion')) || 1), householdId: (await getMeta('householdId')) || '',
    chain: (await getMeta('keyChain')) || {}, newest: (await getMeta('newestKey')) || null });
}
// Keeps a new key on this phone and uses it from now on: the chain links it brought, and the
// key itself locked with her unlock key, so the next unlock opens it with no network.
export async function adoptKey(key, n, { chain = {}, recoveryWrap } = {}) {
  const { ring } = need();
  const householdId = (await getMeta('householdId')) || '';
  const all = { ...((await getMeta('keyChain')) || {}), ...chain };
  if (!(await addKey(ring, key, n, { householdId, chain: all }))) return false;
  await setMeta('keyChain', all);
  const from = (await getMeta('unlockVersion')) || 1;
  if (ring.keys.has(from)) await setMeta('newestKey', { version: n, from, data: await wrapNewestKey(ring.keys.get(from), key, n) });
  if (recoveryWrap) { await setMeta('recoveryWrap', recoveryWrap); await setMeta('recoveryVersion', n); }
  await relockWaiting(ring);
  return true;
}
// Changes and photos saved on this phone with an older key, still waiting to go, are locked
// again with the newest key before they're sent. Same edit stamp: it's the same edit.
async function relockWaiting(ring) {
  for (const r of await db.records.where('dirty').equals(1).toArray()) {
    if (r.deleted || !r.enc || recordKeyNumber(r.enc) === ring.version) continue;
    try { await patchIf(r, { enc: await seal(ring, await decryptRecord(ring.keys, r.enc, r.id), r.id) }); } catch { /* sent as it is */ }
  }
  for (const f of await db.files.where('pending').equals(1).toArray()) {
    if (f.gone || !f.enc || fileKeyNumber(f.enc) === ring.version) continue;
    try { await db.files.update(f.id, { enc: await encryptBytes(ringKey(ring), await decryptBytes(ring.keys, f.enc, f.id), f.id, ring.version) }); } catch { /* sent as it is */ }
  }
}
// Asks the server for this phone's copy of the newest key, if it's newer than what this phone
// has. Returns true if a new key came. A key it can't open changes nothing.
export async function learnKeys(apiUrl, token) {
  const { ring } = need();
  if (!token) return false;
  const { res, text } = await countedFetch(apiUrl + '/api/keys', { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) return false;
  const k = JSON.parse(text);
  if (!(k.keyVersion > ring.version) || !k.wrap) return false;
  const deviceKeys = await getMeta('deviceKeys');
  const key = await unwrapForDevice(k.wrap, deviceKeys.privateKey, (await getMeta('householdId')) || '', k.keyVersion);
  return adoptKey(key, k.keyVersion, { chain: k.chain || {}, recoveryWrap: k.recoveryWrap });
}

// Told about every save and delete, so a helper's phone can list its changes in the
// activity list (Fix 7). Set by app.js; null on her own phones.
let onWrite = null;
export function setOnWrite(fn) { onWrite = fn; }
// Saves made inside fn aren't listed one by one (Add many at once lists one line instead).
export async function withoutLog(fn) { const was = onWrite; onWrite = null; try { return await fn(); } finally { onWrite = was; } }
async function told(change) {
  try { await onWrite?.(change); } catch { /* the activity list never stops a save */ }
}

// ---------- never saving over a change she hasn't seen (the Dec 29 review: S1, S2, C1) ----------
// Locking and opening a record takes a moment, and a sync or another save can change it meanwhile.
// So a record is only ever replaced through these two: they look at it again and write in one step
// (a transaction), and change nothing if it isn't the version the caller started from any more.
const sameRow = (a, b) => (!a && !b) || (!!a && !!b && a.hlc === b.hlc && a.dirty === b.dirty && a.table === b.table);
async function swap(was, row) {
  return db.transaction('rw', db.records, async () => {
    const now = await db.records.get(row.id);
    if (!sameRow(now, was)) return false;
    await db.records.put(row);
    if (now) remember(now);
    return true;
  });
}
// The server took `sent`. A change saved since was made on top of it, so it starts from there now:
// it goes on waiting, and isn't merged against her own earlier save as if another phone had made it.
const taken = (sent) => db.transaction('rw', db.records, async () => {
  const now = await db.records.get(sent.id);
  if (sameRow(now, sent)) await db.records.update(sent.id, { dirty: 0, base: undefined, baseEnc: undefined, unread: undefined });
  else if (now?.dirty) await db.records.update(sent.id, { base: sent.hlc, baseEnc: sent.enc, by: APP_VERSION });
});
const patchIf = (was, patch) => db.transaction('rw', db.records, async () => {
  if (!sameRow(await db.records.get(was.id), was)) return false;
  await db.records.update(was.id, patch);
  return true;
});

// Which version of each record the screens are showing (its edit stamp; '' when there was none),
// and the versions replaced since she unlocked, still locked. A save says "from this version to
// this": when the record has changed since (another phone's change came in, or the bank marked
// something), only what she changed is put on the newer version (merge.js).
const KEPT_VERSIONS = 40; // for each record
let shown = new Map(), older = new Map(), reading = null;
function forgetVersions() { shown = new Map(); older = new Map(); reading = null; }
function remember(row) {
  if (!row.enc || row.deleted || row.table === HELD) return;
  const list = older.get(row.id) || [];
  if (list.some((v) => v.hlc === row.hlc)) return;
  older.set(row.id, [...list, { hlc: row.hlc, enc: row.enc }].slice(-KEPT_VERSIONS));
}
const show = (id, hlc) => { (reading || shown).set(id, hlc); };
// Loading every section after a sync: the screens go from the old versions to the new ones only
// once it's all loaded, so a save tapped meanwhile still counts as made from the old one.
export async function reload(fn) {
  const mine = reading = new Map();
  try { return await fn(); } finally {
    if (reading === mine) reading = null;
    if (session) for (const [id, hlc] of mine) shown.set(id, hlc);
  }
}
// A form left open: startFrom(draft, id) notes on the draft the version it was filled in from, and
// put(…, { from: draft }) saves her changes from there. A copy of the draft ({ ...draft }) keeps it;
// it's never part of what's saved.
const FROM = Symbol('from');
export function startFrom(draft, id) {
  if (draft && id) draft[FROM] = { ...(draft[FROM] || {}), [id]: shown.get(id) ?? '' }; // '': no record yet when it opened
  return draft;
}
async function versionBody(ring, id, hlc) {
  const v = older.get(id)?.find((x) => x.hlc === hlc);
  return v ? decryptRecord(ring.keys, v.enc, id).catch(() => null) : null;
}

// Save a record. `date` is the plain local index (YYYY-MM-DD) for day lookups.
// Every record remembers the version it was changed from (base: its edit stamp, '' for a new
// record; baseEnc: that version, still locked), so a save the server turns down because another
// phone changed the record first is merged with that change, never saved over it (Session 1
// step 7 for bills and cards; every record since Dec 1). `by` is the app version that wrote it:
// a change waiting from an older version is merged keeping the fields that version didn't know.
function baseFrom(was, start = '') {
  // The other phone's change is set aside, still locked: hers starts from the version she had, so
  // the server sends that change back and they're merged once this phone can open it.
  if (was?.table === HELD) { const v = older.get(was.id)?.find((x) => x.hlc === start); return { base: v ? v.hlc : '', baseEnc: v?.enc ?? null, by: APP_VERSION }; }
  if (!was) return { base: '', baseEnc: null, by: APP_VERSION };
  if (!was.dirty) return { base: was.hlc, baseEnc: was.deleted ? null : was.enc, by: APP_VERSION };
  return { base: was.base, baseEnc: was.baseEnc, by: was.by }; // still waiting: from the same start
}
export async function put(table, data, { id = newRecordId(), date = '', from = null } = {}) {
  const { ring, clock } = need();
  const before = onWrite ? (await open(id))?.data ?? null : null;
  const start = from?.[FROM]?.[id] ?? shown.get(id);
  const wanted = JSON.parse(JSON.stringify(data));
  for (;;) {
    const was = await db.records.get(id);
    const body = { table, date, data: wanted };
    if (start !== undefined && was && !was.deleted && was.table === table && was.hlc !== start) {
      const then = start ? await versionBody(ring, id, start) : null;
      if (then || !start) {
        const now = await decryptRecord(ring.keys, was.enc, id);
        const base = then?.data ?? {}; // nothing there when she started: everything in it is hers
        body.data = merge3(base, sameBlanks(wanted, base), now.data);
        if (!then || date === (then.date || '')) body.date = now.date || date; // the other change moved it
      }
    }
    const row = { id, table, date: body.date, hlc: clock.now(), deleted: 0, enc: await seal(ring, body, id), dirty: 1, ...baseFrom(was, start) };
    if (!(await swap(was, row))) continue; // it changed while this was being locked: from that one
    shown.set(id, row.hlc);
    // The screens keep the object they saved, so it becomes what was saved. One that keeps a copy
    // of it instead shows only her own values until the next reload, so that's the version it's on.
    if (body.data !== wanted) {
      become(data, body.data); mergedHere++;
      const mine = 'mine:' + row.hlc;
      remember({ id, table, hlc: mine, enc: await seal(ring, { ...body, data: wanted }, id) });
      if (shown.get(id) === row.hlc) shown.set(id, mine);
    }
    if (onWrite) await told({ table, id, date: body.date, data, before, deleted: false });
    return id;
  }
}
let mergedHere = 0; // saves merged on this phone since the last sync: the screens reload after it
function become(to, now) {
  for (const k of Object.keys(to)) if (!(k in now)) delete to[k];
  Object.assign(to, now);
}
async function open(id) {
  const r = await db.records.get(id);
  if (!r || r.deleted || r.table === HELD) return null;
  return { id, hlc: r.hlc, ...(await decryptRecord(need().ring.keys, r.enc, id)) };
}

export async function get(id) {
  need();
  const r = await open(id);
  show(id, r?.hlc || '');
  if (!r) return null;
  const { hlc, ...rec } = r;
  return rec;
}
const openRows = (ring, rows) => Promise.all(rows.filter((r) => !r.deleted).map(async (r) => {
  const rec = { id: r.id, ...(await decryptRecord(ring.keys, r.enc, r.id)) };
  show(r.id, r.hlc);
  return rec;
}));

// Records of one table between two dates (inclusive). Decrypts only those.
export async function range(table, from, to) {
  const { ring } = need();
  const rows = await db.records.where('[table+date]').between([table, from], [table, to], true, true).toArray();
  return openRows(ring, rows);
}

export async function all(table) {
  const { ring } = need();
  const rows = await db.records.where('table').equals(table).toArray();
  return openRows(ring, rows);
}

// For the records a screen sorts or dates by one field: one that came without it (never saved by a
// form here) is left out, so it can't stop Today from opening.
export const allWith = async (table, field) => (await all(table)).filter((r) => typeof r.data?.[field] === 'string' && r.data[field]);

// Deletes keep a tombstone so other devices learn about it. (The 30-day trash
// with undo is a view on top of this, in Phase 1.)
export async function remove(id) {
  const { clock } = need();
  const before = onWrite ? await open(id) : null;
  let r;
  for (;;) {
    r = await db.records.get(id);
    if (!r) return;
    const { refused, unread, ...rest } = r;
    if (await swap(r, { ...rest, deleted: 1, enc: null, hlc: clock.now(), dirty: 1, ...baseFrom(r) })) break;
  }
  if (before) await told({ table: r.table, id, date: r.date, data: null, before: before.data, deleted: true });
}

// Settings (Session 1 step 7). Each setting is its own small record ('settings-p-pay',
// 'settings-p-home', …), so a pay change on one phone and a home change on another don't
// overwrite each other. Before Dec 2026 every setting was in one record, 'settings-main'. It
// still opens, and is never written again: each setting moves to its own record the first
// time it changes, and those win over the old record.
const SETTINGS_ID = 'settings-main';
const PART = 'settings-p-';
let settingsSeen = null; // the settings as last read or saved, to tell which ones changed
export async function getSettings() {
  const old = (await get(SETTINGS_ID))?.data ?? null;
  const parts = (await all('settings')).filter((r) => r.id.startsWith(PART));
  if (!old && !parts.length) { settingsSeen = {}; return null; }
  const s = { ...(old || {}) };
  for (const p of parts) { if (p.data.unset) delete s[p.data.key]; else s[p.data.key] = p.data.value; }
  settingsSeen = structuredClone(s);
  return s;
}
// from: a settings form left open, with what startSetting(draft, key) noted on it when it opened.
export const startSetting = (draft, key) => startFrom(draft, PART + key);
export async function saveSettings(s, { from = null } = {}) {
  if (!settingsSeen) await getSettings();
  const was = settingsSeen || {};
  for (const k of new Set([...Object.keys(was), ...Object.keys(s)])) {
    if (!/^[A-Za-z0-9_]{1,40}$/.test(k) || JSON.stringify(was[k]) === JSON.stringify(s[k])) continue;
    const part = s[k] === undefined ? { key: k, unset: true } : { key: k, value: s[k] };
    await put('settings', part, { id: PART + k, from });
    if (!part.unset) s[k] = part.value; // merged with another phone's change, if there was one
  }
  settingsSeen = structuredClone(s);
}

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

// ---------- sync (Fix 5, Session 1) ----------
// Push dirty records, pull everything after the cursor, keep the newer edit.
// A helper's phone sends its changes too (Phase 3), marked helperEdit so the Worker knows
// it means to; readOnly only pulls.
//
// Session 1: only one sync runs at a time (one asked for meanwhile runs right after). Changes
// go in batches by size as well as count, under the Worker's 2 MB limit. A record over 64 KB,
// one the Worker refuses, or one pulled that won't open (a newer format, or a key this phone
// doesn't have yet) is set aside and listed in what sync returns (`held`), and everything else
// keeps syncing. A change still waiting on this phone is never replaced by what comes in, whether
// it was too many for this batch or saved while the request was on its way: the two are merged, and
// the change goes on waiting until the server has it (the Dec 29 review, S1 and S2). The Worker sends back the version it kept for any change it turned down: this
// phone shows that one, or, for records merged (merge.js), merges and saves again.
export const MAX_CT = 64 * 1024;          // the Worker's limit for one record
const BATCH_BYTES = 1536 * 1024;          // under the Worker's 2 MB per request
const BATCH_COUNT = 500;
let running = null, queued = null;
export function sync(apiUrl, token, opts = {}) {
  if (!running) {
    running = runSync(apiUrl, token, opts).finally(() => { running = null; });
    return running;
  }
  queued ||= running.catch(() => {}).then(() => { queued = null; return sync(apiUrl, token, opts); });
  return queued;
}

const sendable = (r) => r.enc === null || r.enc.length <= MAX_CT;
const refusedNow = (r) => r.refused && r.refused === r.hlc;
function takeBatch(rows) {
  const out = [];
  let bytes = 0;
  for (const r of rows) {
    const size = (r.enc?.length || 0) + 200;
    if (out.length && (bytes + size > BATCH_BYTES || out.length >= BATCH_COUNT)) break;
    out.push(r); bytes += size;
  }
  return out;
}

// Written by an older version of the app (before `by`, or a change still waiting from one).
const fromOlder = (r) => r.by !== APP_VERSION;
const nodeOf = (hlc) => String(hlc || '').split('-').slice(2).join('-');
async function runSync(apiUrl, token, { readOnly = false, helperEdit = false, appVersion = APP_VERSION } = {}) {
  const { ring, clock } = need();
  if (!token) return { skipped: true }; // apiUrl '' means this same site
  let cursor = (await getMeta('cursor')) || 0, pushed = 0, pulled = 0, more = true;
  const tries = new Map(); // merges per record this sync, so two phones can't go round forever
  const later = new Set(); // sent enough times this sync; tried again next time
  // Pulled records that wouldn't open before: try again (the key may have come since).
  for (const r of await db.records.where('table').equals(HELD).toArray()) {
    pulled += await reopen(ring, r); // 0 while it still won't open
  }
  let newKey = false;
  for (;;) {
    const dirty = readOnly ? [] : (await db.records.where('dirty').equals(1).toArray())
      .filter((r) => sendable(r) && !refusedNow(r) && !later.has(r.id)).sort((a, b) => (a.hlc < b.hlc ? -1 : 1));
    const batch = takeBatch(dirty);
    if (!batch.length && !more) break;
    const sentAt = cursor; // what this phone had pulled when it sent these
    const { res, text } = await countedFetch(apiUrl + '/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ cursor, appVersion, ...(helperEdit ? { helperEdit: true } : {}), changes: batch.map((r) => ({
        // A change from an older version always comes back to be merged ('' only takes a new record).
        id: r.id, hlc: r.hlc, deleted: !!r.deleted, ct: r.enc, ...(fromOlder(r) ? { base: '' } : r.base !== undefined ? { base: r.base } : {}),
      })) }),
    });
    if (!res.ok) {
      let code = '';
      try { code = JSON.parse(text).error || ''; } catch { /* not JSON */ }
      throw Object.assign(new Error(`Sync failed (${res.status})`), { code });
    }
    const out = JSON.parse(text);
    // Session 2: a phone was removed and her information has a new key. Fetch this phone's copy
    // before reading what came, so it opens now; later saves use it.
    if (out.keyVersion > ring.version) {
      try { newKey = (await learnKeys(apiUrl, token)) || newKey; } catch { /* records stay set aside until it comes */ }
    }
    const won = new Map((out.rejected || []).map((c) => [c.id, c]));
    const refused = new Set(out.refused || []);
    for (const r of batch) {
      // Only if it's still the change that was sent: one saved since goes on waiting.
      if (refused.has(r.id)) { await patchIf(r, { refused: r.hlc }); continue; }
      const w = won.get(r.id);
      if (!w) { await taken(r); continue; }
      const n = (tries.get(r.id) || 0) + 1;
      tries.set(r.id, n);
      if (n > 3) { later.add(r.id); continue; } // both versions stay where they are, for the next sync
      // Did this phone have the version the server kept when it made this change? (It had pulled
      // it, or made it itself.) Only matters for a change from an older version, which has no base.
      const got = await take(ring, clock, w, { rejected: true, had: Number.isInteger(w.seq) && w.seq <= sentAt });
      if (got === UNREAD) later.add(r.id); else pulled += got;
    }
    for (const c of out.changes) {
      const got = await take(ring, clock, c);
      if (got === UNREAD) later.add(c.id); else pulled += got;
    }
    pushed += batch.filter((r) => !refused.has(r.id)).length;
    cursor = out.cursor;
    more = out.more;
    await setMeta('cursor', cursor);
  }
  // Records set aside because they were locked with the key that just came: open them now.
  if (newKey) {
    for (const r of await db.records.where('table').equals(HELD).toArray()) pulled += await reopen(ring, r);
  }
  await setMeta('lastSync', Date.now());
  pulled += mergedHere; mergedHere = 0;
  if (session) { pulledOnce = true; for (const go of waiting.splice(0)) go(); }
  return { pushed, pulled, held: await heldList(), newKey };
}

// One version from the server. A change of hers still waiting here is merged with it (settle), never
// replaced; anything else is replaced if the server's is newer. Returns how many records changed on
// screen (0 or 1), or UNREAD when the server's version won't open here, so it can't be merged yet:
// hers stays, still waiting, and the server keeps the other one until this phone can open it.
// rejected: the server turned this phone's change down and kept this version.
const UNREAD = -1;
async function take(ring, clock, c, { rejected = false, had = false } = {}) {
  clock.receive(c.hlc);
  for (;;) {
    const local = await db.records.get(c.id);
    if (local?.dirty) {
      // Already made from that version, or newer: it's sent, and the server compares the two.
      if (!rejected && (local.hlc >= c.hlc || local.base === c.hlc)) return 0;
      let row;
      try { row = await settle(ring, clock, local, c, had || nodeOf(c.hlc) === nodeOf(local.hlc)); }
      catch { await patchIf(local, { unread: c.hlc }); return UNREAD; }
      if (row) { if (await swap(local, row)) return 1; continue; }
    } else if (local && local.hlc >= c.hlc) return 0; // the same or newer
    const { row, changed } = await keep(ring, c, local, rejected);
    if (await swap(local, row)) return changed;
  }
}
// A record set aside earlier: does it open now?
async function reopen(ring, r) {
  const { row, changed } = await keep(ring, { id: r.id, hlc: r.hlc, deleted: false, ct: r.enc }, r, false);
  return changed && (await swap(r, row)) ? 1 : 0;
}
// The row that keeps a version from the server on this phone, and whether it changes what's shown.
async function keep(ring, c, local, force) {
  if (c.deleted) return { changed: 1, row: { id: c.id, table: local?.table === HELD ? '' : local?.table ?? '', date: local?.date ?? '', hlc: c.hlc, deleted: 1, enc: null, dirty: 0 } };
  let body;
  try { body = await decryptRecord(ring.keys, c.ct, c.id); } // needed to rebuild the local index
  catch {
    // Set aside, still locked, until it opens. Not shown on any screen.
    return { changed: force || (local && local.table !== HELD) ? 1 : 0, row: { id: c.id, table: HELD, date: '', hlc: c.hlc, deleted: 0, enc: c.ct, dirty: 0 } };
  }
  return { changed: 1, row: { id: c.id, table: body.table, date: body.date || '', hlc: c.hlc, deleted: 0, enc: c.ct, dirty: 0 } };
}

// The server kept another version of a record this phone changed (Dec 1: every record).
// Nothing she or another phone saved is lost:
// - both changed it: merged, field by field (merge.js), and saved again (sent next round);
// - she changed it and another phone deleted it: hers is kept, and saved again;
// - she deleted it and another phone changed it since: the change is kept (shown again);
// - a change from an older version of the app: the fields it didn't know are kept from the
//   version it started from, so an old phone never drops what a newer one added.
// Returns the row to keep and send; null: show the kept version.
async function settle(ring, clock, now, w, seen) {
  const older = fromOlder(now), { refused, unread, ...mine } = now;
  const again = (fields) => ({ ...mine, hlc: clock.now(), dirty: 1, base: w.hlc, baseEnc: w.deleted ? null : w.ct, by: APP_VERSION, ...fields });
  if (now.deleted) {
    if (w.deleted) return null;
    // Deleted from the version the server still has: delete it there too.
    if (older ? (seen || now.base === w.hlc) : false) return again({ enc: null, deleted: 1 });
    return null;
  }
  if (w.deleted) return again({});
  const open = async (ct) => (await decryptRecord(ring.keys, ct, now.id));
  const ours = await open(now.enc), theirs = await open(w.ct);
  let base = now.baseEnc ? (await open(now.baseEnc)).data : undefined;
  let data = ours.data;
  if (older) {
    if (base === undefined && seen) base = theirs.data; // it started from the version the server has
    // Neither (a change from before 0.46.0 on a record another phone changed since): there's no
    // telling her change from the old value, so merge3 keeps the newer value on a field both have,
    // and every field only one side has. The forced update keeps that window to seconds.
    if (base !== undefined) data = fillMissing(data, base);
  }
  data = merge3(base, data, theirs.data);
  const body = { table: now.table, date: ours.date || theirs.date || '', data };
  return again({ table: now.table, date: body.date, deleted: 0, enc: await seal(ring, body, now.id) });
}

// What's set aside on this phone, for the helper's Her phones screen: the kind of record
// (its table, plain on this phone only) and why. Never what's in it.
async function heldList() {
  const out = [];
  for (const r of await db.records.where('dirty').equals(1).toArray()) {
    if (!sendable(r)) out.push({ table: r.table, why: 'too_big' });
    else if (refusedNow(r)) out.push({ table: r.table, why: 'refused' });
    else if (r.unread) out.push({ table: '', why: 'wont_open' }); // the other phone's change to it won't open yet
  }
  for (let i = await db.records.where('table').equals(HELD).count(); i > 0; i--) out.push({ table: '', why: 'wont_open' });
  return out;
}

// ---------- photos and reports (Phase 6) ----------
// Locked on the phone with the household key (the newest one), kept here, and sent to R2 when it can.
// Session 3 step 14: each row also has size and usedAt (when it was last opened here). A file
// that's on the server is let go once the phone holds more than FILE_CACHE_BYTES, least
// recently opened first, and fetched again if she opens it.
export async function putFile(bytes, id = newRecordId()) {
  const { ring } = need();
  const enc = await encryptBytes(ringKey(ring), bytes, id, ring.version);
  await db.files.put({ id, enc, pending: 1, gone: 0, size: enc.length, usedAt: Date.now() });
  return id;
}
// Opens a file: from this phone, or fetched from R2 and kept. null if it can't be had.
export async function getFile(id, apiUrl, token) {
  const { ring } = need();
  let row = await db.files.get(id);
  if (!row || row.gone) {
    if (!token || row?.gone) return null;
    const res = await fetch(`${apiUrl}/api/files/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const enc = new Uint8Array(await res.arrayBuffer());
    countUse(HEADER_BYTES / 2, enc.length + HEADER_BYTES / 2);
    row = { id, enc, pending: 0, gone: 0, size: enc.length, usedAt: Date.now() };
    await db.files.put(row);
    await trimFiles(id);
  } else await db.files.update(id, { usedAt: Date.now() });
  return decryptBytes(ring.keys, row.enc, id);
}
// Lets go of the least recently opened files already on the server, past the limit.
export async function trimFiles(keep = null, limit = FILE_CACHE_BYTES) {
  const rows = (await db.files.toArray()).map((r) => ({ id: r.id, size: r.size ?? r.enc?.length ?? 0, usedAt: r.usedAt || 0, pending: r.pending }));
  for (const id of filesToForget(rows, limit, keep)) await db.files.delete(id);
}
// Files being sent right now. One removed meanwhile is deleted there once the upload ends
// (Session 3 step 13), instead of staying in R2 for good.
const uploading = new Set();
export async function removeFile(id) {
  if (!id) return;
  const row = await db.files.get(id);
  if (row && row.pending && !row.gone && !uploading.has(id)) return db.files.delete(id); // never sent: nothing to delete there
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
    uploading.add(row.id);
    try {
      const res = await fetch(`${apiUrl}/api/files/${encodeURIComponent(row.id)}`, { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/octet-stream' }, body: row.enc });
      if (!res.ok) throw new Error(`Photo upload failed (${res.status})`);
      countUse(row.enc.length + HEADER_BYTES / 2, HEADER_BYTES / 2);
      sent++;
      // Removed while it was on its way: it stays marked to delete, and goes next time.
      const now = await db.files.get(row.id);
      if (now && !now.gone) await db.files.update(row.id, { pending: 0 });
    } finally { uploading.delete(row.id); }
  }
  if (sent) await trimFiles();
  return sent;
}

// Photos of something deleted, waiting for its Undo to go (Session 3 step 13). Listed here
// so a phone closed during the Undo removes them at the next unlock (removeHeldFiles). One at a
// time, so an Undo replacing another can't lose either list.
let heldQueue = Promise.resolve();
const oneAtATime = (fn) => (heldQueue = heldQueue.then(fn, fn));
export const holdFiles = (ids) => oneAtATime(async () => {
  const held = new Set((await getMeta('filesHeld')) || []);
  for (const id of ids) held.add(id);
  await setMeta('filesHeld', [...held]);
});
// The Undo is gone: remove: true removes the files; false (Undo tapped) keeps them.
export const releaseFiles = (ids, { remove }) => oneAtATime(async () => {
  const held = new Set((await getMeta('filesHeld')) || []);
  for (const id of ids) { held.delete(id); if (remove) await removeFile(id); }
  await setMeta('filesHeld', [...held]);
});
export const removeHeldFiles = async () => releaseFiles((await getMeta('filesHeld')) || [], { remove: true });
