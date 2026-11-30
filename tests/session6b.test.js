// Money session 6b (docs/PAYDAY-PLAN.md): bills that keep the bank charge that paid them (with
// Change and Remove), moves between her own bank accounts labeled on Balances (Not a move), and
// ATM cash asked about once (Put some in envelopes, Used it to pay something, No thanks). A charge
// the bank re-numbers when it posts keeps its match. Drawn with the real section files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

const moves = await import('../public/js/core/moves.js');
const money = await import('../public/js/core/money.js');
const bank = await import('../public/js/core/bank.js');
const { addDays } = await import('../public/js/core/dates.js');
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const moneyS = await import('../public/js/screens/money.js');
const balS = await import('../public/js/screens/balances.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
globalThis.window ||= { scrollTo() {} };
test.after(() => clearTimeout(st.undoT));

const D = today();
const Y = addDays(D, -1);
const at = (d) => Date.parse(d + 'T17:00:00Z');
const tx = (id, amount, desc, day, x = {}) => ({ id, amount, desc, at: at(day), ...x });
const A = (id, name, balance, list = []) => ({ id, name, conn: 'c', org: '', currency: 'USD', balance, available: null, balanceDate: Date.now(), tx: list });
const act = (section, name, data = {}) => section.section.act(name, { dataset: data });
const bill = (id, name, amount, nextDue, more = {}) => ({ id, table: 'bills', data: { name, amount, varies: false, every: 1, nextDue, payments: [], ...more } });
function reset(accounts, more = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'money', helper: false, editing: false, firstRun: false, synced: true, bankAt: Date.now(), settings: {}, bills: [], cards: [], checks: [],
    cash: [{ id: 'env1', data: { name: 'Groceries', amount: 20 } }, { id: 'env2', data: { name: 'Second tithe cash', amount: 50, tithe: true } }], cashMoves: [],
    paychecks: {}, titheMoves: {}, titheFirst: [],
    bankState: { connected: true, ready: true, status: 'ok' }, bankSnap: { v: 1, fetchedAt: Date.now(), errors: [], accounts },
    bankLinks: { wf: { acct: 'wf', to: 'bank' }, al: { acct: 'al', to: 'bank' }, tr: { acct: 'tr', to: 'tithe' }, dc: { acct: 'dc', to: 'card' } },
    ...more,
  });
}
const plain = (accts) => accts.map((a) => ({ id: a.id, kind: a.kind || 'bank', tx: a.tx }));

// ---- core/moves.js ----
test('a move: same amount to the cent into another bank account, the next day, or up to 4 days with transfer words', () => {
  const accts = plain([
    { id: 'wf', tx: [{ id: '1', amount: -200, desc: 'ONLINE TRANSFER TO ALLY', day: '2026-12-01' }, { id: '2', amount: -50, desc: 'ZELLE TO BETH', day: '2026-12-01' }, { id: '3', amount: -75, desc: 'KROGER', day: '2026-12-01' }] },
    { id: 'al', tx: [{ id: '1', amount: 200, desc: 'DEPOSIT', day: '2026-12-04' }, { id: '2', amount: 50, desc: 'REFUND', day: '2026-12-04' }, { id: '3', amount: 75, desc: 'DEPOSIT', day: '2026-12-02' }] },
  ]);
  const m = moves.findMoves(accts);
  assert.deepEqual(m['wf|1'], { other: 'al|1', acct: 'al', dir: 'to' });
  assert.deepEqual(m['al|1'], { other: 'wf|1', acct: 'wf', dir: 'from' });
  assert.equal(m['wf|2'], undefined, '$50 out and an unrelated $50 in 3 days later, no transfer words: not a move');
  assert.deepEqual(m['wf|3'], { other: 'al|3', acct: 'al', dir: 'to' }, 'the next day counts with no words');
});

