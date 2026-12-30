// My Collection (docs/COLLECTION-PLAN.md, session 4): everything she owns, by name, with photos,
// so in the store she can type a name and see whether she already has it. Plain math, no screen code.
//
// Records (encrypted and synced like everything else):
//   'collection'          { name, tags: [tagId], bought: date, from: text (Purchased from), done: date | 'yes' | '' (Completed),
//                           photos: { finished: file | null, box: file | null }, preview: data URL | '',
//                           forWho: tagId | '', price: number | null, note, author, isbn, barcode,
//                           given: { to: tagId | '', on: date } | null, year, pages,
//                           lookup: 'pending' | '' (saved by its ISBN with no signal; the title fills in later),
//                           wish: true when it's on her Wish list (looking for it, not bought yet; no Bought),
//                           Books, Movies and Games (Jen, Dec 2): type: 'book' | 'movie' | 'game' | '',
//                           publisher (a movie's studio), minutes (running time, play time), series, volume
//                           (a game's series is "Expansion of"), category (comma separated), summary,
//                           format, rating (movies), gameKind, players, ages (games),
//                           lent: { to: tagId | '', on: date } | null (Lent to, all three),
//                           animated: true | false | null (movies: Animated or Live action; null when not set),
//                           Toys (Jen, Dec 4): type 'toy', toyKind, publisher (its Brand), ages, batteries
//                           (Needs batteries, like "AA ×3") }
//                           format is the version she has: DVD or Blu-ray for a movie, Hardcover or Paperback
//                           for a book, the console for a video game (Jen, Dec 2: copies).
//   'collection_tags'     { name, kind: 'person' | 'plain', personId?, contactId?, mergedInto? }
//                         personId: a name tag for someone in People (People P2, Jen, Dec 4); contactId: a
//                         doctor's or business's, or (from before) a Person contact's, moved to personId on her phone
//   'collection_buckets'  { name, kind: 'plain' | 'kit' | 'book' | 'movie' | 'game' | 'toy', tags: [tagId], notDoneOnly, hideGiven, color, order }
//                         A Books, Movies, Games or Toys bucket shows every item of that type, and anything with its tags.
// Items point at tags; a bucket is a saved search of tags (any of them), so one item shows in every
// bucket it fits and changing it once changes it everywhere. A merged tag is kept as a pointer, so
// an item another phone saved with the old tag still counts under the new one.
// Records here are { id, data } as store.all gives them.

export const MAX_NAME = 80;
export const COLORS = ['t-purple', 't-green', 't-yellow', 't-teal'];
// Starting tags and bucket (Jen, Nov 30), with fixed ids so two phones starting at once write the
// same records, never two of each. She can keep, rename or delete any of them.
export const STARTING_TAGS = [
  ['ctag-book', 'Book'], ['ctag-book-nook', 'Book Nook'], ['ctag-toy', 'Toy'], ['ctag-electronic', 'Electronic'],
  ['ctag-plushy', 'Plushy'], ['ctag-dinosaur', 'Dinosaur'], ['ctag-minecraft', 'Minecraft'], ['ctag-gift', 'Gift'],
].map(([id, name]) => ({ id, data: { name, kind: 'plain' } }));
// Books, Movies and Games (Jen, Dec 2): one bucket each, added once to every collection (a
// Books bucket she already made becomes the Books kind). Fixed ids, so two phones agree.
export const TYPE_BUCKETS = [
  { id: 'cbucket-books', data: { name: 'Books', kind: 'book', tags: ['ctag-book'], notDoneOnly: false, hideGiven: false, color: 't-yellow' } },
  { id: 'cbucket-movies', data: { name: 'Movies', kind: 'movie', tags: [], notDoneOnly: false, hideGiven: false, color: 't-teal' } },
  { id: 'cbucket-games', data: { name: 'Games', kind: 'game', tags: [], notDoneOnly: false, hideGiven: false, color: 't-green' } },
  // Toys (Jen, Dec 4): added once too, a Toys bucket she made becomes the Toys kind.
  { id: 'cbucket-toys', data: { name: 'Toys', kind: 'toy', tags: ['ctag-toy'], notDoneOnly: false, hideGiven: false, color: 't-purple' } },
];
// What adding them changes: [{ id, data }] to save (new buckets, or her Books bucket turned into the Books kind).
// kinds: only these (Toys came later, so a bucket she deleted isn't added back).
export function typeBucketChanges(buckets, liveTagIds, kinds = ITEM_KINDS) {
  const out = [];
  let order = buckets.length;
  for (const t of TYPE_BUCKETS.filter((x) => kinds.includes(x.data.kind))) {
    if (buckets.some((b) => b.id === t.id || b.data.kind === t.data.kind)) continue;
    const same = buckets.find((b) => b.data.kind === 'plain' && plain(b.data.name) === plain(t.data.name));
    if (same) { out.push({ id: same.id, data: { ...same.data, kind: t.data.kind } }); continue; }
    out.push({ id: t.id, data: { ...t.data, tags: t.data.tags.filter((x) => liveTagIds.includes(x)), order: order++ } });
  }
  return out;
}
export const STARTING_BUCKETS = [
  { id: 'cbucket-book-nooks', data: { name: 'Book Nooks', kind: 'kit', tags: ['ctag-book-nook'], notDoneOnly: false, color: 't-purple', order: 0 } },
];

