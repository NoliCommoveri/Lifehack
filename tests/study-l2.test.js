// Bible study part 2, session L2 (docs/LEARNING-PLAN.md section 5): review time. Logging it on a
// watched, studied or started entry, what she did, Change and Remove with Undo, What did you
// review?, the totals on Progress, the rows, the booklet, and removing an entry with reviews.
// Driven through the shared screens (screens/studyview.js) with records in memory.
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
function makeIo({ study = [], reviews = [] } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'bible' }, study, rv: reviews, undos: [], toasts: [],
    entries: () => io.study, marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}), quizzes: () => [], reviews: () => io.rv,
    async save(table, id, data) {
      id ||= 'new' + ++n;
      const list = table === 'studyReview' ? io.rv : io.study, e = list.find((x) => x.id === id);
      if (e) e.data = data; else list.push({ id, data });
      return id;
    },
    async remove(table, id) { if (table === 'studyReview') io.rv = io.rv.filter((x) => x.id !== id); else io.study = io.study.filter((x) => x.id !== id); },
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const tap = (io, act, d = {}) => sv.studyAct(act, d, io);
const cx = (io) => sv.studyCx(io);
const type = (io, field, value) => sv.studyInput({ target: { dataset: { rv: field }, value } }, io);
const levy = { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' };
const esther = (n, status, more = {}) => ({ id: 'e' + n, data: { kind: 'fi', status, course: 'Esther', session: n, sessions: 4, speaker: levy, given: null, done: status === 'done' ? `2026-12-0${n}` : null, passages: [{ book: 'Esther', chapters: [[1, 2], [3, 4, 5], [6, 7, 8], [9, 10]][n - 1] }], note: '', fi: { course: 'esther', n, v: '' }, at: n, ...more } });
const rev = (id, entry, day, mins, more = {}) => ({ id, data: { entry, title: '', day, mins, did: [], other: '', note: '', at: 1, ...more } });

test('the words: once, twice, 3 times, and hours and minutes', () => {
  assert.equal(sd.reviewSummary([]), '');
  assert.equal(sd.reviewSummary([rev('a', 'e1', T, 30)]), 'Reviewed once · 30 min');
  assert.equal(sd.reviewSummary([rev('a', 'e1', T, 30), rev('b', 'e1', T, 30)]), 'Reviewed twice · 1 hr');
  assert.equal(sd.reviewSummary([rev('a', 'e1', T, 30), rev('b', 'e1', T, 30), rev('c', 'e1', T, 40)]), 'Reviewed 3 times · 1 hr 40 min');
  assert.equal(sd.reviewRowText([rev('a', 'e1', T, 30), rev('b', 'e1', T, 30)]), 'Reviewed twice');
  assert.equal(sd.reviewDidText({ did: ['bible', 'notes'] }), 'Went over my notes, Wrote in my Bible');
  assert.equal(sd.reviewDidText({ did: ['other'], other: 'Made a chart' }), 'Made a chart');
  assert.equal(sd.reviewDidText({ did: ['other'] }), 'Other');
});

test('the totals: this month, this year and in all, by the review\'s day', () => {
  const list = [rev('a', 'e1', '2026-12-02', 30), rev('b', 'e1', '2026-11-30', 45), rev('c', 'e1', '2025-12-31', 60)];
  assert.deepEqual(sd.reviewTotals(list, T), { month: 30, year: 75, all: 135 });
  // On New Year's Day, December's review isn't this month or this year.
  assert.deepEqual(sd.reviewTotals([rev('a', 'e1', '2026-12-31', 30)], '2027-01-01'), { month: 0, year: 0, all: 30 });
  assert.deepEqual(sd.reviewTotals([], T), { month: 0, year: 0, all: 0 });
});

test('what can be reviewed, and the last 5 for What did you review?', () => {
  const quick = sd.quickTap([], '2026-12-11', 'Ruth', [1]);
  const study = [esther(1, 'done'), esther(2, 'done'), esther(3, 'started', { sittings: [{ id: 'a', day: '2026-12-10', to: 5 }] }), esther(4, 'planned'), { id: 'q', data: quick.data },
    { id: 's1', data: { kind: 'sermon', status: 'done', title: 'Ruth', done: '2026-12-11', passages: [], at: 9 } }];
  const ids = sd.recentToReview(study).map((e) => e.id);
  // Newest first; never planned, never a day's quick chapter taps.
  assert.deepEqual(ids, ['s1', 'e3', 'e2', 'e1']);
  assert.equal(sd.recentToReview([...study, ...[5, 6, 7].map((n) => ({ id: 'x' + n, data: { kind: 'sermon', status: 'done', done: `2026-11-0${n}`, passages: [] } }))]).length, 5);
});

test('the sheet: How long is needed, Another time in hours and minutes, never a later day, Other kept only with Other', () => {
  const e = esther(1, 'done');
  assert.equal(sd.cleanReview({ day: T, mins: '', did: [] }, e, T).msg, 'Pick how long.');
  assert.equal(sd.cleanReview({ day: T, mins: 'other', h: '', m: '', did: [] }, e, T).msg, 'Type how long, in hours and minutes.');
  assert.equal(sd.cleanReview({ day: '2026-12-13', mins: '30', did: [] }, e, T).msg, 'The day can’t be later than today.');
  const ok = sd.cleanReview({ day: '2026-12-10', mins: 'other', h: '1', m: '20', did: ['reread', 'notes'], other: 'Charts', note: ' Good ' }, e, T).data;
  assert.equal(ok.mins, 80);
  assert.deepEqual(ok.did, ['notes', 'reread']);
  assert.equal(ok.other, '');
  assert.equal(ok.note, 'Good');
  assert.equal(ok.entry, 'e1');
  assert.equal(ok.title, sd.entryTitle(e.data));
  assert.equal(sd.cleanReview({ day: T, mins: '45', did: ['other'], other: ' Charts ' }, e, T).data.other, 'Charts');
  // Change fills the sheet back in: a chip, or Another time.
  assert.equal(sd.reviewForm(rev('a', 'e1', T, 45), T).mins, '45');
  assert.deepEqual([sd.reviewForm(rev('a', 'e1', T, 80), T).mins, sd.reviewForm(rev('a', 'e1', T, 80), T).h, sd.reviewForm(rev('a', 'e1', T, 80), T).m], ['other', '1', '20']);
});

test('Log review time on a watched class: saved with Undo, never touching the class or Next chapter', async () => {
  const io = makeIo({ study: [esther(1, 'done')] });
  const before = JSON.stringify(io.study), next = bible.nextChapter(cx(io).studied);
  io.st.screen = 'studyEdit';
  await tap(io, 'sOpen', { id: 'e1' });
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /data-act="rvOpen" data-id="e1"/);
  await tap(io, 'rvOpen', { id: 'e1' });
  let html = sv.studyFormHtml(io.st.sForm, cx(io));
  assert.match(html, /Log review time<\/strong>/);
  assert.match(html, /15 min.*30 min.*45 min.*1 hr.*Another time/s);
  assert.match(html, /Went over my notes.*Wrote in my Bible.*Reread the verses.*Looked up other verses.*Other/s);
  // Save with no time: Pick how long.
  await tap(io, 'rvSave');
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /Pick how long\./);
  await tap(io, 'rvMins', { m: '30' });
  await tap(io, 'rvDid', { k: 'notes' }); await tap(io, 'rvDid', { k: 'bible' });
  type(io, 'day', '2026-12-10');
  await tap(io, 'rvSave');
  assert.equal(io.rv.length, 1);
  assert.deepEqual({ ...io.rv[0].data, at: 0 }, { entry: 'e1', title: 'Esther, session 1 of 4', day: '2026-12-10', mins: 30, did: ['notes', 'bible'], other: '', note: '', at: 0 });
  assert.equal(io.undos.at(-1)[0], 'Saved 30 min of review.');
  assert.equal(io.st.rv, null);
  assert.equal(JSON.stringify(io.study), before);
  assert.deepEqual(bible.nextChapter(cx(io).studied), next);
  html = sv.studyFormHtml(io.st.sForm, cx(io));
  assert.match(html, /Review time<\/p><strong>Reviewed once · 30 min<\/strong>/);
  assert.match(html, /12\/10\/2026 · 30 min · Went over my notes, Wrote in my Bible/);
  await io.undos.at(-1)[1]();
  assert.equal(io.rv.length, 0);
});

