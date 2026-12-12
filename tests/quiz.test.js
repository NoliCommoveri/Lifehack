// Knowledge checks (Bible study part 2, session Q1; docs/LEARNING-PLAN.md): the question banks
// built from docs/quizzes/, which questions a check asks, scoring, the offer after a class is
// saved as watched, and taking a quiz through the shared screens (screens/quizview.js) with
// records in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as qz from '../public/js/core/quiz.js';
import { built, parseCourse } from '../tools/build-quiz.mjs';
import { QUIZ_ESTHER } from '../public/js/quiz/esther.js';
import { QUIZ_INDEX } from '../public/js/quiz/index.js';
import { merge3 } from '../public/js/core/merge.js';

globalThis.document ||= { getElementById: () => null };
const qv = await import('../public/js/screens/quizview.js');
const sv = await import('../public/js/screens/studyview.js');

const T = '2026-12-12';
// A steady "random" so tests don't flicker.
const seeded = (n = 7) => () => ((n = (n * 16807) % 2147483647) / 2147483647);
const esther1 = { id: 'st7', data: { kind: 'fi', status: 'done', course: 'Esther', session: 1, sessions: 4, done: '2026-12-10', passages: [{ book: 'Esther', chapters: [1, 2] }], fi: { course: 'esther', n: 1 } } };

function makeIo({ study = [], quizzes = [] } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'bible' }, study, quiz: quizzes, undos: [], toasts: [],
    entries: () => io.study, quizzes: () => io.quiz, marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}),
    async save(table, id, data) { id ||= table + ++n; const list = table === 'quiz' ? io.quiz : io.study; const e = list.find((x) => x.id === id); if (e) e.data = data; else list.push({ id, data }); return id; },
    async remove(table, id) { if (table === 'quiz') io.quiz = io.quiz.filter((x) => x.id !== id); else io.study = io.study.filter((x) => x.id !== id); },
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
    load: async (name, id) => (name === 'quiz' && id === 'esther' ? QUIZ_ESTHER : null),
  };
  return io;
}
const tap = (io, act, d = {}) => qv.quizAct(act, d, io);

test('the built banks match docs/quizzes (run node tools/build-quiz.mjs)', () => {
  for (const [f, text] of Object.entries(built())) assert.equal(readFileSync(new URL(`../public/js/quiz/${f}`, import.meta.url), 'utf8'), text, f);
});

test('Esther class 1: about 27 questions over the four stages, 4 representative, a third choose-all', () => {
  const qs = QUIZ_ESTHER.classes[1].qs;
  assert.ok(qs.length >= 25 && qs.length <= 30);
  assert.deepEqual([1, 2, 3, 4].map((s) => qs.filter((q) => q.s === s).length), [8, 7, 6, 6]);
  assert.equal(qs.filter((q) => q.rep).length, 4);
  assert.equal(qs.filter((q) => q.a.length > 1).length, 9);
  assert.equal(new Set(qs.map((q) => q.id)).size, qs.length);
  assert.deepEqual(QUIZ_INDEX, [{ id: 'esther', title: 'Esther', classes: [1] }]);
  // Jen, Dec 12: it's Dr. Levy.
  assert.ok(!qs.some((q) => /Mr\. Levy/.test(q.q + q.why)));
});

test('a bank that breaks a rule is refused', () => {
  const one = (head, body) => `# X: y\n\n## Class 1 · a\n\n### ${head}\n${body}\n`;
  assert.throws(() => parseCourse('x', one('x-1-01 · Stage 1', 'Q?\nRef: r\n- a\n- b\n- c\nWhy: w')), /no right choice/);
  assert.throws(() => parseCourse('x', one('x-2-01 · Stage 1', 'Q?\nRef: r\n- [x] a\n- b\n- c\nWhy: w')), /should start with x-1-/);
  assert.throws(() => parseCourse('x', one('x-1-01 · Stage 1', 'Q?\nRef: r\n- [x] a\n- b\n- All of the above\nWhy: w')), /all of the above/);
  assert.throws(() => parseCourse('x', one('x-1-01 · Stage 1', 'Q?\nRef: r\n- [x] a\n- b\n- c\nWhy: w')), /4 rep/);
});

test('a knowledge check: 10 questions, 3/3/2/2 in stage order, choices shuffled with the answers', () => {
  const items = qz.newCheck(QUIZ_ESTHER, 1, [], 1, seeded()).items;
  assert.equal(items.length, 10);
  assert.deepEqual(items.map((it) => it.s), [1, 1, 1, 2, 2, 2, 3, 3, 4, 4]);
  for (const it of items) {
    const q = QUIZ_ESTHER.classes[1].qs.find((x) => x.id === it.id);
    assert.deepEqual(it.a.map((k) => it.o[k]).sort(), q.a.map((k) => q.o[k]).sort());
    assert.equal(it.picked, null);
  }
});

