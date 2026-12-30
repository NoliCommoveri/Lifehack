// Lifehack Worker. Serves the app (the public/ folder, as static assets) and the API
// under /api/ from the same address, so the app needs no separate API URL.
// Phase 0 API: create a household, restore from the recovery sheet, pair devices, sync records.
// Every record body and every wrapped key is made on the phone; this code never sees her data.
import { schemaReady } from './gate.js';
import { handleOps } from './ops.js';
import { vapidKeys, sendPush, sendDue, allowedEndpoint } from './push.js';
import { checkStale, pushHelpers, HELP_TITLE, helpText } from './alerts.js';
import { getDeals, importRecipe, runDealSearch } from './grocery.js';
import { lookupBook } from './book.js';
import { lookupProduct } from './product.js';
import { findCover } from './covers.js';
import { bankState, connect as bankConnect, refresh as bankRefresh, disconnect as bankDisconnect, runBankChecks } from './bank.js';
import { MIN, HOUR, DAY, b64u, timingSafeEqual, pushSubject } from './lib/util.js';
// The app and this Worker are one deploy, so this is the newest app there is (Jen, Dec 1).
import { APP_VERSION } from '../../public/js/config.js';

// An app older than this deploy may not know fields a newer one added, and its save functions
// rebuild each record from the fields they know, so it would drop the rest. It can still read,
// but its saves (and its reminder list) are turned down with update_needed until it updates; they
// wait on the phone and go once it has (Jen, Dec 1: a tablet opened after a month).
export function olderApp(v, now = APP_VERSION) {
  if (typeof v !== 'string' || !/^\d+(\.\d+){0,3}$/.test(v)) return true;
  const a = v.split('.').map(Number), b = now.split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0);
  return false;
}

const MAX_CHANGES = 500;          // per push
const PULL_LIMIT = 500;           // per pull page
const MAX_CT = 64 * 1024;         // one encrypted record (photos go to R2 later)
const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const HLC_RE = /^\d{13}-\d{5}-[A-Za-z0-9_-]{1,64}$/;
const B64_RE = /^[A-Za-z0-9_-]+$/;
const INVITE_MS = 15 * MIN;       // an "add a device" code works for 15 minutes
const PENDING_MS = 30 * MIN;      // a claimed code must be approved within 30 minutes
const ASK_MS = 3 * DAY;           // a helper's request link works for 3 days (Jen, Dec 2)
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford: no I, L, O or U

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // /ops: Jen's page for database updates and health (ops.js). Its own cookie and CSP.
    if (url.pathname === '/ops' || url.pathname.startsWith('/ops/')) return handleOps(request, env);
    // Everything outside /api/ is the app itself.
    if (!url.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const route = `${request.method} ${url.pathname}`;
      let res;
      // After a deploy the first request applies new migrations by itself (gate.js). The API
      // answers 503 maintenance only while that runs or if it failed (then /ops shows why).
      const ready = env.DB ? await schemaReady(env.DB) : false;
      if (route === 'GET /api/health') res = json({ ok: true, sync: !!env.DB && ready, maintenance: !!env.DB && !ready });
      // The newest app, so a phone can update before it opens (Jen, Dec 1). No sign-in, no data.
      else if (route === 'GET /api/version') res = json({ version: APP_VERSION });
      else if (!env.DB) res = json({ error: 'sync_not_set_up' }, 503);
      else if (!ready) res = json({ error: 'maintenance' }, 503, { 'Retry-After': '300' });
      else if (ROUTES[route]) res = await ROUTES[route](request, env);
      else if (url.pathname.startsWith('/api/files/')) res = await fileRoute(request, env, url.pathname.slice('/api/files/'.length));
      else res = json({ error: 'not_found' }, 404);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      return json({ error: status === 500 ? 'server_error' : e.message }, status, cors);
    }
  },
  // Every 5 minutes (wrangler.jsonc triggers): send the reminders that are due (Fix 3), then
  // tell the helpers about any phone of hers that stopped syncing (Fix 19), then clear old rows
  // (Session 3), then search one store's weekly deals if one still needs this week's (Phase 7,
  // grocery.js), and check her banks when it's time (Phase 9, bank.js).
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    ctx.waitUntil((async () => {
      if (!(await schemaReady(env.DB))) return;
      await sendDue(env);
      await checkStale(env);
      await housekeeping(env);
    })().catch((e) => console.error('reminders:', e?.message ?? e)));
    ctx.waitUntil((async () => {
      if (!(await schemaReady(env.DB))) return;
      await runDealSearch(env);
    })().catch((e) => console.error('deals:', e?.message ?? e)));
    ctx.waitUntil((async () => {
      if (!(await schemaReady(env.DB))) return;
      await runBankChecks(env);
    })().catch((e) => console.error('banks:', e?.message ?? e)));
  },
};

