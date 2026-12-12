// Builds the knowledge-check question banks (Bible study part 2, session Q1) from
// docs/quizzes/<course>.md, the files Claude writes from the class transcripts Jen sends and Jen
// can read on GitHub. Run: node tools/build-quiz.mjs
// Writes public/js/quiz/<course>.js (one per course, loaded only when a quiz opens) and
// public/js/quiz/index.js (which classes have questions and each course's size, small, loaded with the app).
// tests/quiz.test.js fails if a bank is out of date or breaks a rule below.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FI_COURSES } from '../public/js/core/fi.js';

const DOCS = fileURLToPath(new URL('../docs/quizzes/', import.meta.url));
const OUT = fileURLToPath(new URL('../public/js/quiz/', import.meta.url));

// One course's file → { id, title, classes: { n: { title, qs: [...] } } }. Throws on any rule broken.
export function parseCourse(id, text) {
  const fail = (m) => { throw new Error(`docs/quizzes/${id}.md: ${m}`); };
  const title = /^# (.+?)(?::|$)/m.exec(text)?.[1]?.trim() || fail('no title line');
  const course = { id, title, classes: {} };
  let cls = null, q = null;
  const seen = new Set();
  const finish = () => {
    if (!q) return;
    if (!q.q) fail(`${q.id} has no question`);
    if (q.o.length < 3) fail(`${q.id} needs at least 3 choices`);
    if (!q.a.length) fail(`${q.id} has no right choice marked [x]`);
    if (q.a.length === q.o.length) fail(`${q.id} has every choice right`);
    if (!q.why) fail(`${q.id} has no Why line`);
    if (!q.ref) fail(`${q.id} has no Ref line`);
    if (/\b(all|none) of the above\b/i.test(q.o.join(' '))) fail(`${q.id}: no "all of the above" (choices are shuffled)`);
    cls.qs.push(q); q = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    let m;
    if ((m = /^## Class (\d+)\s*·?\s*(.*)$/.exec(line))) {
      finish();
      const n = Number(m[1]);
      if (course.classes[n]) fail(`class ${n} twice`);
      cls = course.classes[n] = { title: m[2].trim(), qs: [] };
    } else if (cls && !q && (m = /^Length:\s*(.*)$/.exec(line))) {
      // The video's total time, from the transcript's last timestamp (L1, Jen, Dec 12).
      const t = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(m[1].trim());
      if (!t || Number(t[3]) > 59 || (t[1] && Number(t[2]) > 59)) fail(`class ${Object.entries(course.classes).find(([, c]) => c === cls)[0]}'s Length should look like 1:00:44 or 50:27`);
      cls.secs = (Number(t[1] || 0) * 60 + Number(t[2])) * 60 + Number(t[3]);
    } else if ((m = /^### (\S+)\s*·\s*Stage ([1-4])(\s*·\s*rep)?\s*$/.exec(line))) {
      finish();
      if (!cls) fail(`${m[1]} is before any "## Class" line`);
      const n = Number(Object.entries(course.classes).find(([, c]) => c === cls)[0]);
      if (!m[1].startsWith(`${id}-${n}-`)) fail(`${m[1]} should start with ${id}-${n}-`);
      if (seen.has(m[1])) fail(`${m[1]} twice`);
      seen.add(m[1]);
      q = { id: m[1], s: Number(m[2]), q: '', ref: '', o: [], a: [], why: '', ...(m[3] ? { rep: true } : {}) };
    } else if (q && line.startsWith('Ref:')) q.ref = line.slice(4).trim();
    else if (q && line.startsWith('Why:')) q.why = line.slice(4).trim();
    else if (q && (m = /^- (\[x\] )?(.+)$/.exec(line))) { if (m[1]) q.a.push(q.o.length); q.o.push(m[2].trim()); }
    else if (q && line && !q.o.length && !q.ref) q.q = (q.q ? q.q + ' ' : '') + line;
    else if (q && line) fail(`${q.id}: didn't understand "${line}"`);
  }
  finish();
  for (const [n, c] of Object.entries(course.classes)) {
    // Every class's video length comes from its transcript (Jen, Dec 12: "from now on").
    if (!c.secs) fail(`class ${n} has no "Length:" line (the video's total time, from the transcript's last timestamp)`);
    const reps = c.qs.filter((x) => x.rep);
    if (reps.length !== 4) fail(`class ${n} needs exactly 4 rep questions (has ${reps.length})`);
    if (!reps.some((x) => x.s <= 2) || !reps.some((x) => x.s >= 3)) fail(`class ${n}'s rep questions need one from stages 1–2 and one from 3–4`);
    for (const s of [1, 2, 3, 4]) if (c.qs.filter((x) => x.s === s).length < 2) fail(`class ${n} needs at least 2 questions in stage ${s}`);
  }
  return course;
}

const varName = (id) => 'QUIZ_' + id.toUpperCase().replace(/[^A-Z0-9]/g, '_');
const head = (what) => `// ${what}, built by tools/build-quiz.mjs from docs/quizzes/. Don't edit by hand: change the doc and rebuild.\n`;

// The bank itself doesn't carry the lengths (they're in the index, which ships with the app).
const bankOf = (c) => ({ ...c, classes: Object.fromEntries(Object.entries(c.classes).map(([n, { secs, ...k }]) => [n, k])) });

// Every file the tool writes, as { path: text }.
export function built() {
  const out = {}, index = [];
  for (const f of readdirSync(DOCS).filter((x) => x.endsWith('.md')).sort()) {
    const id = f.slice(0, -3), c = parseCourse(id, readFileSync(DOCS + f, 'utf8'));
    out[`${id}.js`] = head(`${c.title}: the knowledge-check questions`) + `export const ${varName(id)} = ${JSON.stringify(bankOf(c))};\n`;
    // total: the course's number of classes on FI's list, so course quizzes can be split into parts (Q2).
    const fi = FI_COURSES.find((x) => x.id === id);
    if (!fi) throw new Error(`docs/quizzes/${f}: "${id}" isn't a course on FI's list (core/fi.js)`);
    for (const n of Object.keys(c.classes).map(Number)) if (!fi.classes.some((k) => k.n === n)) throw new Error(`docs/quizzes/${f}: ${c.title} has no class ${n} on FI's list`);
    // len: each class's video length in minutes (L1), filled in when she starts it.
    const ns = Object.keys(c.classes).map(Number).sort((a, b) => a - b);
    index.push({ id, title: c.title, total: fi.classes.length, classes: ns, len: Object.fromEntries(ns.map((n) => [n, Math.round(c.classes[n].secs / 60)])) });
  }
  out['index.js'] = head('Which FI classes have knowledge-check questions') + `export const QUIZ_INDEX = ${JSON.stringify(index)};\n`;
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  mkdirSync(OUT, { recursive: true });
  for (const [f, text] of Object.entries(built())) writeFileSync(OUT + f, text);
  console.log('built', Object.keys(built()).map((f) => 'public/js/quiz/' + f).join(', '));
}
