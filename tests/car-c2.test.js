// Car and big purchases, session C2 (docs/CAR-AND-PURCHASES-PLAN.md): shop appointments from a car
// reminder (Booked, Did it happen? → Log service filled in), and Big purchases (the plain rules in
// core/purchases.js, and the screens tapped with the real section files and store).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';
import * as cc from '../public/js/core/car.js';
import * as pc from '../public/js/core/purchases.js';
import { spendingByEvent } from '../public/js/core/expenses.js';
import { move } from '../public/js/core/events.js';
import { merge3 } from '../public/js/core/merge.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], querySelector: () => null, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {}, remove() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
globalThis.confirm = () => true;
const rec = (id, data) => ({ id, data });
const D = '2026-12-04';

// ---------- core: Booked ----------
test('Booked: an appointment pointing at the reminder, not done or cancelled; it stays off Today, the calendar and the phone', () => {
  const services = [rec('s1', { car: 'c', what: ['Oil change'], on: '2026-06-08' })];
  const rems = [rec('r1', { car: 'c', what: 'Oil change', months: 6, from: '2026-06-08', notice: 7, push: true, snoozedTo: '', stopped: false })];
  const appt = { id: 'e1', date: '2026-12-08', time: '09:00', status: 'planned', car: 'c', carReminder: 'r1' };
  let list = cc.remindersOf(rems, services, D, null, [appt]);
  assert.equal(list[0].booked.id, 'e1');
  assert.equal(cc.bookedText(list[0].booked), 'Booked: Tue 12/08 at 9:00 am');
  assert.equal(cc.needsHer(list, D).length, 0, 'not on Today while booked');
  assert.equal(cc.dueOnDay(list, '2026-12-08').length, 0, 'the appointment shows on the calendar instead');
  assert.equal(cc.carReminderPushes(list, [rec('c', { gone: '' })], '2026-11-25', 'America/New_York', 0).length, 0, 'no phone reminder of its own');
  // Cancelled or done without a service: due again.
  for (const status of ['cancelled', 'done']) {
    list = cc.remindersOf(rems, services, D, null, [{ ...appt, status }]);
    assert.equal(list[0].booked, null);
    assert.equal(cc.needsHer(list, D).length, 1);
  }
  assert.equal(cc.apptDay('2026-12-08', D), '2026-12-08');
  assert.equal(cc.apptDay('2026-11-01', D), D, 'past due: today');
  // A moved occurrence of a repeating appointment keeps the car.
  const { created } = move({ kind: 'appointment', title: 'Oil change', date: '2026-12-08', repeat: { freq: 'monthly', interval: 6 }, car: 'c', carReminder: 'r1' }, '2026-12-08', '2026-12-10', '10:00', 'n1');
  assert.equal(created.carReminder, 'r1');
});

test('A service logged from an appointment keeps it, and its cost shows on that day too, counted once', () => {
  const { service } = cc.cleanService({ car: 'c', what: ['Oil change'], on: D, cost: '49.99', apptId: 'e1' }, D);
  assert.equal(service.apptId, 'e1');
  const x = cc.serviceExpense('s1', service, 'My Corolla');
  assert.equal(x.eventId, 'e1');
  const groups = spendingByEvent([rec(cc.carExpenseId('s1'), x)], [], { carName: () => 'My Corolla' });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].title, 'My Corolla');
});

// ---------- core: big purchases ----------
test('cleanPurchase: only what it is; a day not after today or just a year; plans and photos kept with ids', () => {
  assert.equal(pc.cleanPurchase({ what: ' ' }, D).error, 'Type what it is, like Fridge.');
  assert.match(pc.cleanPurchase({ what: 'TV', bought: '2026-12-05' }, D).error, /today or a day before/);
  assert.match(pc.cleanPurchase({ what: 'TV', price: 'abc' }, D).error, /price/);
  assert.match(pc.cleanPurchase({ what: 'TV', manual: { url: 'manual' } }, D).error, /https/);
  const { purchase } = pc.cleanPurchase({ ...pc.emptyPurchase(), what: ' Fridge ', boughtYear: '2019', price: '$1,299', env: 'e1', warranty: { months: 12 },
    plans: [{ company: 'Allstate', ends: '2028-03-14', cost: '179' }, { company: '', number: '', phone: '', ends: '', cost: '' }], photos: [{ id: 'f1', kind: 'photo', what: 'label' }] }, D);
  assert.equal(purchase.what, 'Fridge');
  assert.equal(purchase.boughtYear, '2019');
  assert.equal(purchase.price, 1299);
  assert.equal(purchase.env, 'e1');
  assert.equal(purchase.plans.length, 1, 'an empty plan is dropped');
  assert.ok(purchase.plans[0].id, 'each plan has an id, so two phones merge them');
  assert.equal(purchase.plans[0].cost, 179);
  assert.equal(pc.makerEnds(purchase), '', 'months need the day she bought it');
  assert.deepEqual(pc.coverage(purchase, D), { until: '2028-03-14', ended: false });
  assert.equal(pc.coverText(pc.coverage(purchase, D)), 'Covered until 03/14/2028');
});

