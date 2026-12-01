// Car and big purchases, session C3 (docs/CAR-AND-PURCHASES-PLAN.md, "C3 in detail"): keeping a
// big purchase or a car service straight from a card charge, and the one-time offer on Today for
// charges of $300 or more. Plain math, no screen code; the app and the prototype both use it.
//
// Charges come in as accounts, the shape core/moves.js reads, plus the name she sees for each
// account and each charge's tidied store name:
//   [{ id, label ("Discover ••4417"), kind, tx: [{ id, amount (money out is negative), desc, name, day, pending }] }]
// A charge is 'account|charge'.
//
// The copy a purchase or service keeps of its charge (`tx`) is the one bills already keep
// (moves.savedCharge), plus the store name and the account's name, so its page reads right after
// the bank's list has moved on: { key, acct, amount (signed, as the bank shows it), day, pending?,
// desc, label }. It's never refreshed from the bank. A pending charge that posts under a new id is
// still found (moves.findSaved).
//
// "Never ask again" for the offer: one record per charge in table 'purchaseOfferSeen', { tx }, so a
// No thanks on one phone is gone from both.
import { addDays, daysBetween, mdy } from './dates.js';
import { findSaved, heldBy, isSaved, savedCharge } from './moves.js';

export const OFFER_MIN = 300;  // Jen, Nov 30: a charge this big is offered once
export const OFFER_DAYS = 10;  // offered for this many days after the charge, then let go quietly
export const FIND_DAYS = 7;    // Find it in my card charges: this many days either side of Bought on
export const FIND_MAX = 4;

