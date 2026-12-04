// People (docs/PEOPLE-PLAN.md, session P1, Jen, Dec 4): the People tile's page, All people, a
// person's page, a person's form (names, Also called, Relationship to you, Kid or adult), Same person
// as…, and "Is this someone already here?". Shared word for word by the app (screens/people.js) and
// the prototype (prototype/proto.js), so the two can't drift.
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
//
// io, what these draw from (the app and the prototype each make one):
//   io.st  io.people() [{ id, data }]  io.contacts() (with each person's relationship, people.linkContacts)
//   io.bdays() (with contactId, people.linkBdays)  io.annivs()  io.families()  io.today()  io.canEdit()  io.viewOnly
//   io.goAttr(screen) → a button's attributes to open a screen    io.contactAttr(contact) → to open a contact
//   io.cardHtml(contact, opts) → the contact's card (Call, Text …; contactview.contactCardK's opts)      io.milestonesHtml(personId) → rows
// People P2 (Jen, Dec 4), everything linked to a person on their page:
//   io.giftsHtml(personId) → the Gifts card (My Collection)   io.lentHtml(personId) → the Lent to them card   io.feast(personId) → feast.personFeast for the coming Feast
import * as pcore from '../core/people.js';
import * as pfam from '../core/families.js';
import { mdy } from '../core/dates.js';
import { addressText } from '../core/contacts.js';
import { personCostText, personPaidText } from '../core/feast.js';
import { icon } from '../icons.js';

const escPv = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const personPv = (io, id) => io.people().find((p) => p.id === id) || null;
const contactOfPv = (io, p) => pcore.personContact(p, io.contacts());
export const personNamePv = (io, id) => pcore.personName(io.people(), io.contacts(), id);
// Everyone she can pick or find: people, and Person contacts with no person yet ([{ id, name, contact, also }]).
export const choicesPv = (io, skip = []) => pcore.personChoices(io.people(), io.contacts(), skip);
const bdayOfPv = (io, p) => io.bdays().find((b) => b.data.personId === p.id) || null;
const annivsOfPv = (io, id) => io.annivs().filter((a) => (a.data.people || []).includes(id));
// Kid or adult on a day, from their birthday or the choice: as on a contact (core/families.js).
const groupPv = (io, p) => { const b = bdayOfPv(io, p); return pfam.ageGroup(p.data, b?.data.date || '', io.today(), b?.data.died || ''); };

// ---------- the People tile's page ----------
export function peopleHubPv(io) {
  const cs = io.contacts(), mine = cs.filter((c) => c.data.kind === 'person').length, biz = cs.length - mine;
  const nb = io.bdays().length, na = io.annivs().length, nf = io.families().length, np = choicesPv(io).length;
  const tile = (to, ic, title, tint, small, wide = false) => `<button class="tile ${tint}" ${io.goAttr(to)}${wide ? ' style="grid-column:1/-1"' : ''}>${icon(ic, 34)}${escPv(title)}<span class="small" style="font-weight:400">${escPv(small)}</span></button>`;
  // All people first, across the whole width (Jen, Dec 4).
  return `<main class="screen">
    <div class="tiles">
      ${tile('allPeople', 'list', 'All people', 't-teal', plural(np, 'person', 'people'), true)}
      ${tile('contacts', 'phone', 'Personal contacts', 't-teal', plural(mine, 'person', 'people'))}${tile('bizContacts', 'heart', 'Business and medical contacts', 't-green', plural(biz, 'contact', 'contacts'))}
      ${tile('birthdays', 'gift', 'Birthdays and milestones', 't-yellow', [plural(nb, 'birthday', 'birthdays'), na ? plural(na, 'anniversary', 'anniversaries') : ''].filter(Boolean).join(' · '))}${tile('families', 'home', 'Family links', 't-purple', plural(nf, 'family', 'families'))}
    </div>
  </main>`;
}

