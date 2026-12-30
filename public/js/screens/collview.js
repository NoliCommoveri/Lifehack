// My Collection's Books, Movies and Games (Jen, Dec 2): the pieces of the item form, the list row
// and the print page that depend on an item's type, its Lent to, Add many at once, and Scan's
// "Is it one you already have?". Shared by the app (screens/collection.js) and the prototype
// (built in by prototype/build.mjs), so the two always show the same thing.
// Only the title is needed. Her form shows each type's few basics; everything else is under a
// folded More details that Claude's list or the book lookup fill in.
import * as ccol from '../core/collection.js';
import { icon } from '../icons.js';

const escV = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const fieldV = (label, key, value, extra = '') => `<label class="stack"><span class="label">${escV(label)}</span><input class="input" data-itf="${key}" value="${escV(value ?? '')}" autocomplete="off"${extra}></label>`;
const chipsV = (act, list, now) => `<div class="chips">${list.map((v) => `<button class="chip" data-act="${act}" data-v="${escV(v)}" aria-pressed="${now === v}">${escV(v)}</button>`).join('')}</div>`;

// What is it? Book, Movie, Game, Toy (Jen, Dec 4) or Something else.
export function cvTypeHtml(d) {
  const t = ccol.itemType(d);
  return `<section class="card stack"><p class="label" style="margin:0">What is it?</p><div class="chips">${ccol.ITEM_TYPES.map(([v, w]) => `<button class="chip" data-act="cType" data-v="${v}" aria-pressed="${t === v}">${escV(w)}</button>`).join('')}</div></section>`;
}
// The name box's label and example for her item's type.
export const cvNameLabel = (d) => (ccol.itemType(d) ? ccol.TYPE_WORDS[ccol.itemType(d)].name : 'Name');
export const cvNameExample = (d) => (ccol.itemType(d) ? ccol.TYPE_WORDS[ccol.itemType(d)].example : 'For example Raptor Roar');
// The photo boxes: a book or movie has a cover, a game a box photo; everything else keeps both.
export const cvPhotoSlots = (d) => (ccol.itemType(d) === 'toy' ? [['box', 'Photo'], ...(d.photos?.finished ? [['finished', 'Finished photo']] : [])] : ccol.itemType(d) ? [['box', ccol.TYPE_WORDS[ccol.itemType(d)].photo]] : [['finished', 'Finished photo'], ['box', 'In the box photo']]);

