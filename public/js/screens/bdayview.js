// Birthdays and milestones (M1, docs/SPECIAL-DAYS-PLAN.md, Jen, Dec 3): the parts of the Birthdays
// screens that the app (screens/records.js) and the prototype (prototype/proto.js) share word for
// word, so the two can't drift: a line in the list, the top of a birthday's page, the In loving
// memory card, the form's "turns" line and its "The day they passed away" part, and the toast;
// and (M2) the Birthdays and milestones list, an anniversary's page and form, and a person's milestones.
// The prototype builds this file in (prototype/build.mjs), so names here must not clash.
//
// mx, what the M2 parts draw from (the app and the prototype each make one):
//   mx.today  mx.bdays [{ id, data }]  mx.annivs [{ id, data }]  mx.nameOf(contactId) → name or ''
//   mx.famName(contactId) → family name or ''   mx.openB(id) / mx.openA(id) → a row's data attributes
//   mx.canEdit   mx.personOf(contactId) → the person who is that contact, or ''
// People (core/people.js, Jen, Dec 3): mx.bdays carry data.contactId worked out through their
// person (linkBdays), anniversaries' people are person ids, and mx.nameOf takes a person id.
import * as bdv from '../core/birthdays.js';
import * as anv from '../core/anniversaries.js';
import { mdy, shortDate } from '../core/dates.js';
import { icon } from '../icons.js';
import { joinName, likelyPeople } from '../core/people.js';
import { dupPv } from './peopleview.js';

const escBd = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const lowerBd = (t) => t.replace(/^\w/, (ch) => ch.toLowerCase());
const isDayBd = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');

// "turns 38", or "would have been 80" once they passed away.
export const ageLineB = (b, iso, turns) => lowerBd(bdv.turnsText(turns, bdv.passedBy(b, iso)));

// One line in the list (from bdv.upcoming): a birthday, or a day to remember someone.
// open: the button's data attributes, like 'data-id="…"' (app) or 'data-i="…"' (prototype).
export function bdayRowB(r, famName, open) {
  const line = r.kind === 'remember' ? [shortDate(r.next.date), bdv.yearsText(r.next.years)]
    : [shortDate(r.next.date), ageLineB(r.data, r.next.date, r.next.turns), famName];
  return `<button class="evrow" data-act="bdayOpen" ${open}><span class="what">${escBd(r.kind === 'remember' ? `Remembering ${r.data.name}` : r.data.name)}<div class="muted small" style="font-weight:400">${escBd(line.filter(Boolean).join(' · '))}</div></span><span class="muted" style="white-space:nowrap">${escBd(bdv.inDaysText(r.next.days))}</span><span class="chev">${icon('chevron')}</span></button>`;
}

// The top of a birthday's page; contactBtn is the "in your contacts" button, or ''.
export function bdayTopB(b, today, contactBtn) {
  const n = bdv.nextBirthday(b, today);
  return `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escBd(shortDate(n.date))}</strong> · ${escBd(ageLineB(b, n.date, n.turns))}</p><p class="muted" style="margin:0">${escBd(bdv.inDaysText(n.days))}</p>
      ${contactBtn}</section>`;
}

// Under it, once they passed away: the day to remember them, and the age they lived to.
export function rememberCardB(b, today) {
  if (!isDayBd(b.died)) return '';
  const m = bdv.nextRemembering(b, today), lived = bdv.livedTo(b);
  return `<section class="card stack"><p class="label" style="margin:0">In loving memory</p>
      ${m ? `<p style="margin:0;font-size:var(--text-lg)"><strong>${escBd(shortDate(m.date))}</strong> · remembering, ${escBd(bdv.yearsText(m.years))}</p><p class="muted" style="margin:0">${escBd(bdv.inDaysText(m.days))}</p>` : ''}
      <p style="margin:0">Passed away ${escBd(mdy(b.died))}${lived != null ? `. Lived to ${lived}` : ''}.</p></section>`;
}

// The form's line under the birthday: "Wed 12/09/2026 · turns 38" (or "would have been 80").
export function bdayPreviewB(d, today) {
  if (!isDayBd(d.date) || d.date > today) return '';
  const died = d.diedOpen && isDayBd(d.died) && d.died >= d.date && d.died <= today ? d.died : '';
  const n = bdv.nextBirthday({ date: d.date }, today);
  return `<p style="margin:0"><strong>${escBd(shortDate(n.date))}</strong> · ${escBd(ageLineB({ date: d.date, died }, n.date, n.turns))}</p>`;
}

