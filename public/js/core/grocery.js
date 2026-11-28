// Groceries (Phase 7): her shopping list, her stores and their rules, and the store plan that
// splits the list into one short list per store using this week's deals.
//
// Deals are shared data (each store's weekly ad, found by the Worker's weekly AI search). Her
// list never leaves her phones: the phone matches it against the saved deals here (Fix 4).
// Only deals have prices. An item with no allowed deal goes to her usual store.
//
// Records (encrypted like everything else):
//   grocery_item:     { name, qty, note, status: 'need' | 'got' | 'past', gotAt (ms), gotDay,
//                       timesBought, lastBought (YYYY-MM-DD), fromRecipeId }
//                     One record per item name, kept after she buys it ('past'), so Add an item
//                     can suggest it again with its quantity and note from last time.
//   grocery_store:    { chain, rule: 'any' | 'deals' | 'bogo', usual, order }
//   grocery_settings: { fewerStops }
// A deal (from the Worker): { name, price, unit, tag: 'Sale' | 'BOGO' | 'Rollback', saves, wording }

export const CHAINS = [
  { id: 'walmart', name: 'Walmart', src: 'Rollbacks' },
  { id: 'publix', name: 'Publix', src: 'weekly ad' },
  { id: 'foodcity', name: 'Food City', src: 'weekly ad' },
  { id: 'aldi', name: 'Aldi', src: 'weekly ad' },
  { id: 'dollargeneral', name: 'Dollar General', src: 'weekly ad' },
];
export const chainName = (id) => CHAINS.find((c) => c.id === id)?.name || id;
export const RULES = [
  { id: 'any', label: 'Anything', text: 'Any deal here counts.' },
  { id: 'deals', label: 'Deals only', text: 'Any deal here counts, but this is never your usual store.' },
  { id: 'bogo', label: 'BOGO only', text: 'Only buy-one-get-one deals here.' },
];
export const ruleLabel = (id) => RULES.find((r) => r.id === id)?.label || 'Anything';
export const FEWER_STOPS_UNDER = 1; // dollars: a lone deal saving less than this moves
export const REGULAR_AFTER = 3;      // bought this many times: it's in Buy again

// Her 4 stores to start (Jen, Nov 28): Walmart is the usual store.
export const DEFAULT_STORES = [
  { chain: 'walmart', rule: 'any', usual: true, order: 0 },
  { chain: 'publix', rule: 'any', usual: false, order: 1 },
  { chain: 'foodcity', rule: 'any', usual: false, order: 2 },
  { chain: 'aldi', rule: 'any', usual: false, order: 3 },
];

// ---------- names and words ----------
export const cleanName = (s) => String(s || '').trim().replace(/\s+/g, ' ').slice(0, 60);
export const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const nameKey = (s) => words(s).join(' ');
const STOP = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'with', 'for', 'fresh', 'my', 'some', 'store', 'brand', 'each', 'per', 'lb', 'lbs', 'oz', 'ct', 'pk', 'pack']);
// One word's plain form: lowercase, and "tomatoes" / "berries" / "eggs" → "tomato" / "berry" / "egg".
function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 4 && /(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
export function words(s) {
  return String(s || '').toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9]+/).filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)).map(stem);
}

// ---------- the list ----------
export function cleanItem({ name, qty, note }) {
  const n = capitalize(cleanName(name));
  if (!n) return { error: 'Type the item first.' };
  return { item: { name: n, qty: String(qty || '').trim().slice(0, 30), note: String(note || '').trim().slice(0, 80) } };
}
export const onList = (recs) => recs.filter((r) => r.data.status === 'need' || r.data.status === 'got');
export const findByName = (recs, name) => recs.find((r) => nameKey(r.data.name) === nameKey(name)) || null;

// Adding: an item she had before comes back with its record (and history); one already on the
// list isn't added twice. (A suggestion passes its quantity and note from last time.) Returns { data, id } to save, or { already } with the record.
export function addToList(recs, { name, qty, note, fromRecipeId }) {
  const { item, error } = cleanItem({ name, qty, note });
  if (error) return { error };
  const had = findByName(recs, item.name);
  if (had && had.data.status !== 'past') return { already: had };
  const base = had ? had.data : { timesBought: 0, lastBought: '' };
  return { id: had?.id, data: { ...base, name: had ? base.name : item.name, qty: item.qty, note: item.note, status: 'need', gotAt: 0, gotDay: '', fromRecipeId: fromRecipeId || null } };
}

