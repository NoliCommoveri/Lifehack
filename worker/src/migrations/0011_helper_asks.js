// A helper asks from her own phone (Jen, Dec 2): Jen's phone makes a request and texts Mom a
// link; Mom taps it and taps Accept. Until then the request belongs to no household. The link
// carries a code (its hash is kept here) and a fingerprint of the helper phone's key, which
// Mom's phone checks before it locks anything for it. And no more 24-hour wait for helpers
// (Jen, Dec 2): a helper approved before now can open Lifehack right away.
export default `
CREATE TABLE IF NOT EXISTS helper_asks (
  code_hash TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,  -- the helper phone's login, used once she accepts
  device_id TEXT NOT NULL,          -- the id the phone gets once she accepts
  name TEXT NOT NULL,               -- "Jen's phone"
  public_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  answer TEXT                       -- NULL: waiting; 'yes' or 'no'
);
UPDATE devices SET key_available_at = approved_at
  WHERE kind = 'helper' AND approved_at IS NOT NULL AND key_available_at > approved_at;
`;