// "+ The day they passed away", under the birthday (Jen, Dec 3); open, the day and its reminders.
export function bdayDiedB(d, today) {
  if (!d.diedOpen) return '<button class="btn2" data-act="bdayDiedOn">+ The day they passed away</button>';
  const rr = d.rememberRemind || bdv.REMEMBER_REMIND;
  return `<section class="card stack"><label class="stack"><span class="label">The day they passed away</span><input class="input" type="date" data-yf="died" value="${escBd(d.died || '')}" max="${escBd(today)}">
      <span class="muted small">Their birthday stays on your calendar as “would have been”, and this day comes every year to remember them.</span></label>
      <p class="label" style="margin:0">Remind me on this day</p><div class="stack">${bdv.LEADS.map((l) => `<button class="chip" data-act="bdayRLead" data-k="${l.id}" aria-pressed="${!!rr[l.id]}">${escBd(l.label)}</button>`).join('')}</div>
      <button class="btn2" data-act="bdayDiedOff">Remove this day</button></section>`;
}

// The words for someone who passed away (Jen, Dec 3): their page holds two days, so it's
// "Remembering Uncle Walt" and "Change these days", not "this birthday". d is the form.
export const bdayTitleB = (b) => (b.died ? `Remembering ${b.name}` : `${b.name}’s birthday`);
export const bdayChangeB = (b) => (b.died ? 'Change these days' : 'Change this birthday');
export const bdayFormTitleB = (d, isNew) => (isNew ? 'Add a birthday' : d.diedOpen ? 'Change these days' : 'Change birthday');
export const bdaySaveB = (d) => (d.diedOpen ? 'Save these days' : 'Save birthday');
export const bdayDeleteB = (d) => (d.diedOpen ? 'Delete these days' : 'Delete this birthday');
export const bdayDeletedB = (b) => (b.died ? `Deleted ${b.name}’s days.` : `Deleted ${b.name}’s birthday.`);

// The toast after Save.
export function bdaySavedB(b, today) {
  const n = bdv.nextBirthday(b, today);
  const first = b.died ? `${b.name}’s birthday and the day they passed away are on your calendar every year.` : `${b.name}’s birthday is on your calendar every year.`;
  return `${first} Next: ${shortDate(n.date)}, ${ageLineB(b, n.date, n.turns)}.`;
}

// Their name on the birthday form (Jen, Dec 4): First, Middle and Last name, kept on their person,
// so a change here changes it everywhere.
export function bdayNameB(d) {
  const field = (f, label, ph) => `<label class="stack"><span class="label">${label}</span><input class="input" data-yf="${f}" value="${escBd(d[f] || '')}" maxlength="60" autocomplete="off"${ph ? ` placeholder="${ph}"` : ''}></label>`;
  return `${field('first', 'First name, or what you call them', 'For example Robert, or Cousin Beth')}
    ${field('middle', 'Middle name (optional)', '')}
    ${field('last', 'Last name (optional)', 'For example Smith')}`;
}
// On a birthday's page: a tap to their page in People, where their name, phone and the rest are (Jen, Dec 4).
export const bdayPersonB = (pid, name) => (pid && name ? `<button class="btn2" data-act="personOpen" data-id="${escBd(pid)}">${icon('phone', 20)} ${escBd(name)} in People</button>` : '');
// "Who is this?" on the birthday form (Jen, Dec 4): everyone in People who doesn't have a birthday
// yet, the same or a close name first. Picking someone fills in their name; picking no one adds
// them to People when she saves. Never her contacts: a phone number is added on their page in People.
// d: { first, middle, last, pick: person id or null }; choices: [{ id, name }] (people only).
export function bdayWhoB(d, choices) {
  const close = likelyPeople(choices, joinName(d.first, d.middle, d.last)), same = choices.filter((x) => close.some((c) => c.id === x.id)), picked = choices.find((x) => x.id === d.pick);
  const top = [...same, ...choices.filter((x) => !same.includes(x))].slice(0, 6);
  if (picked && !top.includes(picked)) top.unshift(picked);
  const rest = choices.filter((x) => !top.includes(x));
  const chip = (x) => `<button class="chip" data-act="bdayWho" data-id="${escBd(x.id)}" aria-pressed="${d.pick === x.id}">${escBd(x.name)}</button>`;
  return `${same.length && !d.pick ? `<span class="muted small">Already in People: ${escBd(same.map((x) => x.name).join(', '))}. Tap to pick.</span>` : ''}
    ${top.length || d.pick ? `<div class="chips">${top.map(chip).join('')}${d.pick ? '<button class="chip" data-act="bdayWho" data-id="">No one</button>' : ''}</div>` : ''}
    ${rest.length ? `<select id="bdayWhoMore" class="input" aria-label="Someone else"><option value="">Someone else…</option>${rest.map((x) => `<option value="${escBd(x.id)}">${escBd(x.name)}</option>`).join('')}</select>` : ''}
    <span class="muted small">${d.pick ? 'Their name is kept in People: a change here changes it everywhere.' : 'Not here yet? Save adds them to People.'}</span>`;
}
// "Save and add another", under Save on a new birthday or anniversary (Jen, Dec 3): she's adding
// everyone she has ever known, so the next blank form opens straight away.
export const saveMoreB = (act) => `<button class="btn2" data-act="${escBd(act)}">Save and add another</button>`;

