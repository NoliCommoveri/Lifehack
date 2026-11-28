import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addUse, bytesText } from '../public/js/core/datause.js';

test('data use adds up by month and keeps last month', () => {
  const nov = new Date(2026, 10, 28);
  let u = addUse(null, 100, 2000, nov);
  u = addUse(u, 50, 1000, nov);
  assert.deepEqual({ month: u.month, up: u.up, down: u.down, requests: u.requests }, { month: '2026-11', up: 150, down: 3000, requests: 2 });
  const dec = addUse(u, 10, 20, new Date(2026, 11, 1));
  assert.equal(dec.month, '2026-12');
  assert.equal(dec.up + dec.down, 30);
  assert.deepEqual(dec.last, { month: '2026-11', up: 150, down: 3000, requests: 2 });
});

test('sizes in plain words', () => {
  assert.equal(bytesText(500), '500 bytes');
  assert.equal(bytesText(40 * 1024), '40 KB');
  assert.equal(bytesText(1.5 * 1024 * 1024), '1.5 MB');
});
