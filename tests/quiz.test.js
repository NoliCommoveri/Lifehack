// Knowledge checks, course quizzes and refresher reviews (Bible study part 2, sessions Q1 and Q2;
// docs/LEARNING-PLAN.md): the question banks built from docs/quizzes/, which questions a quiz
// asks, scoring, the offers after a class is saved as watched, and taking a quiz through the
// shared screens (screens/quizview.js) with records in memory.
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
  assert.deepEqual(QUIZ_INDEX, [{ id: 'esther', title: 'Esther', total: 4, classes: [1, 2, 3, 4] }]);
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
  assert.equal(qz.quizClassOf({ kind: 'fi', course: 'Esther', session: 2 }, [{ ...QUIZ_INDEX[0], classes: [1] }]), null); // no questions yet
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

// ---------- Q2: course quizzes and refresher reviews ----------
// A made-up bank for a whole course: every class gets class 1's questions under its own ids, so
// the rules can be tried on courses of any size (the real banks come from Jen's transcripts).
function fakeBank(id, title, classes) {
  const out = { id, title, classes: {} };
  for (const n of classes) out.classes[n] = { title: `Class ${n}`, qs: QUIZ_ESTHER.classes[1].qs.map((q) => ({ ...q, id: q.id.replace(/^esther-1-/, `${id}-${n}-`) })) };
  return out;
}
const fiDone = (course, title, n, done = '2026-12-10') => ({ id: `${course}${n}`, data: { kind: 'fi', status: 'done', course: title, session: n, done, fi: { course, n } } });

test('parts: 15 classes or fewer is one; more split evenly into parts of at most 15, earlier parts bigger', () => {
  assert.deepEqual(qz.partsOf(4), [{ from: 1, to: 4 }]);
  assert.deepEqual(qz.partsOf(15), [{ from: 1, to: 15 }]);
  assert.deepEqual(qz.partsOf(16), [{ from: 1, to: 8 }, { from: 9, to: 16 }]);
  assert.deepEqual(qz.partsOf(19), [{ from: 1, to: 10 }, { from: 11, to: 19 }]); // Genesis
  assert.deepEqual(qz.partsOf(27), [{ from: 1, to: 14 }, { from: 15, to: 27 }]); // Acts
  assert.deepEqual(qz.partsOf(33), [{ from: 1, to: 11 }, { from: 12, to: 22 }, { from: 23, to: 33 }]); // General Epistles
  assert.deepEqual(qz.partsOf(38), [{ from: 1, to: 13 }, { from: 14, to: 26 }, { from: 27, to: 38 }]); // Gospels
  assert.equal(qz.partName(0, 1), 'Course quiz');
  assert.deepEqual([0, 1].map((i) => qz.partName(i, 2)), ['Mid-course quiz', 'End-of-course quiz']);
  assert.deepEqual([0, 1, 2].map((i) => qz.partName(i, 3)), ['Part 1 quiz', 'Part 2 quiz', 'End-of-course quiz']);
  assert.equal(qz.courseSize(10), 20);
  assert.equal(qz.courseSize(4), 10, 'a short course is topped up to 10');
});

