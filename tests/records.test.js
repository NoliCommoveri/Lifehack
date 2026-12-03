import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as bd from '../public/js/core/birthdays.js';
import * as bible from '../public/js/core/bible.js';
import * as visits from '../public/js/core/visits.js';
import * as exp from '../public/js/core/expenses.js';
import * as ds from '../public/js/core/desserts.js';

const rec = (id, data) => ({ id, data });

test('birthdays: the age is worked out, and Feb 29 shows on Feb 28 in other years', () => {
  const beth = { name: 'Beth', date: '1988-12-09' };
  assert.deepEqual(bd.nextBirthday(beth, '2026-11-28'), { date: '2026-12-09', turns: 38, days: 11 });
  assert.deepEqual(bd.nextBirthday(beth, '2026-12-09'), { date: '2026-12-09', turns: 38, days: 0 });
  assert.equal(bd.nextBirthday(beth, '2026-12-10').date, '2027-12-09');
  const leap = { name: 'Leap', date: '1960-02-29' };
  assert.equal(bd.birthdayIn(leap, 2027), '2027-02-28');
  assert.equal(bd.birthdayIn(leap, 2028), '2028-02-29');
  assert.deepEqual(bd.birthdaysOn([rec('a', leap)], '2027-02-28'), [{ id: 'a', name: 'Leap', kind: 'bday', turns: 67, passed: false }]);
  assert.deepEqual(bd.birthdaysOn([rec('a', leap)], '2028-02-28'), []);
  // Before they were born, nothing shows.
  assert.deepEqual(bd.birthdaysOn([rec('b', { name: 'Baby', date: '2026-06-01' })], '2025-06-01'), []);
  const order = bd.upcoming([rec('1', { name: 'Zed', date: '1950-01-14' }), rec('2', beth)], '2026-11-28');
  assert.deepEqual(order.map((r) => r.data.name), ['Beth', 'Zed']);
});

test('a birthday always needs the year; the day must be real and not in the future', () => {
  const today = '2026-11-28';
  assert.ok(bd.cleanBirthday({ name: '', date: '1988-12-09' }, today).error);
  assert.match(bd.cleanBirthday({ name: 'Beth', date: '' }, today).error, /with the year/);
  assert.match(bd.cleanBirthday({ name: 'Beth', date: '12-09' }, today).error, /with the year/);
  assert.ok(bd.cleanBirthday({ name: 'Beth', date: '1987-02-29' }, today).error); // 1987 had no Feb 29
  assert.ok(bd.cleanBirthday({ name: 'Beth', date: '2027-01-01' }, today).error);
  const ok = bd.cleanBirthday({ name: '  Cousin   Beth ', date: '1988-12-09' }, today).birthday;
  assert.equal(ok.name, 'Cousin Beth');
  assert.deepEqual(ok.remind, { week: true, day: true, morning: true });
});

test('birthday reminders: a week before, the day before and that morning, with no name', () => {
  const list = [rec('bday0000001', { name: 'Beth', date: '1988-12-09', remind: { week: true, day: true, morning: true } })];
  const now = Date.parse('2026-11-28T12:00:00Z');
  const out = bd.birthdayReminders(list, '2026-11-28', 'America/New_York', now);
  assert.deepEqual(out.map((r) => r.text), ['A birthday in a week', 'A birthday tomorrow', 'A birthday today']);
  assert.equal(new Date(out[2].at).toISOString(), '2026-12-09T13:00:00.000Z'); // 8:00 am Eastern
  assert.ok(out.every((r) => !r.text.includes('Beth')));
  const off = bd.birthdayReminders([rec('x1', { ...list[0].data, remind: { week: false, day: false, morning: true } })], '2026-11-28', 'America/New_York', now);
  assert.equal(off.length, 1);
});

