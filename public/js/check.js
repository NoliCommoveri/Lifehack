// Phone check: can this phone run Lifehack well? Measures the things the plan
// depends on (Fix 4 performance gate, PRF support, storage, notifications).
// Uses only test data; nothing is sent anywhere.
import * as c from './core/crypto.js';

const out = document.getElementById('out'), prfOut = document.getElementById('prfOut');
const lines = [];
const esc = (s) => String(s).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
function show(el, rows) {
  el.innerHTML = rows.map(([name, value, ok]) => `<div class="line"><span>${esc(name)}</span><span class="${ok === true ? 'ok' : ok === false ? 'bad' : ''}">${esc(value)}</span></div>`).join('');
}
const ms = (t) => `${Math.round(t)} ms`;
async function time(fn) { const t = performance.now(); await fn(); return performance.now() - t; }

async function basics() {
  const ua = navigator.userAgent;
  const chrome = /Chrome\/(\d+)/.exec(ua)?.[1];
  const model = /Android [\d.]+; ([^)]+)\)/.exec(ua)?.[1]?.replace(/ Build.*/, '') || 'unknown';
  const rows = [
    ['Phone', model],
    ['Chrome version', chrome || 'not Chrome', !!chrome && !/SamsungBrowser/.test(ua)],
    ['Opened from home screen', matchMedia('(display-mode: standalone)').matches ? 'yes' : 'no (fine for now)'],
    ['Memory', navigator.deviceMemory ? `${navigator.deviceMemory} GB or more` : 'unknown'],
    ['Processor cores', navigator.hardwareConcurrency || 'unknown'],
  ];
  if (/SamsungBrowser/.test(ua)) rows.push(['Browser', 'Samsung Internet: please open Lifehack in Chrome', false]);
  return rows;
}

async function storage() {
  const persisted = await navigator.storage?.persisted?.();
  const est = await navigator.storage?.estimate?.();
  return [
    ['Storage kept when phone is low on space', persisted ? 'yes' : 'not yet (installing the app usually fixes this)', persisted ? true : undefined],
    ['Space available to Lifehack', est ? `${Math.round(est.quota / 1e9 * 10) / 10} GB` : 'unknown'],
  ];
}

async function features() {
  const pk = !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.());
  return [
    ['Fingerprint or face available', pk ? 'yes' : 'no', pk],
    ['Notifications possible', 'PushManager' in window && 'serviceWorker' in navigator ? 'yes' : 'no', 'PushManager' in window],
    ['Notification permission', window.Notification ? Notification.permission : 'not supported'],
    ['Encryption built in', crypto.subtle ? 'yes' : 'no', !!crypto.subtle],
  ];
}

// The performance gate from the plan (Fix 4), on test data.
async function speed() {
  const key = await c.newHouseholdKey();
  const sample = { table: 'events', date: '2026-12-01', data: { typeId: 'doctor', contactId: 'x'.repeat(22), reasonId: 'y'.repeat(22), start: '10:30', end: '11:00', notes: 'Bring my med list. Ask about my knee.', reminders: [1440, 120] } };
  const blobs = [];
  const tEnc = await time(async () => { for (let i = 0; i < 2000; i++) blobs.push(await c.encryptRecord(key, sample, 'id' + i)); });
  const tToday = await time(async () => { for (let i = 0; i < 50; i++) await c.decryptRecord(key, blobs[i], 'id' + i); });
  const tAll = await time(async () => { await Promise.all(blobs.map((b, i) => c.decryptRecord(key, b, 'id' + i))); });
  const salt = c.randomBytes(16);
  const tPin = await time(async () => { await c.pinWrappingKey('123456', salt, c.PIN_ROUNDS); });
  const tDb = await idbTest(blobs);
  const bytes = blobs.reduce((n, b) => n + b.length, 0) / blobs.length;
  return [
    ["Open Today (decrypt 50 records)", ms(tToday), tToday < 100],
    ['PIN unlock (600,000 rounds)', ms(tPin), tPin < 1500],
    ['Save 500 records to the phone', ms(tDb.write), tDb.write < 1500],
    ['Read 500 records from the phone', ms(tDb.read), tDb.read < 500],
    ['Encrypt 2,000 records', ms(tEnc)],
    ['Decrypt 2,000 records', ms(tAll), tAll < 2000],
    ['Size of one encrypted appointment', `${Math.round(bytes)} bytes`],
  ];
}

function idbTest(blobs) {
  return new Promise((resolve, reject) => {
    const name = 'lifehack-phone-check';
    const open = indexedDB.open(name, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('r', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = async () => {
      const db = open.result;
      const t0 = performance.now();
      await new Promise((res) => { const tx = db.transaction('r', 'readwrite'); for (let i = 0; i < 500; i++) tx.objectStore('r').put({ id: 'id' + i, enc: blobs[i] }); tx.oncomplete = res; });
      const write = performance.now() - t0, t1 = performance.now();
      await new Promise((res) => { const rq = db.transaction('r').objectStore('r').getAll(); rq.onsuccess = res; });
      const read = performance.now() - t1;
      db.close(); indexedDB.deleteDatabase(name);
      resolve({ write, read });
    };
  });
}

document.getElementById('run').addEventListener('click', async (e) => {
  e.target.disabled = true; e.target.textContent = 'Checking… about 10 seconds';
  lines.length = 0;
  try {
    for (const part of [basics, storage, features, speed]) { lines.push(...(await part())); show(out, lines); }
  } catch (err) { lines.push(['Error', err.message, false]); show(out, lines); }
  e.target.disabled = false; e.target.textContent = 'Check again';
});

// PRF: can the fingerprint itself protect the money and health data?
document.getElementById('prf').addEventListener('click', async () => {
  const salt = new TextEncoder().encode('lifehack-phone-check');
  const rows = [];
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      rp: { name: 'Lifehack phone check' }, user: { id: c.randomBytes(16), name: 'Lifehack phone check', displayName: 'Lifehack phone check' },
      challenge: c.randomBytes(32), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
      extensions: { prf: { eval: { first: salt } } },
    } });
    const ext = cred.getClientExtensionResults().prf || {};
    rows.push(['Passkey made', 'yes', true], ['PRF turned on', ext.enabled ? 'yes' : 'no', !!ext.enabled]);
    const get = async () => {
      const a = await navigator.credentials.get({ publicKey: { challenge: c.randomBytes(32), allowCredentials: [{ type: 'public-key', id: cred.rawId }], userVerification: 'required', extensions: { prf: { eval: { first: salt } } } } });
      const r = a.getClientExtensionResults().prf?.results?.first;
      return r ? c.b64(r) : null;
    };
    const one = await get(), two = await get();
    const good = !!one && one === two;
    rows.push(['Fingerprint gives the same secret each time', good ? 'yes' : (one ? 'no' : 'no secret returned'), good]);
    rows.push(['Result', good ? 'Fingerprint can protect money and health data' : 'PIN will protect money and health data instead', good]);
  } catch (err) {
    rows.push(['Result', err.name === 'NotAllowedError' ? 'Cancelled' : err.message, false]);
  }
  lines.push(...rows); show(prfOut, rows);
});

document.getElementById('copy').addEventListener('click', async () => {
  const text = 'Lifehack phone check\n' + lines.map(([a, b]) => `${a}: ${b}`).join('\n');
  try { await navigator.clipboard.writeText(text); alert('Copied. Paste it into a text to Jen.'); }
  catch { prompt('Copy this:', text); }
});
