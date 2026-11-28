import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeD1 } from './fake-d1.js';
import { applyPending, migrationStatus, schemaIsCurrent } from '../worker/src/migrate.js';
import { splitStatements } from '../worker/src/lib/sql.js';
import worker from '../worker/src/index.js';

const tables = async (db) => (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results.map((r) => r.name);

test('every migration applies to an empty database and makes every table', async () => {
  const db = fakeD1();
  const { log, halted } = await applyPending(db);
  assert.equal(halted, false);
  assert.ok(log.every((l) => l.ok));
  for (const t of ['households', 'devices', 'key_wraps', 'pair_invites', 'records', 'rate_limits', '_migrations']) assert.ok((await tables(db)).includes(t), t);
  assert.equal(await schemaIsCurrent(db), true);
  assert.deepEqual((await applyPending(db)).log, [], 'applying twice runs nothing');
});

test('an edited migration reads as drifted and is never applied over', async () => {
  const db = fakeD1();
  await applyPending(db, [{ id: '0001', name: 'one', sql: 'CREATE TABLE a (x TEXT);' }]);
  const edited = [{ id: '0001', name: 'one', sql: 'CREATE TABLE a (x TEXT, y TEXT);' }];
  assert.equal((await migrationStatus(db, edited))[0].state, 'drifted');
  assert.equal(await schemaIsCurrent(db, edited), false);
  assert.deepEqual((await applyPending(db, edited)).log, []);
});

test('a failing migration lands nothing and stops the ones after it', async () => {
  const db = fakeD1();
  const list = [
    { id: '0001', name: 'good', sql: 'CREATE TABLE a (x TEXT);' },
    { id: '0002', name: 'bad', sql: 'CREATE TABLE b (x TEXT); INSERT INTO nowhere VALUES (1);' },
    { id: '0003', name: 'later', sql: 'CREATE TABLE c (x TEXT);' },
  ];
  const { log, halted } = await applyPending(db, list);
  assert.equal(halted, true);
  assert.deepEqual(log.map((l) => [l.id, l.ok]), [['0001', true], ['0002', false]]);
  const t = await tables(db);
  assert.ok(t.includes('a') && !t.includes('b') && !t.includes('c'));
});

test('an orphaned migration (rolled back past it) does not pause the API', async () => {
  const db = fakeD1();
  await applyPending(db, [{ id: '0001', name: 'one', sql: 'CREATE TABLE a (x TEXT);' }, { id: '0002', name: 'two', sql: 'CREATE TABLE b (x TEXT);' }]);
  const older = [{ id: '0001', name: 'one', sql: 'CREATE TABLE a (x TEXT);' }];
  assert.equal((await migrationStatus(db, older)).find((m) => m.id === '0002').state, 'orphaned');
  assert.equal(await schemaIsCurrent(db, older), true);
});

test('statements split on semicolons, but not inside strings or comments', () => {
  assert.deepEqual(splitStatements("CREATE TABLE a (x TEXT DEFAULT 'a;b'); -- c;d\nCREATE TABLE b (y TEXT);"),
    ["CREATE TABLE a (x TEXT DEFAULT 'a;b')", 'CREATE TABLE b (y TEXT)']);
});

test('a new deploy applies its pending migrations by itself on the first request', async () => {
  const env = { DB: fakeD1(), SETUP_SECRET: 's' };
  assert.equal(await schemaIsCurrent(env.DB), false);
  const health = await (await worker.fetch(new Request('https://x.example/api/health'), env)).json();
  assert.deepEqual(health, { ok: true, sync: true, maintenance: false });
  assert.equal(await schemaIsCurrent(env.DB), true);
});

test('a drifted migration is never re-run by itself: sync waits for Ray', async () => {
  const env = { DB: fakeD1() };
  await applyPending(env.DB);
  await env.DB.prepare("UPDATE _migrations SET checksum = 'edited' WHERE id = '0001'").run();
  const res = await worker.fetch(new Request('https://x.example/api/devices'), env);
  assert.equal(res.status, 503);
  assert.equal((await res.json()).error, 'maintenance');
});

test('a migration that fails by itself pauses sync, and is not retried on every request', async (t) => {
  const env = { DB: fakeD1() };
  // A leftover table without the column the schema's index needs makes 0001 fail.
  await env.DB.prepare('CREATE TABLE records (household_id TEXT, id TEXT)').run();
  t.mock.method(console, 'error', () => {});
  const health = async () => (await worker.fetch(new Request('https://x.example/api/health'), env)).json();
  assert.equal((await health()).maintenance, true);
  const tries = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'households'").first()).n;
  assert.equal(await tries(), 0, 'nothing from the failed migration landed');
  assert.equal((await health()).maintenance, true);
  assert.equal(console.error.mock.callCount(), 1, 'the second request waited instead of retrying');
});
