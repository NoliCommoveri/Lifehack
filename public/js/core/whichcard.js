// Which card should I use? (Phase 15, docs/WHICH-CARD-PLAN.md, Jen, Dec 1). Plain math with no
// screen: the app (screens/money.js) and the prototype each hand it her cards and the account
// that pays each one, and the shared page (screens/cardview.js) shows what comes back.
//
// For a purchase of `amount` today, paid off by months or by a monthly amount, each card is
// checked for:
//   1. room: her credit limit less what her bank says she owes now. A card it would max out is out.
//   2. the deal: only a special rate that covers new purchases (payoffPlan counts it only until it
//      ends). A "no interest if paid in full" deal her plan doesn't finish in time brings the
//      interest back, and says how much.
//   3. the first payment: the day it's due, and whether the account that pays the card still has
//      $200 that day, after the bills due before then, her paychecks coming in (less both tithes)
//      and everyday spending.
//   4. cost: interest over her plan, less cash back and a store discount (only at that store).
//   5. when to buy: the statement closes about 25 days before the due date (by law at least 21),
//      or on the day she typed from her statement.
// Cards that fail room or the $200 (or never get paid off) come last, with why; the rest by cost,
// then the lower rate. Estimates, not financial advice.
//
// A card here: { id, name, apr, promoApr, promoEnds, promoKind, promoFor, dueDay, limit, owed
//   (her bank's balance, or null), from (the paying account's id, or null), cashBack, storeName,
//   storePct, closeDay }
// An account: { id, name, why ('' when it can be checked, else why not), inBank, checks,
//   bills: [{ name, amount, date }] (every due date up to the day asked), pay: [{ date, amount, text }],
//   weekly (everyday spending a week), typed (she typed weekly herself) }
import { addDays, daysBetween, daysInMonth, parseISO, toISO, shortDate } from './dates.js';
import { payoffPlan, addMonths, usd } from './money.js';

