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
  weight: { thing: 'weigh-in', name: (d) => (d.lb ? `${d.lb} lb on ${mdy(d.date)}` : '') },
  feel: { thing: 'how I feel check-in', name: (d) => (d.date ? mdy(d.date) : '') },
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
  tithe_first: { thing: 'first tithe paid', name: (d) => (d.amount ? '$' + Number(d.amount).toFixed(2) : '') },
  tithe_moves: { thing: 'second tithe move', name: (d) => (d.payday ? 'from the ' + mdy(d.payday) + ' paycheck' : '') },
  tithe_expenses: { thing: 'second tithe expense', name: (d) => (d.amount ? `$${Number(d.amount).toFixed(2)}${d.date ? ' on ' + mdy(d.date) : ''}` : '') },
  cash: { thing: 'cash envelope', name: (d) => d.name },
  cash_moves: { thing: 'envelope line', name: (d) => (d.amount ? `${d.amount > 0 ? '+' : '-'}$${Math.abs(Number(d.amount)).toFixed(2)}${d.date ? ' on ' + mdy(d.date) : ''}` : '') },
  checks: { thing: 'check', name: (d) => (d.amount ? `${d.checkNo ? d.checkNo + ', ' : ''}$${Number(d.amount).toFixed(2)}` : '') },
  settings: { thing: 'settings', name: () => '' },
  grocery_item: { thing: 'grocery item', name: (d) => d.name },
  grocery_store: { thing: 'store', name: (d) => chainName(d.chain) },
  grocery_settings: { thing: 'grocery settings', name: () => '' },
  recipe: { thing: 'recipe', name: (d) => d.title },
  desserts: { thing: 'dessert list', name: () => '' },
  birthdays: { thing: 'birthday', name: (d) => d.name },
  anniversaries: { thing: 'anniversary', name: (d) => d.what },
  bible: { thing: 'Bible study book', name: (d) => d.book },
  study: { thing: 'Bible study entry', name: (d) => d.title || d.course || d.topic || (d.passages || []).map((p) => p.book).join(', ') },
  studyReview: { thing: 'review time', name: (d) => d.title || '' },
  quiz: { thing: 'quiz', name: (d) => (d.kind === 'review' ? 'Refresher review' : d.title ? `${d.title}${d.kind === 'course' ? (d.part?.of > 1 ? `, classes ${d.part.from}–${d.part.to}` : ' course quiz') : `, class ${d.classes?.[0]}`}` : '') },
  speakers: { thing: 'speaker', name: (d) => [d.title, d.first, d.last].filter(Boolean).join(' ') },
  congs: { thing: 'congregation', name: (d) => [d.city, d.state || d.country].filter(Boolean).join(', ') },
  procedures: { thing: 'surgery or procedure', name: (d) => d.what },
  labs: { thing: 'lab report', name: (d) => (d.date ? mdy(d.date) : '') },
  expenses: { thing: 'expense', name: (d) => (d.amount ? `$${Number(d.amount).toFixed(2)}` : '') },
  dessert_deliveries: { thing: 'dessert delivery', name: (d) => (d.date ? mdy(d.date) : '') },
  daynotes: { thing: 'day note', name: (d) => (d.date ? mdy(d.date) : '') },
  cars: { thing: 'car', name: (d) => d.name },
  car_service: { thing: 'car service', name: (d) => [(d.what || []).join(', '), d.on ? mdy(d.on) : ''].filter(Boolean).join(' on ') },
  car_reminders: { thing: 'car reminder', name: (d) => d.what },
  feast_trips: { thing: 'Feast site', name: (d) => [d.year, d.site].filter(Boolean).join(' · ') },
  feast_stays: { thing: 'Feast stay', name: (d) => d.name },
  feast_places: { thing: 'Feast place', name: (d) => d.name },
  feast_friends: { thing: 'friend going to the Feast', name: (d) => d.name || 'a friend' },
  feast_shared: { thing: 'shared Feast cost', name: (d) => d.what },
  feast_backs: { thing: 'Feast payback', name: (d) => (d.amount ? `$${Number(d.amount).toFixed(2)}${d.name ? ' from ' + d.name : ''}` : '') },
  feast_gifts: { thing: 'thing someone paid for at the Feast', name: (d) => d.what },
  feast_plans: { thing: 'Feast day plan', name: (d) => (d.date ? mdy(d.date) : '') },
  feast_journal: { thing: 'Feast journal entry', name: (d) => (d.date ? mdy(d.date) : '') },
  services: { thing: 'Feast service', name: (d) => (d.date ? mdy(d.date) : '') },
  families: { thing: 'family', name: (d) => d.name },
  purchases: { thing: 'big purchase', name: (d) => d.what },
};
// Records that are bookkeeping, not her information: never listed. People (core/people.js) are
// made by a birthday, an anniversary or a contact, which is listed itself.
const QUIET = new Set(['activity', 'problems', 'people']);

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

// What sync set aside on one of her phones (Session 1 step 3), for the helper's Her phones
// screen: [{ table, why: 'too_big' | 'refused' | 'wont_open' }] -> one line per kind.
export function heldLines(list) {
  const counts = new Map();
  for (const h of list || []) { const k = `${h.why}|${h.why === 'wont_open' ? '' : h.table}`; counts.set(k, (counts.get(k) || 0) + 1); }
  return [...counts].map(([k, n]) => {
    const [why, table] = k.split('|');
    if (why === 'wont_open') return n === 1 ? "1 change from another phone that this phone can't open yet." : `${n} changes from other phones that this phone can't open yet.`;
    const thing = (WORDS[table] || { thing: 'record' }).thing;
    const one = `${/^[aeiou]/.test(thing) ? 'An' : 'A'} ${thing}`;
    const many = `${n} ${/s$/.test(thing) ? thing : thing + 's'}`;
    if (why === 'too_big') return n === 1 ? `${one} is too big to sync.` : `${many} are too big to sync.`;
    return n === 1 ? `${one} wasn't taken by the server.` : `${many} weren't taken by the server.`;
  });
}

// Newest first, the last `days` days.
export function recentActivity(entries, now = Date.now(), days = 90) {
  const from = now - days * 24 * 3600 * 1000;
  return entries.map((e) => e.data || e).filter((e) => e.at >= from).sort((a, b) => b.at - a.at);
}
