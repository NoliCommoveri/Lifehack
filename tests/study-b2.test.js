// Bible study B2: her plan, Next up with I watched it, earlier marks merging in, My study's
// search. Driven through the shared screens (screens/studyview.js) with records in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import * as bible from '../public/js/core/bible.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');

const T = '2026-11-30';
function makeIo({ study = [], marks = {} } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'bible' }, study, marksM: marks, undos: [], toasts: [],
    entries: () => io.study, marks: () => io.marksM, mySpeakers: () => ({}), myCongs: () => ({}),
    async save(table, id, data) { id ||= 'new' + ++n; const e = io.study.find((x) => x.id === id); if (e) e.data = data; else io.study.push({ id, data }); return id; },
    async remove(table, id) { io.study = io.study.filter((x) => x.id !== id); },
    async saveMark(book, data) { io.marksM = { ...io.marksM, [book]: data }; },
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const tap = (io, act, d = {}) => sv.studyAct(act, d, io);
const cx = (io) => sv.studyCx(io);
const ruth = { book: 'Ruth', chapters: [1, 2, 3, 4], last: { ch: 4, date: '2026-10-20', at: 1 } };

test('plan a sermon and a class; the first is Next up on Bible study and on Today’s bar; ↑ ↓ change the order', async () => {
  const io = makeIo();
  assert.match(sv.bibleHtml(io.st.sv, cx(io)), /My plan[\s\S]*Plan sermons and classes to watch next/);
  await tap(io, 'sPlanNew');
  assert.equal(io.st.sForm.status, 'planned');
  assert.doesNotMatch(sv.studyFormHtml(io.st.sForm, cx(io)), /Watched on/, 'a planned one has no Watched on');
  Object.assign(io.st.sForm, { title: 'The Book of Ruth', passages: [{ book: 'Ruth', chapters: [1, 2, 3, 4] }] });
  await tap(io, 'sSave');
  await tap(io, 'sPlanNew');
  Object.assign(io.st.sForm, { kind: 'fi', course: 'Fundamentals of Belief', session: '4' });
  await tap(io, 'sSave');
  const plan = sd.plannedEntries(io.study);
  assert.deepEqual(plan.map((e) => sd.entryTitle(e.data)), ['The Book of Ruth', 'Fundamentals of Belief, session 4']);
  assert.ok(plan.every((e) => e.data.done == null));
  const page = sv.bibleHtml(io.st.sv, cx(io));
  assert.match(page, /Next up[\s\S]*“The Book of Ruth”[\s\S]*I watched it[\s\S]*My plan · 2 planned[\s\S]*Log FI class or sermon/);
  assert.match(sv.bibleBarHtml(cx(io)), /Next up: <strong>The Book of Ruth<\/strong> \(sermon\)/);
  assert.equal(sd.studied(io.study, {}).Ruth, undefined, 'planned chapters are not marked');
  await tap(io, 'sDown', { id: plan[0].id });
  assert.equal(sd.entryTitle(sd.plannedEntries(io.study)[0].data), 'Fundamentals of Belief, session 4');
  assert.match(sv.bibleBarHtml(cx(io)), /\(FI class\)/);
  assert.match(sv.planHtml(io.st.sv, cx(io)), /Next up[\s\S]*Fundamentals of Belief[\s\S]*The Book of Ruth/);
});

