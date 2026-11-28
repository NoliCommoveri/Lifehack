import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earliestTemplate, shiftFor, winterCheck } from '../public/js/core/work.js';

// Sample presets until she gives her real ones (Phase 2 question).
const T = [
  { id: 'C', name: 'C', start: '08:00', end: '16:30' },
  { id: 'A', name: 'A', start: '07:00', end: '15:30' },
  { id: 'D', name: 'D', start: '08:30', end: '17:00' },
  { id: 'B', name: 'B', start: '07:30', end: '16:00' },
];
const HOME = { lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };

test('earliest preset is the one that ends first', () => {
  assert.equal(earliestTemplate(T).id, 'A');
});

test('winter Fridays use the earliest preset; other days keep the week', () => {
  const opts = { templates: T, week: { templateId: 'D' }, winterFridays: true };
  assert.equal(shiftFor('2026-12-04', opts).id, 'A');   // Friday
  assert.equal(shiftFor('2026-12-04', opts).why, 'winter');
  assert.equal(shiftFor('2026-12-03', opts).id, 'D');   // Thursday
  assert.equal(shiftFor('2026-12-05', opts), null);     // Saturday
  assert.equal(shiftFor('2026-12-04', { ...opts, winterFridays: false }).id, 'D');
});

test('a day she changed by hand wins, even a winter Friday', () => {
  const s = shiftFor('2026-12-04', { templates: T, week: { templateId: 'D' }, winterFridays: true, overrides: { '2026-12-04': 'C' } });
  assert.equal(s.id, 'C');
  assert.equal(s.why, 'changed');
});

test('fall: asks to switch when her Friday ends after the stop time', () => {
  // Sunset Fri Dec 4, 2026 at home is about 5:28 pm; with a 40 min buffer, stop by about 4:48.
  const r = winterCheck('2026-12-04', { templates: T, week: { templateId: 'D' }, winterFridays: false, home: HOME, bufferMinutes: 40 });
  assert.equal(r.ask, 'winter');
  assert.equal(r.earliest.id, 'A');
});

test('no question when her normal Friday already ends in time', () => {
  const r = winterCheck('2026-12-04', { templates: T, week: { templateId: 'B' }, winterFridays: false, home: HOME, bufferMinutes: 20 });
  assert.equal(r.ask, null);
});

test('spring: asks to switch back once her normal Friday fits again', () => {
  const r = winterCheck('2027-04-02', { templates: T, week: { templateId: 'D' }, winterFridays: true, home: HOME, bufferMinutes: 20 });
  assert.equal(r.ask, 'spring');
});

test('deep winter: says so if even the earliest preset ends too late', () => {
  const r = winterCheck('2026-12-04', { templates: T, week: { templateId: 'D' }, winterFridays: true, home: HOME, bufferMinutes: 150 });
  assert.equal(r.tooLate, true);
});

import { dayBlocks, barPosition, weekStart, timeChoices } from '../public/js/core/work.js';

test('break and lunch times come from the shift start', () => {
  const b = dayBlocks({ start: '08:00', end: '16:30' });
  assert.deepEqual(b.map((x) => [x.label, x.start, x.end]), [['Break', '10:00', '10:15'], ['Lunch', '12:00', '12:30'], ['Break', '14:30', '14:45']]);
  assert.ok(Math.abs(b[1].left - (240 / 510) * 100) < 1e-9);
});

test('blocks that do not fit a short shift are left off', () => {
  assert.deepEqual(dayBlocks({ start: '08:00', end: '12:00' }).map((x) => x.start), ['10:00']);
});

test('sunset marker position on the bar', () => {
  assert.equal(barPosition({ start: '08:00', end: '18:00' }, '13:00'), 50);
  assert.equal(barPosition({ start: '08:00', end: '16:00' }, '17:29'), null);
});

test('weeks start on Sunday; time choices every 15 minutes', () => {
  assert.equal(weekStart('2026-11-27'), '2026-11-22');
  assert.equal(weekStart('2026-11-28'), '2026-11-22'); // Saturday ends the week
  assert.equal(weekStart('2026-11-29'), '2026-11-29'); // Sunday starts the next
  const t = timeChoices();
  assert.equal(t[0], '05:00'); assert.equal(t[1], '05:15'); assert.equal(t.at(-1), '23:45');
});

