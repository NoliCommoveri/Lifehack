// The Dec 29 independent review, finding by finding: S1, S2 (a change still waiting), H1, C1 (a form
// left open), C2 (Undo after a photo), M1 to M4 (payments), A1 to A3 (the calendar), C3 to C5 (is it
// one she has?), and the controls that already passed (C0, B0, B1, B2). Her phone is the app's own
// screens and store; the other phone is another copy of the store. Both sync through the real
// Worker over an in-memory database. Every record here is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie, phone } from './fake-dexie.js';
import { fakeD1 } from './fake-d1.js';
import worker from '../worker/src/index.js';
import { applyPending } from '../worker/src/migrate.js';
import { newHouseholdKey } from '../public/js/core/crypto.js';
import { createClock } from '../public/js/core/hlc.js';
import * as c from '../public/js/core/collection.js';
import * as money from '../public/js/core/money.js';
import * as ev from '../public/js/core/events.js';
import { fillsFrom } from '../public/js/core/meds.js';
import { merge3 } from '../public/js/core/merge.js';

globalThis.Dexie = FakeDexie;
const boxes = {}; // what's typed in a page's boxes, by id
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document = { getElementById: (id) => (id in boxes ? { value: boxes[id], focus() {} } : fakeRoot), querySelector: () => null, querySelectorAll: () => [], activeElement: null, addEventListener() {},
  createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {}, addEventListener() {} };
globalThis.confirm = () => true;
const { st, router, today, dropUndo } = await import('../public/js/screens/ui.js');
const her = await import('../public/js/core/store.js');
const coll = await import('../public/js/screens/collection.js');
const health = await import('../public/js/screens/health.js');
const moneyS = await import('../public/js/screens/money.js');
const cal = await import('../public/js/screens/calendar.js');
router.tab = () => null; router.draw = () => '';
const tap = (section, act, data = {}) => section.act(act, { dataset: data });
test.after(() => clearTimeout(st.undoT));

const LEAD = 60_000; // the other phone's clock runs a minute ahead, so what it saves sorts later
let hooks = {}; // before: runs once a sync has reached the server, before its answer is read
async function home({ lead = LEAD, app = false } = {}) {
  const env = { DB: fakeD1(), SETUP_SECRET: 's', ALLOWED_ORIGIN: 'https://lifehack.test' };
  await applyPending(env.DB);
  let offline = new Set();
  globalThis.fetch = async (url, opts = {}) => {
    const res = await worker.fetch(new Request('https://lifehack.test' + url, opts), env);
    const fn = hooks.before; hooks = {};
    if (fn && String(url).endsWith('/api/sync')) await fn();
    return res;
  };
  const made = await worker.fetch(new Request('https://lifehack.test/api/households', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Setup-Secret': 's' },
    body: JSON.stringify({ deviceName: 'A', publicKey: 'pk', recoveryWrap: 'w', recoveryAuth: 'a' + Math.random().toString(36).slice(2) }) }), env);
  const { token } = await made.json(), key = await newHouseholdKey();
  const A = app ? her : await phone(), B = await phone();
  if (app) {
    her.closeSession?.();
    for (const t of Object.values(her.db.tables)) t._rows.clear();
    clearTimeout(st.undoT);
    for (const k of Object.keys(st)) delete st[k];
    Object.assign(st, { screen: 'today', helper: false, editing: false, firstRun: false, settings: { home: 'America/Chicago', collectionStarted: true }, people: [], contacts: [], bdays: [], bills: [], cards: [], meds: [], events: [], dayNotes: [], cItems: [], cTags: [], cBuckets: [], cash: [], checks: [], paychecks: {} });
  }
  await A.openSession(key, createClock('phoneA'));
  await B.openSession(key, createClock('phoneB', () => Date.now() + lead));
  const go = (s) => (offline.has(s) ? null : s.sync('', token));
  // Three rounds each: everything both have has reached the other.
  const settle = async () => { for (let i = 0; i < 3; i++) { await A.sync('', token); await B.sync('', token); } };
  return { env, token, key, A, B, go, settle };
}
const both = async ({ A, B }, id) => { const a = (await A.get(id))?.data ?? null, b = (await B.get(id))?.data ?? null; assert.deepEqual(a, b, 'the same on both phones'); return a; };
const waiting = async (s) => (await s.db.records.toArray()).filter((r) => r.dirty).length;

