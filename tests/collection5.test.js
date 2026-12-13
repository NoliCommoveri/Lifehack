// My Collection, part 2 (session 5, docs/COLLECTION-PLAN.md): Scan and the book lookup, Given,
// Hide given, and Gifts on a birthday, with "Who is this?" and + New contact (Jen, Nov 30).
// The math with core/collection.js; the screens with the real section files and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as c from '../public/js/core/collection.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
globalThis.confirm = () => true;
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const coll = await import('../public/js/screens/collection.js');
const rec = await import('../public/js/screens/records.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));

const T = today();
const ISBN = '9780141036144';
const tap = (act, data = {}) => coll.section.act(act, { dataset: data });
const rtap = (act, data = {}) => rec.section.act(act, { dataset: data });
const tick = () => new Promise((r) => setTimeout(r, 20));
const item = (id, d) => ({ id, table: 'collection', data: { ...c.emptyItem('2026-03-12'), ...d } });
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'coll', helper: false, editing: false, firstRun: false, settings: { collectionStarted: true },
    cItems: [], cTags: c.STARTING_TAGS.map((t) => structuredClone(t)), cBuckets: c.STARTING_BUCKETS.map((b) => structuredClone(b)), bdays: [],
    contacts: [{ id: 'p1', table: 'contacts', data: { name: 'Mia Jones', kind: 'person' } }, { id: 'd1', table: 'contacts', data: { name: 'Dr. Patel', kind: 'doctor' } }], ...patch });
}
// The Worker, faked: answers /api/book/lookup as given (or no signal when `answer` is null).
function worker(answer) {
  const asked = [];
  globalThis.fetch = async (url, init) => {
    asked.push({ url: String(url), body: init?.body && JSON.parse(init.body) });
    if (answer === null) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(answer.body ?? answer), { status: answer.status || 200, headers: { 'content-type': 'application/json' } });
  };
  return asked;
}
const NINETEEN = { found: true, isbn: ISBN, book: { title: 'Nineteen Eighty-Four', author: 'George Orwell', year: 2008, pages: 355 }, cover: '' };

test('codes: an ISBN-10 matches its ISBN-13, a UPC matches the same EAN-13, and wrong numbers are caught', () => {
  assert.deepEqual(c.readCode('978-0-14-103614-4'), { isbn: ISBN });
  assert.deepEqual(c.readCode('0141036141'), { isbn: ISBN });
  assert.deepEqual(c.readCode('036000291452'), { barcode: '0036000291452' });
  assert.deepEqual(c.readCode('4006381333931'), { barcode: '4006381333931' });
  assert.match(c.readCode('9780141036145').error, /Check the numbers/);
  assert.match(c.readCode('12345').error, /13 digits/);
  assert.match(c.readCode('').error, /Type the numbers/);
  const list = [item('a', { name: 'Raptor Roar', barcode: '036000291452' }), item('b', { name: '1984', isbn: '0141036141' })];
  assert.deepEqual(c.findByCode(list, { barcode: '0036000291452' }).map((i) => i.id), ['a']);
  assert.deepEqual(c.findByCode(list, { isbn: ISBN }).map((i) => i.id), ['b']);
  assert.deepEqual(c.alreadyHave(list, { name: 'Something else', barcode: '0036000291452' }).map((x) => x.item.id), ['a']);
});

test('an item keeps Given, year, pages and "fill in the title later"; deleting a name tag keeps Given', () => {
  const { data } = c.cleanCollItem({ name: 'Wonder', given: { to: 'ctag-mia', on: '2026-11-01' }, year: '2012', pages: '320', isbn: ISBN, lookup: 'pending' }, T);
  assert.deepEqual([data.given, data.year, data.pages, data.lookup], [{ to: 'ctag-mia', on: '2026-11-01' }, 2012, 320, 'pending']);
  assert.match(c.cleanCollItem({ name: 'x', given: { to: '', on: '2999-01-01' } }, T).error, /gave it/);
  assert.equal(c.cleanCollItem({ name: 'x', lookup: 'pending' }, T).data.lookup, '', 'pending needs an ISBN');
  assert.equal(c.cleanCollItem({ name: 'x', year: 'soon' }, T).data.year, null);
  const tags = [{ id: 'ctag-mia', data: { name: 'Mia', kind: 'person', contactId: 'p1' } }];
  const out = c.dropTag([item('i', { name: 'Wonder', tags: ['ctag-mia'], given: { to: 'ctag-mia', on: '2026-11-01' } })], [], tags, 'ctag-mia');
  assert.deepEqual(out.items[0].data.given, { to: '', on: '2026-11-01' });
});

