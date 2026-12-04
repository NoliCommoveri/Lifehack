// People behind Birthdays and milestones (core/people.js, Jen, Dec 3), on the real screens:
// birthdays and anniversaries share people, + Someone new on an anniversary isn't a contact,
// Save and add another, and her phone moving birthdays and anniversaries from before Dec 3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
globalThis.confirm = () => true;
const ui = await import('../public/js/screens/ui.js');
const { st, router } = ui;
const rec = await import('../public/js/screens/records.js');
const ppl = await import('../public/js/core/people.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));

const rtap = (act, data = {}) => rec.section.act(act, { dataset: data });
const C = (id, name, kind = 'person') => ({ id, table: 'contacts', data: { name, kind } });
// Her records as they'd be stored (tidyPeople reads the store), in place of whatever an earlier test left.
async function saveAll() {
  for (const t of ['contacts', 'birthdays', 'anniversaries', 'people']) for (const r of await storeM.all(t)) await storeM.remove(r.id);
  for (const [t, list] of [['contacts', st.contacts], ['birthdays', st.bdays], ['anniversaries', st.annivs], ['people', st.people]]) for (const r of list || []) await storeM.put(t, r.data, { id: r.id });
}
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'birthdays', helper: false, editing: false, settings: {}, cItems: [], cTags: [], bdays: [], annivs: [], people: [], families: [],
    contacts: [C('cJen', 'Jen'), C('cDoc', 'Dr. Patel', 'doctor')], ...patch });
}

test('a birthday with no one picked is a person of its own, not a contact; Save and add another opens a blank form', async () => {
  reset();
  await rtap('bdayNew');
  assert.match(rec.bdayEditHtml(), /Save birthday[\s\S]*Save and add another/);
  Object.assign(st.bday, { first: 'Aunt Ruth', date: '1950-01-14' });
  await rtap('bdaySaveMore');
  assert.equal(st.screen, 'bdayEdit');
  assert.equal(st.bday.first, '', 'a blank form for the next one');
  assert.equal(st.bday.back, 'birthdays');
  assert.equal(st.contacts.length, 2, 'not added to her contacts');
  const ruth = st.bdays[0];
  assert.equal(ruth.data.personId, `pb-${ruth.id}`);
  assert.deepEqual(st.people.map((p) => [p.data.name, p.data.first, p.data.last, p.data.contactId]), [['Aunt Ruth', 'Aunt Ruth', '', null]]);
  // Changing it has no Save and add another, and keeps her person; a new name reaches it.
  st.bdayId = ruth.id;
  await rtap('bdayChange');
  assert.doesNotMatch(rec.bdayEditHtml(), /Save and add another/);
  assert.equal(st.bday.first, 'Aunt Ruth');
  st.bday.first = 'Aunt Ruthie';
  await rtap('bdaySave');
  assert.equal(st.screen, 'bday');
  assert.deepEqual(st.people.map((p) => p.data.name), ['Aunt Ruthie']);
  assert.equal(st.bdays[0].data.personId, ruth.data.personId);
});

