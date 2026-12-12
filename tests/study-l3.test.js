// Bible study part 2, session L3 (docs/LEARNING-PLAN.md section 6): every date on a chapter, book,
// class and sermon, and Watch it again. Worked out when drawn, never written; a second watch
// counts once and never moves Next chapter. Driven through the shared screens with records in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import * as bible from '../public/js/core/bible.js';
import { FI_COURSES } from '../public/js/core/fi.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');
sd.useCogwa(await import('../public/js/core/cogwa.js'));
sv.useFi({ FI_COURSES });

const T = '2026-12-12';
function makeIo({ study = [], reviews = [], quizzes = [], marks = {} } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'bible' }, study, rv: reviews, qs: quizzes, undos: [], toasts: [],
    entries: () => io.study, marks: () => marks, mySpeakers: () => ({}), myCongs: () => ({}), quizzes: () => io.qs, reviews: () => io.rv,
    async save(table, id, data) { id ||= 'new' + ++n; const list = table === 'studyReview' ? io.rv : io.study, e = list.find((x) => x.id === id); if (e) e.data = data; else list.push({ id, data }); return id; },
    async remove(table, id) { if (table === 'studyReview') io.rv = io.rv.filter((x) => x.id !== id); else io.study = io.study.filter((x) => x.id !== id); },
    async saveMark() {},
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const tap = (io, act, d = {}) => sv.studyAct(act, d, io);
const cx = (io) => sv.studyCx(io);
const levy = { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' };
const exo = (id, done, more = {}) => ({ id, data: { kind: 'fi', status: 'done', course: 'Exodus', session: 4, sessions: 19, speaker: levy, cong: null, given: null, done, passages: [{ book: 'Exodus', chapters: [7, 8], parts: [{ ch: 9, from: 1, to: 18 }] }], note: '', fi: { course: 'exodus', n: 4, v: 'Exodus 7:1–9:18' }, at: 1, ...more } });
const later = { id: 'x5', data: { kind: 'fi', status: 'done', course: 'Exodus', session: 5, sessions: 19, speaker: levy, done: '2026-11-26', passages: [{ book: 'Exodus', chapters: [10, 11] }], note: '', fi: { course: 'exodus', n: 5 }, at: 2 } };
const sermon = (id, done, more = {}) => ({ id, data: { kind: 'sermon', status: 'done', title: 'Songs of Ascent', speaker: null, cong: null, done, passages: [{ book: 'Psalms', chapters: [120, 121] }], note: '', at: 3, ...more } });

test('the same class or sermon: by FI\'s list, its title and session, or the first watch', () => {
  assert.equal(sd.watchKey(exo('a', T)), 'fi:exodus:4');
  assert.equal(sd.watchKey({ id: 'b', data: { kind: 'fi', course: ' Exodus ', session: 4 } }), 'fi:exodus:4');
  assert.equal(sd.watchKey(sermon('s1', T)), 's1');
  assert.equal(sd.watchKey(sermon('s2', T, { again: 's1' })), 's1');
});

test('a second watch counts once and never moves Next chapter (Jen, Dec 12)', () => {
  const study = [exo('a', '2026-11-24'), later];
  const next = bible.nextChapter(sd.studied(study, {}));
  assert.deepEqual(next, { book: 'Exodus', ch: 12 });
  study.push(exo('b', '2026-12-10', { again: 'a' }));
  assert.equal(sd.isRewatch(study[2], study), true);
  assert.equal(sd.isRewatch(study[0], study), false);
  assert.deepEqual(bible.nextChapter(sd.studied(study, {})), next);
  assert.equal(sd.watchedCount(study, 'fi'), 2);
  // FI's list and the course still say 2 watched; the FI classes tile too.
  const io = makeIo({ study });
  assert.match(sv.bibleHtml({}, cx(io)), /FI classes<\/span><span class="small">2 watched/);
  assert.match(sv.fiListHtml({ q: 'exodus' }, cx(io)), /2 of 19 watched/);
  // My study and FI classes: one row for the class, with both days.
  assert.equal(sv.studyListHtml({ kind: 'fi', courseOpen: 'Exodus' }, cx(io)).match(/data-act="sOpen"/g).length, 2);
  assert.match(sv.studyListHtml({ kind: 'fi', courseOpen: 'Exodus' }, cx(io)), /Watched 11\/24\/2026 · again 12\/10\/2026/);
});

test('Watch it again: a new one copied from it, started; the old one stays; one already going opens instead', async () => {
  const io = makeIo({ study: [exo('a', '2026-11-24', { len: 47 })] });
  io.st.screen = 'studyClasses';
  await tap(io, 'sOpen', { id: 'a' });
  let html = sv.studyFormHtml(io.st.sForm, cx(io));
  assert.match(html, /data-act="sAgain" data-id="a">Watch it again/);
  assert.match(html, /data-act="hOpen" data-id="a"/);
  await tap(io, 'sAgain', { id: 'a' });
  const f = io.st.sForm;
  assert.equal(f.id, null);
  assert.equal(f.again, 'a');
  assert.equal(f.status, 'started');
  assert.deepEqual([f.course, f.session, f.lenH, f.lenM], ['Exodus', 4, '0', '47']);
  html = sv.studyFormHtml(f, cx(io));
  assert.match(html, /Watching it again/);
  assert.match(html, /data-act="sSave">Start class/);
  await tap(io, 'sSave');
  assert.equal(io.study.length, 2);
  const b = io.study[1];
  assert.equal(b.data.again, 'a');
  assert.equal(b.data.status, 'started');
  assert.equal(io.study[0].data.done, '2026-11-24');
  // The first one's page now has no Watch it again: the second watch is open.
  io.st.screen = 'studyClasses';
  await tap(io, 'sOpen', { id: 'a' });
  assert.doesNotMatch(sv.studyFormHtml(io.st.sForm, cx(io)), /sAgain/);
  await tap(io, 'sAgain', { id: 'a' });
  assert.equal(io.st.sForm.id, b.id);
  // A sermon watched again keeps the first one as its key.
  const io2 = makeIo({ study: [sermon('s1', '2026-10-01')] });
  await tap(io2, 'sAgain', { id: 's1' });
  await tap(io2, 'sPlanSave');
  assert.deepEqual([io2.study[1].data.again, io2.study[1].data.status], ['s1', 'planned']);
});

test('This class: every watch, review and knowledge check, oldest first', async () => {
  const quiz = { id: 'q1', data: { kind: 'class', course: 'esther', title: 'Esther', classes: [1], started: 5, finished: '2026-12-05', score: 9, of: 10, items: [] } };
  const est = (id, done, more = {}) => ({ id, data: { kind: 'fi', status: 'done', course: 'Esther', session: 1, sessions: 4, speaker: levy, done, passages: [{ book: 'Esther', chapters: [1, 2] }], note: '', fi: { course: 'esther', n: 1 }, at: 1, ...more } });
  const io = makeIo({ study: [est('a', '2026-12-01'), est('b', null, { status: 'started', again: 'a', len: 61, sittings: [{ id: 'w', day: '2026-12-10', to: 20 }] })],
    reviews: [{ id: 'r1', data: { entry: 'a', day: '2026-12-03', mins: 30, did: ['notes'], other: '', note: '' } }], quizzes: [quiz] });
  io.st.screen = 'studyFiCourse'; io.st.fiv = { course: 'esther' };
  await tap(io, 'fiPick', { n: '1' });
  assert.equal(io.st.screen, 'studyHistory');
  assert.equal(sv.studyHistoryTitle(io.st.hv, cx(io)), 'This class');
  const html = sv.studyHistoryHtml(io.st.hv, cx(io));
  assert.match(html, /Watched 12\/01\/2026 · started again · Reviewed once · Knowledge check 9 of 10/);
  const rows = [...html.matchAll(/<span class="what">([^<]*)<div class="muted small" style="font-weight:400">([^<]*)</g)].map((m) => `${m[1]}: ${m[2]}`);
  assert.deepEqual(rows, ['Watched: 12/01/2026', 'Reviewed: 12/03/2026 · 30 min · Went over my notes', 'Knowledge check: 12/05/2026 · 9 of 10', 'Started again: Started · 33% · stopped at 20 min of 1 hr 1 min · Watched part: 12/10/2026 to 20 min']);
  // Started again: Where did I stop? and I finished, not Watch it again.
  assert.match(html, /data-act="wStop" data-id="b"/);
  assert.doesNotMatch(html, /sAgain/);
  // The course page: the class's dates, and the course's first and last day.
  const course = sv.fiCourseHtml({ course: 'esther' }, cx(io));
  assert.match(course, /Watched 2026-12-01 · started again · Reviewed once/);
  assert.match(course, /Watched 12\/01\/2026<\/div>/);
  // A class not watched yet still opens the form, as before.
  await tap(io, 'fiPick', { n: '2' });
  assert.equal(io.st.screen, 'studyEdit');
});

test('a book\'s History and a chapter\'s dates', async () => {
  const study = [exo('a', '2026-11-24'), exo('b', '2026-12-10', { again: 'a' }), later];
  const reviews = [{ id: 'r1', data: { entry: 'a', day: '2026-12-02', mins: 30, did: [], other: '', note: '' } }];
  const io = makeIo({ study, reviews, marks: { Exodus: { book: 'Exodus', chapters: [1, 2], last: { ch: 2, date: '2026-03-12', at: 1 } } } });
  const h = sd.bookHistory(study, io.marks(), reviews, 'Exodus');
  assert.deepEqual([h.first, h.last, h.times], ['2026-11-24', '2026-12-10', 4]);
  assert.deepEqual(h.rows.map((x) => (x.earlier ? 'earlier' : `${x.day}${x.r ? ' review' : ''}`)), ['2026-12-10', '2026-12-02 review', '2026-11-26', '2026-11-24', 'earlier']);
  const page = sv.booksHtml({ book: 'Exodus' }, cx(io));
  assert.match(page, /History<\/p><p class="muted small"[^>]*>First studied 11\/24\/2026 · Last 12\/10\/2026 · 4 times/);
  assert.match(page, /12\/02\/2026 · Reviewed Exodus, session 4 of 19/);
  assert.match(page, /12\/10\/2026 · Exodus, session 4 of 19, again/);
  assert.match(page, /Marked before, no date/);
  assert.doesNotMatch(page, /Studied in/);
  // Chapter 8: three dates, oldest first; chapter 9 (some verses) too.
  assert.match(sv.booksHtml({ book: 'Exodus', openCh: 8 }, cx(io)), /Studied 11\/24\/2026 \(Exodus class 4\) · reviewed 12\/02\/2026 · 12\/10\/2026 \(Exodus class 4, again\)/);
  assert.match(sv.booksHtml({ book: 'Exodus', openCh: 9 }, cx(io)), /Studied 11\/24\/2026 \(Exodus class 4\)/);
  // More than 3: All dates.
  io.rv.push({ id: 'r2', data: { entry: 'b', day: '2026-12-11', mins: 15, did: [], other: '', note: '' } });
  let ch = sv.booksHtml({ book: 'Exodus', openCh: 8 }, cx(io));
  assert.match(ch, /data-act="bibleChDates" data-c="8">All dates \(4\)/);
  assert.doesNotMatch(ch, /reviewed 12\/11\/2026/);
  io.st.sv = { book: 'Exodus', openCh: 8 };
  await tap(io, 'bibleChDates', { c: '8' });
  ch = sv.booksHtml(io.st.sv, cx(io));
  assert.match(ch, /reviewed 12\/11\/2026/);
  // Earlier study first, as marked before.
  assert.match(sv.booksHtml({ book: 'Exodus', openCh: 1 }, cx(io)), /Studied earlier, no date/);
});

test('the booklet: a second watch is listed as watched again, counted once on the cover', () => {
  const io = makeIo({ study: [exo('a', '2026-11-24'), exo('b', '2026-12-10', { again: 'a' })] });
  const html = sv.bookletHtml({ what: 'done' }, cx(io));
  assert.match(html, /watched again 12\/10\/2026/);
  assert.match(html, /<strong>1<\/strong><span>FI class<\/span>/);
});
