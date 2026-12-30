// The Dec 29 review's phase 2 (docs/REVIEW-2026-12-29.md), finding by finding: a late book title and
// what she's typing (P02-001), what another phone added and a search already on screen (P02-002), an
// older version's payments (P02-003), which payment says "from your bank" (P02-004), what two phones'
// changes become (P02-005), files that need each other (P02-006), and a cost's expense, envelope line
// and Undo (P02-007). tools/live-search.cjs checks P02-001 and P02-002 in a real browser.
// Every record here is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { FakeDexie, phone } from './fake-dexie.js';
import { fakeD1 } from './fake-d1.js';
import worker from '../worker/src/index.js';
import { applyPending } from '../worker/src/migrate.js';
import { newHouseholdKey } from '../public/js/core/crypto.js';
import { createClock } from '../public/js/core/hlc.js';
import * as c from '../public/js/core/collection.js';
import * as money from '../public/js/core/money.js';
import { fillMissing, merge3 } from '../public/js/core/merge.js';
import { withIds } from '../public/js/core/payments.js';

globalThis.Dexie = FakeDexie;
let draws = 0;
const boxes = []; // the boxes on the page, for a form that reads them
const fakeRoot = { set innerHTML(h) { draws++; }, insertAdjacentHTML() {}, querySelector: () => null, contains: () => true };
globalThis.document = { getElementById: () => fakeRoot, querySelector: () => null, querySelectorAll: (s) => (s === '[data-itf]' ? boxes : []), activeElement: null, addEventListener() {},
  createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {}, addEventListener() {} };
globalThis.confirm = () => true;
const { st, router, today, dropUndo } = await import('../public/js/screens/ui.js');
const her = await import('../public/js/core/store.js');
const coll = await import('../public/js/screens/collection.js');
const moneyS = await import('../public/js/screens/money.js');
const cal = await import('../public/js/screens/calendar.js');
const session = await import('../public/js/screens/session.js');
const car = await import('../public/js/screens/car.js');
const buy = await import('../public/js/screens/purchases.js');
router.tab = () => null; router.draw = () => '';
router.sections = [coll.section, moneyS.section];
const tap = (section, act, data = {}) => section.act(act, { dataset: data });
const typingIn = (on) => { document.activeElement = on ? { tagName: 'INPUT', dataset: {} } : null; };
test.after(() => clearTimeout(st.undoT));