// ---------- All people ----------
// The line under a name: "Daughter · In your contacts · Birthday 12/09 · 1 anniversary", or In loving memory.
function personLinePv(io, x) {
  const p = personPv(io, x.id);
  if (!p) return 'In your contacts';
  const g = groupPv(io, p), b = bdayOfPv(io, p), n = annivsOfPv(io, p.id).length;
  if (g.is === 'passed') return ['In loving memory', pfam.cleanRelation(p.data.relation)].filter(Boolean).join(' · ');
  return [pfam.cleanRelation(p.data.relation), x.contact ? 'In your contacts' : '', b ? `Birthday ${mdy(b.data.date).slice(0, 5)}` : '', n ? plural(n, 'anniversary', 'anniversaries') : ''].filter(Boolean).join(' · ');
}
const passedPv = (io, x) => { const p = personPv(io, x.id); return p ? groupPv(io, p).is === 'passed' : false; };
// The list under Find someone, redrawn on its own as she types (#pplist).
export function allRowsPv(io, search) {
  const all = choicesPv(io), q = String(search || '').trim().toLowerCase();
  const list = all.filter((x) => !q || [x.name, ...(x.also || [])].some((n) => n.toLowerCase().includes(q)));
  if (!list.length) return `<section class="card"><p class="muted" style="margin:0">${all.length ? 'No one by that name.' : 'No one here yet. Add someone, or add a birthday or an anniversary.'}</p></section>`;
  const sorted = [...list.filter((x) => !passedPv(io, x)), ...list.filter((x) => passedPv(io, x))];
  const row = (x) => {
    const p = personPv(io, x.id), open = p ? `data-act="personOpen" data-id="${escPv(x.id)}"` : io.contactAttr(io.contacts().find((c) => c.id === x.id));
    return `<button class="evrow" ${open}><span class="what">${x.contact ? icon('phone', 18) + ' ' : ''}${escPv(x.name)}<div class="muted small" style="font-weight:400">${escPv(personLinePv(io, x))}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  };
  return `<section class="card">${sorted.map(row).join('')}</section>`;
}
export function allPeoplePv(io) {
  const n = choicesPv(io).length;
  return `<main class="screen">
    ${n ? `<input id="ppSearch" class="input" type="search" placeholder="Find someone" aria-label="Find someone" value="${escPv(io.st.ppSearch || '')}" autocomplete="off">` : ''}
    <div id="pplist">${allRowsPv(io, io.st.ppSearch)}</div>
    ${io.canEdit() ? `<button class="btn main" data-act="personNew">${icon('plus', 24)} Add a person</button>` : `<p class="small muted">${escPv(io.viewOnly)}</p>`}
  </main>`;
}

// ---------- a person's page ----------
export const personTitlePv = (io) => personNamePv(io, io.st.personId) || 'Person';
export function personPagePv(io) {
  const p = personPv(io, io.st.personId);
  if (!p) return `<main class="screen"><section class="card"><p>This person isn't here any more.</p></section><button class="btn2" ${io.goAttr('allPeople')}>Back</button></main>`;
  const c = contactOfPv(io, p), name = personNamePv(io, p.id), g = groupPv(io, p), b = bdayOfPv(io, p), rows = io.milestonesHtml(p.id);
  const line = pfam.personLine(p.data, g), also = p.data.also || [];
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escPv(line)}</strong></p>
      ${also.length ? `<p class="muted" style="margin:0">Also called ${escPv(also.join(', '))}</p>` : ''}</section>
    ${c ? contactCardPv(io, c) : io.canEdit() ? `<button class="btn2" data-act="personPhone">${icon('plus', 22)} Add a phone number</button>` : ''}
    <section class="card stack"><p class="label" style="margin:0">Their milestones</p>
      ${rows ? `<div>${rows}</div>` : '<p class="muted" style="margin:0">No birthday or anniversary yet.</p>'}
      ${io.canEdit() ? `${b ? '' : `<button class="btn2" data-act="personBday">${icon('plus', 22)} Add their birthday</button>`}<button class="btn2" data-act="personAnniv">${icon('plus', 22)} Add an anniversary</button>` : ''}</section>
    ${g.is === 'passed' ? '' : io.giftsHtml(p.id) + io.lentHtml(p.id)}
    ${familyCardPv(io, p)}
    ${g.is === 'passed' ? '' : feastCardPv(io, p)}
    ${io.canEdit() ? `<div class="row"><button class="btn2" data-act="personChange">Update</button><button class="btn2" data-act="personDelete">Delete</button></div>
    <button class="btn2" data-act="personMerge">Same person as…</button>` : ''}
  </main>`;
}
// Their contact, as a card like the others (Jen, Dec 4): a tap opens it, to call, text or update it.
function contactCardPv(io, c) {
  const d = c.data, addr = addressText(d.address);
  const title = d.phone || d.email || addr || 'In your contacts', more = [d.phone ? d.email : '', d.phone || d.email ? addr : ''].filter(Boolean);
  return `<section class="card stack"><p class="label" style="margin:0">Contact</p>
    <button class="icard" ${io.contactAttr(c)}><div class="body"><div class="title">${escPv(title)}</div>${more.map((x) => `<div class="muted">${escPv(x)}</div>`).join('')}</div><span class="chev">${icon('chevron')}</span></button></section>`;
}

// ---------- everything linked to them (People P2, Jen, Dec 4) ----------
// The family they're in, a tap to it; or a chip for each family to put them in, and + Make a family.
function familyCardPv(io, p) {
  const f = pfam.familyOf(io.families(), p.id), fams = pfam.familiesAZ(io.families());
  if (!f && !io.canEdit()) return '';
  return `<section class="card stack"><p class="label" style="margin:0">Family</p>
    ${f ? `<button class="icard" data-act="famOpen" data-id="${escPv(f.id)}">${icon('home', 28)}<div class="body"><div class="title">${escPv(f.data.name)}</div><div class="muted">${escPv(pfam.countsText(pfam.familyCounts(f, io.people(), io.bdays(), io.today())))}</div></div><span class="chev">${icon('chevron')}</span></button>`
      : `${fams.length ? `<span class="muted small">Put them in a family:</span><div class="chips">${fams.map((x) => `<button class="chip" data-act="personFam" data-id="${escPv(x.id)}">${escPv(x.data.name)}</button>`).join('')}</div>` : ''}
      <button class="btn2" data-act="personFamNew">${icon('plus', 22)} Make a family</button>`}</section>`;
}
// The coming Feast: Going (a tap to Friends going) or + Add them to Friends going, their shared
// costs and what they paid for her (a tap to Shared costs).
function feastCardPv(io, p) {
  const x = io.feast(p.id);
  if (!x) return '';
  const row = (act, what, sub) => `<button class="evrow" data-act="${act}"><span class="what">${escPv(what)}<div class="muted small" style="font-weight:400">${escPv(sub)}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  const going = x.friend ? row('personFeastFriends', 'Going', x.friend.data.site || 'Same site as you')
    : io.canEdit() ? `<button class="btn2" data-act="personFeastAdd">${icon('plus', 22)} Add them to Friends going</button>` : '<p class="muted" style="margin:0">Not on Friends going.</p>';
  return `<section class="card stack"><p class="label" style="margin:0">The Feast ${x.year}</p>
    ${going}
    ${x.costs.length || x.paid.length ? `<div>${x.costs.map((c) => row('personFeastShared', c.what, personCostText(c))).join('')}${x.paid.map((g) => row('personFeastShared', personPaidText(g), 'Paid for you')).join('')}</div>` : ''}</section>`;
}

