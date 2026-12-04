// Holy Days and the Feast trip (Phase 13, session H1, docs/HOLY-DAYS-PLAN.md). The rules only: no
// screens, no storage. Shared by the app and the prototype.
//
// Records (encrypted and synced like everything else, one record per thing so two phones never clash):
//   feast_trips   { year, site, people, going }        one per Feast year, id feastTripId(year); going: 'me' and family ids (F2)
//   feast_stays   { year, name, address, phone, checkIn, checkOut, confirm, cost, booked, note, onCal }
//   feast_places  { year, kind: 'eat' | 'do', name, cat, costAdult, costKid, items, where, link, note, day, went }
//     cat: her cuisine or category ("Breakfast", "Thai", "Outdoors"); costAdult and costKid: about how
//     much each, or null; items: what they want there (Jen, Dec 2: "which restaurants have
//     painkillers", "one place with prime rib"), [{ name, days }], days the weekdays it's served
//     (0 Sunday to 6 Saturday), [] for every day. starsThem: how others rated it (0.5 to 5, as a
//     review site shows it) and starsUs: what they thought (1 to 5), or null. ate: after they went
//     to a place to eat, who ate what, [{ who, what }].
//   feast_friends { year, personId, name, site, note }   site '' means the same site as hers
//                 personId: who it is in People (People P2, Jen, Dec 4); one from before had contactId
//   feast_trips   gains people: [personId], her Feast people for that year (H2), filled in from the year before
//                 (a contact id from before moves to its person, people.planPeople)
// Shared costs (H2, Dec 2):
//   feast_shared  { year, what, amount, paidOn, even, shares: [{ key, who, name, amount, me? }], titheExpense: id | null }
//                 key: 'me', a contact id, or 'n:<name>'. titheExpense: the second tithe expense saved with it.
//   feast_backs   { shared: id, key, name, amount, on, to: 'cash' | 'account' | 'own' | 'covered', env?: id }
//                 'covered': she'll pay a family's share herself (I'll cover it, Jen, Dec 2): no longer owed, no money came back.
//                 one per payback, so two phones marking paybacks at once both keep theirs
//   feast_gifts   { year, key, who, name, what, amount | null, on, note }   what someone paid for her
// Feast money stays in Tithes (Feast plan, second tithe expenses). A shared cost can save a second
// tithe expense through Tithes' own code, and a payback put back with her second tithe comes off what
// the Feast plan counts as spent (Jen's question 2, Dec 2: her share).
import { addDays, daysBetween, formatTime, localToUtc, mdy, shortDate, weekday } from './dates.js';
import { findSpeakers, passagesText, speakerName, splitName } from './study.js';
import { comingFeast, holyDaysOf } from './holydays.js';
import * as famc from './families.js';
import { catDollars, spentBy } from './tithes.js';
import { flDayMood, flDaySymptoms, flFace } from './feel.js';

export const feastTripId = (year) => `feasttrip-${year}`;
const fText = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const fIsDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');

// A Feast year's days: the first day of Tabernacles through the Last Great Day.
export function feastDays(year) {
  const list = holyDaysOf(year), t = list.find((h) => h.key === 'tabernacles'), l = list.find((h) => h.key === 'lgd');
  if (!t || !l) return null;
  const days = [];
  for (let d = t.date; d <= l.date; d = addDays(d, 1)) days.push(d);
  return { year, start: t.date, end: l.date, days, estimated: t.estimated };
}
// The Feast the Holy Days page leads with: the coming one (through its Last Great Day).
export const feastYearNow = (today) => comingFeast(today)?.year || Number(today.slice(0, 4));

