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
import { QUIZ_DEUTERONOMY } from '../public/js/quiz/deuteronomy.js';
import { QUIZ_JOSHUA_AND_JUDGES } from '../public/js/quiz/joshua-and-judges.js';
import { QUIZ_JEREMIAH } from '../public/js/quiz/jeremiah.js';
import { QUIZ_INDEX } from '../public/js/quiz/index.js';
import { merge3 } from '../public/js/core/merge.js';
// Esther's entry in the shared index (other courses sort ahead of it).
const ESTHER_IX = QUIZ_INDEX.find((c) => c.id === 'esther');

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
  // L1: each class's video length, from its transcript (1:00:44, 50:27, 41:41, 16:08), in minutes.
  assert.deepEqual(QUIZ_INDEX.find((c) => c.id === 'esther'), { id: 'esther', title: 'Esther', total: 4, classes: [1, 2, 3, 4], len: { 1: 61, 2: 50, 3: 42, 4: 16 } });
  // Jen, Dec 12: it's Dr. Levy.
  assert.ok(!qs.some((q) => /Mr\. Levy/.test(q.q + q.why)));
});

test('Deuteronomy classes 1 to 14 (Jen, Dec 15): 27 questions each, 8/7/6/6 by stage, 4 representative, lengths from the transcripts', () => {
  for (let n = 1; n <= 14; n++) {
    const qs = QUIZ_DEUTERONOMY.classes[n].qs;
    assert.equal(qs.length, 27, `class ${n}`);
    assert.deepEqual([1, 2, 3, 4].map((s) => qs.filter((q) => q.s === s).length), [8, 7, 6, 6], `class ${n}`);
    assert.equal(qs.filter((q) => q.rep).length, 4, `class ${n}`);
    const many = qs.filter((q) => q.a.length > 1).length;
    assert.ok(many >= 7 && many <= 10, `class ${n}: ${many} choose-all`);
    assert.ok(qs.every((q) => q.a.length === 1 ? q.o.length === 4 : q.o.length >= 3 && q.o.length <= 5), `class ${n}`);
    assert.ok(!qs.some((q) => /Mr\. Levy/.test(q.q + q.why)), `class ${n}`);
  }
  // 59:26, 1:05:46, 1:17:12, 47:48, 1:03:25, 1:10:05, 52:15, 55:28, 58:34, 1:01:47, 1:01:33, 49:11, 53:52 and 37:27, in minutes.
  assert.deepEqual(QUIZ_INDEX.find((c) => c.id === 'deuteronomy'), { id: 'deuteronomy', title: 'Deuteronomy', total: 14, classes: Array.from({ length: 14 }, (_, k) => k + 1), len: { 1: 59, 2: 66, 3: 77, 4: 48, 5: 63, 6: 70, 7: 52, 8: 55, 9: 59, 10: 62, 11: 62, 12: 49, 13: 54, 14: 37 } });
  // All 14 have questions, so the whole course's quiz (one part: 2 from each class) opens once she's watched them all.
  const d = qz.newCourseQuiz(QUIZ_DEUTERONOMY, 14, 0, [], 1, seeded());
  assert.ok(d.items.length >= 28, `${d.items.length} questions`);
  for (let n = 1; n <= 14; n++) assert.ok(d.items.some((it) => it.id.startsWith(`deuteronomy-${n}-`)), `class ${n}`);
});

test('Joshua and Judges classes 1 to 15 (Jen, Dec 15): 26 to 28 questions each, 4 representative, about a third choose-all, lengths from the transcripts', () => {
  for (let n = 1; n <= 15; n++) {
    const qs = QUIZ_JOSHUA_AND_JUDGES.classes[n].qs;
    assert.ok(qs.length >= 26 && qs.length <= 28, `class ${n}: ${qs.length}`);
    assert.ok([1, 2, 3, 4].every((s) => qs.filter((q) => q.s === s).length >= 4), `class ${n}`);
    assert.equal(qs.filter((q) => q.rep).length, 4, `class ${n}`);
    assert.equal(qs.filter((q) => q.a.length > 1).length, 9, `class ${n}`);
    assert.ok(qs.every((q) => q.a.length === 1 ? q.o.length === 4 : q.o.length >= 3 && q.o.length <= 5), `class ${n}`);
  }
  // 48:20, 52:52, 50:25, 56:15, 50:24, 55:35, 57:50, 53:19, 55:34, 58:31, 56:39, 53:06, 55:14, 52:37 and 39:06, in minutes.
  assert.deepEqual(QUIZ_INDEX.find((c) => c.id === 'joshua-and-judges'), { id: 'joshua-and-judges', title: 'Joshua and Judges', total: 15, classes: Array.from({ length: 15 }, (_, k) => k + 1), len: { 1: 48, 2: 53, 3: 50, 4: 56, 5: 50, 6: 56, 7: 58, 8: 53, 9: 56, 10: 59, 11: 57, 12: 53, 13: 55, 14: 53, 15: 39 } });
  // All 15 have questions, so the whole course's quiz (2 from each class) opens once she's watched them all.
  const d = qz.newCourseQuiz(QUIZ_JOSHUA_AND_JUDGES, 15, 0, [], 1, seeded());
  assert.ok(d.items.length >= 30, `${d.items.length} questions`);
  for (let n = 1; n <= 15; n++) assert.ok(d.items.some((it) => it.id.startsWith(`joshua-and-judges-${n}-`)), `class ${n}`);
});

