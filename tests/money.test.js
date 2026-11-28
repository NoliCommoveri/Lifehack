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
