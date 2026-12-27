// My money places (session 3d, docs/MONEY-PLACES-PLAN.md, Jen OK'd Nov 30): every bank account,
// card and cash envelope she has in one list, with what each one is for.
// Part of the screens (public/js/app.js is the router).
//
// Nothing new is saved. The list is put together each time from what's already saved: the pay
// schedule (Where it goes), the bank links Balances writes, each bill's and card's Paid from, her
// cards and her envelopes. So "What it's for" changed here, on Balances or in the pay schedule is
// the one saved answer, and all three show it.
import { depositsOf, depositFor } from '../core/pay.js';
import { usd, usd2, rateText, everyText } from '../core/money.js';
import { cardName } from '../core/bank.js';
import * as cash from '../core/cash.js';
import * as checks from '../core/checks.js';
import { icon } from '../icons.js';
import { canEdit, esc, set, st, toast, when, withMenu } from './ui.js';
import { bankHere, bankView, bankCardRow, kindHtml, matchAs, needsDetailsCards, fetchBank } from './balances.js';
import { payList } from './money.js';
import { envAmount, cashTotal } from './cash.js';

const pill = (t, warn = false) => `<span class="small" style="display:block;font-weight:700;color:${warn ? 'var(--amber)' : 'var(--accent-deep)'}">${esc(t)}</span>`;
const pay = () => st.settings?.pay || null;
const split = () => !!pay()?.deposits?.length;
// Her paycheck accounts, in the pay schedule's order (none before she sets her pay schedule).
const deps = () => (pay() ? depositsOf(pay()) : []);
const depName = (d) => (split() ? d.name : 'My paycheck account');
const depOfRow = (x) => (x.role === 'pay' ? deps().find((d) => 'dep:' + d.id === x.link.to) || null : null);
// The bank account Balances links to a paycheck account, if it's in today's list (not hidden).
const rowOfDep = (v, d) => v?.banks.find((x) => x.link?.to === 'dep:' + d.id) || null;
// The bills and card payments paid from one paycheck account.
const billsFrom = (depId) => payList().filter((p) => depositFor(pay(), p.record.accountId).id === depId).sort((a, b) => a.name.localeCompare(b.name));
function billsPill(depId) {
  const n = billsFrom(depId).length;
  return n ? pill(`${n} bill${n === 1 ? '' : 's'} come${n === 1 ? 's' : ''} out of here`) : '';
}
function bankPills(x) {
  const d = depOfRow(x);
  return (d ? pill('Paycheck goes here') + billsPill(d.id) : '') + (x.role === 'tithe' ? pill('Second tithe') : '') + (x.group ? pill(x.group) : '');
}
const row = (attrs, name, pills, right = '', sub = '') => `<button class="evrow" ${attrs}><span class="what" style="flex:1;min-width:0">${esc(name)}${sub ? `<div class="muted small" style="font-weight:400">${sub}</div>` : ''}${pills ? `<div style="margin-top:0.15rem">${pills}</div>` : ''}</span>${right ? `<span class="money" style="text-align:right">${right}</span>` : ''}<span class="chev">${icon('chevron')}</span></button>`;
const total = (label, v) => `<div class="kv total"><span>${label}</span><span class="money">${esc(usd2(v))}</span></div>`;
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');

// What the list shows, in the order it shows it.
function lists() {
  const v = bankView();
  const notConnected = deps().filter((d) => !rowOfDep(v, d));
  const cards = [...(st.cards || [])].sort((a, b) => a.data.name.localeCompare(b.data.name));
  return { v, notConnected, cards, others: needsDetailsCards(), envs: cash.sortEnvelopes(st.cash || []) };
}
// The tile on Money, purple, next to Tithes (Jen, Dec 1): "8 accounts · 2 cards · 3 envelopes".
export function placesTileHtml() {
  const { v, notConnected, cards, others, envs } = lists();
  const n = (v ? v.banks.length : 0) + notConnected.length, c = cards.length + others.length, e = envs.length;
  const plural = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  return `<button class="tile t-purple" data-act="go" data-to="places">${icon('list', 28)}<span class="tt">My money places</span><span class="small">${plural(n, 'account')} · ${plural(c, 'card')} · ${plural(e, 'envelope')}</span></button>`;
}

