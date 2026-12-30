// People (docs/PEOPLE-PLAN.md, session P1, Jen, Dec 4): the People tile on More, its five lists,
// a person's page and form, Same person as…, and Delete. What they draw is screens/peopleview.js,
// shared with the prototype; the records are core/people.js. Part of the screens (app.js is the router).
import * as store from '../core/store.js';
import * as ppl from '../core/people.js';
import * as pv from './peopleview.js';
import * as cv from './contactview.js';
import { VIEW_ONLY, canEdit, esc, offerUndo, render, set, st, toast, today, withMenu } from './ui.js';
import { bdaysLinked, milestonesForPerson, newAnniv, newBday, personR, putBday, putContact, putPerson, relinkPeople } from './records.js';
import { contactIo } from './contacts.js';
import { remindersChanged } from './settings.js';
import { giftsHtml, lentHtml } from './collection.js';
import { setFamilyK } from './contactview.js';
import * as fam from '../core/families.js';
import * as fc from '../core/feast.js';

// The records a person is linked to beyond birthdays and anniversaries (People P2), each table's list in st.
const OTHER = { families: 'families', collection_tags: 'cTags', collection_buckets: 'cBuckets', feast_friends: 'feastFriends', feast_trips: 'feastTrips', feast_shared: 'feastShared', feast_backs: 'feastBacks', feast_gifts: 'feastGifts' };
const linked = () => ({ families: st.families || [], tags: st.cTags || [], buckets: st.cBuckets || [], friends: st.feastFriends || [], trips: st.feastTrips || [], shared: st.feastShared || [], backs: st.feastBacks || [], fgifts: st.feastGifts || [] });
// Writes [{ table, id, data }] (and removes [{ table, id }]); returns an undo that puts back what was there.
async function applyOther(puts = [], removes = []) {
  const before = [...puts, ...removes].map((x) => ({ table: x.table, id: x.id, was: (st[OTHER[x.table]] || []).find((r) => r.id === x.id) || null }));
  for (const x of puts) { await store.put(x.table, x.data, { id: x.id }); st[OTHER[x.table]] = [...(st[OTHER[x.table]] || []).filter((r) => r.id !== x.id), { id: x.id, table: x.table, data: x.data }]; }
  for (const x of removes) { await store.remove(x.id); st[OTHER[x.table]] = (st[OTHER[x.table]] || []).filter((r) => r.id !== x.id); }
  return async () => {
    for (const b of before) {
      if (b.was) { await store.put(b.table, b.was.data, { id: b.id }); st[OTHER[b.table]] = [...(st[OTHER[b.table]] || []).filter((r) => r.id !== b.id), b.was]; }
      else { await store.remove(b.id); st[OTHER[b.table]] = (st[OTHER[b.table]] || []).filter((r) => r.id !== b.id); }
    }
  };
}
// The coming Feast, for a person's page.
const feastOf = (pid) => { const p = personR(pid), y = fc.feastYearNow(today()); return fc.personFeast({ friends: st.feastFriends || [], shared: st.feastShared || [], backs: st.feastBacks || [], gifts: st.feastGifts || [] }, [pid, p?.data.contactId].filter(Boolean), y); };

// What the shared People screens draw from.
export const peopleIo = {
  get st() { return st; },
  people: () => st.people || [],
  contacts: () => st.contacts || [], // each Person with their name from their person (records.js)
  bdays: () => bdaysLinked(),
  annivs: () => st.annivs || [],
  families: () => st.families || [],
  today: () => today(),
  canEdit: () => canEdit(),
  get viewOnly() { return VIEW_ONLY; },
  goAttr: (to) => `data-act="go" data-to="${esc(to)}"`,
  contactAttr: (c) => `data-act="openContact" data-id="${esc(c?.id || '')}"`,
  cardHtml: (c, opts) => cv.contactCardK(contactIo, c, opts),
  milestonesHtml: (pid) => milestonesForPerson(pid),
  giftsHtml: (pid) => giftsHtml(pid, 'person'),
  lentHtml: (pid) => lentHtml(pid, 'person'),
  feast: (pid) => feastOf(pid),
};

