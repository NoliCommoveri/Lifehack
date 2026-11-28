// A tiny in-memory stand-in for Dexie (IndexedDB), with only what core/store.js uses, so the
// phone's real sync code runs in tests. Each `new FakeDexie()` is its own phone.
function table(primary) {
  const rows = new Map();
  const copy = (r) => (r ? structuredClone(r) : r);
  const field = (r, f) => (f.startsWith('[') ? f.slice(1, -1).split('+').map((k) => r[k]) : r[f]);
  const cmp = (a, b) => (Array.isArray(a) ? a.join('\u0000').localeCompare(b.join('\u0000')) : a < b ? -1 : a > b ? 1 : 0);
  const coll = (pred) => ({
    toArray: async () => [...rows.values()].filter(pred).map(copy),
    count: async () => [...rows.values()].filter(pred).length,
  });
  return {
    _rows: rows,
    get: async (k) => copy(rows.get(k)),
    put: async (r) => { rows.set(r[primary], copy(r)); return r[primary]; },
    update: async (k, patch) => { const r = rows.get(k); if (!r) return 0; rows.set(k, { ...r, ...copy(patch) }); return 1; },
    delete: async (k) => { rows.delete(k); },
    toArray: async () => [...rows.values()].map(copy),
    where: (f) => ({
      equals: (v) => coll((r) => cmp(field(r, f), v) === 0),
      between: (lo, hi) => coll((r) => cmp(field(r, f), lo) >= 0 && cmp(field(r, f), hi) <= 0),
    }),
  };
}

export class FakeDexie {
  constructor() { this.tables = {}; }
  version() {
    return { stores: (spec) => {
      for (const [name, def] of Object.entries(spec)) if (!this[name]) this[name] = this.tables[name] = table(def.split(',')[0].trim());
      return this;
    } };
  }
  async transaction(_mode, ...args) { return args[args.length - 1](); }
}

// Loads a fresh copy of store.js as one phone (its own database and session).
let n = 0;
export async function phone() {
  globalThis.Dexie = FakeDexie;
  return import(`../public/js/core/store.js?phone=${++n}`);
}