export const WC_CUSHION = 200; // what the paying account should still have on the first payment's day (Jen)
export const WC_CLOSE_BEFORE = 25; // the statement closes about this many days before it's due
export const WC_CLOSE_LAW = 21; // and by law at least this many
export const WC_MONTHS = [1, 60]; // By months: 1 to 60, one month at a time
export const WC_STEP = 25; // By amount: $25 steps
export const WC_MAX_MONTHS = 120; // a monthly amount that takes longer than this never pays it off
export const WC_EVERYDAY_DAYS = 30; // everyday spending: her last 30 days of charges
const wcR2 = (v) => Math.round(v * 100) / 100;
const WC_MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const wcMonthYear = (iso) => `${WC_MONTH[parseISO(iso).m - 1]} ${parseISO(iso).y}`;
export const wcDay = (iso) => shortDate(iso).slice(0, 9); // 'Sat 01/02'
export const wcOrd = (n) => (n === -1 ? 'last day' : n + ([, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'));
const wcPct = (n) => `${Number(n)}%`;
const wcOnDay = (y, m, day) => toISO(y, m, day === -1 ? daysInMonth(y, m) : Math.min(day, daysInMonth(y, m)));

// ---- the card form's three new boxes (all optional) ----
// Returns { cashBack, storeName, storePct, closeDay } or { error } in her words.
export function cleanRewards(c) {
  const num = (v) => { const s = String(v ?? '').replace(/[%\s]/g, ''); return s === '' ? null : Number(s); };
  const cashBack = num(c.cashBack);
  if (cashBack != null && !(cashBack > 0 && cashBack <= 10)) return { error: 'Type the cash back as a percent, like 1.5, or leave it empty.' };
  const storeName = String(c.storeName || '').replace(/\s+/g, ' ').trim().slice(0, 30), storePct = num(c.storePct);
  if (!storeName !== (storePct == null)) return { error: 'Type the store and its discount, like Kohl’s and 15, or leave both empty.' };
  if (storePct != null && !(storePct > 0 && storePct <= 50)) return { error: 'Type the store discount as a percent, like 15.' };
  const closeDay = String(c.closeDay ?? '') === '' ? null : Number(c.closeDay);
  if (closeDay != null && !(closeDay === -1 || (closeDay >= 1 && closeDay <= 28))) return { error: 'Pick the day the statement closes, or Not sure.' };
  return { cashBack, storeName: storeName || '', storePct, closeDay };
}
// The card page's lines: [label, words].
export function rewardLines(c) {
  const out = [];
  if (c.cashBack > 0) out.push(['Cash back', wcPct(c.cashBack)]);
  if (c.storeName && c.storePct > 0) out.push(['Store discount', `${wcPct(c.storePct)} at ${c.storeName}`]);
  out.push(['Statement closes', c.closeDay ? `On the ${wcOrd(c.closeDay)}` : `About ${WC_CLOSE_BEFORE} days before it’s due`]);
  return out;
}
// The stores her cards give a discount at, for "Where are you buying it?" (one per card, Jen).
export const discountStores = (cards) => [...new Set(cards.filter((c) => c.storeName && c.storePct > 0).map((c) => c.storeName))].sort((a, b) => a.localeCompare(b));
const sameStore = (a, b) => String(a || '').toUpperCase().replace(/[^A-Z0-9]/g, '') === String(b || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// ---- statements ----
// The day a statement due on `due` closes: her typed day (the last one at least 21 days before),
// or about 25 days before.
export function closeFor(card, due) {
  if (!card.closeDay) return addDays(due, -WC_CLOSE_BEFORE);
  const latest = addDays(due, -WC_CLOSE_LAW), a = parseISO(latest);
  const here = wcOnDay(a.y, a.m, card.closeDay);
  if (here <= latest) return here;
  const m = a.m === 1 ? 12 : a.m - 1, y = a.m === 1 ? a.y - 1 : a.y;
  return wcOnDay(y, m, card.closeDay);
}
// Something bought today: the statement it lands on, its due date, and the one after.
// { close, due, nextClose, nextDue, about (no typed closing day) }
export function firstPayment(card, today) {
  const t = parseISO(today), day = card.dueDay || 1;
  let due = wcOnDay(t.y, t.m, day);
  for (let i = 0; i < 4 && closeFor(card, due) < today; i++) due = addMonths(due, 1, day);
  const nextDue = addMonths(due, 1, day);
  return { close: closeFor(card, due), due, nextClose: closeFor(card, nextDue), nextDue, about: !card.closeDay };
}
// "Buy after about the 24th to have until Sat 02/02 for the first payment": only when the
// statement closes in the next 10 days.
export function whenToBuy(card, today) {
  const f = firstPayment(card, today), days = daysBetween(today, f.close);
  if (days > 10) return `Now is a good time. The first payment isn’t due until ${wcDay(f.due)}.`;
  const d = parseISO(f.close).d;
  return `Buy after ${f.about ? 'about ' : ''}the ${wcOrd(d)} to have until ${wcDay(f.nextDue)} for the first payment.`;
}

// ---- paying it off ----
// A deal only for a balance she moved over doesn't help a new purchase (Jen, Dec 1).
const forPurchases = (c) => (c.promoFor === 'transfers' ? { ...c, promoApr: null, promoEnds: '' } : c);
// By amount: the same payment each month until it's paid off (the last one smaller), month by
// month as payoffPlan, with the interest of a paid-in-full deal coming back if any is left when it
// ends. { payment, months, interest, doneOn, promoLeft, backInterest, never }
export function payByAmount(balance, card, monthly, startISO) {
  let bal = balance, interest = 0, owedAtRate = 0, back = 0, promoLeft = null, months = 0, doneOn = startISO;
  const deferred = card.promoKind === 'deferred' && card.promoApr != null && !!card.promoEnds;
  for (let i = 1; i <= WC_MAX_MONTHS && bal > 0.005; i++) {
    const date = addMonths(startISO, i), promo = card.promoApr != null && card.promoEnds && date <= card.promoEnds;
    const apr = promo ? card.promoApr : card.apr || 0, int = bal * (apr / 1200);
    if (promo) owedAtRate += bal * ((card.apr || 0) / 1200);
    interest += int; bal = bal + int - monthly; months = i; doneOn = date;
    const lastPromo = promo && addMonths(startISO, i + 1) > card.promoEnds;
    if (lastPromo) {
      promoLeft = wcR2(Math.max(0, bal));
      if (deferred && bal > 0.005) { back = owedAtRate; interest += back; bal += back; }
    }
  }
  const never = bal > 0.005;
  return { payment: monthly, months, interest: wcR2(interest), doneOn, promoLeft: promoLeft != null && promoLeft > 0.005 ? promoLeft : null, backInterest: wcR2(back), never };
}

// ---- the $200 on the first payment's day ----
// What the paying account has left that day: in the bank now, less checks not taken out yet, less
// every bill due up to that day, plus each paycheck that lands by then, less everyday spending,
// less this purchase's first payment. { left, lines: [{ text, amount }] }
export function leftOnDay(acct, day, today, payment) {
  const lines = [{ text: `In ${acct.name}`, amount: wcR2(acct.inBank) }];
  if (acct.checks >= 0.01) lines.push({ text: 'Outstanding checks', amount: -wcR2(acct.checks) });
  for (const b of acct.bills.filter((x) => x.date <= day).sort((x, y) => x.date.localeCompare(y.date) || x.name.localeCompare(y.name))) lines.push({ text: `${b.name}, due ${wcDay(b.date)}`, amount: -wcR2(b.amount) });
  for (const p of acct.pay.filter((x) => x.date > today && x.date <= day)) lines.push({ text: p.text, amount: wcR2(p.amount) });
  const weeks = Math.max(0, daysBetween(today, day)) / 7;
  if (acct.weekly > 0 && weeks > 0) lines.push({ text: `Everyday spending, ${usd(acct.weekly)} a week`, amount: -wcR2(acct.weekly * weeks) });
  lines.push({ text: 'This purchase’s first payment', amount: -wcR2(payment) });
  return { left: wcR2(lines.reduce((t, l) => t + l.amount, 0)), lines };
}
// Everyday spending (her last 30 days): money out of the account that isn't a bill (by its
// statement name or exact amount), a card or other payment, a move between her own accounts, or a
// check, as a weekly amount rounded to $5. lines: [{ amount, desc }] (money out, positive).
const WC_MOVE = /TRANSFER|TRNSFR|\bXFER|\bP2P\b|ZELLE|VENMO|CASH ?APP|PAYPAL/i;
const WC_PAYMENT = /PAYMENT|PYMT|\bPMT\b|THANK ?YOU|AUTO ?PAY|AUTOMATIC PAY|E-?PAY/i;
const WC_CHECK = /^\s*(CHECK|CHK|CHECK #|CHECK NO\.?)\s*#?\s*\d+|\bCHECK\s*#?\s*\d{3,}/i;
const wcSquash = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const wcNameIn = (name, desc) => wcSquash(name).length >= 3 && String(name).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).every((w) => wcSquash(desc).includes(w));
export function everydayWeekly(lines, { names = [], amounts = [] } = {}) {
  const cents = new Set(amounts.filter((a) => a > 0).map((a) => Math.round(a * 100)));
  const total = lines.filter((l) => l.amount > 0 && !WC_MOVE.test(l.desc) && !WC_PAYMENT.test(l.desc) && !WC_CHECK.test(l.desc)
    && !names.some((n) => wcNameIn(n, l.desc)) && !cents.has(Math.round(l.amount * 100))).reduce((t, l) => t + l.amount, 0);
  return Math.round((total * 7) / WC_EVERYDAY_DAYS / 5) * 5;
}
// A weekly amount she types: "$150" → 150, empty → null (use Lifehack's), anything else NaN.
export function cleanWeekly(v) {
  const s = String(v ?? '').replace(/[$,\s]/g, '');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 10000 ? Math.round(n) : NaN;
}

// ---- every card, checked ----
// opts: { amount, store, by: 'months' | 'amount', months, monthly, today, accounts: { id: account } }
// Returns { pick (the first that passes, or null), list (every card, in order), notes } where each
// is { id, card, financed, plan, cost, interest, cashBack, discount, room, first, left, fails, problem, reason }.
export function checkCards(cards, { amount, store = '', by = 'months', months = 8, monthly = 125, today, accounts = {} }) {
  const notes = [];
  const note = (t) => { if (!notes.includes(t)) notes.push(t); };
  const out = cards.map((raw) => {
    const card = forPurchases(raw);
    const discount = card.storeName && card.storePct > 0 && store && sameStore(store, card.storeName) ? wcR2(amount * (card.storePct / 100)) : 0;
    const financed = wcR2(amount - discount);
    const first = firstPayment(card, today), start = addMonths(first.due, -1, card.dueDay || 1);
    const plan = by === 'amount' ? payByAmount(financed, card, monthly, start) : { ...payoffPlan(financed, card, months, start), months, never: false };
    const cashBack = card.cashBack > 0 ? wcR2(financed * (card.cashBack / 100)) : 0;
    const cost = wcR2(plan.interest - cashBack - discount);
    const firstPay = wcR2(Math.min(plan.payment, financed));
    const fails = [];
    // 1. room
    let room = null;
    if (!(card.limit > 0)) note(`${card.name}: no credit limit typed in, so its room isn’t checked.`);
    else if (card.owed == null) note('Room isn’t checked: your bank’s balances aren’t on this phone yet.');
    else {
      room = wcR2(card.limit - Math.max(0, card.owed));
      if (financed > room) fails.push(room > 0 ? `Only ${usd(room)} of room left` : 'No room left: it’s at its limit');
    }
    // never paid off
    if (plan.never) fails.push(`${usd(monthly)} a month never pays it off`);
    // 3. the first payment's $200
    const acct = card.from ? accounts[card.from] : null;
    let left = null;
    if (!acct) note(`${card.name}: pick which account pays it to check the $${WC_CUSHION}.`);
    else if (acct.why) note(acct.why);
    else {
      left = leftOnDay(acct, first.due, today, firstPay);
      if (left.left < WC_CUSHION) fails.push(left.left < 0 ? `${acct.name} would be ${usd(Math.round(-left.left))} short on ${wcDay(first.due)}` : `${acct.name} would have only ${usd(Math.round(left.left))} left on ${wcDay(first.due)}`);
    }
    const promoLive = card.promoApr != null && card.promoEnds && card.promoEnds >= today;
    const covered = promoLive && !plan.never && plan.doneOn <= card.promoEnds;
    return { id: raw.id, card, financed, plan, cost, interest: plan.interest, cashBack, discount, room, first, firstPay, acct, left, fails, covered, promoLive };
  });
  const order = (a, b) => (a.fails.length ? 1 : 0) - (b.fails.length ? 1 : 0) || a.cost - b.cost || (a.card.apr || 0) - (b.card.apr || 0) || a.card.name.localeCompare(b.card.name);
  out.sort(order);
  const pick = out[0] && !out[0].fails.length ? out[0] : null;
  for (const x of out) {
    x.problem = problemOf(x, pick);
    x.reason = x === pick ? reasonOf(x, out) : '';
  }
  return { pick, list: out, notes };
}
// The pick's one plain reason.
function reasonOf(x, all) {
  const c = x.card, n = x.plan.never ? 0 : x.plan.months;
  if (x.covered) return c.promoKind === 'deferred'
    ? `No interest if it’s paid in full by ${wcMonthYear(c.promoEnds)}, and your plan does that.`
    : `${wcPct(c.promoApr)} until ${wcMonthYear(c.promoEnds)}, and your plan pays it off before then.`;
  if (x.discount) return `${wcPct(c.storePct)} off at ${c.storeName} saves ${usd(x.discount)}.`;
  const ok = all.filter((y) => !y.fails.length);
  if (ok.length === 1 && all.length > 1) return 'The only one of your cards that passes every check.';
  if (all.length === 1) return 'Your only card.';
  const byInterest = [...ok].sort((a, b) => a.interest - b.interest || (a.card.apr || 0) - (b.card.apr || 0))[0];
  if (x.cashBack && byInterest !== x) return `Its ${wcPct(c.cashBack)} cash back makes it cost the least.`;
  return x.interest < 0.5 ? 'No interest on your plan.' : `The least interest: about ${usd(Math.round(x.interest))} over ${n} month${n === 1 ? '' : 's'}.`;
}
// Every other card's one problem.
function problemOf(x, pick) {
  if (x.fails.length) return x.fails[0];
  if (x.plan.backInterest > 0.5) return `Not paid off by ${wcMonthYear(x.card.promoEnds)}, so about ${usd(Math.round(x.plan.backInterest))} of interest comes back`;
  if (!pick || x === pick) return '';
  const more = Math.round(x.cost - pick.cost);
  return more >= 1 ? `Costs about ${usd(more)} more` : 'Costs about the same';
}
// "about $90 a month" or "paid off in about 6 months", for one card's plan.
export const planText = (x, by) => (by === 'amount'
  ? (x.plan.never ? 'never paid off' : `paid off in about ${x.plan.months} month${x.plan.months === 1 ? '' : 's'}`)
  : `about ${usd(Math.round(x.plan.payment))} a month`);
