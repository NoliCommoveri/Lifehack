// Bank and card balances (Phase 9, docs/BANK-BALANCES-PLAN.md): what her phone does with a
// snapshot once it has opened it. No page code here (screens/balances.js shows it).
//
// A snapshot (from the Worker, locked for this phone only):
//   { v: 1, fetchedAt, errors: [{ code, msg, conn, acct }],
//     accounts: [{ id, name, conn, org, currency, balance, available, balanceDate,
//                  tx: [{ id, amount, desc, posted, at, pending }] }] }
// Amounts are SimpleFIN's: money in is positive. A card's balance is what she owes, as a
// negative number; Lifehack shows it as a positive amount "owed".
//
// Links (table 'bankLinks', one record per bank account, synced like any record): which of her
// Lifehack accounts it is, and whether she hid it.
//   { acct: SimpleFIN account id, to: 'dep:<id>' | 'card:<record id>' | 'tithe' | 'bank' | 'card', hidden,
//     group: 'Savings' | 'Not in use' | a label she typed (banks only, folded away on Balances),
//     limit: a card's credit limit in dollars (SimpleFIN doesn't send one, so she types it). Since
//       session 3a the limit lives on her card record; a link keeps one only for a bank card that
//       isn't one of her cards yet, and moves it onto the card once it is (moveLimits),
//     auto: true when Lifehack matched a card by its last 4 numbers (cardMatches),
//     notMine: true when she said a bank card isn't one of hers, or unmatched it: never matched by itself again,
//     since: 'YYYY-MM-DD' she picked it as her second tithe account }
// They hold no balances or names, so a helper's phone (which never gets balances) learns nothing.
// (A limit is a number she typed, not a balance.)
import { addDays, todayIn } from './dates.js';

export const STALE_MS = 2 * 24 * 60 * 60 * 1000;
export const LOOK_BACK = 30; // days of charges the Worker asks for (worker/src/bank.js TX_DAYS)
export const RECENT_SHOWN = 15; // charges listed under an account on Balances before Show all

