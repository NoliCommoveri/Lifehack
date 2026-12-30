// Lifehack's screens: the router. Each part of the app is one file under screens/ (Setup,
// Today, Work, Calendar, Contacts, Health, Money, Tithes, Records, Food, Settings, plus Photos
// and PDFs), and each one gives a `section` (see screens/ui.js): how it loads her information,
// its screens, its taps, and which taps change things. This file puts them together: it draws
// the screen she's on, sends each tap to its section, turns away changes on a helper's phone
// that's only looking, and holds everything that runs when the page opens.
// Built phase by phase (Phases 0 to 7); split into sections in the review fixes, Session 4.
import { holdFolds } from './core/backspot.js';
import { section as setup } from './screens/setup.js';
import { section as today } from './screens/today.js';
import { section as calendar } from './screens/calendar.js';
import { section as health } from './screens/health.js';
import { section as wellness } from './screens/wellness.js';
import { hvTyped } from './screens/wellness.js';
import { section as settings } from './screens/settings.js';
import { section as work } from './screens/work.js';
import { section as contacts } from './screens/contacts.js';
import { section as money } from './screens/money.js';
import { section as balances } from './screens/balances.js';
import { section as cash } from './screens/cash.js';
import { section as places } from './screens/places.js';
import { section as collection } from './screens/collection.js';
import { section as car } from './screens/car.js';
import { carTyped } from './screens/car.js';
import { section as feast } from './screens/feast.js';
import { feastTyped } from './screens/feast.js';
import { section as services } from './screens/services.js';
import { svcTyped } from './screens/services.js';
import { section as purchases } from './screens/purchases.js';
import { buyTyped } from './screens/purchases.js';
import { wcTyped } from './screens/money.js';
import { foundHtml as collFoundHtml, bucketListNow as collBucketList, tagSugHtml as collTagSug, collMergePicked, collTyped, scanFoundNow as collScanFound, importText as collImportText, giftRowsNow as collGiftRows, whoListNow as collWhoList } from './screens/collection.js';
import { section as tithes } from './screens/tithes.js';
import { budgetPicked, budgetTyped } from './screens/tithes.js';
import { section as records } from './screens/records.js';
import { section as people } from './screens/people.js';
import * as ppl from './core/people.js';
import { peopleTyped, peoplePicked } from './screens/people.js';
import { section as study } from './screens/study.js';
import { studyTyped } from './screens/study.js';
import { annivDupHtml, bdayWhoHtml, dessertForPicked, msSearchTyped } from './screens/records.js';
import { atmRestHtml } from './screens/money.js';
import { section as food } from './screens/food.js';
import { section as files } from './screens/files.js';
import { section as install } from './screens/install.js';
import { updateBlocks } from './screens/install.js';
import { router, st, root, set, toast, canEdit, VIEW_ONLY, render, today as todayIso } from './screens/ui.js';
import { backTap, lockDue } from './core/leaving.js';
import { stillHere } from './core/unlock.js';
import * as store from './core/store.js';
import { logProblem } from './screens/settings.js';
import { syncNow, lockNow, start, holdBack } from './screens/session.js';
import { breaksOn, saveWork, setBreak, shiftOn } from './screens/work.js';
import { afterAt } from './core/work.js';
import { pickContact, contactIo } from './screens/contacts.js';
import { contactViewInput, contactViewChange } from './screens/contactview.js';
import { labFoundHtml, labPicked } from './screens/health.js';
import { gSuggestHtml, recipeListHtml } from './screens/food.js';
import * as recipes from './core/recipes.js';
import { minutesToHHMM, hhmmToMinutes } from './core/dates.js';
import { bankKindPicked, bankTagPicked } from './screens/balances.js';

// Every section, in the order their information loads. Each file under screens/ has its
// screens, its taps and (most of them) how it loads her information; see screens/ui.js.
const sections = [setup, settings, today, work, calendar, contacts, people, health, wellness, money, balances, cash, places, collection, car, purchases, feast, services, tithes, records, study, food, files, install];
const screens = Object.assign({}, ...sections.map((s) => s.screens));
const taps = Object.assign({}, ...sections.map((s) => s.taps || {}));
const edits = new Set(sections.flatMap((s) => s.edits || []));
Object.assign(router, {
  sections,
  draw: () => screens[st.screen]?.draw() ?? '',
  tab: () => { const t = screens[st.screen]?.tab; return typeof t === 'function' ? t() : t ?? null; },
});

