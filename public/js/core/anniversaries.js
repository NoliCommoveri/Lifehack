// Anniversaries (Birthdays and milestones M2, docs/SPECIAL-DAYS-PLAN.md, Jen, Dec 3). No page code here.
// Like birthdays, each has the year it started, so "25th" is worked out every year, never typed.
//
// anniversaries: { what: one of ANNIV_KINDS or her own words, date: 'YYYY-MM-DD',
//   people: ['me' | personId] (one or two; core/people.js, Jen, Dec 3), remind: { month, week, day, morning } }
// month: a month before, only in a big year (25th, 40th, 50th, 60th). Reminders never name anyone.
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
import { birthdayIn, inDaysText, passedBy } from './birthdays.js';
import { addDays, daysBetween, localToUtc, parseISO, toISO } from './dates.js';

// Each kind, with how its line reads: "25th wedding anniversary".
export const ANNIV_KINDS = [
  { id: 'Wedding', phrase: 'wedding anniversary' },
  { id: 'Baptism', phrase: 'baptism anniversary' },
  { id: 'Retirement', phrase: 'retirement anniversary' },
  { id: 'Started work', phrase: 'work anniversary' },
  { id: 'Moved in', phrase: 'moving-in anniversary' },
];
export const ANNIV_BIG = [25, 40, 50, 60];
export const annivIsBig = (n) => ANNIV_BIG.includes(n);
export const ANNIV_LEADS = [
  { id: 'month', label: 'A month before, for the big ones', days: 30, time: '18:00', bigOnly: true },
  { id: 'week', label: 'A week before', days: 7, time: '18:00' },
  { id: 'day', label: 'The day before', days: 1, time: '18:00' },
  { id: 'morning', label: 'That morning', days: 0, time: '08:00' },
];
export const ANNIV_REMIND = { month: true, week: true, day: true, morning: true };
const annivDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

// 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st.
export function ordinal(n) {
  const t = n % 100, o = n % 10;
  return `${n}${t >= 11 && t <= 13 ? 'th' : o === 1 ? 'st' : o === 2 ? 'nd' : o === 3 ? 'rd' : 'th'}`;
}
export const annivIn = (a, year) => birthdayIn({ date: a.date }, year);
export const annivYears = (a, iso) => Number(iso.slice(0, 4)) - Number(a.date.slice(0, 4));

// "25th wedding anniversary", "3rd anniversary: Moved to Tennessee".
export function annivLabel(a, years) {
  const k = ANNIV_KINDS.find((x) => x.id === a.what);
  return k ? `${ordinal(years)} ${k.phrase}` : a.what ? `${ordinal(years)} anniversary: ${a.what}` : `${ordinal(years)} anniversary`;
}
// Has someone in it passed away by that day? birthdays: [{ data: { personId, died } }] (or, before
// Dec 3, contactId).
export function annivPassed(a, birthdays, iso) {
  return (a.people || []).some((id) => id !== 'me' && (birthdays || []).some((b) => (b.data?.personId === id || b.data?.contactId === id) && passedBy(b.data, iso)));
}
// The line for a year: "25th wedding anniversary", or "would have been 50 years" once one has passed away.
export const annivLine = (a, years, passed) => (passed ? `would have been ${years} year${years === 1 ? '' : 's'}` : annivLabel(a, years));

// Who: "Jen and Mike", "You", "You and Walt". nameOf(contactId) gives a name or ''.
export function annivWho(a, nameOf) {
  const names = (a.people || []).map((id) => (id === 'me' ? 'You' : nameOf(id))).filter(Boolean);
  return names.join(' and ') || 'Someone';
}

// The next one on or after today, from the first year after it started: { date, years, days, big }.
export function nextAnniv(a, today) {
  const y = Number(today.slice(0, 4));
  let date = annivIn(a, y);
  if (date < today || annivYears(a, date) < 1) date = annivIn(a, Math.max(y + 1, Number(a.date.slice(0, 4)) + 1));
  const years = annivYears(a, date);
  return { date, years, days: daysBetween(today, date), big: annivIsBig(years) };
}
// On one day, for the calendar: [{ id, kind: 'anniv', years, big }].
export function annivsOn(list, iso) {
  const y = Number(iso.slice(0, 4)), out = [];
  for (const r of list) if (annivIn(r.data, y) === iso && annivYears(r.data, iso) >= 1) out.push({ id: r.id, kind: 'anniv', years: annivYears(r.data, iso), big: annivIsBig(annivYears(r.data, iso)) });
  return out;
}
export const annivInDays = inDaysText;

// The form: what, who, the day with the year. Returns { anniversary } or { error }.
export function cleanAnniv({ what, people, date, remind }, today) {
  const w = String(what || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (!w) return { error: 'Pick what it is, or type it in your own words.' };
  const ps = [...new Set((people || []).filter(Boolean))].slice(0, 2);
  if (!ps.length) return { error: 'Pick who it’s for, or tap + Someone new and type their name.' };
  if (!annivDay(date)) return { error: 'Pick the day it happened, with the year.' };
  const { y, m, d } = parseISO(date);
  if (toISO(y, m, d) !== date) return { error: 'That day isn’t on the calendar. Check it again.' };
  if (y < 1900) return { error: 'Check the year.' };
  if (date > today) return { error: 'That day hasn’t happened yet. Pick the day it happened.' };
  const r = remind || ANNIV_REMIND;
  return { anniversary: { what: w, people: ps, date, remind: { month: !!r.month, week: !!r.week, day: !!r.day, morning: !!r.morning } } };
}

// Reminder pushes for the next `days`. The text is generic, never a name.
export function annivReminders(list, today, timeZone, now = Date.now(), days = 31) {
  const out = [];
  for (const r of list) {
    const a = r.data, remind = a.remind || ANNIV_REMIND;
    for (const y of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
      const day = annivIn(a, y), years = annivYears(a, day);
      if (years < 1) continue;
      for (const lead of ANNIV_LEADS) {
        if (!remind[lead.id] || (lead.bigOnly && !annivIsBig(years))) continue;
        const fire = addDays(day, -lead.days);
        if (fire < today || fire > addDays(today, days)) continue;
        const at = localToUtc(fire, lead.time, timeZone);
        if (at < now) continue;
        const text = lead.days === 0 ? 'An anniversary today' : lead.days === 1 ? 'An anniversary tomorrow' : lead.days === 7 ? 'An anniversary in a week' : 'A big anniversary in a month';
        out.push({ at, text, tag: `anv-${r.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${fire.replace(/-/g, '')}-${lead.id}` });
      }
    }
  }
  return out;
}
