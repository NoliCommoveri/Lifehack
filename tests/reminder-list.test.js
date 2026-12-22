// Her phone's whole reminder list against the server's own check (0.70.2). One reminder too far out
// gets the whole list refused: from 0.61.0 the coming Feast's did that for most of the year.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { applyPending } from '../worker/src/migrate.js';
import { fakeD1 } from './fake-d1.js';
import { APP_VERSION } from '../public/js/config.js';
import { addDays } from '../public/js/core/dates.js';
import { buildReminders, reminderList, reminderProblem } from '../public/js/core/reminders.js';
import { buildRefillReminders } from '../public/js/core/meds.js';
import { birthdayReminders } from '../public/js/core/birthdays.js';
import { annivReminders } from '../public/js/core/anniversaries.js';
import { carReminderPushes } from '../public/js/core/car.js';
import { warrantyPushes } from '../public/js/core/purchases.js';
import { flPushes } from '../public/js/core/feel.js';
import { feastYearNow, planPushes, tripDays } from '../public/js/core/feast.js';
import { svcEvePushes } from '../public/js/core/services.js';

const NY = 'America/New_York', ORIGIN = 'https://lifehack.immotus.app';
async function phone() {
  const env = { DB: fakeD1(), SETUP_SECRET: 's' };
  await applyPending(env.DB);
  const call = async (method, path, { token, secret, body } = {}) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (secret) headers['X-Setup-Secret'] = secret;
    const res = await worker.fetch(new Request(ORIGIN + path, { method, headers, body: body && JSON.stringify(body) }), env, { waitUntil() {} });
    return { status: res.status, data: await res.json() };
  };
  const hh = (await call('POST', '/api/households', { secret: 's', body: { deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'w', recoveryAuth: 'a'.repeat(20) } })).data;
  return { send: (reminders) => call('POST', '/api/reminders', { token: hh.token, body: { reminders, appVersion: APP_VERSION } }) };
}
const r = (id, data) => ({ id, data });
// One of every kind, each due in the coming days.
function everyKind(today) {
  const soon = (n) => addDays(today, n), born = (n) => '1960' + soon(n).slice(4), y = feastYearNow(today);
  return {
    calendar: buildReminders([r('evAppointment1', { kind: 'appointment', title: 'Checkup', date: soon(3), time: '10:30', remind: 120, exceptions: [], marks: {}, repeat: null, notes: '' })], today, NY),
    refill: buildRefillReminders([r('medicine0001', { name: 'Pill', supply: 30, perDay: 1, remindDays: 5, fills: [{ date: soon(-20), qty: 30 }] })], today, NY),
    birthday: birthdayReminders([r('birthday0001', { kind: 'bday', name: 'Ann', date: born(5), remind: { day: true, eve: true, week: true, month: true } })], today, NY),
    anniversary: annivReminders([r('anniversary01', { date: born(5), people: [] })], today, NY),
    car: carReminderPushes([{ id: 'carreminder1', due: soon(4), rem: { car: 'c1', what: 'Oil change', notice: 2 } }], [r('c1', {})], today, NY),
    warranty: warrantyPushes([r('purchase0001', { name: 'Fridge', plans: [{ id: 'p1', ends: soon(35) }] })], today, NY),
    feel: flPushes('20:00', today, NY),
    feast: planPushes(tripDays(y, null, [], []), '19:00', today, NY),
    services: svcEvePushes({ trips: [], recs: [], usual: [{ from: '2026-01-01', sabbath: '14:00', holy: '', holy2: '', passover: '' }] }, [], '19:00', today, NY),
  };
}

for (const [day, feastDue] of [['2026-12-22', false], ['2027-08-20', false], ['2027-10-01', true]]) {
  test(`every kind of reminder together is taken by the server on ${day}`, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.parse(`${day}T15:00:00Z`) });
    const kinds = everyKind(day), { send } = await phone();
    for (const [k, list] of Object.entries(kinds)) if (k !== 'feast') assert.ok(list.length, `${k} has a reminder to send`);
    assert.equal(kinds.feast.length > 0, feastDue, 'the Feast joins about a month before');
    const all = Object.values(kinds).flat(), res = await send(reminderList(all));
    assert.deepEqual([res.status, res.data.queued], [200, all.length], 'taken, with none left out');
  });
}

test('one kind reaching too far ahead can no longer stop the rest', async () => {
  const { send } = await phone(), now = Date.now();
  const soon = { at: now + 3_600_000, text: 'Appointment today at 10:30 am', tag: 'a1' }, far = { at: now + 297 * 86400000, text: 'Your plan for tomorrow', tag: 'feastplan-1' };
  assert.equal((await send([soon, far])).data.error, 'bad_reminder', 'the server refuses the lot');
  assert.deepEqual(reminderList([far, soon]), [soon]);
  assert.equal((await send(reminderList([far, soon]))).data.queued, 1);
});

test('a refused list is a problem to log; no signal or an update is not', () => {
  assert.equal(reminderProblem({ code: 'bad_reminder' }), true);
  for (const code of ['offline', 'maintenance', 'update_needed']) assert.equal(reminderProblem({ code }), false);
});