// Typing on People: Find someone, and the person's form. True when it was one.
export function peopleTyped(e) {
  const t = e.target;
  if (t.id === 'ppSearch') { st.ppSearch = t.value; const el = document.getElementById('pplist'); if (el) el.innerHTML = pv.allRowsPv(peopleIo, t.value); return true; }
  if (t.dataset.pf && st.pdraft && t.tagName !== 'SELECT') {
    pv.personFieldPv(peopleIo, t.dataset.pf, t.value);
    if (t.dataset.pf === 'first' || t.dataset.pf === 'middle' || t.dataset.pf === 'last') { const el = document.getElementById('ppDup'); if (el) el.innerHTML = pv.personDupPv(peopleIo); }
    return true;
  }
  return false;
}
// Picking on People: Relationship to you, and the other one on Same person as…
export function peoplePicked(e) {
  const t = e.target;
  if (t.dataset.pf === 'relationPick' && st.pdraft) { pv.personFieldPv(peopleIo, 'relationPick', t.value); render(); return true; }
  if (t.id === 'mergeOther' && st.merge && t.value) { Object.assign(st.merge, { other: t.value, keepBday: '' }); render(); return true; }
  return false;
}
const mergePlan = () => (st.merge?.other ? ppl.planMerge({ people: st.people, contacts: st.contacts, bdays: st.bdays, annivs: st.annivs, ...linked() }, st.merge.id, st.merge.other, st.merge.keepBday) : null);
const openPerson = (id, back) => { st.personId = id; if (back) st.personBack = back; set({ screen: 'person', msg: '' }); };

