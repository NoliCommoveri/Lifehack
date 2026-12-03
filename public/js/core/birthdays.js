// Birthdays (Phase 6). Every birthday has the year they were born, so the age they turn is
// worked out each year, never typed. A Feb 29 birthday shows on Feb 28 in other years (Fix 10).
//
// birthdays: { name, date: 'YYYY-MM-DD' (the day they were born), remind: { week, day, morning }, contactId?,
//   died?: 'YYYY-MM-DD' | '' (the day they passed away, Birthdays and milestones M1, Jen, Dec 3),
//   rememberRemind?: { week, day, morning } (for the day they passed; That morning by default) }
// Once someone has passed away, their birthday still comes every year as "Would have been 80",
// and the day they passed comes every year too, as "Remembering Dad · 3 years".
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
import { addDays, daysBetween, isLeapYear, localToUtc, parseISO, toISO } from './dates.js';

export const LEADS = [
  { id: 'week', label: 'A week before', days: 7, time: '18:00' },
  { id: 'day', label: 'The day before', days: 1, time: '18:00' },
  { id: 'morning', label: 'That morning', days: 0, time: '08:00' },
];
export const DEFAULT_REMIND = { week: true, day: true, morning: true };
export const REMEMBER_REMIND = { week: false, day: false, morning: true };
const isBdDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
// Has this person passed away by this day?
export const passedBy = (b, iso) => isBdDay(b?.died) && b.died <= iso;

// The birthday in a given year.
export function birthdayIn(b, year) {
  const { m, d } = parseISO(b.date);
  if (m === 2 && d === 29 && !isLeapYear(year)) return `${year}-02-28`;
  return toISO(year, m, d);
}
// The day they passed, in a given year (Feb 29 shows on Feb 28 too).
export const rememberIn = (b, year) => birthdayIn({ date: b.died }, year);
export const yearsSince = (b, iso) => Number(iso.slice(0, 4)) - Number(b.died.slice(0, 4));
// The age they reached: "Lived to 79".
export function livedTo(b) {
  if (!isBdDay(b?.died) || !isBdDay(b?.date)) return null;
  let a = Number(b.died.slice(0, 4)) - Number(b.date.slice(0, 4));
  if (b.died.slice(5) < b.date.slice(5)) a -= 1;
  return a;
}
// The next day to remember them, on or after today: { date, years, days }, or null.
export function nextRemembering(b, today) {
  if (!passedBy(b, today)) return null;
  const y = Number(today.slice(0, 4));
  let date = rememberIn(b, y);
  if (date < today || yearsSince(b, date) < 1) date = rememberIn(b, y + 1);
  return { date, years: yearsSince(b, date), days: daysBetween(today, date) };
}
export const turnsOn = (b, iso) => Number(iso.slice(0, 4)) - Number(b.date.slice(0, 4));

// The next birthday on or after today: { date, turns, days }.
export function nextBirthday(b, today) {
  const y = Number(today.slice(0, 4));
  let date = birthdayIn(b, y);
  if (date < today) date = birthdayIn(b, y + 1);
  return { date, turns: turnsOn(b, date), days: daysBetween(today, date) };
}

// Soonest first; the same day sorts by name. Each birthday is a line, and so is each day to
// remember someone who passed away: { ...r, kind: 'bday' | 'remember', next: { date, days, turns | years } }.
export function upcoming(list, today) {
  const out = [];
  for (const r of list) {
    out.push({ ...r, kind: 'bday', next: nextBirthday(r.data, today) });
    const m = nextRemembering(r.data, today);
    if (m) out.push({ ...r, kind: 'remember', next: m });
  }
  return out.sort((a, b) => a.next.days - b.next.days || a.data.name.localeCompare(b.data.name) || (a.kind === 'bday' ? -1 : 1));
}

