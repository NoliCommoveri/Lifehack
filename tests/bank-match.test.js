// Bank matching, Dec 1 (Jen): balances are posted less pending everywhere, Lifehack keeps 30 days of
// charges (every pending one), a statement name matches by its words, and she can pick the charge
// that paid a bill: Pick it from your bank charges on the bill form, and Find it on Money.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const money = await import('../public/js/core/money.js');
const bank = await import('../public/js/core/bank.js');
const worker = await import('../worker/src/bank.js');
const { addDays } = await import('../public/js/core/dates.js');

const at = (d) => Date.parse(d + 'T17:00:00Z');
const tx = (id, amount, desc, day, x = {}) => ({ id, amount, desc, at: at(day), ...x });

test('a statement name matches by its words, in any order, spaces and dots aside', () => {
  assert.ok(bank.nameMatches('EPB CHATTANOOGA', 'EPB OF CHATT WEB PMT CHATTANOOGA TN'));
  assert.ok(bank.nameMatches('Duke Energy', 'DUKE-ENERGY PAYMENT 0042'));
  assert.ok(bank.nameMatches('DUKEENERGY', 'DUKE ENERGY PAYMENT'), 'one long word still matches the run of letters');
  assert.ok(!bank.nameMatches('DUKE ENERGY', 'DUKE REALTY'), 'every word has to be there');
  assert.ok(!bank.nameMatches('AT', 'AT&T BILL PAYMENT'), 'too short to trust');
  assert.ok(bank.nameMatches('AT&T', 'AT&T BILL PAYMENT'));
  assert.ok(!bank.nameMatches('', 'ANYTHING'));
});

test('the words to look for come from the charge she picked', () => {
  assert.equal(bank.statementGuess('POS DEBIT EPB OF CHATT 0423 CHATTANOOGA TN'), 'EPB OF CHATT');
  assert.ok(bank.nameMatches(bank.statementGuess('POS DEBIT EPB OF CHATT 0423 CHATTANOOGA TN'), 'POS DEBIT EPB OF CHATT 0519 CHATTANOOGA TN'), 'next month\'s charge matches');
});

test('the Worker asks for 30 days and keeps every pending charge, then the newest 150 posted', () => {
  assert.equal(worker.TX_DAYS, 30);
  const now = Date.now();
  const list = Array.from({ length: 200 }, (_, i) => ({ id: 't' + i, amount: '-1.00', description: 'X', posted: i % 40 === 0 ? 0 : Math.floor(now / 1000) - i * 600, transacted_at: Math.floor(now / 1000) - i * 600 }));
  const s = worker.shapeSnapshot({ accounts: [{ id: 'a', name: 'A', balance: '10', transactions: list }] }, now);
  const kept = s.accounts[0].tx;
  assert.equal(kept.filter((t) => t.pending).length, 5, 'every pending one, even old ones');
  assert.equal(kept.filter((t) => !t.pending).length, worker.TX_KEEP);
});

test('a balance is posted plus everything pending, money out and in, whatever the bank sends as available (Jen, Dec 13)', () => {
  const a = { id: 'wf', name: 'Checking', conn: 'c', org: '', balance: 1000, available: 1000, balanceDate: Date.now(), tx: [tx('p', -120, 'X', '2026-12-01', { pending: true }), tx('q', 50, 'REFUND', '2026-12-01', { pending: true })] };
  const v = bank.viewOf({ accounts: [a] }, { wf: { to: 'bank' } });
  assert.equal(v.banks[0].balance, 930);
  assert.equal(v.banks[0].posted, 1000);
  assert.equal(v.banks[0].pendingAmt, 70);
});

test('her bank charges to pick from: money out of bank accounts, newest first, not ones already used', () => {
  const snap = { accounts: [
    { id: 'chk', name: 'Checking', balance: 900, tx: [tx('a', -60, 'EPB WEB PMT', '2026-11-25'), tx('b', -12, 'KROGER', '2026-11-29'), tx('c', 800, 'DIRECT DEP', '2026-11-28'), tx('old', -9, 'X', '2026-10-01')] },
    { id: 'dc', name: 'Discover card', balance: -300, tx: [tx('d', -40, 'PUBLIX', '2026-11-29')] },
  ] };
  const got = bank.chargesOut(snap, { dc: { to: 'card' } }, { tz: 'America/New_York', from: '2026-11-01', to: '2026-12-01', skip: new Set(['chk|b']) });
  assert.deepEqual(got.map((c) => [c.key, c.amount, c.day]), [['chk|a', 60, '2026-11-25']]);
  assert.equal(got[0].name, 'EPB');
});

