// People behind Birthdays and milestones (core/people.js, Jen, Dec 3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as pp from '../public/js/core/people.js';
import * as an from '../public/js/core/anniversaries.js';

const rec = (id, data) => ({ id, data });
const contacts = [rec('cJen', { kind: 'person', name: 'Jen' }), rec('cMike', { kind: 'person', name: 'Mike' }), rec('cDoc', { kind: 'doctor', name: 'Dr. Patel' }), rec('cWalt', { kind: 'person', name: 'Uncle Walt' })];

test('moving old links: every Person contact, birthday and anniversary gets its person, once', () => {
  const bdays = [rec('b1', { name: 'Jen', date: '1988-12-09', contactId: 'cJen' }), rec('b2', { name: 'Aunt Ruth', date: '1950-01-14', contactId: null }),
    rec('b3', { name: 'Uncle Walt', date: '1944-12-20', contactId: 'cWalt', died: '2023-12-12' })];
  const annivs = [rec('a1', { what: 'Wedding', date: '2001-12-15', people: ['cJen', 'cMike'] }), rec('a2', { what: 'Baptism', date: '1985-04-06', people: ['me'] })];
  const plan = pp.planPeople({ contacts, bdays, annivs, people: [] });
  // People: the three Person contacts (not the doctor), and Aunt Ruth, who isn't in her contacts.
  assert.deepEqual(plan.people.map((p) => [p.id, p.data.name, p.data.contactId]).sort(), [
    ['pb-b2', 'Aunt Ruth', null], ['pc-cJen', 'Jen', 'cJen'], ['pc-cMike', 'Mike', 'cMike'], ['pc-cWalt', 'Uncle Walt', 'cWalt']]);
  // Birthdays point at their person and lose the old contact link.
  assert.deepEqual(plan.bdays.map((b) => [b.id, b.data.personId, 'contactId' in b.data]), [['b1', 'pc-cJen', false], ['b2', 'pb-b2', false], ['b3', 'pc-cWalt', false]]);
  assert.equal(plan.bdays[2].data.died, '2023-12-12');
  // The wedding points at Jen's and Mike's people; the baptism (Me) has nothing to move.
  assert.deepEqual(plan.annivs, [rec('a1', { what: 'Wedding', date: '2001-12-15', people: ['pc-cJen', 'pc-cMike'] })]);
  // Run again on what it wrote: nothing more to do.
  const people = plan.people, after = (list, moved) => list.map((r) => moved.find((m) => m.id === r.id) || r);
  assert.deepEqual(pp.planPeople({ contacts, bdays: after(bdays, plan.bdays), annivs: after(annivs, plan.annivs), people }), { people: [], bdays: [], annivs: [] });
});

test('two phones moving the same records write the same people', () => {
  const bdays = [rec('b1', { name: 'Jen', date: '1988-12-09', contactId: 'cJen' }), rec('b2', { name: 'Ruth', date: '1950-01-14' })];
  assert.deepEqual(pp.planPeople({ contacts, bdays }), pp.planPeople({ contacts, bdays }));
});

test('a person made earlier for a contact is used, and takes the contact’s new name', () => {
  const people = [rec('p1', { name: 'Jenny', contactId: 'cJen' })];
  const plan = pp.planPeople({ contacts, bdays: [rec('b1', { name: 'Jen', date: '1988-12-09', contactId: 'cJen' })], people });
  assert.equal(plan.bdays[0].data.personId, 'p1');
  assert.deepEqual(plan.people.find((p) => p.id === 'p1').data, { name: 'Jen', first: 'Jen', last: '', also: [], relation: '', kidAdult: '', contactId: 'cJen' });
});

test('a birthday tied to a contact that was deleted keeps its name', () => {
  const plan = pp.planPeople({ contacts: [], bdays: [rec('b1', { name: 'Old friend', date: '1950-01-01', contactId: 'gone' })] });
  assert.deepEqual(plan.people, [rec('pc-gone', { first: 'Old friend', last: '', also: [], name: 'Old friend', relation: '', kidAdult: '', contactId: 'gone' })]);
  assert.equal(plan.bdays[0].data.personId, 'pc-gone');
});

