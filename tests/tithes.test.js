import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  titheYearOf, titheYear, planDays, defaultHolyDay, expenseChoices, atFeast, planFor, emptyPlan, catDollars, feastPlanned,
  unassigned, pctOf, addCat, renameCat, setCat, setTotal, removeCat, canRemove, isOffering, offeringDay, offeringId, withDay, feastBudget, UNCAT, titheSummary, splitExpense, spentBy, usualSecond, projectPlan,
  feastCountdown, newYearNotice, cleanExpense, groupId, OTHER, holyPlanTotal, pctText,
} from '../public/js/core/tithes.js';

test('tithe years: the day after one Last Great Day through the next', () => {
  // COGWA: Last Great Day 10/03/2026 and 10/23/2027.
  assert.deepEqual(titheYear(2027), { year: 2027, start: '2026-10-04', end: '2027-10-23', estimated: false });
  assert.equal(titheYearOf('2026-10-03').year, 2026); // the Last Great Day itself is the old year
  assert.equal(titheYearOf('2026-10-04').year, 2027);
  assert.equal(titheYearOf('2026-11-28').year, 2027);
  assert.equal(titheYearOf('2027-10-23').year, 2027);
  assert.equal(titheYearOf('2027-10-24').year, 2028);
  assert.equal(titheYearOf('2027-12-31').year, 2028);
  assert.equal(titheYear(2030).estimated, true); // past COGWA's published years
});

test('planned holy days: Unleavened Bread is one, the Feast includes the Last Great Day', () => {
  const d = planDays(2027);
  assert.deepEqual(d.map((h) => h.key), ['passover', 'ub1', 'pentecost', 'trumpets', 'atonement', 'tabernacles']);
  const f = d.find((h) => h.key === 'tabernacles');
  assert.equal(f.date, '2027-10-16'); assert.equal(f.end, '2027-10-23');
  assert.equal(d.find((h) => h.key === 'ub1').end, '2027-04-28');
  assert.equal(groupId('2027-lgd'), '2027-tabernacles');
  assert.equal(groupId('2027-ub7'), '2027-ub1');
});

test('which holy day an expense goes with', () => {
  assert.equal(defaultHolyDay('2026-12-01'), '2027-tabernacles'); // nothing on: the coming Feast
  assert.equal(defaultHolyDay('2027-04-24'), '2027-ub1'); // during Unleavened Bread
  assert.equal(defaultHolyDay('2027-10-25'), '2027-tabernacles'); // 2 days after the Last Great Day
  assert.equal(defaultHolyDay('2027-10-28'), '2028-tabernacles');
  assert.equal(expenseChoices('2027-10-30')[0].id, '2027-tabernacles'); // late receipts
  assert.ok(!expenseChoices('2027-11-10').some((h) => h.id === '2027-tabernacles'));
  assert.equal(atFeast('2027-10-14')?.id, '2027-tabernacles');
  assert.equal(atFeast('2027-10-13'), null);
  assert.equal(atFeast('2027-10-25')?.id, '2027-tabernacles');
});

const dollars = (feast) => Object.fromEntries(catDollars(feast).filter((c) => c.dollars).map((c) => [c.id, c.dollars]));
const cat = (id, name, amount = 0, percent = 0) => ({ id, name, amount, percent });