test('Jeremiah classes 1 to 17 (Jen, Dec 16): 20 to 30 questions each, 4 representative, about a third choose-all, lengths from the transcripts', () => {
  for (let n = 1; n <= 17; n++) {
    const qs = QUIZ_JEREMIAH.classes[n].qs;
    assert.ok(qs.length >= 20 && qs.length <= 30, `class ${n}: ${qs.length}`);
    assert.ok([1, 2, 3, 4].every((s) => qs.filter((q) => q.s === s).length >= 4), `class ${n}`);
    assert.equal(qs.filter((q) => q.rep).length, 4, `class ${n}`);
    const many = qs.filter((q) => q.a.length > 1).length;
    assert.ok(many >= 7 && many <= 9 && many * 3.5 >= qs.length, `class ${n}: ${many} choose-all`);
    assert.ok(qs.every((q) => q.a.length === 1 ? q.o.length === 4 : q.o.length >= 3 && q.o.length <= 5 && q.a.length < q.o.length), `class ${n}`);
  }
  // 1:05:10, 1:06:44, 1:23:11, 1:05:00, 57:51, 1:05:27, 54:53, 1:19:07, 1:10:24, 1:12:30, 1:06:10, 1:04:28, 1:02:37, 56:20, 1:17:10, 1:13:27 and 34:42, in minutes.
  assert.deepEqual(QUIZ_INDEX.find((c) => c.id === 'jeremiah'), { id: 'jeremiah', title: 'Jeremiah', total: 17, classes: Array.from({ length: 17 }, (_, k) => k + 1), len: { 1: 65, 2: 67, 3: 83, 4: 65, 5: 58, 6: 65, 7: 55, 8: 79, 9: 70, 10: 73, 11: 66, 12: 64, 13: 63, 14: 56, 15: 77, 16: 73, 17: 35 } });
  // 17 classes is more than 15, so the course quiz comes in two parts: classes 1 to 9, then 10 to 17.
  assert.deepEqual(qz.partsOf(17), [{ from: 1, to: 9 }, { from: 10, to: 17 }]);
  [[0, 1, 9], [1, 10, 17]].forEach(([i, from, to]) => {
    const d = qz.newCourseQuiz(QUIZ_JEREMIAH, 17, i, [], 1, seeded());
    assert.deepEqual(d.part, { from, to, i, of: 2 });
    for (let n = 1; n <= 17; n++) assert.equal(d.items.some((it) => it.id.startsWith(`jeremiah-${n}-`)), n >= from && n <= to, `part ${i + 1}, class ${n}`);
  });
});

test('a bank that breaks a rule is refused', () => {
  const one = (head, body) => `# X: y\n\n## Class 1 · a\nLength: 41:41\n\n### ${head}\n${body}\n`;
  assert.throws(() => parseCourse('x', one('x-1-01 · Stage 1', 'Q?\nRef: r\n- a\n- b\n- c\nWhy: w')), /no right choice/);
  assert.throws(() => parseCourse('x', one('x-2-01 · Stage 1', 'Q?\nRef: r\n- [x] a\n- b\n- c\nWhy: w')), /should start with x-1-/);
  assert.throws(() => parseCourse('x', one('x-1-01 · Stage 1', 'Q?\nRef: r\n- [x] a\n- b\n- All of the above\nWhy: w')), /all of the above/);
  assert.throws(() => parseCourse('x', one('x-1-01 · Stage 1', 'Q?\nRef: r\n- [x] a\n- b\n- c\nWhy: w')), /4 rep/);
  // Every class needs its video's length, from the transcript (Jen, Dec 12: "from now on").
  assert.throws(() => parseCourse('x', '# X: y\n\n## Class 1 · a\n'), /no "Length:" line/);
  assert.throws(() => parseCourse('x', '# X: y\n\n## Class 1 · a\nLength: 41 minutes\n'), /should look like 1:00:44/);
  assert.throws(() => parseCourse('x', '# X: y\n\n## Class 1 · a\nLength: 1:75:00\n'), /should look like 1:00:44/);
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
  assert.equal(qz.quizClassOf({ kind: 'fi', course: 'Esther', session: 2 }, [{ ...ESTHER_IX, classes: [1] }]), null); // no questions yet
  assert.equal(qz.quizClassOf({ kind: 'sermon', title: 'Esther', session: 1 }, QUIZ_INDEX), null);
});

