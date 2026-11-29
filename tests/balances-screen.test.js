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

test('Tithes: how much to move to her second tithe account', () => {
  st.titheSetup = { since: '2026-10-10', secondNow: 310, firstPaid: 0, counted: [] };
  st.paychecks = { '2026-11-27': { payday: '2026-11-27', total: 1200 } }; st.titheMoves = {}; st.titheExp = []; st.plans = {};
  assert.equal(titheAccount().label, 'Bank Tithe savings');
  const h = tithesHtml();
  assert.match(h, /Move to Bank Tithe savings/);
  assert.match(h, /data-act="tMovePaid" data-p="2026-11-27"/);
});