test('Warranty ending: 30 days before, once each end date, never for gone ones; the phone says only "A warranty is ending soon"', () => {
  const dw = rec('p1', pc.cleanPurchase({ what: 'Dishwasher', bought: '2024-12-28', warranty: { months: 24 } }, D).purchase);
  assert.equal(pc.makerEnds(dw.data), '2026-12-28');
  let soon = pc.endingSoon([dw], D);
  assert.equal(soon.length, 1);
  assert.equal(soon[0].days, 24);
  assert.equal(pc.endingText(soon[0]), 'Your dishwasher’s warranty ends 12/28/2026.');
  assert.equal(pc.buyTileText([dw], D), 'Dishwasher warranty ends in 24 days');
  assert.equal(pc.endingSoon([rec('p1', { ...dw.data, told: ['2026-12-28'] })], D).length, 0, 'asked once');
  assert.equal(pc.endingSoon([rec('p1', { ...dw.data, gone: '2026-11-01' })], D).length, 0);
  assert.equal(pc.endingSoon([rec('p1', { ...dw.data, remind: false })], D).length, 0);
  const pushes = pc.warrantyPushes([dw], '2026-11-20', 'America/New_York', 0);
  assert.equal(pushes.length, 1);
  assert.equal(pushes[0].text, 'A warranty is ending soon');
  assert.equal(pushes[0].at, Date.parse('2026-11-28T14:00:00Z'), '9 am on the day, 30 days before');
});

test('The price is an expense only when bought in the last 60 days; a plan’s cost is added; Spending groups them', () => {
  const tv = pc.cleanPurchase({ what: 'TV', from: 'Best Buy', bought: '2026-11-20', price: '429.99', plans: [{ company: 'Geek Squad', cost: '50' }], env: 'e1' }, D).purchase;
  const x = pc.purchaseExpense('p1', tv, D);
  assert.equal(x.amount, 479.99);
  assert.equal(x.kind, 'Big purchase');
  assert.equal(x.env, 'e1');
  assert.equal(x.title, 'TV · Best Buy');
  const old = pc.cleanPurchase({ what: 'Fridge', bought: '2025-03-14', price: '1299' }, D).purchase;
  assert.equal(pc.purchaseExpense('p2', old, D), null, 'older things are records only');
  assert.ok(pc.purchaseExpense('p1', tv, '2027-06-01', true), 'changed later, it keeps the one it had');
  assert.equal(pc.purchaseExpense('p3', pc.cleanPurchase({ what: 'Couch', boughtYear: '2026', price: '900' }, D).purchase, D), null);
  const g = spendingByEvent([rec('buyx-p1', x), rec('x2', { eventId: 'e', date: D, title: 'Dr. Patel', kind: 'Copay', amount: 20 })]);
  assert.deepEqual(g.map((y) => y.title).sort(), ['Big purchases', 'Dr. Patel']);
});

test('Search, Kind groups, stores she used, and photos from two phones both kept', () => {
  const list = [
    rec('a', { what: 'Fridge', kind: 'Appliance', brand: 'Whirlpool', serial: 'K912', from: 'Lowe’s', bought: '2025-03-14', boughtYear: '', plans: [], gone: '' }),
    rec('b', { what: 'TV', kind: 'Electronics', brand: 'Samsung', from: 'Best Buy', bought: '2026-11-20', boughtYear: '', plans: [], gone: '' }),
    rec('c', { what: 'Lamp', kind: '', from: 'Lowe’s', bought: '', boughtYear: '2019', plans: [], gone: '' }),
    rec('d', { what: 'Old TV', kind: 'Electronics', from: '', bought: '', boughtYear: '', plans: [], gone: '2026-01-02' }),
  ];
  assert.deepEqual(pc.searchPurchases(list, 'k912').map((r) => r.id), ['a']);
  assert.deepEqual(pc.searchPurchases(list, 'lowe’s 2019').map((r) => r.id), ['c']);
  assert.deepEqual(pc.byKind(list).map((g) => [g.kind, g.list.map((r) => r.id)]), [['Appliance', ['a']], ['Electronics', ['b']], ['Other', ['c']]]);
  assert.deepEqual(pc.goneOnes(list).map((r) => r.id), ['d']);
  assert.deepEqual(pc.storesUsed(list), ['Best Buy', 'Lowe’s']);
  const base = { what: 'Fridge', photos: [] };
  const merged = merge3(base, { ...base, photos: [{ id: 'f1', what: 'item' }] }, { ...base, photos: [{ id: 'f2', what: 'receipt' }] });
  assert.deepEqual(merged.photos.map((x) => x.id).sort(), ['f1', 'f2']);
});

