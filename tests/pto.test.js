import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accrualDates, ledger, balanceOn, summary, guessDays, planTotal, feastRange, hrs, parseHours, DEFAULT_SETUP } from '../public/js/core/pto.js';
import { holyDaysOf, estimateYear, comingFeast, PUBLISHED_THROUGH } from '../public/js/core/holydays.js';
import { isWorkday, almanac } from '../public/js/core/work.js';
import { weekday } from '../public/js/core/dates.js';

const setup = (o) => ({ ...DEFAULT_SETUP, startDate: '2026-11-28', startHours: 4600, ...o });
const PAY = { frequency: 'biweekly', lastPaid: '2026-11-27' };

test('hours: two decimals, plain words', () => {
  assert.equal(hrs(4600), '46 hrs');
  assert.equal(hrs(650), '6.5 hrs');
  assert.equal(hrs(667), '6.67 hrs');
  assert.equal(hrs(100), '1 hr');
  assert.equal(parseHours('6.67'), 667);
  assert.equal(parseHours('80'), 8000);
  assert.equal(parseHours('6.678'), null);
  assert.equal(parseHours('abc'), null);
});

test('monthly on the last day follows month ends and leap years', () => {
  const d = accrualDates(setup({ method: 'monthly', monthDay: -1 }), null, '2027-12-01', '2028-03-31');
  assert.deepEqual(d, ['2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31']);
  const d2 = accrualDates(setup({ method: 'monthly', monthDay: -1 }), null, '2027-02-01', '2027-02-28');
  assert.deepEqual(d2, ['2027-02-28']);
});

test('every paycheck uses her pay schedule', () => {
  const d = accrualDates(setup({ method: 'paycheck' }), PAY, '2026-11-28', '2027-01-10');
  assert.deepEqual(d, ['2026-12-11', '2026-12-25', '2027-01-08']);
  assert.deepEqual(accrualDates(setup({ method: 'paycheck' }), null, '2026-11-28', '2027-01-10'), []);
});

test('balance: start, plus what builds up, minus days off that have arrived', () => {
  const s = setup({ method: 'paycheck', hoursEach: 308, yearEnd: 'carry' });
  const used = [{ date: '2026-12-15', hours: 800, groupId: 'g' }];
  assert.equal(balanceOn(s, { pay: PAY, used }, '2026-11-28'), 4600);
  assert.equal(balanceOn(s, { pay: PAY, used }, '2026-12-11'), 4908);
  assert.equal(balanceOn(s, { pay: PAY, used }, '2026-12-15'), 4108);
  // Time off logged on her start day, after she typed her hours, comes off.
  assert.equal(balanceOn(s, { pay: PAY, used: [{ date: '2026-11-28', hours: 200 }] }, '2026-11-28'), 4400);
  // A day logged before her starting balance is already in it.
  assert.equal(balanceOn(s, { pay: PAY, used: [{ date: '2026-11-20', hours: 800 }] }, '2026-11-28'), 4600);
});

test('Dec 31: unused time off goes away (default), then Jan 1 adds the new year', () => {
  const s = setup({ method: 'yearly', hoursEach: 8000 });
  const rows = ledger(s, { used: [], to: '2027-01-01' });
  assert.deepEqual(rows.map((r) => [r.date, r.kind, r.hours, r.balance]), [
    ['2026-11-28', 'start', 4600, 4600], ['2027-01-01', 'yearEnd', -4600, 0], ['2027-01-01', 'accrual', 8000, 8000],
  ]);
});

test('carry over, with and without a most', () => {
  const opts = { used: [], to: '2027-01-01' };
  assert.equal(balanceOn(setup({ yearEnd: 'carry', carryMax: null, hoursEach: 8000 }), opts, '2027-01-01'), 12600);
  assert.equal(balanceOn(setup({ yearEnd: 'carry', carryMax: 4000, hoursEach: 8000 }), opts, '2027-01-01'), 12000);
});

test('holy days: COGWA dates as published, and the Feast on the Hebrew calendar', () => {
  const y27 = Object.fromEntries(holyDaysOf(2027).map((h) => [h.key, h]));
  assert.equal(y27.tabernacles.date, '2027-10-16');
  assert.equal(y27.tabernacles.end, '2027-10-22');
  assert.equal(y27.lgd.date, '2027-10-23');
  assert.equal(y27.pentecost.date, '2027-06-13');
  assert.equal(y27.tabernacles.estimated, false);
  // Every published year matches the Hebrew calendar, Pentecost included (COGWA's count).
  for (let y = 2026; y <= PUBLISHED_THROUGH; y++) {
    const pub = Object.fromEntries(holyDaysOf(y).map((h) => [h.key, h.date]));
    assert.deepEqual(estimateYear(y), pub, `year ${y}`);
  }
  // Later years are worked out and marked estimated. Pentecost is always a Sunday.
  for (let y = PUBLISHED_THROUGH + 1; y <= 2031; y++) {
    const list = holyDaysOf(y);
    assert.ok(list.every((h) => h.estimated));
    assert.equal(weekday(list.find((h) => h.key === 'pentecost').date), 0);
  }
});

