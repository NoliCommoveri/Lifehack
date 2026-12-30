// Holy Days and the Feast trip (Phase 13, session H1, docs/HOLY-DAYS-PLAN.md), shared word for word
// by the app and the prototype so the two can't drift: the Holy Days page, the Feast trip page and
// its tiles (Where you're staying, Places to eat, Things to do, Friends going), their forms, and
// Past Feasts. Jen's rules: nothing is required (every card is an offer), every "went" day can be
// an earlier one, everything can be changed or removed, and Feast money stays in Tithes.
//
// Everything here draws from what it's given and changes only the state object and the records
// through `io`, which the app (screens/feast.js) and the prototype (prototype/proto.js) supply:
//   io.st                 the screen state (feastYear, fStay, fPlace, fFriend, fSite, feastKind, fWent, fShowWent, fFilter, fFind, fWhoFor, fShared, fBack, fGift, fMsg)
//   io.trips(), io.stays(), io.places(), io.friends()   records [{ id, data }]
//   io.people()           everyone in People [{ id, name }] (People P2)     io.contactName(id) → a person's (or contact's) name
//   io.save(table, id, data) → id     io.remove(table, id)     io.addPerson(name) → id (a new person in People, not a contact)
//   io.go(screen)  io.render()  io.toast(text)  io.undo(text, fn)  io.today()  io.canEdit()
//   io.openDay(iso)       the calendar on that day     Feast money (its own page since 0.59.0): see the end of this file
// Families (F1):
//   io.families()  [{ id, data: { name, members: [personId] } }]     io.peopleAll()  people [{ id, data }] with data.name
//   io.birthdays()  [{ data: { date, personId, contactId } }]
// Shared costs (H2): io.st also has fGiftPay (Paid them back).
//   io.shared(), io.backs(), io.gifts()   records [{ id, data }]
//   io.titheReady()       Tithes is started      io.feastCats(year) → [{ id, name }]   the Feast budget's categories, then Uncategorized
//   io.titheCash()        her second tithe envelopes [{ id, name }]
//   io.addTitheExpense({ date, holyDayId, catId, hd, amount, note, env }) → { id } | { error }   through Tithes' own code
//   io.titheExpense(id) → { amount, catName } | null     io.removeTitheExpense(id) → an undo function, or null
//   io.cashIn(envId, { date, amount, note }, id)   a put-in line      io.cashDrop(id) → an undo function, or null
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
import * as fc from '../core/feast.js';
import * as ysF from '../core/services.js';
import * as famv from '../core/families.js';
import * as sdF from '../core/study.js';
import { FL_FACES, FL_SYMPTOMS, flClean, flDaySymptoms } from '../core/feel.js';
import { newForm } from './studyview.js';
import { feastBudget, isOffering, offeringDay, offeringId, withDay } from '../core/tithes.js';
import { expenseCat, offeringHtml, ownPartText, ownSavedText } from './budgetview.js';
import { formatTime, mdy, shortDate } from '../core/dates.js';
import { icon } from '../icons.js';

export const escF = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const usdF = (v) => '$' + Number(v || 0).toFixed(2).replace(/\.00$/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',');
export const chevF = () => `<span class="chev">${icon('chevron')}</span>`;
export const msgF = (m) => (m ? `<p class="bad" role="alert">${escF(m)}</p>` : '');
const day9 = (iso) => shortDate(iso).slice(0, 9);
export const fieldF = (label, key, value, extra = '') => `<label class="stack"><span class="label">${escF(label)}</span><input class="input" data-ff="${key}" value="${escF(value ?? '')}" autocomplete="off"${extra}></label>`;
const noteF = (value) => `<label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-ff="note" rows="3">${escF(value || '')}</textarea></label>`;
const tileF = (act, ic, title, sub, cls) => `<button class="tile ${cls}" data-act="${act}">${icon(ic, 28)}<span class="tt">${title}</span><span class="small">${escF(sub)}</span></button>`;
const plainBtn = 'style="text-align:left;padding:0;min-height:0;background:none;border:0;color:inherit;font:inherit;flex:1"';

// Who's going this year and the group they make (families F2): { fams, going, group }.
function goingF(io, year) {
  const fams = io.families?.() || [], going = fc.goingOf(fc.tripOf(io.trips(), year), fams);
  return { fams, going, group: fc.goingGroup(going, fams, (id) => headsF(io, 'f:' + id, year)) };
}

// What the screens read, worked out once per draw.
export function feastCx(io) {
  const today = io.today(), nowYear = fc.feastYearNow(today), year = io.st.feastYear || nowYear;
  const trips = io.trips(), stays = io.stays(), places = io.places(), friends = io.friends(), shared = io.shared(), backs = io.backs(), gifts = io.gifts();
  return { today, nowYear, year, f: fc.feastDays(year), trip: fc.tripOf(trips, year), trips, stays: fc.staysOf(stays, year), allStays: stays, places,
    eat: fc.placesOf(places, year, 'eat'), todo: fc.placesOf(places, year, 'do'), friends: fc.friendsOf(friends, year, io.contactName), all: [trips, stays, places, friends, shared, gifts], canEdit: io.canEdit(),
    shared: fc.sharedOf(shared, year), backs, gifts: fc.giftsOf(gifts, year), owed: fc.owedTotals(shared, backs, year, io.contactName) };
}

// ---------- More's tile and the calendar ----------
// "Feast in 47 days", "Feast: day 3 of 8".
export function holyTileText(io) {
  const f = fc.feastDays(fc.feastYearNow(io.today()));
  if (!f) return 'Feast of Tabernacles';
  const w = fc.feastWhenText(f, io.today());
  return /^Day/.test(w) ? `Feast: ${w.toLowerCase()}` : `Feast ${w.toLowerCase()}`;
}
// Check in and check out on the calendar, for stays she asked to see there.
export const feastCountOn = (io, iso) => fc.stayRowsOn(io.stays(), iso).length;
export function feastRowsOn(io, iso, dayText = '') {
  return fc.stayRowsOn(io.stays(), iso).map((x) => `<button class="evrow" data-act="fStays" data-y="${x.year}"><span class="when">${dayText ? escF(dayText) + '<br>' : ''}Feast</span>
    <span class="what">${escF(x.title)}${x.sub ? `<div class="muted small" style="font-weight:400">${escF(x.sub)}</div>` : ''}</span>${chevF()}</button>`);
}

// ---------- Holy Days ----------
export function holyHtml(io) {
  const cx = feastCx({ ...io, st: { ...io.st, feastYear: 0 } }), f = cx.f, stay = cx.stays[0];
  const coming = fc.comingHolyDays(cx.today);
  return `<main class="screen">
    ${f ? `<section class="card stack"><p class="label" style="margin:0">Feast of Tabernacles ${f.year}</p>
      <p style="margin:0;font-size:var(--text-lg)"><strong>${escF(cx.trip?.data.site || 'Where will you keep the Feast?')}</strong></p>
      <p class="muted" style="margin:0">${escF(fc.feastDatesText(f))}${f.estimated ? ' (estimated)' : ''} · ${escF(fc.feastWhenText(f, cx.today))}</p>
      ${stay ? `<p style="margin:0">Staying at ${escF(stay.data.name)}</p>` : ''}
      <button class="btn main" data-act="feastOpen" data-y="${f.year}">${icon('sunset', 24)} Your Feast trip</button></section>` : ''}
    <section class="card"><p class="label">Coming holy days</p>
      ${coming.map((h) => `<button class="evrow" data-act="holyDay" data-d="${h.date}"><span class="what">${escF(h.name)}<div class="muted small" style="font-weight:400">${escF(shortDate(h.date))} · ${escF(fc.daysAwayText(h.days))}${h.estimated ? ' · estimated' : ''}</div></span>${chevF()}</button>`).join('')}
      <p class="muted small" style="margin:0.4rem 0 0">Each begins at sunset the evening before.</p></section>
    <div class="row"><button class="btn2" data-act="feastMoney">${icon('tithe', 20)} Feast money</button><button class="btn2" data-act="feastPast">Past Feasts</button></div>
  </main>`;
}

// ---------- the Feast trip ----------
export function feastTitle(io) { return `Feast ${io.st.feastYear || fc.feastYearNow(io.today())}`; }
export function feastHtml(io) {
  const cx = feastCx(io), f = cx.f, site = cx.trip?.data.site, t = fc.tileLines(cx);
  // Feast money (0.59.0, Jen, Dec 3): its own tile, first from 2 days before the Feast to 2 days after.
  const season = f && fc.feastSeason(cx.year, cx.today), money = f ? tileF('fMoney', 'money', 'Feast money', moneyTileLine(io, cx, io.money(cx.year)), 't-green') : '';
  if (!f) return '<main class="screen"><section class="card"><p style="margin:0">That Feast isn’t on the calendar.</p></section></main>';
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escF(site || 'Feast site not picked yet')}</strong></p>
      <p class="muted" style="margin:0">${escF(fc.feastDatesText(f))}${f.estimated ? ' (estimated)' : ''}${cx.today <= f.end ? ` · ${escF(fc.feastWhenText(f, cx.today))}` : ''}</p>
      ${cx.canEdit ? `<button class="btn2" data-act="fSite">${site ? 'Change the site' : 'Add your Feast site'}</button>` : ''}</section>
    ${plannerCardHtml(io, cx)}
    <div class="tiles moneytiles">
      ${money && season ? money : ''}
      ${tileF('fStays', 'home', 'Where I’m staying', t.stay, 't-teal')}
      ${tileF('fEat', 'cup', 'Places to eat', t.eat, 't-yellow')}
      ${tileF('fDo', 'pin', 'Things to do', t.todo, 't-green')}
      ${tileF('fFriends', 'smile', 'Friends going', t.friends, 't-purple')}
      ${tileF('fSvcs', 'mic', 'Services', svcTileLine(io, cx), 't-teal')}
      ${tileF('fJournal', 'edit', 'Journal', fc.journalLine(io.journal?.() || [], cx.year), 't-purple')}
      ${tileF('fShared', 'tithe', 'Shared costs', t.shared, 't-sun')}
      ${money && !season ? money : ''}
    </div>
  </main>`;
}
// The site: typed (COGWA's list comes later).
export function feastSiteHtml(io) {
  const s = io.st;
  return `<main class="screen"><section class="card stack">
    <label class="stack"><span class="label">Feast site</span><input class="input" id="fSiteText" data-ff="feastSite" value="${escF(s.fSite ?? '')}" placeholder="For example Panama City Beach, Florida" autocomplete="off" maxlength="80"></label>
    ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fSiteSave">Save</button>
    ${s.fSiteHad ? '<button class="btn2" data-act="fSiteClear">Not decided yet</button>' : ''}
    <button class="btn2" data-act="fBack">Cancel</button></main>`;
}

// ---------- Where she's staying ----------
export function staysHtml(io) {
  const cx = feastCx(io), exps = io.money(cx.year).expenses, paidOf = (r) => fc.stayPaidLine(fc.stayPaid(exps, r.id), r.data.cost);
  const card = (r) => { const d = r.data; return `<section class="card stack">
    <p style="margin:0;font-size:var(--text-lg)"><strong>${escF(d.name)}</strong> <span class="pill ${d.booked ? 'ok' : 'due'}">${d.booked ? 'Booked' : 'Not booked yet'}</span></p>
    ${fc.stayDatesText(d) ? `<p style="margin:0">${escF(fc.stayDatesText(d))}</p>` : ''}
    ${d.address ? `<p class="muted" style="margin:0">${escF(d.address)}</p>` : ''}
    ${[d.phone, d.confirm ? `Confirmation ${d.confirm}` : '', d.cost != null ? usdF(d.cost) : ''].filter(Boolean).length ? `<p class="muted" style="margin:0">${escF([d.phone, d.confirm ? `Confirmation ${d.confirm}` : '', d.cost != null ? usdF(d.cost) : ''].filter(Boolean).join(' · '))}</p>` : ''}
    ${d.note ? `<p style="margin:0">${escF(d.note)}</p>` : ''}
    ${paidOf(r) ? `<p style="margin:0"><strong>${escF(paidOf(r))}</strong></p>` : ''}
    ${d.onCal ? '<p class="muted small" style="margin:0">Check in and check out are on your calendar.</p>' : ''}
    <div class="row">${d.address ? `<a class="btn2" href="${escF(fc.feastMapsLink(d.address))}" target="_blank" rel="noopener">${icon('pin', 20)} Directions</a>` : ''}${d.phone ? `<a class="btn2" href="${escF(fc.feastTelLink(d.phone))}">${icon('phone', 20)} Call</a>` : ''}${cx.canEdit ? `<button class="btn2" data-act="fStayOpen" data-id="${escF(r.id)}">Change</button>` : ''}</div>
    ${cx.canEdit && io.money(d.year).ready && fc.canLogFeast(d.year, cx.today) ? `<button class="btn2" data-act="fStayPay" data-id="${escF(r.id)}">${icon('money', 20)} Paid for it</button>` : ''}</section>`; };
  return `<main class="screen">
    ${cx.stays.length ? '' : '<section class="card"><p style="margin:0">Would you like to keep where you’re staying? The hotel or house, its dates, its confirmation number and what it costs.</p></section>'}
    ${cx.canEdit ? `<button class="btn main" data-act="fStayNew">${icon('plus', 24)} Add where you’re staying</button>` : ''}
    ${cx.stays.map(card).join('')}</main>`;
}
const chipF = (act, v, on, label, i) => `<button class="chip" data-act="${act}" data-v="${escF(v)}"${i != null ? ` data-i="${i}"` : ''} aria-pressed="${!!on}">${escF(label)}</button>`;
export function stayEditHtml(io) {
  const d = io.st.fStay;
  if (!d) return '<main class="screen"></main>';
  return `<main class="screen">
    <section class="card stack">
      ${fieldF('Where you’re staying', 'name', d.name, ' placeholder="For example Hampton Inn" maxlength="80"')}
      ${fieldF('Address (optional)', 'address', d.address, ' maxlength="200"')}
      ${fieldF('Phone (optional)', 'phone', d.phone, ' inputmode="tel" maxlength="30"')}
      <label class="stack"><span class="label">Check in</span><input class="input" type="date" data-ff="checkIn" value="${escF(d.checkIn)}"></label>
      <label class="stack"><span class="label">Check out</span><input class="input" type="date" data-ff="checkOut" value="${escF(d.checkOut)}"></label>
      <div><span class="label">Booked?</span><div class="chips">${chipF('fStayBooked', '1', d.booked, 'Booked')}${chipF('fStayBooked', '', !d.booked, 'Not yet')}</div></div>
      ${fieldF('Confirmation number (optional)', 'confirm', d.confirm, ' maxlength="40"')}
      ${fieldF('Cost (optional)', 'cost', d.cost, ' inputmode="decimal" placeholder="For example 1200"')}
      ${noteF(d.note)}
      <div><span class="label">Show check in and check out on my calendar?</span><div class="chips">${chipF('fStayCal', '', !d.onCal, 'No')}${chipF('fStayCal', '1', d.onCal, 'Yes')}</div></div>
      ${msgF(io.st.fMsg)}</section>
    <button class="btn main" data-act="fStaySave">Save</button>
    <button class="btn2" data-act="fStays">Cancel</button>
    ${d.id && !io.st.fStayAsk ? '<button class="btn2" data-act="fStayRemove">Remove</button>' : ''}
    ${d.id && io.st.fStayAsk ? `<section class="card stack"><p style="margin:0">Also remove the ${escF(usdF(fc.stayPaid(io.money(d.year).expenses, d.id)))} Lodging expense${io.money(d.year).expenses.filter((r) => r.data.stay === d.id).length > 1 ? 's' : ''}?</p>
      <div class="pair"><button class="btn" data-act="fStayRemoveBoth">Remove both</button><button class="btn2" data-act="fStayRemoveKeep">Keep the expense</button></div></section>` : ''}</main>`;
}

// ---------- Places to eat and things to do ----------
const kindWord = (k) => (k === 'do'
  ? { title: 'Things to do', add: 'Add something to do', what: 'things to do', ex: 'For example Dino Mini Golf', cat: 'Category', items: 'Things there we want', item: 'Add something', itemEx: 'For example Glass-bottom boat', has: 'Has', all: 'All' }
  : { title: 'Places to eat', add: 'Add a place to eat', what: 'places to eat', ex: 'For example The Crab Shack', cat: 'Cuisine', items: 'Menu items we want', item: 'Add a menu item', itemEx: 'For example Prime rib', has: 'Menu item', all: 'All' });
const starsF = (act, value, label) => `<div><span class="label">${escF(label)}</span><div role="group" aria-label="${escF(label)}" style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:0.5rem">${[1, 2, 3, 4, 5].map((n) => `<button class="chip" data-act="${act}" data-v="${n}" aria-pressed="${Math.round(value || 0) >= n}" aria-label="${n} star${n > 1 ? 's' : ''}" style="padding:0">★</button>`).join('')}</div>${value ? `<span class="muted small">${escF(String(value))} of 5. Tap the same star again to clear it.</span>` : ''}</div>`;
const dayCellsF = (act, i, days) => `<div class="days7">${chipF(act, '', !days?.length, 'Every day', i)}${fc.FEAST_WEEKDAYS.map((w, n) => chipF(act, String(n), days?.includes(n), w, i)).join('')}</div>`;
export const placesTitle = (io) => kindWord(io.st.feastKind).title;
export function placesHtml(io) {
  const cx = feastCx(io), s = io.st, k = s.feastKind === 'do' ? 'do' : 'eat', w = kindWord(k), list = k === 'do' ? cx.todo : cx.eat;
  const left = fc.leftFrom(cx.places, cx.year).filter((r) => r.data.kind === k && !list.todo.concat(list.went).some((x) => x.data.name === r.data.name));
  const all = list.todo.concat(list.went), opts = fc.placeFilters(all), f = s.fFilter || {}, on = !!(f.item || f.cat || (f.day != null && f.day !== ''));
  const g = goingF(io, cx.year), total = g.group ? (d) => fc.groupCost(d, g.group.heads)?.total ?? null : null;
  const sortBy = f.sort || 'day', pick = (l) => fc.sortPlaces(fc.filterPlaces(l, f), sortBy, total, (r) => fc.firstPlanned(plansF(io), r));
  const todo = pick(list.todo), went = sortBy === 'day' ? fc.filterPlaces(list.went, f) : pick(list.went), plans = plansF(io);
  const exps = io.money(cx.year).expenses, spentOf = (r) => fc.spentLine(fc.placeSpent(exps, r.id), g.group ? fc.groupCost(r.data, g.group.heads)?.total ?? null : null);
  const row = (r) => { const d = r.data, open = s.fWent?.id === r.id, its = fc.matchingItems(d, f);
    return `<div class="kv" style="align-items:center"><button ${plainBtn} data-act="fPlaceOpen" data-id="${escF(r.id)}"><strong>${escF(d.name)}</strong>${fc.placeLine(d, fc.plannedText(plans, r.id)) ? `<div class="muted small" style="font-weight:400">${escF(fc.placeLine(d, fc.plannedText(plans, r.id)))}</div>` : ''}${fc.goingLine(d, g.group) ? `<div class="small" style="font-weight:400">${escF(fc.goingLine(d, g.group))}</div>` : ''}${its.length ? `<div class="small" style="font-weight:400">${escF(fc.itemsLine(its))}</div>` : ''}${d.went && d.ate?.length ? `<div class="small" style="font-weight:400">${escF(fc.ateLine(d.ate))}</div>` : ''}${spentOf(r) ? `<div class="small" style="font-weight:400">${escF(spentOf(r))}</div>` : ''}</button>
      ${cx.canEdit && d.howAsk ? `<span class="stack" style="gap:0.2rem;align-items:flex-end"><button class="btn2" data-act="fHowOpen" data-id="${escF(r.id)}">How was it?</button><button class="link" style="min-height:0" data-act="fHowNo" data-id="${escF(r.id)}">No thanks</button></span>` : ''}
      ${cx.canEdit && !d.went && !d.howAsk && !open ? `<button class="btn2" data-act="fWent" data-id="${escF(r.id)}">We went</button>` : ''}</div>
      ${open ? `<div class="stack" style="margin:0.2rem 0 0.8rem"><label class="stack"><span class="label">When?</span><input class="input" type="date" data-ff="wentOn" value="${escF(s.fWent.on)}" max="${escF(cx.today)}"></label>
        <div class="pair"><button class="btn" data-act="fWentSave">Save</button><button class="btn2" data-act="fWentNo">Cancel</button></div></div>` : ''}`; };
  const fchips = (key, vals, label) => `<div><span class="label">${escF(label)}</span><div class="chips">${chipF('fFilter', '', !f[key], w.all, key)}${vals.map((v) => chipF('fFilter', v, String(f[key] ?? '').toLowerCase() === String(v).toLowerCase(), v, key)).join('')}</div></div>`;
  const finder = all.length > 1 || opts.items.length || opts.cats.length ? `<section class="card stack">
      ${opts.items.length ? fchips('item', opts.items, w.has) : ''}
      ${opts.items.length ? `<div><span class="label">Served on</span><div class="days7">${chipF('fFilter', '', f.day == null || f.day === '', 'Any day', 'day')}${fc.FEAST_WEEKDAYS.map((x, n) => chipF('fFilter', String(n), String(f.day ?? '') === String(n), x, 'day')).join('')}</div></div>` : ''}
      ${opts.cats.length ? fchips('cat', opts.cats, w.cat) : ''}
      ${all.length > 1 ? `<div><span class="label">Sort by</span><div class="chips">${chipF('fSort', 'day', sortBy === 'day', 'Day planned')}${chipF('fSort', 'name', sortBy === 'name', 'Name')}${chipF('fSort', 'cost', sortBy === 'cost', 'Cost')}${chipF('fSort', 'stars', sortBy === 'stars', 'Stars')}</div></div>` : ''}
      ${on ? `<div class="kv" style="align-items:center;border:0;padding:0"><span class="muted">Showing ${todo.length + went.length} of ${all.length}</span><button class="btn2" data-act="fFilterClear">Show all</button></div>` : ''}</section>` : '';
  const none = list.todo.length ? (went.length ? 'None still to try match. The ones you went to are below.' : 'None of them match. Tap Show all to see every one.') : list.went.length ? 'You’ve been to all of them.' : `No ${w.what} yet. Add ones you’d like to try, and tick them off as you go.`;
  return `<main class="screen">
    ${cx.canEdit ? `<button class="btn main" data-act="fPlaceNew">${icon('plus', 24)} ${escF(w.add)}</button>` : ''}
    ${cx.canEdit && left.length ? `<section class="card note stack" style="margin-top:0"><span>${left.length} from ${cx.year - 1} you didn’t get to.</span><button class="btn2" data-act="fCopyLast">Add ${left.length === 1 ? 'it' : 'them'} to ${cx.year}</button></section>` : ''}
    ${g.fams.length && (cx.canEdit || g.going.length) ? `<section class="card stack"><div><span class="label">Going</span><div class="chips">${chipF('fGoing', 'me', g.going.includes('me'), 'Me')}${famv.familiesAZ(g.fams).map((x) => chipF('fGoing', x.id, g.going.includes(x.id), x.data.name)).join('')}</div></div>
      <span class="muted small">${escF(g.group ? `Costs are for ${g.group.name} (${famv.headsText(g.group.heads)}).` : 'Pick who’s going to see about how much each one costs for all of you.')}</span></section>` : ''}
    ${finder}
    <section class="card">${todo.length ? todo.map(row).join('') : `<p class="muted" style="margin:0">${escF(none)}</p>`}</section>
    ${went.length ? `<button class="foldrow" data-act="fWentFold" aria-expanded="${!!s.fShowWent}"><span><strong>Went (${went.length})</strong></span><span class="chev ${s.fShowWent ? 'up' : ''}">${icon('chevron')}</span></button>
      ${s.fShowWent ? `<section class="card">${went.map(row).join('')}</section>` : ''}` : ''}
  </main>`;
}
export function placeEditHtml(io) {
  const s = io.st, d = s.fPlace, f = d && fc.feastDays(d.year);
  if (!d) return '<main class="screen"></main>';
  const w = kindWord(d.kind);
  return `<main class="screen">
    <section class="card stack">
      ${fieldF('Name', 'name', d.name, ` placeholder="${escF(w.ex)}" maxlength="80"`)}
      ${fieldF(`${w.cat} (optional)`, 'cat', d.cat, ` maxlength="40" placeholder="${d.kind === 'do' ? 'For example Outdoors' : 'For example Breakfast or Thai'}"`)}
      <div class="chips">${fc.catChoices(io.places(), d.kind).map((c) => chipF('fPlaceCat', c, String(d.cat || '').trim().toLowerCase() === c.toLowerCase(), c)).join('')}</div>
      <div><span class="label">About how much each? (optional)</span><div class="pair">
        ${fieldF('Adult', 'costAdult', d.costAdult, ' inputmode="decimal" placeholder="25"')}
        ${fieldF('Kid', 'costKid', d.costKid, ' inputmode="decimal" placeholder="12"')}</div>
        <span id="fGoingLine" class="muted small">${escF(fc.goingLine(d, goingF(io, d.year).group))}</span></div>
      ${starsF('fStarsThem', d.starsThem, 'How others rated it')}
      ${starsF('fStarsUs', d.starsUs, 'What we thought')}
      ${fieldF('Where (optional)', 'where', d.where, ' placeholder="An address or the area" maxlength="200"')}
      ${fieldF('Link (optional)', 'link', d.link, ' inputmode="url" placeholder="Its website or menu" maxlength="300"')}
      ${d.link ? `<a class="link" href="${escF(/^https?:\/\//i.test(d.link) ? d.link : 'https://' + d.link)}" target="_blank" rel="noopener">Open the link</a>` : ''}
      ${f ? plannedHereF(io, d) : ''}
      ${noteF(d.note)}</section>
    <section class="card stack"><p class="label" style="margin:0">${escF(w.items)}</p>
      ${(d.items || []).length ? '' : `<span class="muted small">${d.kind === 'do' ? 'Like the glass-bottom boat, with the days it runs.' : 'Like a painkiller or prime rib, with the days it’s served.'}</span>`}
      ${(d.items || []).map((it, i) => `<div class="stack" style="gap:0.4rem;padding-top:0.6rem;border-top:1px solid var(--line)">
        <div class="kv" style="align-items:center;border:0;padding:0;gap:0.5rem"><input class="input" data-ff="itemName" data-i="${i}" value="${escF(it.name)}" placeholder="${escF(w.itemEx)}" aria-label="What" autocomplete="off" maxlength="60" style="flex:1">
          <button class="btn2" data-act="fItemRemove" data-i="${i}" aria-label="Remove ${escF(it.name || 'it')}">Remove</button></div>
        <span class="label">Served on</span>${dayCellsF('fItemDay', i, it.days)}</div>`).join('')}
      <button class="btn2" data-act="fItemAdd">${icon('plus', 20)} ${escF(w.item)}</button>
      ${fc.itemChoices(io.places().filter((r) => r.id !== d.id), d.kind, d.items || []).length ? `<div class="chips">${fc.itemChoices(io.places().filter((r) => r.id !== d.id), d.kind, d.items || []).map((n) => chipF('fItemAdd', n, false, `+ ${n}`)).join('')}</div>` : ''}</section>
    <section class="card stack">
      <div><span class="label">Did you go?</span><div class="chips">${chipF('fPlaceWent', '', !d.went, 'Not yet')}${chipF('fPlaceWent', '1', !!d.went, 'We went')}</div>
        ${d.went ? `<label class="stack" style="margin-top:0.4rem"><span class="label">When?</span><input class="input" type="date" data-ff="went" value="${escF(d.went)}" max="${escF(io.today())}"></label>` : ''}</div>
      ${d.went && d.kind !== 'do' ? ateHtml(io, d) : ''}
      ${d.went && d.kind === 'do' ? fieldF('What we did (optional)', 'did', d.did, ' maxlength="80"') : ''}
      ${d.went ? `<div><span class="label">Would go again?</span><div class="chips">${chipF('fhAgain', '1', d.again === true, 'Yes')}${chipF('fhAgain', '0', d.again === false, 'No')}</div></div>` : ''}
      ${msgF(s.fMsg)}</section>
    ${spentHereF(io, d)}
    <button class="btn main" data-act="fPlaceSave">Save</button>
    <button class="btn2" data-act="fPlaceBack">Cancel</button>
    ${d.id ? '<button class="btn2" data-act="fPlaceRemove">Remove</button>' : ''}</main>`;
}

