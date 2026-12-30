// Money math (Phase 4). These are estimates to help her plan, not advice.
//
// A bill (table 'bills'), Fix 8:
//   { name, amount, varies, every (months: 1, 2, 3, 6 or 12), rule (recurrence, Fix 10),
//     nextDue: 'YYYY-MM-DD', payeeId, notes, statementName, payments: [{ due, paidOn, amount }] }
// A card (table 'accounts', kind 'card'). Its payment shows with the bills, so it's never typed twice:
//   { kind: 'card', name, last4, apr, promoApr, promoEnds, dueDay (1-28 | -1), minPayment,
//     plannedPayment, nextDue, notes, statementName, limit (credit limit, dollars, optional),
//     payments: [{ due, paidOn, amount }], and (Phase 15, all optional) cashBack (%), storeName and
//     storePct (one store discount), closeDay (the statement's closing day, 1-28 | -1) }
// A payment made by check (session 3a) also keeps `check`: the id of its record in 'checks', so
// the check is never typed twice, and cancelling the check puts the bill back to Due.
// A payment marked paid from "Payment found" (session 6b) keeps `tx`: the bank charge it was
// ({ key, acct, amount, day, pending }), so that charge is never offered for anything else.
// Each payment has an `id` (core/payments.js), so two for the same due date are never mixed up.
// statementName (Phase 9, optional): how the bill shows on her bank statement, like DUKE ENERGY,
// so a matching charge in her bank balances can say "Looks paid". Still only her tap marks it paid.
// Every bill is marked paid by hand: no autopay, no reminders. Paid or Due is worked out from
// the payments, never stored. Marking paid adds a payment and moves nextDue forward.
import { addDays, daysBetween, parseISO, toISO, daysInMonth } from './dates.js';
import { nextAfter } from './recurrence.js';
import { cleanRewards } from './whichcard.js';
import { withIds, addPayment, herPayment, nearDay, sameCharge, CARD_MATCH_DAYS } from './payments.js';

