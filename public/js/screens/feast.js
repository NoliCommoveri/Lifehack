// Holy Days and the Feast trip (Phase 13, session H1, docs/HOLY-DAYS-PLAN.md). The screens and taps
// are shared with the prototype (screens/feastview.js); this file keeps her records on the phone
// and gives More its tile and the calendar its check-in and check-out rows.
//
// Tables: 'feast_trips', 'feast_stays', 'feast_places', 'feast_friends', and for shared costs (H2)
// 'feast_shared', 'feast_backs', 'feast_gifts', the daily planner's 'feast_plans' (0.60.0) and the
// Feast's 'services' (0.61.0), and the journal's 'feast_journal' (0.62.0) (core/feast.js has their shapes).
import * as store from '../core/store.js';
import { API_URL } from '../config.js';
import { addFile, fileBtn } from './files.js';
import { canEdit, offerUndo, render, set, st, toast, today, withMenu, dayLabel, zone } from './ui.js';
import * as fcore from '../core/feast.js';
import { hvIo } from './wellness.js';
import { studyIo } from './study.js';
import { fixTitles } from '../core/study.js';
import { remindersChanged } from './settings.js';
import { contactName } from './health.js';
import { addTitheExpense, feastCatsOf, feastMoneyOf, removeTitheExpense, titheExpenseInfo } from './tithes.js';
import { addMove, removeMove, restoreMove, titheEnvelopes } from './cash.js';
import { addPersonOnly, bdaysLinked } from './records.js';
import * as ppl from '../core/people.js';
import { feastAct, feastCountOn, feastEditTaps, feastHtml, feastInput, feastRowsOn, feastSiteHtml, feastTapNames, feastTitle, friendEditHtml, friendsHtml, holyHtml, holyTileText,
  pastHtml, placeEditHtml, placesHtml, placesTitle, stayEditHtml, staysHtml, sharedHtml, sharedEditHtml, sharedEditTitle, backHtml, giftHtml, giftTitle, giftPayHtml,
  feastMoneyAct, feastMoneyEditTaps, feastMoneyHtml, feastMoneyTapNames, feastMoneyTitle, feastLogHtml, feastLogTitle, feastHowHtml, feastReportHtml,
  feastDayHtml, feastDayTitle, planEditHtml, planEditTitle, tripEditHtml, plannerAct, plannerTapNames, plannerEditTaps,
  svcsHtml, svcsTitle, svcHtml, svcTitle, svcTimesHtml, svcPasteHtml, svcAct, svcTapNames, svcEditTaps,
  journalHtml, journalTitle, journalEditHtml, journalEditTitle, feastPrintHtml, feastPrintTitle, journalAct, journalTapNames, journalEditTaps } from './feastview.js';

const TABLE_KEY = { feast_trips: 'feastTrips', feast_stays: 'feastStays', feast_places: 'feastPlaces', feast_friends: 'feastFriends', feast_shared: 'feastShared', feast_backs: 'feastBacks', feast_gifts: 'feastGifts', feast_plans: 'feastPlans', services: 'feastSvcs', feast_journal: 'feastJournal' };
export async function loadFeast() {
  for (const [table, key] of Object.entries(TABLE_KEY)) st[key] = await store.all(table);
  await fixTitles(st.feastSvcs || [], 'services', store.put, canEdit()); // Dr. Ralph Levy (Jen, Dec 12)
}

