// Balances order (Jen, Nov 29): cards highest first with no-balance cards folded away, a typed
// credit limit, bank accounts grouped under labels, her paycheck accounts on top, and the
// second tithe account, whose deposits mark a paycheck's second tithe paid.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as bank from '../public/js/core/bank.js';
import { toMove, usedDeposits } from '../public/js/core/tithes.js';

const at = (iso, h = 12) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10), h + 5);
const T = (id, iso, amount, desc, more = {}) => ({ id, amount, desc, posted: at(iso), at: null, pending: false, ...more });
const A = (id, name, balance, tx = []) => ({ id, name, org: 'Bank', conn: 'C', balance, balanceDate: at('2026-12-04', 6), tx });
const SNAP = { v: 1, fetchedAt: at('2026-12-04', 7), errors: [], accounts: [
  A('chk', 'Checking', 900), A('bil', 'Bills', 300), A('old', 'Old checking', 0), A('sv1', 'Savings A', 50), A('sv2', 'Savings B', 610),
  A('t2', 'Tithe savings', 410, [T('d1', '2026-11-29', 120, 'TRANSFER'), T('d2', '2026-12-03', 240.5, 'TRANSFER'), T('p', '2026-12-04', 120, 'TRANSFER', { pending: true })]),
  A('misc', 'Spare', 5),
  A('c1', 'Visa Card', -200), A('c2', 'Discover Card', -1500), A('c3', 'Store Card', 0), A('c4', 'Gas Card', 0),
] };
const DEPS = [{ id: 'a', name: 'Bills account' }, { id: 'b', name: 'Checking' }];
const LINKS = {
  chk: { to: 'dep:b' }, bil: { to: 'dep:a' }, t2: { to: 'tithe', since: '2026-11-20' }, old: { to: 'bank', group: 'Not in use' },
  sv1: { to: 'bank', group: 'Savings' }, sv2: { to: 'bank', group: 'Savings' }, misc: { to: 'bank' },
  c1: { to: 'card', limit: 1000 }, c2: { to: 'card' }, c3: { to: 'card' }, c4: { to: 'card' },
};

test('banks: paycheck accounts in pay order, then the tithe account, then the rest; labels fold away', () => {
  const v = bank.viewOf(SNAP, LINKS, { deposits: DEPS });
  assert.deepEqual(v.top.map((x) => x.a.id), ['bil', 'chk', 't2', 'misc']);
  assert.deepEqual(v.groups.map((g) => [g.name, g.list.map((x) => x.a.id), g.total]), [['Savings', ['sv2', 'sv1'], 660], ['Not in use', ['old'], 0]]);
  assert.equal(v.inBank, 900 + 300 + 0 + 50 + 610 + 410 + 120 + 5); // labels still count; the tithe account's pending $120 counts (Jen, Dec 13)
  assert.equal(v.tithe.a.id, 't2');
  assert.deepEqual(v.unmatched, []);
});

test('Retirement accounts are left out of In the bank and added up on their own (Jen, Dec 1)', () => {
  assert.equal(bank.viewOf(SNAP, LINKS, { deposits: DEPS }).retirement, null, 'none yet');
  const v = bank.viewOf(SNAP, { ...LINKS, sv1: { to: 'bank', group: 'Retirement' } }, { deposits: DEPS });
  const rt = v.groups.find((g) => g.name === 'Retirement').total;
  assert.ok(rt > 0); assert.equal(v.retirement, rt);
  assert.equal(v.inBank, 900 + 300 + 0 + 50 + 610 + 410 + 120 + 5 - v.retirement);
  assert.ok(v.groups.some((g) => g.name === 'Retirement'), 'still listed, under its label');
});

test('cards: highest owed first, no-balance cards behind one row, limit used as a share', () => {
  const v = bank.viewOf(SNAP, LINKS, { deposits: DEPS });
  assert.deepEqual(v.owing.map((x) => x.a.id), ['c2', 'c1']);
  assert.deepEqual(v.noBalance.map((x) => x.a.id), ['c4', 'c3']); // A to Z: Gas, Store
  const visa = v.owing[1];
  assert.equal(visa.limit, 1000); assert.equal(visa.used, 0.2); assert.equal(visa.left, 800);
  assert.equal(v.owing[0].limit, null);
});

test('Change what this is: an account with an empty link is asked about again', () => {
  const v = bank.viewOf(SNAP, { ...LINKS, misc: { to: '' }, old: { to: '', hidden: true } }, { deposits: DEPS });
  assert.deepEqual(v.unmatched.map((x) => x.a.id), ['misc']);
});

test('labels: the two standard ones first, then hers; limits are typed in dollars', () => {
  assert.deepEqual(bank.groupsOf({ x: { group: 'Old ones' }, y: { group: 'Savings' }, z: { group: 'Kids' } }), ['Savings', 'Not in use', 'Retirement', 'Kids', 'Old ones']);
  assert.equal(bank.cleanGroup('  Old   ones  '), 'Old ones');
  assert.deepEqual(bank.cleanLimit('$5,000'), { limit: 5000 });
  assert.deepEqual(bank.cleanLimit(''), { limit: null });
  assert.ok(bank.cleanLimit('lots').error);
});

