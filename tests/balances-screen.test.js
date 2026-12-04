// The Balances and Tithes screens draw with her links: paycheck accounts, labels folded away,
// cards with limits and a "No balance" row, and how much second tithe to move.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
globalThis.document ||= { getElementById: () => null };
const { st } = await import('../public/js/screens/ui.js');
const { balancesHtml, titheAccount } = await import('../public/js/screens/balances.js');
const { tithesHtml } = await import('../public/js/screens/tithes.js');

const now = Date.now();
const A = (id, name, balance, tx = []) => ({ id, name, org: 'Bank', conn: 'C', balance, balanceDate: now, tx });
st.synced = true; st.helper = false; st.bankAt = now; st.cards = [];
st.settings = { pay: { frequency: 'biweekly', lastPaid: '2026-11-27', deposits: [{ id: 'a', name: 'Bills account', daysBefore: 0, fixed: 400 }, { id: 'b', name: 'Checking', daysBefore: 0, fixed: null }] } };
st.bankState = { connected: true, ready: true, status: 'ok' };
st.bankSnap = { v: 1, fetchedAt: now, errors: [], accounts: [A('chk', 'Checking', 900), A('t2', 'Tithe savings', 410), A('sv', 'Savings A', 50), A('new', 'Mystery', 0), A('c1', 'Visa Card', -200), A('c3', 'Store Card', 0)] };
st.bankLinks = { chk: { to: 'dep:b' }, t2: { to: 'tithe', since: '2026-11-20' }, sv: { to: 'bank', group: 'Savings' }, c1: { to: 'card', limit: 1000 }, c3: { to: 'card' } };

test('Balances: paycheck and tithe accounts on top, labels and no-balance cards folded, the limit bar', () => {
  const h = balancesHtml();
  assert.match(h, /What is this account\? Bank Mystery/);
  assert.match(h, /Paycheck goes here/);
  assert.match(h, /Second tithe account/);
  assert.match(h, /data-k="g:Savings"/);
  assert.doesNotMatch(h, /Savings A/); // folded
  assert.match(h, /data-act="bankTab" data-k="bank" aria-pressed="true"/);
  assert.doesNotMatch(h, /Visa Card/); // cards are on the Cards tile
  st.bankFolds = { 'g:Savings': true }; assert.match(balancesHtml(), /Savings A/);
  st.bankTab = 'card';
  const c = balancesHtml();
  assert.match(c, /data-k="zero"/);
  assert.match(c, /\$200 of \$1,000 · \$800 left/);
  assert.doesNotMatch(c, /Paycheck goes here/);
  assert.doesNotMatch(c, /What is this account\?/); // the new bank account waits on Accounts
  st.bankTab = 'bank';
});

test('What is this account? (Jen, Nov 30): one dropdown, then only what that answer needs', () => {
  st.bankTab = 'bank'; st.bankKind = null; st.bankGroupFor = null;
  const h = balancesHtml();
  assert.match(h, /What kind of bank account is this\?[\s\S]*<select class="input" id="bankKind" data-id="new">/);
  for (const w of ['An account I get paychecks in', 'An account for my second tithes', 'Another bank account', 'None; it&#39;s a credit card|None; it\'s a credit card']) assert.match(h, new RegExp(w));
  assert.doesNotMatch(h, /Just show it|data-act="bankMatch"/, 'no wall of buttons before she answers');
  // Paycheck: every paycheck account (session 3d). Checking already has its bank account, so it
  // says so, and picking it moves it here. And Add new.
  st.bankKind = { acct: 'new', v: 'pay' };
  const p = balancesHtml();
  assert.match(p, /data-act="bankMatch" data-id="new" data-v="dep:a"/);
  assert.match(p, /data-act="bankMatch" data-id="new" data-v="dep:b"/);
  assert.match(p, /Checking is on another bank account now\. Picking it moves it here\./);
  assert.match(p, /Add new paycheck account/);
  // Another bank account: the filtered-list question.
  st.bankKind = { acct: 'new', v: 'bank' };
  const b = balancesHtml();
  assert.match(b, /Do you want to add it to a filtered list\?[\s\S]*No thanks[\s\S]*Yes, tag it Savings[\s\S]*Yes, tag it Not in use[\s\S]*Yes, tag it Retirement[\s\S]*Yes, a new tag/);
  st.bankKind = null;
});

