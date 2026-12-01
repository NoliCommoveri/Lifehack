// Health: blood sugar, medications, history and visits, lab results.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import { addDays, shortDate, longDate, mdy } from '../core/dates.js';
import { icon } from '../icons.js';
import * as sugar from '../core/sugar.js';
import * as meds from '../core/meds.js';
import * as visits from '../core/visits.js';
import * as expenses from '../core/expenses.js';
import * as contacts from '../core/contacts.js';
import * as labs from '../core/labs.js';
import * as photos from '../core/photos.js';
import { canEdit, dayLabel, esc, offerUndo, render, set, shortDay, st, toast, today, zone } from './ui.js';
import { contactById } from './contacts.js';
import { mdyShort } from './calendar.js';
import { t12 } from './today.js';
import { logProblem, remindersChanged } from './settings.js';
import { usd2 } from './money.js';
import { fileBtn, pdfText, photoText } from './files.js';
import { addFile } from './files.js';
import { API_URL } from '../config.js';
import { withMenu } from './ui.js';
// ---------- Phase 3: Health (blood sugar and medications) ----------
// Health opens with a 4-way toggle at the top (Blood sugar, Medications, Lab results, History),
// so nothing is more than one tap away. Lab results and History are Phase 6 (below).
const HEALTH_ID = 'health-setup';
// One row of four tabs that fits a phone: a short word under each icon (Session 5 step 23).
const HTABS = [['sugar', 'drop', 'Sugar'], ['meds', 'shield', 'Meds'], ['labs', 'list', 'Labs'], ['history', 'book', 'History']];
export async function loadHealth() {
  st.meds = await store.all('meds');
  st.sugar = (await store.range('sugar', addDays(today(), -120), addDays(today(), 1))).map((r) => ({ id: r.id, ...r.data }));
  st.healthSetup = (await store.get(HEALTH_ID))?.data || { range: null, alert: null, allergies: '' };
  st.procs = await store.all('procedures');
  st.labs = await store.all('labs');
}
const saveHealthSetup = () => store.put('health', st.healthSetup, { id: HEALTH_ID });
const medById = (id) => st.meds.find((m) => m.id === id);
export const contactName = (id) => (id && contactById(id)?.data.name) || '';
export function healthHtml() {
  st.htab ||= 'sugar';
  const toggle = `<div class="htabs four" role="tablist" aria-label="Health">${HTABS.map(([id, ic, label]) => `<button role="tab" class="chip" data-act="htab" data-t="${id}" aria-selected="${st.htab === id}" aria-pressed="${st.htab === id}">${icon(ic, 24)}${label}</button>`).join('')}</div>`;
  const body = st.htab === 'sugar' ? sugarHtml() : st.htab === 'meds' ? medsHtml() : st.htab === 'labs' ? labsHtml() : historyHtml();
  return `<main class="screen">${toggle}${body}
    <p class="muted small">Lifehack shows your numbers and the ranges printed on your reports. It doesn't give medical advice.</p></main>`;
}
// ---- blood sugar ----
function sugarChart(list, range) {
  if (list.length < 2) return '';
  const W = 340, H = 170, vals = list.map((r) => r.value);
  const lo = Math.min(...vals, range?.lo ?? Infinity) - 10, hi = Math.max(...vals, range?.hi ?? -Infinity) + 10;
  const x = (i) => 36 + (i / (list.length - 1)) * (W - 50), y = (v) => 12 + ((hi - v) / (hi - lo)) * (H - 34);
  const ticks = [...new Set([Math.round(lo + 10), range?.lo, range?.hi, Math.round(hi - 10)].filter((v) => v != null))];
  const band = range ? `<rect x="36" y="${y(range.hi).toFixed(1)}" width="${W - 50}" height="${(y(range.lo) - y(range.hi)).toFixed(1)}" fill="var(--tint-green)"/>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Readings, ${esc(shortDate(list[0].date))} to ${esc(shortDate(list[list.length - 1].date))}">${band}
    ${ticks.map((v) => `<text x="30" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text><line x1="36" x2="${W - 14}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)"/>`).join('')}
    <polyline points="${list.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
    ${list.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${i === list.length - 1 ? 5.5 : 4}" fill="${sugar.against(p.value, range) ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
    <text x="36" y="${H - 4}">${esc(shortDate(list[0].date))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${esc(shortDate(list[list.length - 1].date))}</text></svg>`;
}
export function readingWhen(r) {
  const t = today();
  return r.date === t ? `today, ${t12(r.time)}` : r.date === addDays(t, -1) ? `yesterday, ${t12(r.time)}` : `${shortDate(r.date)}, ${t12(r.time)}`;
}
function sugarHtml() {
  const hs = st.healthSetup, last = sugar.latest(st.sugar);
  // Fasting readings on the chart, as the prototype (Jen, Dec 1).
  const list = sugar.recent(st.sugar, today(), { tag: 'Fasting' });
  const s = sugar.stats(list, hs.range);
  // Recent readings: one line each, grouped by day, coloured in or out of her range; tap one for
  // Delete. The last 5 show; See more shows the rest of the last 8 days' worth (Jen, Dec 1).
  const all = [...st.sugar].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const recent = st.rdgMore ? all.slice(0, 30) : all.slice(0, 5);
  const line = (r) => {
    const a = sugar.against(r.value, hs.range), word = a === 'high' ? 'High' : a === 'low' ? 'Low' : '', open = st.rdgOpen === r.id;
    return `<button class="rdg" data-act="rdgOpen" data-id="${esc(r.id)}" aria-expanded="${open}"><span>${esc(t12(r.time))}</span><span class="muted">${esc(r.tag)}</span><span class="rval ${!hs.range ? '' : word ? 'out' : 'in'}">${esc(r.value)}${word ? ` ${word}` : ''}</span></button>
      ${open ? `<div class="rdgopen"><span>${esc(r.value)} mg/dL${hs.range ? `, ${word ? `${word === 'High' ? 'above' : 'below'} your range` : 'in your range'} (${esc(hs.range.lo)}–${esc(hs.range.hi)})` : ''}</span>${canEdit() ? `<button class="btn2" data-act="sugarDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</div>` : ''}`;
  };
  const more = all.length > 5 ? `<button class="link" data-act="rdgMore">${st.rdgMore ? 'See fewer' : `See more (${Math.min(all.length, 30) - 5})`}</button>` : '';
  const recentRows = [...new Set(recent.map((r) => r.date))].map((d) => `<p class="rday">${esc(dayLabel(d))}</p>${recent.filter((r) => r.date === d).map(line).join('')}`).join('')
    + more + `<p class="muted small" style="margin:0.5rem 0 0">${hs.range ? 'Green is in your range, orange is outside it. ' : ''}Tap a reading to ${canEdit() ? 'delete it' : 'see it'}.</p>`;
  const addBtn = canEdit() ? `<button class="btn main" data-act="readingStart">${icon('plus', 24)} Add a reading</button>` : '';
  return `${last ? `<section class="card stack"><div class="row" style="align-items:baseline;flex-wrap:nowrap"><div class="amount" style="text-align:left;flex:0">${esc(last.value)}</div><div>mg/dL · ${esc(last.tag.toLowerCase())}, ${esc(last.date === today() && last.time < '12:00' ? 'this morning' : readingWhen(last))}</div></div>
      ${list.length ? `${sugarChart(list, hs.range)}
      <div class="kv"><span>Average, 14 days</span><strong>${esc(s.avg)}</strong></div>
      ${s.inRange != null ? `<div class="kv"><span>In your range</span><strong>${esc(s.inRange)} of ${esc(s.count)}</strong></div>` : ''}` : '<p class="muted">No fasting readings in the last 14 days.</p>'}
      ${addBtn}</section>
    <section class="card"><p class="label">Recent readings</p>${recentRows}</section>`
    : `${addBtn}<section class="card"><p>No readings yet. Tap <strong>Add a reading</strong> after you check your blood sugar.</p></section>`}
    <button class="icard" data-act="${canEdit() ? 'healthSetupOpen' : 'noop'}">${icon('drop', 28)}<div class="body"><div class="title">Your numbers from your doctor</div>
      <div class="muted">${hs.range ? `Range ${esc(hs.range.lo)}–${esc(hs.range.hi)}` : 'No range set yet'}${hs.alert ? ` · alert under ${esc(hs.alert.lo)} or over ${esc(hs.alert.hi)}` : ''}</div></div>${canEdit() ? `<span class="chev">${icon('chevron')}</span>` : ''}</button>`;
}
// The kinds of reading she picks from, as the prototype: Fasting, Before meal, After meal,
// Bedtime (Jen, Dec 1). Saved under the words readings always had.
const READ_TAGS = [['Fasting', 'Fasting'], ['Before a meal', 'Before meal'], ['After a meal', 'After meal'], ['Bedtime', 'Bedtime']];
// Add a reading: a big number pad, then which kind. Saved with the time now.
export function readingHtml() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  st.readTag ||= sugar.TAGS[0];
  return `<main class="screen">
    <div class="amount" aria-live="polite">${esc(st.pad || '–')} <span class="muted" style="font-size:var(--text)">mg/dL</span></div>
    <div class="numpad">${keys.map((k) => (k ? `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<span></span>')).join('')}</div>
    <div class="chips" role="group" aria-label="When">${READ_TAGS.map(([t, l]) => `<button class="chip" data-act="readTag" data-t="${esc(t)}" aria-pressed="${st.readTag === t}">${esc(l)}</button>`).join('')}</div>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <div class="row"><label class="stack"><span class="label">Day</span><input class="input" type="date" id="readDate" value="${esc(st.readDate || today())}" max="${esc(today())}"></label>
      <label class="stack"><span class="label">Time</span><input class="input" type="time" id="readTime" value="${esc(st.readTime || nowHHMM())}"></label></div>
    <span class="muted small" style="margin-top:-0.4rem">Now unless you change it, for a reading you took earlier.</span>
    <button class="btn main" data-act="readingSave" ${st.pad ? '' : 'disabled'}>Save</button></main>`;
}
const nowHHMM = () => new Intl.DateTimeFormat('en-GB', { timeZone: zone(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
export function healthSetupHtml() {
  const d = st.gdraft;
  const num = (k, label) => `<label class="stack" style="flex:1"><span class="label">${label}</span><input class="input" data-gf="${k}" value="${esc(d[k])}" inputmode="numeric" maxlength="3" autocomplete="off"></label>`;
  return `<main class="screen">
    <p>Type the numbers your doctor gave you. Lifehack uses them to mark readings, and never picks them for you.</p>
    <section class="card stack"><p class="label">Your range</p><p class="small muted" style="margin:0">Readings inside it count as "in your range."</p>
      <div class="row" style="flex-wrap:nowrap">${num('lo', 'From')}${num('hi', 'To')}</div></section>
    <section class="card stack"><p class="label">Alert numbers</p><p class="small muted" style="margin:0">A reading past these shows a note to follow your doctor's plan.</p>
      <div class="row" style="flex-wrap:nowrap">${num('alo', 'Under')}${num('ahi', 'Over')}</div></section>
    <label class="stack card"><span class="label">Allergies, for your printed medicine list</span><input class="input" data-gf="allergies" value="${esc(d.allergies)}" placeholder="For example Penicillin" autocomplete="off"></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="healthSetupSave">Save</button>
    <button class="btn2" data-act="go" data-to="health">Cancel</button></main>`;
}
// ---- medications ----
function medCardHtml(r) {
  const m = r.data, s = meds.refillStatus(m, today()), lf = meds.lastFill(m);
  const sub = [m.how, m.forWhat ? 'for ' + m.forWhat : ''].filter(Boolean).join(' · ');
  const when = s.state === 'none' ? (m.stopped ? 'Stopped' : m.asNeeded ? 'Taken as needed' : 'Not filled yet')
    : s.state === 'out' ? `<strong class="bad">Ran out ${s.daysLeft === 0 ? 'today' : esc(shortDate(s.out))}</strong>`
    : `Runs out about <strong>${esc(shortDate(s.out))}</strong> · ${esc(s.daysLeft)} ${s.daysLeft === 1 ? 'day' : 'days'} left`;
  const who = [contactName(m.prescriberId) && 'From ' + contactName(m.prescriberId), contactName(m.pharmacyId)].filter(Boolean).join(' · ');
  // Folded to its name and "Generic for …"; the chevron opens everything else (Jen, Dec 1).
  const open = (st.medOpen || []).includes(r.id);
  const pill = s.state === 'soon' ? '<span class="pill due">Refill soon</span>' : s.state === 'out' ? '<span class="pill late">Out</span>' : '';
  const head = `<button class="foldrow" data-act="medFold" data-id="${esc(r.id)}" aria-expanded="${open}"><span><span class="title" style="display:block">${esc(m.name)}</span>${m.genericFor ? `<span class="muted">Generic for ${esc(m.genericFor)}</span>` : ''}</span><span class="row" style="flex:0;flex-wrap:nowrap;align-items:center;gap:0.4rem">${pill}<span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></span></button>`;
  if (!open) return `<section class="card">${head}</section>`;
  return `<section class="card stack">${head}
    ${sub ? `<div class="muted">${esc(sub)}</div>` : ''}
    <div>${when}</div>
    ${lf ? `<div class="muted small">Last filled ${esc(shortDate(lf.date))}, ${esc(lf.qty)}</div>` : ''}
    ${who ? `<div class="muted small">${esc(who)}</div>` : ''}
    ${canEdit() ? `<div class="row">${m.stopped ? '' : `<button class="btn2" data-act="medFilled" data-id="${esc(r.id)}">Filled today</button>`}<button class="btn2" data-act="medEdit" data-id="${esc(r.id)}">Change</button></div>
    ${m.stopped ? '' : st.fillFor === r.id ? `<div class="row" style="flex-wrap:nowrap;align-items:flex-end"><label class="stack"><span class="label">Filled on</span><input class="input" type="date" id="fillDate" max="${esc(today())}" value="${esc(today())}"></label><button class="btn" style="flex:0" data-act="medFilled" data-id="${esc(r.id)}" data-pick="1">Save</button></div>`
      : `<button class="link" style="align-self:flex-start;min-height:2.6rem;padding:0" data-act="medFillOther" data-id="${esc(r.id)}">Filled on another day</button>`}` : ''}</section>`;
}
function medsHtml() {
  const list = meds.medOrder(st.meds, today());
  const allergies = st.healthSetup.allergies;
  return `${canEdit() ? `<button class="btn main" data-act="medNew">${icon('plus', 24)} Add a medicine</button>` : ''}
    ${list.length ? list.map(medCardHtml).join('') : '<section class="card"><p>No medicines yet. Add each one once, with how many come in a fill, and Lifehack works out when it runs out.</p></section>'}
    <section class="card"><div class="kv"><span>Allergies</span><strong>${allergies ? esc(allergies) : '<span class="muted">None written down</span>'}</strong></div></section>
    ${list.length ? '<button class="btn2" data-act="go" data-to="medPrint">Print my list</button>' : ''}
    <p class="muted small">Refill reminders only, never reminders to take a dose. They say just "A refill is coming up", so the medicine's name never shows on your lock screen.</p>`;
}
export function medEditHtml() {
  const d = st.mdraft;
  const field = (k, label, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-mf="${k}" value="${esc(d[k])}" autocomplete="off" ${attrs}></label>`;
  const chip = (act, v, label, on) => `<button class="chip" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
  const pick = (k, kind, label) => {
    const opts = st.contacts.filter((c) => c.data.kind === kind).sort((a, b) => a.data.name.localeCompare(b.data.name));
    return `<label class="stack"><span class="label">${label}</span><select class="input" data-mf="${k}"><option value="">${opts.length ? 'None' : 'Add them in Contacts first'}</option>${opts.map((c) => `<option value="${esc(c.id)}" ${c.id === d[k] ? 'selected' : ''}>${esc(c.data.name)}</option>`).join('')}</select></label>`;
  };
  return `<main class="screen">
    ${field('name', 'Name and strength', 'placeholder="For example Allergy tablet 10 mg"')}
    ${field('genericFor', 'Generic for (optional)', 'placeholder="For example Claritin"')}
    <section class="card stack"><p class="label">How you take it</p><div class="chips">${meds.HOW_CHOICES.map((h) => chip('medHow', h, h, d.how === h)).join('')}</div>
      ${field('how', 'Or in your own words', 'placeholder="For example 1 every other day"')}</section>
    ${d.asNeeded ? '' : `<section class="card stack"><p class="label">How many a day</p><div class="chips">${meds.PER_DAY_CHOICES.map((n) => chip('medPerDay', n, meds.perDayText(n), Number(d.perDay) === n)).join('')}</div></section>`}
    <section class="card stack"><p class="label">How many come in a fill</p><div class="chips">${meds.SUPPLY_CHOICES.map((n) => chip('medSupply', n, n, Number(d.supply) === n)).join('')}</div>
      ${field('supply', 'Or type it', 'inputmode="numeric" maxlength="4"')}</section>
    <section class="card stack"><p class="label">Last filled</p>
      <input type="date" class="input" data-mf="lastDate" value="${esc(d.lastDate)}" max="${today()}" aria-label="Last filled">
      <p class="small muted" style="margin:0">With ${esc(d.supply || '…')} in it. After this, tap <strong>Filled today</strong> each time you pick it up.</p></section>
    ${d.asNeeded ? '' : `<section class="card stack"><p class="label">Remind me before it runs out</p><div class="chips">${meds.REMIND_CHOICES.map((n) => chip('medRemind', n, `${n} days`, d.remindDays === n)).join('')}${chip('medRemind', '', 'No reminder', d.remindDays == null)}</div></section>`}
    ${field('forWhat', 'What it’s for (optional)', 'placeholder="For example Allergies"')}
    ${pick('prescriberId', 'doctor', 'Prescribed by')}
    ${pick('pharmacyId', 'pharmacy', 'Pharmacy')}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-mf="notes" rows="2">${esc(d.notes)}</textarea></label>
    <label class="row check"><input type="checkbox" data-mf="asNeeded" ${d.asNeeded ? 'checked' : ''}> <span>Only as needed (no run-out date)</span></label>
    ${d.id ? `<label class="row check"><input type="checkbox" data-mf="stopped" ${d.stopped ? 'checked' : ''}> <span>I stopped taking this</span></label>` : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="medSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="medDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="health">Cancel</button></main>`;
}
// The printed list: for the doctor's office, or the emergency binder. Medicines she still takes.
export function medPrintHtml() {
  const list = meds.medOrder(st.meds, today()).filter((r) => !r.data.stopped);
  const name = st.settings.name;
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to send.</p></div>
    <section class="card stack"><h2 style="margin:0">${name ? esc(name) + '’s medicines' : 'My medicines'}</h2><div class="muted">${esc(longDate(today()))}</div>
      <div><strong>Allergies:</strong> ${esc(st.healthSetup.allergies || 'None written down')}</div>
      <table class="medlist"><thead><tr><th>Medicine</th><th>How I take it</th><th>For</th><th>Prescribed by</th></tr></thead><tbody>
      ${list.map((r) => `<tr><td><strong>${esc(r.data.name)}</strong>${r.data.genericFor ? `<br><span class="small">Generic for ${esc(r.data.genericFor)}</span>` : ''}</td><td>${esc(r.data.how || (r.data.asNeeded ? 'As needed' : ''))}</td><td>${esc(r.data.forWhat)}</td><td>${esc(contactName(r.data.prescriberId))}</td></tr>`).join('')}
      </tbody></table>
      ${(() => { const ph = [...new Set(list.map((r) => r.data.pharmacyId).filter(Boolean))].map((id) => contactById(id)?.data).filter(Boolean); return ph.length ? `<div><strong>Pharmacy:</strong> ${ph.map((p) => esc(p.name) + (p.phone ? ' · ' + esc(p.phone) : '')).join('; ')}</div>` : ''; })()}
      <p class="small muted" style="margin:0">From Lifehack.</p></section></main>`;
}
function medDraftOf(r) {
  const m = r ? r.data : meds.emptyMed(), lf = meds.lastFill(m);
  return { ...m, id: r?.id || null, lastDate: lf?.date || today(), lastQty: lf?.qty ?? null };
}
export async function healthAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'htab': st.htab = d.t; st.hview = null; render(); return true;
    case 'medFold': { const o = new Set(st.medOpen || []); if (o.has(d.id)) o.delete(d.id); else o.add(d.id); st.medOpen = [...o]; render(); return true; }
    case 'hview': st.hview = d.v || null; st.vFilter = null; render(); window.scrollTo(0, 0); return true;
    case 'rdgMore': st.rdgMore = !st.rdgMore; render(); return true;
    case 'readingStart': st.pad = ''; st.readDate = ''; st.readTime = ''; set({ screen: 'reading', msg: '' }); return true;
    case 'pad': {
      if (d.k === '⌫') st.pad = st.pad.slice(0, -1); else if (st.pad.length < 3 && !(st.pad === '' && d.k === '0')) st.pad += d.k;
      st.msg = ''; render(); return true;
    }
    case 'readTag': st.readTag = d.t; render(); return true;
    case 'readingSave': {
      // A reading taken earlier (Jen, Nov 30): her day and time, never after now.
      const field = (id, keep) => (typeof document === 'undefined' ? null : document.getElementById(id)?.value) || keep;
      const date = field('readDate', st.readDate) || today(), time = field('readTime', st.readTime) || nowHHMM();
      if (date > today() || (date === today() && time > nowHHMM())) { set({ msg: 'That time hasn’t happened yet. Pick when you took it.' }); return true; }
      const { reading, error } = sugar.cleanReading({ value: st.pad, date, time, tag: st.readTag });
      if (error) { set({ msg: error }); return true; }
      st.readDate = ''; st.readTime = '';
      const id = await store.put('sugar', reading, { date: reading.date });
      st.sugar.push({ id, ...reading });
      st.pad = ''; st.htab = 'sugar';
      const note = sugar.alertText(reading.value, st.healthSetup.alert);
      set({ screen: 'health', msg: '' });
      offerUndo(note || `Saved ${reading.value} mg/dL.`, async () => { await store.remove(id); st.sugar = st.sugar.filter((x) => x.id !== id); });
      if (note) alert(note);
      return true;
    }
    case 'rdgOpen': st.rdgOpen = st.rdgOpen === d.id ? null : d.id; render(); return true;
    case 'sugarDelete': {
      const r = st.sugar.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.sugar = st.sugar.filter((x) => x.id !== r.id); st.rdgOpen = null;
      offerUndo(`Deleted ${r.value}.`, async () => { const { id, ...data } = r; await store.put('sugar', data, { id, date: data.date }); st.sugar.push(r); });
      render(); return true;
    }
    case 'healthSetupOpen': {
      const h = st.healthSetup;
      st.gdraft = { lo: h.range?.lo ?? '', hi: h.range?.hi ?? '', alo: h.alert?.lo ?? '', ahi: h.alert?.hi ?? '', allergies: h.allergies || '' };
      set({ screen: 'healthSetup', msg: '' }); return true;
    }
    case 'healthSetupSave': {
      const g = st.gdraft, r = sugar.cleanRange(g.lo, g.hi), a = sugar.cleanRange(g.alo, g.ahi);
      if (r.error || a.error) { set({ msg: r.error ? 'Your range: ' + r.error : 'Alert numbers: ' + a.error }); return true; }
      st.healthSetup = { ...st.healthSetup, range: r.range, alert: a.range, allergies: String(g.allergies || '').trim().slice(0, 200) };
      await saveHealthSetup(); toast('Saved.');
      set({ screen: 'health', msg: '' }); return true;
    }
    case 'medNew': st.mdraft = medDraftOf(null); set({ screen: 'medEdit', msg: '' }); return true;
    case 'medEdit': st.mdraft = medDraftOf(medById(d.id)); set({ screen: 'medEdit', msg: '' }); return true;
    case 'medHow': st.mdraft.how = d.v; if (d.v === 'As needed') st.mdraft.asNeeded = true; else { const n = { '2 a day': 2, '1 with each meal': 3 }[d.v] || 1; st.mdraft.perDay = n; st.mdraft.asNeeded = false; } render(); return true;
    case 'medPerDay': st.mdraft.perDay = Number(d.v); render(); return true;
    case 'medSupply': st.mdraft.supply = Number(d.v); render(); return true;
    case 'medRemind': st.mdraft.remindDays = d.v === '' ? null : Number(d.v); render(); return true;
    case 'medSave': {
      const m = st.mdraft, prev = m.id ? medById(m.id)?.data : null;
      let fills = prev ? [...prev.fills] : [];
      // "Last filled" is the newest fill: a later day adds one, the same or an earlier day corrects it.
      if (m.lastDate) {
        const last = fills[fills.length - 1], fill = { date: m.lastDate, qty: Number(m.supply) };
        if (!last || m.lastDate > last.date) fills.push(fill); else fills[fills.length - 1] = fill;
      }
      const { med, error } = meds.cleanMed({ ...m, fills });
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('meds', med, m.id ? { id: m.id } : {});
      const i = st.meds.findIndex((x) => x.id === id);
      if (i >= 0) st.meds[i] = { ...st.meds[i], data: med }; else st.meds.push({ id, table: 'meds', data: med });
      st.mdraft = null; remindersChanged(); toast(`${med.name} saved.`);
      set({ screen: 'health', htab: 'meds', msg: '' }); return true;
    }
    case 'medDelete': {
      const r = medById(st.mdraft.id);
      if (!r || !confirm(`Delete ${r.data.name} and its fills? If you only stopped taking it, tick "I stopped taking this" instead.`)) return true;
      await store.remove(r.id); st.meds = st.meds.filter((x) => x.id !== r.id); st.mdraft = null; remindersChanged();
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('meds', r.data, { id: r.id }); st.meds.push(r); remindersChanged(); });
      set({ screen: 'health', htab: 'meds', msg: '' }); return true;
    }
    case 'medFillOther': st.fillFor = st.fillFor === d.id ? null : d.id; render(); return true;
    case 'medFilled': {
      const r = medById(d.id);
      if (!r) return true;
      // Filled on another day (Jen, Nov 30): the day she picked, never after today.
      const picked = d.pick ? ((typeof document === 'undefined' ? null : document.getElementById('fillDate')?.value) ?? st.fillDate) : '';
      const on = /^\d{4}-\d{2}-\d{2}$/.test(picked || '') && picked <= today() ? picked : today();
      const before = r.data, after = meds.addFill(before, on);
      st.fillFor = null;
      await store.put('meds', after, { id: r.id }); r.data = after; remindersChanged();
      const out = meds.runsOut(after);
      offerUndo(`Filled ${on === today() ? 'today' : shortDate(on)}.${out ? ` Runs out about ${shortDate(out)}.` : ''}`, async () => { await store.put('meds', before, { id: r.id }); r.data = before; remindersChanged(); });
      render(); return true;
    }
  }
  return false;
}
// ---- Health → History: doctors, past surgeries and procedures, visits ----
const doctorRecords = () => (st.contacts || []).filter((r) => r.data.kind === 'doctor').sort((a, b) => (b.data.useCount || 0) - (a.data.useCount || 0) || a.data.name.localeCompare(b.data.name));
const visitList = () => visits.visits(st.events || [], st.contacts || [], today());
const spentOn = (eventId, date) => expenses.total(expenses.expensesOn(st.expenses || [], eventId, date));
function shownVisits() { return visits.filterVisits(visitList(), st.vFilter || null); }
// History (Jen, Dec 1): the 3 most recent visits on top, then colored tiles for My doctors,
// Past surgeries and procedures, and All visits; each tile opens its own list (st.hview).
function historyHtml() {
  const docs = doctorRecords(), all = visitList(), procs = visits.procedureOrder(st.procs || []);
  const visitRow = (v) => { const spent = spentOn(v.id, v.date); return `<button class="evrow" data-act="openOcc" data-id="${esc(v.id)}" data-d="${v.date}"><span class="what"><span class="muted small" style="font-weight:400">${esc(shortDay(v.date))}</span><br>${esc(v.doctor)} · ${esc(v.title)}${v.notes ? `<div class="muted small" style="font-weight:400">${esc(v.notes)}</div>` : ''}${spent ? `<div class="muted small" style="font-weight:400">Spent ${esc(usd2(spent))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`; };
  const back = '<button class="btn2" style="align-self:flex-start" data-act="hview" data-v="">‹ History</button>';
  const note = '<p class="muted small">Doctor appointments become visits by themselves once the day passes, unless you marked them cancelled. Lifehack still asks the next morning if it happened.</p>';
  if (st.hview === 'doctors') return `${back}<section class="card"><p class="label">My doctors</p>
      ${docs.length ? docs.map((r) => `<button class="evrow" data-act="openContact" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}<div class="muted small" style="font-weight:400">${esc(contacts.subtitle(r.data) || 'Doctor')}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">No doctors yet.</p>'}
      ${canEdit() ? '<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="newDoctor">+ Add a doctor</button>' : ''}</section>`;
  if (st.hview === 'procs') return `${back}<section class="card"><p class="label">Past surgeries and procedures</p>
      ${procs.length ? procs.map((r) => `<button class="evrow" data-act="procOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.what)}${r.data.who || r.data.where ? `<div class="muted small" style="font-weight:400">${esc([r.data.who, r.data.where].filter(Boolean).join(' · '))}</div>` : ''}</span><span class="muted">${esc(procWhen(r.data.when))}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">None written down yet.</p>'}
      ${canEdit() ? '<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="procNew">+ Add a past surgery or procedure</button>' : ''}</section>
    <button class="btn2" data-act="go" data-to="visitPrint" data-mode="history">Print history</button>`;
  if (st.hview === 'visits') {
    const f = visits.visitFilters(all), vf = st.vFilter || null;
    const chip = (label, val, on) => `<button class="chip" data-act="vFilter" data-v="${esc(JSON.stringify(val))}" aria-pressed="${on}">${esc(label)}</button>`;
    const filters = all.length ? `${chip('All visits', null, !vf)}
      ${f.doctors.length > 1 ? `<p class="label" style="margin:0.4rem 0 0.2rem">By doctor</p><div class="chips">${f.doctors.map(([id, name]) => chip(name, { doctor: id }, vf?.doctor === id)).join('')}</div>` : ''}
      ${f.kinds.length > 1 ? `<p class="label" style="margin:0.4rem 0 0.2rem">By kind of doctor</p><div class="chips">${f.kinds.map((k) => chip(k, { kind: k }, vf?.kind === k)).join('')}</div>` : ''}` : '';
    const shown = visits.filterVisits(all, vf);
    return `${back}<section class="card"><p class="label">All visits</p>${filters ? `<div class="chips" style="margin-bottom:0.4rem">${filters}</div>` : ''}
      ${shown.length ? shown.map(visitRow).join('') : '<p class="muted" style="margin:0">No visits yet. A doctor appointment becomes a visit once its day has passed.</p>'}</section>
    <button class="btn2" data-act="go" data-to="visitPrint" data-mode="visits" ${shown.length ? '' : 'disabled'}>Print these visits</button>${note}`;
  }
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const tile = (v, ic, tint, title, sub) => `<button class="tile ${tint}" data-act="hview" data-v="${v}">${icon(ic, 30)}<span>${title}</span><span class="small" style="font-weight:400">${sub}</span></button>`;
  return `<section class="card"><p class="label">Recent visits</p>
      ${all.length ? all.slice(0, 3).map(visitRow).join('') : '<p class="muted" style="margin:0">No visits yet. A doctor appointment becomes a visit once its day has passed.</p>'}</section>
    <div class="tiles">
      ${tile('doctors', 'heart', 't-teal', 'My doctors', esc(docs.length ? n(docs.length, 'doctor', 'doctors') : 'None yet'))}
      ${tile('procs', 'list', 't-purple', 'Past surgeries and procedures', esc(procs.length ? procs.length + ' written down' : 'None yet'))}
      ${tile('visits', 'calendar', 't-green', 'All visits', esc(all.length ? n(all.length, 'visit', 'visits') : 'None yet'))}
    </div>${note}`;
}
const procWhen = (w) => (!w ? '' : w.length === 7 ? `${w.slice(5)}/${w.slice(0, 4)}` : w);
export function procEditHtml() {
  const d = st.proc;
  return `<main class="screen">
    <label class="stack"><span class="label">What was it?</span><input class="input" data-pr="what" value="${esc(d.what)}" placeholder="For example Gallbladder removal" autocomplete="off"></label>
    <label class="stack"><span class="label">Who did it (optional)</span><input class="input" data-pr="who" value="${esc(d.who)}" placeholder="For example Dr. Lee" autocomplete="off"></label>
    <label class="stack"><span class="label">Where it happened (optional)</span><input class="input" data-pr="where" value="${esc(d.where)}" placeholder="The clinic, hospital or care facility" autocomplete="off"></label>
    <div class="stack"><span class="label">When (optional)</span><div class="row" style="flex-wrap:nowrap"><select class="input" data-pr="month" style="flex:1" aria-label="Month"><option value="">Month</option>${visits.MONTHS.map((m, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}" ${d.month === v ? 'selected' : ''}>${m}</option>`; }).join('')}</select><input class="input" data-pr="year" style="flex:0 0 6.5rem" inputmode="numeric" maxlength="4" value="${esc(d.year)}" placeholder="Year" aria-label="Year"></div></div>
    <label class="stack"><span class="label">Notes (optional)</span><textarea class="input" rows="3" data-pr="notes">${esc(d.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="procSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="procDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="health">Cancel</button></main>`;
}
// Printed: her history (allergies, surgeries, doctors, every visit) or the visits she filtered.
export function visitPrintHtml() {
  const mode = st.printMode || 'visits', name = st.settings.name, vf = st.vFilter;
  const which = vf?.doctor ? contactName(vf.doctor) : vf?.kind || '';
  const list = mode === 'history' ? visitList() : shownVisits();
  const history = mode === 'history' ? `<div><strong>Allergies:</strong> ${esc(st.healthSetup.allergies || 'None written down')}</div>
    <h3 style="margin:0.6rem 0 0">Past surgeries and procedures</h3>
    ${(st.procs || []).length ? `<table class="medlist"><thead><tr><th>What</th><th>Who and where</th><th>When</th></tr></thead><tbody>${visits.procedureOrder(st.procs).map((r) => `<tr><td>${esc(r.data.what)}${r.data.notes ? `<br><span class="small">${esc(r.data.notes)}</span>` : ''}</td><td>${esc(r.data.who)}${r.data.where ? `${r.data.who ? '<br>' : ''}<span class="small">${esc(r.data.where)}</span>` : ''}</td><td>${esc(procWhen(r.data.when))}</td></tr>`).join('')}</tbody></table>` : '<p style="margin:0">None written down.</p>'}
    <h3 style="margin:0.6rem 0 0">My doctors</h3>
    ${doctorRecords().length ? `<table class="medlist"><tbody>${doctorRecords().map((r) => `<tr><td><strong>${esc(r.data.name)}</strong>${r.data.genericFor ? `<br><span class="small">Generic for ${esc(r.data.genericFor)}</span>` : ''}</td><td>${esc(contacts.subtitle(r.data))}</td><td>${esc(r.data.phone || '')}</td></tr>`).join('')}</tbody></table>` : '<p style="margin:0">None written down.</p>'}
    <h3 style="margin:0.6rem 0 0">Visits</h3>` : '';
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to send.</p></div>
    <section class="card stack"><h2 style="margin:0">${name ? esc(name) + '’s ' : 'My '}${mode === 'history' ? 'medical history' : 'doctor visits'}</h2>
      <div class="muted">${esc(longDate(today()))}${mode === 'visits' && which ? ' · ' + esc(which) : ''}</div>
      ${history}${list.length ? visitTableOf(list) : '<p style="margin:0">No visits yet.</p>'}
      <p class="small muted" style="margin:0">From Lifehack.</p></section></main>`;
}
const visitTableOf = (list) => `<table class="medlist"><thead><tr><th>Date</th><th>Doctor</th><th>What for</th><th>Notes</th></tr></thead><tbody>
    ${list.map((v) => `<tr><td>${esc(mdy(v.date))}</td><td>${esc(v.doctor)}${v.specialty ? `<br><span class="small">${esc(v.specialty)}</span>` : ''}</td><td>${esc(v.title)}</td><td>${esc(v.notes)}</td></tr>`).join('')}</tbody></table>`;
// ---- Health → Lab results ----
const labDated = () => labs.withNumbers(st.labs || []).reverse(); // newest first
const labKept = () => (st.labs || []).filter((r) => !r.data.results.length).sort((a, b) => b.data.date.localeCompare(a.data.date));
export const labById = (id) => (st.labs || []).find((r) => r.id === id);
const flagPill = (f) => (f ? `<span class="pill due">${f}</span>` : '');
const valHtml = (x) => (labs.isNum(x.value) ? `<strong class="money">${esc(x.value)}</strong> <span class="muted small">${esc(x.unit)}</span>` : `<span class="muted">${esc(/^n\/?a\*?$/i.test(String(x.value)) ? 'Not done' : x.value)}</span>`);
const testLabel = (name) => { const i = labs.testInfo(name); return `<strong>${esc(name)}</strong>${i?.plain ? `<span class="muted small"> · ${esc(i.plain)}</span>` : ''}`; };
function portalFor(contactId) {
  const c = contactById(contactId)?.data;
  const p = (c?.portals || []).find((x) => x.for === 'results') || (c?.portals || [])[0];
  return p ? `<a class="btn2 linkbtn portal" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${icon('globe', 22)}<span>See the full report on ${esc(c.name)}’s portal</span></a>` : '';
}
// Deleting a report that has both its PDF or photo and saved results: she says whether the
// results go too. "No" deletes only the file; the results stay, as if she had typed them in.
const labAskHtml = (r) => `<section class="card stack"><p style="margin:0"><strong>Delete the records stored in the app’s memory as well?</strong></p>
      <p class="muted small" style="margin:0">The ${r.data.file.kind === 'pdf' ? 'PDF' : 'photo'} of the report from ${esc(shortDay(r.data.date))} will be deleted. Its ${r.data.results.length} result${r.data.results.length === 1 ? '' : 's'} stay in Lifehack unless you tap Yes.</p>
      <div class="row"><button class="btn2" data-act="labDeleteAll" data-id="${esc(r.id)}">Yes, delete them too</button><button class="btn2" data-act="labDeleteFile" data-id="${esc(r.id)}">No, keep them</button></div>
      <button class="link" data-act="labAskNo">Cancel</button></section>`;
function labsHtml() {
  const dated = labDated(), kept = labKept();
  const add = canEdit() ? `<button class="btn main" data-act="labAddOpen">${icon('plus', 24)} Add lab results</button>` : '';
  const keptHtml = kept.length ? `<section class="card"><p class="label">Reports kept, numbers not typed in</p>${kept.map((r) => `<div class="item"><div class="when">${esc(shortDay(r.data.date))}</div><div class="what">${esc(r.data.title || 'Lab report')}${r.data.orderedBy ? ' · ' + esc(contactName(r.data.orderedBy)) : ''}</div>
      <div class="row" style="margin-top:0.4rem">${fileBtn(r.data.file, 'health', r.data.title || 'Lab report')}${canEdit() && r.data.file ? `<button class="btn2" data-act="labReadKept" data-id="${esc(r.id)}">Read the numbers</button>` : ''}</div>
      ${canEdit() ? `<button class="link" data-act="labDelete" data-id="${esc(r.id)}">Delete this report</button>` : ''}</div>`).join('')}</section>` : '';
  if (!dated.length) return `${add}<section class="card"><p class="muted" style="margin:0">No lab results yet. Add them from the PDF on your doctor’s portal, a photo of the paper, or by typing the numbers.</p></section>${keptHtml}`;
  const mode = dated.length < 2 ? 'date' : st.labMode || 'date';
  const sel = labById(st.labSel) && labById(st.labSel).data.results.length ? labById(st.labSel) : dated[0];
  const chips = (key, cur) => `<div class="chips">${dated.map((r) => `<button class="chip" data-act="labPick" data-k="${key}" data-id="${esc(r.id)}" aria-pressed="${cur?.id === r.id}">${esc(shortDay(r.data.date))}</button>`).join('')}</div>`;
  let body = '';
  if (mode === 'date') {
    const res = sel.data.results, out = res.filter((x) => labs.flagOf(x));
    const panels = [...new Set(res.map((x) => x.panel))];
    body = `${chips('labSel', sel)}
      ${out.length ? `<div class="note" style="margin-top:0">${out.length} outside the range on the report: ${esc(out.map((x) => `${x.test} ${x.value} ${labs.flagOf(x)}`).join(', '))}.</div>` : ''}
      ${fileBtn(sel.data.file, 'health', 'Lab report, ' + shortDay(sel.data.date), `View the report (${sel.data.file?.kind === 'pdf' ? 'PDF' : 'photo'})`)}
      ${portalFor(sel.data.orderedBy)}
      ${panels.map((p) => {
        const list = res.filter((x) => x.panel === p), flagged = list.filter((x) => labs.flagOf(x)), key = sel.id + '|' + p;
        const open = (st.labOpen || {})[key] ?? flagged.length > 0;
        return `<section class="card"><button class="foldrow" data-act="labFold" data-k="${esc(key)}" data-auto="${flagged.length > 0}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(p)}</span><strong>${flagged.length ? `${flagged.length} outside the range` : 'All in range'}</strong> <span class="muted small">· ${list.length} test${list.length === 1 ? '' : 's'}</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
          ${open ? list.map((x) => `<div class="kv"><span>${testLabel(x.test)}<br><span class="muted small">Range ${esc(labs.hasRange(x) ? x.range + ' ' + x.unit : 'none on the report')}</span>${x.note ? `<br><span class="muted small">On the report: ${esc(x.note)}</span>` : ''}</span><span style="text-align:right">${valHtml(x)}${labs.flagOf(x) ? '<br>' + flagPill(labs.flagOf(x)) : ''}</span></div>`).join('') : ''}</section>`;
      }).join('')}
      ${st.labAsk === sel.id && canEdit() ? labAskHtml(sel) : `<div class="row"><button class="btn2" data-act="go" data-to="labPrint">Print</button>${canEdit() ? `<button class="btn2" data-act="labDelete" data-id="${esc(sel.id)}">Delete</button>` : ''}</div>`}`;
  } else if (mode === 'dates') {
    const a = labById(st.labA) || dated[1], b = labById(st.labB) || dated[0];
    const rows = labs.compareDates(a.data, b.data), panels = [...new Set(rows.map((x) => x.panel))];
    const v = (x) => (x == null ? '–' : labs.isNum(x) ? esc(x) : 'Not done');
    body = `<p class="label" style="margin:0">First date</p>${chips('labA', a)}<p class="label" style="margin:0">Second date</p>${chips('labB', b)}
      ${panels.map((p) => `<section class="card"><p class="label">${esc(p)}</p><div class="kv" style="font-weight:700"><span>Test</span><span>${esc(mdyShort(a.data.date))} → ${esc(mdyShort(b.data.date))}</span></div>
        ${rows.filter((x) => x.panel === p).map((x) => `<div class="kv"><span>${esc(x.test)}</span><span class="money" style="text-align:right">${v(x.a)} → <strong>${v(x.b)}</strong>${x.change == null ? '' : ` ${x.change > 0 ? '▲' : x.change < 0 ? '▼' : '='} ${Math.abs(x.change)}`}${x.flag ? ' ' + flagPill(x.flag) : ''}</span></div>`).join('')}</section>`).join('')}`;
  } else {
    const done = labs.testsDone(st.labs || []), pick = (st.labTests || []).filter((n) => done.some((d) => d.test === n));
    const two = pick.length ? pick : done.filter((d) => labs.series(st.labs, d.test).length > 1).slice(0, 2).map((d) => d.test);
    st.labShown = two;
    body = `<p class="muted" style="margin:0">Pick two tests to see side by side.</p>
      <div class="grid2">${two.map((n) => labChart(n)).join('')}</div>
      ${[...new Set(done.map((d) => d.panel))].map((p) => `<p class="label" style="margin:0.4rem 0 0">${esc(p)}</p><div class="chips">${done.filter((d) => d.panel === p).map((d) => `<button class="chip" data-act="labTest" data-t="${esc(d.test)}" aria-pressed="${two.includes(d.test)}">${esc(d.test)}</button>`).join('')}</div>`).join('')}`;
  }
  const modes = dated.length > 1 ? `<div class="chips">${[['date', 'By date'], ['dates', 'Compare 2 dates'], ['tests', 'Compare 2 tests']].map(([id, l]) => `<button class="chip" data-act="labMode" data-m="${id}" aria-pressed="${mode === id}">${l}</button>`).join('')}</div>` : '';
  return `${add}${modes}${body}${keptHtml}
    <p class="muted small">Values outside the range printed on the report are marked High or Low. A test the report gives no range for is never marked.</p>`;
}
function labChart(name) {
  const pts = labs.series(st.labs || [], name).filter((p) => labs.isNum(p.value));
  if (!pts.length) return '';
  const last = pts[pts.length - 1], g = labs.parseRange(last.range) || {};
  const W = 160, H = 110, vals = pts.map((p) => p.value);
  const lo = Math.min(...vals, g.lo ?? Infinity, g.hi ?? Infinity), hi = Math.max(...vals, g.hi ?? -Infinity, g.lo ?? -Infinity);
  const pad = (hi - lo) * 0.15 || 1, min = lo - pad, max = hi + pad;
  const x = (i) => (pts.length === 1 ? W / 2 : 14 + (i / (pts.length - 1)) * (W - 28)), y = (v) => 10 + ((max - v) / (max - min)) * (H - 30);
  const top = g.hi != null ? y(g.hi) : 10, bottom = g.lo != null ? y(Math.max(g.lo, min)) : H - 20;
  const band = g.lo != null || g.hi != null ? `<rect x="10" y="${top}" width="${W - 20}" height="${Math.max(0, bottom - top)}" fill="var(--tint-green)"/>` : '';
  return `<section class="card" style="padding:0.8rem"><div class="title">${esc(name)}</div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}: ${esc(vals.join(', '))} ${esc(last.unit)}">${band}
      <polyline points="${pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="4" fill="${p.flag ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
      <text x="14" y="${H - 4}">${esc(mdyShort(pts[0].date))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${esc(mdyShort(last.date))}</text></svg>
    <div class="small muted">${esc(vals.join(' → '))} ${esc(last.unit)}</div><div class="small muted">Range ${esc(last.range || 'none')}</div></section>`;
}
export function labPrintHtml() {
  const r = labById(st.labSel) && labById(st.labSel).data.results.length ? labById(st.labSel) : labDated()[0];
  if (!r) return '<main class="screen"><p>No lab results yet.</p></main>';
  const name = st.settings.name, res = r.data.results;
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button></div>
    <section class="card stack"><h2 style="margin:0">${name ? esc(name) + '’s ' : 'My '}lab results</h2><div class="muted">Collected ${esc(longDate(r.data.date))}${r.data.orderedBy ? ' · ordered by ' + esc(contactName(r.data.orderedBy)) : ''}</div>
      ${[...new Set(res.map((x) => x.panel))].map((p) => `<h3 style="margin:0.6rem 0 0">${esc(p)}</h3><table class="medlist"><thead><tr><th>Test</th><th>Result</th><th>Range on the report</th></tr></thead><tbody>
        ${res.filter((x) => x.panel === p).map((x) => `<tr><td>${esc(x.test)}</td><td><strong>${esc(labs.isNum(x.value) ? x.value : 'Not done')}</strong> ${esc(x.unit)} ${labs.flagOf(x) ? `<strong>${labs.flagOf(x)}</strong>` : ''}</td><td>${esc(x.range)}</td></tr>`).join('')}</tbody></table>`).join('')}
      <p class="small muted" style="margin:0">From Lifehack. High and Low come from the range printed on the lab’s report.</p></section></main>`;
}
// Adding lab results, three ways: type them in, read them from a PDF or photo, or just keep the report.
const LAB_WAYS = [
  ['type', 'edit', 'Type them in', 'Pick each test and type the number. The range comes from last time.'],
  ['read', 'camera', 'Read them from a PDF or photo', 'Pick the PDF from your doctor’s portal, or take a photo of the paper. Lifehack reads the numbers on this phone, and you check each one.'],
  ['keep', 'list', 'Just keep the report', 'Save the PDF or photo to look at later. You can read or type the numbers any time.'],
];
export function newLabDraft(from = {}) {
  const docs = doctorRecords();
  return { how: null, date: today(), orderedBy: docs[0]?.id || null, title: '', vals: {}, ranges: {}, units: {}, open: {}, extra: [], added: [], search: '', file: null, read: null, reading: '', ...from };
}
// The tests matching what she has typed so far, filtered on every letter. Tap one to add it.
export function labFoundHtml() {
  const x = st.lab, q = (x.search || '').trim();
  if (!q) return '<p class="muted small" style="margin:0">Type a few letters of the test’s name as it’s printed, or a word like kidney, thyroid or iron.</p>';
  const found = labs.searchTests(q, Object.keys(labs.lastKnown(st.labs || [])));
  const exact = found.some((t) => t.name.toLowerCase() === q.toLowerCase());
  return `<div class="stack" style="gap:0.4rem">${found.map((t) => { const on = x.added.includes(t.name);
    return `<button class="evrow" data-act="labAddTest" data-t="${esc(t.name)}" ${on ? 'aria-pressed="true"' : ''}><span class="what">${esc(t.name)}<div class="muted small" style="font-weight:400">${esc([t.plain, t.panel].filter(Boolean).join(' · '))}${t.had ? ' · you’ve had this' : ''}</div></span><span class="${on ? 'ok' : 'muted'}">${on ? 'Added' : icon('plus', 22)}</span></button>`; }).join('')}
    ${exact ? '' : `<button class="btn2" data-act="labNewTest">+ Add “${esc(q)}” as a new test</button>`}</div>`;
}
export function labAddHtml() {
  const x = st.lab, docs = doctorRecords();
  const head = `<section class="card stack"><label class="stack"><span class="label">Date of the blood work</span><input class="input" type="date" data-lf="date" value="${esc(x.date)}" max="${today()}"></label>
      ${docs.length ? `<div><span class="label">Ordered by</span><div class="chips" style="margin-top:0.3rem">${docs.map((r) => `<button class="chip" data-act="labWho" data-id="${esc(r.id)}" aria-pressed="${x.orderedBy === r.id}">${esc(r.data.name)}</button>`).join('')}</div></div>` : ''}</section>`;
  const source = (verb) => `<div class="stack"><button class="btn main" data-act="labSrc" data-s="pdf">${icon('list', 24)} Pick the PDF from the portal</button>
      <button class="btn2" data-act="labSrc" data-s="camera">${icon('camera', 22)} Take a photo of the paper</button>
      <button class="btn2" data-act="labSrc" data-s="photo">Pick a photo I already took</button>
      <p class="muted small" style="margin:0">${verb} It’s locked on this phone before it’s saved, like everything else.</p></div>
      <section class="note small" style="margin:0">From your doctor’s portal: open the message with the report, tap <strong>Download</strong>, then come back here and tap <strong>Pick the PDF from the portal</strong>.</section>`;
  const err = st.msg ? `<p class="bad">${esc(st.msg)}</p>` : '';
  let body;
  if (!x.how) {
    body = `${head}<p class="label" style="margin:0">How do you want to add them?</p>
      ${LAB_WAYS.map(([id, ic, t, sub]) => `<button class="icard" data-act="labHow" data-h="${id}">${icon(ic, 28)}<div class="body"><div class="title">${esc(t)}</div><div class="muted">${esc(sub)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}`;
  } else if (x.how === 'type') {
    const known = labs.lastKnown(st.labs || []);
    const names = Object.keys(known).length ? Object.keys(known) : labs.TESTS.filter((t) => [labs.PANELS[0], labs.PANELS[1], labs.PANELS[2], labs.PANELS[3]].includes(t.panel)).map((t) => t.name);
    const byPanel = {};
    for (const n of names) (byPanel[known[n]?.panel || labs.panelOf(n)] ||= []).push(n);
    const row = (n) => { const k = known[n], range = x.ranges[n] ?? k?.range ?? '', unit = x.units[n] ?? k?.unit ?? labs.testInfo(n)?.unit ?? '';
      return `<div class="stack" style="padding:0.5rem 0;border-top:1px solid var(--line);gap:0.3rem"><div class="row" style="align-items:center;flex-wrap:nowrap"><span style="flex:1">${testLabel(n)}</span>
        <input class="input" style="flex:0 0 6.5rem" inputmode="decimal" data-lv="${esc(n)}" aria-label="${esc(n)}" value="${esc(x.vals[n] ?? '')}"><span class="muted small" style="min-width:3.2rem">${esc(unit)}</span></div>
        ${k && x.ranges[n] == null ? `<div class="muted small">Range ${esc(k.range || 'none')}, from last time · <button class="link" style="min-height:0;padding:0" data-act="labRangeEdit" data-t="${esc(n)}">Change</button></div>`
          : `<input class="input" data-lr="${esc(n)}" value="${esc(range)}" placeholder="Range as printed, like 3.4 - 10.8" aria-label="Range for ${esc(n)}">`}</div>`; };
    for (const p of Object.keys(byPanel)) byPanel[p] = byPanel[p].filter((n) => !x.added.includes(n));
    const panels = Object.keys(byPanel).filter((p) => byPanel[p].length).sort((a, b) => labs.PANELS.indexOf(a) - labs.PANELS.indexOf(b));
    body = `${head}<p class="label" style="margin:0">Type the numbers from the report</p>
      <section class="card stack"><label class="stack"><span class="label">Find a test</span><input id="labSearch" class="input" type="search" value="${esc(x.search)}" placeholder="Start typing, like A1c or kidney" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <div id="labFound">${labFoundHtml()}</div></section>
      ${x.added.length ? `<section class="card"><p class="label">Adding</p>${x.added.map(row).join('')}</section>` : ''}
      ${x.extra.map((e, i) => `<section class="card stack"><p class="label" style="margin:0">A test that’s not here</p>
        <label class="stack"><span class="label">Test name, as printed</span><input class="input" data-le="test" data-i="${i}" value="${esc(e.test)}" placeholder="For example CA 27.29" autocomplete="off"></label>
        <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Number</span><input class="input" inputmode="decimal" data-le="value" data-i="${i}" value="${esc(e.value)}"></label><label class="stack" style="flex:1"><span class="label">Unit</span><input class="input" data-le="unit" data-i="${i}" value="${esc(e.unit)}" placeholder="U/mL"></label></div>
        <label class="stack"><span class="label">Reference range, as printed</span><input class="input" data-le="range" data-i="${i}" value="${esc(e.range)}" placeholder="For example 0.0 - 38.6, or >59, or Not Estab."></label></section>`).join('')}
      <p class="muted small" style="margin:0">Or open the parts your report has. Leave a test empty if it wasn’t done.</p>
      ${panels.map((p) => { const open = !!x.open[p]; return `<section class="card"><button class="foldrow" data-act="labTypeFold" data-p="${esc(p)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(p)}</span><strong>${byPanel[p].length} tests</strong> <span class="muted small">· tap to type them</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>${open ? byPanel[p].map(row).join('') : ''}</section>`; }).join('')}
      <button class="btn2" data-act="labExtra">+ A test that’s not here</button>
      <p class="muted small" style="margin:0">Copy each range from the report. Lifehack never makes one up, and a test with no range is never marked High or Low.</p>
      ${x.file ? `<p class="ok" style="margin:0">The report is kept with these results.</p>` : `<button class="btn2" data-act="labAttach">Also keep the PDF or a photo of the report</button>`}
      ${err}<button class="btn main" data-act="labSave">Save these results</button>`;
  } else if (x.how === 'read') {
    if (x.reading) body = `${head}<section class="card stack"><p style="margin:0"><strong>${esc(x.reading)}</strong></p><p class="muted small" style="margin:0">This stays on this phone. A photo can take up to a minute.</p></section>`;
    else if (!x.read) body = `${head}${source('Lifehack reads the numbers right on this phone.')}`;
    else {
      const panels = [...new Set(x.read.map((r) => r.panel))];
      const row = (r, i) => `<div class="row" style="align-items:center;flex-wrap:nowrap;padding:0.4rem 0;border-top:1px solid var(--line)"><span style="flex:1">${testLabel(r.test)}<br><span class="muted small">Range ${esc(r.range || 'none')} ${esc(r.unit)}</span>${r.check ? `<br><span class="pill due">Check this one</span> <span class="small">${esc(r.check)}</span>` : ''}${r.reportFlag ? `<br><span class="small">Report says ${r.reportFlag === 'H' ? 'High' : 'Low'}</span>` : ''}</span>
        <input class="input" style="flex:0 0 6.5rem" data-lread="${i}" aria-label="${esc(r.test)}" value="${esc(r.value)}"></div>${!r.range || r.check ? `<input class="input" data-lreadr="${i}" value="${esc(r.range)}" placeholder="Range as printed, like 3.4 - 10.8" aria-label="Range for ${esc(r.test)}">` : ''}`;
      body = x.read.length ? `${head}<section class="card stack"><p class="label" style="margin:0">Here’s what Lifehack read</p><p class="muted small" style="margin:0">${x.readDate ? `Collected ${esc(shortDay(x.readDate))}, as printed on the report. ` : ''}Check each number against the report before you save. Tap a number to fix it.</p>
          ${panels.map((p) => `<p class="label" style="margin:0.5rem 0 0">${esc(p)}</p>${x.read.map((r, i) => (r.panel === p ? row(r, i) : '')).join('')}`).join('')}
          <p class="muted small" style="margin:0">It found ${x.read.length} test${x.read.length === 1 ? '' : 's'}. Missing one? <button class="link" style="min-height:0;padding:0" data-act="labHow" data-h="type">Type it in</button></p></section>
        ${err}<button class="btn main" data-act="labSave">Save these results</button>`
        : `${head}<section class="card stack"><p style="margin:0"><strong>Lifehack couldn’t find numbers it knows on this report.</strong></p><p class="muted small" style="margin:0">The report is kept. You can type the numbers instead.</p><button class="btn2" data-act="labHow" data-h="type">Type them in</button></section>${err}<button class="btn main" data-act="labSaveKeep">Just keep the report</button>`;
    }
  } else {
    body = !x.file ? `${head}<label class="stack card"><span class="label">What is it? (optional)</span><input class="input" data-lf="title" value="${esc(x.title)}" placeholder="For example Blood work, Eye pressure test" autocomplete="off"></label>${source('You can have Lifehack read the numbers later.')}`
      : `${head}<section class="card stack">${icon('list', 34)}<strong>${x.file.kind === 'pdf' ? 'PDF' : 'Photo'} ready to keep.</strong><p class="muted small" style="margin:0">It shows under Lab results → Reports kept. Tap it any time to view it, or to have Lifehack read the numbers.</p></section>
      ${err}<button class="btn main" data-act="labSaveKeep">Keep this report</button>`;
  }
  return `<main class="screen">${x.how && !x.reading ? `<button class="btn2" style="align-self:flex-start" data-act="labHow" data-h="">‹ Another way</button>` : ''}${body}</main>`;
}
export async function readLabFile(file) {
  const x = st.lab;
  x.reading = file.kind === 'pdf' ? 'Reading the PDF…' : 'Reading the photo…'; render();
  try {
    const text = file.kind === 'pdf' ? await pdfText(file.bytes) : await photoText(new Blob([file.original || file.bytes], { type: file.original?.type || 'image/jpeg' }));
    const out = labs.parseReport(text, { photo: file.kind !== 'pdf' });
    x.read = out.results; x.readDate = out.collected;
    if (out.collected && out.collected <= today()) x.date = out.collected;
  } catch (e) {
    logProblem('Reading a report: ' + e.message);
    x.read = [];
  }
  x.reading = ''; render();
}
// ---- Phase 6 taps. Returns true when it handled the tap. ----
// The whole lab report goes, its results and its PDF or photo, with Undo.
export async function deleteLab(r) {
  await store.remove(r.id); st.labs = st.labs.filter((x) => x.id !== r.id);
  if (st.labSel === r.id) st.labSel = null;
  const day = shortDay(r.data.date);
  const text = !r.data.results.length ? `Deleted the lab report from ${day}.` : r.data.file ? `Deleted the lab report from ${day} and its records.` : `Deleted the lab results from ${day}.`;
  offerUndo(text, async () => { await store.put('labs', r.data, { id: r.id, date: r.data.date }); st.labs.push(r); }, { files: photos.filesOf('labs', r.data) });
}

// Taps for History and Lab results.
async function historyAction(act, b) {
  const d = b.dataset;
  switch (act) {
    // History
    case 'vFilter': st.vFilter = JSON.parse(d.v); render(); return true;
    case 'newDoctor': st.cdraft = { ...contacts.emptyContact('doctor'), id: null }; st.cReturn = 'health'; set({ screen: 'contactEdit', msg: '' }); return true;
    case 'procNew': st.proc = { id: null, what: '', who: '', where: '', year: '', month: '', notes: '' }; set({ screen: 'procEdit', msg: '' }); return true;
    case 'procOpen': { const r = st.procs.find((x) => x.id === d.id); if (!r) return true; if (!canEdit()) return true; st.proc = { id: r.id, where: '', ...r.data, year: (r.data.when || '').slice(0, 4), month: (r.data.when || '').slice(5, 7) }; set({ screen: 'procEdit', msg: '' }); return true; }
    case 'procSave': {
      const { procedure, error } = visits.cleanProcedure(st.proc);
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('procedures', procedure, st.proc.id ? { id: st.proc.id } : {});
      st.procs = [...st.procs.filter((r) => r.id !== id), { id, table: 'procedures', data: procedure }];
      st.proc = null; st.htab = 'history'; set({ screen: 'health', msg: '' }); toast('Saved.'); return true;
    }
    case 'procDelete': {
      const r = st.procs.find((x) => x.id === st.proc.id);
      await store.remove(r.id); st.procs = st.procs.filter((x) => x.id !== r.id); st.proc = null; st.htab = 'history';
      set({ screen: 'health' });
      offerUndo(`Deleted ${r.data.what}.`, async () => { await store.put('procedures', r.data, { id: r.id }); st.procs.push(r); });
      return true;
    }
    // Lab results
    case 'labMode': st.labMode = d.m; render(); return true;
    case 'labPick': st[d.k] = d.id; st.labAsk = null; render(); return true;
    case 'labFold': { st.labOpen ||= {}; st.labOpen[d.k] = !(st.labOpen[d.k] ?? d.auto === 'true'); render(); return true; }
    case 'labTest': { const cur = (st.labShown || []).filter((n) => n !== d.t); st.labTests = [...cur.slice(-1), d.t]; render(); return true; }
    case 'labAddOpen': {
      const left = labs.fileToRemoveOnSwap(st.lab); // a file from one she left without saving
      if (left) await store.removeFile(left);
      st.lab = newLabDraft(); set({ screen: 'labAdd', msg: '' }); return true;
    }
    case 'labHow': st.lab.how = d.h || null; if (d.h !== 'type') { st.lab.read = d.h === 'read' && st.lab.file ? null : st.lab.read; } set({ msg: '' }); if (d.h === 'read' && st.lab.file?.bytes) await readLabFile(st.lab.file); return true;
    case 'labWho': st.lab.orderedBy = d.id; render(); return true;
    case 'labTypeFold': st.lab.open[d.p] = !st.lab.open[d.p]; render(); return true;
    case 'labRangeEdit': st.lab.ranges[d.t] = labs.lastKnown(st.labs || [])[d.t]?.range || ''; render(); return true;
    case 'labExtra': st.lab.extra.push({ test: '', value: '', unit: '', range: '' }); render(); return true;
    case 'labAddTest': {
      const x = st.lab;
      if (!x.added.includes(d.t)) x.added.push(d.t);
      x.search = ''; render();
      document.querySelector(`[data-lv="${CSS.escape(d.t)}"]`)?.focus();
      return true;
    }
    case 'labNewTest': {
      const x = st.lab;
      x.extra.push({ test: x.search.trim().slice(0, 60), value: '', unit: '', range: '' }); x.search = ''; render();
      document.querySelector(`[data-le="value"][data-i="${x.extra.length - 1}"]`)?.focus();
      return true;
    }
    case 'labSrc':
    case 'labAttach': {
      const f = await addFile(act === 'labAttach' ? 'photo' : d.s);
      if (!f) return true;
      const old = labs.fileToRemoveOnSwap(st.lab); // never the kept report's own file
      if (old) await store.removeFile(old);
      st.lab.file = f;
      if (st.lab.how === 'read') await readLabFile(f); else render();
      return true;
    }
    case 'labReadKept': {
      const r = labById(d.id);
      if (!r?.data.file) return true;
      st.lab = newLabDraft({ how: 'read', date: r.data.date, orderedBy: r.data.orderedBy, title: r.data.title, file: r.data.file, replaces: r.id, kept: r.data.file.id });
      set({ screen: 'labAdd', msg: '' });
      const bytes = await store.getFile(r.data.file.id, API_URL, await store.getMeta('token'));
      if (!bytes) { st.lab.read = []; set({ msg: "This report hasn't reached this phone yet. Try again on Wi-Fi." }); return true; }
      st.lab.file = { ...r.data.file, bytes };
      await readLabFile(st.lab.file); return true;
    }
    case 'labSave':
    case 'labSaveKeep': {
      const x = st.lab;
      let results = [];
      if (act === 'labSave' && x.how === 'read') results = x.read || [];
      else if (act === 'labSave') {
        const known = labs.lastKnown(st.labs || []);
        results = Object.entries(x.vals).filter(([, v]) => String(v).trim() !== '').map(([test, value]) => ({ test, value, panel: known[test]?.panel, unit: x.units[test] ?? known[test]?.unit, range: x.ranges[test] ?? known[test]?.range ?? '' }))
          .concat(x.extra.filter((e) => e.test.trim() && String(e.value).trim() !== ''));
      }
      const { report, error } = labs.cleanReport({ date: x.date, orderedBy: x.orderedBy, title: x.title, results, file: x.file }, today());
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('labs', report, x.replaces ? { id: x.replaces, date: report.date } : { date: report.date });
      const gone = labs.fileToRemoveOnSave(x); // the kept report's old file, now replaced
      if (gone) await store.removeFile(gone);
      st.labs = [...st.labs.filter((r) => r.id !== id), { id, table: 'labs', date: report.date, data: report }];
      st.lab = null; st.htab = 'labs'; st.labSel = report.results.length ? id : st.labSel; st.labMode = 'date';
      set({ screen: 'health', msg: '' });
      const out = report.results.filter((r) => labs.flagOf(r)).length;
      toast(report.results.length ? `Saved ${report.results.length} result${report.results.length === 1 ? '' : 's'}${out ? `, ${out} outside the range on the report` : ''}.` : 'Kept. Find it under Reports kept.');
      return true;
    }
    case 'labDelete': {
      const r = labById(d.id);
      if (!r) return true;
      if (r.data.file && r.data.results.length) { st.labAsk = r.id; render(); return true; } // asks first: labAskHtml
      await deleteLab(r); return true;
    }
    case 'labDeleteAll': { const r = labById(d.id); st.labAsk = null; if (r) await deleteLab(r); else render(); return true; }
    case 'labDeleteFile': {
      const r = labById(d.id);
      st.labAsk = null;
      if (!r?.data.file) { render(); return true; }
      const data = { ...r.data, file: null };
      await store.put('labs', data, { id: r.id, date: data.date });
      st.labs = st.labs.map((x) => (x.id === r.id ? { ...x, data } : x));
      offerUndo(`Deleted the ${r.data.file.kind === 'pdf' ? 'PDF' : 'photo'} of the lab report from ${shortDay(r.data.date)}. Its results are kept.`, async () => { await store.put('labs', r.data, { id: r.id, date: r.data.date }); st.labs = st.labs.map((x) => (x.id === r.id ? r : x)); }, { files: photos.filesOf('labs', r.data) });
      return true;
    }
    case 'labAskNo': st.labAsk = null; render(); return true;
    default: return false;
  }
}

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadHealth,
  screens: {
    health: { tab: 'health', draw: () => withMenu('Health', 'heart', healthHtml()) },
    reading: { tab: 'health', draw: () => withMenu('Add a reading', 'drop', readingHtml(), 'health') },
    healthSetup: { tab: 'health', draw: () => withMenu('Your numbers', 'drop', healthSetupHtml(), 'health') },
    medEdit: { tab: 'health', draw: () => withMenu(st.mdraft?.id ? 'Change medicine' : 'Add a medicine', 'shield', medEditHtml(), 'health') },
    medPrint: { tab: 'health', draw: () => withMenu('My medicine list', 'shield', medPrintHtml(), 'health') },
    labAdd: { tab: 'health', draw: () => withMenu('Add lab results', 'heart', labAddHtml(), st.lab?.reading ? null : 'health') },
    labPrint: { tab: 'health', draw: () => withMenu('Lab results', 'heart', labPrintHtml(), 'health') },
    procEdit: { tab: 'health', draw: () => withMenu(st.proc?.id ? 'Change' : 'Add a past surgery', 'heart', procEditHtml(), 'health') },
    visitPrint: { tab: 'health', draw: () => withMenu(st.printMode === 'history' ? 'My medical history' : 'My visits', 'heart', visitPrintHtml(), 'health') },
  },
  // Its other taps: true when one was handled.
  act: async (act, b) => (await healthAction(act, b)) || historyAction(act, b),
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['labSaveKeep', 'readingStart', 'readingSave', 'sugarDelete', 'healthSetupOpen', 'healthSetupSave', 'medNew', 'medEdit', 'medSave', 'medDelete', 'medFilled', 'medFillOther', 'procNew', 'procOpen', 'procSave', 'procDelete', 'labAddOpen', 'labSave', 'labDelete', 'labDeleteAll', 'labDeleteFile', 'labReadKept'],
};
