// Bank and card balances (Phase 9, docs/BANK-BALANCES-PLAN.md), through SimpleFIN Bridge.
//
// Connecting: her phone sends the setup token she copied from SimpleFIN's site. The Worker
// claims it (one POST to the address inside it) and gets the access address, which it keeps
// locked with the BANK_KEY secret and never sends to any phone.
//
// Checking: every hour from 7 am to 11 pm her time (the 5-minute run), plus Check now taps
// (at most one every 15 minutes), and never more than 20 a day (SimpleFIN allows 24). The answer
// is read only long enough to lock it: a copy for each of HER phones, with that phone's own
// public key, so only that phone can open it. Helper phones get no copy and can't ask for one
// (Jen's decision, Nov 29: a helper doesn't see her balances). Nothing readable is kept.
import { MIN, HOUR, DAY, b64u, unb64u } from './lib/util.js';
import { pushHelpers } from './alerts.js';

export const CHECK_HOURS = Array.from({ length: 17 }, (_, i) => i + 7); // every hour from 7 am to 11 pm (Jen, Dec 26)
export const NOW_GAP = 15 * MIN;       // Check now: once every 15 minutes
export const DAY_CAP = 20;             // checks a day (SimpleFIN's limit is 24; past it they turn the access off)
export const TX_DAYS = 30;             // how far back to ask for charges (SimpleFIN goes to 90, but warns past 45)
export const TX_KEEP = 150;            // charges kept for each account, newest first; pending ones are always kept
export const STALE_MS = 2 * DAY;       // an account not updated in 2 days turns amber on her phone
const ALERT_EVERY = 3 * DAY;
const ASK_MS = 60 * 1000;             // SimpleFIN gets this long to answer
export const ALERT_TITLE = 'Lifehack: her banks';
export const ALERT_TEXT = 'One of her bank connections needs attention. Her phone shows which, in Money, Balances.';
const enc = new TextEncoder();
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

