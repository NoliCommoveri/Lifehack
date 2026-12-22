// The Feast budget and a category's budget (version 0.70.0, Jen, Dec 22, the same as Feast Planner's),
// and which holy day an Offering is for. The app (tithes.js, feastview.js) and the prototype
// (proto.js) both draw from here, so they always match; names here must not clash with theirs.
//
// bio, what they give it:
//   bio.st               st.tcat: the category being changed, { id, name, by: 'pct' | 'amt', v }
//                        (v is a number, kept exact); st.budNone: No budget is open
//   bio.plan() → the year's plan      bio.setPlan(plan)   keeps it (saving can wait for bio.save())
//   bio.save()           saves what setPlan kept      bio.expenses()   as Tithes counts them
//   bio.canEdit()
import * as titheB from '../core/tithes.js';
import { usd } from '../core/money.js';
import { icon } from '../icons.js';

const escBud = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const numB = (s) => { const v = Number(String(s ?? '').replace(/[$,%\s]/g, '')); return v > 0 ? Math.min(v, 999999) : 0; };
const tenthB = (v) => Math.round(v * 10) / 10;
const dollarBox = (v) => (v ? usd(v).slice(1) : ''); // 2,000 or 2,000.50
const pctBox = (v) => (v ? String(tenthB(v)) : '');
const fillB = (v, max) => `${max ? Math.min(100, (v / max) * 100).toFixed(1) : 0}%`;
const RED = 'color:var(--danger)';

// ---------- the slider with its boxes ----------
const sliderB = (v, max, step, key, label, off) => `<input type="range" class="range" min="0" max="${max}" step="${step}" value="${Math.min(v, max)}" style="--p:${fillB(v, max)}" data-bud="${key}" aria-label="${label}"${off ? ' disabled' : ''}>`;
const endsB = (a, b) => `<div class="rangeends"><span>${a}</span><span>${b}</span></div>`;
const boxB = (label, key, value, sign, off) => `<label class="stack"><span class="label">${label}</span><span class="affix${sign === '%' ? ' end' : ''}"><b>${sign}</b><input class="input" inputmode="decimal" maxlength="10" data-budbox="${key}" value="${value}" placeholder="0" autocomplete="off"${off ? ' disabled' : ''}></span></label>`;

// ---------- the Feast budget page ----------
export function budgetListHtml(bio) {
  const plan = bio.plan(), b = titheB.feastBudget(plan.feast, bio.expenses(), plan.year), total = b.planned;
  const spentOf = (c) => `<span class="money" style="text-align:right">${escBud(usd(c.spent))}<br>${c.over ? `<span class="small" style="${RED}">Over by ${escBud(usd(c.over))}</span>` : `<span class="muted small" style="font-weight:400">of ${escBud(usd(c.planned))}</span>`}</span>`;
  const row = (c, sub, end) => `<button class="evrow" data-act="tCatOpen" data-c="${escBud(c.id)}"><span class="what">${escBud(c.name)}<div class="muted small" style="font-weight:400">${sub}</div></span>${end}<span class="chev">${icon('chevron')}</span></button>`;
  const share = (c) => (total ? titheB.pctText(titheB.pctOf(total, c.planned)) : 'Dollar amount');
  return `${b.short ? `<p class="small" style="margin:0;font-weight:700;${RED}">Your categories are ${escBud(usd(b.short))} over your Feast budget.</p>` : ''}
    <section class="card"><p class="label">Categories</p>${b.cats.map((c) => row(c, share(c), spentOf(c))).join('')}
      <div class="evrow"><span class="what">${titheB.UNCAT_NAME}<div class="muted small" style="font-weight:400">${share(b.uncat)}</div></span>${spentOf(b.uncat)}</div></section>
    ${b.none.length ? `<section class="card"><button class="foldrow" data-act="tNoBudget" aria-expanded="${!!bio.st.budNone}"><span><strong>No budget</strong> <span class="muted">${b.none.length}</span></span><span class="chev">${icon('chevron')}</span></button>
      ${bio.st.budNone ? b.none.map((c) => row(c, 'No budget', `<span class="money">${escBud(usd(c.spent))}</span>`)).join('') : ''}</section>` : ''}`;
}
export function budgetHtml(bio) {
  const plan = bio.plan(), total = plan.feast.total, off = !bio.canEdit();
  return `<main class="screen">
    <section class="card stack">${sliderB(total, titheB.FEAST_MAX, 50, 'total', 'Feast budget', off)}${endsB('$0', `${usd(titheB.FEAST_MAX)}+`)}
      ${boxB('Feast budget', 'total', dollarBox(total), '$', off)}</section>
    <div id="budList" class="stack">${budgetListHtml(bio)}</div>
    ${plan.feast.cats.length < titheB.MAX_CATS && !off ? '<button class="btn2" data-act="tCatOpen" data-c="">+ Add a category</button>' : ''}
    <p class="muted small">A percentage changes with your Feast budget; a dollar amount stays the same. ${titheB.UNCAT_NAME} is what isn’t in a category, and spending in a category with no budget. The Feast includes the Last Great Day.</p>
    <button class="btn2" data-act="feastOpen" data-y="${plan.year}">${icon('sunset', 20)} Feast trip</button></main>`;
}

