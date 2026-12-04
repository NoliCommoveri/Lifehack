// People behind Birthdays and milestones (Jen, Dec 3): a light record for each person her
// birthdays and anniversaries are about, so she can add everyone she has ever known without
// adding them to Contacts. No page code here, and no screen of its own: a person is made when she
// adds someone new on a birthday, an anniversary or a contact (a Person), and the birthday and
// anniversaries of the same person point at the same record.
//
// people: { first, last, also: [text], name, relation, kidAdult, contactId: string | null }
//   first: their first name, or what she calls them ("Aunt Ruth"); last: optional; name: "First Last",
//   kept in step; also: other names she calls them (Also called, Jen, Dec 4).
//   relation, kidAdult: Relationship to you and Kid or adult (core/families.js), moved here from a
//   Person contact (Jen, Dec 4), so someone with no contact has them too.
//   contactId: the contact this person is, if she has one. Their name then comes from Contacts.
// birthdays: { …, personId }  (before Dec 3: contactId, moved by planPeople)
// anniversaries: { …, people: ['me' | personId] }  (before Dec 3: contact ids, moved by planPeople)
//
// A person made for a contact, or for a birthday made before Dec 3, has an id worked out from it
// (personForContactId, personForBdayId), so two phones moving the same old record write the
// same person instead of two.
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
import { contactsNamed } from './collection.js';
import { cleanKidAdult, cleanRelation } from './families.js';

// ---- names (Jen, Dec 4) ----
// Words that make a name a label, not a first and last name: "Aunt Ruth" stays whole.
const NAME_TITLES = ['aunt', 'auntie', 'uncle', 'cousin', 'grandma', 'grandpa', 'granny', 'nana', 'papa', 'mom', 'dad', 'brother', 'sister', 'dr', 'mr', 'mrs', 'ms', 'miss', 'pastor', 'friend'];
const tidyName = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');
// A name from before (one box) as { first, last }: a plain "Jen Smith" or "Mary Ann Smith" splits at
// the last space; one that starts with a title, has a word in small letters ("Joan next door") or
// has more than three words stays whole in first.
export function splitName(name) {
  const n = tidyName(name), w = n.split(' ');
  if (w.length < 2 || w.length > 3) return { first: n, last: '' };
  if (NAME_TITLES.includes(w[0].toLowerCase().replace(/\.$/, ''))) return { first: n, last: '' };
  if (!w.every((x) => /^[A-Z\u00C0-\u00DE]/.test(x))) return { first: n, last: '' };
  return { first: w.slice(0, -1).join(' '), last: w[w.length - 1] };
}
export const joinName = (first, last) => [tidyName(first), tidyName(last)].filter(Boolean).join(' ');
// Also called, typed with commas, as a list (and back).
export const alsoList = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map(tidyName).filter(Boolean))].slice(0, 6);
export const alsoText = (list) => (list || []).join(', ');
// A person record from a name in one box (and a contact's relationship, kid or adult).
export function personRecord(name, contactId = null, c = {}) {
  const { first, last } = splitName(name);
  return { first, last, also: [], name: joinName(first, last), relation: cleanRelation(c.relation), kidAdult: cleanKidAdult(c.kidAdult), contactId };
}
// A person with a new name typed in one box (a birthday's Name): split carefully, as above.
export function withName(data, name) {
  const sp = splitName(name);
  return { ...data, first: sp.first, last: sp.last, name: joinName(sp.first, sp.last), also: data.also || [] };
}
// The person form: { first, last, also, relation, kidAdult } → { person } (without contactId) or { error }.
export function cleanPerson(d) {
  const first = tidyName(d.first).slice(0, 60), last = tidyName(d.last).slice(0, 60);
  if (!first && !last) return { error: 'Type their name: a first name, or what you call them.' };
  const name = joinName(first, last);
  return { person: { first: first || last, last: first ? last : '', also: alsoList(d.also).filter((a) => a.toLowerCase() !== name.toLowerCase()), name: joinName(first || last, first ? last : ''), relation: cleanRelation(d.relation), kidAdult: cleanKidAdult(d.kidAdult) } };
}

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
  return c ? { id: personForContactId(id), add: personRecord(c.data.name, id, c.data) } : { id };
}

// "Is this someone already here?" (Jen, Dec 4): the choices (personChoices) whose name or an Also
// called name is the one she typed, or close to it.
export function likelyPeople(choices, typed) {
  if (!tidyName(typed)) return [];
  const recs = (choices || []).flatMap((x) => [x.name, ...(x.also || [])].map((n) => ({ x, data: { name: n } })));
  return [...new Set(contactsNamed(recs, typed).map((r) => r.x))];
}