// ---------- Birthdays and milestones (M2, Jen, Dec 3) ----------
export const MS_FILTERS = [['all', 'All'], ['bday', 'Birthdays'], ['anniv', 'Anniversaries'], ['remember', 'Remembering']];
const annivPassedB = (mx, a, iso) => anv.annivPassed(a, mx.bdays, iso);
export const annivWhoB = (mx, a) => anv.annivWho(a, mx.nameOf);

// Every birthday, day to remember and anniversary, soonest first: [{ id, data, kind, next }].
export function msUpcomingB(mx) {
  const rows = [...bdv.upcoming(mx.bdays, mx.today), ...mx.annivs.map((r) => ({ ...r, kind: 'anniv', next: anv.nextAnniv(r.data, mx.today) }))];
  const nameB = (r) => (r.kind === 'anniv' ? annivWhoB(mx, r.data) : r.data.name);
  return rows.sort((a, b) => a.next.days - b.next.days || nameB(a).localeCompare(nameB(b)));
}
// An anniversary's line: "Sat 12/15/2026 · 25th wedding anniversary ★".
export function annivLineB(mx, a, n) {
  return `${anv.annivLine(a, n.years, annivPassedB(mx, a, n.date))}${n.big ? ' ★' : ''}`;
}
export function annivRowB(mx, r) {
  return `<button class="evrow" data-act="annivOpen" ${mx.openA(r.id)}><span class="what">${escBd(annivWhoB(mx, r.data))}<div class="muted small" style="font-weight:400">${escBd([shortDate(r.next.date), annivLineB(mx, r.data, r.next)].join(' · '))}</div></span><span class="muted" style="white-space:nowrap">${escBd(bdv.inDaysText(r.next.days))}</span><span class="chev">${icon('chevron')}</span></button>`;
}
// The Birthdays and milestones screen: a search by name (filters as she types, Jen, Dec 3), the
// chips, then everything soonest first.
const msNameB = (mx, r) => (r.kind === 'anniv' ? annivWhoB(mx, r.data) : r.data.name);
// The list under the search box, redrawn on its own as she types (#mslist), so the box keeps its place.
export function msRowsB(mx, filter, search) {
  const all = msUpcomingB(mx), f = MS_FILTERS.some(([k]) => k === filter) ? filter : 'all', q = String(search || '').trim().toLowerCase();
  const list = all.filter((r) => (f === 'all' || r.kind === f) && (!q || msNameB(mx, r).toLowerCase().includes(q)));
  const empty = !all.length ? 'Nothing here yet. Add each birthday and anniversary once, with the year, and Lifehack shows it every year.'
    : q ? 'No one by that name.' : f === 'bday' ? 'No birthdays yet.' : f === 'anniv' ? 'No anniversaries yet.' : 'No one to remember here.';
  return list.length ? `<section class="card">${list.map((r) => (r.kind === 'anniv' ? annivRowB(mx, r) : bdayRowB(r, mx.famName(r.data.contactId), mx.openB(r.id)))).join('')}</section>`
    : `<section class="card"><p class="muted" style="margin:0">${escBd(empty)}</p></section>`;
}
export const msHintB = (remindersOn) => `Birthdays and anniversaries show on the calendar every year, with the age they turn and which one it is. Reminders come as phone notifications${remindersOn ? '' : ' once reminders are on (More → Settings → Reminders)'}.`;
export function msListB(mx, filter, hint, search = '') {
  const any = mx.bdays.length || mx.annivs.length, f = MS_FILTERS.some(([k]) => k === filter) ? filter : 'all';
  return `<main class="screen">
    ${any ? `<input id="msSearch" class="input" type="search" placeholder="Find someone" aria-label="Find someone" value="${escBd(search)}" autocomplete="off">
    <div class="chips" role="group" aria-label="Show">${MS_FILTERS.map(([k, l]) => `<button class="chip" data-act="msFilter" data-v="${k}" aria-pressed="${f === k}">${escBd(l)}</button>`).join('')}</div>` : ''}
    <div id="mslist">${msRowsB(mx, filter, search)}</div>
    ${mx.canEdit ? `<button class="btn main" data-act="bdayNew">${icon('plus', 24)} Add a birthday</button>
    <button class="btn2" data-act="annivNew">${icon('plus', 22)} Add an anniversary</button>` : ''}
    <p class="muted small">${escBd(hint)}</p></main>`;
}

