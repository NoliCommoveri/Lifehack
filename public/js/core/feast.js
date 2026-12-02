// Holy Days and the Feast trip (Phase 13, session H1, docs/HOLY-DAYS-PLAN.md). The rules only: no
// screens, no storage. Shared by the app and the prototype.
//
// Records (encrypted and synced like everything else, one record per thing so two phones never clash):
//   feast_trips   { year, site }                       one per Feast year, id feastTripId(year)
//   feast_stays   { year, name, address, phone, checkIn, checkOut, confirm, cost, booked, note, onCal }
//   feast_places  { year, kind: 'eat' | 'do', name, where, link, note, day, went }
//   feast_friends { year, contactId, name, site, note }   site '' means the same site as hers
// Feast money stays in Tithes (Feast plan, second tithe expenses); nothing here touches it.
import { addDays, daysBetween, mdy, shortDate } from './dates.js';
import { comingFeast, holyDaysOf } from './holydays.js';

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
const fMoney = (v) => { const s = String(v ?? '').trim().replace(/[$,\s]/g, ''); if (!s) return { v: null }; const n = Number(s); return Number.isFinite(n) && n >= 0 && n < 1e6 ? { v: Math.round(n * 100) / 100 } : { error: 'Type the cost in dollars, like 1200, or leave it empty.' }; };
export function cleanStay(d, year) {
  const name = fText(d.name, 80);
  if (!name) return { error: 'Type where you’re staying, like Hampton Inn.' };
  const cost = fMoney(d.cost);
  if (cost.error) return { error: cost.error };
  const checkIn = fIsDay(d.checkIn) ? d.checkIn : '', checkOut = fIsDay(d.checkOut) ? d.checkOut : '';
  if (checkIn && checkOut && checkOut < checkIn) return { error: 'Check out can’t be before check in.' };
  return { data: { year, name, address: fText(d.address, 200), phone: fText(d.phone, 30), checkIn, checkOut, confirm: fText(d.confirm, 40), cost: cost.v, booked: !!d.booked, note: String(d.note || '').trim().slice(0, 500), onCal: !!d.onCal } };
}
export function cleanPlace(d, year, today) {
  const name = fText(d.name, 80);
  if (!name) return { error: d.kind === 'do' ? 'Type what it is, like Dino Mini Golf.' : 'Type the place, like The Crab Shack.' };
  const went = fIsDay(d.went) ? d.went : '';
  if (went && went > today) return { error: 'The day you went can’t be after today.' };
  let link = fText(d.link, 300);
  if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
  return { data: { year, kind: d.kind === 'do' ? 'do' : 'eat', name, where: fText(d.where, 200), link, note: String(d.note || '').trim().slice(0, 500), day: fIsDay(d.day) ? d.day : '', went } };
}
export function cleanFriend(d, year) {
  if (!d.contactId && !fText(d.name, 80)) return { error: 'Pick who’s going, or type their name.' };
  return { data: { year, contactId: d.contactId || null, name: fText(d.name, 80), site: d.sameSite === false ? fText(d.site, 80) : '', note: String(d.note || '').trim().slice(0, 300) } };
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
// Friends going: at her site first, then other sites, by site.
export function friendsOf(friends, year, nameOf) {
  const list = ofYear(friends, year).map((r) => ({ ...r, who: (r.data.contactId && nameOf(r.data.contactId)) || r.data.name || 'Someone' }))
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
export const placeLine = (d) => (d.went ? `Went ${mdy(d.went)}` : [d.day ? `Plan for ${shortDate(d.day).slice(0, 9)}` : '', d.where].filter(Boolean).join(' · '));
// The Feast page's tiles' small lines.
export function tileLines(cx) {
  const n = (list) => list.length;
  const eat = cx.eat, todo = cx.todo;
  return {
    stay: cx.stays[0] ? cx.stays.map((r) => r.data.name).join(', ') : 'Add where you’re staying',
    eat: n(eat.todo) + n(eat.went) ? [n(eat.todo) ? `${n(eat.todo)} to try` : '', n(eat.went) ? `went to ${n(eat.went)}` : ''].filter(Boolean).join(' · ') : 'Add a place to eat',
    todo: n(todo.todo) + n(todo.went) ? [n(todo.todo) ? `${n(todo.todo)} to do` : '', n(todo.went) ? `did ${n(todo.went)}` : ''].filter(Boolean).join(' · ') : 'Add something to do',
    friends: cx.friends.count ? `${cx.friends.count} going` : 'Add a friend',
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
