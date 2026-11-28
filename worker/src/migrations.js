// The database builds and updates itself: the Worker applies any migration it hasn't
// applied yet, the first time it runs after a deploy. Ray never runs SQL (CLAUDE.md rule 1).
// Add a new numbered migration for every change; never edit one that has shipped.
// Each entry is a list of single statements (D1 prepares one statement at a time).

export const MIGRATIONS = [
  { version: 1, statements: [
    // Lifehack D1 schema. The Worker can't read any household's records:
    // `ct` is ciphertext from the phone. `hlc` is the edit stamp used to pick the newer edit.
    `CREATE TABLE IF NOT EXISTS households (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL DEFAULT 0,          -- increases with every write; devices pull "everything after my cursor"
  recovery_auth_hash TEXT UNIQUE,          -- SHA-256 of a secret derived from the recovery sheet; finds the household on restore (Fix 1, 16)
  created_at INTEGER NOT NULL
)`,
    `CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id),
  token_hash TEXT NOT NULL UNIQUE,         -- SHA-256 of the device token; the token itself is never stored
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'owner',      -- owner | helper
  public_key TEXT NOT NULL,                -- ECDH P-256, for wrapping the household key to this device
  created_at INTEGER NOT NULL,
  approved_at INTEGER,                     -- null while a paired device waits for her Yes (Fix 2)
  key_available_at INTEGER,                -- helpers get the household key 24 hours after approval
  added_by TEXT,                           -- the device that approved it, or 'setup' / 'recovery'
  last_sync_at INTEGER,
  removed_at INTEGER
)`,
    // The household key, wrapped once per device and once for the recovery sheet (Fix 1).
    `CREATE TABLE IF NOT EXISTS key_wraps (
  household_id TEXT NOT NULL REFERENCES households(id),
  wrapped_for TEXT NOT NULL,               -- a device id, or 'recovery'
  key_version INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (household_id, wrapped_for, key_version)
)`,
    // Short-lived codes for adding a device (Fix 2). Only a hash of the code is kept.
    `CREATE TABLE IF NOT EXISTS pair_invites (
  code_hash TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id),
  kind TEXT NOT NULL,                      -- owner | helper: what the new device will be
  created_by TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_by TEXT                             -- the device that claimed it
)`,
    `CREATE TABLE IF NOT EXISTS records (
  household_id TEXT NOT NULL REFERENCES households(id),
  id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  hlc TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  ct TEXT,                                 -- null for tombstones
  updated_at INTEGER NOT NULL,             -- server time, only for purging old tombstones
  PRIMARY KEY (household_id, id)
)`,
    `CREATE INDEX IF NOT EXISTS records_by_seq ON records (household_id, seq)`,
    // Request counts per device or address, per time window (Fix 21).
    `CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
)`,
  ] },
];

const done = new WeakSet(); // databases already checked by this Worker instance

export async function migrate(db) {
  if (done.has(db)) return;
  await db.prepare('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL)').run();
  const row = await db.prepare('SELECT MAX(version) AS v FROM schema_migrations').first();
  const current = row?.v || 0;
  for (const m of MIGRATIONS) {
    if (m.version <= current) continue;
    // One transaction per migration: either all of it applies, or none of it.
    await db.batch([
      ...m.statements.map((s) => db.prepare(s)),
      db.prepare('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?1, ?2)').bind(m.version, Date.now()),
    ]);
  }
  done.add(db);
}
