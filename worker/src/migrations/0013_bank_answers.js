// What SimpleFIN's last answer held, as counts and codes only (Jen, Dec 4: her accounts were
// flagged, then vanished, and nobody could see what SimpleFIN had sent). /ops shows these.
// kept_accounts is how many accounts the last answer Lifehack kept had: an answer with none,
// after one that had some, is treated as a failed check and her last balances stay.
export default `
ALTER TABLE bank_connections ADD COLUMN last_accounts INTEGER;   -- accounts in the last answer, kept or not
ALTER TABLE bank_connections ADD COLUMN kept_accounts INTEGER;   -- accounts in the last answer that was kept
ALTER TABLE bank_connections ADD COLUMN last_codes TEXT;         -- SimpleFIN's error codes in the last answer, like "act.failed ×2"
`;