test('Hide given: a bucket can leave out what she gave away; searching still finds it', () => {
  const tags = [{ id: 't', data: { name: 'Dinosaur', kind: 'plain' } }];
  const list = [item('a', { name: 'Raptor', tags: ['t'], given: { to: '', on: '2026-10-01' } }), item('b', { name: 'T-Rex', tags: ['t'] })];
  const b = { id: 'b', data: { name: 'Dinos', kind: 'plain', tags: ['t'], hideGiven: true } };
  assert.deepEqual(c.bucketItems(list, b, tags).map((i) => i.id), ['b']);
  assert.deepEqual(c.bucketItems(list, { ...b, data: { ...b.data, hideGiven: false } }, tags).map((i) => i.id).sort(), ['a', 'b']);
  assert.deepEqual(c.searchItems(list, 'raptor', { tags }).map((i) => i.id), ['a']);
});

test('gifts for a person: their name tag, For them, or given to them; the given ones newest first', () => {
  const tags = [{ id: 'old', data: { name: 'Mia', kind: 'person', mergedInto: 'mia' } }, { id: 'mia', data: { name: 'Mia', kind: 'person', contactId: 'p1' } }];
  const list = [item('tagged', { name: 'A', tags: ['old'] }), item('for', { name: 'B', forWho: 'mia' }), item('g1', { name: 'C', given: { to: 'mia', on: '2025-12-25' } }),
    item('g2', { name: 'D', tags: ['mia'], given: { to: 'mia', on: '2026-06-01' } }), item('other', { name: 'E' })];
  const g = c.giftsFor(list, tags, 'p1');
  assert.deepEqual(g.toGive.map((i) => i.id).sort(), ['for', 'tagged']);
  assert.deepEqual(g.given.map((i) => i.id), ['g2', 'g1']);
  assert.deepEqual(c.giftsFor(list, tags, 'nobody'), { toGive: [], wish: [], given: [] });
  assert.deepEqual(c.contactsNamed([{ id: 'p1', data: { name: 'Mia Jones' } }, { id: 'p2', data: { name: 'Mia' } }], 'mia jones').map((x) => x.id), ['p1']);
  assert.deepEqual(c.contactsNamed([{ id: 'p1', data: { name: 'Cousin Beth' } }], 'Cousin Bet').map((x) => x.id), ['p1'], 'close enough');
});

test('Scan on My Collection; a typed number she already has: "You already bought it", with its buckets', async () => {
  reset({ cItems: [item('n1', { name: 'Sunny Town', tags: ['ctag-book-nook'], barcode: '036000291452' })] });
  assert.match(coll.collHtml(), /placeholder="Type a name"[\s\S]*data-act="cScan"[^>]*>[\s\S]*Scan/);
  await tap('cScan'); // no camera here: the typing box is the way in
  assert.equal(st.screen, 'collScan');
  assert.match(coll.scanHtml(), /Or type the numbers under the barcode/);
  const asked = worker(NINETEEN);
  st.cScan.typed = '0036000291452';
  await tap('cScanType');
  assert.equal(st.cScan.status, 'have');
  assert.equal(asked.length, 0, 'what she has is found on the phone, with no signal');
  assert.match(coll.scanHtml(), /You already bought it[\s\S]*Sunny Town[\s\S]*In Book Nooks/);
});

test('a book she doesn\'t have: looked up, then Add it has the title, author, ISBN and Book tag in', async () => {
  reset();
  const asked = worker(NINETEEN);
  await tap('cScan');
  st.cScan.typed = '0141036141';
  await tap('cScanType'); await tick();
  assert.deepEqual(asked.map((a) => [a.url.endsWith('/api/book/lookup'), a.body]), [[true, { isbn: ISBN }]], 'only the ISBN is sent');
  assert.equal(st.cScan.status, 'book');
  assert.match(coll.scanHtml(), /Nineteen Eighty-Four[\s\S]*George Orwell[\s\S]*2008 · 355 pages[\s\S]*Not in your collection yet[\s\S]*Add it/);
  await tap('cScanAdd');
  assert.equal(st.screen, 'collItem');
  assert.deepEqual([st.cDraft.name, st.cDraft.author, st.cDraft.isbn, st.cDraft.year, st.cDraft.pages, st.cDraft.tags], ['Nineteen Eighty-Four', 'George Orwell', ISBN, 2008, 355, ['ctag-book']]);
  await tap('cSave');
  assert.equal(st.cItems[0].data.isbn, ISBN);
  // Scanning it again: it's hers now.
  await tap('cScan'); st.cScan.typed = ISBN; await tap('cScanType');
  assert.equal(st.cScan.status, 'have');
});

test('a book she added by hand: same title and author, and Save this barcode on it', async () => {
  reset({ cItems: [item('h', { name: 'Nineteen Eighty-Four', author: 'George Orwell', tags: ['ctag-book'] })] });
  worker(NINETEEN);
  await tap('cScan'); st.cScan.typed = ISBN; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'have');
  assert.match(coll.scanHtml(), /Save this barcode on it[\s\S]*data-act="cScanKeep" data-id="h"/);
  await tap('cScanKeep', { id: 'h' });
  assert.equal(st.cItems.find((i) => i.id === 'h').data.isbn, ISBN);
  assert.equal(st.cItems.find((i) => i.id === 'h').data.year, 2008);
  assert.doesNotMatch(coll.scanHtml(), /Save this barcode/);
});

