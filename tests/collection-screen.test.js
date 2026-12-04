// My Collection's screens (session 4), drawn and tapped with the real section file and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
globalThis.confirm = () => true;
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const coll = await import('../public/js/screens/collection.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));

const T = today();
const tap = (act, data = {}) => coll.section.act(act, { dataset: data });
const tick = () => new Promise((r) => setTimeout(r, 20));
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'coll', helper: false, editing: false, firstRun: false, settings: {}, cItems: [], cTags: [], cBuckets: [], contacts: [{ id: 'p1', data: { name: 'Mia Jones', kind: 'person' } }, { id: 'd1', data: { name: 'Dr. Patel', kind: 'doctor' } }],
    people: [{ id: 'pp1', data: { first: 'Mia', last: 'Jones', name: 'Mia Jones', also: [], contactId: 'p1' } }, { id: 'pp2', data: { first: 'Grandma Jo', last: '', name: 'Grandma Jo', also: [], contactId: null } }], ...patch });
}

test('The first time: the starting tags and the Book Nooks Kit bucket (Jen, Nov 30)', async () => {
  reset();
  coll.collHtml(); await tick(); await tick();
  assert.ok(st.cTags.some((t) => t.data.name === 'Book Nook'));
  // Books, Movies, Games and Toys (Jen, Dec 2 and 4) come right after, once.
  assert.deepEqual(st.cBuckets.map((b) => [b.data.name, b.data.kind]), [['Book Nooks', 'kit'], ['Books', 'book'], ['Movies', 'movie'], ['Games', 'game'], ['Toys', 'toy']]);
  assert.equal(st.settings.collectionStarted, true);
  assert.equal(st.settings.collectionTypes, true);
  assert.equal(st.settings.collectionToys, true);
  const h = coll.collHtml();
  assert.match(h, /id="cSearch"[\s\S]*data-act="cBucket" data-id="cbucket-book-nooks"[\s\S]*Book Nooks[\s\S]*New bucket[\s\S]*Add something[\s\S]*Tags/);
  // Not again, even after she deletes them all.
  st.cTags = []; st.cBuckets = []; coll.collHtml(); await tick();
  assert.equal(st.cBuckets.length, 0);
});

test('Add something: name, Bought, Purchased from, tags, a kit\'s Done; then "already in your collection"', async () => {
  reset({ settings: { collectionStarted: true } });
  st.cTags = (await import('../public/js/core/collection.js')).STARTING_TAGS.map((t) => ({ ...t }));
  st.cBuckets = (await import('../public/js/core/collection.js')).STARTING_BUCKETS.map((b) => ({ ...b }));
  await tap('cNew', { bucket: 'cbucket-book-nooks' });
  assert.equal(st.screen, 'collItem');
  assert.deepEqual(st.cDraft.tags, ['ctag-book-nook'], 'starts with the bucket\'s tags');
  let h = coll.itemHtml();
  assert.match(h, /Finished photo[\s\S]*In the box photo[\s\S]*Bought[\s\S]*Purchased from \(optional\)[\s\S]*Tags[\s\S]*Done\?/);
  Object.assign(st.cDraft, { name: 'Sunny Town', from: 'Hobby Lobby' });
  await tap('cDone', { v: '1' });
  assert.equal(st.cDraft.done, T);
  await tap('cSave');
  assert.equal(st.screen, 'collBucket');
  assert.equal(st.cItems.length, 1);
  assert.equal(st.cItems[0].data.from, 'Hobby Lobby');
  // Hobby Lobby is one tap next time.
  await tap('cNew');
  assert.match(coll.itemHtml(), /data-act="cFrom" data-v="Hobby Lobby"/);
  assert.doesNotMatch(coll.itemHtml(), /Done\?/, 'not a kit without a Kit bucket\'s tag');
  st.cDraft.name = 'the sunny town!';
  await tap('cSave');
  assert.equal(st.cItems.length, 1, 'asks first');
  assert.match(coll.itemHtml(), /Sunny Town is already in your collection \(bought \d\d\/\d\d\/\d{4}\)\. Add another anyway\?/);
  await tap('cSave', { anyway: '1' });
  assert.equal(st.cItems.length, 2);
});

