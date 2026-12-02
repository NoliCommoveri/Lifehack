// Back puts her where she was (Jen, Dec 2: "make it sticky").
import test from 'node:test';
import assert from 'node:assert/strict';
import { backSpot, BACK_SPOTS } from '../public/js/core/backspot.js';

test('a new screen starts at the top; Back returns to where she was, screen by screen', () => {
  const memo = [];
  assert.equal(backSpot(memo, 'more', 'contacts', 120), 0);
  assert.equal(backSpot(memo, 'contacts', 'contact', 1850), 0);
  assert.equal(backSpot(memo, 'contact', 'family', 300), 0);
  assert.equal(backSpot(memo, 'family', 'contact', 0), 300);
  assert.equal(backSpot(memo, 'contact', 'contacts', 300), 1850);
  assert.equal(backSpot(memo, 'contacts', 'more', 1850), 120);
  assert.deepEqual(memo, []);
});

test('a screen she reaches another way starts at the top, and the list never grows past its limit', () => {
  const memo = [];
  backSpot(memo, 'more', 'contacts', 500); backSpot(memo, 'contacts', 'contact', 900);
  assert.equal(backSpot(memo, 'contact', 'today', 0), 0);
  for (let i = 0; i < 50; i++) backSpot(memo, 's' + i, 't' + i, i);
  assert.equal(memo.length, BACK_SPOTS);
});
