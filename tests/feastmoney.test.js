// Feast money and Log Feast expense (version 0.59.0, docs/TITHES-OVERVIEW-PLAN.md): the rules in
// core/feast.js, and the screens with the real section file and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as fc from '../public/js/core/feast.js';
import * as tithes from '../public/js/core/tithes.js';

const plan = { mode: 'dollars', total: 0, cats: [['lodging', 'Lodging', 1400], ['food', 'Food', 800], ['fun', 'Entertainment', 200], ['other', 'Other', 0]].map(([id, name, amount]) => ({ id, name, amount, percent: 0 })) };
const exp = (date, catId, amount, more = {}) => ({ date, holyDayId: '2027-tabernacles', catId, amount, over: 0, ...more });

test('a day’s budget at the Feast: Food and Entertainment left when today began, over the days left', () => {
  const list = [exp('2027-10-16', 'food', 100), exp('2027-10-17', 'food', 100), exp('2027-10-18', 'fun', 90), exp('2027-10-18', 'lodging', 500)];
  const d = fc.dayBudget(plan, list, 2027, '2027-10-18');
  assert.deepEqual([d.day, d.of, d.perDay, d.spent, d.left, d.over], [3, 8, 133.33, 90, 43.33, false]);
  assert.equal(fc.dayBudget(plan, list, 2027, '2027-10-15'), null);
  assert.equal(fc.dayBudget({ ...plan, cats: plan.cats.filter((c) => !['food', 'fun'].includes(c.id)) }, list, 2027, '2027-10-18'), null);
  assert.equal(fc.dayBudget(plan, [...list, exp('2027-10-18', 'food', 60)], 2027, '2027-10-18').over, true);
});

test('Paid with: her accounts and envelopes by name, then card and her own money; own money is over for all of it', () => {
  const c = fc.paidChoices([{ id: 'tr', name: 'Truist savings' }, { id: 'x', name: '' }], [{ id: 'c1', name: 'Feast cash', amount: 200 }]);
  assert.deepEqual(c.map((x) => [x.key, x.label]), [['acct:tr', 'Truist savings'], ['acct:x', 'Your second tithe account'], ['env:c1', 'Feast cash'], ['card', 'Card or another account'], ['own', 'My own money']]);
  assert.equal(c[2].sub, 'Second tithe cash · $200 in it');
  assert.deepEqual(fc.paidFields('acct:tr'), { paid: 'acct', acct: 'tr' });
  assert.deepEqual(fc.paidFields('env:c1'), { paid: 'env', env: 'c1' });
  assert.deepEqual(fc.paidFields('own'), { paid: 'own' });
  assert.equal(fc.paidText({ paid: 'acct', acct: 'tr' }, [{ id: 'tr', name: 'Truist savings' }]), 'Truist savings');
  assert.equal(fc.paidText({ env: 'c1' }, [], [{ id: 'c1', name: 'Feast cash' }]), 'Feast cash');
  assert.equal(fc.paidText({}), '');
  assert.deepEqual(tithes.feastExtras({ place: 'p1', paid: 'own' }, { amount: 64 }), { place: 'p1', paid: 'own', over: 64 });
  assert.deepEqual(tithes.feastExtras({ stay: 's1', paid: 'acct', acct: 'tr' }, { amount: 400 }), { stay: 's1', paid: 'acct', acct: 'tr' });
});

