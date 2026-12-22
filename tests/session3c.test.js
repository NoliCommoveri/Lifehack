// Money session 3c (docs/MONEY-PROFILE-PLAN.md part B): "About $412 to spend until Thursday" on
// each paycheck account's card, with no bill counted twice, bills paid online counted until the
// bank shows them, and second tithe still to move off the account the last move came out of.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const money = await import('../public/js/core/money.js');
const bank = await import('../public/js/core/bank.js');
const { addDays } = await import('../public/js/core/dates.js');

const TZ = 'America/New_York';
const at = (d) => Date.parse(d + 'T17:00:00Z');
const tx = (id, amount, desc, day, x = {}) => ({ id, amount, desc, at: at(day), ...x });

test('to spend: the bank, less checks, bills, bills paid online and second tithe; short when below zero', () => {
  const s = money.spendUntil({ inBank: 719.98, checks: 150, bills: [{ name: 'Electric', amount: 118, date: 'Fri 12/04' }, { name: 'Phone', amount: 65, online: true }], tithe: 120 });
  assert.equal(s.left, 266.98);
  assert.equal(s.short, 0);
  assert.deepEqual(s.lines.map((l) => [l.text, l.amount]), [['In the bank', 719.98], ['Outstanding checks', -150], ['Electric, due Fri 12/04', -118], ['Phone, paid online, not at the bank yet', -65], ['Second tithe still to move', -120]]);
  const short = money.spendUntil({ inBank: 100, bills: [{ name: 'Rent', amount: 150, date: 'Fri 12/04' }] });
  assert.equal(short.left, -50);
  assert.equal(short.short, 50, '"$50 short until Thursday" (Jen, Nov 29)');
  assert.deepEqual(money.spendUntil({ inBank: 300 }).lines.length, 1, 'nothing else: no lines for zero');
});

test('paid online: seen once the bank shows it, by amount or statement name, even if it came out before she marked it', () => {
  const snap = (list, card = []) => ({ accounts: [{ id: 'chk', name: 'Checking', tx: list }, { id: 'dc', name: 'Discover', tx: card }] });
  const p = (x = {}) => ({ id: 'ph', amount: 65, paidOn: '2026-12-01', name: '', card: false, cardAcct: '', accts: ['chk'], ...x });
  const seen = (s, list = [p()], skip) => [...bank.paymentsSeen(s, list, { tz: TZ, skip })];
  assert.deepEqual(seen(snap([])), [], 'not at the bank yet');
  assert.deepEqual(seen(snap([tx('a', -65, 'VERIZON', '2026-12-01')])), ['ph'], 'the same day counts, for autopay');
  // Jen, Nov 30: marked paid after the bank already took it out (catching up on first use).
  assert.deepEqual(seen(snap([tx('a', -65, 'VERIZON', '2026-11-30')])), ['ph'], 'out before she marked it');
  assert.deepEqual(seen(snap([tx('a', -65, 'VERIZON', '2026-11-21')])), ['ph'], 'up to 10 days before');
  assert.deepEqual(seen(snap([tx('a', -65, 'VERIZON', '2026-11-20')])), [], 'older than the bank\'s list is something else');
  assert.deepEqual(seen(snap([tx('a', -65, 'X', '2026-11-28'), tx('b', -65, 'X', '2026-12-02')]), [p(), p({ id: 'two', paidOn: '2026-11-27' })]).sort(), ['ph', 'two'], 'each finds its own');
  assert.deepEqual(seen(snap([tx('a', -64.5, 'VERIZON WIRELESS', '2026-12-02', { pending: true })]), [p({ name: 'VERIZON' })]), ['ph'], 'by statement name, pending too');
  assert.deepEqual(seen(snap([tx('a', -65, 'VERIZON', '2026-12-02')]), [p()], new Set(['chk|a'])), [], 'a charge used by a check or a move');
  assert.deepEqual(seen(snap([tx('a', -65, 'X', '2026-12-02')]), [p(), p({ id: 'two' })]), ['ph'], 'each charge once');
  // Jen, Dec 22: the card's own account shows it first; it isn't gone until her checking shows it.
  const dc1 = (x = {}) => [p({ id: 'dc1', amount: 35, exact: true, name: 'DISCOVER', others: ['sav'], ...x })], shows = [tx('c', 35, 'PAYMENT THANK YOU', '2026-12-02')];
  assert.deepEqual(seen(snap([], shows), dc1()), [], 'a card: its own account showing it is not enough');
  assert.deepEqual(seen(snap([tx('a', -35, 'DISCOVER E-PAYMENT', '2026-12-03')], shows), dc1()), ['dc1'], 'her checking shows it');
  assert.deepEqual(seen(snap([tx('a', -80, 'DISCOVER E-PAYMENT', '2026-12-03')], shows), dc1()), [], 'another Discover card\'s payment');
  const sav = (desc) => ({ accounts: [{ id: 'chk', tx: [] }, { id: 'sav', tx: [tx('s', -35, desc, '2026-12-02')] }] });
  assert.deepEqual(seen(sav('DISCOVER E-PAYMENT'), dc1()), ['dc1'], 'paid from another of her accounts');
  assert.deepEqual(seen(sav('KROGER'), dc1()), [], 'the same amount spent there is not a payment');
  assert.deepEqual(seen({ accounts: [{ id: 'other', tx: [tx('a', -65, 'X', '2026-12-02')] }] }), [], 'only out of this account');
});

