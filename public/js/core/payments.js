// Telling a bill's or card's payments apart (the Dec 29 review, M1 to M4). Two payments can be for
// the same due date, on the same day, even for the same amount, so each has an id, given when it's
// first kept and never changed after:
//   'tx:' + the bank's charge, for one Lifehack logged from her bank (auto), so the same charge
//          seen on two phones is one payment;
//   'due:' + the due date, for one she marked paid: marking a bill paid moves it to its next due
//          date, so two phones marking the same due date mean the same payment.
// Payments kept before this have no id saved. They get the same one on every phone, because it
// comes only from what's in them; it's saved the next time their bill or card is.
import { daysBetween } from './dates.js';

export const CARD_MATCH_DAYS = 10;
const ownId = (p) => (p.auto && p.tx?.key ? 'tx:' + p.tx.key : 'due:' + p.due);
export function withIds(list = []) {
  const used = new Set();
  // The ids already saved keep their names; the others go round them.
  const saved = new Set(list.map((p) => p.id).filter(Boolean));
  return list.map((p) => {
    let id = p.id || ownId(p);
    if (used.has(id) || (!p.id && saved.has(id))) { let n = 2; while (used.has(`${id}#${n}`) || saved.has(`${id}#${n}`)) n++; id = `${id}#${n}`; }
    used.add(id);
    return p.id === id ? p : { ...p, id };
  });
}
// The list with one more payment, with its id.
export const addPayment = (list, pay) => withIds([...withIds(list), pay]);

// Which payment each of `list` was in the version it started from: [{ pay, was }] (was: null when it's
// new, or there's no telling). `list` was saved by an older Lifehack, which drops what it doesn't know,
// ids included, so a payment with no id is found by its bank charge or check; then by its due date, day
// and amount; then, when it's the only one for its due date in both, by that. One of several that can't
// be told apart is left as it is: a missing bank link is found again, a wrong one isn't noticed.
// Each payment gets an id no other one here has.
export function startedAs(list, base) {
  const from = withIds(base), left = new Set(from), found = list.map(() => null);
  const charges = (p) => [p.tx?.key, p.out?.key, p.check].filter(Boolean);
  const differ = (p, b) => ['tx', 'out'].some((k) => p[k]?.key && b[k]?.key && p[k].key !== b[k].key) || (p.check && b.check && p.check !== b.check) || (p.auto && !b.auto);
  const take = (i, b) => { found[i] = b; left.delete(b); };
  const open = () => list.map((p, i) => i).filter((i) => !found[i] && !list[i].id);
  list.forEach((p, i) => { const b = p.id && [...left].find((x) => x.id === p.id); if (b) take(i, b); });
  for (const i of open()) { const b = [...left].filter((x) => charges(x).some((k) => charges(list[i]).includes(k))); if (b.length === 1) take(i, b[0]); }
  const like = (p) => `${p.due} ${p.paidOn} ${p.amount}`;
  for (const k of new Set(open().map((i) => like(list[i])))) {
    const mine = open().filter((i) => like(list[i]) === k), was = [...left].filter((b) => like(b) === k);
    if (mine.length === was.length && !mine.some((i) => was.some((b) => differ(list[i], b)))) mine.forEach((i, n) => take(i, was[n]));
  }
  const only = (l, due) => l.filter((p) => p.due === due).length === 1;
  for (const i of open()) {
    const p = list[i], b = [...left].find((x) => x.due === p.due);
    if (b && only(list, p.due) && only(from, p.due) && !differ(p, b) && !!p.auto === !!b.auto) take(i, b);
  }
  const used = new Set([...from, ...list].map((p) => p.id).filter(Boolean));
  return list.map((p, i) => {
    if (p.id || found[i]) return { pay: p, was: found[i] };
    let id = ownId(p), n = 2;
    while (used.has(id)) id = `${ownId(p)}#${n++}`;
    used.add(id);
    return { pay: { ...p, id }, was: null };
  });
}

export const nearDay = (a, b) => Math.abs(daysBetween(a, b)) <= CARD_MATCH_DAYS;
// The same bank payment, seen pending and then posted: within $1.
export const sameCharge = (a, b) => Math.abs(Math.abs(a) - Math.abs(b)) <= 1;
// What she typed and what the bank shows can be one payment: within $1, or 5% if she rounded it.
// A $25 payment is never her $100 one.
export const sameAmount = (typed, bank) => Math.abs(typed - bank) <= Math.max(1, 0.05 * Math.max(typed, bank));
// Which of the payments she marked with no bank row is this one: the closest amount, then day. -1: none.
export function herPayment(list, day, amount) {
  let best = -1;
  const off = (p) => [Math.abs(p.amount - amount), Math.abs(daysBetween(p.paidOn, day))];
  list.forEach((p, i) => {
    if (p.tx || p.check || !nearDay(p.paidOn, day) || !sameAmount(p.amount, amount)) return;
    if (best < 0) { best = i; return; }
    const [a, d] = off(p), [ba, bd] = off(list[best]);
    if (a < ba || (a === ba && d < bd)) best = i;
  });
  return best;
}

// Two phones' payments put together: one payment each phone kept in its own way becomes one again.
// Only a payment new on this phone and one new on the other are ever joined (`ours` and `theirs`:
// their ids), or two that keep the very same bank charge. Two that already kept the same one before
// either phone changed anything (`base`) stay two: which is wrong is hers to say.
export function joinPayments(list, ours, theirs, base = []) {
  const out = [...list];
  const join = (i, j, p) => { out[i] = p; out.splice(j, 1); };
  const across = (p, q) => (ours.has(p.id) && theirs.has(q.id)) || (ours.has(q.id) && theirs.has(p.id));
  const keys = (p) => [p.tx?.key, p.out?.key].filter(Boolean);
  const had = (p, k) => base.some((b) => b.id === p.id && keys(b).includes(k));
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const p = out[i], q = out[j];
      if (keys(p).some((k) => keys(q).includes(k) && !(had(p, k) && had(q, k)))) {
        const [hers, other] = p.auto && !q.auto ? [q, p] : [p, q]; // what she typed is kept
        join(i, j--, { ...other, ...hers, ...(hers.auto ? {} : { auto: undefined }) });
      } else if (across(p, q) && p.tx && q.tx && p.tx.acct === q.tx.acct && !!p.tx.pending !== !!q.tx.pending && sameCharge(p.tx.amount, q.tx.amount) && nearDay(p.paidOn, q.paidOn)) {
        const [pend, post] = p.tx.pending ? [p, q] : [q, p];
        join(i, j--, { ...pend, tx: post.tx, ...(pend.auto ? { amount: post.amount } : {}) });
      }
    }
  }
  for (let j = 0; j < out.length; j++) {
    const row = out[j];
    if (!row.auto || !row.tx || row.out || (!ours.has(row.id) && !theirs.has(row.id))) continue;
    const can = out.map((p) => (across(p, row) ? p : { ...p, check: 'no' }));
    const i = herPayment(can, row.paidOn, row.amount);
    if (i >= 0) { out[i] = { ...out[i], tx: row.tx }; out.splice(j--, 1); }
  }
  return out.map((p) => { if (p.auto !== undefined) return p; const { auto, ...rest } = p; return rest; })
    .sort((a, b) => a.due.localeCompare(b.due) || a.paidOn.localeCompare(b.paidOn));
}