test('plan: her categories, the Feast budget, and percentages that follow it', () => {
  const p = emptyPlan(2027);
  assert.deepEqual(p.feast.cats.map((c) => c.name), ['Lodging', 'Food', 'Travel', 'Entertainment', 'Gifts', 'Offering', 'Donate', 'Other']);
  const a = addCat(p, 'Souvenirs');
  assert.deepEqual(a.plan.feast.cats.slice(-2).map((c) => c.name), ['Souvenirs', 'Other']); // Other stays last
  assert.match(addCat(a.plan, 'souvenirs').error, /already/);
  assert.match(addCat(p, 'uncategorized').error, /already/);
  assert.match(addCat(p, '  ').error, /name/);
  assert.match(removeCat(p, OTHER).error, /Other always stays/);
  assert.match(removeCat(p, 'offering').error, /Offering always stays/);
  assert.deepEqual([canRemove(p, 'donate'), canRemove(p, 'offering'), canRemove(a.plan, a.id)], [true, false, true]);
  assert.equal(renameCat(a.plan, a.id, 'Keepsakes').plan.feast.cats.find((c) => c.id === a.id).name, 'Keepsakes');
  let full = p; for (const n of ['A', 'B', 'C', 'D']) full = addCat(full, n).plan;
  assert.match(addCat(full, 'E').error, /12/);
  // Lodging is 40% and Food $900: only Lodging follows the total.
  let q = setCat(setCat(setTotal(p, 2000).plan, 'lodging', 'pct', 40).plan, 'food', 'amt', 900.5).plan;
  assert.deepEqual(dollars(q.feast), { lodging: 800, food: 900.5 });
  assert.equal(feastPlanned(q.feast), 2000); assert.equal(unassigned(q.feast), 299.5); assert.equal(unassigned(q.feast, 'food'), 1200);
  q = setTotal(q, 1000).plan;
  assert.deepEqual(dollars(q.feast), { lodging: 400, food: 900.5 });
  assert.equal(unassigned(q.feast), -300.5); // more than the budget: said in red, still saved
  assert.equal(pctOf(1000, 57.14), 5.7); assert.equal(pctText(60.88), '60.9%');
  // Percentages adding up to 100% add up to the cent.
  q = setTotal(p, 1000).plan;
  for (const [id, v] of [['lodging', 33.3], ['food', 33.3], ['travel', 33.4]]) q = setCat(q, id, 'pct', v).plan;
  assert.equal(unassigned(setTotal(q, 100.01).plan.feast), 0);
  // A year with no plan copies the year before.
  const next = planFor(2028, { 2027: q });
  assert.equal(next.copied, 2027); assert.equal(next.year, 2028); assert.equal(next.feast.total, 1000);
  assert.equal(planFor(2028, {}).copied, undefined);
  assert.equal(setCat(next, 'food', 'pct', 10).plan.copied, undefined); // changing it makes it her own
  const plan = { ...setTotal(emptyPlan(2027), 1000).plan, amounts: { passover: 40, ub1: 60, pentecost: 60, trumpets: 40, atonement: 20 } };
  assert.equal(holyPlanTotal(plan), 1220);
});

