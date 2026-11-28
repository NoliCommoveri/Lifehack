// A tiny stand-in for Cloudflare D1 on Node's built-in SQLite, so the Worker's
// real SQL runs in tests. Supports prepare/bind/first/all/run and batch (as a transaction).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function fakeD1(schemaPath) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(schemaPath, 'utf8'));
  const conv = (sql) => sql.replace(/\?(\d+)/g, (_, n) => `:p${n}`);
  const params = (args) => Object.fromEntries(args.map((v, i) => [`p${i + 1}`, v === undefined ? null : v]));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    _exec() { return db.prepare(conv(sql)).run(params(args)); },
    async first() { return db.prepare(conv(sql)).get(params(args)) ?? null; },
    async all() { return { results: db.prepare(conv(sql)).all(params(args)) }; },
    async run() { return this._exec(); },
  });
  return {
    prepare: (sql) => stmt(sql),
    async batch(list) {
      db.exec('BEGIN');
      try { const out = list.map((s) => s._exec()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
