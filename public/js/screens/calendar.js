// Calendar: the month and week, adding, done, moved and cancelled items.
// Part of the screens (public/js/app.js is the router).
import { WHERE, atHome, whereText, KINDS, toAsk, expand, weekOf, recentTitles, REPEATS, REMINDS, repeatLabel, contactForTitle, mark, move, repeatId, skip, stopRepeat } from '../core/events.js';
import * as store from '../core/store.js';
import { icon } from '../icons.js';
import * as money from '../core/money.js';
import { addDays, longDate, daysInMonth, weekday } from '../core/dates.js';
import { hrs } from '../core/pto.js';
import { timeChoices } from '../core/work.js';
import * as contacts from '../core/contacts.js';
import { VIEW_ONLY, canEdit, dayInText, dayLabel, esc, offerUndo, render, set, shortDay, st, toast, today, whenText } from './ui.js';
import { payList, usd, usd2 } from './money.js';
import { range12, t12 } from './today.js';
import { holyEvRow, holyOn } from './tithes.js';
import { bdayEvRow, bdaysOn, eventExpensesHtml } from './records.js';
import { carApptDone, carCountOn, carForLine, carLinkAsk, carLinkFor, carRowsOn } from './car.js';
import * as expenses from '../core/expenses.js';
import { fileBtn } from './files.js';
import { holidayOn, ptoHours, ptoOn, readyPresets, shiftOn, weekFor } from './work.js';
import { contactById, contactCardHtml, contactLinksHtml, pickContact, whoWithHtml } from './contacts.js';
import { pushReady, remindersChanged } from './settings.js';
import { withMenu } from './ui.js';
// ---------- calendar (Phase 1): Today, the month, adding, done, moved, cancelled ----------
const KIND_ICON = { appointment: 'heart', event: 'calendar', item: 'list' };
export const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[1];
export async function loadEvents() { st.events = await store.all('events'); }
export const evById = (id) => st.events.find((r) => r.id === id);
export async function putEvent(id, data) {
  const newId = await store.put('events', data, id ? { id, date: data.date } : { date: data.date });
  const i = st.events.findIndex((r) => r.id === newId);
  if (i >= 0) st.events[i] = { ...st.events[i], data }; else st.events.push({ id: newId, table: 'events', date: data.date, data });
  return newId;
}
async function deleteEvent(id) {
  await store.remove(id);
  st.events = st.events.filter((r) => r.id !== id);
}
// One row (Today's Coming up, the week): tap it for that day on the calendar, where the item
// shows in full, as in the prototype.
export function evRow(o, showDay = false) {
  const pill = o.status === 'done' ? '<span class="pill paid">Done</span>' : '';
  return `<button class="evrow ${o.status}" data-act="openOcc" data-id="${esc(o.id)}" data-d="${o.date}">
    <span class="when">${showDay ? esc(dayLabel(o.date)) + '<br>' : ''}${esc(whenText(o))}</span>
    <span class="what">${esc(o.title)}${o.repeats ? '<div class="muted small" style="font-weight:400">Repeats</div>' : ''}</span>${pill}<span class="chev">${icon('chevron')}</span></button>`;
}
// A calendar item in full, on the day list (as in the prototype, Jen, Nov 29): when, what, who,
// its reminder, note and costs; Done, Change and Note side by side; Change opens Reschedule,
// Cancel it and Edit details; then Call, Text, Email and Directions.
const occKey = (o) => o.id + '|' + o.date;
function itemBlockHtml(o) {
  const ev = o.ev, k = occKey(o), id = esc(o.id), c = contactById(ev.contactId)?.data || null, home = atHome(ev);
  const sub = [o.repeats ? repeatLabel(ev.repeat) : '', home ? 'Reminder' : '', whereText(ev, c?.name)].filter(Boolean).join(' · ');
  const remind = pushReady() && ev.remind != null ? `<div class="muted small">${icon('bell', 18)} Reminder ${esc((REMINDS.find((x) => x.v === ev.remind)?.label || '').toLowerCase())}</div>` : '';
  const note = st.noteFor === k ? `<div class="stack"><textarea id="evNote" class="input" rows="3" placeholder="For example Bring my med list" aria-label="Note${ev.repeat ? ' (for every one)' : ''}">${esc(ev.notes || '')}</textarea>
      <div class="row"><button class="btn" data-act="occNoteSave" data-id="${id}" data-d="${o.date}">Save</button><button class="btn2" data-act="occNote" data-k="${esc(k)}">Cancel</button></div></div>`
    : ev.notes ? `<div class="note" style="margin-top:0">${icon('list', 20)} ${esc(ev.notes)}</div>` : '';
  const exp = home ? [] : expenses.expensesOn(st.expenses || [], o.id, o.date);
  const spent = exp.length ? `<div class="muted">Spent ${esc(usd(expenses.total(exp)))} · ${exp.map((r) => `${esc(r.data.kind)} ${esc(usd(r.data.amount))}`).join(', ')}</div>
    ${exp.filter((r) => r.data.file).map((r) => fileBtn(r.data.file, 'calendar', `${r.data.kind}, ${ev.title}`, 'See the receipt')).join('')}` : '';
  let status;
  if (st.movingKey === k && st.moveDraft) {
    const m = st.moveDraft;
    status = `<div class="stack"><p class="label" style="margin:0">Move it to</p><div class="stack" style="gap:0.5rem"><input id="movedate" type="date" class="input" value="${esc(m.date)}" aria-label="New day"><input id="movetime" type="time" step="300" class="input" value="${esc(m.time)}" aria-label="New time"></div>
      ${ev.repeat ? '<p class="small muted" style="margin:0">Only this one moves. The rest stay as they are.</p>' : ''}
      <div class="row"><button class="btn" data-act="moveSave">Move it</button><button class="btn2" data-act="moveCancel">Cancel</button></div></div>`;
  } else if (o.status === 'planned') {
    status = !canEdit() ? '' : `<div class="acts3"><button class="btn" data-act="occDone" data-id="${id}" data-d="${o.date}">Done</button><button class="btn2" data-act="occChange" data-k="${esc(k)}" aria-expanded="${st.changeKey === k}">Change</button><button class="btn2" data-act="occNote" data-k="${esc(k)}">Note</button></div>
      ${st.changeKey === k ? `<div class="acts3"><button class="btn2" data-act="occMove" data-id="${id}" data-d="${o.date}">Reschedule</button><button class="btn2" data-act="occCancel" data-id="${id}" data-d="${o.date}">Cancel it</button><button class="btn2" data-act="editEvent" data-id="${id}" data-d="${o.date}">Edit details</button></div>
      ${o.repeats ? `<button class="btn2" data-act="occStop" data-id="${id}" data-d="${o.date}">Stop repeating</button>` : ''}` : ''}`;
  } else {
    status = `<div><span class="pill paid">Done</span>${canEdit() ? ` <button class="link" data-act="occPlanned" data-id="${id}" data-d="${o.date}">Undo</button>` : ''}</div>`;
  }
  const links = c ? contactLinksHtml(c, { where: ev.where || '', place: ev.place || '' }) : ev.where === 'other' && ev.place ? { btns: `<a class="btn2 linkbtn" href="${esc(contacts.placeMapsLink(ev.place))}" target="_blank" rel="noopener noreferrer">${icon('pin', 22)}<span>Directions</span></a>`, portals: '' } : null;
  return `<div class="item"><div class="when">${esc(whenText(o))}</div><div class="what">${esc(o.title)}</div>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}${c && contacts.subtitle(c) ? `<div class="muted">${esc(c.name)} · ${esc(contacts.subtitle(c))}</div>` : ''}
    ${remind}${note}${spent}${status}${links?.btns ? `<div class="linkgrid">${links.btns}</div>` : ''}${links?.portals || ''}
    ${!home && canEdit() ? `<button class="link" style="align-self:flex-start;min-height:2.6rem" data-act="expNew" data-id="${id}" data-d="${o.date}">+ Add an expense</button>` : ''}</div>`;
}
// Work on a day, first in the day list (as in the prototype).
const workOn = (iso) => (st.weeks && st.work && (weekFor(iso) || st.overrides?.[iso]) ? shiftOn(iso) : null);
// Work on the day (Jen, Nov 29): tap it for Take time off (or Change time off) and Edit schedule,
// which open Work's time off and This week's times screens.
function workItemHtml(iso) {
  const sh = workOn(iso), off = ptoOn(iso), hol = holidayOn(iso), full = off.some((u) => u.full);
  if (!hol && !full && !sh) return '';
  const [when, what, sub] = hol ? ['All day', hol.name, 'Company holiday'] : full ? ['All day', 'Time off', hrs(ptoHours(off))]
    : [t12(sh.start), 'Work', `until ${t12(sh.end)}${off.length ? ` · ${hrs(ptoHours(off))} off` : ''}`];
  const open = st.workTap === iso && canEdit();
  const first = hol ? '' : full ? '<button class="btn" data-act="go" data-to="timeoff">Change time off</button>' : `<button class="btn" data-act="ptoStart" data-d="${iso}">Take time off</button>`;
  const acts = open ? `<div class="acts">${first}<button class="btn2" data-act="workEdit" data-d="${iso}">Edit schedule</button><button class="btn2" data-act="workTap" data-d="">Close</button></div>` : '';
  return `<div class="item"><button class="tapline" data-act="workTap" data-d="${open ? '' : iso}" aria-expanded="${open}"><span><span class="when">${esc(when)}</span><span class="what">${esc(what)}</span><span class="muted">${esc(sub)}</span></span><span class="chev">${icon('chevron')}</span></button>${acts}</div>`;
}
// Bills due on a day, from their next due date on (Phase 4). Tapping one opens Money.
const billsOn = (from, to) => money.dueByDay(payList(), from, to);
function billEvRow(iso, p, showDay = false) {
  const e = money.expected(p);
  return `<button class="evrow" data-act="go" data-to="money"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Bill</span>
    <span class="what">${esc(p.name)} due<div class="muted small" style="font-weight:400">${e.about ? 'about ' : ''}${esc(usd(e.amount))}${iso < today() ? ' · past due' : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`;
}
// Today: past appointments she hasn't answered (Fix 9), then the next 7 days.
export function askHtml(iso) {
  const qs = toAsk(st.events, iso).slice(0, 3);
  const cards = qs.map((o) => `<section class="card note stack" style="margin-top:0">
      <div><strong>Did this appointment happen?</strong><div>${esc(o.title)}</div><div class="small">${esc(shortDay(o.date))}${o.time ? ' · ' + esc(t12(o.time)) : ''}</div></div>
      <div class="acts"><button class="btn" data-act="occDone" data-id="${esc(o.id)}" data-d="${o.date}">Yes</button><button class="btn2" data-act="askMoved" data-id="${esc(o.id)}" data-d="${o.date}">Moved it</button><button class="btn2" data-act="occCancel" data-id="${esc(o.id)}" data-d="${o.date}">Cancelled</button></div></section>`).join('');
  const n = st.offerNext;
  const next = n ? `<section class="card stack"><div><strong>Put the next ${esc(n.title)} on your calendar?</strong></div>
      <div class="row"><button class="btn" data-act="offerNextYes">Pick a day</button><button class="btn2" data-act="offerNextNo">No, thanks</button></div></section>` : '';
  return cards + next;
}
// Today's Next up card: the next thing on her calendar, from now on. Tap it for that day.
export function nextUpHtml(iso) {
  const now = new Intl.DateTimeFormat('en-GB', { timeZone: st.settings.home.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
  const next = expand(st.events, iso, addDays(iso, 60)).filter((o) => o.status !== 'cancelled' && o.status !== 'done' && (o.date > iso || !o.time || o.time >= now))
    .sort((a, b) => (a.date + (a.time || '00:00')).localeCompare(b.date + (b.time || '00:00')))[0];
  return `<button class="icard" data-act="nextUp" data-d="${next ? next.date : iso}">${icon('calendar', 28)}<div class="title">Next up</div>${next ? `<div>${esc(next.title)}</div><div class="muted">${esc(dayLabel(next.date))}${next.time ? ' · ' + esc(t12(next.time)) : ''}</div>` : '<div class="muted">Nothing on your calendar</div>'}</button>`;
}
// Coming up: one collapsed row with the count; tap it to see the next 7 days.
export function comingUpHtml(iso) {
  const bills = billsOn(iso, addDays(iso, 6));
  const holy = [];
  for (let d = iso; d <= addDays(iso, 6); d = addDays(d, 1)) { for (const h of holyOn(d)) holy.push({ holy: h, date: d, time: '' }); for (const b of bdaysOn(d)) holy.push({ bday: b, date: d, time: '' }); for (const html of carRowsOn(d, true)) holy.push({ car: html, date: d, time: '' }); }
  const all = [...holy, ...expand(st.events, iso, addDays(iso, 6)).filter((o) => o.status !== 'cancelled'),
    ...Object.entries(bills).flatMap(([date, ps]) => ps.map((p) => ({ bill: p, date, time: '' })))]
    .sort((a, b) => a.date.localeCompare(b.date) || ((a.holy || a.bill || a.bday || a.car) ? -1 : 0) || ((b.holy || b.bill || b.bday || b.car) ? 1 : 0));
  const list = all.slice(0, 8), open = !!st.comingOpen;
  const count = all.length ? `${all.length} item${all.length === 1 ? '' : 's'} over the next seven days` : 'Nothing over the next seven days';
  return `<section class="card"><button class="foldrow" data-act="comingToggle" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">Coming up</span><strong>${count}</strong></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? `<div style="margin-top:0.4rem">${list.map((o) => (o.car ? o.car : o.holy ? holyEvRow(o.date, o.holy, true) : o.bday ? bdayEvRow(o.date, o.bday, true) : o.bill ? billEvRow(o.date, o.bill, true) : evRow(o, true))).join('')}${all.length > list.length ? `<p class="muted small">And ${all.length - list.length} more on the calendar.</p>` : ''}</div>
    <div class="row" style="margin-top:0.6rem"><button class="btn2" data-act="go" data-to="calendar">See the month</button>${!canEdit() ? '' : `<button class="btn2" data-act="addOn" data-d="${iso}">Add</button>`}</div>` : ''}</section>`;
}
const monthTitle = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
// Month or week, her choice; the week runs Sunday to Saturday like the month grid.
function viewToggle() {
  const v = st.calView || 'month';
  return `<div class="row seg" role="group" aria-label="Show">${[['month', 'Month'], ['week', 'Week']].map(([id, l]) => `<button class="chip" data-act="calView" data-v="${id}" aria-pressed="${v === id}">${l}</button>`).join('')}</div>`;
}
function weekHtml() {
  const t = today(), sel = st.calDay || t, days = weekOf(sel);
  const items = expand(st.events, days[0], days[6]).filter((o) => o.status !== 'cancelled'), bills = billsOn(days[0], days[6]);
  const presets = readyPresets(), s = st.settings;
  const rows = days.map((iso) => {
    const list = items.filter((o) => o.date === iso);
    const shift = weekFor(iso) || st.overrides[iso] ? shiftOn(iso) : null;
    const off = ptoOn(iso), hol = holidayOn(iso);
    const workLine = hol ? `${hol.name} · Company holiday` : off.some((u) => u.full) ? `Time off · ${hrs(ptoHours(off))}` : shift ? `Work ${range12(shift.start, shift.end)}${off.length ? ` · ${hrs(ptoHours(off))} off` : ''}` : '';
    return `<section class="card weekday ${iso === t ? 'today' : ''}" aria-label="${esc(longDate(iso))}">
      <div class="wkhead"><div><strong>${esc(dayLabel(iso) === shortDay(iso) ? shortDay(iso) : dayLabel(iso) + ' · ' + shortDay(iso))}</strong>
        ${workLine ? `<button class="link muted small" style="min-height:0;padding:0;text-align:left" data-act="weekWork" data-d="${iso}">${esc(workLine)}</button>` : ''}</div>
        ${!canEdit() ? '' : `<button class="btn2 wkadd" data-act="calDayAdd" data-d="${iso}" aria-label="Add on ${esc(longDate(iso))}">${icon('plus', 22)}</button>`}</div>
      ${list.length || bills[iso] || holyOn(iso).length || bdaysOn(iso).length || carCountOn(iso) ? holyOn(iso).map((h) => holyEvRow(iso, h)).join('') + bdaysOn(iso).map((x) => bdayEvRow(iso, x)).join('') + carRowsOn(iso).join('') + (bills[iso] || []).map((p) => billEvRow(iso, p)).join('') + list.map((o) => evRow(o)).join('') : '<p class="muted small" style="margin:0.3rem 0 0">Nothing</p>'}</section>`;
  }).join('');
  return `<main class="screen">${viewToggle()}
    <section class="card stack"><div class="monthnav"><button class="btn2" data-act="calWeek" data-n="-1" aria-label="Previous week">${icon('back')}</button><h2>${esc(mdyShort(days[0]))} – ${esc(mdyShort(days[6]))}</h2><button class="btn2" data-act="calWeek" data-n="1" aria-label="Next week">${icon('chevron')}</button></div>
      ${days.includes(t) ? '' : '<button class="btn2" data-act="calToday">Back to this week</button>'}</section>
    ${rows}</main>`;
}
// '11/29' in a heading; the year is in each day below.
export const mdyShort = (iso) => shortDay(iso).slice(4, 9);
// The month's dots, coloured by kind, with a key under the month.
const DOT_KINDS = [{ id: 'appt', label: 'Appointment' }, { id: 'rem', label: 'Reminder' }, { id: 'bill', label: 'Bill' }, { id: 'bday', label: 'Birthday' }, { id: 'holy', label: 'Holy day' }];
export function calendarHtml() {
  if (st.calView === 'week') return weekHtml();
  const t = today(), m = st.calMonth || t.slice(0, 7), sel = st.calDay || t;
  const y = +m.slice(0, 4), mo = +m.slice(5), dim = daysInMonth(y, mo);
  const first = `${m}-01`, last = `${m}-${String(dim).padStart(2, '0')}`;
  // Each day's items by kind, for its coloured dots (Session 5 step 25).
  const count = {}, kinds = {};
  const add = (iso, k, n = 1) => { count[iso] = (count[iso] || 0) + n; (kinds[iso] ||= new Set()).add(k); };
  for (const o of expand(st.events, first, last)) if (o.status !== 'cancelled') add(o.date, atHome(o.ev) ? 'rem' : 'appt');
  for (const [iso, ps] of Object.entries(billsOn(first, last))) add(iso, 'bill', ps.length);
  for (let d = first; d <= last; d = addDays(d, 1)) { if (bdaysOn(d).length) add(d, 'bday', bdaysOn(d).length); if (carCountOn(d)) add(d, 'rem', carCountOn(d)); if (holyOn(d).length) add(d, 'holy', holyOn(d).length); }
  const DOW = [['Su', 'Sunday'], ['Mo', 'Monday'], ['Tu', 'Tuesday'], ['We', 'Wednesday'], ['Th', 'Thursday'], ['Fr', 'Friday'], ['Sa', 'Saturday']];
  let cells = DOW.map(([a, l]) => `<div class="dow" aria-label="${l}">${a}</div>`).join('');
  cells += '<span class="blank"></span>'.repeat(weekday(first));
  for (let d = 1; d <= dim; d++) {
    const iso = `${m}-${String(d).padStart(2, '0')}`, n = count[iso] || 0, ks = DOT_KINDS.filter((k) => kinds[iso]?.has(k.id));
    cells += `<button class="${iso === t ? 'today' : ''}" data-act="calDay" data-d="${iso}" aria-pressed="${iso === sel}" aria-label="${esc(longDate(iso))}${n ? `, ${n} item${n > 1 ? 's' : ''}: ${ks.map((k) => k.label.toLowerCase()).join(', ')}` : ''}"><span class="num">${d}</span><span class="dots3">${ks.map((k) => `<span class="dot ${k.id}"></span>`).join('')}</span></button>`;
  }
  const day = expand(st.events, sel, sel), dayBills = billsOn(sel, sel)[sel] || [], dayHoly = holyOn(sel), dayBdays = bdaysOn(sel);
  return `<main class="screen">${viewToggle()}
    <section class="card stack"><div class="monthnav"><button class="btn2" data-act="calMonth" data-n="-1" aria-label="Previous month">${icon('back')}</button><h2>${esc(monthTitle(m))}</h2><button class="btn2" data-act="calMonth" data-n="1" aria-label="Next month">${icon('chevron')}</button></div>
      <div class="month">${cells}</div>
      <div class="dotkey">${DOT_KINDS.map((k) => `<span><span class="dot ${k.id}"></span>${esc(k.label)}</span>`).join('')}</div>
      ${m !== t.slice(0, 7) || sel !== t ? '<button class="btn2" data-act="calToday">Back to today</button>' : ''}</section>
    <section class="card" id="dayList"><h2 style="margin:0">${esc(longDate(sel))}</h2>${dayListHtml(sel)}</section>
    ${!canEdit() ? '' : `<button class="btn main" data-act="addOn" data-d="${sel}">${icon('plus', 24)} ${sel === t ? 'Add for today' : 'Add on ' + esc(shortDay(sel))}</button>`}
  </main>`;
}
// Everything on a day, in time order, cancelled ones left off (Jen, Nov 29).
function dayListHtml(sel) {
  const day = expand(st.events, sel, sel).filter((o) => o.status !== 'cancelled'), dayBills = billsOn(sel, sel)[sel] || [];
  const timed = [{ time: workOn(sel)?.start || '', html: workItemHtml(sel) }, ...day.map((o) => ({ time: o.time || '', html: itemBlockHtml(o) }))]
    .filter((x) => x.html).sort((a, b) => a.time.localeCompare(b.time)).map((x) => x.html).join('');
  const html = holyOn(sel).map((h) => holyEvRow(sel, h)).join('') + bdaysOn(sel).map((x) => bdayEvRow(sel, x)).join('') + carRowsOn(sel).join('') + dayBills.map((p) => billEvRow(sel, p)).join('') + timed;
  return html || '<p class="muted">Nothing on this day.</p>';
}
export function addHtml() {
  return `<main class="screen"><h2>What are you adding?</h2>
    ${KINDS.map((k) => `<button class="icard" data-act="addKind" data-k="${k.id}">${icon(KIND_ICON[k.id], 28)}<div class="body"><div class="title">${esc(k.label)}</div><div class="muted">${esc(k.hint)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
    <p class="small muted">Adding on ${esc(longDate(st.addDate || today()))}. You can change the day next.</p>
    <button class="icard" data-act="addBirthday">${icon('gift', 28)}<div class="body"><div class="title">Birthday</div><div class="muted">Shows every year, with the age they turn</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="carAddService">${icon('car', 28)}<div class="body"><div class="title">Car service</div><div class="muted">An oil change, tires, a repair, with the receipt</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="buyAdd">${icon('washer', 28)}<div class="body"><div class="title">Big purchase</div><div class="muted">A fridge, a washer, a TV, with the warranty</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="cNew">${icon('box', 28)}<div class="body"><div class="title">Something I bought</div><div class="muted">Goes in My Collection, with photos</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="dessertLogOpen">${icon('cake', 28)}<div class="body"><div class="title">Dessert delivered</div><div class="muted">A dessert you took next door</div></div><span class="chev">${icon('chevron')}</span></button>
    <p class="small muted">Bills and cards are added in More → Money.</p></main>`;
}
function newDraft(kind, date, from = {}) {
  return { id: null, kind, title: '', date, time: '', repeat: 'none', remind: kind === 'appointment' ? 120 : null, notes: '', contactId: null, ...from };
}
const PLACEHOLDER = { appointment: 'For example Dr. Patel checkup', event: 'For example Church supper', item: 'For example Take out the trash' };
export function editHtml() {
  const d = st.draft, t = today();
  const recent = recentTitles(st.events, d.kind).filter((x) => x !== d.title);
  const days = [t, addDays(t, 1)].map((x) => `<button class="chip" data-act="pickDate" data-d="${x}" aria-pressed="${d.date === x}">${dayLabel(x)}</button>`).join('');
  const reps = REPEATS.map((r) => `<button class="chip" data-act="pickRepeat" data-r="${r.id}" aria-pressed="${d.repeat === r.id}">${esc(r.label)}</button>`).join('');
  const reminds = REMINDS.map((r) => `<option value="${r.v ?? ''}" ${(r.v ?? null) === (d.remind ?? null) ? 'selected' : ''}>${esc(r.v === 1440 ? (d.time ? 'The day before, same time' : 'The day before, at 6 pm') : r.label)}</option>`).join('');
  const series = d.id && evById(d.id)?.data.repeat;
  return `<main class="screen">
    ${d.car ? `<p class="muted" style="margin:0">For ${esc(carForLine(d.car, d.carReminder))}</p>` : ''}
    <label class="stack"><span class="label">What is it?</span><input id="title" class="input" value="${esc(d.title)}" autocomplete="off" placeholder="${esc(PLACEHOLDER[d.kind])}"></label>
    ${recent.length ? `<div class="chips">${recent.map((x) => `<button class="chip" data-act="pickTitle" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    <section class="card stack"><p class="label">${series ? 'First day' : 'Which day?'}</p><div class="row">${days}</div>
      <input id="evdate" type="date" class="input" value="${esc(d.date)}" aria-label="Pick another day">
      ${d.date ? `<div><strong>${esc(longDate(d.date))}</strong></div>` : ''}</section>
    ${whoWithHtml(d)}
    ${d.kind === 'event' ? `<section class="card stack"><p class="label">Where?</p><div class="chips">${WHERE.map(([v, l]) => `<button class="chip" data-act="pickWhere" data-v="${v}" aria-pressed="${d.where === v}">${l}</button>`).join('')}</div>
      ${d.where === 'other' ? `<input id="evplace" class="input" value="${esc(d.place || '')}" placeholder="For example Cracker Barrel, Ooltewah" aria-label="Where are you meeting?">` : ''}</section>` : ''}
    <section class="card stack"><p class="label">What time?</p><div class="row" style="flex-wrap:nowrap;align-items:center"><input id="evtime" type="time" step="300" class="input" value="${esc(d.time)}" aria-label="What time"><button class="chip" style="flex:0 0 auto" data-act="pickAllDay" aria-pressed="${!d.time}">All day</button></div></section>
    <section class="card stack"><p class="label">Does it repeat?</p><div class="grid2">${reps}</div></section>
    ${pushReady() ? `<label class="stack"><span class="label">Remind me</span><select id="evremind" class="input">${reminds}</select></label>
      ${st.remindersOn ? '' : '<p class="small muted">Reminders are off on this phone. Turn them on in More → Settings → Reminders.</p>'}` : ''}
    <label class="stack"><span class="label">Notes</span><textarea id="notes" class="input" rows="3">${esc(d.notes)}</textarea></label>
    ${series ? '<p class="small muted">Changes here apply to every time it repeats.</p>' : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="saveEvent">Save</button>
    <button class="btn2" data-act="cancelEdit">Cancel</button>
    ${d.id && st.occ?.id === d.id ? (series ? `<div class="row"><button class="btn2" data-act="delOne">Delete just this one</button><button class="btn2" data-act="delAll">Delete every one</button></div>` : '<button class="btn2" data-act="delAll">Delete</button>') : ''}</main>`;
}
// Editing a repeating item she stopped (Stop repeating) keeps its last day, unless she picks a
// different repeat.
const keepUntil = (rule, old, id) => (rule && old?.repeat?.until && repeatId(old.repeat) === id ? { ...rule, until: old.repeat.until } : rule);
async function saveDraft() {
  const d = st.draft;
  d.title = (d.title || '').trim();
  if (!d.title) return set({ msg: 'Type what it is first.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return set({ msg: 'Pick a day first.' });
  const old = d.id ? evById(d.id)?.data : null;
  const data = { exceptions: [], marks: {}, ...(old || {}), kind: d.kind, title: d.title, date: d.date, time: d.time || '', repeat: keepUntil(REPEATS.find((r) => r.id === d.repeat)?.rule ?? null, old, d.repeat), notes: (d.notes || '').trim(), remind: d.remind ?? null, contactId: contactById(d.contactId) ? d.contactId : null,
    where: d.kind === 'event' && d.where ? d.where : null, place: d.kind === 'event' && d.where === 'other' ? String(d.place || '').trim().slice(0, 80) : '',
    ...(d.car ? { car: d.car, carReminder: d.carReminder || '' } : {}) }; // made from a car reminder (C2)
  const id = await putEvent(d.id, data);
  // "Is this for your car?" once, for a new appointment with a shop she's had car service from (C2).
  st.carLinkAsk = !old && !data.car && data.kind === 'appointment' ? carLinkFor(id, data.contactId) : null;
  st.draft = null; st.calDay = d.date; st.calMonth = d.date.slice(0, 7);
  toast(old ? 'Saved.' : `Added to your calendar for ${dayInText(d.date)}.`);
  remindersChanged();
  if (old) { st.occ = { id, date: st.occ?.id === id ? st.occ.date : d.date }; return set({ screen: 'calendar', moving: false, msg: '' }); }
  set({ screen: 'calendar', msg: '' });
}
export function eventHtml() {
  const r = evById(st.occ?.id);
  if (!r) return `<main class="screen"><section class="card"><p>This item isn't on your calendar any more.</p></section><button class="btn2" data-act="go" data-to="calendar">Back to the calendar</button></main>`;
  const ev = r.data, date = st.occ.date, status = ev.marks?.[date] || 'planned', id = esc(r.id);
  const head = `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap">${icon(KIND_ICON[ev.kind] || 'calendar', 28)}<h2 style="margin:0;flex:1">${esc(ev.title)}</h2></div>
    <div class="line"><span>Day</span><strong>${esc(longDate(date))}</strong></div>
    <div class="line"><span>Time</span><strong>${esc(ev.time ? t12(ev.time) : 'All day')}</strong></div>
    <div class="line"><span>Repeats</span><strong>${esc(repeatLabel(ev.repeat))}</strong></div>
    ${pushReady() && ev.remind != null ? `<div class="line"><span>Reminder</span><strong>${esc(REMINDS.find((x) => x.v === ev.remind)?.label || '')}</strong></div>` : ''}
    ${ev.movedFrom ? `<div class="line"><span>Moved from</span><strong>${esc(shortDay(ev.movedFrom))}</strong></div>` : ''}
    ${ev.car ? `<div class="line"><span>For</span><strong>${esc(carForLine(ev.car, ev.carReminder))}</strong></div>` : ''}
    ${ev.notes ? `<div class="line" style="display:block"><div class="label">Notes</div><div style="white-space:pre-wrap">${esc(ev.notes)}</div></div>` : ''}
    ${status !== 'planned' ? `<div><span class="pill ${status === 'done' ? 'paid' : 'due'}">${status === 'done' ? 'Done' : 'Cancelled'}</span></div>` : ''}</section>`;
  const who = contactById(ev.contactId) ? contactCardHtml(contactById(ev.contactId), { open: true }) : '';
  // A Reminder is something at home (Jen, Nov 29): no expenses.
  const home = atHome(ev);
  const costs = home ? '' : eventExpensesHtml(r.id, date, ev.title);
  if (!canEdit()) return `<main class="screen">${head}${costs}<p class="small muted">${VIEW_ONLY}</p></main>`;
  if (st.moving) {
    const m = st.moveDraft;
    const times = `<option value="">All day</option>` + timeChoices(6 * 60, 21 * 60 + 45).map((x) => `<option value="${x}" ${x === m.time ? 'selected' : ''}>${esc(t12(x))}</option>`).join('');
    return `<main class="screen">${head}<section class="card stack"><p class="label">Move it to</p>
      <input id="movedate" type="date" class="input" value="${esc(m.date)}" aria-label="New day"><div><strong>${esc(longDate(m.date))}</strong></div>
      <select id="movetime" class="input" aria-label="New time">${times}</select>
      ${ev.repeat ? '<p class="small muted">Only this one moves. The rest stay as they are.</p>' : ''}</section>
      <button class="btn main" data-act="moveSave">Move it</button><button class="btn2" data-act="moveCancel">Cancel</button></main>`;
  }
  // Done, Change and Note side by side, above Call and Text (Jen, Nov 29). Change opens
  // Reschedule and Cancel it.
  const acts = status === 'planned'
    ? `<div class="acts3"><button class="btn" data-act="occDone" data-id="${id}" data-d="${date}">Done</button><button class="btn2" data-act="occChange" aria-expanded="${!!st.occChanging}">Change</button><button class="btn2" data-act="occNote" aria-expanded="${!!st.occNoting}">Note</button></div>
       ${st.occChanging ? `<div class="row"><button class="btn2" data-act="occMove">Reschedule</button><button class="btn2" data-act="occCancel" data-id="${id}" data-d="${date}">Cancel it</button></div>` : ''}`
    : `<div class="row"><button class="btn2" data-act="occPlanned" data-id="${id}" data-d="${date}">Undo: mark it ${status === 'done' ? 'not done' : 'not cancelled'}</button><button class="btn2" data-act="occNote" style="flex:0 0 auto">Note</button></div>`;
  const noteBox = st.occNoting ? `<section class="card stack"><label class="stack"><span class="label">Note${ev.repeat ? ' (for every one)' : ''}</span><textarea id="evNote" class="input" rows="3" placeholder="For example Bring my med list">${esc(ev.notes || '')}</textarea></label>
    <div class="row"><button class="btn" data-act="occNoteSave">Save</button><button class="btn2" data-act="occNote">Cancel</button></div></section>` : '';
  const del = ev.repeat
    ? `<div class="row"><button class="btn2" data-act="delOne">Delete just this one</button><button class="btn2" data-act="delAll">Delete every one</button></div>`
    : '<button class="btn2" data-act="delAll">Delete</button>';
  return `<main class="screen">${head}${acts}${noteBox}${who}${costs}<button class="btn2" data-act="editEvent">Edit details${ev.repeat ? ' (every one)' : ''}</button>${del}</main>`;
}
// Calendar actions. Returns true when it handled the tap.
export async function calendarAction(act, b) {
  switch (act) {
    case 'calDay': st.calDay = b.dataset.d; render(); document.getElementById('dayList')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true;
    case 'nextUp': st.calView = 'month'; st.calDay = b.dataset.d; st.calMonth = b.dataset.d.slice(0, 7); set({ screen: 'calendar' }); return true;
    case 'calView': st.calView = b.dataset.v; render(); return true;
    case 'weekWork': st.calView = 'month'; st.calDay = b.dataset.d; st.calMonth = b.dataset.d.slice(0, 7); st.workTap = canEdit() ? b.dataset.d : null; render(); document.getElementById('dayList')?.scrollIntoView({ block: 'start' }); return true;
    case 'calWeek': {
      const d = addDays(st.calDay || today(), 7 * Number(b.dataset.n));
      st.calDay = d; st.calMonth = d.slice(0, 7); render(); return true;
    }
    case 'calToday': st.calDay = today(); st.calMonth = today().slice(0, 7); render(); return true;
    case 'calDayAdd': st.calDay = b.dataset.d; st.addDate = b.dataset.d; set({ screen: 'add' }); return true;
    case 'calMonth': {
      const m = st.calMonth || today().slice(0, 7);
      const n = addMonths(m, Number(b.dataset.n));
      st.calMonth = n; st.calDay = n === today().slice(0, 7) ? today() : n + '-01';
      render(); return true;
    }
    case 'addOn': st.addDate = b.dataset.d; set({ screen: 'add' }); return true;
    case 'addKind': st.draft = newDraft(b.dataset.k, st.addDate || today()); set({ screen: 'edit', msg: '' }); return true;
    case 'pickTitle': {
      st.draft.title = b.dataset.t;
      // The doctor last used with this title comes with it, unless she already picked one.
      if (!st.draft.contactId) st.draft.contactId = contactForTitle(st.events, b.dataset.t, new Set(st.contacts.map((c) => c.id)));
      render(); return true;
    }
    case 'pickContact': pickContact(b.dataset.id); render(); return true;
    case 'newContactForEvent': {
      st.cdraft = { ...contacts.emptyContact(st.draft.kind === 'appointment' ? 'doctor' : 'person'), id: null };
      st.cReturn = 'edit'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'pickDate': st.draft.date = b.dataset.d; render(); return true;
    case 'pickRepeat': st.draft.repeat = b.dataset.r; render(); return true;
    case 'saveEvent': await saveDraft(); return true;
    case 'cancelEdit': { st.draft = null; set({ screen: 'calendar', msg: '' }); return true; }
    case 'occChange': st.changeKey = st.changeKey === b.dataset.k ? null : b.dataset.k; st.noteFor = null; render(); return true;
    case 'occNote': st.noteFor = st.noteFor === b.dataset.k ? null : b.dataset.k; st.changeKey = null; render(); return true;
    case 'occNoteSave': {
      const r = evById(b.dataset.id), notes = String(document.getElementById('evNote')?.value || '').trim().slice(0, 2000);
      await putEvent(r.id, { ...r.data, notes }); st.noteFor = null;
      toast(notes ? 'Note saved.' : 'Note taken off.'); render(); return true;
    }
    case 'pickAllDay': st.draft.time = ''; render(); return true;
    case 'pickWhere': st.draft.where = st.draft.where === b.dataset.v ? null : b.dataset.v; render(); return true;
    // Today's rows and the week open that day on the calendar, where the item shows in full.
    case 'openOcc': st.calView = 'month'; st.calDay = b.dataset.d; st.calMonth = b.dataset.d.slice(0, 7); st.changeKey = null; st.noteFor = null; set({ screen: 'calendar' });
      document.getElementById('dayList')?.scrollIntoView({ block: 'start' }); return true;
    case 'openOccScreen': st.occ = { id: b.dataset.id, date: b.dataset.d }; st.eventBack = ['today', 'calendar'].includes(st.screen) ? st.screen : 'calendar'; set({ screen: 'event', moving: false }); return true;
    case 'occDone': case 'occCancel': case 'occPlanned': {
      const r = evById(b.dataset.id), date = b.dataset.d, before = r.data;
      const status = act === 'occDone' ? 'done' : act === 'occCancel' ? 'cancelled' : 'planned';
      await putEvent(r.id, mark(before, date, status));
      // A car appointment that happened opens Log service, filled in (C2); the car's reminder books the next one.
      if (status === 'done' && before.car) {
        remindersChanged();
        offerUndo(`${before.title}: done.`, async () => { await putEvent(r.id, before); remindersChanged(); });
        carApptDone({ id: r.id, date, car: before.car, carReminder: before.carReminder || '', contactId: before.contactId || null });
        return true;
      }
      if (status === 'done' && before.kind === 'appointment' && !before.repeat && st.screen === 'today') st.offerNext = { kind: before.kind, title: before.title, time: before.time, remind: before.remind ?? null, notes: before.notes || '', contactId: before.contactId || null };
      remindersChanged();
      if (status === 'planned') return render(), true;
      offerUndo(status === 'done' ? `${before.title}: done.` : `${before.title}: cancelled.`, async () => { await putEvent(r.id, before); st.offerNext = null; remindersChanged(); });
      return true;
    }
    case 'askMoved': st.occ = { id: b.dataset.id, date: b.dataset.d }; st.calView = 'month'; st.calDay = b.dataset.d; st.calMonth = b.dataset.d.slice(0, 7); startMove(); set({ screen: 'calendar' }); return true;
    case 'occMove': st.occ = { id: b.dataset.id, date: b.dataset.d }; st.changeKey = null; startMove(); return true;
    case 'moveCancel': st.movingKey = null; st.moveDraft = null; set({ moving: false }); return true;
    case 'moveSave': {
      const r = evById(st.occ.id), m = st.moveDraft, before = r.data;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) return toast('Pick the new day first.'), true;
      const newId = store.newRecordId();
      const { updated, created } = move(before, st.occ.date, m.date, m.time, newId);
      await putEvent(r.id, updated);
      if (created) await putEvent(newId, created);
      remindersChanged();
      st.occ = { id: created ? newId : r.id, date: m.date };
      st.movingKey = null; st.moveDraft = null; st.calDay = m.date; st.calMonth = m.date.slice(0, 7);
      set({ moving: false });
      offerUndo(`Moved to ${dayInText(m.date)}.`, async () => {
        await putEvent(r.id, before);
        if (created) await deleteEvent(newId);
        st.occ = { id: r.id, date: before.repeat ? m.from : before.date };
        remindersChanged();
      });
      return true;
    }
    case 'editEvent': {
      if (b.dataset.id) st.occ = { id: b.dataset.id, date: b.dataset.d };
      st.changeKey = null;
      const r = evById(st.occ.id), ev = r.data;
      st.draft = { id: r.id, kind: ev.kind, title: ev.title, date: ev.date, time: ev.time || '', repeat: repeatId(ev.repeat), remind: ev.remind ?? null, notes: ev.notes || '', contactId: ev.contactId || null, where: ev.where || null, place: ev.place || '' };
      set({ screen: 'edit', msg: '' }); return true;
    }
    case 'workTap': if (!canEdit()) { toast(VIEW_ONLY); return true; } st.workTap = b.dataset.d || null; render(); return true;
    case 'workEdit': st.workTap = null; st.changeDay = b.dataset.d; st.hoursDraft = null; set({ screen: 'workWeek' }); return true;
    case 'delOne': {
      const r = evById(st.occ.id), before = r.data;
      await putEvent(r.id, skip(before, st.occ.date));
      remindersChanged();
      st.draft = null; set({ screen: 'calendar' });
      offerUndo(`Deleted ${before.title} for ${dayInText(st.occ.date)}.`, async () => { await putEvent(r.id, before); remindersChanged(); });
      return true;
    }
    // Stop repeating: none from this day on; the days before stay (Jen, Nov 29).
    case 'occStop': {
      const r = evById(b.dataset.id), date = b.dataset.d, before = r.data, after = stopRepeat(before, date);
      if (after) await putEvent(r.id, after); else await deleteEvent(r.id);
      remindersChanged(); st.changeKey = null;
      offerUndo(`${before.title} stopped. Days before ${dayInText(date)} stay.`, async () => { await putEvent(r.id, before); remindersChanged(); });
      render(); return true;
    }
    case 'delAll': {
      const r = evById(st.occ.id), before = r.data;
      await deleteEvent(r.id);
      remindersChanged();
      st.draft = null; set({ screen: 'calendar' });
      offerUndo(`Deleted ${before.title}.`, async () => { await putEvent(r.id, before); remindersChanged(); });
      return true;
    }
    case 'offerNextYes': { const n = st.offerNext; st.offerNext = null; st.draft = newDraft(n.kind, '', n); set({ screen: 'edit', msg: '' }); return true; }
    case 'offerNextNo': st.offerNext = null; render(); return true;
    case 'undo': { const u = st.undo; st.undo = null; clearTimeout(st.undoT); if (u) { await u.fn(); if (u.files?.length) await store.releaseFiles(u.files, { remove: false }); } render(); return true; }
  }
  return false;
}
function startMove() {
  const ev = evById(st.occ.id).data;
  st.moveDraft = { date: st.occ.date, time: ev.time || '', from: st.occ.date };
  st.movingKey = st.occ.id + '|' + st.occ.date;
  render();
}
function addMonths(m, n) {
  const y = +m.slice(0, 4), mo = +m.slice(5) - 1 + n;
  const yy = y + Math.floor(mo / 12), mm = ((mo % 12) + 12) % 12 + 1;
  return `${yy}-${String(mm).padStart(2, '0')}`;
}

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadEvents,
  screens: {
    calendar: { tab: 'calendar', draw: () => withMenu('Calendar', 'calendar', calendarHtml().replace('<main class="screen">', () => '<main class="screen">' + carLinkAsk())) },
    add: { tab: 'add', draw: () => withMenu('Add', 'plus', addHtml()) },
    edit: { tab: 'add', draw: () => withMenu(st.draft.id ? 'Change' : 'Add ' + kindOf(st.draft.kind).label.toLowerCase(), 'plus', editHtml(), st.draft.id ? 'event' : 'add') },
    event: { tab: 'calendar', draw: () => withMenu(kindOf(evById(st.occ?.id)?.data.kind).label, 'calendar', eventHtml(), st.moving ? null : st.eventBack || 'calendar') },
  },
  // Its other taps: true when one was handled.
  act: calendarAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['occStop', 'workEdit', 'addOn', 'calDayAdd', 'newContactForEvent', 'addKind', 'saveEvent', 'occDone', 'occChange', 'occNote', 'occNoteSave', 'pickAllDay', 'pickWhere', 'occCancel', 'occPlanned', 'askMoved', 'occMove', 'moveSave', 'editEvent', 'delOne', 'delAll', 'offerNextYes'],
};
