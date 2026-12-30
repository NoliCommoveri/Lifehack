import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClock, decode, newer } from '../public/js/core/hlc.js';

test('stamps keep increasing even if the clock stands still or goes back', () => {
  let t = 1000;
  const c = createClock('A', () => t);
  const a = c.now(); const b = c.now(); t = 500; const d = c.now();
  assert.ok(a < b && b < d);
});

test('receive: later local edits win over what was seen', () => {
  const fast = createClock('fast', () => 9_000_000);
  const slow = createClock('slow', () => 1000);
  const seen = fast.now();
  slow.receive(seen);
  const mine = slow.now();
  assert.equal(newer(seen, mine), mine);
  assert.equal(decode(mine).deviceId, 'slow');
});

test('a full counter carries into the milliseconds: five digits always, each stamp after the last', () => {
  const c = createClock('A', () => 1000);
  let last = '0000000005000-99999-B';
  c.receive(last);
  for (let n = 0; n < 3; n++) { const s = c.now(); assert.match(s, /^\d{13}-\d{5}-A$/); assert.ok(s > last, s); last = s; }
});
