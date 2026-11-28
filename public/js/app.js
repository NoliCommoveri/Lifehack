// Lifehack views. Builds screens from core data; never touches crypto directly
// beyond calling core. Phase 0: setup, unlock, recovery sheet, restore, pairing, Settings.
// Phase 1: Today, Calendar (month and week), adding items, repeats, done / moved / cancelled,
// contacts with Call, Text, Email, Directions and portal links, and helper alerts (Fix 19).
// Phase 2: Work (weeks Sunday to Saturday, a day changed by hand, breaks on a bar she can drag,
// the sunset almanac) and time off with her balance now and by the Feast (Fix 25).
// Phase 3: Health (blood sugar and medications, refill reminders, the printed med list), the Help
// button, and helper edits with the activity list (Fix 7).
import * as store from './core/store.js';
import * as unlock from './core/unlock.js';
import * as account from './core/account.js';
import { createClock } from './core/hlc.js';
import { qrSvg, canScan, scanQr } from './qr.js';
import { todayIn, addDays, daysBetween, weekday, longDate, shortDate, formatTime, daysInMonth, hhmmToMinutes } from './core/dates.js';
import { KINDS, REPEATS, REMINDS, expand, mark, move, skip, toAsk, recentTitles, repeatId, repeatLabel, contactForTitle, weekOf } from './core/events.js';
import * as contacts from './core/contacts.js';
import { sunsetLocal } from './core/sunset.js';
import { bytesText } from './core/datause.js';
import { buildReminders } from './core/reminders.js';
import { API_URL, DEFAULT_HOME, DEFAULT_SUNSET_BUFFER, APP_VERSION, US_ZONES, zoneName, phoneTimeZone } from './config.js';
import { icon } from './icons.js';
import { FREQUENCIES, nextPayday, describePay } from './core/pay.js';
import { shiftFor, winterCheck, dayBlocks, barPosition, weekStart, timeChoices, DEFAULT_BLOCKS, earliestTemplate, workDays, daysText, DAY_SHORT, isWorkday, almanac } from './core/work.js';
import { METHODS, DEFAULT_SETUP, hrs, parseHours, ledger, summary as ptoSummaryOf, guessDays, planTotal, feastRange } from './core/pto.js';
import { holyDaysBetween, holyDayById, comingFeast } from './core/holydays.js';
import * as meds from './core/meds.js';
import * as sugar from './core/sugar.js';
import * as activity from './core/activity.js';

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
// A moment (ms), in her time zone: "Sat 11/28/2026, 8:30 am".
const when = (ms) => {
  const t = new Date(ms).toLocaleString('en-CA', { timeZone: zone(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const [, iso, hhmm] = /^(\d{4}-\d{2}-\d{2}),? (\d{2}:\d{2})/.exec(t);
  return `${shortDate(iso)}, ${formatTime(hhmm)}`;
};
const sixDigits = (code) => code.slice(0, 3) + ' ' + code.slice(3);
function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}

// ---------- start ----------
async function start() {
  try { await navigator.storage?.persist?.(); } catch { /* asked; Chrome decides */ }
  // The only service worker before the end of the build shows reminder pushes (sw.js), and only
  // on a phone where she turned reminders on. Elsewhere, remove any an earlier version installed.
  if (await store.getMeta('remindersOn')) navigator.serviceWorker?.register('/sw.js').catch(() => {});
  else navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  // A pairing link (the QR code on her other phone) opens here as …/#pair=CODE.
  const pairCode = new URLSearchParams(location.hash.slice(1)).get('pair');
  if (pairCode) history.replaceState(null, '', location.pathname);
  st.homeTz = await store.getMeta('homeTz');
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
  st.homeTz = settings.home.timeZone;
  store.setMeta('homeTz', settings.home.timeZone); // for the lock screen and data use
  await loadWork();
  await loadPto();
  await loadEvents();
  await loadContacts();
  await loadHealth();
  st.remindersOn = !!(await store.getMeta('remindersOn'));
  // A helper's phone opens looking only, and lists every change it makes (Fix 7).
  st.editing = false; lastActivity = null;
  st.helperName = st.helper ? (await store.getMeta('helperName')) || 'Jen' : '';
  store.setOnWrite(st.helper ? logActivity : null);
  set({ key, settings, screen: 'today', pin: '', msg: '' });
  syncNow();
  flushProblems();
  if (st.helper) loadHerPhones(); // the helper's Today shows how her phones are doing
}

// ---------- work data (encrypted records like everything else) ----------
const WORK_ID = 'work-setup';
// New users start with Schedule A and add more, up to 10 (A to J).
const PRESET_IDS = 'ABCDEFGHIJ'.split('');
const MAX_PRESETS = PRESET_IDS.length;
const newPreset = (id) => ({ id, name: 'Schedule ' + id, start: '', end: '', days: [1, 2, 3, 4, 5] });
// "8:00 am – 4:45 pm · Mon–Fri"
const presetText = (p) => `${range12(p.start, p.end)} · ${daysText(workDays(p))}`;
async function loadWork() {
  const w = (await store.get(WORK_ID))?.data;
  st.work = w || { presets: [newPreset('A')], blocks: DEFAULT_BLOCKS };
  // Earlier versions always kept 4 slots, some never filled in. Show only the ones she set
  // (at least one). Nothing is saved until she changes something.
  const used = st.work.presets.filter((p) => p.start || p.end);
  st.work.presets = used.length ? used : [st.work.presets[0] || newPreset('A')];
  const wk = weekStart(today());
  st.weeks = {};
  // Weeks start on Sunday. A week saved under its Monday (before Dec 2026) is the week starting
  // the Sunday before; one saved under the Sunday wins.
  st.weekIds = {};
  for (const r of (await store.range('work_weeks', addDays(wk, -8), addDays(wk, 15))).sort((a, b) => weekday(b.date) - weekday(a.date))) {
    const k = weekStart(r.date);
    st.weeks[k] = r.data; (st.weekIds[k] ||= []).push(r.id);
  }
  // Days she changed by hand (work_days), from last week to a year ahead.
  st.overrides = {}; st.overrideIds = {};
  for (const r of await store.range('work_days', addDays(wk, -7), addDays(wk, 400))) { st.overrides[r.date] = r.data.templateId; st.overrideIds[r.date] = r.id; }
}
// Which schedule a day uses: the week's, a day she changed, or winter Fridays.
const weekFor = (iso) => { const w = st.weeks[weekStart(iso)]; return w && readyPresets().some((p) => p.id === w.templateId) ? w : null; };
const shiftOn = (iso, week = weekFor(iso)) => shiftFor(iso, { templates: readyPresets(), week, overrides: st.overrides, winterFridays: !!st.settings.winterFridays });
async function changeDay(iso, templateId) {
  if (templateId) {
    st.overrides[iso] = templateId;
    st.overrideIds[iso] = await store.put('work_days', { templateId }, { id: st.overrideIds[iso] || 'day-' + iso, date: iso });
  } else {
    delete st.overrides[iso];
    if (st.overrideIds[iso]) await store.remove(st.overrideIds[iso]);
    delete st.overrideIds[iso];
  }
}

// ---------- time off (Fix 25): encrypted records like everything else ----------
const PTO_ID = 'pto-setup';
async function loadPto() {
  st.pto = {
    setup: (await store.get(PTO_ID))?.data || null,
    used: (await store.all('pto_used')).map((r) => ({ ...r.data, id: r.id })),
    holidays: (await store.all('company_holidays')).map((r) => ({ ...r.data, id: r.id })).sort((a, b) => a.date.localeCompare(b.date)),
  };
}
const ptoOn = (iso) => (st.pto?.used || []).filter((u) => u.date === iso);
const holidayOn = (iso) => (st.pto?.holidays || []).find((h) => h.date === iso);
const ptoHours = (list) => list.reduce((a, u) => a + u.hours, 0);
// Is this a workday? The week's schedule when it's set, otherwise the one she picked last.
const ptoWorkday = (iso) => isWorkday(iso, { templates: readyPresets(), weeks: st.weeks, usualId: st.work.usualId, overrides: st.overrides, holidays: st.pto.holidays.map((h) => h.date), winterFridays: !!st.settings.winterFridays });
const ptoNow = () => ptoSummaryOf(st.pto.setup, { pay: st.settings.pay || null, used: st.pto.used, today: today(), isWorkday: ptoWorkday });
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
    if (w?.templateId === id) { delete st.weeks[wk]; for (const rid of st.weekIds[wk] || ['week-' + wk]) await store.remove(rid); delete st.weekIds[wk]; }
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
  st.weekIds[wk] = [...new Set([...(st.weekIds[wk] || []), 'week-' + wk])];
  // Her usual schedule: what time off assumes for weeks she hasn't set yet.
  if (st.work.usualId !== templateId) { st.work.usualId = templateId; await saveWork(); }
}

function lockNow() {
  store.closeSession();
  st.undo = null; st.draft = null; st.pto = null; st.ptoAdd = null; st.ptoDraft = null; st.moveDraft = null; st.moving = false; st.events = []; st.offerNext = null;
  st.contacts = []; st.cdraft = null; st.her = null;
  st.meds = []; st.sugar = []; st.healthSetup = null; st.mdraft = null; st.gdraft = null; st.pad = ''; st.activity = null; st.editing = false; st.help = null;
  store.setOnWrite(null);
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
  let pulled = 0;
  try { pulled = (await store.sync(API_URL, token, { helperEdit: st.helper, appVersion: APP_VERSION })).pulled; st.syncError = ''; }
  catch (e) {
    st.syncError = e.message;
    if (e.code !== 'offline' && !/^Failed to fetch|NetworkError|Load failed/.test(e.message)) logProblem('Sync: ' + e.message);
  }
  if (!store.isUnlocked()) return;
  // Changes from her other phones: reload what's on screen (never mid-typing).
  if (pulled) { await loadWork(); await loadPto(); await loadEvents(); await loadContacts(); await loadHealth(); }
  uploadReminders().catch(() => {}); // sends only when the list changed
  if (st.screen === 'settings' || (pulled && ['today', 'calendar', 'event', 'work', 'timeoff', 'contacts', 'contact', 'health', 'activity'].includes(st.screen) && !st.moving)) render();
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
// Her time zone: from settings once unlocked; before that, the copy kept on this phone.
function zone() { return st.settings?.home?.timeZone || st.homeTz || DEFAULT_HOME.timeZone; }
function today() { return todayIn(zone()); }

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
    case 'calendar': return withMenu('Calendar', 'calendar', calendarHtml());
    case 'add': return withMenu('Add', 'plus', addHtml());
    case 'edit': return withMenu(st.draft.id ? 'Change' : 'Add ' + kindOf(st.draft.kind).label.toLowerCase(), 'plus', editHtml(), st.draft.id ? 'event' : 'add');
    case 'event': return withMenu(kindOf(evById(st.occ?.id)?.data.kind).label, 'calendar', eventHtml(), st.moving ? null : st.eventBack || 'calendar');
    case 'health': return withMenu('Health', 'heart', healthHtml());
    case 'reading': return withMenu('Add a reading', 'drop', readingHtml(), 'health');
    case 'healthSetup': return withMenu('Your numbers', 'drop', healthSetupHtml(), 'health');
    case 'medEdit': return withMenu(st.mdraft?.id ? 'Change medicine' : 'Add a medicine', 'shield', medEditHtml(), 'health');
    case 'medPrint': return withMenu('My medicine list', 'shield', medPrintHtml(), 'health');
    case 'activity': return withMenu('Activity', 'list', activityHtml(), 'settings');
    case 'more': return withMenu('More', 'grid', moreHtml());
    case 'settings': return withMenu('Settings', 'gear', settingsHtml(), 'more');
    case 'work': return withMenu('Work', 'briefcase', workHtml(), 'more');
    case 'timeoff': return withMenu('Time off', 'calendar', timeoffHtml(), 'work');
    case 'ptoSetup': return withMenu('How time off builds up', 'calendar', ptoSetupHtml(), st.pto.setup ? 'timeoff' : 'work');
    case 'ptoAdd': return withMenu('Add time off', 'plus', ptoAddHtml(), st.ptoAdd?.back || 'timeoff');
    case 'preset': return withMenu(st.work.presets.find((p) => p.id === st.editPreset)?.name || 'Schedule', 'briefcase', presetHtml(), 'work');
    case 'pay': return withMenu('Pay schedule', 'money', payHtml(), st.firstRun ? null : 'settings');
    case 'devices': return withMenu('Phones and tablets', 'phone', devicesHtml(), 'settings');
    case 'addDevice': return withMenu('Add a phone or tablet', 'phone', addDeviceHtml(), 'devices');
    case 'invite': return withMenu('Add a phone or tablet', 'phone', inviteHtml(), 'devices');
    case 'approve': return withMenu('Add this phone?', 'phone', approveHtml());
    case 'approved': return withMenu('Added', 'phone', approvedHtml());
    case 'testSheet': return withMenu('Test my recovery sheet', 'shield', testSheetHtml(), 'settings');
    case 'reminders': return withMenu(st.helper ? 'Alerts' : 'Reminders', 'bell', remindersHtml(), st.remindBack || 'settings');
    case 'tz': return withMenu('Time zone', 'gear', tzHtml(), st.firstRun ? null : 'settings');
    case 'contacts': return withMenu('Contacts', 'phone', contactsHtml(), 'more');
    case 'contact': return withMenu(contactById(st.contactId)?.data.name || 'Contact', 'phone', contactHtml(), st.contactBack || 'contacts');
    case 'contactEdit': return withMenu(st.cdraft?.id ? 'Change contact' : 'Add a contact', 'phone', contactEditHtml(), null);
    case 'herPhones': return withMenu('Her phones', 'phone', herPhonesHtml(), st.herBack || 'settings');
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
      <p class="small">Printed ${esc(longDate(today()))}. If you lose every phone, this is the only way to get your money and health records back. Keep it in your file drawer, and give Jen a copy. Never read it to anyone on the phone.</p></div>
    <button class="btn main noprint" data-act="print">Print this sheet</button>
    <button class="btn2 noprint" data-act="recoveryDone">I printed it or wrote it down</button></main>`;
}

// Header bar, the screen, and the 5-button menu (Today · Calendar · Add · Health · More).
function withMenu(title, ic, inner, backTo) {
  const tab = (id, label, name) => {
    const under = ['settings', 'work', 'timeoff', 'ptoSetup', 'ptoAdd', 'preset', 'pay', 'devices', 'addDevice', 'invite', 'approve', 'approved', 'testSheet', 'reminders', 'tz', 'contacts', 'contact', 'herPhones', 'activity'];
    const on = st.screen === id || (id === 'more' && under.includes(st.screen)) || (id === 'health' && ['reading', 'healthSetup', 'medEdit', 'medPrint'].includes(st.screen)) || (id === 'calendar' && st.screen === 'event') || (id === 'add' && (st.screen === 'edit' || (st.screen === 'contactEdit' && st.cReturn === 'edit'))) || (id === 'more' && st.screen === 'contactEdit' && st.cReturn !== 'edit');
    return id === 'add'
      ? `<button class="addbtn" data-act="go" data-to="add" ${on ? 'aria-current="page"' : ''}><span class="disc">${icon('plus', 26)}</span>${label}</button>`
      : `<button data-act="go" data-to="${id}" ${on ? 'aria-current="page"' : ''}><span class="slot">${icon(name, 26)}</span>${label}</button>`;
  };
  const lead = backTo ? `<button class="barbtn plain" data-act="go" data-to="${backTo}" aria-label="Back">${icon('back', 28)}</button>` : icon(ic, 26);
  return `<header class="bar">${lead}<h1>${esc(title)}</h1><button class="barbtn" data-act="help">${icon('help', 22)}Help</button></header>
    ${helperBarHtml()}${inner}<nav class="menu noprint" aria-label="Main">${tab('today', 'Today', 'home')}${tab('calendar', 'Calendar', 'calendar')}${tab('add', 'Add')}${tab('health', 'Health', 'heart')}${tab('more', 'More', 'grid')}</nav>`;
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
    ${st.helper ? herSummaryHtml() : ''}
    ${askHtml(iso)}
    ${workCardHtml(iso)}
    ${comingUpHtml(iso)}
    <div class="grid2">
      <button class="icard" data-act="go" data-to="calendar">${icon('calendar', 28)}<div class="title">Calendar</div><div class="muted">See the whole month</div></button>
      <button class="icard" data-act="soon" data-what="Bills">${icon('bill', 28)}<div class="title">Bills</div><div class="muted">Due before payday will show here</div></button>
      ${healthCardHtml()}
      <button class="icard" data-act="soon" data-what="Tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div class="muted">Feast countdown and second tithe</div></button>
    </div>
  </main>`;
}

// Today's Health card: her last reading, and a refill coming up.
function healthCardHtml() {
  const last = sugar.latest(st.sugar || []);
  const due = meds.medOrder(st.meds || [], today()).map((r) => ({ r, s: meds.refillStatus(r.data, today()) })).find((x) => x.s.state === 'soon' || x.s.state === 'out');
  const line = last ? `<div><strong>${esc(last.value)}</strong> mg/dL</div><div class="muted">${esc(readingWhen(last).replace(/^./, (c) => c.toUpperCase()))}</div>` : '<div class="muted">Blood sugar and medicines</div>';
  const refill = due ? `<div class="${due.s.state === 'out' ? 'bad' : ''}">${due.s.state === 'out' ? 'Out: ' : 'Refill soon: '}${esc(due.r.data.name)}</div>` : '';
  return `<button class="icard ${due ? 'warn' : ''}" data-act="go" data-to="health" ${due ? 'data-htab="meds"' : ''}>${icon('drop', 28)}<div class="title">Health</div>${line}${refill}</button>`;
}

const t12 = (hhmm) => formatTime(hhmm);
const range12 = (a, b) => `${t12(a)} – ${t12(b)}`;

// The Work card on Today: hours, a bar with breaks and lunch, and their times in words.
function workCardHtml(iso) {
  const presets = readyPresets(), s = st.settings, h = s.home, wd = weekday(iso);
  // Saturday: no work card, a Sabbath greeting instead.
  if (wd === 6) {
    const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
    return `<section class="card sabbath">${icon('sunset', 30)}<div><div class="big" style="font-size:var(--text-lg)">Happy Sabbath${s.name ? ', ' + esc(s.name) : ''}!</div><div class="muted">The Sabbath ends at sunset, ${esc(t12(sun))}.</div></div></section>`;
  }
  const head = (title, body) => `<section class="card workcard"><div class="icard" style="cursor:default">${icon('briefcase', 28)}<div class="body"><div class="title">${title}</div>${body}</div></div></section>`;
  if (!presets.length) {
    return `<button class="icard" data-act="go" data-to="work">${icon('briefcase', 28)}<div class="body"><div class="title">Work today</div><div class="muted">Set up your work schedules once, and your hours, breaks and lunch show here.</div></div><span class="chev">${icon('chevron')}</span></button>`;
  }
  // A company holiday or a full day off: no hours, and no week question.
  const off = ptoOn(iso), offH = ptoHours(off), hol = holidayOn(iso);
  if (hol) return head('Company holiday', `<div class="big" style="font-size:var(--text-lg)">${esc(hol.name)}</div><div class="muted">No work, and it doesn't use time off.</div>`);
  if (off.some((u) => u.full)) return head('Time off today', `<div class="big" style="font-size:var(--text-lg)">Enjoy your day!</div><div class="muted">${esc(hrs(offH))} of time off.</div>`);
  // A week whose schedule was deleted or cleared asks again.
  const week = weekFor(iso);
  const ask = winterQuestion(iso);
  if (!week && presets.some((p) => workDays(p).includes(wd))) {
    const btns = presets.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}">${esc(presetText(p))}</button>`).join('');
    return head('Which start this week?', `<div class="stack" style="margin-top:0.6rem">${btns}</div>`);
  }
  const shift = shiftOn(iso, week);
  if (!shift) {
    const sched = week && presets.find((p) => p.id === week.templateId);
    return ask + head('Off today', `<div class="muted">${sched ? `${esc(sched.name)} works ${esc(daysText(workDays(sched)))}. Enjoy your day.` : 'No work set for today.'}</div>`);
  }
  const blocks = dayBlocks(shift, st.work.blocks);
  const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
  const sunAt = barPosition(shift, sun);
  const bar = `<div class="shiftbar" aria-hidden="true">${blocks.map((b) => `<span class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" style="left:${b.left.toFixed(2)}%;width:${b.width.toFixed(2)}%"></span>`).join('')}
      ${sunAt != null ? `<span class="sunline" style="left:${sunAt.toFixed(2)}%"></span>` : ''}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(shift.start))}</span><span>${esc(t12(shift.end))}</span></div>`;
  const times = blocks.map((b) => `<div class="line"><span>${esc(b.label)}</span><strong>${esc(b.len >= 30 ? range12(b.start, b.end) : t12(b.start))}</strong></div>`).join('');
  const title = shift.why === 'winter' ? 'Winter Friday' : shift.why === 'changed' ? 'Work today (changed)' : 'Work today';
  const offPill = offH ? `<div><span class="pill due">${esc(hrs(offH).replace('hr', 'hour'))} off today</span></div>` : '';
  const sunNote = sunAt != null ? `<div class="line"><span>Sunset</span><strong>${esc(t12(sun))}</strong></div>` : '';
  return ask + `<section class="card workcard"><div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div style="flex:1"><div class="title">${title}</div>
      <div class="big" style="font-size:var(--text-lg)">${esc(range12(shift.start, shift.end))}</div>${offPill}</div></div>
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
  const presets = st.work.presets, ready = readyPresets(), s = st.settings, t = today();
  const wk = weekStart(t), week = st.weeks[wk];
  const rows = presets.map((p) => `<button class="icard" data-act="editPreset" data-id="${p.id}">${icon('briefcase', 26)}<div class="body"><div class="title">${esc(p.name)}</div>
      <div class="muted">${p.start && p.end ? esc(presetText(p)) : 'Not set yet · ' + esc(daysText(workDays(p)))}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('');
  const weekBtns = ready.map((p) => `<button class="chip" data-act="pickWeek" data-id="${p.id}" aria-pressed="${week?.templateId === p.id}">${esc(presetText(p))}</button>`).join('');
  // This week, Sunday to Saturday, each day with Change (that day only).
  const days = week ? [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(wk, i)).map((d) => {
    const sh = shiftOn(d), off = ptoOn(d), hol = holidayOn(d), full = off.some((u) => u.full);
    const hours = hol ? esc(hol.name) : full ? 'Time off' : sh ? esc(range12(sh.start, sh.end)) : 'Off';
    const pills = hol || full ? '' : `${sh?.why === 'winter' ? ' <span class="pill paid">Winter Friday</span>' : ''}${sh?.why === 'changed' ? ' <span class="pill due">Changed</span>' : ''}${off.length ? ` <span class="pill due">${esc(hrs(ptoHours(off)))} off</span>` : ''}`;
    return `<div class="weekrow ${d === t ? 'now' : ''}"><span class="d">${esc(DAY_SHORT[weekday(d)])}</span><span class="h">${hours}${pills}</span>${!canEdit() ? '' : `<button class="btn2" data-act="changeDay" data-d="${d}" aria-label="Change ${esc(longDate(d))}">Change</button>`}</div>`;
  }).join('') : '';
  const cd = st.changeDay, cdSet = cd && st.overrides[cd];
  const change = cd ? `<section class="card stack" id="changeday"><h2>${esc(longDate(cd))}</h2><p class="muted">Pick hours for this day only. The rest of the week stays.</p>
    <div class="stack">${ready.map((p) => `<button class="chip" data-act="dayTo" data-id="${p.id}" aria-pressed="${cdSet === p.id}">${esc(range12(p.start, p.end))}</button>`).join('')}</div>
    ${cdSet ? '<button class="btn2" data-act="dayTo" data-id="">Use the week’s schedule</button>' : ''}
    <button class="btn2" data-act="ptoStart" data-d="${cd}">Take time off this day</button><button class="btn2" data-act="changeDay" data-d="">Cancel</button></section>` : '';
  // Breaks and lunch on a bar she can tap or drag; the buttons move them too.
  const tpl = ready.find((p) => p.id === week?.templateId) || ready[0];
  const bl = tpl ? dayBlocks(tpl, st.work.blocks) : [];
  const dragbar = tpl ? `<div class="dragbar" data-span="${hhmmToMinutes(tpl.end) - hhmmToMinutes(tpl.start)}">${bl.map((b) => { const i = st.work.blocks.findIndex((x) => x.kind === b.kind); return `<button class="blk ${b.kind === 'lunch' ? 'lunch' : ''} ${st.blockSel === i ? 'sel' : ''}" data-drag="${i}" style="left:${(b.left + b.width / 2).toFixed(2)}%" aria-label="${esc(b.label)} at ${esc(t12(b.start))}"><span>${esc(b.label)}</span></button>`; }).join('')}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(tpl.start))}</span><span>${esc(t12(tpl.end))}</span></div>` : '';
  const blockRows = st.work.blocks.map((b, i) => {
    const lens = [10, 15, 30, 45, 60].map((m) => `<button class="chip" data-act="blockLen" data-i="${i}" data-m="${m}" aria-pressed="${b.len === m}">${m} min</button>`).join('');
    const after = `${Math.floor(b.after / 60)} hr${b.after % 60 ? ' ' + (b.after % 60) + ' min' : ''}`;
    const at = bl.find((x) => x.kind === b.kind);
    return `<div class="stack ${st.blockSel === i ? 'blocksel' : ''}" style="padding:0.6rem 0;border-top:1px solid var(--line)"><div><strong>${esc(b.label)}</strong>${tpl ? ` · ${at ? esc(at.len >= 30 ? range12(at.start, at.end) : t12(at.start)) : 'doesn’t fit'}` : ''} · ${esc(after)} after you start</div>
      <div class="row"><button class="btn2" data-act="blockMove" data-i="${i}" data-d="-15">15 min earlier</button><button class="btn2" data-act="blockMove" data-i="${i}" data-d="15">15 min later</button></div>
      <div class="row">${lens}</div></div>`;
  }).join('');
  const early = earliestTemplate(ready);
  // Time off: one line here; Work → Time off has the rest.
  const sm = st.pto.setup ? ptoNow() : null, f = sm?.feast;
  const ptoLine = sm ? `<button class="icard" data-act="go" data-to="timeoff">${icon('calendar', 28)}<div class="body"><div class="title">Time off · ${esc(hrs(sm.now))} now</div><div class="muted">${f ? `By the Feast: ${esc(hrs(f.left))} left after it${f.short ? ' · ' + esc(hrs(f.short)) + ' short' : ''}` : ''}</div></div><span class="chev">${icon('chevron')}</span></button>`
    : `<button class="icard" data-act="${!canEdit() ? 'viewOnly' : 'ptoSetupOpen'}" data-what="Setting up time off">${icon('calendar', 28)}<div class="body"><div class="title">Time off</div><div class="muted">Set up how your time off builds up once, and see your hours now and by the Feast.</div></div><span class="chev">${icon('chevron')}</span></button>`;
  // Sunset almanac: the next 8 Fridays and any holy-day evenings among them.
  const h = s.home, sunFor = (d) => sunsetLocal(d, h.lat, h.lng, h.timeZone);
  const alm = almanac(t, 8, { sunsetFor: sunFor, bufferMinutes: s.sunsetBuffer, holyEves: holyDaysBetween(t, addDays(t, 70)) }).map((r) => `<div class="kv"><span>${esc(r.what === 'Friday' ? shortDay(r.date) : r.what)}${r.what === 'Friday' ? '' : `<br><span class="muted small">${esc(shortDay(r.date))}</span>`}</span><span style="text-align:right"><strong>Sunset ${esc(t12(r.sunset))}</strong><br><span class="muted small">Stop by ${esc(t12(r.stopBy))}</span></span></div>`).join('');
  return `<main class="screen">
    ${change}
    <section class="card stack"><p class="label">This week</p>${ready.length ? `${days ? `<div>${days}</div>` : ''}<p class="label" style="margin:0.4rem 0 0">Which start this week?</p><div class="stack">${weekBtns}</div>` : '<p class="muted">Set up your schedules below first.</p>'}</section>
    ${ptoLine}
    <p class="label" style="margin:0.4rem 0 0">Your schedules</p>${rows}
    ${presets.length < MAX_PRESETS ? `<button class="btn2" data-act="addPreset">${icon('plus', 24)} Add a schedule</button>` : `<p class="small muted">That's ${MAX_PRESETS} schedules, the most Lifehack keeps.</p>`}
    <section class="card stack"><p class="label">Winter Fridays</p>
      <p>${s.winterFridays ? `On. Fridays use your earliest schedule${early ? ` (${esc(range12(early.start, early.end))})` : ''}.` : 'Off. Fridays use the week’s schedule.'} Lifehack asks when sunset gets early, and again in spring.</p>
      <button class="btn2" data-act="winter" data-v="${s.winterFridays ? 'spring' : 'yes'}">${s.winterFridays ? 'Turn off now' : 'Turn on now'}</button></section>
    <section class="card"><p class="label">Sunset almanac</p><p class="muted small" style="margin-top:0">Sunset at home, and your stop time (${esc(String(s.sunsetBuffer))} min before).</p>${alm}</section>
    <section class="card"><p class="label">Breaks and lunch</p><p class="muted small">The same for every schedule. Tap one, or drag it along the bar. The buttons move it too.</p>${dragbar}${blockRows}</section>
  </main>`;
}

function presetHtml() {
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  const opts = (sel) => '<option value="">Choose a time</option>' + timeChoices().map((t) => `<option value="${t}" ${t === sel ? 'selected' : ''}>${esc(t12(t))}</option>`).join('');
  return `<main class="screen">
    <label class="stack"><span class="label">Starts at</span><select class="input" data-act="presetTime" data-field="start">${opts(p.start)}</select></label>
    <label class="stack"><span class="label">Ends at</span><select class="input" data-act="presetTime" data-field="end">${opts(p.end)}</select></label>
    ${p.start && p.end && p.end <= p.start ? '<p class="bad">The end time needs to be after the start time.</p>' : ''}
    <section class="card stack"><p class="label">Which days?</p>
      <div class="days7">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<button class="chip" data-act="presetDay" data-d="${d}" aria-pressed="${workDays(p).includes(d)}" aria-label="${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d]}">${DAY_SHORT[d]}</button>`).join('')}</div>
      <div><strong>${esc(daysText(workDays(p)))}</strong></div>
      ${workDays(p).length ? '' : '<p class="bad">Pick at least one day.</p>'}</section>
    <button class="btn main" data-act="go" data-to="work">Done</button>
    ${st.work.presets.length > 1 ? '<button class="btn2" data-act="deletePreset">Delete this schedule</button>' : p.start || p.end ? '<button class="btn2" data-act="clearPreset">Clear this schedule</button>' : ''}
  </main>`;
}

