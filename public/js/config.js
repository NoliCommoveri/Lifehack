// The sync API lives on the same Worker as the app, under /api/, so it needs no address.
// Sync turns on once this phone is registered (opened from an invite link).
export const API_URL = '';

// Home defaults for setup: Ooltewah, TN 37363, for sunset. She can change these in Settings.
// The time zone starts as the phone's own; setup asks her to confirm it (Settings → Time zone).
export const phoneTimeZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'; } catch { return 'America/New_York'; } };
export const DEFAULT_HOME = { zip: '37363', lat: 35.0745, lng: -85.0624, timeZone: phoneTimeZone() };

// The time zones offered in Settings. Any other zone the phone reports is offered too.
export const US_ZONES = [
  ['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'],
  ['America/Phoenix', 'Arizona (no daylight saving)'], ['America/Los_Angeles', 'Pacific'],
  ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii'],
];
export const zoneName = (tz) => US_ZONES.find(([z]) => z === tz)?.[1] ?? tz.replace(/_/g, ' ');

// Sunset buffer until she tells us hers (open question, Phase 2).
export const DEFAULT_SUNSET_BUFFER = 20;

export const APP_VERSION = '0.62.3';
