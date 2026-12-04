// People (Jen, Dec 3 and 4): a record for each person her birthdays, anniversaries and Person
// contacts are about, so she can add everyone she has ever known without adding them to Contacts,
// and a person's name is kept in one place (Jen, Dec 4: "we should not have names stored in
// multiple places"). No page code here: the People screens are screens/peopleview.js.
//
// people: { first, last, also: [text], relation, kidAdult, contactId: string | null }
//   first: their first name, or what she calls them ("Aunt Ruth"); last: optional. "First Last"
//   is worked out when it's shown (pName), never stored. also: other names she calls them.
//   relation, kidAdult: Relationship to you and Kid or adult (core/families.js), moved here from a
//   Person contact, so someone with no contact has them too.
//   contactId: the Person contact this person is, if she has one.
// contacts (kind 'person'): no name, relation or kidAdult of their own once their person has
//   them; doctors and businesses keep their own name.
// birthdays: { …, personId }: no name of its own once its person is there.
// anniversaries: { …, people: ['me' | personId] }
// In memory, a Person contact, a birthday and a person carry the name worked out from the person
// (linkPeople, linkContacts, linkBdays), so every screen reads data.name as before; what's written
// leaves it out (personStored, contactStored, bdayStored). Records from before move on her phone
// (planPeople), on their own.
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
const tidyPp = (v) => String(v ?? '').trim().replace(/\s+/g, ' ');
// A name from before (one box) as { first, last }: a plain "Jen Smith" or "Mary Ann Smith" splits at
// the last space; one that starts with a title, has a word in small letters ("Joan next door") or
// has more than three words stays whole in first.
export function splitPersonName(name) {
  const n = tidyPp(name), w = n.split(' ');
  if (w.length < 2 || w.length > 3) return { first: n, last: '' };
  if (NAME_TITLES.includes(w[0].toLowerCase().replace(/\.$/, ''))) return { first: n, last: '' };
  if (!w.every((x) => /^[A-Z\u00C0-\u00DE]/.test(x))) return { first: n, last: '' };
  return { first: w.slice(0, -1).join(' '), last: w[w.length - 1] };
}
export const joinName = (first, last) => [tidyPp(first), tidyPp(last)].filter(Boolean).join(' ');
// Also called, typed with commas, as a list (and back).
export const alsoList = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map(tidyPp).filter(Boolean))].slice(0, 6);
export const alsoText = (list) => (list || []).join(', ');
// A person's name as she sees it: "First Last". (A record from before Dec 4 had it in name.)
export const pName = (d) => joinName(d?.first, d?.last) || tidyPp(d?.name);
// A person record from a name in one box (and a contact's relationship, kid or adult).
export function personRecord(name, contactId = null, c = {}) {
  const { first, last } = splitPersonName(name);
  return { first, last, also: [], relation: cleanRelation(c.relation), kidAdult: cleanKidAdult(c.kidAdult), contactId };
}
// A person with a new name typed in one box (a birthday's Name): split carefully, as above.
export function withName(data, name) {
  const { name: was, ...rest } = data, sp = splitPersonName(name);
  return { ...rest, first: sp.first, last: sp.last, also: data.also || [] };
}

// ---- one place for a name (Jen, Dec 4) ----
// What's written: a person without the name worked out from first and last; a Person contact
// without the name, relationship and kid or adult its person has (p: its person's data, or null);
// a birthday without the name its person has, and without a contact (that's on its person).
export function personStored(d) { const { name, ...rest } = d || {}; return rest; }
export function contactStored(c, p) {
  if (c?.kind !== 'person' || !p) return c;
  const out = { ...c };
  if (pName(p) && ('first' in p)) delete out.name;
  if ('relation' in p) { delete out.relation; delete out.kidAdult; }
  return out;
}
export function bdayStored(b, p) {
  if (!b?.personId) return b;
  const { contactId, ...out } = b;
  if (p && pName(p) && ('first' in p)) delete out.name;
  return out;
}
// What every screen reads: people with their name, Person contacts with their person's name,
// relationship and kid or adult, and birthdays with their person's name and contact. Safe to run
// again on records that already have them.
export const linkPeople = (people) => (people || []).map((p) => (p.data?.name === pName(p.data) ? p : { ...p, data: { ...p.data, name: pName(p.data) } }));
// The person form: { first, last, also, relation, kidAdult } → { person } (without contactId) or { error }.
export function cleanPerson(d) {
  const first = tidyPp(d.first).slice(0, 60), last = tidyPp(d.last).slice(0, 60);
  if (!first && !last) return { error: 'Type their name: a first name, or what you call them.' };
  const name = joinName(first, last);
  return { person: { first: first || last, last: first ? last : '', also: alsoList(d.also).filter((a) => a.toLowerCase() !== name.toLowerCase()), relation: cleanRelation(d.relation), kidAdult: cleanKidAdult(d.kidAdult) } };
}

