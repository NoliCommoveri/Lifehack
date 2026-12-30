// Web Push from the Worker (Fix 3): VAPID (RFC 8292) and the aes128gcm payload (RFC 8291),
// with WebCrypto only, no libraries. The phone uploads its next 30 days of reminders as
// generic text ("Appointment today at 10:30 am"); a cron every 5 minutes sends what's due.
//
// The VAPID key pair is made by the Worker the first time it's needed and kept in D1
// (push_config), so Jen never has to make keys with a command. It can only send pushes
// to phones that subscribed; it can't read anything.
import { b64u, unb64u, HOUR, pushSubject } from './lib/util.js';
export { b64u, unb64u };
const enc = new TextEncoder();
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};

// ---------- VAPID keys, made once and kept in D1 ----------
export async function vapidKeys(db) {
  const row = await db.prepare("SELECT v FROM push_config WHERE k = 'vapid'").first();
  if (row) return JSON.parse(row.v);
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const keys = { publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey) };
  // Two instances at once: the first insert wins, and both read it back.
  await db.prepare("INSERT OR IGNORE INTO push_config (k, v) VALUES ('vapid', ?1)").bind(JSON.stringify(keys)).run();
  return JSON.parse((await db.prepare("SELECT v FROM push_config WHERE k = 'vapid'").first()).v);
}

export async function vapidHeader(endpoint, keys, subject, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const header = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(`${header}.${claims}`));
  return `vapid t=${header}.${claims}.${b64u(sig)}, k=${keys.publicKey}`;
}

// ---------- payload encryption (aes128gcm) ----------
async function hkdf(salt, ikm, info, bytes) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}

export async function encryptPayload(text, p256dh, auth, { salt = crypto.getRandomValues(new Uint8Array(16)), serverKeys } = {}) {
  const uaPublic = unb64u(p256dh), authSecret = unb64u(auth);
  const as = serverKeys || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ct);
}

// Sends one push. Returns the push service's HTTP status (201 = accepted; 404/410 = gone).
const SEND_MS = 20 * 1000; // a push service gets this long to answer, so a slow one can't hold up the rest
export async function sendPush(sub, payload, keys, subject, { ttl = 6 * 3600, fetchFn = fetch } = {}) {
  const bodyBytes = await encryptPayload(JSON.stringify(payload), sub.p256dh, sub.auth);
  const res = await fetchFn(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: await vapidHeader(sub.endpoint, keys, subject), TTL: String(ttl), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', Urgency: 'high' },
    body: bodyBytes, signal: AbortSignal.timeout(SEND_MS),
  });
  return res.status;
}

// Push services Chrome, Firefox, Edge and Safari use. A subscription to anywhere else is refused,
// so the Worker can't be made to post to an arbitrary address.
export function allowedEndpoint(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/.test(u.hostname);
  } catch { return false; }
}

import { pushFailed } from './alerts.js';
const LATE = 6 * HOUR; // a reminder more than this late isn't sent

// ---------- the 5-minute sender ----------
// Sends every reminder that's due (up to 6 hours late, if the cron was down), to every
// subscribed phone of hers (not the helpers': they get alerts instead, alerts.js), then marks
// it sent. A phone whose subscription is gone (404/410) is dropped. Either way, a failure tells
// the helpers (Fix 19). Returns counts for /ops.
// Session 3 step 15: each reminder is claimed (its sent_at set, as failed until a phone takes
// it) before it's sent, so a slow run and the next one can't both send it. Only the run whose
// claim changed the row sends it. A claim (failed = 2) runs out after 10 minutes: a reminder
// that was going out when the Worker stopped is sent by a later run.
const CLAIM_MS = 10 * 60 * 1000;
const FREE = `(sent_at IS NULL OR (failed = 2 AND sent_at <= ?3))`;
export async function sendDue(env, { now = Date.now(), fetchFn = fetch } = {}) {
  const db = env.DB, began = Date.now(), at = () => now + Date.now() - began;
  const { results: due } = await db.prepare('SELECT id, household_id, text, tag FROM reminder_queue WHERE ' + FREE + ' AND fire_at <= ?1 AND fire_at > ?2 ORDER BY fire_at LIMIT 200')
    .bind(now, now - LATE, now - CLAIM_MS).all();
  await db.prepare('UPDATE reminder_queue SET sent_at = ?1, failed = 1 WHERE ' + FREE + ' AND fire_at <= ?2').bind(now, now - LATE, now - CLAIM_MS).run();
  let sent = 0, failed = 0, claimed = 0;
  let keys = null;
  const subsBy = new Map();
  for (const r of due) {
    const mine = await db.prepare('UPDATE reminder_queue SET sent_at = ?1, failed = 2 WHERE id = ?2 AND ' + FREE + ' RETURNING id').bind(at(), r.id, at() - CLAIM_MS).first();
    if (!mine) continue; // another run has it
    claimed++;
    keys ||= await vapidKeys(db);
    if (!subsBy.has(r.household_id)) {
      subsBy.set(r.household_id, (await db.prepare(
        `SELECT s.device_id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s JOIN devices d ON d.id = s.device_id
         WHERE s.household_id = ?1 AND d.removed_at IS NULL AND d.kind = 'owner'`).bind(r.household_id).all()).results);
    }
    let ok = 0;
    for (const s of subsBy.get(r.household_id)) {
      let status = 0;
      try { status = await sendPush(s, { title: 'Lifehack', body: r.text, tag: r.tag }, keys, pushSubject(env), { fetchFn }); } catch { status = 0; }
      if (status >= 200 && status < 300) { ok++; continue; }
      failed++;
      if (status === 404 || status === 410) await db.prepare('DELETE FROM push_subscriptions WHERE device_id = ?1').bind(s.device_id).run();
      else await db.prepare('UPDATE push_subscriptions SET last_error_at = ?1, last_error = ?2 WHERE device_id = ?3').bind(now, String(status), s.device_id).run();
      try { await pushFailed(env, { householdId: r.household_id, deviceId: s.device_id, now, fetchFn }); } catch (e) { console.error('alert:', e?.message ?? e); }
    }
    if (ok) sent++;
    await db.prepare('UPDATE reminder_queue SET failed = ?2 WHERE id = ?1').bind(r.id, ok ? 0 : 1).run();
  }
  await db.prepare("INSERT INTO push_config (k, v) VALUES ('lastRun', ?1) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(JSON.stringify({ at: now, due: claimed, sent, failed })).run();
  return { due: claimed, sent, failed };
}
