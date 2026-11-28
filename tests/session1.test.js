// Session 1 (changes never get lost): steps 1, 4, 5 and 6. Steps 2, 3 and 7 are in sync.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { newHouseholdKey } from '../public/js/core/crypto.js';
import { shouldRedraw } from '../public/js/core/redraw.js';
import { fileToRemoveOnSwap, fileToRemoveOnSave } from '../public/js/core/labs.js';
import { heldLines } from '../public/js/core/activity.js';

const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');

test('step 1: every section is in one list, loaded at unlock and again after a sync brings changes', () => {
  const list = /const SECTIONS = \[([^\]]+)\]/.exec(app);
  assert.ok(list, 'app.js has one list of sections');
  const sections = list[1].split(',').map((x) => x.trim());
  // Every loader of her information (all but the helper's Her phones, which asks the server).
  const loaders = [...app.matchAll(/^async function (load[A-Z]\w*)\(\)/gm)].map((m) => m[1]).filter((n) => n !== 'loadHerPhones' && n !== 'loadAll');
  for (const name of loaders) assert.ok(sections.includes(name), `${name} is reloaded after a sync`);
  for (const name of ['loadSettings', 'loadMoney', 'loadTithes', 'loadFood']) assert.ok(sections.includes(name), name);
  const body = (fn) => app.slice(app.indexOf(`async function ${fn}(`), app.indexOf('\n}\n', app.indexOf(`async function ${fn}(`)));
  assert.match(body('afterUnlock'), /await loadAll\(\)/);
  assert.match(body('syncOnce'), /if \(pulled\) await loadAll\(\)/);
  assert.doesNotMatch(body('syncOnce'), /loadWork\(\)/, 'no hand-kept list of some sections');
});

test('step 6: a sync never redraws the screen while she is typing in it', () => {
  assert.equal(shouldRedraw({ screen: 'settings', pulled: 0, typing: true }), false);
  assert.equal(shouldRedraw({ screen: 'settings', pulled: 0, typing: false }), true);
  assert.equal(shouldRedraw({ screen: 'money', pulled: 2 }), true);
  assert.equal(shouldRedraw({ screen: 'food', pulled: 1, typing: true }), false);
  assert.equal(shouldRedraw({ screen: 'billEdit', pulled: 3 }), false, 'a form she is filling in stays as it is');
  assert.equal(shouldRedraw({ screen: 'today', pulled: 0 }), false);
});

test('step 5: re-reading a kept lab report keeps its file until Save', () => {
  const kept = { id: 'file-kept0001' }, picked = { id: 'file-new00001' }, again = { id: 'file-new00002' };
  const draft = { replaces: 'lab-1', kept: kept.id, file: kept };
  assert.equal(fileToRemoveOnSwap(draft), null, 'choosing another file leaves the kept one');
  draft.file = picked;
  assert.equal(fileToRemoveOnSwap(draft), picked.id, 'a file this draft added can go');
  draft.file = again;
  assert.equal(fileToRemoveOnSave(draft), kept.id, 'the old file goes once the new one is saved');
  assert.equal(fileToRemoveOnSave({ replaces: 'lab-1', kept: kept.id, file: kept }), null, 'read again, same file: nothing removed');
  assert.equal(fileToRemoveOnSave({ file: picked }), null, 'a new report removes nothing');
});

test('step 3: what sync set aside, in words for Her phones', () => {
  assert.deepEqual(heldLines([{ table: 'labs', why: 'too_big' }]), ['A lab report is too big to sync.']);
  assert.deepEqual(heldLines([{ table: 'bills', why: 'too_big' }, { table: 'bills', why: 'too_big' }, { table: '', why: 'wont_open' }]),
    ['2 bills are too big to sync.', "1 change from another phone that this phone can't open yet."]);
  assert.deepEqual(heldLines([{ table: 'events', why: 'refused' }]), ["A calendar item wasn't taken by the server."]);
});

// Step 4 uses account.js over its own copy of the phone's database.
async function sheetPhone() {
  globalThis.Dexie = FakeDexie;
  const account = await import('../public/js/core/account.js');
  const store = await import('../public/js/core/store.js');
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret' };
  await applyPending(env.DB);
  globalThis.fetch = (url, opts) => worker.fetch(new Request('https://lifehack.test' + url, opts), env);
  return { account, store, env };
}

test('step 4: a new recovery sheet shows again until she says she printed it', async () => {
  const { account, store } = await sheetPhone();
  const key = await newHouseholdKey();
  const res = await fetch('/api/households', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Setup-Secret': 's3cret' },
    body: JSON.stringify({ deviceName: 'Mom S26 FE', publicKey: 'pk', recoveryWrap: 'rwrap', recoveryAuth: 'auth-sheet-test' }) });
  await store.setMeta('token', (await res.json()).token);
  const text = await account.newSheet(key);
  // The phone closes before she prints it. Next time she opens Lifehack:
  assert.deepEqual(await account.sheetToShow(key), { text, setup: false });
  assert.deepEqual(await account.sheetToShow(key), { text, setup: false }, 'and again, until she taps it');
  await account.sheetPrinted();
  assert.equal(await account.sheetToShow(key), null);
});

test("step 4: a sheet that never reached the server isn't shown; her old one still works", async () => {
  const { account, store } = await sheetPhone();
  const key = await newHouseholdKey();
  await store.setMeta('token', null);
  await store.setMeta('recoveryWrap', 'the-working-wrap');
  await account.keepSheet(key, 'AAAA BBBB', 'a-wrap-that-was-never-saved');
  assert.equal(await account.sheetToShow(key), null);
  assert.equal(await store.getMeta('pendingSheet'), undefined, 'dropped');
});

test('step 4: the sheet from first setup also shows again, then setup goes on', async () => {
  const { account, store } = await sheetPhone();
  const key = await newHouseholdKey();
  await store.setMeta('token', null);
  await store.setMeta('recoveryWrap', 'setup-wrap');
  await account.keepSheet(key, 'CCCC DDDD', 'setup-wrap', { setup: true });
  assert.deepEqual(await account.sheetToShow(key), { text: 'CCCC DDDD', setup: true });
  assert.match(app, /await account\.keepSheet\(key, recoveryText, recoveryWrap, \{ setup: true \}\)/, 'first setup keeps its sheet');
  assert.match(app, /if \(act === 'recoveryDone'\) \{\s+await account\.sheetPrinted\(\);/, 'tapping the button forgets it');
});
