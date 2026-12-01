// Which card should I use? (Phase 15, docs/WHICH-CARD-PLAN.md, Jen, Dec 1): the statement and
// first payment, paying off by months or by amount, room, the $200 on the first payment's day,
// cash back and store discounts, everyday spending, and the order and words she sees. Then the
// page itself, drawn by the app with her cards and bank.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as wc from '../public/js/core/whichcard.js';
import { cleanCard } from '../public/js/core/money.js';

const TODAY = '2026-12-04';
const card = (x = {}) => ({ id: x.id || 'k', name: 'Visa card', apr: 19.99, promoApr: null, promoEnds: '', dueDay: 21, limit: 2500, owed: 1300, from: 'b', ...x });
const acct = (x = {}) => ({ id: 'b', name: 'Checking', why: '', inBank: 1000, checks: 0, bills: [], pay: [], weekly: 0, ...x });

test('the statement closes about 25 days before it’s due, or on her day; buy after it for the most time', () => {
  // Due the 21st: December's statement closed Nov 26, so a purchase today is due Jan 21.
  let f = wc.firstPayment(card(), TODAY);
  assert.deepEqual([f.close, f.due, f.about], ['2026-12-27', '2027-01-21', true]);
  assert.equal(wc.whenToBuy(card(), TODAY), 'Now is a good time. The first payment isn’t due until Thu 01/21.');
  // Due the 2nd, closing on the 7th (typed from her statement): it closes in 3 days.
  f = wc.firstPayment(card({ dueDay: 2, closeDay: 7 }), TODAY);
  assert.deepEqual([f.close, f.due, f.nextDue, f.about], ['2026-12-07', '2027-01-02', '2027-02-02', false]);
  assert.equal(wc.whenToBuy(card({ dueDay: 2, closeDay: 7 }), TODAY), 'Buy after the 7th to have until Tue 02/02 for the first payment.');
  assert.equal(wc.whenToBuy(card({ dueDay: 2 }), '2026-12-05'), 'Buy after about the 8th to have until Tue 02/02 for the first payment.');
  // Her day is never less than 21 days before the due date (the law): closing the 25th is the statement due Jan 16, not Jan 10.
  assert.equal(wc.closeFor(card({ closeDay: 25 }), '2027-01-16'), '2026-12-25');
  assert.equal(wc.closeFor(card({ closeDay: 25 }), '2027-01-10'), '2026-11-25');
  assert.equal(wc.closeFor(card({ closeDay: -1 }), '2027-03-21'), '2027-02-28');
});

test('paying $700 off at $125 a month (her last purchase, Jen): about 6 months; never if it’s too little', () => {
  const zero = wc.payByAmount(700, { apr: 0 }, 125, '2026-12-21');
  assert.deepEqual([zero.months, zero.interest, zero.never, zero.doneOn], [6, 0, false, '2027-06-21']);
  const visa = wc.payByAmount(700, { apr: 19.99 }, 125, '2026-12-21');
  assert.equal(visa.months, 6);
  assert.ok(visa.interest > 30 && visa.interest < 45, String(visa.interest));
  assert.equal(wc.payByAmount(5000, { apr: 29.99 }, 100, '2026-12-21').never, true);
  // No interest if paid in full by March: three payments leave $325, so the interest comes back.
  const kohls = wc.payByAmount(700, { apr: 29.99, promoApr: 0, promoEnds: '2027-03-31', promoKind: 'deferred' }, 125, '2026-12-18');
  assert.equal(kohls.promoLeft, 325);
  assert.ok(kohls.backInterest > 40, String(kohls.backInterest));
  const plain = wc.payByAmount(700, { apr: 29.99, promoApr: 0, promoEnds: '2027-03-31', promoKind: 'plain' }, 125, '2026-12-18');
  assert.equal(plain.backInterest, 0);
  assert.ok(plain.interest < kohls.interest);
});

