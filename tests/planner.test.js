// The Feast daily planner (version 0.60.0, docs/FEAST-PLANNER-PLAN.md, session P1): the rules in
// core/feast.js, and the screens with the real section file and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as fc from '../public/js/core/feast.js';

const r = (id, data) => ({ id, data });
// The 2027 Feast: Sat 10/16 through the Last Great Day, Sat 10/23.

test('the days she’s there: her own days, else her hotel, else her time off, else the Feast; the hotel’s dates as a hint', () => {
  const stays = [r('s1', { year: 2027, checkIn: '2027-10-15', checkOut: '2027-10-20' }), r('s2', { year: 2027, checkIn: '2027-10-20', checkOut: '2027-10-24' }), r('s0', { year: 2026, checkIn: '2026-09-20', checkOut: '2026-10-05' })];
  let t = fc.tripDays(2027, null, stays);
  assert.deepEqual([t.leave, t.home, t.days.length, t.hint], ['2027-10-15', '2027-10-24', 10, {}]);
  t = fc.tripDays(2027, null, [], ['2027-10-14', '2027-10-15', '2027-10-25']);
  assert.deepEqual([t.leave, t.home], ['2027-10-14', '2027-10-25']);
  t = fc.tripDays(2027, null, []);
  assert.deepEqual([t.leave, t.home, t.days.length], ['2027-10-16', '2027-10-23', 8]);
  t = fc.tripDays(2027, r('feasttrip-2027', { year: 2027, leave: '2027-10-14', home: '' }), stays);
  assert.deepEqual([t.leave, t.home, t.hint], ['2027-10-14', '2027-10-24', { leave: '2027-10-15' }]);
  assert.deepEqual([fc.dayKind(t.feast, '2027-10-14'), fc.dayKind(t.feast, '2027-10-16'), fc.dayKind(t.feast, '2027-10-18'), fc.dayKind(t.feast, '2027-10-23')], ['Travel day', 'First holy day', 'Day 3 of 8', 'Last Great Day']);
  assert.equal(fc.leaveText(t), 'Leaving Thu 10/14 · Back Sun 10/24');
  assert.match(fc.cleanTripDays({ leave: '2027-10-20', home: '2027-10-18' }, 2027).error, /before you leave/);
  assert.match(fc.cleanTripDays({ leave: '2027-09-01', home: '2027-10-18' }, 2027).error, /two weeks/);
  assert.deepEqual(fc.cleanTripDays({ leave: '2027-10-14', home: '2027-10-24' }, 2027), { leave: '2027-10-14', home: '2027-10-24' });
});

test('a plan: a place, the hotel, eat in, friends or her words; a time or a block; nothing on the calendar', () => {
  const days = fc.tripDays(2027, null, []).days;
  assert.match(fc.cleanPlan({ date: '2027-10-30', slot: 'dinner', at: 'words', words: 'x' }, 2027, days).error, /day you’re there/);
  assert.match(fc.cleanPlan({ date: '2027-10-18', slot: 'dinner', at: 'place' }, 2027, days).error, /place to eat/);
  assert.match(fc.cleanPlan({ date: '2027-10-18', slot: 'church', at: 'words', words: '' }, 2027, days).error, /Family dance/);
  assert.match(fc.cleanPlan({ date: '2027-10-18', slot: 'other', at: 'words', words: 'Beach', time: '16:00', until: '13:00' }, 2027, days).error, /after its start/);
  const p = fc.cleanPlan({ date: '2027-10-18', slot: 'other', at: 'words', words: ' Beach ', time: '13:00', until: '16:00', who: ['me', 'me', 'f:a'], cost: '20' }, 2027, days).data;
  assert.deepEqual([p.words, p.who, p.cost, p.place], ['Beach', ['me', 'f:a'], 20, '']);
  assert.equal(fc.timeText(p), '1:00 pm to 4:00 pm · 3 hrs');
  assert.equal(fc.timeText({ time: '18:30', until: '' }), '6:30 pm');
  assert.equal(fc.timeText({ time: '', until: '19:00' }), '');
  assert.equal(fc.cleanPlan({ date: '2027-10-18', slot: 'dinner', at: 'place', place: 'p1', until: '20:00' }, 2027, days).data.until, ''); // no block without a start
  const look = { place: (id) => (id === 'p1' ? 'The Crab Shack' : ''), stay: () => 'Hampton Inn', friend: () => 'Cousin Beth', recipe: () => 'Chili' };
  assert.deepEqual([fc.planLabel({ at: 'place', place: 'p1' }, look), fc.planLabel({ at: 'stay', stay: 's' }, look), fc.planLabel({ at: 'in', recipe: 'x', words: '' }, look), fc.planLabel({ at: 'friend', friend: 'f', words: 'Their condo' }, look), fc.planLabel({ at: 'place', place: 'gone' }, look)],
    ['The Crab Shack', 'At Hampton Inn', 'Eat in · Chili', 'With Cousin Beth · Their condo', 'A place (removed)']);
});

