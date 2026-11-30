// Bible study, deeper (Phase 11, session B1; docs/BIBLE-STUDY-PLAN.md): sermons, FI classes
// and her own study, each with its books and chapters, and the speakers and congregations
// they came from.
//
// study '<id>': { kind: 'sermon' | 'fi' | 'own', status: 'done' | 'planned',
//   title, course (FI class title), session, sessions, topic (own study),
//   speaker: { id, title, first, last } | null, cong: { id, city, state, country } | null,
//   given, done (dates), passages: [{ book, chapters }], note,
//   quick: true (made by quick taps), last: { book, ch } (the last chapter tapped), at (ms) }
// speakers '<id>': { title, first, last, congs: [{ id, role }], role, mine: true }
//   (her own speakers, and her changes to COGWA's by the same id; hers win)
// congs '<id>': { city, state, country, mine: true }
//
// Earlier study is never stored: it is read from the Phase 6 'bible-<book>' records, which
// stay where they are (no copying, so nothing she marked can be lost or doubled).
import { BOOKS, chaptersOf, chapterName } from './bible.js';
import { CONGS, SPEAKERS } from './cogwa.js';

export const STUDY_KINDS = { sermon: 'Sermon', fi: 'FI class', own: 'Independent study', earlier: 'Earlier study' };
export const ROLES = ['Minister', 'Associate minister', 'Elder', 'Deacon'];

export const STATES = [['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming']];
const STATE_NAME = Object.fromEntries(STATES);

// "Jon" and "jón" match alike.
const foldText = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nameWords = (s) => foldText(s).split(/[^a-z0-9]+/).filter(Boolean);
const idSlug = (s) => nameWords(s).join('-');

// ---------- Speakers and congregations ----------

