// Data use (Fix 4): how much sync sends and receives each month, across every household.
// Counts and sizes only, for /ops, so Jen can check the "under 2 MB a month" estimate.
export default `
CREATE TABLE IF NOT EXISTS sync_usage (
  month TEXT PRIMARY KEY,                  -- 'YYYY-MM', UTC
  syncs INTEGER NOT NULL DEFAULT 0,
  bytes_in INTEGER NOT NULL DEFAULT 0,     -- what phones sent (request bodies)
  bytes_out INTEGER NOT NULL DEFAULT 0     -- what the Worker sent back (response bodies, before compression)
);
`;
