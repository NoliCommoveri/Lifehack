// Money session 3b (docs/MONEY-PROFILE-PLAN.md, part B's "Money out of one bank, into another"):
// a second tithe move matched to the money that left one of her paycheck accounts, "On its way",
// each charge used once, and the Tithes calculator counting only paychecks (Jen, Nov 29).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const bank = await import('../public/js/core/bank.js');
const { addDays } = await import('../public/js/core/dates.js');

const TZ = 'America/New_York';
const T = '2026-12-04';
const at = (d) => Date.parse(d + 'T17:00:00Z');
const tx = (id, amount, desc, day, x = {}) => ({ id, amount, desc, at: at(day), ...x });
const A = (id, name, balance, list = []) => ({ id, name, conn: 'c', org: '', currency: 'USD', balance, available: null, balanceDate: Date.now(), tx: list });
// Chime Checking and Wells Fargo get her paycheck; Chime Savings is her second tithe account; Ally is just savings.
const LINKS = { chk: { to: 'dep:a' }, wf: { to: 'dep:b' }, sav: { to: 'tithe', since: '2026-11-01' }, ally: { to: 'bank' } };

test('only a direct deposit or a check she deposited counts as a paycheck', () => {
  for (const d of ['ACME CORP PAYROLL PPD ID: 1234567', 'DIRECT DEP ACME', 'ACME PAYROLL DIR DEP', 'MOBILE DEPOSIT', 'Mobile Check Deposit', 'REMOTE DEPOSIT 12/01', 'DEPOSIT CHECK', 'ATM CHECK DEPOSIT']) assert.ok(bank.isPaycheckIn(d), d);
  for (const d of ['TRANSFER FROM CHECKING', 'Transfer From Checking Account', 'ZELLE', 'INTEREST PAID', 'CHECK 1042', 'ATM DEPOSIT', 'Online transfer from Ally']) assert.ok(!bank.isPaycheckIn(d), d);
  assert.equal(bank.cleanDescription('MOBILE DEPOSIT'), 'Check deposit');
});

test('the Tithes calculator leaves out money moved between her accounts', () => {
  const p = '2026-11-27';
  const snap = { accounts: [A('chk', 'Chime Checking', 900, [tx('d1', 400, 'ACME PAYROLL DIR DEP', p), tx('x1', 200, 'Transfer from Savings', p), tx('c1', 50, 'MOBILE DEPOSIT', addDays(p, 1))])] };
  const ev = bank.paydayEvents(snap, LINKS, [{ id: 'a', name: 'Chime', day: p }], { tz: TZ, today: T });
  assert.deepEqual(ev.map((e) => [e.desc, e.amount]), [['Direct deposit', 400], ['Check deposit', 50]]);
});

test('where a move came from: any paycheck account, the same amount within a cent, same day up to 4 days before', () => {
  const snap = (out) => ({ accounts: [A('chk', 'Chime Checking', 900, out), A('sav', 'Chime Savings', 610, [tx('in1', 120, 'Transfer from Checking', '2026-12-01')]), A('ally', 'Ally', 50, [tx('a1', -120, 'Transfer to Chime', '2026-12-01')])] });
  const o = (list) => bank.moveOutFor(snap(list), LINKS, 'sav|in1', { tz: TZ });
  // Chime to Chime is instant: the same day counts (Jen, Nov 29).
  assert.deepEqual(o([tx('o1', -120, 'Transfer to Savings', '2026-12-01')]), { key: 'chk|o1', acct: 'chk', amount: 120, day: '2026-12-01', pending: false });
  assert.equal(o([tx('o1', -120, 'Online transfer', '2026-11-27')])?.key, 'chk|o1', '4 days before');
  assert.equal(o([tx('o1', -120, 'Online transfer', '2026-11-26')]), null, '5 days before is too long');
  assert.equal(o([tx('o1', -120, 'Online transfer', '2026-12-02')]), null, 'money out after it came in is something else');
  assert.equal(o([tx('o1', -120.02, 'Online transfer', '2026-12-01')]), null, 'within a cent only');
  assert.equal(o([tx('o1', -120, 'Online transfer', '2026-12-01', { pending: true })])?.pending, true, 'a pending charge counts');
  assert.equal(o([]), null, 'Ally is not a paycheck account');
  // The closest one wins, and a charge already used is skipped.
  const two = [tx('o1', -120, 'Online transfer', '2026-11-28'), tx('o2', -120, 'Online transfer', '2026-11-30')];
  assert.equal(o(two).key, 'chk|o2');
  assert.equal(bank.moveOutFor(snap(two), LINKS, 'sav|in1', { tz: TZ, used: new Set(['chk|o2']) }).key, 'chk|o1');
});