test('a plan saved before 0.70.0 keeps every dollar, and gets Offering and Donate before Other', () => {
  const old = { year: 2027, amounts: {}, feast: { mode: 'dollars', total: 55, cats: [cat('lodging', 'Lodging', 1400.25), cat('food', 'Food', 900, 12), cat('other', 'Other', 100)] } };
  const p = planFor(2027, { 2027: old });
  assert.deepEqual(dollars(p.feast), { lodging: 1400.25, food: 900, other: 100 });
  assert.equal(p.feast.total, 2400.25); assert.equal(unassigned(p.feast), 0);
  assert.deepEqual(p.feast.cats.map((c) => [c.name, c.by]), [['Lodging', 'amt'], ['Food', 'amt'], ['Offering', 'pct'], ['Donate', 'pct'], ['Other', 'amt']]);
  // By percent: the same shares of the same total, the last cent on the largest as before.
  const pct = planFor(2027, { 2027: { year: 2027, feast: { mode: 'percent', total: 100.01, cats: [cat('lodging', 'Lodging', 7, 33.3), cat('food', 'Food', 7, 33.3), cat('other', 'Other', 0, 33.4)] } } });
  assert.deepEqual(dollars(pct.feast), { lodging: 33.3, food: 33.3, other: 33.41 });
  assert.equal(pct.feast.total, 100.01);
  // Some of it not given to a category yet: Uncategorized, and the total is the same.
  const some = planFor(2027, { 2027: { year: 2027, feast: { mode: 'percent', total: 2000, cats: [cat('lodging', 'Lodging', 0, 40), cat('other', 'Other')] } } });
  assert.equal(some.feast.total, 2000); assert.equal(unassigned(some.feast), 1200);
  // Her own Offering, whatever its id or capitals, isn't doubled.
  const own = planFor(2027, { 2027: { year: 2027, feast: { mode: 'dollars', total: 0, cats: [cat('cat-2', 'OFFERING', 50), cat('donate', 'Charity', 20), cat('other', 'Other')] } } });
  assert.deepEqual(own.feast.cats.map((c) => c.name), ['OFFERING', 'Charity', 'Other']);
  assert.equal(offeringId(own.feast.cats), 'cat-2'); assert.equal(isOffering('cat-2', own.feast.cats), true);
  // Already 12: both still go in, and she can't add a 15th.
  const twelve = planFor(2027, { 2027: { year: 2027, feast: { mode: 'dollars', total: 0, cats: [...Array.from({ length: 11 }, (_, i) => cat('c' + i, 'C' + i, 10)), cat('other', 'Other')] } } });
  assert.equal(twelve.feast.cats.length, 14); assert.match(addCat(twelve, 'More').error, /12/);
  // Saved and read again it's the same, and a removed Donate stays removed.
  assert.deepEqual(planFor(2027, { 2027: structuredClone(p) }), p);
  assert.ok(!planFor(2027, { 2027: removeCat(p, 'donate').plan }).feast.cats.some((c) => c.id === 'donate'));
});

test('spending by category: Uncategorized has what isn’t assigned and categories with no budget', () => {
  const plan = setCat(setCat(setTotal(emptyPlan(2027), 1000).plan, 'lodging', 'pct', 60).plan, 'food', 'amt', 100).plan;
  const e = (catId, amount, over = 0) => ({ holyDayId: '2027-tabernacles', catId, amount, over });
  const b = feastBudget(plan.feast, [e('lodging', 500), e('food', 120), e('gifts', 40), e('gone', 10), e(UNCAT, 5), e('', 1), e('food', 30, 30), { holyDayId: '2027-passover', catId: '', amount: 99, over: 0 }], 2027);
  assert.deepEqual([b.planned, b.spent, b.left, b.over, b.short], [1000, 676, 324, 0, 0]);
  assert.deepEqual(b.cats.map((c) => [c.id, c.spent, c.planned, c.over]), [['lodging', 500, 600, 0], ['food', 120, 100, 20]]);
  assert.deepEqual([b.uncat.planned, b.uncat.spent], [300, 56]);
  assert.equal(b.none.find((c) => c.id === 'gifts').spent, 40);
  const over = feastBudget(setTotal(plan, 158).plan.feast, [e('lodging', 676)], 2027);
  assert.equal(over.over, 518); assert.equal(over.short, 36.8);
  assert.equal(feastBudget(emptyPlan(2027).feast, [e('food', 20)], 2027).over, 0); // no budget set yet
});

test('an Offering is for the first holy day or the Last Great Day', () => {
  const cats = emptyPlan(2027).feast.cats, x = { date: '2027-10-16', holyDayId: '2027-tabernacles', catId: 'offering', amount: 50 };
  assert.deepEqual([offeringDay('2027-10-16'), offeringDay('2027-10-23'), offeringDay('2027-10-18')], ['first', 'lgd', '']);
  assert.equal(cleanExpense(x, 100, cats).error, 'Pick First holy day or Last Great Day.');
  assert.equal(cleanExpense({ ...x, hd: 'lgd' }, 100, cats).record.hd, 'lgd');
  assert.equal('hd' in cleanExpense({ ...x, catId: 'food', hd: 'lgd' }, 100, cats).record, false);
  assert.equal(withDay('Offering', 'first'), 'Offering · First holy day'); assert.equal(withDay('Food'), 'Food');
});

