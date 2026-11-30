// My Collection (docs/COLLECTION-PLAN.md, session 4): everything she owns, by name, with photos,
// so in the store she can type a name and see whether she already has it. Plain math, no screen code.
//
// Records (encrypted and synced like everything else):
//   'collection'          { name, tags: [tagId], bought: date, from: text (Purchased from), done: date | '',
//                           photos: { finished: file | null, box: file | null }, preview: data URL | '',
//                           forWho: tagId | '', price: number | null, note, author, isbn, barcode }
//   'collection_tags'     { name, kind: 'person' | 'plain', contactId?, mergedInto? }
//   'collection_buckets'  { name, kind: 'plain' | 'kit', tags: [tagId], notDoneOnly, color, order }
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
export const STARTING_BUCKETS = [
  { id: 'cbucket-book-nooks', data: { name: 'Book Nooks', kind: 'kit', tags: ['ctag-book-nook'], notDoneOnly: false, color: 't-purple', order: 0 } },
];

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
// or one letter apart when both are 5 letters or more.
export function closeEnough(a, b) {
  const x = core(a), y = core(b);
  if (!x || !y) return false;
  if (x === y) return true;
  return Math.min(x.length, y.length) >= 5 && oneEdit(x, y);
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
// A tag's name: a name tag tied to a contact shows the contact's name now.
export function tagName(t, contacts = []) {
  if (!t) return '';
  if (t.data.contactId) { const c = contacts.find((x) => x.id === t.data.contactId); if (c) return c.data.name; }
  return t.data.name;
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
// Names she might want as a name tag (Jen, Nov 30): her contacts, people first, matching what she
// typed, leaving out contacts that already have a tag. [{ id: contact id, name }]
export function contactSuggestions(contacts = [], tags = [], typed = '') {
  const q = plain(typed), taken = new Set(tags.filter((t) => !t.data.mergedInto).map((t) => t.data.contactId).filter(Boolean));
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
  const outItems = items.filter((i) => (i.data.tags || []).some(gone) || i.data.forWho === id).map((i) => ({ id: i.id, data: { ...i.data, tags: (i.data.tags || []).filter((x) => !gone(x)), forWho: i.data.forWho === id ? '' : i.data.forWho } }));
  const outBuckets = buckets.filter((b) => b.data.tags.some(gone)).map((b) => ({ id: b.id, data: { ...b.data, tags: b.data.tags.filter((x) => !gone(x)) } }));
  return { items: outItems, buckets: outBuckets, empty: outBuckets.filter((b) => !b.data.tags.length).map((b) => b.id) };
}

// ---- buckets ----
export const sortBuckets = (list) => [...list].sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0) || a.data.name.localeCompare(b.data.name));
export function inBucket(item, bucket, tags) {
  const mine = new Set(itemTagIds(item, tags));
  return bucket.data.tags.some((id) => mine.has(tagRoot(tags, id)));
}
// A kit is an item a Kit bucket shows (Jen, Nov 30: Kit is a kind of bucket; Book Nooks is the first).
export const isKit = (item, buckets, tags) => buckets.some((b) => b.data.kind === 'kit' && inBucket(item, b, tags));
// Newest first: by the day she bought it, then by name.
export const newestFirst = (list) => [...list].sort((a, b) => (b.data.bought || '').localeCompare(a.data.bought || '') || a.data.name.localeCompare(b.data.name));
// What a bucket shows. notDone: a Kit bucket's "Not done yet" (its own setting, or the switch on the page).
export function bucketItems(items, bucket, tags, { notDone = bucket.data.notDoneOnly } = {}) {
  return newestFirst(items.filter((i) => inBucket(i, bucket, tags) && !(notDone && bucket.data.kind === 'kit' && i.data.done)));
}
// What she typed for a bucket: { data } or { error }.
export function cleanBucket(d, others = []) {
  const name = String(d.name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!name) return { error: 'Type a name for the bucket first, like Book Nooks.' };
  if (others.some((o) => o.data.name.toLowerCase() === name.toLowerCase())) return { error: `You already have ${name}.` };
  const tags = [...new Set(d.tags || [])];
  if (!tags.length) return { error: 'Pick at least one tag. The bucket shows everything with any of its tags.' };
  return { data: { name, kind: d.kind === 'kit' ? 'kit' : 'plain', tags, notDoneOnly: d.kind === 'kit' && !!d.notDoneOnly, color: COLORS.includes(d.color) ? d.color : COLORS[0], order: Number.isFinite(Number(d.order)) ? Number(d.order) : 0 } };
}

