import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payoff, spokenFor, paycheckView } from '../public/js/core/money.js';

test('payoff formula', () => {
  const { payment, interest } = payoff(1000, 24.99, 6);
  // r = 0.2499 / 12; P = B r / (1 - (1 + r)^-n)
  assert.ok(Math.abs(payment - 179.02) < 0.01, String(payment));
  assert.ok(Math.abs(interest - 74.14) < 0.01, String(interest));
  assert.deepEqual(payoff(600, 0, 6), { payment: 100, interest: 0 });
});

test('spoken for: unpaid bills through the day before next payday, past due first', () => {
  const bills = [
    { name: 'Water', nextDue: '2026-12-15', amount: 40, paid: false },
    { name: 'Discover', nextDue: '2026-12-02', amount: 35, paid: true },
    { name: 'Electric', nextDue: '2026-12-04', amount: 118, paid: false },
    { name: 'Phone', nextDue: '2026-11-25', amount: 60, paid: false }, // past due
    { name: 'Visa', nextDue: '2026-12-18', amount: 40, paid: false }, // on payday: next period
  ];
  const r = spokenFor(bills, '2026-11-27', '2026-12-18');
  assert.deepEqual(r.due.map((b) => b.name), ['Phone', 'Water', 'Electric']);
  assert.equal(r.total, 218);
});

test('paycheck view', () => {
  assert.deepEqual(paycheckView(1200, 273), { first: 120, second: 120, bills: 273, left: 687, short: 0 });
  assert.equal(paycheckView(500, 454).short, 54);
});

import { addMonths, nextOnDay, cleanBill, cleanCard, payables, markPaid, period, afterPeriod, dueByDay, expected, payoffPlan, rankCards, bestText, padPress, rateText } from '../public/js/core/money.js';

test('months: the 31st lands on the last day of shorter months', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonths('2026-11-15', 3), '2027-02-15');
  assert.equal(addMonths('2026-03-31', -1), '2026-02-28');
  assert.equal(nextOnDay('2026-11-28', 4), '2026-12-04');
  assert.equal(nextOnDay('2026-11-02', 4), '2026-11-04');
  assert.equal(nextOnDay('2026-11-28', -1), '2026-11-30');
});

const bill = (id, b) => ({ id, data: cleanBill(b).record });
const card = (id, c, today = '2026-11-28') => ({ id, data: cleanCard(c, today).record });

test('a bill must have a name, an amount and a due date', () => {
  assert.match(cleanBill({ name: '', amount: 5, nextDue: '2026-12-01' }).error, /name/);
  assert.match(cleanBill({ name: 'Water', amount: '', nextDue: '2026-12-01' }).error, /how much/);
  const r = cleanBill({ name: ' Water ', amount: '$1,040.5', every: 3, nextDue: '2026-12-15' }).record;
  assert.equal(r.name, 'Water'); assert.equal(r.amount, 1040.5);
  assert.deepEqual(r.rule, { freq: 'monthly', interval: 3, anchor: '2026-12-15' });
});

test('a card: last 4 only, a rate, a due day; its next due date comes from the day', () => {
  assert.match(cleanCard({ name: 'Visa', last4: '41111', apr: 20, dueDay: 4, minPayment: 40 }, '2026-11-28').error, /last 4/);
  assert.match(cleanCard({ name: 'Visa', apr: '', dueDay: 4, minPayment: 40 }, '2026-11-28').error, /interest rate/);
  assert.match(cleanCard({ name: 'Store', apr: 26, promoApr: 0, promoEnds: '', dueDay: 4, minPayment: 25 }, '2026-11-28').error, /special rate ends/);
  const c = cleanCard({ name: 'Visa', last4: '1234', apr: '19.99', dueDay: 4, minPayment: 40, plannedPayment: '' }, '2026-11-28').record;
  assert.equal(c.nextDue, '2026-12-04'); assert.equal(c.plannedPayment, null); assert.equal(c.promoApr, null);
  // Changing the due day moves it; keeping it keeps where Mark paid put it.
  assert.equal(cleanCard({ ...c, nextDue: '2027-01-04' }, '2026-11-28').record.nextDue, '2027-01-04');
  assert.equal(cleanCard({ ...c, nextDue: '2027-01-04', dueDay: 20 }, '2026-11-28').record.nextDue, '2026-12-20');
});