// ---------- "Is this someone already here?" ----------
// Under a new name as she types: a chip for each close match (act: what a tap does).
export function dupPv(matches, act) {
  if (!matches.length) return '';
  return `<span class="muted small">Is this someone already here?</span><div class="chips">${matches.slice(0, 4).map((x) => `<button class="chip" data-act="${escPv(act)}" data-id="${escPv(x.id)}">${x.contact ? icon('phone', 18) + ' ' : ''}${escPv(x.name)}</button>`).join('')}</div>`;
}

// ---------- a person's form ----------
// st.pdraft: { id (null for new), first, middle, last, also (text), relation, ownRelation, kidAdult }
export const personFormTitlePv = (io) => (io.st.pdraft?.id ? 'Change' : 'Add a person');
export const personDupPv = (io) => (io.st.pdraft?.id ? '' : dupPv(pcore.likelyPeople(choicesPv(io), pcore.joinName(io.st.pdraft?.first, io.st.pdraft?.middle, io.st.pdraft?.last)), 'personDup'));
// Relationship to you and Kid or adult (Jen, Dec 4; as on the contact form).
export function relationPv(io, d, p) {
  const inList = pfam.RELATIONS.includes(d.relation), own = d.ownRelation || (d.relation && !inList);
  const opts = `<option value="">None</option>${pfam.RELATIONS.map((x) => `<option ${!own && x === d.relation ? 'selected' : ''}>${escPv(x)}</option>`).join('')}<option value="+" ${own ? 'selected' : ''}>In your own words</option>`;
  const g = p ? groupPv(io, p) : { from: '' }, chip = (v, l) => `<button class="chip" data-act="pKidAdult" data-v="${v}" aria-pressed="${d.kidAdult === v}">${l}</button>`;
  return `<section class="card stack">
      <label class="stack"><span class="label">Relationship to you (optional)</span><select class="input" data-pf="relationPick">${opts}</select></label>
      ${own ? `<label class="stack"><span class="label">In your own words</span><input class="input" data-pf="relation" value="${escPv(d.relation)}" placeholder="For example Goddaughter" maxlength="40" autocomplete="off"></label>` : ''}
      <span class="label">Kid or adult?</span>
      ${g.from === 'passed' ? `<p style="margin:0">In loving memory${g.age != null ? `. Lived to ${g.age}` : ''}, from Birthdays.</p>`
        : g.from === 'birthday' ? `<p style="margin:0">${escPv(pfam.ageGroupText(g))}, from their birthday.</p>`
        : `<div class="chips">${chip('kid', 'Kid')}${chip('adult', 'Adult')}</div><span class="muted small">A birthday in Birthdays works it out instead: under ${pfam.KID_AGE} is a kid.</span>`}
    </section>`;
}
export function personFormPv(io) {
  const d = io.st.pdraft;
  if (!d) return '<main class="screen"></main>';
  const p = d.id ? personPv(io, d.id) : null;
  const field = (f, label, v, attrs) => `<label class="stack"><span class="label">${label}</span><input class="input" data-pf="${f}" value="${escPv(v)}" autocomplete="off" ${attrs}></label>`;
  return `<main class="screen">
    ${field('first', 'First name, or what you call them', d.first, 'maxlength="60" placeholder="For example Robert, or Aunt Ruth"')}
    ${field('middle', 'Middle name (optional)', d.middle || '', 'maxlength="60"')}
    ${field('last', 'Last name (optional)', d.last, 'maxlength="60" placeholder="For example Smith"')}
    <div id="ppDup" class="stack">${personDupPv(io)}</div>
    <label class="stack"><span class="label">Also called (optional)</span><input class="input" data-pf="also" value="${escPv(d.also)}" autocomplete="off" placeholder="For example Bobby, Bob">
      <span class="muted small">Other names you call them, with commas. Find someone finds them by these too.</span></label>
    ${relationPv(io, d, p)}
    ${io.st.pmsg ? `<p class="bad">${escPv(io.st.pmsg)}</p>` : ''}
    <button class="btn main" data-act="personSave">Save</button>
    <button class="btn2" data-act="personCancel">Cancel</button>
  </main>`;
}
// The form's fields for someone (or blank).
export function personDraftPv(p, back) {
  const d = p?.data || {}, rel = pfam.cleanRelation(d.relation);
  return { id: p?.id || null, first: d.first ?? d.name ?? '', middle: d.middle || '', last: d.last || '', also: pcore.alsoText(d.also), relation: rel, ownRelation: !!rel && !pfam.RELATIONS.includes(rel), kidAdult: d.kidAdult || '', back };
}
// Typing or picking on the form. True when it was one.
export function personFieldPv(io, f, v) {
  const d = io.st.pdraft;
  if (!d || !f) return false;
  if (f === 'relationPick') { d.ownRelation = v === '+'; d.relation = v === '+' ? '' : v; return true; }
  d[f] = v;
  return true;
}