test('the category a pick fills in, what a place and a stay show, and the tile goes first only around the Feast', () => {
  const cats = plan.cats.map(({ id, name }) => ({ id, name }));
  assert.deepEqual([fc.catForPick('eat', cats), fc.catForPick('do', cats), fc.catForPick('stay', cats), fc.catForPick('none', cats, 'food'), fc.catForPick('none', cats)], ['food', 'fun', 'lodging', 'food', 'other']);
  const r = (id, data) => ({ id, data });
  const list = [r('e1', exp('2027-10-17', 'food', 64, { place: 'p1' })), r('e2', exp('2027-10-19', 'food', 56, { place: 'p1', paid: 'own', over: 56 })), r('e3', exp('2026-11-20', 'lodging', 400, { stay: 's1' }))];
  assert.equal(fc.spentLine(fc.placeSpent(list, 'p1')), 'Spent $120 · 2 times, last 10/19');
  assert.equal(fc.spentLine(fc.placeSpent(list.slice(0, 1), 'p1'), 112), 'Spent $64 on 10/17 · planned about $112');
  assert.equal(fc.spentLine(fc.placeSpent(list, 'p2')), '');
  assert.equal(fc.stayPaidLine(fc.stayPaid(list, 's1'), 1240), 'Paid $400 of $1,240');
  assert.equal(fc.stayLeft(400, 1240), 840);
  assert.deepEqual([fc.feastSeason(2027, '2027-10-13'), fc.feastSeason(2027, '2027-10-14'), fc.feastSeason(2027, '2027-10-25'), fc.feastSeason(2027, '2027-10-26')], [false, true, true, false]);
  assert.deepEqual([fc.canLogFeast(2027, '2027-11-06'), fc.canLogFeast(2027, '2027-11-07')], [true, false]);
  const p = fc.cleanPlace({ kind: 'do', name: 'Golf', went: '2027-10-17', did: ' Mini  golf ', again: true, howAsk: false }, 2027, '2027-10-18').data;
  assert.deepEqual([p.did, p.again, p.howAsk], ['Mini golf', true, false]);
  assert.deepEqual([fc.cleanPlace({ name: 'X', again: true, howAsk: true }, 2027, '2027-10-18').data.again, fc.cleanPlace({ name: 'X', howAsk: true }, 2027, '2027-10-18').data.howAsk], [null, true]);
});

// ---- the screens, with the real section file and store ----
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', style: {}, insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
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
  Object.assign(st, { screen: 'feast', helper: false, editing: false, firstRun: false, settings: {}, contacts: [], feastTrips: [], feastStays: [], feastPlaces: [], feastFriends: [], feastShared: [], feastBacks: [], feastGifts: [],
    titheSetup: { since: ui.today(), secondNow: 1000, firstPaid: 0, counted: [] }, plans: {}, titheExp: [], cash: [], cashMoves: [], bankLinks: {}, paychecks: {}, ...patch });
}

test('Feast money: a tile on the Feast trip page, its own page, and Log Feast expense to a new place, then How was it? Later', async () => {
  reset();
  const y = fc.feastYearNow(ui.today());
  assert.match(view.feastHtml(feast.feastIo), /data-act="fMoney"[\s\S]*Feast money[\s\S]*Second tithe \$1,000/);
  assert.doesNotMatch(view.feastHtml(feast.feastIo), /data-act="feastMoney"/); // the old button under the tiles is gone
  await tap('fMoney');
  assert.equal(st.screen, 'feastMoney');
  let html = view.feastMoneyHtml(feast.feastIo);
  assert.match(html, /Log Feast expense/);
  assert.match(html, /About this much, from what’s recorded/);
  assert.match(html, /Nothing yet/);
  await tap('feastLog');
  assert.equal(st.screen, 'feastLog');
  for (const k of ['6', '4']) await tap('fmPad', { k });
  assert.match(view.feastLogHtml(feast.feastIo), /Second tithe left after this: <span class="money">\$936/);
  await tap('fmNext');
  assert.match(view.feastLogHtml(feast.feastIo), /Card or another account[\s\S]*My own money/);
  await tap('fmPaid', { v: 'card' });
  assert.equal(st.fLog.step, 'what');
  await tap('fmNew', { v: 'eat' });
  assert.equal(st.fLog.catId, 'food');
  await tap('fmSave');
  assert.match(st.fLog.msg, /Crab Shack/); // a new place needs its name
  type('newName', 'The Crab Shack');
  await tap('fmSave');
  assert.equal(st.titheExp.length, 1);
  const e = st.titheExp[0].data, place = st.feastPlaces[0];
  assert.deepEqual([e.amount, e.catId, e.holyDayId, e.paid, e.place, e.over], [64, 'food', `${y}-tabernacles`, 'card', place.id, 0]);
  assert.equal(st.screen, 'feastHow');
  await tap('fhLater');
  assert.equal(st.screen, 'feastMoney');
  assert.equal(st.feastPlaces[0].data.howAsk, true);
  html = view.feastMoneyHtml(feast.feastIo);
  assert.match(html, /The Crab Shack · Food · Card or another account/);
  assert.match(html, /Uncategorized[\s\S]*No budget: Food \$64/); // no budget yet
  assert.doesNotMatch(html, /Over budget/);
  st.feastKind = 'eat';
  html = view.placesHtml(feast.feastIo);
  assert.match(html, /How was it\?[\s\S]*No thanks/);
  assert.match(html, /Spent \$64 on/);
  await tap('fHowOpen', { id: place.id });
  await tap('fStarsUs', { v: '5' });
  await tap('fhAgain', { v: '1' });
  await tap('fhSave');
  const p = st.feastPlaces[0].data;
  assert.deepEqual([p.starsUs, p.again, p.howAsk, p.went], [5, true, false, e.date]);
});

