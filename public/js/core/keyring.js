// The household's keys on one phone (Session 2: removing a phone re-keys her information).
// Key 1 is made at setup; each Remove makes the next one. A phone keeps every key it has had,
// on the phone only, so records saved before a re-key still open:
// - the key chain (from the server, and kept here): each key n locks key n-1, so the newest
//   key opens every older one;
// - `newest` (this phone only): the newest key, locked with the key her PIN and fingerprint
//   open (`unlockKey`, key `unlockVersion`), since a new key arrives when no PIN is typed.
// A ring is { version: the newest key's number, keys: Map number -> key }. It's changed in
// place when a new key arrives, so every holder sees it.
import * as c from './crypto.js';

export const ringKey = (ring) => ring.keys.get(ring.version);
// A single key is key 1 (tests, and phones from before re-keying).
export const asRing = (x) => (x && x.keys instanceof Map ? x : { version: 1, keys: new Map([[1, x]]) });

// From one key a phone has (her PIN's, the sheet's, a pairing's) to every key it can reach.
// A link that won't open is skipped, so one bad row never locks her out of the rest.
export async function openRing({ key, version = 1, householdId = '', chain = {}, newest = null }) {
  const keys = new Map([[version, key]]);
  for (let grew = true; grew;) {
    grew = false;
    if (newest && !keys.has(newest.version) && keys.has(newest.from)) {
      try { keys.set(newest.version, await c.unwrapNewestKey(keys.get(newest.from), newest.data, newest.version)); grew = true; } catch { /* stays as it was */ }
    }
    for (const [n, k] of [...keys]) {
      if (n <= 1 || keys.has(n - 1) || !chain[n]) continue;
      try { keys.set(n - 1, await c.unwrapPreviousKey(k, chain[n], householdId, n)); grew = true; } catch { /* stays as it was */ }
    }
  }
  return { version: Math.max(...keys.keys()), keys };
}

// Adds key n (and the chain link it brought) to a ring. Every key the ring already had must
// come out of the new one unchanged, or the new key is refused: a server can't slip in a key
// that doesn't follow from hers.
export async function addKey(ring, key, n, { householdId, chain = {} }) {
  if (n <= ring.version) return false;
  const next = await openRing({ key, version: n, householdId, chain });
  for (const [v, k] of ring.keys) {
    if (next.keys.has(v) && !(await c.sameKey(next.keys.get(v), k))) throw new Error('KEY_MISMATCH');
  }
  if (!next.keys.has(ring.version)) throw new Error('KEY_MISMATCH'); // the chain must reach the key it replaces
  for (const [v, k] of next.keys) if (!ring.keys.has(v)) ring.keys.set(v, k);
  ring.version = n;
  return true;
}
