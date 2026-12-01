// Future work weeks (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md, section 4): the week arrows,
// the Set marker and "Which start this week?" for This week's times and Breaks and lunch, shared
// word for word by the app (screens/work.js) and the prototype so the two can't drift.
// The prototype builds this file in, so names here start with `wk` or `WK`.
import { addDays } from '../core/dates.js';
import { icon } from '../icons.js';

// Her job posts her schedule ahead of time: up to 8 weeks past this one.
export const WK_AHEAD = 8;
const wkEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const wkMd = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
export const wkLast = (thisWk) => addDays(thisWk, 7 * WK_AHEAD);
// The week she's looking at, kept between this week and 8 weeks ahead.
export const wkClamp = (wk, thisWk) => (!wk || wk < thisWk ? thisWk : wk > wkLast(thisWk) ? wkLast(thisWk) : wk);
// "This week", "Next week", "Week of 12/13".
export const wkName = (wk, thisWk) => (wk === thisWk ? 'This week' : wk === addDays(thisWk, 7) ? 'Next week' : `Week of ${wkMd(wk)}`);
// The arrows, the week, and (for a week ahead) whether she has set it.
// act: the tap that moves a week ('wkMove'); data-n is -1 or 1.
export function wkNavHtml(wk, thisWk, { set }) {
  const back = wk > thisWk ? `<button class="btn2" data-act="wkMove" data-n="-1" aria-label="Week before">${icon('back')}</button>` : '<span></span>';
  const fwd = wk < wkLast(thisWk) ? `<button class="btn2" data-act="wkMove" data-n="1" aria-label="Week after">${icon('chevron')}</button>` : '<span></span>';
  const mark = wk === thisWk ? '' : `<p class="small" style="margin:0;text-align:center">${set ? '<span class="pill paid">Set</span>' : '<span class="muted">Not set yet, so your usual schedule</span>'}</p>`;
  return `<div class="monthnav">${back}<h2>${wkEsc(wkName(wk, thisWk))}<span class="muted small wkdates">${wkMd(wk)}–${wkMd(addDays(wk, 6))}</span></h2>${fwd}</div>${mark}`;
}
// "Which start this week?": her schedules, the one that week uses pressed.
// presets: [{ id, text }]   chosen: the week's schedule id (set, or her usual one)
export function wkPickHtml(wk, thisWk, presets, chosen) {
  if (!presets.length) return '';
  return `<p class="label" style="margin:0">Which start ${wk === thisWk ? 'this' : 'that'} week?</p>${presets.map((p) => `<button class="chip" data-act="pickWeek" data-id="${wkEsc(p.id)}" data-wk="${wk}" aria-pressed="${chosen === p.id}">${wkEsc(p.text)}</button>`).join('')}`;
}
// A day's tags on This week's times: Changed, Winter Friday, and time off.
export function wkPills(sh, offText) {
  return `${sh?.why === 'changed' ? ' <span class="pill due">Changed</span>' : ''}${sh?.why === 'winter' ? ' <span class="pill due">Winter Friday</span>' : ''}${offText ? ` <span class="pill due">${wkEsc(offText)} off</span>` : ''}`;
}
// The week's 7 days, Sunday first.
export const wkDays = (wk) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(wk, i));
