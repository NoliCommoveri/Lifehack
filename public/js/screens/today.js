// Today.
// Part of the screens (public/js/app.js is the router).
import { sunsetLocal } from '../core/sunset.js';
import { longDate, formatTime, weekday, addDays } from '../core/dates.js';
import { icon } from '../icons.js';
import * as sugar from '../core/sugar.js';
import * as meds from '../core/meds.js';
import { hrs } from '../core/pto.js';
import { workDays, daysText, dayBlocks, barPosition, weekStart, winterCheck } from '../core/work.js';
import { esc, st, today } from './ui.js';
import { herSummaryHtml } from './settings.js';
import { svcToday } from './services.js';
import { holyEveQuestion, newTitheYearHtml, titheCardHtml } from './tithes.js';
import { askHtml, comingUpHtml, nextUpHtml } from './calendar.js';
import { billsCardHtml, depositPromptsHtml } from './money.js';
import { carToday } from './car.js';
import { buyOffer, buyToday } from './purchases.js';
import { bibleBarHtml } from './study.js';
import { readingWhen } from './health.js';
import { wtTodayLine } from './healthview.js';
import { hvIo } from './wellness.js';
import { breaksOn, holidayOn, presetText, ptoHours, ptoOn, readyPresets, shiftOn, weekFor } from './work.js';
import { render, withMenu } from './ui.js';
import { installCardHtml, updateBarHtml } from './install.js';
function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: st.settings.home.timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Good evening!';
}
export function todayHtml() {
  const s = st.settings, h = s.home, iso = today();
  const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
  return `<main class="screen">
    ${updateBarHtml()}
    <section class="greet"><div><h2>${greeting()}</h2><div class="muted">${esc(longDate(iso))}</div></div>
      <div class="sunchip">${icon('sunset', 28)}<span>Sunset</span><span>${esc(formatTime(sun))}</span></div></section>
    ${installCardHtml()}
    ${sheetCheckHtml()}
    ${st.helper ? herSummaryHtml() : ''}
    ${newTitheYearHtml()}
    ${askHtml(iso)}
    ${carToday()}
    ${buyToday()}
    ${buyOffer()}
    ${depositPromptsHtml()}
    ${holyEveQuestion()}
    ${workCardHtml(iso)}
    ${svcToday()}
    ${comingUpHtml(iso)}
    <div class="grid2">
      ${nextUpHtml(iso)}
      ${billsCardHtml()}
      ${healthCardHtml()}
      ${titheCardHtml()}
    </div>
    ${bibleBarHtml()}
  </main>`;
}
// Check your recovery sheet once (Jen, Dec 1): her phones only, until any one of them has.
function sheetCheckHtml() {
  if (!st.sheetCheck || st.helper) return '';
  return `<section class="card note stack"><strong>Check your recovery sheet once</strong>
    <div>If every phone is lost, it's the only way back to your information. Checking it once keeps it working when you remove a phone.</div>
    <button class="btn main" data-act="sheetTestOpen">Check my sheet</button></section>`;
}
// Today's Health card: her last reading, and a refill coming up.
function healthCardHtml() {
  const last = sugar.latest(st.sugar || []);
  const due = meds.medOrder(st.meds || [], today()).map((r) => ({ r, s: meds.refillStatus(r.data, today()) })).find((x) => x.s.state === 'soon' || x.s.state === 'out');
  const weight = wtTodayLine(hvIo);
  const line = last ? `<div><strong>${esc(last.value)}</strong> mg/dL</div><div class="muted">${esc(readingWhen(last).replace(/^./, (c) => c.toUpperCase()))}</div>${weight}` : weight || '<div class="muted">Blood sugar and medicines</div>';
  const refill = due ? `<div class="${due.s.state === 'out' ? 'bad' : ''}">${due.s.state === 'out' ? 'Out: ' : 'Refill soon: '}${esc(due.r.data.name)}</div>` : '';
  return `<button class="icard ${due ? 'warn' : ''}" data-act="go" data-to="health" ${due ? 'data-htab="meds"' : ''}>${icon('drop', 28)}<div class="title">Health</div>${line}${refill}</button>`;
}
export const t12 = (hhmm) => formatTime(hhmm);
export const range12 = (a, b) => `${t12(a)} – ${t12(b)}`;
// The Work card on Today: hours, a bar with breaks and lunch, and their times in words.
// On Today it opens Work; on Work itself it's the same card with no arrow.
export function workCardHtml(iso, link = true) {
  const presets = readyPresets(), s = st.settings, h = s.home, wd = weekday(iso);
  // Saturday: no work card, a Sabbath greeting instead. Sunset's time is in the chip at the top.
  if (wd === 6) {
    return `<section class="card sabbath">${icon('sunset', 30)}<div><div class="big" style="font-size:var(--text-lg)">Happy Sabbath${s.name ? ', ' + esc(s.name) : ''}!</div><div class="muted">The Sabbath ends at sunset.</div></div></section>`;
  }
  const head = (title, body) => `<section class="card workcard"><div class="icard" style="cursor:default">${icon('briefcase', 28)}<div class="body"><div class="title">${title}</div>${body}</div></div></section>`;
  if (!presets.length) {
    return `<button class="icard" data-act="go" data-to="work">${icon('briefcase', 28)}<div class="body"><div class="title">Work today</div><div class="muted">Set up your work schedules once, and your hours, breaks and lunch show here.</div></div><span class="chev">${icon('chevron')}</span></button>`;
  }
  // A company holiday or a full day off: no hours, and no week question.
  const off = ptoOn(iso), offH = ptoHours(off), hol = holidayOn(iso);
  if (hol) return head('Company holiday', `<div class="big" style="font-size:var(--text-lg)">${esc(hol.name)}</div><div class="muted">No work, and it doesn't use time off.</div>`);
  if (off.some((u) => u.full)) return head('Time off today', `<div class="big" style="font-size:var(--text-lg)">Enjoy your day!</div><div class="muted">${esc(hrs(offH))} of time off.</div>`);
  // A week whose schedule was deleted or cleared asks again.
  const week = weekFor(iso);
  const ask = winterQuestion(iso);
  if (!week && presets.some((p) => workDays(p).includes(wd))) {
    const btns = presets.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}">${esc(presetText(p))}</button>`).join('');
    return head('Which start this week?', `<div class="stack" style="margin-top:0.6rem">${btns}</div>`);
  }
  const shift = shiftOn(iso, week);
  if (!shift) {
    const sched = week && presets.find((p) => p.id === week.templateId);
    return ask + head('Off today', `<div class="muted">${sched ? `${esc(sched.name)} works ${esc(daysText(workDays(sched)))}. Enjoy your day.` : 'No work set for today.'}</div>`);
  }
  const blocks = dayBlocks(shift, breaksOn(iso));
  const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
  const sunAt = barPosition(shift, sun);
  const bar = `<div class="shiftbar" aria-hidden="true">${blocks.map((b) => `<span class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" style="left:${b.left.toFixed(2)}%;width:${b.width.toFixed(2)}%"></span>`).join('')}
      ${sunAt != null ? `<span class="sunline" style="left:${sunAt.toFixed(2)}%"></span>` : ''}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(shift.start))}</span><span>${esc(t12(shift.end))}</span></div>`;
  const times = blocks.map((b) => `<div class="line"><span>${esc(b.label)}</span><strong>${esc(b.len >= 30 ? range12(b.start, b.end) : t12(b.start))}</strong></div>`).join('');
  // Winter Fridays is set once in the fall, so its tag doesn't show here (Jen, Nov 29).
  const title = shift.why === 'changed' ? 'Work today (changed)' : 'Work today';
  const offPill = offH ? `<div><span class="pill due">${esc(hrs(offH).replace('hr', 'hour'))} off today</span></div>` : '';
  // Sunset shows once on Today, in the chip at the top; the bar keeps its mark (Session 5 step 21).
  const sunNote = sunAt != null ? `<div class="muted small" style="margin-top:0.4rem"><span class="sunkey" aria-hidden="true"></span> The orange line is sunset.</div>` : '';
  const tag = link ? 'button' : 'section';
  return ask + `<${tag} class="card workcard" ${link ? 'data-act="go" data-to="work" style="text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%"' : ''}><div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div style="flex:1"><div class="title">${title}</div>
      <div class="big" style="font-size:var(--text-lg)">${esc(range12(shift.start, shift.end))}</div>${offPill}</div>${link ? `<span class="chev">${icon('chevron')}</span>` : ''}</div>
    ${bar}<div class="blocktimes">${times}</div>${sunNote}</${tag}>`;
}
// Fix 11b: asks before switching Fridays to her earliest schedule, and back in spring.
function winterQuestion(iso) {
  const s = st.settings, wd = weekday(iso);
  if (wd < 1 || wd > 5) return '';
  const fri = addDays(iso, 5 - wd), week = st.weeks[weekStart(iso)];
  if (!week || s.winterAnswered === fri) return '';
  const r = winterCheck(fri, { templates: readyPresets(), week, winterFridays: !!s.winterFridays, home: s.home, bufferMinutes: s.sunsetBuffer });
  if (r.ask === 'winter') {
    return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>Your schedule ends at ${esc(t12(r.normal.end))} on Friday, too close to sunset.</strong> Use your earliest schedule (${esc(range12(r.earliest.start, r.earliest.end))}) on Fridays?</div>
      <div class="row"><button class="btn" data-act="winter" data-v="yes">Yes</button><button class="btn2" data-act="winter" data-v="no">Not now</button></div></section>`;
  }
  if (r.ask === 'spring') {
    return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>Your regular Friday hours end before sunset again.</strong> Go back to them?</div>
      <div class="row"><button class="btn" data-act="winter" data-v="spring">Yes</button><button class="btn2" data-act="winter" data-v="no">Not now</button></div></section>`;
  }
  return '';
}

// Taps handled by name. The router looks a tap up here before asking `act`.
const taps = {
  comingToggle: async (b, act) => { st.comingOpen = !st.comingOpen; return render(); },
};

export const section = {
  screens: {
    today: { tab: 'today', draw: () => withMenu('Lifehack', 'home', todayHtml()) },
  },
  taps,
};
