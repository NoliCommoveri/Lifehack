// Car, session C1 (docs/CAR-AND-PURCHASES-PLAN.md): the plain rules in core/car.js, and the
// screens drawn and tapped with the real section file and store (screens/car.js + carview.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';
import * as cc from '../public/js/core/car.js';
import { spendingByEvent } from '../public/js/core/expenses.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], querySelector: () => null, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
let confirmed = true;
globalThis.confirm = () => confirmed;

const rec = (id, data) => ({ id, data });

// ---------- core/car.js ----------
test('cleanCar: only a name is needed; plate and VIN in capitals; a bad year or price says so', () => {
  assert.equal(cc.cleanCar({ name: ' ' }, '2026-12-04').error, 'Give the car a name, like My Corolla.');
  const { car } = cc.cleanCar({ ...cc.emptyCar(), name: ' My  Corolla ', plate: 'tnx 4821', vin: '2t1 burhe5kc123456', price: '$18,500', year: '2019' }, '2026-12-04');
  assert.equal(car.name, 'My Corolla');
  assert.equal(car.plate, 'TNX 4821');
  assert.equal(car.vin, '2T1BURHE5KC123456');
  assert.equal(car.price, 18500);
  assert.match(cc.cleanCar({ name: 'x', year: '1820' }, '2026-12-04').error, /year/);
  assert.match(cc.cleanCar({ name: 'x', price: 'abc' }, '2026-12-04').error, /price/);
  assert.match(cc.cleanCar({ name: 'x', bought: '2027-01-01' }, '2026-12-04').error, /bought/);
  assert.equal(cc.carLine(car), '2019');
});

test('cleanService: what, a day not after today, miles and cost optional; no cost means no envelope', () => {
  const T = '2026-12-04';
  assert.match(cc.cleanService({ car: 'c', what: [], on: T }, T).error, /what was done/);
  assert.match(cc.cleanService({ car: 'c', what: ['Oil change'], on: '2026-12-05' }, T).error, /today or a day before/);
  assert.match(cc.cleanService({ car: 'c', what: ['Oil change'], on: T, miles: '82.5' }, T).error, /whole number/);
  const { service } = cc.cleanService({ car: 'c', what: ['Oil change', 'Oil change'], on: '2026-11-30', miles: '82,410', cost: '$49.99', env: 'e1', where: { text: ' Jiffy Lube ' } }, T);
  assert.deepEqual(service.what, ['Oil change']);
  assert.equal(service.miles, 82410);
  assert.equal(service.cost, 49.99);
  assert.equal(service.env, 'e1');
  assert.deepEqual(service.where, { text: 'Jiffy Lube' });
  const free = cc.cleanService({ car: 'c', what: ['Car wash'], on: T, cost: '', env: 'e1' }, T).service;
  assert.equal(free.cost, null);
  assert.equal(free.env, '', 'no cost, nothing comes out of an envelope');
});

test('Reminders by date: due from the last time it was logged, the remind-me day, Not now', () => {
  const services = [rec('s1', { car: 'c', what: ['Oil change'], on: '2026-06-08' }), rec('s2', { car: 'c', what: ['Oil change'], on: '2025-12-05' }), rec('s3', { car: 'other', what: ['Oil change'], on: '2026-11-01' })];
  const rem = { car: 'c', what: 'Oil change', months: 6, from: '2025-12-05', notice: 7, push: true, snoozedTo: '', stopped: false };
  assert.equal(cc.lastDone(rem, services), '2026-06-08');
  assert.equal(cc.dueOn(rem, services), '2026-12-08');
  // Counting from a day after the last one logged: that day.
  assert.equal(cc.dueOn({ ...rem, from: '2026-07-01' }, services), '2027-01-01');
  const list = cc.remindersOf([rec('r1', rem), rec('r2', { ...rem, stopped: true })], services, '2026-12-04');
  assert.equal(list.length, 1, 'stopped ones are gone');
  assert.equal(list[0].days, 4);
  assert.equal(cc.dueText(list[0]), 'Due 12/08/2026 · in 4 days');
  assert.equal(cc.needsHer(list, '2026-11-30').length, 0, 'not before its remind-me day');
  assert.equal(cc.needsHer(list, '2026-12-01').length, 1);
  const snoozed = cc.remindersOf([rec('r1', { ...rem, snoozedTo: '2026-12-11' })], services, '2026-12-04');
  assert.equal(cc.needsHer(snoozed, '2026-12-04').length, 0, 'Not now: a week');
  assert.equal(cc.needsHer(snoozed, '2026-12-11').length, 1);
  assert.equal(cc.dueText({ due: '2026-12-01', days: -3 }), 'Was due 12/01/2026');
  assert.equal(cc.dueOnDay(list, '2026-12-08').length, 1);
});

