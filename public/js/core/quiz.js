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

// When she last saw each question (ms), from her quizzes.
export function lastSeen(quizzes) {
  const m = {};
  for (const r of quizzes) for (const it of r.data.items || []) if (it.picked && (m[it.id] || 0) < (r.data.started || 0)) m[it.id] = r.data.started || 0;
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
// "Esther, class 1".
export const quizName = (d) => `${d.title}, class ${d.classes?.[0]}`;