// ---------- the screens, with the real store ----------
const ui = await import('../public/js/screens/ui.js');
const { st, router } = ui;
const car = await import('../public/js/screens/car.js');
const buy = await import('../public/js/screens/purchases.js');
const bv = await import('../public/js/screens/buyview.js');
const cal = await import('../public/js/screens/calendar.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));
st.settings = { home: { timeZone: 'America/New_York' } };
const T = ui.today();
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'car', helper: false, editing: false, firstRun: false, synced: false, settings: { home: { timeZone: 'America/New_York' } }, cars: [], carService: [], carRems: [], events: [], purchases: [], expenses: [], cash: [], cashMoves: [], bills: [], cards: [], contacts: [{ id: 'v1', data: { name: 'Jiffy Lube', kind: 'vendor' } }], ...patch });
}
const carTap = (act, data = {}) => car.section.taps[act]({ dataset: data });
const buyTap = (act, data = {}) => buy.section.taps[act]({ dataset: data });

test('Make an appointment from a reminder: the form filled in, Booked, then Did it happen? opens Log service filled in', async () => {
  reset();
  const io = car.carIo;
  const carId = await io.save('cars', null, cc.cleanCar({ name: 'My Corolla' }, T).car);
  const from = T;
  await io.save('car_service', null, cc.cleanService({ car: carId, what: ['Oil change'], on: T, where: { contactId: 'v1' } }, T).service);
  const remId = await io.save('car_reminders', null, cc.cleanReminder({ car: carId, what: 'Oil change', months: 6, from }).reminder);
  st.remId = remId; st.screen = 'carRem';
  const view = await import('../public/js/screens/carview.js');
  assert.match(view.carRemHtml(io, view.carCx(io)), /data-act="carAppt"[\s\S]*Make an appointment/);
  await carTap('carAppt', { id: remId });
  assert.equal(st.screen, 'edit');
  assert.equal(st.draft.kind, 'appointment');
  assert.equal(st.draft.title, 'Oil change');
  assert.equal(st.draft.contactId, 'v1', 'the shop she used last');
  assert.equal(st.draft.remind, 120);
  assert.equal(st.draft.carReminder, remId);
  assert.match(cal.editHtml(), /For My Corolla · Oil change/);
  st.draft.time = '09:00';
  await cal.calendarAction('saveEvent', { dataset: {} });
  const ev = st.events[0];
  assert.equal(ev.data.car, carId);
  assert.equal(ev.data.carReminder, remId);
  assert.equal(st.carLinkAsk, null, 'made from a reminder: not asked');
  let cx = view.carCx(io);
  assert.equal(cx.list[0].booked.id, ev.id);
  assert.match(view.carPageHtml(io, cx), /Booked: /);
  assert.equal(car.carToday(), '', 'not on Today while booked');
  // It happened: done, and Log service opens with the car, the shop, the day and what was due.
  st.screen = 'today';
  await cal.calendarAction('occDone', { dataset: { id: ev.id, d: ev.data.date } });
  assert.equal(st.events[0].data.marks[ev.data.date], 'done');
  assert.equal(st.screen, 'carSvc');
  assert.deepEqual(st.svcForm.what, ['Oil change']);
  assert.deepEqual(st.svcForm.where, { contactId: 'v1' });
  assert.equal(st.svcForm.apptId, ev.id);
  assert.equal(st.offerNext, undefined, 'the reminder books the next one');
  st.svcForm.cost = '49.99';
  await carTap('svcSave');
  const svc = st.carService.find((r) => r.data.apptId === ev.id);
  assert.ok(svc);
  const x = st.expenses.find((r) => r.data.carService === svc.id);
  assert.equal(x.data.eventId, ev.id, 'the cost shows on the appointment too');
});