// What was spent at a place, from Log Feast expense (0.59.0).
function spentHereF(io, d) {
  if (!d.id) return '';
  const m = io.money(d.year), list = m.expenses.filter((r) => r.data.place === d.id).sort((a, b) => b.data.date.localeCompare(a.data.date));
  if (!list.length) return '';
  return `<section class="card"><p class="label">Spent here</p>${list.map((r) => `<div class="kv"><span>${escF(shortDate(r.data.date).slice(0, 9))}<br><span class="muted small">${escF(fc.paidText(r.data, m.accounts, m.envs))}</span></span><span class="money">${escF(usdF(r.data.amount))}</span></div>`).join('')}</section>`;
}
// Who ate what, once they've been (Jen, Dec 2): a row each, with names she's used offered as chips.
function ateHtml(io, d) {
  const cx = feastCx(io), used = new Set((d.ate || []).map((a) => a.who.toLowerCase()));
  // Families as chips that add a row for each of their people not listed yet, and their people too (F2).
  const fams = famv.familiesAZ(io.families?.() || []).map((f) => ({ f, names: membersF(io, 'f:' + f.id, d.year).map((m) => m.name) }));
  const famChips = fams.filter((x) => x.names.some((n) => !used.has(n.toLowerCase()))).map((x) => chipF('fAteFam', x.f.id, false, `+ ${x.f.data.name}`)).join('');
  const names = ['Me', ...fams.flatMap((x) => x.names), ...cx.friends.mine.concat(cx.friends.others.flatMap((g) => g.list)).map((r) => r.who), ...io.places().flatMap((r) => (r.data.ate || []).map((a) => a.who))]
    .filter((n, i, all) => n && all.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i && !used.has(n.toLowerCase())).slice(0, 16);
  return `<div class="stack"><span class="label">Who ate what (optional)</span>
    ${(d.ate || []).map((a, i) => `<div class="stack" style="gap:0.4rem;padding-top:0.6rem;border-top:1px solid var(--line)">
      <div class="kv" style="align-items:center;border:0;padding:0;gap:0.5rem"><input class="input" data-ff="ateWho" data-i="${i}" value="${escF(a.who)}" placeholder="Who" aria-label="Who" autocomplete="off" maxlength="40" style="flex:1;min-width:0">
        <button class="btn2" data-act="fAteRemove" data-i="${i}" aria-label="Remove ${escF(a.who || 'this one')}">Remove</button></div>
      <input class="input" data-ff="ateWhat" data-i="${i}" value="${escF(a.what)}" placeholder="What they had, like Prime rib" aria-label="What they had" autocomplete="off" maxlength="80"></div>`).join('')}
    <div class="chips">${names.slice(0, 1).map((n) => chipF('fAteAdd', n, false, `+ ${n}`)).join('')}${famChips}${names.slice(1).map((n) => chipF('fAteAdd', n, false, `+ ${n}`)).join('')}${chipF('fAteAdd', '', false, '+ Someone else')}</div></div>`;
}

// ---------- Friends going ----------
export function friendsHtml(io) {
  const cx = feastCx(io), site = cx.trip?.data.site;
  const row = (r) => `<button class="evrow" data-act="fFriendOpen" data-id="${escF(r.id)}"><span class="what">${escF(r.who)}${r.data.note ? `<div class="muted small" style="font-weight:400">${escF(r.data.note)}</div>` : ''}</span>${chevF()}</button>`;
  return `<main class="screen">
    ${cx.canEdit ? `<button class="btn main" data-act="fFriendNew">${icon('plus', 24)} Add a friend</button>` : ''}
    ${cx.canEdit && (io.families?.() || []).length ? `<section class="card stack"><span class="label">Add a family</span><div class="chips">${famv.familiesAZ(io.families()).map((f) => chipF('fFriendFam', f.id, false, `+ ${f.data.name}`)).join('')}</div>
      <span class="muted small">Adds each of them at ${escF(site || 'your site')}. Open one to change their site.</span>${msgF(io.st.fFamMsg)}</section>` : ''}
    ${cx.friends.count ? '' : '<section class="card"><p style="margin:0">Would you like to keep a list of friends going to the Feast, and where? Pick them from People.</p></section>'}
    ${cx.friends.mine.length ? `<section class="card"><p class="label">${escF(site ? `At ${site}` : 'At your site')}</p>${cx.friends.mine.map(row).join('')}</section>` : ''}
    ${cx.friends.others.map((g) => `<section class="card"><p class="label">${escF(`At ${g.site}`)}</p>${g.list.map(row).join('')}</section>`).join('')}
  </main>`;
}
// Who's going: everyone in People, narrowed as she types (a name or an Also called name), or a new
// person with that name (People P2, Jen, Dec 4).
const WHO_ACTS = { friend: ['fWho', 'fWhoNew'], shared: ['fsWho', 'fsWhoNew'], gift: ['fgWho', 'fgWhoNew'] };
export function whoListHtml(io) {
  const typed = String(io.st.fFind || '').trim(), low = typed.toLowerCase(), [pick, add] = WHO_ACTS[io.st.fWhoFor] || WHO_ACTS.friend;
  const people = io.people().filter((p) => !low || [p.name, ...(p.also || [])].some((n) => n.toLowerCase().includes(low))).slice(0, 8);
  return `${people.length ? `<div class="chips">${people.map((p) => `<button class="chip" data-act="${pick}" data-id="${escF(p.id)}">${escF(p.name)}</button>`).join('')}</div>` : `<p class="muted small" style="margin:0">${typed ? 'No one in People has that name.' : 'No one in People yet.'}</p>`}
    ${typed && !io.people().some((p) => p.name.toLowerCase() === low) ? `<button class="btn2" data-act="${add}">${icon('plus', 20)} Add ${escF(typed)} to People</button>` : ''}`;
}
const finderF = (io) => `<input class="input" id="fFindText" data-ff="find" type="search" placeholder="Type a name" aria-label="Type a name" autocomplete="off" value="${escF(io.st.fFind || '')}"><div id="fWhoList" class="stack">${whoListHtml(io)}</div>`;
export function friendEditHtml(io) {
  const s = io.st, d = s.fFriend;
  if (!d) return '<main class="screen"></main>';
  const name = (fc.friendRef(d) && io.contactName(fc.friendRef(d))) || d.name;
  return `<main class="screen">
    <section class="card stack"><span class="label">Who’s going?</span>
      ${name ? `<div class="kv" style="align-items:center"><strong style="font-size:var(--text-lg)">${escF(name)}</strong>${d.id ? '' : '<button class="btn2" data-act="fWhoClear">Change</button>'}</div>`
        : finderF(io)}</section>
    <section class="card stack"><span class="label">Which site?</span>
      <div class="chips">${chipF('fFriendSite', '1', d.sameSite !== false, 'Same as me')}${chipF('fFriendSite', '', d.sameSite === false, 'Another site')}</div>
      ${d.sameSite === false ? fieldF('Their site', 'site', d.site, ' placeholder="For example Branson, Missouri" maxlength="80"') : ''}
      ${noteF(d.note)}
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fFriendSave">Save</button>
    <button class="btn2" data-act="fFriends">Cancel</button>
    ${d.id ? '<button class="btn2" data-act="fFriendRemove">Remove</button>' : ''}</main>`;
}

// ---------- Shared costs (H2) ----------
const dayF = (label, key, value, max) => `<label class="stack"><span class="label">${escF(label)}</span><input class="input" type="date" data-ff="${key}" value="${escF(value || '')}" max="${escF(max)}"></label>`;
// A person's name as she sees it now: the contact's, else the name kept with the record.
const famRecF = (io, key) => (key && key.startsWith('f:') ? (io.families?.() || []).find((f) => f.id === key.slice(2)) : null) || null;
const nameOfF = (io, key, name) => (key && key.startsWith('n:') ? key.slice(2) : key && key.startsWith('f:') ? famRecF(io, key)?.data.name || name || 'A family' : (key && key !== 'me' && io.contactName(key)) || name || 'Someone');
// A family's people on the Feast's first day: [{ id, name, is }].
function membersF(io, key, year) {
  const f = famRecF(io, key), day = fc.feastDays(year)?.start || io.today();
  return f ? famv.membersOf(f, io.peopleAll?.() || [], io.birthdays?.() || [], day).filter((m) => m.group.is !== 'passed').map((m) => ({ id: m.id, name: m.name, is: m.group.is })) : [];
}
// Heads on a line of a split by people, on the Feast's first day (Jen, Dec 2: under 18 is a kid).
// Her: an adult. A family: its adults and kids (someone not set counts as an adult). A contact: a kid
// or an adult by their birthday or choice. A name she typed: an adult.
// A person: by their id, or (a cost saved before People P2) the contact they are.
const personRecF = (io, key) => (io.peopleAll?.() || []).find((p) => p.id === key) || (io.peopleAll?.() || []).find((p) => key && p.data.contactId === key) || null;
function headsF(io, key, year) {
  const day = fc.feastDays(year)?.start || io.today(), all = io.peopleAll?.() || [], bdays = io.birthdays?.() || [];
  if (key === 'me' || key.startsWith('n:')) return { adults: 1, kids: 0 };
  const f = famRecF(io, key);
  if (key.startsWith('f:')) return f ? famv.headsOfCounts(famv.familyCounts(f, all, bdays, day)) : { adults: 0, kids: 0 };
  const p = personRecF(io, key);
  return famv.groupOfPerson(p?.data, bdays, p?.id, day).is === 'kid' ? { adults: 0, kids: 1 } : { adults: 1, kids: 0 };
}
// Her Feast people for the year, plus whoever is picked on the form, as { key, who, name }.
function peopleChoices(io, year, picked = [], withFamilies = false) {
  const out = withFamilies ? famv.familiesAZ(io.families?.() || []).map((f) => ({ key: 'f:' + f.id, who: null, name: f.data.name })) : [];
  for (const k of [...fc.feastPeople(io.trips(), year), ...picked.map((p) => fc.personKey(p))]) {
    if (out.some((x) => x.key === k)) continue;
    out.push({ key: k, who: fc.keyWho(k), name: nameOfF(io, k, picked.find((p) => fc.personKey(p) === k)?.name) });
  }
  return out;
}
export function sharedHtml(io) {
  const cx = feastCx(io), s = io.st, t = cx.owed;
  const open = cx.shared.filter((r) => !fc.allBack(r, cx.backs)), done = cx.shared.filter((r) => fc.allBack(r, cx.backs));
  const card = (r) => { const d = r.data, mine = fc.myShare(r), exp = d.titheExpense ? io.titheExpense(d.titheExpense) : null;
    const lines = fc.sharedOwed(r, cx.backs).map((p) => { const who = nameOfF(io, p.key, p.name);
      return `${p.backs.map((b) => b.data.to === 'covered' ? `<div class="kv" style="align-items:center"><span>You’re covering ${escF(usdF(b.data.amount))} for ${escF(b.data.names || who)}<div class="muted small">${escF(b.data.names ? `${who} · ` : '')}You won’t wait for it back.</div></span>${cx.canEdit ? `<button class="btn2" data-act="fbUndo" data-id="${escF(b.id)}" data-cover="1">They’ll pay me back</button>` : ''}</div>`
        : `<div class="kv" style="align-items:center"><span>${escF(who)} paid you back ${escF(usdF(b.data.amount))} on ${escF(day9(b.data.on))}<div class="muted small">${escF(b.data.to === 'cash' ? `Into ${(io.titheCash().find((e) => e.id === b.data.env) || {}).name || 'your second tithe cash'}` : fc.BACK_WORDS[b.data.to].replace(/^./, (c) => c.toUpperCase()))}</div></span>${cx.canEdit ? `<button class="btn2" data-act="fbUndo" data-id="${escF(b.id)}">Not paid back yet</button>` : ''}</div>`).join('')}
        ${p.owed ? `<div class="kv" style="align-items:center"><span><strong>${escF(who)} owes ${escF(usdF(p.owed))}</strong></span>${cx.canEdit ? `<button class="btn2" data-act="fbNew" data-id="${escF(r.id)}" data-k="${escF(p.key)}">Paid me back</button>` : ''}</div>` : ''}`; }).join('');
    return `<section class="card"><button class="evrow" data-act="fsOpen" data-id="${escF(r.id)}" style="border:0"><span class="what">${escF(d.what)}<div class="muted small" style="font-weight:400">${escF([usdF(d.amount), day9(d.paidOn), mine != null ? `Your share ${usdF(mine)}` : '', fc.splitLine(d), exp ? `Second tithe: ${exp.catName}` : ''].filter(Boolean).join(' · '))}</div></span>${chevF()}</button>${lines}</section>`; };
  // Each one is a gift unless she says she'll pay them back (Jen, Dec 2); she changes it here, not on the form.
  const gift = (r) => { const d = r.data, who = nameOfF(io, d.key, d.name), exp = d.paid?.titheExpense ? io.titheExpense(d.paid.titheExpense) : null;
    return `<button class="evrow" data-act="fgOpen" data-id="${escF(r.id)}"><span class="what">${escF([who, d.what, d.amount != null ? usdF(d.amount) : ''].filter(Boolean).join(' · '))}<div class="muted small" style="font-weight:400">${escF([day9(d.on), d.note].filter(Boolean).join(' · '))}</div></span>${chevF()}</button>
      ${d.amount > 0 && cx.canEdit && !d.paid ? `<div class="chips" style="padding-bottom:0.6rem">${[['', !d.repay, 'A gift'], ['1', !!d.repay, 'I’ll pay them back']].map(([v, on, label]) => `<button class="chip" data-act="fgRepay" data-v="${v}" data-id="${escF(r.id)}" aria-pressed="${on}">${label}</button>`).join('')}</div>` : ''}
      ${d.repay && d.amount > 0 ? (d.paid ? `<div class="kv" style="align-items:center"><span>You paid ${escF(who)} back ${escF(usdF(d.amount))} on ${escF(day9(d.paid.on))}<div class="muted small">${escF(exp ? `From your second tithe: ${exp.catName}` : 'From your own money')}</div></span>${cx.canEdit ? `<button class="btn2" data-act="fgUnpay" data-id="${escF(r.id)}">Not paid back yet</button>` : ''}</div>`
        : `<div class="kv" style="align-items:center"><span><strong>You owe ${escF(who)} ${escF(usdF(d.amount))}</strong></span>${cx.canEdit ? `<button class="btn2" data-act="fgPay" data-id="${escF(r.id)}">Paid them back</button>` : ''}</div>`) : ''}`; };
  const iOwe = fc.youOwe(io.gifts(), cx.year, io.contactName);
  return `<main class="screen">
    ${cx.shared.length ? `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escF(t.total ? `Owed to you: ${usdF(t.total)}` : 'All paid back.')}</strong></p>${t.total ? `<p class="muted" style="margin:0">${escF(fc.owedWho(t))}</p>` : ''}</section>` : ''}
    ${cx.canEdit ? `<button class="btn main" data-act="fsNew">${icon('plus', 24)} I paid for something shared</button>` : ''}
    <p class="label" style="margin:0.4rem 0 0">Paid by me</p>
    ${cx.shared.length ? open.map(card).join('') : '<section class="card"><p style="margin:0">Did you pay for something you’re sharing, like the hotel? Keep it here and tick off who’s paid you back.</p></section>'}
    ${done.length ? `<button class="foldrow" data-act="fsFold" aria-expanded="${!!s.fsShowDone}"><span><strong>All paid back (${done.length})</strong></span><span class="chev ${s.fsShowDone ? 'up' : ''}">${icon('chevron')}</span></button>${s.fsShowDone ? done.map(card).join('') : ''}` : ''}
    ${iOwe.total ? `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escF(`You owe: ${usdF(iOwe.total)}`)}</strong></p><p class="muted" style="margin:0">${escF(fc.owedWho(iOwe))}</p></section>` : ''}
    <p class="label" style="margin:0.4rem 0 0">${escF(cx.gifts.length ? `Paid for you: ${cx.gifts.length} thing${cx.gifts.length === 1 ? '' : 's'}` : 'Paid for you')}</p>
    <section class="card">${cx.gifts.length ? cx.gifts.map(gift).join('') : '<p class="muted" style="margin:0">Did someone pay for something for you? Keep a list so you remember.</p>'}</section>
    ${cx.canEdit ? `<button class="btn2" data-act="fgNew">${icon('plus', 20)} Someone paid for something</button>` : ''}
  </main>`;
}
export const sharedEditTitle = (io) => (io.st.fShared?.id ? 'Change a shared cost' : 'I paid for something shared');
// The split, redrawn as she types: even, by people (each line's adults and kids) or typed shares.
const amtF = (v) => Number(String(v || '').replace(/[$,\s]/g, '')) || 0;
const linesF = (io, d) => [...(d.me !== false ? [{ key: 'me', name: 'Me' }] : []), ...d.people.map((p) => ({ key: fc.personKey(p), name: nameOfF(io, fc.personKey(p), p.name) }))];
function splitHtml(io) {
  const d = io.st.fShared, all = linesF(io, d), split = fc.splitOf(d);
  if (!all.length) return '';
  const who = (x) => (x.key === 'me' ? 'Your share' : x.name);
  if (split === 'even') { const each = fc.splitEven(amtF(d.amount), all.map((x) => x.key));
    return all.map((x) => `<div class="kv"><span>${escF(who(x))}</span><span class="money">${escF(usdF(each[x.key]))}</span></div>`).join(''); }
  if (split === 'people') {
    const lines = all.map((x) => ({ ...x, ...headsF(io, x.key, d.year) })), ks = famv.cleanKidShare(d.kidShare), each = famv.splitByPeople(amtF(d.amount), lines, ks);
    return `${lines.map((x) => `<div class="kv"><span>${escF(who(x))}<div class="muted small">${escF(famv.headsText(x))}</div></span><span class="money">${escF(usdF(each[x.key]))}</span></div>`).join('')}
      <p class="muted small" style="margin:0">${escF(famv.peopleSplitText(lines, ks))}. Kids are under ${famv.KID_AGE} on the Feast’s first day.</p>`;
  }
  const left = fc.sharesLeftText(amtF(d.amount), all.map((x) => d.amounts[x.key]));
  return `${all.map((x) => `<label class="kv" style="align-items:center"><span>${escF(who(x))}</span><input class="input" data-ff="share" data-k="${escF(x.key)}" value="${escF(d.amounts[x.key] ?? '')}" inputmode="decimal" placeholder="0" style="max-width:8rem"></label>`).join('')}
    <p class="${left ? 'muted' : 'ok'} small" id="fsLeft" style="margin:0">${escF(left || 'Adds up.')}</p>`;
}
export function sharedEditHtml(io) {
  const s = io.st, d = s.fShared;
  if (!d) return '<main class="screen"></main>';
  const year = d.year, choices = peopleChoices(io, year, d.people, true), on = (k) => d.people.some((p) => fc.personKey(p) === k);
  const exp = d.titheExpense ? io.titheExpense(d.titheExpense) : null, cats = io.feastCats(year), envs = io.titheCash();
  const tithe = exp ? `<p style="margin:0">Saved as a second tithe expense: ${escF(exp.catName)}, ${escF(usdF(exp.amount))}.</p><p class="muted small" style="margin:0">To change it, delete it in Tithes, then pick Yes here again.</p>`
    : !io.titheReady() ? '<p class="muted small" style="margin:0">Once you start Tithes, you can save it as a second tithe expense here too.</p>'
    : `${d.titheExpense ? '<p class="muted small" style="margin:0">It’s no longer a second tithe expense.</p>' : ''}<div class="chips">${chipF('fsTithe', '', !d.tithe, 'No')}${chipF('fsTithe', '1', d.tithe, 'Yes, add it as a Feast expense')}</div>
      ${d.tithe ? `<div><span class="label">Which part of the Feast budget?</span><div class="chips">${cats.map((c) => chipF('fsCat', c.id, d.catId === c.id, c.name)).join('')}</div></div>${offeringHtml(cats, d.catId, d.hd, 'fsHd')}
        ${envs.length ? `<div><span class="label">Paid with</span><div class="chips">${chipF('fsEnv', '', !d.env, 'Not cash')}${envs.map((e) => chipF('fsEnv', e.id, d.env === e.id, e.name)).join('')}</div></div>` : ''}` : ''}`;
  return `<main class="screen">
    <section class="card stack">
      ${fieldF('What was it?', 'what', d.what, ' placeholder="For example Hotel, 8 nights" maxlength="80"')}
      ${fieldF('How much?', 'amount', d.amount, ' inputmode="decimal" placeholder="For example 1200"')}
      ${dayF('Paid on', 'paidOn', d.paidOn, io.today())}</section>
    <section class="card stack"><span class="label">Split with</span>
      <div class="chips">${chipF('fsMe', '', d.me !== false, 'Me')}${choices.map((p) => chipF('fsPerson', p.key, on(p.key), p.name)).join('')}${d.finding ? '' : chipF('fsSomeone', '', false, '+ Someone else')}</div>
      ${d.finding ? finderF(io) : ''}
      <div class="chips">${chipF('fsSplit', 'even', fc.splitOf(d) === 'even', 'Split evenly')}${chipF('fsSplit', 'people', fc.splitOf(d) === 'people', 'Split by people')}${chipF('fsSplit', 'amounts', fc.splitOf(d) === 'amounts', 'Different amounts')}</div>
      ${fc.splitOf(d) === 'people' ? `<div><span class="label">Kids count as</span><div class="chips">${famv.KID_SHARES.map((k) => chipF('fsKids', String(k.v), famv.cleanKidShare(d.kidShare) === k.v, k.label)).join('')}</div></div>` : ''}
      <div id="fsSplit" class="stack" style="gap:0">${splitHtml(io)}</div></section>
    <section class="card stack"><span class="label">Was this from your second tithe?</span>${tithe}
      ${msgF(s.fMsg)}</section>
    ${d.asking ? `<section class="card note stack"><span>Also remove the ${escF(usdF(exp?.amount || 0))} second tithe expense?</span>
      <button class="btn" data-act="fsRemoveDo" data-v="both">Remove both</button><button class="btn2" data-act="fsRemoveDo" data-v="keep">Keep the expense</button><button class="btn2" data-act="fsRemoveNo">Cancel</button></section>`
    : `<button class="btn main" data-act="fsSave">Save</button>
    <button class="btn2" data-act="${d.back ? 'fDayBack' : 'fShared'}">Cancel</button>
    ${d.id ? '<button class="btn2" data-act="fsRemove">Remove</button>' : ''}`}</main>`;
}
export function backHtml(io) {
  const s = io.st, d = s.fBack;
  if (!d) return '<main class="screen"></main>';
  const envs = io.titheCash();
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escF(d.name)} owes ${escF(usdF(d.owed))}</strong></p><p class="muted" style="margin:0">For ${escF(d.what)}</p>
      ${dayF('When?', 'on', d.on, io.today())}
      ${fieldF('How much?', 'amount', d.amount, ' inputmode="decimal"')}</section>
    <section class="card stack"><span class="label">Put it back with your second tithe?</span>
      <div class="stack" style="gap:0.5rem">${envs.map((e) => chipF('fbTo', 'cash:' + e.id, d.to === 'cash' && d.env === e.id, `Into ${e.name}`)).join('')}
        ${chipF('fbTo', 'account', d.to === 'account', 'It went to my second tithe account')}
        ${chipF('fbTo', 'own', d.to === 'own', 'No, it’s my own money')}</div>
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fbSave">Save</button>
    <section class="card stack"><span class="label">Paying it yourself?</span><p style="margin:0">Then ${escF(d.name)} won’t owe you ${escF(usdF(d.owed))} any more.</p><button class="btn2" data-act="fbCover">I’ll cover it</button>
      ${d.parts?.length > 1 ? (() => { const left = d.parts.filter((x) => !d.covered.includes(x.id)), some = fc.coverSome(d.parts, d.some, d.owed);
        return `<span class="label">Or just some of them</span><div class="chips">${left.map((x) => `<button class="chip" data-act="fbSome" data-v="${escF(x.id)}" aria-pressed="${d.some.includes(x.id)}">${escF(x.name)} ${escF(usdF(x.amount))}</button>`).join('')}</div>
        ${some.error ? '<p class="muted small" style="margin:0">Pick the ones you’re paying for. The rest still owe you.</p>' : `<button class="btn2" data-act="fbCoverSome">I’ll cover ${escF(usdF(some.amount))} for ${escF(some.names)}</button>`}`; })() : ''}</section>
    <button class="btn2" data-act="fShared">Cancel</button></main>`;
}
export const giftTitle = (io) => (io.st.fGift?.id ? 'Change it' : 'Someone paid for something');
export function giftHtml(io) {
  const s = io.st, d = s.fGift;
  if (!d) return '<main class="screen"></main>';
  const choices = peopleChoices(io, d.year, d.key ? [{ key: d.key, who: d.who, name: d.name }] : []);
  return `<main class="screen">
    <section class="card stack"><span class="label">Who paid?</span>
      <div class="chips">${choices.map((p) => chipF('fgPerson', p.key, d.key === p.key, p.name)).join('')}${d.finding ? '' : chipF('fgSomeone', '', false, '+ Someone else')}</div>
      ${d.finding ? finderF(io) : ''}</section>
    <section class="card stack">
      ${fieldF('What for?', 'what', d.what, ' placeholder="For example Dinner at the Crab Shack" maxlength="80"')}
      ${fieldF('How much? (optional)', 'amount', d.amount, ' inputmode="decimal" placeholder="For example 64"')}
      ${dayF('On', 'on', d.on, io.today())}
      ${noteF(d.note)}
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fgSave">Save</button>
    <button class="btn2" data-act="${d.back ? 'fDayBack' : 'fShared'}">Cancel</button>
    ${d.id ? '<button class="btn2" data-act="fgRemove">Remove</button>' : ''}</main>`;
}

// Paid them back (Jen, Dec 2): when, and whether it came from her second tithe.
export function giftPayHtml(io) {
  const s = io.st, d = s.fGiftPay;
  if (!d) return '<main class="screen"></main>';
  const cats = io.feastCats(d.year), envs = io.titheCash();
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>You owe ${escF(d.name)} ${escF(usdF(d.amount))}</strong></p><p class="muted" style="margin:0">For ${escF(d.what)}</p>
      ${dayF('When did you pay them back?', 'on', d.on, io.today())}</section>
    <section class="card stack"><span class="label">Was this from your second tithe?</span>
      ${!io.titheReady() ? '<p class="muted small" style="margin:0">Once you start Tithes, you can count it as a second tithe expense here too.</p>'
        : `<div class="chips">${chipF('fpTithe', '', !d.tithe, 'No')}${chipF('fpTithe', '1', d.tithe, 'Yes, add it as a Feast expense')}</div>
      ${d.tithe ? `<div><span class="label">Which part of the Feast budget?</span><div class="chips">${cats.map((c) => chipF('fpCat', c.id, d.catId === c.id, c.name)).join('')}</div></div>${offeringHtml(cats, d.catId, d.hd, 'fpHd')}
        ${envs.length ? `<div><span class="label">Paid with</span><div class="chips">${chipF('fpEnv', '', !d.env, 'Not cash')}${envs.map((e) => chipF('fpEnv', e.id, d.env === e.id, e.name)).join('')}</div></div>` : ''}` : ''}`}
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fgPaySave">Save</button>
    <button class="btn2" data-act="fShared">Cancel</button></main>`;
}

