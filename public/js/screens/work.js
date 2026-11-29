// Work: weeks, schedules, a changed day, breaks, time off.
// Part of the screens (public/js/app.js is the router).
import { daysText, workDays, DEFAULT_BLOCKS, weekStart, shiftFor, isWorkday, DAY_SHORT, dayBlocks, earliestTemplate, almanac, timeChoices } from '../core/work.js';
import * as store from '../core/store.js';
import { addDays, weekday, longDate, hhmmToMinutes, daysBetween, mdy } from '../core/dates.js';
import { summary as ptoSummaryOf, hrs, ledger, METHODS, planTotal, guessDays, DEFAULT_SETUP, parseHours, feastRange, ratesOf, rateOn, saveSetup } from '../core/pto.js';
import { icon } from '../icons.js';
import { sunsetLocal } from '../core/sunset.js';
import { holyDaysBetween, holyDayById, comingFeast } from '../core/holydays.js';
import { describePay } from '../core/pay.js';
import { range12, t12 } from './today.js';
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
  for (const r of (await store.range('work_weeks', addDays(wk, -8), addDays(wk, 15))).sort((a, b) => weekday(b.date) - weekday(a.date))) {
    const k = weekStart(r.date);
    st.weeks[k] = r.data; (st.weekIds[k] ||= []).push(r.id);
  }
  // Days she changed by hand (work_days), from last week to a year ahead.
  st.overrides = {}; st.overrideIds = {};
  for (const r of await store.range('work_days', addDays(wk, -7), addDays(wk, 400))) { st.overrides[r.date] = r.data.templateId; st.overrideIds[r.date] = r.id; }
}
// Which schedule a day uses: the week's, a day she changed, or winter Fridays.
export const weekFor = (iso) => { const w = st.weeks[weekStart(iso)]; return w && readyPresets().some((p) => p.id === w.templateId) ? w : null; };
export const shiftOn = (iso, week = weekFor(iso)) => shiftFor(iso, { templates: readyPresets(), week, overrides: st.overrides, winterFridays: !!st.settings.winterFridays });
export async function changeDay(iso, templateId) {
  if (templateId) {
    st.overrides[iso] = templateId;
    st.overrideIds[iso] = await store.put('work_days', { templateId }, { id: st.overrideIds[iso] || 'day-' + iso, date: iso });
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
  set({ screen: 'work' });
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
  // Her usual schedule: what time off assumes for weeks she hasn't set yet.
  if (st.work.usualId !== templateId) { st.work.usualId = templateId; await saveWork(); }
}
export function workHtml() {
  const presets = st.work.presets, ready = readyPresets(), s = st.settings, t = today();
  const wk = weekStart(t), week = st.weeks[wk];
  const rows = presets.map((p) => `<button class="icard" data-act="editPreset" data-id="${p.id}">${icon('briefcase', 26)}<div class="body"><div class="title">${esc(p.name)}</div>
      <div class="muted">${p.start && p.end ? esc(presetText(p)) : 'Not set yet · ' + esc(daysText(workDays(p)))}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('');
  const weekBtns = ready.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}" aria-pressed="${week?.templateId === p.id}">${esc(presetText(p))}</button>`).join('');
  // This week, Sunday to Saturday, each day with Change (that day only).
  const days = week ? [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(wk, i)).map((d) => {
    const sh = shiftOn(d), off = ptoOn(d), hol = holidayOn(d), full = off.some((u) => u.full);
    const hours = hol ? esc(hol.name) : full ? 'Time off' : sh ? esc(range12(sh.start, sh.end)) : 'Off';
    const pills = hol || full ? '' : `${sh?.why === 'winter' ? ' <span class="pill paid">Winter Friday</span>' : ''}${sh?.why === 'changed' ? ' <span class="pill due">Changed</span>' : ''}${off.length ? ` <span class="pill due">${esc(hrs(ptoHours(off)))} off</span>` : ''}`;
    return `<div class="weekrow ${d === t ? 'now' : ''}"><span class="d">${esc(DAY_SHORT[weekday(d)])}</span><span class="h">${hours}${pills}</span>${!canEdit() ? '' : `<button class="btn2" data-act="changeDay" data-d="${d}" aria-label="Change ${esc(longDate(d))}">Change</button>`}</div>`;
  }).join('') : '';
  const cd = st.changeDay, cdSet = cd && st.overrides[cd];
  const change = cd ? `<section class="card stack" id="changeday"><h2>${esc(longDate(cd))}</h2><p class="muted">Pick hours for this day only. The rest of the week stays.</p>
    <div class="stack">${ready.map((p) => `<button class="chip" data-act="dayTo" data-id="${p.id}" aria-pressed="${cdSet === p.id}">${esc(range12(p.start, p.end))}</button>`).join('')}</div>
    ${cdSet ? '<button class="btn2" data-act="dayTo" data-id="">Use the week’s schedule</button>' : ''}
    <button class="btn2" data-act="ptoStart" data-d="${cd}">Take time off this day</button><button class="btn2" data-act="changeDay" data-d="">Cancel</button></section>` : '';
  // Breaks and lunch on a bar she can tap or drag; the buttons move them too.
  const tpl = ready.find((p) => p.id === week?.templateId) || ready[0];
  const bl = tpl ? dayBlocks(tpl, st.work.blocks) : [];
  const dragbar = tpl ? `<div class="dragbar" data-span="${hhmmToMinutes(tpl.end) - hhmmToMinutes(tpl.start)}">${bl.map((b) => { const i = st.work.blocks.findIndex((x) => x.kind === b.kind); return `<button class="blk ${b.kind === 'lunch' ? 'lunch' : ''} ${st.blockSel === i ? 'sel' : ''}" data-drag="${i}" style="left:${(b.left + b.width / 2).toFixed(2)}%" aria-label="${esc(b.label)} at ${esc(t12(b.start))}"><span>${esc(b.label)}</span></button>`; }).join('')}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(tpl.start))}</span><span>${esc(t12(tpl.end))}</span></div>` : '';
  const blockRows = st.work.blocks.map((b, i) => {
    const lens = [10, 15, 30, 45, 60].map((m) => `<button class="chip" data-act="blockLen" data-i="${i}" data-m="${m}" aria-pressed="${b.len === m}">${m} min</button>`).join('');
    const after = `${Math.floor(b.after / 60)} hr${b.after % 60 ? ' ' + (b.after % 60) + ' min' : ''}`;
    const at = bl.find((x) => x.kind === b.kind);
    return `<div class="stack ${st.blockSel === i ? 'blocksel' : ''}" style="padding:0.6rem 0;border-top:1px solid var(--line)"><div><strong>${esc(b.label)}</strong>${tpl ? ` · ${at ? esc(at.len >= 30 ? range12(at.start, at.end) : t12(at.start)) : 'doesn’t fit'}` : ''} · ${esc(after)} after you start</div>
      <div class="row"><button class="btn2" data-act="blockMove" data-i="${i}" data-d="-15">15 min earlier</button><button class="btn2" data-act="blockMove" data-i="${i}" data-d="15">15 min later</button></div>
      <div class="row">${lens}</div></div>`;
  }).join('');
  const early = earliestTemplate(ready);
  // Time off: one line here; Work → Time off has the rest.
  const sm = st.pto.setup ? ptoNow() : null, f = sm?.feast;
  const ptoLine = sm ? `<button class="icard" data-act="go" data-to="timeoff">${icon('calendar', 28)}<div class="body"><div class="title">Time off · ${esc(hrs(sm.now))} now</div><div class="muted">${f ? `By the Feast: ${esc(hrs(f.left))} left after it${f.short ? ' · ' + esc(hrs(f.short)) + ' short' : ''}` : ''}</div></div><span class="chev">${icon('chevron')}</span></button>`
    : `<button class="icard" data-act="${!canEdit() ? 'viewOnly' : 'ptoSetupOpen'}" data-what="Setting up time off">${icon('calendar', 28)}<div class="body"><div class="title">Time off</div><div class="muted">Set up how your time off builds up once, and see your hours now and by the Feast.</div></div><span class="chev">${icon('chevron')}</span></button>`;
  // Sunset almanac: the next 8 Fridays and any holy-day evenings among them.
  const h = s.home, sunFor = (d) => sunsetLocal(d, h.lat, h.lng, h.timeZone);
  const alm = almanac(t, 8, { sunsetFor: sunFor, bufferMinutes: s.sunsetBuffer, holyEves: holyDaysBetween(t, addDays(t, 70)) }).map((r) => `<div class="kv"><span>${esc(r.what === 'Friday' ? shortDay(r.date) : r.what)}${r.what === 'Friday' ? '' : `<br><span class="muted small">${esc(shortDay(r.date))}</span>`}</span><span style="text-align:right"><strong>Sunset ${esc(t12(r.sunset))}</strong><br><span class="muted small">Stop by ${esc(t12(r.stopBy))}</span></span></div>`).join('');
  return `<main class="screen">
    ${holyEveQuestion()}
    ${change}
    <section class="card stack"><p class="label">This week</p>${ready.length ? `${days ? `<div>${days}</div>` : ''}<p class="label" style="margin:0.4rem 0 0">Which start this week?</p><div class="stack">${weekBtns}</div>` : '<p class="muted">Set up your schedules below first.</p>'}</section>
    ${ptoLine}
    <p class="label" style="margin:0.4rem 0 0">Your schedules</p>${rows}
    ${presets.length < MAX_PRESETS ? `<button class="btn2" data-act="addPreset">${icon('plus', 24)} Add a schedule</button>` : `<p class="small muted">That's ${MAX_PRESETS} schedules, the most Lifehack keeps.</p>`}
    <section class="card stack"><p class="label">Winter Fridays</p>
      <p>${s.winterFridays ? `On. Fridays use your earliest schedule${early ? ` (${esc(range12(early.start, early.end))})` : ''}.` : 'Off. Fridays use the week’s schedule.'} Lifehack asks when sunset gets early, and again in spring.</p>
      <button class="btn2" data-act="winter" data-v="${s.winterFridays ? 'spring' : 'yes'}">${s.winterFridays ? 'Turn off now' : 'Turn on now'}</button></section>
    <section class="card"><p class="label">Sunset almanac</p><p class="muted small" style="margin-top:0">Sunset at home, and your stop time (${esc(String(s.sunsetBuffer))} min before).</p>${alm}</section>
    <section class="card"><p class="label">Breaks and lunch</p><p class="muted small">The same for every schedule. Tap one, or drag it along the bar. The buttons move it too.</p>${dragbar}${blockRows}</section>
  </main>`;
}
export function presetHtml() {
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  const opts = (sel) => '<option value="">Choose a time</option>' + timeChoices().map((t) => `<option value="${t}" ${t === sel ? 'selected' : ''}>${esc(t12(t))}</option>`).join('');
  return `<main class="screen">
    <label class="stack"><span class="label">Starts at</span><select class="input" data-act="presetTime" data-field="start">${opts(p.start)}</select></label>
    <label class="stack"><span class="label">Ends at</span><select class="input" data-act="presetTime" data-field="end">${opts(p.end)}</select></label>
    ${p.start && p.end && p.end <= p.start ? '<p class="bad">The end time needs to be after the start time.</p>' : ''}
    <section class="card stack"><p class="label">Which days?</p>
      <div class="days7">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<button class="chip" data-act="presetDay" data-d="${d}" aria-pressed="${workDays(p).includes(d)}" aria-label="${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}">${DAY_SHORT[d]}</button>`).join('')}</div>
      <div><strong>${esc(daysText(workDays(p)))}</strong></div>
      ${workDays(p).length ? '' : '<p class="bad">Pick at least one day.</p>'}</section>
    <button class="btn main" data-act="go" data-to="work">Done</button>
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
      ${d.method === 'paycheck' ? `<p class="muted small" style="margin:0">${st.settings.pay ? `Uses your pay schedule (${esc(describePay(st.settings.pay).toLowerCase())}), so you never type paydays.` : 'Uses your pay schedule. Set it in Settings → Pay schedule first.'}</p>` : ''}</section>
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
      st.changeDay = d.d || null; render();
      if (st.changeDay) document.getElementById('changeday')?.scrollIntoView({ block: 'start' });
      return true;
    case 'dayTo': {
      const iso = st.changeDay, before = st.overrides[iso] || '';
      await changeDay(iso, d.id || ''); st.changeDay = null;
      offerUndo(d.id ? `${shortDay(iso)} changed.` : `${shortDay(iso)} uses the week’s schedule again.`, () => changeDay(iso, before));
      render(); return true;
    }
    case 'ptoSetupOpen': st.ptoDraft = freshDraft(st.pto.setup); st.holDraft = null; st.ptoBack = d.back || (st.pto.setup ? 'timeoff' : 'work'); set({ screen: 'ptoSetup', msg: '' }); return true;
    case 'ptoSet': st.ptoDraft[d.k] = d.v; render(); return true;
    case 'ptoSave': {
      const dr = st.ptoDraft, tx = dr.text;
      const cap = dr.carry === 'cap', each = parseHours(tx.each), now = parseHours(tx.now), full = parseHours(tx.full), max = cap ? parseHours(tx.max) : null;
      if (each == null || now == null || !full) return set({ msg: 'Type each number of hours as a number, like 6.67.' }), true;
      if (cap && !(max > 0)) return set({ msg: 'Type how many hours can carry over, like 40.' }), true;
      const r = saveSetup(st.pto.setup, { method: dr.method, monthDay: dr.monthDay ?? 1, hoursEach: each, from: tx.from, nowHours: now, nowWas: dr.nowWas == null ? null : parseHours(dr.nowWas), fullDayHours: full, yearEnd: dr.carry === 'reset' ? 'reset' : 'carry', carryMax: cap ? max : null }, t);
      if (r.error) return set({ msg: r.error }), true;
      await store.put('pto', r.setup, { id: PTO_ID });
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
      const back = st.screen === 'work' ? 'work' : 'timeoff';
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
      st.ptoAdd = null; set({ screen: a.back === 'work' ? 'work' : 'timeoff' }); return true;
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
  pickWeek: async (b, act) => { await chooseWeek(b.dataset.id); return render(); },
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
  blockMove: async (b, act) => {
    const blk = st.work.blocks[Number(b.dataset.i)];
    if (act === 'blockMove') blk.after = Math.max(0, blk.after + Number(b.dataset.d)); else blk.len = Number(b.dataset.m);
    await saveWork(); return render();
  },
  blockLen: (b, act) => taps.blockMove(b, act),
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
    preset: { tab: 'more', draw: () => withMenu(st.work.presets.find((p) => p.id === st.editPreset)?.name || 'Schedule', 'briefcase', presetHtml(), 'work') },
  },
  taps,
  // Its other taps: true when one was handled.
  act: workAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['pickWeek', 'editPreset', 'clearPreset', 'addPreset', 'presetDay', 'deletePreset', 'blockMove', 'blockLen', 'winter', 'changeDay', 'dayTo', 'ptoSetupOpen', 'ptoSave', 'holAdd', 'holRemove', 'ptoStart', 'ptoAddSave', 'ptoChange', 'ptoDelete'],
};
