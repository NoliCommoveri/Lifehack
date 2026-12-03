// Anniversaries (Birthdays and milestones M2, docs/SPECIAL-DAYS-PLAN.md, Jen, Dec 3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as an from '../public/js/core/anniversaries.js';

const rec = (id, data) => ({ id, data });
const wed = { what: 'Wedding', date: '2001-12-15', people: ['c:Jen', 'c:Mike'] };

test('which one it is, worked out each year, with the big ones starred', () => {
  assert.deepEqual(an.nextAnniv(wed, '2026-12-03'), { date: '2026-12-15', years: 25, days: 12, big: true });
  assert.equal(an.nextAnniv(wed, '2026-12-16').years, 26);
  assert.equal(an.annivLabel(wed, 25), '25th wedding anniversary');
  assert.equal(an.annivLabel({ what: 'Started work' }, 3), '3rd work anniversary');
  assert.equal(an.annivLabel({ what: 'Moved to Tennessee' }, 1), '1st anniversary: Moved to Tennessee');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 112].map(an.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '112th']);
  assert.deepEqual(an.ANNIV_BIG.map(an.annivIsBig), [true, true, true, true]);
  assert.equal(an.annivIsBig(26), false);
  // The day it happened isn't an anniversary; the first is a year later.
  const fresh = { what: 'Baptism', date: '2026-11-01', people: ['me'] };
  assert.deepEqual(an.nextAnniv(fresh, '2026-12-03'), { date: '2027-11-01', years: 1, days: 333, big: false });
  assert.deepEqual(an.annivsOn([rec('a', fresh)], '2026-11-01'), []);
  // Feb 29 shows on Feb 28 in other years.
  assert.equal(an.annivIn({ date: '2000-02-29' }, 2027), '2027-02-28');
  assert.deepEqual(an.annivsOn([rec('w', wed)], '2026-12-15'), [{ id: 'w', kind: 'anniv', years: 25, big: true }]);
});

test('who it is for, and would have been once one of them passed away', () => {
  const names = { 'c:Jen': 'Jen', 'c:Mike': 'Mike', 'c:Walt': 'Walt' };
  assert.equal(an.annivWho(wed, (id) => names[id] || ''), 'Jen and Mike');
  assert.equal(an.annivWho({ people: ['me', 'c:Walt'] }, (id) => names[id] || ''), 'You and Walt');
  assert.equal(an.annivWho({ people: ['c:gone'] }, () => ''), 'Someone');
  const ours = { what: 'Wedding', date: '1966-06-18', people: ['me', 'c:Walt'] };
  const bdays = [rec('b', { contactId: 'c:Walt', date: '1944-12-20', died: '2023-12-12' })];
  assert.equal(an.annivPassed(ours, bdays, '2026-06-18'), true);
  assert.equal(an.annivPassed(ours, bdays, '2020-06-18'), false);
  assert.equal(an.annivLine(ours, 60, true), 'would have been 60 years');
  assert.equal(an.annivLine(ours, 54, false), '54th wedding anniversary');
});

test('the form: what, who (one or two), and the day with the year', () => {
  const today = '2026-12-03';
  assert.match(an.cleanAnniv({ what: '', people: ['me'], date: '2001-12-15' }, today).error, /Pick what/);
  assert.match(an.cleanAnniv({ what: 'Wedding', people: [], date: '2001-12-15' }, today).error, /Pick who/);
  assert.match(an.cleanAnniv({ what: 'Wedding', people: ['me'], date: '' }, today).error, /with the year/);
  assert.ok(an.cleanAnniv({ what: 'Wedding', people: ['me'], date: '2001-02-29' }, today).error);
  assert.ok(an.cleanAnniv({ what: 'Wedding', people: ['me'], date: '2027-01-01' }, today).error);
  const ok = an.cleanAnniv({ what: '  Moved   in ', people: ['me', 'me', 'c:a', 'c:b'], date: '2001-12-15' }, today).anniversary;
  assert.equal(ok.what, 'Moved in');
  assert.deepEqual(ok.people, ['me', 'c:a']);
  assert.deepEqual(ok.remind, { month: true, week: true, day: true, morning: true });
});

test('reminders: a month before only for the big ones, and never a name', () => {
  const now = Date.parse('2026-11-10T12:00:00Z');
  const out = an.annivReminders([rec('wwwwwwwwwwww', { ...wed, remind: an.ANNIV_REMIND })], '2026-11-10', 'America/New_York', now, 40);
  assert.deepEqual(out.map((r) => r.text), ['A big anniversary in a month', 'An anniversary in a week', 'An anniversary tomorrow', 'An anniversary today']);
  assert.ok(out.every((r) => !/Jen|Mike/.test(r.text)));
  const small = an.annivReminders([rec('x', { ...wed, date: '2002-12-15', remind: an.ANNIV_REMIND })], '2026-11-10', 'America/New_York', now, 40);
  assert.equal(small.length, 3); // the 24th: no month-before reminder
});

test('Birthdays and milestones: Find someone filters by name as she types (Jen, Dec 3)', async () => {
  const { msRowsB } = await import('../public/js/screens/bdayview.js');
  const mx = { today: '2026-12-03', bdays: [rec('b1', { name: 'Uncle Walt', date: '1944-12-20', died: '2023-12-12' }), rec('b2', { name: 'Cousin Beth', date: '1988-12-09' })],
    annivs: [rec('a1', wed)], nameOf: (id) => ({ 'c:Jen': 'Jen', 'c:Mike': 'Mike' })[id] || '', famName: () => '', openB: (id) => `data-id="${id}"`, openA: (id) => `data-id="${id}"`, canEdit: true };
  const walt = msRowsB(mx, 'all', 'walt');
  assert.match(walt, /Remembering Uncle Walt/);
  assert.match(walt, /would have been 82/);
  assert.doesNotMatch(walt, /Cousin Beth|Jen and Mike/);
  assert.match(msRowsB(mx, 'all', 'MIKE'), /Jen and Mike/);
  assert.doesNotMatch(msRowsB(mx, 'anniv', 'beth'), /Cousin Beth/);
  assert.match(msRowsB(mx, 'all', 'zzz'), /No one by that name/);
  assert.equal((msRowsB(mx, 'all', '').match(/class="evrow"/g) || []).length, 4);
});