// ---------- the Money screen, drawn with the real section files ----------
import { FakeDexie } from './fake-dexie.js';
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const moneyS = await import('../public/js/screens/money.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
globalThis.window ||= { scrollTo() {} };
test.after(() => clearTimeout(st.undoT));

const D = today();
const P = addDays(D, -3);
const PAY = { frequency: 'biweekly', lastPaid: P, weekend: 'before', days: [1, 15], day: 1, deposits: [] };
const A = (id, name, balance, list = []) => ({ id, name, conn: 'c', org: '', currency: 'USD', balance, available: null, balanceDate: Date.now(), tx: list });
const billRec = (id, name, amount, due, x = {}) => ({ id, table: 'bills', data: money.cleanBill({ ...money.emptyBill(due), name, amount: String(amount), nextDue: due, ...x }).record });
const ck = (id, acct, amount) => ({ id, table: 'checks', data: { acct, amount, to: 'Church', checkNo: '1042', written: addDays(D, -2), note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: null } });
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'money', helper: false, editing: false, firstRun: false, synced: true, bankAt: Date.now(), settings: { pay: PAY }, bills: [], cards: [], cash: [], cashMoves: [], checks: [], paychecks: {},
    titheSetup: null, titheMoves: {}, titheExp: [], plans: {}, titheFirst: [], tcalc: {},
    bankState: { connected: true, ready: true, status: 'ok' }, bankSnap: { v: 1, fetchedAt: Date.now(), errors: [], accounts: [A('chk', 'Chime Checking ••1234', 900), A('sav', 'Chime Savings ••4002', 600)] },
    bankLinks: { chk: { acct: 'chk', to: 'dep:main' }, sav: { acct: 'sav', to: 'tithe', since: addDays(D, -30) } }, ...patch,
  });
}

test('Money: each paycheck account leads with what she can spend until its money comes, and tapping shows why', async () => {
  reset({ checks: [ck('k1', 'chk', 150)], bills: [billRec('b1', 'Electric', 118, addDays(D, 2)), billRec('b2', 'Water', 40, addDays(D, 1), { statementName: 'CITY WATER' })] });
  st.bankSnap.accounts[0].tx = [tx('w', -40, 'CITY WATER UTIL', addDays(D, -1))];
  const h = moneyS.moneyHtml();
  // $900 − $150 check − $118 Electric = $632. Water already shows at the bank: not taken off again.
  assert.match(h, /About \$632<\/strong> to spend until/);
  assert.doesNotMatch(h, /In Chime Checking/, 'the lines show when she taps it');
  await moneyS.section.act('spendOpen', { dataset: { id: 'main' } });
  const o = moneyS.moneyHtml();
  assert.match(o, /In Chime Checking ••1234[\s\S]*\$900\.00/);
  assert.match(o, /Outstanding checks[\s\S]*−\$150\.00/);
  assert.match(o, /Electric, due [^<]*<\/span><span class="money">−\$118\.00/);
  assert.doesNotMatch(o, /Water, due/);
  assert.match(o, /To spend<\/span><span class="money">\$632\.00/);
});

