// My money places (session 3d, docs/MONEY-PLACES-PLAN.md): every bank account, card and envelope
// in one list, with what each one is for, built from what's already saved. Drawn with the real
// section files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const places = await import('../public/js/screens/places.js');
const money = await import('../public/js/screens/money.js');
const cashS = await import('../public/js/screens/cash.js');
const moneyCore = await import('../public/js/core/money.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
const { addDays } = await import('../public/js/core/dates.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));

const T = today(), now = Date.now();
const A = (id, name, balance) => ({ id, name, org: 'Bank', conn: 'C', balance, balanceDate: now, tx: [] });
const bill = (id, name, amount, accountId) => ({ id, table: 'bills', data: { ...moneyCore.cleanBill({ ...moneyCore.emptyBill(addDays(T, 5)), name, amount, nextDue: addDays(T, 5) }).record, accountId } });
const card = (id, name, last4, accountId) => ({ id, table: 'accounts', data: { ...moneyCore.cleanCard({ ...moneyCore.emptyCard(T), name, last4, apr: '24.99', minPayment: '35', dueDay: 12 }, T).record, accountId } });
const PAY = { frequency: 'biweekly', lastPaid: addDays(T, -3), weekend: 'before', days: [1, 15], day: 1, deposits: [{ id: 'a', name: 'Chime Checking ••1234', daysBefore: 2, fixed: 400 }, { id: 'b', name: 'Wells Fargo', daysBefore: 0, fixed: null }] };
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'places', helper: false, editing: false, firstRun: false, synced: true, bankAt: now, settings: { pay: structuredClone(PAY) },
    bills: [bill('b1', 'Electric', 118, 'a'), bill('b2', 'Phone', 65, 'a'), bill('b3', 'Rent', 900, 'b')],
    cards: [card('k1', 'Discover', '4417', 'a'), card('k2', "Kohl's", '2210', 'b')],
    cash: [{ id: 'e1', table: 'cash', data: { name: 'Gifts', amount: 60 } }, { id: 'e2', table: 'cash', data: { name: 'Feast', amount: 300, tithe: true } }], cashMoves: [], checks: [], paychecks: {},
    bankState: { connected: true, ready: true, status: 'ok' },
    bankSnap: { v: 1, fetchedAt: now, errors: [], accounts: [A('chk', 'Chime Checking ••1234', 900), A('sav', 'Chime Savings ••4002', 410), A('old', 'Old Bank ••0001', 12), A('mm', 'Money Market ••5555', 2000), A('dc', 'Discover ••4417', -250), A('vi', 'Visa ••9999', -40)] },
    bankLinks: { chk: { acct: 'chk', to: 'dep:a' }, sav: { acct: 'sav', to: 'tithe' }, old: { acct: 'old', to: 'bank', group: 'Not in use' }, mm: { acct: 'mm', to: 'bank' }, dc: { acct: 'dc', to: 'card:k1' }, vi: { acct: 'vi', to: 'card' } },
    ...patch,
  });
}

test('Money has a purple My money places tile, next to Tithes, with how many of each', () => {
  reset();
  const h = money.moneyHtml();
  // 4 bank accounts in the list + Wells Fargo, a paycheck account not connected; 2 cards + Visa her bank found; 2 envelopes.
  assert.match(h, /Tithes[\s\S]*class="tile t-purple" data-act="go" data-to="places">[\s\S]*My money places[\s\S]*5 accounts · 3 cards · 2 envelopes/);
});