test('Change and Remove a review, each with Undo', async () => {
  const io = makeIo({ study: [esther(1, 'done')], reviews: [rev('r1', 'e1', '2026-12-02', 30, { did: ['notes'] })] });
  io.st.screen = 'studyEdit';
  await tap(io, 'sOpen', { id: 'e1' });
  await tap(io, 'rvOpen', { id: 'e1', r: 'r1' });
  let html = sv.studyFormHtml(io.st.sForm, cx(io));
  assert.match(html, /Change review time/);
  assert.match(html, /data-m="30" aria-pressed="true"/);
  assert.match(html, /data-act="rvDel"/);
  await tap(io, 'rvMins', { m: 'other' }); type(io, 'h', '1'); type(io, 'm', '10');
  await tap(io, 'rvSave');
  assert.equal(io.rv.length, 1);
  assert.equal(io.rv[0].data.mins, 70);
  await io.undos.at(-1)[1]();
  assert.equal(io.rv[0].data.mins, 30);
  await tap(io, 'rvOpen', { id: 'e1', r: 'r1' });
  await tap(io, 'rvDel');
  assert.equal(io.rv.length, 0);
  assert.equal(io.undos.at(-1)[0], 'Removed 30 min of review.');
  await io.undos.at(-1)[1]();
  assert.equal(io.rv[0].id, 'r1');
  // The sheet closes when she does anything else.
  await tap(io, 'rvOpen', { id: 'e1' });
  await tap(io, 'sMore');
  assert.equal(io.st.rv, null);
});