test('saving a class as watched offers the check once, on the page she went back to', async () => {
  const io = makeIo();
  io.st.screen = 'studyEdit';
  io.st.sForm = { ...sv.newForm('fi', T), status: 'done', course: 'Esther', session: '1', fi: { course: 'esther', n: 1 }, passages: [{ book: 'Esther', chapters: [1, 2] }], back: 'studyClasses' };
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
  const was = ESTHER_IX.classes;
  ESTHER_IX.classes = [1, 2, 3, 4]; qv.forgetBanks();
  try { await fn(fakeBank('esther', 'Esther', [1, 2, 3, 4])); } finally { ESTHER_IX.classes = was; qv.forgetBanks(); }
}
const estherAll = (to = 4) => Array.from({ length: to }, (_, k) => fiDone('esther', 'Esther', k + 1, `2026-12-0${k + 1}`));

test('saving the last class of a course offers both quizzes once; Course quiz starts it', () => withEsther(async (bank) => {
  const io = makeIo({ study: estherAll(3) });
  io.load = async () => bank;
  io.st.screen = 'studyEdit';
  io.st.sForm = { ...sv.newForm('fi', T), status: 'done', course: 'Esther', session: '4', fi: { course: 'esther', n: 4 }, passages: [{ book: 'Esther', chapters: [9, 10] }], back: 'studyClasses' };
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
  ESTHER_IX.classes = [1, 2];
  const io = makeIo({ study: estherAll(4) });
  assert.match(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), /Classes 3 and 4 don’t have questions yet\./);
  ESTHER_IX.classes = [1, 2, 4];
  assert.match(qv.courseQuizzesHtml(qv.quizCx(io), 'esther'), /Class 3 doesn’t have questions yet\./);
  // A phone that's only looking sees the line, not the button.
  assert.doesNotMatch(qv.courseQuizzesHtml({ ...qv.quizCx(io), canEdit: false }, 'esther'), /data-act/);
}));