export function placesHtml() {
  if (bankHere()) fetchBank();
  const her = bankHere(), { v, cards, others, envs } = lists();
  const bankRow = (x) => row(`data-act="placeBank" data-id="${esc(x.a.id)}"`, x.label, bankPills(x), esc(usd2(x.balance)));
  // Bank accounts: her paycheck accounts first (pay schedule order), then second tithe, then the
  // rest by balance; ones she put under a label fold away at the bottom, as on Balances.
  const payRows = deps().map((d) => { const x = rowOfDep(v, d);
    return x ? bankRow(x) : row(`data-act="placeDep" data-id="${esc(d.id)}"`, depName(d), pill('Paycheck goes here') + billsPill(d.id) + (v ? pill('Not connected to your bank', true) : ''));
  }).join('');
  const rest = v ? v.top.filter((x) => !depOfRow(x)).map(bankRow).join('') : '';
  const groups = v ? v.groups.map((g) => { const open = !!st.bankFolds?.['p:' + g.name];
    return `<button class="foldrow" data-act="bankFold" data-k="p:${esc(g.name)}" aria-expanded="${open}"><span><span class="title">${esc(g.name)}</span><div class="muted small">${g.list.length} account${g.list.length === 1 ? '' : 's'} · ${esc(usd2(g.total))}</div></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>${open ? g.list.map(bankRow).join('') : ''}`;
  }).join('') : '';
  const bankNote = !her ? `<p class="muted small" style="margin:0.4rem 0 0">${st.helper ? 'Her other bank accounts and every balance show only on her own phones.' : 'Your other bank accounts and every balance show here once syncing is turned on.'}</p>`
    : v ? '' : st.bankState?.connected ? '<p class="muted small" style="margin:0.4rem 0 0">Your balances come at the next check.</p>'
    : `<p class="muted small" style="margin:0.4rem 0 0">Connect your banks to see every account here with its balance.</p><button class="btn2" data-act="go" data-to="balances" style="margin-top:0.4rem">Connect my banks</button>`;
  // Cards: hers, with what she owes from her bank (her phones) or what she typed (Jen's phone),
  // then the cards her bank found that she hasn't added yet: to her it's one list of cards.
  const many = deps().length > 1;
  const cardRows = cards.map((r) => { const c = r.data, x = bankCardRow(r.id);
    return row(`data-act="cardPage" data-id="${esc(r.id)}" data-back="places"`, cardName(c, x?.a),
      (many ? pill(`Paid from ${depositFor(pay(), c.accountId).name}`) : '') + (v && !x ? pill('No live balance linked', true) : ''),
      x ? `${esc(usd2(Math.max(0, x.balance)))}<div class="muted small" style="font-weight:400">owed</div>` : '', x ? '' : `${esc(rateText(c))} · due on the ${esc(c.dueDay === -1 ? 'last day' : ordinal(c.dueDay))}`);
  }).join('');
  const otherRows = others.map((x) => row(`data-act="cardFromBank" data-id="${esc(x.id)}" data-back="places"`, x.label, pill('Needs credit limit and due date', true), esc(usd2(Math.max(0, x.balance))))).join('');
  // Cash envelopes, second tithe first.
  const envRows = envs.map((r) => row(`data-act="envPage" data-id="${esc(r.id)}" data-back="places"`, r.data.name, r.data.tithe ? pill('Second tithe') : '', esc(usd2(envAmount(r))))).join('');
  return `<main class="screen">
    <p style="margin:0">${!st.helper ? 'Every account, card and envelope you have, and what each one is for.' : 'Her paycheck accounts, cards and envelopes, and what each one is for.'}</p>
    <section class="card"><p class="label">Bank accounts</p>${v ? total('In the bank', v.inBank) : ''}${payRows}${rest}${groups}
      ${payRows || rest || groups ? '' : `<p class="muted" style="margin:0">${pay() ? 'No bank accounts yet.' : 'Set your pay schedule to see your paycheck accounts here.'}</p>`}${bankNote}</section>
    <section class="card"><p class="label">Cards</p>${v ? total('Owed on cards', v.owed) : ''}${cardRows + otherRows || '<p class="muted" style="margin:0">No cards yet.</p>'}</section>
    <section class="card"><p class="label">Cash envelopes</p>${envs.length ? total('Cash', cashTotal()) : ''}${envRows || '<p class="muted" style="margin:0">No envelopes yet.</p>'}</section>
    ${canEdit() ? `<div class="row"><button class="btn2" style="flex:1" data-act="cardNew" data-back="places">${icon('plus', 20)} Add a card</button><button class="btn2" style="flex:1" data-act="envOpen" data-back="places">${icon('plus', 20)} Add an envelope</button></div>` : ''}
    <p class="muted small" style="margin:0">${her ? 'What each place is for is saved once. Change it here, on Balances or in your pay schedule, and it changes everywhere. ' : ''}Which account a bill is paid from is on the bill.</p>
    <button class="btn2" data-act="go" data-to="money">Back</button></main>`;
}

