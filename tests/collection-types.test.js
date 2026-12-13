// My Collection's Books, Movies and Games, Lent to, and Add many at once (Jen, Dec 2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as c from '../public/js/core/collection.js';

const TODAY = '2026-12-02';
const rec = (id, data) => ({ id, data: { ...c.emptyItem('2026-01-01'), ...data } });

test('only the title is needed; each type keeps its own details, others are dropped', () => {
  const m = c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'movie', name: ' The Princess Bride ', format: 'DVD', rating: 'PG', minutes: '98', year: '1987', publisher: '20th Century Fox', gameKind: 'Board', players: '2' }, TODAY);
  assert.equal(m.data.name, 'The Princess Bride');
  assert.deepEqual([m.data.type, m.data.format, m.data.rating, m.data.minutes, m.data.year, m.data.publisher], ['movie', 'DVD', 'PG', 98, 1987, '20th Century Fox']);
  assert.deepEqual([m.data.gameKind, m.data.players], ['', ''], "a movie doesn't keep game details");
  const g = c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'game', name: 'Uno', gameKind: 'Card', players: '2 to 10', ages: '7+', format: 'DVD' }, TODAY);
  assert.deepEqual([g.data.gameKind, g.data.players, g.data.ages, g.data.format], ['Card', '2 to 10', '7+', '']);
  assert.ok(c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'book', name: 'Wonder' }, TODAY).data, 'nothing else needed');
  assert.match(c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'book', name: '' }, TODAY).error, /Type a name/);
});

test('an item with an ISBN from before types counts as a book; the short line under each name', () => {
  assert.equal(c.itemType({ isbn: '9780375869020' }), 'book');
  assert.equal(c.itemType({ type: 'game' }), 'game');
  assert.equal(c.detailLine({ type: 'book', author: 'R. J. Palacio', year: 2012 }), 'R. J. Palacio · 2012');
  assert.equal(c.detailLine({ type: 'movie', format: 'DVD', year: 1987 }), 'DVD · 1987');
  assert.equal(c.detailLine({ type: 'game', gameKind: 'Board', players: '2 to 5' }), 'Board · 2 to 5 players');
});

test('Lent to: who and the day; never after today; not on something given away', () => {
  const l = c.cleanCollItem({ ...c.emptyItem(TODAY), name: 'Wonder', lent: { to: 'ctag-beth', on: '2026-11-15' } }, TODAY);
  assert.deepEqual(l.data.lent, { to: 'ctag-beth', on: '2026-11-15' });
  assert.match(c.cleanCollItem({ ...c.emptyItem(TODAY), name: 'Wonder', lent: { to: '', on: '2026-12-25' } }, TODAY).error, /lent it/);
  assert.equal(c.cleanCollItem({ ...c.emptyItem(TODAY), name: 'Wonder', given: { to: '', on: TODAY }, lent: { to: '', on: TODAY } }, TODAY).data.lent, null);
  // Deleting a person's tag leaves it lent to someone else.
  const out = c.dropTag([rec('i1', { name: 'Wonder', lent: { to: 'ctag-beth', on: TODAY } })], [], [{ id: 'ctag-beth', data: { name: 'Beth', kind: 'person' } }], 'ctag-beth');
  assert.deepEqual(out.items[0].data.lent, { to: '', on: TODAY });
});

test('Books, Movies and Games buckets show every item of their type, plus their tags; added once', () => {
  const tags = [{ id: 'ctag-book', data: { name: 'Book', kind: 'plain' } }];
  const books = { id: 'b', data: { name: 'Books', kind: 'book', tags: ['ctag-book'] } };
  assert.ok(c.inBucket(rec('1', { type: 'book', name: 'A' }), books, tags));
  assert.ok(c.inBucket(rec('2', { name: 'B', tags: ['ctag-book'] }), books, tags));
  assert.ok(!c.inBucket(rec('3', { type: 'movie', name: 'C' }), books, tags));
  assert.ok(c.cleanBucket({ name: 'Movies', kind: 'movie', tags: [] }).data, 'no tags needed');
  assert.match(c.cleanBucket({ name: 'Toys', kind: 'plain', tags: [] }).error, /Pick at least one tag/);
  // Added once: her own "Books" bucket becomes the Books kind; Movies and Games are new.
  const mine = [{ id: 'old', data: { name: 'Books', kind: 'plain', tags: ['ctag-book'], order: 0 } }];
  const ch = c.typeBucketChanges(mine, ['ctag-book']);
  assert.deepEqual(ch.map((x) => [x.id, x.data.kind]), [['old', 'book'], ['cbucket-movies', 'movie'], ['cbucket-games', 'game'], ['cbucket-toys', 'toy']]);
  assert.deepEqual(c.typeBucketChanges([...mine.map((b) => ({ ...b, data: { ...b.data, kind: 'book' } })), ...ch.slice(1)], ['ctag-book']), []);
});

