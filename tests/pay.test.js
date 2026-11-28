import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paydays, nextPayday, lastPayday, describePay } from '../public/js/core/pay.js';

const biweekly = { frequency: 'biweekly', lastPaid: '2026-11-27' }; // a Friday

test('every 2 weeks on Friday, from her last paycheck', () => {
  assert.deepEqual(paydays(biweekly, '2026-11-01', '2027-01-10'), ['2026-11-13', '2026-11-27', '2026-12-11', '2026-12-25', '2027-01-08']);
  assert.equal(nextPayday(biweekly, '2026-12-04'), '2026-12-11');
  assert.equal(nextPayday(biweekly, '2026-12-11'), '2026-12-25'); // payday today: next is the one after
  assert.equal(lastPayday(biweekly, '2026-12-04'), '2026-11-27');
  assert.equal(describePay(biweekly), 'Every 2 weeks on Friday');
});

test('every week', () => {
  const w = { frequency: 'weekly', lastPaid: '2026-11-27' };
  assert.deepEqual(paydays(w, '2026-11-28', '2026-12-12'), ['2026-12-04', '2026-12-11']);
});

test('twice a month, weekend moves to the Friday before', () => {
  const s = { frequency: 'semimonthly', days: [15, -1] };
  // Nov 15, 2026 is a Sunday -> Fri Nov 13; Nov 30 is a Monday.
  assert.deepEqual(paydays(s, '2026-11-01', '2026-12-31'), ['2026-11-13', '2026-11-30', '2026-12-15', '2026-12-31']);
  assert.equal(describePay(s), 'Twice a month, on the 15th and the last day');
});

test('weekend can move to Monday after, or stay', () => {
  assert.deepEqual(paydays({ frequency: 'semimonthly', days: [1, 15], weekend: 'after' }, '2026-11-01', '2026-11-30'), ['2026-11-02', '2026-11-16']);
  assert.deepEqual(paydays({ frequency: 'monthly', day: 1, weekend: 'same' }, '2026-11-01', '2026-11-30'), ['2026-11-01']);
});

test('once a month on the 31st falls on the last day', () => {
  assert.deepEqual(paydays({ frequency: 'monthly', day: 31, weekend: 'same' }, '2027-02-01', '2027-04-30'), ['2027-02-28', '2027-03-31', '2027-04-30']);
});

import { depositsOf, cleanDeposits, arrivals, depositsToMark, paycheckTotal, depositFor } from '../public/js/core/pay.js';

// Her case: paid every 2 weeks on Friday; $400 lands in one account Wednesday, the rest Thursday.
const two = { frequency: 'biweekly', lastPaid: '2026-11-27', deposits: [
  { id: 'a', name: 'Account 1', daysBefore: 2, fixed: 400 },
  { id: 'b', name: 'Account 2', daysBefore: 1, fixed: null },
] };

test('where it goes: one account gets what’s left', () => {
  assert.deepEqual(cleanDeposits([{ name: 'Checking', daysBefore: 0, fixed: null }]).deposits, []); // the plain case
  assert.match(cleanDeposits([{ name: 'A', fixed: 400 }, { name: 'B', fixed: 100 }]).error, /gets what’s left/);
  assert.match(cleanDeposits([{ name: 'A', fixed: null }, { name: 'B', fixed: null }]).error, /Only one/);
  assert.match(cleanDeposits([{ name: 'A', fixed: 'x' }, { name: 'B', fixed: null }]).error, /how much goes to A/);
  assert.deepEqual(cleanDeposits(two.deposits).deposits, two.deposits);
  assert.deepEqual(depositsOf({ frequency: 'weekly' }).map((d) => d.id), ['main']);
  assert.equal(depositFor(two, 'gone').id, 'b'); // a bill with no account uses the one that gets what's left
});

test('each account’s money comes before payday, and its window ends the day before', () => {
  // Sat Dec 5: Account 1's money came Wed Nov 25, next on Wed Dec 9.
  assert.deepEqual(arrivals(two, two.deposits[0], '2026-12-05'), { last: { payday: '2026-11-27', day: '2026-11-25' }, next: { payday: '2026-12-11', day: '2026-12-09' } });
  // On Wed Dec 9 itself, its money is today's, so the next is Dec 23.
  assert.equal(arrivals(two, two.deposits[0], '2026-12-09').next.day, '2026-12-23');
  assert.equal(arrivals(two, two.deposits[1], '2026-12-09').next.day, '2026-12-10');
});

test('It came: asks on the day, for each account, until it’s marked', () => {
  assert.deepEqual(depositsToMark(two, '2026-12-08', {}), []);
  assert.deepEqual(depositsToMark(two, '2026-12-09', {}).map((x) => [x.deposit.id, x.day]), [['a', '2026-12-09']]);
  const pcs = { '2026-12-11': { deposits: { a: { amount: 400, on: '2026-12-09' } } } };
  assert.deepEqual(depositsToMark(two, '2026-12-10', pcs).map((x) => [x.deposit.id, x.payday]), [['b', '2026-12-11']]);
  assert.deepEqual(paycheckTotal(two, pcs['2026-12-11']), { total: 400, complete: false, waiting: [two.deposits[1]] });
  pcs['2026-12-11'].deposits.b = { amount: 812.35, on: '2026-12-10' };
  assert.equal(paycheckTotal(two, pcs['2026-12-11']).total, 1212.35);
  assert.equal(paycheckTotal(two, pcs['2026-12-11']).complete, true);
  assert.deepEqual(depositsToMark(two, '2026-12-12', pcs), []);
  // An old one stops asking after 6 days.
  assert.deepEqual(depositsToMark(two, '2026-12-17', {}).map((x) => x.day), []);
});

test('It came never asks about money from before she set it up', () => {
  assert.deepEqual(depositsToMark({ ...two, since: '2026-12-10' }, '2026-12-10', {}).map((x) => x.deposit.id), ['b']);
});
