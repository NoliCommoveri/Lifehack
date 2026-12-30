// Car (Phase 12, session C1, docs/CAR-AND-PURCHASES-PLAN.md): her car's details, service she logs,
// reminders for the next one, and the bills that go with it. The screens and taps are shared with
// the prototype (screens/carview.js); this file keeps her records on the phone, makes each cost
// an expense (with its envelope line), and puts reminders on Today, the calendar and her phone.
//
// Tables: 'cars', 'car_service', 'car_reminders' (core/car.js has their shapes), and the car's
// expenses in 'expenses' (carId, kind 'Car').
import * as store from '../core/store.js';
import * as cc from '../core/car.js';
import * as contactsCore from '../core/contacts.js';
import * as money from '../core/money.js';
import * as expensesCore from '../core/expenses.js';
import { canEdit, dayLabel, offerUndo, render, set, st, toast, today, withMenu, zone } from './ui.js';
import * as bank from '../core/bank.js';
import { carApptLog, carLinkAskHtml, carLinkWanted, carAboutHtml, carAct, carBillsHtml, carBillSaved, carCx, carDueOn, carEditHtml, carEvRowHtml, carHistoryHtml, carInput, carPageHtml, carRemHtml, carSpentHtml, carTapNames, carEditTaps, carTileText, carTodayHtml, currentCar, remEditHtml, svcEditHtml } from './carview.js';
import { addFile, fileBtn } from './files.js';
import { addMove, removeMove, restoreMove, allEnvelopes, envAmount } from './cash.js';
import { spendFrom } from '../core/cash.js';
import { contactName } from './health.js';
import { remindersChanged } from './settings.js';
import { expand } from '../core/events.js';
import { addDays } from '../core/dates.js';
import { evById, putEvent, showEvent } from './calendar.js';
import { heldNow } from './balances.js';

export async function loadCars() {
  st.cars = await store.all('cars');
  st.carService = await store.all('car_service');
  st.carRems = await store.allWith('car_reminders', 'from');
}

// A service's expense (Jen, Nov 30): saved or taken off with its envelope line, as a calendar
// expense is. Returns a function that puts back what was there before.
async function setExpense(serviceId, data) {
  const id = cc.carExpenseId(serviceId), was = (st.expenses ||= []).find((r) => r.id === id) || null;
  const oldLine = was ? await removeMove(expensesCore.expMoveId(id)) : null;
  if (data) {
    await store.put('expenses', data, { id, date: data.date });
    st.expenses = [...st.expenses.filter((r) => r.id !== id), { id, table: 'expenses', date: data.date, data }];
    const env = data.env ? (st.cash || []).find((r) => r.id === data.env) : null;
    const used = env ? spendFrom({ amount: envAmount(env) }, data.amount).used : 0;
    if (used) await addMove(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: expensesCore.lineNote(data.title, ''), from: { expense: id } }, { id: expensesCore.expMoveId(id) });
  } else if (was) {
    await store.remove(id);
    st.expenses = st.expenses.filter((r) => r.id !== id);
  }
  return async () => {
    await removeMove(expensesCore.expMoveId(id));
    if (was) { await store.put('expenses', was.data, { id, date: was.data.date }); st.expenses = [...st.expenses.filter((r) => r.id !== id), was]; }
    else if ((st.expenses || []).some((r) => r.id === id)) { await store.remove(id); st.expenses = st.expenses.filter((r) => r.id !== id); }
    if (oldLine) await restoreMove(oldLine);
  };
}
const TABLE_KEY = { cars: 'cars', car_service: 'carService', car_reminders: 'carRems' };

