import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  titheYearOf, titheYear, planDays, defaultHolyDay, expenseChoices, atFeast, planFor, emptyPlan, catDollars, feastPlanned,
  percentLeft, addCat, renameCat, setCat, removeCat, setMode, titheSummary, splitExpense, spentBy, usualSecond, projectPlan,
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

test('plan: a copy of last year, categories, dollars and percent', () => {
  const p = emptyPlan(2027);
  assert.equal(p.feast.cats.at(-1).id, OTHER);
  const a = addCat(p, 'Offering');
  assert.equal(a.plan.feast.cats.at(-1).id, OTHER); // Other stays last
  assert.equal(a.plan.feast.cats.at(-2).name, 'Offering');
  assert.match(addCat(a.plan, 'offering').error, /already/);
  assert.match(addCat(p, '  ').error, /name/);
  assert.match(removeCat(p, OTHER).error, /Other/);
  assert.equal(renameCat(a.plan, a.id, 'Church offering').plan.feast.cats.find((c) => c.id === a.id).name, 'Church offering');
  let q = setCat(setCat(p, 'lodging', 1400).plan, 'food', 900.5).plan;
  assert.equal(feastPlanned(q.feast), 2300.5);
  // To percent: shares of the total; back to dollars gives the same.
  const pc = setMode(q, 'percent').plan;
  assert.equal(pc.feast.total, 2300.5);
  assert.equal(pctText(pc.feast.cats.find((c) => c.id === 'lodging').percent), '60.9%');
  assert.equal(percentLeft(pc.feast), 0);
  const back = setMode(pc, 'dollars').plan; // and back: the same dollars as before
  assert.deepEqual(back.feast.cats.map((c) => c.amount), q.feast.cats.map((c) => c.amount));
  assert.equal(feastPlanned(back.feast), 2300.5);
  q = setCat({ ...pc, feast: { ...pc.feast, total: 1000 } }, 'lodging', 33.3).plan;
  q = setCat(setCat(q, 'food', 33.3).plan, 'travel', 33.4).plan;
  assert.equal(percentLeft(q.feast), 0);
  const d = catDollars(q.feast);
  assert.equal(Math.round(d.reduce((s, c) => s + c.dollars, 0) * 100) / 100, 1000); // adds up to the cent
  assert.equal(feastPlanned(q.feast), 1000);
  // A year with no plan copies the year before.
  const next = planFor(2028, { 2027: q });
  assert.equal(next.copied, 2027); assert.equal(next.year, 2028); assert.equal(next.feast.total, 1000);
  assert.equal(planFor(2028, {}).copied, undefined);
  assert.equal(setCat(next, 'food', 10).plan.copied, undefined); // changing it makes it her own
  const plan = { ...emptyPlan(2027), amounts: { passover: 40, ub1: 60, pentecost: 60, trumpets: 40, atonement: 20 } };
  assert.equal(holyPlanTotal(setCat(plan, 'lodging', 1000).plan), 1220);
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
  assert.deepEqual(sb.byCat, { food: 30, other: 10 });
  assert.equal(sb.byDay['2027-tabernacles'], 40);
});

test('will I have enough: paydays before each holy day, minus what is planned earlier', () => {
  assert.equal(usualSecond([pc('2026-11-13', 1000), pc('2026-11-27', 1200), pc('2026-12-11', 1400), pc('2026-10-30', 100)]), 120);
  assert.equal(usualSecond([]), null);
  const pay = { frequency: 'biweekly', lastPaid: '2026-11-27' };
  const plan = setCat({ ...emptyPlan(2027), amounts: { passover: 40, ub1: 60, pentecost: 60, trumpets: 40, atonement: 20 } }, 'lodging', 3200).plan;
  const p = projectPlan({ today: '2026-12-01', balance: 500, plan, expenses: [], pay, usual: 100, recorded: [] });
  const pass = p.rows.find((r) => r.key === 'passover');
  // Paydays 12/11/2026 through 04/16/2027 before Passover (04/21/2027): 10.
  assert.equal(pass.have, 500 + 10 * 100);
  assert.equal(p.feast.earlier, 220);
  // Paydays before the Feast (10/16/2027): 12/11 … 10/15 = 23.
  assert.equal(p.feast.have, 500 + 23 * 100 - 220);
  assert.equal(p.notPlanned, p.feast.have - 3200);
  // Too much planned: the Feast comes up short.
  const big = projectPlan({ today: '2026-12-01', balance: 0, plan: setCat(plan, 'lodging', 9000).plan, expenses: [], pay, usual: 100 });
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