// An anniversary's page: when it is, which one, who (contactBtns), and since when.
export function annivTopB(mx, a, contactBtns) {
  const n = anv.nextAnniv(a, mx.today);
  return `<section class="card stack"><p style="margin:0;font-size:var(--text-lg)"><strong>${escBd(shortDate(n.date))}</strong> · ${escBd(annivLineB(mx, a, n))}</p><p class="muted" style="margin:0">${escBd(bdv.inDaysText(n.days))}</p>
      ${n.big ? `<p style="margin:0">★ A big one. ${a.remind?.month ? 'You’ll get a reminder a month before.' : ''}</p>` : ''}
      <p class="muted" style="margin:0">${escBd(a.what)} since ${escBd(mdy(a.date))}</p>
      ${contactBtns}</section>`;
}

// The anniversary form. d: { what, own, people, newOpen, newName, date, remind }; people: [{ id, name, contact }]
// (people.personChoices). + Someone new (Jen, Dec 3) types a name, for someone she has nowhere else yet.
export function annivFormB(d, mx, people) {
  const own = !!d.own;
  people = [...people].sort((a, b) => a.name.localeCompare(b.name));
  const picked = d.people || [], top = [...people.filter((p) => picked.includes(p.id)), ...people.filter((p) => !picked.includes(p.id))].slice(0, Math.max(6, picked.length));
  const rest = people.filter((p) => !top.includes(p));
  const chip = (id, label, ic) => `<button class="chip" data-act="annivWho" data-id="${escBd(id)}" aria-pressed="${picked.includes(id)}">${ic ? icon(ic, 18) + ' ' : ''}${escBd(label)}</button>`;
  const typed = d.newOpen ? String(d.newName || '').trim() : '';
  const who = [picked.length ? annivWhoB(mx, { people: picked }) : '', typed].filter(Boolean).join(' and ');
  let preview = '';
  if (isDayBd(d.date) && d.date <= mx.today) { const n = anv.nextAnniv(d, mx.today); preview = `<p style="margin:0"><strong>${escBd(shortDate(n.date))}</strong> · ${escBd(annivLineB(mx, d, n))}</p>`; }
  return `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">What is it?</p>
      <div class="chips">${anv.ANNIV_KINDS.map((k) => `<button class="chip" data-act="annivWhat" data-v="${escBd(k.id)}" aria-pressed="${!own && d.what === k.id}">${escBd(k.id)}</button>`).join('')}<button class="chip" data-act="annivWhat" data-v="+" aria-pressed="${!!own}">In your own words</button></div>
      ${own ? `<input class="input" data-nf="what" value="${escBd(d.what || '')}" maxlength="40" placeholder="For example Moved to Tennessee" autocomplete="off">` : ''}</section>
    <section class="card stack"><p class="label" style="margin:0">Who? One or two</p>
      <div class="chips">${chip('me', 'Me')}${top.map((p) => chip(p.id, p.name, p.contact ? 'phone' : '')).join('')}<button class="chip" data-act="annivWhoNew" aria-pressed="${!!d.newOpen}">${icon('plus', 18)} Someone new</button></div>
      ${rest.length ? `<select id="annivWhoMore" class="input" aria-label="Someone else"><option value="">Someone else…</option>${rest.map((p) => `<option value="${escBd(p.id)}">${escBd(p.name)}</option>`).join('')}</select>` : ''}
      ${d.newOpen ? `<input class="input" data-nf="newName" value="${escBd(d.newName || '')}" maxlength="60" placeholder="Their name, for example Cousin Beth" aria-label="Their name" autocomplete="off"><div id="annivDup" class="stack">${annivDupB(d, people)}</div>` : ''}
      <span class="muted small">${who ? escBd(who) : 'For a wedding, pick both of them.'}</span></section>
    <label class="stack"><span class="label">The day, with the year</span><input class="input" type="date" data-nf="date" value="${escBd(d.date || '')}" max="${escBd(mx.today)}">
      <span class="muted small">Lifehack works out which one it is each year.</span></label>
    ${preview}
    <section class="card stack"><p class="label">Remind me</p><div class="stack">${anv.ANNIV_LEADS.map((l) => `<button class="chip" data-act="annivLead" data-k="${l.id}" aria-pressed="${!!d.remind?.[l.id]}">${escBd(l.label)}</button>`).join('')}</div>
      <span class="muted small">The big ones are the 25th, 40th, 50th and 60th.</span></section>
    ${d.msg ? `<p class="bad">${escBd(d.msg)}</p>` : ''}
    <button class="btn main" data-act="annivSave">Save anniversary</button>
    ${d.id == null ? saveMoreB('annivSaveMore') : ''}
    ${d.id != null ? '<button class="btn2" data-act="annivDelete">Delete this anniversary</button>' : ''}
    <button class="btn2" data-act="annivCancel">Cancel</button></main>`;
}
// + Someone new's name as she types: "Is this someone already here?" (Jen, Dec 4). A tap picks them
// (annivDup), and no one new is made.
export const annivDupB = (d, people) => (d.newOpen ? dupPv(likelyPeople(people.filter((p) => !(d.people || []).includes(p.id)), d.newName), 'annivDup') : '');
export function annivSavedB(mx, a) {
  const n = anv.nextAnniv(a, mx.today);
  return `${annivWhoB(mx, a)}: on your calendar every year. Next: ${shortDate(n.date)}, ${annivLineB(mx, a, n)}.`;
}