test('which places fit a meal: planned that day, then a wanted thing served that weekday, then the cuisine named for the meal', () => {
  const places = [r('a', { year: 2027, kind: 'eat', name: 'Applebee’s', cat: '', items: [] }), r('b', { year: 2027, kind: 'eat', name: 'Sunrise Café', cat: 'Breakfast', items: [] }),
    r('c', { year: 2027, kind: 'eat', name: 'The Crab Shack', cat: 'Seafood', items: [{ name: 'Prime rib', days: [5, 6] }] }), r('d', { year: 2027, kind: 'eat', name: 'Diner', cat: '', items: [], day: '2027-10-22' }), r('x', { year: 2026, kind: 'eat', name: 'Old', items: [] })];
  // Fri 10/22: the diner was picked for that day, prime rib is served Fridays, and the café is for breakfast.
  assert.deepEqual(fc.placesFor(places, [], 2027, 'eat', 'breakfast', '2027-10-22').map((x) => [x.r.id, x.why]), [['d', 'Planned for this day'], ['c', 'Prime rib today'], ['b', ''], ['a', '']]);
  assert.deepEqual(fc.placesFor(places, [], 2027, 'eat', 'dinner', '2027-10-18').map((x) => x.r.id), ['a', 'd', 'b', 'c']);
  const plans = [r('n1', { year: 2027, date: '2027-10-18', slot: 'dinner', at: 'place', place: 'c' }), r('n2', { year: 2027, date: '2027-10-21', slot: 'breakfast', at: 'place', place: 'c' })];
  assert.equal(fc.plannedText(plans, 'c'), 'Mon dinner, Thu breakfast');
  assert.equal(fc.placeLine(places[2].data, fc.plannedText(plans, 'c')), 'Seafood · Planned Mon dinner, Thu breakfast');
  assert.equal(fc.firstPlanned(plans, places[2]), '2027-10-18');
  assert.equal(fc.firstPlanned(plans, places[3]), '2027-10-22');
  assert.deepEqual(fc.waitingOn(places, plans, 2027, '2027-10-22').map((x) => x.id), ['d']);
  assert.deepEqual(fc.waitingOn(places, [...plans, r('n3', { year: 2027, date: '2027-10-22', slot: 'lunch', at: 'place', place: 'd' })], 2027, '2027-10-22'), []);
});

test('the card: days planned, dinners open, the day it opens on, and a plan’s spending', () => {
  const t = fc.tripDays(2027, null, [r('s', { year: 2027, checkIn: '2027-10-15', checkOut: '2027-10-24' })]);
  const plans = [r('a', { year: 2027, date: '2027-10-15', slot: 'breakfast' }), r('b', { year: 2027, date: '2027-10-15', slot: 'lunch' }), r('c', { year: 2027, date: '2027-10-15', slot: 'dinner' }), r('d', { year: 2027, date: '2027-10-16', slot: 'dinner', at: 'place', place: 'p1' })];
  assert.equal(fc.summaryText(fc.planSummary(plans, t.days)), '2 of 10 days planned · 8 dinners still open');
  assert.deepEqual([fc.cardDay(t, plans, '2026-12-03'), fc.cardDay(t, plans, '2027-10-18'), fc.cardDay(t, plans, '2027-11-01')], ['2027-10-16', '2027-10-18', '2027-10-15']);
  const ex = [r('e1', { date: '2027-10-16', holyDayId: '2027-tabernacles', amount: 64, plan: 'd' }), r('e2', { date: '2027-10-16', holyDayId: '2027-tabernacles', amount: 10, place: 'p1' }), r('e3', { date: '2027-10-16', holyDayId: '2027-tabernacles', amount: 5, place: 'p1', plan: 'zz' })];
  const sh = [r('s1', { plan: 'd', amount: 90, titheExpense: null })], gifts = [r('g1', { plan: 'd', name: 'Jen', key: 'c:Jen' })];
  const x = fc.planPaid(plans[3], ex, sh, gifts);
  assert.deepEqual([x.spent, x.split, x.gifts.length], [164, true, 1]);
  assert.equal(fc.daySpent(ex, 2027, '2027-10-16'), 79);
  assert.deepEqual(fc.churchNames([r('1', { slot: 'church', words: 'Family dance', date: '2026-09-28' }), r('2', { slot: 'church', words: 'family dance', date: '2027-10-17' }), r('3', { slot: 'church', words: 'Seniors’ luncheon', date: '2027-10-18' })], 2027), ['Seniors’ luncheon', 'family dance']);
});

