// The install (Fix 16, 18): the copy of Lifehack on her phone (public/sw.js), the
// "New version ready · Update" bar on Today, and Add to home screen (Today, once, and Settings).
// Part of the screens (public/js/app.js is the router).
//
// Nothing here is kept in `st`: locking clears that, and a new version that's ready, or Chrome's
// offer to add Lifehack to the home screen, should still be there after she unlocks.
import * as store from '../core/store.js';
import { icon } from '../icons.js';
import { APP_VERSION } from '../config.js';
import { render, router, st, toast } from './ui.js';

let waiting = null;     // a new version, copied and ready
let offer = null;       // Chrome's Add to home screen, when it offers it
let updating = false;   // she tapped Update
let later = false;      // she tapped Not now on Today's card
let added = false;      // she added it just now (Chrome only opens it from there next time)
let reg = null;         // this page's service worker registration
let mustUpdate = false; // a newer Lifehack is out: nothing else can be tapped until it's in (Jen, Dec 1)
const standalone = () => added || !!globalThis.matchMedia?.('(display-mode: standalone)').matches;
const redraw = () => { if (st.screen === 'today' || st.screen === 'settings') render(); };

export function startInstall() {
  router.overlay = overlay;
  store.getMeta('installLater').then((v) => { later = !!v; }).catch(() => {});
  const sw = globalThis.navigator?.serviceWorker;
  if (!sw) return;
  sw.register('/sw.js').then((r) => {
    reg = r;
    // A new version counts once it's fully copied, and only on a phone already using a copy
    // (the very first copy starts by itself; there's nothing to update).
    const watch = (w) => {
      if (!w) return;
      const check = () => { if (w.state === 'installed' && sw.controller) { waiting = w; redraw(); } };
      check(); w.addEventListener('statechange', check);
    };
    watch(reg.waiting); watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    // Look for a new version whenever she comes back to Lifehack, and every hour while it's open.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
  }).catch(() => {});
  sw.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  // The new version has started (sw.js reopenAll): say so, then reopen now if Lifehack is locked
  // or updating, else cover every screen with "Lifehack needs to update" (Jen, Dec 1).
  sw.addEventListener('message', (e) => {
    if (e.data?.type !== 'newVersion') return;
    e.ports?.[0]?.postMessage('ok');
    if (st.screen === 'lock' || st.screen === 'updating') return location.reload();
    forceUpdate();
  });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; redraw(); });
  window.addEventListener('appinstalled', () => { offer = null; added = true; redraw(); });
}

// Before Dec 1, a "New version ready" bar on Today she could leave. Now nothing: the popup below.
export const updateBarHtml = () => '';

// ---------- the update she can't skip (Jen, Dec 1) ----------
// A Lifehack older than the newest may not know what a newer one saved, so it never keeps
// running: before the lock screen it updates first, and while she's using it the popup covers
// every screen with one button. The server turns an older version's saves down meanwhile, so
// they wait on the phone until it has updated; nothing is lost.
export const isNewer = (v, mine = APP_VERSION) => {
  const a = String(v).split('.').map(Number), b = String(mine).split('.').map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  return false;
};
// Before the lock screen: is there a newer Lifehack? With no signal it opens as it is (nothing
// syncs then, so nothing can be saved over); online it updates first.
export async function needsUpdate() {
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch('/api/version', { cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    const v = res.ok ? (await res.json()).version : '';
    return !!v && isNewer(v);
  } catch { return false; }
}
let stuck = null;
// Fetch the new version; sw.js starts it and this page reopens (the message above).
export function getUpdate() {
  mustUpdate = true;
  if (waiting) { updating = true; waiting.postMessage({ type: 'update' }); }
  reg?.update().catch(() => {});
  clearTimeout(stuck);
  stuck = setTimeout(() => { st.updateStuck = true; render(); }, 60 * 1000);
}
export function forceUpdate() {
  if (mustUpdate) return;
  getUpdate();
  render();
}
export const updatingHtml = () => `<main class="screen center"><p class="big">Lifehack</p><h1>Updating Lifehack…</h1>
  <p>There's a new version. It takes a moment, then you unlock Lifehack as usual.</p>
  ${st.updateStuck ? `<p class="bad">Lifehack can't update right now. Check your Wi-Fi or signal.</p>
  <button class="btn main" data-act="appUpdate">Try again</button>` : ''}</main>`;
export const updatePopupHtml = () => `<div class="popwrap" role="dialog" aria-modal="true" aria-labelledby="updTitle"><section class="card stack">
  <h2 id="updTitle" style="margin:0">Lifehack needs to update</h2>
  <p style="margin:0">A new version is ready. Lifehack reopens, and you unlock it again. Everything you saved stays.</p>
  ${st.updateStuck ? '<p class="bad" style="margin:0">Lifehack can\'t update right now. Check your Wi-Fi or signal.</p>' : ''}
  <button class="btn main" data-act="appUpdate">Update now</button></section></div>`;
// Drawn over whatever screen is open (ui.js render, set in startInstall); taps behind it do nothing (app.js).
const overlay = () => (mustUpdate && st.screen !== 'updating' ? updatePopupHtml() : '');
export const updateBlocks = () => mustUpdate;

// On Today until she adds it or taps Not now. Only when Chrome offers it, so the button works.
export function installCardHtml() {
  if (!offer || later || standalone()) return '';
  return `<section class="card stack installcard"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:0.6rem"><img src="icons/icon-192.png" alt="" width="48" height="48" style="flex:none;width:48px;height:48px;border-radius:12px">
      <div><strong>Put Lifehack on your home screen</strong><div class="muted">It opens with one tap, even with no signal.</div></div></div>
    <div class="row"><button class="btn" data-act="installApp">Add to home screen</button><button class="btn2" data-act="installLater">Not now</button></div></section>`;
}

// Settings → Home screen.
export function installSettingsHtml() {
  const body = standalone()
    ? '<div>Lifehack is on your home screen.</div><p class="small muted">It opens from there with one tap, even with no signal.</p>'
    : offer
      ? '<button class="btn2" data-act="installApp">Add to home screen</button><p class="small muted">Then Lifehack opens with one tap, even with no signal.</p>'
      : `<div>In Chrome, tap the three dots ${icon('dots', 20)} at the top right, then <strong>Add to home screen</strong>.</div><p class="small muted">If Lifehack is already on your home screen, open it from there. It works even with no signal.</p>`;
  return `<section class="card stack"><p class="label">Home screen</p>${body}</section>`;
}

const taps = {
  appUpdate: async () => {
    st.updateStuck = false;
    getUpdate();
    render();
    // If the new version is already running here, reopening is all it takes; if it's still
    // coming, Lifehack opens to "Updating Lifehack…" again and waits for it.
    setTimeout(() => location.reload(), 4000);
  },
  installApp: async () => {
    if (!offer) return toast('In Chrome, tap the three dots at the top right, then Add to home screen.');
    const o = offer; offer = null;
    await o.prompt();
    const { outcome } = await o.userChoice;
    if (outcome === 'accepted') { added = true; toast('Lifehack is on your home screen.'); }
    render();
  },
  installLater: async () => { later = true; await store.setMeta('installLater', true); render(); },
};

export const section = { screens: { updating: { draw: () => updatingHtml() } }, taps };