test('Phone reminders say only "Something for your car is coming up", on the remind-me day at 9 am', () => {
  const services = [rec('s1', { car: 'c', what: ['Oil change'], on: '2026-06-08' })];
  const list = cc.remindersOf([rec('r1', { car: 'c', what: 'Oil change', months: 6, from: '2026-01-01', notice: 7, push: true })], services, '2026-11-20');
  const out = cc.carReminderPushes(list, [rec('c', { name: 'My Corolla', gone: '' })], '2026-11-20', 'America/New_York', Date.UTC(2026, 10, 20));
  assert.equal(out.length, 1);
  assert.equal(out[0].text, 'Something for your car is coming up');
  assert.equal(new Date(out[0].at).toISOString(), '2026-12-01T14:00:00.000Z');
  assert.doesNotMatch(JSON.stringify(out), /Oil|Corolla/);
  assert.equal(cc.carReminderPushes(list, [rec('c', { name: 'x', gone: '2026-11-01' })], '2026-11-20', 'America/New_York', 0).length, 0, 'not for a car she sold');
  const off = cc.remindersOf([rec('r1', { car: 'c', what: 'Oil change', months: 6, from: '2026-01-01', notice: 7, push: false })], services, '2026-11-20');
  assert.equal(cc.carReminderPushes(off, [rec('c', { name: 'x', gone: '' })], '2026-11-20', 'America/New_York', 0).length, 0, 'phone reminder off');
});

test('A cost is an expense, shown under the car in Money → Spending', () => {
  const s = { car: 'c', what: ['Oil change', 'Tire rotation'], on: '2026-06-08', cost: 64.98, env: 'e1', note: '', file: null };
  const x = cc.serviceExpense('s1', s, 'My Corolla');
  assert.deepEqual({ ...x }, { carId: 'c', carService: 's1', date: '2026-06-08', title: 'My Corolla · Oil change, Tire rotation', kind: 'Car', amount: 64.98, note: '', file: null, env: 'e1' });
  assert.equal(cc.serviceExpense('s2', { ...s, cost: null }, 'x'), null);
  const groups = spendingByEvent([rec(cc.carExpenseId('s1'), x), rec('e9', { eventId: 'ev1', date: '2026-06-01', title: 'Dr. Patel', kind: 'Copay', amount: 25 })], [], { carName: () => 'My Corolla' });
  const car = groups.find((g) => g.key === 'car:c');
  assert.equal(car.title, 'My Corolla');
  assert.equal(car.items[0].kind, 'Oil change, Tire rotation');
  assert.ok(groups.some((g) => g.key === 'ev:ev1'), 'calendar expenses are as they were');
  assert.equal(cc.spentIn([rec('a', x), rec('b', { ...x, date: '2025-03-01' })], 'c', '2026'), 64.98);
});

test('Bills for the car: car-sounding ones first; Paid, Due or Was due', () => {
  assert.deepEqual(cc.billsForPicking([{ name: 'Electric' }, { name: 'Tag renewal' }, { name: 'Car insurance' }, { name: 'Water' }]).map((b) => b.name), ['Car insurance', 'Tag renewal', 'Electric', 'Water']);
  assert.equal(cc.billState({ nextDue: '2027-02-14', paidOn: '' }, '2026-12-04').text, 'Due 02/14/2027');
  assert.equal(cc.billState({ nextDue: '2027-02-14', paidOn: '2026-11-20' }, '2026-12-04').text, 'Paid 11/20 · next due 02/14/2027');
  assert.equal(cc.billState({ nextDue: '2026-12-01', paidOn: '' }, '2026-12-04').late, true);
});

