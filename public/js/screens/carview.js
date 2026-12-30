// Car screens (Phase 12, session C1, docs/CAR-AND-PURCHASES-PLAN.md), shared word for word by the
// app and the prototype so the two can't drift: the Car page, her car's details, Log service,
// Service history, reminders, and which bills go with the car, plus the Today card and the
// calendar rows.
//
// Everything here is plain: it draws from what it's given and changes only the state object and
// the records through `io`, which the app (screens/car.js) and the prototype (prototype/proto.js)
// each supply:
//   io.st                 the screen state (carId, carForm, svcForm, remForm, carMsg, carAsk, carHistN)
//   io.cars(), io.services(), io.reminders(), io.expenses()   records [{ id, data }]
//   io.bills()            her bills [{ id, name, amount, nextDue, paidOn }]
//   io.envelopes()        her cash envelopes [{ id, name, amount }]
//   io.bankAccounts()     her bank accounts and cards from her bank, to pay with [{ id, label ("Discover ••4417"),
//                         charges: [{ key, day, amount (money out is more than 0), desc, pending }] }]
//   io.held()             charges already used or kept for something else ('account|charge', C3)
//   io.payWith()          names for a car's Paid with: her cards and accounts
//   io.shops()            her Business contacts [{ id, name }]     io.contactName(id)
//   io.save(table, id, data) → id     io.remove(table, id)
//   io.setExpense(serviceId, expense | null) → a function that puts the old one back (the
//                         expense record and its envelope line, Jen, Nov 30: costs are expenses)
//   io.addContact(name) → id (a Business contact)
//   io.photo() → { id, kind } | null    io.fileHtml(file, title)    io.dropFile(file)
//   io.newBill(name, carId)  io.openBill(id)  io.openSpending()  io.copy(text)
//   io.go(screen)  io.render()  io.toast(text)  io.undo(text, fn, files)  io.confirm(text)
//   io.today()  io.dayLabel(iso)  io.canEdit()  io.changed() (her reminders changed: send the pushes)
// Shop appointments (C2):
//   io.appts()            her car appointments, one per occurrence [{ id, date, time, status, car, carReminder, contactId }]
//   io.newAppt({ title, contactId, date, car, carReminder })   opens the calendar's Appointment form, filled in
//   io.openAppt(id, date) opens an appointment     io.linkAppt(id, car, carReminder) points one at the car
// The prototype builds this file in (prototype/build.mjs), so names here must not clash with the
// other files it builds in.
import * as cc from '../core/car.js';
import { keptLine, storeName } from '../core/keep.js';
import { addDays, mdy, shortDate } from '../core/dates.js';
import { icon } from '../icons.js';

const escC = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const usdC = (v) => '$' + Number(v || 0).toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const chev = () => `<span class="chev">${icon('chevron')}</span>`;
const msgC = (m) => (m ? `<p class="bad" role="alert">${escC(m)}</p>` : '');
// The car page's tiles (Jen, Nov 30): two across, like Money's.
const carTile = (attrs, ic, title, sub, cls) => `<button class="tile ${cls}" ${attrs}>${icon(ic, 28)}<span class="tt">${title}</span><span class="small">${sub}</span></button>`;
const lowFirst = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

// What the screens read, worked out once per draw.
export function carCx(io) {
  const cars = io.cars(), services = io.services(), today = io.today();
  const live = cc.liveCars(cars), list = cc.remindersOf(io.reminders(), services, today, null, io.appts ? io.appts() : []);
  const liveIds = new Set(live.map((r) => r.id));
  return { cars, live, past: cc.pastCars(cars), services, list, onList: list.filter((x) => liveIds.has(x.rem.car)), expenses: io.expenses(), today, canEdit: io.canEdit() };
}
const carById = (cx, id) => cx.cars.find((r) => r.id === id);
// The car the page shows: the one she opened, or her only one.
export function currentCar(io, cx) {
  return carById(cx, io.st.carId) || (cx.live.length === 1 ? cx.live[0] : null) || (!cx.live.length && cx.past.length === 1 ? cx.past[0] : null);
}
const whereName = (io, w) => (w?.contactId ? io.contactName(w.contactId) || 'A shop' : w?.text || '');

// ---------- More's tile line, Today and the calendar ----------
// "Oil change in 12 days", or the car's name.
export function carTileText(cx) {
  const x = cx.onList[0];
  if (x?.booked) return `${x.rem.what} booked ${shortDate(x.booked.date).slice(0, 9)}`;
  if (x) return `${x.rem.what} ${x.days < 0 ? 'was due' : x.days === 0 ? 'today' : x.days === 1 ? 'tomorrow' : `in ${x.days} days`}`;
  return cx.live[0]?.data.name || 'Add your car';
}
// Today: a reminder from its remind-me day on, with Done and Not now (at most 2).
export function carTodayHtml(cx) {
  const due = cc.needsHer(cx.onList, cx.today).slice(0, 2);
  const many = cx.live.length > 1;
  return due.map((x) => `<section class="card note stack" style="margin-top:0">
    <button class="plain" style="text-align:left;padding:0;min-height:0;background:none;border:0;color:inherit;font:inherit" data-act="carRemOpen" data-id="${escC(x.id)}"><strong>${escC(x.rem.what)}</strong>${many ? ` · ${escC(carById(cx, x.rem.car)?.data.name || '')}` : ''}<div class="small${x.days < 0 ? ' bad' : ''}" style="font-weight:400">${escC(cc.dueText(x))}</div></button>
    ${cx.canEdit ? `<div class="pair"><button class="btn" data-act="carRemDone" data-id="${escC(x.id)}">Done</button><button class="btn2" data-act="carSnooze" data-id="${escC(x.id)}">Not now</button></div>` : ''}</section>`).join('');
}
// Due on a day, for the calendar's day list, week and Coming up.
export const carDueOn = (cx, iso) => cc.dueOnDay(cx.onList, iso);
export function carEvRowHtml(cx, x, dayText = '') {
  return `<button class="evrow" data-act="carRemOpen" data-id="${escC(x.id)}"><span class="when">${dayText ? escC(dayText) + '<br>' : ''}Car</span>
    <span class="what">${escC(x.rem.what)} due<div class="muted small" style="font-weight:400">${escC(carById(cx, x.rem.car)?.data.name || '')} · ${escC(cc.carEveryText(x.rem.months))}</div></span>${chev()}</button>`;
}

