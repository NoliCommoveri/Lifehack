// Sabbath and holy day services all year (version 0.71.0, Jen, Dec 2 and 22, docs/SERVICES-PLAN.md S1).
// Plain rules, no screen code. The Feast's services (S2) keep their rules in core/feast.js; this file
// answers "what services are on this day" for every day, the Feast's included, from the same records.
//
//   settings svcUsual: [{ from, sabbath, holy, holy2, passover, place, placeText }], oldest first.
//     Her usual times ('HH:MM' or ''), each from a day on, so changing them never changes the past.
//     holy: '' means the same as the Sabbath. holy2: a second service on holy days. place: Bible
//     study's congregation reference, or placeText in her words.
//   services gain place and placeText (S2's record otherwise); kind is sabbath | holy | passover | feast.
//     A service with no record comes from the usual times. Once it's marked it keeps its own time and place.
import { addDays, localToUtc, weekday } from './dates.js';
import { holyDaysBetween } from './holydays.js';
import { cleanFeastSvc, feastDays, isFeastDay, servicesOn, svcCounts, svcId, svcStarted, tripOf } from './feast.js';

const svTime = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : '');
const svText = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const svFeastOn = (iso) => { const f = feastDays(Number(iso.slice(0, 4))); return f && isFeastDay(f, iso) ? f : null; };

// Which service day it is: { kind, name } or null. Passover's service is the evening before its date;
// a holy day on a Saturday is that holy day.
export function svcDayKind(iso) {
  if (svFeastOn(iso)) return { kind: 'feast', name: 'Feast service' };
  if (holyDaysBetween(addDays(iso, 1), addDays(iso, 1)).some((h) => h.key === 'passover')) return { kind: 'passover', name: 'Passover service' };
  const h = holyDaysBetween(iso, iso).find((x) => x.key !== 'passover');
  if (h) return { kind: 'holy', name: `${h.name} service` };
  return weekday(iso) === 6 ? { kind: 'sabbath', name: 'Sabbath service' } : null;
}
// Her usual times on a day, or null before she set any.
export const usualOn = (list, iso) => [...(list || [])].filter((u) => u.from <= iso).sort((a, b) => a.from.localeCompare(b.from)).pop() || null;
function svBases(kind, u) {
  if (!u) return ['', ''];
  if (kind === 'sabbath') return [svTime(u.sabbath), ''];
  if (kind === 'holy') return [svTime(u.holy) || svTime(u.sabbath), svTime(u.holy2)];
  return kind === 'passover' ? [svTime(u.passover), ''] : ['', ''];
}
const svBlank = { time: '', speaker: null, speakerText: '', status: '', why: '', whyText: '', note: '', feel: null, off: false, place: null, placeText: '' };
// One slot of a day that isn't the Feast's, whether or not there's a service in it.
function svSlot(cx, iso, slot, day) {
  const id = svcId(iso, slot), r = cx.recs.find((x) => x.id === id), u = usualOn(cx.usual, iso), base = svBases(day.kind, u)[slot - 1];
  const own = r && (r.data.place || r.data.placeText) ? r.data : u;
  return { ...svBlank, ...(r?.data || {}), id, date: iso, slot, kind: day.kind, name: day.name, time: svTime(r?.data.time) || base, base, own: !!r,
    place: own?.place || null, placeText: own?.place ? '' : own?.placeText || '', basePlace: u?.place || null, basePlaceText: u?.placeText || '' };
}
// A day's services, in time order. cx: { trips, recs (services records), usual (svcUsual) }.
export function servicesOnDay(cx, iso) {
  const day = svcDayKind(iso);
  if (!day) return [];
  if (day.kind === 'feast') return servicesOn(svFeastOn(iso), tripOf(cx.trips, Number(iso.slice(0, 4))), cx.recs, iso).map((v) => ({ ...v, kind: 'feast', name: day.name }));
  return [1, 2].map((slot) => svSlot(cx, iso, slot, day)).filter((v) => !v.off && v.time).sort((a, b) => a.time.localeCompare(b.time));
}
// A service by its id, or the free slot it would take (not the Feast's: feastview.js finds those). null if that day has none.
export function findYearSvc(cx, id) {
  const m = /^svc-(\d{4}-\d{2}-\d{2})-([12])$/.exec(id || ''), day = m && svcDayKind(m[1]);
  if (!day || day.kind === 'feast') return null;
  const v = svSlot(cx, m[1], Number(m[2]), day);
  return v.off ? { ...v, off: false, time: v.base } : v;
}
// Her usual time today for that kind of day, to fill in a service from before she set her times.
export const usualTimeNow = (cx, iso, today) => svBases(svcDayKind(iso)?.kind, usualOn(cx.usual, today))[0];
// The record a service saves: { data } or { error }. A Feast service is kept just as S2 keeps it.
// One that isn't marked yet leaves out a time or place that's the usual one, so it follows a change.
export function cleanSvc(v) {
  const r = cleanFeastSvc(v);
  if (r.error || v.kind === 'feast' || !v.kind) return r;
  const d = { ...r.data, kind: v.kind, place: v.place || null, placeText: v.place ? '' : svText(v.placeText, 60) };
  if (!d.status) {
    if (d.time === v.base) d.time = '';
    if ((d.place?.id || '') === (v.basePlace?.id || '') && d.placeText === (v.basePlaceText || '')) { d.place = null; d.placeText = ''; }
  }
  return { data: d };
}