// ---------- taps ----------
holdFolds(root, () => st.screen);
root.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || st.busy) return;
  const act = b.dataset.act;
  if (updateBlocks() && act !== 'appUpdate') return; // only Update now, until the new version is in
  try {
    if (act === 'go') {
      if (b.dataset.to === 'pay') { st.payDraft = null; st.payBack = 0; }
      if (b.dataset.to === 'settings') st.dataUse = await store.dataUseThisMonth();
      // Add starts again at its first question, unless she's partway through it (as the prototype).
      if (b.dataset.to === 'add') { st.addDate = null; if (st.screen !== 'add' || !st.add || st.add.step === 5) st.add = { step: 0 }; }
      if (['contacts', 'bizContacts'].includes(b.dataset.to)) st.contactSearch = '';
      if (b.dataset.to === 'allPeople' && st.screen === 'people') st.ppSearch = '';
      if (b.dataset.htab) st.htab = b.dataset.htab;
      if (b.dataset.tab && b.dataset.to === 'balances') st.bankTab = b.dataset.tab; // Money at a glance: Owed on cards opens Cards
      if (b.dataset.mode) st.printMode = b.dataset.mode;
      if (st.screen === 'fileView' && st.fileView?.url) URL.revokeObjectURL(st.fileView.url);
      if (['reading', 'healthSetup', 'medEdit'].includes(st.screen)) { st.mdraft = null; st.gdraft = null; st.pad = ''; }
      return set({ screen: b.dataset.to, pin: '', msg: '', msgOk: false });
    }
    if (act === 'print') {
      // A printout can name the PDF it saves as ("Esther, class 2 quiz", "… answer key", Q3): the
      // page's title while printing, then back.
      const name = document.querySelector('[data-pdf]')?.dataset.pdf, was = document.title;
      if (name) { document.title = name; window.addEventListener('afterprint', () => { document.title = was; }, { once: true }); }
      return window.print();
    }
    if (act === 'noop') return;
    if (act === 'soon') return toast(`${b.dataset.what} comes in a later update.`);
    if (edits.has(act) && !canEdit()) return toast(VIEW_ONLY);
    if (taps[act]) return await taps[act](b, act);
    for (const s of sections) if (s.act && await s.act(act, b)) return;
  } catch (err) {
    console.error(err);
    if (err.name === 'NotAllowedError') return toast('Fingerprint was cancelled. You can use your PIN.');
    logProblem(err.message);
    toast('Something went wrong: ' + err.message);
  }
});