// ---------- the Car page ----------
export function carPageHtml(io, cx) {
  const s = io.st, r = currentCar(io, cx);
  if (!cx.cars.length) {
    return `<main class="screen"><section class="card stack"><p style="margin:0">Keep your car’s details, the service you have done with the receipts, and a reminder before the next one is due.</p></section>
      ${cx.canEdit ? `<button class="btn main" data-act="carNew">${icon('car', 24)} Add your car</button>` : ''}</main>`;
  }
  if (!r) {
    return `<main class="screen">${carListHtml(cx, null)}
      ${cx.canEdit ? `<button class="btn2" data-act="carNew">${icon('plus', 20)} Add a car</button>` : ''}</main>`;
  }
  const c = r.data, svc = cc.servicesOf(cx.services, r.id), mi = cc.mileage(cx.services, r.id);
  const rems = cx.list.filter((x) => x.rem.car === r.id), bills = io.bills().filter((b) => c.billIds.includes(b.id));
  const spent = cc.spentIn(cx.expenses, r.id, cx.today.slice(0, 4));
  const ask = s.carAsk && s.carAsk.car === r.id && s.carAsk.whats.length ? s.carAsk : null;
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escC(c.name)}</strong></p>
      ${cc.carLine(c) ? `<p class="muted" style="margin:0">${escC(cc.carLine(c))}</p>` : ''}
      ${mi ? `<p style="margin:0">${escC(cc.milesText(mi.miles))} miles on ${escC(mdy(mi.on))}</p>` : ''}
      ${c.gone ? `<p style="margin:0"><span class="pill due">Sold or gone ${escC(mdy(c.gone))}</span></p>` : ''}</section>
    ${ask ? `<section class="card note stack" style="margin-top:0"><strong>Remind you about the next ${escC(lowFirst(ask.whats[0]))}?</strong>
      <div class="chips">${cc.CAR_MONTHS.map((m) => `<button class="chip" data-act="carAskYes" data-m="${m}">${m === 12 ? 'In a year' : `In ${m} months`}</button>`).join('')}</div>
      <div class="row"><button class="btn2" data-act="carAskOther">Pick it myself</button><button class="btn2" data-act="carAskNo">No thanks</button></div></section>` : ''}
    ${cx.canEdit && !c.gone ? `<button class="btn main" data-act="svcNew" data-car="${escC(r.id)}">${icon('plus', 24)} Log service</button>` : ''}
    <section class="card"><p class="label">Coming up</p>
      ${rems.length ? rems.map((x) => `<button class="evrow" data-act="carRemOpen" data-id="${escC(x.id)}"><span class="what">${escC(x.rem.what)}<div class="small${x.booked ? ' ok' : x.days < 0 ? ' bad' : ' muted'}" style="font-weight:400">${escC(x.booked ? cc.bookedText(x.booked) : cc.dueText(x))}</div></span>${chev()}</button>`).join('')
        : '<p class="muted" style="margin:0">No reminders yet.</p>'}
      ${cx.canEdit && !c.gone ? `<div class="row" style="margin-top:0.6rem"><button class="btn2" data-act="remNew" data-car="${escC(r.id)}">+ Add a reminder</button><button class="btn2" data-act="carApptNew" data-car="${escC(r.id)}">+ Shop appointment</button></div>` : ''}</section>
    <div class="tiles moneytiles">
      ${carTile('data-act="carHistory"', 'list', 'Service history', svc.length ? `${svc.length} logged · last ${mdy(svc[0].data.on)}` : 'Nothing yet', 't-green')}
      ${carTile('data-act="carAbout"', 'car', 'About this car', c.plate ? `Plate ${escC(c.plate)}` : 'Plate, VIN, tires, oil', 't-teal')}
      ${carTile('data-act="carBills"', 'bill', 'Bills', bills.length ? bills.map((b) => escC(b.name)).join(', ') : 'Insurance, tag', 't-yellow')}
      ${carTile('data-act="carSpent"', 'money', 'Expenses', `<span class="money">${escC(usdC(spent))}</span> this year`, 't-purple')}
    </div>
    ${cx.cars.length > 1 ? carListHtml(cx, r.id) : ''}
    ${cx.canEdit ? `<button class="btn2" data-act="carNew">${icon('plus', 20)} Add a car</button>` : ''}
  </main>`;
}
// Her other cars, and Past cars (sold or gone, with their history).
function carListHtml(cx, but) {
  const row = (r) => `<button class="evrow" data-act="carOpen" data-id="${escC(r.id)}"><span class="what">${escC(r.data.name)}<div class="muted small" style="font-weight:400">${escC(r.data.gone ? `Sold or gone ${mdy(r.data.gone)}` : cc.carLine(r.data))}</div></span>${chev()}</button>`;
  const live = cx.live.filter((r) => r.id !== but), past = cx.past.filter((r) => r.id !== but);
  return `${live.length ? `<section class="card"><p class="label">${but ? 'Your other cars' : 'Your cars'}</p>${live.map(row).join('')}</section>` : ''}
    ${past.length ? `<section class="card"><p class="label">Past cars</p>${past.map(row).join('')}</section>` : ''}`;
}
function svcRowHtml(io, x) {
  const d = x.data, where = whereName(io, d.where);
  return `<button class="evrow" data-act="svcOpen" data-id="${escC(x.id)}"><span class="what">${escC(cc.whatText(d.what))}<div class="muted small" style="font-weight:400">${escC([mdy(d.on), d.miles != null ? cc.milesText(d.miles) + ' mi' : '', where].filter(Boolean).join(' · '))}</div></span>${d.cost ? `<span class="money">${escC(usdC(d.cost))}</span>` : ''}${chev()}</button>`;
}
// Service history: newest first, 5 at a time.
export function carHistoryHtml(io, cx) {
  const r = currentCar(io, cx);
  if (!r) return carPageHtml(io, cx);
  const svc = cc.servicesOf(cx.services, r.id), n = io.st.carHistN || 5;
  return `<main class="screen">${cx.canEdit && !r.data.gone ? `<button class="btn main" data-act="svcNew" data-car="${escC(r.id)}">${icon('plus', 24)} Log service</button>` : ''}<section class="card">${svc.length ? svc.slice(0, n).map((x) => svcRowHtml(io, x)).join('') : '<p class="muted" style="margin:0">Nothing logged yet.</p>'}
    ${svc.length > n ? `<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="carHistMore">Show older</button>` : ''}</section>
    <p class="muted small">Tap one to change it, see the receipt or remove it.</p></main>`;
}

// ---------- Things I Own's overview (Jen, Dec 4) ----------
// Above its tiles: how many things in My Collection, each car paid off or not, and what she's
// spent on big purchases. things: a count; cars: her car records still with her; spent: dollars.
export function ownOverviewHtml({ things, cars, spent }) {
  const row = (k, v) => `<div class="kv"><span>${escC(k)}</span><span style="text-align:right">${v}</span></div>`;
  const carRows = cars.length ? cars.map((r) => row(r.data.name, `${r.data.paidOff ? icon('check', 18) + ' ' : ''}${escC(cc.paidOffText(r.data))}`)).join('') : row('Car', 'Not added yet');
  return `<section class="card"><p class="label">Overview</p>
    ${row('My Collection', `${escC(String(things).replace(/\B(?=(\d{3})+(?!\d))/g, ','))} thing${things === 1 ? '' : 's'}`)}
    ${carRows}
    ${row('Big purchases', `${escC(usdC(spent))} spent`)}</section>`;
}

// ---------- About this car ----------
export function carAboutHtml(io, cx) {
  const r = currentCar(io, cx);
  if (!r) return carPageHtml(io, cx);
  const c = r.data, ins = c.insurer || {};
  const kv = (k, v, copy = false) => (v ? `<div class="kv"><span>${escC(k)}</span><span style="text-align:right">${escC(v)}${copy ? `<br><button class="link" style="min-height:0;padding:0" data-act="carCopy" data-v="${escC(v)}">Copy</button>` : ''}</span></div>` : '');
  const car = [kv('Year, make, model', [c.year, c.make, c.model].filter(Boolean).join(' ')), kv('Color', c.color), kv('License plate', c.plate, true), kv('VIN', c.vin, true), kv('Tire size', c.tires), kv('Oil', c.oil), kv('Wipers', c.wipers), kv('Battery', c.battery)].join('');
  const buy = [kv('Bought on', c.bought && mdy(c.bought)), kv('From', c.from), kv('Price', c.price !== '' && c.price != null ? usdC(c.price) : ''), kv('Paid with', c.paidWith), kv('Paid off', c.paidOff ? (c.paidOffOn ? mdy(c.paidOffOn) : 'Yes') : '')].join('');
  const insHtml = [kv('Company', ins.company), kv('Policy number', ins.policy, true)].join('');
  return `<main class="screen">
    <section class="card"><p class="label">The car</p>${car || '<p class="muted" style="margin:0">Nothing yet. Change these details to add the plate, VIN, tire size and oil.</p>'}</section>
    ${buy ? `<section class="card"><p class="label">Buying it</p>${buy}</section>` : ''}
    <section class="card"><p class="label">Insurance</p>${insHtml || '<p class="muted" style="margin:0">Nothing yet.</p>'}
      ${ins.phone ? `<a class="btn2 linkbtn" style="margin-top:0.6rem" href="tel:${escC(ins.phone.replace(/[^\d+]/g, ''))}">${icon('phone', 22)}<span>Call ${escC(ins.phone)}</span></a>` : ''}
      <p class="muted small" style="margin:0.6rem 0 0">The insurance bill itself is in Money, with your other bills. Tick it under Bills on the car’s page.</p></section>
    ${cx.canEdit ? `<button class="btn main" data-act="carChange">Change these details</button>
      ${c.gone ? '<button class="btn2" data-act="carBackOn">I still have it</button>' : '<button class="btn2" data-act="carGone">Sold or gone</button>'}
      <button class="btn2" data-act="carRemove">Remove this car</button>` : ''}</main>`;
}

// ---------- adding or changing the car ----------
export function newCarForm(back) { return { ...cc.emptyCar(), id: null, more: false, back }; }
export function carFormFrom(r, back) {
  const c = r.data;
  return { ...cc.emptyCar(), ...c, insurer: { ...cc.emptyCar().insurer, ...(c.insurer || {}) }, price: c.price === '' || c.price == null ? '' : String(c.price), id: r.id, more: true, back };
}
export function carEditHtml(io) {
  const f = io.st.carForm, cx = carCx(io);
  if (!f) return carPageHtml(io, cx);
  const box = (k, label, ph = '', extra = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-carf="${k}" value="${escC(f[k] ?? '')}" placeholder="${escC(ph)}" autocomplete="off" ${extra}></label>`;
  const ins = (k, label, ph, extra = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-carins="${k}" value="${escC(f.insurer[k] ?? '')}" placeholder="${escC(ph)}" autocomplete="off" ${extra}></label>`;
  const pays = [...new Set([...io.payWith(), 'Cash', 'Check', 'Don’t remember'])];
  return `<main class="screen">
    ${box('name', 'Name', 'For example My Corolla')}
    <div class="grid2">${box('year', 'Year', '2019', 'inputmode="numeric"')}${box('make', 'Make', 'Toyota')}</div>
    ${box('model', 'Model', 'Corolla')}
    ${f.more ? `
    ${box('color', 'Color', 'Silver')}
    ${box('plate', 'License plate', 'ABC1234')}${box('vin', 'VIN', '17 letters and numbers')}
    <span class="muted small">The VIN is on the insurance card, or the corner of the windshield on the driver’s side.</span>
    ${box('tires', 'Tire size', 'For example 205/55R16')}
    ${box('oil', 'Oil', 'For example 0W-20 synthetic, 4.4 quarts')}
    ${box('wipers', 'Wipers', 'For example 26 and 14 inch')}
    ${box('battery', 'Battery', 'For example Interstate, put in 03/2025')}
    <section class="card stack"><p class="label" style="margin:0">Buying it (optional)</p>
      <label class="stack"><span class="label">Bought on</span><input class="input" type="date" data-carf="bought" value="${escC(f.bought)}" max="${escC(io.today())}"></label>
      ${box('from', 'From', 'For example Mountain View Toyota')}
      ${box('price', 'Price', 'For example 18500', 'inputmode="decimal"')}
      <p class="label" style="margin:0">Paid with</p><div class="chips">${pays.map((p) => `<button class="chip" data-act="carPaid" data-v="${escC(p)}" aria-pressed="${f.paidWith === p}">${escC(p)}</button>`).join('')}</div>
      <div class="chips"><button class="chip" data-act="carPaidOff" aria-pressed="${!!f.paidOff}">${icon('check', 18)} It’s paid off</button></div>
      ${f.paidOff ? `<label class="stack"><span class="label">Paid off on (optional)</span><input class="input" type="date" data-carf="paidOffOn" value="${escC(f.paidOffOn)}" max="${escC(io.today())}"></label>` : ''}</section>
    <section class="card stack"><p class="label" style="margin:0">Insurance (optional)</p>
      ${ins('company', 'Company', 'For example Geico')}${ins('policy', 'Policy number', '')}${ins('phone', 'Agent’s phone', '(423) 555-0100', 'type="tel" inputmode="tel"')}
      <span class="muted small">The insurance bill stays in Money with your other bills.</span></section>`
    : '<button class="btn2" data-act="carMore">More details: plate, VIN, tires, oil, insurance</button>'}
    ${msgC(io.st.carMsg)}
    <button class="btn main" data-act="carSave">Save</button>
    <button class="btn2" data-act="carCancel">Cancel</button></main>`;
}

// ---------- Log service ----------
export function newSvcForm(carId, today, what = [], back = 'car') {
  return { id: null, car: carId, what: [...what], on: today, miles: '', where: null, whereText: '', keepShop: false, cost: '', env: '', file: null, origFile: null, note: '', own: '', back, apptId: '', tx: null, txKey: '' };
}
export function svcFormFrom(r, io, back) {
  const d = r.data;
  return { id: r.id, car: d.car, what: [...d.what], on: d.on, miles: d.miles == null ? '' : String(d.miles), where: d.where?.contactId ? { contactId: d.where.contactId } : null, whereText: d.where?.text || '', keepShop: false, cost: d.cost == null ? '' : String(d.cost), env: d.env || '', file: d.file || null, origFile: d.file?.id || null, note: d.note || '', own: '', back, apptId: d.apptId || '',
    tx: d.tx || null, txKey: d.tx?.key || '', ...(d.tx ? { acct: d.tx.acct } : {}) };
}
// Log service filled in from a card charge (C3: Car service on Balances, or on Today's offer):
// the day, the cost, the card and the charge, and the shop when it's one in her contacts (else
// the store's name typed in). False when she has no car.
export function svcFromCharge(io, c, back) {
  const cx = carCx(io), car = currentCar(io, cx) || cx.live[0];
  if (!car) return false;
  const shops = io.shops(), name = storeName(c.name, shops.map((x) => x.name)), shop = shops.find((x) => x.name === name);
  io.st.carId = car.id; io.st.carMsg = '';
  io.st.svcForm = { ...newSvcForm(car.id, io.today(), [], back), on: c.day > io.today() ? io.today() : c.day, acct: c.acct, paidWith: c.label, txKey: c.key, tx: c.copy, cost: c.amount.toFixed(2),
    ...(shop ? { where: { contactId: shop.id } } : { whereText: c.name, typeShop: true }) };
  io.go('carSvc');
  return true;
}
// Log service's Paid with, above What it cost (Jen, Dec 1): one dropdown with her accounts and cards
// from her bank ("Discover ••4417"), An account that's not listed, and her cash envelopes. With an
// account picked, its charges that could be this one ask "Which of these was it?", and the one she
// taps fills in what it cost.
const svcAcct = (f, accts) => f.acct ?? (accts.find((a) => a.label === f.paidWith)?.id || (f.paidWith ? 'other' : ''));
function payWithHtml(io, f, envs, env, back, typed) {
  const accts = io.bankAccounts ? io.bankAccounts() : [];
  if (!accts.length && !envs.length) return '';
  const acct = env ? '' : svcAcct(f, accts), a = accts.find((x) => x.id === acct);
  const opt = (v, label, on) => `<option value="${escC(v)}"${on ? ' selected' : ''}>${escC(label)}</option>`;
  const sel = `<select class="input" data-svcsel="pay" aria-label="Paid with">${accts.length
    ? `${opt('', 'Pick one', !env && !acct)}<optgroup label="Card or bank">${accts.map((x) => opt('a:' + x.id, x.label, acct === x.id)).join('')}${opt('other', 'An account that’s not listed', acct === 'other')}</optgroup>`
    : opt('', 'Card or bank', !env)}${envs.length ? `<optgroup label="Cash envelope">${envs.map((e) => opt('e:' + e.id, e.name, env?.id === e.id)).join('')}</optgroup>` : ''}</select>`;
  const shop = f.where?.contactId ? io.contactName(f.where.contactId) : typed;
  const found = a && !f.tx && !f.txNone ? cc.serviceCharges(a.charges, { on: f.on || io.today(), today: io.today(), shop, skip: io.held ? io.held() : new Set() }) : [];
  return `<label class="stack"><span class="label">Paid with</span>${sel}</label>
      ${env ? `<p class="muted small" style="margin:0">It comes out of ${escC(env.name)}: ${escC(usdC(env.amount + back))} now.</p>` : ''}
      ${found.length ? `<p class="label" style="margin:0">Which of these was it?</p>${found.map((c) => `<button class="btn2" style="text-align:left" data-act="svcTx" data-k="${escC(c.key)}">${escC(mdy(c.day).slice(0, 5))} · ${escC(c.desc)} · ${escC(usdC(c.amount))}</button>`).join('')}<button class="btn2" data-act="svcTx" data-k="">None of these</button>` : ''}
      ${f.tx ? `<p class="ok" style="margin:0">${escC(keptLine(f.tx))}</p><button class="link" style="min-height:0;padding:0" data-act="svcTxOff">Unlink</button>` : ''}`;
}

export function svcEditHtml(io) {
  const f = io.st.svcForm, cx = carCx(io);
  if (!f) return carPageHtml(io, cx);
  const t = cx.today, mi = cc.mileage(cx.services, f.car);
  const whats = [...cc.CAR_WHATS, ...cc.myWhats(cx.services), ...f.what.filter((w) => !cc.CAR_WHATS.includes(w) && !cc.myWhats(cx.services).includes(w))];
  const used = cc.shopsUsed(cx.services.filter((r) => r.id !== f.id)).filter((w) => w.contactId), shops = io.shops();
  const shopIds = [...new Set([...used.map((w) => w.contactId), ...shops.map((x) => x.id)])].filter((id) => io.contactName(id)).slice(0, 6);
  const typed = (f.whereText || '').trim(), envs = io.envelopes(), env = envs.find((e) => e.id === f.env);
  // Changing one paid from this envelope: what it already took out counts as back in it (it's replaced on Save).
  const was = f.id ? cx.expenses.find((r) => r.id === cc.carExpenseId(f.id)) : null, back = env && was?.data.env === env.id ? was.data.amount : 0;
  const car = carById(cx, f.car);
  const appt = f.apptId ? (io.appts ? io.appts() : []).find((a) => a.id === f.apptId) : null;
  return `<main class="screen">${car && cx.cars.length > 1 ? `<p class="muted" style="margin:0">${escC(car.data.name)}</p>` : ''}
    ${f.apptId && !f.id ? `<p class="ok" style="margin:0">From your appointment${appt ? ` on ${escC(mdy(appt.date))}` : ''}. Add the miles, the cost and the receipt if you have them.</p>` : ''}
    <section class="card stack"><label class="stack"><span class="label">What was done?</span>
      <select class="input" data-svcsel="what" aria-label="What was done?"><option value="">${f.what.length ? 'Add another' : 'Pick one'}</option>${whats.filter((w) => !f.what.includes(w)).map((w) => `<option value="${escC(w)}">${escC(w)}</option>`).join('')}<option value="+">Something else…</option></select></label>
      ${f.what.length ? `<div class="chips">${f.what.map((w) => `<button class="chip" data-act="svcWhat" data-v="${escC(w)}" aria-pressed="true" aria-label="Take off ${escC(w)}">${escC(w)} ✕</button>`).join('')}</div>` : ''}
      ${f.ownOpen || f.own ? `<div class="row" style="flex-wrap:nowrap"><input class="input" data-svcf="own" value="${escC(f.own)}" placeholder="Something else" aria-label="Something else" autocomplete="off"><button class="btn2" style="flex:0 0 auto" data-act="svcWhatAdd">Add</button></div>` : ''}</section>
    <label class="stack"><span class="label">Done on</span><input class="input" type="date" data-svcf="on" value="${escC(f.on || t)}" max="${escC(t)}"><span class="muted small">Today unless you change it, for one done earlier.</span></label>
    <label class="stack"><span class="label">Miles (optional)</span><input class="input" data-svcf="miles" inputmode="numeric" value="${escC(f.miles)}" placeholder="${mi ? 'Last time: ' + escC(cc.milesText(mi.miles)) : 'From the dashboard, like 82410'}" autocomplete="off"></label>
    <section class="card stack"><p class="label" style="margin:0">Where? (optional)</p>
      ${shopIds.length ? `<select class="input" data-svcsel="where" aria-label="Where?"><option value="">Pick a shop</option>${shopIds.map((id) => `<option value="${escC(id)}"${f.where?.contactId === id ? ' selected' : ''}>${escC(io.contactName(id))}</option>`).join('')}<option value="+"${!f.where && (f.typeShop || typed) ? ' selected' : ''}>Type a shop…</option></select>` : ''}
      ${!shopIds.length || (!f.where && (f.typeShop || typed)) ? `<input class="input" data-svcf="whereText" value="${escC(f.whereText)}" placeholder="${shopIds.length ? 'Type the shop' : 'The shop, like Jiffy Lube on Lee Hwy'}" aria-label="The shop" autocomplete="off">` : ''}
      ${typed && !f.where ? `<button class="chip" data-act="svcKeepShop" aria-pressed="${!!f.keepShop}">Also add ${escC(typed)} to my contacts</button>` : ''}</section>
    <section class="card stack">${payWithHtml(io, f, envs, env, back, typed)}
      <label class="stack"><span class="label">What it cost (optional)</span><input class="input" data-svcf="cost" inputmode="decimal" value="${escC(f.cost)}" placeholder="For example 49.99" autocomplete="off"></label>
      <span class="muted small">It shows in Money → Spending under the car.</span></section>
    ${f.file ? `<section class="card stack"><p class="ok" style="margin:0">Receipt photo added.</p><div class="row">${io.fileHtml(f.file, 'Receipt')}<button class="link" data-act="svcPhotoOff">Take it off</button></div></section>` : `<button class="btn2 linkbtn" data-act="svcPhoto">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-svcf="note" value="${escC(f.note)}" placeholder="For example Back brakes have about 6 months" autocomplete="off"></label>
    ${msgC(io.st.carMsg)}
    <button class="btn main" data-act="svcSave">Save</button>
    ${f.id ? '<button class="btn2" data-act="svcRemove">Remove this</button>' : ''}
    <button class="btn2" data-act="svcCancel">Cancel</button></main>`;
}

// ---------- reminders ----------
export function carRemHtml(io, cx) {
  const x = cx.list.find((y) => y.id === io.st.remId);
  if (!x) return carPageHtml(io, cx);
  const r = x.rem, last = cc.lastDone(r, cx.services), car = carById(cx, r.car);
  const notice = cc.CAR_NOTICE.find(([d]) => d === r.notice)?.[1] || 'A week before';
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escC(r.what)}</strong></p>
      ${car ? `<p class="muted" style="margin:0">${escC(car.data.name)}</p>` : ''}
      <p class="${x.days < 0 ? 'bad' : ''}" style="margin:0">${escC(cc.dueText(x))}</p>
      <div class="kv"><span>How often</span><span>${escC(cc.carEveryText(r.months))}</span></div>
      <div class="kv"><span>${last ? 'Last done' : 'Counting from'}</span><span>${escC(mdy(last || r.from))}</span></div>
      <div class="kv"><span>Remind me</span><span>${escC(notice)}${r.push === false ? '' : ', on my phone too'}</span></div>
      ${r.snoozedTo && r.snoozedTo > cx.today && !x.booked ? `<div class="kv"><span>Not now</span><span>Asks again ${escC(mdy(r.snoozedTo))}</span></div>` : ''}</section>
    ${x.booked ? `<section class="card stack"><p class="ok" style="margin:0"><strong>${escC(cc.bookedText(x.booked))}</strong></p>${x.booked.contactId && io.contactName(x.booked.contactId) ? `<p class="muted" style="margin:0">At ${escC(io.contactName(x.booked.contactId))}</p>` : ''}
      <button class="btn2" data-act="carApptOpen" data-id="${escC(x.booked.id)}" data-d="${escC(x.booked.date)}">See the appointment</button>
      <span class="muted small">It won’t remind you on Today while it’s booked. Moving or cancelling the appointment puts this back.</span></section>`
    : cx.canEdit && cx.live.some((c) => c.id === r.car) ? `<button class="btn main" data-act="carAppt" data-id="${escC(x.id)}">${icon('calendar', 24)} Make an appointment</button>` : ''}
    ${cx.canEdit ? `<button class="${x.booked ? 'btn main' : 'btn2'}" data-act="carRemDone" data-id="${escC(x.id)}">Done: log it</button>
      <div class="acts"><button class="btn2" data-act="carSnooze" data-id="${escC(x.id)}">Not now</button><button class="btn2" data-act="remChange" data-id="${escC(x.id)}">Change</button></div>
      <button class="btn2" data-act="remStop" data-id="${escC(x.id)}">Stop reminding me</button>` : ''}</main>`;
}
export function newRemForm(carId, today, services, what = '', back = 'car') {
  const f = { id: null, ...cc.emptyReminder(carId, today), what, other: '', own: '', back };
  if (what) f.from = latestOf(services, carId, what) || today;
  return f;
}
const latestOf = (services, carId, what) => cc.servicesOf(services, carId).find((r) => r.data.what.includes(what))?.data.on || '';
export function remEditHtml(io) {
  const f = io.st.remForm, cx = carCx(io);
  if (!f) return carPageHtml(io, cx);
  const whats = [...new Set([...cc.CAR_WHATS.filter((w) => w !== 'Other'), ...cc.myWhats(cx.services), ...(f.what ? [f.what] : [])])];
  const custom = !cc.CAR_MONTHS.includes(Number(f.months));
  const last = f.what ? latestOf(cx.services, f.car, f.what) : '';
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">Remind me about</p>
      <div class="chips">${whats.map((w) => `<button class="chip" data-act="remWhat" data-v="${escC(w)}" aria-pressed="${f.what === w}">${escC(w)}</button>`).join('')}</div>
      <div class="row" style="flex-wrap:nowrap"><input class="input" data-remf="own" value="${escC(f.own)}" placeholder="Something else, like Tag sticker" aria-label="Something else" autocomplete="off"><button class="btn2" style="flex:0 0 auto" data-act="remWhatAdd">Use it</button></div></section>
    <section class="card stack"><p class="label" style="margin:0">How often?</p>
      <div class="chips">${cc.CAR_MONTHS.map((m) => `<button class="chip" data-act="remMonths" data-m="${m}" aria-pressed="${!custom && Number(f.months) === m}">${escC(cc.carEveryText(m))}</button>`).join('')}<button class="chip" data-act="remMonths" data-m="" aria-pressed="${custom}">Other</button></div>
      ${custom ? `<label class="stack"><span class="label">Every how many months?</span><input class="input" data-remf="months" inputmode="numeric" value="${escC(f.months)}" placeholder="For example 4" autocomplete="off"></label>` : ''}</section>
    <section class="card stack"><label class="stack"><span class="label">Count from</span><input class="input" type="date" data-remf="from" value="${escC(f.from)}"></label>
      <span class="muted small">${last ? `The last ${escC(lowFirst(f.what))} you logged was ${escC(mdy(last))}. Each time you log one, it counts from that day.` : 'Each time you log one, it counts from that day.'}</span>
      ${f.what && /^\d{4}-\d{2}-\d{2}$/.test(f.from) && Number(f.months) >= 1 ? `<p style="margin:0"><strong>Next due ${escC(mdy(cc.dueOn({ ...f, months: Number(f.months) }, cx.services)))}</strong></p>` : ''}</section>
    <section class="card stack"><p class="label" style="margin:0">Remind me</p>
      <div class="chips">${cc.CAR_NOTICE.map(([d, l]) => `<button class="chip" data-act="remNotice" data-d="${d}" aria-pressed="${Number(f.notice) === d}">${escC(l)}</button>`).join('')}</div>
      <button class="chip" data-act="remPush" aria-pressed="${f.push !== false}">On my phone too</button>
      <span class="muted small">It shows on Today and the calendar. A phone reminder says only “Something for your car is coming up.”</span></section>
    ${msgC(io.st.carMsg)}
    <button class="btn main" data-act="remSave">Save</button>
    <button class="btn2" data-act="remCancel">Cancel</button></main>`;
}

