// Balances (Phase 9, docs/BANK-BALANCES-PLAN.md): every bank balance and what she owes on each
// card, with the last charge, checked by the Worker every hour from 7 am to 11 pm through SimpleFIN.
// Part of the screens (public/js/app.js is the router).
//
// Her own phones only (Jen, Nov 29): a helper's phone has no Balances, the Worker turns it away,
// and each copy of her balances is locked to one of her phones' keys. Balances are kept in
// memory only, while Lifehack is unlocked; locking forgets them.
import * as bank from '../core/bank.js';
import * as checks from '../core/checks.js';
import * as store from '../core/store.js';
import * as account from '../core/account.js';
import { openBankSnapshot, sealBankSnapshot } from '../core/crypto.js';
import { depositsOf } from '../core/pay.js';
import { addDays, daysBetween } from '../core/dates.js';
import * as money from '../core/money.js';
import * as moves from '../core/moves.js';
import { keptKeys, keptOf } from '../core/keep.js';
import { padPress, unpay, usd, usd2 } from '../core/money.js';
import { icon } from '../icons.js';
import { busy, canEdit, dayInText, esc, offerUndo, render, renderLate, router, set, shortDay, st, toast, today, VIEW_ONLY, when, withMenu, zone } from './ui.js';

const FRESH_MS = 60 * 60 * 1000;   // asks the Worker again when what it has is over an hour old
export const SIMPLEFIN = 'https://bridge.simplefin.org/';
export const bankHere = () => !st.helper && !!st.synced;

export async function loadLinks() {
  st.bankLinks = {};
  for (const r of await store.all('bankLinks')) if (r.data?.acct) st.bankLinks[r.data.acct] = { ...r.data, rid: r.id };
  st.checks = await store.all('checks');
}

// ---------- checks and charges not taken out yet (docs/MONEY-PROFILE-PLAN.md part 1) ----------
const charges = () => bank.chargesOf(st.bankSnap, zone());
// Her charges with each account's kind (bank or card), for core/moves.js (session 6b).
export function bankAccounts() {
  if (!st.bankSnap) return [];
  const kinds = new Map(st.bankSnap.accounts.map((a) => [a.id, bank.kindOf(a, st.bankLinks?.[a.id])]));
  return charges().map((a) => ({ ...a, kind: kinds.get(a.id) }));
}
// Charges already used: by cleared checks, by second tithe moves (both halves, session 3b), and by
// bill and card payments marked paid from Payment found (session 6b).
function heldBase(accts) {
  const base = new Set([...checks.heldCharges(st.checks || [], accts), ...bank.moveCharges(st.titheMoves, accts)]);
  for (const k of moves.heldBy(money.paymentCharges([...(st.bills || []), ...(st.cards || [])]), accts, base)) base.add(k);
  // An ATM withdrawal is cash, never a bill's payment or a check (session 6b).
  for (const a of accts) if (a.kind === 'bank') for (const t of a.tx) if (moves.isAtm(t.desc, t.amount)) base.add(a.id + '|' + t.id);
  // A big purchase or car service kept from a charge (C3): never a bill's payment, a check or a move.
  for (const k of keptKeys(keptOf(st.purchases || [], st.carService || []), accts, base)) base.add(k);
  return base;
}
// Moves between her own bank accounts (session 6b): { [key]: { other, acct, dir } }.
export function bankMoves() {
  if (!st.bankSnap) return {};
  const accts = bankAccounts(), tithe = Object.entries(st.bankLinks || {}).filter(([, l]) => l.to === 'tithe').map(([id]) => id);
  return moves.findMoves(accts, { held: heldBase(accts), notMove: moves.heldBy(st.settings?.notMove || [], accts), noIn: tithe, isPay: bank.isPaycheckIn });
}
// So a move between her accounts is never "Looks paid" for a bill, a check taken out or a paycheck.
const held = () => {
  if (!st.bankSnap) return new Set();
  const out = heldBase(bankAccounts());
  for (const k of Object.keys(bankMoves())) out.add(k);
  return out;
};
// Every charge already used (C3): the list above, plus second tithe's money in and out, and the
// paycheck deposits she marked, so Today's $300 offer and Find it pass them by.
export function heldNow() {
  const out = held();
  for (const m of Object.values(st.titheMoves || {})) { if (m?.tx) out.add(m.tx); if (m?.txOut?.key) out.add(m.txOut.key); }
  return out;
}
// What a charge on Balances says it was (session 6b): "Moved to Truist savings" (a move between
// her accounts, or second tithe's), with Not a move for one Lifehack paired by itself.
function moveLabels() {
  const out = {}, name = (id) => bankChoices().find((a) => a.id === id)?.label || st.bankSnap?.accounts.find((a) => a.id === id)?.name || 'another account';
  for (const [key, m] of Object.entries(bankMoves())) out[key] = { text: `Moved ${m.dir} ${name(m.acct)}`, undo: true };
  const tithe = titheAccount();
  for (const m of Object.values(st.titheMoves || {})) {
    if (!m?.tx || m.undone) continue;
    const from = m.txOut?.acct;
    out[m.tx] = { text: from ? `Moved from ${name(from)}` : 'Second tithe moved in' };
    if (m.txOut?.key && tithe) out[m.txOut.key] = { text: `Moved to ${name(tithe.acct)}` };
  }
  return out;
}
let labelsNow = {};
function moveNoteHtml(acct, t) {
  const key = acct + '|' + t.id, l = labelsNow[key];
  if (!l) return '';
  return `<div class="small" style="font-weight:700">${esc(l.text)}${l.undo && canEdit() && bankHere() ? ` · <button class="link" style="min-height:0;padding:0" data-act="notMove" data-k="${esc(key)}">Not a move</button>` : ''}</div>`;
}
const pendingOn = (acct) => checks.pendingTotal(st.checks || [], acct);
export async function putCheck(id, data) {
  const rid = await store.put('checks', data, { id: id || undefined, date: data.written });
  st.checks = [...(st.checks || []).filter((c) => c.id !== rid), { id: rid, table: 'checks', date: data.written, data }];
  return rid;
}
// After each new snapshot: a check the bank shows taken out (pending or posted) is marked so.
async function autoClear() {
  if (!st.bankSnap) return;
  // A check Lifehack marked taken out by a line that isn't a check (before Dec 1 it matched by the
  // amount alone, so a $120 transfer took her $120 check) goes back to not taken out.
  const ch = charges();
  let undone = 0;
  for (const c of (st.checks || []).filter((x) => x.data.status === 'cleared' && x.data.auto && x.data.tx)) {
    const a = ch.find((x) => c.data.tx.key.startsWith(x.id + '|')), t = a?.tx.find((x) => a.id + '|' + x.id === c.data.tx.key);
    if (t && !checks.looksLikeCheck(t.desc) && !checks.checkNoIn(t.desc)) {
      const { clearedOn, auto, tx, ...rest } = c.data;
      await putCheck(c.id, { ...rest, status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [...(c.data.notTx || []), c.data.tx.key] });
      undone++;
    }
  }
  if (!(st.checks || []).some((c) => c.data.status === 'pending')) { if (undone) renderLate(); return; }
  const found = checks.matchChecks(st.checks, charges(), held());
  for (const [id, m] of Object.entries(found)) {
    const c = st.checks.find((x) => x.id === id);
    await putCheck(id, { ...c.data, status: 'cleared', clearedOn: m.day, auto: true, tx: { key: m.key, day: m.day, pending: m.pending } });
  }
  if (Object.keys(found).length || undone) renderLate();
}
// Run after each new snapshot opens: these, then what other sections give as `afterBank` (Tithes
// marks a second tithe move paid, Money marks card payments), read here as it's used, never added
// while the files load (P02-006, as `chargeExtra` below).
const afterSnapshot = () => [autoClear, matchCards, skipPaidOffCards, startOffers, ...router.sections.flatMap((s) => s.afterBank || [])];
// Today's $300 offer (C3) starts the day her phone first has her bank after C3, so charges from
// before then are never offered (her first morning isn't a pile of cards).
async function startOffers() {
  if (!bankHere() || !st.bankSnap || st.settings?.purchaseOfferSince) return;
  st.settings.purchaseOfferSince = today(); await store.saveSettings(st.settings);
}
// ---------- her cards and the bank's cards (session 3a) ----------
// Cards whose last 4 numbers match are linked with no question, and a limit typed on Balances
// before moves onto her card (it lives on the card now). Her phones only, after each new
// snapshot and after she saves a card. Two phones doing it at once write the same thing.
export async function matchCards() {
  if (!bankHere() || !st.bankSnap) return;
  let changed = false;
  for (const m of bank.cardMatches(st.bankSnap, st.bankLinks || {}, st.cards || [])) { await saveLink(m.acct, { to: 'card:' + m.card, auto: true, group: null }); changed = true; }
  for (const m of bank.moveLimits(st.bankLinks || {}, st.cards || [])) {
    const c = (st.cards || []).find((x) => x.id === m.card);
    if (m.limit && c) { c.data = { ...c.data, limit: m.limit }; await store.put('accounts', c.data, { id: c.id }); }
    await saveLink(m.acct, { limit: null }); changed = true;
  }
  if (changed) renderLate();
}
// What her bank says she owes on each of her linked cards now: { card id: dollars }. Her phones
// only, and only from a bank that's up to date, so an old balance never hides a payment.
export function cardOwed() {
  if (!bankHere() || !st.bankSnap) return {};
  const out = {};
  for (const x of view()?.cards || []) if (x.card && !x.problem) out[x.card.id] = x.balance;
  return out;
}
// A card she owed nothing on when its due date passed moves to its next due date, with no
// payment added, so it doesn't come back as past due when she uses the card again (Jen, Nov 30).
// Two phones doing it at once write the same thing.
async function skipPaidOffCards() {
  const owed = cardOwed();
  let changed = false;
  for (const c of st.cards || []) {
    if (!(typeof owed[c.id] === 'number' && owed[c.id] < 0.01)) continue;
    const next = money.skipPastDue(c.data, { freq: 'monthly', byMonthDay: c.data.dueDay, anchor: c.data.nextDue }, today());
    if (next) { c.data = next; await store.put('accounts', next, { id: c.id }); changed = true; }
  }
  if (changed) renderLate();
}
// The bank's side of one of her cards, read from the latest check (never copied onto the card):
// Balances' row for it, or null (not matched, a helper's phone, or not checked yet).
export function bankCardRow(cardId) {
  if (!bankHere() || !st.bankSnap) return null;
  const acct = bank.bankCardOf(st.bankLinks, cardId);
  return acct ? view()?.cards.find((x) => x.a.id === acct) || null : null;
}
// Bank cards she can pick for one of her cards: not hidden, and not already another card of hers.
export function freeBankCards(cardId) {
  if (!bankHere() || !st.bankSnap) return [];
  return (view()?.cards || []).filter((x) => !x.card || x.card.id === cardId).map((x) => ({ id: x.a.id, label: bank.bankLabel(x.a) }));
}
// Cards her bank found that she hasn't added yet (not hidden), for the Cards list in My bills and
// cards (Jen, Nov 30): to her it's one list of cards. Her phones only.
export function needsDetailsCards() {
  if (!bankHere() || !st.bankSnap) return [];
  return (view()?.cards || []).filter((x) => !x.card).map((x) => ({ id: x.a.id, label: bank.bankLabel(x.a), balance: x.balance }));
}
// One of her cards picked for a bank card (or none): one bank card per card of hers.
export async function linkCard(cardId, acct) {
  for (const [id, l] of Object.entries(st.bankLinks || {})) if (l.to === 'card:' + cardId && id !== acct) await saveLink(id, { to: 'card', auto: null, notMine: true });
  if (acct) await saveLink(acct, { to: 'card:' + cardId, auto: null, notMine: null, group: null });
}
// The bank account a bill or card is paid from: the one Balances links to its paycheck account.
export const bankForBill = (depId) => (bankHere() && st.bankSnap ? bankForDeposit(depId) : '');
async function takeState(state) {
  st.bankState = state;
  st.bankAt = Date.now();
  if (!state.connected) { st.bankSnap = null; await store.setMeta('bankKept', null); return; }
  if (!state.snapshot) return; // a phone added since the last check: it gets its own copy at the next one
  let keys, hh;
  try {
    keys = await store.getMeta('deviceKeys'); hh = (await store.getMeta('householdId')) || '';
    st.bankSnap = await openBankSnapshot(state.snapshot, keys.privateKey, hh);
  } catch { st.bankSnap = null; st.bankBroken = true; return; }
  // Accounts SimpleFIN left out this time keep what they showed before (Jen, Dec 4).
  try {
    const kept = await store.getMeta('bankKept'), prev = kept ? await openBankSnapshot(kept, keys.privateKey, hh) : null;
    st.bankSnap = bank.keepMissing(st.bankSnap, prev);
    if (!prev || prev.fetchedAt !== st.bankSnap.fetchedAt) await store.setMeta('bankKept', await sealBankSnapshot(keys.publicKey, hh, st.bankSnap));
  } catch { /* the kept copy is only a help */ }
  // Each one may save; they wait until this phone has pulled what changed since it was last
  // opened, so a phone opened after a month never saves from what it had then (Jen, Dec 1).
  for (const f of afterSnapshot()) store.afterFirstPull().then(f).catch(() => {});
}
let asking = null;
// What the Worker has for this phone. Money and Balances call it as they draw; it asks at most
// once an hour unless `force`.
export function fetchBank({ force = false } = {}) {
  if (!bankHere() || asking) return asking;
  if (!force && st.bankAt && Date.now() - st.bankAt < FRESH_MS) return null;
  asking = (async () => {
    try { await takeState(await account.api('/api/bank', { token: await store.getMeta('token') })); st.bankErr = ''; }
    catch (e) { st.bankErr = e.code || 'offline'; st.bankAt = Date.now() - FRESH_MS + 5 * 60 * 1000; } // try again in 5 minutes
    finally { asking = null; render(); }
  })();
  return asking;
}
// Balances' lists (bank accounts, cards, totals) for My money places: her phones, once checked.
export const bankView = () => (bankHere() && st.bankSnap ? view() : null);
const view = () => bank.viewOf(st.bankSnap, st.bankLinks || {}, { deposits: depositsOf(st.settings?.pay), cards: st.cards || [] });

