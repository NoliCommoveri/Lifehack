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
  assert.deepEqual(plan.people.map((p) => [p.id, pp.pName(p.data), p.data.contactId, 'name' in p.data]).sort(), [
    ['pb-b2', 'Aunt Ruth', null, false], ['pc-cJen', 'Jen', 'cJen', false], ['pc-cMike', 'Mike', 'cMike', false], ['pc-cWalt', 'Uncle Walt', 'cWalt', false]]);
  // Birthdays point at their person and lose the old contact link, and their name: it's on the
  // person (one place, Jen, Dec 4).
  assert.deepEqual(plan.bdays.map((b) => [b.id, b.data.personId, 'contactId' in b.data, 'name' in b.data]), [['b1', 'pc-cJen', false, false], ['b2', 'pb-b2', false, false], ['b3', 'pc-cWalt', false, false]]);
  // Person contacts lose their name too; the doctor keeps hers.
  assert.deepEqual(plan.contacts.map((c) => [c.id, 'name' in c.data, c.data.kind]), [['cJen', false, 'person'], ['cMike', false, 'person'], ['cWalt', false, 'person']]);
  assert.equal(plan.bdays[2].data.died, '2023-12-12');
  // The wedding points at Jen's and Mike's people; the baptism (Me) has nothing to move.
  assert.deepEqual(plan.annivs, [rec('a1', { what: 'Wedding', date: '2001-12-15', people: ['pc-cJen', 'pc-cMike'] })]);
  // Run again on what it wrote: nothing more to do.
  const people = plan.people, after = (list, moved) => list.map((r) => moved.find((m) => m.id === r.id) || r);
  assert.deepEqual(pp.planPeople({ contacts: after(contacts, plan.contacts), bdays: after(bdays, plan.bdays), annivs: after(annivs, plan.annivs), people }), { people: [], bdays: [], annivs: [], contacts: [], other: [] });
  // On screen, everyone still has their name.
  const shown = pp.linkContacts(after(contacts, plan.contacts), people), sb = pp.linkBdays(after(bdays, plan.bdays), people);
  assert.deepEqual(shown.map((c) => c.data.name), ['Jen', 'Mike', 'Dr. Patel', 'Uncle Walt']);
  assert.deepEqual(sb.map((b) => [b.data.name, b.data.contactId]), [['Jen', 'cJen'], ['Aunt Ruth', null], ['Uncle Walt', 'cWalt']]);
});

test('two phones moving the same records write the same people', () => {
  const bdays = [rec('b1', { name: 'Jen', date: '1988-12-09', contactId: 'cJen' }), rec('b2', { name: 'Ruth', date: '1950-01-14' })];
  assert.deepEqual(pp.planPeople({ contacts, bdays }), pp.planPeople({ contacts, bdays }));
});

test('a person made earlier for a contact is used, and takes the contact’s new name', () => {
  const people = [rec('p1', { name: 'Jenny', contactId: 'cJen' })];
  const plan = pp.planPeople({ contacts, bdays: [rec('b1', { name: 'Jen', date: '1988-12-09', contactId: 'cJen' })], people });
  assert.equal(plan.bdays[0].data.personId, 'p1');
  // The name the contact still had (saved by an older Lifehack) is the newest; the old one is kept in Also called.
  assert.deepEqual(plan.people.find((p) => p.id === 'p1').data, { first: 'Jen', middle: '', last: '', also: ['Jenny'], relation: '', kidAdult: '', contactId: 'cJen' });
});

test('a birthday tied to a contact that was deleted keeps its name, on a person of its own', () => {
  const plan = pp.planPeople({ contacts: [], bdays: [rec('b1', { name: 'Old friend', date: '1950-01-01', contactId: 'gone' })] });
  assert.deepEqual(plan.people, [rec('pb-b1', { first: 'Old friend', last: '', also: [], relation: '', kidAdult: '', contactId: null })]);
  assert.equal(plan.bdays[0].data.personId, 'pb-b1');
});

test('a birthday that called them something else keeps it in Also called', () => {
  const plan = pp.planPeople({ contacts: [rec('cR', { kind: 'person', name: 'Robert Smith' })], bdays: [rec('b1', { name: 'Bobby', date: '1990-02-02', contactId: 'cR' })] });
  assert.deepEqual(plan.people[0].data, { first: 'Robert', last: 'Smith', also: ['Bobby'], relation: '', kidAdult: '', contactId: 'cR' });
  assert.equal('name' in plan.bdays[0].data, false);
});

