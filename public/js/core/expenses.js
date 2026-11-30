// Expenses on calendar items (Phase 6), and Money → Spending by event.
// An expense belongs to one day of an item, so a repeating item keeps each visit's costs apart.
//
// expenses: { eventId, date, title, kind, amount, note, file: null | { id, kind: 'photo' | 'pdf' }, env? }   (title: the item's name then)
// env (session 7, Paid with): the envelope it was paid from. That envelope has a take-out line with
// the id expMoveId(expense id), so changing or deleting the expense finds it.
// Second tithe expenses (Phase 5) show here too, by holy day, with the part from her own money.
import { readAmount } from './money.js';
const r2 = (n) => Math.round(n * 100) / 100;
export const expMoveId = (expId) => 'exp-' + expId;
// The note on its envelope line: "Dr. Patel · Copay", at most 60 letters.
export const lineNote = (title, kind) => [title, kind].filter(Boolean).join(' · ').slice(0, 60);

export const EXPENSE_KINDS = ['Copay', 'Prescription', 'Gas', 'Parking', 'Food', 'Lodging', 'Gift', 'Other'];

export function cleanExpense({ amount, kind, note }) {
  const a = r2(readAmount(amount));
  if (!(a > 0)) return { error: 'Type how much it was.' };
  if (a > 100000) return { error: 'That amount looks too big. Check it again.' };
  return { expense: { amount: a, kind: EXPENSE_KINDS.includes(kind) ? kind : 'Other', note: String(note || '').trim().slice(0, 200) } };
}

export const expensesOn = (list, eventId, date) => list.filter((r) => r.data.eventId === eventId && r.data.date === date);
export const total = (list) => r2(list.reduce((s, r) => s + (r.data ? r.data.amount : r.amount), 0));

// groups, newest first: [{ key, title, first, last, total, own, items: [{ date, kind, amount, note, file, id, tithe }] }]
// `holyName(holyDayId)` names a holy day group ("Feast of Tabernacles 2027"); `groupOf` groups days.
export function spendingByEvent(expenses, titheExpenses = [], { holyName = (id) => id, groupOf = (id) => id } = {}) {
  const g = new Map();
  const add = (key, title, item) => {
    if (!g.has(key)) g.set(key, { key, title, items: [] });
    g.get(key).items.push(item);
  };
  for (const r of expenses) add('ev:' + r.data.eventId, r.data.title, { id: r.id, date: r.data.date, kind: r.data.kind, amount: r.data.amount, note: r.data.note, file: r.data.file || null, own: 0 });
  for (const r of titheExpenses) {
    const key = groupOf(r.data.holyDayId);
    add('holy:' + key, holyName(r.data.holyDayId), { id: r.id, date: r.data.date, kind: 'Second tithe', amount: r.data.amount, note: r.data.note || '', file: r.data.file || null, own: r2(r.data.over || 0), tithe: true });
  }
  return [...g.values()].map((x) => {
    const items = x.items.sort((a, b) => b.date.localeCompare(a.date));
    return { ...x, items, first: items[items.length - 1].date, last: items[0].date, total: r2(items.reduce((s, i) => s + i.amount, 0)), own: r2(items.reduce((s, i) => s + i.own, 0)) };
  }).sort((a, b) => b.last.localeCompare(a.last) || a.title.localeCompare(b.title));
}