// ---------- the screens, with the real store ----------
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const car = await import('../public/js/screens/car.js');
const view = await import('../public/js/screens/carview.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));
st.settings = { home: { timeZone: 'America/New_York' } }; // today() in her time zone, as reset() sets it
const T = today();
const tap = (act, data = {}) => car.section.taps[act]({ dataset: data });
const io = car.carIo;
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'car', helper: false, editing: false, firstRun: false, synced: false, settings: { home: { timeZone: 'America/New_York' } }, cars: [], carService: [], carRems: [], expenses: [], cash: [], cashMoves: [], bills: [], cards: [], contacts: [{ id: 'v1', data: { name: 'Jiffy Lube', kind: 'vendor' } }, { id: 'd1', data: { name: 'Dr. Patel', kind: 'doctor' } }], ...patch });
}

test('No car yet: Add your car; the form starts small, More details opens the rest', async () => {
  reset();
  assert.match(view.carPageHtml(io, view.carCx(io)), /data-act="carNew"[\s\S]*Add your car/);
  await tap('carNew');
  assert.equal(st.screen, 'carEdit');
  let h = view.carEditHtml(io);
  assert.doesNotMatch(h, /data-carf="vin"/);
  await tap('carMore');
  h = view.carEditHtml(io);
  assert.match(h, /License plate[\s\S]*VIN[\s\S]*Tire size[\s\S]*Oil[\s\S]*Insurance \(optional\)/);
  await tap('carSave');
  assert.equal(st.carMsg, 'Give the car a name, like My Corolla.');
  Object.assign(st.carForm, { name: 'My Corolla', year: '2019', make: 'Toyota', model: 'Corolla', plate: 'tnx4821' });
  await tap('carSave');
  assert.equal(st.screen, 'car');
  assert.equal(st.cars.length, 1);
  assert.equal((await storeM.all('cars'))[0].data.plate, 'TNX4821', 'saved on the phone');
  h = view.carPageHtml(io, view.carCx(io));
  assert.match(h, /My Corolla[\s\S]*2019 Toyota Corolla[\s\S]*Log service[\s\S]*Coming up[\s\S]*Add a reminder[\s\S]*class="tiles moneytiles"[\s\S]*Service history[\s\S]*About this car[\s\S]*Bills[\s\S]*Expenses/, 'Coming up full width, then four tiles (Jen, Nov 30)');
});