test('no signal: save it by its number, and the title fills in by itself later', async () => {
  reset();
  worker(null);
  await tap('cScan'); st.cScan.typed = ISBN; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'offline');
  assert.match(coll.scanHtml(), /No signal[\s\S]*Save it by its number/);
  await tap('cScanAdd');
  assert.deepEqual([st.cDraft.name, st.cDraft.lookup], [c.pendingName(ISBN), 'pending']);
  assert.match(coll.itemHtml(), /Saved by its number \(9780141036144\)[\s\S]*Look it up now/);
  await tap('cSave');
  assert.equal(st.cItems[0].data.lookup, 'pending');
  // A signal again: opening My Collection looks it up once.
  worker(NINETEEN);
  coll.collHtml(); await tick(); await tick();
  const d = st.cItems[0].data;
  assert.deepEqual([d.name, d.author, d.lookup], ['Nineteen Eighty-Four', 'George Orwell', '']);
});

test('a toy\'s barcode the barcode site doesn\'t know: name it and take a photo, and the barcode is kept', async () => {
  reset();
  const asked = worker({ found: false, code: '036000291452' });
  await tap('cScan'); st.cScan.typed = '036000291452'; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'toy');
  assert.deepEqual(asked.map((a) => [a.url.replace(/^.*\/api/, '/api'), a.body]), [['/api/item/lookup', { code: '0036000291452' }]], 'only the barcode is sent');
  assert.match(coll.scanHtml(), /Name it and take a photo\. The barcode is saved/);
  await tap('cScanAdd');
  assert.deepEqual([st.cDraft.name, st.cDraft.barcode, st.cDraft.tags], ['', '0036000291452', []]);
});

// Jen, Dec 2: "do all three". A DVD or game barcode comes back with its details, like her library app.
const TS3 = { found: true, code: '786936735390', kind: 'movie', item: { title: 'Toy Story 3', year: 2010, publisher: 'Pixar', minutes: 103, category: 'Animation', summary: 'The toys go to daycare.', format: 'DVD', rating: 'G', gameKind: '' }, cover: '' };
test('a movie\'s barcode: its details come in, and Add it fills them all in', async () => {
  reset();
  worker(TS3);
  await tap('cScan'); st.cScan.typed = '786936735390'; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'found');
  const html = coll.scanHtml();
  assert.match(html, /Toy Story 3[\s\S]*DVD · 2010 · G · 103 min[\s\S]*Not in your collection yet[\s\S]*Movie details from TMDB/);
  await tap('cScanAdd');
  const d = st.cDraft;
  assert.deepEqual([d.type, d.name, d.year, d.publisher, d.minutes, d.category, d.format, d.rating, d.summary, d.barcode], ['movie', 'Toy Story 3', 2010, 'Pixar', 103, 'Animation', 'DVD', 'G', 'The toys go to daycare.', '0786936735390']);
});

test('a movie she typed in by hand: You already bought it, and Save it on saves the barcode and fills only what was empty', async () => {
  reset({ cItems: [item('m1', { name: 'Toy Story 3', type: 'movie', format: 'Blu-ray' })] });
  worker(TS3);
  await tap('cScan'); st.cScan.typed = '786936735390'; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'have');
  assert.match(coll.scanHtml(), /You already bought it[\s\S]*Save it on Toy Story 3/);
  await tap('cScanKeep', { id: 'm1' });
  const d = st.cItems[0].data;
  assert.deepEqual([d.name, d.barcode, d.format, d.year, d.minutes], ['Toy Story 3', '0786936735390', 'Blu-ray', 2010, 103]);
});

