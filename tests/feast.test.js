// Holy Days and the Feast trip (H1, docs/HOLY-DAYS-PLAN.md): the rules with core/feast.js, the
// screens with the real section file and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as fc from '../public/js/core/feast.js';

test('a Feast year: its eight days, how far off, and the coming holy days', () => {
  const f = fc.feastDays(2027);
  assert.deepEqual([f.start, f.end, f.days.length], ['2027-10-16', '2027-10-23', 8]);
  assert.equal(fc.feastYearNow('2026-12-02'), 2027);
  assert.equal(fc.feastYearNow('2026-10-03'), 2026);
  assert.equal(fc.feastWhenText(f, '2027-10-15'), 'Starts tomorrow');
  assert.equal(fc.feastWhenText(f, '2027-10-18'), 'Day 3 of 8');
  assert.equal(fc.feastWhenText(f, '2027-10-24'), 'Over');
  assert.equal(fc.feastDatesText(f), 'Sat 10/16 to Sat 10/23/2027');
  const c = fc.comingHolyDays('2026-12-02');
  assert.equal(c.length, 8);
  assert.deepEqual([c[0].key, c[0].date, c[7].key], ['passover', '2027-04-21', 'lgd']);
});

test('what she types: only the name is needed; dates, cost and the day she went are checked', () => {
  assert.match(fc.cleanStay({ name: ' ' }, 2027).error, /Type where/);
  assert.match(fc.cleanStay({ name: 'Inn', cost: 'abc' }, 2027).error, /dollars/);
  assert.match(fc.cleanStay({ name: 'Inn', checkIn: '2027-10-16', checkOut: '2027-10-15' }, 2027).error, /Check out/);
  assert.deepEqual(fc.cleanStay({ name: ' Hampton  Inn ', cost: '$1,240' }, 2027).data, { year: 2027, name: 'Hampton Inn', address: '', phone: '', checkIn: '', checkOut: '', confirm: '', cost: 1240, booked: false, note: '', onCal: false });
  assert.match(fc.cleanPlace({ name: 'X', went: '2026-12-05' }, 2027, '2026-12-04').error, /after today/);
  assert.equal(fc.cleanPlace({ name: 'Crab Shack', link: 'crabshack.example' }, 2027, '2026-12-04').data.link, 'https://crabshack.example');
  assert.match(fc.cleanPlace({ kind: 'do' }, 2027, '2026-12-04').error, /Dino Mini Golf/);
  assert.match(fc.cleanFriend({}, 2027).error, /Pick who/);
  assert.deepEqual(fc.cleanFriend({ personId: 'p1', name: 'Beth', sameSite: false, site: 'Branson' }, 2027).data, { year: 2027, personId: 'p1', name: 'Beth', site: 'Branson', note: '' });
  // Who a friend is: their person, or (saved before People P2) their contact.
  assert.equal(fc.friendRef({ contactId: 'c1' }), 'c1'); assert.equal(fc.friendRef({ personId: 'p1', contactId: 'c1' }), 'p1');
});

