import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanMed, runsOut, supplyLeft, refillStatus, addFill, buildRefillReminders, medOrder, perDayText, REFILL_TEXT } from '../public/js/core/meds.js';
import { cleanReading, cleanRange, against, alertText, recent, stats, latest } from '../public/js/core/sugar.js';
import { describe, mergeInto, recentActivity, isLogged } from '../public/js/core/activity.js';

const NY = 'America/New_York';
const med = (o) => ({ name: 'Allergy tablet 10 mg', how: '1 at bedtime', perDay: 1, supply: 30, fills: [], remindDays: 7, asNeeded: false, stopped: false, ...o });

test('refills: runs out the day the last fill is used up', () => {
  assert.equal(runsOut(med({ fills: [{ date: '2026-11-04', qty: 30 }] })), '2026-12-04');
  assert.equal(runsOut(med({ perDay: 2, fills: [{ date: '2026-11-07', qty: 140 }] })), '2027-01-16');
  // ½ a day: 30 tablets last 60 days
  assert.equal(runsOut(med({ perDay: 0.5, fills: [{ date: '2026-01-01', qty: 30 }] })), '2026-03-02');
  // an odd count with 2 a day: the last single tablet isn't a full day
  assert.equal(runsOut(med({ perDay: 2, fills: [{ date: '2026-12-01', qty: 31 }] })), '2026-12-16');
});

test('refills: an early refill adds to what was left', () => {
  const m = med({ fills: [{ date: '2026-11-01', qty: 30 }, { date: '2026-11-25', qty: 30 }] });
  assert.deepEqual(supplyLeft(m), { left: 36, from: '2026-11-25' }); // 6 left plus 30
  assert.equal(runsOut(m), '2026-12-31');
  // a late refill: none left over, so it starts again from the fill
  const late = med({ fills: [{ date: '2026-10-01', qty: 30 }, { date: '2026-11-20', qty: 30 }] });
  assert.equal(runsOut(late), '2026-12-20');
  // fills saved out of order are read in date order
  assert.equal(runsOut(med({ fills: [{ date: '2026-11-25', qty: 30 }, { date: '2026-11-01', qty: 30 }] })), '2026-12-31');
});

test('refills: month ends and leap years', () => {
  assert.equal(runsOut(med({ fills: [{ date: '2028-01-31', qty: 30 }] })), '2028-03-01'); // 2028 is a leap year
  assert.equal(runsOut(med({ fills: [{ date: '2027-01-31', qty: 30 }] })), '2027-03-02');
  assert.equal(runsOut(med({ perDay: 1, fills: [{ date: '2026-12-15', qty: 90 }] })), '2027-03-15');
});

test('refills: as needed, stopped or never filled has no date', () => {
  assert.equal(runsOut(med({ asNeeded: true, perDay: 0, fills: [{ date: '2026-11-01', qty: 30 }] })), null);
  assert.equal(runsOut(med({ stopped: true, fills: [{ date: '2026-11-01', qty: 30 }] })), null);
  assert.equal(runsOut(med({})), null);
  assert.equal(refillStatus(med({}), '2026-12-01').state, 'none');
});

test('refills: soon within her reminder days, out on the day', () => {
  const m = med({ fills: [{ date: '2026-11-04', qty: 30 }] }); // out 12/04
  assert.deepEqual(refillStatus(m, '2026-11-20'), { state: 'ok', out: '2026-12-04', daysLeft: 14 });
  assert.equal(refillStatus(m, '2026-11-27').state, 'soon');
  assert.equal(refillStatus(m, '2026-12-04').state, 'out');
  assert.equal(refillStatus(m, '2026-12-10').daysLeft, -6);
  assert.equal(refillStatus(addFill(m, '2026-12-04'), '2026-12-04').state, 'ok');
});