test('I watched it asks When? (today or an earlier day), marks its chapters, takes in her earlier marks, and Undo puts it all back', async () => {
  const io = makeIo({ study: [{ id: 'p1', data: { kind: 'sermon', status: 'planned', order: 1, title: 'The Book of Ruth', passages: [{ book: 'Ruth', chapters: [1, 2, 3, 4] }], at: 1 } }], marks: { Ruth: { ...ruth } } });
  await tap(io, 'sWatch', { id: 'p1' });
  assert.match(sv.bibleHtml(io.st.sv, cx(io)), /When\?[\s\S]*type="date" id="sWatchDay" value="2026-11-30" max="2026-11-30"[\s\S]*Not now/);
  sv.studyInput({ target: { id: 'sWatchDay', dataset: {}, value: '2026-11-24' } }, io);
  await tap(io, 'sWatchSave', { id: 'p1' });
  const e = io.study.find((x) => x.id === 'p1');
  assert.equal(e.data.status, 'done');
  assert.equal(e.data.done, '2026-11-24');
  assert.equal(e.data.order, undefined);
  assert.deepEqual(io.marksM.Ruth.chapters, [], 'Earlier study is emptied, never deleted');
  assert.deepEqual(e.data.merged, [{ src: 'earlier', day: '2026-10-20', book: 'Ruth', chapters: [1, 2, 3, 4] }]);
  assert.deepEqual(sd.studied(io.study, io.marksM).Ruth.chapters, [1, 2, 3, 4]);
  await io.undos.at(-1)[1]();
  assert.equal(io.study[0].data.status, 'planned');
  assert.deepEqual(io.marksM.Ruth.chapters, [1, 2, 3, 4]);
});

test('a later day is refused; Not now closes When?', async () => {
  const io = makeIo({ study: [{ id: 'p1', data: { kind: 'fi', status: 'planned', order: 1, course: 'X', passages: [], at: 1 } }] });
  await tap(io, 'sWatch', { id: 'p1' });
  io.st.sv.watchDay = '2026-12-05';
  await tap(io, 'sWatchSave', { id: 'p1' });
  assert.equal(io.study[0].data.status, 'planned');
  await tap(io, 'sWatchNo');
  assert.doesNotMatch(sv.bibleHtml(io.st.sv, cx(io)), /When\?/);
});

test('a done sermon takes in quick taps and Earlier study; removing it gives them back where they were', async () => {
  const quick = { id: 'q1', data: { kind: 'own', status: 'done', quick: true, topic: '', note: '', done: '2026-11-20', passages: [{ book: 'Psalms', chapters: [23, 24] }, { book: 'John', chapters: [3] }], at: 1 } };
  const io = makeIo({ study: [quick], marks: { Ruth: { ...ruth } } });
  await tap(io, 'sNew', { k: 'sermon' });
  Object.assign(io.st.sForm, { title: 'Shepherds', passages: [{ book: 'Psalms', chapters: [23] }, { book: 'Ruth', chapters: [2] }] });
  await tap(io, 'sSave');
  const serm = io.study.find((x) => x.data.title === 'Shepherds');
  assert.deepEqual(io.study.find((x) => x.id === 'q1').data.passages, [{ book: 'Psalms', chapters: [24] }, { book: 'John', chapters: [3] }]);
  assert.deepEqual(io.marksM.Ruth.chapters, [1, 3, 4]);
  assert.equal(serm.data.merged.length, 2);
  // A chapter taken off the sermon goes back to where it came from.
  await tap(io, 'sOpen', { id: serm.id });
  io.st.sForm.passages = [{ book: 'Psalms', chapters: [23] }];
  await tap(io, 'sSave');
  assert.deepEqual(io.marksM.Ruth.chapters, [1, 2, 3, 4]);
  assert.deepEqual(serm.data.merged, [{ src: 'quick', day: '2026-11-20', book: 'Psalms', chapters: [23] }]);
  // Removing it: Psalm 23 goes back to Nov 20's taps.
  await tap(io, 'sOpen', { id: serm.id });
  await tap(io, 'sRemove');
  assert.ok(!io.study.some((x) => x.id === serm.id));
  assert.deepEqual(io.study.find((x) => x.id === 'q1').data.passages, [{ book: 'Psalms', chapters: [23, 24] }, { book: 'John', chapters: [3] }]);
  assert.deepEqual(sd.studied(io.study, io.marksM).Psalms.chapters, [23, 24]);
});

