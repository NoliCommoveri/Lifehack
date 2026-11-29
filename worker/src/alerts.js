// Helper alerts (Fix 19): Jen's phone gets a push when one of her phones hasn't synced in
// 48 hours, or when a reminder didn't reach one of her phones. Pushes pass through Google,
// so the words are generic: no device names, no titles. Jen opens Lifehack to see which.
// One alert per problem: a stale phone alerts once until it syncs again; a failing push
// alerts at most once a day per phone. The helper_alerts table also holds one 'deals' row per
// household (grocery.js alertIfStale), under the device id 'deals:<household>'.
import { vapidKeys, sendPush } from './push.js';
import { HOUR, pushSubject } from './lib/util.js';

export const STALE_MS = 48 * HOUR;
const PUSH_ALERT_EVERY_MS = 24 * HOUR;

export const ALERT_TEXT = {
  stale: "One of her phones hasn't synced in 2 days. Open Lifehack to see which.",
  push: "A reminder didn't reach one of her phones. Open Lifehack to see which.",
};

// The helper phones in a household that turned alerts on.
async function helperSubs(db, householdId) {
  return (await db.prepare(
    `SELECT s.device_id, s.endpoint, s.p256dh, s.auth FROM push_subscriptions s JOIN devices d ON d.id = s.device_id
     WHERE s.household_id = ?1 AND d.kind = 'helper' AND d.removed_at IS NULL AND d.approved_at IS NOT NULL`).bind(householdId).all()).results;
}

// Sends one push to every helper phone that turned alerts on. Returns { reached, helpers }.
export async function pushHelpers(env, householdId, payload, { fetchFn = fetch } = {}) {
  const db = env.DB;
  const subs = await helperSubs(db, householdId);
  if (!subs.length) return { reached: 0, helpers: 0 };
  const keys = await vapidKeys(db);
  let reached = 0;
  for (const s of subs) {
    let status = 0;
    try { status = await sendPush(s, payload, keys, pushSubject(env), { fetchFn }); } catch { status = 0; }
    if (status >= 200 && status < 300) reached++;
    else if (status === 404 || status === 410) await db.prepare('DELETE FROM push_subscriptions WHERE device_id = ?1').bind(s.device_id).run();
  }
  return { reached, helpers: subs.length };
}

// Sends one alert about one of her devices to every helper phone, and remembers it.
// Returns how many helper phones it reached.
export async function alertHelpers(env, { householdId, deviceId, kind, now = Date.now(), fetchFn = fetch }) {
  if (!(await helperSubs(env.DB, householdId)).length) return 0;
  const { reached } = await pushHelpers(env, householdId, { title: 'Lifehack: check on her phone', body: ALERT_TEXT[kind], tag: 'alert-' + kind }, { fetchFn });
  await env.DB.prepare(`INSERT INTO helper_alerts (device_id, kind, household_id, sent_at) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (device_id, kind) DO UPDATE SET sent_at = excluded.sent_at`).bind(deviceId, kind, householdId, now).run();
  return reached;
}

// The Help button (Phase 3): she taps Help on any screen, and every helper phone with alerts on
// gets "She asked for help on Today." The screen's name is the only detail; it passes through
// Google's push service, so nothing of hers goes with it.
export const HELP_TITLE = 'Lifehack: she asked for help';
export const helpText = (screen) => `She asked for help on ${screen}. Give her a call when you can.`;

// A reminder push to one of her phones failed: tell the helpers, at most once a day per phone.
export async function pushFailed(env, { householdId, deviceId, now = Date.now(), fetchFn = fetch }) {
  const last = await env.DB.prepare("SELECT sent_at FROM helper_alerts WHERE device_id = ?1 AND kind = 'push'").bind(deviceId).first();
  if (last && now - last.sent_at < PUSH_ALERT_EVERY_MS) return 0;
  return alertHelpers(env, { householdId, deviceId, kind: 'push', now, fetchFn });
}

// Every 5 minutes: her phones that synced once, but not in 48 hours, and haven't been
// alerted about since they last synced. Only households with a helper signed up for alerts.
export async function checkStale(env, { now = Date.now(), fetchFn = fetch } = {}) {
  const { results } = await env.DB.prepare(
    `SELECT d.id, d.household_id FROM devices d
     WHERE d.kind = 'owner' AND d.removed_at IS NULL AND d.approved_at IS NOT NULL
       AND d.last_sync_at IS NOT NULL AND d.last_sync_at < ?1
       AND NOT EXISTS (SELECT 1 FROM helper_alerts a WHERE a.device_id = d.id AND a.kind = 'stale' AND a.sent_at >= d.last_sync_at)
       AND EXISTS (SELECT 1 FROM push_subscriptions s JOIN devices h ON h.id = s.device_id
                   WHERE s.household_id = d.household_id AND h.kind = 'helper' AND h.removed_at IS NULL)
     LIMIT 50`).bind(now - STALE_MS).all();
  let alerted = 0;
  for (const d of results) {
    await alertHelpers(env, { householdId: d.household_id, deviceId: d.id, kind: 'stale', now, fetchFn });
    alerted++;
  }
  return alerted;
}
