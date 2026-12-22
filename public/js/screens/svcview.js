// Sabbath and holy day services all year (version 0.71.0, docs/SERVICES-PLAN.md S1), shared word for
// word by the app (screens/services.js) and the prototype: More → Services, her usual times, Add a
// service, a year's list and its print, and the service on Today and the calendar. A service's own
// page, its marks and the speaker are the Feast's (screens/feastview.js), on the same records.
//
// io is the Feast's (feastview.js), with:
//   io.svcUsual() → [...]     io.setSvcUsual(list)     (core/services.js has its shape)
//   io.myCongs()   Bible study's congregations she added     io.name()   her first name
// io.st: svUs (the usual times' form), svAdd ({ date }), svYear, svList ('went' | 'online' | 'missed' | 'none' | 'all').
import * as ysV from '../core/services.js';
import * as fcV from '../core/feast.js';
import { chevF, dayShort, escF, msgF, svcAct, svcCogwa, svcCongListHtml, svcCongRefF, svcCxF, svcMarkChips, svcPlaceText, svcSermonLine, svcSickOn } from './feastview.js';
import { tidyName } from '../core/study.js';
import { addDays, formatTime, mdy, weekday } from '../core/dates.js';
import { icon } from '../icons.js';

const svNow = (io) => io.now?.() || '00:00';
const svWho = (v) => fcV.svcSpeaker(v) || 'Speaker not known yet';
const svHasTimes = (io) => (io.svcUsual?.() || []).length > 0;
// "Went", "Missed: sick", or "Not marked" once it has started.
const svState = (io, v) => fcV.svcStatusText(v) || (fcV.svcStarted(v, io.today(), svNow(io)) ? 'Not marked' : '');

// A service as a row: its day and time, what it is, the speaker, where, and what happened.
export function yearSvcRowHtml(io, v, { day = dayShort(v.date), state = svState(io, v), sermon = '' } = {}) {
  const at = v.kind === 'feast' ? '' : svcPlaceText(v);
  return `<button class="evrow" data-act="svOpen" data-id="${escF(v.id)}"><span class="when">${day ? escF(day) + '<br>' : ''}${escF(formatTime(v.time))}</span><span class="what">${escF(v.name)}<div class="muted small" style="font-weight:400">${escF([svWho(v), at].filter(Boolean).join(' · '))}</div>${state ? `<div class="small" style="font-weight:400"><strong>${escF(state)}</strong></div>` : ''}${sermon ? `<div class="small" style="font-weight:400">${escF(sermon)}</div>` : ''}</span>${chevF()}</button>`;
}

// ---------- the calendar and More's tile ----------
export const svcOnDay = (io, iso) => ysV.servicesOnDay(svcCxF(io), iso);
export const svcCalRows = (io, iso, day = '') => svcOnDay(io, iso).map((v) => yearSvcRowHtml(io, v, { day, state: fcV.svcStatusText(v) }));
export const anySvcs = (io) => svHasTimes(io) || svcCxF(io).recs.some((r) => !r.data.off);
export function svcMoreText(io) {
  if (!svHasTimes(io)) return 'Add the service times';
  const today = io.today(), now = svNow(io), v = ysV.comingSvcDays(svcCxF(io), today).flatMap((d) => d.list).find((x) => !x.status && !(x.date === today && fcV.svcStarted(x, today, now)));
  return v ? [`${dayShort(v.date).slice(0, 3)} ${formatTime(v.time)}`, fcV.svcSpeaker(v)].filter(Boolean).join(' · ') : 'Your services';
}

// ---------- Today ----------
// On a service's day, the service with Went, Watched online and Missed from its start; the day before,
// tomorrow's with its speaker. Nothing before she sets her times (or the Feast's).
export function svcTodayHtml(io) {
  const today = io.today(), now = svNow(io), list = svcOnDay(io, today), next = svcOnDay(io, addDays(today, 1));
  if (!list.length && !next.length) return '';
  const line = (v, on) => {
    const st = fcV.svcStatusText(v), was = v.status === 'went' || v.status === 'online', sermon = was ? svcSermonLine(io, v, list) : '', at = v.kind === 'feast' ? '' : svcPlaceText(v);
    const sick = on && !v.status && svcSickOn(io, v.date).length;
    return `<div class="stack" style="gap:0.4rem"><button class="evrow" style="padding:0;border:0" data-act="svOpen" data-id="${escF(v.id)}"><span class="what">${escF(v.name)} · ${escF(formatTime(v.time))}<div class="muted small" style="font-weight:400">${escF([svWho(v), at].filter(Boolean).join(' · '))}</div>${st ? `<div class="small" style="font-weight:400"><strong>${escF(st)}</strong></div>` : ''}${sick ? '<div class="small" style="font-weight:400">Sick today (from How I feel)</div>' : ''}${sermon ? `<div class="small" style="font-weight:400">${escF(sermon)}</div>` : ''}</span>${chevF()}</button>
      ${on && io.canEdit() && !v.status && fcV.svcStarted(v, today, now) ? svcMarkChips(v) : ''}
      ${on && io.canEdit() && was && !sermon ? `<button class="btn2" data-act="svSermon" data-id="${escF(v.id)}" style="align-self:flex-start">${icon('book', 20)} Add the sermon to Bible study</button>` : ''}</div>`;
  };
  return `<section class="card stack">${list.length ? `<p class="label" style="margin:0">Services today</p>${list.map((v) => line(v, true)).join('')}` : ''}${next.length ? `<p class="label" style="margin:0">Tomorrow</p>${next.map((v) => line(v, false)).join('')}` : ''}</section>`;
}

