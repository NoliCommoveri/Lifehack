// Contacts and families (Fix 11c; families F1, docs/FAMILIES-PLAN.md, Jen, Dec 2), shared word for
// word by the app and the prototype so the two can't drift: the Contacts list (families first, then
// People, Doctors and offices, Pharmacies, Businesses), a contact's page, the contact form, and a
// family's page and form. Jen's rules: nothing is required, everything can be changed or removed.
//
// Everything here draws from what it's given and changes only the state object and the records
// through `io`, which the app (screens/contacts.js) and the prototype (prototype/proto.js) supply:
//   io.st              the screen state (contactSearch, contactOpen, contactId, cdraft, msg, famId, famDraft, famMsg)
//   io.contacts()      [{ id, data }] (data as core/contacts.js)      io.families()  [{ id, data }]
//   io.birthdays()     [{ data: { date, contactId } }]                io.today()  io.canEdit()  io.viewOnly
//   io.comingHtml(id)  rows for a contact's Coming up ('' when nothing)
//   io.milestonesHtml(id)  rows for Their milestones: birthday, remembering, anniversaries ('' when nothing)
//   io.saveFamily(id, data) → id     io.removeFamily(id)     io.addPerson(contact) → id (a new person contact)
//   io.go(screen)  io.render()  io.toast(text)  io.undo(text, fn)
//   io.personOf(contactId) → the person who is that contact, or null (People, Jen, Dec 4)
//   io.choices() → everyone she can pick ([{ id, name, contact, also }], for "Is this someone already here?")
//   io.people() → everyone in People [{ id, data }] with data.name (People P2: a family's people are people)
//   io.addPersonOnly({ first, last, relation, kidAdult }) → id: someone new in People, not a contact (a family's Add someone new)
// People (Jen, Dec 4): the list comes in three, one for each tile on People: 'person' (Personal
// contacts), 'biz' (Business and medical contacts) and 'fam' (Family links).
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
import * as contacts from '../core/contacts.js';
import * as fam from '../core/families.js';
import * as kpeople from '../core/people.js';
import { icon } from '../icons.js';

const escK = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const chipK = (act, v, on, label) => `<button class="chip" data-act="${act}" data-v="${escK(v)}" aria-pressed="${!!on}">${escK(label)}</button>`;

// ---------- what a person's line says ----------
const groupOfK = (io, id, data, day) => fam.groupOf(data, io.birthdays(), id, day || io.today());
// The line under a contact's name: a doctor's kind and office; a person's relationship and kid or
// adult ("Daughter · Adult, 41"), or "Husband · In loving memory" once they passed away (Jen, Dec 3);
// "Pharmacy" or "Business", then the office or what they do.
export function contactLineK(io, r) {
  return r.data.kind === 'person' ? fam.personLine(r.data, groupOfK(io, r.id, r.data)) : contacts.subtitle(r.data);
}

