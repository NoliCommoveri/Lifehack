import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occurrences, nextAfter, describe } from '../public/js/core/recurrence.js';

test('monthly on the 31st falls on the last day of short months', () => {
  const r = { freq: 'monthly', anchor: '2026-12-31' };
  assert.deepEqual(occurrences(r, '2026-12-01', '2027-04-30'), ['2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

test('monthly keeps its day, not +28 days', () => {
  const r = { freq: 'monthly', anchor: '2026-11-15' };
  assert.deepEqual(occurrences(r, '2026-11-01', '2027-01-31'), ['2026-11-15', '2026-12-15', '2027-01-15']);
});

test('every 3 months (pest control)', () => {
  const r = { freq: 'monthly', interval: 3, anchor: '2026-11-27' };
  assert.equal(nextAfter(r, '2026-11-27'), '2027-02-27');
});

test('every 2 weeks', () => {
  const r = { freq: 'weekly', interval: 2, anchor: '2026-11-03' };
  assert.deepEqual(occurrences(r, '2026-11-01', '2026-12-10'), ['2026-11-03', '2026-11-17', '2026-12-01']);
});

test('weekly on chosen days', () => {
  const r = { freq: 'weekly', anchor: '2026-11-25', byDay: [1, 3] }; // Mon, Wed; anchor is a Wednesday
  assert.deepEqual(occurrences(r, '2026-11-01', '2026-12-03'), ['2026-11-25', '2026-11-30', '2026-12-02']);
});

test('Feb 29 birthday shows on Feb 28 in other years', () => {
  const r = { freq: 'yearly', anchor: '1952-02-29' };
  assert.deepEqual(occurrences(r, '2027-01-01', '2028-12-31'), ['2027-02-28', '2028-02-29']);
});

test('skip exceptions and until', () => {
  const r = { freq: 'weekly', anchor: '2026-11-02', until: '2026-11-30' };
  assert.deepEqual(occurrences(r, '2026-11-01', '2026-12-31', [{ date: '2026-11-16', kind: 'skip' }]), ['2026-11-02', '2026-11-09', '2026-11-23', '2026-11-30']);
});

test('once and count', () => {
  assert.deepEqual(occurrences({ freq: 'once', anchor: '2026-12-01' }, '2026-11-01', '2026-12-31'), ['2026-12-01']);
  assert.deepEqual(occurrences({ freq: 'daily', anchor: '2026-12-01', count: 3 }, '2026-11-01', '2026-12-31'), ['2026-12-01', '2026-12-02', '2026-12-03']);
});

test('plain words', () => {
  assert.equal(describe({ freq: 'weekly', interval: 2 }), 'Every 2 weeks');
  assert.equal(describe({ freq: 'monthly' }), 'Every month');
});

test('dates show as mm/dd/yyyy', async () => {
  const { mdy, longDate, shortDate } = await import('../public/js/core/dates.js');
  assert.equal(mdy('2026-11-28'), '11/28/2026');
  assert.equal(longDate('2026-12-04'), 'Friday, 12/04/2026');
  assert.equal(shortDate('2027-01-01'), 'Fri 01/01/2027');
});
