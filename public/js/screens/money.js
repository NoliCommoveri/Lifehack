// Money: bills, cards, paychecks.
// Part of the screens (public/js/app.js is the router).
import { billForCar } from './car.js';
import * as money from '../core/money.js';
import * as store from '../core/store.js';
import { depositsOf, arrivals, depositFor, depositsToMark, nextPayday, depositDay, paycheckTotal, paydays, DEFAULT_DEPOSIT } from '../core/pay.js';
import { everydayWeekly, wcDay } from '../core/whichcard.js';
import { titheOf } from '../core/tithes.js';
import { wcAct, wcDetailLines, wcFormHtml, wcInput, wcLinkHtml, wcPageHtml, wcTapNames, wcEditTaps, wcTileHtml } from './cardview.js';
import { addDays, daysBetween } from '../core/dates.js';
import { icon } from '../icons.js';
import { canEdit, dayInText, esc, offerUndo, render, renderLate, set, shortDay, st, toast, today, when, zone } from './ui.js';
import { txText, statementGuess, LOOK_BACK, bankCardOf, cardPaymentRows, cardName } from '../core/bank.js';
import { mdyShort } from './calendar.js';
import { withMenu } from './ui.js';
import { placesTileHtml } from './places.js';
import { secondTitheNow, titheStillToMove, firstTitheLeft } from './tithes.js';
import { chargesToPick, fetchBank, needsDetailsCards, spendFor, helperChecksTileHtml, moneyCardHtml, billHintsFor, depositHintsFor, titheAccount, bankCardRow, cardOwed, wcBankSide, bankChoices, bankForBill, freeBankCards, linkCard, matchCards, putCheck, bankHere, atmAsksFor, bankName, bankGlance } from './balances.js';
import * as moves from '../core/moves.js';
import { sortEnvelopes } from '../core/cash.js';
import { addMove, removeMove, envAmount, cashTileHtml, cashTotal } from './cash.js';
import * as checks from '../core/checks.js';
// ---------- Phase 4: Money (Fix 8) ----------
// Bills and card payments, marked Paid by hand (no autopay, no bill reminders), what's due
// before her money comes, "I got paid" with both tithes and what's left, the payoff calculator
// and which card to use. Her paycheck can land in more than one account on different days
// (Settings → Pay schedule → Where it goes): each account has its own "until" window, each
// bill says which account pays it, and the paycheck is saved once every deposit is in.
export const { usd, usd2 } = money;
const paycheckId = (payday) => 'paycheck-' + payday; // one record per payday, so her phones agree
export async function loadMoney() {
  st.bills = await store.all('bills');
  st.cards = (await store.all('accounts')).filter((r) => r.data.kind === 'card');
  st.paychecks = {};
  for (const r of await store.all('paychecks')) st.paychecks[r.data.payday] = r.data;
}
export const payList = () => money.payables(st.bills || [], st.cards || [], cardOwed());
const payById = (id) => payList().find((p) => p.id === id);
const multiAccounts = () => depositsOf(st.settings.pay).length > 1;
// Each account's pay period: from today to the day before its next money (or the one after).
function accountPeriods(ahead = false) {
  const s = st.settings.pay, t = today(), all = payList();
  if (!s) {
    const end = addDays(t, 13);
    return [{ d: null, from: t, end, arrive: null, ...money.period(all, { from: t, end, paidSince: addDays(t, -14), current: true }) }];
  }
  return depositsOf(s).map((d) => {
    const a = arrivals(s, d, t);
    if (!a.next) return null;
    const list = all.filter((p) => depositFor(s, p.record.accountId).id === d.id);
    if (!ahead) return { d, list, from: t, end: addDays(a.next.day, -1), arrive: a.next, ...money.period(list, { from: t, end: addDays(a.next.day, -1), paidSince: a.last?.day || addDays(t, -14), current: true }) };
    const b = arrivals(s, d, a.next.day);
    return { d, from: a.next.day, end: addDays(b.next.day, -1), arrive: b.next, ...money.period(list, { from: a.next.day, end: addDays(b.next.day, -1), current: false }) };
  }).filter(Boolean);
}
const stillDue = (periods) => periods.reduce((t, x) => t + x.still, 0);
function billRowHtml(r, { ahead = false } = {}) {
  const p = r.p, late = r.state === 'late';
  const amt = `${r.about ? 'about ' : ''}${usd(r.amount)}${p.card && !p.planned && r.state !== 'paid' ? ' minimum' : ''}`;
  const lastPay = r.state === 'paid' ? r.pay : null;
  const pill = r.state === 'paid' ? `<span class="pill paid">Paid ${esc(mdyShort(r.date))}</span> <span class="muted small">next due ${esc(mdyShort(p.nextDue))}</span>${lastPay?.auto ? `<div class="muted small">${esc(usd2(lastPay.amount))} from your bank</div>` : ''}`
    : `<span class="pill ${late ? 'late' : 'due'}">${late ? 'Was due' : 'Due'} ${esc(mdyShort(r.date))}</span>`;
  const canPay = !ahead && r.state !== 'paid' && r.date === p.nextDue && canEdit();
  // Phase 9: a charge in her bank that looks like this bill. Only her tap marks a bill paid (Fix 8); a card payment her card's own account shows is logged by itself (Jen, Dec 1).
  const h = canPay ? st.billHints?.[p.id] : null;
  return `<div class="billrow"><div class="body"><div class="title">${esc(p.name)}</div><div class="muted money">${esc(amt)}</div><div>${pill}</div>
    ${h ? `<div class="small" style="margin-top:0.3rem"><strong>Payment found:</strong> ${esc(usd2(h.amount))} ${esc(h.desc)}${h.pending ? ' (pending)' : ''}, ${esc(dayInText(h.day))}.</div>` : ''}</div>
    ${canPay ? `<button class="btn" data-act="billPaid" data-id="${esc(p.id)}" ${h ? `data-amt="${h.amount}"` : ''}>Mark paid</button>` : ''}
    ${r.state === 'paid' && !ahead && canEdit() ? `<button class="btn2" data-act="payChange" data-id="${esc(p.id)}" data-pid="${esc(r.pay.id)}" data-on="${esc(r.date)}" data-due="${esc(r.due)}">Change</button>` : ''}</div>`;
}
function periodTitle(x, ahead) {
  if (!x.d) return 'Next 2 weeks';
  const days = daysBetween(today(), x.arrive.day), n = ahead ? '' : ` (${days} day${days === 1 ? '' : 's'})`;
  if (multiAccounts()) return `${x.d.name} · until its money comes ${shortDay(x.arrive.day)}${n}`;
  if (x.d.daysBefore) return `Until your money comes ${shortDay(x.arrive.day)}${n}`;
  return `Until payday ${shortDay(x.arrive.payday)}${n}`;
}
// One line and one bar for a pay period: "$35 of $95 paid", and what's still due (Session 5 step 22).
function paidBarHtml(x) {
  const pct = x.due ? Math.round((x.paid / x.due) * 100) : 100;
  return `<div class="paidbar"><div class="kv"><span><strong class="money">${usd(x.paid)}</strong> of <span class="money">${usd(x.due)}</span> paid</span>${x.still ? `<span class="money">${usd(x.still)} still due</span>` : '<span class="pill paid">All paid</span>'}</div>
    <div class="progress" role="img" aria-label="${esc(usd(x.paid))} of ${esc(usd(x.due))} paid"><span style="width:${pct}%"></span></div></div>`;
}
// Money, tidied (Jen, Nov 29, MONEY-SCREEN-PLAN.md): Balances, then tiles two across, then each
// account's bills with Mark paid. An account with every bill paid folds to one line.
const tile = (attrs, ic, title, sub, cls = 't-green') => `<button class="tile ${cls}" ${attrs}>${icon(ic, 28)}<span class="tt">${title}</span><span class="small">${sub}</span></button>`;
// "About $412 to spend until Thursday" (session 3c): on her phones, once her bank is checked.
const dollars = (v) => usd(Math.round(v));
const spendWord = (s) => (s.short ? `${dollars(s.short)} short` : `about ${dollars(s.left)} to spend`);
function spendHtml(x, s) {
  if (!s) return '';
  if (s.none) return '<p class="muted small" style="margin:0">Match this account on Balances to see what you can spend.</p>';
  const key = x.d.id, open = st.spendOpen?.[key], until = shortDay(x.arrive.day).slice(0, 9);
  // A bill paid online the bank doesn't show yet: Find it, to pick the charge that paid it (Jen, Dec 1).
  const find = (l) => (l.ref && canEdit() ? `<button class="link small" data-act="txFind" data-id="${esc(l.ref.id)}" data-pid="${esc(l.ref.pid)}" data-due="${esc(l.ref.due)}" data-on="${esc(l.ref.on)}" style="display:block;padding:0">Find it</button>` : '');
  const rows = s.lines.map((l) => `<div class="kv small"${find(l) ? ' style="align-items:flex-start;flex-wrap:nowrap"' : ''}><span>${l.text === 'In the bank' ? `In ${esc(s.label)}` : esc(l.text)}${find(l)}</span><span class="money">${l.amount < 0 ? '−' : ''}${esc(usd2(Math.abs(l.amount)))}</span></div>`).join('');
  return `<button class="foldrow" data-act="spendOpen" data-id="${esc(key)}" aria-expanded="${!!open}"><span><strong class="big money">${s.short ? dollars(s.short) : 'About ' + dollars(s.left)}</strong> ${s.short ? 'short' : 'to spend'} until ${esc(until)}</span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? `<div>${rows}<div class="kv total"><span>${s.short ? 'Short' : 'To spend'}</span><span class="money">${esc(usd2(s.short || s.left))}</span></div>
      ${s.titheNote ? `<p class="muted small" style="margin:0">Second tithe still to move: <span class="money">${esc(usd2(s.titheNote))}</span>. Not taken off yet: Lifehack hasn't seen which account it leaves from.</p>` : ''}
      ${s.lost ? `<p class="muted small" style="margin:0">${s.lost} check${s.lost === 1 ? '' : 's'} with no account yet, not counted.</p>` : ''}</div>` : ''}`;
}
function periodCardHtml(x, ahead) {
  const key = x.d?.id || 'all', allPaid = !ahead && x.rows.length && !x.still;
  const sp = ahead ? null : spendFor(x, x.list || [], titheStillToMove()), spOk = sp && !sp.none;
  if (allPaid && !st.paidOpen?.[key]) return `<button class="card foldrow paidfold" data-act="paidFold" data-id="${esc(key)}" aria-expanded="false"><span>${x.d && multiAccounts() ? `<strong>${esc(x.d.name)}</strong> · all paid` : '<strong>All paid</strong>'} until ${esc(shortDay(x.arrive?.day || addDays(x.end, 1)))}${spOk ? ` · ${esc(spendWord(sp))}` : ''}</span><span class="chev">${icon('chevron')}</span></button>`;
  return `<section class="card stack"><p class="label">${esc(periodTitle(x, ahead))}</p>
      ${spendHtml(x, sp)}
      ${ahead ? `<div class="muted small">${esc(shortDay(x.from))} to ${esc(shortDay(x.end))}</div>` : ''}
      ${ahead ? `<div class="kv total"><span>Due</span><span class="money">${usd(x.due)}</span></div>` : paidBarHtml(x)}
      ${x.rows.length ? x.rows.map((r) => billRowHtml(r, { ahead })).join('') : '<p class="muted" style="margin:0">No bills due.</p>'}
      ${allPaid ? `<button class="btn2" data-act="paidFold" data-id="${esc(key)}">Collapse</button>` : ''}</section>`;
}
// Money at a glance (session 7, docs/MONEY-PROFILE-PLAN.md part G): her whole money picture in
// one card at the top of Money, each line a tap to its screen. Her bank's lines only on her phones
// once it's checked; a helper's phone shows the rest. Nothing on it needs doing.
function glanceHtml(periods) {
  const b = bankGlance(), cashNow = (st.cash || []).length ? cashTotal() : null, second = secondTitheNow(), first = firstTitheLeft();
  const sps = b ? periods.map((x) => spendFor(x, x.list || [], titheStillToMove())).filter((sp) => sp && !sp.none) : [];
  const left = sps.reduce((t, sp) => t + (sp.short ? -sp.short : sp.left), 0);
  const line = (to, label, value, extra = '') => `<button class="kv" ${to === 'cash' ? 'data-act="cashOpen" data-back="money"' : `data-act="go" data-to="${to}"`} ${extra} style="width:100%;background:none;border:0;border-top:1px solid var(--line);font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:var(--tap)"><span>${label}</span><strong class="money">${value}</strong></button>`;
  const rows = [
    sps.length ? line('balances', 'To spend until payday', left < 0 ? `${usd(Math.round(-left))} short` : `about ${usd(Math.round(left))}`) : '',
    b ? line('balances', 'In the bank', usd(b.inBank), 'data-tab="bank"') : '',
    // Regular spending accounts (Jen, Dec 1): only her paycheck accounts, added up.
    b && b.spending != null ? line('balances', 'Regular spending accounts', usd(b.spending), 'data-tab="bank"') : '',
    b && b.checks >= 0.01 ? line('checks', 'Outstanding checks', usd(b.checks)) : '',
    b ? line('balances', 'Owed on cards', usd(b.owed), 'data-tab="card"') : '',
    b && b.retirement != null ? line('balances', 'Retirement', usd(b.retirement), 'data-tab="bank"') : '',
    cashNow != null ? line('cash', 'Cash', usd(cashNow)) : '',
    second != null ? line('tithes', 'Second tithe', usd(second)) : '',
    first >= 0.01 ? line('titheFirst', 'First tithe still to pay', usd(first)) : '',
    st.settings.pay || periods.some((x) => x.rows.length) ? line('bills', 'Bills before payday', `${usd(stillDue(periods))} due`) : '',
  ].filter(Boolean);
  const connect = bankHere() && st.bankState && !st.bankState.connected ? moneyCardHtml() : '';
  if (!rows.length) return connect || moneyCardHtml();
  return `${connect}<section class="card stack" style="gap:0"><p class="label">Money at a glance${b?.at ? ` · checked ${esc(when(b.at))}` : ''}</p>${rows.join('')}
    ${b?.note ? `<div class="note">${esc(b.note)}</div>` : ''}${b?.unmatched ? `<button class="note" data-act="go" data-to="balances" style="border:0;width:100%;text-align:left;font:inherit;cursor:pointer">${b.unmatched} new account${b.unmatched === 1 ? '' : 's'} to set up</button>` : ''}</section>`;
}
export function moneyHtml() {
  // Her bank's lines (In the bank, Owed on cards, To spend) need her bank's latest check. Ask for
  // it here, every time Money draws: the glance card used to ask only when it had nothing else to
  // show, so on a fresh start they stayed off until she opened Balances or Tithes (Jen, Dec 1).
  if (bankHere()) fetchBank();
  st.billHints = billHintsFor(payList());
  const s = st.settings.pay, periods = accountPeriods(false);
  const nb = (st.bills || []).length, nc = (st.cards || []).length, second = secondTitheNow();
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return `<main class="screen">
    ${depositPromptsHtml()}
    ${atmCardsHtml()}
    ${glanceHtml(periods)}
    ${s ? '' : `<button class="icard warn" data-act="go" data-to="pay">${icon('money', 28)}<div class="body"><div class="title">Set your pay schedule</div></div><span class="chev">${icon('chevron')}</span></button>`}
    <div class="tiles moneytiles">
      ${cashTileHtml()}
      ${s ? tile('data-act="go" data-to="nextPeriod"', 'calendar', 'Next pay period', `<span class="money">${usd(accountPeriods(true).reduce((t, x) => t + x.due, 0))}</span> due`) : ''}
      ${tile('data-act="go" data-to="bills"', 'bill', 'Bills and cards', nb || nc ? `${plural(nb, 'bill')} · ${plural(nc, 'card')}` : 'None yet', 't-yellow')}
      ${nc ? tile('data-act="go" data-to="payoff"', 'card', 'Payoff', 'Months and interest', 't-purple') : ''}
      ${nc ? wcTileHtml() : ''}
      ${tile('data-act="go" data-to="spending"', 'list', 'Spending by event', 'Visits, trips, holy days', 't-teal')}
      ${tile('data-act="go" data-to="tithes"', 'tithe', 'Tithes', second == null ? 'Start your second tithe' : `Second tithe <span class="money">${usd(second)}</span>`)}
      ${helperChecksTileHtml()}
      ${placesTileHtml()}
    </div>
    ${periods.map((x) => periodCardHtml(x, false)).join('')}
    ${canEdit() ? `<button class="btn main" data-act="gotPaid">${icon('money', 24)} I got paid</button>` : ''}
    <p class="muted small">Estimates for planning, not financial advice.</p>
  </main>`;
}
// Money → Next pay period: each account's bills in its next pay period, then After that.
export function nextPeriodHtml() {
  const next = accountPeriods(true);
  const later = money.afterPeriod(payList(), [...accountPeriods(false), ...next].flatMap((x) => x.rows), next.reduce((m, x) => (x.end > m ? x.end : m), today()));
  return `<main class="screen">
    ${next.map((x) => periodCardHtml(x, true)).join('')}
    ${later.length ? `<section class="card"><p class="label">After that</p>${later.map((p) => { const e = money.expected(p); return billRowHtml({ p, state: 'due', date: p.nextDue, amount: e.amount, about: e.about }, { ahead: true }); }).join('')}</section>` : ''}
    <button class="btn2" data-act="go" data-to="money">Back to Money</button></main>`;
}
// Money → My bills and cards: bills and cards in two lists (Jen, Nov 30), to change, or add one.
// Cards her bank found that she hasn't added yet are in the Cards list, needing a credit limit and due date.
export function billsHtml() {
  const s = st.settings.pay, by = (a, b) => a.data.name.localeCompare(b.data.name);
  const who = (d) => (multiAccounts() ? ` · ${esc(depositFor(s, d.accountId).name)}` : '');
  const billRows = [...(st.bills || [])].sort(by).map((r) => { const d = r.data;
    return `<button class="evrow" data-act="billEdit" data-id="${esc(r.id)}"><span class="what">${esc(d.name)}<div class="muted small" style="font-weight:400">${esc(d.varies ? 'About ' + usd(d.amount) : usd(d.amount))} · ${esc(money.everyText(d.every))}${who(d)}</div></span><span class="chev">${icon('chevron')}</span></button>`; }).join('');
  const cardRows = [...(st.cards || [])].sort(by).map((r) => { const d = r.data, row = bankCardRow(r.id);
    return `<button class="evrow" data-act="cardPage" data-id="${esc(r.id)}"><span class="what">${esc(cardName(d, row?.a))}<div class="muted small" style="font-weight:400">${esc(money.rateText(d))}${row ? ` · <span class="money">${esc(usd(Math.max(0, row.balance)))}</span> owed` : ` · due on the ${esc(d.dueDay === -1 ? 'last day' : ordinal(d.dueDay))}`}${who(d)}</div>${bankHere() && st.bankSnap && !row ? '<div class="small" style="color:var(--amber);font-weight:400">No live balance linked</div>' : ''}</span><span class="chev">${icon('chevron')}</span></button>`; }).join('');
  const needRows = needsDetailsCards().map((x) => `<button class="evrow" data-act="cardFromBank" data-id="${esc(x.id)}" data-back="bills"><span class="what">${esc(x.label)}<div class="small" style="color:var(--amber);font-weight:400">Needs credit limit and due date</div></span><span class="money">${esc(usd(Math.max(0, x.balance)))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return `<main class="screen">
    <section class="card"><p class="label">Bills</p>${billRows || '<p class="muted" style="margin:0">No bills yet.</p>'}
      ${canEdit() ? `<button class="btn2" data-act="billNew" style="margin-top:0.6rem;width:100%">${icon('plus', 20)} Add a bill</button>` : ''}</section>
    <section class="card"><p class="label">Cards</p>${cardRows + needRows || '<p class="muted" style="margin:0">No cards yet.</p>'}
      ${canEdit() ? `<button class="btn2" data-act="cardNew" style="margin-top:0.6rem;width:100%">${icon('plus', 20)} Add a card</button>` : ''}</section></main>`;
}
// One card, one page (session 3a, Jen, Nov 29): what the bank says, read from the latest check and
// never copied onto the card, next to what she typed (rate, due day, minimum, credit limit). A
// helper's phone shows what she typed only.
export function cardPageHtml() {
  const r = (st.cards || []).find((x) => x.id === st.cardId);
  if (!r) return '<main class="screen"><p>Deleted.</p><button class="btn2" data-act="go" data-to="bills">Back</button></main>';
  const c = r.data, x = bankCardRow(r.id), s = st.settings.pay, lim = c.limit > 0 ? c.limit : null, free = freeBankCards(r.id).filter((a) => a.id !== x?.a.id);
  const kv = (k, v) => `<div class="kv"><span>${k}</span><span style="text-align:right">${v}</span></div>`;
  const pick = canEdit() ? `<div class="chips">${free.map((a) => `<button class="chip" data-act="cardLink" data-v="${esc(a.id)}">${esc(a.label)}</button>`).join('')}${x ? '<button class="chip" data-act="cardLink" data-v="">Not connected</button>' : ''}</div>` : '';
  const owed = x ? Math.max(0, x.balance) : 0;
  return `<main class="screen">
    ${x ? `<section class="card stack"><p class="label" style="margin:0">From your bank · checked ${esc(when(st.bankSnap.fetchedAt))}</p>
      <div class="kv total" style="border:0;padding:0"><span>${x.balance < 0 ? 'Credit' : 'Owed'}</span><span class="money">${esc(usd2(Math.abs(x.balance)))}</span></div>
      ${x.balance < 0.01 && !x.problem ? '<div class="small">No payment due.</div>' : ''}
      ${x.pendingAmt >= 0.01 ? `<div class="muted small">${esc(usd2(x.posted))} posted · ${esc(usd2(x.pendingAmt))} pending</div>` : ''}
      <div class="muted small">${x.last ? (({ plus, amount, desc, pending }) => `Last: ${plus ? '+' : ''}${esc(usd2(amount))} ${esc(desc)}${pending ? ' (pending)' : ''}`)(txText(x.last, 'card')) : `No charges in the last ${LOOK_BACK} days`}</div>
      ${lim ? `<div class="progress" role="img" aria-label="${Math.min(100, Math.round((owed / lim) * 100))}% of the limit used"><span style="width:${Math.min(100, Math.round((owed / lim) * 100))}%"></span></div><div class="muted small">${esc(usd(owed))} of ${esc(usd(lim))} · ${lim - owed >= 0 ? `${esc(usd(lim - owed))} left` : `${esc(usd(owed - lim))} over`}</div>` : ''}
      <span class="muted small">${esc(x.label)}${x.link?.auto ? ', matched by its last 4 numbers' : ''}.</span></section>`
    : bankHere() && st.bankSnap ? `<section class="card note stack"><strong>No live balance linked</strong>${st.cardRelink ? (free.length ? pick : '<span class="small">None of your bank\'s cards are free to pick.</span>') : '<button class="btn2" data-act="cardRelink" aria-expanded="false">Link live balance</button>'}</section>` : ''}
    <section class="card"><p class="label">Your details</p>
      ${kv('Interest rate', esc(money.rateText(c)))}${kv('Payment due', `on the ${esc(c.dueDay === -1 ? 'last day' : ordinal(c.dueDay))}`)}${kv('Minimum', esc(usd(c.minPayment)))}${c.plannedPayment != null ? kv('You plan to pay', esc(usd(c.plannedPayment))) : ''}${kv('Credit limit', lim ? esc(usd(lim)) : '<span class="muted">Not typed in</span>')}${wcDetailLines(c)}${multiAccounts() ? kv('Paid from', esc(depositFor(s, c.accountId).name)) : ''}</section>
    ${canEdit() ? `<button class="btn main" data-act="cardEdit" data-id="${esc(r.id)}">Change details</button>` : ''}
    ${x && canEdit() ? `<button class="btn2" data-act="cardRelink" aria-expanded="${!!st.cardRelink}">Change which bank card this is</button>${st.cardRelink ? pick : ''}` : ''}
    <button class="btn2" data-act="go" data-to="${esc(st.cardBack || 'bills')}">Back</button></main>`;
}
// Money → Payoff: the calculator and which card, on its own page.
export const payoffPageHtml = () => `<main class="screen">${payoffHtml() || '<p class="muted">Add a card in Bills and cards first.</p>'}</main>`;
const ordinal = (d) => d + (['th', 'st', 'nd', 'rd'][(d % 100 > 10 && d % 100 < 14) ? 0 : d % 10] || 'th');
// Today's Bills card: still due before her money comes, and anything past due.
export function billsCardHtml() {
  if (!payList().length) return `<button class="icard" data-act="go" data-to="money">${icon('bill', 28)}<div class="title">Bills</div><div class="muted">Add bills</div></button>`;
  const periods = accountPeriods(false), late = periods.flatMap((x) => x.rows).filter((r) => r.state === 'late').sort((a, b) => a.date.localeCompare(b.date));
  const first = periods.map((x) => x.arrive).filter(Boolean).sort((a, b) => a.day.localeCompare(b.day))[0];
  return `<button class="icard ${late.length ? 'warn' : ''}" data-act="go" data-to="money">${icon('bill', 28)}<div class="title">Bills</div><div><strong class="money">${usd(stillDue(periods))}</strong> still due</div>
    <div class="muted">${first ? `before payday ${esc(mdyShort(first.payday))}` : 'next 2 weeks'}</div>${late.slice(0, 2).map((r) => `<div class="bad">${esc(r.p.name)}, ${r.about ? 'about ' : ''}${esc(usd(r.amount))}, was due ${esc(mdyShort(r.date))}</div>`).join('')}${late.length > 2 ? `<div class="bad">and ${late.length - 2} more past due</div>` : ''}</button>`;
}
// Session 6a: bank deposits already used for a paycheck (other than `except`'s), set aside with
// Not my paycheck, or used for a second tithe move, as 'account|charge'. None is offered again.
export function payKeysUsed(except = null) {
  const out = new Set(st.settings?.notPay || []);
  for (const p of Object.values(st.paychecks || {})) if (p.payday !== except) for (const x of Object.values(p.deposits || {})) for (const k of [x?.tx, ...(x?.txs || [])]) if (k) out.add(k);
  for (const m of Object.values(st.titheMoves || {})) { if (m?.tx) out.add(m.tx); if (m?.txOut?.key) out.add(m.txOut.key); }
  return out;
}
// Not my paycheck (a tax refund, money from a friend): kept on her settings, the last 60.
export async function setNotPay(key, on = true) {
  const list = (st.settings.notPay || []).filter((k) => k !== key);
  st.settings.notPay = on ? [...list, key].slice(-60) : list;
  await store.saveSettings(st.settings);
}
// "It came" prompts, on the day each account's money should be in (Today and Money). Session 6a:
// filled in from her bank (That's right, Change it, Not my paycheck); Not now puts one away until
// tomorrow, and none comes back once she's sent first tithe for that payday.
export function depositPromptsHtml() {
  const s = st.settings.pay;
  if (!s || !canEdit()) return '';
  const t = today(), later = st.settings.payLater || {};
  const sent = new Set((st.titheFirst || []).map((r) => r.data?.payday).filter(Boolean));
  const list = depositsToMark(s, t, st.paychecks).filter((x) => later[x.payday + '|' + x.deposit.id] !== t && !sent.has(x.payday)).slice(0, 3);
  const hints = depositHintsFor(list, payKeysUsed()); // Phase 9: money in at the bank account she matched
  return list.map((x) => {
    const d = x.deposit, plain = !s.deposits?.length, h = hints[x.payday + '|' + d.id], name = plain ? 'Your paycheck' : d.name;
    const wait = plain ? [] : depositsOf(s).filter((y) => y.id !== d.id && !st.paychecks[x.payday]?.deposits?.[y.id]);
    const later = `<button class="btn2" data-act="depLater" data-p="${x.payday}" data-d="${esc(d.id)}">Not now</button>`;
    if (h) {
      const data = `data-p="${x.payday}" data-d="${esc(d.id)}" data-amt="${h.amount}" data-day="${h.day}" data-k="${esc(h.key)}"`;
      return `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${esc(name)}: ${esc(usd2(h.amount))} came in ${esc(dayInText(h.day))}.</strong>
        <div class="small">For your ${esc(shortDay(x.payday))} paycheck · ${esc(h.desc)}${h.pending ? ' (pending)' : ''}${wait.length ? ` · still waiting on ${esc(wait.map((y) => y.name).join(' and '))}` : ''}</div></div>
        <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="depRight" ${data}>That's right</button><button class="btn2" data-act="depChange" ${data}>Change it</button></div>
        <div class="row" style="flex-wrap:wrap"><button class="btn2" data-act="depNotPay" data-k="${esc(h.key)}">Not my paycheck</button>${later}</div></section>`;
    }
    const q = plain ? 'Take-home pay' : d.fixed != null ? `${d.name}: ${usd(d.fixed)} should be in ${dayInText(x.day)}.` : `${d.name}: how much came in ${dayInText(x.day)}?`;
    return `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${esc(q)}</strong><div class="small">For your ${esc(shortDay(x.payday))} paycheck</div></div>
      <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="depositCame" data-p="${x.payday}" data-d="${esc(d.id)}">${d.fixed != null ? 'It came' : 'Type it'}</button>${later}</div></section>`;
  }).join('');
}
// I got paid: each deposit, the take-home, both tithes, bills before the next money, what's left.
export function paycheckHtml() {
  const s = st.settings.pay, pc = st.pc, deps = depositsOf(s), got = st.paychecks[pc.payday]?.deposits || {};
  const typing = deps.find((d) => d.id === pc.depId);
  const amountOf = (d) => (d.id === pc.depId ? Number(pc.pad || 0) : got[d.id]?.amount ?? null);
  const total = Math.round(deps.reduce((t, d) => t + (amountOf(d) || 0), 0) * 100) / 100;
  const waiting = deps.filter((d) => amountOf(d) == null);
  const periods = accountPeriods(false), bills = stillDue(periods);
  const v = money.paycheckView(total, bills), last = lastSaved(pc.payday);
  const next = s ? nextPayday(s, pc.payday > today() ? pc.payday : today()) : null; // the payday after this paycheck
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const billRows = st.pcOpen ? periods.flatMap((x) => x.rows.filter((r) => r.state !== 'paid').map((r) => `<div class="kv small"><span>${esc(r.p.name)}${multiAccounts() ? ` <span class="muted">· ${esc(x.d.name)}</span>` : ''}<br><span class="muted">${r.state === 'late' ? 'was due' : 'due'} ${esc(shortDay(r.date))}</span></span><span class="money">${r.about ? 'about ' : ''}${usd(r.amount)}</span></div>`)).join('') : '';
  return `<main class="screen">
    ${typing ? `<section class="card stack"><p class="label">${s?.deposits?.length ? esc(typing.name) + ': how much came in?' : 'Take-home pay'}</p><div class="amount money" aria-live="polite">${esc(usd2(Number(pc.pad || 0)))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="pcPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>` : ''}
    <section class="card"><p class="label">Your ${esc(shortDay(pc.payday))} paycheck</p>
      ${deps.length > 1 ? deps.map((d) => { const a = amountOf(d); return `<div class="kv"><span>${esc(d.name)}${a == null ? ` <span class="muted small">· comes ${esc(shortDay(depositDay(pc.payday, d)))}</span>` : ''}</span><span class="money">${a == null ? '<span class="muted">waiting</span>' : usd2(a)}</span></div>`; }).join('') : ''}
      <div class="kv total"><span>Take-home pay</span><span class="money">${usd2(total)}</span></div>
      <div class="kv"><span>Second tithe (10%)<br><span class="muted small">Counted by itself${titheAccount() ? ', to move to your tithe account' : ''}</span></span><span class="money">${usd2(v.second)}</span></div>
      <div class="kv"><span>First tithe (10%)<br><span class="muted small">To pay. Record it in Tithes when you do.</span></span><span class="money">${usd2(v.first)}</span></div>
      <button class="foldrow kv" data-act="pcBills" aria-expanded="${!!st.pcOpen}" style="min-height:0"><span>Bills due before your next payday${next ? ` (${esc(mdyShort(next))})` : ''}</span><span class="money">${usd2(v.bills)}</span></button>
      ${billRows}
      <div class="kv total" style="${v.short ? 'color:var(--amber)' : ''}"><span>${v.short ? `${usd2(v.short)} more than this paycheck` : 'Left after tithes and bills'}</span><span class="money">${v.short ? '' : usd2(v.left)}</span></div></section>
    ${waiting.length ? `<p>Still waiting on ${esc(waiting.map((d) => d.name).join(' and '))}. Your tithes are saved once it's in.</p>` : ''}
    ${typing ? `<label class="stack"><span class="label">Came on</span><input class="input" type="date" id="pcOn" value="${esc(pc.on || today())}" max="${esc(today())}"><span class="muted small">${pc.tx ? 'The day your bank shows it.' : 'Today unless you change it, for money that came earlier.'}</span></label>` : ''}
    ${pc.tx ? `<button class="link" style="align-self:flex-start" data-act="depNotPay" data-k="${esc(pc.tx)}" data-back="1">Not my paycheck</button>` : ''}
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="pcSave" ${typing && !(Number(pc.pad) > 0) ? 'disabled' : ''}>${waiting.length ? `Save ${esc(typing?.name || '')}` : 'Save this paycheck'}</button>
    ${last && st.pcBack !== 'paycheckSaved' ? `<button class="btn2" data-act="pcSavedOpen" data-p="${last.payday}">Your ${esc(shortDay(last.payday))} paycheck: ${esc(usd2(last.total))} · Change or remove</button>` : ''}
    <button class="btn2" data-act="go" data-to="${st.pcBack || 'money'}">Cancel</button></main>`;
}
// The latest saved paycheck (other than `except`), for Change or remove.
const lastSaved = (except = null) => Object.values(st.paychecks || {}).filter((p) => p.total > 0 && p.payday !== except && p.payday <= today()).sort((a, b) => b.payday.localeCompare(a.payday))[0] || null;
// A saved paycheck (session 6a, "everything changeable"): each account's money with when it came,
// Change, and Remove this paycheck, which brings back its It came cards. Her tithes stay as they are.
export function paycheckSavedHtml() {
  const s = st.settings.pay, p = st.paychecks[st.pcSaved];
  if (!p) return `<main class="screen"><p>This paycheck isn't saved anymore.</p><button class="btn2" data-act="go" data-to="money">Back to Money</button></main>`;
  const deps = depositsOf(s);
  const rows = deps.map((d) => { const x = p.deposits?.[d.id]; return `<div class="kv"><span>${esc(deps.length > 1 ? d.name : 'Take-home pay')}${x ? `<br><span class="muted small">Came ${esc(shortDay(x.on || p.payday))}</span>` : ''}</span>
    <span style="text-align:right"><span class="money">${x ? esc(usd2(x.amount)) : '<span class="muted">not saved</span>'}</span>${canEdit() ? `<br><button class="link" style="min-height:0" data-act="pcSavedChange" data-p="${p.payday}" data-d="${esc(d.id)}">Change</button>` : ''}</span></div>`; }).join('');
  return `<main class="screen">
    <section class="card"><p class="label">Your ${esc(shortDay(p.payday))} paycheck</p>${rows}
      ${deps.length > 1 ? `<div class="kv total"><span>Take-home pay</span><span class="money">${esc(usd2(p.total || 0))}</span></div>` : ''}
      <div class="kv"><span>Each tithe (10%)</span><span class="money">${esc(usd2(money.paycheckView(p.total || 0, 0).first))}</span></div></section>
    <p class="muted small" style="margin:0">Your tithes are kept on their own. Changing your paycheck never changes what you sent.</p>
    ${canEdit() ? '<button class="btn2" data-act="pcRemove">Remove this paycheck</button>' : ''}
    <button class="btn2" data-act="go" data-to="money">Back to Money</button></main>`;
}
// Mark paid (session 3a): how much (asked for a bill that varies, or a card, starting from last
// time or the minimum), and "How did you pay?": online or autopay, or by check. A check goes on
// the bank account the bill is paid from (the one Balances links to its paycheck account), under
// Not taken out yet, so it's never typed twice. With no bank account to pick (a helper's phone,
// or banks not connected), the check waits for its account on her phone.
const needsPad = (p) => p.varies || p.card;
// A day she picked for something she did (paid, sent, came): today, or an earlier day (Jen, Nov 30:
// she needs to fill in past days on almost everything). Never a day after today.
export const pastDay = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') && v <= today() ? v : today());
export function billPayHtml() {
  const bp = st.bpay, p = payById(bp.id);
  if (!p) return '<main class="screen"><p>Deleted.</p></main>';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'], pad = needsPad(p), accts = bankChoices();
  const amt = pad ? Number(bp.pad || 0) : p.amount, check = bp.how === 'check', ready = !pad || (bp.pad !== '' && Number(bp.pad) >= 0);
  const nothing = p.card && bp.pad !== '' && Number(bp.pad) === 0; // Owed nothing (Jen, Dec 15)
  const how = (v, l) => `<button class="chip" data-act="bpHow" data-v="${v}" aria-pressed="${bp.how === v}">${l}</button>`;
  return `<main class="screen"><section class="card stack"><p class="label">${esc(p.name)} · due ${esc(shortDay(p.nextDue))}</p>
      ${p.card ? '<p style="margin:0;font-weight:700">How much did you pay?</p>' : ''}
      <div class="amount money" aria-live="polite">${esc(usd2(amt))}</div>
      ${pad ? `<div class="numpad">${keys.map((k) => `<button data-act="bpPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      ${p.card ? cardAmountsHtml(p, bp) : '<p class="muted small" style="margin:0">Amount paid</p>'}` : ''}</section>
    ${nothing ? `<section class="card note"><p style="margin:0">Nothing owed this time. It moves to its next due date, ${esc(shortDay(money.skipDue(p.record, p.rule).nextDue))}.</p></section>` : `<section class="card stack"><p class="label" style="margin:0">How did you pay?</p><div class="chips">${how('online', 'Online or autopay')}${how('check', 'Check')}</div>
      ${check ? `<label class="stack"><span class="label">Check number (optional)</span><input class="input" data-bpf="checkNo" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="For example 1044" value="${esc(bp.checkNo || '')}"></label>
        ${accts.length > 1 || (accts.length && !bp.acct) ? `<div class="stack" style="gap:0.3rem"><span class="label" style="margin:0">Account</span><div class="chips">${accts.map((a) => `<button class="chip" data-act="bpAcct" data-v="${esc(a.id)}" aria-pressed="${bp.acct === a.id}">${esc(a.label)}</button>`).join('')}</div></div>` : ''}
        <p class="muted small" style="margin:0">${accts.length ? "Added to this account's outstanding checks. It clears when your bank shows it." : !st.helper ? "It's saved with your checks. Once your banks are connected, pick the account it comes out of on Balances." : "It's saved with her checks. Her phone picks the account it comes out of."}</p>` : ''}</section>
    <label class="stack"><span class="label">Paid on</span><input class="input" type="date" data-bpf="on" value="${esc(bp.on || today())}" max="${esc(today())}"><span class="muted small">Today unless you change it, for a bill you paid earlier.</span></label>`}
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="bpSave" ${ready ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}
// A card's Mark paid asks how much (Jen, Dec 1: she rarely pays the minimum, and rarely all of
// it): nothing is filled in unless her bank already shows the payment, and one tap fills in the
// minimum, what she planned, or all she owes (from her bank, on her phones).
function cardAmountsHtml(p, bp) {
  const row = bankCardRow(p.id), owed = row && row.balance >= 0.01 ? row.balance : null, c = p.record;
  const picks = [['Minimum', c.minPayment], ...(c.plannedPayment != null ? [['What you planned', c.plannedPayment]] : []), ...(owed ? [['All you owe', owed]] : [])].filter(([, v]) => v > 0);
  // Owed nothing (Jen, Dec 15): $0 moves the card to its next due date.
  return `<div class="chips">${picks.map(([l, v]) => `<button class="chip" data-act="bpAmt" data-v="${v}" aria-pressed="${Number(bp.pad) === v}">${l} ${esc(usd2(v))}</button>`).join('')}<button class="chip" data-act="bpAmt" data-v="0" aria-pressed="${bp.pad !== '' && Number(bp.pad) === 0}">Owed nothing</button></div>
      <p class="muted small" style="margin:0">Type what you paid, or tap one.</p>`;
}
// Change a payment (session 6b): its amount and Paid on, or Remove this payment. One paid by check
// is changed from the check on Balances, where cancelling it already takes the payment off.
export function payEditHtml() {
  const e = st.payEdit, p = e && payById(e.id), pay = p?.payments.find((x) => x.id === e.pid);
  if (!pay) return '<main class="screen"><p>This payment was removed.</p><button class="btn2" data-act="go" data-to="money">Back to Money</button></main>';
  const head = `<section class="card stack"><p class="label" style="margin:0">${esc(p.name)} · due ${esc(shortDay(pay.due))}</p><div class="kv"><span>Paid ${esc(shortDay(pay.paidOn))}</span><strong class="money">${esc(usd2(pay.amount))}</strong></div>
    ${pay.tx ? `<p class="muted small" style="margin:0">Matched to your bank: ${esc(usd2(Math.abs(pay.tx.amount)))}, ${esc(dayInText(pay.tx.day))}.</p>` : ''}</section>`;
  if (pay.check) {
    const c = (st.checks || []).find((x) => x.id === pay.check);
    return `<main class="screen">${head}<p>Paid by ${esc(c ? checks.checkTitle(c.data).split(' · ')[0].toLowerCase() : 'check')}. To change it, open the check${bankHere() ? ' on Balances' : ''}; cancelling the check takes this payment off.</p>
      ${bankHere() ? '<button class="btn main" data-act="go" data-to="balances">Open Balances</button>' : ''}<button class="btn2" data-act="go" data-to="money">Back to Money</button></main>`;
  }
  return `<main class="screen">${head}
    <label class="stack"><span class="label">Amount paid</span><input class="input" data-pef="amount" inputmode="decimal" autocomplete="off" value="${esc(e.amount)}"></label>
    <label class="stack"><span class="label">Paid on</span><input class="input" type="date" data-pef="on" value="${esc(e.on)}" max="${esc(today())}"></label>
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="payEditSave">Save</button>
    <button class="btn2" data-act="payRemove">Remove this payment</button>
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}
// Cash from the ATM (session 6b, Jen Nov 30): asked once, on her phones, for each withdrawal her
// bank shows in the last 10 days. Every answer can be put away; nothing comes back to nag her.
function atmCardsHtml() {
  if (!canEdit()) return '';
  return atmAsksFor().slice(0, 2).map((x) => `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${esc(usd2(x.amount))} cash from the ATM, ${esc(shortDay(x.day))}</strong>
      <div class="small">${esc(bankName(x.acct) || 'Your bank')}${x.pending ? ' · pending' : ''}</div></div>
    <p style="margin:0">Would you like to record what it was used for?</p>
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="atmOpen" data-k="${esc(x.key)}" data-v="split">Put some in envelopes</button><button class="btn2" data-act="atmOpen" data-k="${esc(x.key)}" data-v="used">Used it to pay something</button></div>
    <div class="row"><button class="btn2" data-act="atmNo" data-k="${esc(x.key)}">No thanks</button></div></section>`).join('');
}
// "Used to pay something: $40.00": what's left after the envelopes she filled in.
export function atmRestHtml() {
  const a = st.atm;
  if (!a) return '';
  const lines = Object.values(a.amounts).map((v) => Number(String(v || '').replace(/[$,\s]/g, '')) || 0);
  const rest = Math.round((a.ask.amount - lines.reduce((t, v) => t + v, 0)) * 100) / 100;
  return rest < -0.004 ? `<span class="bad">That's ${esc(usd2(-rest))} more than you took out.</span>` : `Used to pay something: <strong class="money">${esc(usd2(Math.max(0, rest)))}</strong>`;
}
export function atmHtml() {
  const a = st.atm;
  if (!a) return '<main class="screen"><p>Nothing to record.</p><button class="btn2" data-act="go" data-to="money">Back to Money</button></main>';
  const x = a.ask, envs = sortEnvelopes(st.cash || []);
  const head = `<section class="card stack"><div class="amount money">${esc(usd2(x.amount))}</div><p class="muted small" style="margin:0">From the ATM ${esc(shortDay(x.day))} · ${esc(bankName(x.acct) || 'Your bank')}</p></section>`;
  const note = (label) => `<label class="stack"><span class="label">${label}</span><input class="input" data-atmf="note" maxlength="60" placeholder="For example Holy day offering" value="${esc(a.note)}"></label>`;
  const body = a.mode === 'used' ? note('What was it for? (optional)')
    : envs.length ? `<section class="card stack"><p class="label" style="margin:0">How much went in each envelope?</p>
        ${envs.map((r) => `<label class="kv" style="gap:0.6rem"><span>${esc(r.data.name)}<div class="muted small">${esc(usd2(envAmount(r)))} now</div></span><input class="input" style="max-width:8rem" data-atmf="${esc(r.id)}" inputmode="decimal" autocomplete="off" placeholder="$0" value="${esc(a.amounts[r.id] || '')}"></label>`).join('')}
        <p style="margin:0" id="atmRest" aria-live="polite">${atmRestHtml()}</p></section>${note('What was the rest for? (optional)')}`
    : `<p>You don't have any envelopes yet.</p><button class="btn2" data-act="cashOpen" data-back="money">Add an envelope</button>`;
  return `<main class="screen">${head}${body}
    ${st.msg ? `<p class="bad" role="alert">${esc(st.msg)}</p>` : ''}
    ${a.mode === 'used' || envs.length ? '<button class="btn main" data-act="atmSave">Save</button>' : ''}
    <button class="btn2" data-act="go" data-to="money">Cancel</button></main>`;
}
// ---- payoff calculator and which card ----
function payoffHtml() {
  if (!st.cards?.length) return '';
  // Session 3a: a card matched to her bank starts from what she really owes on it.
  const o = st.po ||= { amt: 'owed', months: 6, own: '', card: st.cards[0].id };
  if (!st.cards.some((r) => r.id === o.card)) o.card = st.cards[0].id;
  const row = bankCardRow(o.card), owed = row && row.balance > 0 ? row.balance : null;
  const useOwed = o.amt === 'owed' && owed != null && !(Number(o.own) > 0);
  const amt = Number(o.own) > 0 ? Number(o.own) : useOwed ? owed : o.amt === 'owed' ? 1000 : o.amt;
  const ranked = money.rankCards(st.cards, amt, o.months, today());
  const pick = ranked.find((r) => r.id === o.card) || ranked[0];
  const p = pick.plan, c = pick.card;
  const pressed = (key, v) => (key === 'amt' ? !(Number(o.own) > 0) && (v === 'owed' ? useOwed : !useOwed && String(amt) === String(v)) : String(o[key]) === String(v));
  const chips = (key, list) => list.map(([v, l]) => `<button class="chip" data-act="po" data-k="${key}" data-v="${esc(v)}" aria-pressed="${pressed(key, v)}">${esc(l)}</button>`).join('');
  const promoWarn = c.promoApr != null && c.promoEnds && c.promoEnds >= today() && !pick.covered;
  return `<section class="card stack"><p class="label">Payoff calculator</p>
    <div><strong>On which card?</strong><div class="chips" style="margin-top:0.4rem">${chips('card', st.cards.map((r) => [r.id, `${r.data.name} · ${money.rateText(r.data)}`]))}</div></div>
    <div><strong>How much?</strong><div class="chips" style="margin-top:0.4rem">${chips('amt', [...(owed != null ? [['owed', `What you owe · ${usd(owed)}`]] : []), [500, '$500'], [1000, '$1,000'], [2500, '$2,500']])}</div>
      <input class="input" id="poOwn" inputmode="decimal" placeholder="Or type an amount" value="${esc(o.own)}" style="margin-top:0.4rem" aria-label="Amount">
      ${useOwed ? `<p class="muted small" style="margin:0.3rem 0 0">What your bank shows you owe on ${esc(c.name)}, checked ${esc(when(st.bankSnap.fetchedAt))}.</p>` : ''}</div>
    <div><strong>Pay it off in</strong><div class="chips" style="margin-top:0.4rem">${chips('months', [3, 6, 12, 18, 24].map((m) => [m, m + ' months']))}</div></div>
    <div class="kv total"><span>${usd2(p.payment)} a month</span><span class="small">paid off about ${esc(mdyShort(p.doneOn))}</span></div>
    <div class="kv"><span>Interest</span><span class="money">${usd2(p.interest)} total</span></div>
    ${promoWarn ? `<div class="note" style="margin:0">${c.promoKind === 'deferred' ? `${esc(c.name)}'s deal ends ${esc(shortDay(c.promoEnds))}. About ${esc(usd(p.promoLeft || 0))} would be left then, so they'd charge back about ${esc(usd(p.backInterest || 0))} of interest from the day you bought it.` : `${esc(c.name)}'s ${esc(c.promoApr)}% ends ${esc(shortDay(c.promoEnds))}. About ${esc(usd(p.promoLeft || 0))} would be left then, and that gets charged interest.`}</div>` : ''}
    ${wcLinkHtml()}
    <p class="muted small" style="margin:0">Estimates, not financial advice.</p></section>`;
}
// A special rate's two questions (Jen, Dec 1): what kind of deal, and what it covers.
export function promoQuestionsHtml(d, act) {
  const chip = (k, v, label) => `<button class="chip" data-act="${act}" data-k="${k}" data-v="${v}" aria-pressed="${(d[k] || (k === 'promoKind' ? 'plain' : 'purchases')) === v}">${label}</button>`;
  return `<p class="label" style="margin:0.4rem 0 0">What kind of deal is it?</p>
      <div class="stack">${chip('promoKind', 'plain', 'The rate until then; regular interest only after')}${chip('promoKind', 'deferred', 'No interest if paid in full by then')}</div>
      <p class="small muted" style="margin:0">Store cards (Home Depot, Lowe’s) are usually the second kind: if any is left on that day, they charge all the interest back to the day you bought it.</p>
      <p class="label" style="margin:0.4rem 0 0">What does it cover?</p>
      <div class="chips">${chip('promoFor', 'purchases', 'New purchases')}${chip('promoFor', 'transfers', 'A balance I moved over')}${chip('promoFor', 'both', 'Both')}</div>`;
}
// ---- adding and changing bills and cards ----
function accountPicker(field, value) {
  if (!multiAccounts()) return '';
  const s = st.settings.pay, cur = depositFor(s, value).id;
  return `<section class="card stack"><p class="label">Paid from</p><div class="chips">${depositsOf(s).map((d) => `<button class="chip" data-act="${field}" data-v="${esc(d.id)}" aria-pressed="${cur === d.id}">${esc(d.name)}</button>`).join('')}</div></section>`;
}
export function billEditHtml() {
  const d = st.bdraft;
  const field = (k, label, attrs = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-bf="${k}" value="${esc(d[k])}" autocomplete="off" ${attrs}></label>`;
  const payees = (st.contacts || []).filter((c) => c.data.kind !== 'person' || c.id === d.payeeId).sort((a, b) => a.data.name.localeCompare(b.data.name));
  return `<main class="screen">
    ${field('name', 'Name', 'placeholder="For example Electric"')}
    ${field('amount', d.varies ? 'About how much' : 'How much', 'inputmode="decimal" placeholder="For example 118"')}
    <label class="row check"><input type="checkbox" data-bf="varies" ${d.varies ? 'checked' : ''}> <span>Amount varies</span></label>
    <section class="card stack"><p class="label">How often</p><div class="chips">${money.EVERY_CHOICES.map(([n, l]) => `<button class="chip" data-act="bEvery" data-v="${n}" aria-pressed="${Number(d.every) === n}">${l}</button>`).join('')}</div></section>
    <section class="card stack"><p class="label">Next due</p><input type="date" class="input" data-bf="nextDue" value="${esc(d.nextDue)}" aria-label="Next due"></section>
    ${accountPicker('bAcct', d.accountId)}
    <label class="stack"><span class="label">Who it's paid to (optional)</span><select class="input" data-bf="payeeId"><option value="">${payees.length ? 'None' : 'Add them in Contacts first'}</option>${payees.map((c) => `<option value="${esc(c.id)}" ${c.id === d.payeeId ? 'selected' : ''}>${esc(c.data.name)}</option>`).join('')}</select></label>
    ${field('statementName', 'Name on your bank statement (optional)', 'placeholder="For example EPB" maxlength="40"')}
    ${bankHere() && st.bankSnap ? `<button class="btn2" data-act="stmtPick" data-f="b" style="margin-top:-0.4rem">Pick it from your bank charges</button>` : ''}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-bf="notes" rows="2" placeholder="For example Pay online or by phone">${esc(d.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="billSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="billDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="${esc(d.back || 'bills')}">Cancel</button></main>`;
}
export function cardEditHtml() {
  const d = st.kdraft;
  const field = (k, label, attrs = '') => `<label class="stack" style="flex:1"><span class="label">${label}</span><input class="input" data-kf="${k}" value="${esc(d[k] ?? '')}" autocomplete="off" ${attrs}></label>`;
  const dayOpts = Array.from({ length: 28 }, (_, i) => i + 1).concat([-1]).map((n) => `<option value="${n}" ${n === Number(d.dueDay) ? 'selected' : ''}>${n === -1 ? 'Last day of the month' : 'The ' + ordinal(n)}</option>`).join('');
  return `<main class="screen">
    <div class="row" style="flex-wrap:nowrap">${field('name', 'Card name', 'placeholder="For example Discover"')}${field('last4', 'Last 4 numbers', 'inputmode="numeric" maxlength="4" style="max-width:8rem"')}</div>
    ${field('apr', 'Interest rate (APR %)', 'inputmode="decimal" placeholder="For example 24.99"')}
    <section class="card stack"><p class="label">A special rate (optional)</p><p class="small muted" style="margin:0">e.g. 0% for 12 months</p>
      <div class="row" style="flex-wrap:nowrap">${field('promoApr', 'Rate %', 'inputmode="decimal" placeholder="0"')}<label class="stack" style="flex:2"><span class="label">Ends</span><input type="date" class="input" data-kf="promoEnds" value="${esc(d.promoEnds)}" aria-label="Special rate ends"></label></div>
      ${promoQuestionsHtml(d, 'kPromo')}</section>
    <section class="card stack"><p class="label">Payment due each month on</p><select class="input" data-kf="dueDay" aria-label="Payment due day">${dayOpts}</select></section>
    <div class="row" style="flex-wrap:nowrap">${field('minPayment', 'Minimum payment', 'inputmode="decimal"')}${field('plannedPayment', 'I plan to pay (optional)', 'inputmode="decimal"')}</div>
    ${field('limit', 'Credit limit (optional)', 'inputmode="decimal" placeholder="For example 5000"')}
    ${wcFormHtml(d)}
    ${accountPicker('kAcct', d.accountId)}
    ${field('statementName', 'Name on your bank statement (optional)', 'placeholder="For example DISCOVER E-PAYMENT" maxlength="40"')}
    ${bankHere() && st.bankSnap ? `<button class="btn2" data-act="stmtPick" data-f="k" style="margin-top:-0.4rem">Pick it from your bank charges</button>` : ''}
    <label class="stack"><span class="label">Notes</span><textarea class="input" data-kf="notes" rows="2">${esc(d.notes)}</textarea></label>
    ${st.msg ? `<p class="bad">${esc(st.msg)}</p>` : ''}
    <button class="btn main" data-act="cardSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="cardDelete">Delete</button>' : ''}
    <button class="btn2" data-act="go" data-to="${cardBack()}">Cancel</button></main>`;
}
// Pick the charge (Jen, Dec 1): her bank's money out, to fill in a bill's statement name (from the
// bill or card form), or to match a payment marked paid online that Lifehack couldn't find (Find it
// on Money). Picking one for a payment keeps that charge on it, and gives the bill its statement
// name when it has none, so the next one is found by itself.
export const PICK_DAYS = 30;
// Card payments her bank shows that she didn't mark (Jen, Dec 1), logged after each bank check on
// her phones: each of her cards linked to a bank card, from that card's own account. Two phones
// doing it at once write the same thing.
let logging = false;
export async function autoCardPayments() {
  if (logging || !bankHere() || !st.bankSnap) return;
  logging = true;
  let changed = false;
  try {
    for (const c of st.cards || []) {
      const acct = bankCardOf(st.bankLinks, c.id);
      if (!acct || !c.data.nextDue) continue;
      for (const row of cardPaymentRows(st.bankSnap, acct, { tz: zone() })) {
        const next = money.logCardPayment(c.data, { freq: 'monthly', byMonthDay: c.data.dueDay, anchor: c.data.nextDue }, row);
        if (next) { c.data = next; await store.put('accounts', next, { id: c.id }); changed = true; }
      }
    }
  } finally { logging = false; }
  if (changed) renderLate();
}
function pickTarget() {
  const x = st.tpick;
  if (!x) return null;
  if (x.form) { const d = x.form === 'k' ? st.kdraft : st.bdraft; return d ? { name: d.name || (x.form === 'k' ? 'this card' : 'this bill'), back: x.form === 'k' ? 'cardEdit' : 'billEdit' } : null; }
  const p = payById(x.id), pay = p?.payments.find((y) => money.isPayment(y, { pid: x.pid, due: x.due, paidOn: x.on }) && money.awaitsBank(y, p.card ? bankCardOf(st.bankLinks, p.id) : ''));
  return pay ? { name: p.name, back: 'money', p, pay } : null;
}
export function txPickHtml() {
  const x = st.tpick, t = pickTarget();
  if (!t) return '<main class="screen"><p>That payment isn\'t waiting on a match now.</p><button class="btn2" data-act="go" data-to="money">Back to Money</button></main>';
  const from = x.form ? addDays(today(), -PICK_DAYS) : addDays(x.on, -money.PICK_BACK);
  const list = chargesToPick(from);
  const rows = list.map((c) => `<button class="evrow" data-act="tpickUse" data-k="${esc(c.key)}"><span class="what">${esc(c.name)}<div class="muted small" style="font-weight:400;word-break:break-word">${esc(c.desc)}</div><div class="muted small" style="font-weight:400">${esc(c.bank)} · ${esc(dayInText(c.day))}${c.pending ? ' (pending)' : ''}</div></span><span class="money">${esc(usd2(c.amount))}</span></button>`).join('');
  return `<main class="screen">
    <p>${x.form ? `Tap the charge that paid ${esc(t.name)}. Lifehack looks for its words on your bank statement from then on.` : `Tap the charge that paid ${esc(t.name)} (${esc(usd2(t.pay.amount))}, marked paid ${esc(dayInText(t.pay.paidOn))}).`}</p>
    <section class="card">${rows || `<p class="muted" style="margin:0">No money out of your bank since ${esc(shortDay(from).slice(0, 9))} that isn't matched already.</p>`}</section>
    <p class="muted small">Lifehack sees the last ${PICK_DAYS} days of your bank's charges.</p>
    <button class="btn2" data-act="go" data-to="${t.back}">Cancel</button></main>`;
}
// Where the card form goes back to: the card's page, Balances (Add it to my cards), or the list.
// Back from the card form: where she came from (Jen, Nov 30), never a screen she didn't open.
const cardBack = () => (st.kdraft?.id ? 'cardPage' : st.kdraft?.fromBank ? st.kdraft.back || 'balances' : st.kdraft?.back || 'bills');
// on: the day it came (the bank's day, or one she picked); tx: the bank deposit, used once (6a).
export async function savePaycheck(payday, depId, amount, { on = today(), tx = null } = {}) {
  const pc = st.paychecks[payday] || { payday, deposits: {} };
  const before = st.paychecks[payday] ? structuredClone(st.paychecks[payday]) : null;
  const next = { ...pc, deposits: { ...pc.deposits, [depId]: { amount: Math.round(amount * 100) / 100, on: pastDay(on), ...(tx ? { tx } : {}) } } };
  const tot = paycheckTotal(st.settings.pay, next);
  if (tot.complete) { next.total = tot.total; next.recordedOn = today(); }
  await store.put('paychecks', next, { id: paycheckId(payday), date: payday });
  st.paychecks[payday] = next;
  return { before, tot };
}
export async function undoPaycheck(payday, before) {
  if (before) { await store.put('paychecks', before, { id: paycheckId(payday), date: payday }); st.paychecks[payday] = before; }
  else { await store.remove(paycheckId(payday)); delete st.paychecks[payday]; }
}
// Last time's amount for an account: what she typed for its last paycheck.
function lastDeposit(depId) {
  const list = Object.values(st.paychecks).filter((p) => p.deposits?.[depId]).sort((a, b) => b.payday.localeCompare(a.payday));
  return list[0]?.deposits[depId].amount ?? null;
}
// back: where Cancel, Save and the arrow go (Tithes when she came from its calculator).
function openPaycheck(payday, depId, seen = null, back = st.screen === 'tithes' ? 'tithes' : 'money', { on = today(), tx = null } = {}) {
  st.pcBack = back;
  const d = depositsOf(st.settings.pay).find((x) => x.id === depId);
  const last = seen ?? d?.fixed ?? lastDeposit(depId);
  st.pc = { payday, depId, pad: last ? String(last) : '', on, tx };
  st.pcOpen = false;
  set({ screen: 'paycheck', msg: '' });
}
export async function moneyAction(act, b) {
  const d = b.dataset;
  switch (act) {
    case 'paidFold': (st.paidOpen ||= {})[d.id] = !st.paidOpen[d.id]; render(); return true;
    case 'spendOpen': (st.spendOpen ||= {})[d.id] = !st.spendOpen[d.id]; render(); return true;
    case 'po': { const o = st.po; if (d.k === 'card') { o.card = d.v; o.amt = 'owed'; o.own = ''; } else { o[d.k] = d.v === 'owed' ? 'owed' : Number(d.v); if (d.k === 'amt') o.own = ''; } render(); return true; }
    case 'billPaid': {
      const p = payById(d.id);
      if (!p) return true;
      const last = money.lastPayment(p), acct = bankForBill(depositFor(st.settings.pay, p.record.accountId).id) || (bankChoices().length === 1 ? bankChoices()[0].id : '');
      // Session 6b: with Payment found, Paid on starts on the bank's day and the payment keeps that charge.
      const h = st.billHints?.[p.id];
      st.bpay = { id: p.id, pad: !needsPad(p) ? '' : d.amt ? String(Number(d.amt)) : p.card ? '' : String(last?.amount ?? p.amount), how: 'online', checkNo: '', acct, on: h?.day && h.day <= today() ? h.day : today(), tx: h?.tx || null };
      set({ screen: 'billPay', msg: '' }); return true;
    }
    // Change or remove a payment (session 6b, "everything changeable").
    case 'payChange': {
      const p = payById(d.id), pay = p?.payments.find((x) => money.isPayment(x, { pid: d.pid, due: d.due, paidOn: d.on }));
      if (!pay) return true;
      st.payEdit = store.startFrom({ id: p.id, pid: pay.id, due: pay.due, amount: String(pay.amount), on: pay.paidOn }, p.id);
      set({ screen: 'payEdit', msg: '' }); return true;
    }
    case 'payEditSave': case 'payRemove': {
      const e = st.payEdit, p = e && payById(e.id), r = p && (p.card ? st.cards : st.bills).find((x) => x.id === p.id);
      // The payment she opened, wherever it is in the list now; gone if another phone removed it.
      const i = r ? p.payments.findIndex((x) => x.id === e.pid) : -1;
      if (i < 0) { st.payEdit = null; set({ screen: 'money' }); return true; }
      const before = r.data, res = act === 'payRemove' ? { record: money.removePayment(before, i) } : money.changePayment(before, i, { amount: e.amount, paidOn: e.on }, today());
      if (res.error) { set({ msg: res.error }); return true; }
      await store.put(p.table, res.record, { id: r.id, from: act === 'payRemove' ? null : e }); r.data = res.record;
      offerUndo(act === 'payRemove' ? `Removed. ${p.name} is due ${shortDay(res.record.nextDue)}.` : `${p.name}: payment changed.`, async () => { await store.put(p.table, before, { id: r.id }); r.data = before; });
      st.payEdit = null; set({ screen: 'money', msg: '' }); return true;
    }
    // Cash from the ATM (session 6b): Put some in envelopes, Used it to pay something, No thanks.
    case 'atmOpen': {
      const x = atmAsksFor().find((y) => y.key === d.k);
      if (!x) return true;
      st.atm = { ask: x, mode: d.v === 'used' ? 'used' : 'split', amounts: {}, note: '' };
      set({ screen: 'atm', msg: '' }); return true;
    }
    case 'atmNo': case 'atmSave': {
      const x = act === 'atmNo' ? atmAsksFor().find((y) => y.key === d.k) : st.atm?.ask;
      if (!x) { st.atm = null; set({ screen: 'money' }); return true; }
      const before = st.settings.atmDone || [], note = act === 'atmNo' ? '' : String(st.atm.note || '').trim().replace(/\s+/g, ' ').slice(0, 60);
      if (act === 'atmSave' && st.atm.mode === 'split') {
        const sp = moves.splitAtm(x.amount, st.atm.amounts);
        if (sp.error) { set({ msg: sp.error }); return true; }
        const ids = [];
        for (const l of sp.lines) {
          const env = (st.cash || []).find((y) => y.id === l.env);
          if (env) ids.push(await addMove(env, { env: env.id, date: x.day, at: Date.now(), amount: l.amount, note: 'From the ATM', atm: x.saved }));
        }
        if (sp.rest >= 0.01 && note) { st.settings.atmDone = moves.keepSaved(before, { ...x.saved, split: true, note }); await store.saveSettings(st.settings); }
        const n = sp.lines.length;
        offerUndo(`Put in ${n} envelope${n === 1 ? '' : 's'}${sp.rest >= 0.01 ? `, and ${usd2(sp.rest)} used to pay something` : ''}.`, async () => {
          for (const id of ids) await removeMove(id);
          st.settings.atmDone = before; await store.saveSettings(st.settings);
        });
      } else {
        st.settings.atmDone = moves.keepSaved(before, { ...x.saved, used: true, ...(note ? { note } : {}) }); await store.saveSettings(st.settings);
        offerUndo(act === 'atmNo' ? 'OK.' : 'Saved as used to pay something.', async () => { st.settings.atmDone = before; await store.saveSettings(st.settings); });
      }
      st.atm = null; set({ screen: 'money', msg: '' }); return true;
    }
    case 'bpPad': st.bpay.pad = money.padPress(st.bpay.pad, d.k); render(); return true;
    case 'bpHow': st.bpay.how = d.v; set({ msg: '' }); return true;
    case 'bpAcct': st.bpay.acct = d.v; set({ msg: '' }); return true;
    case 'bpAmt': st.bpay.pad = String(Number(d.v)); render(); return true;
    case 'bpSave': {
      const bp = st.bpay, p = payById(bp.id);
      if (!p) { st.bpay = null; set({ screen: 'money' }); return true; }
      const amount = needsPad(p) ? Number(bp.pad) : p.amount;
      if (needsPad(p) && (bp.pad === '' || !(amount >= 0))) { set({ msg: 'Type how much you paid.' }); return true; }
      if (p.card && amount === 0) { await skipCard(p); st.bpay = null; set({ screen: 'money', msg: '' }); return true; }
      if (bp.how === 'check') {
        if (!bp.acct && bankChoices().length) { set({ msg: 'Pick the account the check comes out of.' }); return true; }
        const { data, error } = checks.cleanCheck({ acct: bp.acct, amount, to: p.name, checkNo: bp.checkNo, written: pastDay(bp.on), from: p.card ? { card: p.id } : { bill: p.id } }, today(), { noAcct: true });
        if (error) { set({ msg: error }); return true; }
        const cid = await putCheck(null, data);
        await payBill(p, amount, { check: cid, data }, pastDay(bp.on));
      } else await payBill(p, amount, null, pastDay(bp.on), bp.tx);
      st.bpay = null; set({ screen: 'money', msg: '' }); return true;
    }
    case 'depositCame': {
      const s = st.settings.pay, dep = depositsOf(s).find((x) => x.id === d.d);
      if (!dep) return true;
      // A same-every-time amount is one tap, unless it's the last one in: then she sees the whole paycheck.
      const others = depositsOf(s).filter((x) => x.id !== dep.id && !st.paychecks[d.p]?.deposits?.[x.id]);
      if (dep.fixed != null && others.length) {
        const { before } = await savePaycheck(d.p, dep.id, dep.fixed);
        offerUndo(`${dep.name}: ${usd(dep.fixed)} came in.`, () => undoPaycheck(d.p, before));
        render(); return true;
      }
      openPaycheck(d.p, dep.id, d.amt ? Number(d.amt) : null); return true;
    }
    // Session 6a: the It came card filled in from her bank.
    case 'depRight': {
      const s = st.settings.pay, dep = depositsOf(s).find((x) => x.id === d.d), amt = Number(d.amt);
      if (!dep || !(amt > 0)) return true;
      const { before, tot } = await savePaycheck(d.p, dep.id, amt, { on: d.day, tx: d.k });
      const v = money.paycheckView(tot.total, 0), name = s.deposits?.length ? dep.name : 'Your paycheck';
      offerUndo(tot.complete ? `Saved. ${usd2(tot.total)} take-home: ${usd2(v.second)} second tithe and ${usd2(v.first)} first tithe.` : `${name}: ${usd2(amt)} came in. Still waiting on ${tot.waiting.map((x) => x.name).join(' and ')}.`, () => undoPaycheck(d.p, before));
      render(); return true;
    }
    case 'depChange': openPaycheck(d.p, d.d, Number(d.amt), undefined, { on: d.day, tx: d.k }); return true;
    case 'depNotPay': {
      await setNotPay(d.k);
      offerUndo("Set aside. It won't be offered for a paycheck again.", () => setNotPay(d.k, false));
      if (d.back) { st.pc = null; set({ screen: st.pcBack || 'money', msg: '' }); } else render();
      return true;
    }
    case 'depLater': {
      const t = today(), key = d.p + '|' + d.d, was = st.settings.payLater || {};
      st.settings.payLater = { ...Object.fromEntries(Object.entries(was).filter(([, v]) => v === t)), [key]: t };
      await store.saveSettings(st.settings);
      offerUndo("OK. It's put away until tomorrow.", async () => { const x = { ...(st.settings.payLater || {}) }; delete x[key]; st.settings.payLater = x; await store.saveSettings(st.settings); });
      render(); return true;
    }
    case 'pcSavedOpen': st.pcSaved = d.p; set({ screen: 'paycheckSaved', msg: '' }); return true;
    case 'pcSavedChange': {
      const x = st.paychecks[d.p]?.deposits?.[d.d];
      openPaycheck(d.p, d.d, x?.amount ?? null, 'paycheckSaved', { on: x?.on || today(), tx: x?.tx || null }); return true;
    }
    case 'pcRemove': {
      const p = st.paychecks[st.pcSaved]; if (!p) return true;
      const before = structuredClone(p);
      await store.remove(paycheckId(p.payday)); delete st.paychecks[p.payday];
      set({ screen: 'money', msg: '' });
      offerUndo(`Removed your ${shortDay(p.payday)} paycheck.`, async () => { await store.put('paychecks', before, { id: paycheckId(before.payday), date: before.payday }); st.paychecks[before.payday] = before; });
      return true;
    }
    case 'gotPaid': {
      const s = st.settings.pay, t = today();
      const due = s ? depositsToMark(s, t, st.paychecks)[0] : null;
      if (due) { openPaycheck(due.payday, due.deposit.id); return true; }
      if (!s) { openPaycheck(t, DEFAULT_DEPOSIT.id); return true; }
      // Off schedule (an early or extra paycheck): her next payday's money that hasn't come yet.
      const p = nextPayday(s, addDays(t, -1)), left = depositsOf(s).find((x) => !st.paychecks[p]?.deposits?.[x.id]);
      if (!left) { st.pcSaved = p; set({ screen: 'paycheckSaved', msg: '' }); return true; }
      openPaycheck(p, left.id); return true;
    }
    case 'pcPad': st.pc.pad = money.padPress(st.pc.pad, d.k); render(); return true;
    case 'pcBills': st.pcOpen = !st.pcOpen; render(); return true;
    case 'pcSave': {
      const pc = st.pc, amount = Number(pc.pad);
      if (!(amount > 0)) { set({ msg: 'Type how much came in first.' }); return true; }
      const on = pastDay((typeof document === 'undefined' ? null : document.getElementById('pcOn')?.value) ?? pc.on);
      const { before, tot } = await savePaycheck(pc.payday, pc.depId, amount, { on, tx: pc.tx || null });
      const v = money.paycheckView(tot.total, 0);
      st.pc = null;
      set({ screen: st.pcBack || 'money', msg: '' });
      offerUndo(tot.complete ? `Saved. ${usd2(v.second)} second tithe${titheAccount() ? ` to move to ${titheAccount().label || 'your second tithe account'}` : ' counted'}, and ${usd2(v.first)} first tithe to pay.` : `Saved. Still waiting on ${tot.waiting.map((x) => x.name).join(' and ')}.`, () => undoPaycheck(pc.payday, before));
      return true;
    }
    case 'stmtPick': st.tpick = { form: d.f === 'k' ? 'k' : 'b' }; set({ screen: 'txPick', msg: '' }); return true;
    case 'txFind': st.tpick = { id: d.id, pid: d.pid, due: d.due, on: d.on }; set({ screen: 'txPick', msg: '' }); return true;
    case 'tpickUse': {
      const x = st.tpick, t = pickTarget(), c = t && chargesToPick('0000-00-00').find((y) => y.key === d.k);
      if (!c) { set({ screen: t?.back || 'money' }); return true; }
      const words = statementGuess(c.desc);
      if (x.form) { (x.form === 'k' ? st.kdraft : st.bdraft).statementName = words; st.tpick = null; set({ screen: t.back }); return true; }
      const r = (t.p.card ? st.cards : st.bills).find((y) => y.id === t.p.id), before = r.data;
      const after = money.matchPayment(before, { pid: x.pid, due: x.due, paidOn: x.on }, { key: c.key, acct: c.acct, amount: -c.amount, day: c.day, pending: c.pending }, words, t.p.card ? bankCardOf(st.bankLinks, t.p.id) : '');
      await store.put(t.p.table, after, { id: r.id }); r.data = after;
      st.tpick = null;
      offerUndo(`${t.name} matched to ${c.name}.${before.statementName ? '' : ` From now on Lifehack looks for “${words}”.`}`, async () => { await store.put(t.p.table, before, { id: r.id }); r.data = before; });
      set({ screen: 'money', msg: '' }); return true;
    }
    case 'billNew': st.bdraft = { ...money.emptyBill(today()), id: null, accountId: '', back: d.back || 'bills' }; set({ screen: 'billEdit', msg: '' }); return true;
    case 'billEdit': { const r = st.bills.find((x) => x.id === d.id); if (!r) return true; st.bdraft = store.startFrom({ ...r.data, amount: String(r.data.amount), id: r.id, accountId: r.data.accountId || '', back: d.back || 'bills' }, r.id); set({ screen: 'billEdit', msg: '' }); return true; }
    case 'bEvery': st.bdraft.every = Number(d.v); render(); return true;
    case 'bAcct': st.bdraft.accountId = d.v; render(); return true;
    case 'kAcct': st.kdraft.accountId = d.v; render(); return true;
    case 'kPromo': st.kdraft[d.k] = d.v; render(); return true;
    case 'billSave': {
      const m = st.bdraft, back = m.back || 'bills', { record, error } = money.cleanBill(m);
      if (error) { set({ msg: error }); return true; }
      const prev = m.id ? st.bills.find((x) => x.id === m.id)?.data : null;
      // Keep the series where it was unless the next due date changed.
      if (prev && prev.nextDue === record.nextDue && prev.every === record.every && prev.rule) record.rule = prev.rule;
      if (multiAccounts()) record.accountId = m.accountId || '';
      const id = await store.put('bills', record, m.id ? { id: m.id, from: m } : {});
      const i = st.bills.findIndex((x) => x.id === id);
      if (i >= 0) st.bills[i] = { ...st.bills[i], data: record }; else st.bills.push({ id, table: 'bills', data: record });
      if (m.forCar && !m.id) await billForCar(m.forCar, id); // "+ Car insurance" on the car: comes back ticked
      st.bdraft = null; toast(`${record.name} saved.`); set({ screen: back, msg: '' }); return true;
    }
    case 'billDelete': {
      const r = st.bills.find((x) => x.id === st.bdraft.id), back = st.bdraft.back || 'bills';
      if (!r || !confirm(`Delete ${r.data.name}? It comes off Money and the calendar.`)) return true;
      await store.remove(r.id); st.bills = st.bills.filter((x) => x.id !== r.id); st.bdraft = null;
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('bills', r.data, { id: r.id }); st.bills.push(r); });
      set({ screen: back, msg: '' }); return true;
    }
    case 'cardNew': st.kdraft = { ...money.emptyCard(today()), id: null, accountId: '', back: d.back || 'bills' }; set({ screen: 'cardEdit', msg: '' }); return true;
    case 'cardEdit': { const r = st.cards.find((x) => x.id === d.id); if (!r) return true; const c = r.data; st.kdraft = { ...c, id: r.id, apr: String(c.apr), promoApr: c.promoApr == null ? '' : String(c.promoApr), minPayment: String(c.minPayment), plannedPayment: c.plannedPayment == null ? '' : String(c.plannedPayment), limit: c.limit == null ? '' : String(c.limit), cashBack: c.cashBack == null ? '' : String(c.cashBack), storeName: c.storeName || '', storePct: c.storePct == null ? '' : String(c.storePct), closeDay: c.closeDay == null ? '' : String(c.closeDay), accountId: c.accountId || '' }; store.startFrom(st.kdraft, r.id); set({ screen: 'cardEdit', msg: '' }); return true; }
    case 'cardSave': {
      const m = st.kdraft, { record, error } = money.cleanCard(m, today());
      if (error) { set({ msg: error }); return true; }
      if (multiAccounts()) record.accountId = m.accountId || '';
      const id = await store.put('accounts', record, m.id ? { id: m.id, from: m } : {});
      const i = st.cards.findIndex((x) => x.id === id);
      if (i >= 0) st.cards[i] = { ...st.cards[i], data: record }; else st.cards.push({ id, table: 'accounts', data: record });
      // Added from a bank card: the two are linked. Otherwise its last 4 may match one by itself.
      if (m.fromBank) await linkCard(id, m.fromBank);
      await matchCards();
      st.kdraft = null; st.cardId = id; st.cardRelink = false;
      if (!m.id) st.cardBack = m.back || 'bills';
      toast(m.fromBank ? `${record.name} added and connected to your bank. Its payment shows with your bills.` : `${record.name} saved. Its payment shows with your bills.`);
      set({ screen: m.id ? 'cardPage' : m.fromBank ? m.back || 'balances' : m.back || 'bills', msg: '' }); return true;
    }
    // One card, one page (session 3a).
    // Back goes where she came from: My bills and cards, or My money places (session 3d).
    case 'cardPage': st.cardId = d.id; st.cardRelink = false; st.cardBack = d.back || 'bills'; set({ screen: 'cardPage', msg: '' }); return true;
    case 'cardRelink': st.cardRelink = !st.cardRelink; render(); return true;
    case 'cardLink': {
      await linkCard(st.cardId, d.v || '');
      st.cardRelink = false;
      toast(d.v ? `Connected to ${freeBankCards(st.cardId).find((a) => a.id === d.v)?.label || 'that card'}.` : 'No live balance linked now.');
      render(); return true;
    }
    case 'cardDelete': {
      const r = st.cards.find((x) => x.id === st.kdraft.id);
      if (!r || !confirm(`Delete ${r.data.name}? Its payment comes off your bills.`)) return true;
      await store.remove(r.id); st.cards = st.cards.filter((x) => x.id !== r.id); st.kdraft = null;
      offerUndo(`Deleted ${r.data.name}.`, async () => { await store.put('accounts', r.data, { id: r.id }); st.cards.push(r); });
      set({ screen: st.cardBack === 'places' ? 'places' : 'bills', msg: '' }); return true;
    }
  }
  return false;
}
// by: { check: its record id, data } when she paid by check. Undo takes back both.
// tx: the bank charge from Payment found (session 6b), kept on the payment so it's never offered again.
async function payBill(p, amount, by = null, paidOn = today(), tx = null) {
  const list = p.card ? st.cards : st.bills, r = list.find((x) => x.id === p.id), before = r.data;
  const after = money.markPaid(before, p.rule, paidOn, amount, by ? { check: by.check } : { tx });
  await store.put(p.table, after, { id: r.id }); r.data = after;
  const acct = by?.data.acct && bankChoices().find((a) => a.id === by.data.acct);
  const how = by ? ` by ${checks.checkTitle(by.data).split(' · ')[0].toLowerCase()}${acct ? `. It's outstanding on ${acct.label}` : ''}` : '';
  offerUndo(`${p.name} paid${how}. Next due ${shortDay(after.nextDue)}.`, async () => {
    await store.put(p.table, before, { id: r.id }); r.data = before;
    if (by) { await store.remove(by.check); st.checks = (st.checks || []).filter((c) => c.id !== by.check); }
  });
}

// Owed nothing on a card (Jen, Dec 15): it moves to its next due date, with no payment kept.
async function skipCard(p) {
  const r = st.cards.find((x) => x.id === p.id), before = r.data, after = money.skipDue(before, p.rule);
  await store.put(p.table, after, { id: r.id }); r.data = after;
  offerUndo(`Nothing owed on ${p.name}. Next due ${shortDay(after.nextDue)}.`, async () => { await store.put(p.table, before, { id: r.id }); r.data = before; });
}

// ---------- Which card should I use? (Phase 15, docs/WHICH-CARD-PLAN.md) ----------
// The page and its taps are shared with the prototype (screens/cardview.js); this is what they read.
// Each paycheck account that pays a card: its bank side (her phones, once checked), every bill it
// pays due up to `to`, each paycheck that lands in it by then (her usual amount; the account that
// gets what's left gives both tithes), and everyday spending (hers if she typed it).
function wcAccounts(to) {
  const s = st.settings.pay;
  if (!s) return { nopay: { id: 'nopay', name: '', why: 'The $200 isn’t checked: set your pay schedule first.' } };
  const t = today(), all = payList(), hints = st.billHints || {}, deps = depositsOf(s);
  const recorded = Object.values(st.paychecks || {}).sort((a, b) => b.payday.localeCompare(a.payday));
  const usual = (d) => (d.fixed != null ? d.fixed : recorded.find((p) => p.deposits?.[d.id]?.amount > 0)?.deposits[d.id].amount ?? null);
  const total = deps.reduce((n, d) => n + (usual(d) ?? 0), 0), tithes = 2 * titheOf(total);
  const names = all.map((p) => p.record.statementName).filter(Boolean), amounts = all.map((p) => p.amount);
  const out = {};
  for (const d of deps) {
    const side = wcBankSide(d.id);
    const why = side.why === 'phone' ? (st.helper ? 'The $200 isn’t checked on this phone: her bank balances are on her phones only.' : 'The $200 isn’t checked yet: syncing isn’t turned on.')
      : side.why === 'bank' ? 'The $200 isn’t checked yet: your bank balances come at the next check.'
        : side.why === 'match' ? `The $200 isn’t checked for ${d.name}: match it on Balances.` : '';
    const bills = [];
    for (const p of all.filter((x) => depositFor(s, x.record.accountId).id === d.id)) {
      const e = money.expected(p);
      for (const date of money.dueDates(p, to)) if (!(date === p.nextDue && hints[p.id])) bills.push({ name: p.name, amount: e.amount, date });
    }
    const amt = usual(d), rest = d.fixed == null;
    const pay = amt == null ? [] : paydays(s, addDays(t, -7), addDays(to, 7)).map((p) => depositDay(p, d)).filter((day) => day > t && day <= to)
      .map((day) => ({ date: day, amount: rest ? Math.round((amt - tithes) * 100) / 100 : amt, text: rest ? `Paycheck ${wcDay(day)}, after both tithes` : `Paycheck ${wcDay(day)}` }));
    const estimate = side.lines ? everydayWeekly(side.lines, { names, amounts }) : 0, typed = st.settings.everyday?.[d.id];
    out[d.id] = { id: d.id, name: d.name, why, inBank: side.inBank ?? 0, checks: side.checks || 0, bills, pay, weekly: typed ?? estimate, typed: typed != null, estimate };
  }
  return out;
}
const wcIo = {
  get st() { return st; },
  cards: () => {
    const owed = cardOwed(), s = st.settings.pay;
    return (st.cards || []).map((r) => ({ id: r.id, ...r.data, owed: typeof owed[r.id] === 'number' ? owed[r.id] : null, from: s ? depositFor(s, r.data.accountId).id : 'nopay' }));
  },
  accounts: (to) => wcAccounts(to),
  async saveWeekly(id, v) {
    const e = { ...(st.settings.everyday || {}) };
    if (v == null) delete e[id]; else e[id] = v;
    st.settings.everyday = e; await store.saveSettings(st.settings);
  },
  today: () => today(), canEdit: () => canEdit(), render: () => render(), toast: (t) => toast(t), go: (screen) => set({ screen, msg: '' }),
};
// Typing on Which card should I use? (app.js's input listener). True if it was one of its boxes.
export const wcTyped = (e) => wcInput(e, wcIo);

export const section = {
  afterBank: [autoCardPayments], // after each new bank check (balances.js)
  // Her information: loaded at unlock, and again after a sync brings changes.
  load: loadMoney,
  screens: {
    money: { tab: 'more', draw: () => withMenu('Money', 'money', moneyHtml(), 'more') },
    paycheck: { tab: 'more', draw: () => withMenu('I got paid', 'money', paycheckHtml(), st.pcBack || 'money') },
    paycheckSaved: { tab: 'more', draw: () => withMenu('Your paycheck', 'money', paycheckSavedHtml(), 'money') },
    billPay: { tab: 'more', draw: () => withMenu('Paid', 'bill', billPayHtml(), 'money') },
    payEdit: { tab: 'more', draw: () => withMenu('Change payment', 'bill', payEditHtml(), 'money') },
    atm: { tab: 'more', draw: () => withMenu('Cash from the ATM', 'money', atmHtml(), 'money') },
    billEdit: { tab: 'more', draw: () => withMenu(st.bdraft?.id ? 'Change bill' : 'Add a bill', 'bill', billEditHtml(), st.bdraft?.back || 'bills') },
    txPick: { tab: 'more', draw: () => withMenu('Pick the charge', 'bill', txPickHtml(), st.tpick?.form === 'k' ? 'cardEdit' : st.tpick?.form ? 'billEdit' : 'money') },
    cardEdit: { tab: 'more', draw: () => withMenu(st.kdraft?.id ? 'Change card' : st.kdraft?.fromBank ? 'Add credit limit and due date' : 'Add a card', 'money', cardEditHtml(), cardBack()) },
    cardPage: { tab: 'more', draw: () => withMenu((st.cards || []).find((x) => x.id === st.cardId)?.data.name || 'Card', 'bill', cardPageHtml(), st.cardBack || 'bills') },
    bills: { tab: 'more', draw: () => withMenu('My bills and cards', 'bill', billsHtml(), 'money') },
    payoff: { tab: 'more', draw: () => withMenu('Payoff', 'card', payoffPageHtml(), 'money') },
    whichCard: { tab: 'more', draw: () => withMenu('Which card should I use?', 'card', wcPageHtml(wcIo), 'money') },
    nextPeriod: { tab: 'more', draw: () => withMenu('Next pay period', 'calendar', nextPeriodHtml(), 'money') },
  },
  // Which card should I use?'s taps go to the shared handler (screens/cardview.js).
  taps: Object.fromEntries(wcTapNames.map((name) => [name, (b) => wcAct(name, b.dataset, wcIo)])),
  // Its other taps: true when one was handled.
  act: moneyAction,
  // Taps that change her information: a helper's phone that's only looking can't use them.
  edits: [...wcEditTaps, 'txFind', 'tpickUse', 'payChange', 'payEditSave', 'payRemove', 'atmOpen', 'atmNo', 'atmSave', 'cardLink', 'cardRelink', 'billPaid', 'bpSave', 'depositCame', 'depRight', 'depChange', 'depNotPay', 'depLater', 'pcSavedChange', 'pcRemove', 'gotPaid', 'pcSave', 'billNew', 'billEdit', 'billSave', 'billDelete', 'cardNew', 'cardEdit', 'cardSave', 'cardDelete'],
};