test('never a move: a card payment, a paycheck, an ATM withdrawal, second tithe, a held charge, Not a move', () => {
  const accts = [
    { id: 'wf', kind: 'bank', tx: [{ id: '1', amount: -120, desc: 'DISCOVER PAYMENT TRANSFER', day: '2026-12-01' }, { id: '2', amount: -800, desc: 'TRANSFER', day: '2026-12-01' }, { id: '3', amount: -100, desc: 'ATM WITHDRAWAL', day: '2026-12-01' }, { id: '4', amount: -60, desc: 'TRANSFER', day: '2026-12-01' }, { id: '5', amount: -30, desc: 'TRANSFER', day: '2026-12-01' }] },
    { id: 'dc', kind: 'card', tx: [{ id: '1', amount: 120, desc: 'PAYMENT THANK YOU', day: '2026-12-01' }] },
    { id: 'ch', kind: 'bank', tx: [{ id: '1', amount: 800, desc: 'ACME PAYROLL', day: '2026-12-01' }, { id: '2', amount: 100, desc: 'DEPOSIT', day: '2026-12-01' }, { id: '3', amount: 30, desc: 'TRANSFER', day: '2026-12-01' }] },
    { id: 'tr', kind: 'bank', tx: [{ id: '1', amount: 60, desc: 'TRANSFER', day: '2026-12-01' }] },
  ];
  const m = moves.findMoves(accts, { noIn: ['tr'], isPay: bank.isPaycheckIn, held: new Set(), notMove: new Set(['ch|3']) });
  assert.deepEqual(m, {});
  assert.deepEqual(Object.keys(moves.findMoves(accts, { isPay: bank.isPaycheckIn })).sort(), ['ch|3', 'tr|1', 'wf|4', 'wf|5'].sort(), 'without the second tithe account and Not a move, those two pair');
});

test('a charge re-numbered when it posts keeps its match', () => {
  const saved = [{ key: 'wf|p1', acct: 'wf', amount: -70, day: '2026-12-01', pending: true }];
  const now = plain([{ id: 'wf', tx: [{ id: 'x9', amount: -70, desc: 'COMCAST', day: '2026-12-02' }, { id: 'x8', amount: -70, desc: 'COMCAST', day: '2026-12-09' }] }]);
  assert.deepEqual([...moves.findSaved(saved, now)], [['wf|p1', 'wf|x9']]);
  assert.equal(moves.findSaved(saved, now, new Set(['wf|x9'])).size, 0, 'not one already used by something else');
  assert.deepEqual([...moves.findSaved([{ ...saved[0], key: 'wf|x8' }], now)], [['wf|x8', 'wf|x8']], 'its own key while the bank shows it');
});

test('ATM: withdrawals only (never a fee, a balance check or a deposit), last 10 days, split never more than taken out', () => {
  for (const d of ['ATM WITHDRAWAL 1234 MAIN ST', 'ATM W/D 12/01', 'CASH WITHDRAWAL', 'NON-WF ATM WITHDRAWAL']) assert.ok(moves.isAtm(d, -100), d);
  for (const d of ['ATM FEE', 'NON-WF ATM SURCHARGE', 'ATM BALANCE INQUIRY', 'ATM CHECK DEPOSIT', 'KROGER']) assert.ok(!moves.isAtm(d, -2.5), d);
  assert.ok(!moves.isAtm('ATM WITHDRAWAL REVERSAL', 100));
  const accts = plain([{ id: 'wf', tx: [{ id: '1', amount: -100, desc: 'ATM WITHDRAWAL', day: '2026-12-03' }, { id: '2', amount: -3, desc: 'ATM FEE', day: '2026-12-03' }, { id: '3', amount: -40, desc: 'ATM WITHDRAWAL', day: '2026-11-20' }] }]);
  assert.deepEqual(moves.atmAsks(accts, { today: '2026-12-04' }).map((x) => [x.key, x.amount]), [['wf|1', 100]]);
  assert.deepEqual(moves.atmAsks(accts, { today: '2026-12-04', answered: [{ key: 'wf|0', acct: 'wf', amount: -100, day: '2026-12-02' }] }), [], 'answered while pending, asked never again');
  assert.deepEqual(moves.splitAtm(100, { a: '60', b: '' }), { lines: [{ env: 'a', amount: 60 }], rest: 40 });
  assert.match(moves.splitAtm(100, { a: '60', b: '50' }).error, /more than the \$100\.00/);
  assert.match(moves.splitAtm(100, {}).error, /at least one/);
});

