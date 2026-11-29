// Time off (Fix 25). Hours are kept in hundredths of an hour (whole numbers), so 6.67 hours is 667
// and nothing drifts. Balances are worked out, never stored.
//
// setup = { method: 'yearly' | 'monthly' | 'paycheck', hoursEach, monthDay: 1-28 | -1,
//           startHours, startDate: 'YYYY-MM-DD', fullDayHours (800 unless she says),
//           yearEnd: 'reset' | 'carry', carryMax: hundredths | null,
//           rates: [{ from: 'YYYY-MM-DD', method, monthDay, hoursEach }] }
// rates (Jen, Nov 29): each rate with the day it started, oldest first, so a raise at a work
// anniversary counts from that day and the hours before it keep their old rate. method, monthDay and
// hoursEach above are the rate in effect when she last saved (for what screens show). A setup saved
// before rates existed has none: its one rate starts on startDate.
// used  = [{ id, date, hours, full, groupId, holyDayId?, note? }]  (a day off; planned until it arrives)
import { addDays, daysBetween } from './dates.js';
import { occurrences } from './recurrence.js';
import { paydays } from './pay.js';
import { comingFeast } from './holydays.js';

export const METHODS = [
  { id: 'yearly', label: 'All at once, on Jan 1' },
  { id: 'monthly', label: 'Every month' },
  { id: 'paycheck', label: 'Every paycheck' },
];
export const DEFAULT_SETUP = { method: 'yearly', hoursEach: 8000, monthDay: 1, startHours: 0, startDate: null, fullDayHours: 800, yearEnd: 'reset', carryMax: null };

