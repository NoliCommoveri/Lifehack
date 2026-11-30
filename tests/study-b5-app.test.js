// Bible study B5 in the app: Print on Bible study and the booklet, drawn by the app's own screen
// file (the prototype draws the same pages from screens/studyview.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
const ui = await import('../public/js/screens/ui.js');
const { section } = await import('../public/js/screens/study.js');

test('the app has Print my study and the booklet, with the right back arrows', () => {
  ui.st.study = [{ id: 's1', data: { kind: 'sermon', status: 'done', title: 'The Book of Ruth', done: '2026-11-30', passages: [{ book: 'Ruth', chapters: [1, 2, 3, 4] }], note: '' } }];
  ui.st.bibleMarks = {}; ui.st.mySpeakers = {}; ui.st.myCongs = {};
  const choice = section.screens.studyPrint.draw();
  assert.match(choice, /Print my study/);
  assert.match(choice, /What would you like to print\?/);
  assert.match(choice, /data-to="bible" aria-label="Back"/);
  const book = section.screens.studyBooklet.draw();
  assert.match(book, /<h1>My Bible Study<\/h1>/);
  assert.match(book, /Ruth 1–4 · “The Book of Ruth”/);
  assert.match(book, /data-to="studyPrint" aria-label="Back"/);
  assert.ok(section.taps.prWhat && section.taps.prClear);
});
