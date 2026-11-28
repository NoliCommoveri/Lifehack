// Lifehack views. Builds screens from core data; never touches crypto directly
// beyond calling core. Phase 0: setup, unlock, recovery sheet, restore, pairing, Today shell, Settings.
import * as store from './core/store.js';
import * as unlock from './core/unlock.js';
import * as account from './core/account.js';
import { createClock } from './core/hlc.js';
import { qrSvg, canScan, scanQr } from './qr.js';
import { todayIn, addDays, weekday, longDate, formatTime } from './core/dates.js';
import { sunsetLocal } from './core/sunset.js';
import { bytesText } from './core/datause.js';
import { API_URL, DEFAULT_HOME, DEFAULT_SUNSET_BUFFER, APP_VERSION } from './config.js';
import { icon } from './icons.js';
import { FREQUENCIES, nextPayday, describePay } from './core/pay.js';
import { shiftFor, winterCheck, dayBlocks, barPosition, weekStart, timeChoices, DEFAULT_BLOCKS, earliestTemplate } from './core/work.js';

const root = document.getElementById('app');
const LOCK_AFTER_MS = 5 * 60 * 1000;
const st = { screen: 'loading', pin: '', pinFirst: '', msg: '', recoveryText: '', settings: null, key: null, busy: false };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const set = (patch) => {
  const moved = patch.screen && patch.screen !== st.screen;
  if (moved) stopPoll();
  if ('msg' in patch && !('msgOk' in patch)) patch.msgOk = false; // messages are problems unless marked ok
  Object.assign(st, patch); render();
  if (moved) window.scrollTo(0, 0); // each screen starts at the top
};

// Asking the server again every few seconds while a screen waits (pairing).
let pollTimer = null;
function poll(fn, ms = 3000) {
  stopPoll();
  const tick = async () => { await fn(); if (pollTimer !== null) pollTimer = setTimeout(tick, ms); };
  pollTimer = setTimeout(tick, ms);
}
function stopPoll() { clearTimeout(pollTimer); pollTimer = null; }

// Runs a server step with the buttons held, so a double tap can't do it twice.
async function busy(fn) {
  st.busy = true; render();
  try { return await fn(); } finally { st.busy = false; render(); }
}

// Plain words for what went wrong talking to the server.
function serverError(e) {
  const code = e?.code || e?.message;
  if (code === 'offline') return "Can't reach Lifehack. Check that the phone is on Wi-Fi or data, then try again.";
  if (code === 'sync_not_set_up') return "Syncing isn't turned on yet. Jen needs to finish that first.";
  if (code === 'maintenance') return 'Lifehack is being updated. Please try again in a few minutes.';
  if (code === 'not_invited') return BAD_INVITE;
  if (code === 'slow_down') return 'Too many tries. Please wait an hour, then try again.';
  if (code === 'bad_code') return "That code didn't work. Codes work once, for 15 minutes. Check it, or make a new one on the other phone.";
  if (code === 'NO_HOUSEHOLD') return "That sheet didn't open Lifehack. Check each group of letters and numbers and try again.";
  if (/letters and numbers|used in recovery keys/.test(e?.message || '')) return e.message;
  return 'Something went wrong (' + (code || 'unknown') + '). Please try again.';
}
const when = (ms) => new Date(ms).toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
const sixDigits = (code) => code.slice(0, 3) + ' ' + code.slice(3);
function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}

// ---------- start ----------
async function start() {
  try { await navigator.storage?.persist?.(); } catch { /* asked; Chrome decides */ }
  // No service worker until the end of the build. Remove any that an earlier version installed.
  navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  // A pairing link (the QR code on her other phone) opens here as …/#pair=CODE.
  const pairCode = new URLSearchParams(location.hash.slice(1)).get('pair');
  if (pairCode) history.replaceState(null, '', location.pathname);
  if (await store.getMeta('setupDone')) return set({ screen: 'lock', prf: !!(await store.getMeta('prf')) });
  if (await account.pendingPair()) return showJoinWait();
  if (pairCode) return set({ screen: 'joinCode', codeText: pairCode });
  // A setup link: check it now, so a wrong one stops her before she picks a PIN.
  st.invite = account.inviteFromHash();
  if (st.invite) {
    try { await account.checkInvite(st.invite); }
    catch (e) {
      if (e?.code === 'not_invited') st.invite = ''; // Set up will ask for the code instead
      return set({ screen: 'welcome', msg: e?.code === 'not_invited' ? BAD_INVITE : serverError(e) });
    }
  }
  set({ screen: 'welcome', msg: '' });
}

async function afterUnlock(key) {
  st.synced = await account.isSynced();
  st.helper = await account.isHelper();
  const deviceId = await store.getMeta('deviceId');
  store.openSession(key, createClock(deviceId));
  // Defaults stay unsaved until she changes something, so a phone that hasn't pulled her
  // settings yet can't overwrite them with defaults.
  const settings = (await store.getSettings()) || { home: DEFAULT_HOME, sunsetBuffer: DEFAULT_SUNSET_BUFFER };
  st.settings = settings;
  await loadWork();
  set({ key, settings, screen: 'today', pin: '', msg: '' });
  syncNow();
}

// ---------- work data (encrypted records like everything else) ----------
const WORK_ID = 'work-setup';
// New users start with Schedule A and add more, up to 10 (A to J).
const PRESET_IDS = 'ABCDEFGHIJ'.split('');
const MAX_PRESETS = PRESET_IDS.length;
const newPreset = (id) => ({ id, name: 'Schedule ' + id, start: '', end: '' });
async function loadWork() {
  const w = (await store.get(WORK_ID))?.data;
  st.work = w || { presets: [newPreset('A')], blocks: DEFAULT_BLOCKS };
  // Earlier versions always kept 4 slots, some never filled in. Show only the ones she set
  // (at least one). Nothing is saved until she changes something.
  const used = st.work.presets.filter((p) => p.start || p.end);
  st.work.presets = used.length ? used : [st.work.presets[0] || newPreset('A')];
  const wk = weekStart(today());
  st.weeks = {};
  for (const r of await store.range('work_weeks', addDays(wk, -7), addDays(wk, 14))) st.weeks[r.date] = r.data;
}
const saveWork = () => store.put('work', st.work, { id: WORK_ID });
async function addPreset() {
  const id = PRESET_IDS.find((x) => !st.work.presets.some((p) => p.id === x));
  if (!id) return toast(`You can have up to ${MAX_PRESETS} schedules.`);
  st.work.presets.push(newPreset(id));
  await saveWork();
  set({ screen: 'preset', editPreset: id });
}
// Deleting a schedule: any week that used it asks again which schedule it uses.
async function deletePreset(id) {
  if (st.work.presets.length <= 1) return clearPreset(id);
  st.work.presets = st.work.presets.filter((p) => p.id !== id);
  await saveWork();
  for (const [wk, w] of Object.entries(st.weeks)) {
    if (w?.templateId === id) { delete st.weeks[wk]; await store.remove('week-' + wk); }
  }
  set({ screen: 'work' });
}
async function clearPreset(id) {
  const p = st.work.presets.find((x) => x.id === id); p.start = ''; p.end = '';
  await saveWork(); render();
}
const readyPresets = () => st.work.presets.filter((p) => p.start && p.end && p.end > p.start);
async function chooseWeek(templateId, wk = weekStart(today())) {
  st.weeks[wk] = { templateId };
  await store.put('work_weeks', { templateId }, { id: 'week-' + wk, date: wk });
}