const pc = (payday, total) => ({ payday, total });
const SETUP = { since: '2026-11-28', secondNow: 310, firstPaid: 480, counted: ['2026-11-27'] };

test('balance: what she had, plus each paycheck, minus what she spent', () => {
  const paychecks = [pc('2026-11-27', 1200), pc('2026-12-11', 1200), pc('2026-12-25', 1250.55), { payday: '2027-01-08', total: undefined }];
  const expenses = [{ holyDayId: '2027-passover', catId: '', amount: 30, over: 0 }];
  const s = titheSummary({ today: '2027-01-02', setup: SETUP, paychecks, expenses });
  assert.equal(s.year, 2027);
  assert.equal(s.started, 310); assert.equal(s.carried, null); // started this year
  assert.equal(s.saved, 245.06); // 11/27 was already counted; 120 + 125.06
  assert.equal(s.spent, 30);
  assert.equal(s.balance, 525.06);
  // First tithe counts only what she records (Jen, Nov 29); paychecks make it due, not paid.
  assert.equal(s.firstPaid, 480);
  assert.equal(s.firstDue, 245.06); assert.equal(s.firstLeft, 245.06);
  const paid = titheSummary({ today: '2027-01-02', setup: SETUP, paychecks, expenses, firstPayments: [{ date: '2026-12-13', amount: 120 }, { date: '2026-09-30', amount: 99 }] });
  assert.equal(paid.firstPaid, 600); // last tithe year's $99 doesn't count
  assert.equal(paid.firstLeft, 125.06);
});

test('carry-over: the balance on the Last Great Day; first tithe starts again', () => {
  const paychecks = [pc('2026-12-11', 1000), pc('2027-10-15', 1000), pc('2027-10-29', 1000)];
  const expenses = [
    { date: '2027-10-20', holyDayId: '2027-tabernacles', catId: 'food', amount: 300, over: 0 },
    { date: '2027-10-25', holyDayId: '2027-tabernacles', catId: 'gifts', amount: 50, over: 20 }, // logged late, $20 her own
    { date: '2027-11-01', holyDayId: '2028-tabernacles', catId: 'lodging', amount: 25, over: 0 }, // booked ahead
  ];
  const s = titheSummary({ today: '2027-11-02', setup: { since: '2026-11-28', secondNow: 310, firstPaid: 0, counted: [] }, paychecks, expenses });
  assert.equal(s.year, 2028);
  assert.equal(s.carried, 310 + 200 - 330); // late Feast expense counts in 2027
  assert.equal(s.saved, 100); assert.equal(s.spent, 25); assert.equal(s.own, 0);
  assert.equal(s.firstPaid, 0); assert.equal(s.firstLeft, 100); // starts again; nothing recorded yet
  assert.equal(s.balance, 180 + 100 - 25);
  const y27 = titheSummary({ today: '2027-10-23', setup: { since: '2026-11-28', secondNow: 310, firstPaid: 0, counted: [] }, paychecks, expenses });
  assert.equal(y27.own, 20);
  assert.equal(y27.ahead, 25);
  // Started this year, then logged last year's Feast late: it still comes off.
  const late = titheSummary({ today: '2027-10-30', setup: { since: '2027-10-28', secondNow: 500, counted: [] }, paychecks: [], expenses: [{ date: '2027-10-29', holyDayId: '2027-tabernacles', amount: 40, over: 0 }] });
  assert.equal(late.balance, 460);
  assert.equal(newYearNotice('2027-10-24', { since: '2026-11-28' }).year, 2028);
  assert.equal(newYearNotice('2027-11-01', { since: '2026-11-28' }), null);
  assert.equal(newYearNotice('2027-10-24', { since: '2027-10-24' }), null);
  assert.equal(newYearNotice('2027-10-24', null), null);
});