test('a game, something else, a busy barcode site, and no signal', async () => {
  reset();
  worker({ found: true, code: '045496900434', kind: 'game', item: { title: 'Wii Fit', year: null, publisher: 'Nintendo', minutes: null, category: 'Video game · Wii', summary: '', format: '', rating: '', gameKind: 'Other' }, cover: '' });
  await tap('cScan'); st.cScan.typed = '045496900434'; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'found');
  assert.match(coll.scanHtml(), /Wii Fit[\s\S]*Video game · Wii · Nintendo/);
  assert.doesNotMatch(coll.scanHtml(), /TMDB/);
  await tap('cScanAdd');
  assert.deepEqual([st.cDraft.type, st.cDraft.name, st.cDraft.gameKind, st.cDraft.category], ['game', 'Wii Fit', 'Video game', ''], 'a video game now (Jen, Dec 2)');
  assert.equal(st.cDraft.format, 'Wii', 'its console is its format');
  reset();
  worker({ found: true, code: '4006381333931', kind: 'other', item: { title: 'Staedtler Pencils' }, cover: '' });
  await tap('cScan'); st.cScan.typed = '4006381333931'; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'toy');
  assert.match(coll.scanHtml(), /It looks like Staedtler Pencils/);
  await tap('cScanAdd');
  assert.deepEqual([st.cDraft.name, st.cDraft.type], ['Staedtler Pencils', '']);
  reset();
  worker({ status: 502, body: { error: 'busy' } });
  await tap('cScan'); st.cScan.typed = '4006381333931'; await tap('cScanType'); await tick();
  assert.match(coll.scanHtml(), /barcode site is busy today/);
  reset();
  worker(null);
  await tap('cScan'); st.cScan.typed = '4006381333931'; await tap('cScanType'); await tick();
  assert.match(coll.scanHtml(), /No signal, so it can’t be looked up now/);
});

test('a book comes in with publisher, summary, category and series too', async () => {
  reset();
  worker({ ...NINETEEN, book: { ...NINETEEN.book, publisher: 'Penguin', summary: 'Winston Smith.', category: 'Fiction', series: 'Penguin Modern Classics', volume: '12' } });
  await tap('cScan'); st.cScan.typed = ISBN; await tap('cScanType'); await tick();
  await tap('cScanAdd');
  const d = st.cDraft;
  assert.deepEqual([d.name, d.publisher, d.summary, d.category, d.series, d.volume], ['Nineteen Eighty-Four', 'Penguin', 'Winston Smith.', 'Fiction', 'Penguin Modern Classics', '12']);
});

test('a helper phone that\'s only looking can scan and check, but not add', async () => {
  reset({ helper: true, editing: false });
  worker(NINETEEN);
  await tap('cScan'); st.cScan.typed = ISBN; await tap('cScanType'); await tick();
  assert.equal(st.cScan.status, 'book');
  assert.doesNotMatch(coll.scanHtml(), /data-act="cScanAdd"/);
  assert.ok(coll.section.edits.includes('cScanAdd') && coll.section.edits.includes('cScanKeep') && coll.section.edits.includes('cGift'));
});

test('Given: on the form, marked on the row and the print page, and Hide given on a bucket', async () => {
  reset({ cTags: [...c.STARTING_TAGS.map((t) => structuredClone(t)), { id: 'ctag-mia', data: { name: 'Mia', kind: 'person', contactId: 'p1' } }] });
  await tap('cNew');
  st.cDraft.name = 'Raptor Roar';
  assert.match(coll.itemHtml(), /Given away\?[\s\S]*Not given[\s\S]*Given/);
  await tap('cGiven', { v: '1' });
  assert.deepEqual(st.cDraft.given, { to: '', on: T });
  await tap('cGivenTo', { v: 'ctag-mia' });
  assert.match(coll.itemHtml(), /Given to[\s\S]*>Mia<[\s\S]*Someone else[\s\S]*The day she gave it[\s\S]*never buy it again/);
  await tap('cSave');
  assert.deepEqual(st.cItems[0].data.given, { to: 'ctag-mia', on: T });
  st.cSearch = 'raptor';
  assert.match(coll.foundHtml(), new RegExp(`Given to Mia ${T.slice(5, 7)}/${T.slice(8)}<`));
  await tap('cBucketNew');
  assert.match(coll.bucketEditHtml(), /Hide the ones given away/);
  await tap('cbHideGiven');
  assert.equal(st.cbDraft.hideGiven, true);
});