function lockNow() {
  store.closeSession();
  set({ key: null, settings: null, screen: 'lock', pin: '', msg: '' });
}

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); syncNow(); return; } // upload when hidden (Fix 5)
  if (store.isUnlocked() && Date.now() - hiddenAt > LOCK_AFTER_MS) lockNow();
});

// While she's using it, sync once a minute too, so her other phones keep up.
setInterval(() => { if (!document.hidden) syncNow(); }, 60 * 1000);

async function syncNow() {
  const token = store.isUnlocked() && await store.getMeta('token');
  if (!token) return;
  try { await store.sync(API_URL, token, { readOnly: st.helper }); st.syncError = ''; } catch (e) { st.syncError = e.message; }
  if (st.screen === 'settings') render();
}

// ---------- setup ----------
// setupMode 'new': this phone starts her household. 'join': it was paired or restored,
// and already holds the household key in memory (st.join) while she picks a PIN.
// A new household needs the setup link (…/#invite=SECRET). The server saves the household
// first; only then is this phone set up. If the server step fails, nothing is kept and she
// sees why, with Try again. A phone that can't sync is never left behind.
async function finishSetup(pin) {
  if (st.setupMode === 'join') return finishJoin(pin);
  set({ screen: 'working', msg: 'Setting up Lifehack. This takes a few seconds.' });
  if (!st.made) st.made = await unlock.newHouseholdKeys(); // kept for Try again, same sheet
  st.newPin = pin;
  try {
    await account.registerNewHousehold(st.invite, st.made);
  } catch (e) {
    return set({ screen: 'setupFailed', msg: e?.code === 'not_invited' ? BAD_INVITE : serverError(e) });
  }
  await unlock.saveNewHousehold(st.made, pin);
  history.replaceState(null, '', location.pathname); // don't leave the invite in the address bar
  const { key, recoveryText } = st.made;
  st.made = null; st.newPin = '';
  st.key = key; st.recoveryText = recoveryText; st.sheetReprint = false;
  set({ screen: (await unlock.platformPasskeyAvailable()) ? 'fingerprint' : 'recovery' });
}
const BAD_INVITE = "This setup link didn't work. Tap Set up and enter the setup code from Jen instead.";
const BAD_CODE = "That setup code didn't work. Check it with Jen, and copy it exactly.";

async function finishJoin(pin) {
  set({ screen: 'working', msg: 'Bringing your information to this phone…' });
  const j = st.join;
  await unlock.setUpJoinedDevice({ key: j.key, pin, deviceKeys: j.deviceKeys, recoveryWrap: j.recoveryWrap });
  await account.finishJoin(j.login);
  // Pull everything before Today opens, so nothing on this phone is older than the server.
  store.openSession(j.key, createClock(await store.getMeta('deviceId')));
  try { await store.sync(API_URL, j.login.token, { readOnly: j.login.kind === 'helper' }); }
  catch { toast("Couldn't bring everything over yet. Lifehack will keep trying."); }
  st.key = j.key; st.join = null;
  set({ screen: (await unlock.platformPasskeyAvailable()) ? 'fingerprint' : 'working' });
  if (st.screen === 'working') await joinDone();
}

async function joinDone() {
  st.setupMode = null;
  await afterUnlock(st.key);
  toast('This phone is ready.');
}

// The new phone waits for her Yes on the other phone.
async function showJoinWait() {
  set({ screen: 'joinWait', pair: null, msg: '' });
  await checkPair();
  if (st.screen === 'joinWait' && st.pair?.state === 'waiting') poll(checkPair);
}

async function checkPair() {
  let p;
  try { p = await account.pairProgress(); }
  catch (e) { st.msg = serverError(e); if (st.screen === 'joinWait') render(); return; }
  if (st.screen !== 'joinWait') return;
  st.msg = '';
  if (p.state === 'none') return set({ screen: 'welcome' });
  st.pair = p;
  if (p.state === 'ready') {
    stopPoll();
    st.join = { key: p.key, deviceKeys: p.deviceKeys, recoveryWrap: p.recoveryWrap, login: p.login };
    return set({ screen: 'pinNew', setupMode: 'join', pin: '', msg: '' });
  }
  if (p.state !== 'waiting') stopPoll();
  render();
}

// ---------- her phone: adding a device ----------
async function openDevices() {
  set({ screen: 'devices', devices: null, msg: '' });
  if (!st.synced) return;
  try { st.devices = await account.listDevices(); } catch (e) { st.msg = serverError(e); }
  if (st.screen === 'devices') render();
}

async function makeInvite(kind) {
  const inv = await busy(() => account.createInvite(kind));
  set({ screen: 'invite', invite: inv, msg: '' });
  poll(async () => {
    if (Date.now() > st.invite.expiresAt) { stopPoll(); return render(); }
    try {
      const [d] = await account.waitingDevices();
      if (d && st.screen === 'invite') set({ screen: 'approve', approving: d });
    } catch (e) { st.msg = serverError(e); render(); }
  });
}