// Person contacts with their Relationship to you and Kid or adult from their person (Jen, Dec 4):
// what Families, the Feast and the Contacts screens read. A person not moved yet keeps the contact's.
export function linkContacts(contacts, people) {
  return (contacts || []).map((c) => {
    if (c.data?.kind !== 'person') return c;
    const p = personOfContact(people, c.id);
    if (!p || !('relation' in p.data)) return c;
    return { ...c, data: { ...c.data, relation: p.data.relation || '', kidAdult: p.data.kidAdult || '' } };
  });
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
  const fromPeople = (people || []).map((p) => ({ id: p.id, name: personName(people, contacts, p.id), contact: !!personContact(p, contacts), also: p.data?.also || [], cid: p.data?.contactId || '' }));
  const fromContacts = (contacts || []).filter((c) => c.data?.kind === 'person' && !personOfContact(people, c.id)).map((c) => ({ id: c.id, name: c.data.name, contact: true, also: [], cid: c.id }));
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
    const c = byIdPp(contacts, cid);
    return have.has(id) ? id : add(id, personRecord(name || c?.data.name || '', cid, c?.data || {}));
  };
  const change = (id, data) => { const i = out.people.findIndex((r) => r.id === id); const r = { id, data }; have.set(id, r); if (i >= 0) out.people[i] = r; else out.people.push(r); };
  // A Person contact is a person; a renamed contact's person takes its new name.
  for (const c of contacts || []) {
    if (!c.data?.name) continue;
    const pid = ofContact.get(c.id);
    if (pid) { const p = have.get(pid); if (p.data.name !== c.data.name) change(pid, { ...p.data, ...splitName(c.data.name), name: joinName(splitName(c.data.name).first, splitName(c.data.name).last) }); }
    else if (c.data.kind === 'person') forContact(c.id, c.data.name);
  }
  // People from 0.62.3 get first and last names; a contact's Relationship to you and Kid or adult
  // move to its person once (Jen, Dec 4).
  for (const p of [...have.values()]) {
    let d = p.data;
    if (!('first' in d)) { const sp = splitName(d.name); d = { ...d, first: sp.first, last: sp.last, name: joinName(sp.first, sp.last) || d.name }; }
    if (!Array.isArray(d.also)) d = { ...d, also: [] };
    if (!('relation' in d)) { const c = byIdPp(contacts, d.contactId); d = { ...d, relation: cleanRelation(c?.data.relation), kidAdult: cleanKidAdult(c?.data.kidAdult) }; }
    if (d !== p.data) change(p.id, d);
  }
  // A birthday points at its person, not a contact.
  for (const b of bdays || []) {
    const d = b.data || {};
    // Already moved (its person may still be on its way from another phone): nothing to do.
    if (d.personId) continue;
    const pid = d.contactId ? forContact(d.contactId, byIdPp(contacts, d.contactId)?.data.name || d.name) : personForBdayId(b.id);
    if (!have.has(pid)) add(pid, personRecord(d.name || ''));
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

// ---- Same person as… (Jen, Dec 4) ----
// Which one stays: the one in her contacts, or the one whose page she started on (a). Both in her
// contacts can't be one person here: { error }. Returns { keep, gone } (ids).
export function mergeOrder(people, contacts, a, b) {
  const ca = personContact(byIdPp(people, a), contacts), cb = personContact(byIdPp(people, b), contacts);
  if (ca && cb) return { error: 'Both are in your contacts. Delete one of them in Contacts first, then try again.' };
  return cb ? { keep: b, gone: a } : { keep: a, gone: b };
}
// What making two people one writes. keepBday: the birthday to keep when both had one.
// Returns { error } or { person: { id, data }, removePeople: [id], putBdays: [{ id, data }],
// removeBdays: [id], putAnnivs: [{ id, data }], needBday: [birthday ids] when both have one and keepBday isn't one of them }.
export function planMerge({ people = [], contacts = [], bdays = [], annivs = [] }, a, b, keepBday = '') {
  const o = mergeOrder(people, contacts, a, b);
  if (o.error) return o;
  const keep = byIdPp(people, o.keep), gone = byIdPp(people, o.gone);
  if (!keep || !gone || keep.id === gone.id) return { error: 'Pick someone else.' };
  const goneName = personName(people, contacts, gone.id), keepName = personName(people, contacts, keep.id);
  const also = alsoList([...(keep.data.also || []), goneName, ...(gone.data.also || [])]).filter((n) => n.toLowerCase() !== keepName.toLowerCase());
  const person = { id: keep.id, data: { ...keep.data, also, relation: keep.data.relation || gone.data.relation || '', kidAdult: keep.data.kidAdult || gone.data.kidAdult || '' } };
  const kb = bdays.filter((r) => r.data.personId === keep.id), gb = bdays.filter((r) => r.data.personId === gone.id);
  const out = { keep: keep.id, gone: gone.id, person, removePeople: [gone.id], putBdays: [], removeBdays: [], putAnnivs: [] };
  if (kb.length && gb.length) {
    const ids = [...kb, ...gb].map((r) => r.id);
    if (!ids.includes(keepBday)) return { ...out, needBday: ids };
    for (const r of [...kb, ...gb]) if (r.id !== keepBday) out.removeBdays.push(r.id);
    if (gb.some((r) => r.id === keepBday)) out.putBdays.push({ id: keepBday, data: { ...gb.find((r) => r.id === keepBday).data, personId: keep.id } });
  } else for (const r of gb) out.putBdays.push({ id: r.id, data: { ...r.data, personId: keep.id } });
  for (const r of annivs) {
    const ps = r.data.people || [];
    if (!ps.includes(gone.id)) continue;
    out.putAnnivs.push({ id: r.id, data: { ...r.data, people: [...new Set(ps.map((x) => (x === gone.id ? keep.id : x)))] } });
  }
  return out;
}
// What deleting someone not in her contacts writes: their birthday goes, they come off anniversaries,
// and an anniversary left with no one goes. { removeBdays: [id], putAnnivs: [{ id, data }], removeAnnivs: [id] }.
export function planDeletePerson({ bdays = [], annivs = [] }, pid) {
  const out = { removeBdays: bdays.filter((r) => r.data.personId === pid).map((r) => r.id), putAnnivs: [], removeAnnivs: [] };
  for (const r of annivs) {
    const ps = r.data.people || [];
    if (!ps.includes(pid)) continue;
    const left = ps.filter((x) => x !== pid);
    if (left.length) out.putAnnivs.push({ id: r.id, data: { ...r.data, people: left } }); else out.removeAnnivs.push(r.id);
  }
  return out;
}