test('My own money stays off her second tithe; a stay’s Paid for it is Lodging and asks before removing', async () => {
  reset();
  await feast.feastIo.save('feast_stays', null, { year: fc.feastYearNow(ui.today()), name: 'Hampton Inn', address: '', phone: '', checkIn: '', checkOut: '', confirm: '', cost: 1240, booked: true, note: '', onCal: false });
  const stay = st.feastStays[0];
  await tap('fStayPay', { id: stay.id });
  assert.deepEqual([st.fLog.pad, st.fLog.catId, st.fLog.step], ['1240', 'lodging', 'amount']);
  for (let i = 0; i < 4; i++) await tap('fmPad', { k: '⌫' });
  for (const k of ['4', '0', '0']) await tap('fmPad', { k });
  await tap('fmNext');
  await tap('fmPaid', { v: 'card' });
  assert.equal(st.fLog.step, 'save'); // no place step for a stay
  await tap('fmSave');
  assert.equal(st.titheExp[0].data.stay, stay.id);
  assert.match(view.staysHtml(feast.feastIo), /Paid \$400 of \$1,240/);
  // My own money
  await tap('feastLog');
  for (const k of ['5', '0']) await tap('fmPad', { k });
  await tap('fmNext');
  await tap('fmPaid', { v: 'own' });
  await tap('fmNone');
  await tap('fmSave');
  assert.deepEqual([st.titheExp[1].data.paid, st.titheExp[1].data.over], ['own', 50]);
  assert.match(view.feastMoneyHtml(feast.feastIo), /<div class="amount money" style="text-align:left">\$600<\/div>/);
  // Removing the stay asks about its expense
  await tap('fStayOpen', { id: stay.id });
  await tap('fStayRemove');
  assert.equal(st.feastStays.length, 1);
  assert.match(view.stayEditHtml(feast.feastIo), /Also remove the \$400 Lodging expense\?/);
  await tap('fStayRemoveBoth');
  assert.deepEqual([st.feastStays.length, st.titheExp.length], [0, 1]);
});

test('a helper phone that’s only looking sees Feast money but can’t log anything', () => {
  reset({ helper: true });
  const html = view.feastMoneyHtml(feast.feastIo);
  assert.doesNotMatch(html, /Log Feast expense/);
  assert.match(html, /Second tithe/);
  assert.ok(feast.section.edits.includes('fmSave') && feast.section.edits.includes('feastLog'));
});

test('Offering: from a service on a holy day, which day is picked; from the categories, it asks', async () => {
  reset();
  const y = fc.feastYearNow(ui.today()), f = fc.feastDays(y);
  const svc = (date) => ({ id: `svc-${date}-1`, date, slot: 1, time: '10:00', base: '10:00', status: '', speaker: null, speakerText: '', note: '', back: 'feastDay', ui: { spText: '', feel: { mood: 0, symptoms: [] } } });
  st.fSvc = svc(f.days[2]);
  assert.doesNotMatch(view.svcHtml(feast.feastIo), /Offering/);
  st.fSvc = svc(f.end);
  assert.match(view.svcHtml(feast.feastIo), /data-hd="lgd"[^>]*>.*Offering<\/button>/);
  await tap('feastLog', { y: String(y), d: f.end, hd: 'lgd', back: 'feastSvc' });
  assert.match(view.feastLogHtml(feast.feastIo), /Step 1 of 3 · Offering · Last Great Day/);
  for (const k of ['5', '0']) await tap('fmPad', { k });
  await tap('fmNext'); await tap('fmPaid', { v: 'card' });
  assert.equal(st.fLog.step, 'save'); // no place to pick
  await tap('fmSave');
  assert.deepEqual([st.titheExp[0].data.catId, st.titheExp[0].data.hd, st.screen], ['offering', 'lgd', 'feastSvc']);
  assert.match(view.feastMoneyHtml(feast.feastIo), /Offering · Last Great Day · Card/);
  // Picked by hand: nothing saves until she says which.
  await tap('feastLog'); await tap('fmPad', { k: '9' }); await tap('fmNext'); await tap('fmPaid', { v: 'own' }); await tap('fmNone');
  assert.notEqual(st.fLog.catId, 'offering'); // the last Offering isn't picked again by itself
  await tap('fmCat', { v: 'offering' });
  assert.match(view.feastLogHtml(feast.feastIo), /Offering for/);
  await tap('fmSave');
  assert.match(st.fLog.msg, /First holy day or Last Great Day/);
  await tap('fmHd', { v: 'first' }); await tap('fmSave');
  assert.equal(st.titheExp[1].data.hd, 'first');
});