test('categories she has used, all of them A to Z, and tapping one adds or takes it off', () => {
  const items = [rec('1', { type: 'book', category: 'Mystery, Family' }), rec('2', { type: 'book', category: 'Mystery' }), rec('3', { type: 'movie', category: 'Comedy' })];
  assert.deepEqual(c.pastCategories(items, 'book'), ['Family', 'Mystery']);
  // No limit (Jen, Dec 13): a genre used once shows with the rest; "mystery" is the same as "Mystery".
  const many = ['Western', 'Action', 'Drama', 'Horror', 'Comedy', 'Family', 'Musical', 'Sci-fi', 'Romance', 'Anime', 'Documentary', 'mystery', 'Mystery'].map((g, i) => rec('m' + i, { type: 'movie', category: g }));
  assert.deepEqual(c.pastCategories(many, 'movie'), ['Action', 'Anime', 'Comedy', 'Documentary', 'Drama', 'Family', 'Horror', 'Musical', 'Mystery', 'Romance', 'Sci-fi', 'Western']);
  assert.equal(c.toggleCategory('Mystery', 'Family'), 'Mystery, Family');
  assert.equal(c.toggleCategory('Mystery, Family', 'mystery'), 'Family');
});

test('Add many at once: the list from Claude, checked; what she has starts unticked', () => {
  const have = [rec('w', { type: 'book', name: 'Wonder', author: 'R. J. Palacio', isbn: '9780375869020' }), rec('t', { type: 'game', name: 'Ticket to Ride' })];
  const list = [
    { type: 'book', title: 'Wonder', author: 'R J Palacio', isbn: '0375869026' }, // ISBN-10 of the same book
    { type: 'book', name: 'Little House on the Prairie', author: 'Laura Ingalls Wilder', year: 1935, pages: 335 },
    { type: 'movie', name: 'Anne of Green Gables', format: 'DVD', barcode: '794043478027' },
    { type: 'game', name: 'Ticket to Ride' },
    { type: 'game', name: 'Scrabble', tags: ['ctag-nope'] },
    { type: 'game', name: 'Scrabble' }, // twice in the list
    { name: '' }, 'not a thing',
  ];
  const r = c.readImport(JSON.stringify({ items: list }), have, TODAY, { liveTagIds: [] });
  assert.equal(r.skipped, 2);
  assert.deepEqual(r.rows.map((x) => [x.data.name, x.have ? (x.have.id.startsWith('import-') ? 'list' : x.have.id) : '']), [
    ['Wonder', 'w'], ['Little House on the Prairie', ''], ['Anne of Green Gables', ''], ['Ticket to Ride', 't'], ['Scrabble', ''], ['Scrabble', ''],
  ]);
  assert.deepEqual(r.rows.map((x) => x.copy), [false, false, false, false, false, true], 'twice in one list is two copies (Jen, Dec 2)');
  assert.equal(r.rows[0].data.isbn, '9780375869020');
  assert.equal(r.rows[2].data.barcode, '0794043478027', 'kept so a scan finds it');
  assert.deepEqual(r.rows[4].data.tags, [], 'tags she doesn\'t have are left off');
  assert.equal(r.rows[1].data.bought, TODAY);
  assert.match(c.readImport('not json', [], TODAY).error, /isn’t the list from Claude/);
  assert.match(c.readImport('[]', [], TODAY).error, /empty/);
});