// ---------- Call, Text, Email, Directions and her links ----------
// Real links, so the phone opens its dialer, Messages, email, Google Maps or Chrome.
// where: 'home' leaves out Directions; place: Directions go there instead.
export function contactLinksK(c, { where = '', place = '' } = {}) {
  const link = (href, ic, label, extra = '') => href ? `<a class="btn2 linkbtn" href="${escK(href)}"${extra}>${icon(ic, 22)}<span>${escK(label)}</span></a>` : '';
  const ext = ' target="_blank" rel="noopener noreferrer"';
  const btns = [
    link(contacts.telLink(c), 'phone', 'Call'),
    link(contacts.smsLink(c), 'chat', 'Text'),
    link(contacts.mailLink(c), 'mail', 'Email'),
    where === 'home' ? '' : link(where === 'other' && place ? contacts.placeMapsLink(place) : contacts.mapsLink(c), 'pin', 'Directions', ext),
  ].filter(Boolean).join('');
  const portals = (c.portals || []).map((p) => `<a class="btn2 linkbtn portal" href="${escK(p.url)}"${ext}>${icon('globe', 22)}<span>${escK(p.label)}<span class="host">${escK(contacts.portalHost(p.url))}</span></span></a>`).join('');
  return { btns, portals };
}
// The card on an appointment and on a contact's own page.
// noLine: without the line under the name (a person's page in People shows it above the card).
export function contactCardK(io, r, { open = false, noLine = false } = {}) {
  const c = r.data, sub = noLine ? '' : io ? contactLineK(io, r) : contacts.subtitle(c), addr = contacts.addressText(c.address);
  const { btns, portals } = contactLinksK(c);
  return `<section class="card stack">
    ${open ? `<button class="icard plainbtn" data-act="openContact" data-id="${escK(r.id)}">${icon(c.kind === 'doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${escK(c.name)}</div>${sub ? `<div class="muted">${escK(sub)}</div>` : ''}</div><span class="chev">${icon('chevron')}</span></button>`
      : sub ? `<div class="muted">${escK(sub)}</div>` : ''}
    ${c.phone ? `<div class="line"><span>Phone</span><strong>${escK(c.phone)}</strong></div>` : ''}
    ${addr ? `<div class="line"><span>Address</span><strong style="text-align:right">${escK(addr)}</strong></div>` : ''}
    ${btns ? `<div class="linkgrid">${btns}</div>` : ''}
    ${portals ? `<div class="stack">${portals}</div><p class="small muted" style="margin:0">Your portal password stays in Chrome's password manager, never in Lifehack.</p>` : ''}
  </section>`;
}

// ---------- the Contacts list ----------
// Folded to the name; a tap shows Call, Text, Email, Directions and her links right there, and
// More about … for the rest (Jen, Dec 1).
function rowK(io, r) {
  const sub = contactLineK(io, r), open = io.st.contactOpen === r.id, links = open ? contactLinksK(r.data) : null;
  return `<section class="card ${open ? 'stack' : ''}" style="padding:0"><button class="icard" style="margin:0;border:0" data-act="contactFold" data-id="${escK(r.id)}" aria-expanded="${open}">${icon(r.data.kind === 'doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${escK(r.data.name)}</div>${sub ? `<div class="muted">${escK(sub)}</div>` : ''}</div><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
      ${open ? `<div class="stack" style="padding:0 1rem 1rem">${links.btns ? `<div class="linkgrid">${links.btns}</div>` : '<p class="muted small" style="margin:0">No phone, email or address yet.</p>'}${links.portals || ''}<button class="btn2" data-act="openContact" data-id="${escK(r.id)}">More about ${escK(r.data.name)}</button></div>` : ''}</section>`;
}
// A family is folded to its name until she taps it (Jen, Dec 2); open, its people, then More about it.
const famHeadK = (io, f, n, open) => `<button class="foldrow" data-act="famFold" data-id="${escK(f.id)}" aria-expanded="${open}" style="margin-top:0.6rem"><span><span class="label" style="margin:0">${escK(f.data.name)}</span><span class="muted small"> · ${escK(fam.countsText(n))}</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>`;
export const CONTACT_MODES = { person: 'Personal contacts', biz: 'Business and medical contacts', fam: 'Family links' };
const inModeK = (mode, r) => (mode === 'person' ? r.data.kind === 'person' : mode === 'biz' ? r.data.kind !== 'person' : true);
export function contactListK(io, mode = io.st.contactsMode || 'person') {
  const all = io.contacts(), search = mode === 'fam' ? '' : io.st.contactSearch || '';
  const mine = all.filter((r) => inModeK(mode, r)), list = contacts.search(mine, search);
  const families = fam.familiesAZ(io.families()), today = io.today();
  // Family links: each family folded to its name, adults first when open (Jen, Dec 2).
  if (mode === 'fam') {
    if (!families.length) return '<p class="muted">No families yet. Make one, and it shows how many kids and adults are in it.</p>';
    return families.map((f) => {
      const people = fam.membersOf(f, io.people(), io.birthdays(), today);
      const open = (io.st.famsOpen || []).includes(f.id);
      return famHeadK(io, f, fam.familyCounts(f, io.people(), io.birthdays(), today), open) + (open ? people.map((m) => memberRowK(io, m)).join('') + `<button class="btn2" data-act="famOpen" data-id="${escK(f.id)}">More about ${escK(f.data.name)}</button>` : '');
    }).join('');
  }
  if (!list.length) return `<p class="muted">${mine.length ? 'No one by that name.' : mode === 'person' ? 'No people in your contacts yet.' : 'No doctors or businesses yet.'}</p>`;
  // Those who passed away come after the living (Jen, Dec 3).
  const gone = (r) => (r.data.kind === 'person' && groupOfK(io, r.id, r.data).is === 'passed' ? 1 : 0);
  if (mode === 'person') return [...list.filter((r) => !gone(r)), ...list.filter(gone)].map((r) => rowK(io, r)).join('');
  return contacts.groupContacts(list).map((g) => `<p class="label" style="margin:0.6rem 0 0">${escK(g.label)}</p>` + g.list.map((r) => rowK(io, r)).join('')).join('');
}
export function contactsK(io, mode = 'person') {
  io.st.contactsMode = mode;
  const n = io.contacts().filter((r) => inModeK(mode, r)).length;
  const add = mode === 'person' ? `<button class="btn main" data-act="newContact" data-k="person">${icon('plus', 24)} Add a person</button>`
    : mode === 'biz' ? `<button class="btn main" data-act="newContact" data-k="biz">${icon('plus', 24)} Add a doctor or business</button>`
    : `<button class="btn main" data-act="famNew">${icon('plus', 24)} Make a family</button>`;
  return `<main class="screen">
    ${mode !== 'fam' && n > 6 ? `<input id="csearch" class="input" type="search" placeholder="Find someone" aria-label="Find someone" value="${escK(io.st.contactSearch || '')}" autocomplete="off">` : ''}
    <div class="stack" id="clist">${contactListK(io, mode)}</div>
    ${!io.canEdit() ? `<p class="small muted">${escK(io.viewOnly)}</p>` : add}
  </main>`;
}

// One of a family's people (People P2): their name, a phone mark when they're in her contacts, and
// their line; a tap opens their page in People.
function memberRowK(io, m) {
  const inC = !!m.contact.contactId && io.contacts().some((c) => c.id === m.contact.contactId);
  return `<button class="evrow" data-act="personOpen" data-id="${escK(m.id)}"><span class="what">${inC ? icon('phone', 18) + ' ' : ''}${escK(m.name)}<div class="muted small" style="font-weight:400">${escK(fam.personLine(m.contact, m.group))}</div></span><span class="chev">${icon('chevron')}</span></button>`;
}

// ---------- a contact's page ----------
export const contactByK = (io, id) => (id ? io.contacts().find((r) => r.id === id) : null) || null;
export function contactK(io) {
  const r = contactByK(io, io.st.contactId);
  if (!r) return `<main class="screen"><section class="card"><p>This contact isn't here any more.</p></section><button class="btn2" data-act="go" data-to="contacts">Back to contacts</button></main>`;
  const c = r.data, f = c.kind === 'person' ? fam.familyOf(io.families(), io.personOf?.(r.id)?.id) : null, coming = io.comingHtml(r.id), milestones = io.milestonesHtml?.(r.id) || '';
  return `<main class="screen">
    ${contactCardK(io, r)}
    ${f ? `<button class="icard" data-act="famOpen" data-id="${escK(f.id)}">${icon('home', 28)}<div class="body"><div class="title">${escK(f.data.name)}</div><div class="muted">${escK(fam.countsText(fam.familyCounts(f, io.people(), io.birthdays(), io.today())))}</div></div><span class="chev">${icon('chevron')}</span></button>` : ''}
    ${c.notes ? `<section class="card"><p class="label">Notes</p><div style="white-space:pre-wrap">${escK(c.notes)}</div></section>` : ''}
    ${milestones ? `<section class="card"><p class="label">Their milestones</p>${milestones}</section>` : ''}
    ${coming ? `<section class="card"><p class="label">Coming up</p>${coming}</section>` : ''}
    ${!io.canEdit() ? '' : `<button class="btn2" data-act="editContact">Change</button><button class="btn2" data-act="deleteContact">Delete</button>`}
  </main>`;
}

// ---------- the contact form ----------
// A new Person: "Is this someone already here?" as she types their name (People, Jen, Dec 4).
export function contactDupK(io) {
  const c = io.st.cdraft;
  // Not when it's for someone already here (+ Add a phone number on their page in People).
  if (!c || c.id || c.forPerson || c.kind !== 'person' || !io.choices) return '';
  const matches = kpeople.likelyPeople(io.choices(), kpeople.joinName(c.first, c.middle, c.last));
  if (!matches.length) return '';
  return `<span class="muted small">Is this someone already here?</span><div class="chips">${matches.slice(0, 4).map((x) => `<button class="chip" data-act="cDup" data-id="${escK(x.id)}">${x.contact ? icon('phone', 18) + ' ' : ''}${escK(x.name)}</button>`).join('')}</div>`;
}
// st.cdraft: the contact's fields, plus id, ownSpecialty, ownRelation, family (a family id or '').
export const contactFormTitleK = (io) => (io.st.cdraft?.id ? 'Change contact' : 'Add a contact');
// kind 'biz': a doctor first, with no Person to pick. A Person's name is First, Middle, Last and Also called,
// from their person (or split from the contact's name).
export function newDraftK(io, kind, r = null) {
  const only = kind === 'person' ? 'person' : kind === 'biz' ? 'biz' : '';
  if (kind === 'biz') kind = 'doctor';
  const base = contacts.emptyContact(kind);
  if (!r) return { ...base, relation: '', kidAdult: '', first: '', middle: '', last: '', also: '', id: null, family: '', only };
  const p = io.personOf?.(r.id), f = fam.familyOf(io.families(), p?.id), sp = kpeople.splitPersonName(r.data.name);
  const names = p && 'first' in p.data ? { first: p.data.first, middle: p.data.middle || '', last: p.data.last, also: kpeople.alsoText(p.data.also) } : { first: sp.first, middle: '', last: sp.last, also: '' };
  return { ...base, relation: '', kidAdult: '', ...structuredClone(r.data), ...names, id: r.id, family: f ? f.id : '', only: '' };
}
function personFieldsK(io, c) {
  const inList = fam.RELATIONS.includes(c.relation), own = c.ownRelation || (c.relation && !inList);
  const opts = `<option value="">None</option>${fam.RELATIONS.map((x) => `<option ${!own && x === c.relation ? 'selected' : ''}>${escK(x)}</option>`).join('')}<option value="+" ${own ? 'selected' : ''}>In your own words</option>`;
  const g = c.id ? fam.groupOf(c, io.birthdays(), c.id, io.today()) : { from: '' };
  const families = fam.familiesAZ(io.families());
  return `<section class="card stack">
      <label class="stack"><span class="label">Relationship to you (optional)</span><select class="input" data-cf="relationPick">${opts}</select></label>
      ${own ? `<label class="stack"><span class="label">In your own words</span><input class="input" data-cf="relation" value="${escK(c.relation)}" placeholder="For example Goddaughter" maxlength="40" autocomplete="off"></label>` : ''}
      <span class="label">Kid or adult?</span>
      ${g.from === 'passed' ? `<p style="margin:0">In loving memory${g.age != null ? `. Lived to ${g.age}` : ''}, from Birthdays.</p>`
        : g.from === 'birthday' ? `<p style="margin:0">${escK(fam.ageGroupText(g))}, from their birthday.</p>`
        : `<div class="chips">${chipK('cKidAdult', 'kid', c.kidAdult === 'kid', 'Kid')}${chipK('cKidAdult', 'adult', c.kidAdult === 'adult', 'Adult')}</div>
      <span class="muted small">A birthday in Birthdays works it out instead: under ${fam.KID_AGE} is a kid.</span>`}
      ${families.length ? `<label class="stack"><span class="label">Family</span><select class="input" data-cf="family"><option value="">None</option>${families.map((f) => `<option value="${escK(f.id)}" ${c.family === f.id ? 'selected' : ''}>${escK(f.data.name)}</option>`).join('')}</select></label>` : ''}
    </section>`;
}
export function contactFormK(io) {
  const c = io.st.cdraft;
  if (!c) return '<main class="screen"></main>';
  // From Business and medical contacts, no Person; from Personal contacts, no question (People, Jen, Dec 4).
  const kinds = contacts.CONTACT_KINDS.filter((k) => c.only !== 'biz' || k.id !== 'person').map((k) => `<button class="chip" data-act="cKind" data-k="${k.id}" aria-pressed="${c.kind === k.id}">${escK(k.label)}</button>`).join('');
  const inList = contacts.SPECIALTIES.includes(c.specialty);
  const own = c.ownSpecialty || (c.specialty && !inList);
  const specOpts = '<option value="">Choose one</option>' + contacts.SPECIALTIES.map((x) => `<option ${(own ? x === 'Other' : x === c.specialty) ? 'selected' : ''}>${escK(x)}</option>`).join('');
  const field = (f, label, v, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-cf="${f}" value="${escK(v)}" autocomplete="off" ${attrs}></label>`;
  const portals = c.portals || [];
  const portalRows = portals.map((p, i) => `<div class="stack portalrow">
      <select class="input" data-cf="portals.${i}.label" aria-label="What the link is for">${[...new Set([...contacts.PORTAL_LABELS, p.label].filter(Boolean))].map((l) => `<option ${l === p.label ? 'selected' : ''}>${escK(l)}</option>`).join('')}</select>
      <input class="input" data-cf="portals.${i}.url" value="${escK(p.url)}" placeholder="For example mychart.example.org" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="Web address">
      <button class="link" data-act="cPortalRemove" data-i="${i}">Remove this link</button></div>`).join('');
  return `<main class="screen">
    ${c.id || c.only === 'person' ? '' : `<section class="card stack"><p class="label">Who is it?</p><div class="grid2">${kinds}</div></section>`}
    ${c.kind === 'person' ? `${field('first', 'First name, or what you call them', c.first ?? '', 'maxlength="60" placeholder="For example Ann, or Aunt Ruth"')}
    ${field('middle', 'Middle name (optional)', c.middle ?? '', 'maxlength="60"')}
    ${field('last', 'Last name (optional)', c.last ?? '', 'maxlength="60" placeholder="For example Carter"')}
    <div id="cDup" class="stack">${contactDupK(io)}</div>
    <label class="stack"><span class="label">Also called (optional)</span><input class="input" data-cf="also" value="${escK(c.also ?? '')}" autocomplete="off" placeholder="For example Annie">
      <span class="muted small">Other names you call them, with commas. Find someone finds them by these too.</span></label>`
      : field('name', 'Name', c.name, `placeholder="${c.kind === 'doctor' ? 'For example Dr. Patel' : c.kind === 'pharmacy' ? 'For example Walgreens' : 'For example Ann Carter'}"`)}
    ${c.kind === 'person' ? personFieldsK(io, c) : ''}
    ${c.kind === 'doctor' ? `<label class="stack"><span class="label">Kind of doctor</span><select class="input" data-cf="specialtyPick">${specOpts}</select></label>
      ${own ? field('specialty', 'In your own words', c.specialty, 'placeholder="For example Ears, nose and throat"') : ''}` : ''}
    ${c.kind !== 'person' ? field('office', 'Office or business name', c.office) : ''}
    ${field('phone', 'Phone', c.phone, 'type="tel" inputmode="tel"')}
    <label class="row check"><input type="checkbox" data-cf="canText" ${c.canText ? 'checked' : ''}> <span>This number takes text messages</span></label>
    ${field('email', 'Email', c.email, 'type="email" inputmode="email" autocapitalize="off" spellcheck="false"')}
    <section class="card stack"><p class="label">Address, for Directions</p>
      ${field('address.street', 'Street', c.address.street)}
      ${field('address.city', 'City', c.address.city)}
      <div class="row">${field('address.state', 'State', c.address.state, 'maxlength="20"')}${field('address.zip', 'Zip', c.address.zip, 'inputmode="numeric" maxlength="10"')}</div></section>
    ${c.kind !== 'person' ? `<section class="card stack"><p class="label">Website links</p>
      <p class="small muted" style="margin:0">From the office's card, paper or email: a patient portal, online scheduling or bill pay. Only secure (https) links.</p>
      ${portalRows}
      ${portals.length < 3 ? `<button class="btn2" data-act="cPortalAdd">${icon('plus', 22)} Add a link</button>` : ''}</section>` : ''}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-cf="notes" rows="3">${escK(c.notes)}</textarea></label>
    ${io.st.msg ? `<p class="bad">${escK(io.st.msg)}</p>` : ''}
    <button class="btn main" data-act="saveContact">Save</button>
    <button class="btn2" data-act="cancelContact">Cancel</button>
  </main>`;
}
// The draft, ready for contacts.tidy: { draft, family }. A person keeps relation and kidAdult.
// names: a Person's { first, middle, last, also } for their person (People, Jen, Dec 4), or null.
export function draftForSaveK(d) {
  const { id, ownSpecialty, ownRelation, family, only, first, middle, last, also, ...draft } = d;
  if (ownSpecialty && !String(draft.specialty || '').trim()) draft.specialty = 'Other';
  let names = null;
  if (draft.kind === 'person') {
    draft.relation = fam.cleanRelation(draft.relation); draft.kidAdult = fam.cleanKidAdult(draft.kidAdult);
    const f = String(first ?? '').trim(), m = String(middle ?? '').trim(), l = String(last ?? '').trim();
    if (first !== undefined) { draft.name = kpeople.joinName(f || l, f ? m : '', f ? l : ''); names = { first: f || l, middle: f ? m : '', last: f ? l : '', also: kpeople.alsoList(also) }; }
  } else { delete draft.relation; delete draft.kidAdult; }
  return { id, draft, family: draft.kind === 'person' ? family || '' : '', names };
}
// After a contact is saved, or on a person's page: put the person in the family picked (and out of
// any other). A deleted contact's person stays in their family (People P2).
export async function setFamilyK(io, personId, famId) {
  if (!personId) return;
  for (const f of io.families()) {
    const has = (f.data.members || []).includes(personId), want = f.id === famId;
    if (has === want) continue;
    await io.saveFamily(f.id, { ...f.data, members: want ? [...(f.data.members || []), personId] : f.data.members.filter((m) => m !== personId) });
  }
}
// Who is it? changed on a new contact: a Person's name moves into First and Last, and back (People, Jen, Dec 4).
export function kindChangeK(d, k) {
  if (k === 'person' && d.kind !== 'person' && !d.first && !d.last && d.name) Object.assign(d, kpeople.splitPersonName(d.name), { middle: '' });
  if (k !== 'person' && d.kind === 'person' && (d.first || d.last)) d.name = kpeople.joinName(d.first, d.middle, d.last);
  d.kind = k;
  if (k !== 'doctor') { d.specialty = ''; d.ownSpecialty = false; }
}
// Typing or picking in the contact form ("address.city", "portals.0.url", relationPick and so on).
export function setDraftFieldK(io, path, value) {
  const d = io.st.cdraft;
  if (path === 'specialtyPick') { d.ownSpecialty = value === 'Other'; d.specialty = value === 'Other' ? '' : value; return true; }
  if (path === 'relationPick') { d.ownRelation = value === '+'; d.relation = value === '+' ? '' : value; return true; }
  const keys = path.split('.');
  let o = d;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
  return false;
}

// ---------- a family ----------
export const familyByK = (io, id) => io.families().find((f) => f.id === id) || null;
export const familyTitleK = (io) => familyByK(io, io.st.famId)?.data.name || 'Family';
export function familyK(io) {
  const f = familyByK(io, io.st.famId);
  if (!f) return `<main class="screen"><section class="card"><p>This family isn't here any more.</p></section><button class="btn2" data-act="go" data-to="families">Back</button></main>`;
  const all = io.people(), today = io.today(), people = fam.membersOf(f, all, io.birthdays(), today);
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escK(fam.countsText(fam.familyCounts(f, all, io.birthdays(), today)))}</strong></p>
      ${people.length ? '' : '<p class="muted" style="margin:0">No one in it yet. Tap Change to pick who’s in it.</p>'}</section>
    ${people.length ? `<section class="card">${people.map((m) => memberRowK(io, m)).join('')}</section>` : ''}
    ${f.data.note ? `<section class="card"><p class="label">Note</p><div style="white-space:pre-wrap">${escK(f.data.note)}</div></section>` : ''}
    ${!io.canEdit() ? '' : '<button class="btn2" data-act="famChange">Change</button><button class="btn2" data-act="famRemove">Remove this family</button>'}
  </main>`;
}
export const familyFormTitleK = (io) => (io.st.famDraft?.id ? 'Change the family' : 'Make a family');
export function familyFormK(io) {
  const d = io.st.famDraft;
  if (!d) return '<main class="screen"></main>';
  const choices = fam.memberChoices(io.people().map((p) => ({ id: p.id, name: p.data.name })), io.families(), d.id);
  const moving = choices.filter((p) => p.inOther && d.members.includes(p.id));
  const n = d.newOne;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-famf="name" value="${escK(d.name)}" placeholder="For example Jen’s family" maxlength="40" autocomplete="off"></label>
    <section class="card stack"><span class="label">Who’s in it?</span>
      ${choices.length ? `<div class="chips">${choices.map((p) => `<button class="chip" data-act="famPick" data-id="${escK(p.id)}" aria-pressed="${d.members.includes(p.id)}">${escK(p.name)}</button>`).join('')}</div>` : '<p class="muted" style="margin:0">No one in People yet. Add someone new here.</p>'}
      ${!d.id && choices.length ? '<span class="muted small">Tick the first one, and everyone with their last name is ticked too. Untick anyone who isn’t in it.</span>' : ''}
      ${moving.length ? `<p class="muted small" style="margin:0">${escK(moving.map((p) => `${p.name} moves from ${p.inOther}`).join('. '))}.</p>` : ''}
      ${n ? `<div class="stack" style="gap:0.6rem">
        <label class="stack"><span class="label">First name, or what you call them</span><input class="input" data-famf="newFirst" value="${escK(n.first)}" placeholder="For example Emma" maxlength="60" autocomplete="off"></label>
        <label class="stack"><span class="label">Last name (optional)</span><input class="input" data-famf="newLast" value="${escK(n.last)}" placeholder="For example Smith" maxlength="60" autocomplete="off"></label>
        <label class="stack"><span class="label">Relationship to you (optional)</span><select class="input" data-famf="newRelation"><option value="">None</option>${fam.RELATIONS.map((x) => `<option ${x === n.relation ? 'selected' : ''}>${escK(x)}</option>`).join('')}</select></label>
        <span class="label">Kid or adult?</span><div class="chips">${chipK('famNewKid', 'kid', n.kidAdult === 'kid', 'Kid')}${chipK('famNewKid', 'adult', n.kidAdult === 'adult', 'Adult')}</div>
        <button class="btn" data-act="famAddNew">Add to the family</button></div>`
        : `<button class="btn2" data-act="famNewOne">${icon('plus', 22)} Add someone new</button>`}</section>
    <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-famf="note" rows="2">${escK(d.note)}</textarea></label>
    ${io.st.famMsg ? `<p class="bad" role="alert">${escK(io.st.famMsg)}</p>` : ''}
    <button class="btn main" data-act="famSave">Save</button>
    <button class="btn2" data-act="famCancel">Cancel</button>
  </main>`;
}

// ---------- taps and typing ----------
export const contactViewTaps = ['contactFold', 'famFold', 'famOpen', 'famNew', 'famChange', 'famPick', 'famNewOne', 'famNewKid', 'famAddNew', 'famSave', 'famCancel', 'famRemove', 'cKidAdult'];
export const contactViewEdits = ['famNew', 'famChange', 'famAddNew', 'famSave', 'famRemove'];
export async function contactViewAct(act, ds, io) {
  const s = io.st;
  switch (act) {
    case 'contactFold': s.contactOpen = s.contactOpen === ds.id ? null : ds.id; return io.render();
    case 'famFold': { const o = s.famsOpen || []; s.famsOpen = o.includes(ds.id) ? o.filter((x) => x !== ds.id) : [...o, ds.id]; return io.render(); }
    case 'famOpen': s.famId = ds.id; return io.go('family');
    case 'famNew': s.famDraft = { id: null, name: '', members: [], note: '', newOne: null, back: 'families' }; s.famMsg = ''; return io.go('familyEdit');
    case 'famChange': { const f = familyByK(io, s.famId); if (!f) return; s.famDraft = { id: f.id, name: f.data.name, members: [...(f.data.members || [])], note: f.data.note || '', newOne: null, back: 'family' }; s.famMsg = ''; return io.go('familyEdit'); }
    // Make a family (People P2): the first one ticked ticks everyone with their last name too.
    case 'famPick': { const d = s.famDraft; d.members = d.members.includes(ds.id) ? d.members.filter((m) => m !== ds.id) : d.id ? [...d.members, ds.id] : fam.tickSameLast(d.members, ds.id, io.people(), io.families(), d.id); return io.render(); }
    case 'famNewOne': s.famDraft.newOne = { first: '', last: '', relation: '', kidAdult: '' }; io.render(); return globalThis.document?.querySelector('[data-famf="newFirst"]')?.focus();
    case 'famNewKid': { const n = s.famDraft.newOne; n.kidAdult = n.kidAdult === ds.v ? '' : ds.v; return io.render(); }
    case 'famAddNew': {
      // Someone new is a person in People, not a contact (People P2, Jen, Dec 4).
      const n = s.famDraft.newOne, { person, error } = kpeople.cleanPerson(n);
      if (error) { s.famMsg = 'Type their name first.'; return io.render(); }
      const id = await io.addPersonOnly(person);
      s.famDraft.members = [...s.famDraft.members, id]; s.famDraft.newOne = null; s.famMsg = '';
      io.toast(`${kpeople.pName(person)} is in People.`); return io.render();
    }
    case 'famSave': {
      const d = s.famDraft, { data, error } = fam.cleanFamily(d, io.people());
      if (error) { s.famMsg = error; return io.render(); }
      const id = await io.saveFamily(d.id, data);
      for (const o of fam.takeOutOfOthers(io.families(), id, data.members)) await io.saveFamily(o.id, o.data);
      s.famDraft = null; s.famMsg = ''; s.famId = id;
      io.toast(d.id ? 'Saved.' : `Made ${data.name}.`); return io.go('family');
    }
    case 'famCancel': { const back = s.famDraft?.back || 'families'; s.famDraft = null; s.famMsg = ''; return io.go(back); }
    case 'famRemove': {
      const f = familyByK(io, s.famId); if (!f) return;
      await io.removeFamily(f.id);
      io.go('families');
      // Its people stay in People as they are.
      return io.undo(`Removed ${f.data.name}. Its people are still in People.`, async () => { await io.saveFamily(f.id, f.data); });
    }
    case 'cKidAdult': { const d = s.cdraft; d.kidAdult = d.kidAdult === ds.v ? '' : ds.v; return io.render(); }
  }
}
// Typing: the search box, the contact form and the family form. True if it was one.
export function contactViewInput(e, io) {
  const t = e.target, ds = t.dataset, s = io.st;
  if (t.id === 'csearch') { s.contactSearch = t.value; const list = globalThis.document?.getElementById('clist'); if (list) list.innerHTML = contactListK(io, s.contactsMode); return true; }
  if (ds.famf && s.famDraft) {
    if (ds.famf === 'newFirst' || ds.famf === 'newLast' || ds.famf === 'newRelation') { s.famDraft.newOne[{ newFirst: 'first', newLast: 'last', newRelation: 'relation' }[ds.famf]] = t.value; return true; }
    s.famDraft[ds.famf] = t.value; return true;
  }
  if (ds.cf && s.cdraft && t.tagName !== 'SELECT' && t.type !== 'checkbox') {
    setDraftFieldK(io, ds.cf, t.value);
    // A new Person's name: "Is this someone already here?" under it, redrawn on its own.
    if (ds.cf === 'first' || ds.cf === 'middle' || ds.cf === 'last') { const box = globalThis.document?.getElementById('cDup'); if (box) box.innerHTML = contactDupK(io); }
    return true;
  }
  return false;
}
// Picking in the contact form (dropdowns and the text-messages box). True if it was one.
export function contactViewChange(e, io) {
  const t = e.target, ds = t.dataset, s = io.st;
  if (ds.cf && s.cdraft && (t.tagName === 'SELECT' || t.type === 'checkbox')) { setDraftFieldK(io, ds.cf, t.type === 'checkbox' ? t.checked : t.value); io.render(); return true; }
  return false;
}