// "Sat 10/16 to Sat 10/23/2027"
export const feastDatesText = (f) => `${shortDate(f.start).slice(0, 9)} to ${shortDate(f.end)}`;
// "in 47 days", "starts tomorrow", "day 3 of 8", "was in 2026"
export function feastWhenText(f, today) {
  if (today > f.end) return 'Over';
  if (today >= f.start) return `Day ${daysBetween(f.start, today) + 1} of ${f.days.length}`;
  const n = daysBetween(today, f.start);
  return n === 1 ? 'Starts tomorrow' : `In ${n} days`;
}
// The coming holy days for the Holy Days page: the next eight from today, each with how far off.
export function comingHolyDays(today, n = 8) {
  const y = Number(today.slice(0, 4)), out = [];
  for (const yy of [y, y + 1]) for (const h of holyDaysOf(yy)) if (h.date >= today && out.length < n) out.push({ ...h, days: daysBetween(today, h.date) });
  return out;
}
export const daysAwayText = (n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`);

// ---- what she typed, cleaned ({ data } or { error } in her words) ----
const fMoney = (v, ex = 1200) => { const s = String(v ?? '').trim().replace(/[$,\s]/g, ''); if (!s) return { v: null }; const n = Number(s); return Number.isFinite(n) && n >= 0 && n < 1e6 ? { v: Math.round(n * 100) / 100 } : { error: `Type the cost in dollars, like ${ex}, or leave it empty.` }; };
// The weekdays a menu item is served, Sunday first.
export const FEAST_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MAX_ITEMS = 20;
// What she typed for the things they want there: names kept, empty ones dropped, days in order,
// all seven days the same as every day.
export function cleanItems(items) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    const name = fText(it?.name, 60);
    if (!name || out.length >= MAX_ITEMS) continue;
    const days = [...new Set((it.days || []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
    out.push({ name, days: days.length === 7 ? [] : days });
  }
  return out;
}
export function cleanStay(d, year) {
  const name = fText(d.name, 80);
  if (!name) return { error: 'Type where you’re staying, like Hampton Inn.' };
  const cost = fMoney(d.cost);
  if (cost.error) return { error: cost.error };
  const checkIn = fIsDay(d.checkIn) ? d.checkIn : '', checkOut = fIsDay(d.checkOut) ? d.checkOut : '';
  if (checkIn && checkOut && checkOut < checkIn) return { error: 'Check out can’t be before check in.' };
  return { data: { year, name, address: fText(d.address, 200), phone: fText(d.phone, 30), checkIn, checkOut, confirm: fText(d.confirm, 40), cost: cost.v, booked: !!d.booked, note: String(d.note || '').trim().slice(0, 500), onCal: !!d.onCal } };
}
// Stars: how others rated it (to the tenth, as review sites show it) and what they thought (whole stars).
const fStars = (v, whole) => { const n = Number(v); if (v === '' || v == null || !Number.isFinite(n) || n <= 0) return null; return Math.min(5, whole ? Math.round(n) || 1 : Math.round(n * 10) / 10); };
export const starsText = (n) => (n ? '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n)) : '');
// "Others 4.6★ · Us 5★"
export const starsLine = (d) => [d.starsThem ? `Others ${String(d.starsThem).replace(/\.0$/, '')}★` : '', d.starsUs ? `Us ${d.starsUs}★` : ''].filter(Boolean).join(' · ');
export function cleanAte(ate) {
  const out = [];
  for (const a of Array.isArray(ate) ? ate : []) { const who = fText(a?.who, 40), what = fText(a?.what, 80); if ((who || what) && out.length < 20) out.push({ who, what }); }
  return out;
}
// "Me: Prime rib · Jen: Fish tacos"
export const ateLine = (ate) => (ate || []).map((a) => [a.who, a.what].filter(Boolean).join(': ')).join(' · ');
export function cleanPlace(d, year, today) {
  const name = fText(d.name, 80);
  if (!name) return { error: d.kind === 'do' ? 'Type what it is, like Dino Mini Golf.' : 'Type the place, like The Crab Shack.' };
  const adult = fMoney(d.costAdult, 25), kid = fMoney(d.costKid, 12);
  if (adult.error || kid.error) return { error: adult.error || kid.error };
  const went = fIsDay(d.went) ? d.went : '';
  if (went && went > today) return { error: 'The day you went can’t be after today.' };
  let link = fText(d.link, 300);
  if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
  return { data: { year, kind: d.kind === 'do' ? 'do' : 'eat', name, cat: fText(d.cat, 40), costAdult: adult.v, costKid: kid.v, items: cleanItems(d.items), starsThem: fStars(d.starsThem, false), starsUs: fStars(d.starsUs, true), ate: d.kind === 'do' || !went ? [] : cleanAte(d.ate), did: d.kind === 'do' && went ? fText(d.did, 80) : '', again: went && (d.again === true || d.again === false) ? d.again : null, howAsk: !!d.howAsk, where: fText(d.where, 200), link, note: String(d.note || '').trim().slice(0, 500), day: fIsDay(d.day) ? d.day : '', went } };
}
export function cleanFriend(d, year) {
  if (!d.personId && !fText(d.name, 80)) return { error: 'Pick who’s going, or type their name.' };
  return { data: { year, personId: d.personId || null, name: fText(d.name, 80), site: d.sameSite === false ? fText(d.site, 80) : '', note: String(d.note || '').trim().slice(0, 300) } };
}
export const cleanSite = (v) => fText(v, 80);

// ---- lists ----
const ofYear = (list, year) => list.filter((r) => r.data.year === year);
export const tripOf = (trips, year) => trips.find((r) => r.id === feastTripId(year)) || trips.find((r) => r.data.year === year) || null;
// Stays by check-in day.
export const staysOf = (stays, year) => ofYear(stays, year).sort((a, b) => (a.data.checkIn || '9').localeCompare(b.data.checkIn || '9') || a.data.name.localeCompare(b.data.name));
// Places to eat or things to do: not been yet first (by the day planned, then name), then the ones she went to.
export function placesOf(places, year, kind) {
  const list = ofYear(places, year).filter((r) => r.data.kind === kind);
  const by = (a, b) => (a.data.day || '9').localeCompare(b.data.day || '9') || a.data.name.localeCompare(b.data.name);
  return { todo: list.filter((r) => !r.data.went).sort(by), went: list.filter((r) => r.data.went).sort((a, b) => b.data.went.localeCompare(a.data.went) || by(a, b)) };
}

// ---- what they want there, and finding a place by it ----
const low = (v) => String(v || '').trim().toLowerCase();
const itemsOf = (d) => (Array.isArray(d.items) ? d.items : []);
export const servedOn = (it, wd) => !it.days?.length || it.days.includes(wd);
// "Every day", "Fri, Sat"
export const itemDaysText = (days) => (days?.length ? days.map((n) => FEAST_WEEKDAYS[n]).join(', ') : 'Every day');
// "Painkiller (every day) · Prime rib (Fri, Sat)"
export const itemsLine = (items) => itemsOf({ items }).map((it) => `${it.name} (${it.days?.length ? itemDaysText(it.days) : 'every day'})`).join(' · ');
// "About $25 adult, $12 kid"
export function costText(d) {
  const m = (v) => '$' + Number(v).toFixed(2).replace(/\.00$/, '');
  const a = d.costAdult != null && d.costAdult !== '' ? `${m(d.costAdult)} adult` : '', k = d.costKid != null && d.costKid !== '' ? `${m(d.costKid)} kid` : '';
  return a || k ? `About ${[a, k].filter(Boolean).join(', ')}` : '';
}
// Names she's used before, so the same thing is spelled the same everywhere: the first spelling of
// each, by name. Categories for one kind (eat or do), from every year.
const firstSpellings = (names) => { const m = new Map(); for (const n of names) if (n && !m.has(low(n))) m.set(low(n), n); return [...m.values()].sort((a, b) => a.localeCompare(b)); };
export const CAT_EXAMPLES = { eat: ['Breakfast', 'Seafood', 'Steakhouse', 'Mexican', 'Thai', 'Italian', 'BBQ'], do: ['Outdoors', 'Beach', 'Indoors', 'Shopping', 'Shows'] };
export function catChoices(places, kind) {
  const used = firstSpellings(places.filter((r) => r.data.kind === kind).map((r) => r.data.cat));
  return [...used, ...CAT_EXAMPLES[kind === 'do' ? 'do' : 'eat'].filter((x) => !used.some((u) => low(u) === low(x)))].slice(0, 10);
}
// Things wanted at her other places of that kind, not already on this one.
export function itemChoices(places, kind, current = []) {
  const have = new Set(current.map((it) => low(it.name)));
  return firstSpellings(places.filter((r) => r.data.kind === kind).flatMap((r) => itemsOf(r.data).map((it) => it.name))).filter((n) => !have.has(low(n))).slice(0, 12);
}
// What the list's chips offer, from the places on it.
export function placeFilters(list) {
  return { items: firstSpellings(list.flatMap((r) => itemsOf(r.data).map((it) => it.name))), cats: firstSpellings(list.map((r) => r.data.cat)) };
}
// The things at a place that match the menu item and weekday picked (all of them when neither is).
export const matchingItems = (d, f = {}) => itemsOf(d).filter((it) => (!f.item || low(it.name) === low(f.item)) && (f.day == null || f.day === '' || servedOn(it, Number(f.day))));
// The places that match: a menu item (some place has it), a weekday (something they want is served
// that day), a cuisine or category. Nothing picked: all of them.
export function filterPlaces(list, f = {}) {
  const byItem = f.item || (f.day != null && f.day !== '');
  return list.filter((r) => (!f.cat || low(r.data.cat) === low(f.cat)) && (!byItem || matchingItems(r.data, f).length));
}
// Sorted: 'day' (the day planned, then name: as before), 'name', 'cost' (cheapest for an adult
// first, then a kid; no cost last) or 'stars' (theirs first, then others'; none last).
// totalOf(data) → the cost for who's going, or null (families F2): with it, Cost sorts by that total,
// and places with no total go last, A to Z.
// dayOf(r): the day it's planned (the planner's first day, P1), else its older one-day pick.
export function sortPlaces(list, by = 'day', totalOf = null, dayOf = (r) => r.data.day) {
  const name = (a, b) => a.data.name.localeCompare(b.data.name);
  const cost = totalOf ? (d) => totalOf(d) ?? Infinity : (d) => (d.costAdult != null ? d.costAdult : d.costKid != null ? d.costKid : Infinity);
  const stars = (d) => (d.starsUs || 0) * 10 + (d.starsThem || 0);
  const f = by === 'name' ? name : by === 'stars' ? (a, b) => stars(b.data) - stars(a.data) || name(a, b) : by === 'cost' ? (a, b) => cost(a.data) - cost(b.data) || name(a, b) : (a, b) => (dayOf(a) || '9').localeCompare(dayOf(b) || '9') || name(a, b);
  return [...list].sort(f);
}

// ---- Going (families F2, Jen, Dec 2) ----
// Who's going this year, kept on the year's trip as 'me' and family ids. A removed family is dropped.
export function goingOf(trip, families) {
  const ids = new Set((families || []).map((f) => f.id));
  return (trip?.data.going || []).filter((k, i, all) => all.indexOf(k) === i && (k === 'me' || ids.has(k)));
}
export const toggleGoing = (going, key) => (going.includes(key) ? going.filter((k) => k !== key) : [...going, key]);
// The pick as one group: { heads: { adults, kids }, name: "you and Ashley’s family" }, or null.
// headsOf(familyId) → { adults, kids } on the Feast's first day. Her: one adult.
export function goingGroup(going, families, headsOf) {
  const heads = { adults: 0, kids: 0 }, names = [];
  if (going.includes('me')) { heads.adults += 1; names.push('you'); }
  for (const f of famc.familiesAZ(families).filter((x) => going.includes(x.id))) {
    const h = headsOf(f.id); heads.adults += h.adults; heads.kids += h.kids; names.push(f.data.name);
  }
  return names.length ? { heads, name: namesText(names) } : null;
}
const priceOf = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
// About how much a place costs for the group, to the dollar: { total, kidMissing }, or null with no
// adult price. Kids with no kid price count at the adult price.
export function groupCost(d, heads) {
  const a = priceOf(d.costAdult), k = priceOf(d.costKid);
  if (a == null || !heads || heads.adults + heads.kids === 0) return null;
  return { total: Math.round(a * heads.adults + (k ?? a) * heads.kids), kidMissing: heads.kids > 0 && k == null };
}
// "About $112 for Ashley’s family (2 adults, 4 kids)", or '' with no adult price.
export function goingLine(d, group) {
  const c = group && groupCost(d, group.heads);
  return c ? `About ${usdFe(c.total)} for ${group.name} (${famc.headsText(group.heads)}${c.kidMissing ? '; kid price not set' : ''})` : '';
}

// Who a friend going is: their person (or, saved before People P2, their contact).
export const friendRef = (d) => d?.personId || d?.contactId || null;
// Friends going: at her site first, then other sites, by site.
export function friendsOf(friends, year, nameOf) {
  const list = ofYear(friends, year).map((r) => ({ ...r, who: (friendRef(r.data) && nameOf(friendRef(r.data))) || r.data.name || 'Someone' }))
    .sort((a, b) => a.who.localeCompare(b.who));
  const other = list.filter((r) => r.data.site);
  const sites = [...new Set(other.map((r) => r.data.site))].sort((a, b) => a.localeCompare(b));
  return { mine: list.filter((r) => !r.data.site), others: sites.map((site) => ({ site, list: other.filter((r) => r.data.site === site) })), count: list.length };
}
// The years she has anything for (newest first), before the one the page leads with.
export function pastYears(all, nowYear) {
  const ys = new Set();
  for (const list of all) for (const r of list) if (r.data.year < nowYear) ys.add(r.data.year);
  return [...ys].sort((a, b) => b - a);
}
// "2026 · Panama City Beach, FL · Hampton Inn"
export function pastLine(year, trips, stays) {
  const t = tripOf(trips, year), s = staysOf(stays, year)[0];
  return [String(year), t?.data.site, s?.data.name].filter(Boolean).join(' · ');
}
// Earlier years she can add (Jen's open question 1, answered as "yes": the five before).
export function addableYears(all, nowYear) {
  const have = new Set(pastYears(all, nowYear));
  return [1, 2, 3, 4, 5].map((n) => nowYear - n).filter((y) => !have.has(y));
}
// Last year's places she didn't get to, to copy into this year.
export const leftFrom = (places, year) => ofYear(places, year - 1).filter((r) => !r.data.went);

// ---- lines ----
export const stayDatesText = (d) => (d.checkIn && d.checkOut ? `${shortDate(d.checkIn).slice(0, 9)} to ${shortDate(d.checkOut).slice(0, 9)}` : d.checkIn ? `From ${shortDate(d.checkIn).slice(0, 9)}` : '');
// planned: the days the planner has it ("Mon dinner, Thu breakfast"), which take over its older one-day pick.
export const placeLine = (d, planned = '') => (d.went ? [`Went ${mdy(d.went)}`, d.cat, starsLine(d), costText(d)] : [d.cat, starsLine(d), costText(d), planned ? `Planned ${planned}` : d.day ? `Plan for ${shortDate(d.day).slice(0, 9)}` : '', d.where]).filter(Boolean).join(' · ');
// The Feast page's tiles' small lines.
export function tileLines(cx) {
  const n = (list) => list.length;
  const eat = cx.eat, todo = cx.todo;
  return {
    stay: cx.stays[0] ? cx.stays.map((r) => r.data.name).join(', ') : 'Add where you’re staying',
    eat: n(eat.todo) + n(eat.went) ? [n(eat.todo) ? `${n(eat.todo)} to try` : '', n(eat.went) ? `went to ${n(eat.went)}` : ''].filter(Boolean).join(' · ') : 'Add a place to eat',
    todo: n(todo.todo) + n(todo.went) ? [n(todo.todo) ? `${n(todo.todo)} to do` : '', n(todo.went) ? `did ${n(todo.went)}` : ''].filter(Boolean).join(' · ') : 'Add something to do',
    friends: cx.friends.count ? `${cx.friends.count} going` : 'Add a friend',
    shared: cx.owed ? sharedTileLine(cx.owed, cx.shared.length, cx.gifts.length) : '',
  };
}
// The calendar's check-in and check-out rows for stays she asked to see there.
export function stayRowsOn(stays, iso) {
  const out = [];
  for (const r of stays) {
    if (!r.data.onCal) continue;
    if (r.data.checkIn === iso) out.push({ id: r.id, year: r.data.year, title: `Check in: ${r.data.name}`, sub: r.data.confirm ? `Confirmation ${r.data.confirm}` : r.data.address });
    if (r.data.checkOut === iso) out.push({ id: r.id, year: r.data.year, title: `Check out: ${r.data.name}`, sub: r.data.address });
  }
  return out;
}
// A stay's map link (as Contacts' Directions).
export const feastMapsLink = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
export const feastTelLink = (phone) => `tel:${String(phone).replace(/[^\d+]/g, '')}`;

// ---------- shared costs (H2) ----------
const cents = (v) => Math.round(Number(v) * 100);
const fromCents = (c) => Math.round(c) / 100;
const fDay = (v, today) => (fIsDay(v) && v <= today ? v : null);
const usdFe = (v) => '$' + Number(v).toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
// A person in a split: her own 'me', a contact id, or 'n:<name>' for a name typed in.
export const personKey = (p) => p.key || (p.who ? p.who : 'n:' + p.name);
// Split evenly to the cent; pennies that don't divide go to her share (or the first person's).
export function splitEven(amount, keys) {
  const total = cents(amount), n = keys.length;
  if (!n || !(total > 0)) return Object.fromEntries(keys.map((k) => [k, 0]));
  const each = Math.floor(total / n), extra = total - each * n, who = keys.includes('me') ? 'me' : keys[0];
  return Object.fromEntries(keys.map((k) => [k, fromCents(each + (k === who ? extra : 0))]));
}
// What typed shares come to against the total, in her words: '' when they add up.
export function sharesLeftText(amount, shares) {
  const diff = cents(amount) - shares.reduce((t, x) => t + cents(Number(String(x ?? '').replace(/[$,\s]/g, '')) || 0), 0);
  return diff === 0 ? '' : diff > 0 ? `${usdFe(diff / 100)} left to give someone` : `${usdFe(-diff / 100)} too much`;
}
// The form: { what, amount, paidOn, people: [{ key, who, name }], me, split, kidShare, amounts: { key: typed }, titheExpense }.
// split: 'even' (each line the same), 'people' (by heads, kids at kidShare: families F1, Jen, Dec 2) or
// 'amounts' (typed). An older form's even: false reads as 'amounts'. A line's key is 'me', a contact id,
// 'n:<name>' or 'f:<family id>' (a whole family, one line: F1). headsOf(key) → { adults, kids } for a split by people.
export const splitOf = (d) => (['even', 'people', 'amounts'].includes(d.split) ? d.split : d.even === false ? 'amounts' : 'even');
export const keyWho = (k) => (k.startsWith('n:') || k.startsWith('f:') || k === 'me' ? null : k);
export function cleanShared(d, year, today, headsOf = () => ({ adults: 1, kids: 0 })) {
  const what = fText(d.what, 80);
  if (!what) return { error: 'Type what it was, like Hotel, 8 nights.' };
  const a = fMoney(d.amount, 1200);
  if (a.error || !(a.v > 0)) return { error: 'Type how much it was, like 1200.' };
  const on = fDay(d.paidOn, today);
  if (!on) return { error: 'Pick the day you paid. It can’t be after today.' };
  const people = (d.people || []).filter((p) => p.name || p.who);
  if (!people.length) return { error: 'Pick who you’re splitting it with.' };
  const all = [...(d.me !== false ? [{ key: 'me', who: null, name: 'Me', me: true }] : []), ...people.map((p) => ({ key: personKey(p), who: p.who || null, name: fText(p.name, 80) }))];
  const split = splitOf(d), kidShare = famc.cleanKidShare(d.kidShare);
  let amounts, heads = {};
  if (split === 'even') amounts = splitEven(a.v, all.map((x) => x.key));
  else if (split === 'people') {
    for (const x of all) heads[x.key] = headsOf(x.key) || { adults: 1, kids: 0 };
    amounts = famc.splitByPeople(a.v, all.map((x) => ({ key: x.key, ...heads[x.key] })), kidShare);
  } else {
    amounts = {};
    for (const x of all) { const v = fMoney(d.amounts?.[x.key], 400); if (v.error) return { error: `Type ${x.me ? 'your share' : x.name + '’s share'} in dollars, like 400.` }; amounts[x.key] = v.v || 0; }
    const left = sharesLeftText(a.v, Object.values(amounts));
    if (left) return { error: `The shares need to add up to ${usdFe(a.v)}: ${left}.` };
  }
  const shares = all.map((x) => ({ key: x.key, who: x.who, name: x.name, amount: amounts[x.key], ...(x.me ? { me: true } : {}), ...(split === 'people' ? { adults: heads[x.key].adults, kids: heads[x.key].kids } : {}) }));
  return { data: { year, what, amount: a.v, paidOn: on, even: split === 'even', split, ...(split === 'people' ? { kidShare } : {}), shares, titheExpense: d.titheExpense || null, ...(d.plan ? { plan: String(d.plan) } : {}) } };
}
// "Split by people: 4 adults, 9 kids at half", or ''.
export const splitLine = (r) => (splitOf(r) === 'people' ? `Split by people: ${famc.peopleSplitText(r.shares, r.kidShare ?? 1)}` : '');
// What each person (not her) still owes on one shared cost: [{ key, who, name, share, back, owed, backs }].
export function sharedOwed(rec, backs) {
  const mine = backs.filter((b) => b.data.shared === rec.id);
  return rec.data.shares.filter((x) => !x.me).map((x) => {
    const bs = mine.filter((b) => b.data.key === x.key).sort((p, q) => p.data.on.localeCompare(q.data.on));
    const back = fromCents(bs.reduce((t, b) => t + cents(b.data.amount), 0));
    return { key: x.key, who: x.who, name: x.name, share: x.amount, back, owed: Math.max(0, fromCents(cents(x.amount) - cents(back))), backs: bs };
  });
}
export const myShare = (rec) => rec.data.shares.find((x) => x.me)?.amount ?? null;
export const allBack = (rec, backs) => sharedOwed(rec, backs).every((p) => p.owed === 0);
export const sharedOf = (shared, year) => ofYear(shared, year).sort((a, b) => b.data.paidOn.localeCompare(a.data.paidOn) || a.data.what.localeCompare(b.data.what));
export const giftsOf = (gifts, year) => ofYear(gifts, year).sort((a, b) => (b.data.on || '').localeCompare(a.data.on || '') || a.data.what.localeCompare(b.data.what));
// Someone at the Feast in a year (People P2, Jen, Dec 4): their Friends going line, their shared
// costs and what they paid for her. refs: their person id and (saved before) the contact they are.
// { year, friend: record | null, costs: [{ id, what, share, owed }], paid: [{ id, what, amount }] }
export function personFeast({ friends = [], shared = [], backs = [], gifts = [] }, refs, year) {
  const is = (id) => !!id && refs.includes(id);
  const friend = ofYear(friends, year).find((r) => is(friendRef(r.data))) || null;
  const costs = sharedOf(shared, year).flatMap((r) => sharedOwed(r, backs).filter((x) => is(x.key)).map((x) => ({ id: r.id, what: r.data.what, share: x.share, owed: x.owed })));
  const paid = giftsOf(gifts, year).filter((r) => is(r.data.key)).map((r) => ({ id: r.id, what: r.data.what, amount: r.data.amount }));
  return { year, friend, costs, paid };
}
// "Their share $310 · Owes $310", or "Their share $310 · Paid back".
export const personCostText = (c) => `Their share ${usdFe(c.share)} · ${c.owed > 0 ? `Owes ${usdFe(c.owed)}` : 'Paid back'}`;
// "Dinner $64" (no amount when it was a gift of something), under it "Paid for you".
export const personPaidText = (g) => `${g.what}${g.amount != null ? ` ${usdFe(g.amount)}` : ''}`;
// Owed to her this year, by person: { total, people: [{ name, owed }] } (names as she sees them now).
export function owedTotals(shared, backs, year, nameOf = () => '') {
  const by = new Map();
  for (const r of sharedOf(shared, year)) for (const p of sharedOwed(r, backs)) {
    if (!p.owed) continue;
    by.set(p.key, { name: (p.who && nameOf(p.who)) || p.name, owed: fromCents(cents(by.get(p.key)?.owed || 0) + cents(p.owed)) });
  }
  const people = [...by.values()].sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name));
  return { total: fromCents(people.reduce((t, p) => t + cents(p.owed), 0)), people };
}
// "Jen $400, Sue $250"
export const owedWho = (t) => t.people.map((p) => `${p.name} ${usdFe(p.owed)}`).join(', ');
// A payback: { amount, on, to, env } against what's still owed.
export function cleanBack(d, owed, today) {
  const a = fMoney(d.amount, 400);
  if (a.error || !(a.v > 0)) return { error: 'Type how much they paid you back, like 400.' };
  if (cents(a.v) > cents(owed)) return { error: `That’s more than they owe (${usdFe(owed)}). Type that or less.` };
  const on = fDay(d.on, today);
  if (!on) return { error: 'Pick the day they paid you back. It can’t be after today.' };
  const to = ['cash', 'account', 'own'].includes(d.to) ? d.to : 'own';
  if (to === 'cash' && !d.env) return { error: 'Pick which second tithe cash it went into.' };
  return { data: { amount: a.v, on, to, ...(to === 'cash' ? { env: d.env } : {}) } };
}
// I'll cover it (Jen, Dec 2): a line she pays herself (a person's or a whole family's), so it stops
// showing as owed. With members: only those people in a family (she covers Emma and Noah, the rest
// of Jen's family still pays theirs): { members: [contactId], names: 'Emma and Noah' }.
export const coverBack = (p, today, part = null) => ({ key: p.key, name: p.name, amount: part ? part.amount : p.owed, on: today, to: 'covered', ...(part ? { members: part.members, names: part.names } : {}) });
// Each person's part of a family's share: by people (a kid at the split's kid share) on a split by
// people, else everyone the same. members: [{ id, name, is: 'kid' | 'adult' | '' }]. → [{ id, name, amount }]
export function memberParts(share, members, split = 'even', kidShare = 1) {
  const each = famc.splitByPeople(share, members.map((m) => ({ key: m.id, adults: m.is === 'kid' ? 0 : 1, kids: m.is === 'kid' ? 1 : 0 })), split === 'people' ? kidShare : 1);
  return members.map((m) => ({ id: m.id, name: m.name, amount: each[m.id] || 0 }));
}
// The people in a family she already covers on one shared cost.
export const coveredMembers = (backs, sharedId, key) => backs.filter((b) => b.data.shared === sharedId && b.data.key === key && b.data.to === 'covered').flatMap((b) => b.data.members || []);
// "Emma", "Emma and Noah", "Emma, Noah and Lily"
export const namesText = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
// Cover some of a family: the picked people's parts, never more than is still owed.
export function coverSome(parts, picked, owed) {
  const pick = parts.filter((x) => picked.includes(x.id));
  if (!pick.length) return { error: 'Pick who you’re covering.' };
  return { amount: Math.min(owed, fromCents(pick.reduce((t, x) => t + cents(x.amount), 0))), members: pick.map((x) => x.id), names: namesText(pick.map((x) => x.name)) };
}

// ---------- paid for her: a gift, or she'll pay them back (Jen, Dec 2) ----------
// feast_gifts gain repay: true (she'll pay them back; a gift unless she says so) and
// paid: { on, titheExpense: id | null } once she has.
export const giftOwed = (g) => (g.repay && g.amount > 0 && !g.paid ? g.amount : 0);
export function youOwe(gifts, year, nameOf = () => '') {
  const by = new Map();
  for (const r of giftsOf(gifts, year)) { const o = giftOwed(r.data); if (!o) continue; const k = r.data.key; by.set(k, { name: (r.data.who && nameOf(r.data.who)) || r.data.name, owed: fromCents(cents(by.get(k)?.owed || 0) + cents(o)) }); }
  const people = [...by.values()].sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name));
  return { total: fromCents(people.reduce((t, p) => t + cents(p.owed), 0)), people };
}
export function cleanGiftPaid(d, today) {
  const on = fDay(d.on, today);
  if (!on) return { error: 'Pick the day you paid them back. It can’t be after today.' };
  return { on };
}
export const BACK_WORDS = { cash: 'into your second tithe cash', account: 'to your second tithe account', own: 'as your own money' };
export function cleanGift(d, year, today) {
  if (!d.who && !fText(d.name, 80)) return { error: 'Pick who paid, or type their name.' };
  const what = fText(d.what, 80);
  if (!what) return { error: 'Type what they paid for, like Dinner at the Crab Shack.' };
  const a = fMoney(d.amount, 64);
  if (a.error) return { error: a.error };
  const on = fDay(d.on, today);
  if (!on) return { error: 'Pick the day. It can’t be after today.' };
  return { data: { year, key: personKey(d), who: d.who || null, name: fText(d.name, 80), what, amount: a.v, on, note: String(d.note || '').trim().slice(0, 300), ...(d.repay && a.v > 0 ? { repay: true, paid: d.paid || null } : {}), ...(d.plan ? { plan: String(d.plan) } : {}) } };
}
// Her Feast people for a year: that year's, or else the year before's (remembered year to year).
export const feastPeople = (trips, year) => tripOf(trips, year)?.data.people || tripOf(trips, year - 1)?.data.people || [];
// Paid back into her second tithe (cash or account), by second tithe expense id.
export function titheBacks(shared, backs) {
  const out = {};
  for (const r of shared) {
    const e = r.data.titheExpense;
    if (!e) continue;
    const c = backs.filter((b) => b.data.shared === r.id && b.data.to !== 'own' && b.data.to !== 'covered').reduce((t, b) => t + cents(b.data.amount), 0);
    if (c) out[e] = fromCents(cents(out[e] || 0) + c);
  }
  return out;
}
// A second tithe expense as Tithes counts it once some came back: what she spent less what came back.
export function netExpense(e, back) {
  if (!back) return e;
  const amount = Math.max(0, fromCents(cents(e.amount) - cents(back)));
  return { ...e, amount, over: Math.min(e.over || 0, amount) };
}
// The tile's line.
export function sharedTileLine(t, sharedCount, giftCount) {
  return t.total ? `Owed to you: ${usdFe(t.total)}` : sharedCount ? 'All paid back' : giftCount ? `Paid for you: ${giftCount}` : 'Would you like to keep track?';
}

// ---------- Feast money (version 0.59.0, Jen, Dec 3, docs/TITHES-OVERVIEW-PLAN.md) ----------
// Its own page, a tile on the Feast trip page (first during the Feast). Second tithe expenses
// (Tithes' own records, 'tithe_expenses') gain, from Log Feast expense and Paid for it on a stay:
//   place: a feast_places id    stay: a feast_stays id
//   paid: 'acct' (acct: the second tithe account's id) | 'env' (env, as before) | 'card' | 'own'
//   'own' is My own money: its over is the whole amount, so no count of second tithe or of the
//   Feast plan includes it, with no new rule anywhere else. It still shows on the place.
// feast_places gain did (what they did, a thing to do), again (would go again: true, false or
// null) and howAsk (she tapped Later on How was it?, so the place asks until she answers).
export const feastHolyId = (year) => `${year}-tabernacles`;
const isFeastExp = (e, year) => e.holyDayId === feastHolyId(year);
const fromTitheF = (e) => fromCents(cents(e.amount) - cents(e.over || 0));
// The Feast money tile goes first from 2 days before the first day through 2 days after the Last Great Day.
export function feastSeason(year, today) { const f = feastDays(year); return !!f && today >= addDays(f.start, -2) && today <= addDays(f.end, 2); }
// Log Feast expense works through 14 days after the Last Great Day (receipts logged late, as Tithes).
export function canLogFeast(year, today) { const f = feastDays(year); return !!f && today <= addDays(f.end, 14); }
// The category a pick fills in: Food for a place to eat, Entertainment for a thing to do, Lodging
// for a stay; otherwise her last one, or Other. cats: [{ id, name }]
export const PICK_CAT = { eat: 'food', do: 'fun', stay: 'lodging' };
export function catForPick(kind, cats, last = '') {
  const ids = cats.map((c) => c.id), want = PICK_CAT[kind];
  if (want && ids.includes(want)) return want;
  if (last && ids.includes(last)) return last;
  return ids.includes('other') ? 'other' : ids[0] || '';
}
// Paid with: each second tithe account, each second tithe envelope, then Card or another account
// and My own money. accounts: [{ id, name }], envs: [{ id, name, amount }] → [{ key, label, sub }]
export function paidChoices(accounts, envs) {
  return [
    ...accounts.map((a) => ({ key: 'acct:' + a.id, label: a.name || 'Your second tithe account', sub: 'Second tithe account' })),
    ...envs.map((e) => ({ key: 'env:' + e.id, label: e.name, sub: `Second tithe cash · ${usdFe(e.amount || 0)} in it` })),
    { key: 'card', label: 'Card or another account', sub: 'Still from your second tithe' },
    { key: 'own', label: 'My own money', sub: 'Not from your second tithe' },
  ];
}
// What a pick saves on the expense.
export const paidFields = (key) => (String(key).startsWith('acct:') ? { paid: 'acct', acct: key.slice(5) } : String(key).startsWith('env:') ? { paid: 'env', env: key.slice(4) } : key === 'own' ? { paid: 'own' } : { paid: 'card' });
// "Feast cash", "Truist savings", "Card or another account", "My own money" ('' for an older one with none).
export function paidText(e, accounts = [], envs = []) {
  if (e.paid === 'own') return 'My own money';
  if (e.env) return envs.find((x) => x.id === e.env)?.name || 'Second tithe cash';
  if (e.paid === 'acct') return accounts.find((x) => x.id === e.acct)?.name || 'Your second tithe account';
  return e.paid === 'card' ? 'Card or another account' : '';
}
// The Feast plan's bars. expenses: as Tithes counts them (paybacks into second tithe taken off).
// → { planned, spent, left, over, pct, cats: [{ id, name, planned, spent, over, pct }] }, only
// categories with something planned or spent. Spending in a category no longer in the plan shows under Other.
export function feastBars(feastPlan, expenses, year) {
  const d = catDollars(feastPlan), { byCat } = spentBy(expenses, year), ids = new Set(d.map((c) => c.id)), by = {};
  for (const [k, v] of Object.entries(byCat)) { const id = ids.has(k) ? k : 'other'; by[id] = fromCents(cents(by[id] || 0) + cents(v)); }
  const bar = (planned, spent) => ({ planned, spent, left: Math.max(0, fromCents(cents(planned) - cents(spent))), over: spent > planned ? fromCents(cents(spent) - cents(planned)) : 0, pct: planned > 0 ? Math.min(100, (spent / planned) * 100) : spent > 0 ? 100 : 0 });
  const cats = d.map((c) => ({ id: c.id, name: c.name, ...bar(c.dollars, by[c.id] || 0) })).filter((c) => c.planned > 0 || c.spent > 0);
  const planned = fromCents(d.reduce((t, c) => t + cents(c.dollars), 0)), spent = fromCents(Object.values(by).reduce((t, v) => t + cents(v), 0));
  return { ...bar(planned, spent), cats };
}
// A day's budget at the Feast (Jen, Dec 3): what was left in Food and Entertainment when today
// began, shared over the days left (today counts). null outside the Feast or with nothing planned there.
// → { day, of, perDay, spent (today), left (today), over (today is past it) }
export const DAY_CATS = ['food', 'fun'];
export function dayBudget(feastPlan, expenses, year, today) {
  const f = feastDays(year);
  if (!f || today < f.start || today > f.end) return null;
  const planned = catDollars(feastPlan).filter((c) => DAY_CATS.includes(c.id)).reduce((t, c) => t + cents(c.dollars), 0);
  if (!planned) return null;
  const mine = expenses.filter((e) => isFeastExp(e, year) && DAY_CATS.includes(e.catId));
  const before = mine.filter((e) => e.date < today).reduce((t, e) => t + cents(fromTitheF(e)), 0);
  const spent = fromCents(mine.filter((e) => e.date === today).reduce((t, e) => t + cents(fromTitheF(e)), 0));
  const perDay = fromCents(Math.max(0, planned - before) / (daysBetween(today, f.end) + 1));
  return { day: daysBetween(f.start, today) + 1, of: f.days.length, perDay, spent, left: Math.max(0, fromCents(cents(perDay) - cents(spent))), over: spent > perDay + 0.004 };
}
// A Feast year's expenses, newest first: [{ id, data }]
export const feastExpenses = (expenses, year) => expenses.filter((r) => isFeastExp(r.data, year)).sort((a, b) => b.data.date.localeCompare(a.data.date));
// What was spent at a place (all of it, own money too): { total, count, last }
export function placeSpent(expenses, placeId) {
  const list = expenses.filter((r) => r.data.place === placeId);
  return { total: fromCents(list.reduce((t, r) => t + cents(r.data.amount), 0)), count: list.length, last: list.map((r) => r.data.date).sort().pop() || '' };
}
const mdF = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
// "Spent $64 on 10/18", "Spent $120 · 2 times, last 10/19", with " · planned about $112" when the
// cost for who's going is known. '' when nothing was spent there.
export function spentLine(ps, plannedAbout = null) {
  if (!ps.count) return '';
  const base = ps.count === 1 ? `Spent ${usdFe(ps.total)} on ${mdF(ps.last)}` : `Spent ${usdFe(ps.total)} · ${ps.count} times, last ${mdF(ps.last)}`;
  return plannedAbout != null ? `${base} · planned about ${usdFe(plannedAbout)}` : base;
}
// Paid for a stay (Paid for it): the total of its expenses.
export const stayPaid = (expenses, stayId) => fromCents(expenses.filter((r) => r.data.stay === stayId).reduce((t, r) => t + cents(r.data.amount), 0));
// "Paid $400 of $1,240", "Paid $400", or ''.
export const stayPaidLine = (paid, cost) => (paid > 0 ? (cost ? `Paid ${usdFe(paid)} of ${usdFe(cost)}` : `Paid ${usdFe(paid)}`) : '');
// What's still to pay on a stay, for Paid for it's amount (empty when its cost isn't known or it's paid).
export const stayLeft = (paid, cost) => (cost && cost > paid ? fromCents(cents(cost) - cents(paid)) : 0);
// Paid back into her second tithe on a year's shared costs (for the Feast report).
export function backsTotal(shared, backs, year) {
  const ids = new Set(shared.filter((r) => r.data.year === year).map((r) => r.id));
  return fromCents(backs.filter((b) => ids.has(b.data.shared) && b.data.to !== 'covered').reduce((t, b) => t + cents(b.data.amount), 0));
}

// ---------- the daily planner (version 0.60.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md, session P1) ----------
// A card at the top of the Feast page and a page per day, for every day she's there (travel days
// too). Open time, not appointments: nothing here goes on the calendar or makes a reminder.
//   feast_trips gains leave and home: the days she leaves home and is back ('' = worked out:
//     her stays' earliest check-in and latest check-out, else her Feast time off, else the Feast).
//   feast_plans { year, date, slot, at, place, stay, friend, recipe, words, time, until, who, cost, note }
//     one per planned thing, so two phones never clash. slot: breakfast | lunch | dinner | church | other.
//     at: 'place' (a feast_places id: a place to eat or a thing to do) | 'stay' (At the hotel) |
//     'in' (Eat in, recipe: a recipe id or '') | 'friend' (a feast_friends id) | 'words' (her words).
//     time and until: 'HH:MM' or '' (a start time, or a block). who: 'me', 'f:<family id>' or a
//     contact id. cost: about how much, for her words (a place's comes from its prices).
//   tithe_expenses, feast_shared and feast_gifts gain plan: the feast_plans id they were logged from.
export const PLAN_SLOTS = [
  { id: 'breakfast', name: 'Breakfast', meal: true, at: '08:00' },
  { id: 'lunch', name: 'Lunch', meal: true, at: '12:00' },
  { id: 'dinner', name: 'Dinner', meal: true, at: '18:00' },
  { id: 'church', name: 'Church activity', meal: false, at: '13:00' },
  { id: 'other', name: 'Other activities', meal: false, at: '14:00' },
];
export const MEALS = ['breakfast', 'lunch', 'dinner'];
export const slotOf = (id) => PLAN_SLOTS.find((x) => x.id === id) || PLAN_SLOTS[4];
const fTime = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : '');
const toMin = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

// The days she's there: { leave, home, days: [iso], feast: f, auto: { leave, home }, hint: { leave?, home? } }.
// timeOff: her Feast time off days ([iso]). hint: her hotel's dates when she set her own and they differ.
export function tripDays(year, trip, stays, timeOff = []) {
  const f = feastDays(year);
  if (!f) return null;
  const mine = ofYear(stays, year), ins = mine.map((r) => r.data.checkIn).filter(fIsDay).sort(), outs = mine.map((r) => r.data.checkOut).filter(fIsDay).sort();
  const off = [...timeOff].filter(fIsDay).sort();
  const auto = { leave: ins[0] || off[0] || f.start, home: outs[outs.length - 1] || off[off.length - 1] || f.end };
  if (auto.home < auto.leave) auto.home = auto.leave;
  const t = trip?.data || {}, leave = fIsDay(t.leave) ? t.leave : auto.leave, home = fIsDay(t.home) && t.home >= leave ? t.home : auto.home < leave ? leave : auto.home;
  const days = [];
  for (let d = leave; d <= home && days.length < 40; d = addDays(d, 1)) days.push(d);
  const hint = {};
  if (fIsDay(t.leave) && ins[0] && ins[0] !== t.leave) hint.leave = ins[0];
  if (fIsDay(t.home) && outs.length && outs[outs.length - 1] !== t.home) hint.home = outs[outs.length - 1];
  return { leave, home, days, feast: f, auto, hint };
}
// Leaving home and Back home as she typed them: { leave, home } or { error }. Within two weeks of the Feast.
export function cleanTripDays(d, year) {
  const f = feastDays(year);
  if (!f) return { error: 'That Feast isn’t on the calendar.' };
  if (!fIsDay(d.leave) || !fIsDay(d.home)) return { error: 'Pick both days.' };
  if (d.home < d.leave) return { error: 'Back home can’t be before you leave.' };
  if (d.leave < addDays(f.start, -14) || d.home > addDays(f.end, 14)) return { error: 'Pick days within two weeks of the Feast.' };
  return { leave: d.leave, home: d.home };
}
// "Leaving Thu 10/14 · Back Sun 10/24"
export const leaveText = (t) => `Leaving ${shortDate(t.leave).slice(0, 9)} · Back ${shortDate(t.home).slice(0, 9)}`;
// What a day is: 'First holy day', 'Last Great Day', 'Day 3 of 8' or 'Travel day'.
export function dayKind(f, iso) {
  if (iso < f.start || iso > f.end) return 'Travel day';
  if (iso === f.start) return 'First holy day';
  if (iso === f.end) return 'Last Great Day';
  return `Day ${daysBetween(f.start, iso) + 1} of ${f.days.length}`;
}
export const isFeastDay = (f, iso) => iso >= f.start && iso <= f.end;

// A plan as she filled it in: { data } or { error }. days: the trip's days.
export function cleanPlan(d, year, days = []) {
  if (!fIsDay(d.date) || (days.length && !days.includes(d.date))) return { error: 'Pick a day you’re there.' };
  const slot = PLAN_SLOTS.some((x) => x.id === d.slot) ? d.slot : '';
  if (!slot) return { error: 'Pick breakfast, lunch, dinner or an activity.' };
  const at = ['place', 'stay', 'in', 'friend', 'words'].includes(d.at) ? d.at : 'words';
  const words = fText(d.words, 80);
  if (at === 'place' && !d.place) return { error: slotOf(slot).meal ? 'Pick a place to eat.' : 'Pick a thing to do.' };
  if (at === 'stay' && !d.stay) return { error: 'Pick where you’re staying.' };
  if (at === 'friend' && !d.friend) return { error: 'Pick who you’re with.' };
  if (at === 'words' && !words) return { error: slot === 'church' ? 'Type the activity, like Family dance.' : slotOf(slot).meal ? 'Pick a place, or type where.' : 'Pick a thing to do, or type it.' };
  const time = fTime(d.time), until = time ? fTime(d.until) : '';
  if (until && until <= time) return { error: 'The end of the block needs to be after its start.' };
  const cost = at === 'words' || at === 'friend' || at === 'in' ? fMoney(d.cost, 20) : { v: null };
  if (cost.error) return { error: cost.error };
  const who = (Array.isArray(d.who) ? d.who : []).map(String).filter((k, i, all) => k && all.indexOf(k) === i).slice(0, 30);
  return { data: { year, date: d.date, slot, at, place: at === 'place' ? d.place : '', stay: at === 'stay' ? d.stay : '', friend: at === 'friend' ? d.friend : '', recipe: at === 'in' ? String(d.recipe || '') : '',
    words: at === 'words' || at === 'in' || at === 'friend' ? words : '', time, until, who, cost: cost.v, where: slot === 'church' ? fText(d.where, 120) : '', note: String(d.note || '').trim().slice(0, 300) } };
}
// A plan's start for sorting: its time, else its part's usual time.
const sortAt = (p) => p.time || slotOf(p.slot).at;
const slotIx = (id) => PLAN_SLOTS.findIndex((x) => x.id === id);
// A day's plans: in its parts (the day's page) or in time order (the card).
export const plansOn = (plans, iso) => plans.filter((r) => r.data.date === iso).sort((a, b) => slotIx(a.data.slot) - slotIx(b.data.slot) || sortAt(a.data).localeCompare(sortAt(b.data)));
export const plansInOrder = (plans, iso) => plansOn(plans, iso).sort((a, b) => sortAt(a.data).localeCompare(sortAt(b.data)) || slotIx(a.data.slot) - slotIx(b.data.slot));
// "6:30 pm", "1:00 pm to 4:00 pm · 3 hrs", ''
export function timeText(p) {
  if (!p.time) return '';
  if (!p.until) return formatTime(p.time);
  const mins = toMin(p.until) - toMin(p.time), h = Math.floor(mins / 60), m = mins % 60;
  const long = h && m ? `${h} hr ${m} min` : h ? `${h} hr${h > 1 ? 's' : ''}` : `${m} min`;
  return `${formatTime(p.time)} to ${formatTime(p.until)} · ${long}`;
}
// What a plan is, in her words. look: { place(id), stay(id), friend(id) → name, recipe(id) → title }
export function planLabel(p, look) {
  if (p.at === 'place') return look.place(p.place) || 'A place (removed)';
  if (p.at === 'stay') return `At ${look.stay(p.stay) || 'the hotel'}`;
  if (p.at === 'in') return ['Eat in', look.recipe(p.recipe), p.words].filter(Boolean).join(' · ');
  if (p.at === 'friend') return [`With ${look.friend(p.friend) || 'friends'}`, p.words].filter(Boolean).join(' · ');
  return p.words;
}
// The days a place is planned: "Mon dinner, Thu breakfast" ('' for none).
export function plannedText(plans, placeId) {
  return plans.filter((r) => r.data.at === 'place' && r.data.place === placeId).sort((a, b) => a.data.date.localeCompare(b.data.date) || slotIx(a.data.slot) - slotIx(b.data.slot))
    .map((r) => `${FEAST_WEEKDAYS[weekday(r.data.date)]} ${slotOf(r.data.slot).meal ? slotOf(r.data.slot).name.toLowerCase() : ''}`.trim()).join(', ');
}
// The first day a place is planned (for Sort by Day planned): a plan, else its older one-day pick.
export function firstPlanned(plans, r) {
  const ds = plans.filter((p) => p.data.at === 'place' && p.data.place === r.id).map((p) => p.data.date).sort();
  return ds[0] || r.data.day || '';
}
export const plannedOn = (plans, placeId, iso) => plans.some((p) => p.data.at === 'place' && p.data.place === placeId && p.data.date === iso);
// Places for a part of a day, the ones that fit first: planned for that day, then something they
// want served that weekday ("Prime rib today"), then the cuisine or category named for the meal
// ("Breakfast" for breakfast), then A to Z. → [{ r, why }]
export function placesFor(places, plans, year, kind, slot, iso) {
  const wd = weekday(iso), meal = slotOf(slot).name.toLowerCase();
  return places.filter((r) => r.data.year === year && r.data.kind === kind).map((r) => {
    const planned = r.data.day === iso || plannedOn(plans, r.id, iso);
    const served = itemsOf(r.data).filter((it) => it.days?.length && it.days.includes(wd)).map((it) => it.name);
    const named = low(r.data.cat) === meal;
    return { r, rank: planned ? 0 : served.length ? 1 : named ? 2 : 3, why: planned ? 'Planned for this day' : served.length ? `${served.join(', ')} today` : '' };
  }).sort((a, b) => a.rank - b.rank || a.r.data.name.localeCompare(b.r.data.name)).map(({ r, why }) => ({ r, why }));
}
// Places she planned for a day the older way (one day on the place), not yet in a meal or activity.
export const waitingOn = (places, plans, year, iso) => places.filter((r) => r.data.year === year && r.data.day === iso && !plannedOn(plans, r.id, iso)).sort((a, b) => a.data.name.localeCompare(b.data.name));
// Church activities from earlier Feasts, as chips (newest first, each once).
export function churchNames(plans, year) {
  const seen = new Set(), out = [];
  for (const r of [...plans].filter((p) => p.data.slot === 'church' && p.data.words).sort((a, b) => b.data.date.localeCompare(a.data.date))) {
    const k = low(r.data.words); if (seen.has(k)) continue; seen.add(k); out.push(r.data.words);
  }
  return out.slice(0, 10);
}
// The card's line: { planned (days with anything), of, dinners (days with no dinner) }.
export function planSummary(plans, days) {
  const on = (iso) => plans.filter((r) => r.data.date === iso);
  return { planned: days.filter((d) => on(d).length).length, of: days.length, dinners: days.filter((d) => !on(d).some((r) => r.data.slot === 'dinner')).length };
}
// "5 of 10 days planned · 3 dinners still open"
export const summaryText = (s) => [`${s.planned} of ${s.of} day${s.of === 1 ? '' : 's'} planned`, s.dinners ? `${s.dinners} dinner${s.dinners === 1 ? '' : 's'} still open` : 'Every dinner planned'].join(' · ');
// The day the card opens on: today while she's there; before, the first day with a meal still open; after, the first day.
export function cardDay(t, plans, today) {
  if (today >= t.leave && today <= t.home) return today;
  if (today < t.leave) return t.days.find((d) => MEALS.some((m) => !plans.some((r) => r.data.date === d && r.data.slot === m))) || t.days[0];
  return t.days[0];
}
// What was logged against a plan: { spent, paidBy: [names], split } from Log expense, a shared cost
// or someone else paying. An expense logged at the same place on the same day (from Feast money)
// counts too, when no plan was picked.
export function planPaid(plan, expenses, shared, gifts) {
  const p = plan.data, mine = expenses.filter((r) => r.data.plan === plan.id || (!r.data.plan && p.at === 'place' && r.data.place === p.place && r.data.date === p.date));
  const sh = shared.filter((r) => r.data.plan === plan.id), gs = gifts.filter((r) => r.data.plan === plan.id);
  const spent = fromCents(mine.reduce((t, r) => t + cents(r.data.amount), 0) + sh.filter((r) => !r.data.titheExpense || !mine.some((e) => e.id === r.data.titheExpense)).reduce((t, r) => t + cents(r.data.amount), 0));
  return { spent, count: mine.length + sh.length, split: sh.length > 0, paidBy: gs.map((r) => r.data.name || ''), gifts: gs };
}
// A day's spending (all Feast expenses dated that day, her own money too).
export const daySpent = (expenses, year, iso) => fromCents(expenses.filter((r) => r.data.holyDayId === feastHolyId(year) && r.data.date === iso).reduce((t, r) => t + cents(r.data.amount), 0));
// The category a plan's expense starts with: Food for a meal, Entertainment for the rest.
export const planKind = (p) => (slotOf(p.slot).meal ? 'eat' : 'do');

// ---------- the Feast's services (version 0.61.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P2, SERVICES-PLAN.md S2) ----------
// The Services tile (the whole Feast) and each day of the planner (one day) read and change the
// same records: two doors, one set of records.
//   feast_trips gains svc: { every, holy } ('HH:MM' or ''): the Feast site's times, typed once.
//     every: each Feast day; holy: a second service on the first holy day and the Last Great Day.
//   services { date, slot: 1 | 2, kind: 'feast', time, speaker, speakerText, status, why, whyText, note, feel, off }
//     id svcId(date, slot), so two phones marking the same service make one record. Saved only when
//     she changes something; until then a day's services come from the trip's times.
//     speaker: Bible study's speaker reference ({ id, title, first, last }) or null; speakerText: a
//     name from a pasted list she kept as typed. status: '' | 'went' | 'online' (its own, never
//     counted as went) | 'missed'. why (missed): one of SVC_WHY; whyText: her words for Other.
//     feel: the How I feel check-in for Missed because sick. off: no service that day.
export const svcId = (date, slot) => `svc-${date}-${slot}`;
export const SVC_STATUS = { went: 'Went', online: 'Watched online', missed: 'Missed' };
export const SVC_WHY = [['sick', 'Sick'], ['weather', 'Weather'], ['travel', 'Travel'], ['car', 'Car trouble'], ['work', 'Work'], ['other', 'Other']];
export const svcWhyWord = (id) => SVC_WHY.find((w) => w[0] === id)?.[1] || '';
// The two holy days of the Feast, the days with a second service.
export const isFeastHoly = (f, iso) => !!f && (iso === f.start || iso === f.end);
export const svcTimesOf = (trip) => ({ every: fTime(trip?.data.svc?.every), holy: fTime(trip?.data.svc?.holy) });
// The times as she typed them: { svc } or { error }.
export function cleanSvcTimes(d) {
  const every = fTime(d.every), holy = fTime(d.holy);
  if (!every && !holy) return { error: 'Type the time of the services, like 10:00 am.' };
  if (every && holy && every === holy) return { error: 'The holy days’ second service needs another time.' };
  return { svc: { every, holy } };
}
// "Every day 10:00 am · Also 2:00 pm on the holy days"
export function svcTimesText(t) {
  return [t.every ? `Every day ${formatTime(t.every)}` : '', t.holy ? `${t.every ? 'Also ' : ''}${formatTime(t.holy)} on the holy days` : ''].filter(Boolean).join(' · ');
}
const svcBlank = { kind: 'feast', time: '', speaker: null, speakerText: '', status: '', why: '', whyText: '', note: '', feel: null, off: false };
// A day's services, in time order: [{ id, date, slot, own (a record is saved), ...the record's fields }].
// recs: services records [{ id, data }]. Only Feast days have services.
export function servicesOn(f, trip, recs, iso) {
  if (!f || !isFeastDay(f, iso)) return [];
  const t = svcTimesOf(trip), out = [];
  for (const slot of [1, 2]) {
    const id = svcId(iso, slot), r = recs.find((x) => x.id === id), base = slot === 1 ? t.every : isFeastHoly(f, iso) ? t.holy : '';
    if (r?.data.off) continue;
    const time = fTime(r?.data.time) || base;
    if (!time) continue;
    out.push({ ...svcBlank, ...(r?.data || {}), id, date: iso, slot, time, own: !!r, base });
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}
// Services she took off a day (No service this day), so the day can offer them back.
export const svcOffOn = (recs, iso) => recs.filter((r) => r.data.date === iso && r.data.off).map((r) => r.data.slot);
// The record a service saves: what's kept, tidied. { data } or { error }.
export function cleanFeastSvc(d) {
  if (!fIsDay(d.date) || ![1, 2].includes(Number(d.slot))) return { error: 'That service isn’t on the Feast.' };
  const time = fTime(d.time);
  if (!time && !d.off) return { error: 'Type the time of the service.' };
  const status = Object.hasOwn(SVC_STATUS, d.status) ? d.status : '';
  const why = status === 'missed' && SVC_WHY.some((w) => w[0] === d.why) ? d.why : '';
  const whyText = why === 'other' ? fText(d.whyText, 60) : '';
  if (why === 'other' && !whyText) return { error: 'Type why you missed it, or pick another reason.' };
  const sp = d.speaker && d.speaker.id ? { id: String(d.speaker.id), title: d.speaker.title || '', first: d.speaker.first || '', last: d.speaker.last || '' } : null;
  return { data: { date: d.date, slot: Number(d.slot), kind: 'feast', time, speaker: sp, speakerText: sp ? '' : fText(d.speakerText, 60), status, why, whyText,
    note: String(d.note || '').trim().slice(0, 300), feel: why === 'sick' && d.feel ? String(d.feel) : null, off: !!d.off } };
}
// "Mr. Jon Smith", a name kept as typed, or ''.
export const svcSpeaker = (v) => speakerName(v.speaker) || v.speakerText || '';
// "Went", "Watched online", "Missed: sick", "Missed: Flat tire".
export function svcStatusText(v) {
  if (!v.status) return '';
  if (v.status !== 'missed') return SVC_STATUS[v.status];
  const w = v.why === 'other' ? v.whyText : svcWhyWord(v.why).toLowerCase();
  return w ? `Missed: ${w}` : 'Missed';
}
// Has it started? (Went, Watched online and Missed show from its start on.) now: 'HH:MM' today.
export const svcStarted = (v, today, now) => v.date < today || (v.date === today && now >= v.time);
// The sermons in Bible study for a day's services: that day, that speaker; a sermon with no
// speaker or another one goes to a service she went to or watched that has no speaker, in time
// order. list: servicesOn(); entries: study records. → { [service id]: entry }
export function svcSermons(entries, list) {
  if (!list.length) return {};
  const day = list[0].date, out = {}, used = new Set();
  const sermons = entries.filter((e) => e.data.kind === 'sermon' && e.data.done === day).sort((a, b) => (a.data.at || 0) - (b.data.at || 0));
  for (const v of list) {
    const e = v.speaker?.id && sermons.find((x) => !used.has(x.id) && x.data.speaker?.id === v.speaker.id);
    if (e) { out[v.id] = e; used.add(e.id); }
  }
  const ids = new Set(list.map((v) => v.speaker?.id).filter(Boolean));
  const rest = sermons.filter((x) => !used.has(x.id) && !(x.data.speaker?.id && ids.has(x.data.speaker.id)));
  for (const v of list.filter((x) => !out[x.id] && !x.speaker?.id && (x.status === 'went' || x.status === 'online'))) {
    const e = rest.shift(); if (!e) break; out[v.id] = e;
  }
  return out;
}
export const sermonText = (e) => e.data.title || passagesText(e.data.passages || []) || 'Sermon';
// The Feast's count: { went, online, missed, why: { sick: 1 }, of }.
export function svcCounts(list) {
  const c = { went: 0, online: 0, missed: 0, why: {}, of: list.length };
  for (const v of list) {
    if (v.status) c[v.status]++;
    if (v.status === 'missed' && v.why) c.why[v.why] = (c.why[v.why] || 0) + 1;
  }
  return c;
}
// "Went 5 · Watched online 1 · Missed 2 (sick 1, weather 1)", or '' before any is marked.
export function svcCountsText(c) {
  const why = Object.entries(c.why).map(([k, n]) => `${k === 'other' ? 'other' : svcWhyWord(k).toLowerCase()} ${n}`).join(', ');
  return [c.went ? `Went ${c.went}` : '', c.online ? `Watched online ${c.online}` : '', c.missed ? `Missed ${c.missed}${why ? ` (${why})` : ''}` : ''].filter(Boolean).join(' · ');
}

// ---- Paste the speaker list ----
// The Feast's list as it was sent, one line at a time: "Mon 10/18 10:00 Jon Smith", "Oct 18:" then
// "10 am – Mr. Jon Smith" under it. → [{ line, date, time, name }]: a line with no day takes the day
// above it; no time means the day's first service. Lines that aren't a service are left out.
const SVC_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function parseSpeakerList(text, year) {
  const out = [];
  let day = '';
  for (const raw of String(text || '').split(/\r?\n/).slice(0, 80)) {
    let line = raw.trim();
    if (!line) continue;
    let date = '', m;
    if ((m = /(?:^|\b)(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?\b/.exec(line))) { date = `${year}-${String(m[1]).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; line = line.replace(m[0], ' '); }
    else if ((m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/i.exec(line))) { date = `${year}-${String(SVC_MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${String(m[2]).padStart(2, '0')}`; line = line.replace(m[0], ' '); }
    if (date && !fIsDay(date)) date = '';
    line = line.replace(/\b(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(day|nesday|sday|urday)?\b\.?,?/gi, ' ');
    let time = '';
    if ((m = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?=[\s,–—:-]|$)/i.exec(line)) && (m[2] || m[3])) {
      let h = Number(m[1]); const mm = m[2] || '00', pm = /^p/i.test(m[3] || ''), am = /^a/i.test(m[3] || '');
      if (pm && h < 12) h += 12; if (am && h === 12) h = 0; if (!m[3] && h >= 1 && h <= 7) h += 12; // a bare 2:00 is the afternoon
      if (h < 24 && Number(mm) < 60) time = `${String(h).padStart(2, '0')}:${mm}`;
      line = line.replace(m[0], ' ');
    }
    const name = line.replace(/\b(speaker|sermon|sermonette|service|services|morning|afternoon|day\s*\d+)\b:?/gi, ' ').replace(/[–—:,;|()-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (date && !name && !time) { day = date; continue; }
    if (date) day = date;
    if (!day || !/[a-z]/i.test(name)) continue;
    out.push({ line: raw.trim(), date: day, time, name });
  }
  return out;
}
// The speakers a pasted name could be (COGWA's and hers), best first; a title like Mr. is left out.
export function matchSpeakers(list, name) {
  const { first, last } = splitName(name);
  return last ? findSpeakers(list, [first, last].filter(Boolean).join(' ')) : [];
}
// Which service a pasted line goes to: the one at its time that day, else the day's first. → a servicesOn row or null.
export function svcForLine(f, trip, recs, x) {
  const list = servicesOn(f, trip, recs, x.date);
  if (!list.length) return null;
  return (x.time && list.find((v) => v.time === x.time)) || (!x.time ? list[0] : null);
}

// ---- The night before (0.61.0) ----
// "Your plan for tomorrow", at her time ('HH:MM', '' for off), each evening from the night before
// Leaving home to the night before Back home. t: tripDays(). Never says what's planned.
export function planPushes(t, time, today, timeZone, now = Date.now()) {
  if (!t || !fTime(time)) return [];
  const out = [];
  for (const d of t.days) {
    const eve = addDays(d, -1);
    if (eve < today) continue;
    const at = localToUtc(eve, time, timeZone);
    if (at >= now) out.push({ at, text: 'Your plan for tomorrow', tag: `feastplan-${d.replace(/-/g, '')}` });
  }
  return out;
}
// The tomorrow a reminder opens ('feastplan-20271018' → '2027-10-18'), or ''.
export const planDayOfTag = (tag) => { const m = /^feastplan-(\d{4})(\d{2})(\d{2})$/.exec(String(tag || '')); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

// ---------- the journal (version 0.62.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P3) ----------
// A Journal tile on the Feast page and Log journal entry on each day of the planner, as many
// entries a day as she likes. Each entry is its own record, so two phones never clash:
//   feast_journal { year, date, at ('HH:MM', when it was written), text, photos: [{ id, kind: 'photo' }] }
//     photos: up to 6, shrunk on her phone to 1,200 px before they're locked, kept like receipt photos.
export const JOURNAL_PHOTOS = 6;
// An entry as she wrote it: { data } or { error }. days: the trip's days; never a day after today.
export function cleanJournal(d, year, days, today) {
  if (!fIsDay(d.date) || (days.length && !days.includes(d.date)) || d.date > today) return { error: 'Pick a day you were there.' };
  const text = String(d.text || '').replace(/\r\n/g, '\n').trim().slice(0, 5000);
  const photos = (Array.isArray(d.photos) ? d.photos : []).filter((x) => x && x.id).slice(0, JOURNAL_PHOTOS).map((x) => ({ id: String(x.id), kind: 'photo' }));
  if (!text && !photos.length) return { error: 'Write a few words or add a photo first.' };
  return { data: { year, date: d.date, at: fTime(d.at) || '12:00', text, photos } };
}
// A year's entries, and a day's in the order they were written.
export const journalOf = (entries, year) => entries.filter((r) => r.data.year === year);
export const journalOn = (entries, iso) => entries.filter((r) => r.data.date === iso).sort((a, b) => a.data.at.localeCompare(b.data.at));
// The Journal tile: "6 entries · 4 days", or "Write about your Feast".
export function journalLine(entries, year) {
  const list = journalOf(entries, year), n = list.length, days = new Set(list.map((r) => r.data.date)).size;
  return n ? `${n} entr${n === 1 ? 'y' : 'ies'} · ${days} day${days === 1 ? '' : 's'}` : 'Write about your Feast';
}
// The days she can write about, newest first: the trip's days up to today.
export const journalDays = (t, today) => t.days.filter((d) => d <= today).reverse();
// The day a new entry starts on: today while she's there, else the last day she was there.
export const journalStart = (t, today) => journalDays(t, today)[0] || '';
// What Lifehack already knows about a day, shown above its entries so she doesn't write it twice:
// her How I feel, the services (speaker, went or missed, the sermon), where they ate (stars, who
// ate what), what they did, what was spent and who paid for something. → [{ k, text }]
//   checkIns: How I feel check-ins that day. services: servicesOn() for the day. sermons: svcSermons().
//   plans: plansOn() for the day. places: feast_places records. spent: daySpent(). gifts: feast_gifts records.
//   look: as planLabel's, and who(key, name) → a name.
export function journalKnown({ date, checkIns = [], services = [], sermons = {}, plans = [], places = [], spent = 0, gifts = [], look }) {
  const out = [], place = (id) => places.find((r) => r.id === id);
  const mood = flDayMood(checkIns), face = mood ? flFace(mood) : null, sym = flDaySymptoms(checkIns);
  if (face || sym.length) out.push({ k: 'feel', text: ['How you felt:', [face ? `${face[1]} ${face[2]}` : '', sym.join(', ')].filter(Boolean).join(' · ')].join(' ') });
  for (const v of services) {
    const e = sermons[v.id];
    out.push({ k: 'svc', text: [`${formatTime(v.time)} service`, svcSpeaker(v), svcStatusText(v), e ? `Sermon: ${sermonText(e)}` : ''].filter(Boolean).join(' · ') });
  }
  const rated = (d) => (d && d.went ? [d.starsUs ? `${d.starsUs}★` : '', ateLine(d.ate)].filter(Boolean) : []);
  const seen = new Set();
  for (const r of plans) {
    const p = r.data, s = slotOf(p.slot), pl = p.at === 'place' ? place(p.place) : null;
    if (pl) seen.add(pl.id);
    out.push({ k: s.meal ? 'meal' : 'do', text: [s.meal ? `${s.name} · ${planLabel(p, look)}` : planLabel(p, look), ...rated(pl?.data)].join(' · ') });
  }
  for (const r of places.filter((x) => x.data.went === date && !seen.has(x.id)).sort((a, b) => a.data.name.localeCompare(b.data.name))) {
    out.push({ k: r.data.kind === 'do' ? 'do' : 'meal', text: [r.data.kind === 'do' ? `Did ${r.data.name}` : `Ate at ${r.data.name}`, ...(r.data.kind === 'do' && r.data.did ? [r.data.did] : []), ...rated(r.data)].join(' · ') });
  }
  if (spent) out.push({ k: 'spent', text: `Spent ${usdFe(spent)}` });
  for (const g of gifts.filter((x) => x.data.on === date)) out.push({ k: 'gift', text: `${look.who ? look.who(g.data.key, g.data.name) : g.data.name || 'Someone'} paid for ${g.data.what}${g.data.amount ? ` (${usdFe(g.data.amount)})` : ''}` });
  return out;
}
// The print's two kinds: the plan to carry (before and during the Feast) and the whole Feast (after).
export const printKindFor = (t, today) => (t && today > t.home ? 'feast' : 'carry');
