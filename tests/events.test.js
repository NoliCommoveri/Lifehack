import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expand, mark, move, skip, toAsk, recentTitles, repeatId, repeatLabel, REPEATS } from '../public/js/core/events.js';

const rec = (id, data) => ({ id, data: { exceptions: [], marks: {}, repeat: null, time: '', notes: '', ...data } });
const patel = rec('ev-patel', { kind: 'appointment', title: 'Dr. Patel checkup', date: '2026-12-04', time: '10:30', repeat: { freq: 'monthly', interval: 6 } });
const trash = rec('ev-trash', { kind: 'item', title: 'Trash out', date: '2026-12-01', repeat: { freq: 'weekly', interval: 1 } });
const party = rec('ev-party', { kind: 'event', title: 'Church supper', date: '2026-12-06', time: '17:00' });

test('repeats expand over a range, all-day first, then by time', () => {
  const list = expand([patel, trash, party], '2026-12-01', '2026-12-08');
  assert.deepEqual(list.map((o) => `${o.date} ${o.title}`), [
    '2026-12-01 Trash out', '2026-12-04 Dr. Patel checkup', '2026-12-06 Church supper', '2026-12-08 Trash out',
  ]);
  assert.deepEqual(expand([patel], '2026-12-05', '2027-12-31').map((o) => o.date), ['2027-06-04', '2027-12-04']);
});

test('every 6 months from the 31st falls on the last day of shorter months', () => {
  const p = rec('x', { kind: 'appointment', title: 'Eye exam', date: '2026-08-31', repeat: { freq: 'monthly', interval: 6 } });
  assert.deepEqual(expand([p], '2026-01-01', '2027-12-31').map((o) => o.date), ['2026-08-31', '2027-02-28', '2027-08-31']);
});

test('done and cancelled are per occurrence, and undo clears them', () => {
  let ev = mark(trash.data, '2026-12-08', 'done');
  ev = mark(ev, '2026-12-15', 'cancelled');
  const list = expand([{ id: 't', data: ev }], '2026-12-01', '2026-12-15');
  assert.deepEqual(list.map((o) => o.status), ['planned', 'done', 'cancelled']);
  assert.deepEqual(mark(ev, '2026-12-08', 'planned').marks, { '2026-12-15': 'cancelled' });
});

test('moving a one-time item changes its day; moving one of a series makes its own item', () => {
  const one = move(party.data, '2026-12-06', '2026-12-07', '18:00', 'new-id');
  assert.equal(one.created, null);
  assert.equal(one.updated.date, '2026-12-07');
  assert.equal(one.updated.movedFrom, '2026-12-06');

  const m = move(patel.data, '2027-06-04', '2027-06-09', '14:00', 'ev-moved');
  assert.deepEqual(m.updated.exceptions, [{ date: '2027-06-04', kind: 'override', overrideRecordId: 'ev-moved' }]);
  assert.equal(m.created.repeat, null);
  const all = expand([{ id: patel.id, data: m.updated }, { id: 'ev-moved', data: m.created }], '2027-05-01', '2027-12-31');
  assert.deepEqual(all.map((o) => `${o.date} ${o.time}`), ['2027-06-09 14:00', '2027-12-04 10:30']);
});

test('deleting just one of a series skips that day only', () => {
  const ev = skip(trash.data, '2026-12-08');
  assert.deepEqual(expand([{ id: 't', data: ev }], '2026-12-01', '2026-12-15').map((o) => o.date), ['2026-12-01', '2026-12-15']);
});

test('the next morning asks about past appointments she has not answered', () => {
  const asked = toAsk([patel, trash, party], '2026-12-05');
  assert.deepEqual(asked.map((o) => o.title), ['Dr. Patel checkup']);
  assert.deepEqual(toAsk([{ id: patel.id, data: mark(patel.data, '2026-12-04', 'done') }], '2026-12-05'), []);
  assert.deepEqual(toAsk([patel], '2026-12-04'), [], 'not on the same day');
});

test('recent titles for one-tap choices, repeating ones first', () => {
  const p2 = rec('p2', { kind: 'appointment', title: 'Dentist', date: '2026-12-10' });
  assert.deepEqual(recentTitles([patel, p2, trash], 'appointment'), ['Dr. Patel checkup', 'Dentist']);
});

test('repeat choices round-trip to plain words', () => {
  for (const r of REPEATS) assert.equal(repeatId(r.rule), r.id);
  assert.equal(repeatLabel({ freq: 'monthly', interval: 6 }), 'Every 6 months');
  assert.equal(repeatLabel(null), "Doesn't repeat");
});

test('Stop repeating: none from that day on, the days before stay', async () => {
  const { stopRepeat, expand } = await import('../public/js/core/events.js');
  const ev = { title: 'Trash day', date: '2026-11-02', time: '07:00', repeat: { freq: 'weekly', interval: 1 }, exceptions: [{ date: '2026-12-21', kind: 'skip' }], marks: {} };
  const after = stopRepeat(ev, '2026-12-14');
  assert.equal(after.repeat.until, '2026-12-13');
  assert.deepEqual(after.exceptions, []);
  const dates = expand([{ id: 'a', data: after }], '2026-11-30', '2027-01-31').map((o) => o.date);
  assert.deepEqual(dates, ['2026-11-30', '2026-12-07']);
  // On its first day there's nothing left, so it's deleted.
  assert.equal(stopRepeat(ev, '2026-11-02'), null);
  assert.equal(stopRepeat({ ...ev, repeat: null }, '2026-12-14'), null);
});