// Suggestions as she types: things she has bought before (most often first), not on the list.
export function suggestions(recs, text, max = 5) {
  const q = String(text || '').trim().toLowerCase();
  if (!q) return [];
  const qk = nameKey(q);
  return recs.filter((r) => r.data.status === 'past')
    .map((r) => {
      const n = r.data.name.toLowerCase();
      const rank = n.startsWith(q) ? 0 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 1 : (qk && nameKey(n).includes(qk)) ? 2 : -1;
      return { r, rank };
    })
    .filter((x) => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || (b.r.data.timesBought || 0) - (a.r.data.timesBought || 0) || a.r.data.name.localeCompare(b.r.data.name))
    .slice(0, max).map((x) => x.r);
}

// Buy again: her regular items (bought 3 or more times) that aren't on the list now.
export const buyAgain = (recs) => recs.filter((r) => r.data.status === 'past' && (r.data.timesBought || 0) >= REGULAR_AFTER)
  .sort((a, b) => (b.data.timesBought || 0) - (a.data.timesBought || 0) || a.data.name.localeCompare(b.data.name));

// Checking an item off in the store, and Undo.
export const checkOff = (data, now, day) => ({ ...data, status: 'got', gotAt: now, gotDay: day, timesBought: (data.timesBought || 0) + 1, lastBought: day });
export const uncheck = (data, before) => ({ ...data, status: 'need', gotAt: 0, gotDay: '', timesBought: before?.timesBought ?? Math.max(0, (data.timesBought || 1) - 1), lastBought: before?.lastBought ?? data.lastBought });
// Clear what I got (or the next morning, by itself): the item leaves the list but is remembered.
export const cleared = (data) => ({ ...data, status: 'past', gotAt: 0, gotDay: '', fromRecipeId: null });
// Anything still checked the morning after: these records clear by themselves.
export const toClearByMorning = (recs, today) => recs.filter((r) => r.data.status === 'got' && r.data.gotDay && r.data.gotDay < today);

// ---------- her stores ----------
export const sortStores = (stores) => [...stores].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export function usualStore(stores) {
  const s = sortStores(stores);
  return s.find((x) => x.usual && x.rule !== 'deals') || s.find((x) => x.rule !== 'deals') || null;
}
// A rule change: a Deals only store can't stay the usual store, so the next store that can takes over.
export function setRule(stores, chain, rule) {
  let out = stores.map((s) => (s.chain === chain ? { ...s, rule, usual: rule === 'deals' ? false : s.usual } : s));
  if (!out.some((s) => s.usual)) { const u = usualStore(out); if (u) out = out.map((s) => ({ ...s, usual: s.chain === u.chain })); }
  return out;
}
export function makeUsual(stores, chain) {
  const s = stores.find((x) => x.chain === chain);
  if (!s) return { error: 'Add this store first.' };
  if (s.rule === 'deals') return { error: `${chainName(chain)} is set to Deals only, so it can't be your usual store. Change its rule first.` };
  return { stores: stores.map((x) => ({ ...x, usual: x.chain === chain })) };
}
export function addStore(stores, chain) {
  if (!CHAINS.some((c) => c.id === chain)) return { error: 'Lifehack can’t search that store yet.' };
  if (stores.some((s) => s.chain === chain)) return { error: `${chainName(chain)} is already one of your stores.` };
  const order = Math.max(-1, ...stores.map((s) => s.order ?? 0)) + 1;
  const out = [...stores, { chain, rule: 'any', usual: false, order }];
  return { stores: usualStore(out) && !out.some((s) => s.usual) ? out.map((s) => ({ ...s, usual: s.chain === usualStore(out).chain })) : out };
}
export function removeStore(stores, chain) {
  let out = stores.filter((s) => s.chain !== chain);
  if (!out.some((s) => s.usual)) { const u = usualStore(out); if (u) out = out.map((s) => ({ ...s, usual: s.chain === u.chain })); }
  return out;
}

