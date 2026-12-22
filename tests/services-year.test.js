// Sabbath and holy day services all year (0.71.0, docs/SERVICES-PLAN.md S1): the rules in core/services.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as ys from '../public/js/core/services.js';
import { addDays } from '../public/js/core/dates.js';

const r = (id, data) => ({ id, data }), NY = 'America/New_York';
const akron = { id: 'c-akron-canton-oh', city: 'Akron-Canton', state: 'OH', country: 'US' };
const usual = [{ from: '2026-01-01', sabbath: '14:00', holy: '10:00', holy2: '14:30', passover: '19:30', place: akron, placeText: '' }];
const cx = (recs = [], u = usual, trips = []) => ({ trips, recs, usual: u });
const times = (c, d) => ys.servicesOnDay(c, d).map((v) => [v.kind, v.time]);

test('each kind of day: Sabbath, holy day with its second service, Passover the evening before, and none', () => {
  assert.deepEqual(times(cx(), '2027-01-09'), [['sabbath', '14:00']]);
  assert.deepEqual(times(cx(), '2027-01-08'), []);
  assert.deepEqual(times(cx(), '2027-06-13'), [['holy', '10:00'], ['holy', '14:30']], 'Pentecost');
  assert.deepEqual(times(cx(), '2027-04-20'), [['passover', '19:30']]);
  assert.deepEqual(times(cx(), '2027-04-21'), [], 'Passover’s own date');
  assert.equal(ys.servicesOnDay(cx(), '2027-04-22')[0].name, 'First Day of Unleavened Bread service');
  for (const [y, eve] of [[2026, '2026-03-31'], [2028, '2028-04-09']]) assert.equal(times(cx(), eve)[0][0], 'passover', String(y));
  const noHoly = [{ ...usual[0], holy: '', holy2: '', passover: '' }];
  assert.deepEqual(times(cx([], noHoly), '2027-06-13'), [['holy', '14:00']], 'no holy day time: the Sabbath’s');
  assert.deepEqual(times(cx([], noHoly), '2027-04-20'), []);
});

test('a holy day on a Saturday is that holy day once; the Feast keeps its own times', () => {
  assert.deepEqual(ys.servicesOnDay(cx(), '2027-10-02').map((v) => v.name), ['Feast of Trumpets service', 'Feast of Trumpets service']);
  assert.deepEqual(ys.servicesOnDay(cx(), '2028-09-30').map((v) => v.kind), ['holy', 'holy']);
  assert.deepEqual(times(cx(), '2027-10-16'), [], 'a Feast Sabbath with no Feast times has none');
  const trips = [r('feasttrip-2027', { year: 2027, svc: { every: '10:00', holy: '14:00' } })];
  assert.deepEqual(times(cx([], usual, trips), '2027-10-16'), [['feast', '10:00'], ['feast', '14:00']]);
  assert.deepEqual(times(cx([], usual, trips), '2027-10-18'), [['feast', '10:00']]);
});

test('changing the usual times leaves the past alone, and nothing shows before she set any', () => {
  const two = ys.usualFrom([{ ...usual[0], from: '2026-12-22' }], { ...usual[0], sabbath: '13:00' }, '2027-02-01');
  assert.deepEqual(times(cx([], two), '2026-12-19'), []);
  assert.deepEqual(times(cx([], two), '2027-01-30'), [['sabbath', '14:00']]);
  assert.deepEqual(times(cx([], two), '2027-02-06'), [['sabbath', '13:00']]);
  assert.equal(ys.usualFrom(two, usual[0], '2027-02-01').length, 2, 'changed twice in a day: one line');
  const before = cx([r('svc-2026-11-07-1', { date: '2026-11-07', slot: 1, kind: 'sabbath', time: '14:00', status: 'went' })], two);
  assert.deepEqual(times(before, '2026-11-07'), [['sabbath', '14:00']], 'an earlier one she added');
  assert.deepEqual(ys.cleanUsual({ sabbath: '' }).error, 'Type the time of Sabbath services, like 2:00 pm.');
  assert.match(ys.cleanUsual({ sabbath: '14:00', holy2: '14:00' }).error, /another time/);
});