// ---------- Past Feasts ----------
export function pastHtml(io) {
  const cx = feastCx(io), years = fc.pastYears(cx.all, cx.nowYear), add = fc.addableYears(cx.all, cx.nowYear);
  return `<main class="screen">
    <section class="card">${years.length ? years.map((y) => `<button class="evrow" data-act="feastOpen" data-y="${y}"><span class="what">${escF(fc.pastLine(y, cx.trips, cx.allStays))}</span>${chevF()}</button>`).join('')
      : '<p class="muted" style="margin:0">Each Feast you plan here shows up in this list once it’s over.</p>'}</section>
    ${cx.canEdit && add.length ? `<section class="card stack"><p class="label" style="margin:0">Add an earlier Feast</p><span class="muted small">To remember where you went and where you stayed.</span>
      <div class="chips">${add.map((y) => `<button class="chip" data-act="fAddYear" data-y="${y}">${y}</button>`).join('')}</div></section>` : ''}
  </main>`;
}

// ---------- typing ----------
export function feastInput(e, io) {
  const t = e.target, k = t.dataset?.ff, s = io.st;
  if (!k) return false;
  if (plannerInput(e, io)) return true; // the daily planner (0.60.0)
  if (svcInput(e, io)) return true; // the Feast's services (0.61.0)
  if (journalInput(e, io)) return true; // the journal (0.62.0)
  if (k === 'feastSite') { s.fSite = t.value; return true; }
  if (k === 'wentOn') { if (s.fWent) s.fWent.on = t.value; return true; }
  if (k === 'ateWho' || k === 'ateWhat') { const a = s.fPlace?.ate?.[Number(t.dataset.i)]; if (a) a[k === 'ateWho' ? 'who' : 'what'] = t.value; return true; }
  if (k === 'itemName') { const it = s.fPlace?.items?.[Number(t.dataset.i)]; if (it) it.name = t.value; return true; }
  if (k === 'find') { s.fFind = t.value; const box = globalThis.document?.getElementById('fWhoList'); if (box) box.innerHTML = whoListHtml(io); return true; }
  if (s.screen === 'feastSharedEdit' && s.fShared && (k === 'share' || k === 'amount')) {
    if (k === 'share') s.fShared.amounts[t.dataset.k] = t.value; else s.fShared.amount = t.value;
    // The split under it follows her typing; the box she's in is left alone.
    const doc = globalThis.document;
    if (k === 'amount' && fc.splitOf(s.fShared) !== 'amounts') { const box = doc?.getElementById('fsSplit'); if (box) box.innerHTML = splitHtml(io); }
    if (k === 'share' || fc.splitOf(s.fShared) === 'amounts') { const all = [...(s.fShared.me !== false ? ['me'] : []), ...s.fShared.people.map((p) => fc.personKey(p))]; const el = doc?.getElementById('fsLeft'); const left = fc.sharesLeftText(Number(String(s.fShared.amount || '').replace(/[$,\s]/g, '')) || 0, all.map((x) => s.fShared.amounts[x])); if (el) { el.textContent = left || 'Adds up.'; el.className = `${left ? 'muted' : 'ok'} small`; } }
    return true;
  }
  if (s.screen === 'feastPlace' && s.fPlace && (k === 'costAdult' || k === 'costKid')) {
    s.fPlace[k] = t.value;
    const el = globalThis.document?.getElementById('fGoingLine'); if (el) el.textContent = fc.goingLine(s.fPlace, goingF(io, s.fPlace.year).group);
    return true;
  }
  // Log Feast expense (0.59.0).
  if (s.fLog && ['newName', 'newCat', 'flDate', 'flNote'].includes(k)) { s.fLog[{ flDate: 'date', flNote: 'note' }[k] || k] = t.value; return true; }
  // The form on screen (another one left open behind Back keeps what it had).
  const form = { feastStay: s.fStay, feastPlace: s.fPlace, feastHow: s.fPlace, feastFriend: s.fFriend, feastSharedEdit: s.fShared, feastBack: s.fBack, feastGift: s.fGift, feastGiftPay: s.fGiftPay }[s.screen];
  if (!form) return false;
  form[k] = t.value;
  return true;
}

export const feastTapNames = ['holyDay', 'feastOpen', 'feastMoney', 'feastPast', 'fBack', 'fSite', 'fSiteSave', 'fSiteClear', 'fStays', 'fStayNew', 'fStayOpen', 'fStayBooked', 'fStayCal', 'fStaySave', 'fStayRemove',
  'fEat', 'fDo', 'fPlaceNew', 'fPlaceOpen', 'fPlaceDay', 'fPlaceWent', 'fPlaceSave', 'fPlaceBack', 'fPlaceRemove', 'fWent', 'fWentSave', 'fWentNo', 'fWentFold', 'fCopyLast',
  'fPlaceCat', 'fStarsThem', 'fStarsUs', 'fAteAdd', 'fAteRemove', 'fItemAdd', 'fItemRemove', 'fItemDay', 'fFilter', 'fFilterClear', 'fSort', 'fGoing', 'fAteFam', 'fFriendFam',
  'fShared', 'fsNew', 'fsOpen', 'fsMe', 'fsPerson', 'fsSomeone', 'fsWho', 'fsWhoNew', 'fsSplit', 'fsKids', 'fsTithe', 'fsCat', 'fsHd', 'fsEnv', 'fsSave', 'fsRemove', 'fsRemoveDo', 'fsRemoveNo', 'fsFold',
  'fbNew', 'fbTo', 'fbSave', 'fbCover', 'fbSome', 'fbCoverSome', 'fbUndo', 'fgRepay', 'fgPay', 'fpTithe', 'fpCat', 'fpHd', 'fpEnv', 'fgPaySave', 'fgUnpay', 'fgNew', 'fgOpen', 'fgPerson', 'fgSomeone', 'fgWho', 'fgWhoNew', 'fgSave', 'fgRemove',
  'fFriends', 'fFriendNew', 'fFriendOpen', 'fWho', 'fWhoNew', 'fWhoClear', 'fFriendSite', 'fFriendSave', 'fFriendRemove', 'fAddYear'];
// The taps that change her information (a helper's phone that's only looking can't).
export const feastEditTaps = ['fSite', 'fSiteSave', 'fSiteClear', 'fStayNew', 'fStayOpen', 'fStaySave', 'fStayRemove', 'fPlaceNew', 'fPlaceSave', 'fPlaceRemove', 'fWent', 'fWentSave', 'fCopyLast', 'fFriendNew', 'fFriendSave', 'fFriendRemove', 'fWhoNew', 'fAddYear', 'fGoing', 'fFriendFam',
  'fsNew', 'fsOpen', 'fsSave', 'fsRemove', 'fsRemoveDo', 'fsWhoNew', 'fbNew', 'fbSave', 'fbCover', 'fbCoverSome', 'fbUndo', 'fgRepay', 'fgPay', 'fgPaySave', 'fgUnpay', 'fgNew', 'fgOpen', 'fgSave', 'fgRemove', 'fgWhoNew'];

// ---------- one tap ----------
export async function feastAct(act, d, io) {
  const s = io.st, cx = () => feastCx(io), msg = (m) => { s.fMsg = m; io.render(); return true; };
  const year = () => s.feastYear || fc.feastYearNow(io.today());
  const recOf = (list, id) => list.find((r) => r.id === id);
  switch (act) {
    case 'holyDay': io.openDay(d.d); return true;
    case 'feastOpen': s.feastYear = Number(d.y) || 0; s.fMsg = ''; io.go('feast'); return true;
    case 'feastMoney': s.feastYear = 0; s.fMsg = ''; io.go('feastMoney'); return true;
    case 'feastPast': io.go('feastPast'); return true;
    case 'fBack': s.fMsg = ''; io.go('feast'); return true;
    // ---- the site ----
    case 'fSite': { const t = cx().trip; s.fSite = t?.data.site || ''; s.fSiteHad = !!t?.data.site; s.fMsg = ''; io.go('feastSite'); return true; }
    case 'fSiteSave': case 'fSiteClear': {
      const site = act === 'fSiteClear' ? '' : fc.cleanSite(s.fSite);
      if (act === 'fSiteSave' && !site) return msg('Type the site, like Panama City Beach, Florida.');
      const y = year(), was = cx().trip;
      await io.save('feast_trips', fc.feastTripId(y), { ...(was?.data || {}), year: y, site });
      s.fMsg = ''; io.go('feast');
      io.toast(site ? `Your Feast site: ${site}.` : 'Feast site cleared.');
      return true;
    }
    // ---- where she's staying ----
    case 'fStays': if (d.y) s.feastYear = Number(d.y); s.fStay = null; s.fMsg = ''; io.go('feastStays'); return true;
    case 'fStayNew': { const f = fc.feastDays(year()); s.fStay = { id: null, name: '', address: '', phone: '', checkIn: f?.start || '', checkOut: f ? addDayF(f.end) : '', confirm: '', cost: '', booked: false, note: '', onCal: false }; s.fMsg = ''; io.go('feastStay'); return true; }
    case 'fStayOpen': { const r = recOf(io.stays(), d.id); if (!r) return true; s.fStayAsk = false; s.fStay = { ...r.data, id: r.id, cost: r.data.cost ?? '' }; io.started?.(s.fStay); s.fMsg = ''; io.go('feastStay'); return true; }
    case 'fStayBooked': s.fStay.booked = !!d.v; io.render(); return true;
    case 'fStayCal': s.fStay.onCal = !!d.v; io.render(); return true;
    case 'fStaySave': {
      const f = s.fStay, r = fc.cleanStay(f, f.year || year());
      if (r.error) return msg(r.error);
      await io.save('feast_stays', f.id, r.data, f);
      s.fStay = null; s.fMsg = ''; io.go('feastStays'); io.toast(`Saved ${r.data.name}.`); return true;
    }
    case 'fStayRemove': {
      const f = s.fStay, was = f?.id && recOf(io.stays(), f.id);
      if (!was) return true;
      // Paid for it saved expenses for it (0.59.0): ask about them first.
      if (io.money(was.data.year).expenses.some((r) => r.data.stay === was.id)) { s.fStayAsk = true; io.render(); return true; }
      await io.remove('feast_stays', was.id);
      s.fStay = null; io.go('feastStays');
      io.undo(`Removed ${was.data.name}.`, async () => { await io.save('feast_stays', was.id, was.data); io.render(); });
      return true;
    }
    // ---- places to eat and things to do ----
    case 'fEat': case 'fDo': s.feastKind = act === 'fDo' ? 'do' : 'eat'; s.fWent = null; s.fShowWent = false; s.fFilter = null; io.go('feastPlaces'); return true;
    case 'fPlaceNew': s.fPlace = { id: null, year: year(), kind: s.feastKind === 'do' ? 'do' : 'eat', name: '', cat: '', costAdult: '', costKid: '', items: [], starsThem: null, starsUs: null, ate: [], where: '', link: '', note: '', day: '', went: '' }; s.fMsg = ''; io.go('feastPlace'); return true;
    case 'fPlaceOpen': { const r = recOf(io.places(), d.id); if (!r) return true; s.fPlace = { ...r.data, id: r.id, cat: r.data.cat || '', costAdult: r.data.costAdult ?? '', costKid: r.data.costKid ?? '', items: (r.data.items || []).map((it) => ({ name: it.name, days: [...(it.days || [])] })), starsThem: r.data.starsThem ?? null, starsUs: r.data.starsUs ?? null, ate: (r.data.ate || []).map((a) => ({ ...a })) }; io.started?.(s.fPlace); s.fMsg = ''; io.go('feastPlace'); return true; }
    case 'fPlaceCat': s.fPlace.cat = String(s.fPlace.cat || '').trim().toLowerCase() === d.v.toLowerCase() ? '' : d.v; io.render(); return true;
    case 'fItemAdd': {
      const items = (s.fPlace.items ||= []);
      if (items.length >= fc.MAX_ITEMS) return msg(`That’s ${fc.MAX_ITEMS}, the most one place can have.`);
      items.push({ name: d.v || '', days: [] }); io.render();
      if (!d.v) globalThis.document?.querySelector(`[data-ff="itemName"][data-i="${items.length - 1}"]`)?.focus();
      return true;
    }
    case 'fStarsThem': case 'fStarsUs': { const k = act === 'fStarsUs' ? 'starsUs' : 'starsThem', n = Number(d.v); s.fPlace[k] = Math.round(s.fPlace[k] || 0) === n ? null : n; io.render(); return true; }
    case 'fAteAdd': {
      const ate = (s.fPlace.ate ||= []);
      if (ate.length >= 20) return true;
      ate.push({ who: d.v || '', what: '' }); io.render();
      globalThis.document?.querySelector(`[data-ff="${d.v ? 'ateWhat' : 'ateWho'}"][data-i="${ate.length - 1}"]`)?.focus();
      return true;
    }
    case 'fAteFam': {
      const ate = (s.fPlace.ate ||= []), have = new Set(ate.map((a) => a.who.trim().toLowerCase()));
      for (const m of membersF(io, 'f:' + d.v, s.fPlace.year)) if (ate.length < 20 && !have.has(m.name.toLowerCase())) ate.push({ who: m.name, what: '' });
      io.render(); return true;
    }
    case 'fGoing': {
      const y = year(), trip = fc.tripOf(io.trips(), y), going = fc.toggleGoing(fc.goingOf(trip, io.families?.() || []), d.v);
      await io.save('feast_trips', fc.feastTripId(y), { ...(trip?.data || { site: '' }), year: y, going });
      io.render(); return true;
    }
    case 'fAteRemove': s.fPlace.ate.splice(Number(d.i), 1); io.render(); return true;
    case 'fItemRemove': s.fPlace.items.splice(Number(d.i), 1); io.render(); return true;
    case 'fItemDay': {
      const it = s.fPlace.items[Number(d.i)];
      if (!it) return true;
      if (d.v === '') it.days = [];
      else { const n = Number(d.v); it.days = it.days.includes(n) ? it.days.filter((x) => x !== n) : [...it.days, n].sort((a, b) => a - b); if (it.days.length === 7) it.days = []; }
      io.render(); return true;
    }
    case 'fFilter': { const f = (s.fFilter ||= {}); f[d.i] = d.v === '' || String(f[d.i] ?? '').toLowerCase() === d.v.toLowerCase() ? '' : d.v; io.render(); return true; }
    case 'fFilterClear': s.fFilter = { sort: s.fFilter?.sort || 'day' }; io.render(); return true;
    case 'fSort': (s.fFilter ||= {}).sort = d.v; io.render(); return true;
    case 'fPlaceDay': s.fPlace.day = d.v; io.render(); return true;
    case 'fPlaceWent': s.fPlace.went = d.v ? s.fPlace.went || io.today() : ''; io.render(); return true;
    case 'fPlaceBack': s.fPlace = null; s.fMsg = ''; io.go('feastPlaces'); return true;
    case 'fPlaceSave': {
      const f = s.fPlace, r = fc.cleanPlace(f, f.year, io.today());
      if (r.error) return msg(r.error);
      await io.save('feast_places', f.id, r.data, f);
      s.fPlace = null; s.fMsg = ''; io.go('feastPlaces'); io.toast(`Saved ${r.data.name}.`); return true;
    }
    case 'fPlaceRemove': {
      const f = s.fPlace, was = f?.id && recOf(io.places(), f.id);
      if (!was) return true;
      await io.remove('feast_places', was.id);
      s.fPlace = null; io.go('feastPlaces');
      io.undo(`Removed ${was.data.name}.`, async () => { await io.save('feast_places', was.id, was.data); io.render(); });
      return true;
    }
    case 'fWent': s.fWent = { id: d.id, on: io.today() }; io.render(); return true;
    case 'fWentNo': s.fWent = null; io.render(); return true;
    case 'fWentSave': {
      const r = recOf(io.places(), s.fWent?.id), on = s.fWent?.on;
      if (!r) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(on || '') || on > io.today()) return msg('Pick the day you went. It can’t be after today.');
      const was = r.data;
      await io.save('feast_places', r.id, { ...was, went: on });
      s.fWent = null; s.fMsg = '';
      io.undo(`${was.name}: went ${mdy(on)}.`, async () => { await io.save('feast_places', r.id, was); io.render(); });
      io.render(); return true;
    }
    case 'fWentFold': s.fShowWent = !s.fShowWent; io.render(); return true;
    case 'fCopyLast': {
      const c = cx(), k = s.feastKind === 'do' ? 'do' : 'eat', list = k === 'do' ? c.todo : c.eat;
      const left = fc.leftFrom(c.places, c.year).filter((r) => r.data.kind === k && !list.todo.concat(list.went).some((x) => x.data.name === r.data.name));
      const ids = [];
      for (const r of left) ids.push(await io.save('feast_places', null, { ...r.data, year: c.year, day: '', went: '' }));
      io.undo(`Added ${left.length} from ${c.year - 1}.`, async () => { for (const id of ids) await io.remove('feast_places', id); io.render(); });
      io.render(); return true;
    }
    // ---- friends going ----
    case 'fFriends': s.fFriend = null; s.fMsg = ''; s.fFamMsg = ''; io.go('feastFriends'); return true;
    case 'fFriendFam': {
      const y = year(), f = (io.families?.() || []).find((x) => x.id === d.v);
      if (!f) return true;
      const have = new Set(io.friends().filter((r) => r.data.year === y).map((r) => fc.friendRef(r.data)).filter(Boolean));
      const add = membersF(io, 'f:' + f.id, y).filter((m) => !have.has(m.id)), ids = [];
      s.fFamMsg = add.length ? '' : `Everyone in ${f.data.name} is on the list already.`;
      for (const m of add) ids.push(await io.save('feast_friends', null, { year: y, personId: m.id, name: m.name, site: '', note: '' }));
      if (ids.length) io.undo(`Added ${ids.length} from ${f.data.name}.`, async () => { for (const id of ids) await io.remove('feast_friends', id); io.render(); });
      io.render(); return true;
    }
    case 'fFriendNew': s.fFriend = { id: null, year: year(), personId: null, name: '', sameSite: true, site: '', note: '' }; s.fFind = ''; s.fWhoFor = 'friend'; s.fMsg = ''; io.go('feastFriend'); return true;
    case 'fFriendOpen': { const r = recOf(io.friends(), d.id); if (!r) return true; s.fFriend = { ...r.data, personId: fc.friendRef(r.data), id: r.id, sameSite: !r.data.site }; io.started?.(s.fFriend); s.fWhoFor = 'friend'; s.fMsg = ''; io.go('feastFriend'); return true; }
    case 'fWho': { const p = io.people().find((x) => x.id === d.id); if (!p) return true; Object.assign(s.fFriend, { personId: p.id, name: p.name }); s.fFind = ''; s.fMsg = ''; io.render(); return true; }
    case 'fWhoNew': {
      const name = String(s.fFind || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (!name) return true;
      const id = await io.addPerson(name);
      Object.assign(s.fFriend, { personId: id, name }); s.fFind = ''; s.fMsg = '';
      io.toast(`${name} is in People.`); io.render(); return true;
    }
    case 'fWhoClear': Object.assign(s.fFriend, { personId: null, name: '' }); io.render(); return true;
    case 'fFriendSite': s.fFriend.sameSite = !!d.v; io.render(); return true;
    case 'fFriendSave': {
      const f = s.fFriend, r = fc.cleanFriend(f, f.year);
      if (r.error) return msg(r.error);
      if (f.sameSite === false && !r.data.site) return msg('Type their site, or pick Same as me.');
      await io.save('feast_friends', f.id, r.data, f);
      s.fFriend = null; s.fMsg = ''; io.go('feastFriends'); return true;
    }
    case 'fFriendRemove': {
      const f = s.fFriend, was = f?.id && recOf(io.friends(), f.id);
      if (!was) return true;
      await io.remove('feast_friends', was.id);
      s.fFriend = null; io.go('feastFriends');
      io.undo(`Removed ${(fc.friendRef(was.data) && io.contactName(fc.friendRef(was.data))) || was.data.name} from Friends going.`, async () => { await io.save('feast_friends', was.id, was.data); io.render(); });
      return true;
    }
    // ---- shared costs (H2) ----
    case 'fShared': s.fShared = null; s.fBack = null; s.fGift = null; s.fMsg = ''; io.go('feastShared'); return true;
    case 'fsFold': s.fsShowDone = !s.fsShowDone; io.render(); return true;
    case 'fsNew': { const y = year(), people = fc.feastPeople(io.trips(), y).map((k) => ({ key: k, who: fc.keyWho(k), name: nameOfF(io, k) }));
      s.fShared = { id: null, year: y, what: '', amount: '', paidOn: io.today(), people, me: true, split: 'even', kidShare: 1, amounts: {}, tithe: false, catId: '', env: '', titheExpense: null };
      s.fFind = ''; s.fWhoFor = 'shared'; s.fMsg = ''; io.go('feastSharedEdit'); return true; }
    case 'fsOpen': { const r = recOf(io.shared(), d.id); if (!r) return true; const x = r.data;
      s.fShared = { id: r.id, year: x.year, what: x.what, amount: String(x.amount), paidOn: x.paidOn, people: x.shares.filter((p) => !p.me).map((p) => ({ key: p.key, who: p.who, name: p.name })), me: x.shares.some((p) => p.me), split: fc.splitOf(x), kidShare: x.kidShare ?? 1,
        amounts: Object.fromEntries(x.shares.map((p) => [p.key, String(p.amount)])), tithe: false, catId: '', env: '', titheExpense: x.titheExpense || null }; io.started?.(s.fShared);
      s.fFind = ''; s.fWhoFor = 'shared'; s.fMsg = ''; io.go('feastSharedEdit'); return true; }
    case 'fsMe': s.fShared.me = s.fShared.me === false; io.render(); return true;
    case 'fsPerson': { const f = s.fShared, has = f.people.some((p) => fc.personKey(p) === d.v);
      f.people = has ? f.people.filter((p) => fc.personKey(p) !== d.v) : [...f.people, { key: d.v, who: fc.keyWho(d.v), name: nameOfF(io, d.v) }]; io.render(); return true; }
    case 'fsSomeone': s.fShared.finding = true; s.fFind = ''; s.fWhoFor = 'shared'; io.render(); globalThis.document?.getElementById('fFindText')?.focus(); return true;
    case 'fgSomeone': s.fGift.finding = true; s.fFind = ''; s.fWhoFor = 'gift'; io.render(); globalThis.document?.getElementById('fFindText')?.focus(); return true;
    case 'fsWho': case 'fsWhoNew': case 'fgWho': case 'fgWhoNew': {
      let id = d.id, name;
      if (act.endsWith('New')) { name = String(s.fFind || '').trim().replace(/\s+/g, ' ').slice(0, 80); if (!name) return true; id = await io.addPerson(name); io.toast(`${name} is in People.`); }
      else name = io.people().find((x) => x.id === id)?.name;
      if (!id) return true;
      if (act.startsWith('fs')) { const f = s.fShared; if (!f.people.some((p) => fc.personKey(p) === id)) f.people.push({ key: id, who: id, name }); f.finding = false; }
      else Object.assign(s.fGift, { key: id, who: id, name, finding: false });
      s.fFind = ''; s.fMsg = ''; io.render(); return true;
    }
    case 'fsSplit': { const f = s.fShared; f.split = d.v;
      if (d.v === 'amounts') { const keys = linesF(io, f).map((x) => x.key), each = fc.splitEven(amtF(f.amount), keys); for (const k of keys) if (f.amounts[k] == null || f.amounts[k] === '') f.amounts[k] = each[k] ? String(each[k]) : ''; }
      io.render(); return true; }
    case 'fsKids': s.fShared.kidShare = Number(d.v); io.render(); return true;
    case 'fsTithe': { const f = s.fShared; f.tithe = !!d.v;
      if (f.tithe && !f.catId) { const cats = io.feastCats(f.year), stays = io.stays().filter((r) => r.data.year === f.year).map((r) => r.data.name.toLowerCase());
        const lodging = /hotel|motel|\binn\b|condo|cabin|lodg|resort|airbnb|vrbo|rental/i.test(f.what) || stays.some((n) => n && String(f.what).toLowerCase().includes(n));
        f.catId = (lodging && cats.find((c) => c.id === 'lodging')?.id) || cats[0]?.id || ''; }
      io.render(); return true; }
    case 'fsCat': s.fShared.catId = d.v; io.render(); return true;
    case 'fsHd': s.fShared.hd = d.v; io.render(); return true;
    case 'fsEnv': s.fShared.env = d.v; io.render(); return true;
    case 'fsSave': {
      const f = s.fShared, r = fc.cleanShared(f, f.year, io.today(), (k) => headsF(io, k, f.year));
      if (r.error) return msg(r.error);
      const linked = f.titheExpense && io.titheExpense(f.titheExpense);
      let expId = linked ? f.titheExpense : null;
      if (!linked && f.tithe) {
        const e = await io.addTitheExpense({ date: r.data.paidOn, holyDayId: `${f.year}-tabernacles`, catId: f.catId, hd: f.hd, amount: String(r.data.amount), note: r.data.what, env: f.env || '', place: f.place || null, plan: f.plan || null });
        if (e.error) return msg(e.error);
        expId = e.id;
      }
      r.data.titheExpense = expId;
      const was = f.id && recOf(io.shared(), f.id);
      const id = await io.save('feast_shared', f.id, r.data, f);
      // Her Feast people for the year: whoever she splits with, remembered for next year.
      const trip = fc.tripOf(io.trips(), f.year), had = fc.feastPeople(io.trips(), f.year), keys = r.data.shares.filter((x) => !x.me).map((x) => x.key);
      const people = [...had, ...keys.filter((k) => !had.includes(k))];
      if (!trip?.data.people || people.length !== trip.data.people.length) await io.save('feast_trips', fc.feastTripId(f.year), { ...(trip?.data || { site: '' }), year: f.year, people });
      const madeExp = expId && !linked;
      s.fShared = null; s.fMsg = ''; io.go(f.back || 'feastShared'); // back to the day's plan when it came from there (0.60.0)
      const owe = r.data.shares.filter((x) => !x.me);
      io.undo(`Saved ${r.data.what}.${owe.length && r.data.split === 'even' ? ` ${owe.length === 1 ? `${nameOfF(io, owe[0].key, owe[0].name)} owes` : 'Each owes'} you ${usdF(owe[0].amount)}.` : ''}${madeExp ? ' Added to your second tithe.' : ''}`,
        async () => { if (was) await io.save('feast_shared', was.id, was.data); else await io.remove('feast_shared', id); if (madeExp) await io.removeTitheExpense(expId); io.render(); });
      return true;
    }
    case 'fsRemove': { const f = s.fShared; if (f.titheExpense && io.titheExpense(f.titheExpense)) { f.asking = true; io.render(); return true; } return feastAct('fsRemoveDo', { v: 'keep' }, io); }
    case 'fsRemoveNo': s.fShared.asking = false; io.render(); return true;
    case 'fsRemoveDo': {
      const f = s.fShared, was = f?.id && recOf(io.shared(), f.id);
      if (!was) return true;
      const backs = io.backs().filter((b) => b.data.shared === was.id);
      await io.remove('feast_shared', was.id);
      for (const b of backs) await io.remove('feast_backs', b.id);
      const expBack = d.v === 'both' && was.data.titheExpense ? await io.removeTitheExpense(was.data.titheExpense) : null;
      s.fShared = null; io.go('feastShared');
      io.undo(`Removed ${was.data.what}.${expBack ? ' Its second tithe expense too.' : ''}`, async () => { await io.save('feast_shared', was.id, was.data); for (const b of backs) await io.save('feast_backs', b.id, b.data); if (expBack) await expBack(); io.render(); });
      return true;
    }
    case 'fbNew': {
      const r = recOf(io.shared(), d.id), p = r && fc.sharedOwed(r, io.backs()).find((x) => x.key === d.k);
      if (!p) return true;
      const env = io.titheCash()[0], linked = r.data.titheExpense && io.titheExpense(r.data.titheExpense);
      const covered = fc.coveredMembers(io.backs(), r.id, p.key), parts = p.key.startsWith('f:') ? fc.memberParts(p.share, membersF(io, p.key, r.data.year), fc.splitOf(r.data), r.data.kidShare ?? 1) : [];
      s.fBack = { shared: r.id, key: p.key, name: nameOfF(io, p.key, p.name), what: r.data.what, owed: p.owed, amount: String(p.owed), parts, covered, some: [], on: io.today(), to: linked ? (env ? 'cash' : 'account') : 'own', env: linked && env ? env.id : '' };
      s.fMsg = ''; io.go('feastBack'); return true;
    }
    case 'fbTo': { const [to, env] = d.v.split(':'); Object.assign(s.fBack, { to, env: env || '' }); io.render(); return true; }
    case 'fbSave': {
      const b = s.fBack, r = fc.cleanBack(b, b.owed, io.today());
      if (r.error) return msg(r.error);
      const data = { shared: b.shared, key: b.key, name: b.name, ...r.data };
      const id = await io.save('feast_backs', null, data);
      const env = data.to === 'cash' ? io.titheCash().find((e) => e.id === data.env) : null;
      if (env) await io.cashIn(env.id, { date: data.on, amount: data.amount, note: `${b.name}, ${b.what}`.slice(0, 60) }, 'fb-' + id);
      s.fBack = null; s.fMsg = ''; io.go('feastShared');
      io.undo(`${b.name} paid you back ${usdF(data.amount)}.${env ? ` Added to ${env.name}.` : ''}`, async () => { await io.remove('feast_backs', id); if (env) await io.cashDrop('fb-' + id); io.render(); });
      return true;
    }
    case 'fbCover': {
      const b = s.fBack, data = { shared: b.shared, ...fc.coverBack(b, io.today()) };
      const id = await io.save('feast_backs', null, data);
      s.fBack = null; s.fMsg = ''; io.go('feastShared');
      io.undo(`You’re covering ${usdF(data.amount)} for ${b.name}.`, async () => { await io.remove('feast_backs', id); io.render(); });
      return true;
    }
    case 'fbSome': { const b = s.fBack; b.some = b.some.includes(d.v) ? b.some.filter((x) => x !== d.v) : [...b.some, d.v]; io.render(); return true; }
    case 'fbCoverSome': {
      const b = s.fBack, part = fc.coverSome(b.parts, b.some, b.owed);
      if (part.error) return msg(part.error);
      const data = { shared: b.shared, ...fc.coverBack(b, io.today(), part) };
      const id = await io.save('feast_backs', null, data);
      s.fBack = null; s.fMsg = ''; io.go('feastShared');
      io.undo(`You’re covering ${usdF(data.amount)} for ${part.names}. The rest of ${b.name} still owes you.`, async () => { await io.remove('feast_backs', id); io.render(); });
      return true;
    }
    case 'fbUndo': {
      const was = recOf(io.backs(), d.id);
      if (!was) return true;
      await io.remove('feast_backs', was.id);
      if (was.data.to === 'covered') { io.undo(`OK. ${was.data.names ? `${was.data.names} (${was.data.name})` : was.data.name} ${was.data.names && was.data.names.includes(' and ') ? 'owe' : 'owes'} you ${usdF(was.data.amount)} again.`, async () => { await io.save('feast_backs', was.id, was.data); io.render(); }); io.render(); return true; }
      const put = was.data.to === 'cash' ? await io.cashDrop('fb-' + was.id) : null;
      io.undo(`OK. ${was.data.name} hasn’t paid that back yet.${put ? ' It came out of your second tithe cash.' : ''}`, async () => { await io.save('feast_backs', was.id, was.data); if (put) await put(); io.render(); });
      io.render(); return true;
    }
    case 'fgNew': { const y = year(), first = fc.feastPeople(io.trips(), y)[0];
      s.fGift = { id: null, year: y, key: first || '', who: first && !first.startsWith('n:') ? first : null, name: first ? nameOfF(io, first) : '', what: '', amount: '', on: io.today(), note: '', finding: false };
      s.fFind = ''; s.fWhoFor = 'gift'; s.fMsg = ''; io.go('feastGift'); return true; }
    case 'fgOpen': { const r = recOf(io.gifts(), d.id); if (!r) return true; s.fGift = { ...r.data, id: r.id, amount: r.data.amount ?? '', finding: false }; io.started?.(s.fGift); s.fFind = ''; s.fWhoFor = 'gift'; s.fMsg = ''; io.go('feastGift'); return true; }
    case 'fgPerson': Object.assign(s.fGift, { key: d.v, who: fc.keyWho(d.v), name: nameOfF(io, d.v) }); io.render(); return true;
    case 'fgSave': {
      const g = s.fGift, r = fc.cleanGift(g, g.year, io.today());
      if (r.error) return msg(r.error);
      await io.save('feast_gifts', g.id, r.data, g);
      s.fGift = null; s.fMsg = ''; io.go(g.back || 'feastShared'); io.toast(`Saved: ${nameOfF(io, r.data.key, r.data.name)} paid for ${r.data.what}.`); return true;
    }
    case 'fgRepay': { const r = recOf(io.gifts(), d.id); if (!r || r.data.paid) return true;
      const data = { ...r.data }; if (d.v) data.repay = true; else { delete data.repay; delete data.paid; }
      await io.save('feast_gifts', r.id, data); io.render(); return true; }
    case 'fgPay': { const r = recOf(io.gifts(), d.id); if (!r) return true;
      s.fGiftPay = { id: r.id, year: r.data.year, name: nameOfF(io, r.data.key, r.data.name), what: r.data.what, amount: r.data.amount, on: io.today(), tithe: false, catId: io.feastCats(r.data.year)[0]?.id || '', env: '' };
      s.fMsg = ''; io.go('feastGiftPay'); return true; }
    case 'fpTithe': s.fGiftPay.tithe = !!d.v; io.render(); return true;
    case 'fpCat': s.fGiftPay.catId = d.v; io.render(); return true;
    case 'fpHd': s.fGiftPay.hd = d.v; io.render(); return true;
    case 'fpEnv': s.fGiftPay.env = d.v; io.render(); return true;
    case 'fgPaySave': {
      const p = s.fGiftPay, r = recOf(io.gifts(), p.id), ok = fc.cleanGiftPaid(p, io.today());
      if (!r) return true;
      if (ok.error) return msg(ok.error);
      let expId = null;
      if (p.tithe && io.titheReady()) {
        const e = await io.addTitheExpense({ date: ok.on, holyDayId: `${p.year}-tabernacles`, catId: p.catId, hd: p.hd, amount: String(p.amount), note: `Paid ${p.name} back: ${p.what}`.slice(0, 80), env: p.env || '' });
        if (e.error) return msg(e.error);
        expId = e.id;
      }
      const was = r.data;
      await io.save('feast_gifts', r.id, { ...was, repay: true, paid: { on: ok.on, titheExpense: expId } });
      s.fGiftPay = null; s.fMsg = ''; io.go('feastShared');
      io.undo(`You paid ${p.name} back ${usdF(p.amount)}.${expId ? ' Added to your second tithe.' : ''}`, async () => { await io.save('feast_gifts', r.id, was); if (expId) await io.removeTitheExpense(expId); io.render(); });
      return true;
    }
    case 'fgUnpay': { const r = recOf(io.gifts(), d.id); if (!r?.data.paid) return true;
      const was = r.data, { paid, ...rest } = was;
      await io.save('feast_gifts', r.id, rest);
      const expBack = paid.titheExpense ? await io.removeTitheExpense(paid.titheExpense) : null;
      io.undo(`OK. You still owe ${nameOfF(io, was.key, was.name)} ${usdF(was.amount)}.${expBack ? ' Its second tithe expense is gone too.' : ''}`, async () => { await io.save('feast_gifts', r.id, was); if (expBack) await expBack(); io.render(); });
      io.render(); return true; }
    case 'fgRemove': {
      const was = s.fGift?.id && recOf(io.gifts(), s.fGift.id);
      if (!was) return true;
      await io.remove('feast_gifts', was.id);
      s.fGift = null; io.go('feastShared');
      io.undo(`Removed ${was.data.what}.`, async () => { await io.save('feast_gifts', was.id, was.data); io.render(); });
      return true;
    }
    // ---- an earlier Feast ----
    case 'fAddYear': {
      const y = Number(d.y);
      if (!fc.tripOf(io.trips(), y)) await io.save('feast_trips', fc.feastTripId(y), { year: y, site: '' });
      s.feastYear = y; io.go('feast'); return true;
    }
    default: return false;
  }
}
const addDayF = (iso, n = 1) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