test('a planned one has no Log review time; started and independent study do', async () => {
  const own = { id: 'o1', data: { kind: 'own', status: 'done', topic: 'Faith', done: '2026-12-11', passages: [{ book: 'Ruth', chapters: [1] }], note: '', at: 1 } };
  const io = makeIo({ study: [esther(1, 'planned'), esther(2, 'started'), own] });
  io.st.screen = 'studyEdit';
  for (const [id, has] of [['e1', false], ['e2', true], ['o1', true]]) {
    await tap(io, 'sOpen', { id });
    assert.equal(/data-act="rvOpen"/.test(sv.studyFormHtml(io.st.sForm, cx(io))), has, id);
  }
});

test('Bible study: Log review time opens What did you review?, the last 5 and a search', async () => {
  let io = makeIo({ study: [esther(1, 'planned')] });
  assert.doesNotMatch(sv.bibleHtml({}, cx(io)), /rvPick/);
  io = makeIo({ study: [esther(1, 'done'), esther(2, 'done'), { id: 's1', data: { kind: 'sermon', status: 'done', title: 'Songs of Ascent', done: '2026-10-01', passages: [], at: 1 } }, ...[3, 4, 5, 6, 7].map((n) => ({ id: 'x' + n, data: { kind: 'sermon', status: 'done', title: 'Sermon ' + n, done: `2026-11-0${n}`, passages: [] } }))] });
  assert.match(sv.bibleHtml({}, cx(io)), /data-act="rvPick"/);
  await tap(io, 'rvPick');
  let html = sv.bibleHtml({}, cx(io));
  assert.match(html, /What did you review\?/);
  assert.equal((html.match(/data-act="rvOpen"/g) || []).length, 5);
  assert.doesNotMatch(html, /Songs of Ascent/);
  sv.studyInput({ target: { id: 'rvSearch', dataset: {}, value: 'ascent' } }, io);
  assert.match(sv.rvFoundHtml(io.st.rvp.q, cx(io)), /Songs of Ascent/);
  await tap(io, 'rvOpen', { id: 's1' });
  assert.equal(io.st.rvp, null);
  html = sv.bibleHtml({}, cx(io));
  assert.match(html, /Log review time<\/strong><span>“Songs of Ascent”|Log review time<\/strong><span>Songs of Ascent/);
  await tap(io, 'rvMins', { m: '15' });
  await tap(io, 'rvSave');
  assert.equal(io.rv[0].data.entry, 's1');
});

