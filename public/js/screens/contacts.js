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
// ---------- contacts (Phase 1, Fix 11c) ----------
// Doctors, pharmacy and people, with Call, Text, Email, Directions and portal buttons.
// Encrypted records like everything else. Helper phones can look; changes are made on her phone.
export async function loadContacts() { st.contacts = await store.all('contacts'); }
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
// The card on an appointment and on a contact's own screen. Buttons are real links, so the
// phone opens its dialer, Messages, email, Google Maps or Chrome.
// Call, Text, Email and Directions (icons), and her portals. Also on each calendar item.
// where: 'home' leaves out Directions; place: Directions go there instead.
export function contactLinksHtml(c, { where = '', place = '' } = {}) {
  const link = (href, ic, label, extra = '') => href ? `<a class="btn2 linkbtn" href="${esc(href)}"${extra}>${icon(ic, 22)}<span>${esc(label)}</span></a>` : '';
  const ext = ' target="_blank" rel="noopener noreferrer"';
  const btns = [
    link(contacts.telLink(c), 'phone', 'Call'),
    link(contacts.smsLink(c), 'chat', 'Text'),
    link(contacts.mailLink(c), 'mail', 'Email'),
    where === 'home' ? '' : link(where === 'other' && place ? contacts.placeMapsLink(place) : contacts.mapsLink(c), 'pin', 'Directions', ext),
  ].filter(Boolean).join('');
  const portals = (c.portals || []).map((p) => `<a class="btn2 linkbtn portal" href="${esc(p.url)}"${ext}>${icon('globe', 22)}<span>${esc(p.label)}<span class="host">${esc(contacts.portalHost(p.url))}</span></span></a>`).join('');
  return { btns, portals };
}
export function contactCardHtml(r, { open = false } = {}) {
  const c = r.data, sub = contacts.subtitle(c), addr = contacts.addressText(c.address);
  const { btns, portals } = contactLinksHtml(c);
  return `<section class="card stack">
    ${open ? `<button class="icard plainbtn" data-act="openContact" data-id="${esc(r.id)}">${icon(c.kind === 'doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${esc(c.name)}</div>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div><span class="chev">${icon('chevron')}</span></button>`
      : sub ? `<div class="muted">${esc(sub)}</div>` : ''}
    ${c.phone ? `<div class="line"><span>Phone</span><strong>${esc(c.phone)}</strong></div>` : ''}
    ${addr ? `<div class="line"><span>Address</span><strong style="text-align:right">${esc(addr)}</strong></div>` : ''}
    ${btns ? `<div class="linkgrid">${btns}</div>` : ''}
    ${portals ? `<div class="stack">${portals}</div><p class="small muted" style="margin:0">Your portal password stays in Chrome's password manager, never in Lifehack.</p>` : ''}
  </section>`;
}
export function contactListHtml() {
  const list = contacts.search(st.contacts, st.contactSearch || '');
  if (!list.length) return `<p class="muted">${st.contacts.length ? 'No one by that name.' : 'No contacts yet.'}</p>`;
  // In buckets by kind, People first, A to Z in each (Jen, Dec 1).
  return contacts.groupContacts(list).map((g) => `<p class="label" style="margin:0.6rem 0 0">${esc(g.label)}</p>` + g.list.map((r) => {
    const sub = contacts.subtitle(r.data);
    // Folded to the name; tap it for Call, Text, Email, Directions and her links right here,
    // and More for the whole contact (Jen, Dec 1).
    const open = st.contactOpen === r.id, links = open ? contactLinksHtml(r.data) : null;
    return `<section class="card ${open ? 'stack' : ''}" style="padding:0"><button class="icard" style="margin:0;border:0" data-act="contactFold" data-id="${esc(r.id)}" aria-expanded="${open}">${icon(r.data.kind === 'doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${esc(r.data.name)}</div>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
      ${open ? `<div class="stack" style="padding:0 1rem 1rem">${links.btns ? `<div class="linkgrid">${links.btns}</div>` : '<p class="muted small" style="margin:0">No phone, email or address yet.</p>'}${links.portals || ''}<button class="btn2" data-act="openContact" data-id="${esc(r.id)}">More about ${esc(r.data.name)}</button></div>` : ''}</section>`;
  }).join('')).join('');
}
export function contactsHtml() {
  return `<main class="screen">
    ${st.contacts.length > 6 ? `<input id="csearch" class="input" type="search" placeholder="Find someone" aria-label="Find someone" value="${esc(st.contactSearch || '')}" autocomplete="off">` : ''}
    <div class="stack" id="clist">${contactListHtml()}</div>
    ${!canEdit() ? `<p class="small muted">${VIEW_ONLY}</p>` : `<button class="btn main" data-act="newContact">${icon('plus', 24)} Add a contact</button>`}
  </main>`;
}
export function contactHtml() {
  const r = contactById(st.contactId);
  if (!r) return `<main class="screen"><section class="card"><p>This contact isn't here any more.</p></section><button class="btn2" data-act="go" data-to="contacts">Back to contacts</button></main>`;
  const c = r.data;
  const t = today();
  const next = expand(st.events.filter((e) => e.data.contactId === r.id), t, addDays(t, 365)).filter((o) => o.status === 'planned').slice(0, 3);
  return `<main class="screen">
    ${contactCardHtml(r)}
    ${c.notes ? `<section class="card"><p class="label">Notes</p><div style="white-space:pre-wrap">${esc(c.notes)}</div></section>` : ''}
    ${next.length ? `<section class="card"><p class="label">Coming up</p>${next.map((o) => evRow(o, true)).join('')}</section>` : ''}
    ${!canEdit() ? '' : `<button class="btn2" data-act="editContact">Change</button><button class="btn2" data-act="deleteContact">Delete</button>`}
  </main>`;
}
export function contactEditHtml() {
  const c = st.cdraft;
  const kinds = contacts.CONTACT_KINDS.map((k) => `<button class="chip" data-act="cKind" data-k="${k.id}" aria-pressed="${c.kind === k.id}">${esc(k.label)}</button>`).join('');
  const inList = contacts.SPECIALTIES.includes(c.specialty);
  const own = c.ownSpecialty || (c.specialty && !inList);
  const specOpts = '<option value="">Choose one</option>' + contacts.SPECIALTIES.map((x) => `<option ${(own ? x === 'Other' : x === c.specialty) ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const field = (f, label, v, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-cf="${f}" value="${esc(v)}" autocomplete="off" ${attrs}></label>`;
  const portals = c.portals.length ? c.portals : [];
  const portalRows = portals.map((p, i) => `<div class="stack portalrow">
      <select class="input" data-cf="portals.${i}.label" aria-label="What the link is for">${[...new Set([...contacts.PORTAL_LABELS, p.label].filter(Boolean))].map((l) => `<option ${l === p.label ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <input class="input" data-cf="portals.${i}.url" value="${esc(p.url)}" placeholder="For example mychart.example.org" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="Web address">
      <button class="link" data-act="cPortalRemove" data-i="${i}">Remove this link</button></div>`).join('');
  return `<main class="screen">
    ${c.id ? '' : `<section class="card stack"><p class="label">Who is it?</p><div class="grid2">${kinds}</div></section>`}
    ${field('name', 'Name', c.name, `placeholder="${c.kind === 'doctor' ? 'For example Dr. Patel' : c.kind === 'pharmacy' ? 'For example Walgreens' : 'For example Ann Carter'}"`)}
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
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-cf="notes" rows="3">${esc(c.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="saveContact">Save</button>
    <button class="btn2" data-act="cancelContact">Cancel</button>
  </main>`;
}
// Typing into the contact form: "address.city", "portals.0.url" and so on.
export function setDraftField(path, value) {
  const keys = path.split('.');
  let o = st.cdraft;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}
export async function contactAction(act, b) {
  switch (act) {
    case 'openContact': st.contactId = b.dataset.id; st.contactBack = ['event', 'health', 'bday'].includes(st.screen) ? st.screen : 'contacts'; set({ screen: 'contact' }); return true;
    case 'contactFold': st.contactOpen = st.contactOpen === b.dataset.id ? null : b.dataset.id; render(); return true;
    case 'newContact': st.cdraft = { ...contacts.emptyContact('doctor'), id: null }; st.cReturn = 'contacts'; set({ screen: 'contactEdit', msg: '' }); return true;
    case 'editContact': {
      const r = contactById(st.contactId);
      st.cdraft = { ...contacts.emptyContact(r.data.kind), ...structuredClone(r.data), id: r.id };
      st.cReturn = 'contact'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'cKind': {
      const k = b.dataset.k;
      st.cdraft.kind = k;
      if (k !== 'doctor') { st.cdraft.specialty = ''; st.cdraft.ownSpecialty = false; }
      render(); return true;
    }
    case 'cPortalAdd': st.cdraft.portals.push({ label: contacts.PORTAL_LABELS[0], url: '' }); render(); return true;
    case 'cPortalRemove': st.cdraft.portals.splice(Number(b.dataset.i), 1); render(); return true;
    case 'cancelContact': { const back = st.cReturn; st.cdraft = null; set({ screen: back === 'edit' ? 'edit' : back === 'add' ? 'add' : back === 'contact' ? 'contact' : back === 'health' ? 'health' : 'contacts', msg: '' }); return true; }
    case 'saveContact': {
      const { id, ownSpecialty, ...draft } = st.cdraft;
      if (ownSpecialty && !draft.specialty.trim()) draft.specialty = 'Other';
      const { contact, problems } = contacts.tidy(draft);
      if (problems.length) return set({ msg: problems[0] }), true;
      const newId = await store.put('contacts', contact, id ? { id } : {});
      const i = st.contacts.findIndex((r) => r.id === newId);
      if (i >= 0) st.contacts[i] = { ...st.contacts[i], data: contact }; else st.contacts.push({ id: newId, table: 'contacts', data: contact });
      const back = st.cReturn;
      st.cdraft = null;
      toast(id ? 'Saved.' : `${contact.name} is in your contacts.`);
      if (back === 'edit' && st.draft) { pickContact(newId); return set({ screen: 'edit', msg: '' }), true; }
      // From Add → Who? → Someone new: she's picked, and Add goes on to What for?
      if (back === 'add' && st.add) { st.add.who = { id: newId, name: contact.name }; st.add.step = 2; return set({ screen: 'add', msg: '' }), true; }
      if (back === 'health') { st.htab = 'history'; return set({ screen: 'health', msg: '' }), true; }
      st.contactId = newId; st.contactBack = 'contacts';
      set({ screen: 'contact', msg: '' }); return true;
    }
    case 'deleteContact': {
      const r = contactById(st.contactId), before = r.data;
      await store.remove(r.id);
      st.contacts = st.contacts.filter((x) => x.id !== r.id);
      set({ screen: 'contacts' });
      // Her calendar items keep their titles; they just stop showing the card.
      offerUndo(`Deleted ${before.name}.`, async () => {
        await store.put('contacts', before, { id: r.id });
        st.contacts.push({ id: r.id, table: 'contacts', data: before });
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
    contacts: { tab: 'more', draw: () => withMenu('Contacts', 'phone', contactsHtml(), 'more') },
    contact: { tab: 'more', draw: () => withMenu(contactById(st.contactId)?.data.name || 'Contact', 'phone', contactHtml(), st.contactBack || 'contacts') },
    contactEdit: { tab: () => (st.cReturn === 'health' ? 'health' : st.cReturn === 'edit' || st.cReturn === 'add' ? 'add' : 'more'), draw: () => withMenu(st.cdraft?.id ? 'Change contact' : 'Add a contact', 'phone', contactEditHtml(), null) },
  },
  // Its other taps: true when one was handled.
  act: contactAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['newContact', 'editContact', 'deleteContact', 'saveContact'],
};
