// All encryption, with the browser's built-in WebCrypto (also in Node 20+).
// Fix 4: every record is AES-GCM encrypted with the household key before it syncs.
// Fix 1: a long-lived recovery key wraps the household key, so re-keys keep the sheet valid.
// Fix 2: pairing codes come from the new device's public key.
const subtle = globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const FORMAT = 'v1';

// ---------- bytes <-> base64url ----------
export function b64(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64(str) {
  const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};
export const randomBytes = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));

// ---------- household key + records ----------
const AES = { name: 'AES-GCM', length: 256 };

export function newHouseholdKey() {
  // Extractable only so it can be wrapped for other devices and the recovery key.
  return subtle.generateKey(AES, true, ['encrypt', 'decrypt']);
}

// The record id is bound in as associated data, so a ciphertext can't be
// moved onto a different record by the server.
export async function encryptRecord(key, obj, id) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(id) }, key, enc.encode(JSON.stringify(obj)));
  return `${FORMAT}.${b64(concat(iv, new Uint8Array(ct)))}`;
}

export async function decryptRecord(key, blob, id) {
  const [v, body] = blob.split('.');
  if (v !== FORMAT) throw new Error('UPDATE_APP'); // a newer format: ask her to update (Fix 17)
  const raw = unb64(body);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(id) }, key, raw.subarray(12));
  return JSON.parse(dec.decode(pt));
}

// Photos and reports (Phase 6): raw bytes, bound to the file's id ('file:' + id) so a file
// can't be swapped for another, or for a record.
export async function encryptBytes(key, bytes, id) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('file:' + id) }, key, bytes);
  return concat(new Uint8Array([1]), iv, new Uint8Array(ct)); // 1: format version
}
export async function decryptBytes(key, blob, id) {
  const raw = blob instanceof Uint8Array ? blob : new Uint8Array(blob);
  if (raw[0] !== 1) throw new Error('UPDATE_APP');
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(1, 13), additionalData: enc.encode('file:' + id) }, key, raw.subarray(13)));
}

// ---------- wrapping the household key ----------
async function wrapWith(wrappingKey, key, label) {
  const iv = randomBytes(12);
  const w = await subtle.wrapKey('raw', key, wrappingKey, { name: 'AES-GCM', iv, additionalData: enc.encode(label) });
  return b64(concat(iv, new Uint8Array(w)));
}
async function unwrapWith(wrappingKey, blob, label) {
  const raw = unb64(blob);
  return subtle.unwrapKey('raw', raw.subarray(12), wrappingKey, { name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(label) }, AES, true, ['encrypt', 'decrypt']);
}

// PIN (Fix 6): stays on the phone. 600,000 rounds; measure on the test phone.
export const PIN_ROUNDS = 600000;
export async function pinWrappingKey(pin, salt, rounds = PIN_ROUNDS) {
  const base = await subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, AES, false, ['wrapKey', 'unwrapKey']);
}

// Passkey PRF output (32 bytes from the fingerprint) -> wrapping key.
export async function prfWrappingKey(prfOutput) {
  const base = await subtle.importKey('raw', prfOutput, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-prf-wrap') }, base, AES, false, ['wrapKey', 'unwrapKey']);
}

export const wrapHouseholdKey = (wrappingKey, key, label) => wrapWith(wrappingKey, key, label);
export const unwrapHouseholdKey = (wrappingKey, blob, label) => unwrapWith(wrappingKey, blob, label);

// ---------- recovery key (Fix 1) ----------
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newRecoveryKey() { return randomBytes(32); }

// 32 bytes -> 13 groups of 4 characters (Crockford base32, no I, L, O or U to misread).
export function formatRecoveryKey(bytes) {
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  bits = bits.padEnd(260, '0');
  let s = '';
  for (let i = 0; i < 260; i += 5) s += CROCKFORD[parseInt(bits.slice(i, i + 5), 2)];
  return s.match(/.{4}/g).join(' ');
}

export function parseRecoveryKey(text) {
  const clean = text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (clean.length !== 52) throw new Error('A recovery key has 52 letters and numbers.');
  let bits = '';
  for (const c of clean) {
    const v = CROCKFORD.indexOf(c);
    if (v < 0) throw new Error(`"${c}" isn't used in recovery keys.`);
    bits += v.toString(2).padStart(5, '0');
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}

export async function recoveryWrappingKey(bytes) {
  const base = await subtle.importKey('raw', bytes, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-recovery-wrap') }, base, AES, false, ['wrapKey', 'unwrapKey']);
}

// A second, separate secret from the same sheet. The server keeps only its hash and uses it
// to find her household when a phone is restored (Fix 16). It can't open the household key:
// HKDF with a different label gives an unrelated value.
export async function recoveryAuth(bytes) {
  const base = await subtle.importKey('raw', bytes, 'HKDF', false, ['deriveBits']);
  return b64(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-recovery-auth') }, base, 256));
}

// What the QR code on the recovery sheet holds: the same 52 characters, with a prefix
// so the app can tell it apart from other codes.
export const RECOVERY_QR_PREFIX = 'LIFEHACK-RECOVERY:';

// ---------- device keys and pairing (Fix 2) ----------
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };

export function newDeviceKeyPair() {
  // Private key is non-extractable: it can't be read out of the browser by script.
  return subtle.generateKey(ECDH, false, ['deriveBits']);
}

export async function exportPublicKey(publicKey) {
  return b64(await subtle.exportKey('raw', publicKey));
}

async function sharedWrapKey(privateKey, publicRaw, info) {
  const pub = await subtle.importKey('raw', publicRaw, ECDH, false, []);
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, privateKey, 256);
  const base = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) }, base, AES, false, ['wrapKey', 'unwrapKey']);
}

// Wrap the household key for another device's public key (one-off ECDH key, ECIES style).
export async function wrapForDevice(householdKey, recipientPublicB64, householdId) {
  const eph = await subtle.generateKey(ECDH, true, ['deriveBits']);
  const wk = await sharedWrapKey(eph.privateKey, unb64(recipientPublicB64), 'lifehack-device-wrap:' + householdId);
  return { epk: await exportPublicKey(eph.publicKey), data: await wrapWith(wk, householdKey, householdId) };
}

export async function unwrapForDevice(wrapped, devicePrivateKey, householdId) {
  const wk = await sharedWrapKey(devicePrivateKey, unb64(wrapped.epk), 'lifehack-device-wrap:' + householdId);
  return unwrapWith(wk, wrapped.data, householdId);
}

// The 6 digits both screens show. Computed from the new device's public key,
// so a server that swapped the key would produce a different code.
export async function pairingCode(publicB64, householdId) {
  const h = new Uint8Array(await subtle.digest('SHA-256', concat(unb64(publicB64), enc.encode(householdId))));
  const n = ((h[0] << 16) | (h[1] << 8) | h[2]) >>> 4; // first 20 bits
  return String(n % 1000000).padStart(6, '0');
}

export async function sha256b64(text) {
  return b64(await subtle.digest('SHA-256', enc.encode(text)));
}
