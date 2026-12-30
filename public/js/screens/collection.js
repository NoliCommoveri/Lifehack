// My Collection (session 4, docs/COLLECTION-PLAN.md, Jen OK'd Nov 29 and answered Nov 30):
// everything she owns, by name, with photos, so in the store she can type a name and see whether
// she already has it. Buckets are saved searches of tags; Kit is a kind of bucket (Book Nooks is
// the first). Part of the screens (public/js/app.js is the router). The math is in core/collection.js.
//
// Everything is saved on her phones, so searching works in the store with no signal. Each item
// keeps a small picture (about 160 px) in its own record, so the list shows a picture offline even
// before the full photos reach that phone.
import * as store from '../core/store.js';
import * as c from '../core/collection.js';
import * as ppl from '../core/people.js';
import * as photos from '../core/photos.js';
import { usd2 } from '../core/money.js';
import { icon } from '../icons.js';
import { canEdit, drawAround, esc, offerUndo, render, root, set, st, toast, today, typing, VIEW_ONLY, withMenu } from './ui.js';
import { longDate } from '../core/dates.js';
import { addFile, sendFilesNow, shrinkPhoto } from './files.js';
import { API_URL } from '../config.js';
import * as account from '../core/account.js';
import { BARCODES, canScanBarcodes, scanQr } from '../qr.js';
import { cvBasicsHtml, cvBucketIcon, cvCopiesHtml, cvCopiesLine, cvCopiesTag, cvJump, cvListHtml, cvNewCopy, cvBucketKindHtml, cvIconName, cvImportHtml, cvImportTicked, cvCoversHtml, cvCoversButton, cvGiftAskHtml, cvGiftPickHtml, cvGiftRows, cvLentCardHtml, askTitle, cvNeedsCover, cvCoverAsk, cvCoverKind, cvDupHtml, cvDupOf, cvSnapButton, cvSnapHtml, cvSnapPool, cvSnapSlot, cvImportAll, cvImportMode, cvImportDoneWords, cvLentHtml, cvLentTag, cvWhoHtml, cvWhoList, cvGivenLentCard, cvGivenLentPage, GL_TITLE, cvLentText, cvMoreHtml, cvNameExample, cvNameLabel, cvPhotoSlots, cvPrintLines, cvRowLine, cvScanCamHtml, cvScanFindHtml, cvScanFoundHtml, cvScanOutHtml, cvShowInHtml, cvTypeHtml } from './collview.js';

export async function loadCollection() {
  st.cItems = await store.all('collection');
  st.cTags = await store.all('collection_tags');
  st.cBuckets = await store.allWith('collection_buckets', 'name');
}
const items = () => st.cItems || [];
const tags = () => st.cTags || [];
const buckets = () => st.cBuckets || [];
// Who a name tag can be for (People P2, Jen, Dec 4): everyone in People (with their name), then her
// contacts; a name tag shows its person's or contact's name now (c.tagName).
const contacts = () => [...(st.people || []).map((p) => ({ id: p.id, data: { ...p.data, kind: 'person' } })), ...(st.contacts || [])];
// New tag's suggestions: People, then her doctors and businesses (a Person contact is in People).
const tagChoices = () => [...(st.people || []).map((p) => ({ id: p.id, data: { ...p.data, kind: 'person' } })), ...(st.contacts || []).filter((k) => k.data.kind !== 'person')];
// A Gifts given group: their whole name (the tag reads as what she calls them).
const glName = (id) => { const t = tags().find((x) => x.id === id), k = t && contacts().find((x) => x.id === c.tagRef(t)); return k?.data.name || c.tagName(t, contacts()); };
const isPersonId = (id) => (st.people || []).some((p) => p.id === id);
// Given to and Lent to pick from everyone in People (Jen, Dec 4); a pick gets their name tag.
const whoChoices = () => ppl.personChoices(st.people, st.contacts);
const whoRoot = (w) => { const to = w === 'lent' ? st.cDraft?.lent?.to : st.cDraft?.given?.to; return to ? c.tagRoot(tags(), to) : ''; };
export const whoListNow = (w) => cvWhoList(w, whoChoices(), tags(), st.cWhoQ?.[w] || '', whoRoot(w));
function whoHtml(w) {
  const root = whoRoot(w), t = tags().find((x) => x.id === root);
  return cvWhoHtml(w, root, t ? c.tagName(t, contacts()) : '', st.cWhoQ?.[w] || '', whoListNow(w));
}
const tagLabel = (id) => c.tagName(tags().find((t) => t.id === c.tagRoot(tags(), id)), contacts());
const day = (iso) => { const [y, m, d] = String(iso || '').split('-'); return y ? `${m}/${d}/${y}` : ''; };
const bucket = () => buckets().find((b) => b.id === st.cBucketId) || null;
// "Bought 03/12/2026 · Completed 05/02/2026 · Hobby Lobby", or "On your Wish list · Hobby Lobby".
// Completed shows only on a kit she marked done with a day (the day is optional, Jen, Nov 30).
const whenLine = (d, kit) => [d.wish ? 'On your Wish list' : `Bought ${day(d.bought)}`, kit && /^\d{4}-/.test(d.done || '') ? `Completed ${day(d.done)}` : '', d.from].filter(Boolean).join(' · ');
// "Given to Cousin Beth 12/25" (the year only when it isn't this year).
export const givenText = (g) => { const [y, m, dd] = String(g.on || '').split('-'); return `Given${g.to ? ` to ${tagLabel(g.to)}` : ''}${y ? ` ${m}/${dd}${y === today().slice(0, 4) ? '' : '/' + y}` : ''}`; };
const saveRec = async (table, list, id, data, from = null) => {
  const rid = await store.put(table, data, id ? { id, from } : {});
  return [...list.filter((r) => r.id !== rid), { id: rid, table, data }];
};

// The starting tags and the Book Nooks bucket (Jen, Nov 30), once, the first time My Collection
// opens on a phone that can make changes. Fixed ids, so two phones starting at once agree.
async function start() {
  if (canEdit() && !st.settings?.collectionStarted && !tags().length && !buckets().length && !items().length) {
    for (const t of c.STARTING_TAGS) st.cTags = await saveRec('collection_tags', tags(), t.id, t.data);
    for (const x of c.STARTING_BUCKETS) st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, x.data);
    if (st.settings) { st.settings.collectionStarted = true; await store.saveSettings(st.settings); }
    showNew();
  }
  await addTypeBuckets();
  await addToys();
}

// Books, Movies and Games (Jen, Dec 2): their buckets, once, on a phone that can make changes.
// A Books bucket she already made becomes the Books kind.
let typeBucketsAsked = false;
async function addTypeBuckets() {
  if (typeBucketsAsked || !canEdit() || !st.settings || st.settings.collectionTypes) return;
  typeBucketsAsked = true;
  for (const x of c.typeBucketChanges(buckets(), c.liveTags(tags()).map((t) => t.id))) st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, x.data);
  st.settings.collectionTypes = true; await store.saveSettings(st.settings);
  showNew();
}
// Toys (Jen, Dec 4): the Toys bucket once, and everything she'd tagged Toy becomes a toy.
let toysRunning = false;
async function addToys() {
  if (toysRunning || !canEdit() || !st.settings || st.settings.collectionToys) return;
  toysRunning = true;
  try {
    for (const x of c.typeBucketChanges(buckets(), c.liveTags(tags()).map((t) => t.id), ['toy'])) st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, x.data);
    for (const x of c.toyChanges(items(), tags())) st.cItems = await saveRec('collection', items(), x.id, x.data);
    st.settings.collectionToys = true; await store.saveSettings(st.settings);
  } finally { toysRunning = false; }
  showNew();
}

// ---------- what comes in by itself (the Dec 29 review, P02-001 and P02-002) ----------
// Another phone's change, or a book's title that was being looked up. These screens say whether she
// has something, so they follow at once, around what she's typing; no other screen is touched, so
// nothing she's typing anywhere is lost. False: it can't be shown yet.
const redrawn = () => { if (typing()) return false; render(); return true; };
const FOLLOW = {
  coll: () => drawAround(collPage(), '.searchrow') || redrawn(),
  collBucket: () => drawAround(bucketHtml(), '.searchrow') || redrawn(),
  collWish: redrawn, collGL: redrawn,
  collScan: followScan,
};
function showNew() { FOLLOW[st.screen]?.(); }
// Add something, drawn again when a photo or a title comes in: what she's typing, the box she's in
// and her cursor all stay.
function redrawForm() {
  if (st.screen !== 'collItem' || !st.cDraft) return;
  const a = typeof document === 'undefined' ? null : document.activeElement, box = !a ? '' : a.id ? '#' + a.id : a.dataset?.itf ? `[data-itf="${a.dataset.itf}"]` : '';
  let at = null;
  try { at = [a.selectionStart, a.selectionEnd]; } catch { /* a date box has no cursor */ }
  render(); // the draft already has everything typed (collTyped)
  const el = box && root.querySelector(box);
  if (!el) return;
  el.focus({ preventScroll: true });
  try { if (at?.[0] != null) el.setSelectionRange(...at); } catch { /* the same */ }
}