test('Search: finds it by name or where she bought it; nothing found offers Add it with the name in', async () => {
  st.cSearch = 'hobby';
  assert.match(coll.foundHtml(), /1 in your collection[\s\S]*Sunny Town[\s\S]*Bought \d\d\/\d\d\/\d{4} · Completed \d\d\/\d\d\/\d{4} · Hobby Lobby/);
  st.cSearch = 'zebra';
  assert.match(coll.foundHtml(), /Not in your collection yet\.[\s\S]*data-act="cNew" data-name="zebra"/);
  st.cSearch = '';
});

test('A Kit bucket: Not done yet, then Print this bucket says what it shows', async () => {
  st.cItems[1].data = { ...st.cItems[1].data, name: 'Magic Bookstore', tags: ['ctag-book-nook'], done: '' };
  await tap('cBucket', { id: 'cbucket-book-nooks' });
  assert.match(coll.bucketHtml(), /Sunny Town[\s\S]*Done|Done[\s\S]*Sunny Town/);
  await tap('cNotDone', { v: '1' });
  const h = coll.bucketHtml();
  assert.match(h, /Magic Bookstore/);
  assert.doesNotMatch(h, /Sunny Town/);
  const p = coll.printHtml();
  assert.match(p, /Book Nooks · Not done yet · 1 of 2/);
  assert.match(p, /data-act="print">Print or save as PDF/);
  assert.match(p, /Magic Bookstore[\s\S]*Done:<\/strong> Not done yet/);
  assert.doesNotMatch(p, /Price/, 'only what she filled in');
});

test('Tags: a name tag for someone in People; merge keeps a pointer; delete asks for a bucket\'s tag', async () => {
  st.cTagNew = 'tags'; st.cTagText = 'mi';
  // People P2: everyone in People (her contacts or not), then doctors and businesses; Mia once.
  assert.match(coll.tagSugHtml(), /From People and your contacts:[\s\S]*data-id="pp1"[^>]*>[\s\S]*Mia Jones/);
  assert.equal((coll.tagSugHtml().match(/Mia Jones/g) || []).length, 1);
  st.cTagText = 'gr';
  assert.match(coll.tagSugHtml(), /Grandma Jo/);
  st.cTagText = 'mi';
  await tap('cTagContact', { id: 'pp1', w: 'tags' });
  const mia = st.cTags.find((t) => t.data.personId === 'pp1');
  assert.equal(mia.data.kind, 'person');
  assert.equal(mia.data.contactId, undefined);
  st.people[0].data.name = 'Mia J. Jones'; // renamed on her page in People
  assert.match(coll.tagsHtml(), />Mia<[\s\S]*from People/); // a name tag reads as their first name (Jen, Dec 4)
  // A doctor's tag is still the contact's.
  await tap('cTagContact', { id: 'd1', w: 'tags' });
  assert.equal(st.cTags.find((t) => t.data.contactId === 'd1')?.data.kind, 'person');
  await coll.collMergePicked('ctag-plushy', 'ctag-toy');
  assert.equal(st.cTags.find((t) => t.id === 'ctag-plushy').data.mergedInto, 'ctag-toy');
  assert.doesNotMatch(coll.tagsHtml(), /Plushy/);
  st.cBucketId = 'cbucket-book-nooks';
  await tap('cTagDelete', { id: 'ctag-book-nook' });
  assert.equal(st.screen, 'collBucketEdit');
  assert.match(st.msg, /Book Nooks has no tags now/);
  assert.ok(st.cItems.every((i) => !i.data.tags.includes('ctag-book-nook')));
});

