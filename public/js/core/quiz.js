// Knowledge checks (Bible study part 2, session Q1; docs/LEARNING-PLAN.md). The questions are
// written from FI's class transcripts into docs/quizzes/ and built into js/quiz/ (tools/build-quiz.mjs).
// This file is plain: which questions a quiz asks, how an answer scores, and what her quizzes add
// up to. Shared by the app and the prototype.
//
// A quiz is one 'quiz' record, saved as she answers (no data loss), merged item by item across
// two phones (core/merge.js):
//   { kind: 'class', course: 'esther', title: 'Esther', classes: [1],
//     started: ms, finished: 'YYYY-MM-DD' | null, score, of,
//     items: [{ id, s, q, ref, o, a, why, picked: [..] | null, score: 1 | 0.5 | 0 | null }] }
// A course quiz (Q2) is kind 'course' with the classes it asked about and part: { from, to, i, of }
// (part i of a course split into 'of' parts). A refresher review is kind 'review' with
// covers: [{ course, title, classes: [..] }] (it can mix courses) and size (10, 20 or 30).
// A quiz done on paper (Q3) has paper: { printed: 'YYYY-MM-DD' }; its answers are entered later, if at all.
// Each item is her own copy of the question, shuffled as she saw it, so an old quiz reads and
// prints exactly as she took it even if the question is fixed later.

export const QUIZ_STAGES = [
  { n: 'Remember', tint: 't-teal' },
  { n: 'Understand', tint: 't-yellow' },
  { n: 'Connect', tint: 't-purple' },
  { n: 'Think deeper', tint: 't-sun' },
];
// A knowledge check: 3 Remember, 3 Understand, 2 Connect, 2 Think deeper (Jen, Dec 12).
export const CHECK_MIX = [3, 3, 2, 2];

// Which FI class a study entry is, as { course, n } of a course with questions, or null.
// Picked from FI's list (fi.course and fi.n), or typed with the course's title and a session.
export function quizClassOf(d, index) {
  if (!d || d.kind !== 'fi') return null;
  const c = index.find((x) => x.id === d.fi?.course) || index.find((x) => x.title.toLowerCase() === String(d.course || '').trim().toLowerCase());
  const n = Number(d.fi?.course === c?.id && d.fi?.n ? d.fi.n : d.session);
  return c && c.classes.includes(n) ? { course: c.id, title: c.title, n } : null;
}
// Her finished FI classes that have questions: [{ course, title, n, done }] newest first, each once.
export function finishedClasses(entries, index) {
  const out = new Map();
  for (const e of entries) {
    if (e.data.status !== 'done') continue;
    const k = quizClassOf(e.data, index);
    if (!k) continue;
    const key = `${k.course}-${k.n}`, was = out.get(key);
    if (!was || (e.data.done || '') > was.done) out.set(key, { ...k, done: e.data.done || '' });
  }
  return [...out.values()].sort((a, b) => b.done.localeCompare(a.done) || a.course.localeCompare(b.course) || a.n - b.n);
}

const quizIsDone = (r) => !!r.data.finished;
// Her quizzes for one class, newest first.
export const classQuizzes = (quizzes, course, n) => quizzes.filter((r) => r.data.kind === 'class' && r.data.course === course && r.data.classes?.[0] === n)
  .sort((a, b) => (b.data.started || 0) - (a.data.started || 0));
// The latest finished one, how many she has finished, and her best.
export function classRecord(quizzes, course, n) {
  const done = classQuizzes(quizzes, course, n).filter(quizIsDone);
  if (!done.length) return null;
  const best = done.reduce((a, r) => (r.data.score > a.data.score ? r : a), done[0]);
  return { last: done[0], count: done.length, best };
}
export const unfinished = (quizzes) => quizzes.filter((r) => !quizIsDone(r) && r.data.items?.length).sort((a, b) => (b.data.started || 0) - (a.data.started || 0));
export const finishedQuizzes = (quizzes) => quizzes.filter(quizIsDone).sort((a, b) => b.data.finished.localeCompare(a.data.finished) || (b.data.started || 0) - (a.data.started || 0));
// Ready for you: finished classes with no finished knowledge check and none under way.
export const readyChecks = (entries, quizzes, index) => finishedClasses(entries, index)
  .filter((k) => !classQuizzes(quizzes, k.course, k.n).length);