let lookups = null; // answers a book lookup, when a test holds it
async function home({ app = false } = {}) {
  const env = { DB: fakeD1(), SETUP_SECRET: 's', ALLOWED_ORIGIN: 'https://lifehack.test' };
  await applyPending(env.DB);
  globalThis.fetch = async (url, opts = {}) => (String(url).endsWith('/api/book/lookup') && lookups ? lookups() : worker.fetch(new Request('https://lifehack.test' + url, opts), env));
  const made = await worker.fetch(new Request('https://lifehack.test/api/households', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Setup-Secret': 's' },
    body: JSON.stringify({ deviceName: 'A', publicKey: 'pk', recoveryWrap: 'w', recoveryAuth: 'a' + Math.random().toString(36).slice(2) }) }), env);
  const { token } = await made.json(), key = await newHouseholdKey();
  const A = app ? her : await phone(), B = await phone();
  if (app) {
    her.closeSession?.();
    for (const t of Object.values(her.db.tables)) t._rows.clear();
    clearTimeout(st.undoT); boxes.length = 0; typingIn(false);
    for (const k of Object.keys(st)) delete st[k];
    Object.assign(st, { screen: 'today', helper: false, settings: { home: { timeZone: 'America/Chicago' }, collectionStarted: true, collectionTypes: true, collectionToys: true }, people: [], contacts: [], bills: [], cards: [], events: [], cItems: [], cTags: [], cBuckets: [], cash: [], cashMoves: [], expenses: [], checks: [], paychecks: {} });
  }
  await A.openSession(key, createClock('phoneA'));
  await B.openSession(key, createClock('phoneB', () => Date.now() + 60_000));
  const settle = async () => { for (let i = 0; i < 3; i++) { await A.sync('', token); await B.sync('', token); } };
  return { A, B, token, settle };
}
const until = async (ok) => { for (let i = 0; i < 400 && !ok(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(ok(), 'it came'); };
const both = async ({ A, B }, id) => { const a = (await A.get(id)).data; assert.deepEqual((await B.get(id)).data, a, 'the same on both phones'); return a; };

// ---------- P02-001 ----------
const ISBN = '9780141036144';
async function waitingBook(h) {
  await h.A.put('collection', { ...c.emptyItem('2026-12-01'), type: 'book', isbn: ISBN, name: c.pendingName(ISBN), lookup: 'pending' }, { id: 'book-wait01' });
  await coll.loadCollection();
  let answer; const asked = new Promise((ok) => { lookups = () => { ok(); return new Promise((r) => { answer = r; }); }; });
  st.screen = 'coll'; coll.collHtml(); await asked;
  return () => { lookups = null; answer(Response.json({ found: true, book: { title: 'Recovered title', author: 'A. Writer' }, cover: '' })); };
}
test('P02-001: a book\'s title coming in never draws over the form she\'s typing in, and both are kept', async () => {
  const h = await home({ app: true }), arrive = await waitingBook(h);
  await tap(coll.section, 'cNew');
  const name = { dataset: { itf: 'name' }, value: '' }, from = { dataset: { itf: 'from' }, value: 'Hobby Lobby' };
  boxes.push(name, from);
  name.value = 'Unrelated draft'; coll.collTyped({ target: name }); coll.collTyped({ target: from });
  const before = draws;
  arrive();
  await until(() => st.cItems[0].data.name === 'Recovered title');
  assert.equal(draws, before, 'the form is not drawn again');
  assert.equal(st.cDraft.name, 'Unrelated draft');
  await tap(coll.section, 'cSave'); dropUndo();
  assert.deepEqual((await her.all('collection')).map((r) => r.data.name).sort(), ['Recovered title', 'Unrelated draft']);
});
test('P02-001: every box is kept as she types it, days too', () => {
  st.cDraft = { ...c.emptyItem('2026-12-01'), done: 'yes', given: { to: '', on: '' }, lent: { to: '', on: '' } };
  st.cbDraft = { name: '' }; st.cScan = { typed: '' };
  for (const [itf, value] of [['name', 'Wonder'], ['bought', '2026-11-30'], ['doneOn', '2026-12-02'], ['givenOn', '2026-12-03'], ['lentOn', '2026-12-04']]) assert.ok(coll.collTyped({ target: { dataset: { itf }, value } }));
  assert.ok(coll.collTyped({ target: { dataset: { bkf: 'name' }, value: 'Shelf' } }));
  assert.ok(coll.collTyped({ target: { dataset: {}, id: 'cScanText', value: '978' } }));
  assert.ok(!coll.collTyped({ target: { dataset: {}, id: 'cSearch', value: 'x' } }), 'the search has its own');
  const d = st.cDraft;
  assert.deepEqual([d.name, d.bought, d.done, d.given.on, d.lent.on, st.cbDraft.name, st.cScan.typed], ['Wonder', '2026-11-30', '2026-12-02', '2026-12-03', '2026-12-04', 'Shelf', '978']);
});
test('P02-001: a title that comes in after she changed or deleted the book leaves it alone', async () => {
  const h = await home({ app: true });
  for (const [change, left] of [
    [async () => { const data = { ...st.cItems[0].data, name: 'Her own title', lookup: '' }; await her.put('collection', data, { id: 'book-wait01' }); }, 'Her own title'],
    [async () => { await her.remove('book-wait01'); }, undefined],
  ]) {
    st.cLookTried = null;
    const arrive = await waitingBook(h);
    await change(); await coll.loadCollection();
    arrive(); await new Promise((r) => setTimeout(r, 30));
    assert.equal((await her.get('book-wait01'))?.data.name, left);
  }
});
test('P02-001: Look it up now, answered after she left that form, puts nothing into the next one', async () => {
  const h = await home({ app: true });
  await h.A.put('collection', { ...c.emptyItem('2026-12-01'), type: 'book', isbn: ISBN, name: c.pendingName(ISBN), lookup: 'pending' }, { id: 'book-wait01' });
  await coll.loadCollection();
  await tap(coll.section, 'cOpen', { id: 'book-wait01' });
  let answer; lookups = () => new Promise((r) => { answer = r; });
  const looking = tap(coll.section, 'cLookNow');
  await until(() => answer);
  await tap(coll.section, 'cNew'); st.cDraft.name = 'Unrelated draft';
  const before = draws;
  lookups = null; answer(Response.json({ found: true, book: { title: 'Recovered title' }, cover: '' })); await looking;
  assert.equal(st.cDraft.name, 'Unrelated draft'); assert.equal(draws, before);
});

// ---------- P02-002 ----------
test('P02-002: what another phone added shows on the screen she\'s on, or is owed until she\'s done typing', () => {
  const sections = router.sections;
  let can = true, asked = 0;
  router.sections = [{ screens: { coll: { refresh: () => { asked++; return can; } }, money: {}, billEdit: {} } }];
  const drew = (pulled) => { const d = draws; session.showChanges(pulled); return draws - d; };
  try {
    st.screen = 'coll'; typingIn(true);
    session.showChanges(1); assert.equal(asked, 1, 'a search updates even while she types');
    session.showChanges(0); assert.equal(asked, 1, 'nothing came in');
    can = false; session.showChanges(1); can = true; session.showChanges(0); assert.equal(asked, 3, 'one it couldn\'t show is tried again');
    session.showChanges(0); assert.equal(asked, 3);
    st.screen = 'money';
    assert.equal(drew(1), 0, 'never while she types'); typingIn(false);
    assert.equal(drew(0), 1, 'then once she\'s done'); assert.equal(drew(0), 0);
    typingIn(true); session.showChanges(1); typingIn(false); st.screen = 'billEdit';
    assert.equal(drew(0), 0, 'a form she went on to stays as it is');
    st.screen = 'money'; assert.equal(drew(0), 0, 'and it isn\'t owed any more');
    for (const s of ['collWish', 'collGL']) { st.screen = s; assert.equal(drew(1), 1, s); }
  } finally { router.sections = sections; typingIn(false); }
});
test('P02-002: Scan\'s answer follows what another phone added or took off, asking no site', async () => {
  const h = await home({ app: true });
  lookups = () => { throw new Error('asked a site'); };
  const looked = { type: 'book', title: 'Orchid', author: 'A. Writer' };
  st.screen = 'collScan'; st.cScan = { typed: '', code: c.readCode(ISBN), status: 'book', looked, error: '' };
  await h.B.put('collection', { ...c.emptyItem('2026-12-01'), type: 'book', isbn: ISBN, name: 'Orchid', author: 'A. Writer' }, { id: 'book-orchid' });
  const pull = async () => { await h.B.sync('', h.token); const { pulled } = await her.sync('', h.token); if (pulled) await coll.loadCollection(); session.showChanges(pulled); };
  await pull();
  assert.equal(st.cScan.status, 'have'); assert.match(coll.scanHtml(), /You already bought it/);
  await h.B.remove('book-orchid'); await pull();
  assert.equal(st.cScan.status, 'book'); assert.match(coll.scanHtml(), /Not in your collection yet/);
  // Typing the numbers under a barcode: the answer waits, and what she typed stays.
  typingIn(true); coll.collTyped({ target: { dataset: {}, id: 'cScanText', value: '978014' } });
  await h.B.put('collection', { ...c.emptyItem('2026-12-01'), type: 'book', isbn: ISBN, name: 'Orchid' }, { id: 'book-orchid2' });
  await pull(); assert.equal(st.cScan.status, 'book');
  typingIn(false); session.showChanges(0);
  assert.equal(st.cScan.status, 'have'); assert.equal(st.cScan.typed, '978014');
  lookups = null;
});

// ---------- P02-003 ----------
const DUE = '2026-12-20', tx = (key, amount) => ({ key: 'visa|' + key, acct: 'visa', amount, day: '2026-12-18' });
const HERS = { due: DUE, paidOn: '2026-12-02', amount: 100 }, AUTO = { due: DUE, paidOn: '2026-12-18', amount: 40, tx: tx('t40', 40), auto: true };
const old = (list) => list.map(({ id, ...p }) => p); // as a version before payment ids saves it
const repaired = (ours, base) => fillMissing({ payments: ours }, { payments: base }).payments;
const linked = (list) => list.map((p) => [p.amount, p.tx?.key || '', !!p.auto, p.check || '']);
test('P02-003: a change waiting from an older version leaves one bank link and two payments, on both phones', async () => {
  const h = await home();
  await h.A.put('accounts', { name: 'Visa', notes: '', payments: [HERS, AUTO] }, { id: 'card-visa001' });
  await h.settle();
  await h.B.put('accounts', { name: 'Visa', notes: 'New card number', payments: old((await h.B.get('card-visa001')).data.payments) }, { id: 'card-visa001' });
  await h.B.db.records.update('card-visa001', { by: '0.71.0' });
  await h.settle(); await h.settle();
  const card = await both(h, 'card-visa001');
  assert.equal(card.notes, 'New card number');
  assert.deepEqual(linked(card.payments), [[100, '', false, ''], [40, 'visa|t40', true, '']]);
});
test('P02-003: an older version\'s payment never takes another one\'s bank link or check', () => {
  const linkedHers = { ...HERS, tx: tx('t100', 100) }, other = { due: DUE, paidOn: '2026-12-05', amount: 25 };
  const base = withIds([linkedHers, other]);
  assert.deepEqual(linked(repaired([other], base)), [[25, '', false, '']], 'the first was taken off');
  assert.deepEqual(linked(repaired(old([base[1], base[0]]), base)), [[25, '', false, ''], [100, 'visa|t100', false, '']], 'the other way round');
  assert.deepEqual(linked(repaired([other], withIds([{ ...HERS, check: 'chk1' }, other]))), [[25, '', false, '']]);
  // Fields it didn't know come back to the payment they were on, and only that one.
  const plain = ({ due, paidOn, amount }) => ({ due, paidOn, amount });
  assert.deepEqual(linked(repaired([plain(other), plain(linkedHers)], base)), [[25, '', false, ''], [100, 'visa|t100', false, '']]);
  assert.deepEqual(linked(repaired([{ ...plain(linkedHers), amount: 90 }], withIds([linkedHers]))), [[90, 'visa|t100', false, '']], 'the only one for its due date, its amount changed');
});
test('P02-003: equal payments: both kept with one link each; one of them taken off borrows nothing', () => {
  const a = { ...AUTO, tx: tx('a', 40) }, b = { ...AUTO, tx: tx('b', 40) }, base = withIds([a, b]);
  assert.deepEqual(repaired(old([b, a]), base).map((p) => p.id), ['tx:visa|b', 'tx:visa|a']);
  const p = { due: DUE, paidOn: '2026-12-18', amount: 40 };
  assert.deepEqual(linked(repaired([p, p], base)), [[40, 'visa|a', true, ''], [40, 'visa|b', true, '']]);
  assert.deepEqual(linked(repaired([p], base)), [[40, '', false, '']], 'no telling which one it is');
  const ids = repaired([p], base).map((x) => x.id);
  assert.ok(!base.some((x) => ids.includes(x.id)), 'so it has an id of its own');
});
test('P02-003: two payments already wrongly on the same bank row stay two when phones merge, for her to fix', () => {
  const card = (payments, more = {}) => ({ name: 'Visa', notes: '', nextDue: '2027-01-20', payments, ...more });
  const base = card(withIds([{ ...HERS, tx: tx('t40', 40), auto: true }, AUTO]));
  const out = merge3(base, card([...base.payments], { notes: 'x' }), card([...base.payments, { id: 'due:2027-01-20', due: '2027-01-20', paidOn: '2026-12-28', amount: 35 }]));
  assert.deepEqual(out.payments.map((p) => p.amount), [100, 40, 35]);
});

// ---------- P02-004 (put right in 0.71.2) ----------
test('P02-004: "from your bank" is under the payment it was, with its own amount', async () => {
  await home({ app: true });
  const T = today(), card = (payments) => ({ id: 'card-visa001', data: { kind: 'card', name: 'Visa', apr: 19.99, dueDay: 20, minPayment: 35, nextDue: '2099-01-20', payments } });
  const shown = async (payments) => {
    st.cards = [card(payments)]; st.paidOpen = { all: true };
    return moneyS.moneyHtml().split('class="billrow"').slice(1).filter((r) => r.includes('pill paid')).map((r) => [/class="muted money">([^<]*)</.exec(r)[1], /([$\d.,]+) from your bank/.exec(r)?.[1] || '']);
  };
  const hers = { due: T, paidOn: T, amount: 100 }, auto = (key, amount) => ({ due: T, paidOn: T, amount, tx: tx(key, amount), auto: true });
  const sorted = (l) => l.sort((a, b) => a[0].localeCompare(b[0]));
  for (const l of [[hers, auto('a', 40)], [auto('a', 40), hers]]) assert.deepEqual(sorted(await shown(l)), [['$100', ''], ['$40', '$40.00']]);
  assert.deepEqual(sorted(await shown([auto('a', 40), auto('b', 60)])), [['$40', '$40.00'], ['$60', '$60.00']]);
});

// ---------- P02-005 ----------
test('P02-005: different fields changed on two phones are both kept, for a calendar item and for a bill', async () => {
  const h = await home();
  for (const [table, id, start, a, b] of [
    ['events', 'event-dinner1', { title: 'Dinner', place: '', notes: '' }, { place: 'North Hall' }, { notes: 'Bring rolls' }],
    ['bills', 'bill-power01', { name: 'Electric', amount: 118, notes: '', payments: [] }, { amount: 125 }, { notes: 'New account' }],
  ]) {
    await h.A.put(table, start, { id }); await h.settle(); await h.B.get(id);
    await h.A.put(table, { ...start, ...a }, { id }); await h.B.put(table, { ...start, ...b }, { id });
    await h.settle();
    assert.deepEqual(await both(h, id), { ...start, ...a, ...b }, table);
  }
});
test('P02-005: a list whose items can\'t be told apart is one value: this phone\'s', () => {
  assert.deepEqual(merge3({ tags: ['a'] }, { tags: ['a', 'b'] }, { tags: ['a', 'c'] }).tags, ['a', 'b']);
});

// ---------- P02-006 ----------
test('P02-006: every screen file, and the pairs that need each other, can be the first one loaded', async () => {
  const at = (p) => new URL(p, import.meta.url), dir = '../public/js/screens/';
  const files = [...readdirSync(at(dir)).filter((f) => f.endsWith('.js')).map((f) => dir + f), '../public/js/core/money.js', '../public/js/core/whichcard.js', '../worker/src/alerts.js', '../worker/src/push.js'];
  assert.ok(files.length > 30);
  const failed = [], left = [...files];
  const one = async () => { for (let f; (f = left.pop());) {
    const error = await new Promise((ok, no) => { const w = new Worker(at('./import-first.mjs'), { workerData: at(f).href }); w.on('message', ok); w.on('error', no); });
    if (error) failed.push(`${f}: ${error}`);
  } };
  await Promise.all([one(), one(), one()]);
  assert.deepEqual(failed, []);
});
test('P02-006: Keep as big purchase comes from Big purchases\' own section, once', async () => {
  await home({ app: true });
  const charge = { id: 't1', amount: -450, day: today(), desc: 'Best Buy' };
  assert.match(buy.section.chargeExtra('dc')(charge), /Keep as big purchase/);
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  assert.equal(/const sections = \[([^\]]+)\]/.exec(app)[1].split(',').filter((s) => s.trim() === 'purchases').length, 1);
});

// ---------- P02-007 ----------
for (const [what, setExpense, id] of [['car service', (d) => car.carIo.setExpense('s1', d), 'carx-s1'], ['big purchase', (d) => buy.buyIo.setExpense('p1', d), null]]) {
  test(`P02-007: a ${what}'s cost: added, moved to another envelope, more than is in it, taken off, and Undo of each`, async () => {
    await home({ app: true });
    for (const [eid, amount] of [['e1', 100], ['e2', 30]]) await her.put('cash', { name: eid, amount }, { id: eid });
    const { loadCash, allEnvelopes } = await import('../public/js/screens/cash.js');
    await loadCash();
    const now = () => ({ env: allEnvelopes().map((e) => e.amount).sort((a, b) => b - a), costs: st.expenses.map((r) => r.data.amount) });
    const kept = async () => (await her.all('expenses')).map((r) => r.data.amount);
    const cost = (env, amount) => ({ date: '2026-12-01', title: 'Cost', kind: 'X', amount, note: '', file: null, env });
    const step = async (data, want) => { const was = now(), undo = await setExpense(data); assert.deepEqual(now(), want); assert.deepEqual(await kept(), want.costs); await undo(); assert.deepEqual(now(), was, 'Undo'); assert.deepEqual(await kept(), was.costs); await setExpense(data); };
    await step(cost('e1', 40), { env: [60, 30], costs: [40] });
    if (id) assert.equal(st.expenses[0].id, id);
    await step(cost('e2', 45), { env: [100, 0], costs: [45] }); // only what's in it comes out
    await step(null, { env: [100, 30], costs: [] });
  });
}