test('Money: short until payday, and a bill paid online keeps counting until the bank shows it', () => {
  const phone = billRec('b3', 'Phone', 65, addDays(D, 20));
  phone.data.payments = [{ due: addDays(D, -10), paidOn: addDays(D, -1), amount: 65 }];
  const rent = billRec('b4', 'Rent', 900, addDays(D, 1));
  reset({ bills: [phone, rent] });
  // $900 − $900 rent − $65 phone paid online yesterday, not at the bank yet = $65 short.
  assert.match(moneyS.moneyHtml(), /\$65<\/strong> short until/);
  st.bankSnap.accounts[0].tx = [tx('p', -65, 'VERIZON', D, { pending: true })];
  // The bank shows it pending: Lifehack's balance already has it off ($835), so it isn't taken off twice.
  assert.match(moneyS.moneyHtml(), /\$65<\/strong> short until/, 'not $130 short');
  // Paid by check: the check counts instead (it's on Not taken out yet), never the bill too.
  phone.data.payments[0].check = 'k9';
  st.bankSnap.accounts[0].tx = [];
  st.checks = [{ ...ck('k9', 'chk', 65) }];
  assert.match(moneyS.moneyHtml(), /\$65<\/strong> short until/, 'the check, not the bill as well');
});

test('Money: second tithe comes off the account the last move came out of; before any, it only shows', async () => {
  const p0 = addDays(P, -14);
  reset({ titheSetup: { since: addDays(D, -60), secondNow: 0, firstPaid: 0, counted: [] }, paychecks: { [P]: { payday: P, total: 1200 }, [p0]: { payday: p0, total: 1200 } } });
  st.titheMoves = { [p0]: { payday: p0, amount: 120, on: addDays(p0, 1), auto: true, tx: 'sav|x' } };
  await moneyS.section.act('spendOpen', { dataset: { id: 'main' } });
  let h = moneyS.moneyHtml();
  assert.match(h, /About \$900<\/strong>/, 'not taken off any account yet');
  assert.match(h, /Second tithe still to move: <span class="money">\$120\.00<\/span>\. Not taken off yet/);
  st.titheMoves[p0].txOut = { key: 'chk|y', acct: 'chk', amount: 120, day: addDays(p0, 1), pending: false };
  h = moneyS.moneyHtml();
  assert.match(h, /About \$780<\/strong>/);
  assert.match(h, /Second tithe still to move<\/span><span class="money">−\$120\.00/);
  // On its way: it has already left, so the balance has it off.
  st.bankSnap.accounts[0].tx = [tx('o', -120, 'TRANSFER TO SAVINGS', D, { pending: true })];
  assert.match(moneyS.moneyHtml(), /About \$780<\/strong>/, 'the pending move is off the balance, and not taken off again');
});

test('Money: no number on a helper\'s phone, or before the account is matched', () => {
  reset({ bills: [billRec('b1', 'Electric', 118, addDays(D, 2))] });
  st.helper = true;
  assert.doesNotMatch(moneyS.moneyHtml(), /to spend until|short until|Match this account/);
  st.helper = false; st.bankLinks = {};
  assert.match(moneyS.moneyHtml(), /Match this account on Balances to see what you can spend\./);
});

// Jen, Nov 30: she typed her second tithe as of the weekend, latest paycheck included, and the
// running number added that paycheck again once it was recorded. What she types is what she has.
test('second tithe: a paycheck or expense from before she started is already in what she typed', async () => {
  const tithes = await import('../public/js/core/tithes.js');
  const setup = { since: '2026-11-29', secondNow: 1067.25, firstPaid: 0, counted: [] };
  const paychecks = [{ payday: '2026-11-27', total: 800 }, { payday: '2026-12-11', total: 800 }];
  const expenses = [{ holyDayId: '2026-trumpets', date: '2026-10-05', amount: 40 }];
  const at = (today, pcs = paychecks) => tithes.titheSummary({ today, setup, paychecks: pcs, expenses }).balance;
  assert.equal(at('2026-11-30', paychecks.slice(0, 1)), 1067.25, 'the 11/27 paycheck recorded after setup adds nothing');
  assert.equal(at('2026-12-12'), 1147.25, 'the next paycheck adds its 10%');
  // With her accounts and second tithe cash known, it's what's really there, as before (version 0.19.0).
  assert.equal(tithes.titheSummary({ today: '2026-11-30', setup, paychecks, expenses, held: tithes.heldFor({ accounts: [{ label: 'Savings', balance: 1067.25 }], cash: [{ name: 'Feast', amount: 200 }] }) }).balance, 1267.25);
});