const round2 = (v) => Math.round(v * 100) / 100;
const USD0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const USD2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
// "$118", "$131.20", "$1,200": cents only when there are some. usd2 always shows them.
export const usd = (v) => (Math.round((v || 0) * 100) % 100 ? USD2 : USD0).format(v || 0);
export const usd2 = (v) => USD2.format(v || 0);
export const EVERY_CHOICES = [[1, 'Every month'], [2, 'Every 2 months'], [3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Every year']];
export const everyText = (n) => (EVERY_CHOICES.find(([m]) => m === n) || [0, `Every ${n} months`])[1];

// The same day n months later; the 31st lands on the last day of shorter months.
export function addMonths(iso, n, day = parseISO(iso).d) {
  const a = parseISO(iso), i = a.m - 1 + n;
  const y = a.y + Math.floor(i / 12), m = ((i % 12) + 12) % 12 + 1;
  const dim = daysInMonth(y, m);
  return toISO(y, m, day === -1 ? dim : Math.min(day, dim));
}

// The first date on or after `from` that falls on day-of-month `day` (-1 = last day).
export function nextOnDay(from, day) {
  const a = parseISO(from);
  const here = addMonths(toISO(a.y, a.m, 1), 0, day);
  return here >= from ? here : addMonths(toISO(a.y, a.m, 1), 1, day);
}

// ---- cleaning what the forms send. Each returns { record } or { error } in her words. ----
// One way to read a typed amount on every money form (session 7, tidy-up H): "$1,200.50",
// "1200.5" and " 40 " all read the same. An empty box reads as 0; anything else that isn't a
// number reads as NaN.
export const readAmount = (v) => Number(String(v ?? '').replace(/[$,\s]/g, ''));
const money = (v) => { const n = String(v ?? '').trim() === '' ? NaN : readAmount(v); return Number.isFinite(n) ? round2(n) : NaN; };
const text = (v, max) => String(v || '').trim().slice(0, max);
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const cleanTx = (t) => (t && typeof t.key === 'string' && typeof t.acct === 'string' && typeof t.amount === 'number' && isDate(t.day)
  ? { tx: { key: t.key.slice(0, 200), acct: t.acct.slice(0, 120), amount: round2(t.amount), day: t.day, ...(t.pending ? { pending: true } : {}) } } : {});
const cleanPayments = (list) => (list || []).filter((p) => isDate(p.due) && isDate(p.paidOn) && p.amount >= 0)
  .map((p) => ({ ...(typeof p.id === 'string' && p.id ? { id: p.id.slice(0, 260) } : {}), due: p.due, paidOn: p.paidOn, amount: round2(p.amount), ...(typeof p.check === 'string' && p.check ? { check: p.check } : {}), ...cleanTx(p.tx), ...(cleanTx(p.out).tx ? { out: cleanTx(p.out).tx } : {}), ...(p.auto === true ? { auto: true } : {}) })).slice(-36);

export function emptyBill(today) {
  return { name: '', amount: '', varies: false, every: 1, nextDue: today, payeeId: '', notes: '', statementName: '', payments: [] };
}

export function cleanBill(b) {
  const name = text(b.name, 60);
  if (!name) return { error: 'Type the name of the bill first, like Electric.' };
  const amount = money(b.amount);
  if (!(amount > 0 && amount < 100000)) return { error: b.varies ? 'Type about how much it usually is.' : 'Type how much it is.' };
  const every = [1, 2, 3, 6, 12].includes(Number(b.every)) ? Number(b.every) : 1;
  if (!isDate(b.nextDue)) return { error: 'Pick the day it’s due next.' };
  return { record: {
    name, amount, varies: !!b.varies, every, nextDue: b.nextDue,
    rule: { freq: 'monthly', interval: every, anchor: b.nextDue },
    payeeId: b.payeeId || '', notes: text(b.notes, 300), statementName: text(b.statementName, 40), payments: cleanPayments(b.payments),
  } };
}

export function emptyCard(today) {
  return { kind: 'card', name: '', last4: '', apr: '', promoApr: '', promoEnds: '', dueDay: Number(today.slice(8)) > 28 ? -1 : Number(today.slice(8)), minPayment: '', plannedPayment: '', limit: '', nextDue: '', notes: '', statementName: '', payments: [] };
}

export function cleanCard(c, today) {
  const name = text(c.name, 40);
  if (!name) return { error: 'Type the card’s name, like Discover.' };
  const last4 = String(c.last4 || '').replace(/\D/g, '');
  if (last4 && last4.length !== 4) return { error: 'Type only the last 4 numbers of the card, or leave it empty.' };
  const apr = money(c.apr);
  if (!(apr >= 0 && apr < 100)) return { error: 'Type the card’s interest rate (APR), like 24.99. It’s on the statement.' };
  const hasPromo = String(c.promoApr ?? '') !== '' || !!c.promoEnds;
  const promoApr = hasPromo ? money(c.promoApr || 0) : null;
  if (hasPromo && !(promoApr >= 0 && promoApr < 100)) return { error: 'Type the special rate, like 0.' };
  if (hasPromo && !isDate(c.promoEnds)) return { error: 'Pick the day the special rate ends.' };
  // The deal's kind (Jen, Dec 1): a plain 0% until the date ('plain'), or "no interest if paid in
  // full by" the date ('deferred': store cards; if any is left, all the interest comes back). And
  // what it covers: new purchases, a balance she moved over, or both.
  const promoKind = c.promoKind === 'deferred' ? 'deferred' : 'plain';
  const promoFor = ['purchases', 'transfers', 'both'].includes(c.promoFor) ? c.promoFor : 'purchases';
  const dueDay = Number(c.dueDay);
  if (!(dueDay === -1 || (dueDay >= 1 && dueDay <= 28))) return { error: 'Pick the day the payment is due each month.' };
  const minPayment = money(c.minPayment);
  if (!(minPayment >= 0 && minPayment < 100000)) return { error: 'Type the minimum payment. It’s on the statement.' };
  const planned = String(c.plannedPayment ?? '') === '' ? null : money(c.plannedPayment);
  if (planned != null && !(planned >= 0 && planned < 100000)) return { error: 'Type what you plan to pay, or leave it empty.' };
  const limit = String(c.limit ?? '') === '' ? null : money(c.limit);
  if (limit != null && !(limit > 0 && limit < 1000000)) return { error: 'Type the credit limit in dollars, like 5000, or leave it empty.' };
  // Rewards and the statement's closing day (Phase 15, Which card should I use?), all optional.
  const rw = cleanRewards(c);
  if (rw.error) return { error: rw.error };
  // A new due day moves the next due date; otherwise it stays where Mark paid put it.
  const nextDue = isDate(c.nextDue) && Number(c.nextDue.slice(8)) === (dueDay === -1 ? daysInMonth(+c.nextDue.slice(0, 4), +c.nextDue.slice(5, 7)) : dueDay)
    ? c.nextDue : nextOnDay(today, dueDay);
  return { record: {
    kind: 'card', name, last4, apr, promoApr: hasPromo ? promoApr : null, promoEnds: hasPromo ? c.promoEnds : '', ...(hasPromo ? { promoKind, promoFor } : {}),
    dueDay, minPayment, plannedPayment: planned, ...(limit != null ? { limit } : {}), nextDue,
    ...(rw.cashBack != null ? { cashBack: rw.cashBack } : {}), ...(rw.storeName ? { storeName: rw.storeName, storePct: rw.storePct } : {}), ...(rw.closeDay != null ? { closeDay: rw.closeDay } : {}), notes: text(c.notes, 300), statementName: text(c.statementName, 40), payments: cleanPayments(c.payments),
  } };
}

// ---- bills and card payments as one list ----
// payable = { id, table, card, name, amount, varies, nextDue, rule, payments, record, owesNothing }
// owed (optional): card id -> what her bank says she owes on it now (her phones only, when the
// card is linked and its bank is up to date). Owing nothing, the card has no payment due (Jen,
// Nov 30: no minimum on a $0 balance); owing less than the payment, the payment is what she owes.
export function payables(bills, cards, owed = {}) {
  const out = [];
  for (const r of bills) {
    const b = r.data;
    out.push({ id: r.id, table: 'bills', card: false, name: b.name, amount: b.amount, varies: b.varies, nextDue: b.nextDue, rule: b.rule || { freq: 'monthly', interval: b.every || 1, anchor: b.nextDue }, payments: withIds(b.payments || []), record: b });
  }
  for (const r of cards) {
    const c = r.data;
    if (c.kind !== 'card' || !c.nextDue) continue;
    const pay = c.plannedPayment ?? c.minPayment, o = owed[r.id];
    const known = typeof o === 'number', nothing = known && o < 0.01;
    out.push({ id: r.id, table: 'accounts', card: true, name: c.name + (/card$/i.test(c.name) ? '' : ' card'), amount: known && !nothing ? Math.min(pay, round2(o)) : pay, varies: false, planned: c.plannedPayment != null, nextDue: c.nextDue, rule: { freq: 'monthly', byMonthDay: c.dueDay, anchor: c.nextDue }, payments: withIds(c.payments || []), record: c, ...(nothing ? { owesNothing: true } : {}) });
  }
  return out;
}

export const lastPayment = (p) => (p.payments?.length ? p.payments[p.payments.length - 1] : null);

// What a row shows: a varying bill says "about" the last amount paid.
export function expected(p) {
  if (p.varies) return { amount: lastPayment(p)?.amount ?? p.amount, about: true };
  return { amount: p.amount, about: false };
}

// The due dates of a bill from its next due date on, up to `to` (at most 60).
// A card she owes nothing on has none.
export function dueDates(p, to) {
  const out = [];
  if (p.owesNothing) return out;
  for (let d = p.nextDue, i = 0; d && d <= to && i < 60; d = nextAfter(p.rule, d), i++) out.push(d);
  return out;
}

// A card she owed nothing on when its due date passed: the next due date after today, with no
// payment added (nothing was paid; nothing was owed). Null when it doesn't need moving.
export function skipPastDue(record, rule, todayISO) {
  if (!record.nextDue || record.nextDue >= todayISO) return null;
  let d = record.nextDue;
  for (let i = 0; d && d < todayISO && i < 60; i++) d = nextAfter(rule, d) || addMonths(d, 1);
  return d && d !== record.nextDue ? { ...record, nextDue: d } : null;
}

// She says she owed nothing on a card this time (Jen, Dec 15: a $0 card with no live balance
// stayed due, and Paid wouldn't take $0): the card moves to its next due date, with no payment
// kept, as when her bank shows $0. Returns the new record; never changes the old one.
export function skipDue(record, rule) {
  if (!record.nextDue) return record;
  return { ...record, nextDue: nextAfter(rule, record.nextDue) || addMonths(record.nextDue, 1) };
}

// Marks the current due date paid. Returns the new record; never changes the old one.
// extra.check: the check it was paid with (its record id in 'checks'). extra.tx: the bank charge
// it was (session 6b), kept only when it wasn't paid by check.
export function markPaid(record, rule, paidOn, amount, extra = {}) {
  const pay = { due: record.nextDue, paidOn, amount: round2(amount), ...(extra.check ? { check: extra.check } : cleanTx(extra.tx)), ...(extra.auto ? { auto: true } : {}) };
  return { ...record, payments: addPayment(record.payments, pay).slice(-36), nextDue: nextAfter(rule, record.nextDue) || addMonths(record.nextDue, 1) };
}

// A card payment her card's own bank account shows (Jen, Dec 1: "if she doesn't mark it through
// bills, log it from the payment row"). row: { day, amount (dollars paid), tx (as kept on a payment) }.
// Returns the card's new record, or null when nothing changes:
// - a row already kept on a payment: nothing;
// - a pending row kept before, now posted (same account, within $1, within 10 days): the payment
//   keeps the posted row instead, and the bank's amount when Lifehack logged it;
// - a payment she marked with no bank row, within 10 days and about the same amount ($1, or 5% if
//   she rounded it; the Dec 29 review, M3): it keeps this row, and her amount. A different amount
//   is another payment;
// - a payment matched to the money leaving her checking, the same amount within $1 and 10 days: it
//   keeps this row as tx and the checking charge as `out`, so one payment is never logged twice;
// - a row more than 10 days before her latest payment: nothing (it's an older payment);
// - otherwise it's logged, marked auto. Paid on or before the due date her latest payment was for,
//   it's more toward that bill and the due date stays; after it, it pays the next bill.
export { CARD_MATCH_DAYS };
export function logCardPayment(record, rule, { day, amount, tx }) {
  const list = withIds(record.payments || []), near = (p) => nearDay(p.paidOn, day);
  if (list.some((p) => p.tx?.key === tx.key)) return null;
  const set = (i, patch) => ({ ...record, payments: list.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const wasPending = tx.pending ? -1 : list.findIndex((p) => p.tx?.pending && p.tx.acct === tx.acct && sameCharge(p.tx.amount, amount) && near(p));
  if (wasPending >= 0) return set(wasPending, { ...cleanTx(tx), ...(list[wasPending].auto ? { amount: round2(amount) } : {}) });
  const hers = herPayment(list, day, amount);
  if (hers >= 0) return set(hers, cleanTx(tx));
  const left = list.findIndex((p) => p.tx && !p.out && !p.check && p.tx.acct !== tx.acct && sameCharge(p.tx.amount, amount) && near(p));
  if (left >= 0) return set(left, { ...cleanTx(tx), out: list[left].tx });
  const latest = list.reduce((m, p) => (p.paidOn > m ? p.paidOn : m), '');
  if (latest && day < addDays(latest, -CARD_MATCH_DAYS)) return null;
  // On or before the due date her latest payment was for: more toward that bill. After it: the next bill.
  const lastDue = list.reduce((m, p) => (p.due > m ? p.due : m), '');
  if (lastDue && day <= lastDue) return { ...record, payments: addPayment(list, { due: lastDue, paidOn: day, amount: round2(amount), ...cleanTx(tx), auto: true }).slice(-36) };
  return markPaid(record, rule, day, amount, { tx, auto: true });
}
// Find it (Jen, Dec 1): how many days before the day she marked it paid a charge can be.
export const PICK_BACK = 10;
// The charge she picked for a payment marked paid online: kept on that payment, so it's never
// looked for again. The bill gets `words` as its statement name when it has none. A card payment
// that already keeps its row on the card's own account (cardAcct) keeps this charge as `out`.
export const awaitsBank = (p, cardAcct = '') => !p.check && !p.out && (!p.tx || (!!cardAcct && p.tx.acct === cardAcct));
// pid: which payment, when she tapped one (two can have the same due date and day).
export const isPayment = (p, { pid, due, paidOn }) => (pid ? p.id === pid : p.due === due && p.paidOn === paidOn);
export function matchPayment(record, which, tx, words = '', cardAcct = '') {
  const list = withIds(record.payments || []), i = list.findIndex((p) => isPayment(p, which) && awaitsBank(p, cardAcct));
  if (i < 0) return record;
  const payments = list.map((p, j) => (j === i ? { ...p, ...(p.tx ? { out: cleanTx(tx).tx } : cleanTx(tx)) } : p));
  return { ...record, payments, ...(record.statementName ? {} : { statementName: text(words, 40) }) };
}
// A check for a bill was cancelled (Jen, Nov 29): its payment comes off, and when it was the
// last one, the bill goes back to Due on that date. Returns the new record, or null when no
// payment used that check.
export function unpay(record, checkId) {
  const i = (record.payments || []).findIndex((p) => p.check === checkId);
  return i < 0 ? null : removePayment(record, i);
}
// Remove this payment (session 6b, "everything changeable"): it comes off, and the bill goes back
// to Due on its date when that was the latest date paid and nothing else is paid toward it (the
// Dec 29 review, M2: any payment moves the bill on, so one that's left keeps it there). Its bank
// charge is free again.
export function removePayment(record, i) {
  const list = withIds(record.payments || []), pay = list[i];
  if (!pay) return null;
  const left = list.filter((_, j) => j !== i);
  return { ...record, payments: left, ...(left.every((p) => p.due < pay.due) ? { nextDue: pay.due } : {}) };
}
// Change a payment: its amount and the day she paid it (never after today). It keeps its charge.
export function changePayment(record, i, { amount, paidOn }, today) {
  const list = withIds(record.payments || []), pay = list[i], a = money(amount);
  if (!pay) return { error: 'This payment was removed.' };
  if (!(a >= 0 && a < 1e7)) return { error: 'Type how much you paid.' };
  if (!isDate(paidOn) || paidOn > today) return { error: "Pick the day you paid it. It can't be after today." };
  return { record: { ...record, payments: list.map((p, j) => (j === i ? { ...p, amount: a, paidOn } : p)) } };
}
// The charges her bill and card payments keep (session 6b), for findSaved in core/moves.js.
export const paymentCharges = (records = []) => records.flatMap((r) => (r.data?.payments || []).flatMap((p) => [p.tx, p.out]).filter(Boolean));

// One pay period: from `from` through `end` (the day before the next payday).
// The current period (current: true) also lists bills past due, first, and what she paid
// since `paidSince` (her last payday). A later period lists only what comes due in it.
// Returns { rows: [{ p, state: 'late'|'due'|'paid', date, amount, about }], due, paid, still }.
export function period(list, { from, end, paidSince = from, current = true }) {
  const rows = [];
  for (const p of list) {
    if (current) for (const pay of p.payments) if (pay.paidOn >= paidSince && pay.paidOn <= end) rows.push({ p, state: 'paid', date: pay.paidOn, due: pay.due, amount: pay.amount, about: false, pay });
    const e = expected(p);
    for (const d of dueDates(p, end)) {
      if (d < from && !current) continue;
      rows.push({ p, state: d < from ? 'late' : 'due', date: d, amount: e.amount, about: e.about });
    }
  }
  const order = { late: 0, due: 1, paid: 1 };
  rows.sort((a, b) => order[a.state] - order[b.state] || a.date.localeCompare(b.date) || a.p.name.localeCompare(b.p.name));
  const sum = (s) => round2(rows.filter((r) => s.includes(r.state)).reduce((t, r) => t + r.amount, 0));
  const still = sum(['late', 'due']), paid = sum(['paid']);
  return { rows, still, paid, due: round2(still + paid) };
}

// Bills whose next due date comes after the period, for the "After payday" list.
export function afterPeriod(list, rows, end) {
  const shown = new Set(rows.map((r) => r.p.id));
  return list.filter((p) => p.nextDue > end && !shown.has(p.id) && !p.owesNothing).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
}

// Bills due on each day from..to, for the calendar: { 'YYYY-MM-DD': [payable] }.
export function dueByDay(list, from, to) {
  const out = {};
  for (const p of list) for (const d of dueDates(p, to)) if (d >= from) (out[d] ||= []).push(p);
  return out;
}

// Fix 8: what's spoken for between a payday and the day before the next one.
// bills: [{ name, nextDue: 'YYYY-MM-DD', amount, paid: boolean }]
export function spokenFor(bills, fromISO, nextPaydayISO) {
  const end = addDays(nextPaydayISO, -1);
  const due = bills.filter((b) => !b.paid && b.nextDue <= end); // includes past-due
  const pastDue = due.filter((b) => b.nextDue < fromISO);
  const total = due.reduce((s, b) => s + b.amount, 0);
  return { due: [...pastDue, ...due.filter((b) => b.nextDue >= fromISO)], pastDue, total };
}

// Paycheck view in the tithe calculator.
export function paycheckView(paycheck, billsTotal, rate = 0.1) {
  const first = round2(paycheck * rate), second = round2(paycheck * rate);
  const left = round2(paycheck - first - second - billsTotal);
  return { first, second, bills: round2(billsTotal), left, short: left < 0 ? -left : 0 };
}

// What she typed on the number pad: digits and one point, two decimals at most.
export function padPress(s, k, max = 7) {
  if (k === '⌫') return s.slice(0, -1);
  if (k === '.') return s.includes('.') ? s : (s || '0') + '.';
  if (s.includes('.') && s.split('.')[1].length >= 2) return s;
  if (!s.includes('.') && s.replace(/^0+/, '').length >= max) return s;
  return s === '0' ? k : s + k;
}

// ---- payoff and which card ----
// Monthly payment and total interest for paying balance B over n months at APR %.
export function payoff(balance, aprPercent, months) {
  if (months <= 0) throw new Error('months must be at least 1');
  if (!aprPercent) return { payment: balance / months, interest: 0 };
  const r = aprPercent / 100 / 12;
  const payment = (balance * r) / (1 - Math.pow(1 + r, -months));
  return { payment, interest: payment * months - balance };
}

// Month by month, with a special rate that ends partway through: the same payment each month
// pays it off in `months`. Month i's interest uses the special rate while the month ends on or
// before promoEnds. Returns { payment, interest, doneOn, promoLeft (owed when the special rate
// ends, if that comes before it's paid off), schedule: [{ month, date, rate, interest, balance }] }.
export function payoffPlan(balance, card, months, startISO) {
  if (!(months >= 1)) throw new Error('months must be at least 1');
  const rates = [];
  for (let i = 1; i <= months; i++) {
    const date = addMonths(startISO, i);
    const promo = card.promoApr != null && card.promoEnds && date <= card.promoEnds;
    rates.push({ date, apr: promo ? card.promoApr : card.apr || 0, promo });
  }
  // "No interest if paid in full by" (Jen, Dec 1): if any is left when the deal ends, the card
  // charges the interest of every month before, at its regular rate. That lands at the end of the
  // deal, so the even payment that pays it all off is found again with it (a few rounds settle it).
  const deferred = card.promoKind === 'deferred' && card.promoApr != null && !!card.promoEnds;
  const lastPromo = rates.reduce((k, r, i) => (r.promo ? i : k), -1);
  const run = (payment, backAt) => {
    let bal = balance, interest = 0, promoLeft = null, back = 0, owedAtRate = 0;
    const schedule = [];
    rates.forEach((r, i) => {
      const int = bal * (r.apr / 1200);
      if (r.promo) owedAtRate += bal * ((card.apr || 0) / 1200);
      interest += int; bal = bal + int - payment;
      if (i === lastPromo) {
        promoLeft = round2(Math.max(0, bal));
        if (deferred && backAt && bal > 0.005) { back = owedAtRate; interest += back; bal += back; }
      }
      schedule.push({ month: i + 1, date: r.date, rate: r.apr, interest: round2(int), balance: round2(Math.max(0, bal)) });
    });
    return { bal, interest, promoLeft, back, schedule };
  };
  // Balance after n months is B·G − P·S (+ the interest that comes back, grown after it lands); solve for 0.
  let G = 1, S = 0;
  for (const r of rates) { const f = 1 + r.apr / 1200; G *= f; S = S * f + 1; }
  let payment = (balance * G) / S;
  if (deferred && lastPromo >= 0 && lastPromo < rates.length - 1) {
    const after = rates.slice(lastPromo + 1).reduce((g, r) => g * (1 + r.apr / 1200), 1);
    for (let k = 0; k < 8; k++) {
      const { back } = run(payment, true);
      const next = (balance * G + back * after) / S;
      if (Math.abs(next - payment) < 0.005) { payment = next; break; }
      payment = next;
    }
  }
  const r = run(payment, true);
  return { payment: round2(payment), interest: round2(r.interest), doneOn: rates[rates.length - 1].date, promoLeft: lastPromo >= 0 && lastPromo < rates.length - 1 ? r.promoLeft : null, backInterest: round2(r.back), schedule: r.schedule };
}

// Which card for a planned purchase: least interest over the months she picks, then the lower
// rate. Returns [{ id, card, plan, covered (the special rate lasts until it's paid off) }].
export function rankCards(cards, amount, months, startISO) {
  return cards.map((r) => {
    // A deal only for a balance she moved over doesn't help a new purchase (Jen, Dec 1).
    const own = r.data || r, card = own.promoFor === 'transfers' ? { ...own, promoApr: null, promoEnds: '' } : own, plan = payoffPlan(amount, card, months, startISO);
    const covered = card.promoApr != null && !!card.promoEnds && plan.doneOn <= card.promoEnds;
    return { id: r.id, card, plan, covered };
  }).sort((a, b) => a.plan.interest - b.plan.interest || (a.card.apr || 0) - (b.card.apr || 0) || a.card.name.localeCompare(b.card.name));
}

const pct = (n) => `${Number(n).toString()}%`;
const monthYear = (iso) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
export const rateText = (c) => (c.promoApr != null && c.promoEnds ? `${c.promoKind === 'deferred' ? `No interest if paid in full by ${monthYear(c.promoEnds)}` : `${pct(c.promoApr)} until ${monthYear(c.promoEnds)}`}, then ${pct(c.apr)}` : pct(c.apr));

// "Store card: 0% until March 2027, and you pay it off before then."
export function bestText(ranked, today) {
  const b = ranked[0];
  if (!b) return '';
  const promoLive = (c) => c.promoApr != null && c.promoEnds && c.promoEnds >= today;
  if (b.covered && promoLive(b.card)) return b.card.promoKind === 'deferred'
    ? `${b.card.name}: no interest if it's paid in full by ${monthYear(b.card.promoEnds)}, and your plan does that. If any is left then, all the interest comes back.`
    : `${b.card.name}: ${pct(b.card.promoApr)} until ${monthYear(b.card.promoEnds)}, and you pay it off before then.`;
  if (ranked.length === 1) return `${b.card.name}: your only card here.`;
  if (promoLive(b.card)) return `${b.card.name}: the least interest, even after its ${pct(b.card.promoApr)} ends in ${monthYear(b.card.promoEnds)}.`;
  const promoOther = ranked.slice(1).find((r) => promoLive(r.card) && !r.covered);
  if (promoOther) return `${b.card.name}: the least interest, because ${promoOther.card.name}’s ${pct(promoOther.card.promoApr)} ends before it’s paid off.`;
  return `${b.card.name}: the lowest rate, so the least interest.`;
}

// ---- "About $412 to spend until Thursday" (session 3c, docs/MONEY-PROFILE-PLAN.md part B) ----
// One paycheck account, until its next money: what's in the bank, less checks not taken out yet,
// less each bill still due (a bill her bank already shows paid isn't here: that charge is already
// off the balance), less each bill paid online that the bank doesn't show yet, less second tithe
// still to leave this account. bills: [{ name, amount, date, online }]. Returns
// { left, short, lines: [{ text, amount }] } (amount negative for what comes off).
export const ONLINE_DAYS = 5;
export function spendUntil({ inBank, checks = 0, bills = [], tithe = 0 }) {
  const lines = [{ text: 'In the bank', amount: round2(inBank), bank: true }];
  if (checks >= 0.01) lines.push({ text: 'Outstanding checks', amount: -round2(checks) });
  for (const b of bills) lines.push({ text: b.online ? `${b.name}, paid online, not at the bank yet` : `${b.name}, due ${b.date}`, amount: -round2(b.amount), bill: true, online: !!b.online, iso: b.iso, ...(b.ref ? { ref: b.ref } : {}) });
  if (tithe >= 0.01) lines.push({ text: 'Second tithe still to move', amount: -round2(tithe) });
  const left = round2(lines.reduce((t, l) => t + l.amount, 0));
  return { left, short: left < 0 ? -left : 0, lines };
}