export const personForContactId = (cid) => `pc-${cid}`.slice(0, 64);
export const personForBdayId = (bid) => `pb-${bid}`.slice(0, 64);

const byIdPp = (list, id) => (list || []).find((r) => r.id === id) || null;
// The person who is this contact, or null.
export const personOfContact = (people, cid) => (cid && (people || []).find((p) => p.data?.contactId === cid)) || null;
// Is this person in her contacts (a contact that's still there)?
export const personContact = (p, contacts) => (p?.data?.contactId && byIdPp(contacts, p.data.contactId)) || null;

// A person's name. An id that isn't a person (a contact id from before Dec 3) still reads as that
// contact's name.
export function personName(people, contacts, id) {
  const p = byIdPp(people, id);
  if (!p) return byIdPp(contacts, id)?.data.name || '';
  return pName(p.data) || personContact(p, contacts)?.data.name || '';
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
  if (!tidyPp(typed)) return [];
  const recs = (choices || []).flatMap((x) => [x.name, ...(x.also || [])].map((n) => ({ x, data: { name: n } })));
  return [...new Set(contactsNamed(recs, typed).map((r) => r.x))];
}

// Person contacts with their name, Relationship to you and Kid or adult from their person: what
// every screen reads. One whose person isn't here yet keeps what it has.
export function linkContacts(contacts, people) {
  const of = new Map();
  for (const p of people || []) if (p.data?.contactId && !of.has(p.data.contactId)) of.set(p.data.contactId, p);
  return (contacts || []).map((c) => {
    if (c.data?.kind !== 'person') return c;
    const p = of.get(c.id);
    if (!p) return c;
    const d = { ...c.data, name: pName(p.data) || c.data.name || '' };
    if ('relation' in p.data) Object.assign(d, { relation: p.data.relation || '', kidAdult: p.data.kidAdult || '' });
    return { ...c, data: d };
  });
}

