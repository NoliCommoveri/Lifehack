// Weight (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md): her weigh-ins, a line graph over
// 1, 3, 6 or 12 months, the change across it, and an optional goal weight.
//
// A weigh-in (table 'weight', indexed by date): { date, lb (one decimal), note }
// Her goal is in the health setup record ('health-setup'): goalLb (a number, or null).
// The prototype builds this file in, so every name here starts with `wt` or `WT`.
import { parseISO, toISO, daysInMonth } from './dates.js';

export const WT_MIN = 50, WT_MAX = 700;
export const WT_RANGES = [['1m', '1 month', 1], ['3m', '3 months', 3], ['6m', '6 months', 6], ['1y', '1 year', 12]];

// 182.4 → "182.4", 182 → "182".
export const wtLb = (n) => (Math.round(n * 10) % 10 ? (Math.round(n * 10) / 10).toFixed(1) : String(Math.round(n)));

// What she typed: pounds (one decimal), the day (never after today), and a short note.
export function wtClean({ lb, date, note }, today) {
  const v = Math.round(Number(String(lb ?? '').replace(',', '.').trim()) * 10) / 10;
  if (!String(lb ?? '').trim() || !(v >= WT_MIN && v <= WT_MAX)) return { error: `Type your weight in pounds, from ${WT_MIN} to ${WT_MAX}.` };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { error: 'Pick the day.' };
  if (date > today) return { error: 'That day hasn’t happened yet.' };
  return { weighIn: { date, lb: v, note: String(note || '').trim().slice(0, 200) } };
}

// A goal from the form: empty means none.
export function wtCleanGoal(text) {
  const s = String(text ?? '').trim();
  if (!s) return { goal: null };
  const v = Math.round(Number(s.replace(',', '.')) * 10) / 10;
  if (!(v >= WT_MIN && v <= WT_MAX)) return { error: `Type a goal in pounds, from ${WT_MIN} to ${WT_MAX}.` };
  return { goal: v };
}

// The same day `months` months back (the 31st becomes the month's last day).
export function wtMonthsBack(iso, months) {
  const { y, m, d } = parseISO(iso);
  let mm = m - months, yy = y;
  while (mm < 1) { mm += 12; yy--; }
  return toISO(yy, mm, Math.min(d, daysInMonth(yy, mm)));
}
const wtByDay = (a, b) => a.date.localeCompare(b.date) || (a.at || 0) - (b.at || 0);
// The weigh-ins in a range ('1m', '3m', '6m', '1y'), oldest first.
export function wtInRange(list, today, key) {
  const months = (WT_RANGES.find((r) => r[0] === key) || WT_RANGES[1])[2];
  const from = wtMonthsBack(today, months);
  return list.filter((w) => w.date >= from && w.date <= today).sort(wtByDay);
}
export const wtLatest = (list) => [...list].sort(wtByDay).pop() || null;

// The change across what's shown: { diff, from } (from = the first day), or null with fewer than 2.
export function wtChange(shown) {
  if (shown.length < 2) return null;
  const a = shown[0], b = shown[shown.length - 1];
  return { diff: Math.round((b.lb - a.lb) * 10) / 10, from: a.date };
}
// "−6.5 lb since 09/01", "+2 lb since 09/01", "No change since 09/01". since(iso) is "09/01".
export function wtChangeText(c, since) {
  if (!c) return '';
  if (!c.diff) return `No change since ${since(c.from)}`;
  return `${c.diff < 0 ? '−' : '+'}${wtLb(Math.abs(c.diff))} lb since ${since(c.from)}`;
}
// "12.4 lb to go", "At your goal", "3 lb under your goal".
export function wtGoalText(latest, goal) {
  if (!latest || goal == null) return '';
  const d = Math.round((latest.lb - goal) * 10) / 10;
  if (!d) return 'At your goal';
  return d > 0 ? `${wtLb(d)} lb to go` : `${wtLb(-d)} lb under your goal`;
}
export const wtSort = (list) => [...list].sort((a, b) => wtByDay(b, a));
