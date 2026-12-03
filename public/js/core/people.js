// People behind Birthdays and milestones (Jen, Dec 3): a light record for each person her
// birthdays and anniversaries are about, so she can add everyone she has ever known without
// adding them to Contacts. No page code here, and no screen of its own: a person is made when she
// adds someone new on a birthday, an anniversary or a contact (a Person), and the birthday and
// anniversaries of the same person point at the same record.
//
// people: { name, contactId: string | null }
//   contactId: the contact this person is, if she has one. Their name then comes from Contacts.
// birthdays: { …, personId }  (before Dec 3: contactId, moved by planPeople)
// anniversaries: { …, people: ['me' | personId] }  (before Dec 3: contact ids, moved by planPeople)
//
// A person made for a contact, or for a birthday made before Dec 3, has an id worked out from it
// (personForContactId, personForBdayId), so two phones moving the same old record write the
// same person instead of two.
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.

export const personForContactId = (cid) => `pc-${cid}`.slice(0, 64);
export const personForBdayId = (bid) => `pb-${bid}`.slice(0, 64);

const byIdPp = (list, id) => (list || []).find((r) => r.id === id) || null;
// The person who is this contact, or null.
export const personOfContact = (people, cid) => (cid && (people || []).find((p) => p.data?.contactId === cid)) || null;
// Is this person in her contacts (a contact that's still there)?
export const personContact = (p, contacts) => (p?.data?.contactId && byIdPp(contacts, p.data.contactId)) || null;

// A person's name: their contact's, or the one she typed. An id that isn't a person (a contact id
// from before Dec 3) still reads as that contact's name.
export function personName(people, contacts, id) {
  const p = byIdPp(people, id);
  if (!p) return byIdPp(contacts, id)?.data.name || '';
  return personContact(p, contacts)?.data.name || p.data.name || '';
}

// The person for an id from a form: a person's own id, or for a contact id, the person who is that
// contact. { id, add: { name, contactId } when there's none yet and it has to be saved first }.
export function personIdFor(people, contacts, id) {
  if ((people || []).some((p) => p.id === id)) return { id };
  const p = personOfContact(people, id);
  if (p) return { id: p.id };
  const c = byIdPp(contacts, id);
  return c ? { id: personForContactId(id), add: { name: c.data.name, contactId: id } } : { id };
}

// Birthdays with the contact each one is, worked out through its person, as data.contactId: what
// Families, the Feast and a contact's page read. Birthdays not moved yet keep their own.
export function linkBdays(bdays, people) {
  return (bdays || []).map((r) => {
    if (!r.data?.personId) return r;
    const p = byIdPp(people, r.data.personId);
    return { ...r, data: { ...r.data, contactId: p?.data.contactId || null } };
  });
}

// Everyone she could pick on a form, A to Z: [{ id, name, contact: true if they're in her contacts }].
// A Person contact who has no person yet (on a phone that hasn't moved its old records) is there
// by its contact id; saving makes their person (personIdFor). skip: person or contact ids to leave out.
export function personChoices(people, contacts, skip = []) {
  const fromPeople = (people || []).map((p) => ({ id: p.id, name: personName(people, contacts, p.id), contact: !!personContact(p, contacts), cid: p.data?.contactId || '' }));
  const fromContacts = (contacts || []).filter((c) => c.data?.kind === 'person' && !personOfContact(people, c.id)).map((c) => ({ id: c.id, name: c.data.name, contact: true, cid: c.id }));
  return [...fromPeople, ...fromContacts].filter((x) => x.name && !skip.includes(x.id) && !(x.cid && skip.includes(x.cid)))
    .map(({ cid, ...x }) => x)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

// What to write so every birthday, anniversary and Person contact has its person: people to add
// (or rename, when their contact's name changed), and birthdays and anniversaries that still
// point at a contact. Nothing to write once it's all done, so it's safe to run every time.
// Returns { people: [{ id, data }], bdays: [{ id, data }], annivs: [{ id, data }] }.
export function planPeople({ contacts = [], bdays = [], annivs = [], people = [] }) {
  const out = { people: [], bdays: [], annivs: [] };
  const have = new Map((people || []).map((p) => [p.id, p]));
  const ofContact = new Map();
  for (const p of have.values()) if (p.data?.contactId && !ofContact.has(p.data.contactId)) ofContact.set(p.data.contactId, p.id);
  const add = (id, data) => { const r = { id, data }; have.set(id, r); out.people.push(r); return id; };
  const forContact = (cid, name) => {
    if (ofContact.has(cid)) return ofContact.get(cid);
    const id = personForContactId(cid);
    ofContact.set(cid, id);
    return have.has(id) ? id : add(id, { name: name || byIdPp(contacts, cid)?.data.name || '', contactId: cid });
  };
  // A Person contact is a person; a renamed contact's person takes its new name.
  for (const c of contacts || []) {
    if (!c.data?.name) continue;
    const pid = ofContact.get(c.id);
    if (pid) { const p = have.get(pid); if (p.data.name !== c.data.name && !out.people.includes(p)) out.people.push({ id: pid, data: { ...p.data, name: c.data.name } }); }
    else if (c.data.kind === 'person') forContact(c.id, c.data.name);
  }
  // A birthday points at its person, not a contact.
  for (const b of bdays || []) {
    const d = b.data || {};
    // Already moved (its person may still be on its way from another phone): nothing to do.
    if (d.personId) continue;
    const pid = d.contactId ? forContact(d.contactId, byIdPp(contacts, d.contactId)?.data.name || d.name) : personForBdayId(b.id);
    if (!have.has(pid)) add(pid, { name: d.name || '', contactId: null });
    const { contactId, ...rest } = d;
    out.bdays.push({ id: b.id, data: { ...rest, personId: pid } });
  }
  // An anniversary's people are 'me' or people; a contact there becomes that contact's person.
  for (const a of annivs || []) {
    const ps = a.data?.people || [];
    const next = ps.map((id) => (id === 'me' || have.has(id) ? id : byIdPp(contacts, id) ? forContact(id) : id));
    if (next.some((id, i) => id !== ps[i])) out.annivs.push({ id: a.id, data: { ...a.data, people: next } });
  }
  return out;
}
