// FI's classes and COGWA's ministers load only when a page needs them (Jen, Nov 30), and the
// service worker copies them on first use rather than at install.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import { made } from '../tools/build-sw.mjs';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');

function makeIo(screen, load) {
  const io = { st: { sv: {}, screen, fiv: {} }, renders: 0, asked: [], entries: () => [], marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}),
    async save() {}, async remove() {}, async saveMark() {}, go(s) { io.st.screen = s; }, render() { io.renders++; }, toast() {}, undo() {},
    today: () => '2026-11-30', dayLabel: (d) => d, canEdit: () => true,
    load: async (name) => { io.asked.push(name); return load(name); } };
  return io;
}
const tick = () => new Promise((r) => setTimeout(r, 10));

test('Bible study and Today’s bar never download either list', async () => {
  const io = makeIo('bible', () => { throw new Error('not here'); });
  sv.bibleHtml(io.st.sv, sv.studyCx(io)); sv.bibleBarHtml(sv.studyCx(io));
  await tick();
  assert.deepEqual(io.asked, []);
  assert.equal(sd.cogwaLoaded(), false);
});

test('no signal the first time: a note with Try again, never retried by itself', async () => {
  let ok = false;
  const io = makeIo('studyFi', async (name) => { if (!ok) throw new Error('offline'); return name === 'fi' ? import('../public/js/core/fi.js') : import('../public/js/core/cogwa.js'); });
  assert.match(sv.fiListHtml(io.st.fiv, sv.studyCx(io)), /Getting FI’s class list…/);
  await tick();
  assert.match(sv.fiListHtml(io.st.fiv, sv.studyCx(io)), /need a signal the first time[\s\S]*Try again/);
  await tick(); await tick();
  assert.deepEqual(io.asked, ['fi'], 'asked once');
  ok = true;
  await sv.studyAct('listRetry', { n: 'fi' }, io);
  sv.studyCx(io); await tick();
  assert.match(sv.fiListHtml(io.st.fiv, sv.studyCx(io)), /Exodus/);
});

test('the speaker form fetches COGWA’s list; then a congregation fills in its minister', async () => {
  const io = makeIo('studyEdit', () => import('../public/js/core/cogwa.js'));
  sv.studyCx(io); await tick();
  assert.deepEqual(io.asked, ['cogwa']);
  assert.ok(sd.cogwaLoaded());
  assert.ok(sd.findCongs(sd.allCongs(), 'akr').some((c) => c.id === 'c-akron-canton-oh'));
});

test('the phone copies both lists the first time they’re used, not at install', () => {
  const sw = made();
  const files = JSON.parse(/const FILES = (\[.*?\]);/s.exec(sw)[1]), big = JSON.parse(/const BIG = (\{.*?\});/s.exec(sw)[1]);
  assert.ok(!files.includes('/js/core/fi.js') && !files.includes('/js/core/cogwa.js'));
  assert.ok(big['/js/core/fi.js'] && big['/js/core/cogwa.js']);
});