test('lists: places not been to first, friends by site, past years, last year\'s leftovers, the calendar\'s rows', () => {
  const r = (id, data) => ({ id, data });
  const places = [r('a', { year: 2027, kind: 'eat', name: 'Zed', day: '', went: '' }), r('b', { year: 2027, kind: 'eat', name: 'Alpha', day: '2027-10-17', went: '' }), r('c', { year: 2027, kind: 'eat', name: 'Went', went: '2027-10-18' }),
    r('d', { year: 2026, kind: 'eat', name: 'Left', went: '' }), r('e', { year: 2026, kind: 'do', name: 'Done', went: '2026-09-29' })];
  const p = fc.placesOf(places, 2027, 'eat');
  assert.deepEqual([p.todo.map((x) => x.id), p.went.map((x) => x.id)], [['b', 'a'], ['c']]);
  assert.deepEqual(fc.leftFrom(places, 2027).map((x) => x.id), ['d']);
  const friends = [r('f1', { year: 2027, contactId: 'p1', name: 'Old name', site: '' }), r('f2', { year: 2027, contactId: null, name: 'Sue', site: 'Branson' }), r('f3', { year: 2026, name: 'Past', site: '' })];
  const g = fc.friendsOf(friends, 2027, (id) => (id === 'p1' ? 'Beth' : ''));
  assert.deepEqual([g.mine.map((x) => x.who), g.others.map((x) => [x.site, x.list.map((y) => y.who)]), g.count], [['Beth'], [['Branson', ['Sue']]], 2]);
  const trips = [r(fc.feastTripId(2026), { year: 2026, site: 'Panama City Beach' })], stays = [r('s1', { year: 2026, name: 'Hampton Inn', checkIn: '2026-09-25', checkOut: '2026-10-04', onCal: true, confirm: 'HX1' })];
  assert.deepEqual(fc.pastYears([trips, stays, places, friends], 2027), [2026]);
  assert.equal(fc.pastLine(2026, trips, stays), '2026 · Panama City Beach · Hampton Inn');
  assert.deepEqual(fc.addableYears([trips], 2027), [2025, 2024, 2023, 2022]);
  assert.deepEqual(fc.stayRowsOn(stays, '2026-09-25').map((x) => [x.title, x.sub]), [['Check in: Hampton Inn', 'Confirmation HX1']]);
  assert.equal(fc.stayRowsOn([r('s2', { ...stays[0].data, onCal: false })], '2026-09-25').length, 0);
});

// ---- the screens, with the real section file and store ----
globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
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
function reset(patch = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'holy', helper: false, editing: false, firstRun: false, settings: {}, contacts: [{ id: 'p1', table: 'contacts', data: { name: 'Cousin Beth', kind: 'person' } }],
    people: [{ id: 'pp1', table: 'people', data: { first: 'Cousin Beth', last: '', name: 'Cousin Beth', also: [], contactId: 'p1' } }, { id: 'pp2', table: 'people', data: { first: 'Grandma Jo', last: '', name: 'Grandma Jo', also: [], contactId: null } }], feastTrips: [], feastStays: [], feastPlaces: [], feastFriends: [], ...patch });
}

test('the Feast trip on her phone: a site, where she\'s staying, We went on an earlier day, a friend, and Remove with Undo', async () => {
  reset();
  const y = fc.feastYearNow(ui.today());
  assert.match(view.holyHtml(feast.feastIo), /Where will you keep the Feast\?[\s\S]*Your Feast trip[\s\S]*Coming holy days/);
  await tap('feastOpen', { y: String(y) });
  assert.equal(st.screen, 'feast');
  await tap('fSite'); type('feastSite', 'Branson, Missouri'); await tap('fSiteSave');
  assert.deepEqual((await storeM.all('feast_trips')).map((r) => [r.id, r.data.site]), [[fc.feastTripId(y), 'Branson, Missouri']]);
  await tap('fStays'); await tap('fStayNew');
  st.screen = 'feastStay'; type('name', 'Chateau'); type('cost', '980'); await tap('fStayCal', { v: '1' }); await tap('fStaySave');
  const stay = (await storeM.all('feast_stays'))[0].data;
  assert.deepEqual([stay.name, stay.cost, stay.onCal, stay.checkIn], ['Chateau', 980, true, fc.feastDays(y).start]);
  assert.equal(feast.feastCount(stay.checkIn), 1);
  // A place, then We went on an earlier day.
  await tap('fEat'); await tap('fPlaceNew'); st.screen = 'feastPlace'; type('name', 'Crab Shack'); await tap('fPlaceSave');
  const id = st.feastPlaces[0].id, earlier = ui.today().slice(0, 8) + '01';
  await tap('fWent', { id }); type('wentOn', earlier); await tap('fWentSave');
  assert.equal(st.feastPlaces[0].data.went, earlier);
  // A friend from People (People P2: everyone, in her contacts or not), at another site.
  await tap('fFriends'); await tap('fFriendNew'); st.screen = 'feastFriend';
  st.fFind = 'jo'; assert.match(view.whoListHtml(feast.feastIo), /data-act="fWho" data-id="pp2">Grandma Jo/);
  st.fFind = 'Aunt May'; assert.match(view.whoListHtml(feast.feastIo), /Add Aunt May to People/);
  st.fFind = '';
  await tap('fWho', { id: 'pp1' }); await tap('fFriendSite', { v: '' }); type('site', 'Panama City Beach'); await tap('fFriendSave');
  assert.deepEqual((await storeM.all('feast_friends')).map((r) => [r.data.personId, r.data.site]), [['pp1', 'Panama City Beach']]);
  assert.match(view.friendsHtml(feast.feastIo), /At Panama City Beach[\s\S]*Cousin Beth/);
  // Remove, then Undo puts it back.
  await tap('fStayOpen', { id: st.feastStays[0].id }); await tap('fStayRemove');
  assert.equal((await storeM.all('feast_stays')).length, 0);
  await st.undo.fn();
  assert.equal((await storeM.all('feast_stays')).length, 1);
});

