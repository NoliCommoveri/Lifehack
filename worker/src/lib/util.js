// Small helpers the Worker files share (Session 3 step 17: they were written out in 2 or 3
// files each). A fix here reaches every file that uses them.
export const MIN = 60 * 1000, HOUR = 60 * MIN, DAY = 24 * HOUR;

// base64url without padding, as the phone writes it.
export function b64u(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(text) {
  const s = atob(String(text).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

// Compares two secrets in the same time whatever they hold.
export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Who the pushes are from (the VAPID subject): the app's own address.
export const pushSubject = (env) => (env.ALLOWED_ORIGIN || 'https://lifehack.immotus.app').split(',')[0].trim();
