// Work schedule rules. Her preset schedules (templates, 1 to 10) are her own; on winter
// Fridays Lifehack uses the earliest of them, rather than telling her to stop early.
// templates: [{ id, name, start: 'HH:MM', end: 'HH:MM', days: [0-6] }]  (0 = Sunday; days left
// out on older records means Monday to Friday)
import { weekday, addDays, hhmmToMinutes, minutesToHHMM } from './dates.js';
import { cutoff } from './sunset.js';

// Earliest preset: the one that ends first (ties: starts first).
export function earliestTemplate(templates) {
  return [...templates].sort((a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start))[0] ?? null;
}

export const WEEKDAYS = [1, 2, 3, 4, 5];
export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const workDays = (t) => (Array.isArray(t?.days) ? t.days : WEEKDAYS);

// "Mon–Fri", "Mon, Wed, Fri", "Every day". Runs of 3 or more days read as a range.
export function daysText(days) {
  const order = [0, 1, 2, 3, 4, 5, 6].filter((d) => days.includes(d));
  if (order.length === 7) return 'Every day';
  if (!order.length) return 'No days';
  const runs = [];
  for (const d of order) {
    const last = runs[runs.length - 1];
    if (last && d === last[last.length - 1] + 1) last.push(d); else runs.push([d]); // Sunday first
  }
  return runs.map((r) => (r.length >= 3 ? `${DAY_SHORT[r[0]]}–${DAY_SHORT[r[r.length - 1]]}` : r.map((d) => DAY_SHORT[d]).join(', '))).join(', ');
}

// Which schedule a day uses. A day she changed by hand always wins. Otherwise the week's
// schedule, on the days that schedule works.
// week: { templateId } for that week; overrides: { 'YYYY-MM-DD': templateId | { start, end } }
export function shiftFor(iso, { templates, week, overrides = {}, winterFridays = false }) {
  const wd = weekday(iso);
  const byId = (id) => templates.find((t) => t.id === id) ?? null;
  const o = overrides[iso];
  if (o) {
    const t = typeof o === 'string' ? byId(o) : o;
    if (t) return { ...t, why: 'changed' };
  }
  const t = week?.templateId ? byId(week.templateId) : null;
  if (!t || !workDays(t).includes(wd)) return null;
  if (wd === 5 && winterFridays) return { ...earliestTemplate(templates), why: 'winter' };
  return { ...t, why: 'week' };
}

// Should Lifehack ask about winter Fridays this week? Nothing changes until she taps Yes.
// - Fall: her normal Friday ends after the stop time (sunset minus buffer) -> ask to switch.
// - Spring: her normal Friday ends before the stop time again -> ask to switch back.
// - Deep winter: even the earliest schedule ends after the stop time -> tell her.
export function winterCheck(fridayISO, { templates, week, winterFridays, home, bufferMinutes }) {
  const c = cutoff(fridayISO, { ...home, bufferMinutes });
  const normal = week?.templateId ? templates.find((t) => t.id === week.templateId) : null;
  const earliest = earliestTemplate(templates);
  if (!c || !normal || !earliest || !workDays(normal).includes(5)) return { ask: null, cutoff: c };
  if (!winterFridays && normal.end > c.stopBy && earliest.id !== normal.id) return { ask: 'winter', cutoff: c, earliest, normal };
  if (winterFridays && normal.end <= c.stopBy) return { ask: 'spring', cutoff: c, normal };
  if (earliest.end > c.stopBy && (winterFridays || earliest.id === normal.id)) return { ask: null, tooLate: true, cutoff: c, earliest };
  return { ask: null, cutoff: c };
}

// The evening before a holy day (Fix 11): if that day's work ends after her stop time (sunset
// minus buffer), ask to use her earliest schedule that day. Fridays are left to winter Fridays,
// and a day she already changed by hand is never asked about.
export function holyEveCheck(eveISO, { shift, templates, home, bufferMinutes }) {
  if (!shift || shift.why === 'changed' || weekday(eveISO) === 5 || weekday(eveISO) === 6) return { ask: false };
  const c = cutoff(eveISO, { ...home, bufferMinutes }), earliest = earliestTemplate(templates);
  if (!c || !earliest || shift.end <= c.stopBy) return { ask: false, cutoff: c };
  if (earliest.end >= shift.end) return { ask: false, tooLate: true, cutoff: c };
  return { ask: true, cutoff: c, earliest, tooLate: earliest.end > c.stopBy };
}

// ---------- breaks and lunch ----------
// Starting point until she sets her own (Work → Breaks and lunch). Minutes after start.
export const DEFAULT_BLOCKS = [
  { kind: 'break1', label: 'Break', after: 120, len: 15 },
  { kind: 'lunch', label: 'Lunch', after: 240, len: 30 },
  { kind: 'break2', label: 'Break', after: 390, len: 15 },
];

