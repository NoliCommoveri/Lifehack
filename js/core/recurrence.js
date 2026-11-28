// One repeat model for everything (Fix 10).
// rule = { freq: 'once'|'daily'|'weekly'|'monthly'|'yearly', interval?: N,
//          anchor: 'YYYY-MM-DD', byDay?: [0-6], byMonthDay?: 1-31 | -1,
//          until?: 'YYYY-MM-DD', count?: N }
// exceptions = [{ date, kind: 'skip' | 'override', overrideRecordId? }]
import { parseISO, toISO, addDays, daysBetween, daysInMonth, weekday, isLeapYear } from './dates.js';

function clampDay(y, m, day) {
  const dim = daysInMonth(y, m);
  if (day === -1) return dim;
  return Math.min(day, dim); // 31st falls on the last day of shorter months
}

// All occurrence dates of the series, ascending, without exceptions applied.
function* raw(rule) {
  const interval = Math.max(1, rule.interval || 1);
  const a = parseISO(rule.anchor);
  switch (rule.freq) {
    case 'once':
      yield rule.anchor;
      return;
    case 'daily':
      for (let i = 0; ; i += interval) yield addDays(rule.anchor, i);
    case 'weekly': {
      const days = (rule.byDay && rule.byDay.length ? [...rule.byDay] : [weekday(rule.anchor)]).sort((x, y) => x - y);
      const weekStart = addDays(rule.anchor, -weekday(rule.anchor)); // Sunday of anchor week
      for (let w = 0; ; w += interval) {
        for (const wd of days) {
          const iso = addDays(weekStart, w * 7 + wd);
          if (iso >= rule.anchor) yield iso;
        }
      }
    }
    case 'monthly': {
      const day = rule.byMonthDay ?? a.d;
      for (let i = 0; ; i += interval) {
        const y = a.y + Math.floor((a.m - 1 + i) / 12), m = ((a.m - 1 + i) % 12) + 1;
        const iso = toISO(y, m, clampDay(y, m, day));
        if (iso >= rule.anchor) yield iso;
      }
    }
    case 'yearly':
      for (let i = 0; ; i += interval) {
        const y = a.y + i;
        // Feb 29 shows on Feb 28 in years without one.
        const d = a.m === 2 && a.d === 29 && !isLeapYear(y) ? 28 : a.d;
        yield toISO(y, a.m, d);
      }
    default:
      throw new Error('Unknown repeat: ' + rule.freq);
  }
}

// Occurrences between from and to (inclusive), exceptions applied.
export function occurrences(rule, from, to, exceptions = []) {
  const skip = new Set(exceptions.filter((e) => e.kind === 'skip' || e.kind === 'override').map((e) => e.date));
  const out = [];
  let n = 0;
  for (const iso of raw(rule)) {
    if (rule.until && iso > rule.until) break;
    if (rule.count && n >= rule.count) break;
    n++;
    if (iso > to) break;
    if (iso >= from && !skip.has(iso)) out.push(iso);
  }
  return out;
}

// The first occurrence strictly after a date (for "next due" and "put the next one on…").
export function nextAfter(rule, iso, exceptions = []) {
  const horizon = addDays(iso, 366 * Math.max(1, rule.interval || 1) + 1);
  const list = occurrences(rule, addDays(iso, 1), horizon, exceptions);
  return list[0] ?? null;
}

export function describe(rule) {
  const n = rule.interval || 1;
  if (rule.freq === 'once') return 'One time';
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[rule.freq];
  return n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`;
}

export { daysBetween };