// ---------- which bills go with the car ----------
export function carBillsHtml(io, cx) {
  const r = currentCar(io, cx);
  if (!r) return carPageHtml(io, cx);
  const ticked = new Set(r.data.billIds), all = io.bills(), bills = cc.billsForPicking(all), mine = all.filter((b) => ticked.has(b.id));
  return `<main class="screen">
    <section class="card"><p class="label">Bills for ${escC(r.data.name)}</p>
      ${mine.length ? mine.map((b) => { const t = cc.billState(b, cx.today); return `<button class="evrow" data-act="carBillOpen" data-id="${escC(b.id)}"><span class="what">${escC(b.name)} · <span class="money">${escC(usdC(b.amount))}</span><div class="small${t.late ? ' bad' : ' muted'}" style="font-weight:400">${escC(t.text)}</div></span>${chev()}</button>`; }).join('')
        : '<p class="muted" style="margin:0">None yet. Tick the insurance, the tag renewal or a car payment below.</p>'}
      <p class="muted small" style="margin:0.6rem 0 0">They stay in Money with your other bills, with Mark paid.</p></section>
    ${cx.canEdit ? `<section class="card stack"><p class="label" style="margin:0">Which bills go with this car?</p>
      ${bills.length ? `<div class="stack">${bills.map((b) => `<button class="chip" data-act="carBillTick" data-id="${escC(b.id)}" aria-pressed="${ticked.has(b.id)}">${escC(b.name)} · ${escC(usdC(b.amount))}</button>`).join('')}</div>` : '<p class="muted" style="margin:0">No bills in Money yet.</p>'}
      <p class="label" style="margin:0.4rem 0 0">Add a bill</p>
      <button class="btn2" data-act="carBillNew" data-n="Car insurance">+ Car insurance</button>
      <button class="btn2" data-act="carBillNew" data-n="Tag renewal">+ Tag renewal</button>
      <button class="btn2" data-act="carBillNew" data-n="">+ Another bill</button>
      <span class="muted small">It opens Money’s usual bill form, and comes back ticked.</span></section>` : ''}</main>`;
}
// Expenses (Jen, Nov 30): what the car cost, this year and last, each cost opening its service.
export function carSpentHtml(io, cx) {
  const r = currentCar(io, cx);
  if (!r) return carPageHtml(io, cx);
  const y = Number(cx.today.slice(0, 4)), list = cx.expenses.filter((x) => x.data.carId === r.id).sort((a, b) => b.data.date.localeCompare(a.data.date));
  const n = io.st.carSpentN || 10;
  return `<main class="screen">
    <section class="card"><div class="kv"><span>This year</span><span class="money"><strong>${escC(usdC(cc.spentIn(cx.expenses, r.id, y)))}</strong></span></div>
      <div class="kv"><span>Last year</span><span class="money">${escC(usdC(cc.spentIn(cx.expenses, r.id, y - 1)))}</span></div></section>
    <section class="card">${list.length ? list.slice(0, n).map((x) => `<button class="evrow" data-act="svcOpen" data-id="${escC(x.data.carService)}"><span class="what">${escC(x.data.title.split(' · ').slice(1).join(' · ') || 'Car')}<div class="muted small" style="font-weight:400">${escC(mdy(x.data.date))}${x.data.env ? ` · ${escC(io.envelopes().find((e) => e.id === x.data.env)?.name || 'cash')}` : ''}</div></span><span class="money">${escC(usdC(x.data.amount))}</span>${chev()}</button>`).join('')
      + (list.length > n ? '<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="carSpentMore">Show older</button>' : '')
      : '<p class="muted" style="margin:0">Nothing yet. What a service cost shows here when you log it.</p>'}</section>
    <button class="btn2" data-act="carSpentAll">See all your spending in Money</button>
    <p class="muted small">Your own record of what things cost, not financial advice.</p></main>`;
}

