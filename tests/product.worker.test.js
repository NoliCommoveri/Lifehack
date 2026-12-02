// Movie and game lookup for My Collection (Jen, Dec 2): POST /api/item/lookup, UPCitemdb then TMDB,
// the cache, a busy barcode site, and /ops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';
import { productCode, kindOf, cleanTitle, readTmdb, bestMatch, lookupProduct, FOUND_FOR } from '../worker/src/product.js';

const ORIGIN = 'https://lifehack.immotus.app';
const UPC = '786936735390';
const UPCDB = (c) => `https://api.upcitemdb.com/prod/trial/lookup?upc=${c}`;
const SEARCH = (key, q) => `https://api.themoviedb.org/3/search/movie?api_key=${key}&query=${encodeURIComponent(q)}&include_adult=false&language=en-US`;
const MOVIE = (key, id) => `https://api.themoviedb.org/3/movie/${id}?api_key=${key}&append_to_response=release_dates&language=en-US`;
const JPEG = new Uint8Array(4000).fill(7);
const RESOLVE = async () => ['93.184.216.34'];

function net(pages) {
  const seen = [];
  const fn = async (u) => {
    seen.push(String(u));
    const p = pages[String(u)];
    if (!p) return new Response('no', { status: 404 });
    if (p.status) return new Response(p.body || '', { status: p.status });
    return new Response(typeof p.body === 'string' || p.body instanceof Uint8Array ? p.body : JSON.stringify(p.body), { headers: { 'content-type': p.type || 'application/json' } });
  };
  return { fn, seen };
}
async function env0(extra = {}) { const env = { DB: fakeD1(), ...extra }; await applyPending(env.DB); return env; }
const TOY_STORY = { code: 'OK', items: [{ title: 'Toy Story 3 (DVD, 2010) Widescreen', brand: 'Walt Disney', category: 'Media > DVDs & Videos', images: ['https://shop.example/ts3.jpg'] }] };
const TMDB_SEARCH = { results: [{ id: 99, title: 'Toy Story 3: The Sequel', release_date: '2011-01-01' }, { id: 10193, title: 'Toy Story 3', release_date: '2010-06-16' }] };
const TMDB_MOVIE = { id: 10193, title: 'Toy Story 3', release_date: '2010-06-16', runtime: 103, genres: [{ name: 'Animation' }, { name: 'Family' }], overview: 'Woody, Buzz and the rest are dumped in a daycare.',
  production_companies: [{ name: 'Pixar' }, { name: 'Walt Disney Pictures' }], poster_path: '/ts3.jpg', release_dates: { results: [{ iso_3166_1: 'GB', release_dates: [{ certification: 'U' }] }, { iso_3166_1: 'US', release_dates: [{ certification: '' }, { certification: 'G' }] }] } };

test('barcodes: a UPC or EAN with a right check digit; a book goes to the book lookup', () => {
  assert.equal(productCode('0' + UPC), UPC);
  assert.equal(productCode(UPC), UPC);
  assert.equal(productCode('4006381333931'), '4006381333931');
  assert.equal(productCode('786936735391'), null);
  assert.equal(productCode('9780141036144'), null);
});

test('what kind of thing it is, and its name without the store\'s extras', () => {
  assert.equal(kindOf('Toy Story 3 (DVD, 2010)', 'Media > DVDs & Videos'), 'movie');
  assert.equal(kindOf('Frozen [Blu-ray]', ''), 'movie');
  assert.equal(kindOf('Wii Fit - Nintendo Wii', ''), 'game');
  assert.equal(kindOf('Scooby-Doo! Mystery Mayhem', 'Electronics > Video Game Software'), 'game');
  assert.equal(kindOf('Ticket to Ride', 'Toys & Games > Games > Board Games'), 'game');
  assert.equal(kindOf('Wii Remote Controller', ''), 'other');
  assert.equal(kindOf('LEGO Raptor Roar', 'Toys & Games > Toys'), 'other');
  assert.equal(cleanTitle('Toy Story 3 (DVD, 2010) Widescreen'), 'Toy Story 3');
  assert.equal(cleanTitle('Wii Fit - Nintendo Wii'), 'Wii Fit');
  assert.equal(cleanTitle('Carnival Games for Nintendo Wii'), 'Carnival Games');
  assert.equal(cleanTitle('Despicable Me 2 (Blu-ray 3D + Blu-ray + DVD + Digital Copy)'), 'Despicable Me 2');
  assert.equal(cleanTitle('Frozen Blu-ray + DVD + Digital HD'), 'Frozen');
});