// Jen, Dec 2: Scan looks books, movies and games up like her library app.
test('a looked-up book, movie or game fills only what is empty, and its line on Scan', async () => {
  const c = await import('../public/js/core/collection.js');
  const x = { ...c.emptyItem('2026-12-02'), name: '', format: 'Blu-ray' };
  c.applyLooked(x, { type: 'movie', title: 'Toy Story 3', year: 2010, format: 'DVD', rating: 'G', minutes: 103, summary: 'Toys.' });
  assert.deepEqual([x.name, x.type, x.year, x.format, x.rating, x.minutes, x.summary], ['Toy Story 3', 'movie', 2010, 'Blu-ray', 'G', 103, 'Toys.']);
  const y = { ...c.emptyItem('2026-12-02'), name: 'My name', type: 'game' };
  c.applyLooked(y, { type: 'movie', title: 'Other' });
  assert.deepEqual([y.name, y.type], ['My name', 'game']);
  const p = { ...c.emptyItem('2026-12-02'), isbn: '9780141036144', name: c.pendingName('9780141036144'), lookup: 'pending' };
  c.applyLooked(p, { type: 'book', title: '1984', publisher: 'Penguin' });
  assert.deepEqual([p.name, p.publisher, p.lookup], ['1984', 'Penguin', '']);
  assert.equal(c.lookedLine({ type: 'book', year: 2012, pages: 320 }), '2012 · 320 pages');
  assert.equal(c.lookedLine({ type: 'movie', format: 'DVD', year: 2010, rating: 'G', minutes: 103 }), 'DVD · 2010 · G · 103 min');
  assert.equal(c.lookedLine({ type: 'game', category: 'Video game · Wii', publisher: 'Nintendo' }), 'Video game · Wii · Nintendo');
  assert.equal(c.lookedLine({ type: 'game', gameKind: 'Board', publisher: 'Hasbro' }), 'Board game · Hasbro');
  // A video game's row says its console, not Other.
  assert.equal(c.detailLine({ type: 'game', gameKind: 'Other', category: 'Video game · Wii' }), 'Video game · Wii');
  assert.equal(c.detailLine({ type: 'game', gameKind: 'Board', players: '2-4' }), 'Board · 2-4 players');
});

// ---- Copies, A to Z, Animated, video games (Jen, Dec 2) ----
test('copies: the same type, title and year; the format can differ; sequels and remakes are not copies', () => {
  const list = [
    rec('a1', { type: 'movie', name: 'Aladdin', year: 1992, format: 'Blu-ray', note: 'Diamond Edition' }),
    rec('a2', { type: 'movie', name: 'Aladdin', year: 1992, format: 'DVD' }),
    rec('a3', { type: 'movie', name: 'Aladdin: The Return of Jafar', year: 1994, format: 'DVD' }),
    rec('c1', { type: 'movie', name: "Charlotte's Web", year: 1973 }),
    rec('c2', { type: 'movie', name: "Charlotte's Web", year: 2006 }),
    rec('g1', { type: 'game', name: 'Cars', gameKind: 'Video game', format: 'PlayStation 2' }),
    rec('m1', { type: 'movie', name: 'Cars', year: 2006 }),
    rec('b1', { type: 'book', name: 'Wonder', author: 'R. J. Palacio', format: 'Hardcover' }),
    rec('b2', { type: 'book', name: 'Wonder', format: 'Paperback' }),
    rec('w1', { type: 'movie', name: 'Aladdin', wish: true }),
  ];
  const g = c.groupCopies(list);
  assert.deepEqual(g.map((x) => x.copies.map((y) => y.id).join('+')), ['a1+a2', 'a3', 'c1', 'c2', 'g1', 'm1', 'b1+b2', 'w1']);
  assert.deepEqual(c.copiesOf(list, list[1]).map((x) => x.id), ['a1', 'a2']);
  assert.equal(c.copyLine(list[0].data), 'Blu-ray · Diamond Edition');
  assert.equal(c.copyLine({ type: 'game', gameKind: 'Other', category: 'Video game · Wii' }), 'Wii');
});

test('A to Z: "The", "A" and "An" don\'t count, numbers under #, letters for Jump to', () => {
  const list = ['The Lion King', 'Aladdin', '101 Dalmatians', 'A Bug\'s Life', 'Zootopia', 'Bambi'].map((name, n) => rec('x' + n, { type: 'movie', name }));
  const names = c.byName(list).map((r) => r.data.name);
  assert.deepEqual(names, ['101 Dalmatians', 'Aladdin', 'Bambi', 'A Bug\'s Life', 'The Lion King', 'Zootopia']);
  assert.deepEqual(c.byLetter(c.groupCopies(c.byName(list))).map((p) => `${p.letter}${p.groups.length}`), ['#1', 'A1', 'B2', 'L1', 'Z1']);
});

