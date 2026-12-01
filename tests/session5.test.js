// Session 5 of the review fixes: the screen changes (steps 21 to 27), drawn with the real
// section files and sample information, the way the app draws them on her phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
globalThis.document ||= { getElementById: () => null };

const ui = await import('../public/js/screens/ui.js');
const { router, st, withMenu, today } = ui;
const money = await import('../public/js/screens/money.js');
const health = await import('../public/js/screens/health.js');
const calendar = await import('../public/js/screens/calendar.js');
const settings = await import('../public/js/screens/settings.js');
const food = await import('../public/js/screens/food.js');
const { addDays } = await import('../public/js/core/dates.js');
const moneyCore = await import('../public/js/core/money.js');
const grocery = await import('../public/js/core/grocery.js');

const HOME = { zip: '37363', lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };
st.settings = { home: HOME };
const T = today(); // her today, in her time zone
const bill = (id, name, amount, nextDue, x = {}) => ({ id, table: 'bills', data: moneyCore.cleanBill({ ...moneyCore.emptyBill(nextDue), name, amount, nextDue, ...x }).record });
function reset(patch = {}) {
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'today', helper: false, editing: false, firstRun: false,
    settings: { home: HOME, pay: { frequency: 'biweekly', lastPaid: addDays(T, -3), weekend: 'before', days: [1, 15], day: 1, deposits: [] } },
    bills: [], cards: [], paychecks: {}, events: [], sugar: [], healthSetup: { range: { lo: 80, hi: 130 }, alert: null, allergies: '' },
    ...patch,
  });
}
router.tab = () => null;

test('step 21: Today names the past-due bill instead of counting it', () => {
  reset({ bills: [bill('b1', 'Phone', 65, addDays(T, -3)), bill('b2', 'Internet', 70, addDays(T, 2))] });
  const html = money.billsCardHtml();
  assert.match(html, /Phone, \$65(\.00)?, was due \d\d\/\d\d/);
  assert.doesNotMatch(html, /\d past due/);
  assert.doesNotMatch(html, /Internet, /, 'a bill not yet due is not named');
});