// ---------- one category ----------
// The category on the screen, both ways: { pct, amt }.
const bothB = (x, total) => (x.by === 'pct' ? { pct: x.v, amt: Math.round(total * x.v) / 100 } : { pct: total ? (x.v / total) * 100 : 0, amt: x.v });
const catMaxB = (x, total) => (x.by === 'pct' ? 100 : Math.max(total, 100));
const catEndsB = (x, total) => (x.by === 'pct' ? ['0%', '100%'] : ['$0', usd(catMaxB(x, total))]);
function catLeftB(bio) {
  const x = bio.st.tcat, f = bio.plan().feast, left = Math.round((titheB.unassigned(f, x.id || '') - bothB(x, f.total).amt) * 100) / 100;
  return left < 0 ? { text: `${usd(-left)} over your Feast budget`, over: true } : { text: `${titheB.UNCAT_NAME}: ${usd(left)}`, over: false };
}
export const budgetCatTitle = (bio) => (bio.st.tcat?.id ? 'Change category' : 'Add a category');
export function budgetCatHtml(bio, msg = '') {
  const x = bio.st.tcat, plan = bio.plan(), total = plan.feast.total, v = bothB(x, total), left = catLeftB(bio), [a, b] = catEndsB(x, total);
  const by = (k, label) => `<button class="chip" data-act="tCatBy" data-v="${k}" aria-pressed="${x.by === k}">${label}</button>`;
  return `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-tcf="name" value="${escBud(x.name)}" placeholder="For example Souvenirs" autocomplete="off" maxlength="30"></label>
    <section class="card stack"><p class="label" style="margin:0">Budget by</p>
      <div class="row seg" role="group" aria-label="Budget by">${by('pct', 'Percentage')}${by('amt', 'Dollar amount')}</div>
      ${sliderB(v[x.by], catMaxB(x, total), x.by === 'pct' ? 1 : 5, 'cat', 'Category budget')}${endsB(a, b)}
      <div class="twoboxes">${boxB('Percent', 'pct', pctBox(v.pct), '%')}${boxB('Amount', 'amt', dollarBox(v.amt), '$')}</div>
      <p id="budLeft" style="margin:0;font-weight:700;${left.over ? RED : 'color:var(--muted)'}">${escBud(left.text)}</p></section>
    ${msg ? `<p class="bad" role="alert">${escBud(msg)}</p>` : ''}
    <button class="btn main" data-act="tCatSave">Save</button>
    ${x.id && titheB.canRemove(plan, x.id) ? '<button class="btn2" data-act="tCatRemove">Remove this category</button>' : ''}
    <button class="btn2" data-act="go" data-to="feastPlan">Cancel</button></main>`;
}
export function budgetCatOpen(bio, id) {
  const c = bio.plan().feast.cats.find((y) => y.id === id);
  bio.st.tcat = { id: c?.id || null, name: c?.name || '', by: c?.by || 'pct', v: c ? (c.by === 'pct' ? c.percent : c.amount) : 0 };
}
// Percentage or Dollar amount: the same dollars, set the other way.
export function budgetCatBy(bio, by) {
  const x = bio.st.tcat; if (x.by === by) return;
  x.v = bothB(x, bio.plan().feast.total)[by]; x.by = by;
}
// Save: { plan } or { error }.
export function budgetCatSave(bio) {
  const x = bio.st.tcat, r = x.id ? titheB.renameCat(bio.plan(), x.id, x.name) : titheB.addCat(bio.plan(), x.name);
  return r.error ? r : titheB.setCat(r.plan, x.id || r.id, x.by, x.v);
}