test('more than her second tithe: the extra is her own money, in the new words; over budget in red', async () => {
  reset({ plans: { [tithes.titheYearOf(ui.today()).year]: tithes.setTotal(tithes.emptyPlan(tithes.titheYearOf(ui.today()).year), 500).plan } });
  await tap('feastLog');
  for (const k of ['1', '0', '4', '0']) await tap('fmPad', { k });
  let html = view.feastLogHtml(feast.feastIo);
  assert.match(html, /\$40 of this will be from your own money\./); assert.doesNotMatch(html, /more than your second tithe/);
  await tap('fmNext'); await tap('fmPaid', { v: 'card' }); await tap('fmNone'); await tap('fmCat', { v: tithes.UNCAT }); await tap('fmSave');
  assert.equal(st.titheExp[0].data.over, 40);
  assert.equal(st.undo.text, 'Expense saved. $40 from your own money.');
  html = view.feastMoneyHtml(feast.feastIo);
  assert.match(html, /Over budget by \$500/); assert.doesNotMatch(html, /% used/);
});

test('the Feast budget page: the slider and boxes, a category by percentage or dollars, removing one', async () => {
  const T = await import('../public/js/screens/tithes.js'), act = (a, d = {}) => T.section.act(a, { dataset: d });
  const input = (d, value) => T.budgetTyped({ target: { dataset: d, value, style: { setProperty() {} } } });
  const y = tithes.titheYearOf(ui.today()).year;
  reset(); globalThis.confirm = () => true;
  assert.equal(input({ budbox: 'total' }, '2,000'), true);
  T.budgetPicked({ target: { dataset: { budbox: 'total' } } });
  // The save starts by itself when she leaves the box: waited for, up to 5 seconds.
  const savedTotal = async () => (await storeM.get('holy-plan-' + y))?.data.feast?.total;
  for (const until = Date.now() + 5000; await savedTotal() !== 2000 && Date.now() < until;) await new Promise((r) => setTimeout(r, 5));
  assert.equal(await savedTotal(), 2000);
  await act('tCatOpen', { c: '' });
  st.tcat.name = 'Souvenirs';
  input({ budbox: 'pct' }, '10');
  assert.match(T.catEditHtml(), /value="200"[\s\S]*Uncategorized: \$1,800/);
  await act('tCatBy', { v: 'amt' });
  assert.deepEqual([st.tcat.by, st.tcat.v], ['amt', 200]);
  input({ budbox: 'amt' }, '2300');
  assert.match(T.catEditHtml(), /\$300 over your Feast budget/);
  await act('tCatSave');
  assert.match(T.feastPlanHtml(), /Your categories are \$300 over your Feast budget/);
  // Removing it moves its expenses to Uncategorized; Undo puts them back.
  const id = st.plans[y].feast.cats.find((c) => c.name === 'Souvenirs').id;
  await feast.feastIo.addTitheExpense({ date: ui.today(), holyDayId: `${y}-tabernacles`, catId: id, amount: 30 });
  await act('tCatOpen', { c: id }); await act('tCatRemove');
  assert.equal(st.titheExp[0].data.catId, tithes.UNCAT);
  await st.undo.fn();
  assert.equal(st.titheExp[0].data.catId, id);
});
