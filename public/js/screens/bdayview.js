// Birthdays and milestones (M1, docs/SPECIAL-DAYS-PLAN.md, Jen, Dec 3): the parts of the Birthdays
// screens that the app (screens/records.js) and the prototype (prototype/proto.js) share word for
// word, so the two can't drift: a line in the list, the top of a birthday's page, the In loving
// memory card, the form's "turns" line and its "The day they passed away" part, and the toast.
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
import * as bdv from '../core/birthdays.js';
import { mdy, shortDate } from '../core/dates.js';
import { icon } from '../icons.js';

const escBd = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const lowerBd = (t) => t.replace(/^\w/, (ch) => ch.toLowerCase());
const isDayBd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

// "turns 38", or "would have been 80" once they passed away.
export const ageLineB = (b, iso, turns) => lowerBd(bdv.turnsText(turns, bdv.passedBy(b, iso)));

// One line in the list (from bdv.upcoming): a birthday, or a day to remember someone.
// open: the button's data attributes, like 'data-id="…"' (app) or 'data-i="…"' (prototype).
export function bdayRowB(r, famName, open) {
  const line = r.kind === 'remember' ? [shortDate(r.next.date), bdv.yearsText(r.next.years)]
    : [shortDate(r.next.date), ageLineB(r.data, r.next.date, r.next.turns), famName];
  return `<button class="evrow" data-act="bdayOpen" ${open}><span class="what">${escBd(r.kind === 'remember' ? `Remembering ${r.data.name}` : r.data.name)}<div class="muted small" style="font-weight:400">${escBd(line.filter(Boolean).join(' · '))}</div></span><span class="muted" style="white-space:nowrap">${escBd(bdv.inDaysText(r.next.days))}</span><span class="chev">${icon('chevron')}</span></button>`;
}

// The top of a birthday's page; contactBtn is the "in your contacts" button, or ''.
export function bdayTopB(b, today, contactBtn) {
  const n = bdv.nextBirthday(b, today);
  return `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escBd(shortDate(n.date))}</strong> · ${escBd(ageLineB(b, n.date, n.turns))}</p><p class="muted" style="margin:0">${escBd(bdv.inDaysText(n.days))}</p>
      ${contactBtn}</section>`;
}

// Under it, once they passed away: the day to remember them, and the age they lived to.
export function rememberCardB(b, today) {
  if (!isDayBd(b.died)) return '';
  const m = bdv.nextRemembering(b, today), lived = bdv.livedTo(b);
  return `<section class="card stack"><p class="label" style="margin:0">In loving memory</p>
      ${m ? `<p style="margin:0;font-size:var(--text-lg)"><strong>${escBd(shortDate(m.date))}</strong> · remembering, ${escBd(bdv.yearsText(m.years))}</p><p class="muted" style="margin:0">${escBd(bdv.inDaysText(m.days))}</p>` : ''}
      <p style="margin:0">Passed away ${escBd(mdy(b.died))}${lived != null ? `. Lived to ${lived}` : ''}.</p></section>`;
}

// The form's line under the birthday: "Wed 12/09/2026 · turns 38" (or "would have been 80").
export function bdayPreviewB(d, today) {
  if (!isDayBd(d.date) || d.date > today) return '';
  const died = d.diedOpen && isDayBd(d.died) && d.died >= d.date && d.died <= today ? d.died : '';
  const n = bdv.nextBirthday({ date: d.date }, today);
  return `<p style="margin:0"><strong>${escBd(shortDate(n.date))}</strong> · ${escBd(ageLineB({ date: d.date, died }, n.date, n.turns))}</p>`;
}

// "+ The day they passed away", under the birthday (Jen, Dec 3); open, the day and its reminders.
export function bdayDiedB(d, today) {
  if (!d.diedOpen) return '<button class="btn2" data-act="bdayDiedOn">+ The day they passed away</button>';
  const rr = d.rememberRemind || bdv.REMEMBER_REMIND;
  return `<section class="card stack"><label class="stack"><span class="label">The day they passed away</span><input class="input" type="date" data-yf="died" value="${escBd(d.died || '')}" max="${escBd(today)}">
      <span class="muted small">Their birthday stays on your calendar as “would have been”, and this day comes every year to remember them.</span></label>
      <p class="label" style="margin:0">Remind me on this day</p><div class="stack">${bdv.LEADS.map((l) => `<button class="chip" data-act="bdayRLead" data-k="${l.id}" aria-pressed="${!!rr[l.id]}">${escBd(l.label)}</button>`).join('')}</div>
      <button class="btn2" data-act="bdayDiedOff">Remove this day</button></section>`;
}

// The toast after Save.
export function bdaySavedB(b, today, made) {
  const n = bdv.nextBirthday(b, today);
  const first = b.died ? `${b.name}’s birthday and the day they passed away are on your calendar every year.` : `${b.name}’s birthday is on your calendar every year.`;
  return `${first} Next: ${shortDate(n.date)}, ${ageLineB(b, n.date, n.turns)}.${made ? ` ${b.name} is in your contacts too.` : ''}`;
}
