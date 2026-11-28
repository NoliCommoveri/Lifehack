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