test('card payments join the bills, with the planned amount or the minimum', () => {
  const list = payables([bill('w', { name: 'Water', amount: 40, nextDue: '2026-12-15' })],
    [card('v', { name: 'Visa', apr: 19.99, dueDay: 21, minPayment: 40 }), card('d', { name: 'Discover card', apr: 24.99, dueDay: 2, minPayment: 35, plannedPayment: 100 })]);
  assert.deepEqual(list.map((p) => [p.name, p.amount, p.nextDue]), [['Water', 40, '2026-12-15'], ['Visa card', 40, '2026-12-21'], ['Discover card', 100, '2026-12-02']]);
});

test('mark paid moves the next due date forward, by the bill’s months', () => {
  const r = bill('w', { name: 'Water', amount: 40, every: 3, nextDue: '2026-11-30' }).data;
  const after = markPaid(r, r.rule, '2026-12-01', 40);
  assert.equal(after.nextDue, '2027-02-28');
  assert.deepEqual(after.payments, [{ id: 'due:2026-11-30', due: '2026-11-30', paidOn: '2026-12-01', amount: 40 }]);
  assert.equal(r.payments.length, 0); // the old record is unchanged, for Undo
  assert.equal(markPaid(after, after.rule, '2027-02-20', 41).nextDue, '2027-05-30'); // back to the 30th
});

test('a bill that varies shows about the last amount paid', () => {
  const r = bill('e', { name: 'Electric', amount: 118, varies: true, nextDue: '2026-12-07' });
  const [p] = payables([r], []);
  assert.deepEqual(expected(p), { amount: 118, about: true });
  const [p2] = payables([{ id: 'e', data: markPaid(r.data, r.data.rule, '2026-12-05', 131.2) }], []);
  assert.deepEqual(expected(p2), { amount: 131.2, about: true });
});

test('until payday: past due first, paid since payday, still due', () => {
  const bills = [
    bill('i', { name: 'Internet', amount: 70, nextDue: '2026-12-03' }),
    bill('p', { name: 'Phone', amount: 60, nextDue: '2026-11-25' }), // past due
    bill('w', { name: 'Water', amount: 40, nextDue: '2026-12-15' }), // after the window
  ];
  const disc = card('d', { name: 'Discover', apr: 24.99, dueDay: 2, minPayment: 35 });
  disc.data = markPaid(disc.data, { freq: 'monthly', byMonthDay: 2, anchor: disc.data.nextDue }, '2026-12-01', 35);
  const list = payables(bills, [disc]);
  const r = period(list, { from: '2026-12-01', end: '2026-12-10', paidSince: '2026-11-27' });
  assert.deepEqual(r.rows.map((x) => [x.p.name, x.state, x.date]), [['Phone', 'late', '2026-11-25'], ['Discover card', 'paid', '2026-12-01'], ['Internet', 'due', '2026-12-03']]);
  assert.deepEqual([r.due, r.paid, r.still], [165, 35, 130]);
  assert.deepEqual(afterPeriod(list, r.rows, '2026-12-10').map((p) => p.name), ['Water']);
  // The next pay period: only what comes due in it, no past-due, no payments.
  const n = period(list, { from: '2026-12-11', end: '2026-12-24', current: false });
  assert.deepEqual(n.rows.map((x) => [x.p.name, x.date]), [['Water', '2026-12-15']]);
  const n2 = period(list, { from: '2026-12-25', end: '2027-01-07', current: false });
  // Phone's Nov 25 is still unpaid; its next one after that comes due here.
  assert.deepEqual(n2.rows.map((x) => [x.p.name, x.date]), [['Phone', '2026-12-25'], ['Discover card', '2027-01-02'], ['Internet', '2027-01-03']]);
});

test('bills on the calendar, by day, from their next due date on', () => {
  const list = payables([bill('i', { name: 'Internet', amount: 70, nextDue: '2026-12-03' })], []);
  assert.deepEqual(Object.keys(dueByDay(list, '2026-12-01', '2027-02-28')), ['2026-12-03', '2027-01-03', '2027-02-03']);
  assert.deepEqual(Object.keys(dueByDay(list, '2026-11-01', '2026-11-30')), []);
});

test('number pad for dollars', () => {
  let s = '';
  for (const k of ['1', '2', '0', '0', '.', '5', '0', '9']) s = padPress(s, k);
  assert.equal(s, '1200.50');
  assert.equal(padPress('', '.'), '0.');
  assert.equal(padPress('0', '5'), '5');
  assert.equal(padPress('12', '⌫'), '1');
});

