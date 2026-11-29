// Cash envelopes, and second tithe as what she really holds (Jen, Nov 29).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanEnvelope, cashTotal, spendFrom, sortEnvelopes, titheCash } from '../public/js/core/cash.js';
import { heldFor, titheSummary } from '../public/js/core/tithes.js';
import { bankLabel, viewOf } from '../public/js/core/bank.js';

test('an envelope needs a name, its own name, and an amount of $0 or more', () => {
  assert.deepEqual(cleanEnvelope({ name: '  Emergency   fund ', amount: '$1,200.5', tithe: false }), { data: { name: 'Emergency fund', amount: 1200.5, tithe: false } });
  assert.deepEqual(cleanEnvelope({ name: 'Gifts', amount: '' }).data, { name: 'Gifts', amount: 0, tithe: false });
  assert.match(cleanEnvelope({ name: '', amount: '5' }).error, /name/);
  assert.match(cleanEnvelope({ name: 'gifts', amount: '5' }, [{ name: 'Gifts' }]).error, /already have/);
  assert.match(cleanEnvelope({ name: 'Gifts', amount: '-5' }).error, /how much/);
  assert.match(cleanEnvelope({ name: 'Gifts', amount: 'lots' }).error, /how much/);
});

test('totals, spending from one, and her order: second tithe first', () => {
  const list = [{ name: 'Gifts', amount: 40, tithe: false }, { name: 'Feast', amount: 200, tithe: true }];
  assert.equal(cashTotal(list), 240);
  assert.deepEqual(titheCash(list).map((e) => e.name), ['Feast']);
  assert.deepEqual(spendFrom({ amount: 200 }, 75.25), { amount: 124.75, used: 75.25 });
  assert.deepEqual(spendFrom({ amount: 50 }, 80), { amount: 0, used: 50 }); // never below $0
  assert.deepEqual(sortEnvelopes([{ data: list[0] }, { data: list[1] }]).map((r) => r.data.name), ['Feast', 'Gifts']);
});

test('second tithe is what her second tithe accounts and second tithe cash hold', () => {
  const held = heldFor({ accounts: [{ label: 'Chime Savings ••4002', balance: 1067.25 }], cash: [{ name: 'Feast', amount: 200 }] });
  assert.equal(held.total, 1267.25);
  // Her start number counted a paycheck twice: what she holds wins.
  const args = { today: '2026-11-29', setup: { since: '2026-11-26', secondNow: 1067.25, firstPaid: 0, counted: [] }, paychecks: [{ payday: '2026-11-27', total: 1705.53 }], expenses: [] };
  assert.equal(titheSummary(args).balance, 1237.8);
  const s = titheSummary({ ...args, held });
  assert.equal(s.balance, 1267.25);
  assert.equal(s.ledger, 1237.8);
  assert.equal(s.saved, 170.55); // first tithe due still counts the paycheck
  // Cash only, no account: just the cash.
  assert.equal(heldFor({ cash: [{ name: 'Feast', amount: 90 }] }).total, 90);
  // Nothing marked, or a balance this phone can't see (a helper's): the running number.
  assert.equal(heldFor({}), null);
  assert.equal(heldFor({ accounts: [{ label: '', balance: null }], cash: [{ name: 'Feast', amount: 90 }] }), null);
});

test('more than one second tithe account, and a bank name with a lost character', () => {
  const now = Date.now(), A = (id, name, balance) => ({ id, name, org: 'Wells Fargo', conn: 'C', balance, balanceDate: now, tx: [] });
  const v = viewOf({ accounts: [A('a', 'Savings (1111)', 100), A('b', 'Way2Save�� Savings ...7994 (7994)', 557.58)], errors: [] }, { a: { to: 'tithe' }, b: { to: 'tithe' } });
  assert.deepEqual(v.tithes.map((x) => x.balance), [100, 557.58]);
  assert.equal(bankLabel(A('b', 'Way2Save�� Savings ...7994 (7994)', 0)), 'Wells Fargo Way2Save Savings ••7994');
});