test('room: a card the purchase would max out is ruled out, with how much room is left', () => {
  const r = wc.checkCards([card({ id: 'v', limit: 1500, owed: 1380 }), card({ id: 'd', name: 'Discover card', apr: 24.99, limit: 3000, owed: 1200 })], { amount: 700, today: TODAY, accounts: { b: acct() } });
  assert.equal(r.pick.id, 'd');
  assert.equal(r.list[1].problem, 'Only $120 of room left');
  assert.equal(r.pick.room, 1800);
  // No limit typed, or no bank on this phone: not checked, and it says so once.
  const n = wc.checkCards([card({ limit: null }), card({ id: 'x', name: 'Amex card', owed: null })], { amount: 700, today: TODAY, accounts: { b: acct() } });
  assert.deepEqual(n.notes, ['Visa card: no credit limit typed in, so its room isn’t checked.', 'Room isn’t checked: your bank’s balances aren’t on this phone yet.']);
  assert.ok(n.pick);
});

test('the first payment: the paying account keeps $200 that day, after bills, paychecks and everyday spending', () => {
  const a = acct({ inBank: 500, checks: 50, bills: [{ name: 'Phone', amount: 60, date: '2026-12-09' }, { name: 'Rent', amount: 900, date: '2027-02-01' }], pay: [{ date: '2026-12-10', amount: 560, text: 'Paycheck Thu 12/10, after both tithes' }, { date: '2027-01-30', amount: 560, text: 'late' }], weekly: 100 });
  const left = wc.leftOnDay(a, '2027-01-21', TODAY, 90);
  // 500 − 50 − 60 + 560 − 100 × 48/7 − 90
  assert.equal(left.left, Math.round((500 - 50 - 60 + 560 - 4800 / 7 - 90) * 100) / 100);
  assert.deepEqual(left.lines.map((l) => l.text), ['In Checking', 'Outstanding checks', 'Phone, due Wed 12/09', 'Paycheck Thu 12/10, after both tithes', 'Everyday spending, $100 a week', 'This purchase’s first payment']);
  const r = wc.checkCards([card({ id: 'v' }), card({ id: 'd', name: 'Discover card', apr: 24.99, from: 'c' })], { amount: 700, today: TODAY, accounts: { b: a, c: acct({ id: 'c', name: 'Chime', inBank: 2000 }) } });
  assert.equal(r.pick.id, 'd', 'Visa’s account would fall under $200');
  assert.match(r.list[1].problem, /^Checking would have only \$1\d\d left on Thu 01\/21$/);
  assert.equal(wc.checkCards([card()], { amount: 700, today: TODAY, accounts: { b: acct({ inBank: 0 }) } }).list[0].problem, 'Checking would be $94 short on Thu 01/21');
  // An account that can't be read: the $200 isn't checked, with why.
  const why = wc.checkCards([card()], { amount: 700, today: TODAY, accounts: { b: acct({ why: 'The $200 isn’t checked for Checking: match it on Balances.' }) } });
  assert.ok(why.pick);
  assert.deepEqual(why.notes, ['The $200 isn’t checked for Checking: match it on Balances.']);
  assert.deepEqual(wc.checkCards([card({ from: null })], { amount: 700, today: TODAY, accounts: {} }).notes, ['Visa card: pick which account pays it to check the $200.']);
});

