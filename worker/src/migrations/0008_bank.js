// Bank and card balances (Phase 9, docs/BANK-BALANCES-PLAN.md). One connection to SimpleFIN
// Bridge per household, and the latest snapshot of her balances locked for each of her own
// phones. Helper phones get none. The Worker can read only the connection's access address,
// locked with the BANK_KEY secret; it can't open a snapshot once it's locked.
export default `
CREATE TABLE IF NOT EXISTS bank_connections (
  household_id TEXT PRIMARY KEY REFERENCES households(id),
  provider TEXT NOT NULL DEFAULT 'simplefin',
  access_ct TEXT NOT NULL,          -- the access address, AES-GCM with BANK_KEY
  time_zone TEXT NOT NULL,          -- her time zone, for checking at about 6 am, 11 am, 4 pm and 9 pm
  minute INTEGER NOT NULL DEFAULT 0,-- a random minute in the hour, so checks don't all land at :00
  created_at INTEGER NOT NULL,
  next_check_at INTEGER NOT NULL,
  last_check_at INTEGER,
  last_ok_at INTEGER,
  check_day TEXT,                   -- YYYY-MM-DD (UTC) the counts below are for
  checks_today INTEGER NOT NULL DEFAULT 0,
  fails_today INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new', -- new | ok | warning | failed | renew | disabled | nokey
  alerted_at INTEGER                -- the last helper alert about it
);

CREATE TABLE IF NOT EXISTS bank_snapshots (
  household_id TEXT NOT NULL REFERENCES households(id),
  device_id TEXT NOT NULL,          -- one of her own phones: only it can open this copy
  fetched_at INTEGER NOT NULL,
  data TEXT NOT NULL,               -- JSON { epk, iv, ct }, locked to that phone's public key
  PRIMARY KEY (household_id, device_id)
);
`;
