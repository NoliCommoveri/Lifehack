// Find covers for everything she has (Jen, Dec 2: "she isn't scanning any barcodes, do it like we
// did movies"). POST /api/item/cover { kind, title, year, author, console } → { found, cover }
// (cover: base64), one thing at a time; the phone goes down her list. Only the title leaves her
// phone, with the year (a movie, a board game), the author (a book) or the console (a video game);
// never her list or anything about her.
//
//   movie, tv   The Movie Database, by title and year (product.js, TMDB_KEY).
//   book        Open Library's search by title and author (free, no key), then Google Books.
//   boardgame   BoardGameGeek, by its name (BGG_TOKEN): board, card and other table games.
//   videogame   IGDB, by its name and console (IGDB_CLIENT_ID and IGDB_CLIENT_SECRET, from Twitch).
//
// Covers are the small size each site offers (about 200 to 350 pixels across, like the movie
// posters), never the full picture, so hundreds of them stay small on her phone. Board and video
// games are only taken when the name is the same as hers, so a wrong box never goes on; the ones not
// found she takes a photo of. Counts by kind go to /ops; no titles are kept.
import { safeFetch } from './grocery.js';
import { coverByTitle as movieCover, pictureOf } from './product.js';
import { COVER_HOSTS as BOOK_COVER_HOSTS } from './book.js';

const API_MAX = 512 * 1024;
export const KINDS = ['movie', 'book', 'boardgame', 'videogame'];
const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const yearIn = (s) => { const m = /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(s || '')); return m ? Number(m[1]) : null; };
// A title as words only, for "is it the same name": no "The", accents, punctuation or case.
export const core = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a|an) /, '').trim();
const UA = 'Lifehack/1.0 (a family collection app; one title at a time)';

class Busy extends Error {}
class NoKey extends Error {}
async function fetchText(url, opts, hosts, extra = {}) {
  try { return new TextDecoder().decode((await safeFetch(url, { ...opts, maxBytes: API_MAX, hosts, ...extra, headers: { 'user-agent': UA, ...(extra.headers || {}) } })).bytes); }
  catch (e) { if (String(e?.message) === 'http_429') throw new Busy(); throw e; }
}
const fetchJson = async (url, opts, hosts, extra) => JSON.parse(await fetchText(url, opts, hosts, { accept: 'application/json', ...extra }));

