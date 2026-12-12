// Bible study part 2, session L1 (docs/LEARNING-PLAN.md section 4): watching part of a sermon or
// FI class. Started, where she stopped (sittings), the percentage, Keep watching, I finished it,
// and a started one never counting as watched. Driven through the shared screens
// (screens/studyview.js) with records in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import * as qz from '../public/js/core/quiz.js';
import { FI_COURSES } from '../public/js/core/fi.js';
import { QUIZ_INDEX } from '../public/js/quiz/index.js';
import { merge3 } from '../public/js/core/merge.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');
sd.useCogwa(await import('../public/js/core/cogwa.js'));
sv.useFi({ FI_COURSES });

const T = '2026-12-12';
function makeIo({ study = [] } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'bible' }, study, undos: [], toasts: [],
    entries: () => io.study, marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}), quizzes: () => [],
    async save(table, id, data) { id ||= 'new' + ++n; const e = io.study.find((x) => x.id === id); if (e) e.data = data; else io.study.push({ id, data }); return id; },
    async remove(table, id) { io.study = io.study.filter((x) => x.id !== id); },
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const tap = (io, act, d = {}) => sv.studyAct(act, d, io);
const cx = (io) => sv.studyCx(io);
const type = (io, field, value, kind = 'sf') => sv.studyInput({ target: { dataset: { [kind]: field }, value } }, io);
const levy = { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' };
const esther = (n, status, more = {}) => ({ id: 'e' + n, data: { kind: 'fi', status, course: 'Esther', session: n, sessions: 4, speaker: levy, given: null, done: status === 'done' ? '2026-12-01' : null, passages: [{ book: 'Esther', chapters: [[1, 2], [3, 4, 5], [6, 7, 8], [9, 10]][n - 1] }], note: '', fi: { course: 'esther', n, v: '' }, at: n, ...more } });
const going = (more = {}) => esther(2, 'started', { len: 61, sittings: [{ id: 'a', day: '2026-12-08', to: 15 }, { id: 'b', day: '2026-12-10', to: 27 }], ...more });

test('minutes as she types them, lengths and their words', () => {
  assert.equal(sd.minutesOf('27'), 27);
  assert.equal(sd.minutesOf('1:05'), 65);
  assert.equal(sd.minutesOf(' 27 min '), 27);
  assert.equal(sd.minutesOf('0:45'), 45);
  assert.equal(sd.minutesOf('1:75'), null);
  assert.equal(sd.minutesOf('abc'), null);
  assert.equal(sd.minutesOf(''), null);
  assert.equal(sd.lenOf({ h: '1', m: '1' }), 61);
  assert.equal(sd.lenOf({ h: '', m: '' }), null);
  assert.equal(sd.minsText(27), '27 min');
  assert.equal(sd.minsText(60), '1 hr');
  assert.equal(sd.minsText(61), '1 hr 1 min');
});

test('how far along: the furthest minute over the length, rounded, never over 100%', () => {
  assert.deepEqual(sd.progress(going().data), { at: 27, len: 61, pct: 44 });
  assert.equal(sd.progressText(going().data), 'Started · 44% · stopped at 27 min of 1 hr 1 min');
  assert.equal(sd.progressText({ sittings: [{ id: 'a', day: T, to: 27 }] }), 'Started · stopped at 27 min');
  assert.equal(sd.progress({ len: 30, sittings: [{ id: 'a', day: T, to: 45 }] }).pct, 100);
  // A sitting changed to an earlier minute: the furthest still counts.
  assert.equal(sd.progress({ len: 60, sittings: [{ id: 'a', day: '2026-12-01', to: 40 }, { id: 'b', day: '2026-12-02', to: 10 }] }).at, 40);
  assert.ok(sd.atEnd({ len: 61 }, 60));
  assert.ok(!sd.atEnd({ len: 61 }, 59));
  assert.ok(!sd.atEnd({}, 500));
});

test('a started class never counts as watched or studied, and opens no quiz', () => {
  const list = [esther(1, 'done'), going()];
  const m = sd.studied(list, {});
  assert.deepEqual(m.Esther.chapters, [1, 2]);
  assert.equal(sd.doneEntries(list, {}).length, 1);
  assert.equal(sd.holders(list, {}, 'Esther', 4).kept.length, 0);
  assert.equal(sd.shownEntries(list, {}).length, 1);
  assert.equal(qz.finishedClasses(list, QUIZ_INDEX).length, 1);
  // Bible study's tiles: 1 FI class watched, 1 started on My plan.
  const io = makeIo({ study: list });
  const html = sv.bibleHtml(io.st.sv, cx(io));
  assert.match(html, /FI classes<\/span><span class="small">1 watched/);
  assert.match(html, /1 started/);
});

test('Keep watching comes first on Bible study and Today, with Where did I stop? and I finished it', () => {
  const io = makeIo({ study: [esther(1, 'done'), going(), esther(3, 'planned', { order: 1 })] });
  const html = sv.bibleHtml(io.st.sv, cx(io));
  assert.match(html, /Keep watching/);
  assert.match(html, /44% · from 27 min/);
  assert.match(html, /data-act="wStop" data-id="e2"/);
  assert.match(html, /data-act="wFinish" data-id="e2"/);
  assert.doesNotMatch(html, /Next up/);
  assert.match(sv.bibleBarHtml(cx(io)), /Keep watching: <strong>Esther, session 2 of 4<\/strong> \(44%\)/);
  // My plan: Started above her plan.
  const plan = sv.planHtml({}, cx(io));
  assert.ok(plan.indexOf('Started') < plan.indexOf('session 3'));
});

test('Start class on Next up: one tap to Keep watching, its length filled in, one Undo', async () => {
  const io = makeIo({ study: [esther(3, 'planned', { order: 1 })] });
  const page = sv.bibleHtml(io.st.sv, cx(io));
  assert.match(page, /Next up[\s\S]*data-act="sStartIt" data-id="e3">Start class</);
  assert.doesNotMatch(page, /I watched it/);
  await tap(io, 'sStartIt', { id: 'e3' });
  const d = io.study[0].data;
  assert.deepEqual([d.status, d.done, d.order, d.len], ['started', null, undefined, 42]); // Esther class 3 is 41:41
  assert.match(sv.bibleHtml(io.st.sv, cx(io)), /Keep watching/);
  assert.match(io.undos.at(-1)[0], /Started: Esther, session 3 of 4\./);
  await io.undos.at(-1)[1]();
  assert.equal(io.study[0].data.status, 'planned');
});

test('a class from FI\'s list starts as Start class: its length filled in, where she stopped kept as a sitting', async () => {
  const io = makeIo();
  await tap(io, 'fiOpen', { from: 'list' });
  await tap(io, 'fiCourse', { id: 'esther' });
  await tap(io, 'fiPick', { n: '3' });
  assert.equal(io.st.screen, 'studyEdit');
  const f = io.st.sForm;
  assert.equal(f.status, 'started');
  assert.equal([f.lenH, f.lenM].join(':'), '0:42'); // Esther class 3 is 41:41
  const html = sv.studyFormHtml(f, cx(io));
  assert.match(html, /How long is the video\?/);
  assert.match(html, /Filled in from the class/);
  assert.match(html, /Where did you stop\?/);
  assert.match(html, /When you finish it, these count as studied/);
  assert.match(html, /data-act="sSave">Start class<\/button><button class="btn2" data-act="sPlanSave">Save to my plan/);
  assert.doesNotMatch(html, /I watched it|I’ve started/);
  type(io, 'stopAt', '21');
  await tap(io, 'sSave');
  const d = io.study[0].data;
  assert.equal(d.status, 'started');
  assert.equal(d.done, null);
  assert.equal(d.len, 42);
  assert.deepEqual(d.sittings.map((x) => [x.day, x.to]), [[T, 21]]);
  assert.match(io.undos.at(-1)[0], /Started: Esther, session 3 of 4\. You’re 50% through\./);
});

test('the form: a minute that isn\'t one is asked again; the end asks Did you finish it?', async () => {
  const io = makeIo();
  io.st.sForm = { ...sv.newForm('sermon', T), back: 'bible' };
  assert.equal(io.st.sForm.status, 'started');
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), />Start sermon<\/button>/);
  type(io, 'lenM', '50');
  type(io, 'stopAt', 'soon');
  await tap(io, 'sSave');
  assert.match(io.st.sMsg, /like 27 or 1:05/);
  type(io, 'stopAt', '50');
  await tap(io, 'sSave');
  assert.equal(io.study.length, 0);
  assert.equal(io.st.sForm.ui.endAsk, 50);
  await tap(io, 'sEndYes');
  assert.equal(io.study[0].data.status, 'done');
  assert.equal(io.study[0].data.done, T);
  assert.equal(io.study[0].data.sittings.length, 1);
});