// ---------- Work → Time off (Fix 25) ----------
// Her hours now, after her planned days, and by the Feast; her days off; how it builds up.
function timeoffHtml() {
  const p = st.pto, s = p.setup, t = today(), sm = ptoNow(), f = sm.feast;
  const groups = {};
  for (const u of p.used) (groups[u.groupId] ||= []).push(u);
  const list = Object.values(groups).map((l) => l.sort((a, b) => a.date.localeCompare(b.date))).sort((a, b) => b[0].date.localeCompare(a[0].date));
  // Planned: soonest first. Taken: folded away under one bar, most recent first.
  const upcoming = list.filter((l) => l[l.length - 1].date > t).reverse(), past = list.filter((l) => l[l.length - 1].date <= t);
  const groupRow = (l) => {
    const first = l[0].date, last = l[l.length - 1].date, taken = last <= t, hd = l[0].holyDayId && holyDayById(l[0].holyDayId);
    const what = `${hd ? esc(hd.name) + ' · ' : ''}${l.length} work day${l.length === 1 ? '' : 's'} · ${esc(hrs(ptoHours(l)))}${l.length === 1 && !l[0].full ? ' (some hours)' : ''}`;
    return `<div class="billrow"><div class="body"><div class="title">${taken ? '✓ ' : ''}${esc(first === last ? shortDay(first) : `${shortDay(first)} – ${shortDay(last).slice(4)}`)}</div><div class="muted">${what}</div><div><span class="pill ${taken ? 'paid' : 'due'}">${taken ? 'Taken' : 'Planned'}</span></div></div>
      ${!canEdit() ? '' : `<div class="stack" style="gap:0.4rem">${taken ? '' : `<button class="btn2" data-act="ptoChange" data-g="${esc(l[0].groupId)}">Change</button>`}<button class="btn2" data-act="ptoDelete" data-g="${esc(l[0].groupId)}">Delete</button></div>`}</div>`;
  };
  const words = { start: 'What you had', accrual: s.method === 'paycheck' ? 'Paycheck' : 'Built up', yearEnd: s.yearEnd === 'carry' ? 'Dec 31: more than you can carry over' : 'Dec 31: unused time off goes away', used: 'Time off' };
  const detail = st.ptoDetail && (st.ptoDetail !== 'feast' || f) ? `<section class="card"><p class="label">${st.ptoDetail === 'feast' ? 'Up to the Feast' : 'Up to today'}</p>
    ${ledger(s, { pay: st.settings.pay || null, used: p.used, to: st.ptoDetail === 'feast' ? addDays(f.firstDay, -1) : t }).map((r) => `<div class="kv"><span>${esc(shortDay(r.date))}<br><span class="muted small">${words[r.kind]}</span></span><span style="text-align:right"><strong>${r.kind === 'start' ? '' : r.hours > 0 ? '+' : '−'}${esc(hrs(Math.abs(r.hours)))}</strong><br><span class="muted small">${esc(hrs(r.balance))}</span></span></div>`).join('')}
    <button class="btn2" data-act="ptoDetail" data-k="">Close</button></section>` : '';
  const feast = f ? `<button class="foldrow" data-act="ptoDetail" data-k="feast" style="border-top:1px solid var(--line)"><span><strong>By the Feast (${esc(shortDay(f.firstDay))}): ${esc(hrs(f.before))}</strong>
      <div class="muted">${f.planned ? `Feast time off: ${f.workDays} work day${f.workDays === 1 ? '' : 's'} · ${esc(hrs(f.uses))}. Left after: ${esc(hrs(f.left))}.` : `The Feast has ${f.workDays} work day${f.workDays === 1 ? '' : 's'} (${esc(hrs(f.uses))}).`}</div>
      ${f.short ? `<div class="note" style="margin:0.4rem 0 0">${esc(hrs(f.short))} short.</div>` : ''}${f.estimated ? '<div class="muted small">Feast dates are estimated until COGWA publishes them.</div>' : ''}</span><span class="chev">${icon('chevron')}</span></button>` : '';
  const method = METHODS.find((m) => m.id === s.method)?.label || '';
  return `<main class="screen">
    <section class="card stack"><button class="foldrow" data-act="ptoDetail" data-k="now"><span><span class="label" style="display:block;margin:0">Time off</span><span class="big">${esc(hrs(sm.now))} now</span></span><span class="chev">${icon('chevron')}</span></button>
      ${sm.planned.length ? `<div class="kv"><span>After your planned days</span><strong>${esc(hrs(sm.afterPlanned))}</strong></div>` : ''}
      ${feast}
      ${sm.needsPay ? '<div class="note" style="margin:0">Set your pay schedule in Settings, so Lifehack knows your paydays.</div>' : ''}</section>
    ${detail}
    ${!canEdit() ? '' : `<button class="btn main" data-act="ptoStart">${icon('plus', 24)} Add time off</button>`}
    <section class="card"><p class="label">Planned</p>${upcoming.length ? upcoming.map(groupRow).join('') : '<p class="muted">None planned.</p>'}<p class="muted small">Nothing comes off your hours until the day arrives.</p></section>
    ${past.length ? `<section class="card"><button class="foldrow" data-act="takenToggle" aria-expanded="${!!st.takenOpen}"><span><span class="label" style="display:block;margin:0">Taken</span><strong>${past.length} time${past.length === 1 ? '' : 's'} · ${esc(hrs(ptoHours(past.flat())))}</strong></span><span class="chev ${st.takenOpen ? 'up' : ''}">${icon('chevron')}</span></button>${st.takenOpen ? past.map(groupRow).join('') : ''}</section>` : ''}
    <section class="card stack"><p class="label">How it builds up</p><div><strong>${esc(method)}${s.method === 'monthly' ? `, on ${s.monthDay === -1 ? 'the last day' : 'day ' + s.monthDay}` : ''}</strong> · ${esc(hrs(s.hoursEach))} each time</div>
      <div class="muted">A full day off is ${esc(hrs(s.fullDayHours))}. ${s.yearEnd === 'reset' ? 'Unused time off goes away Dec 31.' : `Unused time off carries over${s.carryMax != null ? `, up to ${esc(hrs(s.carryMax))}` : ''}.`}</div>
      <div class="muted">${p.holidays.length ? `${p.holidays.length} company holiday${p.holidays.length === 1 ? '' : 's'}` : 'No company holidays yet'}</div>
      ${!canEdit() ? '' : '<button class="btn2" data-act="ptoSetupOpen">Change</button>'}</section>
  </main>`;
}

