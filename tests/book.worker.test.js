// Book lookup for My Collection (session 5): POST /api/book/lookup, the cache, the cover guard, /ops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';
import { isbn13, lookupBook, readGoogle, readOpenLibrary, CACHE_FOR } from '../worker/src/book.js';

const ORIGIN = 'https://lifehack.immotus.app';
const ISBN = '9780141036144';
const OL = `https://openlibrary.org/api/books?bibkeys=ISBN:${ISBN}&format=json&jscmd=data`;
const GB = `https://www.googleapis.com/books/v1/volumes?q=isbn:${ISBN}`;
const JPEG = new Uint8Array(4000).fill(7);

// A fake internet: each address answers as given; everything else is a 404. Records what was asked.
function net(pages) {
  const seen = [];
  const fn = async (u) => {
    seen.push(String(u));
    const p = pages[String(u)];
    if (!p) return new Response('no', { status: 404 });
    if (p.redirect) return new Response(null, { status: 302, headers: { location: p.redirect } });
    if (p.fail) throw new Error('network');
    return new Response(p.body, { headers: { 'content-type': p.type || 'application/json' } });
  };
  return { fn, seen };
}
const OL_ANSWER = { ['ISBN:' + ISBN]: { title: 'Nineteen Eighty-Four', authors: [{ name: 'George Orwell' }], publish_date: 'June 2008', number_of_pages: 355, cover: { medium: 'https://covers.openlibrary.org/b/id/1-M.jpg' } } };
async function setup(pages) {
  const n = net(pages);
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: ORIGIN, importFetch: n.fn, importResolve: async () => ['93.184.216.34'] };
  await applyPending(env.DB);
  const call = async (path, { token, body } = {}) => {
    const h = { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Setup-Secret': 's3cret' };
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await worker.fetch(new Request('https://api.example' + path, { method: 'POST', headers: h, body }), env);
    return { status: res.status, data: await res.json() };
  };
  const hh = await call('/api/households', { body: JSON.stringify({ deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'rw', recoveryAuth: 'ra-' + Math.random().toString(36).slice(2) }) });
  return { env, call, token: hh.data.token, seen: n.seen };
}

test('ISBNs: 13 digits with a right check digit, or 10 turned into 13', () => {
  assert.equal(isbn13('978-0-14-103614-4'), ISBN);
  assert.equal(isbn13('0141036141'), ISBN);
  assert.equal(isbn13('9780141036145'), null);
  assert.equal(isbn13('4006381333931'), null); // a toy's barcode isn't a book
  assert.equal(isbn13(''), null);
});

test('what Open Library and Google Books say is read into title, author, year and pages', () => {
  assert.deepEqual(readOpenLibrary(OL_ANSWER, ISBN), { book: { title: 'Nineteen Eighty-Four', author: 'George Orwell', year: 2008, pages: 355, publisher: '', summary: '', category: '', series: '', volume: '' }, coverUrl: 'https://covers.openlibrary.org/b/id/1-M.jpg' });
  assert.equal(readOpenLibrary({}, ISBN), null);
  assert.deepEqual(readGoogle({ items: [{ volumeInfo: { title: 'Wonder', authors: ['R. J. Palacio'], publishedDate: '2012-02-14', pageCount: 320, imageLinks: { thumbnail: 'http://books.google.com/books/content?id=x' } } }] }),
    { book: { title: 'Wonder', author: 'R. J. Palacio', year: 2012, pages: 320, publisher: '', summary: '', category: '', series: '', volume: '' }, coverUrl: 'https://books.google.com/books/content?id=x' });
  assert.equal(readGoogle({ totalItems: 0 }), null);
});

test('a lookup: Open Library first, the cover follows its redirect to archive.org, and the answer is kept', async () => {
  const { call, token, seen, env } = await setup({
    [OL]: { body: JSON.stringify(OL_ANSWER) },
    'https://covers.openlibrary.org/b/id/1-M.jpg': { redirect: 'https://ia800100.us.archive.org/view/1-M.jpg' },
    'https://ia800100.us.archive.org/view/1-M.jpg': { body: JPEG, type: 'image/jpeg' },
  });
  const r = await call('/api/book/lookup', { token, body: JSON.stringify({ isbn: '0-14-103614-1' }) });
  assert.equal(r.status, 200);
  assert.equal(r.data.found, true);
  assert.equal(r.data.isbn, ISBN);
  assert.deepEqual(r.data.book, { title: 'Nineteen Eighty-Four', author: 'George Orwell', year: 2008, pages: 355, publisher: '', summary: '', category: '', series: '', volume: '' });
  assert.ok(r.data.cover.length > 1000);
  // The second time comes from the cache: nothing more is fetched.
  const before = seen.length;
  const again = await call('/api/book/lookup', { token, body: JSON.stringify({ isbn: ISBN }) });
  assert.equal(again.data.book.title, 'Nineteen Eighty-Four');
  assert.equal(seen.length, before);
  // Nothing about who asked is kept with it.
  const row = await env.DB.prepare('SELECT * FROM book_cache WHERE isbn = ?1').bind(ISBN).first();
  assert.deepEqual(Object.keys(row).sort(), ['book_json', 'cover', 'fetched_at', 'found', 'isbn']);
});