test('the day they passed away: would have been, remembering every year, lived to (Jen, Dec 3)', () => {
  const walt = { name: 'Walt', date: '1944-12-20', died: '2023-12-12' };
  assert.equal(bd.livedTo(walt), 78);
  assert.deepEqual(bd.nextBirthday(walt, '2026-12-03'), { date: '2026-12-20', turns: 82, days: 17 });
  assert.equal(bd.turnsText(82, bd.passedBy(walt, '2026-12-20')), 'Would have been 82');
  assert.deepEqual(bd.nextRemembering(walt, '2026-12-03'), { date: '2026-12-12', years: 3, days: 9 });
  assert.deepEqual(bd.birthdaysOn([rec('w', walt)], '2026-12-12'), [{ id: 'w', name: 'Walt', kind: 'remember', years: 3 }]);
  assert.deepEqual(bd.birthdaysOn([rec('w', walt)], '2026-12-20'), [{ id: 'w', name: 'Walt', kind: 'bday', turns: 82, passed: true }]);
  // The day itself isn't a remembering day; a birthday before they passed still says Turns.
  assert.deepEqual(bd.birthdaysOn([rec('w', walt)], '2023-12-12'), []);
  assert.equal(bd.birthdaysOn([rec('w', walt)], '2022-12-20')[0].passed, false);
  assert.equal(bd.yearsText(1), '1 year');
  // The list: a line for the birthday and one for the day to remember, soonest first.
  const list = bd.upcoming([rec('w', walt)], '2026-12-03');
  assert.deepEqual(list.map((r) => [r.kind, r.next.date]), [['remember', '2026-12-12'], ['bday', '2026-12-20']]);
  // Feb 29 shows on Feb 28 in other years, as birthdays do.
  assert.equal(bd.rememberIn({ died: '2024-02-29' }, 2027), '2027-02-28');
});

test('the day they passed away is checked, and has its own reminders (That morning by default)', () => {
  const today = '2026-12-03', base = { name: 'Walt', date: '1944-12-20' };
  assert.match(bd.cleanBirthday({ ...base, died: '1940-01-01' }, today).error, /before their birthday/);
  assert.match(bd.cleanBirthday({ ...base, died: '2027-01-01' }, today).error, /hasn’t happened yet/);
  assert.ok(bd.cleanBirthday({ ...base, died: '2023-02-29' }, today).error);
  const ok = bd.cleanBirthday({ ...base, died: '2023-12-12' }, today).birthday;
  assert.equal(ok.died, '2023-12-12');
  assert.deepEqual(ok.rememberRemind, { week: false, day: false, morning: true });
  assert.equal('died' in bd.cleanBirthday(base, today).birthday, false);
  const now = Date.parse('2026-12-03T12:00:00Z');
  const out = bd.birthdayReminders([rec('wwwwwwww', { ...ok, remind: { week: false, day: false, morning: false } })], today, 'America/New_York', now);
  assert.deepEqual(out.map((r) => r.text), ['A day to remember today']);
  assert.equal(new Date(out[0].at).toISOString(), '2026-12-12T13:00:00.000Z');
  assert.ok(out.every((r) => !r.text.includes('Walt')));
});