test('a course quiz: 2 of each class\'s 4 representative questions, in stage order, never repeated', () => {
  const bank = fakeBank('genesis', 'Genesis', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const d = qz.newCourseQuiz(bank, 19, 0, [], 1, seeded());
  assert.equal(d.kind, 'course');
  assert.deepEqual(d.part, { from: 1, to: 10, i: 0, of: 2 });
  assert.equal(d.items.length, 20);
  assert.equal(new Set(d.items.map((it) => it.id)).size, 20);
  const reps = new Set(Object.values(bank.classes).flatMap((c) => c.qs.filter((q) => q.rep).map((q) => q.id)));
  assert.ok(d.items.every((it) => reps.has(it.id)));
  for (let n = 1; n <= 10; n++) assert.equal(d.items.filter((it) => it.id.startsWith(`genesis-${n}-`)).length, 2);
  assert.deepEqual(d.items.map((it) => it.s), [...d.items.map((it) => it.s)].sort());
  assert.equal(qz.quizName(d), 'Genesis, classes 1–10');
  assert.equal(qz.quizKind(d), 'Mid-course quiz');
  assert.equal(qz.itemFrom(d, d.items[0]), `class ${d.items[0].id.split('-')[1]}`);
  // A retake draws the other 2 representative questions first.
  const took = { id: 'q1', data: { ...d, finished: T, items: d.items.map((it) => ({ ...it, picked: [0] })) } };
  const again = qz.newCourseQuiz(bank, 19, 0, [took], 2, seeded(9)).items;
  assert.equal(again.filter((it) => took.data.items.some((x) => x.id === it.id)).length, 0);
});

test('a short course quiz is topped up to 10 from its classes\' other questions', () => {
  const d = qz.newCourseQuiz(fakeBank('esther', 'Esther', [1, 2, 3, 4]), 4, 0, [], 1, seeded());
  assert.equal(d.items.length, 10);
  assert.equal(new Set(d.items.map((it) => it.id)).size, 10);
  assert.equal(qz.quizName(d), 'Esther');
  assert.equal(qz.quizKind(d), 'Course quiz');
  for (let n = 1; n <= 4; n++) assert.ok(d.items.filter((it) => it.id.startsWith(`esther-${n}-`)).length >= 2);
});

test('a course quiz opens only when every class in it is watched and at least 2 have questions', () => {
  const index = [{ id: 'genesis', title: 'Genesis', total: 19, classes: [1, 2, 3] }, { id: 'philemon', title: 'Philemon', total: 1, classes: [1] }];
  const watched = (to) => Array.from({ length: to }, (_, k) => fiDone('genesis', 'Genesis', k + 1));
  assert.equal(qz.courseParts(watched(9), index).find((p) => p.i === 0).open, false, 'class 10 not watched yet');
  const p = qz.courseParts(watched(10), index);
  assert.deepEqual(p.map((x) => [x.from, x.to, x.open]), [[1, 10, true], [11, 19, false]]);
  assert.deepEqual(p[0].missing, [4, 5, 6, 7, 8, 9, 10]);
  assert.equal(p[0].size, 10);
  assert.ok(!p.some((x) => x.course === 'philemon'), 'a one-class course has only its knowledge check');
  // A planned class doesn't count; a class typed with the course title and session does.
  const typed = [...watched(9), { id: 'x', data: { kind: 'fi', status: 'done', course: 'genesis', session: '10', done: T } }];
  assert.equal(qz.courseParts(typed, index)[0].open, true);
  const planned = [...watched(9), { id: 'y', data: { kind: 'fi', status: 'planned', course: 'Genesis', session: 10, fi: { course: 'genesis', n: 10 } } }];
  assert.equal(qz.courseParts(planned, index)[0].open, false);
  // With only 1 class with questions it would just be that class's check again, so it waits.
  assert.equal(qz.courseParts(watched(10), [{ ...index[0], classes: [1] }])[0].open, false);
  assert.equal(qz.readyParts(watched(10), [], index).length, 1);
  assert.equal(qz.readyParts(watched(10), [{ id: 'q', data: { kind: 'course', course: 'genesis', part: { i: 0 } } }], index).length, 0);
});

test('a refresher review: spread evenly over the classes picked, across courses, in stage order', () => {
  const banks = { esther: fakeBank('esther', 'Esther', [1, 2]), ruth: fakeBank('ruth', 'Ruth', [1, 2, 3]) };
  const picked = [{ course: 'esther', n: 1 }, { course: 'esther', n: 2 }, { course: 'ruth', n: 1 }, { course: 'ruth', n: 3 }];
  const d = qz.newReview(banks, picked, 10, [], 1, seeded());
  assert.equal(d.kind, 'review');
  assert.deepEqual(d.covers, [{ course: 'esther', title: 'Esther', classes: [1, 2] }, { course: 'ruth', title: 'Ruth', classes: [1, 3] }]);
  assert.equal(d.items.length, 10);
  assert.equal(new Set(d.items.map((it) => it.id)).size, 10);
  const per = picked.map((p) => d.items.filter((it) => it.id.startsWith(`${p.course}-${p.n}-`)).length).sort();
  assert.deepEqual(per, [2, 2, 3, 3]);
  assert.deepEqual(d.items.map((it) => it.s), [...d.items.map((it) => it.s)].sort());
  assert.equal(qz.quizName(d), 'Esther, Ruth (4 classes)');
  assert.equal(qz.quizKind(d), 'Refresher review');
  const ruth = d.items.find((it) => it.id.startsWith('ruth-3-'));
  assert.equal(qz.itemFrom(d, ruth), 'Ruth, class 3');
  // The representative questions come first: with 2 picked from a class, both are representative.
  const two = qz.newReview(banks, [{ course: 'esther', n: 1 }], 4, [], 1, seeded()).items;
  assert.ok(two.every((it) => banks.esther.classes[1].qs.find((q) => q.id === it.id).rep));
  // More classes than questions: one each from the ones she saw least recently.
  const many = qz.newReview(banks, picked, 3, [], 1, seeded()).items;
  assert.equal(many.length, 3);
  assert.equal(new Set(many.map((it) => it.id.split('-').slice(0, 2).join('-'))).size, 3);
  // 30 from one class takes all it has (27).
  assert.equal(qz.newReview(banks, [{ course: 'esther', n: 1 }], 30, [], 1, seeded()).items.length, 27);
  assert.equal(qz.quizName({ kind: 'review', covers: [{ title: 'Esther', classes: [1] }] }), 'Esther, class 1');
  assert.equal(qz.quizName({ kind: 'review', covers: ['A', 'B', 'C', 'D', 'E'].map((t) => ({ title: t, classes: [1] })) }), 'A, B, C and 2 more (5 classes)');
});

// The screens with a whole Esther course of questions: the shared index is changed for the test
// and put back after.
async function withEsther(fn) {
  const was = QUIZ_INDEX[0].classes;
  QUIZ_INDEX[0].classes = [1, 2, 3, 4]; qv.forgetBanks();
  try { await fn(fakeBank('esther', 'Esther', [1, 2, 3, 4])); } finally { QUIZ_INDEX[0].classes = was; qv.forgetBanks(); }
}
const estherAll = (to = 4) => Array.from({ length: to }, (_, k) => fiDone('esther', 'Esther', k + 1, `2026-12-0${k + 1}`));

test('saving the last class of a course offers both quizzes once; Course quiz starts it', () => withEsther(async (bank) => {
  const io = makeIo({ study: estherAll(3) });
  io.load = async () => bank;
  io.st.screen = 'studyEdit';
  io.st.sForm = { ...sv.newForm('fi', T), course: 'Esther', session: '4', fi: { course: 'esther', n: 4 }, passages: [{ book: 'Esther', chapters: [9, 10] }], back: 'studyClasses' };
  await sv.studyAct('sSave', {}, io);
  const offer = qv.quizOfferHtml(io.st, true);
  assert.match(offer, /Watched Esther, class 4\. That finishes Esther\./);
  assert.match(offer, /Knowledge check · 10 questions/);
  assert.match(offer, /data-act="qzCourse" data-c="esther" data-p="0">Course quiz · 10 questions/);
  assert.match(offer, /Not now/);
  // The course page shows the card; Ready for you lists it.
  assert.match(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), /Course quizzes[\s\S]*10 questions[\s\S]*Course quiz/);
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /Ready for you[\s\S]*Course quiz · 10 questions/);
  await tap(io, 'qzCourse', { c: 'esther', p: '0' });
  assert.equal(io.st.screen, 'studyQuiz');
  const r = io.quiz.at(-1);
  assert.equal(r.data.kind, 'course');
  assert.equal(qv.quizTitle(io.quiz, r.id), 'Course quiz');
  assert.match(qv.quizHtml(qv.quizCx(io), io.st), /Esther · Course quiz · 1 of 10[\s\S]*· class \d/);
  for (let i = 0; i < 10; i++) { const it = r.data.items[i]; if (it.a.length > 1) { for (const k of it.a) await tap(io, 'qzPick', { k: String(k) }); await tap(io, 'qzCheck'); } else await tap(io, 'qzPick', { k: String(it.a[0]) }); await tap(io, 'qzNext'); }
  assert.equal(r.data.score, 10);
  assert.ok([2, 3, 4].every((n) => r.data.items.some((it) => it.id.startsWith(`esther-${n}-`))), 'questions from every class');
  assert.match(qv.quizHtml(qv.quizCx(io), io.st), /You know this course well/);
  assert.match(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), /Last: 10 of 10 on 12\/12\/2026/);
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /My quizzes[\s\S]*Esther<div[^>]*>Course quiz · 12\/12\/2026/);
  // Take it again: new questions, same course.
  await tap(io, 'qzAgain', { id: r.id });
  assert.equal(io.quiz.at(-1).data.kind, 'course');
  assert.notEqual(io.quiz.at(-1).id, r.id);
}));