export const feastIo = {
  get st() { return st; }, // read when used: ui.js may still be loading when this file is
  trips: () => st.feastTrips || [],
  stays: () => st.feastStays || [],
  places: () => st.feastPlaces || [],
  friends: () => st.feastFriends || [],
  shared: () => st.feastShared || [],
  backs: () => st.feastBacks || [],
  gifts: () => st.feastGifts || [],
  // The daily planner (0.60.0): its plans, her Feast time off (Time off's holy-day Add) and her recipe box.
  plans: () => st.feastPlans || [],
  timeOff: (year) => (st.pto?.used || []).filter((u) => u.holyDayId === `${year}-tabernacles`).map((u) => u.date),
  recipes: () => (st.recipes || []).map((r) => ({ id: r.id, title: r.data.title })),
  // The Feast's services (0.61.0): their records, How I feel for Missed because sick, Bible study's
  // sermons and speakers, COGWA's ministers, the time now, and the night-before reminder's time.
  services: () => st.feastSvcs || [],
  checkIns: () => st.feel || [],
  saveFeel: (data) => hvIo.save('feel', null, data),
  removeFeel: (id) => hvIo.remove('feel', id),
  studyEntries: () => st.study || [],
  mySpeakers: () => st.mySpeakers || {},
  saveSpeaker: (id, data) => studyIo.save('speakers', id, data),
  loadCogwa: () => import('../core/cogwa.js'),
  now: () => new Intl.DateTimeFormat('en-GB', { timeZone: zone(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()),
  svcRemind: () => svcRemindTime(),
  // Services all year (0.71.0): her usual times, and Bible study's congregations.
  svcUsual: () => st.settings?.svcUsual || [],
  async setSvcUsual(v) { if (!st.settings) return; st.settings.svcUsual = v; await store.saveSettings(st.settings); remindersChanged(); },
  myCongs: () => st.myCongs || {},
  name: () => st.settings?.name || '',
  async setSvcRemind(v) { if (!st.settings) return; st.settings.svcRemind = v; await store.saveSettings(st.settings); remindersChanged(); },
  titheReady: () => !!st.titheSetup,
  feastCats: (year) => feastCatsOf(year),
  titheCash: () => titheEnvelopes().map((e) => ({ id: e.id, name: e.name })),
  addTitheExpense: (x) => addTitheExpense(x),
  titheExpense: (id) => titheExpenseInfo(id),
  removeTitheExpense: (id) => removeTitheExpense(id),
  async cashIn(envId, { date, amount, note }, id) {
    const env = (st.cash || []).find((r) => r.id === envId);
    if (env) await addMove(env, { env: env.id, date, at: Date.now(), amount, note, from: { feastBack: id } }, { id });
  },
  async cashDrop(id) { const m = await removeMove(id); return m ? async () => restoreMove(m) : null; },
  // Everyone in People (People P2, Jen, Dec 4), and a name for a person id or (saved before) a contact id.
  people: () => ppl.personChoices(st.people, st.contacts),
  contactName: (id) => ppl.personName(st.people || [], st.contacts || [], id) || contactName(id),
  // Families (F1): a whole family can be one line of a shared cost, and a split by people counts heads.
  families: () => st.families || [],
  peopleAll: () => st.people || [], // with data.name (records.js relinkPeople)
  birthdays: () => bdaysLinked(), // each with the contact it is, through its person (core/people.js)
  started: (x, id = x?.id) => store.startFrom(x, id), // a form opened on a record: its save starts from this version
  async save(table, id, data, from) {
    const key = TABLE_KEY[table];
    id = await store.put(table, data, id ? { id, from } : {});
    st[key] = [...(st[key] || []).filter((r) => r.id !== id), { id, table, data }];
    if (['feast_trips', 'feast_stays', 'services'].includes(table)) remindersChanged(); // the night-before reminders follow the trip's days and the services
    return id;
  },
  async remove(table, id) { await store.remove(id); const key = TABLE_KEY[table]; st[key] = (st[key] || []).filter((r) => r.id !== id); if (table === 'services') remindersChanged(); },
  // Someone new is a person in People, not a contact (People P2, as a family's Add someone new).
  addPerson: (name) => addPersonOnly(ppl.personRecord(name)),
  go: (screen) => set({ screen, msg: '' }),
  render: () => render(),
  toast: (t) => toast(t),
  undo: (t, fn, files) => offerUndo(t, fn, { files: files || [] }),
  today: () => today(),
  canEdit: () => canEdit(),
  openDay: (iso) => { st.calView = 'month'; st.calDay = iso; st.calMonth = iso.slice(0, 7); set({ screen: 'calendar', msg: '' }); },
  // Feast money (0.59.0): its page, and the pages it opens.
  money: (year) => feastMoneyOf(year),
  openTithes: () => set({ screen: 'tithes', msg: '' }),
  openFeastPlan: () => set({ screen: 'feastPlan', msg: '' }),
  openAccount: (id) => { st.bankTab = 'bank'; st.bankOpen = id; set({ screen: 'balances', msg: '' }); },
  openEnvelope: (id) => { st.envId = id; st.envMv = null; st.envBack = 'feastMoney'; set({ screen: 'envPage', msg: '' }); },
  // The journal (0.62.0): its entries, and their photos (shrunk to 1,200 px, locked and kept like receipt photos).
  journal: () => st.feastJournal || [],
  async photo() { const f = await addFile('photo', 1200); return f ? { id: f.id, kind: 'photo' } : null; },
  fileHtml: (file, title) => fileBtn(file, st.screen, title, 'See it'),
  dropFile: (file) => { if (file?.id) store.removeFile(file.id).catch(() => {}); },
  photoUrl: (file) => photoUrl(file),
};
// A journal photo's picture for the page and the print: fetched and unlocked the first time, then
// drawn again. Kept in st, so it's gone when Lifehack locks.
function photoUrl(file) {
  if (!file?.id) return '';
  const pics = (st.fPics ||= {});
  if (file.id in pics) return pics[file.id];
  pics[file.id] = '';
  (async () => {
    try {
      const bytes = await store.getFile(file.id, API_URL, await store.getMeta('token'));
      if (bytes && st.fPics === pics) { pics[file.id] = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })); render(); } else delete pics[file.id];
    } catch { delete pics[file.id]; }
  })();
  return '';
}
// The night before a Feast day (0.61.0): '19:00' unless she changed it, '' when off.
export const svcRemindTime = () => (st.settings?.svcRemind ?? '19:00');
// Its pushes, for settings.js's list: the coming (or current) Feast trip's evenings.
const tripNow = () => { const y = fcore.feastYearNow(today()); return fcore.tripDays(y, fcore.tripOf(st.feastTrips || [], y), st.feastStays || [], feastIo.timeOff(y)); };
export const feastPushes = (tz) => fcore.planPushes(tripNow(), svcRemindTime(), today(), tz);
export const tripDaysNow = () => tripNow()?.days || []; // the days that reminder covers (services.js)
// A night-before reminder tapped (…/#plan=2027-10-18): that day on the planner.
export function openPlanDay(iso) {
  st.feastYear = Number(iso.slice(0, 4)); st.fDay = iso; st.fCard = { year: st.feastYear, day: iso };
  set({ screen: 'feastDay', msg: '' });
}
// For the rest of the app: More's tile and the calendar's rows.
export const holyTile = () => holyTileText(feastIo);
export const feastRows = (iso, showDay = false) => feastRowsOn(feastIo, iso, showDay ? dayLabel(iso) : '');
export const feastCount = (iso) => feastCountOn(feastIo, iso);
// Typing in a Feast box (app.js's input listener). True if it was one.
export const feastTyped = (e) => feastInput(e, feastIo);