// ---------- 1. a change still waiting is never lost ----------
test('S1: a change still waiting behind 500 others is kept when the other phone\'s change to the same thing comes in', async () => {
  const h = await home(), { A, B } = h;
  await A.put('collection', { name: 'Wonder', author: '', note: '' }, { id: 'book-wonder1' });
  await h.settle(); await B.get('book-wonder1');
  for (let i = 0; i < 500; i++) await A.put('collection', { name: 'Book ' + i }, { id: 'bulk-' + String(i).padStart(5, '0') });
  await A.put('collection', { name: 'Wonder', author: '', note: 'Lent to Beth' }, { id: 'book-wonder1' });
  await B.put('collection', { name: 'Wonder', author: 'R. J. Palacio', note: '' }, { id: 'book-wonder1' });
  await B.sync('', h.token);
  const r = await A.sync('', h.token);
  assert.equal(r.pushed >= 501, true);
  await h.settle();
  assert.deepEqual(await both(h, 'book-wonder1'), { name: 'Wonder', author: 'R. J. Palacio', note: 'Lent to Beth' });
  assert.equal((await B.all('collection')).length, 501);
  assert.equal(await waiting(A), 0);
});

for (const [what, lead] of [['sorts later', LEAD], ['sorts earlier', -LEAD]]) {
  test(`S2: a change saved while a sync is on its way is kept (the other phone's ${what})`, async () => {
    const h = await home({ lead }), { A, B } = h;
    await A.put('collection', { name: 'Wonder', author: '', note: '' }, { id: 'book-wonder1' });
    await h.settle(); await B.get('book-wonder1');
    await B.put('collection', { name: 'Wonder', author: 'R. J. Palacio', note: '' }, { id: 'book-wonder1' });
    await B.sync('', h.token);
    hooks.before = () => A.put('collection', { name: 'Wonder', author: '', note: 'Lent to Beth' }, { id: 'book-wonder1' });
    await A.sync('', h.token);
    await h.settle();
    assert.deepEqual(await both(h, 'book-wonder1'), { name: 'Wonder', author: 'R. J. Palacio', note: 'Lent to Beth' });
  });
}

test('S2: an answer clears only the change it was for: one saved since still goes', async () => {
  const h = await home(), { A, B } = h;
  await A.put('collection', { name: 'Wonder', note: 'one' }, { id: 'book-wonder1' });
  hooks.before = () => A.put('collection', { name: 'Wonder', note: 'two' }, { id: 'book-wonder1' });
  await A.sync('', h.token); await B.sync('', h.token);
  assert.equal((await B.get('book-wonder1')).data.note, 'two');
  assert.equal(await waiting(A), 0);
});

test('S2: deletes, both ways round, while the other phone changes the same thing', async () => {
  const h = await home(), { A, B } = h;
  for (const id of ['item-del-a1', 'item-del-b1']) await A.put('collection', { name: 'Clock', note: '' }, { id });
  await h.settle(); await B.all('collection');
  // She deletes one while the other phone's change to it is coming: the change is kept, shown again.
  await B.put('collection', { name: 'Clock', note: 'From Grandma' }, { id: 'item-del-a1' });
  await B.sync('', h.token);
  hooks.before = () => A.remove('item-del-a1');
  await A.sync('', h.token);
  // The other phone deletes one she's changing: hers is kept.
  await B.remove('item-del-b1'); await B.sync('', h.token);
  hooks.before = () => A.put('collection', { name: 'Clock', note: 'Kitchen' }, { id: 'item-del-b1' });
  await A.sync('', h.token);
  await h.settle();
  assert.equal((await both(h, 'item-del-a1')).note, 'From Grandma');
  assert.equal((await both(h, 'item-del-b1')).note, 'Kitchen');
});

test('S2: a change that keeps losing the race stays on the phone and goes next time', async () => {
  const h = await home(), { A, B } = h;
  await A.put('collection', { name: 'Wonder', note: '', n: 0 }, { id: 'book-wonder1' });
  await h.settle(); await B.get('book-wonder1');
  await A.put('collection', { name: 'Wonder', note: 'Mine', n: 0 }, { id: 'book-wonder1' });
  // Every time hers reaches the server, the other phone has just saved again.
  const real = globalThis.fetch; let n = 0, inside = false;
  globalThis.fetch = async (url, opts) => {
    if (!inside && String(url).endsWith('/api/sync') && n < 8) { inside = true; n++; await B.put('collection', { ...(await B.get('book-wonder1')).data, n }, { id: 'book-wonder1' }); await B.sync('', h.token); inside = false; }
    return real(url, opts);
  };
  await A.sync('', h.token);
  assert.equal((await A.get('book-wonder1')).data.note, 'Mine', 'still here');
  globalThis.fetch = real;
  await h.settle();
  const d = await both(h, 'book-wonder1');
  assert.equal(d.note, 'Mine'); assert.equal(d.n, n);
});