test('cost: interest less cash back and a store discount (only at that store); the pick’s one reason', () => {
  const kohls = card({ id: 's', name: "Kohl's card", apr: 29.99, limit: 800, owed: 0, storeName: 'Kohl’s', storePct: 15 });
  const visa = card({ id: 'v' }), disc = card({ id: 'd', name: 'Discover card', apr: 20.49, cashBack: 1.5, limit: 3000, owed: 0 });
  const opts = { amount: 700, today: TODAY, months: 8, accounts: { b: acct({ inBank: 5000 }) } };
  const there = wc.checkCards([visa, disc, kohls], { ...opts, store: "Kohl's" });
  assert.equal(there.pick.id, 's');
  assert.equal(there.pick.financed, 595);
  assert.equal(there.pick.reason, '15% off at Kohl’s saves $105.');
  const elsewhere = wc.checkCards([visa, disc, kohls], opts);
  assert.equal(elsewhere.pick.id, 'd');
  assert.equal(elsewhere.pick.reason, 'Its 1.5% cash back makes it cost the least.');
  assert.equal(elsewhere.pick.cashBack, 10.5);
  assert.match(elsewhere.list.find((x) => x.id === 'v').problem, /^Costs about \$\d+ more$/);
  // A 0% deal for new purchases that her plan finishes in time.
  const promo = card({ id: 'p', name: 'Citi card', apr: 24.99, promoApr: 0, promoEnds: '2027-12-31', owed: 0 });
  const r = wc.checkCards([visa, promo], opts);
  assert.equal(r.pick.id, 'p');
  assert.equal(r.pick.reason, '0% until December 2027, and your plan pays it off before then.');
  assert.equal(wc.planText(r.pick, 'months'), 'about $88 a month');
  // A deal only for a balance she moved over doesn't count for a purchase.
  assert.equal(wc.checkCards([visa, { ...promo, promoFor: 'transfers' }], opts).pick.id, 'v');
  // Too long at too little: every card fails, and there's no pick.
  const none = wc.checkCards([visa], { ...opts, by: 'amount', monthly: 10 });
  assert.equal(none.pick, null);
  assert.equal(none.list[0].problem, '$10 a month never pays it off');
});

test('everyday spending: her last 30 days without bills, card payments, moves or checks, a week', () => {
  const lines = [{ amount: 42.17, desc: 'KROGER #123' }, { amount: 70, desc: 'COMCAST CABLE' }, { amount: 60, desc: 'AT&T' }, { amount: 35, desc: 'DISCOVER E-PAYMENT' }, { amount: 120, desc: 'Online transfer to Truist' }, { amount: 45, desc: 'Check 1041' }, { amount: 100, desc: 'ATM withdrawal 1234 Main St' }, { amount: 23.5, desc: 'SHELL OIL' }, { amount: 30, desc: 'CITY OF CHATT WTR WEB PMT' }];
  // Kroger, the ATM and Shell: $165.67 in 30 days is $38.66 a week, $40 to the nearest $5.
  assert.equal(wc.everydayWeekly(lines, { names: ['Comcast'], amounts: [60] }), 40);
  assert.equal(wc.cleanWeekly(' $150 '), 150);
  assert.equal(wc.cleanWeekly(''), null);
  assert.ok(Number.isNaN(wc.cleanWeekly('lots')));
});

test('the card form: cash back, one store discount and the closing day, all optional', () => {
  const base = { name: 'Kohl’s', apr: '29.99', dueDay: 18, minPayment: '25' };
  assert.deepEqual(Object.keys(cleanCard(base, TODAY).record).filter((k) => /cash|store|close/i.test(k)), []);
  const r = cleanCard({ ...base, cashBack: '1.5', storeName: ' Kohl’s ', storePct: '15%', closeDay: '24' }, TODAY).record;
  assert.deepEqual([r.cashBack, r.storeName, r.storePct, r.closeDay], [1.5, 'Kohl’s', 15, 24]);
  assert.equal(cleanCard({ ...base, storeName: 'Kohl’s' }, TODAY).error, 'Type the store and its discount, like Kohl’s and 15, or leave both empty.');
  assert.equal(cleanCard({ ...base, cashBack: '25' }, TODAY).error, 'Type the cash back as a percent, like 1.5, or leave it empty.');
  assert.deepEqual(wc.rewardLines(r), [['Cash back', '1.5%'], ['Store discount', '15% at Kohl’s'], ['Statement closes', 'On the 24th']]);
  assert.deepEqual(wc.rewardLines({}), [['Statement closes', 'About 25 days before it’s due']]);
});

// ---------- the page, drawn by the app ----------
globalThis.Dexie = FakeDexie;
globalThis.document ||= { getElementById: () => null };
const ui = await import('../public/js/screens/ui.js');
const { st, router } = ui;
const money = await import('../public/js/screens/money.js');
const view = await import('../public/js/screens/cardview.js');
router.tab = () => null;
const T = ui.today();
const { addDays } = await import('../public/js/core/dates.js');

