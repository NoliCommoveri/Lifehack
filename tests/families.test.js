// Families, relationships, kids and adults (docs/FAMILIES-PLAN.md, session F1, Jen, Dec 2).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as fam from '../public/js/core/families.js';
import * as fc from '../public/js/core/feast.js';

const C = (id, name, extra = {}) => ({ id, data: { kind: 'person', name, ...extra } });
const contacts = [C('c1', 'Ashley', { relation: 'Daughter', kidAdult: 'adult' }), C('c2', 'David', { kidAdult: 'adult' }), C('c3', 'Caleb', { relation: 'Grandson', kidAdult: 'kid' }),
  C('c4', 'Lily', { kidAdult: 'kid' }), C('c5', 'Grace'), { id: 'd1', data: { kind: 'doctor', name: 'Dr. Patel' } }];
// A family's people are people (People P2): here the same ids, with their birthday by personId.
const bdays = [{ data: { date: '2008-11-02', contactId: 'c3', personId: 'c3' } }];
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

test('the family form: a name is needed, members must be people, a person is in one family at most', () => {
  assert.match(fam.cleanFamily({ name: ' ' }, contacts).error, /name/);
  assert.deepEqual(fam.cleanFamily({ name: ' Ashley’s  family ', members: ['c1', 'c1', 'gone'], note: '' }, contacts).data, { name: 'Ashley’s family', members: ['c1'], note: '' });
  const jen = { id: 'fj', data: { name: 'Jen’s family', members: ['c9', 'c4'] } };
  assert.deepEqual(fam.takeOutOfOthers([ashley, jen], 'fa', ['c4']), [{ id: 'fj', data: { name: 'Jen’s family', members: ['c9'] } }]);
  assert.equal(fam.familyOf([ashley, jen], 'c9').id, 'fj');
  const choices = fam.memberChoices(contacts.filter((r) => r.data.kind === 'person').map((r) => ({ id: r.id, name: r.data.name })), [ashley, jen], 'fj');
  assert.equal(choices.find((p) => p.id === 'c1').inOther, 'Ashley’s family');
  assert.deepEqual(choices.map((p) => p.name), ['Ashley', 'Caleb', 'David', 'Grace', 'Lily']);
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

// ---------- F2: Going, the cost for a family, sorting by it, and a birthday's family ----------
test('Going: kept as me and family ids; a removed family is dropped; tapping again takes it off', () => {
  const trip = { data: { year: 2027, going: ['fa', 'gone', 'me', 'fa'] } };
  assert.deepEqual(fc.goingOf(trip, [ashley]), ['fa', 'me']);
  assert.deepEqual(fc.goingOf(null, [ashley]), []);
  assert.deepEqual(fc.toggleGoing(['me'], 'fa'), ['me', 'fa']);
  assert.deepEqual(fc.toggleGoing(['me', 'fa'], 'me'), ['fa']);
});

test('the cost for who is going: adults and kids, a missing kid price, someone not set, two picks', () => {
  const heads = (id) => (id === 'fa' ? { adults: 2, kids: 4 } : { adults: 0, kids: 0 });
  const af = { id: 'fa', data: { name: 'Ashley’s family' } };
  const one = fc.goingGroup(['fa'], [af], heads), two = fc.goingGroup(['me', 'fa'], [af], heads);
  assert.equal(fc.goingLine({ costAdult: 25, costKid: 15.5 }, one), 'About $112 for Ashley’s family (2 adults, 4 kids)');
  assert.equal(fc.goingLine({ costAdult: 25, costKid: 15.5 }, two), 'About $137 for you and Ashley’s family (3 adults, 4 kids)');
  assert.equal(fc.goingLine({ costAdult: 25, costKid: '' }, one), 'About $150 for Ashley’s family (2 adults, 4 kids; kid price not set)');
  assert.equal(fc.goingLine({ costAdult: null, costKid: 12 }, one), '');
  assert.equal(fc.goingLine({ costAdult: 25 }, null), '');
  assert.equal(fc.goingLine({ costAdult: 25 }, fc.goingGroup(['me'], [af], heads)), 'About $25 for you (1 adult)');
  // Someone not set counts as an adult (F1's rule), from the family's own counts on the Feast's first day.
  const h = () => fam.headsOfCounts(fam.familyCounts(ashley, contacts, bdays, '2026-12-04'));
  assert.deepEqual(fc.goingGroup(['fa'], [ashley], h).heads, { adults: 4, kids: 1 });
});

test('sort by Cost: by the total for who is going, places with no total last, A to Z', () => {
  const P = (name, costAdult, costKid) => ({ data: { name, costAdult, costKid } });
  const list = [P('Zeke’s', null, 5), P('Crab Shack', 30, 10), P('Pancakes', 12, null), P('Alvin’s', null, null)];
  const g = { heads: { adults: 2, kids: 4 }, name: 'x' }, total = (d) => fc.groupCost(d, g.heads)?.total ?? null;
  assert.deepEqual(fc.sortPlaces(list, 'cost', total).map((r) => r.data.name), ['Pancakes', 'Crab Shack', 'Alvin’s', 'Zeke’s']);
  assert.deepEqual(fc.sortPlaces(list, 'cost').map((r) => r.data.name), ['Zeke’s', 'Pancakes', 'Crab Shack', 'Alvin’s']);
});

test('a birthday names the family its contact is in', () => {
  assert.equal(fam.familyNameOf([ashley], 'c3'), 'Ashley’s family');
  assert.equal(fam.familyNameOf([ashley], 'zz'), '');
  assert.equal(fam.familyNameOf([ashley], null), '');
});

// ---------- Contacts: families folded until she taps one (Jen, Dec 2) ----------
test('Family links: a family is folded to its name; tapping it shows its people and More about it; Personal contacts finds them by name', async () => {
  const cv = await import('../public/js/screens/contactview.js');
  const st = {};
  // People P2: a family's people are people (here the same ids, Caleb with his contact).
  const people = contacts.filter((r) => r.data.kind === 'person').map((r) => ({ id: r.id, data: { ...r.data, contactId: r.id === 'c3' ? 'c3' : null } }));
  const io = { st, contacts: () => contacts, people: () => people, families: () => [ashley], birthdays: () => bdays, today: () => '2026-12-04', canEdit: () => true, viewOnly: '', render: () => true, go: () => true };
  let html = cv.contactListK(io, 'fam');
  assert.match(html, /data-act="famFold" data-id="fa" aria-expanded="false"[\s\S]*Ashley’s family/);
  assert.doesNotMatch(html, /data-act="contactFold" data-id="c3"|More about Ashley’s family/);
  await cv.contactViewAct('famFold', { id: 'fa' }, io);
  html = cv.contactListK(io, 'fam');
  // Each opens their page in People; a phone mark for those in her contacts.
  assert.match(html, /aria-expanded="true"[\s\S]*data-act="personOpen" data-id="c3"><span class="what"><svg[\s\S]*Caleb[\s\S]*data-act="personOpen" data-id="c4"><span class="what">Lily[\s\S]*data-act="famOpen" data-id="fa">More about Ashley’s family/);
  // People (Jen, Dec 4): families are on Family links; Personal contacts lists people, with no families.
  st.contactSearch = 'cal';
  html = cv.contactListK(io, 'person');
  assert.match(html, /Caleb/);
  assert.doesNotMatch(html, /famFold/);
});

test('someone who passed away: In loving memory, counted as neither, listed last (Jen, Dec 3)', () => {
  const people = [C('w', 'Walt', { relation: 'Uncle', kidAdult: 'adult' }), C('a', 'Ann', { kidAdult: 'adult' })];
  const bdays = [{ data: { contactId: 'w', personId: 'w', date: '1944-12-20', died: '2023-12-12' } }];
  const g = fam.groupOf(people[0].data, bdays, 'w', '2026-12-03');
  assert.deepEqual(g, { is: 'passed', age: 78, from: 'passed' });
  assert.equal(fam.personLine(people[0].data, g), 'Uncle · In loving memory');
  // Before the day they passed, they were an adult.
  assert.equal(fam.groupOf(people[0].data, bdays, 'w', '2020-01-01').is, 'adult');
  const f = { id: 'f', data: { name: 'Fam', members: ['w', 'a'] } };
  assert.deepEqual(fam.membersOf(f, people, bdays, '2026-12-03').map((m) => m.name), ['Ann', 'Walt']);
  assert.deepEqual(fam.familyCounts(f, people, bdays, '2026-12-03'), { adults: 1, kids: 0, unset: 0 });
});

test('Make a family (People P2): the first one ticked ticks everyone with their last name who isn’t in another family', () => {
  const P = (id, first, last) => ({ id, data: { first, last, name: [first, last].filter(Boolean).join(' ') } });
  const people = [P('a', 'Jen', 'Smith'), P('b', 'Mike', 'Smith'), P('c', 'Emma', 'smith'), P('d', 'Ruth', 'Jones'), P('e', 'Noah', 'Smith'), P('f', 'Aunt Ruth', '')];
  const other = { id: 'fo', data: { name: 'Other', members: ['e'] } };
  assert.deepEqual(fam.tickSameLast([], 'a', people, [other], null), ['a', 'b', 'c']);
  assert.deepEqual(fam.tickSameLast(['a'], 'd', people, [other], null), ['a', 'd'], 'only the first tick');
  assert.deepEqual(fam.tickSameLast([], 'f', people, [], null), ['f'], 'no last name');
  // A person's group comes from their birthday by personId.
  assert.equal(fam.groupOfPerson({ kidAdult: 'adult' }, [{ data: { personId: 'x', date: '2016-05-01' } }], 'x', '2026-12-04').is, 'kid');
});