// ---------- PIN pad ----------
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
function pinPad() {
  const dots = Array.from({ length: 6 }, (_, i) => `<span class="${i < st.pin.length ? 'on' : ''}"></span>`).join('');
  const keys = KEYS.map((k) => k === '' ? '<button class="blank" tabindex="-1" aria-hidden="true"></button>'
    : `<button data-act="key" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('');
  return `<div class="dots" aria-label="${st.pin.length} of 6 digits entered">${dots}</div><div class="keypad">${keys}</div>`;
}

async function onPinComplete(pin) {
  if (st.screen === 'pinNew') return set({ screen: 'pinConfirm', pinFirst: pin, pin: '', msg: '', msgOk: false });
  if (st.screen === 'pinConfirm') {
    if (pin !== st.pinFirst) return set({ screen: 'pinNew', pin: '', pinFirst: '', msg: "Those didn't match. Let's try again.", msgOk: false });
    return finishSetup(pin);
  }
  if (st.screen === 'lock') {
    set({ busy: true, msg: 'Checking…' });
    try { await afterUnlock(await unlock.unlockWithPin(pin)); }
    catch (e) { set({ pin: '', busy: false, msg: await pinMessage(e.message) }); }
    st.busy = false;
  }
}

async function pinMessage(code) {
  if (code === 'PIN_BLOCKED') return 'Too many tries. Use your fingerprint or your recovery sheet.';
  const w = await unlock.pinWait();
  if (w.waitMs > 0) return `Please wait ${Math.ceil(w.waitMs / 60000)} minute${w.waitMs > 60000 ? 's' : ''}, then try again.`;
  return "That PIN didn't work. Try again.";
}

// ---------- screens ----------
function today() { return todayIn(st.settings?.home?.timeZone || DEFAULT_HOME.timeZone); }

function screenHtml() {
  switch (st.screen) {
    case 'loading':
    case 'inviteEnter':
      return `<main class="screen"><h1>Enter the setup code</h1>
        <p>Jen has a setup code for you. Type it or paste it here. Capital letters matter.</p>
        <input id="invite" class="input" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Setup code" value="${esc(st.inviteText || '')}">
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="inviteCheck" ${st.busy ? 'disabled' : ''}>Continue</button>
        <button class="btn2" data-act="go" data-to="welcome">Back</button></main>`;
    case 'setupFailed':
      return `<main class="screen center"><h1>Lifehack isn't set up yet</h1>
        <p class="bad">${esc(st.msg)}</p><p>Nothing was saved on this phone.</p>
        <button class="btn main" data-act="setupRetry">Try again</button>
        <button class="btn2" data-act="setupCancel">Back</button></main>`;
    case 'working':
      return `<main class="screen center"><p class="big">Lifehack</p><p>${esc(st.msg || 'Opening…')}</p></main>`;
    case 'welcome':
      return `<main class="screen center"><h1>Welcome to Lifehack</h1>
        <p>Your day, your appointments, bills and more, in one place. Everything you add is locked so only your phones can read it.</p>
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="setupNew">Set up Lifehack for the first time</button>
        <button class="btn2" data-act="go" data-to="join">I already use Lifehack</button></main>`;
    case 'join':
      return `<main class="screen"><h1>Bring Lifehack to this phone</h1>
        <p>Your information comes back from your other phone or your recovery sheet. You'll choose a PIN for this phone after.</p>
        <button class="icard" data-act="go" data-to="joinCode">${icon('phone', 28)}<div class="body"><div class="title">My other phone is here</div><div class="muted">It shows a code. Type it here, or scan its square.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="icard" data-act="go" data-to="restoreSheet">${icon('shield', 28)}<div class="body"><div class="title">Use my recovery sheet</div><div class="muted">If you don't have your other phone, or it was lost or reset.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="btn2" data-act="go" data-to="welcome">Back</button></main>`;
    case 'joinCode':
      return `<main class="screen"><h1>Type the code from your other phone</h1>
        <p>On your other phone: <strong>More → Settings → Phones and tablets → Add a phone or tablet</strong>. It shows 8 letters and numbers.</p>
        <input id="code" class="input" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" placeholder="For example K7M2 9QXP" value="${esc(st.codeText || '')}" aria-label="Code from your other phone">
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="claim">Continue</button>
        ${canScan() ? '<button class="btn2" data-act="scan" data-for="code">Scan the square instead</button>' : ''}
        <button class="btn2" data-act="go" data-to="join">Back</button></main>`;
    case 'joinWait':
      return joinWaitHtml();
    case 'restoreSheet':
      return `<main class="screen"><h1>Use your recovery sheet</h1>
        <p>Type the 13 groups of letters and numbers from your sheet. Spaces don't matter.</p>
        ${sheetInput()}
        <button class="btn main" data-act="restore">Bring back my information</button>
        <button class="btn2" data-act="go" data-to="join">Back</button></main>`;
    case 'pinNew':
    case 'pinConfirm':
      return `<main class="screen center"><h1>${st.screen === 'pinNew' ? 'Choose a 6-digit PIN' : 'Enter the same PIN again'}</h1>
        <p class="muted">You'll use this if your fingerprint doesn't work.</p>${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}${pinPad()}</main>`;
    case 'fingerprint':
      return `<main class="screen center"><h1>Open Lifehack with your fingerprint?</h1>
        <p>You'll use the same fingerprint or face you use to open your phone.</p>
        <button class="btn main" data-act="addFingerprint">Yes, use my fingerprint</button>
        <button class="btn2" data-act="skipFingerprint">Not now, I'll use my PIN</button></main>`;
    case 'recovery':
      return recoveryHtml();
    case 'lock':
      return `<main class="screen center"><div class="lockmark">${icon('lock', 36)}</div><div class="date">${esc(longDate(today()))}</div><h1>Lifehack is locked</h1>
        ${st.prf ? `<button class="btn main row" style="align-items:center;justify-content:center" data-act="fingerprint">${icon('fingerprint', 30)} Unlock with fingerprint</button><p class="muted">or enter your PIN</p>` : '<p>Enter your PIN</p>'}
        ${st.msg ? `<p class="${st.msg === 'Checking…' ? 'muted' : 'bad'}">${esc(st.msg)}</p>` : ''}${pinPad()}
        <button class="link" data-act="go" data-to="recoverEnter">Use my recovery sheet</button></main>`;
    case 'recoverEnter':
      return `<main class="screen"><h1>Use your recovery sheet</h1>
        <p>Type the 13 groups of letters and numbers from your sheet. Spaces don't matter.</p>
        ${sheetInput()}
        <button class="btn main" data-act="recover">Unlock</button><button class="btn2" data-act="go" data-to="lock">Back</button></main>`;
    case 'today': return withMenu('Lifehack', 'home', todayHtml());
    case 'calendar': return withMenu('Calendar', 'calendar', soonHtml('calendar', 'Your calendar', 'Appointments, birthdays, holy days and your own items will show here, with a month view.', 'next update'));
    case 'add': return withMenu('Add', 'plus', soonHtml('plus', 'Add something', "You'll pick what kind of thing it is, then who and when, mostly with taps.", 'next update'));
    case 'health': return withMenu('Health', 'heart', soonHtml('heart', 'Health', 'Blood sugar, medications, lab results and your history of surgeries, procedures and visits, each one tap away at the top. Health always asks for your fingerprint or PIN.', 'a later update'));
    case 'more': return withMenu('More', 'grid', moreHtml());
    case 'settings': return withMenu('Settings', 'gear', settingsHtml(), 'more');
    case 'work': return withMenu('Work', 'briefcase', workHtml(), 'more');
    case 'preset': return withMenu(st.work.presets.find((p) => p.id === st.editPreset)?.name || 'Schedule', 'briefcase', presetHtml(), 'work');
    case 'pay': return withMenu('Pay schedule', 'money', payHtml(), st.firstRun ? null : 'settings');
    case 'devices': return withMenu('Phones and tablets', 'phone', devicesHtml(), 'settings');
    case 'addDevice': return withMenu('Add a phone or tablet', 'phone', addDeviceHtml(), 'devices');
    case 'invite': return withMenu('Add a phone or tablet', 'phone', inviteHtml(), 'devices');
    case 'approve': return withMenu('Add this phone?', 'phone', approveHtml());
    case 'approved': return withMenu('Added', 'phone', approvedHtml());
    case 'testSheet': return withMenu('Test my recovery sheet', 'shield', testSheetHtml(), 'settings');
    default:
      return '';
  }
}

// The sheet's text box, with a Scan button when the phone can read QR codes.
function sheetInput() {
  return `<textarea id="rk" class="input" rows="4" style="min-height:7rem;padding:0.6rem" autocapitalize="characters" spellcheck="false" aria-label="Recovery key">${esc(st.rkText || '')}</textarea>
    ${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}
    ${canScan() ? '<button class="btn2" data-act="scan" data-for="rk">Scan the square on my sheet</button>' : ''}`;
}