// ---- the screens, with the real section file and store ----
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], querySelector: () => null, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
const ui = await import('../public/js/screens/ui.js');
const { st, router } = ui;
const feast = await import('../public/js/screens/feast.js');
const view = await import('../public/js/screens/feastview.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));
const tap = (act, data = {}) => feast.section.taps[act]({ dataset: data });
const type = (key, value) => feast.feastTyped({ target: { dataset: { ff: key }, value } });
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'feast', helper: false, editing: false, firstRun: false, settings: {}, contacts: [], feastTrips: [], feastStays: [], feastPlaces: [], feastFriends: [], feastShared: [], feastBacks: [], feastGifts: [], feastPlans: [],
    titheSetup: { since: ui.today(), secondNow: 1000, firstPaid: 0, counted: [] }, plans: {}, titheExp: [], cash: [], cashMoves: [], bankLinks: {}, paychecks: {}, ...patch });
}

test('the planner card on the Feast page, a day’s page, and planning dinner at a place from her list', async () => {
  reset();
  const y = fc.feastYearNow(ui.today()), f = fc.feastDays(y);
  await feast.feastIo.save('feast_places', null, { year: y, kind: 'eat', name: 'The Crab Shack', cat: 'Seafood', costAdult: 28, costKid: 12, items: [], where: '', link: '', note: '', day: '', went: '' });
  const place = st.feastPlaces[0];
  let html = view.feastHtml(feast.feastIo);
  assert.match(html, /Your Feast days[\s\S]*Leaving[\s\S]*Breakfast · <span class="muted">open[\s\S]*Plan this day[\s\S]*0 of 8 days planned · 8 dinners still open[\s\S]*Where I’m staying/);
  await tap('fCardDay', { v: '1' });
  assert.equal(st.fCard.day, f.days[1]);
  await tap('fDayOpen', { d: f.days[2] });
  assert.equal(st.screen, 'feastDay');
  html = view.feastDayHtml(feast.feastIo);
  assert.match(html, /Day 3 of 8[\s\S]*Breakfast[\s\S]*Would you like to plan breakfast\?[\s\S]*Church activity[\s\S]*Other activities/);
  await tap('fPlanNew', { d: f.days[2], slot: 'dinner' });
  assert.equal(st.screen, 'feastPlanEdit');
  assert.match(view.planEditHtml(feast.feastIo), /The Crab Shack/);
  await tap('fpSave');
  assert.match(st.fMsg, /Pick a place/);
  await tap('fpPlace', { v: place.id });
  type('pTime', '18:30');
  assert.match(view.planEditHtml(feast.feastIo), /About \$28 for 1 adult/);
  await tap('fpSave');
  assert.equal(st.screen, 'feastDay');
  const p = st.feastPlans[0].data;
  assert.deepEqual([p.date, p.slot, p.at, p.place, p.time, p.who], [f.days[2], 'dinner', 'place', place.id, '18:30', ['me']]);
  html = view.feastDayHtml(feast.feastIo);
  assert.match(html, /The Crab Shack[\s\S]*6:30 pm · Me · About \$28 for 1 adult[\s\S]*Log expense/);
  st.feastKind = 'eat';
  assert.match(view.placesHtml(feast.feastIo), new RegExp(`Planned ${fc.FEAST_WEEKDAYS[new Date(f.days[2] + 'T12:00:00Z').getUTCDay()]} dinner`));
  st.fCard = { year: y, day: f.days[2] };
  assert.match(view.feastHtml(feast.feastIo), /6:30 pm<\/span><br>Dinner · The Crab Shack/);
  assert.equal(st.screen, 'feastDay');
});