// When she last saw each question (ms), from her quizzes. A paper quiz's questions count as seen
// once it's printed, whether or not she enters her answers (Jen, Dec 12, Q3).
export function lastSeen(quizzes) {
  const m = {};
  for (const r of quizzes) for (const it of r.data.items || []) if ((it.picked || r.data.paper) && (m[it.id] || 0) < (r.data.started || 0)) m[it.id] = r.data.started || 0;
  return m;
}
const shuffled = (list, rand) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// A question as she'll see it: choices shuffled, the right ones moved with them.
export function itemOf(q, rand = Math.random) {
  const order = shuffled(q.o.map((_, i) => i), rand);
  return { id: q.id, s: q.s, q: q.q, ref: q.ref, o: order.map((i) => q.o[i]), a: order.map((i, k) => (q.a.includes(i) ? k : -1)).filter((k) => k >= 0), why: q.why, picked: null, score: null };
}
// A knowledge check's questions: CHECK_MIX from each stage, the ones she has seen least
// recently first (never seen first of all), so a retake mostly asks new ones until she has seen
// the whole bank. A stage with too few is made up from the others. In stage order.
export function pickCheck(qs, seen = {}, rand = Math.random, mix = CHECK_MIX) {
  const by = (s) => shuffled(qs.filter((q) => q.s === s), rand).sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0));
  const out = [], left = [];
  mix.forEach((n, i) => { const all = by(i + 1); out.push(...all.slice(0, n)); left.push(...all.slice(n)); });
  const want = mix.reduce((a, b) => a + b, 0);
  out.push(...left.sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0)).slice(0, Math.max(0, want - out.length)));
  return out.sort((a, b) => a.s - b.s).map((q) => itemOf(q, rand));
}
// A new knowledge check for one class of a course's bank.
export function newCheck(bank, n, quizzes, now = Date.now(), rand = Math.random) {
  const qs = bank.classes[n]?.qs || [];
  return { kind: 'class', course: bank.id, title: bank.title, classes: [n], started: now, finished: null, score: null, of: null, items: pickCheck(qs, lastSeen(quizzes), rand) };
}