test('an anniversary: + Someone new, then their birthday picks the same person', async () => {
  reset();
  await rtap('annivNew');
  let h = rec.annivEditHtml();
  assert.match(h, /Who\? One or two[\s\S]*>Me<[\s\S]*Jen<[\s\S]*Someone new/);
  assert.doesNotMatch(h, /Dr\. Patel/, 'only people');
  Object.assign(st.anniv, { what: 'Wedding', date: '1990-06-02' });
  await rtap('annivWho', { id: 'cJen' });
  await rtap('annivWho', { id: 'me' });
  await rtap('annivWhoNew');
  assert.deepEqual(st.anniv.people, ['me'], 'Someone new is the second of two');
  assert.match(rec.annivEditHtml(), /data-nf="newName"/);
  await rtap('annivSave');
  assert.match(st.anniv.msg, /Type their name/);
  st.anniv.newName = '  Bob   Smith ';
  await rtap('annivSaveMore');
  assert.equal(st.screen, 'annivEdit');
  assert.equal(st.anniv.what, '', 'a blank form for the next one');
  const a = st.annivs[0].data, bob = st.people.find((p) => p.data.name === 'Bob Smith');
  assert.ok(bob);
  assert.equal(bob.data.contactId, null);
  assert.deepEqual(a.people, ['me', bob.id]);
  assert.equal(st.contacts.length, 2, 'Bob is not a contact');
  assert.match(rec.birthdaysHtml(), /You and Bob Smith/);
  // Bob's birthday: he's under Who is this? (same name first), and picking him links the two.
  await rtap('annivCancel');
  await rtap('bdayNew');
  Object.assign(st.bday, { first: 'Bob', last: 'Smith' });
  h = rec.bdayEditHtml();
  assert.match(h, /Already in People: Bob Smith[\s\S]*data-act="bdayWho" data-id="[^"]+"[^>]*>Bob Smith/);
  await rtap('bdayWho', { id: bob.id });
  Object.assign(st.bday, { date: '1960-03-03', died: '2020-01-01', diedOpen: true });
  await rtap('bdaySave');
  assert.equal(st.bdays[0].data.personId, bob.id);
  assert.equal(st.people.length, 1, 'still one Bob');
  // He passed away, so their anniversary says "would have been".
  assert.match(rec.birthdaysHtml(), /You and Bob Smith[\s\S]*would have been \d+ years/);
  // He has a birthday now, so another birthday can't pick him.
  await rtap('bdayNew');
  assert.doesNotMatch(rec.bdayWhoHtml(), /Bob Smith/);
});

test('her phone moves birthdays and anniversaries from before Dec 3 to people, once', async () => {
  reset({
    bdays: [{ id: 'b1', table: 'birthdays', data: { name: 'Jen', date: '1988-12-09', contactId: 'cJen' } }, { id: 'b2', table: 'birthdays', data: { name: 'Ruth', date: '1950-01-14', contactId: null } }],
    annivs: [{ id: 'a1', table: 'anniversaries', data: { what: 'Wedding', date: '2001-12-15', people: ['cJen', 'me'] } }],
  });
  await saveAll(); // tidyPeople reads them as they're stored
  await rec.tidyPeople();
  assert.deepEqual(st.people.map((p) => p.id).sort(), ['pb-b2', 'pc-cJen']);
  assert.deepEqual(st.bdays.map((b) => b.data.personId), ['pc-cJen', 'pb-b2']);
  assert.deepEqual(st.annivs[0].data.people, ['pc-cJen', 'me']);
  // Saved too, and the same on the next opening.
  assert.equal((await storeM.get('b1')).data.personId, 'pc-cJen');
  assert.deepEqual((await storeM.get('a1')).data.people, ['pc-cJen', 'me']);
  // What reads birthdays by contact (Families, the Feast, Their milestones) still finds Jen's.
  assert.equal(rec.bdaysLinked()[0].data.contactId, 'cJen');
  // Their milestones (Jen, Dec 4): the kind, with whom, the day it happened, oldest first; no name again.
  assert.match(rec.milestonesFor('cJen'), /Birthday<div[^>]*>Fri 12\/09\/1988<\/div>[\s\S]*Wedding<div[^>]*>with you<\/div><div[^>]*>Sat 12\/15\/2001</);
  assert.doesNotMatch(rec.milestonesFor('cJen'), /Jen|turns|anniversary/);
  const n = st.people.length;
  await rec.tidyPeople();
  assert.equal(st.people.length, n);
});

// ---------- People (P1, docs/PEOPLE-PLAN.md, Jen, Dec 4) ----------
const pp = await import('../public/js/screens/people.js');
const pv = await import('../public/js/screens/peopleview.js');
const cs = await import('../public/js/screens/contacts.js');
const cvw = await import('../public/js/screens/contactview.js');
const ptap = (act, data = {}) => pp.section.act(act, { dataset: data });
const ctap = (act, data = {}) => cs.contactAction(act, { dataset: data });