// ---- Books, Movies and Games (Jen, Dec 2) ----
// Each type's words. Only the name is needed; her form shows `basics`, and the rest are under More
// details, which Claude's import or the book lookup fill in (Jen: "she probably won't know").
// The same kind of detail is on the same line for all three: Publisher / Studio / Publisher,
// Pages / Running time / Play time.
export const ITEM_KINDS = ['book', 'movie', 'game', 'toy'];
export const ITEM_TYPES = [['book', 'Book'], ['movie', 'Movie'], ['game', 'Game'], ['toy', 'Toy'], ['', 'Something else']];
export const BUCKET_KINDS = [['plain', 'Plain'], ['kit', 'Kit'], ['book', 'Books'], ['movie', 'Movies'], ['game', 'Games'], ['toy', 'Toys']];
// Toys (Jen, Dec 4): what kind of toy.
export const TOY_KINDS = ['Plush', 'Building set', 'Doll', 'Action figure', 'Vehicle', 'Puzzle', 'Arts & crafts', 'Outdoor', 'Electronic', 'Baby/toddler', 'Other'];
export const FORMATS = ['DVD', 'Blu-ray', '4K', 'VHS'];
export const RATINGS = ['G', 'PG', 'PG-13', 'R', 'Not rated'];
export const BOOK_FORMATS = ['Hardcover', 'Paperback', 'Board book', 'Audiobook'];
// Video games (Jen, Dec 2): the console is the game's format, so a Wii and a PC copy are two copies.
export const GAME_KINDS = ['Board', 'Card', 'Puzzle', 'Video game', 'Other'];
export const CONSOLES = ['PlayStation 5', 'PlayStation 4', 'PlayStation 3', 'PlayStation 2', 'Xbox', 'Nintendo Switch', 'Wii U', 'Wii', 'Nintendo DS', 'PC'];
// A video game saved before Video game was a kind ("Other" with "Video game · Wii" as its category),
// as it reads now: { gameKind: 'Video game', format: 'Wii', category: '' }.
export function videoGame(d) {
  const m = d?.gameKind === 'Other' && /^Video game(?: · (.+))?$/.exec(String(d.category || '').trim());
  return m ? { gameKind: 'Video game', format: d.format || m[1] || '', category: '' } : null;
}
// Short console names for lists and search (Jen, Dec 2: "like PS5"); the item page and print say them in full.
export const SHORT_CONSOLES = { 'PlayStation 5': 'PS5', 'PlayStation 4': 'PS4', 'PlayStation 3': 'PS3', 'PlayStation 2': 'PS2', PlayStation: 'PS1', 'Nintendo Switch': 'Switch', 'Nintendo DS': 'DS' };
export const shortConsole = (s) => SHORT_CONSOLES[s] || s || '';
export const TYPE_WORDS = {
  book: { name: 'Title', maker: 'Author', photo: 'Cover', category: 'Category', company: 'Publisher', length: 'Pages', series: 'Series', volume: 'Volume', code: 'ISBN', example: 'For example Wonder' },
  movie: { name: 'Title', maker: 'Director', photo: 'Cover', category: 'Genre', company: 'Studio', length: 'Running time (minutes)', series: 'Series', volume: 'Number', code: 'Barcode', example: 'For example The Princess Bride' },
  game: { name: 'Title', maker: 'Designer', photo: 'Box photo', category: 'Category', company: 'Publisher', length: 'Play time (minutes)', series: 'Expansion of', volume: '', code: 'Barcode', example: 'For example Ticket to Ride' },
  toy: { name: 'Name', maker: '', photo: 'Photo', category: '', company: 'Brand', length: '', series: '', volume: '', code: 'Barcode', example: 'For example Raptor Roar' },
};
// An item's type: its own, or Book for one saved by its ISBN before types existed.
export const itemType = (d) => (ITEM_KINDS.includes(d?.type) ? d.type : d?.isbn ? 'book' : '');
// The short line under a typed item's name: "R. J. Palacio · 2012", "DVD · 1987", "Board · 2–5 players".
export function detailLine(d) {
  const t = itemType(d);
  if (t === 'book') return [d.author, d.year].filter(Boolean).join(' · ');
  if (t === 'movie') return [d.animated === true ? 'Animated' : '', d.format, d.year].filter(Boolean).join(' · ');
  // A video game says its console ("Video game · Wii") (Jen, Dec 2).
  if (t === 'toy') return [d.toyKind, d.ages ? `Ages ${d.ages}` : ''].filter(Boolean).join(' · ');
  if (t === 'game') { const v = videoGame(d) || d; return [v.gameKind === 'Video game' ? ['Video game', shortConsole(v.format)].filter(Boolean).join(' · ') : d.gameKind, d.players ? `${d.players} players` : ''].filter(Boolean).join(' · '); }
  return '';
}
// Categories (or genres) she's used for this type, for one-tap suggestions: every one, A to Z
// (Jen, Dec 13: only the 8 most used showed, so a new genre never appeared). "comedy" and
// "Comedy" are one, with its capital letter if she ever typed one.
export function pastCategories(items, type) {
  const n = new Map();
  for (const i of items) if (itemType(i.data) === type) for (const k of String(i.data.category || '').split(',').map((x) => x.trim()).filter(Boolean)) { const was = n.get(k.toLowerCase()); if (!was || (was === was.toLowerCase() && k !== k.toLowerCase())) n.set(k.toLowerCase(), k); }
  return [...n.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}
// Adds or takes off one category in a comma-separated list.
export function toggleCategory(list, k) {
  const have = String(list || '').split(',').map((x) => x.trim()).filter(Boolean);
  return (have.some((x) => x.toLowerCase() === k.toLowerCase()) ? have.filter((x) => x.toLowerCase() !== k.toLowerCase()) : [...have, k]).join(', ');
}

// ---- words ----
// Lower case, no accents, punctuation as spaces, one space between words.
export function plain(s) {
  return String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
const SMALL = new Set(['the', 'a', 'an']);
const core = (s) => plain(s).split(' ').filter((w) => w && !SMALL.has(w)).join(' ');
// One letter changed, added or left out.
function oneEdit(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0, j = 0, diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++diff > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}
// "Close enough" names: the same after dropping case, accents, punctuation and "the", "a", "an",
// or one letter apart when both are 5 letters or more. Different numbers are never close: Toy Story 2
// and Toy Story 3, or 101 and 102 Dalmatians, are two things (Jen, Dec 2).
const digitsOf = (s) => (s.match(/\d+/g) || []).join(' ');
export function closeEnough(a, b) {
  const x = core(a), y = core(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 5 && digitsOf(x) === digitsOf(y) && oneEdit(x, y);
}

// ---- A to Z and copies (Jen, Dec 2) ----
// Her lists are A to Z, the way a shelf is: "The", "A" and "An" at the start don't count, so The
// Lion King is under L. Names starting with a number are under #.
export const sortName = (s) => plain(s).replace(/^(the|a|an) /, '');
export const letterOf = (s) => { const ch = sortName(s).charAt(0).toUpperCase(); return /[A-Z]/.test(ch) ? ch : '#'; };
export const byName = (list) => [...list].sort((a, b) => sortName(a.data.name).localeCompare(sortName(b.data.name)) || (a.data.format || '').localeCompare(b.data.format || '') || (a.data.bought || '').localeCompare(b.data.bought || ''));
// Two copies of the same thing: the same type and title, and the same year (and author, for a book)
// when both have one. The format can differ: a DVD and a Blu-ray, a hardcover and a paperback, or
// a Wii and a PC game are copies too. Toy Story 2 and 3, or a remake from another year, are not.
export function sameThing(a, b) {
  if (itemType(a) !== itemType(b) || !core(a.name) || core(a.name) !== core(b.name)) return false;
  if (a.year && b.year && Number(a.year) !== Number(b.year)) return false;
  return !(itemType(a) === 'book' && a.author && b.author && core(a.author) !== core(b.author));
}
// A list with copies together: [{ item: the first, copies: [every copy, the first one too] }], in
// the list's order. Wish list items are never copies of what she owns.
export function groupCopies(list) {
  const out = [], byKey = new Map();
  for (const i of list) {
    const k = `${itemType(i.data)}|${core(i.data.name)}|${!!i.data.wish}`;
    const g = (byKey.get(k) || []).find((x) => sameThing(x.item.data, i.data));
    if (g) { g.copies.push(i); continue; }
    const n = { item: i, copies: [i] };
    out.push(n); byKey.set(k, [...(byKey.get(k) || []), n]);
  }
  return out;
}
// Every copy she has of an item (it too), A to Z by format.
export const copiesOf = (items, item) => byName(items.filter((i) => i.id === item.id || (!!i.data.wish === !!item.data.wish && sameThing(i.data, item.data))));
// What tells one copy from another: "Blu-ray · Diamond Edition", "Paperback", "Wii".
export const copyLine = (d) => [(videoGame(d) || d).format, d.note].filter(Boolean).join(' · ');
// Groups under their first letter: [{ letter, groups }], A to Z, with # first.
export function byLetter(groups) {
  const out = [];
  for (const g of groups) { const l = letterOf(g.item.data.name); const last = out[out.length - 1]; if (last?.letter === l) last.groups.push(g); else out.push({ letter: l, groups: [g] }); }
  return out;
}
// A movie she marked Animated or Live action; filter: 'yes' | 'no' | '' (all).
export const animatedFilter = (list, filter) => (filter === 'yes' ? list.filter((i) => i.data.animated === true) : filter === 'no' ? list.filter((i) => i.data.animated === false) : list);

// Games: What kind? and, for video games, Which console? (Jen, Dec 2), like Animated or Live action
// on Movies. The kinds and consoles offered are only the ones in the list.
const gameOf = (d) => videoGame(d) || d;
const isGame = (i) => itemType(i.data) === 'game';
// A to Z (Jen, Dec 2), like her shelves.
export const gameKindsIn = (list) => GAME_KINDS.filter((k) => list.some((i) => isGame(i) && gameOf(i.data).gameKind === k)).sort((a, b) => a.localeCompare(b));
export function consolesIn(list) {
  const have = new Set(list.filter((i) => isGame(i) && gameOf(i.data).gameKind === 'Video game').map((i) => gameOf(i.data).format).filter(Boolean));
  return [...have].sort((a, b) => shortConsole(a).localeCompare(shortConsole(b), undefined, { numeric: true })); // A to Z by the short name: PC, PS1, PS2, PS4, PS5, Wii
}
export function gameFilter(list, { kind = '', console = '' } = {}) {
  if (!kind) return list;
  return list.filter((i) => { const g = gameOf(i.data); return isGame(i) && g.gameKind === kind && (kind !== 'Video game' || !console || g.format === console); });
}
// A bucket's list after the filters she picked: f = { anim, gameKind, console }. The print page
// uses it too, so it prints what she's looking at.
export function bucketFilter(list, bucketKind, f = {}, tags = []) {
  if (bucketKind === 'movie') return animatedFilter(list, f.anim || '');
  if (bucketKind === 'game') return gameFilter(list, { kind: f.gameKind || '', console: f.console || '' });
  if (bucketKind === 'toy') return toyFilter(list, tags, f.toy || {});
  return list;
}
// Those filters in words, for the print page's heading: "Animated", "Video game · PS2",
// "For Emma · Building set · Christmas 2026 · Not given yet". nameOf: a tag's name.
export function filterWords(bucketKind, f = {}, nameOf = (x) => x) {
  if (bucketKind === 'movie') return f.anim === 'yes' ? ['Animated'] : f.anim === 'no' ? ['Live action'] : [];
  if (bucketKind === 'game' && f.gameKind) return [f.gameKind, f.gameKind === 'Video game' && f.console ? shortConsole(f.console) : ''].filter(Boolean);
  if (bucketKind === 'toy') { const t = f.toy || {}; return [t.who ? `For ${nameOf(t.who)}` : '', t.kind || '', t.tag ? nameOf(t.tag) : '', t.notGiven ? 'Not given yet' : ''].filter(Boolean); }
  return [];
}

// Toys (Jen, Dec 4): For who, What kind, a tag (her occasions, like Christmas 2026, are tags) and
// Not given yet; sorted Newest bought, A to Z, For who or Price. toy: { who, kind, tag, notGiven, sort }.
export const TOY_SORTS = [['new', 'Newest bought'], ['az', 'A to Z'], ['who', 'For who'], ['price', 'Price']];
const isToy = (i) => itemType(i.data) === 'toy';
// What the toys in a list offer to filter by. Who: the people they're for. Tags: the tags on them,
// leaving out name tags (For who has those) and the bucket's own (every toy would have it).
// { who: [tagId], kinds: [kind], tags: [tagId] }, each A to Z. nameOf: a tag's name.
export function toyChoices(list, tags = [], { skip = [], nameOf = (x) => x } = {}) {
  const toys = list.filter(isToy), byName = (a, b) => String(nameOf(a)).localeCompare(String(nameOf(b)));
  const live = new Map(tags.map((t) => [t.id, t])), skipped = new Set(skip.map((x) => tagRoot(tags, x)));
  const who = [...new Set(toys.map((i) => (i.data.forWho ? tagRoot(tags, i.data.forWho) : '')).filter((x) => x && live.has(x)))].sort(byName);
  const kinds = TOY_KINDS.filter((k) => toys.some((i) => i.data.toyKind === k)).sort((a, b) => a.localeCompare(b));
  const tg = [...new Set(toys.flatMap((i) => itemTagIds(i, tags)))].filter((x) => live.get(x)?.data.kind !== 'person' && !skipped.has(x)).sort(byName);
  return { who, kinds, tags: tg };
}
export function toyFilter(list, tags = [], { who = '', kind = '', tag = '', notGiven = false } = {}) {
  if (!who && !kind && !tag && !notGiven) return list;
  return list.filter((i) => isToy(i) && (!who || (i.data.forWho && tagRoot(tags, i.data.forWho) === who)) && (!kind || i.data.toyKind === kind)
    && (!tag || itemTagIds(i, tags).includes(tag)) && !(notGiven && i.data.given));
}
// A list in the order she picked: Newest bought (the start), A to Z, For who (then A to Z) or
// Price (highest first, no price last).
export function toySort(list, sort = 'new', nameOf = (x) => x) {
  const az = (a, b) => a.data.name.localeCompare(b.data.name);
  if (sort === 'az') return byName(list);
  if (sort === 'who') return [...list].sort((a, b) => (a.data.forWho ? 0 : 1) - (b.data.forWho ? 0 : 1) || String(a.data.forWho ? nameOf(a.data.forWho) : '').localeCompare(String(b.data.forWho ? nameOf(b.data.forWho) : '')) || az(a, b));
  if (sort === 'price') return [...list].sort((a, b) => (b.data.price ?? -1) - (a.data.price ?? -1) || az(a, b));
  return newestFirst(list);
}
// The toys she has from before Toys (Jen, Dec 4: "yes convert existing toys"): everything tagged
// Toy that isn't a book, movie or game yet becomes a toy. [{ id, data }] to save.
export function toyChanges(items, tags) {
  const toyTags = new Set(tags.filter((t) => !t.data.mergedInto && (t.id === 'ctag-toy' || ['toy', 'toys'].includes(plain(t.data.name)))).map((t) => t.id));
  if (!toyTags.size) return [];
  return items.filter((i) => !itemType(i.data) && (i.data.tags || []).some((x) => toyTags.has(tagRoot(tags, x)))).map((i) => ({ id: i.id, data: { ...i.data, type: 'toy' } }));
}

// Show in (Jen, Dec 4): her buckets as chips on the item form. A tap puts it in that bucket (a
// Books, Movies, Games or Toys bucket makes it that type; any other gives it the bucket's first
// tag), or takes it out (the type and the bucket's tags come off). The new { type, tags }.
export function showIn(d, bucket, tags, on) {
  const typed = ITEM_KINDS.includes(bucket.data.kind), own = new Set(bucket.data.tags.map((x) => tagRoot(tags, x)));
  if (on) {
    if (typed) return { type: bucket.data.kind, tags: [...d.tags] };
    const has = d.tags.some((x) => own.has(tagRoot(tags, x)));
    return { type: d.type || '', tags: has || !bucket.data.tags.length ? [...d.tags] : [...d.tags, bucket.data.tags[0]] };
  }
  return { type: typed && itemType(d) === bucket.data.kind ? '' : d.type || '', tags: d.tags.filter((x) => !own.has(tagRoot(tags, x))) };
}

// ---- tags ----
// A tag after any merges: the id it now counts as (a merge chain is followed, at most 10 steps).
export function tagRoot(tags, id) {
  const byId = new Map(tags.map((t) => [t.id, t]));
  for (let i = 0; i < 10; i++) { const t = byId.get(id); if (!t?.data.mergedInto) return id; id = t.data.mergedInto; }
  return id;
}
// Tags she sees (not merged away), by name.
export const liveTags = (tags) => tags.filter((t) => !t.data.mergedInto).sort((a, b) => tagName(a).localeCompare(tagName(b)));
// Who a name tag is for: a person's id, or a contact's.
export const tagRef = (t) => t?.data.personId || t?.data.contactId || null;
// A tag's name: a name tag tied to a person or a contact shows their name now. named: people (with
// data.name, people.linkPeople) and contacts, [{ id, data: { name } }].
// A person's name tag reads as what she calls them (Jen, Dec 4): their first Also called name, else
// their first name ("Bobby", "Ashley"), not their whole name. A doctor or business keeps its name.
const shortName = (d) => String((Array.isArray(d.also) ? d.also[0] : '') || d.first || (d.kind === 'person' ? String(d.name || '').split(' ')[0] : d.name) || d.name || '').trim();
export function tagName(t, contacts = []) {
  if (!t) return '';
  const ref = tagRef(t);
  if (ref) { const c = contacts.find((x) => x.id === ref); if (c?.data.name) return shortName(c.data) || c.data.name; }
  return t.data.name;
}
// Every name a tag goes by, for search: what it reads as, the whole name and each Also called.
function tagWords(t, contacts = []) {
  if (!t) return [];
  const c = tagRef(t) ? contacts.find((x) => x.id === tagRef(t)) : null;
  return [tagName(t, contacts), t.data.name, c?.data.name, ...(Array.isArray(c?.data.also) ? c.data.also : [])].filter(Boolean);
}
// An item's tags, merges followed, each once, and only tags that still exist.
export function itemTagIds(item, tags) {
  const have = new Set(tags.map((t) => t.id));
  return [...new Set((item.data.tags || []).map((id) => tagRoot(tags, id)))].filter((id) => have.has(id));
}
// What she typed for a tag: { name } or { error }. others: the other tags (merged ones don't count).
export function cleanTag(name, others = [], contacts = []) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!n) return { error: 'Type a name for the tag first, like Dinosaur.' };
  if (others.some((o) => !o.data.mergedInto && tagName(o, contacts).toLowerCase() === n.toLowerCase())) return { error: `You already have a ${n} tag.` };
  return { name: n };
}
// Names she might want as a name tag (Jen, Nov 30): People first (People P2), then her doctors and
// businesses, matching what she typed, leaving out those who already have a tag.
// contacts: [{ id, data: { name, kind } }], people as kind 'person'. [{ id, name }]
export function contactSuggestions(contacts = [], tags = [], typed = '') {
  const q = plain(typed), taken = new Set(tags.filter((t) => !t.data.mergedInto).map(tagRef).filter(Boolean));
  return contacts.filter((c) => c.data.name && !taken.has(c.id) && (!q || plain(c.data.name).split(' ').some((w) => w.startsWith(q)) || plain(c.data.name).startsWith(q)))
    .sort((a, b) => (a.data.kind === 'person' ? 0 : 1) - (b.data.kind === 'person' ? 0 : 1) || a.data.name.localeCompare(b.data.name))
    .slice(0, 6).map((c) => ({ id: c.id, name: c.data.name }));
}
// Merging tag `from` into `into`: what to save. The old tag stays as a pointer; buckets showing the
// old tag show the new one. { tag: from's new data, buckets: [{ id, data }] }
export function mergeTag(tags, buckets, from, into) {
  const t = tags.find((x) => x.id === from);
  const fix = (list) => [...new Set(list.map((id) => (id === from ? into : id)))];
  return {
    tag: { ...t.data, mergedInto: into },
    buckets: buckets.filter((b) => b.data.tags.includes(from)).map((b) => ({ id: b.id, data: { ...b.data, tags: fix(b.data.tags) } })),
  };
}
// Deleting a tag: it comes off every item and bucket. A bucket left with no tags is listed, so the
// screen can ask for one. { items: [{ id, data }], buckets: [{ id, data }], empty: [bucket ids] }
export function dropTag(items, buckets, tags, id) {
  const gone = (x) => tagRoot(tags, x) === id;
  const outItems = items.filter((i) => (i.data.tags || []).some(gone) || i.data.forWho === id || (i.data.given?.to && gone(i.data.given.to)) || (i.data.lent?.to && gone(i.data.lent.to))).map((i) => ({ id: i.id, data: { ...i.data, tags: (i.data.tags || []).filter((x) => !gone(x)), forWho: i.data.forWho === id ? '' : i.data.forWho, given: i.data.given && gone(i.data.given.to) ? { ...i.data.given, to: '' } : i.data.given ?? null, lent: i.data.lent && gone(i.data.lent.to) ? { ...i.data.lent, to: '' } : i.data.lent ?? null } }));
  const outBuckets = buckets.filter((b) => b.data.tags.some(gone)).map((b) => ({ id: b.id, data: { ...b.data, tags: b.data.tags.filter((x) => !gone(x)) } }));
  return { items: outItems, buckets: outBuckets, empty: outBuckets.filter((b) => !b.data.tags.length).map((b) => b.id) };
}

// ---- buckets ----
export const sortBuckets = (list) => [...list].sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.data.name.localeCompare(b.data.name));
export function inBucket(item, bucket, tags) {
  if (ITEM_KINDS.includes(bucket.data.kind) && itemType(item.data) === bucket.data.kind) return true;
  const mine = new Set(itemTagIds(item, tags));
  return bucket.data.tags.some((id) => mine.has(tagRoot(tags, id)));
}
// A kit is an item a Kit bucket shows (Jen, Nov 30: Kit is a kind of bucket; Book Nooks is the first).
export const isKit = (item, buckets, tags) => !item.data.wish && buckets.some((b) => b.data.kind === 'kit' && inBucket(item, b, tags));
// Newest first: by the day she bought it, then by name.
export const newestFirst = (list) => [...list].sort((a, b) => (b.data.bought || '').localeCompare(a.data.bought || '') || a.data.name.localeCompare(b.data.name));
// What a bucket shows. notDone: a Kit bucket's "Not done yet" (its own setting, or the switch on the page).
// A bucket set to Hide given leaves out what she's given away (session 5).
// Wish list items aren't hers yet, so buckets leave them out; they have their own Wish list.
export function bucketItems(items, bucket, tags, { notDone = bucket.data.notDoneOnly, hideGiven = !!bucket.data.hideGiven } = {}) {
  return newestFirst(items.filter((i) => !i.data.wish && inBucket(i, bucket, tags) && !(notDone && bucket.data.kind === 'kit' && i.data.done) && !(hideGiven && i.data.given)));
}
// What she typed for a bucket: { data } or { error }.
export function cleanBucket(d, others = []) {
  const name = String(d.name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return { error: 'Type a name for the bucket first, like Book Nooks.' };
  if (others.some((o) => o.data.name.toLowerCase() === name.toLowerCase())) return { error: `You already have ${name}.` };
  const tags = [...new Set(d.tags || [])];
  const kind = BUCKET_KINDS.some(([k]) => k === d.kind) ? d.kind : 'plain', typed = ITEM_KINDS.includes(kind);
  if (!tags.length && !typed) return { error: 'Pick at least one tag. The bucket shows everything with any of its tags.' };
  return { data: { name, kind, tags, notDoneOnly: d.kind === 'kit' && !!d.notDoneOnly, hideGiven: !!d.hideGiven, color: COLORS.includes(d.color) ? d.color : COLORS[0], order: Number.isFinite(Number(d.order)) ? Number(d.order) : 0 } };
}

// ---- search ----
// Everything she can search an item by: name, author, its tags' names, Purchased from, note.
function hay(item, tags, contacts) {
  const d = item.data;
  return plain([d.name, d.author, ...itemTagIds(item, tags).flatMap((id) => tagWords(tags.find((t) => t.id === id), contacts)), d.from, d.note, d.series, d.category, d.publisher].filter(Boolean).join(' '));
}
// Items that have every word she typed somewhere (accents and case ignored). Ones whose name has
// a word starting with what she typed come first, then the rest; each group by name.
export function searchItems(items, typed, { tags = [], contacts = [] } = {}) {
  const words = plain(typed).split(' ').filter(Boolean);
  if (!words.length) return newestFirst(items);
  const out = [];
  for (const i of items) {
    const h = hay(i, tags, contacts);
    if (!words.every((w) => h.includes(w))) continue;
    const name = plain(i.data.name).split(' ');
    const rank = words.every((w) => name.some((x) => x.startsWith(w))) ? 0 : words.every((w) => h.split(' ').some((x) => x.startsWith(w))) ? 1 : 2;
    out.push({ i, rank });
  }
  return out.sort((a, b) => a.rank - b.rank || a.i.data.name.localeCompare(b.i.data.name)).map((x) => x.i);
}

// ---- "already in your collection" ----
// Things she has that look like `cand` ({ name, author, isbn, barcode }): the same barcode, then
// the same ISBN, then the same title and author, then a name close enough. [{ item, why }]
export function alreadyHave(items, cand, exceptId = null) {
  const out = [], seen = new Set();
  const add = (list, why) => { for (const i of list) if (!seen.has(i.id)) { seen.add(i.id); out.push({ item: i, why }); } };
  const others = items.filter((i) => i.id !== exceptId);
  const mine = codeKeys(cand);
  if (mine.length) add(others.filter((i) => codeKeys(i.data).some((k) => mine.includes(k))), cand.isbn ? 'isbn' : 'barcode');
  if (cand.author) add(others.filter((i) => core(i.data.name) === core(cand.name) && core(i.data.author) === core(cand.author)), 'title');
  if (cand.name) add(others.filter((i) => closeEnough(i.data.name, cand.name)), 'name');
  return out;
}

// ---- is it the same one? (the Dec 29 review, C3 to C5) ----
// One rule for a scan, one she types in, and a list: 'same' when there's nothing to doubt, 'maybe'
// when something is missing or doesn't agree, '' when it's another thing. A code that matches is
// always the same one, and is checked before this. A movie or game from another year may be a
// remake; a book needs its author to be sure.
function sameAuthor(a, b) {
  const x = core(a), y = core(b);
  if (!x || !y) return '';
  const wx = x.split(' '), wy = y.split(' '), tight = (w) => w.join('');
  if (tight(wx) === tight(wy) || tight([...wx].sort()) === tight([...wy].sort())) return 'yes';
  const [few, many] = wx.length < wy.length ? [wx, wy] : [wy, wx];
  return wx[wx.length - 1] === wy[wy.length - 1] || few.every((w) => many.includes(w)) || oneEdit(x, y) ? 'part' : 'no';
}
const otherYear = (a, b) => !!a.year && !!b.year && Number(a.year) !== Number(b.year);
export function matchOf(have, cand) {
  if (!closeEnough(have.name, cand.name)) return '';
  const a = itemType(have), b = itemType(cand), exact = core(have.name) === core(cand.name);
  if (a && b && a !== b) return '';
  if (a === 'book' || b === 'book') {
    const who = sameAuthor(have.author, cand.author);
    return who === 'no' ? '' : exact && who === 'yes' ? 'same' : 'maybe';
  }
  return exact && a === b && !otherYear(have, cand) ? 'same' : 'maybe';
}
// Why it's only a possible match, in her words: what's missing on hers, or what doesn't agree.
export function whyMaybe(have, cand) {
  const a = itemType(have), b = itemType(cand), out = [];
  if (have.wish) out.push('On your Wish list.');
  if (core(have.name) !== core(cand.name)) out.push('The name is a little different.');
  if (a === 'book' || b === 'book') {
    const who = sameAuthor(have.author, cand.author);
    if (!have.author) out.push('Yours has no author saved.');
    else if (!cand.author) out.push('This one has no author.');
    else if (who === 'part') out.push(`Yours is by ${have.author}. This one is by ${cand.author}.`);
  } else if (otherYear(have, cand)) out.push(`Yours is from ${have.year}. This one is from ${cand.year}.`);
  else if (a !== b) out.push(a ? 'The barcode doesn’t say what kind of thing this is.' : `Yours isn’t marked as a ${b}.`);
  return out.join(' ');
}
// What a scan's looked-up title is, against everything she has: { status: 'have' | 'wish' |
// 'maybe' | '', have: her items to show, noCode: the ones its barcode can be saved on }.
export function scanMatches(items, looked) {
  if (!looked?.title) return { status: '', have: [], noCode: [] };
  const cand = { ...looked, name: looked.title }, by = { same: [], maybe: [] };
  // With no kind (a barcode site's plain name), a name alone is never sure.
  for (const i of items) { const m = matchOf(i.data, cand); if (m) by[m === 'same' && itemType(cand) ? 'same' : 'maybe'].push(i); }
  const mine = (l) => l.filter((i) => !i.data.wish), wish = (l) => l.filter((i) => i.data.wish);
  const [status, have] = mine(by.same).length ? ['have', mine(by.same)]
    : mine(by.maybe).length ? ['maybe', [...mine(by.maybe), ...wish(by.same)]]
      : by.same.length ? ['wish', by.same] : by.maybe.length ? ['maybe', by.maybe] : ['', []];
  return { status, have, noCode: withoutCode(have) };
}
// One she's typing in that she may have already: { item, sure } or null, the surest first.
export function dupOf(items, data, exceptId = null) {
  const found = alreadyHave(items, data, exceptId).map((x) => ({ item: x.item, m: x.why === 'isbn' || x.why === 'barcode' ? 'same' : matchOf(x.item.data, data) })).filter((x) => x.m);
  const best = found.find((x) => x.m === 'same') || found[0];
  return best ? { item: best.item, sure: best.m === 'same' } : null;
}

// ---- an item ----
export function emptyItem(today, tags = []) {
  return { name: '', tags: [...tags], bought: today, from: '', done: '', photos: { finished: null, box: null }, preview: '', forWho: '', price: '', note: '', author: '', isbn: '', barcode: '', given: null, year: '', pages: '', lookup: '', wish: false,
    type: '', publisher: '', minutes: '', series: '', volume: '', category: '', summary: '', format: '', rating: '', gameKind: '', players: '', ages: '', lent: null, animated: null, toyKind: '', batteries: '' };
}
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fileOf = (f) => (f?.id ? { id: String(f.id), kind: f.kind === 'pdf' ? 'pdf' : 'photo' } : null);
// What she typed for an item: { data } or { error } in her words.
export function cleanCollItem(d, today) {
  const name = String(d.name || '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);
  if (!name) return { error: 'Type a name first, like Raptor Roar.' };
  const wish = !!d.wish;
  const bought = wish ? '' : isDay(d.bought) ? d.bought : today;
  if (bought > today) return { error: 'The day you bought it can’t be after today.' };
  if (!wish && isDay(d.done) && d.done > today) return { error: 'The day you completed it can’t be after today.' };
  const p = String(d.price ?? '').trim().replace(/[$,\s]/g, '');
  const price = p === '' ? null : Number(p);
  if (price != null && !(Number.isFinite(price) && price >= 0 && price < 1e6)) return { error: 'Type the price in dollars, like 24.99, or leave it empty.' };
  const num = (v, max) => { const n = Math.round(Number(String(v ?? '').replace(/\D/g, ''))); return String(v ?? '').trim() && n > 0 && n <= max ? n : null; };
  let given = null;
  if (d.given && !wish) {
    const on = isDay(d.given.on) ? d.given.on : today;
    if (on > today) return { error: 'The day you gave it can’t be after today.' };
    given = { to: String(d.given.to || ''), on };
  }
  let lent = null;
  if (d.lent && !wish && !d.given) {
    const on = isDay(d.lent.on) ? d.lent.on : today;
    if (on > today) return { error: 'The day you lent it can’t be after today.' };
    lent = { to: String(d.lent.to || ''), on };
  }
  const type = ITEM_KINDS.includes(d.type) ? d.type : '';
  const txt = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
  const pick = (v, list) => (list.includes(v) ? v : '');
  const vg = type === 'game' ? videoGame(d) : null;
  if (vg) d = { ...d, ...vg };
  const format = type === 'movie' ? pick(d.format, FORMATS) : type === 'book' ? pick(d.format, BOOK_FORMATS) : type === 'game' && d.gameKind === 'Video game' ? txt(d.format, 30) : '';
  const preview = typeof d.preview === 'string' && d.preview.startsWith('data:image/') && d.preview.length <= 24000 ? d.preview : '';
  return {
    data: {
      name, tags: [...new Set(d.tags || [])], bought, from: String(d.from || '').trim().replace(/\s+/g, ' ').slice(0, 60),
      // done: 'yes' is done with no Completed date (the date is optional, Jen, Nov 30).
      done: wish ? '' : isDay(d.done) ? d.done : d.done === 'yes' || d.done === true ? 'yes' : '', photos: { finished: fileOf(d.photos?.finished), box: fileOf(d.photos?.box) }, preview,
      forWho: d.forWho || '', price: price == null ? null : Math.round(price * 100) / 100, note: String(d.note || '').trim().slice(0, 500),
      author: String(d.author || '').trim().slice(0, 80), isbn: String(d.isbn || '').replace(/[^\dXx]/g, '').slice(0, 13), barcode: String(d.barcode || '').replace(/\D/g, '').slice(0, 14),
      given, year: num(d.year, 2100), pages: num(d.pages, 20000), lookup: d.lookup === 'pending' && d.isbn ? 'pending' : '', wish,
      type, publisher: txt(d.publisher, 80), minutes: num(d.minutes, 6000), series: txt(d.series, 80), volume: txt(d.volume, 10),
      category: txt(d.category, 120), summary: String(d.summary || '').trim().slice(0, 1500), format,
      rating: type === 'movie' ? pick(d.rating, RATINGS) : '', gameKind: type === 'game' ? pick(d.gameKind, GAME_KINDS) : '',
      players: type === 'game' ? txt(d.players, 12) : '', ages: ['game', 'toy'].includes(type) ? txt(d.ages, 8) : '', lent,
      animated: type === 'movie' && typeof d.animated === 'boolean' ? d.animated : null,
      toyKind: type === 'toy' ? pick(d.toyKind, TOY_KINDS) : '', batteries: type === 'toy' ? txt(d.batteries, 20) : '',
    },
  };
}
// Places she's typed in Purchased from, most used first, for one-tap suggestions.
export function pastStores(items) {
  const n = new Map();
  for (const i of items) { const f = (i.data.from || '').trim(); if (f) n.set(f, (n.get(f) || 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([f]) => f);
}


// ---- barcodes and ISBNs (session 5) ----
// A book's ISBN barcode starts 978 or 979 (ISBN-13). An older ISBN-10 is turned into 13, so both
// match. A toy's UPC-A (12 digits) is the same product as its EAN-13 with a 0 in front, so a
// UPC is kept as that 13-digit code.
const ean13ok = (s) => /^\d{13}$/.test(s) && [...s].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0) % 10 === 0;
const upcOk = (s) => /^\d{12}$/.test(s) && ean13ok('0' + s);
const ean8ok = (s) => /^\d{8}$/.test(s) && [...s].reduce((t, c, i) => t + Number(c) * (i % 2 ? 1 : 3), 0) % 10 === 0;
function isbn10ok(s) {
  if (!/^\d{9}[\dX]$/.test(s)) return false;
  return [...s].reduce((t, c, i) => t + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;
}
export function isbn10to13(s) {
  const b = '978' + s.slice(0, 9);
  const sum = [...b].reduce((t, c, i) => t + Number(c) * (i % 2 ? 3 : 1), 0);
  return b + ((10 - (sum % 10)) % 10);
}
// What a scanned or typed code is: { isbn } for a book, { barcode } for anything else, or
// { error } in her words when the numbers can't be right.
export function readCode(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^\dX]/g, '');
  if (!s) return { error: 'Type the numbers under the barcode.' };
  if (s.length === 10 && isbn10ok(s)) return { isbn: isbn10to13(s) };
  if (/X/.test(s)) return { error: 'Check the numbers again. One of them looks wrong.' };
  if (s.length === 13 && ean13ok(s)) return /^97[89]/.test(s) ? { isbn: s } : { barcode: s };
  if (s.length === 12 && upcOk(s)) return { barcode: '0' + s };
  if (s.length === 8 && ean8ok(s)) return { barcode: s };
  if ([8, 10, 12, 13].includes(s.length)) return { error: 'Check the numbers again. One of them looks wrong.' };
  return { error: 'A book’s number has 13 digits (or 10 on older books). Type all of them.' };
}
// One code in its matching form: ISBN-10 as 13, UPC-A as EAN-13.
export function codeKey(raw) {
  const s = String(raw || '').toUpperCase().replace(/[^\dX]/g, '');
  if (s.length === 10 && isbn10ok(s)) return isbn10to13(s);
  if (/^\d{12}$/.test(s)) return '0' + s;
  return /^\d{8,14}$/.test(s) ? s : '';
}
const codeKeys = (d) => [...new Set([codeKey(d.isbn), codeKey(d.barcode)].filter(Boolean))];
// Items with this code (as ISBN or barcode).
export function findByCode(items, code) {
  const k = codeKey(code.isbn || code.barcode);
  return k ? items.filter((i) => codeKeys(i.data).includes(k)) : [];
}
// The name an item gets when she saves a book by its ISBN with no signal.
export const pendingName = (isbn) => `Book ${isbn}`;

// ---- what a scan looked up (Jen, Dec 2: "like her library app") ----
// looked: { type: 'book' | 'movie' | 'game' | '', title, author, year, pages, publisher, minutes,
// series, volume, category, summary, format, rating, gameKind } from the book or barcode lookup.
const LOOKED = ['author', 'year', 'pages', 'publisher', 'minutes', 'series', 'volume', 'category', 'summary', 'format', 'rating', 'gameKind'];
// Into a draft or an item: the title when it has no name yet, its type, and every field still empty.
// What she typed is never changed.
export function applyLooked(x, l) {
  if (!l) return x;
  if ((!String(x.name || '').trim() || x.name === pendingName(x.isbn)) && l.title) x.name = String(l.title).slice(0, MAX_NAME);
  if (['book', 'movie', 'game'].includes(l.type) && !['book', 'movie', 'game'].includes(x.type)) x.type = l.type;
  for (const k of LOOKED) if ((x[k] == null || x[k] === '') && l[k] != null && l[k] !== '') x[k] = l[k];
  x.lookup = '';
  if (x.type === 'game') Object.assign(x, videoGame(x) || {});
  return x;
}
// The line under a looked-up title on Scan: "2012 · 320 pages", "DVD · 2010 · G · 103 min", "Video game · Wii · Nintendo".
export function lookedLine(l) {
  if (l.type === 'movie') return [l.format, l.year, l.rating, l.minutes ? `${l.minutes} min` : ''].filter(Boolean).join(' · ');
  if (l.type === 'game') return [l.category || (l.gameKind && l.gameKind !== 'Other' ? `${l.gameKind} game` : ''), l.year, l.publisher].filter(Boolean).join(' · ');
  return [l.year, l.pages ? `${l.pages} pages` : ''].filter(Boolean).join(' · ');
}
// The ones with no barcode yet, so Scan can offer to save it on them.
export const withoutCode = (items) => items.filter((i) => !codeKeys(i.data).length);

// ---- gifts for a person (Birthdays, session 5) ----
// The live name tag for a person (or a contact), if any. also: the contact they are, for a tag
// saved before People P2 that her phone hasn't moved yet.
export const personTag = (tags, id, also = null) => (id ? tags.find((t) => !t.data.mergedInto && (tagRef(t) === id || (also && tagRef(t) === also))) || null : null);
// What she has for someone: items with their name tag, For them, or given to them.
// { toGive: [items], wish: [Wish list items for them], given: [items, newest given first] }
export function giftsFor(items, tags, personId, also = null) {
  const t = personTag(tags, personId, also);
  if (!t) return { toGive: [], wish: [], given: [] };
  const theirs = items.filter((i) => itemTagIds(i, tags).includes(t.id) || tagRoot(tags, i.data.forWho) === t.id || (i.data.given?.to && tagRoot(tags, i.data.given.to) === t.id));
  return {
    toGive: newestFirst(theirs.filter((i) => !i.data.given && !i.data.wish)),
    wish: theirs.filter((i) => i.data.wish && !i.data.given).sort((a, b) => a.data.name.localeCompare(b.data.name)),
    given: theirs.filter((i) => i.data.given).sort((a, b) => (b.data.given.on || '').localeCompare(a.data.given.on || '')),
  };
}
// Gifts given and Lent out (Jen, Dec 4): on My Collection, groups A to Z and the newest first in
// each. Gifts given are grouped by who she gave them to (then Someone else); Lent out by bucket (then
// Not in a bucket), each thing once, under the first of its buckets A to Z. nameOf(tagId): a group's name.
export const givenOnes = (items) => items.filter((i) => i.data.given);
export const lentOnes = (items) => items.filter((i) => i.data.lent && !i.data.given);
export function givenLentGroups(items, buckets, tags, kind, nameOf = () => '') {
  const key = kind === 'lent' ? 'lent' : 'given';
  const list = (kind === 'lent' ? lentOnes(items) : givenOnes(items)).sort((a, b) => (b.data[key]?.on || '').localeCompare(a.data[key]?.on || '') || a.data.name.localeCompare(b.data.name));
  if (key === 'given') {
    const by = new Map();
    for (const i of list) { const to = i.data.given.to ? tagRoot(tags, i.data.given.to) : ''; const n = (to && nameOf(to)) || ''; if (!by.has(n)) by.set(n, []); by.get(n).push(i); }
    return [...by.keys()].sort((a, b) => (!a) - (!b) || a.localeCompare(b)).map((n) => ({ name: n || 'Someone else', items: by.get(n) }));
  }
  const placed = new Set(), groups = [];
  for (const b of [...buckets].sort((x, y) => x.data.name.localeCompare(y.data.name))) {
    const here = list.filter((i) => !placed.has(i.id) && inBucket(i, b, tags));
    here.forEach((i) => placed.add(i.id));
    if (here.length) groups.push({ name: b.data.name, items: here });
  }
  const rest = list.filter((i) => !placed.has(i.id));
  if (rest.length) groups.push({ name: 'Not in a bucket', items: rest });
  return groups;
}
// Pick from My Collection (Jen, Dec 4): what she already has that could be a gift for someone:
// in her collection (not the Wish list), not given yet, and not already for them. Search as she types.
export function giftChoices(items, tags, personId, also = null, typed = '', opts = {}) {
  const t = personTag(tags, personId, also);
  const theirs = (i) => t && (itemTagIds(i, tags).includes(t.id) || tagRoot(tags, i.data.forWho) === t.id);
  return searchItems(items.filter((i) => !i.data.wish && !i.data.given && !theirs(i)), typed, opts);
}
// Lent to them (Jen, Dec 4): what she has lent them and not got back, the newest first.
export function lentTo(items, tags, personId, also = null) {
  const t = personTag(tags, personId, also);
  if (!t) return [];
  return items.filter((i) => i.data.lent && !i.data.given && i.data.lent.to && tagRoot(tags, i.data.lent.to) === t.id).sort((a, b) => (b.data.lent.on || '').localeCompare(a.data.lent.on || '') || a.data.name.localeCompare(b.data.name));
}
// Lend something → From My Collection: what she has that isn't given, lent or on the Wish list.
export const lendChoices = (items, typed = '', opts = {}) => searchItems(items.filter((i) => !i.data.wish && !i.data.given && !i.data.lent), typed, opts);
// The item as lent to them, today.
export const asLent = (d, tagId, today) => ({ ...d, lent: { to: tagId, on: today } });
// The item as a gift: their name tag, the Gift tag (when she has it) and For them.
export const asGift = (d, tagId, giftTagId = '') => ({ ...d, tags: [...new Set([...(d.tags || []), tagId, ...(giftTagId ? [giftTagId] : [])])], forWho: tagId });
// Contacts whose name matches the name she typed for a birthday: the same, or close enough.
export function contactsNamed(contacts, name) {
  const n = core(name);
  if (!n) return [];
  return contacts.filter((c) => c.data.name && (core(c.data.name) === n || closeEnough(c.data.name, name)));
}

// ---- Wish list (Jen, Nov 30) ----
// What she's looking for and hasn't found yet, by name.
export const wishList = (items) => items.filter((i) => i.data.wish).sort((a, b) => a.data.name.localeCompare(b.data.name));
// "I bought it": off the Wish list and into her collection, bought today.
export const boughtNow = (data, today) => ({ ...data, wish: false, bought: today });

// ---- Add many at once (Jen, Dec 2) ----
// Jen sends Claude photos of her shelves; Claude reads the titles, looks each one up and sends a
// list (JSON: [{ type, name, author, year, … }] or { items: [...] }). Pasted or picked as a file on
// her phone or Jen's, it's checked here: each row cleaned like a typed item, and marked when she
// already has it (the same ISBN or barcode, title and author, or a name close enough), so those
// start unticked. Copies (Jen, Dec 2): each line of the list is one thing on her shelf, so the same
// title twice in one list is two copies (a DVD and a Blu-ray), and so is one she has in another
// format; those are marked as another copy and stay ticked.
// Jen, Dec 2 (her shelves, in batches): each thing she has counts for one line of the list, so a
// list pasted twice is all hers already, but a second DVD of something she has one of is a copy.
// A remake (the same title, another year) is never hers already. One on her Wish list is marked
// and stays ticked; Add moves it into her collection, bought today (importFound).
// A book by another author is never hers already; one whose author is only partly the same is a
// possible match (`maybe`), left unticked with its box, so she decides (the Dec 29 review, C4).
// { rows: [{ data, have: item | null, copy: bool, wish: item | null, maybe: item | null }], skipped: n } or { error }.
const IMPORT_FIELDS = ['type', 'name', 'author', 'year', 'pages', 'publisher', 'minutes', 'series', 'volume', 'category', 'summary', 'format', 'rating', 'gameKind', 'players', 'ages', 'isbn', 'barcode', 'note', 'tags', 'animated', 'toyKind', 'batteries'];
// alreadyHave for many candidates at once (Add many at once, a shelf of 800, Jen, Dec 2): the same
// answers in the same order, with each name worked out once and looked up by its length, so a
// whole list is checked in a moment instead of freezing her phone.
export function haveIndex(items) {
  const prep = items.map((i, n) => ({ i, n, name: core(i.data.name), author: core(i.data.author), codes: codeKeys(i.data) }));
  const add = (m, k, p) => { const l = m.get(k); if (l) l.push(p); else m.set(k, [p]); };
  const byCode = new Map(), byNameAuthor = new Map(), byLen = new Map();
  for (const p of prep) {
    for (const k of p.codes) add(byCode, k, p);
    add(byNameAuthor, p.name + '|' + p.author, p);
    if (p.name) add(byLen, p.name.length, p);
  }
  return (cand, exceptId = null) => {
    const out = [], seen = new Set();
    const take = (list, why) => { for (const p of [...list].sort((a, b) => a.n - b.n)) if (p.i.id !== exceptId && !seen.has(p.i.id)) { seen.add(p.i.id); out.push({ item: p.i, why }); } };
    const mine = codeKeys(cand);
    if (mine.length) take([...new Set(mine.flatMap((k) => byCode.get(k) || []))], cand.isbn ? 'isbn' : 'barcode');
    if (cand.author) take(byNameAuthor.get(core(cand.name) + '|' + core(cand.author)) || [], 'title');
    const y = core(cand.name);
    if (y) {
      const near = [y.length - 1, y.length, y.length + 1].flatMap((l) => byLen.get(l) || []);
      take(near.filter((p) => p.name === y || (Math.min(p.name.length, y.length) >= 5 && digitsOf(p.name) === digitsOf(y) && oneEdit(p.name, y))), 'name');
    }
    return out;
  };
}
export function readImport(text, items, today, { liveTagIds = [] } = {}) {
  let list;
  try { list = JSON.parse(String(text || '').trim()); } catch { return { error: 'That isn’t the list from Claude. Copy all of it, from the first [ to the last ], and paste it again.' }; }
  if (list && !Array.isArray(list) && Array.isArray(list.items)) list = list.items;
  if (!Array.isArray(list) || !list.length) return { error: 'That list is empty. Ask Claude for the list again.' };
  if (list.length > 2000) return { error: 'That list is too long. Ask Claude to split it into lists of 500 or fewer.' };
  const ownedHave = haveIndex(items.filter((i) => !i.data.wish)), wishHave = haveIndex(items.filter((i) => i.data.wish));
  const rows = [], seen = new Map(), claimed = new Set();
  let skipped = 0;
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') { skipped++; continue; }
    const d = { ...emptyItem(today) };
    for (const k of IMPORT_FIELDS) if (raw[k] != null) d[k] = raw[k];
    if (!d.name && raw.title) d.name = raw.title;
    d.tags = Array.isArray(raw.tags) ? raw.tags.filter((t) => liveTagIds.includes(t)) : [];
    if (d.isbn) { const k = codeKey(d.isbn); d.isbn = k && /^97[89]/.test(k) ? k : ''; }
    if (d.barcode) d.barcode = codeKey(d.barcode);
    const r = cleanCollItem(d, today);
    if (r.error) { skipped++; continue; }
    const byCode = (x) => x.why === 'isbn' || x.why === 'barcode';
    const who = (x) => (r.data.type === 'book' ? sameAuthor(x.item.data.author, r.data.author) : '');
    const like = (have) => have(r.data).filter((x) => byCode(x) || ((x.why !== 'name' || itemType(x.item.data) === r.data.type) && !otherYear(x.item.data, r.data) && !['no', 'part'].includes(who(x))));
    const mine = like(ownedHave);
    const sameFormat = (x) => !x.data.format || !r.data.format || x.data.format === r.data.format;
    const have = mine.find((x) => !claimed.has(x.item.id) && (byCode(x) || !sameThing(x.item.data, r.data) || sameFormat(x.item)))?.item || null;
    const wish = !have && !mine.length ? like(wishHave).find((x) => !claimed.has(x.item.id))?.item || null : null;
    if (have || wish) claimed.add((have || wish).id);
    const key = `${itemType(r.data)}|${core(r.data.name)}`;
    const copy = !have && !wish && (mine.length > 0 || (seen.get(key) || []).some((x) => sameThing(x, r.data)));
    // One she has: what this list would fill in, or change (Jen, Dec 2: update the details of
    // what she already added). Only when it's the same thing, never a name that's merely close.
    const same = have && (mine.some((x) => x.item === have && byCode(x)) || sameThing(have.data, r.data));
    const fill = same ? importChanges(have.data, r.data, 'fill').fields : [], replace = same ? importChanges(have.data, r.data, 'replace').fields : [];
    const maybe = !have && !wish && !copy ? ownedHave(r.data).find((x) => itemType(x.item.data) === r.data.type && who(x) === 'part')?.item || null : null;
    rows.push({ data: r.data, have, copy, wish, maybe, fill, replace });
    seen.set(key, [...(seen.get(key) || []), r.data]);
  }
  if (!rows.length) return { error: 'Nothing in that list has a title. Ask Claude for the list again.' };
  return { rows, skipped };
}
// Updating one she has from the list (Jen, Dec 2). 'fill' sets only what's empty, so nothing she
// typed changes; 'replace' sets every detail the list has, except her own note. The name, type and
// tags stay hers. { data, fields: [the details that change] }
const UPDATE_FIELDS = IMPORT_FIELDS.filter((k) => !['type', 'name', 'tags'].includes(k));
export function importChanges(have, list, mode = 'fill') {
  const out = { ...have }, fields = [];
  for (const k of UPDATE_FIELDS) {
    const v = list[k], cur = have[k];
    if (v == null || v === '') continue;
    const empty = cur == null || cur === '';
    if (empty || (mode === 'replace' && k !== 'note' && cur !== v)) { out[k] = v; fields.push(k); }
  }
  return { data: out, fields };
}
// The words for those details on the checked list: "Rating, Running time and 2 more".
const FIELD_WORDS = { year: 'Year', rating: 'Rating', pages: 'Pages', series: 'Series', volume: 'Number', summary: 'Summary', format: 'Format', players: 'Players', ages: 'Ages', gameKind: 'Kind', toyKind: 'Kind', batteries: 'Needs batteries', isbn: 'ISBN', barcode: 'Barcode', animated: 'Animated', note: 'Note' };
export function changeWords(d, fields) {
  const t = itemType(d), w = TYPE_WORDS[t] || {};
  const word = (k) => ({ author: w.maker || 'Author', publisher: w.company || 'Publisher', category: w.category || 'Category', minutes: t === 'game' ? 'Play time' : 'Running time', format: t === 'game' ? 'Console' : 'Format' })[k] || FIELD_WORDS[k] || k;
  const names = fields.map(word);
  return names.length <= 3 ? names.join(', ').replace(/, ([^,]*)$/, ' and $1') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;
}
// Which rows start ticked: new ones, Wish list finds, and ones she has that the list adds to.
export const importStartsOn = (r, mode = 'fill') => (r.have ? (mode === 'replace' ? r.replace : r.fill).length > 0 : !r.maybe);
// One from the list that was on her Wish list: hers now, bought today, with what the list knows
// filling only what's empty (her own words are kept).
export function importFound(wishData, listData, today) {
  const out = boughtNow(wishData, today);
  for (const k of IMPORT_FIELDS) if (k !== 'tags' && k !== 'name' && (out[k] == null || out[k] === '') && listData[k] != null && listData[k] !== '') out[k] = listData[k];
  return out;
}