// ---------- the setup token and the access address ----------
// SimpleFIN's own addresses only, over https: the Worker never posts to anywhere else.
const okHost = (h) => h === 'simplefin.org' || h.endsWith('.simplefin.org');
export function claimUrlOf(token) {
  let text;
  try { text = atob(String(token || '').trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')); } catch { return null; }
  let u;
  try { u = new URL(text.trim()); } catch { return null; }
  return u.protocol === 'https:' && okHost(u.hostname) && !u.username && !u.password ? u.href : null;
}
export function readAccessUrl(text) {
  let u;
  try { u = new URL(String(text || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' || !okHost(u.hostname) || !u.username || !u.password) return null;
  return u.href;
}
export async function claim(claimUrl, fetchFn = fetch) {
  let res;
  try { res = await fetchFn(claimUrl, { method: 'POST', headers: { 'Content-Length': '0' }, signal: AbortSignal.timeout(ASK_MS) }); } catch { return { error: 'simplefin_unreachable' }; }
  if (res.status === 403) return { error: 'token_used' };
  if (!res.ok) return { error: 'simplefin_unreachable' };
  const access = readAccessUrl(await res.text());
  return access ? { access } : { error: 'simplefin_unreachable' };
}

// ---------- BANK_KEY: locks the access address ----------
export const bankKeySet = (env) => typeof env.BANK_KEY === 'string' && env.BANK_KEY.length >= 32;
async function accessKey(env) {
  const base = await crypto.subtle.importKey('raw', enc.encode(env.BANK_KEY), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-bank-access') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function lockAccess(env, householdId, access) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('bank-access:' + householdId) }, await accessKey(env), enc.encode(access)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64u(out);
}
export async function openAccess(env, householdId, blob) {
  if (!bankKeySet(env)) return null;
  try {
    const raw = unb64u(blob);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode('bank-access:' + householdId) }, await accessKey(env), raw.subarray(12));
    return new TextDecoder().decode(pt);
  } catch { return null; } // BANK_KEY was changed: connect again with a new token
}
// A long random value for /ops to show while BANK_KEY isn't set. Made fresh each time; nothing keeps it.
export const newBankKey = () => b64u(crypto.getRandomValues(new Uint8Array(32)));

// ---------- reading SimpleFIN's answer ----------
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) / 100 : null; };
const ms = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n * 1000 : null; };
// The items of a list in the answer; anything in it that isn't one is left out.
const items = (v) => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === 'object');
// What's kept from one answer, before it's locked: each account's name, balance and last
// charges, and SimpleFIN's messages (like a bank asking her to sign in again).
export function shapeSnapshot(data, now = Date.now()) {
  const conns = new Map(items(data?.connections).map((c) => [str(c.conn_id, 100), str(c.name || c.org_name, 100)]));
  const accounts = items(data?.accounts).slice(0, 60).map((a) => {
    const conn = str(a.conn_id, 100);
    const tx = items(a.transactions).map((t) => ({
      id: str(t.id, 100), amount: num(t.amount), desc: str(t.description || t.payee || t.memo, 120),
      posted: ms(t.posted), at: ms(t.transacted_at), pending: !!t.pending || !ms(t.posted),
    })).filter((t) => t.amount !== null).sort((x, y) => (y.at || y.posted || now) - (x.at || x.posted || now))
      // Every pending charge is kept, as each one comes off her balance (Jen, Dec 1); then the newest posted ones.
      .filter(((n) => (t) => t.pending || n++ < TX_KEEP)(0));
    return {
      id: str(a.id, 100), name: str(a.name, 100), conn, org: conns.get(conn) || str(a.org?.name || a.conn_name, 100),
      currency: str(a.currency, 10) || 'USD', balance: num(a.balance), available: a['available-balance'] == null ? null : num(a['available-balance']),
      balanceDate: ms(a['balance-date']), tx,
    };
  }).filter((a) => a.id && a.balance !== null);
  const errors = [
    ...items(data?.errlist).map((e) => ({ code: str(e.code, 40) || 'gen', msg: str(e.msg, 300), conn: str(e.conn_id, 100), acct: str(e.account_id, 100) })),
    ...(Array.isArray(data?.errors) ? data.errors : []).map((m) => ({ code: 'gen', msg: str(m, 300), conn: '', acct: '' })),
  ].slice(0, 30);
  return { v: 1, fetchedAt: now, accounts, errors };
}
export async function fetchAccounts(access, { now = Date.now(), fetchFn = fetch } = {}) {
  const u = new URL(access);
  const auth = btoa(`${decodeURIComponent(u.username)}:${decodeURIComponent(u.password)}`);
  u.username = ''; u.password = '';
  const url = `${u.href.replace(/\/$/, '')}/accounts?version=2&pending=1&start-date=${Math.floor((now - TX_DAYS * DAY) / 1000)}`;
  let res;
  try { res = await fetchFn(url, { headers: { Authorization: 'Basic ' + auth }, signal: AbortSignal.timeout(ASK_MS) }); } catch { return { status: 'failed' }; }
  if (res.status === 402) return { status: 'renew' };      // the SimpleFIN subscription lapsed
  if (res.status === 403) return { status: 'disabled' };   // access turned off or removed on SimpleFIN
  if (!res.ok) return { status: 'failed' };
  let data;
  try { data = await res.json(); } catch { return { status: 'failed' }; }
  const snap = shapeSnapshot(data, now);
  // Only a sign-in problem needs her (con.auth, gen.auth). "Couldn't get this account, try again
  // later" (act.failed, act.missingdata) clears up by itself, so it's no warning (Jen, Dec 4).
  return { status: snap.errors.some(isSignIn) ? 'warning' : 'ok', snap };
}

// Also SimpleFIN's words when the code doesn't say (Sam's Club: "Your attention is needed at this
// institution's website"); public/js/core/bank.js isSignInError reads them the same way.
const NEEDS_HER = /sign ?in|log ?in|password|credential|answers? (?:provided )?(?:was|were) incorrect|security question|attention is needed|verify|re-?authori|reconnect/i;
export const isSignIn = (e) => /auth/.test(e?.code || '') || NEEDS_HER.test(e?.msg || '');
// SimpleFIN's error codes in one answer, for /ops: "act.failed ×2, con.auth". Codes only.
export const codesOf = (errors) => {
  const n = new Map();
  for (const e of errors || []) n.set(e.code, (n.get(e.code) || 0) + 1);
  return [...n].map(([c, k]) => (k > 1 ? `${c} ×${k}` : c)).join(', ').slice(0, 300);
};

