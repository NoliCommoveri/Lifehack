// Reminder pushes (Fix 3). The queue holds only generic text ("Appointment today at 10:30 am")
// and a UTC time; the phone works these out and replaces its list whenever her calendar changes.
export default `
CREATE TABLE IF NOT EXISTS push_subscriptions (
  device_id TEXT PRIMARY KEY REFERENCES devices(id),
  household_id TEXT NOT NULL REFERENCES households(id),
  endpoint TEXT NOT NULL,                  -- the phone's push address (Google's, for Chrome)
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_error_at INTEGER,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS reminder_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id TEXT NOT NULL REFERENCES households(id),
  fire_at INTEGER NOT NULL,                -- UTC ms
  text TEXT NOT NULL,                      -- generic only
  tag TEXT NOT NULL,
  sent_at INTEGER,
  failed INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS reminder_queue_due ON reminder_queue (sent_at, fire_at);
CREATE INDEX IF NOT EXISTS reminder_queue_household ON reminder_queue (household_id, sent_at);

CREATE TABLE IF NOT EXISTS push_config (
  k TEXT PRIMARY KEY,                      -- 'vapid' (the Worker's push key pair), 'lastRun'
  v TEXT NOT NULL
);
`;
