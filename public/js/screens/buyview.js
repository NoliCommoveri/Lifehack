// Big purchases screens (Phase 12, session C2, docs/CAR-AND-PURCHASES-PLAN.md), shared word for
// word by the app and the prototype so the two can't drift: the Big purchases page with its own
// search, one thing's page, the form (small first, More details for the rest), and the Today card
// when a warranty is ending.
//
// Everything here is plain: it draws from what it's given and changes only the state object and
// the records through `io`, which the app (screens/purchases.js) and the prototype (prototype/proto.js)
// each supply:
//   io.st                 the screen state (buyId, buyForm, buyQ, buyMsg, buyGone, buyGoneOpen)
//   io.purchases(), io.expenses()   records [{ id, data }]
//   io.envelopes()        her cash envelopes [{ id, name, amount }]
//   io.payWith()          names of her cards and accounts, for Paid with
//   io.save(id, data) → id     io.remove(id)
//   io.setExpense(id, expense | null) → a function that puts the old one back (the expense and its envelope line)
//   io.photo(kind) → { id, kind } | null ('camera' or 'pdf')    io.fileHtml(file, title)    io.dropFile(file)
//   io.copy(text)  io.go(screen)  io.render()  io.toast(text)  io.undo(text, fn, files)  io.confirm(text)
//   io.today()  io.canEdit()  io.changed() (her reminders changed: send the pushes)
// From a card charge (C3, core/keep.js):
//   io.bankTx()           her accounts and cards from her bank, on her phones (else []), not hidden:
//                         [{ id, label ("Discover ••4417"), kind, group, tx: [{ id, amount (money out < 0), desc, name, day, pending }] }]
//   io.held()             the charges already used: bills, checks, moves, ATM cash, second tithe, kept ones ('account|charge')
//   io.seen()             offers she answered, records [{ id, data: { tx } }]    io.saveSeen(tx) → id    io.removeSeen(id)
//   io.offerSince()       the day C3 first opened on her phone ('' until then)
//   io.services()         her car services    io.hasCar()    io.carShops() (names of shops she's used)
//   io.logService(charge, back)  Log service, filled in from a charge    io.openService(id)
// The prototype builds this file in (prototype/build.mjs), so names here must not clash with the
// other files it builds in.
import * as pc from '../core/purchases.js';
import { alsoKept, chargeAt, chargeText, chargesFor, couldBeBought, keptLine, keptNow, keptOf, keptText, offersOf, storeName } from '../core/keep.js';
import { looksLikeCar } from '../core/car.js';
import { mdy } from '../core/dates.js';
import { icon } from '../icons.js';