const multi = (it) => it.a.length > 1;
export const isMulti = multi;
// An answer: 1 when exactly right; ½ on a choose-all with some right and none wrong (Jen, Dec 12); else 0.
export function scoreOf(it, picked) {
  const right = picked.filter((k) => it.a.includes(k)).length, wrong = picked.length - right;
  if (right === it.a.length && !wrong) return 1;
  return multi(it) && right && !wrong ? 0.5 : 0;
}
export const total = (items) => items.reduce((a, it) => a + (it.score || 0), 0);
// Each stage's score: [{ s, got, of }] for the stages the quiz has.
export const byStage = (items) => [1, 2, 3, 4].map((s) => ({ s, got: total(items.filter((it) => it.s === s)), of: items.filter((it) => it.s === s).length })).filter((x) => x.of);
// The first question she hasn't answered (the length when she has answered them all).
export const nextIndex = (items) => { const i = items.findIndex((it) => !it.picked); return i < 0 ? items.length : i; };
// 8.5 → "8½".
export const half = (x) => `${Math.floor(x) || (x % 1 ? '' : 0)}${x % 1 ? '½' : ''}`;
// What a quiz is called: "Esther, class 1"; "Esther" or "Genesis, classes 1–10" for a course quiz;
// "Esther, Ruth (6 classes)" for a refresher review.
const span = (a, b) => (a === b ? `class ${a}` : `classes ${a}–${b}`);
export function quizName(d) {
  if (d.kind === 'course') return d.part && d.part.of > 1 ? `${d.title}, ${span(d.part.from, d.part.to)}` : d.title;
  if (d.kind === 'review') {
    const cv = d.covers || [], n = cv.reduce((a, c) => a + c.classes.length, 0);
    if (n === 1) return `${cv[0].title}, class ${cv[0].classes[0]}`;
    const names = cv.length > 3 ? `${cv.slice(0, 3).map((c) => c.title).join(', ')} and ${cv.length - 3} more` : cv.map((c) => c.title).join(', ');
    return `${names} (${n} classes)`;
  }
  return `${d.title}, class ${d.classes?.[0]}`;
}
// What kind of quiz: Knowledge check, Course quiz, Mid-course quiz, Part 1 quiz, Refresher review.
export function partName(i, of) {
  if (of <= 1) return 'Course quiz';
  if (i === of - 1) return 'End-of-course quiz';
  return of === 2 ? 'Mid-course quiz' : `Part ${i + 1} quiz`;
}
export const quizKind = (d) => (d.kind === 'course' ? partName(d.part?.i || 0, d.part?.of || 1) : d.kind === 'review' ? 'Refresher review' : 'Knowledge check');
// Which class a question came from, for a course quiz or a refresher ("class 2", "Ruth, class 1").
export function itemFrom(d, it) {
  if (d.kind !== 'course' && d.kind !== 'review') return '';
  const m = /^(.*)-(\d+)-\d+$/.exec(it.id || '');
  if (!m) return '';
  if (d.kind === 'course') return `class ${m[2]}`;
  if ((d.covers || []).reduce((a, x) => a + x.classes.length, 0) <= 1) return ''; // the quiz's name says which
  const c = (d.covers || []).find((x) => x.course === m[1]);
  return `${c ? c.title : m[1]}, class ${m[2]}`;
}

// ---------- Course quizzes and refresher reviews (Q2) ----------
// A course in parts of at most 15 classes, as even as possible, the earlier parts taking the extra
// class: 19 → 1–10, 11–19; 38 → 1–13, 14–26, 27–38 (Jen, Dec 12).
export function partsOf(total) {
  if (total <= 15) return [{ from: 1, to: total }];
  const p = Math.ceil(total / 15), base = Math.floor(total / p), extra = total % p, out = [];
  let from = 1;
  for (let i = 0; i < p; i++) { const n = base + (i < extra ? 1 : 0); out.push({ from, to: from + n - 1 }); from += n; }
  return out;
}
// 2 questions a class, never fewer than 10 (a short course is topped up).
export const courseSize = (classes) => Math.max(10, 2 * classes);
// Which class of a course with questions an entry is, whether or not that class has questions yet.
export function fiClassOf(d, index) {
  if (!d || d.kind !== 'fi') return null;
  const c = index.find((x) => x.id === d.fi?.course) || index.find((x) => x.title.toLowerCase() === String(d.course || '').trim().toLowerCase());
  const n = Number(d.fi?.course === c?.id && d.fi?.n ? d.fi.n : d.session);
  return c && n >= 1 && n <= (c.total || 0) ? { course: c.id, n } : null;
}
// The classes of each course she has finished: { course: Map(n → latest day) }.
export function watchedByCourse(entries, index) {
  const out = {};
  for (const e of entries) {
    if (e.data.status !== 'done') continue;
    const k = fiClassOf(e.data, index);
    if (!k) continue;
    const m = (out[k.course] ||= new Map()), day = e.data.done || '';
    if (!m.has(k.n) || day > m.get(k.n)) m.set(k.n, day);
  }
  return out;
}
// Every part of every course with questions: { course, title, i, of, from, to, withQs, missing,
// size, open }. A part opens once she has watched every class in it and at least 2 of them have
// questions (with only 1, it would be that class's knowledge check again). A one-class course has none.
export function courseParts(entries, index) {
  const w = watchedByCourse(entries, index), out = [];
  for (const c of index) {
    if (!(c.total >= 2)) continue;
    const parts = partsOf(c.total);
    parts.forEach((p, i) => {
      const nums = Array.from({ length: p.to - p.from + 1 }, (_, k) => p.from + k);
      const withQs = nums.filter((n) => c.classes.includes(n)), missing = nums.filter((n) => !c.classes.includes(n));
      const all = nums.every((n) => w[c.id]?.has(n));
      out.push({ course: c.id, title: c.title, i, of: parts.length, from: p.from, to: p.to, withQs, missing, size: courseSize(withQs.length), open: all && withQs.length >= 2 });
    });
  }
  return out;
}
export const partQuizzes = (quizzes, course, i) => quizzes.filter((r) => r.data.kind === 'course' && r.data.course === course && (r.data.part?.i || 0) === i)
  .sort((a, b) => (b.data.started || 0) - (a.data.started || 0));