// Her usual times as she filled them in: { data } or { error }.
export function cleanUsual(d) {
  const sabbath = svTime(d.sabbath), holy = svTime(d.holy), holy2 = svTime(d.holy2), passover = svTime(d.passover);
  if (!sabbath) return { error: 'Type the time of Sabbath services, like 2:00 pm.' };
  if (holy2 && holy2 === (holy || sabbath)) return { error: 'The second holy day service needs another time.' };
  return { data: { sabbath, holy, holy2, passover, place: d.place || null, placeText: d.place ? '' : svText(d.placeText, 60) } };
}
// The list with these times from today on.
export const usualFrom = (list, data, today) => [...(list || []).filter((u) => u.from < today), { ...data, from: today }];

// The next service days from today: [{ date, name, list }]. list is empty for a day she said has none.
export function comingSvcDays(cx, today, n = 8, days = 120) {
  const out = [];
  for (let i = 0, d = today; i < days && out.length < n; i++, d = addDays(d, 1)) {
    const k = svcDayKind(d);
    if (!k) continue;
    const list = servicesOnDay(cx, d);
    if (list.length || (k.kind !== 'feast' && svBases(k.kind, usualOn(cx.usual, d)).some(Boolean))) out.push({ date: d, name: k.name, list });
  }
  return out;
}
// A year's services that have started (or are marked), oldest first.
export function yearSvcs(cx, year, today, now) {
  const out = [], last = today < `${year}-12-31` ? today : `${year}-12-31`;
  for (let d = `${year}-01-01`; d <= last; d = addDays(d, 1)) out.push(...servicesOnDay(cx, d).filter((v) => v.status || svcStarted(v, today, now)));
  return out;
}
// { went, online, missed, why, of, none }: none is not marked.
export function yearCounts(list) { const c = svcCounts(list); return { ...c, none: list.length - c.went - c.online - c.missed }; }
// The years with a service in them, newest first; this year always.
export const svcYears = (cx, today) => [...new Set([today.slice(0, 4), ...cx.recs.filter((r) => !r.data.off && r.data.date <= today).map((r) => r.data.date.slice(0, 4))])].sort().reverse().map(Number);

// The night before (Jen, Dec 2 and 22: her time all year, Fridays too): "A service is tomorrow", for
// the next `days` days. planned: the days that already have "Your plan for tomorrow" (the Feast trip's).
export function svcEvePushes(cx, planned, time, today, timeZone, now = Date.now(), days = 30) {
  if (!svTime(time)) return [];
  const out = [];
  for (let i = 0; i <= days; i++) {
    const eve = addDays(today, i), d = addDays(eve, 1);
    if (planned.includes(d) || !servicesOnDay(cx, d).length) continue;
    const at = localToUtc(eve, time, timeZone);
    if (at >= now) out.push({ at, text: 'A service is tomorrow', tag: `svc-${d.replace(/-/g, '')}` });
  }
  return out;
}