const escB = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const usdB = (v) => '$' + Number(v || 0).toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const chevB = () => `<span class="chev">${icon('chevron')}</span>`;
const msgB = (m) => (m ? `<p class="bad" role="alert">${escB(m)}</p>` : '');
const buyById = (io, id) => io.purchases().find((r) => r.id === id);
const lowB = (s) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const usd2B = (v) => '$' + Number(v || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const linkB = 'class="link" style="min-height:0;padding:0"';

// ---------- from a card charge (C3) ----------
// What Balances needs once per account it opens: what each charge was kept as, and what's used.
export function keepCx(io) {
  const accts = io.bankTx(), kept = keptOf(io.purchases(), io.services());
  return { accts, kept, now: keptNow(kept, accts), held: io.held(), car: io.hasCar(), shops: io.carShops() };
}
// Under a charge on Balances: what it was kept as (a tap opens it), or Keep as big purchase, with
// Car service beside it when it looks like car work. Nothing under one used for something else.
// t: the charge, as core/moves.js reads it.
export function chargeKeepHtml(io, cx, acct, t) {
  const key = acct + '|' + t.id, k = cx.now[key];
  if (k) return `<div class="small" style="font-weight:700"><button ${linkB} data-act="keptOpen" data-t="${k.kind}" data-id="${escB(k.id)}">${escB(keptText(k))}</button></div>`;
  if (!io.canEdit() || cx.held.has(key) || !couldBeBought(t)) return '';
  const car = cx.car && looksLikeCar(t.desc, cx.shops);
  return `<div class="small"><button ${linkB} data-act="buyFromTx" data-k="${escB(key)}" data-b="balances">Keep as big purchase</button>${car ? ` · <button ${linkB} data-act="svcFromTx" data-k="${escB(key)}" data-b="balances">Car service</button>` : ''}</div>`;
}
// Today: a charge of $300 or more, once (Jen, Nov 30). One at a time, oldest first.
const buyOffers = (io) => offersOf(io.bankTx(), { today: io.today(), since: io.offerSince(), held: io.held(), seen: io.seen().map((r) => r.data.tx) });
export function buyOfferHtml(io) {
  if (!io.canEdit()) return '';
  const x = buyOffers(io)[0];
  if (!x) return '';
  const car = io.hasCar() && looksLikeCar(x.desc, io.carShops());
  return `<section class="card note stack" style="margin-top:0">${icon('washer', 28)}<div><strong>${escB(usd2B(x.amount))} at ${escB(storeName(x.name, pc.storesUsed(io.purchases())))}</strong>
      <div class="small">On your ${escB(x.label)}, ${escB(mdy(x.day).slice(0, 5))}${x.pending ? ' · pending' : ''}</div></div>
    <p style="margin:0">${car ? 'Would you like to keep it?' : 'Would you like to keep it as a big purchase?'}</p>
    <div class="row" style="flex-wrap:wrap">${car ? `<button class="btn" data-act="buyFromTx" data-k="${escB(x.key)}" data-b="today">Big purchase</button><button class="btn2" data-act="svcFromTx" data-k="${escB(x.key)}" data-b="today">Car service</button>` : `<button class="btn" data-act="buyFromTx" data-k="${escB(x.key)}" data-b="today">Yes</button>`}</div>
    <div class="row"><button class="btn2" data-act="buyOfferNo" data-k="${escB(x.key)}">No thanks</button></div></section>`;
}

// ---------- More's tile line and Today ----------
export const buyTile = (io) => pc.buyTileText(io.purchases(), io.today());
// Today: a warranty ending in the next 30 days, once each, with one OK (at most 2).
export function buyTodayHtml(io) {
  return pc.endingSoon(io.purchases(), io.today()).slice(0, 2).map((x) => `<section class="card note stack" style="margin-top:0">
    <button class="plain" style="text-align:left;padding:0;min-height:0;background:none;border:0;color:inherit;font:inherit" data-act="buyOpen" data-id="${escB(x.id)}"><strong>${escB(pc.endingText(x))}</strong><div class="small" style="font-weight:400">Anything you’d like looked at before then?</div></button>
    ${io.canEdit() ? `<button class="btn" data-act="buyTold" data-id="${escB(x.id)}" data-e="${escB(x.ends)}">OK</button>` : ''}</section>`).join('');
}

// ---------- the Big purchases page ----------
const buyRow = (io, r) => `<button class="evrow" data-act="buyOpen" data-id="${escB(r.id)}"><span class="what">${escB(r.data.what)}<div class="muted small" style="font-weight:400">${escB(r.data.gone ? [r.data.goneHow || 'Gone', mdy(r.data.gone)].join(' ') : pc.rowText(r.data, io.today()) || 'No details yet')}</div></span>${chevB()}</button>`;
export function buyListHtml(io) {
  const s = io.st, all = io.purchases(), t = io.today(), q = (s.buyQ || '').trim();
  const ending = pc.endingSoon(all, t);
  const strip = ending.length ? `<section class="card note stack" style="margin-top:0">${ending.map((x) => `<button class="evrow" data-act="buyOpen" data-id="${escB(x.id)}"><span class="what">${escB(x.p.what)} ${escB(x.name)} ends ${x.days === 0 ? 'today' : x.days === 1 ? 'tomorrow' : `in ${x.days} days`}<div class="small" style="font-weight:400">${escB(mdy(x.ends))}</div></span>${chevB()}</button>`).join('')}</section>` : '';
  const add = io.canEdit() ? `<button class="btn main" data-act="buyNew">${icon('plus', 24)} Add a big purchase</button>` : '';
  if (!all.length) {
    return `<main class="screen"><section class="card stack"><p style="margin:0">Keep your fridge, washer, TV or mattress here: when and where you bought it, the price, the model and serial number, the warranty, the receipt and the manual.</p>
      <p class="muted small" style="margin:0">Only what it is is needed. Add the rest when you like.</p></section>${add}</main>`;
  }
  const search = `<label class="stack"><span class="label">Search</span><input class="input" type="search" data-buyq="1" value="${escB(s.buyQ || '')}" placeholder="Fridge, Lowe’s, a serial number" autocomplete="off"></label>`;
  let body;
  if (q) {
    const hits = pc.searchPurchases(all, q);
    body = `<section class="card">${hits.length ? hits.map((r) => buyRow(io, r)).join('') : `<p class="muted" style="margin:0">Nothing has “${escB(q)}” in it.</p>`}</section>`;
  } else {
    const groups = pc.byKind(all), gone = pc.goneOnes(all);
    body = groups.map((g) => `<section class="card"><p class="label">${escB(g.kind)}</p>${g.list.map((r) => buyRow(io, r)).join('')}</section>`).join('')
      + (gone.length ? `<section class="card"><button class="foldrow" data-act="buyGoneFold" aria-expanded="${!!s.buyGoneOpen}"><span><span class="label" style="display:block;margin:0">Gone</span><strong>${gone.length}</strong></span><span class="chev ${s.buyGoneOpen ? 'up' : ''}">${icon('chevron')}</span></button>${s.buyGoneOpen ? gone.map((r) => buyRow(io, r)).join('') : ''}</section>` : '');
  }
  return `<main class="screen">${strip}${add}${search}${body}</main>`;
}

// ---------- one thing's page ----------
export function buyItemHtml(io) {
  const s = io.st, r = buyById(io, s.buyId);
  if (!r) return buyListHtml(io);
  const p = r.data, t = io.today(), c = pc.coverage(p, t), mEnds = pc.makerEnds(p), edit = io.canEdit();
  const kv = (k, v, copy = false) => (v ? `<div class="kv"><span>${escB(k)}</span><span style="text-align:right">${escB(v)}${copy ? `<br><button class="link" style="min-height:0;padding:0" data-act="buyCopy" data-v="${escB(v)}">Copy</button>` : ''}</span></div>` : '');
  const env = p.env && io.envelopes().find((e) => e.id === p.env);
  const about = [kv('Kind', p.kind), kv('Brand', p.brand), kv('Model', p.model, true), kv('Serial number', p.serial, true)].join('');
  const buy = [kv('Bought on', pc.boughtText(p)), kv('From', p.from), kv('Price', p.price !== '' && p.price != null ? usdB(p.price) : ''), kv('Paid with', env ? env.name : p.paidWith)].join('');
  const warranty = p.warranty ? kv('Maker’s warranty', mEnds ? `Until ${mdy(mEnds)}` : `${p.warranty.months} months (add the day you bought it)`) : '';
  const plans = (p.plans || []).map((x) => `<div class="stack" style="gap:0.2rem;margin-top:0.4rem"><strong>${escB(x.company || 'Protection plan')}</strong>
    ${[kv('Plan number', x.number, true), kv('Ends', x.ends && mdy(x.ends)), kv('Cost', x.cost !== '' && x.cost != null ? usdB(x.cost) : '')].join('')}
    ${x.phone ? `<a class="btn2 linkbtn" href="tel:${escB(x.phone.replace(/[^\d+]/g, ''))}">${icon('phone', 22)}<span>Call ${escB(x.phone)}</span></a>` : ''}</div>`).join('');
  const what = Object.fromEntries(pc.BUY_PHOTO);
  const files = [...(p.photos || []).map((f) => `<div class="kv"><span>${escB(what[f.what] || 'Photo')}</span><span>${io.fileHtml(f, `${p.what}, ${lowB(what[f.what] || 'photo')}`)}</span></div>`),
    p.manual?.file ? `<div class="kv"><span>The manual</span><span>${io.fileHtml(p.manual.file, `${p.what}, the manual`)}</span></div>` : '',
    p.manual?.url ? `<div class="kv"><span>The manual</span><span><a class="link" href="${escB(p.manual.url)}" target="_blank" rel="noopener">Open it</a></span></div>` : ''].join('');
  const expense = io.expenses().find((x) => x.id === pc.buyExpenseId(r.id));
  const goneAsk = s.buyGone && s.buyGone.id === r.id ? s.buyGone : null;
  const also = p.tx ? alsoKept(keptOf(io.purchases(), io.services()), 'buy', r.id, p.tx) : '';
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escB(p.what)}</strong></p>
      ${[p.brand, p.model].filter(Boolean).length ? `<p class="muted" style="margin:0">${escB([p.brand, p.model].filter(Boolean).join(' '))}</p>` : ''}
      ${c ? `<p style="margin:0"><span class="pill ${c.ended ? 'due' : 'paid'}">${escB(pc.coverText(c))}</span></p>` : ''}
      ${p.gone ? `<p style="margin:0"><span class="pill due">${escB(p.goneHow || 'Gone')} ${escB(mdy(p.gone))}</span></p>` : ''}</section>
    ${about ? `<section class="card"><p class="label">About it</p>${about}</section>` : ''}
    ${buy || p.tx ? `<section class="card"><p class="label">Buying it</p>${buy}${p.tx ? `<p class="small" style="margin:0.6rem 0 0">${escB(keptLine(p.tx))}</p>${also ? `<p class="small" style="margin:0.2rem 0 0;color:var(--amber)">${escB(also)}</p>` : ''}${edit ? `<button ${linkB} data-act="buyUnlink">Unlink</button>` : ''}` : ''}${expense ? `<p class="muted small" style="margin:0.6rem 0 0">It’s in Money → Spending under Big purchases${expense.data.env ? ', and came out of the envelope' : ''}.</p>` : ''}</section>` : ''}
    ${warranty || plans ? `<section class="card"><p class="label">Warranty</p>${warranty}${plans}
      ${p.remind === false ? '' : '<p class="muted small" style="margin:0.6rem 0 0">You’ll be told a month before it ends.</p>'}</section>` : ''}
    ${files ? `<section class="card"><p class="label">Photos and the manual</p>${files}</section>` : ''}
    ${p.note ? `<section class="card"><p class="label">Note</p><p style="margin:0;white-space:pre-wrap">${escB(p.note)}</p></section>` : ''}
    ${goneAsk ? `<section class="card stack"><p class="label" style="margin:0">What happened to it?</p>
      <div class="chips">${pc.BUY_GONE.map((h) => `<button class="chip" data-act="buyGoneHow" data-v="${escB(h)}" aria-pressed="${goneAsk.how === h}">${escB(h)}</button>`).join('')}</div>
      <label class="stack"><span class="label">When?</span><input class="input" type="date" data-buygone="1" value="${escB(goneAsk.on)}" max="${escB(t)}"></label>
      <div class="row"><button class="btn" data-act="buyGoneSave">Save</button><button class="btn2" data-act="buyGoneCancel">Cancel</button></div></section>`
    : edit ? `<button class="btn main" data-act="buyChange">Change</button>
      ${p.gone ? '<button class="btn2" data-act="buyBack">I still have it</button>' : '<button class="btn2" data-act="buyGone">Gone: sold, broke or given away</button>'}
      <button class="btn2" data-act="buyRemove">Remove</button>` : ''}</main>`;
}

// ---------- adding or changing one ----------
export function newBuyForm(back) {
  return { ...pc.emptyPurchase(), id: null, noDay: false, wMode: '', wMonths: '', wEnds: '', manualUrl: '', origFiles: [], more: false, back, acct: '', tx: null, find: false };
}
export function buyFormFrom(r, back) {
  const p = r.data, w = p.warranty;
  return { ...pc.emptyPurchase(), ...p, price: p.price === '' || p.price == null ? '' : String(p.price),
    plans: (p.plans || []).map((x) => ({ ...x, cost: x.cost === '' || x.cost == null ? '' : String(x.cost) })), photos: [...(p.photos || [])],
    id: r.id, noDay: !p.bought && !!p.boughtYear, wMode: w?.ends ? 'ends' : w?.months ? 'months' : '', wMonths: w?.months ? String(w.months) : '', wEnds: w?.ends || '',
    manualUrl: p.manual?.url || '', origFiles: [...(p.photos || []).map((f) => f.id), ...(p.manual?.file ? [p.manual.file.id] : [])], more: true, back,
    acct: p.tx?.acct || '', tx: p.tx || null, find: false };
}
// Paid with (C3): one dropdown, as Log service's: her cards and accounts from her bank
// ("Discover ••4417", or her card names on a phone without her bank), her envelopes, Check and
// Don't remember. With a card or account from her bank, Find it in my card charges links the charge.
const buyPayAccts = (io) => io.bankTx().filter((a) => !a.group);
function buyPayHtml(io, f, envs) {
  const accts = buyPayAccts(io), a = accts.find((x) => x.id === f.acct);
  const names = accts.length ? [] : io.payWith().filter((n) => !envs.some((e) => e.name === n));
  const other = ['Check', 'Don’t remember'];
  const own = f.paidWith && !f.env && !a && !names.includes(f.paidWith) && !other.includes(f.paidWith) ? [f.paidWith] : [];
  const cur = f.env ? 'e:' + f.env : a ? 'a:' + a.id : f.paidWith ? 'n:' + f.paidWith : '';
  const opt = (v, label) => `<option value="${escB(v)}"${cur === v ? ' selected' : ''}>${escB(label)}</option>`;
  const cards = [...accts.map((x) => opt('a:' + x.id, x.label)), ...[...names, ...own].map((n) => opt('n:' + n, n))].join('');
  const sel = `<select class="input" data-buysel="pay" aria-label="Paid with">${opt('', 'Pick one')}${cards ? `<optgroup label="Card or bank">${cards}</optgroup>` : ''}${envs.length ? `<optgroup label="Cash envelope">${envs.map((e) => opt('e:' + e.id, e.name)).join('')}</optgroup>` : ''}<optgroup label="Other">${other.map((n) => opt('n:' + n, n)).join('')}</optgroup></select>`;
  let tx = '';
  if (f.tx) tx = `<p class="ok" style="margin:0">${escB(keptLine(f.tx))}</p><button ${linkB} data-act="buyTxOff">Unlink</button>`;
  else if (a && f.find) {
    const list = chargesFor(a, { on: f.noDay ? '' : f.bought, price: f.price, today: io.today(), held: io.held() });
    tx = list.length ? `<p class="label" style="margin:0">Which of these was it?</p>${list.map((c) => `<button class="btn2" style="text-align:left" data-act="buyTx" data-k="${escB(c.key)}">${escB(chargeText(c))}</button>`).join('')}<button class="btn2" data-act="buyTx" data-k="">None of these</button>`
      : `<p class="muted small" style="margin:0">Nothing on ${escB(a.label)} near that day and price.</p><button class="btn2" data-act="buyTx" data-k="">OK</button>`;
  } else if (a) tx = '<button class="btn2" data-act="buyFind">Find it in my card charges</button>';
  return `<label class="stack"><span class="label">Paid with</span>${sel}</label>${tx}`;
}
export function buyEditHtml(io) {
  const f = io.st.buyForm, t = io.today();
  if (!f) return buyListHtml(io);
  const box = (k, label, ph = '', extra = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-buyf="${k}" value="${escB(f[k] ?? '')}" placeholder="${escB(ph)}" autocomplete="off" ${extra}></label>`;
  const planBox = (i, k, label, ph = '', extra = '') => `<label class="stack"><span class="label">${label}</span><input class="input" data-buyplan="${i}" data-k="${k}" value="${escB(f.plans[i][k] ?? '')}" placeholder="${escB(ph)}" autocomplete="off" ${extra}></label>`;
  const envs = io.envelopes(), stores = pc.storesUsed(io.purchases());
  const env = f.env && envs.find((e) => e.id === f.env);
  const was = f.id ? io.expenses().find((x) => x.id === pc.buyExpenseId(f.id)) : null, back = env && was?.data.env === env.id ? was.data.amount : 0;
  const what = Object.fromEntries(pc.BUY_PHOTO);
  const day = f.noDay
    ? `<label class="stack"><span class="label">Bought in (the year, if you know it)</span><input class="input" data-buyf="boughtYear" inputmode="numeric" value="${escB(f.boughtYear)}" placeholder="For example 2019" autocomplete="off"></label>
       <button class="chip" data-act="buyNoDay" aria-pressed="true">I don’t remember the day</button>`
    : `<label class="stack"><span class="label">Bought on</span><input class="input" type="date" data-buyf="bought" value="${escB(f.bought)}" max="${escB(t)}"></label>
       <button class="chip" data-act="buyNoDay" aria-pressed="false">I don’t remember</button>`;
  return `<main class="screen">
    ${box('what', 'What is it?', 'For example Fridge')}
    <section class="card stack">${day}</section>
    ${box('serial', 'Serial number (optional)', 'On the label, often inside the door or on the back')}
    ${f.more ? `
    <section class="card stack"><p class="label" style="margin:0">Kind (optional)</p>
      <div class="chips">${pc.BUY_KINDS.map((k) => `<button class="chip" data-act="buyKind" data-v="${escB(k)}" aria-pressed="${f.kind === k}">${escB(k)}</button>`).join('')}</div></section>
    <div class="grid2">${box('brand', 'Brand', 'Whirlpool')}${box('model', 'Model', 'WRF555SDFZ')}</div>
    <section class="card stack"><p class="label" style="margin:0">Buying it (optional)</p>
      ${box('from', 'From', 'For example Lowe’s', 'list="buyStores"')}<datalist id="buyStores">${stores.map((x) => `<option value="${escB(x)}"></option>`).join('')}</datalist>
      ${box('price', 'Price', 'For example 849.99', 'inputmode="decimal"')}
      ${buyPayHtml(io, f, envs)}
      ${env ? `<p class="muted small" style="margin:0">If you bought it in the last 60 days, it comes out of ${escB(env.name)}: ${escB(usdB(env.amount + back))} now.</p>` : ''}
      <span class="muted small">Bought in the last 60 days, the price shows in Money → Spending under Big purchases. Older things are just kept here.</span></section>
    <section class="card stack"><p class="label" style="margin:0">Maker’s warranty</p>
      <div class="chips">${pc.BUY_YEARS.map((m) => `<button class="chip" data-act="buyWarranty" data-m="${m}" aria-pressed="${f.wMode === 'months' && Number(f.wMonths) === m}">${m / 12} year${m === 12 ? '' : 's'}</button>`).join('')}<button class="chip" data-act="buyWarranty" data-m="ends" aria-pressed="${f.wMode === 'ends'}">Until a day</button><button class="chip" data-act="buyWarranty" data-m="" aria-pressed="${!f.wMode}">None</button></div>
      ${f.wMode === 'ends' ? `<label class="stack"><span class="label">It ends on</span><input class="input" type="date" data-buyf="wEnds" value="${escB(f.wEnds)}"></label>` : ''}
      ${f.wMode === 'months' && !f.bought ? '<span class="muted small">Add the day you bought it, so the end can be worked out.</span>' : ''}</section>
    ${f.plans.map((x, i) => `<section class="card stack"><p class="label" style="margin:0">Extended warranty or protection plan</p>
      ${planBox(i, 'company', 'Company', 'For example Asurion')}${planBox(i, 'number', 'Plan number')}
      ${planBox(i, 'phone', 'Phone', '(800) 555-0100', 'type="tel" inputmode="tel"')}
      <label class="stack"><span class="label">It ends on</span><input class="input" type="date" data-buyplan="${i}" data-k="ends" value="${escB(x.ends)}"></label>
      ${planBox(i, 'cost', 'What it cost (optional)', 'For example 129', 'inputmode="decimal"')}
      <button class="link" data-act="buyPlanOff" data-i="${i}">Take this plan off</button></section>`).join('')}
    <button class="btn2" data-act="buyPlanAdd">+ Extended warranty or protection plan</button>
    <section class="card stack"><p class="label" style="margin:0">Photos (optional)</p>
      ${f.photos.map((x, i) => `<div class="kv"><span>${escB(what[x.what] || 'Photo')}</span><span>${io.fileHtml(x, what[x.what] || 'Photo')} <button class="link" data-act="buyPhotoOff" data-i="${i}">Take it off</button></span></div>`).join('')}
      <div class="chips">${pc.BUY_PHOTO.map(([k, l]) => `<button class="chip" data-act="buyPhoto" data-w="${k}">${icon('camera', 20)} ${escB(l)}</button>`).join('')}</div></section>
    <section class="card stack"><p class="label" style="margin:0">The manual (optional)</p>
      ${f.manual?.file ? `<div class="row">${io.fileHtml(f.manual.file, 'The manual')}<button class="link" data-act="buyManualOff">Take it off</button></div>`
        : `<input class="input" data-buyf="manualUrl" value="${escB(f.manualUrl)}" placeholder="A link, like https://…" aria-label="A link to the manual" autocomplete="off">
      <button class="btn2" data-act="buyManualPdf">Keep the PDF instead</button>`}</section>
    <label class="stack"><span class="label">Note (optional)</span><input class="input" data-buyf="note" value="${escB(f.note)}" placeholder="For example Installed by Tim" autocomplete="off"></label>
    <button class="chip" data-act="buyRemind" aria-pressed="${f.remind !== false}">Tell me a month before a warranty ends</button>`
    : '<button class="btn2" data-act="buyMore">More details: price, store, warranty, photos, manual</button>'}
    ${msgB(io.st.buyMsg)}
    <button class="btn main" data-act="buySave">Save</button>
    ${f.id ? '' : '<button class="btn2" data-act="buySaveMore">Save and add another</button>'}
    <button class="btn2" data-act="buyCancel">Cancel</button></main>`;
}