// ---------- for Money ----------
// The card at the top of Money: the two totals, or "Connect my banks".
export function moneyCardHtml() {
  if (!bankHere()) return '';
  fetchBank();
  const s = st.bankState;
  if (!s) return '';
  if (!s.connected) return `<button class="icard" data-act="go" data-to="balances">${icon('money', 28)}<div class="body"><div class="title">Connect my banks</div><div class="muted">Bank and card balances, updated automatically</div></div><span class="chev">${icon('chevron')}</span></button>`;
  const v = view();
  return `<button class="card stack" data-act="go" data-to="balances" style="text-align:left;width:100%;font:inherit;color:inherit;cursor:pointer"><p class="label">Balances${st.bankSnap ? ` · checked ${esc(when(st.bankSnap.fetchedAt))}` : ''}</p>
    ${v ? `<div class="kv"><span>In the bank</span><strong class="money">${usd(v.inBank)}</strong></div>
    ${outstanding() >= 0.01 ? `<div class="kv"><span>Outstanding checks</span><strong class="money">${usd(outstanding())}</strong></div>` : ''}
    <div class="kv"><span>Owed on cards</span><strong class="money">${usd(v.owed)}</strong></div>` : '<span>Your balances come at the next check.</span>'}
    ${statusNote(s) ? `<div class="note" style="margin:0">${esc(statusNote(s))}</div>` : v?.problems ? `<div class="note" style="margin:0">${v.problems} account${v.problems === 1 ? ' needs' : 's need'} reconnecting.</div>` : ''}
    ${v?.unmatched.length ? `<div class="note" style="margin:0">${v.unmatched.length} new account${v.unmatched.length === 1 ? '' : 's'} to set up</div>` : ''}</button>`;
}
// Money at a glance (session 7): the bank's lines, on her phones once her bank is checked.
// Null when there's nothing to show yet (not connected, or the first check hasn't come).
export function bankGlance() {
  if (!bankHere() || !st.bankState?.connected) return null;
  const v = view();
  if (!v) return null;
  const s = st.bankState;
  const note = statusNote(s) || (v.problems ? `${v.problems} account${v.problems === 1 ? ' needs' : 's need'} reconnecting.` : '');
  const pay = v.banks.filter((x) => x.role === 'pay');
  return { inBank: v.inBank, retirement: v.retirement, spending: pay.length ? Math.round(pay.reduce((t, x) => t + x.balance, 0) * 100) / 100 : null, checks: outstanding(), owed: v.owed, at: st.bankSnap?.fetchedAt, note, unmatched: v.unmatched.length };
}
// Outstanding checks (Jen, Dec 1): the sum of every check she has out. "In the bank" less them
// told her nothing; the sum, a tap to the list of them, does.
const outstanding = () => checks.pendingTotal(st.checks || []);
const ckLineHtml = () => (outstanding() >= 0.01 ? `<button class="kv" data-act="go" data-to="checks" style="width:100%;background:none;border:0;border-top:1px solid var(--line);font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:var(--tap)"><span>Outstanding checks</span><strong class="money">${esc(usd2(outstanding()))}</strong></button>` : '');
// Every check she has out, under the account it's written from, then the cleared ones by date.
const ckLine = (c, sub) => `<button class="evrow" data-act="ckPage" data-id="${esc(c.id)}" data-back="checks"><span class="what">${esc(checks.checkTitle(c.data))}<div class="muted small" style="font-weight:400">${sub}</div></span><span class="money">${esc(usd2(c.data.amount))}</span></button>`;
export function checksHtml() {
  const p = checks.checksPage(st.checks || []), v = bankView();
  const acctName = (id) => v?.banks.find((x) => x.a.id === id)?.label || st.bankSnap?.accounts.find((a) => a.id === id)?.name || 'No account yet';
  return `<main class="screen">
    ${canEdit() ? `<button class="btn main" data-act="ckAdd" data-back="checks">${icon('plus', 24)} Write a new check</button>` : ''}
    <section class="card"><div class="kv total"><span>Outstanding</span><span class="money">${esc(usd2(p.total))}</span></div>
      ${p.groups.map((g) => `<p class="label" style="margin:0.6rem 0 0.3rem">${esc(acctName(g.acct))} · ${esc(usd2(g.total))}</p>${g.list.map((c) => ckLine(c, `Written ${esc(shortDay(c.data.written))}${c.data.note ? ' · ' + esc(c.data.note) : ''}`)).join('')}`).join('') || '<p class="muted" style="margin:0">No checks out.</p>'}</section>
    <section class="card"><p class="label">Cleared checks</p>${p.cleared.map((c) => ckLine(c, `Cleared ${esc(shortDay(c.data.clearedOn))} · ${esc(acctName(c.data.acct))}`)).join('') || '<p class="muted" style="margin:0">None yet.</p>'}</section>
    <p class="muted small" style="margin:0">A check clears when your bank shows it taken out.</p>
    <button class="btn2" data-act="go" data-to="money">Back</button></main>`;
}
// A helper's phone can't see balances (Jen, Nov 29), so Money there has a Her checks tile
// (Money screen plan, Nov 29) that opens the list.
const helperOpen = () => (st.helper ? checks.registerOf(st.checks || [], today()).open : []);
export function helperChecksTileHtml() {
  const n = helperOpen().length;
  if (!n) return '';
  return `<button class="tile t-yellow" data-act="go" data-to="herChecks">${icon('list', 28)}<span class="tt">Her checks</span><span class="small">${n} outstanding</span></button>`;
}
export function herChecksHtml() {
  const open = helperOpen();
  return `<main class="screen"><section class="card">${open.length ? open.map((c) => `<div class="kv"><span>${esc(checks.checkTitle(c.data))}<div class="muted small">Written ${esc(shortDay(c.data.written).slice(0, 9))}</div></span><span class="money">${esc(usd2(c.data.amount))}</span></div>`).join('') : '<p class="muted" style="margin:0">None</p>'}</section>
    <p class="muted small">Outstanding checks. They clear when her bank shows them.</p></main>`;
}
// "Looks paid" for each bill or card, and "Looks like it came" for each paycheck deposit.
export function billHintsFor(payables) {
  if (!bankHere() || !st.bankSnap) return {};
  return bank.billHints(st.bankSnap, st.bankLinks || {}, payables, { today: today(), tz: zone(), skip: held() });
}
// Second tithe: deposits into her second tithe account that match what's still to move.
export function titheMoveHintsFor(owed, used) {
  if (!bankHere() || !st.bankSnap) return {};
  return bank.titheMoveHints(st.bankSnap, st.bankLinks || {}, owed, { today: today(), tz: zone(), used });
}
// Where a second tithe move came from (session 3b): money out of one of her paycheck accounts.
export function moveOutFor(inKey) {
  if (!bankHere() || !st.bankSnap || !inKey) return null;
  return bank.moveOutFor(st.bankSnap, st.bankLinks || {}, inKey, { tz: zone(), used: held() });
}
export function onItsWayFor(owed) {
  if (!bankHere() || !st.bankSnap) return {};
  return bank.onItsWay(st.bankSnap, st.bankLinks || {}, owed, { tz: zone(), today: today(), used: held() });
}
// "About $412 to spend until Thursday" (session 3c) for one paycheck account's pay period `x`
// (from Money): the bank account matched to it, less checks not taken out yet, bills still due
// (not one her bank already shows paid), bills paid online the bank doesn't show yet (5 days at
// most), and second tithe still to leave it. tithe: { amount, acct } from Tithes. Null on a
// helper's phone, before a check, or when no bank account is matched to this paycheck account.
export function spendFor(x, list, tithe = null) {
  if (!bankHere() || !st.bankSnap || !x.d) return null;
  const acct = bankForDeposit(x.d.id), b = acct && view().banks.find((y) => y.a.id === acct);
  if (!b) return { none: true };
  const hints = st.billHints || {};
  // Money in on a card's own account doesn't take the card off: only money leaving her bank does (Jen, Dec 22).
  const cardOf = (p) => (p.card ? bank.bankCardOf(st.bankLinks, p.id) || '' : '');
  const found = (p) => hints[p.id] && (!cardOf(p) || hints[p.id].tx?.acct !== cardOf(p));
  const due = x.rows.filter((r) => r.state !== 'paid' && !(found(r.p) && r.date === r.p.nextDue));
  const since = addDays(today(), -money.ONLINE_DAYS);
  // A payment that kept its bank charge (session 6b) is matched already: never searched for again.
  // One that keeps only the card's own row still waits for the money to leave her bank (Jen, Dec 22),
  // unless it's the check she wrote for it: that's off as an outstanding check.
  const byCheck = (p, pay) => pay.auto && p.payments.some((o) => o.check && Math.abs(o.amount - pay.amount) < 0.01 && Math.abs(daysBetween(o.paidOn, pay.paidOn)) <= 30);
  const online = list.flatMap((p) => p.payments.filter((pay) => money.awaitsBank(pay, cardOf(p)) && !byCheck(p, pay) && pay.paidOn >= since && pay.paidOn <= today()).map((pay, i) => ({ id: p.id + '|' + pay.paidOn + '|' + i, p, pay })));
  const seen = bank.paymentsSeen(st.bankSnap, online.map((o) => ({ id: o.id, amount: o.pay.tx ? Math.abs(o.pay.tx.amount) : o.pay.amount, exact: !!o.pay.tx, paidOn: o.pay.paidOn, name: o.p.record.statementName || (o.p.card ? o.p.record.name : ''), accts: [acct], others: o.p.card ? view().banks.map((y) => y.a.id).filter((id) => id !== acct) : [] })), { tz: zone(), skip: held() });
  const bills = [...due.map((r) => ({ name: r.p.name, amount: r.amount, date: shortDay(r.date).slice(0, 9) })), ...online.filter((o) => !seen.has(o.id)).map((o) => ({ name: o.p.name, amount: o.pay.amount, online: true, ref: { id: o.p.id, pid: o.pay.id, due: o.pay.due, on: o.pay.paidOn } }))];
  const s = money.spendUntil({ inBank: b.balance, checks: pendingOn(acct), bills, tithe: tithe?.acct === acct ? tithe.amount : 0 });
  return { ...s, label: b.label, lost: checks.lostChecks(st.checks || [], bankChoices().map((c) => c.id)).length, titheNote: tithe && !tithe.acct && tithe.amount >= 0.01 ? tithe.amount : 0 };
}
// Which card should I use? (Phase 15): the bank's side of one paycheck account. Its balance,
// checks not taken out yet, and its money out over the last 30 days that isn't already a check, a
// bill's payment or a move between her accounts (ATM cash counts: it's spending). When it can't be
// read here: { why: 'phone' | 'bank' | 'match' }.
export function wcBankSide(depId) {
  if (!bankHere()) return { why: 'phone' };
  if (!st.bankSnap) return { why: 'bank' };
  const acct = bankForDeposit(depId), b = acct && view().banks.find((y) => y.a.id === acct);
  if (!b) return { why: 'match' };
  const skip = held(), from = addDays(today(), -30), to = today();
  const tx = bankAccounts().find((a) => a.id === acct)?.tx || [];
  const lines = tx.filter((t) => t.amount < 0 && t.day >= from && t.day <= to && (!skip.has(acct + '|' + t.id) || moves.isAtm(t.desc, t.amount))).map((t) => ({ amount: -t.amount, desc: t.desc }));
  return { inBank: b.balance, checks: pendingOn(acct), lines };
}
// Her bank charges to pick from (Jen, Dec 1: Pick it from your bank charges, and Find it): money out
// of her bank accounts from `from` to today, not already used for a check, a move or a payment.
export function chargesToPick(from) {
  if (!bankHere() || !st.bankSnap) return [];
  return bank.chargesOut(st.bankSnap, st.bankLinks || {}, { tz: zone(), from, to: today(), skip: held() });
}
export const bankName = (acct) => bankChoices().find((a) => a.id === acct)?.label || '';
// Her second tithe accounts (Jen, Nov 29: she can mark more than one): each one's link, and (on
// her phones, once checked) its name and balance. The first one marked is where each paycheck's
// second tithe is moved to.
export function titheAccounts() {
  const list = Object.entries(st.bankLinks || {}).filter(([, l]) => l.to === 'tithe' && !l.hidden);
  const v = bankHere() ? view() : null;
  return list.map(([acct, l]) => { const x = v?.tithes.find((y) => y.a.id === acct); return { acct, since: l.since || '', label: x?.label || '', balance: x ? x.balance : null }; });
}
export const titheAccount = () => titheAccounts()[0] || null;
// ATM withdrawals still to ask about (session 6b), on her phones: answered ones are on her
// settings (No thanks, Used it to pay something) or on envelope lines (Put some in envelopes).
export function atmAsksFor() {
  if (!bankHere() || !st.bankSnap) return [];
  const answered = [...(st.settings?.atmDone || []).filter((x) => !x.split), ...(st.cashMoves || []).map((m) => m.data?.atm).filter(Boolean)];
  return moves.atmAsks(bankAccounts(), { today: today(), answered });
}
export function depositHintsFor(toMark, skip = new Set()) {
  if (!bankHere() || !st.bankSnap) return {};
  return bank.depositHints(st.bankSnap, st.bankLinks || {}, toMark, { today: today(), tz: zone(), skip });
}