test('Animated or Live action on a movie only; the filter; video games keep their console', () => {
  const m = c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'movie', name: 'Bambi', animated: true }, TODAY).data;
  assert.equal(m.animated, true);
  assert.equal(c.detailLine({ ...m, format: 'DVD', year: 1942 }), 'Animated · DVD · 1942');
  assert.equal(c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'game', name: 'Uno', animated: true }, TODAY).data.animated, null);
  const list = [rec('a', { type: 'movie', name: 'A', animated: true }), rec('b', { type: 'movie', name: 'B', animated: false }), rec('n', { type: 'movie', name: 'N' })];
  assert.deepEqual(c.animatedFilter(list, 'yes').map((x) => x.id), ['a']);
  assert.deepEqual(c.animatedFilter(list, 'no').map((x) => x.id), ['b']);
  assert.equal(c.animatedFilter(list, '').length, 3);
  // A video game from before Video game was a kind reads as one, with its console as the format.
  const g = c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'game', name: 'Wii Fit', gameKind: 'Other', category: 'Video game · Wii' }, TODAY).data;
  assert.deepEqual([g.gameKind, g.format, g.category], ['Video game', 'Wii', '']);
  assert.equal(c.detailLine(g), 'Video game · Wii');
  assert.equal(c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'game', name: 'Uno', gameKind: 'Card', format: 'Wii' }, TODAY).data.format, '');
  assert.equal(c.cleanCollItem({ ...c.emptyItem(TODAY), type: 'book', name: 'Wonder', format: 'Paperback' }, TODAY).data.format, 'Paperback');
});

test('Add many at once: one she has in another format is another copy, ticked; the same format is hers already', () => {
  const have = [rec('d', { type: 'movie', name: 'Aladdin', year: 1992, format: 'DVD' })];
  const r = c.readImport(JSON.stringify([
    { type: 'movie', name: 'Aladdin', year: 1992, format: 'Blu-ray', animated: true },
    { type: 'movie', name: 'Aladdin', year: 1992, format: 'DVD' },
  ]), have, TODAY);
  assert.deepEqual(r.rows.map((x) => [x.have?.id || '', x.copy]), [['', true], ['d', false]]);
  assert.equal(r.rows[0].data.animated, true);
});

// Jen, Dec 2: her shelves come in batches, with duplicates, remakes and Wish list finds.
test('Add many at once: each thing she has counts once, a remake is new, a Wish list find moves in', () => {
  const have = [
    rec('f', { type: 'movie', name: 'Frozen', year: 2013, format: 'DVD' }),
    rec('j', { type: 'movie', name: 'The Jungle Book', year: 1967, format: 'DVD', animated: true }),
    rec('w', { type: 'movie', name: 'Frozen II', year: 2019, wish: true, note: 'For Beth' }),
  ];
  const r = c.readImport(JSON.stringify([
    { type: 'movie', name: 'Frozen', year: 2013, format: 'DVD' },
    { type: 'movie', name: 'Frozen', year: 2013, format: 'DVD', note: 'A second copy' },
    { type: 'movie', name: 'The Jungle Book', year: 2016, format: 'Blu-ray', animated: false },
    { type: 'movie', name: 'Frozen II', year: 2019, format: 'Blu-ray', minutes: 103 },
  ]), have, TODAY);
  assert.deepEqual(r.rows.map((x) => [x.have?.id || '', x.copy, x.wish?.id || '']), [['f', false, ''], ['', true, ''], ['', false, ''], ['', false, 'w']]);
  const found = c.importFound(have[2].data, r.rows[3].data, TODAY);
  assert.deepEqual([found.wish, found.bought, found.format, found.minutes, found.note], [false, TODAY, 'Blu-ray', 103, 'For Beth']);
});

// Jen, Dec 2: a list of 800 froze a phone. The quick check gives the same answers as alreadyHave.
test('haveIndex finds what alreadyHave finds, in the same order', () => {
  const names = ['Toy Story', 'Toy Story 2', 'The Lion King', 'Frozen', 'Frozen II', 'Aladdin', 'Aladin', '101 Dalmatians', '102 Dalmatians', 'Cars', 'Wonder'];
  const items = names.map((n, i) => rec('i' + i, { type: i % 3 ? 'movie' : 'book', name: n, author: i % 2 ? 'Someone' : '', isbn: i === 10 ? '9780375869020' : '' }));
  const have = c.haveIndex(items);
  for (const n of [...names, 'Lion King', 'toy story', 'Frozn', 'Aladdinn', '103 Dalmatians', 'Car', 'Nothing like it']) for (const author of ['', 'Someone']) for (const isbn of ['', '0375869026']) {
    const cand = { name: n, author, isbn }, ids = (l) => l.map((x) => [x.item.id, x.why]);
    assert.deepEqual(ids(have(cand, 'i3')), ids(c.alreadyHave(items, cand, 'i3')), `${n} / ${author} / ${isbn}`);
  }
});

