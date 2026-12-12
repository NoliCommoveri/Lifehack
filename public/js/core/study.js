// Bible study, deeper (Phase 11, session B1; docs/BIBLE-STUDY-PLAN.md): sermons, FI classes
// and her own study, each with its books and chapters, and the speakers and congregations
// they came from.
//
// study '<id>': { kind: 'sermon' | 'fi' | 'own', status: 'done' | 'planned' | 'started',
//   title, course (FI class title), session, sessions, topic (own study),
//   speaker: { id, title, first, last } | null, cong: { id, city, state, country } | null,
//   given, done (dates), passages: [{ book, chapters, parts }], note, order (planned: her order),
//   (parts, B3 verses: [{ ch, from, to }], verse ranges of chapters not in chapters; old entries
//   have none and read exactly as before)
//   quick: true (made by quick taps), last: { book, ch } (the last chapter tapped), at (ms),
//   len (the video's minutes, optional), sittings: [{ id, day, to }] (L1: each time she watched
//   part of it, and the minute she stopped at; kept when she finishes it),
//   again (L3: Watch it again, the id of the first time she watched it; the old one stays as it was) }
// speakers '<id>': { title, first, last, congs: [{ id, role }], role, mine: true }
//   (her own speakers, and her changes to COGWA's by the same id; hers win)
// congs '<id>': { city, state, country, mine: true }
// studyReview '<id>' (L2): one per time she reviewed an entry: { entry (its id), title (a copy of
//   its name, for the activity list), day, mins, did: ['notes', 'bible', 'reread', 'lookup',
//   'other'], other (her words for Other), note, at }. Never changes the entry it's about.
//
// Earlier study is never stored: it is read from the Phase 6 'bible-<book>' records, which
// stay where they are (no copying, so nothing she marked can be lost or doubled).
import { BOOKS, chaptersOf, chapterName, versesOf } from './bible.js';

export const STUDY_KINDS = { sermon: 'Sermon', fi: 'FI class', own: 'Independent study', earlier: 'Earlier study' };
export const ROLES = ['Minister', 'Associate minister', 'Elder', 'Deacon'];

export const STATES = [['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming']];
const STATE_NAME = Object.fromEntries(STATES);

// "Jon" and "jón" match alike.
const foldText = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nameWords = (s) => foldText(s).split(/[^a-z0-9]+/).filter(Boolean);
const idSlug = (s) => nameWords(s).join('-');

// ---------- Speakers and congregations ----------

// COGWA's ministers and congregations load only when a page needs them (Jen, Nov 30: the forms
// and Speakers; screens/studyview.js asks for them). Until then the lists are just hers.
let SHIPPED = { CONGS: [], SPEAKERS: [] };
export function useCogwa(m) { SHIPPED = { CONGS: m.CONGS, SPEAKERS: m.SPEAKERS }; }
export const cogwaLoaded = () => SHIPPED.SPEAKERS.length > 0;

// Her records win over the shipped list, by id. mine: { [id]: data }.
export function allCongs(mine = {}) {
  const out = new Map(SHIPPED.CONGS.map((c) => [c.id, { ...c }]));
  for (const [id, c] of Object.entries(mine)) out.set(id, { ...out.get(id), ...c, id });
  return [...out.values()];
}
export function allSpeakers(mine = {}) {
  const out = new Map(SHIPPED.SPEAKERS.map((s) => [s.id, { ...s, congs: s.congs.map((c) => ({ ...c })) }]));
  for (const [id, s] of Object.entries(mine)) out.set(id, { ...out.get(id), ...s, id });
  return [...out.values()];
}

// "Akron-Canton, OH", "Calgary, AB", "Cape Town, South Africa", "Singapore".
export function congName(c) {
  if (!c) return '';
  if (c.country === 'US' || (!c.country && c.state)) return [c.city, c.state].filter(Boolean).join(', ');
  if (c.country === 'Canada') return [c.city, c.state].filter(Boolean).join(', ') || 'Canada';
  return [c.city, c.country].filter(Boolean).join(', ');
}
// "Mr. Jon Smith"
export const speakerName = (s) => (s ? [s.title, s.first, s.last].filter(Boolean).join(' ') : '');

// What each speaker or congregation was used on, most first, so hers sort to the top.
export function usage(entries) {
  const sp = {}, cg = {};
  for (const e of entries) {
    if (e.data.speaker?.id) sp[e.data.speaker.id] = (sp[e.data.speaker.id] || 0) + 1;
    if (e.data.cong?.id) cg[e.data.cong.id] = (cg[e.data.cong.id] || 0) + 1;
  }
  return { sp, cg };
}

// Typing narrows by the start of the first or last name: "jon" and "smi" both find Mr. Jon Smith.
export function findSpeakers(list, q, used = {}) {
  const qs = nameWords(q);
  const hit = (s) => { const w = nameWords(`${s.first} ${s.last}`); return qs.every((t) => w.some((x) => x.startsWith(t))); };
  return list.filter((s) => !qs.length || hit(s))
    .sort((a, b) => (used[b.id] || 0) - (used[a.id] || 0) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || foldText(a.last).localeCompare(foldText(b.last)) || foldText(a.first).localeCompare(foldText(b.first)));
}
// Typing narrows by the start of the city, the state (OH or Ohio) or the country.
export function findCongs(list, q, used = {}) {
  const qs = nameWords(q);
  const hit = (c) => { const w = nameWords(`${c.city} ${c.state} ${STATE_NAME[c.state] || ''} ${c.country === 'US' ? '' : c.country}`); return qs.every((t) => w.some((x) => x.startsWith(t))); };
  return list.filter((c) => !qs.length || hit(c))
    .sort((a, b) => (used[b.id] || 0) - (used[a.id] || 0) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || (a.country === 'US' ? 0 : 1) - (b.country === 'US' ? 0 : 1) || foldText(congName(a)).localeCompare(foldText(congName(b))));
}