test('each charge is used once: a move holds both halves; Not this one lets the money out go', () => {
  const accounts = [{ id: 'chk', tx: [{ id: 'o1', amount: -120, day: '2026-12-01' }, { id: 'o9', amount: -120, day: '2026-12-01' }] }, { id: 'sav', tx: [{ id: 'in1', amount: 120, day: '2026-12-01' }] }];
  const m = { payday: '2026-11-27', amount: 120, on: '2026-12-01', auto: true, tx: 'sav|in1', txOut: { key: 'chk|o1', acct: 'chk', amount: 120, day: '2026-12-01', pending: false } };
  assert.deepEqual([...bank.moveCharges({ [m.payday]: m }, accounts)].sort(), ['chk|o1', 'sav|in1']);
  assert.deepEqual([...bank.moveCharges({ [m.payday]: { ...m, undone: true } }, accounts)], ['sav|in1']);
  // Matched while pending, then the bank gives the posted charge a new id: it still holds it.
  const moved = { ...m, txOut: { ...m.txOut, key: 'chk|gone', pending: true } };
  assert.deepEqual([...bank.moveCharges({ x: moved }, accounts)].sort(), ['chk|o1', 'sav|in1']);
  // So a $120 bill isn't "Looks paid" by the move.
  const snap = { accounts: [A('chk', 'Chime Checking', 900, [tx('o1', -120, 'Transfer to Savings', '2026-12-01')])] };
  const bill = { id: 'b1', name: 'Phone', amount: 120, nextDue: '2026-12-05', payments: [], record: {} };
  assert.ok(bank.billHints(snap, LINKS, [bill], { today: T, tz: TZ }).b1, 'without the move it looks paid');
  assert.deepEqual(bank.billHints(snap, LINKS, [bill], { today: T, tz: TZ, skip: new Set(['chk|o1']) }), {});
});

test('On its way: it left a paycheck account in the last 4 days and hasn\'t come in yet', () => {
  const snap = (day, x = {}) => ({ accounts: [A('wf', 'Wells Fargo', 900, [tx('o1', -120, 'ONLINE TRANSFER', day, x)])] });
  const owed = [{ payday: '2026-11-27', amount: 120 }];
  assert.deepEqual(bank.onItsWay(snap('2026-12-01', { pending: true }), LINKS, owed, { tz: TZ, today: T }), { '2026-11-27': { acct: 'wf', day: '2026-12-01', pending: true } });
  assert.deepEqual(bank.onItsWay(snap('2026-11-29'), LINKS, owed, { tz: TZ, today: T }), {}, 'after 4 days it stops waiting');
  assert.deepEqual(bank.onItsWay(snap('2026-12-03'), LINKS, owed, { tz: TZ, today: T, used: new Set(['wf|o1']) }), {}, 'a charge used by a check or a move');
  assert.ok(bank.onItsWay(snap('2026-12-03'), LINKS, [{ payday: '2026-11-27', amount: 119.6 }], { tz: TZ, today: T })['2026-11-27'], 'a rounded amount counts');
});

