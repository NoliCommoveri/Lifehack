import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from '../public/js/core/study.js';
import * as bible from '../public/js/core/bible.js';
import { merge3 } from '../public/js/core/merge.js';
import { CONGS, SPEAKERS } from '../public/js/core/cogwa.js';
sd.useCogwa({ CONGS, SPEAKERS }); // the app loads it when a page needs it
import { describe } from '../public/js/core/activity.js';

const rec = (id, data) => ({ id, data });

test('the COGWA list: congregations with city and state apart, Minister never pastor, no phone numbers', () => {
  assert.ok(CONGS.length > 200 && SPEAKERS.length > 50);
  for (const n of ['David Johnson', 'Jim Franks', 'Richard Thompson']) assert.ok(SPEAKERS.some((x) => `${x.first} ${x.last}` === n && x.role === 'Minister'), n); // FI instructors (Jen)
  const akron = CONGS.find((c) => c.id === 'c-akron-canton-oh');
  assert.deepEqual(akron, { id: 'c-akron-canton-oh', city: 'Akron-Canton', state: 'OH', country: 'US' });
  assert.equal(sd.congName(akron), 'Akron-Canton, OH');
  assert.equal(sd.congName(CONGS.find((c) => c.id === 'c-singapore')), 'Singapore');
  assert.equal(sd.congName({ city: 'Cape Town', state: '', country: 'South Africa' }), 'Cape Town, South Africa');
  const text = JSON.stringify({ CONGS, SPEAKERS });
  assert.ok(!/pastor/i.test(text) && !/phone|\d{3}-\d{3}-\d{4}/.test(text));
  assert.ok(new Set(CONGS.map((c) => c.id)).size === CONGS.length);
  for (const s of SPEAKERS) for (const c of s.congs) assert.ok(CONGS.some((x) => x.id === c.id), c.id);
});

test('speakers show as Mr. First Last and are found by the start of the first or last name', () => {
  const list = sd.allSpeakers({ 's-jon-smith': { title: 'Mr.', first: 'Jon', last: 'Smith', congs: [], mine: true } });
  const jon = list.find((s) => s.id === 's-jon-smith');
  assert.equal(sd.speakerName(jon), 'Mr. Jon Smith');
  assert.ok(sd.findSpeakers(list, 'jon').includes(jon));
  assert.ok(sd.findSpeakers(list, 'smi').includes(jon));
  assert.ok(sd.findSpeakers(list, 'jon smi').includes(jon));
  assert.ok(!sd.findSpeakers(list, 'ith').includes(jon)); // the start of a name, not the middle
  assert.equal(sd.findSpeakers(list, 'saul')[0].last, 'Langarica'); // accents don't matter
  assert.deepEqual(sd.splitName('Mr. Jon  Smith'), { first: 'Jon', last: 'Smith' });
});

test('congregations are found by city or state, and many speakers belong to one congregation with a role each', () => {
  const congs = sd.allCongs();
  assert.equal(sd.findCongs(congs, 'akr')[0].id, 'c-akron-canton-oh');
  assert.ok(sd.findCongs(congs, 'ohio').some((c) => c.id === 'c-cleveland-oh'));
  assert.ok(sd.findCongs(congs, 'oh').some((c) => c.id === 'c-youngstown-oh'));
  // COGWA's minister fills in.
  const list = sd.allSpeakers();
  assert.equal(sd.ministerOf(list, 'c-akron-canton-oh').last, 'Messerly');
  // An elder and an associate minister she adds at Akron: the minister still fills in, all three are listed.
  const mine = {
    's-tom-elder': { title: 'Mr.', first: 'Tom', last: 'Elder', congs: [{ id: 'c-akron-canton-oh', role: 'Elder' }], mine: true },
    's-al-assoc': { title: 'Mr.', first: 'Al', last: 'Assoc', congs: [{ id: 'c-akron-canton-oh', role: 'Associate minister' }, { id: 'c-cleveland-oh', role: 'Elder' }], mine: true },
  };
  const all = sd.allSpeakers(mine);
  assert.equal(sd.ministerOf(all, 'c-akron-canton-oh').last, 'Messerly');
  assert.deepEqual(sd.speakersAt(all, 'c-akron-canton-oh').map((x) => [x.speaker.last, x.role]), [['Messerly', 'Minister'], ['Assoc', 'Associate minister'], ['Elder', 'Elder']]);
  assert.equal(sd.roleAt(all.find((s) => s.id === 's-al-assoc'), 'c-cleveland-oh'), 'Elder');
  // Two ministers: nothing fills in; she picks.
  const two = sd.allSpeakers({ 's-x': { first: 'X', last: 'Y', congs: [{ id: 'c-akron-canton-oh', role: 'Minister' }] } });
  assert.equal(sd.ministerOf(two, 'c-akron-canton-oh'), null);
  // Her change to a COGWA speaker wins.
  const changed = sd.allSpeakers({ 'cogwa-21795': { title: 'Dr.' } }).find((s) => s.id === 'cogwa-21795');
  assert.equal(sd.speakerName(changed), 'Dr. Chad Messerly');
  assert.ok(changed.congs.length >= 3);
});

