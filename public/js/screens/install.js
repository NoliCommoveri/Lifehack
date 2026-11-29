// The install (Fix 16, 18): the copy of Lifehack on her phone (public/sw.js), the
// "New version ready · Update" bar on Today, and Add to home screen (Today, once, and Settings).
// Part of the screens (public/js/app.js is the router).
//
// Nothing here is kept in `st`: locking clears that, and a new version that's ready, or Chrome's
// offer to add Lifehack to the home screen, should still be there after she unlocks.
import * as store from '../core/store.js';
import { icon } from '../icons.js';
import { render, st, toast } from './ui.js';

let waiting = null;     // a new version, copied and ready
let offer = null;       // Chrome's Add to home screen, when it offers it
let updating = false;   // she tapped Update
let later = false;      // she tapped Not now on Today's card
let added = false;      // she added it just now (Chrome only opens it from there next time)
const standalone = () => added || !!globalThis.matchMedia?.('(display-mode: standalone)').matches;
const redraw = () => { if (st.screen === 'today' || st.screen === 'settings') render(); };

export function startInstall() {
  store.getMeta('installLater').then((v) => { later = !!v; }).catch(() => {});
  const sw = globalThis.navigator?.serviceWorker;
  if (!sw) return;
  sw.register('/sw.js').then((reg) => {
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
  // Only her Update tap reopens Lifehack, never a switch she didn't ask for.
  sw.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; redraw(); });
  window.addEventListener('appinstalled', () => { offer = null; added = true; redraw(); });
}

// Top of Today.
export function updateBarHtml() {
  if (!waiting) return '';
  return `<section class="card note updatebar"><div><strong>New version ready</strong><div class="small">Lifehack reopens, and you unlock it again.</div></div>
    <button class="btn" data-act="appUpdate">Update</button></section>`;
}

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
    if (!waiting) return;
    updating = true;
    waiting.postMessage({ type: 'update' });
    setTimeout(() => location.reload(), 4000); // in case Chrome never says it switched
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

export const section = { screens: {}, taps };
