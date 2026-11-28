// The maintenance answer. Between a deploy and Apply pending on /ops, the code is
// newer than the database, so every API route answers 503 {error: 'maintenance'}
// until the two agree. The app treats that like being offline and tries again later.
//
// "Current" is remembered per database once it's true: a new deploy is a new
// Worker instance, so it can't outlive the migration list it was checked against.
// "Not current" is never remembered, so the first request after Apply pending goes through.
import { schemaIsCurrent } from './migrate.js';

const current = new WeakSet();

export async function schemaReady(db) {
  if (current.has(db)) return true;
  try {
    if (await schemaIsCurrent(db)) { current.add(db); return true; }
  } catch { /* unreachable or no tables yet */ }
  return false;
}