// ---------- More → Services ----------
const svUsualNow = (io) => ysV.usualOn(io.svcUsual?.() || [], io.today());
function svUsualLines(u) {
  return [['Sabbath', u.sabbath], ['Holy days', [u.holy || u.sabbath, u.holy2].filter(Boolean).map(formatTime).join(' and ')], ['Passover', u.passover], ['Where', svcPlaceText(u)]]
    .filter(([, v]) => v).map(([k, v]) => `<div class="line"><span>${k}</span><strong>${escF(/^\d{2}:\d{2}$/.test(v) ? formatTime(v) : v)}</strong></div>`).join('');
}
export function servicesHtml(io) {
  const cx = svcCxF(io), today = io.today(), u = svUsualNow(io), edit = io.canEdit(), year = Number(today.slice(0, 4));
  const coming = ysV.comingSvcDays(cx, today), c = ysV.yearCounts(ysV.yearSvcs(cx, year, today, svNow(io)));
  const why = Object.entries(c.why).map(([k, n]) => `${fcV.svcWhyWord(k).toLowerCase()} ${n}`).join(', ');
  const count = (k, label, n, sub = '') => (n ? `<button class="evrow" data-act="svYearOpen" data-v="${k}" data-y="${year}"><span class="what">${label}${sub ? `<div class="muted small" style="font-weight:400">${escF(sub)}</div>` : ''}</span><strong>${n}</strong>${chevF()}</button>` : '');
  const past = ysV.svcYears(cx, today).filter((y) => y !== year);
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">Usual times</p>
      ${u ? svUsualLines(u) : '<p style="margin:0">What time are services? Type them once, and every Sabbath and holy day has them.</p>'}
      ${edit ? `<button class="${u ? 'btn2' : 'btn main'}" data-act="svUsual">${u ? 'Change' : 'Add the service times'}</button>` : ''}</section>
    ${coming.length ? `<section class="card"><p class="label">Coming up</p>${coming.map((d) => (d.list.length ? d.list.map((v) => yearSvcRowHtml(io, v)).join('')
      : `<button class="evrow" data-act="svNew" data-d="${d.date}"${edit ? '' : ' disabled'}><span class="when">${escF(dayShort(d.date))}</span><span class="what muted" style="font-weight:400">No service</span>${chevF()}</button>`)).join('')}</section>` : ''}
    ${c.of ? `<section class="card"><p class="label">This year</p>${count('went', 'Went', c.went)}${count('online', 'Watched online', c.online)}${count('missed', 'Missed', c.missed, why)}${count('none', 'Not marked', c.none)}</section>` : ''}
    ${edit && u ? `<button class="btn2" data-act="svAddNew">${icon('plus', 20)} Add a service</button>` : ''}
    ${c.of ? `<button class="btn2" data-act="svPrintOpen" data-y="${year}">${icon('print', 20)} Print this year</button>` : ''}
    ${past.length ? `<div class="chips">${past.map((y) => `<button class="chip" data-act="svYearOpen" data-v="all" data-y="${y}">${y}</button>`).join('')}</div>` : ''}</main>`;
}

// ---------- her usual times ----------
export function svcUsualHtml(io) {
  const x = io.st.svUs;
  if (!x) return '<main class="screen"></main>';
  svcCogwa(io);
  const box = (label, k, v, sub = '') => `<label class="stack"><span class="label">${label}</span><input class="input" type="time" data-ff="${k}" value="${escF(v)}">${sub ? `<span class="muted small">${sub}</span>` : ''}</label>`;
  const place = svcPlaceText(x);
  return `<main class="screen"><section class="card stack">
      ${box('Sabbath', 'svUsSab', x.sabbath)}
      ${box('Holy days (optional)', 'svUsHoly', x.holy, 'Leave it empty if it’s the same as the Sabbath.')}
      ${box('Second holy day service (optional)', 'svUsHoly2', x.holy2)}
      ${box('Passover (optional)', 'svUsPass', x.passover, 'The evening before Passover.')}</section>
    <section class="card stack">${place ? `<div class="stack"><span class="label">Your congregation</span><div class="row" style="align-items:center;flex-wrap:nowrap"><strong style="flex:1">${escF(place)}</strong><button class="btn2" style="flex:0 0 auto" data-act="svUsCgClear">Change</button></div></div>`
      : `<label class="stack"><span class="label">Your congregation (optional)</span><input class="input" data-ff="svUsCg" value="${escF(x.cgText)}" autocomplete="off" placeholder="Type a city or state"></label><div id="svUsCgList">${svcCongListHtml(io, x.cgText, 'svUsCgPick', 'svUsCgOwn')}</div>`}</section>
    <p class="muted small" style="margin:0">These start today. Services before today stay as they were, and the Feast has its own times on its page.</p>
    ${msgF(io.st.fMsg)}
    <button class="btn main" data-act="svUsSave">Save</button>
    <button class="btn2" data-act="svBackHome">Cancel</button></main>`;
}

// ---------- Add a service: which day? ----------
export function svcAddHtml(io) {
  const x = io.st.svAdd;
  if (!x) return '<main class="screen"></main>';
  const today = io.today(), sat = addDays(today, -((weekday(today) + 1) % 7)), quick = [0, 7, 14].map((n) => addDays(sat, -n));
  return `<main class="screen"><section class="card stack"><h2 style="margin:0">Which day?</h2>
      <div class="chips">${quick.map((d) => `<button class="chip" data-act="svAddDay" data-d="${d}" aria-pressed="${x.date === d}">${escF(dayShort(d))}</button>`).join('')}</div>
      <label class="stack"><span class="label">Or another Sabbath or holy day</span><input class="input" type="date" data-ff="svAddDate" value="${escF(x.date)}"></label>
      ${msgF(io.st.fMsg)}</section>
    <button class="btn main" data-act="svAddGo">Next</button>
    <button class="btn2" data-act="svBackHome">Cancel</button></main>`;
}

// ---------- a year's services ----------
const SV_LISTS = [['all', 'All'], ['went', 'Went'], ['online', 'Watched online'], ['missed', 'Missed'], ['none', 'Not marked']];
export const svcYearTitle = (io) => `Services ${io.st.svYear || ''}`.trim();
export function svcYearHtml(io) {
  const s = io.st, year = s.svYear || Number(io.today().slice(0, 4)), k = s.svList || 'all', cx = svcCxF(io);
  const all = ysV.yearSvcs(cx, year, io.today(), svNow(io)), list = all.filter((v) => k === 'all' || (k === 'none' ? !v.status : v.status === k)).reverse();
  return `<main class="screen"><div class="chips" role="group" aria-label="Which services">${SV_LISTS.map(([id, l]) => `<button class="chip" data-act="svListPick" data-v="${id}" aria-pressed="${k === id}">${l}</button>`).join('')}</div>
    <section class="card">${list.length ? list.map((v) => yearSvcRowHtml(io, v, { sermon: svSermonOf(io, v, all) })).join('') : '<p style="margin:0">None.</p>'}</section>
    ${all.length ? `<button class="btn2" data-act="svPrintOpen" data-y="${year}">${icon('print', 20)} Print ${year}</button>` : ''}</main>`;
}
const svSermonOf = (io, v, all) => (['went', 'online'].includes(v.status) ? svcSermonLine(io, v, all.filter((x) => x.date === v.date)) : '');

// ---------- the year's print ----------
export function svcPrintHtml(io) {
  const year = io.st.svYear || Number(io.today().slice(0, 4)), all = ysV.yearSvcs(svcCxF(io), year, io.today(), svNow(io)), c = ysV.yearCounts(all), name = io.name?.();
  const months = [...new Set(all.map((v) => v.date.slice(0, 7)))];
  const line = (v) => { const sermon = svSermonOf(io, v, all).replace('Sermon in Bible study: ', 'Sermon: ');
    return `<div class="flpline">${escF([dayShort(v.date), formatTime(v.time), v.name, fcV.svcSpeaker(v), v.kind === 'feast' ? '' : svcPlaceText(v)].filter(Boolean).join(' · '))}<br><strong>${escF(svState(io, v))}</strong>${sermon ? ` · ${escF(sermon)}` : ''}${v.note ? `<br>${escF(v.note)}` : ''}</div>`; };
  const month = (m) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });
  return `<main class="screen"><div class="noprint stack"><button class="btn main" data-act="print" data-what="your services in ${year}">Print or save as PDF</button>
      <p class="small muted">Your phone's print screen can also save it as a PDF to send.</p></div>
    <section class="card stack flprint"><h2 style="margin:0">${name ? escF(name) + '’s services' : 'Services'} ${year}</h2>
      <div class="muted">${escF([fcV.svcCountsText(c), c.none ? `Not marked ${c.none}` : ''].filter(Boolean).join(' · '))}</div>
      ${all.length ? months.map((m) => `<h3 class="flph">${month(m)}</h3>${all.filter((v) => v.date.startsWith(m)).map(line).join('')}`).join('') : '<p>No services in this year.</p>'}
      <p class="small muted" style="margin:0">From Lifehack.</p></section></main>`;
}

// ---------- typing and taps ----------
const SV_US = { svUsSab: 'sabbath', svUsHoly: 'holy', svUsHoly2: 'holy2', svUsPass: 'passover' };
export function yearSvcInput(e, io) {
  const t = e.target, k = t.dataset?.ff, s = io.st;
  if (s.svUs && SV_US[k]) { s.svUs[SV_US[k]] = t.value; return true; }
  if (s.svUs && k === 'svUsCg') { s.svUs.cgText = t.value; const el = globalThis.document?.getElementById('svUsCgList'); if (el) el.innerHTML = svcCongListHtml(io, t.value, 'svUsCgPick', 'svUsCgOwn'); return true; }
  if (s.svAdd && k === 'svAddDate') { s.svAdd.date = t.value; return true; }
  return false;
}
export const yearSvcTapNames = ['svUsual', 'svUsSave', 'svUsCgPick', 'svUsCgOwn', 'svUsCgClear', 'svBackHome', 'svAddNew', 'svAddDay', 'svAddGo', 'svYearOpen', 'svListPick', 'svPrintOpen'];
export const yearSvcEditTaps = ['svUsual', 'svUsSave', 'svAddNew', 'svAddGo'];
export async function yearSvcAct(act, d, io) {
  const s = io.st, msg = (m) => { s.fMsg = m; io.render(); return true; };
  switch (act) {
    case 'svUsual': { const u = svUsualNow(io) || { sabbath: '', holy: '', holy2: '', passover: '', place: null, placeText: '' }; s.svUs = { ...u, cgText: '' }; s.fMsg = ''; io.go('svcUsual'); return true; }
    case 'svUsCgPick': { const c = svcCongRefF(io, d.id); if (c) { s.svUs.place = c; s.svUs.placeText = ''; s.svUs.cgText = ''; } io.render(); return true; }
    case 'svUsCgOwn': s.svUs.place = null; s.svUs.placeText = tidyName(s.svUs.cgText); s.svUs.cgText = ''; io.render(); return true;
    case 'svUsCgClear': s.svUs.place = null; s.svUs.placeText = ''; s.svUs.cgText = ''; io.render(); globalThis.document?.querySelector('[data-ff="svUsCg"]')?.focus(); return true;
    case 'svUsSave': {
      const r = ysV.cleanUsual(s.svUs), was = io.svcUsual?.() || [];
      if (r.error) return msg(r.error);
      await io.setSvcUsual(ysV.usualFrom(was, r.data, io.today()));
      s.svUs = null; s.fMsg = ''; io.go('services');
      io.undo(`Saved your service times: Sabbath ${formatTime(r.data.sabbath)}.`, async () => { await io.setSvcUsual(was); io.render(); });
      return true;
    }
    case 'svBackHome': s.svUs = null; s.svAdd = null; s.fMsg = ''; io.go('services'); return true;
    case 'svAddNew': s.svAdd = { date: '' }; s.fMsg = ''; io.go('svcAdd'); return true;
    case 'svAddDay': s.svAdd.date = d.d; s.fMsg = ''; io.render(); return true;
    case 'svAddGo': {
      const day = s.svAdd.date, k = /^\d{4}-\d{2}-\d{2}$/.test(day) ? ysV.svcDayKind(day) : null;
      if (!day) return msg('Pick the day.');
      if (!k) return msg(`${mdy(day)} isn’t a Sabbath or a holy day.`);
      const list = svcOnDay(io, day);
      if (list.length === 2) return msg('That day already has two services. Open one from the list to change it.');
      s.svAdd = null; s.fMsg = ''; s.screen = 'services';
      return svcAct('svNew', { d: day }, io); // the service's own form, back to Services after
    }
    case 'svYearOpen': s.svYear = Number(d.y); s.svList = d.v; io.go('svcYear'); return true;
    case 'svListPick': s.svList = d.v; io.render(); return true;
    case 'svPrintOpen': s.svYear = Number(d.y); s.svPrintBack = s.screen === 'svcYear' ? 'svcYear' : 'services'; io.go('svcPrint'); return true;
  }
  return false;
}
