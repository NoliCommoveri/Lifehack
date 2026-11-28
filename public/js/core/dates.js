// Local calendar dates as 'YYYY-MM-DD' strings and times as 'HH:MM'.
// Dates are pure calendar days (no time zone), so daylight saving never moves them.

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function toISO(y, m, d) {
  // Normalizes overflow (e.g. month 13, day 0) through Date.UTC.
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.toISOString().slice(0, 10);
}

export function addDays(iso, n) {
  const { y, m, d } = parseISO(iso);
  return toISO(y, m, d + n);
}

export function daysBetween(a, b) {
  const pa = parseISO(a), pb = parseISO(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 864e5);
}

export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// 0 = Sunday … 6 = Saturday
export function weekday(iso) {
  const { y, m, d } = parseISO(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

// Today's date in a given IANA time zone.
export function todayIn(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// 'HH:MM' (24 h) -> '4:41 pm'
export function formatTime(hhmm) {
  const [h, mm] = hhmm.split(':').map(Number);
  return `${(h % 12) || 12}:${String(mm).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
}

export function minutesToHHMM(min) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function hhmmToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

// Every date on screen is mm/dd/yyyy (her choice, Nov 28), with the weekday in front.
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function mdy(iso) {
  const { y, m, d } = parseISO(iso);
  return `${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}/${y}`;
}
// 'Saturday, 11/28/2026'
export function longDate(iso) { return `${DOW_LONG[weekday(iso)]}, ${mdy(iso)}`; }
// 'Sat 11/28/2026'
export function shortDate(iso) { return `${DOW_LONG[weekday(iso)].slice(0, 3)} ${mdy(iso)}`; }

// A local date and time in an IANA time zone, as UTC milliseconds (for reminders, Fix 11:
// worked out on the phone in her home time zone). Daylight saving is handled by asking Intl
// for the zone's offset at that moment; a time skipped by the spring change moves an hour later.
function zoneOffsetMs(utcMs, timeZone) {
  const p = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(utcMs));
  const g = (t) => Number(p.find((x) => x.type === t).value);
  return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - utcMs;
}
export function localToUtc(iso, hhmm, timeZone) {
  const { y, m, d } = parseISO(iso);
  const [h, mi] = hhmm.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, h, mi);
  const first = wall - zoneOffsetMs(wall, timeZone);
  return wall - zoneOffsetMs(first, timeZone);
}