// ---------- typing ----------
// Typed text is kept as she types. True if it was one of these boxes.
export function carInput(e, io) {
  const t = e.target, ds = t.dataset, s = io.st;
  if (s.carForm && ds.carf) { s.carForm[ds.carf] = t.value; return true; }
  if (s.carForm && ds.carins) { s.carForm.insurer[ds.carins] = t.value; return true; }
  // Log service's two dropdowns: What was done? adds the one picked (Something else… opens a box),
  // Where? picks a shop (Type a shop… opens a box) (Jen, Dec 1).
  if (s.svcForm && ds.svcsel) {
    const f = s.svcForm, v = t.value;
    if (ds.svcsel === 'pay') {
      const accts = io.bankAccounts ? io.bankAccounts() : [];
      f.env = v.startsWith('e:') ? v.slice(2) : ''; f.acct = v.startsWith('a:') ? v.slice(2) : v === 'other' ? 'other' : '';
      f.paidWith = accts.find((x) => x.id === f.acct)?.label || ''; f.txKey = ''; f.tx = null; f.txNone = false;
      io.render(); return true;
    }
    if (ds.svcsel === 'what') {
      if (v === '+') { f.ownOpen = true; io.render(); globalThis.document?.querySelector('[data-svcf="own"]')?.focus(); return true; }
      if (v && !f.what.includes(v)) f.what = [...f.what, v];
    } else if (v === '+') { f.where = null; f.typeShop = true; io.render(); globalThis.document?.querySelector('[data-svcf="whereText"]')?.focus(); return true; }
    else { f.where = v ? { contactId: v } : null; f.typeShop = false; f.whereText = ''; f.keepShop = false; }
    io.render(); return true;
  }
  if (s.svcForm && ds.svcf) {
    const f = s.svcForm, before = (f.whereText || '').trim();
    f[ds.svcf] = t.value;
    // Typing a shop: the picked contact comes off, and "Also add … to my contacts" shows (or goes).
    if (ds.svcf === 'whereText') { f.where = null; if (!!before !== !!t.value.trim()) { io.render(); const el = document.querySelector('[data-svcf="whereText"]'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } } }
    return true;
  }
  if (s.remForm && ds.remf) { s.remForm[ds.remf] = t.value; return true; }
  return false;
}