test('a birthday: Who is this? lists People, the same name first; no one picked adds them to People, not contacts; its page shows Gifts', async () => {
  reset({ screen: 'add', people: [{ id: 'pc-p1', table: 'people', data: { first: 'Mia', last: 'Jones', also: [], relation: '', kidAdult: '', contactId: 'p1' } }] });
  await rtap('addBirthday');
  assert.equal(st.screen, 'bdayEdit');
  assert.equal(st.bday.back, 'add', 'Cancel goes back to the Add screen she came from');
  Object.assign(st.bday, { first: 'mia', last: 'jones', date: '2015-04-02' });
  let h = rec.bdayEditHtml();
  assert.match(h, /First name, or what you call them[\s\S]*Middle name \(optional\)[\s\S]*Last name \(optional\)[\s\S]*Who is this\?[\s\S]*Already in People: Mia Jones[\s\S]*data-act="bdayWho" data-id="pc-p1"/);
  assert.doesNotMatch(h, /New contact|your contacts/);
  await rtap('bdayWho', { id: 'pc-p1' });
  assert.deepEqual([st.bday.first, st.bday.last], ['Mia', 'Jones'], 'picking her fills in her name');
  await rtap('bdaySave');
  assert.equal(st.screen, 'bday');
  assert.equal(st.bdays[0].data.personId, 'pc-p1');
  // As stored: no contact and no name of its own; both are worked out from its person (one place, Jen, Dec 4).
  const saved = (await storeM.get(st.bdays[0].id)).data;
  assert.deepEqual(['contactId' in saved, 'name' in saved], [false, false]);
  assert.equal(st.bdays[0].data.name, 'Mia Jones');
  assert.equal(rec.bdaysLinked()[0].data.contactId, 'p1');
  // Her page opens her page in People (Jen, Dec 4).
  assert.match(rec.bdayHtml(), /data-act="personOpen" data-id="pc-p1"[^>]*>[\s\S]*Mia Jones in People/);
  // Change keeps who it is, and a middle name reaches her person and her contact.
  await rtap('bdayChange');
  assert.equal(st.bday.pick, 'pc-p1');
  st.bday.middle = 'Rose';
  await rtap('bdaySave');
  assert.equal(rec.bdaysLinked()[0].data.contactId, 'p1');
  assert.equal(st.contacts.find((x) => x.id === 'p1').data.name, 'Mia Rose Jones');
  const nPeople = st.people.length;
  // No one picked: someone new in People, not in her contacts.
  st.screen = 'birthdays';
  await rtap('bdayNew');
  const nContacts = st.contacts.length;
  Object.assign(st.bday, { first: 'Cousin Beth', date: '1988-12-09' });
  assert.match(rec.bdayEditHtml(), /Not here yet\? Save adds them to People/);
  await rtap('bdaySave');
  assert.equal(st.contacts.length, nContacts, 'not added to her contacts');
  assert.equal(st.people.length, nPeople + 1);
  const bethP = st.people.find((p) => p.data.name === 'Cousin Beth');
  assert.equal(bethP.data.contactId, null);
  // Her page: Gifts, + Add a gift makes Beth's name tag and starts a gift For her.
  h = rec.bdayHtml();
  assert.match(h, /turns[\s\S]*Cousin Beth in People[\s\S]*Gifts[\s\S]*No gifts for them yet[\s\S]*Add a gift[\s\S]*Change this birthday/);
  // One Add a gift asks first (Jen, Dec 4): From My Collection or Something new.
  assert.match(h, new RegExp(`data-act="cGiftFrom" data-contact="${bethP.id}" data-back="bday">[\\s\\S]*Add a gift`));
  await tap('cGiftFrom', { contact: bethP.id, back: 'bday' });
  assert.equal(st.screen, 'collGift');
  assert.match(coll.section.screens.collGift.draw(), /Add a gift[\s\S]*Something from My Collection, or something new\?[\s\S]*From My Collection[\s\S]*data-act="cGift" data-contact="[^"]+" data-back="bday">[\s\S]*Something new/);
  await tap('cGift', { contact: bethP.id, back: 'bday' });
  const tag = c.personTag(st.cTags, bethP.id);
  assert.equal(tag.data.personId, bethP.id);
  assert.deepEqual([st.cDraft.forWho, st.cDraft.tags, st.cDraft.back], [tag.id, [tag.id, 'ctag-gift'], 'bday']);
  st.cDraft.name = 'Dino Dig Kit';
  await tap('cSave');
  assert.equal(st.screen, 'bday');
  assert.match(rec.bdayHtml(), /Gifts[\s\S]*Dino Dig Kit[\s\S]*Add a gift/);
});

test('Add a gift → From My Collection: her things not given yet, searched; a tap makes it For them, with Undo (Jen, Dec 4)', async () => {
  reset({ people: [{ id: 'pr', table: 'people', data: { first: 'Aunt Ruth', last: '', also: [], contactId: null, name: 'Aunt Ruth' } }] });
  st.cItems = [{ id: 'i1', table: 'collection', data: { ...c.emptyItem('2026-12-01'), name: 'Wonder' } }, { id: 'i2', table: 'collection', data: { ...c.emptyItem('2026-12-01'), name: 'Uno', wish: true } }];
  st.screen = 'bday';
  await tap('cGiftFrom', { contact: 'pr', back: 'bday' });
  await tap('cGiftList');
  let h = coll.section.screens.collGift.draw();
  assert.match(h, /From My Collection[\s\S]*Something you already have, to give Aunt Ruth[\s\S]*data-act="cGiftPick" data-id="i1"/);
  assert.doesNotMatch(h, /Uno/);
  st.cGiftQ = 'zzz'; assert.match(coll.giftRowsNow(), /Nothing by that name/); st.cGiftQ = '';
  await tap('cGiftPick', { id: 'i1' });
  assert.equal(st.screen, 'bday');
  const tag = c.personTag(st.cTags, 'pr'), w = st.cItems.find((x) => x.id === 'i1');
  assert.equal(w.data.forWho, tag.id);
  assert.match(st.undo.text, /Wonder is a gift for Aunt Ruth now/);
  await st.undo.fn();
  assert.equal(st.cItems.find((x) => x.id === 'i1').data.forWho, '');
});

