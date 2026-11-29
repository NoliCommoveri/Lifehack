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
//   { acct: SimpleFIN account id, to: 'dep:<id>' | 'card:<record id>' | 'bank' | 'card', hidden }
// They hold no balances or names, so a helper's phone (which never gets balances) learns nothing.
import { addDays, todayIn } from './dates.js';

export const STALE_MS = 2 * 24 * 60 * 60 * 1000;
export const LOOK_BACK = 10; // days of charges the Worker asks for

// ---- cleaning up the bank's description: "KROGER #123 OOLTEWAH TN" → "Kroger" ----
const KNOWN = [
  [/\bAMZN|AMAZON|PRIME VIDEO/, 'Amazon'], [/WAL-?MART|WM SUPERCENTER|WALMART/, 'Walmart'], [/\bKROGER/, 'Kroger'],
  [/\bPUBLIX/, 'Publix'], [/FOOD CITY/, 'Food City'], [/\bALDI\b/, 'Aldi'], [/DOLLAR ?GEN/, 'Dollar General'],
  [/WALGREENS/, 'Walgreens'], [/\bCVS/, 'CVS'], [/\bSHELL\b/, 'Shell'], [/NETFLIX/, 'Netflix'], [/SPOTIFY/, 'Spotify'],
  [/CRACKER BARREL/, 'Cracker Barrel'], [/\bTARGET\b/, 'Target'], [/MCDONALD/, "McDonald's"], [/CHICK-?FIL-?A/, 'Chick-fil-A'],
  [/\bAT&T|\bATT\b/, 'AT&T'], [/VERIZON/, 'Verizon'], [/COMCAST|XFINITY/, 'Xfinity'], [/T-MOBILE/, 'T-Mobile'], [/EPB\b/, 'EPB'],
  [/PAYMENT.*THANK|THANK YOU.*PAYMENT|AUTOPAY PAYMENT|ONLINE PAYMENT|MOBILE PAYMENT/, 'Payment, thank you'],
  [/PAYROLL|DIRECT DEP|DIR DEP|\bSALARY\b/, 'Direct deposit'], [/INTEREST (PAID|PAYMENT|EARNED)/, 'Interest'],
];
const NOISE = /^(POS|DEBIT|CREDIT|CARD|PURCHASE|CHECKCARD|CHECK CARD|RECURRING|AUTHORIZED|ON|ACH|WEB|PPD|ID|TST\*?|SQ\s?\*|SP\s?\*|PAYPAL\s?\*|PP\*|DD\s?\*)$/;
const STATES = /\s(A[LKZR]|C[AOT]|DE|FL|GA|HI|I[ADLN]|K[SY]|LA|M[ADEINOST]|N[CDEHJMVY]|O[HKR]|PA|RI|S[CD]|T[NX]|UT|V[AT]|W[AIVY])$/;
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'&-])([a-z])/g, (m, a, b) => a + b.toUpperCase());
export function cleanDescription(raw) {
  const up = String(raw || '').toUpperCase().replace(/\s+/g, ' ').trim();
  if (!up) return 'No description';
  for (const [re, name] of KNOWN) if (re.test(up)) return name;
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

// ---- one account as she sees it ----
const CARD_WORDS = /card|credit|visa|master|amex|american express|discover|platinum|rewards|cash ?back|quicksilver|savor|venture|freedom|sapphire|double cash|custom cash|comenity/i;
export function kindOf(acct, link) {
  if (link?.to === 'bank' || link?.to?.startsWith('dep:')) return 'bank';
  if (link?.to === 'card' || link?.to?.startsWith('card:')) return 'card';
  return acct.balance < 0 || CARD_WORDS.test(`${acct.name} ${acct.org}`) ? 'card' : 'bank';
}
const last4Of = (name) => /(\d{4})\)?\s*$/.exec(String(name || ''))?.[1] || '';
// The name she sees: her own account's name if she matched it, else the bank's.
export function labelOf(acct, link, { deposits = [], cards = [] } = {}) {
  const l4 = last4Of(acct.name);
  if (link?.to?.startsWith('dep:')) { const d = deposits.find((x) => 'dep:' + x.id === link.to); if (d) return d.name; }
  if (link?.to?.startsWith('card:')) { const c = cards.find((x) => 'card:' + x.id === link.to); if (c) return c.data.name + (c.data.last4 ? ` ••${c.data.last4}` : l4 ? ` ••${l4}` : ''); }
  const org = acct.org && !String(acct.name).toUpperCase().includes(String(acct.org).toUpperCase()) ? acct.org + ' ' : '';
  return (org + acct.name.replace(/\s*\(?(?:x+|\.+|•+|\*+)?\d{4}\)?\s*$/i, '')).trim() + (l4 ? ` ••${l4}` : '');
}
// A card's balance is shown as what she owes (positive); a bank's as it is.
export const shownBalance = (acct, kind) => (kind === 'card' ? Math.round(-acct.balance * 100) / 100 : acct.balance);
// A charge's day in her time zone (a pending one may have only the time it happened).
export const txDay = (t, tz) => todayIn(tz, new Date(t.at || t.posted || Date.now()));
// For a card, a charge raises what she owes: money in (a payment) shows with +.
export function txText(t, kind) {
  const plus = kind === 'card' ? t.amount > 0 : t.amount > 0;
  return { plus, amount: Math.abs(t.amount), desc: cleanDescription(t.desc), pending: !!t.pending };
}
// An account that hasn't updated in 2 days, or that SimpleFIN says has a problem.
export function problemOf(acct, snap, now = Date.now()) {
  const err = (snap.errors || []).find((e) => (e.acct && e.acct === acct.id) || (e.conn && e.conn === acct.conn));
  if (err) return { msg: err.msg, signIn: /auth/.test(err.code) };
  if (acct.balanceDate && now - acct.balanceDate > STALE_MS) return { since: acct.balanceDate, signIn: true };
  return null;
}