test('TMDB: the same title (and year) wins; the US rating, running time, genre, studio and poster are read', () => {
  assert.equal(bestMatch(TMDB_SEARCH.results, 'Toy Story 3', 2010).id, 10193);
  assert.equal(bestMatch([{ id: 1, title: 'Something' }], 'Other', null).id, 1);
  assert.deepEqual(readTmdb(TMDB_MOVIE), { title: 'Toy Story 3', year: 2010, minutes: 103, category: 'Animation', summary: 'Woody, Buzz and the rest are dumped in a daycare.',
    publisher: 'Pixar', rating: 'G', poster: 'https://image.tmdb.org/t/p/w342/ts3.jpg' });
  assert.equal(readTmdb({ ...TMDB_MOVIE, release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ certification: 'NR' }] }] } }).rating, 'Not rated');
  assert.equal(readTmdb({ ...TMDB_MOVIE, poster_path: '/../x' }).poster, '');
});

test('a movie: the barcode site names it, TMDB fills it in, the poster is its cover, and it is kept a year', async () => {
  const env = await env0({ TMDB_KEY: 'k1' });
  const n = net({ [UPCDB(UPC)]: { body: TOY_STORY }, [SEARCH('k1', 'Toy Story 3')]: { body: TMDB_SEARCH }, [MOVIE('k1', 10193)]: { body: TMDB_MOVIE },
    'https://image.tmdb.org/t/p/w342/ts3.jpg': { body: JPEG, type: 'image/jpeg' } });
  const r = await lookupProduct(env, { code: '0' + UPC }, { fetchFn: n.fn, resolveFn: RESOLVE });
  assert.equal(r.status, 200);
  assert.equal(r.body.kind, 'movie');
  assert.deepEqual(r.body.item, { title: 'Toy Story 3', year: 2010, publisher: 'Pixar', minutes: 103, category: 'Animation', summary: 'Woody, Buzz and the rest are dumped in a daycare.', format: 'DVD', rating: 'G', gameKind: '' });
  assert.ok(r.body.cover.length > 1000);
  assert.ok(!n.seen.includes('https://shop.example/ts3.jpg'), "a store's photo isn't fetched for a movie");
  const before = n.seen.length;
  const again = await lookupProduct(env, { code: UPC }, { fetchFn: n.fn, resolveFn: RESOLVE, now: Date.now() + FOUND_FOR - 1000 });
  assert.equal(again.body.item.rating, 'G');
  assert.equal(n.seen.length, before);
  const row = await env.DB.prepare('SELECT * FROM product_cache WHERE code = ?1').bind(UPC).first();
  assert.deepEqual(Object.keys(row).sort(), ['code', 'cover', 'fetched_at', 'found', 'item_json', 'kind']);
});

test('a movie with no TMDB key: its title and format only, and looked up again once the key is added', async () => {
  const env = await env0();
  const n = net({ [UPCDB(UPC)]: { body: TOY_STORY }, [SEARCH('k2', 'Toy Story 3')]: { body: TMDB_SEARCH }, [MOVIE('k2', 10193)]: { body: TMDB_MOVIE } });
  const r = await lookupProduct(env, { code: UPC }, { fetchFn: n.fn, resolveFn: RESOLVE });
  assert.deepEqual(r.body.item, { title: 'Toy Story 3', year: 2010, publisher: '', minutes: null, category: '', summary: '', format: 'DVD', rating: '', gameKind: '' });
  assert.equal(r.body.cover, '');
  env.TMDB_KEY = 'k2';
  const later = await lookupProduct(env, { code: UPC }, { fetchFn: n.fn, resolveFn: RESOLVE });
  assert.equal(later.body.item.minutes, 103);
});

test('a game: its name, maker, console and box picture; a toy comes back as something else', async () => {
  const env = await env0({ TMDB_KEY: 'k' });
  const GAME = '045496900434';
  const TOY = '4006381333931';
  const n = net({
    [UPCDB(GAME)]: { body: { code: 'OK', items: [{ title: 'Wii Fit - Nintendo Wii', brand: 'Nintendo', category: 'Electronics > Video Games > Video Game Software', description: 'Get fit <b>with</b> the Balance Board.', images: ['http://shop.example/wiifit.jpg'] }] } },
    'https://shop.example/wiifit.jpg': { body: JPEG, type: 'image/jpeg' },
    [UPCDB(TOY)]: { body: { code: 'OK', items: [{ title: 'Staedtler Pencils', brand: 'Staedtler', category: 'Office Supplies' }] } },
  });
  const g = await lookupProduct(env, { code: GAME }, { fetchFn: n.fn, resolveFn: RESOLVE });
  assert.equal(g.body.kind, 'game');
  assert.deepEqual(g.body.item, { title: 'Wii Fit', year: null, publisher: 'Nintendo', minutes: null, category: 'Video game · Wii', summary: 'Get fit with the Balance Board.', format: '', rating: '', gameKind: 'Other' });
  assert.ok(g.body.cover.length > 1000);
  assert.ok(!n.seen.some((u) => u.includes('themoviedb')), 'TMDB is only asked about movies');
  const t = await lookupProduct(env, { code: TOY }, { fetchFn: n.fn, resolveFn: RESOLVE });
  assert.equal(t.body.kind, 'other');
  assert.equal(t.body.item.title, 'Staedtler Pencils');
});