// Birthdays with their person's name, and the contact each one is as data.contactId (Families, the
// Feast and a contact's page read it). One whose person isn't here yet keeps what it has.
export function linkBdays(bdays, people) {
  const by = new Map((people || []).map((p) => [p.id, p]));
  return (bdays || []).map((r) => {
    if (!r.data?.personId) return r;
    const p = by.get(r.data.personId);
    return { ...r, data: { ...r.data, name: (p && pName(p.data)) || r.data.name || '', contactId: p?.data.contactId || null } };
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

// What to write so every birthday, anniversary and Person contact has its person, and each name is
// in one place: people to add or change, birthdays and anniversaries that still point at a
// contact, and Person contacts and birthdays that still have a name of their own. Takes the
// records as they're stored (not linked). Nothing to write once it's all done, so it's safe to
// run every time. Returns { people, bdays, annivs, contacts }: each [{ id, data }].
export function planPeople({ contacts = [], bdays = [], annivs = [], people = [] }) {
  const out = { people: [], bdays: [], annivs: [], contacts: [] };
  const have = new Map((people || []).map((p) => [p.id, p]));
  const ofContact = new Map();
  for (const p of have.values()) if (p.data?.contactId && !ofContact.has(p.data.contactId)) ofContact.set(p.data.contactId, p.id);
  const add = (id, data) => { const r = { id, data }; have.set(id, r); out.people.push(r); return id; };
  const change = (id, data) => { const i = out.people.findIndex((r) => r.id === id); const r = { id, data }; have.set(id, r); if (i >= 0) out.people[i] = r; else out.people.push(r); };
  const forContact = (cid) => {
    if (ofContact.has(cid)) return ofContact.get(cid);
    const id = personForContactId(cid), c = byIdPp(contacts, cid);
    ofContact.set(cid, id);
    return have.has(id) ? id : add(id, personRecord(c?.data.name || '', cid, c?.data || {}));
  };
  // A Person contact is a person. A name it still has of its own (saved by an older Lifehack) is
  // the newest, so its person takes it.
  for (const c of contacts || []) {
    if (c.data?.kind !== 'person') continue;
    const pid = forContact(c.id), p = have.get(pid), n = tidyPp(c.data.name);
    if (n && n !== pName(p.data)) change(pid, { ...withName(p.data, n), ...(pName(p.data) ? { also: alsoList([...(p.data.also || []), pName(p.data)]).filter((x) => x.toLowerCase() !== n.toLowerCase()) } : {}) });
  }
  // People from before get first and last names (and lose the name kept beside them); a contact's
  // Relationship to you and Kid or adult move to its person once (Jen, Dec 4).
  for (const p of [...have.values()]) {
    let d = p.data;
    if (!('first' in d)) { const sp = splitPersonName(d.name); d = { ...d, first: sp.first, last: sp.last }; }
    if ('name' in d) d = personStored(d);
    if (!Array.isArray(d.also)) d = { ...d, also: [] };
    if (!('relation' in d)) { const c = byIdPp(contacts, d.contactId); d = { ...d, relation: cleanRelation(c?.data.relation), kidAdult: cleanKidAdult(c?.data.kidAdult) }; }
    if (d !== p.data) change(p.id, d);
  }
  // A birthday points at its person, not a contact. A name of its own that isn't its person's goes
  // into their Also called, so nothing she typed is lost.
  for (const b of bdays || []) {
    const d = b.data || {};
    let pid = d.personId;
    if (!pid) {
      pid = d.contactId && byIdPp(contacts, d.contactId) ? forContact(d.contactId) : personForBdayId(b.id);
      if (!have.has(pid)) add(pid, personRecord(d.name || ''));
    }
    const p = have.get(pid);
    // Already moved, and its person is still on its way from another phone: leave it.
    if (!p) continue;
    const n = tidyPp(d.name);
    if (n && pName(p.data) && n.toLowerCase() !== pName(p.data).toLowerCase() && !(p.data.also || []).some((x) => x.toLowerCase() === n.toLowerCase())) change(pid, { ...p.data, also: alsoList([...(p.data.also || []), n]) });
    const next = bdayStored({ ...d, personId: pid }, have.get(pid).data);
    if (Object.keys(next).length !== Object.keys(d).length || next.personId !== d.personId) out.bdays.push({ id: b.id, data: next });
  }
  // An anniversary's people are 'me' or people; a contact there becomes that contact's person.
  for (const a of annivs || []) {
    const ps = a.data?.people || [];
    const next = ps.map((id) => (id === 'me' || have.has(id) ? id : byIdPp(contacts, id) ? forContact(id) : id));
    if (next.some((id, i) => id !== ps[i])) out.annivs.push({ id: a.id, data: { ...a.data, people: next } });
  }
  // A Person contact keeps no name, relationship or kid or adult once its person has them.
  for (const c of contacts || []) {
    if (c.data?.kind !== 'person') continue;
    const next = contactStored(c.data, have.get(ofContact.get(c.id))?.data);
    if (Object.keys(next).length !== Object.keys(c.data).length) out.contacts.push({ id: c.id, data: next });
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
  const person = { id: keep.id, data: { ...personStored(keep.data), also, relation: keep.data.relation || gone.data.relation || '', kidAdult: keep.data.kidAdult || gone.data.kidAdult || '' } };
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

