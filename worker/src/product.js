// My Collection's movie and game lookup (Jen, Dec 2: "do all three"). A scanned barcode that isn't
// a book comes here: POST /api/item/lookup { code } →
//   { found, code, kind: 'movie' | 'game' | 'other', item: { title, year, publisher, minutes, category,
//     summary, format, rating, gameKind }, cover } (cover: base64, or '').
//
// Only the barcode leaves her phone, never her list. Two steps:
//  1. UPCitemdb's free lookup (no key, about 100 a day for everyone on the same address) turns the
//     barcode into a product title, its maker and what kind of thing it is.
//  2. A movie's title is then looked up on TMDB (The Movie Database), with the TMDB_KEY secret, for
//     its year, studio, rating, running time, genre, summary and poster. With no key, a movie
//     comes back with its title and format only.
// Answers are kept by barcode with no record of who asked: found ones for a year (a DVD's barcode
// never changes), not found for 30 days. A busy or broken site isn't "not found": nothing is kept.
import { safeFetch } from './grocery.js';
import { DAY } from './lib/util.js';

export const FOUND_FOR = 365 * DAY;
export const MISSING_FOR = 30 * DAY;
const API_MAX = 512 * 1024;
const COVER_MAX = 1024 * 1024;
const API_HOSTS = ['api.upcitemdb.com', 'api.themoviedb.org'];
const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const plain = (v, max) => text(String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'"), max);
const RATINGS = ['G', 'PG', 'PG-13', 'R'];

// A UPC (12 digits) or EAN (8 or 13) with a right check digit, as the barcode sites want it
// (a 13-digit code starting 0 is the same UPC); else null. Books (978/979) go to the book lookup.
export function productCode(raw) {
  let s = String(raw || '').replace(/\D/g, '');
  const ok = (x) => [...x].reverse().reduce((t, ch, i) => t + Number(ch) * (i % 2 ? 3 : 1), 0) % 10 === 0;
  if (![8, 12, 13].includes(s.length) || !ok(s) || /^97[89]\d{10}$/.test(s)) return null;
  if (s.length === 13 && s[0] === '0') s = s.slice(1);
  return s;
}

// ---- what kind of thing a product is, from its title and the store's category ----
const PLATFORMS = [
  [/\bwii\s*u\b/i, 'Wii U'], [/\bwii\b/i, 'Wii'], [/\b(playstation|ps)\s*5\b/i, 'PlayStation 5'], [/\b(playstation|ps)\s*4\b/i, 'PlayStation 4'],
  [/\b(playstation|ps)\s*3\b/i, 'PlayStation 3'], [/\b(playstation|ps)\s*2\b/i, 'PlayStation 2'], [/\bxbox\s*360\b/i, 'Xbox 360'], [/\bxbox\s*one\b/i, 'Xbox One'],
  [/\bxbox\s*series\b/i, 'Xbox Series X'], [/\bxbox\b/i, 'Xbox'], [/\bnintendo\s*switch\b|\bswitch\b/i, 'Nintendo Switch'], [/\b3ds\b/i, 'Nintendo 3DS'],
  [/\bnintendo\s*ds\b|\bnds\b/i, 'Nintendo DS'], [/\bgamecube\b/i, 'GameCube'], [/\bpsp\b/i, 'PSP'], [/\bpc\b.*\b(game|cd-?rom|dvd-?rom)\b|\bcd-?rom\b/i, 'PC'],
];
const platformOf = (s) => (PLATFORMS.find(([re]) => re.test(s)) || [])[1] || '';
const formatOf = (s) => (/\b4k\b|ultra\s*hd|\buhd\b/i.test(s) ? '4K' : /blu-?\s?ray/i.test(s) ? 'Blu-ray' : /\bvhs\b/i.test(s) ? 'VHS' : /\bdvd\b/i.test(s) ? 'DVD' : '');
export function kindOf(title, category) {
  const both = `${title} ${category}`;
  if (/video game|game software|\bgames? > (?:video|console)|\bconsole games?\b/i.test(category) || (platformOf(both) && !/\b(controller|console|charger|remote|cable|headset|skin|case for)\b/i.test(title))) return 'game';
  if (/board games?|card games?|jigsaw|puzzles?\b|games? > (board|card|party|family)/i.test(category)) return 'game';
  if (/\b(dvds?|blu-?\s?ray|movies?|videos?|films?)\b/i.test(category) || formatOf(title)) return 'movie';
  return 'other';
}
const gameKindOf = (title, category) => (/board game/i.test(category) ? 'Board' : /card game/i.test(category) ? 'Card' : /jigsaw|puzzle/i.test(category) ? 'Puzzle' : 'Other');

// A store's product title cut down to the name on the box: "Toy Story 3 (DVD, 2010) [Widescreen]" → "Toy Story 3".
const NOISE = /\b(dvd|blu-?\s?ray(?: disc)?|blu-?ray\s*\+\s*dvd|dvd\s*\+\s*blu-?ray|digital(?: copy| hd| code)?|4k|ultra\s*hd|uhd|vhs|widescreen|full\s*screen|fullscreen|special edition|collector'?s edition|anniversary edition|\d+-disc|\d+ discs?|two-disc|single disc|region \d|ntsc|bilingual|brand new|new|sealed|combo pack|with slipcover|slipcover|steelbook|pc cd-?rom|video ?game)\b/gi;
const FOR_PLATFORM = /\s+(?:for|on)\s+(?:the\s+)?(?:nintendo\s+)?(?:wii|playstation|ps\d|xbox|switch|ds|3ds|gamecube|pc)\b.*$/i;
export function cleanTitle(raw) {
  let t = text(raw, 300);
  t = t.replace(/\s*[([{][^)\]}]*[)\]}]/g, ' ');            // (DVD, 2010), [Blu-ray]
  t = t.replace(/\s+(?:-|–|—|\||:)\s+(?=[^-–—|:]*$)(?:.*?)(?:dvd|blu-?ray|edition|disc|wii|playstation|ps\d|xbox|switch|game)\b.*$/i, ''); // " - Wii", ": Widescreen Edition"
  t = t.replace(FOR_PLATFORM, '').replace(/\s+(?:board|card) game$/i, '').replace(NOISE, ' ');
  t = t.replace(/(?:\s*(?:-|–|—|\||,|:|\+|&|\/))+\s*$/, '').replace(/^\s*(?:(?:-|–|—|\||,|:)\s*)+/, '').replace(/\s+\+\s+/g, ' ');
  return text(t.replace(/\s{2,}/g, ' '), 200);
}
const yearIn = (s) => { const m = /\b(19[2-9]\d|20[0-4]\d)\b/.exec(String(s || '')); return m ? Number(m[1]) : null; };

