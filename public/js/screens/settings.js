// Settings, the pay schedule, reminders, Help, the activity list, her phones, More.
// Part of the screens (public/js/app.js is the router).
import { FREQUENCIES, nextPayday, describePay, daysBeforeText, MAX_DEPOSITS } from '../core/pay.js';
import { addDays, longDate } from '../core/dates.js';
import { weekStart } from '../core/work.js';
import { bytesText } from '../core/datause.js';
import { phoneTimeZone, US_ZONES, zoneName, APP_VERSION } from '../config.js';
import { icon } from '../icons.js';
import * as store from '../core/store.js';
import { buildReminders, reminderList, reminderProblem } from '../core/reminders.js';
import * as meds from '../core/meds.js';
import { carPushes, carTile } from './car.js';
import { holyTile } from './feast.js';
import { feelPushes } from './wellness.js';
import { feastIo, feastPushes } from './feast.js';
import { svcPushes, svcTileHtml } from './services.js';
import { svcRemindHtml } from './feastview.js';
import { HV_TAB_WORDS } from './healthview.js';
import { buyPushes, buyTileLine } from './purchases.js';
import * as birthdays from '../core/birthdays.js';
import * as annivs from '../core/anniversaries.js';
import * as account from '../core/account.js';
import * as activity from '../core/activity.js';
import { heldLines } from '../core/activity.js';
import { PUBLISHED_THROUGH } from '../core/holydays.js';
import { busy, esc, render, serverError, set, shortDay, st, toast, today, when } from './ui.js';
import { DEFAULT_HOME, DEFAULT_SUNSET_BUFFER } from '../config.js';
import { lockNow, syncNow } from './session.js';
import { LOCK_CHOICES, lockChoice } from '../core/leaving.js';
import { cleanDeposits } from '../core/pay.js';
import { withMenu } from './ui.js'; // 'Sat 11/28/2026'
import { ownOverviewHtml } from './carview.js';
import { liveCars } from '../core/car.js';
import { totalSpent } from '../core/purchases.js';
import { installSettingsHtml } from './install.js';
import { bankChoices, bankForDeposit, bankHere, fetchBank, matchDeposit } from './balances.js';
import { ptoSettingsLine } from './work.js';

