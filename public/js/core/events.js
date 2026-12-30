// Calendar items (Phase 1): appointments, events and her own items, one-time or repeating.
// No page code here. Repeats use the one recurrence model (Fix 10); each occurrence can be
// done, cancelled or moved (Fix 9).
//
// event = {
//   kind: 'appointment' | 'event' | 'item' (shown as Reminder: things at home, Jen, Nov 29),
//   title, date: 'YYYY-MM-DD' (first one), time: 'HH:MM' | '' (all day),
//   repeat: null | { freq, interval?, byMonthDay? },   // anchor is always `date`
//   notes, remind: null | minutes before (0 = at the time; all-day: the day before at 6 pm),
//   exceptions: [{ date, kind: 'skip' | 'override', overrideRecordId? }],
//   marks: { 'YYYY-MM-DD': 'done' | 'cancelled' },
//   where?: 'home' | 'theirs' | 'other', place? // an Event (a visit, a dinner): at her house (then
//                           // it's like a Reminder), at their place, or somewhere she typed (Jen, Nov 29)
//   contactId?,             // who it's with (a contacts record), for Call, Text and Directions
//   seriesId?, movedFrom?   // a moved occurrence of a series is its own one-time event
//   car?, carReminder?      // a shop appointment for her car (C2): the car, and the reminder it books ('' for none)
// }
import { occurrences, describe } from './recurrence.js';
import { addDays, weekday } from './dates.js';

export const KINDS = [
  { id: 'appointment', label: 'Appointment', hint: 'Doctor, dentist, a visit' },
  { id: 'event', label: 'Event', hint: 'Church, a visit, dinner, a trip' },
  { id: 'item', label: 'Reminder', hint: 'Things at home: trash day, call someone' },
];

// Where an Event is (Jen, Nov 29).
export const WHERE = [['home', 'At my house'], ['theirs', 'At their place'], ['other', 'Somewhere else']];
// At her house: no driving, no costs, shown like a Reminder.
export const atHome = (ev) => ev.kind === 'item' || (ev.kind === 'event' && ev.where === 'home');
export function whereText(ev, who = '') {
  if (ev.kind !== 'event' || !ev.where) return '';
  if (ev.where === 'home') return 'At my house';
  if (ev.where === 'theirs') return who ? `At ${who.split(' ')[0]}'s` : 'At their place';
  return ev.place ? `At ${ev.place}` : '';
}

// The repeat choices on the Add screen.
export const REPEATS = [
  { id: 'none', label: "Doesn't repeat", rule: null },
  { id: 'w1', label: 'Every week', rule: { freq: 'weekly', interval: 1 } },
  { id: 'w2', label: 'Every 2 weeks', rule: { freq: 'weekly', interval: 2 } },
  { id: 'm1', label: 'Every month', rule: { freq: 'monthly', interval: 1 } },
  { id: 'm3', label: 'Every 3 months', rule: { freq: 'monthly', interval: 3 } },
  { id: 'm6', label: 'Every 6 months', rule: { freq: 'monthly', interval: 6 } },
  { id: 'y1', label: 'Every year', rule: { freq: 'yearly', interval: 1 } },
];
export function repeatId(rule) {
  if (!rule) return 'none';
  return REPEATS.find((r) => r.rule && r.rule.freq === rule.freq && (r.rule.interval || 1) === (rule.interval || 1))?.id ?? 'none';
}
export const repeatLabel = (rule) => (rule ? REPEATS.find((r) => r.id === repeatId(rule))?.label ?? describe({ ...rule, anchor: '' }) : "Doesn't repeat");

export const REMINDS = [
  { v: null, label: 'No reminder' },
  { v: 0, label: 'At the time' },
  { v: 30, label: '30 minutes before' },
  { v: 60, label: '1 hour before' },
  { v: 120, label: '2 hours before' },
  { v: 1440, label: 'The day before' },
];

const ruleOf = (ev) => (ev.repeat ? { ...ev.repeat, anchor: ev.date } : { freq: 'once', anchor: ev.date });

