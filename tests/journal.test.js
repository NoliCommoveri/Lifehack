// The Feast journal and the print (version 0.62.0, docs/FEAST-PLANNER-PLAN.md, session P3): the rules
// in core/feast.js, and the screens with the real section file and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as fc from '../public/js/core/feast.js';
import { filesOf } from '../public/js/core/photos.js';

const r = (id, data) => ({ id, data });
// The 2027 Feast: Sat 10/16 through the Last Great Day, Sat 10/23.

test('an entry: a day she was there and not after today, words or a photo, up to 6 photos', () => {
  const days = fc.tripDays(2027, null, []).days;
  assert.match(fc.cleanJournal({ date: '2027-10-30', text: 'x' }, 2027, days, '2027-12-01').error, /day you were there/);
  assert.match(fc.cleanJournal({ date: '2027-10-20', text: 'x' }, 2027, days, '2027-10-18').error, /day you were there/);
  assert.match(fc.cleanJournal({ date: '2027-10-18', text: '  ' }, 2027, days, '2027-10-18').error, /few words or add a photo/);
  const photos = Array.from({ length: 8 }, (_, i) => ({ id: 'p' + i, kind: 'photo', extra: 1 }));
  const e = fc.cleanJournal({ date: '2027-10-18', at: '20:40', text: ' After services \r\nthe beach ', photos }, 2027, days, '2027-10-18').data;
  assert.deepEqual([e.year, e.date, e.at, e.text, e.photos.length, e.photos[0]], [2027, '2027-10-18', '20:40', 'After services \nthe beach', 6, { id: 'p0', kind: 'photo' }]);
  assert.equal(fc.cleanJournal({ date: '2027-10-18', photos: [{ id: 'a' }] }, 2027, days, '2027-10-18').data.at, '12:00');
  assert.deepEqual(filesOf('feast_journal', e), ['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
});

test('several entries a day in the order written; the tile line; the days she can write about, newest first', () => {
  const list = [r('a', { year: 2027, date: '2027-10-18', at: '21:00' }), r('b', { year: 2027, date: '2027-10-18', at: '08:40' }), r('c', { year: 2027, date: '2027-10-16', at: '20:00' }), r('d', { year: 2026, date: '2026-09-28', at: '20:00' })];
  assert.deepEqual(fc.journalOn(list, '2027-10-18').map((x) => x.id), ['b', 'a']);
  assert.equal(fc.journalLine(list, 2027), '3 entries · 2 days');
  assert.equal(fc.journalLine(list, 2026), '1 entry · 1 day');
  assert.equal(fc.journalLine(list, 2025), 'Write about your Feast');
  const t = fc.tripDays(2027, null, []);
  assert.deepEqual(fc.journalDays(t, '2027-10-18'), ['2027-10-18', '2027-10-17', '2027-10-16']);
  assert.deepEqual(fc.journalDays(t, '2027-09-01'), []);
  assert.equal(fc.journalStart(t, '2027-12-01'), '2027-10-23');
  assert.deepEqual([fc.printKindFor(t, '2027-10-18'), fc.printKindFor(t, '2027-10-24')], ['carry', 'feast']);
});

test('what’s already known about a day: How I feel, the services and sermon, where they ate, what they did, spent, who paid', () => {
  const look = { place: (id) => ({ p1: 'The Crab Shack', p2: 'Dino Mini Golf' }[id] || ''), stay: () => 'Hampton Inn', friend: () => '', recipe: () => '', who: (k, n) => n };
  const places = [r('p1', { year: 2027, kind: 'eat', name: 'The Crab Shack', went: '2027-10-18', starsUs: 5, ate: [{ who: 'Me', what: 'Prime rib' }] }), r('p3', { year: 2027, kind: 'eat', name: 'Sunrise Café', went: '2027-10-18', starsUs: null, ate: [] }), r('p4', { year: 2027, kind: 'do', name: 'Shell Island', went: '2027-10-18', did: 'The dolphin boat' })];
  const plans = [r('x', { slot: 'dinner', at: 'place', place: 'p1' }), r('y', { slot: 'other', at: 'words', words: 'Beach' })];
  const services = [{ id: 'svc-2027-10-18-1', time: '10:00', speaker: { id: 's', title: 'Mr.', first: 'Gary', last: 'Black' }, speakerText: '', status: 'went' }];
  const sermons = { 'svc-2027-10-18-1': { data: { title: 'Living in booths' } } };
  const checkIns = [{ date: '2027-10-18', time: '09:00', mood: 4, sick: true, symptoms: ['headache'] }];
  const gifts = [r('g', { on: '2027-10-18', name: 'Jen', key: 'c:Jen', what: 'Dinner at the Crab Shack', amount: 64 }), r('g2', { on: '2027-10-19', name: 'Ashley', what: 'Lunch' })];
  const out = fc.journalKnown({ date: '2027-10-18', checkIns, services, sermons, plans, places, spent: 112.5, gifts, look }).map((l) => l.text);
  assert.deepEqual(out, ['How you felt: 🙂 Good · Headache', '10:00 am service · Mr. Gary Black · Went · Sermon: Living in booths', 'Dinner · The Crab Shack · 5★ · Me: Prime rib', 'Beach',
    'Did Shell Island · The dolphin boat', 'Ate at Sunrise Café', 'Spent $112.50', 'Jen paid for Dinner at the Crab Shack ($64)']);
  assert.deepEqual(fc.journalKnown({ date: '2027-10-19', look }), []);
});

// ---- the screens, with the real section file and store ----
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], querySelector: () => null, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
const ui = await import('../public/js/screens/ui.js');
const { st, router } = ui;
const feast = await import('../public/js/screens/feast.js');
const view = await import('../public/js/screens/feastview.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));
const tap = (act, data = {}) => feast.section.taps[act]({ dataset: data });
const type = (key, value) => feast.feastTyped({ target: { dataset: { ff: key }, value } });
// Last year's Feast, so every day of it has come.
const Y = fc.feastYearNow(ui.today()) - 1, F = fc.feastDays(Y);
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'feast', feastYear: Y, helper: false, editing: false, firstRun: false, settings: {}, contacts: [], feastTrips: [], feastStays: [], feastPlaces: [], feastFriends: [], feastShared: [], feastBacks: [], feastGifts: [], feastPlans: [], feastSvcs: [], feastJournal: [],
    titheSetup: { since: ui.today(), secondNow: 1000, firstPaid: 0, counted: [] }, plans: {}, titheExp: [], cash: [], cashMoves: [], bankLinks: {}, paychecks: {}, ...patch });
}

