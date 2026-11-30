// Cash envelopes (Jen, Nov 29): cash she keeps at home for different things, like an emergency
// fund or gifts, each with how much is in it. One can be for second tithe; then it counts in
// her second tithe with her second tithe account. Plain math, no screen code.
//
// Records (table 'cash', encrypted and synced like everything else):
//   { name, amount, tithe: true | false }
// Envelope history (Nov 29, docs/MONEY-PROFILE-PLAN.md part 2): every put-in and take-out is its
// own record in table 'cash_moves', so two phones adding at once never overwrite each other:
//   { env: envelope id, date, at: ms, amount: + in / − out, note, counted?: true,
//     from?: { titheExpense: id }, start?: true }
// An envelope's cash is the sum of its moves. An older envelope with no moves yet counts its
// `amount` as its "Starting amount"; the first new move writes that as a move with the fixed id
// startId(envelope id), so two phones doing it at once write the same record, never two.
// The envelope's `amount` is kept up to date too, for a phone still on an older version.
import { readAmount } from './money.js';
export const MAX_ENVELOPES = 12;
const cashR2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const cashNum = (v) => readAmount(v); // core/money.js: one way to read an amount (session 7)

// What she typed for one envelope: { data } or { error } in her words.
// others: the other envelopes' records, so two don't share a name.
export function cleanEnvelope({ name, amount, tithe }, others = []) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!n) return { error: 'Type a name for it first, like Emergency fund.' };
  if (others.some((o) => String(o.name).toLowerCase() === n.toLowerCase())) return { error: `You already have ${n}.` };
  const t = String(amount ?? '').trim();
  const a = t === '' ? 0 : cashNum(t);
  if (!Number.isFinite(a) || a < 0 || a >= 1e6) return { error: 'Type how much cash is in it, like 200.' };
  return { data: { name: n, amount: cashR2(a), tithe: !!tithe } };
}

export const cashTotal = (list) => cashR2(list.reduce((t, e) => t + (Number(e.amount) || 0), 0));
export const titheCash = (list) => list.filter((e) => e.tithe);

// An envelope after spending some of it (never below $0): { amount, used }.
export function spendFrom(env, amount) {
  const have = cashR2(env.amount), want = cashR2(amount);
  const used = Math.min(have, Math.max(0, want));
  return { amount: cashR2(have - used), used };
}

// Envelopes in her order: second tithe first, then by name.
export const sortEnvelopes = (list) => [...list].sort((a, b) => (b.data.tithe ? 1 : 0) - (a.data.tithe ? 1 : 0) || a.data.name.localeCompare(b.data.name));

// ---- envelope history ----
export const startId = (envId) => 'start-' + envId;
// The moves of one envelope, newest first.
export function movesOf(envId, moves = []) {
  return moves.filter((m) => m.data.env === envId).sort((a, b) => (b.data.date || '').localeCompare(a.data.date || '') || (b.data.at || 0) - (a.data.at || 0));
}
// How much is in an envelope: its moves, or (none yet) the amount it was saved with.
export function amountOf(env, moves = []) {
  const mine = moves.filter((m) => m.data.env === env.id);
  if (!mine.length) return cashR2(env.data.amount);
  return cashR2(mine.reduce((t, m) => t + (Number(m.data.amount) || 0), 0));
}
// The starting move an envelope needs before its first new move, or null. `day`: today.
export function startMove(env, moves = [], day) {
  if (moves.some((m) => m.data.env === env.id)) return null;
  return { id: startId(env.id), data: { env: env.id, date: day, at: 0, amount: cashR2(env.data.amount), note: 'Starting amount', start: true } };
}
// A put-in or take-out she typed: { data } or { error }. dir: 'in' | 'out'.
export function cleanMove({ env, dir, amount, date, note }, have = Infinity) {
  const a = cashR2(cashNum(amount));
  if (!(a > 0 && a < 1e6)) return { error: dir === 'in' ? 'Type how much you put in.' : 'Type how much you took out.' };
  if (!/^\d{4}-\d\d-\d\d$/.test(String(date || ''))) return { error: 'Pick the day.' };
  if (dir === 'out' && a > cashR2(have) + 0.004) return { error: `There's only ${'$' + cashR2(have).toFixed(2)} in it. Type ${'$' + cashR2(have).toFixed(2)} or less, or tap I counted it if there's more.` };
  return { data: { env, date, at: Date.now(), amount: dir === 'in' ? a : -a, note: String(note || '').trim().replace(/\s+/g, ' ').slice(0, 60) } };
}
// "I counted it": the line that makes the history add up to what's really there, or null if
// it already does. { data } or { error } when what she typed isn't an amount.
export function countedMove({ env, counted, date }, have) {
  const t = String(counted ?? '').trim();
  const c = cashNum(t);
  if (t === '' || !Number.isFinite(c) || c < 0 || c >= 1e6) return { error: 'Type how much is really in it, like 180.' };
  const diff = cashR2(cashR2(c) - cashR2(have));
  if (Math.abs(diff) < 0.005) return { same: true };
  return { data: { env, date, at: Date.now(), amount: diff, note: 'Counted', counted: true } };
}
// Each envelope with what's in it now: [{ id, name, tithe, amount }], for Tithes and totals.
export const withAmounts = (envs = [], moves = []) => envs.map((r) => ({ id: r.id, name: r.data.name, tithe: !!r.data.tithe, amount: amountOf(r, moves) }));
