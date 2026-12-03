// The Feast's services (version 0.61.0, docs/FEAST-PLANNER-PLAN.md P2): the rules in core/feast.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as fc from '../public/js/core/feast.js';
import { useCogwa } from '../public/js/core/study.js';
import * as cogwa from '../public/js/core/cogwa.js';

const r = (id, data) => ({ id, data });
const f = fc.feastDays(2027); // Sat 10/16 (first holy day) to Sat 10/23 (Last Great Day)
const trip = r('feasttrip-2027', { year: 2027, svc: { every: '10:00', holy: '14:00' } });

test('times typed once fill every Feast day, with the second service on the two holy days only', () => {
  assert.deepEqual(fc.servicesOn(f, trip, [], '2027-10-16').map((v) => [v.id, v.time]), [['svc-2027-10-16-1', '10:00'], ['svc-2027-10-16-2', '14:00']]);
  assert.deepEqual(fc.servicesOn(f, trip, [], '2027-10-18').map((v) => v.time), ['10:00']);
  assert.equal(fc.servicesOn(f, trip, [], '2027-10-23').length, 2);
  assert.equal(fc.servicesOn(f, trip, [], '2027-10-15').length, 0, 'a travel day has none');
  assert.equal(fc.servicesOn(f, r('t', { year: 2027 }), [], '2027-10-18').length, 0, 'no times yet');
  assert.equal(fc.svcTimesText(fc.svcTimesOf(trip)), 'Every day 10:00 am · Also 2:00 pm on the holy days');
  assert.deepEqual(fc.cleanSvcTimes({ every: '', holy: '' }), { error: 'Type the time of the services, like 10:00 am.' });
});

test('a day changed on its own keeps its time; No service this day takes it off; a second one can be added', () => {
  const recs = [r('svc-2027-10-18-1', { date: '2027-10-18', slot: 1, time: '09:30' }), r('svc-2027-10-19-1', { date: '2027-10-19', slot: 1, off: true }), r('svc-2027-10-20-2', { date: '2027-10-20', slot: 2, time: '15:00' })];
  assert.equal(fc.servicesOn(f, trip, recs, '2027-10-18')[0].time, '09:30');
  assert.equal(fc.servicesOn(f, trip, recs, '2027-10-19').length, 0);
  assert.deepEqual(fc.servicesOn(f, trip, recs, '2027-10-20').map((v) => v.time), ['10:00', '15:00']);
  assert.deepEqual(fc.svcOffOn(recs, '2027-10-19'), [1]);
});

test('Went, Watched online (its own) and Missed with why; the count', () => {
  const ok = fc.cleanFeastSvc({ date: '2027-10-18', slot: 1, time: '10:00', status: 'missed', why: 'sick', feel: 'f9', speaker: { id: 'cogwa-21653', title: 'Mr.', first: 'Gary', last: 'Black', congs: [] } });
  assert.deepEqual(ok.data, { date: '2027-10-18', slot: 1, kind: 'feast', time: '10:00', speaker: { id: 'cogwa-21653', title: 'Mr.', first: 'Gary', last: 'Black' }, speakerText: '', status: 'missed', why: 'sick', whyText: '', note: '', feel: 'f9', off: false });
  assert.equal(fc.cleanFeastSvc({ date: '2027-10-18', slot: 1, time: '10:00', status: 'went', why: 'sick', feel: 'f9' }).data.why, '', 'why only when missed');
  assert.match(fc.cleanFeastSvc({ date: '2027-10-18', slot: 1, time: '10:00', status: 'missed', why: 'other' }).error, /Type why/);
  assert.equal(fc.svcStatusText({ status: 'missed', why: 'other', whyText: 'Flat tire' }), 'Missed: Flat tire');
  assert.equal(fc.svcStatusText({ status: 'online' }), 'Watched online');
  const c = fc.svcCounts([{ status: 'went' }, { status: 'went' }, { status: 'online' }, { status: 'missed', why: 'sick' }, { status: 'missed', why: 'weather' }, { status: '' }]);
  assert.equal(fc.svcCountsText(c), 'Went 2 · Watched online 1 · Missed 2 (sick 1, weather 1)');
  assert.equal(fc.svcStarted({ date: '2027-10-18', time: '10:00' }, '2027-10-18', '09:59'), false);
  assert.equal(fc.svcStarted({ date: '2027-10-18', time: '10:00' }, '2027-10-18', '10:00'), true);
  assert.equal(fc.svcStarted({ date: '2027-10-17', time: '14:00' }, '2027-10-18', '08:00'), true);
});