// ---------- housekeeping (Session 3 steps 17 and 19), every 5 minutes ----------
// Rows nothing reads any more, which used to pile up for good. No household's records here:
// those, deleted ones included, are kept (see sync). Returns counts, also kept for /ops.
export const HELP_KEEP_MS = 90 * DAY;
export const RESTORE_WAIT_MS = DAY;
export async function housekeeping(env, { now = Date.now() } = {}) {
  const db = env.DB;
  // A rate-limit row only counts its own window (a minute or an hour).
  const rate = await db.prepare('DELETE FROM rate_limits WHERE window_start < ?1').bind(now - 2 * HOUR).run();
  // A pairing code works once, for 15 minutes.
  const codes = await db.prepare('DELETE FROM pair_invites WHERE used_by IS NOT NULL OR expires_at < ?1').bind(now).run();
  const help = await db.prepare('DELETE FROM help_requests WHERE at < ?1').bind(now - HELP_KEEP_MS).run();
  // A helper's request: kept a day past its link so the helper's phone can still hear the answer.
  await db.prepare('DELETE FROM helper_asks WHERE expires_at < ?1').bind(now - DAY).run();
  // A restore that was never finished: the server adds the phone as soon as the sheet is read,
  // before she picks a PIN. One that never synced in a day is signed out, so it doesn't sit in
  // Phones and tablets. It loses its copies of the key and its push address, as a removed one does.
  const STALE_RESTORE = "SELECT id FROM devices WHERE added_by = 'recovery' AND removed_at IS NULL AND last_sync_at IS NULL AND created_at < ?1";
  const [, , restores] = await db.batch([
    db.prepare(`DELETE FROM key_wraps WHERE wrapped_for IN (${STALE_RESTORE})`).bind(now - RESTORE_WAIT_MS),
    db.prepare(`DELETE FROM push_subscriptions WHERE device_id IN (${STALE_RESTORE})`).bind(now - RESTORE_WAIT_MS),
    db.prepare(`UPDATE devices SET removed_at = ?2 WHERE id IN (${STALE_RESTORE})`).bind(now - RESTORE_WAIT_MS, now),
  ]);
  // A removed phone's copy of her balances (Phase 9): it could never be opened again anyway.
  await db.prepare('DELETE FROM bank_snapshots WHERE device_id IN (SELECT id FROM devices WHERE removed_at IS NOT NULL)').run();
  const out = { at: now, rateLimits: changed(rate), codes: changed(codes), help: changed(help), restores: changed(restores) };
  await db.prepare("INSERT INTO push_config (k, v) VALUES ('housekeeping', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(out)).run();
  return out;
}
// Rows a statement changed: D1 says meta.changes; Node's SQLite (the tests) says changes.
const changed = (r) => r?.meta?.changes ?? r?.changes ?? 0;

// ---------- helpers ----------
function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim());
  const ok = origin && (allowed.includes(origin) || /^https:\/\/([a-z0-9-]+-)?lifehack\.[a-z0-9-]+\.workers\.dev$/.test(origin));
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Setup-Secret, X-Helper-Edit', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS', Vary: 'Origin' } : { Vary: 'Origin' };
}
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
}
function fail(status, message) { const e = new Error(message); e.status = status; throw e; }
async function body(request, max = 2 * 1024 * 1024) {
  return (await bodyText(request, max)).data;
}
// What was sent, stopping as soon as it's over the limit instead of reading all of it first.
async function readUpTo(request, max) {
  if (Number(request.headers.get('Content-Length')) > max) fail(413, 'too_large');
  const parts = []; let size = 0;
  for (const reader = request.body?.getReader(); reader;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel().catch(() => {}); fail(413, 'too_large'); }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
async function bodyText(request, max = 2 * 1024 * 1024) {
  const text = new TextDecoder().decode(await readUpTo(request, max));
  try { return { text, data: JSON.parse(text || '{}') }; } catch { fail(400, 'bad_json'); }
}
async function sha256(text) {
  return b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}
const newId = (bytes = 16) => b64u(crypto.getRandomValues(new Uint8Array(bytes)));
function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(b, (x) => CODE_ALPHABET[x & 31]).join('');
}
// Same reading rules as the recovery sheet: case, spaces and dashes don't matter; O→0, I/L→1.
export function normalizeCode(text) {
  return String(text || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}
// A text field from the phone: present, not too long, and (for keys) base64url only.
function field(v, max, b64 = false) {
  if (typeof v !== 'string' || !v || v.length > max || (b64 && !B64_RE.test(v))) fail(400, 'missing_fields');
  return v;
}
function deviceWrap(v) {
  if (!v || typeof v !== 'object') fail(400, 'missing_fields');
  return JSON.stringify({ epk: field(v.epk, 200, true), data: field(v.data, 512, true) });
}
// Who a guessing limit counts: one address, or for IPv6 the home network (its first half), which
// has a new address for every try.
export function network(address) {
  const a = String(address || 'unknown');
  if (!a.includes(':')) return a;
  const [head, tail = ''] = a.split('::'), h = head.split(':').filter(Boolean), t = tail.split(':').filter(Boolean);
  const all = a.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return all.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
}
const ip = (request) => network(request.headers.get('CF-Connecting-IP'));

// Fix 21: count requests per key in fixed windows; refuse past the limit.
async function limit(env, key, max, windowMs) {
  const start = Math.floor(Date.now() / windowMs) * windowMs;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT (key) DO UPDATE SET count = CASE WHEN window_start = ?2 THEN count + 1 ELSE 1 END, window_start = ?2
     RETURNING count`).bind(key, start).first();
  if (row && row.count > max) fail(429, 'slow_down');
}

// Who is calling. By default the device must be approved and its key ready (for every phone that's
// as soon as she says Yes; there's no 24-hour wait since Dec 2).
async function authDevice(request, env, { pending = false, owner = false } = {}) {
  const m = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') || '');
  if (!m) fail(401, 'no_token');
  const dev = await env.DB.prepare('SELECT id, household_id, kind, approved_at, key_available_at FROM devices WHERE token_hash = ?1 AND removed_at IS NULL')
    .bind(await sha256(m[1])).first();
  if (!dev) fail(401, 'bad_token');
  await limit(env, 'dev:' + dev.id, 300, MIN);
  if (!pending) {
    if (!dev.approved_at) fail(403, 'not_approved');
    if (dev.key_available_at > Date.now()) fail(403, 'helper_waiting');
  }
  if (owner && dev.kind !== 'owner') fail(403, 'owner_only');
  return dev;
}

const insertDevice = (env, d) => env.DB.prepare(
  `INSERT INTO devices (id, household_id, token_hash, name, kind, public_key, created_at, approved_at, key_available_at, added_by)
   VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`)
  .bind(d.id, d.householdId, d.tokenHash, d.name, d.kind, d.publicKey, d.now, d.approvedAt ?? null, d.keyAvailableAt ?? null, d.addedBy);

const getRecoveryWrap = async (env, householdId) =>
  (await env.DB.prepare("SELECT data FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'recovery' ORDER BY key_version DESC LIMIT 1").bind(householdId).first())?.data ?? null;

// ---------- key numbers (Session 2: removing a phone re-keys her information) ----------
// No new tables: key_wraps already had key_version. Every key has a 'recovery' row (the
// recovery sheet must open each one), so the household's current key is the highest of those.
// Other rows: one per device per key, 'prev' (key n locking key n-1: the key chain) and
// 'sheetlock' (version 0: the public half of the recovery sheet's lock-only key, with a seal
// made on the phone with key v, as JSON { lockKey, v, seal }; phones check the seal).
const KEY_NOW = "(SELECT MAX(key_version) FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'recovery')";
const keyVersion = async (env, hh) => (await env.DB.prepare(`SELECT ${KEY_NOW} AS v`).bind(hh).first())?.v ?? 1;
async function keyChain(env, hh) {
  const { results } = await env.DB.prepare("SELECT key_version, data FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'prev' ORDER BY key_version").bind(hh).all();
  return Object.fromEntries(results.map((r) => [r.key_version, r.data]));
}
const SAVE_LOCK = `INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) VALUES (?1, 'sheetlock', 0, ?2)
  ON CONFLICT (household_id, wrapped_for, key_version) DO UPDATE SET data = excluded.data`;
const saveSheetLock = (env, hh, lock) => env.DB.prepare(SAVE_LOCK).bind(hh, lock);
// The lock-only key from the phone, for key v: { lockKey, v, seal }, kept as JSON.
function sheetLockField(x, v) {
  if (!x || typeof x !== 'object' || x.v !== v) fail(400, 'missing_fields');
  return JSON.stringify({ lockKey: field(x.lockKey, 100, true), v, seal: field(x.seal, 300, true) });
}
const getSheetLock = async (env, hh) => {
  const r = await env.DB.prepare("SELECT data FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'sheetlock'").bind(hh).first();
  try { return r ? JSON.parse(r.data) : null; } catch { return null; }
};
const keyNumber = (v) => (Number.isInteger(v) && v >= 1 && v < 1e6 ? v : fail(400, 'missing_fields'));
const optional = (v, max) => (v === undefined || v === null ? null : field(v, max, true));

// ---------- routes ----------
const ROUTES = {
  'POST /api/households': createHousehold,
  'POST /api/invite/check': checkInvite,
  'POST /api/restore': restore,
  'GET /api/recovery': getRecovery,
  'POST /api/recovery': replaceRecovery,
  'POST /api/recovery/lock': recoveryLock,
  'POST /api/sync': sync,
  'GET /api/keys': getKeys,
  'GET /api/devices': listDevices,
  'POST /api/devices/remove': removeDevice,
  'POST /api/devices/rekey': rekey,
  'POST /api/pair/invite': pairInvite,
  'POST /api/pair/claim': pairClaim,
  'GET /api/pair/pending': pairPending,
  'POST /api/pair/approve': pairApprove,
  'POST /api/pair/refuse': pairRefuse,
  'GET /api/pair/status': pairStatus,
  'POST /api/pair/ask': pairAsk,
  'POST /api/pair/asked': pairAsked,
  'POST /api/pair/answer': pairAnswer,
  'GET /api/push/key': pushKey,
  'POST /api/push/subscribe': pushSubscribe,
  'POST /api/push/unsubscribe': pushUnsubscribe,
  'POST /api/push/test': pushTest,
  'GET /api/reminders': remindersStatus,
  'POST /api/reminders': remindersReplace,
  'POST /api/help': helpAsk,
  'GET /api/help': helpList,
  'GET /api/grocery/deals': groceryDeals,
  'POST /api/recipe/import': recipeImport,
  'POST /api/book/lookup': bookLookup,
  'POST /api/item/lookup': itemLookup,
  'POST /api/item/cover': itemCover,
  'GET /api/bank': bankGet,
  'POST /api/bank/connect': bankConnectRoute,
  'POST /api/bank/refresh': bankRefreshRoute,
  'POST /api/bank/disconnect': bankDisconnectRoute,
};

// ---------- bank and card balances (Phase 9, bank.js) ----------
// Her own phones only: a helper's phone is turned away (Jen's decision, Nov 29), and the
// copies are locked to her phones' keys, so a helper couldn't open one anyway.
async function bankGet(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  await limit(env, 'bank:' + dev.id, 120, HOUR);
  return json(await bankState(env, dev));
}
const bankAnswer = (r) => (r.error ? json({ error: r.error, ...(r.retryAt ? { retryAt: r.retryAt } : {}) }, r.status) : json(r.state));
async function bankConnectRoute(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  await limit(env, 'bankconnect:' + dev.id, 10, HOUR);
  return bankAnswer(await bankConnect(env, dev, await body(request, 4 * 1024)));
}
async function bankRefreshRoute(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  return bankAnswer(await bankRefresh(env, dev));
}
async function bankDisconnectRoute(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  return bankAnswer(await bankDisconnect(env, dev));
}

// ---------- groceries (Phase 7, grocery.js) ----------
// This week's saved deals for her stores. Only the store names and zip code come here; her
// list stays on her phones, which match it themselves.
async function groceryDeals(request, env) {
  const dev = await authDevice(request, env);
  await limit(env, 'deals:' + dev.id, 60, HOUR);
  const out = await getDeals(env, new URL(request.url));
  if (out.error) fail(400, out.error);
  return json(out);
}
// A recipe read from a link (or that recipe's picture). Nothing is kept.
async function recipeImport(request, env) {
  const dev = await authDevice(request, env);
  await limit(env, 'recipe:' + dev.id, 30, HOUR);
  const r = await importRecipe(env, await body(request, 8 * 1024));
  if (r.bytes) return new Response(r.bytes, { headers: { 'Content-Type': r.type, 'Cache-Control': 'no-store' } });
  return json(r.recipe ? { recipe: r.recipe } : { error: r.error }, r.status);
}

// A book's title, author, year, pages and cover from its ISBN (My Collection, session 5).
// Only the ISBN comes here. 60 an hour keeps a stuck phone from hammering the book sites.
async function bookLookup(request, env) {
  const dev = await authDevice(request, env);
  await limit(env, 'book:' + dev.id, 60, HOUR);
  const r = await lookupBook(env, await body(request, 1024));
  return json(r.body, r.status);
}
// A movie's or game's details from its barcode (Jen, Dec 2). Only the barcode comes here; the same
// 60 an hour as books.
async function itemLookup(request, env) {
  const dev = await authDevice(request, env);
  await limit(env, 'item:' + dev.id, 60, HOUR);
  const r = await lookupProduct(env, await body(request, 1024));
  return json(r.body, r.status);
}

// Find covers (Jen, Dec 2): a movie's, book's or game's cover by its title, one at a time, for a
// whole shelf (covers.js). 3000 an hour: her whole collection in one go, with room to spare.
async function itemCover(request, env) {
  const dev = await authDevice(request, env);
  await limit(env, 'cover:' + dev.id, 3000, HOUR);
  const r = await findCover(env, await body(request, 1024));
  return json(r.body, r.status);
}

// ---------- photos and reports (Phase 6) ----------
// Each file is encrypted on her phone with the household key (bound to its id), so R2 only
// ever holds locked bytes. Stored at <household>/<id>. Helpers can read; adding or removing
// needs Make changes, like sync.
export const MAX_FILE = 12 * 1024 * 1024;           // a PDF from the portal, or a shrunk photo
export const HOUSEHOLD_FILES = 2 * 1024 * 1024 * 1024; // 2 GB a household
async function fileRoute(request, env, id) {
  if (!ID_RE.test(id)) fail(404, 'not_found');
  if (!env.FILES) fail(503, 'files_not_set_up');
  const dev = await authDevice(request, env);
  const key = `${dev.household_id}/${id}`;
  if (request.method === 'GET') {
    const obj = await env.FILES.get(key);
    if (!obj) fail(404, 'not_found');
    return new Response(obj.body, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } });
  }
  if (dev.kind === 'helper' && request.headers.get('X-Helper-Edit') !== '1') fail(403, 'helper_read_only');
  if (request.method === 'PUT') {
    const len = Number(request.headers.get('Content-Length') || 0);
    if (len > MAX_FILE) fail(413, 'too_large');
    const bytes = await request.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > MAX_FILE) fail(bytes.byteLength ? 413 : 400, bytes.byteLength ? 'too_large' : 'empty');
    const used = (await env.DB.prepare('SELECT COALESCE(SUM(size), 0) AS n FROM files WHERE household_id = ?1 AND id != ?2').bind(dev.household_id, id).first())?.n ?? 0;
    if (used + bytes.byteLength > HOUSEHOLD_FILES) fail(507, 'storage_full');
    await env.FILES.put(key, bytes);
    await env.DB.prepare(`INSERT INTO files (household_id, id, size, created_at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT (household_id, id) DO UPDATE SET size = excluded.size`).bind(dev.household_id, id, bytes.byteLength, Date.now()).run();
    return json({ ok: true, size: bytes.byteLength });
  }
  if (request.method === 'DELETE') {
    await env.FILES.delete(key);
    await env.DB.prepare('DELETE FROM files WHERE household_id = ?1 AND id = ?2').bind(dev.household_id, id).run();
    return json({ ok: true });
  }
  fail(405, 'method_not_allowed');
}

// Invite-only: needs SETUP_SECRET. The phone has already made the household key and
// wrapped it for the recovery key; the server stores only that wrap, plus a hash of a
// separate secret from the sheet so the sheet can find the household again (Fix 16).
async function requireInvite(request, env) {
  await limit(env, 'setup:' + ip(request), 20, HOUR); // guessing the invite is slow
  if (!env.SETUP_SECRET || !timingSafeEqual(request.headers.get('X-Setup-Secret') || '', env.SETUP_SECRET)) fail(403, 'not_invited');
}

// The setup link is checked before she picks a PIN, so a wrong link stops her at the start
// instead of leaving a phone that can't sync. Creates nothing.
async function checkInvite(request, env) {
  await requireInvite(request, env);
  return json({ ok: true });
}

async function createHousehold(request, env) {
  await requireInvite(request, env);
  const b = await body(request, 64 * 1024);
  const name = field(b.deviceName, 80), publicKey = field(b.publicKey, 200, true);
  const recoveryWrap = field(b.recoveryWrap, 512, true), recoveryAuth = field(b.recoveryAuth, 64, true);
  const lock = b.sheetLock ? sheetLockField(b.sheetLock, 1) : null;
  const householdId = newId(), deviceId = newId(), token = newId(32), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO households (id, seq, recovery_auth_hash, created_at) VALUES (?1, 0, ?2, ?3)').bind(householdId, await sha256(recoveryAuth), now),
    insertDevice(env, { id: deviceId, householdId, tokenHash: await sha256(token), name, kind: 'owner', publicKey, now, approvedAt: now, keyAvailableAt: now, addedBy: 'setup' }),
    env.DB.prepare('INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) VALUES (?1, ?2, 1, ?3)').bind(householdId, 'recovery', recoveryWrap),
    ...(lock ? [saveSheetLock(env, householdId, lock)] : []),
  ]);
  return json({ householdId, deviceId, token }, 201);
}

// "My phone forgot everything": the sheet's secret finds the household, and this phone
// joins as one of hers. It gets back the recovery wrap, which only the sheet can open, the
// key number it's for and the key chain (Session 2), so it opens every earlier key too. Once it
// has opened the key, it sends the sheet's lock-only key (recoveryLock).
async function restore(request, env) {
  await limit(env, 'restore:' + ip(request), 10, HOUR);
  const b = await body(request, 16 * 1024);
  const recoveryAuth = field(b.recoveryAuth, 64, true), name = field(b.deviceName, 80), publicKey = field(b.publicKey, 200, true);
  const hh = await env.DB.prepare('SELECT id FROM households WHERE recovery_auth_hash = ?1').bind(await sha256(recoveryAuth)).first();
  if (!hh) fail(404, 'no_household');
  const deviceId = newId(), token = newId(32), now = Date.now();
  await insertDevice(env, { id: deviceId, householdId: hh.id, tokenHash: await sha256(token), name, kind: 'owner', publicKey, now, approvedAt: now, keyAvailableAt: now, addedBy: 'recovery' }).run();
  return json({ householdId: hh.id, deviceId, token, recoveryWrap: await getRecoveryWrap(env, hh.id), keyVersion: await keyVersion(env, hh.id), chain: await keyChain(env, hh.id) }, 201);
}

// The current recovery wrap, for a device whose copy is older than the newest printed sheet
// or the newest key.
async function getRecovery(request, env) {
  const dev = await authDevice(request, env);
  const hh = dev.household_id;
  return json({ recoveryWrap: await getRecoveryWrap(env, hh), keyVersion: await keyVersion(env, hh), chain: await keyChain(env, hh) });
}

// Printing a new sheet: the old sheet stops working, everywhere at once (Fix 1). It locks the
// current key; if her information got a newer key meanwhile, the phone is told (new_key) and
// nothing changes. The old sheet's lock-only key goes with it.
async function replaceRecovery(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 16 * 1024);
  const recoveryWrap = field(b.recoveryWrap, 512, true), recoveryAuth = field(b.recoveryAuth, 64, true);
  const hh = dev.household_id, v = b.keyVersion === undefined ? 1 : keyNumber(b.keyVersion); // before Session 2, phones sent none
  if (v !== (await keyVersion(env, hh))) fail(409, 'new_key');
  const lock = b.sheetLock ? sheetLockField(b.sheetLock, v) : null;
  await env.DB.batch([
    env.DB.prepare(`UPDATE households SET recovery_auth_hash = ?2 WHERE id = ?1 AND ${KEY_NOW} = ?3`).bind(hh, await sha256(recoveryAuth), v),
    env.DB.prepare(`UPDATE key_wraps SET data = ?2 WHERE household_id = ?1 AND wrapped_for = 'recovery' AND key_version = ?3 AND ${KEY_NOW} = ?3`).bind(hh, recoveryWrap, v),
    env.DB.prepare(`DELETE FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'sheetlock' AND ${KEY_NOW} = ?2`).bind(hh, v),
    ...(lock ? [env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, 'sheetlock', 0, ?2 WHERE ${KEY_NOW} = ?3`).bind(hh, lock, v)] : []),
  ]);
  if ((await getRecoveryWrap(env, hh)) !== recoveryWrap) fail(409, 'new_key');
  return json({ ok: true });
}