// Breaks and lunch move every day (Jen, Nov 29): each day she sets keeps its own, so Monday can
// show lunch at 1:00 and Tuesday at 12:20. A day she hasn't set uses the last day before it she
// did set, else her usual ones. dayBreaks: { 'YYYY-MM-DD': blocks }.
export function blocksOn(iso, dayBreaks = {}, usual = DEFAULT_BLOCKS) {
  if (dayBreaks[iso]) return dayBreaks[iso];
  const before = Object.keys(dayBreaks).filter((d) => d < iso).sort().pop();
  return before ? dayBreaks[before] : usual;
}
// A typed clock time for a block: minutes after the shift starts, in 5-minute steps, inside the
// shift. Returns null for a time that isn't one, or is outside the shift.
export function afterAt(shift, hhmm, len = 0) {
  if (!/^\d{1,2}:\d{2}$/.test(hhmm || '')) return null;
  const s = hhmmToMinutes(shift.start), e = hhmmToMinutes(shift.end);
  const at = Math.round(hhmmToMinutes(hhmm) / 5) * 5;
  if (at < s || at + len > e) return null;
  return at - s;
}
// A day's own hours (Change hours): start and end in 5-minute steps, end after start.
export function cleanHours(start, end) {
  const ok = (t) => /^\d{1,2}:\d{2}$/.test(t || '');
  if (!ok(start) || !ok(end)) return { error: 'Type when work starts and ends.' };
  const snap = (t) => minutesToHHMM(Math.round(hhmmToMinutes(t) / 5) * 5);
  const a = snap(start), b = snap(end);
  if (b <= a) return { error: 'The end time needs to be after the start time.' };
  return { start: a, end: b };
}

// Blocks for one shift, with clock times and positions on the bar (percent of the shift).
// Blocks that wouldn't fit inside a short shift are left off.
export function dayBlocks(shift, blocks = DEFAULT_BLOCKS) {
  const s = hhmmToMinutes(shift.start), e = hhmmToMinutes(shift.end), span = e - s;
  if (span <= 0) return [];
  return blocks.filter((b) => b.after >= 0 && b.after + b.len <= span).map((b) => ({
    ...b,
    start: minutesToHHMM(s + b.after),
    end: minutesToHHMM(s + b.after + b.len),
    left: (b.after / span) * 100,
    width: (b.len / span) * 100,
  }));
}

// Where a clock time falls on the shift bar (percent), or null if outside the shift.
export function barPosition(shift, hhmm) {
  const s = hhmmToMinutes(shift.start), e = hhmmToMinutes(shift.end), t = hhmmToMinutes(hhmm);
  return t < s || t > e ? null : ((t - s) / (e - s)) * 100;
}

// Sunday of the week a date is in. Weeks run Sunday to Saturday, at work and on the calendar.
// (Before Dec 2026, work weeks were saved under their Monday; the app reads those as the
// week starting the Sunday before.)
export function weekStart(iso) {
  return addDays(iso, -weekday(iso));
}

// Every 15 minutes from 5:00 am to 11:45 pm, for the time pickers.
export function timeChoices(from = 5 * 60, to = 23 * 60 + 45, step = 15) {
  const out = [];
  for (let m = from; m <= to; m += step) out.push(minutesToHHMM(m));
  return out;
}

// Is this a workday? For time off (Fix 25): a company holiday never is. Otherwise the week's
// schedule when that week is set, or her usual schedule (the one she picked last) when it isn't.
// weeks: { 'YYYY-MM-DD' (Sunday): { templateId } }; holidays: Set or array of dates.
export function isWorkday(iso, { templates, weeks = {}, usualId = null, overrides = {}, holidays = [], winterFridays = false }) {
  const off = holidays instanceof Set ? holidays : new Set(holidays);
  if (off.has(iso) || !templates.length) return false;
  const set = weeks[weekStart(iso)];
  const id = set && templates.some((t) => t.id === set.templateId) ? set.templateId
    : templates.some((t) => t.id === usualId) ? usualId : templates[0].id;
  return !!shiftFor(iso, { templates, week: { templateId: id }, overrides, winterFridays });
}

// Fridays, and holy-day evenings, for the sunset almanac: sunset and her stop time.
// sunsetFor(iso) -> 'HH:MM'; holyEves: [{ name, date }] (the evening before is the eve).
export function almanac(from, count, { sunsetFor, bufferMinutes, holyEves = [] }) {
  const out = [];
  let fri = addDays(from, (5 - weekday(from) + 7) % 7);
  const last = addDays(fri, 7 * (count - 1));
  for (; fri <= last; fri = addDays(fri, 7)) out.push({ date: fri, what: 'Friday' });
  for (const h of holyEves) {
    const eve = addDays(h.date, -1);
    if (eve >= from && eve <= last && weekday(eve) !== 5) out.push({ date: eve, what: `${h.name} begins` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date)).map((r) => {
    const sunset = sunsetFor(r.date);
    return { ...r, sunset, stopBy: sunset ? minutesToHHMM(hhmmToMinutes(sunset) - bufferMinutes) : null };
  });
}
