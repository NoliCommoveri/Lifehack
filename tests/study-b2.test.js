// Bible study B2 (as Jen's review reworked it) and B3's verses and FI list: her plan, Next up with
// I watched it (Check it and save), merging worked out and never written, verses on the
// chapter grid, and Plan the whole course. Driven through the shared screens
// (screens/studyview.js) with records in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import * as bible from '../public/js/core/bible.js';
import { FI_COURSES } from '../public/js/core/fi.js';
import { merge3 } from '../public/js/core/merge.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');
sd.useCogwa(await import('../public/js/core/cogwa.js'));
sv.useFi({ FI_COURSES });

const T = '2026-11-30';
function makeIo({ study = [], marks = {} } = {}) {
  let n = 0;
  const io = {
    st: { sv: {}, screen: 'bible' }, study, marksM: marks, undos: [], toasts: [],
    entries: () => io.study, marks: () => io.marksM, mySpeakers: () => ({}), myCongs: () => ({}),
    async save(table, id, data) { id ||= 'new' + ++n; const e = io.study.find((x) => x.id === id); if (e) e.data = data; else io.study.push({ id, data }); return id; },
    async remove(table, id) { io.study = io.study.filter((x) => x.id !== id); },
    async saveMark(book, data) { io.marksM = { ...io.marksM, [book]: data }; },
    go(screen) { io.st.screen = screen; }, render() {}, toast(t) { io.toasts.push(t); }, undo(t, fn) { io.undos.push([t, fn]); },
    today: () => T, dayLabel: (d) => d, canEdit: () => true,
  };
  return io;
}
const tap = (io, act, d = {}) => sv.studyAct(act, d, io);
const cx = (io) => sv.studyCx(io);
const ruth = { book: 'Ruth', chapters: [1, 2, 3, 4], last: { ch: 4, date: '2026-10-20', at: 1 } };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

test('every chapter has its verse count; 31,102 verses in all', () => {
  let n = 0;
  for (const [b, c] of bible.BOOKS) for (let ch = 1; ch <= c; ch++) { assert.ok(bible.versesOf(b, ch) > 0, `${b} ${ch}`); n += bible.versesOf(b, ch); }
  assert.equal(n, 31102);
  assert.equal(bible.versesOf('Psalms', 119), 176);
  assert.equal(bible.versesOf('Exodus', 22), 31); // KJV numbering, as FI uses
});

test('a whole chapter or book means every verse; marks from before count in full', () => {
  assert.equal(sd.versesIn([{ book: 'Ruth', chapters: [1, 2, 3, 4] }], 'Ruth', 2).size, 23);
  const st = sd.studied([], { Ruth: ruth });
  assert.deepEqual(st.Ruth.chapters, [1, 2, 3, 4]);
  assert.equal(st.Ruth.parts, undefined);
});

test('verses: ranges read as Exodus 9:19–12:6; some verses half-count; two days that add up make it whole', () => {
  let ps = sd.setVerses([], 'Exodus', 9, range(19, 35));
  ps = sd.addChapters(ps, 'Exodus', [10, 11]);
  ps = sd.setVerses(ps, 'Exodus', 12, range(1, 6));
  assert.equal(sd.passagesText(ps), 'Exodus 9:19–12:6');
  assert.equal(sd.passagesText(sd.setVerses([], 'Psalms', 24, range(1, 6))), 'Psalm 24:1–6');
  assert.equal(sd.passagesText(sd.setVerses([], 'Ruth', 1, range(1, 22))), 'Ruth 1', 'every verse is the whole chapter');
  const st = sd.studied([{ id: 'a', data: { kind: 'own', status: 'done', done: T, passages: ps } }], {});
  assert.deepEqual(st.Exodus.chapters, [10, 11]);
  assert.deepEqual(st.Exodus.parts[9], range(19, 35));
  assert.equal(bible.doneIn(st, 'Exodus'), 2, 'a part-studied chapter doesn’t count until it’s full');
  const two = sd.studied([
    { id: 'a', data: { kind: 'own', status: 'done', done: '2026-11-01', passages: sd.setVerses([], 'Ruth', 1, range(1, 10)) } },
    { id: 'b', data: { kind: 'own', status: 'done', done: '2026-11-02', passages: sd.setVerses([], 'Ruth', 1, range(11, 22)) } },
  ], {});
  assert.deepEqual(two.Ruth.chapters, [1]);
});