test('The list: paycheck accounts first, then second tithe, then the rest, labels folded; cards; envelopes', () => {
  reset();
  const h = places.placesHtml();
  const at = (re) => h.search(re);
  assert.match(h, /In the bank[\s\S]*\$3,322\.00/);
  assert.ok(at(/Chime Checking ••1234/) < at(/Wells Fargo/), 'pay schedule order');
  assert.ok(at(/Wells Fargo/) < at(/Chime Savings/), 'then second tithe');
  assert.ok(at(/Chime Savings/) < at(/Money Market/), 'then the rest');
  assert.ok(at(/Money Market/) < at(/data-k="p:Not in use"/), 'labels at the bottom');
  assert.doesNotMatch(h, /Old Bank/, 'folded away');
  assert.match(h, /Chime Checking ••1234[\s\S]*?Paycheck goes here[\s\S]*?3 bills come out of here/, 'Electric, Phone and the Discover payment');
  assert.match(h, /data-act="placeDep" data-id="b"[\s\S]*?Wells Fargo[\s\S]*?Paycheck goes here[\s\S]*?2 bills come out of here[\s\S]*?Not connected to your bank/);
  assert.match(h, /Chime Savings ••4002[\s\S]*?Second tithe/);
  // Cards: hers with what she owes, Paid from (her pay goes to two accounts), one with no live balance, one her bank found.
  assert.match(h, /Owed on cards/);
  assert.match(h, /data-act="cardPage" data-id="k1" data-back="places"[\s\S]*?Discover ••4417[\s\S]*?Paid from Chime Checking ••1234[\s\S]*?\$250\.00/);
  assert.match(h, /Kohl&#39;s ••2210[\s\S]*?due on the 12th[\s\S]*?No live balance linked/);
  assert.match(h, /data-act="cardFromBank" data-id="vi" data-back="places"[\s\S]*?Needs credit limit and due date/);
  // Envelopes, second tithe first.
  assert.ok(at(/Feast/) < at(/Gifts/));
  assert.match(h, /data-act="envPage" data-id="e2" data-back="places"[\s\S]*?Second tithe/);
  assert.match(h, /data-act="cardNew" data-back="places"[\s\S]*data-act="envOpen" data-back="places"/);
  st.bankFolds = { 'p:Not in use': true };
  assert.match(places.placesHtml(), /Old Bank ••0001/);
});

test("On Jen's phone: her paycheck accounts and what she typed, never a balance", () => {
  reset({ helper: true, bankSnap: null, bankState: null });
  const h = places.placesHtml();
  assert.match(h, /Her paycheck accounts, cards and envelopes/);
  assert.match(h, /Chime Checking ••1234[\s\S]*Paycheck goes here/);
  assert.match(h, /Her other bank accounts and every balance show only on her own phones/);
  assert.doesNotMatch(h, /In the bank|Owed on cards|Money Market|Not connected to your bank|data-act="cardNew"/);
  assert.match(h, /Discover ••4417[\s\S]*?24\.99%[\s\S]*?due on the 12th/);
  assert.match(h, /Cash[\s\S]*\$360\.00/);
});

test('Before her banks are connected: Connect my banks, and her paycheck accounts', () => {
  reset({ bankSnap: null, bankState: { connected: false, ready: true } });
  const h = places.placesHtml();
  assert.match(h, /Connect your banks to see every account here[\s\S]*data-to="balances"/);
  assert.match(h, /data-act="placeDep" data-id="a"/);
  assert.doesNotMatch(h, /Not connected to your bank/);
});

test("A bank account's page: what it's for (the same question as Balances), its bills, its charges", async () => {
  reset();
  st.placeId = 'chk';
  const h = places.placeBankHtml();
  assert.match(h, /What kind of bank account is this\?[\s\S]*<option value="pay" selected>/);
  assert.match(h, /data-act="bankMatch" data-id="chk" data-v="dep:a" data-g="" aria-pressed="true"/);
  // Fix (Nov 30): every paycheck account is offered; one already on another bank account says so.
  assert.match(h, /data-act="bankMatch" data-id="chk" data-v="dep:b"/);
  assert.match(h, /data-act="cardPage" data-id="k1" data-back="placeBank"[\s\S]*data-act="billEdit" data-id="b1" data-back="placeBank"[\s\S]*Phone/);
  assert.doesNotMatch(h, /Rent/, 'paid from her other paycheck account');
  assert.match(h, /To move a bill to another account, open it and change Paid from/);
  assert.match(h, /data-act="placeBal" data-id="chk"/);
  await places.section.act('placeBal', { dataset: { id: 'chk' } });
  assert.equal(st.screen, 'balances'); assert.equal(st.bankOpen, 'chk'); assert.equal(st.bankTab, 'bank');
});

test('A paycheck account not connected: Change pay schedule, and picking its bank account', async () => {
  reset();
  st.placeDepId = 'b';
  const h = places.placeDepHtml();
  assert.match(h, /What&#39;s left of each paycheck, on payday|What's left of each paycheck, on payday/);
  // Fix (Nov 30): a button that takes her where she can change it, not just words.
  assert.match(h, /data-act="go" data-to="pay">Change pay schedule/);
  // Free bank accounts only: not her paycheck account, not her second tithe account.
  assert.match(h, /data-act="placeDepPick" data-id="mm" data-d="b"/);
  assert.match(h, /data-act="placeDepPick" data-id="old" data-d="b"/);
  assert.doesNotMatch(h, /data-act="placeDepPick" data-id="(chk|sav)"/);
  await places.section.act('placeDepPick', { dataset: { id: 'mm', d: 'b' } });
  assert.equal(st.bankLinks.mm.to, 'dep:b');
  assert.equal(st.settings.pay.deposits[1].name, 'Bank Money Market ••5555', 'it takes the bank\'s name, as on Balances');
  assert.equal(st.screen, 'placeBank'); assert.equal(st.placeId, 'mm');
  // Now it's on its own bank account in the list; Balances shows the same answer.
  assert.match(places.placesHtml(), /Money Market ••5555[\s\S]*?Paycheck goes here/);
});

test('Picking a paycheck account that has another bank account moves it here', async () => {
  reset();
  const balances = await import('../public/js/screens/balances.js');
  await balances.matchAs('mm', 'dep:a', '');
  assert.equal(st.bankLinks.mm.to, 'dep:a');
  assert.equal(st.bankLinks.chk.to, 'bank', 'one bank account per paycheck account');
});

test('Back goes where she came from: a card, a bill and an envelope opened from the list', async () => {
  reset();
  await money.section.act('cardPage', { dataset: { id: 'k1', back: 'places' } });
  assert.match(money.cardPageHtml(), /data-to="places">Back/);
  await money.section.act('cardPage', { dataset: { id: 'k1' } });
  assert.match(money.cardPageHtml(), /data-to="bills">Back/, 'from My bills and cards, as before');
  await money.section.act('billEdit', { dataset: { id: 'b1', back: 'placeBank' } });
  assert.match(money.billEditHtml(), /data-to="placeBank">Cancel/);
  await cashS.section.act('envPage', { dataset: { id: 'e1', back: 'places' } });
  assert.match(cashS.envPageHtml(), /data-to="places">Back/);
  await cashS.section.act('envMove', { dataset: { dir: 'in' } });
  await cashS.section.act('envPage', { dataset: { id: 'e1' } }); // Cancel from Put money in
  assert.match(cashS.envPageHtml(), /data-to="places">Back/, 'its own pages keep where it came from');
  await cashS.section.act('envPage', { dataset: { id: 'e1' } });
});
