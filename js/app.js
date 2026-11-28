// Lifehack views. Builds screens from core data; never touches crypto directly
// beyond calling core. Phase 0: setup, unlock, recovery sheet, Today shell, Settings.
import * as store from './core/store.js';
import * as unlock from './core/unlock.js';
import { createClock } from './core/hlc.js';
import { exportPublicKey, newRecoveryKey, formatRecoveryKey, recoveryWrappingKey, wrapHouseholdKey } from './core/crypto.js';
import { todayIn, addDays, weekday, longDate, formatTime } from './core/dates.js';
import { sunsetLocal } from './core/sunset.js';
import { API_URL, DEFAULT_HOME, DEFAULT_SUNSET_BUFFER, APP_VERSION } from './config.js';
import { icon } from './icons.js';

const root = document.getElementById('app');
const LOCK_AFTER_MS = 5 * 60 * 1000;
const st = { screen: 'loading', pin: '', pinFirst: '', msg: '', recoveryText: '', settings: null, key: null, busy: false };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const set = (patch) => {
  const moved = patch.screen && patch.screen !== st.screen;
  Object.assign(st, patch); render();
  if (moved) window.scrollTo(0, 0); // each screen starts at the top
};
function toast(text) {
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}

// ---------- start ----------
async function start() {
  try { await navigator.storage?.persist?.(); } catch { /* asked; Chrome decides */ }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(watchForUpdate).catch(() => {});
  const done = await store.getMeta('setupDone');
  set({ screen: done ? 'lock' : 'welcome', prf: !!(await store.getMeta('prf')) });
}

function watchForUpdate(reg) {
  // Fix 18: never reload by itself; offer the update on Today.
  const offer = () => { st.updateReady = reg.waiting; render(); };
  if (reg.waiting) offer();
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', (e) => { if (e.target.state === 'installed' && navigator.serviceWorker.controller) offer(); }));
}

async function afterUnlock(key) {
  const deviceId = await store.getMeta('deviceId');
  store.openSession(key, createClock(deviceId));
  let settings = await store.getSettings();
  if (!settings) { settings = { home: DEFAULT_HOME, sunsetBuffer: DEFAULT_SUNSET_BUFFER }; await store.saveSettings(settings); }
  set({ key, settings, screen: 'today', pin: '', msg: '' });
  syncNow();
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

async function syncNow() {
  if (!store.isUnlocked() || !API_URL) return;
  try { await store.sync(API_URL, await store.getMeta('token')); st.syncError = ''; } catch (e) { st.syncError = e.message; }
  if (st.screen === 'settings') render();
}

// ---------- setup ----------
async function finishSetup(pin) {
  set({ screen: 'working', msg: 'Setting up Lifehack. This takes a few seconds.' });
  const { key, recoveryText } = await unlock.setUpNewHousehold({ pin });
  await registerWithServer().catch((e) => console.warn('Not registered yet:', e.message));
  st.key = key; st.recoveryText = recoveryText;
  set({ screen: (await unlock.platformPasskeyAvailable()) ? 'fingerprint' : 'recovery' });
}

// Only when the Worker is deployed and she opened an invite link (…/#invite=SECRET).
async function registerWithServer() {
  const invite = new URLSearchParams(location.hash.slice(1)).get('invite');
  if (!API_URL || !invite) return;
  const deviceKeys = await store.getMeta('deviceKeys');
  const publicKey = await exportPublicKey(deviceKeys.publicKey);
  const res = await fetch(API_URL + '/api/households', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Setup-Secret': invite },
    body: JSON.stringify({ deviceName: deviceName(), publicKey, recoveryWrap: await store.getMeta('recoveryWrap') }),
  });
  if (!res.ok) throw new Error('Server said ' + res.status);
  const out = await res.json();
  await store.setMeta('token', out.token);
  await store.setMeta('householdId', out.householdId);
  history.replaceState(null, '', location.pathname); // don't leave the invite in the address bar
}