// UPCitemdb's answer read into { title, brand, category, description, images } or null.
export function readUpcItemDb(j) {
  const it = j?.items?.[0];
  if (!it || !text(it.title, 300)) return null;
  return { title: text(it.title, 300), brand: text(it.brand || it.publisher, 80), category: text(it.category, 200), description: plain(it.description, 1500),
    images: (it.images || []).filter((u) => typeof u === 'string' && /^https?:\/\//.test(u)).slice(0, 3) };
}
// TMDB's details read into the movie's fields.
export function readTmdb(d) {
  if (!d || !text(d.title, 200)) return null;
  const us = (d.release_dates?.results || []).find((r) => r.iso_3166_1 === 'US');
  const cert = (us?.release_dates || []).map((r) => text(r.certification, 10)).find(Boolean) || '';
  return { title: text(d.title, 200), year: yearIn(d.release_date), minutes: d.runtime > 0 && d.runtime < 6000 ? Math.round(d.runtime) : null,
    category: text(d.genres?.[0]?.name, 60), summary: plain(d.overview, 1500), publisher: text(d.production_companies?.[0]?.name, 80),
    rating: RATINGS.includes(cert) ? cert : cert === 'NR' ? 'Not rated' : '', poster: d.poster_path && /^\/[\w.-]+$/.test(d.poster_path) ? `https://image.tmdb.org/t/p/w342${d.poster_path}` : '' };
}
// The best TMDB search result: the same title (and year, when the store's title had one), else the first.
const core = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a|an) /, '').trim();
export function bestMatch(results, title, year) {
  const list = (results || []).filter((r) => r && r.id && r.title);
  const same = list.filter((r) => core(r.title) === core(title) || core(r.original_title) === core(title));
  return (year && same.find((r) => yearIn(r.release_date) === year)) || same[0] || (year && list.find((r) => yearIn(r.release_date) === year)) || list[0] || null;
}

