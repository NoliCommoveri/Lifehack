// Medical history (Phase 6): visits, filters, and past surgeries and procedures.
// A visit is a doctor appointment whose day has passed, unless she marked it cancelled.
// The next-morning "Did it happen?" question still comes (Fix 9); Yes marks it done.
//
// procedures: { what, who, when ('2019' or '2019-05'), notes }
import { expand } from './events.js';
import { addDays } from './dates.js';

// visits(events, contacts, today) → newest first:
// [{ id, date, time, title, contactId, doctor, specialty, notes, status }]
export function visits(events, contacts, today) {
  if (!events.length) return [];
  const byId = new Map(contacts.map((c) => [c.id, c.data]));
  const first = events.reduce((m, r) => (r.data.date < m ? r.data.date : m), today);
  return expand(events, first, addDays(today, -1))
    .filter((o) => o.kind === 'appointment' && o.status !== 'cancelled' && byId.get(o.ev.contactId)?.kind === 'doctor')
    .map((o) => {
      const c = byId.get(o.ev.contactId);
      return { id: o.id, date: o.date, time: o.time, title: o.title, contactId: o.ev.contactId, doctor: c.name, specialty: c.specialty || '', notes: o.ev.notes || '', status: o.status };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || ''));
}

// The filter chips: doctors and kinds of doctor that have visits, most visits first.
export function visitFilters(list) {
  const count = (key) => {
    const m = new Map();
    for (const v of list) if (v[key]) m.set(v[key], (m.get(v[key]) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([k]) => k);
  };
  return { doctors: [...new Map(list.map((v) => [v.contactId, v.doctor])).entries()].sort((a, b) => list.filter((v) => v.contactId === b[0]).length - list.filter((v) => v.contactId === a[0]).length || a[1].localeCompare(b[1])), kinds: count('specialty') };
}

// filter: null (all), { doctor: contactId } or { kind: specialty }
export const filterVisits = (list, f) => (!f ? list : f.doctor ? list.filter((v) => v.contactId === f.doctor) : list.filter((v) => v.specialty === f.kind));

export function cleanProcedure({ what, who, when, notes }) {
  const w = String(what || '').trim().slice(0, 80);
  if (!w) return { error: 'Type what it was first.' };
  const t = String(when || '').trim();
  if (t && !/^\d{4}(-\d{2})?$/.test(t)) return { error: 'Type the year, like 2019.' };
  return { procedure: { what: w, who: String(who || '').trim().slice(0, 80), when: t, notes: String(notes || '').trim().slice(0, 500) } };
}
// Newest first; ones without a year last.
export const procedureOrder = (list) => [...list].sort((a, b) => (b.data.when || '').localeCompare(a.data.when || '') || a.data.what.localeCompare(b.data.what));