test('Find it keeps the charge on the payment and gives the bill its statement name once', () => {
  const rec = { ...money.cleanBill({ ...money.emptyBill('2026-12-10'), name: 'Electric', amount: '118', nextDue: '2026-12-10' }).record, payments: [{ due: '2026-11-10', paidOn: '2026-11-28', amount: 118 }] };
  const t = { key: 'chk|a', acct: 'chk', amount: -118.4, day: '2026-11-29' };
  const after = money.matchPayment(rec, { due: '2026-11-10', paidOn: '2026-11-28' }, t, 'EPB WEB PMT');
  assert.deepEqual(after.payments[0].tx, { key: 'chk|a', acct: 'chk', amount: -118.4, day: '2026-11-29' });
  assert.equal(after.statementName, 'EPB WEB PMT');
  assert.equal(money.matchPayment({ ...rec, statementName: 'EPB' }, { due: '2026-11-10', paidOn: '2026-11-28' }, t, 'OTHER').statementName, 'EPB', 'a name she typed is kept');
  assert.equal(money.matchPayment(after, { due: '2026-11-10', paidOn: '2026-11-28' }, { ...t, key: 'chk|z' }), after, 'already matched: left alone');
});

// ---------- on the Money screen, with the real section files ----------
import { FakeDexie } from './fake-dexie.js';
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} }, querySelector: () => null };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const moneyS = await import('../public/js/screens/money.js');
const placesS = await import('../public/js/screens/places.js');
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
const PAY = { frequency: 'biweekly', lastPaid: addDays(D, -3), weekend: 'before', days: [1, 15], day: 1, deposits: [] };
const A = (id, name, balance, list = []) => ({ id, name, conn: 'c', org: '', currency: 'USD', balance, available: null, balanceDate: Date.now(), tx: list });
const billRec = (id, name, amount, due, x = {}) => ({ id, table: 'bills', data: money.cleanBill({ ...money.emptyBill(due), name, amount: String(amount), nextDue: due, ...x }).record });
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'money', helper: false, editing: false, firstRun: false, synced: true, bankAt: Date.now(), settings: { pay: PAY }, bills: [], cards: [], cash: [], cashMoves: [], checks: [], paychecks: {},
    titheSetup: null, titheMoves: {}, titheExp: [], plans: {}, titheFirst: [], tcalc: {}, contacts: [],
    bankState: { connected: true, ready: true, status: 'ok' }, bankSnap: { v: 1, fetchedAt: Date.now(), errors: [], accounts: [A('chk', 'Chime Checking ••1234', 900)] },
    bankLinks: { chk: { acct: 'chk', to: 'dep:main' } }, ...patch,
  });
}

test('Money: a bill paid online the bank doesn\'t show yet has Find it; picking the charge stops the short', async () => {
  const elec = billRec('b1', 'Electric', 118, addDays(D, 25));
  elec.data.payments = [{ due: addDays(D, -5), paidOn: addDays(D, -2), amount: 118 }];
  reset({ bills: [elec] });
  // The bank took $118.40 (a little different) under a name Lifehack doesn't know.
  st.bankSnap.accounts[0].tx = [tx('e', -118.4, 'POS DEBIT EPB OF CHATT 0423 CHATTANOOGA TN', addDays(D, -2)), tx('k', -12, 'KROGER', addDays(D, -1))];
  assert.match(moneyS.moneyHtml(), /All paid<\/strong> until [^<]* · about \$782 to spend/, '$900 less Electric again: the $118 is counted twice');
  await moneyS.section.act('paidFold', { dataset: { id: 'main' } });
  await moneyS.section.act('spendOpen', { dataset: { id: 'main' } });
  let h = moneyS.moneyHtml();
  assert.match(h, /Electric, paid online, not at the bank yet<button class="link small" data-act="txFind" data-id="b1"/);
  await moneyS.section.act('txFind', { dataset: { id: 'b1', due: addDays(D, -5), on: addDays(D, -2) } });
  assert.equal(st.screen, 'txPick');
  const p = moneyS.txPickHtml();
  assert.match(p, /Tap the charge that paid Electric/);
  assert.match(p, /POS DEBIT EPB OF CHATT 0423 CHATTANOOGA TN/, 'her bank\'s own words');
  assert.match(p, /Lifehack sees the last 30 days/);
  await moneyS.section.act('tpickUse', { dataset: { k: 'chk|e' } });
  assert.equal(st.screen, 'money');
  assert.equal(elec.data.payments[0].tx.key, 'chk|e');
  assert.equal(elec.data.statementName, 'EPB OF CHATT');
  h = moneyS.moneyHtml();
  assert.doesNotMatch(h, /not at the bank yet/);
  assert.match(h, /About \$900<\/strong> to spend/, 'the $118.40 is already out of the $900: not taken off again');
});

