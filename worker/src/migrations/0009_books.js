// My Collection's book lookup (session 5). Shared data the Worker keeps in plain form, never
// household data: what Open Library or Google Books said about an ISBN, kept 30 days (books
// don't change), with no record of who asked. And counts for /ops.
export default `
CREATE TABLE IF NOT EXISTS book_cache (
  isbn TEXT PRIMARY KEY,            -- ISBN-13
  found INTEGER NOT NULL,           -- 1: found; 0: neither site knew it
  book_json TEXT NOT NULL DEFAULT '{}',
  cover TEXT NOT NULL DEFAULT '',   -- the cover as base64 (a small JPEG or PNG), or ''
  fetched_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS book_usage (
  month TEXT PRIMARY KEY,           -- YYYY-MM (UTC)
  lookups INTEGER NOT NULL DEFAULT 0,
  not_found INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0
);
`;
