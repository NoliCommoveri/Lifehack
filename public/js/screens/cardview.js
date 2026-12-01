// Which card should I use? (Phase 15, docs/WHICH-CARD-PLAN.md, Jen, Dec 1): the page, the card
// form's rewards box and the card page's lines, shared word for word by the app and the
// prototype so the two can't drift. The math is core/whichcard.js.
//
// It draws from what it's given and changes only the state object, and her typed weekly
// everyday spending through `io`, which the app (screens/money.js) and the prototype
// (prototype/proto.js) each supply:
//   io.st                  the screen state (wc: { amt, store, by, months, monthly, open, edit, weeklyText, msg })
//   io.cards()             her cards, as core/whichcard.js reads them
//   io.accounts(to)        { id: account } for each account that pays a card, its bills up to `to`
//   io.saveWeekly(id, dollars | null)   her own weekly amount for that account (null: use Lifehack's)
//   io.today()  io.canEdit()  io.render()  io.toast(text)  io.go(screen)
// The prototype builds this file in (prototype/build.mjs), so names here must not clash with the
// other files it builds in.
import * as wcc from '../core/whichcard.js';
import { usd, usd2, readAmount } from '../core/money.js';
import { icon } from '../icons.js';

const escW = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export const wcState = (io) => (io.st.wc ||= { amt: '', store: '', by: 'months', months: 8, monthly: 125, open: null, edit: null, weeklyText: '', msg: '' });
const wcAmount = (w) => { const n = readAmount(w.amt); return Number.isFinite(n) && n >= 1 && n < 100000 ? Math.round(n * 100) / 100 : null; };

// ---------- Money's tile, and Payoff's link ----------
export const wcTileHtml = () => `<button class="tile t-purple" data-act="wcOpen">${icon('card', 28)}<span class="tt">Which card?</span><span class="small">For something you’re buying</span></button>`;
export const wcLinkHtml = () => '<button class="btn2" data-act="wcOpen">Which card should I use?</button>';

