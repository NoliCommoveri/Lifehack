// Bible study B5: the printed booklet. Completed, Planned or Both, with optional days; laid out
// by the parts of the Bible, a square per chapter, the entries under each book, and a last page
// of FI classes and speakers. Worked out from her records, never written.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';

globalThis.document ||= { getElementById: () => null };
const sv = await import('../public/js/screens/studyview.js');

const T = '2026-11-30';
const spk = { id: 'x-jon-smith', title: 'Mr.', first: 'Jon', last: 'Smith' };
const fij = { id: 'fi-david-johnson', title: 'Mr.', first: 'David', last: 'Johnson' };
const akron = { id: 'akron-oh', city: 'Akron', state: 'OH', country: 'US' };
const dayton = { id: 'dayton-oh', city: 'Dayton', state: 'OH', country: 'US' };
const tampa = { id: 'tampa-fl', city: 'Tampa', state: 'FL', country: 'US' };
const E = (id, data) => ({ id, data: { status: 'done', note: '', ...data } });
const records = () => [
  E('s1', { kind: 'sermon', title: 'The Book of Ruth', speaker: spk, cong: akron, given: '2026-03-12', done: '2026-11-30', passages: [{ book: 'Ruth', chapters: [1, 2, 3, 4] }], note: 'Loyalty' }),
  E('s2', { kind: 'sermon', title: 'Sermon on the Mount', speaker: spk, cong: dayton, done: '2026-10-02', passages: [{ book: 'Matthew', chapters: [5, 6, 7] }] }),
  E('s3', { kind: 'sermon', title: 'No chapters', speaker: { id: 'x-amy', title: 'Mrs.', first: 'Amy', last: 'Lee' }, cong: tampa, done: '2026-09-01', passages: [] }),
  E('f1', { kind: 'fi', course: 'Exodus', session: 5, sessions: 19, speaker: fij, done: '2026-11-20', passages: [{ book: 'Exodus', chapters: [10, 11], parts: [{ ch: 9, from: 19, to: 35 }, { ch: 12, from: 1, to: 6 }] }] }),
  E('f2', { kind: 'fi', course: 'Exodus', session: 4, sessions: 19, speaker: fij, done: '2026-11-10', passages: [{ book: 'Exodus', chapters: [7, 8] }] }),
  E('p1', { kind: 'fi', status: 'planned', order: 1, course: 'Exodus', session: 6, sessions: 19, speaker: fij, done: null, passages: [{ book: 'Exodus', chapters: [13, 14] }] }),
  E('p2', { kind: 'sermon', status: 'planned', order: 2, title: 'Jonah', done: null, passages: [{ book: 'Jonah', chapters: [1, 2, 3, 4] }] }),
];
const marks = { Genesis: { book: 'Genesis', chapters: [1, 2], last: { ch: 2, date: '2026-01-05', at: 1 } } };

test('Completed: what she studied, with Earlier study, the totals and the squares', () => {
  const b = sd.booklet(records(), marks, { what: 'done' });
  assert.deepEqual(Object.keys(b.books), ['Genesis', 'Exodus', 'Ruth', 'Matthew']);
  assert.equal(b.totals.chapters, 2 + 4 + 4 + 3); // Genesis 1–2, Exodus 7, 8, 10, 11, Ruth, Matthew 5–7
  assert.equal(b.totals.books, 1); // Ruth
  assert.equal(b.totals.sermons, 3);
  assert.equal(b.totals.classes, 2);
  assert.equal(b.totals.speakers, 3);
  assert.equal(b.totals.places, 2); // Ohio and Florida
  assert.equal(b.totals.planned, 0);
  assert.equal(sd.bookletSquare(b, 'Exodus', 7), 'done');
  assert.equal(sd.bookletSquare(b, 'Exodus', 9), 'part');
  assert.equal(sd.bookletSquare(b, 'Exodus', 13), '');
  assert.equal(b.first, '2026-01-05');
  assert.equal(b.last, T);
  assert.equal(b.noBook.length, 1);
  assert.equal(b.books.Exodus.map((r) => r.e.id).join(), 'f2,f1'); // oldest first
  assert.equal(b.books.Exodus[1].text, 'Exodus 9:19–12:6');
});

test('Planned: only her plan, in order, squares outlined', () => {
  const b = sd.booklet(records(), marks, { what: 'planned' });
  assert.deepEqual(Object.keys(b.books), ['Exodus', 'Jonah']);
  assert.ok(b.books.Exodus.every((r) => r.planned));
  assert.equal(sd.bookletSquare(b, 'Exodus', 13), 'planned');
  assert.equal(sd.bookletSquare(b, 'Exodus', 7), '');
  assert.equal(b.totals.planned, 2);
  assert.equal(b.totals.plannedChapters, 6);
  assert.equal(b.totals.chapters, 0);
  assert.equal(b.speakers.length, 0);
});

