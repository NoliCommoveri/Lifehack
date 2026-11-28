import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge3, isMerged } from '../public/js/core/merge.js';

const bill = { name: 'Electric', amount: 118, every: 1, nextDue: '2026-12-03', payments: [{ due: '2026-11-03', paidOn: '2026-11-02', amount: 118 }] };
const paid = (b, due, paidOn, next) => ({ ...b, nextDue: next, payments: [...b.payments, { due, paidOn, amount: b.amount }] });

test('bills, cards and the work setup are merged; other records keep the newer edit', () => {
  assert.ok(isMerged('bills') && isMerged('accounts') && isMerged('work'));
  assert.ok(!isMerged('events') && !isMerged('settings'));
});

test('a payment from one phone and an amount from the other are both kept', () => {
  const ours = { ...bill, amount: 125 };
  const theirs = paid(bill, '2026-12-03', '2026-12-01', '2027-01-03');
  const m = merge3(bill, ours, theirs);
  assert.equal(m.amount, 125);
  assert.equal(m.nextDue, '2027-01-03');
  assert.equal(m.payments.length, 2);
});

test('payments marked on both phones are all kept, in order, even without the starting version', () => {
  const a = paid(bill, '2026-12-03', '2026-12-01', '2027-01-03');
  const b = { ...bill, payments: [{ due: '2026-10-03', paidOn: '2026-10-01', amount: 118 }, ...bill.payments] };
  const m = merge3(undefined, a, b);
  assert.deepEqual(m.payments.map((p) => p.due), ['2026-10-03', '2026-11-03', '2026-12-03']);
  assert.equal(m.nextDue, '2027-01-03', 'the later due date: paid stays paid');
});

test('a payment undone on one phone stays undone', () => {
  const base = paid(bill, '2026-12-03', '2026-12-01', '2027-01-03');
  const ours = bill;                       // she tapped Undo
  const theirs = { ...base, notes: 'autopay off' };
  const m = merge3(base, ours, theirs);
  assert.equal(m.payments.length, 1);
  assert.equal(m.notes, 'autopay off');
});

test('work schedules merge by schedule: one phone edits A, the other adds B', () => {
  const base = { presets: [{ id: 'A', name: 'Schedule A', start: '08:00', end: '16:45', days: [1, 2, 3, 4, 5] }], usualId: 'A' };
  const ours = { ...base, presets: [{ ...base.presets[0], start: '07:30' }] };
  const theirs = { ...base, presets: [...base.presets, { id: 'B', name: 'Schedule B', start: '10:00', end: '18:00', days: [1, 2, 3, 4] }] };
  const m = merge3(base, ours, theirs);
  assert.deepEqual(m.presets.map((p) => [p.id, p.start]), [['A', '07:30'], ['B', '10:00']]);
});

test('a schedule deleted on one phone stays deleted unless the other changed it', () => {
  const A = { id: 'A', start: '08:00' }, B = { id: 'B', start: '10:00' };
  const base = { presets: [A, B] };
  assert.deepEqual(merge3(base, { presets: [A] }, { presets: [A, B], usualId: 'A' }), { presets: [A], usualId: 'A' });
  assert.deepEqual(merge3(base, { presets: [A] }, { presets: [A, { ...B, start: '11:00' }] }).presets, [A, { id: 'B', start: '11:00' }]);
});

test('the same value changed on both phones: this phone’s change', () => {
  assert.equal(merge3({ amount: 1 }, { amount: 2 }, { amount: 3 }).amount, 2);
});

test("a phone that saved defaults before it had the record doesn't overwrite the real values", () => {
  const fresh = { presets: [{ id: 'A', name: 'Schedule A', start: '', end: '', days: [1, 2, 3, 4, 5] }], blocks: [] };
  const real = { presets: [{ id: 'A', name: 'Schedule A', start: '08:00', end: '16:45', days: [1, 2, 3, 4, 5] }, { id: 'B', start: '10:00', end: '18:00' }], blocks: [{ at: '12:00' }], usualId: 'A' };
  assert.deepEqual(merge3(undefined, fresh, real), real);
});
