// Her car (Phase 12, session C1, docs/CAR-AND-PURCHASES-PLAN.md): the car's details, service she
// logs, reminders for the next one by date (Jen, Nov 30: date only, no miles math), and the bills
// that go with it. Plain math, no screen code; the app and the prototype both use it.
//
// Records (encrypted and synced like everything else, one record per thing so two phones never clash):
//   'cars'          { name, year, make, model, color, plate, vin, tires, oil, wipers, battery,
//                     bought, from, price, paidWith, insurer: { company, policy, phone },
//                     paidOff: bool, paidOffOn: '' | date (optional; Things I Own's overview, Jen, Dec 4),
//                     billIds: [bill id], gone: '' | date (Sold or gone) }
//   'car_service'   { car, what: [text], on: date, miles: number | null,
//                     where: { contactId } | { text } | null, cost: number | null, env: envelope id | '',
//                     file: { id, kind } | null (the receipt), note }
//   'car_reminders' { car, what, months, from: date, notice: days, push: bool, snoozedTo: date | '', stopped: bool }
// Session C2 adds shop appointments: a calendar appointment with { car, carReminder } (a reminder
// id, or '' for "Just the car"). "Booked" is worked out from the calendar, never stored twice: an
// appointment pointing at the reminder that isn't done or cancelled. A service logged from one
// keeps apptId (the appointment), and its expense also has eventId so it shows on that day.
// A service with a cost also has an expense (table 'expenses', id carExpenseId(service id)) with
// carId and kind 'Car', so it shows in Money → Spending under the car, and paid from an envelope
// it takes the cash out (Jen, Nov 30). Insurance, tags and a car payment stay bills in Money; the
// car only points at them (billIds) and adds no reminders to them (Fix 8).
import { addDays, daysBetween, formatTime, localToUtc, mdy, shortDate } from './dates.js';
import { cleanKept } from './keep.js';
import { addMonths, readAmount } from './money.js';

export const CAR_WHATS = ['Oil change', 'Tire rotation', 'New tires', 'Brakes', 'Battery', 'Inspection', 'Car wash', 'Repair', 'Other'];
// "Remind me": how many days before it's due (her choice, a week unless she changes it).
export const CAR_NOTICE = [[0, 'The day of'], [3, '3 days before'], [7, 'A week before'], [14, 'Two weeks before']];
export const CAR_MONTHS = [3, 6, 12];
// Bills that sound like the car come first when she picks which bills go with it.
const CAR_BILL_WORDS = /insurance|tag|registration|dmv|auto|car|vehicle|geico|progressive|state farm|allstate/i;
export const carNotDone = 7; // Not now: asks again in a week

const carText = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const carIsDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const carR2 = (n) => Math.round(n * 100) / 100;

export const carExpenseId = (serviceId) => 'carx-' + serviceId;

// ---- the car ----
export function emptyCar() {
  return { name: '', year: '', make: '', model: '', color: '', plate: '', vin: '', tires: '', oil: '', wipers: '', battery: '', bought: '', from: '', price: '', paidWith: '', paidOff: false, paidOffOn: '', insurer: { company: '', policy: '', phone: '' }, billIds: [], gone: '' };
}
// What she typed: { car } or { error }. Only a name is needed.
export function cleanCar(c, today) {
  const name = carText(c.name, 40);
  if (!name) return { error: 'Give the car a name, like My Corolla.' };
  const year = String(c.year ?? '').replace(/\D/g, '').slice(0, 4);
  if (year && (Number(year) < 1900 || Number(year) > Number(today.slice(0, 4)) + 1)) return { error: 'Check the year. It looks wrong.' };
  if (c.bought && (!carIsDate(c.bought) || c.bought > today)) return { error: 'Pick the day you bought it, or leave it empty.' };
  const p = String(c.price ?? '').trim() === '' ? null : readAmount(c.price);
  if (p != null && !(p >= 0 && p < 1000000)) return { error: 'Type the price in dollars, like 18500, or leave it empty.' };
  if (c.paidOff && c.paidOffOn && (!carIsDate(c.paidOffOn) || c.paidOffOn > today)) return { error: 'Pick the day you paid it off, or leave it empty.' };
  const ins = c.insurer || {};
  return { car: {
    name, year, make: carText(c.make, 30), model: carText(c.model, 30), color: carText(c.color, 20),
    plate: carText(c.plate, 12).toUpperCase(), vin: String(c.vin ?? '').replace(/\s/g, '').toUpperCase().slice(0, 17),
    tires: carText(c.tires, 40), oil: carText(c.oil, 60), wipers: carText(c.wipers, 60), battery: carText(c.battery, 60),
    bought: c.bought || '', from: carText(c.from, 60), price: p == null ? '' : carR2(p), paidWith: carText(c.paidWith, 40),
    paidOff: !!c.paidOff, paidOffOn: c.paidOff && carIsDate(c.paidOffOn) ? c.paidOffOn : '',
    insurer: { company: carText(ins.company, 40), policy: carText(ins.policy, 30), phone: carText(ins.phone, 20) },
    billIds: [...new Set((c.billIds || []).filter((x) => typeof x === 'string' && x))], gone: carIsDate(c.gone) ? c.gone : '',
  } };
}
// Paid off (Jen, Dec 4): "Paid off 03/15/2024", "Paid off", or "Not paid off yet".
export const paidOffText = (c) => (c.paidOff ? `Paid off${c.paidOffOn ? ' ' + mdy(c.paidOffOn) : ''}` : 'Not paid off yet');
// "2019 Toyota Corolla · Silver"
export const carLine = (c) => [[c.year, c.make, c.model].filter(Boolean).join(' '), c.color].filter(Boolean).join(' · ');
// Cars she still has, then Past cars.
export const liveCars = (cars) => cars.filter((r) => !r.data.gone).sort((a, b) => a.data.name.localeCompare(b.data.name));
export const pastCars = (cars) => cars.filter((r) => r.data.gone).sort((a, b) => b.data.gone.localeCompare(a.data.gone));

