// Tithes and holy days (Phase 5, Fix 13). Plain math, no screen code.
//
// Rules (from her):
// - Both tithes are 10% of take-home pay, from each paycheck she records (Money → I got paid).
// - Second tithe goes into her second tithe account, so each paycheck adds 10% by itself.
// - First tithe she pays herself, so it counts only when she records it (Jen, Nov 29: "the
//   first tithe needs to be recorded manually"). Tithes shows what she paid and what's still to
//   pay: 10% of this tithe year's paychecks, less what she recorded.
// - Second tithe is spent only on holy days. It's one running balance that never resets:
//   whatever's left after the Last Great Day carries into the next tithe year.
// - First tithe paid starts again at zero each tithe year.
// - A tithe year runs from the day after one Last Great Day through the next Last Great Day,
//   read from the holy-day table (holydays.js). The year is named by the Feast that ends it:
//   tithe year 2027 is 10/04/2026 to 10/23/2027.
// - Going over: the part of an expense that's more than what's left is "from my own money",
//   kept out of the tithe totals. Saving is never blocked.
//
// Records (all encrypted on the phone like everything else):
//   paychecks (Phase 4): { payday, total, recordedOn }. Only ones with a total count.
//   tithe_setup 'tithe-setup': { since, secondNow, firstPaid, counted: [payday, …] }
//     What she had when she started using Tithes. Paychecks already recorded then are in
//     `counted`, so they aren't added twice.
//   holy_plan 'holy-plan-YYYY': { year, amounts: { passover, ub1, pentecost, trumpets, atonement },
//     feast: { mode: 'dollars' | 'percent', total, cats: [{ id, name, amount, percent }] } }
//   tithe_expenses: { date, holyDayId, catId, amount, over, note }
//   tithe_first: { date, amount, note } — first tithe she paid, recorded by hand.
//   tithe_moves 'tithe-move-<payday>': { payday, amount, on, auto, tx, undone }
//     Moving a paycheck's second tithe into her second tithe account (Jen, Nov 29): Paid it,
//     by her tap or (auto) when her bank shows the money come in. `tx` is the bank deposit it
//     matched; `undone` means she said that deposit wasn't it, so it's owed again.
//     holyDayId ties it to its tithe year, so a Feast expense logged after the Last Great Day
//     still counts in that Feast's year.
//
// What she holds (Jen, Nov 29): once she has a second tithe account or a second tithe cash
// envelope, her second tithe is what's really there: the balance of each account marked second
// tithe, plus the cash in each envelope marked second tithe. The running number above (start +
// 10% of paychecks − expenses) is used only where that isn't known, like a helper's phone, which
// never sees her balances.
import { addDays, daysBetween } from './dates.js';
import { holyDaysOf, holyDayById } from './holydays.js';
import { paydays } from './pay.js';

const r2 = (v) => Math.round((v || 0) * 100) / 100;
export const TITHE_RATE = 0.1;
export const titheOf = (total) => r2(total * TITHE_RATE);

// ---------- tithe years ----------
const lgdOf = (y) => holyDaysOf(y).find((h) => h.key === 'lgd')?.date ?? null;

// The tithe year a date is in: { year, start, end, estimated }
export function titheYearOf(iso) {
  const y = Number(iso.slice(0, 4));
  const end = lgdOf(y);
  const year = end && iso <= end ? y : y + 1;
  return titheYear(year);
}
export function titheYear(year) {
  const prev = lgdOf(year - 1), end = lgdOf(year);
  const est = holyDaysOf(year).some((h) => h.estimated);
  return { year, start: addDays(prev, 1), end, estimated: est };
}
// "2026–27"
export const titheYearName = (year) => `${year - 1}–${String(year).slice(2)}`;

// ---------- the holy days she plans for and spends on ----------
// Unleavened Bread is planned as one (its first day stands for all seven), and the Feast of
// Tabernacles includes the Last Great Day.
export const PLAN_KEYS = ['passover', 'ub1', 'pentecost', 'trumpets', 'atonement', 'tabernacles'];
export const PLAN_NAMES = { passover: 'Passover', ub1: 'Days of Unleavened Bread', pentecost: 'Pentecost', trumpets: 'Feast of Trumpets', atonement: 'Day of Atonement', tabernacles: 'Feast of Tabernacles' };
// The planning group a holy day belongs to: ub7 → ub1, lgd → tabernacles.
export const groupKey = (key) => (key === 'ub7' ? 'ub1' : key === 'lgd' ? 'tabernacles' : key);
export const groupId = (holyDayId) => { const [y, ...k] = holyDayId.split('-'); return `${y}-${groupKey(k.join('-'))}`; };

