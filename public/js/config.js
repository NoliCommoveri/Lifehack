// The sync API lives on the same Worker as the app, under /api/, so it needs no address.
// Sync turns on once this phone is registered (opened from an invite link).
export const API_URL = '';

// Home defaults for setup: Ooltewah, TN 37363. She can change these in Settings.
export const DEFAULT_HOME = { zip: '37363', lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };

// Sunset buffer until she tells us hers (open question, Phase 2).
export const DEFAULT_SUNSET_BUFFER = 20;

export const APP_VERSION = '0.6.0';
