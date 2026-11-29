// Pay schedule (her setup): how often she's paid, which day, and her last paycheck.
// Paydays are worked out from these; she never types future dates.
//
// schedule = {
//   frequency: 'weekly' | 'biweekly' | 'semimonthly' | 'monthly',
//   lastPaid: 'YYYY-MM-DD',          // weekly / every 2 weeks: her last paycheck (sets the day and the rhythm)
//   days: [1, 15] | [15, -1],         // twice a month: the two days (-1 = last day of the month)
//   day: 1-31 | -1,                   // monthly: the day
//   weekend: 'before' | 'after' | 'same'  // twice a month / monthly: if it lands on a weekend
// }
import { addDays, weekday, parseISO, toISO, daysInMonth } from './dates.js';
import { occurrences } from './recurrence.js';

export const FREQUENCIES = [
  { id: 'weekly', label: 'Every week' },
  { id: 'biweekly', label: 'Every 2 weeks' },
  { id: 'semimonthly', label: 'Twice a month' },
  { id: 'monthly', label: 'Once a month' },
];

function shiftWeekend(iso, rule) {
  const wd = weekday(iso);
  if (rule === 'same' || (wd !== 0 && wd !== 6)) return iso;
  if (rule === 'after') return addDays(iso, wd === 6 ? 2 : 1);
  return addDays(iso, wd === 6 ? -1 : -2); // Friday before
}

function monthDay(y, m, day) {
  const dim = daysInMonth(y, m);
  return toISO(y, m, day === -1 ? dim : Math.min(day, dim));
}

// All paydays from `from` to `to`, inclusive, in order.
export function paydays(s, from, to) {
  if (s.frequency === 'weekly' || s.frequency === 'biweekly') {
    if (!s.lastPaid) return [];
    // Run the series from far enough back that `from` is covered.
    const step = s.frequency === 'weekly' ? 7 : 14;
    let anchor = s.lastPaid;
    while (anchor > from) anchor = addDays(anchor, -step);
    return occurrences({ freq: 'weekly', interval: step / 7, anchor }, from, to);
  }
  const days = s.frequency === 'semimonthly' ? (s.days || [1, 15]) : [s.day ?? 1];
  const out = [];
  const a = parseISO(addDays(from, -7)), b = parseISO(addDays(to, 7));
  for (let y = a.y, m = a.m; y < b.y || (y === b.y && m <= b.m); m === 12 ? (y++, m = 1) : m++) {
    for (const d of days) out.push(shiftWeekend(monthDay(y, m, d), s.weekend || 'before'));
  }
  return [...new Set(out)].filter((d) => d >= from && d <= to).sort();
}

// The next payday after today (a payday today counts as today's, so the next one is later).
export function nextPayday(s, today) {
  return paydays(s, addDays(today, 1), addDays(today, 70))[0] ?? null;
}

// The most recent payday on or before today.
export function lastPayday(s, today) {
  const list = paydays(s, addDays(today, -70), today);
  return list[list.length - 1] ?? null;
}

// Plain words for Settings: "Every 2 weeks on Friday".
export function describePay(s) {
  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const ord = (d) => (d === -1 ? 'last day' : d + (['th', 'st', 'nd', 'rd'][(d % 100 > 10 && d % 100 < 14) ? 0 : d % 10] || 'th'));
  if (s.frequency === 'weekly') return `Every week on ${DOW[weekday(s.lastPaid)]}`;
  if (s.frequency === 'biweekly') return `Every 2 weeks on ${DOW[weekday(s.lastPaid)]}`;
  if (s.frequency === 'semimonthly') return `Twice a month, on the ${ord(s.days[0])} and the ${ord(s.days[1])}`;
  return `Once a month, on the ${ord(s.day)}`;
}

// ---- where the paycheck goes (Phase 4) ----
// Her paycheck can land in more than one account, on different days before payday:
//   schedule.deposits = [{ id, name, daysBefore (0-5), fixed: dollars | null }]
// Exactly one gets "what's left" (fixed: null); the others get the same amount every paycheck.
// No deposits set up means one account, on payday, that gets it all.
// Payday itself stays the stated day: time off and the paycheck's tithes go by it.
export const MAX_DEPOSITS = 3;
export const DEFAULT_DEPOSIT = { id: 'main', name: 'My account', daysBefore: 0, fixed: null };
export function depositsOf(s) {
  return s?.deposits?.length ? s.deposits : [DEFAULT_DEPOSIT];
}
export const restDeposit = (s) => depositsOf(s).find((d) => d.fixed == null) || depositsOf(s)[0];
// The account a bill is paid from: the one it picked, or the "what's left" one.
export const depositFor = (s, accountId) => depositsOf(s).find((d) => d.id === accountId) || restDeposit(s);

