// Medical history (Phase 6): visits, filters, and past surgeries and procedures.
// A visit is a doctor appointment whose day has passed, unless she marked it cancelled.
// The next-morning "Did it happen?" question still comes (Fix 9); Yes marks it done.
//
// procedures: { what, who, where, when ('2019', '2019-05' or ''), notes }
// `where` is the clinic, hospital or care facility; `when` is the year, or the month and year.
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
      // Add saves "Dr. Patel · Checkup" (Jen, Dec 1): the doctor is shown already, so the title is what for.
      const title = o.title.startsWith(c.name + ' · ') ? o.title.slice(c.name.length + 3) : o.title;
      return { id: o.id, date: o.date, time: o.time, title, contactId: o.ev.contactId, doctor: c.name, specialty: c.specialty || '', notes: o.ev.notes || '', status: o.status };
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

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The form gives the year and month separately; an older record (or a caller) may give `when`.
export function cleanProcedure({ what, who, where, year, month, when, notes }) {
  const w = String(what || '').trim().slice(0, 80);
  if (!w) return { error: 'Type what it was first.' };
  const y = String(year ?? String(when || '').slice(0, 4)).trim();
  const m = String(month ?? String(when || '').slice(5, 7)).trim();
  if (y && !/^\d{4}$/.test(y)) return { error: 'Type the year, like 2019.' };
  if (m && !/^(0[1-9]|1[0-2])$/.test(m)) return { error: 'Pick the month from the list.' };
  if (m && !y) return { error: 'Type the year too, or leave the month empty.' };
  const text = (x, n) => String(x || '').trim().slice(0, n);
  return { procedure: { what: w, who: text(who, 80), where: text(where, 80), when: y ? (m ? `${y}-${m}` : y) : '', notes: text(notes, 500) } };
}
// Newest first; ones without a year last.
export const procedureOrder = (list) => [...list].sort((a, b) => (b.data.when || '').localeCompare(a.data.when || '') || a.data.what.localeCompare(b.data.what));
