// Shared by every screen: the state, drawing, the bar and menu, toasts, Undo, who may change things.
//
// Each section file (screens/*.js) ends with `export const section = { … }`:
//   load    her information for that section, from this phone. Runs at unlock and again after
//           a sync brings changes (session.js loadAll), so nothing on screen is older than the
//           server.
//   screens { name: { draw, tab } }: draw returns the screen's HTML; tab is the bottom tab lit
//           while it shows ('today', 'calendar', 'add', 'health', 'more'), or a function for
//           a screen that's under different tabs depending on where she came from.
//   taps    { name: (button, name) => … }: taps handled by name.
//   act     (name, button) => true when it handled the tap: the section's other taps.
//   edits   the taps that change her information. A helper's phone that's only looking gets
//           "Tap Make changes first" for these, from the router, before the section sees them.
// tests/screens.test.js checks that every screen, button and loader is covered.
import { backSpot } from '../core/backspot.js';
import { shortDate, formatTime, todayIn, addDays } from '../core/dates.js';
import { DEFAULT_HOME } from '../config.js';
import { icon } from '../icons.js';
import * as store from '../core/store.js';
import { BAD_INVITE } from './setup.js';
import { helperBarHtml } from './settings.js';
import { t12 } from './today.js';
export const root = document.getElementById('app');
export const st = { screen: 'loading', pin: '', pinFirst: '', msg: '', recoveryText: '', settings: null, key: null, busy: false, lockPin: false };
export const ST_START = { ...st }; // as the app opens: locking goes back to this (lockNow)

