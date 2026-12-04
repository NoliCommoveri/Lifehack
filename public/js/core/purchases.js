// Big purchases (Phase 12, session C2, docs/CAR-AND-PURCHASES-PLAN.md): a fridge, a washer, a TV,
// a mattress. When and where she bought it, the price, the model and serial, the warranty and any
// protection plans, photos and the manual, and which card or envelope she paid with. Plain math,
// no screen code; the app and the prototype both use it.
//
// Record (table 'purchases', encrypted and synced, one record per thing):
//   { what, kind, brand, model, serial, bought: date | '', boughtYear: 'YYYY' | '' (I don't remember the day),
//     from, price: number | '', paidWith: text, env: envelope id | '',
//     warranty: { months } | { ends } | null (the maker's), plans: [{ id, company, number, phone, ends, cost }],
//     photos: [{ id, kind, what: 'item' | 'receipt' | 'label' }], manual: { url } | { file: { id, kind } } | null,
//     note, remind: bool (tell me before a warranty ends), told: [end date] (asked once each), gone: '' | date, goneHow,
//     tx?: the card charge it came from (C3, core/keep.js) }
// Its photos and plans have ids, so two phones changing it at once keep both (core/merge.js).
// Bought in the last 60 days with a price, it has an expense (table 'expenses', id buyExpenseId(id))
// with kind 'Big purchase', shown in Money → Spending under Big purchases, and paid from an
// envelope it takes the cash out (Jen, Nov 30). Older things are records only.
import { addDays, daysBetween, localToUtc, mdy } from './dates.js';
import { addMonths, readAmount } from './money.js';
import { cleanKept } from './keep.js';

export const BUY_KINDS = ['Appliance', 'Electronics', 'Furniture', 'Tools', 'Other'];
export const BUY_PHOTO = [['item', 'The item'], ['receipt', 'The receipt'], ['label', 'The label']];
export const BUY_GONE = ['Sold', 'Broke', 'Given away'];
export const BUY_YEARS = [12, 24, 36]; // the maker's warranty: 1, 2 or 3 years
export const BUY_NEW_DAYS = 60; // bought this recently, the price counts as spending
export const BUY_WARN_DAYS = 30; // told this many days before a warranty ends

const bText = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const bIsDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const bR2 = (n) => Math.round(n * 100) / 100;
const bAmount = (v) => (String(v ?? '').trim() === '' ? null : bR2(readAmount(v)));

export const buyExpenseId = (purchaseId) => 'buyx-' + purchaseId;
export const newPlanId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function emptyPurchase() {
  return { what: '', kind: '', brand: '', model: '', serial: '', bought: '', boughtYear: '', from: '', price: '', paidWith: '', env: '', warranty: null, plans: [], photos: [], manual: null, note: '', remind: true, told: [], gone: '', goneHow: '' };
}