test('a helper phone that\'s only looking sees the trip but can\'t change it', () => {
  reset({ helper: true, editing: false, feastTrips: [{ id: fc.feastTripId(2027), data: { year: 2027, site: 'Branson' } }], feastStays: [{ id: 's1', data: { year: 2027, name: 'Inn', booked: true } }] });
  st.feastYear = 2027;
  assert.doesNotMatch(view.feastHtml(feast.feastIo), /data-act="fSite"/);
  assert.doesNotMatch(view.staysHtml(feast.feastIo), /fStayNew|fStayOpen/);
  assert.ok(feast.section.edits.includes('fStaySave'));
});

// ---- Places to eat and things to do (Jen, Dec 2): cuisine or category, costs, stars, menu items
// with their days, who ate what, and finding a place by them ----
test('a place: cuisine, costs, stars and menu items are cleaned; who ate what only once they went', () => {
  const r = fc.cleanPlace({ name: 'Crab Shack', cat: ' Seafood ', costAdult: '$28', costKid: '12.5', starsThem: '4.63', starsUs: 5,
    items: [{ name: ' Prime  rib ', days: [6, 5, 5, 9] }, { name: '' }, { name: 'Painkiller', days: [0, 1, 2, 3, 4, 5, 6] }], ate: [{ who: 'Me', what: 'Prime rib' }, { who: '', what: '' }] }, 2027, '2026-12-02').data;
  assert.deepEqual([r.cat, r.costAdult, r.costKid, r.starsThem, r.starsUs], ['Seafood', 28, 12.5, 4.6, 5]);
  assert.deepEqual(r.items, [{ name: 'Prime rib', days: [5, 6] }, { name: 'Painkiller', days: [] }]);
  assert.deepEqual(r.ate, [], 'not been yet: no who ate what');
  assert.deepEqual(fc.cleanPlace({ name: 'X', went: '2026-12-01', ate: [{ who: 'Jen', what: 'Fish tacos' }, { who: ' ', what: '' }] }, 2027, '2026-12-02').data.ate, [{ who: 'Jen', what: 'Fish tacos' }]);
  assert.deepEqual(fc.cleanPlace({ name: 'X', kind: 'do', went: '2026-12-01', ate: [{ who: 'Jen', what: 'x' }] }, 2027, '2026-12-02').data.ate, []);
  assert.match(fc.cleanPlace({ name: 'X', costKid: 'abc' }, 2027, '2026-12-02').error, /like 12/);
  const none = fc.cleanPlace({ name: 'X' }, 2027, '2026-12-02').data;
  assert.deepEqual([none.cat, none.costAdult, none.costKid, none.starsThem, none.starsUs, none.items], ['', null, null, null, null, []]);
  assert.equal(fc.placeLine({ cat: 'Seafood', starsThem: 4.6, starsUs: 5, costAdult: 28, costKid: 12.5, where: 'Pier' }), 'Seafood · Others 4.6★ · Us 5★ · About $28 adult, $12.50 kid · Pier');
  assert.equal(fc.costText({ costKid: 8 }), 'About $8 kid');
  assert.equal(fc.itemsLine([{ name: 'Painkiller', days: [] }, { name: 'Prime rib', days: [5, 6] }]), 'Painkiller (every day) · Prime rib (Fri, Sat)');
  assert.equal(fc.ateLine([{ who: 'Me', what: 'Prime rib' }, { who: 'Jen', what: '' }]), 'Me: Prime rib · Jen');
});