// Everything the Balances screen shows, from a snapshot and her links.
export function viewOf(snap, links = {}, { deposits = [], cards = [], now = Date.now() } = {}) {
  if (!snap) return null;
  const all = snap.accounts.map((a) => {
    const link = links[a.id] || null, kind = kindOf(a, link);
    return { a, link, kind, label: labelOf(a, link, { deposits, cards }), balance: shownBalance(a, kind), hidden: !!link?.hidden, problem: problemOf(a, snap, now), last: a.tx[0] || null, matched: !!link?.to };
  });
  const shown = all.filter((x) => !x.hidden);
  const sum = (k) => Math.round(shown.filter((x) => x.kind === k).reduce((t, x) => t + x.balance, 0) * 100) / 100;
  return {
    banks: shown.filter((x) => x.kind === 'bank'), cards: shown.filter((x) => x.kind === 'card'), hidden: all.filter((x) => x.hidden),
    inBank: sum('bank'), owed: sum('card'), problems: shown.filter((x) => x.problem).length,
    unmatched: all.filter((x) => !x.link), // asked once: "Which of your accounts is this?"
    general: (snap.errors || []).filter((e) => !e.acct && !e.conn).map((e) => e.msg),
  };
}

// ---- "Looks paid. Mark paid?" and "Looks like it came" (Jen, Nov 29) ----
// A hint only: nothing is marked paid or saved until she taps (Fix 8).
//
// A bill looks paid when, since 10 days before it was due (and after it was last paid), her
// bank shows money going out that has the bill's statement name, or the bill's exact amount
// (a bill whose amount changes needs the statement name). A card looks paid when the card's
// own account shows a payment, or her bank shows money going out with the card's statement
// name. Each charge is used for one bill at most.
export function billHints(snap, links, payables, { today, tz, cards = [] } = {}) {
  if (!snap) return {};
  const used = new Set(), out = {};
  const kinds = new Map(snap.accounts.map((a) => [a.id, kindOf(a, links[a.id])]));
  const tx = snap.accounts.flatMap((a) => a.tx.map((t) => ({ t, a, kind: kinds.get(a.id), day: txDay(t, tz) })));
  const due = payables.filter((p) => p.nextDue && p.nextDue <= addDays(today, 7)).sort((x, y) => x.nextDue.localeCompare(y.nextDue));
  for (const p of due) {
    const lastPaid = p.payments?.length ? p.payments[p.payments.length - 1].paidOn : '';
    const from = [addDays(p.nextDue, -10), lastPaid ? addDays(lastPaid, 1) : ''].sort().pop();
    const name = squash(p.record.statementName || (p.card ? p.record.name : ''));
    const cardAcct = p.card ? Object.entries(links).find(([, l]) => l.to === 'card:' + p.id)?.[0] : null;
    const order = cardAcct ? [...tx.filter((x) => x.a.id === cardAcct), ...tx.filter((x) => x.a.id !== cardAcct)] : tx;
    const hit = order.find(({ t, a, kind, day }) => {
      if (used.has(a.id + t.id) || day < from || day > today) return false;
      if (p.card && cardAcct && a.id === cardAcct) return t.amount > 0;
      if (kind !== 'bank' || t.amount >= 0) return false;
      if (name.length >= 3 && squash(t.desc).includes(name)) return true;
      return !p.card && !p.varies && Math.abs(-t.amount - p.amount) < 0.01;
    });
    if (hit) { used.add(hit.a.id + hit.t.id); out[p.id] = { amount: Math.abs(hit.t.amount), desc: cleanDescription(hit.t.desc), day: hit.day, pending: !!hit.t.pending }; }
  }
  return out;
}
// A paycheck deposit looks like it came when the bank account she matched to it shows money
// coming in, from 3 days before it was due: the same-every-time amount (within $1), or for an
// amount that changes, a deposit within a quarter of last time's (or any direct deposit).
export function depositHints(snap, links, toMark, { tz, today, lastAmount = () => null } = {}) {
  if (!snap) return {};
  const out = {}, used = new Set();
  for (const x of toMark) {
    const accts = Object.entries(links).filter(([, l]) => l.to === 'dep:' + x.deposit.id).map(([id]) => id);
    const list = snap.accounts.filter((a) => accts.includes(a.id)).flatMap((a) => a.tx.map((t) => ({ t, a, day: txDay(t, tz) })));
    const last = lastAmount(x.deposit.id);
    const hit = list.find(({ t, a, day }) => {
      if (used.has(a.id + t.id) || t.amount <= 0 || day < addDays(x.day, -3) || day > today) return false;
      if (x.deposit.fixed != null) return Math.abs(t.amount - x.deposit.fixed) <= 1;
      if (last) return Math.abs(t.amount - last) <= last * 0.25;
      return cleanDescription(t.desc) === 'Direct deposit';
    });
    if (hit) { used.add(hit.a.id + hit.t.id); out[x.payday + '|' + x.deposit.id] = { amount: hit.t.amount, day: hit.day, pending: !!hit.t.pending }; }
  }
  return out;
}

// A bank account id as a record id: the Worker takes 8 to 64 letters, digits, - and _.
export async function linkId(acctId) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('banklink:' + acctId)));
  return 'banklink-' + Array.from(h.subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}