// A person's milestones, on their contact page and their page in People (Jen, Dec 4): no name
// again, since it's their page. The kind in bold (Birthday, Wedding, Baptism, Passed away), "with"
// anyone else in it, and the day it happened, oldest first. ids: who this page is for.
function msOwnRowsB(mx, rows, ids) {
  const at = (r) => (r.kind === 'anniv' ? r.data.date : r.kind === 'remember' ? r.data.died : r.data.date) || '';
  return [...rows].sort((a, b) => at(a).localeCompare(at(b))).map((r) => {
    const anniv = r.kind === 'anniv';
    const kind = anniv ? r.data.what || 'Anniversary' : r.kind === 'remember' ? 'Passed away' : 'Birthday';
    const others = anniv ? (r.data.people || []).filter((id) => !ids.includes(id)).map((id) => (id === 'me' ? 'you' : mx.nameOf(id))).filter(Boolean) : [];
    const lines = [others.length ? `with ${others.join(' and ')}` : '', at(r) ? shortDate(at(r)) : ''].filter(Boolean);
    return `<button class="evrow" data-act="${anniv ? 'annivOpen' : 'bdayOpen'}" ${anniv ? mx.openA(r.id) : mx.openB(r.id)}><span class="what">${escBd(kind)}${lines.map((l) => `<div class="muted small" style="font-weight:400">${escBd(l)}</div>`).join('')}</span><span class="muted" style="white-space:nowrap">${escBd(bdv.inDaysText(r.next.days))}</span><span class="chev">${icon('chevron')}</span></button>`;
  }).join('');
}
export function msForB(mx, contactId) {
  const pid = mx.personOf?.(contactId) || contactId;
  const rows = msUpcomingB(mx).filter((r) => (r.kind === 'anniv' ? (r.data.people || []).some((id) => id === pid || id === contactId) : r.data.contactId === contactId));
  return msOwnRowsB(mx, rows, [pid, contactId]);
}
export function msForPersonB(mx, personId) {
  const rows = msUpcomingB(mx).filter((r) => (r.kind === 'anniv' ? (r.data.people || []).includes(personId) : r.data.personId === personId));
  return msOwnRowsB(mx, rows, [personId]);
}