test('names, choices and the contact each birthday is', () => {
  const people = [rec('p1', { name: 'Jenny', contactId: 'cJen' }), rec('p2', { name: 'Aunt Ruth', contactId: null }), rec('p3', { name: 'Bob', contactId: 'gone' })];
  assert.equal(pp.personName(people, contacts, 'p1'), 'Jen'); // the contact's name wins
  assert.equal(pp.personName(people, contacts, 'p2'), 'Aunt Ruth');
  assert.equal(pp.personName(people, contacts, 'p3'), 'Bob'); // contact deleted: the name she typed
  assert.equal(pp.personName(people, contacts, 'cMike'), 'Mike'); // not moved yet
  assert.equal(pp.personName(people, contacts, 'nobody'), '');
  // Person contacts with no person yet are there by their contact id; the doctor isn't.
  assert.deepEqual(pp.personChoices(people, contacts), [{ id: 'p2', name: 'Aunt Ruth', contact: false, also: [] }, { id: 'p3', name: 'Bob', contact: false, also: [] }, { id: 'p1', name: 'Jen', contact: true, also: [] },
    { id: 'cMike', name: 'Mike', contact: true, also: [] }, { id: 'cWalt', name: 'Uncle Walt', contact: true, also: [] }]);
  assert.deepEqual(pp.personChoices(people, contacts, ['p2', 'p3', 'cWalt']).map((x) => x.id), ['p1', 'cMike']);
  assert.deepEqual(pp.personChoices(people, contacts, ['cJen']).map((x) => x.id), ['p2', 'p3', 'cMike', 'cWalt']); // skipped by its contact too
  // Saving a pick: a person's id stays; a contact's is its person, made now if it has none.
  assert.deepEqual(pp.personIdFor(people, contacts, 'p2'), { id: 'p2' });
  assert.deepEqual(pp.personIdFor(people, contacts, 'cJen'), { id: 'p1' });
  assert.deepEqual(pp.personIdFor(people, contacts, 'cMike'), { id: 'pc-cMike', add: { first: 'Mike', last: '', also: [], name: 'Mike', relation: '', kidAdult: '', contactId: 'cMike' } });
  assert.equal(pp.personOfContact(people, 'cJen').id, 'p1');
  const linked = pp.linkBdays([rec('b1', { personId: 'p1' }), rec('b2', { personId: 'p2' }), rec('b3', { contactId: 'cWalt' })], people);
  assert.deepEqual(linked.map((b) => b.data.contactId), ['cJen', null, 'cWalt']);
  assert.ok(pp.personForContactId('x'.repeat(70)).length <= 64);
});

test('an anniversary knows someone passed away through their person', () => {
  const ours = { what: 'Wedding', date: '1966-06-18', people: ['me', 'pc-cWalt'] };
  const bdays = [rec('b', { personId: 'pc-cWalt', date: '1944-12-20', died: '2023-12-12' })];
  assert.equal(an.annivPassed(ours, bdays, '2026-06-18'), true);
  assert.equal(an.annivPassed(ours, bdays, '2020-06-18'), false);
});

test('names: a careful split of names from before, the form, and Also called', () => {
  const sp = (n) => Object.values(pp.splitName(n));
  assert.deepEqual(sp('Jen Smith'), ['Jen', 'Smith']);
  assert.deepEqual(sp('Mary Ann Smith'), ['Mary Ann', 'Smith']);
  assert.deepEqual(sp('José García'), ['José', 'García']);
  for (const n of ['Aunt Ruth', 'Joan next door', 'Dr. Patel', 'Cousin Beth', 'Emma', 'Bob Van Der Berg', 'Friend Carol', 'Grandma Jo']) assert.deepEqual(sp(n), [n, ''], n);
  assert.equal(pp.joinName(' Jen ', 'Smith'), 'Jen Smith');
  assert.deepEqual(pp.alsoList('Bobby,  bob , Bobby,,'), ['Bobby', 'bob']);
  assert.match(pp.cleanPerson({ first: ' ', last: '' }).error, /Type their name/);
  assert.deepEqual(pp.cleanPerson({ first: 'Robert', last: 'Smith', also: 'Bobby, Robert Smith', relation: 'Son', kidAdult: 'adult' }).person,
    { first: 'Robert', last: 'Smith', also: ['Bobby'], name: 'Robert Smith', relation: 'Son', kidAdult: 'adult' });
  assert.equal(pp.cleanPerson({ first: '', last: 'Smith' }).person.name, 'Smith');
});

