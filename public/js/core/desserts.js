// Desserts for next door (Phase 6): what she makes, who she takes them to, and what she
// hasn't made in a while.
//
// desserts 'desserts-list': { names: ['Pecan pie', …] }   (the choices when she logs one)
// dessert_deliveries: { date, dessert, to }
export const DEFAULT_DESSERTS = ['Pecan pie', 'Banana bread', 'Pound cake'];
export const A_WHILE = 60; // days

export function lastMade(deliveries, dessert) {
  let d = '';
  for (const r of deliveries) if (r.data.dessert === dessert && r.data.date > d) d = r.data.date;
  return d || null;
}

// Her desserts, the one she made longest ago (or never) first.
export function longestAgo(names, deliveries) {
  return names.map((name) => ({ name, last: lastMade(deliveries, name) }))
    .sort((a, b) => (a.last || '').localeCompare(b.last || '') || a.name.localeCompare(b.name));
}

// Who she usually takes them to: the most recent recipient.
export function usualRecipient(deliveries) {
  let best = null;
  for (const r of deliveries) if (r.data.to && (!best || r.data.date > best.date)) best = r.data;
  return best?.to || '';
}

export function cleanDelivery({ date, dessert, to }) {
  const d = String(dessert || '').trim().slice(0, 60);
  if (!d) return { error: 'Pick the dessert first.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { error: 'Pick the day first.' };
  return { delivery: { date, dessert: d, to: String(to || '').trim().slice(0, 60) } };
}

export function addName(names, name) {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!n) return { error: 'Type the dessert first.' };
  const same = names.find((x) => x.toLowerCase() === n.toLowerCase());
  if (same) return { error: `${same} is already on your list.` };
  return { names: [...names, n] };
}
