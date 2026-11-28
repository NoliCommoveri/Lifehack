// Groceries (Phase 7). Shared data the Worker keeps in plain form, never household data:
// each store's weekly deals near a zip code, which stores anyone asked for (no household id),
// and counts for the monthly AI limit and /ops. Her list never reaches the server.
export default `
CREATE TABLE IF NOT EXISTS deals_cache (
  store_key TEXT NOT NULL,          -- chain:zip, like 'foodcity:37363'
  week_start TEXT NOT NULL,         -- the Wednesday the ad week starts (YYYY-MM-DD)
  valid_from TEXT,
  valid_to TEXT,
  fetched_at INTEGER NOT NULL,
  status TEXT NOT NULL,             -- 'ok' | 'empty' | 'failed'
  attempts INTEGER NOT NULL DEFAULT 1,
  items_json TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (store_key, week_start)
);

CREATE TABLE IF NOT EXISTS deals_wanted (
  store_key TEXT PRIMARY KEY,
  last_asked_at INTEGER NOT NULL,
  time_zone TEXT,
  matched INTEGER NOT NULL DEFAULT 0  -- items that matched there last time, for the search order
);

CREATE TABLE IF NOT EXISTS grocery_usage (
  month TEXT PRIMARY KEY,           -- YYYY-MM (UTC)
  ai_searches INTEGER NOT NULL DEFAULT 0,
  ai_tokens_in INTEGER NOT NULL DEFAULT 0,
  ai_tokens_out INTEGER NOT NULL DEFAULT 0,
  ai_cost_cents REAL NOT NULL DEFAULT 0,
  recipe_imports INTEGER NOT NULL DEFAULT 0,
  recipe_failures INTEGER NOT NULL DEFAULT 0,
  ai_error TEXT,                    -- 'credit' (out of credit) | 'other'
  ai_error_at INTEGER
);
`;
