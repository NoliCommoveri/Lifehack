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
import * as photos from '../core/photos.js';
import { usd2 } from '../core/money.js';
import { icon } from '../icons.js';
import { canEdit, esc, offerUndo, render, set, st, toast, today, VIEW_ONLY, withMenu } from './ui.js';
import { longDate } from '../core/dates.js';
import { addFile, sendFilesNow } from './files.js';
import { API_URL } from '../config.js';

export async function loadCollection() {
  st.cItems = await store.all('collection');
  st.cTags = await store.all('collection_tags');
  st.cBuckets = await store.all('collection_buckets');
}
const items = () => st.cItems || [];
const tags = () => st.cTags || [];
const buckets = () => st.cBuckets || [];
const contacts = () => st.contacts || [];
const tagLabel = (id) => c.tagName(tags().find((t) => t.id === c.tagRoot(tags(), id)), contacts());
const day = (iso) => { const [y, m, d] = String(iso || '').split('-'); return y ? `${m}/${d}/${y}` : ''; };
const bucket = () => buckets().find((b) => b.id === st.cBucketId) || null;
const saveRec = async (table, list, id, data) => {
  const rid = await store.put(table, data, id ? { id } : {});
  return [...list.filter((r) => r.id !== rid), { id: rid, table, data }];
};

// The starting tags and the Book Nooks bucket (Jen, Nov 30), once, the first time My Collection
// opens on a phone that can make changes. Fixed ids, so two phones starting at once agree.
async function start() {
  if (!canEdit() || st.settings?.collectionStarted || tags().length || buckets().length || items().length) return;
  for (const t of c.STARTING_TAGS) st.cTags = await saveRec('collection_tags', tags(), t.id, t.data);
  for (const b of c.STARTING_BUCKETS) st.cBuckets = await saveRec('collection_buckets', buckets(), b.id, b.data);
  if (st.settings) { st.settings.collectionStarted = true; await store.saveSettings(st.settings); }
  render();
}

