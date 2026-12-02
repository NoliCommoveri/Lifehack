// Families, relationships, kids and adults (docs/FAMILIES-PLAN.md, session F1, Jen, Dec 2).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fam from '../public/js/core/families.js';
import * as fc from '../public/js/core/feast.js';

const C = (id, name, extra = {}) => ({ id, data: { kind: 'person', name, ...extra } });
const contacts = [C('c1', 'Ashley', { relation: 'Daughter', kidAdult: 'adult' }), C('c2', 'David', { kidAdult: 'adult' }), C('c3', 'Caleb', { relation: 'Grandson', kidAdult: 'kid' }),
  C('c4', 'Lily', { kidAdult: 'kid' }), C('c5', 'Grace'), { id: 'd1', data: { kind: 'doctor', name: 'Dr. Patel' } }];
const bdays = [{ data: { date: '2008-11-02', contactId: 'c3' } }];
const ashley = { id: 'fa', data: { name: 'Ashley’s family', members: ['c1', 'c2', 'c3', 'c4', 'c5'], note: '' } };

test('age on a day, with the birthday not yet come', () => {
  assert.equal(fam.ageOn('2008-11-02', '2026-11-01'), 17);
  assert.equal(fam.ageOn('2008-11-02', '2026-11-02'), 18);
  assert.equal(fam.ageOn('2016-02-29', '2026-02-28'), 9);
  assert.equal(fam.ageOn('', '2026-11-02'), null);
});

test('a birthday wins over the Kid or adult choice: a kid who turns 18 is an adult by herself', () => {
  assert.deepEqual(fam.ageGroup({ kidAdult: 'kid' }, '2008-11-02', '2026-11-01'), { is: 'kid', age: 17, from: 'birthday' });
  assert.deepEqual(fam.ageGroup({ kidAdult: 'kid' }, '2008-11-02', '2026-11-02'), { is: 'adult', age: 18, from: 'birthday' });
  assert.deepEqual(fam.ageGroup({ kidAdult: 'adult' }, '', '2026-11-02'), { is: 'adult', age: null, from: 'choice' });
  assert.deepEqual(fam.ageGroup({}, '', '2026-11-02'), { is: '', age: null, from: '' });
  assert.equal(fam.personLine({ relation: 'Grandson' }, { is: 'kid', age: 9 }), 'Grandson · Kid, 9');
  assert.equal(fam.personLine({ relation: '' }, { is: '' }), 'Person');
});

test('a family counts its adults and kids on a day; adults first, kids oldest first', () => {
  assert.deepEqual(fam.familyCounts(ashley, contacts, bdays, '2026-12-04'), { adults: 3, kids: 1, unset: 1 });
  assert.deepEqual(fam.familyCounts(ashley, contacts, bdays, '2026-10-01'), { adults: 2, kids: 2, unset: 1 });
  assert.equal(fam.countsText({ adults: 3, kids: 1, unset: 1 }), '3 adults, 1 kid, 1 not set');
  assert.equal(fam.countsText({ adults: 0, kids: 0, unset: 0 }), 'No one yet');
  assert.deepEqual(fam.membersOf(ashley, contacts, bdays, '2026-10-01').map((m) => m.name), ['Ashley', 'David', 'Caleb', 'Lily', 'Grace']);
  // Someone not set counts as an adult in a split.
  assert.deepEqual(fam.headsOfCounts({ adults: 3, kids: 1, unset: 1 }), { adults: 4, kids: 1 });
});

test('the family form: a name is needed, members must be contacts, a person is in one family at most', () => {
  assert.match(fam.cleanFamily({ name: ' ' }, contacts).error, /name/);
  assert.deepEqual(fam.cleanFamily({ name: ' Ashley’s  family ', members: ['c1', 'c1', 'gone'], note: '' }, contacts).data, { name: 'Ashley’s family', members: ['c1'], note: '' });
  const jen = { id: 'fj', data: { name: 'Jen’s family', members: ['c9', 'c4'] } };
  assert.deepEqual(fam.takeOutOfOthers([ashley, jen], 'fa', ['c4']), [{ id: 'fj', data: { name: 'Jen’s family', members: ['c9'] } }]);
  assert.equal(fam.familyOf([ashley, jen], 'c9').id, 'fj');
  const choices = fam.memberChoices(contacts, [ashley, jen], 'fj');
  assert.equal(choices.find((p) => p.id === 'c1').inOther, 'Ashley’s family');
  assert.ok(!choices.some((p) => p.id === 'd1'), 'only people, not doctors');
});

test('split by people: kids full, half or free, to the cent, pennies to her', () => {
  const lines = [{ key: 'me', adults: 1, kids: 0 }, { key: 'f:a', adults: 2, kids: 4 }, { key: 'f:b', adults: 2, kids: 5 }];
  assert.deepEqual(fam.splitByPeople(1400, lines, 1), { me: 100, 'f:a': 600, 'f:b': 700 });
  const half = fam.splitByPeople(1000, lines, 0.5);
  assert.equal(Math.round((half.me + half['f:a'] + half['f:b']) * 100), 100000);
  assert.deepEqual(fam.splitByPeople(1000, lines, 0), { me: 200, 'f:a': 400, 'f:b': 400 });
  assert.equal(fam.peopleSplitText(lines, 0.5), '5 adults, 9 kids at half');
  assert.equal(fam.cleanKidShare('0.5'), 0.5); assert.equal(fam.cleanKidShare('0'), 0); assert.equal(fam.cleanKidShare(''), 1);
});

