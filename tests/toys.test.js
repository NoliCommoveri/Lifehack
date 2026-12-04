// Toys (Jen, Dec 4): a Toy type and Toys bucket, its filters and order, the toys she had tagged Toy
// becoming toys, and Show in on the item form.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../public/js/core/collection.js';
import { cvListHtml, cvMoreHtml, cvShowInHtml, cvPrintLines, cvCoverAsk } from '../public/js/screens/collview.js';

const rec = (id, d) => ({ id, data: { ...c.emptyItem('2026-11-01'), ...d } });
const TAGS = [
  { id: 'ctag-toy', data: { name: 'Toy', kind: 'plain' } }, { id: 'ctag-book', data: { name: 'Book', kind: 'plain' } },
  { id: 'emma', data: { name: 'Emma', kind: 'person' } }, { id: 'noah', data: { name: 'Noah', kind: 'person' } },
  { id: 'xmas', data: { name: 'Christmas 2026', kind: 'plain' } }, { id: 'bday', data: { name: 'Birthday', kind: 'plain' } },
];
const nameOf = (id) => TAGS.find((t) => t.id === id)?.data.name || '';
const TOYS = [
  rec('lego', { type: 'toy', name: 'LEGO Box', toyKind: 'Building set', ages: '4+', publisher: 'LEGO', forWho: 'emma', tags: ['ctag-toy', 'emma', 'xmas'], price: 34.99, bought: '2026-11-28' }),
  rec('truck', { type: 'toy', name: 'Fire Truck', toyKind: 'Vehicle', batteries: 'AA ×3', forWho: 'noah', tags: ['ctag-toy', 'noah', 'xmas'], price: 29.99, bought: '2026-11-15' }),
  rec('uni', { type: 'toy', name: 'Unicorn', toyKind: 'Plush', forWho: 'emma', tags: ['ctag-toy', 'emma', 'bday'], price: 14.99, bought: '2026-08-30', given: { to: 'emma', on: '2026-09-12' } }),
  rec('ball', { type: 'toy', name: 'Ball', tags: ['ctag-toy'], bought: '2026-01-02' }),
];
const toysBucket = { id: 'cbucket-toys', data: { name: 'Toys', kind: 'toy', tags: ['ctag-toy'] } };

test('a Toy: its kind, brand, ages and batteries are kept; its short line; no cover lookup', () => {
  const r = c.cleanCollItem({ ...c.emptyItem('2026-12-04'), type: 'toy', name: 'LEGO Box', toyKind: 'Building set', publisher: 'LEGO', ages: '4+', batteries: 'AA ×3', category: 'x', gameKind: 'Board' }, '2026-12-04');
  assert.equal(r.data.type, 'toy');
  assert.deepEqual([r.data.toyKind, r.data.publisher, r.data.ages, r.data.batteries, r.data.gameKind], ['Building set', 'LEGO', '4+', 'AA ×3', '']);
  assert.equal(c.cleanCollItem({ type: 'toy', name: 'X', toyKind: 'Spaceship' }, '2026-12-04').data.toyKind, '');
  assert.equal(c.cleanCollItem({ type: 'book', name: 'X', toyKind: 'Plush', batteries: 'AA' }, '2026-12-04').data.batteries, '');
  assert.equal(c.detailLine(r.data), 'Building set · Ages 4+');
  assert.equal(cvCoverAsk(r.data), null);
  assert.match(cvPrintLines(r.data), /Kind:<\/strong> Building set[\s\S]*Brand:<\/strong> LEGO[\s\S]*Ages:<\/strong> 4\+[\s\S]*Needs batteries:<\/strong> AA ×3/);
  const more = cvMoreHtml(r.data, true);
  assert.match(more, /What kind of toy\?[\s\S]*data-act="cToyKind" data-v="Building set" aria-pressed="true"[\s\S]*Brand[\s\S]*Ages[\s\S]*Needs batteries[\s\S]*Barcode/);
  assert.doesNotMatch(more, /Summary|Category|Year/);
});

test('the Toys bucket shows every toy; filters For who, What kind, Tag, Not given yet', () => {
  const plain = rec('p', { name: 'Puzzle', tags: ['ctag-toy'] });
  assert.ok(c.inBucket(TOYS[0], toysBucket, TAGS) && c.inBucket(plain, toysBucket, TAGS));
  const ch = c.toyChoices(TOYS, TAGS, { skip: ['ctag-toy'], nameOf });
  assert.deepEqual(ch, { who: ['emma', 'noah'], kinds: ['Building set', 'Plush', 'Vehicle'], tags: ['bday', 'xmas'] });
  const ids = (l) => l.map((i) => i.id);
  assert.deepEqual(ids(c.toyFilter(TOYS, TAGS, { who: 'emma' })), ['lego', 'uni']);
  assert.deepEqual(ids(c.toyFilter(TOYS, TAGS, { who: 'emma', notGiven: true })), ['lego']);
  assert.deepEqual(ids(c.toyFilter(TOYS, TAGS, { tag: 'xmas' })), ['lego', 'truck']);
  assert.deepEqual(ids(c.toyFilter(TOYS, TAGS, { kind: 'Plush' })), ['uni']);
  assert.deepEqual(c.filterWords('toy', { toy: { who: 'emma', tag: 'xmas', notGiven: true } }, nameOf), ['For Emma', 'Christmas 2026', 'Not given yet']);
  assert.deepEqual(ids(c.bucketFilter(TOYS, 'toy', { toy: { who: 'noah' } }, TAGS)), ['truck']);
});