// Her records win over the shipped list, by id. mine: { [id]: data }.
export function allCongs(mine = {}) {
  const out = new Map(CONGS.map((c) => [c.id, { ...c }]));
  for (const [id, c] of Object.entries(mine)) out.set(id, { ...out.get(id), ...c, id });
  return [...out.values()];
}
export function allSpeakers(mine = {}) {
  const out = new Map(SPEAKERS.map((s) => [s.id, { ...s, congs: s.congs.map((c) => ({ ...c })) }]));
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
export const speakerRef = (s) => (s ? { id: s.id, title: s.title || '', first: s.first || '', last: s.last || '' } : null);
export const congRef = (c) => (c ? { id: c.id, city: c.city || '', state: c.state || '', country: c.country || '' } : null);

// ---------- Books and chapters ----------

// Chapters added to a list of passages, in book order.
export function addChapters(passages, book, chs) {
  const max = chaptersOf(book);
  const out = (passages || []).map((p) => ({ book: p.book, chapters: [...p.chapters] }));
  let p = out.find((x) => x.book === book);
  if (!p) { p = { book, chapters: [] }; out.push(p); }
  p.chapters = [...new Set([...p.chapters, ...chs.filter((c) => c >= 1 && c <= max)])].sort((a, b) => a - b);
  return sortPassages(out.filter((x) => x.chapters.length));
}
export function removeChapters(passages, book, chs) {
  const drop = new Set(chs);
  return (passages || []).map((p) => (p.book === book ? { book, chapters: p.chapters.filter((c) => !drop.has(c)) } : p)).filter((p) => p.chapters.length);
}
const bookIndex = (b) => BOOKS.findIndex(([n]) => n === b);
export const sortPassages = (ps) => [...ps].sort((a, b) => bookIndex(a.book) - bookIndex(b.book));
export const covers = (passages, book, ch) => (passages || []).some((p) => p.book === book && (ch == null || p.chapters.includes(ch)));

// "1–4, 7"
function ranges(chs) {
  const out = [];
  for (let i = 0; i < chs.length; i++) {
    let j = i;
    while (j + 1 < chs.length && chs[j + 1] === chs[j] + 1) j++;
    out.push(i === j ? `${chs[i]}` : `${chs[i]}–${chs[j]}`);
    i = j;
  }
  return out.join(', ');
}
// Just the chapters of one book: "Whole book", "Ch. 1–3, 5".
export const chaptersText = (book, chs) => (chs.length === chaptersOf(book) ? 'Whole book' : `Ch. ${ranges(chs)}`);
// "Ruth · Matthew 5–7 · Psalm 24"
export function passagesText(passages) {
  return sortPassages(passages || []).map(({ book, chapters }) => {
    if (chapters.length === chaptersOf(book) && chapters.length > 1) return book;
    if (chapters.length === 1) return chapterName(book, chapters[0]);
    return `${book} ${ranges(chapters)}`;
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
// Every done entry, hers and Earlier study, newest first.
export function doneEntries(entries, marks) {
  return [...entries.filter((e) => e.data.status !== 'planned'), ...earlierEntries(marks)]
    .sort((a, b) => (b.data.done || '').localeCompare(a.data.done || '') || (b.data.at || 0) - (a.data.at || 0));
}

// Which chapters are studied: every done entry's chapters, added together, by book, in the
// shape bible.js already reads ({ [book]: { book, chapters, last } }).
export function studied(entries, marks) {
  const out = {};
  for (const e of doneEntries(entries, marks)) for (const p of e.data.passages || []) {
    const m = out[p.book] || (out[p.book] = { book: p.book, chapters: [] });
    m.chapters = [...new Set([...m.chapters, ...p.chapters])].sort((a, b) => a - b);
  }
  const last = lastEntryStudied(entries, marks);
  if (last && out[last.book]) out[last.book].last = { ch: last.ch, date: last.date, at: 1 };
  return out;
}

// The chapter she studied most recently: the done entry with the latest Watched on (or
// Studied on), and on the same day the one saved last. A sermon backfilled to March never
// moves today's next chapter.
export function lastEntryStudied(entries, marks) {
  const best = doneEntries(entries, marks).find((e) => e.data.passages?.length);
  if (!best) return null;
  const d = best.data;
  let ch = d.last && covers(d.passages, d.last.book, d.last.ch) ? d.last : null;
  if (!ch) { const p = sortPassages(d.passages).at(-1); ch = { book: p.book, ch: p.chapters.at(-1) }; }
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

// A new independent study with no topic or note is the same as tapping its chapters: it joins
// that day's quick entry. Returns { id (null for a new one), data }.
export function joinDay(entries, entry, at = Date.now()) {
  const e = entries.find((x) => x.data.kind === 'own' && x.data.quick && x.data.status === 'done' && x.data.done === entry.done);
  const base = e?.data || { ...entry, quick: true, passages: [] };
  let passages = base.passages;
  for (const p of entry.passages) passages = addChapters(passages, p.book, p.chapters);
  const lastP = sortPassages(entry.passages).at(-1);
  return { id: e?.id || null, data: { ...base, passages, last: lastP ? { book: lastP.book, ch: lastP.chapters.at(-1) } : base.last, at } };
}

// An entry she typed something into (not just tapped): taking a chapter off it is asked first.
export const isKept = (e) => !e.earlier && !(e.data.kind === 'own' && e.data.quick && !e.data.topic && !e.data.note);

// Who holds a chapter: { kept: entries she'd be asked about, loose: quick-tap entries, earlier: bool }.
export function holders(entries, marks, book, ch) {
  const hit = entries.filter((e) => e.data.status !== 'planned' && covers(e.data.passages, book, ch));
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
  const done = f.status === 'planned' ? null : (f.done || today);
  if (done && !okDay(done)) return { error: 'Pick the day you watched it.' };
  if (done && done > today) return { error: 'The day you watched it can’t be later than today.' };
  if (f.given && !okDay(f.given)) return { error: 'Pick the day it was given, or leave it empty.' };
  const session = f.session === '' || f.session == null ? null : Math.round(Number(f.session));
  const sessions = f.sessions === '' || f.sessions == null ? null : Math.round(Number(f.sessions));
  if (kind === 'fi' && session != null && !(session >= 1)) return { error: 'The session is a number, like 3.' };
  const e = {
    kind, status: f.status === 'planned' ? 'planned' : 'done',
    title: kind === 'sermon' ? t(f.title) : '', course: kind === 'fi' ? t(f.course) : '',
    session: kind === 'fi' ? session : null, sessions: kind === 'fi' && sessions >= 1 ? sessions : null,
    topic: kind === 'own' ? t(f.topic) : '',
    speaker: kind === 'own' ? null : f.speaker || null, cong: kind === 'sermon' ? f.cong || null : null,
    given: kind === 'own' ? null : f.given || null, done,
    passages: sortPassages((f.passages || []).filter((p) => p.chapters?.length)), note: String(f.note || '').trim(),
  };
  if (f.quick && kind === 'own') e.quick = true;
  if (f.last) e.last = f.last;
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
// Moving one up or down: the changed entries as { id, data }, each with its new order.
export function moveInPlan(entries, id, dir) {
  const list = plannedEntries(entries), i = list.findIndex((e) => e.id === id), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  [list[i], list[j]] = [list[j], list[i]];
  return list.map((e, n) => ({ id: e.id, data: { ...e.data, order: n + 1 } })).filter((x, n) => list[n].data.order !== n + 1);
}

// ---------- Merging earlier marks (B2) ----------

// When a done sermon, class or typed independent study covers chapters that are only in a
// quick-tap entry or her Earlier study, those chapters move into it. What would move:
// [{ src: 'quick', id, day, book, chapters } | { src: 'earlier', day, book, chapters }].
// A sermon or class never takes chapters from another sermon or class.
export function absorbable(entries, marks, passages, selfId) {
  const out = [];
  for (const e of entries) {
    if (e.id === selfId || e.data.status === 'planned' || isKept(e)) continue;
    for (const p of e.data.passages || []) {
      const chs = p.chapters.filter((c) => covers(passages, p.book, c));
      if (chs.length) out.push({ src: 'quick', id: e.id, day: e.data.done || '', book: p.book, chapters: chs });
    }
  }
  for (const m of Object.values(marks || {})) {
    const chs = (m?.chapters || []).filter((c) => covers(passages, m.book, c));
    if (chs.length) out.push({ src: 'earlier', day: m.last?.date || '', book: m.book, chapters: chs });
  }
  return out;
}
// The chapters an entry took in, kept on it as merged: [{ src, day, book, chapters }], so
// removing it, taking a chapter off it or moving it back to her plan gives them back where
// they came from (nothing she marked is lost).
export function mergedLeft(merged, passages) {
  const left = [], back = [];
  for (const m of merged || []) {
    const stay = m.chapters.filter((c) => covers(passages, m.book, c)), gone = m.chapters.filter((c) => !stay.includes(c));
    if (stay.length) left.push({ ...m, chapters: stay });
    if (gone.length) back.push({ ...m, chapters: gone });
  }
  return { left, back };
}

// My study's search: the title, class, topic, speaker, congregation, books and note.
export function matchEntry(e, q) {
  const qs = nameWords(q);
  if (!qs.length) return true;
  const d = e.data;
  const w = nameWords([d.title, d.course, d.topic, speakerName(d.speaker), congName(d.cong), d.cong ? STATE_NAME[d.cong.state] : '', (d.passages || []).map((p) => p.book).join(' '), d.note, STUDY_KINDS[d.kind]].join(' '));
  return qs.every((t) => w.some((x) => x.startsWith(t)));
}