test('Log service: the cost is an expense out of the envelope; Remind me next time; Change and Remove', async () => {
  reset({ cash: [{ id: 'e1', data: { name: 'Car fund', amount: 100 } }] });
  const id = await io.save('cars', null, cc.cleanCar({ name: 'My Corolla' }, T).car);
  await tap('svcNew', { car: id });
  assert.equal(st.screen, 'carSvc');
  let h = view.svcEditHtml(io);
  assert.match(h, /What was done\?[\s\S]*Oil change[\s\S]*Done on[\s\S]*Miles \(optional\)[\s\S]*Where\? \(optional\)[\s\S]*<select class="input" data-svcsel="where"[^>]*><option value="">Pick a shop<\/option><option value="v1">Jiffy Lube<\/option><option value="\+">Type a shop…<\/option><\/select>[\s\S]*Paid with[\s\S]*Card or bank[\s\S]*Cash envelope[\s\S]*Car fund[\s\S]*What it cost[\s\S]*Add a receipt photo/);
  assert.ok(h.includes(`<span class="label">Done on</span><input class="input" type="date" data-svcf="on" value="${T}" max="${T}"><span class="muted small">Today unless you change it, for one done earlier.</span>`), 'the usual day box: today unless she changes it (Jen)');
  assert.doesNotMatch(h, /Yesterday/);
  assert.doesNotMatch(h, /Dr\. Patel/, 'only Business contacts');
  await tap('svcSave');
  assert.match(st.carMsg, /what was done/);
  // What was done? and Where? are dropdowns, not rows of chips (Jen, Dec 1).
  assert.doesNotMatch(h, /data-act="svcShop"|data-act="svcWhat"|data-svcf="own"|data-svcf="whereText"/, 'no chips and no boxes until asked for');
  const pick = (svcsel, value) => view.carInput({ target: { dataset: { svcsel }, value } }, io);
  pick('what', 'Oil change'); pick('what', 'Tire rotation');
  assert.deepEqual(st.svcForm.what, ['Oil change', 'Tire rotation']);
  h = view.svcEditHtml(io);
  assert.match(h, /<option value="">Add another<\/option>/);
  assert.doesNotMatch(h, /<option value="Oil change">/, 'a picked one leaves the list');
  assert.match(h, /data-act="svcWhat" data-v="Tire rotation" aria-pressed="true" aria-label="Take off Tire rotation">Tire rotation ✕/);
  await tap('svcWhat', { v: 'Tire rotation' });
  assert.deepEqual(st.svcForm.what, ['Oil change']);
  pick('what', '+'); assert.match(view.svcEditHtml(io), /data-svcf="own"/, 'Something else… opens its box');
  pick('where', 'v1'); assert.deepEqual(st.svcForm.where, { contactId: 'v1' });
  assert.match(view.svcEditHtml(io), /<option value="v1" selected>Jiffy Lube/);
  // Paid with one of her bank's accounts: Which of these was it? fills in what it cost (Jen, Dec 1).
  const at = (n) => Date.parse(T + 'T17:00:00Z') - n * 864e5;
  st.bankSnap = { v: 1, accounts: [{ id: 'dc', name: 'Discover It 4417', org: 'Discover', balance: -500, tx: [{ id: 't1', amount: -64.98, desc: 'JIFFY LUBE #2214 OOLTEWAH TN', posted: at(2) }, { id: 't2', amount: -18.75, desc: 'CRACKER BARREL', posted: at(2) }, { id: 't3', amount: -40, desc: 'VALVOLINE', posted: at(30) }] }] };
  h = view.svcEditHtml(io);
  assert.match(h, /<optgroup label="Card or bank"><option value="a:dc">Discover It ••4417<\/option><option value="other">An account that’s not listed<\/option><\/optgroup><optgroup label="Cash envelope"><option value="e:e1">Car fund/);
  assert.doesNotMatch(h, /Which of these/);
  pick('pay', 'a:dc');
  h = view.svcEditHtml(io);
  assert.match(h, /Which of these was it\?[\s\S]*data-act="svcTx" data-k="dc\|t1">[^<]*Jiffy Lube[^<]*\$64\.98<\/button><button class="btn2" data-act="svcTx" data-k="">None of these/);
  assert.doesNotMatch(h, /CRACKER|VALVOLINE/, 'only car charges near the day');
  await tap('svcTx', { k: 'dc|t1' });
  assert.equal(st.svcForm.cost, '64.98'); assert.equal(st.svcForm.paidWith, 'Discover It ••4417');
  assert.doesNotMatch(view.svcEditHtml(io), /Which of these/);
  pick('pay', 'other'); assert.equal(st.svcForm.paidWith, ''); assert.equal(st.svcForm.cost, '64.98');
  Object.assign(st.svcForm, { cost: '' }); st.bankSnap = null;
  pick('pay', '');
  pick('where', '+'); assert.equal(st.svcForm.where, null);
  assert.match(view.svcEditHtml(io), /<option value="\+" selected>Type a shop…<\/option>[\s\S]*data-svcf="whereText"/, 'Type a shop… opens its box');
  Object.assign(st.svcForm, { miles: '82410', cost: '49.99', whereText: 'Lee Hwy Auto', keepShop: true });
  await tap('svcEnv', { e: 'e1' });
  await tap('svcSave');
  assert.equal(st.carService.length, 1);
  const s = st.carService[0];
  assert.equal(s.data.cost, 49.99);
  const shop = st.contacts.find((c) => c.data.name === 'Lee Hwy Auto');
  assert.equal(shop.data.kind, 'vendor', 'Also add to my contacts: a Business contact');
  assert.deepEqual(s.data.where, { contactId: shop.id });
  const exp = st.expenses.find((r) => r.id === cc.carExpenseId(s.id));
  assert.equal(exp.data.kind, 'Car');
  assert.equal(exp.data.env, 'e1');
  const line = st.cashMoves.find((m) => m.data.from?.expense === exp.id);
  assert.equal(line.data.amount, -49.99, 'out of the envelope');
  // Expenses: this year's total and each cost, opening its service.
  await tap('carSpent');
  assert.equal(st.screen, 'carSpent');
  assert.match(view.carSpentHtml(io, view.carCx(io)), /This year[\s\S]*\$49\.99[\s\S]*data-act="svcOpen" data-id="[^"]+"[\s\S]*Oil change[\s\S]*Car fund/);
  st.screen = 'car';
  // Remind you about the next oil change?
  assert.deepEqual(st.carAsk.whats, ['Oil change']);
  assert.match(view.carPageHtml(io, view.carCx(io)), /Remind you about the next oil change\?/);
  await tap('carAskYes', { m: '6' });
  assert.equal(st.carRems.length, 1);
  assert.equal(st.carAsk, null);
  const due = cc.dueOn(st.carRems[0].data, st.carService);
  assert.match(view.carPageHtml(io, view.carCx(io)), new RegExp(`Oil change[\\s\\S]*Due ${due.slice(5, 7)}/${due.slice(8)}/${due.slice(0, 4)}`));
  // Change: the cost and envelope line are replaced, never doubled.
  await tap('svcOpen', { id: s.id });
  assert.match(view.svcEditHtml(io), /It comes out of Car fund: \$100 now/, 'what it took counts as back in it');
  st.svcForm.cost = '60';
  await tap('svcSave');
  assert.equal(st.expenses.filter((r) => r.data.carId).length, 1);
  assert.deepEqual(st.cashMoves.filter((m) => m.data.from?.expense === exp.id).map((m) => m.data.amount), [-60]);
  // Remove: the expense and its envelope line go too; Undo puts them back.
  await tap('svcOpen', { id: s.id });
  await tap('svcRemove');
  assert.equal(st.carService.length, 0);
  assert.equal(st.expenses.length, 0);
  assert.equal(st.cashMoves.filter((m) => m.data.from?.expense).length, 0);
  await st.undo.fn();
  assert.equal(st.carService.length, 1);
  assert.equal(st.expenses.length, 1);
  assert.equal(st.cashMoves.filter((m) => m.data.from?.expense).length, 1);
});