function joinWaitHtml() {
  const p = st.pair;
  if (!p) return `<main class="screen center"><p>Checking…</p>${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}</main>`;
  if (p.state === 'refused' || p.state === 'removed') {
    return `<main class="screen center"><h1>The other phone said No</h1><p>This phone wasn't added. You can start again.</p>
      <button class="btn main" data-act="pairCancel">Start again</button></main>`;
  }
  if (p.state === 'approved') {
    return `<main class="screen center"><h1>Approved</h1>
      <p>This is a helper's phone, so it can open Lifehack after <strong>${esc(when(p.keyAvailableAt))}</strong>. The wait keeps her safe if someone ever tricks her into adding a phone.</p>
      <p class="muted">Open Lifehack again after then. It finishes setting up by itself.</p>
      ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
      <button class="btn2" data-act="pairCheck">Check again</button></main>`;
  }
  return `<main class="screen center"><h1>Almost done</h1>
    <p>Your other phone should show this number:</p><div class="bigcode">${esc(sixDigits(p.match))}</div>
    <p>If it matches, tap <strong>Yes</strong> on the other phone. This screen moves on by itself.</p>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn2" data-act="pairCancel">Cancel</button></main>`;
}

function devicesHtml() {
  if (!st.synced) return `<main class="screen"><section class="card"><p>Syncing isn't turned on yet. Once it is, your other phones and your helpers' phones are added here.</p></section></main>`;
  const list = st.devices ? st.devices.map((d) => {
    const waiting = d.keyAvailableAt > Date.now();
    const status = d.isMe ? 'This phone' : waiting ? `Can open Lifehack after ${when(d.keyAvailableAt)}` : d.lastSyncAt ? `Last synced ${when(d.lastSyncAt)}` : 'Not synced yet';
    return `<div class="device">${icon('phone', 28)}<div class="body"><div class="title">${esc(d.name)}</div>
      <div class="muted">${d.kind === 'helper' ? 'Helper' : 'Yours'} · ${esc(status)}</div></div>
      ${!d.isMe && !st.helper ? `<button class="btn2" data-act="removeDevice" data-id="${esc(d.id)}" data-name="${esc(d.name)}">${waiting ? 'Cancel' : 'Remove'}</button>` : ''}</div>`;
  }).join('') : '<p class="muted">Loading…</p>';
  return `<main class="screen">
    <section class="card">${list}</section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    ${st.helper ? '' : '<button class="btn main" data-act="go" data-to="addDevice">Add a phone or tablet</button>'}
  </main>`;
}

function addDeviceHtml() {
  return `<main class="screen"><h2>Whose is it?</h2>
    <button class="icard" data-act="invite" data-kind="owner">${icon('phone', 28)}<div class="body"><div class="title">Mine</div><div class="muted">Another phone or a tablet of yours</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="invite" data-kind="helper">${icon('help', 28)}<div class="body"><div class="title">A helper's phone, like Jen's</div><div class="muted">It can open your information 24 hours after you say Yes. You can cancel before then.</div></div><span class="chev">${icon('chevron')}</span></button>
  </main>`;
}

function inviteHtml() {
  const inv = st.invite;
  if (Date.now() > inv.expiresAt) {
    return `<main class="screen"><section class="card"><p>That code ran out. Codes work for 15 minutes.</p></section>
      <button class="btn main" data-act="invite" data-kind="${inv.kind}">Make a new code</button></main>`;
  }
  const link = location.origin + location.pathname + '#pair=' + inv.code;
  return `<main class="screen">
    <section class="card stack"><p class="label">On the other phone</p>
      <p>Point its camera at this square and tap the link. Or open Chrome, go to <strong>${esc(location.host)}</strong>, tap <strong>I already use Lifehack</strong>, then <strong>My other phone is here</strong>, and type the code.</p>
      ${qrSvg(link, 'Code for adding a phone')}
      <div class="bigcode">${esc(inv.code.slice(0, 4) + ' ' + inv.code.slice(4))}</div>
      <p class="small muted">Works once, for 15 minutes. Waiting for the other phone…</p></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn2" data-act="go" data-to="devices">Cancel</button></main>`;
}

function approveHtml() {
  const d = st.approving;
  return `<main class="screen">
    <section class="card stack"><h2 style="margin:0">${esc(d.name)}</h2><div class="muted">${d.kind === 'helper' ? "A helper's phone" : 'One of your phones or tablets'}</div>
      <p>The other phone should show this number:</p><div class="bigcode">${esc(sixDigits(d.match))}</div></section>
    <section class="note stack"><strong>Only tap Yes if this is your own phone, or Jen asked you to just now.</strong>
      <span>Never for someone who called you. Jen will never ask you for a code without telling you why first.</span></section>
    <button class="btn main" data-act="approveYes">Yes, add it</button>
    <button class="btn2" data-act="approveNo">No</button></main>`;
}

