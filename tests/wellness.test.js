// Weight and How I feel (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md): the rules, and the
// shared screens (screens/healthview.js) drawn the way the app and the prototype both draw them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as wt from '../public/js/core/weight.js';
import * as fl from '../public/js/core/feel.js';
import * as hv from '../public/js/screens/healthview.js';

const T = '2026-12-04';
const c = (id, date, time, mood, symptoms = [], other = '', note = '') => ({ id, date, time, mood, sick: symptoms.length > 0, symptoms, other, note });

test('weight: pounds to one decimal, never a day after today, and a goal or none', () => {
  assert.deepEqual(wt.wtClean({ lb: '182.44', date: T, note: ' after breakfast ' }, T).weighIn, { date: T, lb: 182.4, note: 'after breakfast' });
  assert.match(wt.wtClean({ lb: '', date: T }, T).error, /pounds/);
  assert.match(wt.wtClean({ lb: '20', date: T }, T).error, /from 50 to 700/);
  assert.match(wt.wtClean({ lb: '180', date: '2026-12-05' }, T).error, /hasn’t happened/);
  assert.equal(wt.wtCleanGoal('').goal, null);
  assert.equal(wt.wtCleanGoal('170').goal, 170);
  assert.equal(wt.wtLb(182), '182'); assert.equal(wt.wtLb(182.4), '182.4');
});

test('weight: the range, the change across it, and the goal line', () => {
  const list = [{ date: '2026-08-01', lb: 195 }, { date: '2026-09-15', lb: 189 }, { date: '2026-11-04', lb: 185 }, { date: T, lb: 182.5 }];
  assert.equal(wt.wtMonthsBack('2026-03-31', 1), '2026-02-28');
  assert.deepEqual(wt.wtInRange(list, T, '1m').map((w) => w.lb), [185, 182.5]);
  assert.deepEqual(wt.wtInRange(list, T, '3m').map((w) => w.lb), [189, 185, 182.5]);
  assert.equal(wt.wtInRange(list, T, '6m').length, 4);
  const md = (iso) => iso.slice(5).replace('-', '/');
  assert.equal(wt.wtChangeText(wt.wtChange(wt.wtInRange(list, T, '3m')), md), '−6.5 lb since 09/15');
  assert.equal(wt.wtChangeText(wt.wtChange([{ date: '2026-11-01', lb: 180 }, { date: T, lb: 182 }]), md), '+2 lb since 11/01');
  assert.equal(wt.wtChangeText(wt.wtChange([{ date: '2026-11-01', lb: 180 }, { date: T, lb: 180 }]), md), 'No change since 11/01');
  assert.equal(wt.wtChange([{ date: T, lb: 180 }]), null);
  assert.equal(wt.wtGoalText({ lb: 182.4 }, 170), '12.4 lb to go');
  assert.equal(wt.wtGoalText({ lb: 168 }, 170), '2 lb under your goal');
  assert.equal(wt.wtGoalText({ lb: 170 }, 170), 'At your goal');
});

test('feel: the day\'s overall is the average of its check-ins, rounded to the nearest face', () => {
  assert.equal(fl.flDayMood([c('a', T, '08:00', 5), c('b', T, '12:00', 4)]), 5); // 4.5 rounds up
  assert.equal(fl.flDayMood([c('a', T, '08:00', 4), c('b', T, '12:00', 3), c('c', T, '20:00', 3)]), 3); // 3.33
  assert.equal(fl.flDayMood([c('a', T, '08:00', 1), c('b', T, '12:00', 2), c('c', T, '20:00', 2)]), 2); // 1.67
  assert.equal(fl.flDayMood([]), null);
  // It changes as check-ins are added, changed or deleted.
  const day = [c('a', T, '08:00', 5)];
  assert.equal(fl.flDayMood(day), 5);
  day.push(c('b', T, '20:00', 1)); assert.equal(fl.flDayMood(day), 3);
  day[1].mood = 3; assert.equal(fl.flDayMood(day), 4);
  day.shift(); assert.equal(fl.flDayMood(day), 3);
  // The face and its word always go together.
  assert.deepEqual(fl.FL_FACES.map((f) => f.slice(1).join(' ')), ['😄 Great', '🙂 Good', '😐 Okay', '🙁 Low', '😢 Bad']);
});