test('rows, a course page, Progress and the booklet show it', async () => {
  const io = makeIo({ study: [esther(1, 'done'), esther(2, 'started')], reviews: [rev('a', 'e1', '2026-12-02', 30), rev('b', 'e1', '2026-12-09', 70), rev('c', 'e2', '2026-11-20', 15)] });
  const c = cx(io);
  assert.match(sv.entryRowHtml(io.study[0], c), /Watched 2026-12-01 · Reviewed twice/);
  const course = sv.fiCourseHtml({ course: 'esther' }, c);
  assert.match(course, /Reviewed twice/);
  assert.match(course, /Reviewed once/);
  assert.equal((course.match(/data-act="rvOpen"/g) || []).length, 2);
  const prog = sv.progressHtml(c);
  assert.match(prog, /Time reviewing.*This month<\/span><strong>1 hr 40 min.*This year<\/span><strong>1 hr 55 min.*In all<\/span><strong>1 hr 55 min/s);
  assert.match(sv.progressHtml(cx(makeIo())), /None yet\. Log review time on anything you’ve watched or studied\./);
  const book = sv.bookletHtml({ what: 'done' }, c);
  assert.match(book, /reviewed 12\/02\/2026, 12\/09\/2026 \(1 hr 40 min\)/);
  assert.match(book, /<strong>1 hr 55 min<\/strong><span>of review<\/span>/);
  // Only the days printed.
  const dec = sv.bookletHtml({ what: 'done', from: '2026-12-01', to: '2026-12-05' }, c);
  assert.match(dec, /reviewed 12\/02\/2026 \(30 min\)/);
  assert.match(dec, /<strong>30 min<\/strong><span>of review<\/span>/);
  assert.doesNotMatch(sv.bookletHtml({ what: 'planned' }, c), /of review/);
});

test('removing an entry with reviews asks first; one Undo brings them all back', async () => {
  const io = makeIo({ study: [esther(1, 'done'), esther(2, 'done')], reviews: [rev('a', 'e1', '2026-12-02', 30), rev('b', 'e1', '2026-12-09', 70), rev('c', 'e2', '2026-12-03', 15)] });
  io.st.screen = 'studyList';
  await tap(io, 'sOpen', { id: 'e1' });
  await tap(io, 'sRemove');
  assert.equal(io.study.length, 2);
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /This has 2 reviews\. They’ll go too\..*Remove it and its reviews/s);
  await tap(io, 'sRmNo');
  assert.doesNotMatch(sv.studyFormHtml(io.st.sForm, cx(io)), /They’ll go too/);
  await tap(io, 'sRemove');
  await tap(io, 'sRemove', { ok: '1' });
  assert.deepEqual(io.study.map((e) => e.id), ['e2']);
  assert.deepEqual(io.rv.map((r) => r.id), ['c']);
  assert.equal(io.undos.at(-1)[0], 'Removed Esther, session 1 of 4 and its 2 reviews.');
  await io.undos.at(-1)[1]();
  assert.equal(io.study.length, 2);
  assert.deepEqual(io.rv.map((r) => r.id).sort(), ['a', 'b', 'c']);
  // No reviews: removed at once, as before.
  await tap(io, 'sOpen', { id: 'e2' });
  io.rv = [];
  await tap(io, 'sRemove');
  assert.deepEqual(io.study.map((e) => e.id), ['e1']);
});