test('S2: another phone\'s version that won\'t open here yet: hers waits, nothing is written over', async () => {
  const h = await home(), { A, B } = h;
  await A.put('collection', { name: 'Wonder', note: '', author: '' }, { id: 'book-wonder1' });
  await h.settle(); await A.get('book-wonder1');
  const row = async () => h.env.DB.prepare("SELECT hlc, ct FROM records WHERE id = 'book-wonder1'").bind().first();
  await B.put('collection', { name: 'Wonder', note: '', author: 'R. J. Palacio' }, { id: 'book-wonder1' });
  await B.sync('', h.token);
  const good = (await row()).ct;
  await h.env.DB.prepare("UPDATE records SET ct = 'k9.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' WHERE id = 'book-wonder1'").bind().run();
  await A.put('collection', { name: 'Wonder', note: 'Mine', author: '' }, { id: 'book-wonder1' });
  const r = await A.sync('', h.token);
  assert.deepEqual(r.held.map((x) => x.why), ['wont_open']);
  assert.equal((await A.get('book-wonder1')).data.note, 'Mine');
  await h.env.DB.prepare("UPDATE records SET ct = ?1 WHERE id = 'book-wonder1'").bind(good).run();
  await h.settle();
  assert.deepEqual(await both(h, 'book-wonder1'), { name: 'Wonder', note: 'Mine', author: 'R. J. Palacio' });
});

test('C0: two fields changed on two phones before either syncs are both kept', async () => {
  const h = await home(), { A, B } = h;
  await A.put('collection', { name: 'Wonder', author: '', note: '' }, { id: 'book-wonder1' });
  await h.settle(); await A.get('book-wonder1'); await B.get('book-wonder1');
  await A.put('collection', { name: 'Wonder', author: '', note: 'Shelf 2' }, { id: 'book-wonder1' });
  await B.put('collection', { name: 'Wonder', author: 'R. J. Palacio', note: '' }, { id: 'book-wonder1' });
  await h.settle();
  assert.deepEqual(await both(h, 'book-wonder1'), { name: 'Wonder', author: 'R. J. Palacio', note: 'Shelf 2' });
});

test('B0: 1,200 books added at once all reach the other phone, and the same list again adds none', async () => {
  const h = await home(), { A, B } = h, list = Array.from({ length: 1200 }, (_, i) => ({ type: 'book', name: `Volume ${i + 1} of the long shelf`, author: 'Author ' + i }));
  const r = c.readImport(JSON.stringify(list), [], '2026-12-29');
  for (const x of r.rows) await A.put('collection', x.data);
  await A.sync('', h.token); await B.sync('', h.token);
  const got = await B.all('collection');
  assert.equal(got.length, 1200);
  assert.ok(got.some((x) => x.data.name === 'Volume 1200 of the long shelf'));
  assert.equal(c.readImport(JSON.stringify(list), got, '2026-12-29').rows.filter((x) => c.importStartsOn(x)).length, 0);
});

// ---------- 2. a form left open, and Undo after a photo ----------
const oneMed = (over = {}) => ({ name: 'Metformin', dose: '500 mg', how: '1 a day', asNeeded: false, perDay: 1, notes: '', stopped: false, remindDays: null, supply: 30, fills: [{ date: '2026-11-01', qty: 30 }], ...over });
test('H1: a fill added on the other phone while the form is open is kept, with the one before it', async () => {
  const h = await home({ app: true });
  await h.A.put('meds', oneMed(), { id: 'med-metformin' });
  await h.settle(); await health.loadHealth(); await h.B.get('med-metformin');
  await tap(health.section, 'medEdit', { id: 'med-metformin' });
  await h.B.put('meds', oneMed({ fills: [{ date: '2026-11-01', qty: 30 }, { date: '2026-12-10', qty: 30 }] }), { id: 'med-metformin' });
  await h.B.sync('', h.token); await h.A.sync('', h.token); await her.reload(() => health.loadHealth());
  st.mdraft.notes = 'With breakfast';
  await tap(health.section, 'medSave');
  await h.settle();
  const d = await both(h, 'med-metformin');
  assert.deepEqual(d.fills.map((f) => f.date), ['2026-11-01', '2026-12-10']);
  assert.equal(d.notes, 'With breakfast');
});
test('H1: changing the last fill\'s day corrects that fill, and leaves the others', () => {
  const was = [{ date: '2026-11-01', qty: 30 }, { date: '2026-12-10', qty: 30 }];
  const out = fillsFrom(was, { date: '2026-10-30', supply: 30, lastWas: '2026-11-01', dateWas: '2026-11-01', supplyWas: 30 });
  assert.deepEqual(out.map((f) => f.date), ['2026-10-30', '2026-12-10']);
});