// One year's planned holy days, in order: [{ id, key, name, date, end, year, estimated }]
// `end` is the last day of the group (UB's 7th day, the Last Great Day).
export function planDays(year) {
  const list = holyDaysOf(year), by = Object.fromEntries(list.map((h) => [h.key, h]));
  return PLAN_KEYS.filter((k) => by[k]).map((k) => ({
    id: by[k].id, key: k, name: PLAN_NAMES[k], date: by[k].date, year, estimated: by[k].estimated,
    end: k === 'ub1' ? by.ub7.date : k === 'tabernacles' ? by.lgd.date : by[k].date,
  }));
}

// Which holy day an expense goes with, if she doesn't pick: the one going on now or in the last
// 3 days; otherwise this tithe year's Feast, where most of it is spent (and booked ahead).
export function defaultHolyDay(today) {
  const ty = titheYearOf(today);
  const list = planDays(ty.year);
  const recent = [...planDays(ty.year), ...planDays(ty.year - 1)].filter((h) => today >= h.date && today <= addDays(h.end, 3)).sort((a, b) => b.date.localeCompare(a.date))[0];
  return (recent || list.find((h) => h.key === 'tabernacles')).id;
}
// The holy days she can pick for an expense: this tithe year's, plus last year's Feast for
// the first 14 days after it (receipts logged late).
export function expenseChoices(today) {
  const ty = titheYearOf(today), out = planDays(ty.year);
  const lastFeast = planDays(ty.year - 1).find((h) => h.key === 'tabernacles');
  if (lastFeast && today <= addDays(lastFeast.end, 14)) out.unshift(lastFeast);
  return out;
}

// Is she at the Feast? From 2 days before the first day through 2 days after the Last Great Day.
export function atFeast(today) {
  const ty = titheYearOf(today);
  for (const y of [ty.year, ty.year - 1]) {
    const f = planDays(y).find((h) => h.key === 'tabernacles');
    if (f && today >= addDays(f.date, -2) && today <= addDays(f.end, 2)) return f;
  }
  return null;
}

// ---------- the plan ----------
export const DEFAULT_CATS = [
  { id: 'lodging', name: 'Lodging' }, { id: 'food', name: 'Food' }, { id: 'travel', name: 'Travel' },
  { id: 'fun', name: 'Entertainment' }, { id: 'gifts', name: 'Gifts' }, { id: 'other', name: 'Other' },
];
export const OTHER = 'other'; // always there; a removed category's spending moves here
export const MAX_CATS = 12;

export function emptyPlan(year) {
  return { year, amounts: { passover: 0, ub1: 0, pentecost: 0, trumpets: 0, atonement: 0 }, feast: { mode: 'dollars', total: 0, cats: DEFAULT_CATS.map((c) => ({ ...c, amount: 0, percent: 0 })) } };
}

// A year's plan: the saved one, or a copy of the year before (marked copied), or an empty one.
export function planFor(year, plans) {
  const saved = plans[year];
  if (saved) return normalizePlan(saved, year);
  const prev = plans[year - 1];
  if (prev) return { ...normalizePlan(structuredClone(prev), year), year, copied: year - 1 };
  return emptyPlan(year);
}
function normalizePlan(p, year) {
  const e = emptyPlan(year);
  const cats = (p.feast?.cats || e.feast.cats).map((c) => ({ id: c.id, name: c.name, amount: r2(c.amount || 0), percent: Number(c.percent) || 0 }));
  if (!cats.some((c) => c.id === OTHER)) cats.push({ id: OTHER, name: 'Other', amount: 0, percent: 0 });
  return { ...p, year, amounts: { ...e.amounts, ...(p.amounts || {}) }, feast: { mode: p.feast?.mode === 'percent' ? 'percent' : 'dollars', total: r2(p.feast?.total || 0), cats } };
}

