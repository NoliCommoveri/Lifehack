// My Collection's book lookup (session 5, docs/COLLECTION-PLAN.md). The phone can only reach
// its own server (the app's security rules), so a scanned ISBN comes here: POST /api/book/lookup
// { isbn } → { found, book: { title, author, year, pages }, cover } (cover: base64, or '').
//
// Only the ISBN leaves her phone, never her list. Open Library first (free, no key), then
// Google Books. Answers are kept 30 days by ISBN with no record of who asked. Cover pictures
// are fetched with the recipe guard (Fix 21: size, time, no private addresses), and only from
// the named sites, because Open Library's covers redirect to archive.org.
import { safeFetch } from './grocery.js';
import { DAY } from './lib/util.js';

export const CACHE_FOR = 30 * DAY;
const COVER_MAX = 1024 * 1024;
const API_MAX = 512 * 1024;
export const COVER_HOSTS = ['covers.openlibrary.org', 'archive.org', 'books.google.com', 'books.googleusercontent.com'];
const API_HOSTS = ['openlibrary.org', 'www.googleapis.com'];
const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);

// ISBN-13 (978/979) with a right check digit, or an ISBN-10 turned into one; else null.
export function isbn13(raw) {
  let s = String(raw || '').toUpperCase().replace(/[^\dX]/g, '');
  if (s.length === 10) {
    if (!/^\d{9}[\dX]$/.test(s) || [...s].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11) return null;
    s = '978' + s.slice(0, 9);
    s += (10 - ([...s].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10;
  }
  if (!/^97[89]\d{10}$/.test(s)) return null;
  return [...s].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0 ? s : null;
}

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const yearOf = (v) => { const m = /\b(1[5-9]\d\d|20\d\d)\b/.exec(String(v || '')); return m ? Number(m[1]) : null; };
const pagesOf = (v) => { const n = Math.round(Number(v)); return n > 0 && n <= 20000 ? n : null; };
const https = (u) => (typeof u === 'string' && u ? u.replace(/^http:\/\//, 'https://') : '');

// What each site says: { book, coverUrl } or null.
export function readOpenLibrary(j, isbn) {
  const r = j?.['ISBN:' + isbn];
  if (!r || !text(r.title, 200)) return null;
  const title = text([r.title, r.subtitle].filter(Boolean).join(': '), 200);
  return { book: { title, author: text((r.authors || []).map((a) => a?.name).filter(Boolean).join(', '), 80), year: yearOf(r.publish_date), pages: pagesOf(r.number_of_pages) },
    coverUrl: https(r.cover?.medium || r.cover?.large || r.cover?.small) };
}
export function readGoogle(j) {
  const v = j?.items?.[0]?.volumeInfo;
  if (!v || !text(v.title, 200)) return null;
  return { book: { title: text([v.title, v.subtitle].filter(Boolean).join(': '), 200), author: text((v.authors || []).join(', '), 80), year: yearOf(v.publishedDate), pages: pagesOf(v.pageCount) },
    coverUrl: https(v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail) };
}

async function getJson(url, opts) {
  const got = await safeFetch(url, { ...opts, maxBytes: API_MAX, accept: 'application/json', hosts: API_HOSTS });
  return JSON.parse(new TextDecoder().decode(got.bytes));
}
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
async function coverOf(url, opts) {
  if (!url) return '';
  try {
    const got = await safeFetch(url, { ...opts, maxBytes: COVER_MAX, accept: 'image/*', hosts: COVER_HOSTS });
    // Open Library answers a missing cover with a 1-pixel GIF: not a cover.
    if (!/^image\/(jpeg|png|webp)/i.test(got.type) || got.bytes.length < 1000) return '';
    return b64(got.bytes);
  } catch { return ''; }
}

async function count(db, month, f) {
  await db.prepare(`INSERT INTO book_usage (month, lookups, not_found, failures) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (month) DO UPDATE SET lookups = lookups + ?2, not_found = not_found + ?3, failures = failures + ?4`)
    .bind(month, f.lookups || 0, f.notFound || 0, f.failures || 0).run();
}

// The lookup itself. { status, body }.
export async function lookupBook(env, b, { fetchFn = env.importFetch || fetch, resolveFn = env.importResolve, now = Date.now() } = {}) {
  const isbn = isbn13(b?.isbn);
  if (!isbn) return { status: 400, body: { error: 'bad_isbn' } };
  const month = monthOf(now);
  const hit = await env.DB.prepare('SELECT found, book_json, cover, fetched_at FROM book_cache WHERE isbn = ?1').bind(isbn).first();
  if (hit && now - hit.fetched_at < CACHE_FOR) {
    await count(env.DB, month, { lookups: 1, notFound: hit.found ? 0 : 1 });
    return { status: 200, body: hit.found ? { found: true, isbn, book: JSON.parse(hit.book_json), cover: hit.cover } : { found: false, isbn } };
  }
  const opts = { fetchFn, resolveFn };
  let got = null, failed = false;
  try { got = readOpenLibrary(await getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`, opts), isbn); } catch { failed = true; }
  if (!got) {
    try { got = readGoogle(await getJson(`https://www.googleapis.com/books/v1/volumes?q=isbn:${isbn}`, opts)); } catch { failed = true; }
  }
  // "Not found" only when both sites answered and neither knew it.
  if (!got && failed) {
    // A site that's down isn't "not a book": nothing is cached, so it's asked again next time.
    await count(env.DB, month, { lookups: 1, failures: 1 });
    return { status: 502, body: { error: 'lookup_failed' } };
  }
  const cover = got ? await coverOf(got.coverUrl, opts) : '';
  await env.DB.prepare(`INSERT INTO book_cache (isbn, found, book_json, cover, fetched_at) VALUES (?1, ?2, ?3, ?4, ?5)
    ON CONFLICT (isbn) DO UPDATE SET found = ?2, book_json = ?3, cover = ?4, fetched_at = ?5`)
    .bind(isbn, got ? 1 : 0, JSON.stringify(got ? got.book : {}), cover, now).run();
  await count(env.DB, month, { lookups: 1, notFound: got ? 0 : 1 });
  return { status: 200, body: got ? { found: true, isbn, book: got.book, cover } : { found: false, isbn } };
}

// For /ops: counts only, never which books.
export async function bookHealth(env, now = Date.now()) {
  const month = monthOf(now);
  const u = await env.DB.prepare('SELECT lookups, not_found, failures FROM book_usage WHERE month = ?1').bind(month).first();
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM book_cache').first();
  return { month, lookups: u?.lookups || 0, notFound: u?.not_found || 0, failures: u?.failures || 0, cached: c?.n || 0 };
}
