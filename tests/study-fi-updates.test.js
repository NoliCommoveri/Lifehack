// Bible study, the last of B3: "FI's list now says …" with Use these verses and Keep mine, once,
// when a rebuilt FI list has different verses for a class she picked from it; and "Next: class 6"
// under each course on the FI classes page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import { FI_COURSES } from '../public/js/core/fi.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');
sd.useCogwa(await import('../public/js/core/cogwa.js'));
sv.useFi({ FI_COURSES });

const T = '2026-11-30';
const exodus = FI_COURSES.find((c) => c.id === 'exodus');
const levy = exodus.instructor;
// Class 5 picked when FI's list said 9:19–12:5; the list now says 9:19–12:6.
const class5 = () => ({ id: 'e5', data: { kind: 'fi', status: 'done', course: 'Exodus', session: 5, sessions: 19, speaker: levy, cong: null, done: '2026-11-26', note: '', passages: [{ book: 'Exodus', chapters: [10, 11], parts: [{ ch: 9, from: 19, to: 35 }, { ch: 12, from: 1, to: 5 }] }], fi: { course: 'exodus', n: 5, v: 'Exodus 9:19–12:5' } } });
function makeIo(study, screen = 'studyFiCourse') {
  const io = {
    st: { sv: {}, screen, fiv: { course: 'exodus', from: 'list' } }, study, undos: [],
    entries: () => io.study, marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}),
    async save(table, id, data) { const e = io.study.find((x) => x.id === id); if (e) e.data = data; else io.study.push({ id, data }); return id; },
    async remove() {}, async saveMark() {},
    go(s) { io.st.screen = s; }, render() {}, toast() {}, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const fiK = (n) => exodus.classes.find((k) => k.n === n);

test('asked only when FI’s list changed, not when she changed her own verses', () => {
  assert.equal(sd.passagesText(fiK(5).passages), 'Exodus 9:19–12:6');
  assert.equal(sd.fiChanged(class5().data, fiK(5).passages), 'Exodus 9:19–12:6');
  // She trimmed the verses herself; FI's list is as it was when she picked it: never asked.
  const mine = { ...class5().data, fi: { course: 'exodus', n: 5, v: 'Exodus 9:19–12:6' } };
  assert.equal(sd.fiChanged(mine, fiK(5).passages), null);
  // Already the same, typed in (no link to FI's list), or kept: never asked.
  assert.equal(sd.fiChanged({ ...class5().data, passages: fiK(5).passages }, fiK(5).passages), null);
  assert.equal(sd.fiChanged({ ...class5().data, fi: undefined }, fiK(5).passages), null);
  assert.equal(sd.fiChanged({ ...class5().data, fi: { ...class5().data.fi, kept: 'Exodus 9:19–12:6' } }, fiK(5).passages), null);
  // Kept an older version, and FI's list changed again: asked again.
  assert.equal(sd.fiChanged({ ...class5().data, fi: { ...class5().data.fi, kept: 'Exodus 9:19–12:4' } }, fiK(5).passages), 'Exodus 9:19–12:6');
});

test('a class picked from FI’s list remembers its verses, through Save and Change', () => {
  const f = { ...sv.newForm('fi', T) };
  const io = makeIo([]);
  io.st.sForm = f;
  io.st.fiv.from = 'form';
  return sv.studyAct('fiPick', { n: '5' }, io).then(() => {
    assert.equal(io.st.sForm.fi.v, 'Exodus 9:19–12:6');
    const r = sd.cleanEntry(io.st.sForm, T);
    assert.deepEqual(r.entry.fi, { course: 'exodus', n: 5, v: 'Exodus 9:19–12:6' });
    const again = sd.cleanEntry(sv.formFromEntry({ id: 'x', data: { ...r.entry, fi: { ...r.entry.fi, kept: 'Exodus 1' } } }), T);
    assert.equal(again.entry.fi.kept, 'Exodus 1');
  });
});