// One form on her phone, one change on the other while it's open, and both are kept.
const FORMS = {
  'a book': { table: 'collection', id: 'book-wonder1', data: () => ({ ...c.emptyItem('2026-12-01'), type: 'book', name: 'Wonder' }), section: coll.section, load: () => coll.loadCollection(),
    open: 'cOpen', type: () => { st.cDraft.note = 'Lent to Beth'; }, save: 'cSave', theirs: { author: 'R. J. Palacio' }, hers: { note: 'Lent to Beth' } },
  'a bill': { table: 'bills', id: 'bill-water001', data: () => money.cleanBill({ ...money.emptyBill('2026-12-20'), name: 'Water', amount: '40', nextDue: '2026-12-20' }).record, section: moneyS.section, load: () => moneyS.loadMoney(),
    open: 'billEdit', type: () => { st.bdraft.amount = '45'; }, save: 'billSave', theirs: { statementName: 'CITY WATER' }, hers: { amount: 45 } },
  'an appointment': { table: 'events', id: 'event-dentist1', data: () => ({ kind: 'appointment', title: 'Dentist', date: '2027-01-12', time: '10:00', repeat: null, remind: null, notes: '', contactId: null, where: null, place: '', exceptions: [], marks: {} }), section: cal.section, load: () => cal.loadEvents(),
    open: 'editEvent', type: () => { st.draft.time = '11:30'; }, save: 'saveEvent', theirs: { notes: 'Bring the x-rays' }, hers: { time: '11:30' } },
};
for (const [name, f] of Object.entries(FORMS)) {
  test(`C1: ${name} changed on the other phone while its form is open keeps both changes`, async () => {
    const h = await home({ app: true });
    await h.A.put(f.table, f.data(), { id: f.id });
    await h.settle(); await f.load(); const was = (await h.B.get(f.id)).data;
    await tap(f.section, f.open, { id: f.id, d: was.date });
    f.type();
    await h.B.put(f.table, { ...was, ...f.theirs }, { id: f.id });
    await h.B.sync('', h.token); await h.A.sync('', h.token); await her.reload(f.load);
    await tap(f.section, f.save);
    await h.settle();
    const d = await both(h, f.id);
    for (const [k, v] of Object.entries({ ...f.theirs, ...f.hers })) assert.equal(d[k], v, k);
  });
}
test('C1: every form that saves over a record says which version it started from', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../public/js/screens/', import.meta.url);
  const all = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  // A form's save: its own draft gives the id.
  const saves = [...all.matchAll(/store\.put\('(\w+)', \w+, (\w+)\.id \? \{ id: \2\.id[^}]*\}/g)];
  assert.ok(saves.length >= 5, 'found the forms');
  for (const m of saves) assert.match(m[0], /from: /, m[0]);
});

const bytesOf = (n) => new Uint8Array(200).fill(n);
async function photoSwap(h, { uploaded = false } = {}) {
  const old = await her.putFile(bytesOf(1));
  await h.A.put('collection', { ...c.emptyItem('2026-12-01'), name: 'Clock', photos: { finished: { id: old, kind: 'photo' }, box: null } }, { id: 'item-clock01' });
  await coll.loadCollection();
  if (uploaded) await her.db.files.update(old, { pending: 0 });
  await tap(coll.section, 'cOpen', { id: 'item-clock01' });
  const next = await her.putFile(bytesOf(2));
  st.cDraft.photos = { ...st.cDraft.photos, finished: { id: next, kind: 'photo' } }; st.cDraft.added = [next];
  await tap(coll.section, 'cSave');
  return { old, next };
}
const undo = () => tap(cal.section, 'undo');
const has = async (id) => { const b = await her.getFile(id, '', null); return b ? b[0] : null; };
for (const uploaded of [false, true]) {
  test(`C2: Undo right after replacing a photo brings the picture back (${uploaded ? 'already sent' : 'not sent yet'})`, async () => {
    const h = await home({ app: true }), { old, next } = await photoSwap(h, { uploaded });
    assert.equal(await has(old), 1, 'kept while Undo shows');
    await undo();
    assert.equal((await her.get('item-clock01')).data.photos.finished.id, old);
    assert.equal(await has(old), 1);
    assert.equal(await has(next), null, 'the replacement is gone');
    await her.removeHeldFiles();
    assert.equal(await has(old), 1, 'and stays after opening Lifehack again');
  });
}
test('C2: once Undo is gone, or the phone closed during it, the old photo is removed and the new one stays', async () => {
  let h = await home({ app: true }), p = await photoSwap(h);
  dropUndo(); await her.holdFiles([]);
  assert.deepEqual([await has(p.old), await has(p.next)], [null, 2]);
  h = await home({ app: true }); p = await photoSwap(h);
  await her.holdFiles([]); await her.removeHeldFiles(); // opened again
  assert.deepEqual([await has(p.old), await has(p.next)], [null, 2]);
});
test('C2: Undo never removes a photo another of her things uses', async () => {
  const h = await home({ app: true });
  const shared = await her.putFile(bytesOf(3));
  await h.A.put('collection', { ...c.emptyItem('2026-12-01'), name: 'Lamp', photos: { finished: { id: shared, kind: 'photo' }, box: null } }, { id: 'item-lamp001' });
  await h.A.put('collection', { ...c.emptyItem('2026-12-01'), name: 'Clock' }, { id: 'item-clock01' });
  await coll.loadCollection();
  await tap(coll.section, 'cOpen', { id: 'item-clock01' });
  st.cDraft.photos = { finished: { id: shared, kind: 'photo' }, box: null };
  await tap(coll.section, 'cSave'); await undo();
  assert.equal(await has(shared), 3);
});