// ---- books: Open Library, then Google Books ----
// Open Library's search answer: the same title with a cover, else the first with a cover (the
// search is already by her title and author).
export function pickOpenLibrary(j, title) {
  const docs = (j?.docs || []).filter((d) => Number.isInteger(d?.cover_i) && d.cover_i > 0);
  const d = docs.find((x) => core(x.title) === core(title)) || docs[0];
  return d ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '';
}
export function pickGoogle(j, title) {
  const list = (j?.items || []).map((i) => i?.volumeInfo).filter((v) => v?.imageLinks?.thumbnail || v?.imageLinks?.smallThumbnail);
  const v = list.find((x) => core(x.title) === core(title)) || list[0];
  const u = v ? String(v.imageLinks.thumbnail || v.imageLinks.smallThumbnail) : '';
  return u ? u.replace(/^http:\/\//, 'https://').replace(/&edge=curl/, '') : '';
}
async function bookCover(env, b, opts) {
  const title = text(b.title, 200), author = text(b.author, 80);
  const q = `title=${encodeURIComponent(title)}${author ? `&author=${encodeURIComponent(author)}` : ''}`;
  let url = '';
  try { url = pickOpenLibrary(await fetchJson(`https://openlibrary.org/search.json?${q}&limit=10&fields=title,cover_i`, opts, ['openlibrary.org']), title); }
  catch (e) { if (e instanceof Busy) throw e; /* Google Books next */ }
  let cover = url ? await pictureOf(url, opts, BOOK_COVER_HOSTS) : '';
  if (!cover) {
    const gq = `intitle:${title}${author ? `+inauthor:${author}` : ''}`;
    const g = await fetchJson(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gq)}&maxResults=5&printType=books`, opts, ['www.googleapis.com']);
    url = pickGoogle(g, title);
    cover = url ? await pictureOf(url, opts, BOOK_COVER_HOSTS) : '';
  }
  return cover;
}

// ---- board and card games: BoardGameGeek's XML ----
const unxml = (s) => String(s || '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attr = (tag, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(tag); return m ? unxml(m[1]) : ''; };
// The search's games (not expansions) whose name, or one of its other names, is hers: [id].
export function bggSameName(xml, title) {
  const want = core(title), ids = [];
  for (const m of String(xml || '').matchAll(/<item\b([^>]*)>([\s\S]*?)<\/item>/g)) {
    if (attr(m[1], 'type') !== 'boardgame') continue;
    const id = attr(m[1], 'id');
    if (/^\d+$/.test(id) && [...m[2].matchAll(/<name\b[^>]*>/g)].some((n) => core(attr(n[0], 'value')) === want) && !ids.includes(id)) ids.push(id);
  }
  return ids.slice(0, 20);
}
// Of those, her year's, else the one most people have rated (the one on most shelves): its small picture.
export function bggPick(xml, year) {
  const games = [...String(xml || '').matchAll(/<item\b([^>]*)>([\s\S]*?)<\/item>/g)].map((m) => ({
    year: Number(attr((/<yearpublished\b[^>]*>/.exec(m[2]) || [''])[0], 'value')) || null,
    rated: Number(attr((/<usersrated\b[^>]*>/.exec(m[2]) || [''])[0], 'value')) || 0,
    thumb: unxml(text((/<thumbnail>([^<]*)<\/thumbnail>/.exec(m[2]) || [])[1], 500)),
  })).filter((g) => /^https:\/\/cf\.geekdo-images\.com\//.test(g.thumb));
  if (!games.length) return '';
  const byRated = [...games].sort((a, b) => b.rated - a.rated);
  return ((year && games.find((g) => g.year === year)) || byRated[0]).thumb;
}
async function boardgameCover(env, b, opts) {
  const token = String(env.BGG_TOKEN || '').trim();
  if (!token) throw new NoKey();
  const title = text(b.title, 200), headers = { authorization: `Bearer ${token}` };
  const extra = { accept: 'application/xml', headers };
  const ids = bggSameName(await fetchText(`https://boardgamegeek.com/xmlapi2/search?query=${encodeURIComponent(title)}&type=boardgame`, opts, ['boardgamegeek.com'], extra), title);
  if (!ids.length) return '';
  const thumb = bggPick(await fetchText(`https://boardgamegeek.com/xmlapi2/thing?id=${ids.join(',')}&stats=1`, opts, ['boardgamegeek.com'], extra), yearIn(b.year));
  return thumb ? pictureOf(thumb, opts, ['cf.geekdo-images.com']) : '';
}

// ---- video games: IGDB (sign in through Twitch, kept about two months) ----
async function igdbToken(env, opts, now, fresh = false) {
  const id = String(env.IGDB_CLIENT_ID || '').trim(), secret = String(env.IGDB_CLIENT_SECRET || '').trim();
  if (!id || !secret) throw new NoKey();
  if (!fresh) {
    const hit = await env.DB.prepare("SELECT token, expires_at FROM api_tokens WHERE name = 'igdb'").first();
    if (hit && hit.expires_at > now + 3600_000) return { id, token: hit.token };
  }
  const j = await fetchJson(`https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(secret)}&grant_type=client_credentials`, opts, ['id.twitch.tv'], { method: 'POST' })
    .catch((e) => { if (/^http_(400|401|403)$/.test(String(e?.message))) throw new NoKey(); throw e; });
  const token = text(j?.access_token, 200);
  if (!token) throw new NoKey();
  const life = Math.max(3600, Math.min(Number(j.expires_in) || 0, 90 * 86400)) * 1000;
  await env.DB.prepare("INSERT INTO api_tokens (name, token, expires_at) VALUES ('igdb', ?1, ?2) ON CONFLICT (name) DO UPDATE SET token = ?1, expires_at = ?2").bind(token, now + life).run();
  return { id, token };
}
// Is IGDB's platform her console? ("Wii" is not "Wii U"; "Xbox" is any Xbox; "PC" is PC (Microsoft Windows).)
export const sameConsole = (platform, mine) => { const a = core(platform), b = core(mine); return !!b && (a === b || (b === 'xbox' && a.startsWith('xbox')) || (b === 'pc' && a.startsWith('pc '))); };
// The game with her name, on her console when she said one; its cover's id.
export function igdbPick(list, title, console) {
  const games = (list || []).filter((g) => g && /^[a-z0-9]+$/.test(String(g.cover?.image_id || '')));
  const same = games.filter((g) => core(g.name) === core(title));
  const on = (g) => (g.platforms || []).some((p) => sameConsole(p?.name, console));
  const g = (console && same.find(on)) || same[0];
  return g ? g.cover.image_id : '';
}
async function videogameCover(env, b, opts, now) {
  const title = text(b.title, 200), console = text(b.console, 40);
  const query = `search "${title.replace(/["\\]/g, ' ')}"; fields name,cover.image_id,platforms.name; where cover != null; limit 20;`;
  for (let tries = 0; ; tries++) {
    const { id, token } = await igdbToken(env, opts, now, tries > 0);
    try {
      const list = await fetchJson('https://api.igdb.com/v4/games', opts, ['api.igdb.com'], { method: 'POST', body: query, headers: { 'client-id': id, authorization: `Bearer ${token}`, 'content-type': 'text/plain' } });
      const image = igdbPick(list, title, console);
      return image ? pictureOf(`https://images.igdb.com/igdb/image/upload/t_cover_big/${image}.jpg`, opts, ['images.igdb.com']) : '';
    } catch (e) { if (tries === 0 && String(e?.message) === 'http_401') continue; throw e; }
  }
}

async function count(db, month, kind, f) {
  await db.prepare(`INSERT INTO cover_usage (month, kind, lookups, found, failures, busy) VALUES (?1, ?2, 1, ?3, ?4, ?5)
    ON CONFLICT (month, kind) DO UPDATE SET lookups = lookups + 1, found = found + ?3, failures = failures + ?4, busy = busy + ?5`)
    .bind(month, kind, f.found ? 1 : 0, f.failures ? 1 : 0, f.busy ? 1 : 0).run();
}

// The lookup itself. { status, body }. A phone from before this sends { title, year, tv }: a movie.
export async function findCover(env, b, { fetchFn = env.importFetch || fetch, resolveFn = env.importResolve, now = Date.now() } = {}) {
  const kind = b?.kind === 'tv' ? 'movie' : b?.kind == null ? 'movie' : String(b.kind);
  if (!KINDS.includes(kind)) return { status: 400, body: { error: 'bad_kind' } };
  if (!text(b?.title, 200)) return { status: 400, body: { error: 'bad_title' } };
  const month = monthOf(now), opts = { fetchFn, resolveFn };
  if (kind === 'movie') {
    const year = Number.isInteger(b.year) ? b.year : yearIn(b.year);
    const r = await movieCover(env, { title: b.title, year, tv: b.tv === true || b.kind === 'tv' }, { fetchFn, resolveFn, now });
    if (r.body?.error !== 'no_key' && r.body?.error !== 'bad_title') await count(env.DB, month, kind, { found: r.body?.found, busy: r.body?.error === 'busy', failures: r.body?.error === 'lookup_failed' });
    return r;
  }
  try {
    const cover = kind === 'book' ? await bookCover(env, b, opts) : kind === 'boardgame' ? await boardgameCover(env, b, opts) : await videogameCover(env, b, opts, now);
    await count(env.DB, month, kind, { found: !!cover });
    return { status: 200, body: cover ? { found: true, cover } : { found: false } };
  } catch (e) {
    if (e instanceof NoKey) return { status: 503, body: { error: 'no_key' } };
    await count(env.DB, month, kind, e instanceof Busy ? { busy: 1 } : { failures: 1 });
    return { status: 502, body: { error: e instanceof Busy ? 'busy' : 'lookup_failed' } };
  }
}

// For /ops: counts by kind this month, and which sites are set up. Never which titles.
export async function coverHealth(env, now = Date.now()) {
  const month = monthOf(now);
  const rows = (await env.DB.prepare('SELECT kind, lookups, found, failures, busy FROM cover_usage WHERE month = ?1').bind(month).all()).results || [];
  const by = Object.fromEntries(KINDS.map((k) => [k, { lookups: 0, found: 0, failures: 0, busy: 0, ...(rows.find((r) => r.kind === k) || {}) }]));
  const set = (v) => Boolean(String(v || '').trim());
  return { month, by, keys: { movie: set(env.TMDB_KEY), book: true, boardgame: set(env.BGG_TOKEN), videogame: set(env.IGDB_CLIENT_ID) && set(env.IGDB_CLIENT_SECRET) } };
}
