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
