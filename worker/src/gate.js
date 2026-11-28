// The maintenance answer, with migrations applied by themselves. Ported from KennelPort
// (worker/src/gate.js), which started from KennelOS and added auto-apply.
//
// When the code is newer than the database, the first request that asks applies every
// pending migration, with the same all-or-nothing runner as Apply pending on /ops
// (migrate.js applyPending), then checks again. The API answers 503 maintenance only
// while that runs, or if it fails: then Ray is needed, and /ops shows what failed and
// still has Apply pending. A drifted migration is never touched by this: it stays
// "not current" until someone looks. (An orphaned one is fine, as in KennelOS: the
// schema only adds, so an older build runs on a newer schema.)
//
// Two Worker instances may try at once. Each migration lands in one batch with its
// _migrations row, so the second batch fails whole on that row's primary key and
// nothing is applied twice; whichever lost just reads the status again.
//
// "Current" is remembered per database once it's true: a new deploy is a new instance,
// so it can't outlive the migration list it was checked against. "Not current" is never
// remembered, so the first request after a fix goes straight through. A failed attempt
// isn't retried by this instance for RETRY_MS, so a broken migration doesn't run on
// every request.
import { schemaIsCurrent, migrationStatus, applyPending } from './migrate.js';

export const RETRY_MS = 60 * 1000;

const current = new WeakSet();
const running = new WeakMap();
const failedAt = new WeakMap();

async function applyIfPending(db) {
  const rows = await migrationStatus(db);
  if (!rows.some((r) => r.state === 'pending')) return;
  const { log, halted } = await applyPending(db);
  for (const l of log) {
    if (l.ok) console.log(`migration ${l.id} ${l.name}: applied by itself (${l.statements} statements)`);
    else console.error(`migration ${l.id} ${l.name}: failed when applied by itself: ${l.error}`);
  }
  if (halted) failedAt.set(db, Date.now());
}

export async function schemaReady(db) {
  if (current.has(db)) return true;
  try {
    if (await schemaIsCurrent(db)) { current.add(db); return true; }
    if (Date.now() - (failedAt.get(db) || 0) < RETRY_MS) return false;
    if (!running.has(db)) running.set(db, applyIfPending(db).finally(() => running.delete(db)));
    await running.get(db);
    if (await schemaIsCurrent(db)) { current.add(db); return true; }
  } catch (err) {
    console.error(`migrations: ${err?.message ?? err}`);
    failedAt.set(db, Date.now());
  }
  return false;
}