// ---- search ----
// Everything she can search an item by: name, author, its tags' names, Purchased from, note.
function hay(item, tags, contacts) {
  const d = item.data;
  return plain([d.name, d.author, ...itemTagIds(item, tags).map((id) => tagName(tags.find((t) => t.id === id), contacts)), d.from, d.note].filter(Boolean).join(' '));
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
  const digits = (s) => String(s || '').replace(/\D/g, '');
  if (digits(cand.barcode)) add(others.filter((i) => digits(i.data.barcode) === digits(cand.barcode)), 'barcode');
  if (digits(cand.isbn)) add(others.filter((i) => digits(i.data.isbn) === digits(cand.isbn)), 'isbn');
  if (cand.author) add(others.filter((i) => core(i.data.name) === core(cand.name) && core(i.data.author) === core(cand.author)), 'title');
  if (cand.name) add(others.filter((i) => closeEnough(i.data.name, cand.name)), 'name');
  return out;
}

// ---- an item ----
export function emptyItem(today, tags = []) {
  return { name: '', tags: [...tags], bought: today, from: '', done: '', photos: { finished: null, box: null }, preview: '', forWho: '', price: '', note: '', author: '', isbn: '', barcode: '' };
}
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const fileOf = (f) => (f?.id ? { id: String(f.id), kind: f.kind === 'pdf' ? 'pdf' : 'photo' } : null);
// What she typed for an item: { data } or { error } in her words.
export function cleanCollItem(d, today) {
  const name = String(d.name || '').trim().replace(/\s+/g, ' ').slice(0, MAX_NAME);
  if (!name) return { error: 'Type a name first, like Raptor Roar.' };
  const bought = isDay(d.bought) ? d.bought : today;
  if (bought > today) return { error: 'The day she bought it can’t be after today.' };
  const p = String(d.price ?? '').trim().replace(/[$,\s]/g, '');
  const price = p === '' ? null : Number(p);
  if (price != null && !(Number.isFinite(price) && price >= 0 && price < 1e6)) return { error: 'Type the price in dollars, like 24.99, or leave it empty.' };
  const preview = typeof d.preview === 'string' && d.preview.startsWith('data:image/') && d.preview.length <= 24000 ? d.preview : '';
  return {
    data: {
      name, tags: [...new Set(d.tags || [])], bought, from: String(d.from || '').trim().replace(/\s+/g, ' ').slice(0, 60),
      done: isDay(d.done) ? d.done : '', photos: { finished: fileOf(d.photos?.finished), box: fileOf(d.photos?.box) }, preview,
      forWho: d.forWho || '', price: price == null ? null : Math.round(price * 100) / 100, note: String(d.note || '').trim().slice(0, 500),
      author: String(d.author || '').trim().slice(0, 80), isbn: String(d.isbn || '').replace(/[^\dXx]/g, '').slice(0, 13), barcode: String(d.barcode || '').replace(/\D/g, '').slice(0, 14),
    },
  };
}
// Places she's typed in Purchased from, most used first, for one-tap suggestions.
export function pastStores(items) {
  const n = new Map();
  for (const i of items) { const f = (i.data.from || '').trim(); if (f) n.set(f, (n.get(f) || 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([f]) => f);
}