// ---------- Same person as… ----------
// st.merge: { id: whose page she started on, other: the one picked, keepBday }; plan from people.planMerge.
export function mergePv(io, plan) {
  const m = io.st.merge, name = personNamePv(io, m.id);
  const others = choicesPv(io, [m.id]).filter((x) => personPv(io, x.id));
  const close = pcore.likelyPeople(others, name).filter((x) => x.id !== m.other);
  const pick = m.other ? others.find((x) => x.id === m.other) : null;
  let summary = '';
  if (pick && plan) {
    if (plan.error) summary = `<p class="bad">${escPv(plan.error)}</p>`;
    else {
      const keepName = personNamePv(io, plan.keep), goneName = personNamePv(io, plan.gone);
      const both = io.bdays().filter((b) => [plan.keep, plan.gone].includes(b.data.personId));
      summary = `<section class="card stack"><p style="margin:0"><strong>${escPv(keepName)}</strong> stays. ${escPv(goneName)} goes into Also called, and their birthday and anniversaries move to ${escPv(keepName)}.</p>
        ${both.length > 1 ? `<span class="label">Both have a birthday. Which one is right?</span><div class="chips">${both.map((b) => `<button class="chip" data-act="mergeBday" data-id="${escPv(b.id)}" aria-pressed="${m.keepBday === b.id}">${escPv(mdy(b.data.date))}</button>`).join('')}</div>` : ''}</section>
        ${plan.needBday ? '' : '<button class="btn main" data-act="mergeSave">Make them one person</button>'}`;
    }
  }
  return `<main class="screen">
    <p style="margin:0">Is ${escPv(name)} someone who's here twice? Pick the other one, and the two become one person.</p>
    ${close.length ? dupPv(close, 'mergePick') : ''}
    <select id="mergeOther" class="input" aria-label="The other one"><option value="">${pick ? escPv(pick.name) : 'Pick someone…'}</option>${others.filter((x) => x.id !== m.other).map((x) => `<option value="${escPv(x.id)}">${escPv(x.name)}</option>`).join('')}</select>
    ${summary}
    <button class="btn2" data-act="mergeCancel">Cancel</button>
  </main>`;
}
export const mergeDonePv = (io, plan) => `${personNamePv(io, plan.keep)} is one person now.`;
export const personDeletedPv = (name) => `Deleted ${name}, with their birthday.`;
export const personFamPv = (name, fam) => `${name} is in ${fam}.`;
export const personFeastAddedPv = (name, year) => `Added ${name} to Friends going for the Feast ${year}.`;
export const personSavedPv = (name, isNew) => (isNew ? `${name} is in People.` : 'Saved.');