test('feel: a check-in needs a face; symptoms only when sick; Something else needs its words', () => {
  const base = { date: T, time: '08:00', mood: 2, sick: true, symptoms: ['tired', 'headache'], other: '', note: ' rough night ' };
  assert.deepEqual(fl.flClean(base, T).checkIn, { date: T, time: '08:00', mood: 2, sick: true, symptoms: ['headache', 'tired'], other: '', note: 'rough night' });
  assert.match(fl.flClean({ ...base, mood: 0 }, T).error, /face/);
  assert.deepEqual(fl.flClean({ ...base, sick: false }, T).checkIn.symptoms, []);
  assert.match(fl.flClean({ ...base, symptoms: ['else'] }, T).error, /Type what else/);
  assert.equal(fl.flClean({ ...base, symptoms: ['else'], other: '  sore   throat ' }, T).checkIn.other, 'sore throat');
  assert.match(fl.flClean({ ...base, date: '2026-12-05' }, T).error, /hasn’t happened/);
});

test('feel: a badge for every symptom marked in any of the day\'s check-ins', () => {
  const day = [c('a', T, '08:00', 2, ['tired', 'else'], 'sore throat'), c('b', T, '12:00', 3, ['headache']), c('c', T, '20:00', 2, ['tired', 'else'], 'Sore Throat '), c('d', T, '21:00', 2, ['else'], 'chills')];
  assert.deepEqual(fl.flDaySymptoms(day), ['Headache', 'Tired', 'Sore throat', 'Chills']);
  assert.deepEqual(fl.flDaySymptoms([c('a', T, '08:00', 4)]), []);
});