// ---------- Feast money (version 0.59.0, Jen, Dec 3, docs/TITHES-OVERVIEW-PLAN.md) ----------
// Its own page from the Feast trip's Feast money tile, so it doesn't crowd her the rest of the year.
// More from io:
//   io.money(year) → { ready, held: { accounts: [{ id, name, balance }], cash: [{ id, name, amount }], total } | null,
//     balance, plan (that year's Feast plan), counted (expenses as Tithes counts them), expenses ([{ id, data }], all of them),
//     have (about what she'll have by the Feast, or null), accounts: [{ id, name }], envs: [{ id, name, amount }] }
//   io.addTitheExpense also takes place, stay, paid, acct (core/feast.js, Feast money).
//   io.openAccount(id)  io.openEnvelope(id)  io.openFeastPlan(year)  io.openTithes()
const moneyTileLine = (io, cx, m) => {
  if (!m.ready) return 'Start Tithes to see it here';
  const b = feastBudget(m.plan.feast, m.counted, cx.year), past = cx.today > cx.f.end;
  if (past) return b.planned ? `Spent ${usdF(b.spent)} of ${usdF(b.planned)}` : `Spent ${usdF(b.spent)}`;
  if (fc.feastSeason(cx.year, cx.today)) return `${usdF(Math.round(m.balance))} left${cx.today >= cx.f.start ? ` · day ${fc.dayBudget(m.plan.feast, m.counted, cx.year, cx.today)?.day || fc.feastWhenText(cx.f, cx.today).replace(/^Day (\d+).*/, '$1')}` : ''}`;
  return `Second tithe ${usdF(Math.round(m.balance))} · ${usdF(b.spent)} of ${usdF(b.planned)} spent`;
};
// The categories with no budget that something was spent in: they count in Uncategorized.
const noBudgetF = (b) => { const on = b.none.filter((c) => c.spent); return on.length ? `<p class="muted small" style="margin:0 0 0.4rem">No budget: ${escF(on.map((c) => `${c.name} ${usdF(c.spent)}`).join(' · '))}</p>` : ''; };
// red: past it, with its words somewhere else on the page.
const barF = (label, spent, planned, over, pct, red = over) => `<div class="stack" style="gap:0.3rem;padding:0.4rem 0"><div class="kv" style="border:0;padding:0"><span>${escF(label)}</span><span class="money">${escF(usdF(spent))} of ${escF(usdF(planned))}</span></div>
  <div class="progress${red ? ' over' : ''}"><span style="width:${pct.toFixed(1)}%"></span></div>${over ? `<span class="small" style="color:var(--danger)">Over by ${escF(usdF(over))}</span>` : ''}</div>`;
export const feastMoneyTitle = (io) => `Feast money ${io.st.feastYear || fc.feastYearNow(io.today())}`;
export function feastMoneyHtml(io) {
  const cx = feastCx(io), f = cx.f, m = io.money(cx.year), s = io.st;
  if (!f) return '<main class="screen"><section class="card"><p style="margin:0">That Feast isn’t on the calendar.</p></section></main>';
  if (!m.ready) return `<main class="screen"><section class="card stack"><p style="margin:0">Your Feast money shows here once Tithes is started: your second tithe, your Feast budget and what you spend.</p>
    <button class="btn main" data-act="fmTithes">${icon('tithe', 24)} Go to Tithes</button></section></main>`;
  const now = cx.year === cx.nowYear, b = feastBudget(m.plan.feast, m.counted, cx.year), day = fc.dayBudget(m.plan.feast, m.counted, cx.year, cx.today);
  const h = m.held, cats = io.feastCats(cx.year);
  const second = now ? `<section class="card"><p class="label">Second tithe</p>
      <div class="amount money" style="text-align:left">${escF(usdF(m.balance))}</div>
      ${h ? [...h.accounts.map((a) => `<button class="evrow" data-act="fmAcct" data-id="${escF(a.id)}"><span class="what">${escF(a.name)}<div class="muted small" style="font-weight:400">Second tithe account</div></span><span class="money">${escF(usdF(a.balance))}</span>${chevF()}</button>`),
        ...h.cash.map((e) => `<button class="evrow" data-act="fmEnv" data-id="${escF(e.id)}"><span class="what">${escF(e.name)}<div class="muted small" style="font-weight:400">Second tithe cash</div></span><span class="money">${escF(usdF(e.amount))}</span>${chevF()}</button>`)].join('')
      : '<p class="muted small" style="margin:0">About this much, from what’s recorded.</p>'}</section>` : '';
  const ahead = cx.today < f.start && m.have != null ? ` · about ${usdF(Math.round(m.have))} you’ll have by then` : '';
  const plan = `<section class="card"><p class="label">Feast budget · ${escF(fc.feastDatesText(f))}</p>
      ${day ? `<p style="margin:0 0 0.3rem"><strong>Day ${day.day} of ${day.of}</strong> · ${escF(usdF(day.perDay))} a day left for the rest</p>
        <p class="small" style="margin:0 0 0.3rem;${day.over ? 'color:var(--amber)' : ''}">Food and Entertainment today: ${escF(usdF(day.spent))}${day.over ? `, ${escF(usdF(fromCentsF(day.spent - day.perDay)))} past it` : ` · ${escF(usdF(day.left))} left for today`}</p>` : ''}
      ${b.planned || b.spent ? barF('Whole Feast', b.spent, b.planned, 0, b.pct, b.over) : '<p class="muted" style="margin:0">No Feast budget yet. Tap Change the budget to set how much for lodging, food and the rest.</p>'}
      ${b.over ? `<p class="small" style="margin:0 0 0.4rem;font-weight:700;color:var(--danger)">Over budget by ${escF(usdF(b.over))}</p>` : b.planned ? `<p class="muted small" style="margin:0 0 0.4rem">${Math.round(b.pct)}% used · ${escF(usdF(b.left))} left to spend${escF(ahead)}</p>` : ''}
      ${b.cats.map((c) => barF(c.name, c.spent, c.planned, c.over, c.pct)).join('')}
      ${b.uncat.planned || b.uncat.spent ? barF(b.uncat.name, b.uncat.spent, b.uncat.planned, b.uncat.over, b.uncat.pct) + noBudgetF(b) : ''}
      ${cx.canEdit ? `<button class="btn2" data-act="fmPlan" style="margin-top:0.4rem">Change the budget</button>` : ''}</section>`;
  const owed = cx.owed.total ? `<button class="card evrow" data-act="fShared" style="width:100%"><span class="what"><span class="label" style="display:block;margin:0">Owed to you</span>${escF(usdF(cx.owed.total))} <span class="muted small" style="font-weight:400">(${escF(fc.owedWho(cx.owed))})</span></span>${chevF()}</button>` : '';
  const list = fc.feastExpenses(m.expenses, cx.year), placeName = (id) => { const p = io.places().find((r) => r.id === id); return p ? p.data.name : 'A place (removed)'; };
  const stayName = (id) => io.stays().find((r) => r.id === id)?.data.name || 'Where you stayed (removed)';
  const rows = list.map((r) => { const e = r.data, what = [e.place ? placeName(e.place) : e.stay ? stayName(e.stay) : '', expenseCat(cats, e), fc.paidText(e, m.accounts, m.envs), e.note].filter(Boolean).join(' · ');
    return `<div class="stack" style="gap:0.15rem;padding:0.5rem 0;border-top:1px solid var(--line)"><div class="kv" style="border:0;padding:0"><strong>${escF(shortDate(e.date).slice(0, 9))}</strong><span class="money">${escF(usdF(e.amount))}</span></div>
      <span class="muted small">${escF(what)}</span>${cx.canEdit ? `<button class="link" style="min-height:0;padding:0;align-self:flex-start" data-act="fmDelete" data-id="${escF(r.id)}">Delete</button>` : ''}</div>`; }).join('');
  return `<main class="screen">
    ${cx.canEdit && fc.canLogFeast(cx.year, cx.today) ? `<button class="btn main" data-act="feastLog">${icon('plus', 24)} Log Feast expense</button>` : ''}
    ${second}${plan}${owed}
    <section class="card"><p class="label">Spent at the Feast</p>${rows || '<p class="muted" style="margin:0">Nothing yet. Each Feast expense you log shows here.</p>'}</section>
    <button class="btn2" data-act="fmReport">${icon('print', 20)} Feast report</button></main>`;
}
const fromCentsF = (v) => Math.round(v * 100) / 100;

// ---- Log Feast expense: how much, paid with, what it was for, then save ----
// io.st.fLog: { year, step, pad, paidKey, kind ('eat' | 'do' | 'stay' | 'none'), place, isNew, newName, newCat, stay, catId, hd (an Offering's holy day), offer (from a service's Offering button), date, note, back }
// From the planner (0.60.0): Who paid? first, and nothing to pick for what it was for.
// An Offering from a service (0.70.0) has nothing to pick either.
const logSteps = (x) => (x.offer ? ['amount', 'paid', 'save'] : x.plan ? ['who', 'amount', 'paid', 'save'] : x.stay ? ['amount', 'paid', 'save'] : ['amount', 'paid', 'what', 'save']);
const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
export const feastLogTitle = (io) => (io.st.fLog?.stay ? 'Paid for it' : 'Log Feast expense');
export function feastLogHtml(io) {
  const s = io.st, x = s.fLog;
  if (!x) return '<main class="screen"></main>';
  const m = io.money(x.year), steps = logSteps(x), n = steps.indexOf(x.step) + 1, amt = Number(x.pad || 0);
  const choices = fc.paidChoices(m.accounts, m.envs), pick = choices.find((c) => c.key === x.paidKey) || null;
  const head = `<p class="muted" style="margin:0">Step ${n} of ${steps.length}${x.stay ? ` · ${escF(io.stays().find((r) => r.id === x.stay)?.data.name || '')}` : x.offer ? ` · ${escF(withDay('Offering', x.hd))}` : ''}</p>`;
  const back = n > 1 ? '<button class="btn2" data-act="fmStepBack">Back</button>' : `<button class="btn2" data-act="fmCancel">Cancel</button>`;
  const own = x.paidKey === 'own', over = !own && amt > Math.max(0, m.balance) + 0.004 ? fromCentsF(amt - Math.max(0, m.balance)) : 0;
  const env = x.paidKey?.startsWith('env:') ? m.envs.find((e) => 'env:' + e.id === x.paidKey) : null;
  if (x.step === 'who') {
    const ch = (v, label, sub) => `<button class="evrow" data-act="fmWho" data-v="${v}"><span class="what">${escF(label)}<div class="muted small" style="font-weight:400">${escF(sub)}</div></span>${chevF()}</button>`;
    return `<main class="screen">${head}
    <section class="card"><p style="margin:0 0 0.4rem;font-size:var(--text-lg)"><strong>${escF(io.places().find((r) => r.id === x.place)?.data.name || x.note || '')}</strong></p><p class="label">Who paid?</p>
      ${m.ready ? ch('me', 'I paid', 'From your second tithe, or your own money') : ''}
      ${ch('split', 'We split it', 'Saved in Shared costs, with who owes you')}
      ${ch('gift', 'Someone else paid', 'Saved in Paid for you. It never touches your money.')}</section>
    ${m.ready ? '' : '<p class="muted small">Start Tithes to log what you paid yourself.</p>'}
    <button class="btn2" data-act="fmCancel">Cancel</button></main>`;
  }
  if (x.step === 'amount') return `<main class="screen">${head}
    <section class="card stack"><p class="label" style="margin:0">How much?</p><div class="amount money" aria-live="polite">${escF(usdF(amt).replace(/^(\$[\d,]+)$/, '$1.00'))}</div>
      <div class="numpad">${PAD_KEYS.map((k) => `<button data-act="fmPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      ${amt && !own ? (over ? `<p class="note" style="margin:0;color:var(--amber)">${escF(ownPartText(over))}</p>` : `<p class="muted small" style="margin:0">Second tithe left after this: <span class="money">${escF(usdF(fromCentsF(m.balance - amt)))}</span></p>`) : ''}</section>
    <button class="btn main" data-act="fmNext" ${amt > 0 ? '' : 'disabled'}>Next</button>${back}</main>`;
  if (x.step === 'paid') return `<main class="screen">${head}
    <section class="card"><p class="label">Paid with</p>${choices.map((c) => `<button class="evrow" data-act="fmPaid" data-v="${escF(c.key)}" aria-pressed="${c.key === x.paidKey}"><span class="what">${escF(c.label)}<div class="muted small" style="font-weight:400">${escF(c.sub)}</div></span>${c.key === x.paidKey ? '<span class="pill ok">Picked</span>' : chevF()}</button>`).join('')}</section>
    ${back}</main>`;
  if (x.step === 'what') {
    const today = io.today(), mine = (k) => io.places().filter((r) => r.data.year === x.year && r.data.kind === k)
      .sort((a, b) => planToday(b) - planToday(a) || a.data.name.localeCompare(b.data.name));
    const planToday = (r) => r.data.day === today || fc.plannedOn(plansF(io), r.id, today); // the planner's days too (0.60.0)
    const chips = (k) => mine(k).map((r) => `<button class="chip" data-act="fmPlace" data-id="${escF(r.id)}" aria-pressed="${x.place === r.id}">${escF(r.data.name)}${planToday(r) ? ' · planned today' : ''}</button>`).join('');
    const eat = chips('eat'), todo = chips('do');
    return `<main class="screen">${head}
    <section class="card stack"><p class="label" style="margin:0">What was it for?</p>
      <div><span class="label">Places to eat</span>${eat ? `<div class="chips">${eat}</div>` : '<p class="muted small" style="margin:0">None on your list yet.</p>'}</div>
      <div><span class="label">Things to do</span>${todo ? `<div class="chips">${todo}</div>` : '<p class="muted small" style="margin:0">None on your list yet.</p>'}</div></section>
    <button class="btn2" data-act="fmNew" data-v="eat">${icon('plus', 20)} A new place to eat</button>
    <button class="btn2" data-act="fmNew" data-v="do">${icon('plus', 20)} A new thing to do</button>
    <button class="btn2" data-act="fmNone">Not a place (hotel, gas, a gift)</button>
    ${back}</main>`;
  }
  // save
  const place = x.place ? io.places().find((r) => r.id === x.place) : null, cats = io.feastCats(x.year);
  const forText = x.stay ? io.stays().find((r) => r.id === x.stay)?.data.name : place ? place.data.name : x.plan ? x.note : '';
  return `<main class="screen">${head}
    <section class="card"><div class="kv"><span>How much</span><strong class="money">${escF(usdF(amt))}</strong></div>
      <div class="kv"><span>Paid with</span><span>${escF(pick?.label || '')}</span></div>
      ${forText ? `<div class="kv"><span>For</span><span>${escF(forText)}</span></div>` : ''}
      ${env && amt > env.amount + 0.004 ? `<p class="small" style="margin:0.4rem 0 0;color:var(--amber)">That’s ${escF(usdF(fromCentsF(amt - env.amount)))} more than is in ${escF(env.name)}.</p>` : ''}
      ${over ? `<p class="small" style="margin:0.4rem 0 0;color:var(--amber)">${escF(ownPartText(over))}</p>` : ''}</section>
    ${x.isNew ? `<section class="card stack">${fieldF(x.kind === 'do' ? 'What it is' : 'The place', 'newName', x.newName, ` placeholder="${x.kind === 'do' ? 'For example Dino Mini Golf' : 'For example The Crab Shack'}" maxlength="80"`)}
      ${fieldF(x.kind === 'do' ? 'Category (optional)' : 'Cuisine (optional)', 'newCat', x.newCat, ' maxlength="40"')}
      <span class="muted small">It’s added to your ${x.kind === 'do' ? 'Things to do' : 'Places to eat'}.</span></section>` : ''}
    ${own && !isOffering(x.catId, cats) ? '' : `<section class="card stack"><span class="label" style="margin:0">Category</span><div class="chips">${cats.map((c) => chipF('fmCat', c.id, x.catId === c.id, c.name)).join('')}</div>${offeringHtml(cats, x.catId, x.hd, 'fmHd')}</section>`}
    <section class="card stack"><label class="stack"><span class="label">Day</span><input class="input" type="date" data-ff="flDate" value="${escF(x.date)}" max="${escF(io.today())}"></label>
      ${fieldF('Note (optional)', 'flNote', x.note, ' maxlength="120" placeholder="For example Dinner with Jen"')}</section>
    ${msgF(x.msg)}
    <button class="btn main" data-act="fmSave">Save</button>${back}</main>`;
}

// ---- How was it? Right after a place's expense is saved, or later from the place's row ----
// It edits io.st.fPlace (as the place's own page does), so who ate what works the same way.
export function feastHowHtml(io) {
  const s = io.st, d = s.fPlace;
  if (!d) return '<main class="screen"></main>';
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escF(d.name)}</strong></p><span class="muted small">All of it is optional.</span></section>
    <section class="card stack">
      <label class="stack"><span class="label">Went</span><input class="input" type="date" data-ff="went" value="${escF(d.went || io.today())}" max="${escF(io.today())}"></label>
      ${starsF('fStarsUs', d.starsUs, 'Our stars')}
      ${d.kind === 'do' ? fieldF('What we did', 'did', d.did, ' maxlength="80" placeholder="For example The glass-bottom boat"') : ateHtml(io, d)}
      <div><span class="label">Would go again?</span><div class="chips">${chipF('fhAgain', '1', d.again === true, 'Yes')}${chipF('fhAgain', '0', d.again === false, 'No')}</div></div>
      ${noteF(d.note)}
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fhSave">Save</button>
    <button class="btn2" data-act="fhLater">Later</button></main>`;
}