// ---------- typing ----------
// Typed text is kept as she types. True if it was one of these boxes.
export function buyInput(e, io) {
  const tg = e.target, ds = tg.dataset, s = io.st;
  if (ds.buyq) {
    s.buyQ = tg.value; io.render();
    const el = typeof document !== 'undefined' && document.querySelector('[data-buyq]');
    if (el) { el.focus(); el.setSelectionRange?.(el.value.length, el.value.length); }
    return true;
  }
  if (ds.buygone && s.buyGone) { s.buyGone.on = tg.value; return true; }
  if (!s.buyForm) return false;
  if (ds.buyf) { s.buyForm[ds.buyf] = tg.value; return true; }
  if (ds.buysel === 'pay') {
    const f = s.buyForm, v = tg.value, acct = v.startsWith('a:') ? v.slice(2) : '';
    f.env = v.startsWith('e:') ? v.slice(2) : '';
    f.paidWith = acct ? buyPayAccts(io).find((x) => x.id === acct)?.label || '' : v.startsWith('n:') ? v.slice(2) : '';
    if (acct !== f.acct) { f.tx = null; f.find = false; }
    f.acct = acct; io.render(); return true;
  }
  if (ds.buyplan != null && ds.k) { const x = s.buyForm.plans[Number(ds.buyplan)]; if (x) x[ds.k] = tg.value; return true; }
  return false;
}

