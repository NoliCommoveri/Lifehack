// My Collection (docs/COLLECTION-PLAN.md, session 4): search, "already in your collection",
// buckets (Plain and Kit), tags with merges, the form, and where she bought things.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const c = await import('../public/js/core/collection.js');
const photos = await import('../public/js/core/photos.js');
const T = '2026-12-01';
const tag = (id, name, x = {}) => ({ id, data: { name, kind: 'plain', ...x } });
const item = (id, name, x = {}) => ({ id, data: { ...c.emptyItem(T), name, ...x } });
const TAGS = [...c.STARTING_TAGS, tag('kidA', 'Kid A', { kind: 'person', contactId: 'p1' })];
const NOOKS = c.STARTING_BUCKETS[0];

test('"Close enough" names: case, accents, punctuation, the/a/an, one letter apart at 5 letters or more', () => {
  for (const [a, b] of [['Raptor Roar', 'raptor roar!'], ['The Raptor Roar', 'Raptor Roar'], ['Café Corner', 'Cafe corner'], ['Raptor Roar', 'Raptor Roars'], ['Magic Bookstore', 'Magic Bokstore'], ['Rex', 'rex']])
    assert.ok(c.closeEnough(a, b), `${a} ~ ${b}`);
  for (const [a, b] of [['Rex', 'Rax'], ['Raptor Roar', 'Raptor Run'], ['', 'Rex'], ['Sunny Town', 'Sunny Tower'], ['Toy Story 2', 'Toy Story 3'], ['101 Dalmatians', '102 Dalmatians'], ['Part 1', 'Part 2'], ['Shrek', 'Shrek 2']])
    assert.ok(!c.closeEnough(a, b), `${a} !~ ${b}`);
});

test('"Already in your collection": barcode, then ISBN, then title and author, then a close name', () => {
  const items = [item('i1', 'Raptor Roar', { barcode: '0 12345 67890 5' }), item('i2', 'Wonder', { author: 'R. J. Palacio', isbn: '9780375869020' }), item('i3', 'The Magic Bookstore')];
  assert.deepEqual(c.alreadyHave(items, { name: 'Something else', barcode: '012345678905' }).map((x) => [x.item.id, x.why]), [['i1', 'barcode']]);
  assert.deepEqual(c.alreadyHave(items, { name: 'Wonder', isbn: '978-0-375-86902-0' }).map((x) => x.why), ['isbn']);
  assert.deepEqual(c.alreadyHave(items, { name: 'wonder', author: 'R J Palacio' }).map((x) => x.why), ['title']);
  assert.deepEqual(c.alreadyHave(items, { name: 'Magic Bookstore' }).map((x) => x.item.id), ['i3']);
  assert.deepEqual(c.alreadyHave(items, { name: 'Raptor Roar' }, 'i1'), [], 'changing an item never finds itself');
});

test('Search: every word, anywhere (name, tag, Purchased from, note); name matches first', () => {
  const items = [
    item('a', 'Sunny Town Book Nook', { tags: ['ctag-book-nook'], from: 'Hobby Lobby' }),
    item('b', 'Raptor Roar', { tags: ['ctag-dinosaur', 'ctag-electronic', 'kidA'], note: 'noisy' }),
    item('d', 'Dino Egg', { tags: ['ctag-toy'] }),
  ];
  const ids = (q) => c.searchItems(items, q, { tags: TAGS }).map((x) => x.id);
  assert.deepEqual(ids('raptor'), ['b']);
  assert.deepEqual(ids('dino'), ['d', 'b'], 'Dino Egg by name first, then Raptor Roar by its Dinosaur tag');
  assert.deepEqual(ids('hobby'), ['a'], 'Purchased from');
  assert.deepEqual(ids('kid a electronic'), ['b']);
  assert.deepEqual(ids('NOISY'), ['b']);
  assert.deepEqual(ids('zzz'), []);
  assert.equal(ids('').length, 3);
  // A name tag shows its contact's name now.
  assert.deepEqual(c.searchItems(items, 'Mia', { tags: TAGS, contacts: [{ id: 'p1', data: { name: 'Mia', kind: 'person' } }] }).map((x) => x.id), ['b']);
});

test('Buckets: any of its tags; one item in many; Kit buckets have Not done yet (Jen, Nov 30)', () => {
  const elec = { id: 'b2', data: { name: 'Electronic', kind: 'plain', tags: ['ctag-electronic'], color: 't-teal', order: 1 } };
  const items = [item('n1', 'Sunny Town', { tags: ['ctag-book-nook'], bought: '2026-10-01', done: '2026-11-01' }), item('n2', 'Magic Bookstore', { tags: ['ctag-book-nook'], bought: '2026-11-20' }), item('r', 'Raptor Roar', { tags: ['ctag-dinosaur', 'ctag-electronic'] })];
  assert.deepEqual(c.bucketItems(items, NOOKS, TAGS).map((x) => x.id), ['n2', 'n1'], 'newest first');
  assert.deepEqual(c.bucketItems(items, NOOKS, TAGS, { notDone: true }).map((x) => x.id), ['n2']);
  assert.deepEqual(c.bucketItems(items, elec, TAGS, { notDone: true }).map((x) => x.id), ['r'], 'Not done yet is for Kit buckets only');
  assert.ok(c.isKit(items[0], [NOOKS, elec], TAGS));
  assert.ok(!c.isKit(items[2], [NOOKS, elec], TAGS));
  assert.match(c.cleanBucket({ name: 'X', tags: [] }).error, /Pick at least one tag/);
  assert.match(c.cleanBucket({ name: 'book nooks', tags: ['t'] }, [NOOKS]).error, /already have/);
  assert.deepEqual(c.cleanBucket({ name: ' Diamond  paintings ', kind: 'kit', tags: ['t', 't'], color: 'nope' }).data, { name: 'Diamond paintings', kind: 'kit', tags: ['t'], notDoneOnly: false, hideGiven: false, color: 't-purple', order: 0 });
});

