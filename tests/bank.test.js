// Phase 9 on her phone (public/js/core/bank.js): descriptions, cards shown as owed, matching,
// "Looks paid" and "Looks like it came". Hints only: nothing here marks anything paid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as bank from '../public/js/core/bank.js';
import { payables } from '../public/js/core/money.js';

const TZ = 'America/New_York';
const at = (iso, h = 12) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), h + 5);
const T = (id, iso, amount, desc, more = {}) => ({ id, amount, desc, posted: at(iso), at: null, pending: false, ...more });

test("the bank's descriptions are cleaned up", () => {
  const cases = [
    ['KROGER #123 OOLTEWAH TN', 'Kroger'], ['WAL-MART #1234 CHATTANOOGA TN', 'Walmart'], ['AMZN Mktp US*2K3L45', 'Amazon'],
    ['PURCHASE AUTHORIZED ON 11/25 CRACKER BARREL #456 OOLTEWAH TN', 'Cracker Barrel'], ['INTERNET PAYMENT - THANK YOU', 'Payment, thank you'],
    ['ACME CORP PAYROLL PPD ID: 1234567', 'Direct deposit'], ['SQ *JOES COFFEE OOLTEWAH TN', 'Joes Coffee'],
    ['CITY OF COLLEGEDALE UTILITY COLLEGEDALE TN', 'City Of Collegedale Utility'], ['', 'No description'],
    ['COMCAST CABLE COMM 800-COMCAST', 'Xfinity'], ['GOODWILL STORE 0042-A CLEVELAND TN', 'Goodwill Store'],
  ];
  for (const [raw, want] of cases) assert.equal(bank.cleanDescription(raw), want, raw);
});

const SNAP = {
  v: 1, fetchedAt: at('2026-12-04', 7), errors: [{ code: 'con.auth', msg: 'Chime needs you to sign in again.', conn: 'CON-ch', acct: '' }],
  accounts: [
    { id: 'A-wf', name: 'Everyday Checking (1234)', org: 'Wells Fargo', conn: 'CON-wf', balance: 1385.22, balanceDate: at('2026-12-04', 6), tx: [
      T('1', '2026-12-04', -42.17, 'KROGER #123 OOLTEWAH TN'), T('2', '2026-12-03', -70, 'COMCAST CABLE'), T('3', '2026-12-02', -35, 'DISCOVER E-PAYMENT'),
      T('4', '2026-12-01', 1203.4, 'ACME PAYROLL'), T('5', '2026-11-20', -118, 'EPB ELECTRIC')] },
    { id: 'A-ch', name: 'Checking', org: 'Chime', conn: 'CON-ch', balance: 145.08, balanceDate: at('2026-11-30', 6), tx: [T('6', '2026-12-02', 400, 'DIRECT DEP', { pending: true })] },
    { id: 'A-dc', name: 'Discover it Card (4417)', org: 'Discover', conn: 'CON-dc', balance: -1210.4, balanceDate: at('2026-12-04', 6), tx: [T('7', '2026-12-04', -63.4, 'PUBLIX'), T('8', '2026-12-01', 35, 'PAYMENT THANK YOU')] },
    { id: 'A-sav', name: 'Savings', org: 'Truist', conn: 'CON-tr', balance: 610, balanceDate: at('2026-12-04', 6), tx: [] },
  ],
};

