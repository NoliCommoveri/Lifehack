// Money session 6b (docs/PAYDAY-PLAN.md): bank charges that are already spoken for. A bill's
// payment keeps its charge, money moved between her own bank accounts is labeled as a move, and
// an ATM withdrawal is asked about once. Plain functions with no DOM, shared by the app and the
// prototype. Charges come in as accounts: [{ id, kind: 'bank' | 'card', tx: [{ id, amount, desc,
// day, pending }] }], with money out of a bank account negative. A charge is 'account|charge'.
import { addDays } from './dates.js';

export const MOVE_DAYS = 4; // the same as second tithe's moves (session 3b)
export const SAVED_MAX = 60; // Not a move and ATM answers kept on her settings, the last 60
const mvR2 = (n) => Math.round(n * 100) / 100;
const mvSame = (a, b) => Math.abs(a - b) < 0.005;

// ---- a charge the bank re-numbers when it posts ----
// A saved match: { key, acct, amount (as the bank shows it, signed), day }.
export function savedCharge(acct, t) {
  return { key: acct + '|' + t.id, acct, amount: mvR2(t.amount), day: t.day, ...(t.pending ? { pending: true } : {}) };
}
export const isSaved = (x) => !!x && typeof x.key === 'string' && typeof x.acct === 'string' && typeof x.amount === 'number' && /^\d{4}-\d\d-\d\d$/.test(x.day || '');
// The charges a list of saved matches holds now: its own key while the bank still shows it, else
// the same amount in the same account from that day to 4 days after, not held by anything else
// (the bank may give a pending charge a new id when it posts). Returns Map(saved key → key now).
export function findSaved(saved = [], accounts = [], held = new Set()) {
  const out = new Map(), taken = new Set(held), later = [];
  for (const s of saved.filter(isSaved)) {
    const a = accounts.find((x) => x.id === s.acct);
    if (a?.tx.some((t) => a.id + '|' + t.id === s.key)) { out.set(s.key, s.key); taken.add(s.key); } else if (a) later.push([s, a]);
  }
  for (const [s, a] of later) {
    const t = a.tx.find((x) => !taken.has(a.id + '|' + x.id) && mvSame(x.amount, s.amount) && x.day >= s.day && x.day <= addDays(s.day, MOVE_DAYS));
    if (t) { out.set(s.key, a.id + '|' + t.id); taken.add(a.id + '|' + t.id); }
  }
  return out;
}
export const heldBy = (saved, accounts, held) => new Set(findSaved(saved, accounts, held).values());
// Keeps a short list on her settings: this one added (or taken off), the last 60.
export function keepSaved(list = [], s, on = true) {
  const rest = (list || []).filter((x) => x.key !== s.key);
  return on ? [...rest, s].slice(-SAVED_MAX) : rest;
}

// ---- ATM withdrawals ----
const ATM = /\bATM\b|CASH WITHDRAWAL|CASH W\/D|CASH WDRL/i;
const NOT_ATM = /\bFEE\b|SURCHARGE|DEPOSIT|INQUIRY|BALANCE|REBATE|REFUND|REVERSAL/i;
export const isAtm = (desc, amount) => amount < 0 && ATM.test(String(desc || '')) && !NOT_ATM.test(String(desc || ''));
// The ATM withdrawals still to ask about: out of one of her bank accounts, in the last 10 days,
// not answered (`answered`: the saved withdrawals, from No thanks, Used it to pay something, or an
// envelope line). Oldest first: [{ key, acct, amount (positive), day, pending, desc, saved }].
export function atmAsks(accounts = [], { today, answered = [], days = 10 } = {}) {
  const done = heldBy(answered, accounts);
  const out = [];
  for (const a of accounts.filter((x) => x.kind === 'bank')) {
    for (const t of a.tx) {
      const key = a.id + '|' + t.id;
      if (!isAtm(t.desc, t.amount) || done.has(key) || t.day > today || t.day < addDays(today, -days)) continue;
      out.push({ key, acct: a.id, amount: mvR2(-t.amount), day: t.day, pending: !!t.pending, desc: t.desc, saved: savedCharge(a.id, t) });
    }
  }
  return out.sort((x, y) => x.day.localeCompare(y.day));
}
// Splitting ATM cash across envelopes: amounts { [envelope id]: typed text }. Together they can be
// less than what she took out, never more. Returns { lines: [{ env, amount }], rest } or { error }.
export function splitAtm(total, amounts = {}) {
  const lines = [];
  for (const [env, v] of Object.entries(amounts || {})) {
    const s = String(v ?? '').replace(/[$,\s]/g, '');
    if (!s) continue;
    const n = Number(s);
    if (!Number.isFinite(n) || n < 0) return { error: 'Type an amount, like 40 or 12.50.' };
    if (n >= 0.005) lines.push({ env, amount: mvR2(n) });
  }
  const sum = mvR2(lines.reduce((t, l) => t + l.amount, 0));
  if (sum > total + 0.004) return { error: `That's ${'$' + sum.toFixed(2)}, more than the ${'$' + total.toFixed(2)} you took out.` };
  if (!lines.length) return { error: 'Type how much went in at least one envelope.' };
  return { lines, rest: mvR2(total - sum) };
}

// ---- moves between her own bank accounts ----
const TRANSFER = /TRANSFER|TRNSFR|\bXFER\b|\bXFR\b/i;
// The pairs: money out of one of her bank accounts and the same amount, to the cent, into another,
// on the same day or the next, or up to 4 days later when either side says it's a transfer. Cards
// are never part of a move (a card payment stays a card payment). Never paired: a charge in `held`
// (a bill, a check, a paycheck, a second tithe move) or in `notMove`, money in that `isPay` says is
// a paycheck, an ATM withdrawal, and money into an account in `noIn` (her second tithe account:
// session 3b's own moves). Returns { [key]: { other, acct (the other account), dir: 'to' | 'from' } }.
export function findMoves(accounts = [], { held = new Set(), notMove = new Set(), noIn = [], isPay = () => false } = {}) {
  const banks = accounts.filter((a) => a.kind === 'bank');
  const all = banks.flatMap((a) => a.tx.map((t) => ({ a, t, key: a.id + '|' + t.id })))
    .filter((x) => !held.has(x.key) && !notMove.has(x.key));
  const outs = all.filter((x) => x.t.amount < 0 && !isAtm(x.t.desc, x.t.amount)).sort((x, y) => x.t.day.localeCompare(y.t.day));
  const ins = all.filter((x) => x.t.amount > 0 && !noIn.includes(x.a.id) && !isPay(x.t.desc)).sort((x, y) => x.t.day.localeCompare(y.t.day));
  const used = new Set(), out = {};
  for (const o of outs) {
    const hit = ins.find((i) => {
      if (used.has(i.key) || i.a.id === o.a.id || !mvSame(i.t.amount, -o.t.amount) || i.t.day < o.t.day) return false;
      const words = TRANSFER.test(String(o.t.desc || '')) || TRANSFER.test(String(i.t.desc || ''));
      return i.t.day <= addDays(o.t.day, words ? MOVE_DAYS : 1);
    });
    if (!hit) continue;
    used.add(hit.key);
    out[o.key] = { other: hit.key, acct: hit.a.id, dir: 'to' };
    out[hit.key] = { other: o.key, acct: o.a.id, dir: 'from' };
  }
  return out;
}