// Cleans the "Where it goes" part of the form. Returns { deposits } or { error }.
export function cleanDeposits(list) {
  if (!list?.length) return { deposits: [] };
  const out = [];
  for (const [i, d] of list.slice(0, MAX_DEPOSITS).entries()) {
    const name = String(d.name || '').trim().slice(0, 40) || `Account ${i + 1}`; // a bank's own name can be long
    const daysBefore = Math.max(0, Math.min(5, Math.round(Number(d.daysBefore) || 0)));
    let fixed = null;
    if (d.fixed != null) {
      fixed = Math.round(Number(String(d.fixed).replace(/[$,\s]/g, '')) * 100) / 100;
      if (!(fixed > 0 && fixed < 100000)) return { error: `Type how much goes to ${name} each paycheck.` };
    }
    out.push({ id: d.id || `acct${i + 1}`, name, daysBefore, fixed, ...(d.acct ? { acct: d.acct } : {}) });
  }
  if (new Set(out.map((d) => d.name.toLowerCase())).size !== out.length) return { error: 'Give each account its own name.' };
  const rest = out.filter((d) => d.fixed == null).length;
  if (rest !== 1) return { error: rest ? 'Only one account can get what’s left.' : 'Pick the account that gets what’s left.' };
  return { deposits: out.length === 1 && out[0].daysBefore === 0 ? [] : out };
}

// The day an account gets its money for a payday.
export const depositDay = (payday, d) => addDays(payday, -(d.daysBefore || 0));

// An account's money: the last arrival on or before today, and the next one after today.
// Its "until" window runs from today to the day before the next one.
export function arrivals(s, d, today) {
  const list = paydays(s, addDays(today, -70), addDays(today, 70 + (d.daysBefore || 0)))
    .map((p) => ({ payday: p, day: depositDay(p, d) }));
  const last = [...list].reverse().find((a) => a.day <= today) || null;
  const next = list.find((a) => a.day > today) || null;
  return { last, next };
}

// Deposits that should have come by today and aren't marked yet, for the "It came" prompts.
// paychecks: { [payday]: { deposits: { [id]: { amount, on } } } }. Only the last 6 days ask,
// and never about money from before she set up where it goes (s.since).
export function depositsToMark(s, today, paychecks = {}) {
  const out = [];
  for (const p of paydays(s, addDays(today, -6), addDays(today, 6))) {
    for (const d of depositsOf(s)) {
      const day = depositDay(p, d);
      if (day > today || day < addDays(today, -6) || (s.since && day < s.since)) continue;
      if (paychecks[p]?.deposits?.[d.id]) continue;
      out.push({ payday: p, deposit: d, day });
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || a.deposit.daysBefore - b.deposit.daysBefore);
}

// A paycheck is complete when every account's deposit is marked. Its take-home is their sum.
export function paycheckTotal(s, pc) {
  const deps = depositsOf(s), got = pc?.deposits || {};
  const total = Math.round(deps.reduce((t, d) => t + (got[d.id]?.amount || 0), 0) * 100) / 100;
  return { total, complete: deps.every((d) => got[d.id]), waiting: deps.filter((d) => !got[d.id]) };
}

// The paycheck the Tithes calculator shows (Jen, Nov 29): the latest payday whose first money
// is in by today (an account paid 2 days early counts from that day). Null before any.
export function latestPayday(s, today) {
  const first = (p) => depositsOf(s).reduce((m, d) => { const x = depositDay(p, d); return x < m ? x : m; }, p);
  return paydays(s, addDays(today, -40), addDays(today, 6)).filter((p) => first(p) <= today).pop() || null;
}

// "2 days before payday"
export const daysBeforeText = (n) => (n ? `${n} day${n === 1 ? '' : 's'} before payday` : 'On payday');
