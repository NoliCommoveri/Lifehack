// Bible study B4 (as the review reworked it): Add several. The ordinary form, one after another,
// each saved as she goes and filled in from the one above; Done offers one Undo for all, which
// keeps anything changed since. Driven through the shared screens with records in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import { FI_COURSES } from '../public/js/core/fi.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');
sd.useCogwa(await import('../public/js/core/cogwa.js'));
sv.useFi({ FI_COURSES });

const T = '2026-11-30';
function makeIo({ study = [] } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'studyList' }, study, undos: [], toasts: [],
    entries: () => io.study, marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}),
    async save(table, id, data) { id ||= 'new' + ++n; const e = io.study.find((x) => x.id === id); if (e) e.data = data; else io.study.push({ id, data }); return id; },
    async remove(table, id) { io.study = io.study.filter((x) => x.id !== id); },
    async saveMark() {},
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const tap = (io, act, d = {}) => sv.studyAct(act, d, io);
const cx = (io) => sv.studyCx(io);
const spk = { id: 'x-jon-smith', title: 'Mr.', first: 'Jon', last: 'Smith' };
const cong = { id: 'akron-oh', city: 'Akron', state: 'OH', country: 'US' };

test('Add several is on My study, Sermons, FI classes and My plan', () => {
  const io = makeIo();
  for (const kind of [null, 'sermon', 'fi']) assert.match(sv.studyListHtml({ kind }, cx(io)), /data-act="bStart"/);
  assert.match(sv.planHtml({}, cx(io)), /data-act="bStart"[^>]*data-s="planned"/);
});

test('each one is saved the moment she taps Save; the next is filled in from the one above', async () => {
  const io = makeIo();
  await tap(io, 'bStart', { k: 'sermon' });
  assert.equal(io.st.screen, 'studyBatch');
  assert.match(sv.batchHtml(io.st.batch, cx(io)), /Add the first one/);
  await tap(io, 'bBlank');
  Object.assign(io.st.sForm, { title: 'The Book of Ruth', speaker: spk, cong, done: '2026-11-20', passages: [{ book: 'Ruth', chapters: [1, 2] }] });
  await tap(io, 'sSave');
  assert.equal(io.st.screen, 'studyBatch');
  assert.equal(io.study.length, 1, 'saved straight away, not held for the end');
  assert.equal(io.undos.length, 0, 'no Undo for each one; Done has one for all');

  await tap(io, 'bNext');
  const f = io.st.sForm;
  assert.equal(f.ui.fromAbove, true);
  assert.deepEqual([f.kind, f.status, f.done, f.speaker.id, f.cong.id], ['sermon', 'done', '2026-11-20', spk.id, cong.id]);
  assert.deepEqual([f.title, f.passages, f.given, f.note], ['', [], '', '']);
  assert.match(sv.studyFormHtml(f, cx(io)), /Filled in from the one above/);
  // Start blank instead keeps watched or planned and the day, and nothing else.
  await tap(io, 'bBlankForm');
  assert.equal(io.st.sForm.speaker, null);
  assert.equal(io.st.sForm.batch, true);
  assert.equal(io.st.sForm.done, '2026-11-20');
});

test('an FI class: the next session, and the next class from FI’s list with its verses', async () => {
  const io = makeIo();
  const ex = FI_COURSES.find((c) => c.id === 'exodus') || FI_COURSES[0];
  await tap(io, 'bStart', { k: 'fi' });
  await tap(io, 'bBlank');
  io.st.fiv = { from: 'form', course: ex.id };
  await tap(io, 'fiPick', { n: ex.classes[0].n });
  assert.equal(io.st.sForm.batch, true, 'picking from FI’s list keeps her in Add several');
  await tap(io, 'sSave');
  assert.equal(io.st.screen, 'studyBatch');
  await tap(io, 'bNext');
  const f = io.st.sForm, k = ex.classes[1];
  assert.equal(f.session, String(k.n));
  assert.equal(f.course, ex.title);
  assert.deepEqual(f.fi, { course: ex.id, n: k.n, sure: k.sure !== false, v: sd.passagesText(k.passages) });
  assert.equal(sd.passagesText(f.passages), sd.passagesText(k.passages));

  // Typed in by hand: the title, instructor and how many carry over; the session goes up one.
  const g = sv.nextFromAbove({ kind: 'fi', status: 'done', done: '2026-11-01', course: 'Fundamentals of Belief', session: 3, sessions: 8, speaker: spk }, T);
  assert.deepEqual([g.course, g.session, g.sessions, g.speaker.id, g.done, g.passages.length], ['Fundamentals of Belief', '4', 8, spk.id, '2026-11-01', 0]);
});

test('planned ones go to the end of My plan in the order she added them', async () => {
  const io = makeIo({ study: [{ id: 'p1', data: { kind: 'sermon', status: 'planned', order: 1, title: 'First', passages: [] } }] });
  io.st.screen = 'studyPlan';
  await tap(io, 'bStart', { k: 'sermon', s: 'planned' });
  for (const title of ['A', 'B']) { await tap(io, 'bBlank'); assert.equal(io.st.sForm.status, 'planned'); io.st.sForm.title = title; await tap(io, 'sSave'); }
  assert.deepEqual(sd.plannedEntries(io.study).map((e) => e.data.title), ['First', 'A', 'B']);
  assert.equal(io.study.find((e) => e.id === 'p1').data.order, 1, 'nothing else renumbered');
  await tap(io, 'bDone');
  assert.equal(io.st.screen, 'studyPlan');
});

test('Done: one Undo for all, keeping one changed since on another phone; rows open and save within the sitting', async () => {
  const io = makeIo();
  await tap(io, 'bStart', { k: 'sermon' });
  for (const title of ['One', 'Two', 'Three', 'Four']) { await tap(io, 'bBlank'); io.st.sForm.title = title; await tap(io, 'sSave'); }
  assert.match(sv.batchHtml(io.st.batch, cx(io)), /1 more added/, 'the newest three, the rest folded');
  // Change one through its row: still part of the sitting.
  const one = io.study.find((e) => e.data.title === 'One');
  await tap(io, 'sOpen', { id: one.id });
  io.st.sForm.title = 'One, fixed'; await tap(io, 'sSave');
  assert.equal(io.st.screen, 'studyBatch');
  // Another phone changes Two afterwards.
  const two = io.study.find((e) => e.data.title === 'Two');
  two.data = { ...two.data, note: 'from the other phone', at: two.data.at + 1000 };
  await tap(io, 'bDone');
  assert.equal(io.st.screen, 'studyList');
  const [text, undo] = io.undos.at(-1);
  assert.equal(text, 'Added 4 to your study.');
  await undo();
  assert.deepEqual(io.study.map((e) => e.data.title), ['Two']);
  assert.equal(io.toasts.at(-1), 'Kept 1 you changed since.');
});

test('stopping partway loses nothing: what was saved stays; Cancel saves nothing', async () => {
  const io = makeIo();
  await tap(io, 'bStart', { k: 'sermon' });
  await tap(io, 'bBlank'); io.st.sForm.title = 'Kept'; await tap(io, 'sSave');
  await tap(io, 'bNext'); io.st.sForm.title = 'Not this one'; await tap(io, 'sCancel');
  assert.equal(io.st.screen, 'studyBatch');
  io.st.batch = null; // the app was closed: the sitting is forgotten, her entry isn't
  assert.deepEqual(io.study.map((e) => e.data.title), ['Kept']);
  assert.match(sv.batchHtml(null, cx(io)), /bDone/);
});