test('a payment keeps its charge, survives the bill being cleaned, and Change and Remove work', () => {
  const t = { key: 'wf|1', acct: 'wf', amount: -70, day: '2026-12-01' };
  const r = money.markPaid({ name: 'Internet', amount: 70, nextDue: '2026-12-03', payments: [] }, { freq: 'monthly', interval: 1, anchor: '2026-12-03' }, '2026-12-01', 70, { tx: t });
  assert.deepEqual(r.payments[0].tx, t);
  assert.equal(money.markPaid(r, { freq: 'monthly', interval: 1, anchor: '2026-12-03' }, '2026-12-02', 70, { check: 'k1', tx: t }).payments[1].tx, undefined, 'a check payment never keeps a charge');
  assert.deepEqual(money.cleanBill({ ...r, every: 1 }, '2026-12-04').record.payments[0].tx, t, 'kept when the bill is saved again');
  const c = money.changePayment(r, 0, { amount: '72.50', paidOn: '2026-11-30' }, '2026-12-04').record;
  assert.equal(c.payments[0].amount, 72.5); assert.equal(c.payments[0].paidOn, '2026-11-30'); assert.deepEqual(c.payments[0].tx, t);
  assert.match(money.changePayment(r, 0, { amount: '70', paidOn: '2026-12-09' }, '2026-12-04').error, /after today/);
  const gone = money.removePayment(r, 0);
  assert.equal(gone.payments.length, 0); assert.equal(gone.nextDue, '2026-12-03', 'back to Due on its date');
});

// ---- on her phone ----
const BILLS = () => [A('wf', 'Wells Fargo checking', 900, [tx('t1', -60, 'AT&T', Y), tx('t2', -200, 'ONLINE TRANSFER TO ALLY', Y), tx('t3', -100, 'ATM WITHDRAWAL 1234 MAIN', Y), tx('t4', -3, 'ATM FEE', Y)]), A('al', 'Ally savings', 400, [tx('a1', 200, 'TRANSFER FROM WELLS FARGO', D)])];

test('Mark paid with Payment found: Paid on starts on the bank\'s day, and that charge is never offered again', async () => {
  reset(BILLS(), { bills: [bill('b1', 'Phone', 60, addDays(D, 3)), bill('b2', 'Water', 60, addDays(D, 5))] });
  const h = moneyS.moneyHtml();
  assert.match(h, /Payment found:<\/strong> \$60\.00/);
  await act(moneyS, 'billPaid', { id: 'b1', amt: '60' });
  assert.equal(st.bpay.on, Y, "the bank's day");
  await act(moneyS, 'bpSave');
  assert.deepEqual(st.bills[0].data.payments[0].tx, { key: 'wf|t1', acct: 'wf', amount: -60, day: Y });
  assert.equal(st.bills[0].data.payments[0].paidOn, Y);
  st.billHints = balS.billHintsFor(moneyS.payList());
  assert.equal(st.billHints.b2, undefined, 'the same $60 charge is not offered for Water');
  // Undo frees it.
  await st.undo.fn();
  assert.equal(st.bills[0].data.payments.length, 0);
  assert.ok(balS.billHintsFor(moneyS.payList()).b1, 'offered again');
});

test('a paid bill has Change and Remove this payment; removing frees its charge', async () => {
  reset(BILLS(), { bills: [bill('b1', 'Phone', 60, addDays(D, 33), { payments: [{ due: addDays(D, 3), paidOn: Y, amount: 60, tx: { key: 'wf|t1', acct: 'wf', amount: -60, day: Y } }] }), bill('b2', 'Water', 60, addDays(D, 5))] });
  st.billHints = balS.billHintsFor(moneyS.payList());
  assert.equal(st.billHints.b2, undefined);
  const h = moneyS.moneyHtml();
  assert.match(h, /data-act="payChange" data-id="b1"/);
  await act(moneyS, 'payChange', { id: 'b1', on: Y, due: addDays(D, 3) });
  assert.equal(st.screen, 'payEdit');
  assert.match(moneyS.payEditHtml(), /Matched to your bank/);
  assert.match(moneyS.payEditHtml(), /Remove this payment/);
  st.payEdit.amount = '61';
  await act(moneyS, 'payEditSave');
  assert.equal(st.bills[0].data.payments[0].amount, 61);
  await act(moneyS, 'payChange', { id: 'b1', on: Y, due: addDays(D, 3) });
  await act(moneyS, 'payRemove');
  assert.equal(st.bills[0].data.payments.length, 0);
  assert.equal(st.bills[0].data.nextDue, addDays(D, 3), 'Due again');
  st.billHints = balS.billHintsFor(moneyS.payList());
  assert.ok(st.billHints.b1 || st.billHints.b2, 'the charge is free again');
});