test('Is this for your car? once, after saving an appointment with one of her car shops', async () => {
  reset();
  const io = car.carIo;
  const carId = await io.save('cars', null, cc.cleanCar({ name: 'My Corolla' }, T).car);
  await io.save('car_service', null, cc.cleanService({ car: carId, what: ['Oil change'], on: T, where: { contactId: 'v1' } }, T).service);
  const remId = await io.save('car_reminders', null, cc.cleanReminder({ car: carId, what: 'Tire rotation', months: 12, from: T }).reminder);
  st.draft = { id: null, kind: 'appointment', title: 'Tires', date: T, time: '10:00', repeat: 'none', remind: 120, notes: '', contactId: 'v1' };
  await cal.calendarAction('saveEvent', { dataset: {} });
  assert.deepEqual(st.carLinkAsk, { id: st.events[0].id, car: carId });
  assert.match(car.carLinkAsk(), /Is this for My Corolla\?[\s\S]*data-act="carLinkPick" data-r="[^"]+">Tire rotation[\s\S]*No thanks/);
  await carTap('carLinkPick', { r: remId });
  assert.equal(st.carLinkAsk, null);
  assert.equal(st.events[0].data.carReminder, remId);
  // Not asked for a doctor.
  st.contacts.push({ id: 'd1', data: { name: 'Dr. Patel', kind: 'doctor' } });
  st.draft = { id: null, kind: 'appointment', title: 'Checkup', date: T, time: '10:00', repeat: 'none', remind: 120, notes: '', contactId: 'd1' };
  await cal.calendarAction('saveEvent', { dataset: {} });
  assert.equal(st.carLinkAsk, null);
});

test('Big purchases: add one small, More details, the price out of an envelope, Change, Gone and Remove', async () => {
  reset({ screen: 'buy', cash: [{ id: 'e1', data: { name: 'Fridge fund', amount: 1000 } }] });
  const io = buy.buyIo;
  assert.match(bv.buyListHtml(io), /Keep your fridge[\s\S]*data-act="buyNew"/);
  await buyTap('buyNew');
  assert.equal(st.screen, 'buyEdit');
  let h = bv.buyEditHtml(io);
  assert.match(h, /What is it\?[\s\S]*Bought on[\s\S]*I don’t remember[\s\S]*Serial number[\s\S]*More details/);
  assert.doesNotMatch(h, /Maker’s warranty/);
  await buyTap('buyMore');
  h = bv.buyEditHtml(io);
  assert.match(h, /Kind \(optional\)[\s\S]*Brand[\s\S]*From[\s\S]*Price[\s\S]*Paid with[\s\S]*Fridge fund[\s\S]*Maker’s warranty[\s\S]*Extended warranty[\s\S]*Photos[\s\S]*The manual[\s\S]*Tell me a month before/);
  Object.assign(st.buyForm, { what: 'Fridge', bought: T, from: 'Lowe’s', price: '849' });
  assert.ok(buy.buyTyped({ target: { dataset: { buysel: 'pay' }, value: 'e:e1' } }), 'Paid with is a dropdown (C3)');
  await buyTap('buyWarranty', { m: '12' });
  await buyTap('buySave');
  const r = st.purchases[0];
  assert.equal(st.screen, 'buyItem');
  assert.equal(r.data.env, 'e1');
  assert.deepEqual(r.data.warranty, { months: 12 });
  const x = st.expenses.find((e) => e.id === pc.buyExpenseId(r.id));
  assert.equal(x.data.amount, 849);
  assert.equal(st.cashMoves.filter((m) => m.data.from?.expense === x.id).reduce((t, m) => t + m.data.amount, 0), -849, 'out of the envelope');
  assert.match(bv.buyItemHtml(io), /Covered until[\s\S]*Change[\s\S]*Gone[\s\S]*Remove/);
  // Change the price: the expense follows.
  await buyTap('buyChange');
  st.buyForm.price = '899';
  await buyTap('buySave');
  assert.equal(st.expenses.find((e) => e.id === pc.buyExpenseId(r.id)).data.amount, 899);
  // Gone keeps it under Gone.
  await buyTap('buyGone');
  await buyTap('buyGoneHow', { v: 'Broke' });
  await buyTap('buyGoneSave');
  assert.equal(st.purchases[0].data.goneHow, 'Broke');
  assert.match(bv.buyListHtml(io), /Gone/);
  // Remove asks first and takes its expense and envelope line with it.
  st.buyId = r.id;
  await buyTap('buyRemove');
  assert.equal(st.purchases.length, 0);
  assert.equal(st.expenses.length, 0);
  assert.equal(st.cashMoves.filter((m) => m.data.from?.expense).length, 0);
});

