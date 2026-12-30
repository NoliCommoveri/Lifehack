// Health's tabs, Weight and How I feel (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md), shared
// word for word by the app and the prototype so the two can't drift (CLAUDE.md rule 3).
//
// Everything here draws from what it's given and changes only the state object and the records
// through `io`, which the app (screens/wellness.js) and the prototype (prototype/proto.js) supply:
//   io.st                 the screen state (htab, wtRange, wtMore, wForm, wGoal, flForm, flMonth, flDay, flPrint, flRem, hvMsg)
//   io.weights()          her weigh-ins [{ id, date, lb, note }]
//   io.checkIns()         her check-ins [{ id, date, time, mood, sick, symptoms, other, note }]
//   io.setup()            { goalLb, feelRemind }        io.saveSetup(patch)
//   io.save(table, id, data) → id     io.remove(table, id)      (tables 'weight' and 'feel')
//   io.go(screen)  io.render()  io.toast(text)  io.undo(text, fn)  io.confirm(text)
//   io.today()  io.now() ('HH:MM')  io.canEdit()  io.name()  io.changed() (reminders)
// The prototype builds this file in (prototype/build.mjs), so names here must not clash with the
// other files it builds in: they start with `hv`, `wt` or `fl`.
import { WT_RANGES, wtLb, wtClean, wtCleanGoal, wtInRange, wtLatest, wtChange, wtChangeText, wtGoalText, wtSort, wtMonthsBack } from '../core/weight.js';
import { FL_FACES, FL_SYMPTOMS, FL_QUICK, flFace, flClean, flDays, flSymptomsOf, flBySymptom, flQuick } from '../core/feel.js';
import { addDays, mdy, shortDate, longDate, formatTime, parseISO, toISO } from '../core/dates.js';
import { icon } from '../icons.js';

const hvEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const hvMsg = (m) => (m ? `<p class="bad" role="alert">${hvEsc(m)}</p>` : '');
const hvChev = () => `<span class="chev">${icon('chevron')}</span>`;
// "09/01", for the change line.
const hvMd = (iso) => mdy(iso).slice(0, 5);
// What's typed in a box: the page's value, or what the form already holds (for tests).
const hvVal = (id, keep) => (typeof document === 'undefined' ? null : document.getElementById(id)?.value) ?? keep;

// ---------- the tabs ----------
// Six short tabs, three to a line (Jen, Dec 1): Sugar · Weight · Feel, then Meds · Labs · History.
export const HV_TABS = [['sugar', 'drop', 'Sugar'], ['weight', 'scale', 'Weight'], ['feel', 'smile', 'Feel'], ['meds', 'shield', 'Meds'], ['labs', 'list', 'Labs'], ['history', 'book', 'History']];
// What the Help button says she was looking at.
export const HV_TAB_WORDS = { sugar: 'Blood sugar', weight: 'Weight', feel: 'How I feel', meds: 'Medications', labs: 'Lab results', history: 'Health history' };
export const hvTabsHtml = (cur) => `<div class="htabs six" role="tablist" aria-label="Health">${HV_TABS.map(([id, ic, label]) => `<button role="tab" class="chip" data-act="htab" data-t="${id}" aria-selected="${cur === id}" aria-pressed="${cur === id}">${icon(ic, 24)}${label}</button>`).join('')}</div>`;