test('independent study has no Started', () => {
  assert.match(sd.cleanEntry({ kind: 'own', status: 'started' }, T).error, /I studied it or Planned/);
  const io = makeIo();
  assert.doesNotMatch(sv.studyFormHtml(sv.newForm('own', T), cx(io)), /I’ve started/);
});

test('Where did I stop?: a new sitting, Change and Remove (with Undo), and the end asks Did you finish it?', async () => {
  const io = makeIo({ study: [going()] });
  await tap(io, 'wStop', { id: 'e2' });
  assert.match(sv.bibleHtml(io.st.sv, cx(io)), /Where did you stop\?/);
  type(io, 'at', '0:40', 'wv');
  await tap(io, 'wSave');
  assert.deepEqual(io.study[0].data.sittings.map((x) => x.to), [15, 27, 40]);
  assert.match(io.undos.at(-1)[0], /stopped at 40 min, 66%/);
  // Change the first one.
  await tap(io, 'wStop', { id: 'e2', sit: 'a' });
  assert.equal(io.st.wv.at, '15');
  type(io, 'at', '18', 'wv');
  await tap(io, 'wSave');
  assert.equal(io.study[0].data.sittings.find((x) => x.id === 'a').to, 18);
  // Remove one, then Undo.
  await tap(io, 'wSitDel', { id: 'e2', sit: 'b' });
  assert.equal(io.study[0].data.sittings.length, 2);
  await io.undos.at(-1)[1]();
  assert.equal(io.study[0].data.sittings.length, 3);
  // At the end: Did you finish it? Not yet keeps it started.
  await tap(io, 'wStop', { id: 'e2' });
  type(io, 'at', '61', 'wv');
  await tap(io, 'wSave');
  assert.equal(io.st.wv.endAsk, 61);
  await tap(io, 'wEndNo');
  assert.equal(io.study[0].data.status, 'started');
  assert.equal(io.st.wv, null);
});

