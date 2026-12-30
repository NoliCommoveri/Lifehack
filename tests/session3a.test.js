// Money session 3a (docs/MONEY-PROFILE-PLAN.md): Mark paid and First tithe Sent "by check",
// cards matched to the bank by their last 4 numbers, one page per card, the credit limit on the
// card, and the payoff calculator starting from what she really owes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const money = await import('../public/js/core/money.js');
const checks = await import('../public/js/core/checks.js');
const bank = await import('../public/js/core/bank.js');

const T = '2026-12-01';
const elec = () => money.cleanBill({ ...money.emptyBill('2026-12-07'), name: 'Electric', amount: '118', nextDue: '2026-12-07' }).record;
const rule = (b) => b.rule;

test('a payment by check keeps its check, and saving the bill again keeps it', () => {
  const paid = money.markPaid(elec(), rule(elec()), T, 118, { check: 'ck1' });
  assert.deepEqual(paid.payments, [{ id: 'due:2026-12-07', due: '2026-12-07', paidOn: T, amount: 118, check: 'ck1' }]);
  assert.equal(paid.nextDue, '2027-01-07');
  const again = money.cleanBill({ ...paid, amount: String(paid.amount) }).record;
  assert.equal(again.payments[0].check, 'ck1', 'the bill form keeps which check paid it');
  // An online payment keeps nothing about a check.
  assert.deepEqual(money.markPaid(elec(), rule(elec()), T, 118).payments[0], { id: 'due:2026-12-07', due: '2026-12-07', paidOn: T, amount: 118 });
});

test('cancelling the check puts the bill back to Due (Jen, Nov 29)', () => {
  const paid = money.markPaid(elec(), rule(elec()), T, 118, { check: 'ck1' });
  const back = money.unpay(paid, 'ck1');
  assert.equal(back.nextDue, '2026-12-07');
  assert.deepEqual(back.payments, []);
  assert.equal(money.unpay(paid, 'other'), null, 'a check that paid nothing here changes nothing');
  // Paid again since (online): the check's payment comes off, the later due date stays.
  const twice = money.markPaid(paid, rule(paid), '2027-01-05', 120);
  const off = money.unpay(twice, 'ck1');
  assert.equal(off.nextDue, twice.nextDue);
  assert.deepEqual(off.payments.map((p) => p.due), ['2027-01-07']);
});

test('a check from Mark paid remembers the bill, and may wait for its account', () => {
  assert.match(checks.cleanCheck({ amount: '118' }, T).error, /account/);
  const { data } = checks.cleanCheck({ amount: '118', to: 'Electric', checkNo: '1042', from: { bill: 'b1' } }, T, { noAcct: true });
  assert.equal(data.acct, '');
  assert.deepEqual(data.from, { bill: 'b1' });
  assert.deepEqual(checks.cleanCheck({ acct: 'a', amount: '5', from: { firstTithe: 't1', junk: 1 } }, T).data.from, { firstTithe: 't1' });
  assert.equal(checks.cleanCheck({ acct: 'a', amount: '5', from: { nope: 1 } }, T).data.from, null);
  // A check with no account shows with "Checks with no account" on her phone.
  assert.equal(checks.lostChecks([{ id: 'c', data }], ['a']).length, 1);
});

const acct = (id, name, balance, x = {}) => ({ id, name, org: x.org || '', balance, tx: [], ...x });
const card = (id, name, last4, x = {}) => ({ id, table: 'accounts', data: money.cleanCard({ ...money.emptyCard(T), name, last4, apr: '24.99', minPayment: '35', dueDay: 2, ...x }, T).record });

