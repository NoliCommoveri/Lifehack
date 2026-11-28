// Blood sugar readings (Phase 3). Lifehack shows her numbers against the range and alert
// numbers her doctor gave her, which she (or Jen) types in. It never picks a range itself
// and never gives medical advice.
//
// A reading (table 'sugar', indexed by date): { date, time, value (mg/dL), tag, note }
// The health setup (one record, 'health-setup'): { range: { lo, hi } | null, alert: { lo, hi } | null, allergies }
import { addDays } from './dates.js';

export const TAGS = ['Fasting', 'Before a meal', 'After a meal', 'Bedtime', 'Other'];
export const MIN_VALUE = 20, MAX_VALUE = 600; // what a home meter can show

export function cleanReading(r) {
  const value = Math.round(Number(r.value));
  if (!(value >= MIN_VALUE && value <= MAX_VALUE)) return { error: `Type a number from ${MIN_VALUE} to ${MAX_VALUE}.` };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date || '') || !/^\d{2}:\d{2}$/.test(r.time || '')) return { error: 'Pick the day and time.' };
  return { reading: { date: r.date, time: r.time, value, tag: TAGS.includes(r.tag) ? r.tag : 'Other', note: String(r.note || '').trim().slice(0, 200) } };
}

// A range from the form: both numbers, low below high. Empty means none.
export function cleanRange(lo, hi) {
  const a = String(lo ?? '').trim(), b = String(hi ?? '').trim();
  if (!a && !b) return { range: null };
  const l = Math.round(Number(a)), h = Math.round(Number(b));
  if (!(l >= MIN_VALUE && h <= MAX_VALUE && l < h)) return { error: 'Type the low number, then a higher one.' };
  return { range: { lo: l, hi: h } };
}

// 'low' | 'high' | '' against a { lo, hi } range.
export function against(value, range) {
  if (!range) return '';
  return value < range.lo ? 'low' : value > range.hi ? 'high' : '';
}

// What she sees after saving: a note if it's past an alert number. Never advice beyond
// pointing to her doctor's plan.
export function alertText(value, alert) {
  const a = against(value, alert);
  if (a === 'high') return `${value} is above ${alert.hi}, the alert number from your doctor. Follow the plan your doctor gave you.`;
  if (a === 'low') return `${value} is below ${alert.lo}, the alert number from your doctor. Follow the plan your doctor gave you.`;
  return '';
}

const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);

// The readings of the last `days` days (today included), oldest first, for one tag ('' = all).
export function recent(readings, today, { days = 14, tag = '' } = {}) {
  const from = addDays(today, -(days - 1));
  return readings.filter((r) => r.date >= from && r.date <= today && (!tag || r.tag === tag)).sort(byTime);
}

// Average and how many were in her range.
export function stats(list, range) {
  if (!list.length) return { count: 0, avg: null, inRange: null, low: 0, high: 0 };
  const avg = Math.round(list.reduce((s, r) => s + r.value, 0) / list.length);
  if (!range) return { count: list.length, avg, inRange: null, low: 0, high: 0 };
  let inRange = 0, low = 0, high = 0;
  for (const r of list) { const a = against(r.value, range); if (a === 'low') low++; else if (a === 'high') high++; else inRange++; }
  return { count: list.length, avg, inRange, low, high };
}

export const latest = (readings) => [...readings].sort(byTime).pop() || null;