test('I finished it: watched on that day, sittings kept, the knowledge check offered, one Undo', async () => {
  const io = makeIo({ study: [going()] });
  await tap(io, 'wFinish', { id: 'e2' });
  io.st.wv.day = '2026-12-11';
  await tap(io, 'wFinSave');
  const d = io.study[0].data;
  assert.equal(d.status, 'done');
  assert.equal(d.done, '2026-12-11');
  assert.equal(d.sittings.length, 2);
  assert.ok(io.st.qOffer, 'the knowledge check is offered');
  assert.deepEqual(sd.studied(io.study, {}).Esther.chapters, [3, 4, 5]);
  await io.undos.at(-1)[1]();
  assert.equal(io.study[0].data.status, 'started');
  // A day later than today isn't allowed.
  await tap(io, 'wFinish', { id: 'e2' });
  io.st.wv.day = '2026-12-13';
  await tap(io, 'wFinSave');
  assert.match(io.st.wv.msg, /later than today/);
});

test('changing a started one on its page keeps its sittings, even ones saved while it was open', async () => {
  const io = makeIo({ study: [going()] });
  await tap(io, 'sOpen', { id: 'e2' });
  const html = sv.studyFormHtml(io.st.sForm, cx(io));
  assert.match(html, /12\/08\/2026 · to 15 min/);
  assert.match(html, /Started · 44%/);
  assert.doesNotMatch(html, /Where did you stop\?<\/span><input/); // no first-sitting box on one already started
  await tap(io, 'wStop', { id: 'e2' });
  type(io, 'at', '30', 'wv');
  await tap(io, 'wSave');
  io.st.sForm.note = 'Good one';
  await tap(io, 'sSave');
  assert.equal(io.study[0].data.sittings.length, 3);
  assert.equal(io.study[0].data.note, 'Good one');
  assert.equal(io.study[0].data.status, 'started');
});