// Every occurrence from `from` to `to` (inclusive), in order: all-day items first each day,
// then by time. `events` are records as the store returns them: { id, data }.
export function expand(events, from, to) {
  const out = [];
  for (const r of events) {
    const ev = r.data;
    if (!ev?.date) continue;
    for (const date of occurrences(ruleOf(ev), from, to, ev.exceptions || [])) {
      out.push({ id: r.id, date, time: ev.time || '', title: ev.title, kind: ev.kind, status: ev.marks?.[date] || 'planned', repeats: !!ev.repeat, ev });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || '') || a.title.localeCompare(b.title));
}

export const isRepeat = (ev) => !!ev.repeat;

// Done or cancelled, for one occurrence. 'planned' clears it (undo).
export function mark(ev, date, status) {
  const marks = { ...(ev.marks || {}) };
  if (status === 'planned') delete marks[date]; else marks[date] = status;
  return { ...ev, marks };
}

// "Moved it": a one-time item just changes its day and time. One occurrence of a repeating
// item becomes its own one-time item (newId), and the series skips that day.
export function move(ev, date, newDate, newTime, newId) {
  if (!ev.repeat) {
    const marks = { ...(ev.marks || {}) }; delete marks[date];
    return { updated: { ...ev, date: newDate, time: newTime, marks, movedFrom: ev.movedFrom || date }, created: null };
  }
  const exceptions = [...(ev.exceptions || []).filter((e) => e.date !== date), { date, kind: 'override', overrideRecordId: newId }];
  // Everything about it comes along (where it is, who it's with, its car); only what makes it a
  // series doesn't (the Dec 29 review, A1).
  const created = { ...ev, contactId: ev.contactId || null, notes: ev.notes || '', remind: ev.remind ?? null, date: newDate, time: newTime, repeat: null, exceptions: [], marks: {}, movedFrom: date };
  return { updated: { ...ev, exceptions }, created };
}

// The record a moved day becomes: the same one on every phone, so moving the same day on two phones
// makes one item, not two (the Dec 29 review, A2).
export const movedId = (seriesId, date) => `${seriesId.slice(0, 50)}-m${date.replace(/-/g, '')}`;

// "Delete just this one" on a repeating item.
export function skip(ev, date) {
  return { ...ev, exceptions: [...(ev.exceptions || []).filter((e) => e.date !== date), { date, kind: 'skip' }] };
}

// "Stop repeating" on a repeating item (Jen, Nov 29): no more from this date on; the days before
// stay. Stopping it on its first day leaves nothing, so the caller deletes it (null).
export function stopRepeat(ev, date) {
  if (!ev.repeat || date <= ev.date) return null;
  const until = addDays(date, -1);
  return { ...ev, repeat: { ...ev.repeat, until }, exceptions: (ev.exceptions || []).filter((e) => e.date <= until) };
}

// Past appointments she hasn't answered, asked once on Today the next morning (Fix 9).
// Looks back two weeks, so a missed morning still asks.
export function toAsk(events, today, days = 14) {
  return expand(events, addDays(today, -days), addDays(today, -1)).filter((o) => o.kind === 'appointment' && o.status === 'planned');
}

// Recent titles of one kind, most used first, for one-tap choices on the Add screen.
export function recentTitles(events, kind, max = 6) {
  const n = new Map();
  for (const r of events) {
    const ev = r.data;
    if (ev?.kind !== kind || !ev.title) continue;
    n.set(ev.title, (n.get(ev.title) || 0) + 1 + (ev.repeat ? 1 : 0));
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([t]) => t);
}

// The contact last used with a title, so picking "Dr. Patel checkup" from recent titles
// also picks Dr. Patel. Only contacts that still exist count.
export function contactForTitle(events, title, contactIds) {
  let best = null;
  for (const r of events) {
    const ev = r.data;
    if (ev?.title !== title || !ev.contactId || (contactIds && !contactIds.has(ev.contactId))) continue;
    if (!best || ev.date > best.date) best = ev;
  }
  return best?.contactId ?? null;
}

// The week view (Sunday to Saturday, like the month grid) around a day.
export function weekOf(iso) {
  const sun = addDays(iso, -weekday(iso));
  return Array.from({ length: 7 }, (_, i) => addDays(sun, i));
}