// ---------- taps ----------
export const buyTapNames = ['buyNew', 'buyAdd', 'buyOpen', 'buyGoneFold', 'buyCopy', 'buyChange', 'buyGone', 'buyGoneHow', 'buyGoneSave', 'buyGoneCancel', 'buyBack', 'buyRemove', 'buyTold',
  'buyNoDay', 'buyMore', 'buyKind', 'buyWarranty', 'buyFromTx', 'svcFromTx', 'buyOfferNo', 'keptOpen', 'buyFind', 'buyTx', 'buyTxOff', 'buyUnlink', 'buyPlanAdd', 'buyPlanOff', 'buyPhoto', 'buyPhotoOff', 'buyManualPdf', 'buyManualOff', 'buyRemind', 'buySave', 'buySaveMore', 'buyCancel'];
// The taps that change her information (a helper's phone that's only looking can't).
export const buyEditTaps = ['buyNew', 'buyAdd', 'buyChange', 'buyGone', 'buyGoneSave', 'buyBack', 'buyRemove', 'buyTold', 'buyPhoto', 'buyManualPdf', 'buySave', 'buySaveMore', 'buyFromTx', 'svcFromTx', 'buyOfferNo', 'buyUnlink'];

// A form's new files (not the ones it was opened with) are dropped when she cancels.
const newFiles = (f) => [...f.photos, ...(f.manual?.file ? [f.manual.file] : [])].filter((x) => !f.origFiles.includes(x.id));
function fromForm(f) {
  const warranty = f.wMode === 'ends' ? (f.wEnds ? { ends: f.wEnds } : null) : f.wMode === 'months' && Number(f.wMonths) ? { months: Number(f.wMonths) } : null;
  const manual = f.manual?.file ? { file: f.manual.file } : f.manualUrl.trim() ? { url: f.manualUrl.trim() } : null;
  return { ...f, bought: f.noDay ? '' : f.bought, boughtYear: f.noDay ? f.boughtYear : '', warranty, manual };
}

