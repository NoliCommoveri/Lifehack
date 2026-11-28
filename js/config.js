// Where the API Worker lives. Leave empty until the Worker is deployed: the app
// then works on this phone only and shows "Not syncing yet."
// After `wrangler deploy`, paste its URL, e.g. 'https://lifehack-api.<your-subdomain>.workers.dev'.
export const API_URL = '';

// Home defaults for setup: Ooltewah, TN 37363. She can change these in Settings.
export const DEFAULT_HOME = { zip: '37363', lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };

// Sunset buffer until she tells us hers (open question, Phase 2).
export const DEFAULT_SUNSET_BUFFER = 20;

export const APP_VERSION = '0.4.0';