// '46 hrs', '6.5 hrs', '1 hr', '0 hrs'. Two decimals at most.
export function hrs(h) {
  const n = Math.round(h) / 100;
  const t = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
  return `${t} hr${Math.abs(n) === 1 ? '' : 's'}`;
}
// Typed hours ('6.67', '80') to hundredths, or null.
export function parseHours(text) {
  const s = String(text ?? '').trim();
  if (!/^\d{1,4}(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

// Her rates, oldest first.
export function ratesOf(setup) {
  if (setup?.rates?.length) return [...setup.rates].sort((a, b) => a.from.localeCompare(b.from));
  return [{ from: setup.startDate, method: setup.method, monthDay: setup.monthDay, hoursEach: setup.hoursEach }];
}
// The rate in effect on a day (the first one, for a day before any).
export function rateOn(setup, iso) {
  const list = ratesOf(setup);
  return [...list].reverse().find((r) => r.from <= iso) || list[0];
}
const sameRate = (a, b) => a.method === b.method && a.hoursEach === b.hoursEach && (a.method !== 'monthly' || a.monthDay === b.monthDay);

// Saving the setup. A different rate (how or how much) is kept with the day it starts; one already
// starting that same day is replaced, and a raise she entered ahead of time stays. The count starts again from today only the first time,
// or when she typed a different number for the hours she has now (to match her pay stub). Hours
// before the count started are already in its starting number, so a rate can't start before it.
// form: { method, monthDay, hoursEach, from, nowHours, nowWas, fullDayHours, yearEnd, carryMax }
export function saveSetup(old, f, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.from || '')) return { error: 'Pick the day this rate starts.' };
  const restart = !old?.startDate || f.nowHours !== f.nowWas;
  const startDate = restart ? today : old.startDate, startHours = restart ? f.nowHours : old.startHours;
  if (!restart && f.from < startDate) return { error: `A rate can start on ${startDate.slice(5, 7)}/${startDate.slice(8)}/${startDate.slice(0, 4)} at the earliest, when Lifehack started counting. Fix the hours you have now instead.` };
  const rate = { from: old?.startDate ? f.from : today, method: f.method, monthDay: f.monthDay ?? 1, hoursEach: f.hoursEach };
  let rates = old?.startDate ? ratesOf(old) : [];
  if (!rates.length || !sameRate(rateOn({ rates }, rate.from), rate)) rates = [...rates.filter((r) => r.from !== rate.from), rate].sort((a, b) => a.from.localeCompare(b.from));
  if (rates[0].from > startDate) rates[0] = { ...rates[0], from: startDate };
  const cur = rateOn({ rates }, today);
  return { setup: { method: cur.method, monthDay: cur.monthDay, hoursEach: cur.hoursEach, rates, startDate, startHours, fullDayHours: f.fullDayHours, yearEnd: f.yearEnd, carryMax: f.carryMax }, restart };
}

// The days it builds up, after `from` through `to` (both dates included).
export function accrualDates(setup, pay, from, to) {
  if (!setup || from > to) return [];
  if (setup.method === 'paycheck') return pay ? paydays(pay, from, to) : [];
  if (setup.method === 'monthly') {
    const day = setup.monthDay === -1 ? -1 : Math.min(28, Math.max(1, setup.monthDay || 1));
    return occurrences({ freq: 'monthly', anchor: '2000-01-01', byMonthDay: day }, from, to);
  }
  return occurrences({ freq: 'yearly', anchor: '2000-01-01' }, from, to);
}

// Every change after her starting balance through `to`, in date order, with the running balance.
// rows: { date, kind: 'start' | 'accrual' | 'yearEnd' | 'used', hours (+/-), balance, entry? }
export function ledger(setup, { pay = null, used = [], to }) {
  if (!setup?.startDate) return [];
  const rows = [{ date: setup.startDate, kind: 'start', hours: setup.startHours, balance: setup.startHours }];
  const from = addDays(setup.startDate, 1);
  if (setup.startDate > to) return rows;
  const events = [];
  for (let y = Number(from.slice(0, 4)) + (from.slice(5) === '01-01' ? 0 : 1); y <= Number(to.slice(0, 4)); y++) events.push({ date: `${y}-01-01`, order: 0, kind: 'yearEnd' });
  // Each rate from its own start day until the next one starts.
  const rates = ratesOf(setup);
  rates.forEach((r, i) => {
    const a = from > r.from ? from : r.from, next = rates[i + 1], b = next && addDays(next.from, -1) < to ? addDays(next.from, -1) : to;
    for (const d of accrualDates(r, pay, a, b)) events.push({ date: d, order: 1, kind: 'accrual', hours: r.hoursEach });
  });
  // Days off count from her start day itself (time off logged later that same day), accruals from the next day.
  for (const u of used) if (u.date >= setup.startDate && u.date <= to) events.push({ date: u.date, order: 2, kind: 'used', hours: -u.hours, entry: u });
  events.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  let bal = setup.startHours;
  for (const e of events) {
    if (e.kind === 'yearEnd') {
      // Dec 31: unused time off goes away, or carries over (up to her limit, if she set one).
      const keep = setup.yearEnd === 'carry' ? (setup.carryMax == null ? bal : Math.min(bal, setup.carryMax)) : Math.min(bal, 0);
      if (keep === bal) continue;
      e.hours = keep - bal;
    }
    bal += e.hours;
    rows.push({ ...e, balance: bal });
  }
  return rows;
}

export function balanceOn(setup, opts, iso) {
  const rows = ledger(setup, { ...opts, to: iso });
  return rows.length ? rows[rows.length - 1].balance : 0;
}

// What Work → Time off shows.
// isWorkday(iso) answers from her schedule and company holidays (for a Feast she hasn't planned yet).
export function summary(setup, { pay = null, used = [], today, isWorkday = () => false }) {
  if (!setup?.startDate) return null;
  const opts = { pay, used };
  const now = balanceOn(setup, opts, today);
  const planned = used.filter((u) => u.date > today);
  // Once every planned day has arrived: the balance on the last one (what builds up until then counts).
  const lastPlanned = planned.map((u) => u.date).sort().pop();
  const afterPlanned = lastPlanned ? balanceOn(setup, opts, lastPlanned) : now;
  const f = comingFeast(today);
  let feast = null;
  if (f) {
    const mine = used.filter((u) => u.holyDayId === f.id);
    const groups = new Set(mine.map((u) => u.groupId));
    const entries = used.filter((u) => groups.has(u.groupId));
    const first = entries.length ? entries.map((u) => u.date).sort()[0] : f.start;
    const before = balanceOn(setup, opts, addDays(first, -1));
    let workDays, uses;
    if (entries.length) {
      workDays = entries.length; uses = entries.reduce((s, u) => s + u.hours, 0);
    } else {
      workDays = 0;
      for (let d = f.start; d <= f.end; d = addDays(d, 1)) if (isWorkday(d)) workDays++;
      uses = workDays * setup.fullDayHours;
    }
    feast = { ...f, planned: entries.length > 0, firstDay: first, before, workDays, uses, left: before - uses, short: Math.max(0, uses - before), daysAway: daysBetween(today, f.start) };
  }
  return { now, planned, afterPlanned, feast, needsPay: ratesOf(setup).some((r) => r.method === 'paycheck') && !pay };
}

// Which days of a range use time off. Days she's scheduled off and company holidays start as No.
export function guessDays(first, last, isWorkday) {
  const out = [];
  for (let d = first; d <= last; d = addDays(d, 1)) out.push({ date: d, work: !!isWorkday(d) });
  return out;
}

// "6 work days · 48 hrs" for the Add screen. `someHours` applies to a single day only.
export function planTotal(days, fullDayHours, someHours = null) {
  const n = days.filter((d) => d.work).length;
  const h = someHours != null && days.length === 1 ? (n ? someHours : 0) : n * fullDayHours;
  return { days: n, hours: h, text: `${n} work day${n === 1 ? '' : 's'} · ${hrs(h)}` };
}

// The Feast's days for Add time off → For a holy day, with a day added or taken off either end.
export function feastRange(feast, { before = 0, after = 0 } = {}) {
  return { first: addDays(feast.start, -before), last: addDays(feast.end, after) };
}