// ---- The Feast report: one page to print or save as a PDF ----
export function feastReportHtml(io) {
  const cx = feastCx(io), f = cx.f, m = io.money(cx.year);
  if (!f || !m.ready) return '<main class="screen"></main>';
  const stay = cx.stays[0];
  const went = cx.places.filter((r) => r.data.year === cx.year && r.data.went).sort((a, b2) => a.data.went.localeCompare(b2.data.went) || a.data.name.localeCompare(b2.data.name));
  const placeRow = (r) => { const d = r.data, ps = fc.placeSpent(m.expenses, r.id);
    return `<div class="kv"><span><strong>${escF(d.name)}</strong> <span class="muted small">${escF(d.kind === 'do' ? 'Thing to do' : 'Place to eat')} · ${escF(shortDate(d.went).slice(0, 9))}</span>
      ${[d.starsUs ? `Us ${d.starsUs}★` : '', d.again === true ? 'Would go again' : d.again === false ? 'Wouldn’t go again' : ''].filter(Boolean).length ? `<br><span class="small">${escF([d.starsUs ? `Us ${d.starsUs}★` : '', d.again === true ? 'Would go again' : d.again === false ? 'Wouldn’t go again' : ''].filter(Boolean).join(' · '))}</span>` : ''}
      ${d.ate?.length ? `<br><span class="small">${escF(fc.ateLine(d.ate))}</span>` : ''}${d.did ? `<br><span class="small">${escF(d.did)}</span>` : ''}</span><span class="money">${ps.count ? escF(usdF(ps.total)) : ''}</span></div>`; };
  return `<main class="screen">
    <section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>Feast of Tabernacles ${cx.year}</strong></p>
      <p style="margin:0">${escF([cx.trip?.data.site, fc.feastDatesText(f)].filter(Boolean).join(' · '))}</p>${stay ? `<p class="muted" style="margin:0">Stayed at ${escF(stay.data.name)}</p>` : ''}</section>
    ${moneyCardF(io, cx, m)}
    <section class="card"><p class="label">Where we went</p>${went.length ? went.map(placeRow).join('') : '<p class="muted" style="margin:0">No places marked as went yet.</p>'}</section>
    <div class="noprint stack"><button class="btn main" data-act="print" data-what="your Feast report">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to keep or send.</p></div>
    <button class="btn2 noprint" data-act="fmBack">Back</button></main>`;
}

// Planned and spent, paid back by others, from her own money and second tithe left: the Feast
// report's money, and the last page of the Feast print (0.62.0).
function moneyCardF(io, cx, m, cls = '') {
  const b = feastBudget(m.plan.feast, m.counted, cx.year);
  const back = fc.backsTotal(io.shared(), io.backs(), cx.year), own = fc.feastExpenses(m.expenses, cx.year).reduce((t, r) => t + (r.data.over || 0), 0);
  return `<section class="card${cls}"><p class="label">Planned and spent</p>
      ${[...b.cats, ...(b.uncat.planned || b.uncat.spent ? [b.uncat] : [])].map((c) => `<div class="kv"><span>${escF(c.name)}</span><span class="money">${escF(usdF(c.spent))} of ${escF(usdF(c.planned))}</span></div>`).join('')}${noBudgetF(b)}
      <div class="kv total"><span>Feast</span><span class="money">${escF(usdF(b.spent))} of ${escF(usdF(b.planned))}</span></div>
      ${back ? `<div class="kv"><span>Paid back by others</span><span class="money">${escF(usdF(back))}</span></div>` : ''}
      ${own ? `<div class="kv"><span>From my own money</span><span class="money">${escF(usdF(fromCentsF(own)))}</span></div>` : ''}
      ${cx.year === cx.nowYear ? `<div class="kv"><span>Second tithe left</span><span class="money">${escF(usdF(m.balance))}</span></div>` : ''}</section>`;
}

// ---- Feast money's taps ----
export const feastMoneyTapNames = ['fMoney', 'fmBack', 'fmTithes', 'fmAcct', 'fmEnv', 'fmPlan', 'fmDelete', 'fmReport', 'feastLog', 'fmPad', 'fmNext', 'fmStepBack', 'fmCancel', 'fmPaid', 'fmPlace', 'fmNew', 'fmNone', 'fmCat', 'fmHd', 'fmSave',
  'fStayPay', 'fStayRemoveBoth', 'fStayRemoveKeep', 'fHowOpen', 'fHowNo', 'fhAgain', 'fhSave', 'fhLater'];
