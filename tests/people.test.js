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
  assert.deepEqual(plan.people.find((p) => p.id === 'p1').data, { name: 'Jen', contactId: 'cJen' });
});

test('a birthday tied to a contact that was deleted keeps its name', () => {
  const plan = pp.planPeople({ contacts: [], bdays: [rec('b1', { name: 'Old friend', date: '1950-01-01', contactId: 'gone' })] });
  assert.deepEqual(plan.people, [rec('pc-gone', { name: 'Old friend', contactId: 'gone' })]);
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
  assert.deepEqual(pp.personChoices(people, contacts), [{ id: 'p2', name: 'Aunt Ruth', contact: false }, { id: 'p3', name: 'Bob', contact: false }, { id: 'p1', name: 'Jen', contact: true },
    { id: 'cMike', name: 'Mike', contact: true }, { id: 'cWalt', name: 'Uncle Walt', contact: true }]);
  assert.deepEqual(pp.personChoices(people, contacts, ['p2', 'p3', 'cWalt']).map((x) => x.id), ['p1', 'cMike']);
  assert.deepEqual(pp.personChoices(people, contacts, ['cJen']).map((x) => x.id), ['p2', 'p3', 'cMike', 'cWalt']); // skipped by its contact too
  // Saving a pick: a person's id stays; a contact's is its person, made now if it has none.
  assert.deepEqual(pp.personIdFor(people, contacts, 'p2'), { id: 'p2' });
  assert.deepEqual(pp.personIdFor(people, contacts, 'cJen'), { id: 'p1' });
  assert.deepEqual(pp.personIdFor(people, contacts, 'cMike'), { id: 'pc-cMike', add: { name: 'Mike', contactId: 'cMike' } });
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
