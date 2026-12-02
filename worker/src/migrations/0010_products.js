// My Collection's movie and game lookup (Jen, Dec 2). Shared data the Worker keeps in plain form,
// never household data: what the barcode site and TMDB said about a barcode, with no record of
// who asked (found: a year; not found: 30 days). And counts for /ops.
export default `
CREATE TABLE IF NOT EXISTS product_cache (
  code TEXT PRIMARY KEY,            -- UPC (12 digits) or EAN (8 or 13)
  found INTEGER NOT NULL,           -- 1: found; 0: the barcode site didn't know it
  kind TEXT NOT NULL DEFAULT '',    -- movie, game or other
  item_json TEXT NOT NULL DEFAULT '{}',
  cover TEXT NOT NULL DEFAULT '',   -- the cover or box picture as base64, or ''
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS product_usage (
  month TEXT PRIMARY KEY,           -- YYYY-MM (UTC)
  lookups INTEGER NOT NULL DEFAULT 0,
  not_found INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  busy INTEGER NOT NULL DEFAULT 0,  -- the free barcode site's daily limit was reached
  movies INTEGER NOT NULL DEFAULT 0 -- movies filled in from TMDB
);
`;
