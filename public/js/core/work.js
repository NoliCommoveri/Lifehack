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
  const order = [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d));
  if (order.length === 7) return 'Every day';
  if (!order.length) return 'No days';
  const pos = (d) => (d + 6) % 7; // Monday first
  const runs = [];
  for (const d of order) {
    const last = runs[runs.length - 1];
    if (last && pos(d) === pos(last[last.length - 1]) + 1) last.push(d); else runs.push([d]);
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

// ---------- breaks and lunch ----------
// Starting point until she sets her own (Work → Breaks and lunch). Minutes after start.
export const DEFAULT_BLOCKS = [
  { kind: 'break1', label: 'Break', after: 120, len: 15 },
  { kind: 'lunch', label: 'Lunch', after: 240, len: 30 },
  { kind: 'break2', label: 'Break', after: 390, len: 15 },
];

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

// Monday of the week a date is in (weeks run Monday to Sunday at work).
export function weekStart(iso) {
  return addDays(iso, -((weekday(iso) + 6) % 7));
}

// Every 15 minutes from 5:00 am to 11:45 pm, for the time pickers.
export function timeChoices(from = 5 * 60, to = 23 * 60 + 45, step = 15) {
  const out = [];
  for (let m = from; m <= to; m += step) out.push(minutesToHHMM(m));
  return out;
}
