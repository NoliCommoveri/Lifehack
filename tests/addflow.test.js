// Add, one question at a time (Jen, Dec 1): what she picks becomes the right calendar item.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as flow from '../public/js/core/addflow.js';

const patel = { id: 'c1', name: 'Dr. Patel' }, beth = { id: 'c2', name: 'Cousin Beth' };
const day = '2026-12-08';

test('a doctor visit is an appointment titled "Dr. Patel · Checkup", reminded the day before', () => {
  const ev = flow.itemFrom({ type: 'Doctor', who: patel, reason: 'Checkup', day, time: '10:30', repeat: { freq: 'monthly', interval: 6 } });
  assert.equal(ev.kind, 'appointment');
  assert.equal(ev.title, 'Dr. Patel · Checkup');
  assert.equal(ev.contactId, 'c1');
  assert.equal(ev.remind, 1440);
  assert.deepEqual(ev.repeat, { freq: 'monthly', interval: 6 });
});

test('Family: a visit asks where; at her house, or a call, is a Reminder', () => {
  assert.equal(flow.itemFrom({ type: 'Family', who: beth, reason: 'Visit', where: 'theirs', day, time: '18:00' }).kind, 'event');
  const home = flow.itemFrom({ type: 'Family', who: beth, reason: 'Visit', where: 'home', day, time: '18:00' });
  assert.equal(home.kind, 'item'); assert.equal(home.title, 'Visit Cousin Beth'); assert.equal(home.remind, null);
  const call = flow.itemFrom({ type: 'Family', who: beth, reason: 'Call', day, time: '18:00' });
  assert.equal(call.kind, 'item'); assert.equal(call.title, 'Call Cousin Beth');
  const out = flow.itemFrom({ type: 'Family', who: beth, reason: 'Dinner', where: 'other', place: 'Cracker Barrel', day, time: '18:00' });
  assert.equal(out.place, 'Cracker Barrel');
  assert.ok(flow.ASK_WHERE.includes('Visit') && flow.ASK_WHERE.includes('Dinner'));
});

test('her own Reminder keeps what she typed and how often', () => {
  const ev = flow.itemFrom({ type: 'Reminder', title: ' Trash day ', day, time: '07:00', repeat: { freq: 'weekly', interval: 1 } });
  assert.equal(ev.kind, 'item'); assert.equal(ev.title, 'Trash day'); assert.equal(ev.repeat.freq, 'weekly');
  assert.equal(flow.itemFrom({ type: 'Reminder', title: '', day }), null);
  assert.equal(flow.itemFrom({ type: 'Doctor', who: patel, reason: 'Checkup', day: '' }), null, 'a day is needed');
});

test('Same as last time: the reason and time of her latest item with that contact', () => {
  const r = (date, title, time) => ({ id: date, data: { kind: 'appointment', date, title, time, contactId: 'c1' } });
  const events = [r('2026-06-10', 'Dr. Patel · Checkup', '10:30'), r('2026-11-29', 'Dr. Patel · Follow-up', '09:00'), r('2026-12-20', 'Dr. Patel', '')];
  assert.deepEqual(flow.lastWith(events, 'c1', 'Dr. Patel'), { reason: 'Follow-up', time: '09:00' });
  assert.equal(flow.lastWith(events, 'c9', 'Nobody'), null);
  assert.equal(flow.reasonOf('Checkup', 'Dr. Patel'), 'Checkup', 'a title she typed is the reason');
});

test('Who? lists only that kind of contact, most used first', () => {
  const c = (id, name, kind) => ({ id, data: { name, kind } });
  const contacts = [c('a', 'Dr. Adams', 'doctor'), c('b', 'Dr. Brooks', 'doctor'), c('p', 'Pharmacy', 'pharmacy'), c('v', 'Bug Busters', 'vendor')];
  const events = [{ data: { contactId: 'b' } }, { data: { contactId: 'b' } }];
  assert.deepEqual(flow.whoFor('Doctor', contacts, events).map((x) => x.id), ['b', 'a']);
  assert.deepEqual(flow.whoFor('Errand', contacts, events).map((x) => x.id), ['v', 'p']);
  assert.deepEqual(flow.whoFor('Birthday', contacts, events), []);
});

test('the kinds are the prototype\'s, in its order, and the steps never count taps', () => {
  assert.deepEqual(flow.ADD_TYPES.map((t) => t.name), ['Doctor', 'Home upkeep', 'Errand', 'Family', 'Dessert delivered', 'Birthday', 'Reminder', 'Something I bought', 'Car service', 'Big purchase']);
  assert.deepEqual(flow.ADD_STEPS, ['What kind of thing?', 'Who?', 'What for?', 'Which day?', 'What time?']);
});

test('a visit made by Add shows "Dr. Patel · Checkup", not the name twice', async () => {
  const { visits: visitList } = await import('../public/js/core/visits.js');
  const contacts = [{ id: 'c1', data: { name: 'Dr. Patel', kind: 'doctor', specialty: 'Family medicine' } }];
  const ev = flow.itemFrom({ type: 'Doctor', who: patel, reason: 'Checkup', day: '2026-11-20', time: '10:30' });
  const v = visitList([{ id: 'e1', data: ev }], contacts, '2026-12-04');
  assert.equal(v.length, 1);
  assert.equal(v[0].title, 'Checkup');
});