test('Both: studied and planned together; planned chapters already studied are not counted twice', () => {
  const list = [...records(), E('p3', { kind: 'own', status: 'planned', order: 3, done: null, passages: [{ book: 'Ruth', chapters: [1] }] })];
  const b = sd.booklet(list, marks, { what: 'both' });
  assert.equal(b.books.Exodus.map((r) => r.e.id).join(), 'f2,f1,p1');
  assert.equal(sd.bookletSquare(b, 'Ruth', 1), 'done');
  assert.equal(b.totals.plannedChapters, 6);
  const html = sv.bookletHtml({ what: 'both' }, { entries: list, marks, today: T });
  assert.match(html, /Not yet: Leviticus, Numbers, Deuteronomy/);
  assert.match(html, /Not yet: all of Minor Prophets|Not yet: Hosea/);
});

test('From and To pick by the day she watched it; Earlier study only without a From day; planned never left out', () => {
  let b = sd.booklet(records(), marks, { what: 'both', from: '2026-11-01', to: '2026-11-25' });
  assert.deepEqual(Object.keys(b.books), ['Exodus', 'Jonah']);
  assert.equal(b.totals.sermons, 0);
  assert.equal(b.totals.classes, 2);
  b = sd.booklet(records(), marks, { what: 'done', to: '2026-10-31' });
  assert.deepEqual(Object.keys(b.books), ['Genesis', 'Matthew']);
  // The wrong way round is turned round.
  b = sd.booklet(records(), marks, { what: 'done', from: '2026-11-25', to: '2026-11-01' });
  assert.equal(b.from, '2026-11-01');
  assert.equal(b.totals.classes, 2);
});

test('the last page: FI classes by class with sessions in order, speakers most heard first', () => {
  const b = sd.booklet(records(), marks, { what: 'both' });
  assert.equal(b.classes.length, 1);
  assert.deepEqual(b.classes[0].rows.map((r) => r.e.data.session), [4, 5, 6]);
  assert.deepEqual(b.speakers.map((s) => [s.name, s.times]), [['Mr. David Johnson', 2], ['Mr. Jon Smith', 2], ['Mrs. Amy Lee', 1]]);
  assert.deepEqual(b.speakers[1].congs, ['Akron, OH', 'Dayton, OH']);
  assert.deepEqual(b.speakers.find((s) => s.name === 'Mr. David Johnson').congs, []); // classes never show a congregation
});

test('the booklet page: cover, parts of the Bible in the usual order, entry lines, the New Testament on its own page', () => {
  const html = sv.bookletHtml({ what: 'done' }, { entries: records(), marks, today: T });
  assert.match(html, /My Bible Study/);
  assert.match(html, /data-act="print"/);
  assert.match(html, /Ruth 1–4 · “The Book of Ruth” · Mr\. Jon Smith, Akron, OH · given 03\/12\/2026 · watched 11\/30\/2026/);
  assert.match(html, /class="bknote">Loyalty/);
  const order = ['The Law', 'History', 'The Gospels'].map((n) => html.indexOf(`<h3>${n}</h3>`));
  assert.ok(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])));
  assert.match(html, /class="bksec bknt"><h3>The Gospels/);
  assert.doesNotMatch(html, /Poetry and Wisdom/); // nothing there, left out of Completed
  assert.doesNotMatch(html, /Not yet/);
  assert.match(html, /Speakers you heard/);
  assert.match(html, /<h3>No chapters given<\/h3>/);
  // Exodus: a half square for 9 and 12.
  assert.equal((html.match(/<i class="part"><\/i>/g) || []).length, 2);
});

test('nothing to print says so', () => {
  const html = sv.bookletHtml({ what: 'planned' }, { entries: [], marks: {}, today: T });
  assert.match(html, /Nothing planned yet/);
});

test('Print on Bible study; the choices and days', async () => {
  const io = { st: { screen: 'studyPrint', sv: {} }, entries: () => [], marks: () => ({}), mySpeakers: () => ({}), myCongs: () => ({}), render() {}, go(s) { io.st.screen = s; }, today: () => T, dayLabel: (d) => d, canEdit: () => true };
  const cx = sv.studyCx(io);
  assert.match(sv.bibleHtml({}, cx), /data-to="studyPrint"/);
  assert.match(sv.printChoiceHtml({}, cx), /aria-pressed="true"><span><strong>Completed/);
  await sv.studyAct('prWhat', { w: 'planned' }, io);
  assert.equal(io.st.prv.what, 'planned');
  assert.doesNotMatch(sv.printChoiceHtml(io.st.prv, cx), /prFrom/); // planned has no days
  await sv.studyAct('prWhat', { w: 'both' }, io);
  assert.ok(sv.studyInput({ target: { id: 'prFrom', value: '2026-11-01', dataset: {} } }, io));
  assert.equal(io.st.prv.from, '2026-11-01');
  assert.match(sv.printChoiceHtml(io.st.prv, cx), /data-act="prClear"/);
  await sv.studyAct('prClear', {}, io);
  assert.equal(io.st.prv.from, '');
  assert.ok(sv.studyTapNames.includes('prWhat') && !sv.studyEditTaps.includes('prWhat')); // a helper who's only looking can print
});
