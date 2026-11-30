// Money session 6a (docs/PAYDAY-PLAN.md): her paycheck filled in from her bank, one rule for what
// counts as pay, each deposit used once, the Tithes calculator saving her pay from her deposits
// (never the tithe box × 10), and second tithe asked about once when it doesn't match (Jen, Nov 30).
// Drawn with the real section files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

const bank = await import('../public/js/core/bank.js');
const { addDays } = await import('../public/js/core/dates.js');
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
const boxes = {}; // what she typed in a box, by id
globalThis.document ||= { getElementById: (id) => (id in boxes ? { value: boxes[id] } : fakeRoot), activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const moneyS = await import('../public/js/screens/money.js');
const tithesS = await import('../public/js/screens/tithes.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
globalThis.window ||= { scrollTo() {} };
test.after(() => clearTimeout(st.undoT));

const TZ = 'America/New_York';
const at = (d) => Date.parse(d + 'T17:00:00Z');
const tx = (id, amount, desc, day, x = {}) => ({ id, amount, desc, at: at(day), ...x });
const A = (id, name, balance, list = []) => ({ id, name, conn: 'c', org: '', currency: 'USD', balance, available: null, balanceDate: Date.now(), tx: list });

const D = today();
const P = addDays(D, -1); // payday was yesterday (Friday); the set amount came 2 days before it
const WED = addDays(P, -2);
// Her real payday: a set amount into one account 2 days before payday, the rest into the other on payday.
const PAY = { frequency: 'biweekly', lastPaid: P, weekend: 'before', days: [1, 15], day: 1, deposits: [{ id: 'a', name: 'Chime', before: 2, fixed: 250 }, { id: 'b', name: 'Wells Fargo', before: 0, fixed: null }] };
const act = (section, name, data = {}) => section.section.act(name, { dataset: data });
function reset(accounts, more = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(boxes)) delete boxes[k];
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'money', helper: false, editing: false, firstRun: false, synced: true, bankAt: Date.now(), settings: { pay: PAY }, bills: [], cards: [], checks: [],
    cash: [{ id: 'env1', data: { name: 'Second tithe cash', amount: 200, tithe: true } }], cashMoves: [],
    paychecks: {}, titheSetup: { since: addDays(D, -60), secondNow: 310, firstPaid: 0, counted: [] }, titheMoves: {}, titheExp: [], plans: {}, titheFirst: [], tcalc: {},
    bankState: { connected: true, ready: true, status: 'ok' }, bankSnap: { v: 1, fetchedAt: Date.now(), errors: [], accounts },
    bankLinks: { chk: { acct: 'chk', to: 'dep:a' }, wf: { acct: 'wf', to: 'dep:b' }, sav: { acct: 'sav', to: 'tithe', since: addDays(D, -30) } },
    ...more,
  });
}
const PAYDAY = () => [A('chk', 'Chime Checking', 600, [tx('d0', 250, 'ACME PAYROLL DIR DEP', WED), tx('x1', 250, 'Transfer from Savings', WED)]), A('wf', 'Wells Fargo', 1500, [tx('d1', 974.8, 'ACME PAYROLL', P)])];

test('a deposited check counts as pay; a transferred ACH never does, even when the bank calls it a direct deposit', () => {
  for (const d of ['ACME CORP PAYROLL PPD ID: 1234567', 'DIRECT DEPOSIT ACME', 'ACH DEPOSIT ACME CORP PAYROLL', 'MOBILE DEPOSIT', 'Mobile Check Deposit', 'REMOTE DEPOSIT', 'ATM CHECK DEPOSIT', 'CHECK DEPOSIT #1234']) assert.ok(bank.isPaycheckIn(d), d);
  for (const d of ['ACH TRANSFER FROM ALLY', 'ACH CREDIT ALLY BANK P2P', 'ALLY BANK TRANSFER PPD ID: 123', 'ACH IN ALLY BANK TRNSFR', 'EXTERNAL TRANSFER ALLY BANK', 'DIRECT DEP ALLY BANK TRANSFER', 'CHIME DIRECT DEPOSIT TRANSFER', 'ONLINE XFER FROM SAVINGS', 'ZELLE FROM JEN', 'VENMO CASHOUT']) assert.ok(!bank.isPaycheckIn(d), d);
  // In the calculator: her paycheck and a check she deposited are listed; a transferred ACH of any wording isn't.
  const snap = { accounts: [A('chk', 'Chime Checking', 900, [tx('d0', 250, 'ACME PAYROLL', WED), tx('c1', 60, 'MOBILE DEPOSIT', WED), tx('x1', 250, 'DIRECT DEP ALLY BANK TRANSFER', WED), tx('x2', 100, 'ACH TRANSFER FROM ALLY', WED)])] };
  assert.deepEqual(bank.paydayEvents(snap, { chk: { to: 'dep:a' } }, [{ id: 'a', name: 'Chime', day: WED }], { tz: TZ, today: D }).map((e) => [e.desc, e.amount]), [['Direct deposit', 250], ['Check deposit', 60]]);
  // And It came never offers the transfer for her set $250.
  assert.equal(bank.depositHints({ accounts: [A('chk', 'Chime Checking', 900, [tx('x1', 250, 'DIRECT DEP ALLY BANK TRANSFER', WED)])] }, { chk: { to: 'dep:a' } }, [{ payday: P, day: WED, deposit: PAY.deposits[0] }], { tz: TZ, today: D })[P + '|a'], undefined);
});