test('one place for a name: what is written leaves out what the person has', () => {
  const p = { first: 'Jen', last: 'Smith', also: [], relation: 'Daughter', kidAdult: 'adult', contactId: 'c1' };
  assert.deepEqual(pp.personStored({ ...p, name: 'Jen Smith' }), p);
  assert.deepEqual(pp.contactStored({ kind: 'person', name: 'Jen Smith', relation: 'Daughter', kidAdult: 'adult', phone: '555' }, p), { kind: 'person', phone: '555' });
  // No person yet, or a doctor: kept whole.
  assert.deepEqual(pp.contactStored({ kind: 'person', name: 'Jen' }, null), { kind: 'person', name: 'Jen' });
  assert.deepEqual(pp.contactStored({ kind: 'doctor', name: 'Dr. Patel' }, p), { kind: 'doctor', name: 'Dr. Patel' });
  assert.deepEqual(pp.bdayStored({ name: 'Jen Smith', date: '1988-12-09', personId: 'p1', contactId: 'c1' }, p), { date: '1988-12-09', personId: 'p1' });
  assert.deepEqual(pp.bdayStored({ name: 'Jen Smith', date: '1988-12-09', personId: 'p1' }, null), { name: 'Jen Smith', date: '1988-12-09', personId: 'p1' });
  assert.equal(pp.pName({ first: 'Mary Ann', last: 'Smith' }), 'Mary Ann Smith');
  assert.equal(pp.pName({ name: 'Old way' }), 'Old way');
  assert.equal(pp.linkPeople([rec('p1', p)])[0].data.name, 'Jen Smith');
});

test('names, choices and the contact each birthday is', () => {
  const people = [rec('p1', { name: 'Jenny', contactId: 'cJen' }), rec('p2', { name: 'Aunt Ruth', contactId: null }), rec('p3', { name: 'Bob', contactId: 'gone' })];
  assert.equal(pp.personName(people, contacts, 'p1'), 'Jenny'); // the person's name, the one place it's kept
  assert.equal(pp.personName(people, contacts, 'p2'), 'Aunt Ruth');
  assert.equal(pp.personName(people, contacts, 'p3'), 'Bob'); // contact deleted: the name she typed
  assert.equal(pp.personName(people, contacts, 'cMike'), 'Mike'); // not moved yet
  assert.equal(pp.personName(people, contacts, 'nobody'), '');
  // Person contacts with no person yet are there by their contact id; the doctor isn't.
  assert.deepEqual(pp.personChoices(people, contacts), [{ id: 'p2', name: 'Aunt Ruth', contact: false, also: [] }, { id: 'p3', name: 'Bob', contact: false, also: [] }, { id: 'p1', name: 'Jenny', contact: true, also: [] },
    { id: 'cMike', name: 'Mike', contact: true, also: [] }, { id: 'cWalt', name: 'Uncle Walt', contact: true, also: [] }]);
  assert.deepEqual(pp.personChoices(people, contacts, ['p2', 'p3', 'cWalt']).map((x) => x.id), ['p1', 'cMike']);
  assert.deepEqual(pp.personChoices(people, contacts, ['cJen']).map((x) => x.id), ['p2', 'p3', 'cMike', 'cWalt']); // skipped by its contact too
  // Saving a pick: a person's id stays; a contact's is its person, made now if it has none.
  assert.deepEqual(pp.personIdFor(people, contacts, 'p2'), { id: 'p2' });
  assert.deepEqual(pp.personIdFor(people, contacts, 'cJen'), { id: 'p1' });
  assert.deepEqual(pp.personIdFor(people, contacts, 'cMike'), { id: 'pc-cMike', add: { first: 'Mike', last: '', also: [], relation: '', kidAdult: '', contactId: 'cMike' } });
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
  const sp = (n) => Object.values(pp.splitPersonName(n));
  assert.deepEqual(sp('Jen Smith'), ['Jen', 'Smith']);
  assert.deepEqual(sp('Mary Ann Smith'), ['Mary Ann', 'Smith']);
  assert.deepEqual(sp('José García'), ['José', 'García']);
  for (const n of ['Aunt Ruth', 'Joan next door', 'Dr. Patel', 'Cousin Beth', 'Emma', 'Bob Van Der Berg', 'Friend Carol', 'Grandma Jo']) assert.deepEqual(sp(n), [n, ''], n);
  assert.equal(pp.joinName(' Jen ', 'Smith'), 'Jen Smith');
  assert.deepEqual(pp.alsoList('Bobby,  bob , Bobby,,'), ['Bobby', 'bob']);
  assert.match(pp.cleanPerson({ first: ' ', last: '' }).error, /Type their name/);
  assert.deepEqual(pp.cleanPerson({ first: 'Robert', last: 'Smith', also: 'Bobby, Robert Smith', relation: 'Son', kidAdult: 'adult' }).person,
    { first: 'Robert', middle: '', last: 'Smith', also: ['Bobby'], relation: 'Son', kidAdult: 'adult' });
  assert.equal(pp.pName(pp.cleanPerson({ first: '', last: 'Smith' }).person), 'Smith');
  // Middle name (Jen, Dec 4): shown between first and last, and optional.
  const muffy = pp.cleanPerson({ first: 'Muffy', middle: 'Doretta Mae', last: 'Chrouser' }).person;
  assert.equal(pp.pName(muffy), 'Muffy Doretta Mae Chrouser');
  assert.deepEqual(pp.withNames({ first: 'Muffy Doretta Mae Chrouser', last: '', also: [], name: 'x' }, { first: 'Muffy', middle: 'Doretta Mae', last: 'Chrouser' }), { first: 'Muffy', middle: 'Doretta Mae', last: 'Chrouser', also: [] });
});

