// Contacts.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import * as contacts from '../core/contacts.js';
import { icon } from '../icons.js';
import { expand } from '../core/events.js';
import { addDays } from '../core/dates.js';
import { VIEW_ONLY, canEdit, esc, offerUndo, render, set, st, toast, today } from './ui.js';
import { evRow } from './calendar.js';
import { withMenu } from './ui.js';
import * as cv from './contactview.js';
import { bdaysLinked, milestonesFor, personR, putPerson, savePersonOfContact, tidyPeople } from './records.js';
import * as ppl from '../core/people.js';
// ---------- contacts (Phase 1, Fix 11c) ----------
// Doctors, pharmacy and people, with Call, Text, Email, Directions and portal buttons.
// Encrypted records like everything else. Helper phones can look; changes are made on her phone.
export async function loadContacts() { st.contacts = await store.all('contacts'); st.families = await store.all('families'); }
export const contactById = (id) => (id ? st.contacts?.find((r) => r.id === id) : null);
export function pickContact(id) {
  const c = contactById(id);
  st.draft.contactId = c ? c.id : null;
  // An empty title takes the name, so a doctor visit is one tap: "Dr. Patel".
  if (c && !st.draft.title.trim()) st.draft.title = c.data.name;
}
// "Who with?" on the Add screen: the most used first, as one-tap chips.
export function whoWithHtml(d) {
  const list = contacts.pickerOrder(st.contacts, st.events, d.kind);
  const top = list.slice(0, 6);
  const picked = contactById(d.contactId);
  if (picked && !top.some((c) => c.id === picked.id)) top.unshift(picked);
  const chips = top.map((c) => `<button class="chip" data-act="pickContact" data-id="${esc(c.id)}" aria-pressed="${d.contactId === c.id}">${esc(c.data.name)}</button>`).join('');
  const more = list.length > top.length
    ? `<select id="evcontact" class="input" aria-label="Someone else"><option value="">Someone else…</option>${list.filter((c) => !top.includes(c)).map((c) => `<option value="${esc(c.id)}">${esc(c.data.name)}</option>`).join('')}</select>` : '';
  return `<section class="card stack"><p class="label">Who with?${d.kind === 'appointment' ? '' : ' (if anyone)'}</p>
    ${list.length ? `<div class="chips">${chips}${d.contactId ? '<button class="chip" data-act="pickContact" data-id="">No one</button>' : ''}</div>${more}` : '<p class="muted small" style="margin:0">Add a doctor once, and Call, Text and Directions show on every visit.</p>'}
    <button class="btn2" data-act="newContactForEvent">${icon('plus', 22)} Someone new</button></section>`;
}
// The shared screens (screens/contactview.js) read her records through this.
export const contactIo = {
  get st() { return st; }, // read when used: ui.js may still be loading when this file is
  // With each Person's Relationship to you and Kid or adult from their person (People, Jen, Dec 4).
  contacts: () => ppl.linkContacts(st.contacts || [], st.people || []),
  personOf: (cid) => ppl.personOfContact(st.people, cid),
  choices: () => ppl.personChoices(st.people, st.contacts),
  families: () => st.families || [],
  birthdays: () => bdaysLinked(), // each with the contact it is, through its person (core/people.js)
  milestonesHtml: (id) => milestonesFor(id),
  today: () => today(),
  canEdit: () => canEdit(),
  get viewOnly() { return VIEW_ONLY; },
  comingHtml(id) {
    const t = today();
    return expand(st.events.filter((e) => e.data.contactId === id), t, addDays(t, 365)).filter((o) => o.status === 'planned').slice(0, 3).map((o) => evRow(o, true)).join('');
  },
  async saveFamily(id, data) {
    id = await store.put('families', data, id ? { id } : {});
    st.families = [...(st.families || []).filter((r) => r.id !== id), { id, table: 'families', data }];
    return id;
  },
  async removeFamily(id) { await store.remove(id); st.families = (st.families || []).filter((r) => r.id !== id); },
  async addPerson(contact) {
    const id = await store.put('contacts', contact);
    st.contacts = [...(st.contacts || []), { id, table: 'contacts', data: contact }];
    await tidyPeople(); // a new Person contact is a person in Birthdays and milestones too
    return id;
  },
  go: (screen) => set({ screen, msg: '' }),
  render: () => render(),
  toast: (t) => toast(t),
  undo: (t, fn) => offerUndo(t, fn),
};
// Kept for the calendar's item page and Add (they show a contact's card and links).
export const contactLinksHtml = (c, opts) => cv.contactLinksK(c, opts);
export const contactCardHtml = (r, opts) => cv.contactCardK(contactIo, r, opts);
export const contactListHtml = (mode) => cv.contactListK(contactIo, mode);
// Where a contact's page goes back to: where she came from, or its list on People.
const listOf = (r) => (r?.data.kind === 'person' ? 'contacts' : 'bizContacts');
// Typing into the contact form: "address.city", "portals.0.url" and so on.
export function setDraftField(path, value) { cv.setDraftFieldK(contactIo, path, value); }
export async function contactAction(act, b) {
  switch (act) {
    case 'openContact': st.contactId = b.dataset.id; st.contactBack = ['event', 'health', 'bday', 'person', 'allPeople', 'families', 'family'].includes(st.screen) ? st.screen : listOf(contactById(b.dataset.id)); set({ screen: 'contact' }); return true;
    // From Personal contacts a Person; from Business and medical contacts a doctor, pharmacy or business.
    case 'newContact': st.cdraft = cv.newDraftK(contactIo, b.dataset.k || 'doctor'); st.cReturn = st.screen === 'bizContacts' ? 'bizContacts' : 'contacts'; set({ screen: 'contactEdit', msg: '' }); return true;
    case 'editContact': {
      const r = contactIo.contacts().find((x) => x.id === st.contactId); // with their person's relationship
      st.cdraft = cv.newDraftK(contactIo, r.data.kind, r);
      st.cReturn = 'contact'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'cKind': {
      cv.kindChangeK(st.cdraft, b.dataset.k);
      render(); return true;
    }
    case 'cPortalAdd': st.cdraft.portals.push({ label: contacts.PORTAL_LABELS[0], url: '' }); render(); return true;
    case 'cPortalRemove': st.cdraft.portals.splice(Number(b.dataset.i), 1); render(); return true;
    case 'cancelContact': { const back = st.cReturn; st.cdraft = null; set({ screen: back === 'edit' ? 'edit' : back === 'add' ? 'add' : back === 'contact' ? 'contact' : back === 'health' ? 'health' : back === 'person' ? 'person' : back === 'bizContacts' ? 'bizContacts' : 'contacts', msg: '' }); return true; }
    case 'saveContact': {
      const forPerson = st.cdraft.forPerson, { id, draft, family, names } = cv.draftForSaveK(st.cdraft);
      delete draft.forPerson;
      const { contact, problems } = contacts.tidy(draft);
      if (problems.length) return set({ msg: problems[0] }), true;
      const newId = await store.put('contacts', contact, id ? { id } : {});
      const i = st.contacts.findIndex((r) => r.id === newId);
      if (i >= 0) st.contacts[i] = { ...st.contacts[i], data: contact }; else st.contacts.push({ id: newId, table: 'contacts', data: contact });
      if (contact.kind === 'person' || id) await cv.setFamilyK(contactIo, newId, family);
      // Their person: the one she added a phone number for, or theirs (People, Jen, Dec 4).
      const fp = forPerson && personR(forPerson);
      if (fp && contact.kind === 'person') await putPerson(fp.id, { ...fp.data, ...(names || {}), name: contact.name, relation: contact.relation || '', kidAdult: contact.kidAdult || '', contactId: newId });
      else await savePersonOfContact(newId, names, contact);
      await tidyPeople(); // a new Person contact is a person in Birthdays and milestones too; a new name reaches theirs
      const back = st.cReturn;
      st.cdraft = null;
      toast(id ? 'Saved.' : `${contact.name} is in your contacts.`);
      if (back === 'edit' && st.draft) { pickContact(newId); return set({ screen: 'edit', msg: '' }), true; }
      // From Add → Who? → Someone new: she's picked, and Add goes on to What for?
      if (back === 'add' && st.add) { st.add.who = { id: newId, name: contact.name }; st.add.step = 2; return set({ screen: 'add', msg: '' }), true; }
      if (back === 'health') { st.htab = 'history'; return set({ screen: 'health', msg: '' }), true; }
      if (back === 'person' && fp) return set({ screen: 'person', msg: '' }), true; // + Add a phone number, from their page in People
      st.contactId = newId; st.contactBack = back === 'contact' ? st.contactBack || listOf({ data: contact }) : listOf({ data: contact });
      set({ screen: 'contact', msg: '' }); return true;
    }
    case 'deleteContact': {
      const r = contactById(st.contactId), before = r.data;
      await store.remove(r.id);
      st.contacts = st.contacts.filter((x) => x.id !== r.id);
      const backIn = await cv.dropFromFamilyK(contactIo, r.id);
      set({ screen: listOf(r) });
      // Her calendar items keep their titles; they just stop showing the card. Undo puts them back in their family too.
      offerUndo(`Deleted ${before.name}.`, async () => {
        await store.put('contacts', before, { id: r.id });
        st.contacts.push({ id: r.id, table: 'contacts', data: before });
        if (backIn) await backIn();
      });
      return true;
    }
  }
  return false;
}

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadContacts,
  screens: {
    // The three contact lists on People (Jen, Dec 4).
    contacts: { tab: 'more', draw: () => withMenu(cv.CONTACT_MODES.person, 'phone', cv.contactsK(contactIo, 'person'), 'people') },
    bizContacts: { tab: 'more', draw: () => withMenu(cv.CONTACT_MODES.biz, 'heart', cv.contactsK(contactIo, 'biz'), 'people') },
    families: { tab: 'more', draw: () => withMenu(cv.CONTACT_MODES.fam, 'home', cv.contactsK(contactIo, 'fam'), 'people') },
    contact: { tab: 'more', draw: () => withMenu(contactById(st.contactId)?.data.name || 'Contact', 'phone', cv.contactK(contactIo), st.contactBack || listOf(contactById(st.contactId))) },
    contactEdit: { tab: () => (st.cReturn === 'health' ? 'health' : st.cReturn === 'edit' || st.cReturn === 'add' ? 'add' : 'more'), draw: () => withMenu(cv.contactFormTitleK(contactIo), 'phone', cv.contactFormK(contactIo), null) },
    // Families (F1, Jen, Dec 2).
    family: { tab: 'more', draw: () => withMenu(cv.familyTitleK(contactIo), 'home', cv.familyK(contactIo), 'families') },
    familyEdit: { tab: 'more', draw: () => withMenu(cv.familyFormTitleK(contactIo), 'home', cv.familyFormK(contactIo), null) },
  },
  // Its other taps: true when one was handled.
  act: contactAction,
  taps: Object.fromEntries(cv.contactViewTaps.map((name) => [name, (b) => cv.contactViewAct(name, b.dataset, contactIo)])),
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['newContact', 'editContact', 'deleteContact', 'saveContact', ...cv.contactViewEdits],
};