test('Log expense from a plan: Who paid? then the amount, saved with the plan, the place and Food', async () => {
  reset();
  const y = fc.feastYearNow(ui.today()), f = fc.feastDays(y);
  const pid = await feast.feastIo.save('feast_places', null, { year: y, kind: 'eat', name: 'The Crab Shack', cat: '', items: [], where: '', link: '', note: '', day: '', went: '' });
  const plan = await feast.feastIo.save('feast_plans', null, { year: y, date: f.days[0], slot: 'dinner', at: 'place', place: pid, stay: '', friend: '', recipe: '', words: '', time: '', until: '', who: ['me', 'c:Jen'], cost: null, where: '', note: '' });
  st.fDay = f.days[0]; st.screen = 'feastDay';
  await tap('fPlanPay', { id: plan });
  assert.equal(st.fLog.step, 'who');
  assert.match(view.feastLogHtml(feast.feastIo), /I paid[\s\S]*We split it[\s\S]*Someone else paid/);
  await tap('fmWho', { v: 'me' });
  for (const k of ['6', '4']) await tap('fmPad', { k });
  await tap('fmNext');
  await tap('fmPaid', { v: 'card' });
  assert.equal(st.fLog.step, 'save');
  await tap('fmSave');
  const e = st.titheExp[0].data;
  assert.deepEqual([e.amount, e.catId, e.place, e.plan], [64, 'food', pid, plan]);
  // Someone else paid: Paid for you, back to the day's page.
  await tap('fPlanPay', { id: plan });
  await tap('fmWho', { v: 'gift' });
  assert.equal(st.screen, 'feastGift');
  assert.equal(st.fGift.what, 'Dinner at The Crab Shack');
  await tap('fgSave');
  assert.equal(st.screen, 'feastDay');
  assert.equal(st.feastGifts[0].data.plan, plan);
  assert.match(view.feastDayHtml(feast.feastIo), /Spent \$64[\s\S]*paid/);
});

test('Leaving and back home: changed by hand, the hotel’s check-in offered, and back to worked out', async () => {
  reset();
  const y = fc.feastYearNow(ui.today()), f = fc.feastDays(y), add = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  await tap('fTrip');
  assert.equal(st.screen, 'feastTripEdit');
  type('tLeave', add(f.start, -2));
  await tap('fTripSave');
  assert.equal(st.feastTrips[0].data.leave, add(f.start, -2));
  await feast.feastIo.save('feast_stays', null, { year: y, name: 'Hampton Inn', address: '', phone: '', checkIn: add(f.start, -1), checkOut: add(f.end, 1), confirm: '', cost: null, booked: true, note: '', onCal: false });
  assert.match(view.feastHtml(feast.feastIo), /Your hotel’s check-in is[\s\S]*Start then\?/);
  await tap('fTripUse', { k: 'leave' });
  assert.equal(st.feastTrips[0].data.leave, '');
  assert.match(view.feastHtml(feast.feastIo), /Leaving/);
  assert.doesNotMatch(view.feastHtml(feast.feastIo), /Start then\?/);
});

test('a place picked for a day the older way waits on that day, one tap to put it in a meal; a helper only looks', async () => {
  reset();
  const y = fc.feastYearNow(ui.today()), f = fc.feastDays(y);
  const pid = await feast.feastIo.save('feast_places', null, { year: y, kind: 'eat', name: 'Diner', cat: '', items: [], where: '', link: '', note: '', day: f.days[1], went: '' });
  st.fDay = f.days[1]; st.screen = 'feastDay';
  assert.match(view.feastDayHtml(feast.feastIo), /Planned for this day: <strong>Diner[\s\S]*Breakfast[\s\S]*Not this day/);
  await tap('fWaitPut', { id: pid, slot: 'lunch' });
  assert.deepEqual([st.feastPlans[0].data.slot, st.feastPlaces[0].data.day], ['lunch', '']);
  assert.doesNotMatch(view.feastDayHtml(feast.feastIo), /Planned for this day/);
  st.helper = true;
  const html = view.feastDayHtml(feast.feastIo);
  assert.doesNotMatch(html, /data-act="fPlanNew"|Log expense/);
  assert.match(html, /Diner/);
});