// Each Feast category's planned dollars. In percent mode, a share of the Feast total
// (rounded to the cent; the last cent goes to the largest share so they add up).
export function catDollars(feast) {
  if (feast.mode !== 'percent') return feast.cats.map((c) => ({ ...c, dollars: r2(c.amount) }));
  const out = feast.cats.map((c) => ({ ...c, dollars: r2((feast.total * c.percent) / 100) }));
  const pct = feast.cats.reduce((s, c) => s + c.percent, 0);
  if (Math.abs(pct - 100) < 1e-6 && out.length) {
    const diff = r2(feast.total - out.reduce((s, c) => s + c.dollars, 0));
    if (diff) { const big = out.reduce((a, b) => (b.percent > a.percent ? b : a)); big.dollars = r2(big.dollars + diff); }
  }
  return out;
}
export const feastPlanned = (feast) => (feast.mode === 'percent' ? r2(feast.total) : r2(feast.cats.reduce((s, c) => s + c.amount, 0)));
// In percent mode: how much of 100% isn't given to a category yet (negative = more than 100%).
export const percentLeft = (feast) => { const v = 100 - feast.cats.reduce((s, c) => s + c.percent, 0); return Math.abs(v) < 1e-6 ? 0 : v; };
// "57.1%" (shares are kept exact; shown to a tenth)
export const pctText = (p) => `${Math.round(p * 10) / 10}%`;
export const plannedFor = (plan, key) => (key === 'tabernacles' ? feastPlanned(plan.feast) : r2(plan.amounts[key] || 0));
export const holyPlanTotal = (plan) => r2(PLAN_KEYS.reduce((s, k) => s + plannedFor(plan, k), 0));