test('any number of schedules from 1 to 10; a deleted one is never used', () => {
  const ten = 'ABCDEFGHIJ'.split('').map((id, i) => ({ id, start: `0${5 + (i % 5)}:00`.slice(-5), end: `${13 + i}:00` }));
  assert.equal(earliestTemplate(ten).id, 'A');
  assert.equal(shiftFor('2026-12-07', { templates: ten, week: { templateId: 'J' } }).end, '22:00');
  const one = [{ id: 'A', start: '08:00', end: '16:30' }];
  assert.equal(shiftFor('2026-12-11', { templates: one, week: { templateId: 'A' }, winterFridays: true }).id, 'A');
  assert.equal(shiftFor('2026-12-07', { templates: one, week: { templateId: 'C' } }), null);
  assert.equal(shiftFor('2026-12-07', { templates: one, week: { templateId: 'A' }, overrides: { '2026-12-07': 'C' } }).why, 'week');
});

test('each schedule has its own workdays (older ones mean Mon–Fri)', async () => {
  const { daysText, workDays } = await import('../public/js/core/work.js');
  const tue_sat = { id: 'E', start: '10:00', end: '18:30', days: [2, 3, 4, 5, 6] };
  assert.equal(shiftFor('2026-12-05', { templates: [tue_sat], week: { templateId: 'E' } }).id, 'E'); // Saturday
  assert.equal(shiftFor('2026-12-07', { templates: [tue_sat], week: { templateId: 'E' } }), null);   // Monday off
  assert.equal(shiftFor('2026-12-05', { templates: T, week: { templateId: 'A' } }), null);            // old record: Saturday off
  assert.equal(shiftFor('2026-12-06', { templates: T, week: { templateId: 'A' }, overrides: { '2026-12-06': 'B' } }).id, 'B'); // Sunday by hand
  const monThu = { id: 'F', start: '07:00', end: '17:30', days: [1, 2, 3, 4] };
  assert.equal(shiftFor('2026-12-04', { templates: [monThu, ...T], week: { templateId: 'F' }, winterFridays: true }), null, 'no Friday, no winter Friday');
  assert.deepEqual(workDays({}), [1, 2, 3, 4, 5]);
  assert.equal(daysText([1, 2, 3, 4, 5]), 'Mon–Fri');
  assert.equal(daysText([1, 3, 5]), 'Mon, Wed, Fri');
  assert.equal(daysText([0, 1, 2, 3, 4, 5, 6]), 'Every day');
  assert.equal(daysText([2, 3, 4, 5, 6]), 'Tue–Sat');
  assert.equal(daysText([0, 1, 2, 6]), 'Sun–Tue, Sat');
  assert.equal(daysText([0, 1, 2, 3, 4]), 'Sun–Thu');
  assert.equal(daysText([4, 5]), 'Thu, Fri');
});

import { holyEveCheck } from '../public/js/core/work.js';
test('holy-day evening: asks to use her earliest schedule when work ends after the stop time', () => {
  // Wed 10/04/2028, the evening before the Feast of Tabernacles: sunset about 7:20 pm.
  const late = { id: 'L', start: '11:00', end: '20:00', why: 'week' };
  const r = holyEveCheck('2028-10-04', { shift: late, templates: [...T, late], home: HOME, bufferMinutes: 20 });
  assert.equal(r.ask, true); assert.equal(r.earliest.id, 'A'); assert.equal(r.tooLate, false);
  assert.equal(holyEveCheck('2028-10-04', { shift: { ...T[0], why: 'week' }, templates: T, home: HOME, bufferMinutes: 20 }).ask, false); // ends in time
  assert.equal(holyEveCheck('2028-10-04', { shift: { ...late, why: 'changed' }, templates: [...T, late], home: HOME, bufferMinutes: 20 }).ask, false);
  assert.equal(holyEveCheck('2028-10-04', { shift: null, templates: T, home: HOME, bufferMinutes: 20 }).ask, false);
  assert.equal(holyEveCheck('2027-10-15', { shift: late, templates: [...T, late], home: HOME, bufferMinutes: 20 }).ask, false); // Fridays: winter Fridays
});