test('the page: Money’s tile and Payoff’s link open it; type an amount and see the pick, the others and why', async () => {
  const now = Date.now();
  const A = (id, name, balance, tx = []) => ({ id, name, org: 'Bank', conn: 'C', balance, balanceDate: now, tx });
  const rec = (id, x) => ({ id, table: 'accounts', data: cleanCard({ apr: '19.99', minPayment: '40', dueDay: 21, accountId: 'b', ...x }, T).record });
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, {
    screen: 'money', helper: false, synced: true, firstRun: false, bills: [], cash: [], checks: [], paychecks: {},
    settings: { home: { timeZone: 'America/New_York' }, pay: { frequency: 'biweekly', lastPaid: addDays(T, -7), deposits: [{ id: 'b', name: 'Checking', daysBefore: 0, fixed: null }] } },
    cards: [rec('v', { name: 'Visa card', limit: '2500' }), rec('k', { name: 'Kohl’s card', apr: '29.99', limit: '800', storeName: 'Kohl’s', storePct: '15' })],
    bankAt: now, bankState: { connected: true, ready: true, status: 'ok' },
    bankSnap: { v: 1, fetchedAt: now, errors: [], accounts: [A('chk', 'Checking', 3000), A('cv', 'Visa', -1300), A('ck', 'Kohls', 0)] },
    bankLinks: { chk: { to: 'dep:b' }, cv: { to: 'card:v' }, ck: { to: 'card:k' } },
  });
  assert.match(money.moneyHtml(), /data-act="wcOpen"><svg[\s\S]*?<span class="tt">Which card\?<\/span><span class="small">For something you’re buying<\/span>/);
  await view.wcAct('wcOpen', {}, { st, go: (s) => { st.screen = s; }, render() {} });
  assert.equal(st.screen, 'whichCard');
  const draw = () => router.draw ? money.section.screens.whichCard.draw() : '';
  let h = draw();
  assert.match(h, /How much is it\?[\s\S]*Where are you buying it\?[\s\S]*Kohl’s[\s\S]*Somewhere else[\s\S]*By months[\s\S]*By amount[\s\S]*8 months/);
  assert.match(h, /Type how much it costs to see which card to use\./);
  st.wc.amt = '700'; h = draw();
  assert.match(h, /Use this card<\/p>\s*<strong class="big">Visa card<\/strong>/);
  assert.match(h, /Your other cards[\s\S]*Kohl’s card[\s\S]*Costs about \$\d+ more/);
  assert.match(h, /First payment [A-Z][a-z]{2} \d\d\/\d\d from Checking: about \$[\d,]+ left that day/);
  assert.match(h, /Everyday spending[\s\S]*Checking[\s\S]*\$0 a week[\s\S]*data-act="wcWeeklyEdit"/);
  st.wc.store = 'Kohl’s'; h = draw();
  assert.match(h, /<strong class="big">Kohl’s card<\/strong>\s*<p style="margin:0">15% off at Kohl’s saves \$105\.<\/p>/);
  // Her own weekly amount wins, and is saved with her settings.
  const io = { st, accounts: () => ({ b: { id: 'b', weekly: 0 } }), today: () => T, saveWeekly: async (id, v) => { st.settings.everyday = { [id]: v }; }, toast() {}, render() {} };
  await view.wcAct('wcWeeklyEdit', { id: 'b' }, io);
  st.wc.weeklyText = '150';
  await view.wcAct('wcWeeklySave', { id: 'b' }, io);
  h = draw();
  assert.match(h, /You typed this[\s\S]*\$150 a week/);
  assert.match(money.payoffPageHtml(), /data-act="wcOpen">Which card should I use\?<\/button>/);
  // A helper's phone: no balances, so room and the $200 aren't checked, and it says why.
  st.helper = true; h = draw();
  assert.match(h, /Room isn’t checked: your bank’s balances aren’t on this phone yet\./);
  assert.match(h, /The \$200 isn’t checked on this phone: her bank balances are on her phones only\./);
  assert.doesNotMatch(h, /Everyday spending/);
});
