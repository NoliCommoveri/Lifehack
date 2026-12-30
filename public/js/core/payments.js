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
// their ids), or two that keep the very same bank charge.
export function joinPayments(list, ours, theirs) {
  const out = [...list];
  const join = (i, j, p) => { out[i] = p; out.splice(j, 1); };
  const across = (p, q) => (ours.has(p.id) && theirs.has(q.id)) || (ours.has(q.id) && theirs.has(p.id));
  const keys = (p) => [p.tx?.key, p.out?.key].filter(Boolean);
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const p = out[i], q = out[j];
      if (keys(p).some((k) => keys(q).includes(k))) {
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
