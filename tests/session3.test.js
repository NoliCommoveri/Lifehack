// Session 3 of the review fixes: tidy-ups (steps 13 to 19). Step 20 is notes only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import worker, { housekeeping, HELP_KEEP_MS, RESTORE_WAIT_MS } from '../worker/src/index.js';
import { sendDue, b64u } from '../worker/src/push.js';
import { fakeD1 } from './fake-d1.js';
import { fakeR2 } from './fake-r2.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';
import { phone } from './fake-dexie.js';
import { newHouseholdKey } from '../public/js/core/crypto.js';
import { createClock } from '../public/js/core/hlc.js';
import { filesOf, droppedFiles, filesToForget } from '../public/js/core/photos.js';
import { APP_VERSION } from '../public/js/config.js';
// The app sends its version with every sync and reminder list (the server turns an older app's saves down).
const withVersion = (path, b) => (b && typeof b === 'object' && /^\/api\/(sync|reminders)$/.test(path) && !('appVersion' in b) ? { ...b, appVersion: APP_VERSION } : b);


// The screens: the router and every section file (Session 4 split them up).
const app = [new URL('../public/js/app.js', import.meta.url), ...readdirSync(new URL('../public/js/screens/', import.meta.url)).map((f) => new URL('../public/js/screens/' + f, import.meta.url))].map((u) => readFileSync(u, 'utf8')).join('\n');
const DAY = 24 * 3600 * 1000;
const body = (fn) => { const i = app.indexOf(fn); return app.slice(i, app.indexOf('\n}\n', i)); };
const caseOf = (name) => { const i = app.indexOf(`case '${name}':`); return app.slice(i, app.indexOf('\n    case ', i + 10)); };

async function server() {
  const env = { DB: fakeD1(), FILES: fakeR2(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: 'https://lifehack.immotus.app' };
  await applyPending(env.DB);
  const requests = [];
  globalThis.fetch = (url, opts = {}) => { requests.push(`${opts.method || 'GET'} ${url}`); return worker.fetch(new Request('https://lifehack.test' + url, opts), env); };
  const call = async (method, path, { token, body: b, headers = {} } = {}) => {
    const res = await worker.fetch(new Request('https://lifehack.test' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: b ? JSON.stringify(withVersion(path, b)) : undefined }), env);
    return { status: res.status, data: await res.json() };
  };
  const auth = 'auth-' + Math.random().toString(36).slice(2);
  const hh = await call('POST', '/api/households', { headers: { 'X-Setup-Secret': 's3cret' }, body: { deviceName: 'Mom S26 FE', publicKey: 'pk', recoveryWrap: 'rwrap', recoveryAuth: auth } });
  return { env, call, requests, token: hh.data.token, householdId: hh.data.householdId, auth };
}
async function openPhone(token) {
  const store = await phone();
  await store.setMeta('token', token);
  await store.openSession(await newHouseholdKey(), createClock('phone'));
  return store;
}

// ---------- step 13: photos are cleaned up ----------
test('step 13: which photos a record uses, and which an edit dropped', () => {
  assert.deepEqual(filesOf('expenses', { amount: 20, file: { id: 'receipt00001', kind: 'photo' } }), ['receipt00001']);
  assert.deepEqual(filesOf('tithe_expenses', { amount: 20 }), []);
  assert.deepEqual(filesOf('labs', { file: { id: 'report000001', kind: 'pdf' } }), ['report000001']);
  assert.deepEqual(filesOf('recipe', { photoFileIds: ['card00000001'], picture: { id: 'pic000000001' } }), ['card00000001', 'pic000000001']);
  assert.deepEqual(filesOf('recipe', null), []);
  assert.deepEqual(droppedFiles('recipe', { photoFileIds: ['old000000001'] }, { photoFileIds: ['new000000001'] }), ['old000000001'], 'a replaced recipe photo');
  assert.deepEqual(droppedFiles('recipe', { photoFileIds: ['same00000001'] }, { photoFileIds: ['same00000001'] }), []);
  assert.deepEqual(droppedFiles('recipe', null, { photoFileIds: ['new000000001'] }), [], 'a new recipe drops nothing');
});