function ptoSetupHtml() {
  const d = st.ptoDraft, t = d.text;
  const chip = (k, v, l) => `<button class="chip" data-act="ptoSet" data-k="${k}" data-v="${v}" aria-pressed="${String(d[k]) === String(v)}">${esc(l)}</button>`;
  const field = (k, label, hint = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-pf="${k}" inputmode="decimal" value="${esc(t[k] ?? '')}">${hint ? `<span class="muted small">${hint}</span>` : ''}</label>`;
  const days = [...Array.from({ length: 28 }, (_, i) => [i + 1, String(i + 1)]), [-1, 'The last day']];
  const p = st.pto;
  return `<main class="screen">
    <section class="card stack"><p class="label">How it builds up</p><div class="stack">${METHODS.map((m) => chip('method', m.id, m.label)).join('')}</div>
      ${d.method === 'monthly' ? `<label class="stack"><span>On day</span><select class="input" id="ptoDay">${days.map(([v, l]) => `<option value="${v}" ${d.monthDay === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      ${d.method === 'paycheck' ? `<p class="muted small" style="margin:0">${st.settings.pay ? `Uses your pay schedule (${esc(describePay(st.settings.pay).toLowerCase())}), so you never type paydays.` : 'Uses your pay schedule. Set it in Settings → Pay schedule first.'}</p>` : ''}</section>
    <section class="card stack">${field('each', 'Hours each time', 'For example 80 once a year, 6.67 a month, or 3.08 a paycheck.')}
      ${field('now', 'Hours I have now', 'From your pay stub or HR. Everything after today counts from this.')}
      ${field('full', 'A full day off is (hours)')}</section>
    <section class="card stack"><p class="label">At the end of the year (Dec 31)</p><div class="stack">${chip('yearEnd', 'reset', 'Unused time off goes away')}${chip('yearEnd', 'carry', 'Unused time off carries over')}</div>
      ${d.yearEnd === 'carry' ? field('max', 'Most it can carry over (hours)', 'Leave it empty if there’s no limit.') : ''}</section>
    <section class="card stack"><p class="label">Company holidays</p><p class="muted small" style="margin:0">Days off that never use time off, from your employer's holiday calendar.</p>
      ${p.holidays.map((h) => `<div class="kv"><span>${esc(h.name)}<br><span class="muted small">${esc(shortDay(h.date))}</span></span><button class="btn2" data-act="holRemove" data-id="${esc(h.id)}">Remove</button></div>`).join('')}
      <input class="input" data-hf="name" placeholder="Name, like Labor Day" value="${esc(st.holDraft?.name || '')}" aria-label="Holiday name">
      <input class="input" data-hf="date" type="date" value="${esc(st.holDraft?.date || '')}" aria-label="Holiday date"><button class="btn2" data-act="holAdd">${icon('plus', 22)} Add a holiday</button></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="ptoSave">Save</button>
  </main>`;
}

function ptoAddHtml() {
  const a = st.ptoAdd, s = st.pto.setup, t = today();
  let body = '';
  if (a.step === 'kind') {
    body = `<h2>What is it for?</h2><button class="btn main" data-act="ptoKind" data-k="holy">For a holy day</button><button class="btn2" data-act="ptoKind" data-k="other">Other time off</button>`;
  } else if (a.step === 'holy') {
    const f = comingFeast(t);
    const others = holyDaysBetween(t, addDays(t, 400)).filter((h) => !['tabernacles', 'lgd'].includes(h.key));
    const btn = (h, label, sub, main) => `<button class="${main ? 'btn main' : 'btn2'}" data-act="ptoHoly" data-id="${h}" style="flex-direction:column">${esc(label)}<span class="small" style="font-weight:400">${esc(sub)}</span></button>`;
    body = `<h2>Which holy day?</h2>${f ? btn(f.id, 'Feast of Tabernacles and the Last Great Day', `${shortDay(f.start)} – ${shortDay(f.end).slice(4)}`, true) : ''}${others.map((h) => btn(h.id, h.name, shortDay(h.date))).join('')}`;
  } else if (a.step === 'other') {
    body = `<h2>Which days?</h2><label class="stack"><span class="label">First day</span><input class="input" type="date" data-af="first" value="${esc(a.first || '')}"></label>
      <label class="stack"><span class="label">Last day</span><input class="input" type="date" data-af="last" value="${esc(a.last || '')}"><span class="muted small">Leave it empty for one day.</span></label><button class="btn main" data-act="ptoRange">Next</button>`;
  } else {
    const one = a.days.length === 1, tot = planTotal(a.days, s.fullDayHours, one && a.some ? a.someHours : null);
    const ends = a.holyId?.endsWith('-tabernacles') ? `<div class="row"><button class="btn2" data-act="ptoEnd" data-k="before" data-d="1">+ Day before</button><button class="btn2" data-act="ptoEnd" data-k="before" data-d="-1">− First day</button></div>
      <div class="row"><button class="btn2" data-act="ptoEnd" data-k="after" data-d="1">+ Day after</button><button class="btn2" data-act="ptoEnd" data-k="after" data-d="-1">− Last day</button></div>` : '';
    const some = one ? `<div class="row" role="group" aria-label="How much">${[['full', 'Full day'], ['some', 'Some hours']].map(([k, l]) => `<button class="chip" data-act="ptoSome" data-k="${k}" aria-pressed="${(k === 'some') === !!a.some}">${l}</button>`).join('')}</div>
      ${a.some ? `<div class="row" style="align-items:center"><button class="btn2" data-act="ptoHalf" data-d="-50" aria-label="Half an hour less">−</button><strong class="big">${esc(hrs(a.someHours))}</strong><button class="btn2" data-act="ptoHalf" data-d="50" aria-label="Half an hour more">+</button></div>` : ''}` : '';
    const twice = a.days.filter((d) => d.work && ptoOn(d.date).some((u) => u.groupId !== a.groupId));
    const hd = a.holyId && holyDayById(a.holyId);
    body = `<h2>Which days use time off?</h2>${hd ? `<p class="muted" style="margin:0">${esc(hd.key === 'tabernacles' ? 'Feast of Tabernacles and the Last Great Day' : hd.name)}</p>` : ''}${ends}${some}
      <section class="card">${a.days.map((d, i) => { const hol = holidayOn(d.date); return `<div class="kv"><span>${esc(shortDay(d.date))}${hol ? `<br><span class="muted small">${esc(hol.name)}</span>` : ''}</span><span class="row" style="flex-wrap:nowrap" role="group" aria-label="Work day on ${esc(longDate(d.date))}?"><button class="chip" data-act="ptoFlip" data-i="${i}" data-v="1" aria-pressed="${d.work}">Yes</button><button class="chip" data-act="ptoFlip" data-i="${i}" data-v="0" aria-pressed="${!d.work}">No</button></span></div>`; }).join('')}
      <p class="muted small">Work day? Filled in from your schedule. Days you're off and company holidays start as No.</p></section>
      <div class="big">${esc(tot.text)}</div>${twice.length ? `<div class="note">You already have time off on ${esc(twice.map((d) => shortDay(d.date)).join(', '))}.</div>` : ''}
      <button class="btn main" data-act="ptoAddSave">Save</button>`;
  }
  return `<main class="screen">${body}<button class="btn2" data-act="ptoBack">${a.step === 'kind' || (a.direct && a.step === 'days') ? 'Cancel' : 'Back'}</button></main>`;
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
    <button class="icard" data-act="go" data-to="contacts">${icon('phone', 28)}<div class="body"><div class="title">Contacts</div><div class="muted">Doctors, pharmacy and people, with Call, Text and Directions</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="go" data-to="work">${icon('briefcase', 28)}<div class="body"><div class="title">Work</div><div class="muted">Your schedules and days, breaks and winter Fridays</div></div><span class="chev">${icon('chevron')}</span></button>
    ${row('money', 'Money', 'Bills, paid or due, and what’s due before payday')}
    ${row('tithe', 'Tithes', 'First and second tithe, holy days and the Feast')}
    ${row('gift', 'Birthdays', 'Who’s next, with reminders')}
    ${row('book', 'Bible study', 'Chapters and books studied')}
  </main>`;
}

const shortDay = shortDate; // 'Sat 11/28/2026'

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

// Her time zone: Today's date, sunset, reminders and times all use it. It starts as the phone's.
function tzHtml() {
  const cur = st.settings.home.timeZone, phone = phoneTimeZone();
  const zones = US_ZONES.some(([z]) => z === phone) ? US_ZONES : [[phone, zoneName(phone)], ...US_ZONES];
  const now = (tz) => new Date().toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  return `<main class="screen">
    <p>${st.firstRun ? 'Last thing: which time zone do you live in? ' : ''}Lifehack uses it for today's date, sunset, and when reminders arrive.</p>
    <div class="stack">${zones.map(([z, label]) => `<button class="chip" data-act="setTz" data-tz="${esc(z)}" aria-pressed="${z === cur}" style="display:flex;justify-content:space-between;align-items:center;text-align:left"><span>${esc(label)}${z === phone ? ' <span class="muted small">(this phone)</span>' : ''}</span><span>${esc(now(z))}</span></button>`).join('')}</div>
    ${st.firstRun ? `<button class="btn main" data-act="setTz" data-tz="${esc(cur)}">Keep ${esc(zoneName(cur))}</button>` : ''}
  </main>`;
}

function settingsHtml() {
  const s = st.settings, h = s.home;
  const buffers = [10, 15, 20, 30, 45].map((m) => `<button class="chip" data-act="buffer" data-m="${m}" aria-pressed="${s.sunsetBuffer === m}">${m} min</button>`).join('');
  return `<main class="screen">
    <button class="icard" data-act="go" data-to="pay">${icon('money', 28)}<div class="body"><div class="title">Pay schedule</div><div class="muted">${s.pay ? esc(describePay(s.pay)) + ' · next ' + esc(longDate(nextPayday(s.pay, today()))) : 'Not set yet'}</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="go" data-to="tz">${icon('sunset', 28)}<div class="body"><div class="title">Time zone</div><div class="muted">${esc(zoneName(h.timeZone))}${h.timeZone !== phoneTimeZone() ? ` · this phone is set to ${esc(zoneName(phoneTimeZone()))}` : ''}</div></div><span class="chev">${icon('chevron')}</span></button>
    ${st.helper ? `<label class="stack card"><span class="label">Your first name, on this helper phone</span><input id="helpername" class="input" value="${esc(st.helperName)}" autocomplete="given-name"><span class="small muted">Her Activity list says who made each change, like "by ${esc(st.helperName || 'Jen')}".</span></label>`
      : `<label class="stack card"><span class="label">Your first name</span><input id="myname" class="input" value="${esc(s.name || '')}" autocomplete="given-name" placeholder="For Happy Sabbath on Saturdays"></label>`}
    <section class="card stack"><p class="label">Home, for sunset</p>
      <div>Zip ${esc(h.zip || '')} · ${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}</div>
      <button class="btn2" data-act="locate">Use where I am now</button>
      <p class="small muted">Lifehack asks for your location only when you tap this, and never tracks you.</p></section>
    <section class="card stack"><p class="label">Stop work before sunset by</p><div class="row">${buffers}</div></section>
    <section class="card stack"><p class="label">Syncing</p>
      <div>${st.synced ? (st.syncError ? `<span class="bad">Not syncing: ${esc(st.syncError)}</span>` : 'Syncing') : 'Not syncing yet. Everything is saved on this phone.'}</div>
      ${st.helper ? '<div class="muted">This is a helper phone. It opens looking only; tap <strong>Make changes</strong> at the top to change something for her.</div>' : ''}
      <button class="btn2" data-act="devices">Phones and tablets</button></section>
    ${st.helper ? `<button class="icard" data-act="herPhones">${icon('phone', 28)}<div class="body"><div class="title">Her phones</div><div class="muted">Last sync, app version, reminders and problems</div></div><span class="chev">${icon('chevron')}</span></button>` : ''}
    <button class="icard" data-act="activity">${icon('list', 28)}<div class="body"><div class="title">Activity</div><div class="muted">${st.helper ? 'Changes this phone made for her' : 'Every change made from a helper’s phone'}</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="reminders">${icon('bell', 28)}<div class="body"><div class="title">${st.helper ? 'Alerts' : 'Reminders'}</div><div class="muted">${st.remindersOn ? 'On for this phone' : 'Off for this phone'}</div></div><span class="chev">${icon('chevron')}</span></button>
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
  if (st.undo && store.isUnlocked()) root.insertAdjacentHTML('beforeend', `<div class="undo" role="status"><span>${esc(st.undo.text)}</span><button data-act="undo">Undo</button></div>`);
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
      if (b.dataset.to === 'add') st.addDate = null;
      if (b.dataset.to === 'contacts') st.contactSearch = '';
      if (b.dataset.htab) st.htab = b.dataset.htab;
      if (['reading', 'healthSetup', 'medEdit'].includes(st.screen)) { st.mdraft = null; st.gdraft = null; st.pad = ''; }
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
    if (act === 'reminders') { st.remindBack = st.screen === 'herPhones' ? 'herPhones' : 'settings'; return openReminders(); }
    if (act === 'setTz') {
      const tz = b.dataset.tz;
      st.settings.home = { ...st.settings.home, timeZone: tz };
      st.homeTz = tz;
      await store.saveSettings(st.settings);
      await store.setMeta('homeTz', tz);
      remindersChanged(); // reminder times move with the zone
      toast(`Time zone: ${zoneName(tz)}.`);
      if (st.firstRun) { st.firstRun = false; return set({ screen: 'today' }); }
      return render();
    }
    if (act === 'remindOn') { try { return await busy(turnOnReminders); } catch (err) { return set({ msg: err.code ? serverError(err) : "Couldn't turn on reminders: " + err.message }); } }
    if (act === 'remindOff') { try { return await busy(turnOffReminders); } catch (err) { return set({ msg: serverError(err) }); } }
    if (act === 'remindTest') {
      try {
        const r = await busy(async () => account.api('/api/push/test', { method: 'POST', token: await store.getMeta('token') }));
        return set(r.ok ? { msg: 'Sent. It should show in a few seconds.', msgOk: true } : { msg: "The test didn't go through. Tap Turn off, then Turn on again.", msgOk: false });
      } catch (err) { return set({ msg: err.code === 'not_subscribed' ? `This phone isn't signed up for ${st.helper ? 'alerts' : 'reminders'}. Tap Turn off, then Turn on again.` : serverError(err) }); }
    }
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
    if (act === 'help') return askForHelp();
    if (act === 'editingOn') { st.editing = true; return render(); }
    if (act === 'editingOff') { st.editing = false; syncNow(); toast('Done. Your changes are on her phone once it syncs.'); return render(); }
    if (act === 'activity') return openActivity();
    if (act === 'noop') return;
    if (!canEdit() && ['pickWeek', 'editPreset', 'clearPreset', 'addPreset', 'presetDay', 'deletePreset', 'blockMove', 'blockLen', 'winter', 'buffer', 'locate', 'setTz', 'paySave'].includes(act)) return toast(VIEW_ONLY);
    if (act === 'pickWeek') { await chooseWeek(b.dataset.id); return render(); }
    if (await workAction(act, b)) return;
    if (act === 'editPreset') return set({ screen: 'preset', editPreset: b.dataset.id });
    if (act === 'clearPreset') return clearPreset(st.editPreset);
    if (act === 'addPreset') return addPreset();
    if (act === 'presetDay') {
      const p = st.work.presets.find((x) => x.id === st.editPreset), d = Number(b.dataset.d);
      const days = new Set(workDays(p));
      if (days.has(d)) days.delete(d); else days.add(d);
      p.days = [...days].sort();
      await saveWork(); return render();
    }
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
      st.payDraft = null;
      if (st.firstRun) return set({ screen: 'tz' }); // then her time zone
      return set({ screen: 'settings' });
    }
    if (act === 'comingToggle') { st.comingOpen = !st.comingOpen; return render(); }
    if (act === 'soon') return toast(`${b.dataset.what} comes in a later update.`);
    if (act === 'herPhones') { if (st.screen !== 'herPhones') st.herBack = st.screen === 'today' ? 'today' : 'settings'; set({ screen: 'herPhones' }); return loadHerPhones(); }
    if (await calendarAction(act, b)) return;
    if (await contactAction(act, b)) return;
    if (await healthAction(act, b)) return;
  } catch (err) {
    console.error(err);
    if (err.name === 'NotAllowedError') return toast('Fingerprint was cancelled. You can use your PIN.');
    logProblem(err.message);
    toast('Something went wrong: ' + err.message);
  }
});

// ---------- Work: a day changed by hand, breaks on the bar, time off ----------
// The "which days use time off" step, filled in from her schedule and company holidays.
function ptoDaysStep(a) {
  const days = guessDays(a.first, a.last, ptoWorkday);
  if (a.keep) for (const d of days) d.work = a.keep.has(d.date);
  return { ...a, keep: null, step: 'days', days, someHours: a.someHours || 200 };
}
const freshDraft = (s) => ({ ...(s || DEFAULT_SETUP), text: s ? { each: String(s.hoursEach / 100), now: String((ptoNow().now + ptoHours(ptoOn(today()))) / 100), full: String(s.fullDayHours / 100), max: s.carryMax == null ? '' : String(s.carryMax / 100) } : { each: '', now: '', full: '8', max: '' } });