test('Save and add another, I don’t remember, search, and the Today card asked once', async () => {
  reset({ screen: 'buy' });
  const io = buy.buyIo;
  await buyTap('buyNew');
  st.buyForm.what = 'Washer';
  await buyTap('buyNoDay');
  st.buyForm.boughtYear = '2019';
  await buyTap('buySaveMore');
  assert.equal(st.screen, 'buyEdit');
  assert.equal(st.buyForm.what, '', 'a fresh form for the next one');
  assert.equal(st.purchases[0].data.boughtYear, '2019');
  assert.equal(st.purchases[0].data.bought, '');
  assert.equal(st.expenses.length, 0, 'an old thing is a record only');
  await buyTap('buyCancel');
  // A warranty ending this month.
  const ends = new Date(Date.parse(T + 'T12:00:00Z') + 20 * 864e5).toISOString().slice(0, 10);
  await io.save(null, pc.cleanPurchase({ what: 'Dishwasher', warranty: { ends } }, T).purchase);
  assert.match(buy.buyToday(), /Your dishwasher’s warranty ends[\s\S]*data-act="buyTold"/);
  assert.match(buy.buyTileLine(), /Dishwasher warranty ends in 20 days/);
  const id = st.purchases.find((p) => p.data.what === 'Dishwasher').id;
  await buyTap('buyTold', { id, e: ends });
  assert.equal(buy.buyToday(), '', 'asked once');
  st.buyQ = 'washer 2019';
  assert.match(bv.buyListHtml(io), /Washer<div/);
  assert.doesNotMatch(bv.buyListHtml(io), /Dishwasher<div/);
});

test('More → Big purchases, Add → Big purchase, Today, the phone reminders, and the prototype draw the same screens', () => {
  const src = (f) => readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
  assert.match(src('screens/settings.js'), /data-to="buy"[\s\S]*Big purchases/);
  assert.match(src('screens/settings.js'), /\.\.\.buyPushes\(tz\)/);
  // Add, one question at a time (Jen, Dec 1): the Big purchase tile opens Add a big purchase.
  assert.match(src('core/addflow.js'), /name: 'Big purchase'.*act: 'buyAdd'/);
  assert.match(src('screens/calendar.js'), /data-act="\$\{x\.act \|\| 'addType'\}"/);
  assert.match(src('screens/today.js'), /\$\{buyToday\(\)\}/);
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  for (const name of ['buyListHtml', 'buyItemHtml', 'buyEditHtml', 'buyTodayHtml', 'buyAct', 'buyInput', 'buyTile', 'carLinkAskHtml', 'carApptLog', 'carLinkWanted']) assert.match(proto, new RegExp(`\\b${name}\\(`), `the prototype uses ${name}`);
  assert.match(readFileSync(new URL('../public/prototype/build.mjs', import.meta.url), 'utf8'), /'js\/screens\/buyview\.js'/);
});

test('Things I Own (Jen, Dec 4): one tile on More opens My Collection, Car and Big purchases, in the app and the prototype', () => {
  const src = (f) => readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
  const set = src('screens/settings.js');
  const more = set.slice(set.indexOf('export function moreHtml'), set.indexOf('export async function loadSettings'));
  assert.match(more, /tile\('own', 'home', 'Things I Own', 't-green'\)/);
  assert.doesNotMatch(more, /carTileHtml|buyTileHtml|'coll'/);
  assert.match(set, /export function ownHtml[\s\S]*data-to="coll"[\s\S]*carTileHtml\(\)\}\$\{buyTileHtml\(\)\}/);
  assert.match(src('screens/car.js'), /carPageHtml\(carIo, carCx\(carIo\)\), 'own'\)/);
  assert.match(src('screens/purchases.js'), /buyListHtml\(buyIo\), 'own'\)/);
  assert.match(src('screens/collection.js'), /'My Collection', 'box', collHtml\(\), 'own'\)/);
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  assert.match(proto, /\['own', 'home', 'Things I Own', 't-green'\]/);
  assert.match(proto, /S\.own = \(\) => shell\('Things I Own', 'home'[\s\S]*data-go="coll"[\s\S]*data-go="car"[\s\S]*data-go="buy"/);
});