test('the People tile: five lists with counts; All people finds someone by an Also called name', async () => {
  reset({ people: [{ id: 'pR', table: 'people', data: { first: 'Robert', last: 'Smith', name: 'Robert Smith', also: ['Bobby'], relation: 'Son', kidAdult: 'adult', contactId: null } }],
    bdays: [{ id: 'b1', table: 'birthdays', data: { name: 'Robert Smith', date: '1960-12-09', personId: 'pR' } }] });
  const hub = pv.peopleHubPv(pp.peopleIo);
  assert.match(hub, /data-act="go" data-to="allPeople" style="grid-column:1\/-1">[\s\S]*All people[\s\S]*2 people[\s\S]*Personal contacts[\s\S]*1 person[\s\S]*Business and medical contacts[\s\S]*1 contact[\s\S]*Birthdays and milestones[\s\S]*1 birthday[\s\S]*Family links[\s\S]*0 families/);
  assert.match(pv.allRowsPv(pp.peopleIo, ''), /Jen[\s\S]*In your contacts[\s\S]*Robert Smith[\s\S]*Son · Birthday 12\/09/);
  assert.doesNotMatch(pv.allRowsPv(pp.peopleIo, 'bobby'), /Jen/);
  assert.match(pv.allRowsPv(pp.peopleIo, 'bobby'), /Robert Smith/);
  assert.match(pv.allRowsPv(pp.peopleIo, 'zzz'), /No one by that name/);
});

test('a person: Add a person, Is this someone already here?, their page, Change renames their birthday', async () => {
  reset({ people: [{ id: 'pR', table: 'people', data: { first: 'Robert', last: 'Smith', name: 'Robert Smith', also: ['Bobby'], relation: '', kidAdult: '', contactId: null } }],
    bdays: [{ id: 'b1', table: 'birthdays', data: { name: 'Robert Smith', date: '1960-12-09', personId: 'pR', remind: {} } }] });
  await ptap('personNew');
  assert.equal(st.screen, 'personEdit');
  Object.assign(st.pdraft, { first: 'Bobby' });
  assert.match(pv.personDupPv(pp.peopleIo), /Is this someone already here\?[\s\S]*data-act="personDup" data-id="pR"/);
  await ptap('personDup', { id: 'pR' });
  assert.deepEqual([st.screen, st.personId, st.people.length], ['person', 'pR', 1], 'their page, and nothing new');
  let h = pv.personPagePv(pp.peopleIo);
  assert.match(h, /Also called Bobby[\s\S]*Add a phone number[\s\S]*Their milestones[\s\S]*Birthday<div[^>]*>Fri 12\/09\/1960[\s\S]*Add an anniversary[\s\S]*<div class="row"><button class="btn2" data-act="personChange">Update<\/button><button class="btn2" data-act="personDelete">Delete<\/button><\/div>\s*<button class="btn2" data-act="personMerge">Same person as…/);
  assert.doesNotMatch(h, />Back</); // the header has Back (Jen, Dec 4)
  assert.doesNotMatch(h, /Add their birthday/);
  await ptap('personChange');
  Object.assign(st.pdraft, { first: 'Rob', also: 'Bobby, Bob', relation: 'Son', kidAdult: 'adult' });
  assert.match(pv.personFormPv(pp.peopleIo), /First name, or what you call them[\s\S]*Last name \(optional\)[\s\S]*Also called \(optional\)[\s\S]*Relationship to you[\s\S]*from their birthday/);
  await ptap('personSave');
  const p = st.people.find((x) => x.id === 'pR').data;
  assert.deepEqual([p.name, p.also, p.relation], ['Rob Smith', ['Bobby', 'Bob'], 'Son']);
  assert.equal(st.bdays[0].data.name, 'Rob Smith', 'their birthday takes the new name');
  // A new person on their own.
  await ptap('personNew'); await ptap('personSave');
  assert.match(st.pmsg, /Type their name/);
  Object.assign(st.pdraft, { first: 'Aunt Ruth' }); await ptap('personSave');
  assert.equal(st.screen, 'person');
  assert.equal(st.people.length, 2);
  assert.equal(st.contacts.length, 2, 'not a contact');
});