// ---------- the screens ----------
// One row: its picture, name, tags, Bought · Purchased from, Done or Not done yet for kits, See photos.
// copies: every copy she has of it (Jen, Dec 2), shown as "2 copies" and what they are.
function row(r, back, copies = [r]) {
  const d = r.data, kit = c.isKit(r, buckets(), tags()), has = d.photos?.finished || d.photos?.box;
  const tl = cvCopiesTag(copies) + c.itemTagIds(r, tags()).map((id) => `<span class="ctag">${esc(tagLabel(id))}</span>`).join('') + (d.given ? `<span class="ctag given">${esc(givenText(d.given))}</span>` : '') + cvLentTag(d, tagLabel, today().slice(0, 4));
  return `<div class="citem"><button class="open" data-act="cOpen" data-id="${esc(r.id)}" data-back="${back}">${d.preview ? `<img class="cpic" src="${esc(d.preview)}" alt="">` : `<span class="cpic">${icon(cvIconName(d), 28)}</span>`}
    <span class="what"><span class="name">${esc(d.name)}</span>${tl ? `<span class="ctags">${tl}${kit ? `<span class="ctag ${d.done ? '' : 'todo'}">${d.done ? 'Done' : 'Not done yet'}</span>` : ''}</span>` : ''}
      ${cvRowLine(d, copies)}${cvCopiesLine(copies)}<span class="muted small">${esc(whenLine(d, kit))}</span></span></button>
    ${d.wish && canEdit() ? `<button class="btn2" data-act="cBought" data-id="${esc(r.id)}">${icon('check', 20)} I bought it</button>` : ''}
    ${has ? `<button class="btn2" data-act="cPhotos" data-id="${esc(r.id)}" data-back="${back}">${icon('camera', 20)} See photos</button>` : ''}</div>`;
}
export function foundHtml() {
  const q = (st.cSearch || '').trim();
  if (!q) return '';
  const list = c.searchItems(items(), q, { tags: tags(), contacts: contacts() });
  return `<section class="card"><p class="label">${list.length ? `${list.length} in your collection` : 'Search'}</p>${list.length ? cvListHtml(list, (r, cp) => row(r, 'coll', cp), { search: true }) : ''}
    ${list.length ? '' : '<p style="margin:0 0 0.6rem"><strong>Not in your collection yet.</strong></p>'}${canEdit() ? `<button class="btn2" data-act="cNew" data-name="${esc(q)}" style="width:100%">${icon('plus', 20)} Add ${list.length ? 'another' : 'it'}</button>` : ''}</section>`;
}
export function collHtml() {
  start().catch(() => {});
  fillPending().catch(() => {});
  return collPage();
}
function collPage() {
  const tiles = c.sortBuckets(buckets()).map((b) => {
    const n = c.bucketItems(items(), b, tags(), { notDone: false }).length, todo = b.data.kind === 'kit' ? c.bucketItems(items(), b, tags(), { notDone: true }).length : 0;
    return `<button class="tile ${esc(b.data.color)}" data-act="cBucket" data-id="${esc(b.id)}">${icon(cvBucketIcon(b.data.kind), 28)}<span class="tt">${esc(b.data.name)}</span><span class="small">${n}${todo ? ` · ${todo} not done` : ''}</span></button>`;
  }).join('');
  const n = items().filter((i) => !i.data.wish).length, w = c.wishList(items()).length;
  return `<main class="screen">
    ${cvGivenLentCard(c.givenOnes(items()).length, c.lentOnes(items()).length)}
    <div class="searchrow"><input id="cSearch" class="input" type="search" placeholder="Type a name" aria-label="Type a name" autocomplete="off" value="${esc(st.cSearch || '')}"><button class="btn2 scanbtn" data-act="cScan">${icon('camera', 22)} Scan</button></div>
    <div id="cFound">${foundHtml()}</div>
    <div class="tiles ctiles"><button class="tile t-yellow" data-act="cWish">${icon('list', 28)}<span class="tt">Wish list</span><span class="small">${w}</span></button>${tiles}${canEdit() ? `<button class="tile" style="background:var(--surface);border:2px dashed var(--line-strong)" data-act="cBucketNew">${icon('plus', 28)}<span class="tt">New bucket</span></button>` : ''}</div>
    ${canEdit() ? `<button class="btn main" data-act="cNew">${icon('plus', 24)} Add something</button>
    <button class="btn2" data-act="cImport">${icon('list', 20)} Add many at once</button>
    ${canEdit() ? cvCoversButton(items()) : ''}
    <button class="btn2" data-act="cGoTags">${icon('tag', 20)} Tags</button>` : ''}
    <p class="muted small" style="margin:0">${n} thing${n === 1 ? '' : 's'} in your collection. It's saved on your phone, so searching works in the store with no signal.</p>
  </main>`;
}
// What a bucket shows now: Not done yet (Kit buckets) and its own search box.
function bucketView(b) {
  const notDone = b.data.kind === 'kit' && (!!st.cNotDone || b.data.notDoneOnly);
  const all = c.bucketItems(items(), b, tags(), { notDone: false }), shown = c.bucketItems(items(), b, tags(), { notDone });
  const q = (st.cbSearch || '').trim();
  return { b, notDone, all, q, list: q ? c.searchItems(shown, q, { tags: tags(), contacts: contacts() }) : shown };
}
export function bucketHtml() {
  const b = bucket();
  if (!b) return '<main class="screen"><p>That bucket was deleted.</p><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const kit = b.data.kind === 'kit', v = bucketView(b);
  return `<main class="screen">
    <div class="searchrow"><input id="cbSearch" class="input" type="search" placeholder="Search ${esc(b.data.name)}" aria-label="Search ${esc(b.data.name)}" autocomplete="off" value="${esc(st.cbSearch || '')}"></div>
    <button class="link" style="min-height:0;align-self:flex-start;padding:0" data-act="cEverything">Search everything</button>
    ${kit ? `<div class="chips"><button class="chip" data-act="cNotDone" data-v="" aria-pressed="${!v.notDone}">All</button><button class="chip" data-act="cNotDone" data-v="1" aria-pressed="${v.notDone}">Not done yet</button></div>` : ''}
    <section class="card" id="cbList">${bucketListHtml(v)}</section>
    ${canEdit() ? `<button class="btn main" data-act="cNew" data-bucket="${esc(b.id)}">${icon('plus', 24)} Add to ${esc(b.data.name)}</button>` : ''}
    ${canEdit() && v.all.length ? cvSnapButton(b.id) : ''}
    <div class="row">${canEdit() ? '<button class="btn2" data-act="cBucketEdit">Change bucket</button>' : ''}<button class="btn2" data-act="go" data-to="collPrint">${icon('print', 20)} Print this bucket</button></div>
  </main>`;
}
// Add photos (Jen, Dec 2): a bucket's things, or the movies with no picture, each with a camera.
const snapPool = () => { const s = st.cSnap, bk = buckets().find((x) => x.id === s?.from); return cvSnapPool(items(), s, bk ? c.bucketItems(items(), bk, tags(), { notDone: false }) : []); };
const snapBack = () => (st.cSnap?.from === 'covers' ? ['collCovers', 'Back to Find covers'] : ['collBucket', `Back to ${buckets().find((x) => x.id === st.cSnap?.from)?.data.name || 'the bucket'}`]);
export const snapHtml = () => { const [back, backWords] = snapBack(); return cvSnapHtml(snapPool(), st.cSnap, { back, backWords, canEdit: canEdit() }); };
// A to Z with letters and Jump to, copies on one row, and Animated or Live action on Movies (Jen, Dec 2).
const bucketListHtml = (v) => (v.list.length ? cvListHtml(v.list, (r, cp) => row(r, 'collBucket', cp), { search: !!v.q, empty: 'Nothing here is marked that way.', anim: v.b.data.kind === 'movie' ? { now: st.cAnim || '' } : null, game: v.b.data.kind === 'game' ? { kind: st.cGameKind || '', console: st.cConsole || '' } : null, toy: v.b.data.kind === 'toy' ? toyNow(v.b) : null }) : `<p class="muted" style="margin:0">${v.q ? 'Nothing in this bucket matches.' : v.notDone && v.all.length ? 'Every one is done.' : 'Nothing here yet.'}</p>`);
// A Toys bucket's filters and order now (Jen, Dec 4).
const toyNow = (b) => ({ ...(st.cToy || {}), tags: tags(), skip: b.data.tags, nameOf: tagLabel });
export const bucketListNow = () => { const b = bucket(); return b ? bucketListHtml(bucketView(b)) : ''; };