const WORK_EDITS = ['changeDay', 'dayTo', 'ptoSetupOpen', 'ptoSave', 'holAdd', 'holRemove', 'ptoStart', 'ptoAddSave', 'ptoChange', 'ptoDelete'];
async function workAction(act, b) {
  if (act === 'viewOnly' || (!canEdit() && WORK_EDITS.includes(act))) { toast(VIEW_ONLY); return true; }
  const d = b.dataset, t = today();
  switch (act) {
    case 'changeDay':
      st.changeDay = d.d || null; render();
      if (st.changeDay) document.getElementById('changeday')?.scrollIntoView({ block: 'start' });
      return true;
    case 'dayTo': {
      const iso = st.changeDay, before = st.overrides[iso] || '';
      await changeDay(iso, d.id || ''); st.changeDay = null;
      offerUndo(d.id ? `${shortDay(iso)} changed.` : `${shortDay(iso)} uses the week’s schedule again.`, () => changeDay(iso, before));
      render(); return true;
    }
    case 'ptoSetupOpen': st.ptoDraft = freshDraft(st.pto.setup); st.holDraft = null; set({ screen: 'ptoSetup', msg: '' }); return true;
    case 'ptoSet': st.ptoDraft[d.k] = d.v; render(); return true;
    case 'ptoSave': {
      const dr = st.ptoDraft, tx = dr.text;
      const each = parseHours(tx.each), now = parseHours(tx.now), full = parseHours(tx.full), max = tx.max ? parseHours(tx.max) : null;
      if (each == null || now == null || !full || (tx.max && max == null)) return set({ msg: 'Type each number of hours as a number, like 6.67.' }), true;
      const setup = { method: dr.method, hoursEach: each, monthDay: dr.monthDay ?? 1, startHours: now, startDate: t, fullDayHours: full, yearEnd: dr.yearEnd, carryMax: dr.yearEnd === 'carry' ? max : null };
      await store.put('pto', setup, { id: PTO_ID });
      st.pto.setup = setup; st.ptoDraft = null;
      toast('Saved. Your hours count from today.');
      set({ screen: 'timeoff', msg: '' }); return true;
    }
    case 'holAdd': {
      const h = st.holDraft || {}, name = (h.name || '').trim().slice(0, 60);
      if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(h.date || '')) return toast('Type the holiday’s name and pick its day.'), true;
      const id = await store.put('company_holidays', { name, date: h.date }, { date: h.date });
      st.pto.holidays = [...st.pto.holidays, { id, name, date: h.date }].sort((x, y) => x.date.localeCompare(y.date));
      st.holDraft = null; render(); return true;
    }
    case 'holRemove': {
      const h = st.pto.holidays.find((x) => x.id === d.id);
      await store.remove(h.id); st.pto.holidays = st.pto.holidays.filter((x) => x.id !== h.id);
      offerUndo(`Removed ${h.name}.`, async () => { await store.put('company_holidays', { name: h.name, date: h.date }, { id: h.id, date: h.date }); await loadPto(); });
      render(); return true;
    }
    case 'ptoDetail': st.ptoDetail = d.k || null; render(); return true;
    case 'takenToggle': st.takenOpen = !st.takenOpen; render(); return true;
    case 'ptoStart': {
      if (!st.pto.setup) { toast('First, set up how your time off builds up.'); st.ptoDraft = freshDraft(null); set({ screen: 'ptoSetup', msg: '' }); return true; }
      const back = st.screen === 'work' ? 'work' : 'timeoff';
      st.changeDay = null; st.ptoDetail = null;
      st.ptoAdd = d.d ? ptoDaysStep({ first: d.d, last: d.d, back, direct: true }) : { step: 'kind', back };
      set({ screen: 'ptoAdd' }); return true;
    }
    case 'ptoKind': st.ptoAdd = { step: d.k, back: st.ptoAdd.back }; render(); return true;
    case 'ptoBack': {
      const a = st.ptoAdd;
      if (a.step === 'kind' || (a.direct && a.step === 'days')) { st.ptoAdd = null; set({ screen: a.back }); return true; }
      st.ptoAdd = { step: a.step === 'days' ? (a.holyId ? 'holy' : 'other') : 'kind', back: a.back, first: a.holyId ? '' : a.first, last: a.holyId ? '' : a.last };
      render(); return true;
    }
    case 'ptoHoly': {
      const h = holyDayById(d.id), f = comingFeast(t);
      const r = h.key === 'tabernacles' ? { first: f.start, last: f.end } : { first: h.date, last: h.date };
      st.ptoAdd = ptoDaysStep({ ...r, holyId: h.id, before: 0, after: 0, back: st.ptoAdd.back }); render(); return true;
    }
    case 'ptoEnd': {
      const a = st.ptoAdd, f = comingFeast(t), next = { before: a.before, after: a.after };
      next[d.k] += Number(d.d);
      const r = feastRange(f, next);
      if (r.first > r.last) return true;
      const keep = new Map(a.days.map((x) => [x.date, x.work]));
      const step = ptoDaysStep({ ...a, ...next, ...r });
      for (const x of step.days) if (keep.has(x.date)) x.work = keep.get(x.date); // her own Yes/No stays
      st.ptoAdd = step; render(); return true;
    }
    case 'ptoRange': {
      const a = st.ptoAdd, first = a.first, last = a.last || a.first;
      if (!first) return toast('Pick the first day.'), true;
      if (last < first) return toast('The last day needs to be on or after the first day.'), true;
      if (addDays(first, 62) < last) return toast('That’s more than two months. Add it in parts.'), true;
      st.ptoAdd = ptoDaysStep({ ...a, first, last }); render(); return true;
    }
    case 'ptoFlip': st.ptoAdd.days[Number(d.i)].work = d.v === '1'; render(); return true;
    case 'ptoSome': st.ptoAdd.some = d.k === 'some'; render(); return true;
    case 'ptoHalf': { const a = st.ptoAdd; a.someHours = Math.min(st.pto.setup.fullDayHours, Math.max(50, a.someHours + Number(d.d))); render(); return true; }
    case 'ptoAddSave': {
      const a = st.ptoAdd, s0 = st.pto.setup, one = a.days.length === 1, some = one && a.some;
      const work = a.days.filter((x) => x.work);
      if (!work.length && !a.groupId) return toast('No work days picked, so there’s nothing to save.'), true;
      const twice = work.filter((x) => ptoOn(x.date).some((u) => u.groupId !== a.groupId));
      if (twice.length && !confirm(`You already have time off on ${twice.map((x) => shortDay(x.date)).join(', ')}. Add this too?`)) return true;
      const groupId = a.groupId || store.newRecordId();
      const old = st.pto.used.filter((u) => u.groupId === groupId);
      for (const u of old) await store.remove(u.id);
      const added = [];
      for (const x of work) {
        const data = { date: x.date, hours: some ? a.someHours : s0.fullDayHours, full: !some, groupId, holyDayId: a.holyId || null, note: '' };
        added.push({ ...data, id: await store.put('pto_used', data, { date: x.date }) });
      }
      st.pto.used = [...st.pto.used.filter((u) => u.groupId !== groupId), ...added];
      const tot = planTotal(a.days, s0.fullDayHours, some ? a.someHours : null);
      offerUndo(old.length ? `Changed: ${tot.text}.` : `Saved ${tot.text}.`, async () => {
        for (const u of added) await store.remove(u.id);
        for (const u of old) { const { id, ...data } = u; await store.put('pto_used', data, { id, date: u.date }); }
        await loadPto();
      });
      st.ptoAdd = null; set({ screen: a.back === 'work' ? 'work' : 'timeoff' }); return true;
    }
    case 'ptoChange': {
      const l = st.pto.used.filter((u) => u.groupId === d.g).sort((x, y) => x.date.localeCompare(y.date));
      const first = l[0].date, last = l[l.length - 1].date, hd = l[0].holyDayId && holyDayById(l[0].holyDayId);
      const f = hd?.key === 'tabernacles' ? comingFeast(first) : null;
      const ends = f ? { before: daysBetween(first, f.start), after: daysBetween(f.end, last) } : {};
      st.ptoAdd = ptoDaysStep({ first, last, holyId: l[0].holyDayId || null, groupId: d.g, keep: new Set(l.map((u) => u.date)), some: l.length === 1 && !l[0].full, someHours: l[0].hours, back: 'timeoff', direct: true, ...ends });
      set({ screen: 'ptoAdd' }); return true;
    }
    case 'ptoDelete': {
      const l = st.pto.used.filter((u) => u.groupId === d.g);
      for (const u of l) await store.remove(u.id);
      st.pto.used = st.pto.used.filter((u) => u.groupId !== d.g);
      offerUndo(`Deleted ${l.length} day${l.length === 1 ? '' : 's'} of time off.`, async () => {
        for (const u of l) { const { id, ...data } = u; await store.put('pto_used', data, { id, date: u.date }); }
        await loadPto();
      });
      render(); return true;
    }
  }
  return false;
}

// Breaks and lunch on the Work bar: tap one to pick it, or drag it (5-minute steps).
let drag = null;
root.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-drag]'); if (!b || !canEdit()) return;
  const bar = b.parentElement, i = Number(b.dataset.drag);
  drag = { b, i, x: e.clientX, w: bar.getBoundingClientRect().width, span: Number(bar.dataset.span), after: st.work.blocks[i].after, moved: false, now: null };
  b.setPointerCapture?.(e.pointerId);
});
root.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 6) drag.moved = true;
  if (!drag.moved) return;
  const blk = st.work.blocks[drag.i];
  drag.now = Math.max(0, Math.min(drag.span - blk.len, Math.round((drag.after + (dx / drag.w) * drag.span) / 5) * 5));
  drag.b.style.left = `${((drag.now + blk.len / 2) / drag.span) * 100}%`;
});
const dragEnd = async () => {
  if (!drag) return;
  const d0 = drag; drag = null;
  st.blockSel = d0.i;
  if (d0.moved && d0.now != null && d0.now !== d0.after) { st.work.blocks[d0.i].after = d0.now; await saveWork(); }
  render();
};
root.addEventListener('pointerup', dragEnd);
root.addEventListener('pointercancel', dragEnd);

