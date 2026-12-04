// People (docs/PEOPLE-PLAN.md, session P1, Jen, Dec 4): the People tile on More, its five lists,
// a person's page and form, Same person as…, and Delete. What they draw is screens/peopleview.js,
// shared with the prototype; the records are core/people.js. Part of the screens (app.js is the router).
import * as store from '../core/store.js';
import * as ppl from '../core/people.js';
import * as pv from './peopleview.js';
import * as cv from './contactview.js';
import { VIEW_ONLY, canEdit, esc, offerUndo, render, set, st, toast, today, withMenu } from './ui.js';
import { bdaysLinked, milestonesForPerson, newAnniv, newBday, personR, putBday, putPerson, relinkPeople } from './records.js';
import { contactIo } from './contacts.js';
import { remindersChanged } from './settings.js';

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
};

// Typing on People: Find someone, and the person's form. True when it was one.
export function peopleTyped(e) {
  const t = e.target;
  if (t.id === 'ppSearch') { st.ppSearch = t.value; const el = document.getElementById('pplist'); if (el) el.innerHTML = pv.allRowsPv(peopleIo, t.value); return true; }
  if (t.dataset.pf && st.pdraft && t.tagName !== 'SELECT') {
    pv.personFieldPv(peopleIo, t.dataset.pf, t.value);
    if (t.dataset.pf === 'first' || t.dataset.pf === 'last') { const el = document.getElementById('ppDup'); if (el) el.innerHTML = pv.personDupPv(peopleIo); }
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
const mergePlan = () => (st.merge?.other ? ppl.planMerge({ people: st.people, contacts: st.contacts, bdays: st.bdays, annivs: st.annivs }, st.merge.id, st.merge.other, st.merge.keepBday) : null);
const openPerson = (id, back) => { st.personId = id; if (back) st.personBack = back; set({ screen: 'person', msg: '' }); };

async function peopleAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'personOpen': openPerson(d.id, st.screen === 'person' ? st.personBack : st.screen === 'allPeople' ? 'allPeople' : st.screen); return true;
    case 'personNew': st.pdraft = pv.personDraftPv(null, 'allPeople'); st.pmsg = ''; set({ screen: 'personEdit' }); return true;
    case 'personChange': st.pdraft = pv.personDraftPv(personR(st.personId), 'person'); st.pmsg = ''; set({ screen: 'personEdit' }); return true;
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
      await putPerson(id, { ...(was?.data || {}), ...person, contactId: was?.data.contactId || null });
      st.pdraft = null; st.pmsg = '';
      toast(pv.personSavedPv(ppl.pName(person), !x.id));
      openPerson(id, x.id ? undefined : 'allPeople');
      return true;
    }
    // + Add a phone number: the contact form for them; Save makes them a Person contact, the same person.
    case 'personPhone': {
      const p = personR(st.personId); if (!p) return true;
      st.cdraft = { ...cv.newDraftK(contactIo, 'person'), first: p.data.first || '', last: p.data.last || '', also: ppl.alsoText(p.data.also), relation: p.data.relation || '', kidAdult: p.data.kidAdult || '', forPerson: p.id };
      st.cReturn = 'person'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'personBday': { const p = personR(st.personId); st.bday = { ...newBday('person'), name: ppl.personName(st.people, st.contacts, p.id), pick: p.id }; set({ screen: 'bdayEdit', msg: '' }); return true; }
    case 'personAnniv': st.anniv = { ...newAnniv('person'), people: [st.personId] }; set({ screen: 'annivEdit' }); return true;
    case 'personDelete': {
      const p = personR(st.personId); if (!p || p.data.contactId && (st.contacts || []).some((c) => c.id === p.data.contactId)) return true;
      const plan = ppl.planDeletePerson({ bdays: st.bdays, annivs: st.annivs }, p.id), name = ppl.personName(st.people, st.contacts, p.id);
      const gone = { bdays: st.bdays.filter((r) => plan.removeBdays.includes(r.id)), annivs: st.annivs.filter((r) => plan.removeAnnivs.includes(r.id) || plan.putAnnivs.some((x) => x.id === r.id)) };
      for (const id of [...plan.removeBdays, ...plan.removeAnnivs, p.id]) await store.remove(id);
      for (const a of plan.putAnnivs) await store.put('anniversaries', a.data, { id: a.id });
      st.bdays = st.bdays.filter((r) => !plan.removeBdays.includes(r.id));
      st.annivs = st.annivs.filter((r) => !plan.removeAnnivs.includes(r.id)).map((r) => plan.putAnnivs.find((x) => x.id === r.id) ? { ...r, data: plan.putAnnivs.find((x) => x.id === r.id).data } : r);
      st.people = st.people.filter((r) => r.id !== p.id);
      remindersChanged(); set({ screen: 'allPeople' });
      offerUndo(pv.personDeletedPv(name), async () => {
        await putPerson(p.id, p.data);
        for (const r of gone.bdays) await putBday(r.data, r.id);
        for (const r of gone.annivs) { await store.put('anniversaries', r.data, { id: r.id }); st.annivs = [...st.annivs.filter((y) => y.id !== r.id), r]; }
        remindersChanged();
      });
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
      const text = pv.mergeDonePv(peopleIo, plan);
      st.merge = null; remindersChanged(); openPerson(plan.keep);
      offerUndo(text, async () => {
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
  edits: ['personNew', 'personChange', 'personSave', 'personPhone', 'personBday', 'personAnniv', 'personDelete', 'personMerge', 'mergeSave'],
};
