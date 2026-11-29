// Lifehack views. Builds screens from core data; never touches crypto directly
// beyond calling core. Phase 0: setup, unlock, recovery sheet, restore, pairing, Settings.
// Phase 1: Today, Calendar (month and week), adding items, repeats, done / moved / cancelled,
// contacts with Call, Text, Email, Directions and portal links, and helper alerts (Fix 19).
// Phase 2: Work (weeks Sunday to Saturday, a day changed by hand, breaks on a bar she can drag,
// the sunset almanac) and time off with her balance now and by the Feast (Fix 25).
// Phase 3: Health (blood sugar and medications, refill reminders, the printed med list), the Help
// button, and helper edits with the activity list (Fix 7).
// Phase 4: Money (bills Paid or Due, until payday per account, I got paid, payoff and which card).
// Phase 5: Tithes (second tithe balance with carry-over, the holy-day plan and Feast categories,
// second tithe expenses), holy days on the calendar, and the holy-day evening question (Fix 11).
// Phase 6: More as tiles, birthdays, Bible study, medical history and visits, lab results
// (typed, read from a PDF or photo, or kept to view), expenses with receipt photos,
// Money → Spending by event, and desserts for next door.
// Phase 7: Food (More → Food): the shopping list, her stores and their rules, this week's deals
// matched on the phone and the list split by store, and the recipe box.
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
import { shouldRedraw } from './core/redraw.js';
import { API_URL, DEFAULT_HOME, DEFAULT_SUNSET_BUFFER, APP_VERSION, US_ZONES, zoneName, phoneTimeZone } from './config.js';
import { icon } from './icons.js';
import { FREQUENCIES, nextPayday, describePay, depositsOf, depositFor, cleanDeposits, arrivals, depositsToMark, paycheckTotal, depositDay, daysBeforeText, MAX_DEPOSITS, DEFAULT_DEPOSIT } from './core/pay.js';
import * as money from './core/money.js';
import { shiftFor, winterCheck, dayBlocks, barPosition, weekStart, timeChoices, DEFAULT_BLOCKS, earliestTemplate, workDays, daysText, DAY_SHORT, isWorkday, almanac } from './core/work.js';
import { METHODS, DEFAULT_SETUP, hrs, parseHours, ledger, summary as ptoSummaryOf, guessDays, planTotal, feastRange } from './core/pto.js';
import { holyDaysBetween, holyDayById, comingFeast, PUBLISHED_THROUGH } from './core/holydays.js';
import * as meds from './core/meds.js';
import * as sugar from './core/sugar.js';
import * as activity from './core/activity.js';
import { heldLines } from './core/activity.js';
import * as tithes from './core/tithes.js';
import { holyEveCheck } from './core/work.js';
import * as birthdays from './core/birthdays.js';
import * as bible from './core/bible.js';
import * as visits from './core/visits.js';
import * as labs from './core/labs.js';
import * as expenses from './core/expenses.js';
import * as desserts from './core/desserts.js';
import { mdy } from './core/dates.js';
import * as grocery from './core/grocery.js';
import * as recipes from './core/recipes.js';
import * as photos from './core/photos.js';

const root = document.getElementById('app');
const LOCK_AFTER_MS = 5 * 60 * 1000;
const st = { screen: 'loading', pin: '', pinFirst: '', msg: '', recoveryText: '', settings: null, key: null, busy: false };
const ST_START = { ...st }; // as the app opens: locking goes back to this (lockNow)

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

// `key`: every household key this phone has (a ring, keyring.js; Session 2).
async function afterUnlock(key) {
  st.synced = await account.isSynced();
  st.helper = await account.isHelper();
  const deviceId = await store.getMeta('deviceId');
  await store.openSession(key, createClock(deviceId));
  key = store.sessionRing();
  await loadAll();
  const settings = st.settings;
  st.remindersOn = !!(await store.getMeta('remindersOn'));
  // A helper's phone opens looking only, and lists every change it makes (Fix 7).
  st.editing = false; lastActivity = null;
  st.helperName = st.helper ? (await store.getMeta('helperName')) || 'Jen' : '';
  store.setOnWrite(st.helper ? logActivity : null);
  // A new recovery sheet she hasn't said she printed shows again (Session 1 step 4).
  const sheet = st.helper ? null : await account.sheetToShow(key).catch(() => null);
  if (sheet) set({ key, settings, screen: 'recovery', recoveryText: sheet.text, sheetReprint: !sheet.setup, sheetBack: 'today', pin: '', msg: '' });
  else set({ key, settings, screen: 'today', pin: '', msg: '' });
  // Photos of something deleted while an Undo showed, if the phone closed before it went.
  store.removeHeldFiles().catch(() => {});
  syncNow();
  flushProblems();
  if (st.helper) loadHerPhones(); // the helper's Today shows how her phones are doing
}

// Every section's information, loaded at unlock and again whenever a sync brings changes from
// her other phones (Session 1 step 1). One list, so a new section can't be left out: a section
// that isn't reloaded saves its old information over the newer changes the next time she
// saves something there.
async function loadSettings() {
  // Defaults stay unsaved until she changes something, so a phone that hasn't pulled her
  // settings yet can't overwrite them with defaults.
  const s = (await store.getSettings()) || { home: DEFAULT_HOME, sunsetBuffer: DEFAULT_SUNSET_BUFFER };
  s.home ||= DEFAULT_HOME;
  st.settings = s;
  st.homeTz = s.home.timeZone;
  store.setMeta('homeTz', s.home.timeZone); // for the lock screen and data use
}
const SECTIONS = [loadSettings, loadWork, loadPto, loadEvents, loadContacts, loadHealth, loadMoney, loadTithes, loadRecords, loadFood];
async function loadAll() { for (const load of SECTIONS) await load(); }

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