function deviceName() {
  const ua = navigator.userAgent;
  const m = /Android [\d.]+; ([^)]+)\)/.exec(ua);
  return (m ? m[1].replace(/ Build.*/, '') : 'This device') + ' · Chrome';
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
  if (st.screen === 'pinNew') return set({ screen: 'pinConfirm', pinFirst: pin, pin: '', msg: '' });
  if (st.screen === 'pinConfirm') {
    if (pin !== st.pinFirst) return set({ screen: 'pinNew', pin: '', pinFirst: '', msg: "Those didn't match. Let's try again." });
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
    case 'working':
      return `<main class="screen center"><p class="big">Lifehack</p><p>${esc(st.msg || 'Opening…')}</p></main>`;
    case 'welcome':
      return `<main class="screen center"><h1>Welcome to Lifehack</h1>
        <p>Your day, your appointments, bills and more, in one place. Everything you add is locked so only your phones can read it.</p>
        <button class="btn main" data-act="go" data-to="pinNew">Set up this phone</button>
        <button class="btn2" data-act="pairSoon">I already use Lifehack on another phone</button></main>`;
    case 'pinNew':
    case 'pinConfirm':
      return `<main class="screen center"><h1>${st.screen === 'pinNew' ? 'Choose a 6-digit PIN' : 'Enter the same PIN again'}</h1>
        <p class="muted">You'll use this if your fingerprint doesn't work.</p>${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}${pinPad()}</main>`;
    case 'fingerprint':
      return `<main class="screen center"><h1>Open Lifehack with your fingerprint?</h1>
        <p>You'll use the same fingerprint or face you use to open your phone.</p>
        <button class="btn main" data-act="addFingerprint">Yes, use my fingerprint</button>
        <button class="btn2" data-act="go" data-to="recovery">Not now, I'll use my PIN</button></main>`;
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
        <textarea id="rk" class="input" rows="4" style="min-height:7rem;padding:0.6rem" autocapitalize="characters" spellcheck="false"></textarea>
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="recover">Unlock</button><button class="btn2" data-act="go" data-to="lock">Back</button></main>`;
    case 'today': return withMenu('Lifehack', 'home', todayHtml());
    case 'calendar': return withMenu('Calendar', 'calendar', soonHtml('calendar', 'Your calendar', 'Appointments, birthdays, holy days and your own items will show here, with a month view.', 'next update'));
    case 'add': return withMenu('Add', 'plus', soonHtml('plus', 'Add something', "You'll pick what kind of thing it is, then who and when, mostly with taps.", 'next update'));
    case 'health': return withMenu('Health', 'heart', soonHtml('heart', 'Health', 'Blood sugar, medications and refills. Health always asks for your fingerprint or PIN.', 'a later update'));
    case 'more': return withMenu('More', 'grid', moreHtml());
    case 'settings': return withMenu('Settings', 'gear', settingsHtml(), 'more');
    default:
      return '';
  }
}

function recoveryHtml() {
  const groups = st.recoveryText.split(' ').map((g) => `<span>${esc(g)}</span>`).join('');
  return `<main class="screen"><h1>Your recovery sheet</h1>
    <div class="card stack"><p class="label">Lifehack recovery key</p><div class="recovery">${groups}</div>
      <p class="small">Printed ${esc(longDate(todayIn(DEFAULT_HOME.timeZone)))}. If you lose every phone, this is the only way to get your money and health records back. Keep it in your file drawer, and give Ray a copy. Never read it to anyone on the phone.</p></div>
    <button class="btn main noprint" data-act="print">Print this sheet</button>
    <button class="btn2 noprint" data-act="recoveryDone">I printed it or wrote it down</button></main>`;
}

// Header bar, the screen, and the 5-button menu (Today · Calendar · Add · Health · More).
function withMenu(title, ic, inner, backTo) {
  const tab = (id, label, name) => {
    const on = st.screen === id || (id === 'more' && st.screen === 'settings');
    return id === 'add'
      ? `<button class="addbtn" data-act="go" data-to="add" ${on ? 'aria-current="page"' : ''}><span class="disc">${icon('plus', 26)}</span>${label}</button>`
      : `<button data-act="go" data-to="${id}" ${on ? 'aria-current="page"' : ''}><span class="slot">${icon(name, 26)}</span>${label}</button>`;
  };
  const lead = backTo ? `<button class="barbtn plain" data-act="go" data-to="${backTo}" aria-label="Back">${icon('back', 28)}</button>` : icon(ic, 26);
  return `<header class="bar">${lead}<h1>${esc(title)}</h1><button class="barbtn" data-act="help">${icon('help', 22)}Help</button></header>
    ${st.updateReady ? '<div class="screen" style="flex:0;padding-bottom:0"><div class="note row" style="align-items:center"><span>A new version of Lifehack is ready.</span><button class="btn" style="flex:0" data-act="update">Update</button></div></div>' : ''}
    ${inner}<nav class="menu noprint" aria-label="Main">${tab('today', 'Today', 'home')}${tab('calendar', 'Calendar', 'calendar')}${tab('add', 'Add')}${tab('health', 'Health', 'heart')}${tab('more', 'More', 'grid')}</nav>`;
}

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: st.settings.home.timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  return h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Good evening!';
}

function todayHtml() {
  const s = st.settings, h = s.home, iso = today(), wd = weekday(iso);
  const sun = sunsetLocal(iso, h.lat, h.lng, h.timeZone);
  const fri = wd === 5 ? iso : addDays(iso, (5 - wd + 7) % 7);
  const friSun = sunsetLocal(fri, h.lat, h.lng, h.timeZone);
  const friLine = fri === iso ? '' : `<div class="muted">Sunset Friday: ${esc(formatTime(friSun))}</div>`;
  // Winter Fridays use her earliest preset schedule (js/core/work.js). Her presets
  // and the switch question arrive with the Work schedule (Phase 2).
  return `<main class="screen">
    <section class="greet"><div><h2>${greeting()}</h2><div class="muted">${esc(longDate(iso))}</div></div>
      <div class="sunchip">${icon('sunset', 28)}<span>Sunset</span><span>${esc(formatTime(sun))}</span></div></section>
    <button class="icard" data-act="soon" data-what="Work hours">${icon('briefcase', 28)}<div class="body"><div class="title">Work today</div>
      <div class="muted">Your hours, breaks and lunch come in the next update.</div>${friLine}</div><span class="chev">${icon('chevron')}</span></button>
    <div class="grid2">
      <button class="icard" data-act="go" data-to="calendar">${icon('calendar', 28)}<div class="title">Next up</div><div class="muted">Nothing added yet</div></button>
      <button class="icard" data-act="soon" data-what="Bills">${icon('bill', 28)}<div class="title">Bills</div><div class="muted">Due before payday will show here</div></button>
      <button class="icard" data-act="go" data-to="health">${icon('drop', 28)}<div class="title">Health</div><div class="muted">Your last reading will show here</div></button>
      <button class="icard" data-act="soon" data-what="Tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div class="muted">Feast countdown and second tithe</div></button>
    </div>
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
    ${row('briefcase', 'Work', 'Your 4 schedules, breaks and winter Fridays')}
    ${row('money', 'Money', 'Bills, paid or due, and what’s due before payday')}
    ${row('tithe', 'Tithes', 'First and second tithe, holy days and the Feast')}
    ${row('gift', 'Birthdays', 'Who’s next, with reminders')}
    ${row('book', 'Bible study', 'Chapters and books studied')}
  </main>`;
}

function settingsHtml() {
  const s = st.settings, h = s.home;
  const buffers = [10, 15, 20, 30, 45].map((m) => `<button class="chip" data-act="buffer" data-m="${m}" aria-pressed="${s.sunsetBuffer === m}">${m} min</button>`).join('');
  return `<main class="screen">
    <section class="card stack"><p class="label">Home, for sunset</p>
      <div>Zip ${esc(h.zip || '')} · ${h.lat.toFixed(3)}, ${h.lng.toFixed(3)}</div>
      <button class="btn2" data-act="locate">Use where I am now</button>
      <p class="small muted">Lifehack asks for your location only when you tap this, and never tracks you.</p></section>
    <section class="card stack"><p class="label">Stop work before sunset by</p><div class="row">${buffers}</div></section>
    <section class="card stack"><p class="label">Syncing</p>
      <div>${API_URL ? (st.syncError ? `<span class="bad">Not syncing: ${esc(st.syncError)}</span>` : 'Syncing') : 'Not syncing yet. Everything is saved on this phone.'}</div></section>
    <section class="card stack"><p class="label">Safety</p>
      <button class="btn2" data-act="newRecovery">Print a new recovery sheet</button>
      <a class="btn2" href="check.html" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Check this phone</a>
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
    if (act === 'go') return set({ screen: b.dataset.to, pin: '', msg: '' });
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
      return set({ screen: 'recovery' });
    }
    if (act === 'print') return window.print();
    if (act === 'recoveryDone') { const key = st.key; st.recoveryText = ''; return afterUnlock(key); }
    if (act === 'fingerprint') return afterUnlock(await unlock.unlockWithFingerprint());
    if (act === 'recover') {
      try { await afterUnlock(await unlock.unlockWithRecovery(document.getElementById('rk').value)); }
      catch (err) { set({ msg: err.message.includes('letters') || err.message.includes('used') ? err.message : "That key didn't open Lifehack. Check each group and try again." }); }
      return;
    }
    if (act === 'lock') return lockNow();
    if (act === 'buffer') { st.settings.sunsetBuffer = Number(b.dataset.m); await store.saveSettings(st.settings); return render(); }
    if (act === 'locate') return locate();
    if (act === 'newRecovery') {
      // Fix 1: a new sheet makes a new recovery key; the old sheet stops working.
      if (!confirm('Printing a new sheet makes your old sheet stop working. Continue?')) return;
      const raw = newRecoveryKey();
      await store.setMeta('recoveryWrap', await wrapHouseholdKey(await recoveryWrappingKey(raw), st.key, 'recovery'));
      return set({ screen: 'recovery', recoveryText: formatRecoveryKey(raw) });
    }
    if (act === 'update') { st.updateReady?.postMessage('skipWaiting'); navigator.serviceWorker.addEventListener('controllerchange', () => location.reload()); return; }
    if (act === 'help') return toast('The Help button will send Ray a message once his phone is paired.');
    if (act === 'soon') return toast(`${b.dataset.what} comes in a later update.`);
    if (act === 'pairSoon') return toast('Adding a second phone comes in a later update.');
  } catch (err) {
    console.error(err);
    if (err.name === 'NotAllowedError') return toast('Fingerprint was cancelled. You can use your PIN.');
    toast('Something went wrong: ' + err.message);
  }
});

function locate() {
  if (!navigator.geolocation) return toast("This phone can't share its location.");
  navigator.geolocation.getCurrentPosition(async (p) => {
    st.settings.home = { ...st.settings.home, zip: '', lat: p.coords.latitude, lng: p.coords.longitude, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    await store.saveSettings(st.settings); render(); toast('Home updated.');
  }, () => toast("Couldn't get your location. Your home stays the same."), { enableHighAccuracy: false, timeout: 15000 });
}

start();