test('Tithes: the calculator on top, then First and Second tithe; older paychecks still to move', () => {
  st.titheSetup = { since: '2026-10-10', secondNow: 310, firstPaid: 0, counted: [] };
  st.paychecks = { '2026-11-13': { payday: '2026-11-13', total: 1000 } }; st.titheMoves = {}; st.titheExp = []; st.plans = {}; st.titheFirst = []; st.tcalc = {};
  st.settings.pay.lastPaid = '2026-11-13';
  st.settings.pay.deposits = [{ id: 'b', name: 'Checking', daysBefore: 0, fixed: null }];
  const at = (d) => Date.parse(d + 'T17:00:00Z');
  const chk = st.bankSnap.accounts.find((a) => a.id === 'chk'), t2 = st.bankSnap.accounts.find((a) => a.id === 't2');
  chk.tx = [{ id: 'd1', amount: 800, desc: 'ACME PAYROLL DIR DEP', at: at('2026-11-27') }, { id: 'old', amount: 50, desc: 'ZELLE', at: at('2026-11-20') }];
  t2.tx = [];
  assert.equal(titheAccount().label, 'Bank Tithe savings');
  const h = tithesHtml();
  // Only paydays up to today show; this runs on whatever day it is, so pick the payday shown.
  const p = /data-p="(\d{4}-\d\d-\d\d)"/.exec(h)?.[1];
  assert.ok(p, 'a payday shows');
  if (p === '2026-11-27') {
    assert.match(h, /For 11\/27 payday, your direct deposit events appeared\./);
    assert.match(h, /Direct deposit[\s\S]*\+\$800\.00[\s\S]*10%: \$80\.00/);
    assert.doesNotMatch(h, /Zelle/i); // a week early: not this paycheck
    assert.match(h, /id="tcDue"[^>]*value="80\.00"/);
    assert.match(h, /data-act="tcFirstSent"/);
    assert.match(h, /data-act="tcSecondSent"/);
    assert.match(h, /Sent on[\s\S]*id="tcOn"/, 'a day for Sent, today unless she changes it (Jen, Nov 30)');
    // Money came into the second tithe account, $5 short of her number: it shows, with a warning.
    t2.tx = [{ id: 'm1', amount: 75, desc: 'TRANSFER FROM CHECKING', at: at('2026-11-28') }];
    st.tcalc = {};
    const h2 = tithesHtml();
    assert.match(h2, /Came into Bank Tithe savings/);
    assert.match(h2, /That's \$5\.00 less than the tithe due, \$80\.00\./);
    st.tcalc = { [p]: '75' };
    assert.match(tithesHtml(), /Matches/);
  }
  // The 11/13 paycheck's second tithe is still owed: it shows below, to move.
  st.tcalc = {}; t2.tx = [];
  assert.match(tithesHtml(), /Move to Bank Tithe savings[\s\S]*data-act="tMovePaid" data-p="2026-11-13"[\s\S]*Paid on[\s\S]*id="tMoveOn"/);
});

test('Checks not taken out yet: to spend on the account, Outstanding checks on the total, the register, the checks page, a helper sees the list', async () => {
  const { helperChecksTileHtml, herChecksHtml, moneyCardHtml } = await import('../public/js/screens/balances.js');
  const ck = (id, data) => ({ id, table: 'checks', data: { acct: 'chk', amount: 150, to: 'Church', checkNo: '1042', written: '2026-11-25', note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: null, ...data } });
  st.checks = [ck('k1', {}), ck('k2', { status: 'cleared', clearedOn: new Date().toISOString().slice(0, 10), auto: true, tx: { key: 'chk|zz', day: '2026-11-26', pending: true }, checkNo: '1041' })];
  st.bankTab = 'bank'; st.bankOpen = null;
  const chk = st.bankSnap.accounts.find((a) => a.id === 'chk'); chk.balance = 900; chk.available = undefined; chk.tx = [];
  let h = balancesHtml();
  assert.match(h, /\$750\.00<div class="muted small"[^>]*>to spend/);
  assert.match(h, /\$900\.00 available · \$150\.00 in checks written/);
  assert.match(h, /data-to="checks"[^>]*><span>Outstanding checks<\/span><strong class="money">\$150\.00/);
  st.bankOpen = 'chk';
  h = balancesHtml();
  assert.match(h, /Outstanding[\s\S]*Check 1042 · Church[\s\S]*I wrote a check[\s\S]*Cleared[\s\S]*Check 1041 · Church[\s\S]*\(pending\)/);
  assert.match(moneyCardHtml(), /Outstanding checks<\/span><strong class="money">\$150/);
  // Outstanding checks (Jen, Dec 1): under the account each is written from, then cleared ones by date.
  const { checksHtml } = await import('../public/js/screens/balances.js');
  const p = checksHtml();
  assert.match(p, /Outstanding<\/span><span class="money">\$150\.00[\s\S]*Checking · \$150\.00[\s\S]*Check 1042 · Church[\s\S]*Cleared checks[\s\S]*Check 1041 · Church[\s\S]*Cleared [A-Z][a-z]{2} \d\d\/\d\d\/\d{4} · /);
  assert.match(p, /data-act="ckPage" data-id="k1" data-back="checks"/);
  // Write a new check, at the top of the page; she picks the account (Jen, Dec 1).
  assert.match(p, /^\s*<main class="screen">\s*<button class="btn main" data-act="ckAdd" data-back="checks">[\s\S]*Write a new check<\/button>\s*<section class="card"><div class="kv total"><span>Outstanding/);
  assert.equal(helperChecksTileHtml(), ''); // her phone: it's on Balances
  st.helper = true;
  // A helper's phone: a Her checks tile on Money that opens the list (Money screen plan, Nov 29).
  assert.match(helperChecksTileHtml(), /Her checks[\s\S]*1 outstanding/);
  assert.match(herChecksHtml(), /Check 1042 · Church[\s\S]*\$150\.00/);
  assert.doesNotMatch(herChecksHtml(), /1041/);
  st.helper = false; st.checks = []; st.bankOpen = null;
});

test('An envelope page: what is in it, its history newest first, a starting amount for an old one', async () => {
  const { envPageHtml, cashHtml } = await import('../public/js/screens/cash.js');
  st.cash = [{ id: 'g1', table: 'cash', data: { name: 'Gifts', amount: 60, tithe: false } }];
  st.cashMoves = []; st.envId = 'g1';
  assert.match(envPageHtml(), /\$60\.00[\s\S]*Put money in[\s\S]*Take money out[\s\S]*Starting amount/);
  st.cashMoves = [
    { id: 'start-g1', data: { env: 'g1', date: '2026-11-29', at: 0, amount: 60, note: 'Starting amount', start: true } },
    { id: 'm1', data: { env: 'g1', date: '2026-12-01', at: 5, amount: -25, note: 'Birthday card' } },
  ];
  const h = envPageHtml();
  assert.match(h, /\$35\.00/);
  assert.match(h, /Tue 12\/01[\s\S]*Birthday card[\s\S]*−\$25\.00[\s\S]*Sun 11\/29[\s\S]*Starting amount[\s\S]*\+\$60\.00/);
  assert.match(cashHtml(), /Gifts[\s\S]*\$35\.00/);
  st.cash = []; st.cashMoves = [];
});

test("a card SimpleFIN couldn't read this time says so, with no Reconnect (Jen, Dec 4)", () => {
  const snap = st.bankSnap;
  st.bankSnap = { ...snap, errors: [{ code: 'act.failed', msg: 'Failed to get account information.', conn: '', acct: 'c1' }] };
  st.bankTab = 'card';
  const c = balancesHtml();
  assert.match(c, /Couldn’t update this time\. Lifehack tries again at the next check\./);
  assert.doesNotMatch(c, /Reconnect/);
  st.bankSnap = { ...snap, errors: [{ code: 'con.auth', msg: 'Sign in to Visa again.', conn: 'C', acct: '' }] };
  assert.match(balancesHtml(), /Sign in to Visa again\.[\s\S]*Reconnect/);
  st.bankSnap = snap; st.bankTab = 'bank';
});

test('an old balance with no sign-in problem says so, with no Reconnect (Jen, Dec 4: Wells Fargo)', () => {
  const snap = st.bankSnap;
  st.bankSnap = { ...snap, accounts: snap.accounts.map((a) => (a.id === 'chk' ? { ...a, balanceDate: now - 3 * 86400000 } : a)) };
  const h = balancesHtml();
  assert.match(h, /Not updated since \w{3}\. Your bank hasn’t sent new numbers yet\./);
  assert.doesNotMatch(h, /Reconnect|sign in again/);
  st.bankSnap = snap;
});