// ---------- pay schedule (her setup) ----------
// She picks how often and which day, and taps her last paycheck date. Paydays are worked out.
export function payHtml() {
  const base = st.settings.pay || { frequency: 'biweekly', weekend: 'before', days: [1, 15], day: 1 };
  const d = st.payDraft || (st.payDraft = store.startSetting({ ...base, days: [...(base.days || [1, 15])], day: base.day ?? 1, weekend: base.weekend || 'before', deposits: (base.deposits || []).map((x) => ({ ...x, acct: bankForDeposit(x.id) || x.acct || '' })) }, 'pay'));
  if (bankHere()) fetchBank(); // her bank accounts, for Which bank account?
  const freq = FREQUENCIES.map((f) => `<button class="chip" data-act="payFreq" data-f="${f.id}" aria-pressed="${d.frequency === f.id}">${f.label}</button>`).join('');
  let detail = '';
  if (d.frequency === 'weekly' || d.frequency === 'biweekly') {
    detail = lastPayHtml(d);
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
    ${st.msg && !st.depErr ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    ${next ? `<section class="card"><div class="title">${esc(describePay(d))}</div><div class="big" style="font-size:var(--text-lg)">Next payday: ${esc(longDate(next))}</div></section>` : ''}
    <button class="btn main" data-act="paySave" ${ready ? '' : 'disabled'}>Save</button>
    ${st.firstRun ? '<button class="btn2" data-act="payLater">Set this up later</button>' : ''}
    <p class="small muted">When you get paid, you'll type your take-home amount, and Lifehack works out your tithes from that.</p>
  </main>`;
}
// "When was your last paycheck?": two weeks, Sunday to Saturday, as a calendar (Session 5 step 26).
// The arrows go back and forth a week at a time; days after today can't be picked.
function lastPayHtml(d) {
  const t = today(), back = st.payBack || 0, start = addDays(weekStart(t), -7 * (back + 1));
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const mon = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });
  const title = mon(days[0]) === mon(days[13]) ? mon(days[0]) : `${mon(days[0])} – ${mon(days[13])}`;
  const cells = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((x) => `<div class="dow">${x}</div>`).join('') + days.map((iso) => `<button class="${iso === t ? 'today' : ''}" data-act="payLast" data-d="${iso}" aria-pressed="${d.lastPaid === iso}" ${iso > t ? 'disabled' : ''} aria-label="${esc(longDate(iso))}"><span class="num">${Number(iso.slice(8))}</span></button>`).join('');
  return `<p class="label">When was your last paycheck?</p>
    <div class="monthnav"><button class="btn2" data-act="payWeeks" data-n="1" aria-label="Earlier">${icon('back')}</button><h2 style="font-size:var(--text)">${esc(title)}</h2><button class="btn2" data-act="payWeeks" data-n="-1" aria-label="Later" ${back ? '' : 'disabled'}>${icon('chevron')}</button></div>
    <div class="month paymonth">${cells}</div>
    ${d.lastPaid ? `<p style="margin:0">Last paycheck: <strong>${esc(longDate(d.lastPaid))}</strong></p>` : '<p class="muted small" style="margin:0">Paid before these days? Tap the left arrow for earlier weeks.</p>'}`;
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
export function tzHtml() {
  const cur = st.settings.home.timeZone, phone = phoneTimeZone();
  const zones = US_ZONES.some(([z]) => z === phone) ? US_ZONES : [[phone, zoneName(phone)], ...US_ZONES];
  const now = (tz) => new Date().toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  return `<main class="screen">
    <p>${st.firstRun ? 'Last thing: which time zone do you live in? ' : ''}Lifehack uses it for today's date, sunset, and when reminders arrive.</p>
    <div class="stack tzlist">${zones.map(([z, label]) => `<button class="chip" data-act="setTz" data-tz="${esc(z)}" aria-pressed="${z === cur}" style="display:flex;justify-content:space-between;align-items:center;text-align:left"><span>${esc(label)}${z === phone ? ' <span class="muted small">(this phone)</span>' : ''}</span><span>${esc(now(z))}</span></button>`).join('')}</div>
    ${st.firstRun ? `<button class="btn main" data-act="setTz" data-tz="${esc(cur)}">Keep ${esc(zoneName(cur))}</button>` : ''}
  </main>`;
}
export function settingsHtml() {
  const s = st.settings, h = s.home;
  const buffers = [10, 15, 20, 30, 45].map((m) => `<button class="chip" data-act="buffer" data-m="${m}" aria-pressed="${s.sunsetBuffer === m}">${m} min</button>`).join('');
  return `<main class="screen">
    <button class="icard" data-act="go" data-to="pay">${icon('money', 28)}<div class="body"><div class="title">Pay schedule</div><div class="muted">${s.pay ? esc(describePay(s.pay)) + ' · next ' + esc(longDate(nextPayday(s.pay, today()))) : 'Not set yet'}</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="ptoSetupOpen" data-back="settings">${icon('calendar', 28)}<div class="body"><div class="title">Time off</div><div class="muted">${esc(ptoSettingsLine())}</div></div><span class="chev">${icon('chevron')}</span></button>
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
    ${installSettingsHtml()}
    ${dataUseHtml()}
    <section class="card stack"><p class="label">Lock Lifehack after</p><div class="row">${LOCK_CHOICES.map(([v, w]) => `<button class="chip" data-act="lockAfter" data-v="${v}" aria-pressed="${st.lockAfter === v}">${w}</button>`).join('')}</div>
      <p class="small muted">How long Lifehack stays open on this phone after you leave it. Lock Lifehack now locks it right away.</p></section>
    <section class="card stack"><p class="label">Safety</p>
      <button class="btn2" data-act="sheetTestOpen">Test my recovery sheet</button>
      ${st.helper ? '' : '<button class="btn2" data-act="newRecovery">Print a new recovery sheet</button>'}
      <a class="btn2" href="check" style="display:flex;align-items:center;justify-content:center;text-decoration:none">Check this phone</a>
      <button class="btn" data-act="lock">Lock Lifehack now</button></section>
    <p class="small muted">Lifehack ${APP_VERSION}</p></main>`;
}
// ---------- reminder pushes (Fix 3) ----------
// Her phones work out the next 30 days of reminders and send the list (generic text only) to
// the Worker, which pushes each one when it's due. Any of her synced phones can send the list;
// each phone that turned reminders on gets them.
export function pushReady() { return !!st.synced && !st.helper; }
let remindTimer = null;
export function remindersChanged() {
  clearTimeout(remindTimer);
  remindTimer = setTimeout(() => uploadReminders().catch(() => {}), 1500);
}
export async function uploadReminders(force = false) {
  // Only from a phone that has pulled this session: the list replaces the household's, so a phone
  // opened after a month must not send what it had then (Jen, Dec 1).
  if (!pushReady() || !store.isUnlocked() || !store.hasPulled()) return;
  const tz = st.settings.home.timeZone;
  const list = reminderList([...buildReminders(st.events, today(), tz), ...meds.buildRefillReminders(st.meds || [], today(), tz), ...birthdays.birthdayReminders(st.bdays || [], today(), tz), ...annivs.annivReminders(st.annivs || [], today(), tz), ...carPushes(tz), ...buyPushes(tz), ...feelPushes(tz), ...feastPushes(tz), ...svcPushes(tz)]);
  const sig = JSON.stringify(list);
  if (!force && sig === (await store.getMeta('remindersSent'))) return;
  // A refused list goes in the problem log, so a helper sees it under Her phones (0.70.2).
  try { await account.api('/api/reminders', { method: 'POST', token: await store.getMeta('token'), body: { reminders: list, appVersion: APP_VERSION } }); }
  catch (e) { if (reminderProblem(e)) logProblem('Reminders: ' + (e.code || e.message)); throw e; }
  await store.setMeta('remindersSent', sig);
}
const b64uToBytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4)), (c) => c.charCodeAt(0));
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export async function openReminders() {
  st.remindStatus = null;
  set({ screen: 'reminders', msg: '' });
  if (!st.synced) return;
  try { st.remindStatus = await account.api('/api/reminders', { token: await store.getMeta('token') }); } catch (e) { st.msg = serverError(e); }
  if (st.screen === 'reminders') render();
}
export async function turnOnReminders() {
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
export async function turnOffReminders() {
  const token = await store.getMeta('token');
  try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager.getSubscription(); await sub?.unsubscribe(); } catch { /* already gone */ }
  await account.api('/api/push/unsubscribe', { method: 'POST', token });
  await store.setMeta('remindersOn', false);
  st.remindersOn = false;
  toast(st.helper ? 'Alerts are off for this phone.' : 'Reminders are off for this phone.');
  return openReminders();
}
const BLOCKED = 'Chrome is blocking notifications for Lifehack. In Chrome, tap the icon left of the address, then Permissions → Notifications → Allow. Then tap Turn on again.';
export function remindersHtml() {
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
    ${svcRemindHtml(feastIo)}
    <section class="note small">For reminders to arrive on time, turn off battery saving for Chrome: phone <strong>Settings → Apps → Chrome → Battery → Unrestricted</strong>.</section>
    <p class="small muted">Reminders say only the kind of item and the time, like "Appointment today at 10:30 am" or "A refill is coming up", because they pass through Lifehack's server. Open Lifehack to see the rest.</p>
  </main>`;
}
// ---------- know when something breaks (Fix 19) ----------
// Problems on her phone go into a short log: the screen and the error, never her data.
// It's kept on this phone, and her phones also save it as an encrypted record so the helper's
// phone can show it under Her phones.
const MAX_PROBLEMS = 30;
// The screen, in words the helper knows.
const SCREEN_WORDS = { services: 'Services', svcUsual: 'Service times', svcAdd: 'Adding a service', svcYear: 'A year of services', svcPrint: 'Printing services', today: 'Today', calendar: 'Calendar', add: 'Add', edit: 'Adding or changing an item', event: 'An item on the calendar', more: 'More', own: 'Things I Own', settings: 'Settings', work: 'Work', timeoff: 'Time off', ptoSetup: 'Setting up time off', ptoAdd: 'Adding time off', preset: 'A work schedule', pay: 'Pay schedule', devices: 'Phones and tablets', reminders: 'Reminders', tz: 'Time zone', contacts: 'Contacts', contact: 'A contact', contactEdit: 'Adding or changing a contact', lock: 'Lock screen', testSheet: 'Test my recovery sheet', removeSheet: 'Removing a phone', health: 'Health', reading: 'Adding a blood sugar reading', healthSetup: 'Blood sugar numbers', medEdit: 'A medicine', medPrint: 'Printing her medicine list', activity: 'Activity', herPhones: 'Her phones', money: 'Money', paycheck: 'I got paid', billPay: 'Marking a bill paid', billEdit: 'Adding or changing a bill', cardEdit: 'Adding or changing a card', cash: 'Cash envelopes', places: 'My money places', coll: 'My Collection', collBucket: 'A bucket in My Collection', collItem: 'Adding or changing something in My Collection', collPhotos: 'Photos in My Collection', collBucketEdit: 'Changing a bucket in My Collection', collTags: 'Tags in My Collection', collPrint: 'Printing a bucket in My Collection', car: 'Car', carAbout: 'About this car', carEdit: 'Adding or changing the car', carHistory: 'Service history', carSpent: 'What the car cost', carSvc: 'Logging car service', carRem: 'A car reminder', carRemEdit: 'Adding or changing a car reminder', carBills: 'Bills for the car', placeBank: 'A bank account in My money places', placeDep: 'A paycheck account in My money places', envEdit: 'Adding or changing a cash envelope', tithes: 'Tithes', titheStart: 'Starting her tithes', titheExp: 'Adding a second tithe expense', titheHistory: 'Second tithe', tithePlan: 'Holy day plan', feastPlan: 'Feast plan', titheAmt: 'Holy day plan', catEdit: 'A Feast category', food: 'Food', gItem: 'A grocery item', gStore: 'A grocery store', gAddStore: 'Adding a store', recipe: 'A recipe', recipeList: 'Adding a recipe to the list', recipeEdit: 'Adding or changing a recipe', dessertLink: 'Linking a dessert recipe', feastShared: 'Shared Feast costs', feastSharedEdit: 'Adding or changing a shared Feast cost', feastBack: 'Marking a Feast cost paid back', feastGift: 'Something paid for her at the Feast', feastDay: 'A day of the Feast planner', feastSvcs: 'The Feast’s services', feastSvc: 'A Feast service', feastSvcTimes: 'The Feast’s service times', feastSvcPaste: 'Pasting the Feast’s speaker list', feastJournal: 'The Feast journal', feastJournalEdit: 'Writing in the Feast journal', feastPrint: 'Printing the Feast', feastGiftPay: 'Paying back something paid for her at the Feast', family: 'A family', familyEdit: 'Making or changing a family' };
export async function logProblem(message) {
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
export async function noteHeld(held) {
  if (JSON.stringify(held) === JSON.stringify((await store.getMeta('held')) || [])) return;
  await store.setMeta('held', held);
  await store.setMeta('problemsDirty', true);
  flushProblems();
}
export async function flushProblems() {
  try {
    if (!store.isUnlocked() || st.helper || !(await store.getMeta('problemsDirty'))) return;
    const id = await store.getMeta('serverDeviceId');
    if (!id) return;
    await store.put('problems', { deviceId: id, version: APP_VERSION, entries: (await store.getMeta('problems')) || [], held: (await store.getMeta('held')) || [] }, { id: 'problems-' + id });
    await store.setMeta('problemsDirty', false);
  } catch { /* tried again at the next unlock */ }
}
// The helper's screen: each of her phones with last sync, app version, reminders and problems.
export async function loadHerPhones() {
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
export function herSummaryHtml() {
  const h = st.her;
  if (!h?.devices) return '';
  const bad = herTrouble(h);
  return `<button class="icard ${bad.length ? 'warn' : ''}" data-act="herPhones">${icon('phone', 28)}<div class="body"><div class="title">${bad.length ? 'Check on her phone' : 'Her phones are fine'}</div>
    <div class="muted">${bad.length ? `${bad.length === 1 ? 'One of her phones needs' : bad.length + ' of her phones need'} a look.` : `All ${h.devices.length === 1 ? 'synced' : h.devices.length + ' synced'} in the last 2 days.`}</div></div><span class="chev">${icon('chevron')}</span></button>`;
}
export function herPhonesHtml() {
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
// ---------- Phase 3: the Help button ----------
// On her phone, Help sends every helper phone with alerts on: "She asked for help on Today."
export async function askForHelp() {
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
  if (st.screen === 'health') return HV_TAB_WORDS[st.htab] || 'Health';
  return SCREEN_WORDS[st.screen] || 'Lifehack';
}
export function helperBarHtml() {
  if (!st.helper || !store.isUnlocked()) return '';
  return st.editing
    ? `<div class="helperbar on noprint" role="status"><span>Making changes for her. Each one shows in her Activity.</span><button class="btn2" data-act="editingOff">Done</button></div>`
    : `<div class="helperbar noprint"><span>Looking only</span><button class="btn2" data-act="editingOn">Make changes</button></div>`;
}
let lastActivity = null;
 export function forgetActivity() { lastActivity = null; } // { id, entry } of this phone's newest entry, to fold repeats into; forgotten at unlock
export async function logActivity(change) {
  if (!st.helper || !activity.isLogged(change.table)) return;
  const entry = { at: Date.now(), by: st.helperName || 'Jen', table: change.table, recordId: change.id,
    what: activity.describe(change.table, { data: change.data && { ...change.data, date: change.data.date || change.date }, before: change.before && { ...change.before, date: change.before.date || change.date }, deleted: change.deleted }) };
  const merged = lastActivity && activity.mergeInto(lastActivity.entry, entry);
  if (merged?.drop) { await store.remove(lastActivity.id); lastActivity = null; return; }
  if (merged) { await store.put('activity', merged, { id: lastActivity.id, date: today() }); lastActivity.entry = merged; return; }
  const id = await store.put('activity', entry, { date: today() });
  lastActivity = { id, entry };
}
export async function openActivity() {
  st.activity = activity.recentActivity(await store.range('activity', addDays(today(), -90), addDays(today(), 1)));
  set({ screen: 'activity' });
}
export function activityHtml() {
  const list = st.activity || [];
  return `<main class="screen">
    <p>${st.helper ? 'Every change this phone made for her. She sees the same list on her phone.' : 'Every change made from a helper’s phone, like Jen’s, in the last 90 days. Changes you make yourself aren’t listed.'}</p>
    ${list.length ? `<section class="card">${list.map((e) => `<div class="kv"><span>${esc(e.what)}<br><span class="muted small">by ${esc(e.by)} · ${esc(when(e.at))}</span></span></div>`).join('')}</section>`
      : '<section class="card"><p class="muted" style="margin:0">No changes from a helper’s phone yet.</p></section>'}
    <p class="small muted">Looking at your information isn't listed, only changes. A helper phone opens looking only, so it doesn't change things by accident.</p></main>`;
}
export function locate() {
  if (!navigator.geolocation) return toast("This phone can't share its location.");
  navigator.geolocation.getCurrentPosition(async (p) => {
    st.settings.home = { ...st.settings.home, zip: '', lat: p.coords.latitude, lng: p.coords.longitude };
    await store.saveSettings(st.settings); render(); toast('Home updated. Your time zone stays the same; change it in Time zone.');
  }, () => toast("Couldn't get your location. Your home stays the same."), { enableHighAccuracy: false, timeout: 15000 });
}
// ---- Where it goes (Settings → Pay schedule) ----
function depositsFormHtml(d) {
  const list = d.deposits || [];
  if (!list.length) return `<section class="card stack"><p class="label">Where it goes</p><div>All in one account, on payday.</div>
    <button class="btn2" data-act="depSplit">It goes to more than one account</button></section>`;
  const banks = bankChoices();
  const when = (i, v) => [0, 1, 2, 3].map((n) => `<button class="chip" data-act="depWhen" data-i="${i}" data-v="${n}" aria-pressed="${Number(v) === n}">${esc(daysBeforeText(n))}</button>`).join('');
  return `<section class="card stack"><p class="label">Where it goes</p><p class="small muted" style="margin:0">Each account's money, and the day it's there. Payday stays ${d.lastPaid || d.frequency === 'semimonthly' || d.frequency === 'monthly' ? 'the day you picked above' : 'your payday'}.</p>
    ${list.map((x, i) => `<div class="stack" style="border-top:1px solid var(--line);padding-top:0.6rem">
      ${banks.length ? `<div><strong>Which bank account?</strong><div class="chips" style="margin-top:0.4rem">${banks.map((a) => `<button class="chip" data-act="depBank" data-i="${i}" data-v="${esc(a.id)}" aria-pressed="${x.acct === a.id}">${esc(a.label)}</button>`).join('')}</div></div>` : ''}
      ${x.acct && banks.some((a) => a.id === x.acct) ? '' : `<label class="stack"><span class="label">Account name</span><input class="input" data-df="name" data-i="${i}" value="${esc(x.name)}" placeholder="For example Bills account" autocomplete="off"></label>`}
      <div><strong>Money is there</strong><div class="chips" style="margin-top:0.4rem">${when(i, x.daysBefore)}</div></div>
      <div><strong>How much</strong><div class="chips" style="margin-top:0.4rem"><button class="chip" data-act="depKind" data-i="${i}" data-v="fixed" aria-pressed="${x.fixed != null}">The same each time</button><button class="chip" data-act="depKind" data-i="${i}" data-v="rest" aria-pressed="${x.fixed == null}">What's left</button></div>
        ${x.fixed != null ? `<input class="input" data-df="fixed" data-i="${i}" inputmode="decimal" value="${esc(x.fixed)}" placeholder="For example 400" style="margin-top:0.4rem" aria-label="Amount each paycheck">` : ''}</div>
      ${list.length > 1 ? `<button class="link" data-act="depRemove" data-i="${i}">Remove this account</button>` : ''}</div>`).join('')}
    ${list.length < MAX_DEPOSITS ? '<button class="btn2" data-act="depAdd">+ Add another account</button>' : ''}
    ${st.msg && st.depErr ? `<p class="bad" id="deperr" role="alert">${esc(st.msg)}</p>` : ''}</section>`;
}
// ---- More: every part of Lifehack as tiles, the most used first; Settings last ----
// Car (Jen, Nov 30: its own tile): what's coming up, or the car's name.
const carTileHtml = () => `<button class="tile t-teal" data-act="go" data-to="car">${icon('car', 34)}Car<span class="small" style="font-weight:400">${esc(carTile())}</span></button>`;
// Big purchases (C2, its own tile): a warranty ending, or how many she keeps.
const buyTileHtml = () => `<button class="tile t-yellow" data-act="go" data-to="buy">${icon('washer', 34)}Big purchases<span class="small" style="font-weight:400">${esc(buyTileLine())}</span></button>`;
// Holy Days (H1, its own tile): the coming Feast.
const holyTileHtml = () => `<button class="tile t-purple" data-act="go" data-to="holy">${icon('sunset', 34)}Holy Days<span class="small" style="font-weight:400">${esc(holyTile())}</span></button>`;
// Things I Own (Jen, Dec 4): My Collection, Car and Big purchases under one tile on More, with an
// overview above them: how many things, the car paid off or not, and what big purchases cost.
export function ownHtml() {
  const overview = ownOverviewHtml({ things: (st.cItems || []).filter((i) => !i.data.wish).length, cars: liveCars(st.cars || []), spent: totalSpent(st.purchases || []) });
  return `<main class="screen">
    ${overview}
    <div class="tiles">
      <button class="tile t-green" data-act="go" data-to="coll">${icon('box', 34)}My Collection</button>
      ${carTileHtml()}${buyTileHtml()}
    </div>
  </main>`;
}
export function moreHtml() {
  const tile = (to, ic, t, tint, soon) => `<button class="tile ${tint}" ${soon ? `data-act="soon" data-what="${esc(soon)}"` : `data-act="go" data-to="${to}"`}>${icon(ic, 34)}${t}</button>`;
  return `<main class="screen">
    <div class="tiles">
      ${tile('work', 'briefcase', 'Work', 't-teal')}${tile('money', 'money', 'Money', 't-green')}
      <button class="tile t-yellow" data-act="food">${icon('cart', 34)}Food</button>${tile('people', 'phone', 'People', 't-teal')}
      ${tile('tithes', 'tithe', 'Tithes', 't-green')}${tile('bible', 'book', 'Bible study', 't-purple')}
      ${tile('desserts', 'cake', 'Desserts for next door', 't-purple')}${tile('own', 'home', 'Things I Own', 't-green')}
      ${holyTileHtml()}${svcTileHtml()}
    </div>
    <button class="tile settingstile" data-act="go" data-to="settings">${icon('gear', 30)}Settings</button>
  </main>`;
}

export async function loadSettings() {
  // Defaults stay unsaved until she changes something, so a phone that hasn't pulled her
  // settings yet can't overwrite them with defaults.
  const s = (await store.getSettings()) || { home: DEFAULT_HOME, sunsetBuffer: DEFAULT_SUNSET_BUFFER };
  s.home ||= DEFAULT_HOME;
  st.settings = s;
  st.homeTz = s.home.timeZone;
  store.setMeta('homeTz', s.home.timeZone); // for the lock screen and data use
}

// One of the accounts her pay goes into, on the pay schedule: split, add, remove, when, how much.
async function depositRow(b, act) {
  if (!st.payDraft) return;
    const list = st.payDraft.deposits, i = Number(b.dataset.i);
    if (act === 'depSplit') list.push({ id: 'acct1', name: 'Account 1', daysBefore: 0, fixed: '' }, { id: 'acct2', name: 'Account 2', daysBefore: 0, fixed: null });
    if (act === 'depAdd') { const n = Math.max(0, ...list.map((x) => Number(/\d+$/.exec(x.id)?.[0] || 0))) + 1; list.splice(list.length - 1, 0, { id: 'acct' + n, name: 'Account ' + n, daysBefore: 0, fixed: '' }); }
    if (act === 'depRemove') { list.splice(i, 1); if (list.length === 1) { list[0].fixed = null; if (!list[0].daysBefore) list.length = 0; } }
    if (act === 'depWhen') list[i].daysBefore = Number(b.dataset.v);
    // Picking her bank account names it as the bank does (tap again to type a name instead).
    if (act === 'depBank') {
      const a = bankChoices().find((x) => x.id === b.dataset.v);
      if (list[i].acct === b.dataset.v) list[i].acct = ''; else if (a) { list.forEach((x) => { if (x.acct === a.id) x.acct = ''; }); list[i].acct = a.id; list[i].name = a.label.slice(0, 40); }
    }
    if (act === 'depKind') { if (b.dataset.v === 'rest') list.forEach((x, j) => { if (j === i) x.fixed = null; else if (x.fixed == null) x.fixed = ''; }); else list[i].fixed = list[i].fixed ?? ''; }
    return set({ msg: '', depErr: false });
}

// Taps handled by name. The router looks a tap up here before asking `act`.
const taps = {
  lock: async (b, act) => lockNow(),
  // Lock Lifehack after (Jen, Dec 2): this phone's choice, kept on the phone.
  lockAfter: async (b) => { st.lockAfter = lockChoice(b.dataset.v === 'day' ? 'day' : Number(b.dataset.v)); await store.setMeta('lockAfter', st.lockAfter); return render(); },
  reminders: async (b, act) => { st.remindBack = st.screen === 'herPhones' ? 'herPhones' : 'settings'; return openReminders(); },
  setTz: async (b, act) => {
    const tz = b.dataset.tz;
    st.settings.home = { ...st.settings.home, timeZone: tz };
    st.homeTz = tz;
    await store.saveSettings(st.settings);
    await store.setMeta('homeTz', tz);
    remindersChanged(); // reminder times move with the zone
    toast(`Time zone: ${zoneName(tz)}.`);
    if (st.firstRun) { st.firstRun = false; await store.setMeta('setupLeft', null); return set({ screen: 'today' }); }
    return render();
  },
  remindOn: async (b, act) => { try { return await busy(turnOnReminders); } catch (err) { return set({ msg: err.code ? serverError(err) : "Couldn't turn on reminders: " + err.message }); } },
  remindOff: async (b, act) => { try { return await busy(turnOffReminders); } catch (err) { return set({ msg: serverError(err) }); } },
  remindTest: async (b, act) => {
    try {
      const r = await busy(async () => account.api('/api/push/test', { method: 'POST', token: await store.getMeta('token') }));
      return set(r.ok ? { msg: 'Sent. It should show in a few seconds.', msgOk: true } : { msg: "The test didn't go through. Tap Turn off, then Turn on again.", msgOk: false });
    } catch (err) { return set({ msg: err.code === 'not_subscribed' ? `This phone isn't signed up for ${st.helper ? 'alerts' : 'reminders'}. Tap Turn off, then Turn on again.` : serverError(err) }); }
  },
  buffer: async (b, act) => { st.settings.sunsetBuffer = Number(b.dataset.m); await store.saveSettings(st.settings); return render(); },
  locate: async (b, act) => locate(),
  help: async (b, act) => askForHelp(),
  editingOn: async (b, act) => { st.editing = true; return render(); },
  editingOff: async (b, act) => { st.editing = false; syncNow(); toast('Done. Your changes are on her phone once it syncs.'); return render(); },
  activity: async (b, act) => openActivity(),
  payFreq: async (b, act) => { st.payDraft.frequency = b.dataset.f; return render(); },
  payLast: async (b, act) => { st.payDraft.lastPaid = b.dataset.d; return render(); },
  payWeeks: async (b, act) => { st.payBack = Math.max(0, (st.payBack || 0) + Number(b.dataset.n)); return render(); },
  payWeekend: async (b, act) => { st.payDraft.weekend = b.dataset.w; return render(); },
  paySave: async (b, act) => {
    if (act === 'paySave') {
      const { frequency, lastPaid, days, day, weekend } = st.payDraft, dep = cleanDeposits(st.payDraft.deposits);
      // Save's problem shows in Where it goes, where she's looking, and the page scrolls to it.
      if (dep.error) { set({ msg: dep.error, depErr: true }); toast(dep.error); document.getElementById('deperr')?.scrollIntoView({ block: 'center' }); return; }
      const was = st.settings.pay, same = was && JSON.stringify(was.deposits || []) === JSON.stringify(dep.deposits) && was.frequency === frequency && was.lastPaid === lastPaid;
      st.settings.pay = { frequency, lastPaid, days, day, weekend, deposits: dep.deposits, since: same ? was.since || today() : today() }; await store.saveSettings(st.settings, { from: st.payDraft }); toast('Pay schedule saved.');
      if (bankHere()) for (const x of dep.deposits) if (x.acct) await matchDeposit(x.acct, x.id);
      st.depErr = false;
    }
    st.payDraft = null; st.payBack = 0;
    if (st.firstRun) { await store.setMeta('setupLeft', 'tz'); return set({ screen: 'tz' }); } // then her time zone
    return set({ screen: 'settings' });
  },
  payLater: (b, act) => taps.paySave(b, act),
  herPhones: async (b, act) => { if (st.screen !== 'herPhones') st.herBack = st.screen === 'today' ? 'today' : 'settings'; set({ screen: 'herPhones' }); return loadHerPhones(); },
  // The accounts her pay goes into, on the pay schedule.
  depSplit: (b, act) => depositRow(b, act),
  depAdd: (b, act) => depositRow(b, act),
  depRemove: (b, act) => depositRow(b, act),
  depWhen: (b, act) => depositRow(b, act),
  depBank: (b, act) => depositRow(b, act),
  depKind: (b, act) => depositRow(b, act),
};

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadSettings,
  screens: {
    more: { tab: 'more', draw: () => withMenu('More', 'grid', moreHtml()) },
    own: { tab: 'more', draw: () => withMenu('Things I Own', 'home', ownHtml(), 'more') },
    settings: { tab: 'more', draw: () => withMenu('Settings', 'gear', settingsHtml(), 'more') },
    pay: { tab: 'more', draw: () => withMenu('Pay schedule', 'money', payHtml(), st.firstRun ? null : 'settings') },
    reminders: { tab: 'more', draw: () => withMenu(st.helper ? 'Alerts' : 'Reminders', 'bell', remindersHtml(), st.remindBack || 'settings') },
    tz: { tab: 'more', draw: () => withMenu('Time zone', 'gear', tzHtml(), st.firstRun ? null : 'settings') },
    herPhones: { tab: 'more', draw: () => withMenu('Her phones', 'phone', herPhonesHtml(), st.herBack || 'settings') },
    activity: { tab: 'more', draw: () => withMenu('Activity', 'list', activityHtml(), 'settings') },
  },
  taps,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['buffer', 'locate', 'setTz', 'paySave'],
};
