// The activity list (Fix 7): every change made from a helper's phone, in words, so she can
// see in Settings → Activity what Jen changed. Viewing isn't logged (it can't be, reliably),
// only changes. Each entry is its own encrypted record (table 'activity'), written by the
// helper's phone as it saves, and synced like everything else.
//
// An entry: { at (ms), by (the helper's first name), what, table, recordId }
import { mdy } from './dates.js';
import { chainName } from './grocery.js';

// What each kind of record is called, and the name to show for it.
const WORDS = {
  events: { thing: 'calendar item', name: (d) => d.title },
  contacts: { thing: 'contact', name: (d) => d.name },
  meds: { thing: 'medicine', name: (d) => d.name },
  sugar: { thing: 'blood sugar reading', name: (d) => (d.value ? `${d.value} on ${mdy(d.date)}` : '') },
  health: { thing: 'health setup', name: () => '' },
  work: { thing: 'work schedules', name: () => '' },
  work_weeks: { thing: "week's schedule", name: (d) => (d.date ? mdy(d.date) : '') },
  work_days: { thing: 'changed work day', name: (d) => (d.date ? mdy(d.date) : '') },
  pto: { thing: 'time off setup', name: () => '' },
  pto_used: { thing: 'time off', name: (d) => (d.date ? mdy(d.date) : '') },
  company_holidays: { thing: 'company holiday', name: (d) => d.name },
  bills: { thing: 'bill', name: (d) => d.name },
  accounts: { thing: 'card', name: (d) => d.name },
  paychecks: { thing: 'paycheck', name: (d) => (d.payday ? mdy(d.payday) : '') },
  tithe_setup: { thing: 'tithe starting amounts', name: () => '' },
  holy_plan: { thing: 'holy day plan', name: (d) => (d.year ? `${d.year - 1}–${String(d.year).slice(2)}` : '') },
  tithe_expenses: { thing: 'second tithe expense', name: (d) => (d.amount ? `$${Number(d.amount).toFixed(2)}${d.date ? ' on ' + mdy(d.date) : ''}` : '') },
  settings: { thing: 'settings', name: () => '' },
  grocery_item: { thing: 'grocery item', name: (d) => d.name },
  grocery_store: { thing: 'store', name: (d) => chainName(d.chain) },
  grocery_settings: { thing: 'grocery settings', name: () => '' },
  recipe: { thing: 'recipe', name: (d) => d.title },
  desserts: { thing: 'dessert list', name: () => '' },
};
// Records that are bookkeeping, not her information: never listed.
const QUIET = new Set(['activity', 'problems']);

export const isLogged = (table) => !QUIET.has(table);

// "Added the calendar item “Dr. Patel checkup”", "Changed the work schedules", "Deleted the medicine “Fish oil”"
export function describe(table, { data, before, deleted }) {
  const w = WORDS[table] || { thing: 'record', name: () => '' };
  const verb = deleted ? 'Deleted' : before ? 'Changed' : 'Added';
  const src = (deleted ? before : data) || before || {};
  let name = '';
  try { name = String(w.name(src) || '').trim().slice(0, 60); } catch { /* no name */ }
  return `${verb} the ${w.thing}${name ? ` “${name}”` : ''}`;
}

// Saving the same thing again within a few minutes updates the last entry instead of adding
// another ("Changed the work schedules" once, not once per tap).
export const MERGE_MS = 5 * 60 * 1000;
export function mergeInto(last, entry) {
  if (!last || last.recordId !== entry.recordId || last.by !== entry.by || entry.at - last.at > MERGE_MS) return null;
  const added = /^Added/.test(last.what);
  if (/^Deleted/.test(entry.what)) return added ? { drop: true } : { ...entry };
  return { ...entry, what: added ? entry.what.replace(/^Changed/, 'Added') : entry.what };
}

// Newest first, the last `days` days.
export function recentActivity(entries, now = Date.now(), days = 90) {
  const from = now - days * 24 * 3600 * 1000;
  return entries.map((e) => e.data || e).filter((e) => e.at >= from).sort((a, b) => b.at - a.at);
}