test('a quick-tap entry left empty goes; one with a topic is never emptied into a sermon', async () => {
  const io = makeIo({ study: [
    { id: 'q1', data: { kind: 'own', status: 'done', quick: true, topic: '', note: '', done: '2026-11-20', passages: [{ book: 'Jonah', chapters: [1] }], at: 1 } },
    { id: 'o1', data: { kind: 'own', status: 'done', topic: 'Mercy', note: '', done: '2026-11-21', passages: [{ book: 'Jonah', chapters: [2] }], at: 2 } },
  ] });
  await tap(io, 'sNew', { k: 'sermon' });
  Object.assign(io.st.sForm, { title: 'Jonah', passages: [{ book: 'Jonah', chapters: [1, 2, 3, 4] }] });
  await tap(io, 'sSave');
  assert.ok(!io.study.some((x) => x.id === 'q1'), 'the empty quick entry goes');
  assert.deepEqual(io.study.find((x) => x.id === 'o1').data.passages, [{ book: 'Jonah', chapters: [2] }], 'her typed study keeps its chapter');
  await io.undos.at(-1)[1]();
  assert.deepEqual(io.study.find((x) => x.id === 'q1').data.passages, [{ book: 'Jonah', chapters: [1] }], 'Undo brings it back');
});

test('Move back to my plan: it goes first on her plan and gives back what it took in', async () => {
  const io = makeIo({ study: [{ id: 'p2', data: { kind: 'fi', status: 'planned', order: 1, course: 'Later', passages: [], at: 1 } }], marks: { Ruth: { ...ruth } } });
  await tap(io, 'sNew', { k: 'sermon' });
  Object.assign(io.st.sForm, { title: 'Ruth', passages: [{ book: 'Ruth', chapters: [1, 2, 3, 4] }] });
  await tap(io, 'sSave');
  const e = io.study.find((x) => x.data.title === 'Ruth');
  await tap(io, 'sOpen', { id: e.id });
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /Move back to my plan/);
  await tap(io, 'sToPlan');
  assert.equal(io.st.screen, 'studyPlan');
  assert.deepEqual(sd.plannedEntries(io.study).map((x) => x.id), [e.id, 'p2']);
  assert.equal(e.data.done, null);
  assert.deepEqual(io.marksM.Ruth.chapters, [1, 2, 3, 4]);
});

test('My study finds entries by title, speaker, congregation, book or note', () => {
  const e = { id: 'a', data: { kind: 'sermon', status: 'done', title: 'Songs of Ascent', speaker: { title: 'Mr.', first: 'Chad', last: 'Messerly' }, cong: { city: 'Akron-Canton', state: 'OH', country: 'US' }, passages: [{ book: 'Psalms', chapters: [120] }], note: 'Journey to Jerusalem', done: T } };
  for (const q of ['songs', 'messerly', 'chad', 'akron', 'ohio', 'psalm', 'jerusalem', 'sermon']) assert.ok(sd.matchEntry(e, q), q);
  assert.ok(!sd.matchEntry(e, 'ruth'));
  const io = makeIo({ study: [e, { id: 'b', data: { kind: 'own', status: 'done', topic: 'Faith', passages: [], done: T } }] });
  io.st.sv.q = 'faith';
  const h = sv.studyFoundHtml({ ...io.st.sv, kind: null }, cx(io));
  assert.match(h, /Faith/); assert.doesNotMatch(h, /Songs of Ascent/);
});

test('absorbable and mergedLeft', () => {
  const ps = [{ book: 'Ruth', chapters: [1, 2] }];
  assert.deepEqual(sd.absorbable([], { Ruth: ruth }, ps, null), [{ src: 'earlier', day: '2026-10-20', book: 'Ruth', chapters: [1, 2] }]);
  const r = sd.mergedLeft([{ src: 'earlier', day: 'd', book: 'Ruth', chapters: [1, 2] }], [{ book: 'Ruth', chapters: [2] }]);
  assert.deepEqual(r, { left: [{ src: 'earlier', day: 'd', book: 'Ruth', chapters: [2] }], back: [{ src: 'earlier', day: 'd', book: 'Ruth', chapters: [1] }] });
  assert.equal(bible.TOTAL_CHAPTERS, 1189);
});
