// Opening, unlocking, loading every section, syncing and locking.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import * as account from '../core/account.js';
import { createClock } from '../core/hlc.js';
import { API_URL, APP_VERSION } from '../config.js';
import { shouldRedraw } from '../core/redraw.js';
import { ST_START, dropUndo, owe, render, root, serverError, set, st, takeOwed, today, typing } from './ui.js';
import * as unlock from '../core/unlock.js';
import { lockChoice, lockDue } from '../core/leaving.js';
import { BAD_INVITE, openHelpAsk, showJoinWait } from './setup.js';
import { flushProblems, forgetActivity, loadHerPhones, logActivity, logProblem, noteHeld, uploadReminders } from './settings.js';
import { sendFilesNow } from './files.js';
import { openPlanDay } from './feast.js';
import { openSvcDay } from './services.js';
import { tidyPeople } from './records.js';
import { startInstall, needsUpdate, getUpdate, forceUpdate } from './install.js';
import { router } from './ui.js';
// ---------- start ----------
export async function start() {
  try { await navigator.storage?.persist?.(); } catch { /* asked; Chrome decides */ }
  // The copy of Lifehack on this phone, its updates and Add to home screen (sw.js, install.js).
  startInstall();
  // A pairing link (the QR code on her other phone) opens here as …/#pair=CODE.
  const pairCode = new URLSearchParams(location.hash.slice(1)).get('pair');
  if (pairCode) history.replaceState(null, '', location.pathname);
  // A helper's request link (Jen, Dec 2) opens here as …/#help=CODE.FINGERPRINT. Shown once
  // she's in, or straight away if Lifehack is already open.
  takeHelpLink();
  addEventListener('hashchange', () => { if (takeHelpLink() && st.key) { const l = helpLink; helpLink = null; openHelpAsk(l); } if (takePlanLink() && st.key) { openDayLink(); } });
  // A night-before reminder opens here as …/#plan=2027-10-18 (0.61.0: that day on the Feast planner) or
  // …/#svc=2027-01-09 (0.71.0: that day's service), once she's in.
  takePlanLink();
  st.homeTz = await store.getMeta('homeTz');
  if (await store.getMeta('setupDone')) {
    // A newer Lifehack is out: it updates before she can unlock (Jen, Dec 1).
    st.prf = !!(await store.getMeta('prf'));
    if (await needsUpdate()) { getUpdate(); return set({ screen: 'updating' }); }
    // Still open from before (her phone closed it in the background, or an update): straight in.
    const ring = await unlock.reopen({ now: Date.now(), today: today(), after: lockChoice(await store.getMeta('lockAfter')), lockDue }).catch(() => null);
    if (ring) return afterUnlock(ring);
    return set({ screen: 'lock' });
  }
  if (await account.pendingPair()) return showJoinWait();
  if (pairCode) return set({ screen: 'joinCode', codeText: pairCode });
  if (helpLink) { helpLink = null; return set({ screen: 'welcome', msg: "This link is for her phone, where Lifehack is set up. To help her from this phone, tap I already use Lifehack, then I'm her helper." }); }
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
let helpLink = null, planLink = null;
function takePlanLink() {
  const m = /(plan|svc)=(\d{4}-\d{2}-\d{2})/.exec(location.hash || '');
  if (!m) return false;
  history.replaceState(history.state, '', location.pathname);
  planLink = { kind: m[1], day: m[2] };
  return true;
}
function openDayLink() { const l = planLink; planLink = null; if (l.kind === 'svc') openSvcDay(l.day); else openPlanDay(l.day); }
function takeHelpLink() {
  const l = account.helpFromLink(location.hash);
  if (!l) return false;
  history.replaceState(history.state, '', location.pathname);
  helpLink = l;
  return true;
}
// `key`: every household key this phone has (a ring, keyring.js; Session 2).
export async function afterUnlock(key) {
  st.synced = await account.isSynced();
  st.helper = await account.isHelper();
  const deviceId = await store.getMeta('deviceId');
  await store.openSession(key, createClock(deviceId));
  key = store.sessionRing();
  await loadAll();
  // A phone that doesn't sync has no other phone to wait for (core/people.js).
  if (!st.helper && !st.synced) await tidyPeople().catch(() => {});
  const settings = st.settings;
  st.remindersOn = !!(await store.getMeta('remindersOn'));
  st.lockAfter = lockChoice(await store.getMeta('lockAfter'));
  await unlock.keepOpen(key, { now: Date.now(), today: today() }).catch(() => {});
  // A helper's phone opens looking only, and lists every change it makes (Fix 7).
  st.editing = false; forgetActivity();
  st.helperName = st.helper ? (await store.getMeta('helperName')) || 'Jen' : '';
  store.setOnWrite(st.helper ? logActivity : null);
  // A new recovery sheet she hasn't said she printed shows again (Session 1 step 4).
  const sheet = st.helper ? null : await account.sheetToShow(key).catch(() => null);
  if (sheet) set({ key, settings, screen: 'recovery', recoveryText: sheet.text, sheetReprint: !sheet.setup, sheetBack: 'today', pin: '', msg: '' });
  else {
    // Setup she closed before finishing: back to the question she left (Session 5 step 27).
    const left = st.helper ? null : await store.getMeta('setupLeft');
    set({ key, settings, screen: left === 'pay' || left === 'tz' ? left : 'today', firstRun: !!left, payDraft: null, pin: '', msg: '' });
  }
  if (helpLink) { const l = helpLink; helpLink = null; openHelpAsk(l); }
  else if (planLink && !sheet && !st.helper) openDayLink();
  // Check your recovery sheet once (Jen, Dec 1): Today asks until any of her phones has.
  if (!st.helper) account.sheetNeedsCheck(key).then((v) => { if (v && !st.sheetCheck) { st.sheetCheck = true; if (st.screen === 'today') render(); } }).catch(() => {});
  // Photos of something deleted while an Undo showed, if the phone closed before it went.
  store.removeHeldFiles().catch(() => {});
  holdBack();
  syncNow();
  flushProblems();
  if (st.helper) loadHerPhones(); // the helper's Today shows how her phones are doing
}
// Every section's information, loaded at unlock and again whenever a sync brings changes from
// her other phones (Session 1 step 1). One list, so a new section can't be left out: a section
// that isn't reloaded saves its old information over the newer changes the next time she
// saves something there.
// Every section's information, at unlock and after a sync brings changes (Session 1 step 1).
// The list is the router's (app.js), so a section can't be left out.
export const loadAll = () => store.reload(async () => { for (const s of router.sections) if (s.load) await s.load(); });
// Locking forgets everything of hers that this screen code holds (Session 3 step 16): every
// field of st goes, and st is back as the app opens (ST_START), keeping only what the lock
// screen itself reads, so a section added later can't be left in memory. Unlocking loads it
// all again, as at a cold start.
const KEEP_ON_LOCK = new Set(['prf', 'homeTz']);
export function lockNow() {
  unlock.dropStay().catch(() => {}); // the next opening asks for her fingerprint or PIN
  dropUndo(); // its photos go now: the Undo is gone
  store.closeSession();
  if (st.fileView?.url) URL.revokeObjectURL(st.fileView.url);
  if (st.recipePic?.url) URL.revokeObjectURL(st.recipePic.url);
  for (const k of Object.keys(st)) if (!KEEP_ON_LOCK.has(k)) delete st[k];
  Object.assign(st, ST_START);
  store.setOnWrite(null);
  set({ key: null, settings: null, screen: 'lock', pin: '', msg: '' });
  if (history.state?.lhBack) history.back(); // locked, Back closes Lifehack as before
}
// Her phone's Back button (Jen, Dec 2): while she's in, one extra step sits in the browser's
// history, so Back comes here (app.js, popstate) instead of closing Lifehack.
export function holdBack() { if (!history.state?.lhBack) history.pushState({ lhBack: 1 }, ''); }
// Only one runs at a time (Session 1 step 1); one asked for meanwhile runs right after it.
let syncing = null, syncAgain = null;
export function syncNow() {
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
    // The server has a newer Lifehack and turns this one's saves down: they wait here, and the
    // update she can't skip comes up (Jen, Dec 1).
    if (e.code === 'update_needed') { forceUpdate(); return; }
    if (e.code !== 'offline' && !/^Failed to fetch|NetworkError|Load failed/.test(e.message)) logProblem('Sync: ' + e.message);
  }
  if (!store.isUnlocked()) return;
  // Changes from her other phones: reload every section, so nothing on this phone is older than
  // the server and her reminder list is built from what's current.
  if (pulled) await loadAll();
  if (!store.isUnlocked()) return;
  // Her phone, or a helper's (Jen, Dec 4), gives old birthdays and anniversaries their people once it
  // has what's new (core/people.js). Two phones moving the same records write the same people.
  if (store.hasPulled()) await tidyPeople().catch((e) => logProblem('People: ' + e.message));
  if (!store.isUnlocked()) return;
  uploadReminders().catch(() => {}); // sends only when the list changed
  await sendFilesNow(token); // receipt photos and lab reports waiting on this phone
  showChanges(pulled);
}
// What came in shows on the screen she's on, never while she's typing (Session 1 step 6). A screen
// with its own `refresh` (My Collection's search) puts it in around what she's typing. What can't be
// shown yet is owed, and shown after the next sync (the Dec 29 review, P02-002).
export function showChanges(pulled) {
  const due = takeOwed() || pulled > 0, now = { screen: st.screen, pulled: due ? 1 : 0 };
  const refresh = router.sections.map((s) => s.screens?.[st.screen]?.refresh).find(Boolean);
  if (refresh) { if (due && !refresh()) owe(); return; }
  if (shouldRedraw({ ...now, typing: typing(), moving: !!st.movingKey && ['calendar', 'event'].includes(st.screen) })) render();
  else if (due && shouldRedraw(now)) owe();
}
