-- Lifehack D1 schema. The Worker can't read any household's records:
-- `ct` is ciphertext from the phone. `hlc` is the edit stamp used to pick the newer edit.
CREATE TABLE IF NOT EXISTS households (
  id TEXT PRIMARY KEY,
  seq INTEGER NOT NULL DEFAULT 0,          -- increases with every write; devices pull "everything after my cursor"
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL REFERENCES households(id),
  token_hash TEXT NOT NULL UNIQUE,         -- SHA-256 of the device token; the token itself is never stored
  name TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'owner',      -- owner | helper
  public_key TEXT NOT NULL,                -- ECDH P-256, for wrapping the household key to this device
  created_at INTEGER NOT NULL,
  last_sync_at INTEGER,
  removed_at INTEGER
);

-- The household key, wrapped once per device and once for the recovery sheet (Fix 1).
CREATE TABLE IF NOT EXISTS key_wraps (
  household_id TEXT NOT NULL REFERENCES households(id),
  wrapped_for TEXT NOT NULL,               -- a device id, or 'recovery'
  key_version INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (household_id, wrapped_for, key_version)
);

CREATE TABLE IF NOT EXISTS records (
  household_id TEXT NOT NULL REFERENCES households(id),
  id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  hlc TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  ct TEXT,                                 -- null for tombstones
  updated_at INTEGER NOT NULL,             -- server time, only for purging old tombstones
  PRIMARY KEY (household_id, id)
);
CREATE INDEX IF NOT EXISTS records_by_seq ON records (household_id, seq);