// Everyone at a congregation, with his role there: the minister first, then the rest.
const ROLE_ORDER = (r) => { const i = ROLES.indexOf(r); return i < 0 ? ROLES.length : i; };
export function speakersAt(list, congId) {
  return list.flatMap((s) => (s.congs || []).filter((c) => c.id === congId).map((c) => ({ speaker: s, role: c.role || '' })))
    .sort((a, b) => ROLE_ORDER(a.role) - ROLE_ORDER(b.role) || foldText(a.speaker.last).localeCompare(foldText(b.speaker.last)));
}
// The one minister of a congregation, or null when there are none or two (she picks then).
export function ministerOf(list, congId) {
  const m = speakersAt(list, congId).filter((x) => x.role === 'Minister');
  return m.length === 1 ? m[0].speaker : null;
}
export function roleAt(s, congId) { return (s?.congs || []).find((c) => c.id === congId)?.role || ''; }

// A name typed all in small letters gets capitals ("jon smith" → "Jon Smith"); anything
// she capitalized herself ("McAllen", "DeFuniak") is kept as she typed it.
export const tidyName = (s) => String(s || '').trim().replace(/\s+/g, ' ').split(' ').map((w) => (w && w === w.toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');

// "Jon Smith" → { first: 'Jon', last: 'Smith' }; one word is a last name.
export function splitName(text) {
  const parts = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length && /^(mr|mrs|ms|dr)\.?$/i.test(parts[0])) parts.shift();
  const last = parts.pop() || '';
  return { first: parts.join(' '), last };
}
export const newSpeakerId = (first, last, taken) => { let id = 's-' + idSlug(`${first} ${last}`), n = 2; while (taken.has(id)) id = 's-' + idSlug(`${first} ${last}`) + '-' + n++; return id; };
export const newCongId = (city, state, country, taken) => { let id = 'c-' + idSlug([city, state, country === 'US' ? '' : country].join(' ')), n = 2; while (taken.has(id)) id = 'c-' + idSlug([city, state, country === 'US' ? '' : country].join(' ')) + '-' + n++; return id; };

// What an entry keeps of a speaker or congregation: enough to read right if it's removed later.
// Titles corrected after she saved things with the old one (Jen, Dec 12: Dr. Ralph Levy, not
// Mr.). A saved sermon, class or service still saying the old title gets the new one when
// Bible study or the Feast loads; a title she typed herself is left alone.
export const TITLE_FIXES = { 'cogwa-21768': { from: 'Mr.', to: 'Dr.' } };
export function titleFixed(data) {
  const sp = data?.speaker, fix = sp && TITLE_FIXES[sp.id];
  return fix && sp.title === fix.from ? { ...data, speaker: { ...sp, title: fix.to } } : null;
}
// Applies titleFixed to loaded records: in memory always, saved when this phone may edit.
export async function fixTitles(rows, table, put, mayEdit) {
  for (const r of rows) {
    const d = titleFixed(r.data);
    if (!d) continue;
    r.data = d;
    if (mayEdit) await put(table, d, { id: r.id, date: r.date || '' });
  }
  return rows;
}
export const speakerRef = (s) => (s ? { id: s.id, title: s.title || '', first: s.first || '', last: s.last || '' } : null);
export const congRef = (c) => (c ? { id: c.id, city: c.city || '', state: c.state || '', country: c.country || '' } : null);

// ---------- Books, chapters and verses ----------
// A passage: { book, chapters: [whole chapters], parts: [{ ch, from, to }] } (parts only for
// chapters that aren't whole). A whole chapter, or a whole book, means every verse in it.

const allVerses = (book, ch) => Array.from({ length: versesOf(book, ch) }, (_, i) => i + 1);
// Verse numbers → [{ from, to }]
function verseRuns(vs) {
  const out = [];
  for (const v of [...vs].sort((a, b) => a - b)) { const r = out.at(-1); if (r && v === r.to + 1) r.to = v; else if (!r || v > r.to) out.push({ from: v, to: v }); }
  return out;
}
const tidyPassage = (p) => ({ book: p.book, chapters: [...new Set(p.chapters || [])].sort((a, b) => a - b), ...(p.parts?.length ? { parts: [...p.parts].sort((a, b) => a.ch - b.ch || a.from - b.from) } : {}) });
const hasAny = (p) => p.chapters.length || p.parts?.length;
const copyPassages = (ps) => (ps || []).map((p) => ({ book: p.book, chapters: [...p.chapters], parts: [...(p.parts || [])] }));

// The verses of one chapter a list of passages has, as a Set.
export function versesIn(passages, book, ch) {
  const p = (passages || []).find((x) => x.book === book);
  if (!p) return new Set();
  if (p.chapters.includes(ch)) return new Set(allVerses(book, ch));
  const out = new Set();
  for (const r of p.parts || []) if (r.ch === ch) for (let v = r.from; v <= r.to; v++) out.add(v);
  return out;
}
// One chapter set to exactly these verses: every verse is the whole chapter, none takes it off.
export function setVerses(passages, book, ch, verses) {
  const max = versesOf(book, ch), vs = [...new Set(verses)].filter((v) => v >= 1 && v <= max);
  const out = copyPassages(passages);
  let p = out.find((x) => x.book === book);
  if (!p) { p = { book, chapters: [], parts: [] }; out.push(p); }
  p.chapters = p.chapters.filter((c) => c !== ch); p.parts = p.parts.filter((r) => r.ch !== ch);
  if (max && vs.length === max) p.chapters.push(ch);
  else if (vs.length) p.parts.push(...verseRuns(vs).map((r) => ({ ch, ...r })));
  return sortPassages(out.map(tidyPassage).filter(hasAny));
}

// Whole chapters added, in book order (any part of them becomes the whole chapter).
export function addChapters(passages, book, chs) {
  const max = chaptersOf(book), good = chs.filter((c) => c >= 1 && c <= max);
  const out = copyPassages(passages);
  let p = out.find((x) => x.book === book);
  if (!p) { p = { book, chapters: [], parts: [] }; out.push(p); }
  p.chapters = [...p.chapters, ...good];
  p.parts = p.parts.filter((r) => !good.includes(r.ch));
  return sortPassages(out.map(tidyPassage).filter(hasAny));
}
// Chapters taken off, every verse of them.
export function removeChapters(passages, book, chs) {
  const drop = new Set(chs);
  return (passages || []).map((p) => (p.book === book ? tidyPassage({ book, chapters: p.chapters.filter((c) => !drop.has(c)), parts: (p.parts || []).filter((r) => !drop.has(r.ch)) }) : p)).filter(hasAny);
}
const bookIndex = (b) => BOOKS.findIndex(([n]) => n === b);
export const sortPassages = (ps) => [...ps].sort((a, b) => bookIndex(a.book) - bookIndex(b.book));
// Any of the book (ch null), any verse of a chapter, or (v given) that one verse.
export const covers = (passages, book, ch, v) => (passages || []).some((p) => p.book === book && (ch == null || p.chapters.includes(ch) || (p.parts || []).some((r) => r.ch === ch && (v == null || (v >= r.from && v <= r.to)))));

// A book's passage as runs of verses, joined across chapters: Exodus 9:19 through 12:6 is one
// run. Each run: { c1, v1, c2, v2 }.
function runsOf(book, p) {
  const out = [], max = chaptersOf(book);
  let cur = null;
  for (let ch = 1; ch <= max; ch++) {
    const have = versesIn([p], book, ch), n = versesOf(book, ch);
    if (!have.size) continue;
    for (let v = 1; v <= n; v++) {
      if (!have.has(v)) continue;
      if (cur && ((cur.c2 === ch && cur.v2 === v - 1) || (cur.c2 === ch - 1 && v === 1 && cur.v2 === versesOf(book, ch - 1)))) { cur.c2 = ch; cur.v2 = v; }
      else { cur = { c1: ch, v1: v, c2: ch, v2: v }; out.push(cur); }
    }
  }
  return out;
}
// "1–4, 7", "9:19–12:6", "24:1–6"
function runsText(book, runs) {
  return runs.map(({ c1, v1, c2, v2 }) => {
    if (v1 === 1 && v2 === versesOf(book, c2)) return c1 === c2 ? `${c1}` : `${c1}–${c2}`;
    if (c1 === c2) return v1 === v2 ? `${c1}:${v1}` : `${c1}:${v1}–${v2}`;
    return `${c1}:${v1}–${c2}:${v2}`;
  }).join(', ');
}
// Just one book's part: "Whole book", "Ch. 1–3, 5", "Ch. 9:19–12:6".
export const chaptersText = (book, chs, parts) => (!parts?.length && chs.length === chaptersOf(book) ? 'Whole book' : `Ch. ${runsText(book, runsOf(book, { book, chapters: chs, parts }))}`);
// "Ruth · Matthew 5–7 · Psalm 24 · Exodus 9:19–12:6"
export function passagesText(passages) {
  return sortPassages(passages || []).map((p) => {
    const { book, chapters } = p;
    if (!p.parts?.length && chapters.length === chaptersOf(book) && chapters.length > 1) return book;
    if (!p.parts?.length && chapters.length === 1) return chapterName(book, chapters[0]);
    const runs = runsOf(book, p);
    const name = book === 'Psalms' && runs.length === 1 && runs[0].c1 === runs[0].c2 ? 'Psalm' : book;
    return `${name} ${runsText(book, runs)}`;
  }).join(' · ');
}

// ---------- Entries ----------

// Earlier study: one entry per book from the Phase 6 records, read, never stored.
export function earlierEntries(marks) {
  return Object.values(marks || {}).filter((m) => m?.chapters?.length).map((m) => ({
    id: 'earlier-' + m.book, earlier: true,
    data: { kind: 'earlier', status: 'done', passages: [{ book: m.book, chapters: [...m.chapters] }], done: m.last?.date || '', at: m.last?.at || 0, last: m.last ? { book: m.book, ch: m.last.ch } : null },
  }));
}
// Watched or studied (L1): only 'done'. A started sermon or class isn't, until she finishes it.
export const entryDone = (e) => (e.data || e).status === 'done';
// Every done entry, hers and Earlier study, newest first.
export function doneEntries(entries, marks) {
  return [...entries.filter(entryDone), ...earlierEntries(marks)]
    .sort((a, b) => (b.data.done || '').localeCompare(a.data.done || '') || (b.data.at || 0) - (a.data.at || 0));
}

// Which chapters are studied: every done entry's chapters, added together, by book, in the
// shape bible.js already reads ({ [book]: { book, chapters, last } }).
// A chapter counts as studied when one entry has it whole, or when the verses of all her done
// entries together cover every verse; one with only some verses is in parts: { [ch]: [verses] }.
export function studied(entries, marks) {
  const out = {}, verses = {};
  for (const e of doneEntries(entries, marks)) for (const p of e.data.passages || []) {
    const m = out[p.book] || (out[p.book] = { book: p.book, chapters: [] });
    m.chapters = [...new Set([...m.chapters, ...p.chapters])].sort((a, b) => a - b);
    for (const r of p.parts || []) { const k = p.book + '|' + r.ch; const set = verses[k] || (verses[k] = new Set()); for (let v = r.from; v <= r.to; v++) set.add(v); }
  }
  for (const [k, set] of Object.entries(verses)) {
    const [book, c] = k.split('|'), ch = Number(c), m = out[book];
    if (m.chapters.includes(ch)) continue;
    if (set.size >= versesOf(book, ch)) m.chapters = [...m.chapters, ch].sort((a, b) => a - b);
    else (m.parts ||= {})[ch] = [...set].sort((a, b) => a - b);
  }
  const last = lastEntryStudied(entries, marks);
  if (last && out[last.book]) out[last.book].last = { ch: last.ch, date: last.date, at: 1 };
  return out;
}

// The chapter she studied most recently: the done entry with the latest Watched on (or
// Studied on), and on the same day the one saved last. A sermon backfilled to March never
// moves today's next chapter.
// A second watch of a class or sermon (L3) never moves it (Jen, Dec 12).
export function lastEntryStudied(entries, marks) {
  const best = doneEntries(entries, marks).find((e) => e.data.passages?.length && !isRewatch(e, entries));
  if (!best) return null;
  const d = best.data;
  let ch = d.last && covers(d.passages, d.last.book, d.last.ch) ? d.last : null;
  if (!ch) { const p = sortPassages(d.passages).at(-1); ch = { book: p.book, ch: Math.max(...p.chapters, ...(p.parts || []).map((r) => r.ch)) }; }
  return { book: ch.book, ch: ch.ch, date: d.done || '' };
}

// A quick tap ("I studied Psalm 24", a chapter on the grid, Mark entire book) goes into that
// day's quick own-study entry, so a morning of taps is one entry. Returns { id, data } to save.
export function quickTap(entries, day, book, chs, at = Date.now()) {
  const e = entries.find((x) => x.data.kind === 'own' && x.data.quick && x.data.status === 'done' && x.data.done === day);
  const base = e?.data || { kind: 'own', status: 'done', quick: true, topic: '', note: '', done: day, passages: [] };
  const good = chs.filter((c) => c >= 1 && c <= chaptersOf(book));
  return { id: e?.id || null, data: { ...base, passages: addChapters(base.passages, book, good), last: good.length ? { book, ch: Math.max(...good) } : base.last, at } };
}
// Verses tapped on a book's page: that day's quick entry gets them added to that chapter.
export function quickVerses(entries, day, book, ch, verses, at = Date.now()) {
  const e = entries.find((x) => x.data.kind === 'own' && x.data.quick && x.data.status === 'done' && x.data.done === day);
  const base = e?.data || { kind: 'own', status: 'done', quick: true, topic: '', note: '', done: day, passages: [] };
  const have = versesIn(base.passages, book, ch);
  return { id: e?.id || null, data: { ...base, passages: setVerses(base.passages, book, ch, [...have, ...verses]), last: { book, ch }, at } };
}

// A new independent study with no topic or note is the same as tapping its chapters: it joins
// that day's quick entry. Returns { id (null for a new one), data }.
export function joinDay(entries, entry, at = Date.now()) {
  const e = entries.find((x) => x.data.kind === 'own' && x.data.quick && x.data.status === 'done' && x.data.done === entry.done);
  const base = e?.data || { ...entry, quick: true, passages: [] };
  let passages = base.passages;
  for (const p of entry.passages) {
    if (p.chapters.length) passages = addChapters(passages, p.book, p.chapters);
    for (const ch of new Set((p.parts || []).map((r) => r.ch))) passages = setVerses(passages, p.book, ch, [...versesIn(passages, p.book, ch), ...versesIn([p], p.book, ch)]);
  }
  const lastP = sortPassages(entry.passages).at(-1);
  return { id: e?.id || null, data: { ...base, passages, last: lastP ? { book: lastP.book, ch: Math.max(...lastP.chapters, ...(lastP.parts || []).map((r) => r.ch)) } : base.last, at } };
}

// An entry she typed something into (not just tapped): taking a chapter off it is asked first.
export const isKept = (e) => !e.earlier && !(e.data.kind === 'own' && e.data.quick && !e.data.topic && !e.data.note);

// Who holds a chapter: { kept: entries she'd be asked about, loose: quick-tap entries, earlier: bool }.
// v: one verse (B3), or any verse of the chapter when left out.
export function holders(entries, marks, book, ch, v) {
  const hit = entries.filter((e) => entryDone(e) && covers(e.data.passages, book, ch, v));
  return { kept: hit.filter(isKept), loose: hit.filter((e) => !isKept(e)), earlier: (marks?.[book]?.chapters || []).some((c) => ch == null || c === ch) };
}

// How an entry reads in a list or a question: "“The Book of Ruth” (sermon, 3/12/2026)".
export function entryTitle(d) {
  if (d.kind === 'sermon') return d.title || 'Sermon';
  if (d.kind === 'fi') return [d.course || 'FI class', d.session ? `session ${d.session}${d.sessions ? ` of ${d.sessions}` : ''}` : ''].filter(Boolean).join(', ');
  if (d.kind === 'own') return d.topic || passagesText(d.passages) || 'Independent study';
  return 'Earlier study';
}

// Tidies a form into an entry, or { error }. today: the latest day allowed for Watched on.
export function cleanEntry(f, today) {
  const kind = STUDY_KINDS[f.kind] && f.kind !== 'earlier' ? f.kind : null;
  if (!kind) return { error: 'Pick Sermon, FI class or Independent study.' };
  const t = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const okDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const status = f.status === 'planned' || f.status === 'started' ? f.status : 'done';
  if (kind === 'own' && status === 'started') return { error: 'Pick I studied it or Planned.' };
  const done = status === 'done' ? (f.done || today) : null;
  if (done && !okDay(done)) return { error: 'Pick the day you watched it.' };
  if (done && done > today) return { error: 'The day you watched it can’t be later than today.' };
  if (f.given && !okDay(f.given)) return { error: 'Pick the day it was given, or leave it empty.' };
  const session = f.session === '' || f.session == null ? null : Math.round(Number(f.session));
  const sessions = f.sessions === '' || f.sessions == null ? null : Math.round(Number(f.sessions));
  if (kind === 'fi' && session != null && !(session >= 1)) return { error: 'The session is a number, like 3.' };
  const e = {
    kind, status,
    title: kind === 'sermon' ? t(f.title) : '', course: kind === 'fi' ? t(f.course) : '',
    session: kind === 'fi' ? session : null, sessions: kind === 'fi' && sessions >= 1 ? sessions : null,
    topic: kind === 'own' ? t(f.topic) : '',
    speaker: kind === 'own' ? null : f.speaker || null, cong: kind === 'sermon' ? f.cong || null : null,
    given: kind === 'own' ? null : f.given || null, done,
    passages: sortPassages((f.passages || []).filter((p) => p.chapters?.length || p.parts?.length).map(tidyPassage)), note: String(f.note || '').trim(),
  };
  if (f.quick && kind === 'own') e.quick = true;
  if (kind === 'fi' && f.fi?.course) e.fi = { course: f.fi.course, n: f.fi.n, ...(f.fi.v != null ? { v: f.fi.v } : {}), ...(f.fi.kept != null ? { kept: f.fi.kept } : {}) };
  if (f.last) e.last = f.last;
  // L3: Watch it again keeps which one it's a second watch of.
  if (f.again && kind !== 'own') e.again = f.again;
  // L1: the video's length and where she stopped stay with it, even once it's watched.
  if (kind !== 'own') {
    const len = lenOf(f.len);
    if (len) e.len = len;
    if (Array.isArray(f.sittings) && f.sittings.length) e.sittings = f.sittings.map((x) => ({ id: x.id, day: x.day, to: x.to }));
  }
  return { entry: e };
}

// ---------- Her plan (B2) ----------

// Planned entries in her order: by order, then the one planned first.
export function plannedEntries(entries) {
  return entries.filter((e) => e.data.status === 'planned')
    .sort((a, b) => (a.data.order ?? Infinity) - (b.data.order ?? Infinity) || (a.data.at || 0) - (b.data.at || 0));
}
// The order a new planned entry gets: after the last one.
export function nextOrder(entries) {
  const os = plannedEntries(entries).map((e) => e.data.order).filter((o) => typeof o === 'number');
  return os.length ? Math.max(...os) + 1 : 1;
}
// Moving one up or down (B2 review): only that entry is written, with an order between its new
// neighbours, so two phones moving entries at once never renumber each other's. { id, data } or null.
export function moveInPlan(entries, id, dir) {
  const list = plannedEntries(entries), i = list.findIndex((e) => e.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return null;
  const rest = list.filter((e) => e.id !== id), at = j; // its new place among the others
  const before = rest[at - 1]?.data.order, after = rest[at]?.data.order;
  const order = before == null ? (after ?? 1) - 1 : after == null ? before + 1 : (before + after) / 2;
  return { id, data: { ...list[i].data, order } };
}
// The order that puts one first.
export const firstOrder = (entries) => { const o = plannedEntries(entries)[0]?.data.order; return typeof o === 'number' ? o - 1 : 1; };

// ---------- Watching part of it (L1) ----------
// A sermon or FI class she has started: Watched on stays empty until she finishes it, and its
// chapters don't count as studied until then. Each time she watches more is a sitting
// { id, day, to } (to: the minute she stopped at); sittings have ids, so a sitting saved on each
// of two phones keeps both (core/merge.js merges lists of items with ids item by item).

// "27" → 27, "1:05" → 65 (hours and minutes), "27 min" → 27; anything else → null.
export function minutesOf(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/\s*(minutes|minute|mins|min|m)\.?$/, '');
  let m = /^(\d{1,2}):(\d{1,2})$/.exec(t);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  m = /^\d{1,3}$/.exec(t);
  return m ? Number(t) : null;
}
// A length in minutes, from a number or the form's hours and minutes; null when empty or 0.
export function lenOf(x) {
  if (x && typeof x === 'object') { const h = Number(x.h) || 0, mm = Number(x.m) || 0; x = h * 60 + mm; }
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n > 0 && n < 24 * 60 ? n : null;
}
// "27 min", "1 hr", "1 hr 1 min".
export function minsText(n) {
  const h = Math.floor(n / 60), m = n % 60;
  return [h ? `${h} hr` : '', m || !h ? `${m} min` : ''].filter(Boolean).join(' ');
}
// Her started ones, the one she watched most recently first.
export function startedEntries(entries) {
  const key = (e) => lastSitting(e.data)?.day || '';
  return entries.filter((e) => e.data.status === 'started')
    .sort((a, b) => key(b).localeCompare(key(a)) || (b.data.at || 0) - (a.data.at || 0));
}
// The latest sitting: the latest day, and on that day the furthest.
export function lastSitting(d) {
  return [...(d.sittings || [])].sort((a, b) => (b.day || '').localeCompare(a.day || '') || b.to - a.to)[0] || null;
}
// How far along she is: { at (the furthest minute she has reached), len, pct } (pct null
// without a length; rounded, never over 100).
export function progress(d) {
  const at = Math.max(0, ...(d.sittings || []).map((x) => Number(x.to) || 0));
  const len = lenOf(d.len);
  return { at, len, pct: len ? Math.min(100, Math.round(at / len * 100)) : null };
}
// "Started · 45% · stopped at 27 min of 1 hr 1 min" (or without the length: "Started · stopped at 27 min").
export function progressText(d) {
  const p = progress(d);
  if (!d.sittings?.length) return p.len ? `Started · ${minsText(p.len)} long` : 'Started';
  return ['Started', p.pct != null ? `${p.pct}%` : '', `stopped at ${minsText(p.at)}${p.len ? ` of ${minsText(p.len)}` : ''}`].filter(Boolean).join(' · ');
}
// A minute at the end or past it (within a minute) asks Did you finish it?
export const atEnd = (d, to) => { const len = lenOf(d.len); return !!len && to >= len - 1; };
// A new sitting (each with its own id); changing one keeps its id; removing one takes it off.
export const newSittingId = () => 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export function addSitting(d, day, to, id = newSittingId()) {
  return { ...d, sittings: [...(d.sittings || []), { id, day, to }] };
}
export function changeSitting(d, id, day, to) {
  return { ...d, sittings: (d.sittings || []).map((x) => (x.id === id ? { id, day, to } : x)) };
}
export function removeSitting(d, id) {
  const sittings = (d.sittings || []).filter((x) => x.id !== id);
  const out = { ...d, sittings };
  if (!sittings.length) delete out.sittings;
  return out;
}
// I finished it: watched on that day, with its sittings kept.
export function finishEntry(d, day) {
  const { order, ...rest } = d;
  return { ...rest, status: 'done', done: day };
}

// ---------- Review time (L2) ----------

// What she did, in order: the key kept on the record, and its words.
export const REVIEW_DID = [['notes', 'Went over my notes'], ['bible', 'Wrote in my Bible'], ['reread', 'Reread the verses'], ['lookup', 'Looked up other verses'], ['other', 'Other']];
// The How long? chips, in minutes; Another time takes hours and minutes.
export const REVIEW_CHIPS = [15, 30, 45, 60];
// What can have review time: a sermon, FI class or independent study she typed in (not a day's
// quick chapter taps), watched, studied or started.
export const reviewable = (e) => !e.earlier && (e.data.status === 'done' || e.data.status === 'started') && ['sermon', 'fi', 'own'].includes(e.data.kind) && isKept(e);
// An entry's reviews, oldest first.
export function reviewsOf(reviews, entryId) {
  return (reviews || []).filter((r) => r.data.entry === entryId)
    .sort((a, b) => (a.data.day || '').localeCompare(b.data.day || '') || (a.data.at || 0) - (b.data.at || 0));
}
const timesText = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const minsOf = (list) => list.reduce((t, r) => t + (Number(r.data.mins) || 0), 0);
// "Reviewed 3 times · 1 hr 40 min"; '' with none.
export const reviewSummary = (list) => (list.length ? `Reviewed ${timesText(list.length)} · ${minsText(minsOf(list))}` : '');
// "Reviewed 3 times", for rows.
export const reviewRowText = (list) => (list.length ? `Reviewed ${timesText(list.length)}` : '');
// "Went over my notes, Wrote in my Bible, Other: made a chart".
export const reviewDidText = (d) => REVIEW_DID.filter(([k]) => (d.did || []).includes(k)).map(([k, l]) => (k === 'other' && d.other ? d.other : l)).join(', ');
// Minutes reviewing this month, this year and in all, by the review's day.
export function reviewTotals(reviews, today) {
  const out = { month: 0, year: 0, all: 0 };
  for (const r of reviews || []) {
    const m = Number(r.data.mins) || 0, day = r.data.day || '';
    out.all += m;
    if (day.slice(0, 4) === today.slice(0, 4)) out.year += m;
    if (day.slice(0, 7) === today.slice(0, 7)) out.month += m;
  }
  return out;
}
// What did you review? Her last finished or started ones, newest first (by Watched on, or the
// latest time she watched part of it).
export function recentToReview(entries, n = 5) {
  const key = (e) => (e.data.status === 'started' ? lastSitting(e.data)?.day || '' : e.data.done || '');
  return entries.filter(reviewable).sort((a, b) => key(b).localeCompare(key(a)) || (b.data.at || 0) - (a.data.at || 0)).slice(0, n);
}
// The sheet, checked and made into a record: { data } or { msg } in plain words.
// f: { day, mins ('15' … '60' or 'other'), h, m, did, other, note }.
export function cleanReview(f, entry, today) {
  const day = f.day || today;
  if (day > today) return { msg: 'The day can’t be later than today.' };
  const mins = f.mins === 'other' ? lenOf({ h: f.h, m: f.m }) : Number(f.mins) || null;
  if (!mins) return { msg: f.mins === 'other' ? 'Type how long, in hours and minutes.' : 'Pick how long.' };
  const did = REVIEW_DID.map(([k]) => k).filter((k) => (f.did || []).includes(k));
  const other = did.includes('other') ? String(f.other || '').trim() : '';
  return { data: { entry: entry.id, title: entryTitle(entry.data), day, mins, did, other, note: String(f.note || '').trim(), at: Date.now() } };
}
// The sheet filled in from a review (Change), or new for today.
export function reviewForm(r, today) {
  if (!r) return { day: today, mins: '', h: '', m: '', did: [], other: '', note: '' };
  const d = r.data, chip = REVIEW_CHIPS.includes(d.mins);
  return { day: d.day, mins: chip ? String(d.mins) : 'other', h: chip ? '' : String(Math.floor(d.mins / 60)), m: chip ? '' : String(d.mins % 60), did: [...(d.did || [])], other: d.other || '', note: d.note || '' };
}

// ---------- Every date, and watching again (L3) ----------
// Worked out from her entries, reviews and quizzes when drawn; nothing new is saved for it.

// Which watches are the same one: an FI class by FI's list (or its title and session); a sermon
// by the first time she watched it (again), or itself.
export function watchKey(e) {
  const d = e.data;
  if (d.kind === 'fi' && d.fi?.course && d.fi.n != null) return `fi:${d.fi.course}:${d.fi.n}`;
  if (d.kind === 'fi' && d.course && d.session != null) return `fi:${String(d.course).trim().toLowerCase()}:${d.session}`;
  return d.again || e.id;
}
// The day of a watch: Watched on, or the first time she watched part of it.
export const watchDay = (d) => d.done || [...(d.sittings || [])].map((x) => x.day).sort()[0] || '';
const byWatch = (a, b) => (watchDay(a.data) || '9').localeCompare(watchDay(b.data) || '9') || (a.data.at || 0) - (b.data.at || 0);
// Every watch of the same one, watched or started (not planned), oldest first.
export function watchesOf(entries, e) {
  const k = watchKey(e);
  return entries.filter((x) => !x.earlier && x.data.kind === e.data.kind && (x.data.status === 'done' || x.data.status === 'started') && watchKey(x) === k).sort(byWatch);
}
// A second (or later) watch: another watched one of the same class or sermon came first.
export function isRewatch(e, entries) {
  if (e.earlier || !entryDone(e) || e.data.kind === 'own') return false;
  const k = watchKey(e);
  return entries.some((x) => x !== e && x.id !== e.id && entryDone(x) && x.data.kind === e.data.kind && watchKey(x) === k && byWatch(x, e) < 0);
}
// How many different ones she has watched: a class watched twice counts once.
export const watchedCount = (entries, kind) => new Set(entries.filter((e) => entryDone(e) && e.data.kind === kind).map(watchKey)).size;
// One row for each: the latest watch of each class or sermon (its row tells all its dates).
export function oneEach(list) {
  const seen = new Set();
  return list.filter((e) => { if (e.earlier || e.data.kind === 'own') return true; const k = watchKey(e); if (seen.has(k)) return false; seen.add(k); return true; });
}
// A watch to pick up instead of starting another: a started or planned one of the same.
export function openWatch(entries, e) {
  const k = watchKey(e);
  return entries.find((x) => x.data.kind === e.data.kind && (x.data.status === 'started' || x.data.status === 'planned') && watchKey(x) === k) || null;
}
// The dates of a book: every entry that covers it (with its reviews), newest first, and Earlier
// study (marked before Bible study had dates). { first, last, times, rows: [{ day, e } | { day, r, e } | { earlier }] }
export function bookHistory(entries, marks, reviews, book) {
  const ins = entries.filter((e) => entryDone(e) && covers(e.data.passages, book));
  const rows = [...ins.map((e) => ({ day: e.data.done || '', e })), ...(reviews || []).flatMap((r) => { const e = ins.find((x) => x.id === r.data.entry); return e ? [{ day: r.data.day || '', r, e }] : []; })]
    .sort((a, b) => b.day.localeCompare(a.day) || (b.r ? 1 : 0) - (a.r ? 1 : 0));
  const days = rows.map((x) => x.day).filter(Boolean).sort();
  if (marks?.[book]?.chapters?.length) rows.push({ earlier: true });
  return { first: days[0] || '', last: days.at(-1) || '', times: days.length, rows };
}
// The dates of a chapter, oldest first: each entry with any of its verses, each review of one, and
// Earlier study. [{ day, e } | { day, r, e } | { earlier }]
export function chapterHistory(entries, marks, reviews, book, ch) {
  const ins = entries.filter((e) => entryDone(e) && covers(e.data.passages, book, ch));
  const rows = [...ins.map((e) => ({ day: e.data.done || '', e })), ...(reviews || []).flatMap((r) => { const e = ins.find((x) => x.id === r.data.entry); return e ? [{ day: r.data.day || '', r, e }] : []; })]
    .sort((a, b) => a.day.localeCompare(b.day) || (a.r ? 1 : 0) - (b.r ? 1 : 0));
  return marks?.[book]?.chapters?.includes(ch) ? [{ earlier: true }, ...rows] : rows;
}

// ---------- Merging, worked out when drawn, never written (B2 review: no data loss) ----------

// Every verse her done sermons, classes and typed independent study cover: { 'book|ch': Set }.
function keptVerses(entries) {
  const out = {};
  for (const e of entries) {
    if (!entryDone(e) || !isKept(e)) continue;
    for (const p of e.data.passages || []) for (const ch of new Set([...p.chapters, ...(p.parts || []).map((r) => r.ch)])) {
      const set = out[p.book + '|' + ch] || (out[p.book + '|' + ch] = new Set());
      for (const v of versesIn([p], p.book, ch)) set.add(v);
    }
  }
  return out;
}
// What of a quick-tap entry or an Earlier study book is still shown: the verses not shown under
// a sermon, class or typed independent study. Nothing is moved, copied, emptied or deleted.
function notShownElsewhere(passages, kept) {
  let out = passages.map((p) => ({ ...p }));
  for (const p of passages) for (const ch of new Set([...p.chapters, ...(p.parts || []).map((r) => r.ch)])) {
    const k = kept[p.book + '|' + ch];
    if (k) out = setVerses(out, p.book, ch, [...versesIn([p], p.book, ch)].filter((v) => !k.has(v)));
  }
  return out;
}
// My study's rows: her done entries, newest first, with Earlier study books and quick-tap
// entries showing only what no sermon, class or typed study shows. One left with nothing (and
// no topic or note) is left out of the list, never deleted.
export function shownEntries(entries, marks) {
  const kept = keptVerses(entries);
  return doneEntries(entries, marks).map((e) => {
    if (isKept(e)) return e;
    const passages = notShownElsewhere(e.data.passages || [], kept);
    return passages.length || e.data.topic || e.data.note ? { ...e, data: { ...e.data, passages } } : null;
  }).filter(Boolean);
}

// My study's search: the title, class, topic, speaker, congregation, books and note.
export function matchEntry(e, q) {
  const qs = nameWords(q);
  if (!qs.length) return true;
  const d = e.data;
  const w = nameWords([d.title, d.course, d.topic, speakerName(d.speaker), congName(d.cong), d.cong ? STATE_NAME[d.cong.state] : '', (d.passages || []).map((p) => p.book).join(' '), d.note, STUDY_KINDS[d.kind]].join(' '));
  return qs.every((t) => w.some((x) => x.startsWith(t)));
}

// ---------- FI's list changed (B3) ----------
// An FI class she picked from FI's list keeps its own copy of the verses (fi.v: what FI's list
// said when she picked it). When a rebuilt list says something else, her class's row offers
// Use these verses or Keep mine, once (Keep mine is remembered as fi.kept). Her own changes to
// the verses are never asked about: only a change in FI's list is. Returns FI's verses as text
// ("Exodus 9:19–12:6"), or null when there's nothing to ask.
export function fiChanged(d, fiPassages) {
  if (d?.kind !== 'fi' || !d.fi) return null;
  const now = passagesText(fiPassages), mine = passagesText(d.passages);
  if (!now || mine === now || d.fi.kept === now) return null;
  if (d.fi.v != null && d.fi.v === now) return null; // FI's list is as it was; the difference is hers
  return now;
}

// ---------- The printed booklet (B5) ----------
// What she prints, worked out from her records and never written: 'done' (Completed),
// 'planned' or 'both'. from and to (optional) are Watched on / Studied on days; planned entries
// have none, so the days never leave one out. Earlier study (chapters marked before B1, with no
// day of their own) is in only when there's no From day.
//   { what, from, to, first, last (the days her entries cover), studied, planned (in the shape
//     studied() gives), books: { [book]: [{ e, text, planned }] }, noBook (entries with no
//     chapters), totals, classes, speakers }
export function booklet(entries, marks, { what = 'done', from = '', to = '' } = {}) {
  if (!['done', 'planned', 'both'].includes(what)) what = 'done';
  if (from && to && from > to) [from, to] = [to, from];
  const inDays = (d) => (!from || (d.done || '') >= from) && (!to || (d.done || '') <= to);
  const wantDone = what !== 'planned', wantPlan = what !== 'done';
  const done = wantDone ? entries.filter((e) => entryDone(e) && inDays(e.data)) : [];
  // Started (L1): listed with how far along she is, its chapters not shaded until she finishes.
  const started = wantDone ? startedEntries(entries).filter((e) => inDays({ done: lastSitting(e.data)?.day || '' })) : [];
  const early = wantDone && !from ? marks || {} : {};
  const shown = shownEntries(done, early).filter((e) => e.data.passages?.length || isKept(e))
    .sort((a, b) => (a.data.done || '').localeCompare(b.data.done || '') || (a.data.at || 0) - (b.data.at || 0));
  const plan = wantPlan ? plannedEntries(entries) : [];
  const studiedMap = wantDone ? studied(done, early) : {};
  const plannedMap = wantPlan ? studied(plan.map((e) => ({ ...e, data: { ...e.data, status: 'done' } })), {}) : {};
  // Under each book: the entries that cover it, oldest first, then what she's started, then her plan in order.
  const rowsAll = () => [...shown.map((e) => ({ e, planned: false, ...(isRewatch(e, entries) ? { again: true } : {}) })), ...started.map((e) => ({ e, planned: false, started: true })), ...plan.map((e) => ({ e, planned: true }))];
  const books = {};
  for (const [book] of BOOKS) {
    const rows = rowsAll()
      .map((r) => ({ ...r, p: (r.e.data.passages || []).find((p) => p.book === book) }))
      .filter((r) => r.p && (r.p.chapters.length || r.p.parts?.length))
      .map(({ e, planned, started: st, again, p }) => ({ e, planned, ...(st ? { started: true } : {}), ...(again ? { again: true } : {}), text: !p.parts?.length && p.chapters.length === chaptersOf(book) && p.chapters.length > 1 ? `${book} 1–${p.chapters.length}` : passagesText([p]) }));
    if (rows.length) books[book] = rows;
  }
  // A sermon or class with no chapters given still prints, in its own short list.
  const noBook = rowsAll().filter((r) => !(r.e.data.passages || []).length).map((r) => ({ ...r, text: '' }));
  // The totals on the cover.
  const heard = shown.filter((e) => e.data.kind === 'sermon' || e.data.kind === 'fi');
  const spKey = (s) => s?.id || speakerName(s);
  const places = new Set(heard.map((e) => e.data.cong).filter(Boolean).map((c) => (c.country && c.country !== 'US' ? c.country : c.state)).filter(Boolean));
  const doneCh = Object.values(studiedMap).reduce((n, m) => n + m.chapters.length, 0);
  const planCh = Object.entries(plannedMap).reduce((n, [b, m]) => n + m.chapters.filter((c) => !studiedMap[b]?.chapters.includes(c)).length, 0);
  const totals = {
    chapters: doneCh, books: BOOKS.filter(([b, c]) => (studiedMap[b]?.chapters.length || 0) >= c).length,
    sermons: watchedCount(shown, 'sermon'), classes: watchedCount(shown, 'fi'),
    own: shown.filter((e) => e.data.kind === 'own').length,
    speakers: new Set(heard.map((e) => spKey(e.data.speaker)).filter(Boolean)).size, places: places.size,
    planned: plan.length, plannedChapters: planCh, started: started.length,
  };
  // The last page: FI classes by class, sessions in order; the speakers she heard, most first.
  const byCourse = new Map();
  for (const r of rowsAll().filter((r) => r.e.data.kind === 'fi')) {
    const k = r.e.data.course || 'FI class';
    if (!byCourse.has(k)) byCourse.set(k, []);
    byCourse.get(k).push(r);
  }
  const classes = [...byCourse].map(([course, rows]) => ({ course, rows: rows.sort((a, b) => (a.e.data.session ?? 1e9) - (b.e.data.session ?? 1e9) || a.planned - b.planned || !!a.started - !!b.started) }))
    .sort((a, b) => a.course.localeCompare(b.course));
  const sp = new Map();
  for (const e of heard) {
    const k = spKey(e.data.speaker); if (!k) continue;
    const s = sp.get(k) || { name: speakerName(e.data.speaker), last: e.data.speaker.last || '', congs: new Set(), times: 0 };
    s.times++; if (e.data.kind === 'sermon' && e.data.cong) s.congs.add(congName(e.data.cong));
    sp.set(k, s);
  }
  const speakers = [...sp.values()].map((s) => ({ name: s.name, congs: [...s.congs].filter(Boolean).sort(), times: s.times }))
    .sort((a, b) => b.times - a.times || a.name.localeCompare(b.name));
  const days = shown.map((e) => e.data.done).filter(Boolean).sort();
  return { what, from, to, first: days[0] || '', last: days.at(-1) || '', studied: studiedMap, planned: plannedMap, books, noBook, totals, classes, speakers };
}
// One chapter's square on the booklet: 'done', 'part' (some verses), 'planned' or ''.
export function bookletSquare(b, book, ch) {
  if (b.studied[book]?.chapters.includes(ch)) return 'done';
  if (b.studied[book]?.parts?.[ch]) return 'part';
  if (b.planned[book]?.chapters.includes(ch) || b.planned[book]?.parts?.[ch]) return 'planned';
  return '';
}
