// Photos and reports (Phase 6): receipt photos and lab reports, each locked on her phone
// before it's sent, are stored in R2 (the lifehack-photos bucket). This table keeps only
// their sizes and times, for the household's storage limit and for /ops. Never names.
export default `
CREATE TABLE IF NOT EXISTS files (
  household_id TEXT NOT NULL REFERENCES households(id),
  id TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (household_id, id)
);
`;