test('going over: the extra is from her own money, never blocked', () => {
  assert.deepEqual(splitExpense(100, 60), { over: 40, fromTithe: 60, leftAfter: 0 });
  assert.deepEqual(splitExpense(25.5, 612), { over: 0, fromTithe: 25.5, leftAfter: 586.5 });
  assert.deepEqual(splitExpense(10, -5), { over: 10, fromTithe: 0, leftAfter: 0 });
  const r = cleanExpense({ date: '2027-10-18', holyDayId: '2027-lgd', catId: 'food', amount: '45.20', note: ' supper ' }, 30).record;
  assert.deepEqual(r, { date: '2027-10-18', holyDayId: '2027-tabernacles', catId: 'food', amount: 45.2, over: 15.2, note: 'supper' });
  assert.equal(cleanExpense({ date: '2027-04-01', holyDayId: '2027-passover', catId: 'food', amount: 20 }, 100).record.catId, ''); // categories are for the Feast
  assert.match(cleanExpense({ holyDayId: '2027-passover', amount: 0 }, 100).error, /how much/);
  const sb = spentBy([r, { holyDayId: '2027-tabernacles', catId: '', amount: 10, over: 0 }], 2027);
  assert.deepEqual(sb.byCat, { food: 30, [UNCAT]: 10 });
  assert.equal(sb.byDay['2027-tabernacles'], 40);
});

test('will I have enough: paydays before each holy day, minus what is planned earlier', () => {
  assert.equal(usualSecond([pc('2026-11-13', 1000), pc('2026-11-27', 1200), pc('2026-12-11', 1400), pc('2026-10-30', 100)]), 120);
  assert.equal(usualSecond([]), null);
  const pay = { frequency: 'biweekly', lastPaid: '2026-11-27' };
  const plan = setTotal({ ...emptyPlan(2027), amounts: { passover: 40, ub1: 60, pentecost: 60, trumpets: 40, atonement: 20 } }, 3200).plan;
  const p = projectPlan({ today: '2026-12-01', balance: 500, plan, expenses: [], pay, usual: 100, recorded: [] });
  const pass = p.rows.find((r) => r.key === 'passover');
  // Paydays 12/11/2026 through 04/16/2027 before Passover (04/21/2027): 10.
  assert.equal(pass.have, 500 + 10 * 100);
  assert.equal(p.feast.earlier, 220);
  // Paydays before the Feast (10/16/2027): 12/11 … 10/15 = 23.
  assert.equal(p.feast.have, 500 + 23 * 100 - 220);
  assert.equal(p.notPlanned, p.feast.have - 3200);
  // Too much planned: the Feast comes up short.
  const big = projectPlan({ today: '2026-12-01', balance: 0, plan: setTotal(plan, 9000).plan, expenses: [], pay, usual: 100 });
  assert.ok(big.notPlanned < 0); assert.equal(big.feast.short, -big.notPlanned);
  // No pay schedule or paychecks yet: just the balance.
  assert.equal(projectPlan({ today: '2026-12-01', balance: 500, plan, expenses: [], pay: null, usual: null }).feast.have, 280);
  // Spent counts against the plan; past holy days drop out.
  const later = projectPlan({ today: '2027-05-01', balance: 900, plan, expenses: [{ holyDayId: '2027-pentecost', amount: 20, over: 0 }], pay: null, usual: null });
  assert.equal(later.rows.find((r) => r.key === 'passover').past, true);
  assert.equal(later.rows.find((r) => r.key === 'pentecost').left, 40);
  assert.equal(later.feast.earlier, 40 + 40 + 20);
});

test('Feast countdown', () => {
  assert.deepEqual(feastCountdown('2026-11-28'), { at: false, feast: planDays(2027).find((h) => h.key === 'tabernacles'), days: 322 });
  const at = feastCountdown('2027-10-18');
  assert.equal(at.at, true); assert.equal(at.day, 3);
  assert.equal(feastCountdown('2027-10-15').day, 0); // traveling, the day before
  assert.equal(feastCountdown('2027-10-24').feast.year, 2028); // over: the next Feast
});