// ---------- locking a snapshot for one of her phones ----------
// A fresh key pair each time (ECIES style): ECDH with the phone's public key, HKDF, AES-GCM.
// The phone reverses it with its own private key (public/js/core/crypto.js, openBankSnapshot).
export async function sealFor(publicKeyB64, householdId, obj) {
  const pub = await crypto.subtle.importKey('raw', unb64u(publicKeyB64), ECDH, false, []);
  const eph = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, eph.privateKey, 256);
  const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-bank-snapshot:' + householdId) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('bank:' + householdId) }, key, enc.encode(JSON.stringify(obj)));
  return JSON.stringify({ epk: b64u(await crypto.subtle.exportKey('raw', eph.publicKey)), iv: b64u(iv), ct: b64u(ct) });
}
// Her own phones: approved, not removed, not helpers.
const OWNER_PHONES = "SELECT id, public_key FROM devices WHERE household_id = ?1 AND kind = 'owner' AND removed_at IS NULL AND approved_at IS NOT NULL";

// ---------- when to check ----------
function localHM(now, tz) {
  const t = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(now));
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}
export const validZone = (tz) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return typeof tz === 'string' && tz.length <= 64; } catch { return false; } };
// The next of CHECK_HOURS her time (at her connection's own minute) after now.
export function nextCheck(now, tz, minute = 0) {
  const cur = localHM(now, tz);
  const waits = CHECK_HOURS.map((h) => { let w = h * 60 + minute - cur; if (w <= 0) w += 24 * 60; return w; });
  return Math.floor(now / MIN) * MIN + Math.min(...waits) * MIN;
}
const utcDay = (now) => new Date(now).toISOString().slice(0, 10);

// ---------- one check ----------
// Returns the connection's new status. Never throws for SimpleFIN's or the key's problems.
// The check is counted, and the next one's time set, before SimpleFIN is asked: an answer Lifehack
// can't handle, or two checks at once, can't ask again past the day's limit. 'busy': another
// check has it.
export async function checkOne(env, row, { now = Date.now(), fetchFn = env.bankFetch || fetch, pushFetch } = {}) {
  const db = env.DB, hh = row.household_id;
  const fresh = row.check_day === utcDay(now);
  const checks = fresh ? row.checks_today : 0, fails = fresh ? row.fails_today : 0;
  const next = nextCheck(now, row.time_zone, row.minute);
  if (checks >= DAY_CAP) {
    await db.prepare('UPDATE bank_connections SET next_check_at = ?2 WHERE household_id = ?1').bind(hh, next).run();
    return 'cap';
  }
  const access = await openAccess(env, hh, row.access_ct);
  const mine = await db.prepare(`UPDATE bank_connections SET last_check_at = ?2, next_check_at = ?3, check_day = ?4, checks_today = ?5, fails_today = ?6
      WHERE household_id = ?1 AND last_check_at IS ?7 AND access_ct = ?8 RETURNING household_id`)
    .bind(hh, now, next, utcDay(now), checks + (access ? 1 : 0), fails, row.last_check_at ?? null, row.access_ct).first();
  if (!mine) return 'busy';
  let status, snap;
  try {
    if (!access) status = 'nokey';
    else ({ status, snap } = await fetchAccounts(access, { now, fetchFn }));
  } catch (e) { console.error('bank answer:', e?.message ?? e); status = 'failed'; }
  const got = snap ? snap.accounts.length : null;
  // An answer with no accounts at all, after one that had some, is a failed check: her last
  // balances stay as they were (Jen, Dec 4: SimpleFIN once sent none while her banks were fine).
  if (got === 0 && row.kept_accounts > 0) status = 'failed';
  if (status === 'ok' || status === 'warning') try {
    const phones = (await db.prepare(OWNER_PHONES).bind(hh).all()).results;
    const sealed = [];
    for (const p of phones) {
      try { sealed.push([p.id, await sealFor(p.public_key, hh, snap)]); } catch { /* a phone without a usable key */ }
    }
    await db.batch([
      db.prepare('DELETE FROM bank_snapshots WHERE household_id = ?1').bind(hh),
      ...sealed.map(([id, data]) => db.prepare('INSERT INTO bank_snapshots (household_id, device_id, fetched_at, data) VALUES (?1, ?2, ?3, ?4)').bind(hh, id, now, data)),
    ]);
  } catch (e) { console.error('bank copies:', e?.message ?? e); status = 'failed'; } // like an answer too big to keep: her last balances stay
  const ok = status === 'ok' || status === 'warning';
  await db.prepare(`UPDATE bank_connections SET status = ?2, last_ok_at = ?3, fails_today = ?4, last_accounts = ?5, kept_accounts = ?6, last_codes = ?7
      WHERE household_id = ?1`)
    .bind(hh, status, ok ? now : row.last_ok_at ?? null, fails + (ok ? 0 : 1),
      snap ? got : row.last_accounts ?? null, ok ? got : row.kept_accounts ?? null, snap ? codesOf(snap.errors) : row.last_codes ?? null).run();
  await maybeAlert(env, { ...row, status, last_ok_at: ok ? now : row.last_ok_at }, { now, fetchFn: pushFetch });
  return status;
}
// The helper's phone hears when a connection needs attention: a bank wants her to sign in
// again, SimpleFIN needs renewing or turned the access off, or nothing has come in 2 days.
// Generic words only, never a bank's name. At most once every 3 days.
export const needsAttention = (row, now = Date.now()) => ['warning', 'renew', 'disabled', 'nokey'].includes(row.status)
  || (row.status === 'failed' && now - (row.last_ok_at || row.created_at) > STALE_MS);