// ---------- taps ----------
export const carTapNames = ['carNew', 'carOpen', 'carAbout', 'carChange', 'carMore', 'carPaid', 'carPaidOff', 'carSave', 'carCancel', 'carGone', 'carBackOn', 'carRemove', 'carCopy', 'carHistory', 'carHistMore', 'carSpent', 'carSpentMore', 'carSpentAll',
  'svcNew', 'svcOpen', 'svcWhat', 'svcWhatAdd', 'svcShop', 'svcKeepShop', 'svcEnv', 'svcTx', 'svcTxOff', 'svcPhoto', 'svcPhotoOff', 'svcSave', 'svcRemove', 'svcCancel',
  'carAskYes', 'carAskOther', 'carAskNo', 'remNew', 'carRemOpen', 'carRemDone', 'carSnooze', 'remChange', 'remStop', 'remWhat', 'remWhatAdd', 'remMonths', 'remNotice', 'remPush', 'remSave', 'remCancel',
  'carBills', 'carBillTick', 'carBillNew', 'carBillOpen', 'carAddService', 'carAppt', 'carApptNew', 'carApptOpen', 'carLinkPick', 'carLinkNo'];
// The taps that change her information (a helper's phone that's only looking can't).
export const carEditTaps = ['carNew', 'carChange', 'carSave', 'carGone', 'carBackOn', 'carRemove', 'svcNew', 'svcSave', 'svcRemove', 'svcPhoto', 'carAskYes', 'carAskOther', 'remNew', 'carRemDone', 'carSnooze', 'remChange', 'remStop', 'remSave', 'carBillTick', 'carBillNew', 'carAddService', 'carAppt', 'carApptNew', 'carLinkPick'];