// What she typed: { purchase } or { error }. Only what it is is needed.
export function cleanPurchase(p, today) {
  const what = bText(p.what, 40);
  if (!what) return { error: 'Type what it is, like Fridge.' };
  if (p.bought && (!bIsDate(p.bought) || p.bought > today)) return { error: 'Pick the day you bought it: today or a day before.' };
  const boughtYear = p.bought ? '' : String(p.boughtYear ?? '').replace(/\D/g, '').slice(0, 4);
  if (boughtYear && (Number(boughtYear) < 1950 || boughtYear > today.slice(0, 4))) return { error: 'Check the year you bought it. It looks wrong.' };
  const price = bAmount(p.price);
  if (price != null && !(price >= 0 && price < 1000000)) return { error: 'Type the price in dollars, like 849.99, or leave it empty.' };
  let warranty = null;
  const w = p.warranty || null;
  if (w?.ends) { if (!bIsDate(w.ends)) return { error: 'Pick the day the warranty ends.' }; warranty = { ends: w.ends }; }
  else if (w?.months) {
    const m = Number(w.months);
    if (!(Number.isInteger(m) && m >= 1 && m <= 240)) return { error: 'Type the warranty in months or years.' };
    warranty = { months: m };
  }
  const plans = [];
  for (const x of p.plans || []) {
    const company = bText(x.company, 40), number = bText(x.number, 40), phone = bText(x.phone, 20), cost = bAmount(x.cost);
    if (!company && !number && !phone && !x.ends && cost == null) continue; // an empty one she opened and left
    if (x.ends && !bIsDate(x.ends)) return { error: 'Pick the day the protection plan ends.' };
    if (cost != null && !(cost >= 0 && cost < 100000)) return { error: 'Type what the plan cost in dollars, or leave it empty.' };
    plans.push({ id: x.id || newPlanId(), company, number, phone, ends: x.ends || '', cost: cost || '' });
  }
  const m = p.manual || null;
  const url = m?.url ? bText(m.url, 300) : '';
  if (url && !/^https?:\/\/\S+\.\S+/i.test(url)) return { error: 'The manual’s link should start with https://, or leave it empty.' };
  const manual = m?.file?.id ? { file: { id: m.file.id, kind: m.file.kind || 'pdf' } } : url ? { url } : null;
  const env = price ? (p.env || '') : '';
  return { purchase: {
    what, kind: BUY_KINDS.includes(p.kind) ? p.kind : '', brand: bText(p.brand, 40), model: bText(p.model, 40), serial: bText(p.serial, 40),
    bought: p.bought || '', boughtYear, from: bText(p.from, 60), price: price == null ? '' : price, paidWith: bText(p.paidWith, 40), env,
    warranty, plans, photos: (p.photos || []).filter((x) => x?.id).map((x) => ({ id: x.id, kind: x.kind || 'photo', what: BUY_PHOTO.some(([k]) => k === x.what) ? x.what : 'item' })),
    manual, note: bText(p.note, 300), remind: p.remind !== false, told: [...new Set((p.told || []).filter(bIsDate))],
    gone: bIsDate(p.gone) ? p.gone : '', goneHow: bIsDate(p.gone) && BUY_GONE.includes(p.goneHow) ? p.goneHow : '',
    ...(cleanKept(p.tx) ? { tx: cleanKept(p.tx) } : {}),
  } };
}

// When it was bought, in words: "03/14/2025", "2019", or ''.
export const boughtText = (p) => (p.bought ? mdy(p.bought) : p.boughtYear || '');
// "03/2025"
const buyMonthYear = (iso) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

// The day the maker's warranty ends, or '' (months need a full Bought on day).
export function makerEnds(p) {
  if (p.warranty?.ends) return p.warranty.ends;
  if (p.warranty?.months && p.bought) return addMonths(p.bought, p.warranty.months);
  return '';
}
// Every end date it has: [{ which: 'maker' | plan id, name, ends }].
export function endsOf(p) {
  const out = [], m = makerEnds(p);
  if (m) out.push({ which: 'maker', name: 'warranty', ends: m });
  for (const x of p.plans || []) if (x.ends) out.push({ which: x.id, name: x.company ? `${x.company} plan` : 'protection plan', ends: x.ends });
  return out;
}
// Covered until the latest end date, or ended: { until, ended } or null when it has none.
export function coverage(p, today) {
  const ends = endsOf(p).map((x) => x.ends).sort();
  if (!ends.length) return null;
  const until = ends[ends.length - 1];
  return { until, ended: until < today };
}
export const coverText = (c) => (!c ? '' : c.ended ? 'Warranty ended' : `Covered until ${mdy(c.until)}`);

// Warranties ending within 30 days that she hasn't been told about: [{ id, p, which, name, ends, days }], soonest first.
export function endingSoon(purchases, today) {
  const out = [];
  for (const r of purchases) {
    const p = r.data;
    if (p.gone || p.remind === false) continue;
    for (const x of endsOf(p)) {
      const days = daysBetween(today, x.ends);
      if (days < 0 || days > BUY_WARN_DAYS || (p.told || []).includes(x.ends)) continue;
      out.push({ id: r.id, p, ...x, days });
    }
  }
  return out.sort((a, b) => a.ends.localeCompare(b.ends));
}
// "Your dishwasher's warranty ends 03/03/2027."
export function endingText(x) {
  const thing = /^[A-Z][a-z]/.test(x.p.what) ? x.p.what[0].toLowerCase() + x.p.what.slice(1) : x.p.what;
  return `Your ${thing}’s ${x.name} ends ${mdy(x.ends)}.`;
}
// Phone reminders (Fix 3) at 9 am, 30 days before each end date, for the next `days` days. The
// text is generic on purpose, because it passes through Lifehack's server.
export function warrantyPushes(purchases, today, timeZone, now = Date.now(), days = 30) {
  const out = [];
  for (const r of purchases) {
    const p = r.data;
    if (p.gone || p.remind === false) continue;
    for (const x of endsOf(p)) {
      if ((p.told || []).includes(x.ends)) continue;
      const fire = addDays(x.ends, -BUY_WARN_DAYS);
      if (fire < today || fire > addDays(today, days)) continue;
      const at = localToUtc(fire, '09:00', timeZone);
      if (at < now) continue;
      out.push({ at, text: 'A warranty is ending soon', tag: `buy-${r.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${x.ends.replace(/-/g, '')}` });
    }
  }
  return out;
}

