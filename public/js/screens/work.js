// Work: weeks, schedules, a changed day, breaks, time off.
// Part of the screens (public/js/app.js is the router).
import { daysText, workDays, DEFAULT_BLOCKS, weekStart, shiftFor, isWorkday, DAY_SHORT, dayBlocks, earliestTemplate, almanac, timeChoices, blocksOn, afterAt, cleanHours } from '../core/work.js';
import { WK_AHEAD, wkClamp, wkDays, wkName, wkNavHtml, wkPickHtml, wkPills } from './workview.js';
import * as store from '../core/store.js';
import { addDays, weekday, longDate, shortDate, hhmmToMinutes, daysBetween, mdy } from '../core/dates.js';
import { summary as ptoSummaryOf, hrs, ledger, METHODS, planTotal, guessDays, DEFAULT_SETUP, parseHours, feastRange, ratesOf, rateOn, saveSetup } from '../core/pto.js';
import { icon } from '../icons.js';
import { sunsetLocal } from '../core/sunset.js';
import { holyDaysBetween, holyDayById, comingFeast } from '../core/holydays.js';
import { describePay } from '../core/pay.js';
import { range12, t12, workCardHtml } from './today.js';
import { VIEW_ONLY, canEdit, esc, offerUndo, render, set, shortDay, st, toast, today } from './ui.js';
import { holyEveQuestion } from './tithes.js';
import { withMenu } from './ui.js';
// ---------- work data (encrypted records like everything else) ----------
const WORK_ID = 'work-setup';
// New users start with Schedule A and add more, up to 10 (A to J).
const PRESET_IDS = 'ABCDEFGHIJ'.split('');
const MAX_PRESETS = PRESET_IDS.length;
const newPreset = (id) => ({ id, name: 'Schedule ' + id, start: '', end: '', days: [1, 2, 3, 4, 5] });
// "8:00 am – 4:45 pm · Mon–Fri"
export const presetText = (p) => `${range12(p.start, p.end)} · ${daysText(workDays(p))}`;
export async function loadWork() {
  const w = (await store.get(WORK_ID))?.data;
  st.work = w || { presets: [newPreset('A')], blocks: DEFAULT_BLOCKS };
  // Earlier versions always kept 4 slots, some never filled in. Show only the ones she set
  // (at least one). Nothing is saved until she changes something.
  const used = st.work.presets.filter((p) => p.start || p.end);
  st.work.presets = used.length ? used : [st.work.presets[0] || newPreset('A')];
  const wk = weekStart(today());
  st.weeks = {};
  // Weeks start on Sunday. A week saved under its Monday (before Dec 2026) is the week starting
  // the Sunday before; one saved under the Sunday wins.
  st.weekIds = {};
  // From last week to 8 weeks ahead (Jen, Dec 1: her job posts her schedule ahead of time).
  for (const r of (await store.range('work_weeks', addDays(wk, -8), addDays(wk, 7 * WK_AHEAD + 6))).sort((a, b) => weekday(b.date) - weekday(a.date))) {
    const k = weekStart(r.date);
    st.weeks[k] = r.data; (st.weekIds[k] ||= []).push(r.id);
  }
  // Days she changed by hand (work_days), from last week to a year ahead.
  st.overrides = {}; st.overrideIds = {};
  // A day is changed to one of her schedules ({ templateId }) or to hours she typed ({ start, end }).
  for (const r of await store.range('work_days', addDays(wk, -7), addDays(wk, 400))) {
    const v = r.data.templateId || (r.data.start && r.data.end ? { name: 'Changed', start: r.data.start, end: r.data.end } : null);
    if (v) { st.overrides[r.date] = v; st.overrideIds[r.date] = r.id; }
  }
}
// Which schedule a day uses: the week's, a day she changed, or winter Fridays.
// A week ahead she hasn't set uses her usual schedule (Jen, Dec 1), as time off already does.
export const weekFor = (iso) => {
  const k = weekStart(iso), w = st.weeks[k], ok = (id) => readyPresets().some((p) => p.id === id);
  if (w && ok(w.templateId)) return w;
  return k > weekStart(today()) && ok(st.work.usualId) ? { templateId: st.work.usualId, usual: true } : null;
};
// Whether she set that week herself (the Set marker).
export const weekIsSet = (wk) => { const w = st.weeks[wk]; return !!(w && readyPresets().some((p) => p.id === w.templateId)); };
// The week This week's times and Breaks and lunch show: this one, or up to 8 ahead.
const viewWk = () => wkClamp(st.wkAt, weekStart(today()));
export const shiftOn = (iso, week = weekFor(iso)) => shiftFor(iso, { templates: readyPresets(), week, overrides: st.overrides, winterFridays: !!st.settings.winterFridays });
// to: a schedule's id, typed hours ({ start, end }), or '' for the week's schedule again.
export async function changeDay(iso, to) {
  if (to) {
    st.overrides[iso] = typeof to === 'string' ? to : { name: 'Changed', start: to.start, end: to.end };
    const data = typeof to === 'string' ? { templateId: to } : { start: to.start, end: to.end };
    st.overrideIds[iso] = await store.put('work_days', data, { id: st.overrideIds[iso] || 'day-' + iso, date: iso });
  } else {
    delete st.overrides[iso];
    if (st.overrideIds[iso]) await store.remove(st.overrideIds[iso]);
    delete st.overrideIds[iso];
  }
}
// ---------- time off (Fix 25): encrypted records like everything else ----------
const PTO_ID = 'pto-setup';
export async function loadPto() {
  st.pto = {
    setup: (await store.get(PTO_ID))?.data || null,
    used: (await store.all('pto_used')).map((r) => ({ ...r.data, id: r.id })),
    holidays: (await store.all('company_holidays')).map((r) => ({ ...r.data, id: r.id })).sort((a, b) => a.date.localeCompare(b.date)),
  };
}
export const ptoOn = (iso) => (st.pto?.used || []).filter((u) => u.date === iso);
export const holidayOn = (iso) => (st.pto?.holidays || []).find((h) => h.date === iso);
export const ptoHours = (list) => list.reduce((a, u) => a + u.hours, 0);
// Is this a workday? The week's schedule when it's set, otherwise the one she picked last.
const ptoWorkday = (iso) => isWorkday(iso, { templates: readyPresets(), weeks: st.weeks, usualId: st.work.usualId, overrides: st.overrides, holidays: st.pto.holidays.map((h) => h.date), winterFridays: !!st.settings.winterFridays });
const ptoNow = () => ptoSummaryOf(st.pto.setup, { pay: st.settings.pay || null, used: st.pto.used, today: today(), isWorkday: ptoWorkday });
export const saveWork = () => store.put('work', st.work, { id: WORK_ID });
// Breaks and lunch move every day (Jen, Nov 29): a day she changes keeps its own times
// (st.work.dayBreaks), and a day she hasn't changed uses the last one before it she did.
export const breaksOn = (iso) => blocksOn(iso, st.work.dayBreaks || {}, st.work.blocks);
export async function setBreak(day, i, patch) {
  const bl = breaksOn(day).map((b) => ({ ...b }));
  Object.assign(bl[i], patch);
  const all = { ...(st.work.dayBreaks || {}), [day]: bl };
  // Keep the last 3 weeks, plus the newest day before them (later days still copy it).
  const cut = addDays(today(), -21), old = Object.keys(all).filter((d) => d < cut).sort();
  for (const d of old.slice(0, -1)) delete all[d];
  st.work.dayBreaks = all;
  await saveWork();
}
export async function addPreset() {
  const id = PRESET_IDS.find((x) => !st.work.presets.some((p) => p.id === x));
  if (!id) return toast(`You can have up to ${MAX_PRESETS} schedules.`);
  st.work.presets.push(newPreset(id));
  await saveWork();
  set({ screen: 'preset', editPreset: id });
}
// Deleting a schedule: any week that used it asks again which schedule it uses.
export async function deletePreset(id) {
  if (st.work.presets.length <= 1) return clearPreset(id);
  st.work.presets = st.work.presets.filter((p) => p.id !== id);
  await saveWork();
  for (const [wk, w] of Object.entries(st.weeks)) {
    if (w?.templateId === id) { delete st.weeks[wk]; for (const rid of st.weekIds[wk] || ['week-' + wk]) await store.remove(rid); delete st.weekIds[wk]; }
  }
  set({ screen: 'workPresets' });
}
export async function clearPreset(id) {
  const p = st.work.presets.find((x) => x.id === id); p.start = ''; p.end = '';
  await saveWork(); render();
}
export const readyPresets = () => st.work.presets.filter((p) => p.start && p.end && p.end > p.start);
export async function chooseWeek(templateId, wk = weekStart(today())) {
  st.weeks[wk] = { templateId };
  await store.put('work_weeks', { templateId }, { id: 'week-' + wk, date: wk });
  st.weekIds[wk] = [...new Set([...(st.weekIds[wk] || []), 'week-' + wk])];
  // Her usual schedule: what time off assumes for weeks she hasn't set yet. Only this week's
  // pick changes it; a week ahead is just that week.
  if (wk === weekStart(today()) && st.work.usualId !== templateId) { st.work.usualId = templateId; await saveWork(); }
}
// Work, laid out by how often she uses it (Jen, Nov 29): this week's start as a slim bar that
// drops down, today's work, then tiles: Breaks and lunch (daily), This week's times, Time off,
// Sunset almanac and Your schedules (set once). Each tile opens its own screen.
const md = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const SHORT_DAY = ['Su', 'M', 'Tu', 'W', 'Th', 'F', 'Sa'];
// "M–Th", "F", "M, W"
function shortDays(days) {
  const runs = [];
  for (const d of [...days].sort()) { const r = runs[runs.length - 1]; if (r && d === r[r.length - 1] + 1) r.push(d); else runs.push([d]); }
  return runs.map((r) => (r.length >= 3 ? `${SHORT_DAY[r[0]]}–${SHORT_DAY[r[r.length - 1]]}` : r.map((d) => SHORT_DAY[d]).join(', '))).join(', ');
}
const weekDays = () => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekStart(today()), i));
const sunFor = (d) => { const h = st.settings.home; return sunsetLocal(d, h.lat, h.lng, h.timeZone); };
// "Break 1:00 pm · Lunch 1:00 pm – 1:30 pm · Break 6:15 pm"
const breaksText = (sh, bl) => dayBlocks(sh, bl).map((b) => `${b.label} ${b.len >= 30 ? range12(b.start, b.end) : t12(b.start)}`).join(' · ');
export function workHtml() {
  const ready = readyPresets(), t = today(), wk = weekStart(t), week = weekFor(t);
  // Each set of hours this week, with its days in front, one line each: "M–Th 11:00 am – 8:00 pm",
  // "F 7:00 am – 3:30 pm" (a Winter Friday, or a changed day, shows its own hours; no tags).
  const byHours = [];
  if (week) for (const d of weekDays()) { const sh = shiftOn(d); if (!sh) continue; const k = sh.start + sh.end; const g = byHours.find((x) => x.k === k); if (g) g.days.push(weekday(d)); else byHours.push({ k, sh, days: [weekday(d)] }); }
  const lines = byHours.map((g) => `<span style="display:flex;gap:0.6rem;white-space:nowrap"><span style="min-width:2.6rem">${esc(shortDays(g.days))}</span><strong>${esc(range12(g.sh.start, g.sh.end))}</strong></span>`).join('');
  const open = st.weekOpen || (!week && ready.length);
  const pick = open && ready.length ? `<div class="stack" style="margin-top:0.5rem"><p class="label" style="margin:0">Which start this week?</p>${ready.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}" aria-pressed="${week?.templateId === p.id}">${esc(presetText(p))}</button>`).join('')}</div>` : '';
  const bar = ready.length ? `<section class="card weekbar"><button class="foldrow" data-act="workWeekBar" aria-expanded="${!!open}"><span class="stack" style="gap:0.25rem"><span class="label" style="margin:0">This week (${md(wk)}–${md(addDays(wk, 6))})</span>${week ? lines || '<span>Off all week</span>' : '<span>Not picked yet</span>'}</span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>${pick}</section>`
    : `<section class="card"><p style="margin:0">Set up your schedules once (Your schedules, below), then pick which one each week uses.</p></section>`;
  const sh = shiftOn(t), changed = weekDays().filter((d) => st.overrides[d]).length;
  const sm = st.pto.setup ? ptoNow() : null, fri = addDays(t, (5 - weekday(t) + 7) % 7), sun = sunFor(fri);
  const tile = (to, ic, title, sub, wide) => `<button class="tile ${wide ? 't-teal' : 't-green'}" data-act="go" data-to="${to}" ${wide ? 'style="grid-column:1/-1"' : ''}>${icon(ic, 30)}<span>${title}</span><span class="small">${sub}</span></button>`;
  const n = st.work.presets.length;
  return `<main class="screen">
    ${holyEveQuestion()}
    ${bar}
    ${ready.length ? workCardHtml(t, false) : ''}
    <div class="tiles worktiles">
      ${tile('workBreaks', 'cup', 'Breaks and lunch', sh ? 'Change today’s, or see the week' : 'See the week', true)}
      ${tile('workWeek', 'clock', 'This week’s times', changed ? `${changed} day${changed === 1 ? '' : 's'} changed` : 'Change a day')}
      ${sm ? tile('timeoff', 'calendar', 'Time off', `${esc(hrs(sm.now))} now`) : `<button class="tile t-green" data-act="${!canEdit() ? 'viewOnly' : 'ptoSetupOpen'}" data-what="Setting up time off">${icon('calendar', 30)}<span>Time off</span><span class="small">Set it up once</span></button>`}
      ${tile('workSun', 'sunset', 'Sunset almanac', sun ? `Fri ${esc(t12(sun))}` : 'Fridays')}
      ${tile('workPresets', 'gear', 'Your schedules', `${n} schedule${n === 1 ? '' : 's'}`)}
    </div>
  </main>`;
}
// Breaks and lunch, one day at a time (Jen, Nov 29). Type a time, or drag it along the bar
// (5-minute steps). A day she hasn't changed uses the day before's.
export function workBreaksHtml() {
  const t = today(), wk = viewWk(), thisWk = weekStart(t), days = wkDays(wk).filter((d) => shiftOn(d));
  const nav = `<section class="card stack">${wkNavHtml(wk, thisWk, { set: weekIsSet(wk) })}</section>`;
  if (!days.length) return `<main class="screen">${nav}<section class="card"><p style="margin:0">${wk === thisWk ? 'No work this week, so no breaks to set. Pick this week\'s schedule on Work first.' : 'No work that week, so no breaks to set.'}</p></section></main>`;
  const day = days.includes(st.brDay) ? st.brDay : days.includes(t) ? t : days[0];
  const sh = shiftOn(day), bl = breaksOn(day), placed = dayBlocks(sh, bl), span = hhmmToMinutes(sh.end) - hhmmToMinutes(sh.start);
  const db = st.work.dayBreaks || {}, from = db[day] ? null : Object.keys(db).filter((d) => d < day).sort().pop();
  const edit = canEdit();
  const rows = bl.map((b, i) => { const at = placed.find((x) => x.kind === b.kind);
    return `<div class="kv" style="align-items:center"><strong>${esc(b.label)}</strong><span class="row" style="flex:0 0 auto;flex-wrap:nowrap;gap:0.4rem">
      <input class="input" type="time" step="300" data-bt="${i}" data-day="${day}" value="${at ? at.start : ''}" aria-label="${esc(b.label)} starts" style="width:7.4rem;padding:0 0.4rem;font-size:var(--text)" ${edit ? '' : 'disabled'}>
      <select class="input" data-bl="${i}" data-day="${day}" aria-label="How long" style="width:5.6rem;padding:0 0.3rem;font-size:var(--text)" ${edit ? '' : 'disabled'}>${[5, 10, 15, 20, 30, 45, 60].map((m) => `<option value="${m}" ${b.len === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></span></div>`; }).join('');
  const week = days.map((d) => `<button class="evrow" data-act="brDay" data-d="${d}" ${d === day ? 'style="background:var(--accent-soft)"' : ''}><span class="when">${esc(DAY_SHORT[weekday(d)])} ${md(d)}</span><span class="what" style="font-weight:400">${esc(breaksText(shiftOn(d), breaksOn(d)))}${db[d] ? '' : ' <span class="muted small">(same as before)</span>'}</span></button>`).join('');
  return `<main class="screen">${nav}
    <div class="chips">${days.map((d) => `<button class="chip" data-act="brDay" data-d="${d}" aria-pressed="${d === day}">${d === t ? 'Today' : esc(DAY_SHORT[weekday(d)]) + ' ' + md(d)}</button>`).join('')}</div>
    <section class="card"><p class="label">${esc(shortDate(day))} · ${esc(range12(sh.start, sh.end))}</p>
      <div class="dragbar" data-span="${span}" data-day="${day}">${placed.map((b) => { const i = bl.findIndex((x) => x.kind === b.kind); return `<button class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" data-drag="${i}" style="left:${(b.left + b.width / 2).toFixed(2)}%" aria-label="${esc(b.label)} at ${esc(t12(b.start))}"><span>${esc(b.label)}</span></button>`; }).join('')}</div>
      <div class="ticks" aria-hidden="true"><span>${esc(t12(sh.start))}</span><span>${esc(t12(sh.end))}</span></div>
      ${rows}
      <p class="muted small" style="margin:0.5rem 0 0">Type a time, or drag one along the bar. ${from ? `Using ${esc(DAY_SHORT[weekday(from)])}’s times until you change one.` : 'Only this day changes.'}</p></section>
    <section class="card"><p class="label">${esc(wkName(wk, thisWk))}</p>${week}</section>
  </main>`;
}
// This week's times: each day, and Change for that day only (a schedule, or her own hours).
export function workWeekHtml() {
  const ready = readyPresets(), t = today(), wk = viewWk(), thisWk = weekStart(t);
  // Up to 8 weeks ahead (Jen, Dec 1): the arrows, Set, and which schedule that week starts.
  const top = `<section class="card stack">${wkNavHtml(wk, thisWk, { set: weekIsSet(wk) })}${wkPickHtml(wk, thisWk, ready.map((p) => ({ id: p.id, text: presetText(p) })), weekFor(wk)?.templateId)}</section>`;
  const days = wkDays(wk).map((d) => {
    const sh = shiftOn(d), off = ptoOn(d), hol = holidayOn(d), full = off.some((u) => u.full);
    const hours = hol ? esc(hol.name) : full ? 'Time off' : sh ? esc(range12(sh.start, sh.end)) : 'Off';
    const pills = hol || full ? '' : wkPills(sh, off.length ? hrs(ptoHours(off)) : '');
    return `<button class="evrow" data-act="changeDay" data-d="${d === st.changeDay ? '' : d}" ${d === st.changeDay ? 'style="background:var(--accent-soft)"' : ''} aria-label="Change ${esc(longDate(d))}"><span class="when" style="width:3rem;${d === t ? 'color:var(--accent)' : ''}">${esc(DAY_SHORT[weekday(d)])}</span><span class="what" style="font-weight:400">${hours}${pills}</span><span class="muted">${icon('edit', 20)}</span></button>`;
  }).join('');
  const cd = st.changeDay, cur = cd && st.overrides[cd], h = st.hoursDraft || {};
  const change = cd ? `<section class="card stack" id="changeday"><h2>${esc(longDate(cd))}</h2><p class="muted" style="margin:0">This day only. The rest of the week stays.</p>
    <div class="stack">${ready.map((p) => `<button class="chip" data-act="dayTo" data-id="${p.id}" aria-pressed="${cur === p.id}">${esc(range12(p.start, p.end))}</button>`).join('')}</div>
    <p class="label" style="margin:0">Or type the hours</p>
    <div class="row" style="flex-wrap:nowrap"><label class="stack" style="gap:0.2rem"><span class="small">Starts</span><input class="input" type="time" step="300" id="hStart" value="${esc(h.start || shiftOn(cd)?.start || '')}"></label>
      <label class="stack" style="gap:0.2rem"><span class="small">Ends</span><input class="input" type="time" step="300" id="hEnd" value="${esc(h.end || shiftOn(cd)?.end || '')}"></label></div>
    <button class="btn" data-act="hoursSave">Save these hours</button>
    ${cur ? `<button class="link" data-act="dayTo" data-id="">Use the week’s schedule</button>` : ''}
    <div class="row"><button class="btn2" data-act="ptoStart" data-d="${cd}">Time off this day</button><button class="btn2" data-act="changeDay" data-d="">Cancel</button></div></section>` : '';
  return `<main class="screen">${top}${change}<section class="card">${days}</section><p class="muted small" style="margin:0">Tap a day to change it. Only that day changes.</p></main>`;
}
// Sunset almanac, with Winter Fridays.
export function workSunHtml() {
  const s = st.settings, t = today(), early = earliestTemplate(readyPresets());
  const alm = almanac(t, 8, { sunsetFor: sunFor, bufferMinutes: s.sunsetBuffer, holyEves: holyDaysBetween(t, addDays(t, 70)) }).map((r) => `<div class="kv"><span>${esc(r.what === 'Friday' ? shortDay(r.date) : r.what)}${r.what === 'Friday' ? '' : `<br><span class="muted small">${esc(shortDay(r.date))}</span>`}</span><span style="text-align:right"><strong>Sunset ${esc(t12(r.sunset))}</strong><br><span class="muted small">Stop by ${esc(t12(r.stopBy))}</span></span></div>`).join('');
  return `<main class="screen">
    <section class="card"><p class="muted small" style="margin-top:0">Sunset at home, and your stop time (${esc(String(s.sunsetBuffer))} min before).</p>${alm}</section>
    <section class="card stack"><p class="label">Winter Fridays</p>
      <p style="margin:0">${s.winterFridays ? `On. Fridays use your earliest schedule${early ? ` (${esc(range12(early.start, early.end))})` : ''}.` : 'Off. Fridays use the week’s schedule.'} Lifehack asks when sunset gets early, and again in spring.</p>
      <button class="btn2" data-act="winter" data-v="${s.winterFridays ? 'spring' : 'yes'}">${s.winterFridays ? 'Turn off now' : 'Turn on now'}</button></section>
  </main>`;
}
// Your schedules: set once.
export function workPresetsHtml() {
  const presets = st.work.presets;
  return `<main class="screen">
    ${presets.map((p) => `<button class="icard" data-act="editPreset" data-id="${p.id}">${icon('briefcase', 26)}<div class="body"><div class="title">${esc(p.name)}</div><div class="muted">${p.start && p.end ? esc(presetText(p)) : 'Not set yet · ' + esc(daysText(workDays(p)))}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
    ${presets.length < MAX_PRESETS ? `<button class="btn2" data-act="addPreset">${icon('plus', 24)} Add a schedule</button>` : `<p class="small muted">That's ${MAX_PRESETS} schedules, the most Lifehack keeps.</p>`}
  </main>`;
}
export function presetHtml() {
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  return `<main class="screen">
    <label class="stack"><span class="label">Starts at</span><input class="input" type="time" step="300" data-act="presetTime" data-field="start" value="${esc(p.start || '')}"></label>
    <label class="stack"><span class="label">Ends at</span><input class="input" type="time" step="300" data-act="presetTime" data-field="end" value="${esc(p.end || '')}"></label>
    ${p.start && p.end && p.end <= p.start ? '<p class="bad">The end time needs to be after the start time.</p>' : ''}
    <section class="card stack"><p class="label">Which days?</p>
      <div class="days7">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<button class="chip" data-act="presetDay" data-d="${d}" aria-pressed="${workDays(p).includes(d)}" aria-label="${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}">${DAY_SHORT[d]}</button>`).join('')}</div>
      <div><strong>${esc(daysText(workDays(p)))}</strong></div>
      ${workDays(p).length ? '' : '<p class="bad">Pick at least one day.</p>'}</section>
    <button class="btn main" data-act="go" data-to="workPresets">Done</button>
    ${st.work.presets.length > 1 ? '<button class="btn2" data-act="deletePreset">Delete this schedule</button>' : p.start || p.end ? '<button class="btn2" data-act="clearPreset">Clear this schedule</button>' : ''}
  </main>`;
}
// ---------- Work → Time off (Fix 25) ----------
// Her hours now, after her planned days, and by the Feast; her days off; how it builds up.
export function timeoffHtml() {
  const p = st.pto, s = p.setup, t = today(), sm = ptoNow(), f = sm.feast;
  const groups = {};
  for (const u of p.used) (groups[u.groupId] ||= []).push(u);
  const list = Object.values(groups).map((l) => l.sort((a, b) => a.date.localeCompare(b.date))).sort((a, b) => b[0].date.localeCompare(a[0].date));
  // Planned: soonest first. Taken: folded away under one bar, most recent first.
  const upcoming = list.filter((l) => l[l.length - 1].date > t).reverse(), past = list.filter((l) => l[l.length - 1].date <= t);
  const groupRow = (l) => {
    const first = l[0].date, last = l[l.length - 1].date, taken = last <= t, hd = l[0].holyDayId && holyDayById(l[0].holyDayId);
    const what = `${hd ? esc(hd.name) + ' · ' : ''}${l.length} work day${l.length === 1 ? '' : 's'} · ${esc(hrs(ptoHours(l)))}${l.length === 1 && !l[0].full ? ' (some hours)' : ''}`;
    return `<div class="billrow"><div class="body"><div class="title">${taken ? '✓ ' : ''}${esc(first === last ? shortDay(first) : `${shortDay(first)} – ${shortDay(last).slice(4)}`)}</div><div class="muted">${what}</div><div><span class="pill ${taken ? 'paid' : 'due'}">${taken ? 'Taken' : 'Planned'}</span></div></div>
      ${!canEdit() ? '' : `<div class="stack" style="gap:0.4rem">${taken ? '' : `<button class="btn2" data-act="ptoChange" data-g="${esc(l[0].groupId)}">Change</button>`}<button class="btn2" data-act="ptoDelete" data-g="${esc(l[0].groupId)}">Delete</button></div>`}</div>`;
  };
  const words = { start: 'What you had', accrual: s.method === 'paycheck' ? 'Paycheck' : 'Built up', yearEnd: s.yearEnd === 'carry' ? 'Dec 31: more than you can carry over' : 'Dec 31: unused time off goes away', used: 'Time off' };
  const detail = st.ptoDetail && (st.ptoDetail !== 'feast' || f) ? `<section class="card"><p class="label">${st.ptoDetail === 'feast' ? 'Up to the Feast' : 'Up to today'}</p>
    ${ledger(s, { pay: st.settings.pay || null, used: p.used, to: st.ptoDetail === 'feast' ? addDays(f.firstDay, -1) : t }).map((r) => `<div class="kv"><span>${esc(shortDay(r.date))}<br><span class="muted small">${words[r.kind]}</span></span><span style="text-align:right"><strong>${r.kind === 'start' ? '' : r.hours > 0 ? '+' : '−'}${esc(hrs(Math.abs(r.hours)))}</strong><br><span class="muted small">${esc(hrs(r.balance))}</span></span></div>`).join('')}
    <button class="btn2" data-act="ptoDetail" data-k="">Close</button></section>` : '';
  const feast = f ? `<button class="foldrow" data-act="ptoDetail" data-k="feast" style="border-top:1px solid var(--line)"><span><strong>By the Feast (${esc(shortDay(f.firstDay))}): ${esc(hrs(f.before))}</strong>
      <div class="muted">${f.planned ? `Feast time off: ${f.workDays} work day${f.workDays === 1 ? '' : 's'} · ${esc(hrs(f.uses))}. Left after: ${esc(hrs(f.left))}.` : `The Feast has ${f.workDays} work day${f.workDays === 1 ? '' : 's'} (${esc(hrs(f.uses))}).`}</div>
      ${f.short ? `<div class="note" style="margin:0.4rem 0 0">${esc(hrs(f.short))} short.</div>` : ''}${f.estimated ? '<div class="muted small">Feast dates are estimated until COGWA publishes them.</div>' : ''}</span><span class="chev">${icon('chevron')}</span></button>` : '';
  return `<main class="screen">
    ${!canEdit() ? '' : `<button class="btn main" data-act="ptoStart">${icon('plus', 24)} Add time off</button>`}
    <section class="card stack"><button class="foldrow" data-act="ptoDetail" data-k="now"><span><span class="label" style="display:block;margin:0">Available hours</span><span class="big">${esc(hrs(sm.now))} now</span></span><span class="chev">${icon('chevron')}</span></button>
      ${sm.planned.length ? `<div class="kv"><span>After your planned days</span><strong>${esc(hrs(sm.afterPlanned))}</strong></div>` : ''}
      ${feast}
      ${sm.needsPay ? '<div class="note" style="margin:0">Set your pay schedule in Settings, so Lifehack knows your paydays.</div>' : ''}</section>
    ${detail}
    <section class="card"><p class="label">Planned</p>${upcoming.length ? upcoming.map(groupRow).join('') : '<p class="muted">None planned.</p>'}<p class="muted small">Nothing comes off your hours until the day arrives.</p></section>
    ${past.length ? `<section class="card"><button class="foldrow" data-act="takenToggle" aria-expanded="${!!st.takenOpen}"><span><span class="label" style="display:block;margin:0">Taken</span><strong>${past.length} time${past.length === 1 ? '' : 's'} · ${esc(hrs(ptoHours(past.flat())))}</strong></span><span class="chev ${st.takenOpen ? 'up' : ''}">${icon('chevron')}</span></button>${st.takenOpen ? past.map(groupRow).join('') : ''}</section>` : ''}
    <section class="card stack"><p class="label">How it builds up</p><div><strong>${esc(ptoRateText(rateOn(s, today())))}</strong>${ratesOf(s).length > 1 ? `<span class="muted"> since ${esc(mdy(rateOn(s, today()).from))}</span>` : ''}</div>
      <div class="muted">A full day off is ${esc(hrs(s.fullDayHours))}. ${esc(yearEndText(s))}</div>
      <div class="muted">${p.holidays.length ? `${p.holidays.length} company holiday${p.holidays.length === 1 ? '' : 's'}` : 'No company holidays yet'}</div>
      ${!canEdit() ? '' : '<button class="btn2" data-act="ptoSetupOpen">Change</button>'}</section>
  </main>`;
}
export function ptoSetupHtml() {
  const d = st.ptoDraft, t = d.text;
  const chip = (k, v, l) => `<button class="chip" data-act="ptoSet" data-k="${k}" data-v="${v}" aria-pressed="${String(d[k]) === String(v)}">${esc(l)}</button>`;
  const field = (k, label, hint = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-pf="${k}" inputmode="decimal" value="${esc(t[k] ?? '')}">${hint ? `<span class="muted small">${hint}</span>` : ''}</label>`;
  const days = [...Array.from({ length: 28 }, (_, i) => [i + 1, String(i + 1)]), [-1, 'The last day']];
  const p = st.pto;
  return `<main class="screen">
    <section class="card stack"><p class="label">How it builds up</p><div class="stack">${METHODS.map((m) => chip('method', m.id, m.label)).join('')}</div>
      ${d.method === 'monthly' ? `<label class="stack"><span>On day</span><select class="input" id="ptoDay">${days.map(([v, l]) => `<option value="${v}" ${d.monthDay === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      ${d.method === 'paycheck' ? `<p class="muted small" style="margin:0">${st.settings.pay ? `Uses your pay schedule (${esc(describePay(st.settings.pay).replace(/^\w/, (c) => c.toLowerCase()))}), so you never type paydays.` : 'Uses your pay schedule. Set it in Settings → Pay schedule first.'}</p>` : ''}</section>
    <section class="card stack">${field('each', 'Hours each time', 'For example 80 once a year, 6.67 a month, or 3.08 a paycheck.')}
      ${st.pto.setup ? `<label class="stack"><span class="label">This rate starts</span><input class="input" type="date" data-pf="from" value="${esc(t.from || '')}" min="${esc(st.pto.setup.startDate)}"><span class="muted small">Today, unless it changed on another day, like a work anniversary. Hours before it keep their old rate.</span></label>
      ${ratesOf(st.pto.setup).length > 1 ? `<div class="stack" style="gap:0.2rem"><span class="label" style="margin:0">Your rates</span>${ratesOf(st.pto.setup).map((r) => `<span class="small">${esc(ptoRateText(r))}, from ${esc(mdy(r.from))}</span>`).join('')}</div>` : ''}` : ''}
      ${field('now', 'Hours I have now', st.pto.setup ? 'Change this only to match your pay stub. Then Lifehack counts from today, from your number.' : 'From your pay stub or HR. Everything after today counts from this.')}
      ${field('full', 'A full day off is (hours)')}</section>
    <section class="card stack"><p class="label">At the end of the year (Dec 31)</p>
      <div class="stack">${[['reset', 'Resets (lose unused)'], ['cap', 'Carry over some hours'], ['all', 'Roll over all unused']].map(([v, l]) => chip('carry', v, l)).join('')}</div>
      ${d.carry === 'cap' ? field('max', 'Carry over up to (hours)') : ''}</section>
    <section class="card stack"><p class="label">Company holidays</p><p class="muted small" style="margin:0">Days off that never use time off, from your employer's holiday calendar.</p>
      ${p.holidays.map((h) => `<div class="kv"><span>${esc(h.name)}<br><span class="muted small">${esc(shortDay(h.date))}</span></span><button class="btn2" data-act="holRemove" data-id="${esc(h.id)}">Remove</button></div>`).join('')}
      <input class="input" data-hf="name" placeholder="Name, like Labor Day" value="${esc(st.holDraft?.name || '')}" aria-label="Holiday name">
      <input class="input" data-hf="date" type="date" value="${esc(st.holDraft?.date || '')}" aria-label="Holiday date"><button class="btn2" data-act="holAdd">${icon('plus', 22)} Add a holiday</button></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="ptoSave">Save</button>
  </main>`;
}
export function ptoAddHtml() {
  const a = st.ptoAdd, s = st.pto.setup, t = today();
  let body = '';
  if (a.step === 'kind') {
    body = `<h2>What is it for?</h2><button class="btn main" data-act="ptoKind" data-k="holy">For a holy day</button><button class="btn2" data-act="ptoKind" data-k="other">Other time off</button>`;
  } else if (a.step === 'holy') {
    const f = comingFeast(t);
    const others = holyDaysBetween(t, addDays(t, 400)).filter((h) => !['tabernacles', 'lgd'].includes(h.key));
    const btn = (h, label, sub, main) => `<button class="${main ? 'btn main' : 'btn2'}" data-act="ptoHoly" data-id="${h}" style="flex-direction:column">${esc(label)}<span class="small" style="font-weight:400">${esc(sub)}</span></button>`;
    body = `<h2>Which holy day?</h2>${f ? btn(f.id, 'Feast of Tabernacles and the Last Great Day', `${shortDay(f.start)} – ${shortDay(f.end).slice(4)}`, true) : ''}${others.map((h) => btn(h.id, h.name, shortDay(h.date))).join('')}`;
  } else if (a.step === 'other') {
    body = `<h2>Which days?</h2><label class="stack"><span class="label">First day</span><input class="input" type="date" data-af="first" value="${esc(a.first || '')}"></label>
      <label class="stack"><span class="label">Last day</span><input class="input" type="date" data-af="last" value="${esc(a.last || '')}"><span class="muted small">Leave it empty for one day.</span></label><button class="btn main" data-act="ptoRange">Next</button>`;
  } else {
    const one = a.days.length === 1, tot = planTotal(a.days, s.fullDayHours, one && a.some ? a.someHours : null);
    const ends = a.holyId?.endsWith('-tabernacles') ? `<div class="row"><button class="btn2" data-act="ptoEnd" data-k="before" data-d="1">+ Day before</button><button class="btn2" data-act="ptoEnd" data-k="before" data-d="-1">− First day</button></div>
      <div class="row"><button class="btn2" data-act="ptoEnd" data-k="after" data-d="1">+ Day after</button><button class="btn2" data-act="ptoEnd" data-k="after" data-d="-1">− Last day</button></div>` : '';
    const some = one ? `<div class="row" role="group" aria-label="How much">${[['full', 'Full day'], ['some', 'Some hours']].map(([k, l]) => `<button class="chip" data-act="ptoSome" data-k="${k}" aria-pressed="${(k === 'some') === !!a.some}">${l}</button>`).join('')}</div>
      ${a.some ? `<div class="row" style="align-items:center"><button class="btn2" data-act="ptoHalf" data-d="-50" aria-label="Half an hour less">−</button><strong class="big">${esc(hrs(a.someHours))}</strong><button class="btn2" data-act="ptoHalf" data-d="50" aria-label="Half an hour more">+</button></div>` : ''}` : '';
    const twice = a.days.filter((d) => d.work && ptoOn(d.date).some((u) => u.groupId !== a.groupId));
    const hd = a.holyId && holyDayById(a.holyId);
    body = `<h2>Which days use time off?</h2>${hd ? `<p class="muted" style="margin:0">${esc(hd.key === 'tabernacles' ? 'Feast of Tabernacles and the Last Great Day' : hd.name)}</p>` : ''}${ends}${some}
      <section class="card">${a.days.map((d, i) => { const hol = holidayOn(d.date); return `<div class="kv"><span>${esc(shortDay(d.date))}${hol ? `<br><span class="muted small">${esc(hol.name)}</span>` : ''}</span><span class="row" style="flex-wrap:nowrap" role="group" aria-label="Work day on ${esc(longDate(d.date))}?"><button class="chip" data-act="ptoFlip" data-i="${i}" data-v="1" aria-pressed="${d.work}">Yes</button><button class="chip" data-act="ptoFlip" data-i="${i}" data-v="0" aria-pressed="${!d.work}">No</button></span></div>`; }).join('')}
      <p class="muted small">Work day? Filled in from your schedule. Days you're off and company holidays start as No.</p></section>
      <div class="big">${esc(tot.text)}</div>${twice.length ? `<div class="note">You already have time off on ${esc(twice.map((d) => shortDay(d.date)).join(', '))}.</div>` : ''}
      <button class="btn main" data-act="ptoAddSave">Save</button>`;
  }
  return `<main class="screen">${body}<button class="btn2" data-act="ptoBack">${a.step === 'kind' || (a.direct && a.step === 'days') ? 'Cancel' : 'Back'}</button></main>`;
}
// ---------- Work: a day changed by hand, breaks on the bar, time off ----------
// The "which days use time off" step, filled in from her schedule and company holidays.
function ptoDaysStep(a) {
  const days = guessDays(a.first, a.last, ptoWorkday);
  if (a.keep) for (const d of days) d.work = a.keep.has(d.date);
  return { ...a, keep: null, step: 'days', days, someHours: a.someHours || 200 };
}
// Dec 31 (Jen, Nov 29): resets, carries over up to some hours, or rolls over all of it.
// Settings → Time off (Jen, Nov 29): a set-once setting, so it's in Settings too.
export function ptoSettingsLine() {
  const s = st.pto?.setup;
  if (!s) return 'Not set yet';
  return `${ptoRateText(rateOn(s, today()))} · ${yearEndText(s)}`;
}
const yearEndText = (s) => ({ reset: 'Dec 31: resets, unused time off goes away.', cap: `Dec 31: carries over up to ${hrs(s.carryMax)}.`, all: 'Dec 31: all unused time off rolls over.' })[yearEndOf(s)];
const yearEndOf = (s) => (s.yearEnd !== 'carry' ? 'reset' : s.carryMax != null ? 'cap' : 'all');
// "3.08 hrs each paycheck", "6.67 hrs on day 15 of each month", "80 hrs each Jan 1"
const ptoRateText = (r) => `${hrs(r.hoursEach)} ${r.method === 'paycheck' ? 'each paycheck' : r.method === 'monthly' ? (r.monthDay === -1 ? 'on the last day of each month' : `on day ${r.monthDay || 1} of each month`) : 'each Jan 1'}`;
const freshDraft = (s) => {
  if (!s) return { ...DEFAULT_SETUP, carry: yearEndOf(DEFAULT_SETUP), text: { each: '', now: '', full: '8', max: '', from: today() } };
  const r = rateOn(s, today()), now = String((ptoNow().now + ptoHours(ptoOn(today()))) / 100);
  return { ...s, method: r.method, monthDay: r.monthDay, hoursEach: r.hoursEach, carry: yearEndOf(s), nowWas: now,
    text: { each: String(r.hoursEach / 100), now, full: String(s.fullDayHours / 100), max: s.carryMax == null ? '' : String(s.carryMax / 100), from: today() } };
};
export async function workAction(act, b) {
  if (act === 'viewOnly') { toast(VIEW_ONLY); return true; }
  const d = b.dataset, t = today();
  switch (act) {
    case 'changeDay':
      st.changeDay = d.d || null; st.hoursDraft = null; render();
      if (st.changeDay) document.getElementById('changeday')?.scrollIntoView({ block: 'start' });
      return true;
    case 'workWeekBar': st.weekOpen = !st.weekOpen; render(); return true;
    case 'brDay': st.brDay = d.d; render(); return true;
    case 'hoursSave': {
      const iso = st.changeDay, before = st.overrides[iso] || '';
      const r = cleanHours(document.getElementById('hStart')?.value, document.getElementById('hEnd')?.value);
      if (r.error) { st.hoursDraft = { start: document.getElementById('hStart')?.value, end: document.getElementById('hEnd')?.value }; toast(r.error); return true; }
      await changeDay(iso, r); st.changeDay = null; st.hoursDraft = null;
      offerUndo(`${shortDay(iso)}: ${range12(r.start, r.end)}.`, () => changeDay(iso, before));
      render(); return true;
    }
    case 'dayTo': {
      const iso = st.changeDay, before = st.overrides[iso] || '';
      await changeDay(iso, d.id || ''); st.changeDay = null;
      offerUndo(d.id ? `${shortDay(iso)} changed.` : `${shortDay(iso)} uses the week’s schedule again.`, () => changeDay(iso, before));
      render(); return true;
    }
    case 'ptoSetupOpen': st.ptoDraft = store.startFrom(freshDraft(st.pto.setup), PTO_ID); st.holDraft = null; st.ptoBack = d.back || (st.pto.setup ? 'timeoff' : 'work'); set({ screen: 'ptoSetup', msg: '' }); return true;
    case 'ptoSet': st.ptoDraft[d.k] = d.v; render(); return true;
    case 'ptoSave': {
      const dr = st.ptoDraft, tx = dr.text;
      const cap = dr.carry === 'cap', each = parseHours(tx.each), now = parseHours(tx.now), full = parseHours(tx.full), max = cap ? parseHours(tx.max) : null;
      if (each == null || now == null || !full) return set({ msg: 'Type each number of hours as a number, like 6.67.' }), true;
      if (cap && !(max > 0)) return set({ msg: 'Type how many hours can carry over, like 40.' }), true;
      const r = saveSetup(st.pto.setup, { method: dr.method, monthDay: dr.monthDay ?? 1, hoursEach: each, from: tx.from, nowHours: now, nowWas: dr.nowWas == null ? null : parseHours(dr.nowWas), fullDayHours: full, yearEnd: dr.carry === 'reset' ? 'reset' : 'carry', carryMax: cap ? max : null }, t);
      if (r.error) return set({ msg: r.error }), true;
      await store.put('pto', r.setup, { id: PTO_ID, from: dr });
      st.pto.setup = r.setup; st.ptoDraft = null;
      toast(r.restart ? 'Saved. Your hours count from today.' : 'Saved.');
      set({ screen: st.ptoBack === 'settings' ? 'settings' : 'timeoff', msg: '' }); return true;
    }
    case 'holAdd': {
      const h = st.holDraft || {}, name = (h.name || '').trim().slice(0, 60);
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(h.date || '')) return toast('Type the holiday’s name and pick its day.'), true;
      const id = await store.put('company_holidays', { name, date: h.date }, { date: h.date });
      st.pto.holidays = [...st.pto.holidays, { id, name, date: h.date }].sort((x, y) => x.date.localeCompare(y.date));
      st.holDraft = null; render(); return true;
    }
    case 'holRemove': {
      const h = st.pto.holidays.find((x) => x.id === d.id);
      await store.remove(h.id); st.pto.holidays = st.pto.holidays.filter((x) => x.id !== h.id);
      offerUndo(`Removed ${h.name}.`, async () => { await store.put('company_holidays', { name: h.name, date: h.date }, { id: h.id, date: h.date }); await loadPto(); });
      render(); return true;
    }
    case 'ptoDetail': st.ptoDetail = d.k || null; render(); return true;
    case 'takenToggle': st.takenOpen = !st.takenOpen; render(); return true;
    case 'ptoStart': {
      if (!st.pto.setup) { toast('First, set up how your time off builds up.'); st.ptoDraft = freshDraft(null); set({ screen: 'ptoSetup', msg: '' }); return true; }
      const back = ['work', 'workWeek', 'calendar'].includes(st.screen) ? st.screen : 'timeoff';
      st.changeDay = null; st.ptoDetail = null;
      st.ptoAdd = d.d ? ptoDaysStep({ first: d.d, last: d.d, back, direct: true }) : { step: 'kind', back };
      set({ screen: 'ptoAdd' }); return true;
    }
    case 'ptoKind': st.ptoAdd = { step: d.k, back: st.ptoAdd.back }; render(); return true;
    case 'ptoBack': {
      const a = st.ptoAdd;
      if (a.step === 'kind' || (a.direct && a.step === 'days')) { st.ptoAdd = null; set({ screen: a.back }); return true; }
      st.ptoAdd = { step: a.step === 'days' ? (a.holyId ? 'holy' : 'other') : 'kind', back: a.back, first: a.holyId ? '' : a.first, last: a.holyId ? '' : a.last };
      render(); return true;
    }
    case 'ptoHoly': {
      const h = holyDayById(d.id), f = comingFeast(t);
      const r = h.key === 'tabernacles' ? { first: f.start, last: f.end } : { first: h.date, last: h.date };
      st.ptoAdd = ptoDaysStep({ ...r, holyId: h.id, before: 0, after: 0, back: st.ptoAdd.back }); render(); return true;
    }
    case 'ptoEnd': {
      const a = st.ptoAdd, f = comingFeast(t), next = { before: a.before, after: a.after };
      next[d.k] += Number(d.d);
      const r = feastRange(f, next);
      if (r.first > r.last) return true;
      const keep = new Map(a.days.map((x) => [x.date, x.work]));
      const step = ptoDaysStep({ ...a, ...next, ...r });
      for (const x of step.days) if (keep.has(x.date)) x.work = keep.get(x.date); // her own Yes/No stays
      st.ptoAdd = step; render(); return true;
    }
    case 'ptoRange': {
      const a = st.ptoAdd, first = a.first, last = a.last || a.first;
      if (!first) return toast('Pick the first day.'), true;
      if (last < first) return toast('The last day needs to be on or after the first day.'), true;
      if (addDays(first, 62) < last) return toast('That’s more than two months. Add it in parts.'), true;
      st.ptoAdd = ptoDaysStep({ ...a, first, last }); render(); return true;
    }
    case 'ptoFlip': st.ptoAdd.days[Number(d.i)].work = d.v === '1'; render(); return true;
    case 'ptoSome': st.ptoAdd.some = d.k === 'some'; render(); return true;
    case 'ptoHalf': { const a = st.ptoAdd; a.someHours = Math.min(st.pto.setup.fullDayHours, Math.max(50, a.someHours + Number(d.d))); render(); return true; }
    case 'ptoAddSave': {
      const a = st.ptoAdd, s0 = st.pto.setup, one = a.days.length === 1, some = one && a.some;
      const work = a.days.filter((x) => x.work);
      if (!work.length && !a.groupId) return toast('No work days picked, so there’s nothing to save.'), true;
      const twice = work.filter((x) => ptoOn(x.date).some((u) => u.groupId !== a.groupId));
      if (twice.length && !confirm(`You already have time off on ${twice.map((x) => shortDay(x.date)).join(', ')}. Add this too?`)) return true;
      const groupId = a.groupId || store.newRecordId();
      const old = st.pto.used.filter((u) => u.groupId === groupId);
      for (const u of old) await store.remove(u.id);
      const added = [];
      for (const x of work) {
        const data = { date: x.date, hours: some ? a.someHours : s0.fullDayHours, full: !some, groupId, holyDayId: a.holyId || null, note: '' };
        added.push({ ...data, id: await store.put('pto_used', data, { date: x.date }) });
      }
      st.pto.used = [...st.pto.used.filter((u) => u.groupId !== groupId), ...added];
      const tot = planTotal(a.days, s0.fullDayHours, some ? a.someHours : null);
      offerUndo(old.length ? `Changed: ${tot.text}.` : `Saved ${tot.text}.`, async () => {
        for (const u of added) await store.remove(u.id);
        for (const u of old) { const { id, ...data } = u; await store.put('pto_used', data, { id, date: u.date }); }
        await loadPto();
      });
      st.ptoAdd = null; set({ screen: ['work', 'workWeek', 'calendar'].includes(a.back) ? a.back : 'timeoff' }); return true;
    }
    case 'ptoChange': {
      const l = st.pto.used.filter((u) => u.groupId === d.g).sort((x, y) => x.date.localeCompare(y.date));
      const first = l[0].date, last = l[l.length - 1].date, hd = l[0].holyDayId && holyDayById(l[0].holyDayId);
      const f = hd?.key === 'tabernacles' ? comingFeast(first) : null;
      const ends = f ? { before: daysBetween(first, f.start), after: daysBetween(f.end, last) } : {};
      st.ptoAdd = ptoDaysStep({ first, last, holyId: l[0].holyDayId || null, groupId: d.g, keep: new Set(l.map((u) => u.date)), some: l.length === 1 && !l[0].full, someHours: l[0].hours, back: 'timeoff', direct: true, ...ends });
      set({ screen: 'ptoAdd' }); return true;
    }
    case 'ptoDelete': {
      const l = st.pto.used.filter((u) => u.groupId === d.g);
      for (const u of l) await store.remove(u.id);
      st.pto.used = st.pto.used.filter((u) => u.groupId !== d.g);
      offerUndo(`Deleted ${l.length} day${l.length === 1 ? '' : 's'} of time off.`, async () => {
        for (const u of l) { const { id, ...data } = u; await store.put('pto_used', data, { id, date: u.date }); }
        await loadPto();
      });
      render(); return true;
    }
  }
  return false;
}

// Taps handled by name. The router looks a tap up here before asking `act`.
const taps = {
  pickWeek: async (b, act) => { await chooseWeek(b.dataset.id, b.dataset.wk || weekStart(today())); return render(); },
  // Back or ahead a week on This week's times and Breaks and lunch.
  wkMove: async (b) => { st.wkAt = wkClamp(addDays(viewWk(), 7 * Number(b.dataset.n)), weekStart(today())); st.changeDay = null; st.hoursDraft = null; st.brDay = null; return render(); },
  editPreset: async (b, act) => set({ screen: 'preset', editPreset: b.dataset.id }),
  clearPreset: async (b, act) => clearPreset(st.editPreset),
  addPreset: async (b, act) => addPreset(),
  presetDay: async (b, act) => {
    const p = st.work.presets.find((x) => x.id === st.editPreset), d = Number(b.dataset.d);
    const days = new Set(workDays(p));
    if (days.has(d)) days.delete(d); else days.add(d);
    p.days = [...days].sort();
    await saveWork(); return render();
  },
  deletePreset: async (b, act) => {
    const p = st.work.presets.find((x) => x.id === st.editPreset);
    if (!confirm(`Delete ${p.name}? A week that uses it will ask again which schedule it uses.`)) return;
    return deletePreset(p.id);
  },
  winter: async (b, act) => {
    const fri = addDays(today(), (5 - weekday(today()) + 7) % 7);
    if (b.dataset.v === 'yes') st.settings.winterFridays = true;
    if (b.dataset.v === 'spring') st.settings.winterFridays = false;
    st.settings.winterAnswered = fri; // ask at most once per Friday
    await store.saveSettings(st.settings); return render();
  },
};

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: async () => { await loadWork(); await loadPto(); },
  screens: {
    work: { tab: 'more', draw: () => withMenu('Work', 'briefcase', workHtml(), 'more') },
    timeoff: { tab: 'more', draw: () => withMenu('Time off', 'calendar', timeoffHtml(), 'work') },
    ptoSetup: { tab: 'more', draw: () => withMenu('How time off builds up', 'calendar', ptoSetupHtml(), st.ptoBack || (st.pto.setup ? 'timeoff' : 'work')) },
    ptoAdd: { tab: 'more', draw: () => withMenu('Add time off', 'plus', ptoAddHtml(), st.ptoAdd?.back || 'timeoff') },
    workBreaks: { tab: 'more', draw: () => withMenu('Breaks and lunch', 'cup', workBreaksHtml(), 'work') },
    workWeek: { tab: 'more', draw: () => withMenu('This week’s times', 'clock', workWeekHtml(), 'work') },
    workSun: { tab: 'more', draw: () => withMenu('Sunset almanac', 'sunset', workSunHtml(), 'work') },
    workPresets: { tab: 'more', draw: () => withMenu('Your schedules', 'gear', workPresetsHtml(), 'work') },
    preset: { tab: 'more', draw: () => withMenu(st.work.presets.find((p) => p.id === st.editPreset)?.name || 'Schedule', 'briefcase', presetHtml(), 'workPresets') },
  },
  taps,
  // Its other taps: true when one was handled.
  act: workAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['pickWeek', 'editPreset', 'clearPreset', 'addPreset', 'presetDay', 'deletePreset', 'winter', 'changeDay', 'dayTo', 'hoursSave', 'ptoSetupOpen', 'ptoSave', 'holAdd', 'holRemove', 'ptoStart', 'ptoAddSave', 'ptoChange', 'ptoDelete'],
};