// Test my recovery sheet and a restore (Session 2 step 9): a sheet that opens Lifehack leaves
// its lock-only key here, proven by the sheet's own secret, so Remove can lock a new key for it.
async function recoveryLock(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 4096);
  const hh = dev.household_id, recoveryAuth = field(b.recoveryAuth, 64, true);
  const lock = sheetLockField(b.sheetLock, await keyVersion(env, hh));
  const h = await env.DB.prepare('SELECT recovery_auth_hash FROM households WHERE id = ?1').bind(hh).first();
  if (!timingSafeEqual(h?.recovery_auth_hash ?? '', await sha256(recoveryAuth))) fail(403, 'wrong_sheet');
  await saveSheetLock(env, hh, lock).run();
  return json({ ok: true });
}

// Push changes, then pull everything after the device's cursor (Fix 5).
// Deleted records stay as tombstones (deleted = 1, no ct) on purpose and are never purged: a
// phone that was off for months then learns the record is gone instead of bringing it back.
// (0001's comment "only for purging old tombstones" on updated_at is out of date; a shipped
// migration is never edited. updated_at is just the server's time of the last change.)
// A change only replaces the stored record if its edit stamp (hlc) is newer, and, when it
// says which version it was changed from (base: a stamp, '' for a new record), only if that
// is still the stored one (Session 1 step 7: the phone merges and sends it again).
// Session 1: the answer lists the version kept for every change turned down (rejected), so the
// phone can show it, and the ids of changes it can't take (refused: too big or malformed),
// which the phone sets aside. One bad change no longer fails the whole request.
async function sync(request, env) {
  const dev = await authDevice(request, env);
  const { text: sent, data: b } = await bodyText(request);
  const cursor = Number.isInteger(b.cursor) && b.cursor >= 0 ? b.cursor : 0;
  const changes = Array.isArray(b.changes) ? b.changes : [];
  if (changes.length > MAX_CHANGES) fail(413, 'too_many_changes');
  if (dev.kind === 'helper' && changes.length && b.helperEdit !== true) fail(403, 'helper_read_only');
  if (changes.length && olderApp(b.appVersion)) fail(409, 'update_needed');

  const hh = dev.household_id, now = Date.now(), stmts = [], taken = [], refused = [];
  for (const c of changes) {
    const id = c && typeof c.id === 'string' && ID_RE.test(c.id) ? c.id : null;
    const deleted = c?.deleted ? 1 : 0;
    const ct = deleted ? null : typeof c?.ct === 'string' ? c.ct : '';
    const base = c?.base === undefined || c?.base === null ? null : c.base;
    const ok = id && typeof c.hlc === 'string' && HLC_RE.test(c.hlc) && (deleted || (ct && ct.length <= MAX_CT))
      && (base === null || base === '' || (typeof base === 'string' && HLC_RE.test(base)));
    if (!ok) { if (typeof c?.id === 'string') refused.push(c.id.slice(0, 64)); continue; }
    taken.push({ id, hlc: c.hlc });
    // The change counter (seq) goes up only for a change that's saved (Session 3 step 17): the
    // record takes the next number, and the household's counter catches up only if it did.
    stmts.push(env.DB.prepare(
      `INSERT INTO records (household_id, id, seq, hlc, deleted, ct, updated_at)
       VALUES (?1, ?2, (SELECT seq FROM households WHERE id = ?1) + 1, ?3, ?4, ?5, ?6)
       ON CONFLICT (household_id, id) DO UPDATE SET seq = excluded.seq, hlc = excluded.hlc, deleted = excluded.deleted, ct = excluded.ct, updated_at = excluded.updated_at
       WHERE excluded.hlc > records.hlc AND (?7 IS NULL OR records.hlc = ?7)`).bind(hh, id, c.hlc, deleted, ct, now, base));
    stmts.push(env.DB.prepare('UPDATE households SET seq = MAX(seq, (SELECT seq FROM records WHERE household_id = ?1 AND id = ?2)) WHERE id = ?1').bind(hh, id));
  }
  // The app version it runs, for the helper's screen (Fix 19).
  const version = typeof b.appVersion === 'string' && /^[\w.-]{1,20}$/.test(b.appVersion) ? b.appVersion : null;
  stmts.push(env.DB.prepare('UPDATE devices SET last_sync_at = ?1, app_version = COALESCE(?3, app_version) WHERE id = ?2').bind(now, dev.id, version));
  await env.DB.batch(stmts);

  // Which changes were turned down: the stored stamp isn't the one sent. Send back what's kept.
  const rejected = [];
  if (taken.length) {
    const { results: kept } = await env.DB.prepare('SELECT id, seq, hlc, deleted, ct FROM records WHERE household_id = ?1 AND id IN (SELECT value FROM json_each(?2))')
      .bind(hh, JSON.stringify(taken.map((t) => t.id))).all();
    const sentHlc = new Map(taken.map((t) => [t.id, t.hlc]));
    for (const r of kept) if (r.hlc !== sentHlc.get(r.id)) rejected.push({ id: r.id, seq: r.seq, hlc: r.hlc, deleted: !!r.deleted, ct: r.ct });
  }

  const { results } = await env.DB.prepare('SELECT id, seq, hlc, deleted, ct FROM records WHERE household_id = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3')
    .bind(hh, cursor, PULL_LIMIT + 1).all();
  const more = results.length > PULL_LIMIT;
  const page = results.slice(0, PULL_LIMIT).map((r) => ({ id: r.id, hlc: r.hlc, deleted: !!r.deleted, ct: r.ct, seq: r.seq }));
  // keyVersion (Session 2): the household's current key, so a phone knows when to fetch a new one.
  const out = JSON.stringify({ cursor: page.length ? page[page.length - 1].seq : cursor, more, changes: page, rejected, refused, keyVersion: await keyVersion(env, hh) });
  await countUsage(env, sent.length, out.length);
  return new Response(out, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

// Data use for /ops (Fix 4): sizes only, all households together, by month.
async function countUsage(env, bytesIn, bytesOut) {
  const month = new Date().toISOString().slice(0, 7);
  await env.DB.prepare(`INSERT INTO sync_usage (month, syncs, bytes_in, bytes_out) VALUES (?1, 1, ?2, ?3)
    ON CONFLICT (month) DO UPDATE SET syncs = syncs + 1, bytes_in = bytes_in + ?2, bytes_out = bytes_out + ?3`).bind(month, bytesIn, bytesOut).run();
}

async function listDevices(request, env) {
  const dev = await authDevice(request, env);
  const { results } = await env.DB.prepare(
    `SELECT d.id, d.name, d.kind, d.created_at, d.approved_at, d.key_available_at, d.added_by, d.last_sync_at, d.app_version,
            s.device_id AS push_on, s.last_error_at AS push_error_at
     FROM devices d LEFT JOIN push_subscriptions s ON s.device_id = d.id
     WHERE d.household_id = ?1 AND d.removed_at IS NULL AND d.approved_at IS NOT NULL ORDER BY d.created_at`).bind(dev.household_id).all();
  return json({ devices: results.map((d) => ({
    id: d.id, name: d.name, kind: d.kind, createdAt: d.created_at, approvedAt: d.approved_at,
    keyAvailableAt: d.key_available_at, addedBy: d.added_by, lastSyncAt: d.last_sync_at, isMe: d.id === dev.id,
    appVersion: d.app_version ?? null, pushOn: !!d.push_on, pushErrorAt: d.push_error_at ?? null,
  })) });
}

// Cancel: signs out a device that never got the key: its token stops working and any copy of the key
// locked for it is deleted. A device that has had the key is
// removed with a new key instead (rekey, below), so it can't open anything saved afterwards.
async function removeDevice(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 4096);
  const id = field(b.deviceId, 64, true);
  if (id === dev.id) fail(400, 'cannot_remove_self');
  const target = await env.DB.prepare('SELECT id, approved_at, key_available_at FROM devices WHERE id = ?1 AND household_id = ?2 AND removed_at IS NULL').bind(id, dev.household_id).first();
  if (!target) fail(404, 'no_device');
  if (target.approved_at && !(target.key_available_at > Date.now())) fail(409, 'rekey_needed');
  await env.DB.batch([
    env.DB.prepare('UPDATE devices SET removed_at = ?1 WHERE id = ?2').bind(Date.now(), id),
    env.DB.prepare('DELETE FROM key_wraps WHERE household_id = ?1 AND wrapped_for = ?2').bind(dev.household_id, id),
  ]);
  return json({ ok: true });
}

// This phone's copy of the current key, the key chain, and the phones a new key is locked
// for (approved and not removed, one still waiting for its key too). Only public keys here.
async function getKeys(request, env) {
  const dev = await authDevice(request, env);
  const hh = dev.household_id, v = await keyVersion(env, hh);
  const mine = await env.DB.prepare('SELECT data FROM key_wraps WHERE household_id = ?1 AND wrapped_for = ?2 AND key_version = ?3').bind(hh, dev.id, v).first();
  const { results } = await env.DB.prepare('SELECT id, kind, public_key FROM devices WHERE household_id = ?1 AND approved_at IS NOT NULL AND removed_at IS NULL ORDER BY created_at').bind(hh).all();
  return json({ keyVersion: v, wrap: mine ? JSON.parse(mine.data) : null, chain: await keyChain(env, hh), recoveryWrap: await getRecoveryWrap(env, hh),
    sheetLock: await getSheetLock(env, hh), devices: results.map((d) => ({ id: d.id, kind: d.kind, publicKey: d.public_key })) });
}

// Remove, with a new key (Session 2 step 10). Her phone made key n = current + 1 and locked it
// for every phone that stays, for the recovery sheet (with the sheet's lock-only key) and with
// the key chain. One batch switches over: the removed phone is signed out and loses its copies.
// Every step is tied to this request's own recovery row, so a second re-key made at the same
// moment changes nothing (try_again, and that phone starts from the newer key). The lock-only
// key must be the current sheet's, so a sheet printed meanwhile can't be left unable to open it.
async function rekey(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 64 * 1024);
  const hh = dev.household_id, id = field(b.deviceId, 64, true), n = keyNumber(b.keyVersion);
  if (id === dev.id) fail(400, 'cannot_remove_self');
  const target = await env.DB.prepare('SELECT id FROM devices WHERE id = ?1 AND household_id = ?2 AND removed_at IS NULL').bind(id, hh).first();
  if (!target) fail(404, 'no_device');
  const now = await keyVersion(env, hh);
  if (n !== now + 1) fail(409, 'new_key');
  const recoveryWrap = deviceWrap(b.recoveryWrap), chain = field(b.chain, 512, true), lock = sheetLockField(b.sheetLock, n);
  const lockKey = b.sheetLock.lockKey, recoveryAuth = optional(b.recoveryAuth, 64);
  const authHash = recoveryAuth ? await sha256(recoveryAuth) : null;
  if (recoveryAuth) {
    // She scanned her sheet just now: it must be the one that works now.
    const h = await env.DB.prepare('SELECT recovery_auth_hash FROM households WHERE id = ?1').bind(hh).first();
    if (!timingSafeEqual(h?.recovery_auth_hash ?? '', authHash)) fail(403, 'wrong_sheet');
  } else if ((await getSheetLock(env, hh))?.lockKey !== lockKey) fail(409, 'scan_sheet');
  const wraps = b.wraps && typeof b.wraps === 'object' ? b.wraps : fail(400, 'missing_fields');
  const { results: staying } = await env.DB.prepare('SELECT id FROM devices WHERE household_id = ?1 AND approved_at IS NOT NULL AND removed_at IS NULL AND id != ?2').bind(hh, id).all();
  if (staying.some((d) => !wraps[d.id])) fail(409, 'try_again'); // a phone was added since her phone looked
  // Each statement runs only if this request's recovery row went in (the first statement).
  const MINE = "EXISTS (SELECT 1 FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'recovery' AND key_version = ?2 AND data = ?3)";
  // A sheet printed meanwhile (on another phone) changes both of these, so this one changes nothing.
  const SAME_SHEET = recoveryAuth ? '(SELECT recovery_auth_hash FROM households WHERE id = ?1) = ?5'
    : "(SELECT json_extract(data, '$.lockKey') FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'sheetlock') = ?5";
  const stmts = [
    env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, 'recovery', ?2, ?3
      WHERE ${KEY_NOW} = ?4 AND ${SAME_SHEET}`).bind(hh, n, recoveryWrap, now, authHash ?? lockKey),
    env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, 'prev', ?2, ?4 WHERE ${MINE}`).bind(hh, n, recoveryWrap, chain),
    // The lock-only key, sealed again with the new key.
    env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, 'sheetlock', 0, ?4 WHERE ${MINE}
      ON CONFLICT (household_id, wrapped_for, key_version) DO UPDATE SET data = excluded.data`).bind(hh, n, recoveryWrap, lock),
  ];
  for (const d of staying) {
    stmts.push(env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, ?4, ?2, ?5 WHERE ${MINE}`).bind(hh, n, recoveryWrap, d.id, deviceWrap(wraps[d.id])));
  }
  stmts.push(
    env.DB.prepare(`UPDATE devices SET removed_at = ?4 WHERE id = ?5 AND household_id = ?1 AND ${MINE}`).bind(hh, n, recoveryWrap, Date.now(), id),
    env.DB.prepare(`DELETE FROM key_wraps WHERE household_id = ?1 AND wrapped_for = ?4 AND ${MINE}`).bind(hh, n, recoveryWrap, id),
    // A phone approved between her phone's look and this batch has no copy of the new key: the
    // NULL makes this insert fail, which undoes the whole batch (try_again).
    env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, NULL, 0, '' WHERE ${MINE}
      AND EXISTS (SELECT 1 FROM devices d WHERE d.household_id = ?1 AND d.approved_at IS NOT NULL AND d.removed_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM key_wraps k WHERE k.household_id = ?1 AND k.wrapped_for = d.id AND k.key_version = ?2))`).bind(hh, n, recoveryWrap),
  );
  try { await env.DB.batch(stmts); } catch { fail(409, 'try_again'); }
  const done = await env.DB.prepare("SELECT 1 AS ok FROM key_wraps WHERE household_id = ?1 AND wrapped_for = 'recovery' AND key_version = ?2 AND data = ?3").bind(hh, n, recoveryWrap).first();
  if (!done) fail(409, 'try_again');
  return json({ ok: true, keyVersion: n, recoveryWrap });
}

// ---------- pairing (Fix 2) ----------
// 1. Her phone asks for a code (owner devices only). 2. The new device claims it with its
// public key. 3. Her phone sees the new device, both show the same 6 digits computed from
// that key, and she taps Yes. 4. Her phone wraps the household key for it.

async function pairInvite(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  await limit(env, 'invite:' + dev.id, 10, HOUR);
  const b = await body(request, 4096);
  const kind = b.kind === 'helper' ? 'helper' : 'owner';
  const code = newCode(), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM pair_invites WHERE created_by = ?1 AND (used_by IS NULL OR expires_at < ?2)').bind(dev.id, now),
    env.DB.prepare('INSERT INTO pair_invites (code_hash, household_id, kind, created_by, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(await sha256(code), dev.household_id, kind, dev.id, now + INVITE_MS),
  ]);
  return json({ code, kind, expiresAt: now + INVITE_MS }, 201);
}

async function pairClaim(request, env) {
  await limit(env, 'claim:' + ip(request), 20, HOUR);
  const b = await body(request, 16 * 1024);
  const code = normalizeCode(b.code), name = field(b.deviceName, 80), publicKey = field(b.publicKey, 200, true);
  if (code.length !== 8) fail(404, 'bad_code');
  const codeHash = await sha256(code), now = Date.now();
  const inv = await env.DB.prepare('SELECT household_id, kind, created_by FROM pair_invites WHERE code_hash = ?1 AND used_by IS NULL AND expires_at > ?2').bind(codeHash, now).first();
  if (!inv) fail(404, 'bad_code');
  const deviceId = newId(), token = newId(32);
  await env.DB.batch([
    env.DB.prepare('UPDATE pair_invites SET used_by = ?1 WHERE code_hash = ?2').bind(deviceId, codeHash),
    insertDevice(env, { id: deviceId, householdId: inv.household_id, tokenHash: await sha256(token), name, kind: inv.kind, publicKey, now, addedBy: inv.created_by }),
  ]);
  return json({ deviceId, householdId: inv.household_id, token, kind: inv.kind }, 201);
}

// Devices waiting for her Yes, newest first.
async function pairPending(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const { results } = await env.DB.prepare(
    `SELECT id, name, kind, public_key, created_at FROM devices
     WHERE household_id = ?1 AND approved_at IS NULL AND removed_at IS NULL AND created_at > ?2 ORDER BY created_at DESC`)
    .bind(dev.household_id, Date.now() - PENDING_MS).all();
  return json({ devices: results.map((d) => ({ id: d.id, name: d.name, kind: d.kind, publicKey: d.public_key, createdAt: d.created_at })) });
}

async function pendingTarget(env, dev, id) {
  const t = await env.DB.prepare('SELECT id, kind FROM devices WHERE id = ?1 AND household_id = ?2 AND approved_at IS NULL AND removed_at IS NULL AND created_at > ?3')
    .bind(id, dev.household_id, Date.now() - PENDING_MS).first();
  if (!t) fail(404, 'no_device');
  return t;
}

async function pairApprove(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 16 * 1024);
  const target = await pendingTarget(env, dev, field(b.deviceId, 64, true));
  const wrap = deviceWrap(b.wrap), now = Date.now(), hh = dev.household_id;
  // The wrap is for the current key (Session 2); one made with an older key changes nothing.
  const v = b.keyVersion === undefined ? 1 : keyNumber(b.keyVersion);
  if (v !== (await keyVersion(env, hh))) fail(409, 'new_key');
  const keyAt = now; // no 24-hour wait for helpers any more (Jen, Dec 2)
  await env.DB.batch([
    env.DB.prepare(`UPDATE devices SET approved_at = ?2, key_available_at = ?3 WHERE id = ?4 AND ${KEY_NOW} = ?5`).bind(hh, now, keyAt, target.id, v),
    env.DB.prepare(`INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) SELECT ?1, ?2, ?4, ?3 WHERE ${KEY_NOW} = ?4
      ON CONFLICT (household_id, wrapped_for, key_version) DO UPDATE SET data = excluded.data`).bind(hh, target.id, wrap, v),
  ]);
  const ok = await env.DB.prepare('SELECT approved_at FROM devices WHERE id = ?1').bind(target.id).first();
  if (!ok?.approved_at) fail(409, 'new_key');
  return json({ ok: true, keyAvailableAt: keyAt });
}

async function pairRefuse(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 4096);
  const target = await pendingTarget(env, dev, field(b.deviceId, 64, true));
  await env.DB.prepare('UPDATE devices SET removed_at = ?1 WHERE id = ?2').bind(Date.now(), target.id).run();
  return json({ ok: true });
}

// The new device asks how it's going. Its key arrives here once approved. Answers even after a
// No, so it can say so. A helper's request (below) has no device row until she accepts.
async function pairStatus(request, env) {
  const m = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') || '');
  if (!m) fail(401, 'no_token');
  const tokenHash = await sha256(m[1]);
  const dev = await env.DB.prepare('SELECT id, household_id, kind, approved_at, key_available_at, removed_at FROM devices WHERE token_hash = ?1')
    .bind(tokenHash).first();
  if (!dev) {
    const ask = await env.DB.prepare('SELECT device_id, answer, expires_at FROM helper_asks WHERE token_hash = ?1').bind(tokenHash).first();
    if (!ask) fail(401, 'bad_token');
    await limit(env, 'dev:' + ask.device_id, 300, MIN);
    const state = ask.answer === 'no' ? 'refused' : ask.expires_at < Date.now() ? 'expired' : 'waiting';
    return json({ deviceId: ask.device_id, householdId: null, kind: 'helper', state, expiresAt: ask.expires_at });
  }
  await limit(env, 'dev:' + dev.id, 300, MIN);
  const base = { deviceId: dev.id, householdId: dev.household_id, kind: dev.kind };
  if (dev.removed_at) return json({ ...base, state: dev.approved_at ? 'removed' : 'refused' });
  if (!dev.approved_at) return json({ ...base, state: 'waiting' });
  if (dev.key_available_at > Date.now()) return json({ ...base, state: 'approved', keyAvailableAt: dev.key_available_at });
  const hh = dev.household_id;
  const wrap = await env.DB.prepare('SELECT key_version, data FROM key_wraps WHERE household_id = ?1 AND wrapped_for = ?2 ORDER BY key_version DESC LIMIT 1').bind(hh, dev.id).first();
  return json({ ...base, state: 'ready', keyAvailableAt: dev.key_available_at, wrap: wrap ? JSON.parse(wrap.data) : null, keyVersion: wrap?.key_version ?? 1,
    chain: await keyChain(env, hh), recoveryWrap: await getRecoveryWrap(env, hh), recoveryVersion: await keyVersion(env, hh) });
}

// ---------- a helper asks (Jen, Dec 2) ----------
// 1. The helper's phone (not set up yet) sends its name and public key, and gets a code and a
// login. 2. It texts her a link with the code and a fingerprint of its key. 3. Her phone opens
// the link, shows the name, and she taps Accept or No thanks. 4. Accept adds the phone to her
// household (pairAnswer) and her phone locks the key for it (pairApprove, as for a code), after
// checking the key matches the link's fingerprint, so the server can't swap in another phone.

async function pairAsk(request, env) {
  await limit(env, 'ask:' + ip(request), 10, HOUR);
  const b = await body(request, 16 * 1024);
  const name = field(b.deviceName, 80), publicKey = field(b.publicKey, 200, true);
  const code = newCode(), deviceId = newId(), token = newId(32), now = Date.now();
  await env.DB.prepare('INSERT INTO helper_asks (code_hash, token_hash, device_id, name, public_key, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
    .bind(await sha256(code), await sha256(token), deviceId, name, publicKey, now, now + ASK_MS).run();
  return json({ code, deviceId, token, expiresAt: now + ASK_MS }, 201);
}

async function openAsk(env, code) {
  const c = normalizeCode(code);
  if (c.length !== 8) fail(404, 'bad_code');
  const ask = await env.DB.prepare('SELECT code_hash, token_hash, device_id, name, public_key FROM helper_asks WHERE code_hash = ?1 AND answer IS NULL AND expires_at > ?2')
    .bind(await sha256(c), Date.now()).first();
  if (!ask) fail(404, 'bad_code');
  return ask;
}

// Her phone, opening the link: who is asking.
async function pairAsked(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  await limit(env, 'asked:' + dev.id, 30, HOUR);
  const ask = await openAsk(env, (await body(request, 4096)).code);
  return json({ name: ask.name, publicKey: ask.public_key });
}

// Accept: the phone joins her household, waiting for her phone to lock the key for it
// (pairApprove). No thanks: the helper's phone is told No.
async function pairAnswer(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  await limit(env, 'asked:' + dev.id, 30, HOUR);
  const b = await body(request, 4096);
  const ask = await openAsk(env, b.code);
  if (b.accept !== true) {
    await env.DB.prepare("UPDATE helper_asks SET answer = 'no' WHERE code_hash = ?1").bind(ask.code_hash).run();
    return json({ ok: true });
  }
  // Taken once: a second tap (or a No on another phone at the same moment) finds it answered.
  const taken = await env.DB.prepare("UPDATE helper_asks SET answer = 'yes' WHERE code_hash = ?1 AND answer IS NULL").bind(ask.code_hash).run();
  if (!changed(taken)) fail(404, 'bad_code');
  await insertDevice(env, { id: ask.device_id, householdId: dev.household_id, tokenHash: ask.token_hash, name: ask.name, kind: 'helper', publicKey: ask.public_key, now: Date.now(), addedBy: dev.id }).run();
  return json({ device: { id: ask.device_id, name: ask.name, kind: 'helper', publicKey: ask.public_key } });
}

// ---------- reminder pushes (Fix 3) ----------
const MAX_REMINDERS = 300;
const REMINDER_TEXT = /^[\w .,:;'!?()&/-]{1,120}$/;  // generic words and times only

async function pushKey(request, env) {
  await authDevice(request, env);
  return json({ publicKey: (await vapidKeys(env.DB)).publicKey });
}

// This phone's push address. One per device; subscribing again replaces it.
async function pushSubscribe(request, env) {
  const dev = await authDevice(request, env);
  const b = await body(request, 8 * 1024);
  const endpoint = field(b.endpoint, 1024), p256dh = field(b.p256dh, 200, true), auth = field(b.auth, 64, true);
  if (!allowedEndpoint(endpoint)) fail(400, 'bad_endpoint');
  await env.DB.prepare(`INSERT INTO push_subscriptions (device_id, household_id, endpoint, p256dh, auth, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (device_id) DO UPDATE SET endpoint = excluded.endpoint, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at, last_error_at = NULL, last_error = NULL`)
    .bind(dev.id, dev.household_id, endpoint, p256dh, auth, Date.now()).run();
  return json({ ok: true });
}

async function pushUnsubscribe(request, env) {
  const dev = await authDevice(request, env);
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE device_id = ?1').bind(dev.id).run();
  return json({ ok: true });
}

// "Send me a test reminder": straight to this phone, now.
async function pushTest(request, env) {
  const dev = await authDevice(request, env);
  await limit(env, 'pushtest:' + dev.id, 10, HOUR);
  const sub = await env.DB.prepare('SELECT device_id, endpoint, p256dh, auth FROM push_subscriptions WHERE device_id = ?1').bind(dev.id).first();
  if (!sub) fail(404, 'not_subscribed');
  const status = await sendPush(sub, { title: 'Lifehack', body: 'This is a test reminder. Reminders are working on this phone.', tag: 'test' }, await vapidKeys(env.DB), pushSubject(env));
  if (status === 404 || status === 410) await env.DB.prepare('DELETE FROM push_subscriptions WHERE device_id = ?1').bind(dev.id).run();
  return json({ ok: status >= 200 && status < 300, status });
}

async function remindersStatus(request, env) {
  const dev = await authDevice(request, env);
  const q = await env.DB.prepare('SELECT COUNT(*) AS n, MIN(fire_at) AS next FROM reminder_queue WHERE household_id = ?1 AND sent_at IS NULL').bind(dev.household_id).first();
  const sub = await env.DB.prepare('SELECT last_error_at FROM push_subscriptions WHERE device_id = ?1').bind(dev.id).first();
  // The last 7 days, for the helper's screen (Fix 19).
  const w = await env.DB.prepare(
    `SELECT SUM(CASE WHEN failed = 0 THEN 1 ELSE 0 END) AS sent, SUM(CASE WHEN failed = 1 THEN 1 ELSE 0 END) AS failed, MAX(CASE WHEN failed = 0 THEN sent_at END) AS lastSent
     FROM reminder_queue WHERE household_id = ?1 AND sent_at > ?2`).bind(dev.household_id, Date.now() - 7 * DAY).first();
  return json({ queued: q?.n ?? 0, nextAt: q?.next ?? null, subscribed: !!sub, lastErrorAt: sub?.last_error_at ?? null,
    sentWeek: w?.sent ?? 0, failedWeek: w?.failed ?? 0, lastSentAt: w?.lastSent ?? null });
}

// Her phone's whole list for the next 30 days, replacing the last one (Fix 3).
async function remindersReplace(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  const b = await body(request, 128 * 1024);
  const list = Array.isArray(b.reminders) ? b.reminders : fail(400, 'missing_fields');
  if (olderApp(b.appVersion)) fail(409, 'update_needed'); // an old phone's list may be a month out of date
  if (list.length > MAX_REMINDERS) fail(413, 'too_many_reminders');
  const now = Date.now();
  const stmts = [env.DB.prepare('DELETE FROM reminder_queue WHERE household_id = ?1 AND sent_at IS NULL').bind(dev.household_id)];
  for (const r of list) {
    if (!Number.isInteger(r.at) || r.at < now - HOUR || r.at > now + 40 * DAY) fail(400, 'bad_reminder');
    if (typeof r.text !== 'string' || !REMINDER_TEXT.test(r.text) || typeof r.tag !== 'string' || !/^[\w-]{1,40}$/.test(r.tag)) fail(400, 'bad_reminder');
    // One already sent with the same tag and time isn't queued again.
    stmts.push(env.DB.prepare(`INSERT INTO reminder_queue (household_id, fire_at, text, tag)
      SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM reminder_queue WHERE household_id = ?1 AND tag = ?4 AND fire_at = ?2 AND sent_at IS NOT NULL)`)
      .bind(dev.household_id, r.at, r.text, r.tag));
  }
  stmts.push(env.DB.prepare('DELETE FROM reminder_queue WHERE sent_at IS NOT NULL AND sent_at < ?1').bind(now - 7 * DAY));
  await env.DB.batch(stmts);
  return json({ ok: true, queued: list.length });
}

// ---------- the Help button (Phase 3) ----------
// Her phone sends only the name of the screen she was on. Every helper phone with alerts on
// gets a push; the row is kept for the helper's screen and /ops.
const SCREEN_RE = /^[A-Za-z][A-Za-z ,'-]{0,39}$/;
async function helpAsk(request, env) {
  const dev = await authDevice(request, env, { owner: true });
  await limit(env, 'help:' + dev.id, 10, HOUR);
  const b = await body(request, 4096);
  const screen = typeof b.screen === 'string' && SCREEN_RE.test(b.screen) ? b.screen : 'Lifehack';
  const out = await pushHelpers(env, dev.household_id, { title: HELP_TITLE, body: helpText(screen), tag: 'help' }, { fetchFn: env.pushFetch || fetch });
  await env.DB.prepare('INSERT INTO help_requests (household_id, device_id, screen, at, reached) VALUES (?1, ?2, ?3, ?4, ?5)')
    .bind(dev.household_id, dev.id, screen, Date.now(), out.reached).run();
  return json({ ok: true, ...out });
}

// The last few times she asked, for the helper's Her phones screen.
async function helpList(request, env) {
  const dev = await authDevice(request, env);
  const { results } = await env.DB.prepare('SELECT screen, at, reached FROM help_requests WHERE household_id = ?1 AND at > ?2 ORDER BY at DESC LIMIT 5')
    .bind(dev.household_id, Date.now() - 30 * DAY).all();
  return json({ requests: results.map((r) => ({ screen: r.screen, at: r.at, reached: r.reached })) });
}
