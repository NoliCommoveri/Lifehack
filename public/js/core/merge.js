// Two phones changing the same record at once (Session 1 step 7). A bill, a card and the work
// setup are each one record, so the later of two saves used to replace the earlier one in
// full: a payment marked on one phone was lost when the other phone changed the amount.
// These records now carry the version they were changed from (base). When the server turns a
// save down because another phone saved first, this phone merges its change with that one:
// whatever only one side changed is kept, payments from both phones are kept, and the
// merged record is saved again.

import { withIds, joinPayments } from './payments.js';

// Records merged this way. Everything else keeps "the newer edit wins".
// Bible study (B1): a day's quick taps and a book's Phase 6 marks can be changed on two phones
// at once, so chapters are merged book by book: one phone's added chapter and the other's
// taken-off chapter are both kept.
// A big purchase (C2): its photos and plans (each with an id) from both phones are kept.
// A knowledge check (Q1): answers given on either phone are kept, question by question.
export const MERGED = new Set(['bills', 'accounts', 'work', 'study', 'bible', 'speakers', 'purchases', 'quiz']);
export const isMerged = (table) => MERGED.has(table);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// How the items of a list are told apart, so a list can be merged item by item: payments by
// their id (payments.js: two can be for the same due date), a repeating event's days moved or
// deleted by their day, a medicine's fills by their day, anything with an id (work schedules) by
// its id. Other lists are one value each.
const isPayments = (path, list) => path[path.length - 1] === 'payments' && list.every((p) => isObj(p) && typeof p.due === 'string');
const DATED = ['exceptions', 'fills'];
const isDated = (path, list) => DATED.includes(path[path.length - 1]) && list.every((p) => isObj(p) && typeof p.date === 'string');
// The list as [key, item]: no two items ever share a key, so none is lost.
function keyed(key, list) {
  const out = new Map();
  for (const x of list) { let k = key(x), n = 2; while (out.has(k)) k = `${key(x)}#${n++}`; out.set(k, x); }
  return out;
}
function keyOf(path, list) {
  if (isPayments(path, list)) return (p) => p.id;
  if (isDated(path, list)) return (p) => p.date;
  if (path[path.length - 1] === 'passages' && list.every((p) => isObj(p) && typeof p.book === 'string')) return (p) => p.book;
  // Verse ranges (B3): each range is its own item, so one phone's added range and the other's
  // taken-off range are both kept.
  if (path[path.length - 1] === 'parts' && list.every((p) => isObj(p) && typeof p.ch === 'number')) return (p) => `${p.ch}:${p.from}-${p.to}`;
  if (list.length && list.every((p) => isObj(p) && (typeof p.id === 'string' || typeof p.id === 'number'))) return (p) => String(p.id);
  return null;
}

// When both phones changed the same value differently: the later due date for nextDue (a bill
// marked paid on either phone stays paid), otherwise this phone's change, the one she just made.
// Without the starting version (a phone that saved before it had pulled the record, so its
// values may be defaults), the server's.
function pick(path, ours, theirs, known) {
  const k = path[path.length - 1];
  if (k === 'nextDue' && typeof ours === 'string' && typeof theirs === 'string') return ours > theirs ? ours : theirs;
  return known ? ours : theirs;
}

const GONE = Symbol('gone');