async function peopleAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'personOpen': openPerson(d.id, st.screen === 'person' ? st.personBack : st.screen === 'allPeople' ? 'allPeople' : st.screen); return true;
    case 'personNew': st.pdraft = pv.personDraftPv(null, 'allPeople'); st.pmsg = ''; set({ screen: 'personEdit' }); return true;
    case 'personChange': st.pdraft = store.startFrom(pv.personDraftPv(personR(st.personId), 'person'), st.personId); st.pmsg = ''; set({ screen: 'personEdit' }); return true;
    case 'pKidAdult': { const x = st.pdraft; x.kidAdult = x.kidAdult === d.v ? '' : d.v; render(); return true; }
    case 'personCancel': { const back = st.pdraft?.back || 'allPeople'; st.pdraft = null; set({ screen: back }); return true; }
    // "Is this someone already here?": their page, and nothing new is made.
    case 'personDup': st.pdraft = null; openPerson(d.id, 'allPeople'); return true;
    case 'cDup': { st.cdraft = null; if (personR(d.id)) openPerson(d.id, 'contacts'); else { st.contactId = d.id; set({ screen: 'contact' }); } return true; }
    case 'personSave': {
      const x = st.pdraft, { person, error } = ppl.cleanPerson(x);
      if (error) { st.pmsg = error; render(); return true; }
      const was = x.id ? personR(x.id) : null, id = x.id || store.newRecordId();
      // Their name is kept here only, so their contact and their birthday show it too (Jen, Dec 4).
      await putPerson(id, { ...(was?.data || {}), ...person, contactId: was?.data.contactId || null }, x);
      st.pdraft = null; st.pmsg = '';
      toast(pv.personSavedPv(ppl.pName(person), !x.id));
      openPerson(id, x.id ? undefined : 'allPeople');
      return true;
    }
    // + Add a phone number: the contact form for them; Save makes them a Person contact, the same person.
    case 'personPhone': {
      const p = personR(st.personId); if (!p) return true;
      st.cdraft = { ...cv.newDraftK(contactIo, 'person'), first: p.data.first || '', middle: p.data.middle || '', last: p.data.last || '', also: ppl.alsoText(p.data.also), relation: p.data.relation || '', kidAdult: p.data.kidAdult || '', forPerson: p.id };
      st.cReturn = 'person'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'personBday': { const p = personR(st.personId); st.bday = { ...newBday('person'), first: p.data.first ?? p.data.name ?? '', middle: p.data.middle || '', last: p.data.last || '', pick: p.id }; set({ screen: 'bdayEdit', msg: '' }); return true; }
    case 'personAnniv': st.anniv = { ...newAnniv('person'), people: [st.personId] }; set({ screen: 'annivEdit' }); return true;
    case 'personDelete': {
      const p = personR(st.personId); if (!p) return true;
      // Delete is there for everyone (Jen, Dec 4): someone in her contacts leaves her contacts too.
      const contact = p.data.contactId ? (st.contacts || []).find((c) => c.id === p.data.contactId) : null;
      if (contact) { await store.remove(contact.id); st.contacts = st.contacts.filter((x) => x.id !== contact.id); }
      const name = ppl.personName(st.people, st.contacts, p.id), plan = ppl.planDeletePerson({ bdays: st.bdays, annivs: st.annivs, ...linked() }, p.id, name);
      const gone = { bdays: st.bdays.filter((r) => plan.removeBdays.includes(r.id)), annivs: st.annivs.filter((r) => plan.removeAnnivs.includes(r.id) || plan.putAnnivs.some((x) => x.id === r.id)) };
      for (const id of [...plan.removeBdays, ...plan.removeAnnivs, p.id]) await store.remove(id);
      for (const a of plan.putAnnivs) await store.put('anniversaries', a.data, { id: a.id });
      st.bdays = st.bdays.filter((r) => !plan.removeBdays.includes(r.id));
      st.annivs = st.annivs.filter((r) => !plan.removeAnnivs.includes(r.id)).map((r) => plan.putAnnivs.find((x) => x.id === r.id) ? { ...r, data: plan.putAnnivs.find((x) => x.id === r.id).data } : r);
      st.people = st.people.filter((r) => r.id !== p.id);
      const otherBack = await applyOther(plan.puts);
      remindersChanged(); set({ screen: 'allPeople' });
      offerUndo(pv.personDeletedPv(name), async () => {
        await putPerson(p.id, p.data);
        if (contact) await putContact(contact.data, contact.id);
        await otherBack();
        for (const r of gone.bdays) await putBday(r.data, r.id);
        for (const r of gone.annivs) { await store.put('anniversaries', r.data, { id: r.id }); st.annivs = [...st.annivs.filter((y) => y.id !== r.id), r]; }
        remindersChanged();
      });
      return true;
    }
    // Everything linked to them (People P2, Jen, Dec 4): a family, the Feast.
    case 'personFam': {
      const f = (st.families || []).find((x) => x.id === d.id); if (!f || !personR(st.personId)) return true;
      await setFamilyK(contactIo, st.personId, f.id);
      toast(pv.personFamPv(ppl.personName(st.people, st.contacts, st.personId), f.data.name)); render(); return true;
    }
    case 'personFamNew': {
      const pid = st.personId;
      st.famDraft = { id: null, name: '', members: fam.tickSameLast([], pid, st.people, st.families, null), note: '', newOne: null, back: 'person' }; st.famMsg = '';
      set({ screen: 'familyEdit' }); return true;
    }
    case 'personFeastFriends': st.feastYear = feastOf(st.personId).year; st.fFriend = null; st.fMsg = ''; st.fFamMsg = ''; set({ screen: 'feastFriends' }); return true;
    case 'personFeastShared': st.feastYear = feastOf(st.personId).year; st.fShared = null; st.fBack = null; st.fGift = null; st.fMsg = ''; set({ screen: 'feastShared' }); return true;
    case 'personFeastAdd': {
      const pid = st.personId, name = ppl.personName(st.people, st.contacts, pid), year = feastOf(pid).year;
      if (!name) return true;
      const data = { year, personId: pid, name, site: '', note: '' }, id = await store.put('feast_friends', data);
      st.feastFriends = [...(st.feastFriends || []), { id, table: 'feast_friends', data }];
      render();
      offerUndo(pv.personFeastAddedPv(name, year), async () => { await store.remove(id); st.feastFriends = (st.feastFriends || []).filter((r) => r.id !== id); });
      return true;
    }
    // Same person as… (Jen, Dec 4)
    case 'personMerge': st.merge = { id: st.personId, other: '', keepBday: '' }; set({ screen: 'personMerge' }); return true;
    case 'mergePick': Object.assign(st.merge, { other: d.id, keepBday: '' }); render(); return true;
    case 'mergeBday': st.merge.keepBday = d.id; render(); return true;
    case 'mergeCancel': st.merge = null; set({ screen: 'person' }); return true;
    case 'mergeSave': {
      const plan = mergePlan(); if (!plan || plan.error || plan.needBday) return true;
      const before = { people: [...st.people], bdays: [...st.bdays], annivs: [...st.annivs] };
      const touched = [plan.keep, plan.gone, ...plan.removeBdays, ...plan.putBdays.map((r) => r.id), ...plan.putAnnivs.map((r) => r.id)];
      await putPerson(plan.person.id, plan.person.data);
      for (const r of plan.putBdays) await putBday(r.data, r.id);
      for (const r of plan.putAnnivs) await store.put('anniversaries', r.data, { id: r.id });
      for (const id of [...plan.removeBdays, ...plan.removePeople]) await store.remove(id);
      st.people = st.people.filter((r) => !plan.removePeople.includes(r.id));
      st.bdays = st.bdays.filter((r) => !plan.removeBdays.includes(r.id));
      relinkPeople();
      st.annivs = st.annivs.map((r) => plan.putAnnivs.find((x) => x.id === r.id) ? { ...r, data: plan.putAnnivs.find((x) => x.id === r.id).data } : r);
      const otherBack = await applyOther(plan.puts, plan.removes);
      const text = pv.mergeDonePv(peopleIo, plan);
      st.merge = null; remindersChanged(); openPerson(plan.keep);
      offerUndo(text, async () => {
        await otherBack();
        Object.assign(st, { people: before.people, bdays: before.bdays, annivs: before.annivs });
        for (const id of touched) {
          const p = before.people.find((r) => r.id === id), b = before.bdays.find((r) => r.id === id), a = before.annivs.find((r) => r.id === id);
          if (p) await putPerson(id, p.data); else if (b) await putBday(b.data, id); else if (a) await store.put('anniversaries', a.data, { id });
        }
        remindersChanged();
      });
      return true;
    }
  }
  return false;
}

export const section = {
  screens: {
    people: { tab: 'more', draw: () => withMenu('People', 'phone', pv.peopleHubPv(peopleIo), 'more') },
    allPeople: { tab: 'more', draw: () => withMenu('All people', 'list', pv.allPeoplePv(peopleIo), 'people') },
    person: { tab: 'more', draw: () => withMenu(pv.personTitlePv(peopleIo), 'phone', pv.personPagePv(peopleIo), st.personBack || 'allPeople') },
    personEdit: { tab: 'more', draw: () => withMenu(pv.personFormTitlePv(peopleIo), 'phone', pv.personFormPv(peopleIo), null) },
    personMerge: { tab: 'more', draw: () => withMenu('Same person as…', 'phone', pv.mergePv(peopleIo, mergePlan()), 'person') },
  },
  act: peopleAction,
  edits: ['personNew', 'personChange', 'personSave', 'personPhone', 'personBday', 'personAnniv', 'personDelete', 'personMerge', 'mergeSave', 'personFam', 'personFamNew', 'personFeastAdd'],
};