test('+ Add a phone number makes them a Person contact, the same person; the contact form is only the contact details', async () => {
  reset({ people: [{ id: 'pR', table: 'people', data: { first: 'Robert', last: 'Smith', name: 'Robert Smith', also: ['Bobby'], relation: 'Son', kidAdult: 'adult', contactId: null } }] });
  st.personId = 'pR'; st.screen = 'person';
  await ptap('personPhone');
  assert.equal(st.screen, 'contactEdit');
  const h = cvw.contactFormK(cs.contactIo);
  assert.doesNotMatch(h, /Who is it\?/);
  // Only the contact details (Jen, Dec 4): their names and relationship are changed on their page.
  assert.doesNotMatch(h, /First name|Also called|Relationship to you|Kid or adult/);
  assert.match(h, /Phone[\s\S]*Email[\s\S]*Address, for Directions[\s\S]*Notes/);
  st.cdraft.phone = '423-555-0100';
  await ctap('saveContact');
  assert.equal(st.screen, 'person');
  const c = st.contacts.find((x) => x.data.name === 'Robert Smith');
  assert.ok(c);
  assert.equal(st.people.length, 1, 'the same person');
  assert.equal(st.people[0].data.contactId, c.id);
  // Their contact is one card, a tap to it (Jen, Dec 4).
  assert.match(pv.personPagePv(pp.peopleIo), new RegExp(`Contact</p>\\s*<button class="icard" data-act="openContact" data-id="${c.id}"><div class="body">[\\s\\S]*\\(423\\) 555-0100`));
  assert.doesNotMatch(pv.personPagePv(pp.peopleIo), /More about|data-act="(call|text)"/);
  // Changing the contact: still only its details, and the name stays theirs.
  st.cdraft = cvw.newDraftK(cs.contactIo, 'person', c);
  assert.doesNotMatch(cvw.contactFormK(cs.contactIo), /First name|Relationship to you/);
  st.cdraft = null;
  // Its page has no milestones or family now: those are on their page in People.
  st.contactId = c.id; st.events ||= []; assert.doesNotMatch(cvw.contactK(cs.contactIo), /Their milestones|famOpen/);
  // Their relationship now comes from the person, on Personal contacts too.
  await ptap('personChange'); st.pdraft.relation = 'Grandson'; await ptap('personSave');
  assert.match(cvw.contactListK(cs.contactIo, 'person'), /Robert Smith[\s\S]*Grandson/);
  assert.equal(st.contacts.find((x) => x.id === c.id).data.relation, 'Grandson');
});

