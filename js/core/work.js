// Work schedule rules. Her 4 preset schedules (templates) are her own; on winter
// Fridays Lifehack uses the earliest of them, rather than telling her to stop early.
// templates: [{ id, name, start: 'HH:MM', end: 'HH:MM' }]
import { weekday } from './dates.js';
import { cutoff } from './sunset.js';

// Earliest preset: the one that ends first (ties: starts first).
export function earliestTemplate(templates) {
  return [...templates].sort((a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start))[0] ?? null;
}

// Which schedule a weekday uses. A day she changed by hand always wins.
// week: { templateId } for that week; overrides: { 'YYYY-MM-DD': templateId | { start, end } }
export function shiftFor(iso, { templates, week, overrides = {}, winterFridays = false }) {
  const wd = weekday(iso);
  if (wd === 0 || wd === 6) return null;
  const byId = (id) => templates.find((t) => t.id === id) ?? null;
  const o = overrides[iso];
  if (o) return typeof o === 'string' ? { ...byId(o), why: 'changed' } : { ...o, why: 'changed' };
  if (wd === 5 && winterFridays) return { ...earliestTemplate(templates), why: 'winter' };
  return week?.templateId ? { ...byId(week.templateId), why: 'week' } : null;
}

// Should Lifehack ask about winter Fridays this week? Nothing changes until she taps Yes.
// - Fall: her normal Friday ends after the stop time (sunset minus buffer) -> ask to switch.
// - Spring: her normal Friday ends before the stop time again -> ask to switch back.
// - Deep winter: even the earliest schedule ends after the stop time -> tell her.
export function winterCheck(fridayISO, { templates, week, winterFridays, home, bufferMinutes }) {
  const c = cutoff(fridayISO, { ...home, bufferMinutes });
  const normal = week?.templateId ? templates.find((t) => t.id === week.templateId) : null;
  const earliest = earliestTemplate(templates);
  if (!c || !normal || !earliest) return { ask: null, cutoff: c };
  if (!winterFridays && normal.end > c.stopBy && earliest.id !== normal.id) return { ask: 'winter', cutoff: c, earliest, normal };
  if (winterFridays && normal.end <= c.stopBy) return { ask: 'spring', cutoff: c, normal };
  if (earliest.end > c.stopBy && (winterFridays || earliest.id === normal.id)) return { ask: null, tooLate: true, cutoff: c, earliest };
  return { ask: null, cutoff: c };
}