test('moving: a contact’s Relationship to you and Kid or adult go to its person, and people from before get names', () => {
  const cs = [rec('cJen', { kind: 'person', name: 'Jen Smith', relation: 'Daughter', kidAdult: 'adult' })];
  const plan = pp.planPeople({ contacts: cs, people: [rec('p1', { name: 'Jen Smith', contactId: 'cJen' }), rec('p2', { name: 'Aunt Ruth', contactId: null })] });
  assert.deepEqual(plan.people.find((p) => p.id === 'p1').data, { contactId: 'cJen', first: 'Jen', last: 'Smith', also: [], relation: 'Daughter', kidAdult: 'adult' });
  assert.deepEqual(plan.people.find((p) => p.id === 'p2').data, { contactId: null, first: 'Aunt Ruth', last: '', also: [], relation: '', kidAdult: '' });
  // And the contact keeps none of it.
  assert.deepEqual(plan.contacts, [rec('cJen', { kind: 'person' })]);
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
  assert.deepEqual(out, { removeBdays: ['b1'], putAnnivs: [rec('a1', { people: ['me'] })], removeAnnivs: ['a2'], puts: [] });
});

// ---------- People P2 (Jen, Dec 4): families, gifts and the Feast use people ----------
test('moving old links (P2): a family\'s contacts, a name tag\'s, a Feast friend\'s and her Feast people become their person, once', () => {
  const contacts = [rec('c1', { kind: 'person', name: 'Jen Smith' }), rec('c2', { kind: 'person', name: 'Mike Smith' }), rec('d1', { kind: 'doctor', name: 'Dr. Patel' })];
  const people = [rec('pc-c1', { first: 'Jen', last: 'Smith', also: [], relation: '', kidAdult: '', contactId: 'c1' }), rec('pOwn', { first: 'Emma', last: 'Smith', also: [], relation: '', kidAdult: 'kid', contactId: null })];
  const families = [rec('f1', { name: 'Jen’s family', members: ['c1', 'c2', 'pOwn', 'gone'], note: '' })];
  const tags = [rec('t1', { name: 'Jen Smith', kind: 'person', contactId: 'c1' }), rec('t2', { name: 'Dr. Patel', kind: 'person', contactId: 'd1' }), rec('t3', { name: 'Toy', kind: 'plain' })];
  const friends = [rec('fr1', { year: 2027, contactId: 'c2', name: 'Mike Smith', site: '', note: '' }), rec('fr2', { year: 2027, contactId: null, name: 'Bob', site: '', note: '' })];
  const trips = [rec('feasttrip-2027', { year: 2027, site: '', people: ['c1', 'n:Ashley', 'pOwn'] })];
  const plan = pp.planPeople({ contacts, people, families, tags, friends, trips });
  const o = Object.fromEntries(plan.other.map((x) => [x.id, x]));
  assert.deepEqual(o.f1.data.members, ['pc-c1', 'pc-c2', 'pOwn', 'gone']);
  assert.deepEqual([o.t1.data.personId, 'contactId' in o.t1.data], ['pc-c1', false]);
  assert.ok(!o.t2 && !o.t3, 'a doctor\'s tag stays the contact\'s');
  assert.deepEqual([o.fr1.data.personId, 'contactId' in o.fr1.data, o.fr2], ['pc-c2', false, undefined]);
  assert.deepEqual(o['feasttrip-2027'].data.people, ['pc-c1', 'n:Ashley', 'pOwn']);
  assert.ok(plan.people.some((p) => p.id === 'pc-c2'), 'Mike gets his person');
  // Once moved, nothing more to write.
  const apply = (list, table) => list.map((r) => plan.other.find((x) => x.table === table && x.id === r.id) || r);
  const again = pp.planPeople({ contacts, people: [...people.filter((p) => !plan.people.some((x) => x.id === p.id)), ...plan.people], families: apply(families, 'families'), tags: apply(tags, 'collection_tags'), friends: apply(friends, 'feast_friends'), trips: apply(trips, 'feast_trips') });
  assert.deepEqual(again.other, []);
});