test('one rule for pay: a transfer of the same amount is never her paycheck', () => {
  const snap = { accounts: [A('chk', 'Chime Checking', 600, [tx('x1', 250, 'Transfer from Savings', WED)])] };
  const toMark = [{ payday: P, day: WED, deposit: PAY.deposits[0] }];
  assert.deepEqual(bank.depositHints(snap, { chk: { to: 'dep:a' } }, toMark, { tz: TZ, today: D }), {});
  // A same-every-time amount still has to be within $1.
  const off = { accounts: [A('chk', 'Chime Checking', 600, [tx('d0', 260, 'ACME PAYROLL', WED)])] };
  assert.deepEqual(bank.depositHints(off, { chk: { to: 'dep:a' } }, toMark, { tz: TZ, today: D }), {});
  // The calculator leaves out what she set aside.
  const both = { accounts: [A('chk', 'Chime Checking', 600, [tx('d0', 250, 'ACME PAYROLL', WED), tx('c1', 40, 'MOBILE DEPOSIT', WED)])] };
  const ev = (skip) => bank.paydayEvents(both, { chk: { to: 'dep:a' } }, [{ id: 'a', name: 'Chime', day: WED }], { tz: TZ, today: D, skip }).map((e) => e.amount);
  assert.deepEqual(ev(), [250, 40]);
  assert.deepEqual(ev(new Set(['chk|c1'])), [250]);
});

test("It came, filled in from her bank: That's right saves the bank's amount and day, once", async () => {
  reset(PAYDAY());
  const h = moneyS.depositPromptsHtml();
  assert.match(h, /Chime: \$250\.00 came in [^<]+\./);
  assert.match(h, /Wells Fargo: \$974\.80 came in [^<]+\./);
  for (const b of ["That's right", 'Change it', 'Not my paycheck', 'Not now']) assert.ok(h.includes(`>${b}</button>`), b);
  await act(moneyS, 'depRight', { p: P, d: 'a', amt: '250', day: WED, k: 'chk|d0' });
  assert.deepEqual(st.paychecks[P].deposits.a, { amount: 250, on: WED, tx: 'chk|d0' });
  assert.equal(st.paychecks[P].total, undefined, 'still waiting on Wells Fargo');
  assert.ok(moneyS.payKeysUsed().has('chk|d0'));
  const h2 = moneyS.depositPromptsHtml();
  assert.doesNotMatch(h2, /Chime: /, 'not asked again');
  await act(moneyS, 'depRight', { p: P, d: 'b', amt: '974.8', day: P, k: 'wf|d1' });
  assert.equal(st.paychecks[P].total, 1224.8, 'her pay is her two deposits');
  assert.equal(moneyS.depositPromptsHtml(), '');
});

test('Not my paycheck sets a deposit aside for good; Not now puts the card away until tomorrow', async () => {
  reset(PAYDAY());
  await act(moneyS, 'depNotPay', { k: 'wf|d1' });
  assert.deepEqual(st.settings.notPay, ['wf|d1']);
  const h = moneyS.depositPromptsHtml();
  assert.doesNotMatch(h, /\$974\.80/);
  assert.match(h, /Wells Fargo: how much came in/, 'back to waiting');
  await act(moneyS, 'depLater', { p: P, d: 'b' });
  assert.doesNotMatch(moneyS.depositPromptsHtml(), /Wells Fargo: /);
  st.settings.payLater = { [P + '|b']: addDays(D, -1) }; // put away yesterday: it's back today
  assert.match(moneyS.depositPromptsHtml(), /Wells Fargo: /);
  // Once she's sent first tithe for that payday, it doesn't come back.
  st.titheFirst = [{ id: 'f1', data: { payday: P, amount: 122.48, date: D } }];
  assert.equal(moneyS.depositPromptsHtml(), '');
});