test('the coming Feast moves to next year the day after the Last Great Day', () => {
  assert.equal(comingFeast('2026-11-28').start, '2027-10-16');
  assert.equal(comingFeast('2027-10-23').start, '2027-10-16');
  assert.equal(comingFeast('2027-10-24').start, '2028-10-05');
});

const T = [{ id: 'A', start: '07:00', end: '15:30', days: [1, 2, 3, 4, 5] }, { id: 'D', start: '11:00', end: '20:00', days: [2, 3, 4, 5, 6] }];

test('workdays: the week\'s schedule, else her usual one; holidays are never workdays', () => {
  const o = { templates: T, weeks: {}, usualId: 'A', holidays: ['2026-12-25'] };
  assert.equal(isWorkday('2026-12-21', o), true);   // Monday
  assert.equal(isWorkday('2026-12-26', o), false);  // Saturday
  assert.equal(isWorkday('2026-12-25', o), false);  // company holiday
  assert.equal(isWorkday('2026-12-26', { ...o, weeks: { '2026-12-20': { templateId: 'D' } } }), true);
  assert.equal(isWorkday('2026-12-21', { ...o, weeks: { '2026-12-20': { templateId: 'D' } } }), false);
});

test('a range over a weekend: only work days use time off', () => {
  const days = guessDays('2026-12-18', '2026-12-22', (d) => isWorkday(d, { templates: T, usualId: 'A' }));
  assert.deepEqual(days.map((d) => d.work), [true, false, false, true, true]);
  assert.equal(planTotal(days, 800).text, '3 work days · 24 hrs');
  assert.equal(planTotal([{ date: '2026-12-18', work: true }], 800, 200).text, '1 work day · 2 hrs');
});

test('by the Feast: what builds up before it, minus days before it, and what the Feast uses', () => {
  const s = setup({ method: 'paycheck', hoursEach: 308, yearEnd: 'carry' });
  const work = (d) => isWorkday(d, { templates: T, usualId: 'A' });
  const r = summary(s, { pay: PAY, used: [{ date: '2026-12-21', hours: 800, groupId: 'x' }], today: '2026-11-28', isWorkday: work });
  assert.equal(r.now, 4600);
  assert.equal(r.afterPlanned, 4600 + 308 - 800); // Dec 21: one paycheck (Dec 11) has built up
  assert.equal(r.feast.start, '2027-10-16');
  assert.equal(r.feast.planned, false);
  assert.equal(r.feast.workDays, 5); // Oct 16 (Sat) – 23 (Sat): Mon–Fri
  const paydaysBefore = accrualDates(s, PAY, '2026-11-29', '2027-10-15').length;
  assert.equal(r.feast.before, 4600 + paydaysBefore * 308 - 800);
  assert.equal(r.feast.left, r.feast.before - 4000);

  // Planned Feast time off with two travel days before: counted from the day before it starts.
  const range = feastRange(comingFeast('2026-11-28'), { before: 2 });
  assert.deepEqual(range, { first: '2027-10-14', last: '2027-10-23' });
  const feastDays = guessDays(range.first, range.last, work).filter((d) => d.work).map((d) => ({ date: d.date, hours: 800, groupId: 'f', holyDayId: '2027-tabernacles' }));
  const p = summary(s, { pay: PAY, used: feastDays, today: '2026-11-28', isWorkday: work });
  assert.equal(p.feast.planned, true);
  assert.equal(p.feast.firstDay, '2027-10-14');
  assert.equal(p.feast.workDays, 7);
  assert.equal(p.feast.uses, 5600);
});

test('short of the Feast: says how many hours short', () => {
  const r = summary(setup({ startHours: 800, method: 'yearly', hoursEach: 0 }), { today: '2026-11-28', isWorkday: (d) => weekday(d) > 0 && weekday(d) < 6 });
  assert.equal(r.feast.before, 0); // the Dec 31 reset
  assert.equal(r.feast.short, 4000);
});