test('cards match the bank by their last 4 numbers, with no question', () => {
  const snap = { accounts: [acct('dc', 'Discover It ••4417', -1210.4), acct('ch', 'Chime Checking 0932', 145), acct('co', 'Capital One Quicksilver (0932)', -480)] };
  const cards = [card('k1', 'Discover', '4417'), card('k2', 'Capital One', '0932'), card('k3', 'Visa', '')];
  assert.deepEqual(bank.cardMatches(snap, {}, cards), [{ acct: 'dc', card: 'k1' }, { acct: 'co', card: 'k2' }], 'a bank account ending 0932 is never matched to a card');
  // "Another card" counts as not matched yet: she may have added that card since.
  assert.equal(bank.cardMatches(snap, { dc: { to: 'card' } }, cards).length, 2);
  // Already matched, or her card is matched to another bank card: left alone.
  assert.deepEqual(bank.cardMatches(snap, { dc: { to: 'card:k3' } }, cards), [{ acct: 'co', card: 'k2' }]);
  assert.deepEqual(bank.cardMatches(snap, { zz: { to: 'card:k1' } }, cards), [{ acct: 'co', card: 'k2' }]);
  // She said "Not one of my cards", or unmatched it: never matched by itself again.
  assert.deepEqual(bank.cardMatches(snap, { dc: { to: 'card', notMine: true } }, cards), [{ acct: 'co', card: 'k2' }]);
  // Hidden: left alone.
  assert.equal(bank.cardMatches(snap, { dc: { to: '', hidden: true } }, cards).length, 1);
});

test('two cards with the same last 4, or none: it asks, as before', () => {
  const two = { accounts: [acct('a', 'Visa ••1111', -5), acct('b', 'Store card ••1111', -9)] };
  assert.deepEqual(bank.cardMatches(two, {}, [card('k', 'Visa', '1111')]), []);
  const one = { accounts: [acct('a', 'Visa ••1111', -5)] };
  assert.deepEqual(bank.cardMatches(one, {}, [card('k', 'Visa', '1111'), card('j', 'Old Visa', '1111')]), []);
  assert.deepEqual(bank.cardMatches({ accounts: [acct('a', 'Visa Signature', -5)] }, {}, [card('k', 'Visa', '1111')]), []);
});

test('the credit limit lives on her card; an old limit on Balances moves over', () => {
  const k = card('k1', 'Discover', '4417', { limit: '3,000' });
  assert.equal(k.data.limit, 3000);
  assert.equal(card('k2', 'Visa', '').data.limit, undefined, 'no limit: none saved');
  assert.match(money.cleanCard({ ...money.emptyCard(T), name: 'X', apr: '1', minPayment: '1', limit: 'lots' }, T).error, /credit limit/);
  const links = { dc: { to: 'card:k2', limit: 2500 }, co: { to: 'card', limit: 1000 }, ci: { to: 'card:k1', limit: 900 } };
  assert.deepEqual(bank.moveLimits(links, [k, card('k2', 'Visa', '')]), [{ acct: 'dc', card: 'k2', limit: 2500 }, { acct: 'ci', card: 'k1', limit: null }],
    'a card that has its own limit keeps it; a bank card that is not one of hers keeps its limit on Balances');
  // Balances reads the card's limit first.
  const snap = { accounts: [acct('ci', 'Discover ••4417', -1500)] };
  const v = bank.viewOf(snap, { ci: { to: 'card:k1', limit: 900 } }, { cards: [k] });
  assert.equal(v.cards[0].limit, 3000);
  assert.equal(v.cards[0].card.id, 'k1');
});

test('Add it to my cards: the name and last 4 come from the bank', () => {
  assert.deepEqual(bank.cardDraftOf(acct('a', 'Discover It ••4417', -5, { org: 'Discover' })), { name: 'Discover It', last4: '4417' });
  assert.deepEqual(bank.cardDraftOf(acct('a', 'Quicksilver', -5, { org: 'Capital One' })), { name: 'Capital One Quicksilver', last4: '' });
  assert.equal(bank.bankCardOf({ a: { to: 'card:k1' }, b: { to: 'card:k2', hidden: true } }, 'k1'), 'a');
  assert.equal(bank.bankCardOf({ b: { to: 'card:k2', hidden: true } }, 'k2'), '');
});