class Busy extends Error {}
async function getJson(url, opts, notFoundOk = false) {
  let got;
  try { got = await safeFetch(url, { ...opts, maxBytes: API_MAX, accept: 'application/json', hosts: API_HOSTS }); }
  catch (e) { const m = String(e?.message); if (m === 'http_429') throw new Busy(); if (notFoundOk && /^http_(400|404)$/.test(m)) return {}; throw e; }
  const j = JSON.parse(new TextDecoder().decode(got.bytes));
  if (j?.code === 'EXCEED_LIMIT' || j?.code === 'TOO_FAST') throw new Busy();
  return j;
}
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
// A cover or box picture, through the recipe guard (size, time, no private addresses). A movie's
// poster only from TMDB's picture site; a game's from wherever the store's listing points.
export async function pictureOf(url, opts, hosts) {
  if (!url) return '';
  try {
    const got = await safeFetch(url.replace(/^http:\/\//, 'https://'), { ...opts, maxBytes: COVER_MAX, accept: 'image/*', hosts });
    if (!/^image\/(jpeg|png|webp)/i.test(got.type) || got.bytes.length < 1000) return '';
    return b64(got.bytes);
  } catch { return ''; }
}

async function count(db, month, f) {
  await db.prepare(`INSERT INTO product_usage (month, lookups, not_found, failures, busy, movies) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (month) DO UPDATE SET lookups = lookups + ?2, not_found = not_found + ?3, failures = failures + ?4, busy = busy + ?5, movies = movies + ?6`)
    .bind(month, f.lookups || 0, f.notFound || 0, f.failures || 0, f.busy || 0, f.movies || 0).run();
}
const answer = (code, row) => (row.found ? { found: true, code, kind: row.kind, item: row.item, cover: row.cover || '' } : { found: false, code });

// The lookup itself. { status, body }.
export async function lookupProduct(env, b, { fetchFn = env.importFetch || fetch, resolveFn = env.importResolve, now = Date.now() } = {}) {
  const code = productCode(b?.code);
  if (!code) return { status: 400, body: { error: 'bad_code' } };
  const month = monthOf(now);
  const key = String(env.TMDB_KEY || '').trim();
  const hit = await env.DB.prepare('SELECT found, kind, item_json, cover, fetched_at FROM product_cache WHERE code = ?1').bind(code).first();
  if (hit) {
    const item = JSON.parse(hit.item_json || '{}');
    const fresh = now - hit.fetched_at < (hit.found ? FOUND_FOR : MISSING_FOR);
    // A movie kept before the TMDB key was added is looked up again for its details.
    if (fresh && !(hit.kind === 'movie' && key && !item.detailed)) {
      await count(env.DB, month, { lookups: 1, notFound: hit.found ? 0 : 1 });
      const { detailed, ...shown } = item; void detailed;
      return { status: 200, body: answer(code, { found: hit.found, kind: hit.kind, item: shown, cover: hit.cover }) };
    }
  }
  const opts = { fetchFn, resolveFn };
  let p;
  try { p = readUpcItemDb(await getJson(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`, opts, true)); }
  catch (e) {
    await count(env.DB, month, { lookups: 1, ...(e instanceof Busy ? { busy: 1 } : { failures: 1 }) });
    return { status: 502, body: { error: e instanceof Busy ? 'busy' : 'lookup_failed' } };
  }
  let row = { found: 0, kind: '', item: {}, cover: '' };
  if (p) {
    const kind = kindOf(p.title, p.category);
    const both = `${p.title} ${p.category}`;
    const item = { title: cleanTitle(p.title) || text(p.title, 200), year: null, publisher: p.brand, minutes: null, category: '', summary: p.description, format: '', rating: '', gameKind: '' };
    let pic = p.images[0] || '', picHosts = null;
    if (kind === 'movie') {
      Object.assign(item, { format: formatOf(both), publisher: '', summary: '' });
      const year = yearIn(p.title);
      if (key) {
        item.detailed = true;
        try {
          const q = encodeURIComponent(item.title);
          const s = await getJson(`https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(key)}&query=${q}&include_adult=false&language=en-US`, opts);
          const m = bestMatch(s.results, item.title, year);
          if (m) {
            const t = readTmdb(await getJson(`https://api.themoviedb.org/3/movie/${Number(m.id)}?api_key=${encodeURIComponent(key)}&append_to_response=release_dates&language=en-US`, opts));
            if (t) { const { poster, ...rest } = t; Object.assign(item, rest); pic = poster; picHosts = ['image.tmdb.org']; }
          }
        } catch { item.detailed = false; /* TMDB down: the title and format still help; asked again next time */ }
      }
      item.year ||= year;
      if (picHosts == null) pic = '';  // a store's photo of a DVD case isn't kept as its cover
    } else if (kind === 'game') {
      const plat = platformOf(both);
      Object.assign(item, { gameKind: plat ? 'Other' : gameKindOf(p.title, p.category), category: plat ? `Video game · ${plat}` : '' });
    }
    row = { found: 1, kind, item, cover: await pictureOf(pic, opts, picHosts) };
  }
  await env.DB.prepare(`INSERT INTO product_cache (code, found, kind, item_json, cover, fetched_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (code) DO UPDATE SET found = ?2, kind = ?3, item_json = ?4, cover = ?5, fetched_at = ?6`)
    .bind(code, row.found, row.kind, JSON.stringify(row.item), row.cover, now).run();
  await count(env.DB, month, { lookups: 1, notFound: row.found ? 0 : 1, movies: row.item.detailed ? 1 : 0 });
  const { detailed, ...shown } = row.item; void detailed;
  return { status: 200, body: answer(code, { ...row, item: shown }) };
}