test('the sermon in Bible study for a service: by its speaker, else the day’s other sermon for one with no speaker', () => {
  const list = fc.servicesOn(f, trip, [r('svc-2027-10-16-1', { date: '2027-10-16', slot: 1, status: 'went', speaker: { id: 'a' } }), r('svc-2027-10-16-2', { date: '2027-10-16', slot: 2, status: 'online' })], '2027-10-16');
  const entries = [r('e1', { kind: 'sermon', done: '2027-10-16', speaker: { id: 'b' }, title: 'Living in booths', at: 2 }), r('e2', { kind: 'sermon', done: '2027-10-16', speaker: { id: 'a' }, passages: [{ book: 'Matthew', chapters: [5] }], at: 1 }), r('e3', { kind: 'sermon', done: '2027-10-17', speaker: { id: 'a' } })];
  const m = fc.svcSermons(entries, list);
  assert.equal(m['svc-2027-10-16-1'].id, 'e2');
  assert.equal(fc.sermonText(m['svc-2027-10-16-1']), 'Matthew 5');
  assert.equal(m['svc-2027-10-16-2'].id, 'e1');
});

test('Paste the speaker list: days, times and names, a day line over its services, matched to COGWA’s ministers', () => {
  const rows = fc.parseSpeakerList('Mon 10/18 10:00 Jon Smith\nOctober 19\n10 am – Mr. Gary Black\n2:00 – Justin Adkins\nPlease bring a chair\nSat 10/23 Mr. Adkins', 2027);
  assert.deepEqual(rows.map((x) => [x.date, x.time, x.name]), [['2027-10-18', '10:00', 'Jon Smith'], ['2027-10-19', '10:00', 'Mr. Gary Black'], ['2027-10-19', '14:00', 'Justin Adkins'], ['2027-10-19', '', 'Please bring a chair'], ['2027-10-23', '', 'Mr. Adkins']]);
  assert.equal(fc.svcForLine(f, trip, [], rows[1]).id, 'svc-2027-10-19-1');
  assert.equal(fc.svcForLine(f, trip, [], rows[2]), null, 'no 2:00 service that day');
  assert.equal(fc.svcForLine(f, trip, [], rows[4]).id, 'svc-2027-10-23-1', 'no time: the day’s first');
  useCogwa(cogwa);
  const allSpeakers = () => cogwa.SPEAKERS;
  const gary = fc.matchSpeakers(allSpeakers(), 'Mr. Gary Black');
  assert.equal(gary[0].id, 'cogwa-21653');
  assert.equal(fc.matchSpeakers(allSpeakers(), 'Please bring a chair').length, 0, 'never guessed');
});

test('the night before: each evening from the night before leaving to the night before back home, saying nothing more', () => {
  const t = fc.tripDays(2027, r('feasttrip-2027', { year: 2027, leave: '2027-10-15', home: '2027-10-24' }), [], []);
  const list = fc.planPushes(t, '19:00', '2027-10-01', 'America/New_York', 0);
  assert.equal(list.length, 10);
  assert.equal(list[0].tag, 'feastplan-20271015');
  assert.equal(new Date(list[0].at).toISOString(), '2027-10-14T23:00:00.000Z');
  assert.ok(list.every((x) => x.text === 'Your plan for tomorrow'));
  assert.equal(fc.planPushes(t, '', '2027-10-01', 'America/New_York', 0).length, 0, 'off');
  assert.equal(fc.planPushes(t, '19:00', '2027-10-20', 'America/New_York', 0).length, 4, 'only evenings still to come (10/20 to 10/23)');
  assert.equal(fc.planDayOfTag('feastplan-20271018'), '2027-10-18');
});