test('finding a place: by menu item, the day it is served, cuisine; sorting by cost and stars', () => {
  const r = (id, data) => ({ id, data: { kind: 'eat', day: '', ...data } });
  const list = [r('a', { name: 'Crab Shack', cat: 'Seafood', costAdult: 28, starsUs: 5, items: [{ name: 'Painkiller', days: [] }, { name: 'Prime rib', days: [5, 6] }] }),
    r('b', { name: 'Willy’s', cat: 'Bar and grill', costAdult: 22, starsThem: 4.2, items: [{ name: 'painkiller', days: [] }] }),
    r('c', { name: 'Sunrise', cat: 'Breakfast', costKid: 8, items: [] }), r('d', { name: 'Zed', items: [] })];
  assert.deepEqual(fc.placeFilters(list), { items: ['Painkiller', 'Prime rib'], cats: ['Bar and grill', 'Breakfast', 'Seafood'] });
  const ids = (l) => l.map((x) => x.id);
  assert.deepEqual(ids(fc.filterPlaces(list, { item: 'PAINKILLER' })), ['a', 'b']);
  assert.deepEqual(ids(fc.filterPlaces(list, { item: 'Prime rib', day: '5' })), ['a']);
  assert.deepEqual(ids(fc.filterPlaces(list, { item: 'Prime rib', day: '1' })), []);
  assert.deepEqual(ids(fc.filterPlaces(list, { day: '1' })), ['a', 'b'], 'a weekday alone: something they want is served that day');
  assert.deepEqual(ids(fc.filterPlaces(list, { cat: 'breakfast' })), ['c']);
  assert.deepEqual(ids(fc.filterPlaces(list, {})), ['a', 'b', 'c', 'd']);
  assert.deepEqual(fc.matchingItems(list[0].data, { day: '1' }).map((x) => x.name), ['Painkiller']);
  assert.deepEqual(ids(fc.sortPlaces(list, 'cost')), ['c', 'b', 'a', 'd']);
  assert.deepEqual(ids(fc.sortPlaces(list, 'stars')), ['a', 'b', 'c', 'd']);
  assert.deepEqual(fc.catChoices(list.map((x) => ({ ...x, data: { ...x.data } })), 'eat').slice(0, 4), ['Bar and grill', 'Breakfast', 'Seafood', 'Steakhouse']);
  assert.deepEqual(fc.itemChoices(list, 'eat', [{ name: 'painkiller' }]), ['Prime rib']);
});