test('cards show what she owes; hidden accounts leave the totals; new ones are asked about once', () => {
  const links = { 'A-wf': { acct: 'A-wf', to: 'dep:b' }, 'A-sav': { acct: 'A-sav', to: 'bank', hidden: true } };
  const v = bank.viewOf(SNAP, links, { deposits: [{ id: 'b', name: 'Checking' }], now: at('2026-12-04', 8) });
  // The account her paycheck goes into shows the bank's own name, not the one she typed (Jen, Nov 29).
  assert.deepEqual(v.banks.map((x) => x.label), ['Wells Fargo Everyday Checking ••1234', 'Chime Checking']);
  assert.deepEqual(v.cards.map((x) => [x.label, x.balance]), [['Discover it Card ••4417', 1210.4]]);
  assert.equal(v.inBank, 1930.3);
  assert.equal(v.owed, 1210.4);
  assert.deepEqual(v.hidden.map((x) => x.a.id), ['A-sav']);
  assert.deepEqual(v.unmatched.map((x) => x.a.id), ['A-ch', 'A-dc']);
  // Chime: SimpleFIN says sign in again, and it hasn't updated in 4 days.
  assert.equal(v.banks[1].problem.msg, 'Chime needs you to sign in again.');
  assert.equal(v.problems, 1);
  // Matching a card to one of hers uses her card's name.
  const v2 = bank.viewOf(SNAP, { 'A-dc': { acct: 'A-dc', to: 'card:c1' } }, { cards: [{ id: 'c1', data: { name: 'Discover', last4: '4417' } }] });
  assert.equal(v2.cards[0].label, 'Discover it Card ••4417');
});

test('a card or bank is told apart by its link first, then by its name and balance', () => {
  assert.equal(bank.kindOf({ name: 'Platinum Card', balance: 5, org: 'Amex' }), 'card');
  assert.equal(bank.kindOf({ name: 'Checking', balance: -20, org: 'Truist' }), 'card'); // overdrawn reads as a card until she says
  assert.equal(bank.kindOf({ name: 'Checking', balance: -20, org: 'Truist' }, { to: 'bank' }), 'bank');
  assert.equal(bank.kindOf({ name: 'Savings', balance: 10, org: 'Truist' }), 'bank');
});

const bill = (id, name, amount, nextDue, more = {}) => ({ id, data: { name, amount, varies: false, every: 1, nextDue, payments: [], ...more } });
test('Looks paid: by the statement name or the exact amount, never before the last payment', () => {
  const bills = [
    bill('internet', 'Internet', 70, '2026-12-03'),                                     // amount match
    bill('electric', 'Electric', 120, '2026-12-07', { varies: true, statementName: 'EPB' }), // EPB was 11/20, before 10 days ahead of due
    bill('phone', 'Phone', 60, '2026-12-09'),                                            // nothing
    bill('water', 'Water', 70, '2026-12-05'),                                            // the $70 is used by Internet already
  ];
  const cards = [{ id: 'c1', data: { kind: 'card', name: 'Discover', nextDue: '2026-12-05', dueDay: 5, minPayment: 35, plannedPayment: null, payments: [] } }];
  const ps = payables(bills, cards);
  const links = { 'A-wf': { to: 'dep:b' } };
  const h = bank.billHints(SNAP, links, ps, { today: '2026-12-04', tz: TZ });
  assert.deepEqual(h.internet, { amount: 70, desc: 'Xfinity', day: '2026-12-03', pending: false, tx: { key: 'A-wf|2', acct: 'A-wf', amount: -70, day: '2026-12-03' } }); // the charge, kept on the payment (session 6b)
  assert.equal(h.electric, undefined);
  assert.equal(h.phone, undefined);
  assert.equal(h.water, undefined);
  // The card: its name on the bank statement.
  assert.equal(h.c1.desc, 'Discover E-Payment');
  // Matched to the card account, the card's own payment counts.
  const h2 = bank.billHints(SNAP, { 'A-dc': { to: 'card:c1' } }, ps, { today: '2026-12-04', tz: TZ });
  assert.equal(h2.c1.desc, 'Payment, thank you');
  // Paid already for this due date: no hint for charges before it was marked paid.
  const paid = payables([bill('internet', 'Internet', 70, '2027-01-03', { payments: [{ due: '2026-12-03', paidOn: '2026-12-03', amount: 70 }] })], []);
  assert.deepEqual(bank.billHints(SNAP, links, paid, { today: '2026-12-04', tz: TZ }), {});
  // The statement name finds a bill whose amount changes.
  const ep = payables([bill('electric', 'Electric', 120, '2026-11-25', { varies: true, statementName: 'epb' })], []);
  assert.equal(bank.billHints(SNAP, links, ep, { today: '2026-12-04', tz: TZ }).electric.amount, 118);
});