// Locking forgets everything of hers that this screen code holds (Session 3 step 16): every
// field of st goes, and st is back as the app opens (ST_START), keeping only what the lock
// screen itself reads, so a section added later can't be left in memory. Unlocking loads it
// all again, as at a cold start.
const KEEP_ON_LOCK = new Set(['prf', 'homeTz']);
function lockNow() {
  dropUndo(); // its photos go now: the Undo is gone
  store.closeSession();
  if (st.fileView?.url) URL.revokeObjectURL(st.fileView.url);
  if (st.recipePic?.url) URL.revokeObjectURL(st.recipePic.url);
  for (const k of Object.keys(st)) if (!KEEP_ON_LOCK.has(k)) delete st[k];
  Object.assign(st, ST_START);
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

// Only one runs at a time (Session 1 step 1); one asked for meanwhile runs right after it.
let syncing = null, syncAgain = null;
function syncNow() {
  if (!syncing) { syncing = syncOnce().finally(() => { syncing = null; }); return syncing; }
  syncAgain ||= syncing.then(() => { syncAgain = null; return syncNow(); });
  return syncAgain;
}
async function syncOnce() {
  const token = store.isUnlocked() && await store.getMeta('token');
  if (!token) return;
  let pulled = 0;
  try {
    const out = await store.sync(API_URL, token, { helperEdit: st.helper, appVersion: APP_VERSION });
    pulled = out.pulled; st.syncError = '';
    await noteHeld(out.held || []);
  } catch (e) {
    st.syncError = e.message;
    if (e.code !== 'offline' && !/^Failed to fetch|NetworkError|Load failed/.test(e.message)) logProblem('Sync: ' + e.message);
  }
  if (!store.isUnlocked()) return;
  // Changes from her other phones: reload every section, so nothing on this phone is older than
  // the server and her reminder list is built from what's current.
  if (pulled) await loadAll();
  if (!store.isUnlocked()) return;
  uploadReminders().catch(() => {}); // sends only when the list changed
  await sendFilesNow(token); // receipt photos and lab reports waiting on this phone
  // Redraw what's on screen, never while she's typing (Session 1 step 6).
  if (shouldRedraw({ screen: st.screen, pulled, typing: typing(), moving: !!st.moving })) render();
}
// Is she typing in a box on this screen right now?
function typing() {
  const a = document.activeElement;
  return !!a && a !== document.body && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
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
  const { key, recoveryText, recoveryWrap } = st.made;
  // Kept until she taps "I printed it or wrote it down", so closing Lifehack first can't lose it.
  await account.keepSheet(key, recoveryText, recoveryWrap, { setup: true });
  st.made = null; st.newPin = '';
  st.key = key; st.recoveryText = recoveryText; st.sheetReprint = false;
  set({ screen: (await unlock.platformPasskeyAvailable()) ? 'fingerprint' : 'recovery' });
}
const BAD_INVITE = "This setup link didn't work. Tap Set up and enter the setup code from Jen instead.";
const BAD_CODE = "That setup code didn't work. Check it with Jen, and copy it exactly.";

async function finishJoin(pin) {
  set({ screen: 'working', msg: 'Bringing your information to this phone…' });
  const j = st.join;
  await unlock.setUpJoinedDevice({ ring: j.ring, pin, deviceKeys: j.deviceKeys, recoveryWrap: j.recoveryWrap, recoveryVersion: j.recoveryVersion, chain: j.chain });
  await account.finishJoin(j.login);
  // Pull everything before Today opens, so nothing on this phone is older than the server.
  await store.openSession(j.ring, createClock(await store.getMeta('deviceId')));
  try { await store.sync(API_URL, j.login.token, { readOnly: j.login.kind === 'helper' }); }
  catch { toast("Couldn't bring everything over yet. Lifehack will keep trying."); }
  st.key = j.ring; st.join = null;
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
    st.join = { ring: p.ring, deviceKeys: p.deviceKeys, recoveryWrap: p.recoveryWrap, recoveryVersion: p.recoveryVersion, chain: p.chain, login: p.login };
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

// Remove (Session 2): her information is locked with a new key the removed phone doesn't have.
// If this phone has no lock-only key for her recovery sheet yet, she scans the sheet once first.
async function removeWithNewKey(d, sheetText = '') {
  set({ screen: 'working', msg: 'Locking your information with a new key…' });
  try {
    await account.removeDevice(d.id, { sheetText });
    st.rkText = ''; st.removing = null;
    toast('Removed. Your recovery sheet still works.');
    syncNow();
  } catch (err) {
    const sheetMsg = err.code === 'wrong_sheet' ? "That's an older sheet. Use the newest one you printed."
      : /letters and numbers|used in recovery/.test(err.message || '') ? err.message : err.code === 'need_sheet' ? '' : null;
    if (sheetMsg !== null) return set({ screen: 'removeSheet', removing: d, msg: sheetMsg, msgOk: false, ...(err.code === 'need_sheet' ? { rkText: '' } : {}) });
    toast("Couldn't finish removing it. " + serverError(err));
  }
  return openDevices();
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
        <button class="icard" data-act="go" data-to="joinCode">${icon('phone', 28)}<div class="body"><div class="title">My other phone is here</div><div class="muted">It shows a code. Type it here, or scan its QR code.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="icard" data-act="go" data-to="restoreSheet">${icon('shield', 28)}<div class="body"><div class="title">Use my recovery sheet</div><div class="muted">If you don't have your other phone, or it was lost or reset.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="btn2" data-act="go" data-to="welcome">Back</button></main>`;
    case 'joinCode':
      return `<main class="screen"><h1>Type the code from your other phone</h1>
        <p>On your other phone: <strong>More → Settings → Phones and tablets → Add a phone or tablet</strong>. It shows 8 letters and numbers.</p>
        <input id="code" class="input" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" placeholder="For example K7M2 9QXP" value="${esc(st.codeText || '')}" aria-label="Code from your other phone">
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="claim">Continue</button>
        ${canScan() ? '<button class="btn2" data-act="scan" data-for="code">Scan the QR code instead</button>' : ''}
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
    case 'money': return withMenu('Money', 'money', moneyHtml(), 'more');
    case 'paycheck': return withMenu('I got paid', 'money', paycheckHtml(), 'money');
    case 'billPay': return withMenu('Paid', 'bill', billPayHtml(), 'money');
    case 'billEdit': return withMenu(st.bdraft?.id ? 'Change bill' : 'Add a bill', 'bill', billEditHtml(), 'money');
    case 'cardEdit': return withMenu(st.kdraft?.id ? 'Change card' : 'Add a card', 'money', cardEditHtml(), 'money');
    case 'tithes': return withMenu('Tithes', 'tithe', tithesHtml(), 'more');
    case 'titheStart': return withMenu('Start your tithes', 'tithe', titheStartHtml(), 'tithes');
    case 'titheExp': return withMenu('Second tithe expense', 'tithe', titheExpHtml(), st.texp?.back || 'tithes');
    case 'titheHistory': return withMenu('Second tithe', 'tithe', titheHistoryHtml(), 'tithes');
    case 'tithePlan': return withMenu('Holy day plan', 'tithe', tithePlanHtml(), 'tithes');
    case 'feastPlan': return withMenu('Feast plan', 'tithe', feastPlanHtml(), 'tithePlan');
    case 'titheAmt': return withMenu('Plan', 'tithe', titheAmtHtml(), st.tamt?.k === 'feastTotal' ? 'feastPlan' : 'tithePlan');
    case 'catEdit': return withMenu(st.tcat?.id ? 'Change category' : 'Add a category', 'tithe', catEditHtml(), 'feastPlan');
    case 'more': return withMenu('More', 'grid', moreHtml());
    case 'food': return withMenu('Food', 'cart', foodHtml(), 'more');
    case 'gItem': return withMenu((st.gItems || []).find((x) => x.id === st.gItemId)?.data.name || 'Item', 'cart', gItemHtml(), 'food');
    case 'gStore': return withMenu(grocery.chainName(st.gStoreId), 'cart', gStoreHtml(), 'food');
    case 'gAddStore': return withMenu('Add a store', 'cart', gAddStoreHtml(), 'food');
    case 'recipe': return withMenu(recipeById(st.recipeId)?.data.title || 'Recipe', 'book', recipeHtml(), 'food');
    case 'recipeList': return withMenu('Add to my list', 'cart', recipeListToAddHtml(), 'recipe');
    case 'recipeEdit': return withMenu(st.rDraft?.id ? 'Edit recipe' : ({ link: 'From a link', photo: 'From a photo', type: 'Type it' })[st.rDraft?.mode] || 'Add a recipe', 'book', recipeEditHtml(), null);
    case 'dessertLink': return withMenu('Link a recipe', 'cake', dessertLinkHtml(), 'desserts');
    case 'birthdays': return withMenu('Birthdays', 'gift', birthdaysHtml(), 'more');
    case 'bdayEdit': return withMenu(st.bday?.id ? 'Change birthday' : 'Add a birthday', 'gift', bdayEditHtml(), 'birthdays');
    case 'bible': return withMenu('Bible study', 'book', bibleHtml(), 'more');
    case 'desserts': return withMenu('Desserts', 'cake', dessertsHtml(), 'more');
    case 'dessertLog': return withMenu('Log a dessert', 'cake', dessertLogHtml(), 'desserts');
    case 'spending': return withMenu('Spending by event', 'money', spendingHtml(), 'money');
    case 'expAdd': return withMenu('Add an expense', 'money', expAddHtml(), null);
    case 'labAdd': return withMenu('Add lab results', 'heart', labAddHtml(), st.lab?.reading ? null : 'health');
    case 'labPrint': return withMenu('Lab results', 'heart', labPrintHtml(), 'health');
    case 'procEdit': return withMenu(st.proc?.id ? 'Change' : 'Add a past surgery', 'heart', procEditHtml(), 'health');
    case 'visitPrint': return withMenu(st.printMode === 'history' ? 'My medical history' : 'My visits', 'heart', visitPrintHtml(), 'health');
    case 'fileView': return withMenu(st.fileView?.kind === 'pdf' ? 'Report' : 'Photo', 'list', fileViewHtml(), st.fileView?.back || 'today');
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
    case 'removeSheet': return withMenu('Remove a phone', 'phone', removeSheetHtml(), 'devices');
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
    ${canScan() ? '<button class="btn2" data-act="scan" data-for="rk">Scan the QR code on my sheet</button>' : ''}`;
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
      <p>Scan this QR code using its camera or a dedicated QR app, and tap the link. Or open Chrome, go to <strong>${esc(location.host)}</strong>, tap <strong>I already use Lifehack</strong>, then <strong>My other phone is here</strong>, and type the code.</p>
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

// Remove, the first time on a phone with no lock-only key for her sheet (Session 2 step 9).
function removeSheetHtml() {
  const name = st.removing?.name || 'this phone';
  return `<main class="screen"><h2>Scan your recovery sheet once</h2>
    <p>Removing ${esc(name)} locks your information with a new key. Your recovery sheet has to open the new key too, so scan it now. You only do this once.</p>
    ${sheetInput()}
    <button class="btn main" data-act="removeSheetGo">Remove ${esc(name)}</button>
    <button class="btn2" data-act="go" data-to="devices">Cancel</button></main>`;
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
      ${qrSvg(account.sheetQrText(st.recoveryText), 'Recovery key as a QR code')}
      <p class="small center">A new phone can scan this QR code instead of typing the letters.</p>
      <p class="small">Printed ${esc(longDate(today()))}. If you lose every phone, this is the only way to get your money and health records back. Keep it in your file drawer, and give Jen a copy. Never read it to anyone on the phone.</p></div>
    <p class="small muted noprint">If you close Lifehack before printing, this sheet shows again the next time you open it.</p>
    <button class="btn main noprint" data-act="print">Print this sheet</button>
    <button class="btn2 noprint" data-act="recoveryDone">I printed it or wrote it down</button></main>`;
}

// Header bar, the screen, and the 5-button menu (Today · Calendar · Add · Health · More).
function withMenu(title, ic, inner, backTo) {
  const tab = (id, label, name) => {
    const under = ['settings', 'work', 'timeoff', 'ptoSetup', 'ptoAdd', 'preset', 'pay', 'devices', 'addDevice', 'invite', 'approve', 'approved', 'testSheet', 'removeSheet', 'reminders', 'tz', 'contacts', 'contact', 'herPhones', 'activity', 'money', 'paycheck', 'billPay', 'billEdit', 'cardEdit', 'tithes', 'titheStart', 'titheHistory', 'tithePlan', 'feastPlan', 'titheAmt', 'catEdit', ...RECORD_SCREENS, ...FOOD_SCREENS];
    const on = st.screen === id || (id === 'more' && under.includes(st.screen)) || (id === 'health' && ['reading', 'healthSetup', 'medEdit', 'medPrint', ...HEALTH_SCREENS].includes(st.screen)) || (id === 'health' && st.screen === 'fileView' && st.fileView?.back === 'health') || (id === 'calendar' && ['event', 'expAdd'].includes(st.screen)) || (id === 'calendar' && st.screen === 'fileView' && st.fileView?.back === 'event') || (id === 'more' && st.screen === 'fileView' && ['spending', 'recipe'].includes(st.fileView?.back)) || (id === 'health' && st.screen === 'contactEdit' && st.cReturn === 'health') || (id === 'more' && st.screen === 'titheExp' && st.texp?.back !== 'calendar' && st.texp?.back !== 'today') || (id === 'calendar' && st.screen === 'titheExp' && st.texp?.back === 'calendar') || (id === 'today' && st.screen === 'titheExp' && st.texp?.back === 'today') || (id === 'add' && (st.screen === 'edit' || (st.screen === 'contactEdit' && st.cReturn === 'edit'))) || (id === 'more' && st.screen === 'contactEdit' && st.cReturn !== 'edit' && st.cReturn !== 'health');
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
    ${newTitheYearHtml()}
    ${askHtml(iso)}
    ${depositPromptsHtml()}
    ${holyEveQuestion()}
    ${workCardHtml(iso)}
    ${comingUpHtml(iso)}
    <div class="grid2">
      <button class="icard" data-act="go" data-to="calendar">${icon('calendar', 28)}<div class="title">Calendar</div><div class="muted">See the whole month</div></button>
      ${billsCardHtml()}
      ${healthCardHtml()}
      ${titheCardHtml()}
    </div>
    ${bibleBarHtml()}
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
    ${holyEveQuestion()}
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

const shortDay = shortDate; // 'Sat 11/28/2026'

// ---------- pay schedule (her setup) ----------
// She picks how often and which day, and taps her last paycheck date. Paydays are worked out.
function payHtml() {
  const base = st.settings.pay || { frequency: 'biweekly', weekend: 'before', days: [1, 15], day: 1 };
  const d = st.payDraft || (st.payDraft = { ...base, days: [...(base.days || [1, 15])], day: base.day ?? 1, weekend: base.weekend || 'before', deposits: (base.deposits || []).map((x) => ({ ...x })) });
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
    ${depositsFormHtml(d)}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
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
      if (b.dataset.mode) st.printMode = b.dataset.mode;
      if (st.screen === 'fileView' && st.fileView?.url) URL.revokeObjectURL(st.fileView.url);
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
      await account.sheetPrinted();
      st.recoveryText = '';
      if (st.sheetReprint) { st.sheetReprint = false; const back = st.sheetBack || 'settings'; st.sheetBack = null; return set({ screen: back }); }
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
      const text = await scanQr(b.dataset.for === 'rk' ? 'Point the camera at the QR code on your recovery sheet.' : 'Point the camera at the QR code on your other phone.');
      if (!text) return;
      if (b.dataset.for === 'code') st.codeText = /#pair=([A-Za-z0-9]+)/.exec(text)?.[1] || text;
      else { try { st.rkText = account.readSheet(text) && text.replace(/^LIFEHACK-RECOVERY:/, '').match(/.{1,4}/g).join(' '); } catch { return set({ msg: "That QR code isn't a Lifehack recovery sheet." }); } }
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
      const d = (st.devices || []).find((x) => x.id === b.dataset.id);
      if (!d) return;
      // A helper still in the 24-hour wait never got the key: Cancel signs it out, nothing more.
      if (d.keyAvailableAt > Date.now()) {
        if (!confirm(`Cancel ${d.name}? It stops syncing and can't open Lifehack unless you add it again.`)) return;
        try { await busy(() => account.cancelDevice(d.id)); toast('Cancelled.'); } catch (err) { toast(serverError(err)); }
        return openDevices();
      }
      if (!confirm(`Remove ${d.name}? It stops syncing, and anything you add from now on is locked with a new key it doesn't have.`)) return;
      return removeWithNewKey(d);
    }
    if (act === 'removeSheetGo') {
      if (!(st.rkText || '').trim()) return set({ msg: 'Scan the QR code on your sheet, or type its letters and numbers.', msgOk: false });
      return removeWithNewKey(st.removing, st.rkText);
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
        return set({ screen: 'recovery', recoveryText: text, sheetReprint: true, sheetBack: 'settings' });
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
    if (act.startsWith('dep') && st.payDraft) {
      const list = st.payDraft.deposits, i = Number(b.dataset.i);
      if (act === 'depSplit') list.push({ id: 'acct1', name: 'Account 1', daysBefore: 0, fixed: '' }, { id: 'acct2', name: 'Account 2', daysBefore: 0, fixed: null });
      if (act === 'depAdd') { const n = Math.max(0, ...list.map((x) => Number(/\d+$/.exec(x.id)?.[0] || 0))) + 1; list.splice(list.length - 1, 0, { id: 'acct' + n, name: 'Account ' + n, daysBefore: 0, fixed: '' }); }
      if (act === 'depRemove') { list.splice(i, 1); if (list.length === 1) { list[0].fixed = null; if (!list[0].daysBefore) list.length = 0; } }
      if (act === 'depWhen') list[i].daysBefore = Number(b.dataset.v);
      if (act === 'depKind') { if (b.dataset.v === 'rest') list.forEach((x, j) => { if (j === i) x.fixed = null; else if (x.fixed == null) x.fixed = ''; }); else list[i].fixed = list[i].fixed ?? ''; }
      return set({ msg: '' });
    }
    if (act === 'paySave' || act === 'payLater') {
      if (act === 'paySave') {
        const { frequency, lastPaid, days, day, weekend } = st.payDraft, dep = cleanDeposits(st.payDraft.deposits);
        if (dep.error) return set({ msg: dep.error });
        const was = st.settings.pay, same = was && JSON.stringify(was.deposits || []) === JSON.stringify(dep.deposits) && was.frequency === frequency && was.lastPaid === lastPaid;
        st.settings.pay = { frequency, lastPaid, days, day, weekend, deposits: dep.deposits, since: same ? was.since || today() : today() }; await store.saveSettings(st.settings); toast('Pay schedule saved.');
      }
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
    if (await moneyAction(act, b)) return;
    if (await titheAction(act, b)) return;
    if (await recordsAction(act, b)) return;
    if (await foodAction(act, b)) return;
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
  if (e.target.dataset.bf && st.bdraft && e.target.tagName !== 'SELECT' && e.target.type !== 'checkbox' && e.target.type !== 'date') st.bdraft[e.target.dataset.bf] = e.target.value;
  if (e.target.dataset.kf && st.kdraft && e.target.tagName !== 'SELECT' && e.target.type !== 'date') st.kdraft[e.target.dataset.kf] = e.target.value;
  if (e.target.dataset.df && st.payDraft) st.payDraft.deposits[Number(e.target.dataset.i)][e.target.dataset.df] = e.target.value;
  if (e.target.dataset.tsf && st.tstart) st.tstart[e.target.dataset.tsf] = e.target.value;
  if (e.target.dataset.tef && st.texp) st.texp[e.target.dataset.tef] = e.target.value;
  if (e.target.dataset.tcf && st.tcat) st.tcat[e.target.dataset.tcf] = e.target.value;
  if (e.target.id === 'poOwn' && st.po) st.po.own = e.target.value.replace(/[^\d.]/g, '');
  const ds = e.target.dataset;
  if (ds.yf && st.bday && e.target.type !== 'date') st.bday[ds.yf] = e.target.value;
  if (ds.pr && st.proc) st.proc[ds.pr] = e.target.value;
  if (ds.lf && st.lab && e.target.type !== 'date') st.lab[ds.lf] = e.target.value;
  if (ds.lv && st.lab) st.lab.vals[ds.lv] = e.target.value;
  if (ds.lr && st.lab) st.lab.ranges[ds.lr] = e.target.value;
  if (ds.le && st.lab) st.lab.extra[Number(ds.i)][ds.le] = e.target.value;
  if (ds.lread && st.lab?.read) { const x = st.lab.read[Number(ds.lread)]; x.value = e.target.value; x.check = ''; }
  if (ds.lreadr && st.lab?.read) st.lab.read[Number(ds.lreadr)].range = e.target.value;
  if (ds.ef && st.exp) st.exp[ds.ef] = e.target.value;
  if (ds.df6 && st.dlog && e.target.type !== 'date') st.dlog[ds.df6] = e.target.value;
  if (e.target.id === 'labSearch' && st.lab) { st.lab.search = e.target.value; const box = document.getElementById('labFound'); if (box) box.innerHTML = labFoundHtml(); }
  if (e.target.id === 'gItem') { st.gText = e.target.value; const box = document.getElementById('gSuggest'); if (box) box.innerHTML = gSuggestHtml(); }
  if (e.target.id === 'rSearch') { st.rSearch = e.target.value; const box = document.getElementById('rList'); if (box) box.innerHTML = recipeListHtml(recipes.searchRecipes(st.recipes || [], st.rSearch)); }
  if (e.target.id === 'rUrl' && st.rDraft) st.rDraft.url = e.target.value;
  if (ds.rf && st.rDraft) st.rDraft[ds.rf] = e.target.value;
  if (e.target.id === 'csearch') { st.contactSearch = e.target.value; const list = document.getElementById('clist'); if (list) list.innerHTML = contactListHtml(); }
});

// Enter in Add an item adds it, like tapping Add.
root.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'gItem') { e.preventDefault(); root.querySelector('[data-act="gAdd"]')?.click(); }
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
  if (e.target.dataset.bf && st.bdraft && (e.target.tagName === 'SELECT' || e.target.type === 'checkbox' || e.target.type === 'date')) {
    st.bdraft[e.target.dataset.bf] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    return render();
  }
  if (e.target.dataset.kf && st.kdraft && (e.target.tagName === 'SELECT' || e.target.type === 'date')) { st.kdraft[e.target.dataset.kf] = e.target.value; return render(); }
  if (id === 'poOwn' && st.po) return render();
  const ds = e.target.dataset;
  if (e.target.type === 'date' && ((ds.yf && st.bday) || (ds.lf && st.lab) || (ds.df6 && st.dlog))) {
    const o = ds.yf ? st.bday : ds.lf ? st.lab : st.dlog;
    o[ds.yf || ds.lf || ds.df6] = e.target.value;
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
// `files`: photos or reports of something deleted. They stay until the Undo is gone (it times
// out, another Undo replaces it, or the phone locks), then they're removed (Session 3 step 13).
// They're listed on the phone meanwhile, so a phone closed during the Undo removes them next time.
function offerUndo(text, fn, { files = [] } = {}) {
  dropUndo();
  st.undo = { text, fn, files };
  if (files.length) store.holdFiles(files);
  st.undoT = setTimeout(() => { dropUndo(); render(); }, 7000);
  render();
}
// The Undo bar goes without being used: its photos are removed.
function dropUndo() {
  clearTimeout(st.undoT);
  const u = st.undo;
  st.undo = null;
  if (u?.files?.length) store.releaseFiles(u.files, { remove: true });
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

// Bills due on a day, from their next due date on (Phase 4). Tapping one opens Money.
const billsOn = (from, to) => money.dueByDay(payList(), from, to);
function billEvRow(iso, p, showDay = false) {
  const e = money.expected(p);
  return `<button class="evrow" data-act="go" data-to="money"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Bill</span>
    <span class="what">${esc(p.name)} due<div class="muted small" style="font-weight:400">${e.about ? 'about ' : ''}${esc(usd(e.amount))}${iso < today() ? ' · past due' : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`;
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
  const bills = billsOn(iso, addDays(iso, 6));
  const holy = [];
  for (let d = iso; d <= addDays(iso, 6); d = addDays(d, 1)) { for (const h of holyOn(d)) holy.push({ holy: h, date: d, time: '' }); for (const b of bdaysOn(d)) holy.push({ bday: b, date: d, time: '' }); }
  const all = [...holy, ...expand(st.events, iso, addDays(iso, 6)).filter((o) => o.status !== 'cancelled'),
    ...Object.entries(bills).flatMap(([date, ps]) => ps.map((p) => ({ bill: p, date, time: '' })))]
    .sort((a, b) => a.date.localeCompare(b.date) || ((a.holy || a.bill || a.bday) ? -1 : 0) || ((b.holy || b.bill || b.bday) ? 1 : 0));
  const list = all.slice(0, 8), open = !!st.comingOpen;
  const count = all.length ? `${all.length} item${all.length === 1 ? '' : 's'} over the next seven days` : 'Nothing over the next seven days';
  return `<section class="card"><button class="foldrow" data-act="comingToggle" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">Coming up</span><strong>${count}</strong></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? `<div style="margin-top:0.4rem">${list.map((o) => (o.holy ? holyEvRow(o.date, o.holy, true) : o.bday ? bdayEvRow(o.date, o.bday, true) : o.bill ? billEvRow(o.date, o.bill, true) : evRow(o, true))).join('')}${all.length > list.length ? `<p class="muted small">And ${all.length - list.length} more on the calendar.</p>` : ''}</div>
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
  const items = expand(st.events, days[0], days[6]), bills = billsOn(days[0], days[6]);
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
      ${list.length || bills[iso] || holyOn(iso).length || bdaysOn(iso).length ? holyOn(iso).map((h) => holyEvRow(iso, h)).join('') + bdaysOn(iso).map((x) => bdayEvRow(iso, x)).join('') + (bills[iso] || []).map((p) => billEvRow(iso, p)).join('') + list.map((o) => evRow(o)).join('') : '<p class="muted small" style="margin:0.3rem 0 0">Nothing</p>'}</section>`;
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
  const bills = billsOn(first, last);
  for (const [iso, ps] of Object.entries(bills)) count[iso] = (count[iso] || 0) + ps.length;
  for (let d = first; d <= last; d = addDays(d, 1)) { const n = holyOn(d).length + bdaysOn(d).length; if (n) count[d] = (count[d] || 0) + n; }
  const DOW = [['S', 'Sunday'], ['M', 'Monday'], ['T', 'Tuesday'], ['W', 'Wednesday'], ['T', 'Thursday'], ['F', 'Friday'], ['S', 'Saturday']];
  let cells = DOW.map(([a, l]) => `<div class="dow" aria-label="${l}">${a}</div>`).join('');
  cells += '<span class="blank"></span>'.repeat(weekday(first));
  for (let d = 1; d <= dim; d++) {
    const iso = `${m}-${String(d).padStart(2, '0')}`, n = count[iso] || 0;
    cells += `<button class="${iso === t ? 'today' : ''}" data-act="calDay" data-d="${iso}" aria-pressed="${iso === sel}" aria-label="${esc(longDate(iso))}${n ? `, ${n} item${n > 1 ? 's' : ''}` : ''}"><span class="num">${d}</span>${n ? '<span class="dot"></span>' : '<span style="height:0.4rem"></span>'}</button>`;
  }
  const day = expand(st.events, sel, sel), dayBills = billsOn(sel, sel)[sel] || [], dayHoly = holyOn(sel), dayBdays = bdaysOn(sel);
  return `<main class="screen">${viewToggle()}
    <section class="card stack"><div class="monthnav"><button class="btn2" data-act="calMonth" data-n="-1" aria-label="Previous month">${icon('back')}</button><h2>${esc(monthTitle(m))}</h2><button class="btn2" data-act="calMonth" data-n="1" aria-label="Next month">${icon('chevron')}</button></div>
      <div class="month">${cells}</div>
      ${m !== t.slice(0, 7) || sel !== t ? '<button class="btn2" data-act="calToday">Back to today</button>' : ''}</section>
    <section class="card"><p class="label">${esc(longDate(sel))}</p>${day.length || dayBills.length || dayHoly.length || dayBdays.length ? dayHoly.map((h) => holyEvRow(sel, h)).join('') + dayBdays.map((x) => bdayEvRow(sel, x)).join('') + dayBills.map((p) => billEvRow(sel, p)).join('') + day.map((o) => evRow(o)).join('') : '<p class="muted">Nothing on this day.</p>'}</section>
    ${!canEdit() ? '' : `<button class="btn main" data-act="addOn" data-d="${sel}">${icon('plus', 24)} ${sel === t ? 'Add for today' : 'Add on ' + esc(shortDay(sel))}</button>`}
  </main>`;
}

function addHtml() {
  return `<main class="screen"><h2>What are you adding?</h2>
    ${KINDS.map((k) => `<button class="icard" data-act="addKind" data-k="${k.id}">${icon(KIND_ICON[k.id], 28)}<div class="body"><div class="title">${esc(k.label)}</div><div class="muted">${esc(k.hint)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
    <p class="small muted">Adding on ${esc(longDate(st.addDate || today()))}. You can change the day next.</p>
    <button class="icard" data-act="addBirthday">${icon('gift', 28)}<div class="body"><div class="title">Birthday</div><div class="muted">Shows every year, with the age they turn</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="dessertLogOpen">${icon('cake', 28)}<div class="body"><div class="title">Dessert delivered</div><div class="muted">A dessert you took next door</div></div><span class="chev">${icon('chevron')}</span></button>
    <p class="small muted">Bills and cards are added in More → Money.</p></main>`;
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
  const costs = eventExpensesHtml(r.id, date, ev.title);
  if (!canEdit()) return `<main class="screen">${head}${costs}<p class="small muted">${VIEW_ONLY}</p></main>`;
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
  return `<main class="screen">${head}${acts}${costs}<button class="btn2" data-act="editEvent">Change${ev.repeat ? ' (every one)' : ''}</button>${del}</main>`;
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
    case 'undo': { const u = st.undo; st.undo = null; clearTimeout(st.undoT); if (u) { await u.fn(); if (u.files?.length) await store.releaseFiles(u.files, { remove: false }); } render(); return true; }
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
  const list = [...buildReminders(st.events, today(), tz), ...meds.buildRefillReminders(st.meds || [], today(), tz), ...birthdays.birthdayReminders(st.bdays || [], today(), tz)].sort((a, b) => a.at - b.at).slice(0, 300);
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
    case 'openContact': st.contactId = b.dataset.id; st.contactBack = st.screen === 'event' ? 'event' : st.screen === 'health' ? 'health' : 'contacts'; set({ screen: 'contact' }); return true;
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
    case 'cancelContact': { const back = st.cReturn; st.cdraft = null; set({ screen: back === 'edit' ? 'edit' : back === 'contact' ? 'contact' : back === 'health' ? 'health' : 'contacts', msg: '' }); return true; }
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
      if (back === 'health') { st.htab = 'history'; return set({ screen: 'health', msg: '' }), true; }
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
const SCREEN_WORDS = { today: 'Today', calendar: 'Calendar', add: 'Add', edit: 'Adding or changing an item', event: 'An item on the calendar', more: 'More', settings: 'Settings', work: 'Work', timeoff: 'Time off', ptoSetup: 'Setting up time off', ptoAdd: 'Adding time off', preset: 'A work schedule', pay: 'Pay schedule', devices: 'Phones and tablets', reminders: 'Reminders', tz: 'Time zone', contacts: 'Contacts', contact: 'A contact', contactEdit: 'Adding or changing a contact', lock: 'Lock screen', testSheet: 'Test my recovery sheet', removeSheet: 'Removing a phone', health: 'Health', reading: 'Adding a blood sugar reading', healthSetup: 'Blood sugar numbers', medEdit: 'A medicine', medPrint: 'Printing her medicine list', activity: 'Activity', herPhones: 'Her phones', money: 'Money', paycheck: 'I got paid', billPay: 'Marking a bill paid', billEdit: 'Adding or changing a bill', cardEdit: 'Adding or changing a card', tithes: 'Tithes', titheStart: 'Starting her tithes', titheExp: 'Adding a second tithe expense', titheHistory: 'Second tithe', tithePlan: 'Holy day plan', feastPlan: 'Feast plan', titheAmt: 'Holy day plan', catEdit: 'A Feast category', food: 'Food', gItem: 'A grocery item', gStore: 'A grocery store', gAddStore: 'Adding a store', recipe: 'A recipe', recipeList: 'Adding a recipe to the list', recipeEdit: 'Adding or changing a recipe', dessertLink: 'Linking a dessert recipe' };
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
// Records sync set aside on this phone (Session 1 step 3): too big, refused, or not opening
// yet. Only their kind and why go in the log, and so to the helper's Her phones screen.
async function noteHeld(held) {
  if (JSON.stringify(held) === JSON.stringify((await store.getMeta('held')) || [])) return;
  await store.setMeta('held', held);
  await store.setMeta('problemsDirty', true);
  flushProblems();
}
async function flushProblems() {
  try {
    if (!store.isUnlocked() || st.helper || !(await store.getMeta('problemsDirty'))) return;
    const id = await store.getMeta('serverDeviceId');
    if (!id) return;
    await store.put('problems', { deviceId: id, version: APP_VERSION, entries: (await store.getMeta('problems')) || [], held: (await store.getMeta('held')) || [] }, { id: 'problems-' + id });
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
    st.her = { devices: devices.filter((d) => d.kind === 'owner'), status, help: help.requests || [], problems: Object.fromEntries(problems.map((p) => [p.data.deviceId, p.data.entries || []])), held: Object.fromEntries(problems.map((p) => [p.data.deviceId, p.data.held || []])), at: Date.now(), error: '' };
  } catch (e) { st.her = { ...(st.her || {}), error: serverError(e) }; }
  if (['herPhones', 'today'].includes(st.screen)) render();
}
// What sync set aside on one of her phones, in words: "A lab report is too big to sync."
function heldHtml(list) {
  if (!list.length) return '';
  const lines = heldLines(list);
  return `<div class="note small" style="margin:0"><strong>Not syncing from this phone</strong>
    ${lines.map((t) => `<div>${esc(t)}</div>`).join('')}
    <div>Everything else on it keeps syncing. Ask Claude to look.</div></div>`;
}
const STALE = 48 * 3600 * 1000;
const herTrouble = (h) => (h?.devices || []).filter((d) => !d.lastSyncAt || Date.now() - d.lastSyncAt > STALE || (h.held?.[d.id] || []).length || (d.pushErrorAt && Date.now() - d.pushErrorAt < 7 * 24 * 3600 * 1000));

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
      ${heldHtml((h.held || {})[d.id] || [])}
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
    <section class="card"><p class="label">Holy days</p><p class="small" style="margin:0">Lifehack has COGWA's published dates through ${esc(PUBLISHED_THROUGH)}. Later years are worked out and marked "estimated". When COGWA publishes ${esc(PUBLISHED_THROUGH + 1)}, ask Claude to copy them in.</p></section>
    <button class="icard" data-act="reminders">${icon('bell', 28)}<div class="body"><div class="title">Alerts on this phone</div><div class="muted">${st.remindersOn ? 'On: you hear when her phone stops syncing or misses a reminder' : 'Off. Turn them on to hear when something breaks.'}</div></div><span class="chev">${icon('chevron')}</span></button>
    <p class="small muted">Updated ${esc(when(h.at))}.</p>
    <button class="btn2" data-act="herPhones">Check again</button>
  </main>`;
}

// ---------- Phase 3: Health (blood sugar and medications) ----------
// Health opens with a 4-way toggle at the top (Blood sugar, Medications, Lab results, History),
// so nothing is more than one tap away. Lab results and History are Phase 6 (below).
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
  const body = st.htab === 'sugar' ? sugarHtml() : st.htab === 'meds' ? medsHtml() : st.htab === 'labs' ? labsHtml() : historyHtml();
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

// ---------- Phase 4: Money (Fix 8) ----------
// Bills and card payments, marked Paid by hand (no autopay, no bill reminders), what's due
// before her money comes, "I got paid" with both tithes and what's left, the payoff calculator
// and which card to use. Her paycheck can land in more than one account on different days
// (Settings → Pay schedule → Where it goes): each account has its own "until" window, each
// bill says which account pays it, and the paycheck is saved once every deposit is in.
const { usd, usd2 } = money;
const paycheckId = (payday) => 'paycheck-' + payday; // one record per payday, so her phones agree
async function loadMoney() {
  st.bills = await store.all('bills');
  st.cards = (await store.all('accounts')).filter((r) => r.data.kind === 'card');
  st.paychecks = {};
  for (const r of await store.all('paychecks')) st.paychecks[r.data.payday] = r.data;
}
const payList = () => money.payables(st.bills || [], st.cards || []);
const payById = (id) => payList().find((p) => p.id === id);
const multiAccounts = () => depositsOf(st.settings.pay).length > 1;

// Each account's pay period: from today to the day before its next money (or the one after).
function accountPeriods(ahead = false) {
  const s = st.settings.pay, t = today(), all = payList();
  if (!s) {
    const end = addDays(t, 13);
    return [{ d: null, from: t, end, arrive: null, ...money.period(all, { from: t, end, paidSince: addDays(t, -14), current: true }) }];
  }
  return depositsOf(s).map((d) => {
    const a = arrivals(s, d, t);
    if (!a.next) return null;
    const list = all.filter((p) => depositFor(s, p.record.accountId).id === d.id);
    if (!ahead) return { d, from: t, end: addDays(a.next.day, -1), arrive: a.next, ...money.period(list, { from: t, end: addDays(a.next.day, -1), paidSince: a.last?.day || addDays(t, -14), current: true }) };
    const b = arrivals(s, d, a.next.day);
    return { d, from: a.next.day, end: addDays(b.next.day, -1), arrive: b.next, ...money.period(list, { from: a.next.day, end: addDays(b.next.day, -1), current: false }) };
  }).filter(Boolean);
}
const stillDue = (periods) => periods.reduce((t, x) => t + x.still, 0);

function billRowHtml(r, { ahead = false } = {}) {
  const p = r.p, late = r.state === 'late';
  const amt = `${r.about ? 'about ' : ''}${usd(r.amount)}${p.card && !p.planned && r.state !== 'paid' ? ' minimum' : ''}`;
  const pill = r.state === 'paid' ? `<span class="pill paid">Paid ${esc(mdyShort(r.date))}</span> <span class="muted small">next due ${esc(mdyShort(p.nextDue))}</span>`
    : `<span class="pill ${late ? 'late' : 'due'}">Due ${esc(mdyShort(r.date))}</span>`;
  const canPay = !ahead && r.state !== 'paid' && r.date === p.nextDue && canEdit();
  return `<div class="billrow"><div class="body"><div class="title">${esc(p.name)}</div><div class="muted money">${esc(amt)}${late ? ` · <span style="color:var(--amber)">was due ${esc(shortDay(r.date))}</span>` : ''}</div><div>${pill}</div></div>
    ${canPay ? `<button class="btn" data-act="billPaid" data-id="${esc(p.id)}">Mark paid</button>` : ''}</div>`;
}

function periodTitle(x, ahead) {
  if (!x.d) return 'Next 2 weeks';
  const days = daysBetween(today(), x.arrive.day), n = ahead ? '' : ` (${days} day${days === 1 ? '' : 's'})`;
  if (multiAccounts()) return `${x.d.name} · until its money comes ${shortDay(x.arrive.day)}${n}`;
  if (x.d.daysBefore) return `Until your money comes ${shortDay(x.arrive.day)}${n}`;
  return `Until payday ${shortDay(x.arrive.payday)}${n}`;
}

function moneyHtml() {
  const s = st.settings.pay, ahead = !!st.moneyAhead, periods = accountPeriods(ahead), cur = ahead ? accountPeriods(false) : periods;
  const cards = periods.map((x) => `<section class="card stack"><p class="label">${ahead ? 'Next pay period · ' : ''}${esc(periodTitle(x, ahead))}</p>
      ${ahead ? `<div class="muted small">${esc(shortDay(x.from))} to ${esc(shortDay(x.end))}</div>` : ''}
      <div class="kv"><span>Due</span><strong class="money">${usd(x.due)}</strong></div>
      ${ahead ? '' : `<div class="kv"><span>Paid</span><strong class="money">${usd(x.paid)}</strong></div>`}
      <div class="kv total"><span>Still due</span><span class="money">${usd(x.still)}</span></div>
      ${x.rows.length ? x.rows.map((r) => billRowHtml(r, { ahead })).join('') : '<p class="muted" style="margin:0">No bills due.</p>'}</section>`).join('');
  const later = money.afterPeriod(payList(), cur.flatMap((x) => x.rows), cur.reduce((m, x) => (x.end > m ? x.end : m), today()));
  const mine = [...(st.bills || []).map((r) => ({ r, t: 'bill' })), ...(st.cards || []).map((r) => ({ r, t: 'card' }))].sort((a, b) => a.r.data.name.localeCompare(b.r.data.name));
  return `<main class="screen">
    ${depositPromptsHtml()}
    ${s ? '' : `<button class="icard warn" data-act="go" data-to="pay">${icon('money', 28)}<div class="body"><div class="title">Set your pay schedule</div><div class="muted">Then Money shows what's due before payday.</div></div><span class="chev">${icon('chevron')}</span></button>`}
    ${cards}
    ${s ? `<button class="btn2" data-act="moneyAhead">${ahead ? 'Back to this pay period' : 'Next pay period'}</button>` : ''}
    ${canEdit() ? `<button class="btn main" data-act="gotPaid">${icon('money', 24)} I got paid</button>` : ''}
    ${!ahead && later.length ? `<section class="card"><p class="label">After payday</p>${later.map((p) => { const e = money.expected(p); return billRowHtml({ p, state: 'due', date: p.nextDue, amount: e.amount, about: e.about }, { ahead: true }); }).join('')}</section>` : ''}
    ${payoffHtml()}
    <button class="icard" data-act="go" data-to="spending">${icon('list', 28)}<div class="body"><div class="title">Spending by event</div><div class="muted">What each visit, trip and holy day cost, with receipts</div></div><span class="chev">${icon('chevron')}</span></button>
    <section class="card"><p class="label">My bills and cards</p>
      ${mine.length ? mine.map(({ r, t }) => { const d = r.data; return `<button class="evrow" data-act="${t === 'bill' ? 'billEdit' : 'cardEdit'}" data-id="${esc(r.id)}"><span class="what">${esc(d.name)}${t === 'card' && d.last4 ? ` ···${esc(d.last4)}` : ''}<div class="muted small" style="font-weight:400">${t === 'bill' ? `${esc(d.varies ? 'About ' + usd(d.amount) : usd(d.amount))} · ${esc(money.everyText(d.every))}` : `Card · ${esc(money.rateText(d))} · due on the ${esc(d.dueDay === -1 ? 'last day' : ordinal(d.dueDay))}`}${multiAccounts() ? ` · ${esc(depositFor(s, d.accountId).name)}` : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('')
        : '<p class="muted">No bills yet. Add each one once, with when it’s due, and Lifehack keeps the next due date.</p>'}
      ${canEdit() ? '<div class="row" style="margin-top:0.6rem"><button class="btn2" data-act="billNew">+ Add a bill</button><button class="btn2" data-act="cardNew">+ Add a card</button></div>' : ''}</section>
    <p class="muted small">These are your own numbers to help you plan, not financial advice. Nothing is marked paid unless you tap it, and bills never send reminders.</p>
  </main>`;
}
const ordinal = (d) => d + (['th', 'st', 'nd', 'rd'][(d % 100 > 10 && d % 100 < 14) ? 0 : d % 10] || 'th');

// Today's Bills card: still due before her money comes, and anything past due.
function billsCardHtml() {
  if (!payList().length) return `<button class="icard" data-act="go" data-to="money">${icon('bill', 28)}<div class="title">Bills</div><div class="muted">Add your bills in Money</div></button>`;
  const periods = accountPeriods(false), late = periods.flatMap((x) => x.rows).filter((r) => r.state === 'late').length;
  const first = periods.map((x) => x.arrive).filter(Boolean).sort((a, b) => a.day.localeCompare(b.day))[0];
  return `<button class="icard ${late ? 'warn' : ''}" data-act="go" data-to="money">${icon('bill', 28)}<div class="title">Bills</div><div><strong class="money">${usd(stillDue(periods))}</strong> still due</div>
    <div class="muted">${first ? `before payday ${esc(mdyShort(first.payday))}` : 'next 2 weeks'}</div>${late ? `<div class="bad">${late} past due</div>` : ''}</button>`;
}

// "It came" prompts, on the day each account's money should be in (Today and Money).
function depositPromptsHtml() {
  const s = st.settings.pay;
  if (!s || !canEdit()) return '';
  return depositsToMark(s, today(), st.paychecks).slice(0, 3).map((x) => {
    const d = x.deposit, plain = !s.deposits?.length;
    const q = plain ? 'Payday: how much did you take home?' : d.fixed != null ? `${d.name}: ${usd(d.fixed)} should be in ${dayInText(x.day)}.` : `${d.name}: how much came in ${dayInText(x.day)}?`;
    return `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${esc(q)}</strong><div class="small">For your ${esc(shortDay(x.payday))} paycheck</div></div>
      <div class="row"><button class="btn" data-act="depositCame" data-p="${x.payday}" data-d="${esc(d.id)}">${d.fixed != null ? 'It came' : 'Type it'}</button></div></section>`;
  }).join('');
}

// I got paid: each deposit, the take-home, both tithes, bills before the next money, what's left.
function paycheckHtml() {
  const s = st.settings.pay, pc = st.pc, deps = depositsOf(s), got = st.paychecks[pc.payday]?.deposits || {};
  const typing = deps.find((d) => d.id === pc.depId);
  const amountOf = (d) => (d.id === pc.depId ? Number(pc.pad || 0) : got[d.id]?.amount ?? null);
  const total = Math.round(deps.reduce((t, d) => t + (amountOf(d) || 0), 0) * 100) / 100;
  const waiting = deps.filter((d) => amountOf(d) == null);
  const periods = accountPeriods(false), bills = stillDue(periods);
  const v = money.paycheckView(total, bills);
  const next = s ? nextPayday(s, pc.payday > today() ? pc.payday : today()) : null; // the payday after this paycheck
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const billRows = st.pcOpen ? periods.flatMap((x) => x.rows.filter((r) => r.state !== 'paid').map((r) => `<div class="kv small"><span>${esc(r.p.name)}${multiAccounts() ? ` <span class="muted">· ${esc(x.d.name)}</span>` : ''}<br><span class="muted">${r.state === 'late' ? 'was due' : 'due'} ${esc(shortDay(r.date))}</span></span><span class="money">${r.about ? 'about ' : ''}${usd(r.amount)}</span></div>`)).join('') : '';
  return `<main class="screen">
    ${typing ? `<section class="card stack"><p class="label">${s?.deposits?.length ? esc(typing.name) + ': how much came in?' : 'Take-home pay'}</p><div class="amount money" aria-live="polite">${esc(usd2(Number(pc.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="pcPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      <p class="muted small" style="margin:0">Type what came in. It starts with last time's amount.</p></section>` : ''}
    <section class="card"><p class="label">Your ${esc(shortDay(pc.payday))} paycheck</p>
      ${deps.length > 1 ? deps.map((d) => { const a = amountOf(d); return `<div class="kv"><span>${esc(d.name)}${a == null ? ` <span class="muted small">· comes ${esc(shortDay(depositDay(pc.payday, d)))}</span>` : ''}</span><span class="money">${a == null ? '<span class="muted">waiting</span>' : usd2(a)}</span></div>`; }).join('') : ''}
      <div class="kv total"><span>Take-home pay</span><span class="money">${usd2(total)}</span></div>
      <div class="kv"><span>First tithe (10%)</span><span class="money">${usd2(v.first)}</span></div>
      <div class="kv"><span>Second tithe (10%)</span><span class="money">${usd2(v.second)}</span></div>
      <button class="foldrow kv" data-act="pcBills" aria-expanded="${!!st.pcOpen}" style="min-height:0"><span>Bills due before your next payday${next ? ` (${esc(mdyShort(next))})` : ''}</span><span class="money">${usd2(v.bills)}</span></button>
      ${billRows}
      <div class="kv total" style="${v.short ? 'color:var(--amber)' : ''}"><span>${v.short ? `${usd2(v.short)} more than this paycheck` : 'Left after tithes and bills'}</span><span class="money">${v.short ? '' : usd2(v.left)}</span></div></section>
    ${waiting.length ? `<p>Still waiting on ${esc(waiting.map((d) => d.name).join(' and '))}. Your tithes are saved once it's in.</p>` : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="pcSave" ${typing && !(Number(pc.pad) > 0) ? 'disabled' : ''}>${waiting.length ? `Save ${esc(typing?.name || '')}` : 'Record both tithes'}</button>
    <button class="btn2" data-act="go" data-to="money">Cancel</button>
    <p class="muted small">Estimates to help you plan. The bills stay Due until you mark each one Paid.</p></main>`;
}

// Mark paid for a bill that varies, or a card: how much, starting from last time or the minimum.
function billPayHtml() {
  const p = payById(st.bpay.id);
  if (!p) return '<main class="screen"><p>That bill is gone.</p></main>';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return `<main class="screen"><section class="card stack"><p class="label">${esc(p.name)} · due ${esc(shortDay(p.nextDue))}</p>
      <div class="amount money" aria-live="polite">${esc(usd2(Number(st.bpay.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="bpPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      <p class="muted small" style="margin:0">${p.card ? `How much you paid. The minimum is ${esc(usd(p.record.minPayment))}.` : 'How much you paid. It starts with last time’s amount.'}</p></section>
    <button class="btn main" data-act="bpSave" ${Number(st.bpay.pad) >= 0 && st.bpay.pad !== '' ? '' : 'disabled'}>Paid today</button>
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}

// ---- payoff calculator and which card ----
function payoffHtml() {
  if (!st.cards?.length) return '';
  const o = st.po ||= { amt: 1000, months: 6, own: '' };
  const amt = Number(o.own) > 0 ? Number(o.own) : o.amt;
  const ranked = money.rankCards(st.cards, amt, o.months, today());
  const pick = ranked.find((r) => r.id === o.card) || ranked[0];
  o.card = pick.id;
  const p = pick.plan, c = pick.card;
  const chips = (key, list) => list.map(([v, l]) => `<button class="chip" data-act="po" data-k="${key}" data-v="${esc(v)}" aria-pressed="${String(o[key]) === String(v) && !(key === 'amt' && Number(o.own) > 0)}">${esc(l)}</button>`).join('');
  const promoWarn = c.promoApr != null && c.promoEnds && c.promoEnds >= today() && !pick.covered;
  return `<section class="card stack"><p class="label">Payoff calculator</p>
    <div><strong>How much?</strong><div class="chips" style="margin-top:0.4rem">${chips('amt', [[500, '$500'], [1000, '$1,000'], [2500, '$2,500']])}</div>
      <input class="input" id="poOwn" inputmode="decimal" placeholder="Or type an amount" value="${esc(o.own)}" style="margin-top:0.4rem" aria-label="Amount"></div>
    <div><strong>On which card?</strong><div class="chips" style="margin-top:0.4rem">${chips('card', st.cards.map((r) => [r.id, `${r.data.name} · ${money.rateText(r.data)}`]))}</div></div>
    <div><strong>Pay it off in</strong><div class="chips" style="margin-top:0.4rem">${chips('months', [3, 6, 12, 18, 24].map((m) => [m, m + ' months']))}</div></div>
    <div class="kv total"><span>${usd2(p.payment)} a month</span><span class="small">paid off about ${esc(mdyShort(p.doneOn))}</span></div>
    <div class="kv"><span>Interest</span><span class="money">${usd2(p.interest)} total</span></div>
    ${promoWarn ? `<div class="note" style="margin:0">${esc(c.name)}'s ${esc(c.promoApr)}% ends ${esc(shortDay(c.promoEnds))}. About ${esc(usd(p.promoLeft || 0))} would be left then, and that gets charged interest.</div>` : ''}
    ${ranked.length ? `<div class="kv"><span>Best card for this</span><strong style="text-align:right">${esc(money.bestText(ranked, today()))}</strong></div>` : ''}
    <p class="muted small" style="margin:0">Estimates to help you decide, not financial advice. A card's real rate and rules are on its statement.</p></section>`;
}

// ---- adding and changing bills and cards ----
function accountPicker(field, value) {
  if (!multiAccounts()) return '';
  const s = st.settings.pay, cur = depositFor(s, value).id;
  return `<section class="card stack"><p class="label">Paid from</p><div class="chips">${depositsOf(s).map((d) => `<button class="chip" data-act="${field}" data-v="${esc(d.id)}" aria-pressed="${cur === d.id}">${esc(d.name)}</button>`).join('')}</div>
    <p class="small muted" style="margin:0">It counts against that account's money.</p></section>`;
}
function billEditHtml() {
  const d = st.bdraft;
  const field = (k, label, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-bf="${k}" value="${esc(d[k])}" autocomplete="off" ${attrs}></label>`;
  const payees = (st.contacts || []).filter((c) => c.data.kind !== 'person' || c.id === d.payeeId).sort((a, b) => a.data.name.localeCompare(b.data.name));
  return `<main class="screen">
    ${field('name', 'Name', 'placeholder="For example Electric"')}
    ${field('amount', d.varies ? 'About how much' : 'How much', 'inputmode="decimal" placeholder="For example 118"')}
    <label class="row check"><input type="checkbox" data-bf="varies" ${d.varies ? 'checked' : ''}> <span>The amount changes each time (like electric). Paid asks how much.</span></label>
    <section class="card stack"><p class="label">How often</p><div class="chips">${money.EVERY_CHOICES.map(([n, l]) => `<button class="chip" data-act="bEvery" data-v="${n}" aria-pressed="${Number(d.every) === n}">${l}</button>`).join('')}</div></section>
    <section class="card stack"><p class="label">Next due</p><input type="date" class="input" data-bf="nextDue" value="${esc(d.nextDue)}" aria-label="Next due">
      <p class="small muted" style="margin:0">After you mark it paid, the next due date moves forward by itself.</p></section>
    ${accountPicker('bAcct', d.accountId)}
    <label class="stack"><span class="label">Who it's paid to (optional)</span><select class="input" data-bf="payeeId"><option value="">${payees.length ? 'None' : 'Add them in Contacts first'}</option>${payees.map((c) => `<option value="${esc(c.id)}" ${c.id === d.payeeId ? 'selected' : ''}>${esc(c.data.name)}</option>`).join('')}</select></label>
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-bf="notes" rows="2" placeholder="For example Pay online or by phone">${esc(d.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="billSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="billDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}
function cardEditHtml() {
  const d = st.kdraft;
  const field = (k, label, attrs = '') => `<label class="stack" style="flex:1"><span class="label">${label}</span><input class="input" data-kf="${k}" value="${esc(d[k] ?? '')}" autocomplete="off" ${attrs}></label>`;
  const dayOpts = Array.from({ length: 28 }, (_, i) => i + 1).concat([-1]).map((n) => `<option value="${n}" ${n === Number(d.dueDay) ? 'selected' : ''}>${n === -1 ? 'Last day of the month' : 'The ' + ordinal(n)}</option>`).join('');
  return `<main class="screen">
    <div class="row" style="flex-wrap:nowrap">${field('name', 'Card name', 'placeholder="For example Discover"')}${field('last4', 'Last 4 numbers', 'inputmode="numeric" maxlength="4" style="max-width:8rem"')}</div>
    <p class="small muted" style="margin:0">Only the last 4 numbers, never the whole card number.</p>
    ${field('apr', 'Interest rate (APR %)', 'inputmode="decimal" placeholder="For example 24.99"')}
    <section class="card stack"><p class="label">A special rate (optional)</p><p class="small muted" style="margin:0">Like 0% for 12 months. Leave it empty if there isn't one.</p>
      <div class="row" style="flex-wrap:nowrap">${field('promoApr', 'Rate %', 'inputmode="decimal" placeholder="0"')}<label class="stack" style="flex:2"><span class="label">Ends</span><input type="date" class="input" data-kf="promoEnds" value="${esc(d.promoEnds)}" aria-label="Special rate ends"></label></div></section>
    <section class="card stack"><p class="label">Payment due each month on</p><select class="input" data-kf="dueDay" aria-label="Payment due day">${dayOpts}</select></section>
    <div class="row" style="flex-wrap:nowrap">${field('minPayment', 'Minimum payment', 'inputmode="decimal"')}${field('plannedPayment', 'I plan to pay (optional)', 'inputmode="decimal"')}</div>
    <p class="small muted" style="margin:0">Bills shows the minimum unless you type what you plan to pay.</p>
    ${accountPicker('kAcct', d.accountId)}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-kf="notes" rows="2">${esc(d.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="cardSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="cardDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}

async function savePaycheck(payday, depId, amount) {
  const pc = st.paychecks[payday] || { payday, deposits: {} };
  const before = st.paychecks[payday] ? structuredClone(st.paychecks[payday]) : null;
  const next = { ...pc, deposits: { ...pc.deposits, [depId]: { amount: Math.round(amount * 100) / 100, on: today() } } };
  const tot = paycheckTotal(st.settings.pay, next);
  if (tot.complete) { next.total = tot.total; next.recordedOn = today(); }
  await store.put('paychecks', next, { id: paycheckId(payday), date: payday });
  st.paychecks[payday] = next;
  return { before, tot };
}
async function undoPaycheck(payday, before) {
  if (before) { await store.put('paychecks', before, { id: paycheckId(payday), date: payday }); st.paychecks[payday] = before; }
  else { await store.remove(paycheckId(payday)); delete st.paychecks[payday]; }
}
// Last time's amount for an account: what she typed for its last paycheck.
function lastDeposit(depId) {
  const list = Object.values(st.paychecks).filter((p) => p.deposits?.[depId]).sort((a, b) => b.payday.localeCompare(a.payday));
  return list[0]?.deposits[depId].amount ?? null;
}
function openPaycheck(payday, depId) {
  const d = depositsOf(st.settings.pay).find((x) => x.id === depId);
  const last = d?.fixed ?? lastDeposit(depId);
  st.pc = { payday, depId, pad: last ? String(last) : '' };
  st.pcOpen = false;
  set({ screen: 'paycheck', msg: '' });
}

async function moneyAction(act, b) {
  const d = b.dataset;
  const EDITS = ['billPaid', 'bpSave', 'depositCame', 'gotPaid', 'pcSave', 'billNew', 'billEdit', 'billSave', 'billDelete', 'cardNew', 'cardEdit', 'cardSave', 'cardDelete'];
  if (EDITS.includes(act) && !canEdit()) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'moneyAhead': st.moneyAhead = !st.moneyAhead; render(); return true;
    case 'po': { const o = st.po; if (d.k === 'card') o.card = d.v; else { o[d.k] = Number(d.v); if (d.k === 'amt') o.own = ''; } render(); return true; }
    case 'billPaid': {
      const p = payById(d.id);
      if (!p) return true;
      if (p.varies || p.card) { const last = money.lastPayment(p); st.bpay = { id: p.id, pad: String(p.card ? (p.record.plannedPayment ?? p.record.minPayment) : last?.amount ?? p.amount) }; set({ screen: 'billPay', msg: '' }); return true; }
      await payBill(p, p.amount); render(); return true;
    }
    case 'bpPad': st.bpay.pad = money.padPress(st.bpay.pad, d.k); render(); return true;
    case 'bpSave': { const p = payById(st.bpay.id); if (p) await payBill(p, Number(st.bpay.pad)); st.bpay = null; set({ screen: 'money' }); return true; }
    case 'depositCame': {
      const s = st.settings.pay, dep = depositsOf(s).find((x) => x.id === d.d);
      if (!dep) return true;
      // A same-every-time amount is one tap, unless it's the last one in: then she sees the whole paycheck.
      const others = depositsOf(s).filter((x) => x.id !== dep.id && !st.paychecks[d.p]?.deposits?.[x.id]);
      if (dep.fixed != null && others.length) {
        const { before } = await savePaycheck(d.p, dep.id, dep.fixed);
        offerUndo(`${dep.name}: ${usd(dep.fixed)} came in.`, () => undoPaycheck(d.p, before));
        render(); return true;
      }
      openPaycheck(d.p, dep.id); return true;
    }
    case 'gotPaid': {
      const s = st.settings.pay, t = today();
      const due = s ? depositsToMark(s, t, st.paychecks)[0] : null;
      if (due) { openPaycheck(due.payday, due.deposit.id); return true; }
      if (!s) { openPaycheck(t, DEFAULT_DEPOSIT.id); return true; }
      // Off schedule (an early or extra paycheck): her next payday's money that hasn't come yet.
      const p = nextPayday(s, addDays(t, -1)), left = depositsOf(s).find((x) => !st.paychecks[p]?.deposits?.[x.id]);
      if (!left) { toast(`Your ${shortDay(p)} paycheck is already saved.`); return true; }
      openPaycheck(p, left.id); return true;
    }
    case 'pcPad': st.pc.pad = money.padPress(st.pc.pad, d.k); render(); return true;
    case 'pcBills': st.pcOpen = !st.pcOpen; render(); return true;
    case 'pcSave': {
      const pc = st.pc, amount = Number(pc.pad);
      if (!(amount > 0)) { set({ msg: 'Type how much came in first.' }); return true; }
      const { before, tot } = await savePaycheck(pc.payday, pc.depId, amount);
      const v = money.paycheckView(tot.total, 0);
      st.pc = null;
      set({ screen: 'money', msg: '' });
      offerUndo(tot.complete ? `Recorded ${usd2(v.first)} first tithe and ${usd2(v.second)} second tithe.` : `Saved. Still waiting on ${tot.waiting.map((x) => x.name).join(' and ')}.`, () => undoPaycheck(pc.payday, before));
      return true;
    }
    case 'billNew': st.bdraft = { ...money.emptyBill(today()), id: null, accountId: '' }; set({ screen: 'billEdit', msg: '' }); return true;
    case 'billEdit': { const r = st.bills.find((x) => x.id === d.id); if (!r) return true; st.bdraft = { ...r.data, amount: String(r.data.amount), id: r.id, accountId: r.data.accountId || '' }; set({ screen: 'billEdit', msg: '' }); return true; }
    case 'bEvery': st.bdraft.every = Number(d.v); render(); return true;
    case 'bAcct': st.bdraft.accountId = d.v; render(); return true;
    case 'kAcct': st.kdraft.accountId = d.v; render(); return true;
    case 'billSave': {
      const m = st.bdraft, { record, error } = money.cleanBill(m);
      if (error) { set({ msg: error }); return true; }
      const prev = m.id ? st.bills.find((x) => x.id === m.id)?.data : null;
      // Keep the series where it was unless the next due date changed.
      if (prev && prev.nextDue === record.nextDue && prev.every === record.every && prev.rule) record.rule = prev.rule;
      if (multiAccounts()) record.accountId = m.accountId || '';
      const id = await store.put('bills', record, m.id ? { id: m.id } : {});
      const i = st.bills.findIndex((x) => x.id === id);
      if (i >= 0) st.bills[i] = { ...st.bills[i], data: record }; else st.bills.push({ id, table: 'bills', data: record });
      st.bdraft = null; toast(`${record.name} saved.`); set({ screen: 'money', msg: '' }); return true;
    }
    case 'billDelete': {
      const r = st.bills.find((x) => x.id === st.bdraft.id);
      if (!r || !confirm(`Delete ${r.data.name}? It comes off Money and the calendar.`)) return true;
      await store.remove(r.id); st.bills = st.bills.filter((x) => x.id !== r.id); st.bdraft = null;
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('bills', r.data, { id: r.id }); st.bills.push(r); });
      set({ screen: 'money', msg: '' }); return true;
    }
    case 'cardNew': st.kdraft = { ...money.emptyCard(today()), id: null, accountId: '' }; set({ screen: 'cardEdit', msg: '' }); return true;
    case 'cardEdit': { const r = st.cards.find((x) => x.id === d.id); if (!r) return true; const c = r.data; st.kdraft = { ...c, id: r.id, apr: String(c.apr), promoApr: c.promoApr == null ? '' : String(c.promoApr), minPayment: String(c.minPayment), plannedPayment: c.plannedPayment == null ? '' : String(c.plannedPayment), accountId: c.accountId || '' }; set({ screen: 'cardEdit', msg: '' }); return true; }
    case 'cardSave': {
      const m = st.kdraft, { record, error } = money.cleanCard(m, today());
      if (error) { set({ msg: error }); return true; }
      if (multiAccounts()) record.accountId = m.accountId || '';
      const id = await store.put('accounts', record, m.id ? { id: m.id } : {});
      const i = st.cards.findIndex((x) => x.id === id);
      if (i >= 0) st.cards[i] = { ...st.cards[i], data: record }; else st.cards.push({ id, table: 'accounts', data: record });
      st.kdraft = null; toast(`${record.name} saved. Its payment shows with your bills.`); set({ screen: 'money', msg: '' }); return true;
    }
    case 'cardDelete': {
      const r = st.cards.find((x) => x.id === st.kdraft.id);
      if (!r || !confirm(`Delete ${r.data.name}? Its payment comes off your bills.`)) return true;
      await store.remove(r.id); st.cards = st.cards.filter((x) => x.id !== r.id); st.kdraft = null;
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('accounts', r.data, { id: r.id }); st.cards.push(r); });
      set({ screen: 'money', msg: '' }); return true;
    }
  }
  return false;
}

async function payBill(p, amount) {
  const list = p.card ? st.cards : st.bills, r = list.find((x) => x.id === p.id), before = r.data;
  const after = money.markPaid(before, p.rule, today(), amount);
  await store.put(p.table, after, { id: r.id }); r.data = after;
  offerUndo(`${p.name} paid. Next due ${shortDay(after.nextDue)}.`, async () => { await store.put(p.table, before, { id: r.id }); r.data = before; });
}

// ---- Where it goes (Settings → Pay schedule) ----
function depositsFormHtml(d) {
  const list = d.deposits || [];
  if (!list.length) return `<section class="card stack"><p class="label">Where it goes</p><div>All in one account, on payday.</div>
    <button class="btn2" data-act="depSplit">It goes to more than one account</button></section>`;
  const when = (i, v) => [0, 1, 2, 3].map((n) => `<button class="chip" data-act="depWhen" data-i="${i}" data-v="${n}" aria-pressed="${Number(v) === n}">${esc(daysBeforeText(n))}</button>`).join('');
  return `<section class="card stack"><p class="label">Where it goes</p><p class="small muted" style="margin:0">Each account's money, and the day it's there. Payday stays ${d.lastPaid || d.frequency === 'semimonthly' || d.frequency === 'monthly' ? 'the day you picked above' : 'your payday'}.</p>
    ${list.map((x, i) => `<div class="stack" style="border-top:1px solid var(--line);padding-top:0.6rem">
      <label class="stack"><span class="label">Account name</span><input class="input" data-df="name" data-i="${i}" value="${esc(x.name)}" placeholder="For example Bills account" autocomplete="off"></label>
      <div><strong>Money is there</strong><div class="chips" style="margin-top:0.4rem">${when(i, x.daysBefore)}</div></div>
      <div><strong>How much</strong><div class="chips" style="margin-top:0.4rem"><button class="chip" data-act="depKind" data-i="${i}" data-v="fixed" aria-pressed="${x.fixed != null}">The same each time</button><button class="chip" data-act="depKind" data-i="${i}" data-v="rest" aria-pressed="${x.fixed == null}">What's left</button></div>
        ${x.fixed != null ? `<input class="input" data-df="fixed" data-i="${i}" inputmode="decimal" value="${esc(x.fixed)}" placeholder="For example 400" style="margin-top:0.4rem" aria-label="Amount each paycheck">` : ''}</div>
      ${list.length > 1 ? `<button class="link" data-act="depRemove" data-i="${i}">Remove this account</button>` : ''}</div>`).join('')}
    ${list.length < MAX_DEPOSITS ? '<button class="btn2" data-act="depAdd">+ Add another account</button>' : ''}</section>`;
}

// ---------- Phase 5: Tithes and holy days (Fix 13) ----------
// Second tithe is one running balance that never resets; it's spent only on holy days, and what's
// left after the Last Great Day carries into the next tithe year. First tithe paid starts again
// each tithe year. Both come from the paychecks she records in Money → I got paid.
// Records: tithe_setup (what she had when she started), holy_plan (one per tithe year) and
// tithe_expenses. All encrypted like everything else, so no server change is needed.
const TITHE_SETUP_ID = 'tithe-setup';
const planId = (year) => 'holy-plan-' + year;
async function loadTithes() {
  st.titheSetup = (await store.get(TITHE_SETUP_ID))?.data || null;
  st.plans = {};
  for (const r of await store.all('holy_plan')) st.plans[r.data.year] = r.data;
  st.titheExp = await store.all('tithe_expenses');
}
const expList = () => (st.titheExp || []).map((r) => r.data);
const pcList = () => Object.values(st.paychecks || {});
const titheNow = () => tithes.titheSummary({ today: today(), setup: st.titheSetup, paychecks: pcList(), expenses: expList() });
const planNow = (year = tithes.titheYearOf(today()).year) => tithes.planFor(year, st.plans);
const recordedPaydays = () => pcList().filter((p) => p.total > 0).map((p) => p.payday);
function projectionNow(sum = titheNow(), plan = planNow(sum.year)) {
  return tithes.projectPlan({ today: today(), balance: sum.balance, plan, expenses: expList(), pay: st.settings.pay || null, usual: tithes.usualSecond(pcList()), recorded: recordedPaydays() });
}
const holyName = (id) => { const h = holyDayById(id); return h ? tithes.PLAN_NAMES[tithes.groupKey(h.key)] || h.name : 'Holy day'; };
const catName = (plan, id) => plan.feast.cats.find((c) => c.id === id)?.name || 'Other';
async function savePlan(plan) {
  const p = structuredClone(plan); delete p.copied;
  await store.put('holy_plan', p, { id: planId(p.year) });
  st.plans[p.year] = p;
}

// Holy days on the calendar: each annual holy day, and the other days of the Feast and of
// Unleavened Bread. Every one offers + Second tithe expense.
function holyOn(iso) {
  const out = [];
  for (const h of holyDaysBetween(iso, iso)) out.push({ id: h.id, title: h.name, sub: h.key === 'passover' ? 'Passover service the evening before' : 'Holy day · begins at sunset the evening before' });
  for (const y of [Number(iso.slice(0, 4))]) {
    for (const g of tithes.planDays(y)) {
      if (!['ub1', 'tabernacles'].includes(g.key) || iso <= g.date || iso >= g.end) continue;
      const n = daysBetween(g.date, iso) + 1;
      if (g.key === 'tabernacles' && n === 8) continue; // the Last Great Day is listed above
      out.push({ id: g.id, title: `${g.key === 'ub1' ? 'Days of Unleavened Bread' : 'Feast of Tabernacles'}, day ${n}`, sub: g.estimated ? 'Dates estimated until COGWA publishes them' : '' });
    }
  }
  return out;
}
function holyEvRow(iso, h, showDay = false) {
  return `<div class="evrow holy"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Holy day</span>
    <span class="what">${esc(h.title)}${h.sub ? `<div class="muted small" style="font-weight:400">${esc(h.sub)}</div>` : ''}
    ${canEdit() ? `<button class="btn2 small" style="margin-top:0.4rem" data-act="texpOpen" data-h="${esc(h.id)}">+ Second tithe expense</button>` : ''}</span></div>`;
}

// Today's Tithes card: days to the Feast and the balance, or what's left at the Feast.
function titheCardHtml() {
  if (!st.titheSetup) return `<button class="icard" data-act="go" data-to="tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div class="muted">Start your second tithe</div></button>`;
  const c = tithes.feastCountdown(today()), sum = titheNow();
  if (c.at) return `<button class="icard" data-act="go" data-to="tithes">${icon('tithe', 28)}<div class="title">Feast${c.day ? `, day ${c.day}` : ''}</div><div><strong class="money">${usd(sum.balance)}</strong> left</div><div class="muted">Second tithe</div></button>`;
  return `<button class="icard" data-act="go" data-to="tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div><strong>${c.days}</strong> day${c.days === 1 ? '' : 's'} to the Feast</div><div class="muted">Second tithe <span class="money">${usd(sum.balance)}</span></div></button>`;
}
// The morning after the Last Great Day, for a week, until she taps OK.
function newTitheYearHtml() {
  const n = tithes.newYearNotice(today(), st.titheSetup);
  if (!n || (st.settings.titheYearSeen || 0) >= n.year) return '';
  const sum = titheNow();
  return `<section class="card note stack" style="margin-top:0">${icon('tithe', 28)}<div><strong>A new tithe year started.</strong> Your second tithe carried over: <span class="money">${usd2(sum.carried)}</span>. First tithe paid starts again at $0.</div>
    <div class="row"><button class="btn" data-act="titheYearOk" data-y="${n.year}">OK</button><button class="btn2" data-act="go" data-to="tithes">See Tithes</button></div></section>`;
}

// The evening before a holy day (Fix 11): if work ends after her stop time, ask to use her
// earliest schedule that day. Asked once per evening, up to a week ahead.
function holyEveQuestion() {
  if (!canEdit()) return '';
  const t = today(), s = st.settings, answered = s.holyEveAnswered || [];
  for (const h of holyDaysBetween(addDays(t, 1), addDays(t, 8))) {
    if (h.key === 'passover') continue; // not a holy day she stops work for
    const eve = addDays(h.date, -1);
    if (eve < t || answered.includes(eve) || ptoOn(eve).some((u) => u.full) || holidayOn(eve)) continue;
    const r = holyEveCheck(eve, { shift: shiftOn(eve), templates: readyPresets(), home: s.home, bufferMinutes: s.sunsetBuffer });
    if (!r.ask) continue;
    const e = r.earliest;
    return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>${esc(h.name)} begins at sunset ${esc(dayInText(eve))}, at ${esc(t12(r.cutoff.sunset))}.</strong> Your work ends at ${esc(t12(shiftOn(eve).end))}. Use your earliest schedule (${esc(range12(e.start, e.end))}) that day?${r.tooLate ? ` <span class="small">Even that ends after your stop time (${esc(t12(r.cutoff.stopBy))}).</span>` : ''}</div>
      <div class="row"><button class="btn" data-act="holyEve" data-d="${eve}" data-id="${esc(e.id)}">Yes, that day</button><button class="btn2" data-act="holyEve" data-d="${eve}" data-id="">Not now</button></div></section>`;
  }
  return '';
}

function tithesHtml() {
  if (!st.titheSetup) {
    const ty = tithes.titheYearOf(today());
    return `<main class="screen"><section class="card stack">${icon('tithe', 36)}<h2 style="margin:0">Start your tithes</h2>
      <p>Lifehack keeps your second tithe as one running number. Each paycheck you record adds 10%, and each holy day expense comes off. What's left after the Last Great Day carries into next year.</p>
      <p class="muted" style="margin:0">First, tell it what you have now. This tithe year started ${esc(shortDay(ty.start))}.</p>
      ${canEdit() ? '<button class="btn main" data-act="titheStart">Start</button>' : `<p class="muted">${esc(VIEW_ONLY)}</p>`}</section></main>`;
  }
  const sum = titheNow(), ty = sum.ty, plan = planNow(sum.year), pr = projectionNow(sum, plan), c = tithes.feastCountdown(today());
  const f = pr.feast, { byCat } = tithes.spentBy(expList(), c.feast.year);
  const top = c.at ? (() => {
    const fp = planNow(c.feast.year), d = tithes.catDollars(fp.feast);
    return `<section class="card stack"><p class="label">Feast of Tabernacles${c.day ? ` · day ${c.day}` : ''}</p>
      <div class="muted">Second tithe left</div><div class="amount money" style="text-align:left">${usd2(sum.balance)}</div>
      ${d.filter((x) => x.dollars || byCat[x.id]).map((x) => { const sp = byCat[x.id] || 0; return `<div class="stack" style="gap:0.3rem;padding:0.4rem 0"><div class="kv" style="border:0;padding:0"><span>${esc(x.name)}</span><span class="money">${usd(sp)} of ${usd(x.dollars)}</span></div><div class="progress"><span style="width:${x.dollars ? Math.min(100, (sp / x.dollars) * 100) : 100}%;${sp > x.dollars ? 'background:var(--amber)' : ''}"></span></div></div>`; }).join('')}</section>`;
  })() : `<section class="card stack"><p class="label">Feast of Tabernacles</p><div class="big">${c.days} day${c.days === 1 ? '' : 's'}</div>
      <div class="muted">${esc(shortDay(c.feast.date))} to the Last Great Day, ${esc(shortDay(c.feast.end))} · begins at sunset the evening before</div>
      ${c.feast.estimated ? '<div class="muted small">Dates estimated until COGWA publishes them.</div>' : ''}</section>`;
  const startLine = sum.started != null ? `<div class="kv"><span>When you started (${esc(mdyShort(sum.since))})</span><span class="money">${usd2(sum.started)}</span></div>` : `<div class="kv"><span>Carried from last year</span><span class="money">${usd2(sum.carried)}</span></div>`;
  const planRows = pr.rows.map((r) => `<div class="kv"><span>${esc(r.name)} <span class="muted small">${esc(mdyShort(r.date))}</span>${r.spent ? `<br><span class="muted small">Spent ${esc(usd(r.spent))}</span>` : ''}</span><span class="money ${r.past ? 'muted' : ''}">${usd(r.planned)}</span></div>`).join('');
  const usual = pr.usual ? `Counting about ${usd(pr.usual)} from each paycheck still to come (your last ${Math.min(3, recordedPaydays().length)}).` : 'Counting only what you have now. Once you record a paycheck, the ones still to come count too.';
  const verdict = !f || f.past ? '' : c.at ? `<div class="note" ${pr.notPlanned < 0 ? 'style="color:var(--amber)"' : ''}>${esc(usd(f.left))} of your Feast plan is still to spend. ${pr.notPlanned < 0 ? `That's ${esc(usd(-pr.notPlanned))} more than you have left.` : `Not planned: <strong class="money">${esc(usd(pr.notPlanned))}</strong>.`}</div>` : pr.notPlanned < 0
    ? `<div class="note" style="color:var(--amber)">Your plan is ${esc(usd(-pr.notPlanned))} more than your second tithe will be.</div>`
    : `<div class="note">About ${esc(usd(f.have))} by the Feast${f.earlier ? `, after ${esc(usd(f.earlier))} planned for the earlier holy days` : ''}. Not planned yet: <strong class="money">${esc(usd(pr.notPlanned))}</strong>.</div>`;
  return `<main class="screen">
    ${newTitheYearHtml()}
    ${top}
    ${canEdit() ? `<button class="btn main" data-act="texpOpen">${icon('plus', 24)} Second tithe expense</button>` : ''}
    <button class="card stack" data-act="go" data-to="titheHistory" style="text-align:left;width:100%"><p class="label">Second tithe</p><div class="amount money" style="text-align:left">${usd2(sum.balance)}</div>
      ${startLine}
      <div class="kv"><span>Saved this year</span><span class="money">${usd2(sum.saved)}</span></div>
      <div class="kv"><span>Spent this year</span><span class="money">${usd2(sum.spent)}</span></div>
      ${sum.ahead ? `<div class="kv"><span>Spent ahead for next year</span><span class="money">${usd2(sum.ahead)}</span></div>` : ''}
      ${sum.own ? `<div class="kv"><span>From my own money</span><span class="money">${usd2(sum.own)}</span></div>` : ''}
      <span class="muted small">Tap to see each paycheck and expense.</span></button>
    <section class="card"><p class="label">First tithe paid this year</p><div class="big money">${usd2(sum.firstPaid)}</div>
      <p class="muted small">Tithe year: ${esc(shortDay(ty.start))} to the Last Great Day, ${esc(shortDay(ty.end))}.</p></section>
    <button class="card stack" data-act="tPlanOpen" style="text-align:left;width:100%"><p class="label">Holy day plan</p>
      ${plan.copied ? `<p class="muted small" style="margin:0">Copied from last year. Change anything.</p>` : ''}
      ${planRows}<div class="kv total"><span>Planned</span><span class="money">${usd(tithes.holyPlanTotal(plan))}</span></div>
      ${verdict}<span class="muted small">${esc(usual)}</span>
      ${canEdit() ? '<span class="btn2" style="margin-top:0.4rem;display:flex;align-items:center;justify-content:center">Change the plan</span>' : ''}</button>
    ${canEdit() ? `<button class="btn2" data-act="gotPaid">${icon('money', 24)} I got paid</button>` : ''}
    <p class="muted small">Second tithe is for holy days only. What's left after the Last Great Day carries into next year. Lifehack counts 10% of the take-home pay you record.</p>
  </main>`;
}

// What she had when she started: second tithe now, and first tithe paid this tithe year.
function titheStartHtml() {
  const d = st.tstart, ty = tithes.titheYearOf(today());
  return `<main class="screen">
    <section class="card stack"><label class="stack"><span class="label">How much second tithe do you have now?</span>
      <input class="input money" data-tsf="second" inputmode="decimal" value="${esc(d.second)}" placeholder="For example 310" autocomplete="off"></label>
      <p class="muted small" style="margin:0">Count all of it, including any paychecks you already recorded in Lifehack.</p></section>
    <section class="card stack"><label class="stack"><span class="label">First tithe paid since ${esc(shortDay(ty.start))}</span>
      <input class="input money" data-tsf="first" inputmode="decimal" value="${esc(d.first)}" placeholder="0" autocomplete="off"></label>
      <p class="muted small" style="margin:0">Optional. It starts again at $0 after each Last Great Day.</p></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="titheStartSave">Save</button>
    <button class="btn2" data-act="go" data-to="tithes">Cancel</button></main>`;
}

// Add a second tithe expense, one-handed: the holy day is already picked, then (at the Feast)
// a category, then the amount on a big number pad, then Save. Works offline like everything.
function titheExpHtml() {
  const x = st.texp, h = holyDayById(x.holyDayId), feast = x.holyDayId.endsWith('-tabernacles'), year = Number(x.holyDayId.slice(0, 4));
  const plan = planNow(year), sum = titheNow(), amt = Number(x.pad || 0), sp = tithes.splitExpense(amt, sum.balance);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const picker = x.picking ? `<section class="card stack"><p class="label">Which holy day?</p>${tithes.expenseChoices(today()).map((g) => `<button class="chip" data-act="texpDay" data-h="${esc(g.id)}" aria-pressed="${g.id === x.holyDayId}">${esc(g.name)} · ${esc(mdyShort(g.date))}${g.year !== tithes.titheYearOf(today()).year ? ` ${g.year}` : ''}</button>`).join('')}</section>` : '';
  return `<main class="screen">
    <section class="card"><button class="foldrow" data-act="texpPick" aria-expanded="${!!x.picking}"><span><span class="label" style="display:block;margin:0">For</span><strong>${esc(holyName(x.holyDayId))}</strong> <span class="muted">${esc(h ? mdyShort(h.date) + ' ' + h.year : '')}</span></span><span class="muted">Change</span></button></section>
    ${picker}
    ${feast ? `<div class="chips" role="group" aria-label="What for">${plan.feast.cats.map((c) => `<button class="chip" data-act="texpCat" data-c="${esc(c.id)}" aria-pressed="${x.catId === c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(amt))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="texpPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      ${sp.over ? `<p class="note" style="margin:0;color:var(--amber)">This is ${esc(usd2(sp.over))} more than your second tithe left. That ${esc(usd2(sp.over))} is saved as from your own money.</p>`
        : `<p class="muted small" style="margin:0">Second tithe left after this: <span class="money">${esc(usd2(amt ? sp.leftAfter : sum.balance))}</span></p>`}</section>
    ${x.noting ? `<label class="stack"><span class="label">Note (optional)</span><input class="input" data-tef="note" value="${esc(x.note || '')}" placeholder="For example Hotel deposit" autocomplete="off"></label>` : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="texpSave" ${amt > 0 ? '' : 'disabled'}>Save</button>
    ${x.noting ? '' : '<button class="link" data-act="texpNote">+ Add a note</button>'}
    ${x.file ? '<p class="ok" style="margin:0">Receipt photo added.</p>' : `<button class="btn2 linkbtn" data-act="texpPhoto">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <button class="btn2" data-act="go" data-to="${esc(x.back || 'tithes')}">Cancel</button></main>`;
}

// Every paycheck and expense behind the balance, this tithe year, newest first.
function titheHistoryHtml() {
  const sum = titheNow(), ty = sum.ty, setup = st.titheSetup;
  const rows = [
    ...pcList().filter((p) => p.total > 0 && p.payday >= ty.start && p.payday <= ty.end && !(setup?.counted || []).includes(p.payday)).map((p) => ({ date: p.payday, html: `<div class="kv"><span>${esc(shortDay(p.payday))}<br><span class="muted small">Paycheck ${esc(usd2(p.total))}</span></span><span class="money">+${esc(usd2(tithes.titheOf(p.total)))}</span></div>` })),
    ...(st.titheExp || []).filter((r) => Number(r.data.holyDayId.slice(0, 4)) >= sum.year || r.data.date >= ty.start).map((r) => {
      const e = r.data, plan = planNow(Number(e.holyDayId.slice(0, 4)));
      const what = `${holyName(e.holyDayId)}${e.catId ? ' · ' + catName(plan, e.catId) : ''}${Number(e.holyDayId.slice(0, 4)) !== sum.year ? ' ' + e.holyDayId.slice(0, 4) : ''}`;
      return { date: e.date, html: `<div class="kv"><span>${esc(shortDay(e.date))}<br><span class="muted small">${esc(what)}${e.note ? ' · ' + esc(e.note) : ''}</span>${e.over ? `<br><span class="small" style="color:var(--amber)">${esc(usd2(e.over))} from my own money</span>` : ''}</span>
        <span style="text-align:right"><span class="money">−${esc(usd2(e.amount - (e.over || 0)))}</span>${canEdit() ? `<br><button class="link" data-act="texpDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>` };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const start = sum.started != null ? `<div class="kv"><span>${esc(shortDay(sum.since))}<br><span class="muted small">What you had when you started</span></span><span class="money">${esc(usd2(sum.started))}</span></div>`
    : `<div class="kv"><span>${esc(shortDay(ty.start))}<br><span class="muted small">Carried from last year</span></span><span class="money">${esc(usd2(sum.carried))}</span></div>`;
  return `<main class="screen"><section class="card"><p class="label">Second tithe · ${esc(tithes.titheYearName(sum.year))} tithe year</p>
      <div class="kv total"><span>Now</span><span class="money">${esc(usd2(sum.balance))}</span></div>${rows.map((r) => r.html).join('')}${start}</section>
    ${canEdit() ? '<button class="btn2" data-act="titheStart">Change what I started with</button>' : ''}</main>`;
}

// Plan the year's holy days. The Feast has its own screen with categories.
function tithePlanHtml() {
  const sum = titheNow(), plan = planNow(sum.year), pr = projectionNow(sum, plan);
  const rows = pr.rows.map((r) => `<button class="evrow" data-act="${r.key === 'tabernacles' ? 'tFeastOpen' : 'tAmtOpen'}" data-k="${r.key}"><span class="what">${esc(r.name)}<div class="muted small" style="font-weight:400">${esc(shortDay(r.date))}${r.spent ? ` · spent ${esc(usd(r.spent))}` : ''}${!r.past && r.have != null && r.key !== 'tabernacles' ? ` · about ${esc(usd(r.have))} by then` : ''}${r.short ? ` · <span style="color:var(--amber)">${esc(usd(r.short))} short</span>` : ''}</div></span><span class="money">${esc(usd(r.planned))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  const f = pr.feast;
  return `<main class="screen"><p class="muted" style="margin:0">${esc(tithes.titheYearName(sum.year))} tithe year. Tap one to change what you plan to spend.</p>
    ${plan.copied ? '<p class="note" style="margin:0">Copied from last year. Change anything.</p>' : ''}
    <section class="card">${rows}<div class="kv total"><span>Planned</span><span class="money">${esc(usd(tithes.holyPlanTotal(plan)))}</span></div>
      ${f && !f.past ? `<div class="kv"><span>About by the Feast</span><span class="money">${esc(usd(f.have + f.earlier))}</span></div>
      <div class="kv total" style="${pr.notPlanned < 0 ? 'color:var(--amber)' : ''}"><span>${pr.notPlanned < 0 ? 'More than you’ll have' : 'Not planned yet'}</span><span class="money">${esc(usd(Math.abs(pr.notPlanned)))}</span></div>` : ''}</section>
    ${f && !f.past && pr.notPlanned < 0 ? `<p class="note" style="color:var(--amber);margin:0">Your plan is ${esc(usd(-pr.notPlanned))} more than your second tithe will be. You can still keep it.</p>` : ''}
    <p class="muted small">${esc(pr.usual ? `“By then” counts about ${usd(pr.usual)} from each paycheck still to come, and what’s planned for the holy days before it.` : 'Once you record a paycheck, the ones still to come count too.')}</p></main>`;
}

function feastPlanHtml() {
  const sum = titheNow(), plan = planNow(sum.year), f = plan.feast, d = tithes.catDollars(f), { byCat } = tithes.spentBy(expList(), sum.year);
  const pct = f.mode === 'percent', left = tithes.percentLeft(f);
  const rows = d.map((c) => `<button class="evrow" data-act="tCatOpen" data-c="${esc(c.id)}"><span class="what">${esc(c.name)}<div class="muted small" style="font-weight:400">${byCat[c.id] ? `Spent ${esc(usd(byCat[c.id]))}` : 'Nothing spent yet'}</div></span><span class="money" style="text-align:right">${pct ? `${esc(tithes.pctText(c.percent))}<br><span class="muted small">${esc(usd(c.dollars))}</span>` : esc(usd(c.dollars))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return `<main class="screen">
    <div class="row seg" role="group" aria-label="Plan it"><button class="chip" data-act="tMode" data-v="dollars" aria-pressed="${!pct}">By dollars</button><button class="chip" data-act="tMode" data-v="percent" aria-pressed="${pct}">By percent</button></div>
    ${pct ? `<button class="card kv" data-act="tAmtOpen" data-k="feastTotal" style="width:100%"><span><span class="label" style="display:block;margin:0">Feast total</span>Tap to change</span><span class="big money">${esc(usd(f.total))}</span></button>` : ''}
    <section class="card">${rows}
      <div class="kv total"><span>Feast plan</span><span class="money">${esc(usd(tithes.feastPlanned(f)))}</span></div>
      ${pct && Math.abs(left) > 1e-9 ? `<p class="note" style="margin:0.4rem 0 0;${left < 0 ? 'color:var(--amber)' : ''}">${left > 0 ? `${esc(String(Math.round(left * 10) / 10))}% not given to a category yet.` : `That's ${esc(String(Math.round(-left * 10) / 10))}% more than 100%.`}</p>` : ''}</section>
    ${f.cats.length < tithes.MAX_CATS && canEdit() ? '<button class="btn2" data-act="tCatOpen" data-c="">+ Add a category</button>' : ''}
    <p class="muted small">${pct ? 'Each category is a share of the Feast total.' : 'The Feast plan is the categories added up.'} Feast includes the Last Great Day.</p></main>`;
}

// The number pad for one amount: a holy day, the Feast total, or a category.
function titheAmtHtml() {
  const a = st.tamt, keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const label = a.k === 'feastTotal' ? 'Feast total' : tithes.PLAN_NAMES[a.k];
  return `<main class="screen"><section class="card stack"><p class="label">${esc(label)}: how much do you plan to spend?</p>
      <div class="amount money" aria-live="polite">${esc(usd2(Number(a.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="tAmtPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    <button class="btn main" data-act="tAmtSave">Save</button><button class="btn2" data-act="go" data-to="${a.k === 'feastTotal' ? 'feastPlan' : 'tithePlan'}">Cancel</button></main>`;
}

function catEditHtml() {
  const x = st.tcat, plan = planNow(titheNow().year), pct = plan.feast.mode === 'percent', keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const val = Number(x.pad || 0);
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-tcf="name" value="${esc(x.name)}" placeholder="For example Offering" autocomplete="off" maxlength="30"></label>
    <section class="card stack"><p class="label">${pct ? 'Share of the Feast total' : 'How much you plan to spend'}</p>
      <div class="amount money" aria-live="polite">${pct ? `${esc(String(val))}%` : esc(usd2(val))}</div>
      ${pct ? `<p class="muted small" style="margin:0;text-align:center">${esc(usd(Math.round(plan.feast.total * val) / 100))} of ${esc(usd(plan.feast.total))}</p>` : ''}
      <div class="numpad">${keys.map((k) => `<button data-act="tCatPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="tCatSave">Save</button>
    ${x.id && x.id !== tithes.OTHER ? '<button class="btn2" data-act="tCatRemove">Remove this category</button>' : ''}
    <button class="btn2" data-act="go" data-to="feastPlan">Cancel</button></main>`;
}

function openExpense(holyDayId, back) {
  if (!st.titheSetup) { st.tstart = { second: '', first: '' }; set({ screen: 'titheStart', msg: 'First, tell Lifehack what you have now.' }); return; }
  const id = tithes.groupId(holyDayId || tithes.defaultHolyDay(today()));
  if (st.texp?.file) store.removeFile(st.texp.file.id); // a photo from one she left without saving
  st.texp = { holyDayId: id, catId: id.endsWith('-tabernacles') ? (st.lastCat || 'food') : '', pad: '', note: '', picking: false, back: back || 'tithes' };
  const plan = planNow(Number(id.slice(0, 4)));
  if (st.texp.catId && !plan.feast.cats.some((c) => c.id === st.texp.catId)) st.texp.catId = plan.feast.cats[0].id;
  set({ screen: 'titheExp', msg: '' });
}

async function titheAction(act, b) {
  const d = b.dataset;
  const EDITS = ['titheStart', 'titheStartSave', 'texpOpen', 'texpSave', 'texpDelete', 'tAmtOpen', 'tAmtSave', 'tCatOpen', 'tCatSave', 'tCatRemove', 'tMode', 'holyEve'];
  if (EDITS.includes(act) && !canEdit()) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'titheStart': { const s = st.titheSetup; st.tstart = { second: s ? String(s.secondNow) : '', first: s?.firstPaid ? String(s.firstPaid) : '' }; set({ screen: 'titheStart', msg: '' }); return true; }
    case 'titheStartSave': {
      const n = (v) => { const t = String(v || '').replace(/[$,\s]/g, ''); return t === '' ? 0 : Number(t); };
      const second = n(st.tstart.second), first = n(st.tstart.first);
      if (!Number.isFinite(second) || second < 0 || second > 1e6) { set({ msg: 'Type how much second tithe you have now, like 310.' }); return true; }
      if (!Number.isFinite(first) || first < 0 || first > 1e6) { set({ msg: 'Type the first tithe you paid, or leave it empty.' }); return true; }
      const was = st.titheSetup;
      // Paychecks already recorded are in what she has now, so they aren't added again.
      const rec = { since: was?.since || today(), secondNow: Math.round(second * 100) / 100, firstPaid: Math.round(first * 100) / 100, counted: was ? was.counted : recordedPaydays() };
      if (was && was.since < tithes.titheYearOf(today()).start) rec.since = today(), rec.counted = recordedPaydays(); // a new start this year
      await store.put('tithe_setup', rec, { id: TITHE_SETUP_ID });
      st.titheSetup = rec; st.tstart = null;
      toast(`Saved. Your second tithe: ${usd2(titheNow().balance)}.`);
      set({ screen: 'tithes', msg: '' }); return true;
    }
    case 'titheYearOk': st.settings.titheYearSeen = Number(d.y); await store.saveSettings(st.settings); render(); return true;
    case 'texpOpen': openExpense(d.h || '', st.screen === 'calendar' || st.screen === 'today' ? st.screen : 'tithes'); return true;
    case 'texpPick': st.texp.picking = !st.texp.picking; render(); return true;
    case 'texpDay': {
      const x = st.texp; x.holyDayId = d.h; x.picking = false;
      const plan = planNow(Number(d.h.slice(0, 4)));
      x.catId = d.h.endsWith('-tabernacles') ? (plan.feast.cats.some((c) => c.id === (x.catId || st.lastCat)) ? x.catId || st.lastCat : plan.feast.cats[0].id) : '';
      render(); return true;
    }
    case 'texpCat': st.texp.catId = d.c; render(); return true;
    case 'texpNote': st.texp.noting = true; render(); document.querySelector('[data-tef="note"]')?.focus(); return true;
    case 'texpPad': st.texp.pad = money.padPress(st.texp.pad, d.k); render(); return true;
    case 'texpSave': {
      const x = st.texp, { record, error } = tithes.cleanExpense({ date: today(), holyDayId: x.holyDayId, catId: x.catId, amount: x.pad, note: x.note }, titheNow().balance);
      if (error) { set({ msg: error }); return true; }
      if (x.file) record.file = x.file;
      const id = await store.put('tithe_expenses', record, { date: record.date });
      st.titheExp.push({ id, table: 'tithe_expenses', date: record.date, data: record });
      if (record.catId) st.lastCat = record.catId;
      const plan = planNow(Number(record.holyDayId.slice(0, 4)));
      st.texp = null;
      set({ screen: x.back || 'tithes', msg: '' });
      offerUndo(`Saved ${usd2(record.amount)}${record.catId ? ' for ' + catName(plan, record.catId) : ''}.${record.over ? ` ${usd2(record.over)} is from your own money.` : ` Second tithe left: ${usd2(titheNow().balance)}.`}`, async () => { await store.remove(id); st.titheExp = st.titheExp.filter((r) => r.id !== id); for (const f of photos.filesOf('tithe_expenses', record)) await store.removeFile(f); });
      return true;
    }
    case 'texpDelete': {
      const r = st.titheExp.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.titheExp = st.titheExp.filter((x) => x.id !== r.id);
      offerUndo(`Deleted the ${usd2(r.data.amount)} expense.`, async () => { await store.put('tithe_expenses', r.data, { id: r.id, date: r.data.date }); st.titheExp.push(r); }, { files: photos.filesOf('tithe_expenses', r.data) });
      return true;
    }
    case 'tPlanOpen': set({ screen: 'tithePlan' }); return true;
    case 'tFeastOpen': set({ screen: 'feastPlan', msg: '' }); return true;
    case 'tAmtOpen': {
      if (!canEdit()) { toast(VIEW_ONLY); return true; }
      const plan = planNow(), v = d.k === 'feastTotal' ? plan.feast.total : plan.amounts[d.k];
      st.tamt = { k: d.k, pad: v ? String(v) : '' }; set({ screen: 'titheAmt', msg: '' }); return true;
    }
    case 'tAmtPad': st.tamt.pad = money.padPress(st.tamt.pad, d.k); render(); return true;
    case 'tAmtSave': {
      const plan = structuredClone(planNow()), v = Math.round(Number(st.tamt.pad || 0) * 100) / 100, k = st.tamt.k;
      if (k === 'feastTotal') plan.feast.total = v; else plan.amounts[k] = v;
      await savePlan(plan); st.tamt = null;
      set({ screen: k === 'feastTotal' ? 'feastPlan' : 'tithePlan', msg: '' }); return true;
    }
    case 'tMode': await savePlan(tithes.setMode(planNow(), d.v).plan); render(); return true;
    case 'tCatOpen': {
      if (!canEdit()) { toast(VIEW_ONLY); return true; }
      const plan = planNow(), c = plan.feast.cats.find((x) => x.id === d.c), v = c ? (plan.feast.mode === "percent" ? Math.round(c.percent * 10) / 10 : c.amount) : 0;
      st.tcat = { id: c?.id || null, name: c?.name || '', pad: v ? String(v) : '' }; set({ screen: 'catEdit', msg: '' }); return true;
    }
    case 'tCatPad': st.tcat.pad = money.padPress(st.tcat.pad, d.k, plan0Pct() ? 3 : 7); render(); return true;
    case 'tCatSave': {
      const x = st.tcat;
      let plan = planNow(), id = x.id;
      if (plan0Pct() && Number(x.pad || 0) > 100) { set({ msg: 'A share can be 100% at most.' }); return true; }
      const r = id ? tithes.renameCat(plan, id, x.name) : tithes.addCat(plan, x.name);
      if (r.error) { set({ msg: r.error }); return true; }
      plan = r.plan; id = id || r.id;
      plan = tithes.setCat(plan, id, Number(x.pad || 0)).plan;
      await savePlan(plan); st.tcat = null;
      set({ screen: 'feastPlan', msg: '' }); return true;
    }
    case 'tCatRemove': {
      const x = st.tcat, before = planNow(), year = before.year, name = catName(before, x.id);
      const moved = st.titheExp.filter((r) => r.data.catId === x.id && Number(r.data.holyDayId.slice(0, 4)) === year);
      const spent = moved.reduce((s, r) => s + r.data.amount - (r.data.over || 0), 0);
      if (!confirm(spent ? `Remove ${name}? The ${usd2(spent)} you spent on it moves to Other.` : `Remove ${name}?`)) return true;
      const r = tithes.removeCat(before, x.id);
      if (r.error) { set({ msg: r.error }); return true; }
      await savePlan(r.plan);
      for (const e of moved) { e.data = { ...e.data, catId: tithes.OTHER }; await store.put('tithe_expenses', e.data, { id: e.id, date: e.data.date }); }
      st.tcat = null;
      set({ screen: 'feastPlan', msg: '' });
      offerUndo(`Removed ${name}.`, async () => {
        await savePlan(before);
        for (const e of moved) { e.data = { ...e.data, catId: x.id }; await store.put('tithe_expenses', e.data, { id: e.id, date: e.data.date }); }
      });
      return true;
    }
    case 'holyEve': {
      const s = st.settings;
      s.holyEveAnswered = [...(s.holyEveAnswered || []).filter((x) => x >= addDays(today(), -30)), d.d];
      await store.saveSettings(s);
      if (d.id) { await changeDay(d.d, d.id); offerUndo(`${shortDay(d.d)} uses your earliest schedule.`, () => changeDay(d.d, null)); }
      render(); return true;
    }
  }
  return false;
}
const plan0Pct = () => planNow().feast.mode === 'percent';

// ---------- Phase 6: records and extras ----------
// Birthdays, Bible study, medical history (doctors, past surgeries, visits), lab results,
// expenses on calendar items with receipt photos, Money → Spending by event, and desserts.
async function loadRecords() {
  st.bdays = await store.all('birthdays');
  st.bibleMarks = {};
  for (const r of await store.all('bible')) st.bibleMarks[r.data.book] = r.data;
  st.procs = await store.all('procedures');
  st.labs = await store.all('labs');
  st.expenses = await store.all('expenses');
  const dl = (await store.get(DESSERTS_ID))?.data;
  st.dessertList = dl?.names || null;
  st.dessertLinks = dl?.links || {};
  st.deliveries = await store.all('dessert_deliveries');
}
const DESSERTS_ID = 'desserts-list';
const dessertNames = () => st.dessertList || desserts.DEFAULT_DESSERTS;
const RECORD_SCREENS = ['birthdays', 'bdayEdit', 'bible', 'desserts', 'dessertLog', 'spending'];
const HEALTH_SCREENS = ['labAdd', 'labPrint', 'procEdit', 'visitPrint'];
const P6_EDITS = ['dessertLinkOpen', 'bdayNew', 'bdayOpen', 'bdaySave', 'bdayDelete', 'bibleNext', 'bibleCh', 'bibleBookAll', 'bibleBookClear', 'procNew', 'procOpen', 'procSave', 'procDelete', 'labAddOpen', 'labSave', 'labDelete', 'labDeleteAll', 'labDeleteFile', 'labReadKept', 'expNew', 'expSave', 'expDelete', 'expPhoto', 'dessertLogOpen', 'dessertSave', 'dessertAdd', 'dessertRemove', 'dessertDeliveryDelete', 'texpPhoto'];

// ---- files: a photo or a PDF, locked on the phone, sent when it can (Wi-Fi only by default) ----
function pickFile(accept, capture) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept;
    if (capture) input.setAttribute('capture', 'environment');
    input.addEventListener('change', () => resolve(input.files?.[0] || null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}
// Photos are shrunk to about 1,600 px before locking (Fix 4), so one is a few hundred KB.
async function shrinkPhoto(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.72));
  return new Uint8Array(await blob.arrayBuffer());
}
const MAX_PDF = 10 * 1024 * 1024;
// Asks for a photo (camera or gallery) or a PDF, locks it, and returns { id, kind } or null.
async function addFile(kind) {
  const file = await pickFile(kind === 'pdf' ? 'application/pdf' : 'image/*', kind === 'camera');
  if (!file) return null;
  if (kind === 'pdf' || file.type === 'application/pdf') {
    if (file.size > MAX_PDF) { toast('That PDF is too big to keep (over 10 MB).'); return null; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { id: await store.putFile(bytes), kind: 'pdf', bytes };
  }
  const bytes = await shrinkPhoto(file);
  return { id: await store.putFile(bytes), kind: 'photo', bytes, original: file };
}
async function sendFilesNow(token) {
  const wifiOnly = st.settings?.photosWifiOnly !== false;
  if (wifiOnly && navigator.connection?.type === 'cellular') return;
  try { await store.sendFiles(API_URL, token, { helperEdit: st.helper }); }
  catch (e) { if (!/^Failed to fetch|NetworkError|Load failed/.test(e.message)) logProblem('Photos: ' + e.message); }
}
async function openFile(file, back, title = '') {
  if (!file) return;
  st.fileView = { ...file, back, title, url: null, pages: null, error: '' };
  set({ screen: 'fileView' });
  try {
    const bytes = await store.getFile(file.id, API_URL, await store.getMeta('token'));
    if (!bytes) { st.fileView.error = "This one hasn't reached this phone yet. Try again on Wi-Fi."; return render(); }
    if (file.kind === 'pdf') { st.fileView.pages = await pdfPages(bytes); }
    else st.fileView.url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  } catch (e) { st.fileView.error = 'This one can’t be opened: ' + e.message; }
  if (st.screen === 'fileView') render();
}
let pdfjsLib = null;
async function pdfLib() {
  if (!pdfjsLib) {
    pdfjsLib = await import('/vendor/pdfjs/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  }
  return pdfjsLib;
}
// Each page drawn to a picture, so any phone can show it without a PDF viewer.
async function pdfPages(bytes) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, 20); i++) {
    const page = await doc.getPage(i), vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    out.push(canvas.toDataURL('image/png'));
  }
  return out;
}
// The text of a PDF, line by line (pieces on the same line joined left to right).
async function pdfText(bytes) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const lines = [];
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    const { items } = await (await doc.getPage(i)).getTextContent();
    const rows = new Map();
    for (const it of items) { if (!it.str.trim()) continue; const y = Math.round(it.transform[5] / 3); (rows.get(y) || rows.set(y, []).get(y)).push(it); }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) lines.push(rows.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((x) => x.str).join(' '));
  }
  return lines.join('\n');
}
// Reads a photo's words on the phone (tesseract.js, loaded only now).
async function photoText(blob) {
  const mod = await import('/vendor/tesseract/tesseract.esm.min.js'), createWorker = mod.createWorker || mod.default.createWorker;
  const worker = await createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract', langPath: '/vendor/tesseract', gzip: false, workerBlobURL: false, cacheMethod: 'none' });
  try { return (await worker.recognize(blob)).data.text; } finally { await worker.terminate(); }
}
function fileViewHtml() {
  const f = st.fileView;
  const body = f.error ? `<section class="card"><p class="bad" style="margin:0">${esc(f.error)}</p></section>`
    : f.url ? `<img class="docimg" src="${esc(f.url)}" alt="${esc(f.title || 'Photo')}">`
    : f.pages ? f.pages.map((src, i) => `<img class="docimg" src="${src}" alt="Page ${i + 1}">`).join('')
    : '<section class="card"><p class="muted" style="margin:0">Opening…</p></section>';
  return `<main class="screen">${f.title ? `<p class="muted small" style="margin:0">${esc(f.title)}${f.pages ? ` · ${f.pages.length} page${f.pages.length === 1 ? '' : 's'}` : ''}. Pinch to zoom.</p>` : ''}${body}
    ${f.url || f.pages ? '<button class="btn2 noprint" data-act="print">Print</button>' : ''}</main>`;
}
const fileBtn = (file, back, title, label = 'View it') => file ? `<button class="btn2 linkbtn" data-act="fileOpen" data-id="${esc(file.id)}" data-k="${esc(file.kind)}" data-back="${esc(back)}" data-title="${esc(title)}">${icon(file.kind === 'pdf' ? 'list' : 'camera', 22)}<span>${esc(label)}</span></button>` : '';

// ---- More: every part of Lifehack as tiles, the most used first; Settings last ----
function moreHtml() {
  const tile = (to, ic, t, tint, soon) => `<button class="tile ${tint}" ${soon ? `data-act="soon" data-what="${esc(soon)}"` : `data-act="go" data-to="${to}"`}>${icon(ic, 34)}${t}</button>`;
  return `<main class="screen">
    <div class="tiles">
      ${tile('work', 'briefcase', 'Work', 't-teal')}${tile('money', 'money', 'Money', 't-green')}
      <button class="tile t-yellow" data-act="food">${icon('cart', 34)}Food</button>${tile('contacts', 'phone', 'Contacts', 't-teal')}
      ${tile('tithes', 'tithe', 'Tithes', 't-green')}${tile('bible', 'book', 'Bible study', 't-purple')}
      ${tile('desserts', 'cake', 'Desserts for next door', 't-purple')}${tile('birthdays', 'gift', 'Birthdays', 't-yellow')}
    </div>
    <button class="tile settingstile" data-act="go" data-to="settings">${icon('gear', 30)}Settings</button>
  </main>`;
}

// ---- Birthdays ----
function bdaysOn(iso) { return birthdays.birthdaysOn(st.bdays || [], iso); }
function bdayEvRow(iso, b, showDay = false) {
  return `<button class="evrow" data-act="bdayOpen" data-id="${esc(b.id)}"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Birthday</span>
    <span class="what">${esc(b.name)}’s birthday<div class="muted small" style="font-weight:400">${esc(birthdays.turnsText(b.turns))}</div></span><span class="chev">${icon('chevron')}</span></button>`;
}
function birthdaysHtml() {
  const list = birthdays.upcoming(st.bdays || [], today());
  return `<main class="screen">
    ${list.length ? `<section class="card">${list.map((r) => `<button class="evrow" data-act="bdayOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}<div class="muted small" style="font-weight:400">${esc(shortDay(r.next.date))} · turns ${r.next.turns}</div></span><span class="muted" style="white-space:nowrap">${esc(birthdays.inDaysText(r.next.days))}</span><span class="chev">${icon('chevron')}</span></button>`).join('')}</section>`
      : '<section class="card"><p class="muted" style="margin:0">No birthdays yet. Add each one once, with the year they were born, and Lifehack shows it every year with the age they turn.</p></section>'}
    ${canEdit() ? `<button class="btn main" data-act="bdayNew">${icon('plus', 24)} Add a birthday</button>` : ''}
    <p class="muted small">Birthdays show on the calendar every year, with the age they turn. Reminders come as phone notifications${st.remindersOn ? '' : ' once reminders are on (More → Settings → Reminders)'}.</p></main>`;
}
function bdayEditHtml() {
  const d = st.bday;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-yf="name" value="${esc(d.name)}" autocomplete="off" placeholder="For example Cousin Beth"></label>
    <label class="stack"><span class="label">Birthday, with the year they were born</span><input class="input" type="date" data-yf="date" value="${esc(d.date)}" max="${today()}">
      <span class="muted small">Lifehack works out how old they turn each year.</span></label>
    ${d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.date <= today() ? (() => { const n = birthdays.nextBirthday({ date: d.date }, today()); return `<p style="margin:0"><strong>${esc(shortDay(n.date))}</strong> · turns ${n.turns}</p>`; })() : ''}
    <section class="card stack"><p class="label">Remind me</p><div class="stack">${birthdays.LEADS.map((l) => `<button class="chip" data-act="bdayLead" data-k="${l.id}" aria-pressed="${!!d.remind[l.id]}">${esc(l.label)}</button>`).join('')}</div></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="bdaySave">Save birthday</button>
    ${d.id ? '<button class="btn2" data-act="bdayDelete">Delete this birthday</button>' : ''}
    <button class="btn2" data-act="go" data-to="birthdays">Cancel</button></main>`;
}

// ---- Bible study ----
const bibleRecId = (book) => bible.bookId(book);
const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
function bibleBarHtml() {
  const last = bible.lastStudied(st.bibleMarks || {});
  return `<button class="icard biblebar" data-act="go" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>${last ? `Last studied <strong>${esc(bible.chapterName(last.book, last.ch))}</strong>` : 'Nothing logged yet'}</div><div class="muted">${last ? esc(dayLabel(last.date)) + ' · ' : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`;
}
function bibleHtml() {
  const m = st.bibleMarks || {}, n = bible.nextChapter(m), last = bible.lastStudied(m), tot = bible.totals(m);
  const pct = (a, b) => (b ? (a / b * 100).toFixed(1) : 0);
  let body;
  const cur = st.bibleBook;
  if (cur) {
    const set = new Set(m[cur]?.chapters || []), max = bible.chaptersOf(cur);
    body = `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0 0 auto" data-act="bibleBook" data-b="">‹ All books</button><div style="text-align:right;flex:1"><strong>${esc(cur)}</strong><div class="muted small">${set.size} of ${max} chapters</div></div></div>
      <div class="chgrid">${Array.from({ length: max }, (_, i) => i + 1).map((c) => `<button class="chip" data-act="bibleCh" data-c="${c}" aria-pressed="${set.has(c)}" aria-label="${esc(bible.chapterName(cur, c))}">${c}</button>`).join('')}</div>
      <p class="muted small" style="margin:0">Tap a chapter to mark it studied. Tap again to unmark.</p>
      ${canEdit() ? '<div class="row"><button class="btn2" data-act="bibleBookAll">Mark entire book</button><button class="btn2" data-act="bibleBookClear">Clear book</button></div>' : ''}</section>`;
  } else {
    const t = st.bibleTestament || 'ot', list = t === 'ot' ? bible.OT : bible.NT;
    body = `<div class="row seg" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="bibleTestament" data-t="${id}" aria-pressed="${t === id}">${l}</button>`).join('')}</div>
      <section class="card">${list.map(([b, c]) => { const d = bible.doneIn(m, b); return `<button class="evrow" data-act="bibleBook" data-b="${esc(b)}"><span class="what">${esc(b)}<div class="progress" style="margin-top:0.35rem"><span style="width:${pct(d, c)}%"></span></div></span><span class="${d === c ? 'ok' : 'muted'}" style="min-width:4.5rem;text-align:right">${d === c ? 'Done' : d ? `${d} of ${c}` : `${c} ch.`}</span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}</section>`;
  }
  return `<main class="screen">
    <section class="card stack"><p class="label">Log today’s study</p>
      ${last ? `<div class="muted">Last: <strong>${esc(bible.chapterName(last.book, last.ch))}</strong>, ${esc(dayInText(last.date))}</div>` : ''}
      ${canEdit() ? `<button class="btn main" data-act="bibleNext" data-b="${esc(n.book)}" data-c="${n.ch}">I studied ${esc(bible.chapterName(n.book, n.ch))}</button>
      <p class="muted small" style="margin:0">Studied something else? Pick the book below and tap its chapters.</p>` : ''}</section>
    <section class="card"><div class="kv"><span>Books finished</span><strong>${tot.books} of 66</strong></div><div class="kv"><span>Chapters studied</span><strong>${commas(tot.chapters)} of ${commas(bible.TOTAL_CHAPTERS)}</strong></div>
      <div class="kv"><span>Old Testament</span><span>${tot.ot} of ${tot.otAll} ch.</span></div><div class="progress"><span style="width:${pct(tot.ot, tot.otAll)}%"></span></div>
      <div class="kv"><span>New Testament</span><span>${tot.nt} of ${tot.ntAll} ch.</span></div><div class="progress"><span style="width:${pct(tot.nt, tot.ntAll)}%"></span></div></section>
    ${body}</main>`;
}
async function markBible(book, chs, on) {
  const data = bible.setChapters(st.bibleMarks[book], book, chs, on, today());
  await store.put('bible', data, { id: bibleRecId(book) });
  st.bibleMarks[book] = data;
}

// ---- Health → History: doctors, past surgeries and procedures, visits ----
const doctorRecords = () => (st.contacts || []).filter((r) => r.data.kind === 'doctor').sort((a, b) => (b.data.useCount || 0) - (a.data.useCount || 0) || a.data.name.localeCompare(b.data.name));
const visitList = () => visits.visits(st.events || [], st.contacts || [], today());
const spentOn = (eventId, date) => expenses.total(expenses.expensesOn(st.expenses || [], eventId, date));
function shownVisits() { return visits.filterVisits(visitList(), st.vFilter || null); }
function historyHtml() {
  const docs = doctorRecords(), all = visitList(), f = visits.visitFilters(all), vf = st.vFilter || null;
  const chip = (label, val, on) => `<button class="chip" data-act="vFilter" data-v="${esc(JSON.stringify(val))}" aria-pressed="${on}">${esc(label)}</button>`;
  const filters = all.length ? `${chip('All visits', null, !vf)}
    ${f.doctors.length > 1 ? `<p class="label" style="margin:0.4rem 0 0.2rem">By doctor</p><div class="chips">${f.doctors.map(([id, name]) => chip(name, { doctor: id }, vf?.doctor === id)).join('')}</div>` : ''}
    ${f.kinds.length > 1 ? `<p class="label" style="margin:0.4rem 0 0.2rem">By kind of doctor</p><div class="chips">${f.kinds.map((k) => chip(k, { kind: k }, vf?.kind === k)).join('')}</div>` : ''}` : '';
  const shown = visits.filterVisits(all, vf);
  const procs = visits.procedureOrder(st.procs || []);
  return `<section class="card"><p class="label">My doctors</p>
      ${docs.length ? docs.map((r) => `<button class="evrow" data-act="openContact" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}<div class="muted small" style="font-weight:400">${esc(contacts.subtitle(r.data) || 'Doctor')}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">No doctors yet.</p>'}
      ${canEdit() ? '<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="newDoctor">+ Add a doctor</button>' : ''}</section>
    <section class="card"><p class="label">Past surgeries and procedures</p>
      ${procs.length ? procs.map((r) => `<button class="evrow" data-act="procOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.what)}${r.data.who ? `<div class="muted small" style="font-weight:400">${esc(r.data.who)}</div>` : ''}</span><span class="muted">${esc(procWhen(r.data.when))}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">None written down yet.</p>'}
      ${canEdit() ? '<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="procNew">+ Add a past surgery or procedure</button>' : ''}</section>
    <section class="card"><p class="label">Visits</p>${filters ? `<div class="chips" style="margin-bottom:0.4rem">${filters}</div>` : ''}
      ${shown.length ? shown.map((v) => { const spent = spentOn(v.id, v.date); return `<button class="evrow" data-act="openOcc" data-id="${esc(v.id)}" data-d="${v.date}"><span class="what"><span class="muted small" style="font-weight:400">${esc(shortDay(v.date))}</span><br>${esc(v.doctor)} · ${esc(v.title)}${v.notes ? `<div class="muted small" style="font-weight:400">${esc(v.notes)}</div>` : ''}${spent ? `<div class="muted small" style="font-weight:400">Spent ${esc(usd2(spent))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`; }).join('')
        : '<p class="muted" style="margin:0">No visits yet. A doctor appointment becomes a visit once its day has passed.</p>'}</section>
    <div class="row"><button class="btn2" data-act="go" data-to="visitPrint" data-mode="history">Print history</button><button class="btn2" data-act="go" data-to="visitPrint" data-mode="visits" ${shown.length ? '' : 'disabled'}>Print these visits</button></div>
    <p class="muted small">Doctor appointments become visits by themselves once the day passes, unless you marked them cancelled. Lifehack still asks the next morning if it happened.</p>`;
}
const procWhen = (w) => (!w ? '' : w.length === 7 ? `${w.slice(5)}/${w.slice(0, 4)}` : w);
function procEditHtml() {
  const d = st.proc;
  return `<main class="screen">
    <label class="stack"><span class="label">What was it?</span><input class="input" data-pr="what" value="${esc(d.what)}" placeholder="For example Gallbladder removal" autocomplete="off"></label>
    <label class="stack"><span class="label">Who did it (optional)</span><input class="input" data-pr="who" value="${esc(d.who)}" placeholder="For example Dr. Lee, or the hospital" autocomplete="off"></label>
    <label class="stack"><span class="label">Year</span><input class="input" data-pr="when" inputmode="numeric" maxlength="4" value="${esc((d.when || '').slice(0, 4))}" placeholder="For example 2019"></label>
    <label class="stack"><span class="label">Notes (optional)</span><textarea class="input" rows="3" data-pr="notes">${esc(d.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="procSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="procDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="health">Cancel</button></main>`;
}
// Printed: her history (allergies, surgeries, doctors, every visit) or the visits she filtered.
function visitPrintHtml() {
  const mode = st.printMode || 'visits', name = st.settings.name, vf = st.vFilter;
  const which = vf?.doctor ? contactName(vf.doctor) : vf?.kind || '';
  const list = mode === 'history' ? visitList() : shownVisits();
  const history = mode === 'history' ? `<div><strong>Allergies:</strong> ${esc(st.healthSetup.allergies || 'None written down')}</div>
    <h3 style="margin:0.6rem 0 0">Past surgeries and procedures</h3>
    ${(st.procs || []).length ? `<table class="medlist"><thead><tr><th>What</th><th>Who</th><th>Year</th></tr></thead><tbody>${visits.procedureOrder(st.procs).map((r) => `<tr><td>${esc(r.data.what)}${r.data.notes ? `<br><span class="small">${esc(r.data.notes)}</span>` : ''}</td><td>${esc(r.data.who)}</td><td>${esc(procWhen(r.data.when))}</td></tr>`).join('')}</tbody></table>` : '<p style="margin:0">None written down.</p>'}
    <h3 style="margin:0.6rem 0 0">My doctors</h3>
    ${doctorRecords().length ? `<table class="medlist"><tbody>${doctorRecords().map((r) => `<tr><td><strong>${esc(r.data.name)}</strong></td><td>${esc(contacts.subtitle(r.data))}</td><td>${esc(r.data.phone || '')}</td></tr>`).join('')}</tbody></table>` : '<p style="margin:0">None written down.</p>'}
    <h3 style="margin:0.6rem 0 0">Visits</h3>` : '';
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to send.</p></div>
    <section class="card stack"><h2 style="margin:0">${name ? esc(name) + '’s ' : 'My '}${mode === 'history' ? 'medical history' : 'doctor visits'}</h2>
      <div class="muted">${esc(longDate(today()))}${mode === 'visits' && which ? ' · ' + esc(which) : ''}</div>
      ${history}${list.length ? visitTableOf(list) : '<p style="margin:0">No visits yet.</p>'}
      <p class="small muted" style="margin:0">From Lifehack.</p></section></main>`;
}
const visitTableOf = (list) => `<table class="medlist"><thead><tr><th>Date</th><th>Doctor</th><th>What for</th><th>Notes</th></tr></thead><tbody>
    ${list.map((v) => `<tr><td>${esc(mdy(v.date))}</td><td>${esc(v.doctor)}${v.specialty ? `<br><span class="small">${esc(v.specialty)}</span>` : ''}</td><td>${esc(v.title)}</td><td>${esc(v.notes)}</td></tr>`).join('')}</tbody></table>`;

// ---- Health → Lab results ----
const labDated = () => labs.withNumbers(st.labs || []).reverse(); // newest first
const labKept = () => (st.labs || []).filter((r) => !r.data.results.length).sort((a, b) => b.data.date.localeCompare(a.data.date));
const labById = (id) => (st.labs || []).find((r) => r.id === id);
const flagPill = (f) => (f ? `<span class="pill due">${f}</span>` : '');
const valHtml = (x) => (labs.isNum(x.value) ? `<strong class="money">${esc(x.value)}</strong> <span class="muted small">${esc(x.unit)}</span>` : `<span class="muted">${esc(/^n\/?a\*?$/i.test(String(x.value)) ? 'Not done' : x.value)}</span>`);
const testLabel = (name) => { const i = labs.testInfo(name); return `<strong>${esc(name)}</strong>${i?.plain ? `<span class="muted small"> · ${esc(i.plain)}</span>` : ''}`; };
function portalFor(contactId) {
  const c = contactById(contactId)?.data;
  const p = (c?.portals || []).find((x) => x.for === 'results') || (c?.portals || [])[0];
  return p ? `<a class="btn2 linkbtn portal" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">${icon('globe', 22)}<span>See the full report on ${esc(c.name)}’s portal</span></a>` : '';
}
// Deleting a report that has both its PDF or photo and saved results: she says whether the
// results go too. "No" deletes only the file; the results stay, as if she had typed them in.
const labAskHtml = (r) => `<section class="card stack"><p style="margin:0"><strong>Delete the records stored in the app’s memory as well?</strong></p>
      <p class="muted small" style="margin:0">The ${r.data.file.kind === 'pdf' ? 'PDF' : 'photo'} of the report from ${esc(shortDay(r.data.date))} will be deleted. Its ${r.data.results.length} result${r.data.results.length === 1 ? '' : 's'} stay in Lifehack unless you tap Yes.</p>
      <div class="row"><button class="btn2" data-act="labDeleteAll" data-id="${esc(r.id)}">Yes, delete them too</button><button class="btn2" data-act="labDeleteFile" data-id="${esc(r.id)}">No, keep them</button></div>
      <button class="link" data-act="labAskNo">Cancel</button></section>`;
function labsHtml() {
  const dated = labDated(), kept = labKept();
  const add = canEdit() ? `<button class="btn main" data-act="labAddOpen">${icon('plus', 24)} Add lab results</button>` : '';
  const keptHtml = kept.length ? `<section class="card"><p class="label">Reports kept, numbers not typed in</p>${kept.map((r) => `<div class="item"><div class="when">${esc(shortDay(r.data.date))}</div><div class="what">${esc(r.data.title || 'Lab report')}${r.data.orderedBy ? ' · ' + esc(contactName(r.data.orderedBy)) : ''}</div>
      <div class="row" style="margin-top:0.4rem">${fileBtn(r.data.file, 'health', r.data.title || 'Lab report')}${canEdit() && r.data.file ? `<button class="btn2" data-act="labReadKept" data-id="${esc(r.id)}">Read the numbers</button>` : ''}</div>
      ${canEdit() ? `<button class="link" data-act="labDelete" data-id="${esc(r.id)}">Delete this report</button>` : ''}</div>`).join('')}</section>` : '';
  if (!dated.length) return `${add}<section class="card"><p class="muted" style="margin:0">No lab results yet. Add them from the PDF on your doctor’s portal, a photo of the paper, or by typing the numbers.</p></section>${keptHtml}`;
  const mode = dated.length < 2 ? 'date' : st.labMode || 'date';
  const sel = labById(st.labSel) && labById(st.labSel).data.results.length ? labById(st.labSel) : dated[0];
  const chips = (key, cur) => `<div class="chips">${dated.map((r) => `<button class="chip" data-act="labPick" data-k="${key}" data-id="${esc(r.id)}" aria-pressed="${cur?.id === r.id}">${esc(shortDay(r.data.date))}</button>`).join('')}</div>`;
  let body = '';
  if (mode === 'date') {
    const res = sel.data.results, out = res.filter((x) => labs.flagOf(x));
    const panels = [...new Set(res.map((x) => x.panel))];
    body = `${chips('labSel', sel)}
      ${out.length ? `<div class="note" style="margin-top:0">${out.length} outside the range on the report: ${esc(out.map((x) => `${x.test} ${x.value} ${labs.flagOf(x)}`).join(', '))}.</div>` : ''}
      ${fileBtn(sel.data.file, 'health', 'Lab report, ' + shortDay(sel.data.date), `View the report (${sel.data.file?.kind === 'pdf' ? 'PDF' : 'photo'})`)}
      ${portalFor(sel.data.orderedBy)}
      ${panels.map((p) => {
        const list = res.filter((x) => x.panel === p), flagged = list.filter((x) => labs.flagOf(x)), key = sel.id + '|' + p;
        const open = (st.labOpen || {})[key] ?? flagged.length > 0;
        return `<section class="card"><button class="foldrow" data-act="labFold" data-k="${esc(key)}" data-auto="${flagged.length > 0}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(p)}</span><strong>${flagged.length ? `${flagged.length} outside the range` : 'All in range'}</strong> <span class="muted small">· ${list.length} test${list.length === 1 ? '' : 's'}</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
          ${open ? list.map((x) => `<div class="kv"><span>${testLabel(x.test)}<br><span class="muted small">Range ${esc(labs.hasRange(x) ? x.range + ' ' + x.unit : 'none on the report')}</span>${x.note ? `<br><span class="muted small">On the report: ${esc(x.note)}</span>` : ''}</span><span style="text-align:right">${valHtml(x)}${labs.flagOf(x) ? '<br>' + flagPill(labs.flagOf(x)) : ''}</span></div>`).join('') : ''}</section>`;
      }).join('')}
      ${st.labAsk === sel.id && canEdit() ? labAskHtml(sel) : `<div class="row"><button class="btn2" data-act="go" data-to="labPrint">Print</button>${canEdit() ? `<button class="btn2" data-act="labDelete" data-id="${esc(sel.id)}">Delete</button>` : ''}</div>`}`;
  } else if (mode === 'dates') {
    const a = labById(st.labA) || dated[1], b = labById(st.labB) || dated[0];
    const rows = labs.compareDates(a.data, b.data), panels = [...new Set(rows.map((x) => x.panel))];
    const v = (x) => (x == null ? '–' : labs.isNum(x) ? esc(x) : 'Not done');
    body = `<p class="label" style="margin:0">First date</p>${chips('labA', a)}<p class="label" style="margin:0">Second date</p>${chips('labB', b)}
      ${panels.map((p) => `<section class="card"><p class="label">${esc(p)}</p><div class="kv" style="font-weight:700"><span>Test</span><span>${esc(mdyShort(a.data.date))} → ${esc(mdyShort(b.data.date))}</span></div>
        ${rows.filter((x) => x.panel === p).map((x) => `<div class="kv"><span>${esc(x.test)}</span><span class="money" style="text-align:right">${v(x.a)} → <strong>${v(x.b)}</strong>${x.change == null ? '' : ` ${x.change > 0 ? '▲' : x.change < 0 ? '▼' : '='} ${Math.abs(x.change)}`}${x.flag ? ' ' + flagPill(x.flag) : ''}</span></div>`).join('')}</section>`).join('')}`;
  } else {
    const done = labs.testsDone(st.labs || []), pick = (st.labTests || []).filter((n) => done.some((d) => d.test === n));
    const two = pick.length ? pick : done.filter((d) => labs.series(st.labs, d.test).length > 1).slice(0, 2).map((d) => d.test);
    st.labShown = two;
    body = `<p class="muted" style="margin:0">Pick two tests to see side by side.</p>
      <div class="grid2">${two.map((n) => labChart(n)).join('')}</div>
      ${[...new Set(done.map((d) => d.panel))].map((p) => `<p class="label" style="margin:0.4rem 0 0">${esc(p)}</p><div class="chips">${done.filter((d) => d.panel === p).map((d) => `<button class="chip" data-act="labTest" data-t="${esc(d.test)}" aria-pressed="${two.includes(d.test)}">${esc(d.test)}</button>`).join('')}</div>`).join('')}`;
  }
  const modes = dated.length > 1 ? `<div class="chips">${[['date', 'By date'], ['dates', 'Compare 2 dates'], ['tests', 'Compare 2 tests']].map(([id, l]) => `<button class="chip" data-act="labMode" data-m="${id}" aria-pressed="${mode === id}">${l}</button>`).join('')}</div>` : '';
  return `${add}${modes}${body}${keptHtml}
    <p class="muted small">Values outside the range printed on the report are marked High or Low. A test the report gives no range for is never marked.</p>`;
}
function labChart(name) {
  const pts = labs.series(st.labs || [], name).filter((p) => labs.isNum(p.value));
  if (!pts.length) return '';
  const last = pts[pts.length - 1], g = labs.parseRange(last.range) || {};
  const W = 160, H = 110, vals = pts.map((p) => p.value);
  const lo = Math.min(...vals, g.lo ?? Infinity, g.hi ?? Infinity), hi = Math.max(...vals, g.hi ?? -Infinity, g.lo ?? -Infinity);
  const pad = (hi - lo) * 0.15 || 1, min = lo - pad, max = hi + pad;
  const x = (i) => (pts.length === 1 ? W / 2 : 14 + (i / (pts.length - 1)) * (W - 28)), y = (v) => 10 + ((max - v) / (max - min)) * (H - 30);
  const top = g.hi != null ? y(g.hi) : 10, bottom = g.lo != null ? y(Math.max(g.lo, min)) : H - 20;
  const band = g.lo != null || g.hi != null ? `<rect x="10" y="${top}" width="${W - 20}" height="${Math.max(0, bottom - top)}" fill="var(--tint-green)"/>` : '';
  return `<section class="card" style="padding:0.8rem"><div class="title">${esc(name)}</div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}: ${esc(vals.join(', '))} ${esc(last.unit)}">${band}
      <polyline points="${pts.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="4" fill="${p.flag ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
      <text x="14" y="${H - 4}">${esc(mdyShort(pts[0].date))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${esc(mdyShort(last.date))}</text></svg>
    <div class="small muted">${esc(vals.join(' → '))} ${esc(last.unit)}</div><div class="small muted">Range ${esc(last.range || 'none')}</div></section>`;
}
function labPrintHtml() {
  const r = labById(st.labSel) && labById(st.labSel).data.results.length ? labById(st.labSel) : labDated()[0];
  if (!r) return '<main class="screen"><p>No lab results yet.</p></main>';
  const name = st.settings.name, res = r.data.results;
  return `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button></div>
    <section class="card stack"><h2 style="margin:0">${name ? esc(name) + '’s ' : 'My '}lab results</h2><div class="muted">Collected ${esc(longDate(r.data.date))}${r.data.orderedBy ? ' · ordered by ' + esc(contactName(r.data.orderedBy)) : ''}</div>
      ${[...new Set(res.map((x) => x.panel))].map((p) => `<h3 style="margin:0.6rem 0 0">${esc(p)}</h3><table class="medlist"><thead><tr><th>Test</th><th>Result</th><th>Range on the report</th></tr></thead><tbody>
        ${res.filter((x) => x.panel === p).map((x) => `<tr><td>${esc(x.test)}</td><td><strong>${esc(labs.isNum(x.value) ? x.value : 'Not done')}</strong> ${esc(x.unit)} ${labs.flagOf(x) ? `<strong>${labs.flagOf(x)}</strong>` : ''}</td><td>${esc(x.range)}</td></tr>`).join('')}</tbody></table>`).join('')}
      <p class="small muted" style="margin:0">From Lifehack. High and Low come from the range printed on the lab’s report.</p></section></main>`;
}

// Adding lab results, three ways: type them in, read them from a PDF or photo, or just keep the report.
const LAB_WAYS = [
  ['type', 'edit', 'Type them in', 'Pick each test and type the number. The range comes from last time.'],
  ['read', 'camera', 'Read them from a PDF or photo', 'Pick the PDF from your doctor’s portal, or take a photo of the paper. Lifehack reads the numbers on this phone, and you check each one.'],
  ['keep', 'list', 'Just keep the report', 'Save the PDF or photo to look at later. You can read or type the numbers any time.'],
];
function newLabDraft(from = {}) {
  const docs = doctorRecords();
  return { how: null, date: today(), orderedBy: docs[0]?.id || null, title: '', vals: {}, ranges: {}, units: {}, open: {}, extra: [], added: [], search: '', file: null, read: null, reading: '', ...from };
}
// The tests matching what she has typed so far, filtered on every letter. Tap one to add it.
function labFoundHtml() {
  const x = st.lab, q = (x.search || '').trim();
  if (!q) return '<p class="muted small" style="margin:0">Type a few letters of the test’s name as it’s printed, or a word like kidney, thyroid or iron.</p>';
  const found = labs.searchTests(q, Object.keys(labs.lastKnown(st.labs || [])));
  const exact = found.some((t) => t.name.toLowerCase() === q.toLowerCase());
  return `<div class="stack" style="gap:0.4rem">${found.map((t) => { const on = x.added.includes(t.name);
    return `<button class="evrow" data-act="labAddTest" data-t="${esc(t.name)}" ${on ? 'aria-pressed="true"' : ''}><span class="what">${esc(t.name)}<div class="muted small" style="font-weight:400">${esc([t.plain, t.panel].filter(Boolean).join(' · '))}${t.had ? ' · you’ve had this' : ''}</div></span><span class="${on ? 'ok' : 'muted'}">${on ? 'Added' : icon('plus', 22)}</span></button>`; }).join('')}
    ${exact ? '' : `<button class="btn2" data-act="labNewTest">+ Add “${esc(q)}” as a new test</button>`}</div>`;
}
function labAddHtml() {
  const x = st.lab, docs = doctorRecords();
  const head = `<section class="card stack"><label class="stack"><span class="label">Date of the blood work</span><input class="input" type="date" data-lf="date" value="${esc(x.date)}" max="${today()}"></label>
      ${docs.length ? `<div><span class="label">Ordered by</span><div class="chips" style="margin-top:0.3rem">${docs.map((r) => `<button class="chip" data-act="labWho" data-id="${esc(r.id)}" aria-pressed="${x.orderedBy === r.id}">${esc(r.data.name)}</button>`).join('')}</div></div>` : ''}</section>`;
  const source = (verb) => `<div class="stack"><button class="btn main" data-act="labSrc" data-s="pdf">${icon('list', 24)} Pick the PDF from the portal</button>
      <button class="btn2" data-act="labSrc" data-s="camera">${icon('camera', 22)} Take a photo of the paper</button>
      <button class="btn2" data-act="labSrc" data-s="photo">Pick a photo I already took</button>
      <p class="muted small" style="margin:0">${verb} It’s locked on this phone before it’s saved, like everything else.</p></div>
      <section class="note small" style="margin:0">From your doctor’s portal: open the message with the report, tap <strong>Download</strong>, then come back here and tap <strong>Pick the PDF from the portal</strong>.</section>`;
  const err = st.msg ? `<p class="bad">${esc(st.msg)}</p>` : '';
  let body;
  if (!x.how) {
    body = `${head}<p class="label" style="margin:0">How do you want to add them?</p>
      ${LAB_WAYS.map(([id, ic, t, sub]) => `<button class="icard" data-act="labHow" data-h="${id}">${icon(ic, 28)}<div class="body"><div class="title">${esc(t)}</div><div class="muted">${esc(sub)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}`;
  } else if (x.how === 'type') {
    const known = labs.lastKnown(st.labs || []);
    const names = Object.keys(known).length ? Object.keys(known) : labs.TESTS.filter((t) => [labs.PANELS[0], labs.PANELS[1], labs.PANELS[2], labs.PANELS[3]].includes(t.panel)).map((t) => t.name);
    const byPanel = {};
    for (const n of names) (byPanel[known[n]?.panel || labs.panelOf(n)] ||= []).push(n);
    const row = (n) => { const k = known[n], range = x.ranges[n] ?? k?.range ?? '', unit = x.units[n] ?? k?.unit ?? labs.testInfo(n)?.unit ?? '';
      return `<div class="stack" style="padding:0.5rem 0;border-top:1px solid var(--line);gap:0.3rem"><div class="row" style="align-items:center;flex-wrap:nowrap"><span style="flex:1">${testLabel(n)}</span>
        <input class="input" style="flex:0 0 6.5rem" inputmode="decimal" data-lv="${esc(n)}" aria-label="${esc(n)}" value="${esc(x.vals[n] ?? '')}"><span class="muted small" style="min-width:3.2rem">${esc(unit)}</span></div>
        ${k && x.ranges[n] == null ? `<div class="muted small">Range ${esc(k.range || 'none')}, from last time · <button class="link" style="min-height:0;padding:0" data-act="labRangeEdit" data-t="${esc(n)}">Change</button></div>`
          : `<input class="input" data-lr="${esc(n)}" value="${esc(range)}" placeholder="Range as printed, like 3.4 - 10.8" aria-label="Range for ${esc(n)}">`}</div>`; };
    for (const p of Object.keys(byPanel)) byPanel[p] = byPanel[p].filter((n) => !x.added.includes(n));
    const panels = Object.keys(byPanel).filter((p) => byPanel[p].length).sort((a, b) => labs.PANELS.indexOf(a) - labs.PANELS.indexOf(b));
    body = `${head}<p class="label" style="margin:0">Type the numbers from the report</p>
      <section class="card stack"><label class="stack"><span class="label">Find a test</span><input id="labSearch" class="input" type="search" value="${esc(x.search)}" placeholder="Start typing, like A1c or kidney" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <div id="labFound">${labFoundHtml()}</div></section>
      ${x.added.length ? `<section class="card"><p class="label">Adding</p>${x.added.map(row).join('')}</section>` : ''}
      ${x.extra.map((e, i) => `<section class="card stack"><p class="label" style="margin:0">A test that’s not here</p>
        <label class="stack"><span class="label">Test name, as printed</span><input class="input" data-le="test" data-i="${i}" value="${esc(e.test)}" placeholder="For example CA 27.29" autocomplete="off"></label>
        <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Number</span><input class="input" inputmode="decimal" data-le="value" data-i="${i}" value="${esc(e.value)}"></label><label class="stack" style="flex:1"><span class="label">Unit</span><input class="input" data-le="unit" data-i="${i}" value="${esc(e.unit)}" placeholder="U/mL"></label></div>
        <label class="stack"><span class="label">Reference range, as printed</span><input class="input" data-le="range" data-i="${i}" value="${esc(e.range)}" placeholder="For example 0.0 - 38.6, or >59, or Not Estab."></label></section>`).join('')}
      <p class="muted small" style="margin:0">Or open the parts your report has. Leave a test empty if it wasn’t done.</p>
      ${panels.map((p) => { const open = !!x.open[p]; return `<section class="card"><button class="foldrow" data-act="labTypeFold" data-p="${esc(p)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(p)}</span><strong>${byPanel[p].length} tests</strong> <span class="muted small">· tap to type them</span></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>${open ? byPanel[p].map(row).join('') : ''}</section>`; }).join('')}
      <button class="btn2" data-act="labExtra">+ A test that’s not here</button>
      <p class="muted small" style="margin:0">Copy each range from the report. Lifehack never makes one up, and a test with no range is never marked High or Low.</p>
      ${x.file ? `<p class="ok" style="margin:0">The report is kept with these results.</p>` : `<button class="btn2" data-act="labAttach">Also keep the PDF or a photo of the report</button>`}
      ${err}<button class="btn main" data-act="labSave">Save these results</button>`;
  } else if (x.how === 'read') {
    if (x.reading) body = `${head}<section class="card stack"><p style="margin:0"><strong>${esc(x.reading)}</strong></p><p class="muted small" style="margin:0">This stays on this phone. A photo can take up to a minute.</p></section>`;
    else if (!x.read) body = `${head}${source('Lifehack reads the numbers right on this phone.')}`;
    else {
      const panels = [...new Set(x.read.map((r) => r.panel))];
      const row = (r, i) => `<div class="row" style="align-items:center;flex-wrap:nowrap;padding:0.4rem 0;border-top:1px solid var(--line)"><span style="flex:1">${testLabel(r.test)}<br><span class="muted small">Range ${esc(r.range || 'none')} ${esc(r.unit)}</span>${r.check ? `<br><span class="pill due">Check this one</span> <span class="small">${esc(r.check)}</span>` : ''}${r.reportFlag ? `<br><span class="small">Report says ${r.reportFlag === 'H' ? 'High' : 'Low'}</span>` : ''}</span>
        <input class="input" style="flex:0 0 6.5rem" data-lread="${i}" aria-label="${esc(r.test)}" value="${esc(r.value)}"></div>${!r.range || r.check ? `<input class="input" data-lreadr="${i}" value="${esc(r.range)}" placeholder="Range as printed, like 3.4 - 10.8" aria-label="Range for ${esc(r.test)}">` : ''}`;
      body = x.read.length ? `${head}<section class="card stack"><p class="label" style="margin:0">Here’s what Lifehack read</p><p class="muted small" style="margin:0">${x.readDate ? `Collected ${esc(shortDay(x.readDate))}, as printed on the report. ` : ''}Check each number against the report before you save. Tap a number to fix it.</p>
          ${panels.map((p) => `<p class="label" style="margin:0.5rem 0 0">${esc(p)}</p>${x.read.map((r, i) => (r.panel === p ? row(r, i) : '')).join('')}`).join('')}
          <p class="muted small" style="margin:0">It found ${x.read.length} test${x.read.length === 1 ? '' : 's'}. Missing one? <button class="link" style="min-height:0;padding:0" data-act="labHow" data-h="type">Type it in</button></p></section>
        ${err}<button class="btn main" data-act="labSave">Save these results</button>`
        : `${head}<section class="card stack"><p style="margin:0"><strong>Lifehack couldn’t find numbers it knows on this report.</strong></p><p class="muted small" style="margin:0">The report is kept. You can type the numbers instead.</p><button class="btn2" data-act="labHow" data-h="type">Type them in</button></section>${err}<button class="btn main" data-act="labSaveKeep">Just keep the report</button>`;
    }
  } else {
    body = !x.file ? `${head}<label class="stack card"><span class="label">What is it? (optional)</span><input class="input" data-lf="title" value="${esc(x.title)}" placeholder="For example Blood work, Eye pressure test" autocomplete="off"></label>${source('You can have Lifehack read the numbers later.')}`
      : `${head}<section class="card stack">${icon('list', 34)}<strong>${x.file.kind === 'pdf' ? 'PDF' : 'Photo'} ready to keep.</strong><p class="muted small" style="margin:0">It shows under Lab results → Reports kept. Tap it any time to view it, or to have Lifehack read the numbers.</p></section>
      ${err}<button class="btn main" data-act="labSaveKeep">Keep this report</button>`;
  }
  return `<main class="screen">${x.how && !x.reading ? `<button class="btn2" style="align-self:flex-start" data-act="labHow" data-h="">‹ Another way</button>` : ''}${body}</main>`;
}
async function readLabFile(file) {
  const x = st.lab;
  x.reading = file.kind === 'pdf' ? 'Reading the PDF…' : 'Reading the photo…'; render();
  try {
    const text = file.kind === 'pdf' ? await pdfText(file.bytes) : await photoText(new Blob([file.original || file.bytes], { type: file.original?.type || 'image/jpeg' }));
    const out = labs.parseReport(text, { photo: file.kind !== 'pdf' });
    x.read = out.results; x.readDate = out.collected;
    if (out.collected && out.collected <= today()) x.date = out.collected;
  } catch (e) {
    logProblem('Reading a report: ' + e.message);
    x.read = [];
  }
  x.reading = ''; render();
}

// ---- Expenses on a calendar item, with a receipt photo ----
function eventExpensesHtml(eventId, date, title) {
  const list = expenses.expensesOn(st.expenses || [], eventId, date);
  return `<section class="card"><p class="label">What it cost</p>
    ${list.length ? list.map((r) => `<div class="kv"><span>${esc(r.data.kind)}${r.data.note ? `<br><span class="muted small">${esc(r.data.note)}</span>` : ''}${r.data.file ? `<br>${fileBtn(r.data.file, 'event', `${r.data.kind}, ${title}`, 'Receipt')}` : ''}</span>
      <span style="text-align:right"><span class="money">${esc(usd2(r.data.amount))}</span>${canEdit() ? `<br><button class="link" data-act="expDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>`).join('')
      + (list.length > 1 ? `<div class="kv total"><span>Total</span><span class="money">${esc(usd2(expenses.total(list)))}</span></div>` : '') : '<p class="muted" style="margin:0">Nothing yet.</p>'}
    ${canEdit() ? `<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="expNew" data-id="${esc(eventId)}" data-d="${date}">+ Add an expense</button>` : ''}</section>`;
}
function expAddHtml() {
  const x = st.exp, keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return `<main class="screen"><p class="muted" style="margin:0">${esc(x.title)} · ${esc(shortDay(x.date))}</p>
    <div class="chips" role="group" aria-label="What for">${expenses.EXPENSE_KINDS.map((k) => `<button class="chip" data-act="expKind" data-k="${k}" aria-pressed="${x.kind === k}">${k}</button>`).join('')}</div>
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(Number(x.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="expPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    ${x.file ? `<p class="ok" style="margin:0">Receipt photo added.</p>` : `<button class="btn2 linkbtn" data-act="expPhoto">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-ef="note" value="${esc(x.note || '')}" placeholder="For example Paid at the front desk" autocomplete="off"></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="expSave" ${Number(x.pad) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="expCancel">Cancel</button></main>`;
}
// Money → Spending by event: each item's expenses, and second tithe by holy day.
function spendingHtml() {
  const groups = expenses.spendingByEvent(st.expenses || [], st.titheExp || [], { holyName: (id) => `${holyName(id)} ${id.slice(0, 4)}`, groupOf: tithes.groupId });
  if (!groups.length) return '<main class="screen"><section class="card"><p class="muted" style="margin:0">Nothing yet. Add an expense to any calendar item (open it, then + Add an expense), or a second tithe expense in Tithes.</p></section></main>';
  return `<main class="screen">${groups.map((g) => {
    const open = st.spendOpen === g.key;
    return `<section class="card"><button class="foldrow" data-act="spendFold" data-k="${esc(g.key)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(g.first === g.last ? shortDay(g.last) : `${mdyShort(g.first)} – ${shortDay(g.last)}`)}</span><strong>${esc(g.title)}</strong> · <span class="money">${esc(usd2(g.total))}</span>${g.own ? `<div class="small" style="color:var(--amber)">${esc(usd2(g.own))} from my own money</div>` : ''}</span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
      ${open ? g.items.map((i) => `<div class="kv"><span>${esc(shortDay(i.date))}<br><span class="muted small">${esc(i.kind)}${i.note ? ' · ' + esc(i.note) : ''}</span>${i.own ? `<br><span class="small" style="color:var(--amber)">${esc(usd2(i.own))} from my own money</span>` : ''}${i.file ? `<br>${fileBtn(i.file, 'spending', `${g.title}, ${i.kind}`, 'Receipt')}` : ''}</span><span class="money">${esc(usd2(i.amount))}</span></div>`).join('') : ''}</section>`;
  }).join('')}<p class="muted small">Your own record of what things cost, not financial advice.</p></main>`;
}

// ---- Desserts for next door ----
function dessertsHtml() {
  const names = dessertNames(), dl = [...(st.deliveries || [])].sort((a, b) => b.data.date.localeCompare(a.data.date));
  const who = desserts.usualRecipient(st.deliveries || []);
  const list = desserts.longestAgo(names, st.deliveries || []);
  return `<main class="screen">
    ${canEdit() && who ? `<button class="btn main" data-act="dessertLogOpen" data-today="1">Made one today for ${esc(who)}</button>` : ''}
    ${canEdit() ? `<button class="${who ? 'btn2' : 'btn main'}" data-act="dessertLogOpen">+ Log a dessert delivery</button>` : ''}
    <section class="card"><p class="label">Haven’t made in a while</p>${list.map((x) => `<div class="kv"><span>${esc(x.name)}</span><span class="${!x.last || daysBetween(x.last, today()) > desserts.A_WHILE ? 'bad' : 'muted'}">${x.last ? esc(shortDay(x.last)) : 'Never made'}</span></div>`).join('')}</section>
    <section class="card"><p class="label">Delivered</p>${dl.length ? dl.slice(0, 30).map((r) => `<div class="kv"><span>${esc(r.data.dessert)}${r.data.to ? `<br><span class="muted">${esc(r.data.to)}</span>` : ''}</span><span style="text-align:right"><span class="muted">${esc(shortDay(r.data.date))}</span>${canEdit() ? `<br><button class="link" data-act="dessertDeliveryDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>`).join('') : '<p class="muted" style="margin:0">None yet.</p>'}</section>
    <section class="card stack"><p class="label">Desserts I make</p><p class="muted small" style="margin:0">These are the choices when you log a delivery.</p>
      ${names.map((n, i) => { const rid = dessertLinks()[n], rec = rid && recipeById(rid); return `<div class="kv"><span>${esc(n)}${rec ? `<br><button class="link" style="min-height:0;padding:0" data-act="recipeOpen" data-id="${esc(rid)}">See the recipe</button>` : canEdit() ? `<br><button class="link" style="min-height:0;padding:0" data-act="dessertLinkOpen" data-n="${esc(n)}">Link a recipe</button>` : ''}</span>${canEdit() && names.length > 1 ? `<button class="link" data-act="dessertRemove" data-i="${i}">Remove</button>` : ''}</div>`; }).join('')}
      ${canEdit() ? `<div class="row" style="flex-wrap:nowrap"><input id="dNew" class="input" placeholder="New dessert" aria-label="New dessert" autocomplete="off"><button class="btn" style="flex:0 0 auto" data-act="dessertAdd">Add</button></div>` : ''}
      ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}</section>
  </main>`;
}
function dessertLogHtml() {
  const x = st.dlog, names = dessertNames();
  return `<main class="screen">
    <section class="card stack"><p class="label">Which dessert?</p><div class="chips">${names.map((n) => `<button class="chip" data-act="dessertPick" data-n="${esc(n)}" aria-pressed="${x.dessert === n}">${esc(n)}</button>`).join('')}</div></section>
    <label class="stack"><span class="label">Who for</span><input class="input" data-df6="to" value="${esc(x.to)}" placeholder="For example Joan next door" autocomplete="off"></label>
    <section class="card stack"><p class="label">Which day?</p><div class="row">${[today(), addDays(today(), -1)].map((d) => `<button class="chip" data-act="dessertDay" data-d="${d}" aria-pressed="${x.date === d}">${esc(dayLabel(d))}</button>`).join('')}</div>
      <input class="input" type="date" data-df6="date" value="${esc(x.date)}" max="${today()}" aria-label="Pick another day"></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="dessertSave">Save</button><button class="btn2" data-act="go" data-to="desserts">Cancel</button></main>`;
}
async function saveDessertNames(names) { st.dessertList = names; await store.put('desserts', { names, links: st.dessertLinks || {} }, { id: DESSERTS_ID }); }
// A dessert can link to its recipe in the recipe box (Phase 7).
async function saveDessertLinks(links) { st.dessertLinks = links; await store.put('desserts', { names: dessertNames(), links }, { id: DESSERTS_ID }); }

// ---- Phase 6 taps. Returns true when it handled the tap. ----
// The whole lab report goes, its results and its PDF or photo, with Undo.
async function deleteLab(r) {
  await store.remove(r.id); st.labs = st.labs.filter((x) => x.id !== r.id);
  if (st.labSel === r.id) st.labSel = null;
  const day = shortDay(r.data.date);
  const text = !r.data.results.length ? `Deleted the lab report from ${day}.` : r.data.file ? `Deleted the lab report from ${day} and its records.` : `Deleted the lab results from ${day}.`;
  offerUndo(text, async () => { await store.put('labs', r.data, { id: r.id, date: r.data.date }); st.labs.push(r); }, { files: photos.filesOf('labs', r.data) });
}
async function recordsAction(act, b) {
  const d = b.dataset;
  if (P6_EDITS.includes(act) && !canEdit()) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'fileOpen': await openFile({ id: d.id, kind: d.k }, d.back, d.title); return true;
    // birthdays
    case 'bdayNew': st.bday = { id: null, name: '', date: '', remind: { ...birthdays.DEFAULT_REMIND } }; set({ screen: 'bdayEdit', msg: '' }); return true;
    case 'bdayOpen': {
      const r = (st.bdays || []).find((x) => x.id === d.id);
      if (!r) return true;
      if (!canEdit()) { set({ screen: 'birthdays' }); return true; }
      st.bday = { id: r.id, name: r.data.name, date: r.data.date, remind: { ...birthdays.DEFAULT_REMIND, ...r.data.remind } }; set({ screen: 'bdayEdit', msg: '' }); return true;
    }
    case 'bdayLead': st.bday.remind[d.k] = !st.bday.remind[d.k]; render(); return true;
    case 'bdaySave': {
      const { birthday, error } = birthdays.cleanBirthday(st.bday, today());
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('birthdays', birthday, st.bday.id ? { id: st.bday.id } : {});
      st.bdays = [...st.bdays.filter((r) => r.id !== id), { id, table: 'birthdays', data: birthday }];
      const n = birthdays.nextBirthday(birthday, today());
      st.bday = null; remindersChanged();
      set({ screen: 'birthdays', msg: '' });
      toast(`${birthday.name}’s birthday is on your calendar every year. Next: ${shortDay(n.date)}, turns ${n.turns}.`);
      return true;
    }
    case 'bdayDelete': {
      const r = st.bdays.find((x) => x.id === st.bday.id);
      await store.remove(r.id); st.bdays = st.bdays.filter((x) => x.id !== r.id); st.bday = null; remindersChanged();
      set({ screen: 'birthdays' });
      offerUndo(`Deleted ${r.data.name}’s birthday.`, async () => { await store.put('birthdays', r.data, { id: r.id }); st.bdays.push(r); remindersChanged(); });
      return true;
    }
    // Bible study
    case 'bibleTestament': st.bibleTestament = d.t; render(); return true;
    case 'bibleBook': st.bibleBook = d.b || null; render(); if (d.b) document.querySelector('.chgrid')?.closest('.card')?.scrollIntoView({ block: 'start' }); return true;
    case 'bibleNext': {
      const book = d.b, ch = Number(d.c);
      await markBible(book, [ch], true);
      offerUndo(`Marked ${bible.chapterName(book, ch)} studied.`, async () => { await markBible(book, [ch], false); });
      return true;
    }
    case 'bibleCh': {
      const book = st.bibleBook, ch = Number(d.c), on = !(st.bibleMarks[book]?.chapters || []).includes(ch);
      await markBible(book, [ch], on); render(); return true;
    }
    case 'bibleBookAll': await markBible(st.bibleBook, Array.from({ length: bible.chaptersOf(st.bibleBook) }, (_, i) => i + 1), true); toast(`Marked all of ${st.bibleBook} studied.`); render(); return true;
    case 'bibleBookClear': {
      const book = st.bibleBook, before = st.bibleMarks[book];
      await markBible(book, before?.chapters || [], false);
      offerUndo(`Cleared ${book}.`, async () => { if (before) { await store.put('bible', before, { id: bibleRecId(book) }); st.bibleMarks[book] = before; } });
      return true;
    }
    // History
    case 'vFilter': st.vFilter = JSON.parse(d.v); render(); return true;
    case 'newDoctor': st.cdraft = { ...contacts.emptyContact('doctor'), id: null }; st.cReturn = 'health'; set({ screen: 'contactEdit', msg: '' }); return true;
    case 'procNew': st.proc = { id: null, what: '', who: '', when: '', notes: '' }; set({ screen: 'procEdit', msg: '' }); return true;
    case 'procOpen': { const r = st.procs.find((x) => x.id === d.id); if (!r) return true; if (!canEdit()) return true; st.proc = { id: r.id, ...r.data }; set({ screen: 'procEdit', msg: '' }); return true; }
    case 'procSave': {
      const { procedure, error } = visits.cleanProcedure(st.proc);
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('procedures', procedure, st.proc.id ? { id: st.proc.id } : {});
      st.procs = [...st.procs.filter((r) => r.id !== id), { id, table: 'procedures', data: procedure }];
      st.proc = null; st.htab = 'history'; set({ screen: 'health', msg: '' }); toast('Saved.'); return true;
    }
    case 'procDelete': {
      const r = st.procs.find((x) => x.id === st.proc.id);
      await store.remove(r.id); st.procs = st.procs.filter((x) => x.id !== r.id); st.proc = null; st.htab = 'history';
      set({ screen: 'health' });
      offerUndo(`Deleted ${r.data.what}.`, async () => { await store.put('procedures', r.data, { id: r.id }); st.procs.push(r); });
      return true;
    }
    // Lab results
    case 'labMode': st.labMode = d.m; render(); return true;
    case 'labPick': st[d.k] = d.id; st.labAsk = null; render(); return true;
    case 'labFold': { st.labOpen ||= {}; st.labOpen[d.k] = !(st.labOpen[d.k] ?? d.auto === 'true'); render(); return true; }
    case 'labTest': { const cur = (st.labShown || []).filter((n) => n !== d.t); st.labTests = [...cur.slice(-1), d.t]; render(); return true; }
    case 'labAddOpen': {
      const left = labs.fileToRemoveOnSwap(st.lab); // a file from one she left without saving
      if (left) await store.removeFile(left);
      st.lab = newLabDraft(); set({ screen: 'labAdd', msg: '' }); return true;
    }
    case 'labHow': st.lab.how = d.h || null; if (d.h !== 'type') { st.lab.read = d.h === 'read' && st.lab.file ? null : st.lab.read; } set({ msg: '' }); if (d.h === 'read' && st.lab.file?.bytes) await readLabFile(st.lab.file); return true;
    case 'labWho': st.lab.orderedBy = d.id; render(); return true;
    case 'labTypeFold': st.lab.open[d.p] = !st.lab.open[d.p]; render(); return true;
    case 'labRangeEdit': st.lab.ranges[d.t] = labs.lastKnown(st.labs || [])[d.t]?.range || ''; render(); return true;
    case 'labExtra': st.lab.extra.push({ test: '', value: '', unit: '', range: '' }); render(); return true;
    case 'labAddTest': {
      const x = st.lab;
      if (!x.added.includes(d.t)) x.added.push(d.t);
      x.search = ''; render();
      document.querySelector(`[data-lv="${CSS.escape(d.t)}"]`)?.focus();
      return true;
    }
    case 'labNewTest': {
      const x = st.lab;
      x.extra.push({ test: x.search.trim().slice(0, 60), value: '', unit: '', range: '' }); x.search = ''; render();
      document.querySelector(`[data-le="value"][data-i="${x.extra.length - 1}"]`)?.focus();
      return true;
    }
    case 'labSrc':
    case 'labAttach': {
      const f = await addFile(act === 'labAttach' ? 'photo' : d.s);
      if (!f) return true;
      const old = labs.fileToRemoveOnSwap(st.lab); // never the kept report's own file
      if (old) await store.removeFile(old);
      st.lab.file = f;
      if (st.lab.how === 'read') await readLabFile(f); else render();
      return true;
    }
    case 'labReadKept': {
      const r = labById(d.id);
      if (!r?.data.file) return true;
      st.lab = newLabDraft({ how: 'read', date: r.data.date, orderedBy: r.data.orderedBy, title: r.data.title, file: r.data.file, replaces: r.id, kept: r.data.file.id });
      set({ screen: 'labAdd', msg: '' });
      const bytes = await store.getFile(r.data.file.id, API_URL, await store.getMeta('token'));
      if (!bytes) { st.lab.read = []; set({ msg: "This report hasn't reached this phone yet. Try again on Wi-Fi." }); return true; }
      st.lab.file = { ...r.data.file, bytes };
      await readLabFile(st.lab.file); return true;
    }
    case 'labSave':
    case 'labSaveKeep': {
      const x = st.lab;
      let results = [];
      if (act === 'labSave' && x.how === 'read') results = x.read || [];
      else if (act === 'labSave') {
        const known = labs.lastKnown(st.labs || []);
        results = Object.entries(x.vals).filter(([, v]) => String(v).trim() !== '').map(([test, value]) => ({ test, value, panel: known[test]?.panel, unit: x.units[test] ?? known[test]?.unit, range: x.ranges[test] ?? known[test]?.range ?? '' }))
          .concat(x.extra.filter((e) => e.test.trim() && String(e.value).trim() !== ''));
      }
      const { report, error } = labs.cleanReport({ date: x.date, orderedBy: x.orderedBy, title: x.title, results, file: x.file }, today());
      if (error) { set({ msg: error }); return true; }
      const id = await store.put('labs', report, x.replaces ? { id: x.replaces, date: report.date } : { date: report.date });
      const gone = labs.fileToRemoveOnSave(x); // the kept report's old file, now replaced
      if (gone) await store.removeFile(gone);
      st.labs = [...st.labs.filter((r) => r.id !== id), { id, table: 'labs', date: report.date, data: report }];
      st.lab = null; st.htab = 'labs'; st.labSel = report.results.length ? id : st.labSel; st.labMode = 'date';
      set({ screen: 'health', msg: '' });
      const out = report.results.filter((r) => labs.flagOf(r)).length;
      toast(report.results.length ? `Saved ${report.results.length} result${report.results.length === 1 ? '' : 's'}${out ? `, ${out} outside the range on the report` : ''}.` : 'Kept. Find it under Reports kept.');
      return true;
    }
    case 'labDelete': {
      const r = labById(d.id);
      if (!r) return true;
      if (r.data.file && r.data.results.length) { st.labAsk = r.id; render(); return true; } // asks first: labAskHtml
      await deleteLab(r); return true;
    }
    case 'labDeleteAll': { const r = labById(d.id); st.labAsk = null; if (r) await deleteLab(r); else render(); return true; }
    case 'labDeleteFile': {
      const r = labById(d.id);
      st.labAsk = null;
      if (!r?.data.file) { render(); return true; }
      const data = { ...r.data, file: null };
      await store.put('labs', data, { id: r.id, date: data.date });
      st.labs = st.labs.map((x) => (x.id === r.id ? { ...x, data } : x));
      offerUndo(`Deleted the ${r.data.file.kind === 'pdf' ? 'PDF' : 'photo'} of the lab report from ${shortDay(r.data.date)}. Its results are kept.`, async () => { await store.put('labs', r.data, { id: r.id, date: r.data.date }); st.labs = st.labs.map((x) => (x.id === r.id ? r : x)); }, { files: photos.filesOf('labs', r.data) });
      return true;
    }
    case 'labAskNo': st.labAsk = null; render(); return true;
    // Expenses
    case 'expNew': {
      const ev = evById(d.id)?.data;
      const who = contactName(ev?.contactId), t = ev?.title || '';
      st.exp = { eventId: d.id, date: d.d, title: who && !t.includes(who) ? `${who} · ${t}` : t, kind: ev?.kind === 'appointment' ? 'Copay' : 'Other', pad: '', note: '', file: null };
      set({ screen: 'expAdd', msg: '' }); return true;
    }
    case 'expKind': st.exp.kind = d.k; render(); return true;
    case 'expPad': {
      const x = st.exp, k = d.k;
      if (k === '⌫') x.pad = x.pad.slice(0, -1);
      else if (k === '.') { if (!x.pad.includes('.')) x.pad = (x.pad || '0') + '.'; }
      else if (!/\.\d\d$/.test(x.pad) && x.pad.replace('.', '').length < 7) x.pad = x.pad === '0' ? k : x.pad + k;
      render(); return true;
    }
    case 'expPhoto': { const f = await addFile('camera'); if (f) { st.exp.file = { id: f.id, kind: f.kind }; render(); } return true; }
    case 'expCancel': if (st.exp?.file) await store.removeFile(st.exp.file.id); st.exp = null; set({ screen: 'event' }); return true;
    case 'expSave': {
      const x = st.exp, { expense, error } = expenses.cleanExpense({ amount: x.pad, kind: x.kind, note: x.note });
      if (error) { set({ msg: error }); return true; }
      const data = { ...expense, eventId: x.eventId, date: x.date, title: x.title, file: x.file || null };
      const id = await store.put('expenses', data, { date: x.date });
      st.expenses.push({ id, table: 'expenses', date: x.date, data });
      st.exp = null; set({ screen: 'event', msg: '' });
      offerUndo(`Saved ${usd2(data.amount)} ${data.kind.toLowerCase()}.`, async () => { await store.remove(id); st.expenses = st.expenses.filter((r) => r.id !== id); for (const f of photos.filesOf('expenses', data)) await store.removeFile(f); });
      return true;
    }
    case 'expDelete': {
      const r = st.expenses.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.expenses = st.expenses.filter((x) => x.id !== r.id);
      offerUndo(`Deleted the ${usd2(r.data.amount)} ${r.data.kind.toLowerCase()}.`, async () => { await store.put('expenses', r.data, { id: r.id, date: r.data.date }); st.expenses.push(r); }, { files: photos.filesOf('expenses', r.data) });
      return true;
    }
    case 'spendFold': st.spendOpen = st.spendOpen === d.k ? null : d.k; render(); return true;
    case 'texpPhoto': { const f = await addFile('camera'); if (f) { st.texp.file = { id: f.id, kind: f.kind }; render(); } return true; }
    // Desserts
    case 'dessertLogOpen': st.dlog = { dessert: '', to: desserts.usualRecipient(st.deliveries), date: today() }; set({ screen: 'dessertLog', msg: '' }); return true;
    case 'dessertPick': st.dlog.dessert = d.n; render(); return true;
    case 'dessertDay': st.dlog.date = d.d; render(); return true;
    case 'dessertSave': {
      const { delivery, error } = desserts.cleanDelivery(st.dlog);
      if (error) { set({ msg: error }); return true; }
      if (delivery.date > today()) { set({ msg: 'Pick today or a day that has passed.' }); return true; }
      const id = await store.put('dessert_deliveries', delivery, { date: delivery.date });
      st.deliveries.push({ id, table: 'dessert_deliveries', date: delivery.date, data: delivery });
      st.dlog = null; set({ screen: 'desserts', msg: '' }); toast(`Logged ${delivery.dessert.toLowerCase()}.`); return true;
    }
    case 'dessertDeliveryDelete': {
      const r = st.deliveries.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.deliveries = st.deliveries.filter((x) => x.id !== r.id);
      offerUndo(`Deleted ${r.data.dessert.toLowerCase()} on ${shortDay(r.data.date)}.`, async () => { await store.put('dessert_deliveries', r.data, { id: r.id, date: r.data.date }); st.deliveries.push(r); });
      return true;
    }
    case 'dessertAdd': {
      const out = desserts.addName(dessertNames(), document.getElementById('dNew')?.value);
      if (out.error) { set({ msg: out.error }); return true; }
      await saveDessertNames(out.names); set({ msg: '' }); return true;
    }
    case 'dessertRemove': {
      const names = dessertNames(), i = Number(d.i), name = names[i];
      await saveDessertNames(names.filter((_, j) => j !== i));
      offerUndo(`Removed ${name}.`, async () => { await saveDessertNames(names); });
      return true;
    }
    case 'addBirthday': st.bday = { id: null, name: '', date: '', remind: { ...birthdays.DEFAULT_REMIND } }; set({ screen: 'bdayEdit', msg: '' }); return true;
    default: return false;
  }
}

// ---------- Phase 7: groceries and the recipe box (docs/GROCERIES-PLAN.md) ----------
// Her list, stores, settings and recipes are encrypted records like everything else. This
// week's deals are shared data from the Worker, kept on this phone (device meta) so the store
// lists still work in a store with no signal. Her list is matched on the phone and never sent.
const FOOD_SCREENS = ['food', 'gItem', 'gStore', 'gAddStore', 'recipe', 'recipeList', 'recipeEdit', 'dessertLink'];
const P7_EDITS = ['gAdd', 'gSuggest', 'gAgain', 'gItemSave', 'gItemRemove', 'gCheck', 'gClear', 'gRule', 'gUsual', 'gStoreRemove', 'gStoreAdd', 'gFewer', 'rListSave', 'rAdd', 'rSave', 'rDelete', 'rEdit', 'rNotesSave', 'dessertLinkPick', 'gAddStoreOpen', 'rToList'];
const GROCERY_SETTINGS_ID = 'grocery-settings';
const storeRecId = (chain) => 'grocery-store-' + chain;
const NO_RECIPE = "Couldn't read a recipe on that page. Type it in, or take a photo.";

async function loadFood() {
  st.gItems = await store.all('grocery_item');
  const recs = await store.all('grocery_store');
  st.gStores = recs.length ? recs.map((r) => r.data) : grocery.DEFAULT_STORES.map((s) => ({ ...s })); // defaults stay unsaved until she changes one
  st.gSettings = (await store.get(GROCERY_SETTINGS_ID))?.data || { fewerStops: false };
  st.recipes = await store.all('recipe');
  st.gDeals = (await store.getMeta('groceryDeals')) || null;
  await morningClear();
}
// Anything still checked off the morning after leaves the list by itself (her phone only, so
// two phones don't both do it; a helper's phone just shows what syncs).
async function morningClear() {
  if (st.helper) return;
  for (const r of grocery.toClearByMorning(st.gItems || [], today())) await putItem(r.id, grocery.cleared(r.data));
}
async function putItem(id, data) {
  const newId = await store.put('grocery_item', data, id ? { id } : {});
  st.gItems = [...st.gItems.filter((r) => r.id !== newId), { id: newId, table: 'grocery_item', data }];
  return newId;
}
async function saveStores(stores) {
  const before = st.gStores;
  st.gStores = stores;
  for (const s of stores) await store.put('grocery_store', s, { id: storeRecId(s.chain) });
  for (const s of before) if (!stores.some((x) => x.chain === s.chain)) await store.remove(storeRecId(s.chain));
}
const gListed = () => grocery.onList(st.gItems || []);
const dealsByChain = () => Object.fromEntries(Object.entries(st.gDeals?.stores || {}).map(([c, x]) => [c, x.status === 'ok' ? x.items || [] : []]));
const gPlan = () => grocery.storePlan({ items: gListed(), stores: st.gStores, deals: dealsByChain(), fewerStops: !!st.gSettings?.fewerStops });
const qtyNote = (d) => [d.qty, d.note].filter(Boolean).join(' · ');
const zip = () => (/^\d{5}$/.test(st.settings?.home?.zip || '') ? st.settings.home.zip : DEFAULT_HOME.zip);

// Asks the Worker for this week's saved deals at her stores (store names and zip code only).
async function fetchDeals({ quiet = false } = {}) {
  const stores = grocery.sortStores(st.gStores).map((s) => s.chain);
  if (!stores.length) return;
  const counts = st.gDeals ? grocery.matchedCounts(gPlan()).map(([c, n]) => `${c}:${n}`).join(',') : '';
  try {
    const out = await account.api(`/api/grocery/deals?stores=${stores.join(',')}&zip=${zip()}&tz=${encodeURIComponent(zone())}${counts ? '&matched=' + counts : ''}`, { token: await store.getMeta('token') });
    st.gDeals = out; st.gDealsError = '';
    await store.setMeta('groceryDeals', out);
  } catch (e) {
    st.gDealsError = e.code === 'offline' || e.code === 'maintenance'
      ? (st.gDeals ? `Can't reach Lifehack right now. These are the deals from ${shortDay(isoOf(st.gDeals.checkedAt))}.` : "Can't reach Lifehack right now. Your list is grouped by your usual store until it can.")
      : serverError(e);
    if (!st.gDeals) st.gDeals = { weekStart: '', checkedAt: Date.now(), stores: {}, offline: true };
    if (!quiet) logProblem('Groceries: ' + (e.code || e.message));
  }
  if (st.screen === 'food') render();
}
const isoOf = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: zone() });
const pendingDeals = () => Object.values(st.gDeals?.stores || {}).some((x) => x.status === 'pending');
async function openFood(tab) {
  if (tab) st.foodTab = tab;
  st.foodTab ||= 'groc';
  await morningClear();
  set({ screen: 'food', msg: '' });
  // Deals saved this week stay; a store still waiting for its search is checked again now and then.
  const stale = !st.gDeals || st.gDeals.weekStart !== weekOfDeals() || pendingDeals();
  if (st.gDeals && stale && navigator.onLine !== false) fetchDeals({ quiet: true });
  if (pendingDeals()) poll(() => fetchDeals({ quiet: true }), 60 * 1000);
}
// The deals week runs Wednesday to Tuesday, like most weekly ads.
const weekOfDeals = () => addDays(today(), -((weekday(today()) - 3 + 7) % 7));

function foodHtml() {
  const tabs = `<div class="htabs" role="tablist" aria-label="Food">${[['groc', 'cart', 'Groceries'], ['recipes', 'book', 'Recipe box']].map(([id, ic, l]) => `<button role="tab" class="chip" data-act="foodTab" data-t="${id}" aria-selected="${st.foodTab === id}" aria-pressed="${st.foodTab === id}">${icon(ic, 24)}${l}</button>`).join('')}</div>`;
  return `<main class="screen">${tabs}${st.foodTab === 'recipes' ? recipeBoxHtml() : groceriesHtml()}</main>`;
}
function gSuggestHtml() {
  const list = grocery.suggestions(st.gItems || [], st.gText || '');
  return list.length ? `<div class="suggest">${list.map((r) => `<button class="chip" data-act="gSuggest" data-id="${esc(r.id)}">${esc(r.data.name)}${r.data.qty ? ` · ${esc(r.data.qty)}` : ''}</button>`).join('')}</div>` : '';
}
function storeStatus(chain) {
  const x = st.gDeals?.stores?.[chain], name = grocery.chainName(chain);
  if (!st.gDeals || !x) return '';
  if (x.status === 'ok') return `${x.items.length} deal${x.items.length === 1 ? '' : 's'} this week`;
  if (x.status === 'empty') return 'No deals found this week';
  if (x.status === 'pending') return 'Looking for this week’s deals. Check back soon.';
  if (x.status === 'paused') return `Deals for ${name} are paused until ${mdy(x.until)}.`;
  if (x.status === 'off') return 'Weekly deals aren’t set up yet';
  return '';
}
function groceriesHtml() {
  const list = gListed(), usual = grocery.usualStore(st.gStores), again = grocery.buyAgain(st.gItems || []).filter(() => canEdit());
  const tag = (t) => (t === 'BOGO' ? '<span class="pill due">BOGO</span>' : `<span class="pill paid">${esc(t)}</span>`);
  const off = st.gDeals && Object.values(st.gDeals.stores || {}).every((x) => x.status === 'off');
  // Stores whose search hasn't run yet this week: no "No deal this week" until it has.
  const waiting = grocery.sortStores(st.gStores).filter((x) => st.gDeals?.stores?.[x.chain]?.status === 'pending').map((x) => grocery.chainName(x.chain));
  const row = (it) => {
    const d = it.rec.data, got = d.status === 'got';
    return `<div class="gitem ${got ? 'got' : ''}"><button class="gbox" data-act="gCheck" data-id="${esc(it.rec.id)}" role="checkbox" aria-checked="${got}" aria-label="${got ? 'Got' : 'Get'} ${esc(d.name)}">${got ? icon('check', 22) : ''}</button>
      <span class="gname"><strong>${esc(d.name)}</strong>${qtyNote(d) ? `<span class="muted small">${esc(qtyNote(d))}</span>` : ''}
        <span class="small">${it.deal ? `${tag(it.deal.tag)} <span class="money">${esc(grocery.priceText(it.deal))}</span>${it.deal.saves ? ` <span class="muted">saves ${esc(usd2(it.deal.saves))}</span>` : ''}` : `<span class="muted">${off || waiting.length ? '' : 'No deal this week'}</span>`}</span>
        ${it.loose && it.deal.wording ? `<span class="muted small">The ad says: “${esc(it.deal.wording)}”</span>` : ''}${it.moved ? '<span class="muted small">Moved here: Fewer stops</span>' : ''}</span></div>`;
  };
  let lists = '';
  if (st.gDeals) {
    const plan = gPlan();
    lists = `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><div><strong>Fewer stops</strong><div class="muted small">A lone deal that saves under $1 is bought at a store you're already going to.</div></div><button class="chip" style="flex:0 0 auto" data-act="gFewer" aria-pressed="${!!st.gSettings.fewerStops}">${st.gSettings.fewerStops ? 'On' : 'Off'}</button></div>
      ${waiting.length ? `<div class="note" style="margin:0">Still looking for this week’s deals at ${esc(waiting.join(', ').replace(/, ([^,]*)$/, ' and $1'))}. Check back soon.</div>` : ''}
      ${off ? '<div class="note" style="margin:0">Weekly deals aren’t set up yet, so everything goes to your usual store.</div>' : plan.noDeal.length && plan.usual && !waiting.length ? `<div class="note" style="margin:0">No deal this week for: ${esc(plan.noDeal.join(', '))}. These go to your usual store, ${esc(grocery.chainName(plan.usual))}.</div>` : ''}
      ${st.gDealsError ? `<p class="bad" style="margin:0">${esc(st.gDealsError)}</p>` : ''}</section>
      ${list.length ? '<p class="muted small" style="margin:0">In the store, tap a box when you have it. It moves to Got it.</p>' : ''}
      ${plan.groups.map((g) => {
        const need = g.items.filter((i) => i.rec.data.status !== 'got'), got = g.items.filter((i) => i.rec.data.status === 'got');
        return `<section class="card"><p class="label" style="margin:0">${esc(g.chain ? grocery.chainName(g.chain) : 'No store yet')} · ${need.length} item${need.length === 1 ? '' : 's'}${got.length ? `, ${got.length} got` : ''}</p>
          ${need.map(row).join('')}${got.length ? `<p class="label" style="margin:0.6rem 0 0">Got it</p>${got.map(row).join('')}` : ''}</section>`;
      }).join('')}
      ${list.some((r) => r.data.status === 'got') && canEdit() ? '<button class="btn2" data-act="gClear">Clear what I got</button><p class="muted small" style="margin:0">Anything still checked clears by itself the next morning.</p>' : ''}
      ${st.gDeals.checkedAt && !st.gDeals.offline ? `<p class="muted small" style="margin:0">Checked ${esc(shortDay(isoOf(st.gDeals.checkedAt)))}. Deals from each store's weekly ad (Walmart's Rollbacks), found by a weekly AI search and saved until the ads change. Your list isn't sent anywhere. Check prices at the store.</p>` : ''}`;
  }
  return `<section class="card stack"><p class="label">Shopping list</p>
      ${canEdit() ? `<div class="row" style="flex-wrap:nowrap"><input id="gItem" class="input" placeholder="Add an item" aria-label="Add an item" autocomplete="off" enterkeyhint="done" value="${esc(st.gText || '')}"><button class="btn" style="flex:0 0 auto" data-act="gAdd">Add</button></div>
      <div id="gSuggest">${gSuggestHtml()}</div>` : ''}
      ${st.msg ? `<p class="bad" style="margin:0">${esc(st.msg)}</p>` : ''}
      ${list.length ? [...list].sort((a, b) => a.data.name.localeCompare(b.data.name)).map((r) => `<button class="evrow" data-act="gItemOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}${r.data.status === 'got' ? ' <span class="pill paid">Got it</span>' : ''}${qtyNote(r.data) ? `<div class="muted small" style="font-weight:400">${esc(qtyNote(r.data))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">Nothing on the list.</p>'}
      ${list.length && canEdit() ? '<p class="muted small" style="margin:0">Tap an item to add a quantity ("2 lb") or a note ("the store brand").</p>' : ''}</section>
    ${again.length ? `<section class="card"><p class="label">Buy again</p>${again.slice(0, 12).map((r) => `<div class="kv"><span>${esc(r.data.name)}<br><span class="muted small">Bought ${r.data.timesBought} times</span></span><button class="btn2" style="flex:0 0 auto;min-width:5rem" data-act="gAgain" data-id="${esc(r.id)}">Add</button></div>`).join('')}</section>` : ''}
    <section class="card"><p class="label">My stores and rules</p>
      ${grocery.sortStores(st.gStores).map((x) => `<button class="evrow" data-act="gStoreOpen" data-c="${x.chain}"><span class="what">${esc(grocery.chainName(x.chain))}${usual?.chain === x.chain ? ' · usual store' : ''}<div class="muted small" style="font-weight:400">${esc(storeStatus(x.chain) || `Deals from its ${(grocery.CHAINS.find((c) => c.id === x.chain) || {}).src || 'weekly ad'}, found by AI`)}</div></span><span class="pill paid">${esc(grocery.ruleLabel(x.rule))}</span><span class="chev">${icon('chevron')}</span></button>`).join('') || '<p class="muted" style="margin:0">No stores yet.</p>'}
      ${canEdit() ? '<button class="btn2" data-act="gAddStoreOpen">+ Add a store</button>' : ''}</section>
    <button class="btn main" data-act="gSearch" ${st.busy ? 'disabled' : ''}>${st.gDeals && st.gDeals.weekStart === weekOfDeals() ? 'Check deals again' : "Find this week's deals"}</button>
    ${lists}`;
}
function gItemHtml() {
  const r = (st.gItems || []).find((x) => x.id === st.gItemId);
  if (!r) return '<main class="screen"><p class="muted">That item is gone.</p></main>';
  const ro = canEdit() ? '' : 'readonly';
  return `<main class="screen">
    <label class="stack"><span class="label">How much</span><input class="input" id="gQty" value="${esc(r.data.qty)}" placeholder="For example 2 lb, or 1 dozen" autocomplete="off" maxlength="30" ${ro}></label>
    <label class="stack"><span class="label">Note</span><input class="input" id="gNote" value="${esc(r.data.note)}" placeholder="For example the store brand" autocomplete="off" maxlength="80" ${ro}></label>
    ${r.data.fromRecipeId && recipeById(r.data.fromRecipeId) ? `<p class="muted small" style="margin:0">For ${esc(recipeById(r.data.fromRecipeId).data.title)}</p>` : ''}
    ${r.data.timesBought ? `<p class="muted small" style="margin:0">Bought ${r.data.timesBought} time${r.data.timesBought === 1 ? '' : 's'}${r.data.lastBought ? `, last on ${esc(shortDay(r.data.lastBought))}` : ''}.</p>` : ''}
    ${canEdit() ? '<button class="btn main" data-act="gItemSave">Save</button><button class="btn2" data-act="gItemRemove">Take it off the list</button>' : ''}</main>`;
}
function gStoreHtml() {
  const s = st.gStores.find((x) => x.chain === st.gStoreId), usual = grocery.usualStore(st.gStores);
  if (!s) return '<main class="screen"><p class="muted">That store isn’t one of yours.</p></main>';
  const name = grocery.chainName(s.chain);
  return `<main class="screen">
    <section class="card stack"><p class="label">Rule</p>${grocery.RULES.map((r) => `<button class="evrow" data-act="gRule" data-r="${r.id}" aria-pressed="${s.rule === r.id}"><span class="what">${esc(r.label)}<div class="muted small" style="font-weight:400">${esc(r.text)}</div></span>${s.rule === r.id ? `<span class="pill paid">${icon('check', 18)}</span>` : ''}</button>`).join('')}
      <p class="muted small" style="margin:0">Each item goes to the store with the best deal your rules allow. A BOGO counts as half price.</p></section>
    ${storeStatus(s.chain) ? `<p class="muted" style="margin:0">This week: ${esc(storeStatus(s.chain))}</p>` : ''}
    ${usual?.chain === s.chain ? `<div class="note" style="margin:0">${esc(name)} is your usual store. Items with no deal anywhere go here.</div>` : canEdit() ? '<button class="btn2" data-act="gUsual">Make this my usual store</button>' : ''}
    ${st.msg ? `<p class="bad" style="margin:0">${esc(st.msg)}</p>` : ''}
    ${canEdit() ? `<button class="btn2" data-act="gStoreRemove">Remove ${esc(name)}</button>` : ''}</main>`;
}
function gAddStoreHtml() {
  const left = grocery.CHAINS.filter((c) => !st.gStores.some((s) => s.chain === c.id));
  return `<main class="screen">
    <section class="card">${left.length ? left.map((c) => `<div class="kv"><span>${esc(c.name)}<br><span class="muted small">Deals from its ${esc(c.src)}</span></span><button class="btn2" style="flex:0 0 auto;min-width:5rem" data-act="gStoreAdd" data-c="${c.id}">Add</button></div>`).join('') : '<p class="muted" style="margin:0">Every store Lifehack can search is already yours.</p>'}</section>
    <p class="muted small">A new store is searched next Wednesday, or right away if this month's AI limit allows. Ask Jen if your store isn't here.</p></main>`;
}

// ---- the recipe box ----
const recipeById = (id) => (st.recipes || []).find((r) => r.id === id);
function recipeBoxHtml() {
  const list = recipes.searchRecipes(st.recipes || [], st.rSearch || '');
  return `<input id="rSearch" class="input" type="search" placeholder="Title, ingredient or tag" aria-label="Find a recipe" value="${esc(st.rSearch || '')}" autocomplete="off">
    <section class="card" id="rList">${recipeListHtml(list)}</section>
    ${canEdit() ? `<p class="label" style="margin:0">Add a recipe</p>
    <div class="row"><button class="btn2" data-act="rAdd" data-m="link">From a link</button><button class="btn2" data-act="rAdd" data-m="photo">From a photo</button><button class="btn2" data-act="rAdd" data-m="type">Type it</button></div>` : ''}`;
}
const recipeListHtml = (list) => list.map((r) => `<button class="evrow" data-act="recipeOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.title)}<div class="muted small" style="font-weight:400">${esc(recipes.sourceWords(r.data))}${r.data.tags.length ? ' · ' + esc(r.data.tags.join(', ')) : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')
  || `<p class="muted" style="margin:0">${(st.recipes || []).length ? 'No recipe by that name.' : 'No recipes yet. Add one below.'}</p>`;
async function openRecipe(id) {
  const r = recipeById(id);
  if (!r) return;
  if (st.recipePic?.url) URL.revokeObjectURL(st.recipePic.url);
  st.recipeId = id; st.recipePic = null;
  set({ screen: 'recipe', msg: '' });
  const pic = r.data.picture;
  if (pic) {
    try {
      const bytes = await store.getFile(pic.id, API_URL, await store.getMeta('token'));
      if (bytes && st.recipeId === id) { st.recipePic = { url: URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })) }; if (st.screen === 'recipe') render(); }
    } catch { /* no picture on this phone yet */ }
  }
}
function recipeHtml() {
  const r = recipeById(st.recipeId);
  if (!r) return '<main class="screen"><p class="muted">That recipe is gone.</p></main>';
  const x = r.data, photo = x.photoFileIds?.[0];
  let host = '';
  try { host = x.source.url ? new URL(x.source.url).hostname : ''; } catch { /* none */ }
  return `<main class="screen">
    ${st.recipePic?.url ? `<img class="recipepic" src="${esc(st.recipePic.url)}" alt="${esc(x.title)}">` : ''}
    <p class="muted small" style="margin:0">${esc([recipes.sourceWords(x), x.servings && `Serves ${x.servings}`, x.time].filter(Boolean).join(' · '))}${host ? `<br>${esc(host)}` : ''}${x.tags.length ? `<br>${esc(x.tags.join(', '))}` : ''}</p>
    ${x.ingredients.length && canEdit() ? '<button class="btn main" data-act="rToList">Add to my list</button>' : ''}
    ${photo ? fileBtn({ id: photo, kind: 'photo' }, 'recipe', x.title, 'View the photo') : ''}
    ${x.photoOnly && !x.ingredients.length ? '<p class="muted small" style="margin:0">Kept as a photo. Tap Edit to type it in when you want.</p>' : ''}
    ${x.ingredients.length ? `<section class="card"><p class="label">Ingredients</p>${x.ingredients.map((i) => `<div class="kv"><span>${esc(i.text)}</span></div>`).join('')}</section>` : ''}
    ${x.steps.length ? `<section class="card stack"><p class="label">Steps</p><ol class="steps">${x.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>` : ''}
    <section class="card stack"><p class="label">My notes</p>
      ${canEdit() ? `<textarea id="rNotes" class="input" rows="3" placeholder="For example Use less sugar">${esc(x.notes)}</textarea><button class="btn2" data-act="rNotesSave">Save my notes</button>` : `<p style="margin:0">${x.notes ? esc(x.notes) : '<span class="muted">None.</span>'}</p>`}</section>
    ${canEdit() ? '<div class="row"><button class="btn2" data-act="rEdit">Edit</button><button class="btn2" data-act="rDelete">Delete</button></div>' : ''}</main>`;
}
function recipeListToAddHtml() {
  const r = recipeById(st.recipeId);
  if (!r) return '<main class="screen"></main>';
  const names = gListed().map((i) => i.data.name), have = new Set(names.map(grocery.nameKey));
  const n = recipes.ingredientsToAdd(r.data, st.rPicked, names).length;
  return `<main class="screen"><p style="margin:0">Uncheck what you already have.</p>
    <section class="card">${r.data.ingredients.map((ing, i) => {
      const on = have.has(grocery.nameKey(ing.name)), pick = !on && st.rPicked.includes(i);
      return `<button class="kv gpick" data-act="rPick" data-i="${i}" ${on ? 'disabled' : ''} aria-pressed="${pick}"><span><span class="gbox ${pick ? 'on' : ''}">${pick ? icon('check', 20) : ''}</span> <strong>${esc(ing.name)}</strong>${ing.qty ? ` <span class="muted small">${esc(ing.qty)}</span>` : ''}${on ? ' <span class="muted small">already on your list</span>' : ''}</span></button>`;
    }).join('')}</section>
    <button class="btn main" data-act="rListSave" ${n ? '' : 'disabled'}>Add ${n} to my list</button><button class="btn2" data-act="go" data-to="recipe">Cancel</button></main>`;
}
const emptyRecipeDraft = (mode) => ({ id: null, mode, read: mode === 'type', url: '', host: '', title: '', ingredients: '', steps: '', servings: '', time: '', tags: '', notes: '', photoOnly: false, photoFileIds: [], picture: null, reading: false, newFiles: [] });
function recipeEditHtml() {
  const x = st.rDraft;
  let top = '';
  if (x.mode === 'link' && !x.read) top = `<label class="stack"><span class="label">The recipe page's address</span><input class="input" id="rUrl" inputmode="url" placeholder="Paste it here" value="${esc(x.url)}" autocomplete="off" spellcheck="false"></label>
    <button class="btn main" data-act="rRead" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Reading…' : 'Read the recipe'}</button>
    <p class="muted small" style="margin:0">Lifehack opens the page and reads the recipe the way most recipe sites publish it. It doesn't keep the address anywhere but in your recipe.</p>`;
  if (x.mode === 'photo' && !x.read) top = x.reading ? '<section class="card"><p class="muted" style="margin:0">Reading the words on your phone… This can take a minute.</p></section>'
    : `<div class="row"><button class="btn2" data-act="rPhoto" data-k="camera">${icon('camera', 22)} Take a photo</button><button class="btn2" data-act="rPhoto" data-k="photo">Choose a photo</button></div>
    <p class="muted small" style="margin:0">A recipe card, a cookbook page or a magazine. Lifehack reads printed words right on your phone; nothing goes to an outside service. Handwriting usually can't be read: then tap <strong>Just keep the photo</strong>.</p>`;
  const form = x.read ? `${x.mode === 'photo' && !x.id ? `<div class="note" style="margin:0">${x.photoOnly ? 'Keeping the photo, with its title and tags, to read on screen. You can type it in later.' : 'Read from the photo. Check each line before you save.'}${x.photoOnly ? '' : ' <button class="link" data-act="rKeepPhoto">Just keep the photo</button>'}</div>` : ''}
    ${x.mode === 'link' && x.host && !x.id ? `<div class="note" style="margin:0">Read from ${esc(x.host)}. Check it, then Save.</div>` : ''}
    ${x.picture && !x.id ? '<p class="muted small" style="margin:0">The page’s picture comes too.</p>' : ''}
    <label class="stack"><span class="label">Title</span><input class="input" data-rf="title" value="${esc(x.title)}" autocomplete="off" maxlength="100"></label>
    ${x.photoOnly ? '' : `<label class="stack"><span class="label">Ingredients, one per line</span><textarea class="input" rows="7" data-rf="ingredients" placeholder="2 cups flour">${esc(x.ingredients)}</textarea></label>
    <label class="stack"><span class="label">Steps, one per line</span><textarea class="input" rows="7" data-rf="steps">${esc(x.steps)}</textarea></label>
    <div class="row"><label class="stack" style="flex:1"><span class="label">Serves</span><input class="input" data-rf="servings" value="${esc(x.servings)}" autocomplete="off" maxlength="30"></label><label class="stack" style="flex:1"><span class="label">Time</span><input class="input" data-rf="time" value="${esc(x.time)}" placeholder="1 hr" autocomplete="off" maxlength="30"></label></div>`}
    <label class="stack"><span class="label">Tags</span><input class="input" data-rf="tags" value="${esc(x.tags)}" placeholder="For example dessert, cake" autocomplete="off"></label>
    ${x.photoOnly && x.id ? '<button class="btn2" data-act="rTypeIn">Type it in now</button>' : ''}
    <button class="btn main" data-act="rSave">Save</button>` : '';
  return `<main class="screen">${top}${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}${form}<button class="btn2" data-act="rCancel">Cancel</button></main>`;
}
function dessertLinkHtml() {
  const name = st.dLinkName, list = recipes.searchRecipes(st.recipes || [], '');
  const cur = dessertLinks()[name];
  return `<main class="screen"><p style="margin:0">Which recipe is ${esc(name)}?</p>
    <section class="card">${list.length ? list.map((r) => `<button class="evrow" data-act="dessertLinkPick" data-id="${esc(r.id)}" aria-pressed="${cur === r.id}"><span class="what">${esc(r.data.title)}<div class="muted small" style="font-weight:400">${esc(r.data.tags.join(', '))}</div></span>${cur === r.id ? `<span class="pill paid">${icon('check', 18)}</span>` : ''}</button>`).join('') : '<p class="muted" style="margin:0">No recipes yet. Add one in More → Food → Recipe box.</p>'}</section>
    ${cur ? '<button class="btn2" data-act="dessertLinkPick" data-id="">No recipe</button>' : ''}<button class="btn2" data-act="go" data-to="desserts">Cancel</button></main>`;
}
const dessertLinks = () => st.dessertLinks || {};

// Reads a picked photo's words on the phone and splits them into the recipe's parts.
async function readRecipePhoto(file) {
  const x = st.rDraft;
  x.reading = true; render();
  let text = '';
  try { text = await photoText(new Blob([file.original || file.bytes])); } catch (e) { logProblem('Recipe photo: ' + e.message); }
  if (st.rDraft !== x) return;
  const t = recipes.splitRecipeText(text);
  Object.assign(x, { reading: false, read: true, title: t.title, ingredients: t.ingredients.join('\n'), steps: t.steps.join('\n'), photoOnly: !t.ingredients.length && !t.steps.length });
  if (x.photoOnly) st.msg = "Couldn't read words on that photo (handwriting usually can't be read). It's kept as a photo: give it a title and Save.";
  render();
}
// A recipe page's picture: fetched through the Worker, then shrunk and locked here before upload.
async function fetchRecipePicture(url) {
  try {
    const res = await fetch(API_URL + '/api/recipe/import', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await store.getMeta('token')}` }, body: JSON.stringify({ imageUrl: url }) });
    if (!res.ok || !/^image\//.test(res.headers.get('Content-Type') || '')) return null;
    const bytes = await shrinkPhoto(await res.blob());
    return { id: await store.putFile(bytes), kind: 'photo' };
  } catch { return null; }
}

async function foodAction(act, b) {
  const d = b.dataset;
  if (P7_EDITS.includes(act) && !canEdit()) { toast(VIEW_ONLY); return true; }
  switch (act) {
    case 'food': await openFood(d.t); return true;
    case 'foodTab': st.foodTab = d.t; render(); return true;
    case 'gAdd': {
      const name = document.getElementById('gItem')?.value || '';
      const out = grocery.addToList(st.gItems, { name });
      if (out.error) { set({ msg: out.error }); return true; }
      if (out.already) { st.gText = ''; set({ msg: '' }); toast(`${out.already.data.name} is already on your list.`); return true; }
      await putItem(out.id, out.data); st.gText = ''; set({ msg: '' });
      document.getElementById('gItem')?.focus();
      return true;
    }
    case 'gSuggest':
    case 'gAgain': {
      const r = st.gItems.find((x) => x.id === d.id);
      if (!r) return true;
      const out = grocery.addToList(st.gItems, { name: r.data.name, qty: r.data.qty, note: r.data.note });
      if (out.data) await putItem(out.id, out.data);
      st.gText = ''; set({ msg: '' }); return true;
    }
    case 'gItemOpen': st.gItemId = d.id; set({ screen: 'gItem', msg: '' }); return true;
    case 'gItemSave': {
      const r = st.gItems.find((x) => x.id === st.gItemId);
      if (r) await putItem(r.id, { ...r.data, qty: document.getElementById('gQty').value.trim().slice(0, 30), note: document.getElementById('gNote').value.trim().slice(0, 80) });
      set({ screen: 'food' }); return true;
    }
    case 'gItemRemove': {
      const r = st.gItems.find((x) => x.id === st.gItemId), before = r.data;
      await putItem(r.id, grocery.cleared(before));
      set({ screen: 'food' });
      offerUndo(`Took ${before.name} off the list.`, async () => { await putItem(r.id, before); });
      return true;
    }
    case 'gCheck': {
      const r = st.gItems.find((x) => x.id === d.id);
      if (!r) return true;
      const before = r.data;
      if (before.status === 'got') { await putItem(r.id, grocery.uncheck(before)); render(); return true; }
      await putItem(r.id, grocery.checkOff(before, Date.now(), today()));
      offerUndo(`Got ${before.name}.`, async () => { await putItem(r.id, before); });
      return true;
    }
    case 'gClear': {
      const was = gListed().filter((r) => r.data.status === 'got').map((r) => ({ id: r.id, data: r.data }));
      for (const w of was) await putItem(w.id, grocery.cleared(w.data));
      offerUndo(`Cleared ${was.length} item${was.length === 1 ? '' : 's'} you got.`, async () => { for (const w of was) await putItem(w.id, w.data); });
      return true;
    }
    case 'gFewer': st.gSettings = { ...st.gSettings, fewerStops: !st.gSettings.fewerStops }; await store.put('grocery_settings', st.gSettings, { id: GROCERY_SETTINGS_ID }); render(); return true;
    case 'gSearch': {
      const again = st.gDeals && st.gDeals.weekStart === weekOfDeals();
      await busy(() => fetchDeals());
      if (pendingDeals()) poll(() => fetchDeals({ quiet: true }), 60 * 1000);
      if (again && !st.gDealsError) toast('Checked your list against this week’s deals again.');
      return true;
    }
    case 'gStoreOpen': st.gStoreId = d.c; set({ screen: 'gStore', msg: '' }); return true;
    case 'gRule': await saveStores(grocery.setRule(st.gStores, st.gStoreId, d.r)); set({ msg: '' }); return true;
    case 'gUsual': {
      const out = grocery.makeUsual(st.gStores, st.gStoreId);
      if (out.error) { set({ msg: out.error }); return true; }
      await saveStores(out.stores); set({ msg: '' }); toast(`${grocery.chainName(st.gStoreId)} is now your usual store.`); return true;
    }
    case 'gStoreRemove': {
      const before = st.gStores, chain = st.gStoreId;
      await saveStores(grocery.removeStore(st.gStores, chain));
      set({ screen: 'food' });
      offerUndo(`Removed ${grocery.chainName(chain)}.`, async () => { await saveStores(before); });
      return true;
    }
    case 'gAddStoreOpen': set({ screen: 'gAddStore', msg: '' }); return true;
    case 'gStoreAdd': {
      const out = grocery.addStore(st.gStores, d.c);
      if (out.error) { toast(out.error); return true; }
      await saveStores(out.stores); set({ screen: 'food' });
      toast(`Added ${grocery.chainName(d.c)}.`);
      if (st.gDeals) fetchDeals({ quiet: true });
      return true;
    }
    // recipes
    case 'recipeOpen': await openRecipe(d.id); return true;
    case 'rToList': { const r = recipeById(st.recipeId); st.rPicked = r.data.ingredients.map((_, i) => i); set({ screen: 'recipeList' }); return true; }
    case 'rPick': { const i = Number(d.i); st.rPicked = st.rPicked.includes(i) ? st.rPicked.filter((x) => x !== i) : [...st.rPicked, i]; render(); return true; }
    case 'rListSave': {
      const r = recipeById(st.recipeId), add = recipes.ingredientsToAdd(r.data, st.rPicked, gListed().map((x) => x.data.name));
      for (const a of add) { const out = grocery.addToList(st.gItems, { ...a, fromRecipeId: r.id }); if (out.data) await putItem(out.id, out.data); }
      st.foodTab = 'groc'; set({ screen: 'food' }); toast(`Added ${add.length} to your list.`); return true;
    }
    case 'rNotesSave': {
      const r = recipeById(st.recipeId), notes = (document.getElementById('rNotes')?.value || '').trim().slice(0, 1000);
      const data = { ...r.data, notes }; await store.put('recipe', data, { id: r.id }); r.data = data; toast('Saved.'); render(); return true;
    }
    case 'rAdd': st.rDraft = emptyRecipeDraft(d.m); set({ screen: 'recipeEdit', msg: '' }); return true;
    case 'rRead': {
      const x = st.rDraft, url = (document.getElementById('rUrl')?.value || x.url).trim();
      x.url = url;
      if (!/^https?:\/\/[^\s/]+\.[^\s]+/i.test(url)) { set({ msg: 'Paste the whole address, starting with https://' }); return true; }
      let out;
      try { out = await busy(async () => account.api('/api/recipe/import', { method: 'POST', body: { url }, token: await store.getMeta('token') })); }
      catch (e) { set({ msg: e.code === 'no_recipe' || e.code === 'bad_url' ? NO_RECIPE : serverError(e) }); return true; }
      const r = out.recipe;
      Object.assign(x, { read: true, host: new URL(url).hostname, title: r.title, ingredients: r.ingredients.join('\n'), steps: r.steps.join('\n'), servings: r.servings, time: r.time });
      set({ msg: '' });
      if (r.imageUrl) { const pic = await fetchRecipePicture(r.imageUrl); if (pic && st.rDraft === x) { x.picture = pic; x.newFiles.push(pic.id); render(); } }
      return true;
    }
    case 'rPhoto': {
      const f = await addFile(d.k === 'camera' ? 'camera' : 'photo');
      if (!f) return true;
      const x = st.rDraft;
      for (const id of x.newFiles) await store.removeFile(id);
      x.newFiles = [f.id]; x.photoFileIds = [f.id]; st.msg = '';
      await readRecipePhoto(f); return true;
    }
    case 'rKeepPhoto': st.rDraft.photoOnly = true; set({ msg: '' }); return true;
    case 'rTypeIn': st.rDraft.photoOnly = false; render(); return true;
    case 'rCancel': {
      const x = st.rDraft;
      for (const id of x?.newFiles || []) await store.removeFile(id);
      st.rDraft = null;
      if (x?.id) await openRecipe(x.id); else { st.foodTab = 'recipes'; set({ screen: 'food', msg: '' }); }
      return true;
    }
    case 'rEdit': {
      const r = recipeById(st.recipeId).data;
      st.rDraft = { ...emptyRecipeDraft(r.source.kind === 'link' ? 'link' : r.source.kind === 'photo' ? 'photo' : 'type'), id: st.recipeId, read: true, url: r.source.url, title: r.title,
        ingredients: r.ingredients.map((i) => i.text).join('\n'), steps: r.steps.join('\n'), servings: r.servings, time: r.time, tags: r.tags.join(', '), notes: r.notes,
        photoOnly: r.photoOnly && !r.ingredients.length && !r.steps.length, photoFileIds: r.photoFileIds || [], picture: r.picture || null };
      set({ screen: 'recipeEdit', msg: '' }); return true;
    }
    case 'rSave': {
      const x = st.rDraft;
      const { recipe, error } = recipes.cleanRecipe({ ...x, source: { kind: x.mode === 'type' ? 'typed' : x.mode, url: x.url } });
      if (error) { set({ msg: error }); return true; }
      const before = x.id ? recipeById(x.id)?.data : null;
      const id = await store.put('recipe', recipe, x.id ? { id: x.id } : {});
      // A photo the recipe no longer uses (replaced by a new one) is removed.
      for (const f of photos.droppedFiles('recipe', before, recipe)) await store.removeFile(f);
      st.recipes = [...st.recipes.filter((r) => r.id !== id), { id, table: 'recipe', data: recipe }];
      st.rDraft = null; st.foodTab = 'recipes';
      sendFilesNow(await store.getMeta('token'));
      await openRecipe(id); toast(x.id ? 'Saved.' : `Saved ${recipe.title}.`);
      return true;
    }
    case 'rDelete': {
      const r = recipeById(st.recipeId);
      await store.remove(r.id); st.recipes = st.recipes.filter((x) => x.id !== r.id);
      st.foodTab = 'recipes'; set({ screen: 'food' });
      // Its photos stay until the undo is gone, so Undo brings everything back.
      offerUndo(`Deleted ${r.data.title}.`, async () => { await store.put('recipe', r.data, { id: r.id }); st.recipes.push(r); }, { files: photos.filesOf('recipe', r.data) });
      return true;
    }
    case 'dessertLinkOpen': st.dLinkName = d.n; set({ screen: 'dessertLink' }); return true;
    case 'dessertLinkPick': {
      const links = { ...dessertLinks() };
      if (d.id) links[st.dLinkName] = d.id; else delete links[st.dLinkName];
      await saveDessertLinks(links); set({ screen: 'desserts' }); return true;
    }
    default: return false;
  }
}

start();