// ---------- the Balances screen ----------
function statusNote(s) {
  if (s.status === 'renew') return 'Your bank connection service needs renewing. Renew SimpleFIN at bridge.simplefin.org.';
  if (s.status === 'disabled') return 'SimpleFIN turned off Lifehack’s access. Connect again with a new setup token.';
  if (s.status === 'nokey') return 'Lifehack needs to be connected to your banks again, with a new setup token.';
  if (s.status === 'failed') return `Couldn't check your banks.${s.lastOkAt ? ` Showing ${when(s.lastOkAt)}.` : ''}`;
  return '';
}
const reconnect = (s) => ['disabled', 'nokey'].includes(s.status);
function txHtml(t, kind) {
  const x = bank.txText(t, kind);
  return `${x.plus ? '+' : ''}${esc(usd2(x.amount))} ${esc(x.desc)}${x.pending ? ' (pending)' : ''}, ${esc(dayInText(bank.txDay(t, zone())))}`;
}
const fold = (key) => !!st.bankFolds?.[key];
// A card's limit: a little bar of how much is used, and what's left.
function limitBar(x) {
  if (!x.limit) return '';
  const pct = Math.min(100, Math.round(x.used * 100));
  return `<div class="stack" style="gap:0.2rem;margin-top:0.3rem"><div class="progress" role="img" aria-label="${pct}% of the limit used"><span style="width:${pct}%;${x.used >= 0.9 ? 'background:var(--amber)' : ''}"></span></div>
    <div class="muted small">${esc(usd(Math.max(0, x.balance)))} of ${esc(usd(x.limit))} · ${x.left >= 0 ? `${esc(usd(x.left))} left` : `${esc(usd(-x.left))} over`}</div></div>`;
}
const roleText = (x) => (x.role === 'pay' ? 'Paycheck goes here' : x.role === 'tithe' ? 'Second tithe account' : '');
function checkRow(c) {
  const d = c.data, done = d.status === 'cleared';
  return `<button class="evrow" data-act="ckPage" data-id="${esc(c.id)}"><span class="what">${esc(checks.checkTitle(d))}<div class="muted small" style="font-weight:400">${done ? `Cleared ${esc(dayInText(d.clearedOn))}${d.tx?.pending ? ' (pending)' : ''}` : `Written ${esc(shortDay(d.written).slice(0, 9))}${d.note ? ' · ' + esc(d.note) : ''}`}</div></span><span class="money">${esc(usd2(d.amount))}</span></button>`;
}
// The checks part of an account that's open: Not taken out yet, + I wrote a check, Taken out.
function registerHtml(x) {
  const r = checks.registerOf(st.checks || [], today(), x.a.id);
  return `<p class="label" style="margin:0.6rem 0 0.3rem">Outstanding</p>${r.open.length ? r.open.map(checkRow).join('') : '<div class="muted small">None</div>'}
    ${canEdit() ? `<button class="btn2" data-act="ckAdd" data-acct="${esc(x.a.id)}" style="margin-top:0.4rem">${icon('plus', 20)} I wrote a check</button>` : ''}
    ${r.cleared.length ? `<p class="label" style="margin:0.6rem 0 0.3rem">Cleared</p>${r.cleared.map(checkRow).join('')}` : ''}`;
}
// SimpleFIN couldn't read an account this time, or left it out: it clears by itself (Jen, Dec 4).
export const RETRY_NOTE = 'Couldn’t update this time. Lifehack tries again at the next check.';
// No new balance for 2 days, with no sign-in problem: SimpleFIN is slow with that bank (Jen, Dec 4).
export const OLD_NOTE = 'Your bank hasn’t sent new numbers yet.';
function rowHtml(x) {
  const open = st.bankOpen === x.a.id, p = x.problem, owe = x.kind === 'bank' ? pendingOn(x.a.id) : 0;
  // More to say under a charge (C3: Big purchases adds Keep as big purchase). A section that has
  // some gives `chargeExtra`, (account id) → (charge) → html, read here as it's drawn: these two
  // files need each other, so neither may use the other while they're still loading (P02-006).
  const extras = open ? router.sections.filter((s) => s.chargeExtra).map((s) => s.chargeExtra(x.a.id)) : [];
  return `<div class="billrow" style="flex-direction:column;align-items:stretch"><button data-act="bankOpen" data-id="${esc(x.a.id)}" style="all:unset;cursor:pointer;display:block;min-height:56px" aria-expanded="${open}">
    <div class="kv" style="border:0;padding:0"><span class="title">${esc(x.label)}${roleText(x) ? `<div class="muted small" style="font-weight:400">${roleText(x)}</div>` : ''}</span><strong class="money">${x.kind === 'card' && x.balance < 0 ? `${esc(usd2(-x.balance))} credit` : owe >= 0.01 ? `${esc(usd2(checks.toSpend(x.balance, owe)))}<div class="muted small" style="font-weight:400;text-align:right">to spend</div>` : `${esc(usd2(x.balance))}${x.kind === 'card' ? ' owed' : ''}`}</strong></div>
    ${owe >= 0.01 ? `<div class="muted small">${esc(usd2(x.balance))} available · ${esc(usd2(owe))} in checks written</div>` : ''}
    ${x.pendingAmt >= 0.01 ? `<div class="muted small">${esc(usd2(x.posted))} posted · ${esc(usd2(x.pendingAmt))} pending</div>` : ''}
    <div class="muted small">${x.last ? `Last: ${txHtml(x.last, x.kind)}` : `No charges in the last ${bank.LOOK_BACK} days`}</div>${limitBar(x)}
    ${x.kind === 'card' && !x.card ? '<div class="small" style="color:var(--amber)">Needs credit limit and due date</div>' : ''}</button>
    ${p?.signIn ? `<div class="note" style="margin:0.3rem 0 0">${esc(p.msg || `${x.a.org || x.label} may need you to sign in again.`)}
      <button class="btn2" data-act="bankSite" style="margin-top:0.4rem;display:block;width:100%">Reconnect</button></div>` : p?.old ? `<div class="note" style="margin:0.3rem 0 0">Not updated since ${esc(when(p.since).slice(0, 3))}. ${OLD_NOTE}</div>` : p?.retry ? `<div class="note" style="margin:0.3rem 0 0">${RETRY_NOTE}</div>` : ''}
    ${open ? `<div style="padding-top:0.3rem">${x.kind === 'bank' ? registerHtml(x) : ''}<p class="label" style="margin:0.6rem 0 0.3rem">Recent</p>${x.a.tx.length ? (st.bankAllTx?.[x.a.id] ? x.a.tx : x.a.tx.slice(0, bank.RECENT_SHOWN)).map((t) => `<div class="muted small" style="padding:0.25rem 0">${txHtml(t, x.kind)}${moveNoteHtml(x.a.id, t)}${extras.map((f) => f(t)).join('')}</div>`).join('') : `<div class="muted small">None in the last ${bank.LOOK_BACK} days.</div>`}
      ${x.a.tx.length > bank.RECENT_SHOWN && !st.bankAllTx?.[x.a.id] ? `<button class="link small" data-act="bankAllTx" data-id="${esc(x.a.id)}">Show all ${x.a.tx.length}</button>` : ''}
      ${x.kind === 'card' && x.card ? `<div class="row" style="margin-top:0.5rem"><button class="btn2" data-act="cardPage" data-id="${esc(x.card.id)}">Open ${esc(x.card.data.name)}</button>${canEdit() ? `<button class="btn2" data-act="bankHide" data-id="${esc(x.a.id)}">Hide it</button>` : ''}</div>`
      : x.kind === 'card' ? (canEdit() ? cardToolsHtml(x) : '')
      : `${st.kindOpen === x.a.id ? `<div class="stack" style="margin-top:0.5rem">${kindHtml(x)}</div>` : ''}${canEdit() ? `<div class="row" style="margin-top:0.5rem"><button class="btn2" data-act="bankRelink" data-id="${esc(x.a.id)}" aria-expanded="${st.kindOpen === x.a.id}">Change account type</button><button class="btn2" data-act="bankHide" data-id="${esc(x.a.id)}">Hide it</button></div>` : ''}`}</div>` : ''}</div>`;
}
// A folded row: a label she put bank accounts behind, or the cards with no balance.
function foldHtml(key, title, list, total, kind) {
  const open = fold(key);
  return `<button class="foldrow" data-act="bankFold" data-k="${esc(key)}" aria-expanded="${open}"><span><span class="title">${esc(title)}</span>
    <div class="muted small">${list.length} ${kind === 'card' ? 'card' : 'account'}${list.length === 1 ? '' : 's'}${kind === 'card' ? '' : ` · ${esc(usd2(total))}`}</div></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? list.map(rowHtml).join('') : ''}`;
}
// "What is this account?" for a new bank account, at the top of Accounts. A card never asks up
// there: its choices are in its own row, where she's looking (Jen, Nov 30).
function askHtml(x) {
  return `<section class="card note stack"><strong>What is this account? ${esc(x.label)}</strong>${kindHtml(x)}</section>`;
}
// What kind of bank account it is (Jen, Nov 30): one dropdown, with today's answer picked, then
// only what that answer needs. Used on Balances and on an account's page in My money places.
// Every paycheck account is offered (session 3d): one that already has another bank account says
// so, and picking it moves it here (one bank account per paycheck account, matchDeposit).
const kindNow = (x) => (x.role === 'pay' ? 'pay' : x.role === 'tithe' ? 'tithe' : x.link?.to === 'bank' ? 'bank' : '');
export function kindHtml(x) {
  const s = st.settings?.pay, deps = depositsOf(s), split = !!s?.deposits?.length, groups = bank.groupsOf(st.bankLinks || {});
  const id = esc(x.a.id), naming = st.bankGroupFor === x.a.id, kind = st.bankKind?.acct === x.a.id ? st.bankKind.v : kindNow(x);
  const g = x.link?.group || '', tagged = kind === 'bank' && kindNow(x) === 'bank';
  const taken = new Set(Object.entries(st.bankLinks || {}).filter(([a, l]) => a !== x.a.id && !l.hidden && l.to?.startsWith('dep:')).map(([, l]) => l.to.slice(4)));
  const moving = deps.filter((d) => taken.has(d.id) && x.link?.to !== 'dep:' + d.id);
  const chip = (v, l, on) => `<button class="chip" data-act="bankMatch" data-id="${id}" data-v="${esc(v)}" data-g="" aria-pressed="${!!on}">${esc(l)}</button>`;
  const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
  return `<label class="stack" style="gap:0.3rem"><span>What kind of bank account is this?</span>
      <select class="input" id="bankKind" data-id="${id}">${opt('', 'Pick one', !kind)}${ACCT_KINDS.map(([v, l]) => opt(v, l, kind === v)).join('')}</select></label>
    ${kind === 'pay' ? `<span>Which paycheck account?</span><div class="chips">${deps.map((d) => chip('dep:' + d.id, split ? d.name : 'My paycheck account', x.link?.to === 'dep:' + d.id)).join('')}</div>
      ${moving.length ? `<span class="small">${esc(moving.map((d) => (split ? d.name : 'My paycheck account')).join(' and '))} ${moving.length === 1 ? 'is' : 'are'} on another bank account now. Picking ${moving.length === 1 ? 'it' : 'one'} moves it here.</span>` : ''}
      <button class="btn2" data-act="go" data-to="pay">${icon('plus', 20)} Add new paycheck account</button>` : ''}
    ${kind === 'bank' ? `<label class="stack" style="gap:0.3rem"><span>Do you want to add it to a filtered list?</span>
      <select class="input" id="bankTag" data-id="${id}">${opt('', 'Pick one', !tagged && !naming)}${opt('-', 'No thanks', tagged && !g && !naming)}${groups.map((t) => opt(t, `Yes, tag it ${t}`, tagged && g === t && !naming)).join('')}${opt('+', 'Yes, a new tag', naming)}</select></label>
      ${naming ? `<div class="row"><input class="input" id="bankGroupName" maxlength="24" autocomplete="off" placeholder="For example Old accounts" value="${esc(st.bankGroupText || '')}" style="flex:1"><button class="btn" data-act="bankGroupSave" data-id="${id}">Save</button></div>` : ''}` : ''}`;
}
// A bank card that isn't linked to one of her cards (Jen, Nov 30), right in its row:
// - one of her cards without a live balance has the same last 4: "Link to app record: Discover ••4417", one tap;
// - some of her cards have no live balance but none match: Add, and "Look for possible matches" lists them here;
// - none: Add credit limit and due date. Always "It's a bank account" and Hide it.
function cardToolsHtml(x) {
  const id = esc(x.a.id), free = (st.cards || []).filter((c) => !bank.bankCardOf(st.bankLinks, c.id));
  const l4 = bank.cardDraftOf(x.a).last4, same = l4 ? free.filter((c) => c.data.last4 === l4) : [];
  const name = (c) => esc(c.data.name + (c.data.last4 ? ` ••${c.data.last4}` : ''));
  const link = (c, cls) => `<button class="${cls}" data-act="bankMatch" data-id="${id}" data-v="card:${esc(c.id)}" data-g="" style="margin-top:0.5rem;width:100%">Link to app record: ${name(c)}</button>`;
  const looking = st.cardLook === x.a.id;
  return `${same.map((c) => link(c, 'btn')).join('')}
    <button class="${same.length ? 'btn2' : 'btn'}" data-act="cardFromBank" data-id="${id}" style="margin-top:0.5rem;width:100%">${icon('plus', 20)} Add credit limit and due date</button>
    ${free.length && !same.length ? (looking ? `<p class="label" style="margin:0.6rem 0 0.3rem">Possible matches</p>${free.map((c) => link(c, 'btn2')).join('')}`
      : `<button class="btn2" data-act="cardLook" data-id="${id}" style="margin-top:0.5rem;width:100%">Look for possible matches</button>`) : ''}
    <div class="row" style="margin-top:0.5rem"><button class="btn2" data-act="bankMatch" data-id="${id}" data-v="bank" data-g="">It's a bank account</button><button class="btn2" data-act="bankHide" data-id="${id}">Hide it</button></div>`;
}
const ACCT_KINDS = [['pay', 'An account I get paychecks in'], ['tithe', 'An account for my second tithes'], ['bank', 'Another bank account'], ['card', "None; it's a credit card"]];
// The two dropdowns (app.js sends their 'change' here). Second tithe and credit card save at once.
export async function bankKindPicked(acct, v) {
  if (!canEdit()) { toast(VIEW_ONLY); return render(); }
  st.bankGroupFor = null; st.bankGroupText = '';
  if (v === 'tithe' || v === 'card') return matchAs(acct, v, '');
  st.bankKind = v ? { acct, v } : null; render();
}
export async function bankTagPicked(acct, v) {
  if (!canEdit()) { toast(VIEW_ONLY); return render(); }
  if (v === '+') { st.bankGroupFor = acct; st.bankGroupText = ''; return render(); }
  st.bankGroupFor = null;
  if (!v) return render();
  return matchAs(acct, 'bank', v === '-' ? '' : v);
}
// Checks written over 60 days ago and still not taken out, and checks on an account this phone
// doesn't know any more (a bank connected again gives its accounts new ids).
function checksNotes(v) {
  const t = today(), old = checks.oldChecks(st.checks || [], t);
  const lost = checks.lostChecks(st.checks || [], v.banks.map((x) => x.a.id));
  return `${old.filter((c) => !lost.includes(c)).map((c) => `<button class="note" data-act="ckPage" data-id="${esc(c.id)}" style="display:block;width:100%;text-align:left;font:inherit;color:inherit">${esc(checks.checkTitle(c.data).replace(' · ', ' to '))} still outstanding (written ${esc(shortDay(c.data.written).slice(4, 9))}).</button>`).join('')}
    ${lost.length ? `<section class="card note stack"><strong>Checks with no account</strong>${lost.map(checkRow).join('')}</section>` : ''}`;
}

