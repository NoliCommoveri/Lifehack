// Checks and charges not taken out yet (Nov 29, docs/MONEY-PROFILE-PLAN.md part 1): a register
// for each bank account, taken off that account's money so she sees what she can really spend.
// Plain math, no screen code.
//
// Records (table 'checks', encrypted and synced like everything else):
//   { acct: SimpleFIN account id, amount, to, checkNo, written: 'YYYY-MM-DD', note,
//     status: 'pending' | 'cleared' | 'cancelled', clearedOn, auto: true if the bank's charge
//     marked it, tx: { key: 'account|charge', day, pending } | null, notTx: [keys she said
//     "Not this one" to], from: { bill | card | firstTithe: record id } | null }
// A check from Mark paid or First tithe Sent (session 3a) remembers what it paid (`from`). It may
// have no account yet (`acct: ''`) when it was saved on a helper's phone, or before her banks are
// connected; Balances then shows it under "Checks with no account" with Pick the account.
//
// The bank's balance already takes pending charges off (and adds pending deposits). So a check is taken out as soon as the
// bank shows its charge, pending or posted; otherwise it would come off twice.
// Charges come in as accounts: [{ id, tx: [{ id, amount, desc, pending, day }] }], money out
// negative (SimpleFIN's signs), `day` in her time zone.

import { daysBetween } from './dates.js';

const chkR2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const chkNum = (v) => Number(String(v ?? '').replace(/[$,\s]/g, ''));
export const KEEP_CLEARED_DAYS = 30;
export const OLD_CHECK_DAYS = 60;

// What she typed: { data } or { error } in her words.
export function cleanCheck({ acct, amount, to, checkNo, written, note, from }, today, { noAcct = false } = {}) {
  if (!acct && !noAcct) return { error: 'Pick the account it comes out of.' };
  const a = chkR2(chkNum(amount));
  if (!(a > 0 && a < 1e6)) return { error: 'Type how much the check is for.' };
  const no = String(checkNo ?? '').replace(/\D/g, '').slice(0, 8);
  const w = /^\d{4}-\d\d-\d\d$/.test(String(written || '')) ? written : today;
  if (w > today) return { error: "Pick the day you wrote it. It can't be after today." };
  const f = from && ['bill', 'card', 'firstTithe'].map((k) => (from[k] ? { [k]: String(from[k]) } : null)).find(Boolean);
  return { data: { acct: acct || '', amount: a, to: String(to || '').trim().replace(/\s+/g, ' ').slice(0, 40), checkNo: no, written: w, note: String(note || '').trim().replace(/\s+/g, ' ').slice(0, 60), status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: f || null } };
}

