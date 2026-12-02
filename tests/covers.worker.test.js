// Find covers for books and games too (Jen, Dec 2: "she isn't scanning any barcodes, do it like we
// did movies"): POST /api/item/cover by kind, each site faked, the name check that keeps a wrong box
// off, IGDB's sign-in kept and renewed, a site not set up, and /ops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';
import { findCover, bggSameName, bggPick, igdbPick, sameConsole, pickOpenLibrary, pickGoogle, coverHealth } from '../worker/src/covers.js';

const JPEG = new Uint8Array(4000).fill(7);
const RESOLVE = async () => ['93.184.216.34'];
async function env0(extra = {}) { const env = { DB: fakeD1(), ...extra }; await applyPending(env.DB); return env; }
// pages: url → { body, type, status } or a function (init) → that.
function net(pages) {
  const seen = [];
  const fn = async (u, init = {}) => {
    seen.push({ url: String(u), method: init.method || 'GET', headers: init.headers || {}, body: init.body });
    let p = pages[String(u)];
    if (typeof p === 'function') p = p(init);
    if (!p) return new Response('no', { status: 404 });
    if (p.status) return new Response(p.body || '', { status: p.status });
    return new Response(typeof p.body === 'string' || p.body instanceof Uint8Array ? p.body : JSON.stringify(p.body), { headers: { 'content-type': p.type || 'application/json' } });
  };
  return { fn, seen };
}
const opts = (fn) => ({ fetchFn: fn, resolveFn: RESOLVE });

const OL = (q) => `https://openlibrary.org/search.json?${q}&limit=10&fields=title,cover_i`;
test('a book: Open Library by title and author, its medium cover', async () => {
  const env = await env0();
  const { fn, seen } = net({
    [OL('title=Wonder&author=R.%20J.%20Palacio')]: { body: { docs: [{ title: 'Wonder Woman' }, { title: 'Wonder', cover_i: 8235657 }] } },
    'https://covers.openlibrary.org/b/id/8235657-M.jpg': { body: JPEG, type: 'image/jpeg' },
  });
  const r = await findCover(env, { kind: 'book', title: 'Wonder', author: 'R. J. Palacio' }, opts(fn));
  assert.equal(r.body.found, true);
  assert.ok(seen.every((s) => !/-L\.jpg/.test(s.url)), 'never the large size');
});

test('a book Open Library has no cover for: Google Books, without the curled corner', async () => {
  const env = await env0();
  const { fn, seen } = net({
    [OL('title=Little%20Women')]: { body: { docs: [{ title: 'Little Women' }] } },
    'https://www.googleapis.com/books/v1/volumes?q=intitle%3ALittle%20Women&maxResults=5&printType=books': { body: { items: [{ volumeInfo: { title: 'Little Women', imageLinks: { thumbnail: 'http://books.google.com/books/content?id=x&zoom=1&edge=curl' } } }] } },
    'https://books.google.com/books/content?id=x&zoom=1': { body: JPEG, type: 'image/jpeg' },
  });
  assert.equal((await findCover(env, { kind: 'book', title: 'Little Women' }, opts(fn))).body.found, true);
  assert.ok(seen.some((s) => s.url === 'https://books.google.com/books/content?id=x&zoom=1'));
});

test('picking a book: the same title first, else the first with a cover', () => {
  assert.equal(pickOpenLibrary({ docs: [{ title: 'A', cover_i: 1 }, { title: 'The Hobbit', cover_i: 2 }] }, 'Hobbit'), 'https://covers.openlibrary.org/b/id/2-M.jpg');
  assert.equal(pickOpenLibrary({ docs: [{ title: 'X' }] }, 'X'), '');
  assert.equal(pickGoogle({ items: [{ volumeInfo: { title: 'X' } }] }, 'X'), '');
});

