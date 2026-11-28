// Lifehack Worker. Serves the app (the public/ folder, as static assets) and the API
// under /api/ from the same address, so the app needs no separate API URL.
// Phase 0 API: create a household, authenticate devices, sync records.
// Every record body is ciphertext made on the phone; this code never sees her data.

const MAX_CHANGES = 500;          // per push
const PULL_LIMIT = 500;           // per pull page
const MAX_CT = 64 * 1024;         // one encrypted record (photos go to R2 later)
const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const HLC_RE = /^\d{13}-\d{5}-[A-Za-z0-9_-]{1,64}$/;

export default {
  async fetch(request, env) {
    const url0 = new URL(request.url);
    // Everything outside /api/ is the app itself.
    if (!url0.pathname.startsWith('/api/')) return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', { status: 404 });
    const cors = corsHeaders(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      const url = new URL(request.url);
      const route = `${request.method} ${url.pathname}`;
      let res;
      if (route === 'GET /api/health') res = json({ ok: true, sync: !!env.DB });
      else if (!env.DB) res = json({ error: 'sync_not_set_up' }, 503);
      else if (route === 'POST /api/households') res = await createHousehold(request, env);
      else if (route === 'POST /api/sync') res = await sync(request, env);
      else if (route === 'GET /api/devices') res = await listDevices(request, env);
      else res = json({ error: 'not_found' }, 404);
      for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    } catch (e) {
      const status = e.status || 500;
      return json({ error: status === 500 ? 'server_error' : e.message }, status, cors);
    }
  },
};

// ---------- helpers ----------
function corsHeaders(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim());
  const ok = origin && (allowed.includes(origin) || /^https:\/\/([a-z0-9-]+-)?lifehack\.meta-suchon66\.workers\.dev$/.test(origin));
  return ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Setup-Secret', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin' } : { Vary: 'Origin' };
}
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });
}
function fail(status, message) { const e = new Error(message); e.status = status; throw e; }
async function body(request, max = 2 * 1024 * 1024) {
  const text = await request.text();
  if (text.length > max) fail(413, 'too_large');
  try { return JSON.parse(text); } catch { fail(400, 'bad_json'); }
}
async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function newId(bytes = 16) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function authDevice(request, env) {
  const m = /^Bearer (\S+)$/.exec(request.headers.get('Authorization') || '');
  if (!m) fail(401, 'no_token');
  const dev = await env.DB.prepare('SELECT id, household_id, kind FROM devices WHERE token_hash = ?1 AND removed_at IS NULL').bind(await sha256(m[1])).first();
  if (!dev) fail(401, 'bad_token');
  return dev;
}

// ---------- routes ----------

// Invite-only: needs SETUP_SECRET. The phone has already made the household key and
// wrapped it for the recovery key; the server stores only that wrap. (Each device keeps
// its own copy wrapped by its PIN and fingerprint; pairing adds wraps for new devices.)
async function createHousehold(request, env) {
  if (!env.SETUP_SECRET || !timingSafeEqual(request.headers.get('X-Setup-Secret') || '', env.SETUP_SECRET)) fail(403, 'not_invited');
  const b = await body(request, 64 * 1024);
  if (!b.deviceName || !b.publicKey || !b.recoveryWrap) fail(400, 'missing_fields');
  const householdId = newId(), deviceId = newId(), token = newId(32), now = Date.now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO households (id, seq, created_at) VALUES (?1, 0, ?2)').bind(householdId, now),
    env.DB.prepare('INSERT INTO devices (id, household_id, token_hash, name, kind, public_key, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)')
      .bind(deviceId, householdId, await sha256(token), String(b.deviceName).slice(0, 80), 'owner', String(b.publicKey), now),
    env.DB.prepare('INSERT INTO key_wraps (household_id, wrapped_for, key_version, data) VALUES (?1, ?2, 1, ?3)').bind(householdId, 'recovery', String(b.recoveryWrap)),
  ]);
  return json({ householdId, deviceId, token }, 201);
}

// Push changes, then pull everything after the device's cursor (Fix 5).
// A change only replaces the stored record if its edit stamp (hlc) is newer.
async function sync(request, env) {
  const dev = await authDevice(request, env);
  const b = await body(request);
  const cursor = Number.isInteger(b.cursor) && b.cursor >= 0 ? b.cursor : 0;
  const changes = Array.isArray(b.changes) ? b.changes : [];
  if (changes.length > MAX_CHANGES) fail(413, 'too_many_changes');
  if (dev.kind === 'helper' && changes.length && b.helperEdit !== true) fail(403, 'helper_read_only');

  const hh = dev.household_id, now = Date.now(), stmts = [];
  for (const c of changes) {
    if (!ID_RE.test(c.id || '') || !HLC_RE.test(c.hlc || '')) fail(400, 'bad_change');
    const deleted = c.deleted ? 1 : 0;
    const ct = deleted ? null : String(c.ct || '');
    if (!deleted && (!ct || ct.length > MAX_CT)) fail(400, 'bad_change');
    stmts.push(env.DB.prepare('UPDATE households SET seq = seq + 1 WHERE id = ?1').bind(hh));
    stmts.push(env.DB.prepare(
      `INSERT INTO records (household_id, id, seq, hlc, deleted, ct, updated_at)
       VALUES (?1, ?2, (SELECT seq FROM households WHERE id = ?1), ?3, ?4, ?5, ?6)
       ON CONFLICT (household_id, id) DO UPDATE SET seq = excluded.seq, hlc = excluded.hlc, deleted = excluded.deleted, ct = excluded.ct, updated_at = excluded.updated_at
       WHERE excluded.hlc > records.hlc`).bind(hh, c.id, c.hlc, deleted, ct, now));
  }
  stmts.push(env.DB.prepare('UPDATE devices SET last_sync_at = ?1 WHERE id = ?2').bind(now, dev.id));
  await env.DB.batch(stmts);

  const { results } = await env.DB.prepare('SELECT id, seq, hlc, deleted, ct FROM records WHERE household_id = ?1 AND seq > ?2 ORDER BY seq LIMIT ?3')
    .bind(hh, cursor, PULL_LIMIT + 1).all();
  const more = results.length > PULL_LIMIT;
  const page = results.slice(0, PULL_LIMIT).map((r) => ({ id: r.id, hlc: r.hlc, deleted: !!r.deleted, ct: r.ct, seq: r.seq }));
  return json({ cursor: page.length ? page[page.length - 1].seq : cursor, more, changes: page });
}

async function listDevices(request, env) {
  const dev = await authDevice(request, env);
  const { results } = await env.DB.prepare('SELECT id, name, kind, created_at, last_sync_at FROM devices WHERE household_id = ?1 AND removed_at IS NULL ORDER BY created_at')
    .bind(dev.household_id).all();
  return json({ devices: results.map((d) => ({ ...d, isMe: d.id === dev.id })) });
}