// ---------- the screens ----------
// One row: its picture, name, tags, Bought · Purchased from, Done or Not done yet for kits, See photos.
function row(r, back) {
  const d = r.data, kit = c.isKit(r, buckets(), tags()), has = d.photos?.finished || d.photos?.box;
  const tl = c.itemTagIds(r, tags()).map((id) => `<span class="ctag">${esc(tagLabel(id))}</span>`).join('');
  return `<div class="citem"><button class="open" data-act="cOpen" data-id="${esc(r.id)}" data-back="${back}">${d.preview ? `<img class="cpic" src="${esc(d.preview)}" alt="">` : `<span class="cpic">${icon('box', 28)}</span>`}
    <span class="what"><span class="name">${esc(d.name)}</span>${tl ? `<span class="ctags">${tl}${kit ? `<span class="ctag ${d.done ? '' : 'todo'}">${d.done ? 'Done' : 'Not done yet'}</span>` : ''}</span>` : ''}
      <span class="muted small">Bought ${esc(day(d.bought))}${d.from ? ` · ${esc(d.from)}` : ''}</span></span></button>
    ${has ? `<button class="btn2" data-act="cPhotos" data-id="${esc(r.id)}" data-back="${back}">${icon('camera', 20)} See photos</button>` : ''}</div>`;
}
export function foundHtml() {
  const q = (st.cSearch || '').trim();
  if (!q) return '';
  const list = c.searchItems(items(), q, { tags: tags(), contacts: contacts() });
  return `<section class="card"><p class="label">${list.length ? `${list.length} in your collection` : 'Search'}</p>${list.map((r) => row(r, 'coll')).join('')}
    ${list.length ? '' : '<p style="margin:0 0 0.6rem"><strong>Not in your collection yet.</strong></p>'}${canEdit() ? `<button class="btn2" data-act="cNew" data-name="${esc(q)}" style="width:100%">${icon('plus', 20)} Add ${list.length ? 'another' : 'it'}</button>` : ''}</section>`;
}
export function collHtml() {
  start().catch(() => {});
  const tiles = c.sortBuckets(buckets()).map((b) => {
    const n = c.bucketItems(items(), b, tags(), { notDone: false }).length, todo = b.data.kind === 'kit' ? c.bucketItems(items(), b, tags(), { notDone: true }).length : 0;
    return `<button class="tile ${esc(b.data.color)}" data-act="cBucket" data-id="${esc(b.id)}">${icon(b.data.kind === 'kit' ? 'box' : 'tag', 28)}<span class="tt">${esc(b.data.name)}</span><span class="small">${n}${todo ? ` · ${todo} not done` : ''}</span></button>`;
  }).join('');
  const n = items().length;
  return `<main class="screen">
    <div class="searchrow"><input id="cSearch" class="input" type="search" placeholder="Type a name" aria-label="Type a name" autocomplete="off" value="${esc(st.cSearch || '')}"></div>
    <div id="cFound">${foundHtml()}</div>
    <div class="tiles ctiles">${tiles}${canEdit() ? `<button class="tile" style="background:var(--surface);border:2px dashed var(--line-strong)" data-act="cBucketNew">${icon('plus', 28)}<span class="tt">New bucket</span></button>` : ''}</div>
    ${canEdit() ? `<button class="btn main" data-act="cNew">${icon('plus', 24)} Add something</button>
    <button class="btn2" data-act="cGoTags">${icon('tag', 20)} Tags</button>` : ''}
    <p class="muted small" style="margin:0">${n} thing${n === 1 ? '' : 's'} in your collection. It's saved on your phone, so searching works in the store with no signal.</p>
  </main>`;
}
// What a bucket shows now: Not done yet (Kit buckets) and its own search box.
function bucketView(b) {
  const notDone = b.data.kind === 'kit' && (!!st.cNotDone || b.data.notDoneOnly);
  const all = c.bucketItems(items(), b, tags(), { notDone: false }), shown = c.bucketItems(items(), b, tags(), { notDone });
  const q = (st.cbSearch || '').trim();
  return { notDone, all, q, list: q ? c.searchItems(shown, q, { tags: tags(), contacts: contacts() }) : shown };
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
    <div class="row">${canEdit() ? '<button class="btn2" data-act="cBucketEdit">Change bucket</button>' : ''}<button class="btn2" data-act="go" data-to="collPrint">${icon('print', 20)} Print this bucket</button></div>
  </main>`;
}
const bucketListHtml = (v) => (v.list.length ? v.list.map((r) => row(r, 'collBucket')).join('') : `<p class="muted" style="margin:0">${v.q ? 'Nothing in this bucket matches.' : v.notDone && v.all.length ? 'Every one is done.' : 'Nothing here yet.'}</p>`);
export const bucketListNow = () => { const b = bucket(); return b ? bucketListHtml(bucketView(b)) : ''; };

// Add or change an item.
export function itemHtml() {
  const d = st.cDraft;
  if (!d) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const kit = c.isKit({ data: d }, buckets(), tags()), live = c.liveTags(tags()), stores = c.pastStores(items()).filter((s) => s !== d.from).slice(0, 5);
  const photo = (k, label) => { const f = d.photos[k], url = st.cPics?.[f?.id]; return `<button class="cphoto" data-act="cPhoto" data-k="${k}">${f ? `${url || d.preview ? `<img src="${esc(url || d.preview)}" alt="">` : icon('camera', 30)}${esc(label)} · Change` : `${icon('camera', 30)}${esc(label)}<span class="muted small" style="font-weight:400">Camera or gallery</span>`}</button>`; };
  const dup = st.cDup;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-itf="name" value="${esc(d.name)}" placeholder="For example Raptor Roar" autocomplete="off" maxlength="${c.MAX_NAME}"></label>
    <div class="cphotos">${photo('finished', 'Finished photo')}${photo('box', 'In the box photo')}</div>
    <label class="stack"><span class="label">Bought</span><input class="input" type="date" data-itf="bought" value="${esc(d.bought)}" max="${esc(today())}"></label>
    <label class="stack"><span class="label">Purchased from (optional)</span><input class="input" data-itf="from" value="${esc(d.from)}" placeholder="For example Hobby Lobby" autocomplete="off" maxlength="60"></label>
    ${stores.length ? `<div class="chips">${stores.map((s) => `<button class="chip" data-act="cFrom" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
    <section class="card stack"><p class="label" style="margin:0">Tags</p><div class="chips">${live.map((t) => `<button class="chip" data-act="cTagPick" data-id="${esc(t.id)}" aria-pressed="${d.tags.some((x) => c.tagRoot(tags(), x) === t.id)}">${esc(c.tagName(t, contacts()))}</button>`).join('')}</div>
      ${newTagHtml('item')}</section>
    ${kit ? `<section class="card stack"><p class="label" style="margin:0">Done?</p><div class="chips"><button class="chip" data-act="cDone" data-v="" aria-pressed="${!d.done}">Not done yet</button><button class="chip" data-act="cDone" data-v="1" aria-pressed="${!!d.done}">Done</button></div>
      ${d.done ? `<label class="stack"><span class="label">The day she finished</span><input class="input" type="date" data-itf="done" value="${esc(d.done)}" max="${esc(today())}"></label>` : ''}</section>` : ''}
    <button class="foldrow" data-act="cMore" aria-expanded="${!!st.cMore}"><span><strong>More</strong> <span class="muted small">For, Price, Note</span></span><span class="chev ${st.cMore ? 'up' : ''}">${icon('chevron')}</span></button>
    ${st.cMore ? `<section class="card stack"><p class="label" style="margin:0">For (optional)</p><div class="chips"><button class="chip" data-act="cFor" data-v="" aria-pressed="${!d.forWho}">No one</button>${live.filter((t) => t.data.kind === 'person').map((t) => `<button class="chip" data-act="cFor" data-v="${esc(t.id)}" aria-pressed="${d.forWho === t.id}">${esc(c.tagName(t, contacts()))}</button>`).join('')}</div>
      <label class="stack"><span class="label">Price (optional)</span><input class="input" data-itf="price" inputmode="decimal" value="${esc(d.price ?? '')}" placeholder="For example 24.99"></label>
      <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-itf="note" rows="2" maxlength="500">${esc(d.note)}</textarea></label></section>` : ''}
    ${dup ? `<section class="card note stack"><strong>${esc(dup.name)} is already in your collection (bought ${esc(day(dup.bought))}). Add another anyway?</strong>
      <div class="row"><button class="btn" data-act="cSave" data-anyway="1">Add another</button><button class="btn2" data-act="cPhotos" data-id="${esc(dup.id)}" data-back="collItem">See photos</button></div></section>` : ''}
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
  const sug = c.contactSuggestions(contacts(), tags(), st.cTagText || '');
  return sug.length ? `<span class="muted small">From your contacts:</span><div class="chips" style="margin-top:0.3rem">${sug.map((x) => `<button class="chip" data-act="cTagContact" data-id="${esc(x.id)}" data-w="${esc(st.cTagNew || '')}">${icon('phone', 18)} ${esc(x.name)}</button>`).join('')}</div>` : '';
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
  render();
}
// A bucket: its name, Plain or Kit, its tags, its color, its place on the page.
export function bucketEditHtml() {
  const d = st.cbDraft;
  if (!d) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const live = c.liveTags(tags());
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-bkf="name" value="${esc(d.name)}" placeholder="For example Book Nooks" autocomplete="off" maxlength="30"></label>
    <section class="card stack"><p class="label" style="margin:0">What kind of bucket?</p><div class="chips"><button class="chip" data-act="cbKind" data-v="plain" aria-pressed="${d.kind !== 'kit'}">Plain</button><button class="chip" data-act="cbKind" data-v="kit" aria-pressed="${d.kind === 'kit'}">Kit</button></div>
      <span class="muted small">${d.kind === 'kit' ? 'Kits have Done, a finished photo and an in the box photo.' : 'Anything with its tags shows here.'}</span>
      ${d.kind === 'kit' ? `<label class="row check"><input type="checkbox" data-act="cbNotDone" ${d.notDoneOnly ? 'checked' : ''}> <span>Show only the ones not done yet</span></label>` : ''}</section>
    <section class="card stack"><p class="label" style="margin:0">Shows everything tagged</p><div class="chips">${live.map((t) => `<button class="chip" data-act="cbTag" data-id="${esc(t.id)}" aria-pressed="${d.tags.includes(t.id)}">${esc(c.tagName(t, contacts()))}</button>`).join('')}</div>${newTagHtml('bucket')}</section>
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
    <section class="card">${live.map((x) => `<button class="evrow" data-act="cTagOpen" data-id="${esc(x.id)}"><span class="what">${esc(c.tagName(x, contacts()))}<div class="muted small" style="font-weight:400">${count(x.id)} thing${count(x.id) === 1 ? '' : 's'}${x.data.contactId ? ' · from your contacts' : ''}</div></span><span class="chev">${icon('chevron')}</span></button>
      ${st.cTagOpen === x.id && canEdit() ? `<div class="stack" style="padding:0 0 0.8rem">
        ${x.data.contactId && contacts().some((k) => k.id === x.data.contactId) ? '<span class="muted small">Its name is the contact’s name. Change it in Contacts.</span>' : `<div class="row" style="flex-wrap:nowrap"><input id="cTagRename" class="input" maxlength="30" value="${esc(x.data.name)}" aria-label="New name"><button class="btn" style="flex:0" data-act="cTagRename" data-id="${esc(x.id)}">Rename</button></div>`}
        <label class="stack"><span class="label">Merge into another tag</span><select class="input" id="cTagMerge" data-id="${esc(x.id)}"><option value="">Pick a tag</option>${live.filter((y) => y.id !== x.id).map((y) => `<option value="${esc(y.id)}">${esc(c.tagName(y, contacts()))}</option>`).join('')}</select></label>
        <button class="btn2" data-act="cTagDelete" data-id="${esc(x.id)}">Delete tag</button></div>` : ''}`).join('') || '<p class="muted" style="margin:0">No tags yet.</p>'}</section>
    ${newTagHtml('tags')}
    <button class="btn2" data-act="go" data-to="coll">Back</button></main>`;
}
// Print this bucket (Jen, Nov 30): what she's looking at, for paper or a PDF.
export function printHtml() {
  const b = bucket();
  if (!b) return '<main class="screen"><button class="btn2" data-act="go" data-to="coll">Back</button></main>';
  const v = bucketView(b);
  const head = [b.data.name, v.notDone ? 'Not done yet' : '', v.q ? `“${v.q}”` : '', v.list.length === v.all.length ? `${v.all.length} thing${v.all.length === 1 ? '' : 's'}` : `${v.list.length} of ${v.all.length}`].filter(Boolean).join(' · ');
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to keep or send.</p></div>
    <section class="card stack cprint"><h2 style="margin:0">${esc(head)}</h2><div class="muted">Printed ${esc(longDate(today()))}</div>
      ${v.list.map(printRow).join('') || '<p class="muted">Nothing to print.</p>'}
      <p class="small muted" style="margin:0">From Lifehack.</p></section>
    <button class="btn2 noprint" data-act="go" data-to="collBucket">Back</button></main>`;
}
function printRow(r) {
  const d = r.data, kit = c.isKit(r, buckets(), tags()), line = (k, v) => (v ? `<div><strong>${k}:</strong> ${esc(v)}</div>` : '');
  return `<div class="pitem">${d.preview ? `<img class="cpic" src="${esc(d.preview)}" alt="">` : `<span class="cpic">${icon('box', 32)}</span>`}<div class="lines"><strong style="font-size:var(--text)">${esc(d.name)}</strong>
    ${line('Tags', c.itemTagIds(r, tags()).map(tagLabel).join(', '))}${line('Bought', day(d.bought))}${line('Purchased from', d.from)}${kit ? line('Done', d.done ? day(d.done) : 'Not done yet') : ''}
    ${line('For', d.forWho ? tagLabel(d.forWho) : '')}${line('Price', d.price != null && d.price !== '' ? usd2(Number(d.price)) : '')}${line('Author', d.author)}${line('Note', d.note)}</div></div>`;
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
const keepItem = () => { if (typeof document === 'undefined') return; for (const el of document.querySelectorAll('[data-itf]')) st.cDraft[el.dataset.itf] = el.value; };
const keepBucket = () => { if (typeof document === 'undefined') return; for (const el of document.querySelectorAll('[data-bkf]')) st.cbDraft[el.dataset.bkf] = el.value; };
const keepAny = () => { if (st.screen === 'collItem' && st.cDraft) keepItem(); if (st.screen === 'collBucketEdit' && st.cbDraft) keepBucket(); };
async function addTag(name, contactId) {
  const r = contactId ? { name } : c.cleanTag(name, tags(), contacts());
  if (r.error) { toast(r.error); return null; }
  const data = { name: r.name, kind: contactId ? 'person' : 'plain', ...(contactId ? { contactId } : {}) };
  const id = await store.put('collection_tags', data);
  st.cTags = [...tags(), { id, table: 'collection_tags', data }];
  st.cTagText = ''; st.cTagNew = null;
  return id;
}
// Files added to a draft and not saved: removed when she cancels.
async function dropUnsaved(d) {
  const saved = new Set(photos.filesOf('collection', items().find((r) => r.id === d.id)?.data));
  for (const f of d.added || []) if (!saved.has(f)) await store.removeFile(f).catch(() => {});
}
export async function collAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'cBucket': st.cBucketId = d.id; st.cbSearch = ''; st.cNotDone = false; set({ screen: 'collBucket', msg: '' }); return true;
    case 'cEverything': st.cSearch = st.cbSearch || ''; set({ screen: 'coll', msg: '' }); return true;
    case 'cNotDone': st.cNotDone = !!d.v; render(); return true;
    case 'cGoTags': st.cTagOpen = null; st.cTagNew = null; set({ screen: 'collTags', msg: '' }); return true;
    case 'cNew': {
      const bk = d.bucket ? buckets().find((x) => x.id === d.bucket) : null;
      st.cDraft = { ...c.emptyItem(today(), bk ? bk.data.tags : []), id: null, name: d.name || '', back: bk ? 'collBucket' : 'coll', added: [] };
      st.cDup = null; st.cMore = false; st.cTagNew = null; set({ screen: 'collItem', msg: '' }); return true;
    }
    case 'cOpen': {
      const r = items().find((x) => x.id === d.id);
      if (!r) return true;
      st.cDraft = { ...structuredClone(r.data), id: r.id, price: r.data.price ?? '', back: d.back || 'coll', added: [] };
      st.cDup = null; st.cMore = !!(r.data.forWho || r.data.price != null || r.data.note); st.cTagNew = null;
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
      const f = await addFile('photo');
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
      const dup = c.alreadyHave(items(), data, x.id)[0];
      if (dup && !d.anyway && !x.id) { st.cDup = { id: dup.item.id, name: dup.item.data.name, bought: dup.item.data.bought }; set({ msg: '' }); return true; }
      const was = x.id ? items().find((r) => r.id === x.id) : null;
      st.cItems = await saveRec('collection', items(), x.id, data);
      const id = x.id || st.cItems[st.cItems.length - 1].id;
      // A photo the item no longer uses (replaced) is removed.
      if (was) for (const f of photos.droppedFiles('collection', was.data, data)) await store.removeFile(f).catch(() => {});
      st.cDup = null; st.cDraft = null;
      set({ screen: x.back || 'coll', msg: '' });
      offerUndo(`Saved ${data.name}.`, async () => {
        if (was) { await store.put('collection', was.data, { id }); st.cItems = items().map((r) => (r.id === id ? was : r)); }
        else { await store.remove(id); st.cItems = items().filter((r) => r.id !== id); }
      });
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
    case 'cBucketEdit': { const bk = bucket(); if (!bk) return true; st.cbDraft = { id: bk.id, ...structuredClone(bk.data) }; st.cTagNew = null; set({ screen: 'collBucketEdit', msg: '' }); return true; }
    case 'cbKind': keepBucket(); st.cbDraft.kind = d.v; render(); return true;
    case 'cbNotDone': keepBucket(); st.cbDraft.notDoneOnly = !st.cbDraft.notDoneOnly; render(); return true;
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
      st.cBuckets = await saveRec('collection_buckets', buckets(), x.id, data);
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
        st.cbDraft = { id: bk.id, ...structuredClone(bk.data) };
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
    coll: { tab: 'more', draw: () => withMenu('My Collection', 'box', collHtml(), 'more') },
    collBucket: { tab: 'more', draw: () => withMenu(bucket()?.data.name || 'Bucket', 'box', bucketHtml(), 'coll') },
    collItem: { tab: 'more', draw: () => withMenu(st.cDraft?.id ? 'Change' : 'Add something', 'box', itemHtml(), st.cDraft?.back || 'coll') },
    collPhotos: { tab: 'more', draw: () => withMenu(items().find((x) => x.id === st.cPhotoId)?.data.name || 'Photos', 'camera', photosHtml(), st.cPhotoBack || 'coll') },
    collBucketEdit: { tab: 'more', draw: () => withMenu(st.cbDraft?.id ? 'Change bucket' : 'New bucket', 'box', bucketEditHtml(), st.cbDraft?.id ? 'collBucket' : 'coll') },
    collTags: { tab: 'more', draw: () => withMenu('Tags', 'tag', tagsHtml(), 'coll') },
    collPrint: { tab: 'more', draw: () => withMenu('Print ' + (bucket()?.data.name || ''), 'print', printHtml(), 'collBucket') },
  },
  act: collAction,
  edits: ['cNew', 'cPhoto', 'cSave', 'cDelete', 'cBucketNew', 'cBucketEdit', 'cbSave', 'cbDelete', 'cbMove', 'cTagNew', 'cTagAdd', 'cTagContact', 'cTagRename', 'cTagDelete'],
};