// ---------- the screens, drawn with the real section files ----------
import { FakeDexie } from './fake-dexie.js';
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const moneyS = await import('../public/js/screens/money.js');
const balancesS = await import('../public/js/screens/balances.js');
const tithesS = await import('../public/js/screens/tithes.js');
const { addDays } = await import('../public/js/core/dates.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
globalThis.window ||= { scrollTo() {} };
test.after(() => clearTimeout(st.undoT));
globalThis.confirm = () => true;
const HOME = { zip: '37363', lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };
const D = today();
const PAY = { frequency: 'biweekly', lastPaid: addDays(D, -3), weekend: 'before', days: [1, 15], day: 1, deposits: [] };
const billRec = (id, name, amount, x = {}) => ({ id, table: 'bills', data: money.cleanBill({ ...money.emptyBill(addDays(D, 2)), name, amount, nextDue: addDays(D, 2), ...x }).record });
const cardRec = (id, name, last4, x = {}) => ({ id, table: 'accounts', data: money.cleanCard({ ...money.emptyCard(D), name, last4, apr: '24.99', minPayment: '35', dueDay: 2, ...x }, D).record });
const A = (id, name, balance, x = {}) => ({ id, name, conn: 'c', org: '', currency: 'USD', balance, available: null, balanceDate: Date.now(), tx: [], ...x });
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'money', helper: false, editing: false, firstRun: false, synced: true, bankAt: Date.now(), settings: { home: HOME, pay: PAY }, bills: [], cards: [], paychecks: {}, cash: [], checks: [], bankLinks: {}, titheFirst: [], ...patch });
}
const SNAP = () => ({ v: 1, fetchedAt: Date.now(), errors: [], accounts: [A('chk', 'Chime Checking ••1234', 900), A('dc', 'Discover It ••4417', -1210.4, { tx: [{ id: 't1', amount: -63.4, desc: 'PUBLIX #123', pending: true, at: Date.now() }] }), A('co', 'Capital One Quicksilver ••0932', -480)] });