// One tap. d: the button's data-* values. Returns true when it was one of these.
export async function buyAct(act, d, io) {
  const s = io.st, msg = (m) => { s.buyMsg = m; io.render(); return true; };
  const rec = () => buyById(io, s.buyId);
  switch (act) {
    case 'buyNew': s.buyForm = newBuyForm('buy'); s.buyMsg = ''; io.go('buyEdit'); return true;
    case 'buyAdd': s.buyForm = newBuyForm('add'); s.buyMsg = ''; io.go('buyEdit'); return true; // Add → Big purchase
    case 'buyOpen': s.buyId = d.id; s.buyGone = null; io.go('buyItem'); return true;
    case 'buyGoneFold': s.buyGoneOpen = !s.buyGoneOpen; io.render(); return true;
    case 'buyCopy': io.copy(d.v); return true;
    case 'buyChange': { const r = rec(); if (!r) return true; s.buyForm = buyFormFrom(r, 'buyItem'); io.started?.(s.buyForm); s.buyMsg = ''; io.go('buyEdit'); return true; }
    case 'buyTold': {
      const r = buyById(io, d.id); if (!r) return true;
      const before = r.data;
      await io.save(r.id, { ...before, told: [...new Set([...(before.told || []), d.e])] });
      io.changed(); io.render();
      io.undo('OK. It won’t ask again.', async () => { await io.save(r.id, before); io.changed(); io.render(); });
      return true;
    }

    // ---- Gone, I still have it, Remove ----
    case 'buyGone': s.buyGone = { id: s.buyId, how: '', on: io.today() }; io.render(); return true;
    case 'buyGoneHow': if (s.buyGone) s.buyGone.how = s.buyGone.how === d.v ? '' : d.v; io.render(); return true;
    case 'buyGoneCancel': s.buyGone = null; io.render(); return true;
    case 'buyGoneSave': {
      const r = rec(), g = s.buyGone; if (!r || !g) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(g.on || '') || g.on > io.today()) return io.toast('Pick the day: today or a day before.'), true;
      const before = r.data;
      await io.save(r.id, { ...before, gone: g.on, goneHow: g.how });
      s.buyGone = null; io.changed(); io.go('buy');
      io.undo(`${before.what} is under Gone. It won’t remind you about its warranty.`, async () => { await io.save(r.id, before); io.changed(); io.render(); });
      return true;
    }
    case 'buyBack': {
      const r = rec(); if (!r) return true;
      const before = r.data;
      await io.save(r.id, { ...before, gone: '', goneHow: '' });
      io.changed(); io.render();
      io.undo(`${before.what} is back with your things.`, async () => { await io.save(r.id, before); io.changed(); io.render(); });
      return true;
    }
    case 'buyRemove': {
      const r = rec(); if (!r) return true;
      if (!io.confirm(`Remove ${r.data.what}${r.data.photos?.length ? ' and its photos' : ''}? Gone keeps it instead.`)) return true;
      const putBack = await io.setExpense(r.id, null);
      await io.remove(r.id);
      s.buyId = null; io.changed(); io.go('buy');
      io.undo(`Removed ${r.data.what}.`, async () => { await io.save(r.id, r.data); await putBack(); s.buyId = r.id; io.changed(); io.render(); },
        [...(r.data.photos || []), ...(r.data.manual?.file ? [r.data.manual.file] : [])]);
      return true;
    }

    // ---- the form ----
    case 'buyNoDay': { const f = s.buyForm; f.noDay = !f.noDay; if (f.noDay) { f.boughtYear = f.boughtYear || (f.bought ? f.bought.slice(0, 4) : ''); } io.render(); return true; }
    case 'buyMore': s.buyForm.more = true; io.render(); return true;
    case 'buyKind': s.buyForm.kind = s.buyForm.kind === d.v ? '' : d.v; io.render(); return true;

    // ---- from a card charge (C3) ----
    case 'buyFromTx': case 'svcFromTx': {
      const c = chargeAt(io.bankTx(), d.k);
      if (!c) return io.toast('That charge isn’t in your bank list any more.'), true;
      if (act === 'svcFromTx') { io.logService(c, d.b || 'balances'); return true; }
      s.buyForm = { ...newBuyForm(d.b || 'balances'), more: true, bought: c.day > io.today() ? io.today() : c.day, from: storeName(c.name, pc.storesUsed(io.purchases())),
        price: c.amount.toFixed(2), paidWith: c.label, acct: c.acct, tx: c.copy };
      s.buyMsg = ''; io.go('buyEdit'); return true;
    }
    case 'buyOfferNo': {
      const c = buyOffers(io).find((x) => x.key === d.k); if (!c) return true;
      const id = await io.saveSeen(c.copy);
      io.render();
      io.undo('OK. It won’t ask about that charge again.', async () => { await io.removeSeen(id); io.render(); });
      return true;
    }
    case 'keptOpen': if (d.t === 'svc') io.openService(d.id); else { s.buyId = d.id; s.buyGone = null; io.go('buyItem'); } return true;
    case 'buyFind': s.buyForm.find = true; io.render(); return true;
    case 'buyTx': {
      const f = s.buyForm, c = d.k ? chargeAt(io.bankTx(), d.k) : null;
      f.find = false;
      if (c) {
        f.tx = c.copy;
        if (!String(f.price).trim()) f.price = c.amount.toFixed(2);
        if (!String(f.from).trim()) f.from = storeName(c.name, pc.storesUsed(io.purchases()));
        if (!f.bought && !f.noDay) f.bought = c.day > io.today() ? io.today() : c.day;
      }
      io.render(); return true;
    }
    case 'buyTxOff': s.buyForm.tx = null; io.render(); return true;
    case 'buyUnlink': {
      const r = rec(); if (!r?.data.tx) return true;
      if (!io.confirm('Unlink this charge? It stays in your bank list. Nothing else changes.')) return true;
      const before = r.data, { tx, ...rest } = before;
      await io.save(r.id, rest);
      io.render();
      io.undo('Unlinked. The charge is free for something else.', async () => { await io.save(r.id, before); io.render(); });
      return true;
    }
    case 'buyWarranty': {
      const f = s.buyForm;
      if (d.m === 'ends') f.wMode = 'ends'; else if (d.m) { f.wMode = 'months'; f.wMonths = d.m; } else f.wMode = '';
      io.render(); return true;
    }
    case 'buyPlanAdd': s.buyForm.more = true; s.buyForm.plans.push({ id: pc.newPlanId(), company: '', number: '', phone: '', ends: '', cost: '' }); io.render(); return true;
    case 'buyPlanOff': s.buyForm.plans.splice(Number(d.i), 1); io.render(); return true;
    case 'buyPhoto': { const x = await io.photo('camera'); if (x) { s.buyForm.photos.push({ id: x.id, kind: x.kind, what: d.w || 'item' }); io.render(); } return true; }
    case 'buyPhotoOff': {
      const f = s.buyForm, [x] = f.photos.splice(Number(d.i), 1);
      if (x && !f.origFiles.includes(x.id)) io.dropFile(x);
      io.render(); return true;
    }
    case 'buyManualPdf': { const x = await io.photo('pdf'); if (x) { s.buyForm.manual = { file: { id: x.id, kind: x.kind } }; s.buyForm.manualUrl = ''; io.render(); } return true; }
    case 'buyManualOff': { const f = s.buyForm; if (f.manual?.file && !f.origFiles.includes(f.manual.file.id)) io.dropFile(f.manual.file); f.manual = null; io.render(); return true; }
    case 'buyRemind': s.buyForm.remind = s.buyForm.remind === false; io.render(); return true;
    case 'buyCancel': {
      const f = s.buyForm, back = f?.back || 'buy';
      if (f) for (const x of newFiles(f)) io.dropFile(x);
      s.buyForm = null; s.buyMsg = ''; io.go(back); return true;
    }
    case 'buySave': case 'buySaveMore': {
      const f = s.buyForm, t = io.today(), { purchase, error } = pc.cleanPurchase(fromForm(f), t);
      if (error) return msg(error);
      const was = f.id ? buyById(io, f.id) : null;
      if (was) { purchase.gone = was.data.gone; purchase.goneHow = was.data.goneHow; purchase.told = was.data.told || []; }
      const id = await io.save(f.id, purchase, f);
      const had = !!io.expenses().find((x) => x.id === pc.buyExpenseId(id));
      const putBack = await io.setExpense(id, pc.purchaseExpense(id, purchase, t, had));
      // Photos or a manual taken off: kept until the Undo is gone, then removed.
      const kept = new Set([...purchase.photos.map((x) => x.id), ...(purchase.manual?.file ? [purchase.manual.file.id] : [])]);
      const dropped = was ? [...(was.data.photos || []), ...(was.data.manual?.file ? [was.data.manual.file] : [])].filter((x) => !kept.has(x.id)) : [];
      s.buyMsg = ''; s.buyId = id; io.changed();
      const spent = io.expenses().find((x) => x.id === pc.buyExpenseId(id));
      const env = spent?.data.env && io.envelopes().find((e) => e.id === spent.data.env);
      const undoNew = async () => { await io.remove(id); await putBack(); for (const x of [...purchase.photos, ...(purchase.manual?.file ? [purchase.manual.file] : [])]) io.dropFile(x); io.changed(); io.render(); };
      if (act === 'buySaveMore') {
        s.buyForm = { ...newBuyForm(f.back), more: f.more };
        io.render();
        io.undo(`Saved ${purchase.what}. Add the next one.`, undoNew);
        return true;
      }
      s.buyForm = null;
      io.go('buyItem');
      if (was) io.undo(`Saved ${purchase.what}.`, async () => { await io.save(id, was.data); await putBack(); io.changed(); io.render(); }, dropped);
      else io.undo(`Added ${purchase.what}${spent ? `. ${usdB(spent.data.amount)} is in your spending${env ? `, from ${env.name}` : ''}` : ''}.`, undoNew);
      return true;
    }
    default: return false;
  }
}