test('Toys sort: Newest bought, A to Z, For who, Price', () => {
  const ids = (l) => l.map((i) => i.id);
  assert.deepEqual(ids(c.toySort(TOYS, 'new', nameOf)), ['lego', 'truck', 'uni', 'ball']);
  assert.deepEqual(ids(c.toySort(TOYS, 'az', nameOf)), ['ball', 'truck', 'lego', 'uni']);
  assert.deepEqual(ids(c.toySort(TOYS, 'who', nameOf)), ['lego', 'uni', 'truck', 'ball']);
  assert.deepEqual(ids(c.toySort(TOYS, 'price', nameOf)), ['lego', 'truck', 'uni', 'ball']);
  const h = cvListHtml(TOYS, (r) => `[${r.id}]`, { toy: { sort: 'price', who: '', tags: TAGS, skip: ['ctag-toy'], nameOf } });
  assert.match(h, /Sort by[\s\S]*data-k="sort" data-v="price" aria-pressed="true"[\s\S]*For who[\s\S]*Emma[\s\S]*Noah[\s\S]*What kind[\s\S]*Tag[\s\S]*Birthday[\s\S]*Christmas 2026[\s\S]*Not given yet[\s\S]*\[lego\]\[truck\]\[uni\]\[ball\]/);
  assert.doesNotMatch(h, /Jump to/);
  assert.match(cvListHtml(TOYS, (r) => `[${r.id}]`, { toy: { notGiven: true, tags: TAGS, nameOf } }), /\[lego\]\[truck\]\[ball\]$/);
});

test('the toys she had tagged Toy become toys, once; books, movies and games stay', () => {
  const items = [rec('a', { name: 'Raptor', tags: ['ctag-toy'] }), rec('b', { type: 'book', name: 'Wonder', tags: ['ctag-toy'] }), rec('c', { name: 'Lamp', tags: [] }), rec('d', { type: 'toy', name: 'Car', tags: ['ctag-toy'] })];
  assert.deepEqual(c.toyChanges(items, TAGS).map((x) => [x.id, x.data.type]), [['a', 'toy']]);
  // A Toy tag merged into one she named Toys still counts.
  const merged = [{ id: 'ctag-toy', data: { name: 'Toy', kind: 'plain', mergedInto: 'mine' } }, { id: 'mine', data: { name: 'Toys', kind: 'plain' } }];
  assert.deepEqual(c.toyChanges(items, merged).map((x) => x.id), ['a']);
  assert.deepEqual(c.toyChanges(items, [{ id: 'other', data: { name: 'Plushy', kind: 'plain' } }]), []);
  // The Toys bucket alone: one she made called Toys becomes the Toys kind; a deleted Movies isn't added back.
  const mine = [{ id: 'old', data: { name: 'Toys', kind: 'plain', tags: ['ctag-toy'], order: 0 } }];
  assert.deepEqual(c.typeBucketChanges(mine, ['ctag-toy'], ['toy']).map((x) => [x.id, x.data.kind]), [['old', 'toy']]);
  assert.deepEqual(c.typeBucketChanges([], ['ctag-toy'], ['toy']).map((x) => [x.id, x.data.tags]), [['cbucket-toys', ['ctag-toy']]]);
});

test('Show in: a tap puts it in a bucket or takes it out', () => {
  const books = { id: 'cbucket-books', data: { name: 'Books', kind: 'book', tags: ['ctag-book'], order: 0 } };
  const xmasB = { id: 'bx', data: { name: 'Christmas', kind: 'plain', tags: ['xmas', 'bday'], order: 1 } };
  let d = { ...c.emptyItem('2026-12-04', ['emma']), name: 'Bear' };
  Object.assign(d, c.showIn(d, toysBucket, TAGS, true));
  assert.equal(d.type, 'toy');
  Object.assign(d, c.showIn(d, xmasB, TAGS, true));
  assert.deepEqual(d.tags, ['emma', 'xmas']);
  assert.match(cvShowInHtml(d, [toysBucket, books, xmasB], TAGS), /data-id="cbucket-books" aria-pressed="false">Books[\s\S]*data-id="cbucket-toys" aria-pressed="true">Toys[\s\S]*data-id="bx" aria-pressed="true">Christmas/);
  Object.assign(d, c.showIn(d, xmasB, TAGS, false));
  assert.deepEqual(d.tags, ['emma']);
  Object.assign(d, c.showIn(d, books, TAGS, true));
  assert.equal(d.type, 'book', 'one type at a time: a book now, out of Toys');
  Object.assign(d, c.showIn(d, books, TAGS, false));
  assert.equal(d.type, '');
  // A Toys bucket with its Toy tag: out takes the tag off too.
  d = { ...d, type: 'toy', tags: ['ctag-toy', 'emma'] };
  Object.assign(d, c.showIn(d, toysBucket, TAGS, false));
  assert.deepEqual([d.type, d.tags], ['', ['emma']]);
  assert.equal(cvShowInHtml(d, [], TAGS), '');
});