// For /ops: counts only, never which barcodes.
export async function productHealth(env, now = Date.now()) {
  const month = monthOf(now);
  const u = await env.DB.prepare('SELECT lookups, not_found, failures, busy, movies FROM product_usage WHERE month = ?1').bind(month).first();
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM product_cache').first();
  return { month, lookups: u?.lookups || 0, notFound: u?.not_found || 0, failures: u?.failures || 0, busy: u?.busy || 0, movies: u?.movies || 0, cached: c?.n || 0, keySet: Boolean(String(env.TMDB_KEY || '').trim()) };
}

// ---- Find covers (Jen, Dec 2: "grab covers for photos") ----
// A movie's (or TV set's) poster by its title and year, for the ones she added from a list. Only the
// title and year go to TMDB; nothing about her. A TV set is looked up by the show's name ("The
// Tudors: The First Season" → "The Tudors"). { status, body: { found, cover } }.
export async function coverByTitle(env, b, { fetchFn = env.importFetch || fetch, resolveFn = env.importResolve, now = Date.now() } = {}) {
  const key = String(env.TMDB_KEY || '').trim();
  if (!key) return { status: 503, body: { error: 'no_key' } };
  const tv = b?.tv === true;
  const title = text(tv ? String(b?.title || '').split(/:\s/)[0] : b?.title, 200);
  if (!title) return { status: 400, body: { error: 'bad_title' } };
  const year = Number.isInteger(b?.year) && b.year > 1880 && b.year < 2100 ? b.year : null;
  const opts = { fetchFn, resolveFn };
  const month = monthOf(now);
  let found = null;
  try {
    const q = encodeURIComponent(title);
    const s = await getJson(`https://api.themoviedb.org/3/search/${tv ? 'tv' : 'movie'}?api_key=${encodeURIComponent(key)}&query=${q}&include_adult=false&language=en-US`, opts);
    const list = (s.results || []).map((r) => (tv ? { ...r, title: r.name, original_title: r.original_name, release_date: r.first_air_date } : r));
    found = bestMatch(list, title, tv ? null : year);
  } catch (e) {
    await count(env.DB, month, { lookups: 1, ...(e instanceof Busy ? { busy: 1 } : { failures: 1 }) });
    return { status: 502, body: { error: e instanceof Busy ? 'busy' : 'lookup_failed' } };
  }
  const path = found?.poster_path && /^\/[\w.-]+$/.test(found.poster_path) ? found.poster_path : '';
  const cover = path ? await pictureOf(`https://image.tmdb.org/t/p/w342${path}`, opts, ['image.tmdb.org']) : '';
  await count(env.DB, month, { lookups: 1, movies: 1, notFound: cover ? 0 : 1 });
  return { status: 200, body: cover ? { found: true, cover } : { found: false } };
}
