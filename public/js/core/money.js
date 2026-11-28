// Money math. These are estimates to help her plan, not advice.
import { addDays } from './dates.js';

// Monthly payment and total interest for paying balance B over n months at APR %.
export function payoff(balance, aprPercent, months) {
  if (months <= 0) throw new Error('months must be at least 1');
  if (!aprPercent) return { payment: balance / months, interest: 0 };
  const r = aprPercent / 100 / 12;
  const payment = (balance * r) / (1 - Math.pow(1 + r, -months));
  return { payment, interest: payment * months - balance };
}

// A promo APR that ends partway through is worked month by month; that comes
// with the Money phase (Phase 4), with its own tests.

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

const round2 = (v) => Math.round(v * 100) / 100;
