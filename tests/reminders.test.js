import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localToUtc } from '../public/js/core/dates.js';
import { buildReminders } from '../public/js/core/reminders.js';

const NY = 'America/New_York';
test('her local time to UTC, across daylight saving', () => {
  assert.equal(new Date(localToUtc('2026-12-04', '10:30', NY)).toISOString(), '2026-12-04T15:30:00.000Z'); // EST
  assert.equal(new Date(localToUtc('2026-07-04', '10:30', NY)).toISOString(), '2026-07-04T14:30:00.000Z'); // EDT
  assert.equal(new Date(localToUtc('2027-03-14', '01:30', NY)).toISOString(), '2027-03-14T06:30:00.000Z'); // before the change
  assert.equal(new Date(localToUtc('2027-03-14', '03:30', NY)).toISOString(), '2027-03-14T07:30:00.000Z'); // after
  assert.equal(new Date(localToUtc('2027-11-07', '12:00', NY)).toISOString(), '2027-11-07T17:00:00.000Z');
  assert.equal(new Date(localToUtc('2026-12-04', '10:30', 'America/Chicago')).toISOString(), '2026-12-04T16:30:00.000Z');
});

const rec = (id, data) => ({ id, data: { exceptions: [], marks: {}, repeat: null, time: '', notes: '', ...data } });

test('reminders: generic text, her time zone, skipped when done or turned off', () => {
  const events = [
    rec('evPatel000001', { kind: 'appointment', title: 'Dr. Patel checkup', date: '2026-12-04', time: '10:30', remind: 120 }),
    rec('evTrash000001', { kind: 'item', title: 'Trash out', date: '2026-12-01', repeat: { freq: 'weekly' }, remind: 1440, marks: { '2026-12-08': 'done' } }),
    rec('evSupper00001', { kind: 'event', title: 'Church supper', date: '2026-12-06', time: '17:00', remind: null }),
  ];
  const now = Date.parse('2026-12-01T20:00:00Z'); // 3 pm Dec 1 at home
  const list = buildReminders(events, '2026-12-01', NY, now, 14);
  assert.deepEqual(list.map((r) => [new Date(r.at).toISOString(), r.text]), [
    ['2026-12-04T13:30:00.000Z', 'Appointment today at 10:30 am'],
    ['2026-12-14T23:00:00.000Z', 'Something to do tomorrow'],
  ]);
  assert.ok(list.every((r) => !/Patel|Trash/.test(r.text)), 'titles never leave the phone');
  assert.match(list[0].tag, /^evPatel00000-20261204$/);
});

test('a reminder the day before a timed appointment says tomorrow, same time', () => {
  const e = [rec('evA', { kind: 'appointment', title: 'x', date: '2026-12-10', time: '09:00', remind: 1440 })];
  const [r] = buildReminders(e, '2026-12-01', NY, Date.parse('2026-12-01T12:00:00Z'));
  assert.equal(r.text, 'Appointment tomorrow at 9:00 am');
  assert.equal(new Date(r.at).toISOString(), '2026-12-09T14:00:00.000Z');
});