test('step 13: every delete of something with photos keeps them until its Undo is gone', () => {
  for (const name of ['expDelete', 'texpDelete', 'rDelete', 'labDeleteFile']) {
    assert.match(caseOf(name), /offerUndo\([\s\S]*\{ files: photos\.filesOf\(/, `${name} hands its photos to the Undo`);
  }
  assert.match(body('async function deleteLab'), /offerUndo\([\s\S]*\{ files: photos\.filesOf\(/, 'a deleted lab report hands its file to the Undo');
  // Saved, then undone: the photo goes with it.
  for (const name of ['expSave', 'texpSave']) assert.match(caseOf(name), /offerUndo\([\s\S]*await store\.remove\(id\)[\s\S]*store\.removeFile\(f\)/, name);
  // A replaced recipe photo is removed when the recipe is saved.
  assert.match(caseOf('rSave'), /photos\.droppedFiles\('recipe', before, recipe\)/);
  // The Undo bar: its photos go when it times out, is replaced or the phone locks; Undo keeps them.
  assert.match(body('function dropUndo'), /store\.releaseFiles\(u\.files, \{ remove: true \}\)/);
  assert.match(body('function offerUndo'), /dropUndo\(\)/);
  assert.match(body('function lockNow'), /dropUndo\(\)/);
  assert.match(caseOf('undo'), /store\.releaseFiles\(u\.files, \{ remove: false \}\)/);
  assert.match(body('async function afterUnlock'), /store\.removeHeldFiles\(\)/, 'closed during an Undo: removed at the next unlock');
});

test('step 13: deleting a lab report uses Undo, not "Are you sure?"', () => {
  assert.doesNotMatch(caseOf('labDelete'), /confirm\(/);
  assert.match(caseOf('labDelete'), /await deleteLab\(r\)/);
  assert.match(body('async function deleteLab'), /offerUndo\(text,/);
  assert.match(body('async function deleteLab'), /`Deleted the lab report from \$\{day\}\.`/);
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  assert.match(proto, /case 'labDocDelete'[\s\S]{0,800}undoBar\(`Deleted the lab report from/, 'the prototype shows it too');
});

// Deleting a report that has its PDF or photo and saved results asks whether the results go too.
test('lab report delete: asks whether the records go too, in the app and the prototype', () => {
  const ASK = 'Delete the records stored in the app’s memory as well?';
  assert.match(caseOf('labDelete'), /if \(r\.data\.file && r\.data\.results\.length\) \{ st\.labAsk = r\.id;/, 'asks only when there is both a file and results');
  assert.ok(body('const labAskHtml').includes(ASK));
  assert.match(body('const labAskHtml'), /data-act="labDeleteAll"[\s\S]*Yes, delete them too[\s\S]*data-act="labDeleteFile"[\s\S]*No, keep them[\s\S]*data-act="labAskNo">Cancel/);
  // No: the file goes, the results stay, and Undo puts the file back on the same record.
  const no = caseOf('labDeleteFile');
  assert.match(no, /const data = \{ \.\.\.r\.data, file: null \};/);
  assert.match(no, /store\.put\('labs', data, \{ id: r\.id/);
  assert.doesNotMatch(no, /store\.remove\(/, 'the results are not removed');
  assert.match(no, /offerUndo\([\s\S]*store\.put\('labs', r\.data, \{ id: r\.id/);
  // Yes: everything goes, with Undo.
  assert.match(caseOf('labDeleteAll'), /await deleteLab\(r\)/);
  assert.match(body('async function deleteLab'), /and its records\./);
  // Only someone who may change things sees or uses it.
  for (const a of ['labDeleteAll', 'labDeleteFile']) assert.match(app, new RegExp(`edits: \\[[^\\]]*'${a}'`));
  // The prototype asks the same, in the same words, and never says "numbers" in the question.
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  assert.ok(proto.includes(ASK));
  for (const a of ['labDeleteAll', 'labDeleteFile', 'labAskNo']) assert.match(proto, new RegExp(`case '${a}'`));
  assert.doesNotMatch(ASK, /number/i);
});

test('step 13: photos held for an Undo are removed when it goes, kept when she taps Undo', async () => {
  const { token, env, householdId } = await server();
  const store = await openPhone(token);
  const a = await store.putFile(new Uint8Array([1, 2, 3]), 'receipt-undo-a');
  const b = await store.putFile(new Uint8Array([4, 5, 6]), 'receipt-undo-b');
  await store.sendFiles('', token);
  assert.ok(env.FILES.objects.has(`${householdId}/${a}`));

  // Two Undos at once (one replacing the other) don't lose either list.
  await Promise.all([store.holdFiles([a]), store.holdFiles([b])]);
  assert.deepEqual((await store.getMeta('filesHeld')).sort(), [a, b].sort());
  await store.releaseFiles([b], { remove: false }); // she tapped Undo
  assert.deepEqual(await store.getMeta('filesHeld'), [a]);
  // The phone closed before the other Undo went: the next unlock removes it.
  await store.removeHeldFiles();
  assert.deepEqual(await store.getMeta('filesHeld'), []);
  await store.sendFiles('', token);
  assert.equal(env.FILES.objects.has(`${householdId}/${a}`), false, 'removed from storage');
  assert.equal(env.FILES.objects.has(`${householdId}/${b}`), true, 'the undone one stays');
});

test('step 13: a photo deleted while it was still uploading is removed there too', async () => {
  const { token, env, householdId } = await server();
  const store = await openPhone(token);
  const id = await store.putFile(new Uint8Array([7, 7, 7]), 'receipt-midway');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const res = await realFetch(url, opts);
    if (opts?.method === 'PUT') await store.removeFile(id); // she deletes it while it's on its way
    return res;
  };
  await store.sendFiles('', token);
  globalThis.fetch = realFetch;
  assert.equal(env.FILES.objects.has(`${householdId}/${id}`), true, 'it arrived');
  assert.equal(await store.filesWaiting(), 1, 'still marked to delete there');
  await store.sendFiles('', token);
  assert.equal(env.FILES.objects.has(`${householdId}/${id}`), false, 'and is gone from storage');
  assert.equal(await store.filesWaiting(), 0);
});

// ---------- step 14: opened photos don't fill her phone ----------
test('step 14: the least recently opened go first, never one still to send, never the one just opened', () => {
  const rows = [
    { id: 'a', size: 40, usedAt: 1 }, { id: 'b', size: 40, usedAt: 3 }, { id: 'c', size: 40, usedAt: 2, pending: 1 }, { id: 'd', size: 40, usedAt: 0 },
  ];
  assert.deepEqual(filesToForget(rows, 200), [], 'under the limit: nothing');
  assert.deepEqual(filesToForget(rows, 100), ['d', 'a'], 'oldest opened first; c is still to send');
  assert.deepEqual(filesToForget(rows, 100, 'd'), ['a', 'b'], 'd was just opened: kept');
  assert.deepEqual(filesToForget(rows, 120, null), ['d']);
});

test('step 14: photos opened on a phone are kept up to the limit, then fetched again when opened', async () => {
  const { token } = await server();
  const mom = await openPhone(token);
  // Her phone takes three photos; they reach the server.
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push(await mom.putFile(new Uint8Array(1000).fill(i + 1), 'photo-cache-' + i));
  await mom.sendFiles('', token);
  // Her tablet (same household key) opens all three, with room for about two.
  const tablet = await phone();
  await tablet.setMeta('token', token);
  await tablet.openSession(mom.sessionRing(), createClock('tablet'));
  const bytes = (await mom.db.files.get(ids[0])).enc.length;
  for (const id of ids) {
    assert.equal((await tablet.getFile(id, '', token))[0], ids.indexOf(id) + 1);
    await tablet.trimFiles(id, bytes * 2 + 10);
  }
  assert.deepEqual((await tablet.db.files.toArray()).map((r) => r.id).sort(), [ids[1], ids[2]], 'the first one opened went');
  // Opening it again fetches it again; it's safe on the server.
  assert.equal((await tablet.getFile(ids[0], '', token))[0], 1);
  // Her phone never lets go of one that hasn't been sent yet.
  const waiting = await mom.putFile(new Uint8Array(5000), 'photo-not-sent');
  await mom.trimFiles(null, 0);
  assert.ok(await mom.db.files.get(waiting), 'still waiting to send: kept');
  assert.equal(await mom.db.files.get(ids[0]), undefined, 'already on the server: let go');
});

// ---------- step 15: no reminder twice ----------
test('step 15: two sender runs at once send each reminder once', async () => {
  const { env, call, token } = await server();
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const p256dh = b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), auth = b64u(crypto.getRandomValues(new Uint8Array(16)));
  await call('POST', '/api/push/subscribe', { token, body: { endpoint: 'https://fcm.googleapis.com/fcm/send/mom', p256dh, auth } });
  const now = Date.now();
  await call('POST', '/api/reminders', { token, body: { reminders: [{ at: now - 60_000, text: 'Appointment today at 10:30 am', tag: 'r1' }, { at: now - 30_000, text: 'Something to do today', tag: 'r2' }] } });
  let pushes = 0;
  // A slow push service, so the two runs overlap.
  const fetchFn = async () => { pushes++; await new Promise((r) => setTimeout(r, 15)); return new Response(null, { status: 201 }); };
  const [a, b] = await Promise.all([sendDue(env, { now, fetchFn }), sendDue(env, { now, fetchFn })]);
  assert.equal(pushes, 2, 'each reminder once');
  assert.equal(a.sent + b.sent, 2);
  const w = (await call('GET', '/api/reminders', { token })).data;
  assert.equal(w.sentWeek, 2); assert.equal(w.failedWeek, 0);
});

// ---------- step 16: locking forgets everything ----------
test('step 16: locking clears every field of her information, the grocery list, recipes and work schedule too', () => {
  const lock = body('function lockNow');
  assert.match(lock, /for \(const k of Object\.keys\(st\)\) if \(!KEEP_ON_LOCK\.has\(k\)\) delete st\[k\]/);
  assert.match(lock, /store\.closeSession\(\)/);
  assert.match(lock, /Object\.assign\(st, ST_START\)/, 'back as the app opens');
  assert.match(app, /export const st = \{[^}]+\};\nexport const ST_START = \{ \.\.\.st \};/, 'ST_START is taken before anything of hers is loaded');
  const keep = /const KEEP_ON_LOCK = new Set\(\[([^\]]+)\]\)/.exec(app)[1].split(',').map((x) => x.trim().replace(/'/g, ''));
  for (const k of ['gItems', 'gStores', 'gDeals', 'recipes', 'rDraft', 'work', 'weeks', 'overrides', 'settings', 'bills', 'labs', 'contacts']) assert.ok(!keep.includes(k), `${k} goes`);
  assert.deepEqual(keep.sort(), ['homeTz', 'prf'], 'only what the lock screen needs');
});

// ---------- step 17: server housekeeping ----------
test('step 17: old rate-limit rows, used pairing codes and Help rows over 90 days old are cleared', async () => {
  const { env, call, token } = await server();
  const now = Date.now();
  await env.DB.prepare('INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 3), (?3, ?4, 1)').bind('old-key', now - 3 * 3600 * 1000, 'dev:fresh', now).run();
  const inv = (await call('POST', '/api/pair/invite', { token, body: { kind: 'owner' } })).data;
  await call('POST', '/api/pair/claim', { body: { code: inv.code, deviceName: 'Tablet', publicKey: 'pk2' } });
  await call('POST', '/api/pair/invite', { token, body: { kind: 'owner' } }); // still open
  await env.DB.prepare("INSERT INTO help_requests (household_id, device_id, screen, at, reached) SELECT household_id, id, 'Today', ?1, 1 FROM devices LIMIT 1").bind(now - HELP_KEEP_MS - 1000).run();
  await env.DB.prepare("INSERT INTO help_requests (household_id, device_id, screen, at, reached) SELECT household_id, id, 'Money', ?1, 1 FROM devices LIMIT 1").bind(now - 1000).run();

  const out = await housekeeping(env, { now });
  assert.equal(out.rateLimits, 1); assert.equal(out.codes, 1); assert.equal(out.help, 1);
  const count = async (sql) => (await env.DB.prepare(sql).first()).n;
  assert.equal(await count("SELECT COUNT(*) AS n FROM rate_limits WHERE key = 'old-key'"), 0);
  assert.ok(await count("SELECT COUNT(*) AS n FROM rate_limits WHERE key = 'dev:fresh'"));
  assert.equal(await count('SELECT COUNT(*) AS n FROM pair_invites'), 1, 'the open code stays');
  assert.equal((await call('GET', '/api/help', { token })).data.requests.length, 1);
  // A code past its 15 minutes goes too.
  assert.equal((await housekeeping(env, { now: now + 16 * 60 * 1000 })).codes, 1);
  // /ops shows when it last ran.
  const h = await healthCheck(env);
  assert.equal(h.reminders.housekeeping.at, now + 16 * 60 * 1000);
});

test('step 17: the change counter only goes up for changes that are saved', async () => {
  const { env, call, token, householdId } = await server();
  const seq = async () => (await env.DB.prepare('SELECT seq FROM households WHERE id = ?1').bind(householdId).first()).seq;
  const ch = (hlc, id = 'record-000001') => ({ id, hlc, ct: 'v1.abc' });
  await call('POST', '/api/sync', { token, body: { changes: [ch('1764300000000-00000-phoneA'), ch('1764300000000-00000-phoneA', 'record-000002')] } });
  assert.equal(await seq(), 2);
  const older = await call('POST', '/api/sync', { token, body: { cursor: 2, changes: [ch('1764200000000-00000-phoneB')] } });
  assert.equal(older.data.rejected.length, 1, 'an older edit is turned down');
  assert.equal(await seq(), 2, 'and the counter stays');
  assert.equal(older.data.changes.length, 0);
  const newer = await call('POST', '/api/sync', { token, body: { cursor: 2, changes: [ch('1764400000000-00000-phoneB')] } });
  assert.equal(await seq(), 3);
  assert.deepEqual(newer.data.changes.map((c) => [c.id, c.seq]), [['record-000001', 3]]);
  // Two changes in one sync: one saved, one turned down. Every saved one still gets its own number.
  await call('POST', '/api/sync', { token, body: { cursor: 3, changes: [ch('1764100000000-00000-phoneB'), ch('1764500000000-00000-phoneB', 'record-000002')] } });
  assert.equal(await seq(), 4);
  const all = (await call('POST', '/api/sync', { token, body: { cursor: 0 } })).data.changes;
  assert.deepEqual(all.map((c) => c.seq), [3, 4]);
});

test("step 17: the Worker's helpers are written once", () => {
  const dir = new URL('../worker/src/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /function timingSafeEqual|function b64u|function unb64u/, `${f} has its own copy`);
    assert.doesNotMatch(src, /const (MIN|HOUR|DAY) = /, `${f} defines its own time units`);
    assert.doesNotMatch(src, /ALLOWED_ORIGIN \|\| 'https:\/\/lifehack/, `${f} works out the push sender's name itself`);
  }
});

// ---------- step 19: an unfinished restore doesn't leave a phone behind ----------
test('step 19: a phone added from the sheet that never syncs is removed after a day', async () => {
  const { env, call, token, auth } = await server();
  const restore = () => call('POST', '/api/restore', { body: { recoveryAuth: auth, deviceName: 'New phone', publicKey: 'pk-new' } });
  const left = (await restore()).data;      // she read the sheet, then put the phone down
  const finished = (await restore()).data;  // this one chose a PIN and synced
  await call('POST', '/api/sync', { token: finished.token, body: {} });
  const names = async () => (await call('GET', '/api/devices', { token })).data.devices.length;
  assert.equal(await names(), 3);

  assert.equal((await housekeeping(env, { now: Date.now() + RESTORE_WAIT_MS - 60_000 })).restores, 0, 'not before a day');
  assert.equal((await housekeeping(env, { now: Date.now() + RESTORE_WAIT_MS + 60_000 })).restores, 1);
  assert.equal(await names(), 2, 'gone from Phones and tablets');
  assert.equal((await call('POST', '/api/sync', { token: left.token, body: {} })).status, 401, 'it is signed out');
  assert.equal((await call('POST', '/api/sync', { token: finished.token, body: {} })).status, 200, 'the finished one stays');
  assert.equal((await call('POST', '/api/sync', { token, body: {} })).status, 200, 'her own phone, added at setup, stays');
});

// ---------- step 18: comments that are no longer true ----------
test('step 18: comments say what the code does', () => {
  const index = readFileSync(new URL('../worker/src/index.js', import.meta.url), 'utf8');
  assert.match(index, /never purged/);
  assert.doesNotMatch(index, /re-keying comes with Phase 3/i);
  assert.match(readFileSync(new URL('../worker/src/grocery.js', import.meta.url), 'utf8'), /one row per household under the made-up device id 'deals:<household>'/);
  assert.match(readFileSync(new URL('../worker/src/migrations/index.js', import.meta.url), 'utf8'), /a shipped file is never edited/);
  assert.doesNotMatch(readFileSync(new URL('../worker/src/migrations/index.js', import.meta.url), 'utf8'), /may still be edited/);
});
