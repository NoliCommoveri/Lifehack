// Money session 7 (docs/MONEY-PROFILE-PLAN.md, "Session 7"): Paid with on a calendar item's
// expense (shared with second tithe's), Change on an expense, Money at a glance at the top of
// Money, and one way to read a typed amount. Drawn with the real section files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

const money = await import('../public/js/core/money.js');
const expenses = await import('../public/js/core/expenses.js');
const cashCore = await import('../public/js/core/cash.js');
const { addDays } = await import('../public/js/core/dates.js');
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} }, querySelector: () => null };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const moneyS = await import('../public/js/screens/money.js');
const recordsS = await import('../public/js/screens/records.js');
const tithesS = await import('../public/js/screens/tithes.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
globalThis.window ||= { scrollTo() {} };
test.after(() => clearTimeout(st.undoT));

const D = today();
const act = (section, name, data = {}) => section.section.act(name, { dataset: data });
const amountIn = (id) => cashCore.amountOf((st.cash || []).find((r) => r.id === id), st.cashMoves);
function reset(more = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'calendar', helper: false, editing: false, firstRun: false, synced: true, settings: {}, bills: [], cards: [], checks: [], expenses: [], contacts: [],
    cash: [{ id: 'env1', data: { name: 'Groceries', amount: 60 } }, { id: 'env2', data: { name: 'Second tithe cash', amount: 200, tithe: true } }], cashMoves: [],
    paychecks: {}, titheMoves: {}, titheFirst: [], titheExp: [], plans: {},
    ...more,
  });
}
const newExp = (more = {}) => { st.exp = { eventId: 'ev1', date: addDays(D, -2), title: 'Dr. Patel · Checkup', kind: 'Copay', pad: '40', note: '', file: null, ...more }; };

test('one way to read a typed amount', () => {
  for (const [v, n] of [['$1,200.50', 1200.5], ['1200.5', 1200.5], [' 40 ', 40], ['', 0]]) assert.equal(money.readAmount(v), n, v);
  assert.ok(Number.isNaN(money.readAmount('forty')));
  assert.equal(expenses.cleanExpense({ amount: '$1,200.50', kind: 'Copay' }).expense.amount, 1200.5);
  assert.equal(cashCore.cleanMove({ env: 'e', dir: 'in', amount: '$1,200.50', date: D }).data.amount, 1200.5);
  assert.equal(money.cleanBill({ name: 'Rent', amount: '$1,200.50', every: 1, nextDue: D }).record.amount, 1200.5);
});

test('Paid with: Card or bank to start; an envelope gets a take-out line on the expense day; deleting puts the cash back', async () => {
  reset();
  newExp();
  let h = recordsS.expAddHtml();
  assert.match(h, /Paid with/);
  assert.match(h, /data-act="expEnv" data-e="" aria-pressed="true">Card or bank/);
  assert.match(h, /Second tithe cash/, 'every envelope is offered');
  await act(recordsS, 'expEnv', { e: 'env1' });
  h = recordsS.expAddHtml();
  assert.match(h, /It comes out of Groceries: \$60\.00 now/);
  await act(recordsS, 'expSave');
  const r = st.expenses[0];
  assert.equal(r.data.env, 'env1');
  const line = st.cashMoves.find((m) => m.id === expenses.expMoveId(r.id));
  assert.equal(line.data.amount, -40); assert.equal(line.data.date, addDays(D, -2)); assert.equal(line.data.note, 'Dr. Patel · Checkup · Copay');
  assert.equal(amountIn('env1'), 20);
  assert.match(recordsS.eventExpensesHtml('ev1', addDays(D, -2), 'Checkup'), /Paid with Groceries/);
  await act(recordsS, 'expDelete', { id: r.id });
  assert.equal(amountIn('env1'), 60, 'the cash is back');
  assert.match(st.undo.text, /\$40\.00 went back in Groceries/);
  await st.undo.fn();
  assert.equal(amountIn('env1'), 20, 'Undo takes it out again');
});

test('never below $0: an envelope with less than the expense gives what it has', async () => {
  reset();
  newExp({ pad: '75', env: 'env1' });
  await act(recordsS, 'expSave');
  assert.equal(amountIn('env1'), 0);
});

test('Card or bank adds no envelope line', async () => {
  reset();
  newExp();
  await act(recordsS, 'expSave');
  assert.equal(st.expenses[0].data.env, undefined);
  assert.equal(st.cashMoves.length, 0);
});

test('Change: the same form filled in; Save replaces it and moves its envelope line; Undo puts it all back', async () => {
  reset();
  newExp({ env: 'env1' });
  await act(recordsS, 'expSave');
  const id = st.expenses[0].id;
  assert.match(recordsS.eventExpensesHtml('ev1', addDays(D, -2), 'Checkup'), new RegExp(`data-act="expChange" data-id="${id}"`));
  await act(recordsS, 'expChange', { id });
  assert.equal(st.screen, 'expAdd');
  assert.equal(st.exp.pad, '40'); assert.equal(st.exp.env, 'env1');
  assert.match(recordsS.expAddHtml(), /It comes out of Groceries: \$60\.00 now/, 'counts its own $40 as back in it');
  st.exp.pad = '25'; st.exp.env = 'env2';
  await act(recordsS, 'expSave');
  assert.equal(st.expenses.length, 1); assert.equal(st.expenses[0].id, id);
  assert.equal(st.expenses[0].data.amount, 25);
  assert.equal(amountIn('env1'), 60); assert.equal(amountIn('env2'), 175);
  await st.undo.fn();
  assert.equal(st.expenses[0].data.amount, 40);
  assert.equal(amountIn('env1'), 20); assert.equal(amountIn('env2'), 200);
});