test('Same person as…: Bobby and Robert become one, birthdays picked, with Undo', async () => {
  reset({
    contacts: [C('cR', 'Robert Smith')],
    people: [{ id: 'pR', table: 'people', data: { first: 'Robert', last: 'Smith', name: 'Robert Smith', also: [], relation: '', kidAdult: '', contactId: 'cR' } },
      { id: 'pB', table: 'people', data: { first: 'Bobby', last: '', name: 'Bobby', also: [], relation: 'Son', kidAdult: '', contactId: null } }],
    bdays: [{ id: 'b1', table: 'birthdays', data: { name: 'Bobby', date: '1960-12-09', personId: 'pB', remind: {} } }, { id: 'b2', table: 'birthdays', data: { name: 'Robert Smith', date: '1960-12-10', personId: 'pR', remind: {} } }],
    annivs: [{ id: 'a1', table: 'anniversaries', data: { what: 'Wedding', date: '1985-06-01', people: ['me', 'pB'] } }],
  });
  st.personId = 'pB'; st.screen = 'person';
  await ptap('personMerge');
  await ptap('mergePick', { id: 'pR' });
  let h = pv.mergePv(pp.peopleIo, ppl.planMerge({ people: st.people, contacts: st.contacts, bdays: st.bdays, annivs: st.annivs }, 'pB', 'pR'));
  assert.match(h, /Robert Smith<\/strong> stays\. Bobby goes into Also called[\s\S]*Both have a birthday\. Which one is right\?/);
  assert.doesNotMatch(h, /Make them one person/);
  await ptap('mergeBday', { id: 'b1' });
  await ptap('mergeSave');
  assert.deepEqual([st.screen, st.personId], ['person', 'pR']);
  assert.deepEqual(st.people.map((p) => p.id), ['pR']);
  assert.deepEqual(st.people[0].data.also, ['Bobby']);
  assert.equal(st.people[0].data.relation, 'Son');
  assert.deepEqual(st.bdays.map((b) => [b.id, b.data.personId]), [['b1', 'pR']]);
  assert.deepEqual(st.annivs[0].data.people, ['me', 'pR']);
  await st.undo.fn();
  assert.deepEqual(st.people.map((p) => p.id).sort(), ['pB', 'pR']);
  assert.equal(st.bdays.length, 2);
  assert.equal((await storeM.get('pB')).data.first, 'Bobby');
});

test('Delete someone not in her contacts: their birthday too, off anniversaries, with Undo', async () => {
  reset({ people: [{ id: 'pA', table: 'people', data: { first: 'Aunt Ruth', last: '', name: 'Aunt Ruth', also: [], contactId: null } }],
    bdays: [{ id: 'bA', table: 'birthdays', data: { name: 'Aunt Ruth', date: '1950-01-14', personId: 'pA', remind: {} } }],
    annivs: [{ id: 'aA', table: 'anniversaries', data: { what: 'Wedding', date: '1970-06-01', people: ['pA'] } }] });
  st.personId = 'pA'; st.screen = 'person';
  await ptap('personDelete');
  assert.equal(st.screen, 'allPeople');
  assert.deepEqual([st.people.length, st.bdays.length, st.annivs.length], [0, 0, 0]);
  await st.undo.fn();
  assert.deepEqual([st.people.length, st.bdays.length, st.annivs.length], [1, 1, 1]);
});