test('not found is kept 30 days; a busy or broken barcode site is not kept, and /ops counts it all', async () => {
  const env = await env0();
  const none = net({ [UPCDB(UPC)]: { body: { code: 'OK', total: 0, items: [] } } });
  const r = await lookupProduct(env, { code: UPC }, { fetchFn: none.fn, resolveFn: RESOLVE });
  assert.deepEqual(r.body, { found: false, code: UPC });
  const OTHER = '012345678905';
  const busy = net({ [UPCDB(OTHER)]: { status: 429 } });
  const b = await lookupProduct(env, { code: OTHER }, { fetchFn: busy.fn, resolveFn: RESOLVE });
  assert.deepEqual([b.status, b.body.error], [502, 'busy']);
  const limited = net({ [UPCDB(OTHER)]: { body: { code: 'EXCEED_LIMIT', message: 'Rate limit exceeded' } } });
  assert.equal((await lookupProduct(env, { code: OTHER }, { fetchFn: limited.fn, resolveFn: RESOLVE })).body.error, 'busy');
  const down = await lookupProduct(env, { code: OTHER }, { fetchFn: async () => { throw new Error('down'); }, resolveFn: RESOLVE });
  assert.equal(down.body.error, 'lookup_failed');
  assert.equal(await env.DB.prepare('SELECT COUNT(*) AS n FROM product_cache WHERE code = ?1').bind(OTHER).first().then((x) => x.n), 0);
  const h = await healthCheck(env);
  assert.deepEqual([h.products.lookups, h.products.notFound, h.products.busy, h.products.failures, h.products.keySet], [4, 1, 2, 1, false]);
  assert.ok(!JSON.stringify(h.products).includes(UPC), 'never which barcodes');
});

test('a bad barcode is refused, and a phone must be signed in', async () => {
  const env = await env0({ SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: ORIGIN, importFetch: net({}).fn, importResolve: RESOLVE });
  const call = async (path, { token, body } = {}) => {
    const h = { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Setup-Secret': 's3cret' };
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await worker.fetch(new Request('https://api.example' + path, { method: 'POST', headers: h, body }), env);
    return { status: res.status, data: await res.json() };
  };
  const hh = await call('/api/households', { body: JSON.stringify({ deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'rw', recoveryAuth: 'ra-' + Math.random().toString(36).slice(2) }) });
  assert.equal((await call('/api/item/lookup', { token: hh.data.token, body: JSON.stringify({ code: '12345' }) })).status, 400);
  assert.equal((await call('/api/item/lookup', { token: hh.data.token, body: JSON.stringify({ code: '9780141036144' }) })).status, 400);
  assert.equal((await call('/api/item/lookup', { body: JSON.stringify({ code: UPC }) })).status, 401);
});

// Jen, Dec 2: Find covers, by title and year.
test('a cover by title: the same title and year from TMDB; a TV set by its show; none without a key', async () => {
  const KEY = 'k1';
  const env = await env0({ TMDB_KEY: KEY });
  const { fn, seen } = net({
    [SEARCH(KEY, 'Toy Story 3')]: { body: { results: [{ id: 99, title: 'Toy Story 3', release_date: '1999-01-01', poster_path: '/old.jpg' }, { id: 10193, title: 'Toy Story 3', release_date: '2010-06-16', poster_path: '/ts3.jpg' }] } },
    [`https://api.themoviedb.org/3/search/tv?api_key=${KEY}&query=The%20Tudors&include_adult=false&language=en-US`]: { body: { results: [{ id: 5, name: 'The Tudors', first_air_date: '2007-04-01', poster_path: '/tudors.jpg' }] } },
    [SEARCH(KEY, 'Nothing Like It')]: { body: { results: [] } },
    'https://image.tmdb.org/t/p/w342/ts3.jpg': { body: JPEG, type: 'image/jpeg' },
    'https://image.tmdb.org/t/p/w342/tudors.jpg': { body: JPEG, type: 'image/jpeg' },
  });
  const { coverByTitle } = await import('../worker/src/product.js');
  const r = await coverByTitle(env, { title: 'Toy Story 3', year: 2010 }, { fetchFn: fn, resolveFn: RESOLVE });
  assert.equal(r.body.found, true); assert.ok(r.body.cover.length > 1000);
  assert.ok(seen.includes('https://image.tmdb.org/t/p/w342/ts3.jpg') && !seen.some((u) => u.includes('old.jpg')), 'the 2010 one, not the 1999 one');
  assert.equal((await coverByTitle(env, { title: 'The Tudors: The First Season', tv: true }, { fetchFn: fn, resolveFn: RESOLVE })).body.found, true);
  assert.deepEqual((await coverByTitle(env, { title: 'Nothing Like It' }, { fetchFn: fn, resolveFn: RESOLVE })).body, { found: false });
  assert.deepEqual((await coverByTitle(await env0(), { title: 'Toy Story 3' }, { fetchFn: fn, resolveFn: RESOLVE })), { status: 503, body: { error: 'no_key' } });
  assert.ok(seen.every((u) => !/household|device/i.test(u)), 'only the title and year leave');
});