// The router (app.js) fills this in: how to draw the screen she's on, which bottom tab it's
// under, and every section, in the order they load.
export const router = { draw: () => '', tab: () => null, overlay: () => '', sections: [] };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const set = (patch) => {
  const moved = patch.screen && patch.screen !== st.screen;
  if (moved) stopPoll();
  if ('msg' in patch && !('msgOk' in patch)) patch.msgOk = false; // messages are problems unless marked ok
  const from = st.screen, y = window.scrollY || 0;
  Object.assign(st, patch); render();
  if (moved) window.scrollTo(0, backSpot(backMemo, from, st.screen, y)); // a new screen starts at the top; Back returns to where she was
};
const backMemo = [];
// Asking the server again every few seconds while a screen waits (pairing).
let pollTimer = null;
export function poll(fn, ms = 3000) {
  stopPoll();
  const tick = async () => { await fn(); if (pollTimer !== null) pollTimer = setTimeout(tick, ms); };
  pollTimer = setTimeout(tick, ms);
}
export function stopPoll() { clearTimeout(pollTimer); pollTimer = null; }
// Runs a server step with the buttons held, so a double tap can't do it twice.
export async function busy(fn) {
  st.busy = true; render();
  try { return await fn(); } finally { st.busy = false; render(); }
}
// Plain words for what went wrong talking to the server.
export function serverError(e) {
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
export const when = (ms) => {
  const t = new Date(ms).toLocaleString('en-CA', { timeZone: zone(), year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const [, iso, hhmm] = /^(\d{4}-\d{2}-\d{2}),? (\d{2}:\d{2})/.exec(t);
  return `${shortDate(iso)}, ${formatTime(hhmm)}`;
};
export const sixDigits = (code) => code.slice(0, 3) + ' ' + code.slice(3);
export function toast(text) {
  // One at a time, as the prototype: a new message replaces the last one.
  for (const old of document.querySelectorAll?.('.toast') || []) old.remove();
  const t = document.createElement('div');
  t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3500);
}
// ---------- screens ----------
// Her time zone: from settings once unlocked; before that, the copy kept on this phone.
export function zone() { return st.settings?.home?.timeZone || st.homeTz || DEFAULT_HOME.timeZone; }
export function today() { return todayIn(zone()); }
// Header bar, the screen, and the 5-button menu (Today · Calendar · Add · Health · More).
// No menu until setup is finished, so she can't tap away halfway (Session 5 step 27).
export function withMenu(title, ic, inner, backTo) {
  const tab = (id, label, name) => {
    const on = router.tab() === id;
    return id === 'add'
      ? `<button class="addbtn" data-act="go" data-to="add" ${on ? 'aria-current="page"' : ''}><span class="disc">${icon('plus', 26)}</span>${label}</button>`
      : `<button data-act="go" data-to="${id}" ${on ? 'aria-current="page"' : ''}><span class="slot">${icon(name, 26)}</span>${label}</button>`;
  };
  const lead = backTo ? `<button class="barbtn plain" data-act="go" data-to="${backTo}" aria-label="Back">${icon('back', 28)}</button>` : icon(ic, 26);
  return `<header class="bar">${lead}<h1>${esc(title)}</h1><button class="barbtn" data-act="help">${icon('help', 22)}Help</button></header>
    ${helperBarHtml()}${inner}${st.firstRun ? '' : `<nav class="menu noprint" aria-label="Main">${tab('today', 'Today', 'home')}${tab('calendar', 'Calendar', 'calendar')}${tab('add', 'Add')}${tab('health', 'Health', 'heart')}${tab('more', 'More', 'grid')}</nav>`}`;
}
export const shortDay = shortDate;
export function render() {
  const focusAct = document.activeElement?.dataset?.act;
  root.innerHTML = router.draw() + (router.overlay?.() || '');
  if (st.undo && store.isUnlocked()) root.insertAdjacentHTML('beforeend', `<div class="undo" role="status"><span>${esc(st.undo.text)}</span><button data-act="undo">Undo</button></div>`);
  if (focusAct) root.querySelector(`[data-act="${focusAct}"]`)?.focus();
}
// Is she typing in a box on this screen right now?
export function typing() {
  const a = document.activeElement;
  return !!a && a !== document.body && root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
}
// Something came in by itself (a bank check): the screen is drawn again, but never while she's
// typing. Then it's owed, and drawn after a later sync (session.js), if she's still on that screen.
let owed = '';
export function renderLate() { if (typing()) owe(); else render(); }
export const owe = () => { owed = st.screen; };
export const takeOwed = () => { const mine = owed === st.screen; owed = ''; return mine; };
// Draws a screen's page again around one part of it (`keep`, a search box and what's typed in it),
// which is never touched, so what she typed, her cursor and her place all stay. False: it can't
// (that part is gone, or she's typing in another box on the page), and nothing changed.
export function drawAround(html, keep) {
  const page = root.querySelector('main.screen'), stay = page?.querySelector(keep), a = document.activeElement;
  if (!stay || (typing() && !stay.contains(a))) return false;
  const t = document.createElement('template');
  t.innerHTML = html;
  const next = t.content.querySelector('main.screen'), spot = next?.querySelector(keep);
  if (!spot || stay.parentNode !== page || spot.parentNode !== next) return false;
  const nodes = [...next.childNodes], i = nodes.indexOf(spot);
  for (const n of [...page.childNodes]) if (n !== stay) n.remove();
  stay.before(...nodes.slice(0, i)); stay.after(...nodes.slice(i + 1));
  return true;
}
// A short "Undo" bar after done, cancelled, moved and deleted, instead of "Are you sure?"
// `files`: photos or reports of something deleted. They stay until the Undo is gone (it times
// out, another Undo replaces it, or the phone locks), then they're removed (Session 3 step 13).
// They're listed on the phone meanwhile, so a phone closed during the Undo removes them next time.
export function offerUndo(text, fn, { files = [] } = {}) {
  dropUndo();
  st.undo = { text, fn, files };
  if (files.length) store.holdFiles(files);
  // Only the bar goes: drawing the screen again would lose what she's typing (Jen, Dec 27).
  st.undoT = setTimeout(() => { dropUndo(); root.querySelector('.undo')?.remove(); }, 7000);
  render();
}
// The Undo bar goes without being used: its photos are removed.
export function dropUndo() {
  clearTimeout(st.undoT);
  const u = st.undo;
  st.undo = null;
  if (u?.files?.length) store.releaseFiles(u.files, { remove: true });
}
export function dayLabel(iso) {
  const t = today();
  if (iso === t) return 'Today';
  if (iso === addDays(t, 1)) return 'Tomorrow';
  if (iso === addDays(t, -1)) return 'Yesterday';
  return shortDay(iso);
}
// The same, inside a sentence: "today", "tomorrow", or "Wed, Dec 9".
export const dayInText = (iso) => { const l = dayLabel(iso); return /^(Today|Tomorrow|Yesterday)$/.test(l) ? l.toLowerCase() : l; };
export const whenText = (o) => (o.time ? t12(o.time) : 'All day');
// ---------- Phase 3: helper edits and the activity list (Fix 7) ----------
// A helper's phone opens looking only, so nothing changes by accident. "Make changes" turns
// editing on until it locks. Every change it saves is listed on her phone in Settings → Activity.
// That's a safety catch, not a lock: a helper phone holds the key (Fix 7).
export const VIEW_ONLY = 'This phone is looking only. Tap Make changes at the top first.';
export const canEdit = () => !st.helper || !!st.editing;