test('second tithe: what to move, and a matching deposit marks it paid', () => {
  const paychecks = [{ payday: '2026-10-30', total: 1200 }, { payday: '2026-11-27', total: 1200 }, { payday: '2026-12-01', total: 1203.4 }, { payday: '2026-12-05', total: 0 }];
  const owed = toMove({ paychecks, setup: { counted: [] }, since: '2026-11-20' });
  assert.deepEqual(owed, [{ payday: '2026-11-27', amount: 120 }, { payday: '2026-12-01', amount: 120.34 }]);
  assert.deepEqual(toMove({ paychecks, since: '' }), []); // no second tithe account yet
  const opts = { tz: 'America/New_York', today: '2026-12-04' };
  const h = bank.titheMoveHints(SNAP, LINKS, owed, opts);
  assert.deepEqual(h['2026-11-27'], { amount: 120, day: '2026-11-29', tx: 't2|d1', total: 120 });
  assert.equal(h['2026-12-01'], undefined); // 240.50 isn't one paycheck's; the pending $120 doesn't count yet
  // Once paid (or turned down), that deposit isn't used again.
  const moves = { '2026-11-27': { payday: '2026-11-27', amount: 120, on: '2026-11-29', auto: true, tx: 't2|d1' } };
  assert.deepEqual(toMove({ paychecks, moves, since: '2026-11-20' }), [{ payday: '2026-12-01', amount: 120.34 }]);
  assert.deepEqual(bank.titheMoveHints(SNAP, LINKS, toMove({ paychecks, moves, since: '2026-11-20' }), { ...opts, used: usedDeposits(moves) }), {});
  const undone = { '2026-11-27': { ...moves['2026-11-27'], undone: true } };
  assert.equal(toMove({ paychecks, moves: undone, since: '2026-11-20' }).length, 2);
  assert.deepEqual(bank.titheMoveHints(SNAP, LINKS, owed.slice(0, 1), { ...opts, used: usedDeposits(undone) }), {});
});

test('second tithe: one deposit for two paychecks marks both', () => {
  const owed = [{ payday: '2026-11-27', amount: 120 }, { payday: '2026-12-01', amount: 120.34 }];
  const h = bank.titheMoveHints(SNAP, LINKS, owed, { tz: 'America/New_York', today: '2026-12-04', used: ['t2|d1'] });
  assert.deepEqual(Object.keys(h), ['2026-11-27', '2026-12-01']);
  assert.equal(h['2026-12-01'].tx, 't2|d2');
  assert.deepEqual(bank.titheMoveHints(SNAP, { ...LINKS, t2: { to: 'bank' } }, owed, { tz: 'America/New_York', today: '2026-12-04' }), {});
});

test('balances count pending charges and deposits, like her bank app (Jen, Nov 29: $843.28 posted, $719.98 available)', () => {
  const tx = [{ id: 'w', amount: -92.19, pending: true }, { id: 'a', amount: -31.11, pending: true }, { id: 'd', amount: 400, pending: true }, { id: 'p', amount: -125, pending: false }];
  // Posted plus everything pending (Jen, Dec 1; Dec 13: pending deposits count too, her bank makes them available):
  // the bank's available balance isn't used, even when it still has the pending charges in it.
  assert.deepEqual(bank.balanceParts({ balance: 843.28, available: 843.28, tx }, 'bank'), { now: 1119.98, posted: 843.28, pending: 276.7 });
  // No available balance: the same.
  assert.deepEqual(bank.balanceParts({ balance: 843.28, available: null, tx }, 'bank'), { now: 1119.98, posted: 843.28, pending: 276.7 });
  // Only pending charges: they come off.
  assert.deepEqual(bank.balanceParts({ balance: 843.28, tx: tx.filter((t) => t.id !== 'd') }, 'bank'), { now: 719.98, posted: 843.28, pending: -123.3 });
  // A card: pending charges add to what she owes (available is credit left, not used).
  assert.equal(bank.shownBalance({ balance: -500, available: 4500, tx: [{ amount: -40, pending: true }] }, 'card'), 540);
  // A pending payment on a card takes off what she owes.
  assert.equal(bank.shownBalance({ balance: -500, tx: [{ amount: -40, pending: true }, { amount: 100, pending: true }] }, 'card'), 440);
  const snap = { v: 1, fetchedAt: Date.now(), errors: [], accounts: [{ id: 'wf', name: 'Everyday Checking (7791)', org: 'Wells Fargo', conn: 'C', balance: 843.28, available: 843.28, balanceDate: Date.now(), tx }] };
  const v = bank.viewOf(snap, { wf: { to: 'bank' } });
  assert.equal(v.inBank, 1119.98);
  assert.equal(v.banks[0].posted, 843.28);
  assert.equal(v.banks[0].pendingAmt, 276.7);
});