test("A helper's phone that's only looking: no Add, no New bucket, no Tags; Print still there", () => {
  reset({ helper: true, settings: { collectionStarted: true }, cBuckets: [{ id: 'b', data: { name: 'Toys', kind: 'plain', tags: ['t'], color: 't-green', order: 0 } }] });
  assert.doesNotMatch(coll.collHtml(), /data-act="cNew"|cBucketNew|cGoTags/);
  st.cBucketId = 'b';
  assert.match(coll.bucketHtml(), /Print this bucket/);
  assert.doesNotMatch(coll.bucketHtml(), /cBucketEdit|data-act="cNew"/);
  for (const a of ['cNew', 'cSave', 'cDelete', 'cbSave', 'cTagDelete']) assert.ok(coll.section.edits.includes(a), a);
});

test('A kit\'s photo box opens the camera straight away; the gallery is the small link under it (Jen, Nov 30)', async () => {
  reset({ settings: { collectionStarted: true } });
  st.cTags = (await import('../public/js/core/collection.js')).STARTING_TAGS.map((t) => ({ ...t }));
  st.cBuckets = (await import('../public/js/core/collection.js')).STARTING_BUCKETS.map((b) => ({ ...b }));
  await tap('cNew', { bucket: 'cbucket-book-nooks' });
  const h = coll.itemHtml();
  assert.match(h, /data-act="cPhoto" data-k="finished" data-src="camera">[\s\S]*Finished photo[\s\S]*Opens the camera[\s\S]*data-act="cPhoto" data-k="finished" data-src="gallery">Or pick one from the gallery/);
  assert.doesNotMatch(h, /Camera or gallery/);
  const asked = [];
  const make = document.createElement;
  document.createElement = () => {
    const el = { attrs: {}, on: {}, setAttribute(k, v) { el.attrs[k] = v; }, addEventListener(k, f) { el.on[k] = f; }, click() { asked.push({ accept: el.accept, capture: el.attrs.capture }); el.on.cancel(); } };
    return el;
  };
  try {
    await tap('cPhoto', { k: 'finished', src: 'camera' });
    await tap('cPhoto', { k: 'box', src: 'gallery' });
  } finally { document.createElement = make; }
  assert.deepEqual(asked, [{ accept: 'image/*', capture: 'environment' }, { accept: 'image/*', capture: undefined }]);
});

test('A Movies bucket: A to Z with Jump to, copies on one row, Animated or Live action; Add another copy (Jen, Dec 2)', async () => {
  reset({ settings: { collectionStarted: true, collectionTypes: true } });
  const c = await import('../public/js/core/collection.js');
  st.cBuckets = [{ id: 'cbucket-movies', data: { name: 'Movies', kind: 'movie', tags: [], color: 't-teal', order: 0 } }];
  const names = ['Aladdin', 'Bambi', 'Cars', 'Dumbo', 'Epic', 'Frozen', 'The Lion King', 'Moana', 'Mary Poppins', 'Toy Story', 'Up', 'Zootopia', '101 Dalmatians'];
  st.cItems = names.map((name, n) => ({ id: 'm' + n, data: { ...c.emptyItem('2024-01-01'), type: 'movie', name, year: 2000 + n, format: 'DVD', animated: name !== 'Mary Poppins' } }));
  st.cItems.push({ id: 'm-bd', data: { ...c.emptyItem('2024-01-01'), type: 'movie', name: 'Aladdin', year: 2000, format: 'Blu-ray', note: 'Diamond Edition', animated: true } });
  await tap('cBucket', { id: 'cbucket-movies' });
  let h = coll.bucketHtml();
  assert.match(h, /Jump to:[\s\S]*data-v="#"[\s\S]*data-v="A"[\s\S]*data-v="L"[\s\S]*data-v="Z"/);
  assert.match(h, /id="cl-num"[\s\S]*101 Dalmatians[\s\S]*id="cl-A"[\s\S]*Aladdin/);
  assert.match(h, /id="cl-L"[\s\S]*The Lion King/, 'The Lion King is under L');
  assert.equal((h.match(/>Aladdin</g) || []).length, 1, 'one row for both copies');
  assert.match(h, /2 copies[\s\S]*Animated · 2000[\s\S]*Blu-ray · Diamond Edition, DVD/);
  await tap('cAnimShow', { v: 'no' });
  h = coll.bucketHtml();
  assert.match(h, /Mary Poppins/);
  assert.doesNotMatch(h, /Zootopia/);
  // Opening one shows its copies, and Add another copy starts a new one with the same details.
  await tap('cOpen', { id: 'm0', back: 'collBucket' });
  h = coll.itemHtml();
  assert.match(h, /Copies \(2\)[\s\S]*Blu-ray · Diamond Edition[\s\S]*Open[\s\S]*Add another copy/);
  assert.match(h, /Animated or live action\?/);
  await tap('cCopy');
  assert.deepEqual([st.cDraft.id, st.cDraft.name, st.cDraft.year, st.cDraft.format, st.cDraft.animated], [null, 'Aladdin', 2000, '', true]);
  st.cDraft.format = '4K';
  await tap('cSave');
  assert.equal(st.cItems.filter((r) => r.data.name === 'Aladdin').length, 3, 'saved without "already in your collection"');
  await tap('cAnimShow', { v: '' });
  assert.match(coll.bucketHtml(), /3 copies/);
});