test('chapters read as ranges; whole books by name', () => {
  assert.equal(sd.passagesText([{ book: 'Matthew', chapters: [5, 6, 7] }, { book: 'Ruth', chapters: [1, 2, 3, 4] }]), 'Ruth · Matthew 5–7');
  assert.equal(sd.passagesText([{ book: 'Psalms', chapters: [24] }]), 'Psalm 24');
  assert.equal(sd.passagesText([{ book: 'Psalms', chapters: [1, 2, 3, 5] }]), 'Psalms 1–3, 5');
  let p = sd.addChapters([], 'Ruth', [2, 1, 9]);
  assert.deepEqual(p, [{ book: 'Ruth', chapters: [1, 2] }]);
  p = sd.removeChapters(p, 'Ruth', [1, 2]);
  assert.deepEqual(p, []);
});

test('earlier marks are read as Earlier study, never copied, and count with new entries', () => {
  const marks = { Ruth: bible.setChapters(null, 'Ruth', [1, 2], true, '2026-11-20', 5) };
  const entries = [rec('a', { kind: 'sermon', status: 'done', title: 'Songs', done: '2026-11-25', passages: [{ book: 'Psalms', chapters: [120, 121] }], at: 10 })];
  const s = sd.studied(entries, marks);
  assert.deepEqual(s.Ruth.chapters, [1, 2]);
  assert.deepEqual(s.Psalms.chapters, [120, 121]);
  assert.equal(bible.totals(s).chapters, 4);
  const done = sd.doneEntries(entries, marks);
  assert.deepEqual(done.map((e) => e.data.kind), ['sermon', 'earlier']);
  assert.deepEqual(bible.nextChapter(s), { book: 'Psalms', ch: 122 });
  // A sermon backfilled to March doesn't move today's next chapter.
  entries.push(rec('b', { kind: 'sermon', status: 'done', done: '2026-03-01', passages: [{ book: 'Genesis', chapters: [1] }], at: 99 }));
  assert.deepEqual(bible.nextChapter(sd.studied(entries, marks)), { book: 'Psalms', ch: 122 });
  // Planned entries mark nothing.
  entries.push(rec('c', { kind: 'fi', status: 'planned', passages: [{ book: 'Exodus', chapters: [1] }] }));
  assert.equal(sd.studied(entries, marks).Exodus, undefined);
});

test('quick taps on one day go into one own-study entry', () => {
  let entries = [];
  let t = sd.quickTap(entries, '2026-11-30', 'Psalms', [24], 1);
  assert.equal(t.id, null);
  entries = [rec('q1', t.data)];
  t = sd.quickTap(entries, '2026-11-30', 'Psalms', [25], 2);
  assert.equal(t.id, 'q1');
  assert.deepEqual(t.data.passages, [{ book: 'Psalms', chapters: [24, 25] }]);
  assert.equal(sd.lastEntryStudied([rec('q1', t.data)], {}).ch, 25);
  // Another day is another entry.
  assert.equal(sd.quickTap([rec('q1', t.data)], '2026-12-01', 'Psalms', [26]).id, null);
  // Only taps are loose; a topic or note makes it hers to be asked about.
  assert.equal(sd.isKept(rec('q1', t.data)), false);
  assert.equal(sd.isKept(rec('q1', { ...t.data, note: 'Good' })), true);
  const h = sd.holders([rec('q1', t.data)], { Psalms: { chapters: [24] } }, 'Psalms', 24);
  assert.equal(h.kept.length, 0); assert.equal(h.loose.length, 1); assert.equal(h.earlier, true);
});