// ---------- deals ----------
export const effPrice = (deal) => (deal.tag === 'BOGO' ? deal.price / 2 : deal.price); // a BOGO counts as half price
export const allowed = (store, deal) => (store.rule === 'bogo' ? deal.tag === 'BOGO' : true);

// Does this deal match the item? Every word of the item has to be in the deal's name (exact), or
// in the ad's own wording (loose). A name with many other words is loose too, so the app shows
// the ad's words for her to judge. Returns null, { loose: false } or { loose: true }.
export function matchDeal(itemName, deal) {
  const iw = words(itemName);
  if (!iw.length) return null;
  const dn = new Set(words(deal.name));
  if (iw.every((w) => dn.has(w))) return { loose: dn.size - iw.length > 3 };
  const dw = new Set([...dn, ...words(deal.wording)]);
  if (iw.every((w) => dw.has(w))) return { loose: true };
  return null;
}

// The best allowed deal for an item at each of her stores: [{ chain, deal, loose }], best first.
export function dealsFor(itemName, stores, dealsByChain) {
  const out = [];
  for (const s of stores) {
    const list = dealsByChain?.[s.chain] || [];
    let best = null;
    for (const d of list) {
      if (!(d.price > 0) || !allowed(s, d)) continue;
      const m = matchDeal(itemName, d);
      if (!m) continue;
      if (!best || effPrice(d) < effPrice(best.deal) || (effPrice(d) === effPrice(best.deal) && best.loose && !m.loose)) best = { chain: s.chain, deal: d, loose: m.loose };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => effPrice(a.deal) - effPrice(b.deal) || (a.loose - b.loose));
}

// The store plan: every item on the list (still needed or checked off) goes to one store.
// Returns { groups: [{ chain, items: [{ rec, deal, loose, moved }] }], noDeal: [names], usual }.
// Groups follow her stores' order; empty ones are left out.
export function storePlan({ items, stores, deals, fewerStops = false }) {
  const mine = sortStores(stores);
  const usual = usualStore(mine);
  const pick = new Map(), noDeal = [];
  for (const rec of items) {
    const best = dealsFor(rec.data.name, mine, deals)[0];
    if (best) pick.set(rec, { chain: best.chain, deal: best.deal, loose: best.loose, moved: false });
    else { pick.set(rec, { chain: usual?.chain || null, deal: null, loose: false, moved: false }); noDeal.push(rec.data.name); }
  }
  if (fewerStops) {
    // A deal that's alone at a store and saves under $1 is bought at a store she's already going to.
    const counts = {};
    for (const p of pick.values()) counts[p.chain] = (counts[p.chain] || 0) + 1;
    for (const [rec, p] of pick) {
      if (!p.deal || counts[p.chain] !== 1 || !(p.deal.saves >= 0) || p.deal.saves >= FEWER_STOPS_UNDER) continue;
      const others = mine.filter((s) => s.chain !== p.chain && counts[s.chain] > 0);
      const to = (usual && counts[usual.chain] > 0 && usual.chain !== p.chain) ? usual : others.sort((a, b) => counts[b.chain] - counts[a.chain])[0];
      if (!to) continue;
      const there = dealsFor(rec.data.name, [to], deals)[0];
      counts[p.chain]--; counts[to.chain]++;
      pick.set(rec, { chain: to.chain, deal: there?.deal || null, loose: !!there?.loose, moved: true });
    }
  }
  const groups = mine.map((s) => ({ chain: s.chain, items: items.filter((r) => pick.get(r).chain === s.chain).map((rec) => ({ rec, ...pick.get(rec) })) })).filter((g) => g.items.length);
  const homeless = items.filter((r) => !pick.get(r).chain);
  if (homeless.length) groups.push({ chain: null, items: homeless.map((rec) => ({ rec, ...pick.get(rec) })) });
  return { groups, noDeal, usual: usual?.chain || null };
}

// How many of her items matched at each store, for the Worker's search order ("walmart:2,aldi:1").
export function matchedCounts(plan) {
  return plan.groups.filter((g) => g.chain).map((g) => [g.chain, g.items.filter((i) => i.deal).length]).filter(([, n]) => n > 0);
}

// "$1.99/lb", "$4.99"
export const priceText = (deal) => `$${Number(deal.price).toFixed(2)}${deal.unit ? (deal.unit.startsWith('/') ? deal.unit : '/' + deal.unit) : ''}`;