test('the Journal tile, Log journal entry on a day of the planner, two entries a day, changed and removed with Undo', async () => {
  reset();
  let html = view.feastHtml(feast.feastIo);
  assert.match(html, /Journal<\/span><span class="small">Write about your Feast/);
  assert.match(html, /Your Feast journal · nothing written yet/);
  await tap('fDayOpen', { d: F.days[2] });
  html = view.feastDayHtml(feast.feastIo);
  assert.match(html, /Journal[\s\S]*How was the day\?[\s\S]*Log journal entry/);
  await tap('fjNew', { d: F.days[2] });
  assert.equal(st.screen, 'feastJournalEdit');
  assert.equal(st.fJour.date, F.days[2]);
  await tap('fjSave');
  assert.match(st.fMsg, /few words or add a photo/);
  type('jText', 'After services, the beach.');
  st.fJour.at = '13:05';
  await tap('fjSave');
  assert.equal(st.screen, 'feastDay');
  assert.match(st.undo.text, /Saved your entry for/);
  await tap('fjNew', { d: F.days[2] });
  type('jText', 'Dinner with Jen.');
  st.fJour.at = '20:40';
  await tap('fjSave');
  assert.equal(st.feastJournal.length, 2);
  html = view.feastDayHtml(feast.feastIo);
  assert.match(html, /1:05 pm[\s\S]*After services, the beach\.[\s\S]*8:40 pm[\s\S]*Dinner with Jen\./);
  assert.match(view.feastHtml(feast.feastIo), /2 entries · 1 day/);
  // Change one to an earlier day, then remove it, with Undo.
  const id = st.feastJournal.find((x) => x.data.at === '20:40').id;
  await tap('fjOpen', { id });
  assert.match(view.journalEditHtml(feast.feastIo), /Change|Which day\?[\s\S]*Remove/);
  await tap('fjDay', { v: F.days[1] });
  await tap('fjSave');
  assert.equal(st.feastJournal.find((x) => x.id === id).data.date, F.days[1]);
  await tap('fjOpen', { id });
  await tap('fjRemove');
  assert.equal(st.feastJournal.length, 1);
  await st.undo.fn();
  assert.equal(st.feastJournal.length, 2);
  // The tile: the whole Feast, newest day first, each day with Log journal entry.
  await tap('fJournal');
  assert.equal(st.screen, 'feastJournal');
  html = view.journalHtml(feast.feastIo);
  assert.ok(html.indexOf('After services') < html.indexOf('Dinner with Jen'));
  assert.equal((html.match(/data-act="fjNew"/g) || []).length, fc.tripDays(Y, null, []).days.length);
  // A helper only looks.
  st.helper = true;
  html = view.journalHtml(feast.feastIo);
  assert.doesNotMatch(html, /data-act="fjNew"|data-act="fjOpen"/);
  assert.match(html, /After services/);
});