// Add or change an item.
export function itemHtml() {
  const d = st.cDraft;
  if (!d) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const kit = c.isKit({ data: d }, buckets(), tags()), live = c.liveTags(tags()), stores = c.pastStores(items()).filter((s) => s !== d.from).slice(0, 5);
  // The big box opens the camera straight away; the photo comes back into the item (Jen, Nov 30).
  // A picture already on the phone is the small link under it.
  const photo = (k, label) => { const f = d.photos[k], url = st.cPics?.[f?.id]; return `<div class="cphotobox"><button class="cphoto" data-act="cPhoto" data-k="${k}" data-src="camera">${f ? `${url || d.preview ? `<img src="${esc(url || d.preview)}" alt="">` : icon('camera', 30)}${esc(label)} · Take a new one` : `${icon('camera', 30)}${esc(label)}<span class="muted small" style="font-weight:400">Opens the camera</span>`}</button><button class="link small cgallery" data-act="cPhoto" data-k="${k}" data-src="gallery">Or pick one from the gallery</button></div>`; };
  const dup = st.cDup;
  const wish = !!d.wish;
  return `<main class="screen">
    <div class="chips"><button class="chip" data-act="cWishSet" data-v="" aria-pressed="${!wish}">I bought it</button><button class="chip" data-act="cWishSet" data-v="1" aria-pressed="${wish}">On my Wish list</button></div>
    ${cvTypeHtml(d)}
    <label class="stack"><span class="label">${cvNameLabel(d)}</span><input class="input" data-itf="name" value="${esc(d.name)}" placeholder="${cvNameExample(d)}" autocomplete="off" maxlength="${c.MAX_NAME}"></label>
    ${cvShowInHtml(d, buckets(), tags())}
    ${d.lookup === 'pending' ? `<section class="card note stack"><span>Saved by its number (${esc(d.isbn)}). The title fills in by itself when there's a signal.</span><button class="btn2" data-act="cLookNow">Look it up now</button></section>` : ''}
    ${!c.itemType(d) && (d.author || d.year || d.pages) ? `<p class="muted" style="margin:0">${esc([d.author, d.year, d.pages ? `${d.pages} pages` : ''].filter(Boolean).join(' · '))}</p>` : ''}
    ${cvBasicsHtml(d, c.pastCategories(items(), c.itemType(d)))}
    ${cvCopiesHtml(d, d.id ? c.copiesOf(items(), { id: d.id, data: items().find((r) => r.id === d.id)?.data || d }) : [], { canEdit: canEdit(), back: d.back || 'coll', day })}
    <div class="cphotos">${cvPhotoSlots(d).map(([k, l]) => photo(k, l)).join('')}</div>
    ${wish ? '' : `<label class="stack"><span class="label">Bought</span><input class="input" type="date" data-itf="bought" value="${esc(d.bought)}" max="${esc(today())}"></label>`}
    <label class="stack"><span class="label">${wish ? 'Where to look (optional)' : 'Purchased from (optional)'}</span><input class="input" data-itf="from" value="${esc(d.from)}" placeholder="For example Hobby Lobby" autocomplete="off" maxlength="60"></label>
    ${stores.length ? `<div class="chips">${stores.map((s) => `<button class="chip" data-act="cFrom" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
    <section class="card stack"><p class="label" style="margin:0">Tags</p><div class="chips">${live.map((t) => `<button class="chip" data-act="cTagPick" data-id="${esc(t.id)}" aria-pressed="${d.tags.some((x) => c.tagRoot(tags(), x) === t.id)}">${esc(c.tagName(t, contacts()))}</button>`).join('')}</div>
      ${newTagHtml('item')}</section>
    ${kit ? `<section class="card stack"><p class="label" style="margin:0">Done?</p><div class="chips"><button class="chip" data-act="cDone" data-v="" aria-pressed="${!d.done}">Not done yet</button><button class="chip" data-act="cDone" data-v="1" aria-pressed="${!!d.done}">Done</button></div>
      ${d.done ? `<label class="stack"><span class="label">Completed (optional)</span><input class="input" type="date" data-itf="doneOn" value="${esc(/^\d{4}-/.test(d.done) ? d.done : '')}" max="${esc(today())}"></label>` : ''}</section>` : ''}
    ${wish ? '' : `<section class="card stack"><p class="label" style="margin:0">Given away?</p><div class="chips"><button class="chip" data-act="cGiven" data-v="" aria-pressed="${!d.given}">Not given</button><button class="chip" data-act="cGiven" data-v="1" aria-pressed="${!!d.given}">Given</button></div>
      ${d.given ? `${whoHtml('given')}
      <label class="stack"><span class="label">The day you gave it</span><input class="input" type="date" data-itf="givenOn" value="${esc(d.given.on)}" max="${esc(today())}"></label>
      <span class="muted small">It stays in your collection, marked given, so you never buy it again.</span>` : ''}</section>`}
    ${cvLentHtml(d, d.lent ? whoHtml('lent') : '', today())}
    ${cvMoreHtml(d, st.cDetails)}
    <button class="foldrow" data-act="cMore" aria-expanded="${!!st.cMore}"><span><strong>More</strong> <span class="muted small">For, Price, Note</span></span><span class="chev ${st.cMore ? 'up' : ''}">${icon('chevron')}</span></button>
    ${st.cMore ? `<section class="card stack"><p class="label" style="margin:0">For (optional)</p><div class="chips"><button class="chip" data-act="cFor" data-v="" aria-pressed="${!d.forWho}">No one</button>${live.filter((t) => t.data.kind === 'person').map((t) => `<button class="chip" data-act="cFor" data-v="${esc(t.id)}" aria-pressed="${d.forWho === t.id}">${esc(c.tagName(t, contacts()))}</button>`).join('')}</div>
      <label class="stack"><span class="label">Price (optional)</span><input class="input" data-itf="price" inputmode="decimal" value="${esc(d.price ?? '')}" placeholder="For example 24.99"></label>
      <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-itf="note" rows="2" maxlength="500">${esc(d.note)}</textarea></label></section>` : ''}
    ${cvDupHtml(dup, wish, day)}
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="cSave" ${st.busy ? 'disabled' : ''}>Save</button>
    ${d.id ? '<button class="btn2" data-act="cDelete">Delete</button>' : ''}
    <button class="btn2" data-act="cCancel">Cancel</button>
  </main>`;
}
// + New tag, typed inline, with her contacts' names suggested (Jen, Nov 30).
function newTagHtml(where) {
  if (st.cTagNew !== where) return canEdit() ? `<button class="btn2" data-act="cTagNew" data-w="${where}">${icon('plus', 20)} New tag</button>` : '';
  return `<div class="stack" style="gap:0.5rem"><div class="row" style="flex-wrap:nowrap"><input id="cTagText" class="input" maxlength="30" placeholder="A name or a kind, like Plushy" value="${esc(st.cTagText || '')}" autocomplete="off"><button class="btn" style="flex:0" data-act="cTagAdd" data-w="${where}">Add</button></div>
    <div id="cTagSug">${tagSugHtml()}</div></div>`;
}
export function tagSugHtml() {
  const sug = c.contactSuggestions(tagChoices(), tags(), st.cTagText || '');
  return sug.length ? `<span class="muted small">From People and your contacts:</span><div class="chips" style="margin-top:0.3rem">${sug.map((x) => `<button class="chip" data-act="cTagContact" data-id="${esc(x.id)}" data-w="${esc(st.cTagNew || '')}">${icon('phone', 18)} ${esc(x.name)}</button>`).join('')}</div>` : '';
}
// Photos, big: the finished photo, then the in the box photo. With no signal, the small one shows.
export function photosHtml() {
  const r = items().find((x) => x.id === st.cPhotoId);
  if (!r) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const ph = [['finished', 'Finished photo'], ['box', 'In the box photo']].filter(([k]) => r.data.photos?.[k]);
  return `<main class="screen">${ph.map(([k, l]) => { const f = r.data.photos[k], url = st.cPics?.[f.id];
    return `<figure style="margin:0">${url ? `<img class="docimg" src="${esc(url)}" alt="${esc(l)}">` : r.data.preview ? `<img class="docimg" src="${esc(r.data.preview)}" alt="${esc(l)}">` : ''}<figcaption class="muted small">${esc(l)}${url ? '' : st.cPicsMissing?.[f.id] ? ". The full photo hasn't reached this phone yet. Try again on Wi-Fi." : ' · Opening…'}</figcaption></figure>`; }).join('') || '<p class="muted">No photos yet.</p>'}
    <button class="btn2" data-act="go" data-to="${esc(st.cPhotoBack || 'coll')}">Back</button></main>`;
}
async function loadPics(list) {
  st.cPics ||= {}; st.cPicsMissing ||= {};
  for (const f of list.filter(Boolean)) {
    if (st.cPics[f.id]) continue;
    try {
      const bytes = await store.getFile(f.id, API_URL, await store.getMeta('token'));
      if (bytes) st.cPics[f.id] = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); else st.cPicsMissing[f.id] = true;
    } catch { st.cPicsMissing[f.id] = true; }
  }
  if (st.screen === 'collPhotos') render(); else redrawForm();
}
// A bucket: its name, Plain or Kit, its tags, its color, its place on the page.
export function bucketEditHtml() {
  const d = st.cbDraft;
  if (!d) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const live = c.liveTags(tags());
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-bkf="name" value="${esc(d.name)}" placeholder="For example Book Nooks" autocomplete="off" maxlength="30"></label>
    <section class="card stack"><p class="label" style="margin:0">What kind of bucket?</p>${cvBucketKindHtml(d)}
      ${d.kind === 'kit' ? `<label class="row check"><input type="checkbox" data-act="cbNotDone" ${d.notDoneOnly ? 'checked' : ''}> <span>Show only the ones not done yet</span></label>` : ''}
      <label class="row check"><input type="checkbox" data-act="cbHideGiven" ${d.hideGiven ? 'checked' : ''}> <span>Hide the ones given away</span></label>
      <span class="muted small">Searching everything still finds them.</span></section>
    <section class="card stack"><p class="label" style="margin:0">${c.ITEM_KINDS.includes(d.kind) ? 'Also shows everything tagged (optional)' : 'Shows everything tagged'}</p><div class="chips">${live.map((t) => `<button class="chip" data-act="cbTag" data-id="${esc(t.id)}" aria-pressed="${d.tags.includes(t.id)}">${esc(c.tagName(t, contacts()))}</button>`).join('')}</div>${newTagHtml('bucket')}</section>
    <section class="card stack"><p class="label" style="margin:0">Color</p><div class="chips">${c.COLORS.map((k) => `<button class="chip ${k}" style="min-width:3.2rem" data-act="cbColor" data-v="${k}" aria-pressed="${d.color === k}" aria-label="${k.slice(2)}">${d.color === k ? icon('check', 20) : ''}</button>`).join('')}</div></section>
    ${d.id ? '<div class="row"><button class="btn2" data-act="cbMove" data-v="-1">Move earlier</button><button class="btn2" data-act="cbMove" data-v="1">Move later</button></div>' : ''}
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="cbSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="cbDelete">Delete bucket</button><p class="muted small" style="margin:0">Deleting a bucket keeps everything in it.</p>' : ''}
    <button class="btn2" data-act="go" data-to="${d.id ? 'collBucket' : 'coll'}">Cancel</button>
  </main>`;
}
// Tags: add, rename, merge two, delete.
export function tagsHtml() {
  const live = c.liveTags(tags());
  const count = (id) => items().filter((i) => c.itemTagIds(i, tags()).includes(id)).length;
  return `<main class="screen">
    <section class="card">${live.map((x) => `<button class="evrow" data-act="cTagOpen" data-id="${esc(x.id)}"><span class="what">${esc(c.tagName(x, contacts()))}<div class="muted small" style="font-weight:400">${count(x.id)} thing${count(x.id) === 1 ? '' : 's'}${x.data.personId ? ' · from People' : x.data.contactId ? ' · from your contacts' : ''}</div></span><span class="chev">${icon('chevron')}</span></button>
      ${st.cTagOpen === x.id && canEdit() ? `<div class="stack" style="padding:0 0 0.8rem">
        ${x.data.personId && isPersonId(x.data.personId) ? '<span class="muted small">Its name is their name. Change it on their page in People.</span>' : x.data.contactId && contacts().some((k) => k.id === x.data.contactId) ? '<span class="muted small">Its name is the contact’s name. Change it in Contacts.</span>' : `<div class="row" style="flex-wrap:nowrap"><input id="cTagRename" class="input" maxlength="30" value="${esc(x.data.name)}" aria-label="New name"><button class="btn" style="flex:0" data-act="cTagRename" data-id="${esc(x.id)}">Rename</button></div>`}
        <label class="stack"><span class="label">Merge into another tag</span><select class="input" id="cTagMerge" data-id="${esc(x.id)}"><option value="">Pick a tag</option>${live.filter((y) => y.id !== x.id).map((y) => `<option value="${esc(y.id)}">${esc(c.tagName(y, contacts()))}</option>`).join('')}</select></label>
        <button class="btn2" data-act="cTagDelete" data-id="${esc(x.id)}">Delete tag</button></div>` : ''}`).join('') || '<p class="muted" style="margin:0">No tags yet.</p>'}</section>
    ${newTagHtml('tags')}
    <button class="btn2" data-act="go" data-to="coll">Back</button></main>`;
}
// Print this bucket (Jen, Nov 30): what she's looking at, for paper or a PDF.
export function printHtml() {
  const b = bucket();
  if (!b) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  // What she's looking at: Not done yet, her search, and the Movies or Games filters (Jen, Dec 2).
  const v = bucketView(b), f = { anim: st.cAnim, gameKind: st.cGameKind, console: st.cConsole, toy: st.cToy || {} };
  v.list = c.bucketFilter(v.list, b.data.kind, f, tags());
  const head = [b.data.name, v.notDone ? 'Not done yet' : '', ...c.filterWords(b.data.kind, f, tagLabel), v.q ? `“${v.q}”` : '', v.list.length === v.all.length ? `${v.all.length} thing${v.all.length === 1 ? '' : 's'}` : `${v.list.length} of ${v.all.length}`].filter(Boolean).join(' · ');
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to keep or send.</p></div>
    <section class="card stack cprint"><h2 style="margin:0">${esc(head)}</h2><div class="muted">Printed ${esc(longDate(today()))}</div>
      ${c.groupCopies(v.q ? v.list : b.data.kind === 'toy' ? c.toySort(v.list, st.cToy?.sort, tagLabel) : c.byName(v.list)).map((g) => printRow(g.item, g.copies)).join('') || '<p class="muted">Nothing to print.</p>'}
      <p class="small muted" style="margin:0">From Lifehack.</p></section>
    <button class="btn2 noprint" data-act="go" data-to="collBucket">Back</button></main>`;
}
function printRow(r, copies = [r]) {
  const d = r.data, kit = c.isKit(r, buckets(), tags()), line = (k, v) => (v ? `<div><strong>${k}:</strong> ${esc(v)}</div>` : '');
  return `<div class="pitem">${d.preview ? `<img class="cpic" src="${esc(d.preview)}" alt="">` : `<span class="cpic">${icon(cvIconName(d), 32)}</span>`}<div class="lines"><strong style="font-size:var(--text)">${esc(d.name)}</strong>
    ${line('Tags', c.itemTagIds(r, tags()).map(tagLabel).join(', '))}${line('Bought', day(d.bought))}${line('Purchased from', d.from)}${kit ? line(d.done ? 'Completed' : 'Done', d.done ? (/^\d{4}-/.test(d.done) ? day(d.done) : 'Yes') : 'Not done yet') : ''}
    ${line('For', d.forWho ? tagLabel(d.forWho) : '')}${line('Price', d.price != null && d.price !== '' ? usd2(Number(d.price)) : '')}${c.itemType(d) ? cvPrintLines(d) : line('Author', d.author)}${d.given ? `<div>${esc(givenText(d.given))}</div>` : ''}${d.lent ? `<div>${esc(cvLentText(d.lent, tagLabel, today().slice(0, 4)))}</div>` : ''}${line('Note', d.note)}${copies.length > 1 ? line('Copies', `${copies.length} (${copies.map((x, n) => c.copyLine(x.data) || `copy ${n + 1}`).join(', ')})`) : ''}</div></div>`;
}

// ---------- Wish list (Jen, Nov 30) ----------
// What she's looking for and hasn't found yet, for a quick look when she's out.
export function wishHtml() {
  const list = c.wishList(items());
  return `<main class="screen">
    <section class="card">${list.map((r) => row(r, 'collWish')).join('') || '<p class="muted" style="margin:0">Nothing on your Wish list yet. Add things you\'re looking for, and check here when you\'re out.</p>'}</section>
    ${canEdit() ? `<button class="btn main" data-act="cNew" data-wish="1">${icon('plus', 24)} Add to my Wish list</button>` : ''}
    <p class="muted small" style="margin:0">When you find one, tap I bought it, and it moves into your collection. Searching and Scan find these too.</p>
    <button class="btn2" data-act="go" data-to="coll">Back</button></main>`;
}

// ---------- Scan (session 5) ----------
// The buckets an item is in, by name.
const bucketNames = (r) => c.sortBuckets(buckets()).filter((b) => c.inBucket(r, b, tags())).map((b) => b.data.name);
export function scanHtml() {
  const s = st.cScan || { typed: '', status: '' };
  const have = (list) => list.map((r) => `${row(r, 'collScan')}${bucketNames(r).length ? `<p class="muted small" style="margin:-0.3rem 0 0.6rem">In ${esc(bucketNames(r).join(', '))}</p>` : ''}`).join('');
  const out = cvScanOutHtml(s, { haveHtml: have, canEdit: canEdit(), coverSrc: s.cover ? `data:image/jpeg;base64,${s.cover}` : '' });
  const findIt = ['book', 'found', 'none', 'toy', 'offline'].includes(s.status) ? cvScanFindHtml(st.cScanFind, scanFound(), canEdit()) : '';
  return `<main class="screen">
    ${cvScanCamHtml(s.cam, globalThis.location?.host || 'lifehack.immotus.app')}
    ${out}
    ${findIt}
    ${s.code ? `<button class="btn2" data-act="cScanAgain">${icon('camera', 20)} Scan another</button>` : ''}
    <section class="card stack"><label class="stack"><span class="label">Or type the numbers under the barcode</span><input id="cScanText" class="input" inputmode="numeric" autocomplete="off" placeholder="For example 9780141036144" value="${esc(s.typed || '')}"></label>
      ${s.error ? `<p class="bad" role="alert" style="margin:0">${esc(s.error)}</p>` : ''}
      <button class="btn2" data-act="cScanType">Check it</button></section>
    <button class="btn2" data-act="go" data-to="coll">Back</button></main>`;
}
// Scan's "Is it one you already have?" (Jen, Dec 2): what she typed, matched by name.
const scanFound = () => (String(st.cScanFind || '').trim() ? c.searchItems(items().filter((i) => !i.data.wish), st.cScanFind, { tags: tags(), contacts: contacts() }) : []);
export const scanFoundNow = () => cvScanFoundHtml(st.cScanFind, scanFound(), canEdit());
// Add many at once (Jen, Dec 2): the list from Claude, checked.
export const importHtml = () => cvImportHtml(st.cImp, canEdit());
export function importText(text) {
  const r = c.readImport(text, items(), today(), { liveTagIds: c.liveTags(tags()).map((t) => t.id) });
  st.cImp = r.error ? { text, error: r.error } : { text, rows: r.rows.map((x) => ({ ...x, on: c.importStartsOn(x) })), mode: 'fill', skipped: r.skipped };
  window.scrollTo?.(0, 0); render();
}
// What Lifehack knows about an ISBN, through the Worker. { ok, found, book, cover } or { ok: false, offline }.
async function lookup(isbn) {
  try {
    const r = await account.api('/api/book/lookup', { method: 'POST', body: { isbn }, token: await store.getMeta('token') });
    return { ok: true, found: !!r.found, book: r.book, cover: r.cover || '' };
  } catch (e) { return { ok: false, offline: e.code === 'offline' }; }
}
// What Lifehack knows about a movie's or game's barcode (Jen, Dec 2). { ok, found, looked, cover } or
// { ok: false, offline, busy }.
async function lookupItem(code) {
  try {
    const r = await account.api('/api/item/lookup', { method: 'POST', body: { code }, token: await store.getMeta('token') });
    return { ok: true, found: !!r.found, looked: r.found ? { ...r.item, type: r.kind === 'other' ? '' : r.kind } : null, cover: r.cover || '' };
  } catch (e) { return { ok: false, offline: e.code === 'offline', busy: e.code === 'busy' }; }
}
// What a looked-up title matches of hers (core/collection.js scanMatches). False: nothing.
function setMatches(s) {
  const m = c.scanMatches(items(), s.looked);
  if (m.status) Object.assign(s, m);
  return !!m.status;
}
// What she has for a scanned code: { status, have, noCode }, or null when it's nothing of hers.
function hersNow(s) {
  const all = c.findByCode(items(), s.code), have = all.filter((i) => !i.data.wish);
  if (have.length) return { status: 'have', have, noCode: [] };
  if (all.length) return { status: 'wish', have: all, noCode: [] };
  const m = c.scanMatches(items(), s.looked);
  return m.status ? m : null;
}
// Scan's answer, once another phone's change is in: worked out again from what was already looked up,
// asking no site. One she no longer has, that was never looked up, goes back to the empty Scan page.
function followScan() {
  const s = st.cScan;
  if (!s?.code || s.status === 'looking') return true; // nothing answered yet
  if (s.status) {
    if (typing()) {
      const box = document.getElementById('cScanFound');
      if (box) box.innerHTML = scanFoundNow();
      return false; // the answer above it waits until she's done typing
    }
    const now = hersNow(s);
    if (now) Object.assign(s, now);
    else if (['have', 'wish', 'maybe'].includes(s.status)) {
      if (s.looked) Object.assign(s, { status: !s.looked.type ? 'toy' : s.code.isbn ? 'book' : 'found', why: s.looked.type ? '' : 'other', have: [], noCode: [] });
      else st.cScan = { typed: s.typed, code: null, status: '', error: '' };
    }
  }
  return redrawn();
}
// A scanned or typed code: already hers, or looked up.
async function checkCode(raw) {
  st.cScanFind = '';
  const code = c.readCode(raw);
  if (code.error) { st.cScan = { ...st.cScan, error: code.error, status: '' }; return render(); }
  const s = st.cScan = { typed: st.cScan?.typed || '', code, status: '', error: '' };
  const now = hersNow(s);
  if (now) { Object.assign(s, now); return render(); }
  s.status = 'looking'; render();
  if (!code.isbn) {
    // A movie, game or toy: its barcode looked up. Anything else is named by hand, as before.
    const p = await lookupItem(code.barcode);
    if (st.cScan !== s) return;
    if (!p.ok) { s.status = 'toy'; s.why = p.offline ? 'offline' : p.busy ? 'busy' : 'down'; return render(); }
    if (!p.found) { s.status = 'toy'; return render(); }
    s.looked = p.looked; s.cover = p.cover;
    if (setMatches(s)) return render();
    if (!p.looked.type) { s.status = 'toy'; s.why = 'other'; return render(); }
    s.status = 'found'; return render();
  }
  const r = await lookup(code.isbn);
  if (st.cScan !== s) return;
  if (!r.ok) { s.status = 'offline'; s.down = !r.offline; return render(); }
  if (!r.found) { s.status = 'none'; return render(); }
  s.book = r.book; s.cover = r.cover; s.looked = { ...r.book, type: 'book' };
  if (setMatches(s)) return render();
  s.status = 'book'; render();
}
// A looked-up book, movie or game into a draft: its title, every field still empty, and the cover as its photo.
const applyBook = (x, r) => applyFound(x, { ...r.book, type: 'book' }, r.cover);
async function applyFound(x, looked, cover) {
  c.applyLooked(x, looked);
  if (cover && !x.photos?.box) {
    try {
      const raw = Uint8Array.from(atob(cover), (ch) => ch.charCodeAt(0));
      const bytes = await shrinkPhoto(new Blob([raw]));
      const id = await store.putFile(bytes);
      x.photos = { ...x.photos, box: { id, kind: 'photo' } }; x.added = [...(x.added || []), id];
      (st.cPics ||= {})[id] = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
      if (!x.photos.finished) x.preview = await previewOf(bytes).catch(() => x.preview);
    } catch { /* no cover: she can take a photo */ }
  }
}
// Books saved by their number with no signal: looked up once a session, when the phone can.
async function fillPending() {
  if (!canEdit() || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
  st.cLookTried ||= new Set();
  for (const r of items().filter((i) => i.data.lookup === 'pending' && i.data.isbn && !st.cLookTried.has(i.id))) {
    st.cLookTried.add(r.id);
    const got = await lookup(r.data.isbn);
    if (!got.ok || !store.isUnlocked()) return;
    const cur = items().find((i) => i.id === r.id);
    if (!cur || cur.data.lookup !== 'pending') continue;
    const from = store.startFrom({}, r.id), x = structuredClone(cur.data);
    if (got.found) await applyBook(x, got); else x.lookup = '';
    const added = x.added || [];
    delete x.added;
    // Changed while its cover was being made: that change is kept, and the title is looked up again
    // the next time My Collection opens.
    if (items().find((i) => i.id === r.id) !== cur) {
      for (const f of added) await store.removeFile(f).catch(() => {});
      st.cLookTried?.delete(r.id); continue;
    }
    await store.put('collection', x, { id: r.id, from });
    if (!store.isUnlocked()) return;
    st.cItems = items().map((i) => (i.id === r.id ? { ...i, data: x } : i));
    if (got.found) toast(`The title came in: ${x.name}.`);
    showNew();
  }
  sendFilesNow(await store.getMeta('token'));
}

// ---------- gifts for a birthday (records.js draws the page) ----------
// The Gifts card: what she has for them, then what she's given them. personId: who it's for in People
// (People P2: a birthday's person, an anniversary's, or a person's page).
export function giftsHtml(personId, back) {
  if (!personId) return '';
  const p = (st.people || []).find((x) => x.id === personId), g = c.giftsFor(items(), tags(), personId, p?.data.contactId);
  return `<section class="card stack"><p class="label" style="margin:0">Gifts</p>
    ${g.toGive.length ? `<p class="label" style="margin:0.4rem 0 0">Ready to give</p>${g.toGive.map((r) => row(r, back)).join('')}` : g.given.length || g.wish.length ? '' : '<p class="muted" style="margin:0">No gifts for them yet.</p>'}
    ${g.wish.length ? `<p class="label" style="margin:0.4rem 0 0">Wish list</p>${g.wish.map((r) => row(r, back)).join('')}` : ''}
    ${g.given.length ? `<p class="label" style="margin:0.4rem 0 0">Given</p>${g.given.map((r) => row(r, back)).join('')}` : ''}
    ${canEdit() ? `<button class="btn2" data-act="cGiftFrom" data-contact="${esc(personId)}" data-back="${esc(back)}">${icon('plus', 20)} Add a gift</button>` : ''}</section>`;
}
// Add a gift (Jen, Dec 4): From My Collection or Something new; then her things that could be a gift
// for them, searched as she types.
const giftPerson = () => contacts().find((x) => x.id === st.cGiftFor?.id);
export function giftRowsNow() {
  const k = giftPerson();
  if (!k) return '';
  const opts = { tags: tags(), contacts: contacts() };
  return cvGiftRows(st.cGiftFor.lend ? c.lendChoices(items(), st.cGiftQ, opts) : c.giftChoices(items(), tags(), k.id, k.data.contactId, st.cGiftQ, opts), st.cGiftQ);
}
// Lent to them on a person's page (Jen, Dec 4), with Lend something.
export function lentHtml(personId, back = 'person') {
  const k = contacts().find((x) => x.id === personId);
  return k ? cvLentCardHtml(c.lentTo(items(), tags(), k.id, k.data.contactId), (r) => row(r, back), k.id, back, canEdit()) : '';
}
function giftPickHtml() {
  const k = giftPerson();
  if (!k) return '<main class="screen"></main>';
  return st.cGiftFor.list ? cvGiftPickHtml(k.data.name, st.cGiftQ || '', giftRowsNow(), st.cGiftFor.lend) : cvGiftAskHtml(k.id, st.cGiftFor.back, st.cGiftFor.lend);
}

// ---------- photos ----------
// A small copy (about 160 px, a few KB) kept in the item itself, so it shows offline everywhere.
async function previewOf(bytes) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const scale = Math.min(1, 160 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bmp.width * scale)); canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  for (const q of [0.7, 0.5, 0.35]) { const url = canvas.toDataURL('image/jpeg', q); if (url.length <= 16000) return url; }
  return '';
}

// ---------- taps ----------
function keepField(el) {
  const f = el.dataset.itf;
  if (f === 'givenOn') { if (st.cDraft.given) st.cDraft.given.on = el.value; }
  else if (f === 'lentOn') { if (st.cDraft.lent) st.cDraft.lent.on = el.value; }
  else if (f === 'doneOn') { if (st.cDraft.done) st.cDraft.done = el.value || 'yes'; }
  else st.cDraft[f] = el.value;
}
const keepItem = () => { if (typeof document === 'undefined') return; for (const el of document.querySelectorAll('[data-itf]')) keepField(el); };
const keepBucket = () => { if (typeof document === 'undefined') return; for (const el of document.querySelectorAll('[data-bkf]')) st.cbDraft[el.dataset.bkf] = el.value; };
// Every box on Add something and Change bucket, and Scan's typed numbers, are kept as she types
// (app.js's input listener), so drawing the screen again never empties one. True if it was one.
export function collTyped(e) {
  if (e.target.dataset?.itf && st.cDraft) { keepField(e.target); return true; }
  if (e.target.dataset?.bkf && st.cbDraft) { st.cbDraft[e.target.dataset.bkf] = e.target.value; return true; }
  if (e.target.id === 'cScanText' && st.cScan) { st.cScan.typed = e.target.value; return true; }
  return false;
}
const keepAny = () => { if (st.screen === 'collItem' && st.cDraft) keepItem(); if (st.screen === 'collBucketEdit' && st.cbDraft) keepBucket(); };
// ref: the person (or doctor or business) a name tag is for: a person's id or a contact's.
async function addTag(name, ref) {
  const r = ref ? { name } : c.cleanTag(name, tags(), contacts());
  if (r.error) { toast(r.error); return null; }
  const data = { name: r.name, kind: ref ? 'person' : 'plain', ...(ref ? (isPersonId(ref) ? { personId: ref } : { contactId: ref }) : {}) };
  const id = await store.put('collection_tags', data);
  st.cTags = [...tags(), { id, table: 'collection_tags', data }];
  st.cTagText = ''; st.cTagNew = null;
  return id;
}
// Of these photos, the ones none of her items use.
const unused = (ids) => { const used = new Set(items().flatMap((r) => photos.filesOf('collection', r.data))); return ids.filter((f) => !used.has(f)); };
// Files added to a draft and not saved: removed when she cancels.
async function dropUnsaved(d) {
  const saved = new Set(photos.filesOf('collection', items().find((r) => r.id === d.id)?.data));
  for (const f of d.added || []) if (!saved.has(f)) await store.removeFile(f).catch(() => {});
}
export async function collAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'cBucket': st.cBucketId = d.id; st.cbSearch = ''; st.cNotDone = false; st.cAnim = ''; st.cToy = {}; set({ screen: 'collBucket', msg: '' }); return true;
    case 'cAnimShow': st.cAnim = d.v || ''; render(); return true;
    // Games: What kind?, then Which console? for video games (Jen, Dec 2).
    case 'cGameShow': st.cGameKind = d.v || ''; st.cConsole = ''; render(); return true;
    case 'cConsoleShow': st.cConsole = d.v || ''; render(); return true;
    // Toys: Sort by, For who, What kind, Tag, Not given yet (Jen, Dec 4).
    case 'cToyShow': st.cToy = { ...(st.cToy || {}), [d.k]: d.k === 'notGiven' ? !!d.v : d.v || '' }; render(); return true;
    case 'cJump': cvJump(d.v); return true;
    case 'cCopy': {
      keepItem();
      const x = st.cDraft;
      st.cDraft = { ...cvNewCopy(x, today()), back: x.back || 'coll' };
      st.cDup = null; st.cDetails = false; st.cTagNew = null; set({ screen: 'collItem', msg: '' });
      toast(`A new copy of ${x.name}. Pick its format, and Save.`); return true;
    }
    case 'cEverything': st.cSearch = st.cbSearch || ''; set({ screen: 'coll', msg: '' }); return true;
    case 'cNotDone': st.cNotDone = !!d.v; render(); return true;
    case 'cGoTags': st.cTagOpen = null; st.cTagNew = null; set({ screen: 'collTags', msg: '' }); return true;
    case 'cNew': {
      const bk = d.bucket ? buckets().find((x) => x.id === d.bucket) : null;
      st.cDraft = { ...c.emptyItem(today(), bk ? bk.data.tags : []), id: null, name: d.name || '', back: d.wish ? 'collWish' : bk ? 'collBucket' : 'coll', added: [], wish: !!d.wish, type: c.ITEM_KINDS.includes(bk?.data.kind) ? bk.data.kind : '' };
      st.cDup = null; st.cMore = bk?.data.kind === 'toy'; st.cDetails = false; st.cTagNew = null; set({ screen: 'collItem', msg: '' }); return true;
    }
    case 'cOpen': {
      const r = items().find((x) => x.id === d.id);
      if (!r) return true;
      st.cDraft = { ...structuredClone(r.data), id: r.id, price: r.data.price ?? '', back: d.back || 'coll', added: [] };
      store.startFrom(st.cDraft, r.id);
      if (c.itemType(r.data) === 'game') Object.assign(st.cDraft, c.videoGame(r.data) || {});
      st.cDup = null; st.cMore = c.itemType(r.data) === 'toy' || !!(r.data.forWho || r.data.price != null || r.data.note); st.cDetails = false; st.cTagNew = null;
      set({ screen: 'collItem', msg: '' });
      loadPics([r.data.photos?.finished, r.data.photos?.box]).catch(() => {});
      return true;
    }
    case 'cPhotos': {
      const r = items().find((x) => x.id === d.id);
      if (!r) return true;
      st.cPhotoId = d.id; st.cPhotoBack = d.back || 'coll'; set({ screen: 'collPhotos', msg: '' });
      loadPics([r.data.photos?.finished, r.data.photos?.box]).catch(() => {});
      return true;
    }
    case 'cPhoto': {
      keepItem();
      const f = await addFile(d.src === 'gallery' ? 'photo' : 'camera');
      if (!f) return true;
      const x = st.cDraft;
      x.photos = { ...x.photos, [d.k]: { id: f.id, kind: 'photo' } }; x.added = [...(x.added || []), f.id];
      (st.cPics ||= {})[f.id] = URL.createObjectURL(new Blob([f.bytes], { type: 'image/jpeg' }));
      // The small picture: the finished photo when there is one, else the in the box photo.
      if (d.k === 'finished' || !x.photos.finished) x.preview = await previewOf(f.bytes).catch(() => x.preview);
      render(); return true;
    }
    case 'cFrom': keepItem(); st.cDraft.from = d.v; render(); return true;
    case 'cTagPick': { keepItem(); const t = st.cDraft.tags, on = t.some((x) => c.tagRoot(tags(), x) === d.id); st.cDraft.tags = on ? t.filter((x) => c.tagRoot(tags(), x) !== d.id) : [...t, d.id]; render(); return true; }
    case 'cDone': keepItem(); st.cDraft.done = d.v ? (st.cDraft.done || today()) : ''; render(); return true;
    case 'cMore': keepItem(); st.cMore = !st.cMore; render(); return true;
    // Books, Movies and Games (Jen, Dec 2)
    case 'cType': keepItem(); st.cDraft.type = d.v; if (d.v === 'toy') st.cMore = true; render(); return true;
    // Show in (Jen, Dec 4): put it in a bucket, or take it out. A toy opens For, Price, Note.
    case 'cShowIn': {
      keepItem();
      const bk = buckets().find((x) => x.id === d.id), x = st.cDraft;
      if (!bk) return true;
      const on = !c.inBucket({ data: { ...x, wish: false } }, bk, tags());
      Object.assign(x, c.showIn(x, bk, tags(), on));
      if (on && x.type === 'toy') st.cMore = true;
      render(); return true;
    }
    case 'cToyKind': keepItem(); st.cDraft.toyKind = st.cDraft.toyKind === d.v ? '' : d.v; render(); return true;
    case 'cCat': keepItem(); st.cDraft.category = c.toggleCategory(st.cDraft.category, d.v); render(); return true;
    case 'cFormat': keepItem(); st.cDraft.format = st.cDraft.format === d.v ? '' : d.v; render(); return true;
    case 'cGameKind': keepItem(); st.cDraft.gameKind = st.cDraft.gameKind === d.v ? '' : d.v; render(); return true;
    case 'cAnim': keepItem(); { const v = d.v === 'yes'; st.cDraft.animated = st.cDraft.animated === v ? null : v; } render(); return true;
    case 'cRating': keepItem(); st.cDraft.rating = st.cDraft.rating === d.v ? '' : d.v; render(); return true;
    case 'cDetails': keepItem(); st.cDetails = !st.cDetails; render(); return true;
    case 'cLent': keepItem(); st.cDraft.lent = d.v ? (st.cDraft.lent || { to: '', on: today() }) : null; render(); return true;
    case 'cLentTo':
      keepItem();
      { const key = act === 'cLentTo' ? 'lent' : 'given'; if (!st.cDraft[key]) return true;
        let v = d.v || '';
        if (d.p) {
          const x = whoChoices().find((y) => y.id === d.p); if (!x) return true;
          const p = (st.people || []).find((y) => y.id === x.id);
          v = c.personTag(tags(), x.id, p?.data.contactId)?.id || await addTag(x.name, x.id); if (!v) return true;
        }
        st.cDraft[key].to = v; st.cWhoQ = { ...(st.cWhoQ || {}), [key]: '' }; render(); return true; }
    // Add many at once (Jen, Dec 2): on her phone or Jen's.
    case 'cImport': st.cImp = { text: '' }; set({ screen: 'collImport', msg: '' }); return true;
    case 'cImportCheck': importText(document.getElementById?.('cImportText')?.value ?? st.cImp?.text ?? ''); return true;
    case 'cImportTick': { const r = st.cImp?.rows?.[Number(d.n)]; if (r) r.on = typeof b.checked === 'boolean' ? b.checked : !r.on; if (!cvImportTicked(st.cImp)) render(); return true; }
    case 'cImportAll': if (st.cImp?.rows) cvImportAll(st.cImp, !!d.v); render(); return true;
    case 'cImportMode': if (st.cImp?.rows) cvImportMode(st.cImp, d.v); render(); return true;
    case 'cImportBack': st.cImp = { text: st.cImp?.text || '' }; render(); return true;
    case 'cImportAdd': {
      const add = (st.cImp?.rows || []).filter((r) => r.on);
      if (!add.length) return true;
      // One line on her Activity list for the whole list, not one per thing (a helper's phone).
      // One on her Wish list moves into her collection instead of being added twice (Jen, Dec 2).
      // A shelf of 800 saves in steps, saying how far it's got, so the phone never looks frozen
      // (Jen, Dec 2). The list is saved once at the end.
      if (st.cImpAdding) return true;
      st.cImpAdding = true;
      const mode = st.cImp.mode === 'replace' ? 'replace' : 'fill';
      let updated = 0;
      const found = [], made = [], btn = typeof document === 'undefined' ? null : document.querySelector('[data-act="cImportAdd"]');
      if (btn) btn.disabled = true;
      let ids;
      try {
        ids = await store.withoutLog(async () => { const out = []; let n = 0; for (const r of add) {
          if (++n % 25 === 0) { if (btn) btn.textContent = `Saving ${n} of ${add.length}…`; await new Promise((ok) => setTimeout(ok, 0)); }
          if (r.wish) { const was = r.wish.data, data = c.importFound(was, r.data, today()); await store.put('collection', data, { id: r.wish.id }); found.push({ id: r.wish.id, was, data }); continue; }
          // One she has: its details filled in or replaced from the list (Jen, Dec 2).
          if (r.have) { const cur = items().find((y) => y.id === r.have.id); if (!cur) continue; const was = cur.data, data = c.importChanges(was, r.data, mode).data; await store.put('collection', data, { id: cur.id }); found.push({ id: cur.id, was, data }); updated++; continue; }
          const id = await store.put('collection', r.data); out.push(id); made.push({ id, table: 'collection', data: r.data }); } return out; });
      } finally {
        st.cImpAdding = false;
        st.cItems = [...items().map((y) => { const f = found.find((x) => x.id === y.id); return f ? { ...y, data: f.data } : y; }), ...made];
      }
      const done = cvImportDoneWords(add.length - updated, updated);
      if (st.helper) await store.put('activity', { at: Date.now(), by: st.helperName || 'Jen', table: 'collection', recordId: '', what: done.replace('your collection', 'My Collection at once').replace(/\.$/, '') }, { date: today() });
      st.cImp = null; st.cSearch = '';
      set({ screen: 'coll', msg: '' });
      offerUndo(done, async () => { await store.withoutLog(async () => { for (const id of ids) await store.remove(id); for (const f of found) await store.put('collection', f.was, { id: f.id }); }); st.cItems = items().filter((r) => !ids.includes(r.id)).map((y) => { const f = found.find((x) => x.id === y.id); return f ? { ...y, data: f.was } : y; }); });
      return true;
    }
    // Find covers (Jen, Dec 2): each book, movie and game with no picture gets its cover by its
    // title (covers.js on the server), one at a time, with Stop and Undo. A kind whose site isn't set
    // up yet is skipped and said so; the rest go on. One line on a helper's Activity list.
    case 'cCovers': st.cCov = null; set({ screen: 'collCovers', msg: '' }); return true;
    case 'cCoversStop': if (st.cCov) st.cCov.stop = true; return true;
    case 'cCoversGo': {
      if (st.cCov?.running) return true;
      const list = items().filter(cvNeedsCover), token = await store.getMeta('token');
      const cv = st.cCov = { running: true, n: 0, total: list.length, found: 0, missed: 0, changed: [], noKey: [] };
      render();
      await store.withoutLog(async () => {
        for (let i = 0, tries = 0; i < list.length && !cv.stop; i++) {
          const it = list[i], kind = cvCoverKind(it.data);
          if (cv.noKey.includes(kind)) { cv.n = i + 1; continue; }
          // Gentle on each site: movies and video games about 4 a second (under Lifehack's own speed
          // limit), books 1 a second (Open Library asks), board games one every 2 seconds.
          const started = Date.now(), gap = { book: 1000, boardgame: 2000 }[kind] || 260;
          let r;
          try { r = await account.api('/api/item/cover', { method: 'POST', body: cvCoverAsk(it.data), token }); }
          catch (e) {
            if ((e.code === 'busy' || e.code === 'slow_down') && tries++ < 3) { await new Promise((ok) => setTimeout(ok, 15000)); i--; continue; }
            if (e.code === 'no_key') { cv.noKey.push(kind); cv.n = i + 1; continue; }
            cv.error = e.code || 'lookup_failed'; break;
          }
          tries = 0; cv.n = i + 1;
          const cur = items().find((y) => y.id === it.id);
          if (r?.found && cur && !cur.data.photos?.box && !cur.data.photos?.finished) {
            try {
              const bytes = await shrinkPhoto(new Blob([Uint8Array.from(atob(r.cover), (ch) => ch.charCodeAt(0))]));
              const id = await store.putFile(bytes), preview = await previewOf(bytes).catch(() => '');
              const data = { ...cur.data, photos: { ...cur.data.photos, box: { id, kind: 'photo' } }, preview: cur.data.preview || preview };
              await store.put('collection', data, { id: cur.id });
              cv.changed.push({ id: cur.id, was: cur.data, file: id }); cv.found++;
              st.cItems = items().map((y) => (y.id === cur.id ? { ...y, data } : y));
            } catch { cv.missed++; }
          } else cv.missed++;
          if (st.screen === 'collCovers') render();
          const wait = gap - (Date.now() - started); if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
        }
      });
      cv.running = false; cv.done = true;
      if (cv.found && st.helper) await store.put('activity', { at: Date.now(), by: st.helperName || 'Jen', table: 'collection', recordId: '', what: `Found ${cv.found} covers in My Collection` }, { date: today() });
      if (st.screen === 'collCovers') render();
      sendFilesNow(token).catch(() => {});
      if (cv.found) offerUndo(`Found ${cv.found} cover${cv.found === 1 ? '' : 's'}.`, async () => {
        await store.withoutLog(async () => { for (const ch of cv.changed) { await store.put('collection', ch.was, { id: ch.id }); await store.removeFile(ch.file).catch(() => {}); } });
        st.cItems = items().map((y) => { const ch = cv.changed.find((x) => x.id === y.id); return ch ? { ...y, data: ch.was } : y; });
      });
      return true;
    }
    // Add photos (Jen, Dec 2): one tap on a row's camera, and the photo is saved on it right away.
    case 'cSnapOpen': st.cSnap = { from: d.from === 'covers' ? 'covers' : d.from, all: false, done: [] }; if (d.from !== 'covers') st.cBucketId = d.from; set({ screen: 'collSnap', msg: '' }); return true;
    case 'cSnapShow': if (st.cSnap) st.cSnap.all = !!d.v; render(); return true;
    case 'cSnap': {
      if (!items().some((y) => y.id === d.id)) return true;
      const f = await addFile('camera');
      if (!f) return true;
      const cur = items().find((y) => y.id === d.id);
      if (!cur) { await store.removeFile(f.id).catch(() => {}); return true; }
      const was = cur.data, k = cvSnapSlot(was), old = was.photos?.[k]?.id;
      const preview = k === 'finished' || !was.photos?.finished ? await previewOf(f.bytes).catch(() => was.preview) : was.preview;
      const data = { ...was, photos: { ...(was.photos || {}), [k]: { id: f.id, kind: 'photo' } }, preview };
      st.cItems = await saveRec('collection', items(), cur.id, data);
      const s = st.cSnap, first = s && !s.done.includes(cur.id);
      if (first) s.done = [...s.done, cur.id];
      offerUndo(`Saved a photo of ${data.name}.`, async () => {
        await store.put('collection', was, { id: cur.id }); st.cItems = items().map((y) => (y.id === cur.id ? { ...y, data: was } : y));
        if (first && st.cSnap) st.cSnap.done = st.cSnap.done.filter((x) => x !== cur.id);
        await store.removeFile(f.id).catch(() => {});
      }, { files: old ? [old] : [] });
      sendFilesNow(await store.getMeta('token')).catch(() => {});
      return true;
    }
    case 'cWishSet': keepItem(); st.cDraft.wish = !!d.v; if (d.v) { st.cDraft.done = ''; st.cDraft.given = null; } else st.cDraft.bought ||= today(); render(); return true;
    case 'cWish': set({ screen: 'collWish', msg: '' }); return true;
    case 'cBought': {
      // "I bought it": off the Wish list and into her collection, bought today, with Undo.
      const r = items().find((y) => y.id === d.id);
      if (!r || !r.data.wish) return true;
      const was = r.data, data = c.boughtNow(was, today());
      st.cItems = await saveRec('collection', items(), r.id, data);
      if (d.done) { if (st.cDraft) await dropUnsaved(st.cDraft); st.cDraft = null; st.cDup = null; set({ screen: 'coll', msg: '' }); } else render();
      offerUndo(`${data.name} is in your collection now, bought today.`, async () => { await store.put('collection', was, { id: r.id }); st.cItems = items().map((y) => (y.id === r.id ? { ...y, data: was } : y)); });
      return true;
    }
    case 'cGiven': keepItem(); st.cDraft.given = d.v ? (st.cDraft.given || { to: st.cDraft.forWho || '', on: today() }) : null; render(); return true;
    case 'cGivenTo':
      keepItem();
      { const key = act === 'cLentTo' ? 'lent' : 'given'; if (!st.cDraft[key]) return true;
        let v = d.v || '';
        if (d.p) {
          const x = whoChoices().find((y) => y.id === d.p); if (!x) return true;
          const p = (st.people || []).find((y) => y.id === x.id);
          v = c.personTag(tags(), x.id, p?.data.contactId)?.id || await addTag(x.name, x.id); if (!v) return true;
        }
        st.cDraft[key].to = v; st.cWhoQ = { ...(st.cWhoQ || {}), [key]: '' }; render(); return true; }
    case 'cLookNow': {
      keepItem();
      const x = st.cDraft, r = await lookup(x.isbn);
      if (st.cDraft !== x) return true; // she left this form: nothing is put into another one
      if (!r.ok) { toast(r.offline ? 'No signal yet. It fills in by itself later.' : 'The book sites didn’t answer. It tries again later.'); return true; }
      if (!r.found) { x.lookup = ''; toast('Neither book site knows that number. Type the name yourself.'); if (x.name === c.pendingName(x.isbn)) x.name = ''; redrawForm(); return true; }
      await applyBook(x, r);
      if (st.cDraft !== x) return true;
      toast(`Found it: ${r.book.title}.`); redrawForm(); return true;
    }
    case 'cScan': {
      st.cScan = { typed: '', status: '', error: '' }; set({ screen: 'collScan', msg: '' });
      if (!(await canScanBarcodes())) { st.cScan.cam = 'nocam'; render(); return true; }
      // Anything that stops the camera is said on the screen, never swallowed (Jen, Dec 13).
      let raw = null;
      try { raw = await scanQr('Point the camera at the barcode on the back.', BARCODES); } catch (e) { st.cScan = { ...st.cScan, cam: e?.why || 'other' }; render(); return true; }
      if (raw) await checkCode(raw);
      return true;
    }
    case 'cScanType': {
      const typed = (typeof document === 'undefined' ? null : document.getElementById('cScanText')?.value) ?? st.cScan?.typed ?? '';
      st.cScan = { typed: typed || '', status: '', error: '' };
      await checkCode(typed); return true;
    }
    case 'cScanAgain': return collAction('cScan', b);
    case 'cScanAdd': {
      const s = st.cScan;
      if (!s?.code) return true;
      const bookTag = c.liveTags(tags()).find((t) => t.id === 'ctag-book') || c.liveTags(tags()).find((t) => c.plain(t.data.name) === 'book');
      const x = { ...c.emptyItem(today(), s.code.isbn && bookTag ? [bookTag.id] : []), id: null, back: 'coll', added: [], type: s.code.isbn ? 'book' : '' };
      if (s.code.isbn) {
        x.isbn = s.code.isbn;
        if (s.looked) await applyFound(x, s.looked, s.cover);
        else if (s.status === 'offline') { x.name = c.pendingName(s.code.isbn); x.lookup = 'pending'; }
      } else {
        x.barcode = s.code.barcode;
        if (s.looked) await applyFound(x, s.looked, s.cover);
      }
      st.cDraft = x; st.cDup = null; st.cMore = false; st.cDetails = false; st.cTagNew = null; st.cScan = null;
      set({ screen: 'collItem', msg: '' }); return true;
    }
    case 'cScanKeep': {
      // A book she added by hand: its barcode saved on it, so a scan finds it even with no signal.
      const s = st.cScan, r = items().find((y) => y.id === d.id);
      if (!r || !s?.code) return true;
      // Whatever the lookup found fills only what's still empty on it (Jen, Dec 2).
      const was = r.data, data = c.applyLooked({ ...was, isbn: s.code.isbn || was.isbn, barcode: s.code.barcode || was.barcode }, s.looked ? { ...s.looked, title: '' } : null);
      st.cItems = await saveRec('collection', items(), r.id, data);
      const before = { status: s.status, have: s.have, noCode: s.noCode };
      s.noCode = (s.noCode || []).filter((y) => y.id !== r.id); st.cScanFind = '';
      // She says a possible match is the same one: it's hers.
      if (s.status === 'maybe') Object.assign(s, { status: data.wish ? 'wish' : 'have', have: items().filter((y) => y.id === r.id), noCode: [] });
      render();
      offerUndo(`Saved the barcode on ${data.name}.`, async () => { await store.put('collection', was, { id: r.id }); st.cItems = items().map((y) => (y.id === r.id ? { ...y, data: was } : y)); Object.assign(s, before); });
      return true;
    }
    case 'cGift': {
      // + Add a gift: their name tag (made for their person the first time), and For them.
      const k = contacts().find((x) => x.id === d.contact);
      if (!k) return true;
      const t = c.personTag(tags(), k.id, k.data.contactId)?.id || await addTag(k.data.name, k.id);
      if (!t) return true;
      const gift = c.liveTags(tags()).find((x) => x.id === 'ctag-gift');
      st.cDraft = { ...c.emptyItem(today(), [t, ...(gift ? [gift.id] : [])]), id: null, forWho: t, back: d.back || 'bday', added: [] };
      st.cDup = null; st.cMore = true; st.cTagNew = null; set({ screen: 'collItem', msg: '' }); return true;
    }
    case 'cGiftFrom': case 'cLendFrom': st.cGiftFor = { id: d.contact, back: d.back || 'bday', lend: act === 'cLendFrom' }; st.cGiftQ = ''; set({ screen: 'collGift', msg: '' }); return true;
    // Lend something → Something new: Add something, already lent to them today.
    case 'cLendNew': {
      const k = contacts().find((x) => x.id === d.contact); if (!k) return true;
      const t = c.personTag(tags(), k.id, k.data.contactId)?.id || await addTag(k.data.name, k.id); if (!t) return true;
      st.cDraft = { ...c.emptyItem(today(), []), id: null, lent: { to: t, on: today() }, back: d.back || 'person', added: [] };
      st.cGiftFor = null; st.cDup = null; st.cMore = false; st.cTagNew = null; set({ screen: 'collItem', msg: '' }); return true;
    }
    case 'cGiftList': if (st.cGiftFor) st.cGiftFor.list = true; st.cGiftQ = ''; render(); return true;
    case 'cGiftCancel': { const back = st.cGiftFor?.back || 'bday'; st.cGiftFor = null; st.cGiftQ = ''; set({ screen: back, msg: '' }); return true; }
    case 'cGiftPick': {
      const k = giftPerson(), r = items().find((x) => x.id === d.id);
      if (!k || !r) return true;
      const t = c.personTag(tags(), k.id, k.data.contactId)?.id || await addTag(k.data.name, k.id);
      if (!t) return true;
      const gift = c.liveTags(tags()).find((x) => x.id === 'ctag-gift'), was = structuredClone(r.data), lend = st.cGiftFor.lend;
      const data = lend ? c.asLent(r.data, t, today()) : c.asGift(r.data, t, gift?.id);
      st.cItems = await saveRec('collection', items(), r.id, data);
      const back = st.cGiftFor.back; st.cGiftFor = null; st.cGiftQ = '';
      offerUndo(lend ? `${data.name} is lent to ${k.data.name} now.` : `${data.name} is a gift for ${k.data.name} now.`, async () => { await store.put('collection', was, { id: r.id }); st.cItems = items().map((y) => (y.id === r.id ? { ...y, data: was } : y)); });
      set({ screen: back, msg: '' });
      return true;
    }
    // Gifts given and Lent out (Jen, Dec 4): grouped by bucket; a tap opens the thing.
    case 'cShowGL': st.cGL = d.v === 'lent' ? 'lent' : 'given'; set({ screen: 'collGL', msg: '' }); return true;
    case 'cFor': keepItem(); st.cDraft.forWho = d.v; if (d.v && !st.cDraft.tags.includes(d.v)) st.cDraft.tags.push(d.v); render(); return true;
    case 'cTagNew': keepAny(); st.cTagNew = d.w; st.cTagText = ''; render(); document.getElementById?.('cTagText')?.focus(); return true;
    case 'cTagAdd': case 'cTagContact': {
      keepAny();
      const k = act === 'cTagContact' ? contacts().find((x) => x.id === d.id) : null;
      const typed = typeof document === 'undefined' ? st.cTagText : document.getElementById('cTagText')?.value ?? st.cTagText;
      const id = await addTag(k ? k.data.name : typed, k?.id);
      if (!id) return true;
      if (d.w === 'item' && st.cDraft) st.cDraft.tags.push(id);
      if (d.w === 'bucket' && st.cbDraft) st.cbDraft.tags.push(id);
      toast(`Tag added: ${tagLabel(id)}.`); render(); return true;
    }
    case 'cSave': {
      keepItem();
      const x = st.cDraft, { data, error } = c.cleanCollItem(x, today());
      if (error) { set({ msg: error }); return true; }
      const dup = cvDupOf(c.dupOf(items(), data, x.id), data);
      if (dup && !d.anyway && !x.id && !x.copy) { st.cDup = dup; set({ msg: '' }); return true; }
      const was = x.id ? items().find((r) => r.id === x.id) : null;
      st.cItems = await saveRec('collection', items(), x.id, data, x);
      const id = x.id || st.cItems[st.cItems.length - 1].id;
      // A photo the item no longer uses (replaced) stays until the Undo is gone, so Undo brings it
      // back; then it's removed. Undo removes the new one instead. Never one another item uses.
      const old = unused(was ? photos.droppedFiles('collection', was.data, data) : []);
      st.cDup = null; st.cDraft = null;
      set({ screen: x.back || 'coll', msg: '' });
      offerUndo(`Saved ${data.name}.`, async () => {
        if (was) { await store.put('collection', was.data, { id }); st.cItems = items().map((r) => (r.id === id ? was : r)); }
        else { await store.remove(id); st.cItems = items().filter((r) => r.id !== id); }
        for (const f of unused(photos.filesOf('collection', data))) await store.removeFile(f).catch(() => {});
      }, { files: old });
      sendFilesNow(await store.getMeta('token'));
      return true;
    }
    case 'cCancel': { const x = st.cDraft; if (x) await dropUnsaved(x); st.cDraft = null; st.cDup = null; set({ screen: x?.back || 'coll', msg: '' }); return true; }
    case 'cDelete': {
      const x = st.cDraft, r = items().find((y) => y.id === x?.id);
      if (!r || !confirm(`Delete ${r.data.name} and its photos?`)) return true;
      await dropUnsaved(x);
      await store.remove(r.id); st.cItems = items().filter((y) => y.id !== r.id); st.cDraft = null;
      set({ screen: x.back || 'coll', msg: '' });
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('collection', r.data, { id: r.id }); st.cItems = [...items(), r]; }, { files: photos.filesOf('collection', r.data) });
      return true;
    }
    case 'cBucketNew': st.cbDraft = { id: null, name: '', kind: 'plain', tags: [], notDoneOnly: false, color: c.COLORS[buckets().length % c.COLORS.length], order: buckets().length }; st.cTagNew = null; set({ screen: 'collBucketEdit', msg: '' }); return true;
    case 'cBucketEdit': { const bk = bucket(); if (!bk) return true; st.cbDraft = store.startFrom({ id: bk.id, ...structuredClone(bk.data) }, bk.id); st.cTagNew = null; set({ screen: 'collBucketEdit', msg: '' }); return true; }
    case 'cbKind': keepBucket(); st.cbDraft.kind = d.v; render(); return true;
    case 'cbNotDone': keepBucket(); st.cbDraft.notDoneOnly = !st.cbDraft.notDoneOnly; render(); return true;
    case 'cbHideGiven': keepBucket(); st.cbDraft.hideGiven = !st.cbDraft.hideGiven; render(); return true;
    case 'cbTag': keepBucket(); st.cbDraft.tags = st.cbDraft.tags.includes(d.id) ? st.cbDraft.tags.filter((x) => x !== d.id) : [...st.cbDraft.tags, d.id]; render(); return true;
    case 'cbColor': keepBucket(); st.cbDraft.color = d.v; render(); return true;
    case 'cbMove': {
      keepBucket();
      const list = c.sortBuckets(buckets()), i = list.findIndex((x) => x.id === st.cbDraft.id), j = i + Number(d.v);
      if (i < 0 || j < 0 || j >= list.length) return true;
      [list[i], list[j]] = [list[j], list[i]];
      for (const [n, x] of list.entries()) if (x.data.order !== n) st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, { ...x.data, order: n });
      st.cbDraft.order = j;
      toast(`Moved ${Number(d.v) < 0 ? 'earlier' : 'later'} on My Collection.`); render(); return true;
    }
    case 'cbSave': {
      keepBucket();
      const x = st.cbDraft, { data, error } = c.cleanBucket(x, buckets().filter((y) => y.id !== x.id));
      if (error) { set({ msg: error }); return true; }
      st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, data, x);
      st.cBucketId = x.id || st.cBuckets[st.cBuckets.length - 1].id;
      st.cbDraft = null; st.cbSearch = ''; toast(`Saved ${data.name}.`); set({ screen: 'collBucket', msg: '' }); return true;
    }
    case 'cbDelete': {
      const bk = bucket();
      if (!bk || !confirm(`Delete the ${bk.data.name} bucket? Everything in it stays in your collection.`)) return true;
      await store.remove(bk.id); st.cBuckets = buckets().filter((y) => y.id !== bk.id); st.cbDraft = null;
      set({ screen: 'coll', msg: '' });
      offerUndo(`Deleted the ${bk.data.name} bucket.`, async () => { await store.put('collection_buckets', bk.data, { id: bk.id }); st.cBuckets = [...buckets(), bk]; });
      return true;
    }
    case 'cTagOpen': st.cTagOpen = st.cTagOpen === d.id ? null : d.id; render(); return true;
    case 'cTagRename': {
      const t = tags().find((x) => x.id === d.id);
      const typed = typeof document === 'undefined' ? st.cTagRename : document.getElementById('cTagRename')?.value;
      const { name, error } = c.cleanTag(typed, tags().filter((x) => x.id !== d.id), contacts());
      if (error) { toast(error); return true; }
      st.cTags = await saveRec('collection_tags', tags(), t.id, { ...t.data, name, contactId: undefined });
      st.cTagOpen = null; toast(`Renamed: ${name}. It changed everywhere.`); render(); return true;
    }
    case 'cTagDelete': {
      const t = tags().find((x) => x.id === d.id), n = c.tagName(t, contacts());
      if (!t || !confirm(`Delete the ${n} tag? It comes off everything that has it.`)) return true;
      const out = c.dropTag(items(), buckets(), tags(), d.id);
      for (const x of out.items) st.cItems = await saveRec('collection', items(), x.id, x.data);
      for (const x of out.buckets) st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, x.data);
      await store.remove(t.id); st.cTags = tags().filter((x) => x.id !== d.id); st.cTagOpen = null;
      if (out.empty.length) {
        st.cBucketId = out.empty[0]; const bk = bucket();
        st.cbDraft = store.startFrom({ id: bk.id, ...structuredClone(bk.data) }, bk.id);
        set({ screen: 'collBucketEdit', msg: `${bk.data.name} has no tags now. Pick one for it.` }); return true;
      }
      toast(`Deleted the ${n} tag.`); render(); return true;
    }
  }
  return false;
}
// Merge into another tag: the dropdown on the Tags page (app.js sends its 'change' here).
export async function collMergePicked(from, into) {
  if (!into) return;
  if (!canEdit()) { toast(VIEW_ONLY); return render(); }
  const a = c.tagName(tags().find((x) => x.id === from), contacts()), b = c.tagName(tags().find((x) => x.id === into), contacts());
  if (!confirm(`Merge ${a} into ${b}? Everything tagged ${a} is tagged ${b} instead.`)) return render();
  const m = c.mergeTag(tags(), buckets(), from, into);
  st.cTags = await saveRec('collection_tags', tags(), from, m.tag);
  for (const x of m.buckets) st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, x.data);
  st.cTagOpen = null; toast(`Merged ${a} into ${b}.`); render();
}

export const section = {
  load: loadCollection,
  screens: {
    coll: { tab: 'more', refresh: FOLLOW.coll, draw: () => withMenu('My Collection', 'box', collHtml(), 'own') },
    collBucket: { tab: 'more', refresh: FOLLOW.collBucket, draw: () => withMenu(bucket()?.data.name || 'Bucket', 'box', bucketHtml(), 'coll') },
    collItem: { tab: 'more', draw: () => withMenu(st.cDraft?.id ? 'Change' : 'Add something', 'box', itemHtml(), st.cDraft?.back || 'coll') },
    collPhotos: { tab: 'more', draw: () => withMenu(items().find((x) => x.id === st.cPhotoId)?.data.name || 'Photos', 'camera', photosHtml(), st.cPhotoBack || 'coll') },
    collBucketEdit: { tab: 'more', draw: () => withMenu(st.cbDraft?.id ? 'Change bucket' : 'New bucket', 'box', bucketEditHtml(), st.cbDraft?.id ? 'collBucket' : 'coll') },
    collTags: { tab: 'more', draw: () => withMenu('Tags', 'tag', tagsHtml(), 'coll') },
    collPrint: { tab: 'more', draw: () => withMenu('Print ' + (bucket()?.data.name || ''), 'print', printHtml(), 'collBucket') },
    collWish: { tab: 'more', draw: () => withMenu('Wish list', 'list', wishHtml(), 'coll') },
    collScan: { tab: 'more', refresh: FOLLOW.collScan, draw: () => withMenu('Scan', 'camera', scanHtml(), 'coll') },
    collImport: { tab: 'more', draw: () => withMenu('Add many at once', 'list', importHtml(), 'coll') },
    collSnap: { tab: 'more', draw: () => withMenu('Add photos', 'camera', snapHtml(), snapBack()[0]) },
    collGL: { tab: 'more', draw: () => withMenu(GL_TITLE[st.cGL] || 'Gifts given', st.cGL === 'lent' ? 'list' : 'gift', cvGivenLentPage(st.cGL, c.givenLentGroups(items(), buckets(), tags(), st.cGL, glName), (r) => row(r, 'collGL')), 'coll') },
    collGift: { tab: 'more', draw: () => withMenu(askTitle(st.cGiftFor), 'gift', giftPickHtml(), st.cGiftFor?.back || 'more') },
    collCovers: { tab: 'more', draw: () => withMenu('Find covers', 'camera', cvCoversHtml(st.cCov, items().filter(cvNeedsCover)), 'coll') },
  },
  act: collAction,
  edits: ['cImport', 'cImportAdd', 'cCovers', 'cCoversGo', 'cSnapOpen', 'cSnap', 'cCopy', 'cBought', 'cScanAdd', 'cScanKeep', 'cGift', 'cGiftPick', 'cLendNew', 'cLookNow', 'cNew', 'cPhoto', 'cSave', 'cDelete', 'cBucketNew', 'cBucketEdit', 'cbSave', 'cbDelete', 'cbMove', 'cTagNew', 'cTagAdd', 'cTagContact', 'cTagRename', 'cTagDelete'],
};
