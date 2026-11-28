// The ordered migration list that /ops applies (the KennelOS pattern). Adding a
// migration means adding a numbered file beside this one AND a line here.
//
// Rules:
// - They apply by themselves on the first request after a deploy (gate.js). /ops shows them,
//   and its Apply pending re-runs one that failed. Jen never runs SQL (CLAUDE.md rule 1).
// - Until her real setup, 0001 may still be edited (it then reads as drifted on a
//   database that already has it). From her real setup on, forward-only and
//   additive, and a shipped file is never edited: its checksum is how drift is found.
// - Each file's text is the SQL; src/lib/sql.js splits it into statements.
import schema from './0001_schema.js';
import syncUsage from './0002_sync_usage.js';
import reminders from './0003_reminders.js';
import helperAlerts from './0004_helper_alerts.js';
import helpRequests from './0005_help_requests.js';
import files from './0006_files.js';
import groceries from './0007_groceries.js';

export const MIGRATIONS = [
  { id: '0001', name: 'schema', sql: schema },
  { id: '0002', name: 'sync_usage', sql: syncUsage },
  { id: '0003', name: 'reminders', sql: reminders },
  { id: '0004', name: 'helper_alerts', sql: helperAlerts },
  { id: '0005', name: 'help_requests', sql: helpRequests },
  { id: '0006', name: 'files', sql: files },
  { id: '0007', name: 'groceries', sql: groceries },
];
