// Breaks and lunch move every day (Jen, Nov 29): each day keeps its own, a day she didn't set
// uses the last one before it, and times are typed in 5-minute steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blocksOn, afterAt, cleanHours, DEFAULT_BLOCKS } from '../public/js/core/work.js';

const L = (after) => [{ kind: 'lunch', label: 'Lunch', after, len: 30 }];
test("each day keeps its own breaks; a day she didn't set uses the one before", () => {
  const days = { '2026-11-30': L(120), '2026-12-01': L(80) };
  assert.equal(blocksOn('2026-11-30', days)[0].after, 120); // Monday lunch at 1:00
  assert.equal(blocksOn('2026-12-01', days)[0].after, 80);  // Tuesday at 12:20
  assert.equal(blocksOn('2026-12-03', days)[0].after, 80);  // Thursday: Tuesday's
  assert.equal(blocksOn('2026-11-29', days), DEFAULT_BLOCKS); // before any: her usual
});
test('a typed time is minutes after work starts, in 5-minute steps, inside the shift', () => {
  const shift = { start: '11:00', end: '20:00' };
  assert.equal(afterAt(shift, '13:00', 30), 120);
  assert.equal(afterAt(shift, '12:22', 30), 80);
  assert.equal(afterAt(shift, '10:30', 30), null);
  assert.equal(afterAt(shift, '19:45', 30), null);
  assert.equal(afterAt(shift, 'noon'), null);
});
test("a day's own hours: 5-minute steps, end after start", () => {
  assert.deepEqual(cleanHours('10:03', '18:36'), { start: '10:05', end: '18:35' });
  assert.ok(cleanHours('18:00', '09:00').error);
  assert.ok(cleanHours('', '09:00').error);
});