test('Came on: the day she picks, never after today; a saved paycheck can be changed or removed', async () => {
  reset([]);
  await moneyS.savePaycheck(P, 'a', 250, { on: addDays(D, 5) });
  assert.equal(st.paychecks[P].deposits.a.on, D, 'a day after today is today');
  await moneyS.savePaycheck(P, 'b', 900, { on: addDays(D, -1) });
  assert.equal(st.paychecks[P].total, 1150);
  st.pcSaved = P;
  const h = moneyS.paycheckSavedHtml();
  assert.match(h, /data-act="pcSavedChange"[^>]*data-d="b"/);
  assert.match(h, /Remove this paycheck/);
  assert.match(h, /Changing your paycheck never changes what you sent/);
  await act(moneyS, 'pcRemove');
  assert.equal(st.paychecks[P], undefined);
  assert.match(moneyS.depositPromptsHtml(), /Chime/, 'its It came cards are back');
});

test('the Tithes calculator adds up both deposits, and Sent saves her pay from them, not the box × 10', async () => {
  reset(PAYDAY(), { screen: 'tithes' });
  const h = tithesS.tithesHtml();
  assert.match(h, /\+\$250\.00/);
  assert.match(h, /\+\$974\.80/);
  assert.doesNotMatch(h, /Transfer from Savings/);
  assert.match(h, /Take-home<\/span><span class="money">\$1,224\.80/);
  assert.match(h, /id="tcDue"[^>]*value="122\.48"/);
  // She had $50 cash in hand too, so she types $127.48. Her pay stays her deposits.
  st.tcalc = { [P]: '127.48' };
  await act(tithesS, 'tcFirstSent', { p: P });
  assert.equal(st.titheFirst[0].data.amount, 127.48);
  assert.equal(st.paychecks[P].total, 1224.8);
  assert.deepEqual(st.paychecks[P].deposits.b, { amount: 974.8, on: P, tx: 'wf|d1', fromBank: true });
  // Those deposits aren't offered for another payday.
  assert.ok(moneyS.payKeysUsed().has('chk|d0') && moneyS.payKeysUsed().has('wf|d1'));
});

test('second tithe within $1 is marked by itself, with what landed', async () => {
  reset([...PAYDAY(), A('sav', 'Truist Savings', 730, [tx('in1', 122, 'Transfer from Wells Fargo', D)])], { screen: 'tithes' });
  tithesS.tithesHtml();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.titheMoves[P].amount, 122);
  assert.equal(st.titheMoves[P].tx, 'sav|in1');
  assert.doesNotMatch(tithesS.tithesHtml(), /id="tcAsk"/);
});

test('less than the tithe due: asked once to add the difference to her second tithe cash; done means done', async () => {
  reset([...PAYDAY(), A('sav', 'Truist Savings', 730, [tx('in1', 100, 'Transfer from Wells Fargo', D)])], { screen: 'tithes' });
  const h = tithesS.tithesHtml();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(st.titheMoves[P], undefined, 'not marked by itself');
  assert.match(h, /That's \$22\.48 less than the tithe due, \$122\.48\. Did you want to add to your second tithe cash\?/);
  assert.match(h, /id="tcAdd"[^>]*value="22\.48"/);
  assert.doesNotMatch(h, /var\(--amber\)/, 'no warning');
  boxes.tcAdd = '20';
  await act(tithesS, 'tcAddCash', { p: P });
  const m = st.titheMoves[P];
  assert.equal(m.amount, 100, 'what landed, not the calculator number');
  assert.equal(m.added, 20);
  const line = st.cashMoves.find((x) => x.id === m.addedMove);
  assert.equal(line.data.amount, 20);
  assert.equal(line.data.env, 'env1');
  const after = tithesS.tithesHtml();
  assert.doesNotMatch(after, /id="tcAsk"/, 'never asked about that payday again');
  assert.match(after, /\$20\.00 added to Second tithe cash/);
  // Undo takes the cash back out, and the question comes back.
  await act(tithesS, 'tcSecondUndo', { p: P });
  assert.equal(st.cashMoves.some((x) => x.id === m.addedMove), false);
  assert.match(tithesS.tithesHtml(), /id="tcAsk"/);
});

test("No, it's fine (or That's fine when more came) closes it with what landed; Not this time when nothing came", async () => {
  reset([...PAYDAY(), A('sav', 'Truist Savings', 730, [tx('in1', 150, 'Transfer from Wells Fargo', D)])], { screen: 'tithes' });
  const h = tithesS.tithesHtml();
  assert.match(h, /That's \$27\.52 more than the tithe due, \$122\.48\./);
  assert.doesNotMatch(h, /id="tcAdd"/);
  await act(tithesS, 'tcFine', { p: P });
  assert.equal(st.titheMoves[P].amount, 150);
  assert.equal(st.titheMoves[P].added, undefined);
  assert.doesNotMatch(tithesS.tithesHtml(), /id="tcAsk"/);
  reset(PAYDAY(), { screen: 'tithes' });
  assert.match(tithesS.tithesHtml(), /data-act="tcSkip"[^>]*>Not this time/);
  await act(tithesS, 'tcSkip', { p: P });
  assert.equal(st.titheMoves[P].skipped, true);
  assert.match(tithesS.tithesHtml(), /Not this time<\/span>/);
});