test('watching a class again doesn\'t offer the course quiz a second time', () => withEsther(async () => {
  const io = makeIo({ study: estherAll(4) });
  qv.offerAfterSave(io.st, null, { ...estherAll(4)[3].data }, 'bible', [...io.study, { id: 'again', data: estherAll(4)[3].data }]);
  assert.doesNotMatch(qv.quizOfferHtml({ ...io.st, screen: 'bible' }, true), /That finishes/);
}));

test('a course part whose classes lack questions says which', () => withEsther(async () => {
  QUIZ_INDEX[0].classes = [1, 2];
  const io = makeIo({ study: estherAll(4) });
  assert.match(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), /Classes 3 and 4 don’t have questions yet\./);
  QUIZ_INDEX[0].classes = [1, 2, 4];
  assert.match(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), /Class 3 doesn’t have questions yet\./);
  // A phone that's only looking sees the line, not the button.
  assert.doesNotMatch(qv.courseQuizzesHtml({ ...qv.quizCx(io), canEdit: false }, 'esther'), /data-act/);
}));

test('with only Esther class 1 questioned, no course quiz shows anywhere', () => withEsther(async () => {
  QUIZ_INDEX[0].classes = [1];
  const io = makeIo({ study: estherAll(4) });
  assert.equal(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), '');
  assert.doesNotMatch(qv.quizzesHtml(qv.quizCx(io), {}), /Course quiz/);
}));