// ---- Shared costs (H2, Dec 2) ----
test('shared costs: an even split to the cent, typed shares that must add up, what each still owes', () => {
  assert.deepEqual(fc.splitEven(1000, ['me', 'a', 'b']), { me: 333.34, a: 333.33, b: 333.33 });
  assert.deepEqual(fc.splitEven(10, ['a', 'b', 'c']), { a: 3.34, b: 3.33, c: 3.33 });
  assert.equal(fc.sharesLeftText(1200, ['400', '400', '350']), '$50 left to give someone');
  assert.equal(fc.sharesLeftText(300, ['100', '150', '100']), '$50 too much');
  assert.equal(fc.sharesLeftText(300, ['100', '100', '100']), '');
  const today = '2026-12-02', base = { what: 'Hotel', amount: '1200', paidOn: '2026-09-25', people: [{ who: 'p1', name: 'Jen' }, { name: 'Ashley' }] };
  assert.match(fc.cleanShared({ ...base, what: '' }, 2026, today).error, /what it was/);
  assert.match(fc.cleanShared({ ...base, amount: '0' }, 2026, today).error, /how much/);
  assert.match(fc.cleanShared({ ...base, paidOn: '2026-12-05' }, 2026, today).error, /after today/);
  assert.match(fc.cleanShared({ ...base, people: [] }, 2026, today).error, /who you’re splitting/);
  assert.match(fc.cleanShared({ ...base, even: false, amounts: { me: '400', p1: '400', 'n:Ashley': '350' } }, 2026, today).error, /add up to \$1,200: \$50 left/);
  const typed = fc.cleanShared({ ...base, even: false, amounts: { me: '200', p1: '500', 'n:Ashley': '500' } }, 2026, today).data;
  assert.deepEqual(typed.shares.map((x) => [x.key, x.amount]), [['me', 200], ['p1', 500], ['n:Ashley', 500]]);
  const notMe = fc.cleanShared({ ...base, me: false }, 2026, today).data;
  assert.deepEqual(notMe.shares.map((x) => x.amount), [600, 600]);
  const rec = { id: 's1', data: { ...fc.cleanShared(base, 2026, today).data, titheExpense: 't1' } };
  assert.equal(fc.myShare(rec), 400);
  const backs = [{ id: 'b1', data: { shared: 's1', key: 'p1', amount: 400, on: '2026-10-05', to: 'cash', env: 'c1' } }, { id: 'b2', data: { shared: 's1', key: 'n:Ashley', amount: 150, on: '2026-10-06', to: 'own' } }];
  assert.deepEqual(fc.sharedOwed(rec, backs).map((p) => [p.name, p.owed]), [['Jen', 0], ['Ashley', 250]]);
  assert.equal(fc.allBack(rec, backs), false);
  assert.deepEqual(fc.owedTotals([rec], backs, 2026, (id) => (id === 'p1' ? 'Jen' : '')), { total: 250, people: [{ name: 'Ashley', owed: 250 }] });
  assert.equal(fc.owedWho({ people: [{ name: 'Ashley', owed: 1250 }] }), 'Ashley $1,250');
  assert.equal(fc.sharedTileLine({ total: 250 }, 1, 0), 'Owed to you: $250');
  assert.equal(fc.sharedTileLine({ total: 0 }, 1, 0), 'All paid back');
  assert.equal(fc.sharedTileLine({ total: 0 }, 0, 0), 'Would you like to keep track?');
});

test('paybacks: never more than owed, a day not after today, cash needs an envelope; second tithe counts only her share', () => {
  const today = '2026-12-02';
  assert.match(fc.cleanBack({ amount: '500', on: today, to: 'own' }, 400, today).error, /more than they owe \(\$400\)/);
  assert.match(fc.cleanBack({ amount: '100', on: '2026-12-03', to: 'own' }, 400, today).error, /after today/);
  assert.match(fc.cleanBack({ amount: '100', on: today, to: 'cash' }, 400, today).error, /which second tithe cash/);
  assert.deepEqual(fc.cleanBack({ amount: '$400', on: today, to: 'cash', env: 'c1' }, 400, today).data, { amount: 400, on: today, to: 'cash', env: 'c1' });
  const shared = [{ id: 's1', data: { titheExpense: 't1' } }, { id: 's2', data: { titheExpense: null } }];
  const backs = [{ data: { shared: 's1', amount: 400, to: 'cash' } }, { data: { shared: 's1', amount: 300, to: 'account' } }, { data: { shared: 's1', amount: 50, to: 'own' } }, { data: { shared: 's2', amount: 99, to: 'cash' } }];
  assert.deepEqual(fc.titheBacks(shared, backs), { t1: 700 });
  assert.deepEqual(fc.netExpense({ amount: 1200, over: 0, catId: 'lodging' }, 700), { amount: 500, over: 0, catId: 'lodging' });
  assert.deepEqual(fc.netExpense({ amount: 1200, over: 900 }, 700), { amount: 500, over: 500 });
  const e = { amount: 10 }; assert.equal(fc.netExpense(e, 0), e);
  assert.match(fc.cleanGift({ what: 'Dinner' }, 2026, today).error, /who paid/);
  assert.deepEqual(fc.cleanGift({ key: 'n:Jen', name: 'Jen', what: 'Dinner', amount: '', on: '2026-09-28' }, 2026, today).data, { year: 2026, key: 'n:Jen', who: null, name: 'Jen', what: 'Dinner', amount: null, on: '2026-09-28', note: '' });
  const trips = [{ id: fc.feastTripId(2026), data: { year: 2026, people: ['p1', 'n:Ashley'] } }];
  assert.deepEqual(fc.feastPeople(trips, 2027), ['p1', 'n:Ashley'], 'remembered from last year');
  assert.deepEqual(fc.feastPeople([...trips, { id: fc.feastTripId(2027), data: { year: 2027, people: ['p1'] } }], 2027), ['p1']);
});

