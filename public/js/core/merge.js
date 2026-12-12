// Two phones changing the same record at once (Session 1 step 7). A bill, a card and the work
// setup are each one record, so the later of two saves used to replace the earlier one in
// full: a payment marked on one phone was lost when the other phone changed the amount.
// These records now carry the version they were changed from (base). When the server turns a
// save down because another phone saved first, this phone merges its change with that one:
// whatever only one side changed is kept, payments from both phones are kept, and the
// merged record is saved again.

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
// the due date they paid, anything with an id (work schedules) by its id. Other lists are
// one value each.
function keyOf(path, list) {
  if (path[path.length - 1] === 'payments' && list.every((p) => isObj(p) && typeof p.due === 'string')) return (p) => p.due;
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
    const b = Array.isArray(base) ? base : [];
    // Chapters: a set. What either phone added is in, what either took off is out.
    if (path[path.length - 1] === 'chapters' && [...b, ...ours, ...theirs].every((c) => typeof c === 'number')) {
      const has = (list, c) => list.includes(c);
      const all = new Set([...b, ...ours, ...theirs]);
      return [...all].filter((c) => (known ? (has(ours, c) || !has(b, c)) && (has(theirs, c) || !has(b, c)) && (has(ours, c) || has(theirs, c)) : true)).sort((x, y) => x - y);
    }
    const key = keyOf(path, [...b, ...ours, ...theirs]);
    if (key) {
      const byKey = (list) => new Map(list.map((x) => [key(x), x]));
      const mb = byKey(b), mo = byKey(ours), mt = byKey(theirs);
      const out = [];
      // Their order first, then anything only this phone added.
      for (const k of new Set([...mt.keys(), ...mo.keys()])) {
        const v = mergeSlot(mb.has(k) ? mb.get(k) : GONE, mo.has(k) ? mo.get(k) : GONE, mt.has(k) ? mt.get(k) : GONE, [...path, k], known);
        if (v !== GONE) out.push(v);
      }
      if (path[path.length - 1] === 'payments') out.sort((x, y) => x.due.localeCompare(y.due));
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
// (payments by due date, anything with an id), before the merge.
export function fillMissing(ours, base, path = []) {
  if (isObj(ours) && isObj(base)) {
    const out = { ...ours };
    for (const k of Object.keys(base)) out[k] = k in ours ? fillMissing(ours[k], base[k], [...path, k]) : base[k];
    return out;
  }
  if (Array.isArray(ours) && Array.isArray(base)) {
    const key = keyOf(path, [...ours, ...base]);
    if (!key) return ours;
    const was = new Map(base.map((x) => [key(x), x]));
    return ours.map((x) => (was.has(key(x)) ? fillMissing(x, was.get(key(x)), [...path, key(x)]) : x));
  }
  return ours;
}