test('feel: the print by symptom skips ones she didn\'t mark and matches Something else words', () => {
  const all = [
    c('a', '2026-12-01', '09:10', 1, ['cold', 'else'], 'sore throat'),
    c('b', '2026-12-02', '14:30', 2, ['headache', 'else'], '  Sore   THROAT'),
    c('c', '2026-12-02', '07:50', 2, ['cold']),
    c('d', '2026-12-03', '08:00', 3, ['else'], 'chills'),
    c('e', '2026-11-01', '08:00', 2, ['dizzy']), // before the range
  ];
  const g = fl.flBySymptom(all, '2026-11-25', T);
  assert.deepEqual(g.map((x) => x.word), ['Headache', 'Cold or flu', 'Sore throat', 'Chills']);
  assert.deepEqual(g.find((x) => x.word === 'Cold or flu').list.map((x) => x.id), ['a', 'c'], 'earliest first');
  assert.deepEqual(g.find((x) => x.word === 'Sore throat').list.map((x) => x.id), ['a', 'b']);
  assert.ok(!g.some((x) => x.word === 'Dizzy'), 'no heading for a symptom not marked in the range');
  // By day: oldest first for the print, each day with its overall and badges.
  const days = fl.flDays(all, '2026-11-25', T, { newestFirst: false });
  assert.deepEqual(days.map((d) => d.date), ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.deepEqual(days[1].list.map((x) => x.id), ['c', 'b']);
  assert.equal(days[1].mood, 2);
  assert.deepEqual(days[1].symptoms, ['Headache', 'Cold or flu', 'Sore THROAT'], 'the way she typed it first that day');
  assert.deepEqual(fl.flQuick('7', T), ['2026-11-28', T]);
  assert.deepEqual(fl.flQuick('3m', T), ['2026-09-04', T]);
});

test('feel: the daily reminder says only "How are you feeling today?"', () => {
  const now = Date.parse('2026-12-04T13:30:00Z'); // 8:30 am in New York
  const p = fl.flPushes('19:00', T, 'America/New_York', now, 3);
  assert.equal(p.length, 3);
  assert.equal(p[0].at, Date.parse('2026-12-05T00:00:00Z'));
  assert.ok(p.every((x) => x.text === 'How are you feeling today?'));
  assert.equal(fl.flPushes('08:00', T, 'America/New_York', now, 1).length, 0, 'not one already past');
  assert.deepEqual(fl.flPushes('', T, 'America/New_York', now), []);
});

// ---- the shared screens ----
function makeIo(patch = {}) {
  const s = { screen: 'health', htab: 'weight' }, rec = { weight: [], feel: [] }, setup = { goalLb: null, feelRemind: '' };
  let undo = null, went = null, toast = '';
  const io = {
    st: s, weights: () => rec.weight, checkIns: () => rec.feel, setup: () => setup, async saveSetup(p) { Object.assign(setup, p); },
    async save(t, id, d) { id ||= 'n' + rec[t].length; rec[t] = [...rec[t].filter((x) => x.id !== id), { id, ...d }]; return id; },
    async remove(t, id) { rec[t] = rec[t].filter((x) => x.id !== id); },
    go: (x) => { went = x; s.screen = x; }, render: () => {}, toast: (t) => { toast = t; }, undo: (t, fn) => { undo = { t, fn }; }, confirm: () => true,
    today: () => T, now: () => '08:30', canEdit: () => true, name: () => 'Mom', changed: () => {}, ...patch,
  };
  return { io, s, rec, setup, last: () => ({ undo, went, toast }) };
}

test('screens: six Health tabs, three to a line', () => {
  const h = hv.hvTabsHtml('feel');
  assert.match(h, /class="htabs six"/);
  assert.deepEqual([...h.matchAll(/<\/svg>(\w+)<\/button>/g)].map((m) => m[1]), ['Sugar', 'Weight', 'Feel', 'Meds', 'Labs', 'History']);
  assert.match(h, /data-t="feel" aria-selected="true"/);
  assert.match(readFileSync(new URL('../public/theme.css', import.meta.url), 'utf8'), /\.htabs\.six \{ grid-template-columns: repeat\(3,/);
});

test('screens: weigh in, change it, delete it with Undo; the goal shows on the graph', async () => {
  const { io, s, rec, setup, last } = makeIo();
  assert.match(hv.weightTabHtml(io), /No weigh-ins yet/);
  await hv.hvAct('wtAdd', {}, io); assert.equal(last().went, 'weightEdit');
  s.wForm.lb = '999'; await hv.hvAct('wtSave', {}, io); assert.match(s.hvMsg, /from 50 to 700/);
  s.wForm.lb = '184'; s.wForm.date = '2026-11-01'; await hv.hvAct('wtSave', {}, io);
  assert.equal(last().undo.t, 'Saved 184 lb.');
  await hv.hvAct('wtAdd', {}, io); s.wForm.lb = '182.4'; await hv.hvAct('wtSave', {}, io);
  let html = hv.weightTabHtml(io);
  assert.match(html, /<div class="amount"[^>]*>182\.4<\/div><div>lb · today/);
  assert.match(html, /Change, 3 months<\/span><strong>−1\.6 lb since 11\/01/);
  assert.match(html, /<svg class="chart"/);
  assert.doesNotMatch(html, /Goal /);
  setup.goalLb = 170; html = hv.weightTabHtml(io);
  assert.match(html, /stroke-dasharray="6 5"\/><text[^>]*>Goal 170<\/text>/);
  assert.match(html, /170 lb · 12\.4 lb to go/);
  await hv.hvAct('wtOpen', { id: rec.weight[0].id }, io); assert.equal(s.wForm.lb, '184');
  await hv.hvAct('wtDelete', {}, io);
  assert.equal(rec.weight.length, 1); assert.equal(last().undo.t, 'Deleted 184 lb from 11/01.');
  await last().undo.fn(); assert.equal(rec.weight.length, 2);
  assert.equal(hv.wtTodayLine(io), '<div>Weight <strong>182.4</strong> lb</div>');
});

test('screens: a check-in with a face, symptoms and a note; the day and the print', async () => {
  const { io, s, rec, last } = makeIo();
  await hv.hvAct('flAdd', {}, io);
  assert.match(hv.feelEditHtml(io), /data-act="flSave" disabled/);
  await hv.hvAct('flMood', { n: '2' }, io); await hv.hvAct('flSick', { v: '1' }, io);
  await hv.hvAct('flSym', { id: 'tired' }, io); await hv.hvAct('flSym', { id: 'else' }, io);
  assert.match(hv.feelEditHtml(io), /What else\?/);
  await hv.hvAct('flSave', {}, io); assert.match(s.hvMsg, /Type what else/);
  s.flForm.other = 'sore throat'; s.flForm.time = '08:00'; await hv.hvAct('flSave', {}, io);
  assert.equal(last().undo.t, 'Saved. Today overall: Low.');
  await hv.hvAct('flAdd', {}, io); await hv.hvAct('flMood', { n: '5' }, io); s.flForm.time = '08:20'; s.flForm.note = 'Better after tea.'; await hv.hvAct('flSave', {}, io);
  assert.equal(last().undo.t, 'Saved. Today overall: Good.', '2 and 5 average 3.5, rounded to 4');
  assert.equal(rec.feel.length, 2);
});

test('screens: the day\'s overall after two check-ins, and the print', async () => {
  const { io, s, rec } = makeIo();
  rec.feel = [c('a', T, '08:00', 2, ['tired', 'else'], 'sore throat'), c('b', T, '08:20', 4, [], '', 'Better after tea.'), c('z', '2026-11-20', '09:00', 3, ['dizzy'])];
  let html = hv.feelTabHtml(io);
  assert.match(html, /<strong>Okay<\/strong> overall<div class="muted small">2 check-ins/);
  assert.match(html, /<span class="pill due">Tired<\/span><span class="pill due">Sore throat<\/span>/);
  assert.doesNotMatch(html, /Dizzy/, 'November is a month back');
  await hv.hvAct('flMonth', { n: '-1' }, io); html = hv.feelTabHtml(io);
  assert.match(html, /November 2026/); assert.match(html, /Fri 11\/20<\/strong> · Okay/);
  await hv.hvAct('flMonth', { n: '1' }, io); await hv.hvAct('flMonth', { n: '1' }, io);
  assert.equal(s.flMonth, '2026-12', 'never past this month');
  await hv.hvAct('flPrintOpen', {}, io);
  html = hv.feelPrintHtml(io);
  assert.match(html, /Mom’s check-ins<\/h2><div class="muted">11\/05\/2026 – 12\/04\/2026/);
  assert.match(html, /Friday, 12\/04\/2026 · <span class="flface"/);
  await hv.hvAct('flBy', { v: 'symptom' }, io); html = hv.feelPrintHtml(io);
  assert.deepEqual([...html.matchAll(/<h3 class="flph">([^<]+)<\/h3>/g)].map((m) => m[1]), ['Tired', 'Dizzy', 'Sore throat'], 'the buttons\' order, then each Something else');
  assert.match(html, /Fri 12\/04 · 8:00 am · Low/);
  assert.doesNotMatch(html, /Better after tea/, 'no notes when grouped by symptom');
  await hv.hvAct('flQuick', { k: '7' }, io); html = hv.feelPrintHtml(io);
  assert.doesNotMatch(html, /Dizzy/, 'a symptom not marked in the range takes no space');
});

test('screens: a helper phone that\'s only looking sees no Add, and the edit taps are checked', () => {
  const { io } = makeIo({ canEdit: () => false });
  assert.doesNotMatch(hv.feelTabHtml(io), /flAdd/);
  assert.doesNotMatch(hv.weightTabHtml(io), /wtAdd/);
  for (const t of ['wtSave', 'wtDelete', 'flSave', 'flDelete', 'wtGoalSave', 'flRemSave']) assert.ok(hv.hvEditTaps.includes(t), t);
});

test('the prototype builds these screens in, and shows the same sample data the check used', () => {
  const build = readFileSync(new URL('../public/prototype/build.mjs', import.meta.url), 'utf8');
  for (const f of ['js/core/weight.js', 'js/core/feel.js', 'js/screens/healthview.js']) assert.ok(build.includes(`'${f}'`), f);
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  assert.match(proto, /const toggle = hvTabsHtml\(st\.htab\)/);
  assert.match(proto, /hvTapNames\.includes\(d\.act\)/);
  assert.match(proto, /wtTodayLine\(hvIoP\)/);
});