// After a service is saved: what was done that has no reminder yet, to offer one (once).
const ASKABLE = new Set(['Oil change', 'Tire rotation', 'Inspection', 'Battery', 'Brakes', 'New tires']);
function toOffer(io, s) {
  const has = new Set(io.reminders().filter((r) => r.data.car === s.car && !r.data.stopped).map((r) => r.data.what));
  return s.what.filter((w) => ASKABLE.has(w) && !has.has(w));
}

// One tap. d: the button's data-* values. Returns true when it was one of these.
export async function carAct(act, d, io) {
  const s = io.st, cx = () => carCx(io), msg = (m) => { s.carMsg = m; io.render(); return true; };
  const carRec = () => carById(cx(), s.carId) || currentCar(io, cx());
  switch (act) {
    // ---- the car ----
    case 'carOpen': s.carId = d.id; s.carAsk = s.carAsk?.car === d.id ? s.carAsk : null; io.go('car'); return true;
    case 'carNew': s.carForm = newCarForm('car'); s.carMsg = ''; io.go('carEdit'); return true;
    case 'carAbout': io.go('carAbout'); return true;
    case 'carChange': { const r = carRec(); if (!r) return true; s.carForm = carFormFrom(r, 'carAbout'); io.started?.(s.carForm); s.carMsg = ''; io.go('carEdit'); return true; }
    case 'carMore': s.carForm.more = true; io.render(); return true;
    case 'carPaidOff': s.carForm.paidOff = !s.carForm.paidOff; io.render(); return true;
    case 'carPaid': s.carForm.paidWith = s.carForm.paidWith === d.v ? '' : d.v; io.render(); return true;
    case 'carCancel': { const back = s.carForm?.back || 'car'; s.carForm = null; s.carMsg = ''; io.go(back === 'add' ? 'add' : back); return true; }
    case 'carSave': {
      const f = s.carForm, { car, error } = cc.cleanCar(f, io.today());
      if (error) return msg(error);
      const was = f.id ? carById(cx(), f.id) : null;
      if (was) { car.billIds = was.data.billIds; car.gone = was.data.gone; } // ticked on the Bills page; Sold or gone on About
      const id = await io.save('cars', f.id, car, f);
      s.carId = id; s.carForm = null; s.carMsg = '';
      io.go(was ? 'carAbout' : 'car');
      if (was) io.undo(`Saved ${car.name}.`, async () => { await io.save('cars', id, was.data); io.render(); });
      else io.toast(`${car.name} added. Log a service, or add a reminder for the next one.`);
      io.changed(); return true;
    }
    case 'carGone': case 'carBackOn': {
      const r = carRec(); if (!r) return true;
      const before = r.data, gone = act === 'carGone' ? io.today() : '';
      await io.save('cars', r.id, { ...before, gone });
      io.changed(); io.go('car');
      io.undo(gone ? `${before.name} is under Past cars, with its history. Its reminders are off.` : `${before.name} is back with your cars.`, async () => { await io.save('cars', r.id, before); io.changed(); io.render(); });
      return true;
    }
    case 'carRemove': {
      const r = carRec(); if (!r) return true;
      const svc = io.services().filter((x) => x.data.car === r.id), rems = io.reminders().filter((x) => x.data.car === r.id);
      const parts = [svc.length && `${svc.length} service${svc.length === 1 ? '' : 's'}`, rems.length && `${rems.length} reminder${rems.length === 1 ? '' : 's'}`].filter(Boolean);
      if (!io.confirm(`Remove ${r.data.name}${parts.length ? ` and its ${parts.join(' and ')}` : ''}? Sold or gone keeps them instead.`)) return true;
      const backs = [];
      for (const x of svc) { backs.push(await io.setExpense(x.id, null)); await io.remove('car_service', x.id); }
      for (const x of rems) await io.remove('car_reminders', x.id);
      await io.remove('cars', r.id);
      s.carId = null; io.changed(); io.go('car');
      io.undo(`Removed ${r.data.name}.`, async () => {
        await io.save('cars', r.id, r.data);
        for (const x of svc) await io.save('car_service', x.id, x.data);
        for (const x of rems) await io.save('car_reminders', x.id, x.data);
        for (const b of backs) await b();
        s.carId = r.id; io.changed(); io.render();
      }, svc.map((x) => x.data.file).filter(Boolean));
      return true;
    }
    case 'carCopy': io.copy(d.v); return true;
    case 'carHistory': s.carHistN = 5; io.go('carHistory'); return true;
    case 'carHistMore': s.carHistN = (s.carHistN || 5) + 5; io.render(); return true;
    case 'carSpent': s.carSpentN = 10; io.go('carSpent'); return true;
    case 'carSpentMore': s.carSpentN = (s.carSpentN || 10) + 10; io.render(); return true;
    case 'carSpentAll': io.openSpending(); return true;

    // ---- Log service ----
    case 'carAddService': {
      // Add → Car service: her car's form, or add the car first.
      const c = cx(), r = c.live.length === 1 ? c.live[0] : null;
      if (!c.live.length) { s.carForm = newCarForm('add'); s.carMsg = ''; io.toast('Add your car first. Then log the service.'); io.go('carEdit'); return true; }
      if (!r) { io.go('car'); io.toast('Pick the car, then Log service.'); return true; }
      s.carId = r.id; s.svcForm = newSvcForm(r.id, io.today(), [], 'add'); s.carMsg = ''; io.go('carSvc'); return true;
    }
    case 'svcNew': s.carId = d.car || s.carId; s.svcForm = newSvcForm(d.car || s.carId, io.today(), [], s.screen === 'carHistory' ? 'carHistory' : 'car'); s.carMsg = ''; io.go('carSvc'); return true;
    case 'svcOpen': { const r = io.services().find((x) => x.id === d.id); if (!r) return true; s.carId = r.data.car; s.svcForm = svcFormFrom(r, io, ['carHistory', 'carSpent'].includes(s.screen) ? s.screen : 'car'); io.started?.(s.svcForm); s.carMsg = ''; io.go('carSvc'); return true; }
    case 'svcWhat': { const f = s.svcForm; f.what = f.what.includes(d.v) ? f.what.filter((w) => w !== d.v) : [...f.what, d.v]; io.render(); return true; }
    case 'svcWhatAdd': { const f = s.svcForm, w = String(f.own || '').trim().replace(/\s+/g, ' ').slice(0, 30); if (w && !f.what.includes(w)) f.what.push(w); f.own = ''; f.ownOpen = false; io.render(); return true; }
    case 'svcShop': { const f = s.svcForm; f.where = f.where?.contactId === d.id ? null : { contactId: d.id }; if (f.where) f.whereText = ''; io.render(); return true; }
    case 'svcKeepShop': s.svcForm.keepShop = !s.svcForm.keepShop; io.render(); return true;
    case 'svcEnv': s.svcForm.env = d.e || ''; io.render(); return true;
    case 'svcTx': {
      const f = s.svcForm, a = (io.bankAccounts ? io.bankAccounts() : []).find((x) => x.id === f.acct), c = a?.charges.find((x) => x.key === d.k);
      // The charge is kept with the service (C3), so it's never used for anything else.
      if (c) { f.txKey = c.key; f.tx = { key: c.key, acct: a.id, amount: -c.amount, day: c.day, ...(c.pending ? { pending: true } : {}), desc: c.desc, label: a.label }; f.cost = c.amount.toFixed(2); } else f.txNone = true;
      io.render(); return true;
    }
    case 'svcTxOff': { const f = s.svcForm; f.tx = null; f.txKey = ''; f.txNone = false; io.render(); return true; }
    case 'svcPhoto': { const f = await io.photo(); if (f) { if (s.svcForm.file && s.svcForm.file.id !== s.svcForm.origFile) io.dropFile(s.svcForm.file); s.svcForm.file = f; io.render(); } return true; }
    case 'svcPhotoOff': { const f = s.svcForm; if (f.file && f.file.id !== f.origFile) io.dropFile(f.file); f.file = null; io.render(); return true; }
    case 'svcCancel': {
      const f = s.svcForm, back = f?.back || 'car';
      if (f?.file && f.file.id !== f.origFile) io.dropFile(f.file);
      s.svcForm = null; s.carMsg = ''; io.go(back === 'add' ? 'car' : back); return true;
    }
    case 'svcSave': {
      const f = s.svcForm, typed = (f.whereText || '').trim();
      const { service, error } = cc.cleanService({ ...f, where: f.where || (typed ? { text: typed } : null) }, io.today());
      if (error) return msg(error);
      // "Also add … to my contacts": a Business contact, and the service points at it.
      if (!f.where && typed && f.keepShop) service.where = { contactId: await io.addContact(typed.slice(0, 60)) };
      const was = f.id ? io.services().find((x) => x.id === f.id) : null;
      const id = await io.save('car_service', f.id, service, f);
      const car = carById(cx(), service.car);
      const putBack = await io.setExpense(id, cc.serviceExpense(id, service, car?.data.name || 'Car'));
      // A photo taken off or replaced: kept until the Undo is gone, then removed.
      const oldFile = was?.data.file && was.data.file.id !== service.file?.id ? was.data.file : null;
      s.svcForm = null; s.carMsg = ''; s.carId = service.car;
      const offer = was ? [] : toOffer(io, service);
      s.carAsk = offer.length ? { car: service.car, whats: offer, from: service.on } : null;
      io.changed(); io.go(['carHistory', 'carSpent'].includes(f.back) ? f.back : 'car');
      const env = service.env && io.envelopes().find((e) => e.id === service.env);
      const what = cc.whatText(service.what);
      if (was) io.undo(`Changed ${what}.`, async () => { await io.save('car_service', id, was.data); await putBack(); io.changed(); io.render(); }, oldFile ? [oldFile] : []);
      else io.undo(`Logged ${what}${service.cost ? `, ${usdC(service.cost)}${env ? ` from ${env.name}` : ''}` : ''}.`, async () => { await io.remove('car_service', id); await putBack(); if (service.file) io.dropFile(service.file); s.carAsk = null; io.changed(); io.render(); });
      return true;
    }
    case 'svcRemove': {
      const f = s.svcForm, r = f && io.services().find((x) => x.id === f.id);
      if (!r) return true;
      if (f.file && f.file.id !== f.origFile) io.dropFile(f.file);
      const putBack = await io.setExpense(r.id, null);
      await io.remove('car_service', r.id);
      s.svcForm = null; io.changed(); io.go(['carHistory', 'carSpent'].includes(f.back) ? f.back : 'car');
      io.undo(`Removed ${cc.whatText(r.data.what)} on ${mdy(r.data.on)}.`, async () => { await io.save('car_service', r.id, r.data); await putBack(); io.changed(); io.render(); }, r.data.file ? [r.data.file] : []);
      return true;
    }

    // ---- "Remind you about the next oil change?" after logging one ----
    case 'carAskYes': {
      const a = s.carAsk; if (!a) return true;
      const what = a.whats.shift(), { reminder } = cc.cleanReminder({ ...cc.emptyReminder(a.car, a.from), what, months: Number(d.m) });
      const id = await io.save('car_reminders', null, reminder);
      if (!a.whats.length) s.carAsk = null;
      io.changed(); io.render();
      io.undo(`${what}: ${lowFirst(cc.carEveryText(reminder.months))}. Next due ${mdy(cc.dueOn(reminder, io.services()))}.`, async () => { await io.remove('car_reminders', id); io.changed(); io.render(); });
      return true;
    }
    case 'carAskOther': { const a = s.carAsk; if (!a) return true; const what = a.whats.shift(); if (!a.whats.length) s.carAsk = null; s.remForm = newRemForm(a.car, io.today(), io.services(), what); s.carMsg = ''; io.go('carRemEdit'); return true; }
    case 'carAskNo': { const a = s.carAsk; if (a) { a.whats.shift(); if (!a.whats.length) s.carAsk = null; } io.render(); return true; }

    // ---- reminders ----
    case 'remNew': s.remForm = newRemForm(d.car || s.carId, io.today(), io.services()); s.carMsg = ''; io.go('carRemEdit'); return true;
    case 'carRemOpen': { const r = io.reminders().find((x) => x.id === d.id); if (!r) return true; s.remId = d.id; s.carId = r.data.car; io.go('carRem'); return true; }
    case 'carRemDone': {
      const r = io.reminders().find((x) => x.id === d.id); if (!r) return true;
      s.carId = r.data.car; s.svcForm = newSvcForm(r.data.car, io.today(), [r.data.what]); s.carMsg = ''; io.go('carSvc'); return true;
    }
    case 'carSnooze': {
      const r = io.reminders().find((x) => x.id === d.id); if (!r) return true;
      const to = addDays(io.today(), cc.carNotDone);
      await io.save('car_reminders', r.id, { ...r.data, snoozedTo: to });
      io.changed(); io.render();
      io.undo(`${r.data.what}: asks again ${mdy(to)}.`, async () => { await io.save('car_reminders', r.id, r.data); io.changed(); io.render(); });
      return true;
    }
    case 'remChange': { const r = io.reminders().find((x) => x.id === d.id); if (!r) return true; s.remForm = { ...cc.emptyReminder(r.data.car, io.today()), ...r.data, id: r.id, own: '', back: 'carRem' }; io.started?.(s.remForm); s.carMsg = ''; io.go('carRemEdit'); return true; }
    case 'remStop': {
      const r = io.reminders().find((x) => x.id === d.id); if (!r) return true;
      await io.save('car_reminders', r.id, { ...r.data, stopped: true });
      io.changed(); io.go('car');
      io.undo(`Stopped reminding you about ${lowFirst(r.data.what)}.`, async () => { await io.save('car_reminders', r.id, r.data); io.changed(); io.render(); });
      return true;
    }
    case 'remWhat': { const f = s.remForm; f.what = d.v; if (!f.id) f.from = latestOf(io.services(), f.car, d.v) || io.today(); io.render(); return true; }
    case 'remWhatAdd': { const f = s.remForm, w = String(f.own || '').trim().replace(/\s+/g, ' ').slice(0, 30); if (w) { f.what = w; f.own = ''; } io.render(); return true; }
    case 'remMonths': s.remForm.months = d.m ? Number(d.m) : ''; io.render(); return true;
    case 'remNotice': s.remForm.notice = Number(d.d); io.render(); return true;
    case 'remPush': s.remForm.push = s.remForm.push === false; io.render(); return true;
    case 'remCancel': { const back = s.remForm?.back || 'car'; s.remForm = null; s.carMsg = ''; io.go(back); return true; }
    case 'remSave': {
      const f = s.remForm, { reminder, error } = cc.cleanReminder(f);
      if (error) return msg(error);
      const was = f.id ? io.reminders().find((x) => x.id === f.id) : null;
      if (was) reminder.snoozedTo = was.data.snoozedTo && was.data.from === reminder.from && was.data.months === reminder.months ? was.data.snoozedTo : '';
      const id = await io.save('car_reminders', f.id, reminder, f);
      s.remForm = null; s.carMsg = ''; s.remId = id;
      io.changed(); io.go(was ? 'carRem' : 'car');
      const due = mdy(cc.dueOn(reminder, io.services()));
      if (was) io.undo(`Saved. Next due ${due}.`, async () => { await io.save('car_reminders', id, was.data); io.changed(); io.render(); });
      else io.undo(`${reminder.what}: ${lowFirst(cc.carEveryText(reminder.months))}. Next due ${due}.`, async () => { await io.remove('car_reminders', id); io.changed(); io.render(); });
      return true;
    }

    // ---- shop appointments (C2) ----
    case 'carAppt': {
      const x = cx().list.find((y) => y.id === d.id); if (!x) return true;
      io.newAppt({ title: x.rem.what, contactId: lastShop(io, x.rem.car, x.rem.what), date: cc.apptDay(x.due, io.today()), car: x.rem.car, carReminder: x.id });
      return true;
    }
    case 'carApptNew': { const id = d.car || s.carId; io.newAppt({ title: '', contactId: lastShop(io, id, ''), date: io.today(), car: id, carReminder: '' }); return true; }
    case 'carApptOpen': io.openAppt(d.id, d.d); return true;
    case 'carLinkPick': {
      const a = s.carLinkAsk; if (!a) return true;
      s.carLinkAsk = null;
      const rem = d.r ? io.reminders().find((x) => x.id === d.r) : null;
      await io.linkAppt(a.id, rem ? rem.data.car : a.car, rem ? rem.id : '');
      io.changed(); io.render();
      io.toast(rem ? `Linked to ${lowFirst(rem.data.what)}. When it’s done, you can log it.` : 'Linked to your car. When it’s done, you can log it.');
      return true;
    }
    case 'carLinkNo': s.carLinkAsk = null; io.render(); return true;

    // ---- bills ----
    case 'carBills': io.go('carBills'); return true;
    case 'carBillTick': {
      const r = carRec(); if (!r) return true;
      const ids = r.data.billIds.includes(d.id) ? r.data.billIds.filter((x) => x !== d.id) : [...r.data.billIds, d.id];
      await io.save('cars', r.id, { ...r.data, billIds: ids }); io.render(); return true;
    }
    case 'carBillNew': { const r = carRec(); if (r) io.newBill(d.n || '', r.id); return true; }
    case 'carBillOpen': io.openBill(d.id); return true;
    default: return false;
  }
}
// A bill saved from "+ Car insurance" comes back ticked on the car it was added for.
export async function carBillSaved(io, carId, billId) {
  const r = io.cars().find((x) => x.id === carId);
  if (!r || r.data.billIds.includes(billId)) return;
  await io.save('cars', r.id, { ...r.data, billIds: [...r.data.billIds, billId] });
}