// Typed text is kept as she types, so a message or re-render doesn't erase it.
root.addEventListener('input', (e) => {
  if (e.target.id === 'rk') st.rkText = e.target.value;
  if (e.target.id === 'code') st.codeText = e.target.value;
  if (e.target.id === 'title' && st.draft) st.draft.title = e.target.value;
  if (e.target.id === 'notes' && st.draft) st.draft.notes = e.target.value;
  if (e.target.dataset.cf && st.cdraft && e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox') setDraftField(e.target.dataset.cf, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  if (e.target.dataset.pf && st.ptoDraft) st.ptoDraft.text[e.target.dataset.pf] = e.target.value;
  if (e.target.dataset.hf) (st.holDraft ||= {})[e.target.dataset.hf] = e.target.value;
  if (e.target.dataset.af && st.ptoAdd) st.ptoAdd[e.target.dataset.af] = e.target.value;
  if (e.target.dataset.mf && st.mdraft && e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox') {
    st.mdraft[e.target.dataset.mf] = e.target.value;
    if (e.target.dataset.mf === 'how' && e.target.value.trim()) st.mdraft.how = e.target.value;
  }
  if (e.target.dataset.gf && st.gdraft) st.gdraft[e.target.dataset.gf] = e.target.value;
  if (e.target.id === 'csearch') { st.contactSearch = e.target.value; const list = document.getElementById('clist'); if (list) list.innerHTML = contactListHtml(); }
});

// Time pickers (selects) report through 'change'.
root.addEventListener('change', async (e) => {
  const id = e.target.id;
  if (st.draft && (id === 'evdate' || id === 'evtime' || id === 'evremind')) {
    if (id === 'evdate') st.draft.date = e.target.value;
    if (id === 'evtime') st.draft.time = e.target.value;
    if (id === 'evremind') st.draft.remind = e.target.value === '' ? null : Number(e.target.value);
    return render();
  }
  if (id === 'ptoDay' && st.ptoDraft) { st.ptoDraft.monthDay = Number(e.target.value); return; }
  if (id === 'myname' && st.settings && !st.helper) { st.settings.name = e.target.value.trim().slice(0, 40); await store.saveSettings(st.settings); return toast('Saved.'); }
  if (st.draft && id === 'evcontact') { pickContact(e.target.value); return render(); }
  if (id === 'helpername' && st.helper) { st.helperName = e.target.value.trim().slice(0, 30) || 'Jen'; await store.setMeta('helperName', st.helperName); return toast('Saved.'); }
  if (e.target.dataset.mf && st.mdraft && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.type === 'date')) {
    st.mdraft[e.target.dataset.mf] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    return render();
  }
  if (e.target.dataset.cf && st.cdraft && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox')) {
    if (e.target.dataset.cf === 'specialtyPick') { st.cdraft.ownSpecialty = e.target.value === 'Other'; st.cdraft.specialty = e.target.value === 'Other' ? '' : e.target.value; }
    else setDraftField(e.target.dataset.cf, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
    return render();
  }
  if (st.moveDraft && (id === 'movedate' || id === 'movetime')) {
    st.moveDraft[id === 'movedate' ? 'date' : 'time'] = e.target.value;
    return render();
  }
  const pd = e.target.closest('[data-act="payDay"]');
  if (pd) { const v = Number(pd.value); if (pd.dataset.i === 'm') st.payDraft.day = v; else st.payDraft.days[Number(pd.dataset.i)] = v; return render(); }
  const el = e.target.closest('[data-act="presetTime"]');
  if (!el) return;
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  p[el.dataset.field] = el.value;
  await saveWork(); render();
});

// ---------- calendar (Phase 1): Today, the month, adding, done, moved, cancelled ----------
const KIND_ICON = { appointment: 'heart', event: 'calendar', item: 'list' };
const kindOf = (id) => KINDS.find((k) => k.id === id) || KINDS[1];
async function loadEvents() { st.events = await store.all('events'); }
const evById = (id) => st.events.find((r) => r.id === id);

async function putEvent(id, data) {
  const newId = await store.put('events', data, id ? { id, date: data.date } : { date: data.date });
  const i = st.events.findIndex((r) => r.id === newId);
  if (i >= 0) st.events[i] = { ...st.events[i], data }; else st.events.push({ id: newId, table: 'events', date: data.date, data });
  return newId;
}
async function deleteEvent(id) {
  await store.remove(id);
  st.events = st.events.filter((r) => r.id !== id);
}

// A short "Undo" bar after done, cancelled, moved and deleted, instead of "Are you sure?"
function offerUndo(text, fn) {
  clearTimeout(st.undoT);
  st.undo = { text, fn };
  st.undoT = setTimeout(() => { st.undo = null; render(); }, 7000);
  render();
}

function dayLabel(iso) {
  const t = today();
  if (iso === t) return 'Today';
  if (iso === addDays(t, 1)) return 'Tomorrow';
  if (iso === addDays(t, -1)) return 'Yesterday';
  return shortDay(iso);
}
// The same, inside a sentence: "today", "tomorrow", or "Wed, Dec 9".
const dayInText = (iso) => { const l = dayLabel(iso); return /^(Today|Tomorrow|Yesterday)$/.test(l) ? l.toLowerCase() : l; };
const whenText = (o) => (o.time ? t12(o.time) : 'All day');

function evRow(o, showDay = false) {
  const pill = o.status === 'done' ? '<span class="pill paid">Done</span>' : o.status === 'cancelled' ? '<span class="pill due">Cancelled</span>' : '';
  return `<button class="evrow ${o.status}" data-act="openOcc" data-id="${esc(o.id)}" data-d="${o.date}">
    <span class="when">${showDay ? esc(dayLabel(o.date)) + '<br>' : ''}${esc(whenText(o))}</span>
    <span class="what">${esc(o.title)}${o.repeats ? '<div class="muted small" style="font-weight:400">Repeats</div>' : ''}</span>${pill}<span class="chev">${icon('chevron')}</span></button>`;
}

// Today: past appointments she hasn't answered (Fix 9), then the next 7 days.
function askHtml(iso) {
  const qs = toAsk(st.events, iso).slice(0, 3);
  const cards = qs.map((o) => `<section class="card note stack" style="margin-top:0">
      <div><strong>Did this appointment happen?</strong><div>${esc(o.title)}</div><div class="small">${esc(shortDay(o.date))}${o.time ? ' · ' + esc(t12(o.time)) : ''}</div></div>
      <div class="acts"><button class="btn" data-act="occDone" data-id="${esc(o.id)}" data-d="${o.date}">Yes</button><button class="btn2" data-act="askMoved" data-id="${esc(o.id)}" data-d="${o.date}">Moved it</button><button class="btn2" data-act="occCancel" data-id="${esc(o.id)}" data-d="${o.date}">Cancelled</button></div></section>`).join('');
  const n = st.offerNext;
  const next = n ? `<section class="card stack"><div><strong>Put the next ${esc(n.title)} on your calendar?</strong></div>
      <div class="row"><button class="btn" data-act="offerNextYes">Pick a day</button><button class="btn2" data-act="offerNextNo">No, thanks</button></div></section>` : '';
  return cards + next;
}

// Coming up: one collapsed row with the count; tap it to see the next 7 days.
function comingUpHtml(iso) {
  const all = expand(st.events, iso, addDays(iso, 6)).filter((o) => o.status !== 'cancelled');
  const list = all.slice(0, 8), open = !!st.comingOpen;
  const count = all.length ? `${all.length} item${all.length === 1 ? '' : 's'} over the next seven days` : 'Nothing over the next seven days';
  return `<section class="card"><button class="foldrow" data-act="comingToggle" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">Coming up</span><strong>${count}</strong></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? `<div style="margin-top:0.4rem">${list.map((o) => evRow(o, true)).join('')}${all.length > list.length ? `<p class="muted small">And ${all.length - list.length} more on the calendar.</p>` : ''}</div>
    <div class="row" style="margin-top:0.6rem"><button class="btn2" data-act="go" data-to="calendar">See the month</button>${!canEdit() ? '' : `<button class="btn2" data-act="addOn" data-d="${iso}">Add</button>`}</div>` : ''}</section>`;
}

const monthTitle = (m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

// Month or week, her choice; the week runs Sunday to Saturday like the month grid.
function viewToggle() {
  const v = st.calView || 'month';
  return `<div class="row seg" role="group" aria-label="Show">${[['month', 'Month'], ['week', 'Week']].map(([id, l]) => `<button class="chip" data-act="calView" data-v="${id}" aria-pressed="${v === id}">${l}</button>`).join('')}</div>`;
}

function weekHtml() {
  const t = today(), sel = st.calDay || t, days = weekOf(sel);
  const items = expand(st.events, days[0], days[6]);
  const presets = readyPresets(), s = st.settings;
  const rows = days.map((iso) => {
    const list = items.filter((o) => o.date === iso);
    const shift = weekFor(iso) || st.overrides[iso] ? shiftOn(iso) : null;
    const off = ptoOn(iso), hol = holidayOn(iso);
    const workLine = hol ? `${hol.name} · Company holiday` : off.some((u) => u.full) ? `Time off · ${hrs(ptoHours(off))}` : shift ? `Work ${range12(shift.start, shift.end)}${off.length ? ` · ${hrs(ptoHours(off))} off` : ''}` : '';
    return `<section class="card weekday ${iso === t ? 'today' : ''}" aria-label="${esc(longDate(iso))}">
      <div class="wkhead"><div><strong>${esc(dayLabel(iso) === shortDay(iso) ? shortDay(iso) : dayLabel(iso) + ' · ' + shortDay(iso))}</strong>
        ${workLine ? `<div class="muted small">${esc(workLine)}</div>` : ''}</div>
        ${!canEdit() ? '' : `<button class="btn2 wkadd" data-act="calDayAdd" data-d="${iso}" aria-label="Add on ${esc(longDate(iso))}">${icon('plus', 22)}</button>`}</div>
      ${list.length ? list.map((o) => evRow(o)).join('') : '<p class="muted small" style="margin:0.3rem 0 0">Nothing</p>'}</section>`;
  }).join('');
  return `<main class="screen">${viewToggle()}
    <section class="card stack"><div class="monthnav"><button class="btn2" data-act="calWeek" data-n="-1" aria-label="Previous week">${icon('back')}</button><h2>${esc(mdyShort(days[0]))} – ${esc(mdyShort(days[6]))}</h2><button class="btn2" data-act="calWeek" data-n="1" aria-label="Next week">${icon('chevron')}</button></div>
      ${days.includes(t) ? '' : '<button class="btn2" data-act="calToday">Back to this week</button>'}</section>
    ${rows}</main>`;
}
// '11/29' in a heading; the year is in each day below.
const mdyShort = (iso) => shortDay(iso).slice(4, 9);

function calendarHtml() {
  if (st.calView === 'week') return weekHtml();
  const t = today(), m = st.calMonth || t.slice(0, 7), sel = st.calDay || t;
  const y = +m.slice(0, 4), mo = +m.slice(5), dim = daysInMonth(y, mo);
  const first = `${m}-01`, last = `${m}-${String(dim).padStart(2, '0')}`;
  const count = {};
  for (const o of expand(st.events, first, last)) if (o.status !== 'cancelled') count[o.date] = (count[o.date] || 0) + 1;
  const DOW = [['S', 'Sunday'], ['M', 'Monday'], ['T', 'Tuesday'], ['W', 'Wednesday'], ['T', 'Thursday'], ['F', 'Friday'], ['S', 'Saturday']];
  let cells = DOW.map(([a, l]) => `<div class="dow" aria-label="${l}">${a}</div>`).join('');
  cells += '<span class="blank"></span>'.repeat(weekday(first));
  for (let d = 1; d <= dim; d++) {
    const iso = `${m}-${String(d).padStart(2, '0')}`, n = count[iso] || 0;
    cells += `<button class="${iso === t ? 'today' : ''}" data-act="calDay" data-d="${iso}" aria-pressed="${iso === sel}" aria-label="${esc(longDate(iso))}${n ? `, ${n} item${n > 1 ? 's' : ''}` : ''}"><span class="num">${d}</span>${n ? '<span class="dot"></span>' : '<span style="height:0.4rem"></span>'}</button>`;
  }
  const day = expand(st.events, sel, sel);
  return `<main class="screen">${viewToggle()}
    <section class="card stack"><div class="monthnav"><button class="btn2" data-act="calMonth" data-n="-1" aria-label="Previous month">${icon('back')}</button><h2>${esc(monthTitle(m))}</h2><button class="btn2" data-act="calMonth" data-n="1" aria-label="Next month">${icon('chevron')}</button></div>
      <div class="month">${cells}</div>
      ${m !== t.slice(0, 7) || sel !== t ? '<button class="btn2" data-act="calToday">Back to today</button>' : ''}</section>
    <section class="card"><p class="label">${esc(longDate(sel))}</p>${day.length ? day.map((o) => evRow(o)).join('') : '<p class="muted">Nothing on this day.</p>'}</section>
    ${!canEdit() ? '' : `<button class="btn main" data-act="addOn" data-d="${sel}">${icon('plus', 24)} ${sel === t ? 'Add for today' : 'Add on ' + esc(shortDay(sel))}</button>`}
  </main>`;
}

function addHtml() {
  return `<main class="screen"><h2>What are you adding?</h2>
    ${KINDS.map((k) => `<button class="icard" data-act="addKind" data-k="${k.id}">${icon(KIND_ICON[k.id], 28)}<div class="body"><div class="title">${esc(k.label)}</div><div class="muted">${esc(k.hint)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
    <p class="small muted">Adding on ${esc(longDate(st.addDate || today()))}. You can change the day next.</p>
    <p class="small muted">Bills, birthdays, readings and more come in later updates.</p></main>`;
}

function newDraft(kind, date, from = {}) {
  return { id: null, kind, title: '', date, time: '', repeat: 'none', remind: kind === 'appointment' ? 120 : null, notes: '', contactId: null, ...from };
}
const PLACEHOLDER = { appointment: 'For example Dr. Patel checkup', event: 'For example Church supper', item: 'For example Take out the trash' };

function editHtml() {
  const d = st.draft, t = today();
  const recent = recentTitles(st.events, d.kind).filter((x) => x !== d.title);
  const times = `<option value="">All day</option>` + timeChoices(6 * 60, 21 * 60 + 45).map((x) => `<option value="${x}" ${x === d.time ? 'selected' : ''}>${esc(t12(x))}</option>`).join('');
  const days = [t, addDays(t, 1)].map((x) => `<button class="chip" data-act="pickDate" data-d="${x}" aria-pressed="${d.date === x}">${dayLabel(x)}</button>`).join('');
  const reps = REPEATS.map((r) => `<button class="chip" data-act="pickRepeat" data-r="${r.id}" aria-pressed="${d.repeat === r.id}">${esc(r.label)}</button>`).join('');
  const reminds = REMINDS.map((r) => `<option value="${r.v ?? ''}" ${(r.v ?? null) === (d.remind ?? null) ? 'selected' : ''}>${esc(r.v === 1440 ? (d.time ? 'The day before, same time' : 'The day before, at 6 pm') : r.label)}</option>`).join('');
  const series = d.id && evById(d.id)?.data.repeat;
  return `<main class="screen">
    <label class="stack"><span class="label">What is it?</span><input id="title" class="input" value="${esc(d.title)}" autocomplete="off" placeholder="${esc(PLACEHOLDER[d.kind])}"></label>
    ${recent.length ? `<div class="chips">${recent.map((x) => `<button class="chip" data-act="pickTitle" data-t="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : ''}
    <section class="card stack"><p class="label">${series ? 'First day' : 'Which day?'}</p><div class="row">${days}</div>
      <input id="evdate" type="date" class="input" value="${esc(d.date)}" aria-label="Pick another day">
      ${d.date ? `<div><strong>${esc(longDate(d.date))}</strong></div>` : ''}</section>
    ${whoWithHtml(d)}
    <label class="stack"><span class="label">What time?</span><select id="evtime" class="input">${times}</select></label>
    <section class="card stack"><p class="label">Does it repeat?</p><div class="grid2">${reps}</div></section>
    ${pushReady() ? `<label class="stack"><span class="label">Remind me</span><select id="evremind" class="input">${reminds}</select></label>
      ${st.remindersOn ? '' : '<p class="small muted">Reminders are off on this phone. Turn them on in More → Settings → Reminders.</p>'}` : ''}
    <label class="stack"><span class="label">Notes</span><textarea id="notes" class="input" rows="3">${esc(d.notes)}</textarea></label>
    ${series ? '<p class="small muted">Changes here apply to every time it repeats.</p>' : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="saveEvent">Save</button>
    <button class="btn2" data-act="cancelEdit">Cancel</button></main>`;
}

async function saveDraft() {
  const d = st.draft;
  d.title = (d.title || '').trim();
  if (!d.title) return set({ msg: 'Type what it is first.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return set({ msg: 'Pick a day first.' });
  const old = d.id ? evById(d.id)?.data : null;
  const data = { exceptions: [], marks: {}, ...(old || {}), kind: d.kind, title: d.title, date: d.date, time: d.time || '', repeat: REPEATS.find((r) => r.id === d.repeat)?.rule ?? null, notes: (d.notes || '').trim(), remind: d.remind ?? null, contactId: contactById(d.contactId) ? d.contactId : null };
  const id = await putEvent(d.id, data);
  st.draft = null; st.calDay = d.date; st.calMonth = d.date.slice(0, 7);
  toast(old ? 'Saved.' : `Added to your calendar for ${dayInText(d.date)}.`);
  remindersChanged();
  if (old) { st.occ = { id, date: st.occ?.id === id ? st.occ.date : d.date }; return set({ screen: 'event', moving: false, msg: '' }); }
  set({ screen: 'calendar', msg: '' });
}

function eventHtml() {
  const r = evById(st.occ?.id);
  if (!r) return `<main class="screen"><section class="card"><p>This item isn't on your calendar any more.</p></section><button class="btn2" data-act="go" data-to="calendar">Back to the calendar</button></main>`;
  const ev = r.data, date = st.occ.date, status = ev.marks?.[date] || 'planned', id = esc(r.id);
  const head = `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap">${icon(KIND_ICON[ev.kind] || 'calendar', 28)}<h2 style="margin:0;flex:1">${esc(ev.title)}</h2></div>
    <div class="line"><span>Day</span><strong>${esc(longDate(date))}</strong></div>
    <div class="line"><span>Time</span><strong>${esc(ev.time ? t12(ev.time) : 'All day')}</strong></div>
    <div class="line"><span>Repeats</span><strong>${esc(repeatLabel(ev.repeat))}</strong></div>
    ${pushReady() && ev.remind != null ? `<div class="line"><span>Reminder</span><strong>${esc(REMINDS.find((x) => x.v === ev.remind)?.label || '')}</strong></div>` : ''}
    ${ev.movedFrom ? `<div class="line"><span>Moved from</span><strong>${esc(shortDay(ev.movedFrom))}</strong></div>` : ''}
    ${ev.notes ? `<div class="line" style="display:block"><div class="label">Notes</div><div style="white-space:pre-wrap">${esc(ev.notes)}</div></div>` : ''}
    ${status !== 'planned' ? `<div><span class="pill ${status === 'done' ? 'paid' : 'due'}">${status === 'done' ? 'Done' : 'Cancelled'}</span></div>` : ''}</section>
    ${contactById(ev.contactId) ? contactCardHtml(contactById(ev.contactId), { open: true }) : ''}`;
  if (!canEdit()) return `<main class="screen">${head}<p class="small muted">${VIEW_ONLY}</p></main>`;
  if (st.moving) {
    const m = st.moveDraft;
    const times = `<option value="">All day</option>` + timeChoices(6 * 60, 21 * 60 + 45).map((x) => `<option value="${x}" ${x === m.time ? 'selected' : ''}>${esc(t12(x))}</option>`).join('');
    return `<main class="screen">${head}<section class="card stack"><p class="label">Move it to</p>
      <input id="movedate" type="date" class="input" value="${esc(m.date)}" aria-label="New day"><div><strong>${esc(longDate(m.date))}</strong></div>
      <select id="movetime" class="input" aria-label="New time">${times}</select>
      ${ev.repeat ? '<p class="small muted">Only this one moves. The rest stay as they are.</p>' : ''}</section>
      <button class="btn main" data-act="moveSave">Move it</button><button class="btn2" data-act="moveCancel">Cancel</button></main>`;
  }
  const acts = status === 'planned'
    ? `<button class="btn main" data-act="occDone" data-id="${id}" data-d="${date}">Done</button>
       <div class="row"><button class="btn2" data-act="occMove">Moved it</button><button class="btn2" data-act="occCancel" data-id="${id}" data-d="${date}">Cancelled</button></div>`
    : `<button class="btn2" data-act="occPlanned" data-id="${id}" data-d="${date}">Undo: mark it ${status === 'done' ? 'not done' : 'not cancelled'}</button>`;
  const del = ev.repeat
    ? `<div class="row"><button class="btn2" data-act="delOne">Delete just this one</button><button class="btn2" data-act="delAll">Delete every one</button></div>`
    : '<button class="btn2" data-act="delAll">Delete</button>';
  return `<main class="screen">${head}${acts}<button class="btn2" data-act="editEvent">Change${ev.repeat ? ' (every one)' : ''}</button>${del}</main>`;
}

// Calendar actions. Returns true when it handled the tap.
async function calendarAction(act, b) {
  const MUTATING = ['addOn', 'calDayAdd', 'newContactForEvent', 'addKind', 'saveEvent', 'occDone', 'occCancel', 'occPlanned', 'askMoved', 'occMove', 'moveSave', 'editEvent', 'delOne', 'delAll', 'offerNextYes'];
  if (!canEdit() && MUTATING.includes(act)) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'calDay': st.calDay = b.dataset.d; render(); return true;
    case 'calView': st.calView = b.dataset.v; render(); return true;
    case 'calWeek': {
      const d = addDays(st.calDay || today(), 7 * Number(b.dataset.n));
      st.calDay = d; st.calMonth = d.slice(0, 7); render(); return true;
    }
    case 'calToday': st.calDay = today(); st.calMonth = today().slice(0, 7); render(); return true;
    case 'calDayAdd': st.calDay = b.dataset.d; st.addDate = b.dataset.d; set({ screen: 'add' }); return true;
    case 'calMonth': {
      const m = st.calMonth || today().slice(0, 7);
      const n = addMonths(m, Number(b.dataset.n));
      st.calMonth = n; st.calDay = n === today().slice(0, 7) ? today() : n + '-01';
      render(); return true;
    }
    case 'addOn': st.addDate = b.dataset.d; set({ screen: 'add' }); return true;
    case 'addKind': st.draft = newDraft(b.dataset.k, st.addDate || today()); set({ screen: 'edit', msg: '' }); return true;
    case 'pickTitle': {
      st.draft.title = b.dataset.t;
      // The doctor last used with this title comes with it, unless she already picked one.
      if (!st.draft.contactId) st.draft.contactId = contactForTitle(st.events, b.dataset.t, new Set(st.contacts.map((c) => c.id)));
      render(); return true;
    }
    case 'pickContact': pickContact(b.dataset.id); render(); return true;
    case 'newContactForEvent': {
      st.cdraft = { ...contacts.emptyContact(st.draft.kind === 'appointment' ? 'doctor' : 'person'), id: null };
      st.cReturn = 'edit'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'pickDate': st.draft.date = b.dataset.d; render(); return true;
    case 'pickRepeat': st.draft.repeat = b.dataset.r; render(); return true;
    case 'saveEvent': await saveDraft(); return true;
    case 'cancelEdit': { const back = st.draft?.id ? 'event' : 'calendar'; st.draft = null; set({ screen: back, msg: '' }); return true; }
    case 'openOcc': st.occ = { id: b.dataset.id, date: b.dataset.d }; st.eventBack = ['today', 'calendar'].includes(st.screen) ? st.screen : 'calendar'; set({ screen: 'event', moving: false }); return true;
    case 'occDone': case 'occCancel': case 'occPlanned': {
      const r = evById(b.dataset.id), date = b.dataset.d, before = r.data;
      const status = act === 'occDone' ? 'done' : act === 'occCancel' ? 'cancelled' : 'planned';
      await putEvent(r.id, mark(before, date, status));
      if (status === 'done' && before.kind === 'appointment' && !before.repeat && st.screen === 'today') st.offerNext = { kind: before.kind, title: before.title, time: before.time, remind: before.remind ?? null, notes: before.notes || '', contactId: before.contactId || null };
      remindersChanged();
      if (status === 'planned') return render(), true;
      offerUndo(status === 'done' ? `${before.title}: done.` : `${before.title}: cancelled.`, async () => { await putEvent(r.id, before); st.offerNext = null; remindersChanged(); });
      return true;
    }
    case 'askMoved': st.occ = { id: b.dataset.id, date: b.dataset.d }; st.eventBack = 'today'; startMove(); return true;
    case 'occMove': startMove(); return true;
    case 'moveCancel': set({ moving: false }); return true;
    case 'moveSave': {
      const r = evById(st.occ.id), m = st.moveDraft, before = r.data;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) return toast('Pick the new day first.'), true;
      const newId = store.newRecordId();
      const { updated, created } = move(before, st.occ.date, m.date, m.time, newId);
      await putEvent(r.id, updated);
      if (created) await putEvent(newId, created);
      remindersChanged();
      st.occ = { id: created ? newId : r.id, date: m.date };
      set({ moving: false });
      offerUndo(`Moved to ${dayInText(m.date)}.`, async () => {
        await putEvent(r.id, before);
        if (created) await deleteEvent(newId);
        st.occ = { id: r.id, date: before.repeat ? m.from : before.date };
        remindersChanged();
      });
      return true;
    }
    case 'editEvent': {
      const r = evById(st.occ.id), ev = r.data;
      st.draft = { id: r.id, kind: ev.kind, title: ev.title, date: ev.date, time: ev.time || '', repeat: repeatId(ev.repeat), remind: ev.remind ?? null, notes: ev.notes || '', contactId: ev.contactId || null };
      set({ screen: 'edit', msg: '' }); return true;
    }
    case 'delOne': {
      const r = evById(st.occ.id), before = r.data;
      await putEvent(r.id, skip(before, st.occ.date));
      remindersChanged();
      set({ screen: st.eventBack || 'calendar' });
      offerUndo(`Deleted ${before.title} for ${dayInText(st.occ.date)}.`, async () => { await putEvent(r.id, before); remindersChanged(); });
      return true;
    }
    case 'delAll': {
      const r = evById(st.occ.id), before = r.data;
      await deleteEvent(r.id);
      remindersChanged();
      set({ screen: st.eventBack || 'calendar' });
      offerUndo(`Deleted ${before.title}.`, async () => { await putEvent(r.id, before); remindersChanged(); });
      return true;
    }
    case 'offerNextYes': { const n = st.offerNext; st.offerNext = null; st.draft = newDraft(n.kind, '', n); set({ screen: 'edit', msg: '' }); return true; }
    case 'offerNextNo': st.offerNext = null; render(); return true;
    case 'undo': { const u = st.undo; st.undo = null; clearTimeout(st.undoT); if (u) await u.fn(); render(); return true; }
  }
  return false;
}

function startMove() {
  const ev = evById(st.occ.id).data;
  st.moveDraft = { date: st.occ.date, time: ev.time || '', from: st.occ.date };
  set({ screen: 'event', moving: true });
}

function addMonths(m, n) {
  const y = +m.slice(0, 4), mo = +m.slice(5) - 1 + n;
  const yy = y + Math.floor(mo / 12), mm = ((mo % 12) + 12) % 12 + 1;
  return `${yy}-${String(mm).padStart(2, '0')}`;
}

// ---------- reminder pushes (Fix 3) ----------
// Her phones work out the next 30 days of reminders and send the list (generic text only) to
// the Worker, which pushes each one when it's due. Any of her synced phones can send the list;
// each phone that turned reminders on gets them.
function pushReady() { return !!st.synced && !st.helper; }
let remindTimer = null;
function remindersChanged() {
  clearTimeout(remindTimer);
  remindTimer = setTimeout(() => uploadReminders().catch(() => {}), 1500);
}
async function uploadReminders(force = false) {
  if (!pushReady() || !store.isUnlocked()) return;
  const tz = st.settings.home.timeZone;
  const list = [...buildReminders(st.events, today(), tz), ...meds.buildRefillReminders(st.meds || [], today(), tz)].sort((a, b) => a.at - b.at).slice(0, 300);
  const sig = JSON.stringify(list);
  if (!force && sig === (await store.getMeta('remindersSent'))) return;
  await account.api('/api/reminders', { method: 'POST', token: await store.getMeta('token'), body: { reminders: list } });
  await store.setMeta('remindersSent', sig);
}

const b64uToBytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)), (c) => c.charCodeAt(0));
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function openReminders() {
  st.remindStatus = null;
  set({ screen: 'reminders', msg: '' });
  if (!st.synced) return;
  try { st.remindStatus = await account.api('/api/reminders', { token: await store.getMeta('token') }); } catch (e) { st.msg = serverError(e); }
  if (st.screen === 'reminders') render();
}

async function turnOnReminders() {
  if (!canPush()) return set({ msg: "This phone's browser can't show reminders. Open Lifehack in Chrome." });
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return set({ msg: perm === 'denied' ? BLOCKED : 'Reminders stay off. Tap Turn on again and choose Allow.' });
  const token = await store.getMeta('token');
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { publicKey } = await account.api('/api/push/key', { token });
  let sub = await reg.pushManager.getSubscription();
  if (sub) await sub.unsubscribe(); // a fresh one, tied to this Worker's key
  sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });
  const j = sub.toJSON();
  await account.api('/api/push/subscribe', { method: 'POST', token, body: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth } });
  await store.setMeta('remindersOn', true);
  st.remindersOn = true;
  await uploadReminders(true);
  toast(st.helper ? 'Alerts are on for this phone.' : 'Reminders are on for this phone.');
  return openReminders();
}