test('Looks like it came: a direct deposit at the account she matched, near its day (session 6a)', () => {
  const links = { 'A-wf': { to: 'dep:b' }, 'A-ch': { to: 'dep:a' } };
  const toMark = [
    { payday: '2026-12-04', day: '2026-12-02', deposit: { id: 'a', name: 'Bills account', fixed: 400 } },
    { payday: '2026-12-04', day: '2026-12-03', deposit: { id: 'b', name: 'Checking', fixed: null } },
  ];
  const h = bank.depositHints(SNAP, links, toMark, { tz: TZ, today: '2026-12-04' });
  const pick = ({ amount, day, pending, key }) => ({ amount, day, pending, key });
  assert.deepEqual(pick(h['2026-12-04|a']), { amount: 400, day: '2026-12-02', pending: true, key: 'A-ch|6' });
  assert.deepEqual(pick(h['2026-12-04|b']), { amount: 1203.4, day: '2026-12-01', pending: false, key: 'A-wf|4' });
  assert.equal(h['2026-12-04|b'].desc, 'Direct deposit'); // what the bank called it, for the screens
  // Set aside (Not my paycheck) or already used for a paycheck: not offered again.
  assert.deepEqual(bank.depositHints(SNAP, links, toMark.slice(1), { tz: TZ, today: '2026-12-04', skip: new Set(['A-wf|4']) }), {});
  // More than 2 days from the day it's expected: not this paycheck.
  assert.deepEqual(bank.depositHints(SNAP, links, [{ ...toMark[1], day: '2026-12-04' }], { tz: TZ, today: '2026-12-04' }), {});
  // Not matched to an account: no hint.
  assert.deepEqual(bank.depositHints(SNAP, {}, toMark, { tz: TZ, today: '2026-12-04' }), {});
});