test('the bill form: Pick it from your bank charges fills in the statement name', async () => {
  reset();
  st.bankSnap.accounts[0].tx = [tx('w', -40, 'CITY OF CHATT WATER 88812', addDays(D, -3))];
  await moneyS.section.act('billNew', { dataset: {} });
  st.bdraft.name = 'Water';
  assert.match(moneyS.billEditHtml(), /data-act="stmtPick" data-f="b"[^>]*>Pick it from your bank charges/);
  await moneyS.section.act('stmtPick', { dataset: { f: 'b' } });
  assert.match(moneyS.txPickHtml(), /Tap the charge that paid Water\. Lifehack looks for its words/);
  await moneyS.section.act('tpickUse', { dataset: { k: 'chk|w' } });
  assert.equal(st.screen, 'billEdit');
  assert.equal(st.bdraft.statementName, 'CITY OF CHATT WATER');
  st.helper = true;
  assert.doesNotMatch(moneyS.billEditHtml(), /Pick it from your bank charges/, 'not on a helper\'s phone');
});

test('My money places: the big number is after checks, with posted, after pending and after checks under it (Jen, Dec 1)', async () => {
  reset();
  st.bankSnap.accounts[0].tx = [tx('p', -100, 'KROGER', D, { pending: true })];
  st.placeId = 'chk';
  const h = placesS.placeBankHtml();
  assert.match(h, /In it now[\s\S]*\$800\.00<\/div>/);
  assert.match(h, /Currently posted: \$900\.00<\/div><div class="muted small">After pending: \$800\.00/);
  assert.doesNotMatch(h, /After checks/);
  st.checks = [{ id: 'k1', data: { acct: 'chk', amount: 150, to: 'Church', checkNo: '1042', written: D, note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: null } }];
  const h2 = placesS.placeBankHtml();
  assert.match(h2, /To spend[\s\S]*\$650\.00<\/div>[\s\S]*Currently posted: \$900\.00[\s\S]*After pending: \$800\.00[\s\S]*After checks: \$650\.00/);
  st.checks = [];
});

// ---------- card payments (Jen, Dec 1): Mark paid asks how much; payments she didn't mark are logged ----------
test('a card payment on its own account: payments count, refunds and rewards don\'t', () => {
  for (const d of ['PAYMENT - THANK YOU', 'AUTOPAY PAYMENT', 'ONLINE PYMT', 'INTERNET PAYMENT THANK YOU', 'MOBILE PMT']) assert.ok(bank.isCardPayment(d), d);
  for (const d of ['AMAZON REFUND', 'RETURN KOHLS', 'CASH BACK REWARD', 'STATEMENT CREDIT', 'PAYMENT REVERSAL']) assert.ok(!bank.isCardPayment(d), d);
});

const card = (x = {}) => ({ kind: 'card', name: 'Discover', dueDay: 2, minPayment: 35, nextDue: '2026-12-02', payments: [], ...x });
const RULE = (c) => ({ freq: 'monthly', byMonthDay: c.dueDay, anchor: c.nextDue });
const row = (day, amount, x = {}) => ({ day, amount, tx: { key: 'dc|' + day + amount, acct: 'dc', amount, day, ...x } });

test('a payment she didn\'t mark is logged from the bank, with its amount, and moves the due date once', () => {
  const c = card();
  const a = money.logCardPayment(c, RULE(c), row('2026-11-28', 250));
  assert.equal(a.nextDue, '2027-01-02');
  assert.deepEqual(a.payments[0], { id: 'tx:dc|2026-11-28250', due: '2026-12-02', paidOn: '2026-11-28', amount: 250, tx: { key: 'dc|2026-11-28250', acct: 'dc', amount: 250, day: '2026-11-28' }, auto: true });
  assert.equal(money.logCardPayment(a, RULE(a), row('2026-11-28', 250)), null, 'the same row once');
  // More before that due date: kept toward the same bill, the due date stays.
  const b = money.logCardPayment(a, RULE(a), row('2026-12-01', 100));
  assert.equal(b.nextDue, '2027-01-02');
  assert.equal(b.payments.length, 2);
  assert.deepEqual([b.payments[1].due, b.payments[1].amount], ['2026-12-02', 100]);
  // After it: the next bill.
  const n = money.logCardPayment(b, RULE(b), row('2026-12-12', 60));
  assert.deepEqual([n.payments[2].due, n.nextDue], ['2027-01-02', '2027-02-02']);
});