test('a sitting saved on each of two phones keeps both', () => {
  const base = going().data;
  const a = sd.addSitting(base, '2026-12-11', 35, 'x1'), b = sd.addSitting(base, '2026-12-11', 33, 'x2');
  const m = merge3(base, a, b);
  assert.deepEqual(m.sittings.map((x) => x.id).sort(), ['a', 'b', 'x1', 'x2']);
});

test('a course page and FI\'s list: Started with its percentage, not counted as watched; Log whole course completed finishes it', async () => {
  const io = makeIo({ study: [esther(1, 'done'), going()] });
  io.st.fiv = { course: 'esther' };
  const page = sv.fiCourseHtml(io.st.fiv, cx(io));
  assert.match(page, /Started · 44%/);
  assert.match(page, /data-act="wStop" data-id="e2"/);
  assert.match(sv.fiListHtml({ q: 'esther' }, cx(io)), /1 of 4 watched · 1 started/);
  io.st.screen = 'studyFiCourse';
  await tap(io, 'fiLogAll', { id: 'esther' });
  await tap(io, 'fiLogSave');
  const e2 = io.study.find((x) => x.id === 'e2').data;
  assert.equal(e2.status, 'done');
  assert.equal(e2.sittings.length, 2);
  assert.equal(io.study.filter((x) => x.data.session === 2).length, 1, 'no second class 2');
});

test('the booklet lists a started one with its percentage and leaves its chapters unshaded', () => {
  const b = sd.booklet([esther(1, 'done'), going()], {}, { what: 'done' });
  assert.equal(sd.bookletSquare(b, 'Esther', 4), '');
  assert.equal(sd.bookletSquare(b, 'Esther', 1), 'done');
  assert.ok(b.books.Esther.some((r) => r.started));
  assert.equal(b.totals.started, 1);
  assert.equal(b.totals.classes, 1);
  const io = makeIo({ study: [esther(1, 'done'), going()] });
  const html = sv.bookletHtml({ what: 'done' }, cx(io));
  assert.match(html, /<strong class="bktag">Started<\/strong>[^<]*started 12\/08\/2026 · 44%/);
});

test('My study and FI classes list a started one first, with how far along she is', () => {
  const io = makeIo({ study: [esther(1, 'done'), going()] });
  const html = sv.studyListHtml({ kind: null }, cx(io));
  assert.ok(html.indexOf('session 2') < html.indexOf('session 1'));
  assert.match(html, /Started · 44% · stopped at 27 min of 1 hr 1 min/);
  const fi = sv.studyListHtml({ kind: 'fi', courseOpen: 'Esther' }, cx(io));
  assert.match(fi, /last 2026-12-01 · 1 started/);
});

test('I finished inside Where did I stop?: watched on the popup\'s day, a typed minute kept, the check offered', async () => {
  const io = makeIo({ study: [going()] });
  await tap(io, 'wStop', { id: 'e2' });
  assert.match(sv.bibleHtml(io.st.sv, cx(io)), /data-act="wSave">Save<\/button>[\s\S]*data-act="wFinHere"[^>]*>[\s\S]*I finished/);
  type(io, 'at', '58', 'wv');
  type(io, 'day', '2026-12-11', 'wv');
  await tap(io, 'wFinHere');
  const d = io.study[0].data;
  assert.deepEqual([d.status, d.done, d.sittings.length, d.sittings.at(-1).to], ['done', '2026-12-11', 3, 58]);
  assert.ok(io.st.qOffer);
  // With nothing typed, just watched on the day.
  const io2 = makeIo({ study: [going()] });
  await tap(io2, 'wStop', { id: 'e2' });
  await tap(io2, 'wFinHere');
  assert.deepEqual([io2.study[0].data.status, io2.study[0].data.done, io2.study[0].data.sittings.length], ['done', T, 2]);
});