async function maybeAlert(env, row, { now, fetchFn }) {
  const db = env.DB;
  if (!needsAttention(row, now)) {
    if (row.alerted_at) await db.prepare('UPDATE bank_connections SET alerted_at = NULL WHERE household_id = ?1').bind(row.household_id).run();
    return;
  }
  if (row.alerted_at && now - row.alerted_at < ALERT_EVERY) return;
  await pushHelpers(env, row.household_id, { title: ALERT_TITLE, body: ALERT_TEXT, tag: 'alert-bank' }, fetchFn ? { fetchFn } : {}).catch(() => {});
  await db.prepare('UPDATE bank_connections SET alerted_at = ?2 WHERE household_id = ?1').bind(row.household_id, now).run();
}

// The 5-minute run: every connection whose time has come. 'disabled' waits for her to connect
// again (SimpleFIN said the access is gone, so asking again changes nothing).
export async function runBankChecks(env, { now = Date.now(), fetchFn, pushFetch } = {}) {
  const { results } = await env.DB.prepare("SELECT * FROM bank_connections WHERE next_check_at <= ?1 AND status != 'disabled' ORDER BY next_check_at LIMIT 10").bind(now).all();
  const out = [];
  for (const row of results) out.push(await checkOne(env, row, { now, fetchFn, pushFetch }));
  return out;
}

