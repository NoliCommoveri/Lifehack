// The Money screen, tidied (docs/MONEY-SCREEN-PLAN.md, Jen, Nov 29): Balances, then tiles two
// across, then each account's bills with Mark paid. Drawn with the real section files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
globalThis.document ||= { getElementById: () => null };

const ui = await import('../public/js/screens/ui.js');
const { router, st, today } = ui;
const money = await import('../public/js/screens/money.js');
const balances = await import('../public/js/screens/balances.js');
const { addDays } = await import('../public/js/core/dates.js');
const moneyCore = await import('../public/js/core/money.js');

const HOME = { zip: '37363', lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };
st.settings = { home: HOME };
const T = today();
const bill = (id, name, amount, nextDue, x = {}) => ({ id, table: 'bills', data: moneyCore.cleanBill({ ...moneyCore.emptyBill(nextDue), name, amount, nextDue, ...x }).record });
const card = (id, name) => ({ id, table: 'accounts', data: moneyCore.cleanCard({ ...moneyCore.emptyCard(T), name, apr: '24.99', minPayment: '35', dueDay: 2 }, T).record });
const PAY = { frequency: 'biweekly', lastPaid: addDays(T, -3), weekend: 'before', days: [1, 15], day: 1, deposits: [] };
function reset(patch = {}) {
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'money', helper: false, editing: false, firstRun: false, settings: { home: HOME, pay: PAY }, bills: [], cards: [], paychecks: {}, cash: [], checks: [], ...patch });
}
router.tab = () => null;

test('Money: Balances, then the tiles, then the bills due before payday with Mark paid, then I got paid', () => {
  reset({ bills: [bill('b1', 'Phone', 65, addDays(T, 2))] });
  const h = money.moneyHtml();
  const at = (re) => h.search(re);
  assert.ok(at(/Connect my banks|Balances/) < at(/class="tiles moneytiles"/), 'Balances first');
  assert.ok(at(/class="tiles moneytiles"/) < at(/Until payday/), 'the tiles above the Until payday card (Jen, Nov 29)');
  assert.ok(at(/Until payday/) < at(/data-act="billPaid"/));
  assert.ok(at(/data-act="billPaid"/) < at(/I got paid/));
  for (const t of ['Cash', 'Next pay period', 'Bills and cards', 'Spending by event', 'Tithes']) assert.match(h, new RegExp(`<span class="tt">${t}</span>`));
  // Moved off Money onto their own pages.
  assert.doesNotMatch(h, /Payoff calculator|After payday|data-act="moneyAhead"|data-act="billsFold"/);
});

test('Money tiles: what each says, and the ones with nothing behind them', () => {
  reset({ settings: { home: HOME }, bills: [bill('b1', 'Phone', 65, addDays(T, 2))] });
  let h = money.moneyHtml();
  assert.match(h, /Set your pay schedule/);
  assert.doesNotMatch(h, /Next pay period/, 'no pay schedule, no Next pay period');
  assert.doesNotMatch(h, /data-to="payoff"/, 'no card, no Payoff');
  assert.match(h, /Add your cash/);
  assert.match(h, /Start your second tithe/);
  reset({ bills: [bill('b1', 'Phone', 65, addDays(T, 20)), bill('b2', 'Water', 40, addDays(T, 21))], cards: [card('c1', 'Discover')], cash: [{ id: 'e1', data: { name: 'Gifts', amount: 60 } }] });
  h = money.moneyHtml();
  assert.match(h, /2 bills · 1 card/);
  assert.match(h, /data-to="payoff"[\s\S]*Months and interest[\s\S]*data-act="wcOpen"[\s\S]*Which card\?/);
  assert.match(h, /\$60\.00<\/span> in 1 envelope</);
  assert.match(h, /data-to="nextPeriod"[\s\S]*?<span class="money">\$\d[\d,]*(\.\d\d)?<\/span> due/);
});