// ---- service ----
// What she typed on Log service: { service } or { error }.
export function cleanService(s, today) {
  const what = [...new Set((s.what || []).map((w) => carText(w, 30)).filter(Boolean))];
  if (!what.length) return { error: 'Pick what was done, like Oil change.' };
  if (!carIsDate(s.on) || s.on > today) return { error: 'Pick the day it was done: today or a day before.' };
  const milesText = String(s.miles ?? '').replace(/[,\s]/g, '');
  const miles = milesText === '' ? null : Number(milesText);
  if (miles != null && !(Number.isInteger(miles) && miles >= 0 && miles < 2000000)) return { error: 'Type the miles as a whole number, like 82410, or leave it empty.' };
  const costText = String(s.cost ?? '').trim();
  const cost = costText === '' ? null : carR2(readAmount(costText));
  if (cost != null && !(cost >= 0 && cost < 100000)) return { error: 'Type what it cost in dollars, like 49.99, or leave it empty.' };
  const w = s.where || null;
  const where = w?.contactId ? { contactId: w.contactId } : w?.text && carText(w.text, 60) ? { text: carText(w.text, 60) } : null;
  const paidWith = cost && !s.env ? carText(s.paidWith, 50) : '';
  const tx = cleanKept(s.tx); // the card charge it came from (C3)
  return { service: { car: s.car, what, on: s.on, miles, where, cost: cost || null, env: cost ? (s.env || '') : '', ...(paidWith ? { paidWith } : {}), file: s.file || null, note: carText(s.note, 300), ...(s.apptId ? { apptId: s.apptId } : {}), ...(tx ? { tx } : {}) } };
}
export const whatText = (what) => (what || []).join(', ');
// Paid with one of her bank accounts or cards (Jen, Dec 1): its charges that could be this service,
// for "Which of these was it?". A charge is money out within 5 days of the day it was done (not
// after today), whose line has the shop's name in it or looks like car work. Best first, at most 4.
// charges: [{ key, day, amount (money out is more than 0), desc }]; shop: the shop's name or ''.
const CAR_TX = /LUBE|\bOIL\b|TIRE|\bAUTO\b|AUTOMOTIVE|CAR ?WASH|VALVOLINE|FIRESTONE|PEP ?BOYS|MIDAS|MEINEKE|JIFFY|GOODYEAR|MONRO|\bNTB\b|BRAKE|MUFFLER|AUTOZONE|O ?REILLY|ADVANCE AUTO|NAPA|GARAGE|MOTORS|TOYOTA|HONDA|\bFORD\b|CHEVROLET|NISSAN|\bKIA\b|HYUNDAI|SUBARU|EMISSIONS|INSPECTION|TAKE ?5|GREASE MONKEY|SERVICE CENTER/i;
const SHOP_SKIP = new Set(['THE', 'AND', 'AUTO', 'CAR', 'SHOP', 'SERVICE', 'CENTER', 'REPAIR', 'TIRE', 'TIRES', 'LLC', 'INC', 'HWY', 'LEE']);
const shopWords = (shops) => [...new Set((Array.isArray(shops) ? shops : [shops]).flatMap((s) => String(s || '').toUpperCase().split(/[^A-Z0-9]+/)).filter((w) => w.length >= 3 && !SHOP_SKIP.has(w)))];
const carScore = (desc, words) => {
  const line = String(desc || '').toUpperCase();
  return (words.length && words.some((w) => line.replace(/[^A-Z0-9 ]/g, '').includes(w)) ? 2 : 0) + (CAR_TX.test(line) ? 1 : 0);
};
// A charge that looks like car work (C3: Car service beside Keep as big purchase): the name of a
// shop she's used, or words like lube, oil, tire, auto.
export const looksLikeCar = (desc, shops = []) => carScore(desc, shopWords(shops)) > 0;
// `skip`: charges already kept or used for something else (C3).
export function serviceCharges(charges, { on, today, shop = '', skip = new Set() } = {}) {
  const words = shopWords(shop);
  const score = (c) => carScore(c.desc, words);
  return (charges || [])
    .filter((c) => c.amount > 0 && c.day <= today && Math.abs(daysBetween(c.day, on)) <= 5 && !skip.has(c.key) && score(c) > 0)
    .sort((a, b) => score(b) - score(a) || Math.abs(daysBetween(a.day, on)) - Math.abs(daysBetween(b.day, on)))
    .slice(0, 4);
}
// Her own words for what was done (typed once, then a chip), after the usual ones.
export function myWhats(services) {
  const seen = new Set(CAR_WHATS), out = [];
  for (const r of services) for (const w of r.data.what || []) if (!seen.has(w)) { seen.add(w); out.push(w); }
  return out;
}
export const servicesOf = (services, carId) => services.filter((r) => r.data.car === carId).sort((a, b) => b.data.on.localeCompare(a.data.on) || (b.data.miles || 0) - (a.data.miles || 0));
// The car's mileage: the miles from its latest service that has them. { miles, on } or null.
export function mileage(services, carId) {
  const r = servicesOf(services, carId).find((x) => x.data.miles != null);
  return r ? { miles: r.data.miles, on: r.data.on } : null;
}
export const milesText = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// Shops she's had service at, newest first: [{ contactId } | { text }] each once.
export function shopsUsed(services) {
  const out = [], seen = new Set();
  for (const r of [...services].sort((a, b) => b.data.on.localeCompare(a.data.on))) {
    const w = r.data.where; if (!w) continue;
    const k = w.contactId ? 'c:' + w.contactId : 't:' + w.text.toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(w); }
  }
  return out;
}
// The expense a service's cost makes (Jen, Nov 30), or null when it has no cost.
export function serviceExpense(serviceId, s, carName) {
  if (!(s.cost > 0)) return null;
  return { carId: s.car, carService: serviceId, date: s.on, title: `${carName} · ${whatText(s.what)}`.slice(0, 80), kind: 'Car', amount: s.cost, note: s.note || '', file: s.file || null, ...(s.env ? { env: s.env } : {}), ...(s.apptId ? { eventId: s.apptId } : {}) };
}
// What she spent on a car in a year, from its expenses.
export function spentIn(expenses, carId, year) {
  return carR2(expenses.filter((r) => r.data.carId === carId && String(r.data.date).startsWith(String(year))).reduce((t, r) => t + (r.data.amount || 0), 0));
}