test('two phones: verse ranges added on one and taken off on the other are both kept', () => {
  const base = { passages: [{ book: 'Exodus', chapters: [], parts: [{ ch: 9, from: 1, to: 5 }, { ch: 9, from: 10, to: 12 }] }] };
  const ours = { passages: [{ book: 'Exodus', chapters: [], parts: [{ ch: 9, from: 1, to: 5 }, { ch: 9, from: 10, to: 12 }, { ch: 9, from: 20, to: 20 }] }] };
  const theirs = { passages: [{ book: 'Exodus', chapters: [], parts: [{ ch: 9, from: 1, to: 5 }] }] };
  assert.deepEqual(merge3(base, ours, theirs).passages[0].parts, [{ ch: 9, from: 1, to: 5 }, { ch: 9, from: 20, to: 20 }]);
});

test('the book page: tapping a chapter marks it and opens its verses under it, all highlighted; a verse taps off and back', async () => {
  const io = makeIo();
  io.st.sv.book = 'Ruth';
  await tap(io, 'bibleCh', { c: '2' });
  assert.equal(io.st.sv.openCh, 2);
  let h = sv.booksHtml(io.st.sv, cx(io));
  assert.match(h, /data-act="bibleCh" data-c="2" aria-pressed="true" aria-expanded="true"[^>]*>2<\/button><div class="vpanel"[\s\S]*Ruth 2<\/strong> · all 23 verses/);
  assert.equal((h.match(/data-act="bibleV"[^>]*aria-pressed="true"/g) || []).length, 23);
  await tap(io, 'bibleV', { c: '2', v: '5' });
  const st = sd.studied(io.study, {});
  assert.deepEqual(st.Ruth.parts[2], [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
  h = sv.booksHtml(io.st.sv, cx(io));
  assert.match(h, /class="chip part open" data-act="bibleCh" data-c="2" aria-pressed="mixed"/);
  assert.match(h, /22 of 23 verses/);
  await tap(io, 'bibleV', { c: '2', v: '5' });
  assert.deepEqual(sd.studied(io.study, {}).Ruth.chapters, [2]);
  // Tapping it again closes its verses; nothing is unmarked by accident.
  await tap(io, 'bibleCh', { c: '2' });
  assert.equal(io.st.sv.openCh, null);
  assert.deepEqual(sd.studied(io.study, {}).Ruth.chapters, [2]);
  await tap(io, 'bibleChOff', { c: '2' });
  assert.equal(sd.studied(io.study, {}).Ruth, undefined);
});

test('a verse taken off a chapter marked before keeps the rest, on the day it was marked', async () => {
  const io = makeIo({ marks: { Ruth: { ...ruth } } });
  io.st.sv.book = 'Ruth';
  await tap(io, 'bibleCh', { c: '1' });
  assert.equal(io.st.sv.openCh, 1, 'a marked chapter just opens');
  await tap(io, 'bibleV', { c: '1', v: '22' });
  assert.deepEqual(io.marksM.Ruth.chapters, [2, 3, 4], 'emptied of that chapter, never deleted');
  const q = io.study.find((e) => e.data.quick);
  assert.equal(q.data.done, '2026-10-20');
  assert.deepEqual(sd.studied(io.study, io.marksM).Ruth.parts[1], range(1, 21));
  await io.undos.at(-1)[1]();
  assert.deepEqual(io.marksM.Ruth.chapters, [1, 2, 3, 4]);
  assert.ok(!io.study.some((e) => e.data.quick));
});

test('a verse a sermon covers is asked about first', async () => {
  const io = makeIo({ study: [{ id: 's1', data: { kind: 'sermon', status: 'done', title: 'Ruth', done: T, passages: [{ book: 'Ruth', chapters: [1] }] } }] });
  io.st.sv.book = 'Ruth';
  await tap(io, 'bibleCh', { c: '1' });
  await tap(io, 'bibleV', { c: '1', v: '3' });
  assert.match(sv.booksHtml(io.st.sv, cx(io)), /Ruth 1:3 is part of[\s\S]*Take Ruth 1:3 off it[\s\S]*No thanks/);
  await tap(io, 'sAskTake');
  assert.equal(sd.passagesText(io.study[0].data.passages), 'Ruth 1:1–2, 1:4–22');
});

test('the picker: a chapter is added whole with its verses open; tapping verses makes it part', async () => {
  const io = makeIo();
  await tap(io, 'sNew', { k: 'sermon' });
  await tap(io, 'sPickOpen');
  await tap(io, 'sPickBook', { b: 'Exodus' });
  await tap(io, 'sPickCh', { c: '9' });
  assert.match(sv.pickHtml(io.st.sForm), /aria-expanded="true"[^>]*>9<\/button><div class="vpanel"/);
  for (let x = 1; x <= 18; x++) await tap(io, 'sPickV', { c: '9', v: String(x) });
  await tap(io, 'sPickCh', { c: '10' });
  assert.equal(sd.passagesText(io.st.sForm.passages), 'Exodus 9:19–10:29');
});

test('My plan: plan two, the first is Next up inside the Log card; ↑ ↓ write only the one moved', async () => {
  const io = makeIo();
  assert.match(sv.bibleHtml(io.st.sv, cx(io)), /data-go="studyPlan"[\s\S]*My plan[\s\S]*Sermons and classes to watch/);
  await tap(io, 'sPlanNew');
  assert.doesNotMatch(sv.studyFormHtml(io.st.sForm, cx(io)), /Watched on/);
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /Save to my plan[\s\S]*Start sermon/);
  Object.assign(io.st.sForm, { title: 'The Book of Ruth', passages: [{ book: 'Ruth', chapters: [1, 2, 3, 4] }] });
  await tap(io, 'sSave');
  await tap(io, 'sPlanNew');
  Object.assign(io.st.sForm, { kind: 'fi', course: 'Fundamentals of Belief', session: '4' });
  await tap(io, 'sSave');
  const page = sv.bibleHtml(io.st.sv, cx(io));
  assert.match(page, /Log today’s study[\s\S]*Next up[\s\S]*“The Book of Ruth” · Sermon[\s\S]*Start sermon[\s\S]*Log FI class or sermon/);
  assert.equal((page.match(/class="card/g) || []).length, 1, 'no new card');
  assert.match(page, /My plan<\/span><span class="small">2 planned/);
  assert.match(sv.bibleBarHtml(cx(io)), /Next up: <strong>The Book of Ruth<\/strong> \(sermon\)/);
  const [a, b] = sd.plannedEntries(io.study);
  const before = JSON.stringify(b.data);
  await tap(io, 'sUp', { id: b.id });
  assert.equal(JSON.stringify(io.study.find((e) => e.id === b.id).data), before.replace(/"order":2/, `"order":${io.study.find((e) => e.id === b.id).data.order}`));
  assert.equal(io.study.find((e) => e.id === a.id).data.order, 1, 'the other one isn’t written');
  assert.equal(sd.plannedEntries(io.study)[0].id, b.id);
});

test('I watched it opens Check it and save with When? on today; saving marks its chapters; Undo', async () => {
  const io = makeIo({ study: [{ id: 'p1', data: { kind: 'fi', status: 'planned', order: 1, course: 'Exodus', session: 5, speaker: null, passages: [], at: 1 } }] });
  await tap(io, 'sWatch', { id: 'p1' });
  const h = sv.studyFormHtml(io.st.sForm, cx(io));
  assert.match(h, /Check it and save[\s\S]*No instructor yet\. No verses yet\. You can add it, or save without it\.[\s\S]*When\?[\s\S]*value="2026-11-30" max="2026-11-30"[\s\S]*Save as watched/);
  io.st.sForm.done = '2026-11-24';
  io.st.sForm.passages = sd.setVerses([], 'Exodus', 9, range(19, 35));
  await tap(io, 'sSave');
  const e = io.study[0];
  assert.equal(e.data.status, 'done'); assert.equal(e.data.done, '2026-11-24'); assert.equal(e.data.order, undefined);
  assert.equal(io.undos.at(-1)[0], 'Watched: Exodus, session 5.');
  await io.undos.at(-1)[1]();
  assert.equal(io.study[0].data.status, 'planned');
});

test('merging is worked out, never written: a sermon shows the chapters, Earlier study and taps don’t, and nothing moves', async () => {
  const quick = { id: 'q1', data: { kind: 'own', status: 'done', quick: true, topic: '', note: '', done: '2026-11-20', passages: [{ book: 'Psalms', chapters: [23] }], at: 1 } };
  const io = makeIo({ study: [quick], marks: { Ruth: { ...ruth } } });
  await tap(io, 'sNew', { k: 'sermon' });
  Object.assign(io.st.sForm, { status: 'done', done: T, title: 'Shepherds', passages: [{ book: 'Psalms', chapters: [23] }, { book: 'Ruth', chapters: [1, 2] }] });
  await tap(io, 'sSave');
  assert.deepEqual(io.study.find((e) => e.id === 'q1').data.passages, [{ book: 'Psalms', chapters: [23] }], 'nothing written to the taps');
  assert.deepEqual(io.marksM.Ruth.chapters, [1, 2, 3, 4], 'nothing written to Earlier study');
  const shown = sd.shownEntries(io.study, io.marksM);
  assert.ok(!shown.some((e) => e.id === 'q1'), 'the tap entry has nothing left to show');
  assert.deepEqual(shown.find((e) => e.earlier).data.passages, [{ book: 'Ruth', chapters: [3, 4] }]);
  // Removing the sermon shows them back where they were.
  const s = io.study.find((e) => e.data.title === 'Shepherds');
  await tap(io, 'sOpen', { id: s.id });
  await tap(io, 'sRemove');
  const back = sd.shownEntries(io.study, io.marksM);
  assert.ok(back.some((e) => e.id === 'q1'));
  assert.deepEqual(back.find((e) => e.earlier).data.passages, [{ book: 'Ruth', chapters: [1, 2, 3, 4] }]);
});

test('Move back to my plan keeps everything but Watched on and goes first', async () => {
  const io = makeIo({ study: [{ id: 'p2', data: { kind: 'fi', status: 'planned', order: 1, course: 'Later', passages: [], at: 1 } }, { id: 'd1', data: { kind: 'sermon', status: 'done', title: 'Ruth', done: T, note: 'good', passages: [{ book: 'Ruth', chapters: [1] }], at: 2 } }] });
  await tap(io, 'sOpen', { id: 'd1' });
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /Move back to my plan/);
  await tap(io, 'sToPlan');
  assert.equal(io.st.screen, 'studyPlan');
  assert.deepEqual(sd.plannedEntries(io.study).map((x) => x.id), ['d1', 'p2']);
  assert.equal(io.study.find((e) => e.id === 'd1').data.note, 'good');
});

test('FI’s list: every class read with its verses; a class fills in the form', async () => {
  assert.equal(FI_COURSES.length, 26);
  assert.equal(FI_COURSES.reduce((a, c) => a + c.classes.length, 0), 375);
  const ex = FI_COURSES.find((c) => c.id === 'exodus');
  assert.equal(sd.passagesText(ex.classes[4].passages), 'Exodus 9:19–12:6');
  assert.equal(sd.speakerName(ex.instructor), 'Dr. Ralph Levy');
  const io = makeIo();
  await tap(io, 'sNew', { k: 'fi' });
  assert.match(sv.studyFormHtml(io.st.sForm, cx(io)), /Pick from FI’s list/);
  await tap(io, 'fiOpen', { from: 'form' });
  assert.equal(io.st.screen, 'studyFi');
  assert.match(sv.fiListHtml(io.st.fiv, cx(io)), /Exodus<div class="muted small"[^>]*>Dr\. Ralph Levy · 0 of 19 watched/);
  await tap(io, 'fiCourse', { id: 'exodus' });
  await tap(io, 'fiPick', { n: '5' });
  const f = io.st.sForm;
  assert.equal(io.st.screen, 'studyEdit');
  assert.deepEqual([f.course, f.session, f.sessions, f.speaker.last], ['Exodus', '5', '19', 'Levy']);
  assert.match(sv.studyFormHtml(f, cx(io)), /Filled in from FI’s list\. Check it and change anything/);
  await tap(io, 'sSave');
  assert.deepEqual(io.study[0].data.fi, { course: 'exodus', n: 5, v: 'Exodus 9:19–12:6' });
  io.st.fiv.course = 'exodus';
  assert.match(sv.fiCourseHtml(io.st.fiv, cx(io)), /Class 5 <span class="ok small">Started</);
});

test('Plan the whole course: every class she hasn’t watched goes into My plan, first to last; one Undo', async () => {
  const io = makeIo({ study: [{ id: 'w', data: { kind: 'fi', status: 'done', course: 'Ruth', session: 2, fi: { course: 'ruth', n: 2 }, done: T, passages: [] } }] });
  await tap(io, 'fiOpen', { from: 'plan' });
  await tap(io, 'fiCourse', { id: 'ruth' });
  assert.match(sv.fiCourseHtml(io.st.fiv, cx(io)), /Plan the whole course[\s\S]*Puts the 2 classes you haven’t watched, started or planned into My plan, first to last/);
  await tap(io, 'fiPlanAll', { id: 'ruth' });
  assert.equal(io.st.screen, 'studyPlan');
  assert.deepEqual(sd.plannedEntries(io.study).map((e) => [e.data.course, e.data.session, sd.speakerName(e.data.speaker)]), [['Ruth', 1, 'Dr. Ralph Levy'], ['Ruth', 3, 'Dr. Ralph Levy']]);
  assert.match(sv.bibleBarHtml(cx(io)), /Next up: <strong>Ruth, session 1 of 3<\/strong> \(FI class\)/);
  // Planning it again adds nothing twice.
  assert.doesNotMatch(sv.fiCourseHtml(io.st.fiv, cx(io)), /Plan the whole course/);
  await io.undos.at(-1)[1]();
  assert.equal(sd.plannedEntries(io.study).length, 0);
});

test('My study and FI classes find entries by title, speaker, congregation, book or note', () => {
  const e = { id: 'a', data: { kind: 'sermon', status: 'done', title: 'Songs of Ascent', speaker: { title: 'Mr.', first: 'Chad', last: 'Messerly' }, cong: { city: 'Akron-Canton', state: 'OH', country: 'US' }, passages: [{ book: 'Psalms', chapters: [120] }], note: 'Journey to Jerusalem', done: T } };
  for (const q of ['songs', 'messerly', 'chad', 'akron', 'ohio', 'psalm', 'jerusalem', 'sermon']) assert.ok(sd.matchEntry(e, q), q);
  assert.ok(!sd.matchEntry(e, 'ruth'));
  const io = makeIo({ study: [e, { id: 'b', data: { kind: 'fi', status: 'done', course: 'Romans', session: 1, passages: [], done: T } }] });
  assert.match(sv.studyFoundHtml({ q_fi: 'rom', kind: 'fi' }, cx(io)), /Romans/);
  assert.match(sv.studyFoundHtml({ q_fi: 'zzz', kind: 'fi' }, cx(io)), /None found/);
});

test('a whole course on My plan folds into one strip that opens to its sessions', async () => {
  const io = makeIo();
  await tap(io, 'fiOpen', { from: 'plan' });
  await tap(io, 'fiCourse', { id: 'exodus' });
  await tap(io, 'fiPlanAll', { id: 'exodus' });
  let h = sv.planHtml(io.st.sv, cx(io));
  assert.match(h, /Next up: session 1[\s\S]*Exodus[\s\S]*19 classes planned · sessions 1 to 19 · Dr\. Ralph Levy/);
  assert.doesNotMatch(h, /data-act="sUp"/);
  await tap(io, 'planGroup', { id: sd.plannedEntries(io.study)[0].id });
  h = sv.planHtml(io.st.sv, cx(io));
  assert.equal((h.match(/data-act="sUp"/g) || []).length, 19);
});

test('Log whole course completed: asks about days; No logs them as today, Yes takes a day for each; planned ones move off the plan; one Undo', async () => {
  const io = makeIo({ study: [
    { id: 'w', data: { kind: 'fi', status: 'done', course: 'Ruth', session: 2, fi: { course: 'ruth', n: 2 }, done: '2026-11-01', passages: [] } },
    { id: 'p', data: { kind: 'fi', status: 'planned', course: 'Ruth', session: 3, fi: { course: 'ruth', n: 3 }, done: null, order: 1, passages: [] } },
  ] });
  await tap(io, 'fiOpen', { from: 'list' });
  await tap(io, 'fiCourse', { id: 'ruth' });
  assert.match(sv.fiCourseHtml(io.st.fiv, cx(io)), /Log whole course completed[\s\S]*Marks the 2 classes you haven’t logged yet as watched/);
  await tap(io, 'fiLogAll', { id: 'ruth' });
  assert.match(sv.fiCourseHtml(io.st.fiv, cx(io)), /Would you like to put in the day you finished each class\?[\s\S]*Yes, add the days[\s\S]*No, log them all as today/);
  await tap(io, 'fiLogDays');
  const h = sv.fiCourseHtml(io.st.fiv, cx(io));
  assert.match(h, /data-fiday="1"[\s\S]*data-fiday="3"/);
  assert.doesNotMatch(h, /data-fiday="2"/);
  io.st.fiv.logDays[1] = '2026-10-05';
  await tap(io, 'fiLogSave');
  const done = io.study.filter((e) => e.data.status === 'done').map((e) => [e.data.session, e.data.done]).sort();
  assert.deepEqual(done, [[1, '2026-10-05'], [2, '2026-11-01'], [3, T]]);
  assert.equal(io.study.length, 3, 'the planned class is marked, not added twice');
  assert.equal(sd.plannedEntries(io.study).length, 0);
  assert.doesNotMatch(sv.fiCourseHtml(io.st.fiv, cx(io)), /Log whole course completed/);
  await io.undos.at(-1)[1]();
  assert.equal(io.study.length, 2);
  assert.equal(sd.plannedEntries(io.study).length, 1);
  // No: every class as today.
  await tap(io, 'fiLogAll', { id: 'ruth' });
  await tap(io, 'fiLogSave');
  assert.deepEqual(io.study.filter((e) => e.data.session !== 2).map((e) => e.data.done), [T, T]);
});

test('Progress: each part of the Bible opens to its books, each with a bar; a book opens and Back says Progress (Jen, Dec 1)', async () => {
  const io = makeIo({ marks: { Ruth: { ...ruth } } });
  io.st.screen = 'bibleProgress';
  let h = sv.progressHtml(cx(io), io.st.sv);
  assert.match(h, /<button data-act="progPart" data-s="history">History<span class="small">4 of 249 ch\.<\/span>/);
  await tap(io, 'progPart', { s: 'history' });
  h = sv.progressHtml(cx(io), io.st.sv);
  assert.match(h, /data-act="progPart" data-s="">‹ All parts<\/button>[\s\S]*<p class="label">History<\/p><div class="kv"><span>Chapters studied<\/span><strong>4 of 249<\/strong>/);
  assert.match(h, /data-act="bibleBook" data-b="Joshua">[\s\S]*data-act="bibleBook" data-b="Ruth"><span class="what">Ruth<div class="muted small" style="font-weight:400">4 of 4 ch\.<\/div><div class="progress" style="margin-top:0.3rem"><span style="width:100(\.0)?%">/);
  assert.equal((h.match(/data-act="bibleBook"/g) || []).length, 12, 'Joshua to Esther');
  await tap(io, 'bibleBook', { b: 'Ruth' });
  assert.equal(io.st.screen, 'bibleBook');
  assert.match(sv.booksHtml(io.st.sv, cx(io)), /‹ Progress<\/button/);
  await tap(io, 'bibleBook', { b: '' });
  assert.equal(io.st.screen, 'bibleProgress', 'back to the part she was looking at');
  assert.equal(io.st.sv.progPart, 'history');
});