test('an entry is tidied; Watched on can be any earlier day but not later than today', () => {
  const today = '2026-11-30';
  assert.ok(sd.cleanEntry({ kind: 'sermon', done: '2026-12-01' }, today).error);
  const { entry } = sd.cleanEntry({ kind: 'fi', course: ' Fundamentals  of Belief ', session: '3', sessions: '8', done: '2026-11-24', cong: { id: 'x' }, passages: [{ book: 'John', chapters: [3] }, { book: 'Genesis', chapters: [] }] }, today);
  assert.equal(entry.course, 'Fundamentals of Belief');
  assert.equal(entry.cong, null); // a class never has a congregation
  assert.deepEqual(entry.passages, [{ book: 'John', chapters: [3] }]);
  assert.equal(sd.entryTitle(entry), 'Fundamentals of Belief, session 3 of 8');
  assert.equal(sd.cleanEntry({ kind: 'own' }, today).entry.done, today);
});

test('two phones: chapters added on one and taken off on the other are both kept', () => {
  const base = { kind: 'own', passages: [{ book: 'Psalms', chapters: [24, 25] }], note: '' };
  const ours = { ...base, passages: [{ book: 'Psalms', chapters: [24, 25, 26] }] };
  const theirs = { ...base, passages: [{ book: 'Psalms', chapters: [25] }, { book: 'Ruth', chapters: [1] }], note: 'Hi' };
  assert.deepEqual(merge3(base, ours, theirs), { kind: 'own', passages: [{ book: 'Psalms', chapters: [25, 26] }, { book: 'Ruth', chapters: [1] }], note: 'Hi' });
  // A Phase 6 book record.
  const b = { book: 'Ruth', chapters: [1, 2] };
  assert.deepEqual(merge3(b, { book: 'Ruth', chapters: [1, 2, 3] }, { book: 'Ruth', chapters: [2] }).chapters, [2, 3]);
  // Without the starting version nothing is dropped.
  assert.deepEqual(merge3(undefined, { book: 'Ruth', chapters: [1] }, { book: 'Ruth', chapters: [2] }).chapters, [1, 2]);
});

test('Activity names the new records', () => {
  assert.equal(describe('study', { data: { title: 'The Book of Ruth' } }), 'Added the Bible study entry “The Book of Ruth”');
  assert.equal(describe('speakers', { data: { title: 'Mr.', first: 'Jon', last: 'Smith' } }), 'Added the speaker “Mr. Jon Smith”');
  assert.equal(describe('congs', { data: { city: 'Rome', state: 'GA' } }), 'Added the congregation “Rome, GA”');
});

test('names typed in small letters get capitals; her own capitals are kept', () => {
  assert.equal(sd.tidyName(' jon  smith '), 'Jon Smith');
  assert.equal(sd.tidyName('DeFuniak springs'), 'DeFuniak Springs');
});

test('an independent study saved with no topic or note joins that day’s taps', () => {
  const day = '2026-11-30';
  const q = sd.quickTap([], day, 'Psalms', [24], 1);
  const j = sd.joinDay([rec('q1', q.data)], { kind: 'own', status: 'done', done: day, topic: '', note: '', passages: [{ book: 'Psalms', chapters: [25] }] });
  assert.equal(j.id, 'q1');
  assert.deepEqual(j.data.passages, [{ book: 'Psalms', chapters: [24, 25] }]);
  assert.deepEqual(j.data.last, { book: 'Psalms', ch: 25 });
  const other = sd.joinDay([rec('q1', q.data)], { kind: 'own', status: 'done', done: '2026-11-29', topic: '', note: '', passages: [{ book: 'Ruth', chapters: [1] }] });
  assert.equal(other.id, null); assert.equal(other.data.quick, true);
  assert.equal(sd.STUDY_KINDS.own, 'Independent study');
});
