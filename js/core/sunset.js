// Sunset from the NOAA solar position equations (the same ones behind NOAA's
// Solar Calculator spreadsheet). Runs on the device, needs no network.
import { parseISO, minutesToHHMM, hhmmToMinutes } from './dates.js';

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function solar(jd) {
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T)
    + Math.sin(rad(3 * M)) * 0.000289;
  const omega = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(omega));
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(omega));
  const decl = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lambda)));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eot = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M))
    + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0))
    - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { decl, eot };
}

function julianDay(y, m, d) {
  return Date.UTC(y, m - 1, d) / 864e5 + 2440587.5;
}

// Minutes after 00:00 UTC on that calendar date when the sun sets.
// lat north positive, lng east positive (Ooltewah, TN is about 35.07, -85.06).
export function sunsetUTCMinutes(iso, lat, lng) {
  const { y, m, d } = parseISO(iso);
  const jd0 = julianDay(y, m, d);
  let t = 720 - 4 * lng; // first guess: local solar noon in UTC minutes
  for (let i = 0; i < 3; i++) {
    const { decl, eot } = solar(jd0 + t / 1440);
    const cosH = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(decl)) - Math.tan(rad(lat)) * Math.tan(decl);
    if (cosH < -1 || cosH > 1) return null; // midnight sun / polar night
    const H = deg(Math.acos(cosH));
    t = 720 - 4 * lng - eot + 4 * H;
  }
  return t;
}

// Local sunset 'HH:MM' for a date in an IANA time zone.
export function sunsetLocal(iso, lat, lng, timeZone) {
  const t = sunsetUTCMinutes(iso, lat, lng);
  if (t == null) return null;
  const { y, m, d } = parseISO(iso);
  const when = new Date(Date.UTC(y, m - 1, d) + Math.round(t * 60000));
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(when);
  const hh = parts.find((p) => p.type === 'hour').value, mm = parts.find((p) => p.type === 'minute').value;
  return `${hh}:${mm}`;
}

// Friday (or holy-day eve) stop time: sunset minus her buffer in minutes.
export function cutoff(iso, { lat, lng, timeZone, bufferMinutes }) {
  const s = sunsetLocal(iso, lat, lng, timeZone);
  if (!s) return null;
  return { sunset: s, stopBy: minutesToHHMM(hhmmToMinutes(s) - bufferMinutes) };
}