test('Bible study: next chapter, books, and totals', () => {
  assert.equal(bible.TOTAL_CHAPTERS, 1189);
  assert.equal(bible.BOOKS.length, 66);
  let marks = {};
  assert.deepEqual(bible.nextChapter(marks), { book: 'Genesis', ch: 1 });
  marks.Ruth = bible.setChapters(null, 'Ruth', [3], true, '2026-11-27', 1);
  assert.deepEqual(bible.nextChapter(marks), { book: 'Ruth', ch: 4 });
  marks.Ruth = bible.setChapters(marks.Ruth, 'Ruth', [4], true, '2026-11-28', 2);
  assert.deepEqual(bible.nextChapter(marks), { book: '1 Samuel', ch: 1 }); // the next book
  assert.deepEqual(bible.lastStudied(marks), { book: 'Ruth', ch: 4, date: '2026-11-28' });
  marks.Ruth = bible.setChapters(marks.Ruth, 'Ruth', [1, 2], true, '2026-11-28', 3);
  assert.equal(bible.isDone(marks, 'Ruth'), true);
  assert.equal(bible.totals(marks).books, 1);
  assert.equal(bible.totals(marks).ot, 4);
  // Unmarking the last one studied falls back to another she studied.
  marks.Ruth = bible.setChapters(marks.Ruth, 'Ruth', [2], false, '2026-11-28', 4);
  assert.deepEqual(marks.Ruth.chapters, [1, 3, 4]);
  assert.equal(marks.Ruth.last.ch, 4); // the highest one still marked
  marks.Ruth = bible.setChapters(marks.Ruth, 'Ruth', [99], true, '2026-11-28', 5); // no chapter 99
  assert.deepEqual(marks.Ruth.chapters, [1, 3, 4]);
  // Revelation's last chapter wraps to Genesis, skipping what's done.
  marks = { Revelation: bible.setChapters(null, 'Revelation', [22], true, 'd', 1), Genesis: bible.setChapters(null, 'Genesis', [1], true, 'd', 0) };
  assert.deepEqual(bible.nextChapter(marks), { book: 'Genesis', ch: 2 });
  assert.equal(bible.chapterName('Psalms', 23), 'Psalm 23');
});

test('visits: past doctor appointments, not cancelled ones, filtered by doctor or kind', () => {
  const contacts = [rec('c1', { kind: 'doctor', name: 'Dr. Patel', specialty: 'Family medicine' }), rec('c2', { kind: 'doctor', name: 'Dr. Nguyen', specialty: 'Eye doctor' }), rec('c3', { kind: 'person', name: 'Beth' })];
  const ev = (id, date, title, contactId, extra = {}) => rec(id, { kind: 'appointment', title, date, time: '10:00', repeat: null, exceptions: [], marks: {}, contactId, notes: '', ...extra });
  const events = [
    ev('e1', '2026-06-10', 'Checkup', 'c1', { notes: 'Lab work too' }),
    ev('e2', '2026-03-02', 'Eye exam', 'c2'),
    ev('e3', '2026-10-01', 'Follow-up', 'c1', { marks: { '2026-10-01': 'cancelled' } }),
    ev('e4', '2026-10-05', 'Lunch', 'c3'),
    ev('e5', '2026-12-08', 'Checkup', 'c1'), // still ahead
    rec('e6', { kind: 'event', title: 'Church', date: '2026-05-01', time: '', repeat: null, exceptions: [], marks: {}, contactId: 'c1' }),
  ];
  const list = visits.visits(events, contacts, '2026-11-28');
  assert.deepEqual(list.map((v) => v.id), ['e1', 'e2']);
  assert.equal(list[0].doctor, 'Dr. Patel'); assert.equal(list[0].notes, 'Lab work too');
  const f = visits.visitFilters(list);
  assert.deepEqual(f.kinds.sort(), ['Eye doctor', 'Family medicine']);
  assert.deepEqual(visits.filterVisits(list, { kind: 'Eye doctor' }).map((v) => v.id), ['e2']);
  assert.deepEqual(visits.filterVisits(list, { doctor: 'c1' }).map((v) => v.id), ['e1']);
  // A repeating checkup is one visit per time it came.
  const rep = [ev('r1', '2026-01-15', 'Checkup', 'c1', { repeat: { freq: 'monthly', interval: 3 } })];
  assert.deepEqual(visits.visits(rep, contacts, '2026-11-28').map((v) => v.date), ['2026-10-15', '2026-07-15', '2026-04-15', '2026-01-15']);
});