test('An account with every bill paid folds to one line, and opens again', () => {
  const paid = bill('b1', 'Phone', 65, addDays(T, 2));
  paid.data = moneyCore.markPaid(paid.data, paid.data.rule, T, 65);
  reset({ bills: [paid] });
  let h = money.moneyHtml();
  assert.match(h, /class="card foldrow paidfold" data-act="paidFold" data-id="main"[\s\S]*All paid<\/strong> until/);
  assert.doesNotMatch(h, /\$65(\.00)? of \$65(\.00)? paid/);
  st.paidOpen = { main: true }; // she tapped it
  h = money.moneyHtml();
  assert.doesNotMatch(h, /paidfold/);
  assert.match(h, /Paid \d\d\/\d\d[\s\S]*Collapse/);
});

test('The new pages: Next pay period with After that, My bills and cards, Payoff', () => {
  reset({ bills: [bill('b1', 'Phone', 65, addDays(T, 2)), bill('b2', 'Water', 40, addDays(T, 60))], cards: [card('c1', 'Discover')] });
  const n = money.nextPeriodHtml();
  assert.match(n, /<span>Due<\/span>/);
  assert.match(n, /After that[\s\S]*Water/);
  assert.doesNotMatch(n, /data-act="billPaid"/, 'only marked paid on Money');
  const b = money.billsHtml();
  assert.match(b, /data-act="billEdit" data-id="b1"[\s\S]*data-act="billNew"[\s\S]*data-act="cardNew"/);
  assert.match(money.payoffPageHtml(), /Payoff calculator[\s\S]*data-act="wcOpen">Which card should I use\?/);
  // Each page's back arrow goes to Money; the bill and card forms go back to My bills and cards.
  for (const k of ['bills', 'payoff', 'nextPeriod']) assert.ok(money.section.screens[k], k);
  const src = readFileSync(new URL('../public/js/screens/money.js', import.meta.url), 'utf8');
  assert.match(src, /bills: \{ tab: 'more', draw: \(\) => withMenu\('My bills and cards', 'bill', billsHtml\(\), 'money'\)/);
  assert.match(src, /billEdit: \{[^\n]*billEditHtml\(\), st\.bdraft\?\.back \|\| 'bills'\)/);
  // A card's form goes back to its page (session 3a); a new one to the list.
  assert.match(src, /cardEdit: \{[^\n]*cardEditHtml\(\), cardBack\(\)\)/);
  st.kdraft = { ...moneyCore.emptyCard(T), id: null };
  assert.match(money.cardEditHtml(), /data-to="bills">Cancel/);
  st.kdraft = { ...moneyCore.emptyCard(T), id: 'c1' };
  assert.match(money.cardEditHtml(), /data-to="cardPage">Cancel/);
  st.bdraft = { ...moneyCore.emptyBill(T), id: 'b1', accountId: '' };
  assert.match(money.billEditHtml(), /data-to="bills">Cancel/);
});

test("A helper's phone: a Her checks tile, no Add buttons", () => {
  reset({ helper: true, bills: [bill('b1', 'Phone', 65, addDays(T, 2))], checks: [{ id: 'k1', table: 'checks', data: { acct: 'chk', amount: 150, to: 'Church', checkNo: '1042', written: addDays(T, -2), note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [], from: null } }] });
  assert.match(money.moneyHtml(), /data-to="herChecks"[\s\S]*1 outstanding/);
  assert.ok(balances.section.screens.herChecks);
  assert.doesNotMatch(money.billsHtml(), /data-act="billNew"/);
});

test('Big text: tiles go one under the other, and Mark paid under the bill, by text size', () => {
  const css = readFileSync(new URL('../public/theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.screen \{ container-type: inline-size; \}/);
  const big = css.slice(css.indexOf('@container (max-width: 16rem)'));
  assert.match(big, /\.tiles, \.grid2 \{ grid-template-columns: 1fr; \}/);
  assert.match(big, /\.billrow \.btn \{ width: 100%; \}/);
});