test('Esther classes 2 to 4 (Jen\'s transcripts, Dec 12): about 27 questions each over the four stages, 4 representative', () => {
  for (const n of [2, 3, 4]) {
    const qs = QUIZ_ESTHER.classes[n].qs;
    assert.ok(qs.length >= 25 && qs.length <= 30, `class ${n}`);
    assert.ok([1, 2, 3, 4].every((s) => qs.filter((q) => q.s === s).length >= 6), `class ${n}`);
    assert.equal(qs.filter((q) => q.rep).length, 4);
    assert.ok(qs.filter((q) => q.a.length > 1).length >= 6, `class ${n} has choose-all questions`);
    assert.ok(!qs.some((q) => /Mr\. Levy/.test(q.q + q.why)));
  }
  // Watching all four now opens Esther's course quiz: 10 questions, 2 or 3 from each class.
  const d = qz.newCourseQuiz(QUIZ_ESTHER, 4, 0, [], 1, seeded());
  assert.equal(d.items.length, 10);
  for (const n of [1, 2, 3, 4]) assert.ok(d.items.filter((it) => it.id.startsWith(`esther-${n}-`)).length >= 2);
  assert.equal(qz.courseParts(estherAll(4), QUIZ_INDEX)[0].open, true);
});

test('Refresher review: Pick classes, Whole course, how many, Start; Take it again keeps the classes', () => withEsther(async (bank) => {
  const io = makeIo({ study: estherAll(4) });
  io.load = async () => bank;
  io.st.screen = 'studyQuizzes';
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /data-act="qzReview"[^>]*>[\s\S]*Refresher review/);
  await tap(io, 'qzReview');
  assert.equal(io.st.screen, 'studyQuizPick');
  let html = qv.quizPickHtml(qv.quizCx(io), io.st.qzr);
  assert.match(html, /Esther<div[^>]*>0 of 4 picked/);
  assert.match(html, /aria-expanded="true"/, 'one course: opened for her');
  assert.match(html, /Class 1 <span class="muted small">· finished 12\/01\/2026/);
  assert.match(html, /data-act="qzrStart" disabled/);
  assert.match(html, /data-n="20" aria-pressed="true"/);
  await tap(io, 'qzrAll', { c: 'esther' });
  assert.equal(io.st.qzr.on.length, 4);
  await tap(io, 'qzrPick', { c: 'esther', n: '2' });
  await tap(io, 'qzrSize', { n: '10' });
  html = qv.quizPickHtml(qv.quizCx(io), io.st.qzr);
  assert.match(html, /3 of 4 picked/);
  assert.match(html, /3 classes picked/);
  await tap(io, 'qzrStart');
  assert.equal(io.st.screen, 'studyQuiz');
  const r = io.quiz.at(-1);
  assert.deepEqual(r.data.covers, [{ course: 'esther', title: 'Esther', classes: [1, 3, 4] }]);
  assert.equal(r.data.items.length, 10);
  assert.ok(!r.data.items.some((it) => it.id.startsWith('esther-2-')));
  assert.equal(qv.quizTitle(io.quiz, r.id), 'Refresher review');
  await tap(io, 'qzAgain', { id: r.id });
  assert.deepEqual(io.quiz.at(-1).data.covers, r.data.covers);
  assert.equal(io.quiz.at(-1).data.size, 10);
  // Search finds a course.
  io.st.qzr = { on: [], open: [], q: 'ruth', size: 20 };
  assert.match(qv.pickStripsHtml(qv.quizCx(io), io.st.qzr), /None found/);
}));

test('a phone that\'s only looking can\'t start a refresher review', () => {
  const io = makeIo({ study: estherAll(1) });
  assert.doesNotMatch(qv.quizzesHtml({ ...qv.quizCx(io), canEdit: false }, {}), /qzReview/);
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /qzReview/);
  assert.ok(qv.quizEditTaps.includes('qzrStart') && qv.quizEditTaps.includes('qzCourse'));
});