// The check number in a bank's description ("CHECK 1042", "CHK #1042", "Check No. 1042").
export function checkNoIn(desc) {
  return /\b(?:CHECK|CHK|CHEQUE)\s*(?:NO\.?|NUMBER|#)?\s*#?\s*0*(\d{2,8})\b/i.exec(String(desc || ''))?.[1] || '';
}

// The charges cleared checks hold, as 'account|charge'. A check matched to a pending charge keeps
// the charge it becomes when it posts: the bank may give it a new id, so the same amount in the
// same account, on or after that day, not held by anything else, counts as the same charge.
export function heldCharges(checks, accounts) {
  const held = new Set();
  const out = (checks || []).filter((c) => c.data.status === 'cleared' && c.data.tx);
  const later = [];
  for (const c of out) {
    const a = accounts.find((x) => x.id === c.data.acct);
    if (a?.tx.some((t) => a.id + '|' + t.id === c.data.tx.key)) held.add(c.data.tx.key);
    else if (a) later.push([c, a]);
  }
  for (const [c, a] of later) {
    const t = a.tx.find((x) => x.amount < 0 && !held.has(a.id + '|' + x.id) && Math.abs(-x.amount - c.data.amount) < 0.01 && x.day >= (c.data.tx.day || c.data.written));
    if (t) held.add(a.id + '|' + t.id);
  }
  return held;
}

// Checks the bank shows taken out: { [check id]: { key, day, pending, desc } }. Oldest written
// first. A check number in the bank's description wins over the amount; a charge with a
// different check number never matches. Each charge is used once (`taken` holds ones already
// used, as 'account|charge').
// A bank line a check could be: it says check (not a check card or a check deposit), or it has no
// words at all. A transfer, an online or card payment, Zelle and the like never are.
export const looksLikeCheck = (desc) => {
  const d = String(desc || '').trim();
  return !d || (/\b(?:CHECK|CHK|CHEQUE|DRAFT)\b/i.test(d) && !/CHECK ?CARD|CHECK(?: ITEM)? DEP|DEPOSIT/i.test(d));
};
export function matchChecks(checks, accounts, taken = new Set()) {
  const used = new Set(taken), out = {};
  const open = (checks || []).filter((c) => c.data.status === 'pending').sort((x, y) => x.data.written.localeCompare(y.data.written) || (x.data.checkNo || '').localeCompare(y.data.checkNo || ''));
  const fits = (c, a, t) => t.amount < 0 && t.day >= c.data.written && !used.has(a.id + '|' + t.id) && !(c.data.notTx || []).includes(a.id + '|' + t.id);
  const take = (c, a, t) => { used.add(a.id + '|' + t.id); out[c.id] = { key: a.id + '|' + t.id, day: t.day, pending: !!t.pending, desc: t.desc }; };
  // First: by check number.
  for (const c of open) {
    if (!c.data.checkNo) continue;
    const a = accounts.find((x) => x.id === c.data.acct);
    const t = a?.tx.find((x) => fits(c, a, x) && checkNoIn(x.desc) === c.data.checkNo);
    if (t) take(c, a, t);
  }
  // Then: by amount, within a cent, but only a bank line that looks like a check (Jen, Dec 1: a
  // $120 "Online transfer to Truist" was taken for her $120 check to the church).
  for (const c of open) {
    if (out[c.id]) continue;
    const a = accounts.find((x) => x.id === c.data.acct);
    const t = a?.tx.filter((x) => fits(c, a, x) && looksLikeCheck(x.desc) && Math.abs(-x.amount - c.data.amount) < 0.01)
      .filter((x) => { const n = checkNoIn(x.desc); return !n || !c.data.checkNo || n === c.data.checkNo; })
      .sort((x, y) => x.day.localeCompare(y.day))[0];
    if (t) take(c, a, t);
  }
  return out;
}

// Still to come out of one account (or every account, with no `acct`).
export const pendingTotal = (checks, acct) => chkR2((checks || []).filter((c) => c.data.status === 'pending' && (!acct || c.data.acct === acct)).reduce((t, c) => t + c.data.amount, 0));
export const toSpend = (balance, pending) => chkR2(balance - pending);

// The register she sees: checks not taken out (newest written first), then ones taken out in
// the last 30 days. Cancelled ones aren't shown.
export function registerOf(checks, today, acct) {
  const mine = (checks || []).filter((c) => !acct || c.data.acct === acct);
  const byWritten = (x, y) => y.data.written.localeCompare(x.data.written) || (y.data.checkNo || '').localeCompare(x.data.checkNo || '');
  return {
    open: mine.filter((c) => c.data.status === 'pending').sort(byWritten),
    cleared: mine.filter((c) => c.data.status === 'cleared' && c.data.clearedOn && daysBetween(c.data.clearedOn, today) <= KEEP_CLEARED_DAYS).sort(byWritten),
  };
}

// Every check she has out, on one page (Jen, Dec 1): the outstanding ones under the account each
// is written from (accounts in the order their newest check was written, checks newest written
// first), and every cleared one, newest cleared first. { total, groups: [{ acct, total, list }], cleared }
export function checksPage(checks) {
  const groups = [];
  for (const c of registerOf(checks, '9999-12-31').open) {
    let g = groups.find((x) => x.acct === (c.data.acct || ''));
    if (!g) groups.push((g = { acct: c.data.acct || '', total: 0, list: [] }));
    g.list.push(c); g.total = chkR2(g.total + c.data.amount);
  }
  const cleared = (checks || []).filter((c) => c.data.status === 'cleared' && c.data.clearedOn)
    .sort((x, y) => y.data.clearedOn.localeCompare(x.data.clearedOn) || y.data.written.localeCompare(x.data.written));
  return { total: pendingTotal(checks), groups, cleared };
}

// "Check 1042 to Church still hasn't been taken out (written 9/30)": open over 60 days.
export const oldChecks = (checks, today) => (checks || []).filter((c) => c.data.status === 'pending' && daysBetween(c.data.written, today) > OLD_CHECK_DAYS);

// How a check reads in a list: "Check 1042 · Church".
export function checkTitle(d) {
  const what = d.checkNo ? `Check ${d.checkNo}` : 'Check or charge';
  return d.to ? `${what} · ${d.to}` : what;
}
// The checks on accounts this phone doesn't know (a reconnected bank gave it a new id).
export const lostChecks = (checks, acctIds) => (checks || []).filter((c) => c.data.status === 'pending' && !acctIds.includes(c.data.acct));