test('a retake asks the questions she has seen least recently first', () => {
  const first = { id: 'q1', data: { ...qz.newCheck(QUIZ_ESTHER, 1, [], 100, seeded(3)), finished: T } };
  first.data.items = first.data.items.map((it) => ({ ...it, picked: [0] }));
  const again = qz.newCheck(QUIZ_ESTHER, 1, [first], 200, seeded(5)).items;
  const seen = new Set(first.data.items.map((it) => it.id));
  // 27 questions, 10 seen: Stage 3 and 4 have 6 each, so 4 unseen are left for 2 slots; all 10 can be new.
  assert.equal(again.filter((it) => seen.has(it.id)).length, 0);
});

test('scoring: exact = 1; a choose-all with some right and none wrong = ½; anything wrong = 0', () => {
  const one = { a: [2], o: ['a', 'b', 'c', 'd'] }, many = { a: [0, 1, 3], o: ['a', 'b', 'c', 'd'] };
  assert.equal(qz.scoreOf(one, [2]), 1);
  assert.equal(qz.scoreOf(one, [1]), 0);
  assert.equal(qz.scoreOf(many, [0, 1, 3]), 1);
  assert.equal(qz.scoreOf(many, [0, 3]), 0.5);
  assert.equal(qz.scoreOf(many, [0, 2]), 0);
  assert.equal(qz.half(8.5), '8½');
  assert.equal(qz.half(0.5), '½');
  assert.equal(qz.half(0), '0');
  assert.equal(qz.half(10), '10');
});

test('which class an entry is: picked from FI\'s list, or typed with the course title and session', () => {
  assert.deepEqual(qz.quizClassOf(esther1.data, QUIZ_INDEX), { course: 'esther', title: 'Esther', n: 1 });
  assert.deepEqual(qz.quizClassOf({ kind: 'fi', course: ' esther ', session: '1' }, QUIZ_INDEX), { course: 'esther', title: 'Esther', n: 1 });
  assert.equal(qz.quizClassOf({ kind: 'fi', course: 'Esther', session: 2 }, QUIZ_INDEX), null); // no questions yet
  assert.equal(qz.quizClassOf({ kind: 'sermon', title: 'Esther', session: 1 }, QUIZ_INDEX), null);
});

test('saving a class as watched offers the check once, on the page she went back to', async () => {
  const io = makeIo();
  io.st.screen = 'studyEdit';
  io.st.sForm = { ...sv.newForm('fi', T), course: 'Esther', session: '1', fi: { course: 'esther', n: 1 }, passages: [{ book: 'Esther', chapters: [1, 2] }], back: 'studyClasses' };
  await sv.studyAct('sSave', {}, io);
  assert.equal(io.st.screen, 'studyClasses');
  assert.match(qv.quizOfferHtml(io.st, true), /Watched Esther, class 1\. Would you like a knowledge check\?/);
  // Another page drops it: it never comes back as a reminder.
  io.st.screen = 'bible';
  assert.equal(qv.quizOfferHtml(io.st, true), '');
  io.st.screen = 'studyClasses';
  assert.equal(qv.quizOfferHtml(io.st, true), '');
});

test('changing a class that was already watched doesn\'t offer it again; Not now closes it', async () => {
  const io = makeIo({ study: [structuredClone(esther1)] });
  io.st.screen = 'studyEdit';
  io.st.sForm = { ...sv.formFromEntry(io.study[0]), back: 'studyClasses' };
  await sv.studyAct('sSave', {}, io);
  assert.equal(io.st.qOffer ?? null, null);
  qv.offerAfterSave(io.st, { status: 'planned' }, esther1.data, 'bible'); io.st.screen = 'bible';
  assert.ok(qv.quizOfferHtml(io.st, true));
  await tap(io, 'qzOfferNo');
  assert.equal(qv.quizOfferHtml(io.st, true), '');
});

test('taking a check: saved as she answers, choose-all needs Check my answer, the score at the end', async () => {
  const io = makeIo({ study: [structuredClone(esther1)] });
  io.st.screen = 'studyQuizzes';
  await tap(io, 'qzStart', { c: 'esther', n: '1' });
  assert.equal(io.st.screen, 'studyQuiz');
  assert.equal(io.quiz.length, 1);
  const rec = () => io.quiz[0].data;
  for (let i = 0; i < 10; i++) {
    const it = rec().items[i];
    if (it.a.length > 1) {
      await tap(io, 'qzPick', { k: String(it.a[0]) });
      assert.equal(rec().items[i].picked, null, 'nothing saved until Check my answer');
      await tap(io, 'qzCheck');
    } else await tap(io, 'qzPick', { k: String(it.a[0]) });
    assert.ok(rec().items[i].picked, 'saved the moment she answers');
    if (i === 4) {
      // She stops partway: it's waiting on the Quizzes page and the class row.
      assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /Pick up where you left off[\s\S]*5 of 10 answered/);
      assert.match(qv.classCheckHtml(io.quiz, { course: 'esther', n: 1 }, true), /Keep going \(5 of 10 answered\)/);
    }
    await tap(io, 'qzNext');
  }
  const multi = rec().items.filter((it) => it.a.length > 1).length;
  assert.equal(rec().finished, T);
  assert.equal(rec().of, 10);
  assert.equal(rec().score, 10 - multi / 2); // one right pick on each choose-all: half a point
  const html = qv.quizHtml(qv.quizCx(io), io.st);
  assert.match(html, /Try it again/);
  assert.match(html, /To look at again/);
  assert.match(qv.classCheckHtml(io.quiz, { course: 'esther', n: 1 }, true), /Knowledge check: \d½? of 10 on 12\/12\/2026/);
  // Its history: My quizzes, and it opens as she took it.
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /My quizzes[\s\S]*Esther, class 1/);
  await tap(io, 'qzDone');
  assert.equal(io.st.screen, 'studyQuizzes');
});