function approvedHtml() {
  const a = st.approvedInfo;
  return `<main class="screen"><section class="card stack">
    ${a.helper ? `<p><strong>${esc(a.name)}</strong> can open your information after <strong>${esc(when(a.keyAvailableAt))}</strong>.</p>
      <p>If you didn't mean to add it, go to <strong>Phones and tablets</strong> and tap <strong>Cancel</strong> before then.</p>`
    : `<p><strong>${esc(a.name)}</strong> is added. It's finishing setting up now.</p>`}</section>
    <button class="btn main" data-act="devices">Done</button></main>`;
}

function testSheetHtml() {
  return `<main class="screen"><p>This checks that your sheet still opens Lifehack. It doesn't change anything.</p>
    ${sheetInput()}
    <button class="btn main" data-act="testSheet">Test my sheet</button></main>`;
}

function recoveryHtml() {
  const groups = st.recoveryText.split(' ').map((g) => `<span>${esc(g)}</span>`).join('');
  return `<main class="screen"><h1>Your recovery sheet</h1>
    <div class="card stack"><p class="label">Lifehack recovery key</p><div class="recovery">${groups}</div>
      ${qrSvg(account.sheetQrText(st.recoveryText), 'Recovery key as a square code')}
      <p class="small center">A new phone can scan this square instead of typing the letters.</p>
      <p class="small">Printed ${esc(longDate(todayIn(DEFAULT_HOME.timeZone)))}. If you lose every phone, this is the only way to get your money and health records back. Keep it in your file drawer, and give Jen a copy. Never read it to anyone on the phone.</p></div>
    <button class="btn main noprint" data-act="print">Print this sheet</button>
    <button class="btn2 noprint" data-act="recoveryDone">I printed it or wrote it down</button></main>`;
}

// Header bar, the screen, and the 5-button menu (Today · Calendar · Add · Health · More).
function withMenu(title, ic, inner, backTo) {
  const tab = (id, label, name) => {
    const under = ['settings', 'work', 'preset', 'pay', 'devices', 'addDevice', 'invite', 'approve', 'approved', 'testSheet'];
    const on = st.screen === id || (id === 'more' && under.includes(st.screen));
    return id === 'add'
      ? `<button class="addbtn" data-act="go" data-to="add" ${on ? 'aria-current="page"' : ''}><span class="disc">${icon('plus', 26)}</span>${label}</button>`
      : `<button data-act="go" data-to="${id}" ${on ? 'aria-current="page"' : ''}><span class="slot">${icon(name, 26)}</span>${label}</button>`;
  };
  const lead = backTo ? `<button class="barbtn plain" data-act="go" data-to="${backTo}" aria-label="Back">${icon('back', 28)}</button>` : icon(ic, 26);
  return `<header class="bar">${lead}<h1>${esc(title)}</h1><button class="barbtn" data-act="help">${icon('help', 22)}Help</button></header>
    ${inner}<nav class="menu noprint" aria-label="Main">${tab('today', 'Today', 'home')}${tab('calendar', 'Calendar', 'calendar')}${tab('add', 'Add')}${tab('health', 'Health', 'heart')}${tab('more', 'More', 'grid')}</nav>`;
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: st.settings.home.timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Good evening!';
}

function todayHtml() {
  const s = st.settings, h = s.home, iso = today();
  const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
  return `<main class="screen">
    <section class="greet"><div><h2>${greeting()}</h2><div class="muted">${esc(longDate(iso))}</div></div>
      <div class="sunchip">${icon('sunset', 28)}<span>Sunset</span><span>${esc(formatTime(sun))}</span></div></section>
    ${workCardHtml(iso)}
    <div class="grid2">
      <button class="icard" data-act="go" data-to="calendar">${icon('calendar', 28)}<div class="title">Next up</div><div class="muted">Nothing added yet</div></button>
      <button class="icard" data-act="soon" data-what="Bills">${icon('bill', 28)}<div class="title">Bills</div><div class="muted">Due before payday will show here</div></button>
      <button class="icard" data-act="go" data-to="health">${icon('drop', 28)}<div class="title">Health</div><div class="muted">Your last reading will show here</div></button>
      <button class="icard" data-act="soon" data-what="Tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div class="muted">Feast countdown and second tithe</div></button>
    </div>
  </main>`;
}

const t12 = (hhmm) => formatTime(hhmm);
const range12 = (a, b) => `${t12(a)} – ${t12(b)}`;

// The Work card on Today: hours, a bar with breaks and lunch, and their times in words.
function workCardHtml(iso) {
  const presets = readyPresets(), s = st.settings, h = s.home, wd = weekday(iso);
  const head = (title, body) => `<section class="card workcard"><div class="icard" style="cursor:default">${icon('briefcase', 28)}<div class="body"><div class="title">${title}</div>${body}</div></div></section>`;
  if (!presets.length) {
    return `<button class="icard" data-act="go" data-to="work">${icon('briefcase', 28)}<div class="body"><div class="title">Work today</div><div class="muted">Set up your work schedules once, and your hours, breaks and lunch show here.</div></div><span class="chev">${icon('chevron')}</span></button>`;
  }
  const wk = weekStart(iso), set_ = st.weeks[wk];
  // A week whose schedule was deleted or cleared asks again.
  const week = set_ && presets.some((p) => p.id === set_.templateId) ? set_ : null;
  const ask = winterQuestion(iso);
  if (!week && wd >= 1 && wd <= 5) {
    const btns = presets.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}">${esc(range12(p.start, p.end))}</button>`).join('');
    return head('Which start this week?', `<div class="stack" style="margin-top:0.6rem">${btns}</div>`);
  }
  const shift = shiftFor(iso, { templates: presets, week, winterFridays: !!s.winterFridays });
  if (!shift) {
    return ask + head('Off today', `<div class="muted">${wd === 0 || wd === 6 ? 'Enjoy your day.' : 'No work set for today.'}</div>`);
  }
  const blocks = dayBlocks(shift, st.work.blocks);
  const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
  const sunAt = barPosition(shift, sun);
  const bar = `<div class="shiftbar" aria-hidden="true">${blocks.map((b) => `<span class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" style="left:${b.left.toFixed(2)}%;width:${b.width.toFixed(2)}%"></span>`).join('')}
      ${sunAt != null ? `<span class="sunline" style="left:${sunAt.toFixed(2)}%"></span>` : ''}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(shift.start))}</span><span>${esc(t12(shift.end))}</span></div>`;
  const times = blocks.map((b) => `<div class="line"><span>${esc(b.label)}</span><strong>${esc(b.len >= 30 ? range12(b.start, b.end) : t12(b.start))}</strong></div>`).join('');
  const title = shift.why === 'winter' ? 'Winter Friday' : 'Work today';
  const sunNote = sunAt != null ? `<div class="line"><span>Sunset</span><strong>${esc(t12(sun))}</strong></div>` : '';
  return ask + `<section class="card workcard"><div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div style="flex:1"><div class="title">${title}</div>
      <div class="big" style="font-size:var(--text-lg)">${esc(range12(shift.start, shift.end))}</div></div></div>
    ${bar}<div class="blocktimes">${times}${sunNote}</div></section>`;
}

// Fix 11b: asks before switching Fridays to her earliest schedule, and back in spring.
function winterQuestion(iso) {
  const s = st.settings, wd = weekday(iso);
  if (wd < 1 || wd > 5) return '';
  const fri = addDays(iso, 5 - wd), week = st.weeks[weekStart(iso)];
  if (!week || s.winterAnswered === fri) return '';
  const r = winterCheck(fri, { templates: readyPresets(), week, winterFridays: !!s.winterFridays, home: s.home, bufferMinutes: s.sunsetBuffer });
  if (r.ask === 'winter') {
    return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>Sunset Friday is ${esc(t12(r.cutoff.sunset))}.</strong> Use your earliest schedule (${esc(range12(r.earliest.start, r.earliest.end))}) on Fridays?</div>
      <div class="row"><button class="btn" data-act="winter" data-v="yes">Yes</button><button class="btn2" data-act="winter" data-v="no">Not now</button></div></section>`;
  }
  if (r.ask === 'spring') {
    return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>Sunset Friday is ${esc(t12(r.cutoff.sunset))}.</strong> Go back to your regular Friday hours?</div>
      <div class="row"><button class="btn" data-act="winter" data-v="spring">Yes</button><button class="btn2" data-act="winter" data-v="no">Not now</button></div></section>`;
  }
  return '';
}

function workHtml() {
  const presets = st.work.presets, ready = readyPresets(), s = st.settings;
  const wk = weekStart(today()), week = st.weeks[wk];
  const rows = presets.map((p) => `<button class="icard" data-act="editPreset" data-id="${p.id}">${icon('briefcase', 26)}<div class="body"><div class="title">${esc(p.name)}</div>
      <div class="muted">${p.start && p.end ? esc(range12(p.start, p.end)) : 'Not set yet'}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('');
  const weekBtns = ready.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}" aria-pressed="${week?.templateId === p.id}">${esc(range12(p.start, p.end))}</button>`).join('');
  const blockRows = st.work.blocks.map((b, i) => {
    const lens = [10, 15, 30, 45, 60].map((m) => `<button class="chip" data-act="blockLen" data-i="${i}" data-m="${m}" aria-pressed="${b.len === m}">${m} min</button>`).join('');
    const after = `${Math.floor(b.after / 60)} hr${b.after % 60 ? ' ' + (b.after % 60) + ' min' : ''}`;
    return `<div class="stack" style="padding:0.6rem 0;border-top:1px solid var(--line)"><div><strong>${esc(b.label)}</strong> · ${esc(after)} after you start</div>
      <div class="row"><button class="btn2" data-act="blockMove" data-i="${i}" data-d="-15">15 min earlier</button><button class="btn2" data-act="blockMove" data-i="${i}" data-d="15">15 min later</button></div>
      <div class="row">${lens}</div></div>`;
  }).join('');
  const early = earliestTemplate(ready);
  return `<main class="screen">
    <section class="card stack"><p class="label">This week</p>${ready.length ? `<div class="stack">${weekBtns}</div>` : '<p class="muted">Set up your schedules below first.</p>'}</section>
    <p class="label" style="margin:0.4rem 0 0">Your schedules</p>${rows}
    ${presets.length < MAX_PRESETS ? `<button class="btn2" data-act="addPreset">${icon('plus', 24)} Add a schedule</button>` : `<p class="small muted">That's ${MAX_PRESETS} schedules, the most Lifehack keeps.</p>`}
    <section class="card stack"><p class="label">Winter Fridays</p>
      <p>${s.winterFridays ? `On. Fridays use your earliest schedule${early ? ` (${esc(range12(early.start, early.end))})` : ''}.` : 'Off. Fridays use the week’s schedule.'} Lifehack asks when sunset gets early, and again in spring.</p>
      <button class="btn2" data-act="winter" data-v="${s.winterFridays ? 'spring' : 'yes'}">${s.winterFridays ? 'Turn off now' : 'Turn on now'}</button></section>
    <section class="card"><p class="label">Breaks and lunch</p><p class="muted small">The same for every schedule. Today shows the times.</p>${blockRows}</section>
  </main>`;
}

function presetHtml() {
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  const opts = (sel) => '<option value="">Choose a time</option>' + timeChoices().map((t) => `<option value="${t}" ${t === sel ? 'selected' : ''}>${esc(t12(t))}</option>`).join('');
  return `<main class="screen">
    <label class="stack"><span class="label">Starts at</span><select class="input" data-act="presetTime" data-field="start">${opts(p.start)}</select></label>
    <label class="stack"><span class="label">Ends at</span><select class="input" data-act="presetTime" data-field="end">${opts(p.end)}</select></label>
    ${p.start && p.end && p.end <= p.start ? '<p class="bad">The end time needs to be after the start time.</p>' : ''}
    <button class="btn main" data-act="go" data-to="work">Done</button>
    ${st.work.presets.length > 1 ? '<button class="btn2" data-act="deletePreset">Delete this schedule</button>' : p.start || p.end ? '<button class="btn2" data-act="clearPreset">Clear this schedule</button>' : ''}
  </main>`;
}

function soonHtml(ic, title, text, when) {
  return `<main class="screen"><section class="card empty">${icon(ic, 44)}<h2>${esc(title)}</h2><p>${esc(text)}</p><span class="soon">Coming in the ${esc(when)}</span></section></main>`;
}

function moreHtml() {
  const row = (ic, title, sub) => `<button class="icard" data-act="soon" data-what="${esc(title)}">${icon(ic, 28)}<div class="body"><div class="title">${esc(title)}</div><div class="muted">${esc(sub)}</div></div><span class="chev">${icon('chevron')}</span></button>`;
  return `<main class="screen">
    <div class="tiles">
      <button class="tile t-green" data-act="soon" data-what="Groceries">${icon('cart', 34)}Groceries</button>
      <button class="tile t-purple" data-act="soon" data-what="Desserts">${icon('cake', 34)}Desserts for next door</button>
      <button class="tile t-yellow" data-act="soon" data-what="Recipe box">${icon('book', 34)}Recipe box</button>
      <button class="tile t-teal" data-act="go" data-to="settings">${icon('gear', 34)}Settings</button>
    </div>
    <button class="icard" data-act="go" data-to="work">${icon('briefcase', 28)}<div class="body"><div class="title">Work</div><div class="muted">Your schedules, breaks and winter Fridays</div></div><span class="chev">${icon('chevron')}</span></button>
    ${row('money', 'Money', 'Bills, paid or due, and what’s due before payday')}
    ${row('tithe', 'Tithes', 'First and second tithe, holy days and the Feast')}
    ${row('gift', 'Birthdays', 'Who’s next, with reminders')}
    ${row('book', 'Bible study', 'Chapters and books studied')}
  </main>`;
}

const shortDay = (iso) => { const [y, m, dd] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }); };

// ---------- pay schedule (her setup) ----------
// She picks how often and which day, and taps her last paycheck date. Paydays are worked out.
function payHtml() {
  const base = st.settings.pay || { frequency: 'biweekly', weekend: 'before', days: [1, 15], day: 1 };
  const d = st.payDraft || (st.payDraft = { ...base, days: [...(base.days || [1, 15])], day: base.day ?? 1, weekend: base.weekend || 'before' });
  const freq = FREQUENCIES.map((f) => `<button class="chip" data-act="payFreq" data-f="${f.id}" aria-pressed="${d.frequency === f.id}">${f.label}</button>`).join('');
  let detail = '';
  if (d.frequency === 'weekly' || d.frequency === 'biweekly') {
    const days = Array.from({ length: 14 }, (_, i) => addDays(today(), -i));
    detail = `<p class="label">When was your last paycheck?</p><div class="grid2">${days.map((iso) => `<button class="chip" data-act="payLast" data-d="${iso}" aria-pressed="${d.lastPaid === iso}">${esc(iso === today() ? 'Today' : shortDay(iso))}</button>`).join('')}</div>`;
  } else {
    const dayOpts = (sel) => Array.from({ length: 28 }, (_, i) => i + 1).concat([-1]).map((n) => `<option value="${n}" ${n === sel ? 'selected' : ''}>${n === -1 ? 'Last day of the month' : n}</option>`).join('');
    const weekend = [['before', 'Friday before'], ['after', 'Monday after'], ['same', 'Same day']].map(([id, l]) => `<button class="chip" data-act="payWeekend" data-w="${id}" aria-pressed="${(d.weekend || 'before') === id}">${l}</button>`).join('');
    detail = d.frequency === 'semimonthly'
      ? `<p class="label">Which two days?</p><div class="row"><select class="input" data-act="payDay" data-i="0" aria-label="First payday of the month">${dayOpts(d.days[0])}</select><select class="input" data-act="payDay" data-i="1" aria-label="Second payday of the month">${dayOpts(d.days[1])}</select></div>`
      : `<p class="label">Which day?</p><select class="input" data-act="payDay" data-i="m" aria-label="Payday of the month">${dayOpts(d.day)}</select>`;
    detail += `<p class="label">If payday lands on a weekend, it comes</p><div class="row">${weekend}</div>`;
  }
  const ready = (d.frequency === 'weekly' || d.frequency === 'biweekly') ? !!d.lastPaid : true;
  const next = ready ? nextPayday(d, today()) : null;
  return `<main class="screen">
    ${st.firstRun ? '<p>One more thing: when do you get paid? Lifehack uses this to show which bills are due before payday.</p>' : ''}
    <section class="card stack"><p class="label">How often do you get paid?</p><div class="stack">${freq}</div></section>
    <section class="card stack">${detail}</section>
    ${next ? `<section class="card"><div class="title">${esc(describePay(d))}</div><div class="big" style="font-size:var(--text-lg)">Next payday: ${esc(longDate(next))}</div></section>` : ''}
    <button class="btn main" data-act="paySave" ${ready ? '' : 'disabled'}>Save</button>
    ${st.firstRun ? '<button class="btn2" data-act="payLater">Set this up later</button>' : ''}
    <p class="small muted">When you get paid, you'll type your take-home amount, and Lifehack works out your tithes from that.</p>
  </main>`;
}

// Fix 4: this phone's sync total this month, to check against the "under 2 MB" estimate.
function dataUseHtml() {
  const u = st.dataUse;
  if (!u) return '';
  const monthName = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });
  const total = u.up + u.down;
  return `<section class="card stack"><p class="label">Data use</p>
    <div class="line"><span>${esc(monthName(u.month))} so far</span><strong>About ${esc(bytesText(total))}</strong></div>
    ${u.last ? `<div class="line"><span>${esc(monthName(u.last.month))}</span><strong>About ${esc(bytesText(u.last.up + u.last.down))}</strong></div>` : ''}
    <p class="small muted">What this phone sent and got while syncing, on Wi-Fi and mobile data together. Lifehack should use under 2 MB a month.</p></section>`;
}

function settingsHtml() {
  const s = st.settings, h = s.home;
  const buffers = [10, 15, 20, 30, 45].map((m) => `<button class="chip" data-act="buffer" data-m="${m}" aria-pressed="${s.sunsetBuffer === m}">${m} min</button>`).join('');
  return `<main class="screen">
    <button class="icard" data-act="go" data-to="pay">${icon('money', 28)}<div class="body"><div class="title">Pay schedule</div><div class="muted">${s.pay ? esc(describePay(s.pay)) + ' · next ' + esc(longDate(nextPayday(s.pay, today()))) : 'Not set yet'}</div></div><span class="chev">${icon('chevron')}</span></button>
    <section class="card stack"><p class="label">Home, for sunset</p>
      <div>Zip ${esc(h.zip || '')} · ${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}</div>
      <button class="btn2" data-act="locate">Use where I am now</button>
      <p class="small muted">Lifehack asks for your location only when you tap this, and never tracks you.</p></section>
    <section class="card stack"><p class="label">Stop work before sunset by</p><div class="row">${buffers}</div></section>
    <section class="card stack"><p class="label">Syncing</p>
      <div>${st.synced ? (st.syncError ? `<span class="bad">Not syncing: ${esc(st.syncError)}</span>` : 'Syncing') : 'Not syncing yet. Everything is saved on this phone.'}</div>
      ${st.helper ? '<div class="muted">This is a helper phone. It can look, but changes are made on her phone for now.</div>' : ''}
      <button class="btn2" data-act="devices">Phones and tablets</button></section>
    ${dataUseHtml()}
    <section class="card stack"><p class="label">Safety</p>
      <button class="btn2" data-act="go" data-to="testSheet">Test my recovery sheet</button>
      ${st.helper ? '' : '<button class="btn2" data-act="newRecovery">Print a new recovery sheet</button>'}
      <a class="btn2" href="check" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Check this phone</a>
      <button class="btn" data-act="lock">Lock Lifehack now</button></section>
    <p class="small muted">Lifehack ${APP_VERSION}</p></main>`;
}

function render() {
  const focusAct = document.activeElement?.dataset?.act;
  root.innerHTML = screenHtml();
  if (focusAct) root.querySelector(`[data-act="${focusAct}"]`)?.focus();
}

// ---------- actions ----------
root.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || st.busy) return;
  const act = b.dataset.act;
  try {
    if (act === 'go') {
      if (b.dataset.to === 'pay') st.payDraft = null;
      if (b.dataset.to === 'settings') st.dataUse = await store.dataUseThisMonth();
      return set({ screen: b.dataset.to, pin: '', msg: '', msgOk: false });
    }
    if (act === 'key') {
      const k = b.dataset.k;
      if (k === '⌫') return set({ pin: st.pin.slice(0, -1) });
      if (st.pin.length >= 6) return;
      st.pin += k; render();
      if (st.pin.length === 6) await onPinComplete(st.pin);
      return;
    }
    if (act === 'addFingerprint') {
      const ok = await unlock.addFingerprint(st.key, 'Lifehack');
      st.prf = ok;
      if (!ok) toast("This phone can't protect Lifehack with your fingerprint yet. Your PIN will open it.");
      if (st.setupMode === 'join') return joinDone();
      return set({ screen: 'recovery' });
    }
    if (act === 'skipFingerprint') return st.setupMode === 'join' ? joinDone() : set({ screen: 'recovery' });
    if (act === 'print') return window.print();
    if (act === 'recoveryDone') {
      st.recoveryText = '';
      if (st.sheetReprint) { st.sheetReprint = false; return set({ screen: 'settings' }); }
      const key = st.key; st.firstRun = true; st.setupMode = null; await afterUnlock(key); st.payDraft = null; return set({ screen: 'pay' });
    }
    if (act === 'fingerprint') return afterUnlock(await unlock.unlockWithFingerprint());
    if (act === 'recover') {
      try { await busy(async () => afterUnlock(await account.unlockWithSheet(st.rkText))); st.rkText = ''; }
      catch (err) { set({ msg: err.code ? serverError(err) : /letters and numbers|used in recovery/.test(err.message) ? err.message : "That key didn't open Lifehack. Check each group and try again." }); }
      return;
    }
    // ---- a new phone joining ----
    if (act === 'setupNew') return set({ screen: st.invite ? 'pinNew' : 'inviteEnter', setupMode: 'new', pin: '', msg: '' });
    if (act === 'inviteCheck') {
      st.inviteText = document.getElementById('invite')?.value || ''; // kept when the screen redraws
      const v = account.inviteFromHash('#invite=' + st.inviteText);
      if (!v) return set({ msg: 'Type or paste the setup code first.' });
      return busy(async () => {
        try { await account.checkInvite(v); } catch (e) { return set({ msg: e?.code === 'not_invited' ? BAD_CODE : serverError(e) }); }
        st.invite = v; set({ screen: 'pinNew', pin: '', msg: '' });
      });
    }
    if (act === 'setupRetry') return finishSetup(st.newPin);
    if (act === 'setupCancel') { st.made = null; st.newPin = ''; return set({ screen: 'welcome', msg: '' }); }
    if (act === 'scan') {
      const text = await scanQr(b.dataset.for === 'rk' ? 'Point the camera at the square on your recovery sheet.' : 'Point the camera at the square on your other phone.');
      if (!text) return;
      if (b.dataset.for === 'code') st.codeText = /#pair=([A-Za-z0-9]+)/.exec(text)?.[1] || text;
      else { try { st.rkText = account.readSheet(text) && text.replace(/^LIFEHACK-RECOVERY:/, '').match(/.{1,4}/g).join(' '); } catch { return set({ msg: "That square isn't a Lifehack recovery sheet." }); } }
      return set({ msg: '' });
    }
    if (act === 'claim') {
      try {
        await busy(() => account.claimInvite(st.codeText));
        st.codeText = '';
        return showJoinWait();
      } catch (err) { return set({ msg: serverError(err) }); }
    }
    if (act === 'pairCancel') { stopPoll(); await account.cancelPair(); return set({ screen: 'welcome', pair: null, msg: '' }); }
    if (act === 'pairCheck') return showJoinWait();
    if (act === 'restore') {
      try {
        st.join = await busy(() => account.restoreFromSheet(st.rkText));
        st.rkText = '';
        return set({ screen: 'pinNew', setupMode: 'join', pin: '', msg: 'Your sheet worked. Now choose a PIN for this phone.', msgOk: true });
      } catch (err) { return set({ msg: serverError(err) }); }
    }
    // ---- her phone: phones and tablets ----
    if (act === 'devices') return openDevices();
    if (act === 'invite') {
      try { return await makeInvite(b.dataset.kind); } catch (err) { return toast(serverError(err)); }
    }
    if (act === 'approveYes' || act === 'approveNo') {
      const d = st.approving;
      try {
        if (act === 'approveNo') { await busy(() => account.refuseDevice(d)); toast('Not added.'); return openDevices(); }
        const r = await busy(() => account.approveDevice(d, st.key));
        return set({ screen: 'approved', approvedInfo: { name: d.name, helper: d.kind === 'helper', keyAvailableAt: r.keyAvailableAt } });
      } catch (err) { toast(serverError(err)); return openDevices(); }
    }
    if (act === 'removeDevice') {
      if (!confirm(`Remove ${b.dataset.name}? It stops syncing and can't open Lifehack again unless you add it back.`)) return;
      try { await busy(() => account.removeDevice(b.dataset.id)); toast('Removed.'); } catch (err) { toast(serverError(err)); }
      return openDevices();
    }
    if (act === 'testSheet') {
      try {
        const ok = await busy(() => account.testSheet(st.rkText, st.key));
        return set(ok ? { msg: 'Your sheet works. Keep it somewhere safe.', msgOk: true } : { msg: "That sheet doesn't open Lifehack. If it's an older sheet, print a new one from Settings.", msgOk: false });
      } catch (err) { return set({ msg: err.code ? serverError(err) : err.message, msgOk: false }); }
    }
    if (act === 'lock') return lockNow();
    if (act === 'buffer') { st.settings.sunsetBuffer = Number(b.dataset.m); await store.saveSettings(st.settings); return render(); }
    if (act === 'locate') return locate();
    if (act === 'newRecovery') {
      // Fix 1: a new sheet makes a new recovery key; the old sheet stops working.
      if (!confirm('Printing a new sheet makes your old sheet stop working. Continue?')) return;
      try {
        const text = await busy(() => account.newSheet(st.key));
        return set({ screen: 'recovery', recoveryText: text, sheetReprint: true });
      } catch (err) { return toast("Couldn't make a new sheet right now. Your old sheet still works. " + serverError(err)); }
    }
    if (act === 'help') return toast("The Help button will send Jen a message once Jen's phone is added.");
    if (act === 'pickWeek') { await chooseWeek(b.dataset.id); return render(); }
    if (act === 'editPreset') return set({ screen: 'preset', editPreset: b.dataset.id });
    if (act === 'clearPreset') return clearPreset(st.editPreset);
    if (act === 'addPreset') return addPreset();
    if (act === 'deletePreset') {
      const p = st.work.presets.find((x) => x.id === st.editPreset);
      if (!confirm(`Delete ${p.name}? A week that uses it will ask again which schedule it uses.`)) return;
      return deletePreset(p.id);
    }
    if (act === 'blockMove' || act === 'blockLen') {
      const blk = st.work.blocks[Number(b.dataset.i)];
      if (act === 'blockMove') blk.after = Math.max(0, blk.after + Number(b.dataset.d)); else blk.len = Number(b.dataset.m);
      await saveWork(); return render();
    }
    if (act === 'winter') {
      const fri = addDays(today(), (5 - weekday(today()) + 7) % 7);
      if (b.dataset.v === 'yes') st.settings.winterFridays = true;
      if (b.dataset.v === 'spring') st.settings.winterFridays = false;
      st.settings.winterAnswered = fri; // ask at most once per Friday
      await store.saveSettings(st.settings); return render();
    }
    if (act === 'payFreq') { st.payDraft.frequency = b.dataset.f; return render(); }
    if (act === 'payLast') { st.payDraft.lastPaid = b.dataset.d; return render(); }
    if (act === 'payWeekend') { st.payDraft.weekend = b.dataset.w; return render(); }
    if (act === 'paySave' || act === 'payLater') {
      if (act === 'paySave') { const { frequency, lastPaid, days, day, weekend } = st.payDraft; st.settings.pay = { frequency, lastPaid, days, day, weekend }; await store.saveSettings(st.settings); toast('Pay schedule saved.'); }
      const back = st.firstRun ? 'today' : 'settings'; st.firstRun = false; st.payDraft = null;
      return set({ screen: back });
    }
    if (act === 'soon') return toast(`${b.dataset.what} comes in a later update.`);
  } catch (err) {
    console.error(err);
    if (err.name === 'NotAllowedError') return toast('Fingerprint was cancelled. You can use your PIN.');
    toast('Something went wrong: ' + err.message);
  }
});

// Typed text is kept as she types, so a message or re-render doesn't erase it.
root.addEventListener('input', (e) => {
  if (e.target.id === 'rk') st.rkText = e.target.value;
  if (e.target.id === 'code') st.codeText = e.target.value;
});

// Time pickers (selects) report through 'change'.
root.addEventListener('change', async (e) => {
  const pd = e.target.closest('[data-act="payDay"]');
  if (pd) { const v = Number(pd.value); if (pd.dataset.i === 'm') st.payDraft.day = v; else st.payDraft.days[Number(pd.dataset.i)] = v; return render(); }
  const el = e.target.closest('[data-act="presetTime"]');
  if (!el) return;
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  p[el.dataset.field] = el.value;
  await saveWork(); render();
});

function locate() {
  if (!navigator.geolocation) return toast("This phone can't share its location.");
  navigator.geolocation.getCurrentPosition(async (p) => {
    st.settings.home = { ...st.settings.home, zip: '', lat: p.coords.latitude, lng: p.coords.longitude, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    await store.saveSettings(st.settings); render(); toast('Home updated.');
  }, () => toast("Couldn't get your location. Your home stays the same."), { enableHighAccuracy: false, timeout: 15000 });
}

start();
