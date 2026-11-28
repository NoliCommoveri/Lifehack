import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addUse, bytesText } from '../public/js/core/datause.js';

test('data use adds up by month (in her time zone) and keeps last month', () => {
  const nov = new Date('2026-11-28T15:00:00Z'), NY = 'America/New_York';
  let u = addUse(null, 100, 2000, nov, NY);
  u = addUse(u, 50, 1000, nov, NY);
  assert.deepEqual({ month: u.month, up: u.up, down: u.down, requests: u.requests }, { month: '2026-11', up: 150, down: 3000, requests: 2 });
  // 11:30 pm Nov 30 in Ooltewah is already Dec 1 in UTC: still November for her.
  assert.equal(addUse(u, 1, 1, new Date('2026-12-01T04:30:00Z'), NY).month, '2026-11');
  const dec = addUse(u, 10, 20, new Date('2026-12-01T12:00:00Z'), NY);
  assert.equal(dec.month, '2026-12');
  assert.equal(dec.up + dec.down, 30);
  assert.deepEqual(dec.last, { month: '2026-11', up: 150, down: 3000, requests: 2 });
});

test('sizes in plain words', () => {
  assert.equal(bytesText(500), '500 bytes');
  assert.equal(bytesText(40 * 1024), '40 KB');
  assert.equal(bytesText(1.5 * 1024 * 1024), '1.5 MB');
});
