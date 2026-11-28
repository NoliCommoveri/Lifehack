// The Help button (Phase 3). Each time she taps Help, the Worker pushes the helper phones and
// keeps a row: which screen, when, and how many helper phones it reached. The helper's
// Her phones screen lists the last few; /ops counts them. Screen names and times only.
export default `
CREATE TABLE IF NOT EXISTS help_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  household_id TEXT NOT NULL REFERENCES households(id),
  device_id TEXT NOT NULL,                 -- her device that asked
  screen TEXT NOT NULL,                    -- 'Today', 'Medications' …
  at INTEGER NOT NULL,
  reached INTEGER NOT NULL DEFAULT 0       -- helper phones the push reached
);
CREATE INDEX IF NOT EXISTS help_requests_household ON help_requests (household_id, at);
`;