const BGG_SEARCH = (q) => `https://boardgamegeek.com/xmlapi2/search?query=${encodeURIComponent(q)}&type=boardgame`;
const SEARCH_XML = `<?xml version="1.0" encoding="utf-8"?><items total="4">
  <item type="boardgame" id="13"><name type="primary" value="CATAN"/><yearpublished value="1995"/></item>
  <item type="boardgameexpansion" id="926"><name type="primary" value="Catan"/></item>
  <item type="boardgame" id="278"><name type="primary" value="Catan Card Game"/></item>
  <item type="boardgame" id="99"><name type="primary" value="Die Siedler"/><name type="alternate" value="Catan"/></item>
</items>`;
const THING_XML = `<items><item type="boardgame" id="13"><thumbnail>https://cf.geekdo-images.com/a__thumb/img/x/pic2419375.jpg</thumbnail><image>https://cf.geekdo-images.com/a__original/img/y/pic2419375.jpg</image>
  <yearpublished value="1995"/><statistics><ratings><usersrated value="120000"/></ratings></statistics></item>
  <item type="boardgame" id="99"><thumbnail>https://cf.geekdo-images.com/b__thumb/img/z/pic1.jpg</thumbnail><yearpublished value="2015"/><statistics><ratings><usersrated value="300"/></ratings></statistics></item></items>`;

test('a board game: BoardGameGeek, only the same name, the most-rated one, its small picture, with the token', async () => {
  const env = await env0({ BGG_TOKEN: 'bgg1' });
  const { fn, seen } = net({
    [BGG_SEARCH('Catan')]: { body: SEARCH_XML, type: 'text/xml' },
    'https://boardgamegeek.com/xmlapi2/thing?id=13,99&stats=1': { body: THING_XML, type: 'text/xml' },
    'https://cf.geekdo-images.com/a__thumb/img/x/pic2419375.jpg': { body: JPEG, type: 'image/jpeg' },
    [BGG_SEARCH('Nothing Like It')]: { body: SEARCH_XML, type: 'text/xml' },
  });
  assert.equal((await findCover(env, { kind: 'boardgame', title: 'Catan' }, opts(fn))).body.found, true);
  assert.equal(seen[0].headers.authorization, 'Bearer bgg1');
  assert.ok(!seen.some((s) => /__original/.test(s.url)), 'never the full-size picture');
  assert.ok(!seen.some((s) => s.url.includes('cf.geekdo-images') && s.headers.authorization), 'the token only goes to BoardGameGeek’s own address');
  // No game with her name: nothing, rather than a wrong box.
  assert.deepEqual((await findCover(env, { kind: 'boardgame', title: 'Nothing Like It' }, opts(fn))).body, { found: false });
  // Not set up.
  assert.deepEqual(await findCover(await env0(), { kind: 'boardgame', title: 'Catan' }, opts(fn)), { status: 503, body: { error: 'no_key' } });
});

test('BoardGameGeek reading: expansions left out, other names count, her year wins', () => {
  assert.deepEqual(bggSameName(SEARCH_XML, 'Catan'), ['13', '99']);
  assert.deepEqual(bggSameName('<items><item type="boardgame" id="5"><name type="primary" value="Ticket to Ride &amp; More"/></item></items>', 'Ticket to Ride and More'), ['5']);
  assert.equal(bggPick(THING_XML, null), 'https://cf.geekdo-images.com/a__thumb/img/x/pic2419375.jpg');
  assert.equal(bggPick(THING_XML, 2015), 'https://cf.geekdo-images.com/b__thumb/img/z/pic1.jpg');
  assert.equal(bggPick('<items><item><thumbnail>https://elsewhere.example/x.jpg</thumbnail></item></items>', null), '');
});

const TWITCH = 'https://id.twitch.tv/oauth2/token?client_id=cid&client_secret=sec&grant_type=client_credentials';
const IGDB = 'https://api.igdb.com/v4/games';
test('a video game: IGDB, signed in through Twitch once, the same name on her console', async () => {
  const env = await env0({ IGDB_CLIENT_ID: 'cid', IGDB_CLIENT_SECRET: 'sec' });
  let tokens = 0;
  const { fn, seen } = net({
    [TWITCH]: (init) => (init.method === 'POST' ? { body: { access_token: 'tok' + ++tokens, expires_in: 5587808 } } : { status: 405 }),
    [IGDB]: (init) => (init.headers.authorization === 'Bearer tok1' && init.headers['client-id'] === 'cid' ? { body: [
      { name: 'Mario Kart Wii Deluxe', cover: { image_id: 'zzz' }, platforms: [{ name: 'Wii' }] },
      { name: 'Mario Kart Wii', cover: { image_id: 'wiiu1' }, platforms: [{ name: 'Wii U' }] },
      { name: 'Mario Kart Wii', cover: { image_id: 'co1abc' }, platforms: [{ name: 'Wii' }] },
    ] } : { status: 401 }),
    'https://images.igdb.com/igdb/image/upload/t_cover_big/co1abc.jpg': { body: JPEG, type: 'image/jpeg' },
  });
  assert.equal((await findCover(env, { kind: 'videogame', title: 'Mario Kart Wii', console: 'Wii' }, opts(fn))).body.found, true);
  assert.match(seen.find((s) => s.url === IGDB).body, /^search "Mario Kart Wii"; fields name,cover\.image_id,platforms\.name;/);
  await findCover(env, { kind: 'videogame', title: 'Mario Kart Wii', console: 'Wii' }, opts(fn));
  assert.equal(tokens, 1, 'the sign-in is kept, not asked for each game');
  // An old token the site turned down: signed in again once.
  await env.DB.prepare("UPDATE api_tokens SET token = 'stale'").run();
  tokens = 0;
  const again = await findCover(env, { kind: 'videogame', title: 'Mario Kart Wii', console: 'Wii' }, opts(fn));
  assert.equal(tokens, 1); assert.equal(again.status, 200);
  assert.deepEqual(await findCover(await env0(), { kind: 'videogame', title: 'Halo' }, opts(fn)), { status: 503, body: { error: 'no_key' } });
});

