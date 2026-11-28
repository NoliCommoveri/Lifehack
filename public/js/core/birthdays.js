// Birthdays (Phase 6). Every birthday has the year they were born, so the age they turn is
// worked out each year, never typed. A Feb 29 birthday shows on Feb 28 in other years (Fix 10).
//
// birthdays: { name, date: 'YYYY-MM-DD' (the day they were born), remind: { week, day, morning }, contactId? }
import { addDays, daysBetween, isLeapYear, localToUtc, parseISO, toISO } from './dates.js';

export const LEADS = [
  { id: 'week', label: 'A week before', days: 7, time: '18:00' },
  { id: 'day', label: 'The day before', days: 1, time: '18:00' },
  { id: 'morning', label: 'That morning', days: 0, time: '08:00' },
];
export const DEFAULT_REMIND = { week: true, day: true, morning: true };

// The birthday in a given year.
export function birthdayIn(b, year) {
  const { m, d } = parseISO(b.date);
  if (m === 2 && d === 29 && !isLeapYear(year)) return `${year}-02-28`;
  return toISO(year, m, d);
}
export const turnsOn = (b, iso) => Number(iso.slice(0, 4)) - Number(b.date.slice(0, 4));

// The next birthday on or after today: { date, turns, days }.
export function nextBirthday(b, today) {
  const y = Number(today.slice(0, 4));
  let date = birthdayIn(b, y);
  if (date < today) date = birthdayIn(b, y + 1);
  return { date, turns: turnsOn(b, date), days: daysBetween(today, date) };
}

// Soonest first; the same day sorts by name.
export function upcoming(list, today) {
  return list.map((r) => ({ ...r, next: nextBirthday(r.data, today) }))
    .sort((a, b) => a.next.days - b.next.days || a.data.name.localeCompare(b.data.name));
}

// Birthdays on one day, for the calendar: [{ id, name, turns }].
export function birthdaysOn(list, iso) {
  const y = Number(iso.slice(0, 4));
  return list.filter((r) => birthdayIn(r.data, y) === iso && turnsOn(r.data, iso) >= 0)
    .map((r) => ({ id: r.id, name: r.data.name, turns: turnsOn(r.data, iso) }));
}

export const turnsText = (n) => (n === 0 ? 'Born today' : `Turns ${n}`);
export const inDaysText = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);

// Name and the day they were born, with the year. Returns { birthday } or { error }.
export function cleanBirthday({ name, date, remind, contactId }, today) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!n) return { error: 'Type their name first.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { error: 'Pick the day they were born, with the year.' };
  const { y, m, d } = parseISO(date);
  if (toISO(y, m, d) !== date) return { error: 'That day isn’t on the calendar. Check it again.' };
  if (y < 1900) return { error: 'Check the year they were born.' };
  if (date > today) return { error: 'That day hasn’t happened yet. Pick the day they were born.' };
  const r = remind || DEFAULT_REMIND;
  return { birthday: { name: n, date, remind: { week: !!r.week, day: !!r.day, morning: !!r.morning }, contactId: contactId || null } };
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
  }
  return out;
}