const kR2 = (n) => Math.round(n * 100) / 100;
const kText = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const kUsd = (v) => '$' + Number(v || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// Money out that's never a purchase: a payment to a card, a move, a check, cash, a fee.
const NOT_BOUGHT = /PAYMENT|TRANSFER|\bXFER\b|E-?PAY|AUTOPAY|ZELLE|VENMO|CASH ?APP|\bCHECK\b|WITHDRAWAL|\bATM\b|DEPOSIT|INTEREST|\bFEE\b/i;

// The copy kept with a purchase or service. t: a charge in the accounts shape.
export function keepCopy(acct, t, label) {
  return { ...savedCharge(acct.id || acct, t), desc: kText(t.name || t.desc, 60), label: kText(label ?? acct.label, 60) };
}
// What a saved record holds, checked: the copy, or null.
export function cleanKept(x) {
  if (!isSaved(x)) return null;
  return { key: x.key, acct: x.acct, amount: kR2(x.amount), day: x.day, ...(x.pending ? { pending: true } : {}), desc: kText(x.desc, 60), label: kText(x.label, 60) };
}
// "From your Discover ••4417: 12/01 · Lowe's · $849.00"
export const keptLine = (x) => `From your ${x.label || 'card'}: ${mdy(x.day).slice(0, 5)} · ${x.desc} · ${kUsd(Math.abs(x.amount))}`;
// A charge as a button's words: "12/01 · Lowe's · $849.00"
export const chargeText = (c) => `${mdy(c.day).slice(0, 5)} · ${c.name} · ${kUsd(c.amount)}`;

// ---- what's kept ----
// Every purchase and service that keeps a charge: [{ tx, kind: 'buy' | 'svc', id, what }].
export function keptOf(purchases = [], services = []) {
  return [
    ...purchases.filter((r) => isSaved(r.data?.tx)).map((r) => ({ tx: r.data.tx, kind: 'buy', id: r.id, what: r.data.what })),
    ...services.filter((r) => isSaved(r.data?.tx)).map((r) => ({ tx: r.data.tx, kind: 'svc', id: r.id, what: (r.data.what || []).join(', ') })),
  ];
}
// The charges they hold now, as { 'account|charge': kept }.
export function keptNow(kept, accounts = [], held = new Set()) {
  const now = findSaved(kept.map((k) => k.tx), accounts, held), out = {};
  for (const k of kept) { const key = now.get(k.tx.key); if (key && !out[key]) out[key] = k; }
  return out;
}
// The charges they hold, for the one list of charges already used (bills, checks, moves, ATM cash).
export const keptKeys = (kept, accounts, held = new Set()) => heldBy(kept.map((k) => k.tx), accounts, held);
// "Kept: Fridge", "Car service: Oil change"
export const keptText = (k) => (k.kind === 'buy' ? `Kept: ${k.what}` : `Car service: ${k.what}`);
// Another purchase or service that kept the same charge (two phones at once): its words, or ''.
export function alsoKept(kept, kind, id, tx) {
  const o = tx && kept.find((k) => !(k.kind === kind && k.id === id) && k.tx.key === tx.key);
  return o ? (o.kind === 'buy' ? `Also kept as ${o.what}` : `Also kept as car service: ${o.what}`) : '';
}

// ---- one charge ----
// The charge with this key, ready for a form: { key, acct, label, amount (positive), day, pending, desc, name, copy } or null.
export function chargeAt(accounts, key) {
  for (const a of accounts) for (const t of a.tx) {
    if (a.id + '|' + t.id !== key) continue;
    return { key, acct: a.id, label: a.label, kind: a.kind, amount: kR2(-t.amount), day: t.day, pending: !!t.pending, desc: t.desc, name: t.name || t.desc, copy: keepCopy(a, t, a.label) };
  }
  return null;
}
// Money out that could be something she bought (not a payment, a move, a check or cash).
export const couldBeBought = (t) => t.amount < 0 && !NOT_BOUGHT.test(String(t.desc || ''));

// ---- the offer on Today (Jen, Nov 30: $300, once) ----
// Charges of $300 or more from the last 10 days, from the day C3 first opened on her phone
// (`since`), that nothing has claimed (`held`: bills, checks, moves, ATM cash, second tithe, paychecks,
// purchases and services) and she hasn't answered (`seen`: the saved copies). Oldest first.
export function offersOf(accounts = [], { today, since, held = new Set(), seen = [] } = {}) {
  if (!since) return [];
  const done = heldBy(seen, accounts, held), out = [];
  for (const a of accounts) for (const t of a.tx) {
    const key = a.id + '|' + t.id;
    if (!(t.amount <= -OFFER_MIN) || !couldBeBought(t) || held.has(key) || done.has(key)) continue;
    if (t.day > today || t.day < addDays(today, -OFFER_DAYS) || t.day < since) continue;
    out.push(chargeAt([a], key));
  }
  return out.sort((x, y) => x.day.localeCompare(y.day) || x.key.localeCompare(y.key));
}

// ---- Find it in my card charges ----
// One account's money out from 7 days before Bought on to 7 days after (not after today), within
// 10% of the price when there is one, that nothing has claimed. Closest first, at most 4.
export function chargesFor(acct, { on = '', price = '', today, held = new Set() } = {}) {
  if (!acct) return [];
  const p = Number(String(price).replace(/[$,\s]/g, '')) || 0;
  const near = (c) => (on ? Math.abs(daysBetween(c.day, on)) : 0);
  return acct.tx.map((t) => chargeAt([acct], acct.id + '|' + t.id))
    .filter((c) => c.amount > 0 && c.day <= today && couldBeBought({ amount: -c.amount, desc: c.desc }) && !held.has(c.key)
      && (!on || near(c) <= FIND_DAYS) && (!p || Math.abs(c.amount - p) <= Math.max(1, p * 0.1)))
    .sort((x, y) => (p ? Math.abs(x.amount - p) - Math.abs(y.amount - p) : 0) || near(x) - near(y) || y.day.localeCompare(x.day))
    .slice(0, FIND_MAX);
}

// ---- the store name ----
// The bank's tidied name, or a store she has typed before when it's the same letters
// ("Lowes" → "Lowe’s", her spelling). Only a starting point; she can change it.
const letters = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function storeName(name, stores = []) {
  const n = letters(name);
  if (!n) return '';
  return stores.find((s) => letters(s) === n) || stores.find((s) => letters(s).length >= 4 && (n.startsWith(letters(s)) || letters(s).startsWith(n))) || name;
}