// ---------- the page ----------
function wcRun(io) {
  const w = wcState(io), amount = wcAmount(w), cards = io.cards();
  if (!amount || !cards.length) return { w, amount, cards, res: null };
  const today = io.today();
  const to = cards.reduce((m, c) => { const d = wcc.firstPayment(c, today).due; return d > m ? d : m; }, today);
  const res = wcc.checkCards(cards, { amount, store: w.store, by: w.by, months: w.months, monthly: w.monthly, today, accounts: io.accounts(to) });
  return { w, amount, cards, res };
}
const wcSaysText = (r) => (r.res ? wcc.planText(r.res.pick || r.res.list[0], r.w.by) : '');
export function wcPageHtml(io) {
  const r = wcRun(io), { w, cards } = r, stores = wcc.discountStores(cards);
  if (!cards.length) return `<main class="screen"><section class="card stack"><p style="margin:0">Add your cards first, with their interest rates. Then Lifehack can pick one for something you’re buying.</p></section></main>`;
  const chip = (act, v, label, on) => `<button class="chip" data-act="${act}" data-v="${escW(v)}" aria-pressed="${on}">${escW(label)}</button>`;
  const value = w.by === 'amount' ? `${usd(w.monthly)} a month` : `${w.months} month${w.months === 1 ? '' : 's'}`;
  const less = w.by === 'amount' ? w.monthly <= wcc.WC_STEP : w.months <= wcc.WC_MONTHS[0], more = w.by === 'amount' ? w.monthly >= 5000 : w.months >= wcc.WC_MONTHS[1];
  return `<main class="screen">
    <section class="card stack">
      <label class="stack"><span class="label">How much is it?</span><input class="input" id="wcAmt" inputmode="decimal" placeholder="For example 700" value="${escW(w.amt)}" autocomplete="off"></label>
      ${stores.length ? `<div><strong>Where are you buying it?</strong><div class="chips" style="margin-top:0.4rem">${stores.map((s) => chip('wcStore', s, s, w.store === s)).join('')}${chip('wcStore', '', 'Somewhere else', !stores.includes(w.store))}</div></div>` : ''}
      <div><strong>How will you pay it off?</strong><div class="chips" style="margin-top:0.4rem">${chip('wcBy', 'months', 'By months', w.by === 'months')}${chip('wcBy', 'amount', 'By amount', w.by === 'amount')}</div></div>
      <div class="stepper"><button class="btn2" data-act="wcStep" data-n="-1" aria-label="${w.by === 'amount' ? `${usd(wcc.WC_STEP)} less` : 'One month less'}" ${less ? 'disabled' : ''}>−</button><strong class="big">${escW(value)}</strong><button class="btn2" data-act="wcStep" data-n="1" aria-label="${w.by === 'amount' ? `${usd(wcc.WC_STEP)} more` : 'One month more'}" ${more ? 'disabled' : ''}>+</button></div>
      <p class="muted" id="wcSays" style="margin:0;text-align:center">${escW(wcSaysText(r))}</p>
    </section>
    <div id="wcResult">${wcResultHtml(io, r)}</div>
    ${wcEverydayHtml(io)}
    <p class="muted small">Estimates, not financial advice.</p></main>`;
}
const kvW = (k, v, cls = '') => `<div class="kv${cls}"><span>${k}</span><span class="money" style="text-align:right">${v}</span></div>`;
export function wcResultHtml(io, r = wcRun(io)) {
  const { w, res } = r;
  if (!r.amount) return '<p class="muted">Type how much it costs to see which card to use.</p>';
  if (!res) return '';
  const p = res.pick, today = io.today();
  const pickHtml = p ? (() => {
    const c = p.card, n = p.plan.months;
    const leftLine = p.left ? `<button class="foldrow" data-act="wcFold" data-id="${escW(p.id)}" aria-expanded="${w.open === p.id}"><span>First payment ${escW(wcc.wcDay(p.first.due))} from ${escW(p.acct.name)}: about ${escW(usd(Math.round(p.left.left)))} left that day</span><span class="chev${w.open === p.id ? ' up' : ''}">${icon('chevron')}</span></button>
        ${w.open === p.id ? `<div>${p.left.lines.map((l) => `<div class="kv small"><span>${escW(l.text)}</span><span class="money">${l.amount < 0 ? '−' : ''}${escW(usd2(Math.abs(l.amount)))}</span></div>`).join('')}<div class="kv total"><span>Left that day</span><span class="money">${p.left.left < 0 ? '−' : ''}${escW(usd2(Math.abs(p.left.left)))}</span></div></div>` : ''}`
      : `<div class="kv"><span>First payment</span><span>${escW(wcc.wcDay(p.first.due))}</span></div>`;
    return `<section class="card stack"><p class="label" style="margin:0">Use this card</p>
      <strong class="big">${escW(c.name)}</strong>
      <p style="margin:0">${escW(p.reason)}</p>
      <div>
        ${kvW('Each month', escW(usd2(p.plan.payment)))}
        ${kvW('Paid off', `about ${escW(wcc.wcMonthYear(p.plan.doneOn))}${w.by === 'amount' ? ` · ${n} month${n === 1 ? '' : 's'}` : ''}`)}
        ${kvW('Interest', escW(usd2(p.interest)))}
        ${p.discount ? kvW(`${escW(c.storeName)} discount`, `−${escW(usd2(p.discount))}`) : ''}
        ${p.cashBack ? kvW('Cash back', `−${escW(usd2(p.cashBack))}`) : ''}
        ${p.discount || p.cashBack ? kvW(p.cost < 0 ? 'You come out ahead' : 'Costs you', escW(usd2(Math.abs(p.cost))), ' total') : ''}
        ${p.room != null ? kvW('Room left after', escW(usd(Math.round(p.room - p.financed)))) : ''}
      </div>
      ${p.plan.backInterest > 0.5 ? `<div class="note" style="margin:0">Not paid off by ${escW(wcc.wcMonthYear(c.promoEnds))}, so about ${escW(usd(Math.round(p.plan.backInterest)))} of interest comes back. It’s in the interest above.</div>` : ''}
      ${leftLine}
      <p class="small" style="margin:0"><strong>When to buy:</strong> ${escW(wcc.whenToBuy(c, today))}</p></section>`;
  })() : `<section class="card note stack"><strong>None of your cards passes every check for this.</strong><span class="small">Try more months, a bigger monthly amount, or less.</span></section>`;
  const others = res.list.filter((x) => x !== p);
  const row = (x) => `<div class="kv"><span><strong>${escW(x.card.name)}</strong><div class="small${x.fails.length ? ' bad' : ' muted'}" style="font-weight:400">${escW(x.problem)}</div></span><span class="small" style="text-align:right">${escW(wcc.planText(x, w.by))}</span></div>`;
  return `${pickHtml}
    ${others.length ? `<section class="card"><p class="label">${p ? 'Your other cards' : 'Your cards'}</p>${others.map(row).join('')}</section>` : ''}
    ${res.notes.length ? `<div class="muted small stack" style="gap:0.2rem">${res.notes.map((t) => `<span>${escW(t)}</span>`).join('')}</div>` : ''}`;
}
// Everyday spending for each account that pays a card: Lifehack's estimate, or her own.
function wcEverydayHtml(io) {
  const w = wcState(io), cards = io.cards(), ids = [...new Set(cards.map((c) => c.from).filter(Boolean))];
  if (!ids.length) return '';
  const accts = io.accounts(io.today()), list = ids.map((id) => accts[id]).filter((a) => a && !a.why);
  if (!list.length) return '';
  return `<section class="card stack"><p class="label" style="margin:0">Everyday spending</p>
    ${list.map((a) => w.edit === a.id ? `<div class="stack"><label class="stack"><span class="label">From ${escW(a.name)}, a week</span><input class="input" id="wcWeekly" inputmode="decimal" value="${escW(w.weeklyText)}" placeholder="For example 150" autocomplete="off"></label>
        ${w.msg ? `<p class="bad" role="alert" style="margin:0">${escW(w.msg)}</p>` : ''}
        <div class="row"><button class="btn" data-act="wcWeeklySave" data-id="${escW(a.id)}">Save</button>${a.typed ? `<button class="btn2" data-act="wcWeeklyClear" data-id="${escW(a.id)}">Use Lifehack’s</button>` : ''}<button class="btn2" data-act="wcWeeklyCancel">Cancel</button></div></div>`
      : `<div class="kv"><span>${escW(a.name)}<div class="muted small">${a.typed ? 'You typed this' : `From your last ${wcc.WC_EVERYDAY_DAYS} days: not bills, card payments or moves`}</div></span><span class="money">${escW(usd(a.weekly))} a week</span></div>
        ${io.canEdit() ? `<button class="btn2" data-act="wcWeeklyEdit" data-id="${escW(a.id)}">Change</button>` : ''}`).join('')}
    <p class="muted small" style="margin:0">Gas, groceries and other spending, taken off before the first payment.</p></section>`;
}