// ---- reminders (by date only) ----
export function emptyReminder(carId, today) {
  return { car: carId, what: '', months: 6, from: today, notice: 7, push: true, snoozedTo: '', stopped: false };
}
export function cleanReminder(r) {
  const what = carText(r.what, 30);
  if (!what) return { error: 'Pick what to be reminded about, like Oil change.' };
  const months = Number(r.months);
  if (!(Number.isInteger(months) && months >= 1 && months <= 60)) return { error: 'Type how many months between, from 1 to 60.' };
  if (!carIsDate(r.from)) return { error: 'Pick the day to count from.' };
  const notice = CAR_NOTICE.some(([d]) => d === Number(r.notice)) ? Number(r.notice) : 7;
  return { reminder: { car: r.car, what, months, from: r.from, notice, push: r.push !== false, snoozedTo: carIsDate(r.snoozedTo) ? r.snoozedTo : '', stopped: !!r.stopped } };
}
// The last time it was done: the newest service of this car with this "what", on or after `from`
// is what counts, so logging one resets the reminder from that day.
export function lastDone(rem, services) {
  let on = '';
  for (const r of services) if (r.data.car === rem.car && (r.data.what || []).includes(rem.what) && r.data.on > on) on = r.data.on;
  return on && on >= rem.from ? on : '';
}
// When it's next due.
export function dueOn(rem, services) {
  return addMonths(lastDone(rem, services) || rem.from, rem.months);
}
// The day it starts showing on Today: its remind-me day, or the day Not now moved it to.
export function showFrom(rem, due) {
  const at = addDays(due, -(rem.notice ?? 7));
  return rem.snoozedTo && rem.snoozedTo > at ? rem.snoozedTo : at;
}
// ---- shop appointments (C2) ----
// appts: her calendar's car appointments, one per occurrence: [{ id, date, time, status, car, carReminder }]
// (status 'planned' | 'done' | 'cancelled'). The one booked for a reminder: the soonest still planned.
export function bookedFor(remId, appts = []) {
  return appts.filter((a) => a.carReminder === remId && a.status === 'planned').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0] || null;
}
// "Booked: Tue 12/08 at 9:00 am"
export const bookedText = (b) => `Booked: ${shortDate(b.date).slice(0, 9)}${b.time ? ` at ${formatTime(b.time)}` : ''}`;
// The day an appointment made from a reminder is first put on: the day it's due, or today if that's past.
export const apptDay = (due, today) => (due && due > today ? due : today);
// Every reminder still on, with when it's due: [{ id, rem, due, days, booked }], soonest first.
export function remindersOf(reminders, services, today, carId = null, appts = []) {
  return reminders.filter((r) => !r.data.stopped && (!carId || r.data.car === carId))
    .map((r) => { const due = dueOn(r.data, services); return { id: r.id, rem: r.data, due, days: daysBetween(today, due), booked: bookedFor(r.id, appts) }; })
    .sort((a, b) => a.due.localeCompare(b.due) || a.rem.what.localeCompare(b.rem.what));
}
// The ones to show on Today: from their remind-me day on (or after Not now's week), unless it's booked.
export const needsHer = (list, today) => list.filter((x) => !x.booked && showFrom(x.rem, x.due) <= today);
// Due on a day, for the calendar (a booked one shows as its appointment instead).
export const dueOnDay = (list, iso) => list.filter((x) => !x.booked && x.due === iso);
// "Due Thu 12/10/2026 · in 6 days", "Was due 12/01/2026", "Due today"
export function dueText(x) {
  if (x.days === 0) return 'Due today';
  if (x.days < 0) return `Was due ${mdy(x.due)}`;
  return `Due ${mdy(x.due)} · ${x.days === 1 ? 'tomorrow' : `in ${x.days} days`}`;
}
export const carEveryText = (months) => (months === 12 ? 'Every year' : months === 1 ? 'Every month' : `Every ${months} months`);
// Phone reminders (Fix 3) for the next `days`: on its remind-me day at 9 am. The text is generic
// on purpose, because it passes through Lifehack's server: never the car or what's due.
export function carReminderPushes(list, cars, today, timeZone, now = Date.now(), days = 30) {
  const live = new Set(cars.filter((c) => !c.data.gone).map((c) => c.id));
  const out = [];
  for (const x of list) {
    if (x.rem.push === false || x.booked || !live.has(x.rem.car)) continue;
    const fire = showFrom(x.rem, x.due);
    if (fire < today || fire > addDays(today, days)) continue;
    const at = localToUtc(fire, '09:00', timeZone);
    if (at < now) continue;
    out.push({ at, text: 'Something for your car is coming up', tag: `car-${x.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${fire.replace(/-/g, '')}` });
  }
  return out;
}

// ---- bills for the car ----
// Her bills, the car-sounding ones first, then by name. bills: [{ id, name }].
export function billsForPicking(bills) {
  return [...bills].sort((a, b) => (CAR_BILL_WORDS.test(b.name) - CAR_BILL_WORDS.test(a.name)) || a.name.localeCompare(b.name));
}
// One bill's line on the car page: "Due 02/14/2027" or "Paid 11/30 · next due 05/14/2027".
// bill: { nextDue, paidOn } (paidOn: the latest payment's day, or '').
export function billState(bill, today) {
  if (bill.paidOn && daysBetween(bill.paidOn, today) <= 30) return { paid: true, text: `Paid ${mdy(bill.paidOn).slice(0, 5)} · next due ${mdy(bill.nextDue)}` };
  if (bill.nextDue && bill.nextDue < today) return { late: true, text: `Was due ${mdy(bill.nextDue)}` };
  return { text: bill.nextDue ? `Due ${mdy(bill.nextDue)}` : '' };
}
