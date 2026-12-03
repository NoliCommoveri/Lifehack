// Tithes and holy days.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import * as tithes from '../core/tithes.js';
import { holyDayById, holyDaysBetween } from '../core/holydays.js';
import { daysBetween, addDays } from '../core/dates.js';
import { icon } from '../icons.js';
import { holyEveCheck } from '../core/work.js';
import * as money from '../core/money.js';
import * as photos from '../core/photos.js';
import { VIEW_ONLY, canEdit, dayInText, dayLabel, esc, offerUndo, render, set, shortDay, st, toast, today, zone } from './ui.js';
import { payKeysUsed, usd, usd2 } from './money.js';
import * as bank from '../core/bank.js';
import { depositsOf, depositDay, latestPayday, paycheckTotal } from '../core/pay.js';
import { changeDay, holidayOn, ptoOn, readyPresets, shiftOn } from './work.js';
import { range12, t12 } from './today.js';
import { mdyShort } from './calendar.js';
import { withMenu } from './ui.js';
import { afterSnapshot, bankChoices, bankHere, bankName, fetchBank, moveOutFor, onItsWayFor, putCheck, titheAccount, titheAccounts, titheMoveHintsFor } from './balances.js';
import * as checks from '../core/checks.js';
import { addMove, envAmount, removeMove, restoreMove, titheEnvelopes, paidWithHtml } from './cash.js';
import * as cash from '../core/cash.js';
import { netExpense, titheBacks } from '../core/feast.js';
// ---------- Phase 5: Tithes and holy days (Fix 13) ----------
// Second tithe is one running balance that never resets; it's spent only on holy days, and what's
// left after the Last Great Day carries into the next tithe year. First tithe paid starts again
// each tithe year. Both come from the paychecks she records in Money → I got paid.
// Records: tithe_setup (what she had when she started), holy_plan (one per tithe year) and
// tithe_expenses. All encrypted like everything else, so no server change is needed.
const TITHE_SETUP_ID = 'tithe-setup';
const planId = (year) => 'holy-plan-' + year;
export async function loadTithes() {
  st.titheSetup = (await store.get(TITHE_SETUP_ID))?.data || null;
  st.plans = {};
  for (const r of await store.all('holy_plan')) st.plans[r.data.year] = r.data;
  st.titheExp = await store.all('tithe_expenses');
  st.titheFirst = await store.all('tithe_first'); // first tithe she paid, recorded by hand
  st.titheMoves = {};
  for (const r of await store.all('tithe_moves')) if (r.data?.payday) st.titheMoves[r.data.payday] = r.data;
}
// ---------- moving second tithe to its own account (Jen, Nov 29) ----------
// Once she picks her second tithe account in Balances, each paycheck's second tithe shows here
// as money to move, until she taps Paid it, or her bank shows it come into that account.
const moveId = (payday) => 'tithe-move-' + payday;
const owedNow = (acct = titheAccount()) => (acct ? tithes.toMove({ paychecks: pcList(), moves: st.titheMoves || {}, setup: st.titheSetup, since: acct.since || today() }) : []);
async function saveMove(payday, data) {
  await store.put('tithe_moves', data, { id: moveId(payday), date: payday });
  (st.titheMoves ||= {})[payday] = data;
}
let marking = false;
// Session 3b: the money out it came from, once her bank shows it (her phones only).
const withOut = (m) => { if (!m.tx || m.txOut) return m; const o = moveOutFor(m.tx); return o ? { ...m, txOut: o } : m; };
// A matching deposit marks it paid by itself; she can say "Not this one". A move already marked
// gets where it came from once the bank shows it.
export async function autoMarkMoves() {
  if (marking || !canEdit() || !st.titheSetup) return;
  const owed = owedNow();
  const hints = owed.length ? titheMoveHintsFor(owed, tithes.usedDeposits(st.titheMoves)) : {};
  const days = Object.keys(hints);
  marking = true;
  let changed = false;
  try {
    for (const payday of days) { const h = hints[payday]; await saveMove(payday, withOut({ payday, amount: h.amount, on: h.day, auto: true, tx: h.tx })); changed = true; }
    for (const m of Object.values(st.titheMoves || {})) {
      if (m.undone || !m.tx || m.txOut) continue;
      const next = withOut(m);
      if (next.txOut) { await saveMove(m.payday, next); changed = true; }
    }
  } finally { marking = false; }
  if (changed) render();
}
afterSnapshot.push(autoMarkMoves);
// Second tithe still to move (session 3c), for Money's "to spend": what's owed and hasn't left
// yet, and the bank account the last move came out of ('' before Lifehack has seen one: then it
// isn't taken off any account). Nothing is fixed as the account it comes from (Jen, Nov 29).
export function titheStillToMove() {
  if (!st.titheSetup || !titheAccount()) return null;
  const owed = owedNow(), way = onItsWayFor(owed);
  const amount = Math.round(owed.filter((p) => !way[p.payday]).reduce((t, p) => t + p.amount, 0) * 100) / 100;
  const last = Object.values(st.titheMoves || {}).filter((m) => !m.undone && m.txOut).sort((a, b) => b.on.localeCompare(a.on))[0];
  return { amount, acct: last?.txOut.acct || '' };
}
function moveCardHtml(skip = '') {
  const acct = titheAccount();
  if (!acct) return '';
  queueMicrotask(() => autoMarkMoves().catch(() => {}));
  const owed = owedNow(acct).filter((p) => p.payday !== skip), name = acct.label || 'your second tithe account';
  const total = owed.reduce((t, p) => t + p.amount, 0), way = onItsWayFor(owed);
  const recent = Object.values(st.titheMoves || {}).filter((m) => !m.undone && !m.skipped && m.payday !== skip && m.on >= addDays(today(), -14)).sort((a, b) => b.payday.localeCompare(a.payday)).slice(0, 3);
  const bal = acct.balance != null ? `<p class="muted small" style="margin:0">${esc(name)} has <span class="money">${esc(usd2(acct.balance))}</span> now.</p>` : '';
  const from = (m) => (m.txOut && bankHere() ? bankName(m.txOut.acct) : '');
  const done = recent.map((m) => `<div class="kv small"><span>Paid ${esc(usd2(m.amount))} from your ${esc(shortDay(m.payday))} paycheck<br><span class="muted">${from(m) ? `Moved from ${esc(from(m))} to ${esc(name)} ${esc(dayInText(m.txOut.day))}` : m.auto ? `Your bank showed it come in ${esc(dayInText(m.on))}` : `You marked it ${esc(dayInText(m.on))}`}</span></span>
    ${m.auto && canEdit() ? `<button class="link" style="white-space:nowrap" data-act="tMoveNot" data-p="${esc(m.payday)}">Not this one</button>` : ''}</div>`).join('');
  if (!owed.length && skip) return done ? `<section class="card stack"><p class="label">Moved to ${esc(name)}</p>${done}${bal}</section>` : '';
  if (!owed.length) return `<section class="card stack"><p class="label">Second tithe account</p><p style="margin:0">All moved to ${esc(name)}. Nothing to move right now.</p>${done}${bal}</section>`;
  return `<section class="card stack"><p class="label">Move to ${esc(name)}</p><div class="amount money" style="text-align:left">${usd2(total)}</div>
    ${owed.map((p) => `<div class="kv"><span>Second tithe from your ${esc(shortDay(p.payday))} paycheck${way[p.payday] ? `<br><span class="muted small">On its way: left ${esc(bankName(way[p.payday].acct) || 'your bank')} ${esc(dayInText(way[p.payday].day))}${way[p.payday].pending ? ' (pending)' : ''}.</span>` : ''}</span><span style="text-align:right"><span class="money">${esc(usd2(p.amount))}</span>${canEdit() ? `<br><button class="btn2 small" style="white-space:nowrap" data-act="tMovePaid" data-p="${esc(p.payday)}">Paid it</button>` : ''}</span></div>`).join('')}
    ${canEdit() ? dayBox('tMoveOn', 'Paid on', st.tMoveOn) : ''}
    ${done}${bal}
    <p class="muted small" style="margin:0">When your bank shows the money come into ${esc(name)}, Lifehack marks it paid by itself.</p></section>`;
}
// A Feast shared cost paid back into her second tithe comes off what it counts as spent (H2, Jen's
// question 2: her share). The expense itself keeps what she paid; its history line says what came back.
const titheBackNow = () => titheBacks(st.feastShared || [], st.feastBacks || []);
const expList = () => { const back = titheBackNow(); return (st.titheExp || []).map((r) => netExpense(r.data, back[r.id])); };
// A second tithe expense saved from somewhere else (a Feast shared cost, H2): Tithes' own rules, the
// envelope line when paid with second tithe cash. { id } or { error }.
// Log Feast expense and Paid for it on a stay (0.59.0) also send place, stay, paid ('acct' | 'env' |
// 'card' | 'own') and acct. My own money: the whole amount is over, so no count of second tithe has it.
export async function addTitheExpense({ date, holyDayId, catId, amount, note, env, place, stay, paid, acct, plan }) {
  const { record, error } = tithes.cleanExpense({ date, holyDayId, catId, amount, note }, titheNow().balance);
  if (error) return { error };
  Object.assign(record, tithes.feastExtras({ place, stay, paid, acct, plan }, record));
  const envRec = env && paid !== 'own' ? (st.cash || []).find((r) => r.id === env) : null;
  if (envRec) record.env = envRec.id;
  const id = await store.put('tithe_expenses', record, { date: record.date });
  if (envRec) {
    const used = cash.spendFrom({ amount: envAmount(envRec) }, record.amount).used;
    if (used) await addMove(envRec, { env: envRec.id, date: record.date, at: Date.now(), amount: -used, note: `${holyName(record.holyDayId)}${record.catId ? ' · ' + catName(planNow(Number(record.holyDayId.slice(0, 4))), record.catId) : ''}`.slice(0, 60), from: { titheExpense: id } }, { id: expMoveId(id) });
  }
  st.titheExp = [...(st.titheExp || []), { id, table: 'tithe_expenses', date: record.date, data: record }];
  return { id };
}
// Deleting one from somewhere else: its envelope line comes off too. Returns an undo, or null.
export async function removeTitheExpense(id) {
  const r = (st.titheExp || []).find((x) => x.id === id);
  if (!r) return null;
  await store.remove(r.id); st.titheExp = st.titheExp.filter((x) => x.id !== r.id);
  const line = await removeMove(expMoveId(r.id));
  return async () => { await store.put('tithe_expenses', r.data, { id: r.id, date: r.data.date }); st.titheExp = [...st.titheExp, r]; if (line) await restoreMove(line); };
}
export const titheExpenseInfo = (id) => { const r = (st.titheExp || []).find((x) => x.id === id); return r ? { amount: r.data.amount, catName: r.data.catId ? catName(planNow(Number(r.data.holyDayId.slice(0, 4))), r.data.catId) : holyName(r.data.holyDayId) } : null; };
// Feast money (0.59.0): what its page shows for a Feast year (screens/feastview.js has the shape).
export function feastMoneyOf(year) {
  if (!st.titheSetup) return { ready: false, held: null, balance: 0, plan: planNow(year), counted: [], expenses: [], have: null, accounts: [], envs: [] };
  const sum = titheNow(), accts = titheAccounts(), envs = titheEnvelopes();
  const held = sum.held ? { accounts: accts.map((a) => ({ id: a.acct, name: a.label || 'Your second tithe account', balance: a.balance })), cash: envs.map((e) => ({ id: e.id, name: e.name, amount: e.amount })), total: sum.held.total } : null;
  const pr = year === sum.year ? projectionNow(sum, planNow(year)) : null;
  return { ready: true, held, balance: sum.balance, plan: planNow(year), counted: expList(), expenses: st.titheExp || [], have: pr?.feast && !pr.feast.past ? pr.feast.have : null,
    accounts: accts.map((a) => ({ id: a.acct, name: a.label })), envs: envs.map((e) => ({ id: e.id, name: e.name, amount: e.amount })) };
}
export const feastCatsOf = (year) => planNow(year).feast.cats.map((c) => ({ id: c.id, name: c.name }));
const pcList = () => Object.values(st.paychecks || {});
// What she holds for second tithe (Jen, Nov 29): her second tithe accounts' balances plus her
// second tithe cash. Null where a balance isn't known (a helper's phone): then the running number.
const heldNow = () => tithes.heldFor({ accounts: titheAccounts().map((a) => ({ label: a.label || 'Your second tithe account', balance: a.balance })), cash: titheEnvelopes() });
// Money's Tithes tile: her second tithe now, or null before she starts Tithes.
export const secondTitheNow = () => (st.titheSetup ? titheNow().balance : null);
// First tithe still to pay this tithe year (session 7, Money at a glance), or null before Tithes is started.
export const firstTitheLeft = () => (st.titheSetup ? titheNow().firstLeft : null);
const titheNow = () => tithes.titheSummary({ today: today(), setup: st.titheSetup, paychecks: pcList(), expenses: expList(), firstPayments: (st.titheFirst || []).map((r) => r.data), held: heldNow() });
// "In Chime Savings ••4002 and $200 cash"
const heldText = (h) => {
  const c = h.cash.length ? usd2(cash.cashTotal(h.cash)) : '';
  if (!h.accounts.length) return `${c} in cash`;
  const parts = [...h.accounts.map((a) => a.label), ...(c ? [`${c} cash`] : [])];
  return 'In ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]);
};
const planNow = (year = tithes.titheYearOf(today()).year) => tithes.planFor(year, st.plans || {});
const recordedPaydays = () => pcList().filter((p) => p.total > 0).map((p) => p.payday);
function projectionNow(sum = titheNow(), plan = planNow(sum.year)) {
  // What she holds, plus the second tithe still to move into it: that money is coming.
  const moving = sum.held ? owedNow().reduce((t, p) => t + p.amount, 0) : 0;
  return tithes.projectPlan({ today: today(), balance: sum.balance + moving, plan, expenses: expList(), pay: st.settings.pay || null, usual: tithes.usualSecond(pcList()), recorded: recordedPaydays() });
}
export const holyName = (id) => { const h = holyDayById(id); return h ? tithes.PLAN_NAMES[tithes.groupKey(h.key)] || h.name : 'Holy day'; };
const catName = (plan, id) => plan.feast.cats.find((c) => c.id === id)?.name || 'Other';
async function savePlan(plan) {
  const p = structuredClone(plan); delete p.copied;
  await store.put('holy_plan', p, { id: planId(p.year) });
  st.plans[p.year] = p;
}
// Holy days on the calendar: each annual holy day, and the other days of the Feast and of
// Unleavened Bread. Every one offers + Second tithe expense.
export function holyOn(iso) {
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
export function holyEvRow(iso, h, showDay = false) {
  return `<div class="evrow holy"><span class="when">${showDay ? esc(dayLabel(iso)) + '<br>' : ''}Holy day</span>
    <span class="what">${esc(h.title)}${h.sub ? `<div class="muted small" style="font-weight:400">${esc(h.sub)}</div>` : ''}
    ${canEdit() ? (/-(tabernacles|lgd)$/.test(h.id) ? `<button class="btn2 small" style="margin-top:0.4rem" data-act="feastLog" data-y="${esc(h.id.slice(0, 4))}" data-d="${esc(iso)}" data-back="calendar">+ Log Feast expense</button><button class="btn2 small" style="margin-top:0.4rem" data-act="fDayOpen" data-y="${esc(h.id.slice(0, 4))}" data-d="${esc(iso)}">Open this day’s plan</button>`
      : `<button class="btn2 small" style="margin-top:0.4rem" data-act="texpOpen" data-h="${esc(h.id)}">+ Second tithe expense</button>`) : ''}</span></div>`;
}
// Today's Tithes card: days to the Feast and the balance, or what's left at the Feast.
export function titheCardHtml() {
  if (!st.titheSetup) return `<button class="icard" data-act="go" data-to="tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div class="muted">Start your second tithe</div></button>`;
  const c = tithes.feastCountdown(today()), sum = titheNow();
  if (c.at) return `<button class="icard" data-act="go" data-to="tithes">${icon('tithe', 28)}<div class="title">Feast${c.day ? `, day ${c.day}` : ''}</div><div><strong class="money">${usd(sum.balance)}</strong> left</div><div class="muted">Second tithe</div></button>`;
  return `<button class="icard" data-act="go" data-to="tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div><strong>${c.days}</strong> day${c.days === 1 ? '' : 's'} to the Feast</div><div class="muted">Second tithe <span class="money">${usd(sum.balance)}</span></div></button>`;
}
// The morning after the Last Great Day, for a week, until she taps OK.
export function newTitheYearHtml() {
  const n = tithes.newYearNotice(today(), st.titheSetup);
  if (!n || (st.settings.titheYearSeen || 0) >= n.year) return '';
  const sum = titheNow();
  return `<section class="card note stack" style="margin-top:0">${icon('tithe', 28)}<div><strong>A new tithe year started.</strong> Your second tithe carried over: <span class="money">${usd2(sum.carried)}</span>. First tithe paid starts again at $0.</div>
    <div class="row"><button class="btn" data-act="titheYearOk" data-y="${n.year}">OK</button><button class="btn2" data-act="go" data-to="tithes">See Tithes</button></div></section>`;
}
// The evening before a holy day (Fix 11): if work ends after her stop time, ask to use her
// earliest schedule that day. Asked once per evening, up to a week ahead.
export function holyEveQuestion() {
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
// ---- First tithe sent by check (session 3a) ----
// A tithe isn't paid from a paycheck account, so it always asks which account the check is
// from, with the one she used last time already picked. The check goes on that account's Not
// taken out yet; cancelling it there puts first tithe back to not sent.
export function tcCheckHtml() {
  const x = st.tcCheck;
  if (!x) return '<main class="screen"><p>Nothing to save.</p><button class="btn2" data-act="go" data-to="tithes">Back</button></main>';
  const accts = bankChoices();
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">First tithe · your ${esc(shortDay(x.p))} paycheck</p><div class="amount money">${esc(usd2(x.amount))}</div></section>
    <label class="stack"><span class="label">Check number (optional)</span><input class="input" data-tckf="checkNo" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="For example 1044" value="${esc(x.checkNo)}"></label>
    ${accts.length ? `<section class="card stack"><p class="label" style="margin:0">Which account is the check from?</p><div class="chips">${accts.map((a) => `<button class="chip" data-act="tcCkAcct" data-v="${esc(a.id)}" aria-pressed="${x.acct === a.id}">${esc(a.label)}</button>`).join('')}</div></section>` : ''}
    <p class="muted small" style="margin:0">${accts.length ? "Added to this account's outstanding checks. It clears when your bank shows it." : bankHere() ? "It's saved with your checks. Once your banks are connected, pick the account it comes out of on Balances." : "It's saved with her checks. Her phone picks the account it comes out of."}</p>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    ${dayBox('tcCkOn', 'Written on', x.on)}
    <button class="btn main" data-act="tcCkSave">Save</button>
    <button class="btn2" data-act="go" data-to="tithes">Cancel</button></main>`;
}
// ---- the calculator, at the very top of Tithes (Jen, Nov 29) ----
// "For 12/4 payday, your direct deposit events appeared": what came into each account her
// paycheck goes into, within 2 days of when it's expected, each with its 10%. Then the tithe due,
// a box she can change. Then First tithe (Sent) and Second tithe side by side: Second shows the
// money that came into her second tithe account, with a warning if it isn't the tithe due, or Sent.
const md = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
const money2 = (v) => Math.round(Number(String(v ?? '').replace(/[$,\s]/g, '')) * 100) / 100;
function calcNow() {
  const s = st.settings?.pay, t = today(), p = s ? latestPayday(s, t) : null;
  if (!p) return null;
  const expected = depositsOf(s).map((d) => ({ id: d.id, name: d.name, day: depositDay(p, d) }));
  const events = bank.paydayEvents(st.bankSnap, st.bankLinks || {}, expected, { tz: zone(), today: t, skip: payKeysUsed(p) });
  const pc = (st.paychecks || {})[p];
  const fromEvents = Math.round(events.reduce((a, e) => a + tithes.titheOf(e.amount), 0) * 100) / 100;
  const typed = st.tcalc?.[p];
  const due = typed != null && typed !== '' ? money2(typed) : pc?.total > 0 ? tithes.titheOf(pc.total) : fromEvents;
  const move = st.titheMoves?.[p] && !st.titheMoves[p].undone ? st.titheMoves[p] : null;
  const used = tithes.usedDeposits(st.titheMoves).filter((k) => k !== move?.tx);
  const second = titheAccount() ? bank.titheEvent(st.bankSnap, st.bankLinks || {}, p, { tz: zone(), today: t, key: move?.tx || null, used, due }) : null;
  const firstSent = (st.titheFirst || []).find((r) => r.data.payday === p) || null;
  return { p, events, pc, due: due > 0 ? due : 0, typed, fromEvents, move, second, firstSent };
}
function titheCalcHtml() {
  if (!st.settings?.pay) return '';
  if (bankHere()) fetchBank();
  const c = calcNow();
  if (!c) return '';
  const head = c.events.length ? `For ${md(c.p)} payday, your direct deposit events appeared.`
    : st.bankSnap ? `For ${md(c.p)} payday, no direct deposit has appeared yet.` : `For ${md(c.p)} payday`;
  const notPay = (e) => (canEdit() && !savedTx(c.pc).has(e.key) ? `<br><button class="link" style="min-height:0;padding:0" data-act="depNotPay" data-k="${esc(e.key)}">Not my paycheck</button>` : '');
  const rows = c.events.map((e) => `<div class="kv"><span>${esc(e.desc)}${e.pending ? ' (pending)' : ''}<br><span class="muted small">${esc(shortDay(e.day))} · ${esc(e.bank)}</span>${notPay(e)}</span>
      <span style="text-align:right"><span class="money">+${esc(usd2(e.amount))}</span><br><span class="muted small money">10%: ${esc(usd2(tithes.titheOf(e.amount)))}</span></span></div>`).join('');
  const saved = !c.events.length && c.pc?.total > 0 ? `<div class="kv"><span>Take-home you saved</span><span style="text-align:right"><span class="money">${esc(usd2(c.pc.total))}</span><br><span class="muted small money">10%: ${esc(usd2(tithes.titheOf(c.pc.total)))}</span></span></div>` : '';
  const none = !c.events.length && !saved ? `<p class="muted small" style="margin:0">${st.bankSnap ? 'Once your bank shows it, it lists here.' : 'Type the tithe due below, or tap I got paid.'}</p>` : '';
  const only = st.bankSnap && bankHere() ? '<p class="muted small" style="margin:0">Only direct deposits and checks you deposit count. Money moved between your accounts doesn\'t.</p>' : '';
  if (st.tcOnP !== c.p) { st.tcOn = ''; st.tcOnP = c.p; } // a day picked for another payday doesn't carry over
  const value = c.typed != null ? c.typed : c.due ? c.due.toFixed(2) : '';
  const box = `<label class="stack" style="gap:0.3rem"><span class="label" style="margin:0">Tithe due (10% each)</span>
      <input class="input money" id="tcDue" data-p="${c.p}" inputmode="decimal" autocomplete="off" placeholder="For example 120" value="${esc(value)}" ${canEdit() ? '' : 'disabled'}><span class="muted small">Change it if it looks wrong, or for money that came another way, like cash. It doesn't change your pay.</span></label>
    ${c.typed != null && c.fromEvents && Math.abs(c.due - c.fromEvents) >= 0.01 ? `<button class="link" style="align-self:flex-start;min-height:0" data-act="tcReset" data-p="${c.p}">Use ${esc(usd2(c.fromEvents))} from your bank</button>` : ''}`;
  // First tithe: she sends it herself.
  const first = c.firstSent
    ? `<div class="big money">${esc(usd2(c.firstSent.data.amount))}</div><span class="pill paid" style="align-self:flex-start">Sent ${esc(shortDay(c.firstSent.data.date))}</span>${canEdit() ? `<button class="link" style="min-height:0;align-self:flex-start" data-act="tfDelete" data-id="${esc(c.firstSent.id)}">Undo</button>` : ''}`
    : `<div class="big money">${esc(usd2(c.due))}</div>${canEdit() ? `<button class="btn" style="margin-top:auto" data-act="tcFirstSent" data-p="${c.p}" ${c.due > 0 ? '' : 'disabled'}>Sent</button><button class="btn2" data-act="tcFirstCheck" data-p="${c.p}" ${c.due > 0 ? '' : 'disabled'}>By check</button>` : ''}`;
  // Second tithe (session 6a, Jen, Nov 30): what came into her second tithe account. Within $1 of
  // the tithe due it's marked by itself. Further off, she's asked once: add the difference to her
  // second tithe cash, or it's fine. Whatever she answers closes that payday, and what's kept is
  // what landed, never this number. Her second tithe is her account plus her envelope, nothing else.
  const m = c.move, ev = c.second, off = ev ? Math.round((ev.amount - c.due) * 100) / 100 : 0, near = c.due > 0 && Math.abs(off) <= 1;
  const outName = m?.txOut && m.tx === ev?.key && bankHere() ? bankName(m.txOut.acct) : '';
  const env = titheEnvelopes()[0] || null, envName = (id) => (st.cash || []).find((r) => r.id === id)?.data.name || 'your second tithe cash';
  const way = !ev && !m && c.due > 0 ? onItsWayFor([{ payday: c.p, amount: c.due }])[c.p] : null;
  const cameText = (x) => `<span class="small">${outName ? `Moved from ${esc(outName)} to` : 'Came into'} ${esc(x.bank)} ${esc(shortDay(x.day))}${x.pending ? ' (pending)' : ''}</span>`;
  let second, ask = '';
  if (m) {
    const undo = !canEdit() ? '' : m.auto && m.tx ? `<button class="link" style="min-height:0;align-self:flex-start" data-act="tMoveNot" data-p="${c.p}">Not this one</button>` : `<button class="link" style="min-height:0;align-self:flex-start" data-act="tcSecondUndo" data-p="${c.p}">Undo</button>`;
    second = m.skipped
      ? `<span class="pill paid" style="align-self:flex-start">Not this time</span>${undo}`
      : `<div class="big money">${esc(usd2(m.amount))}</div>${ev && m.tx === ev.key ? cameText(ev) : ''}<span class="pill paid" style="align-self:flex-start">${m.tx ? 'Came in' : 'Sent'} ${esc(shortDay(m.on))}</span>${m.added ? `<span class="small">${esc(usd2(m.added))} added to ${esc(envName(m.addedTo))}</span>` : ''}${undo}`;
  } else if (ev) {
    second = `<div class="big money">${esc(usd2(ev.amount))}</div>${cameText(ev)}${near ? '<span class="pill paid" style="align-self:flex-start">Matches</span>' : ''}`;
    if (!near && canEdit()) {
      const said = `${esc(usd2(ev.amount))} came into ${esc(ev.bank)} ${esc(shortDay(ev.day))}.`;
      ask = off < 0
        ? `<section class="card stack" id="tcAsk"><p style="margin:0">${said} That's ${esc(usd2(-off))} less than the tithe due, ${esc(usd2(c.due))}.${env ? ' Did you want to add to your second tithe cash?' : ''}</p>
          ${env ? `<label class="stack" style="gap:0.3rem"><span class="label" style="margin:0">Add to ${esc(env.name)}</span><input class="input money" id="tcAdd" inputmode="decimal" autocomplete="off" value="${(-off).toFixed(2)}"></label>${dayBox('tcAddOn', 'Added on', '')}<button class="btn" data-act="tcAddCash" data-p="${c.p}">Add it</button>` : ''}
          <button class="btn2" data-act="tcFine" data-p="${c.p}">No, it's fine</button></section>`
        : `<section class="card stack" id="tcAsk"><p style="margin:0">${said} That's ${esc(usd2(off))} more than the tithe due, ${esc(usd2(c.due))}.</p><button class="btn2" data-act="tcFine" data-p="${c.p}">That's fine</button></section>`;
    }
  } else {
    second = `<div class="big money">${esc(usd2(c.due))}</div>${way ? `<span class="small">On its way: left ${esc(bankName(way.acct) || 'your bank')} ${esc(dayInText(way.day))}${way.pending ? ' (pending)' : ''}.</span>` : titheAccount() ? `<span class="small muted">To ${esc(titheAccount().label || 'your second tithe account')}</span>` : ''}${canEdit() ? `<button class="btn" style="margin-top:auto" data-act="tcSecondSent" data-p="${c.p}" ${c.due > 0 ? '' : 'disabled'}>Sent</button><button class="btn2" data-act="tcSkip" data-p="${c.p}">Not this time</button>` : ''}`;
  }
  if (ev && !m && near && canEdit()) queueMicrotask(() => markSecond(c.p, ev).catch(() => {}));
  const takeHome = c.events.length > 1 ? `<div class="kv total"><span>Take-home</span><span class="money">${esc(usd2(Math.round(c.events.reduce((t, e) => t + e.amount, 0) * 100) / 100))}</span></div>` : '';
  return `<section class="card stack" id="tithecalc"><p style="margin:0"><strong>${esc(head)}</strong></p>${rows}${takeHome}${saved}${none}${only}${box}</section>
    <div class="grid2 tithepair">
      <section class="card stack"><p class="label" style="margin:0">First tithe</p>${first}</section>
      <section class="card stack"><p class="label" style="margin:0">Second tithe</p>${second}</section>
    </div>
    ${ask}
    ${canEdit() && c.due > 0 && (!c.firstSent || (!ev && !m)) ? dayBox('tcOn', 'Sent on', st.tcOn) : ''}`;
}
// Saves the paycheck once she sends a tithe, from the deposits the calculator lists (session 6a,
// Jen, Nov 30): her pay is her deposits, never the tithe box × 10. Each deposit is kept with its
// day and bank key, so it isn't used for another paycheck. The take-home is filled in once every
// account's money is in; an account her bank doesn't show waits for its It came card.
const savedTx = (pc) => new Set(Object.values(pc?.deposits || {}).flatMap((x) => [x?.tx, ...(x?.txs || [])]).filter(Boolean));
async function saveCalcPaycheck(c) {
  const s = st.settings.pay, pc = (st.paychecks || {})[c.p];
  if (pc && paycheckTotal(s, pc).complete && pc.total > 0) return null;
  if (!c.events.length) return null;
  const before = pc ? structuredClone(pc) : null;
  const deposits = { ...(pc?.deposits || {}) }, byDep = {};
  for (const e of c.events) {
    const x = byDep[e.depId] ||= { amount: 0, on: e.day, tx: e.key, txs: [] };
    if (x.tx !== e.key) x.txs.push(e.key);
    x.amount = Math.round((x.amount + e.amount) * 100) / 100; if (e.day > x.on) x.on = e.day;
  }
  for (const [id, x] of Object.entries(byDep)) if (!deposits[id]) deposits[id] = { amount: x.amount, on: x.on, tx: x.tx, ...(x.txs.length ? { txs: x.txs } : {}), fromBank: true };
  const next = { ...(pc || {}), payday: c.p, deposits, recordedOn: today(), fromCalc: true };
  const tot = paycheckTotal(s, next);
  if (tot.complete) next.total = tot.total;
  await store.put('paychecks', next, { id: 'paycheck-' + c.p, date: c.p });
  (st.paychecks ||= {})[c.p] = next;
  return { before };
}
async function undoCalcPaycheck(p, saved) {
  if (!saved) return;
  if (saved.before) { await store.put('paychecks', saved.before, { id: 'paycheck-' + p, date: p }); st.paychecks[p] = saved.before; }
  else { await store.remove('paycheck-' + p); delete st.paychecks[p]; }
}
// Money came into her second tithe account: it counts as sent, matched to that deposit.
async function markSecond(p, ev) {
  if (st.titheMoves?.[p] && !st.titheMoves[p].undone) return;
  await saveMove(p, withOut({ payday: p, amount: ev.amount, on: ev.day, auto: true, tx: ev.key }));
  render();
}
export function tithesHtml() {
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
  // Tiles, like Work (Jen, Nov 29): second tithe, first tithe, the holy day plan, and I got paid.
  const tile = (attrs, ic, title, big, sub, cls = 't-green', wide = false) => `<button class="tile ${cls}" ${attrs} ${wide ? 'style="grid-column:1/-1"' : ''}>${icon(ic, 28)}<span>${title}</span><span class="big money" style="font-size:var(--text-lg)">${big}</span><span class="small">${sub}</span></button>`;
  const planSub = !f || f.past ? 'Tap to change it' : pr.notPlanned < 0 ? `${esc(usd(-pr.notPlanned))} more than you’ll have` : `${esc(usd(pr.notPlanned))} not planned yet`;
  const calcP = st.settings?.pay ? latestPayday(st.settings.pay, today()) : '';
  return `<main class="screen">
    ${titheCalcHtml()}
    ${newTitheYearHtml()}
    ${c.at ? top : ''}
    <div class="tiles worktiles">
      ${tile('data-act="go" data-to="titheHistory"', 'tithe', 'Second tithe', usd2(sum.balance), sum.held ? esc(heldText(sum.held)) : `Saved ${esc(usd2(sum.saved))} · spent ${esc(usd2(sum.spent))} this year`, 't-teal', true)}
      ${tile('data-act="go" data-to="titheFirst"', 'list', 'First tithe', usd2(sum.firstPaid), sum.firstLeft ? `paid · ${esc(usd2(sum.firstLeft))} to pay` : 'paid this year')}
      ${tile('data-act="tPlanOpen"', 'calendar', 'Holy day plan', usd(tithes.holyPlanTotal(plan)), planSub)}
      ${c.at ? '' : tile('data-act="tFeastOpen"', 'sunset', 'Feast of Tabernacles', `${c.days} day${c.days === 1 ? '' : 's'}`, `${esc(mdyShort(c.feast.date))} to ${esc(mdyShort(c.feast.end))}${c.feast.estimated ? ' (estimated)' : ''}`)}
      ${canEdit() ? `<button class="tile t-yellow" data-act="texpOpen">${icon('plus', 28)}<span>Second tithe expense</span><span class="small">For a holy day</span></button>` : ''}
      ${canEdit() ? `<button class="tile t-yellow" data-act="gotPaid">${icon('money', 28)}<span>I got paid</span><span class="small">Another paycheck</span></button>` : ''}
    </div>
    ${moveCardHtml(calcP)}
    <p class="muted small">Tithe year: ${esc(shortDay(ty.start))} to the Last Great Day, ${esc(shortDay(ty.end))}. Each paycheck adds 10% to your second tithe, for holy days only; what's left after the Last Great Day carries into next year. First tithe counts when you send it.</p>
  </main>`;
}
// First tithe (Jen, Nov 29): she pays it herself, so it counts only when she records it.
// What's due is 10% of this tithe year's paychecks.
export function titheFirstHtml() {
  const sum = titheNow(), ty = sum.ty, d = st.tfirst;
  const list = (st.titheFirst || []).filter((r) => r.data.date >= ty.start && r.data.date <= ty.end).sort((a, b) => b.data.date.localeCompare(a.data.date));
  const form = d ? `<section class="card stack" id="tfirstform"><p class="label">I paid first tithe</p>
      <label class="stack"><span class="small">How much</span><input class="input money" id="tfAmt" inputmode="decimal" autocomplete="off" placeholder="For example ${esc(usd2(sum.firstLeft || 120).replace('$', ''))}" value="${esc(d.amount || '')}"></label>
      <label class="stack"><span class="small">When</span><input class="input" id="tfDate" type="date" max="${today()}" value="${esc(d.date)}"></label>
      <label class="stack"><span class="small">Note (optional)</span><input class="input" id="tfNote" maxlength="60" autocomplete="off" placeholder="For example Mailed to the church" value="${esc(d.note || '')}"></label>
      ${st.msg ? `<p class="bad" role="alert" style="margin:0">${esc(st.msg)}</p>` : ''}
      <div class="row"><button class="btn" data-act="tfSave">Save</button><button class="btn2" data-act="tfOpen" data-off="1">Cancel</button></div></section>` : '';
  return `<main class="screen">
    <section class="card"><p class="label">First tithe · ${esc(tithes.titheYearName(sum.year))} tithe year</p>
      <div class="kv"><span>10% of this year's paychecks</span><span class="money">${esc(usd2(sum.firstDue))}</span></div>
      <div class="kv"><span>Paid this year</span><span class="money">${esc(usd2(sum.firstPaid))}</span></div>
      <div class="kv total"><span>Still to pay</span><span class="money">${esc(usd2(sum.firstLeft))}</span></div></section>
    ${form || (canEdit() ? `<button class="btn main" data-act="tfOpen">${icon('plus', 24)} I paid first tithe</button>` : '')}
    <section class="card"><p class="label">Paid</p>${list.length ? list.map((r) => `<div class="kv"><span>${esc(shortDay(r.data.date))}${r.data.note ? `<br><span class="muted small">${esc(r.data.note)}</span>` : ''}</span><span style="text-align:right"><span class="money">${esc(usd2(r.data.amount))}</span>${canEdit() ? `<br><button class="link" data-act="tfDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>`).join('') : '<p class="muted" style="margin:0">Nothing recorded yet this tithe year.</p>'}
      ${sum.started != null && st.titheSetup?.firstPaid ? `<div class="kv"><span>${esc(shortDay(sum.since))}<br><span class="muted small">Paid before you started</span></span><span class="money">${esc(usd2(st.titheSetup.firstPaid))}</span></div>` : ''}</section>
    <p class="muted small">It starts again at $0 after each Last Great Day.</p></main>`;
}
// What she had when she started: second tithe now, and first tithe paid this tithe year.
export function titheStartHtml() {
  const d = st.tstart, ty = tithes.titheYearOf(today());
  return `<main class="screen">
    <section class="card stack"><label class="stack"><span class="label">How much second tithe do you have now?</span>
      <input class="input money" data-tsf="second" inputmode="decimal" value="${esc(d.second)}" placeholder="For example 310" autocomplete="off"></label>
      <p class="muted small" style="margin:0">Count all of it, including any paychecks you already recorded in Lifehack.</p>
      <p class="note" style="margin:0">Type what you have today, your latest paycheck's second tithe included. Lifehack adds only paychecks after today.</p></section>
    <section class="card stack"><label class="stack"><span class="label">First tithe paid since ${esc(shortDay(ty.start))}</span>
      <input class="input money" data-tsf="first" inputmode="decimal" value="${esc(d.first)}" placeholder="0" autocomplete="off"></label>
      <p class="muted small" style="margin:0">Optional. It starts again at $0 after each Last Great Day.</p></section>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="titheStartSave">Save</button>
    <button class="btn2" data-act="go" data-to="tithes">Cancel</button></main>`;
}
// Add a second tithe expense, one-handed: the holy day is already picked, then (at the Feast)
// a category, then the amount on a big number pad, then Save. Works offline like everything.
export function titheExpHtml() {
  const x = st.texp, h = holyDayById(x.holyDayId), feast = x.holyDayId.endsWith('-tabernacles'), year = Number(x.holyDayId.slice(0, 4));
  const plan = planNow(year), sum = titheNow(), amt = Number(x.pad || 0), sp = tithes.splitExpense(amt, sum.balance);
  // Paid with second tithe cash (Jen, Nov 29): it comes out of that envelope.
  const envs = titheEnvelopes();
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const picker = x.picking ? `<section class="card stack"><p class="label">Which holy day?</p>${tithes.expenseChoices(today()).map((g) => `<button class="chip" data-act="texpDay" data-h="${esc(g.id)}" aria-pressed="${g.id === x.holyDayId}">${esc(g.name)} · ${esc(mdyShort(g.date))}${g.year !== tithes.titheYearOf(today()).year ? ` ${g.year}` : ''}</button>`).join('')}</section>` : '';
  return `<main class="screen">
    <section class="card"><button class="foldrow" data-act="texpPick" aria-expanded="${!!x.picking}"><span><span class="label" style="display:block;margin:0">For</span><strong>${esc(holyName(x.holyDayId))}</strong> <span class="muted">${esc(h ? mdyShort(h.date) + ' ' + h.year : '')}</span></span><span class="muted">Change</span></button></section>
    ${picker}
    ${feast ? `<div class="chips" role="group" aria-label="What for">${plan.feast.cats.map((c) => `<button class="chip" data-act="texpCat" data-c="${esc(c.id)}" aria-pressed="${x.catId === c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}
    ${paidWithHtml(envs, x.env, amt, 'texpEnv')}
    <section class="card stack"><div class="amount money" aria-live="polite">${esc(usd2(amt))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="texpPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      ${sp.over ? `<p class="note" style="margin:0;color:var(--amber)">This is ${esc(usd2(sp.over))} more than your second tithe left. That ${esc(usd2(sp.over))} is saved as from your own money.</p>`
        : `<p class="muted small" style="margin:0">Second tithe left after this: <span class="money">${esc(usd2(amt ? sp.leftAfter : sum.balance))}</span></p>`}</section>
    ${x.noting ? `<label class="stack"><span class="label">Note (optional)</span><input class="input" data-tef="note" value="${esc(x.note || '')}" placeholder="For example Hotel deposit" autocomplete="off"></label>` : ''}
    ${dayBox('texpOn', 'Day', x.date)}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="texpSave" ${amt > 0 ? '' : 'disabled'}>Save</button>
    ${x.noting ? '' : '<button class="link" data-act="texpNote">+ Add a note</button>'}
    ${x.file ? '<p class="ok" style="margin:0">Receipt photo added.</p>' : `<button class="btn2 linkbtn" data-act="texpPhoto">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <button class="btn2" data-act="go" data-to="${esc(x.back || 'tithes')}">Cancel</button></main>`;
}
// A second tithe expense paid with an envelope is a "take out" line in its history, with an id
// made from the expense's, so deleting the expense finds it (docs/MONEY-PROFILE-PLAN.md part 2).
const expMoveId = (expId) => 'texp-' + expId;
// Every paycheck and expense behind the balance, this tithe year, newest first.
export function titheHistoryHtml() {
  const sum = titheNow(), ty = sum.ty, setup = st.titheSetup, backs = titheBackNow();
  const rows = [
    ...pcList().filter((p) => p.total > 0 && p.payday >= ty.start && p.payday <= ty.end && !(setup?.counted || []).includes(p.payday)).map((p) => ({ date: p.payday, html: `<div class="kv"><span>${esc(shortDay(p.payday))}<br><span class="muted small">Paycheck ${esc(usd2(p.total))}</span></span><span class="money">+${esc(usd2(tithes.titheOf(p.total)))}</span></div>` })),
    ...(st.titheExp || []).filter((r) => Number(r.data.holyDayId.slice(0, 4)) >= sum.year || r.data.date >= ty.start).map((r) => {
      const e = r.data, plan = planNow(Number(e.holyDayId.slice(0, 4)));
      const what = `${holyName(e.holyDayId)}${e.catId ? ' · ' + catName(plan, e.catId) : ''}${Number(e.holyDayId.slice(0, 4)) !== sum.year ? ' ' + e.holyDayId.slice(0, 4) : ''}`;
      return { date: e.date, html: `<div class="kv"><span>${esc(shortDay(e.date))}<br><span class="muted small">${esc(what)}${e.note ? ' · ' + esc(e.note) : ''}</span>${e.over ? `<br><span class="small" style="color:var(--amber)">${esc(usd2(e.over))} from my own money</span>` : ''}${backs[r.id] ? `<br><span class="muted small">${esc(usd2(backs[r.id]))} paid back into second tithe</span>` : ''}</span>
        <span style="text-align:right"><span class="money">−${esc(usd2(e.amount - (e.over || 0)))}</span>${canEdit() ? `<br><button class="link" data-act="texpDelete" data-id="${esc(r.id)}">Delete</button>` : ''}</span></div>` };
    }),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const start = sum.started != null ? `<div class="kv"><span>${esc(shortDay(sum.since))}<br><span class="muted small">What you had when you started</span></span><span class="money">${esc(usd2(sum.started))}</span></div>`
    : `<div class="kv"><span>${esc(shortDay(ty.start))}<br><span class="muted small">Carried from last year</span></span><span class="money">${esc(usd2(sum.carried))}</span></div>`;
  // Where it is: each second tithe account and envelope (Jen, Nov 29). Then what she recorded.
  const h = sum.held;
  const where = h ? `<section class="card"><p class="label">Second tithe now</p>
      ${h.accounts.map((a) => `<div class="kv"><span>${esc(a.label)}<br><span class="muted small">Second tithe account</span></span><span class="money">${esc(usd2(a.balance))}</span></div>`).join('')}
      ${h.cash.map((e) => `<div class="kv"><span>${esc(e.name)}<br><span class="muted small">Cash</span></span><span class="money">${esc(usd2(e.amount))}</span></div>`).join('')}
      <div class="kv total"><span>Second tithe</span><span class="money">${esc(usd2(h.total))}</span></div></section>` : '';
  return `<main class="screen">${where}<section class="card"><p class="label">${h ? 'What you recorded' : 'Second tithe'} · ${esc(tithes.titheYearName(sum.year))} tithe year</p>
      ${h ? '' : `<div class="kv total"><span>Now</span><span class="money">${esc(usd2(sum.balance))}</span></div>`}${rows.map((r) => r.html).join('')}${start}</section>
    <button class="btn2" data-act="cashOpen" data-back="titheHistory">${h?.cash.length ? 'Cash envelopes' : 'Add second tithe cash'}</button>
    ${canEdit() ? '<button class="btn2" data-act="titheStart">Change what I started with</button>' : ''}
    ${h ? '' : `<p class="muted small">Once you mark your second tithe account in Balances, or add second tithe cash, this shows what's really there.</p>`}</main>`;
}
// Plan the year's holy days. The Feast has its own screen with categories.
export function tithePlanHtml() {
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
export function feastPlanHtml() {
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
    <p class="muted small">${pct ? 'Each category is a share of the Feast total.' : 'The Feast plan is the categories added up.'} Feast includes the Last Great Day.</p>
    <button class="btn2" data-act="feastOpen" data-y="${sum.year}">${icon('sunset', 20)} Feast trip</button></main>`;
}
// The number pad for one amount: a holy day, the Feast total, or a category.
export function titheAmtHtml() {
  const a = st.tamt, keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const label = a.k === 'feastTotal' ? 'Feast total' : tithes.PLAN_NAMES[a.k];
  return `<main class="screen"><section class="card stack"><p class="label">${esc(label)}: how much do you plan to spend?</p>
      <div class="amount money" aria-live="polite">${esc(usd2(Number(a.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="tAmtPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    <button class="btn main" data-act="tAmtSave">Save</button><button class="btn2" data-act="go" data-to="${a.k === 'feastTotal' ? 'feastPlan' : 'tithePlan'}">Cancel</button></main>`;
}
export function catEditHtml() {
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
// The day she sent or paid it: today, or an earlier day she picked (Jen, Nov 30). Read from its box.
function dayFrom(id, keep) {
  const v = (typeof document === 'undefined' ? null : document.getElementById(id)?.value) ?? keep;
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && v <= today() ? v : today();
}
const dayBox = (id, label, v) => `<label class="stack"><span class="label">${label}</span><input class="input" type="date" id="${id}" value="${esc(v || today())}" max="${esc(today())}"><span class="muted small">Today unless you change it, for one you did earlier.</span></label>`;
export async function titheAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'tMovePaid': {
      const owed = owedNow().find((p) => p.payday === d.p);
      if (!owed) return true;
      const before = st.titheMoves?.[d.p] || null;
      await saveMove(d.p, { payday: d.p, amount: owed.amount, on: dayFrom('tMoveOn', st.tMoveOn), auto: false, ...(before?.tx ? { tx: before.tx } : {}) });
      offerUndo(`Marked ${usd2(owed.amount)} paid.`, async () => { if (before) await saveMove(d.p, before); else { await store.remove(moveId(d.p)); delete st.titheMoves[d.p]; } });
      render(); return true;
    }
    case 'tMoveNot': {
      const m = st.titheMoves?.[d.p];
      if (!m) return true;
      await saveMove(d.p, { ...m, undone: true });
      offerUndo('OK. It shows as still to move.', async () => saveMove(d.p, m));
      render(); return true;
    }
    case 'titheStart': { const s = st.titheSetup; st.tstart = { second: s ? String(s.secondNow) : '', first: s?.firstPaid ? String(s.firstPaid) : '' }; set({ screen: 'titheStart', msg: '' }); return true; }
    case 'titheStartSave': {
      const n = (v) => { const t = String(v || '').replace(/[$,\s]/g, ''); return t === '' ? 0 : Number(t); };
      const second = n(st.tstart.second), first = n(st.tstart.first);
      if (!Number.isFinite(second) || second < 0 || second > 1e6) { set({ msg: 'Type how much second tithe you have now, like 310.' }); return true; }
      if (!Number.isFinite(first) || first < 0 || first > 1e6) { set({ msg: 'Type the first tithe you paid, or leave it empty.' }); return true; }
      const was = st.titheSetup;
      // Paychecks already recorded are in what she has now, so they aren't added again.
      // What she types is what she has today (Jen, Nov 30): changing it starts again from today, so
      // nothing before is added on top.
      const rec = { since: today(), secondNow: Math.round(second * 100) / 100, firstPaid: Math.round(first * 100) / 100, counted: recordedPaydays() };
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
    case 'texpEnv': st.texp.env = d.e || ''; render(); return true;
    case 'texpNote': st.texp.noting = true; render(); document.querySelector('[data-tef="note"]')?.focus(); return true;
    case 'texpPad': st.texp.pad = money.padPress(st.texp.pad, d.k); render(); return true;
    case 'texpSave': {
      const x = st.texp, { record, error } = tithes.cleanExpense({ date: dayFrom('texpOn', x.date), holyDayId: x.holyDayId, catId: x.catId, amount: x.pad, note: x.note }, titheNow().balance);
      if (error) { set({ msg: error }); return true; }
      if (x.file) record.file = x.file;
      // Paid with second tithe cash: a line comes out of that envelope (never below $0).
      const envRec = x.env ? (st.cash || []).find((r) => r.id === x.env) : null;
      if (envRec) record.env = envRec.id;
      const id = await store.put('tithe_expenses', record, { date: record.date });
      if (envRec) {
        const used = cash.spendFrom({ amount: envAmount(envRec) }, record.amount).used;
        if (used) await addMove(envRec, { env: envRec.id, date: record.date, at: Date.now(), amount: -used, note: `${holyName(record.holyDayId)}${record.catId ? ' · ' + catName(planNow(Number(record.holyDayId.slice(0, 4))), record.catId) : ''}`.slice(0, 60), from: { titheExpense: id } }, { id: expMoveId(id) });
      }
      st.titheExp.push({ id, table: 'tithe_expenses', date: record.date, data: record });
      if (record.catId) st.lastCat = record.catId;
      const plan = planNow(Number(record.holyDayId.slice(0, 4)));
      st.texp = null;
      set({ screen: x.back || 'tithes', msg: '' });
      offerUndo(`Saved ${usd2(record.amount)}${record.catId ? ' for ' + catName(plan, record.catId) : ''}${envRec ? ` from ${envRec.data.name}` : ''}.${record.over ? ` ${usd2(record.over)} is from your own money.` : ` Second tithe left: ${usd2(titheNow().balance)}.`}`, async () => { await store.remove(id); st.titheExp = st.titheExp.filter((r) => r.id !== id); await removeMove(expMoveId(id)); for (const f of photos.filesOf('tithe_expenses', record)) await store.removeFile(f); });
      return true;
    }
    case 'texpDelete': {
      const r = st.titheExp.find((x) => x.id === d.id);
      if (!r) return true;
      await store.remove(r.id); st.titheExp = st.titheExp.filter((x) => x.id !== r.id);
      // Paid with second tithe cash: its line comes off the envelope, so the cash is back in it.
      // An expense saved before envelope history has no line: the cash goes back in as one.
      const env = r.data.env ? (st.cash || []).find((x) => x.id === r.data.env) : null;
      const line = await removeMove(expMoveId(r.id));
      let back = null;
      if (env && !line) back = await addMove(env, { env: env.id, date: today(), at: Date.now(), amount: r.data.amount, note: 'Second tithe expense deleted' });
      const amt = line ? Math.abs(line.data.amount) : back ? r.data.amount : 0;
      offerUndo(`Deleted the ${usd2(r.data.amount)} expense.${env && amt ? ` ${usd2(amt)} went back in ${env.data.name}.` : ''}`, async () => { await store.put('tithe_expenses', r.data, { id: r.id, date: r.data.date }); st.titheExp.push(r); if (line) await restoreMove(line); if (back) await removeMove(back); }, { files: photos.filesOf('tithe_expenses', r.data) });
      return true;
    }
    case 'tPlanOpen': set({ screen: 'tithePlan' }); return true;
    case 'tcReset': if (st.tcalc) delete st.tcalc[d.p]; render(); return true;
    case 'tcFirstSent': {
      const c = calcNow(); if (!c || c.p !== d.p || !(c.due > 0)) return true;
      const saved = await saveCalcPaycheck(c);
      const data = { date: dayFrom('tcOn', st.tcOn), amount: c.due, note: `For your ${shortDay(c.p)} paycheck`, payday: c.p };
      const id = await store.put('tithe_first', data, { date: data.date });
      st.titheFirst = [...(st.titheFirst || []), { id, data }];
      offerUndo(`First tithe: ${usd2(c.due)} sent.`, async () => { await store.remove(id); st.titheFirst = st.titheFirst.filter((r) => r.id !== id); await undoCalcPaycheck(c.p, saved); });
      render(); return true;
    }
    case 'tcFirstCheck': {
      const c = calcNow(); if (!c || c.p !== d.p || !(c.due > 0)) return true;
      const accts = bankChoices(), last = [...(st.checks || [])].filter((k) => k.data.from?.firstTithe && accts.some((a) => a.id === k.data.acct)).sort((a, b) => a.data.written.localeCompare(b.data.written)).pop();
      st.tcCheck = { p: c.p, amount: c.due, checkNo: '', acct: last?.data.acct || (accts.length === 1 ? accts[0].id : ''), on: dayFrom('tcOn', st.tcOn) };
      set({ screen: 'tcCheck', msg: '' }); return true;
    }
    case 'tcCkAcct': st.tcCheck.acct = d.v; set({ msg: '' }); return true;
    case 'tcCkSave': {
      const x = st.tcCheck, c = calcNow();
      if (!x || !c || c.p !== x.p) { st.tcCheck = null; set({ screen: 'tithes', msg: '' }); return true; }
      if (!x.acct && bankChoices().length) { set({ msg: 'Pick the account the check comes out of.' }); return true; }
      const saved = await saveCalcPaycheck(c);
      const on = dayFrom('tcCkOn', x.on);
      const data = { date: on, amount: x.amount, note: `For your ${shortDay(c.p)} paycheck`, payday: c.p };
      const id = await store.put('tithe_first', data, { date: data.date });
      const ck = checks.cleanCheck({ acct: x.acct, amount: x.amount, to: 'First tithe', checkNo: x.checkNo, written: on, from: { firstTithe: id } }, today(), { noAcct: true });
      if (ck.error) { await store.remove(id); set({ msg: ck.error }); return true; }
      const cid = await putCheck(null, ck.data);
      const withCheck = { ...data, note: `By ${checks.checkTitle(ck.data).split(' · ')[0].toLowerCase()} · for your ${shortDay(c.p)} paycheck`, check: cid };
      await store.put('tithe_first', withCheck, { id, date: data.date });
      st.titheFirst = [...(st.titheFirst || []), { id, data: withCheck }]; st.tcCheck = null;
      set({ screen: 'tithes', msg: '' });
      offerUndo(`First tithe: ${usd2(x.amount)} sent by check.`, async () => {
        await store.remove(id); st.titheFirst = st.titheFirst.filter((r) => r.id !== id);
        await store.remove(cid); st.checks = (st.checks || []).filter((k) => k.id !== cid);
        await undoCalcPaycheck(c.p, saved);
      });
      return true;
    }
    case 'tcSecondSent': {
      const c = calcNow(); if (!c || c.p !== d.p || !(c.due > 0)) return true;
      const saved = await saveCalcPaycheck(c), before = st.titheMoves?.[c.p] || null;
      await saveMove(c.p, { payday: c.p, amount: c.due, on: dayFrom('tcOn', st.tcOn), auto: false });
      offerUndo(`Second tithe: ${usd2(c.due)} sent.`, async () => { if (before) await saveMove(c.p, before); else { await store.remove(moveId(c.p)); delete st.titheMoves[c.p]; } await undoCalcPaycheck(c.p, saved); });
      render(); return true;
    }
    case 'tcSecondUndo': {
      const m = st.titheMoves?.[d.p]; if (!m) return true;
      await store.remove(moveId(d.p)); delete st.titheMoves[d.p];
      const line = m.addedMove ? await removeMove(m.addedMove) : null;
      offerUndo('Second tithe: back to not sent.', async () => { if (line) await restoreMove(line); await saveMove(d.p, m); });
      render(); return true;
    }
    // Session 6a: what came into her second tithe account wasn't the tithe due. Either answer
    // closes that payday with what landed; she isn't asked about it again.
    case 'tcFine': case 'tcAddCash': {
      const c = calcNow(); if (!c || c.p !== d.p || !c.second || c.move) return true;
      const ev = c.second, data = { payday: c.p, amount: ev.amount, on: ev.day, auto: false, tx: ev.key };
      let mid = null, amt = 0;
      if (act === 'tcAddCash') {
        const env = titheEnvelopes()[0], r = env && (st.cash || []).find((x) => x.id === env.id);
        amt = money2((typeof document === 'undefined' ? null : document.getElementById('tcAdd')?.value) ?? '');
        if (!r) return true;
        if (!(amt > 0)) { toast("Type how much to add, or tap No, it's fine."); return true; }
        mid = await addMove(r, { env: r.id, date: dayFrom('tcAddOn', ''), at: Date.now(), amount: amt, note: `Second tithe, ${md(c.p)} paycheck` });
        Object.assign(data, { added: amt, addedTo: r.id, addedMove: mid });
      }
      await saveMove(c.p, withOut(data));
      offerUndo(mid ? `Added ${usd2(amt)} to ${(st.cash || []).find((x) => x.id === data.addedTo)?.data.name || 'your second tithe cash'}.` : `OK. ${usd2(ev.amount)} counted as your second tithe.`, async () => {
        await store.remove(moveId(c.p)); delete st.titheMoves[c.p]; if (mid) await removeMove(mid);
      });
      render(); return true;
    }
    case 'tcSkip': {
      const c = calcNow(); if (!c || c.p !== d.p || c.move) return true;
      await saveMove(c.p, { payday: c.p, amount: 0, on: today(), auto: false, skipped: true });
      offerUndo('OK. Nothing more about this paycheck.', async () => { await store.remove(moveId(c.p)); delete st.titheMoves[c.p]; });
      render(); return true;
    }
    case 'tfOpen': st.tfirst = b.dataset.off ? null : { amount: '', date: today(), note: '' }; set({ msg: '' }); return true;
    case 'tfSave': {
      const v = (id) => document.getElementById(id)?.value || '';
      st.tfirst = { amount: v('tfAmt'), date: v('tfDate') || today(), note: v('tfNote').trim().slice(0, 60) };
      const c = tithes.cleanFirstPayment(st.tfirst.amount);
      if (c.error) { set({ msg: c.error }); return true; }
      if (!/^\d{4}-\d\d-\d\d$/.test(st.tfirst.date) || st.tfirst.date > today()) { set({ msg: 'Pick the day you paid it.' }); return true; }
      const data = { date: st.tfirst.date, amount: c.amount, note: st.tfirst.note };
      const id = await store.put('tithe_first', data, { date: data.date });
      st.titheFirst = [...(st.titheFirst || []), { id, data }]; st.tfirst = null;
      offerUndo(`Recorded ${usd2(c.amount)} first tithe.`, async () => { await store.remove(id); st.titheFirst = st.titheFirst.filter((r) => r.id !== id); });
      set({ msg: '' }); return true;
    }
    case 'tfDelete': {
      const r = (st.titheFirst || []).find((x) => x.id === b.dataset.id); if (!r) return true;
      await store.remove(r.id); st.titheFirst = st.titheFirst.filter((x) => x !== r);
      // Sent by check: the check comes off too, so it isn't taken off her money twice.
      const ck = r.data.check && (st.checks || []).find((k) => k.id === r.data.check);
      if (ck) { await store.remove(ck.id); st.checks = st.checks.filter((k) => k !== ck); }
      offerUndo(`Deleted ${usd2(r.data.amount)} first tithe.`, async () => { await store.put('tithe_first', r.data, { id: r.id, date: r.data.date }); st.titheFirst = [...st.titheFirst, r]; if (ck) await putCheck(ck.id, ck.data); });
      render(); return true;
    }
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

export const section = {
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadTithes,
  screens: {
    tithes: { tab: 'more', draw: () => withMenu('Tithes', 'tithe', tithesHtml(), 'more') },
    titheStart: { tab: 'more', draw: () => withMenu('Start your tithes', 'tithe', titheStartHtml(), 'tithes') },
    titheExp: { tab: () => (st.texp?.back === 'calendar' ? 'calendar' : st.texp?.back === 'today' ? 'today' : 'more'), draw: () => withMenu('Second tithe expense', 'tithe', titheExpHtml(), st.texp?.back || 'tithes') },
    titheFirst: { tab: 'more', draw: () => withMenu('First tithe', 'tithe', titheFirstHtml(), 'tithes') },
    tcCheck: { tab: 'more', draw: () => withMenu('First tithe by check', 'tithe', tcCheckHtml(), 'tithes') },
    titheHistory: { tab: 'more', draw: () => withMenu('Second tithe', 'tithe', titheHistoryHtml(), 'tithes') },
    tithePlan: { tab: 'more', draw: () => withMenu('Holy day plan', 'tithe', tithePlanHtml(), 'tithes') },
    feastPlan: { tab: 'more', draw: () => withMenu('Feast plan', 'tithe', feastPlanHtml(), 'tithePlan') },
    titheAmt: { tab: 'more', draw: () => withMenu('Plan', 'tithe', titheAmtHtml(), st.tamt?.k === 'feastTotal' ? 'feastPlan' : 'tithePlan') },
    catEdit: { tab: 'more', draw: () => withMenu(st.tcat?.id ? 'Change category' : 'Add a category', 'tithe', catEditHtml(), 'feastPlan') },
  },
  // Its other taps: true when one was handled.
  act: titheAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: ['tcFirstCheck', 'tcCkSave', 'texpEnv', 'tcFirstSent', 'tcSecondSent', 'tcSecondUndo', 'tcFine', 'tcAddCash', 'tcSkip', 'tfOpen', 'tfSave', 'tfDelete', 'tMovePaid', 'tMoveNot', 'titheStart', 'titheStartSave', 'texpOpen', 'texpSave', 'texpDelete', 'tAmtOpen', 'tAmtSave', 'tCatOpen', 'tCatSave', 'tCatRemove', 'tMode', 'holyEve'],
};
