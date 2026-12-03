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
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));

const rtap = (act, data = {}) => rec.section.act(act, { dataset: data });
const C = (id, name, kind = 'person') => ({ id, table: 'contacts', data: { name, kind } });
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
  Object.assign(st.bday, { name: 'Aunt Ruth', date: '1950-01-14' });
  await rtap('bdaySaveMore');
  assert.equal(st.screen, 'bdayEdit');
  assert.equal(st.bday.name, '', 'a blank form for the next one');
  assert.equal(st.bday.back, 'birthdays');
  assert.equal(st.contacts.length, 2, 'not added to her contacts');
  const ruth = st.bdays[0];
  assert.equal(ruth.data.personId, `pb-${ruth.id}`);
  assert.deepEqual(st.people.map((p) => p.data), [{ name: 'Aunt Ruth', contactId: null }]);
  // Changing it has no Save and add another, and keeps her person; a new name reaches it.
  st.bdayId = ruth.id;
  await rtap('bdayChange');
  assert.doesNotMatch(rec.bdayEditHtml(), /Save and add another/);
  st.bday.name = 'Aunt Ruthie';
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
  st.bday.name = 'Bob Smith';
  h = rec.bdayEditHtml();
  assert.match(h, /Same name already here: Bob Smith[\s\S]*data-act="bdayWho" data-id="[^"]+"[^>]*>Bob Smith/);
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
  await rec.tidyPeople();
  assert.deepEqual(st.people.map((p) => p.id).sort(), ['pb-b2', 'pc-cJen']);
  assert.deepEqual(st.bdays.map((b) => b.data.personId), ['pc-cJen', 'pb-b2']);
  assert.deepEqual(st.annivs[0].data.people, ['pc-cJen', 'me']);
  // Saved too, and the same on the next opening.
  assert.equal((await storeM.get('b1')).data.personId, 'pc-cJen');
  assert.deepEqual((await storeM.get('a1')).data.people, ['pc-cJen', 'me']);
  // What reads birthdays by contact (Families, the Feast, Their milestones) still finds Jen's.
  assert.equal(rec.bdaysLinked()[0].data.contactId, 'cJen');
  assert.match(rec.milestonesFor('cJen'), /turns[\s\S]*25th wedding anniversary/);
  const n = st.people.length;
  await rec.tidyPeople();
  assert.equal(st.people.length, n);
});