test('what a service saves: unmarked follows the usual time and place, marked keeps its own', () => {
  const v = ys.findYearSvc(cx(), 'svc-2027-01-09-1');
  assert.equal(v.place.id, akron.id);
  const plain = ys.cleanSvc({ ...v, speakerText: 'Mr. Jon Smith' }).data;
  assert.deepEqual([plain.kind, plain.time, plain.place, plain.speakerText], ['sabbath', '', null, 'Mr. Jon Smith']);
  const went = ys.cleanSvc({ ...v, status: 'went' }).data;
  assert.deepEqual([went.time, went.place.id, went.status], ['14:00', akron.id, 'went']);
  const moved = ys.usualFrom(usual, { ...usual[0], sabbath: '11:00', place: null, placeText: 'Chattanooga' }, '2027-01-01');
  assert.equal(ys.servicesOnDay(cx([r(v.id, went)], moved), '2027-01-09')[0].time, '14:00');
  const after = ys.servicesOnDay(cx([r(v.id, plain)], moved), '2027-01-09')[0];
  assert.deepEqual([after.time, after.placeText, after.place], ['11:00', 'Chattanooga', null]);
  const feast = ys.cleanSvc({ date: '2027-10-18', slot: 1, kind: 'feast', time: '10:00', status: 'went' }).data;
  assert.ok(!('place' in feast), 'the Feast’s record is as before');
});

test('No service this day, putting it back, and what’s coming', () => {
  const c = cx([r('svc-2027-01-09-1', { date: '2027-01-09', slot: 1, kind: 'sabbath', time: '', off: true })]);
  assert.deepEqual(times(c, '2027-01-09'), []);
  assert.equal(ys.findYearSvc(c, 'svc-2027-01-09-1').time, '14:00');
  const days = ys.comingSvcDays(c, '2027-01-08', 3);
  assert.deepEqual(days.map((d) => [d.date, d.list.length]), [['2027-01-09', 0], ['2027-01-16', 1], ['2027-01-23', 1]]);
  assert.equal(ys.comingSvcDays(cx([], []), '2027-01-08').length, 0, 'no times yet: nothing coming');
  assert.equal(ys.findYearSvc(c, 'svc-2027-01-08-1'), null);
});

test('the year: each counted on its own, with what isn’t marked', () => {
  const recs = [['2027-01-02', 'went'], ['2027-01-09', 'online'], ['2027-01-16', 'missed']].map(([d, s]) => r(`svc-${d}-1`, { date: d, slot: 1, kind: 'sabbath', time: '14:00', status: s, why: s === 'missed' ? 'sick' : '' }));
  const list = ys.yearSvcs(cx(recs), 2027, '2027-01-30', '13:59');
  assert.equal(list.length, 4, 'today’s hasn’t started');
  const c = ys.yearCounts(list);
  assert.deepEqual([c.went, c.online, c.missed, c.none, c.why], [1, 1, 1, 1, { sick: 1 }]);
  assert.equal(ys.yearSvcs(cx(recs), 2027, '2027-01-30', '14:00').length, 5);
  assert.deepEqual(ys.svcYears(cx([r('svc-2026-09-26-1', { date: '2026-09-26' })]), '2027-01-30'), [2027, 2026]);
});

test('the night before: 7:00 pm all year, Fridays in winter too, never twice with the Feast’s, 30 days ahead', () => {
  const list = ys.svcEvePushes(cx(), [], '19:00', '2026-12-22', NY, Date.parse('2026-12-22T15:00:00Z'));
  assert.deepEqual(list.map((x) => x.tag), ['svc-20261226', 'svc-20270102', 'svc-20270109', 'svc-20270116']);
  assert.equal(new Date(list[0].at).toISOString(), '2026-12-26T00:00:00.000Z', 'Friday 7:00 pm in New York');
  assert.ok(list.every((x) => x.text === 'A service is tomorrow'));
  assert.equal(ys.svcEvePushes(cx(), [], '', '2026-12-22', NY, 0).length, 0, 'off');
  const trips = [r('feasttrip-2027', { year: 2027, svc: { every: '10:00', holy: '' } })];
  const days = Array.from({ length: 8 }, (_, i) => addDays('2027-10-16', i));
  assert.deepEqual(ys.svcEvePushes(cx([], usual, trips), days, '19:00', '2027-10-09', NY, 0, 14).map((x) => x.tag), ['svc-20271011'], 'Atonement only: the Feast has its own');
});