test('sunset almanac: Fridays and holy-day evenings, with the stop time', () => {
  const rows = almanac('2027-09-27', 3, { sunsetFor: () => '19:00', bufferMinutes: 20, holyEves: [{ name: 'Feast of Trumpets', date: '2027-10-02' }] });
  assert.deepEqual(rows.map((r) => [r.date, r.what, r.stopBy]), [
    ['2027-10-01', 'Friday', '18:40'], ['2027-10-08', 'Friday', '18:40'], ['2027-10-15', 'Friday', '18:40'],
  ]); // Trumpets eve is that Friday, so it isn't listed twice
  const r2 = almanac('2027-10-04', 2, { sunsetFor: () => '19:00', bufferMinutes: 20, holyEves: [{ name: 'Day of Atonement', date: '2027-10-11' }] });
  assert.deepEqual(r2.map((r) => r.what), ['Friday', 'Day of Atonement begins', 'Friday']);
});

// Rates with their start days (Jen, Nov 29): a raise counts from its day; earlier hours keep theirs.
import { saveSetup, ratesOf, rateOn, balanceOn as balOn } from '../public/js/core/pto.js';
test('a new rate starts on its own day; hours before it keep the old rate', () => {
  const month = (h) => ({ method: 'monthly', monthDay: 1, hoursEach: h, fullDayHours: 800, yearEnd: 'carry', carryMax: null });
  const first = saveSetup(null, { ...month(500), from: '2026-01-10', nowHours: 1000, nowWas: null }, '2026-01-10');
  assert.equal(first.restart, true);
  assert.deepEqual(ratesOf(first.setup), [{ from: '2026-01-10', method: 'monthly', monthDay: 1, hoursEach: 500 }]);
  // On Apr 20 she enters a raise that started Mar 15 (her anniversary). The count doesn't restart.
  const now = balOn(first.setup, {}, '2026-04-20'); // 10 + 5 (Feb 1) + 5 (Mar 1) + 5 (Apr 1)
  assert.equal(now, 2500);
  const raise = saveSetup(first.setup, { ...month(700), from: '2026-03-15', nowHours: now, nowWas: now }, '2026-04-20');
  assert.equal(raise.restart, false);
  assert.equal(raise.setup.startDate, '2026-01-10');
  assert.equal(balOn(raise.setup, {}, '2026-04-20'), 2700); // Apr 1 now counts 7
  assert.equal(balOn(raise.setup, {}, '2026-02-15'), 1500); // Feb keeps 5
  assert.equal(rateOn(raise.setup, '2026-05-01').hoursEach, 700);
  // Saving again with nothing changed adds no rate; a rate can't start before the count did.
  assert.equal(ratesOf(saveSetup(raise.setup, { ...month(700), from: '2026-04-20', nowHours: 2700, nowWas: 2700 }, '2026-04-20').setup).length, 2);
  assert.ok(saveSetup(raise.setup, { ...month(700), from: '2025-12-01', nowHours: 2700, nowWas: 2700 }, '2026-04-20').error);
  // Typing a different number now (her pay stub) starts the count again from today, rates kept.
  const fix = saveSetup(raise.setup, { ...month(700), from: '2026-04-20', nowHours: 3000, nowWas: 2700 }, '2026-04-20');
  assert.equal(fix.restart, true);
  assert.equal(balOn(fix.setup, {}, '2026-05-01'), 3700);
});
test('a setup saved before rates existed still counts the same', () => {
  const old = { method: 'monthly', monthDay: 1, hoursEach: 500, startHours: 0, startDate: '2026-01-10', fullDayHours: 800, yearEnd: 'carry', carryMax: null };
  assert.equal(balOn(old, {}, '2026-03-02'), 1000);
});
test('a raise entered ahead of time stays when she changes today’s rate', () => {
  const base = { method: 'monthly', monthDay: 1, fullDayHours: 800, yearEnd: 'carry', carryMax: null };
  const a = saveSetup(null, { ...base, hoursEach: 500, from: '2026-01-10', nowHours: 0, nowWas: null }, '2026-01-10').setup;
  const b = saveSetup(a, { ...base, hoursEach: 700, from: '2026-06-01', nowHours: 0, nowWas: 0 }, '2026-01-10').setup;
  const c = saveSetup(b, { ...base, hoursEach: 600, from: '2026-02-01', nowHours: 0, nowWas: 0 }, '2026-01-10').setup;
  assert.deepEqual(ratesOf(c).map((r) => [r.from, r.hoursEach]), [['2026-01-10', 500], ['2026-02-01', 600], ['2026-06-01', 700]]);
});