// ---------- the Tithes screen, drawn with the real section files ----------
import { FakeDexie } from './fake-dexie.js';
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const tithesS = await import('../public/js/screens/tithes.js');
const balancesS = await import('../public/js/screens/balances.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
globalThis.window ||= { scrollTo() {} };
test.after(() => clearTimeout(st.undoT));

const D = today();
const P = addDays(D, -3); // her latest payday
const PAY = { frequency: 'biweekly', lastPaid: P, weekend: 'before', days: [1, 15], day: 1, deposits: [{ id: 'a', name: 'Bills account', daysBefore: 0, fixed: 400 }, { id: 'b', name: 'Checking', daysBefore: 0, fixed: null }] };
function reset(accounts) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'tithes', helper: false, editing: false, firstRun: false, synced: true, bankAt: Date.now(), settings: { pay: PAY }, bills: [], cards: [], cash: [], cashMoves: [], checks: [],
    paychecks: { [P]: { payday: P, deposits: { a: { amount: 400 }, b: { amount: 800 } }, total: 1200 } },
    titheSetup: { since: addDays(D, -60), secondNow: 310, firstPaid: 0, counted: [] }, titheMoves: {}, titheExp: [], plans: {}, titheFirst: [], tcalc: {},
    bankState: { connected: true, ready: true, status: 'ok' }, bankSnap: { v: 1, fetchedAt: Date.now(), errors: [], accounts },
    bankLinks: { chk: { acct: 'chk', to: 'dep:a' }, wf: { acct: 'wf', to: 'dep:b' }, sav: { acct: 'sav', to: 'tithe', since: addDays(D, -30) } },
  });
}

test('Tithes: the move is marked paid by itself, with where it came from', async () => {
  const day = addDays(D, -1);
  reset([A('chk', 'Chime Checking ••1234', 280, [tx('o1', -120, 'Transfer to Savings', day)]), A('wf', 'Wells Fargo ••9876', 900, [tx('d1', 800, 'ACME PAYROLL', P)]), A('sav', 'Chime Savings ••4002', 730, [tx('in1', 120, 'Transfer from Checking', day)])]);
  await tithesS.autoMarkMoves();
  const m = st.titheMoves[P];
  assert.equal(m.tx, 'sav|in1');
  assert.deepEqual(m.txOut, { key: 'chk|o1', acct: 'chk', amount: 120, day, pending: false });
  assert.match(tithesS.tithesHtml(), /Moved from [^<]*Chime Checking ••1234 to [^<]*Chime Savings ••4002/);
  // The money out is held, so it's never offered for a bill.
  assert.deepEqual(balancesS.billHintsFor([{ id: 'b1', name: 'Phone', amount: 120, nextDue: addDays(D, 2), payments: [], record: {} }]), {});
  // Not this one: it's still to move, and the money out is let go.
  await tithesS.section.act('tMoveNot', { dataset: { p: P } });
  assert.ok(st.titheMoves[P].undone);
  assert.ok(balancesS.billHintsFor([{ id: 'b1', name: 'Phone', amount: 120, nextDue: addDays(D, 2), payments: [], record: {} }]).b1);
});

test('Tithes: a move marked before 3b gets where it came from once the bank shows it', async () => {
  const day = addDays(D, -1);
  reset([A('chk', 'Chime Checking', 280, [tx('o1', -120, 'Transfer to Savings', day)]), A('wf', 'Wells Fargo', 900), A('sav', 'Chime Savings', 730, [tx('in1', 120, 'Transfer from Checking', day)])]);
  st.titheMoves = { [P]: { payday: P, amount: 120, on: day, auto: true, tx: 'sav|in1' } };
  await tithesS.autoMarkMoves();
  assert.equal(st.titheMoves[P].txOut.key, 'chk|o1');
});

test('Tithes: On its way, while it has left one bank and not reached the other', () => {
  reset([A('chk', 'Chime Checking', 280), A('wf', 'Wells Fargo', 780, [tx('o1', -120, 'ONLINE TRANSFER', D, { pending: true })]), A('sav', 'Chime Savings', 610)]);
  const h = tithesS.tithesHtml();
  assert.match(h, /On its way: left [^<]*Wells Fargo[^<]*today \(pending\)\./);
  assert.match(h, /data-act="tcSecondSent"/, 'she can still tap Sent');
});