// ---------- what her phone is told ----------
// Times and a status only, plus this phone's own locked copy. Nothing here is readable without it.
export async function bankState(env, dev, now = Date.now()) {
  const row = await env.DB.prepare('SELECT * FROM bank_connections WHERE household_id = ?1').bind(dev.household_id).first();
  if (!row) return { connected: false, ready: bankKeySet(env) };
  const snap = await env.DB.prepare('SELECT fetched_at, data FROM bank_snapshots WHERE household_id = ?1 AND device_id = ?2').bind(dev.household_id, dev.id).first();
  return {
    connected: true, ready: bankKeySet(env), status: row.status, lastOkAt: row.last_ok_at, lastCheckAt: row.last_check_at, nextCheckAt: row.next_check_at,
    canCheckAt: Math.max(now, (row.last_check_at || 0) + NOW_GAP), snapshot: snap ? { fetchedAt: snap.fetched_at, ...JSON.parse(snap.data) } : null,
  };
}
// Connect: claim the setup token, keep the access address locked, and check right away.
export async function connect(env, dev, b, { now = Date.now(), fetchFn = env.bankFetch || fetch } = {}) {
  if (!bankKeySet(env)) return { error: 'bank_off', status: 503 };
  const claimUrl = claimUrlOf(b?.token);
  if (!claimUrl) return { error: 'bad_token', status: 400 };
  const tz = validZone(b?.tz) ? b.tz : 'America/New_York';
  const got = await claim(claimUrl, fetchFn);
  if (got.error) return { error: got.error, status: got.error === 'token_used' ? 400 : 502 };
  const minute = crypto.getRandomValues(new Uint8Array(1))[0] % 50;
  await env.DB.prepare(`INSERT INTO bank_connections (household_id, provider, access_ct, time_zone, minute, created_at, next_check_at, status)
      VALUES (?1, 'simplefin', ?2, ?3, ?4, ?5, ?5, 'new')
      ON CONFLICT (household_id) DO UPDATE SET access_ct = excluded.access_ct, time_zone = excluded.time_zone, minute = excluded.minute,
        created_at = excluded.created_at, next_check_at = excluded.next_check_at, status = 'new', alerted_at = NULL`)
    .bind(dev.household_id, await lockAccess(env, dev.household_id, got.access), tz, minute, now).run();
  const row = await env.DB.prepare('SELECT * FROM bank_connections WHERE household_id = ?1').bind(dev.household_id).first();
  await checkOne(env, row, { now, fetchFn });
  return { state: await bankState(env, dev, now) };
}
// Check now: at most once every 15 minutes, and within the day's limit.
export async function refresh(env, dev, { now = Date.now(), fetchFn = env.bankFetch || fetch } = {}) {
  const row = await env.DB.prepare('SELECT * FROM bank_connections WHERE household_id = ?1').bind(dev.household_id).first();
  if (!row) return { error: 'not_connected', status: 404 };
  if (row.last_check_at && now - row.last_check_at < NOW_GAP) return { error: 'too_soon', status: 429, retryAt: row.last_check_at + NOW_GAP };
  const r = await checkOne(env, row, { now, fetchFn });
  if (r === 'busy') return { error: 'too_soon', status: 429, retryAt: now + NOW_GAP };
  if (r === 'cap') return { error: 'too_many_today', status: 429 };
  return { state: await bankState(env, dev, now) };
}
// Stop checking: the access address and every copy go. Her SimpleFIN subscription stays
// until she cancels it on their site (the app tells her how).
export async function disconnect(env, dev) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM bank_snapshots WHERE household_id = ?1').bind(dev.household_id),
    env.DB.prepare('DELETE FROM bank_connections WHERE household_id = ?1').bind(dev.household_id),
  ]);
  return { state: { connected: false, ready: bankKeySet(env) } };
}

// ---------- /ops: counts and times only ----------
export async function bankHealth(env, now = Date.now()) {
  const day = utcDay(now);
  const r = await env.DB.prepare(`SELECT COUNT(*) AS connected, MAX(last_ok_at) AS lastOk,
      COALESCE(SUM(CASE WHEN check_day = ?1 THEN checks_today ELSE 0 END), 0) AS checksToday,
      COALESCE(SUM(CASE WHEN check_day = ?1 THEN fails_today ELSE 0 END), 0) AS failsToday,
      COALESCE(SUM(CASE WHEN status IN ('warning', 'renew', 'disabled', 'nokey', 'failed') THEN 1 ELSE 0 END), 0) AS attention,
      COALESCE(SUM(CASE WHEN status = 'nokey' THEN 1 ELSE 0 END), 0) AS nokey
    FROM bank_connections`).bind(day).first();
  // What SimpleFIN's last answer held: counts and codes only. Left out while 0013 is pending.
  let last = {};
  try {
    last = await env.DB.prepare(`SELECT SUM(last_accounts) AS lastAccounts, SUM(kept_accounts) AS keptAccounts,
        GROUP_CONCAT(NULLIF(last_codes, ''), '; ') AS lastCodes FROM bank_connections`).first() || {};
  } catch { /* not migrated yet */ }
  return { keySet: bankKeySet(env), ...r, ...last };
}