// ---------- 3. payments ----------
const CARD = () => money.cleanCard({ ...money.emptyCard('2026-12-01'), name: 'Visa', apr: '19.99', dueDay: 20, minPayment: '35', nextDue: '2026-12-20' }, '2026-12-01').record;
const rule = (r) => ({ freq: 'monthly', byMonthDay: r.dueDay, anchor: r.nextDue });
const bank = (day, amount, key, x = {}) => ({ day, amount, tx: { key: 'ck|' + key, acct: 'ck', amount, day, ...x } });
const total = (r) => r.payments.reduce((t, p) => t + p.amount, 0);
const card = async (h, start) => { await h.A.put('accounts', start, { id: 'card-visa001' }); await h.settle(); return [(await h.A.get('card-visa001')).data, (await h.B.get('card-visa001')).data]; };

test('M1: different bank payments for the same due date, logged on two phones, are all kept', async () => {
  const h = await home(), first = money.logCardPayment(CARD(), rule(CARD()), bank('2026-12-02', 60, 't60'));
  const [a, b] = await card(h, first);
  await h.A.put('accounts', money.logCardPayment(a, rule(CARD()), bank('2026-12-05', 100, 't100')), { id: 'card-visa001' });
  await h.B.put('accounts', money.logCardPayment(b, rule(CARD()), bank('2026-12-06', 40, 't40')), { id: 'card-visa001' });
  await h.settle();
  const d = await both(h, 'card-visa001');
  assert.deepEqual(d.payments.map((p) => p.amount).sort((x, y) => x - y), [40, 60, 100]);
});
test('M1: the same bank payment seen on both phones is one, also pending on one and posted on the other', async () => {
  const h = await home(); let [a, b] = await card(h, CARD());
  await h.A.put('accounts', money.logCardPayment(a, rule(a), bank('2026-12-05', 100, 't100')), { id: 'card-visa001' });
  await h.B.put('accounts', money.logCardPayment(b, rule(b), bank('2026-12-05', 100, 't100')), { id: 'card-visa001' });
  await h.settle();
  assert.equal((await both(h, 'card-visa001')).payments.length, 1);
  const g = await home(); [a, b] = await card(g, CARD());
  await g.A.put('accounts', money.logCardPayment(a, rule(a), bank('2026-12-05', 100, 'p1', { pending: true })), { id: 'card-visa001' });
  await g.B.put('accounts', money.logCardPayment(b, rule(b), bank('2026-12-06', 100, 'q1')), { id: 'card-visa001' });
  await g.settle();
  const d = await both(g, 'card-visa001');
  assert.equal(d.payments.length, 1); assert.equal(!!d.payments[0].tx.pending, false);
});
test('M1: two equal payments saved before payments had ids get the same ids on both phones, and stay two', () => {
  const old = { payments: [{ due: '2026-12-20', paidOn: '2026-12-03', amount: 50 }, { due: '2026-12-20', paidOn: '2026-12-03', amount: 50 }], nextDue: '2027-01-20', notes: '' };
  const m = merge3(old, { ...old, notes: 'x' }, { ...old, payments: [...old.payments, { due: '2027-01-20', paidOn: '2027-01-04', amount: 35 }] });
  assert.deepEqual(m.payments.map((p) => p.amount), [50, 50, 35]);
  const again = money.cleanCard({ ...CARD(), payments: m.payments }, '2027-01-05').record;
  assert.deepEqual(again.payments.map((p) => p.id), m.payments.map((p) => p.id), 'the card form keeps them');
});
test('B1: the same bank row again is ignored', () => {
  const one = money.logCardPayment(CARD(), rule(CARD()), bank('2026-12-05', 100, 't100'));
  assert.equal(money.logCardPayment(one, rule(CARD()), bank('2026-12-05', 100, 't100')), null);
});
test('M2: taking off one of two payments leaves the due date moved on; taking off both brings it back', () => {
  let r = money.logCardPayment(CARD(), rule(CARD()), bank('2026-12-05', 100, 't100'));
  r = money.logCardPayment(r, rule(CARD()), bank('2026-12-08', 40, 't40'));
  assert.equal(r.nextDue, '2027-01-20');
  for (const i of [0, 1]) {
    const left = money.removePayment(r, i);
    assert.equal(left.nextDue, '2027-01-20');
    assert.equal(money.removePayment(left, 0).nextDue, '2026-12-20');
  }
});
test('M3: a $25 bank payment is never put on the $100 one she marked; the $100 one is', () => {
  const hers = money.markPaid(CARD(), rule(CARD()), '2026-12-05', 100);
  const small = money.logCardPayment(hers, rule(CARD()), bank('2026-12-07', 25, 't25'));
  assert.deepEqual(small.payments.map((p) => [p.amount, !!p.tx]), [[100, false], [25, true]]);
  assert.equal(total(small), 125);
  const same = money.logCardPayment(small, rule(CARD()), bank('2026-12-07', 100, 't100'));
  assert.deepEqual(same.payments.map((p) => [p.amount, !!p.tx]), [[100, true], [25, true]]);
});
test('M4: Change on the second of two payments made the same day opens that one, and changes only it', async () => {
  const h = await home({ app: true });
  const T = today(), start = { ...CARD(), nextDue: T, dueDay: Number(T.slice(8)) };
  let r = money.logCardPayment(start, rule(start), bank(T, 100, 't100'));
  r = money.logCardPayment(r, rule(start), bank(T, 40, 't40'));
  await h.A.put('accounts', r, { id: 'card-visa001' }); await moneyS.loadMoney();
  await tap(moneyS.section, 'paidFold', { id: 'all' }); // everything's paid: folded until she opens it
  const buttons = [...moneyS.moneyHtml().matchAll(/data-act="payChange" data-id="([^"]*)" data-pid="([^"]*)" data-on="([^"]*)" data-due="([^"]*)"/g)];
  assert.equal(buttons.length, 2);
  const opened = [];
  for (const [, id, pid, on, due] of buttons) { await tap(moneyS.section, 'payChange', { id, pid, on, due }); opened.push(st.payEdit.amount); }
  assert.deepEqual(opened.sort(), ['100', '40']);
  const [, id, pid, on, due] = buttons.find((b) => r.payments.find((p) => p.id === b[2]).amount === 40);
  await tap(moneyS.section, 'payChange', { id, pid, on, due });
  st.payEdit.amount = '45';
  await tap(moneyS.section, 'payEditSave');
  assert.deepEqual((await her.get('card-visa001')).data.payments.map((p) => p.amount), [100, 45]);
});

