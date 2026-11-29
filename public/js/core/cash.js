// Cash envelopes (Jen, Nov 29): cash she keeps at home for different things, like an emergency
// fund or gifts, each with how much is in it. One can be for second tithe; then it counts in
// her second tithe with her second tithe account. Plain math, no screen code.
//
// Records (table 'cash', encrypted and synced like everything else):
//   { name, amount, tithe: true | false }
export const MAX_ENVELOPES = 12;
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
const num = (v) => Number(String(v ?? '').replace(/[$,\s]/g, ''));

// What she typed for one envelope: { data } or { error } in her words.
// others: the other envelopes' records, so two don't share a name.
export function cleanEnvelope({ name, amount, tithe }, others = []) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
  if (!n) return { error: 'Type a name for it first, like Emergency fund.' };
  if (others.some((o) => String(o.name).toLowerCase() === n.toLowerCase())) return { error: `You already have ${n}.` };
  const t = String(amount ?? '').trim();
  const a = t === '' ? 0 : num(t);
  if (!Number.isFinite(a) || a < 0 || a >= 1e6) return { error: 'Type how much cash is in it, like 200.' };
  return { data: { name: n, amount: r2(a), tithe: !!tithe } };
}

export const cashTotal = (list) => r2(list.reduce((t, e) => t + (Number(e.amount) || 0), 0));
export const titheCash = (list) => list.filter((e) => e.tithe);

// An envelope after spending some of it (never below $0): { amount, used }.
export function spendFrom(env, amount) {
  const have = r2(env.amount), want = r2(amount);
  const used = Math.min(have, Math.max(0, want));
  return { amount: r2(have - used), used };
}

// Envelopes in her order: second tithe first, then by name.
export const sortEnvelopes = (list) => [...list].sort((a, b) => (b.data.tithe ? 1 : 0) - (a.data.tithe ? 1 : 0) || a.data.name.localeCompare(b.data.name));