test('payoff month by month matches the formula with no special rate', () => {
  const p = payoffPlan(1000, { apr: 24.99 }, 6, '2026-11-28');
  assert.ok(Math.abs(p.payment - 179.02) < 0.01, String(p.payment));
  assert.ok(Math.abs(p.interest - 74.14) < 0.02, String(p.interest));
  assert.equal(p.doneOn, '2027-05-28');
  assert.equal(p.schedule[5].balance, 0);
  assert.equal(p.promoLeft, null);
});

test('a 0% special rate that lasts until it’s paid off costs nothing', () => {
  const store = { apr: 26.99, promoApr: 0, promoEnds: '2027-03-31' };
  const p = payoffPlan(900, store, 3, '2026-11-28');
  assert.deepEqual([p.payment, p.interest], [300, 0]);
});

test('a special rate that ends partway: what’s left gets charged interest', () => {
  const store = { apr: 26.99, promoApr: 0, promoEnds: '2027-03-31' };
  const p = payoffPlan(1200, store, 12, '2026-11-28');
  // 4 months at 0% (Dec 28 to Mar 28), then 8 at 26.99%.
  assert.deepEqual(p.schedule.map((m) => m.rate), [0, 0, 0, 0, 26.99, 26.99, 26.99, 26.99, 26.99, 26.99, 26.99, 26.99]);
  assert.ok(p.interest > 0 && p.interest < payoffPlan(1200, { apr: 26.99 }, 12, '2026-11-28').interest);
  assert.ok(p.promoLeft > 700 && p.promoLeft < 900, String(p.promoLeft));
  assert.ok(Math.abs(p.payment * 12 - 1200 - p.interest) < 0.1);
});

test('which card: least interest, and why', () => {
  const cards = [
    { id: 'd', data: { name: 'Discover', apr: 24.99, promoApr: null, promoEnds: '' } },
    { id: 'v', data: { name: 'Visa', apr: 19.99, promoApr: null, promoEnds: '' } },
    { id: 's', data: { name: 'Store card', apr: 29.99, promoApr: 0, promoEnds: '2027-03-31' } },
  ];
  const short = rankCards(cards, 1000, 3, '2026-11-28');
  assert.deepEqual(short.map((r) => r.id), ['s', 'v', 'd']);
  assert.equal(bestText(short, '2026-11-28'), 'Store card: 0% until March 2027, and you pay it off before then.');
  const long = rankCards(cards, 1000, 24, '2026-11-28');
  assert.equal(long[0].id, 'v');
  assert.equal(bestText(long, '2026-11-28'), 'Visa: the least interest, because Store card’s 0% ends before it’s paid off.');
  assert.equal(bestText(rankCards(cards.slice(0, 2), 500, 6, '2026-11-28'), '2026-11-28'), 'Visa: the lowest rate, so the least interest.');
  assert.equal(rateText(cards[2].data), '0% until March 2027, then 29.99%');
});

import { usd, usd2 } from '../public/js/core/money.js';
test('dollars', () => {
  assert.equal(usd(118), '$118'); assert.equal(usd(131.2), '$131.20'); assert.equal(usd(1200), '$1,200'); assert.equal(usd2(120), '$120.00');
});

test('the best card can still be the one whose special rate ends partway', () => {
  const cards = [{ id: 'd', data: { name: 'Discover', apr: 24.99, promoApr: null, promoEnds: '' } }, { id: 's', data: { name: 'Store card', apr: 29.99, promoApr: 0, promoEnds: '2027-03-31' } }];
  assert.equal(bestText(rankCards(cards, 1000, 6, '2026-11-28'), '2026-11-28'), 'Store card: the least interest, even after its 0% ends in March 2027.');
});

