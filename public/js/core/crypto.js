// All encryption, with the browser's built-in WebCrypto (also in Node 20+).
// Fix 4: every record is AES-GCM encrypted with the household key before it syncs.
// Fix 1: a long-lived recovery key wraps the household key, so re-keys keep the sheet valid
// (Session 2: through its lock-only key and the key chain).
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

// Session 2 (re-keying): removing a phone makes a new household key, so each record and file
// says which key locked it. Key 1 (the one made at setup) keeps the original format, 'v1.…',
// so records saved before re-keying existed read as they always have. A later key n writes
// 'k<n>.…', with n bound in too. `keys` is a Map of key number -> key, or one key (key 1).
// A record locked with a key this phone doesn't have throws NO_KEY (sync sets it aside).
const keyFor = (keys, n) => {
  const k = keys instanceof Map ? keys.get(n) : n === 1 ? keys : null;
  if (!k) throw new Error('NO_KEY');
  return k;
};
const aad = (label, n) => enc.encode(n === 1 ? label : `${label}#k${n}`);

// The record id is bound in as associated data, so a ciphertext can't be
// moved onto a different record by the server.
export async function encryptRecord(key, obj, id, n = 1) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(id, n) }, key, enc.encode(JSON.stringify(obj)));
  return `${n === 1 ? FORMAT : 'k' + n}.${b64(concat(iv, new Uint8Array(ct)))}`;
}

// Which key locked a record: 1, 2, …, or 0 for a format this version doesn't know.
export function recordKeyNumber(blob) {
  const v = typeof blob === 'string' ? blob.slice(0, blob.indexOf('.')) : '';
  if (v === FORMAT) return 1;
  return /^k[1-9]\d{0,8}$/.test(v) ? Number(v.slice(1)) : 0;
}

export async function decryptRecord(keys, blob, id) {
  const n = recordKeyNumber(blob);
  if (!n) throw new Error('UPDATE_APP'); // a newer format: ask her to update (Fix 17)
  const raw = unb64(blob.slice(blob.indexOf('.') + 1));
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: aad(id, n) }, keyFor(keys, n), raw.subarray(12));
  return JSON.parse(dec.decode(pt));
}

// Photos and reports (Phase 6): raw bytes, bound to the file's id ('file:' + id) so a file
// can't be swapped for another, or for a record. Format 1 is key 1; format 2 adds the key
// number (4 bytes) for a later key.
export async function encryptBytes(key, bytes, id, n = 1) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad('file:' + id, n) }, key, bytes);
  if (n === 1) return concat(new Uint8Array([1]), iv, new Uint8Array(ct));
  const head = new Uint8Array(5);
  head[0] = 2; new DataView(head.buffer).setUint32(1, n);
  return concat(head, iv, new Uint8Array(ct));
}
export function fileKeyNumber(blob) {
  const raw = blob instanceof Uint8Array ? blob : new Uint8Array(blob);
  if (raw[0] === 1) return 1;
  return raw[0] === 2 && raw.length > 5 ? new DataView(raw.buffer, raw.byteOffset, raw.length).getUint32(1) : 0;
}
export async function decryptBytes(keys, blob, id) {
  const raw = blob instanceof Uint8Array ? blob : new Uint8Array(blob);
  const n = fileKeyNumber(raw);
  if (!n) throw new Error('UPDATE_APP');
  const at = n === 1 && raw[0] === 1 ? 1 : 5;
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(at, at + 12), additionalData: aad('file:' + id, n) }, keyFor(keys, n), raw.subarray(at + 12)));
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
// Staying open (Jen, Dec 2): a key made fresh at each unlock that can't be read out of this
// phone's browser, to keep her unlock key between openings while Lifehack stays open.
export const newStayKey = () => subtle.generateKey(AES, false, ['wrapKey', 'unwrapKey']);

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
// Key n (Session 2) is bound to its number, so a server can't pass off an older key as newer.
export async function wrapForDevice(householdKey, recipientPublicB64, householdId, n = 1) {
  const eph = await subtle.generateKey(ECDH, true, ['deriveBits']);
  const wk = await sharedWrapKey(eph.privateKey, unb64(recipientPublicB64), 'lifehack-device-wrap:' + householdId);
  return { epk: await exportPublicKey(eph.publicKey), data: await wrapWith(wk, householdKey, n === 1 ? householdId : `${householdId}#k${n}`) };
}

export async function unwrapForDevice(wrapped, devicePrivateKey, householdId, n = 1) {
  const wk = await sharedWrapKey(devicePrivateKey, unb64(wrapped.epk), 'lifehack-device-wrap:' + householdId);
  return unwrapWith(wk, wrapped.data, n === 1 ? householdId : `${householdId}#k${n}`);
}

// ---------- re-keying (Session 2) ----------
// The key chain: each new key n locks the key before it, so a phone (or the recovery sheet)
// holding the newest key opens every older one. A removed phone only has older keys, and
// nothing locks a newer key with an older one, so it can't go forward.
// Household keys only encrypt and decrypt, so one household key locks another as its raw bytes.
async function sealKey(withKey, key, label) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(label) }, withKey, await subtle.exportKey('raw', key));
  return b64(concat(iv, new Uint8Array(ct)));
}
async function openKey(withKey, blob, label) {
  const raw = unb64(blob);
  const bytes = await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(label) }, withKey, raw.subarray(12));
  return subtle.importKey('raw', bytes, AES, true, ['encrypt', 'decrypt']);
}
export const wrapPreviousKey = (newKey, oldKey, householdId, n) => sealKey(newKey, oldKey, `prev:${householdId}#k${n}`);
export const unwrapPreviousKey = (newKey, blob, householdId, n) => openKey(newKey, blob, `prev:${householdId}#k${n}`);
// This phone only: the newest key, locked with the key her PIN and fingerprint open.
export const wrapNewestKey = (unlockKey, key, n) => sealKey(unlockKey, key, `newest#k${n}`);
export const unwrapNewestKey = (unlockKey, blob, n) => openKey(unlockKey, blob, `newest#k${n}`);