test('IGDB picking: her console, "Wii" is not "Wii U", any Xbox, and no near-miss names', () => {
  assert.equal(sameConsole('Wii U', 'Wii'), false);
  assert.equal(sameConsole('Xbox 360', 'Xbox'), true);
  assert.equal(sameConsole('PC (Microsoft Windows)', 'PC'), true);
  assert.equal(sameConsole('PlayStation 4', 'PlayStation 4'), true);
  const list = [{ name: 'Halo 2', cover: { image_id: 'a' } }, { name: 'Halo', cover: { image_id: 'b' }, platforms: [{ name: 'Xbox' }] }];
  assert.equal(igdbPick(list, 'Halo', ''), 'b');
  assert.equal(igdbPick(list, 'Halo 3', 'Xbox'), '');
  assert.equal(igdbPick([{ name: 'X', cover: { image_id: '../evil' } }], 'X', ''), '');
});

test('movies still work as before, and a phone from before sends { title, year, tv }', async () => {
  const env = await env0({ TMDB_KEY: 'k1' });
  const { fn } = net({
    'https://api.themoviedb.org/3/search/movie?api_key=k1&query=Toy%20Story%203&include_adult=false&language=en-US': { body: { results: [{ id: 1, title: 'Toy Story 3', release_date: '2010-06-16', poster_path: '/ts3.jpg' }] } },
    'https://image.tmdb.org/t/p/w342/ts3.jpg': { body: JPEG, type: 'image/jpeg' },
  });
  assert.equal((await findCover(env, { title: 'Toy Story 3', year: 2010, tv: false }, opts(fn))).body.found, true);
  assert.equal((await findCover(env, { kind: 'movie', title: 'Toy Story 3', year: 2010 }, opts(fn))).body.found, true);
  assert.equal((await findCover(env, { kind: 'puzzle', title: 'X' }, opts(fn))).status, 400);
  assert.equal((await findCover(env, { kind: 'book', title: '  ' }, opts(fn))).status, 400);
});

test('a busy site and a broken one are said so, and counted for /ops by kind', async () => {
  const env = await env0({ BGG_TOKEN: 't' });
  const { fn } = net({ [BGG_SEARCH('A')]: { status: 429 }, [BGG_SEARCH('B')]: { status: 500 } });
  assert.deepEqual((await findCover(env, { kind: 'boardgame', title: 'A' }, opts(fn))).body, { error: 'busy' });
  assert.deepEqual((await findCover(env, { kind: 'boardgame', title: 'B' }, opts(fn))).body, { error: 'lookup_failed' });
  const h = await coverHealth(env);
  assert.deepEqual(h.by.boardgame, { kind: 'boardgame', lookups: 2, found: 0, failures: 1, busy: 1 });
  assert.equal(h.keys.boardgame, true); assert.equal(h.keys.videogame, false); assert.equal(h.keys.book, true);
  const ops = await healthCheck(env);
  assert.ok(ops.covers, '/ops gets the counts');
  assert.ok(!JSON.stringify(ops.covers).includes('"A"'), 'no titles');
});

test('POST /api/item/cover needs a signed-in phone', async () => {
  const env = await env0();
  const res = await worker.fetch(new Request('https://api.example/api/item/cover', { method: 'POST', headers: { origin: 'https://lifehack.immotus.app', 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'book', title: 'Wonder' }) }), env);
  assert.equal(res.status, 401);
});