test('with only Esther class 1 questioned, no course quiz shows anywhere', () => withEsther(async () => {
  ESTHER_IX.classes = [1];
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
  assert.equal(qz.courseParts(estherAll(4), QUIZ_INDEX).find((p) => p.course === 'esther').open, true);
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

// ---------- Q3: printing and quizzes on paper ----------
// A finished quiz record, answered as the plan says ('r' right, 'w' wrong, 'h' half on a choose-all).
function taken(data, day, plan, started) {
  const items = data.items.map((it, i) => {
    const p = plan[i % plan.length], w = it.o.findIndex((_, k) => !it.a.includes(k));
    const picked = p === 'r' ? [...it.a] : p === 'h' && it.a.length > 1 ? [it.a[0]] : [w];
    return { ...it, picked, score: qz.scoreOf(it, picked) };
  });
  return { ...data, items, started, finished: day, score: qz.total(items), of: items.length };
}

test('the print list: chosen courses and days, newest first; a refresher is in when any of its courses is', () => {
  const rand = seeded();
  const a = { id: 'a', data: taken(qz.newCheck(QUIZ_ESTHER, 1, [], 1, rand), '2026-11-24', ['r'], 1) };
  const b = { id: 'b', data: taken(qz.newCheck(QUIZ_ESTHER, 1, [], 2, rand), '2026-12-03', ['r', 'w'], 2) };
  const ruth = { id: 'c', data: { kind: 'class', course: 'ruth', title: 'Ruth', classes: [1], items: [], started: 3, finished: '2026-12-05', score: 5, of: 10 } };
  const mix = { id: 'd', data: { kind: 'review', covers: [{ course: 'ruth', title: 'Ruth', classes: [1] }, { course: 'esther', title: 'Esther', classes: [1] }], items: [], started: 4, finished: '2026-12-06', score: 8, of: 10 } };
  const open = { id: 'e', data: { kind: 'class', course: 'esther', title: 'Esther', classes: [2], items: [{}], started: 5, finished: null } };
  const all = [a, b, ruth, mix, open];
  assert.deepEqual(qz.printList(all).map((r) => r.id), ['d', 'c', 'b', 'a']);
  assert.deepEqual(qz.printList(all, { courses: ['esther'] }).map((r) => r.id), ['d', 'b', 'a']);
  assert.deepEqual(qz.printList(all, { courses: ['ruth'], from: '2026-12-06' }).map((r) => r.id), ['d']);
  assert.deepEqual(qz.printList(all, { to: '2026-12-03' }).map((r) => r.id), ['b', 'a']);
  assert.deepEqual(qz.printCourses(all), [{ id: 'esther', title: 'Esther' }, { id: 'ruth', title: 'Ruth' }]);
  // Each quiz over time: Esther class 1 twice (first 11/24, latest 12/03), the others once.
  const ot = qz.overTime(qz.printList(all));
  assert.equal(ot[0].name, 'Esther, class 1'); assert.equal(ot[0].times, 2);
  assert.equal(ot[0].first.finished, '2026-11-24'); assert.equal(ot[0].latest.finished, '2026-12-03');
  assert.equal(ot.length, 3); assert.equal(ot[1].latest, null);
});

test('a paper quiz: its questions count as seen once printed; entering answers scores it (½, unanswered 0) on the day she did it', () => {
  const p = { id: 'p', data: qz.newPaper(qz.newCheck(QUIZ_ESTHER, 1, [], 100, seeded()), T) };
  assert.deepEqual(p.data.paper, { printed: T });
  assert.equal(p.data.finished, null);
  // The next check asks others first, even with no answers entered.
  const next = qz.newCheck(QUIZ_ESTHER, 1, [p], 200, seeded(3));
  assert.equal(next.items.filter((it) => p.data.items.some((x) => x.id === it.id)).length, 0);
  let d = p.data;
  const multi = d.items.findIndex((it) => it.a.length > 1), one = d.items.findIndex((it) => it.a.length === 1);
  d = qz.enterPick(d, one, [...d.items[one].a]);
  d = qz.enterPick(d, multi, [d.items[multi].a[0]]);
  assert.equal(d.items[one].score, 1); assert.equal(d.items[multi].score, 0.5);
  d = qz.enterPick(d, one, []);
  assert.equal(d.items[one].picked, null);
  d = qz.enterDone(qz.enterPick(d, one, [...d.items[one].a]), '2026-12-11');
  assert.equal(d.finished, '2026-12-11'); assert.equal(d.score, 1.5); assert.equal(d.of, 10);
  assert.ok(qz.isPaper(d));
  assert.equal(qz.quizLetters([0, 2]), 'A, C');
});

test('Do it on paper: the offer, the class row and Pick classes; Print the quiz and the key; Enter my answers; Throw it away', async () => {
  const io = makeIo({ study: [esther1] });
  io.st.screen = 'studyFiCourse';
  assert.match(qv.quizOfferHtml({ qOffer: { course: 'esther', title: 'Esther', n: 1, screen: 'x', at: Date.now() }, screen: 'x' }, true), /Start it<\/button><button class="btn2" data-act="qzPaper" data-c="esther" data-n="1">Do it on paper/);
  assert.match(qv.classCheckHtml([], { course: 'esther', n: 1 }, true), /data-act="qzPaper" data-c="esther" data-n="1">[\s\S]*Do it on paper/);
  await tap(io, 'qzPaper', { c: 'esther', n: '1' });
  assert.equal(io.st.screen, 'studyQuizPaper');
  const r = io.quiz[0];
  assert.deepEqual(r.data.paper, { printed: T });
  let html = qv.quizPaperHtml(qv.quizCx(io), io.st);
  assert.match(html, /Esther, class 1 · Knowledge check/);
  assert.match(html, /10 questions · printed 12\/12\/2026/);
  assert.match(html, /Print the quiz/); assert.match(html, /Print the answer key/);
  // The blank quiz: no answers anywhere; circles and boxes; named for its PDF.
  await tap(io, 'qzPaperShow', { w: 'quiz' });
  assert.equal(io.st.screen, 'studyQuizPaperOut'); assert.equal(qv.quizPaperOutTitle(io.st), 'The quiz');
  html = qv.quizPaperOutHtml(qv.quizCx(io), io.st);
  assert.match(html, /data-pdf="Esther, class 1 quiz"/);
  assert.match(html, /Day I did it:/); assert.match(html, /of 10<\/span>/);
  assert.doesNotMatch(html, /Why:|Your answer|Right answer|qpopts"/);
  for (const it of r.data.items) assert.ok(html.includes(it.ref.replace(/&/g, '&amp;')));
  assert.equal((html.match(/qpbox sq/g) || []).length - 1, r.data.items.filter((it) => it.a.length > 1).reduce((a, it) => a + it.o.length, 0));
  assert.match(html, /The answers are on a separate printout/);
  // The key: each number's letters match the shuffled choices she printed.
  await tap(io, 'qzPaperShow', { w: 'key' });
  html = qv.quizPaperOutHtml(qv.quizCx(io), io.st);
  assert.match(html, /data-pdf="Esther, class 1 answer key"/);
  assert.match(html, /For the quiz printed 12\/12\/2026 · 10 questions/);
  r.data.items.forEach((it, i) => assert.ok(html.includes(`<div class="qpkn">${i + 1}.</div><div><div class="qpka"><strong>${qz.quizLetters(it.a)}</strong>`), `question ${i + 1}`));
  // Waiting under Pick up, with Print again and Enter my answers; the class row too.
  io.st.screen = 'studyQuizzes';
  html = qv.quizzesHtml(qv.quizCx(io), {});
  assert.match(html, /On paper: Esther, class 1 · Knowledge check/);
  assert.match(html, /Printed 12\/12\/2026 · 10 questions/);
  assert.match(html, /Print again[\s\S]*Enter my answers[\s\S]*Throw it away/);
  assert.doesNotMatch(html, /Keep going/);
  assert.match(qv.classCheckHtml(io.quiz, { course: 'esther', n: 1 }, true), /On paper · printed 12\/12\/2026[\s\S]*Enter my answers/);
  // Enter my answers: the letters, saved as she taps; See my score opens the results.
  await tap(io, 'qzEnter', { id: r.id });
  assert.equal(io.st.screen, 'studyQuizEnter');
  html = qv.quizEnterHtml(qv.quizCx(io), io.st);
  assert.match(html, /When did you do it\?/); assert.match(html, /data-act="qzeDone" disabled/);
  assert.match(html, /0 of 10 entered/);
  const it0 = r.data.items[0];
  await tap(io, 'qzeLetter', { i: '0', k: String(it0.a[0]) });
  assert.deepEqual(io.quiz[0].data.items[0].picked, [it0.a[0]]);
  if (it0.a.length === 1) { await tap(io, 'qzeLetter', { i: '0', k: String(it0.a[0]) }); assert.equal(io.quiz[0].data.items[0].picked, null); await tap(io, 'qzeLetter', { i: '0', k: String(it0.a[0]) }); }
  assert.match(qv.quizEnterHtml(qv.quizCx(io), io.st), /1 of 10 entered/);
  io.st.qze.day = '2026-12-11';
  await tap(io, 'qzeDone');
  assert.equal(io.st.screen, 'studyQuiz');
  assert.equal(io.quiz[0].data.finished, '2026-12-11');
  assert.match(qv.quizHtml(qv.quizCx(io), io.st), /of 10/);
  assert.match(qv.quizRowsHtml(qz.finishedQuizzes(io.quiz)), /Knowledge check · 12\/11\/2026 · On paper/);
  // Pick classes has it too, and a paper refresher opens its page.
  io.st.qzr = { on: ['esther-1'], open: [], q: '', size: 10 };
  assert.match(qv.quizPickHtml(qv.quizCx(io), io.st.qzr), /data-act="qzrPaper">[\s\S]*Do it on paper/);
  await tap(io, 'qzrPaper');
  assert.equal(io.st.screen, 'studyQuizPaper');
  assert.equal(io.quiz.at(-1).data.kind, 'review'); assert.ok(qz.isPaper(io.quiz.at(-1).data));
  await tap(io, 'qzDrop', { id: io.quiz.at(-1).id });
  assert.equal(io.quiz.length, 1); assert.match(io.undos.at(-1)[0], /Threw away/);
  assert.ok(['qzPaper', 'qzrPaper', 'qzEnter', 'qzeLetter', 'qzeDone'].every((t) => qv.quizEditTaps.includes(t)));
  assert.ok(!qv.quizEditTaps.includes('qzPrint') && !qv.quizEditTaps.includes('qzPaperOpen'), 'printing works on a phone that is only looking');
});

test('Print my quizzes: scores only and whole quizzes, by course and day; Print this quiz', async () => {
  const rand = seeded();
  const a = taken(qz.newCheck(QUIZ_ESTHER, 1, [], 1, rand), '2026-11-24', ['r', 'w'], 1);
  const b = { ...taken(qz.newCheck(QUIZ_ESTHER, 1, [], 2, rand), '2026-12-03', ['r', 'h'], 2), paper: { printed: '2026-12-02' } };
  const io = makeIo({ quizzes: [{ id: 'a', data: a }, { id: 'b', data: b }] });
  io.st.screen = 'studyQuizzes';
  assert.match(qv.quizzesHtml(qv.quizCx(io), {}), /data-act="qzPrint">[\s\S]*Print<\/button>/);
  assert.doesNotMatch(qv.quizzesHtml({ ...qv.quizCx(io), quizzes: [] }, {}), /qzPrint/);
  await tap(io, 'qzPrint');
  assert.equal(io.st.screen, 'studyQuizPrint');
  let html = qv.quizPrintHtml(qv.quizCx(io), io.st.qpr);
  assert.match(html, /What would you like to print\?/);
  assert.match(html, /data-w="scores" aria-pressed="true"/);
  assert.match(html, /2 quizzes/);
  assert.doesNotMatch(html, /Which courses\?/, 'one course: nothing to choose');
  qv.quizInput({ target: { id: 'qpFrom', value: '2026-12-01' } }, io);
  assert.equal(qv.quizPrintHtml(qv.quizCx(io), io.st.qpr).match(/id="qpCount">([^<]*)/)[1], '1 quiz');
  io.st.qpr.from = '';
  await tap(io, 'qpShow');
  assert.equal(io.st.screen, 'studyQuizPrintout');
  html = qv.quizPrintoutHtml(qv.quizCx(io), io.st.qpr);
  assert.match(html, /data-act="print"/); assert.match(html, /Change what’s printed/);
  assert.match(html, /Scores only · All courses · 11\/24\/2026 to 12\/03\/2026/);
  assert.match(html, /Printed 12\/12\/2026 · From Lifehack/);
  assert.match(html, /<h3>Esther<\/h3>/);
  assert.match(html, /Knowledge check · On paper/);
  assert.match(html, /Each quiz over time/);
  assert.match(html, /count half when some/);
  // Whole quizzes: each with its score, every question, her answers and the why.
  await tap(io, 'qpWhat', { w: 'whole' });
  html = qv.quizPrintoutHtml(qv.quizCx(io), io.st.qpr);
  assert.equal((html.match(/class="qpquiz"/g) || []).length, 2);
  assert.equal((html.match(/class="qpq"/g) || []).length, 20);
  assert.match(html, /✓ Your answer/); assert.match(html, /✗ Your answer|✓ Right answer/);
  assert.match(html, /½ Half/);
  assert.match(html, /Why:/);
  // Print this quiz, from one quiz's page.
  io.st.qzp = { id: 'a', back: 'studyQuizzes' }; io.st.screen = 'studyQuizPast';
  assert.match(qv.quizPastHtml(qv.quizCx(io), io.st), /data-act="qzPrintOne" data-id="a"/);
  await tap(io, 'qzPrintOne', { id: 'a' });
  html = qv.quizPrintoutHtml(qv.quizCx(io), io.st.qpr);
  assert.equal((html.match(/class="qpquiz"/g) || []).length, 1);
  assert.match(html, /Whole quizzes · Esther, class 1 · 11\/24\/2026/);
  assert.doesNotMatch(html, /Change what’s printed/);
  // Print again starts from the chooser, not the one quiz.
  await tap(io, 'qzPrint');
  assert.equal(io.st.qpr.one, undefined);
});

test('a paper quiz entered on two phones keeps both answers', () => {
  const base = qz.newPaper(qz.newCheck(QUIZ_ESTHER, 1, [], 1, seeded()), T);
  const one = qz.enterPick(base, 0, [...base.items[0].a]), two = qz.enterPick(base, 1, [...base.items[1].a]);
  const m = merge3(base, one, two);
  assert.ok(m.items[0].picked && m.items[1].picked);
  assert.deepEqual(m.paper, { printed: T });
});