test('a second tithe expense uses the same Paid with piece', () => {
  reset({ screen: 'titheExp', titheSetup: { since: addDays(D, -60), secondNow: 310, firstPaid: 0, counted: [] } });
  st.texp = { holyDayId: `${D.slice(0, 4)}-passover`, catId: '', pad: '20', note: '', env: 'env2', back: 'tithes' };
  const h = tithesS.titheExpHtml();
  assert.match(h, /data-act="texpEnv" data-e="" aria-pressed="false">Card or bank/);
  assert.match(h, /It comes out of Second tithe cash: \$200\.00 now/);
  assert.doesNotMatch(h, /data-e="env1"/, 'only second tithe envelopes there');
});

test('Money at a glance: each line taps to its screen; a helper sees no bank lines', () => {
  reset({
    screen: 'money', titheSetup: { since: addDays(D, -60), secondNow: 310, firstPaid: 0, counted: [] },
    paychecks: { [addDays(D, -3)]: { payday: addDays(D, -3), total: 1000, deposits: {} } },
    bills: [{ id: 'b1', table: 'bills', data: { name: 'Phone', amount: 60, every: 1, nextDue: addDays(D, 3), payments: [] } }],
    bankState: { connected: true, ready: true, status: 'ok' }, bankAt: Date.now(),
    bankSnap: { v: 1, fetchedAt: Date.now(), errors: [], accounts: [{ id: 'wf', name: 'Wells Fargo', conn: 'c', org: '', currency: 'USD', balance: 900, available: null, balanceDate: Date.now(), tx: [] }, { id: 'dc', name: 'Discover card', conn: 'c', org: '', currency: 'USD', balance: -300, available: null, balanceDate: Date.now(), tx: [] }] },
    bankLinks: { wf: { acct: 'wf', to: 'bank' }, dc: { acct: 'dc', to: 'card' } },
  });
  const h = moneyS.moneyHtml();
  assert.match(h, /Money at a glance/);
  assert.match(h, /data-to="balances" data-tab="bank"[^>]*><span>In the bank<\/span><strong class="money">\$900/);
  assert.match(h, /data-tab="card"[^>]*><span>Owed on cards<\/span><strong class="money">\$300/);
  assert.match(h, /data-act="cashOpen" data-back="money"[^>]*><span>Cash<\/span><strong class="money">\$260/);
  assert.match(h, /data-to="tithes"[^>]*><span>Second tithe<\/span>/);
  assert.match(h, /data-to="titheFirst"[^>]*><span>First tithe still to pay<\/span><strong class="money">\$100/);
  assert.match(h, /data-to="bills"[^>]*><span>Bills before payday<\/span><strong class="money">\$60 due/);
  assert.doesNotMatch(h, /Regular spending accounts/, 'no paycheck account matched yet');
  // Regular spending accounts (Jen, Dec 1): her paycheck accounts only, above Outstanding checks.
  const pay = st.settings.pay;
  st.settings.pay = { frequency: 'biweekly', lastPaid: addDays(D, -3), weekend: 'before', deposits: [{ id: 'a', name: 'Checking', daysBefore: 0, fixed: null }] };
  st.bankLinks.wf = { acct: 'wf', to: 'dep:a' };
  st.bankSnap.accounts.push({ id: 'sv', name: 'Savings', conn: 'c', org: '', currency: 'USD', balance: 500, available: null, balanceDate: Date.now(), tx: [] });
  st.bankLinks.sv = { acct: 'sv', to: 'bank' };
  st.checks = [{ id: 'k1', data: { acct: 'wf', amount: 50, to: '', checkNo: '', written: D, note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: null } }];
  const hp = moneyS.moneyHtml();
  assert.match(hp, /<span>In the bank<\/span><strong class="money">\$1,400[\s\S]*data-to="balances" data-tab="bank"[^>]*><span>Regular spending accounts<\/span><strong class="money">\$900<[\s\S]*<span>Outstanding checks<\/span><strong class="money">\$50</);
  st.settings.pay = pay; st.checks = []; delete st.bankLinks.sv; st.bankSnap.accounts.pop();
  st.helper = true;
  const hh = moneyS.moneyHtml();
  assert.match(hh, /Money at a glance/);
  assert.doesNotMatch(hh, /In the bank|Owed on cards|To spend until payday/);
  assert.match(hh, /<span>Cash<\/span>/);
});

test('Money asks for her bank check itself, so the glance shows her bank lines on a fresh start', async () => {
  reset({ screen: 'money', titheSetup: { since: addDays(D, -60), secondNow: 310, firstPaid: 0, counted: [] } });
  const asked = [], realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { asked.push(String(url)); return new Response(JSON.stringify({ connected: false, ready: true }), { status: 200 }); };
  try {
    const h = moneyS.moneyHtml(); // the glance already has Second tithe, so it isn't empty
    assert.match(h, /Money at a glance/);
    for (let i = 0; i < 20 && !st.bankState; i++) await new Promise((r) => setTimeout(r, 5));
    assert.ok(asked.some((u) => u.endsWith('/api/bank')), 'Money asked for her bank');
    assert.equal(st.bankState?.connected, false);
    st.helper = true; st.bankAt = 0; asked.length = 0;
    moneyS.moneyHtml();
    assert.equal(asked.length, 0, "a helper's phone never asks");
  } finally { globalThis.fetch = realFetch; }
});