test('Tags: merging keeps a pointer, so an item saved with the old tag still counts', () => {
  const tags = [...TAGS, tag('dino', 'Dino')];
  const buckets = [{ id: 'bd', data: { name: 'Dinos', kind: 'plain', tags: ['dino'], order: 0 } }];
  const m = c.mergeTag(tags, buckets, 'dino', 'ctag-dinosaur');
  assert.equal(m.tag.mergedInto, 'ctag-dinosaur');
  assert.deepEqual(m.buckets[0].data.tags, ['ctag-dinosaur']);
  const after = tags.map((t) => (t.id === 'dino' ? { id: 'dino', data: m.tag } : t));
  const late = item('x', 'T-Rex', { tags: ['dino'] }); // another phone, before it synced
  assert.deepEqual(c.itemTagIds(late, after), ['ctag-dinosaur']);
  assert.ok(c.inBucket(late, { data: { tags: ['ctag-dinosaur'] } }, after));
  assert.ok(!c.liveTags(after).some((t) => t.id === 'dino'), 'the old one is gone from her list');
  assert.match(c.cleanTag('dino', after).error ?? '', /^$/, 'its name is free again');
  assert.match(c.cleanTag('DINOSAUR', after).error, /already have/);
  // Deleting: off every item and bucket; a bucket left with none is listed.
  const d = c.dropTag([late, item('y', 'Rex', { tags: ['ctag-toy'] })], [{ id: 'bd', data: { name: 'Dinos', tags: ['ctag-dinosaur'] } }], after, 'ctag-dinosaur');
  assert.deepEqual(d.items.map((x) => [x.id, x.data.tags]), [['x', []]]);
  assert.deepEqual(d.empty, ['bd']);
});

test('Name tags are suggested from her Contacts, people first (Jen, Nov 30)', () => {
  const contacts = [{ id: 'd1', data: { name: 'Dr. Mia Patel', kind: 'doctor' } }, { id: 'p2', data: { name: 'Mia Jones', kind: 'person' } }, { id: 'p1', data: { name: 'Max', kind: 'person' } }, { id: 'p3', data: { name: 'Leo', kind: 'person' } }];
  assert.deepEqual(c.contactSuggestions(contacts, TAGS, 'mi').map((x) => x.name), ['Mia Jones', 'Dr. Mia Patel']);
  assert.deepEqual(c.contactSuggestions(contacts, TAGS, '').map((x) => x.id), ['p3', 'p2', 'd1'], 'Max already has a tag (p1)');
});

test('The form: a name; bought today unless changed; Purchased from; price; photos; previews', () => {
  assert.match(c.cleanCollItem({ name: '  ' }, T).error, /Type a name/);
  assert.match(c.cleanCollItem({ name: 'X', bought: '2027-01-01' }, T).error, /after today/);
  assert.match(c.cleanCollItem({ name: 'X', price: 'abc' }, T).error, /price/);
  const { data } = c.cleanCollItem({ name: ' Sunny   Town ', from: '  Hobby  Lobby ', price: '$24.99', tags: ['a', 'a'], photos: { finished: { id: 'f1', kind: 'photo', bytes: 1 } }, preview: 'data:image/jpeg;base64,AAA', done: 'nope' }, T);
  assert.equal(data.name, 'Sunny Town');
  assert.equal(data.bought, T);
  assert.equal(data.from, 'Hobby Lobby');
  assert.equal(data.price, 24.99);
  assert.deepEqual(data.tags, ['a']);
  assert.deepEqual(data.photos, { finished: { id: 'f1', kind: 'photo' }, box: null });
  assert.equal(data.done, '');
  assert.equal(c.cleanCollItem({ name: 'X', preview: 'javascript:1' }, T).data.preview, '', 'only a picture');
  assert.equal(c.cleanCollItem({ name: 'X', preview: 'data:image/jpeg;base64,' + 'A'.repeat(30000) }, T).data.preview, '', 'small previews only');
  assert.deepEqual(photos.filesOf('collection', data), ['f1']);
  assert.deepEqual(c.pastStores([item('a', 'A', { from: 'Target' }), item('b', 'B', { from: 'Hobby Lobby' }), item('c', 'C', { from: 'Hobby Lobby' })]), ['Hobby Lobby', 'Target']);
});