test('Reminders: on Today from the remind-me day with Done and Not now; on the calendar on the day', async () => {
  reset();
  const id = await io.save('cars', null, cc.cleanCar({ name: 'My Corolla' }, T).car);
  const from = (() => { const d = new Date(T + 'T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 6); d.setUTCDate(d.getUTCDate() + 3); return d.toISOString().slice(0, 10); })();
  await tap('remNew', { car: id });
  assert.equal(st.screen, 'carRemEdit');
  assert.match(view.remEditHtml(io), /Remind me about[\s\S]*How often\?[\s\S]*Count from[\s\S]*Remind me[\s\S]*On my phone too/);
  await tap('remSave');
  assert.match(st.carMsg, /Pick what to be reminded about/);
  await tap('remWhat', { v: 'Oil change' });
  st.remForm.from = from;
  await tap('remSave');
  const r = st.carRems[0];
  const x = cc.remindersOf(st.carRems, st.carService, T)[0];
  assert.ok(x.days >= 0 && x.days <= 7, 'due within the week');
  assert.match(car.carToday(), /Oil change[\s\S]*data-act="carRemDone"[\s\S]*data-act="carSnooze"/);
  assert.equal(car.carCountOn(x.due), 1);
  assert.match(car.carRowsOn(x.due).join(''), /Oil change due[\s\S]*My Corolla/);
  assert.match(car.carTile(), /^Oil change (today|tomorrow|in \d days)$/);
  // Not now: gone from Today for a week, still on the calendar.
  await tap('carSnooze', { id: r.id });
  assert.equal(car.carToday(), '');
  assert.equal(car.carCountOn(x.due), 1);
  // Done opens Log service with it picked; logging it moves the next due date.
  await tap('carRemDone', { id: r.id });
  assert.equal(st.screen, 'carSvc');
  assert.deepEqual(st.svcForm.what, ['Oil change']);
  await tap('svcSave');
  assert.equal(cc.dueOn(st.carRems[0].data, st.carService) > x.due, true);
  assert.equal(st.carAsk, null, 'it already has a reminder: not asked again');
  // Stop reminding me.
  await tap('remStop', { id: r.id });
  assert.equal(car.carCountOn(cc.dueOn(st.carRems[0].data, st.carService)), 0);
  assert.equal(st.carRems[0].data.stopped, true);
});

test('Bills for the car: tick her bills; + Car insurance opens the bill form and comes back ticked', async () => {
  // Due dates from today, so the test doesn't start failing once a fixed date has passed (found Dec 1).
  const ahead = (n) => { const d = new Date(T + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const geicoDue = ahead(72), shown = `${geicoDue.slice(5, 7)}/${geicoDue.slice(8, 10)}/${geicoDue.slice(0, 4)}`;
  reset({ bills: [{ id: 'b1', data: { name: 'Electric', amount: 118, nextDue: ahead(3), payments: [] } }, { id: 'b2', data: { name: 'Geico', amount: 412, nextDue: geicoDue, payments: [] } }] });
  const id = await io.save('cars', null, cc.cleanCar({ name: 'My Corolla' }, T).car);
  st.carId = id;
  let h = view.carBillsHtml(io, view.carCx(io));
  assert.ok(h.indexOf('Geico') < h.indexOf('Electric'), 'car-sounding first');
  await tap('carBillTick', { id: 'b2' });
  assert.deepEqual(st.cars[0].data.billIds, ['b2']);
  assert.match(view.carPageHtml(io, view.carCx(io)), /Bills<\/span><span class="small">Geico/);
  assert.match(view.carBillsHtml(io, view.carCx(io)), new RegExp(`Bills for My Corolla[\\s\\S]*Geico · <span class="money">\\$412</span>[\\s\\S]*Due ${shown.replace(/\//g, '\\/')}[\\s\\S]*Which bills go with this car\\?`));
  await tap('carBillNew', { n: 'Car insurance' });
  assert.equal(st.screen, 'billEdit');
  assert.equal(st.bdraft.name, 'Car insurance');
  assert.equal(st.bdraft.back, 'car');
  await car.billForCar(id, 'b9');
  assert.deepEqual(st.cars[0].data.billIds, ['b2', 'b9']);
  // Money's Save calls it (screens/money.js).
  assert.match(readFileSync(new URL('../public/js/screens/money.js', import.meta.url), 'utf8'), /if \(m\.forCar && !m\.id\) await billForCar\(m\.forCar, id\)/);
});

test('Sold or gone keeps its history under Past cars; Remove asks first and takes its services with it', async () => {
  reset();
  const id = await io.save('cars', null, cc.cleanCar({ name: 'Old Buick' }, T).car);
  st.carId = id;
  await io.save('car_service', null, cc.cleanService({ car: id, what: ['Oil change'], on: T, cost: '30' }, T).service);
  await io.save('car_reminders', null, cc.cleanReminder({ car: id, what: 'Oil change', months: 6, from: T }).reminder);
  await tap('carGone');
  assert.equal(st.cars[0].data.gone, T);
  assert.match(view.carPageHtml(io, view.carCx(io)), /Sold or gone/);
  assert.equal(car.carToday(), '', 'no reminders for a car she sold');
  assert.equal(car.carCountOn(cc.remindersOf(st.carRems, st.carService, T)[0].due), 0);
  confirmed = false;
  await tap('carRemove');
  assert.equal(st.cars.length, 1, 'she said no');
  confirmed = true;
  await tap('carRemove');
  assert.equal(st.cars.length, 0);
  assert.equal(st.carService.length, 0);
  assert.equal(st.carRems.length, 0);
  await st.undo.fn();
  assert.equal(st.cars.length, 1);
  assert.equal(st.carService.length, 1);
  assert.equal(st.carRems.length, 1);
});

test('Add → Car service, More → Car, Today, the calendar, Spending and the phone reminders use it', () => {
  const src = (f) => readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
  assert.match(src('core/addflow.js'), /name: 'Car service'.*act: 'carAddService'/);
  assert.match(src('screens/settings.js'), /data-to="car"[\s\S]*Car/);
  assert.match(src('screens/settings.js'), /\.\.\.carPushes\(tz\)/);
  assert.match(src('screens/today.js'), /\$\{carToday\(\)\}/);
  assert.match(src('screens/calendar.js'), /carRowsOn\(sel\)/);
  assert.match(src('screens/records.js'), /carName: carNameOf/);
  // The prototype draws the same screens (CLAUDE.md rule 3).
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  for (const name of ['carPageHtml', 'carSpentHtml', 'carAboutHtml', 'carEditHtml', 'carHistoryHtml', 'svcEditHtml', 'carRemHtml', 'remEditHtml', 'carBillsHtml', 'carTodayHtml', 'carEvRowHtml', 'carAct', 'carInput']) assert.match(proto, new RegExp(`\\b${name}\\(`), name);
  assert.match(readFileSync(new URL('../public/prototype/build.mjs', import.meta.url), 'utf8'), /'js\/screens\/carview\.js'/);
});