test('one place for a name (Jen, Dec 4): every way of adding a Person keeps the name on the person only', async () => {
  reset({ contacts: [] });
  await saveAll();
  const stored = async (id) => (await storeM.get(id)).data;
  // The contact form.
  await ctap('newContact', { k: 'person' });
  Object.assign(st.cdraft, { first: 'Jen', last: 'Smith', relation: 'Daughter' });
  await ctap('saveContact');
  const jen = st.contacts.find((c) => c.data.name === 'Jen Smith');
  assert.ok(jen, 'shown with her name');
  const sj = await stored(jen.id);
  assert.deepEqual(['name', 'relation', 'kidAdult'].map((k) => k in sj), [false, false, false]);
  const pj = ppl.personOfContact(st.people, jen.id);
  assert.deepEqual([(await stored(pj.id)).first, (await stored(pj.id)).last, 'name' in (await stored(pj.id)), (await stored(pj.id)).relation], ['Jen', 'Smith', false, 'Daughter']);
  // A family's Add someone new: a person in People, not a contact (People P2).
  await cvw.contactViewAct('famNew', {}, cs.contactIo);
  globalThis.document.querySelector ||= () => null;
  await cvw.contactViewAct('famNewOne', {}, cs.contactIo);
  Object.assign(st.famDraft.newOne, { first: 'Caleb', last: 'Smith', kidAdult: 'kid' });
  await cvw.contactViewAct('famAddNew', {}, cs.contactIo);
  assert.ok(!st.contacts.some((c) => c.data.name === 'Caleb Smith'), 'not a contact');
  const caleb = st.people.find((p) => p.data.first === 'Caleb');
  assert.deepEqual([caleb.data.last, caleb.data.kidAdult, caleb.data.contactId, (await stored(caleb.id)).first], ['Smith', 'kid', null, 'Caleb']);
  assert.ok(st.famDraft.members.includes(caleb.id));
  // Changing the person's name is the only write: their contact and birthday show it.
  st.personId = pj.id; await ptap('personChange'); st.pdraft.first = 'Jenny'; await ptap('personSave');
  assert.equal(st.contacts.find((c) => c.id === jen.id).data.name, 'Jenny Smith');
  assert.equal('name' in (await stored(jen.id)), false);
  // A new birthday with no one picked: someone new in People, not a contact (Jen, Dec 4).
  const nContacts = st.contacts.length;
  await rtap('bdayNew');
  Object.assign(st.bday, { first: 'Muffy', middle: 'Doretta Mae', last: 'Chrouser', date: '1988-12-09' });
  await rtap('bdaySave');
  const b = st.bdays.find((x) => x.data.name === 'Muffy Doretta Mae Chrouser'), muffy = st.people.find((p) => p.id === b.data.personId);
  assert.equal(st.contacts.length, nContacts);
  assert.deepEqual([muffy.data.first, muffy.data.middle, muffy.data.last, 'name' in (await stored(b.id))], ['Muffy', 'Doretta Mae', 'Chrouser', false]);
  // Picking someone on a birthday fills in their name.
  await rtap('bdayNew'); st.bday.first = 'Jen'; await rtap('bdayWho', { id: pj.id });
  assert.deepEqual([st.bday.first, st.bday.last], ['Jenny', 'Smith']);
});

// ---------- People P2 (Jen, Dec 4): everything linked to a person on their page ----------
test('a person\'s page (P2): Gifts, their family or a chip to put them in one, and the Feast; each adds what they don\'t have yet', async () => {
  const fcore = await import('../public/js/core/feast.js');
  const pp = await import('../public/js/screens/people.js');
  const pv = await import('../public/js/screens/peopleview.js');
  const y = fcore.feastYearNow(ui.today());
  const P = (id, first, last, extra = {}) => ({ id, table: 'people', data: { first, last, also: [], relation: '', kidAdult: '', contactId: null, name: [first, last].filter(Boolean).join(' '), ...extra } });
  reset({ screen: 'person', contacts: [], people: [P('pE', 'Emma', 'Smith', { kidAdult: 'kid' }), P('pN', 'Noah', 'Smith'), P('pR', 'Aunt Ruth', '')],
    families: [{ id: 'fJ', table: 'families', data: { name: 'Jen’s family', members: [], note: '' } }],
    feastFriends: [], feastTrips: [], feastShared: [{ id: 's1', table: 'feast_shared', data: { year: y, what: 'Hotel', amount: 620, paidOn: ui.today(), shares: [{ key: 'me', me: true, amount: 310 }, { key: 'pE', who: 'pE', name: 'Emma Smith', amount: 310 }] } }],
    feastBacks: [], feastGifts: [{ id: 'g1', table: 'feast_gifts', data: { year: y, key: 'pE', who: 'pE', name: 'Emma Smith', what: 'Dinner', amount: 64, on: ui.today() } }] });
  st.personId = 'pE';
  const tapP = (act, data = {}) => pp.section.act(act, { dataset: data });
  let h = pv.personPagePv(pp.peopleIo);
  assert.match(h, /Their milestones[\s\S]*Gifts[\s\S]*No gifts for them yet[\s\S]*data-act="cGiftFrom" data-contact="pE"[\s\S]*Family[\s\S]*Put them in a family:[\s\S]*data-act="personFam" data-id="fJ">Jen’s family[\s\S]*Make a family/);
  assert.match(h, new RegExp(`The Feast ${y}[\\s\\S]*Add them to Friends going[\\s\\S]*Hotel[\\s\\S]*Their share \\$310 · Owes \\$310[\\s\\S]*Dinner \\$64[\\s\\S]*Paid for you`));
  // Put them in a family: the card shows it, with a tap to it.
  await tapP('personFam', { id: 'fJ' });
  assert.deepEqual(st.families[0].data.members, ['pE']);
  assert.match(pv.personPagePv(pp.peopleIo), /data-act="famOpen" data-id="fJ"[\s\S]*Jen’s family[\s\S]*1 kid/);
  // + Add them to Friends going, with Undo.
  await tapP('personFeastAdd');
  assert.deepEqual(st.feastFriends.map((r) => [r.data.personId, r.data.year, r.data.site]), [['pE', y, '']]);
  assert.match(pv.personPagePv(pp.peopleIo), /data-act="personFeastFriends"[\s\S]*Going[\s\S]*Same site as you/);
  await st.undo.fn();
  assert.equal(st.feastFriends.length, 0);
  // + Make a family from Noah's page: everyone named Smith who isn't in a family is ticked.
  st.personId = 'pN';
  await tapP('personFamNew');
  assert.equal(st.screen, 'familyEdit');
  assert.deepEqual(st.famDraft.members, ['pN']);
  st.personId = 'pR'; st.families[0].data.members = [];
  await tapP('personFamNew');
  assert.deepEqual(st.famDraft.members, ['pR']);
  st.personId = 'pN';
  await tapP('personFamNew');
  assert.deepEqual(st.famDraft.members.sort(), ['pE', 'pN']);
  // Shared costs opens on the Feast's year.
  await tapP('personFeastShared');
  assert.deepEqual([st.screen, st.feastYear], ['feastShared', y]);
});