test('a payment she marked is matched to the bank\'s row, never logged twice; a pending one becomes posted', () => {
  const c = card({ nextDue: '2027-01-02', payments: [{ due: '2026-12-02', paidOn: '2026-11-27', amount: 200 }] });
  const a = money.logCardPayment(c, RULE(c), row('2026-11-30', 200));
  assert.equal(a.payments.length, 1);
  assert.equal(a.payments[0].tx.key, 'dc|2026-11-30200');
  assert.equal(a.payments[0].amount, 200, 'her amount');
  assert.equal(a.nextDue, '2027-01-02');
  const p = money.logCardPayment(card(), RULE(card()), row('2026-11-29', 180, { pending: true }));
  const posted = money.logCardPayment(p, RULE(p), { day: '2026-11-30', amount: 180, tx: { key: 'dc|new', acct: 'dc', amount: 180, day: '2026-11-30' } });
  assert.equal(posted.payments.length, 1);
  assert.deepEqual(posted.payments[0].tx, { key: 'dc|new', acct: 'dc', amount: 180, day: '2026-11-30' });
  assert.equal(money.logCardPayment(c, RULE(c), row('2026-11-01', 90)), null, 'older than her latest payment: an earlier one');
});

test('Money: a card\'s Mark paid asks how much, with Minimum, What you planned and All you owe', async () => {
  const dc = { id: 'c1', table: 'accounts', data: { ...card(), nextDue: addDays(D, 2), plannedPayment: 150 } };
  reset({ cards: [dc] });
  st.bankSnap.accounts.push(A('dc', 'Discover ••4417', -1210.4));
  st.bankLinks.dc = { acct: 'dc', to: 'card:c1' };
  await moneyS.section.act('billPaid', { dataset: { id: 'c1' } });
  assert.equal(st.bpay.pad, '', 'nothing filled in');
  let h = moneyS.billPayHtml();
  assert.match(h, /How much did you pay\?/);
  assert.match(h, /data-act="bpAmt" data-v="35"[^>]*>Minimum \$35\.00/);
  assert.match(h, /data-act="bpAmt" data-v="150"[^>]*>What you planned \$150\.00/);
  assert.match(h, /data-act="bpAmt" data-v="1210\.4"[^>]*>All you owe \$1,210\.40/);
  assert.match(h, /data-act="bpSave" disabled>/);
  await moneyS.section.act('bpAmt', { dataset: { v: '1210.4' } });
  h = moneyS.billPayHtml();
  assert.match(h, /\$1,210\.40<\/div>/);
  assert.match(h, /data-act="bpSave" >Save/);
  await moneyS.section.act('bpSave', { dataset: {} });
  assert.equal(dc.data.payments[0].amount, 1210.4);
});

test('after a bank check, a card payment she didn\'t mark is logged and shows "from your bank"', async () => {
  const dc = { id: 'c1', table: 'accounts', data: { ...card(), nextDue: addDays(D, 2) } };
  reset({ cards: [dc] });
  st.bankSnap.accounts.push(A('dc', 'Discover ••4417', -900, [tx('p', 310, 'INTERNET PAYMENT THANK YOU', addDays(D, -1)), tx('r', 20, 'AMAZON REFUND', D)]));
  st.bankLinks.dc = { acct: 'dc', to: 'card:c1' };
  await moneyS.autoCardPayments();
  assert.equal(dc.data.payments.length, 1);
  assert.equal(dc.data.payments[0].amount, 310);
  assert.ok(dc.data.nextDue > addDays(D, 2), 'on to the next due date');
  assert.equal(dc.data.payments[0].auto, true);
  st.paidOpen = { main: true };
  assert.match(moneyS.moneyHtml(), /\$310\.00 from your bank/);
  st.helper = true; dc.data.payments = [];
  await moneyS.autoCardPayments();
  assert.equal(dc.data.payments.length, 0, 'never on a helper\'s phone');
});