// Ready for you: open parts she hasn't taken or started.
export const readyParts = (entries, quizzes, index) => courseParts(entries, index).filter((p) => p.open && !partQuizzes(quizzes, p.course, p.i).length);
// A part's latest finished quiz and how many she has finished.
export function partRecord(quizzes, course, i) {
  const done = partQuizzes(quizzes, course, i).filter(quizIsDone);
  return done.length ? { last: done[0], count: done.length } : null;
}

const seenFirst = (list, seen, rand) => shuffled(list, rand).sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0));
// In stage order, the classes mixed within a stage.
const inStages = (qs, rand) => shuffled(qs, rand).sort((a, b) => a.s - b.s);
// A course quiz's questions: 2 of each class's 4 representative ones (the ones she saw least
// recently first), topped up to `size` from the classes' other questions, a class at a time.
export function pickCourse(bank, classes, size, seen = {}, rand = Math.random) {
  const out = [], rest = [];
  for (const n of classes) {
    const qs = bank.classes[n]?.qs || [], reps = seenFirst(qs.filter((q) => q.rep), seen, rand);
    out.push(...reps.slice(0, 2));
    rest.push(seenFirst([...reps.slice(2), ...qs.filter((q) => !q.rep)], seen, rand));
  }
  for (let k = 0; out.length < size && rest.some((l) => l.length); k = (k + 1) % rest.length) if (rest[k].length) out.push(rest[k].shift());
  return inStages(out, rand).map((q) => itemOf(q, rand));
}
// A refresher review's questions: `size` spread evenly over the picked classes ([{ course, n }]),
// the classes she saw least recently taking any left over; in each class the representative
// questions first, then the rest, least recently seen first. More classes than questions: one each
// from the classes she saw least recently.
export function pickReview(banks, picked, size, seen = {}, rand = Math.random) {
  const lists = picked.map((p) => {
    const qs = banks[p.course]?.classes[p.n]?.qs || [];
    return { last: Math.max(0, ...qs.map((q) => seen[q.id] || 0)), qs: [...seenFirst(qs.filter((q) => q.rep), seen, rand), ...seenFirst(qs.filter((q) => !q.rep), seen, rand)] };
  }).filter((l) => l.qs.length);
  if (!lists.length) return [];
  const order = shuffled(lists, rand).sort((a, b) => a.last - b.last), base = Math.floor(size / order.length);
  const out = [];
  order.forEach((l, k) => out.push(...l.qs.splice(0, base + (k < size % order.length ? 1 : 0))));
  for (let k = 0; out.length < size && order.some((l) => l.qs.length); k = (k + 1) % order.length) if (order[k].qs.length) out.push(order[k].qs.shift());
  return inStages(out, rand).map((q) => itemOf(q, rand));
}
// A new course quiz for part i of a course's bank.
export function newCourseQuiz(bank, total, i, quizzes, now = Date.now(), rand = Math.random) {
  const parts = partsOf(total), p = parts[i];
  const classes = Object.keys(bank.classes).map(Number).filter((n) => n >= p.from && n <= p.to).sort((a, b) => a - b);
  return { kind: 'course', course: bank.id, title: bank.title, classes, part: { from: p.from, to: p.to, i, of: parts.length }, started: now, finished: null, score: null, of: null,
    items: pickCourse(bank, classes, courseSize(classes.length), lastSeen(quizzes), rand) };
}
// A new refresher review of the picked classes ([{ course, n }]) from the courses' banks.
export function newReview(banks, picked, size, quizzes, now = Date.now(), rand = Math.random) {
  const covers = [];
  for (const p of picked) {
    if (!banks[p.course]?.classes[p.n]) continue;
    let c = covers.find((x) => x.course === p.course);
    if (!c) covers.push((c = { course: p.course, title: banks[p.course].title, classes: [] }));
    if (!c.classes.includes(p.n)) c.classes.push(p.n);
  }
  covers.forEach((c) => c.classes.sort((a, b) => a - b));
  return { kind: 'review', covers, size, started: now, finished: null, score: null, of: null,
    items: pickReview(banks, covers.flatMap((c) => c.classes.map((n) => ({ course: c.course, n }))), size, lastSeen(quizzes), rand) };
}

