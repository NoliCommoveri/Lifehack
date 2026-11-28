// Know when something breaks (Fix 19). Each device reports its app version when it syncs,
// and the Worker remembers which helper alerts it already sent, so Jen gets one push per
// problem, not one every 5 minutes. Times and kinds only.
export default `
ALTER TABLE devices ADD COLUMN app_version TEXT;

CREATE TABLE IF NOT EXISTS helper_alerts (
  device_id TEXT NOT NULL,                 -- her device the alert is about
  kind TEXT NOT NULL,                      -- 'stale' (no sync in 48 hours) | 'push' (a reminder didn't reach it)
  household_id TEXT NOT NULL REFERENCES households(id),
  sent_at INTEGER NOT NULL,
  PRIMARY KEY (device_id, kind)
);
`;