// Jen, Dec 2: a list with more details updates what she already added.
test('Add many at once updates the ones she has: fill in what is missing, or replace', () => {
  const have = [
    rec('f', { type: 'movie', name: 'Frozen', year: 2013, format: 'DVD', rating: 'G', note: 'Mine' }),
    rec('c', { type: 'movie', name: 'Cars', year: 2006, format: 'DVD', rating: 'G', minutes: 117, publisher: 'Disney · Pixar' }),
    rec('a', { type: 'movie', name: 'Aladin', format: 'DVD' }), // a close name, not the same thing
  ];
  const r = c.readImport(JSON.stringify([
    { type: 'movie', name: 'Frozen', year: 2013, format: 'DVD', rating: 'PG', minutes: 102, note: 'From the list' },
    { type: 'movie', name: 'Cars', year: 2006, format: 'DVD', rating: 'G', minutes: 117 },
  ]), have, TODAY);
  assert.deepEqual(r.rows.map((x) => [x.have.id, x.fill, x.replace]), [['f', ['minutes'], ['minutes', 'rating']], ['c', [], []]]);
  assert.deepEqual(r.rows.map((x) => c.importStartsOn(x)), [true, false], 'nothing new: no box, not ticked');
  assert.equal(c.changeWords(r.rows[0].data, ['minutes', 'rating', 'publisher', 'year']), 'Running time, Rating and 2 more');
  const filled = c.importChanges(have[0].data, r.rows[0].data, 'fill').data, replaced = c.importChanges(have[0].data, r.rows[0].data, 'replace').data;
  assert.deepEqual([filled.rating, filled.minutes, filled.note], ['G', 102, 'Mine'], 'fill keeps what she typed');
  assert.deepEqual([replaced.rating, replaced.minutes, replaced.note, replaced.name], ['PG', 102, 'Mine', 'Frozen'], 'replace keeps her note and name');
  const close = c.readImport(JSON.stringify([{ type: 'movie', name: 'Aladdin', format: 'DVD', rating: 'G' }]), [have[2]], TODAY).rows[0];
  assert.deepEqual([close.have?.id, close.fill], ['a', []], 'a close name is never updated');
});

// Jen, Dec 2: Games filter by kind and console; consoles are short in lists; print follows the filters.
test('Games: What kind?, Which console?, short console names, and the filters in words', () => {
  const g = (id, d) => rec(id, { type: 'game', ...d });
  const list = [g('a', { name: 'Ticket to Ride', gameKind: 'Board' }), g('b', { name: 'Wii Fit', gameKind: 'Video game', format: 'Wii' }), g('c', { name: 'For Honor', gameKind: 'Video game', format: 'PlayStation 4' }),
    g('d', { name: 'Old one', gameKind: 'Other', category: 'Video game · PlayStation 2' }), rec('e', { type: 'movie', name: 'Frozen', animated: true })];
  assert.deepEqual(c.gameKindsIn(list), ['Board', 'Video game']);
  assert.deepEqual(c.consolesIn(list), ['PlayStation 2', 'PlayStation 4', 'Wii'], 'A to Z by the short name');
  assert.deepEqual(c.gameFilter(list, { kind: 'Video game' }).map((i) => i.id), ['b', 'c', 'd']);
  assert.deepEqual(c.gameFilter(list, { kind: 'Video game', console: 'PlayStation 4' }).map((i) => i.id), ['c']);
  assert.deepEqual(c.bucketFilter(list, 'movie', { anim: 'yes' }).map((i) => i.id), ['e']);
  assert.equal(c.detailLine(list[2].data), 'Video game · PS4');
  assert.deepEqual(c.filterWords('game', { gameKind: 'Video game', console: 'PlayStation 2' }), ['Video game', 'PS2']);
  assert.deepEqual(c.filterWords('movie', { anim: 'no' }), ['Live action']);
});