test('deleting someone (P2) takes them out of their family and keeps their name on Friends going; Undo puts it back', async () => {
  const pp = await import('../public/js/screens/people.js');
  const P = (id, first) => ({ id, table: 'people', data: { first, last: '', also: [], relation: '', kidAdult: '', contactId: null, name: first } });
  reset({ screen: 'person', contacts: [], people: [P('pA', 'Aunt Ruth'), P('pB', 'Bob')], families: [{ id: 'f', table: 'families', data: { name: 'F', members: ['pA', 'pB'], note: '' } }],
    feastFriends: [{ id: 'fr', table: 'feast_friends', data: { year: 2027, personId: 'pA', name: 'Ruth', site: '', note: '' } }], feastTrips: [], cTags: [] });
  await saveAll();
  st.personId = 'pA';
  await pp.section.act('personDelete', { dataset: {} });
  assert.deepEqual(st.families[0].data.members, ['pB']);
  assert.deepEqual([st.feastFriends[0].data.personId, st.feastFriends[0].data.name], [null, 'Aunt Ruth']);
  await st.undo.fn();
  assert.deepEqual(st.families[0].data.members, ['pA', 'pB']);
  assert.equal(st.feastFriends[0].data.personId, 'pA');
});

test('Delete on a person in her contacts: the contact goes too, and Undo brings both back (Jen, Dec 4)', async () => {
  reset({ people: [{ id: 'pR', table: 'people', data: { first: 'Robert', last: 'Smith', name: 'Robert Smith', relation: 'Son', kidAdult: 'adult', contactId: null } }] });
  st.personId = 'pR'; st.screen = 'person';
  await ptap('personPhone'); st.cdraft.phone = '423-555-0100'; await ctap('saveContact');
  const cid = st.people[0].data.contactId;
  assert.ok(st.contacts.some((x) => x.id === cid));
  await ptap('personDelete');
  assert.equal(st.people.length, 0);
  assert.ok(!st.contacts.some((x) => x.id === cid));
  await st.undo.fn();
  assert.equal(st.people.length, 1);
  assert.ok(st.contacts.some((x) => x.id === cid));
});