// ---------- 4. the calendar ----------
const SERIES = () => ({ kind: 'event', title: 'Family dinner', date: '2027-01-04', time: '18:00', repeat: { freq: 'weekly', interval: 1 }, exceptions: [], marks: {}, notes: '', contactId: null, remind: null, where: 'away', place: 'North Hall' });
const days = async (s) => ev.expand(await s.all('events'), '2027-01-01', '2027-01-17').map((o) => o.date);
const moveOn = async (s, date, to) => { const id = 'event-dinner01', r = await s.get(id), n = ev.movedId(id, date), m = ev.move(r.data, date, to, '18:00', n); await s.put('events', m.updated, { id }); await s.put('events', m.created, { id: n }); };
async function dinner() { const h = await home(); await h.A.put('events', SERIES(), { id: 'event-dinner01' }); await h.settle(); return h; }

test('A2: two phones each move a different day of a series: both moves hold', async () => {
  const h = await dinner();
  await moveOn(h.A, '2027-01-04', '2027-01-05'); await moveOn(h.B, '2027-01-11', '2027-01-12');
  await h.settle();
  assert.deepEqual([await days(h.A), await days(h.B)], [['2027-01-05', '2027-01-12'], ['2027-01-05', '2027-01-12']]);
});
test('A2: two phones move the same day: one dinner, the same on both', async () => {
  const h = await dinner();
  await moveOn(h.A, '2027-01-04', '2027-01-05'); await moveOn(h.B, '2027-01-04', '2027-01-06');
  await h.settle();
  const a = await days(h.A);
  assert.deepEqual(a, await days(h.B));
  assert.equal(a.length, 2); assert.ok(['2027-01-05', '2027-01-06'].includes(a[0])); assert.equal(a[1], '2027-01-11');
});
test('A2: one phone moves a day, the other cancels or deletes it: it isn\'t back on its old day', async () => {
  for (const change of [(d) => ev.mark(d, '2027-01-04', 'cancelled'), (d) => ev.skip(d, '2027-01-04')]) {
    const h = await dinner();
    await moveOn(h.A, '2027-01-04', '2027-01-05');
    await h.B.put('events', change((await h.B.get('event-dinner01')).data), { id: 'event-dinner01' });
    await h.settle();
    assert.deepEqual([await days(h.A), await days(h.B)], [['2027-01-05', '2027-01-11'], ['2027-01-05', '2027-01-11']]);
  }
});
test('A1: moving one day keeps where it is and everything else about it', () => {
  const { created } = ev.move({ ...SERIES(), car: 'car-1', carReminder: 'rem-1' }, '2027-01-04', '2027-01-05', '18:30', 'n');
  assert.deepEqual([created.place, created.where, created.car, created.time, created.repeat, created.exceptions, created.marks, created.movedFrom], ['North Hall', 'away', 'car-1', '18:30', null, [], {}, '2027-01-04']);
});
test('A3: on an appointment\'s own page, Change and Note open, and Reschedule and the note save', async () => {
  const h = await home({ app: true });
  await h.A.put('events', { kind: 'appointment', title: 'Oil change', date: '2027-01-12', time: '10:00', repeat: null, exceptions: [], marks: {}, notes: '', contactId: null, remind: null, where: 'away', place: 'Main St' }, { id: 'event-oil00001' });
  await cal.loadEvents();
  const attrs = (act) => { const m = new RegExp(`data-act="${act}"((?: [a-z-]+="[^"]*")*)`).exec(cal.eventHtml()); assert.ok(m, act + ' shows'); return Object.fromEntries([...m[1].matchAll(/data-([a-z]+)="([^"]*)"/g)].map((x) => [x[1], x[2]])); };
  st.screen = 'car';
  await tap(cal.section, 'openOccScreen', { id: 'event-oil00001', d: '2027-01-12' });
  await tap(cal.section, 'occNote', attrs('occNote'));
  boxes.evNote = 'Ask about the belt';
  await tap(cal.section, 'occNoteSave', attrs('occNoteSave'));
  assert.equal((await her.get('event-oil00001')).data.notes, 'Ask about the belt');
  await tap(cal.section, 'occChange', attrs('occChange'));
  await tap(cal.section, 'occMove', attrs('occMove'));
  assert.match(cal.eventHtml(), /Move it to/);
  st.moveDraft.date = '2027-01-14';
  await tap(cal.section, 'moveSave');
  const d = (await her.get('event-oil00001')).data;
  assert.deepEqual([d.date, d.place, d.notes], ['2027-01-14', 'Main St', 'Ask about the belt']);
  // The same controls in the calendar's own list.
  st.screen = 'calendar'; st.calView = 'month'; st.calDay = '2027-01-14'; st.calMonth = '2027-01';
  await tap(cal.section, 'occNote', { k: 'event-oil00001|2027-01-14' });
  assert.match(cal.calendarHtml(), /data-act="occNoteSave" data-id="event-oil00001"/);
});

// ---------- 5. is it one she has? ----------
const item = (id, d) => ({ id, table: 'collection', data: { ...c.emptyItem('2026-03-12'), ...d } });
const scan = async (items, code, answer) => {
  await home({ app: true });
  const asked = [];
  globalThis.fetch = async (url, o) => { asked.push(url); return new Response(JSON.stringify(answer), { status: 200 }); };
  st.cItems = items; for (const i of items) await her.put('collection', i.data, { id: i.id });
  await tap(coll.section, 'cScan'); st.cScan.typed = code; await tap(coll.section, 'cScanType');
  return { asked, html: coll.scanHtml() };
};
const ISBN = '9780141036144';
const BOOK = { found: true, book: { title: 'Nineteen Eighty-Four', author: 'George Orwell', year: 2008, pages: 355 }, cover: '' };
const LION = { found: true, kind: 'movie', item: { title: 'The Lion King', year: 2019, publisher: 'Disney', minutes: 118, format: 'Blu-ray', rating: 'PG', category: '', summary: '', gameKind: '' }, cover: '' };

test('C5: a book she saved by title alone is a possible match, saying what\'s missing', async () => {
  const { html } = await scan([item('h', { type: 'book', name: 'Nineteen Eighty-Four' })], ISBN, BOOK);
  assert.match(html, /Possible match[\s\S]*George Orwell[\s\S]*Yours has no author saved\.[\s\S]*It’s the same one/);
  assert.doesNotMatch(html, /Not in your collection yet|You already bought it/);
  await tap(coll.section, 'cScanKeep', { id: 'h' });
  assert.match(coll.scanHtml(), /You already bought it/);
  assert.deepEqual([(await her.get('h')).data.isbn, (await her.get('h')).data.author], [ISBN, 'George Orwell']);
  await undo();
  assert.equal((await her.get('h')).data.isbn || '', '');
  assert.match(coll.scanHtml(), /Possible match/);
});
test('C3: the 1994 film isn\'t the 2019 one: a possible match with both years, and no barcode saved without her saying so', async () => {
  const { html } = await scan([item('l', { type: 'movie', name: 'The Lion King', year: 1994, format: 'DVD' })], '786936735390', LION);
  assert.match(html, /Possible match[\s\S]*Yours is from 1994\. This one is from 2019\.[\s\S]*Add it/);
  assert.doesNotMatch(html, /You already bought it/);
  assert.equal((await her.get('l')).data.barcode || '', '');
  await tap(coll.section, 'cScanAdd');
  assert.deepEqual([st.cDraft.name, st.cDraft.year, st.cDraft.barcode], ['The Lion King', 2019, '0786936735390']);
});
test('C3: the same film and year is still "You already bought it"', async () => {
  const { html } = await scan([item('l', { type: 'movie', name: 'Lion King', year: 2019 })], '786936735390', LION);
  assert.match(html, /You already bought it[\s\S]*Save it on Lion King/);
});
test('C5: a code nobody knows says so, and to search by title', async () => {
  for (const code of [ISBN, '4006381333931']) {
    const { html } = await scan([], code, { found: false });
    assert.match(html, /Barcode not found\. Search by title\.[\s\S]*Is it one you already have\?/);
    assert.doesNotMatch(html, /Not in your collection yet/);
  }
});
test('B2: a number she has saved is found on the phone, asking no one', async () => {
  const { html, asked } = await scan([item('h', { type: 'book', name: 'Nineteen Eighty-Four', isbn: ISBN })], ISBN, BOOK);
  assert.match(html, /You already bought it/); assert.equal(asked.length, 0);
});
test('C4: a list\'s book by another author is new, ticked, with its box; one partly alike is asked about', () => {
  const have = [item('a', { type: 'book', name: 'Home', author: 'Marilynne Robinson' })];
  const row = (author) => c.readImport(JSON.stringify([{ type: 'book', name: 'Home', author }]), have, '2026-12-29').rows[0];
  const other = row('Toni Morrison');
  assert.deepEqual([other.have, other.maybe, other.copy, c.importStartsOn(other)], [null, null, false, true]);
  const near = row('M. Robinson');
  assert.deepEqual([near.have, near.maybe?.id, c.importStartsOn(near)], [null, 'a', false]);
  assert.equal(row('marilynne robinson').have?.id, 'a');
});
test('C3 to C5: typing one in uses the same rule', async () => {
  await home({ app: true });
  st.cItems = [item('l', { type: 'movie', name: 'The Lion King', year: 1994 }), item('a', { type: 'book', name: 'Home', author: 'Marilynne Robinson' }), item('w', { type: 'book', name: 'Wonder' })];
  const typed = async (d) => { await tap(coll.section, 'cNew'); Object.assign(st.cDraft, d); await tap(coll.section, 'cSave'); return st.cDup ? coll.itemHtml().replace(/\s+/g, ' ') : ''; };
  assert.match(await typed({ type: 'movie', name: 'The Lion King', year: '2019' }), /Possible match: The Lion King is in your collection[^<]*Yours is from 1994\. This one is from 2019\. Add this one anyway\?/);
  assert.match(await typed({ type: 'movie', name: 'Lion King', year: '1994' }), /The Lion King is already in your collection \(bought 03\/12\/2026\)\. Add another anyway\?/);
  assert.match(await typed({ type: 'book', name: 'Wonder', author: 'R. J. Palacio' }), /Possible match: Wonder/);
  assert.equal(await typed({ type: 'book', name: 'Home', author: 'Toni Morrison' }), '');
});