test('moving: a contact’s Relationship to you and Kid or adult go to its person, and people from before get names', () => {
  const cs = [rec('cJen', { kind: 'person', name: 'Jen Smith', relation: 'Daughter', kidAdult: 'adult' })];
  const plan = pp.planPeople({ contacts: cs, people: [rec('p1', { name: 'Jen Smith', contactId: 'cJen' }), rec('p2', { name: 'Aunt Ruth', contactId: null })] });
  assert.deepEqual(plan.people.find((p) => p.id === 'p1').data, { name: 'Jen Smith', contactId: 'cJen', first: 'Jen', last: 'Smith', also: [], relation: 'Daughter', kidAdult: 'adult' });
  assert.deepEqual(plan.people.find((p) => p.id === 'p2').data, { name: 'Aunt Ruth', contactId: null, first: 'Aunt Ruth', last: '', also: [], relation: '', kidAdult: '' });
  // A new Person contact's person has them from the start.
  assert.equal(pp.planPeople({ contacts: cs }).people[0].data.relation, 'Daughter');
  // Once moved, the person's are the ones read.
  const people = [rec('p1', { first: 'Jen', last: 'Smith', name: 'Jen Smith', relation: 'Granddaughter', kidAdult: '', contactId: 'cJen' })];
  assert.equal(pp.linkContacts(cs, people)[0].data.relation, 'Granddaughter');
  assert.equal(pp.linkContacts(cs, [])[0].data.relation, 'Daughter');
});

test('Is this someone already here? by name, Also called and close spellings', () => {
  const ch = [{ id: 'p1', name: 'Robert Smith', also: ['Bobby'] }, { id: 'p2', name: 'Aunt Ruth', also: [] }];
  assert.deepEqual(pp.likelyPeople(ch, 'bobby').map((x) => x.id), ['p1']);
  assert.deepEqual(pp.likelyPeople(ch, 'Robert Smith').map((x) => x.id), ['p1']);
  assert.deepEqual(pp.likelyPeople(ch, 'Aunt Ruthh').map((x) => x.id), ['p2']);
  assert.deepEqual(pp.likelyPeople(ch, 'Carol'), []);
  assert.deepEqual(pp.likelyPeople(ch, '  '), []);
});

test('Same person as…: the one in her contacts stays, the other name goes to Also called, birthdays and anniversaries follow', () => {
  const cs = [rec('cBob', { kind: 'person', name: 'Robert Smith' }), rec('cX', { kind: 'person', name: 'X' })];
  const people = [rec('pBob', { first: 'Robert', last: 'Smith', name: 'Robert Smith', also: [], relation: '', kidAdult: '', contactId: 'cBob' }),
    rec('pBobby', { first: 'Bobby', last: '', name: 'Bobby', also: ['Bob'], relation: 'Son', kidAdult: 'adult', contactId: null }),
    rec('pX', { first: 'X', name: 'X', contactId: 'cX' })];
  const annivs = [rec('a1', { people: ['me', 'pBobby'] }), rec('a2', { people: ['pBob', 'pBobby'] })];
  // Started on Bobby's page: Robert (in her contacts) stays.
  let m = pp.planMerge({ people, contacts: cs, bdays: [rec('b1', { personId: 'pBobby', date: '1960-01-01' })], annivs }, 'pBobby', 'pBob');
  assert.equal(m.keep, 'pBob');
  assert.deepEqual(m.person.data.also, ['Bobby', 'Bob']);
  assert.equal(m.person.data.relation, 'Son');
  assert.deepEqual(m.putBdays, [rec('b1', { personId: 'pBob', date: '1960-01-01' })]);
  assert.deepEqual(m.putAnnivs, [rec('a1', { people: ['me', 'pBob'] }), rec('a2', { people: ['pBob'] })]);
  assert.deepEqual(m.removePeople, ['pBobby']);
  // Both have a birthday: she picks one.
  const bdays = [rec('b1', { personId: 'pBobby', date: '1960-01-01' }), rec('b2', { personId: 'pBob', date: '1960-02-02' })];
  m = pp.planMerge({ people, contacts: cs, bdays, annivs }, 'pBob', 'pBobby');
  assert.deepEqual(m.needBday, ['b2', 'b1']);
  m = pp.planMerge({ people, contacts: cs, bdays, annivs }, 'pBob', 'pBobby', 'b1');
  assert.deepEqual([m.removeBdays, m.putBdays], [['b2'], [rec('b1', { personId: 'pBob', date: '1960-01-01' })]]);
  // Both in her contacts: not here.
  assert.match(pp.planMerge({ people, contacts: cs }, 'pBob', 'pX').error, /Both are in your contacts/);
});

test('deleting someone not in her contacts: their birthday, and them off anniversaries', () => {
  const out = pp.planDeletePerson({ bdays: [rec('b1', { personId: 'p1' }), rec('b2', { personId: 'p2' })], annivs: [rec('a1', { people: ['me', 'p1'] }), rec('a2', { people: ['p1'] })] }, 'p1');
  assert.deepEqual(out, { removeBdays: ['b1'], putAnnivs: [rec('a1', { people: ['me'] })], removeAnnivs: ['a2'] });
});