async function turnOffReminders() {
  const token = await store.getMeta('token');
  try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager.getSubscription(); await sub?.unsubscribe(); } catch { /* already gone */ }
  await account.api('/api/push/unsubscribe', { method: 'POST', token });
  await store.setMeta('remindersOn', false);
  st.remindersOn = false;
  navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
  toast(st.helper ? 'Alerts are off for this phone.' : 'Reminders are off for this phone.');
  return openReminders();
}
const BLOCKED = 'Chrome is blocking notifications for Lifehack. In Chrome, tap the icon left of the address, then Permissions → Notifications → Allow. Then tap Turn on again.';

function remindersHtml() {
  if (!st.synced) return `<main class="screen"><section class="card"><p>Reminders need syncing, which isn't turned on yet.</p></section></main>`;
  const r = st.remindStatus, on = st.remindersOn && r?.subscribed;
  const blocked = canPush() && Notification.permission === 'denied';
  // A helper's phone gets alerts about her phones instead of her reminders (Fix 19).
  if (st.helper) return `<main class="screen">
    <section class="card stack"><p class="label">This phone</p>
      <div class="big" style="font-size:var(--text-lg)">${on ? 'Alerts are on' : 'Alerts are off'}</div>
      <p class="muted">${on ? 'This phone gets an alert' : 'Turn them on to get an alert'} when she taps <strong>Help</strong>, when one of her phones hasn't synced in 2 days, or when a reminder didn't reach it. Her own reminders go to her phones only.</p>
      ${blocked ? `<p class="bad">${esc(BLOCKED)}</p>` : ''}
      ${on ? '<button class="btn main" data-act="remindTest">Send me a test alert</button><button class="btn2" data-act="remindOff">Turn off on this phone</button>'
        : '<button class="btn main" data-act="remindOn">Turn on alerts</button>'}</section>
    ${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}
    <section class="note small">For alerts to arrive on time, turn off battery saving for Chrome: phone <strong>Settings → Apps → Chrome → Battery → Unrestricted</strong>.</section>
    <p class="small muted">Alerts say only that something needs a look, because they pass through Google. Open Lifehack, then <strong>Her phones</strong>, to see which phone and why.</p>
  </main>`;
  return `<main class="screen">
    <section class="card stack"><p class="label">This phone</p>
      <div class="big" style="font-size:var(--text-lg)">${on ? 'Reminders are on' : 'Reminders are off'}</div>
      <p class="muted">${on ? 'This phone shows a reminder before each item that has one, even when Lifehack is closed.' : 'Turn them on to get a reminder before appointments and other items, even when Lifehack is closed.'}</p>
      ${blocked ? `<p class="bad">${esc(BLOCKED)}</p>` : ''}
      ${on ? '<button class="btn main" data-act="remindTest">Send me a test reminder</button><button class="btn2" data-act="remindOff">Turn off on this phone</button>'
        : '<button class="btn main" data-act="remindOn">Turn on reminders</button>'}</section>
    ${r ? `<section class="card"><div class="line"><span>Reminders waiting</span><strong>${esc(r.queued)}</strong></div>
      ${r.nextAt ? `<div class="line"><span>Next one</span><strong>${esc(when(r.nextAt))}</strong></div>` : ''}</section>` : ''}
    ${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}
    <section class="note small">For reminders to arrive on time, turn off battery saving for Chrome: phone <strong>Settings → Apps → Chrome → Battery → Unrestricted</strong>.</section>
    <p class="small muted">Reminders say only the kind of item and the time, like "Appointment today at 10:30 am" or "A refill is coming up", because they pass through Lifehack's server. Open Lifehack to see the rest.</p>
  </main>`;
}

// ---------- contacts (Phase 1, Fix 11c) ----------
// Doctors, pharmacy and people, with Call, Text, Email, Directions and portal buttons.
// Encrypted records like everything else. Helper phones can look; changes are made on her phone.
async function loadContacts() { st.contacts = await store.all('contacts'); }
const contactById = (id) => (id ? st.contacts?.find((r) => r.id === id) : null);

function pickContact(id) {
  const c = contactById(id);
  st.draft.contactId = c ? c.id : null;
  // An empty title takes the name, so a doctor visit is one tap: "Dr. Patel".
  if (c && !st.draft.title.trim()) st.draft.title = c.data.name;
}

// "Who with?" on the Add screen: the most used first, as one-tap chips.
function whoWithHtml(d) {
  const list = contacts.pickerOrder(st.contacts, st.events, d.kind);
  const top = list.slice(0, 6);
  const picked = contactById(d.contactId);
  if (picked && !top.some((c) => c.id === picked.id)) top.unshift(picked);
  const chips = top.map((c) => `<button class="chip" data-act="pickContact" data-id="${esc(c.id)}" aria-pressed="${d.contactId === c.id}">${esc(c.data.name)}</button>`).join('');
  const more = list.length > top.length
    ? `<select id="evcontact" class="input" aria-label="Someone else"><option value="">Someone else…</option>${list.filter((c) => !top.includes(c)).map((c) => `<option value="${esc(c.id)}">${esc(c.data.name)}</option>`).join('')}</select>` : '';
  return `<section class="card stack"><p class="label">Who with?${d.kind === 'appointment' ? '' : ' (if anyone)'}</p>
    ${list.length ? `<div class="chips">${chips}${d.contactId ? '<button class="chip" data-act="pickContact" data-id="">No one</button>' : ''}</div>${more}` : '<p class="muted small" style="margin:0">Add a doctor once, and Call, Text and Directions show on every visit.</p>'}
    <button class="btn2" data-act="newContactForEvent">${icon('plus', 22)} Someone new</button></section>`;
}