test('step 21: Today has no Calendar card, and shows sunset once', () => {
  const src = readFileSync(new URL('../public/js/screens/today.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /See the whole month/);
  assert.match(src, /nextUpHtml\(iso\)/, 'Next up takes its place, as in the prototype');
  // The only place her sunset time is written on Today is the chip at the top.
  assert.equal((src.match(/t12\(sun\)|formatTime\(sun\)/g) || []).length, 1);
});

test('step 21: Next up shows the next thing on her calendar', () => {
  reset({ events: [{ id: 'e1', data: { kind: 'appointment', title: 'Dr. Patel', date: addDays(T, 2), time: '10:30', repeat: null, exceptions: [], marks: {} } }] });
  const html = calendar.nextUpHtml(T);
  assert.match(html, /Next up/);
  assert.match(html, /Dr\. Patel/);
  assert.match(html, new RegExp(`data-d="${addDays(T, 2)}"`));
});

test('step 22: each bill shows its due date once, and each period one paid bar', () => {
  reset({ bills: [bill('b1', 'Phone', 65, addDays(T, -3)), bill('b2', 'Internet', 70, addDays(T, 2))] });
  const html = money.moneyHtml();
  assert.match(html, /Was due \d\d\/\d\d/);
  assert.doesNotMatch(html, /· <span style="color:var\(--amber\)">was due/);
  assert.match(html, /<strong class="money">\$0(\.00)?<\/strong> of <span class="money">\$135(\.00)?<\/span> paid/);
  assert.match(html, /class="progress"/);
  assert.doesNotMatch(html, /<span>Still due<\/span>/);
});

test('step 22: My bills and cards has its own page (Money screen plan, Nov 29)', () => {
  reset({ bills: [bill('b1', 'Phone', 65, addDays(T, 5))] });
  assert.match(money.moneyHtml(), /data-to="bills"[\s\S]*Bills and cards[\s\S]*1 bill · 0 cards/);
  assert.doesNotMatch(money.moneyHtml(), /data-act="billEdit"/);
  assert.match(money.billsHtml(), /data-act="billEdit"/);
});

test('step 23, then six tabs three to a line (Jen, Dec 1); readings one line each, by day, Delete inside', () => {
  const r = (id, date, time, value, tag = 'Fasting') => ({ id, date, time, value, tag, note: '' });
  reset({ htab: 'sugar', sugar: [r('s1', T, '07:05', 113), r('s2', addDays(T, -1), '13:10', 162, 'After a meal'), r('s3', addDays(T, -1), '07:05', 119)] });
  let html = health.healthHtml();
  assert.match(html, /class="htabs six"/);
  for (const w of ['Sugar', 'Weight', 'Feel', 'Meds', 'Labs', 'History']) assert.match(html, new RegExp(`</svg>${w}</button>`));
  assert.equal((html.match(/class="rdg"/g) || []).length, 3);
  assert.match(html, /<p class="rday">Today<\/p>/);
  assert.match(html, /<p class="rday">Yesterday<\/p>/);
  assert.match(html, /class="rval out">162 High/);
  assert.match(html, /class="rval in">113/);
  assert.doesNotMatch(html, /data-act="sugarDelete"/, 'no Delete on every row');
  st.rdgOpen = 's2';
  html = health.healthHtml();
  assert.equal((html.match(/data-act="sugarDelete"/g) || []).length, 1);
  assert.match(html, /162 mg\/dL, above your range/);
});

test('step 24: deals button above the stores, stores folded into one line, no repeated AI lines', () => {
  reset({ screen: 'food', foodTab: 'groc', gItems: [], gStores: grocery.DEFAULT_STORES.map((s) => ({ ...s })), gSettings: { fewerStops: false }, recipes: [] });
  const html = food.section.screens.food.draw();
  assert.ok(html.indexOf('data-act="gSearch"') < html.indexOf('My stores and rules'), 'Find this week’s deals comes first');
  assert.match(html, /data-act="gStoresFold" aria-expanded="false"/);
  assert.match(html, /\(usual\)/);
  assert.doesNotMatch(html, /found by AI/);
  assert.doesNotMatch(html, /data-act="gStoreOpen"/);
});

test('step 25: calendar dots are coloured by kind, with a key', () => {
  const m = T.slice(0, 7);
  reset({ calMonth: m, calDay: `${m}-01`, events: [{ id: 'e1', data: { kind: 'appointment', title: 'Dr. Patel', date: `${m}-10`, time: '10:30', repeat: null, exceptions: [], marks: {} } }], bills: [bill('b1', 'Phone', 65, `${m}-10`)] });
  const html = calendar.calendarHtml();
  assert.match(html, /<span class="dots3"><span class="dot appt"><\/span><span class="dot bill"><\/span><\/span>/);
  assert.match(html, /class="dotkey"/);
  for (const k of ['Appointment', 'Bill', 'Birthday', 'Holy day']) assert.match(html, new RegExp(k));
  assert.match(html, /id="dayList"/, 'the day list can be scrolled into view');
});

test('step 26: the last paycheck is picked on a two-week calendar', () => {
  reset({ screen: 'pay', payDraft: null });
  const html = settings.payHtml();
  const days = [...html.matchAll(/data-act="payLast" data-d="([\d-]+)"/g)].map((x) => x[1]);
  assert.equal(days.length, 14);
  assert.ok(days.includes(T));
  assert.equal(new Date(days[0] + 'T12:00:00Z').getUTCDay(), 0, 'it starts on a Sunday');
  assert.ok(days.filter((d) => d > T).every((d) => new RegExp(`data-d="${d}"[^>]*disabled`).test(html)), 'days after today cannot be picked');
  assert.match(html, /data-act="payWeeks" data-n="1"/);
});

test('step 27: no bottom bar until setup is finished', () => {
  reset({ firstRun: true });
  assert.doesNotMatch(withMenu('Pay schedule', 'money', '<main></main>'), /<nav class="menu/);
  st.firstRun = false;
  assert.match(withMenu('Pay schedule', 'money', '<main></main>'), /<nav class="menu/);
});

test('step 27: setup left unfinished is kept on the phone and resumed at unlock', () => {
  const src = (f) => readFileSync(new URL('../public/js/screens/' + f, import.meta.url), 'utf8');
  assert.match(src('setup.js'), /setMeta\('setupLeft', 'pay'\)/);
  assert.match(src('settings.js'), /setMeta\('setupLeft', 'tz'\)/);
  assert.match(src('settings.js'), /setMeta\('setupLeft', null\)/);
  assert.match(src('session.js'), /getMeta\('setupLeft'\)/);
});

test('calendar items show in full on the day: Done, Change, Note; Change opens Reschedule, Cancel it, Edit details; cancelled ones are gone', () => {
  const m = T.slice(0, 7), d = `${m}-10`;
  const ev = (id, title, marks = {}) => ({ id, table: 'events', data: { kind: 'appointment', title, date: d, time: '10:30', repeat: null, exceptions: [], marks, notes: 'Bring my med list' } });
  reset({ calMonth: m, calDay: d, events: [ev('e1', 'Dr. Patel'), ev('e2', 'Dentist', { [d]: 'cancelled' })] });
  let html = calendar.calendarHtml();
  assert.match(html, /Dr\. Patel/);
  assert.doesNotMatch(html, /Dentist/, 'a cancelled item leaves the calendar');
  assert.match(html, /class="acts3"><button class="btn" data-act="occDone"[^]*?>Done<\/button><button class="btn2" data-act="occChange"[^]*?>Change<\/button><button class="btn2" data-act="occNote"[^]*?>Note<\/button>/);
  assert.match(html, /Bring my med list/);
  assert.doesNotMatch(html, /Reschedule/);
  st.changeKey = `e1|${d}`;
  html = calendar.calendarHtml();
  for (const w of ['Reschedule', 'Cancel it', 'Edit details']) assert.match(html.replace(/&shy;/g, ''), new RegExp(w));
  assert.match(html, /\+ Add an expense/);
  // Reschedule: a date and a time picker, not a list of days.
  st.movingKey = `e1|${d}`; st.moveDraft = { date: d, time: '10:30', from: d };
  html = calendar.calendarHtml();
  assert.match(html, /id="movedate" type="date"/);
  assert.match(html, /id="movetime" type="time" step="300"/);
  assert.match(html, /<div class="dow" aria-label="Sunday">Su<\/div>/);
});

test('an Event asks Where?: at my house is like a Reminder; somewhere else gets Directions there', () => {
  const m = T.slice(0, 7), d = `${m}-11`;
  const ev = (id, title, where, place = '') => ({ id, table: 'events', data: { kind: 'event', title, date: d, time: '17:00', repeat: null, exceptions: [], marks: {}, where, place } });
  reset({ calMonth: m, calDay: d, events: [ev('h', 'Dinner with Beth', 'home'), ev('o', 'Lunch with Carol', 'other', 'Cracker Barrel, Ooltewah')] });
  const html = calendar.calendarHtml();
  assert.match(html, /Dinner with Beth<\/div><div class="muted">Reminder · At my house/);
  assert.match(html, /At Cracker Barrel, Ooltewah/);
  assert.match(html, /maps\/search\/\?api=1&amp;query=Cracker%20Barrel%2C%20Ooltewah/);
  const homeBlock = html.slice(html.indexOf('Dinner with Beth'), html.indexOf('Lunch with Carol'));
  assert.doesNotMatch(homeBlock, /Add an expense/);
  assert.match(html, /dot rem/);
});
