// Food: groceries, deals and the recipe box.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import * as grocery from '../core/grocery.js';
import { DEFAULT_HOME, API_URL } from '../config.js';
import * as account from '../core/account.js';
import { addDays, weekday, mdy } from '../core/dates.js';
import { icon } from '../icons.js';
import * as recipes from '../core/recipes.js';
import * as photos from '../core/photos.js';
import { busy, canEdit, esc, offerUndo, poll, render, serverError, set, shortDay, st, toast, today, zone } from './ui.js';
import { logProblem } from './settings.js';
import { usd2 } from './money.js';
import { addFile, fileBtn, photoText, sendFilesNow, shrinkPhoto } from './files.js';
import { saveDessertLinks } from './records.js';
import { withMenu } from './ui.js';
// ---------- Phase 7: groceries and the recipe box (docs/GROCERIES-PLAN.md) ----------
// Her list, stores, settings and recipes are encrypted records like everything else. This
// week's deals are shared data from the Worker, kept on this phone (device meta) so the store
// lists still work in a store with no signal. Her list is matched on the phone and never sent.
const GROCERY_SETTINGS_ID = 'grocery-settings';
const storeRecId = (chain) => 'grocery-store-' + chain;
const NO_RECIPE = "Couldn't read a recipe on that page. Type it in, or take a photo.";
export async function loadFood() {
  st.gItems = await store.all('grocery_item');
  const recs = await store.all('grocery_store');
  st.gStores = recs.length ? recs.map((r) => r.data) : grocery.DEFAULT_STORES.map((s) => ({ ...s })); // defaults stay unsaved until she changes one
  st.gSettings = (await store.get(GROCERY_SETTINGS_ID))?.data || { fewerStops: false };
  st.recipes = await store.all('recipe');
  st.gDeals = (await store.getMeta('groceryDeals')) || null;
  await morningClear();
}
// Anything still checked off the morning after leaves the list by itself (her phone only, so
// two phones don't both do it; a helper's phone just shows what syncs).
async function morningClear() {
  if (st.helper) return;
  for (const r of grocery.toClearByMorning(st.gItems || [], today())) await putItem(r.id, grocery.cleared(r.data));
}
async function putItem(id, data) {
  const newId = await store.put('grocery_item', data, id ? { id } : {});
  st.gItems = [...st.gItems.filter((r) => r.id !== newId), { id: newId, table: 'grocery_item', data }];
  return newId;
}
async function saveStores(stores) {
  const before = st.gStores;
  st.gStores = stores;
  for (const s of stores) await store.put('grocery_store', s, { id: storeRecId(s.chain) });
  for (const s of before) if (!stores.some((x) => x.chain === s.chain)) await store.remove(storeRecId(s.chain));
}
const gListed = () => grocery.onList(st.gItems || []);
const dealsByChain = () => Object.fromEntries(Object.entries(st.gDeals?.stores || {}).map(([c, x]) => [c, x.status === 'ok' ? x.items || [] : []]));
const gPlan = () => grocery.storePlan({ items: gListed(), stores: st.gStores, deals: dealsByChain(), fewerStops: !!st.gSettings?.fewerStops });
const qtyNote = (d) => [d.qty, d.note].filter(Boolean).join(' · ');
const zip = () => (/^\d{5}$/.test(st.settings?.home?.zip || '') ? st.settings.home.zip : DEFAULT_HOME.zip);
// Asks the Worker for this week's saved deals at her stores (store names and zip code only).
async function fetchDeals({ quiet = false } = {}) {
  const stores = grocery.sortStores(st.gStores).map((s) => s.chain);
  if (!stores.length) return;
  const counts = st.gDeals ? grocery.matchedCounts(gPlan()).map(([c, n]) => `${c}:${n}`).join(',') : '';
  try {
    const out = await account.api(`/api/grocery/deals?stores=${stores.join(',')}&zip=${zip()}&tz=${encodeURIComponent(zone())}${counts ? '&matched=' + counts : ''}`, { token: await store.getMeta('token') });
    st.gDeals = out; st.gDealsError = '';
    await store.setMeta('groceryDeals', out);
  } catch (e) {
    st.gDealsError = e.code === 'offline' || e.code === 'maintenance'
      ? (st.gDeals ? `Can't reach Lifehack right now. These are the deals from ${shortDay(isoOf(st.gDeals.checkedAt))}.` : "Can't reach Lifehack right now. Your list is grouped by your usual store until it can.")
      : serverError(e);
    if (!st.gDeals) st.gDeals = { weekStart: '', checkedAt: Date.now(), stores: {}, offline: true };
    if (!quiet) logProblem('Groceries: ' + (e.code || e.message));
  }
  if (st.screen === 'food') render();
}
const isoOf = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: zone() });
const pendingDeals = () => Object.values(st.gDeals?.stores || {}).some((x) => x.status === 'pending');
async function openFood(tab) {
  if (tab) st.foodTab = tab;
  st.foodTab ||= 'groc';
  await morningClear();
  set({ screen: 'food', msg: '' });
  // Deals saved this week stay; a store still waiting for its search is checked again now and then.
  const stale = !st.gDeals || st.gDeals.weekStart !== weekOfDeals() || pendingDeals();
  if (st.gDeals && stale && navigator.onLine !== false) fetchDeals({ quiet: true });
  if (pendingDeals()) poll(() => fetchDeals({ quiet: true }), 60 * 1000);
}
// The deals week runs Wednesday to Tuesday, like most weekly ads.
const weekOfDeals = () => addDays(today(), -((weekday(today()) - 3 + 7) % 7));
export function foodHtml() {
  const tabs = `<div class="htabs" role="tablist" aria-label="Food">${[['groc', 'cart', 'Groceries'], ['recipes', 'book', 'Recipe box']].map(([id, ic, l]) => `<button role="tab" class="chip" data-act="foodTab" data-t="${id}" aria-selected="${st.foodTab === id}" aria-pressed="${st.foodTab === id}">${icon(ic, 24)}${l}</button>`).join('')}</div>`;
  return `<main class="screen">${tabs}${st.foodTab === 'recipes' ? recipeBoxHtml() : groceriesHtml()}</main>`;
}
export function gSuggestHtml() {
  const list = grocery.suggestions(st.gItems || [], st.gText || '');
  return list.length ? `<div class="suggest">${list.map((r) => `<button class="chip" data-act="gSuggest" data-id="${esc(r.id)}">${esc(r.data.name)}${r.data.qty ? ` · ${esc(r.data.qty)}` : ''}</button>`).join('')}</div>` : '';
}
function storeStatus(chain) {
  const x = st.gDeals?.stores?.[chain], name = grocery.chainName(chain);
  if (!st.gDeals || !x) return '';
  if (x.status === 'ok') return `${x.items.length} deal${x.items.length === 1 ? '' : 's'} this week`;
  if (x.status === 'empty') return 'No deals found this week';
  if (x.status === 'pending') return 'Looking for this week’s deals. Check back soon.';
  if (x.status === 'paused') return `Deals for ${name} are paused until ${mdy(x.until)}.`;
  if (x.status === 'off') return 'Weekly deals aren’t set up yet';
  return '';
}
function groceriesHtml() {
  const list = gListed(), usual = grocery.usualStore(st.gStores), again = grocery.buyAgain(st.gItems || []).filter(() => canEdit());
  const tag = (t) => (t === 'BOGO' ? '<span class="pill due">BOGO</span>' : `<span class="pill paid">${esc(t)}</span>`);
  const off = st.gDeals && Object.values(st.gDeals.stores || {}).every((x) => x.status === 'off');
  // Stores whose search hasn't run yet this week: no "No deal this week" until it has.
  const waiting = grocery.sortStores(st.gStores).filter((x) => st.gDeals?.stores?.[x.chain]?.status === 'pending').map((x) => grocery.chainName(x.chain));
  const row = (it) => {
    const d = it.rec.data, got = d.status === 'got';
    return `<div class="gitem ${got ? 'got' : ''}"><button class="gbox" data-act="gCheck" data-id="${esc(it.rec.id)}" role="checkbox" aria-checked="${got}" aria-label="${got ? 'Got' : 'Get'} ${esc(d.name)}">${got ? icon('check', 22) : ''}</button>
      <span class="gname"><strong>${esc(d.name)}</strong>${qtyNote(d) ? `<span class="muted small">${esc(qtyNote(d))}</span>` : ''}
        <span class="small">${it.deal ? `${tag(it.deal.tag)} <span class="money">${esc(grocery.priceText(it.deal))}</span>${it.deal.saves ? ` <span class="muted">saves ${esc(usd2(it.deal.saves))}</span>` : ''}` : `<span class="muted">${off || waiting.length ? '' : 'No deal this week'}</span>`}</span>
        ${it.loose && it.deal.wording ? `<span class="muted small">The ad says: “${esc(it.deal.wording)}”</span>` : ''}${it.moved ? '<span class="muted small">Moved here: Fewer stops</span>' : ''}</span></div>`;
  };
  let lists = '';
  if (st.gDeals) {
    const plan = gPlan();
    lists = `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><div><strong>Fewer stops</strong><div class="muted small">A lone deal that saves under $1 is bought at a store you're already going to.</div></div><button class="chip" style="flex:0 0 auto" data-act="gFewer" aria-pressed="${!!st.gSettings.fewerStops}">${st.gSettings.fewerStops ? 'On' : 'Off'}</button></div>
      ${waiting.length ? `<div class="note" style="margin:0">Still looking for this week’s deals at ${esc(waiting.join(', ').replace(/, ([^,]*)$/, ' and $1'))}. Check back soon.</div>` : ''}
      ${off ? '<div class="note" style="margin:0">Weekly deals aren’t set up yet, so everything goes to your usual store.</div>' : plan.noDeal.length && plan.usual && !waiting.length ? `<div class="note" style="margin:0">No deal this week for: ${esc(plan.noDeal.join(', '))}. These go to your usual store, ${esc(grocery.chainName(plan.usual))}.</div>` : ''}
      ${st.gDealsError ? `<p class="bad" style="margin:0">${esc(st.gDealsError)}</p>` : ''}</section>
      ${list.length ? '<p class="muted small" style="margin:0">In the store, tap a box when you have it. It moves to Got it.</p>' : ''}
      ${plan.groups.map((g) => {
        const need = g.items.filter((i) => i.rec.data.status !== 'got'), got = g.items.filter((i) => i.rec.data.status === 'got');
        return `<section class="card"><p class="label" style="margin:0">${esc(g.chain ? grocery.chainName(g.chain) : 'No store yet')} · ${need.length} item${need.length === 1 ? '' : 's'}${got.length ? `, ${got.length} got` : ''}</p>
          ${need.map(row).join('')}${got.length ? `<p class="label" style="margin:0.6rem 0 0">Got it</p>${got.map(row).join('')}` : ''}</section>`;
      }).join('')}
      ${list.some((r) => r.data.status === 'got') && canEdit() ? '<button class="btn2" data-act="gClear">Clear what I got</button><p class="muted small" style="margin:0">Anything still checked clears by itself the next morning.</p>' : ''}
      ${st.gDeals.checkedAt && !st.gDeals.offline ? `<p class="muted small" style="margin:0">Checked ${esc(shortDay(isoOf(st.gDeals.checkedAt)))}. Deals from each store's weekly ad (Walmart's Rollbacks), found by a weekly AI search and saved until the ads change. Your list isn't sent anywhere. Check prices at the store.</p>` : ''}`;
  }
  return `<section class="card stack"><p class="label">Shopping list</p>
      ${canEdit() ? `<div class="row" style="flex-wrap:nowrap"><input id="gItem" class="input" placeholder="Add an item" aria-label="Add an item" autocomplete="off" enterkeyhint="done" value="${esc(st.gText || '')}"><button class="btn" style="flex:0 0 auto" data-act="gAdd">Add</button></div>
      <div id="gSuggest">${gSuggestHtml()}</div>` : ''}
      ${st.msg ? `<p class="bad" style="margin:0">${esc(st.msg)}</p>` : ''}
      ${list.length ? [...list].sort((a, b) => a.data.name.localeCompare(b.data.name)).map((r) => `<button class="evrow" data-act="gItemOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}${r.data.status === 'got' ? ' <span class="pill paid">Got it</span>' : ''}${qtyNote(r.data) ? `<div class="muted small" style="font-weight:400">${esc(qtyNote(r.data))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">Nothing on the list.</p>'}
      ${list.length && canEdit() ? '<p class="muted small" style="margin:0">Tap an item to add a quantity ("2 lb") or a note ("the store brand").</p>' : ''}</section>
    ${again.length ? `<section class="card"><p class="label">Buy again</p>${again.slice(0, 12).map((r) => `<div class="kv"><span>${esc(r.data.name)}<br><span class="muted small">Bought ${r.data.timesBought} times</span></span><button class="btn2" style="flex:0 0 auto;min-width:5rem" data-act="gAgain" data-id="${esc(r.id)}">Add</button></div>`).join('')}</section>` : ''}
    <button class="btn main" data-act="gSearch" ${st.busy ? 'disabled' : ''}>${st.gDeals && st.gDeals.weekStart === weekOfDeals() ? 'Check deals again' : "Find this week's deals"}</button>
    ${lists}
    ${storesHtml(usual)}`;
}
// My stores and rules: folded into one line ("Walmart (usual), Publix, Food City, Aldi"); tap to
// change a store's rule or add one. A store's line says only what's worth knowing this week (Session 5 step 24).
function storesHtml(usual) {
  const stores = grocery.sortStores(st.gStores), open = !!st.gStoresOpen;
  const names = stores.map((x) => grocery.chainName(x.chain) + (usual?.chain === x.chain ? ' (usual)' : '')).join(', ');
  return `<section class="card"><button class="foldrow" data-act="gStoresFold" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">My stores and rules</span><strong>${esc(names || 'No stores yet')}</strong></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? `${stores.map((x) => { const status = storeStatus(x.chain); return `<button class="evrow" data-act="gStoreOpen" data-c="${x.chain}"><span class="what">${esc(grocery.chainName(x.chain))}${usual?.chain === x.chain ? ' · usual store' : ''}${status ? `<div class="muted small" style="font-weight:400">${esc(status)}</div>` : ''}</span><span class="pill paid">${esc(grocery.ruleLabel(x.rule))}</span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}
    ${canEdit() ? '<button class="btn2" data-act="gAddStoreOpen">+ Add a store</button>' : ''}` : ''}</section>`;
}
export function gItemHtml() {
  const r = (st.gItems || []).find((x) => x.id === st.gItemId);
  if (!r) return '<main class="screen"><p class="muted">That item is gone.</p></main>';
  const ro = canEdit() ? '' : 'readonly';
  return `<main class="screen">
    <label class="stack"><span class="label">How much</span><input class="input" id="gQty" value="${esc(r.data.qty)}" placeholder="For example 2 lb, or 1 dozen" autocomplete="off" maxlength="30" ${ro}></label>
    <label class="stack"><span class="label">Note</span><input class="input" id="gNote" value="${esc(r.data.note)}" placeholder="For example the store brand" autocomplete="off" maxlength="80" ${ro}></label>
    ${r.data.fromRecipeId && recipeById(r.data.fromRecipeId) ? `<p class="muted small" style="margin:0">For ${esc(recipeById(r.data.fromRecipeId).data.title)}</p>` : ''}
    ${r.data.timesBought ? `<p class="muted small" style="margin:0">Bought ${r.data.timesBought} time${r.data.timesBought === 1 ? '' : 's'}${r.data.lastBought ? `, last on ${esc(shortDay(r.data.lastBought))}` : ''}.</p>` : ''}
    ${canEdit() ? '<button class="btn main" data-act="gItemSave">Save</button><button class="btn2" data-act="gItemRemove">Take it off the list</button>' : ''}</main>`;
}
export function gStoreHtml() {
  const s = st.gStores.find((x) => x.chain === st.gStoreId), usual = grocery.usualStore(st.gStores);
  if (!s) return '<main class="screen"><p class="muted">That store isn’t one of yours.</p></main>';
  const name = grocery.chainName(s.chain);
  return `<main class="screen">
    <section class="card stack"><p class="label">Rule</p>${grocery.RULES.map((r) => `<button class="evrow" data-act="gRule" data-r="${r.id}" aria-pressed="${s.rule === r.id}"><span class="what">${esc(r.label)}<div class="muted small" style="font-weight:400">${esc(r.text)}</div></span>${s.rule === r.id ? `<span class="pill paid">${icon('check', 18)}</span>` : ''}</button>`).join('')}
      <p class="muted small" style="margin:0">Each item goes to the store with the best deal your rules allow. A BOGO counts as half price.</p></section>
    ${storeStatus(s.chain) ? `<p class="muted" style="margin:0">This week: ${esc(storeStatus(s.chain))}</p>` : ''}
    ${usual?.chain === s.chain ? `<div class="note" style="margin:0">${esc(name)} is your usual store. Items with no deal anywhere go here.</div>` : canEdit() ? '<button class="btn2" data-act="gUsual">Make this my usual store</button>' : ''}
    ${st.msg ? `<p class="bad" style="margin:0">${esc(st.msg)}</p>` : ''}
    ${canEdit() ? `<button class="btn2" data-act="gStoreRemove">Remove ${esc(name)}</button>` : ''}</main>`;
}
export function gAddStoreHtml() {
  const left = grocery.CHAINS.filter((c) => !st.gStores.some((s) => s.chain === c.id));
  return `<main class="screen">
    <section class="card">${left.length ? left.map((c) => `<div class="kv"><span>${esc(c.name)}<br><span class="muted small">Deals from its ${esc(c.src)}</span></span><button class="btn2" style="flex:0 0 auto;min-width:5rem" data-act="gStoreAdd" data-c="${c.id}">Add</button></div>`).join('') : '<p class="muted" style="margin:0">Every store Lifehack can search is already yours.</p>'}</section>
    <p class="muted small">A new store is searched next Wednesday, or right away if this month's AI limit allows. Ask Jen if your store isn't here.</p></main>`;
}
// ---- the recipe box ----
export const recipeById = (id) => (st.recipes || []).find((r) => r.id === id);
function recipeBoxHtml() {
  const list = recipes.searchRecipes(st.recipes || [], st.rSearch || '');
  return `<input id="rSearch" class="input" type="search" placeholder="Title, ingredient or tag" aria-label="Find a recipe" value="${esc(st.rSearch || '')}" autocomplete="off">
    <section class="card" id="rList">${recipeListHtml(list)}</section>
    ${canEdit() ? `<p class="label" style="margin:0">Add a recipe</p>
    <div class="row"><button class="btn2" data-act="rAdd" data-m="link">From a link</button><button class="btn2" data-act="rAdd" data-m="photo">From a photo</button><button class="btn2" data-act="rAdd" data-m="type">Type it</button></div>` : ''}`;
}
export const recipeListHtml = (list) => list.map((r) => `<button class="evrow" data-act="recipeOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.title)}<div class="muted small" style="font-weight:400">${esc(recipes.sourceWords(r.data))}${r.data.tags.length ? ' · ' + esc(r.data.tags.join(', ')) : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')
  || `<p class="muted" style="margin:0">${(st.recipes || []).length ? 'No recipe by that name.' : 'No recipes yet. Add one below.'}</p>`;
async function openRecipe(id) {
  const r = recipeById(id);
  if (!r) return;
  if (st.recipePic?.url) URL.revokeObjectURL(st.recipePic.url);
  st.recipeId = id; st.recipePic = null; st.recipeFrom = store.startFrom({}, id); // for My notes, typed on the recipe's page
  set({ screen: 'recipe', msg: '' });
  const pic = r.data.picture;
  if (pic) {
    try {
      const bytes = await store.getFile(pic.id, API_URL, await store.getMeta('token'));
      if (bytes && st.recipeId === id) { st.recipePic = { url: URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })) }; if (st.screen === 'recipe') render(); }
    } catch { /* no picture on this phone yet */ }
  }
}
export function recipeHtml() {
  const r = recipeById(st.recipeId);
  if (!r) return '<main class="screen"><p class="muted">That recipe is gone.</p></main>';
  const x = r.data, photo = x.photoFileIds?.[0];
  let host = '';
  try { host = x.source.url ? new URL(x.source.url).hostname : ''; } catch { /* none */ }
  return `<main class="screen">
    ${st.recipePic?.url ? `<img class="recipepic" src="${esc(st.recipePic.url)}" alt="${esc(x.title)}">` : ''}
    <p class="muted small" style="margin:0">${esc([recipes.sourceWords(x), x.servings && `Serves ${x.servings}`, x.time].filter(Boolean).join(' · '))}${host ? `<br>${esc(host)}` : ''}${x.tags.length ? `<br>${esc(x.tags.join(', '))}` : ''}</p>
    ${x.ingredients.length && canEdit() ? '<button class="btn main" data-act="rToList">Add to my list</button>' : ''}
    ${photo ? fileBtn({ id: photo, kind: 'photo' }, 'recipe', x.title, 'View the photo') : ''}
    ${x.photoOnly && !x.ingredients.length ? '<p class="muted small" style="margin:0">Kept as a photo. Tap Edit to type it in when you want.</p>' : ''}
    ${x.ingredients.length ? `<section class="card"><p class="label">Ingredients</p>${x.ingredients.map((i) => `<div class="kv"><span>${esc(i.text)}</span></div>`).join('')}</section>` : ''}
    ${x.steps.length ? `<section class="card stack"><p class="label">Steps</p><ol class="steps">${x.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>` : ''}
    <section class="card stack"><p class="label">My notes</p>
      ${canEdit() ? `<textarea id="rNotes" class="input" rows="3" placeholder="For example Use less sugar">${esc(x.notes)}</textarea><button class="btn2" data-act="rNotesSave">Save my notes</button>` : `<p style="margin:0">${x.notes ? esc(x.notes) : '<span class="muted">None.</span>'}</p>`}</section>
    ${canEdit() ? '<div class="row"><button class="btn2" data-act="rEdit">Edit</button><button class="btn2" data-act="rDelete">Delete</button></div>' : ''}</main>`;
}
export function recipeListToAddHtml() {
  const r = recipeById(st.recipeId);
  if (!r) return '<main class="screen"></main>';
  const names = gListed().map((i) => i.data.name), have = new Set(names.map(grocery.nameKey));
  const n = recipes.ingredientsToAdd(r.data, st.rPicked, names).length;
  return `<main class="screen"><p style="margin:0">Uncheck what you already have.</p>
    <section class="card">${r.data.ingredients.map((ing, i) => {
      const on = have.has(grocery.nameKey(ing.name)), pick = !on && st.rPicked.includes(i);
      return `<button class="kv gpick" data-act="rPick" data-i="${i}" ${on ? 'disabled' : ''} aria-pressed="${pick}"><span><span class="gbox ${pick ? 'on' : ''}">${pick ? icon('check', 20) : ''}</span> <strong>${esc(ing.name)}</strong>${ing.qty ? ` <span class="muted small">${esc(ing.qty)}</span>` : ''}${on ? ' <span class="muted small">already on your list</span>' : ''}</span></button>`;
    }).join('')}</section>
    <button class="btn main" data-act="rListSave" ${n ? '' : 'disabled'}>Add ${n} to my list</button><button class="btn2" data-act="go" data-to="recipe">Cancel</button></main>`;
}
const emptyRecipeDraft = (mode) => ({ id: null, mode, read: mode === 'type', url: '', host: '', title: '', ingredients: '', steps: '', servings: '', time: '', tags: '', notes: '', photoOnly: false, photoFileIds: [], picture: null, reading: false, newFiles: [] });
export function recipeEditHtml() {
  const x = st.rDraft;
  let top = '';
  if (x.mode === 'link' && !x.read) top = `<label class="stack"><span class="label">The recipe page's address</span><input class="input" id="rUrl" inputmode="url" placeholder="Paste it here" value="${esc(x.url)}" autocomplete="off" spellcheck="false"></label>
    <button class="btn main" data-act="rRead" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Reading…' : 'Read the recipe'}</button>
    <p class="muted small" style="margin:0">Lifehack opens the page and reads the recipe the way most recipe sites publish it. It doesn't keep the address anywhere but in your recipe.</p>`;
  if (x.mode === 'photo' && !x.read) top = x.reading ? '<section class="card"><p class="muted" style="margin:0">Reading the words on your phone… This can take a minute.</p></section>'
    : `<div class="row"><button class="btn2" data-act="rPhoto" data-k="camera">${icon('camera', 22)} Take a photo</button><button class="btn2" data-act="rPhoto" data-k="photo">Choose a photo</button></div>
    <p class="muted small" style="margin:0">A recipe card, a cookbook page or a magazine. Lifehack reads printed words right on your phone; nothing goes to an outside service. Handwriting usually can't be read: then tap <strong>Just keep the photo</strong>.</p>`;
  const form = x.read ? `${x.mode === 'photo' && !x.id ? `<div class="note" style="margin:0">${x.photoOnly ? 'Keeping the photo, with its title and tags, to read on screen. You can type it in later.' : 'Read from the photo. Check each line before you save.'}${x.photoOnly ? '' : ' <button class="link" data-act="rKeepPhoto">Just keep the photo</button>'}</div>` : ''}
    ${x.mode === 'link' && x.host && !x.id ? `<div class="note" style="margin:0">Read from ${esc(x.host)}. Check it, then Save.</div>` : ''}
    ${x.picture && !x.id ? '<p class="muted small" style="margin:0">The page’s picture comes too.</p>' : ''}
    <label class="stack"><span class="label">Title</span><input class="input" data-rf="title" value="${esc(x.title)}" autocomplete="off" maxlength="100"></label>
    ${x.photoOnly ? '' : `<label class="stack"><span class="label">Ingredients, one per line</span><textarea class="input" rows="7" data-rf="ingredients" placeholder="2 cups flour">${esc(x.ingredients)}</textarea></label>
    <label class="stack"><span class="label">Steps, one per line</span><textarea class="input" rows="7" data-rf="steps">${esc(x.steps)}</textarea></label>
    <div class="row"><label class="stack" style="flex:1"><span class="label">Serves</span><input class="input" data-rf="servings" value="${esc(x.servings)}" autocomplete="off" maxlength="30"></label><label class="stack" style="flex:1"><span class="label">Time</span><input class="input" data-rf="time" value="${esc(x.time)}" placeholder="1 hr" autocomplete="off" maxlength="30"></label></div>`}
    <label class="stack"><span class="label">Tags</span><input class="input" data-rf="tags" value="${esc(x.tags)}" placeholder="For example dessert, cake" autocomplete="off"></label>
    ${x.photoOnly && x.id ? '<button class="btn2" data-act="rTypeIn">Type it in now</button>' : ''}
    <button class="btn main" data-act="rSave">Save</button>` : '';
  return `<main class="screen">${top}${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}${form}<button class="btn2" data-act="rCancel">Cancel</button></main>`;
}
export function dessertLinkHtml() {
  const name = st.dLinkName, list = recipes.searchRecipes(st.recipes || [], '');
  const cur = dessertLinks()[name];
  return `<main class="screen"><p style="margin:0">Which recipe is ${esc(name)}?</p>
    <section class="card">${list.length ? list.map((r) => `<button class="evrow" data-act="dessertLinkPick" data-id="${esc(r.id)}" aria-pressed="${cur === r.id}"><span class="what">${esc(r.data.title)}<div class="muted small" style="font-weight:400">${esc(r.data.tags.join(', '))}</div></span>${cur === r.id ? `<span class="pill paid">${icon('check', 18)}</span>` : ''}</button>`).join('') : '<p class="muted" style="margin:0">No recipes yet. Add one in More → Food → Recipe box.</p>'}</section>
    ${cur ? '<button class="btn2" data-act="dessertLinkPick" data-id="">No recipe</button>' : ''}<button class="btn2" data-act="go" data-to="desserts">Cancel</button></main>`;
}
export const dessertLinks = () => st.dessertLinks || {};
// Reads a picked photo's words on the phone and splits them into the recipe's parts.
async function readRecipePhoto(file) {
  const x = st.rDraft;
  x.reading = true; render();
  let text = '';
  try { text = await photoText(new Blob([file.original || file.bytes])); } catch (e) { logProblem('Recipe photo: ' + e.message); }
  if (st.rDraft !== x) return;
  const t = recipes.splitRecipeText(text);
  Object.assign(x, { reading: false, read: true, title: t.title, ingredients: t.ingredients.join('\n'), steps: t.steps.join('\n'), photoOnly: !t.ingredients.length && !t.steps.length });
  if (x.photoOnly) st.msg = "Couldn't read words on that photo (handwriting usually can't be read). It's kept as a photo: give it a title and Save.";
  render();
}
// A recipe page's picture: fetched through the Worker, then shrunk and locked here before upload.
async function fetchRecipePicture(url) {
  try {
    const res = await fetch(API_URL + '/api/recipe/import', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await store.getMeta('token')}` }, body: JSON.stringify({ imageUrl: url }) });
    if (!res.ok || !/^image\//.test(res.headers.get('Content-Type') || '')) return null;
    const bytes = await shrinkPhoto(await res.blob());
    return { id: await store.putFile(bytes), kind: 'photo' };
  } catch { return null; }
}
export async function foodAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'food': await openFood(d.t); return true;
    case 'foodTab': st.foodTab = d.t; render(); return true;
    case 'gAdd': {
      const name = document.getElementById('gItem')?.value || '';
      const out = grocery.addToList(st.gItems, { name });
      if (out.error) { set({ msg: out.error }); return true; }
      if (out.already) { st.gText = ''; set({ msg: '' }); toast(`${out.already.data.name} is already on your list.`); return true; }
      await putItem(out.id, out.data); st.gText = ''; set({ msg: '' });
      document.getElementById('gItem')?.focus();
      return true;
    }
    case 'gSuggest':
    case 'gAgain': {
      const r = st.gItems.find((x) => x.id === d.id);
      if (!r) return true;
      const out = grocery.addToList(st.gItems, { name: r.data.name, qty: r.data.qty, note: r.data.note });
      if (out.data) await putItem(out.id, out.data);
      st.gText = ''; set({ msg: '' }); return true;
    }
    case 'gItemOpen': st.gItemId = d.id; set({ screen: 'gItem', msg: '' }); return true;
    case 'gItemSave': {
      const r = st.gItems.find((x) => x.id === st.gItemId);
      if (r) await putItem(r.id, { ...r.data, qty: document.getElementById('gQty').value.trim().slice(0, 30), note: document.getElementById('gNote').value.trim().slice(0, 80) });
      set({ screen: 'food' }); return true;
    }
    case 'gItemRemove': {
      const r = st.gItems.find((x) => x.id === st.gItemId), before = r.data;
      await putItem(r.id, grocery.cleared(before));
      set({ screen: 'food' });
      offerUndo(`Took ${before.name} off the list.`, async () => { await putItem(r.id, before); });
      return true;
    }
    case 'gCheck': {
      const r = st.gItems.find((x) => x.id === d.id);
      if (!r) return true;
      const before = r.data;
      if (before.status === 'got') { await putItem(r.id, grocery.uncheck(before)); render(); return true; }
      await putItem(r.id, grocery.checkOff(before, Date.now(), today()));
      offerUndo(`Got ${before.name}.`, async () => { await putItem(r.id, before); });
      return true;
    }
    case 'gClear': {
      const was = gListed().filter((r) => r.data.status === 'got').map((r) => ({ id: r.id, data: r.data }));
      for (const w of was) await putItem(w.id, grocery.cleared(w.data));
      offerUndo(`Cleared ${was.length} item${was.length === 1 ? '' : 's'} you got.`, async () => { for (const w of was) await putItem(w.id, w.data); });
      return true;
    }
    case 'gFewer': st.gSettings = { ...st.gSettings, fewerStops: !st.gSettings.fewerStops }; await store.put('grocery_settings', st.gSettings, { id: GROCERY_SETTINGS_ID }); render(); return true;
    case 'gSearch': {
      const again = st.gDeals && st.gDeals.weekStart === weekOfDeals();
      await busy(() => fetchDeals());
      if (pendingDeals()) poll(() => fetchDeals({ quiet: true }), 60 * 1000);
      if (again && !st.gDealsError) toast('Checked your list against this week’s deals again.');
      return true;
    }
    case 'gStoreOpen': st.gStoreId = d.c; set({ screen: 'gStore', msg: '' }); return true;
    case 'gStoresFold': st.gStoresOpen = !st.gStoresOpen; render(); return true;
    case 'gRule': await saveStores(grocery.setRule(st.gStores, st.gStoreId, d.r)); set({ msg: '' }); return true;
    case 'gUsual': {
      const out = grocery.makeUsual(st.gStores, st.gStoreId);
      if (out.error) { set({ msg: out.error }); return true; }
      await saveStores(out.stores); set({ msg: '' }); toast(`${grocery.chainName(st.gStoreId)} is now your usual store.`); return true;
    }
    case 'gStoreRemove': {
      const before = st.gStores, chain = st.gStoreId;
      await saveStores(grocery.removeStore(st.gStores, chain));
      set({ screen: 'food' });
      offerUndo(`Removed ${grocery.chainName(chain)}.`, async () => { await saveStores(before); });
      return true;
    }
    case 'gAddStoreOpen': set({ screen: 'gAddStore', msg: '' }); return true;
    case 'gStoreAdd': {
      const out = grocery.addStore(st.gStores, d.c);
      if (out.error) { toast(out.error); return true; }
      await saveStores(out.stores); set({ screen: 'food' });
      toast(`Added ${grocery.chainName(d.c)}.`);
      if (st.gDeals) fetchDeals({ quiet: true });
      return true;
    }
    // recipes
    case 'recipeOpen': await openRecipe(d.id); return true;
    case 'rToList': { const r = recipeById(st.recipeId); st.rPicked = r.data.ingredients.map((_, i) => i); set({ screen: 'recipeList' }); return true; }
    case 'rPick': { const i = Number(d.i); st.rPicked = st.rPicked.includes(i) ? st.rPicked.filter((x) => x !== i) : [...st.rPicked, i]; render(); return true; }
    case 'rListSave': {
      const r = recipeById(st.recipeId), add = recipes.ingredientsToAdd(r.data, st.rPicked, gListed().map((x) => x.data.name));
      for (const a of add) { const out = grocery.addToList(st.gItems, { ...a, fromRecipeId: r.id }); if (out.data) await putItem(out.id, out.data); }
      st.foodTab = 'groc'; set({ screen: 'food' }); toast(`Added ${add.length} to your list.`); return true;
    }
    case 'rNotesSave': {
      const r = recipeById(st.recipeId), notes = (document.getElementById('rNotes')?.value || '').trim().slice(0, 1000);
      const data = { ...r.data, notes }; await store.put('recipe', data, { id: r.id, from: st.recipeFrom }); r.data = data; st.recipeFrom = store.startFrom({}, r.id); toast('Saved.'); render(); return true;
    }
    case 'rAdd': st.rDraft = emptyRecipeDraft(d.m); set({ screen: 'recipeEdit', msg: '' }); return true;
    case 'rRead': {
      const x = st.rDraft, url = (document.getElementById('rUrl')?.value || x.url).trim();
      x.url = url;
      if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(url)) { set({ msg: 'Paste the whole address, starting with https://' }); return true; }
      let out;
      try { out = await busy(async () => account.api('/api/recipe/import', { method: 'POST', body: { url }, token: await store.getMeta('token') })); }
      catch (e) { set({ msg: e.code === 'no_recipe' || e.code === 'bad_url' ? NO_RECIPE : serverError(e) }); return true; }
      const r = out.recipe;
      Object.assign(x, { read: true, host: new URL(url).hostname, title: r.title, ingredients: r.ingredients.join('\n'), steps: r.steps.join('\n'), servings: r.servings, time: r.time });
      set({ msg: '' });
      if (r.imageUrl) { const pic = await fetchRecipePicture(r.imageUrl); if (pic && st.rDraft === x) { x.picture = pic; x.newFiles.push(pic.id); render(); } }
      return true;
    }
    case 'rPhoto': {
      const f = await addFile(d.k === 'camera' ? 'camera' : 'photo');
      if (!f) return true;
      const x = st.rDraft;
      for (const id of x.newFiles) await store.removeFile(id);
      x.newFiles = [f.id]; x.photoFileIds = [f.id]; st.msg = '';
      await readRecipePhoto(f); return true;
    }
    case 'rKeepPhoto': st.rDraft.photoOnly = true; set({ msg: '' }); return true;
    case 'rTypeIn': st.rDraft.photoOnly = false; render(); return true;
    case 'rCancel': {
      const x = st.rDraft;
      for (const id of x?.newFiles || []) await store.removeFile(id);
      st.rDraft = null;
      if (x?.id) await openRecipe(x.id); else { st.foodTab = 'recipes'; set({ screen: 'food', msg: '' }); }
      return true;
    }
    case 'rEdit': {
      const r = recipeById(st.recipeId).data;
      st.rDraft = { ...emptyRecipeDraft(r.source.kind === 'link' ? 'link' : r.source.kind === 'photo' ? 'photo' : 'type'), id: st.recipeId, read: true, url: r.source.url, title: r.title,
        ingredients: r.ingredients.map((i) => i.text).join('\n'), steps: r.steps.join('\n'), servings: r.servings, time: r.time, tags: r.tags.join(', '), notes: r.notes,
        photoOnly: r.photoOnly && !r.ingredients.length && !r.steps.length, photoFileIds: r.photoFileIds || [], picture: r.picture || null };
      store.startFrom(st.rDraft, st.recipeId);
      set({ screen: 'recipeEdit', msg: '' }); return true;
    }
    case 'rSave': {
      const x = st.rDraft;
      const { recipe, error } = recipes.cleanRecipe({ ...x, source: { kind: x.mode === 'type' ? 'typed' : x.mode, url: x.url } });
      if (error) { set({ msg: error }); return true; }
      const before = x.id ? recipeById(x.id)?.data : null;
      const id = await store.put('recipe', recipe, x.id ? { id: x.id, from: x } : {});
      // A photo the recipe no longer uses (replaced by a new one) is removed.
      for (const f of photos.droppedFiles('recipe', before, recipe)) await store.removeFile(f);
      st.recipes = [...st.recipes.filter((r) => r.id !== id), { id, table: 'recipe', data: recipe }];
      st.rDraft = null; st.foodTab = 'recipes';
      sendFilesNow(await store.getMeta('token'));
      await openRecipe(id); toast(x.id ? 'Saved.' : `Saved ${recipe.title}.`);
      return true;
    }
    case 'rDelete': {
      const r = recipeById(st.recipeId);
      await store.remove(r.id); st.recipes = st.recipes.filter((x) => x.id !== r.id);
      st.foodTab = 'recipes'; set({ screen: 'food' });
      // Its photos stay until the undo is gone, so Undo brings everything back.
      offerUndo(`Deleted ${r.data.title}.`, async () => { await store.put('recipe', r.data, { id: r.id }); st.recipes.push(r); }, { files: photos.filesOf('recipe', r.data) });
      return true;
    }
    case 'dessertLinkOpen': st.dLinkName = d.n; set({ screen: 'dessertLink' }); return true;
    case 'dessertLinkPick': {
      const links = { ...dessertLinks() };
      if (d.id) links[st.dLinkName] = d.id; else delete links[st.dLinkName];
      await saveDessertLinks(links); set({ screen: 'desserts' }); return true;
    }
    default: return false;
  }
}

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadFood,
  screens: {
    food: { tab: 'more', draw: () => withMenu('Food', 'cart', foodHtml(), 'more') },
    gItem: { tab: 'more', draw: () => withMenu((st.gItems || []).find((x) => x.id === st.gItemId)?.data.name || 'Item', 'cart', gItemHtml(), 'food') },
    gStore: { tab: 'more', draw: () => withMenu(grocery.chainName(st.gStoreId), 'cart', gStoreHtml(), 'food') },
    gAddStore: { tab: 'more', draw: () => withMenu('Add a store', 'cart', gAddStoreHtml(), 'food') },
    recipe: { tab: 'more', draw: () => withMenu(recipeById(st.recipeId)?.data.title || 'Recipe', 'book', recipeHtml(), 'food') },
    recipeList: { tab: 'more', draw: () => withMenu('Add to my list', 'cart', recipeListToAddHtml(), 'recipe') },
    recipeEdit: { tab: 'more', draw: () => withMenu(st.rDraft?.id ? 'Edit recipe' : ({ link: 'From a link', photo: 'From a photo', type: 'Type it' })[st.rDraft?.mode] || 'Add a recipe', 'book', recipeEditHtml(), null) },
    dessertLink: { tab: 'more', draw: () => withMenu('Link a recipe', 'cake', dessertLinkHtml(), 'desserts') },
  },
  // Its other taps: true when one was handled.
  act: foodAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['gAdd', 'gSuggest', 'gAgain', 'gItemSave', 'gItemRemove', 'gCheck', 'gClear', 'gRule', 'gUsual', 'gStoreRemove', 'gStoreAdd', 'gFewer', 'rListSave', 'rAdd', 'rSave', 'rDelete', 'rEdit', 'rNotesSave', 'dessertLinkPick', 'gAddStoreOpen', 'rToList', 'dessertLinkOpen'],
};