test('refill reminders: 9 am her time, generic words, never the name', () => {
  const meds = [
    { id: 'medAllergy0001', data: med({ fills: [{ date: '2026-11-04', qty: 30 }] }) },              // out 12/04 → 11/27
    { id: 'medFishOil0001', data: med({ name: 'Fish oil', perDay: 2, remindDays: 5, fills: [{ date: '2026-11-07', qty: 140 }] }) }, // out 1/16 → 1/11
    { id: 'medNoRemind001', data: med({ remindDays: null, fills: [{ date: '2026-11-04', qty: 30 }] }) },
    { id: 'medAsNeeded001', data: med({ asNeeded: true, perDay: 0, fills: [{ date: '2026-11-04', qty: 30 }] }) },
  ];
  const now = Date.parse('2026-11-20T12:00:00Z');
  const list = buildRefillReminders(meds, '2026-11-20', NY, now, 60);
  assert.deepEqual(list.map((r) => [new Date(r.at).toISOString(), r.text]), [
    ['2026-11-27T14:00:00.000Z', REFILL_TEXT],
    ['2027-01-11T14:00:00.000Z', REFILL_TEXT],
  ]);
  assert.ok(list.every((r) => !/Allergy|Fish/.test(r.text)));
  assert.match(list[0].tag, /^rx-medAllergy00-20261127$/);
  // only the next 30 days by default, and never one already past
  assert.equal(buildRefillReminders(meds, '2026-11-20', NY, now).length, 1);
  assert.equal(buildRefillReminders(meds, '2026-11-28', NY, Date.parse('2026-11-28T12:00:00Z')).length, 0);
  // the reminder text passes the Worker's generic-words check
  assert.match(REFILL_TEXT, /^[\w .,:;'!?()&/-]{1,120}$/);
});

test('medicines: cleaned from the form, and listed running-out first', () => {
  assert.equal(cleanMed({ name: '  ' }).error, 'Type the name of the medicine first.');
  assert.equal(cleanMed({ name: 'X', perDay: 0, supply: 30 }).error, 'Pick how many she takes a day.');
  const { med: m } = cleanMed({ name: ' Vitamin D ', perDay: '1.4', supply: '60', remindDays: 7, fills: [{ date: '2026-11-01', qty: 60 }, { date: 'bad', qty: 3 }] });
  assert.equal(m.name, 'Vitamin D'); assert.equal(m.perDay, 1.5); assert.equal(m.fills.length, 1);
  assert.equal(cleanMed({ name: 'Tylenol', asNeeded: true, supply: 100 }).med.remindDays, null);
  assert.equal(perDayText(0.5), '½'); assert.equal(perDayText(2.5), '2½'); assert.equal(perDayText(2), '2');
  const rows = [
    { id: 'a', data: med({ name: 'Zinc', fills: [{ date: '2026-11-01', qty: 90 }] }) },
    { id: 'b', data: med({ name: 'Allergy', fills: [{ date: '2026-11-01', qty: 30 }] }) },
    { id: 'c', data: med({ name: 'Old one', stopped: true, fills: [{ date: '2026-01-01', qty: 30 }] }) },
    { id: 'd', data: med({ name: 'Tylenol', asNeeded: true, perDay: 0 }) },
  ];
  assert.deepEqual(medOrder(rows, '2026-11-20').map((r) => r.id), ['b', 'a', 'd', 'c']);
});

test('blood sugar: readings and ranges are checked', () => {
  assert.match(cleanReading({ value: 5, date: '2026-12-01', time: '07:00' }).error, /20 to 600/);
  assert.deepEqual(cleanReading({ value: '113', date: '2026-12-01', time: '07:05', tag: 'Fasting' }).reading, { date: '2026-12-01', time: '07:05', value: 113, tag: 'Fasting', note: '' });
  assert.equal(cleanReading({ value: 113, date: '2026-12-01', time: '07:05', tag: 'nope' }).reading.tag, 'Other');
  assert.deepEqual(cleanRange('80', '130'), { range: { lo: 80, hi: 130 } });
  assert.deepEqual(cleanRange('', ''), { range: null });
  assert.ok(cleanRange('130', '80').error);
  assert.equal(against(79, { lo: 80, hi: 130 }), 'low');
  assert.equal(against(130, { lo: 80, hi: 130 }), '');
  assert.equal(against(131, { lo: 80, hi: 130 }), 'high');
  assert.equal(against(300, null), '');
});

test('blood sugar: alerts point to her doctor, and only past the alert numbers', () => {
  const alert = { lo: 70, hi: 250 };
  assert.equal(alertText(251, alert), '251 is above 250, the alert number from your doctor. Follow the plan your doctor gave you.');
  assert.match(alertText(65, alert), /^65 is below 70/);
  assert.equal(alertText(180, alert), '');
  assert.equal(alertText(400, null), '');
});

test('blood sugar: the last 14 days, average and in range', () => {
  const r = (date, time, value, tag = 'Fasting') => ({ date, time, value, tag });
  const all = [r('2026-11-10', '07:00', 200), r('2026-11-18', '07:00', 120), r('2026-11-25', '07:00', 140), r('2026-11-25', '19:00', 170, 'After a meal'),
    r('2026-12-01', '07:05', 100), r('2026-12-01', '06:00', 75)];
  const fasting = recent(all, '2026-12-01', { tag: 'Fasting' });
  assert.deepEqual(fasting.map((x) => x.value), [120, 140, 75, 100]); // 11/10 is too old; same day in time order
  assert.deepEqual(stats(fasting, { lo: 80, hi: 130 }), { count: 4, avg: 109, inRange: 2, low: 1, high: 1 });
  assert.equal(stats(fasting, null).inRange, null);
  assert.equal(stats([], null).avg, null);
  assert.equal(recent(all, '2026-12-01').length, 5);
  assert.equal(latest(all).value, 100);
});

test('activity: changes from a helper phone in plain words', () => {
  assert.equal(describe('events', { data: { title: 'Dr. Patel checkup' } }), 'Added the calendar item “Dr. Patel checkup”');
  assert.equal(describe('meds', { data: { name: 'Fish oil' }, before: { name: 'Fish oil' } }), 'Changed the medicine “Fish oil”');
  assert.equal(describe('contacts', { before: { name: 'Dr. Nguyen' }, deleted: true }), 'Deleted the contact “Dr. Nguyen”');
  assert.equal(describe('work', { data: {}, before: {} }), 'Changed the work schedules');
  assert.equal(describe('pto_used', { data: { date: '2026-12-23' } }), 'Added the time off “12/23/2026”');
  assert.equal(describe('tithe_expenses', { data: { amount: 45.2, date: '2027-10-18' } }), 'Added the second tithe expense “$45.20 on 10/18/2027”');
  assert.equal(describe('holy_plan', { data: { year: 2027 }, before: {} }), 'Changed the holy day plan “2026–27”');
  assert.equal(isLogged('activity'), false); assert.equal(isLogged('problems'), false); assert.equal(isLogged('events'), true);
});

test('activity: saving the same thing again soon updates one entry', () => {
  const t = Date.parse('2026-12-01T15:00:00Z');
  const added = { at: t, by: 'Jen', recordId: 'r1', what: 'Added the calendar item “Lunch”' };
  assert.equal(mergeInto(added, { at: t + 60000, by: 'Jen', recordId: 'r1', what: 'Changed the calendar item “Lunch with Joan”' }).what, 'Added the calendar item “Lunch with Joan”');
  assert.deepEqual(mergeInto(added, { at: t + 60000, by: 'Jen', recordId: 'r1', what: 'Deleted the calendar item “Lunch”' }), { drop: true });
  assert.equal(mergeInto(added, { at: t + 10 * 60000, by: 'Jen', recordId: 'r1', what: 'Changed x' }), null);
  assert.equal(mergeInto(added, { at: t + 60000, by: 'Jen', recordId: 'r2', what: 'Changed x' }), null);
  const list = recentActivity([{ data: { at: t - 100 * 864e5, what: 'old' } }, { data: added }, { data: { ...added, at: t + 1 } }], t + 2);
  assert.deepEqual(list.map((e) => e.at), [t + 1, t]);
});
