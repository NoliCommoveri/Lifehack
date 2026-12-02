// Find covers for books and games too (Jen, Dec 2: "she isn't scanning any barcodes, do it like
// the movies"). Counts for /ops by kind (movie, book, boardgame, videogame), never which titles,
// and the video game site's sign-in token, which lasts about two months and is asked for again
// when it runs out. Shared data, never household data.
export default `
CREATE TABLE IF NOT EXISTS cover_usage (
  month TEXT NOT NULL,              -- YYYY-MM (UTC)
  kind TEXT NOT NULL,               -- movie, book, boardgame or videogame
  lookups INTEGER NOT NULL DEFAULT 0,
  found INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  busy INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (month, kind)
);

CREATE TABLE IF NOT EXISTS api_tokens (
  name TEXT PRIMARY KEY,            -- igdb
  token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
`;
