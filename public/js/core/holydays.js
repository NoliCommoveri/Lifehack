// Holy days (Fix 13). Dates are copied from COGWA's published festival calendar
// (members.cogwa.org/calendars/festival-calendar, read Nov 28, 2026), never calculated.
// That page lists 2026 to 2028. Later years are worked out from the Hebrew calendar built into
// the browser and marked estimated, until COGWA publishes them and they're copied in here.
// Daytime dates; every holy day begins at sunset the evening before.
import { addDays, parseISO, weekday } from './dates.js';

export const HOLY_DAY_NAMES = {
  passover: 'Passover',
  ub1: 'First Day of Unleavened Bread',
  ub7: 'Last Day of Unleavened Bread',
  pentecost: 'Pentecost',
  trumpets: 'Feast of Trumpets',
  atonement: 'Day of Atonement',
  tabernacles: 'Feast of Tabernacles',
  lgd: 'Last Great Day',
};

// From COGWA's festival calendar. Unleavened Bread and Tabernacles are first days;
// their last days follow (UB: 7 days; Tabernacles: 7 days, then the Last Great Day).
const COGWA = {
  2026: { passover: '2026-04-01', ub1: '2026-04-02', ub7: '2026-04-08', pentecost: '2026-05-24', trumpets: '2026-09-12', atonement: '2026-09-21', tabernacles: '2026-09-26', lgd: '2026-10-03' },
  2027: { passover: '2027-04-21', ub1: '2027-04-22', ub7: '2027-04-28', pentecost: '2027-06-13', trumpets: '2027-10-02', atonement: '2027-10-11', tabernacles: '2027-10-16', lgd: '2027-10-23' },
  2028: { passover: '2028-04-10', ub1: '2028-04-11', ub7: '2028-04-17', pentecost: '2028-06-04', trumpets: '2028-09-21', atonement: '2028-09-30', tabernacles: '2028-10-05', lgd: '2028-10-12' },
};
export const PUBLISHED_THROUGH = 2028;

// The Gregorian date of a Hebrew month and day, searched within a window of that year.
let fmt;
function hebrewDate(year, month, day, fromMD, toMD) {
  fmt ||= new Intl.DateTimeFormat('en-u-ca-hebrew', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  for (let d = `${year}-${fromMD}`; d <= `${year}-${toMD}`; d = addDays(d, 1)) {
    const { y, m, d: dd } = parseISO(d);
    const parts = fmt.formatToParts(new Date(Date.UTC(y, m - 1, dd, 12)));
    if (parts.find((p) => p.type === 'month')?.value === month && Number(parts.find((p) => p.type === 'day')?.value) === day) return d;
  }
  return null;
}

// Worked out from the Hebrew calendar. Pentecost is counted COGWA's way: 50 days from the
// Sunday during the Days of Unleavened Bread (this matches every year COGWA has published).
export function estimateYear(year) {
  const passover = hebrewDate(year, 'Nisan', 14, '03-01', '05-15');
  const trumpets = hebrewDate(year, 'Tishri', 1, '08-25', '10-31');
  if (!passover || !trumpets) return null;
  const ub1 = addDays(passover, 1);
  let sunday = ub1; while (weekday(sunday) !== 0) sunday = addDays(sunday, 1);
  return { passover, ub1, ub7: addDays(ub1, 6), pentecost: addDays(sunday, 49), trumpets, atonement: addDays(trumpets, 9), tabernacles: addDays(trumpets, 14), lgd: addDays(trumpets, 21) };
}

// One year's holy days, in order: [{ id: '2027-tabernacles', key, name, date, end?, year, estimated }]
const cache = new Map();
export function holyDaysOf(year) {
  if (cache.has(year)) return cache.get(year);
  const published = COGWA[year];
  const d = published || estimateYear(year);
  const list = d ? Object.keys(HOLY_DAY_NAMES).map((key) => ({
    id: `${year}-${key}`, key, year, name: HOLY_DAY_NAMES[key], date: d[key], estimated: !published,
    ...(key === 'tabernacles' ? { end: addDays(d.tabernacles, 6) } : {}),
  })) : [];
  cache.set(year, list);
  return list;
}

// Holy days between two dates (inclusive), in order.
export function holyDaysBetween(from, to) {
  const out = [];
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) out.push(...holyDaysOf(y));
  return out.filter((h) => h.date >= from && h.date <= to);
}

export const holyDayById = (id) => holyDaysOf(Number(id.slice(0, 4))).find((h) => h.id === id) ?? null;

// The coming Feast: first day of Tabernacles through the Last Great Day. It stays "coming"
// through the Last Great Day; the next day it moves to next year's.
export function comingFeast(today) {
  for (let y = Number(today.slice(0, 4)); y <= Number(today.slice(0, 4)) + 1; y++) {
    const list = holyDaysOf(y), t = list.find((h) => h.key === 'tabernacles'), l = list.find((h) => h.key === 'lgd');
    if (t && l && l.date >= today) return { year: y, id: t.id, start: t.date, end: l.date, estimated: t.estimated };
  }
  return null;
}