test('photos: up to 6, taken off with Undo kept until the Undo is gone; Cancel lets new ones go', async () => {
  reset();
  let n = 0; const dropped = [];
  const io = { ...feast.feastIo, photo: async () => ({ id: 'ph' + (++n), kind: 'photo' }), dropFile: (f) => dropped.push(f.id), photoUrl: () => '', fileHtml: () => '' };
  st.screen = 'feastJournal';
  await view.journalAct('fjNew', { d: F.days[0] }, io);
  for (let i = 0; i < 7; i++) await view.journalAct('fjPhoto', {}, io);
  assert.equal(st.fJour.photos.length, 6);
  assert.doesNotMatch(view.journalEditHtml(io), /Add a photo/);
  await view.journalAct('fjPhotoOff', { i: '5' }, io);
  assert.deepEqual(dropped, ['ph6']);
  await view.journalAct('fjSave', {}, io);
  const rec = st.feastJournal[0];
  assert.deepEqual([rec.data.text, rec.data.photos.length], ['', 5]);
  assert.match(view.journalHtml(io), /class="jpics"[\s\S]*Photo/);
  // Changing it: one taken off waits on the Undo bar (so Undo brings it back); a new one, cancelled, goes.
  await view.journalAct('fjOpen', { id: rec.id }, io);
  await view.journalAct('fjPhotoOff', { i: '0' }, io);
  assert.deepEqual(dropped, ['ph6']);
  await view.journalAct('fjSave', {}, io);
  assert.deepEqual(st.undo.files, ['ph1']);
  await view.journalAct('fjOpen', { id: rec.id }, io);
  await view.journalAct('fjPhoto', {}, io);
  await view.journalAct('fjCancel', {}, io);
  assert.deepEqual(dropped, ['ph6', 'ph7']);
});

test('Print: the plan to carry before and during, the whole Feast after, one page a day with the journal and the money last', async () => {
  reset({ feastStays: [r('fs', { year: Y, name: 'Hampton Inn', address: '15525 Front Beach Rd', phone: '(850) 555-0175', checkIn: F.start, checkOut: F.end, confirm: 'HX4821', cost: null, booked: true, note: '', onCal: false })] });
  await feast.feastIo.save('feast_trips', fc.feastTripId(Y), { year: Y, site: 'Panama City Beach, Florida', svc: { every: '10:00', holy: '' } });
  await feast.feastIo.save('feast_plans', null, { year: Y, date: F.days[1], slot: 'dinner', at: 'words', place: '', stay: '', friend: '', recipe: '', words: 'Crab Shack', time: '18:30', until: '', who: ['me'], cost: null, where: '', note: '' });
  await feast.feastIo.save('feast_journal', null, { year: Y, date: F.days[1], at: '21:00', text: 'A good day.', photos: [] });
  await tap('fPrint');
  assert.equal(st.screen, 'feastPrint');
  assert.equal(st.fPrint.what, 'feast');
  let html = view.feastPrintHtml(feast.feastIo);
  assert.match(html, /Feast of Tabernacles[\s\S]*Panama City Beach, Florida[\s\S]*Stayed at Hampton Inn[\s\S]*1 entry · 1 day/);
  assert.equal((html.match(/fpday/g) || []).length, fc.tripDays(Y, null, st.feastStays).days.length + 1); // a page a day, and the money
  assert.match(html, /Dinner · Crab Shack[\s\S]*A good day\.[\s\S]*Planned and spent/);
  await tap('fprWhat', { v: 'carry' });
  html = view.feastPrintHtml(feast.feastIo);
  assert.match(html, /Where you’re staying[\s\S]*15525 Front Beach Rd[\s\S]*\(850\) 555-0175[\s\S]*Confirmation HX4821/);
  assert.match(html, /10:00 am<\/span><br>Service[\s\S]*6:30 pm<\/span><br>Dinner · Crab Shack/);
  assert.doesNotMatch(html, /A good day|Planned and spent/);
  await tap('fPrintBack');
  assert.equal(st.screen, 'feast');
});