// Three-way merge of plain JSON: base is what both phones started from (undefined if unknown).
export function merge3(base, ours, theirs, path = [], known = base !== undefined) {
  if (same(ours, theirs)) return ours;
  if (base !== undefined && same(base, ours)) return theirs;
  if (base !== undefined && same(base, theirs)) return ours;
  if (isObj(ours) && isObj(theirs)) {
    const b = isObj(base) ? base : {};
    const out = {};
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(ours)])) {
      const v = mergeSlot(k in b ? b[k] : GONE, k in ours ? ours[k] : GONE, k in theirs ? theirs[k] : GONE, [...path, k], known);
      if (v !== GONE) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(ours) && Array.isArray(theirs)) {
    let b = Array.isArray(base) ? base : [];
    const pays = isPayments(path, [...b, ...ours, ...theirs]);
    if (pays) { b = withIds(b); ours = withIds(ours); theirs = withIds(theirs); }
    // Chapters: a set. What either phone added is in, what either took off is out.
    if (path[path.length - 1] === 'chapters' && [...b, ...ours, ...theirs].every((c) => typeof c === 'number')) {
      const has = (list, c) => list.includes(c);
      const all = new Set([...b, ...ours, ...theirs]);
      return [...all].filter((c) => (known ? (has(ours, c) || !has(b, c)) && (has(theirs, c) || !has(b, c)) && (has(ours, c) || has(theirs, c)) : true)).sort((x, y) => x - y);
    }
    const key = keyOf(path, [...b, ...ours, ...theirs]);
    if (key) {
      const mb = keyed(key, b), mo = keyed(key, ours), mt = keyed(key, theirs);
      const out = [];
      // Their order first, then anything only this phone added.
      for (const k of new Set([...mt.keys(), ...mo.keys()])) {
        const v = mergeSlot(mb.has(k) ? mb.get(k) : GONE, mo.has(k) ? mo.get(k) : GONE, mt.has(k) ? mt.get(k) : GONE, [...path, k], known);
        if (v !== GONE) out.push(v);
      }
      if (pays) {
        const only = (m, other) => new Set([...m.keys()].filter((k) => !mb.has(k) && !other.has(k)));
        return joinPayments(out, only(mo, mt), only(mt, mo));
      }
      if (isDated(path, out)) out.sort((x, y) => x.date.localeCompare(y.date));
      return out;
    }
  }
  return pick(path, ours, theirs, known);
}

// One field or list item. GONE means missing (deleted, or never there).
function mergeSlot(b, o, t, path, known) {
  if (o === GONE && t === GONE) return GONE;
  if (o === GONE) return known && b !== GONE && same(b, t) ? GONE : t;   // this phone deleted it, unless the other changed it
  if (t === GONE) return known && b !== GONE && same(b, o) ? GONE : o;   // the other phone deleted it
  return merge3(b === GONE ? undefined : b, o, t, path, known);
}

// A change saved by an older version of the app (Jen, Dec 1): that version rebuilt the record
// from the fields it knew, so a field a newer version added is missing from it, not deleted.
// Each one missing is put back from the version it started from, in lists item by item too
// (payments, anything with an id), before the merge.
export function fillMissing(ours, base, path = []) {
  if (isObj(ours) && isObj(base)) {
    const out = { ...ours };
    for (const k of Object.keys(base)) out[k] = k in ours ? fillMissing(ours[k], base[k], [...path, k]) : base[k];
    return out;
  }
  if (Array.isArray(ours) && Array.isArray(base)) {
    if (isPayments(path, [...ours, ...base])) { ours = withIds(ours); base = withIds(base); }
    const key = keyOf(path, [...ours, ...base]);
    if (!key) return ours;
    const was = keyed(key, base);
    return [...keyed(key, ours)].map(([k, x]) => (was.has(k) ? fillMissing(x, was.get(k), [...path, k]) : x));
  }
  return ours;
}

// A form saves a box nobody filled in as empty ('', null, [] or false) even when the record never
// had it. That's no change of hers, so it's put back as it was before the merge and can't clear what
// another phone filled in meanwhile (the Dec 29 review, C1).
const blank = (v) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length);
export function sameBlanks(ours, base) {
  if (!isObj(ours) || !isObj(base)) return ours;
  const out = { ...ours };
  for (const k of new Set([...Object.keys(ours), ...Object.keys(base)])) {
    if (!blank(ours[k]) || !blank(base[k])) { if (k in ours) out[k] = sameBlanks(ours[k], base[k]); }
    else if (k in base) out[k] = base[k];
    else delete out[k];
  }
  return out;
}