// Are two keys the same key? (Household keys are extractable so they can be wrapped.)
export async function sameKey(a, b) {
  const [x, y] = await Promise.all([subtle.exportKey('raw', a), subtle.exportKey('raw', b)]);
  return b64(x) === b64(y);
}

// The recovery sheet's lock-only key. The sheet's 32 bytes also give an X25519 key pair: the
// phone keeps only the public half, which can lock a new household key for the sheet without
// the sheet being there, but can't open anything. Only the sheet opens it (Session 2 step 9).
const X25519 = { name: 'X25519' };
const PKCS8_X25519 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x6e, 0x04, 0x22, 0x04, 0x20]);
export async function sheetLockKeys(recoveryBytes) {
  const base = await subtle.importKey('raw', recoveryBytes, 'HKDF', false, ['deriveBits']);
  const seed = new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-recovery-lock') }, base, 256));
  const privateKey = await subtle.importKey('pkcs8', concat(PKCS8_X25519, seed), X25519, true, ['deriveBits']);
  return { publicKey: (await subtle.exportKey('jwk', privateKey)).x, privateKey };
}
async function sheetWrapKey(privateKey, publicB64, householdId) {
  const pub = await subtle.importKey('raw', unb64(publicB64), X25519, false, []);
  const bits = await subtle.deriveBits({ name: 'X25519', public: pub }, privateKey, 256);
  const base = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-sheet-wrap:' + householdId) }, base, AES, false, ['wrapKey', 'unwrapKey']);
}
export async function wrapForSheet(householdKey, sheetPublicB64, householdId, n) {
  const eph = await subtle.generateKey(X25519, true, ['deriveBits']);
  const wk = await sheetWrapKey(eph.privateKey, sheetPublicB64, householdId);
  return { epk: b64(await subtle.exportKey('raw', eph.publicKey)), data: await wrapWith(wk, householdKey, `recovery:${householdId}#k${n}`) };
}
export async function unwrapForSheet(wrapped, sheetPrivateKey, householdId, n) {
  const wk = await sheetWrapKey(sheetPrivateKey, wrapped.epk, householdId);
  return unwrapWith(wk, wrapped.data, `recovery:${householdId}#k${n}`);
}

// The lock-only key as the server keeps it, sealed with the household key it goes with (key n)
// and tied to the sheet's wrap for that key. A phone uses it only if the seal opens with its
// newest key: a removed phone never had that key, and a sheet printed since has another wrap.
export async function sealSheetLock(key, lockKey, n, recoveryWrap) {
  const iv = randomBytes(12);
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`sheetlock#k${n}:${recoveryWrap}`) }, key, enc.encode(lockKey));
  return b64(concat(iv, new Uint8Array(ct)));
}
export async function openSheetLock(key, seal, n, recoveryWrap) {
  const raw = unb64(seal);
  return dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(`sheetlock#k${n}:${recoveryWrap}`) }, key, raw.subarray(12)));
}

// What the server keeps for the sheet, as text: for key 1, or a sheet printed on a phone, the
// household key locked straight with the sheet's key ('recovery', key n bound in after 1); after
// a re-key, a lock-only wrap ({"epk","data"}). Opens either, with the sheet's 32 bytes.
export async function recoveryWrapFor(householdKey, recoveryBytes, n) {
  return wrapWith(await recoveryWrappingKey(recoveryBytes), householdKey, n === 1 ? 'recovery' : `recovery#k${n}`);
}
export async function openRecoveryWrap(recoveryBytes, wrap, householdId, n = 1) {
  if (typeof wrap === 'string' && wrap.startsWith('{')) return unwrapForSheet(JSON.parse(wrap), (await sheetLockKeys(recoveryBytes)).privateKey, householdId, n);
  return unwrapWith(await recoveryWrappingKey(recoveryBytes), wrap, n === 1 ? 'recovery' : `recovery#k${n}`);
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

// ---------- bank balances (Phase 9) ----------
// The Worker locks each copy of her balances for one of her phones, with that phone's public
// key (worker/src/bank.js, sealFor). Only this phone's private key opens it; helpers get none.
export async function openBankSnapshot(sealed, devicePrivateKey, householdId) {
  const pub = await subtle.importKey('raw', unb64(sealed.epk), ECDH, false, []);
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pub }, devicePrivateKey, 256);
  const base = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const key = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-bank-snapshot:' + householdId) }, base, AES, false, ['decrypt']);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv), additionalData: enc.encode('bank:' + householdId) }, key, unb64(sealed.ct));
  return JSON.parse(dec.decode(pt));
}
// The last balances this phone was sent, kept on the phone with what each account showed, so an
// answer from SimpleFIN that leaves accounts out doesn't empty Balances (Jen, Dec 4). Locked the
// same way as the Worker's copy, to this phone's own public key; openBankSnapshot opens it.
export async function sealBankSnapshot(devicePublicKey, householdId, obj) {
  const eph = await subtle.generateKey(ECDH, true, ['deriveBits']);
  const bits = await subtle.deriveBits({ name: 'ECDH', public: devicePublicKey }, eph.privateKey, 256);
  const base = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const key = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode('lifehack-bank-snapshot:' + householdId) }, base, AES, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('bank:' + householdId) }, key, enc.encode(JSON.stringify(obj)));
  return { epk: b64(await subtle.exportKey('raw', eph.publicKey)), iv: b64(iv), ct: b64(ct) };
}