// Category (Genre for movies): typed, with every one she's used before to tap, A to Z (Jen, Dec 13).
function categoryV(d, past) {
  const w = ccol.TYPE_WORDS[ccol.itemType(d)];
  const have = String(d.category || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const sug = past;
  return `<label class="stack"><span class="label">${w.category} (optional)</span><input class="input" data-itf="category" value="${escV(d.category)}" placeholder="${ccol.itemType(d) === 'movie' ? 'For example Comedy' : 'For example Mystery'}" autocomplete="off"></label>
    ${sug.length ? `<div class="chips">${sug.map((k) => `<button class="chip" data-act="cCat" data-v="${escV(k)}" aria-pressed="${have.includes(k.toLowerCase())}">${escV(k)}</button>`).join('')}</div>` : ''}`;
}
// Each type's basics, under the name. `past`: her categories for this type (pastCategories).
export function cvBasicsHtml(d, past = []) {
  const t = ccol.itemType(d);
  if (t === 'book') return `${fieldV('Author (optional)', 'author', d.author, ' placeholder="For example R. J. Palacio"')}<section class="card stack"><p class="label" style="margin:0">Format (optional)</p>${chipsV('cFormat', ccol.BOOK_FORMATS, d.format)}</section>${categoryV(d, past)}`;
  if (t === 'movie') return `<section class="card stack"><p class="label" style="margin:0">Format (optional)</p>${chipsV('cFormat', ccol.FORMATS, d.format)}
    <p class="label" style="margin:0">Animated or live action? (optional)</p><div class="chips"><button class="chip" data-act="cAnim" data-v="yes" aria-pressed="${d.animated === true}">Animated</button><button class="chip" data-act="cAnim" data-v="no" aria-pressed="${d.animated === false}">Live action</button></div></section>${categoryV(d, past)}`;
  if (t === 'game') return `<section class="card stack"><p class="label" style="margin:0">What kind of game? (optional)</p>${chipsV('cGameKind', ccol.GAME_KINDS, d.gameKind)}
    ${d.gameKind === 'Video game' ? `<p class="label" style="margin:0">Which console? (optional)</p>${chipsV('cFormat', [...new Set([...ccol.CONSOLES, ...(d.format ? [d.format] : [])])], d.format)}` : ''}</section>
    ${fieldV('Players (optional)', 'players', d.players, ' placeholder="For example 2 to 6" maxlength="12"')}`;
  return '';
}
// More details, folded: what she probably won't know (Jen, Dec 2). The strip lists what's filled in.
export function cvMoreHtml(d, open) {
  const t = ccol.itemType(d);
  if (!t) return '';
  if (t === 'toy') return cvToyMoreHtml(d, open);
  const w = ccol.TYPE_WORDS[t];
  const filled = [[w.maker, t !== 'book' && d.author], [w.series, d.series], [w.company, d.publisher], ['Year', d.year], [w.length.replace(/ \(minutes\)/, ''), t === 'book' ? d.pages : d.minutes], ['Rating', d.rating], ['Ages', d.ages], [w.code, t === 'book' ? d.isbn : d.barcode], ['Summary', d.summary]].filter(([, v]) => v).map(([k]) => k);
  const strip = `<button class="foldrow" data-act="cDetails" aria-expanded="${!!open}"><span><strong>More details</strong> <span class="muted small">${filled.length ? escV(filled.join(', ')) : 'All optional'}</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>`;
  if (!open) return strip;
  const num = ' inputmode="numeric"';
  const series = w.volume ? `<div class="row" style="flex-wrap:nowrap"><div style="flex:3">${fieldV(w.series, 'series', d.series)}</div><div style="flex:1">${fieldV(w.volume, 'volume', d.volume, ' maxlength="10"')}</div></div>` : fieldV(w.series, 'series', d.series, ' placeholder="The game it adds to"');
  const code = t === 'book' ? fieldV('ISBN', 'isbn', d.isbn, num) : fieldV('Barcode', 'barcode', d.barcode, num);
  return `${strip}<section class="card stack">
    ${t !== 'book' ? fieldV(w.maker, 'author', d.author) : ''}${series}
    ${fieldV(w.company, 'publisher', d.publisher)}
    <div class="row" style="flex-wrap:nowrap;align-items:flex-end"><div style="flex:1">${fieldV(t === 'book' ? 'Published' : 'Year', 'year', d.year, num + ' placeholder="For example 1987"')}</div><div style="flex:1">${fieldV(w.length, t === 'book' ? 'pages' : 'minutes', t === 'book' ? d.pages : d.minutes, num)}</div></div>
    ${t === 'movie' ? `<p class="label" style="margin:0">Rating</p>${chipsV('cRating', ccol.RATINGS, d.rating)}` : ''}
    ${t === 'game' ? fieldV('Ages', 'ages', d.ages, ' placeholder="For example 8+" maxlength="8"') : ''}
    ${code}
    <label class="stack"><span class="label">Summary</span><textarea class="input" data-itf="summary" rows="3" maxlength="1500">${escV(d.summary)}</textarea></label></section>`;
}

// A toy's More details (Jen, Dec 4): What kind, Brand, Ages, Needs batteries, Barcode.
function cvToyMoreHtml(d, open) {
  const filled = [['Kind', d.toyKind], ['Brand', d.publisher], ['Ages', d.ages], ['Needs batteries', d.batteries], ['Barcode', d.barcode]].filter(([, v]) => v).map(([k]) => k);
  const strip = `<button class="foldrow" data-act="cDetails" aria-expanded="${!!open}"><span><strong>More details</strong> <span class="muted small">${filled.length ? escV(filled.join(', ')) : 'All optional'}</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>`;
  if (!open) return strip;
  return `${strip}<section class="card stack">
    <p class="label" style="margin:0">What kind of toy?</p>${chipsV('cToyKind', ccol.TOY_KINDS, d.toyKind)}
    ${fieldV('Brand', 'publisher', d.publisher, ' placeholder="For example LEGO" maxlength="80"')}
    <div class="row" style="flex-wrap:nowrap;align-items:flex-end"><div style="flex:1">${fieldV('Ages', 'ages', d.ages, ' placeholder="For example 3+" maxlength="8"')}</div><div style="flex:1">${fieldV('Needs batteries', 'batteries', d.batteries, ' placeholder="For example AA ×3" maxlength="20"')}</div></div>
    ${fieldV('Barcode', 'barcode', d.barcode, ' inputmode="numeric"')}</section>`;
}

// Show in (Jen, Dec 4): her buckets, so a new thing lands in the right one with a tap. On when
// the bucket shows it now.
export function cvShowInHtml(d, buckets, tags) {
  if (!buckets.length) return '';
  const it = { data: { ...d, wish: false } };
  return `<section class="card stack"><p class="label" style="margin:0">Show in</p><div class="chips">${ccol.sortBuckets(buckets).map((b) => `<button class="chip" data-act="cShowIn" data-id="${escV(b.id)}" aria-pressed="${ccol.inBucket(it, b, tags)}">${escV(b.data.name)}</button>`).join('')}</div>
    <span class="muted small">Tap a bucket to put it there. It can be in more than one.</span></section>`;
}

// Lent to (all three types, and anything else): who has it and since when. `people`: her person
// tags [{ id, name }]. Not on a Wish list item or one she gave away.
// whoHtml: cvWhoHtml('lent', …), Lent to with everyone in People.
export function cvLentHtml(d, whoHtml, todayIso) {
  if (d.wish || d.given) return '';
  const l = d.lent;
  return `<section class="card stack"><p class="label" style="margin:0">Lent to someone?</p><div class="chips"><button class="chip" data-act="cLent" data-v="" aria-pressed="${!l}">Not lent</button><button class="chip" data-act="cLent" data-v="1" aria-pressed="${!!l}">Lent</button></div>
    ${l ? `${whoHtml}
    <label class="stack"><span class="label">The day you lent it</span><input class="input" type="date" data-itf="lentOn" value="${escV(l.on)}" max="${escV(todayIso)}"></label>
    <span class="muted small">When you get it back, tap Not lent.</span>` : ''}</section>`;
}
// "Lent to Cousin Beth 12/02" (the year only when it isn't this year).
export function cvLentText(l, nameOf, year) {
  const [y, m, dd] = String(l.on || '').split('-');
  return `Lent${l.to ? ` to ${nameOf(l.to)}` : ''}${y ? ` ${m}/${dd}${y === year ? '' : '/' + y}` : ''}`;
}
// The picture an item without a photo shows: a book, a film, dice, or a box.
export const cvIconName = (d) => ({ book: 'book', movie: 'film', game: 'dice', toy: 'toy' })[ccol.itemType(d)] || 'box';
// A bucket's tile icon.
export const cvBucketIcon = (kind) => ({ kit: 'box', book: 'book', movie: 'film', game: 'dice', toy: 'toy' })[kind] || 'tag';
// What kind of bucket? Plain, Kit, Books, Movies, Games or Toys, and what each one shows.
export function cvBucketKindHtml(d) {
  const words = { plain: 'Anything with its tags shows here.', kit: 'Kits have Done, a finished photo and an in the box photo.', book: 'Every book shows here, and anything with its tags.', movie: 'Every movie shows here, and anything with its tags.', game: 'Every game shows here, and anything with its tags.', toy: 'Every toy shows here, and anything with its tags.' };
  const k = ccol.BUCKET_KINDS.some(([v]) => v === d.kind) ? d.kind : 'plain';
  return `<div class="chips">${ccol.BUCKET_KINDS.map(([v, w]) => `<button class="chip" data-act="cbKind" data-v="${v}" aria-pressed="${k === v}">${escV(w)}</button>`).join('')}</div>
      <span class="muted small">${words[k]}</span>`;
}
// The list row's extras: the type's short line and the Lent tag.
// With copies, the format is left out here: the copies line under it says them all.
export const cvRowLine = (d, copies = []) => { const l = ccol.detailLine(copies.length > 1 ? { ...d, format: '', category: d.gameKind === 'Other' ? '' : d.category } : d); return l ? `<span class="muted small">${escV(l)}</span>` : ''; };
export const cvLentTag = (d, nameOf, year) => (d.lent ? `<span class="ctag todo">${escV(cvLentText(d.lent, nameOf, year))}</span>` : '');
// The print page's lines for a typed item (only what's filled in).
export function cvPrintLines(d) {
  const t = ccol.itemType(d);
  if (!t) return '';
  const w = ccol.TYPE_WORDS[t], line = (k, v) => (v ? `<div><strong>${escV(k)}:</strong> ${escV(v)}</div>` : '');
  if (t === 'toy') return line('Kind', d.toyKind) + line('Brand', d.publisher) + line('Ages', d.ages) + line('Needs batteries', d.batteries) + line('Barcode', d.barcode);
  return line(w.maker, t !== 'book' ? d.author : '') + line(w.series, [d.series, d.volume].filter(Boolean).join(' ')) + line(w.category, d.category) + line(t === 'game' ? 'Console' : 'Format', d.format)
    + line('Animated', d.animated === true ? 'Yes' : d.animated === false ? 'No, live action' : '') + line('Kind', d.gameKind)
    + line('Players', d.players) + line(w.company, d.publisher) + line('Year', d.year) + line(w.length.replace(/ \(minutes\)/, ''), t === 'book' ? (d.pages ? `${d.pages}` : '') : d.minutes ? `${d.minutes} min` : '')
    + line('Rating', d.rating) + line('Ages', d.ages) + line(w.code, t === 'book' ? d.isbn : d.barcode);
}

// ---------- Add many at once (Jen, Dec 2) ----------
// imp: { text, rows: [{ data, have, copy, wish, fill, replace, on }], mode: 'fill' | 'replace', skipped, error, done } · canAdd: this phone can make changes.
export function cvImportHtml(imp, canAdd) {
  const i = imp || {};
  if (!i.rows) {
    return `<main class="screen">
    <p style="margin:0">Paste the list Claude made from the photos of your shelves, or pick the file Claude sent.</p>
    <label class="stack"><span class="label">The list from Claude</span><textarea id="cImportText" class="input" rows="6" placeholder="Paste it here" autocomplete="off">${escV(i.text || '')}</textarea></label>
    ${i.error ? `<p class="bad" role="alert">${escV(i.error)}</p>` : ''}
    <button class="btn main" data-act="cImportCheck">Check the list</button>
    <label class="btn2" style="display:flex;align-items:center;justify-content:center;cursor:pointer">Or pick the file<input id="cImportFile" type="file" style="display:none"></label>
    <p class="muted small" style="margin:0">Nothing is added until you check the list and tap Add.</p>
    <button class="btn2" data-act="go" data-to="coll">Cancel</button></main>`;
  }
  const mode = i.mode === 'replace' ? 'replace' : 'fill';
  const changes = (r) => (r.have ? r[mode] || [] : []);
  const canUpdate = i.rows.some((r) => r.have && (r.fill?.length || r.replace?.length));
  // A row she has with nothing new has no box: there's nothing to add or update (Jen, Dec 2).
  const box = (r) => !r.have || changes(r).length > 0;
  const tag = (r) => {
    if (r.have) return changes(r).length ? `<span class="ctag">You have this · ${mode === 'replace' ? 'changes' : 'adds'} ${escV(ccol.changeWords(r.data, changes(r)))}</span>` : '<span class="ctag given">You have this</span>';
    return r.wish ? '<span class="ctag todo">On your Wish list</span>' : r.copy ? '<span class="ctag">Another copy</span>'
      : r.maybe ? `<span class="ctag todo">Possible match: ${escV([r.maybe.data.name, r.maybe.data.author].filter(Boolean).join(', '))}</span>` : '';
  };
  return `<main class="screen">
    <p style="margin:0"><strong>${i.rows.length} in the list.</strong> ${i.rows.some((r) => r.have) ? 'The ones you already have are marked.' : 'None of them are in your collection yet.'}${i.rows.some((r) => r.copy) ? ' Another copy (like a DVD and a Blu-ray of the same movie) is kept as a copy.' : ''}${i.rows.some((r) => r.wish) ? ' The ones on your Wish list are marked, and Add moves them into your collection, bought today.' : ''}${i.rows.some((r) => r.maybe) ? ' Tick a possible match only if it’s a different one.' : ''}${i.skipped ? ` ${i.skipped} had no title and were left out.` : ''}</p>
    ${canUpdate ? `<section class="card stack"><p class="label" style="margin:0">The ones you already have</p><div class="chips"><button class="chip" data-act="cImportMode" data-v="fill" aria-pressed="${mode === 'fill'}">Fill in what's missing</button><button class="chip" data-act="cImportMode" data-v="replace" aria-pressed="${mode === 'replace'}">Replace with the list's details</button></div>
      <span class="muted small">${mode === 'fill' ? 'Only empty details are filled in. Nothing you typed changes.' : 'Every detail in the list replaces yours. Your notes, names and tags stay.'} Untick any you want left as they are.</span></section>` : ''}
    <div class="row"><button class="btn2" data-act="cImportAll" data-v="1">Tick all</button><button class="btn2" data-act="cImportAll" data-v="">Untick all</button></div>
    <section class="card">${i.rows.map((r, n) => `<label class="row check citem" style="flex-wrap:nowrap">${box(r) ? `<input type="checkbox" data-act="cImportTick" data-n="${n}" ${r.on ? 'checked' : ''}>` : '<span style="width:1.6rem;flex:none"></span>'}<span class="cpic">${icon(cvIconName(r.data), 24)}</span><span class="what" style="min-width:0"><span class="name">${escV(r.data.name)}</span>${ccol.detailLine(r.data) ? `<span class="muted small">${escV(ccol.detailLine(r.data))}</span>` : ''}${tag(r) ? `<span class="ctags">${tag(r)}</span>` : ''}</span></label>`).join('')}</section>
    ${canAdd ? `<button class="btn main" data-act="cImportAdd" ${i.rows.some((r) => r.on) ? '' : 'disabled'}>${cvImportAddWords(i.rows)}</button>` : ''}
    <button class="btn2" data-act="cImportBack">Back to the list</button></main>`;
}

// The Add button's words ("Add 3 and update 551"), and changing just them when she ticks one, so a
// list of 800 isn't redrawn on every tap (Jen, Dec 2: the whole list froze a phone).
export function cvImportAddWords(rows) {
  const add = rows.filter((r) => r.on && !r.have).length, upd = rows.filter((r) => r.on && r.have).length;
  if (add && upd) return `Add ${add} and update ${upd}`;
  return add ? `Add ${add}` : upd ? `Update ${upd}` : 'Tick the ones to add';
}
// Ticking all (or none) ticks only the rows with a box: ones she has with nothing new stay as they are.
export function cvImportAll(imp, on) {
  const mode = imp.mode === 'replace' ? 'replace' : 'fill';
  for (const r of imp.rows) r.on = r.have ? on && (r[mode] || []).length > 0 : on;
}
// Fill in what's missing, or Replace with the list's details: which of hers start ticked follows.
export function cvImportMode(imp, mode) {
  imp.mode = mode === 'replace' ? 'replace' : 'fill';
  for (const r of imp.rows) if (r.have) r.on = ccol.importStartsOn(r, imp.mode);
}
// The Undo bar's words once it's done.
export function cvImportDoneWords(added, updated) {
  const t = (n) => `${n} thing${n === 1 ? '' : 's'}`;
  if (added && updated) return `Added ${t(added)} and updated ${updated} in your collection.`;
  return updated ? `Updated ${t(updated)} in your collection.` : `Added ${t(added)} to your collection.`;
}
export function cvImportTicked(imp) {
  if (typeof document === 'undefined') return false;
  const b = document.querySelector('[data-act="cImportAdd"]');
  if (!b) return false;
  b.textContent = cvImportAddWords(imp.rows); b.disabled = !imp.rows.some((r) => r.on);
  return true;
}
// ---------- Scan: "Is it one you already have?" (Jen, Dec 2) ----------
// When a scan finds nothing: she can find it by name, and the barcode is saved on the one she picks,
// so the next scan finds it. `found`: items matching what she typed.
// Scan when the camera can't open (Jen, Dec 13): what went wrong, in her words, and a button to
// try again. why: 'blocked', 'nocam', 'busy', 'reader' or 'other' (qr.js scanQr). Same on both.
export const CV_SCAN_CAM = {
  blocked: (host) => `Lifehack isn’t allowed to use the camera. To allow it, open Chrome, tap ⋮ at the top right, then Settings, Site settings, Camera, and allow ${host}. If it’s allowed there already, open the phone’s Settings, then Apps, Chrome, Permissions, Camera, and pick Allow only while using the app. Then come back and tap Try the camera again.`,
  nocam: () => 'This phone didn’t show Lifehack a camera. Type the numbers under the barcode below instead.',
  busy: () => 'Another app is using the camera. Close it, then tap Try the camera again.',
  reader: () => 'The barcode reader didn’t load. Check you have signal, then tap Try the camera again.',
  other: () => 'The camera didn’t open. Tap Try the camera again, or type the numbers under the barcode below.',
};
export function cvScanCamHtml(why, host) {
  if (!why) return '';
  const say = (CV_SCAN_CAM[why] || CV_SCAN_CAM.other)(host);
  return `<section class="card stack"><p class="bad" role="alert" style="margin:0">${escV(say)}</p>${why === 'nocam' ? '' : `<button class="btn2" data-act="cScan">${icon('camera', 20)} Try the camera again</button>`}</section>`;
}

export function cvScanFindHtml(typed, found, canKeep) {
  return `<section class="card stack"><p class="label" style="margin:0">Is it one you already have?</p><span class="muted small">Find it by name, and Lifehack saves this barcode on it, so the next scan finds it.</span>
    <input id="cScanFind" class="input" type="search" placeholder="Type a name" aria-label="Type a name" autocomplete="off" value="${escV(typed || '')}">
    <div id="cScanFound">${cvScanFoundHtml(typed, found, canKeep)}</div></section>`;
}
export function cvScanFoundHtml(typed, found, canKeep) {
  if (!String(typed || '').trim()) return '';
  if (!found.length) return '<p class="muted small" style="margin:0">Nothing in your collection has that name.</p>';
  return found.slice(0, 6).map((r) => `<div class="kv"><span>${escV(r.data.name)}${ccol.detailLine(r.data) ? `<div class="muted small">${escV(ccol.detailLine(r.data))}</div>` : ''}</span>${canKeep ? `<button class="btn2" data-act="cScanKeep" data-id="${escV(r.id)}">This one</button>` : ''}</div>`).join('');
}

// ---------- Scan's answer (Jen, Dec 2: books, movies and games looked up like her library app) ----------
// s: the scan (status, looked, why, have, noCode). haveHtml(list): her matching items. coverSrc: the
// looked-up cover's picture address (the app's is the picture itself, the prototype's a sample).
export function cvLookedCardHtml(l, coverSrc) {
  if (!l) return '';
  const name = { book: 'book', movie: 'film', game: 'dice' }[l.type] || 'box';
  const line = ccol.lookedLine(l);
  return `<div class="cbook">${coverSrc ? `<img class="cpic" src="${escV(coverSrc)}" alt="Cover">` : `<span class="cpic">${icon(name, 32)}</span>`}
    <div class="lines"><strong>${escV(l.title)}</strong>${l.author ? `<div>${escV(l.author)}</div>` : ''}${line ? `<div class="muted small">${escV(line)}</div>` : ''}</div></div>`;
}
const keepCodeV = (s, canEdit) => (s.noCode?.length && canEdit ? `<section class="card stack"><span>Save this barcode on it, so a scan finds it even with no signal?</span>${s.noCode.map((r) => `<button class="btn2" data-act="cScanKeep" data-id="${escV(r.id)}">Save it on ${escV(r.data.name)}</button>`).join('')}</section>` : '');
const SAVED_V = 'The barcode is saved, so next time a scan says you already bought it.';
// Nothing says what it is, so nothing can say she doesn't have it (the Dec 29 review, C5).
const NO_MATCH_V = '<strong>Barcode not found. Search by title.</strong>';
// Saving something she may have already: dup is { id, name, bought, wish, why } (cvDupOf).
// adding to the Wish list: `wish`. dayText(iso): a date in words.
export const cvDupOf = (found, data) => (found ? { id: found.item.id, name: found.item.data.name, bought: found.item.data.bought, wish: !!found.item.data.wish, why: found.sure ? '' : ccol.whyMaybe({ ...found.item.data, wish: false }, data) || 'The name is the same.' } : null);
export function cvDupHtml(dup, wish, dayText) {
  if (!dup) return '';
  if (dup.wish && !wish) {
    return `<section class="card note stack"><strong>${escV(dup.name)} is on your Wish list. Did you find it?</strong>
      <div class="row"><button class="btn" data-act="cBought" data-id="${escV(dup.id)}" data-done="1">Yes, I bought it</button><button class="btn2" data-act="cSave" data-anyway="1">Add another</button></div></section>`;
  }
  const where = dup.wish ? 'already on your Wish list' : `${dup.why ? '' : 'already '}in your collection (bought ${escV(dayText(dup.bought))})`;
  return `<section class="card note stack"><strong>${dup.why ? 'Possible match: ' : ''}${escV(dup.name)} is ${where}. ${dup.why ? `${escV(dup.why)} Add this one anyway?` : 'Add another anyway?'}</strong>
      <div class="row"><button class="btn" data-act="cSave" data-anyway="1">Add another</button><button class="btn2" data-act="cPhotos" data-id="${escV(dup.id)}" data-back="collItem">See photos</button></div></section>`;
}
export function cvScanOutHtml(s, { haveHtml, canEdit, coverSrc }) {
  const card = cvLookedCardHtml(s.looked, coverSrc);
  const add = (label) => (canEdit ? `<button class="btn main" data-act="cScanAdd">${icon('plus', 24)} ${escV(label)}</button>` : '');
  const tmdb = s.looked?.type === 'movie' && (s.looked.summary || s.looked.minutes) ? '<p class="muted small" style="margin:0">Movie details from TMDB.</p>' : '';
  switch (s.status) {
    case 'looking': return '<section class="card"><p style="margin:0">Looking it up…</p></section>';
    case 'have': return `<section class="card stack chave"><h2 style="margin:0">You already bought it</h2>${card}${haveHtml(s.have)}</section>${keepCodeV(s, canEdit)}`;
    case 'wish': return `<section class="card stack chave"><h2 style="margin:0">It's on your Wish list</h2>${card}${haveHtml(s.have)}</section>${keepCodeV(s, canEdit)}`;
    case 'maybe': return `<section class="card stack chave"><h2 style="margin:0">Possible match</h2><p style="margin:0">You may have this one already. Check before you buy it.</p>${card}${s.have.map((r) => `<div>${haveHtml([r])}<p class="muted small" style="margin:0 0 0.4rem">${escV(ccol.whyMaybe(r.data, { ...s.looked, name: s.looked.title }))}</p>${canEdit && s.noCode.some((x) => x.id === r.id) ? `<button class="btn2" data-act="cScanKeep" data-id="${escV(r.id)}">It’s the same one, save the barcode on it</button>` : ''}</div>`).join('')}</section>${add('Add it')}`;
    case 'book': case 'found': return `<section class="card stack">${card}<p style="margin:0"><strong>Not in your collection yet.</strong></p>${tmdb}</section>${add('Add it')}`;
    case 'none': return `<section class="card stack"><p style="margin:0">${NO_MATCH_V} Neither book site knows this number. If it isn’t one of yours, add it: type its name and take a photo.</p></section>${add('Add it')}`;
    case 'toy': {
      const why = s.why === 'other' && s.looked?.title ? `It looks like ${escV(s.looked.title)}. Check its name and take a photo.`
        : s.why === 'busy' ? 'The barcode site is busy today, so name it yourself and take a photo.'
          : s.why === 'offline' ? 'No signal, so it can’t be looked up now. Name it and take a photo.'
            : s.why === 'down' ? 'The barcode site didn’t answer, so name it yourself and take a photo.'
              : 'Name it and take a photo.';
      return `<section class="card stack"><p style="margin:0">${s.why === 'other' ? '<strong>Not in your collection yet.</strong>' : NO_MATCH_V} ${why} ${SAVED_V}</p></section>${add('Add it')}`;
    }
    case 'offline': return `<section class="card stack"><p style="margin:0">${NO_MATCH_V} ${s.down ? "The book sites didn't answer" : 'No signal'}, so the title can't be looked up now. Save it by its number, and the title fills in later.</p></section>${add('Save it by its number')}`;
    default: return '';
  }
}

// ---------- A to Z, and copies (Jen, Dec 2) ----------
// "2 copies", on the one row a title gets when she has more than one.
export const cvCopiesTag = (copies) => (copies.length > 1 ? `<span class="ctag">${copies.length} copies</span>` : '');
// The line under it: what the copies are ("DVD, Blu-ray").
export const cvCopiesLine = (copies) => { const w = [...new Set(copies.map((x) => ccol.copyLine(x.data)).filter(Boolean))]; return copies.length > 1 && w.length ? `<span class="muted small">${escV(w.join(', '))}</span>` : ''; };
// A list, A to Z with a letter over each part and Jump to at the top; copies share one row.
// rowHtml(item, copies) draws one row. search: a search is showing, so it's in the order the
// search found and has no letters. The movie filter (Animated, Live action) shows on a Movies
// list once she's marked any.
// toy (Jen, Dec 4): { who, kind, tag, notGiven, sort, tags, skip, nameOf }, a Toys bucket's filters and order.
export function cvListHtml(list, rowHtml, { search = false, empty = 'Nothing here yet.', anim = null, game = null, toy = null } = {}) {
  const filt = (anim && list.some((i) => typeof i.data.animated === 'boolean')
    ? `<div class="chips">${[['', 'All'], ['yes', 'Animated'], ['no', 'Live action']].map(([v, w]) => `<button class="chip" data-act="cAnimShow" data-v="${v}" aria-pressed="${(anim.now || '') === v}">${w}</button>`).join('')}</div>` : '') + (game ? cvGameChips(list, game) : '') + (toy ? cvToyChips(list, toy) : '');
  let shown = anim ? ccol.animatedFilter(list, anim.now) : list;
  if (game) shown = ccol.gameFilter(shown, game);
  if (toy) shown = ccol.toyFilter(shown, toy.tags, toy);
  if (!shown.length) return `${filt}<p class="muted" style="margin:0">${escV(empty)}</p>`;
  const sort = toy ? toy.sort || 'new' : 'az';
  const groups = ccol.groupCopies(search ? shown : sort === 'az' ? ccol.byName(shown) : ccol.toySort(shown, sort, toy.nameOf));
  if (search || sort !== 'az' || groups.length < 12) return filt + groups.map((g) => rowHtml(g.item, g.copies)).join('');
  const parts = ccol.byLetter(groups);
  return `${filt}<nav class="cjump" aria-label="Jump to a letter"><span class="muted small">Jump to:</span>${parts.map((p) => `<button class="cjumpl" data-act="cJump" data-v="${escV(p.letter)}">${escV(p.letter)}</button>`).join('')}</nav>
    ${parts.map((p) => `<div class="cletter" id="cl-${p.letter === '#' ? 'num' : p.letter}"><span>${escV(p.letter)}</span><button class="link small" data-act="cJump" data-v="top">Top</button></div>${p.groups.map((g) => rowHtml(g.item, g.copies)).join('')}`).join('')}`;
}
// Games: What kind? (only the kinds in the list) and, once she picks Video game, Which console?,
// with short names (PS5) (Jen, Dec 2). game: { kind, console }.
export function cvGameChips(list, game) {
  const kinds = ccol.gameKindsIn(list);
  if (!kinds.length) return '';
  const kind = kinds.includes(game.kind) ? game.kind : '';
  const consoles = kind === 'Video game' ? ccol.consolesIn(list) : [];
  return `<div class="chips">${[['', 'All'], ...kinds.map((k) => [k, k])].map(([v, w]) => `<button class="chip" data-act="cGameShow" data-v="${escV(v)}" aria-pressed="${kind === v}">${escV(w)}</button>`).join('')}</div>
    ${consoles.length > 1 ? `<div class="chips">${[['', 'All consoles'], ...consoles.map((x) => [x, ccol.shortConsole(x)])].map(([v, w]) => `<button class="chip" data-act="cConsoleShow" data-v="${escV(v)}" aria-pressed="${(game.console || '') === v}">${escV(w)}</button>`).join('')}</div>` : ''}`;
}
// Toys (Jen, Dec 4): Sort by, then For who, What kind and a tag (only what the toys have), and
// Not given yet. Each row says All first; a tap on another picks it.
export function cvToyChips(list, toy) {
  const ch = ccol.toyChoices(list, toy.tags, { skip: toy.skip || [], nameOf: toy.nameOf });
  const rowOf = (k, label, opts, now) => (opts.length ? `<p class="label" style="margin:0">${label}</p><div class="chips">${[['', 'All'], ...opts].map(([v, w]) => `<button class="chip" data-act="cToyShow" data-k="${k}" data-v="${escV(v)}" aria-pressed="${(now || '') === v}">${escV(w)}</button>`).join('')}</div>` : '');
  const sort = toy.sort || 'new';
  return `<div class="stack" style="gap:0.4rem;margin-bottom:0.6rem"><p class="label" style="margin:0">Sort by</p><div class="chips">${ccol.TOY_SORTS.map(([v, w]) => `<button class="chip" data-act="cToyShow" data-k="sort" data-v="${v}" aria-pressed="${sort === v}">${w}</button>`).join('')}</div>
    ${rowOf('who', 'For who', ch.who.map((x) => [x, toy.nameOf(x)]), ch.who.includes(toy.who) ? toy.who : '')}
    ${rowOf('kind', 'What kind', ch.kinds.map((x) => [x, x]), ch.kinds.includes(toy.kind) ? toy.kind : '')}
    ${rowOf('tag', 'Tag', ch.tags.map((x) => [x, toy.nameOf(x)]), ch.tags.includes(toy.tag) ? toy.tag : '')}
    <div class="chips"><button class="chip" data-act="cToyShow" data-k="notGiven" data-v="" aria-pressed="${!toy.notGiven}">All</button><button class="chip" data-act="cToyShow" data-k="notGiven" data-v="1" aria-pressed="${!!toy.notGiven}">Not given yet</button></div></div>`;
}
// Where Jump to goes: a letter's part, or the top of the list.
export function cvJump(v) {
  if (typeof document === 'undefined') return;
  const el = v === 'top' ? document.querySelector('.cjump') : document.getElementById(`cl-${v === '#' ? 'num' : v}`);
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
// Copies, on an item's page: each copy, the one open now marked, a tap opens another, and Add
// another copy starts one with the same title and details (a new format, photo and barcode).
export function cvCopiesHtml(d, copies, { canEdit, back, day }) {
  if (!d.id || d.wish) return '';
  const add = canEdit ? `<button class="btn2" data-act="cCopy">${icon('plus', 20)} Add another copy</button>` : '';
  if (copies.length < 2) return add ? `<div class="stack">${add}<span class="muted small">Have it twice, or in another format (a DVD and a Blu-ray, a hardcover and a paperback)? Add it as a copy.</span></div>` : '';
  return `<section class="card stack"><p class="label" style="margin:0">Copies (${copies.length})</p>
    ${copies.map((x, n) => { const line = escV(ccol.copyLine(x.data) || `Copy ${n + 1}`), when = x.data.bought ? `<div class="muted small">Bought ${escV(day(x.data.bought))}</div>` : '';
      return x.id === d.id ? `<div class="kv"><span><strong>${line}</strong>${when}</span><span class="ctag">This one</span></div>` : `<div class="kv"><span>${line}${when}</span><button class="btn2" data-act="cOpen" data-id="${escV(x.id)}" data-back="${escV(back)}">Open</button></div>`; }).join('')}
    ${add}</section>`;
}
// A new copy of d: the same title and details; its own format, photos, barcode, note, Bought today.
export const cvNewCopy = (d, today) => ({ ...structuredClone(d), id: null, type: ccol.itemType(d), format: '', note: '', photos: { finished: null, box: null }, preview: '', isbn: '', barcode: '', bought: today, from: '', price: '', given: null, lent: null, done: '', copy: true, added: [] });

// ---------- Find covers (Jen, Dec 2: "grab covers for photos"; books and games too, Dec 2) ----------
// Books, movies and games with no picture yet get their cover looked up by title: movies on The
// Movie Database, books on Open Library, board and card games on BoardGameGeek, video games on IGDB.
// cv: { running, n, total, found, missed, error, noKey: [kinds skipped], done } while it runs and after.
// What it asks the server for one thing: { kind, title, year | author | console }, or null for a
// puzzle, a wish, or anything that isn't a book, movie or game.
export function cvCoverAsk(d) {
  const t = ccol.itemType(d), title = String(d?.name || '').trim();
  if (!t || t === 'toy' || d.wish || !title) return null;
  const year = Number(d.year) || null;
  if (t === 'movie') return /TV series/i.test(d.category || '') ? { kind: 'tv', title } : { kind: 'movie', title, year };
  if (t === 'book') return { kind: 'book', title, author: String(d.author || '').trim() };
  const g = ccol.videoGame(d) || d;
  if (g.gameKind === 'Video game') return { kind: 'videogame', title, console: g.format || '' };
  return g.gameKind === 'Puzzle' ? null : { kind: 'boardgame', title, year };
}
export const cvCoverKind = (d) => { const k = cvCoverAsk(d)?.kind; return k === 'tv' ? 'movie' : k || ''; };
export const cvNeedsCover = (i) => !!cvCoverAsk(i.data) && !cvHasPhoto(i.data);
const COVER_KINDS = [['book', 'book', 'books', 'Open Library', 'author'], ['movie', 'movie', 'movies', 'The Movie Database', 'year'], ['boardgame', 'board or card game', 'board and card games', 'BoardGameGeek', 'year'], ['videogame', 'video game', 'video games', 'IGDB', 'console']];
const andV = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const COVER_ERRORS = { offline: 'No signal. Try again on Wi-Fi; it carries on with the ones still without a picture.', lookup_failed: 'The sites didn’t answer. Try again later; it carries on with the ones still without a picture.' };
const NO_KEY = { movie: 'Movies weren’t looked up: the movie site isn’t set up yet. Ask Jen.', book: 'Books weren’t looked up: the book site isn’t set up yet. Ask Jen.', boardgame: 'Board and card games weren’t looked up: the board game site isn’t set up yet. Ask Jen.', videogame: 'Video games weren’t looked up: the video game site isn’t set up yet. Ask Jen.' };
export function cvCoversHtml(cv, needList) {
  const c = cv || {}, list = needList || [], need = list.length;
  const back = '<button class="btn2" data-act="go" data-to="coll">Back to My Collection</button>';
  if (c.running) {
    const pct = c.total ? Math.round((c.n / c.total) * 100) : 0;
    return `<main class="screen"><section class="card stack"><p style="margin:0"><strong>Finding covers…</strong> ${c.n} of ${c.total}</p>
      <div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
      <span class="muted small">Found ${c.found} so far. You can keep using your phone; stay on this screen until it's done.</span></section>
      <button class="btn2" data-act="cCoversStop">Stop</button></main>`;
  }
  const notes = [...(c.noKey || []).map((k) => NO_KEY[k]).filter(Boolean), ...(c.error ? [COVER_ERRORS[c.error] || COVER_ERRORS.lookup_failed] : [])];
  const done = c.done ? `<section class="card stack"><p style="margin:0"><strong>Found ${c.found} cover${c.found === 1 ? '' : 's'}.</strong>${c.missed ? ` ${c.missed} weren't found; you can take a photo of those.` : ''}</p>${notes.map((n) => `<p class="bad" role="alert" style="margin:0">${escV(n)}</p>`).join('')}</section>` : '';
  if (!need) return `<main class="screen">${done}<p style="margin:0">Every book, movie and game in your collection has a picture.</p>${back}</main>`;
  const kinds = COVER_KINDS.map(([k, one, many, site, sent]) => ({ n: list.filter((i) => cvCoverKind(i.data) === k).length, one, many, site, sent })).filter((x) => x.n);
  const sent = ['title', ...['year', 'author', 'console'].filter((w) => kinds.some((x) => x.sent === w))];
  const sites = kinds.length === 1 ? `on ${kinds[0].site}` : '';
  return `<main class="screen">${done}
    <p style="margin:0"><strong>${andV(kinds.map((x) => `${x.n} ${x.n === 1 ? x.one : x.many}`))} ${need === 1 ? 'has' : 'have'} no picture.</strong> Lifehack looks each one up by its title${sites ? ` ${sites}` : ''} and adds its cover as the photo${sites ? '' : `: ${andV(kinds.map((x) => `${x.many} on ${x.site}`))}`}. Only the ${andV(sent)} ${sent.length === 1 ? 'is' : 'are'} sent.</p>
    <p class="muted small" style="margin:0">Best on Wi-Fi: about ${Math.max(1, Math.round(need * 0.04))} MB in all. You can stop any time, and next time it carries on with the ones still without a picture. Puzzles and anything else keep their own photos.</p>
    <button class="btn main" data-act="cCoversGo">${icon('camera', 24)} Find ${need} cover${need === 1 ? '' : 's'}</button>
    ${cvSnapButton('covers', need)}
    ${back}</main>`;
}
// The Find covers button on My Collection, when any book, movie or game has no picture.
export const cvCoversButton = (list) => (list.some(cvNeedsCover) ? `<button class="btn2" data-act="cCovers">${icon('camera', 20)} Find covers</button>` : '');

// ---------- Add photos (Jen, Dec 2: "snap them all in succession instead of opening each one") ----------
// A list with a camera button by each thing: one tap opens the camera, and the photo is saved on
// that one right away, so she goes down the list without opening and saving each one. From a
// bucket (everything in it) or from Find covers (the books, movies and games still without a picture).
// s: { from: 'covers' or a bucket's id, all: show all instead of only the ones with no photo,
// done: the ones she took a photo of here }. One she just did stays in the list, marked Photo
// added, so nothing moves under her finger.
export const cvHasPhoto = (d) => !!(d.photos?.finished || d.photos?.box);
export const cvSnapShown = (list, s) => ccol.byName(s?.all ? list : list.filter((i) => !cvHasPhoto(i.data) || (s?.done || []).includes(i.id)));
// The things the list is about: a bucket's, or every book, movie and game Find covers looks up.
export const cvSnapPool = (items, s, bucketList) => (s?.from === 'covers' ? items.filter((i) => cvCoverAsk(i.data)) : bucketList);
// Where the photo goes: a book's, movie's or game's one photo, or the Finished photo.
export const cvSnapSlot = (d) => cvPhotoSlots(d)[0][0];
export function cvSnapHtml(list, s, { back, backWords, canEdit }) {
  const done = s?.done || [], missing = list.filter((i) => !cvHasPhoto(i.data)).length, shown = cvSnapShown(list, s);
  const chips = `<div class="chips"><button class="chip" data-act="cSnapShow" data-v="" aria-pressed="${!s?.all}">No photo yet (${missing})</button><button class="chip" data-act="cSnapShow" data-v="1" aria-pressed="${!!s?.all}">All (${list.length})</button></div>`;
  const top = missing ? `<p style="margin:0"><strong>${missing} ${missing === 1 ? 'has' : 'have'} no photo.</strong> ${canEdit ? 'Tap the camera next to one and take its photo. It’s saved right away, so you can go straight on to the next one.' : ''}</p>`
    : `<p style="margin:0"><strong>Every one has a photo.</strong></p>`;
  const rows = shown.map((r) => {
    const d = r.data, did = done.includes(r.id), name = escV(d.name);
    return `<div class="snaprow"><button class="open" data-act="cOpen" data-id="${escV(r.id)}" data-back="collSnap">${d.preview ? `<img class="cpic" src="${escV(d.preview)}" alt="">` : `<span class="cpic">${icon(cvIconName(d), 28)}</span>`}
      <span class="what"><span class="name">${name}</span>${cvRowLine(d)}${did ? `<span class="ctags"><span class="ctag">${icon('check', 16)} Photo added</span></span>` : ''}</span></button>
      ${canEdit ? `<button class="${did || cvHasPhoto(d) ? 'btn2' : 'btn'} snapbtn" data-act="cSnap" data-id="${escV(r.id)}" aria-label="${cvHasPhoto(d) ? 'Take a new photo of' : 'Take a photo of'} ${name}">${icon('camera', 26)}</button>` : ''}</div>`;
  }).join('');
  return `<main class="screen">${top}
    ${done.length ? `<p class="muted small" style="margin:0">${done.length} photo${done.length === 1 ? '' : 's'} added so far.</p>` : ''}
    ${chips}
    <section class="card">${rows || `<p class="muted" style="margin:0">${list.length ? 'Every one has a photo. Tap All to take a new one.' : 'Nothing here yet.'}</p>`}</section>
    <span class="muted small">Tap a name to change anything else, or to pick a photo from the gallery.</span>
    <button class="btn2" data-act="go" data-to="${escV(back)}">${escV(backWords)}</button></main>`;
}
// The button that opens it: on Find covers (the movies it didn't find) and on each bucket.
export const cvSnapButton = (from, n) => `<button class="btn2" data-act="cSnapOpen" data-from="${escV(from)}">${icon('camera', 20)} ${from === 'covers' ? `See the ${n} and take their photos` : 'Add photos'}</button>`;

// ---------- Add a gift (Jen, Dec 4) ----------
// One Add a gift button on the Gifts card asks first: something she has, or something new.
// lend: Lend something on Lent to them asks the same (Jen, Dec 4).
export function cvGiftAskHtml(personId, back, lend = false) {
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>Something from My Collection, or something new?</strong></p>
      <button class="btn main" data-act="cGiftList">${icon('box', 24)} From My Collection</button>
      <button class="btn2" data-act="${lend ? 'cLendNew' : 'cGift'}" data-contact="${escV(personId)}" data-back="${escV(back)}">${icon('plus', 22)} Something new</button></section>
    <button class="btn2" data-act="cGiftCancel">Cancel</button>
  </main>`;
}
// Pick from My Collection, for a gift:
// The list under the search box, redrawn on its own as she types (#cGiftList). list: giftChoices().
export const GIFT_PICK_SHOWN = 30;
export function cvGiftRows(list, typed) {
  if (!list.length) return `<section class="card"><p class="muted" style="margin:0">${String(typed || '').trim() ? 'Nothing by that name.' : 'Nothing in your collection to give yet.'}</p></section>`;
  const rows = list.slice(0, GIFT_PICK_SHOWN).map((r) => `<div class="citem"><button class="open" data-act="cGiftPick" data-id="${escV(r.id)}">${r.data.preview ? `<img class="cpic" src="${escV(r.data.preview)}" alt="">` : `<span class="cpic">${icon(cvIconName(r.data), 28)}</span>`}
    <span class="what"><span class="name">${escV(r.data.name)}</span>${cvRowLine(r.data)}</span></button></div>`).join('');
  return rows + (list.length > GIFT_PICK_SHOWN ? `<p class="muted small" style="margin:0">${list.length - GIFT_PICK_SHOWN} more. Type a name to find one.</p>` : '');
}
export function cvGiftPickHtml(name, typed, rowsHtml, lend = false) {
  return `<main class="screen">
    <p class="muted" style="margin:0">${lend ? `Something you have, to lend ${escV(name)}. Tap it, and it’s under Lent to them on their page.` : `Something you already have, to give ${escV(name)}. Tap it, and it’s under Ready to give on their page.`}</p>
    <input id="cGiftFind" class="input" type="search" placeholder="Type a name" aria-label="Type a name" autocomplete="off" value="${escV(typed)}">
    <div id="cGiftList" class="stack">${rowsHtml}</div>
    <button class="btn2" data-act="cGiftCancel">Cancel</button>
  </main>`;
}

// ---------- Given to and Lent to: everyone in People (Jen, Dec 4) ----------
// w: 'given' or 'lent'. curTag: the name tag picked ('' for Someone else); curName: its name.
// Under it a search box; with nothing typed, the people who already have a name tag.
const WHO_ACT = { given: 'cGivenTo', lent: 'cLentTo' };
export const WHO_BOX = { given: 'cWhoGiven', lent: 'cWhoLent' };
export function cvWhoList(w, choices, tags, typed, curTag) {
  const q = String(typed || '').trim().toLowerCase();
  const list = (q ? choices.filter((x) => [x.name, ...(x.also || [])].some((n) => n.toLowerCase().includes(q))) : choices.filter((x) => ccol.personTag(tags, x.id)))
    .filter((x) => !curTag || ccol.personTag(tags, x.id)?.id !== curTag).slice(0, 8);
  if (!list.length) return q ? '<span class="muted small">No one by that name in People.</span>' : '';
  return list.map((x) => `<button class="chip" data-act="${WHO_ACT[w]}" data-p="${escV(x.id)}">${escV(x.name)}</button>`).join('');
}
export function cvWhoHtml(w, curTag, curName, typed, listHtml) {
  return `<span class="label">${w === 'lent' ? 'Lent to' : 'Given to'}</span>
    <div class="chips">${curTag ? `<button class="chip" data-act="${WHO_ACT[w]}" data-v="${escV(curTag)}" aria-pressed="true">${escV(curName)}</button>` : ''}<button class="chip" data-act="${WHO_ACT[w]}" data-v="" aria-pressed="${!curTag}">Someone else</button></div>
    <input id="${WHO_BOX[w]}" class="input" type="search" placeholder="Find someone in People" aria-label="Find someone in People" autocomplete="off" value="${escV(typed)}">
    <div id="${WHO_BOX[w]}List" class="chips">${listHtml}</div>`;
}

// ---------- Gifts given and Lent out (Jen, Dec 4) ----------
// Above the search box on My Collection, only when something is given or lent.
export function cvGivenLentCard(nGiven, nLent) {
  if (!nGiven && !nLent) return '';
  const row = (v, what, n) => (n ? `<button class="evrow" data-act="cShowGL" data-v="${v}"><span class="what">${what}</span><span class="muted">${n}</span><span class="chev">${icon('chevron')}</span></button>` : '');
  return `<section class="card">${row('given', 'Gifts given', nGiven)}${row('lent', 'Lent out', nLent)}</section>`;
}
export const GL_TITLE = { given: 'Gifts given', lent: 'Lent out' };
// groups: ccol.givenLentGroups(); rowHtml(item): the row that opens its page.
export function cvGivenLentPage(kind, groups, rowHtml) {
  return `<main class="screen">${groups.length ? groups.map((g) => `<section class="card stack"><p class="label" style="margin:0">${escV(g.name)}</p>${g.items.map(rowHtml).join('')}</section>`).join('')
    : `<section class="card"><p class="muted" style="margin:0">${kind === 'lent' ? 'Nothing lent out now.' : 'Nothing given yet.'}</p></section>`}</main>`;
}

// ---------- Lent to them, on a person's page (Jen, Dec 4) ----------
// list: ccol.lentTo(); rowHtml(item): the row that opens it. Lend something asks like Add a gift.
export function cvLentCardHtml(list, rowHtml, personId, back, canEdit) {
  return `<section class="card stack"><p class="label" style="margin:0">Lent to them</p>
    ${list.length ? list.map(rowHtml).join('') : '<p class="muted" style="margin:0">Nothing lent to them.</p>'}
    ${canEdit ? `<button class="btn2" data-act="cLendFrom" data-contact="${escV(personId)}" data-back="${escV(back)}">${icon('plus', 20)} Lend something</button>` : ''}</section>`;
}
export const askTitle = (f) => (f?.list ? 'From My Collection' : f?.lend ? 'Lend something' : 'Add a gift');
