// The Undo bar running out takes only the bar off the screen (Jen, Dec 27): drawing the screen
// again lost what she was typing.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';

let bar = null, draws = 0;
const root = { set innerHTML(h) { draws++; bar = null; }, insertAdjacentHTML() { bar = { remove() { bar = null; } }; }, querySelector: (s) => (s === '.undo' ? bar : null) };
globalThis.Dexie = FakeDexie;
globalThis.document = { getElementById: () => root, querySelectorAll: () => [], activeElement: null };
const ui = await import('../public/js/screens/ui.js');

test('the Undo bar runs out: it goes, and the screen is not drawn again', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  ui.offerUndo('Saved Bubble Wand.', () => {});
  bar = { remove() { bar = null; } }; // the bar shows once unlocked
  const before = draws;
  mock.timers.tick(6999);
  assert.ok(bar && ui.st.undo, 'still there just before 7 seconds');
  mock.timers.tick(1);
  assert.equal(bar, null);
  assert.equal(ui.st.undo, null);
  assert.equal(draws, before, 'nothing she is typing is redrawn');
  mock.timers.reset();
});

test('the prototype does the same', () => {
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  assert.match(proto, /st\.undoT = setTimeout\(\(\) => \{ st\.undo = null; root\.querySelector\('\.undo'\)\?\.remove\(\); \}, 7000\)/);
});