// ---------- shop appointments (C2) ----------
// The shop she used last for this (or for anything on this car), if it's one of her contacts.
function lastShop(io, carId, what) {
  const svc = cc.servicesOf(io.services(), carId), mine = what ? svc.filter((r) => r.data.what.includes(what)) : [];
  for (const list of [mine, svc]) { const w = cc.shopsUsed(list).find((x) => x.contactId && io.contactName(x.contactId)); if (w) return w.contactId; }
  return null;
}
// A car appointment that happened ("Did it happen? Yes", or Done on it): Log service, filled in
// with the car, the shop, the day and what was due. Cancel leaves the appointment done.
// appt: { id, date, car, carReminder, contactId }
export function carApptLog(io, appt) {
  const s = io.st, car = io.cars().find((r) => r.id === appt.car && !r.data.gone) || cc.liveCars(io.cars())[0];
  if (!car) return false;
  const rem = appt.carReminder ? io.reminders().find((x) => x.id === appt.carReminder) : null;
  const f = newSvcForm(car.id, io.today(), rem ? [rem.data.what] : [], 'car');
  f.on = appt.date <= io.today() ? appt.date : io.today();
  if (appt.contactId && io.contactName(appt.contactId)) f.where = { contactId: appt.contactId };
  f.apptId = appt.id;
  s.carId = car.id; s.svcForm = f; s.carMsg = '';
  io.go('carSvc');
  return true;
}
// "Is this for your car?" (once, right after she saves an appointment with a shop she's had car
// service from). True if it should be asked: she has a car, and the contact is one of its shops.
export function carLinkWanted(io, contactId) {
  if (!contactId) return null;
  const live = cc.liveCars(io.cars());
  if (!live.length) return null;
  const used = cc.shopsUsed(io.services().filter((r) => live.some((c) => c.id === r.data.car)));
  if (!used.some((w) => w.contactId === contactId)) return null;
  const svc = io.services().filter((r) => r.data.where?.contactId === contactId).sort((a, b) => b.data.on.localeCompare(a.data.on))[0];
  return live.find((c) => c.id === svc?.data.car)?.id || live[0].id;
}
export function carLinkAskHtml(io) {
  const a = io.st.carLinkAsk; if (!a) return '';
  const cx = carCx(io), car = carById(cx, a.car);
  const rems = cx.list.filter((x) => x.rem.car === a.car && !x.booked);
  return `<section class="card note stack" style="margin-top:0"><strong>Is this for ${escC(car?.data.name || 'your car')}?</strong>
    <span class="small">Then “Did it happen?” opens Log service for it.</span>
    <div class="chips">${rems.map((x) => `<button class="chip" data-act="carLinkPick" data-r="${escC(x.id)}">${escC(x.rem.what)}</button>`).join('')}<button class="chip" data-act="carLinkPick" data-r="">${rems.length ? 'Something else' : 'Yes'}</button></div>
    <button class="btn2" data-act="carLinkNo">No thanks</button></section>`;
}