// The card on an appointment and on a contact's own screen. Buttons are real links, so the
// phone opens its dialer, Messages, email, Google Maps or Chrome.
function contactCardHtml(r, { open = false } = {}) {
  const c = r.data, sub = contacts.subtitle(c), addr = contacts.addressText(c.address);
  const link = (href, ic, label, extra = '') => href ? `<a class="btn2 linkbtn" href="${esc(href)}"${extra}>${icon(ic, 22)}<span>${esc(label)}</span></a>` : '';
  const ext = ' target="_blank" rel="noopener noreferrer"';
  const btns = [
    link(contacts.telLink(c), 'phone', 'Call'),
    link(contacts.smsLink(c), 'chat', 'Text'),
    link(contacts.mailLink(c), 'mail', 'Email'),
    link(contacts.mapsLink(c), 'pin', 'Directions', ext),
  ].filter(Boolean).join('');
  const portals = (c.portals || []).map((p) => `<a class="btn2 linkbtn portal" href="${esc(p.url)}"${ext}>${icon('globe', 22)}<span>${esc(p.label)}<span class="host">${esc(contacts.portalHost(p.url))}</span></span></a>`).join('');
  return `<section class="card stack">
    ${open ? `<button class="icard plainbtn" data-act="openContact" data-id="${esc(r.id)}">${icon(c.kind === 'doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${esc(c.name)}</div>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div><span class="chev">${icon('chevron')}</span></button>`
      : sub ? `<div class="muted">${esc(sub)}</div>` : ''}
    ${c.phone ? `<div class="line"><span>Phone</span><strong>${esc(c.phone)}</strong></div>` : ''}
    ${addr ? `<div class="line"><span>Address</span><strong style="text-align:right">${esc(addr)}</strong></div>` : ''}
    ${btns ? `<div class="linkgrid">${btns}</div>` : ''}
    ${portals ? `<div class="stack">${portals}</div><p class="small muted" style="margin:0">Your portal password stays in Chrome's password manager, never in Lifehack.</p>` : ''}
  </section>`;
}

function contactListHtml() {
  const list = contacts.search(st.contacts, st.contactSearch || '');
  if (!list.length) return `<p class="muted">${st.contacts.length ? 'No one by that name.' : 'No contacts yet.'}</p>`;
  return list.map((r) => {
    const sub = contacts.subtitle(r.data);
    return `<button class="icard" data-act="openContact" data-id="${esc(r.id)}">${icon(r.data.kind === 'doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${esc(r.data.name)}</div>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}</div><span class="chev">${icon('chevron')}</span></button>`;
  }).join('');
}

function contactsHtml() {
  return `<main class="screen">
    ${st.contacts.length > 6 ? `<input id="csearch" class="input" type="search" placeholder="Find someone" aria-label="Find someone" value="${esc(st.contactSearch || '')}" autocomplete="off">` : ''}
    <div class="stack" id="clist">${contactListHtml()}</div>
    ${!canEdit() ? `<p class="small muted">${VIEW_ONLY}</p>` : `<button class="btn main" data-act="newContact">${icon('plus', 24)} Add a contact</button>`}
  </main>`;
}

function contactHtml() {
  const r = contactById(st.contactId);
  if (!r) return `<main class="screen"><section class="card"><p>This contact isn't here any more.</p></section><button class="btn2" data-act="go" data-to="contacts">Back to contacts</button></main>`;
  const c = r.data;
  const t = today();
  const next = expand(st.events.filter((e) => e.data.contactId === r.id), t, addDays(t, 365)).filter((o) => o.status === 'planned').slice(0, 3);
  return `<main class="screen">
    ${contactCardHtml(r)}
    ${c.notes ? `<section class="card"><p class="label">Notes</p><div style="white-space:pre-wrap">${esc(c.notes)}</div></section>` : ''}
    ${next.length ? `<section class="card"><p class="label">Coming up</p>${next.map((o) => evRow(o, true)).join('')}</section>` : ''}
    ${!canEdit() ? '' : `<button class="btn2" data-act="editContact">Change</button><button class="btn2" data-act="deleteContact">Delete</button>`}
  </main>`;
}

function contactEditHtml() {
  const c = st.cdraft;
  const kinds = contacts.CONTACT_KINDS.map((k) => `<button class="chip" data-act="cKind" data-k="${k.id}" aria-pressed="${c.kind === k.id}">${esc(k.label)}</button>`).join('');
  const inList = contacts.SPECIALTIES.includes(c.specialty);
  const own = c.ownSpecialty || (c.specialty && !inList);
  const specOpts = '<option value="">Choose one</option>' + contacts.SPECIALTIES.map((x) => `<option ${(own ? x === 'Other' : x === c.specialty) ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const field = (f, label, v, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-cf="${f}" value="${esc(v)}" autocomplete="off" ${attrs}></label>`;
  const portals = c.portals.length ? c.portals : [];
  const portalRows = portals.map((p, i) => `<div class="stack portalrow">
      <select class="input" data-cf="portals.${i}.label" aria-label="What the link is for">${[...new Set([...contacts.PORTAL_LABELS, p.label].filter(Boolean))].map((l) => `<option ${l === p.label ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <input class="input" data-cf="portals.${i}.url" value="${esc(p.url)}" placeholder="For example mychart.example.org" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="Web address">
      <button class="link" data-act="cPortalRemove" data-i="${i}">Remove this link</button></div>`).join('');
  return `<main class="screen">
    ${c.id ? '' : `<section class="card stack"><p class="label">Who is it?</p><div class="grid2">${kinds}</div></section>`}
    ${field('name', 'Name', c.name, `placeholder="${c.kind === 'doctor' ? 'For example Dr. Patel' : c.kind === 'pharmacy' ? 'For example Walgreens' : 'For example Ann Carter'}"`)}
    ${c.kind === 'doctor' ? `<label class="stack"><span class="label">Kind of doctor</span><select class="input" data-cf="specialtyPick">${specOpts}</select></label>
      ${own ? field('specialty', 'In your own words', c.specialty, 'placeholder="For example Ears, nose and throat"') : ''}` : ''}
    ${c.kind !== 'person' ? field('office', 'Office or business name', c.office) : ''}
    ${field('phone', 'Phone', c.phone, 'type="tel" inputmode="tel"')}
    <label class="row check"><input type="checkbox" data-cf="canText" ${c.canText ? 'checked' : ''}> <span>This number takes text messages</span></label>
    ${field('email', 'Email', c.email, 'type="email" inputmode="email" autocapitalize="off" spellcheck="false"')}
    <section class="card stack"><p class="label">Address, for Directions</p>
      ${field('address.street', 'Street', c.address.street)}
      ${field('address.city', 'City', c.address.city)}
      <div class="row">${field('address.state', 'State', c.address.state, 'maxlength="20"')}${field('address.zip', 'Zip', c.address.zip, 'inputmode="numeric" maxlength="10"')}</div></section>
    ${c.kind !== 'person' ? `<section class="card stack"><p class="label">Website links</p>
      <p class="small muted" style="margin:0">From the office's card, paper or email: a patient portal, online scheduling or bill pay. Only secure (https) links.</p>
      ${portalRows}
      ${portals.length < 3 ? `<button class="btn2" data-act="cPortalAdd">${icon('plus', 22)} Add a link</button>` : ''}</section>` : ''}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-cf="notes" rows="3">${esc(c.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="saveContact">Save</button>
    <button class="btn2" data-act="cancelContact">Cancel</button>
  </main>`;
}

// Typing into the contact form: "address.city", "portals.0.url" and so on.
function setDraftField(path, value) {
  const keys = path.split('.');
  let o = st.cdraft;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

async function contactAction(act, b) {
  const MUTATING = ['newContact', 'editContact', 'deleteContact', 'saveContact'];
  if (!canEdit() && MUTATING.includes(act)) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'openContact': st.contactId = b.dataset.id; st.contactBack = st.screen === 'event' ? 'event' : 'contacts'; set({ screen: 'contact' }); return true;
    case 'newContact': st.cdraft = { ...contacts.emptyContact('doctor'), id: null }; st.cReturn = 'contacts'; set({ screen: 'contactEdit', msg: '' }); return true;
    case 'editContact': {
      const r = contactById(st.contactId);
      st.cdraft = { ...contacts.emptyContact(r.data.kind), ...structuredClone(r.data), id: r.id };
      st.cReturn = 'contact'; set({ screen: 'contactEdit', msg: '' }); return true;
    }
    case 'cKind': {
      const k = b.dataset.k;
      st.cdraft.kind = k;
      if (k !== 'doctor') { st.cdraft.specialty = ''; st.cdraft.ownSpecialty = false; }
      render(); return true;
    }
    case 'cPortalAdd': st.cdraft.portals.push({ label: contacts.PORTAL_LABELS[0], url: '' }); render(); return true;
    case 'cPortalRemove': st.cdraft.portals.splice(Number(b.dataset.i), 1); render(); return true;
    case 'cancelContact': { const back = st.cReturn; st.cdraft = null; set({ screen: back === 'edit' ? 'edit' : back === 'contact' ? 'contact' : 'contacts', msg: '' }); return true; }
    case 'saveContact': {
      const { id, ownSpecialty, ...draft } = st.cdraft;
      if (ownSpecialty && !draft.specialty.trim()) draft.specialty = 'Other';
      const { contact, problems } = contacts.tidy(draft);
      if (problems.length) return set({ msg: problems[0] }), true;
      const newId = await store.put('contacts', contact, id ? { id } : {});
      const i = st.contacts.findIndex((r) => r.id === newId);
      if (i >= 0) st.contacts[i] = { ...st.contacts[i], data: contact }; else st.contacts.push({ id: newId, table: 'contacts', data: contact });
      const back = st.cReturn;
      st.cdraft = null;
      toast(id ? 'Saved.' : `${contact.name} is in your contacts.`);
      if (back === 'edit' && st.draft) { pickContact(newId); return set({ screen: 'edit', msg: '' }), true; }
      st.contactId = newId; st.contactBack = 'contacts';
      set({ screen: 'contact', msg: '' }); return true;
    }
    case 'deleteContact': {
      const r = contactById(st.contactId), before = r.data;
      await store.remove(r.id);
      st.contacts = st.contacts.filter((x) => x.id !== r.id);
      set({ screen: 'contacts' });
      // Her calendar items keep their titles; they just stop showing the card.
      offerUndo(`Deleted ${before.name}.`, async () => {
        await store.put('contacts', before, { id: r.id });
        st.contacts.push({ id: r.id, table: 'contacts', data: before });
      });
      return true;
    }
  }
  return false;
}

// ---------- know when something breaks (Fix 19) ----------
// Problems on her phone go into a short log: the screen and the error, never her data.
// It's kept on this phone, and her phones also save it as an encrypted record so the helper's
// phone can show it under Her phones.
const MAX_PROBLEMS = 30;
// The screen, in words the helper knows.
const SCREEN_WORDS = { today: 'Today', calendar: 'Calendar', add: 'Add', edit: 'Adding or changing an item', event: 'An item on the calendar', more: 'More', settings: 'Settings', work: 'Work', timeoff: 'Time off', ptoSetup: 'Setting up time off', ptoAdd: 'Adding time off', preset: 'A work schedule', pay: 'Pay schedule', devices: 'Phones and tablets', reminders: 'Reminders', tz: 'Time zone', contacts: 'Contacts', contact: 'A contact', contactEdit: 'Adding or changing a contact', lock: 'Lock screen', testSheet: 'Test my recovery sheet', health: 'Health', reading: 'Adding a blood sugar reading', healthSetup: 'Blood sugar numbers', medEdit: 'A medicine', medPrint: 'Printing her medicine list', activity: 'Activity', herPhones: 'Her phones' };
async function logProblem(message) {
  try {
    const text = String(message || 'Unknown error').replace(/\s+/g, ' ').slice(0, 140);
    const list = (await store.getMeta('problems')) || [];
    const last = list[list.length - 1];
    if (last && last.error === text && last.screen === (SCREEN_WORDS[st.screen] || st.screen)) { last.n = (last.n || 1) + 1; last.at = Date.now(); }
    else list.push({ at: Date.now(), screen: SCREEN_WORDS[st.screen] || st.screen, error: text, n: 1 });
    await store.setMeta('problems', list.slice(-MAX_PROBLEMS));
    await store.setMeta('problemsDirty', true);
    clearTimeout(problemTimer);
    problemTimer = setTimeout(() => flushProblems(), 5000);
  } catch { /* never let the log cause a problem */ }
}
let problemTimer = null;
async function flushProblems() {
  try {
    if (!store.isUnlocked() || st.helper || !(await store.getMeta('problemsDirty'))) return;
    const id = await store.getMeta('serverDeviceId');
    if (!id) return;
    await store.put('problems', { deviceId: id, version: APP_VERSION, entries: (await store.getMeta('problems')) || [] }, { id: 'problems-' + id });
    await store.setMeta('problemsDirty', false);
  } catch { /* tried again at the next unlock */ }
}
window.addEventListener('error', (e) => logProblem(e.message));
window.addEventListener('unhandledrejection', (e) => logProblem(e.reason?.message || String(e.reason)));

// The helper's screen: each of her phones with last sync, app version, reminders and problems.
async function loadHerPhones() {
  try {
    const token = await store.getMeta('token');
    const [{ devices }, status, problems, help] = await Promise.all([
      account.api('/api/devices', { token }), account.api('/api/reminders', { token }), store.all('problems'),
      account.api('/api/help', { token }).catch(() => ({ requests: [] })),
    ]);
    st.her = { devices: devices.filter((d) => d.kind === 'owner'), status, help: help.requests || [], problems: Object.fromEntries(problems.map((p) => [p.data.deviceId, p.data.entries || []])), at: Date.now(), error: '' };
  } catch (e) { st.her = { ...(st.her || {}), error: serverError(e) }; }
  if (['herPhones', 'today'].includes(st.screen)) render();
}
const STALE = 48 * 3600 * 1000;
const herTrouble = (h) => (h?.devices || []).filter((d) => !d.lastSyncAt || Date.now() - d.lastSyncAt > STALE || (d.pushErrorAt && Date.now() - d.pushErrorAt < 7 * 24 * 3600 * 1000));

function herSummaryHtml() {
  const h = st.her;
  if (!h?.devices) return '';
  const bad = herTrouble(h);
  return `<button class="icard ${bad.length ? 'warn' : ''}" data-act="herPhones">${icon('phone', 28)}<div class="body"><div class="title">${bad.length ? 'Check on her phone' : 'Her phones are fine'}</div>
    <div class="muted">${bad.length ? `${bad.length === 1 ? 'One of her phones needs' : bad.length + ' of her phones need'} a look.` : `All ${h.devices.length === 1 ? 'synced' : h.devices.length + ' synced'} in the last 2 days.`}</div></div><span class="chev">${icon('chevron')}</span></button>`;
}

function herPhonesHtml() {
  const h = st.her;
  if (!h) return '<main class="screen"><p class="muted">Loading…</p></main>';
  if (!h.devices) return `<main class="screen"><p class="bad">${esc(h.error)}</p><button class="btn2" data-act="herPhones">Try again</button></main>`;
  const cards = h.devices.map((d) => {
    const stale = !d.lastSyncAt || Date.now() - d.lastSyncAt > STALE;
    const probs = (h.problems[d.id] || []).slice(-5).reverse();
    return `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap">${icon('phone', 28)}<h2 style="margin:0;flex:1">${esc(d.name)}</h2></div>
      <div class="line"><span>Last synced</span><strong class="${stale ? 'bad' : ''}">${d.lastSyncAt ? esc(when(d.lastSyncAt)) : 'Never'}</strong></div>
      <div class="line"><span>Lifehack version</span><strong>${esc(d.appVersion || 'Not known yet')}${d.appVersion && d.appVersion !== APP_VERSION ? ` <span class="muted small">(this phone has ${esc(APP_VERSION)})</span>` : ''}</strong></div>
      <div class="line"><span>Reminders</span><strong class="${d.pushOn ? '' : 'bad'}">${d.pushOn ? 'On' : 'Off'}</strong></div>
      ${d.pushErrorAt ? `<div class="line"><span>Last reminder that didn't arrive</span><strong class="bad">${esc(when(d.pushErrorAt))}</strong></div>` : ''}
      ${stale ? `<p class="note small" style="margin:0">Not synced in 2 days. Is the phone on, with Wi-Fi or data? Ask her to open Lifehack.</p>` : ''}
      ${!d.pushOn ? `<p class="note small" style="margin:0">Reminders are off on this phone. On it: <strong>More → Settings → Reminders → Turn on reminders</strong>.</p>` : ''}
      <div><p class="label" style="margin-top:0.4rem">Problems on this phone</p>
        ${probs.length ? probs.map((p) => `<div class="line small"><span>${esc(when(p.at))} · ${esc(p.screen)}${p.n > 1 ? ` · ${esc(p.n)} times` : ''}</span><strong style="text-align:right">${esc(p.error)}</strong></div>`).join('') : '<p class="muted small" style="margin:0">None.</p>'}</div>
    </section>`;
  }).join('');
  const r = h.status;
  return `<main class="screen">
    ${cards || '<p class="muted">No phones of hers yet.</p>'}
    <section class="card"><p class="label">Her reminders</p>
      <div class="line"><span>Waiting to send</span><strong>${esc(r.queued)}</strong></div>
      ${r.nextAt ? `<div class="line"><span>Next one</span><strong>${esc(when(r.nextAt))}</strong></div>` : ''}
      <div class="line"><span>Sent in the last 7 days</span><strong>${esc(r.sentWeek)}</strong></div>
      <div class="line"><span>Didn't arrive, last 7 days</span><strong class="${r.failedWeek ? 'bad' : ''}">${esc(r.failedWeek)}</strong></div></section>
    <section class="card"><p class="label">When she asked for help</p>
      ${(h.help || []).length ? h.help.map((x) => `<div class="line"><span>${esc(when(x.at))} · ${esc(x.screen)}</span><strong class="${x.reached ? '' : 'bad'}">${x.reached ? 'Reached you' : "Didn't reach you"}</strong></div>`).join('') : '<p class="muted small" style="margin:0">Not in the last 30 days.</p>'}</section>
    <button class="icard" data-act="reminders">${icon('bell', 28)}<div class="body"><div class="title">Alerts on this phone</div><div class="muted">${st.remindersOn ? 'On: you hear when her phone stops syncing or misses a reminder' : 'Off. Turn them on to hear when something breaks.'}</div></div><span class="chev">${icon('chevron')}</span></button>
    <p class="small muted">Updated ${esc(when(h.at))}.</p>
    <button class="btn2" data-act="herPhones">Check again</button>
  </main>`;
}

// ---------- Phase 3: Health (blood sugar and medications) ----------
// Health opens with a 4-way toggle at the top (Blood sugar, Medications, Lab results, History),
// so nothing is more than one tap away. Lab results and History come in Phase 6.
const HEALTH_ID = 'health-setup';
const HTABS = [['sugar', 'drop', 'Blood sugar'], ['meds', 'shield', 'Medications'], ['labs', 'list', 'Lab results'], ['history', 'book', 'History']];
async function loadHealth() {
  st.meds = await store.all('meds');
  st.sugar = (await store.range('sugar', addDays(today(), -120), addDays(today(), 1))).map((r) => ({ id: r.id, ...r.data }));
  st.healthSetup = (await store.get(HEALTH_ID))?.data || { range: null, alert: null, allergies: '' };
}
const saveHealthSetup = () => store.put('health', st.healthSetup, { id: HEALTH_ID });
const medById = (id) => st.meds.find((m) => m.id === id);
const contactName = (id) => (id && contactById(id)?.data.name) || '';

function healthHtml() {
  st.htab ||= 'sugar';
  const toggle = `<div class="htabs" role="tablist" aria-label="Health">${HTABS.map(([id, ic, label]) => `<button role="tab" class="chip" data-act="htab" data-t="${id}" aria-selected="${st.htab === id}" aria-pressed="${st.htab === id}">${icon(ic, 24)}${label}</button>`).join('')}</div>`;
  const body = st.htab === 'sugar' ? sugarHtml() : st.htab === 'meds' ? medsHtml()
    : `<section class="card empty">${icon(st.htab === 'labs' ? 'list' : 'book', 44)}<h2>${st.htab === 'labs' ? 'Lab results' : 'History'}</h2>
      <p>${st.htab === 'labs' ? 'Lab results by date, and compare two dates or two tests, with the ranges printed on your report.' : 'Your doctors, past surgeries and procedures, and your visits, ready to print.'}</p><span class="soon">Coming in a later update</span></section>`;
  return `<main class="screen">${toggle}${body}
    <p class="muted small">Lifehack shows your numbers and the ranges your doctor gave you. It doesn't give medical advice.</p></main>`;
}

// ---- blood sugar ----
function sugarChart(list, range) {
  if (list.length < 2) return '';
  const W = 340, H = 170, vals = list.map((r) => r.value);
  const lo = Math.min(...vals, range?.lo ?? Infinity) - 10, hi = Math.max(...vals, range?.hi ?? -Infinity) + 10;
  const x = (i) => 36 + (i / (list.length - 1)) * (W - 50), y = (v) => 12 + ((hi - v) / (hi - lo)) * (H - 34);
  const ticks = [...new Set([Math.round(lo + 10), range?.lo, range?.hi, Math.round(hi - 10)].filter((v) => v != null))];
  const band = range ? `<rect x="36" y="${y(range.hi).toFixed(1)}" width="${W - 50}" height="${(y(range.lo) - y(range.hi)).toFixed(1)}" fill="var(--tint-green)"/>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Readings, ${esc(shortDate(list[0].date))} to ${esc(shortDate(list[list.length - 1].date))}">${band}
    ${ticks.map((v) => `<text x="30" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text><line x1="36" x2="${W - 14}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)"/>`).join('')}
    <polyline points="${list.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
    ${list.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="${i === list.length - 1 ? 5.5 : 4}" fill="${sugar.against(p.value, range) ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
    <text x="36" y="${H - 4}">${esc(mdyShort(list[0].date))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${esc(mdyShort(list[list.length - 1].date))}</text></svg>`;
}
function readingWhen(r) {
  const t = today();
  return r.date === t ? `today, ${t12(r.time)}` : r.date === addDays(t, -1) ? `yesterday, ${t12(r.time)}` : `${shortDate(r.date)}, ${t12(r.time)}`;
}

function sugarHtml() {
  const hs = st.healthSetup, last = sugar.latest(st.sugar);
  st.sugarTag ??= 'Fasting';
  const list = sugar.recent(st.sugar, today(), { tag: st.sugarTag });
  const s = sugar.stats(list, hs.range);
  const tags = [['Fasting', 'Fasting'], ['', 'All']].concat(sugar.TAGS.filter((t) => t !== 'Fasting' && st.sugar.some((r) => r.tag === t)).map((t) => [t, t]));
  const recentRows = [...st.sugar].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 8).map((r) => {
    const a = sugar.against(r.value, hs.range);
    return `<div class="kv"><span><strong>${esc(r.value)}</strong> <span class="muted small">mg/dL</span>${a ? ` <span class="pill due">${a === 'high' ? 'High' : 'Low'}</span>` : ''}<br><span class="muted small">${esc(r.tag)} · ${esc(readingWhen(r))}</span></span>
      ${canEdit() ? `<button class="link" data-act="sugarDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</div>`;
  }).join('');
  return `${canEdit() ? `<button class="btn main" data-act="readingStart">${icon('plus', 24)} Add a reading</button>` : ''}
    ${last ? `<section class="card stack"><div class="row" style="align-items:baseline;flex-wrap:nowrap"><div class="amount" style="text-align:left;flex:0">${esc(last.value)}</div><div>mg/dL · ${esc(last.tag.toLowerCase())}, ${esc(readingWhen(last))}</div></div>
      <div class="chips" role="group" aria-label="Which readings">${tags.map(([id, l]) => `<button class="chip" data-act="sugarTag" data-t="${esc(id)}" aria-pressed="${st.sugarTag === id}">${esc(l)}</button>`).join('')}</div>
      ${list.length ? `${sugarChart(list, hs.range)}
      <div class="kv"><span>Average, 14 days</span><strong>${esc(s.avg)}</strong></div>
      ${s.inRange != null ? `<div class="kv"><span>In your range (${esc(hs.range.lo)}–${esc(hs.range.hi)})</span><strong>${esc(s.inRange)} of ${esc(s.count)}</strong></div>` : ''}` : `<p class="muted">No ${st.sugarTag ? esc(st.sugarTag.toLowerCase()) + ' ' : ''}readings in the last 14 days.</p>`}
    </section>
    <section class="card"><p class="label">Recent readings</p>${recentRows}</section>`
    : '<section class="card"><p>No readings yet. Tap <strong>Add a reading</strong> after you check your blood sugar.</p></section>'}
    <button class="icard" data-act="${canEdit() ? 'healthSetupOpen' : 'noop'}">${icon('drop', 28)}<div class="body"><div class="title">Your numbers from your doctor</div>
      <div class="muted">${hs.range ? `Range ${esc(hs.range.lo)}–${esc(hs.range.hi)}` : 'No range set yet'}${hs.alert ? ` · alert under ${esc(hs.alert.lo)} or over ${esc(hs.alert.hi)}` : ''}</div></div>${canEdit() ? `<span class="chev">${icon('chevron')}</span>` : ''}</button>`;
}

// Add a reading: a big number pad, then which kind. Saved with the time now.
function readingHtml() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  st.readTag ||= sugar.TAGS[0];
  return `<main class="screen">
    <div class="amount" aria-live="polite">${esc(st.pad || '–')} <span class="muted" style="font-size:var(--text)">mg/dL</span></div>
    <div class="numpad">${keys.map((k) => (k ? `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<span></span>')).join('')}</div>
    <div class="grid2" role="group" aria-label="When">${sugar.TAGS.map((t) => `<button class="chip" data-act="readTag" data-t="${esc(t)}" aria-pressed="${st.readTag === t}">${esc(t)}</button>`).join('')}</div>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="readingSave" ${st.pad ? '' : 'disabled'}>Save</button>
    <p class="small muted">Saved for ${esc(longDate(today()))} at ${esc(t12(nowHHMM()))}.</p></main>`;
}
const nowHHMM = () => new Intl.DateTimeFormat('en-GB', { timeZone: zone(), hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());

function healthSetupHtml() {
  const d = st.gdraft;
  const num = (k, label) => `<label class="stack" style="flex:1"><span class="label">${label}</span><input class="input" data-gf="${k}" value="${esc(d[k])}" inputmode="numeric" maxlength="3" autocomplete="off"></label>`;
  return `<main class="screen">
    <p>Type the numbers your doctor gave you. Lifehack uses them to mark readings, and never picks them for you.</p>
    <section class="card stack"><p class="label">Your range</p><p class="small muted" style="margin:0">Readings inside it count as "in your range."</p>
      <div class="row" style="flex-wrap:nowrap">${num('lo', 'From')}${num('hi', 'To')}</div></section>
    <section class="card stack"><p class="label">Alert numbers</p><p class="small muted" style="margin:0">A reading past these shows a note to follow your doctor's plan.</p>
      <div class="row" style="flex-wrap:nowrap">${num('alo', 'Under')}${num('ahi', 'Over')}</div></section>
    <label class="stack card"><span class="label">Allergies, for your printed medicine list</span><input class="input" data-gf="allergies" value="${esc(d.allergies)}" placeholder="For example Penicillin" autocomplete="off"></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="healthSetupSave">Save</button>
    <button class="btn2" data-act="go" data-to="health">Cancel</button></main>`;
}

// ---- medications ----
function medCardHtml(r) {
  const m = r.data, s = meds.refillStatus(m, today()), lf = meds.lastFill(m);
  const sub = [m.how, m.forWhat ? 'for ' + m.forWhat : ''].filter(Boolean).join(' · ');
  const when = s.state === 'none' ? (m.stopped ? 'Stopped' : m.asNeeded ? 'Taken as needed' : 'Not filled yet')
    : s.state === 'out' ? `<strong class="bad">Ran out ${s.daysLeft === 0 ? 'today' : esc(shortDate(s.out))}</strong>`
    : `Runs out about <strong>${esc(shortDate(s.out))}</strong> · ${esc(s.daysLeft)} ${s.daysLeft === 1 ? 'day' : 'days'} left`;
  const who = [contactName(m.prescriberId) && 'From ' + contactName(m.prescriberId), contactName(m.pharmacyId)].filter(Boolean).join(' · ');
  return `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap;justify-content:space-between">
      <div class="title">${esc(m.name)}</div>${s.state === 'soon' ? '<span class="pill due">Refill soon</span>' : s.state === 'out' ? '<span class="pill late">Out</span>' : ''}</div>
    ${sub ? `<div class="muted">${esc(sub)}</div>` : ''}
    <div>${when}</div>
    ${lf ? `<div class="muted small">Last filled ${esc(shortDate(lf.date))}, ${esc(lf.qty)}</div>` : ''}
    ${who ? `<div class="muted small">${esc(who)}</div>` : ''}
    ${canEdit() ? `<div class="row">${m.stopped ? '' : `<button class="btn2" data-act="medFilled" data-id="${esc(r.id)}">Filled today</button>`}<button class="btn2" data-act="medEdit" data-id="${esc(r.id)}">Change</button></div>` : ''}</section>`;
}

function medsHtml() {
  const list = meds.medOrder(st.meds, today());
  const allergies = st.healthSetup.allergies;
  return `${canEdit() ? `<button class="btn main" data-act="medNew">${icon('plus', 24)} Add a medicine</button>` : ''}
    ${list.length ? list.map(medCardHtml).join('') : '<section class="card"><p>No medicines yet. Add each one once, with how many come in a fill, and Lifehack works out when it runs out.</p></section>'}
    <section class="card"><div class="kv"><span>Allergies</span><strong>${allergies ? esc(allergies) : '<span class="muted">None written down</span>'}</strong></div></section>
    ${list.length ? '<button class="btn2" data-act="go" data-to="medPrint">Print my list</button>' : ''}
    <p class="muted small">Refill reminders only, never reminders to take a dose. They say just "A refill is coming up", so the medicine's name never shows on your lock screen.</p>`;
}

function medEditHtml() {
  const d = st.mdraft;
  const field = (k, label, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-mf="${k}" value="${esc(d[k])}" autocomplete="off" ${attrs}></label>`;
  const chip = (act, v, label, on) => `<button class="chip" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}</button>`;
  const pick = (k, kind, label) => {
    const opts = st.contacts.filter((c) => c.data.kind === kind).sort((a, b) => a.data.name.localeCompare(b.data.name));
    return `<label class="stack"><span class="label">${label}</span><select class="input" data-mf="${k}"><option value="">${opts.length ? 'None' : 'Add them in Contacts first'}</option>${opts.map((c) => `<option value="${esc(c.id)}" ${c.id === d[k] ? 'selected' : ''}>${esc(c.data.name)}</option>`).join('')}</select></label>`;
  };
  return `<main class="screen">
    ${field('name', 'Name and strength', 'placeholder="For example Allergy tablet 10 mg"')}
    <section class="card stack"><p class="label">How you take it</p><div class="chips">${meds.HOW_CHOICES.map((h) => chip('medHow', h, h, d.how === h)).join('')}</div>
      ${field('how', 'Or in your own words', 'placeholder="For example 1 every other day"')}</section>
    ${d.asNeeded ? '' : `<section class="card stack"><p class="label">How many a day</p><div class="chips">${meds.PER_DAY_CHOICES.map((n) => chip('medPerDay', n, meds.perDayText(n), Number(d.perDay) === n)).join('')}</div></section>`}
    <section class="card stack"><p class="label">How many come in a fill</p><div class="chips">${meds.SUPPLY_CHOICES.map((n) => chip('medSupply', n, n, Number(d.supply) === n)).join('')}</div>
      ${field('supply', 'Or type it', 'inputmode="numeric" maxlength="4"')}</section>
    <section class="card stack"><p class="label">Last filled</p>
      <input type="date" class="input" data-mf="lastDate" value="${esc(d.lastDate)}" max="${today()}" aria-label="Last filled">
      <p class="small muted" style="margin:0">With ${esc(d.supply || '…')} in it. After this, tap <strong>Filled today</strong> each time you pick it up.</p></section>
    ${d.asNeeded ? '' : `<section class="card stack"><p class="label">Remind me before it runs out</p><div class="chips">${meds.REMIND_CHOICES.map((n) => chip('medRemind', n, `${n} days`, d.remindDays === n)).join('')}${chip('medRemind', '', 'No reminder', d.remindDays == null)}</div></section>`}
    ${field('forWhat', 'What it’s for (optional)', 'placeholder="For example Allergies"')}
    ${pick('prescriberId', 'doctor', 'Prescribed by')}
    ${pick('pharmacyId', 'pharmacy', 'Pharmacy')}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-mf="notes" rows="2">${esc(d.notes)}</textarea></label>
    <label class="row check"><input type="checkbox" data-mf="asNeeded" ${d.asNeeded ? 'checked' : ''}> <span>Only as needed (no run-out date)</span></label>
    ${d.id ? `<label class="row check"><input type="checkbox" data-mf="stopped" ${d.stopped ? 'checked' : ''}> <span>I stopped taking this</span></label>` : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="medSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="medDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="health">Cancel</button></main>`;
}

// The printed list: for the doctor's office, or the emergency binder. Medicines she still takes.
function medPrintHtml() {
  const list = meds.medOrder(st.meds, today()).filter((r) => !r.data.stopped);
  const name = st.settings.name;
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to send.</p></div>
    <section class="card stack"><h2 style="margin:0">${name ? esc(name) + '’s medicines' : 'My medicines'}</h2><div class="muted">${esc(longDate(today()))}</div>
      <div><strong>Allergies:</strong> ${esc(st.healthSetup.allergies || 'None written down')}</div>
      <table class="medlist"><thead><tr><th>Medicine</th><th>How I take it</th><th>For</th><th>Prescribed by</th></tr></thead><tbody>
      ${list.map((r) => `<tr><td><strong>${esc(r.data.name)}</strong></td><td>${esc(r.data.how || (r.data.asNeeded ? 'As needed' : ''))}</td><td>${esc(r.data.forWhat)}</td><td>${esc(contactName(r.data.prescriberId))}</td></tr>`).join('')}
      </tbody></table>
      ${(() => { const ph = [...new Set(list.map((r) => r.data.pharmacyId).filter(Boolean))].map((id) => contactById(id)?.data).filter(Boolean); return ph.length ? `<div><strong>Pharmacy:</strong> ${ph.map((p) => esc(p.name) + (p.phone ? ' · ' + esc(p.phone) : '')).join('; ')}</div>` : ''; })()}
      <p class="small muted" style="margin:0">From Lifehack.</p></section></main>`;
}

function medDraftOf(r) {
  const m = r ? r.data : meds.emptyMed(), lf = meds.lastFill(m);
  return { ...m, id: r?.id || null, lastDate: lf?.date || today(), lastQty: lf?.qty ?? null };
}

async function healthAction(act, b) {
  const d = b.dataset;
  const EDITS = ['readingStart', 'readingSave', 'sugarDelete', 'healthSetupOpen', 'healthSetupSave', 'medNew', 'medEdit', 'medSave', 'medDelete', 'medFilled'];
  if (EDITS.includes(act) && !canEdit()) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'htab': st.htab = d.t; render(); return true;
    case 'sugarTag': st.sugarTag = d.t; render(); return true;
    case 'readingStart': st.pad = ''; set({ screen: 'reading', msg: '' }); return true;
    case 'pad': {
      if (d.k === '⌫') st.pad = st.pad.slice(0, -1); else if (st.pad.length < 3 && !(st.pad === '' && d.k === '0')) st.pad += d.k;
      st.msg = ''; render(); return true;
    }
    case 'readTag': st.readTag = d.t; render(); return true;
    case 'readingSave': {
      const { reading, error } = sugar.cleanReading({ value: st.pad, date: today(), time: nowHHMM(), tag: st.readTag });
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('sugar', reading, { date: reading.date });
      st.sugar.push({ id, ...reading });
      st.pad = ''; st.htab = 'sugar';
      const note = sugar.alertText(reading.value, st.healthSetup.alert);
      set({ screen: 'health', msg: '' });
      offerUndo(note || `Saved ${reading.value} mg/dL.`, async () => { await store.remove(id); st.sugar = st.sugar.filter((x) => x.id !== id); });
      if (note) alert(note);
      return true;
    }
    case 'sugarDelete': {
      const r = st.sugar.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.sugar = st.sugar.filter((x) => x.id !== r.id);
      offerUndo(`Deleted ${r.value}.`, async () => { const { id, ...data } = r; await store.put('sugar', data, { id, date: data.date }); st.sugar.push(r); });
      render(); return true;
    }
    case 'healthSetupOpen': {
      const h = st.healthSetup;
      st.gdraft = { lo: h.range?.lo ?? '', hi: h.range?.hi ?? '', alo: h.alert?.lo ?? '', ahi: h.alert?.hi ?? '', allergies: h.allergies || '' };
      set({ screen: 'healthSetup', msg: '' }); return true;
    }
    case 'healthSetupSave': {
      const g = st.gdraft, r = sugar.cleanRange(g.lo, g.hi), a = sugar.cleanRange(g.alo, g.ahi);
      if (r.error || a.error) { set({ msg: r.error ? 'Your range: ' + r.error : 'Alert numbers: ' + a.error }); return true; }
      st.healthSetup = { ...st.healthSetup, range: r.range, alert: a.range, allergies: String(g.allergies || '').trim().slice(0, 200) };
      await saveHealthSetup(); toast('Saved.');
      set({ screen: 'health', msg: '' }); return true;
    }
    case 'medNew': st.mdraft = medDraftOf(null); set({ screen: 'medEdit', msg: '' }); return true;
    case 'medEdit': st.mdraft = medDraftOf(medById(d.id)); set({ screen: 'medEdit', msg: '' }); return true;
    case 'medHow': st.mdraft.how = d.v; if (d.v === 'As needed') st.mdraft.asNeeded = true; else { const n = { '2 a day': 2, '1 with each meal': 3 }[d.v] || 1; st.mdraft.perDay = n; st.mdraft.asNeeded = false; } render(); return true;
    case 'medPerDay': st.mdraft.perDay = Number(d.v); render(); return true;
    case 'medSupply': st.mdraft.supply = Number(d.v); render(); return true;
    case 'medRemind': st.mdraft.remindDays = d.v === '' ? null : Number(d.v); render(); return true;
    case 'medSave': {
      const m = st.mdraft, prev = m.id ? medById(m.id)?.data : null;
      let fills = prev ? [...prev.fills] : [];
      // "Last filled" is the newest fill: a later day adds one, the same or an earlier day corrects it.
      if (m.lastDate) {
        const last = fills[fills.length - 1], fill = { date: m.lastDate, qty: Number(m.supply) };
        if (!last || m.lastDate > last.date) fills.push(fill); else fills[fills.length - 1] = fill;
      }
      const { med, error } = meds.cleanMed({ ...m, fills });
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('meds', med, m.id ? { id: m.id } : {});
      const i = st.meds.findIndex((x) => x.id === id);
      if (i >= 0) st.meds[i] = { ...st.meds[i], data: med }; else st.meds.push({ id, table: 'meds', data: med });
      st.mdraft = null; remindersChanged(); toast(`${med.name} saved.`);
      set({ screen: 'health', htab: 'meds', msg: '' }); return true;
    }
    case 'medDelete': {
      const r = medById(st.mdraft.id);
      if (!r || !confirm(`Delete ${r.data.name} and its fills? If you only stopped taking it, tick "I stopped taking this" instead.`)) return true;
      await store.remove(r.id); st.meds = st.meds.filter((x) => x.id !== r.id); st.mdraft = null; remindersChanged();
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('meds', r.data, { id: r.id }); st.meds.push(r); remindersChanged(); });
      set({ screen: 'health', htab: 'meds', msg: '' }); return true;
    }
    case 'medFilled': {
      const r = medById(d.id);
      if (!r) return true;
      const before = r.data, after = meds.addFill(before, today());
      await store.put('meds', after, { id: r.id }); r.data = after; remindersChanged();
      const out = meds.runsOut(after);
      offerUndo(`Filled today.${out ? ` Runs out about ${shortDate(out)}.` : ''}`, async () => { await store.put('meds', before, { id: r.id }); r.data = before; remindersChanged(); });
      render(); return true;
    }
  }
  return false;
}

// ---------- Phase 3: the Help button ----------
// On her phone, Help sends every helper phone with alerts on: "She asked for help on Today."
async function askForHelp() {
  if (st.helper) return toast('This is a helper phone. On her phone, Help sends this phone a message.');
  const where = helpScreen();
  if (!st.synced) return toast("Help can't send a message until syncing is set up. Call Jen instead.");
  try {
    const r = await busy(async () => account.api('/api/help', { method: 'POST', token: await store.getMeta('token'), body: { screen: where } }));
    if (r.reached > 0) return alert(`Sent. Jen will get a message: you asked for help on ${where}.`);
    return alert(r.helpers ? "The message didn't reach Jen's phone. Please call Jen instead." : "Jen's phone isn't set up to get messages yet. Please call Jen instead.");
  } catch (e) {
    return alert((e.code === 'offline' ? "Lifehack can't reach the internet right now." : e.code === 'slow_down' ? 'You already asked several times this hour.' : "The message didn't go through.") + ' Please call Jen instead.');
  }
}
function helpScreen() {
  if (st.screen === 'health') return { sugar: 'Blood sugar', meds: 'Medications', labs: 'Lab results', history: 'Health history' }[st.htab] || 'Health';
  return SCREEN_WORDS[st.screen] || 'Lifehack';
}

// ---------- Phase 3: helper edits and the activity list (Fix 7) ----------
// A helper's phone opens looking only, so nothing changes by accident. "Make changes" turns
// editing on until it locks. Every change it saves is listed on her phone in Settings → Activity.
// That's a safety catch, not a lock: a helper phone holds the key (Fix 7).
const VIEW_ONLY = 'This phone is looking only. Tap Make changes at the top first.';
const canEdit = () => !st.helper || !!st.editing;
function helperBarHtml() {
  if (!st.helper || !store.isUnlocked()) return '';
  return st.editing
    ? `<div class="helperbar on noprint" role="status"><span>Making changes for her. Each one shows in her Activity.</span><button class="btn2" data-act="editingOff">Done</button></div>`
    : `<div class="helperbar noprint"><span>Looking only</span><button class="btn2" data-act="editingOn">Make changes</button></div>`;
}

let lastActivity = null; // { id, entry } of this phone's newest entry, to fold repeats into it
async function logActivity(change) {
  if (!st.helper || !activity.isLogged(change.table)) return;
  const entry = { at: Date.now(), by: st.helperName || 'Jen', table: change.table, recordId: change.id,
    what: activity.describe(change.table, { data: change.data && { ...change.data, date: change.data.date || change.date }, before: change.before && { ...change.before, date: change.before.date || change.date }, deleted: change.deleted }) };
  const merged = lastActivity && activity.mergeInto(lastActivity.entry, entry);
  if (merged?.drop) { await store.remove(lastActivity.id); lastActivity = null; return; }
  if (merged) { await store.put('activity', merged, { id: lastActivity.id, date: today() }); lastActivity.entry = merged; return; }
  const id = await store.put('activity', entry, { date: today() });
  lastActivity = { id, entry };
}

async function openActivity() {
  st.activity = activity.recentActivity(await store.range('activity', addDays(today(), -90), addDays(today(), 1)));
  set({ screen: 'activity' });
}
function activityHtml() {
  const list = st.activity || [];
  return `<main class="screen">
    <p>${st.helper ? 'Every change this phone made for her. She sees the same list on her phone.' : 'Every change made from a helper’s phone, like Jen’s, in the last 90 days. Changes you make yourself aren’t listed.'}</p>
    ${list.length ? `<section class="card">${list.map((e) => `<div class="kv"><span>${esc(e.what)}<br><span class="muted small">by ${esc(e.by)} · ${esc(when(e.at))}</span></span></div>`).join('')}</section>`
      : '<section class="card"><p class="muted" style="margin:0">No changes from a helper’s phone yet.</p></section>'}
    <p class="small muted">Looking at your information isn't listed, only changes. A helper phone opens looking only, so it doesn't change things by accident.</p></main>`;
}

function locate() {
  if (!navigator.geolocation) return toast("This phone can't share its location.");
  navigator.geolocation.getCurrentPosition(async (p) => {
    st.settings.home = { ...st.settings.home, zip: '', lat: p.coords.latitude, lng: p.coords.longitude };
    await store.saveSettings(st.settings); render(); toast('Home updated. Your time zone stays the same; change it in Time zone.');
  }, () => toast("Couldn't get your location. Your home stays the same."), { enableHighAccuracy: false, timeout: 15000 });
}

start();