// ---------- what runs when the page opens ----------
window.addEventListener('error', (e) => logProblem(e.message));
window.addEventListener('unhandledrejection', (e) => logProblem(e.reason?.message || String(e.reason)));
// Leaving and coming back: Lifehack locks once she's been away longer than her Lock Lifehack after
// choice (Settings). The time she left is kept on the phone too, in case the phone closes
// Lifehack meanwhile (unlock.js, staying open).
let left = { leftAt: Date.now(), leftDay: '' };
const noteHere = () => { left = { leftAt: Date.now(), leftDay: todayIso() }; if (store.isUnlocked()) stillHere({ now: left.leftAt, today: left.leftDay }).catch(() => {}); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { noteHere(); syncNow(); return; } // upload when hidden (Fix 5)
  if (store.isUnlocked() && left.leftDay && lockDue({ after: st.lockAfter, ...left, now: Date.now(), today: todayIso() })) lockNow();
});
// While she's using it, sync once a minute too, so her other phones keep up.
setInterval(() => { if (!document.hidden) { syncNow(); noteHere(); } }, 60 * 1000);
// Her phone's Back button (Jen, Dec 2): back a screen, never out of Lifehack from Today.
// A night-before reminder opens its day with …/#plan= or #svc= (session.js): that isn't Back.
window.addEventListener('popstate', () => {
  if (!store.isUnlocked()) return; // locked: Back closes Lifehack, as before
  if (/(plan|svc)=\d/.test(location.hash)) return; // a reminder opening a day
  backTap(root, st.screen)?.click();
  holdBack();
});
// Breaks and lunch (Work → Breaks and lunch): drag one along the bar (5-minute steps). Only that
// day changes; a day she hasn't changed uses the day before's.
let drag = null;
root.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-drag]'); if (!b || !canEdit()) return;
  const bar = b.parentElement, i = Number(b.dataset.drag), bl = breaksOn(bar.dataset.day);
  drag = { b, i, day: bar.dataset.day, len: bl[i].len, x: e.clientX, w: bar.getBoundingClientRect().width, span: Number(bar.dataset.span), after: bl[i].after, moved: false, now: null };
  b.setPointerCapture?.(e.pointerId);
});
root.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (Math.abs(dx) > 6) drag.moved = true;
  if (!drag.moved) return;
  drag.now = Math.max(0, Math.min(drag.span - drag.len, Math.round((drag.after + (dx / drag.w) * drag.span) / 5) * 5));
  drag.b.style.left = `${((drag.now + drag.len / 2) / drag.span) * 100}%`;
});
const dragEnd = async () => {
  if (!drag) return;
  const d0 = drag; drag = null;
  if (d0.moved && d0.now != null && d0.now !== d0.after) await setBreak(d0.day, d0.i, { after: d0.now });
  render();
};
root.addEventListener('pointerup', dragEnd);
root.addEventListener('pointercancel', dragEnd);
// Typed text is kept as she types, so a message or re-render doesn't erase it.
root.addEventListener('input', (e) => {
  if (studyTyped(e)) return; // Bible study: a sermon, a speaker, a congregation, Speakers' search
  if (carTyped(e)) return; // Car: its details, Log service, a reminder
  if (svcTyped(e)) return; // Services: her usual times, Add a service
  if (feastTyped(e)) return; // Holy Days: the Feast trip's forms
  if (contactViewInput(e, contactIo)) return; // Contacts: the search, the contact form and the family form
  if (peopleTyped(e)) return; // People: Find someone, and a person's form
  if (hvTyped(e)) return; // Health: a check-in's note and time, the print's days
  if (buyTyped(e)) return; // Big purchases: the form and its search
  if (budgetTyped(e)) return; // Tithes: the Feast budget's sliders and boxes
  if (collTyped(e)) return; // My Collection: Add something, Change bucket, and Scan's numbers
  if (wcTyped(e)) return; // Which card should I use?: the amount and everyday spending
  if (e.target.id === 'rk') st.rkText = e.target.value;
  if (e.target.id === 'tcDue') (st.tcalc ||= {})[e.target.dataset.p] = e.target.value; // Tithes calculator: her own tithe due
  if (e.target.id === 'code') st.codeText = e.target.value;
  if (e.target.id === 'bankToken') st.bankToken = e.target.value;
  if (e.target.id === 'bankGroupName') st.bankGroupText = e.target.value;
  if (e.target.id === 'bankLimit') st.bankLimitText = e.target.value;
  if (e.target.id === 'title' && st.draft) st.draft.title = e.target.value;
  if (e.target.id === 'notes' && st.draft) st.draft.notes = e.target.value;
  if (e.target.id === 'evplace' && st.draft) st.draft.place = e.target.value;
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
  if (e.target.dataset.envf && st.envDraft) st.envDraft[e.target.dataset.envf] = e.target.value;
  if (e.target.dataset.mvf && st.envMv) st.envMv[e.target.dataset.mvf] = e.target.value; // an envelope line: when, note
  if (e.target.dataset.ckf && st.ckDraft) st.ckDraft[e.target.dataset.ckf] = e.target.value; // a check: to, number, when, note
  if (e.target.dataset.bpf && st.bpay) st.bpay[e.target.dataset.bpf] = e.target.value; // Mark paid by check: its number
  if (e.target.dataset.pef && st.payEdit) st.payEdit[e.target.dataset.pef] = e.target.value; // Change a payment: amount, Paid on
  if (e.target.dataset.atmf && st.atm) { // ATM cash (session 6b): an envelope's amount, or the note
    if (e.target.dataset.atmf === 'note') st.atm.note = e.target.value; else st.atm.amounts[e.target.dataset.atmf] = e.target.value;
    const rest = document.getElementById('atmRest'); if (rest) rest.innerHTML = atmRestHtml();
  }
  if (e.target.dataset.tckf && st.tcCheck) st.tcCheck[e.target.dataset.tckf] = e.target.value; // First tithe by check: its number
  if (e.target.dataset.tsf && st.tstart) st.tstart[e.target.dataset.tsf] = e.target.value;
  if (e.target.dataset.tef && st.texp) st.texp[e.target.dataset.tef] = e.target.value;
  if (e.target.dataset.tcf && st.tcat) st.tcat[e.target.dataset.tcf] = e.target.value;
  if (e.target.id === 'poOwn' && st.po) st.po.own = e.target.value.replace(/[^\d.]/g, '');
  // Days and times she picked for something done earlier (Jen, Nov 30), kept while the keypad redraws the screen.
  if (['tcOn', 'tMoveOn', 'readDate', 'readTime', 'fillDate'].includes(e.target.id)) st[e.target.id] = e.target.value;
  if (e.target.id === 'texpOn' && st.texp) st.texp.date = e.target.value;
  if (e.target.id === 'tcCkOn' && st.tcCheck) st.tcCheck.on = e.target.value;
  const ds = e.target.dataset;
  if (e.target.id === 'msSearch') return msSearchTyped(e.target.value); // Birthdays and milestones: filter as she types
  if (ds.nf && st.anniv && e.target.type !== 'date') { st.anniv[ds.nf] = e.target.value; if (ds.nf === 'newName') { const box = document.getElementById('annivDup'); if (box) box.innerHTML = annivDupHtml(); } } // an anniversary's own words
  if (ds.yf && st.bday && e.target.type !== 'date') st.bday[ds.yf] = e.target.value;
  // A birthday's name: people in People with the same name come first under Who is this?
  if (['first', 'middle', 'last'].includes(ds.yf) && st.bday) { const box = document.getElementById('bdayWho'); if (box) box.innerHTML = bdayWhoHtml(); }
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
  // My Collection: the search boxes and + New tag's contact suggestions update as she types.
  if (e.target.id === 'cWhoGiven' || e.target.id === 'cWhoLent') { const w = e.target.id === 'cWhoLent' ? 'lent' : 'given'; st.cWhoQ = { ...(st.cWhoQ || {}), [w]: e.target.value }; const box = document.getElementById(e.target.id + 'List'); if (box) box.innerHTML = collWhoList(w); }
  if (e.target.id === 'cGiftFind') { st.cGiftQ = e.target.value; const box = document.getElementById('cGiftList'); if (box) box.innerHTML = collGiftRows(); }
  if (e.target.id === 'cSearch') { st.cSearch = e.target.value; const box = document.getElementById('cFound'); if (box) box.innerHTML = collFoundHtml(); }
  if (e.target.id === 'cScanFind') { st.cScanFind = e.target.value; const box = document.getElementById('cScanFound'); if (box) box.innerHTML = collScanFound(); }
  if (e.target.id === 'cImportText' && st.cImp) st.cImp.text = e.target.value;
  if (e.target.id === 'cbSearch') { st.cbSearch = e.target.value; const box = document.getElementById('cbList'); if (box) box.innerHTML = collBucketList(); }
  if (e.target.id === 'cTagText') { st.cTagText = e.target.value; const box = document.getElementById('cTagSug'); if (box) box.innerHTML = collTagSug(); }
});
// Add many at once: pasting the list (Jen, Dec 2). The phone's own paste into a box takes minutes
// for a list of thousands of short lines and freezes it, so Lifehack takes the pasted text itself
// and puts it in the box at once.
root.addEventListener('paste', (e) => {
  if (e.target.id !== 'cImportText' || !st.cImp) return;
  const text = e.clipboardData?.getData('text');
  if (!text) return;
  e.preventDefault();
  e.target.value = text; st.cImp.text = text;
});
// Add many at once: the file Claude sent, picked on the phone (Jen, Dec 2). The file box is listened
// to directly from the moment she taps it, so the file she picks is read even if the screen was
// redrawn while the phone's file picker was open; a file that can't be read says so.
root.addEventListener('click', (e) => {
  const f = e.target.id === 'cImportFile' ? e.target : null;
  if (!f || f.dataset.hooked) return;
  f.dataset.hooked = '1';
  f.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    if (!canEdit()) return toast(VIEW_ONLY);
    toast('Reading the file…');
    let text;
    try { text = await file.text(); } catch { return toast('That file couldn’t be opened. Copy the list from Claude and paste it instead.'); }
    collImportText(text);
  });
});
// Enter in Add an item adds it, like tapping Add.
root.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'gItem') { e.preventDefault(); root.querySelector('[data-act="gAdd"]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'dForNew') { e.preventDefault(); root.querySelector('[data-act="dessertForUse"]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'bankGroupName') { e.preventDefault(); root.querySelector('[data-act="bankGroupSave"]')?.click(); }
});
// Time pickers (selects) report through 'change'.
root.addEventListener('change', async (e) => {
  if (budgetPicked(e)) return;
  const id = e.target.id;
  if (st.draft && (id === 'evdate' || id === 'evtime' || id === 'evremind')) {
    if (id === 'evdate') st.draft.date = e.target.value;
    if (id === 'evtime') st.draft.time = e.target.value;
    if (id === 'evremind') st.draft.remind = e.target.value === '' ? null : Number(e.target.value);
    return render();
  }
  if (labPicked(id, e.target.value)) return;
  if (await dessertForPicked(id, e.target.value)) return;
  if (id === 'bankKind') return bankKindPicked(e.target.dataset.id, e.target.value);
  if (id === 'cTagMerge') return collMergePicked(e.target.dataset.id, e.target.value);
  // Add many at once: the file Claude sent, picked on the phone (Jen, Dec 2).
  if (id === 'annivWhoMore' && st.anniv && e.target.value) { const x = st.anniv; if (!x.people.includes(e.target.value)) x.people = [...x.people, e.target.value].slice(x.newOpen ? -1 : -2); return render(); }
  if (e.target.type === 'date' && e.target.dataset.nf && st.anniv) { st.anniv[e.target.dataset.nf] = e.target.value; return render(); }
  if (id === 'bdayWhoMore' && st.bday && e.target.value) { const p = (st.people || []).find((x) => x.id === e.target.value); st.bday.pick = e.target.value; if (p) Object.assign(st.bday, { first: p.data.first ?? p.data.name ?? '', middle: p.data.middle || '', last: p.data.last || '' }); return render(); }
  if (id === 'bankTag') return bankTagPicked(e.target.dataset.id, e.target.value);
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
  if (id === 'tcDue') return render(); // the First and Second cards follow her number
  // Breaks and lunch: a typed start time (5-minute steps) or a length, for that day only.
  if ((e.target.dataset.bt != null || e.target.dataset.bl != null) && canEdit()) {
    const ds0 = e.target.dataset, day = ds0.day, bl = breaksOn(day);
    if (ds0.bt != null) {
      const after = afterAt(shiftOn(day), e.target.value, bl[Number(ds0.bt)].len);
      if (after == null) { toast('That time is outside work that day.'); return render(); }
      await setBreak(day, Number(ds0.bt), { after }); return render();
    }
    await setBreak(day, Number(ds0.bl), { len: Number(e.target.value) }); return render();
  }
  const ds = e.target.dataset;
  if (e.target.type === 'date' && ((ds.yf && st.bday) || (ds.lf && st.lab) || (ds.df6 && st.dlog))) {
    const o = ds.yf ? st.bday : ds.lf ? st.lab : st.dlog;
    o[ds.yf || ds.lf || ds.df6] = e.target.value;
    return render();
  }
  if (contactViewChange(e, contactIo)) return; // Contacts: the form's dropdowns and the text-messages box
  if (peoplePicked(e)) return; // People: Relationship to you, and Same person as…
  if (st.moveDraft && (id === 'movedate' || id === 'movetime')) {
    st.moveDraft[id === 'movedate' ? 'date' : 'time'] = e.target.value;
    return render();
  }
  const pd = e.target.closest('[data-act="payDay"]');
  if (pd) { const v = Number(pd.value); if (pd.dataset.i === 'm') st.payDraft.day = v; else st.payDraft.days[Number(pd.dataset.i)] = v; return render(); }
  const el = e.target.closest('[data-act="presetTime"]');
  if (!el) return;
  const p = st.work.presets.find((x) => x.id === st.editPreset);
  // Typed times keep to 5-minute steps (Jen, Nov 29).
  p[el.dataset.field] = /^\d{1,2}:\d{2}$/.test(el.value) ? minutesToHHMM(Math.round(hhmmToMinutes(el.value) / 5) * 5) : '';
  await saveWork(); render();
});
start();