test('a birthday for someone not in her contacts has Gifts too (People P2); on a helper phone the page opens, with no Change', async () => {
  reset({ helper: true, editing: false, people: [{ id: 'pr', table: 'people', data: { first: 'Aunt Ruth', last: '', also: [], contactId: null, name: 'Aunt Ruth' } }],
    bdays: [{ id: 'b1', table: 'birthdays', data: { name: 'Aunt Ruth', date: '1950-01-14', remind: {}, personId: 'pr' } }] });
  await rtap('bdayOpen', { id: 'b1' });
  assert.equal(st.screen, 'bday');
  const h = rec.bdayHtml();
  assert.match(h, /Gifts[\s\S]*No gifts for them yet/);
  assert.doesNotMatch(h, /Pick who this is from your contacts|Change this birthday|Add a gift/);
  assert.ok(rec.section.edits.includes('bdayChange'));
});

test('Wish list: added with no Bought, kept out of buckets, found by search and Scan, and I bought it moves it in', async () => {
  reset({ cItems: [item('n1', { name: 'Sunny Town', tags: ['ctag-book-nook'], barcode: '036000291452' })] });
  assert.match(coll.collHtml(), /data-act="cWish"[\s\S]*Wish list[\s\S]*0[\s\S]*Book Nooks/);
  await tap('cWish');
  assert.equal(st.screen, 'collWish');
  assert.match(coll.wishHtml(), /Nothing on your Wish list yet[\s\S]*Add to my Wish list/);
  await tap('cNew', { wish: '1' });
  assert.equal(st.cDraft.wish, true);
  let h = coll.itemHtml();
  assert.match(h, /I bought it[\s\S]*aria-pressed="true">On my Wish list[\s\S]*Where to look \(optional\)/);
  assert.doesNotMatch(h, /data-itf="bought"|Given away\?|Done\?/);
  Object.assign(st.cDraft, { name: 'Magic Bookstore', tags: ['ctag-book-nook'], barcode: '4006381333931' });
  await tap('cSave');
  assert.equal(st.screen, 'collWish');
  const w = st.cItems.find((i) => i.data.name === 'Magic Bookstore');
  assert.deepEqual([w.data.wish, w.data.bought], [true, '']);
  assert.match(coll.wishHtml(), /Magic Bookstore[\s\S]*On your Wish list[\s\S]*data-act="cBought"/);
  assert.match(coll.collHtml(), /Wish list<\/span><span class="small">1</);
  const bk = st.cBuckets[0];
  assert.deepEqual(c.bucketItems(st.cItems, bk, st.cTags).map((i) => i.data.name), ['Sunny Town'], 'not in Book Nooks until she buys it');
  // In the store: Scan says it's on her Wish list.
  await tap('cScan'); st.cScan.typed = '4006381333931'; await tap('cScanType');
  assert.equal(st.cScan.status, 'wish');
  assert.match(coll.scanHtml(), /It's on your Wish list[\s\S]*Magic Bookstore[\s\S]*I bought it/);
  await tap('cBought', { id: w.id });
  const now = st.cItems.find((i) => i.id === w.id).data;
  assert.deepEqual([now.wish, now.bought], [false, T]);
  assert.deepEqual(c.bucketItems(st.cItems, bk, st.cTags).map((i) => i.data.name).sort(), ['Magic Bookstore', 'Sunny Town']);
  // A scan now says she bought it.
  await tap('cScan'); st.cScan.typed = '4006381333931'; await tap('cScanType');
  assert.equal(st.cScan.status, 'have');
});

test('adding something that is on the Wish list asks "Did you find it?", and Yes moves the Wish list one in', async () => {
  reset({ cItems: [item('w1', { name: 'Raptor Roar', wish: true, bought: '' })] });
  await tap('cNew');
  st.cDraft.name = 'Raptor Roar';
  await tap('cSave');
  assert.match(coll.itemHtml(), /Raptor Roar is on your Wish list\. Did you find it\?[\s\S]*Yes, I bought it[\s\S]*Add another/);
  await tap('cBought', { id: 'w1', done: '1' });
  assert.equal(st.screen, 'coll');
  assert.equal(st.cItems.length, 1);
  assert.deepEqual([st.cItems[0].data.wish, st.cItems[0].data.bought], [false, T]);
});

test('Completed: only once a kit is Done, and the day is optional', async () => {
  reset();
  await tap('cNew', { bucket: 'cbucket-book-nooks' });
  st.cDraft.name = 'Cat Café Corner';
  assert.doesNotMatch(coll.itemHtml(), /Completed/);
  await tap('cDone', { v: '1' });
  assert.match(coll.itemHtml(), /Completed \(optional\)[^>]*>[^<]*<input[^>]*data-itf="doneOn" value="\d{4}-/);
  assert.equal(c.cleanCollItem({ name: 'x', done: 'yes' }, T).data.done, 'yes', 'done with the day left empty');
  st.cDraft.done = 'yes';
  await tap('cSave');
  st.cSearch = 'cat';
  let h = coll.foundHtml();
  assert.match(h, /Done<\/span>/);
  assert.doesNotMatch(h, /Completed/, 'no day, so no Completed line');
  st.cItems[0].data.done = '2026-11-02';
  h = coll.foundHtml();
  assert.match(h, /Bought \d\d\/\d\d\/\d{4} · Completed 11\/02\/2026/);
});

test('a birthday\'s Gifts include what she\'s looking for for them, under Wish list', () => {
  const tags = [{ id: 'mia', data: { name: 'Mia', kind: 'person', contactId: 'p1' } }];
  const g = c.giftsFor([item('a', { name: 'Lego set', tags: ['mia'], wish: true, bought: '' }), item('b', { name: 'Plushy', tags: ['mia'] })], tags, 'p1');
  assert.deepEqual([g.toGive.map((i) => i.id), g.wish.map((i) => i.id)], [['b'], ['a']]);
});

test('Given to and Lent to pick from everyone in People; a pick gets their name tag (Jen, Dec 4)', async () => {
  reset({ people: [{ id: 'pA', table: 'people', data: { first: 'Ashley', last: 'Keown', also: [], contactId: null, name: 'Ashley Keown' } }] });
  st.cItems = [item('i1', { name: 'Wonder' })];
  await tap('cOpen', { id: 'i1', back: 'coll' });
  await tap('cGiven', { v: '1' });
  let h = coll.section.screens.collItem.draw();
  assert.match(h, /Given to[\s\S]*Someone else[\s\S]*id="cWhoGiven"[^>]*placeholder="Find someone in People"/);
  st.cWhoQ = { given: 'ash' };
  assert.match(coll.whoListNow('given'), /data-act="cGivenTo" data-p="pA">Ashley Keown</);
  st.cWhoQ = { given: 'zzz' };
  assert.match(coll.whoListNow('given'), /No one by that name in People/);
  await tap('cGivenTo', { p: 'pA' });
  const tag = c.personTag(st.cTags, 'pA');
  assert.equal(tag.data.personId, 'pA');
  assert.equal(st.cDraft.given.to, tag.id);
  assert.equal(st.cWhoQ.given, '');
  assert.match(coll.section.screens.collItem.draw(), new RegExp(`data-act="cGivenTo" data-v="${tag.id}" aria-pressed="true">Ashley<`));
  // Lent to, the same way; their tag is used again, not made twice.
  await tap('cGiven', { v: '' }); await tap('cLent', { v: '1' });
  await tap('cLentTo', { p: 'pA' });
  assert.equal(st.cDraft.lent.to, tag.id);
  assert.equal(st.cTags.filter((t) => t.data.personId === 'pA').length, 1);
});

test('Gifts given and Lent out on My Collection, only when there is one; grouped by bucket, each opens its page (Jen, Dec 4)', async () => {
  reset();
  st.cItems = [item('i1', { name: 'Wonder' })];
  assert.doesNotMatch(coll.section.screens.coll.draw(), /Gifts given|Lent out/);
  st.cItems = [item('i1', { name: 'Wonder', type: 'book', given: { to: '', on: '2026-07-04' } }), item('i2', { name: 'Uno', lent: { to: '', on: '2026-11-15' } }), item('i3', { name: 'Clue', given: { to: 'ctag-mia', on: '2026-08-01' } })];
  st.cTags = [...st.cTags, { id: 'ctag-mia', data: { name: 'Mia', kind: 'person', contactId: 'p1' } }];
  st.cBuckets = [...st.cBuckets, { id: 'bk', table: 'collection_buckets', data: { name: 'Books', kind: 'book', tags: [], color: 't-yellow', order: 9 } }];
  const h = coll.section.screens.coll.draw();
  assert.match(h, /data-act="cShowGL" data-v="given"><span class="what">Gifts given<\/span><span class="muted">2<\/span>[\s\S]*data-act="cShowGL" data-v="lent"><span class="what">Lent out<\/span><span class="muted">1<\/span>[\s\S]*id="cSearch"/);
  await tap('cShowGL', { v: 'given' });
  assert.equal(st.screen, 'collGL');
  const g = coll.section.screens.collGL.draw();
  // Gifts given: by who she gave them to (Jen, Dec 4); no one picked is Someone else, last.
  assert.match(g, /Gifts given[\s\S]*Mia Jones[\s\S]*data-act="cOpen" data-id="i3" data-back="collGL"[\s\S]*Someone else[\s\S]*data-id="i1"/);
  assert.doesNotMatch(g, /Uno/);
  await tap('cShowGL', { v: 'lent' });
  // Lent out stays by bucket.
  assert.match(coll.section.screens.collGL.draw(), /Lent out[\s\S]*Not in a bucket[\s\S]*Uno/);
});

test('a name tag reads as Also called, else their first name; search finds every name (Jen, Dec 4)', () => {
  const people = [{ id: 'pR', data: { first: 'Robert', last: 'Smith', name: 'Robert Smith', also: ['Bobby'], kind: 'person' } }, { id: 'pA', data: { first: 'Ashley', last: 'Keown', name: 'Ashley Keown', also: [], kind: 'person' } }, { id: 'd1', data: { name: 'Dr. Patel', kind: 'doctor' } }];
  const tags = [{ id: 'tR', data: { name: 'Robert Smith', kind: 'person', personId: 'pR' } }, { id: 'tA', data: { name: 'Ashley Keown', kind: 'person', personId: 'pA' } }, { id: 'tD', data: { name: 'Dr. Patel', kind: 'person', contactId: 'd1' } }];
  assert.deepEqual(tags.map((t) => c.tagName(t, people)), ['Bobby', 'Ashley', 'Dr. Patel']);
  const items = [{ id: 'i1', data: { name: 'Lego', tags: ['tR'] } }, { id: 'i2', data: { name: 'Uno', tags: ['tA'] } }];
  for (const q of ['bobby', 'robert', 'smith']) assert.deepEqual(c.searchItems(items, q, { tags, contacts: people }).map((r) => r.id), ['i1'], q);
  assert.deepEqual(c.searchItems(items, 'keown', { tags, contacts: people }).map((r) => r.id), ['i2']);
});

test('Lent to them: Lend something asks From My Collection or Something new; both end up under Lent to them (Jen, Dec 4)', async () => {
  reset({ people: [{ id: 'pA', table: 'people', data: { first: 'Ashley', last: 'Keown', also: [], contactId: null, name: 'Ashley Keown' } }] });
  st.cItems = [item('i1', { name: 'Wonder' }), item('i2', { name: 'Uno', lent: { to: '', on: '2026-11-01' } })];
  st.screen = 'person';
  assert.match(coll.lentHtml('pA'), /Lent to them[\s\S]*Nothing lent to them\.[\s\S]*data-act="cLendFrom" data-contact="pA" data-back="person">[\s\S]*Lend something/);
  await tap('cLendFrom', { contact: 'pA', back: 'person' });
  assert.match(coll.section.screens.collGift.draw(), /Lend something[\s\S]*Something from My Collection, or something new\?[\s\S]*data-act="cLendNew"/);
  await tap('cGiftList');
  const h = coll.section.screens.collGift.draw();
  assert.match(h, /to lend Ashley Keown[\s\S]*data-id="i1"/);
  assert.doesNotMatch(h, /Uno/); // already lent
  await tap('cGiftPick', { id: 'i1' });
  assert.equal(st.screen, 'person');
  const tag = c.personTag(st.cTags, 'pA');
  assert.deepEqual(st.cItems.find((x) => x.id === 'i1').data.lent, { to: tag.id, on: st.cItems.find((x) => x.id === 'i1').data.lent.on });
  assert.match(st.undo.text, /Wonder is lent to Ashley Keown now/);
  assert.match(coll.lentHtml('pA'), /Lent to them[\s\S]*Wonder/);
  // Something new: Add something, already lent to them.
  await tap('cLendFrom', { contact: 'pA', back: 'person' });
  await tap('cLendNew', { contact: 'pA', back: 'person' });
  assert.equal(st.screen, 'collItem');
  assert.equal(st.cDraft.lent.to, tag.id);
  st.cDraft.name = 'Ticket to Ride';
  await tap('cSave');
  assert.equal(st.screen, 'person');
  assert.match(coll.lentHtml('pA'), /Ticket to Ride[\s\S]*Wonder/);
});

// Scan when the camera can't open (Jen, Dec 13): said on the screen with Try the camera again.
test('Scan: a camera that cannot open says why, with Try the camera again', async () => {
  const { cvScanCamHtml } = await import('../public/js/screens/collview.js');
  assert.equal(cvScanCamHtml('', 'x'), '');
  const blocked = cvScanCamHtml('blocked', 'lifehack.immotus.app');
  assert.match(blocked, /isn’t allowed to use the camera/);
  assert.match(blocked, /Site settings, Camera, and allow lifehack\.immotus\.app/);
  assert.match(blocked, /Apps, Chrome, Permissions, Camera, and pick Allow only while using the app/);
  assert.match(blocked, /Try the camera again/);
  assert.match(cvScanCamHtml('reader', 'x'), /barcode reader didn’t load/);
  assert.doesNotMatch(cvScanCamHtml('nocam', 'x'), /Try the camera again/);
  assert.match(cvScanCamHtml('what', 'x'), /The camera didn’t open/);
});
