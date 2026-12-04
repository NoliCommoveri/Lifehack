// Birthdays, expenses on calendar items, desserts (Bible study is screens/study.js).
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import * as desserts from '../core/desserts.js';
import * as birthdays from '../core/birthdays.js';
import * as famc from '../core/families.js';
import { icon } from '../icons.js';
import * as expenses from '../core/expenses.js';
import * as tithes from '../core/tithes.js';
import { daysBetween, addDays } from '../core/dates.js';
import * as photos from '../core/photos.js';
import { canEdit, dayInText, dayLabel, esc, offerUndo, render, set, shortDay, st, toast, today } from './ui.js';
import { addFile, fileBtn, openFile } from './files.js';
import { usd2 } from './money.js';
import { holyName } from './tithes.js';
import { evById, mdyShort } from './calendar.js';
import { dessertLinks, recipeById } from './food.js';
import { remindersChanged } from './settings.js';
import { contactName } from './health.js';
import { withMenu } from './ui.js';
import * as contactsCore from '../core/contacts.js';
import { giftsHtml } from './collection.js';
import { annivDupB, bdayChangeB, bdayWhoB, saveMoreB, bdayDeleteB, bdayDeletedB, bdayFormTitleB, bdaySaveB, bdayTitleB, msHintB, msRowsB, annivFormB, annivLineB, annivSavedB, annivTopB, annivWhoB, bdayDiedB, bdayPreviewB, bdaySavedB, bdayTopB, msForB, msForPersonB, msListB, rememberCardB } from './bdayview.js';
import * as anv from '../core/anniversaries.js';
import * as ppl from '../core/people.js';
import { addMove, removeMove, restoreMove, allEnvelopes, paidWithHtml, envAmount } from './cash.js';
import { spendFrom } from '../core/cash.js';
import { carNameOf } from './car.js';
// ---------- Phase 6: records and extras ----------
// Birthdays, Bible study, medical history (doctors, past surgeries, visits), lab results,
// expenses on calendar items with receipt photos, Money → Spending by event, and desserts.
export async function loadRecords() {
  st.bdays = await store.all('birthdays');
  st.annivs = await store.all('anniversaries');
  st.people = await store.all('people');
  relinkPeople();
  st.expenses = await store.all('expenses');
  const dl = (await store.get(DESSERTS_ID))?.data;
  st.dessertList = dl?.names || null;
  st.dessertLinks = dl?.links || {};
  st.dessertFor = dl?.forWho || '';
  st.deliveries = await store.all('dessert_deliveries');
}
const DESSERTS_ID = 'desserts-list';
export const newBday = (back) => ({ id: null, name: '', date: '', remind: { ...birthdays.DEFAULT_REMIND }, pick: null, ownPid: null, newContact: false, phone: '', died: '', diedOpen: false, rememberRemind: { ...birthdays.REMEMBER_REMIND }, back });
export const dessertNames = () => st.dessertList || desserts.DEFAULT_DESSERTS;
// A dessert delivery, saved (Log a dessert, or Add → Dessert delivered).
export async function saveDelivery(delivery) {
  const id = await store.put('dessert_deliveries', delivery, { date: delivery.date });
  st.deliveries.push({ id, table: 'dessert_deliveries', date: delivery.date, data: delivery });
}
// ---- People (core/people.js, Jen, Dec 3) ----
// Birthdays, each with the contact it is worked out through its person (Families, the Feast, Contacts read these).
export const bdaysLinked = () => ppl.linkBdays(st.bdays || [], st.people || []);
const personNameR = (id) => ppl.personName(st.people || [], st.contacts || [], id);
export const personR = (id) => (st.people || []).find((p) => p.id === id) || null;
const contactOfR = (pid) => ppl.personContact(personR(pid), st.contacts || []);
// A name is kept in one place, on the person (Jen, Dec 4). On screen, a Person contact, a birthday
// and a person carry the name worked out from it; run after people change (and after a load).
// A record put in its list where it was (or at the end, when it's new).
const upsertR = (list, r) => ((list || []).some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [...(list || []), r]);
export function relinkPeople() {
  st.people = ppl.linkPeople(st.people || []);
  if (st.contacts) st.contacts = ppl.linkContacts(st.contacts, st.people);
  if (st.bdays) st.bdays = ppl.linkBdays(st.bdays, st.people);
}
// Every save of a person, a contact or a birthday comes through these, so what's written never has
// a name its person has.
export async function putPerson(id, data) {
  await store.put('people', ppl.personStored(data), { id });
  st.people = upsertR(st.people, { id, table: 'people', data });
  relinkPeople();
}
export async function putContact(data, id = null) {
  const p = data.kind === 'person' && id ? ppl.personOfContact(st.people, id) : null;
  id = await store.put('contacts', ppl.contactStored(data, p?.data), id ? { id } : {});
  st.contacts = upsertR(st.contacts, { id, table: 'contacts', data });
  relinkPeople();
  return id;
}
export async function putBday(data, id) {
  await store.put('birthdays', ppl.bdayStored(data, personR(data.personId)?.data), { id });
  st.bdays = upsertR(st.bdays, { id, table: 'birthdays', data });
  relinkPeople();
}
// A contact saved anywhere (the contact form, a family's Add someone new, the Feast): a Person is a
// person too, made first, with the name (names: { first, last, also } from the form, or the
// name split carefully), Relationship to you and Kid or adult. forPerson: the person she added a
// phone number for (People). Returns the contact's id.
export async function saveContact(contact, { id = null, names = null, forPerson = null } = {}) {
  const cid = id || store.newRecordId();
  if (contact.kind === 'person') {
    const p = (forPerson && personR(forPerson)) || ppl.personOfContact(st.people, cid);
    const base = p?.data || ppl.personRecord(contact.name, cid);
    const typed = String(contact.name || '').trim().replace(/\s+/g, ' ');
    const n = names || (ppl.pName(base) === typed ? {} : ppl.splitPersonName(typed));
    await putPerson(p?.id || ppl.personForContactId(cid), { ...base, ...n, relation: famc.cleanRelation(contact.relation ?? base.relation), kidAdult: famc.cleanKidAdult(contact.kidAdult ?? base.kidAdult), contactId: cid });
  }
  return putContact(contact, cid);
}
// Someone new in People, not a contact (People P2: a family's Add someone new, the Feast). person:
// { first, last, also, relation, kidAdult } (people.cleanPerson). Returns their id.
export async function addPersonOnly(person) {
  const id = store.newRecordId();
  await putPerson(id, { also: [], relation: '', kidAdult: '', ...person, contactId: null });
  return id;
}
// A pick on a form, as a person id: a contact she picked gets its person now if it has none yet.
async function personFor(id) {
  if (id === 'me') return id;
  const p = ppl.personIdFor(st.people, st.contacts, id);
  if (p.add) await putPerson(p.id, p.add);
  return p.id;
}
// A person's milestones on their page in People.
export const milestonesForPerson = (pid) => msForPersonB(msCx(), pid);
// Gives every Person contact, birthday and anniversary its person (and, People P2, every family,
// name tag, Feast friend and her Feast people): on her phone after each sync
// (birthdays and anniversaries from before Dec 3, or saved by an older Lifehack), and after a
// contact is saved. Nothing to write once it's done. Behind the scenes, so not in the helper's list.
export async function tidyPeople() {
  if (!store.isUnlocked() || !st.bdays || !st.contacts) return;
  // As stored, not as shown: whether a name is still kept twice is only on the records themselves.
  const [contacts, bdays, annivs, people, families, tags, friends, trips] = await Promise.all(['contacts', 'birthdays', 'anniversaries', 'people', 'families', 'collection_tags', 'feast_friends', 'feast_trips'].map((t) => store.all(t)));
  const plan = ppl.planPeople({ contacts, bdays, annivs, people, families, tags, friends, trips });
  if (!plan.people.length && !plan.bdays.length && !plan.annivs.length && !plan.contacts.length && !plan.other.length) return;
  // People P2: a family's contacts, a name tag's, a Feast friend's and her Feast people move to their person.
  const OTHER_KEY = { families: 'families', collection_tags: 'cTags', feast_friends: 'feastFriends', feast_trips: 'feastTrips' };
  const swap = (list, r, table) => upsertR(list, { id: r.id, table, data: r.data });
  await store.withoutLog(async () => {
    for (const p of plan.people) { await store.put('people', p.data, { id: p.id }); st.people = swap(st.people, p, 'people'); }
    for (const b of plan.bdays) { await store.put('birthdays', b.data, { id: b.id }); st.bdays = swap(st.bdays, b, 'birthdays'); }
    for (const a of plan.annivs) { await store.put('anniversaries', a.data, { id: a.id }); st.annivs = swap(st.annivs, a, 'anniversaries'); }
    for (const c of plan.contacts) { await store.put('contacts', c.data, { id: c.id }); st.contacts = swap(st.contacts, c, 'contacts'); }
    for (const o of plan.other) { await store.put(o.table, o.data, { id: o.id }); st[OTHER_KEY[o.table]] = swap(st[OTHER_KEY[o.table]], o, o.table); }
  });
  relinkPeople();
}
// ---- Birthdays ----
// Birthdays, days to remember and anniversaries on a day (anniversaries: { id, kind: 'anniv', who, line }).
export function bdaysOn(iso) {
  const mx = msCx();
  return [...birthdays.birthdaysOn(st.bdays || [], iso), ...anv.annivsOn(st.annivs || [], iso).map((x) => {
    const a = st.annivs.find((r) => r.id === x.id).data;
    return { ...x, who: annivWhoB(mx, a), line: annivLineB(mx, a, x).replace(/^\w/, (ch) => ch.toUpperCase()) };
  })];
}
// What the shared Birthdays and milestones parts (screens/bdayview.js) draw from.
export function msCx() {
  return { today: today(), bdays: bdaysLinked(), annivs: st.annivs || [], nameOf: personNameR, personOf: (cid) => ppl.personOfContact(st.people, cid)?.id || '',
    famName: (id) => famc.familyNameOf(st.families, id), openB: (id) => `data-id="${esc(id)}"`, openA: (id) => `data-id="${esc(id)}"`, canEdit: canEdit() };
}
// A birthday on the calendar, or a day to remember someone who passed away (Jen, Dec 3).
export function bdayEvRow(iso, b, showDay = false) {
  if (b.kind === 'anniv') return `<button class="evrow" data-act="annivOpen" data-id="${esc(b.id)}"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Anniversary</span>
    <span class="what">${esc(b.who)}<div class="muted small" style="font-weight:400">${esc(b.line)}</div></span><span class="chev">${icon('chevron')}</span></button>`;
  const remember = b.kind === 'remember';
  return `<button class="evrow" data-act="bdayOpen" data-id="${esc(b.id)}"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}${remember ? 'Remembering' : 'Birthday'}</span>
    <span class="what">${esc(remember ? `Remembering ${b.name}` : `${b.name}’s birthday`)}<div class="muted small" style="font-weight:400">${esc(remember ? birthdays.yearsText(b.years) : birthdays.turnsText(b.turns, b.passed))}</div></span><span class="chev">${icon('chevron')}</span></button>`;
}
// Is anyone in Birthdays someone who passed away? (The calendar's key shows Remembering then.)
export const anyPassed = () => (st.bdays || []).some((r) => r.data.died);
export const anyAnniv = () => !!(st.annivs || []).length;
// Birthdays and milestones (M2, Jen, Dec 3): birthdays, days to remember and anniversaries, soonest first.
export function birthdaysHtml() {
  return msListB(msCx(), st.msFilter, msHintB(st.remindersOn), st.msSearch);
}
// An anniversary's page: when, which one, who, and the gifts she keeps for them.
export function annivHtml() {
  const r = (st.annivs || []).find((x) => x.id === st.annivId);
  if (!r) return '<main class="screen"><p>That anniversary was deleted.</p><button class="btn2" data-act="go" data-to="birthdays">Back</button></main>';
  // Who's in her contacts gets a button to their contact; gifts are the first one's (a couple shares them).
  const mx = msCx(), people = (r.data.people || []).filter((id) => id !== 'me').map((id) => contactOfR(id) || (st.contacts || []).find((c) => c.id === id)).filter(Boolean);
  const btns = people.map((k) => `<button class="btn2" data-act="openContact" data-id="${esc(k.id)}">${icon('phone', 20)} ${esc(k.data.name)} in your contacts</button>`).join('');
  // Gifts are for the first one, in her contacts or not (People P2).
  const pids = (r.data.people || []).filter((id) => id !== 'me').map((id) => (personR(id) ? id : ppl.personOfContact(st.people, id)?.id)).filter(Boolean);
  return `<main class="screen">
    ${annivTopB(mx, r.data, btns)}
    ${pids.length && !anv.annivPassed(r.data, st.bdays || [], today()) ? giftsHtml(pids[0], 'anniv') : ''}
    ${canEdit() ? '<button class="btn2" data-act="annivChange">Change this anniversary</button>' : ''}
    <button class="btn2" data-act="go" data-to="birthdays">Back</button></main>`;
}
const annivPeople = () => ppl.personChoices(st.people, st.contacts);
export const newAnniv = (back) => ({ id: null, what: '', own: false, people: [], newOpen: false, newName: '', date: '', remind: { ...anv.ANNIV_REMIND }, msg: '', back });
export const annivEditHtml = () => annivFormB(st.anniv, msCx(), annivPeople());
export const annivDupHtml = () => annivDupB(st.anniv, annivPeople());
// A person's milestones on their contact page.
export const milestonesFor = (contactId) => msForB(msCx(), contactId);
// The search on Birthdays and milestones: only the list under the box is redrawn as she types.
export function msSearchTyped(v) { st.msSearch = v; const el = document.getElementById('mslist'); if (el) el.innerHTML = msRowsB(msCx(), st.msFilter, v); }
// A birthday's own page (session 5): when it is, who it is, and the gifts she keeps for them.
export function bdayHtml() {
  const r = bdaysLinked().find((x) => x.id === st.bdayId);
  if (!r) return '<main class="screen"><p>That birthday was deleted.</p><button class="btn2" data-act="go" data-to="birthdays">Back</button></main>';
  const k = (st.contacts || []).find((x) => x.id === r.data.contactId);
  return `<main class="screen">
    ${bdayTopB(r.data, today(), k ? `<button class="btn2" data-act="openContact" data-id="${esc(k.id)}">${icon('phone', 20)} ${esc(k.data.name)} in your contacts</button>` : '')}
    ${rememberCardB(r.data, today())}
    ${r.data.died ? '' : giftsHtml(r.data.personId, 'bday')}
    ${canEdit() ? `<button class="btn2" data-act="bdayChange">${esc(bdayChangeB(r.data))}</button>` : ''}
    <button class="btn2" data-act="go" data-to="birthdays">Back</button></main>`;
}
// "Who is this?" on the birthday form (screens/bdayview.js): everyone she has who doesn't have a
// birthday yet, and the one she picked.
export function bdayWhoHtml() {
  const d = st.bday, taken = (st.bdays || []).filter((r) => r.id !== d.id).map((r) => r.data.personId || r.data.contactId).filter(Boolean);
  return bdayWhoB(d, ppl.personChoices(st.people, st.contacts, taken));
}
export function bdayEditHtml() {
  const d = st.bday;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-yf="name" value="${esc(d.name)}" autocomplete="off" placeholder="For example Cousin Beth"></label>
    <section class="card stack"><p class="label" style="margin:0">Who is this?</p><div id="bdayWho" class="stack">${bdayWhoHtml()}</div>
      <span class="muted small">Gifts you keep for them in My Collection show on their birthday.</span></section>
    <label class="stack"><span class="label">Birthday, with the year they were born</span><input class="input" type="date" data-yf="date" value="${esc(d.date)}" max="${today()}">
      <span class="muted small">Lifehack works out how old they turn each year.</span></label>
    ${bdayPreviewB(d, today())}
    ${bdayDiedB(d, today())}
    <section class="card stack"><p class="label">Remind me</p><div class="stack">${birthdays.LEADS.map((l) => `<button class="chip" data-act="bdayLead" data-k="${l.id}" aria-pressed="${!!d.remind[l.id]}">${esc(l.label)}</button>`).join('')}</div></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="bdaySave">${esc(bdaySaveB(d))}</button>
    ${d.id ? '' : saveMoreB('bdaySaveMore')}
    ${d.id ? `<button class="btn2" data-act="bdayDelete">${esc(bdayDeleteB(d))}</button>` : ''}
    <button class="btn2" data-act="go" data-to="${esc(d.back || 'birthdays')}">Cancel</button></main>`;
}
// ---- Expenses on a calendar item, with a receipt photo ----
export function eventExpensesHtml(eventId, date, title) {
  const list = expenses.expensesOn(st.expenses || [], eventId, date);
  return `<section class="card"><p class="label">What it cost</p>
    ${list.length ? list.map((r) => `<div class="kv"><span>${esc(r.data.carService ? r.data.title.split(' · ').slice(1).join(' · ') || 'Car service' : r.data.kind)}${r.data.note ? `<br><span class="muted small">${esc(r.data.note)}</span>` : ''}${r.data.env ? `<br><span class="muted small">Paid with ${esc((st.cash || []).find((e) => e.id === r.data.env)?.data.name || 'cash')}</span>` : ''}${r.data.file ? `<br>${fileBtn(r.data.file, 'event', `${r.data.kind}, ${title}`, 'Receipt')}` : ''}</span>
      <span style="text-align:right"><span class="money">${esc(usd2(r.data.amount))}</span>${!canEdit() ? '' : r.data.carService ? `<br><button class="link" data-act="svcOpen" data-id="${esc(r.data.carService)}">Change</button>` : `<br><button class="link" data-act="expChange" data-id="${esc(r.id)}">Change</button> <button class="link" data-act="expDelete" data-id="${esc(r.id)}">Delete</button>`}</span></div>`).join('')
      + (list.length > 1 ? `<div class="kv total"><span>Total</span><span class="money">${esc(usd2(expenses.total(list)))}</span></div>` : '') : '<p class="muted" style="margin:0">Nothing yet.</p>'}
    ${canEdit() ? `<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="expNew" data-id="${esc(eventId)}" data-d="${date}">+ Add an expense</button>` : ''}</section>`;
}
export function expAddHtml() {
  const x = st.exp, keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return `<main class="screen"><p class="muted" style="margin:0">${esc(x.title)} · ${esc(shortDay(x.date))}</p>
    <div class="chips" role="group" aria-label="What for">${expenses.EXPENSE_KINDS.map((k) => `<button class="chip" data-act="expKind" data-k="${k}" aria-pressed="${x.kind === k}">${k}</button>`).join('')}</div>
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(Number(x.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="expPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    ${paidWithHtml(allEnvelopes(), x.env, Number(x.pad || 0), 'expEnv', x.id ? expBack(x) : 0)}
    ${x.file ? `<p class="ok" style="margin:0">Receipt photo added.</p>` : `<button class="btn2 linkbtn" data-act="expPhoto">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-ef="note" value="${esc(x.note || '')}" placeholder="For example Paid at the front desk" autocomplete="off"></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="expSave" ${Number(x.pad) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="expCancel">Cancel</button></main>`;
}
// Changing an expense paid from an envelope: the cash its line already took out of the envelope
// being picked, counted as back in it (the line is replaced on Save).
function expBack(x) {
  const line = (st.cashMoves || []).find((m) => m.id === expenses.expMoveId(x.id));
  return line && line.data.env === x.env ? Math.abs(line.data.amount) : 0;
}
// Paid with an envelope (session 7): a take-out line on the expense's day, never below $0.
async function expLine(id, data) {
  const env = data.env ? (st.cash || []).find((r) => r.id === data.env) : null;
  if (!env) return;
  const used = spendFrom({ amount: envAmount(env) }, data.amount).used;
  if (used) await addMove(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: expenses.lineNote(data.title, data.kind), from: { expense: id } }, { id: expenses.expMoveId(id) });
}
// Money → Spending by event: each item's expenses, and second tithe by holy day.
export function spendingHtml() {
  const groups = expenses.spendingByEvent(st.expenses || [], st.titheExp || [], { holyName: (id) => `${holyName(id)} ${id.slice(0, 4)}`, groupOf: tithes.groupId, carName: carNameOf });
  if (!groups.length) return '<main class="screen"><section class="card"><p class="muted" style="margin:0">Nothing yet. Add an expense to any calendar item (open it, then + Add an expense), or a second tithe expense in Tithes.</p></section></main>';
  return `<main class="screen">${groups.map((g) => {
    const open = st.spendOpen === g.key;
    return `<section class="card"><button class="foldrow" data-act="spendFold" data-k="${esc(g.key)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(g.first === g.last ? shortDay(g.last) : `${mdyShort(g.first)} – ${shortDay(g.last)}`)}</span><strong>${esc(g.title)}</strong> · <span class="money">${esc(usd2(g.total))}</span>${g.own ? `<div class="small" style="color:var(--amber)">${esc(usd2(g.own))} from my own money</div>` : ''}</span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
      ${open ? g.items.map((i) => `<div class="kv"><span>${esc(shortDay(i.date))}<br><span class="muted small">${esc(i.kind)}${i.note ? ' · ' + esc(i.note) : ''}</span>${i.own ? `<br><span class="small" style="color:var(--amber)">${esc(usd2(i.own))} from my own money</span>` : ''}${i.file ? `<br>${fileBtn(i.file, 'spending', `${g.title}, ${i.kind}`, 'Receipt')}` : ''}</span><span class="money">${esc(usd2(i.amount))}</span></div>`).join('') : ''}</section>`;
  }).join('')}<p class="muted small">Your own record of what things cost, not financial advice.</p></main>`;
}
// ---- Desserts for next door ----
export function dessertsHtml() {
  const names = dessertNames(), dl = [...(st.deliveries || [])].sort((a, b) => b.data.date.localeCompare(a.data.date));
  const who = dessertFor();
  const list = desserts.longestAgo(names, st.deliveries || []);
  return `<main class="screen">
    ${canEdit() ? dessertForHtml() : ''}
    ${canEdit() ? `<button class="btn main" data-act="dessertLogOpen" data-today="1">${who ? `Made one today for ${esc(who)}` : 'Log a dessert delivery'}</button>` : ''}
    <section class="card"><p class="label">Haven’t made in a while</p>${list.map((x) => `<div class="kv"><span>${esc(x.name)}</span><span class="${!x.last || daysBetween(x.last, today()) > desserts.A_WHILE ? 'bad' : 'muted'}">${x.last ? esc(shortDay(x.last)) : 'Never made'}</span></div>`).join('')}</section>
    <section class="card"><p class="label">Delivered</p>${dl.length ? dl.slice(0, 30).map((r) => `<div class="kv"><span>${esc(r.data.dessert)}${r.data.to ? `<br><span class="muted">${esc(r.data.to)}</span>` : ''}</span><span style="text-align:right"><span class="muted">${esc(shortDay(r.data.date))}</span>${canEdit() ? `<br><button class="link" data-act="dessertDeliveryDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>`).join('') : '<p class="muted" style="margin:0">None yet.</p>'}</section>
    <section class="card stack"><p class="label">Desserts I make</p><p class="muted small" style="margin:0">These are the choices when you log a delivery.</p>
      ${names.map((n, i) => { const rid = dessertLinks()[n], rec = rid && recipeById(rid); return `<div class="kv"><span>${esc(n)}${rec ? `<br><button class="link" style="min-height:0;padding:0" data-act="recipeOpen" data-id="${esc(rid)}">See the recipe</button>` : canEdit() ? `<br><button class="link" style="min-height:0;padding:0" data-act="dessertLinkOpen" data-n="${esc(n)}">Link a recipe</button>` : ''}</span>${canEdit() && names.length > 1 ? `<button class="link" data-act="dessertRemove" data-i="${i}">Remove</button>` : ''}</div>`; }).join('')}
      ${canEdit() ? `<div class="row" style="flex-wrap:nowrap"><input id="dNew" class="input" placeholder="New dessert" aria-label="New dessert" autocomplete="off"><button class="btn" style="flex:0 0 auto" data-act="dessertAdd">Add</button></div>` : ''}
      ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}</section>
  </main>`;
}
export function dessertLogHtml() {
  const x = st.dlog, names = dessertNames();
  return `<main class="screen">
    <section class="card stack"><p class="label">Which dessert?</p><div class="chips">${names.map((n) => `<button class="chip" data-act="dessertPick" data-n="${esc(n)}" aria-pressed="${x.dessert === n}">${esc(n)}</button>`).join('')}</div></section>
    <label class="stack"><span class="label">Who for</span><input class="input" data-df6="to" value="${esc(x.to)}" placeholder="For example Joan next door" autocomplete="off"></label>
    <section class="card stack"><p class="label">Which day?</p><div class="row">${[today(), addDays(today(), -1)].map((d) => `<button class="chip" data-act="dessertDay" data-d="${d}" aria-pressed="${x.date === d}">${esc(dayLabel(d))}</button>`).join('')}</div>
      <input class="input" type="date" data-df6="date" value="${esc(x.date)}" max="${today()}" aria-label="Pick another day"></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="dessertSave">Save</button><button class="btn2" data-act="go" data-to="desserts">Cancel</button></main>`;
}
const dessertRec = () => ({ names: dessertNames(), links: st.dessertLinks || {}, ...(st.dessertFor ? { forWho: st.dessertFor } : {}) });
async function saveDessertNames(names) { st.dessertList = names; await store.put('desserts', dessertRec(), { id: DESSERTS_ID }); }
// Who she usually makes desserts for, picked on Desserts (Jen, Dec 1). Until she picks, the person
// from her latest delivery.
export const dessertFor = () => st.dessertFor || desserts.usualRecipient(st.deliveries || []);
async function saveDessertFor(who) { st.dessertFor = who; await store.put('desserts', dessertRec(), { id: DESSERTS_ID }); }
// The For dropdown's names: people she's made desserts for (latest first), then her People contacts A to Z.
function dessertPeople() {
  const past = [...(st.deliveries || [])].sort((a, b) => b.data.date.localeCompare(a.data.date)).map((r) => r.data.to).filter(Boolean);
  const people = (st.contacts || []).filter((r) => r.data.kind === 'person' && r.data.name).map((r) => r.data.name).sort((a, b) => a.localeCompare(b));
  return [...new Set([dessertFor(), ...past, ...people].filter(Boolean))];
}
// Desserts' For dropdown, with Someone else… to type a new name.
export function dessertForHtml() {
  const who = dessertFor(), typing = st.dForTyping;
  return `<label class="stack"><span class="label">For</span><select class="input" id="dFor" aria-label="For">${who ? '' : '<option value="" selected>Pick who</option>'}${dessertPeople().map((n) => `<option value="${esc(n)}"${!typing && n === who ? ' selected' : ''}>${esc(n)}</option>`).join('')}<option value="+"${typing ? ' selected' : ''}>Someone else…</option></select></label>
    ${typing ? `<div class="row" style="flex-wrap:nowrap"><input id="dForNew" class="input" placeholder="For example Joan next door" aria-label="Their name" autocomplete="off"><button class="btn" style="flex:0 0 auto" data-act="dessertForUse">Use</button></div>` : ''}`;
}
// The For dropdown changed. True if it was it.
export async function dessertForPicked(id, value) {
  if (id !== 'dFor') return false;
  if (value === '+') { st.dForTyping = true; render(); document.getElementById('dForNew')?.focus(); return true; }
  st.dForTyping = false; if (value) await saveDessertFor(value); render(); return true;
}
// A dessert can link to its recipe in the recipe box (Phase 7).
export async function saveDessertLinks(links) { st.dessertLinks = links; await store.put('desserts', dessertRec(), { id: DESSERTS_ID }); }
export async function recordsAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'fileOpen': await openFile({ id: d.id, kind: d.k }, d.back, d.title); return true;
    // birthdays
    case 'bdayNew': st.bday = newBday('birthdays'); set({ screen: 'bdayEdit', msg: '' }); return true;
    // anniversaries (M2, Jen, Dec 3)
    case 'msFilter': st.msFilter = d.v; render(); return true;
    case 'annivOpen': if (!(st.annivs || []).some((x) => x.id === d.id)) return true; st.annivId = d.id; set({ screen: 'anniv', msg: '' }); return true;
    case 'annivNew': st.anniv = newAnniv('birthdays'); set({ screen: 'annivEdit' }); return true;
    case 'annivChange': {
      const r = (st.annivs || []).find((x) => x.id === st.annivId);
      if (!r) return true;
      st.anniv = { ...newAnniv('anniv'), id: r.id, what: r.data.what, own: !anv.ANNIV_KINDS.some((k) => k.id === r.data.what), people: [...r.data.people], date: r.data.date, remind: { ...anv.ANNIV_REMIND, ...r.data.remind } };
      set({ screen: 'annivEdit' }); return true;
    }
    case 'annivWhat': if (d.v === '+') { if (!st.anniv.own) Object.assign(st.anniv, { own: true, what: '' }); } else Object.assign(st.anniv, { own: false, what: d.v }); render(); return true;
    case 'annivWho': { const x = st.anniv; x.people = x.people.includes(d.id) ? x.people.filter((p) => p !== d.id) : [...x.people, d.id].slice(x.newOpen ? -1 : -2); render(); return true; }
    // + Someone new (Jen, Dec 3): a name for someone she has nowhere else yet; with one picked, that's two.
    case 'annivWhoNew': { const x = st.anniv; x.newOpen = !x.newOpen; if (x.newOpen) x.people = x.people.slice(-1); else x.newName = ''; render(); return true; }
    // "Is this someone already here?" under + Someone new: picks them, and no one new is made.
    case 'annivDup': { const x = st.anniv; Object.assign(x, { newOpen: false, newName: '', msg: '' }); if (!x.people.includes(d.id)) x.people = [...x.people, d.id].slice(-2); render(); return true; }
    case 'annivLead': st.anniv.remind[d.k] = !st.anniv.remind[d.k]; render(); return true;
    case 'annivCancel': { const back = st.anniv?.back || 'birthdays'; st.anniv = null; set({ screen: back }); return true; }
    case 'annivSave': case 'annivSaveMore': {
      const x = st.anniv, typed = x.newOpen ? x.newName.trim().replace(/\s+/g, ' ').slice(0, 60) : '';
      if (x.newOpen && !typed) { x.msg = 'Type their name, or tap + Someone new again to leave it out.'; render(); return true; }
      const NEW = '+new', { anniversary, error } = anv.cleanAnniv({ ...x, people: [...x.people, ...(typed ? [NEW] : [])] }, today());
      if (error) { x.msg = error; render(); return true; }
      // Someone new is a person of their own, not a contact.
      if (typed) { const pid = store.newRecordId(); await putPerson(pid, ppl.personRecord(typed)); anniversary.people = anniversary.people.map((p) => (p === NEW ? pid : p)); }
      for (const [i, p] of anniversary.people.entries()) anniversary.people[i] = await personFor(p);
      const id = await store.put('anniversaries', anniversary, x.id ? { id: x.id } : {});
      st.annivs = [...(st.annivs || []).filter((r) => r.id !== id), { id, table: 'anniversaries', data: anniversary }];
      remindersChanged();
      toast(annivSavedB(msCx(), anniversary));
      if (act === 'annivSaveMore') { st.anniv = newAnniv(x.back); set({ screen: 'annivEdit', msg: '' }); return true; }
      st.anniv = null; st.annivId = id;
      set({ screen: 'anniv', msg: '' });
      return true;
    }
    case 'annivDelete': {
      const r = st.annivs.find((x) => x.id === st.anniv.id), who = annivWhoB(msCx(), r.data);
      await store.remove(r.id); st.annivs = st.annivs.filter((x) => x.id !== r.id); st.anniv = null; remindersChanged();
      set({ screen: 'birthdays' });
      offerUndo(`Deleted the anniversary for ${who}.`, async () => { await store.put('anniversaries', r.data, { id: r.id }); st.annivs.push(r); remindersChanged(); });
      return true;
    }
    case 'bdayOpen': {
      // Her birthday's page, on every phone; Change is on it.
      if (!(st.bdays || []).some((x) => x.id === d.id)) return true;
      st.bdayId = d.id; set({ screen: 'bday', msg: '' }); return true;
    }
    case 'bdayChange': {
      const r = bdaysLinked().find((x) => x.id === st.bdayId);
      if (!r) return true;
      // Who is this? shows their contact picked; someone not in her contacts stays this birthday's own person.
      const ownPid = r.data.personId || ppl.personOfContact(st.people, r.data.contactId)?.id || null;
      st.bday = { id: r.id, name: r.data.name, date: r.data.date, remind: { ...birthdays.DEFAULT_REMIND, ...r.data.remind }, pick: r.data.contactId ? ownPid : null, ownPid, newContact: false, phone: '',
        died: r.data.died || '', diedOpen: !!r.data.died, rememberRemind: { ...birthdays.REMEMBER_REMIND, ...r.data.rememberRemind }, back: 'bday' };
      set({ screen: 'bdayEdit', msg: '' }); return true;
    }
    case 'bdayWho': {
      const x = st.bday;
      if (d.id === 'new') { x.newContact = true; x.pick = null; }
      else { x.newContact = false; x.pick = d.id || null; if (d.id) x.name = personNameR(d.id); } // picking someone is their name (one place, Jen, Dec 4)
      render(); return true;
    }
    case 'bdayLead': st.bday.remind[d.k] = !st.bday.remind[d.k]; render(); return true;
    // The day they passed away, under the birthday (Jen, Dec 3).
    case 'bdayDiedOn': st.bday.diedOpen = true; render(); return true;
    case 'bdayDiedOff': Object.assign(st.bday, { diedOpen: false, died: '' }); render(); return true;
    case 'bdayRLead': st.bday.rememberRemind[d.k] = !st.bday.rememberRemind[d.k]; render(); return true;
    case 'bdaySave': case 'bdaySaveMore': {
      const x = st.bday, { birthday, error } = birthdays.cleanBirthday({ ...x, died: x.diedOpen ? x.died : '' }, today());
      if (error) { set({ msg: error }); return true; }
      delete birthday.contactId; // who it is goes through its person (core/people.js, Jen, Dec 3)
      const id = x.id || store.newRecordId(), own = personR(x.ownPid), ownFree = own && !own.data.contactId ? own : null;
      let made = false, pid;
      if (x.newContact) {
        // + New contact: a Person, with their phone if she typed one, and its person: the one this
        // birthday already had if they weren't in her contacts, or a new one.
        const { contact, problems } = contactsCore.tidy({ ...contactsCore.emptyContact('person'), name: birthday.name, phone: x.phone || '' });
        if (problems.length) { set({ msg: problems[0] }); return true; }
        const cid = await saveContact(contact, { forPerson: ownFree?.id });
        pid = ppl.personOfContact(st.people, cid).id; made = true;
      } else if (x.pick) {
        pid = await personFor(x.pick); // someone she has already: in her contacts, or on an anniversary
        const p = personR(pid);
        // The Name box is their name, kept on the person (Jen, Dec 4).
        if (p && ppl.pName(p.data) !== birthday.name) await putPerson(pid, ppl.withName(p.data, birthday.name));
      } else {
        // No one picked: their own person, not in her contacts.
        pid = ownFree ? ownFree.id : ppl.personForBdayId(id);
        const was = personR(pid);
        if (!was || was.data.contactId) await putPerson(pid, ppl.personRecord(birthday.name));
        else if (ppl.pName(was.data) !== birthday.name) await putPerson(pid, ppl.withName(was.data, birthday.name));
      }
      birthday.personId = pid;
      await putBday(birthday, id);
      remindersChanged();
      toast(bdaySavedB(birthday, today(), made));
      if (act === 'bdaySaveMore') { st.bday = newBday(x.back); set({ screen: 'bdayEdit', msg: '' }); return true; }
      st.bday = null; st.bdayId = id;
      set({ screen: 'bday', msg: '' }); // her birthday's page, with Gifts and Change
      return true;
    }
    case 'bdayDelete': {
      const r = st.bdays.find((x) => x.id === st.bday.id);
      await store.remove(r.id); st.bdays = st.bdays.filter((x) => x.id !== r.id); st.bday = null; remindersChanged();
      set({ screen: 'birthdays' });
      offerUndo(bdayDeletedB(r.data), async () => { await putBday(r.data, r.id); remindersChanged(); });
      return true;
    }
    // Expenses
    case 'expNew': {
      const ev = evById(d.id)?.data;
      const who = contactName(ev?.contactId), t = ev?.title || '';
      st.exp = { eventId: d.id, date: d.d, title: who && !t.includes(who) ? `${who} · ${t}` : t, kind: ev?.kind === 'appointment' ? 'Copay' : 'Other', pad: '', note: '', file: null };
      set({ screen: 'expAdd', msg: '' }); return true;
    }
    case 'expKind': st.exp.kind = d.k; render(); return true;
    case 'expEnv': st.exp.env = d.e || ''; render(); return true;
    // Change an expense (session 7, "everything changeable"): the same form, filled in.
    case 'expChange': {
      const r = st.expenses.find((x) => x.id === d.id);
      if (!r) return true;
      st.exp = { id: r.id, eventId: r.data.eventId, date: r.data.date, title: r.data.title, kind: r.data.kind, pad: String(r.data.amount), note: r.data.note || '', file: r.data.file || null, origFile: r.data.file?.id || null, env: r.data.env || '' };
      set({ screen: 'expAdd', msg: '' }); return true;
    }
    case 'expPad': {
      const x = st.exp, k = d.k;
      if (k === '⌫') x.pad = x.pad.slice(0, -1);
      else if (k === '.') { if (!x.pad.includes('.')) x.pad = (x.pad || '0') + '.'; }
      else if (!/\.\d\d$/.test(x.pad) && x.pad.replace('.', '').length < 7) x.pad = x.pad === '0' ? k : x.pad + k;
      render(); return true;
    }
    case 'expPhoto': { const f = await addFile('camera'); if (f) { st.exp.file = { id: f.id, kind: f.kind }; render(); } return true; }
    case 'expCancel': if (st.exp?.file && st.exp.file.id !== st.exp.origFile) await store.removeFile(st.exp.file.id); st.exp = null; set({ screen: 'calendar' }); return true;
    case 'expSave': {
      const x = st.exp, { expense, error } = expenses.cleanExpense({ amount: x.pad, kind: x.kind, note: x.note });
      if (error) { set({ msg: error }); return true; }
      const env = x.env && (st.cash || []).find((r) => r.id === x.env);
      const data = { ...expense, eventId: x.eventId, date: x.date, title: x.title, file: x.file || null, ...(env ? { env: env.id } : {}) };
      const was = x.id ? st.expenses.find((r) => r.id === x.id) : null;
      // Changing one: its envelope line comes off first, then goes back as the new one says.
      const oldLine = was ? await removeMove(expenses.expMoveId(was.id)) : null;
      const id = await store.put('expenses', data, { id: was?.id, date: x.date });
      st.expenses = [...st.expenses.filter((r) => r.id !== id), { id, table: 'expenses', date: x.date, data }];
      await expLine(id, data);
      st.exp = null; set({ screen: 'calendar', msg: '' });
      const from = env ? ` from ${env.data.name}` : '';
      if (was) offerUndo(`Changed to ${usd2(data.amount)} ${data.kind.toLowerCase()}${from}.`, async () => { await removeMove(expenses.expMoveId(id)); await store.put('expenses', was.data, { id, date: was.data.date }); st.expenses = [...st.expenses.filter((r) => r.id !== id), was]; if (oldLine) await restoreMove(oldLine); });
      else offerUndo(`Saved ${usd2(data.amount)} ${data.kind.toLowerCase()}${from}.`, async () => { await removeMove(expenses.expMoveId(id)); await store.remove(id); st.expenses = st.expenses.filter((r) => r.id !== id); for (const f of photos.filesOf('expenses', data)) await store.removeFile(f); });
      return true;
    }
    case 'expDelete': {
      const r = st.expenses.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.expenses = st.expenses.filter((x) => x.id !== r.id);
      const line = await removeMove(expenses.expMoveId(r.id)); // paid with an envelope: the cash is back in it
      const env = line && (st.cash || []).find((e) => e.id === line.data.env);
      offerUndo(`Deleted the ${usd2(r.data.amount)} ${r.data.kind.toLowerCase()}.${env ? ` ${usd2(Math.abs(line.data.amount))} went back in ${env.data.name}.` : ''}`, async () => { await store.put('expenses', r.data, { id: r.id, date: r.data.date }); st.expenses.push(r); if (line) await restoreMove(line); }, { files: photos.filesOf('expenses', r.data) });
      return true;
    }
    case 'spendFold': st.spendOpen = st.spendOpen === d.k ? null : d.k; render(); return true;
    case 'texpPhoto': { const f = await addFile('camera'); if (f) { st.texp.file = { id: f.id, kind: f.kind }; render(); } return true; }
    // Desserts
    case 'dessertForUse': { const v = String(document.getElementById('dForNew')?.value || '').replace(/\s+/g, ' ').trim().slice(0, 60); if (!v) return true; st.dForTyping = false; await saveDessertFor(v); render(); return true; }
    case 'dessertLogOpen': st.dlog = { dessert: '', to: dessertFor(), date: today() }; set({ screen: 'dessertLog', msg: '' }); return true;
    case 'dessertPick': st.dlog.dessert = d.n; render(); return true;
    case 'dessertDay': st.dlog.date = d.d; render(); return true;
    case 'dessertSave': {
      const { delivery, error } = desserts.cleanDelivery(st.dlog);
      if (error) { set({ msg: error }); return true; }
      if (delivery.date > today()) { set({ msg: 'Pick today or a day that has passed.' }); return true; }
      await saveDelivery(delivery);
      st.dlog = null; set({ screen: 'desserts', msg: '' }); toast(`Logged ${delivery.dessert.toLowerCase()}.`); return true;
    }
    case 'dessertDeliveryDelete': {
      const r = st.deliveries.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.deliveries = st.deliveries.filter((x) => x.id !== r.id);
      offerUndo(`Deleted ${r.data.dessert.toLowerCase()} on ${shortDay(r.data.date)}.`, async () => { await store.put('dessert_deliveries', r.data, { id: r.id, date: r.data.date }); st.deliveries.push(r); });
      return true;
    }
    case 'dessertAdd': {
      const out = desserts.addName(dessertNames(), document.getElementById('dNew')?.value);
      if (out.error) { set({ msg: out.error }); return true; }
      await saveDessertNames(out.names); set({ msg: '' }); return true;
    }
    case 'dessertRemove': {
      const names = dessertNames(), i = Number(d.i), name = names[i];
      await saveDessertNames(names.filter((_, j) => j !== i));
      offerUndo(`Removed ${name}.`, async () => { await saveDessertNames(names); });
      return true;
    }
    case 'addBirthday': st.bday = newBday(st.screen || 'add'); set({ screen: 'bdayEdit', msg: '' }); return true;
    default: return false;
  }
}

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadRecords,
  screens: {
    birthdays: { tab: 'more', draw: () => withMenu('Birthdays and milestones', 'gift', birthdaysHtml(), 'people') },
    anniv: { tab: 'more', draw: () => { const r = (st.annivs || []).find((x) => x.id === st.annivId); return withMenu(r ? annivWhoB(msCx(), r.data) : 'Anniversary', 'gift', annivHtml(), 'birthdays'); } },
    annivEdit: { tab: 'more', draw: () => withMenu(st.anniv?.id ? 'Change anniversary' : 'Add an anniversary', 'gift', annivEditHtml(), st.anniv?.back || 'birthdays') },
    bdayEdit: { tab: 'more', draw: () => withMenu(bdayFormTitleB(st.bday || {}, !st.bday?.id), 'gift', bdayEditHtml(), st.bday?.back || 'birthdays') },
    bday: { tab: 'more', draw: () => withMenu((() => { const r = (st.bdays || []).find((x) => x.id === st.bdayId); return r ? bdayTitleB(r.data) : 'Birthday'; })(), 'gift', bdayHtml(), 'birthdays') },
    desserts: { tab: 'more', draw: () => withMenu('Desserts', 'cake', dessertsHtml(), 'more') },
    dessertLog: { tab: 'more', draw: () => withMenu('Log a dessert', 'cake', dessertLogHtml(), 'desserts') },
    spending: { tab: 'more', draw: () => withMenu('Spending by event', 'money', spendingHtml(), 'money') },
    expAdd: { tab: 'calendar', draw: () => withMenu(st.exp?.id ? 'Change expense' : 'Add an expense', 'money', expAddHtml(), null) },
  },
  // Its other taps: true when one was handled.
  act: recordsAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['bdayNew', 'bdayChange', 'bdaySave', 'bdaySaveMore', 'bdayDelete', 'annivNew', 'annivChange', 'annivSave', 'annivSaveMore', 'annivDelete', 'expNew', 'expSave', 'expDelete', 'expPhoto', 'expChange', 'expEnv', 'dessertLogOpen', 'dessertForUse', 'dessertSave', 'dessertAdd', 'dessertRemove', 'dessertDeliveryDelete', 'texpPhoto'],
};