// ---------- a check: write one down, or see one ----------
const bankAccts = () => (st.bankSnap ? bankChoices() : []);
// The accounts a new check can come out of: her everyday ones, not those under a label like
// Savings or Not in use, as the prototype shows (Jen, Dec 1). One she started from stays.
const ckAccts = (keep = '') => bankAccts().filter((a) => !st.bankLinks?.[a.id]?.group || a.id === keep);
export function ckAddHtml() {
  const x = st.ckDraft, accts = ckAccts(x.acct);
  // Suggestions for To: her bills, earlier checks, and her payees in Contacts (session 7, tidy-up H).
  const payees = (st.contacts || []).filter((c) => c.data?.kind && c.data.kind !== 'person').map((c) => c.data.name);
  const names = [...new Set([...(st.bills || []).map((r) => r.data.name), ...(st.checks || []).map((c) => c.data.to), ...payees].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">How much</p><div class="amount money" aria-live="polite">${esc(usd2(Number(x.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="ckPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    ${accts.length > 1 ? `<section class="card stack"><p class="label" style="margin:0">Account</p><div class="chips">${accts.map((a) => `<button class="chip" data-act="ckAcct" data-acct="${esc(a.id)}" aria-pressed="${x.acct === a.id}">${esc(a.label)}</button>`).join('')}</div></section>` : ''}
    <label class="stack"><span class="label">To (optional)</span><input class="input" data-ckf="to" list="ckNames" maxlength="40" autocomplete="off" placeholder="For example Church" value="${esc(x.to)}"><datalist id="ckNames">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist></label>
    <label class="stack"><span class="label">Check number (optional)</span><input class="input" data-ckf="checkNo" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="For example 1042" value="${esc(x.checkNo)}"></label>
    <label class="stack"><span class="label">Written</span><input class="input" type="date" data-ckf="written" value="${esc(x.written)}" max="${esc(today())}"></label>
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-ckf="note" maxlength="60" autocomplete="off" value="${esc(x.note)}"></label>
    <p class="muted small" style="margin:0">Also for other payments that haven't cleared, like a bill paid by mail.</p>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="ckSave" ${Number(x.pad || 0) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="go" data-to="${st.ckAddBack || 'balances'}">Cancel</button></main>`;
}
export function ckPageHtml() {
  const c = (st.checks || []).find((x) => x.id === st.ckId);
  if (!c) return `<main class="screen"><p>Deleted.</p><button class="btn2" data-act="go" data-to="${st.ckBack || 'balances'}">Back</button></main>`;
  const d = c.data, accts = bankAccts(), here = accts.find((a) => a.id === d.acct);
  const kv = (k, v) => (v ? `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>` : '');
  return `<main class="screen">
    <section class="card"><div class="kv total"><span>${esc(checks.checkTitle(d))}</span><span class="money">${esc(usd2(d.amount))}</span></div>
      ${kv('Written', shortDay(d.written))}${kv('Account', here?.label || (accts.length || !d.acct ? 'No account yet' : ''))}${kv('Paid', paidWith(d))}${kv('Note', d.note)}
      ${d.status === 'cleared' ? `${kv('Cleared', shortDay(d.clearedOn))}${d.auto ? `<p class="muted small" style="margin:0.4rem 0 0">Your bank shows it${d.tx?.pending ? ' (pending)' : ''}, so Lifehack marked it.</p>` : ''}` : ''}</section>
    ${canEdit() && !here && accts.length && d.status === 'pending' ? `<section class="card note stack"><strong>Which account does it come out of?</strong><div class="chips">${accts.map((a) => `<button class="chip" data-act="ckMove" data-acct="${esc(a.id)}">${esc(a.label)}</button>`).join('')}</div></section>` : ''}
    ${canEdit() ? d.status === 'pending' ? `<button class="btn main" data-act="ckClear">Mark cleared</button><button class="btn2" data-act="ckCancel">Cancel this check</button><p class="muted small" style="margin:0">${d.from?.bill || d.from?.card ? ` ${esc(paidWith(d) || 'The bill')} goes back to Due.` : d.from?.firstTithe ? ' Your first tithe goes back to not sent.' : ''}</p>`
      : d.auto ? '<button class="btn2" data-act="ckNot">Not this one</button>'
      : '<button class="btn2" data-act="ckNot">Mark outstanding</button>' : ''}
    <button class="btn2" data-act="go" data-to="${st.ckBack || 'balances'}">Back</button></main>`;
}
// What a check from Mark paid or First tithe Sent paid: "Electric", "Discover card", "First tithe".
function paidWith(d) {
  if (d.from?.bill) return (st.bills || []).find((r) => r.id === d.from.bill)?.data.name || '';
  if (d.from?.card) { const n = (st.cards || []).find((r) => r.id === d.from.card)?.data.name; return n ? n + (/card$/i.test(n) ? '' : ' card') : ''; }
  return d.from?.firstTithe ? 'First tithe' : '';
}
// Cancelling a check that paid a bill or first tithe (Jen, Nov 29): the bill goes back to Due, or
// first tithe goes back to not sent. Returns an undo, or null when it paid nothing here.
async function unpayFor(c) {
  const f = c.data.from || {};
  if (f.bill || f.card) {
    const list = f.bill ? st.bills : st.cards, table = f.bill ? 'bills' : 'accounts', r = (list || []).find((x) => x.id === (f.bill || f.card));
    const after = r && unpay(r.data, c.id);
    if (!after) return null;
    const before = r.data;
    await store.put(table, after, { id: r.id }); r.data = after;
    return async () => { await store.put(table, before, { id: r.id }); r.data = before; };
  }
  if (f.firstTithe) {
    const r = (st.titheFirst || []).find((x) => x.id === f.firstTithe);
    if (!r) return null;
    await store.remove(r.id); st.titheFirst = st.titheFirst.filter((x) => x.id !== r.id);
    return async () => { await store.put('tithe_first', r.data, { id: r.id, date: r.data.date }); st.titheFirst = [...st.titheFirst, r]; };
  }
  return null;
}
function connectHtml(s) {
  if (s && !s.ready) return `<main class="screen"><p>Bank balances aren't set up yet. Jen needs to add the bank key first.</p><button class="btn2" data-act="go" data-to="money">Back</button></main>`;
  return `<main class="screen">
    <p>Lifehack can show every bank balance and what you owe on each card, with the last charge, and check them by itself every hour from 7 am to 11 pm.</p>
    <section class="card stack"><p class="label">1. On SimpleFIN</p><p style="margin:0">Sign in at <strong>bridge.simplefin.org</strong>, make a <strong>setup token</strong> for a new app (for Lifehack), and copy it.</p>
      <button class="btn2" data-act="bankSite">Open SimpleFIN</button></section>
    <section class="card stack"><p class="label">2. Here</p><label class="stack"><span>Paste the setup token</span><textarea class="input" id="bankToken" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="A long line of letters and numbers">${esc(st.bankToken || '')}</textarea></label>
      ${st.msg ? `<p class="bad" style="margin:0">${esc(st.msg)}</p>` : ''}
      <button class="btn main" data-act="bankConnect" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Connecting…' : 'Connect'}</button></section>
    <p class="muted small">Only your own phones can open your balances. Helpers' phones don't see them. Lifehack can only look; it can't move money.</p>
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}
export function balancesHtml() {
  if (!bankHere()) return `<main class="screen"><p>${st.helper ? 'Only her own phones show her bank balances.' : "Syncing isn't turned on yet. Jen needs to finish that first."}</p><button class="btn2" data-act="go" data-to="money">Back</button></main>`;
  fetchBank();
  const s = st.bankState;
  if (!s) return `<main class="screen"><p>${st.bankErr ? "Can't reach Lifehack. Check that the phone is on Wi-Fi or data, then try again." : 'Getting your balances…'}</p>${st.bankErr ? '<button class="btn main" data-act="bankReload">Try again</button>' : ''}</main>`;
  if (!s.connected || (st.bankReconnect && reconnect(s))) return connectHtml(s);
  const v = view(), note = statusNote(s);
  labelsNow = moveLabels();
  // Accounts or Cards (Jen, Nov 29): two tiles at the top, and only that kind below.
  const tab = st.bankTab === 'card' ? 'card' : 'bank', mine = (x) => (x.kind === 'card') === (tab === 'card');
  const ask = tab === 'card' ? null : v?.unmatched.find((x) => x.a.id === st.bankAsk && mine(x)) || v?.unmatched.find(mine);
  const toMatch = (k) => v?.unmatched.filter((x) => (x.kind === 'card') === (k === 'card')).length || 0;
  const tile = (k, ic, title, total, owed) => `<button class="tile ${k === 'card' ? 't-yellow' : 't-green'}" data-act="bankTab" data-k="${k}" aria-pressed="${tab === k}">${icon(ic, 30)}<span>${title}</span>
    <span class="money">${esc(usd2(total))}${owed ? ' owed' : ''}</span>${toMatch(k) && tab !== k ? `<span class="small" style="font-weight:400">${toMatch(k)} new to set up</span>` : ''}</button>`;
  return `<main class="screen">
    ${note ? `<section class="card note stack"><span>${esc(note)}</span>${reconnect(s) ? '<button class="btn" data-act="bankAgain">Connect again</button>' : s.status === 'renew' ? '<button class="btn2" data-act="bankSite">Open SimpleFIN</button>' : ''}</section>` : ''}
    ${v ? `<div class="tiles banktiles">${tile('bank', 'money', 'Accounts', v.inBank)}${tile('card', 'bill', 'Cards', v.owed, true)}</div>` : ''}
    ${ask ? askHtml(ask) : ''}
    ${st.bankSnap ? `<p class="muted" style="margin:0">Checked ${esc(when(st.bankSnap.fetchedAt))}</p>` : `<p>Your balances come at the next check${s.nextCheckAt ? `, about ${esc(when(s.nextCheckAt))}` : ''}.</p>`}
    ${st.bankBroken ? '<p class="bad">This phone couldn’t open your balances. Use Check now to retry.</p>' : ''}
    ${v && tab === 'bank' ? checksNotes(v) : ''}
    ${v ? `${tab === 'bank' ? `<section class="card"><div class="kv total"><span>In the bank</span><span class="money">${usd2(v.inBank)}</span></div>${ckLineHtml()}${v.top.map(rowHtml).join('')}${v.groups.map((g) => foldHtml('g:' + g.name, g.name, g.list, g.total, 'bank')).join('')}${v.banks.length ? '' : '<p class="muted">No bank accounts.</p>'}</section>`
    : `<section class="card"><div class="kv total"><span>Owed on cards</span><span class="money">${usd2(v.owed)}</span></div>${v.owing.map(rowHtml).join('')}${v.noBalance.length ? foldHtml('zero', 'No balance', v.noBalance, 0, 'card') : ''}${v.cards.length ? '' : '<p class="muted">No cards.</p>'}</section>`}
    ${v.general.map((m) => `<p class="note">${esc(m)}</p>`).join('')}
    ${v.hidden.filter(mine).length ? `<section class="card stack"><p class="label">Hidden</p>${v.hidden.filter(mine).map((x) => `<div class="kv"><span>${esc(x.label)}</span><button class="btn2" data-act="bankShow" data-id="${esc(x.a.id)}">Show it</button></div>`).join('')}<p class="muted small" style="margin:0">Not counted in totals.</p></section>` : ''}` : ''}
    <p class="muted small" style="margin:0">Updated every hour from 7 am to 11 pm.</p>
    <button class="btn main" data-act="bankCheck" ${st.busy ? 'disabled' : ''}>${st.busy ? 'Checking…' : 'Check now'}</button>
    <button class="btn2" data-act="bankStop">Stop checking my banks</button>
  </main>`;
}

// ---------- taps ----------
const BANK_ERRORS = {
  bad_token: "That isn't a setup token. Copy the whole token from SimpleFIN and paste it again.",
  token_used: 'That setup token was already used. Make a new one on SimpleFIN and paste it here.',
  simplefin_unreachable: "Couldn't reach SimpleFIN. Please try again in a few minutes.",
  bank_off: "Bank balances aren't set up yet. Jen needs to add the bank key first.",
  offline: "Can't reach Lifehack. Check that the phone is on Wi-Fi or data, then try again.",
  maintenance: 'Lifehack is being updated. Please try again in a few minutes.',
  slow_down: 'Too many tries. Please wait an hour, then try again.',
};
const bankError = (e) => BANK_ERRORS[e?.code] || `Something went wrong (${e?.code || 'unknown'}). Please try again.`;
async function saveLink(acct, patch) {
  const was = st.bankLinks[acct] || { acct, to: '', hidden: false };
  const data = { ...was, ...patch, acct, to: patch.to ?? was.to ?? '', hidden: patch.hidden ?? !!was.hidden };
  delete data.rid;
  for (const k of ['group', 'limit', 'since', 'auto', 'notMine']) if (data[k] == null || data[k] === '') delete data[k];
  const rid = await store.put('bankLinks', data, { id: was.rid || await bank.linkId(acct) });
  st.bankLinks[acct] = { ...data, rid };
}
// Her bank accounts (not cards, not hidden), for "Which bank account?" on the pay schedule.
export function bankChoices() {
  if (!st.bankSnap) return [];
  return st.bankSnap.accounts.filter((a) => !st.bankLinks?.[a.id]?.hidden && bank.kindOf(a, st.bankLinks?.[a.id]) === 'bank').map((a) => ({ id: a.id, label: bank.bankLabel(a) }));
}
export const bankForDeposit = (depId) => Object.entries(st.bankLinks || {}).find(([, l]) => l.to === 'dep:' + depId && !l.hidden)?.[0] || '';
// One bank account per paycheck account: matching one moves the match off any other.
export async function matchDeposit(acct, depId) {
  for (const [id, l] of Object.entries(st.bankLinks)) if (id !== acct && l.to === 'dep:' + depId) await saveLink(id, { to: 'bank' });
  await saveLink(acct, { to: 'dep:' + depId, group: null });
}
// A paycheck account takes its bank's own name once they're matched (Jen, Nov 29), so Money,
// bills and the "It came" questions say "Regions Checking ••1234", not "Account 1".
async function nameDeposit(acct, depId) {
  const a = st.bankSnap?.accounts.find((x) => x.id === acct), deps = st.settings?.pay?.deposits;
  const d = deps?.find((x) => x.id === depId);
  if (!a || !d) return;
  d.name = bank.bankLabel(a).slice(0, 40); d.acct = acct;
  await store.saveSettings(st.settings);
}
// She said what a bank account is. More than one can be a second tithe account.
export async function matchAs(acct, to, group) {
  st.bankKind = null; st.kindOpen = null; st.cardLook = null;
  if (to.startsWith('dep:')) { await matchDeposit(acct, to.slice(4)); await nameDeposit(acct, to.slice(4)); st.bankAsk = null; toast('Saved.'); return render(); }
  const was = st.bankLinks[acct];
  await saveLink(acct, { to, auto: null, notMine: to === 'card' || null, group: to === 'bank' ? group || null : null, since: to === 'tithe' ? (was?.to === 'tithe' && was.since) || today() : null });
  st.bankGroupFor = null; st.bankGroupText = ''; st.bankAsk = null;
  toast(to === 'tithe' ? 'Saved. It counts in your second tithe now.' : group ? `Saved under ${group}.` : 'Saved.');
  render();
}
export async function balancesAction(act, b) {
  const d = b.dataset, token = () => store.getMeta('token');
  switch (act) {
    case 'ckAdd': {
      if (!canEdit()) { toast(VIEW_ONLY); return true; }
      // From Balances an account is picked already; from Outstanding checks she picks it (Jen, Dec 1),
      // unless she has only one.
      const one = ckAccts().length === 1 ? ckAccts()[0].id : '';
      st.ckDraft = { acct: d.acct || one, pad: '', to: '', checkNo: '', written: today(), note: '' }; st.ckAddBack = d.back || 'balances';
      set({ screen: 'ckAdd', msg: '' }); return true;
    }
    case 'ckPad': st.ckDraft.pad = padPress(st.ckDraft.pad || '', d.k); render(); return true;
    case 'ckAcct': st.ckDraft.acct = d.acct; render(); return true;
    case 'ckSave': {
      const x = st.ckDraft, { data, error } = checks.cleanCheck({ ...x, amount: x.pad }, today());
      if (error) { set({ msg: error }); return true; }
      const id = await putCheck(null, data);
      st.ckDraft = null; st.bankOpen = data.acct;
      set({ screen: st.ckAddBack || 'balances', msg: '' });
      offerUndo(`Saved ${checks.checkTitle(data)}: ${usd2(data.amount)}.`, async () => { await store.remove(id); st.checks = st.checks.filter((c) => c.id !== id); });
      autoClear().catch(() => {});
      return true;
    }
    case 'ckPage': st.ckId = d.id; st.ckBack = d.back || 'balances'; set({ screen: 'ckPage', msg: '' }); return true;
    case 'ckClear': case 'ckCancel': case 'ckNot': case 'ckMove': {
      const c = (st.checks || []).find((x) => x.id === st.ckId);
      if (!c) return true;
      const was = c.data;
      if (act === 'ckCancel' && was.from && paidWith(was)) {
        const what = paidWith(was), no = checks.checkTitle(was).split(' · ')[0];
        if (!confirm(`Cancel ${no.toLowerCase()}? ${was.from.firstTithe ? 'Your first tithe goes back to not sent.' : `${what} goes back to Due.`}`)) return true;
        await putCheck(c.id, { ...was, status: 'cancelled' });
        const back = await unpayFor(c);
        st.bankOpen = was.acct;
        set({ screen: st.ckBack || 'balances', msg: '' });
        offerUndo(`${no}: Cancelled. ${was.from.firstTithe ? 'First tithe not sent.' : `${what} is Due again.`}`, async () => { await putCheck(c.id, was); if (back) await back(); });
        return true;
      }
      const data = act === 'ckClear' ? { ...was, status: 'cleared', clearedOn: today(), auto: false, tx: null }
        : act === 'ckCancel' ? { ...was, status: 'cancelled' }
        : act === 'ckMove' ? { ...was, acct: d.acct }
        : { ...was, status: 'pending', clearedOn: '', auto: false, tx: null, notTx: was.tx ? [...(was.notTx || []), was.tx.key] : was.notTx || [] };
      await putCheck(c.id, data);
      st.bankOpen = data.acct;
      set({ screen: act === 'ckMove' ? 'ckPage' : st.ckBack || 'balances', msg: '' });
      const words = { ckClear: 'Marked cleared.', ckCancel: 'Cancelled.', ckNot: 'Marked outstanding.', ckMove: 'Saved.' }[act];
      offerUndo(`${checks.checkTitle(data)}: ${words}`, async () => { await putCheck(c.id, was); });
      return true;
    }
    // Add it to my cards (session 3a): the bank's name and last 4 filled in, and a limit typed
    // here carried over. Saving it links the two (money.js, cardSave).
    case 'cardFromBank': {
      const a = st.bankSnap?.accounts.find((x) => x.id === d.id);
      if (!a) return true;
      const { name, last4 } = bank.cardDraftOf(a), lim = st.bankLinks?.[a.id]?.limit;
      st.kdraft = { kind: 'card', name, last4, apr: '', promoApr: '', promoEnds: '', dueDay: 1, minPayment: '', plannedPayment: '', limit: lim ? String(lim) : '', nextDue: '', notes: '', statementName: '', payments: [], id: null, accountId: '', fromBank: a.id, back: d.back || 'balances' };
      set({ screen: 'cardEdit', msg: '' }); return true;
    }
    case 'bankReload': st.bankErr = ''; st.bankAt = 0; fetchBank({ force: true }); render(); return true;
    // SimpleFIN's own site, in a new tab: where she signs in to a bank again, renews, or makes a token.
    case 'bankSite': window.open(SIMPLEFIN, '_blank', 'noopener'); return true;
    // Not a move (session 6b): this pair isn't money moved between her accounts. Kept on her
    // settings (the last 60), with the charge's amount and day so it holds when the bank re-numbers it.
    case 'notMove': {
      const pair = bankMoves()[d.k];
      if (!pair) return true;
      const list = bankAccounts(), save = (key) => { const a = list.find((x) => key.startsWith(x.id + '|')), t = a?.tx.find((y) => a.id + '|' + y.id === key); return t ? moves.savedCharge(a.id, t) : null; };
      const before = st.settings.notMove || [];
      let next = before;
      for (const k of [d.k, pair.other]) { const x = save(k); if (x) next = moves.keepSaved(next, x); }
      st.settings.notMove = next; await store.saveSettings(st.settings); render();
      offerUndo("OK. It won't be shown as a move.", async () => { st.settings.notMove = before; await store.saveSettings(st.settings); });
      return true;
    }
    case 'bankAllTx': (st.bankAllTx ||= {})[d.id] = true; render(); return true;
    case 'bankOpen': st.bankOpen = st.bankOpen === d.id ? null : d.id; st.bankLimitText = null; render(); return true;
    case 'bankAgain': st.bankReconnect = true; st.bankToken = ''; set({ msg: '' }); return true;
    case 'bankConnect': {
      const t = String(st.bankToken || '').trim();
      if (!t) { set({ msg: 'Paste the setup token from SimpleFIN first.' }); return true; }
      try {
        const state = await busy(async () => account.api('/api/bank/connect', { method: 'POST', token: await token(), body: { token: t, tz: zone() } }));
        st.bankBroken = false;
        await store.setMeta('bankKept', null); // a new connection starts fresh
        await takeState(state);
        st.bankToken = ''; st.bankReconnect = false;
        toast(st.bankSnap ? 'Connected. Your balances are in.' : 'Connected. Your balances come at the next check.');
        set({ msg: '' });
      } catch (e) { set({ msg: bankError(e) }); }
      return true;
    }
    case 'bankCheck': {
      try {
        const state = await busy(async () => account.api('/api/bank/refresh', { method: 'POST', token: await token() }));
        st.bankBroken = false; await takeState(state); toast(st.bankBroken ? 'Checked, but this phone couldn’t open your balances. Tell Jen.' : 'Checked your banks.'); render();
      } catch (e) {
        if (e.code === 'too_soon') toast(`Checked a few minutes ago. You can check again in ${Math.max(1, Math.ceil(((st.bankState?.canCheckAt || Date.now()) - Date.now()) / 60000))} minutes.`);
        else if (e.code === 'too_many_today') toast('Lifehack has checked as often as it can today. It checks again in the morning.');
        else toast(bankError(e));
      }
      return true;
    }
    case 'bankMatch': await matchAs(d.id, d.v, d.g || ''); return true;
    case 'bankGroupNew': st.bankGroupFor = st.bankGroupFor === d.id ? null : d.id; st.bankGroupText = ''; render(); return true;
    case 'bankGroupSave': {
      const g = bank.cleanGroup(st.bankGroupText);
      if (!g) { toast('Type a name for the label first, like Old accounts.'); return true; }
      await matchAs(d.id, 'bank', g); return true;
    }
    case 'bankTab': st.bankTab = d.k; st.bankOpen = null; st.bankLimitText = null; render(); return true;
    case 'bankFold': (st.bankFolds ||= {})[d.k] = !st.bankFolds[d.k]; render(); return true;
    case 'bankLimit': {
      const { limit, error } = bank.cleanLimit(st.bankLimitText ?? (typeof document === 'undefined' ? '' : document.getElementById('bankLimit')?.value));
      if (error) { toast(error); return true; }
      await saveLink(d.id, { limit }); st.bankLimitText = null; toast(limit ? `Limit saved: ${usd(limit)}.` : 'Limit taken off.'); render(); return true;
    }
    // Change account type (Jen, Nov 30): the question opens right in the account's row.
    case 'bankRelink': st.kindOpen = st.kindOpen === d.id ? null : d.id; st.bankKind = null; st.bankGroupFor = null; render(); return true;
    case 'cardLook': st.cardLook = d.id; render(); return true;
    case 'bankHide': await saveLink(d.id, { hidden: true }); st.bankOpen = null; toast("Hidden. It's at the bottom if you want it back."); render(); return true;
    case 'bankShow': await saveLink(d.id, { hidden: false }); render(); return true;
    case 'bankStop': {
      if (!confirm('Stop checking your banks? Lifehack forgets the connection and your balances. Your SimpleFIN subscription stays until you cancel it on their site.')) return true;
      try {
        await busy(async () => account.api('/api/bank/disconnect', { method: 'POST', token: await token() }));
        st.bankState = { connected: false, ready: true }; st.bankSnap = null; await store.setMeta('bankKept', null);
        toast('Stopped. To stop paying SimpleFIN too, cancel it at bridge.simplefin.org, under your account.');
        set({ screen: 'money', msg: '' });
      } catch (e) { toast(bankError(e)); }
      return true;
    }
  }
  return false;
}

export const section = {
  load: loadLinks,
  screens: {
    balances: { tab: 'more', draw: () => withMenu(st.bankState && !st.bankState.connected ? 'Connect my banks' : 'Balances', 'money', balancesHtml(), 'money') },
    herChecks: { tab: 'more', draw: () => withMenu('Her checks', 'money', herChecksHtml(), 'money') },
    ckAdd: { tab: 'more', draw: () => withMenu('I wrote a check', 'money', ckAddHtml(), st.ckAddBack || 'balances') },
    ckPage: { tab: 'more', draw: () => withMenu('Check', 'money', ckPageHtml(), st.ckBack || 'balances') },
    checks: { tab: 'more', draw: () => withMenu('Outstanding checks', 'money', checksHtml(), 'money') },
  },
  act: balancesAction,
  edits: ['cardFromBank', 'ckAdd', 'ckSave', 'ckClear', 'ckCancel', 'ckNot', 'ckMove', 'bankConnect', 'bankMatch', 'bankRelink', 'bankHide', 'bankShow', 'bankStop', 'bankAgain', 'bankGroupNew', 'bankGroupSave', 'bankLimit', 'notMove'],
};