// Birthdays and days to remember on one day, for the calendar:
// [{ id, name, kind: 'bday', turns, passed } | { id, name, kind: 'remember', years }].
export function birthdaysOn(list, iso) {
  const y = Number(iso.slice(0, 4)), out = [];
  for (const r of list) {
    if (birthdayIn(r.data, y) === iso && turnsOn(r.data, iso) >= 0) out.push({ id: r.id, name: r.data.name, kind: 'bday', turns: turnsOn(r.data, iso), passed: passedBy(r.data, iso) });
    if (isBdDay(r.data.died) && rememberIn(r.data, y) === iso && yearsSince(r.data, iso) >= 1) out.push({ id: r.id, name: r.data.name, kind: 'remember', years: yearsSince(r.data, iso) });
  }
  return out;
}

export const turnsText = (n, passed = false) => (passed ? `Would have been ${n}` : n === 0 ? 'Born today' : `Turns ${n}`);
export const yearsText = (n) => `${n} year${n === 1 ? '' : 's'}`;
export const inDaysText = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);

// Name and the day they were born, with the year, and the day they passed away if she adds it.
// Returns { birthday } or { error }.
export function cleanBirthday({ name, date, remind, contactId, died, rememberRemind }, today) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!n) return { error: 'Type their name first.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { error: 'Pick the day they were born, with the year.' };
  const { y, m, d } = parseISO(date);
  if (toISO(y, m, d) !== date) return { error: 'That day isn’t on the calendar. Check it again.' };
  if (y < 1900) return { error: 'Check the year they were born.' };
  if (date > today) return { error: 'That day hasn’t happened yet. Pick the day they were born.' };
  let gone = '';
  if (died) {
    if (!isBdDay(died)) return { error: 'Pick the day they passed away, with the year.' };
    const x = parseISO(died);
    if (toISO(x.y, x.m, x.d) !== died) return { error: 'That day isn’t on the calendar. Check it again.' };
    if (died < date) return { error: 'The day they passed away is before their birthday. Check it again.' };
    if (died > today) return { error: 'The day they passed away hasn’t happened yet. Check it again.' };
    gone = died;
  }
  const r = remind || DEFAULT_REMIND, rr = rememberRemind || REMEMBER_REMIND;
  const birthday = { name: n, date, remind: { week: !!r.week, day: !!r.day, morning: !!r.morning }, contactId: contactId || null };
  if (gone) Object.assign(birthday, { died: gone, rememberRemind: { week: !!rr.week, day: !!rr.day, morning: !!rr.morning } });
  return { birthday };
}

// Reminder pushes (Fix 3) for the next `days`. The text is generic, never the name.
export function birthdayReminders(list, today, timeZone, now = Date.now(), days = 30) {
  const out = [];
  for (const r of list) {
    const b = r.data, remind = b.remind || DEFAULT_REMIND;
    for (const y of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
      const day = birthdayIn(b, y);
      if (turnsOn(b, day) < 1) continue;
      for (const lead of LEADS) {
        if (!remind[lead.id]) continue;
        const fire = addDays(day, -lead.days);
        if (fire < today || fire > addDays(today, days)) continue;
        const at = localToUtc(fire, lead.time, timeZone);
        if (at < now) continue;
        const text = lead.days === 0 ? 'A birthday today' : lead.days === 1 ? 'A birthday tomorrow' : 'A birthday in a week';
        out.push({ at, text, tag: `bday-${r.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${fire.replace(/-/g, '')}-${lead.id}` });
      }
    }
    // The day they passed away, every year (That morning by default, Jen, Dec 3).
    if (!isBdDay(b.died)) continue;
    const rr = b.rememberRemind || REMEMBER_REMIND;
    for (const y of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
      const day = rememberIn(b, y);
      if (yearsSince(b, day) < 1) continue;
      for (const lead of LEADS) {
        if (!rr[lead.id]) continue;
        const fire = addDays(day, -lead.days);
        if (fire < today || fire > addDays(today, days)) continue;
        const at = localToUtc(fire, lead.time, timeZone);
        if (at < now) continue;
        const text = lead.days === 0 ? 'A day to remember today' : lead.days === 1 ? 'A day to remember tomorrow' : 'A day to remember in a week';
        out.push({ at, text, tag: `rmb-${r.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${fire.replace(/-/g, '')}-${lead.id}` });
      }
    }
  }
  return out;
}
