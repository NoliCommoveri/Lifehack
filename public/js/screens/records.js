// Birthdays, Bible study, expenses on calendar items, desserts.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import * as desserts from '../core/desserts.js';
import * as birthdays from '../core/birthdays.js';
import { icon } from '../icons.js';
import * as bible from '../core/bible.js';
import * as expenses from '../core/expenses.js';
import * as tithes from '../core/tithes.js';
import { daysBetween, addDays } from '../core/dates.js';
import * as photos from '../core/photos.js';
import { canEdit, dayInText, dayLabel, esc, offerUndo, render, set, shortDay, st, toast, today } from './ui.js';
import { addFile, fileBtn, openFile } from './files.js';
import { usd2 } from './money.js';
import { holyName } from './tithes.js';
import { evById, mdyShort } from './calendar.js';
import { dessertLinks, recipeById } from './food.js';
import { remindersChanged } from './settings.js';
import { contactName } from './health.js';
import { withMenu } from './ui.js';
import * as contactsCore from '../core/contacts.js';
import { contactsNamed } from '../core/collection.js';
import { giftsHtml } from './collection.js';
import { addMove, removeMove, restoreMove, allEnvelopes, paidWithHtml, envAmount } from './cash.js';
import { spendFrom } from '../core/cash.js';
// ---------- Phase 6: records and extras ----------
// Birthdays, Bible study, medical history (doctors, past surgeries, visits), lab results,
// expenses on calendar items with receipt photos, Money → Spending by event, and desserts.
export async function loadRecords() {
  st.bdays = await store.all('birthdays');
  st.bibleMarks = {};
  for (const r of await store.all('bible')) st.bibleMarks[r.data.book] = r.data;
  st.expenses = await store.all('expenses');
  const dl = (await store.get(DESSERTS_ID))?.data;
  st.dessertList = dl?.names || null;
  st.dessertLinks = dl?.links || {};
  st.deliveries = await store.all('dessert_deliveries');
}
const DESSERTS_ID = 'desserts-list';
const newBday = (back) => ({ id: null, name: '', date: '', remind: { ...birthdays.DEFAULT_REMIND }, contactId: null, newContact: false, phone: '', back });
const dessertNames = () => st.dessertList || desserts.DEFAULT_DESSERTS;
// ---- Birthdays ----
export function bdaysOn(iso) { return birthdays.birthdaysOn(st.bdays || [], iso); }
export function bdayEvRow(iso, b, showDay = false) {
  return `<button class="evrow" data-act="bdayOpen" data-id="${esc(b.id)}"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Birthday</span>
    <span class="what">${esc(b.name)}’s birthday<div class="muted small" style="font-weight:400">${esc(birthdays.turnsText(b.turns))}</div></span><span class="chev">${icon('chevron')}</span></button>`;
}
export function birthdaysHtml() {
  const list = birthdays.upcoming(st.bdays || [], today());
  return `<main class="screen">
    ${list.length ? `<section class="card">${list.map((r) => `<button class="evrow" data-act="bdayOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}<div class="muted small" style="font-weight:400">${esc(shortDay(r.next.date))} · turns ${r.next.turns}</div></span><span class="muted" style="white-space:nowrap">${esc(birthdays.inDaysText(r.next.days))}</span><span class="chev">${icon('chevron')}</span></button>`).join('')}</section>`
      : '<section class="card"><p class="muted" style="margin:0">No birthdays yet. Add each one once, with the year they were born, and Lifehack shows it every year with the age they turn.</p></section>'}
    ${canEdit() ? `<button class="btn main" data-act="bdayNew">${icon('plus', 24)} Add a birthday</button>` : ''}
    <p class="muted small">Birthdays show on the calendar every year, with the age they turn. Reminders come as phone notifications${st.remindersOn ? '' : ' once reminders are on (More → Settings → Reminders)'}.</p></main>`;
}
// A birthday's own page (session 5): when it is, who it is, and the gifts she keeps for them.
export function bdayHtml() {
  const r = (st.bdays || []).find((x) => x.id === st.bdayId);
  if (!r) return '<main class="screen"><p>That birthday was deleted.</p><button class="btn2" data-act="go" data-to="birthdays">Back</button></main>';
  const n = birthdays.nextBirthday(r.data, today()), k = (st.contacts || []).find((x) => x.id === r.data.contactId);
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${esc(shortDay(n.date))}</strong> · turns ${n.turns}</p><p class="muted" style="margin:0">${esc(birthdays.inDaysText(n.days ?? daysBetween(today(), n.date)))}</p>
      ${k ? `<button class="btn2" data-act="openContact" data-id="${esc(k.id)}">${icon('phone', 20)} ${esc(k.data.name)} in your contacts</button>` : ''}</section>
    ${giftsHtml(k ? k.id : null, 'bday')}
    ${canEdit() ? '<button class="btn2" data-act="bdayChange">Change this birthday</button>' : ''}
    <button class="btn2" data-act="go" data-to="birthdays">Back</button></main>`;
}
// "Who is this?" on the birthday form (Jen, Nov 30): her contacts, the ones with the same name
// first, or + New contact, which adds the contact and the birthday with one Save.
export function bdayWhoHtml() {
  const d = st.bday, all = (st.contacts || []).filter((x) => x.data.name);
  const same = contactsNamed(all, d.name), picked = all.find((x) => x.id === d.contactId);
  const people = all.filter((x) => x.data.kind === 'person' && !same.includes(x)).sort((a, b) => a.data.name.localeCompare(b.data.name));
  const top = [...same, ...people].slice(0, 6);
  if (picked && !top.includes(picked)) top.unshift(picked);
  const rest = all.filter((x) => !top.includes(x)).sort((a, b) => a.data.name.localeCompare(b.data.name));
  const chip = (x) => `<button class="chip" data-act="bdayWho" data-id="${esc(x.id)}" aria-pressed="${d.contactId === x.id}">${icon('phone', 18)} ${esc(x.data.name)}</button>`;
  return `${same.length && !d.contactId && !d.newContact ? `<span class="muted small">Same name in your contacts: ${esc(same.map((x) => x.data.name).join(', '))}. Tap to pick.</span>` : ''}
    <div class="chips">${top.map(chip).join('')}<button class="chip" data-act="bdayWho" data-id="new" aria-pressed="${!!d.newContact}">${icon('plus', 18)} New contact</button>${d.contactId || d.newContact ? '<button class="chip" data-act="bdayWho" data-id="">No one</button>' : ''}</div>
    ${rest.length ? `<select id="bdayWhoMore" class="input" aria-label="Someone else in your contacts"><option value="">Someone else…</option>${rest.map((x) => `<option value="${esc(x.id)}">${esc(x.data.name)}</option>`).join('')}</select>` : ''}
    ${d.newContact ? `<label class="stack"><span class="label">Their phone (optional)</span><input class="input" data-yf="phone" type="tel" inputmode="tel" autocomplete="off" value="${esc(d.phone || '')}"></label>
      <span class="muted small">Save adds ${esc(d.name.trim() || 'them')} to your contacts too.</span>` : ''}`;
}
export function bdayEditHtml() {
  const d = st.bday;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-yf="name" value="${esc(d.name)}" autocomplete="off" placeholder="For example Cousin Beth"></label>
    <section class="card stack"><p class="label" style="margin:0">Who is this?</p><div id="bdayWho" class="stack">${bdayWhoHtml()}</div>
      <span class="muted small">Gifts you keep for them in My Collection show on their birthday.</span></section>
    <label class="stack"><span class="label">Birthday, with the year they were born</span><input class="input" type="date" data-yf="date" value="${esc(d.date)}" max="${today()}">
      <span class="muted small">Lifehack works out how old they turn each year.</span></label>
    ${d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.date <= today() ? (() => { const n = birthdays.nextBirthday({ date: d.date }, today()); return `<p style="margin:0"><strong>${esc(shortDay(n.date))}</strong> · turns ${n.turns}</p>`; })() : ''}
    <section class="card stack"><p class="label">Remind me</p><div class="stack">${birthdays.LEADS.map((l) => `<button class="chip" data-act="bdayLead" data-k="${l.id}" aria-pressed="${!!d.remind[l.id]}">${esc(l.label)}</button>`).join('')}</div></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="bdaySave">Save birthday</button>
    ${d.id ? '<button class="btn2" data-act="bdayDelete">Delete this birthday</button>' : ''}
    <button class="btn2" data-act="go" data-to="${esc(d.back || 'birthdays')}">Cancel</button></main>`;
}
// ---- Bible study ----
const bibleRecId = (book) => bible.bookId(book);
const commas = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export function bibleBarHtml() {
  const last = bible.lastStudied(st.bibleMarks || {});
  return `<button class="icard biblebar" data-act="go" data-to="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>${last ? `Last studied <strong>${esc(bible.chapterName(last.book, last.ch))}</strong>` : 'Nothing logged yet'}</div><div class="muted">${last ? esc(dayLabel(last.date)) + ' · ' : ''}Tap to log today’s study</div></div><span class="chev">${icon('chevron')}</span></button>`;
}
export function bibleHtml() {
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
// ---- Expenses on a calendar item, with a receipt photo ----
export function eventExpensesHtml(eventId, date, title) {
  const list = expenses.expensesOn(st.expenses || [], eventId, date);
  return `<section class="card"><p class="label">What it cost</p>
    ${list.length ? list.map((r) => `<div class="kv"><span>${esc(r.data.kind)}${r.data.note ? `<br><span class="muted small">${esc(r.data.note)}</span>` : ''}${r.data.env ? `<br><span class="muted small">Paid with ${esc((st.cash || []).find((e) => e.id === r.data.env)?.data.name || 'cash')}</span>` : ''}${r.data.file ? `<br>${fileBtn(r.data.file, 'event', `${r.data.kind}, ${title}`, 'Receipt')}` : ''}</span>
      <span style="text-align:right"><span class="money">${esc(usd2(r.data.amount))}</span>${canEdit() ? `<br><button class="link" data-act="expChange" data-id="${esc(r.id)}">Change</button> <button class="link" data-act="expDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>`).join('')
      + (list.length > 1 ? `<div class="kv total"><span>Total</span><span class="money">${esc(usd2(expenses.total(list)))}</span></div>` : '') : '<p class="muted" style="margin:0">Nothing yet.</p>'}
    ${canEdit() ? `<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="expNew" data-id="${esc(eventId)}" data-d="${date}">+ Add an expense</button>` : ''}</section>`;
}
export function expAddHtml() {
  const x = st.exp, keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return `<main class="screen"><p class="muted" style="margin:0">${esc(x.title)} · ${esc(shortDay(x.date))}</p>
    <div class="chips" role="group" aria-label="What for">${expenses.EXPENSE_KINDS.map((k) => `<button class="chip" data-act="expKind" data-k="${k}" aria-pressed="${x.kind === k}">${k}</button>`).join('')}</div>
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(Number(x.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="expPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    ${paidWithHtml(allEnvelopes(), x.env, Number(x.pad || 0), 'expEnv', x.id ? expBack(x) : 0)}
    ${x.file ? `<p class="ok" style="margin:0">Receipt photo added.</p>` : `<button class="btn2 linkbtn" data-act="expPhoto">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-ef="note" value="${esc(x.note || '')}" placeholder="For example Paid at the front desk" autocomplete="off"></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="expSave" ${Number(x.pad) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="expCancel">Cancel</button></main>`;
}
// Changing an expense paid from an envelope: the cash its line already took out of the envelope
// being picked, counted as back in it (the line is replaced on Save).
function expBack(x) {
  const line = (st.cashMoves || []).find((m) => m.id === expenses.expMoveId(x.id));
  return line && line.data.env === x.env ? Math.abs(line.data.amount) : 0;
}
// Paid with an envelope (session 7): a take-out line on the expense's day, never below $0.
async function expLine(id, data) {
  const env = data.env ? (st.cash || []).find((r) => r.id === data.env) : null;
  if (!env) return;
  const used = spendFrom({ amount: envAmount(env) }, data.amount).used;
  if (used) await addMove(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: expenses.lineNote(data.title, data.kind), from: { expense: id } }, { id: expenses.expMoveId(id) });
}
// Money → Spending by event: each item's expenses, and second tithe by holy day.
export function spendingHtml() {
  const groups = expenses.spendingByEvent(st.expenses || [], st.titheExp || [], { holyName: (id) => `${holyName(id)} ${id.slice(0, 4)}`, groupOf: tithes.groupId });
  if (!groups.length) return '<main class="screen"><section class="card"><p class="muted" style="margin:0">Nothing yet. Add an expense to any calendar item (open it, then + Add an expense), or a second tithe expense in Tithes.</p></section></main>';
  return `<main class="screen">${groups.map((g) => {
    const open = st.spendOpen === g.key;
    return `<section class="card"><button class="foldrow" data-act="spendFold" data-k="${esc(g.key)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(g.first === g.last ? shortDay(g.last) : `${mdyShort(g.first)} – ${shortDay(g.last)}`)}</span><strong>${esc(g.title)}</strong> · <span class="money">${esc(usd2(g.total))}</span>${g.own ? `<div class="small" style="color:var(--amber)">${esc(usd2(g.own))} from my own money</div>` : ''}</span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
      ${open ? g.items.map((i) => `<div class="kv"><span>${esc(shortDay(i.date))}<br><span class="muted small">${esc(i.kind)}${i.note ? ' · ' + esc(i.note) : ''}</span>${i.own ? `<br><span class="small" style="color:var(--amber)">${esc(usd2(i.own))} from my own money</span>` : ''}${i.file ? `<br>${fileBtn(i.file, 'spending', `${g.title}, ${i.kind}`, 'Receipt')}` : ''}</span><span class="money">${esc(usd2(i.amount))}</span></div>`).join('') : ''}</section>`;
  }).join('')}<p class="muted small">Your own record of what things cost, not financial advice.</p></main>`;
}
// ---- Desserts for next door ----
export function dessertsHtml() {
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
export function dessertLogHtml() {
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
export async function saveDessertLinks(links) { st.dessertLinks = links; await store.put('desserts', { names: dessertNames(), links }, { id: DESSERTS_ID }); }
export async function recordsAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'fileOpen': await openFile({ id: d.id, kind: d.k }, d.back, d.title); return true;
    // birthdays
    case 'bdayNew': st.bday = newBday('birthdays'); set({ screen: 'bdayEdit', msg: '' }); return true;
    case 'bdayOpen': {
      // Her birthday's page, on every phone; Change is on it.
      if (!(st.bdays || []).some((x) => x.id === d.id)) return true;
      st.bdayId = d.id; set({ screen: 'bday', msg: '' }); return true;
    }
    case 'bdayChange': {
      const r = (st.bdays || []).find((x) => x.id === st.bdayId);
      if (!r) return true;
      st.bday = { id: r.id, name: r.data.name, date: r.data.date, remind: { ...birthdays.DEFAULT_REMIND, ...r.data.remind }, contactId: r.data.contactId || null, newContact: false, phone: '', back: 'bday' };
      set({ screen: 'bdayEdit', msg: '' }); return true;
    }
    case 'bdayWho': {
      const x = st.bday;
      if (d.id === 'new') { x.newContact = true; x.contactId = null; }
      else { x.newContact = false; x.contactId = d.id || null; const k = (st.contacts || []).find((y) => y.id === d.id); if (k && !x.name.trim()) x.name = k.data.name; }
      render(); return true;
    }
    case 'bdayLead': st.bday.remind[d.k] = !st.bday.remind[d.k]; render(); return true;
    case 'bdaySave': {
      const x = st.bday, { birthday, error } = birthdays.cleanBirthday(x, today());
      if (error) { set({ msg: error }); return true; }
      // + New contact: the contact first (a Person, with their phone if she typed one), then the birthday tied to it.
      let made = null;
      if (x.newContact) {
        const { contact, problems } = contactsCore.tidy({ ...contactsCore.emptyContact('person'), name: birthday.name, phone: x.phone || '' });
        if (problems.length) { set({ msg: problems[0] }); return true; }
        const cid = await store.put('contacts', contact);
        made = { id: cid, table: 'contacts', data: contact };
        st.contacts = [...(st.contacts || []), made];
        birthday.contactId = cid;
      }
      const id = await store.put('birthdays', birthday, x.id ? { id: x.id } : {});
      st.bdays = [...st.bdays.filter((r) => r.id !== id), { id, table: 'birthdays', data: birthday }];
      const n = birthdays.nextBirthday(birthday, today());
      st.bday = null; remindersChanged();
      st.bdayId = id;
      set({ screen: 'bday', msg: '' }); // her birthday's page, with Gifts and Change
      toast(`${birthday.name}’s birthday is on your calendar every year. Next: ${shortDay(n.date)}, turns ${n.turns}.${made ? ` ${birthday.name} is in your contacts too.` : ''}`);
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
    // Expenses
    case 'expNew': {
      const ev = evById(d.id)?.data;
      const who = contactName(ev?.contactId), t = ev?.title || '';
      st.exp = { eventId: d.id, date: d.d, title: who && !t.includes(who) ? `${who} · ${t}` : t, kind: ev?.kind === 'appointment' ? 'Copay' : 'Other', pad: '', note: '', file: null };
      set({ screen: 'expAdd', msg: '' }); return true;
    }
    case 'expKind': st.exp.kind = d.k; render(); return true;
    case 'expEnv': st.exp.env = d.e || ''; render(); return true;
    // Change an expense (session 7, "everything changeable"): the same form, filled in.
    case 'expChange': {
      const r = st.expenses.find((x) => x.id === d.id);
      if (!r) return true;
      st.exp = { id: r.id, eventId: r.data.eventId, date: r.data.date, title: r.data.title, kind: r.data.kind, pad: String(r.data.amount), note: r.data.note || '', file: r.data.file || null, origFile: r.data.file?.id || null, env: r.data.env || '' };
      set({ screen: 'expAdd', msg: '' }); return true;
    }
    case 'expPad': {
      const x = st.exp, k = d.k;
      if (k === '⌫') x.pad = x.pad.slice(0, -1);
      else if (k === '.') { if (!x.pad.includes('.')) x.pad = (x.pad || '0') + '.'; }
      else if (!/\.\d\d$/.test(x.pad) && x.pad.replace('.', '').length < 7) x.pad = x.pad === '0' ? k : x.pad + k;
      render(); return true;
    }
    case 'expPhoto': { const f = await addFile('camera'); if (f) { st.exp.file = { id: f.id, kind: f.kind }; render(); } return true; }
    case 'expCancel': if (st.exp?.file && st.exp.file.id !== st.exp.origFile) await store.removeFile(st.exp.file.id); st.exp = null; set({ screen: 'calendar' }); return true;
    case 'expSave': {
      const x = st.exp, { expense, error } = expenses.cleanExpense({ amount: x.pad, kind: x.kind, note: x.note });
      if (error) { set({ msg: error }); return true; }
      const env = x.env && (st.cash || []).find((r) => r.id === x.env);
      const data = { ...expense, eventId: x.eventId, date: x.date, title: x.title, file: x.file || null, ...(env ? { env: env.id } : {}) };
      const was = x.id ? st.expenses.find((r) => r.id === x.id) : null;
      // Changing one: its envelope line comes off first, then goes back as the new one says.
      const oldLine = was ? await removeMove(expenses.expMoveId(was.id)) : null;
      const id = await store.put('expenses', data, { id: was?.id, date: x.date });
      st.expenses = [...st.expenses.filter((r) => r.id !== id), { id, table: 'expenses', date: x.date, data }];
      await expLine(id, data);
      st.exp = null; set({ screen: 'calendar', msg: '' });
      const from = env ? ` from ${env.data.name}` : '';
      if (was) offerUndo(`Changed to ${usd2(data.amount)} ${data.kind.toLowerCase()}${from}.`, async () => { await removeMove(expenses.expMoveId(id)); await store.put('expenses', was.data, { id, date: was.data.date }); st.expenses = [...st.expenses.filter((r) => r.id !== id), was]; if (oldLine) await restoreMove(oldLine); });
      else offerUndo(`Saved ${usd2(data.amount)} ${data.kind.toLowerCase()}${from}.`, async () => { await removeMove(expenses.expMoveId(id)); await store.remove(id); st.expenses = st.expenses.filter((r) => r.id !== id); for (const f of photos.filesOf('expenses', data)) await store.removeFile(f); });
      return true;
    }
    case 'expDelete': {
      const r = st.expenses.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.expenses = st.expenses.filter((x) => x.id !== r.id);
      const line = await removeMove(expenses.expMoveId(r.id)); // paid with an envelope: the cash is back in it
      const env = line && (st.cash || []).find((e) => e.id === line.data.env);
      offerUndo(`Deleted the ${usd2(r.data.amount)} ${r.data.kind.toLowerCase()}.${env ? ` ${usd2(Math.abs(line.data.amount))} went back in ${env.data.name}.` : ''}`, async () => { await store.put('expenses', r.data, { id: r.id, date: r.data.date }); st.expenses.push(r); if (line) await restoreMove(line); }, { files: photos.filesOf('expenses', r.data) });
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
    case 'addBirthday': st.bday = newBday(st.screen || 'add'); set({ screen: 'bdayEdit', msg: '' }); return true;
    default: return false;
  }
}

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadRecords,
  screens: {
    birthdays: { tab: 'more', draw: () => withMenu('Birthdays', 'gift', birthdaysHtml(), 'more') },
    bdayEdit: { tab: 'more', draw: () => withMenu(st.bday?.id ? 'Change birthday' : 'Add a birthday', 'gift', bdayEditHtml(), st.bday?.back || 'birthdays') },
    bday: { tab: 'more', draw: () => withMenu(((st.bdays || []).find((x) => x.id === st.bdayId)?.data.name || 'Birthday') + '’s birthday', 'gift', bdayHtml(), 'birthdays') },
    bible: { tab: 'more', draw: () => withMenu('Bible study', 'book', bibleHtml(), 'more') },
    desserts: { tab: 'more', draw: () => withMenu('Desserts', 'cake', dessertsHtml(), 'more') },
    dessertLog: { tab: 'more', draw: () => withMenu('Log a dessert', 'cake', dessertLogHtml(), 'desserts') },
    spending: { tab: 'more', draw: () => withMenu('Spending by event', 'money', spendingHtml(), 'money') },
    expAdd: { tab: 'calendar', draw: () => withMenu(st.exp?.id ? 'Change expense' : 'Add an expense', 'money', expAddHtml(), null) },
  },
  // Its other taps: true when one was handled.
  act: recordsAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['bdayNew', 'bdayChange', 'bdaySave', 'bdayDelete', 'bibleNext', 'bibleCh', 'bibleBookAll', 'bibleBookClear', 'expNew', 'expSave', 'expDelete', 'expPhoto', 'expChange', 'expEnv', 'dessertLogOpen', 'dessertSave', 'dessertAdd', 'dessertRemove', 'dessertDeliveryDelete', 'texpPhoto'],
};