// ---------- moving a slider or typing in a box ----------
// Everything else on the page follows; the page isn't redrawn and what she's typing is left alone.
// True when it was one of these.
export function budgetInput(e, bio) {
  const t = e.target, slid = t.dataset?.bud, box = t.dataset?.budbox;
  if (!slid && !box) return false;
  const doc = globalThis.document, find = (q) => doc?.querySelector?.(q), v = numB(t.value);
  const range = (el, n) => { if (!el) return; if (el !== t) el.value = Math.min(n, Number(el.max)); el.style.setProperty('--p', fillB(n, Number(el.max))); };
  if (slid === 'total' || box === 'total') {
    if (!bio.canEdit()) return true;
    bio.setPlan(titheB.setTotal(bio.plan(), v).plan);
    range(find('[data-bud="total"]'), v);
    const other = slid && find('[data-budbox="total"]'); if (other) other.value = dollarBox(v);
    const list = doc?.getElementById?.('budList'); if (list) list.innerHTML = budgetListHtml(bio);
    return true;
  }
  const x = bio.st.tcat, total = bio.plan().feast.total;
  if (!x) return true;
  if (box && box !== x.by) x.by = box; // typing in the other box switches Budget by to match
  x.v = v;
  const both = bothB(x, total), sl = find('[data-bud="cat"]');
  if (sl && box) {
    sl.max = catMaxB(x, total); sl.step = x.by === 'pct' ? 1 : 5;
    const ends = sl.nextElementSibling?.children; if (ends) catEndsB(x, total).forEach((w, i) => { ends[i].textContent = w; });
    doc.querySelectorAll('[data-act="tCatBy"]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.v === x.by)));
  }
  range(sl, both[x.by]);
  for (const [k, w] of [['pct', pctBox(both.pct)], ['amt', dollarBox(both.amt)]]) { const el = k !== box && find(`[data-budbox="${k}"]`); if (el) el.value = w; }
  const left = catLeftB(bio), el = doc?.getElementById?.('budLeft');
  if (el) { el.textContent = left.text; el.style.color = left.over ? 'var(--danger)' : 'var(--muted)'; }
  return true;
}

// ---------- on the forms that log an expense ----------
// Her categories, then Uncategorized: [{ id, name }]
export const budgetCats = (plan) => [...plan.feast.cats.map((c) => ({ id: c.id, name: c.name })), { id: titheB.UNCAT, name: titheB.UNCAT_NAME }];
// Offering picked: which holy day it's for ('' for any other category).
export const offeringHtml = (cats, catId, hd, act) => (titheB.isOffering(catId, cats) ? `<div><span class="label">Offering for</span><div class="chips">${titheB.OFFERING_DAYS.map(([v, w]) => `<button class="chip" data-act="${act}" data-v="${v}" aria-pressed="${hd === v}">${w}</button>`).join('')}</div></div>` : '');
// "Offering · First holy day", "Food", or Uncategorized for one that's gone.
export const expenseCat = (cats, e) => titheB.withDay(cats.find((c) => c.id === e.catId)?.name || titheB.UNCAT_NAME, e.hd);
// Before and after an expense that's more than her second tithe (Jen, Dec 22): the extra is her own money.
export const ownPartText = (over) => `${usd(over)} of this will be from your own money.`;
export const ownSavedText = (over) => `Expense saved. ${usd(over)} from your own money.`;