test('answering every question but stopping before the score still finishes it on Keep going', async () => {
  const data = qz.newCheck(QUIZ_ESTHER, 1, [], 1, seeded());
  data.items = data.items.map((it) => ({ ...it, picked: [...it.a], score: 1 }));
  const io = makeIo({ study: [structuredClone(esther1)], quizzes: [{ id: 'q9', data }] });
  await tap(io, 'qzGo', { id: 'q9' });
  assert.equal(io.quiz[0].data.finished, T);
  assert.equal(io.quiz[0].data.score, 10);
  assert.match(qv.quizHtml(qv.quizCx(io), io.st), /10 of 10/);
});

test('Ready for you: watched classes with questions and no check yet; Throw it away and Remove have Undo', async () => {
  const io = makeIo({ study: [structuredClone(esther1)] });
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /Ready for you[\s\S]*Esther, class 1/);
  await tap(io, 'qzStart', { c: 'esther', n: '1' });
  assert.doesNotMatch(qv.quizzesHtml(qv.quizCx(io), {}), /Ready for you/);
  const id = io.quiz[0].id;
  await tap(io, 'qzDrop', { id });
  assert.equal(io.quiz.length, 0);
  await io.undos.at(-1)[1]();
  assert.equal(io.quiz.length, 1);
});

test('two phones answering the same quiz keep both answers', () => {
  const base = qz.newCheck(QUIZ_ESTHER, 1, [], 1, seeded());
  const a = structuredClone(base), b = structuredClone(base);
  a.items[0] = { ...a.items[0], picked: [a.items[0].a[0]], score: 1 };
  b.items[1] = { ...b.items[1], picked: [b.items[1].a[0]], score: 1 };
  const m = merge3(base, a, b);
  assert.ok(m.items[0].picked && m.items[1].picked);
});

test('the course page and the class\'s form show its knowledge check', () => {
  const io = makeIo({ study: [structuredClone(esther1)] });
  const cx = sv.studyCx(io);
  const form = sv.studyFormHtml({ ...sv.formFromEntry(io.study[0]), back: 'studyClasses' }, cx);
  assert.match(form, /data-act="qzStart" data-c="esther" data-n="1"/);
  assert.match(sv.bibleHtml({}, cx), /Quizzes/);
});

test('Dr. Ralph Levy (Jen, Dec 12): the lists say Dr., and what she saved with Mr. is corrected', async () => {
  const sd = await import('../public/js/core/study.js');
  const { SPEAKERS } = await import('../public/js/core/cogwa.js');
  const { FI_COURSES } = await import('../public/js/core/fi.js');
  assert.equal(sd.speakerName(SPEAKERS.find((s) => s.id === 'cogwa-21768')), 'Dr. Ralph Levy');
  assert.ok(FI_COURSES.filter((c) => c.instructor.id === 'cogwa-21768').every((c) => c.instructor.title === 'Dr.'));
  const old = { id: 'e1', date: '', data: { kind: 'fi', speaker: { id: 'cogwa-21768', title: 'Mr.', first: 'Ralph', last: 'Levy' } } };
  const mine = { id: 'e2', data: { kind: 'fi', speaker: { id: 'cogwa-21768', title: 'Rev.', first: 'Ralph', last: 'Levy' } } };
  const other = { id: 'e3', data: { kind: 'sermon', speaker: { id: 'cogwa-1', title: 'Mr.', first: 'A', last: 'B' } } };
  const saved = [];
  await sd.fixTitles([old, mine, other], 'study', async (t, d, o) => saved.push([t, o.id, d.speaker.title]), true);
  assert.deepEqual(saved, [['study', 'e1', 'Dr.']]);
  assert.equal(old.data.speaker.title, 'Dr.');
  assert.equal(mine.data.speaker.title, 'Rev.', 'a title she typed herself is left alone');
  // A phone that's only looking shows it but doesn't save it.
  const look = { id: 'e4', data: { speaker: { id: 'cogwa-21768', title: 'Mr.' } } }, none = [];
  await sd.fixTitles([look], 'services', async () => none.push(1), false);
  assert.equal(look.data.speaker.title, 'Dr.'); assert.equal(none.length, 0);
});