// ---------- Blood sugar's chart ----------
// Every reading of the last 14 days (Jen, Dec 1): fasting ones joined by the line, the others
// (after a meal, bedtime, …) as hollow dots, so a high one after a meal still shows. Orange is
// outside her range. Tap or hold a dot and a hint shows its day, time, kind and number; tap it
// again to close. list: [{ date, time, value, tag }] oldest first; range { lo, hi } or null;
// tip: the shown dot's 'date time' or null.
export const hvSugarKey = (r) => `${r.date} ${r.time}`;
export function hvSugarChart(list, range, tip) {
  if (list.length < 2) return '';
  const W = 340, H = 170, vals = list.map((r) => r.value);
  const lo = Math.min(...vals, range?.lo ?? Infinity) - 10, hi = Math.max(...vals, range?.hi ?? -Infinity) + 10;
  const at = (r) => Date.parse(`${r.date}T${r.time}:00Z`), t0 = at(list[0]), span = Math.max(1, at(list[list.length - 1]) - t0);
  const x = (r) => 36 + ((at(r) - t0) / span) * (W - 50), y = (v) => 12 + ((hi - v) / (hi - lo)) * (H - 34);
  const out = (r) => !!range && (r.value < range.lo || r.value > range.hi);
  const ticks = [...new Set([Math.round(lo + 10), range?.lo, range?.hi, Math.round(hi - 10)].filter((v) => v != null))];
  const band = range ? `<rect x="36" y="${y(range.hi).toFixed(1)}" width="${W - 50}" height="${(y(range.lo) - y(range.hi)).toFixed(1)}" fill="var(--tint-green)"/>` : '';
  const fasting = list.filter((r) => r.tag === 'Fasting'), lastF = fasting[fasting.length - 1];
  const line = fasting.length > 1 ? `<polyline points="${fasting.map((r) => `${x(r).toFixed(1)},${y(r.value).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>` : '';
  const dot = (r) => {
    const c = out(r) ? 'var(--amber)' : 'var(--accent)', cx = x(r).toFixed(1), cy = y(r.value).toFixed(1);
    return r.tag === 'Fasting' ? `<circle cx="${cx}" cy="${cy}" r="${r === lastF ? 5.5 : 4}" fill="${c}"/>`
      : `<circle cx="${cx}" cy="${cy}" r="4.5" fill="var(--surface)" stroke="${c}" stroke-width="2.5"/>`;
  };
  // A bigger, unseen circle round each dot, so a finger finds it.
  const hit = (r) => `<circle class="sgdot" cx="${x(r).toFixed(1)}" cy="${y(r.value).toFixed(1)}" r="13" fill="transparent" data-act="sgTip" data-k="${hvEsc(hvSugarKey(r))}" aria-label="${hvEsc(`${shortDate(r.date)}, ${formatTime(r.time)}, ${r.tag}, ${r.value}`)}"/>`;
  const shown = tip ? list.find((r) => hvSugarKey(r) === tip) : null;
  let hint = '';
  if (shown) {
    const word = !range ? '' : shown.value > range.hi ? ' High' : shown.value < range.lo ? ' Low' : '';
    const l1 = `${shortDate(shown.date)}, ${formatTime(shown.time)}`, l2 = `${shown.tag} · ${shown.value}${word}`;
    const bw = Math.round(Math.max(l1.length, l2.length) * 8.2 + 18), bh = 46, cx = x(shown), cy = y(shown.value);
    const bx = Math.min(Math.max(cx - bw / 2, 36), W - 14 - bw), by = cy - bh - 12 >= 0 ? cy - bh - 12 : cy + 12;
    hint = `<g class="sgtip" pointer-events="none"><rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="${bh}" rx="6" fill="var(--ink)"/>
      <text x="${(bx + 9).toFixed(1)}" y="${(by + 19).toFixed(1)}">${hvEsc(l1)}</text><text x="${(bx + 9).toFixed(1)}" y="${(by + 38).toFixed(1)}">${hvEsc(l2)}</text></g>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Readings, ${hvEsc(shortDate(list[0].date))} to ${hvEsc(shortDate(list[list.length - 1].date))}">${band}
    ${ticks.map((v) => `<text x="30" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text><line x1="36" x2="${W - 14}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)"/>`).join('')}
    ${line}${list.map(dot).join('')}${list.map(hit).join('')}
    <text x="36" y="${H - 4}">${hvEsc(shortDate(list[0].date))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${hvEsc(shortDate(list[list.length - 1].date))}</text>${hint}</svg>
    <p class="muted small" style="margin:0">The line is your fasting readings, hollow dots are the others. Tap a dot to see it.</p>`;
}

// ---------- Weight ----------
function wtChart(shown, goal, from, to) {
  if (shown.length < 2) return '';
  const W = 340, H = 170, vals = shown.map((w) => w.lb);
  const lo = Math.floor(Math.min(...vals, goal ?? Infinity) - 2), hi = Math.ceil(Math.max(...vals, goal ?? -Infinity) + 2);
  const t0 = Date.parse(from), span = Math.max(1, Date.parse(to) - t0);
  const x = (iso) => 36 + ((Date.parse(iso) - t0) / span) * (W - 50), y = (v) => 12 + ((hi - v) / (hi - lo)) * (H - 34);
  const ticks = [...new Set([Math.round(Math.min(...vals)), Math.round(Math.max(...vals))])];
  const goalLine = goal != null ? `<line x1="36" x2="${W - 14}" y1="${y(goal).toFixed(1)}" y2="${y(goal).toFixed(1)}" stroke="var(--accent-deep)" stroke-width="2" stroke-dasharray="6 5"/><text x="${W - 14}" y="${(y(goal) - 5).toFixed(1)}" text-anchor="end">Goal ${hvEsc(wtLb(goal))}</text>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight, ${hvEsc(shortDate(from))} to ${hvEsc(shortDate(to))}">
    ${ticks.map((v) => `<text x="30" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text><line x1="36" x2="${W - 14}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)"/>`).join('')}
    ${goalLine}
    <polyline points="${shown.map((w) => `${x(w.date).toFixed(1)},${y(w.lb).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
    ${shown.map((w, i) => `<circle cx="${x(w.date).toFixed(1)}" cy="${y(w.lb).toFixed(1)}" r="${i === shown.length - 1 ? 5.5 : 4}" fill="var(--accent)"/>`).join('')}
    <text x="36" y="${H - 4}">${hvEsc(shortDate(from))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${hvEsc(shortDate(to))}</text></svg>`;
}
// The day a weigh-in shows: "Today", "Yesterday", or "Tue 11/24/2026".
const hvDay = (io, iso) => { const t = io.today(); return iso === t ? 'Today' : iso === addDays(t, -1) ? 'Yesterday' : shortDate(iso); };
// The same, short: "Today", "Yesterday", or "Tue 11/24".
const hvShort = (io, iso) => { const t = io.today(); return iso === t ? 'Today' : iso === addDays(t, -1) ? 'Yesterday' : shortDate(iso).slice(0, 9); };

export function weightTabHtml(io) {
  const s = io.st, all = io.weights(), today = io.today(), goal = io.setup().goalLb ?? null, edit = io.canEdit();
  s.wtRange ||= '3m';
  const last = wtLatest(all);
  const addBtn = edit ? `<button class="btn main" data-act="wtAdd">${icon('plus', 24)} Add a weigh-in</button>` : '';
  const goalCard = `<button class="icard" data-act="${edit ? 'wtGoalOpen' : 'noop'}">${icon('scale', 28)}<div class="body"><div class="title">Your goal weight</div><div class="muted">${goal != null ? `${hvEsc(wtLb(goal))} lb${last ? ` · ${hvEsc(wtGoalText(last, goal))}` : ''}` : 'No goal set'}</div></div>${edit ? hvChev() : ''}</button>`;
  if (!last) return `${addBtn}<section class="card"><p>No weigh-ins yet. Tap <strong>Add a weigh-in</strong> after you step on the scale.</p></section>${goalCard}`;
  const from = wtMonthsBack(today, (WT_RANGES.find((r) => r[0] === s.wtRange) || WT_RANGES[1])[2]);
  const shown = wtInRange(all, today, s.wtRange), c = wtChange(shown), label = WT_RANGES.find((r) => r[0] === s.wtRange)[1];
  const chips = `<div class="chips wtranges" role="group" aria-label="How far back">${WT_RANGES.map(([k, l]) => `<button class="chip" data-act="wtRange" data-k="${k}" aria-pressed="${s.wtRange === k}">${l}</button>`).join('')}</div>`;
  const sorted = wtSort(all), rows = s.wtMore ? sorted.slice(0, 60) : sorted.slice(0, 5);
  const more = sorted.length > 5 ? `<button class="link" data-act="wtMore">${s.wtMore ? 'See fewer' : `See more (${Math.min(sorted.length, 60) - 5})`}</button>` : '';
  const line = (w) => `<button class="rdg wrow" data-act="${edit ? 'wtOpen' : 'noop'}" data-id="${hvEsc(w.id)}"><span>${hvEsc(hvDay(io, w.date))}</span><span class="muted">${hvEsc(w.note)}</span><span class="rval">${hvEsc(wtLb(w.lb))} lb</span></button>`;
  return `<section class="card stack"><div class="row" style="align-items:baseline;flex-wrap:nowrap"><div class="amount" style="text-align:left;flex:0">${hvEsc(wtLb(last.lb))}</div><div>lb · ${hvEsc(last.date === today ? 'today' : last.date === addDays(today, -1) ? 'yesterday' : shortDate(last.date))}</div></div>
      ${chips}
      ${shown.length >= 2 ? wtChart(shown, goal, from, today) : `<p class="muted">${shown.length ? 'One weigh-in in the last ' + hvEsc(label) + '. Add another to see the line.' : 'No weigh-ins in the last ' + hvEsc(label) + '.'}</p>`}
      ${c ? `<div class="kv"><span>Change, ${hvEsc(label)}</span><strong>${hvEsc(wtChangeText(c, hvMd))}</strong></div>` : ''}
      ${goal != null ? `<div class="kv"><span>Your goal</span><strong>${hvEsc(wtLb(goal))} lb · ${hvEsc(wtGoalText(last, goal))}</strong></div>` : ''}
      ${addBtn}</section>
    <section class="card"><p class="label">Your weigh-ins</p>${rows.map(line).join('')}${more}
      <p class="muted small" style="margin:0.5rem 0 0">${edit ? 'Tap a weigh-in to change or delete it.' : 'Newest first.'}</p></section>
    ${goalCard}`;
}
// Today's Health card: her latest weight, under her blood sugar.
export function wtTodayLine(io) {
  const last = wtLatest(io.weights());
  return last ? `<div>Weight <strong>${hvEsc(wtLb(last.lb))}</strong> lb</div>` : '';
}

export function weightEditHtml(io) {
  const f = io.st.wForm || {};
  return `<main class="screen">
    <label class="stack"><span class="label">Pounds</span><input class="input" id="wtLb" inputmode="decimal" autocomplete="off" placeholder="For example 182.4" value="${hvEsc(f.lb ?? '')}"></label>
    <label class="stack"><span class="label">Day</span><input class="input" type="date" id="wtDate" value="${hvEsc(f.date || io.today())}" max="${hvEsc(io.today())}"></label>
    <span class="muted small" style="margin-top:-0.4rem">Today unless you change it.</span>
    <label class="stack"><span class="label">Note (you don't have to)</span><input class="input" id="wtNote" autocomplete="off" placeholder="For example After breakfast" value="${hvEsc(f.note || '')}"></label>
    ${hvMsg(io.st.hvMsg)}
    <button class="btn main" data-act="wtSave">Save</button>
    ${f.id ? '<button class="btn2" data-act="wtDelete">Delete this weigh-in</button>' : ''}</main>`;
}
export function weightGoalHtml(io) {
  const g = io.st.wGoal ?? '';
  return `<main class="screen">
    <label class="stack"><span class="label">Goal weight, in pounds</span><input class="input" id="wtGoal" inputmode="decimal" autocomplete="off" placeholder="For example 170" value="${hvEsc(g)}"></label>
    <p class="muted small" style="margin:0">A dashed line across your graph shows it. Leave it empty for no goal.</p>
    ${hvMsg(io.st.hvMsg)}
    <button class="btn main" data-act="wtGoalSave">Save</button></main>`;
}

// ---------- How I feel ----------
const flFaceHtml = (n, cls = '') => { const f = flFace(n); return f ? `<span class="${cls ? `flface ${cls}` : 'flface'}" aria-hidden="true">${f[1]}</span>` : ''; };
const flWord = (n) => flFace(n)?.[2] || '';
const flBadges = (words) => (words.length ? `<div class="flbadges">${words.map((w) => `<span class="pill due">${hvEsc(w)}</span>`).join('')}</div>` : '');
// One check-in's line: time, face and word, symptoms, note.
function flRow(io, c, tap = true) {
  const syms = flSymptomsOf(c);
  const inner = `<span class="fltime">${hvEsc(formatTime(c.time))}</span><span class="flmood">${flFaceHtml(c.mood)}<strong>${hvEsc(flWord(c.mood))}</strong></span>${flBadges(syms)}${c.note ? `<span class="flnote">${hvEsc(c.note)}</span>` : ''}`;
  return tap && io.canEdit() ? `<button class="flrow" data-act="flOpen" data-id="${hvEsc(c.id)}">${inner}</button>` : `<div class="flrow">${inner}</div>`;
}
// A day's heading: its overall face and word, and how many check-ins.
const flDayHead = (d) => `<div class="flday">${flFaceHtml(d.mood, 'big')}<div><strong>${hvEsc(flWord(d.mood))}</strong> overall<div class="muted small">${d.list.length} ${d.list.length === 1 ? 'check-in' : 'check-ins'}</div></div></div>`;
const hvMonthName = (ym) => { const { y, m } = parseISO(ym + '-01'); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m - 1] + ' ' + y; };
const hvMonthAdd = (ym, n) => { let { y, m } = parseISO(ym + '-01'); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return toISO(y, m, 1).slice(0, 7); };

export function feelTabHtml(io) {
  const s = io.st, today = io.today(), all = io.checkIns(), edit = io.canEdit();
  const month = s.flMonth || today.slice(0, 7);
  const todayDay = flDays(all, today, today)[0];
  const days = flDays(all, month + '-01', month + '-31');
  const rem = io.setup().feelRemind || '';
  return `${edit ? `<button class="btn main" data-act="flAdd">${icon('plus', 24)} How are you feeling?</button>` : ''}
    <section class="card stack"><p class="label">Today</p>
      ${todayDay ? `${flDayHead(todayDay)}${flBadges(todayDay.symptoms)}${todayDay.list.map((c) => flRow(io, c)).join('')}` : '<p class="muted" style="margin:0">No check-ins yet today.</p>'}</section>
    <section class="card stack"><div class="monthnav"><button class="btn2" data-act="flMonth" data-n="-1" aria-label="Previous month">${icon('back')}</button><h2>${hvEsc(hvMonthName(month))}</h2>${month < today.slice(0, 7) ? `<button class="btn2" data-act="flMonth" data-n="1" aria-label="Next month">${icon('chevron')}</button>` : '<span></span>'}</div>
      ${days.length ? days.map((d) => `<button class="flmrow" data-act="flDayOpen" data-d="${d.date}">${flFaceHtml(d.mood)}<span><strong>${hvEsc(hvShort(io, d.date))}</strong> · ${hvEsc(flWord(d.mood))}${flBadges(d.symptoms)}</span>${hvChev()}</button>`).join('') : '<p class="muted" style="margin:0">No check-ins this month.</p>'}
      <p class="muted small" style="margin:0">Each day shows its overall face. Tap a day to see each check-in.</p></section>
    <button class="icard" data-act="flPrintOpen">${icon('print', 28)}<div class="body"><div class="title">Print how I feel</div><div class="muted">By day or by symptom, for your doctor</div></div>${hvChev()}</button>
    <button class="icard" data-act="${edit ? 'flRemOpen' : 'noop'}">${icon('bell', 28)}<div class="body"><div class="title">Daily reminder</div><div class="muted">${rem ? `“How are you feeling today?” at ${hvEsc(formatTime(rem))}` : 'Off'}</div></div>${edit ? hvChev() : ''}</button>`;
}

export function feelDayHtml(io) {
  const iso = io.st.flDay || io.today(), d = flDays(io.checkIns(), iso, iso)[0];
  if (!d) return `<main class="screen"><p class="muted">No check-ins on ${hvEsc(shortDate(iso))}.</p></main>`;
  return `<main class="screen"><section class="card stack">${flDayHead(d)}${flBadges(d.symptoms)}</section>
    <section class="card">${d.list.map((c) => flRow(io, c)).join('')}${io.canEdit() ? '<p class="muted small" style="margin:0.5rem 0 0">Tap a check-in to change or delete it.</p>' : ''}</section></main>`;
}

export function feelEditHtml(io) {
  const f = io.st.flForm || {};
  const faces = `<div class="flfaces" role="group" aria-label="How you feel">${FL_FACES.map(([n, face, word]) => `<button class="flpick" data-act="flMood" data-n="${n}" aria-pressed="${f.mood === n}"><span class="flface big" aria-hidden="true">${face}</span>${word}</button>`).join('')}</div>`;
  const syms = f.sick ? `<div class="chips" role="group" aria-label="What's wrong">${FL_SYMPTOMS.map(([id, w]) => `<button class="chip" data-act="flSym" data-id="${id}" aria-pressed="${(f.symptoms || []).includes(id)}">${hvEsc(w)}</button>`).join('')}</div>
      ${(f.symptoms || []).includes('else') ? `<label class="stack"><span class="label">What else?</span><input class="input" id="flOther" data-flf="other" autocomplete="off" placeholder="For example Sore throat" value="${hvEsc(f.other || '')}"></label>` : ''}` : '';
  return `<main class="screen">${faces}
    <p class="label" style="margin:0">Feeling sick?</p>
    <div class="chips" role="group" aria-label="Feeling sick?"><button class="chip" data-act="flSick" data-v="0" aria-pressed="${!f.sick}">No</button><button class="chip" data-act="flSick" data-v="1" aria-pressed="${!!f.sick}">Yes</button></div>
    ${syms}
    <label class="stack"><span class="label">Note (you don't have to)</span><textarea class="input" id="flNote" data-flf="note" rows="3" placeholder="Anything you want to remember">${hvEsc(f.note || '')}</textarea></label>
    <div class="row"><label class="stack"><span class="label">Day</span><input class="input" type="date" id="flDate" data-flf="date" value="${hvEsc(f.date || io.today())}" max="${hvEsc(io.today())}"></label>
      <label class="stack"><span class="label">Time</span><input class="input" type="time" id="flTime" data-flf="time" value="${hvEsc(f.time || io.now())}"></label></div>
    <span class="muted small" style="margin-top:-0.4rem">Now unless you change it.</span>
    ${hvMsg(io.st.hvMsg)}
    <button class="btn main" data-act="flSave" ${f.mood ? '' : 'disabled'}>Save</button>
    ${f.id ? '<button class="btn2" data-act="flDelete">Delete this check-in</button>' : ''}</main>`;
}

export function feelRemindHtml(io) {
  const r = io.st.flRem ?? (io.setup().feelRemind || '');
  return `<main class="screen">
    <p style="margin:0">Once a day your phone says just “How are you feeling today?”</p>
    <div class="chips" role="group" aria-label="Daily reminder"><button class="chip" data-act="flRemOn" data-v="0" aria-pressed="${!r}">Off</button><button class="chip" data-act="flRemOn" data-v="1" aria-pressed="${!!r}">On</button></div>
    ${r ? `<label class="stack"><span class="label">At</span><input class="input" type="time" id="flRemTime" data-flf="rem" value="${hvEsc(r)}"></label>` : ''}
    <button class="btn main" data-act="flRemSave">Save</button></main>`;
}

// ---------- Print how I feel ----------
export function feelPrintHtml(io) {
  const s = io.st, today = io.today(), p = (s.flPrint ||= { from: addDays(today, -29), to: today, quick: '30', by: 'day' });
  const all = io.checkIns(), name = io.name();
  const range = `${mdy(p.from)} – ${mdy(p.to)}`;
  let body;
  if (p.by === 'symptom') {
    const groups = flBySymptom(all, p.from, p.to);
    body = groups.length ? groups.map((g) => `<h3 class="flph">${hvEsc(g.word)}</h3>${g.list.map((c) => `<div class="flpline">${hvEsc(shortDate(c.date).slice(0, 9))} · ${hvEsc(formatTime(c.time))} · ${hvEsc(flWord(c.mood))}</div>`).join('')}`).join('')
      : '<p>No symptoms marked in these days.</p>';
  } else {
    const days = flDays(all, p.from, p.to, { newestFirst: false });
    body = days.length ? days.map((d) => `<h3 class="flph">${hvEsc(longDate(d.date))} · ${flFaceHtml(d.mood)}${hvEsc(flWord(d.mood))}</h3>${flBadges(d.symptoms)}${d.list.map((c) => flRow(io, c, false)).join('')}`).join('')
      : '<p>No check-ins in these days.</p>';
  }
  return `<main class="screen">
    <div class="noprint stack">
      <div class="chips" role="group" aria-label="Which days">${FL_QUICK.map(([k, l]) => `<button class="chip" data-act="flQuick" data-k="${k}" aria-pressed="${p.quick === k}">${l}</button>`).join('')}</div>
      <div class="row"><label class="stack"><span class="label">First day</span><input class="input" type="date" id="flFrom" data-flf="from" value="${hvEsc(p.from)}" max="${hvEsc(today)}"></label>
        <label class="stack"><span class="label">Last day</span><input class="input" type="date" id="flTo" data-flf="to" value="${hvEsc(p.to)}" max="${hvEsc(today)}"></label></div>
      <p class="label" style="margin:0">Group by</p>
      <div class="chips" role="group" aria-label="Group by"><button class="chip" data-act="flBy" data-v="day" aria-pressed="${p.by !== 'symptom'}">Day</button><button class="chip" data-act="flBy" data-v="symptom" aria-pressed="${p.by === 'symptom'}">Symptom</button></div>
      <button class="btn main" data-act="print" data-what="how you felt, ${p.by === 'symptom' ? 'by symptom' : 'by day'}">Print or save as PDF</button>
      <p class="small muted">Your phone's print screen can also save it as a PDF to send.</p></div>
    <section class="card stack flprint"><h2 style="margin:0">${name ? hvEsc(name) + '’s' : 'How I feel'}${name ? ' check-ins' : ''}</h2><div class="muted">${hvEsc(range)}${p.by === 'symptom' ? ' · by symptom' : ''}</div>
      ${body}
      <p class="small muted" style="margin:0">From Lifehack.</p></section></main>`;
}

// ---------- the screens, for both ----------
// [title, icon, draw, back]
export const HV_PAGES = {
  weightEdit: [(s) => (s.wForm?.id ? 'Change weigh-in' : 'Add a weigh-in'), 'scale', weightEditHtml, 'health'],
  weightGoal: [() => 'Your goal weight', 'scale', weightGoalHtml, 'health'],
  feelEdit: [(s) => (s.flForm?.id ? 'Change check-in' : 'How are you feeling?'), 'smile', feelEditHtml, (s) => s.flForm?.back || 'health'],
  feelDay: [(s) => longDate(s.flDay || '2026-01-01'), 'smile', feelDayHtml, 'health'],
  feelPrint: [() => 'Print how I feel', 'print', feelPrintHtml, 'health'],
  feelRemind: [() => 'Daily reminder', 'bell', feelRemindHtml, 'health'],
};
export const hvBack = (name, s) => { const b = HV_PAGES[name][3]; return typeof b === 'function' ? b(s) : b; };

// Typing in a box that redraws (the print's days); true if it was one of these.
export function hvInput(e, io) {
  const t = e.target, k = t.dataset?.flf, s = io.st;
  if (!k) return false;
  if ((k === 'from' || k === 'to') && s.flPrint) { if (t.value) { s.flPrint[k] = t.value; s.flPrint.quick = ''; if (s.flPrint.from > s.flPrint.to) s.flPrint[k === 'from' ? 'to' : 'from'] = t.value; io.render(); } return true; }
  if (k === 'rem') { s.flRem = t.value; return true; }
  if (s.flForm) s.flForm[k] = t.value;
  return true;
}

export const hvTapNames = ['wtAdd', 'wtOpen', 'wtSave', 'wtDelete', 'wtRange', 'wtMore', 'wtGoalOpen', 'wtGoalSave',
  'flAdd', 'flOpen', 'flMood', 'flSick', 'flSym', 'flSave', 'flDelete', 'flMonth', 'flDayOpen', 'flPrintOpen', 'flQuick', 'flBy', 'flRemOpen', 'flRemOn', 'flRemSave'];
export const hvEditTaps = ['wtAdd', 'wtOpen', 'wtSave', 'wtDelete', 'wtGoalOpen', 'wtGoalSave', 'flAdd', 'flOpen', 'flSave', 'flDelete', 'flRemOpen', 'flRemSave'];

// Keeps what she's typed in the check-in form before it redraws.
function flKeep(s) {
  const f = s.flForm;
  if (!f) return;
  f.note = hvVal('flNote', f.note); f.date = hvVal('flDate', f.date); f.time = hvVal('flTime', f.time);
  if ((f.symptoms || []).includes('else')) f.other = hvVal('flOther', f.other);
}

export async function hvAct(act, d, io) {
  const s = io.st, today = io.today();
  const msg = (m) => { s.hvMsg = m; io.render(); return true; };
  switch (act) {
    // ---- Weight ----
    case 'wtRange': s.wtRange = d.k; io.render(); return true;
    case 'wtMore': s.wtMore = !s.wtMore; io.render(); return true;
    case 'wtAdd': s.wForm = { id: null, lb: '', date: today, note: '' }; s.hvMsg = ''; io.go('weightEdit'); return true;
    case 'wtOpen': { const w = io.weights().find((x) => x.id === d.id); if (!w) return true; s.wForm = { id: w.id, lb: wtLb(w.lb), date: w.date, note: w.note || '' }; io.started?.(s.wForm); s.hvMsg = ''; io.go('weightEdit'); return true; }
    case 'wtSave': {
      const f = s.wForm || {};
      f.lb = hvVal('wtLb', f.lb); f.date = hvVal('wtDate', f.date) || today; f.note = hvVal('wtNote', f.note);
      const { weighIn, error } = wtClean(f, today);
      if (error) return msg(error);
      const was = f.id ? io.weights().find((x) => x.id === f.id) : null;
      const id = await io.save('weight', f.id, weighIn, f);
      s.wForm = null; s.hvMsg = ''; s.htab = 'weight'; io.go('health');
      if (was) { const { id: _i, ...old } = was; io.undo(`Changed to ${wtLb(weighIn.lb)} lb.`, async () => { await io.save('weight', id, old); }); }
      else io.undo(`Saved ${wtLb(weighIn.lb)} lb.`, async () => { await io.remove('weight', id); });
      return true;
    }
    case 'wtDelete': {
      const w = io.weights().find((x) => x.id === s.wForm?.id);
      if (!w) return true;
      await io.remove('weight', w.id);
      s.wForm = null; s.htab = 'weight'; io.go('health');
      const { id, ...data } = w;
      io.undo(`Deleted ${wtLb(w.lb)} lb from ${hvMd(w.date)}.`, async () => { await io.save('weight', id, data); });
      return true;
    }
    case 'wtGoalOpen': { const g = io.setup().goalLb; s.wGoal = g != null ? wtLb(g) : ''; s.hvMsg = ''; io.go('weightGoal'); return true; }
    case 'wtGoalSave': {
      const { goal, error } = wtCleanGoal(hvVal('wtGoal', s.wGoal));
      if (error) return msg(error);
      await io.saveSetup({ goalLb: goal });
      s.hvMsg = ''; s.htab = 'weight'; io.go('health'); io.toast(goal != null ? `Your goal is ${wtLb(goal)} lb.` : 'No goal now.');
      return true;
    }
    // ---- How I feel ----
    case 'flAdd': s.flForm = { id: null, mood: 0, sick: false, symptoms: [], other: '', note: '', date: today, time: io.now(), back: 'health' }; s.hvMsg = ''; io.go('feelEdit'); return true;
    case 'flOpen': {
      const c = io.checkIns().find((x) => x.id === d.id);
      if (!c) return true;
      s.flForm = { id: c.id, mood: c.mood, sick: !!c.sick, symptoms: [...(c.symptoms || [])], other: c.other || '', note: c.note || '', date: c.date, time: c.time, back: io.st.screen === 'feelDay' ? 'feelDay' : 'health' }; io.started?.(s.flForm);
      s.hvMsg = ''; io.go('feelEdit'); return true;
    }
    case 'flMood': flKeep(s); s.flForm.mood = Number(d.n); s.hvMsg = ''; io.render(); return true;
    case 'flSick': flKeep(s); s.flForm.sick = d.v === '1'; s.hvMsg = ''; io.render(); return true;
    case 'flSym': {
      flKeep(s);
      const set = new Set(s.flForm.symptoms || []);
      if (set.has(d.id)) set.delete(d.id); else set.add(d.id);
      s.flForm.symptoms = [...set]; s.hvMsg = ''; io.render(); return true;
    }
    case 'flSave': {
      flKeep(s);
      const f = s.flForm;
      if (f.date === today && f.time > io.now()) return msg('That time hasn’t happened yet. Pick when it was.');
      const { checkIn, error } = flClean(f, today);
      if (error) return msg(error);
      const was = f.id ? io.checkIns().find((x) => x.id === f.id) : null;
      const id = await io.save('feel', f.id, checkIn, f);
      const back = f.back === 'feelDay' && io.checkIns().some((x) => x.date === s.flDay) ? 'feelDay' : 'health';
      s.flForm = null; s.hvMsg = ''; s.htab = 'feel'; io.go(back);
      const day = flDays(io.checkIns(), checkIn.date, checkIn.date)[0];
      const words = `${hvShort(io, checkIn.date)} overall: ${flWord(day.mood)}.`;
      if (was) { const { id: _i, ...old } = was; io.undo(`Changed. ${words}`, async () => { await io.save('feel', id, old); }); }
      else io.undo(`Saved. ${words}`, async () => { await io.remove('feel', id); });
      return true;
    }
    case 'flDelete': {
      const c = io.checkIns().find((x) => x.id === s.flForm?.id);
      if (!c) return true;
      await io.remove('feel', c.id);
      const back = s.flForm.back === 'feelDay' && io.checkIns().some((x) => x.date === s.flDay) ? 'feelDay' : 'health';
      s.flForm = null; s.htab = 'feel'; io.go(back);
      const { id, ...data } = c;
      io.undo(`Deleted the check-in from ${hvMd(c.date)}, ${formatTime(c.time)}.`, async () => { await io.save('feel', id, data); });
      return true;
    }
    case 'flMonth': { const t = today.slice(0, 7), m = hvMonthAdd(s.flMonth || t, Number(d.n)); s.flMonth = m > t ? t : m; io.render(); return true; }
    case 'flDayOpen': s.flDay = d.d; io.go('feelDay'); return true;
    case 'flPrintOpen': { const [from, to] = flQuick('30', today); s.flPrint = { from, to, quick: '30', by: s.flPrint?.by || 'day' }; io.go('feelPrint'); return true; }
    case 'flQuick': { const [from, to] = flQuick(d.k, today); Object.assign(s.flPrint, { from, to, quick: d.k }); io.render(); return true; }
    case 'flBy': s.flPrint.by = d.v; io.render(); return true;
    case 'flRemOpen': s.flRem = io.setup().feelRemind || ''; io.go('feelRemind'); return true;
    case 'flRemOn': s.flRem = d.v === '1' ? (s.flRem || '19:00') : ''; io.render(); return true;
    case 'flRemSave': {
      const t = s.flRem ? hvVal('flRemTime', s.flRem) || s.flRem : '';
      await io.saveSetup({ feelRemind: t }); io.changed();
      s.flRem = null; s.htab = 'feel'; io.go('health');
      io.toast(t ? `Every day at ${formatTime(t)}, your phone will ask “How are you feeling today?”` : 'The daily reminder is off.');
      return true;
    }
    default: return false;
  }
}