// What the shared screens read and change.
export const carIo = {
  get st() { return st; }, // read when used: ui.js may still be loading when this file is
  cars: () => st.cars || [],
  services: () => st.carService || [],
  reminders: () => st.carRems || [],
  expenses: () => st.expenses || [],
  bills: () => (st.bills || []).map((r) => ({ id: r.id, name: r.data.name, amount: r.data.amount, nextDue: r.data.nextDue, paidOn: money.lastPayment(r.data)?.paidOn || '' })),
  envelopes: () => allEnvelopes(),
  // Her accounts and cards from her bank, to pick under Paid with: not hidden, not tagged Savings,
  // Not in use or Retirement. Each charge's money out is more than 0.
  bankAccounts: () => (st.bankSnap?.accounts || []).filter((a) => { const l = st.bankLinks?.[a.id]; return !l?.hidden && !l?.group; })
    .map((a) => ({ id: a.id, label: bank.bankLabel(a),
      charges: (a.tx || []).map((t) => ({ key: `${a.id}|${t.id}`, day: bank.txDay(t, zone()), amount: Math.round(-t.amount * 100) / 100, desc: bank.cleanDescription(t.desc), pending: !!t.pending })) })),
  held: () => heldNow(),
  payWith: () => [...(st.cards || []).map((r) => r.data.name), ...allEnvelopes().map((e) => e.name)],
  shops: () => (st.contacts || []).filter((r) => r.data.kind === 'vendor' && r.data.name).map((r) => ({ id: r.id, name: r.data.name })).sort((a, b) => a.name.localeCompare(b.name)),
  contactName: (id) => contactName(id),
  started: (x, id = x?.id) => store.startFrom(x, id), // a form opened on a record: its save starts from this version
  async save(table, id, data, from) {
    const key = TABLE_KEY[table];
    id = await store.put(table, data, id ? { id, from } : {});
    st[key] = [...(st[key] || []).filter((r) => r.id !== id), { id, table, data }];
    return id;
  },
  async remove(table, id) { await store.remove(id); const key = TABLE_KEY[table]; st[key] = (st[key] || []).filter((r) => r.id !== id); },
  setExpense,
  async addContact(name) {
    const { contact } = contactsCore.tidy({ ...contactsCore.emptyContact('vendor'), name });
    const id = await store.put('contacts', contact);
    st.contacts = [...(st.contacts || []), { id, table: 'contacts', data: contact }];
    return id;
  },
  async photo() { const f = await addFile('camera'); return f ? { id: f.id, kind: f.kind } : null; },
  fileHtml: (file, title) => fileBtn(file, st.screen, title, 'See it'),
  dropFile: (file) => { if (file?.id) store.removeFile(file.id); },
  newBill(name, carId) {
    st.bdraft = { ...money.emptyBill(today()), name, id: null, accountId: '', back: 'car', forCar: carId };
    set({ screen: 'billEdit', msg: '' });
  },
  openBill(id) {
    const r = (st.bills || []).find((x) => x.id === id); if (!r) return;
    st.bdraft = { ...r.data, amount: String(r.data.amount), id: r.id, accountId: r.data.accountId || '', back: 'car' };
    set({ screen: 'billEdit', msg: '' });
  },
  openSpending: () => { st.spendOpen = 'car:' + (currentCar(carIo, carCx(carIo))?.id || ''); set({ screen: 'spending', msg: '' }); },
  // Shop appointments (C2): her calendar's appointments for the car, one per day each falls on.
  appts() {
    const t = today(), evs = (st.events || []).filter((r) => r.data.car);
    return expand(evs, addDays(t, -14), addDays(t, 400)).map((o) => ({ id: o.id, date: o.date, time: o.time, status: o.status, car: o.ev.car, carReminder: o.ev.carReminder || '', contactId: o.ev.contactId || null }));
  },
  newAppt({ title, contactId, date, car, carReminder }) {
    st.draft = { id: null, kind: 'appointment', title, date, time: '', repeat: 'none', remind: 120, notes: '', contactId: contactId || null, car, carReminder };
    set({ screen: 'edit', msg: '' });
  },
  openAppt(id, date) { st.occ = { id, date }; st.eventBack = st.screen === 'carRem' ? 'carRem' : 'car'; showEvent(); },
  async linkAppt(id, car, carReminder) { const r = evById(id); if (r) await putEvent(r.id, { ...r.data, car, carReminder }); },
  copy: (text) => { navigator.clipboard?.writeText(text).then(() => toast('Copied.'), () => toast(text)); },
  go: (screen) => set({ screen, msg: '' }),
  render: () => render(),
  toast: (t) => toast(t),
  undo: (t, fn, files = []) => offerUndo(t, fn, { files: files.map((f) => f.id).filter(Boolean) }),
  confirm: (t) => confirm(t),
  today: () => today(),
  dayLabel: (iso) => dayLabel(iso),
  canEdit: () => canEdit(),
  changed: () => remindersChanged(),
};
// For the rest of the app: More's tile, Today's card, the calendar's rows, the phone reminders.
export const carTile = () => carTileText(carCx(carIo));
export const carToday = () => carTodayHtml(carCx(carIo));
export function carRowsOn(iso, showDay = false) {
  const cx = carCx(carIo);
  return carDueOn(cx, iso).map((x) => carEvRowHtml(cx, x, showDay ? dayLabel(iso) : ''));
}
export const carCountOn = (iso) => carDueOn(carCx(carIo), iso).length;
export function carPushes(tz) {
  const cx = carCx(carIo);
  return cc.carReminderPushes(cx.list, cx.cars, today(), tz);
}
// A bill saved from the car's "+ Car insurance": back on the car's page, ticked.
export const billForCar = (carId, billId) => carBillSaved(carIo, carId, billId);
// A car appointment that happened: Log service, filled in (C2).
export const carApptDone = (appt) => carApptLog(carIo, appt);
// "My Corolla · Oil change", for the appointment's form and page.
export function carForLine(carId, remId) {
  const car = (st.cars || []).find((r) => r.id === carId), rem = remId && (st.carRems || []).find((r) => r.id === remId);
  return [car?.data.name || 'Your car', rem?.data.what].filter(Boolean).join(' · ');
}
// "Is this for your car?" after saving an appointment with one of her car shops: { id, car } or null.
export function carLinkFor(eventId, contactId) { const car = carLinkWanted(carIo, contactId); return car ? { id: eventId, car } : null; }
export const carLinkAsk = () => carLinkAskHtml(carIo);
// The car's name for Money → Spending.
export const carNameOf = (id) => (st.cars || []).find((r) => r.id === id)?.data.name || 'Car';
// Typing in a car box (app.js's input listener). True if it was one.
export const carTyped = (e) => carInput(e, carIo);