export const feastMoneyEditTaps = ['fmDelete', 'feastLog', 'fmSave', 'fStayPay', 'fStayRemoveBoth', 'fStayRemoveKeep', 'fHowOpen', 'fHowNo', 'fhSave', 'fhLater'];
export async function feastMoneyAct(act, d, io) {
  const s = io.st, year = () => s.feastYear || fc.feastYearNow(io.today()), x = s.fLog;
  switch (act) {
    case 'fMoney': if (d.y) s.feastYear = Number(d.y); s.fMsg = ''; io.go('feastMoney'); return true;
    case 'fmBack': io.go('feastMoney'); return true;
    case 'fmTithes': io.openTithes(); return true;
    case 'fmAcct': io.openAccount(d.id); return true;
    case 'fmEnv': io.openEnvelope(d.id); return true;
    case 'fmPlan': io.openFeastPlan(year()); return true;
    case 'fmReport': io.go('feastReport'); return true;
    case 'fmDelete': {
      const r = io.money(year()).expenses.find((e) => e.id === d.id);
      if (!r) return true;
      const undo = await io.removeTitheExpense(r.id);
      io.render();
      if (undo) io.undo(`Deleted ${usdF(r.data.amount)}.`, async () => { await undo(); io.render(); });
      return true;
    }
    case 'feastLog': {
      const y = d.y ? Number(d.y) : year(), f = fc.feastDays(y), m = io.money(y), keys = fc.paidChoices(m.accounts, m.envs).map((c) => c.key);
      if (d.y) s.feastYear = y;
      // From a service (0.70.0): an Offering for that holy day, on its day once it's here.
      const offer = !!d.hd, day = offer ? (d.d <= io.today() ? d.d : io.today()) : d.d || io.today();
      s.fLog = { year: y, step: 'amount', pad: '', paidKey: keys.includes(s.fLastPaid) ? s.fLastPaid : keys[0], kind: 'none', place: null, isNew: false, newName: '', newCat: '', stay: null, catId: offer ? offeringId(io.feastCats(y)) : '', hd: d.hd || '', offer, date: day, note: '', back: d.back || s.screen || 'feastMoney', msg: '' };
      io.go('feastLog'); return true;
    }
    case 'fStayPay': {
      const r = io.stays().find((e) => e.id === d.id);
      if (!r) return true;
      const y = r.data.year, m = io.money(y), keys = fc.paidChoices(m.accounts, m.envs).map((c) => c.key), left = fc.stayLeft(fc.stayPaid(m.expenses, r.id), r.data.cost);
      s.fLog = { year: y, step: 'amount', pad: left ? String(left) : '', paidKey: keys.includes(s.fLastPaid) ? s.fLastPaid : keys[0], kind: 'stay', place: null, isNew: false, newName: '', newCat: '', stay: r.id, catId: fc.catForPick('stay', io.feastCats(y), s.lastCat), date: io.today(), note: '', back: 'feastStays', msg: '' };
      io.go('feastLog'); return true;
    }
    case 'fmPad': {
      let v = String(x.pad || '');
      if (d.k === '⌫') v = v.slice(0, -1);
      else if (d.k === '.') { if (!v.includes('.')) v = (v || '0') + '.'; }
      else if (!(v.includes('.') && v.split('.')[1].length >= 2) && v.replace('.', '').length < 7) v = v === '0' ? d.k : v + d.k;
      x.pad = v; io.render(); return true;
    }
    case 'fmNext': { const st2 = logSteps(x); x.step = st2[st2.indexOf(x.step) + 1] || 'save'; x.msg = ''; io.render(); return true; }
    case 'fmStepBack': { const st2 = logSteps(x), i = st2.indexOf(x.step); x.step = st2[Math.max(0, i - 1)]; x.msg = ''; io.render(); return true; }
    case 'fmCancel': { const b = x?.back || 'feastMoney'; s.fLog = null; io.go(b); return true; }
    case 'fmPaid': x.paidKey = d.v; x.step = x.stay || x.plan || x.offer ? 'save' : 'what'; io.render(); return true;
    case 'fmPlace': { const r = io.places().find((e) => e.id === d.id); if (!r) return true; Object.assign(x, { place: r.id, kind: r.data.kind, isNew: false, catId: fc.catForPick(r.data.kind, io.feastCats(x.year), s.lastCat), step: 'save' }); io.render(); return true; }
    case 'fmNew': Object.assign(x, { place: null, kind: d.v === 'do' ? 'do' : 'eat', isNew: true, catId: fc.catForPick(d.v === 'do' ? 'do' : 'eat', io.feastCats(x.year), s.lastCat), step: 'save' }); io.render(); return true;
    case 'fmNone': Object.assign(x, { place: null, kind: 'none', isNew: false, catId: x.catId || fc.catForPick('none', io.feastCats(x.year), s.lastCat), step: 'save' }); io.render(); return true;
    case 'fmCat': x.catId = d.v; x.msg = ''; io.render(); return true;
    case 'fmHd': x.hd = d.v; x.msg = ''; io.render(); return true;
    case 'fmSave': {
      const err = (t) => { x.msg = t; io.render(); return true; };
      if (!(Number(x.pad) > 0)) return err('Type how much it was first.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date || '') || x.date > io.today()) return err('Pick the day. It can’t be after today.');
      let placeId = x.place, made = null;
      if (x.isNew) {
        const r = fc.cleanPlace({ kind: x.kind, name: x.newName, cat: x.newCat }, x.year, io.today());
        if (r.error) return err(r.error);
        placeId = made = await io.save('feast_places', null, r.data);
      }
      const pf = fc.paidFields(x.paidKey);
      const res = await io.addTitheExpense({ date: x.date, holyDayId: fc.feastHolyId(x.year), catId: x.catId, hd: x.hd, amount: x.pad, note: x.note, env: pf.env, place: placeId || null, stay: x.stay || null, paid: pf.paid, acct: pf.acct, plan: x.plan || null });
      if (res.error) { if (made) await io.remove('feast_places', made); return err(res.error); }
      s.fLastPaid = x.paidKey; if (x.catId && pf.paid !== 'own' && !isOffering(x.catId, io.feastCats(x.year))) s.lastCat = x.catId;
      const m = io.money(x.year), cat = x.catId ? expenseCat(io.feastCats(x.year), { catId: x.catId, hd: isOffering(x.catId, io.feastCats(x.year)) ? x.hd : '' }) : '', place = placeId ? io.places().find((r) => r.id === placeId) : null;
      const stay = x.stay ? io.stays().find((r) => r.id === x.stay) : null, paidName = fc.paidChoices(m.accounts, m.envs).find((c) => c.key === x.paidKey)?.label;
      const rec = m.expenses.find((r) => r.id === res.id)?.data;
      const where = place ? ` at ${place.data.name}` : stay ? ` at ${stay.data.name}` : '';
      const text = pf.paid !== 'own' && rec?.over ? ownSavedText(rec.over) : pf.paid === 'own' ? `Saved ${usdF(Number(x.pad))}${where} from your own money.`
        : `Saved ${usdF(Number(x.pad))}${cat ? ' for ' + cat : ''}${where}${pf.paid === 'env' || pf.paid === 'acct' ? ' from ' + paidName : ''}. Second tithe left: ${usdF(m.balance)}.`;
      const back = x.back; s.fLog = null;
      io.undo(text, async () => { const u = await io.removeTitheExpense(res.id); if (made) await io.remove('feast_places', made); io.render(); return u; });
      if (place) {
        const p = place.data;
        s.fPlace = { ...p, id: place.id, cat: p.cat || '', costAdult: p.costAdult ?? '', costKid: p.costKid ?? '', items: (p.items || []).map((it) => ({ name: it.name, days: [...(it.days || [])] })), starsThem: p.starsThem ?? null, starsUs: p.starsUs ?? null, ate: (p.ate || []).map((a) => ({ ...a })), went: p.went || rec?.date || io.today(), did: p.did || '', again: p.again ?? null };
        io.started?.(s.fPlace); s.fHowBack = back; s.fMsg = ''; io.go('feastHow');
      } else io.go(back);
      return true;
    }
    // ---- How was it? ----
    case 'fHowOpen': {
      const r = io.places().find((e) => e.id === d.id);
      if (!r) return true;
      const p = r.data, ps = fc.placeSpent(io.money(p.year).expenses, r.id);
      s.fPlace = { ...p, id: r.id, cat: p.cat || '', costAdult: p.costAdult ?? '', costKid: p.costKid ?? '', items: (p.items || []).map((it) => ({ name: it.name, days: [...(it.days || [])] })), starsThem: p.starsThem ?? null, starsUs: p.starsUs ?? null, ate: (p.ate || []).map((a) => ({ ...a })), went: p.went || ps.last || io.today(), did: p.did || '', again: p.again ?? null };
      io.started?.(s.fPlace); s.fHowBack = 'feastPlaces'; s.fMsg = ''; io.go('feastHow'); return true;
    }
    case 'fHowNo': {
      const r = io.places().find((e) => e.id === d.id);
      if (!r) return true;
      const was = r.data; await io.save('feast_places', r.id, { ...was, howAsk: false });
      io.undo(`${was.name}: no thanks.`, async () => { await io.save('feast_places', r.id, was); io.render(); });
      io.render(); return true;
    }
    case 'fhAgain': { const v = d.v === '1'; s.fPlace.again = s.fPlace.again === v ? null : v; io.render(); return true; }
    case 'fhSave': case 'fhLater': {
      const f = s.fPlace, later = act === 'fhLater';
      const r = fc.cleanPlace(later ? { ...(io.places().find((e) => e.id === f.id)?.data || f), howAsk: true } : { ...f, howAsk: false }, f.year, io.today());
      if (r.error) { s.fMsg = r.error; io.render(); return true; }
      await io.save('feast_places', f.id, r.data, f);
      const back = s.fHowBack || 'feastPlaces';
      s.fPlace = null; s.fMsg = ''; io.go(back);
      if (!later) io.toast(`Saved ${r.data.name}.`);
      return true;
    }
    // ---- removing a stay that has Paid for it expenses ----
    case 'fStayRemoveBoth': case 'fStayRemoveKeep': {
      const f = s.fStay, was = f?.id && io.stays().find((r) => r.id === f.id);
      if (!was) return true;
      const linked = act === 'fStayRemoveBoth' ? io.money(was.data.year).expenses.filter((r) => r.data.stay === was.id) : [], undos = [];
      for (const r of linked) { const u = await io.removeTitheExpense(r.id); if (u) undos.push(u); }
      await io.remove('feast_stays', was.id);
      s.fStay = null; s.fStayAsk = false; io.go('feastStays');
      io.undo(`Removed ${was.data.name}${linked.length ? ' and its expenses' : ''}.`, async () => { await io.save('feast_stays', was.id, was.data); for (const u of undos) await u(); io.render(); });
      return true;
    }
  }
  return false;
}

// ---------- the daily planner (version 0.60.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md, session P1) ----------
// The top card of the Feast page (‹ › through the days, one-tap jobs) and a page per day (filling it
// in, with ‹ › and the days as chips). Open time, not appointments: nothing here goes on the calendar.
// More from io:
//   io.plans()             feast_plans records [{ id, data }]
//   io.timeOff(year) → [iso]   her Feast time off days (Time off's holy-day Add)
//   io.recipes() → [{ id, title }]   her recipe box, for Eat in
// io.st: fCard ({ year, day }: the card's day), fDay (the day page's day), fPlanF (the plan form), fTripF (Leaving and Back home).
const plansF = (io) => io.plans?.() || [];
const tripF = (io, year) => fc.tripDays(year, fc.tripOf(io.trips(), year), io.stays(), io.timeOff?.(year) || []);
const lookF = (io) => {
  const rec = (list, id) => list.find((r) => r.id === id);
  return { place: (id) => rec(io.places(), id)?.data.name || '', stay: (id) => rec(io.stays(), id)?.data.name || '',
    friend: (id) => { const r = rec(io.friends(), id); return r ? (fc.friendRef(r.data) && io.contactName(fc.friendRef(r.data))) || r.data.name : ''; },
    recipe: (id) => (io.recipes?.() || []).find((x) => x.id === id)?.title || '' };
};
export const dayShort = (iso) => shortDate(iso).slice(0, 9);
// Heads for who's going on a plan: her, a family, a contact (kid or adult) or a name typed in.
const planHeads = (io, who, year) => who.reduce((h, k) => { const x = headsF(io, k, year); return { adults: h.adults + x.adults, kids: h.kids + x.kids }; }, { adults: 0, kids: 0 });
// "About $112 for 2 adults, 4 kids" (a place's prices), "About $20" (her own guess), or ''.
function aboutF(io, p) {
  if (p.at === 'place') { const r = io.places().find((x) => x.id === p.place), h = planHeads(io, p.who || [], p.year), c = r && fc.groupCost(r.data, h); return c ? `About ${usdF(c.total)} for ${famv.headsText(h)}` : ''; }
  return p.cost != null && p.cost !== '' ? `About ${usdF(p.cost)}` : '';
}
const whoNamesF = (io, who) => (who || []).map((k) => (k === 'me' ? 'Me' : nameOfF(io, k))).join(', ');
// Who's going chips: her, the families, her Feast people and friends going.
function whoChoicesF(io, year, picked = []) {
  const out = [{ key: 'me', name: 'Me' }, ...famv.familiesAZ(io.families?.() || []).map((f) => ({ key: 'f:' + f.id, name: f.data.name }))];
  const add = (k) => { if (k && !out.some((x) => x.key === k)) out.push({ key: k, name: nameOfF(io, k) }); };
  for (const k of fc.feastPeople(io.trips(), year)) add(k);
  for (const r of io.friends().filter((x) => x.data.year === year && fc.friendRef(x.data))) add(fc.friendRef(r.data));
  for (const k of picked) add(k);
  return out;
}
// The paid line under a plan: "Spent $64 · planned about $112", "Split · $96", "Jen paid".
function paidLineF(io, r, m) {
  const x = fc.planPaid(r, m.expenses, io.shared(), io.gifts()), out = [];
  if (x.spent) out.push(`${x.split ? 'Split' : 'Spent'} ${usdF(x.spent)}`);
  for (const g of x.gifts) out.push(`${nameOfF(io, g.data.key, g.data.name)} paid`);
  const about = aboutF(io, { ...r.data, year: r.data.year });
  if (out.length && x.spent && about) out[0] += ` · planned ${about.charAt(0).toLowerCase() + about.slice(1).replace(/ for .*/, '')}`;
  return out.join(' · ');
}
// The card's lines and the day page's rows read alike: "Breakfast · Waffle House", "Family dance".
const planWhat = (io, p) => { const s = fc.slotOf(p.slot), l = fc.planLabel(p, lookF(io)); return s.meal ? `${s.name} · ${l}` : l; };
const startF = (p) => (p.time ? formatTime(p.time) + (p.until ? `–${formatTime(p.until)}` : '') : '');

export function plannerCardHtml(io, cx) {
  const t = tripF(io, cx.year);
  if (!t) return '';
  const plans = plansF(io).filter((r) => r.data.year === cx.year), s = io.st, m = io.money(cx.year), journal = fc.journalOf(io.journal?.() || [], cx.year);
  const day = s.fCard?.year === cx.year && t.days.includes(s.fCard.day) ? s.fCard.day : fc.cardDay(t, plans, cx.today);
  const i = t.days.indexOf(day), on = fc.plansInOrder(plans, day);
  const open = fc.MEALS.filter((mm) => !on.some((r) => r.data.slot === mm)).map((mm) => ({ open: mm, at: fc.slotOf(mm).at }));
  const items = [...svcCardItems(io, cx, t, day), ...on.map((r) => ({ r, at: r.data.time || fc.slotOf(r.data.slot).at })), ...open].sort((a, b) => a.at.localeCompare(b.at) || (a.open ? 1 : 0) - (b.open ? 1 : 0) || (a.html ? -1 : 0) - (b.html ? -1 : 0));
  const line = (x) => x.html ? x.html : x.open
    ? `<div class="kv" style="align-items:center;gap:0.5rem"><span>${escF(fc.slotOf(x.open).name)} · <span class="muted">open</span></span>${cx.canEdit ? `<button class="btn2" data-act="fPlanNew" data-d="${day}" data-slot="${x.open}">Pick a place</button>` : ''}</div>`
    : `<button class="kv" data-act="fDayOpen" data-d="${day}" style="width:100%;align-items:center;gap:0.5rem;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;font:inherit;text-align:left;cursor:pointer"><span>${x.r.data.time ? `<span class="muted small">${escF(startF(x.r.data))}</span><br>` : ''}${escF(planWhat(io, x.r.data))}</span>${chevF()}</button>`;
  const spent = m.ready ? fc.daySpent(m.expenses, cx.year, day) : 0, budget = m.ready && day === cx.today ? fc.dayBudget(m.plan.feast, m.counted, cx.year, cx.today) : null;
  const money = budget ? `Spent today ${usdF(spent)} · ${budget.over ? `${usdF(fromCentsF(budget.spent - budget.perDay))} past today’s budget` : `${usdF(budget.left)} left for today`}` : spent ? `Spent ${day === cx.today ? 'today' : 'this day'} ${usdF(spent)}` : '';
  const hint = cx.canEdit ? [t.hint.leave ? `<p class="note small" style="margin:0">Your hotel’s check-in is ${escF(dayShort(t.hint.leave))}. <button class="link" style="min-height:0;padding:0" data-act="fTripUse" data-k="leave">Start then?</button></p>` : '',
    t.hint.home ? `<p class="note small" style="margin:0">Your hotel’s check-out is ${escF(dayShort(t.hint.home))}. <button class="link" style="min-height:0;padding:0" data-act="fTripUse" data-k="home">End then?</button></p>` : ''].join('') : '';
  return `<section class="card stack" id="planner"><p class="label" style="margin:0">Your Feast days</p>
    <p class="muted small" style="margin:0">${escF(fc.leaveText(t))}${cx.canEdit ? ` · <button class="link" style="min-height:0;padding:0" data-act="fTrip">Change</button>` : ''}</p>${hint}
    <div class="monthnav">
      <button class="btn2" data-act="fCardDay" data-v="-1" aria-label="The day before" ${i > 0 ? '' : 'disabled'}>${icon('back')}</button>
      <span style="text-align:center;flex:1"><strong>${escF(day === cx.today ? `Today · ${dayShort(day)}` : dayShort(day))}</strong><br><span class="muted small">${escF(fc.dayKind(t.feast, day))}</span></span>
      <button class="btn2" data-act="fCardDay" data-v="1" aria-label="The day after" ${i < t.days.length - 1 ? '' : 'disabled'}>${icon('chevron')}</button></div>
    <div>${items.map(line).join('')}</div>
    ${money ? `<p class="small" style="margin:0${budget?.over ? ';color:var(--amber)' : ''}">${escF(money)}</p>` : ''}
    <button class="btn main" data-act="fDayOpen" data-d="${day}">${cx.canEdit ? 'Plan this day' : 'Open this day'}</button>
    ${cx.canEdit && day === cx.today ? `<button class="btn2" data-act="fjNew" data-d="${day}">${icon('edit', 20)} Log journal entry</button>` : ''}
    <button class="btn2" data-act="fPrint">${icon('print', 20)} Print</button>
    ${cx.today > t.home ? `<button class="link" style="min-height:0;padding:0;text-align:left" data-act="fJournal">${escF(journal.length ? `Your Feast journal · ${fc.journalLine(journal, cx.year)}` : 'Your Feast journal · nothing written yet')}</button>`
      : `<p class="muted small" style="margin:0">${escF(fc.summaryText(fc.planSummary(plans, t.days)))}</p>`}</section>`;
}

// ---- a day's page ----
export const feastDayTitle = () => 'Your Feast days';
export function feastDayHtml(io) {
  const cx = feastCx(io), t = tripF(io, cx.year), s = io.st;
  if (!t) return '<main class="screen"><section class="card"><p style="margin:0">That Feast isn’t on the calendar.</p></section></main>';
  const day = t.days.includes(s.fDay) ? s.fDay : t.days[0], i = t.days.indexOf(day), plans = plansF(io).filter((r) => r.data.year === cx.year), m = io.money(cx.year);
  const on = fc.plansOn(plans, day), feastDay = fc.isFeastDay(t.feast, day), canLog = cx.canEdit && fc.canLogFeast(cx.year, cx.today);
  const chips = t.days.map((d) => `<button class="chip" data-act="fDayGo" data-d="${d}" aria-pressed="${d === day}"${fc.isFeastDay(t.feast, d) ? '' : ' style="opacity:0.7"'}>${escF(`${fc.FEAST_WEEKDAYS[weekdayF(d)]} ${Number(d.slice(8, 10))}`)}</button>`).join('');
  const waiting = cx.canEdit ? fc.waitingOn(io.places(), plans, cx.year, day) : [];
  const wait = waiting.map((r) => `<section class="card note stack" style="margin-top:0"><span>Planned for this day: <strong>${escF(r.data.name)}</strong></span>
      <div class="chips">${r.data.kind === 'eat' ? fc.MEALS.map((mm) => `<button class="chip" data-act="fWaitPut" data-id="${escF(r.id)}" data-slot="${mm}">${escF(fc.slotOf(mm).name)}</button>`).join('') : `<button class="chip" data-act="fWaitPut" data-id="${escF(r.id)}" data-slot="other">Add it</button>`}
      <button class="chip" data-act="fWaitNo" data-id="${escF(r.id)}">Not this day</button></div></section>`).join('');
  const row = (r) => { const p = r.data, sub = [startF(p) && fc.timeText(p), whoNamesF(io, p.who), aboutF(io, p), p.where].filter(Boolean).join(' · '), paid = m.ready || io.gifts().length ? paidLineF(io, r, m) : '';
    return `<div class="stack" style="gap:0.3rem;padding:0.5rem 0;border-top:1px solid var(--line)">
      <button ${plainBtn} data-act="fPlanOpen" data-id="${escF(r.id)}"><strong>${escF(fc.planLabel(p, lookF(io)))}</strong>${sub ? `<div class="muted small" style="font-weight:400">${escF(sub)}</div>` : ''}${p.note ? `<div class="small" style="font-weight:400">${escF(p.note)}</div>` : ''}${paid ? `<div class="small" style="font-weight:400"><strong>${escF(paid)}</strong></div>` : ''}</button>
      ${canLog ? `<button class="btn2" data-act="fPlanPay" data-id="${escF(r.id)}" style="align-self:flex-start">${icon('money', 20)} Log expense</button>` : ''}</div>`; };
  const part = (sl) => { const list = on.filter((r) => r.data.slot === sl.id), word = sl.id === 'church' ? 'a church activity' : sl.id === 'other' ? 'something to do' : sl.name.toLowerCase();
    const add = cx.canEdit && (!sl.meal || !list.length) ? `<button class="btn2" data-act="fPlanNew" data-d="${day}" data-slot="${sl.id}" aria-label="Add ${escF(word)}">${icon('plus', 20)} Add</button>` : '';
    return `<section class="card"><div class="kv" style="align-items:center;border:0;padding:0 0 0.3rem"><span class="label" style="margin:0">${escF(sl.name)}</span>${add}</div>
      ${list.length ? list.map(row).join('') : `<p class="muted" style="margin:0">${escF(cx.canEdit ? `Would you like to plan ${word}?` : 'Nothing planned.')}</p>`}</section>`; };
  const spent = m.ready ? fc.daySpent(m.expenses, cx.year, day) : 0, budget = m.ready && day === cx.today ? fc.dayBudget(m.plan.feast, m.counted, cx.year, cx.today) : null;
  return `<main class="screen">
    <section class="card stack"><div class="monthnav">
      <button class="btn2" data-act="fDayGo" data-d="${t.days[i - 1] || ''}" aria-label="The day before" ${i > 0 ? '' : 'disabled'}>${icon('back')}</button>
      <span style="text-align:center;flex:1"><strong style="font-size:var(--text-lg)">${escF(dayShort(day))}</strong><br><span class="muted">${escF(fc.dayKind(t.feast, day))}</span></span>
      <button class="btn2" data-act="fDayGo" data-d="${t.days[i + 1] || ''}" aria-label="The day after" ${i < t.days.length - 1 ? '' : 'disabled'}>${icon('chevron')}</button></div>
      <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;padding-bottom:0.2rem">${chips}</div></section>
    ${wait}
    ${feastDay ? svcDayHtml(io, cx, t, day) : ''}
    ${fc.PLAN_SLOTS.filter((sl) => sl.id !== 'church' || feastDay).map(part).join('')}
    ${day <= cx.today ? journalDayF(io, cx, day) : ''}
    ${spent || budget ? `<section class="card"><div class="kv" style="border:0;padding:0"><span>Spent ${day === cx.today ? 'today' : 'this day'}</span><span class="money">${escF(usdF(spent))}</span></div>
      ${budget ? `<p class="small" style="margin:0.3rem 0 0${budget.over ? ';color:var(--amber)' : ''}">Food and Entertainment today: ${escF(usdF(budget.spent))}${budget.over ? `, ${escF(usdF(fromCentsF(budget.spent - budget.perDay)))} past it` : ` · ${escF(usdF(budget.left))} left for today`}</p>` : ''}</section>` : ''}
    <button class="btn2" data-act="fBack">Back to the Feast</button></main>`;
}
const weekdayF = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();

// ---- a plan's form ----
export const planEditTitle = (io) => (io.st.fPlanF?.id ? 'Change the plan' : `Plan ${fc.slotOf(io.st.fPlanF?.slot).meal ? fc.slotOf(io.st.fPlanF?.slot).name.toLowerCase() : 'an activity'}`);
export function planEditHtml(io) {
  const s = io.st, p = s.fPlanF;
  if (!p) return '<main class="screen"></main>';
  const t = tripF(io, p.year), sl = fc.slotOf(p.slot), plans = plansF(io), kind = sl.meal ? 'eat' : 'do';
  const ch = (act, v, on, label, extra = '') => `<button class="chip" data-act="${act}" data-v="${escF(v)}" aria-pressed="${!!on}"${extra}>${escF(label)}</button>`;
  const days = t ? t.days.map((d) => ch('fpDay', d, p.date === d, `${fc.FEAST_WEEKDAYS[weekdayF(d)]} ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`)).join('') : '';
  const slots = fc.PLAN_SLOTS.filter((x) => x.id !== 'church' || (t && fc.isFeastDay(t.feast, p.date))).map((x) => ch('fpSlot', x.id, p.slot === x.id, x.name)).join('');
  let where = '';
  if (p.slot === 'church') {
    const names = fc.churchNames(plans.filter((r) => r.id !== p.id), p.year);
    where = `${fieldF('What', 'pWords', p.words, ' placeholder="For example Family dance" maxlength="80"')}
      ${names.length ? `<div class="chips">${names.map((n) => ch('fpWord', n, String(p.words).toLowerCase() === n.toLowerCase(), n)).join('')}</div>` : ''}
      ${fieldF('Where (optional)', 'pWhere', p.where, ' placeholder="For example The convention center" maxlength="120"')}
      ${t ? `<div><span class="label">Also on (optional)</span><div class="chips">${t.days.filter((d) => d !== p.date && fc.isFeastDay(t.feast, d)).map((d) => ch('fpAlso', d, (p.also || []).includes(d), `${fc.FEAST_WEEKDAYS[weekdayF(d)]} ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`)).join('')}</div>${p.id ? '' : '<span class="muted small">Adds it on each day you pick, at the same time.</span>'}</div>` : ''}`;
  } else {
    const fits = fc.placesFor(io.places(), plans, p.year, kind, p.slot, p.date);
    const placeChips = fits.map(({ r, why }) => ch('fpPlace', r.id, p.at === 'place' && p.place === r.id, why ? `${r.data.name} · ${why}` : r.data.name)).join('');
    const stays = sl.meal ? fc.staysOf(io.stays(), p.year).map((r) => ch('fpStay', r.id, p.at === 'stay' && p.stay === r.id, `At ${r.data.name}`)).join('') : '';
    const friends = fc.friendsOf(io.friends(), p.year, io.contactName), fl = friends.mine.concat(friends.others.flatMap((g) => g.list));
    const friendChips = fl.map((r) => ch('fpFriend', r.id, p.at === 'friend' && p.friend === r.id, `With ${r.who}`)).join('');
    const recipes = (io.recipes?.() || []).slice().sort((a, b) => a.title.localeCompare(b.title)).slice(0, 12);
    where = `${fits.length ? `<div><span class="label">${sl.meal ? 'Your places to eat' : 'Your things to do'}</span><div class="chips">${placeChips}</div></div>` : `<p class="muted small" style="margin:0">${sl.meal ? 'No places to eat on your list yet.' : 'No things to do on your list yet.'}</p>`}
      ${stays || (sl.meal ? ch('fpIn', '1', p.at === 'in', 'Eat in') : '') || friendChips ? `<div class="chips">${stays}${sl.meal ? ch('fpIn', '1', p.at === 'in', 'Eat in') : ''}${friendChips}</div>` : ''}
      ${p.at === 'in' && recipes.length ? `<div><span class="label">From your recipe box (optional)</span><div class="chips">${recipes.map((r) => ch('fpRecipe', r.id, p.recipe === r.id, r.title)).join('')}</div></div>` : ''}
      ${p.at === 'new' ? `<div class="stack">${fieldF(sl.meal ? 'The new place' : 'The new thing to do', 'pNewName', p.newName, ` placeholder="${sl.meal ? 'For example Waffle House' : 'For example Dino Mini Golf'}" maxlength="80"`)}
        ${fieldF(sl.meal ? 'Cuisine (optional)' : 'Category (optional)', 'pNewCat', p.newCat, ' maxlength="40"')}<span class="muted small">It’s added to your ${sl.meal ? 'Places to eat' : 'Things to do'}.</span></div>`
        : `<button class="btn2" data-act="fpNew">${icon('plus', 20)} ${sl.meal ? 'A new place to eat' : 'A new thing to do'}</button>`}
      ${fieldF(p.at === 'in' ? 'What you’re making (optional)' : p.at === 'friend' ? 'Where (optional)' : sl.meal ? 'Or type where' : 'Or type it', 'pWords', p.words, ` placeholder="${sl.meal ? 'For example Picnic on the beach' : 'For example Pool time'}" maxlength="80"`)}`;
  }
  const about = p.at === 'place' ? aboutF(io, p) : '';
  const who = whoChoicesF(io, p.year, p.who).map((x) => ch('fpWho', x.key, p.who.includes(x.key), x.name)).join('');
  return `<main class="screen">
    <section class="card stack"><div><span class="label">Which day?</span><div class="chips">${days}</div></div>
      <div><span class="label">What part of the day?</span><div class="chips">${slots}</div></div></section>
    <section class="card stack"><p class="label" style="margin:0">${p.slot === 'church' ? 'Church activity' : sl.meal ? 'Where?' : 'What?'}</p>${where}</section>
    <section class="card stack">
      <div class="pair"><label class="stack"><span class="label">Time (optional)</span><input class="input" type="time" data-ff="pTime" value="${escF(p.time)}"></label>
        <label class="stack"><span class="label">Until (optional)</span><input class="input" type="time" data-ff="pUntil" value="${escF(p.until)}"${p.time ? '' : ' disabled'}></label></div>
      <span class="muted small">A time, or a block like 1:00 to 4:00. It stays here, never on your calendar.</span>
      <div><span class="label">Who’s going</span><div class="chips">${who}</div></div>
      ${p.at === 'place' ? (about ? `<p style="margin:0">${escF(about)}</p>` : '') : fieldF('About how much? (optional)', 'pCost', p.cost, ' inputmode="decimal" placeholder="For example 20"')}
      ${noteF(p.note)}
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fpSave">Save</button>
    <button class="btn2" data-act="fpCancel">Cancel</button>
    ${p.id ? '<button class="btn2" data-act="fpRemove">Remove</button>' : ''}</main>`;
}

// ---- Leaving home and Back home ----
export function tripEditHtml(io) {
  const s = io.st, x = s.fTripF;
  if (!x) return '<main class="screen"></main>';
  const t = tripF(io, x.year), f = t?.feast;
  return `<main class="screen">
    <section class="card stack">
      <label class="stack"><span class="label">Leaving home</span><input class="input" type="date" data-ff="tLeave" value="${escF(x.leave)}"${f ? ` min="${addDayF(f.start, -14)}" max="${addDayF(f.end, 14)}"` : ''}></label>
      <label class="stack"><span class="label">Back home</span><input class="input" type="date" data-ff="tHome" value="${escF(x.home)}"${f ? ` min="${addDayF(f.start, -14)}" max="${addDayF(f.end, 14)}"` : ''}></label>
      <span class="muted small">Travel days get meals and activities, like the Feast days.</span>
      ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="fTripSave">Save</button>
    ${t && (t.leave !== t.auto.leave || t.home !== t.auto.home) ? `<button class="btn2" data-act="fTripAuto">Use ${escF(dayShort(t.auto.leave))} to ${escF(dayShort(t.auto.home))}</button>` : ''}
    <button class="btn2" data-act="fBack">Cancel</button></main>`;
}

// ---- the planner's taps ----
export const plannerTapNames = ['fCardDay', 'fDayOpen', 'fDayGo', 'fTrip', 'fTripUse', 'fTripSave', 'fTripAuto', 'fPlanNew', 'fPlanOpen', 'fpDay', 'fpSlot', 'fpPlace', 'fpStay', 'fpIn', 'fpFriend', 'fpRecipe', 'fpNew', 'fpWord', 'fpAlso', 'fpWho', 'fpSave', 'fpCancel', 'fpRemove', 'fWaitPut', 'fWaitNo', 'fPlanPay', 'fmWho', 'fDayBack'];
export const plannerEditTaps = ['fTrip', 'fTripUse', 'fTripSave', 'fTripAuto', 'fPlanNew', 'fPlanOpen', 'fpSave', 'fpRemove', 'fWaitPut', 'fWaitNo', 'fPlanPay', 'fmWho'];
const blankPlan = (io, year, date, slot) => {
  const going = fc.goingOf(fc.tripOf(io.trips(), year), io.families?.() || []).map((k) => (k === 'me' ? 'me' : 'f:' + k));
  return { id: null, year, date, slot, at: '', place: '', stay: '', friend: '', recipe: '', words: '', where: '', time: '', until: '', who: going.length ? going : ['me'], cost: '', note: '', newName: '', newCat: '', also: [] };
};
export function plannerInput(e, io) {
  const t = e.target, k = t.dataset?.ff, s = io.st;
  if (s.fTripF && (k === 'tLeave' || k === 'tHome')) { s.fTripF[k === 'tLeave' ? 'leave' : 'home'] = t.value; return true; }
  const p = s.fPlanF;
  if (!p || !['pWords', 'pWhere', 'pTime', 'pUntil', 'pCost', 'pNewName', 'pNewCat', 'note'].includes(k) || s.screen !== 'feastPlanEdit') return false;
  if (k === 'pWords') { p.words = t.value; if (t.value.trim() && p.slot !== 'church' && !['in', 'friend'].includes(p.at)) { p.at = 'words'; p.place = ''; p.stay = ''; } return true; }
  if (k === 'pTime') { p.time = t.value; const u = globalThis.document?.querySelector('[data-ff="pUntil"]'); if (u) u.disabled = !t.value; return true; }
  p[{ pWhere: 'where', pUntil: 'until', pCost: 'cost', pNewName: 'newName', pNewCat: 'newCat', note: 'note' }[k]] = t.value;
  return true;
}
export async function plannerAct(act, d, io) {
  const s = io.st, year = () => s.feastYear || fc.feastYearNow(io.today()), p = s.fPlanF, msg = (m) => { s.fMsg = m; io.render(); return true; };
  switch (act) {
    case 'fCardDay': {
      const y = year(), t = tripF(io, y), plans = plansF(io).filter((r) => r.data.year === y);
      const cur = s.fCard?.year === y && t.days.includes(s.fCard.day) ? s.fCard.day : fc.cardDay(t, plans, io.today()), i = t.days.indexOf(cur) + Number(d.v);
      s.fCard = { year: y, day: t.days[Math.max(0, Math.min(t.days.length - 1, i))] }; io.render(); return true;
    }
    case 'fDayOpen': if (d.y) s.feastYear = Number(d.y); s.fDay = d.d; s.fCard = { year: year(), day: d.d }; s.fMsg = ''; io.go('feastDay'); return true;
    case 'fDayBack': s.fShared = null; s.fGift = null; s.fMsg = ''; io.go('feastDay'); return true;
    case 'fDayGo': if (!d.d) return true; s.fDay = d.d; s.fCard = { year: year(), day: d.d }; io.render(); return true;
    case 'fTrip': { const t = tripF(io, year()); s.fTripF = { year: year(), leave: t.leave, home: t.home }; s.fMsg = ''; io.go('feastTripEdit'); return true; }
    case 'fTripSave': case 'fTripAuto': case 'fTripUse': {
      const y = act === 'fTripSave' ? s.fTripF.year : year(), t = tripF(io, y), trip = fc.tripOf(io.trips(), y);
      let leave = '', home = '';
      if (act === 'fTripSave') { const r = fc.cleanTripDays(s.fTripF, y); if (r.error) return msg(r.error); leave = r.leave === t.auto.leave ? '' : r.leave; home = r.home === t.auto.home ? '' : r.home; }
      if (act === 'fTripUse') { leave = d.k === 'leave' ? '' : trip?.data.leave || ''; home = d.k === 'home' ? '' : trip?.data.home || ''; }
      const was = trip?.data;
      await io.save('feast_trips', fc.feastTripId(y), { ...(was || { site: '' }), year: y, leave, home });
      const now = tripF(io, y);
      s.fTripF = null; s.fMsg = '';
      if (act === 'fTripUse') io.render(); else io.go('feast');
      io.undo(fc.leaveText(now) + '.', async () => { await io.save('feast_trips', fc.feastTripId(y), was || { year: y, site: '' }); io.render(); });
      return true;
    }
    case 'fPlanNew': {
      const y = year(), t = tripF(io, y), date = t.days.includes(d.d) ? d.d : t.days.includes(s.fDay) ? s.fDay : t.days[0];
      s.fPlanF = blankPlan(io, y, date, d.slot || 'dinner');
      if (d.place) { const r = io.places().find((x) => x.id === d.place); if (r) Object.assign(s.fPlanF, { at: 'place', place: r.id, slot: r.data.kind === 'do' ? 'other' : s.fPlanF.slot }); }
      s.fPlanBack = d.place ? 'feastPlace' : s.screen === 'feast' ? 'feast' : 'feastDay'; s.fMsg = ''; io.go('feastPlanEdit'); return true;
    }
    case 'fPlanOpen': { const r = plansF(io).find((x) => x.id === d.id); if (!r) return true; s.fPlanF = { ...blankPlan(io, r.data.year, r.data.date, r.data.slot), ...r.data, id: r.id, cost: r.data.cost ?? '', who: [...(r.data.who || [])], also: [] }; io.started?.(s.fPlanF); s.fPlanBack = 'feastDay'; s.fMsg = ''; io.go('feastPlanEdit'); return true; }
    case 'fpDay': p.date = d.v; if (p.slot === 'church') { const t = tripF(io, p.year); if (!fc.isFeastDay(t.feast, d.v)) p.slot = 'other'; } p.also = (p.also || []).filter((x) => x !== d.v); io.render(); return true;
    case 'fpSlot': { const wasMeal = fc.slotOf(p.slot).meal, meal = fc.slotOf(d.v).meal; p.slot = d.v; if (wasMeal !== meal || d.v === 'church') Object.assign(p, { at: d.v === 'church' ? 'words' : '', place: '', stay: '', friend: '', recipe: '' }); io.render(); return true; }
    case 'fpPlace': Object.assign(p, p.at === 'place' && p.place === d.v ? { at: '', place: '' } : { at: 'place', place: d.v, stay: '', friend: '', words: '' }); io.render(); return true;
    case 'fpStay': Object.assign(p, p.at === 'stay' && p.stay === d.v ? { at: '', stay: '' } : { at: 'stay', stay: d.v, place: '', friend: '', words: '' }); io.render(); return true;
    case 'fpIn': Object.assign(p, p.at === 'in' ? { at: '', recipe: '' } : { at: 'in', place: '', stay: '', friend: '' }); io.render(); return true;
    case 'fpFriend': Object.assign(p, p.at === 'friend' && p.friend === d.v ? { at: '', friend: '' } : { at: 'friend', friend: d.v, place: '', stay: '' }); io.render(); return true;
    case 'fpRecipe': p.recipe = p.recipe === d.v ? '' : d.v; io.render(); return true;
    case 'fpNew': Object.assign(p, { at: 'new', place: '', stay: '', friend: '' }); io.render(); globalThis.document?.querySelector('[data-ff="pNewName"]')?.focus(); return true;
    case 'fpWord': p.words = String(p.words).toLowerCase() === d.v.toLowerCase() ? '' : d.v; p.at = 'words'; io.render(); return true;
    case 'fpAlso': p.also = (p.also || []).includes(d.v) ? p.also.filter((x) => x !== d.v) : [...(p.also || []), d.v]; io.render(); return true;
    case 'fpWho': p.who = p.who.includes(d.v) ? p.who.filter((k) => k !== d.v) : [...p.who, d.v]; io.render(); return true;
    case 'fpCancel': { const b = s.fPlanBack || 'feastDay'; if (b === 'feastDay') s.fDay = p?.date || s.fDay; s.fPlanF = null; s.fMsg = ''; io.go(b); return true; }
    case 'fpSave': {
      const t = tripF(io, p.year);
      let made = null, form = { ...p };
      if (p.at === 'new') {
        const r = fc.cleanPlace({ kind: fc.planKind(p), name: p.newName, cat: p.newCat }, p.year, io.today());
        if (r.error) return msg(r.error);
        form = { ...p, at: 'place', place: 'new' };
      }
      if (p.slot === 'church') form.at = 'words';
      const r = fc.cleanPlan(form, p.year, t.days);
      if (r.error) return msg(r.error);
      if (p.at === 'new') { made = await io.save('feast_places', null, fc.cleanPlace({ kind: fc.planKind(p), name: p.newName, cat: p.newCat }, p.year, io.today()).data); r.data.place = made; }
      const was = p.id && plansF(io).find((x) => x.id === p.id), id = await io.save('feast_plans', p.id, r.data, p), more = [];
      if (!p.id && p.slot === 'church') for (const dd of (p.also || []).filter((x) => t.days.includes(x))) more.push(await io.save('feast_plans', null, { ...r.data, date: dd }));
      // A place picked the older way for this day is in a meal now: its one-day pick is done with.
      const pl = r.data.at === 'place' && io.places().find((x) => x.id === r.data.place), oldDay = pl && pl.data.day === r.data.date ? pl.data : null;
      if (oldDay) await io.save('feast_places', pl.id, { ...oldDay, day: '' });
      const b = s.fPlanBack || 'feastDay'; s.fDay = r.data.date; s.fCard = { year: p.year, day: r.data.date }; s.fPlanF = null; s.fMsg = ''; io.go(b);
      const label = fc.planLabel(r.data, lookF(io)), what = fc.slotOf(r.data.slot).meal ? `${fc.slotOf(r.data.slot).name}: ${label}` : label;
      io.undo(`${what}, ${dayShort(r.data.date)}${more.length ? ` and ${more.length} more day${more.length > 1 ? 's' : ''}` : ''}.`, async () => {
        if (was) await io.save('feast_plans', was.id, was.data); else await io.remove('feast_plans', id);
        for (const x of more) await io.remove('feast_plans', x);
        if (made) await io.remove('feast_places', made);
        if (oldDay) await io.save('feast_places', pl.id, oldDay);
        io.render();
      });
      return true;
    }
    case 'fpRemove': {
      const was = p?.id && plansF(io).find((x) => x.id === p.id);
      if (!was) return true;
      await io.remove('feast_plans', was.id);
      s.fDay = was.data.date; s.fPlanF = null; io.go('feastDay');
      io.undo(`Removed ${fc.planLabel(was.data, lookF(io))}.`, async () => { await io.save('feast_plans', was.id, was.data); io.render(); });
      return true;
    }
    case 'fWaitPut': {
      const r = io.places().find((x) => x.id === d.id), y = year();
      if (!r) return true;
      const plan = { ...blankPlan(io, y, r.data.day, d.slot), at: 'place', place: r.id }, ok = fc.cleanPlan(plan, y, tripF(io, y).days);
      if (ok.error) return msg(ok.error);
      const id = await io.save('feast_plans', null, ok.data), was = r.data;
      await io.save('feast_places', r.id, { ...was, day: '' });
      io.undo(`${fc.slotOf(d.slot).meal ? fc.slotOf(d.slot).name + ': ' : ''}${was.name}.`, async () => { await io.remove('feast_plans', id); await io.save('feast_places', r.id, was); io.render(); });
      io.render(); return true;
    }
    case 'fWaitNo': {
      const r = io.places().find((x) => x.id === d.id);
      if (!r) return true;
      const was = r.data; await io.save('feast_places', r.id, { ...was, day: '' });
      io.undo(`${was.name}: not this day.`, async () => { await io.save('feast_places', r.id, was); io.render(); });
      io.render(); return true;
    }
    // Log expense from a plan: Who paid? first, then Log Feast expense with the place, day and category filled in.
    case 'fPlanPay': {
      const r = plansF(io).find((x) => x.id === d.id);
      if (!r) return true;
      const pd = r.data, y = pd.year, m = io.money(y), keys = fc.paidChoices(m.accounts, m.envs).map((c) => c.key), today = io.today();
      const pl = pd.at === 'place' ? io.places().find((x) => x.id === pd.place) : null;
      s.fLog = { year: y, step: 'who', pad: '', paidKey: keys.includes(s.fLastPaid) ? s.fLastPaid : keys[0], kind: pl ? pl.data.kind : 'none', place: pl ? pl.id : null, isNew: false, newName: '', newCat: '', stay: null,
        catId: fc.catForPick(fc.planKind(pd), io.feastCats(y), s.lastCat), date: pd.date <= today ? pd.date : today, note: pl ? '' : fc.planLabel(pd, lookF(io)).slice(0, 120), back: 'feastDay', msg: '', plan: r.id };
      s.fDay = pd.date; io.go('feastLog'); return true;
    }
    case 'fmWho': {
      const x = s.fLog, r = x && plansF(io).find((q) => q.id === x.plan);
      if (!r) return true;
      if (d.v === 'me') { x.step = 'amount'; io.render(); return true; }
      const pd = r.data, what = `${fc.slotOf(pd.slot).meal ? fc.slotOf(pd.slot).name + ' at ' : ''}${fc.planLabel(pd, lookF(io)).replace(/^At /, '')}`.slice(0, 80);
      if (d.v === 'split') {
        const people = (pd.who || []).filter((k) => k !== 'me').map((k) => ({ key: k, who: fc.keyWho(k), name: nameOfF(io, k) }));
        s.fShared = { id: null, year: pd.year, what, amount: '', paidOn: x.date, people, me: true, split: 'even', kidShare: 1, amounts: {}, tithe: false, catId: x.catId, env: '', titheExpense: null, plan: r.id, place: x.place, back: 'feastDay' };
        s.fFind = ''; s.fWhoFor = 'shared'; s.fMsg = ''; s.fLog = null; io.go('feastSharedEdit'); return true;
      }
      const first = (pd.who || []).find((k) => k !== 'me') || fc.feastPeople(io.trips(), pd.year)[0] || '';
      s.fGift = { id: null, year: pd.year, key: first, who: first && fc.keyWho(first), name: first ? nameOfF(io, first) : '', what, amount: '', on: x.date, note: '', finding: false, plan: r.id, back: 'feastDay' };
      s.fFind = ''; s.fWhoFor = 'gift'; s.fMsg = ''; s.fLog = null; io.go('feastGift'); return true;
    }
  }
  return false;
}
// A place's page: the days the planner has it, and Plan it (0.60.0). Its older one-day pick shows until it's in a meal.
function plannedHereF(io, d) {
  if (!d.id) return '';
  const list = plansF(io).filter((r) => r.data.at === 'place' && r.data.place === d.id).sort((a, b) => a.data.date.localeCompare(b.data.date));
  const old = d.day && !fc.plannedOn(plansF(io), d.id, d.day) ? d.day : '';
  return `<div class="stack"><span class="label">Planned</span>
    ${list.map((r) => `<button class="evrow" data-act="fDayOpen" data-y="${d.year}" data-d="${r.data.date}"><span class="what">${escF(dayShort(r.data.date))} · ${escF(fc.slotOf(r.data.slot).name)}${r.data.time ? `<div class="muted small" style="font-weight:400">${escF(fc.timeText(r.data))}</div>` : ''}</span>${chevF()}</button>`).join('')}
    ${old ? `<button class="evrow" data-act="fDayOpen" data-y="${d.year}" data-d="${old}"><span class="what">${escF(dayShort(old))}<div class="muted small" style="font-weight:400">Picked for this day. Open it to put it in a meal.</div></span>${chevF()}</button>` : ''}
    ${!list.length && !old ? '<span class="muted small">Not on a day yet.</span>' : ''}
    ${io.canEdit() ? `<button class="btn2" data-act="fPlanNew" data-place="${escF(d.id)}" data-d="${escF(old || '')}" data-slot="${d.kind === 'do' ? 'other' : 'dinner'}">${icon('plus', 20)} Plan it</button>` : ''}</div>`;
}

// ---------- the Feast's services (version 0.61.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P2) ----------
// The Services tile (the whole Feast, every day and both services at once) and the Services on each
// day of the planner: two doors to the same 'services' records (core/feast.js has their shape).
// More from io:
//   io.services()          services records [{ id, data }]
//   io.checkIns()          How I feel check-ins [{ id, date, time, mood, sick, symptoms, other, note }]
//   io.saveFeel(data) → id      io.removeFeel(id)       one How I feel check-in, through How I feel's table
//   io.studyEntries()      Bible study's records [{ id, data }] (the sermon for a service)
//   io.mySpeakers()        her own speakers { [id]: data }     io.saveSpeaker(id, data)
//   io.loadCogwa() → the COGWA list module (fetched the first time; the prototype has it built in)
//   io.now() → 'HH:MM'     io.svcRemind() → 'HH:MM' | ''     io.setSvcRemind(v)
// io.st: fSvc (a service's form), fSvcT (the service times), fPaste (Paste the speaker list).
const svcRecsF = (io) => io.services?.() || [];
const svcF = (io, year) => { const t = tripF(io, year); return { t, trip: fc.tripOf(io.trips(), year) }; };
// COGWA's ministers, fetched the first time a services page needs them (as Bible study does).
let svcCogwaAsk = null;
export function svcCogwa(io) {
  if (sdF.cogwaLoaded() || svcCogwaAsk || !io.loadCogwa) return;
  svcCogwaAsk = Promise.resolve().then(() => io.loadCogwa()).then((m) => { sdF.useCogwa(m); io.render(); }).catch(() => {}).finally(() => { svcCogwaAsk = null; });
}
const svcSpeakersF = (io) => sdF.allSpeakers(io.mySpeakers?.() || {});
const svcAllOf = (io, year) => { const { t, trip } = svcF(io, year), recs = svcRecsF(io); return t ? t.feast.days.flatMap((d) => fc.servicesOn(t.feast, trip, recs, d)) : []; };
// "Mon 10/18 · 10:00 am service" at the Feast, "Sat 12/05 · Sabbath service" the rest of the year (0.71.0).
const svcWhenF = (v) => (v.kind && v.kind !== 'feast' && v.name ? `${dayShort(v.date)} · ${v.name}` : `${dayShort(v.date)} · ${formatTime(v.time)} service`);
// What core/services.js reads, for a day any time of the year.
export const svcCxF = (io) => ({ trips: io.trips(), recs: svcRecsF(io), usual: io.svcUsual?.() || [] });
// The congregations matching what's typed, or her own words. pick, own: the taps.
export function svcCongListHtml(io, q, pick, own) {
  q = (q || '').trim();
  if (!q) return '';
  const found = sdF.findCongs(sdF.allCongs(io.myCongs?.() || {}), q, sdF.usage(io.studyEntries?.() || []).cg).slice(0, 6);
  return found.map((c) => `<button class="evrow" data-act="${pick}" data-id="${escF(c.id)}"><span class="what">${escF(sdF.congName(c))}</span></button>`).join('')
    + `<button class="evrow" data-act="${own}"><span class="what">${icon('plus', 20)} Use “${escF(sdF.tidyName(q))}”</span></button>`;
}
export const svcCongRefF = (io, id) => sdF.congRef(sdF.allCongs(io.myCongs?.() || {}).find((c) => c.id === id));
export const svcPlaceText = (v) => sdF.congName(v.place) || v.placeText || '';
// "Sermon in Bible study: Matthew 5"
export const svcSermonLine = (io, v, list) => { const e = fc.svcSermons(io.studyEntries?.() || [], list)[v.id]; return e ? `Sermon in Bible study: ${fc.sermonText(e)}` : ''; };
export const svcMarkChips = (v) => `<div class="chips">${Object.entries(fc.SVC_STATUS).map(([k, w]) => `<button class="chip" data-act="svMark" data-id="${escF(v.id)}" data-v="${k}">${escF(w)}</button>`).join('')}</div>`;

// The day page's Services, first on each Feast day.
function svcDayHtml(io, cx, t, day) {
  const year = cx.year, list = fc.servicesOn(t.feast, fc.tripOf(io.trips(), year), svcRecsF(io), day), times = fc.svcTimesOf(fc.tripOf(io.trips(), year)), now = io.now?.() || '00:00';
  const add = cx.canEdit && (times.every || times.holy) && list.length < 2 ? `<button class="btn2" data-act="svNew" data-d="${day}" aria-label="Add a service">${icon('plus', 20)} Add</button>` : '';
  const row = (v) => {
    const st = fc.svcStatusText(v), sermon = (v.status === 'went' || v.status === 'online') ? svcSermonLine(io, v, list) : '', started = fc.svcStarted(v, cx.today, now);
    return `<div class="stack" style="gap:0.3rem;padding:0.5rem 0;border-top:1px solid var(--line)">
      <button ${plainBtn} data-act="svOpen" data-id="${escF(v.id)}"><strong>${escF(formatTime(v.time))} service</strong><div class="muted small" style="font-weight:400">${escF(fc.svcSpeaker(v) || 'Speaker not known yet')}</div>${st ? `<div class="small" style="font-weight:400"><strong>${escF(st)}</strong></div>` : ''}${sermon ? `<div class="small" style="font-weight:400">${escF(sermon)}</div>` : ''}${v.note ? `<div class="small" style="font-weight:400">${escF(v.note)}</div>` : ''}</button>
      ${cx.canEdit && started && !v.status ? svcMarkChips(v) : ''}
      ${cx.canEdit && (v.status === 'went' || v.status === 'online') && !sermon ? `<button class="btn2" data-act="svSermon" data-id="${escF(v.id)}" style="align-self:flex-start">${icon('book', 20)} Add the sermon to Bible study</button>` : ''}</div>`;
  };
  const empty = times.every || times.holy ? `<p class="muted" style="margin:0">No service this day.</p>`
    : `<p class="muted" style="margin:0">${cx.canEdit ? 'What time are services?' : 'No service times yet.'}</p>${cx.canEdit ? `<button class="btn2" data-act="svTimes" style="margin-top:0.4rem">Add the service times</button>` : ''}`;
  return `<section class="card"><div class="kv" style="align-items:center;border:0;padding:0 0 0.3rem"><span class="label" style="margin:0">Services</span>${add}</div>
    ${list.length ? list.map(row).join('') : empty}</section>`;
}
// The card's lines: services in time order with the day's plans, Went once one has started today.
function svcCardItems(io, cx, t, day) {
  if (!fc.isFeastDay(t.feast, day)) return [];
  const trip = fc.tripOf(io.trips(), cx.year), times = fc.svcTimesOf(trip), now = io.now?.() || '00:00';
  if (!times.every && !times.holy) return cx.canEdit ? [{ at: '10:00', html: `<div class="kv" style="align-items:center;gap:0.5rem"><span>Services · <span class="muted">times not set</span></span><button class="btn2" data-act="svTimes">Add the times</button></div>` }] : [];
  return fc.servicesOn(t.feast, trip, svcRecsF(io), day).map((v) => {
    const what = `Service${fc.svcSpeaker(v) ? ' · ' + fc.svcSpeaker(v) : ''}${v.status ? ' · ' + fc.svcStatusText(v) : ''}`;
    const html = cx.canEdit && !v.status && day === cx.today && fc.svcStarted(v, cx.today, now)
      ? `<div class="kv" style="align-items:center;gap:0.5rem"><span><span class="muted small">${escF(formatTime(v.time))}</span><br>${escF(what)}</span><button class="btn2" data-act="svMark" data-id="${escF(v.id)}" data-v="went">Went</button></div>`
      : `<button class="kv" data-act="fDayOpen" data-d="${day}" style="width:100%;align-items:center;gap:0.5rem;background:none;border-left:0;border-right:0;border-bottom:0;color:inherit;font:inherit;text-align:left;cursor:pointer"><span><span class="muted small">${escF(formatTime(v.time))}</span><br>${escF(what)}</span>${chevF()}</button>`;
    return { at: v.time, html };
  });
}
// The Feast page's tile line: "Went 5 · Missed 1", "10:00 am every day", or "Add the service times".
function svcTileLine(io, cx) {
  const times = fc.svcTimesOf(cx.trip), c = fc.svcCounts(svcAllOf(io, cx.year));
  return fc.svcCountsText(c) || (times.every || times.holy ? `${c.of} service${c.of === 1 ? '' : 's'}` : 'Add the service times');
}

// ---- the Services tile: the whole Feast ----
export const svcsTitle = () => 'Services';
export function svcsHtml(io) {
  const cx = feastCx(io), { t, trip } = svcF(io, cx.year);
  if (!t) return '<main class="screen"><section class="card"><p style="margin:0">That Feast isn’t on the calendar.</p></section></main>';
  const times = fc.svcTimesOf(trip), recs = svcRecsF(io), all = svcAllOf(io, cx.year), counts = fc.svcCountsText(fc.svcCounts(all));
  const day = (d) => { const list = fc.servicesOn(t.feast, trip, recs, d);
    return `<div style="padding:0.4rem 0 0.2rem"><span class="label">${escF(dayShort(d))} · ${escF(fc.dayKind(t.feast, d))}</span></div>
      ${list.length ? list.map((v) => `<button class="evrow" data-act="svOpen" data-id="${escF(v.id)}"><span class="what">${escF(formatTime(v.time))} · ${escF(fc.svcSpeaker(v) || 'Speaker not known yet')}${fc.svcStatusText(v) ? `<div class="muted small" style="font-weight:400">${escF(fc.svcStatusText(v))}</div>` : ''}</span>${chevF()}</button>`).join('')
        : `<button class="evrow" data-act="svNew" data-d="${d}"${cx.canEdit ? '' : ' disabled'}><span class="what muted" style="font-weight:400">No service</span>${chevF()}</button>`}`; };
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">Service times</p>
      <p style="margin:0">${escF(fc.svcTimesText(times) || 'Not set yet. Type them once and they fill every day.')}</p>
      ${cx.canEdit ? `<button class="btn2" data-act="svTimes">${times.every || times.holy ? 'Change the times' : 'Add the service times'}</button>` : ''}</section>
    ${counts ? `<section class="card"><p style="margin:0"><strong>${escF(counts)}</strong></p></section>` : ''}
    ${cx.canEdit && all.length ? `<button class="btn2" data-act="svPaste">${icon('list', 20)} Paste the speaker list</button>` : ''}
    ${all.length || times.every || times.holy ? `<section class="card">${t.feast.days.map(day).join('')}</section>` : ''}
    <button class="btn2" data-act="fBack">Back to the Feast</button></main>`;
}

// ---- the service times, typed once ----
export function svcTimesHtml(io) {
  const x = io.st.fSvcT;
  if (!x) return '<main class="screen"></main>';
  return `<main class="screen"><section class="card stack">
    <label class="stack"><span class="label">Every day</span><input class="input" type="time" data-ff="svEvery" value="${escF(x.every)}"></label>
    <label class="stack"><span class="label">Also on the holy days (optional)</span><input class="input" type="time" data-ff="svHoly" value="${escF(x.holy)}"></label>
    <span class="muted small">They fill every day of the Feast; the second time is for the first holy day and the Last Great Day. You can change a day on its own.</span>
    ${msgF(io.st.fMsg)}</section>
    <button class="btn main" data-act="svTimesSave">Save</button>
    <button class="btn2" data-act="svCancel">Cancel</button></main>`;
}

// ---- a service ----
export const svcTitle = (io) => (io.st.fSvc ? svcWhenF(io.st.fSvc) : 'A service');
export function svcSpListHtml(io) {
  const x = io.st.fSvc, q = (x?.ui.spText || '').trim();
  // The congregation's own speakers show before she types, and first as she does (0.71.0).
  const at = x?.place ? sdF.speakersAt(svcSpeakersF(io), x.place.id).map((y) => y.speaker) : [];
  if (!q) return at.slice(0, 6).map((p) => `<button class="evrow" data-act="svSpPick" data-id="${escF(p.id)}"><span class="what">${escF(sdF.speakerName(p))}<div class="muted small" style="font-weight:400">${escF(sdF.roleAt(p, x.place.id) || 'Speaker')} at ${escF(sdF.congName(x.place))}</div></span></button>`).join('');
  const here = new Set(at.map((p) => p.id)), hits = sdF.findSpeakers(svcSpeakersF(io), q);
  const found = [...hits.filter((p) => here.has(p.id)), ...hits.filter((p) => !here.has(p.id))].slice(0, 6);
  return found.map((p) => `<button class="evrow" data-act="svSpPick" data-id="${escF(p.id)}"><span class="what">${escF(sdF.speakerName(p))}${p.mine ? '<div class="muted small" style="font-weight:400">Your speaker</div>' : ''}</span></button>`).join('')
    + `<button class="evrow" data-act="svSpNew"><span class="what">${icon('plus', 20)} Add “${escF(sdF.tidyName(q))}”</span></button>`;
}
export function svcHtml(io) {
  const s = io.st, x = s.fSvc;
  if (!x) return '<main class="screen"></main>';
  svcCogwa(io);
  const today = io.today(), started = fc.svcStarted(x, today, io.now?.() || '00:00') && (!!x.time || x.date < today);
  const ch = (act, v, on, label) => `<button class="chip" data-act="${act}" data-v="${escF(v)}" aria-pressed="${!!on}">${escF(label)}</button>`;
  const who = fc.svcSpeaker(x);
  const speaker = who ? `<div class="stack"><span class="label">Speaker</span><div class="row" style="align-items:center;flex-wrap:nowrap"><strong style="flex:1">${escF(who)}${x.speaker ? '' : '<span class="muted small" style="font-weight:400"> · as typed</span>'}</strong><button class="btn2" style="flex:0 0 auto" data-act="svSpClear">Change</button></div></div>`
    : `<label class="stack"><span class="label">Speaker (optional)</span><input class="input" data-ff="svSp" value="${escF(x.ui.spText)}" autocomplete="off" placeholder="Type a first or last name"></label><div id="svSpList">${svcSpListHtml(io)}</div>`;
  const sick = x.why === 'sick' ? svcSickHtml(io, x) : '';
  // Where, for a service that isn't the Feast's (0.71.0): her congregation, or another for this one.
  const placeName = svcPlaceText(x), where = x.kind === 'feast' ? '' : placeName ? `<div class="stack"><span class="label">Where</span><div class="row" style="align-items:center;flex-wrap:nowrap"><strong style="flex:1">${escF(placeName)}</strong><button class="btn2" style="flex:0 0 auto" data-act="svCgClear">Change</button></div></div>`
    : `<label class="stack"><span class="label">Where (optional)</span><input class="input" data-ff="svCg" value="${escF(x.ui.cgText)}" autocomplete="off" placeholder="Type a city or state"></label><div id="svCgList">${svcCongListHtml(io, x.ui.cgText, 'svCgPick', 'svCgOwn')}</div>`;
  const sickToday = x.kind !== 'feast' && !(x.status === 'missed' && x.why === 'sick') && !['went', 'online'].includes(x.status) && svcSickOn(io, x.date).length ? svcSickHtml(io, x) : '';
  return `<main class="screen">
    <section class="card stack">
      <label class="stack"><span class="label">Time</span><input class="input" type="time" data-ff="svTime" value="${escF(x.time)}"></label>${where}
      ${speaker}</section>
    <section class="card stack">${sickToday}${started ? `<div><span class="label">What happened?</span><div class="chips">${Object.entries(fc.SVC_STATUS).map(([k, w]) => ch('svStatus', k, x.status === k, w)).join('')}</div></div>
      ${x.status === 'missed' ? `<div><span class="label">Why?</span><div class="chips">${fc.SVC_WHY.map(([k, w]) => ch('svWhy', k, x.why === k, w)).join('')}</div></div>
        ${x.why === 'other' ? fieldF('Why', 'svWhyText', x.whyText, ' maxlength="60" placeholder="For example Flat tire"') : ''}${sick}` : ''}`
      : '<p class="muted small" style="margin:0">Once it starts: Went, Watched online or Missed.</p>'}
      ${noteF(x.note)}
      ${msgF(s.fMsg)}</section>
    ${offeringDay(x.date) && io.canEdit() && fc.canLogFeast(Number(x.date.slice(0, 4)), today) ? `<button class="btn2" data-act="feastLog" data-y="${x.date.slice(0, 4)}" data-d="${escF(x.date)}" data-hd="${offeringDay(x.date)}" data-back="feastSvc">${icon('tithe', 20)} Offering</button>` : ''}
    <button class="btn main" data-act="svSave">Save</button>
    <button class="btn2" data-act="svCancel">Cancel</button>
    ${x.own || x.base ? '<button class="btn2" data-act="svOff">No service this day</button>' : ''}</main>`;
}
// Missed because sick, tied to How I feel: what she already said that day, or the face and symptoms (one check-in).
export const svcSickOn = (io, date) => (io.checkIns?.() || []).filter((c) => c.date === date && c.sick).sort((a, b) => a.time.localeCompare(b.time));
function svcSickHtml(io, x) {
  const had = svcSickOn(io, x.date);
  if (had.length) {
    const sym = flDaySymptoms(had);
    return `<p class="note small" style="margin:0">You said you were sick ${x.date === io.today() ? 'today' : 'that day'} in How I feel${sym.length ? ` (${escF(sym.join(', '))})` : ''}.</p>`;
  }
  const f = x.ui.feel;
  return `<div class="stack"><span class="label">How did you feel? (optional)</span><div class="chips">${FL_FACES.map(([n, face, w]) => `<button class="chip" data-act="svFace" data-v="${n}" aria-pressed="${f.mood === n}">${face} ${escF(w)}</button>`).join('')}</div>
    <div class="chips">${FL_SYMPTOMS.filter(([id]) => id !== 'else').map(([id, w]) => `<button class="chip" data-act="svSym" data-v="${id}" aria-pressed="${f.symptoms.includes(id)}">${escF(w)}</button>`).join('')}</div>
    <span class="muted small">Saved in How I feel too, so you don’t type it twice.</span></div>`;
}

// ---- Paste the speaker list ----
export function svcPasteHtml(io) {
  const s = io.st, x = s.fPaste;
  if (!x) return '<main class="screen"></main>';
  svcCogwa(io);
  if (!x.rows) return `<main class="screen"><section class="card stack">
    <label class="stack"><span class="label">The Feast’s speaker list</span><textarea class="input" data-ff="svPasteText" rows="8" placeholder="For example&#10;Mon 10/18 10:00 Jon Smith&#10;Tue 10/19 10:00 Gary Black">${escF(x.text)}</textarea></label>
    <span class="muted small">Paste it as it was sent. Each name is matched to COGWA’s ministers and your speakers, and you say which is right.</span>
    ${msgF(s.fMsg)}</section>
    <button class="btn main" data-act="svPasteRead">Read the list</button>
    <button class="btn2" data-act="svCancel">Cancel</button></main>`;
  const sp = svcSpeakersF(io), byId = (id) => sp.find((p) => p.id === id);
  const row = (r, i) => `<section class="card stack" style="margin-top:0"><div><strong>${escF(r.target ? svcWhenF(r.target) : `${dayShort(r.date)}${r.time ? ' · ' + formatTime(r.time) : ''}`)}</strong><div class="muted small">${escF(r.line)}</div></div>
    ${r.target ? `<div class="chips">${r.cands.map((id) => `<button class="chip" data-act="svPastePick" data-i="${i}" data-v="${escF(id)}" aria-pressed="${r.pick === id}">${escF(sdF.speakerName(byId(id)))}</button>`).join('')}
      <button class="chip" data-act="svPastePick" data-i="${i}" data-v="typed" aria-pressed="${r.pick === 'typed'}">As typed: ${escF(sdF.tidyName(r.name))}</button>
      <button class="chip" data-act="svPastePick" data-i="${i}" data-v="skip" aria-pressed="${r.pick === 'skip'}">Skip</button></div>`
      : '<p class="muted small" style="margin:0">No service at that time that day. It’s left out.</p>'}</section>`;
  const n = x.rows.filter((r) => r.target && r.pick && r.pick !== 'skip').length;
  return `<main class="screen">
    ${x.rows.length ? x.rows.map(row).join('') : '<section class="card"><p style="margin:0">No services found in it. Each line needs a day (like Mon 10/18) and a name.</p></section>'}
    ${msgF(s.fMsg)}
    ${n ? `<button class="btn main" data-act="svPasteSave">Save ${n} speaker${n === 1 ? '' : 's'}</button>` : ''}
    <button class="btn2" data-act="svPasteAgain">Change the list</button>
    <button class="btn2" data-act="svCancel">Cancel</button></main>`;
}

// ---- Settings → Reminders: the night before a service or a Feast day ----
export function svcRemindHtml(io) {
  const v = io.svcRemind?.() || '';
  return `<section class="card stack"><p class="label" style="margin:0">The night before a service or Feast day</p>
    <p class="muted" style="margin:0">“A service is tomorrow”, the evening before each Sabbath and holy day service. For the Feast it’s “Your plan for tomorrow”, from the night before you leave to the night before you’re back. Tapping it opens that day.</p>
    ${v ? `<label class="stack"><span class="label">At</span><input class="input" type="time" data-ff="svRemind" value="${escF(v)}"></label><button class="btn2" data-act="svRemindSet" data-v="">Turn it off</button>`
      : '<button class="btn2" data-act="svRemindSet" data-v="19:00">Turn it on (7:00 pm)</button>'}</section>`;
}

// ---- the services' typing and taps ----
export function svcInput(e, io) {
  const t = e.target, k = t.dataset?.ff, s = io.st;
  if (k === 'svRemind') { if (/^\d{2}:\d{2}$/.test(t.value)) io.setSvcRemind?.(t.value); return true; }
  if (s.fSvcT && (k === 'svEvery' || k === 'svHoly')) { s.fSvcT[k === 'svEvery' ? 'every' : 'holy'] = t.value; return true; }
  if (s.fPaste && k === 'svPasteText') { s.fPaste.text = t.value; return true; }
  const x = s.fSvc;
  if (!x) return false;
  if (k === 'svSp') { x.ui.spText = t.value; const el = globalThis.document?.getElementById('svSpList'); if (el) el.innerHTML = svcSpListHtml(io); return true; }
  if (k === 'svCg') { x.ui.cgText = t.value; const el = globalThis.document?.getElementById('svCgList'); if (el) el.innerHTML = svcCongListHtml(io, t.value, 'svCgPick', 'svCgOwn'); return true; }
  if (k === 'svTime') { x.time = t.value; return true; }
  if (k === 'svWhyText') { x.whyText = t.value; return true; }
  if (k === 'note' && s.screen === 'feastSvc') { x.note = t.value; return true; }
  return false;
}
export const svcTapNames = ['fSvcs', 'svTimes', 'svTimesSave', 'svCancel', 'svOpen', 'svNew', 'svMark', 'svStatus', 'svWhy', 'svFace', 'svSym', 'svSpPick', 'svSpNew', 'svSpClear', 'svCgPick', 'svCgOwn', 'svCgClear', 'svSave', 'svOff', 'svSermon', 'svPaste', 'svPasteRead', 'svPastePick', 'svPasteAgain', 'svPasteSave', 'svRemindSet'];
export const svcEditTaps = ['svTimes', 'svTimesSave', 'svOpen', 'svNew', 'svMark', 'svSpNew', 'svSave', 'svOff', 'svSermon', 'svPaste', 'svPasteSave', 'svRemindSet'];
// A day's service by its id ('svc-2027-10-18-1'), as servicesOn shows it, or the free slot that day.
function svcFind(io, id) {
  const m = /^svc-(\d{4}-\d{2}-\d{2})-([12])$/.exec(id || '');
  if (!m) return null;
  const year = Number(m[1].slice(0, 4)), { t, trip } = svcF(io, year);
  if (!t || !fc.isFeastDay(t.feast, m[1])) return ysF.findYearSvc(svcCxF(io), id); // the rest of the year (0.71.0)
  const on = fc.servicesOn(t.feast, trip, svcRecsF(io), m[1]).find((v) => v.id === id);
  if (on) return on;
  const r = svcRecsF(io).find((x) => x.id === id), times = fc.svcTimesOf(trip), slot = Number(m[2]);
  const base = slot === 1 ? times.every : fc.isFeastHoly(t.feast, m[1]) ? times.holy : '';
  return { kind: 'feast', time: '', speaker: null, speakerText: '', status: '', why: '', whyText: '', note: '', feel: null, ...(r?.data || {}), off: false, id, date: m[1], slot, own: !!r, base, time: base || '' };
}
const svcForm = (v, back) => ({ ...v, speaker: v.speaker ? { ...v.speaker } : null, back, ui: { spText: '', cgText: '', feel: { mood: 0, symptoms: [] } } });
const svcRecOf = (io, id) => svcRecsF(io).find((x) => x.id === id) || null;
export async function svcAct(act, d, io) {
  const s = io.st, year = () => s.feastYear || fc.feastYearNow(io.today()), msg = (m) => { s.fMsg = m; io.render(); return true; }, x = s.fSvc;
  const back = () => (['feastSvcs', 'services', 'svcYear', 'today', 'calendar'].includes(s.screen) ? s.screen : 'feastDay'); // where she came from
  switch (act) {
    case 'fSvcs': s.fMsg = ''; io.go('feastSvcs'); return true;
    case 'svTimes': { const tr = fc.tripOf(io.trips(), year()), tm = fc.svcTimesOf(tr); s.fSvcT = { year: year(), every: tm.every || '10:00', holy: tm.holy || (tm.every ? '' : '14:00'), back: s.screen === 'feastSvcs' ? 'feastSvcs' : s.screen === 'feast' ? 'feast' : 'feastDay' }; s.fMsg = ''; io.go('feastSvcTimes'); return true; }
    case 'svCancel': { const b = s.fSvc?.back || s.fSvcT?.back || s.fPaste?.back || 'feastSvcs'; s.fSvc = null; s.fSvcT = null; s.fPaste = null; s.fMsg = ''; io.go(b); return true; }
    case 'svTimesSave': {
      const r = fc.cleanSvcTimes(s.fSvcT);
      if (r.error) return msg(r.error);
      const y = s.fSvcT.year, tr = fc.tripOf(io.trips(), y), was = tr?.data, b = s.fSvcT.back;
      await io.save('feast_trips', fc.feastTripId(y), { ...(was || { year: y, site: '' }), year: y, svc: r.svc });
      s.fSvcT = null; s.fMsg = ''; io.go(b);
      io.undo(`Services: ${fc.svcTimesText(r.svc).toLowerCase()}.`, async () => { await io.save('feast_trips', fc.feastTripId(y), was || { year: y, site: '' }); io.render(); });
      return true;
    }
    case 'svOpen': { const v = svcFind(io, d.id); if (!v) return true; s.feastYear = Number(v.date.slice(0, 4)); s.fSvc = svcForm(v, back()); io.started?.(s.fSvc); s.fMsg = ''; io.go('feastSvc'); return true; }
    case 'svNew': {
      const day = d.d || s.fDay, y = Number(day.slice(0, 4)), { t, trip } = svcF(io, y);
      if (!t || !fc.isFeastDay(t.feast, day)) { // the rest of the year (0.71.0)
        const have = ysF.servicesOnDay(svcCxF(io), day).map((v) => v.slot), slot = [1, 2].find((n) => !have.includes(n)), v = slot && svcFind(io, fc.svcId(day, slot));
        if (v) { s.fSvc = svcForm({ ...v, time: v.time || (slot === 1 ? ysF.usualTimeNow(svcCxF(io), day, io.today()) : '') }, back()); io.started?.(s.fSvc); s.fMsg = ''; io.go('feastSvc'); }
        return true;
      }
      const have = fc.servicesOn(t.feast, trip, svcRecsF(io), day).map((v) => v.slot), slot = [1, 2].find((n) => !have.includes(n));
      if (!slot) return true;
      const v = svcFind(io, fc.svcId(day, slot)); s.fSvc = svcForm({ ...v, time: v.base || '' }, back()); io.started?.(s.fSvc); s.fMsg = ''; io.go('feastSvc'); return true;
    }
    // Went and Watched online in one tap (Undo); Missed opens the service to ask why.
    case 'svMark': {
      const v = svcFind(io, d.id);
      if (!v) return true;
      if (d.v === 'missed') { s.fSvc = svcForm({ ...v, status: 'missed' }, back()); io.started?.(s.fSvc); s.fMsg = ''; io.go('feastSvc'); return true; }
      const r = ysF.cleanSvc({ ...v, status: d.v, why: '', whyText: '' });
      if (r.error) return msg(r.error);
      const was = svcRecOf(io, v.id);
      await io.save('services', v.id, r.data); io.render();
      io.undo(`${fc.SVC_STATUS[d.v]}: ${svcWhenF(v)}.`, async () => { if (was) await io.save('services', was.id, was.data); else await io.remove('services', v.id); io.render(); });
      return true;
    }
    case 'svStatus': x.status = x.status === d.v ? '' : d.v; if (x.status !== 'missed') { x.why = ''; x.whyText = ''; } io.render(); return true;
    case 'svWhy': x.why = x.why === d.v ? '' : d.v; io.render(); return true;
    case 'svFace': x.ui.feel.mood = x.ui.feel.mood === Number(d.v) ? 0 : Number(d.v); io.render(); return true;
    case 'svSym': { const f = x.ui.feel; f.symptoms = f.symptoms.includes(d.v) ? f.symptoms.filter((y) => y !== d.v) : [...f.symptoms, d.v]; io.render(); return true; }
    case 'svSpPick': { const p = svcSpeakersF(io).find((y) => y.id === d.id); if (p) { x.speaker = sdF.speakerRef(p); x.speakerText = ''; x.ui.spText = ''; } io.render(); return true; }
    case 'svCgPick': { const c = svcCongRefF(io, d.id); if (c) { x.place = c; x.placeText = ''; x.ui.cgText = ''; } io.render(); return true; }
    case 'svCgOwn': x.place = null; x.placeText = sdF.tidyName(x.ui.cgText); x.ui.cgText = ''; io.render(); return true;
    case 'svCgClear': x.place = null; x.placeText = ''; x.ui.cgText = ''; io.render(); globalThis.document?.querySelector('[data-ff="svCg"]')?.focus(); return true;
    case 'svSpClear': x.speaker = null; x.speakerText = ''; x.ui.spText = ''; io.render(); globalThis.document?.querySelector('[data-ff="svSp"]')?.focus(); return true;
    // A new name goes into her own speakers, so it's in Bible study too.
    case 'svSpNew': {
      const name = sdF.tidyName(x.ui.spText), { first, last } = sdF.splitName(name);
      if (!last) return true;
      const taken = new Set(svcSpeakersF(io).map((p) => p.id)), id = sdF.newSpeakerId(first, last, taken), data = { title: 'Mr.', first, last, congs: [], role: '', mine: true };
      await io.saveSpeaker(id, data);
      x.speaker = sdF.speakerRef({ id, ...data }); x.speakerText = ''; x.ui.spText = ''; io.render(); io.toast(`Added ${sdF.speakerName(data)} to your speakers.`); return true;
    }
    case 'svSave': case 'svOff': {
      const off = act === 'svOff', was = svcRecOf(io, x.id);
      let feelId = null, madeFeel = null;
      if (!off && x.status === 'missed' && x.why === 'sick') {
        const had = svcSickOn(io, x.date);
        if (had.length) feelId = had[0].id;
        else if (x.ui.feel.mood) {
          const c = flClean({ date: x.date, time: x.time || '12:00', mood: x.ui.feel.mood, sick: true, symptoms: x.ui.feel.symptoms, other: '', note: '' }, io.today());
          if (c.error) return msg(c.error);
          madeFeel = feelId = await io.saveFeel(c.checkIn);
        }
      }
      const r = ysF.cleanSvc(off ? { ...(was?.data || x), kind: x.kind, date: x.date, slot: x.slot, off: true } : { ...x, feel: feelId || (x.why === 'sick' ? x.feel : null) });
      if (r.error) { if (madeFeel) await io.removeFeel(madeFeel); return msg(r.error); }
      // A day's time that's the same as the Feast's is kept as the Feast's, so changing those changes it too.
      if (!off && x.kind === 'feast' && r.data.time === x.base) r.data.time = '';
      const data = r.data, b = x.back || 'feastDay';
      if (!off && !was && !data.time && !data.speaker && !data.speakerText && !data.status && !data.note && !data.place && !data.placeText) { s.fSvc = null; s.fMsg = ''; s.fDay = x.date; io.go(b); return true; }
      if (!data.time && !off) data.time = '';
      await io.save('services', x.id, data, x);
      s.fSvc = null; s.fMsg = ''; s.fDay = x.date; s.fCard = { year: Number(x.date.slice(0, 4)), day: x.date }; io.go(b);
      io.undo(off ? `No service: ${svcWhenF(x)}.` : `Saved the ${svcWhenF({ ...x, time: data.time || x.base || x.time })}.`, async () => {
        if (was) await io.save('services', was.id, was.data); else await io.remove('services', x.id);
        if (madeFeel) await io.removeFeel(madeFeel);
        io.render();
      });
      return true;
    }
    // Add the sermon to Bible study: its Sermon form with the day and the speaker, back to here after.
    case 'svSermon': {
      const v = svcFind(io, d.id);
      if (!v) return true;
      s.sForm = { ...newForm('sermon', v.date), speaker: v.speaker ? { ...v.speaker } : null, cong: v.place ? { ...v.place } : null, back: back() };
      s.fDay = v.date; s.sMsg = ''; io.go('studyEdit'); return true;
    }
    case 'svPaste': s.fPaste = { year: year(), text: '', rows: null, back: 'feastSvcs' }; s.fMsg = ''; io.go('feastSvcPaste'); return true;
    case 'svPasteAgain': s.fPaste.rows = null; s.fMsg = ''; io.render(); return true;
    case 'svPasteRead': {
      const p = s.fPaste, y = p.year, { t, trip } = svcF(io, y);
      if (!p.text.trim()) return msg('Paste the list first.');
      if (!sdF.cogwaLoaded() && io.loadCogwa) { try { sdF.useCogwa(await io.loadCogwa()); } catch { /* her own speakers still match */ } }
      const recs = svcRecsF(io), sp = svcSpeakersF(io);
      p.rows = fc.parseSpeakerList(p.text, y).filter((r) => fc.isFeastDay(t.feast, r.date)).map((r) => {
        const target = fc.svcForLine(t.feast, trip, recs, r), cands = fc.matchSpeakers(sp, r.name).slice(0, 4).map((q) => q.id);
        return { ...r, target, cands, pick: target && cands.length === 1 ? cands[0] : '' };
      });
      s.fMsg = ''; io.render(); return true;
    }
    case 'svPastePick': { const r = s.fPaste.rows[Number(d.i)]; if (r) r.pick = r.pick === d.v ? '' : d.v; s.fMsg = ''; io.render(); return true; }
    case 'svPasteSave': {
      const p = s.fPaste, open = p.rows.filter((r) => r.target && !r.pick).length;
      if (open) return msg(`${open} still need${open === 1 ? 's' : ''} a speaker picked, As typed or Skip.`);
      const sp = svcSpeakersF(io), done = [];
      for (const r of p.rows.filter((q) => q.target && q.pick !== 'skip')) {
        const v = svcFind(io, r.target.id), was = svcRecOf(io, v.id);
        const ok = fc.cleanFeastSvc({ ...v, time: v.time === v.base ? v.base : v.time, speaker: r.pick === 'typed' ? null : sdF.speakerRef(sp.find((q) => q.id === r.pick)), speakerText: r.pick === 'typed' ? sdF.tidyName(r.name) : '' });
        if (ok.error) continue;
        if (ok.data.time === v.base) ok.data.time = '';
        await io.save('services', v.id, ok.data); done.push([v.id, was]);
      }
      s.fPaste = null; s.fMsg = ''; io.go('feastSvcs');
      io.undo(`Saved ${done.length} speaker${done.length === 1 ? '' : 's'}.`, async () => { for (const [id, was] of done) { if (was) await io.save('services', id, was.data); else await io.remove('services', id); } io.render(); });
      return true;
    }
    case 'svRemindSet': { const was = io.svcRemind?.() || ''; await io.setSvcRemind?.(d.v); io.render(); io.undo(d.v ? `The night before: on, at ${formatTime(d.v)}.` : 'The night before: off.', async () => { await io.setSvcRemind?.(was); io.render(); }); return true; }
  }
  return false;
}

// ---------- the journal and the print (version 0.62.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P3) ----------
// A Journal tile on the Feast page (the whole Feast, newest day first) and Log journal entry on each
// day of the planner and on today's card, as many entries a day as she likes. What Lifehack already
// knows about a day shows above its entries, so she doesn't write it twice. Print: the plan to carry
// before and during the Feast, the whole Feast after (a cover, a page a day, the money last).
// More from io:
//   io.journal()           feast_journal records [{ id, data }]
//   io.photo() → { id, kind } | null    a photo from the camera or her gallery, shrunk to 1,200 px and locked
//   io.fileHtml(file, title)   its See it button      io.dropFile(file)   a photo not kept
//   io.photoUrl(file) → a picture's address, or '' while it's on its way (the app fetches it, then draws again)
//   io.undo(text, fn, fileIds)   fileIds: photos to remove once the Undo is gone
// io.st: fJour (an entry's form), fPrint ({ year, what: 'carry' | 'feast', back }).
const journalF = (io) => io.journal?.() || [];
// What's already known about a day (core/feast.js journalKnown).
function knownF(io, year, t, day) {
  const trip = fc.tripOf(io.trips(), year), svcs = fc.isFeastDay(t.feast, day) ? fc.servicesOn(t.feast, trip, svcRecsF(io), day) : [], m = io.money(year);
  return fc.journalKnown({ date: day, checkIns: (io.checkIns?.() || []).filter((c) => c.date === day), services: svcs, sermons: fc.svcSermons(io.studyEntries?.() || [], svcs),
    plans: fc.plansOn(plansF(io).filter((r) => r.data.year === year), day), places: io.places().filter((r) => r.data.year === year), spent: m.ready ? fc.daySpent(m.expenses, year, day) : 0,
    gifts: io.gifts().filter((r) => r.data.year === year), look: { ...lookF(io), who: (k, n) => nameOfF(io, k, n) } });
}
const knownHtmlF = (lines, cls = 'muted small') => `<div class="stack" style="gap:0.15rem">${lines.map((l) => `<span class="${cls}">${escF(l.text)}</span>`).join('')}</div>`;
const jPicsF = (io, photos) => (photos?.length ? `<div class="jpics">${photos.map((p) => { const u = io.photoUrl?.(p) || ''; return u ? `<img src="${escF(u)}" alt="Photo">` : '<span class="jpic0">Photo</span>'; }).join('')}</div>` : '');
// One entry: the time it was written, her words and her photos. Tapping it changes it.
function jEntryF(io, r, canEdit) {
  const e = r.data, inner = `<span class="muted small">${escF(formatTime(e.at))}</span>${e.text ? `<div style="font-weight:400;white-space:pre-wrap">${escF(e.text)}</div>` : ''}${jPicsF(io, e.photos)}`;
  return `<div style="padding-top:0.5rem;border-top:1px solid var(--line)">${canEdit ? `<button data-act="fjOpen" data-id="${escF(r.id)}" style="text-align:left;padding:0;min-height:0;background:none;border:0;color:inherit;font:inherit;width:100%">${inner}</button>` : `<div>${inner}</div>`}</div>`;
}
// The day's page: its Journal, once the day has come.
function journalDayF(io, cx, day) {
  const list = fc.journalOn(fc.journalOf(journalF(io), cx.year), day);
  return `<section class="card stack" style="gap:0.4rem"><span class="label" style="margin:0">Journal</span>
    ${list.length ? list.map((r) => jEntryF(io, r, cx.canEdit)).join('') : `<p class="muted" style="margin:0">${cx.canEdit ? 'How was the day? Write a few words or add a photo.' : 'Nothing written.'}</p>`}
    ${cx.canEdit ? `<button class="btn2" data-act="fjNew" data-d="${day}" style="align-self:flex-start">${icon('edit', 20)} Log journal entry</button>` : ''}</section>`;
}

// ---- the Journal tile: the whole Feast, newest day first ----
export const journalTitle = () => 'Journal';
export function journalHtml(io) {
  const cx = feastCx(io), t = tripF(io, cx.year);
  if (!t) return '<main class="screen"><section class="card"><p style="margin:0">That Feast isn’t on the calendar.</p></section></main>';
  const entries = fc.journalOf(journalF(io), cx.year), days = fc.journalDays(t, cx.today);
  const day = (d) => { const known = knownF(io, cx.year, t, d), list = fc.journalOn(entries, d);
    return `<section class="card stack" style="gap:0.4rem"><p class="label" style="margin:0">${escF(dayShort(d))} · ${escF(fc.dayKind(t.feast, d))}</p>
      ${known.length ? knownHtmlF(known) : ''}
      ${list.map((r) => jEntryF(io, r, cx.canEdit)).join('')}
      ${!known.length && !list.length && !cx.canEdit ? '<p class="muted" style="margin:0">Nothing written.</p>' : ''}
      ${cx.canEdit ? `<button class="btn2" data-act="fjNew" data-d="${d}" style="align-self:flex-start">${icon('edit', 20)} Log journal entry</button>` : ''}</section>`; };
  return `<main class="screen">
    ${days.length ? '' : `<section class="card"><p style="margin:0">Your journal starts ${escF(dayShort(t.leave))}, the day you leave home. Each day you can write how it was and add photos.</p></section>`}
    ${days.map(day).join('')}
    <button class="btn2" data-act="fPrint">${icon('print', 20)} Print</button>
    <button class="btn2" data-act="fBack">Back to the Feast</button></main>`;
}

// ---- an entry: Log journal entry, or one tapped to change ----
export const journalEditTitle = (io) => (io.st.fJour?.id ? 'Change the entry' : 'Log journal entry');
export function journalEditHtml(io) {
  const s = io.st, x = s.fJour;
  if (!x) return '<main class="screen"></main>';
  const t = tripF(io, x.year), days = t ? fc.journalDays(t, io.today()).reverse() : [], known = t ? knownF(io, x.year, t, x.date) : [];
  const chips = days.map((d) => `<button class="chip" data-act="fjDay" data-v="${d}" aria-pressed="${x.date === d}">${escF(`${fc.FEAST_WEEKDAYS[weekdayF(d)]} ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`)}</button>`).join('');
  return `<main class="screen">
    <section class="card stack"><div><span class="label">Which day?</span><div class="chips">${chips}</div></div>
      ${known.length ? `<div class="stack" style="gap:0.2rem"><span class="label" style="margin:0">Already kept for this day</span>${knownHtmlF(known)}</div>` : ''}</section>
    <section class="card stack">
      <label class="stack"><span class="label">How was it?</span><textarea class="input" data-ff="jText" rows="6" placeholder="For example The sermon on the booths, then the beach with Jen">${escF(x.text)}</textarea></label>
      <span class="muted small">Written ${escF(formatTime(x.at))}</span></section>
    <section class="card stack"><p class="label" style="margin:0">Photos (optional)</p>
      ${jPicsF(io, x.photos)}
      ${x.photos.map((p, i) => `<div class="kv"><span>Photo ${i + 1}</span><span>${io.fileHtml(p, `Photo ${i + 1}`)} <button class="link" data-act="fjPhotoOff" data-i="${i}">Take it off</button></span></div>`).join('')}
      ${x.photos.length < fc.JOURNAL_PHOTOS ? `<button class="btn2" data-act="fjPhoto">${icon('camera', 20)} Add a photo</button>` : ''}
      <span class="muted small">Up to ${fc.JOURNAL_PHOTOS}. Each is made smaller on your phone first.</span></section>
    ${msgF(s.fMsg)}
    <button class="btn main" data-act="fjSave">Save</button>
    <button class="btn2" data-act="fjCancel">Cancel</button>
    ${x.id ? '<button class="btn2" data-act="fjRemove">Remove</button>' : ''}</main>`;
}

// ---- Print: the plan to carry, or the whole Feast ----
export const feastPrintTitle = () => 'Print the Feast';
export function feastPrintHtml(io) {
  const cx = feastCx(io), t = tripF(io, cx.year);
  if (!t) return '<main class="screen"><section class="card"><p style="margin:0">That Feast isn’t on the calendar.</p></section></main>';
  const what = io.st.fPrint?.what || fc.printKindFor(t, cx.today);
  return `<main class="screen fprint">
    <div class="noprint stack"><div class="chips">${chipF('fprWhat', 'carry', what === 'carry', 'The plan to carry')}${chipF('fprWhat', 'feast', what === 'feast', 'The whole Feast')}</div>
      <span class="muted small">${what === 'carry' ? 'Each day’s times, services and places, and where you’re staying. No money and no journal.' : 'A cover, a page for each day with its journal and photos, and the money at the end.'}</span>
      <button class="btn main" data-act="print" data-what="${what === 'carry' ? 'your plan to carry' : 'your Feast'}">Print or save as PDF</button>
      <p class="small muted" style="margin:0">Your phone's print screen can also save it as a PDF to keep or send.</p></div>
    ${what === 'carry' ? carryF(io, cx, t) : wholeF(io, cx, t)}
    <button class="btn2 noprint" data-act="fPrintBack">Back</button></main>`;
}
// The plan to carry: where she's staying, then each day's services and plans in time order.
function carryF(io, cx, t) {
  const year = cx.year, trip = cx.trip, plans = plansF(io).filter((r) => r.data.year === year);
  const stays = cx.stays.map((r) => { const d = r.data, when = [d.checkIn ? `Check in ${dayShort(d.checkIn)}` : '', d.checkOut ? `Check out ${dayShort(d.checkOut)}` : ''].filter(Boolean).join(' · ');
    return `<section class="card stack" style="gap:0.2rem"><p class="label" style="margin:0">Where you’re staying</p><p style="margin:0"><strong>${escF(d.name)}</strong></p>
      ${[d.address, d.phone, when, d.confirm ? `Confirmation ${d.confirm}` : ''].filter(Boolean).map((l) => `<p style="margin:0">${escF(l)}</p>`).join('')}</section>`; }).join('');
  const day = (d) => {
    const svcs = fc.isFeastDay(t.feast, d) ? fc.servicesOn(t.feast, trip, svcRecsF(io), d) : [];
    const items = [...svcs.map((v) => ({ at: v.time, when: formatTime(v.time), what: `Service${fc.svcSpeaker(v) ? ' · ' + fc.svcSpeaker(v) : ''}`, sub: '' })),
      ...fc.plansInOrder(plans, d).map((r) => { const p = r.data, pl = p.at === 'place' ? io.places().find((q) => q.id === p.place) : null, st2 = p.at === 'stay' ? io.stays().find((q) => q.id === p.stay) : null;
        return { at: p.time || fc.slotOf(p.slot).at, when: p.time ? fc.timeText(p) : '', what: planWhat(io, p), sub: [pl?.data.where, st2?.data.address, p.where, p.who?.length > 1 ? whoNamesF(io, p.who) : ''].filter(Boolean).join(' · ') }; })]
      .sort((a, b) => a.at.localeCompare(b.at));
    return `<section class="card"><p class="label">${escF(dayShort(d))} · ${escF(fc.dayKind(t.feast, d))}</p>
      ${items.length ? items.map((x) => `<div class="kv"><span>${x.when ? `<span class="muted small">${escF(x.when)}</span><br>` : ''}${escF(x.what)}${x.sub ? `<br><span class="small">${escF(x.sub)}</span>` : ''}</span></div>`).join('') : '<p class="muted" style="margin:0">Nothing planned.</p>'}</section>`;
  };
  return `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>Feast of Tabernacles ${year}</strong></p>
      <p style="margin:0">${escF([trip?.data.site, fc.feastDatesText(cx.f)].filter(Boolean).join(' · '))}</p><p class="muted" style="margin:0">${escF(fc.leaveText(t))}</p></section>
    ${stays}${t.days.map(day).join('')}`;
}
// The whole Feast: a cover, a page for each day (what's known, then the journal with its photos), the money last.
function wholeF(io, cx, t) {
  const year = cx.year, entries = fc.journalOf(journalF(io), year), m = io.money(year), stay = cx.stays[0];
  const fams = goingF(io, year).going.filter((k) => k !== 'me').map((id) => (io.families?.() || []).find((f) => f.id === id)?.data.name).filter(Boolean);
  const went = [...fams, ...(cx.trip?.data.people || []).map((k) => nameOfF(io, k))].filter((n, i, all) => n && all.indexOf(n) === i);
  const day = (d) => { const known = knownF(io, year, t, d), list = fc.journalOn(entries, d);
    return `<section class="card stack fpday" style="gap:0.4rem"><p style="margin:0;font-size:var(--text-lg)"><strong>${escF(dayShort(d))}</strong> · ${escF(fc.dayKind(t.feast, d))}</p>
      ${known.length ? knownHtmlF(known, 'small') : ''}
      ${list.map((r) => jEntryF(io, r, false)).join('')}
      ${!known.length && !list.length ? '<p class="muted" style="margin:0">Nothing kept for this day.</p>' : ''}</section>`; };
  return `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>Feast of Tabernacles ${year}</strong></p>
      <p style="margin:0">${escF([cx.trip?.data.site, fc.feastDatesText(cx.f)].filter(Boolean).join(' · '))}</p>
      ${stay ? `<p style="margin:0">Stayed at ${escF(stay.data.name)}</p>` : ''}
      ${went.length ? `<p style="margin:0">With ${escF(went.join(', '))}</p>` : ''}
      <p class="muted" style="margin:0">${escF(fc.leaveText(t))} · ${escF(entries.length ? fc.journalLine(entries, year) : 'No journal entries')}</p></section>
    ${t.days.map(day).join('')}
    ${m.ready ? moneyCardF(io, cx, m, ' fpday') : ''}`;
}

// ---- the journal's typing and taps ----
export function journalInput(e, io) {
  const t = e.target, s = io.st;
  if (t.dataset?.ff === 'jText' && s.fJour && s.screen === 'feastJournalEdit') { s.fJour.text = t.value; return true; }
  return false;
}
export const journalTapNames = ['fJournal', 'fjNew', 'fjOpen', 'fjDay', 'fjPhoto', 'fjPhotoOff', 'fjSave', 'fjCancel', 'fjRemove', 'fPrint', 'fprWhat', 'fPrintBack'];
export const journalEditTaps = ['fjNew', 'fjOpen', 'fjPhoto', 'fjSave', 'fjRemove'];
export async function journalAct(act, d, io) {
  const s = io.st, year = () => s.feastYear || fc.feastYearNow(io.today()), x = s.fJour, msg = (m) => { s.fMsg = m; io.render(); return true; };
  const backOf = () => ({ feastJournal: 'feastJournal', feastDay: 'feastDay' }[s.screen] || 'feast');
  const leave = (b, date) => { if (b === 'feastDay' && date) s.fDay = date; s.fJour = null; s.fMsg = ''; io.go(b); };
  switch (act) {
    case 'fJournal': if (d.y) s.feastYear = Number(d.y); s.fMsg = ''; io.go('feastJournal'); return true;
    case 'fjNew': {
      const y = year(), t = tripF(io, y), days = t ? fc.journalDays(t, io.today()) : [], date = days.includes(d.d) ? d.d : days[0];
      if (!date) return true;
      s.fJour = { id: null, year: y, date, at: io.now?.() || '12:00', text: '', photos: [], orig: [], back: backOf() }; s.fMsg = ''; io.go('feastJournalEdit'); return true;
    }
    case 'fjOpen': {
      const r = journalF(io).find((q) => q.id === d.id);
      if (!r) return true;
      s.fJour = { ...r.data, id: r.id, photos: (r.data.photos || []).map((p) => ({ ...p })), orig: (r.data.photos || []).map((p) => p.id), back: backOf() }; io.started?.(s.fJour); s.fMsg = ''; io.go('feastJournalEdit'); return true;
    }
    case 'fjDay': x.date = d.v; io.render(); return true;
    case 'fjPhoto': {
      if (x.photos.length >= fc.JOURNAL_PHOTOS) return true;
      const f = await io.photo?.();
      if (f && s.fJour === x) { x.photos.push({ id: f.id, kind: 'photo' }); io.render(); }
      return true;
    }
    case 'fjPhotoOff': { const [p] = x.photos.splice(Number(d.i), 1); if (p && !x.orig.includes(p.id)) io.dropFile?.(p); io.render(); return true; }
    case 'fjCancel': { for (const p of x?.photos || []) if (!x.orig.includes(p.id)) io.dropFile?.(p); leave(x?.back || 'feastJournal', x?.date); return true; }
    case 'fjSave': {
      const t = tripF(io, x.year), r = fc.cleanJournal(x, x.year, t ? t.days : [], io.today());
      if (r.error) return msg(r.error);
      const was = x.id ? journalF(io).find((q) => q.id === x.id) : null, id = await io.save('feast_journal', x.id, r.data, x);
      const kept = new Set(r.data.photos.map((p) => p.id)), dropped = x.orig.filter((p) => !kept.has(p)), added = r.data.photos.filter((p) => !x.orig.includes(p.id));
      s.fCard = { year: x.year, day: r.data.date }; leave(x.back, r.data.date);
      // Photos taken off stay until the Undo is gone, so Undo brings them back.
      io.undo(`Saved your entry for ${dayShort(r.data.date)}.`, async () => {
        if (was) await io.save('feast_journal', was.id, was.data); else await io.remove('feast_journal', id);
        for (const p of added) io.dropFile?.(p);
        io.render();
      }, dropped);
      return true;
    }
    case 'fjRemove': {
      const was = x?.id && journalF(io).find((q) => q.id === x.id);
      if (!was) return true;
      for (const p of x.photos) if (!x.orig.includes(p.id)) io.dropFile?.(p);
      await io.remove('feast_journal', was.id);
      leave(x.back, was.data.date);
      io.undo(`Removed your entry for ${dayShort(was.data.date)}.`, async () => { await io.save('feast_journal', was.id, was.data); io.render(); }, (was.data.photos || []).map((p) => p.id));
      return true;
    }
    case 'fPrint': {
      if (d.y) s.feastYear = Number(d.y);
      const y = year();
      s.fPrint = { year: y, what: d.v || fc.printKindFor(tripF(io, y), io.today()), back: s.screen === 'feastJournal' ? 'feastJournal' : 'feast' }; io.go('feastPrint'); return true;
    }
    case 'fprWhat': s.fPrint = { ...(s.fPrint || { back: 'feast' }), what: d.v }; io.render(); return true;
    case 'fPrintBack': { const b = s.fPrint?.back || 'feast'; s.fPrint = null; io.go(b); return true; }
  }
  return false;
}