// Category edits. Each returns a new plan, or { error } in her words.
const catId = (name, cats) => { let base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cat', id = base, n = 2; while (cats.some((c) => c.id === id)) id = `${base}-${n++}`; return id; };
export function addCat(plan, name) {
  const n = String(name || '').trim().slice(0, 30);
  if (!n) return { error: 'Type a name for it first, like Offering.' };
  if (plan.feast.cats.some((c) => c.name.toLowerCase() === n.toLowerCase())) return { error: `You already have ${n}.` };
  if (plan.feast.cats.length >= MAX_CATS) return { error: `That's the most: ${MAX_CATS} categories.` };
  const p = structuredClone(plan), id = catId(n, p.feast.cats);
  p.feast.cats.splice(p.feast.cats.findIndex((c) => c.id === OTHER), 0, { id, name: n, amount: 0, percent: 0 }); // Other stays last
  delete p.copied;
  return { plan: p, id };
}
export function renameCat(plan, id, name) {
  const n = String(name || '').trim().slice(0, 30);
  if (!n) return { error: 'Type a name for it first.' };
  if (plan.feast.cats.some((c) => c.id !== id && c.name.toLowerCase() === n.toLowerCase())) return { error: `You already have ${n}.` };
  const p = structuredClone(plan); p.feast.cats.find((c) => c.id === id).name = n; delete p.copied;
  return { plan: p };
}
export function setCat(plan, id, value) {
  const p = structuredClone(plan), c = p.feast.cats.find((x) => x.id === id);
  if (p.feast.mode === 'percent') c.percent = Math.max(0, Math.min(100, Math.round(Number(value) * 10) / 10)); else c.amount = Math.max(0, r2(value));
  delete p.copied;
  return { plan: p };
}
export function removeCat(plan, id) {
  if (id === OTHER) return { error: 'Other always stays, so spending always has a place.' };
  const p = structuredClone(plan); p.feast.cats = p.feast.cats.filter((c) => c.id !== id); delete p.copied;
  return { plan: p };
}
// Switching dollars ↔ percent keeps what she planned: dollars become shares of their total,
// and shares become dollars of the Feast total.
export function setMode(plan, mode) {
  const p = structuredClone(plan), f = p.feast;
  if (f.mode === mode) return { plan: p };
  if (mode === 'percent') {
    const tot = feastPlanned(f);
    f.total = tot;
    f.cats.forEach((c) => { c.percent = tot ? (c.amount / tot) * 100 : 0; }); // exact, so switching back gives the same dollars
  } else {
    const d = catDollars(f);
    f.cats.forEach((c, i) => { c.amount = d[i].dollars; });
  }
  f.mode = mode; delete p.copied;
  return { plan: p };
}

// ---------- the balance ----------
// What counts from the paychecks: recorded ones (with a total) she hadn't counted at setup. What
// she typed at setup is what she had then (Jen, Nov 30), so a payday on or before that day is
// already in it, even when it's recorded later (by I got paid or the Tithes calculator).
const counts = (pc, setup) => pc.total > 0 && !(setup?.counted || []).includes(pc.payday) && !(setup?.since && pc.payday <= setup.since);
const expYear = (e) => Number(String(e.holyDayId).slice(0, 4));
const fromTithe = (e) => r2(e.amount - (e.over || 0));

// Everything Tithes shows for the tithe year `today` is in.
// paychecks: [{ payday, total }], expenses: [{ holyDayId, catId, amount, over }], setup or null
// held: what she holds for second tithe (heldFor below), or null to use the running number.
export function titheSummary({ today, setup, paychecks, expenses, firstPayments = [], held = null }) {
  const ty = titheYearOf(today), Y = ty.year;
  const pcs = paychecks.filter((p) => counts(p, setup));
  const inYear = (p) => p.payday >= ty.start && p.payday <= ty.end;
  const startedThisYear = !!setup && setup.since >= ty.start;
  const start = setup ? r2(setup.secondNow) : 0;
  const savedBefore = pcs.filter((p) => p.payday < ty.start).reduce((s, p) => s + titheOf(p.total), 0);
  const spentBefore = expenses.filter((e) => expYear(e) < Y).reduce((s, e) => s + fromTithe(e), 0);
  const carried = startedThisYear ? null : r2(start + savedBefore - spentBefore);
  const yearPcs = pcs.filter(inYear);
  const saved = r2(yearPcs.reduce((s, p) => s + titheOf(p.total), 0));
  const yearExp = expenses.filter((e) => expYear(e) === Y);
  const spent = r2(yearExp.reduce((s, e) => s + fromTithe(e), 0));
  // An expense from before she started is already in what she typed (Jen, Nov 30).
  const spentSince = startedThisYear ? r2(yearExp.filter((e) => !e.date || e.date >= setup.since).reduce((s, e) => s + fromTithe(e), 0)) : spent;
  const own = r2(yearExp.reduce((s, e) => s + (e.over || 0), 0));
  // Expenses for next year's holy days (booked ahead) also come off today's balance.
  const ahead = r2(expenses.filter((e) => expYear(e) > Y).reduce((s, e) => s + fromTithe(e), 0));
  // Started this year: last year's Feast expenses she logs after starting still come off.
  const late = startedThisYear ? r2(expenses.filter((e) => expYear(e) < Y && e.date >= setup.since).reduce((s, e) => s + fromTithe(e), 0)) : 0;
  const ledger = r2((startedThisYear ? start - late : carried) + saved - spentSince - ahead);
  const balance = held ? held.total : ledger;
  // First tithe: what she recorded paying this tithe year (plus what she'd paid when she started),
  // and what's still to pay from this year's paychecks.
  const recorded = r2(firstPayments.filter((x) => x.date >= ty.start && x.date <= ty.end).reduce((s, x) => s + (x.amount || 0), 0));
  const firstPaid = r2((startedThisYear ? setup.firstPaid || 0 : 0) + recorded);
  const firstDue = saved;
  const firstLeft = r2(Math.max(0, firstDue - recorded));
  return { year: Y, ty, balance, ledger, held, carried, started: startedThisYear ? start : null, since: setup?.since ?? null, saved, spent, own, ahead, firstPaid, firstDue, firstLeft };
}

// What she holds for second tithe: her second tithe accounts' balances and her second tithe
// cash envelopes. accounts: [{ label, balance }] (balance null when not known on this phone);
// cash: [{ name, amount }]. Returns { total, accounts, cash } or null when neither is there, or
// when an account's balance isn't known here (then the running number is used).
export function heldFor({ accounts = [], cash = [] }) {
  if (!accounts.length && !cash.length) return null;
  if (accounts.some((a) => a.balance == null)) return null;
  const total = r2(accounts.reduce((t, a) => t + a.balance, 0) + cash.reduce((t, e) => t + (Number(e.amount) || 0), 0));
  return { total, accounts, cash };
}

// A first tithe payment she typed: { amount } or { error }.
export function cleanFirstPayment(amount) {
  const a = Math.round(Number(String(amount ?? '').replace(/[$,\s]/g, '')) * 100) / 100;
  if (!(a > 0 && a < 100000)) return { error: 'Type how much first tithe you paid.' };
  return { amount: a };
}

// The part of an expense that's more than what's left (from her own money), and what's left after.
export function splitExpense(amount, balance) {
  const a = r2(amount), left = Math.max(0, r2(balance));
  const over = a > left ? r2(a - left) : 0;
  return { over, fromTithe: r2(a - over), leftAfter: r2(left - (a - over)) };
}

// Spent so far for each planned holy day (by group id), and each Feast category.
export function spentBy(expenses, year) {
  const byDay = {}, byCat = {};
  for (const e of expenses) {
    if (expYear(e) !== year) continue;
    const g = groupId(e.holyDayId), v = fromTithe(e);
    byDay[g] = r2((byDay[g] || 0) + v);
    if (g.endsWith('-tabernacles')) byCat[e.catId || OTHER] = r2((byCat[e.catId || OTHER] || 0) + v);
  }
  return { byDay, byCat };
}

// Her usual second tithe per paycheck: 10% of her last 3 recorded paychecks, averaged.
export function usualSecond(paychecks) {
  const last = paychecks.filter((p) => p.total > 0).sort((a, b) => b.payday.localeCompare(a.payday)).slice(0, 3);
  if (!last.length) return null;
  return r2(last.reduce((s, p) => s + titheOf(p.total), 0) / last.length);
}

// Will she have enough? For each holy day still ahead this tithe year: what she'll have on it
// (today's balance, plus her usual second tithe for each payday still to come before it, minus
// what's still planned for the earlier ones) against what's still planned for it.
// pay: her pay schedule (or null); recorded: paydays already recorded.
export function projectPlan({ today, balance, plan, expenses, pay, usual, recorded = [] }) {
  const year = plan.year, { byDay } = spentBy(expenses, year);
  const coming = (to) => (pay && usual ? paydays(pay, today, addDays(to, -1)).filter((d) => !recorded.includes(d)).length : 0);
  let still = 0; // planned, not yet spent, for the earlier holy days
  const rows = planDays(year).map((h) => {
    const planned = plannedFor(plan, h.key), spent = byDay[h.id] || 0, left = r2(Math.max(0, planned - spent));
    const past = h.end < today;
    const have = past ? null : r2(balance + coming(h.date) * (usual || 0) - still);
    const row = { ...h, planned, spent, left, past, have, short: !past && have != null && left > have ? r2(left - have) : 0, earlier: r2(still) };
    if (!past) still += left;
    return row;
  });
  const feast = rows.find((r) => r.key === 'tabernacles');
  const notPlanned = feast && !feast.past ? r2(feast.have - feast.left) : null; // negative = plan is more
  return { rows, feast, notPlanned, usual };
}

// "323 days to the Feast"
export function feastCountdown(today) {
  const f = atFeast(today);
  if (f && today <= f.end) return { at: true, feast: f, day: today < f.date ? 0 : daysBetween(f.date, today) + 1 };
  const ty = titheYearOf(today), next = planDays(ty.year).find((h) => h.key === 'tabernacles');
  return { at: false, feast: next, days: daysBetween(today, next.date) };
}

// The morning after the Last Great Day (for a week): "A new tithe year started."
export function newYearNotice(today, setup) {
  const ty = titheYearOf(today);
  if (!setup || setup.since >= ty.start) return null;
  if (today > addDays(ty.start, 6)) return null;
  return { year: ty.year };
}

// ---------- moving second tithe to its own account ----------
// What's still to move: the second tithe from each counted paycheck since she picked her second
// tithe account (and the 2 weeks before, so the paycheck she just got counts), not yet paid.
// Moving it doesn't change the balance above; it's the same money in its own account.
export const MOVE_BACK_DAYS = 14;
export function toMove({ paychecks, moves = {}, setup, since }) {
  if (!since) return [];
  const from = addDays(since, -MOVE_BACK_DAYS);
  return paychecks.filter((p) => counts(p, setup) && p.payday >= from && !(moves[p.payday] && !moves[p.payday].undone))
    .map((p) => ({ payday: p.payday, amount: titheOf(p.total) })).sort((a, b) => a.payday.localeCompare(b.payday));
}
// The bank deposits already used for a Paid it (or turned down), so none is used twice.
export const usedDeposits = (moves = {}) => Object.values(moves).map((m) => m.tx).filter(Boolean);

export function cleanExpense({ date, holyDayId, catId, amount, note }, balance) {
  const a = r2(Number(amount));
  if (!(a > 0 && a < 100000)) return { error: 'Type how much it was first.' };
  if (!holyDayById(holyDayId)) return { error: 'Pick the holy day first.' };
  const g = groupId(holyDayId), feast = g.endsWith('-tabernacles');
  const { over } = splitExpense(a, balance);
  return { record: { date, holyDayId: g, catId: feast ? catId || OTHER : '', amount: a, over, note: String(note || '').trim().slice(0, 120) } };
}

// Log Feast expense and Paid for it on a stay (version 0.59.0, docs/TITHES-OVERVIEW-PLAN.md): what
// an expense also keeps. place: a feast_places id; stay: a feast_stays id; paid: 'acct' (with acct),
// 'env', 'card' or 'own'. My own money is over for the whole amount, so nothing that counts second
// tithe or the Feast plan includes it.
export function feastExtras({ place, stay, paid, acct, plan }, record) {
  const out = {};
  if (plan) out.plan = String(plan); // the Feast planner's plan it was logged from (0.60.0)
  if (place) out.place = String(place);
  if (stay) out.stay = String(stay);
  if (['acct', 'env', 'card', 'own'].includes(paid)) out.paid = paid;
  if (paid === 'acct' && acct) out.acct = String(acct);
  if (paid === 'own') out.over = record.amount;
  return out;
}