const draw = (title, inner, back) => withMenu(title, 'car', inner, back);
const carName = () => currentCar(carIo, carCx(carIo))?.data.name || 'Car';
export const section = {
  load: loadCars,
  screens: {
    car: { tab: 'more', draw: () => draw(carName(), carPageHtml(carIo, carCx(carIo)), 'own') },
    carAbout: { tab: 'more', draw: () => draw('About this car', carAboutHtml(carIo, carCx(carIo)), 'car') },
    carEdit: { tab: 'more', draw: () => draw(st.carForm?.id ? 'Change the car' : 'Add your car', carEditHtml(carIo), st.carForm?.back === 'add' ? 'add' : st.carForm?.back || 'car') },
    carHistory: { tab: 'more', draw: () => draw('Service history', carHistoryHtml(carIo, carCx(carIo)), 'car') },
    carSvc: { tab: 'more', draw: () => draw(st.svcForm?.id ? 'Change service' : 'Log service', svcEditHtml(carIo), st.svcForm?.back === 'add' ? 'add' : st.svcForm?.back || 'car') },
    carSpent: { tab: 'more', draw: () => draw('Expenses', carSpentHtml(carIo, carCx(carIo)), 'car') },
    carRem: { tab: 'more', draw: () => draw('Reminder', carRemHtml(carIo, carCx(carIo)), 'car') },
    carRemEdit: { tab: 'more', draw: () => draw(st.remForm?.id ? 'Change reminder' : 'Add a reminder', remEditHtml(carIo), st.remForm?.back || 'car') },
    carBills: { tab: 'more', draw: () => draw('Bills for the car', carBillsHtml(carIo, carCx(carIo)), 'car') },
  },
  // Every tap goes to the shared handler.
  taps: Object.fromEntries(carTapNames.map((name) => [name, (b) => carAct(name, b.dataset, carIo)])),
  edits: carEditTaps,
};
