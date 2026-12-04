// The ordered migration list that /ops applies (the KennelOS pattern). Adding a
// migration means adding a numbered file beside this one AND a line here.
//
// Rules:
// - They apply by themselves on the first request after a deploy (gate.js). /ops shows them,
//   and its Apply pending re-runs one that failed. Jen never runs SQL (CLAUDE.md rule 1).
// - Her real setup has happened (Nov 2026), so every file here is shipped: forward-only and
//   additive, and a shipped file is never edited, not even a comment in it. Its checksum is
//   how drift is found. A comment that's out of date is corrected in the code that uses the
//   table instead (0001's "only for purging old tombstones": see sync in index.js).
// - Each file's text is the SQL; src/lib/sql.js splits it into statements.
import schema from './0001_schema.js';
import syncUsage from './0002_sync_usage.js';
import reminders from './0003_reminders.js';
import helperAlerts from './0004_helper_alerts.js';
import helpRequests from './0005_help_requests.js';
import files from './0006_files.js';
import groceries from './0007_groceries.js';
import bank from './0008_bank.js';
import books from './0009_books.js';
import products from './0010_products.js';
import helperAsks from './0011_helper_asks.js';
import covers from './0012_covers.js';
import bankAnswers from './0013_bank_answers.js';

export const MIGRATIONS = [
  { id: '0001', name: 'schema', sql: schema },
  { id: '0002', name: 'sync_usage', sql: syncUsage },
  { id: '0003', name: 'reminders', sql: reminders },
  { id: '0004', name: 'helper_alerts', sql: helperAlerts },
  { id: '0005', name: 'help_requests', sql: helpRequests },
  { id: '0006', name: 'files', sql: files },
  { id: '0007', name: 'groceries', sql: groceries },
  { id: '0008', name: 'bank', sql: bank },
  { id: '0009', name: 'books', sql: books },
  { id: '0010', name: 'products', sql: products },
  { id: '0011', name: 'helper_asks', sql: helperAsks },
  { id: '0012', name: 'covers', sql: covers },
  { id: '0013', name: 'bank_answers', sql: bankAnswers },
];
