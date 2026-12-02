// Setup, joining a phone, the recovery sheet, the PIN pad, adding and removing phones.
// Part of the screens (public/js/app.js is the router).
import * as unlock from '../core/unlock.js';
import * as account from '../core/account.js';
import * as store from '../core/store.js';
import { createClock } from '../core/hlc.js';
import { API_URL } from '../config.js';
import { canScan, qrSvg } from '../qr.js';
import { icon } from '../icons.js';
import { longDate } from '../core/dates.js';
import { busy, esc, poll, render, serverError, set, sixDigits, st, stopPoll, toast, today, when } from './ui.js';
import { afterUnlock, syncNow } from './session.js';
import { scanQr } from '../qr.js';
import { withMenu } from './ui.js';
import { pickFile, sheetInFile } from './files.js';
// ---------- setup ----------
// setupMode 'new': this phone starts her household. 'join': it was paired or restored,
// and already holds the household key in memory (st.join) while she picks a PIN.
// A new household needs the setup link (…/#invite=SECRET). The server saves the household
// first; only then is this phone set up. If the server step fails, nothing is kept and she
// sees why, with Try again. A phone that can't sync is never left behind.
export async function finishSetup(pin) {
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
export const BAD_INVITE = "This setup link didn't work. Tap Set up and enter the setup code from Jen instead.";
export const BAD_CODE = "That setup code didn't work. Check it with Jen, and copy it exactly.";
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
export async function joinDone() {
  st.setupMode = null;
  await afterUnlock(st.key);
  toast('This phone is ready.');
}
// The new phone waits for her Yes on the other phone.
export async function showJoinWait() {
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
export async function openDevices() {
  set({ screen: 'devices', devices: null, msg: '' });
  if (!st.synced) return;
  try { st.devices = await account.listDevices(); } catch (e) { st.msg = serverError(e); }
  if (st.screen === 'devices') render();
}
// Remove (Session 2): her information is locked with a new key the removed phone doesn't have.
// If this phone has no lock-only key for her recovery sheet yet, she scans the sheet once first.
export async function removeWithNewKey(d, sheetText = '') {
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
export async function makeInvite(kind) {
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
// Her phone, after unlocking with a helper's link waiting (Jen, Dec 2).
const askGone = (err) => err?.code === 'bad_code' ? 'This link was already answered or ran out. Ask Jen to send a new one.' : "Couldn't open this link right now. " + serverError(err);
export async function openHelpAsk(link) {
  if (st.helper) return toast('This link is for her phone. Open it there.');
  set({ screen: 'helpAccept', helpAsk: { ...link, name: '' } });
  try { const who = await account.lookAsk(link); if (st.screen === 'helpAccept') set({ helpAsk: { ...link, name: who.name } }); }
  catch (err) { if (st.screen === 'helpAccept') set({ helpAsk: { ...link, name: '', gone: askGone(err) } }); }
}
// ---------- PIN pad ----------
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
export function pinPad() {
  const dots = Array.from({ length: 6 }, (_, i) => `<span class="${i < st.pin.length ? 'on' : ''}"></span>`).join('');
  const keys = KEYS.map((k) => k === '' ? '<button class="blank" tabindex="-1" aria-hidden="true"></button>'
    : `<button data-act="key" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('');
  return `<div class="dots" aria-label="${st.pin.length} of 6 digits entered">${dots}</div><div class="keypad">${keys}</div>`;
}
export async function onPinComplete(pin) {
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
// The sheet's text box, with a Scan button when the phone can read QR codes.
export function sheetInput() {
  return `<textarea id="rk" class="input" rows="4" style="min-height:7rem;padding:0.6rem" autocapitalize="characters" spellcheck="false" aria-label="Recovery key">${esc(st.rkText || '')}</textarea>
    ${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}
    ${canScan() ? '<button class="btn2" data-act="scan" data-for="rk">Scan the QR code on my sheet</button>' : ''}`;
}
export function joinWaitHtml() {
  const p = st.pair;
  if (!p) return `<main class="screen center"><p>Checking…</p>${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}</main>`;
  if (p.state === 'refused' || p.state === 'removed') {
    return p.ask ? `<main class="screen center"><h1>She said No thanks</h1><p>This phone wasn't added. You can ask again.</p>
      <button class="btn main" data-act="pairCancel">Start again</button></main>`
      : `<main class="screen center"><h1>The other phone said No</h1><p>This phone wasn't added. You can start again.</p>
      <button class="btn main" data-act="pairCancel">Start again</button></main>`;
  }
  if (p.state === 'expired') {
    return `<main class="screen center"><h1>The link ran out</h1><p>A link works for 3 days. Make a new one and send it to her.</p>
      <button class="btn main" data-act="pairCancel">Start again</button></main>`;
  }
  if (p.ask) return askWaitHtml(p.ask);
  return `<main class="screen center"><h1>Almost done</h1>
    <p>Your other phone should show this number:</p><div class="bigcode">${esc(sixDigits(p.match))}</div>
    <p>If it matches, tap <strong>Yes</strong> on the other phone. This screen moves on by itself.</p>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn2" data-act="pairCancel">Cancel</button></main>`;
}
// The helper's phone, once its request is made (Jen, Dec 2): send her the link, then wait.
export function askWaitHtml(ask) {
  return `<main class="screen"><h1>Send her your request</h1>
    <section class="card stack"><p>Text this link to her. When she taps it, Lifehack opens on her phone and she taps <strong>Accept</strong>.</p>
      <div class="note small" style="margin:0;overflow-wrap:anywhere">${esc(ask.link)}</div>
      <p class="small muted">Works for 3 days. Waiting for her to tap Accept… This screen moves on by itself.</p></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="askSend">Send it to her</button>
    <button class="btn2" data-act="askCopy">Copy the link</button>
    <button class="btn2" data-act="pairCancel">Cancel</button></main>`;
}
// The helper's phone: who's asking (Jen, Dec 2).
export function askStartHtml() {
  return `<main class="screen"><h1>Ask to be her helper</h1>
    <p>Lifehack makes a link for you to text her. She taps it, then taps <strong>Accept</strong>. Nothing to type on her phone.</p>
    <label class="stack card"><span class="label">Your first name</span><input id="askName" class="input" autocomplete="given-name" maxlength="40" placeholder="For example Jen" value="${esc(st.askName || '')}"></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="askMake" ${st.busy ? 'disabled' : ''}>Make my link</button>
    <button class="btn2" data-act="go" data-to="join">Back</button></main>`;
}
// Her phone, opening the helper's link (Jen, Dec 2).
export function helpAcceptHtml() {
  const a = st.helpAsk;
  if (!a?.name) return `<main class="screen">${a?.gone ? `<section class="card stack"><p>${esc(a.gone)}</p></section>
      <button class="btn main" data-act="go" data-to="today">OK</button>` : '<p class="muted">Loading…</p>'}</main>`;
  return `<main class="screen">
    <section class="card stack"><h2 style="margin:0">${esc(a.name)} wants to be your helper</h2>
      <p>It can see your information, so it can help you. It changes things only when the helper taps <strong>Make changes</strong>, and every change shows in your <strong>Activity</strong>. You can remove it any time in <strong>Phones and tablets</strong>.</p></section>
    <section class="note stack"><strong>Only tap Accept if Jen sent you this link.</strong>
      <span>Never for someone who called you or a message you weren't expecting.</span></section>
    <button class="btn main" data-act="helpAccept">Accept</button>
    <button class="btn2" data-act="helpDecline">No thanks</button></main>`;
}
export function devicesHtml() {
  if (!st.synced) return `<main class="screen"><section class="card"><p>Syncing isn't turned on yet. Once it is, your other phones and your helpers' phones are added here.</p></section></main>`;
  const list = st.devices ? st.devices.map((d) => {
    const status = d.isMe ? 'This phone' : d.lastSyncAt ? `Last synced ${when(d.lastSyncAt)}` : 'Not synced yet';
    return `<div class="device">${icon('phone', 28)}<div class="body"><div class="title">${esc(d.name)}</div>
      <div class="muted">${d.kind === 'helper' ? 'Helper' : 'Yours'} · ${esc(status)}</div></div>
      ${!d.isMe && !st.helper ? `<button class="btn2" data-act="removeDevice" data-id="${esc(d.id)}" data-name="${esc(d.name)}">Remove</button>` : ''}</div>`;
  }).join('') : '<p class="muted">Loading…</p>';
  return `<main class="screen">
    <section class="card">${list}</section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    ${st.helper ? '' : '<button class="btn main" data-act="go" data-to="addDevice">Add a phone or tablet</button>'}
  </main>`;
}
export function addDeviceHtml() {
  return `<main class="screen"><h2>Whose is it?</h2>
    <button class="icard" data-act="invite" data-kind="owner">${icon('phone', 28)}<div class="body"><div class="title">Mine</div><div class="muted">Another phone or a tablet of yours</div></div><span class="chev">${icon('chevron')}</span></button>
    <button class="icard" data-act="invite" data-kind="helper">${icon('help', 28)}<div class="body"><div class="title">A helper's phone, like Jen's</div><div class="muted">It can see your information as soon as you say Yes. You can remove it any time.</div></div><span class="chev">${icon('chevron')}</span></button>
    <p class="small muted">Or Jen can send you a link from her phone, and you just tap Accept.</p>
  </main>`;
}
export function inviteHtml() {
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
export function approveHtml() {
  const d = st.approving;
  return `<main class="screen">
    <section class="card stack"><h2 style="margin:0">${esc(d.name)}</h2><div class="muted">${d.kind === 'helper' ? "A helper's phone" : 'One of your phones or tablets'}</div>
      <p>The other phone should show this number:</p><div class="bigcode">${esc(sixDigits(d.match))}</div></section>
    <section class="note stack"><strong>Only tap Yes if this is your own phone, or Jen asked you to just now.</strong>
      <span>Never for someone who called you. Jen will never ask you for a code without telling you why first.</span></section>
    <button class="btn main" data-act="approveYes">Yes, add it</button>
    <button class="btn2" data-act="approveNo">No</button></main>`;
}
export function approvedHtml() {
  const a = st.approvedInfo;
  return `<main class="screen"><section class="card stack">
    <p><strong>${esc(a.name)}</strong> is added. It's finishing setting up now.</p>
    <p class="small muted">You can remove it any time in <strong>Phones and tablets</strong>.</p></section>
    <button class="btn main" data-act="devices">Done</button></main>`;
}
// Remove, the first time on a phone with no lock-only key for her sheet (Session 2 step 9).
export function removeSheetHtml() {
  const name = st.removing?.name || 'this phone';
  return `<main class="screen"><h2>Scan your recovery sheet once</h2>
    <p>Removing ${esc(name)} locks your information with a new key. Your recovery sheet has to open the new key too, so scan it now. You only do this once.</p>
    ${sheetInput()}
    ${savedSheetHtml()}
    <button class="btn main" data-act="removeSheetGo">Remove ${esc(name)}</button>
    <button class="btn2" data-act="go" data-to="devices">Cancel</button></main>`;
}
// Her sheet may be only a file on her phone, never printed (Jen, Dec 1): it can be opened from
// this phone's files, or from another device's screen, and once it works she's offered a printed
// copy of the same sheet. Can't find it: a new sheet.
function savedSheetHtml() {
  return `<button class="btn2" data-act="sheetFile">Open my sheet saved on this phone</button>
    <p class="small muted">Saved on another phone or a computer? Open it there, and scan its QR code with this phone.</p>`;
}
export function testSheetHtml() {
  if (st.sheetWorks) {
    return `<main class="screen"><section class="card stack"><p class="ok" style="margin:0"><strong>Your sheet works.</strong></p>
      <p>Print a copy for your file drawer, and give Jen a copy. A sheet saved only on this phone is lost if the phone is.</p>
      <p class="small muted">It's the same sheet, so the one you saved still works.</p></section>
      <button class="btn main" data-act="sheetCopy">Print this sheet</button>
      <button class="btn2" data-act="go" data-to="settings">Done</button></main>`;
  }
  return `<main class="screen"><p>This checks that your sheet still opens Lifehack. It doesn't change anything.</p>
    ${sheetInput()}
    ${savedSheetHtml()}
    <button class="btn main" data-act="testSheet">Test my sheet</button>
    <p class="small muted">Can't find your sheet? Print a new one. Your old sheet stops working.</p>
    <button class="btn2" data-act="newRecovery">Print a new recovery sheet</button></main>`;
}
export function recoveryHtml() {
  const groups = st.recoveryText.split(' ').map((g) => `<span>${esc(g)}</span>`).join('');
  return `<main class="screen"><h1>Your recovery sheet</h1>
    <div class="card stack"><p class="label">Lifehack recovery key</p><div class="recovery">${groups}</div>
      ${qrSvg(account.sheetQrText(st.recoveryText), 'Recovery key as a QR code')}
      <p class="small center">A new phone can scan this QR code instead of typing the letters.</p>
      <p class="small">Printed ${esc(longDate(today()))}. If you lose every phone, this is the only way to get your money and health records back. Keep it in your file drawer, and give Jen a copy. Never read it to anyone on the phone.</p></div>
    ${st.sheetCopy ? '' : '<p class="small muted noprint">If you close Lifehack before printing, this sheet shows again the next time you open it.</p>'}
    <button class="btn main noprint" data-act="print">Print this sheet</button>
    ${st.sheetCopy ? '<button class="btn2 noprint" data-act="sheetCopyDone">Done</button>' : '<button class="btn2 noprint" data-act="recoveryDone">I printed it or wrote it down</button>'}</main>`;
}

// Taps handled by name. The router looks a tap up here before asking `act`.
const taps = {
  key: async (b, act) => {
    const k = b.dataset.k;
    if (k === '⌫') return set({ pin: st.pin.slice(0, -1) });
    if (st.pin.length >= 6) return;
    st.pin += k; render();
    if (st.pin.length === 6) await onPinComplete(st.pin);
    return;
  },
  addFingerprint: async (b, act) => {
    const ok = await unlock.addFingerprint(st.key, 'Lifehack');
    st.prf = ok;
    if (!ok) toast("This phone can't protect Lifehack with your fingerprint yet. Your PIN will open it.");
    if (st.setupMode === 'join') return joinDone();
    return set({ screen: 'recovery' });
  },
  skipFingerprint: async (b, act) => st.setupMode === 'join' ? joinDone() : set({ screen: 'recovery' }),
  recoveryDone: async (b, act) => {
    await account.sheetPrinted();
    st.recoveryText = '';
    if (st.sheetReprint) { st.sheetReprint = false; const back = st.sheetBack || 'settings'; st.sheetBack = null; return set({ screen: back }); }
    // The end of setup: pay schedule, then time zone. Kept on the phone until she answers the
    // time zone question, so closing Lifehack halfway brings her back to it (Session 5 step 27).
    await store.setMeta('setupLeft', 'pay');
    const key = st.key; st.setupMode = null; await afterUnlock(key); st.payDraft = null; return set({ screen: 'pay', firstRun: true });
  },
  fingerprint: async (b, act) => afterUnlock(await unlock.unlockWithFingerprint()),
  lockPin: (b) => set({ lockPin: !!b.dataset.on, pin: '', msg: '' }),
  recover: async (b, act) => {
    try { await busy(async () => afterUnlock(await account.unlockWithSheet(st.rkText))); st.rkText = ''; }
    catch (err) { set({ msg: err.code ? serverError(err) : /letters and numbers|used in recovery/.test(err.message) ? err.message : "That key didn't open Lifehack. Check each group and try again." }); }
    return;
  },
  setupNew: async (b, act) => set({ screen: st.invite ? 'pinNew' : 'inviteEnter', setupMode: 'new', pin: '', msg: '' }),
  inviteCheck: async (b, act) => {
    st.inviteText = document.getElementById('invite')?.value || ''; // kept when the screen redraws
    const v = account.inviteFromHash('#invite=' + st.inviteText);
    if (!v) return set({ msg: 'Type or paste the setup code first.' });
    return busy(async () => {
      try { await account.checkInvite(v); } catch (e) { return set({ msg: e?.code === 'not_invited' ? BAD_CODE : serverError(e) }); }
      st.invite = v; set({ screen: 'pinNew', pin: '', msg: '' });
    });
  },
  setupRetry: async (b, act) => finishSetup(st.newPin),
  setupCancel: async (b, act) => { st.made = null; st.newPin = ''; return set({ screen: 'welcome', msg: '' }); },
  scan: async (b, act) => {
    const text = await scanQr(b.dataset.for === 'rk' ? 'Point the camera at the QR code on your recovery sheet.' : 'Point the camera at the QR code on your other phone.');
    if (!text) return;
    if (b.dataset.for === 'code') st.codeText = /#pair=([A-Za-z0-9]+)/.exec(text)?.[1] || text;
    else { try { st.rkText = account.sheetText(text); } catch { return set({ msg: "That QR code isn't a Lifehack recovery sheet." }); } }
    return set({ msg: '' });
  },
  // The sheet saved in this phone's files: a PDF or a picture (Jen, Dec 1).
  sheetFile: async (b, act) => {
    const file = await pickFile('application/pdf,image/*');
    if (!file) return;
    try { st.rkText = account.sheetText(await busy(() => sheetInFile(file))); return set({ msg: '' }); }
    catch { return set({ msg: "Lifehack couldn't find your sheet in that file. Try another file, or type the letters and numbers.", msgOk: false }); }
  },
  sheetTestOpen: async (b, act) => set({ screen: 'testSheet', sheetWorks: false, rkText: '', msg: '' }),
  // A printed copy of the sheet that just worked: the same key, so her saved one keeps working.
  sheetCopy: async (b, act) => set({ screen: 'recovery', recoveryText: account.sheetText(st.rkText), sheetCopy: true }),
  sheetCopyDone: async (b, act) => set({ screen: 'settings', recoveryText: '', sheetCopy: false, sheetWorks: false, rkText: '', msg: '' }),
  claim: async (b, act) => {
    try {
      await busy(() => account.claimInvite(st.codeText));
      st.codeText = '';
      return showJoinWait();
    } catch (err) { return set({ msg: serverError(err) }); }
  },
  pairCancel: async (b, act) => { stopPoll(); await account.cancelPair(); return set({ screen: 'welcome', pair: null, msg: '' }); },
  pairCheck: async (b, act) => showJoinWait(),
  // A helper asks from their own phone (Jen, Dec 2).
  askMake: async (b, act) => {
    st.askName = document.getElementById('askName')?.value || '';
    try { await busy(() => account.askToHelp(st.askName, location.origin + location.pathname)); }
    catch (err) { return set({ msg: serverError(err) }); }
    return showJoinWait();
  },
  askSend: async (b, act) => {
    const link = st.pair?.ask?.link;
    if (!link) return;
    const text = `Tap this to let me help you in Lifehack: ${link}`;
    try { if (navigator.share) return await navigator.share({ text }); } catch (e) { if (e?.name === 'AbortError') return; }
    location.href = 'sms:?body=' + encodeURIComponent(text);
  },
  askCopy: async (b, act) => {
    const link = st.pair?.ask?.link;
    navigator.clipboard?.writeText(link).then(() => toast('Copied.'), () => toast(link));
  },
  helpAccept: async (b, act) => {
    const a = st.helpAsk;
    try {
      const r = await busy(() => account.acceptAsk(a, st.key));
      st.helpAsk = null;
      return set({ screen: 'approved', approvedInfo: { name: r.name } });
    } catch (err) { return set({ helpAsk: { ...a, name: '', gone: askGone(err) } }); }
  },
  helpDecline: async (b, act) => {
    const a = st.helpAsk;
    try { await busy(() => account.declineAsk(a)); } catch { /* the link just lapses */ }
    st.helpAsk = null; toast('Not added.');
    return set({ screen: 'today' });
  },
  restore: async (b, act) => {
    try {
      st.join = await busy(() => account.restoreFromSheet(st.rkText));
      st.rkText = '';
      return set({ screen: 'pinNew', setupMode: 'join', pin: '', msg: 'Your sheet worked. Now choose a PIN for this phone.', msgOk: true });
    } catch (err) { return set({ msg: serverError(err) }); }
  },
  devices: async (b, act) => openDevices(),
  invite: async (b, act) => {
    try { return await makeInvite(b.dataset.kind); } catch (err) { return toast(serverError(err)); }
  },
  approveYes: async (b, act) => {
    const d = st.approving;
    try {
      if (act === 'approveNo') { await busy(() => account.refuseDevice(d)); toast('Not added.'); return openDevices(); }
      await busy(() => account.approveDevice(d, st.key));
      return set({ screen: 'approved', approvedInfo: { name: d.name } });
    } catch (err) { toast(serverError(err)); return openDevices(); }
  },
  approveNo: (b, act) => taps.approveYes(b, act),
  removeDevice: async (b, act) => {
    const d = (st.devices || []).find((x) => x.id === b.dataset.id);
    if (!d) return;
    if (!confirm(`Remove ${d.name}? It stops syncing, and anything you add from now on is locked with a new key it doesn't have.`)) return;
    return removeWithNewKey(d);
  },
  removeSheetGo: async (b, act) => {
    if (!(st.rkText || '').trim()) return set({ msg: 'Scan the QR code on your sheet, or type its letters and numbers.', msgOk: false });
    return removeWithNewKey(st.removing, st.rkText);
  },
  testSheet: async (b, act) => {
    try {
      const ok = await busy(() => account.testSheet(st.rkText, st.key));
      return set(ok ? { sheetWorks: true, sheetCheck: false, msg: '' } : { msg: "That sheet doesn't open Lifehack. If it's an older sheet, print a new one from Settings.", msgOk: false });
    } catch (err) { return set({ msg: err.code ? serverError(err) : err.message, msgOk: false }); }
  },
  newRecovery: async (b, act) => {
    // Fix 1: a new sheet makes a new recovery key; the old sheet stops working.
    if (!confirm('Printing a new sheet makes your old sheet stop working. Continue?')) return;
    try {
      const text = await busy(() => account.newSheet(st.key));
      return set({ screen: 'recovery', recoveryText: text, sheetReprint: true, sheetBack: 'settings', sheetCopy: false, sheetCheck: false });
    } catch (err) { return toast("Couldn't make a new sheet right now. Your old sheet still works. " + serverError(err)); }
  },
};

export const section = {
  screens: {
    loading: { draw: () => `<main class="screen"><h1>Enter the setup code</h1>
        <p>Jen has a setup code for you. Type it or paste it here. Capital letters matter.</p>
        <input id="invite" class="input" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Setup code" value="${esc(st.inviteText || '')}">
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="inviteCheck" ${st.busy ? 'disabled' : ''}>Continue</button>
        <button class="btn2" data-act="go" data-to="welcome">Back</button></main>` },
    inviteEnter: { draw: () => `<main class="screen"><h1>Enter the setup code</h1>
        <p>Jen has a setup code for you. Type it or paste it here. Capital letters matter.</p>
        <input id="invite" class="input" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Setup code" value="${esc(st.inviteText || '')}">
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="inviteCheck" ${st.busy ? 'disabled' : ''}>Continue</button>
        <button class="btn2" data-act="go" data-to="welcome">Back</button></main>` },
    setupFailed: { draw: () => `<main class="screen center"><h1>Lifehack isn't set up yet</h1>
        <p class="bad">${esc(st.msg)}</p><p>Nothing was saved on this phone.</p>
        <button class="btn main" data-act="setupRetry">Try again</button>
        <button class="btn2" data-act="setupCancel">Back</button></main>` },
    working: { draw: () => `<main class="screen center"><p class="big">Lifehack</p><p>${esc(st.msg || 'Opening…')}</p></main>` },
    welcome: { draw: () => `<main class="screen center"><h1>Welcome to Lifehack</h1>
        <p>Your day, your appointments, bills and more, in one place. Everything you add is locked so only your phones can read it.</p>
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="setupNew">Set up Lifehack for the first time</button>
        <button class="btn2" data-act="go" data-to="join">I already use Lifehack</button></main>` },
    join: { draw: () => `<main class="screen"><h1>Bring Lifehack to this phone</h1>
        <p>Your information comes back from your other phone or your recovery sheet. You'll choose a PIN for this phone after.</p>
        <button class="icard" data-act="go" data-to="joinCode">${icon('phone', 28)}<div class="body"><div class="title">My other phone is here</div><div class="muted">It shows a code. Type it here, or scan its QR code.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="icard" data-act="go" data-to="restoreSheet">${icon('shield', 28)}<div class="body"><div class="title">Use my recovery sheet</div><div class="muted">If you don't have your other phone, or it was lost or reset.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="icard" data-act="go" data-to="askStart">${icon('help', 28)}<div class="body"><div class="title">I'm her helper</div><div class="muted">Text her a link from this phone. She taps Accept.</div></div><span class="chev">${icon('chevron')}</span></button>
        <button class="btn2" data-act="go" data-to="welcome">Back</button></main>` },
    joinCode: { draw: () => `<main class="screen"><h1>Type the code from your other phone</h1>
        <p>On your other phone: <strong>More → Settings → Phones and tablets → Add a phone or tablet</strong>. It shows 8 letters and numbers.</p>
        <input id="code" class="input" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" placeholder="For example K7M2 9QXP" value="${esc(st.codeText || '')}" aria-label="Code from your other phone">
        ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
        <button class="btn main" data-act="claim">Continue</button>
        ${canScan() ? '<button class="btn2" data-act="scan" data-for="code">Scan the QR code instead</button>' : ''}
        <button class="btn2" data-act="go" data-to="join">Back</button></main>` },
    joinWait: { draw: () => joinWaitHtml() },
    askStart: { draw: () => askStartHtml() },
    restoreSheet: { draw: () => `<main class="screen"><h1>Use your recovery sheet</h1>
        <p>Type the 13 groups of letters and numbers from your sheet. Spaces don't matter.</p>
        ${sheetInput()}
        <button class="btn main" data-act="restore">Bring back my information</button>
        <button class="btn2" data-act="go" data-to="join">Back</button></main>` },
    pinNew: { draw: () => `<main class="screen center"><h1>${st.screen === 'pinNew' ? 'Choose a 6-digit PIN' : 'Enter the same PIN again'}</h1>
        <p class="muted">You'll use this if your fingerprint doesn't work.</p>${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}${pinPad()}</main>` },
    pinConfirm: { draw: () => `<main class="screen center"><h1>${st.screen === 'pinNew' ? 'Choose a 6-digit PIN' : 'Enter the same PIN again'}</h1>
        <p class="muted">You'll use this if your fingerprint doesn't work.</p>${st.msg ? `<p class="${st.msgOk ? 'ok' : 'bad'}">${esc(st.msg)}</p>` : ''}${pinPad()}</main>` },
    fingerprint: { draw: () => `<main class="screen center"><h1>Open Lifehack with your fingerprint?</h1>
        <p>You'll use the same fingerprint or face you use to open your phone.</p>
        <button class="btn main" data-act="addFingerprint">Yes, use my fingerprint</button>
        <button class="btn2" data-act="skipFingerprint">Not now, I'll use my PIN</button></main>` },
    recovery: { draw: () => recoveryHtml() },
    // As the prototype (Jen, Dec 1): fingerprint first, and Use my PIN instead for the keypad. A
    // phone without fingerprint unlock goes straight to the PIN. The recovery sheet stays a way in.
    lock: { draw: () => `<main class="screen center"><div class="lockmark">${icon('lock', 36)}</div><div class="date">${esc(longDate(today()))}</div><h1>Lifehack is locked</h1>
        ${st.prf && !st.lockPin ? `<button class="btn main row" style="align-items:center;justify-content:center" data-act="fingerprint">${icon('fingerprint', 30)} Unlock with fingerprint</button>
          ${st.msg ? `<p class="${st.msg === 'Checking…' ? 'muted' : 'bad'}">${esc(st.msg)}</p>` : ''}
          <button class="link" data-act="lockPin" data-on="1">Use my PIN instead</button>`
        : `<p>Enter your 6-digit PIN</p>${st.msg ? `<p class="${st.msg === 'Checking…' ? 'muted' : 'bad'}">${esc(st.msg)}</p>` : ''}${pinPad()}
          ${st.prf ? '<button class="link" data-act="lockPin" data-on="">Use my fingerprint instead</button>' : ''}`}
        <button class="link" data-act="go" data-to="recoverEnter">Use my recovery sheet</button></main>` },
    recoverEnter: { draw: () => `<main class="screen"><h1>Use your recovery sheet</h1>
        <p>Type the 13 groups of letters and numbers from your sheet. Spaces don't matter.</p>
        ${sheetInput()}
        <button class="btn main" data-act="recover">Unlock</button><button class="btn2" data-act="go" data-to="lock">Back</button></main>` },
    devices: { tab: 'more', draw: () => withMenu('Phones and tablets', 'phone', devicesHtml(), 'settings') },
    addDevice: { tab: 'more', draw: () => withMenu('Add a phone or tablet', 'phone', addDeviceHtml(), 'devices') },
    invite: { tab: 'more', draw: () => withMenu('Add a phone or tablet', 'phone', inviteHtml(), 'devices') },
    approve: { tab: 'more', draw: () => withMenu('Add this phone?', 'phone', approveHtml()) },
    approved: { tab: 'more', draw: () => withMenu('Added', 'phone', approvedHtml()) },
    helpAccept: { tab: 'more', draw: () => withMenu('A helper', 'help', helpAcceptHtml(), 'today') },
    testSheet: { tab: 'more', draw: () => withMenu('Test my recovery sheet', 'shield', testSheetHtml(), 'settings') },
    removeSheet: { tab: 'more', draw: () => withMenu('Remove a phone', 'phone', removeSheetHtml(), 'devices') },
  },
  taps,
};