test('Same person as… (P2): their family, name tag, Friends going, Feast people and Feast costs move to the one who stays', () => {
  const people = [rec('pBob', { first: 'Robert', last: 'Smith', also: [], contactId: 'cB' }), rec('pBobby', { first: 'Bobby', last: '', also: [], contactId: null })];
  const contacts = [rec('cB', { kind: 'person', name: 'Robert Smith' })];
  const families = [rec('fa', { name: 'A', members: ['pBobby', 'x'] })];
  const tags = [rec('tK', { name: 'Robert', kind: 'person', personId: 'pBob' }), rec('tG', { name: 'Bobby', kind: 'person', personId: 'pBobby' })];
  const buckets = [rec('bk', { name: 'Gifts', tags: ['tG'] })];
  const friends = [rec('fr', { year: 2027, personId: 'pBobby', name: 'Bobby', site: '' })];
  const trips = [rec('t27', { year: 2027, people: ['pBobby', 'me'] })];
  const shared = [rec('s1', { year: 2027, what: 'Hotel', shares: [{ key: 'me', me: true, amount: 100 }, { key: 'pBobby', who: 'pBobby', name: 'Bobby', amount: 100 }] }),
    rec('s2', { year: 2027, what: 'Gas', shares: [{ key: 'pBobby', who: 'pBobby', name: 'Bobby', amount: 10 }, { key: 'cB', who: 'cB', name: 'Robert', amount: 10 }] })];
  const backs = [rec('k1', { shared: 's1', key: 'pBobby', amount: 50 })];
  const fgifts = [rec('g1', { year: 2027, key: 'pBobby', who: 'pBobby', name: 'Bobby', what: 'Dinner' })];
  const m = pp.planMerge({ people, contacts, families, tags, buckets, friends, trips, shared, backs, fgifts }, 'pBobby', 'pBob');
  assert.equal(m.keep, 'pBob');
  const put = Object.fromEntries(m.puts.map((x) => [x.id, x.data]));
  assert.deepEqual(put.fa.members, ['pBob', 'x']);
  assert.equal(put.tG.mergedInto, 'tK'); assert.deepEqual(put.bk.tags, ['tK']);
  assert.equal(put.fr.personId, 'pBob');
  assert.deepEqual(put.t27.people, ['pBob', 'me']);
  assert.equal(put.s1.shares[1].key, 'pBob'); assert.equal(put.k1.key, 'pBob');
  assert.ok(!put.s2, 'a cost with both of them keeps them apart');
  assert.equal(put.g1.key, 'pBob');
});

test('deleting someone (P2): out of their family and her Feast people; their name tag and Friends going keep their name', () => {
  const out = pp.planDeletePerson({ families: [rec('fa', { name: 'A', members: ['p1', 'p2'] })], tags: [rec('t', { name: 'Old', kind: 'person', personId: 'p1' })],
    friends: [rec('fr', { year: 2027, personId: 'p1', name: 'Old' })], trips: [rec('t27', { year: 2027, people: ['p1'] })] }, 'p1', 'Aunt Ruth');
  const put = Object.fromEntries(out.puts.map((x) => [x.id, x.data]));
  assert.deepEqual(put.fa.members, ['p2']);
  assert.deepEqual(put.t, { name: 'Aunt Ruth', kind: 'person' });
  assert.deepEqual([put.fr.personId, put.fr.name], [null, 'Aunt Ruth']);
  assert.deepEqual(put.t27.people, []);
});