test("a bank account's record id fits the Worker's rules", async () => {
  const id = await bank.linkId('ACT-1234:weird/chars');
  assert.match(id, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(id, await bank.linkId('ACT-1234:weird/chars'));
});

test('Tithes calculator: money in within 2 days of when each paycheck account expects it', () => {
  const snap = { accounts: [
    { id: 'p1', name: 'Checking 1234', org: 'Regions', tx: [T('a', '2026-12-04', 800, 'ACME PAYROLL'), T('b', '2026-12-01', 20, 'ZELLE'), T('c', '2026-12-07', 30, 'REFUND'), T('d', '2026-12-05', -40, 'KROGER')] },
    { id: 't1', name: 'Savings', org: 'Ally', tx: [T('m', '2026-12-05', 80, 'TRANSFER'), T('n', '2026-11-20', 80, 'TRANSFER')] },
  ] };
  const links = { p1: { to: 'dep:b' }, t1: { to: 'tithe' } };
  const ev = bank.paydayEvents(snap, links, [{ id: 'b', name: 'Checking', day: '2026-12-04' }], { tz: TZ, today: '2026-12-08' });
  assert.deepEqual(ev.map((e) => [e.day, e.amount, e.bank]), [['2026-12-04', 800, 'Regions Checking ••1234']]); // 12/1 and 12/7 are 3 days off; a charge isn't money in
  const t = bank.titheEvent(snap, links, '2026-12-04', { tz: TZ, today: '2026-12-08' });
  assert.equal(t.amount, 80); assert.equal(t.day, '2026-12-05'); // not the 11/20 one, from before
  assert.equal(bank.titheEvent(snap, links, '2026-12-04', { tz: TZ, today: '2026-12-08', used: [t.key] }), null);
  assert.equal(bank.titheEvent(snap, {}, '2026-12-04', { tz: TZ, today: '2026-12-08' }), null);
});

// Jen, Dec 4: one bank's hiccup at SimpleFIN showed as 5 accounts needing reconnecting, then an
// answer with no accounts emptied Balances while her banks were fine.
test("only a sign-in problem says reconnect; a one-time miss clears by itself", () => {
  const now = at('2026-12-04', 8);
  const a = { id: 'A1', conn: 'C1', balanceDate: now - 3600000 };
  const p = (errors, acct = a) => bank.problemOf(acct, { errors }, now);
  assert.equal(p([]), null);
  assert.deepEqual(p([{ code: 'con.auth', msg: 'Sign in again.', conn: 'C1', acct: '' }]), { msg: 'Sign in again.', signIn: true });
  assert.deepEqual(p([{ code: 'act.failed', msg: 'Try again later.', conn: '', acct: 'A1' }]), { retry: true });
  assert.deepEqual(p([{ code: 'con.', msg: 'Something.', conn: 'C1', acct: '' }]), { retry: true });
  assert.equal(p([{ code: 'act.failed', msg: 'x', conn: '', acct: 'A2' }]), null); // another account's problem
  // Nothing new for 3 days, no sign-in problem: old, not blamed on a sign-in (Jen, Dec 4: Wells Fargo).
  assert.deepEqual(p([{ code: 'act.missingdata', msg: 'x', conn: '', acct: 'A1' }], { ...a, balanceDate: now - 3 * 86400000 }), { since: now - 3 * 86400000, old: true });
  assert.deepEqual(p([], { ...a, balanceDate: now - 3 * 86400000 }), { since: now - 3 * 86400000, old: true });
  // SimpleFIN's words say she's needed, whatever the code (Sam's Club, Michaels).
  assert.equal(p([{ code: 'con.', msg: "Your attention is needed at this institution's website. Please log in and follow the steps to resolve the issue.", conn: 'C1', acct: '' }]).signIn, true);
  assert.equal(p([{ code: 'gen.', msg: 'The answer or answers provided were incorrect.', conn: 'C1', acct: '' }]).signIn, true);
  // Only sign-in problems count toward "needs reconnecting".
  const snap = { fetchedAt: now, errors: [{ code: 'act.failed', msg: '', conn: 'CON-wf', acct: '' }], accounts: SNAP.accounts.filter((x) => x.id !== 'A-ch') };
  const v = bank.viewOf(snap, {}, { now });
  assert.equal(v.banks.find((x) => x.a.id === 'A-wf').problem.retry, true);
  assert.equal(v.problems, 0);
});

test('accounts left out of an answer keep what they showed, for 2 weeks', () => {
  const t0 = at('2026-12-04', 7), t1 = at('2026-12-04', 16);
  const prev = { v: 1, fetchedAt: t0, errors: [], accounts: SNAP.accounts };
  const empty = { v: 1, fetchedAt: t1, errors: [], accounts: [] };
  const m = bank.keepMissing(empty, prev, t1);
  assert.equal(m.accounts.length, SNAP.accounts.length);
  assert.ok(m.accounts.every((a) => a.keptSince === t0));
  assert.equal(m.fetchedAt, t1);
  // Shown with its old balance, and a note that clears by itself.
  const v = bank.viewOf(m, {}, { now: t1 });
  assert.equal(v.inBank, bank.viewOf(prev, {}, { now: t1 }).inBank);
  assert.equal(v.banks.find((x) => x.a.id === 'A-sav').problem.retry, true);
  // Kept again at the next answer, with the first time it went missing.
  const t2 = at('2026-12-05', 6);
  const m2 = bank.keepMissing({ ...empty, fetchedAt: t2, accounts: [{ ...SNAP.accounts[0], balance: 1 }] }, m, t2);
  assert.equal(m2.accounts.find((a) => a.id === 'A-wf').balance, 1); // back: the new one
  assert.equal(m2.accounts.find((a) => a.id === 'A-wf').keptSince, undefined);
  assert.equal(m2.accounts.find((a) => a.id === 'A-sav').keptSince, t0);
  // Missing 2 days: may need her to sign in again. Missing 2 weeks: gone.
  assert.equal(bank.problemOf(m2.accounts.find((a) => a.id === 'A-sav'), m2, t0 + 3 * 86400000).old, true);
  assert.equal(bank.keepMissing(empty, m2, t0 + 15 * 86400000).accounts.length, 0);
});
