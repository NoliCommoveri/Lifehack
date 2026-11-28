import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sunsetLocal, cutoff } from '../public/js/core/sunset.js';
import { hhmmToMinutes } from '../public/js/core/dates.js';

// Ooltewah, TN 37363. Reference times from the astral library (independent
// implementation), rounded to the minute. Includes both DST changes.
const HOME = { lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };
const REF = {
  '2026-11-27': '17:28', '2026-12-04': '17:27', '2027-03-12': '18:45', '2027-03-19': '19:50',
  '2027-06-18': '20:56', '2027-09-24': '19:34', '2027-10-01': '19:24', '2027-11-05': '18:41', '2027-11-12': '17:36',
};

test('sunset at home matches the reference within 1 minute', () => {
  for (const [iso, ref] of Object.entries(REF)) {
    const got = sunsetLocal(iso, HOME.lat, HOME.lng, HOME.timeZone);
    assert.ok(Math.abs(hhmmToMinutes(got) - hhmmToMinutes(ref)) <= 1, `${iso}: got ${got}, expected ${ref}`);
  }
});

test('Friday cutoff is sunset minus her buffer', () => {
  const c = cutoff('2026-11-27', { ...HOME, bufferMinutes: 18 });
  assert.equal(hhmmToMinutes(c.sunset) - hhmmToMinutes(c.stopBy), 18);
});