test('a shared cost split by family: one line per family, heads kept on the record', () => {
  const heads = { me: { adults: 1, kids: 0 }, 'f:fj': { adults: 2, kids: 2 }, 'f:fa': { adults: 3, kids: 2 } };
  const form = { what: 'Beach house', amount: '2400', paidOn: '2026-09-20', me: true, split: 'people', kidShare: 0.5,
    people: [{ key: 'f:fj', who: null, name: 'Jen’s family' }, { key: 'f:fa', who: null, name: 'Ashley’s family' }] };
  const { data } = fc.cleanShared(form, 2026, '2026-12-04', (k) => heads[k]);
  assert.equal(data.split, 'people'); assert.equal(data.kidShare, 0.5); assert.equal(data.even, false);
  assert.deepEqual(data.shares.map((x) => [x.key, x.amount, x.adults, x.kids]), [['me', 300, 1, 0], ['f:fj', 900, 2, 2], ['f:fa', 1200, 3, 2]]);
  assert.equal(fc.splitLine(data), 'Split by people: 6 adults, 4 kids at half');
  // Evenly: each line the same.
  assert.deepEqual(fc.cleanShared({ ...form, split: 'even' }, 2026, '2026-12-04').data.shares.map((x) => x.amount), [800, 800, 800]);
  // An older form's even: false still reads as typed amounts.
  assert.equal(fc.splitOf({ even: false }), 'amounts'); assert.equal(fc.splitOf({}), 'even');
  assert.equal(fc.keyWho('f:fj'), null); assert.equal(fc.keyWho('c:Jen'), 'c:Jen');
  // A family's payback is one line.
  const rec = { id: 's1', data };
  const owed = fc.sharedOwed(rec, [{ data: { shared: 's1', key: 'f:fa', amount: 1200, on: '2026-10-01' } }]);
  assert.deepEqual(owed.map((p) => [p.key, p.owed]), [['f:fj', 900], ['f:fa', 0]]);
});

test('I’ll cover it: a family’s share she pays herself is no longer owed, and never counts as second tithe paid back', () => {
  const rec = { id: 's1', data: { year: 2026, what: 'Beach house', amount: 2400, paidOn: '2026-09-20', titheExpense: 'e1',
    shares: [{ key: 'me', amount: 800, me: true }, { key: 'f:fj', name: 'Jen’s family', amount: 800 }, { key: 'f:fa', name: 'Ashley’s family', amount: 800 }] } };
  const p = fc.sharedOwed(rec, []).find((x) => x.key === 'f:fj');
  const cover = { id: 'b1', data: { shared: 's1', ...fc.coverBack(p, '2026-12-04') } };
  assert.deepEqual(cover.data, { shared: 's1', key: 'f:fj', name: 'Jen’s family', amount: 800, on: '2026-12-04', to: 'covered' });
  assert.deepEqual(fc.owedTotals([rec], [cover], 2026).people.map((x) => [x.name, x.owed]), [['Ashley’s family', 800]]);
  assert.deepEqual(fc.titheBacks([rec], [cover]), {});
});

test('covering some of a family: each person’s part, the picked ones only, never more than owed', () => {
  const members = [{ id: 'c1', name: 'Jen', is: 'adult' }, { id: 'c2', name: 'Mike', is: 'adult' }, { id: 'c3', name: 'Emma', is: 'kid' }, { id: 'c4', name: 'Noah', is: 'kid' }];
  assert.deepEqual(fc.memberParts(900, members, 'people', 0.5).map((x) => x.amount), [300, 300, 150, 150]);
  assert.deepEqual(fc.memberParts(800, members, 'even', 0.5).map((x) => x.amount), [200, 200, 200, 200]);
  const parts = fc.memberParts(900, members, 'people', 0.5);
  assert.deepEqual(fc.coverSome(parts, ['c3', 'c4'], 900), { amount: 300, members: ['c3', 'c4'], names: 'Emma and Noah' });
  assert.equal(fc.coverSome(parts, ['c1', 'c2', 'c3'], 500).amount, 500);
  assert.match(fc.coverSome(parts, [], 900).error, /Pick/);
  assert.equal(fc.namesText(['A', 'B', 'C']), 'A, B and C');
  const back = { data: { shared: 's1', ...fc.coverBack({ key: 'f:fj', name: 'Jen’s family', owed: 900 }, '2026-12-04', fc.coverSome(parts, ['c3'], 900)) } };
  assert.deepEqual([back.data.amount, back.data.names, back.data.to], [150, 'Emma', 'covered']);
  assert.deepEqual(fc.coveredMembers([back], 's1', 'f:fj'), ['c3']);
});

test('paid for her: a gift unless she says she’ll pay them back; what she owes until she has', () => {
  const g = (id, d) => ({ id, data: { year: 2026, key: 'c:Jen', who: 'c:Jen', name: 'Jen', what: 'Dinner', amount: 64, on: '2026-09-28', note: '', ...d } });
  const gifts = [g('g1', {}), g('g2', { repay: true }), g('g3', { repay: true, paid: { on: '2026-10-01', titheExpense: null } }), g('g4', { repay: true, amount: null })];
  assert.deepEqual(fc.youOwe(gifts, 2026), { total: 64, people: [{ name: 'Jen', owed: 64 }] });
  // The form keeps the choice made on the list.
  assert.equal(fc.cleanGift({ ...gifts[1].data, amount: '64' }, 2026, '2026-12-04').data.repay, true);
  assert.equal(fc.cleanGift({ ...gifts[0].data, amount: '64' }, 2026, '2026-12-04').data.repay, undefined);
  assert.match(fc.cleanGiftPaid({ on: '2027-01-01' }, '2026-12-04').error, /after today/);
});