test('Mark paid asks "How did you pay?"; by check, the check goes on the bill\'s bank account', async () => {
  reset({ bills: [billRec('b1', 'Internet', 70)], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { chk: { acct: 'chk', to: 'dep:main' } } });
  await moneyS.section.act('billPaid', { dataset: { id: 'b1' } });
  assert.equal(st.screen, 'billPay', 'a bill that is the same every time opens Paid too');
  assert.equal(st.bpay.acct, 'chk', "the bank account Balances links to the bill's paycheck account");
  let h = moneyS.billPayHtml();
  assert.match(h, /How did you pay\?[\s\S]*Online or autopay[\s\S]*Check/);
  assert.doesNotMatch(h, /numpad/, 'no number pad for a bill that is the same every time');
  await moneyS.section.act('bpHow', { dataset: { v: 'check' } });
  h = moneyS.billPayHtml();
  assert.match(h, /Check number \(optional\)/);
  st.bpay.checkNo = '1044';
  await moneyS.section.act('bpSave', { dataset: {} });
  const ck = st.checks[0].data;
  assert.equal(ck.acct, 'chk'); assert.equal(ck.amount, 70); assert.equal(ck.checkNo, '1044'); assert.deepEqual(ck.from, { bill: 'b1' });
  const b = st.bills[0].data;
  assert.equal(b.payments[0].check, st.checks[0].id, 'the payment remembers its check');
  assert.equal(st.screen, 'money');
  assert.match(st.undo?.text || '', /Internet paid by check 1044\. It's outstanding on Chime Checking ••1234/);
  await st.undo.fn();
  assert.equal(st.checks.length, 0, 'Undo takes back the check too');
  assert.deepEqual(st.bills[0].data.payments, []);
});

test("On a helper's phone, a check waits for its account; online works as before", async () => {
  reset({ helper: true, editing: true, bills: [billRec('b1', 'Water', 40)] });
  await moneyS.section.act('billPaid', { dataset: { id: 'b1' } });
  assert.match(moneyS.billPayHtml().replace(/\s+/g, ' '), /Online or autopay/);
  await moneyS.section.act('bpHow', { dataset: { v: 'check' } });
  assert.match(moneyS.billPayHtml(), /Her phone picks the account/);
  await moneyS.section.act('bpSave', { dataset: {} });
  assert.equal(st.checks[0].data.acct, '');
  reset({ bills: [billRec('b1', 'Water', 40)] });
  await moneyS.section.act('billPaid', { dataset: { id: 'b1' } });
  await moneyS.section.act('bpSave', { dataset: {} });
  assert.equal(st.checks.length, 0);
  assert.equal(st.bills[0].data.payments.length, 1);
});

test('Cancel this check on a check for a bill: the bill goes back to Due, and Undo brings both back', async () => {
  reset({ bills: [billRec('b1', 'Internet', 70)], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { chk: { acct: 'chk', to: 'dep:main' } } });
  await moneyS.section.act('billPaid', { dataset: { id: 'b1' } });
  await moneyS.section.act('bpHow', { dataset: { v: 'check' } });
  await moneyS.section.act('bpSave', { dataset: {} });
  const id = st.checks[0].id, due = st.bills[0].data.payments[0].due;
  st.ckId = id;
  assert.match(balancesS.ckPageHtml(), /Internet goes back to Due/);
  await balancesS.section.act('ckCancel', { dataset: {} });
  assert.equal(st.checks[0].data.status, 'cancelled');
  assert.equal(st.bills[0].data.nextDue, due);
  assert.deepEqual(st.bills[0].data.payments, []);
  await st.undo.fn();
  assert.equal(st.checks[0].data.status, 'pending');
  assert.equal(st.bills[0].data.payments.length, 1);
});

test('My bills and cards: bills and cards in two lists; a bank card she hasn\'t added is with the cards and comes back here (Jen, Nov 30)', async () => {
  const k = cardRec('k1', 'Discover', '4417');
  reset({ cards: [k], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { dc: { acct: 'dc', to: 'card:k1', auto: true }, co: { acct: 'co', to: 'card', limit: 1000 } } });
  const h = moneyS.billsHtml();
  assert.match(h, /<p class="label">Bills<\/p>[\s\S]*Add a bill[\s\S]*<p class="label">Cards<\/p>[\s\S]*data-id="k1"[\s\S]*data-act="cardFromBank" data-id="co" data-back="bills"[\s\S]*Needs credit limit and due date[\s\S]*Add a card/);
  await balancesS.section.act('cardFromBank', { dataset: { id: 'co', back: 'bills' } });
  assert.equal(st.screen, 'cardEdit');
  Object.assign(st.kdraft, { apr: '29.99', minPayment: '25' });
  await moneyS.section.act('cardSave', { dataset: {} });
  assert.equal(st.screen, 'bills');
});

test('My bills and cards: each card opens its page, with the bank\'s numbers next to hers', async () => {
  const k = cardRec('k1', 'Discover', '4417', { limit: '3000' }), v = cardRec('k2', 'Visa', '7721');
  reset({ cards: [k, v], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { dc: { acct: 'dc', to: 'card:k1', auto: true } } });
  const list = moneyS.billsHtml();
  assert.match(list, /data-act="cardPage" data-id="k1"[\s\S]*\$1,273(\.80)?<\/span> owed/, 'pending charges count in what she owes, as on Balances');
  assert.match(list, /data-act="cardPage" data-id="k2"[\s\S]*No live balance linked/);
  // Jen, Nov 30: her card with no live balance says so on its page, with Link live balance; the
  // bank's cards to pick from show only after she taps it.
  st.cardId = 'k2'; st.cardRelink = false;
  const k2 = moneyS.cardPageHtml();
  assert.match(k2, /No live balance linked[\s\S]*data-act="cardRelink"[^>]*>Link live balance/);
  assert.doesNotMatch(k2, /data-act="cardLink"/);
  st.cardRelink = true;
  assert.match(moneyS.cardPageHtml(), /data-act="cardLink"/);
  st.cardRelink = false;
  st.cardId = 'k1';
  const h = moneyS.cardPageHtml().replace(/\s+/g, ' ');
  assert.match(h, /From your bank[\s\S]*Owed<\/span><span class="money">\$1,273\.80/);
  assert.match(h, /pending/);
  assert.match(h, /\$1,273(\.80)? of \$3,000/, 'the limit from her card');
  assert.match(h, /matched by its last 4 numbers/);
  assert.match(h, /Your details[\s\S]*Interest rate[\s\S]*Minimum[\s\S]*Credit limit/);
  assert.match(h, /Change which bank card this is/);
  // A helper's phone: what she typed only.
  st.helper = true; st.bankSnap = null;
  const hh = moneyS.cardPageHtml();
  assert.doesNotMatch(hh, /From your bank|No live balance/);
  assert.match(hh, /Your details/);
});

test('Balances: a bank card that matches by its last 4 is linked with no question; one that isn\'t hers offers Add it to my cards', async () => {
  reset({ cards: [cardRec('k1', 'Discover', '4417')], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { co: { acct: 'co', to: 'card', limit: 1000 } }, bankTab: 'card' });
  await balancesS.matchCards();
  assert.equal(st.bankLinks.dc.to, 'card:k1');
  assert.equal(st.bankLinks.dc.auto, true);
  st.bankOpen = 'co';
  const h = balancesS.balancesHtml();
  assert.match(h, /Needs credit limit and due date/);
  assert.match(h, /Add credit limit and due date/);
  assert.match(h, /data-act="cardFromBank" data-id="co"/);
  st.bankOpen = 'dc';
  assert.match(balancesS.balancesHtml(), /data-act="cardPage" data-id="k1">Open Discover/);
  // Add it to my cards: the name, last 4 and limit filled in; saving links them.
  await balancesS.section.act('cardFromBank', { dataset: { id: 'co' } });
  assert.equal(st.screen, 'cardEdit');
  assert.equal(st.kdraft.name, 'Capital One Quicksilver'); assert.equal(st.kdraft.last4, '0932'); assert.equal(st.kdraft.limit, '1000');
  Object.assign(st.kdraft, { apr: '29.99', minPayment: '25' });
  await moneyS.section.act('cardSave', { dataset: {} });
  const added = st.cards.find((c) => c.data.last4 === '0932');
  assert.equal(added.data.limit, 1000);
  assert.equal(st.bankLinks.co.to, 'card:' + added.id);
  assert.equal(st.bankLinks.co.limit, undefined, 'the limit moved onto the card');
  assert.equal(st.screen, 'balances', 'back where she came from (Jen, Nov 30)');
  // She says a card isn't hers: it stays that way.
  await balancesS.section.act('bankMatch', { dataset: { id: 'dc', v: 'card', g: '' } });
  await balancesS.matchCards();
  assert.equal(st.bankLinks.dc.to, 'card');
});

test('Balances, a card not linked (Jen, Nov 30): the choices are in its row, never at the top; Link only when one of her cards could be it', async () => {
  // None of her cards is free: Add, It's a bank account, Hide it. No link, no credit limit box, no "Not one of my cards".
  reset({ cards: [cardRec('k1', 'Discover', '4417')], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { dc: { acct: 'dc', to: 'card:k1' }, co: { acct: 'co', to: 'card' } }, bankTab: 'card' });
  st.bankOpen = 'co';
  let h = balancesS.balancesHtml();
  assert.doesNotMatch(h, /What is this account|Link to app record|id="bankLimit"|Not one of my cards|Look for possible/);
  assert.match(h, /Add credit limit and due date[\s\S]*It's a bank account[\s\S]*Hide it/);
  // One of her cards has no live balance and the same last 4: one tap links it.
  reset({ cards: [cardRec('k1', 'Discover', '4417'), cardRec('k3', 'Quicksilver', '0932')], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { dc: { acct: 'dc', to: 'card:k1' }, co: { acct: 'co', to: 'card', notMine: true } }, bankTab: 'card' });
  st.bankOpen = 'co';
  h = balancesS.balancesHtml();
  assert.match(h, /data-act="bankMatch" data-id="co" data-v="card:k3"[^>]*>Link to app record: Quicksilver ••0932/);
  await balancesS.section.act('bankMatch', { dataset: { id: 'co', v: 'card:k3', g: '' } });
  assert.equal(st.bankLinks.co.to, 'card:k3');
  // One has no live balance but a different last 4: Look for possible matches lists it right there.
  reset({ cards: [cardRec('k1', 'Discover', '4417'), cardRec('k4', 'Old Visa', '5555')], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { dc: { acct: 'dc', to: 'card:k1' }, co: { acct: 'co', to: 'card' } }, bankTab: 'card' });
  st.bankOpen = 'co';
  h = balancesS.balancesHtml();
  assert.doesNotMatch(h, /Link to app record/);
  assert.match(h, /data-act="cardLook" data-id="co"[^>]*>Look for possible matches/);
  await balancesS.section.act('cardLook', { dataset: { id: 'co' } });
  assert.match(balancesS.balancesHtml(), /Possible matches[\s\S]*data-v="card:k4"[^>]*>Link to app record: Old Visa ••5555/);
});

test('Balances: Change account type opens the question in the account\'s row, with its answer picked (Jen, Nov 30)', async () => {
  reset({ cards: [], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { chk: { acct: 'chk', to: 'dep:main' } }, bankTab: 'bank' });
  st.bankOpen = 'chk';
  await balancesS.section.act('bankRelink', { dataset: { id: 'chk' } });
  assert.equal(st.bankLinks.chk.to, 'dep:main', 'nothing is cleared just by opening it');
  const h = balancesS.balancesHtml();
  assert.match(h, /Chime Checking[\s\S]*<option value="pay" selected>An account I get paychecks in[\s\S]*Change account type/);
});

test('Payoff starts from what she owes on a card matched to her bank', () => {
  reset({ cards: [cardRec('k1', 'Discover', '4417'), cardRec('k2', 'Visa', '')], bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { dc: { acct: 'dc', to: 'card:k1' } } });
  let h = moneyS.payoffPageHtml();
  assert.match(h, /On which card\?[\s\S]*How much\?/);
  assert.match(h, /aria-pressed="true">What you owe · \$1,273\.80/);
  assert.match(h, /data-act="wcOpen">Which card should I use\?/, 'picking a card is its own page (Phase 15)');
  st.po.card = 'k2'; st.po.amt = 'owed';
  h = moneyS.payoffPageHtml();
  assert.doesNotMatch(h, /What you owe/, 'a card not matched to the bank: no real balance');
});

test('First tithe: By check asks which account, with the last one picked, and goes on Not taken out yet', async () => {
  const p = addDays(D, -3);
  reset({ screen: 'tithes', paychecks: { [p]: { payday: p, deposits: { main: { amount: 1200 } }, total: 1200 } }, bankState: { connected: true, ready: true }, bankSnap: SNAP(), bankLinks: { chk: { acct: 'chk', to: 'dep:main' } } });
  await tithesS.section.act('tcFirstCheck', { dataset: { p } });
  assert.equal(st.screen, 'tcCheck');
  assert.equal(st.tcCheck.amount, 120);
  assert.equal(st.tcCheck.acct, 'chk', 'her only bank account');
  assert.match(tithesS.tcCheckHtml(), /Which account is the check from\?/);
  st.tcCheck.checkNo = '1045';
  await tithesS.section.act('tcCkSave', { dataset: {} });
  const ck = st.checks[0], tf = st.titheFirst[0];
  assert.deepEqual(ck.data.from, { firstTithe: tf.id });
  assert.equal(tf.data.check, ck.id);
  assert.match(tf.data.note, /By check 1045/);
  // Cancelling the check: first tithe goes back to not sent.
  st.ckId = ck.id;
  assert.match(balancesS.ckPageHtml(), /Your first tithe goes back to not sent/);
  await balancesS.section.act('ckCancel', { dataset: {} });
  assert.equal(st.titheFirst.length, 0);
  await st.undo.fn();
  assert.equal(st.titheFirst.length, 1);
});

// ---- Earlier days (Jen, Nov 30): "she needs to be able to backfill a previous date on basically everything" ----
test('Mark paid: Paid on starts today and can be an earlier day; a check is written that day', async () => {
  reset({ bills: [billRec('b1', 'Internet', 70)] });
  await moneyS.section.act('billPaid', { dataset: { id: 'b1' } });
  const T = ui.today(), earlier = addDays(T, -6);
  assert.match(moneyS.billPayHtml(), new RegExp(`Paid on[\\s\\S]*type="date" data-bpf="on" value="${T}" max="${T}"[\\s\\S]*>Save<`));
  st.bpay.on = earlier;
  await moneyS.section.act('bpHow', { dataset: { v: 'check' } });
  await moneyS.section.act('bpSave', { dataset: {} });
  assert.equal(st.bills[0].data.payments[0].paidOn, earlier);
  assert.equal(st.checks[0].data.written, earlier);
  // A day after today can't be picked; if one comes in anyway, today is used.
  reset({ bills: [billRec('b1', 'Water', 40)] });
  await moneyS.section.act('billPaid', { dataset: { id: 'b1' } });
  st.bpay.on = addDays(T, 3);
  await moneyS.section.act('bpSave', { dataset: {} });
  assert.equal(st.bills[0].data.payments[0].paidOn, T);
});

test('Health: a reading taken earlier keeps its day and time; Filled on another day', async () => {
  const health = await import('../public/js/screens/health.js');
  const T = ui.today();
  reset({ screen: 'reading', sugar: [], healthSetup: { alert: null }, meds: [{ id: 'm1', table: 'meds', data: { name: 'Metformin', supply: 30, fills: [], stopped: false } }] });
  st.pad = '128'; st.readTag = 'Fasting';
  assert.match(health.readingHtml(), /id="readDate"[\s\S]*id="readTime"/);
  st.readDate = addDays(T, -2); st.readTime = '07:15';
  await health.section.act('readingSave', { dataset: {} });
  assert.deepEqual([st.sugar[0].date, st.sugar[0].time, st.sugar[0].value], [addDays(T, -2), '07:15', 128]);
  st.pad = '130'; st.readDate = addDays(T, 1); st.readTime = '07:00';
  await health.section.act('readingSave', { dataset: {} });
  assert.match(st.msg, /hasn’t happened yet/);
  assert.equal(st.sugar.length, 1);
  // A refill picked up earlier.
  await health.section.act('medFillOther', { dataset: { id: 'm1' } });
  assert.equal(st.fillFor, 'm1');
  st.fillDate = addDays(T, -10);
  await health.section.act('medFilled', { dataset: { id: 'm1', pick: '1' } });
  assert.equal(st.meds[0].data.fills[0].date, addDays(T, -10));
  await health.section.act('medFilled', { dataset: { id: 'm1' } });
  assert.equal(st.meds[0].data.fills[1].date, T, 'Filled today is still one tap');
});