test('past surgeries and procedures', () => {
  assert.ok(visits.cleanProcedure({ what: '' }).error);
  assert.ok(visits.cleanProcedure({ what: 'Knee', when: '15' }).error);
  assert.equal(visits.cleanProcedure({ what: ' Knee scope ', when: '2015' }).procedure.what, 'Knee scope');
  // The month is optional; a month needs a year. "Where it happened" is kept as typed.
  assert.equal(visits.cleanProcedure({ what: 'Knee', year: '2015', month: '' }).procedure.when, '2015');
  assert.equal(visits.cleanProcedure({ what: 'Knee', year: '2015', month: '05' }).procedure.when, '2015-05');
  assert.equal(visits.cleanProcedure({ what: 'Knee', year: '', month: '' }).procedure.when, '');
  assert.match(visits.cleanProcedure({ what: 'Knee', year: '', month: '05' }).error, /year too/);
  assert.ok(visits.cleanProcedure({ what: 'Knee', year: '2015', month: '13' }).error);
  assert.equal(visits.cleanProcedure({ what: 'Knee', when: '2015-05' }).procedure.when, '2015-05', 'an older record keeps its month');
  const p = visits.cleanProcedure({ what: 'Knee scope', who: 'Dr. Lee', where: ' Erlanger Hospital ', year: '2015', month: '05' }).procedure;
  assert.deepEqual(p, { what: 'Knee scope', who: 'Dr. Lee', where: 'Erlanger Hospital', when: '2015-05', notes: '' });
  const order = visits.procedureOrder([rec('a', { what: 'A', when: '2015' }), rec('b', { what: 'B', when: '' }), rec('c', { what: 'C', when: '2019' })]);
  assert.deepEqual(order.map((r) => r.id), ['c', 'a', 'b']);
});

test('expenses and spending by event, with second tithe from her own money', () => {
  assert.ok(exp.cleanExpense({ amount: '' }).error);
  assert.deepEqual(exp.cleanExpense({ amount: '$25.004', kind: 'Copay' }).expense, { amount: 25, kind: 'Copay', note: '' });
  assert.equal(exp.cleanExpense({ amount: '10', kind: 'Rocket' }).expense.kind, 'Other');
  const e = [rec('x1', { eventId: 'e1', date: '2026-06-10', title: 'Dr. Patel', kind: 'Copay', amount: 25, note: '' }),
    rec('x2', { eventId: 'e1', date: '2026-09-10', title: 'Dr. Patel', kind: 'Copay', amount: 25, note: '', file: { id: 'f1', kind: 'photo' } }),
    rec('x3', { eventId: 'e9', date: '2026-07-01', title: 'Trip', kind: 'Gas', amount: 40.5, note: '' })];
  assert.equal(exp.total(exp.expensesOn(e, 'e1', '2026-06-10')), 25);
  const t = [rec('t1', { date: '2027-10-17', holyDayId: '2027-tabernacles', amount: 500, over: 40 }), rec('t2', { date: '2027-10-23', holyDayId: '2027-lgd', amount: 60, over: 0 })];
  const groups = exp.spendingByEvent(e, t, { holyName: () => 'Feast of Tabernacles 2027', groupOf: (id) => id.replace('lgd', 'tabernacles') });
  assert.deepEqual(groups.map((g) => [g.title, g.total, g.own]), [['Feast of Tabernacles 2027', 560, 40], ['Dr. Patel', 50, 0], ['Trip', 40.5, 0]]);
  assert.equal(groups[1].items[0].file.id, 'f1');
});

test('desserts: what she hasn’t made in a while, and who she takes them to', () => {
  const dl = [rec('1', { date: '2026-11-24', dessert: 'Pecan pie', to: 'Joan next door' }), rec('2', { date: '2026-07-28', dessert: 'Pound cake', to: 'Joan' })];
  const names = ['Pecan pie', 'Pound cake', 'Lemon bars'];
  assert.deepEqual(ds.longestAgo(names, dl).map((x) => x.name), ['Lemon bars', 'Pound cake', 'Pecan pie']);
  assert.equal(ds.usualRecipient(dl), 'Joan next door');
  assert.ok(ds.addName(names, 'pecan PIE').error);
  assert.deepEqual(ds.addName(names, ' Coconut cake ').names.slice(-1), ['Coconut cake']);
  assert.ok(ds.cleanDelivery({ date: '2026-11-28', dessert: '' }).error);
});
