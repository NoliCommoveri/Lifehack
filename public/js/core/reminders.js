// The reminder list her phone uploads (Fix 3): every reminder in the next 30 days, as
// { at (UTC ms), text, tag }. The text is generic on purpose, because the Worker can read it:
// "Appointment today at 10:30 am", never the title. Lifehack shows the rest when she opens it.
import { expand } from './events.js';
import { addDays, localToUtc, formatTime } from './dates.js';

const WORD = { appointment: 'Appointment', event: 'Event', item: 'Reminder' };

// Every kind of reminder as the one list her phone sends: soonest first, at most 300. The server
// refuses the whole list if any reminder is more than 40 days out, so one that far ahead is left
// out here; it joins the list as its day gets closer (0.70.2).
const REMIND_AHEAD = 32 * 86400000; // each kind looks 30 or 31 days ahead
export const reminderList = (all, now = Date.now()) => all.filter((r) => r.at <= now + REMIND_AHEAD).sort((a, b) => a.at - b.at).slice(0, 300);
// Is a list that wasn't sent worth the problem log? Not with no signal, during an update of the
// server, or on a phone about to update itself.
export const reminderProblem = (e) => !['offline', 'maintenance', 'update_needed'].includes(e?.code);

export function buildReminders(events, today, timeZone, now = Date.now(), days = 30) {
  const out = [];
  for (const o of expand(events, today, addDays(today, days))) {
    const remind = o.ev.remind;
    if (remind == null || o.status !== 'planned') continue;
    let at, fireDay;
    if (o.time) {
      at = localToUtc(o.date, o.time, timeZone) - remind * 60000;
      fireDay = remind >= 1440 ? addDays(o.date, -1) : o.date;
    } else if (remind >= 1440) { fireDay = addDays(o.date, -1); at = localToUtc(fireDay, '18:00', timeZone); }
    else { fireDay = o.date; at = localToUtc(o.date, '08:00', timeZone); }
    if (at < now) continue;
    const day = fireDay === o.date ? 'today' : 'tomorrow';
    const text = `${WORD[o.kind] || 'Something'} ${day}${o.time ? ' at ' + formatTime(o.time) : ''}`;
    out.push({ at, text, tag: `${o.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${o.date.replace(/-/g, '')}` });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 300);
}