// The expense its price makes (Jen, Nov 30): bought in the last 60 days, with a price. A plan's cost is added.
// `already`: it has one from when it was new, so changing it later keeps it (with the new amount).
export function purchaseExpense(id, p, today, already = false) {
  if (!p.bought) return null;
  if (!already && daysBetween(p.bought, today) > BUY_NEW_DAYS) return null;
  const amount = bR2((Number(p.price) || 0) + (p.plans || []).reduce((t, x) => t + (Number(x.cost) || 0), 0));
  if (!(amount > 0)) return null;
  const plan = (p.plans || []).some((x) => Number(x.cost) > 0);
  return { purchase: id, date: p.bought, title: [p.what, p.from].filter(Boolean).join(' · ').slice(0, 80), kind: 'Big purchase', amount, note: plan ? 'With the protection plan' : '', file: (p.photos || []).find((x) => x.what === 'receipt') || null, ...(p.env ? { env: p.env } : {}) };
}

// Stores she's bought from, most recent first, each once.
export function storesUsed(purchases) {
  const seen = new Set(), out = [];
  for (const r of [...purchases].sort((a, b) => (b.data.bought || b.data.boughtYear).localeCompare(a.data.bought || a.data.boughtYear))) {
    const s = r.data.from; if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase()); out.push(s);
  }
  return out;
}

// Search (its own, Jen, Nov 30): every word she types is somewhere in the item.
export function searchPurchases(purchases, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return purchases;
  return purchases.filter((r) => {
    const d = r.data, hay = [d.what, d.kind, d.brand, d.model, d.serial, d.from, d.note, d.paidWith, boughtText(d), ...(d.plans || []).map((x) => `${x.company} ${x.number}`)].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
// Newest first (things with no day last).
const byNewest = (a, b) => (b.data.bought || b.data.boughtYear || '').localeCompare(a.data.bought || a.data.boughtYear || '') || a.data.what.localeCompare(b.data.what);
// Her things by Kind, only kinds she's used, in BUY_KINDS order ("Other" for no kind): [{ kind, list }].
export function byKind(purchases) {
  const live = purchases.filter((r) => !r.data.gone);
  return BUY_KINDS.map((kind) => ({ kind, list: live.filter((r) => (r.data.kind || 'Other') === kind).sort(byNewest) })).filter((g) => g.list.length);
}
export const goneOnes = (purchases) => purchases.filter((r) => r.data.gone).sort((a, b) => b.data.gone.localeCompare(a.data.gone));

// "Lowe's · 03/2025 · covered until 03/2027"
export function rowText(p, today) {
  const c = coverage(p, today);
  return [p.from, p.bought ? buyMonthYear(p.bought) : p.boughtYear, c ? (c.ended ? 'warranty ended' : `covered until ${buyMonthYear(c.until)}`) : ''].filter(Boolean).join(' · ');
}
// More's tile line: a warranty ending, or how many she keeps.
// What she's spent on big purchases, gone ones too (Things I Own's overview, Jen, Dec 4):
// every price and every protection plan's cost.
export function totalSpent(purchases) {
  const n = (v) => (typeof v === 'number' && v > 0 ? v : 0);
  return bR2(purchases.reduce((t, r) => t + n(r.data.price) + (r.data.plans || []).reduce((u, x) => u + n(x.cost), 0), 0));
}
export function buyTileText(purchases, today) {
  const e = endingSoon(purchases, today)[0];
  if (e) return `${e.p.what} warranty ends ${e.days === 0 ? 'today' : e.days === 1 ? 'tomorrow' : `in ${e.days} days`}`;
  const n = purchases.filter((r) => !r.data.gone).length;
  return n ? `${n} kept` : 'Add a big purchase';
}