// ---- cleaning up the bank's description: "KROGER #123 OOLTEWAH TN" → "Kroger" ----
const KNOWN = [
  [/\bAMZN|AMAZON|PRIME VIDEO/, 'Amazon'], [/WAL-?MART|WM SUPERCENTER|WALMART/, 'Walmart'], [/\bKROGER/, 'Kroger'],
  [/\bPUBLIX/, 'Publix'], [/FOOD CITY/, 'Food City'], [/\bALDI\b/, 'Aldi'], [/DOLLAR ?GEN/, 'Dollar General'],
  [/WALGREENS/, 'Walgreens'], [/\bCVS/, 'CVS'], [/\bSHELL\b/, 'Shell'], [/NETFLIX/, 'Netflix'], [/SPOTIFY/, 'Spotify'],
  [/CRACKER BARREL/, 'Cracker Barrel'], [/\bTARGET\b/, 'Target'], [/MCDONALD/, "McDonald's"], [/CHICK-?FIL-?A/, 'Chick-fil-A'],
  [/\bAT&T|\bATT\b/, 'AT&T'], [/VERIZON/, 'Verizon'], [/COMCAST|XFINITY/, 'Xfinity'], [/T-MOBILE/, 'T-Mobile'], [/EPB\b/, 'EPB'],
  [/PAYMENT.*THANK|THANK YOU.*PAYMENT|AUTOPAY PAYMENT|ONLINE PAYMENT|MOBILE PAYMENT/, 'Payment, thank you'],
  [/PAYROLL|DIRECT DEP|DIR DEP|\bSALARY\b/, 'Direct deposit'], [/INTEREST (PAID|PAYMENT|EARNED)/, 'Interest'],
  [/MOBILE (CHECK )?DEP|REMOTE (CHECK )?DEP|E-?CHECK DEP|CHECK DEP|DEPOSIT(ED)? (OF )?CHECK|CHECK (ITEM )?DEPOSIT/, 'Check deposit'],
];
// Money in that is a paycheck (Jen, Nov 29): a direct deposit, or a check she deposited. A move
// between her own accounts, interest or anything else never counts for tithes.
// Money moved from another account is never pay, even when the bank also calls it a direct
// deposit ("DIRECT DEP ALLY BANK TRANSFER", Jen, Nov 30: a transferred ACH is left out).
const MOVED_IN = /TRANSFER|TRNSFR|\bXFER|\bP2P\b|ZELLE|VENMO|CASH ?APP|PAYPAL/i;
export const isPaycheckIn = (desc) => !MOVED_IN.test(String(desc || '')) && ['Direct deposit', 'Check deposit'].includes(cleanDescription(desc));
const NOISE = /^(POS|DEBIT|CREDIT|CARD|PURCHASE|CHECKCARD|CHECK CARD|RECURRING|AUTHORIZED|ON|ACH|WEB|PPD|ID|TST\*?|SQ\s?\*|SP\s?\*|PAYPAL\s?\*|PP\*|DD\s?\*)$/;
const STATES = /\s(A[LKZR]|C[AOT]|DE|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])$/;
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'&-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
// known: false keeps the bank's own words (no "Payment, thank you"), for a statement name.
export function cleanDescription(raw, { known = true } = {}) {
  const up = String(raw || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!up) return 'No description';
  if (known) for (const [re, name] of KNOWN) if (re.test(up)) return name;
  let s = up.replace(/^(SQ|TST|SP|PP|DD|PAYPAL|IN|BT)\s?\*\s?/, '').replace(/PURCHASE AUTHORIZED ON \d\d\/\d\d/g, ' ').replace(/\b\d\d\/\d\d\b/g, ' ')
    .replace(/[#*]\s?\w*\d\w*/g, ' ').replace(/\b[A-Z]*\d[\dA-Z]{3,}\b/g, ' ').replace(/\b\d+\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
  s = s.split(' ').filter((w) => !NOISE.test(w) && !/\d/.test(w)).map((w) => w.replace(/^[^A-Z&']+|[^A-Z&']+$/g, '')).filter((w) => w.length > 1 || w === '&').join(' ');
  // A city and state at the end ("OOLTEWAH TN"): drop both when there's a name before them.
  if (STATES.test(s)) { const words = s.split(' '); if (words.length >= 3) s = words.slice(0, -2).join(' '); else if (words.length === 2) s = words[0]; }
  s = s.replace(/[*#]/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? titleCase(s).slice(0, 40) : titleCase(up).slice(0, 40);
}
// For matching a statement name: letters and digits only, upper case.
const squash = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// A bill's statement name matches a charge when every word of it is in the charge's line, in any
// order, spaces and dots aside (Jen, Dec 1: "EPB CHATTANOOGA" finds "EPB OF CHATT... CHATTANOOGA TN
// WEB PMT"). At least 3 letters or digits in all.
export function nameMatches(name, desc) {
  const words = String(name || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  if (squash(name).length < 3) return false;
  const line = squash(desc);
  return words.every((w) => line.includes(w));
}
// A payment on a card's own account (Jen, Dec 1): money in that the card company calls a payment.
// A refund, a return, a reward or other credit isn't one.
const CARD_PAY = /PAYMENT|PYMT|\bPMT\b|THANK ?YOU|AUTO ?PAY|AUTOMATIC PAY|E-?PAY/i;
const NOT_CARD_PAY = /REFUND|RETURN|REVERSAL|ADJUSTMENT|REWARD|CASH ?BACK|STATEMENT CREDIT|\bINTEREST\b|\bFEE\b|DISPUTE/i;
export const isCardPayment = (desc) => CARD_PAY.test(String(desc || '')) && !NOT_CARD_PAY.test(String(desc || ''));
// The payments one bank card account shows, oldest first: { day, amount, tx } for logCardPayment.
export function cardPaymentRows(snap, acct, { tz } = {}) {
  const a = snap?.accounts.find((x) => x.id === acct);
  if (!a) return [];
  return a.tx.filter((t) => t.amount > 0 && isCardPayment(t.desc))
    .map((t) => { const day = txDay(t, tz); return { day, amount: r2(t.amount), tx: { key: a.id + '|' + t.id, acct: a.id, amount: r2(t.amount), day, ...(t.pending ? { pending: true } : {}) } }; })
    .sort((x, y) => x.day.localeCompare(y.day));
}
// The words to look for next time, from a charge she picked: its cleaned name, in capitals.
export function statementGuess(desc) {
  const c = cleanDescription(desc, { known: false });
  return (c === 'No description' ? String(desc || '') : c).toUpperCase().replace(/\s+/g, ' ').trim().slice(0, 40);
}
// Money out of her bank accounts (not cards) from `from` to `to`, newest first, for her to pick the
// charge that paid a bill (Jen, Dec 1). skip: charges already used ('account|charge').
export function chargesOut(snap, links, { tz, from, to, skip = new Set() } = {}) {
  if (!snap) return [];
  return snap.accounts.filter((a) => kindOf(a, links?.[a.id]) === 'bank' && !links?.[a.id]?.hidden)
    .flatMap((a) => a.tx.map((t) => ({ a, t, day: txDay(t, tz), key: a.id + '|' + t.id })))
    .filter((x) => x.t.amount < 0 && x.day >= from && x.day <= to && !skip.has(x.key))
    .sort((x, y) => y.day.localeCompare(x.day) || Math.abs(y.t.amount) - Math.abs(x.t.amount))
    .map((x) => ({ key: x.key, acct: x.a.id, bank: bankLabel(x.a), amount: r2(-x.t.amount), desc: x.t.desc, name: cleanDescription(x.t.desc), day: x.day, pending: !!x.t.pending }));
}

// ---- one account as she sees it ----
const CARD_WORDS = /card|credit|visa|master|amex|american express|discover|platinum|rewards|cash ?back|quicksilver|savor|venture|freedom|sapphire|double cash|custom cash|comenity/i;
export function kindOf(acct, link) {
  if (link?.to === 'bank' || link?.to === 'tithe' || link?.to?.startsWith('dep:')) return 'bank';
  if (link?.to === 'card' || link?.to?.startsWith('card:')) return 'card';
  return acct.balance < 0 || CARD_WORDS.test(`${acct.name} ${acct.org}`) ? 'card' : 'bank';
}
export const last4Of = (name) => /(\d{4})\)?\s*$/.exec(String(name || ''))?.[1] || '';
// A character the bank's name lost on the way (a ® shows as "��"; Jen, Nov 29) is left out.
const clean = (v) => String(v ?? '').replace(/\uFFFD+/g, '').replace(/\s{2,}/g, ' ').trim();
const TAIL4 = /\s*\(?(?:x+|\.+|•+|\*+)?(\d{4})\)?\s*$/i;
// The bank's own name for an account: "Regions Checking ••1234". The last 4 numbers show once,
// even when the bank's name has them twice ("Everyday Checking ...7791 (7791)").
export function bankLabel(acct) {
  acct = { ...acct, name: clean(acct.name), org: clean(acct.org) };
  const l4 = last4Of(acct.name);
  const org = acct.org && !String(acct.name).toUpperCase().includes(String(acct.org).toUpperCase()) ? acct.org + ' ' : '';
  let name = acct.name.replace(TAIL4, '');
  if (l4 && TAIL4.exec(name)?.[1] === l4) name = name.replace(TAIL4, '');
  return (org + name).trim() + (l4 ? ` ••${l4}` : '');
}
// One of her cards by name, bank and last 4 numbers: "Visa card · Citi ••7721" (Jen, Dec 22: she has
// several cards from the same bank). When one name already says the other ("Discover card" and
// "Discover It"), only the fuller one shows. card: { name, last4 }; acct: its bank card, if linked.
export function cardName(card, acct = null) {
  const mine = String(card.name || ''), l4 = card.last4 || last4Of(acct?.name);
  const issuer = acct ? bankLabel(acct).replace(/\s*••\d{4}$/, '') : '';
  const words = (v) => v.toUpperCase().replace(/['’®™]/g, '').split(/[^A-Z0-9]+/).filter((w) => w && w !== 'CARD');
  const a = words(mine), b = words(issuer), within = (x, y) => x.every((w) => y.includes(w));
  const name = within(b, a) ? mine : within(a, b) ? issuer : `${mine} · ${issuer}`;
  return name + (l4 ? ` ••${l4}` : '');
}
// The name she sees: her own account's name if she matched it, else the bank's.
// A bank account her paycheck goes into shows the bank's own name, not the one she typed
// ("Account 1", "My account") (Jen, Nov 29); Balances says "Paycheck goes here" under it.
export function labelOf(acct, link, { cards = [] } = {}) {
  if (link?.to?.startsWith('card:')) { const c = cards.find((x) => 'card:' + x.id === link.to); if (c) return cardName(c.data, acct); }
  return bankLabel(acct);
}
// The bank account matched to one of her paycheck accounts, if any.
export function accountForDeposit(snap, links, depId) {
  const e = Object.entries(links || {}).find(([, l]) => l.to === 'dep:' + depId && !l.hidden);
  return e && snap ? snap.accounts.find((a) => a.id === e[0]) || null : null;
}
// What she can count on now: the posted balance plus everything pending, money out and money in
// (Jen, Dec 1: "posted minus pending, not just posted"; Jen, Dec 13: pending deposits count too,
// as her bank makes that money available to her). SimpleFIN's "balance" is the posted balance;
// pending items aren't in it. The bank's own "available-balance" isn't used: some banks send it
// with pending charges still in it, or with overdraft room added. On a card, pending charges add
// to what she owes and a pending payment or refund takes off it. Returns { now, posted, pending }
// in SimpleFIN's signs (money in positive); pending is the net of all pending items.
export function balanceParts(acct) {
  const r = (v) => Math.round(v * 100) / 100;
  const pending = r((acct.tx || []).filter((t) => t.pending).reduce((s, t) => s + t.amount, 0));
  return { now: r(acct.balance + pending), posted: acct.balance, pending };
}
// A card's balance is shown as what she owes (positive); a bank's as it is.
export const shownBalance = (acct, kind) => { const n = balanceParts(acct, kind).now; return kind === 'card' ? Math.round(-n * 100) / 100 : n; };
// A charge's day in her time zone (a pending one may have only the time it happened).
// Her accounts' charges, each with its day in her time zone, for core/checks.js.
export const chargesOf = (snap, tz) => (snap?.accounts || []).map((a) => ({ id: a.id, tx: a.tx.map((t) => ({ id: t.id, amount: t.amount, desc: t.desc, pending: !!t.pending, day: txDay(t, tz) })) }));
export const txDay = (t, tz) => todayIn(tz, new Date(t.at || t.posted || Date.now()));
// For a card, a charge raises what she owes: money in (a payment) shows with +.
export function txText(t, kind) {
  const plus = kind === 'card' ? t.amount > 0 : t.amount > 0;
  return { plus, amount: Math.abs(t.amount), desc: cleanDescription(t.desc), pending: !!t.pending };
}
// An account that SimpleFIN says has a problem, or that hasn't updated in 2 days.
// signIn: SimpleFIN says her bank wants her to sign in again or do something on its website
//   (con.auth or gen.auth, or words like that in its message: Sam's Club's "Your attention is
//   needed at this institution's website"). Only these say Reconnect and count as "needs
//   reconnecting" (Jen, Dec 4: one bank's hiccup showed as 5 accounts needing it).
// old: nothing new for 2 days, with no sign-in problem. SimpleFIN often takes a few days to
//   refresh a bank, so it isn't blamed on a sign-in (Jen, Dec 4: Wells Fargo was OK on SimpleFIN).
// retry: SimpleFIN couldn't read it this time (act.failed, act.missingdata, any other code), or it
//   wasn't in the last answer at all and shows what came before (keptSince). It clears by itself.
const NEEDS_HER = /sign ?in|log ?in|password|credential|answers? (?:provided )?(?:was|were) incorrect|security question|attention is needed|verify|re-?authori|reconnect/i;
export const isSignInError = (e) => /auth/.test(e?.code || '') || NEEDS_HER.test(e?.msg || '');
export function problemOf(acct, snap, now = Date.now()) {
  const errs = snap.errors || [];
  const err = errs.find((e) => e.acct && e.acct === acct.id) || errs.find((e) => !e.acct && e.conn && e.conn === acct.conn);
  if (err && isSignInError(err)) return { msg: err.msg, signIn: true };
  const since = Math.min(acct.keptSince || Infinity, acct.balanceDate || Infinity);
  if (since !== Infinity && now - since > STALE_MS) return { since, old: true };
  if (err || acct.keptSince) return { retry: true };
  return null;
}
// How long an account missing from SimpleFIN's answers is still shown with what came before.
export const KEEP_MS = 14 * 24 * 60 * 60 * 1000;
// An answer that left accounts out (Jen, Dec 4: SimpleFIN once sent none while her banks were
// fine): each account the last one had is kept, with what it showed then, marked keptSince, for
// up to 2 weeks. An account that comes back is the new one.
export function keepMissing(fresh, prev, now = Date.now()) {
  if (!fresh || !prev?.accounts?.length) return fresh;
  const ids = new Set(fresh.accounts.map((a) => a.id));
  const kept = prev.accounts.filter((a) => !ids.has(a.id))
    .map((a) => ({ ...a, keptSince: a.keptSince || prev.fetchedAt }))
    .filter((a) => now - a.keptSince < KEEP_MS);
  return kept.length ? { ...fresh, accounts: [...fresh.accounts, ...kept] } : fresh;
}

// Labels she can put bank accounts behind on Balances (Jen, Nov 29): these two, plus any she types.
export const GROUPS = ['Savings', 'Not in use', 'Retirement']; // Retirement: Jen, Nov 30
export const isZero = (v) => Math.abs(v || 0) < 0.005;
const r2 = (v) => Math.round(v * 100) / 100;
// The labels to offer: the two above, then hers in use, A to Z.
export function groupsOf(links = {}) {
  const mine = [...new Set(Object.values(links).map((l) => l.group).filter((g) => g && !GROUPS.includes(g)))].sort((a, b) => a.localeCompare(b));
  return [...GROUPS, ...mine];
}
export const cleanGroup = (v) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, 24);
// A typed credit limit: dollars, or null to take it off.
export function cleanLimit(v) {
  const t = String(v ?? '').replace(/[$,\s]/g, '');
  if (t === '') return { limit: null };
  const n = Number(t);
  if (!(Number.isFinite(n) && n > 0 && n < 1000000)) return { error: 'Type the credit limit in dollars, like 5000.' };
  return { limit: r2(n) };
}

// Everything the Balances screen shows, from a snapshot and her links.
// Banks: the accounts her paycheck goes into first (in her pay setup's order), then her second
// tithe account, then the rest by balance, highest first; accounts she put behind a label come
// after, one folded row per label. Cards: highest owed first, and cards with no balance behind
// one folded "No balance" row. A card with a limit shows how much of it is used.
export function viewOf(snap, links = {}, { deposits = [], cards = [], now = Date.now() } = {}) {
  if (!snap) return null;
  const depAt = (to) => deposits.findIndex((d) => 'dep:' + d.id === to);
  const all = snap.accounts.map((a) => {
    const link = links[a.id] || null, kind = kindOf(a, link), balance = shownBalance(a, kind), parts = balanceParts(a, kind);
    const role = link?.to?.startsWith('dep:') && depAt(link.to) >= 0 ? 'pay' : link?.to === 'tithe' ? 'tithe' : '';
    const mineCard = link?.to?.startsWith('card:') ? cards.find((c) => 'card:' + c.id === link.to) : null;
    const typed = mineCard?.data.limit > 0 ? mineCard.data.limit : link?.limit > 0 ? link.limit : null;
    const limit = kind === 'card' ? typed : null;
    return {
      a, link, kind, role, label: labelOf(a, link, { deposits, cards }), balance,
      posted: kind === 'card' ? Math.round(-parts.posted * 100) / 100 : parts.posted, pendingAmt: Math.abs(parts.pending), hidden: !!link?.hidden, problem: problemOf(a, snap, now), last: a.tx[0] || null, matched: !!link?.to,
      group: kind === 'bank' && !role ? link?.group || '' : '', limit, card: mineCard || null, used: limit ? Math.max(0, balance) / limit : null, left: limit ? r2(limit - balance) : null,
    };
  });
  const shown = all.filter((x) => !x.hidden);
  const sum = (list) => r2(list.reduce((t, x) => t + x.balance, 0));
  const byBalance = (x, y) => y.balance - x.balance || x.label.localeCompare(y.label);
  const banks = shown.filter((x) => x.kind === 'bank');
  const top = [
    ...banks.filter((x) => x.role === 'pay').sort((x, y) => depAt(x.link.to) - depAt(y.link.to)),
    ...banks.filter((x) => x.role === 'tithe'),
    ...banks.filter((x) => !x.role && !x.group).sort(byBalance),
  ];
  const groups = groupsOf(links).map((name) => {
    const list = banks.filter((x) => x.group === name).sort(byBalance);
    return { name, list, total: sum(list) };
  }).filter((g) => g.list.length);
  const cardList = shown.filter((x) => x.kind === 'card').sort(byBalance);
  return {
    banks: [...top, ...groups.flatMap((g) => g.list)], top, groups,
    cards: cardList, owing: cardList.filter((x) => !isZero(x.balance)), noBalance: cardList.filter((x) => isZero(x.balance)),
    hidden: all.filter((x) => x.hidden),
    // Accounts under Retirement aren't money she can spend: In the bank leaves them out, and
    // they're added up on their own (null when she has none; Jen, Dec 1).
    inBank: sum(banks.filter((x) => x.group !== 'Retirement')), retirement: banks.some((x) => x.group === 'Retirement') ? sum(banks.filter((x) => x.group === 'Retirement')) : null,
    owed: sum(cardList), problems: shown.filter((x) => x.problem?.signIn).length,
    unmatched: all.filter((x) => !x.hidden && !x.link?.to), // asked once: "Which of your accounts is this?"
    tithe: banks.find((x) => x.role === 'tithe') || null,
    tithes: banks.filter((x) => x.role === 'tithe'), // every account she marked second tithe
    general: (snap.errors || []).filter((e) => !e.acct && !e.conn).map((e) => e.msg),
  };
}

// ---- her cards and the bank's cards, matched by their last 4 numbers (session 3a, Jen, Nov 29) ----
// A bank card nobody has matched yet ('' or "Another card") is matched to her card with the same
// last 4 numbers, with no question, when exactly one bank card and exactly one of her cards end
// in those numbers, and her card isn't matched to another bank card. Only cards: a bank account
// with the same last 4 is never matched. Hidden ones are left alone.
// Returns [{ acct, card: her card's record id }].
export function cardMatches(snap, links = {}, cards = []) {
  if (!snap) return [];
  const taken = new Set(Object.values(links).map((l) => l.to).filter((t) => t?.startsWith('card:')));
  const bankCards = snap.accounts.filter((a) => kindOf(a, links[a.id]) === 'card' && !links[a.id]?.hidden);
  const out = [];
  for (const a of bankCards) {
    const l = links[a.id];
    if ((l?.to && l.to !== 'card') || l?.notMine) continue;
    const l4 = last4Of(a.name);
    if (!l4 || bankCards.filter((b) => last4Of(b.name) === l4).length !== 1) continue;
    const mine = cards.filter((c) => c.data.kind === 'card' && c.data.last4 === l4);
    if (mine.length !== 1 || taken.has('card:' + mine[0].id)) continue;
    out.push({ acct: a.id, card: mine[0].id });
  }
  return out;
}
// The bank card matched to one of her cards, if any: its SimpleFIN account id.
export const bankCardOf = (links, cardId) => Object.entries(links || {}).find(([, l]) => l.to === 'card:' + cardId && !l.hidden)?.[0] || '';
// Limits typed on Balances before session 3a, for cards now matched to one of hers: [{ acct, card,
// limit }] to write onto the card (when the card has none) and take off the link.
export function moveLimits(links = {}, cards = []) {
  const out = [];
  for (const [acct, l] of Object.entries(links)) {
    if (!(l.limit > 0) || !l.to?.startsWith('card:')) continue;
    const c = cards.find((x) => 'card:' + x.id === l.to);
    if (c) out.push({ acct, card: c.id, limit: c.data.limit > 0 ? null : l.limit });
  }
  return out;
}
// A bank card's name for "Add it to my cards": "Discover It ••4417" → { name: 'Discover It', last4: '4417' }.
export function cardDraftOf(acct) {
  const label = bankLabel(acct), l4 = last4Of(acct.name);
  return { name: label.replace(/\s*••\d{4}$/, '').slice(0, 40), last4: l4 };
}

// ---- "Looks paid. Mark paid?" and "Looks like it came" (Jen, Nov 29) ----
// A hint only: nothing is marked paid or saved until she taps (Fix 8).
//
// A bill looks paid when, since 10 days before it was due (and after it was last paid), her
// bank shows money going out that has the bill's statement name, or the bill's exact amount
// (a bill whose amount changes needs the statement name). A card looks paid when the card's
// own account shows a payment, or her bank shows money going out with the card's statement
// name. Each charge is used for one bill at most, and a charge already used (`skip`, as
// 'account|charge': a check, a move, another bill's payment) isn't offered for a bill. `tx` is the
// charge, for the payment to keep when she taps Mark paid (session 6b).
export function billHints(snap, links, payables, { today, tz, cards = [], skip = new Set() } = {}) {
  if (!snap) return {};
  const used = new Set(), out = {};
  const kinds = new Map(snap.accounts.map((a) => [a.id, kindOf(a, links[a.id])]));
  const tx = snap.accounts.flatMap((a) => a.tx.map((t) => ({ t, a, kind: kinds.get(a.id), day: txDay(t, tz) })));
  const due = payables.filter((p) => p.nextDue && !p.owesNothing && p.nextDue <= addDays(today, 7)).sort((x, y) => x.nextDue.localeCompare(y.nextDue));
  for (const p of due) {
    const lastPaid = p.payments?.length ? p.payments[p.payments.length - 1].paidOn : '';
    const from = [addDays(p.nextDue, -10), lastPaid ? addDays(lastPaid, 1) : ''].sort().pop();
    const name = p.record.statementName || (p.card ? p.record.name : '');
    const cardAcct = p.card ? Object.entries(links).find(([, l]) => l.to === 'card:' + p.id)?.[0] : null;
    const order = cardAcct ? [...tx.filter((x) => x.a.id === cardAcct), ...tx.filter((x) => x.a.id !== cardAcct)] : tx;
    const hit = order.find(({ t, a, kind, day }) => {
      if (used.has(a.id + t.id) || skip.has(a.id + '|' + t.id) || day < from || day > today) return false;
      if (p.card && cardAcct && a.id === cardAcct) return t.amount > 0;
      if (kind !== 'bank' || t.amount >= 0) return false;
      if (nameMatches(name, t.desc)) return true;
      return !p.card && !p.varies && Math.abs(-t.amount - p.amount) < 0.01;
    });
    if (hit) { used.add(hit.a.id + hit.t.id); out[p.id] = { amount: Math.abs(hit.t.amount), desc: cleanDescription(hit.t.desc), day: hit.day, pending: !!hit.t.pending, tx: { key: hit.a.id + '|' + hit.t.id, acct: hit.a.id, amount: r2(hit.t.amount), day: hit.day, ...(hit.t.pending ? { pending: true } : {}) } }; }
  }
  return out;
}
// A paycheck deposit looks like it came (session 6a, one rule with the Tithes calculator): money
// into a bank account she matched to that paycheck account, called a direct deposit or a check
// deposit by her bank, from 2 days before the day it's expected to 2 days after (and not after
// today). A same-every-time amount has to be within $1. `skip`: deposits already used for a
// paycheck, or set aside with Not my paycheck ('account|charge'). Each deposit is offered once.
export function depositHints(snap, links, toMark, { tz, today, skip = new Set() } = {}) {
  if (!snap) return {};
  const out = {}, used = new Set(skip);
  for (const x of toMark) {
    const accts = Object.entries(links).filter(([, l]) => l.to === 'dep:' + x.deposit.id && !l.hidden).map(([id]) => id);
    const list = snap.accounts.filter((a) => accts.includes(a.id)).flatMap((a) => a.tx.map((t) => ({ t, a, day: txDay(t, tz), key: a.id + '|' + t.id })));
    const hit = list.find(({ t, day, key }) => {
      if (used.has(key) || t.amount <= 0 || day > today || day < addDays(x.day, -2) || day > addDays(x.day, 2) || !isPaycheckIn(t.desc)) return false;
      return x.deposit.fixed == null || Math.abs(t.amount - x.deposit.fixed) <= 1;
    });
    if (hit) { used.add(hit.key); out[x.payday + '|' + x.deposit.id] = { amount: r2(hit.t.amount), day: hit.day, pending: !!hit.t.pending, desc: cleanDescription(hit.t.desc), bank: bankLabel(hit.a), key: hit.key }; }
  }
  return out;
}

// The Tithes calculator (Jen, Nov 29): money that came into each account her paycheck goes into,
// within 2 days of the day it's expected. expected: [{ id, name, day }] (one per paycheck account).
// skip: deposits set aside with Not my paycheck, or used for another payday (session 6a).
// Returns [{ depId, depName, bank, desc, day, amount, pending, key }] oldest first.
export function paydayEvents(snap, links, expected, { tz, today, skip = new Set() } = {}) {
  if (!snap) return [];
  const out = [];
  for (const x of expected) {
    const accts = Object.entries(links || {}).filter(([, l]) => l.to === 'dep:' + x.id && !l.hidden).map(([id]) => id);
    for (const a of snap.accounts.filter((y) => accts.includes(y.id))) {
      for (const t of a.tx) {
        const day = txDay(t, tz);
        if (t.amount <= 0 || day > today || day < addDays(x.day, -2) || day > addDays(x.day, 2) || !isPaycheckIn(t.desc) || skip.has(a.id + '|' + t.id)) continue;
        out.push({ depId: x.id, depName: x.name, bank: bankLabel(a), desc: cleanDescription(t.desc), day, amount: r2(t.amount), pending: !!t.pending, key: a.id + '|' + t.id });
      }
    }
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
// Money into her second tithe account for a payday: the one already matched (`key`, from a
// move), else the first one from 3 days before payday on that isn't used for another paycheck.
// When `due` is given, one within $1 of it comes first (session 3b), so an older, different move
// isn't taken for this paycheck's.
export function titheEvent(snap, links, payday, { tz, today, key = null, used = [], due = 0 } = {}) {
  if (!snap) return null;
  const acct = Object.entries(links || {}).find(([, l]) => l.to === 'tithe' && !l.hidden)?.[0];
  const a = snap.accounts.find((x) => x.id === acct);
  if (!a) return null;
  const all = a.tx.filter((t) => t.amount > 0).map((t) => ({ t, day: txDay(t, tz), key: a.id + '|' + t.id }));
  const open = all.filter((x) => !used.includes(x.key) && x.day >= addDays(payday, -3) && x.day <= today).sort((x, y) => x.day.localeCompare(y.day));
  const hit = (key && all.find((x) => x.key === key)) || (due > 0 && open.find((x) => Math.abs(x.t.amount - due) <= 1)) || open[0];
  return hit ? { bank: bankLabel(a), desc: cleanDescription(hit.t.desc), day: hit.day, amount: r2(hit.t.amount), pending: !!hit.t.pending, key: hit.key } : null;
}

// ---- bills paid online, not at the bank yet (session 3c) ----
// A payment she marked paid with no check counts in "to spend" until her bank shows money going
// out for it, on or after the day she marked it (the same day counts, for autopay), or for 5 days
// at most: out of one of `accts` by the amount within a cent or the statement name. A card's own
// account showing the payment isn't enough (Jen, Dec 22): the card company often shows it before
// the money leaves her checking, and until then it isn't hers to spend. `exact`: the amount is the
// card company's own, so only that amount counts (another card's payment can have the same words).
// `others`: her other bank accounts, in case the card was paid from one of them: a charge there
// counts when it's that amount and called a payment. Each charge is used once; `skip` holds charges
// already used ('account|charge'). list: [{ id, amount, paidOn, name (statement name), exact,
// accts, others }]. Returns the ids the bank shows.
// A payment she marks paid after the bank already took it out (catching up, or a "Looks paid" she
// tapped later) is found too: charges from up to PAID_BACK days before the day she marked it, the
// bank's whole list. Ones on or after that day are tried first (Jen, Nov 30: on first use, bills
// already out of her balance were counted again as "not at the bank yet").
export const PAID_BACK = 10;
export function paymentsSeen(snap, list, { tz, skip = new Set() } = {}) {
  const seen = new Set();
  if (!snap) return seen;
  const used = new Set(skip);
  const all = snap.accounts.flatMap((a) => a.tx.map((t) => ({ a, t, day: txDay(t, tz), key: a.id + '|' + t.id })));
  for (const p of [...list].sort((x, y) => x.paidOn.localeCompare(y.paidOn))) {
    const name = p.name, from = addDays(p.paidOn, -PAID_BACK);
    const tx = [...all.filter((x) => x.day >= p.paidOn), ...all.filter((x) => x.day < p.paidOn).sort((x, y) => y.day.localeCompare(x.day))];
    const hit = tx.find((x) => {
      if (used.has(x.key) || x.day < from) return false;
      if (x.t.amount >= 0) return false;
      const same = Math.abs(-x.t.amount - p.amount) < 0.01;
      if (p.accts.includes(x.a.id)) return same || (!p.exact && nameMatches(name, x.t.desc));
      return !!p.others?.includes(x.a.id) && same && isCardPayment(x.t.desc);
    });
    if (hit) { used.add(hit.key); seen.add(p.id); }
  }
  return seen;
}

// ---- second tithe: where it came from (session 3b, Jen Nov 29) ----
// Nothing names one account as the one that funds second tithe. Money out of any of her paycheck
// accounts (a bank account matched to one) is where a move came from when it's the same amount
// within a cent as the money that came in, on the same day or up to 4 days before.
export const MOVE_DAYS = 4;
const payAccts = (links, not = '') => Object.entries(links || {}).filter(([id, l]) => l.to?.startsWith('dep:') && !l.hidden && id !== not).map(([id]) => id);
const acctOfKey = (snap, key) => snap?.accounts.find((a) => key?.startsWith(a.id + '|') && a.tx.some((t) => a.id + '|' + t.id === key));
// inKey: the money in ('account|charge'). Returns { key, acct, amount, day, pending } or null.
export function moveOutFor(snap, links, inKey, { tz, used = new Set() } = {}) {
  const ia = acctOfKey(snap, inKey);
  if (!ia) return null;
  const it = ia.tx.find((t) => ia.id + '|' + t.id === inKey), inDay = txDay(it, tz);
  const ids = payAccts(links, ia.id);
  const hits = snap.accounts.filter((a) => ids.includes(a.id)).flatMap((a) => a.tx.map((t) => ({ a, t, day: txDay(t, tz), key: a.id + '|' + t.id })))
    .filter((x) => x.t.amount < 0 && !used.has(x.key) && Math.abs(-x.t.amount - it.amount) < 0.01 && x.day <= inDay && x.day >= addDays(inDay, -MOVE_DAYS))
    .sort((x, y) => y.day.localeCompare(x.day));
  const h = hits[0];
  return h ? { key: h.key, acct: h.a.id, amount: r2(-h.t.amount), day: h.day, pending: !!h.t.pending } : null;
}
// The charges second tithe moves hold, as 'account|charge', so no bill, check or paycheck uses
// them: the money in of every move (a turned-down one too, as before), and the money out of each
// one not turned down. Money out matched while pending keeps the charge it becomes when it posts
// (the bank may give it a new id): the same amount in the same account, from that day to 4 days
// after (not later: next payday's move is often the same amount).
// accounts: chargesOf(snap, tz).
export function moveCharges(moves = {}, accounts = []) {
  const held = new Set(), later = [];
  for (const m of Object.values(moves || {})) {
    if (m.tx) held.add(m.tx);
    if (!m.txOut || m.undone) continue;
    const a = accounts.find((x) => x.id === m.txOut.acct);
    if (a?.tx.some((t) => a.id + '|' + t.id === m.txOut.key)) held.add(m.txOut.key);
    else if (a) later.push([m.txOut, a]);
  }
  for (const [o, a] of later) {
    const t = a.tx.find((x) => x.amount < 0 && !held.has(a.id + '|' + x.id) && Math.abs(-x.amount - o.amount) < 0.01 && x.day >= o.day && x.day <= addDays(o.day, MOVE_DAYS));
    if (t) held.add(a.id + '|' + t.id);
  }
  return held;
}
// "On its way": second tithe still owed that has left one of her paycheck accounts in the last 4
// days (within $1, so a rounded amount counts) but hasn't come into her second tithe account yet.
// After 4 days it stops waiting. owed: [{ payday, amount }] oldest first.
// Returns { [payday]: { acct, day, pending } }.
export function onItsWay(snap, links, owed, { tz, today, used = new Set() } = {}) {
  if (!snap || !owed?.length) return {};
  const ids = payAccts(links), taken = new Set(used), out = {};
  const outs = snap.accounts.filter((a) => ids.includes(a.id)).flatMap((a) => a.tx.map((t) => ({ a, t, day: txDay(t, tz), key: a.id + '|' + t.id })))
    .filter((x) => x.t.amount < 0 && x.day <= today && x.day >= addDays(today, -MOVE_DAYS)).sort((x, y) => x.day.localeCompare(y.day));
  for (const p of owed) {
    const h = outs.find((x) => !taken.has(x.key) && x.day >= addDays(p.payday, -3) && Math.abs(-x.t.amount - p.amount) <= 1);
    if (h) { taken.add(h.key); out[p.payday] = { acct: h.a.id, day: h.day, pending: !!h.t.pending }; }
  }
  return out;
}

// "Paid it" for second tithe (Jen, Nov 29): money coming into her second tithe account that
// matches what a paycheck's second tithe was (within $1, so a rounded amount counts), from 3
// days before that payday on. One deposit for all of it still owed counts too, for when she
// moves two paychecks' worth at once. Posted only (a pending one can change), and each deposit
// is used once: `used` holds the ones already used, as 'account|charge'.
// owed: [{ payday, amount }] oldest first. Returns { [payday]: { amount, day, tx, total } }.
export function titheMoveHints(snap, links, owed, { tz, today, used = [] } = {}) {
  if (!snap || !owed?.length) return {};
  const acct = Object.entries(links).find(([, l]) => l.to === 'tithe' && !l.hidden)?.[0];
  const a = snap.accounts.find((x) => x.id === acct);
  if (!a) return {};
  const taken = new Set(used), key = (t) => a.id + '|' + t.id;
  const ins = a.tx.filter((t) => t.amount > 0 && !t.pending).map((t) => ({ t, day: txDay(t, tz) }))
    .filter((x) => x.day <= today && !taken.has(key(x.t))).sort((x, y) => x.day.localeCompare(y.day));
  const out = {};
  for (const p of owed) {
    const hit = ins.find((x) => !taken.has(key(x.t)) && x.day >= addDays(p.payday, -3) && Math.abs(x.t.amount - p.amount) <= 1);
    if (hit) { taken.add(key(hit.t)); out[p.payday] = { amount: p.amount, day: hit.day, tx: key(hit.t), total: hit.t.amount }; }
  }
  const rest = owed.filter((p) => !out[p.payday]);
  if (rest.length > 1) {
    const all = r2(rest.reduce((t, p) => t + p.amount, 0));
    const hit = ins.find((x) => !taken.has(key(x.t)) && x.day >= addDays(rest[rest.length - 1].payday, -3) && Math.abs(x.t.amount - all) <= 1);
    if (hit) for (const p of rest) out[p.payday] = { amount: p.amount, day: hit.day, tx: key(hit.t), total: hit.t.amount };
  }
  return out;
}

// A bank account id as a record id: the Worker takes 8 to 64 letters, digits, - and _.
export async function linkId(acctId) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('banklink:' + acctId)));
  return 'banklink-' + Array.from(h.subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}