test('Tithes calculator: a transfer into a paycheck account on payday isn\'t counted', () => {
  reset([A('chk', 'Chime Checking', 280, [tx('d0', 400, 'ACME PAYROLL', P), tx('x1', 300, 'Transfer from Ally', P)]), A('wf', 'Wells Fargo', 900, [tx('d1', 800, 'ACME PAYROLL', P)]), A('sav', 'Chime Savings', 610)]);
  st.paychecks = {};
  const h = tithesS.tithesHtml();
  assert.doesNotMatch(h, /\+\$300\.00/);
  assert.match(h, /id="tcDue"[^>]*value="120\.00"/);
  assert.match(h, /Only direct deposits and checks you deposit count\. Money moved between your accounts doesn't\./);
});

test('the calculator takes the deposit into her tithe account that matches the tithe due over an older one', () => {
  const snap = { accounts: [A('sav', 'Chime Savings', 1000, [tx('old', 176, 'Transfer From Checking', '2026-11-24'), tx('new', 80, 'Transfer From Wells Fargo', '2026-11-28')])] };
  assert.equal(bank.titheEvent(snap, LINKS, '2026-11-27', { tz: TZ, today: T }).key, 'sav|old', 'as before, with no tithe due');
  assert.equal(bank.titheEvent(snap, LINKS, '2026-11-27', { tz: TZ, today: T, due: 80 }).key, 'sav|new');
});

test('Tithes calculator: Not this one on a move marked by itself', async () => {
  const day = addDays(D, -1);
  reset([A('chk', 'Chime Checking', 280, [tx('o1', -120, 'Transfer to Savings', day)]), A('wf', 'Wells Fargo', 900, [tx('d1', 800, 'ACME PAYROLL', P)]), A('sav', 'Chime Savings', 730, [tx('in1', 120, 'Transfer from Checking', day)])]);
  await tithesS.autoMarkMoves();
  const h = tithesS.tithesHtml();
  assert.match(h, /Came in [^<]+<\/span><button class="link"[^>]*data-act="tMoveNot" data-p="[^"]+">Not this one/);
  assert.doesNotMatch(h, /Moved to /, 'the calculator shows this paycheck; it isn\'t listed again below');
  await tithesS.section.act('tMoveNot', { dataset: { p: P } });
  assert.match(tithesS.tithesHtml(), /data-act="tcSecondSent"/);
});

// Session 6a (Jen, Nov 30): a different amount isn't marked by itself; she's asked once, and her
// answer closes it (see tests/session6a.test.js).
test('Tithes calculator: a different amount into her tithe account is asked about, not marked by itself', async () => {
  const day = addDays(D, -1);
  reset([A('chk', 'Chime Checking', 280), A('wf', 'Wells Fargo', 900, [tx('d1', 800, 'ACME PAYROLL', P)]), A('sav', 'Chime Savings', 730, [tx('in1', 176, 'Transfer from Checking', day)])]);
  const h = tithesS.tithesHtml();
  await new Promise((r) => setTimeout(r, 20));
  assert.match(h, /That's \$56\.00 more than the tithe due, \$120\.00\./);
  assert.match(h, /data-act="tcFine"[^>]*>That's fine/);
  assert.equal(st.titheMoves[P], undefined, 'not marked paid by itself');
});

test("a move's money out that's gone from the bank's list isn't matched to next payday's move of the same amount", () => {
  const m = { payday: '2026-11-13', amount: 120, on: '2026-11-14', auto: true, tx: 'sav|in0', txOut: { key: 'chk|old', acct: 'chk', amount: 120, day: '2026-11-14', pending: false } };
  const accounts = [{ id: 'chk', tx: [{ id: 'new', amount: -120, day: '2026-11-28' }] }];
  assert.deepEqual([...bank.moveCharges({ x: m }, accounts)], ['sav|in0']);
});