test('Google Books when Open Library has nothing; a cover from anywhere else is left out', async () => {
  const { env } = await setup({});
  const n = net({
    [OL]: { body: '{}' },
    [GB]: { body: JSON.stringify({ items: [{ volumeInfo: { title: 'Wonder', authors: ['R. J. Palacio'], imageLinks: { thumbnail: 'https://evil.example/cover.jpg' } } }] }) },
    'https://evil.example/cover.jpg': { body: JPEG, type: 'image/jpeg' },
  });
  const r = await lookupBook(env, { isbn: ISBN }, { fetchFn: n.fn, resolveFn: async () => ['93.184.216.34'] });
  assert.equal(r.body.book.title, 'Wonder');
  assert.equal(r.body.cover, '');
  assert.ok(!n.seen.includes('https://evil.example/cover.jpg'));
});

test('not found is kept; a site that is down is not, and is asked again', async () => {
  const { env } = await setup({});
  const none = net({ [OL]: { body: '{}' }, [GB]: { body: '{"totalItems":0}' } });
  const opts = { fetchFn: none.fn, resolveFn: async () => ['93.184.216.34'] };
  const r = await lookupBook(env, { isbn: ISBN }, opts);
  assert.deepEqual(r.body, { found: false, isbn: ISBN });
  const isbn2 = '9780439023528';
  const down = net({});
  const d = await lookupBook(env, { isbn: isbn2 }, { fetchFn: async () => { throw new Error('down'); }, resolveFn: async () => ['93.184.216.34'] });
  assert.equal(d.status, 502);
  assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM book_cache WHERE isbn = ?1').bind(isbn2).first().then((x) => x.n), 0);
  void down;
  // An old answer (over 30 days) is looked up again.
  const laterAt = Date.now() + CACHE_FOR + 1000;
  const later = await lookupBook(env, { isbn: ISBN }, { ...opts, now: laterAt });
  assert.equal(later.body.found, false);
  assert.ok(none.seen.length >= 4);
  // /ops shows counts only, for this month. The later lookup counts in the month it falls in: next
  // month, except early in a 31-day month (Dec 1 + 30 days is still December), so the test works
  // that out instead of assuming (it failed on Dec 1).
  const sameMonth = new Date(laterAt).toISOString().slice(0, 7) === new Date().toISOString().slice(0, 7);
  const h = await healthCheck(env);
  assert.equal(h.books.lookups, sameMonth ? 3 : 2);
  assert.equal(h.books.notFound, sameMonth ? 2 : 1);
  assert.equal(h.books.failures, 1);
});

// Jen, Dec 2: "like her library app": publisher, summary, category, series and volume too.
const OLD = `https://openlibrary.org/api/books?bibkeys=ISBN:${ISBN}&format=json&jscmd=details`;
test('the rest of her library app\'s fields: Open Library\'s fuller record and work, then Google Books for what is still empty', async () => {
  const { env } = await setup({});
  const n = net({
    [OL]: { body: JSON.stringify({ ['ISBN:' + ISBN]: { ...OL_ANSWER['ISBN:' + ISBN], publishers: [{ name: 'Penguin' }], subjects: [{ name: 'Accessible book' }, { name: 'series:Penguin_Modern_Classics' }, { name: 'Dystopias' }] } }) },
    [OLD]: { body: JSON.stringify({ ['ISBN:' + ISBN]: { details: { series: ['Penguin Modern Classics #12'], works: [{ key: '/works/OL1168007W' }] } } }) },
    'https://openlibrary.org/works/OL1168007W.json': { body: JSON.stringify({ description: { value: 'Winston Smith works for the <i>Ministry</i> of Truth.\r\n\r\n([source][1])\r\n\r\n [1]: https://x.example' } }) },
    [GB]: { body: JSON.stringify({ items: [{ volumeInfo: { title: 'Nineteen Eighty-Four', publisher: 'Other', categories: ['Fiction / Dystopian'], description: 'Not this one.' } }] }) },
  });
  const r = await lookupBook(env, { isbn: ISBN }, { fetchFn: n.fn, resolveFn: async () => ['93.184.216.34'] });
  assert.deepEqual(r.body.book, { title: 'Nineteen Eighty-Four', author: 'George Orwell', year: 2008, pages: 355, publisher: 'Penguin', summary: 'Winston Smith works for the Ministry of Truth.',
    category: 'Fiction', series: 'Penguin Modern Classics', volume: '12' });
  // Google Books down: Open Library's first real subject is the category.
  const { env: env2 } = await setup({});
  const n2 = net({ [OL]: n.fn && { body: JSON.stringify({ ['ISBN:' + ISBN]: { ...OL_ANSWER['ISBN:' + ISBN], subjects: [{ name: 'Accessible book' }, { name: 'Dystopias' }] } }) } });
  const r2 = await lookupBook(env2, { isbn: ISBN }, { fetchFn: n2.fn, resolveFn: async () => ['93.184.216.34'] });
  assert.equal(r2.body.book.category, 'Dystopias');
  // An answer kept before these fields existed is looked up again once.
  await env2.DB.prepare('UPDATE book_cache SET book_json = ?1').bind(JSON.stringify({ title: 'Old', author: '', year: null, pages: null })).run();
  const r3 = await lookupBook(env2, { isbn: ISBN }, { fetchFn: n2.fn, resolveFn: async () => ['93.184.216.34'] });
  assert.equal(r3.body.book.title, 'Nineteen Eighty-Four');
});

test('a bad ISBN is refused, and a phone must be signed in', async () => {
  const { call, token } = await setup({});
  assert.equal((await call('/api/book/lookup', { token, body: JSON.stringify({ isbn: '12345' }) })).status, 400);
  assert.equal((await call('/api/book/lookup', { body: JSON.stringify({ isbn: ISBN }) })).status, 401);
});