test('the course page offers Use these verses and Keep mine under that class', async () => {
  const io = makeIo([class5()]);
  let html = sv.fiCourseHtml(io.st.fiv, sv.studyCx(io));
  assert.match(html, /FI’s list now says <strong>Exodus 9:19–12:6<\/strong> for this class\. Yours says Exodus 9:19–12:5\./);
  assert.match(html, /data-act="fiUse" data-id="e5"/);
  assert.equal((html.match(/data-act="fiKeep"/g) || []).length, 1);
  // A helper who's only looking isn't asked.
  assert.doesNotMatch(sv.fiCourseHtml(io.st.fiv, { ...sv.studyCx(io), canEdit: false }), /fiUse/);
  // Use these verses: her class takes FI's verses, with Undo.
  await sv.studyAct('fiUse', { id: 'e5' }, io);
  assert.equal(sd.passagesText(io.study[0].data.passages), 'Exodus 9:19–12:6');
  assert.equal(io.study[0].data.fi.v, 'Exodus 9:19–12:6');
  assert.doesNotMatch(sv.fiCourseHtml(io.st.fiv, sv.studyCx(io)), /FI’s list now says/);
  assert.match(io.undos[0][0], /Class 5 now has Exodus 9:19–12:6/);
  await io.undos[0][1]();
  assert.equal(sd.passagesText(io.study[0].data.passages), 'Exodus 9:19–12:5');
  // Keep mine: her verses stay, and it isn't asked again.
  await sv.studyAct('fiKeep', { id: 'e5' }, io);
  assert.equal(sd.passagesText(io.study[0].data.passages), 'Exodus 9:19–12:5');
  assert.doesNotMatch(sv.fiCourseHtml(io.st.fiv, sv.studyCx(io)), /FI’s list now says/);
  assert.ok(sv.studyEditTaps.includes('fiUse') && sv.studyEditTaps.includes('fiKeep'));
});

test('Next: class 6 under a course on FI classes opens the course, and back goes to FI classes', async () => {
  const c4 = { id: 'e4', data: { ...class5().data, session: 4, passages: fiK(4).passages, fi: { course: 'exodus', n: 4, v: 'Exodus 7:1–9:18' } } };
  const io = makeIo([c4, class5()], 'studyClasses');
  const html = sv.studyListHtml({ kind: 'fi' }, sv.studyCx(io));
  assert.match(html, /data-act="fiNext" data-id="exodus">Next: class 1 /); // class 1 isn't watched yet
  io.study.push(...[1, 2, 3].map((n) => ({ id: 'w' + n, data: { ...class5().data, session: n, passages: fiK(n).passages, fi: { course: 'exodus', n } } })));
  assert.match(sv.studyListHtml({ kind: 'fi' }, sv.studyCx(io)), /Next: class 6 /);
  // A course typed in by its title (no link) finds FI's course too.
  const typed = makeIo([{ id: 't1', data: { kind: 'fi', status: 'done', course: 'Exodus', session: 1, speaker: levy, done: T, passages: [], note: '' } }], 'studyClasses');
  assert.match(sv.studyListHtml({ kind: 'fi' }, sv.studyCx(typed)), /Next: class 2 /);
  // Not one of FI's courses: no button.
  const other = makeIo([{ id: 'o1', data: { kind: 'fi', status: 'done', course: 'Fundamentals of Belief', session: 3, speaker: levy, done: T, passages: [], note: '' } }], 'studyClasses');
  assert.doesNotMatch(sv.studyListHtml({ kind: 'fi' }, sv.studyCx(other)), /fiNext/);
  await sv.studyAct('fiNext', { id: 'exodus' }, io);
  assert.equal(io.st.screen, 'studyFiCourse');
  assert.equal(io.st.fiv.back, 'studyClasses');
  await sv.studyAct('fiCourse', { id: 'exodus' }, io);
  assert.equal(io.st.fiv.back, null);
});