test('Toys (Jen, Dec 4): her Toy-tagged things become toys once, Show in, and the Toys filters', async () => {
  const C = await import('../public/js/core/collection.js');
  reset({ settings: { collectionStarted: true, collectionTypes: true } });
  st.cTags = [...C.STARTING_TAGS.map((t) => ({ ...t })), { id: 'emma', data: { name: 'Emma', kind: 'person' } }];
  st.cBuckets = C.TYPE_BUCKETS.filter((b) => b.data.kind !== 'toy').map((b) => ({ ...b }));
  st.cItems = [{ id: 'r1', data: { ...C.emptyItem('2026-11-02', ['ctag-toy', 'emma']), name: 'Raptor Roar', forWho: 'emma' } }];
  coll.collHtml(); await tick(); await tick();
  assert.equal(st.settings.collectionToys, true);
  assert.ok(st.cBuckets.some((b) => b.id === 'cbucket-toys' && b.data.kind === 'toy'));
  assert.equal(st.cItems.find((i) => i.id === 'r1').data.type, 'toy');
  // Add something → Show in Toys: a toy, with For, Price, Note open.
  await tap('cNew');
  assert.match(coll.itemHtml(), /What is it\?[\s\S]*Show in[\s\S]*data-act="cShowIn" data-id="cbucket-toys" aria-pressed="false"/);
  await tap('cShowIn', { id: 'cbucket-toys' });
  assert.equal(st.cDraft.type, 'toy');
  assert.equal(st.cMore, true);
  const h = coll.itemHtml();
  assert.match(h, /data-act="cType" data-v="toy" aria-pressed="true"[\s\S]*data-id="cbucket-toys" aria-pressed="true"[\s\S]*Photo[\s\S]*For \(optional\)/);
  await tap('cDetails'); await tap('cToyKind', { v: 'Plush' });
  Object.assign(st.cDraft, { name: 'Bear' });
  await tap('cSave'); await tick();
  const bear = st.cItems.find((i) => i.data.name === 'Bear');
  assert.deepEqual([bear.data.type, bear.data.toyKind], ['toy', 'Plush']);
  // The Toys bucket: For who, What kind, Not given yet.
  await tap('cBucket', { id: 'cbucket-toys' });
  let b = coll.bucketHtml();
  assert.match(b, /Sort by[\s\S]*Newest bought[\s\S]*For who[\s\S]*Emma[\s\S]*What kind[\s\S]*Plush[\s\S]*Not given yet/);
  await tap('cToyShow', { k: 'who', v: 'emma' });
  b = coll.bucketHtml();
  assert.match(b, /Raptor Roar/); assert.doesNotMatch(b, /data-id="[^"]*">.*Bear/);
  await tap('cToyShow', { k: 'notGiven', v: '1' });
  assert.equal(st.cToy.notGiven, true);
});