test('families F2: Going on a family shows its cost and sorts by it; Who ate what and Friends going add a family', async () => {
  globalThis.document.querySelector ||= () => null;
  const ours = async () => (await storeM.all('feast_friends')).filter((r) => /^a\d$/.test(r.data.personId || ''));
  // A family's people are people (People P2), in her contacts or not.
  const P = (id, name, extra = {}) => ({ id, table: 'people', data: { first: name, last: '', also: [], contactId: null, name, ...extra } });
  reset({ contacts: [], people: [P('a1', 'Ashley', { kidAdult: 'adult' }), P('a2', 'David', { kidAdult: 'adult' }), P('a3', 'Caleb', { kidAdult: 'kid' }), P('a4', 'Lily', { kidAdult: 'kid' })],
    families: [{ id: 'fam-a', table: 'families', data: { name: 'Ashley’s family', members: ['a1', 'a2', 'a3', 'a4'], note: '' } }], bdays: [] });
  const y = fc.feastYearNow(ui.today());
  await tap('feastOpen', { y: String(y) }); await tap('fEat');
  for (const [name, a, k] of [['Crab Shack', '30', '10'], ['Pancake House', '12', '']]) { await tap('fPlaceNew'); st.screen = 'feastPlace'; type('name', name); type('costAdult', a); type('costKid', k); await tap('fPlaceSave'); }
  st.screen = 'feastPlaces';
  assert.match(view.placesHtml(feast.feastIo), /Going[\s\S]*>Me<[\s\S]*Ashley’s family[\s\S]*Pick who’s going/);
  assert.doesNotMatch(view.placesHtml(feast.feastIo), /About \$\d+ for/);
  await tap('fGoing', { v: 'fam-a' });
  assert.deepEqual((await storeM.all('feast_trips')).find((r) => r.id === fc.feastTripId(y)).data.going, ['fam-a']);
  let html = view.placesHtml(feast.feastIo);
  assert.match(html, /About \$80 for Ashley’s family \(2 adults, 2 kids\)/);
  assert.match(html, /About \$48 for Ashley’s family \(2 adults, 2 kids; kid price not set\)/);
  await tap('fSort', { v: 'cost' });
  html = view.placesHtml(feast.feastIo);
  assert.ok(html.indexOf('Pancake House') < html.indexOf('Crab Shack'));
  // Who ate what: the family chip adds a row for each of its people not already there.
  const crab = st.feastPlaces.find((r) => r.data.name === 'Crab Shack');
  await tap('fPlaceOpen', { id: crab.id }); st.screen = 'feastPlace'; await tap('fPlaceWent', { v: '1' });
  assert.match(view.placeEditHtml(feast.feastIo), /About \$80 for Ashley’s family[\s\S]*data-act="fAteFam" data-v="fam-a"/);
  await tap('fAteAdd', { v: 'Caleb' }); await tap('fAteFam', { v: 'fam-a' });
  assert.deepEqual(st.fPlace.ate.map((a) => a.who), ['Caleb', 'Ashley', 'David', 'Lily']);
  assert.doesNotMatch(view.placeEditHtml(feast.feastIo), /fAteFam/);
  await tap('fPlaceBack');
  // Friends going: Add a family adds each person once, at her site, with Undo.
  await tap('fFriends'); st.screen = 'feastFriends';
  await tap('fFriendFam', { v: 'fam-a' });
  assert.deepEqual((await ours()).map((r) => [r.data.personId, r.data.site]).sort(), [['a1', ''], ['a2', ''], ['a3', ''], ['a4', '']]);
  await tap('fFriendFam', { v: 'fam-a' });
  assert.equal((await ours()).length, 4);
  assert.match(view.friendsHtml(feast.feastIo), /Everyone in Ashley’s family is on the list already/);
  await st.undo.fn();
  assert.equal((await ours()).length, 0);
  // Taking Ashley's family off Going brings the lists back to how they were.
  st.screen = 'feastPlaces'; await tap('fGoing', { v: 'fam-a' });
  assert.doesNotMatch(view.placesHtml(feast.feastIo), /About \$\d+ for/);
});