test('Money: a card with no live balance and nothing owed: Owed nothing moves it to its next due date (Jen, Dec 15)', async () => {
  const kc = { id: 'c2', table: 'accounts', data: { ...card(), name: "Kohl's", nextDue: addDays(D, 2) } };
  reset({ cards: [kc] });
  const due = kc.data.nextDue;
  assert.match(moneyS.moneyHtml(), /Kohl/, 'due: no bank link says she owes nothing');
  await moneyS.section.act('billPaid', { dataset: { id: 'c2' } });
  let h = moneyS.billPayHtml();
  assert.match(h, /data-act="bpAmt" data-v="0" aria-pressed="false">Owed nothing</);
  assert.match(h, /How did you pay\?/);
  await moneyS.section.act('bpPad', { dataset: { k: '0' } });
  h = moneyS.billPayHtml();
  assert.match(h, /data-act="bpAmt" data-v="0" aria-pressed="true">Owed nothing</);
  assert.match(h, /Nothing owed this time\. It moves to its next due date, /);
  assert.doesNotMatch(h, /How did you pay\?|Paid on/);
  assert.match(h, /data-act="bpSave" >Save/, '$0 is accepted');
  await moneyS.section.act('bpSave', { dataset: {} });
  assert.equal(kc.data.nextDue, money.skipDue({ nextDue: due }, { freq: 'monthly', byMonthDay: kc.data.dueDay, anchor: due }).nextDue);
  assert.ok(kc.data.nextDue > due);
  assert.deepEqual(kc.data.payments || [], [], 'no $0 payment kept');
  assert.equal(st.screen, 'money');
});

test('a card payment stays off "to spend" until her checking shows it, and is never logged twice (Jen, Dec 22)', async () => {
  const dc = { id: 'c1', table: 'accounts', data: { ...card(), nextDue: addDays(D, 2) } };
  reset({ cards: [dc] });
  const linked = Object.entries(st.bankLinks).find(([, l]) => l.to?.startsWith('dep:'));
  const dep = linked[1].to.slice(4), chk = st.bankSnap.accounts.find((a) => a.id === linked[0]);
  chk.tx = [];
  st.bankSnap.accounts.push(A('dc', 'Discover ••4417', -900, [tx('p', 310, 'INTERNET PAYMENT THANK YOU', addDays(D, -1))]));
  st.bankLinks.dc = { acct: 'dc', to: 'card:c1' };
  await moneyS.autoCardPayments();
  const pay = () => [{ id: 'c1', name: 'Discover', card: true, record: dc.data, payments: dc.data.payments, nextDue: dc.data.nextDue }];
  const off = () => balS.spendFor({ d: { id: dep }, rows: [] }, pay()).lines.filter((l) => l.online).map((l) => l.amount);
  assert.deepEqual(off(), [-310], 'Discover shows it, checking doesn\'t yet');
  chk.tx = [tx('out', -310, 'DISCOVER E-PAYMENT', D)];
  assert.deepEqual(off(), [], 'checking shows it');
  // Find it on a payment that has the card's row: the checking charge is kept beside it.
  const out = { key: chk.id + '|out', acct: chk.id, amount: -310, day: D }, p0 = dc.data.payments[0];
  const m = money.matchPayment(dc.data, { due: p0.due, paidOn: p0.paidOn }, out, 'DISCOVER', 'dc');
  assert.deepEqual([m.payments[0].tx.acct, m.payments[0].out.key], ['dc', out.key]);
  assert.equal(money.paymentCharges([{ data: m }]).length, 2, 'both charges are used');
  // Matched to checking first; the card's row comes later: the same payment, not a second one.
  const first = { ...card({ nextDue: '2027-01-02' }), payments: [{ due: '2026-12-02', paidOn: '2026-12-01', amount: 200, tx: { key: 'chk|z', acct: 'chk', amount: -200, day: '2026-12-01' } }] };
  const later = money.logCardPayment(first, RULE(first), row('2026-12-03', 200));
  assert.equal(later.payments.length, 1);
  assert.deepEqual([later.payments[0].tx.acct, later.payments[0].out.acct, later.nextDue], ['dc', 'chk', '2027-01-02']);
  // Paid by a check: off once, as the outstanding check.
  dc.data.payments = [{ due: p0.due, paidOn: p0.paidOn, amount: 310, check: 'k9' }, { ...p0 }];
  chk.tx = [];
  assert.deepEqual(off(), []);
});

test('a card shows her name for it, its bank and its last 4 numbers (Jen, Dec 22)', () => {
  const n = (name, last4, bankName, org = '') => bank.cardName({ name, last4 }, bankName ? { name: bankName, org } : null);
  assert.equal(n('Visa card', '7721', 'Citi ••7721'), 'Visa card · Citi ••7721');
  assert.equal(n('Visa card', '', 'Double Cash (7721)', 'Citi'), 'Visa card · Citi Double Cash ••7721');
  assert.equal(n('Discover card', '4417', 'Discover ••4417'), 'Discover card ••4417');
  assert.equal(n('Discover card', '4417', 'Discover It (4417)', 'Discover'), 'Discover It ••4417');
  assert.equal(n("Kohl's card", '2210', 'Kohl’s ••2210'), "Kohl's card ••2210");
  assert.equal(n('Visa card', '7721'), 'Visa card ••7721', 'not connected to a bank');
});