// ---------- the card form and the card page ----------
// The form's rewards box: Cash back, A store discount (one per card, Jen), and the day the
// statement closes. d: the form's draft (strings as typed).
export function wcFormHtml(d) {
  const f = (k, label, attrs) => `<label class="stack" style="flex:1"><span class="label">${label}</span><input class="input" data-kf="${k}" value="${escW(d[k] ?? '')}" autocomplete="off" ${attrs}></label>`;
  const days = [['', `Not sure (about ${wcc.WC_CLOSE_BEFORE} days before it’s due)`], ...Array.from({ length: 28 }, (_, i) => [String(i + 1), 'The ' + wcc.wcOrd(i + 1)]), ['-1', 'Last day of the month']];
  const cur = d.closeDay == null ? '' : String(d.closeDay);
  return `<section class="card stack"><p class="label">Rewards (optional)</p>
      ${f('cashBack', 'Cash back (%)', 'inputmode="decimal" placeholder="For example 1.5"')}
      <p class="label" style="margin:0.4rem 0 0">A store discount</p>
      <div class="row" style="flex-wrap:nowrap">${f('storeName', 'Store', 'placeholder="For example Kohl’s" maxlength="30"')}<div style="max-width:7rem">${f('storePct', 'Off (%)', 'inputmode="decimal" placeholder="15"')}</div></div>
      <p class="small muted" style="margin:0">Counted only when you buy at that store.</p></section>
    <section class="card stack"><p class="label">Statement closes each month on</p><select class="input" data-kf="closeDay" aria-label="Statement closes on">${days.map(([v, l]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${escW(l)}</option>`).join('')}</select>
      <p class="small muted" style="margin:0">It’s on your statement. Buying just after it closes gives you the most time to pay.</p></section>`;
}
export const wcDetailLines = (c) => wcc.rewardLines(c).map(([k, v]) => `<div class="kv"><span>${escW(k)}</span><span style="text-align:right">${escW(v)}</span></div>`).join('');

// ---------- taps and typing ----------
export const wcTapNames = ['wcOpen', 'wcStore', 'wcBy', 'wcStep', 'wcFold', 'wcWeeklyEdit', 'wcWeeklySave', 'wcWeeklyClear', 'wcWeeklyCancel'];
export const wcEditTaps = ['wcWeeklyEdit', 'wcWeeklySave', 'wcWeeklyClear'];
export async function wcAct(name, d, io) {
  const w = wcState(io);
  switch (name) {
    case 'wcOpen': w.open = null; w.edit = null; w.msg = ''; return io.go('whichCard');
    case 'wcStore': w.store = d.v || ''; break;
    case 'wcBy': w.by = d.v === 'amount' ? 'amount' : 'months'; break;
    case 'wcStep': {
      const n = Number(d.n) || 0;
      if (w.by === 'amount') w.monthly = Math.max(wcc.WC_STEP, Math.min(5000, w.monthly + n * wcc.WC_STEP));
      else w.months = Math.max(wcc.WC_MONTHS[0], Math.min(wcc.WC_MONTHS[1], w.months + n));
      break;
    }
    case 'wcFold': w.open = w.open === d.id ? null : d.id; break;
    case 'wcWeeklyEdit': { const a = io.accounts(io.today())[d.id]; w.edit = d.id; w.msg = ''; w.weeklyText = a ? String(a.weekly) : ''; break; }
    case 'wcWeeklyCancel': w.edit = null; w.msg = ''; break;
    case 'wcWeeklySave': {
      const v = wcc.cleanWeekly(w.weeklyText);
      if (Number.isNaN(v)) { w.msg = 'Type dollars a week, like 150, or leave it empty to use Lifehack’s.'; break; }
      await io.saveWeekly(d.id, v); w.edit = null; w.msg = '';
      io.toast(v == null ? 'Using Lifehack’s estimate.' : 'Saved.'); break;
    }
    case 'wcWeeklyClear': await io.saveWeekly(d.id, null); w.edit = null; w.msg = ''; io.toast('Using Lifehack’s estimate.'); break;
    default: return;
  }
  io.render();
}
// Typing on the page. True if it was one of its boxes. The amount redraws the answer only, so
// the keyboard stays up.
export function wcInput(e, io) {
  const w = io.st.wc;
  if (!w) return false;
  if (e.target.id === 'wcAmt') {
    w.amt = e.target.value.replace(/[^\d.,$]/g, '');
    const r = wcRun(io), says = document.getElementById('wcSays'), box = document.getElementById('wcResult');
    if (says) says.textContent = wcSaysText(r);
    if (box) box.innerHTML = wcResultHtml(io, r);
    return true;
  }
  if (e.target.id === 'wcWeekly') { w.weeklyText = e.target.value; return true; }
  return false;
}