// Jen, Nov 30: no minimum payment due on a card her bank says she owes nothing on.
import { dueDates, skipPastDue } from '../public/js/core/money.js';
import { billHints } from '../public/js/core/bank.js';
test('a card she owes nothing on has no payment due; owing less, the payment is what she owes', () => {
  const kohls = card('k', { name: "Kohl's", apr: 29.99, dueDay: 3, minPayment: 25 });
  const visa = card('v', { name: 'Visa', apr: 19.99, dueDay: 21, minPayment: 40, plannedPayment: 100 });
  const water = bill('w', { name: 'Water', amount: 40, nextDue: '2026-12-15' });
  const list = payables([water], [kohls, visa], { k: 0, v: 62.5 });
  const [, k, v] = list;
  assert.equal(k.owesNothing, true);
  assert.deepEqual(dueDates(k, '2027-06-01'), []);
  assert.equal(v.amount, 62.5); // less than the planned $100
  const r = period(list, { from: '2026-11-28', end: '2026-12-31' });
  assert.deepEqual(r.rows.map((x) => x.p.name), ['Water', 'Visa card']);
  assert.equal(r.still, 102.5);
  assert.deepEqual(afterPeriod(list, [], '2026-11-30').map((p) => p.name), ['Water', 'Visa card']);
  assert.deepEqual(Object.keys(dueByDay(list, '2026-11-28', '2026-12-31')).sort(), ['2026-12-15', '2026-12-21']);
  // A credit counts as owing nothing; no bank number (Jen's phone, or not linked) keeps the minimum.
  assert.equal(payables([], [kohls], { k: -12 })[0].owesNothing, true);
  assert.equal(payables([], [kohls])[0].amount, 25);
  assert.equal(payables([], [kohls])[0].owesNothing, undefined);
  // It's never offered as "Looks paid".
  const snap = { accounts: [{ id: 'chk', name: 'Checking', balance: '500', tx: [{ id: 't1', amount: -25, posted: Date.parse('2026-12-01T12:00:00Z') / 1000, description: "KOHLS PAYMENT" }] }] };
  assert.deepEqual(billHints(snap, { chk: { to: 'bank' } }, payables([], [kohls], { k: 0 }), { today: '2026-12-02', tz: 'America/New_York' }), {});
});

test('a due date that passed while she owed nothing moves to the next one, with no payment added', () => {
  const k = card('k', { name: "Kohl's", apr: 29.99, dueDay: 3, minPayment: 25 }).data; // next due 12/03
  const rule = { freq: 'monthly', byMonthDay: 3, anchor: k.nextDue };
  assert.equal(skipPastDue(k, rule, '2026-12-03'), null); // due today: not passed yet
  const after = skipPastDue(k, rule, '2027-02-10');
  assert.equal(after.nextDue, '2027-03-03');
  assert.deepEqual(after.payments, []);
});

test('"no interest if paid in full by": if any is left, the interest of every month before comes back (Jen, Dec 1)', async () => {
  const { payoffPlan, rankCards, cleanCard } = await import('../public/js/core/money.js');
  const plain = { apr: 29.99, promoApr: 0, promoEnds: '2027-03-31', promoKind: 'plain' };
  const deferred = { ...plain, promoKind: 'deferred' };
  // Paid off inside the deal: no interest either way.
  assert.equal(payoffPlan(700, deferred, 3, '2026-12-04').interest, 0);
  assert.equal(payoffPlan(700, deferred, 3, '2026-12-04').backInterest, 0);
  // Six months, deal ends after the 3rd: a plain 0% charges only months 4–6; deferred adds back months 1–3 at 29.99%.
  const p = payoffPlan(700, plain, 6, '2026-12-04'), d = payoffPlan(700, deferred, 6, '2026-12-04');
  assert.ok(d.backInterest > 30 && d.backInterest < 45, String(d.backInterest));
  assert.ok(d.interest > p.interest + d.backInterest - 1, 'the back interest is counted');
  assert.equal(d.schedule[d.schedule.length - 1].balance, 0, 'the even payment still pays it all off');
  // A deal only for a moved balance doesn't help a new purchase.
  const r = rankCards([{ id: 'k', data: { name: 'Store', apr: 29.99, promoApr: 0, promoEnds: '2027-12-31', promoFor: 'transfers' } }, { id: 'v', data: { name: 'Visa', apr: 19.99 } }], 700, 6, '2026-12-04');
  assert.equal(r[0].id, 'v');
  // The card form keeps both answers.
  const c = cleanCard({ name: 'Home Depot', apr: 29.99, promoApr: 0, promoEnds: '2027-06-30', promoKind: 'deferred', promoFor: 'purchases', dueDay: 5, minPayment: 25 }, '2026-12-04').record;
  assert.equal(c.promoKind, 'deferred'); assert.equal(c.promoFor, 'purchases');
  assert.equal(cleanCard({ name: 'Visa', apr: 19.99, dueDay: 5, minPayment: 25 }, '2026-12-04').record.promoKind, undefined);
});

test('Owed nothing on a card (Jen, Dec 15): it moves to its next due date with no payment', async () => {
  const { skipDue } = await import('../public/js/core/money.js');
  const k = { name: "Kohl's", dueDay: 3, nextDue: '2026-12-03', payments: [] };
  const after = skipDue(k, { freq: 'monthly', byMonthDay: 3, anchor: '2026-12-03' });
  assert.equal(after.nextDue, '2027-01-03');
  assert.deepEqual(after.payments, []);
  assert.equal(k.nextDue, '2026-12-03', 'the old record is unchanged');
});