const billRows = (depId, back) => {
  const list = billsFrom(depId);
  return `<section class="card"><p class="label">Bills that come out of here</p>${list.length ? list.map((p) => `<button class="evrow" data-act="${p.card ? 'cardPage' : 'billEdit'}" data-id="${esc(p.id)}" data-back="${back}"><span class="what">${esc(p.name)}<div class="muted small" style="font-weight:400">${p.card ? 'Card payment' : esc(everyText(p.record.every))}</div></span><span class="money">${p.varies ? 'About ' : ''}${esc(usd(p.amount))}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">None yet.</p>'}
    ${list.length ? '<p class="muted small" style="margin:0.4rem 0 0">To move a bill to another account, open it and change Paid from.</p>' : ''}</section>`;
};
// One bank account: what's in it, what it's for (the same question as Balances), its bills.
const placeRow = () => bankView()?.banks.find((x) => x.a.id === st.placeId) || null;
export function placeBankHtml() {
  const x = placeRow();
  if (!x) return '<main class="screen"><p>That account isn\'t in your list now.</p><button class="btn2" data-act="go" data-to="places">Back</button></main>';
  // The big number is what's left after her checks, with how it got there underneath (Jen, Dec 1).
  const d = depOfRow(x), owe = checks.pendingTotal(st.checks || [], x.a.id), line = (k, v) => `<div class="muted small">${k}: ${esc(usd2(v))}</div>`;
  return `<main class="screen">
    <section class="card stack" style="text-align:center"><p class="label" style="margin:0">${owe >= 0.01 ? 'To spend' : 'In it now'} · checked ${esc(when(st.bankSnap.fetchedAt))}</p><div class="amount money">${esc(usd2(checks.toSpend(x.balance, owe)))}</div>
      ${line('Currently posted', x.posted)}${x.pendingAmt >= 0.01 ? line('After pending', x.balance) : ''}${owe >= 0.01 ? line('After checks', checks.toSpend(x.balance, owe)) : ''}</section>
    <section class="card stack"><p class="label" style="margin:0">What it's for</p>${canEdit() ? kindHtml(x) : bankPills(x) || '<span class="muted">Not set</span>'}
      <p class="muted small" style="margin:0">Balances and your pay schedule show the same answer.</p></section>
    ${d ? billRows(d.id, 'placeBank') : ''}
    <button class="btn2" data-act="placeBal" data-id="${esc(x.a.id)}">See its charges and checks</button>
    <button class="btn2" data-act="go" data-to="places">Back</button></main>`;
}
// A paycheck account with no bank account connected (or any paycheck account on Jen's phone).
export function placeDepHtml() {
  const d = deps().find((x) => x.id === st.placeDepId);
  if (!d) return '<main class="screen"><p>That account isn\'t in your pay schedule now.</p><button class="btn2" data-act="go" data-to="places">Back</button></main>';
  const v = bankView(), x = rowOfDep(v, d);
  const free = v ? v.banks.filter((b) => !b.role) : [];
  const ask = !bankHere() ? `<p class="muted small" style="margin:0">${st.helper ? 'Its balance shows only on her own phones.' : 'Its balance shows here once syncing is turned on.'}</p>`
    : x ? `<section class="card stack"><span>Connected to ${esc(x.label)}.</span><button class="btn2" data-act="placeBank" data-id="${esc(x.a.id)}">Open it</button></section>`
    : v ? `<section class="card note stack"><strong>Which bank account is this?</strong><span class="small">Pick it, so Money can show what you have to spend until its money comes.</span>
      ${canEdit() ? `<div class="chips">${free.map((b) => `<button class="chip" data-act="placeDepPick" data-id="${esc(b.a.id)}" data-d="${esc(d.id)}">${esc(b.label)}</button>`).join('') || '<span class="small">None of your bank accounts are free to pick.</span>'}</div>` : ''}</section>`
    : '<section class="card stack"><span>Connect your banks to see what\'s in it.</span><button class="btn2" data-act="go" data-to="balances">Connect my banks</button></section>';
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">Paycheck goes here</p>
      <div>${d.fixed != null ? `${esc(usd2(d.fixed))} of each paycheck` : "What's left of each paycheck"}${d.daysBefore ? `, ${d.daysBefore} day${d.daysBefore === 1 ? '' : 's'} before payday` : ', on payday'}</div>
      <button class="btn2" data-act="go" data-to="pay">Change pay schedule</button></section>
    ${ask}
    ${billRows(d.id, 'placeDep')}
    <button class="btn2" data-act="go" data-to="places">Back</button></main>`;
}

async function placesAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'placeBank': st.placeId = d.id; st.bankKind = null; st.bankGroupFor = null; set({ screen: 'placeBank', msg: '' }); return true;
    case 'placeDep': st.placeDepId = d.id; set({ screen: 'placeDep', msg: '' }); return true;
    case 'placeBal': st.bankTab = 'bank'; st.bankOpen = d.id; set({ screen: 'balances', msg: '' }); return true;
    // Which bank account a paycheck account is: the same saved answer as Balances, then its page.
    case 'placeDepPick': {
      if (!bankView()?.banks.some((x) => x.a.id === d.id)) { toast('That account isn\'t in your list now.'); return true; }
      await matchAs(d.id, 'dep:' + d.d, '');
      st.placeId = d.id; set({ screen: 'placeBank', msg: '' }); return true;
    }
  }
  return false;
}

export const section = {
  screens: {
    places: { tab: 'more', draw: () => withMenu('My money places', 'money', placesHtml(), 'money') },
    placeBank: { tab: 'more', draw: () => withMenu(placeRow()?.label || 'Bank account', 'money', placeBankHtml(), 'places') },
    placeDep: { tab: 'more', draw: () => withMenu((() => { const x = deps().find((y) => y.id === st.placeDepId); return x ? depName(x) : 'Paycheck account'; })(), 'money', placeDepHtml(), 'places') },
  },
  act: placesAction,
  edits: ['placeDepPick'],
};
