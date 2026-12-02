// Leaving a screen or the app (Jen, Dec 2): her phone's Back button, Lock Lifehack after, and
// staying open when her phone closes Lifehack in the background.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';
import { backTap, lockDue, lockChoice, LOCK_DEFAULT, LOCK_CHOICES } from '../public/js/core/leaving.js';

const MIN = 60 * 1000;

test('Lock Lifehack after: 1 hour to start, and each choice locks once she has been away that long', () => {
  assert.equal(LOCK_DEFAULT, 60);
  assert.equal(lockChoice(undefined), 60);
  assert.equal(lockChoice(7), 60); // not a choice
  assert.deepEqual(LOCK_CHOICES.map(([v]) => v), [5, 30, 60, 240, 'day']);
  const at = { leftAt: 0, leftDay: '2026-12-02', today: '2026-12-02' };
  assert.equal(lockDue({ ...at, after: 5, now: 4 * MIN }), false);
  assert.equal(lockDue({ ...at, after: 5, now: 6 * MIN }), true);
  assert.equal(lockDue({ ...at, after: 60, now: 59 * MIN }), false);
  assert.equal(lockDue({ ...at, after: 60, now: 61 * MIN }), true);
  assert.equal(lockDue({ ...at, after: 240, now: 200 * MIN }), false);
  // End of the day: open all day, locked once the date changes.
  assert.equal(lockDue({ ...at, after: 'day', now: 20 * 60 * MIN }), false);
  assert.equal(lockDue({ ...at, after: 'day', now: 0, today: '2026-12-03' }), true);
});

// A tiny stand-in for the screen, enough for querySelector with the selectors Back uses.
const screenWith = (els) => ({ querySelector: (sel) => els[sel] || null });

test("Back: Add's step before, then the arrow at the top, then Today; nothing on Today", () => {
  const addBack = { n: 'addBack' }, arrow = { n: 'arrow' }, todayTab = { n: 'today' };
  const all = { '[data-act="addBack"]': addBack, 'header.bar [aria-label="Back"]': arrow, 'nav.menu button': todayTab };
  assert.equal(backTap(screenWith(all), 'today'), null);
  assert.equal(backTap(screenWith(all), 'add'), addBack);
  assert.equal(backTap(screenWith({ ...all, '[data-act="addBack"]': null }), 'bills'), arrow);
  assert.equal(backTap(screenWith({ 'nav.menu button': todayTab }), 'calendar'), todayTab);
  assert.equal(backTap(screenWith({}), 'recovery'), null); // no menu (the sheet, setup): stays
});

test('the app and the prototype both use the same Back and the same Lock Lifehack after choices', () => {
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const proto = readFileSync(new URL('../public/prototype/proto.js', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../public/js/screens/settings.js', import.meta.url), 'utf8');
  for (const src of [app, proto]) assert.match(src, /addEventListener\('popstate'[\s\S]{0,200}backTap\(root, st\.screen\)\?\.click\(\)/);
  for (const src of [settings, proto]) assert.match(src, /<p class="label">Lock Lifehack after<\/p>.*LOCK_CHOICES\.map/);
  assert.match(readFileSync(new URL('../public/prototype/build.mjs', import.meta.url), 'utf8'), /'js\/core\/leaving\.js'/);
});

test('staying open: reopening within the time opens every key; after it, or after Lock now, the lock screen', async () => {
  globalThis.Dexie = FakeDexie;
  const store = await import('../public/js/core/store.js');
  const unlock = await import('../public/js/core/unlock.js');
  const c = await import('../public/js/core/crypto.js');
  const made = await unlock.newHouseholdKeys();
  await unlock.saveNewHousehold(made, '482913');
  const ring = await unlock.unlockWithPin('482913');
  const day = '2026-12-02';
  await unlock.keepOpen(ring, { now: 0, today: day });
  const kept = await store.getMeta('stay');
  assert.equal(kept.stayKey.extractable, false); // can't be read out of the phone's browser
  const same = async (r) => {
    const blob = await c.encryptRecord(ring.keys.get(1), { hi: 1 }, 'x');
    assert.deepEqual(await c.decryptRecord(r.keys, blob, 'x'), { hi: 1 });
  };
  // Samsung closed it 10 minutes after she left: straight back in.
  const back = await unlock.reopen({ now: 10 * MIN, today: day, after: 60, lockDue });
  await same(back);
  // She kept using it: the time runs from when she last left.
  await unlock.stillHere({ now: 50 * MIN, today: day });
  assert.ok(await unlock.reopen({ now: 100 * MIN, today: day, after: 60, lockDue }));
  // Gone too long: the lock screen, and the pass is gone.
  assert.equal(await unlock.reopen({ now: 200 * MIN, today: day, after: 60, lockDue }), null);
  assert.equal(await store.getMeta('stay'), undefined);
  // Lock Lifehack now throws it away too.
  await unlock.keepOpen(ring, { now: 0, today: day });
  await unlock.dropStay();
  assert.equal(await unlock.reopen({ now: 1, today: day, after: 60, lockDue }), null);
});
