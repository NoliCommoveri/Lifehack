// Medications: what she takes, each fill, when it runs out, and the refill reminder (Phase 3).
// No dose reminders (decided Nov 27). The reminder text is generic, because the Worker can
// read it: "A refill is coming up", never the medicine's name (Fix 3).
//
// A med record (table 'meds'):
//   { name, how, perDay, supply, fills: [{ date, qty }], remindDays, forWhat,
//     prescriberId, pharmacyId, notes, asNeeded, stopped }
// perDay may be a half (½ tablet a day). supply is how many come in a usual fill.
import { addDays, daysBetween, localToUtc } from './dates.js';

export const HOW_CHOICES = ['1 a day', '2 a day', '1 in the morning', '1 at bedtime', '1 with each meal', 'As needed'];
export const PER_DAY_CHOICES = [0.5, 1, 2, 3, 4];
export const SUPPLY_CHOICES = [30, 60, 90];
export const REMIND_CHOICES = [3, 5, 7, 10, 14]; // days before it runs out; null = no reminder
export const DEFAULT_REMIND = 7;
export const REFILL_TEXT = 'A refill is coming up';

export function emptyMed() {
  return { name: '', genericFor: '', how: '1 a day', perDay: 1, supply: 30, fills: [], remindDays: DEFAULT_REMIND, forWhat: '', prescriberId: '', pharmacyId: '', notes: '', asNeeded: false, stopped: false };
}

// "½", "1", "2½"
export function perDayText(n) {
  const whole = Math.floor(n), half = n - whole >= 0.5;
  return whole === 0 && half ? '½' : `${whole}${half ? '½' : ''}`;
}

// Cleans what the form sent. Returns { med } or { error } in her words.
export function cleanMed(m) {
  const name = String(m.name || '').trim().slice(0, 80);
  if (!name) return { error: 'Type the name of the medicine first.' };
  const asNeeded = !!m.asNeeded;
  const perDay = Number(m.perDay);
  if (!asNeeded && !(perDay > 0 && perDay <= 24)) return { error: 'Pick how many you take a day.' };
  const supply = Math.round(Number(m.supply));
  if (!(supply > 0 && supply <= 1000)) return { error: 'Type how many come in a fill.' };
  const fills = (m.fills || []).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f.date) && f.qty > 0)
    .map((f) => ({ date: f.date, qty: Math.round(f.qty) })).sort((a, b) => a.date.localeCompare(b.date)).slice(-50);
  const remindDays = m.remindDays == null || asNeeded ? null : Math.round(Number(m.remindDays));
  return { med: {
    name, genericFor: String(m.genericFor || '').trim().slice(0, 80), how: String(m.how || '').trim().slice(0, 60), perDay: asNeeded ? 0 : Math.round(perDay * 2) / 2, supply, fills,
    remindDays: remindDays == null || !(remindDays >= 0 && remindDays <= 60) ? null : remindDays,
    forWhat: String(m.forWhat || '').trim().slice(0, 80), prescriberId: m.prescriberId || '', pharmacyId: m.pharmacyId || '',
    notes: String(m.notes || '').trim().slice(0, 300), asNeeded, stopped: !!m.stopped,
  } };
}

export const lastFill = (med) => (med.fills?.length ? med.fills[med.fills.length - 1] : null);

// How many are left the day of the last fill, counting what was still left from the fill
// before (an early refill adds to what she has). Then the day she runs out.
export function supplyLeft(med) {
  const fills = [...(med.fills || [])].sort((a, b) => a.date.localeCompare(b.date));
  let left = 0, prev = null;
  for (const f of fills) {
    if (prev) left = Math.max(0, left - med.perDay * daysBetween(prev, f.date));
    left += f.qty; prev = f.date;
  }
  return { left, from: prev };
}

// The first day she has none left. null if it's taken as needed, stopped, or never filled.
export function runsOut(med) {
  if (med.asNeeded || med.stopped || !(med.perDay > 0)) return null;
  const { left, from } = supplyLeft(med);
  if (!from) return null;
  return addDays(from, Math.floor(left / med.perDay));
}

// What the card says: 'ok' | 'soon' (within her reminder days) | 'out' | 'none' (no date).
export function refillStatus(med, today) {
  const out = runsOut(med);
  if (!out) return { state: 'none', out: null, daysLeft: null };
  const daysLeft = daysBetween(today, out);
  const soon = Math.max(med.remindDays ?? DEFAULT_REMIND, 3);
  return { state: daysLeft <= 0 ? 'out' : daysLeft <= soon ? 'soon' : 'ok', out, daysLeft };
}

// The medicines in the order her list shows them: running out first, then by name. Stopped last.
export function medOrder(meds, today) {
  const key = (r) => {
    const s = refillStatus(r.data, today);
    return [r.data.stopped ? 1 : 0, s.out ? 0 : 1, s.out || '', r.data.name.toLowerCase()];
  };
  return [...meds].sort((a, b) => {
    const x = key(a), y = key(b);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
    return 0;
  });
}

// One fill, added today (or on another day). Returns the new med; never changes the old one.
export function addFill(med, date, qty = med.supply) {
  return { ...med, fills: [...(med.fills || []), { date, qty }].sort((a, b) => a.date.localeCompare(b.date)).slice(-50) };
}

// Her fills after the medicine's form is saved. "Last filled" is the newest fill as the form opened
// (lastWas; '' when there was none): a later day adds a fill, the same or an earlier day corrects
// that one, and so does another number in a fill. If she changed neither, her fills stay as they
// are, with any fill another phone added meanwhile (the Dec 29 review, H1).
export function fillsFrom(now = [], { date, supply, lastWas = '', dateWas = '', supplyWas = null }) {
  const same = date === dateWas && Number(supply) === Number(supplyWas);
  if (!date || (same && (lastWas || now.length))) return [...now];
  const fill = { date, qty: Number(supply) }, i = now.findIndex((f) => f.date === lastWas);
  if (lastWas && date <= lastWas && i < 0) return [...now]; // the fill she corrected isn't there any more
  const fills = lastWas && date <= lastWas ? now.map((f, j) => (j === i ? fill : f)) : [...now.filter((f) => f.date !== date), fill];
  return fills.sort((a, b) => a.date.localeCompare(b.date));
}

// The refill reminders her phone uploads (Fix 3): at 9 am, remindDays before each one runs
// out, in her time zone. Generic words only.
export function buildRefillReminders(meds, today, timeZone, now = Date.now(), days = 30) {
  const out = [];
  for (const r of meds) {
    const m = r.data;
    if (m.remindDays == null) continue;
    const end = runsOut(m);
    if (!end) continue;
    const day = addDays(end, -m.remindDays);
    if (day < today || day > addDays(today, days)) continue;
    const at = localToUtc(day, '09:00', timeZone);
    if (at < now) continue;
    out.push({ at, text: REFILL_TEXT, tag: `rx-${r.id.slice(0, 12).replace(/[^\w-]/g, '_')}-${day.replace(/-/g, '')}` });
  }
  return out;
}