// ---------- Printing and paper quizzes (Q3) ----------
// Which courses a quiz is about (a refresher can be about several).
export const quizCourses = (d) => (d.kind === 'review' ? (d.covers || []).map((c) => c.course) : [d.course]);
export const isPaper = (d) => !!d?.paper;
// Her finished quizzes in the chosen courses (none chosen: all) and days (either may be empty),
// newest first, as My quizzes.
export function printList(quizzes, { courses = [], from = '', to = '' } = {}) {
  return finishedQuizzes(quizzes).filter((r) => (!courses.length || quizCourses(r.data).some((c) => courses.includes(c)))
    && (!from || r.data.finished >= from) && (!to || r.data.finished <= to));
}
// The courses she has finished quizzes in: [{ id, title }] by title.
export function printCourses(quizzes) {
  const m = new Map();
  for (const r of finishedQuizzes(quizzes)) {
    if (r.data.kind === 'review') for (const c of r.data.covers || []) m.set(c.course, c.title);
    else m.set(r.data.course, r.data.title);
  }
  return [...m].map(([id, title]) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title));
}
// Each quiz over time: a line per quiz (a class's check, a course part, a refresher of the same
// classes), with times taken, the first and the latest, in the order she first took them (Jen, Dec 12).
const quizSameKey = (d) => `${d.kind}|${d.kind === 'review' ? (d.covers || []).map((c) => `${c.course}:${c.classes.join(',')}`).join(';') : `${d.course}:${d.kind === 'course' ? d.part?.i || 0 : d.classes?.[0]}`}`;
export function overTime(list) {
  const m = new Map();
  for (const r of [...list].sort((a, b) => a.data.finished.localeCompare(b.data.finished) || (a.data.started || 0) - (b.data.started || 0))) {
    const k = quizSameKey(r.data);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r);
  }
  return [...m.values()].map((g) => ({ name: quizName(g[0].data), kind: quizKind(g[0].data), times: g.length, first: g[0].data, latest: g.length > 1 ? g[g.length - 1].data : null }));
}
// A quiz to do on paper: the same questions it would ask, kept with the day it was printed.
export const newPaper = (data, day) => ({ ...data, paper: { printed: day } });
// Entering one answer from paper: picked is [] to clear it.
export function enterPick(d, i, picked) {
  return { ...d, items: d.items.map((it, k) => (k === i ? { ...it, picked: picked.length ? picked : null, score: picked.length ? scoreOf(it, picked) : null } : it)) };
}
// See my score: an unanswered one counts 0; finished on the day she did it.
export const enterDone = (d, day) => ({ ...d, finished: day, score: total(d.items), of: d.items.length });
// "A", "B, D".
export const quizLetters = (ks) => ks.map((k) => 'ABCDEFGH'[k]).join(', ');