const draw = (title, inner, back) => withMenu(title, 'sunset', inner, back);
export const section = {
  load: loadFeast,
  screens: {
    holy: { tab: 'more', draw: () => draw('Holy Days', holyHtml(feastIo), 'more') },
    feast: { tab: 'more', draw: () => draw(feastTitle(feastIo), feastHtml(feastIo), 'holy') },
    feastSite: { tab: 'more', draw: () => draw('Feast site', feastSiteHtml(feastIo), 'feast') },
    feastStays: { tab: 'more', draw: () => draw('Where I’m staying', staysHtml(feastIo), 'feast') },
    feastStay: { tab: 'more', draw: () => draw(st.fStay?.id ? 'Change where you’re staying' : 'Where you’re staying', stayEditHtml(feastIo), 'feastStays') },
    feastPlaces: { tab: 'more', draw: () => draw(placesTitle(feastIo), placesHtml(feastIo), 'feast') },
    feastPlace: { tab: 'more', draw: () => draw(st.fPlace?.id ? 'Change it' : placesTitle(feastIo), placeEditHtml(feastIo), 'feastPlaces') },
    feastFriends: { tab: 'more', draw: () => draw('Friends going', friendsHtml(feastIo), 'feast') },
    feastFriend: { tab: 'more', draw: () => draw(st.fFriend?.id ? 'Change a friend' : 'Add a friend', friendEditHtml(feastIo), 'feastFriends') },
    feastPast: { tab: 'more', draw: () => draw('Past Feasts', pastHtml(feastIo), 'holy') },
    feastShared: { tab: 'more', draw: () => draw('Shared costs', sharedHtml(feastIo), 'feast') },
    feastSharedEdit: { tab: 'more', draw: () => draw(sharedEditTitle(feastIo), sharedEditHtml(feastIo), 'feastShared') },
    feastBack: { tab: 'more', draw: () => draw('Paid me back', backHtml(feastIo), 'feastShared') },
    feastGift: { tab: 'more', draw: () => draw(giftTitle(feastIo), giftHtml(feastIo), 'feastShared') },
    feastGiftPay: { tab: 'more', draw: () => draw('Paid them back', giftPayHtml(feastIo), 'feastShared') },
    feastMoney: { tab: 'more', draw: () => draw(feastMoneyTitle(feastIo), feastMoneyHtml(feastIo), 'feast') },
    feastLog: { tab: 'more', draw: () => draw(feastLogTitle(feastIo), feastLogHtml(feastIo), st.fLog?.back || 'feastMoney') },
    feastHow: { tab: 'more', draw: () => draw('How was it?', feastHowHtml(feastIo), st.fHowBack || 'feastPlaces') },
    feastReport: { tab: 'more', draw: () => draw('Feast report', feastReportHtml(feastIo), 'feastMoney') },
    feastDay: { tab: 'more', draw: () => draw(feastDayTitle(feastIo), feastDayHtml(feastIo), 'feast') },
    feastPlanEdit: { tab: 'more', draw: () => draw(planEditTitle(feastIo), planEditHtml(feastIo), st.fPlanBack || 'feastDay') },
    feastTripEdit: { tab: 'more', draw: () => draw('Leaving and back home', tripEditHtml(feastIo), 'feast') },
    // The Feast's services (0.61.0).
    feastSvcs: { tab: 'more', draw: () => draw(svcsTitle(feastIo), svcsHtml(feastIo), 'feast') },
    feastSvc: { tab: 'more', draw: () => draw(svcTitle(feastIo), svcHtml(feastIo), st.fSvc?.back || 'feastSvcs') },
    feastSvcTimes: { tab: 'more', draw: () => draw('Service times', svcTimesHtml(feastIo), st.fSvcT?.back || 'feastSvcs') },
    feastSvcPaste: { tab: 'more', draw: () => draw('Paste the speaker list', svcPasteHtml(feastIo), 'feastSvcs') },
    // The journal and the print (0.62.0).
    feastJournal: { tab: 'more', draw: () => draw(journalTitle(feastIo), journalHtml(feastIo), 'feast') },
    feastJournalEdit: { tab: 'more', draw: () => draw(journalEditTitle(feastIo), journalEditHtml(feastIo), st.fJour?.back || 'feastJournal') },
    feastPrint: { tab: 'more', draw: () => draw(feastPrintTitle(feastIo), feastPrintHtml(feastIo), st.fPrint?.back || 'feast') },
  },
  // Every tap goes to the shared handler.
  taps: Object.fromEntries([...feastTapNames.map((name) => [name, (b) => feastAct(name, b.dataset, feastIo)]), ...feastMoneyTapNames.map((name) => [name, (b) => feastMoneyAct(name, b.dataset, feastIo)]), ...plannerTapNames.map((name) => [name, (b) => plannerAct(name, b.dataset, feastIo)]), ...svcTapNames.map((name) => [name, (b) => svcAct(name, b.dataset, feastIo)]), ...journalTapNames.map((name) => [name, (b) => journalAct(name, b.dataset, feastIo)])]),
  edits: [...feastEditTaps, ...feastMoneyEditTaps, ...plannerEditTaps, ...svcEditTaps, ...journalEditTaps],
};