test('a bill paid online that kept its charge is never counted as "not at the bank yet"', () => {
  const data = { name: 'Phone', amount: 60, nextDue: addDays(D, 33), payments: [{ due: addDays(D, 3), paidOn: D, amount: 60, tx: { key: 'wf|t1', acct: 'wf', amount: -60, day: Y } }] };
  reset(BILLS(), { bills: [{ id: 'b1', table: 'bills', data }], settings: { pay: { frequency: 'biweekly', lastPaid: addDays(D, -3), weekend: 'before' } }, bankLinks: { wf: { acct: 'wf', to: 'dep:main' }, al: { acct: 'al', to: 'bank' } } });
  const x = { d: { id: 'main', name: 'My account' }, rows: [] };
  const s = balS.spendFor(x, moneyS.payList());
  assert.ok(!s.lines.some((l) => /Phone/.test(l.text || '')), JSON.stringify(s.lines));
});

test('Balances labels both halves of a move, with Not a move; a move is never Payment found', async () => {
  reset(BILLS(), { bills: [bill('b3', 'Car', 200, addDays(D, 2))], screen: 'balances', bankOpen: 'wf' });
  assert.equal(balS.billHintsFor(moneyS.payList()).b3, undefined, 'the $200 move is not the $200 car payment');
  const m = balS.bankMoves();
  assert.deepEqual(m['wf|t2'], { other: 'al|a1', acct: 'al', dir: 'to' });
  let h = balS.balancesHtml();
  assert.match(h, /Moved to Ally savings/);
  assert.match(h, /data-act="notMove" data-k="wf\|t2"/);
  await act(balS, 'notMove', { k: 'wf|t2' });
  assert.deepEqual(st.settings.notMove.map((x) => x.key), ['wf|t2', 'al|a1']);
  assert.deepEqual(balS.bankMoves(), {});
  assert.equal(balS.billHintsFor(moneyS.payList()).b3?.amount, 200, 'once it is not a move, it can be a payment');
  h = balS.balancesHtml();
  assert.doesNotMatch(h, /Moved to Ally savings/);
});

test('ATM: asked once on Money; split across envelopes on the bank\'s day; Undo takes it back; No thanks never asks again', async () => {
  reset(BILLS());
  let h = moneyS.moneyHtml();
  assert.match(h, /\$100\.00 cash from the ATM/);
  assert.match(h, /Would you like to record what it was used for\?/);
  assert.match(h, /No thanks/);
  assert.doesNotMatch(h, /\$3\.00 cash from the ATM/, 'an ATM fee never asks');
  await act(moneyS, 'atmOpen', { k: 'wf|t3', v: 'split' });
  assert.equal(st.screen, 'atm');
  assert.match(moneyS.atmHtml(), /Groceries/);
  st.atm.amounts = { env1: '60', env2: '50' };
  await act(moneyS, 'atmSave');
  assert.match(st.msg, /more than/);
  st.atm.amounts = { env1: '60', env2: '' };
  assert.match(moneyS.atmRestHtml(), /Used to pay something: <strong class="money">\$40\.00/);
  await act(moneyS, 'atmSave');
  const line = st.cashMoves.find((m) => m.data.note === 'From the ATM');
  assert.equal(line.data.amount, 60); assert.equal(line.data.date, Y); assert.equal(line.data.atm.key, 'wf|t3');
  assert.doesNotMatch(moneyS.moneyHtml(), /cash from the ATM/, 'answered');
  // Removing the line brings the card back.
  await (await import('../public/js/screens/cash.js')).removeMove(line.id);
  assert.match(moneyS.moneyHtml(), /\$100\.00 cash from the ATM/);
  await act(moneyS, 'atmNo', { k: 'wf|t3' });
  assert.equal(st.settings.atmDone[0].used, true);
  assert.doesNotMatch(moneyS.moneyHtml(), /cash from the ATM/);
  // Used it to pay something, with a note.
  st.settings.atmDone = [];
  await act(moneyS, 'atmOpen', { k: 'wf|t3', v: 'used' });
  st.atm.note = 'Holy day offering';
  await act(moneyS, 'atmSave');
  assert.equal(st.settings.atmDone[0].note, 'Holy day offering');
  assert.equal(st.cashMoves.filter((m) => m.data.note === 'From the ATM').length, 0, 'nothing in an envelope');
});

test("a helper's phone sees no ATM card and no Not a move", () => {
  reset(BILLS(), { helper: true });
  assert.doesNotMatch(moneyS.moneyHtml(), /cash from the ATM/);
  assert.deepEqual(balS.atmAsksFor(), []);
});
