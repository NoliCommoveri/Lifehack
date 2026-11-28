// Lifehack clickable prototype. Sample data only; nothing is saved.
// Uses the app's real core logic (sunset, schedules, repeats, calendar items, contacts, bill math) via build.mjs.
// A Friday, so winter Fridays show. The banner's See Saturday switches to the next day.
const FRIDAY = '2026-12-04';
let TODAY = FRIDAY;
const HOME = { lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' };
const BUFFER = 20;
const root = document.getElementById('app');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const t12 = (h) => formatTime(h);
const range12 = (a, b) => `${t12(a)} – ${t12(b)}`;
const usd = (v) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const usd0 = (v) => usd(v).replace('.00', '');
// Dates are mm/dd/yyyy, from the app's core (dates.js shortDate / longDate).
const dayName = shortDate;

// ---------- sample data ----------
const PRESETS = [
  { id: 'A', name: 'Schedule A', start: '07:00', end: '15:30', days: [1, 2, 3, 4, 5] },
  { id: 'B', name: 'Schedule B', start: '08:00', end: '16:30', days: [1, 2, 3, 4, 5] },
  { id: 'C', name: 'Schedule C', start: '09:00', end: '17:30', days: [1, 2, 3, 4, 5] },
  { id: 'D', name: 'Schedule D', start: '11:00', end: '20:00', days: [1, 2, 3, 4, 5] },
];
const CONTACTS = {
  'Dr. Patel': { kind: 'Doctor', canText: true, sub: 'Family medicine', office: 'Ooltewah Family Practice', address: '4410 Sample Pkwy, Suite 200, Ooltewah, TN 37363', portal: { label: 'Patient portal', url: 'https://portal.example.com/ooltewah-family', for: 'Schedule, messages and lab results' }, phone: '(423) 555-0142', email: 'frontdesk@example.com', uses: 9, last: { reason: 'Checkup', time: '10:30', len: 30 } },
  'Dr. Nguyen': { kind: 'Doctor', sub: 'Eye doctor', office: 'Clear View Eye Care', address: '210 Example Rd, Chattanooga, TN 37421', portal: { label: 'Online scheduling', url: 'https://booking.example.com/clearview', for: 'Schedule and reminders' }, phone: '(423) 555-0187', email: 'appointments@example.com', uses: 3, last: { reason: 'Eye exam', time: '14:30', len: 45 } },
  'Bug Busters': { kind: 'Home upkeep', sub: 'Pest control', phone: '(423) 555-0119', uses: 6, last: { reason: 'Quarterly spray', time: '09:00', len: 60 } },
  'Cool Air': { kind: 'Home upkeep', sub: 'Heating and air', phone: '(423) 555-0163', uses: 2, last: { reason: 'Tune-up', time: '13:00', len: 60 } },
  Pharmacy: { kind: 'Errand', sub: 'Pickup', phone: '(423) 555-0174', uses: 7, last: { reason: 'Pickup', time: '11:00', len: 15 } },
  'Post office': { kind: 'Errand', sub: 'Mail', uses: 2, last: { reason: 'Mail', time: '10:00', len: 15 } },
  'Cousin Beth': { kind: 'Family', sub: 'Cousin', phone: '(423) 555-0100', canText: true, uses: 5, last: { reason: 'Visit', time: '18:00', len: 120 } },
  'Joan next door': { kind: 'Family', sub: 'Neighbor', phone: '(423) 555-0131', canText: true, uses: 8, last: { reason: 'Visit', time: '15:00', len: 60 } },
};
const TYPES = [
  { name: 'Doctor', ic: 'heart', tint: 't-teal', reasons: ['Checkup', 'Follow-up', 'Lab work', 'Eye exam', 'Shots'] },
  { name: 'Home upkeep', ic: 'home', tint: 't-yellow', reasons: ['Quarterly spray', 'Tune-up', 'Repair', 'Estimate'] },
  { name: 'Errand', ic: 'cart', tint: 't-green', reasons: ['Pickup', 'Mail', 'Drop off'] },
  { name: 'Family', ic: 'gift', tint: 't-purple', reasons: ['Visit', 'Call', 'Dinner'] },
  { name: 'Dessert delivered', ic: 'cake', tint: 't-purple', reasons: null },
  { name: 'Type my own', ic: 'list', tint: 't-green', reasons: null },
];
// Bible study: every book with its chapter count.
const OT = [['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34], ['Joshua', 24], ['Judges', 21], ['Ruth', 4], ['1 Samuel', 31], ['2 Samuel', 24], ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36], ['Ezra', 10], ['Nehemiah', 13], ['Esther', 10], ['Job', 42], ['Psalms', 150], ['Proverbs', 31], ['Ecclesiastes', 12], ['Song of Solomon', 8], ['Isaiah', 66], ['Jeremiah', 52], ['Lamentations', 5], ['Ezekiel', 48], ['Daniel', 12], ['Hosea', 14], ['Joel', 3], ['Amos', 9], ['Obadiah', 1], ['Jonah', 4], ['Micah', 7], ['Nahum', 3], ['Habakkuk', 3], ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4]];
const NT = [['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28], ['Romans', 16], ['1 Corinthians', 16], ['2 Corinthians', 13], ['Galatians', 6], ['Ephesians', 6], ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5], ['2 Thessalonians', 3], ['1 Timothy', 6], ['2 Timothy', 4], ['Titus', 3], ['Philemon', 1], ['Hebrews', 13], ['James', 5], ['1 Peter', 5], ['2 Peter', 3], ['1 John', 5], ['2 John', 1], ['3 John', 1], ['Jude', 1], ['Revelation', 22]];
const BOOKS = OT.concat(NT);
const range1 = (n) => Array.from({ length: n }, (_, i) => i + 1);
// Groceries: a sample week of prices per store ([price, tag, unit]).
const STORES = [{ id: 'k', name: 'Kroger', src: "Kroger's API" }, { id: 'p', name: 'Publix', src: 'AI web search' }, { id: 'w', name: 'Walmart', src: 'AI web search' }];
const RULES = ['Anything', 'Deals only', 'BOGO only', 'No meat'];
const MEAT = new Set(['Chicken thighs']);
const PRICES = {
  'Chicken thighs': { k: [1.99, 'Sale', '/lb'], p: [2.29, 'Sale', '/lb'], w: [2.17, '', '/lb'] },
  Bananas: { k: [0.49, 'Sale', '/lb'], p: [0.69, '', '/lb'], w: [0.52, '', '/lb'] },
  Milk: { k: [2.99, '', ''], p: [3.49, '', ''], w: [2.84, '', ''] },
  Eggs: { k: [3.49, 'Sale', ''], p: [3.99, '', ''], w: [3.62, '', ''] },
  Cereal: { k: [3.99, '', ''], p: [4.99, 'BOGO', ''], w: [3.48, '', ''] },
  'Pasta sauce': { k: [2.79, '', ''], p: [3.49, 'BOGO', ''], w: [2.68, '', ''] },
};
const RECIPES = [
  { name: "Grandma's pound cake", from: 'From a photo', tags: 'cake, dessert' },
  { name: 'Lemon bars', from: 'From a link', tags: 'dessert' },
  { name: 'Banana bread', from: 'Typed in', tags: 'bread, dessert, bananas' },
  { name: 'Chicken and rice', from: 'From a link', tags: 'supper, chicken' },
  { name: 'Peach cobbler', from: 'From a photo', tags: 'dessert, peaches' },
];
const FEAST_CATS = ['Lodging', 'Food', 'Travel', 'Entertainment', 'Gifts', 'Other'];
const DESSERTS = ['Pecan pie', 'Banana bread', 'Lemon bars', 'Peach cobbler', 'Coconut cake', 'Pound cake', 'Sweet potato pie'];

const st = {
  screen: 'lock', locked: true,
  events: [
    { id: 'e1', date: '2026-12-08', time: '10:30', who: 'Dr. Patel', reason: 'Checkup', note: 'Bring my med list. Ask about my knee.', remind: '2 hours before', exp: [] },
    { id: 'e2', date: '2026-12-10', time: '09:00', who: 'Bug Busters', reason: 'Quarterly spray', repeat: 'Every 3 months', exp: [] },
    { id: 'e3', date: '2026-12-06', time: '11:00', who: 'Pharmacy', reason: 'Pickup', exp: [] },
    { id: 'e4', date: '2026-12-14', time: '14:30', who: 'Dr. Nguyen', reason: 'Eye exam', exp: [] },
    { id: 'e5', date: '2026-12-01', time: '10:30', who: 'Dr. Patel', reason: 'Follow-up', exp: [{ cat: 'Copay', amt: 25 }] },
  ],
  own: [
    { id: 'o1', title: 'Trash day', rule: { freq: 'weekly', anchor: '2026-11-02' }, time: '07:00' },
    { id: 'o2', title: 'Call Cousin Beth', rule: { freq: 'weekly', anchor: '2026-11-01' }, time: '18:00' },
  ],
  birthdays: [{ name: 'Cousin Beth', date: '1988-12-09' }, { name: 'Joan next door', date: '0000-12-02' }, { name: 'Aunt Ruth', date: '1950-01-14' }, { name: 'Friend Carol', date: '0000-02-21' }],
  deliveries: [
    { date: '2026-11-24', d: 'Pecan pie', to: 'Joan next door' }, { date: '2026-11-15', d: 'Banana bread', to: 'Joan next door' },
    { date: '2026-11-03', d: 'Lemon bars', to: 'Joan next door' }, { date: '2026-10-06', d: 'Pound cake', to: 'Joan next door' },
    { date: '2026-07-28', d: 'Peach cobbler', to: 'Joan next door' },
  ],
  bills: [
    { id: 'b1', name: 'Internet', due: '2026-12-03', amt: 70, paid: null },
    { id: 'b2', name: 'Electric', due: '2026-12-07', amt: 118, varies: true, paid: null },
    { id: 'b3', name: 'Phone', due: '2026-12-09', amt: 60, paid: null },
    { id: 'b4', name: 'Discover card', due: '2026-12-02', amt: 35, card: true, paid: '2026-12-01' },
    { id: 'b5', name: 'Water', due: '2026-12-15', amt: 40, paid: null },
    { id: 'b6', name: 'Visa card', due: '2026-12-21', amt: 40, card: true, paid: null },
  ],
  pay: { usual: 1200, next: '2026-12-11', every: 14, last: '2026-11-27' },
  tithe: { carried: 310, entries: [['2026-10-16', 1200], ['2026-10-30', 1200], ['2026-11-13', 1200], ['2026-11-27', 1200]], spent: [] },
  plan: { Passover: 40, 'Unleavened Bread': 60, Pentecost: 60, Trumpets: 40, Atonement: 20, Feast: { Lodging: 1400, Food: 900, Travel: 400, Entertainment: 250, Gifts: 150, Other: 100 } },
  readings: [],
  meds: [
    { name: 'Vitamin D 2000 IU', how: '1 a day', last: '2026-10-16', qty: 60, perDay: 1 },
    { name: 'Allergy tablet 10 mg', how: '1 at bedtime', last: '2026-11-04', qty: 55, perDay: 1 },
    { name: 'Fish oil 1000 mg', how: '2 a day', last: '2026-11-07', qty: 140, perDay: 2 },
  ],
  procs: [{ what: 'Colonoscopy', who: 'GI doctor', year: '2022' }, { what: 'Gallbladder removal', who: 'General surgeon', year: '2019' }, { what: 'Knee scope, left', who: 'Orthopedic surgeon', year: '2015' }],
  winterFridays: false, winterAsked: false, weekTpl: 'D',
  bible: { testament: 'ot', book: null,
    marks: { Genesis: range1(50), Ruth: range1(4), Jonah: range1(4), Mark: range1(16), James: range1(5), John: range1(10), Psalms: range1(23), Proverbs: range1(5) },
    log: [{ date: '2026-12-01', book: 'Proverbs', ch: 5 }, { date: '2026-12-03', book: 'Psalms', ch: 23 }] },
  foodTab: 'groc', gList: ['Chicken thighs', 'Bananas', 'Milk', 'Eggs', 'Cereal', 'Pasta sauce'], gRules: { k: 'No meat', p: 'BOGO only', w: 'Anything' }, gSearched: false, gFewer: false, rSearch: '',
  payoff: { amt: 1000, card: 1, months: 6 }, expOpen: false, expCat: 'Food',
  name: 'Mom', comingOpen: false, bdayForm: false, bdayLead: { week: true, day: true, morning: true }, pinMode: false, pin: '',
  blocks: DEFAULT_BLOCKS.map((b) => ({ ...b })),
  sel: TODAY, calMonth: '2026-12', calView: 'month', marks: {}, moving: null, offerNext: null, remindersOn: true,
  add: null, pad: '', undo: null, noteFor: null,
};
for (let i = 13; i >= 0; i--) { // sample fasting readings
  const v = Math.round(116 + 11 * Math.sin(i / 2.1) + ((i * 7) % 9) - 4 - (13 - i) * 0.4);
  st.readings.push({ date: addDays(TODAY, -i), time: '07:05', v: i === 0 ? 113 : v, tag: 'Fasting' });
}

// ---------- helpers ----------
let toastTimer;
function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.appendChild(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 3800);
}
function go(screen, patch = {}) { Object.assign(st, patch); const moved = screen !== st.screen; st.screen = screen; render(); if (moved) window.scrollTo(0, 0); }
const sunset = (iso) => sunsetLocal(iso, HOME.lat, HOME.lng, HOME.timeZone);
const shiftOn = (iso) => shiftFor(iso, { templates: PRESETS, week: { templateId: st.weekTpl }, overrides: st.overrides || {}, winterFridays: st.winterFridays });
function greeting() { return 'Good morning!'; }
function runsOut(m) { return addDays(m.last, Math.floor(m.qty / m.perDay)); }

function itemsOn(iso) {
  const out = [];
  const sh = shiftOn(iso);
  if (sh) out.push({ time: sh.start, title: sh.why === 'winter' ? 'Work (winter Friday)' : 'Work', sub: `until ${t12(sh.end)}`, kind: 'work' });
  for (const e of st.events.filter((e) => e.date === iso)) out.push({ time: e.time, title: e.who, sub: e.reason, ev: e, kind: 'event', status: st.marks[e.id] || 'planned' });
  for (const o of st.own) if (occurrences(o.rule, iso, iso).length) out.push({ time: o.time, title: o.title, sub: describe(o.rule), kind: 'own' });
  for (const b of st.birthdays) if (b.date.slice(5) === iso.slice(5)) out.push({ time: '', title: `${b.name}'s birthday`, sub: b.date.startsWith('0000') ? 'Birthday' : `Turns ${Number(iso.slice(0, 4)) - Number(b.date.slice(0, 4))}`, kind: 'bday', who: b.name });
  for (const b of st.bills) if (!b.paid && b.due === iso) out.push({ time: '', title: `${b.name} due`, sub: usd0(b.amt), kind: 'bill' });
  for (const d of st.deliveries) if (d.date === iso) out.push({ time: '', title: `Dessert: ${d.d}`, sub: `For ${d.to}`, kind: 'dessert' });
  for (const h of holyDays()) if (h.date === iso) out.push({ time: '', title: h.name, sub: 'Holy day · begins at sunset the evening before', kind: 'holy' });
  return out.sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
}

// Holy days from the Hebrew calendar built into the browser. (The app uses COGWA's
// published table; Pentecost is counted differently, so it comes from that table.)
let HD;
function holyDays() {
  if (HD) return HD;
  const f = new Intl.DateTimeFormat('en-u-ca-hebrew', { month: 'long', day: 'numeric', timeZone: 'UTC' });
  const find = (from, to, month, day) => {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      const { y, m, d: dd } = parseISO(d);
      const parts = f.formatToParts(new Date(Date.UTC(y, m - 1, dd, 12)));
      if (parts.find((p) => p.type === 'month')?.value === month && Number(parts.find((p) => p.type === 'day')?.value) === day) return d;
    }
    return null;
  };
  const passover = find('2027-03-01', '2027-05-15', 'Nisan', 14);
  const trumpets = find('2027-09-01', '2027-10-31', 'Tishri', 1);
  HD = [
    { name: 'Passover', date: passover },
    { name: 'Unleavened Bread', date: addDays(passover, 1), end: addDays(passover, 7) },
    { name: 'Pentecost', date: '2027-06-13' },
    { name: 'Trumpets', date: trumpets },
    { name: 'Atonement', date: addDays(trumpets, 9) },
    { name: 'Feast of Tabernacles', date: addDays(trumpets, 14), end: addDays(trumpets, 20) },
    { name: 'Last Great Day', date: addDays(trumpets, 21) },
  ];
  return HD;
}

// Bills (Fix 8)
function billsView() {
  const list = st.bills.map((b) => ({ ...b, nextDue: b.due, amount: b.amt, paid: !!b.paid }));
  const r = spokenFor(list, TODAY, st.pay.next);
  const paidThis = st.bills.filter((b) => b.paid && b.paid >= st.pay.last).reduce((s, b) => s + b.amt, 0);
  return { ...r, paidThis };
}
// Second tithe (Fix 13)
function titheView() {
  const saved = st.tithe.entries.reduce((s, [, p]) => s + Math.round(p * 10) / 100, 0);
  const spent = st.tithe.spent.reduce((s, x) => s + x.amt - (x.over || 0), 0);
  const balance = st.tithe.carried + saved - spent;
  const hd = holyDays(), feast = hd.find((h) => h.name === 'Feast of Tabernacles');
  let paydays = 0; for (let d = st.pay.next; d < feast.date; d = addDays(d, st.pay.every)) paydays++;
  const earlier = ['Passover', 'Unleavened Bread', 'Pentecost', 'Trumpets', 'Atonement'].reduce((s, k) => s + st.plan[k], 0);
  const atFeast = balance + paydays * st.pay.usual * 0.1 - earlier;
  const feastPlan = Object.values(st.plan.Feast).reduce((a, b) => a + b, 0);
  return { saved, spent, balance, feast, days: daysBetween(TODAY, feast.date), atFeast, earlier, feastPlan, first: saved };
}

// ---------- layout ----------
function shell(title, ic, inner, backTo) {
  const tab = (id, label, name) => {
    const on = st.screen === id || (st.parent === id);
    return id === 'add'
      ? `<button class="addbtn" data-go="add" ${on ? 'aria-current="page"' : ''}><span class="disc">${icon('plus', 26)}</span>${label}</button>`
      : `<button data-go="${id}" ${on ? 'aria-current="page"' : ''}><span class="slot">${icon(name, 26)}</span>${label}</button>`;
  };
  const lead = backTo ? `<button class="barbtn plain" data-go="${backTo}" aria-label="Back">${icon('back', 28)}</button>` : icon(ic, 26);
  return `<header class="bar">${lead}<h1>${esc(title)}</h1><button class="barbtn" data-act="help">${icon('help', 22)}Help</button></header>
    <div class="demo"><strong>Prototype</strong> with sample data. Nothing you tap is saved. <button class="link" style="min-height:0;padding:0 0.3rem" data-act="dayFlip">${TODAY === FRIDAY ? 'See Saturday' : 'Back to Friday'}</button></div>
    ${inner}
    <nav class="menu" aria-label="Main">${tab('today', 'Today', 'home')}${tab('calendar', 'Calendar', 'calendar')}${tab('add', 'Add')}${tab('health', 'Health', 'heart')}${tab('more', 'More', 'grid')}</nav>`;
}

// ---------- screens ----------
const S = {};

S.lock = () => `<main class="screen center" style="min-height:100dvh">
  <div class="lockmark">${icon('lock', 36)}</div><div class="date">${esc(longDate(TODAY))}</div><h1>Lifehack is locked</h1>
  ${st.pinMode ? `<p>Enter your 6-digit PIN</p><div class="dots">${[0, 1, 2, 3, 4, 5].map((i) => `<span class="${i < st.pin.length ? 'on' : ''}"></span>`).join('')}</div>
    <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => k ? `<button data-act="pinKey" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<button class="blank" tabindex="-1" aria-hidden="true"></button>').join('')}</div>
    <button class="link" data-act="pinMode" data-on="">Use my fingerprint instead</button><p class="muted small">Prototype: any 6 digits open it.</p>`
  : `<button class="btn main row" style="align-items:center;justify-content:center" data-act="unlock">${icon('fingerprint', 30)} Unlock with fingerprint</button>
  <p class="muted">In the app, this uses the fingerprint you use for your phone. Here, just tap it.</p>
  <button class="link" data-act="pinMode" data-on="1">Use my PIN instead</button>`}</main>`;

S.today = () => {
  const sun = sunset(TODAY), bv = billsView(), tv = titheView();
  const nextEv = [...st.events].filter((e) => e.date >= TODAY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  const last = st.readings[st.readings.length - 1];
  return shell('Lifehack', 'home', `<main class="screen">
    <section class="greet"><div><h2>${greeting()}</h2><div class="muted">${esc(longDate(TODAY))}</div></div>
      <div class="sunchip">${icon('sunset', 28)}<span>Sunset</span><span>${esc(t12(sun))}</span></div></section>
    ${askCard()}
    ${winterAsk()}
    ${workCard(TODAY)}
    ${comingUp()}
    <div class="grid2">
      <button class="icard" data-go="calendar" data-sel="${nextEv.date}">${icon('calendar', 28)}<div class="title">Next up</div><div>${esc(nextEv.who)}</div><div class="muted">${esc(dayName(nextEv.date))} · ${esc(t12(nextEv.time))}</div></button>
      <button class="icard" data-go="money">${icon('bill', 28)}<div class="title">Bills</div><div><strong class="money">${usd0(bv.total)}</strong> still due</div><div class="muted">before payday ${esc(shortDate(st.pay.next))}</div></button>
      <button class="icard" data-go="health">${icon('drop', 28)}<div class="title">Health</div><div><strong>${last.v}</strong> mg/dL</div><div class="muted">${last.date === TODAY ? 'This morning' : shortDate(last.date)}</div></button>
      <button class="icard" data-go="tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div><strong>${tv.days}</strong> days to the Feast</div><div class="muted">Second tithe <span class="money">${usd0(tv.balance)}</span></div></button>
    </div>
    ${bibleBar()}
  </main>`);
};

// "Did this appointment happen?" the morning after (Fix 9), and the offer to book the next one.
function askCard() {
  const past = st.events.filter((e) => e.date < TODAY && e.date >= addDays(TODAY, -14) && CONTACTS[e.who]?.kind === 'Doctor' && !st.marks[e.id]);
  const cards = past.slice(0, 2).map((e) => `<section class="card note stack" style="margin-top:0">
      <div><strong>Did this appointment happen?</strong><div>${esc(e.who)} · ${esc(e.reason)}</div><div class="small">${esc(dayName(e.date))} · ${esc(t12(e.time))}</div></div>
      <div class="acts"><button class="btn" data-act="askYes" data-id="${e.id}">Yes</button><button class="btn2" data-act="askMoved" data-id="${e.id}">Moved it</button><button class="btn2" data-act="mark" data-s="cancelled" data-id="${e.id}">Cancelled</button></div></section>`).join('');
  const n = st.offerNext;
  return cards + (n ? `<section class="card stack"><div><strong>Put the next ${esc(n.who)} visit on your calendar?</strong></div>
    <div class="row"><button class="btn" data-act="offerYes">Pick a day</button><button class="btn2" data-act="offerNo">No, thanks</button></div></section>` : '');
}

// Fix 11b: asks before switching Fridays to her earliest schedule.
function winterAsk() {
  if (st.winterFridays || st.winterAsked || weekday(TODAY) !== 5) return '';
  const fri = TODAY, sun = sunset(fri);
  return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>Sunset Friday is ${esc(t12(sun))}.</strong> Your schedule ends at ${esc(t12(PRESETS.find((p) => p.id === st.weekTpl).end))}. Use your earliest schedule (${esc(range12(PRESETS[0].start, PRESETS[0].end))}) on Fridays?</div>
    <div class="row"><button class="btn" data-act="winterAnswer" data-v="yes">Yes, switch</button><button class="btn2" data-act="winterAnswer" data-v="no">Not now</button></div></section>`;
}

// ---------- Bible study ----------
const doneOf = (name) => (st.bible.marks[name] || []).length;
const chName = (book, ch) => `${book === 'Psalms' ? 'Psalm' : book} ${ch}`;
function nextChapter() {
  const last = st.bible.log[st.bible.log.length - 1];
  if (!last) return { book: 'Genesis', ch: 1 };
  const i = BOOKS.findIndex(([b]) => b === last.book);
  if (last.ch < BOOKS[i][1]) return { book: last.book, ch: last.ch + 1 };
  const nb = BOOKS[(i + 1) % BOOKS.length];
  return { book: nb[0], ch: 1 };
}
// The bar at the bottom of Today: what she studied last; tap to log the next.
function bibleBar() {
  const last = st.bible.log[st.bible.log.length - 1];
  return `<button class="icard biblebar" data-go="bible">${icon('book', 30)}<div class="body"><div class="title">Bible study</div>
    <div>${last ? `Last studied <strong>${esc(chName(last.book, last.ch))}</strong>` : 'Nothing logged yet'}</div><div class="muted">${last ? esc(last.date === TODAY ? 'Today' : dayName(last.date)) + ' · ' : ''}Tap to log today's study</div></div><span class="chev">${icon('chevron')}</span></button>`;
}

S.bible = () => {
  const b = st.bible, n = nextChapter(), last = b.log[b.log.length - 1];
  const sum = (list) => list.reduce((a, [nm]) => a + doneOf(nm), 0), all = (list) => list.reduce((a, [, c]) => a + c, 0);
  const booksDone = BOOKS.filter(([nm, c]) => doneOf(nm) === c).length;
  const cur = b.book ? BOOKS.find(([nm]) => nm === b.book) : null;
  let body;
  if (cur) {
    const set = new Set(b.marks[cur[0]] || []);
    body = `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0" data-act="bookClose">‹ All books</button><div style="text-align:right"><strong>${esc(cur[0])}</strong><div class="muted small">${set.size} of ${cur[1]} chapters</div></div></div>
      <div class="chgrid">${range1(cur[1]).map((c) => `<button class="chip" data-act="chToggle" data-c="${c}" aria-pressed="${set.has(c)}" aria-label="Chapter ${c}">${c}</button>`).join('')}</div>
      <p class="muted small" style="margin:0">Tap a chapter to mark it studied. Tap again to unmark.</p>
      <div class="row"><button class="btn2" data-act="bookAll">Mark entire book</button><button class="btn2" data-act="bookClear">Clear book</button></div></section>`;
  } else {
    const list = b.testament === 'ot' ? OT : NT;
    body = `<div class="row" role="group" aria-label="Testament">${[['ot', 'Old Testament'], ['nt', 'New Testament']].map(([id, l]) => `<button class="chip" data-act="testament" data-t="${id}" aria-pressed="${b.testament === id}">${l}</button>`).join('')}</div>
      <section class="card">${list.map(([nm, c]) => { const d = doneOf(nm); return `<button class="evrow" data-act="bookOpen" data-b="${esc(nm)}"><span class="what">${esc(nm)}<div class="progress" style="margin-top:0.35rem"><span style="width:${(d / c * 100).toFixed(1)}%"></span></div></span><span class="${d === c ? 'ok' : 'muted'}" style="min-width:4.5rem;text-align:right">${d === c ? 'Done' : d ? `${d} of ${c}` : `${c} ch.`}</span><span class="chev">${icon('chevron')}</span></button>`; }).join('')}</section>`;
  }
  return shell('Bible study', 'book', `<main class="screen">
    <section class="card stack"><p class="label">Log today's study</p>
      ${last ? `<div class="muted">Last: <strong>${esc(chName(last.book, last.ch))}</strong>, ${esc(last.date === TODAY ? 'today' : dayName(last.date))}</div>` : ''}
      <button class="btn main" data-act="logNext">I studied ${esc(chName(n.book, n.ch))}</button>
      <p class="muted small" style="margin:0">Studied something else? Pick the book below and tap its chapters.</p></section>
    <section class="card"><div class="kv"><span>Books finished</span><strong>${booksDone} of 66</strong></div><div class="kv"><span>Chapters studied</span><strong>${(sum(OT) + sum(NT)).toLocaleString('en-US')} of 1,189</strong></div>
      <div class="kv"><span>Old Testament</span><span>${sum(OT)} of ${all(OT)} ch.</span></div><div class="progress"><span style="width:${(sum(OT) / all(OT) * 100).toFixed(1)}%"></span></div>
      <div class="kv"><span>New Testament</span><span>${sum(NT)} of ${all(NT)} ch.</span></div><div class="progress"><span style="width:${(sum(NT) / all(NT) * 100).toFixed(1)}%"></span></div></section>
    ${body}</main>`, 'more');
};
function markChapter(book, ch, on) {
  const set = new Set(st.bible.marks[book] || []);
  if (on) { set.add(ch); st.bible.log.push({ date: TODAY, book, ch }); } else { set.delete(ch); st.bible.log = st.bible.log.filter((l) => !(l.book === book && l.ch === ch)); }
  st.bible.marks[book] = [...set].sort((a, b) => a - b);
}

// ---------- Food: Groceries | Recipe box (a toggle at the top, like Health) ----------
S.food = () => {
  const toggle = `<div class="htabs" role="tablist" aria-label="Food">${[['groc', 'cart', 'Groceries'], ['recipes', 'book', 'Recipe box']].map(([id, ic, l]) => `<button role="tab" class="chip" data-act="foodTab" data-t="${id}" aria-selected="${st.foodTab === id}" aria-pressed="${st.foodTab === id}">${icon(ic, 24)}${l}</button>`).join('')}</div>`;
  return shell('Food', 'cart', `<main class="screen">${toggle}${st.foodTab === 'groc' ? groceriesHtml() : recipesHtml()}</main>`, 'more');
};
function groceryPlan() {
  const ok = (sid, item, tag) => { const r = st.gRules[sid]; if (r === 'No meat') return !MEAT.has(item); if (r === 'BOGO only') return tag === 'BOGO'; if (r === 'Deals only') return !!tag; return true; };
  const eff = (pr) => (pr[1] === 'BOGO' ? pr[0] / 2 : pr[0]);
  const pick = {}, skipped = [];
  for (const item of st.gList) {
    const P = PRICES[item];
    const opts = P ? STORES.filter((x) => P[x.id] && ok(x.id, item, P[x.id][1])).map((x) => ({ sid: x.id, pr: P[x.id] })).sort((a, b) => eff(a.pr) - eff(b.pr)) : [];
    if (opts.length) pick[item] = opts; else skipped.push(item);
  }
  const chosen = {};
  for (const i of Object.keys(pick)) chosen[i] = pick[i][0];
  if (st.gFewer) { // move a lone item to a store she's already going to, if it costs under $1 more
    const counts = {};
    for (const c of Object.values(chosen)) counts[c.sid] = (counts[c.sid] || 0) + 1;
    for (const i of Object.keys(chosen)) {
      const c = chosen[i];
      if (counts[c.sid] !== 1) continue;
      const alt = pick[i].find((o) => o.sid !== c.sid && counts[o.sid] > 0 && eff(o.pr) - eff(c.pr) < 1);
      if (alt) { counts[c.sid]--; counts[alt.sid]++; chosen[i] = alt; }
    }
  }
  const plan = STORES.map((x) => ({ store: x.name, rule: st.gRules[x.id], items: Object.keys(chosen).filter((i) => chosen[i].sid === x.id).map((i) => ({ name: i, pr: chosen[i].pr })) })).filter((g) => g.items.length);
  return { plan, skipped };
}
function groceriesHtml() {
  const { plan, skipped } = groceryPlan();
  const tag = (t) => (t === 'BOGO' ? '<span class="pill due">BOGO</span>' : t ? '<span class="pill paid">Sale</span>' : '<span class="muted small">Regular</span>');
  return `<section class="card stack"><p class="label">Shopping list</p>
      <div class="row" style="flex-wrap:nowrap"><input id="gItem" class="input" placeholder="Add an item" aria-label="Add an item" autocomplete="off"><button class="btn" style="flex:0" data-act="gAdd">Add</button></div>
      ${st.gList.map((g, i) => `<div class="kv"><span>${esc(g)}</span><button class="link" data-act="gRemove" data-i="${i}">Remove</button></div>`).join('')}</section>
    <section class="card"><p class="label">My stores and rules</p>
      ${STORES.map((x) => `<button class="evrow" data-act="gRule" data-s="${x.id}"><span class="what">${esc(x.name)}<div class="muted small" style="font-weight:400">Deals from ${esc(x.src)}</div></span><span class="pill paid">${esc(st.gRules[x.id])}</span></button>`).join('')}
      <p class="muted small">Tap a rule to change it.</p></section>
    <button class="btn main" data-act="gSearch">${st.gSearched ? 'Check deals again' : "Find this week's deals"}</button>
    ${st.gSearched ? `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><div><strong>Fewer stops</strong><div class="muted small">Moves a lone item to a store you're already going to, if it costs under $1 more.</div></div><button class="chip" style="flex:0" data-act="gFewer" aria-pressed="${st.gFewer}">${st.gFewer ? 'On' : 'Off'}</button></div>
      ${plan.map((g) => `<div><p class="label" style="margin:0.6rem 0 0">${esc(g.store)} · ${g.items.length} item${g.items.length > 1 ? 's' : ''}</p>${g.items.map((it) => `<div class="kv"><span>${esc(it.name)} ${tag(it.pr[1])}</span><span class="money">$${it.pr[0].toFixed(2)}${esc(it.pr[2])}</span></div>`).join('')}</div>`).join('')}
      ${skipped.length ? `<div class="note" style="margin:0">No price found yet for: ${esc(skipped.join(', '))}. These go to your usual store.</div>` : ''}
      <p class="muted small" style="margin:0">Checked Wed ${esc(shortDate('2026-12-02'))}. Kroger from Kroger's API; Publix and Walmart from a weekly AI web search, saved until their ads change. Check prices at the store.</p></section>` : ''}`;
}
function recipesHtml() {
  const q = st.rSearch.trim().toLowerCase();
  const list = RECIPES.filter((r) => !q || (r.name + ' ' + r.tags).toLowerCase().includes(q));
  return `<input id="rSearch" class="input" type="search" placeholder="Title, ingredient or tag" aria-label="Find a recipe" value="${esc(st.rSearch)}">
    <section class="card">${list.map((r) => `<button class="evrow" data-act="recipe" data-n="${esc(r.name)}"><span class="what">${esc(r.name)}<div class="muted small" style="font-weight:400">${esc(r.from)} · ${esc(r.tags)}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('') || '<p class="muted">No recipe by that name.</p>'}</section>
    <div class="row"><button class="btn2" data-act="soon" data-what="Adding a recipe from a link">From a link</button><button class="btn2" data-act="soon" data-what="Adding a recipe from a photo">From a photo</button><button class="btn2" data-act="soon" data-what="Typing a recipe">Type it</button></div>
    <p class="muted small">Recipe box comes with Groceries in a later phase.</p>`;
}

// The next 7 days on Today.
function comingUp() {
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDays(TODAY, i);
    for (const it of itemsOn(iso)) if (['event', 'own', 'bday'].includes(it.kind) && it.status !== 'cancelled') rows.push({ iso, it });
  }
  const label = (iso) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, 1) ? 'Tomorrow' : dayName(iso));
  const count = rows.length ? `${rows.length} item${rows.length === 1 ? '' : 's'} over the next seven days` : 'Nothing over the next seven days';
  const head = `<button class="foldrow" data-act="comingToggle" aria-expanded="${st.comingOpen}"><span><span class="label" style="display:block;margin:0">Coming up</span><strong>${count}</strong></span><span class="chev ${st.comingOpen ? 'up' : ''}">${icon('chevron')}</span></button>`;
  if (!st.comingOpen) return `<section class="card">${head}</section>`;
  return `<section class="card">${head}${rows.slice(0, 8).map(({ iso, it }) => `<button class="evrow ${it.status || ''}" data-go="calendar" data-sel="${iso}">
      <span class="when">${esc(label(iso))}<br>${esc(it.time ? t12(it.time) : 'All day')}</span><span class="what">${esc(it.title)}<div class="muted small" style="font-weight:400">${esc(it.sub)}</div></span>${it.status === 'done' ? '<span class="pill paid">Done</span>' : ''}<span class="chev">${icon('chevron')}</span></button>`).join('')}
    <div class="row" style="margin-top:0.6rem"><button class="btn2" data-go="calendar">See the month</button><button class="btn2" data-go="add">Add</button></div></section>`;
}

function workCard(iso) {
  if (weekday(iso) === 6) return `<section class="card sabbath">${icon('sunset', 30)}<div><div class="big" style="font-size:var(--text-lg)">Happy Sabbath${st.name ? ', ' + esc(st.name) : ''}!</div><div class="muted">The Sabbath ends at sunset, ${esc(t12(sunset(iso)))}.</div></div></section>`;
  const sh = shiftOn(iso);
  if (!sh) return `<section class="card"><div class="title">Off today</div></section>`;
  const blocks = dayBlocks(sh, st.blocks);
  const sun = sunset(iso), sunAt = barPosition(sh, sun);
  const times = blocks.map((b) => `<div class="line"><span>${esc(b.label)}</span><strong>${esc(b.len >= 30 ? range12(b.start, b.end) : t12(b.start))}</strong></div>`).join('');
  return `<button class="card workcard" data-go="work" style="text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%">
    <div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div style="flex:1"><div class="title">${sh.why === 'winter' ? 'Winter Friday' : 'Work today'}</div>
    <div class="big" style="font-size:var(--text-lg)">${esc(range12(sh.start, sh.end))}</div></div><span class="chev">${icon('chevron')}</span></div>
    <div class="shiftbar" aria-hidden="true">${blocks.map((b) => `<span class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" style="left:${b.left.toFixed(2)}%;width:${b.width.toFixed(2)}%"></span>`).join('')}${sunAt != null ? `<span class="sunline" style="left:${sunAt.toFixed(2)}%"></span>` : ''}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(sh.start))}</span><span>${esc(t12(sh.end))}</span></div>
    <div class="blocktimes">${times}${sunAt != null ? `<div class="line"><span>Sunset</span><strong>${esc(t12(sun))}</strong></div>` : ''}</div>
    ${sh.why === 'winter' ? `<div class="muted small" style="margin-top:0.4rem">Winter Fridays use your earliest schedule. Sunset tonight is ${esc(t12(sun))}.</div>` : ''}</button>`;
}

const viewToggle = () => `<div class="row" role="group" aria-label="Show">${[['month', 'Month'], ['week', 'Week']].map(([id, l]) => `<button class="chip" data-act="calView" data-v="${id}" aria-pressed="${st.calView === id}">${l}</button>`).join('')}</div>`;

// One item on a day: Call, Text, Directions and the portal; Done, Moved it, Cancelled.
function itemHtml(it) {
  const c = it.ev ? CONTACTS[it.ev.who] : (it.kind === 'bday' ? CONTACTS[it.who] : null);
  const who2 = it.ev?.who || it.who;
  const when = it.time ? t12(it.time) : 'All day';
  const btn = (act, how, ic, label) => `<button class="btn2 linkbtn" data-act="${act}" data-how="${how}" data-who="${esc(who2)}">${icon(ic, 22)}<span>${label}</span></button>`;
  const links = c ? `<div class="linkgrid">${c.phone ? btn('contact', 'Call', 'phone', 'Call') : ''}${c.phone && c.canText ? btn('contact', 'Text', 'chat', 'Text') : ''}${c.email ? btn('contact', 'Email', 'mail', 'Email') : ''}${c.address ? btn('directions', '', 'pin', 'Directions') : ''}</div>
    ${c.portal ? `<button class="btn2 linkbtn portal" data-act="portal" data-who="${esc(who2)}">${icon('globe', 22)}<span>${esc(c.portal.label)}<span class="host">${esc(portalHost(c.portal.url))}</span></span></button>` : ''}` : '';
  const note = it.ev?.note ? `<div class="note" style="margin-top:0">${icon('list', 20)} ${esc(it.ev.note)}</div>` : '';
  const exp = it.ev?.exp?.length ? `<div class="muted">Spent ${usd0(it.ev.exp.reduce((s, x) => s + x.amt, 0))} · ${it.ev.exp.map((x) => `${x.cat} ${usd0(x.amt)}`).join(', ')}</div>` : '';
  const remind = it.ev?.remind ? `<div class="muted small">${icon('bell', 18)} Reminder ${esc(it.ev.remind)}</div>` : '';
  let status = '';
  if (it.ev) {
    const id = it.ev.id;
    if (st.moving === id) {
      status = `<section class="card stack" style="padding:0.8rem"><p class="label" style="margin:0">Move it to</p><div class="chips">${Array.from({ length: 8 }, (_, i) => addDays(it.ev.date, i + 1)).map((d) => `<button class="chip" data-act="moveTo" data-id="${id}" data-d="${d}">${esc(dayName(d))}</button>`).join('')}</div>
        <button class="btn2" data-act="moveCancel">Cancel</button></section>`;
    } else if (it.status === 'planned') {
      status = `<div class="acts"><button class="btn" data-act="mark" data-s="done" data-id="${id}">Done</button><button class="btn2" data-act="moveStart" data-id="${id}">Moved it</button><button class="btn2" data-act="mark" data-s="cancelled" data-id="${id}">Cancelled</button></div>`;
    } else {
      status = `<div><span class="pill ${it.status === 'done' ? 'paid' : 'due'}">${it.status === 'done' ? 'Done' : 'Cancelled'}</span> <button class="link" data-act="mark" data-s="planned" data-id="${id}">Undo</button></div>`;
    }
  }
  const more = it.ev ? `<div class="row"><button class="btn2" data-act="note" data-id="${it.ev.id}">${it.ev.note ? 'Edit note' : '+ Note'}</button><button class="btn2" data-act="expense" data-id="${it.ev.id}">+ Expense</button></div>` : '';
  return `<div class="item"><div class="when">${esc(when)}</div><div class="what" style="${it.status === 'cancelled' ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(it.title)}</div><div class="muted">${esc(it.sub)}${it.ev?.repeat ? ' · ' + esc(it.ev.repeat) : ''}</div>${c?.office ? `<div class="muted">${esc(c.office)} · ${esc(c.sub)}</div>` : ''}${remind}${note}${exp}${status}${links}${more}</div>`;
}

// The week, Sunday to Saturday like the month grid, with work hours on each day.
function weekHtml() {
  const days = weekOf(st.sel);
  const rows = days.map((iso) => {
    const items = itemsOn(iso), work = items.find((x) => x.kind === 'work'), rest = items.filter((x) => x.kind !== 'work');
    return `<section class="card ${iso === TODAY ? 'weekday today' : 'weekday'}"><div class="wkhead"><div><strong>${esc(iso === TODAY ? 'Today · ' + dayName(iso) : dayName(iso))}</strong>
        ${work ? `<div class="muted small">${esc(work.title)} ${esc(t12(work.time))} ${esc(work.sub)}</div>` : ''}</div><button class="btn2 wkadd" data-go="add" aria-label="Add on ${esc(longDate(iso))}">${icon('plus', 22)}</button></div>
      ${rest.length ? rest.map((it) => `<button class="evrow ${it.status || ''}" data-act="weekOpen" data-d="${iso}"><span class="when">${esc(it.time ? t12(it.time) : 'All day')}</span><span class="what">${esc(it.title)}<div class="muted small" style="font-weight:400">${esc(it.sub)}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted small" style="margin:0.3rem 0 0">Nothing</p>'}</section>`;
  }).join('');
  return shell('Calendar', 'calendar', `<main class="screen">${viewToggle()}
    <section class="card"><div class="monthnav"><button class="btn2" data-act="weekNav" data-d="-7" aria-label="Previous week">${icon('back')}</button><h2>${esc(dayName(days[0]).slice(4, 9))} – ${esc(dayName(days[6]).slice(4, 9))}</h2><button class="btn2" data-act="weekNav" data-d="7" aria-label="Next week">${icon('chevron')}</button></div></section>
    ${rows}</main>`);
}

S.calendar = () => {
  if (st.calView === 'week') return weekHtml();
  const [y, m] = st.calMonth.split('-').map(Number);
  const first = `${st.calMonth}-01`, pad = weekday(first), n = daysInMonth(y, m);
  const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="dow">${d.slice(0, 2)}</div>`);
  for (let i = 0; i < pad; i++) cells.push('<span class="blank"></span>');
  for (let d = 1; d <= n; d++) {
    const iso = toISO(y, m, d), has = itemsOn(iso).some((x) => x.kind !== 'work');
    cells.push(`<button class="${iso === TODAY ? 'today' : ''}" aria-pressed="${iso === st.sel}" data-act="pickDay" data-d="${iso}" aria-label="${esc(longDate(iso))}">${d}<span class="dot" style="visibility:${has ? 'visible' : 'hidden'}"></span></button>`);
  }
  const monthName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const items = itemsOn(st.sel).map(itemHtml).join('') || '<p class="muted">Nothing on this day.</p>';
  return shell('Calendar', 'calendar', `<main class="screen">${viewToggle()}
    <section class="card stack">
      <div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0" data-act="month" data-d="-1" aria-label="Previous month">${icon('back')}</button>
        <h2 style="text-align:center;margin:0">${esc(monthName)}</h2><button class="btn2" style="flex:0" data-act="month" data-d="1" aria-label="Next month">${icon('chevron')}</button></div>
      <div class="month">${cells.join('')}</div></section>
    <section class="card"><div class="row" style="align-items:center;flex-wrap:nowrap"><h2 style="margin:0">${esc(longDate(st.sel))}</h2><button class="btn2" style="flex:0;white-space:nowrap" data-act="dayNote">+ Day note</button></div>${st.dayNotes?.[st.sel] ? `<div class="note">${icon('list', 20)} ${esc(st.dayNotes[st.sel])}</div>` : ''}${items}</section>
    <button class="btn main" data-go="add">${icon('plus', 24)} Add something</button>
  </main>`);
};

// Add flow: type → who → reason → day → time → save. "Same as last time" skips to the day.
S.add = () => {
  const a = st.add || (st.add = { step: 0 });
  const steps = ['What kind of thing?', 'Who?', 'What for?', 'Which day?', 'What time?'];
  let body = '';
  const back = a.step > 0 && a.step < 5 ? `<button class="btn2" data-act="addBack">Back</button>` : '';
  if (a.step === 0) {
    body = `<div class="typetiles">${TYPES.map((t) => `<button class="tile ${t.tint}" data-act="addType" data-t="${esc(t.name)}">${icon(t.ic, 32)}${esc(t.name)}</button>`).join('')}</div>`;
  } else if (a.step === 1) {
    if (a.type === 'Type my own') {
      body = `<label class="stack"><span class="label">What is it?</span><input id="ownTitle" class="input" value="${esc(a.title || '')}" placeholder="Trash day, Call Beth…"></label>
        <p class="muted small">You type it once. After that it's a choice in the list.</p>
        <span class="label">How often?</span><div class="chips">${['One time', 'Every week', 'Every 2 weeks', 'Every month'].map((r) => `<button class="chip" data-act="ownRepeat" data-r="${r}" aria-pressed="${a.repeat === r}">${r}</button>`).join('')}</div>
        <button class="btn main" data-act="ownNext">Next</button>`;
    } else {
      const kind = a.type === 'Dessert delivered' ? 'Family' : a.type;
      const who = Object.entries(CONTACTS).filter(([, c]) => c.kind === kind).sort((x, y) => y[1].uses - x[1].uses);
      body = `<div class="stack">${who.map(([n, c]) => `<button class="icard" data-act="addWho" data-w="${esc(n)}">${icon('phone', 26)}<div class="body"><div class="title">${esc(n)}</div><div class="muted">${esc(c.sub)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
        <button class="btn2" data-act="newContact" data-from="add">+ Someone new</button></div><p class="muted small">Most used first.</p>`;
    }
  } else if (a.step === 2) {
    const c = CONTACTS[a.who];
    const reasons = a.type === 'Dessert delivered' ? DESSERTS : TYPES.find((t) => t.name === a.type).reasons;
    body = `${c?.last && a.type !== 'Dessert delivered' ? `<button class="btn main" data-act="same">Same as last time: ${esc(c.last.reason)}, ${esc(t12(c.last.time))}</button><p class="muted" style="text-align:center">or pick</p>` : ''}
      <div class="chips">${reasons.map((r) => `<button class="chip" data-act="addReason" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>`;
  } else if (a.step === 3) {
    const days = Array.from({ length: 14 }, (_, i) => addDays(TODAY, i)).filter((d) => weekday(d) !== 6);
    body = `<div class="chips">${days.map((d) => `<button class="chip" data-act="addDay" data-d="${d}" aria-pressed="${a.day === d}">${esc(d === TODAY ? 'Today' : dayName(d))}</button>`).join('')}</div>
      <p class="muted small">Saturdays are left off. Tap Calendar for a day further out.</p>`;
  } else if (a.step === 4) {
    const times = ['07:00', '09:00', '09:30', '10:30', '11:00', '13:00', '14:30', '16:00', '18:00'];
    body = `<p class="label" style="margin:0">Does it repeat?</p><div class="chips">${["Doesn't repeat", 'Every 3 months', 'Every 6 months', 'Every year'].map((r) => `<button class="chip" data-act="addRepeat" data-r="${r}" aria-pressed="${(a.series || "Doesn't repeat") === r}">${r}</button>`).join('')}</div>
      <p class="label" style="margin:0.4rem 0 0">Tap a time to save</p><div class="chips">${times.map((t) => `<button class="chip" data-act="addTime" data-t="${t}" aria-pressed="${a.time === t}">${esc(t12(t))}</button>`).join('')}</div>`;
  } else {
    body = `<section class="card empty">${icon('calendar', 44)}<h2>Saved</h2><p><strong>${esc(a.summary)}</strong></p><p>${esc(a.when)}</p>
      <p class="muted">${a.series && a.series !== "Doesn't repeat" ? esc(a.series) + '. ' : ''}Reminder: the day before.</p>
      <p class="muted">That took ${a.taps} taps.</p></section>
      <button class="btn main" data-act="seeIt">See it on the calendar</button><button class="btn2" data-act="addAgain">Add something else</button>`;
  }
  const summary = a.step > 0 && a.step < 5 ? `<p class="muted">${esc([a.type, a.who, a.reason, a.day && dayName(a.day)].filter(Boolean).join(' · '))}</p>` : '';
  return shell('Add', 'plus', `<main class="screen">${a.step < 5 ? `<p class="step">Step ${a.step + 1} of 5</p><h2>${steps[a.step]}</h2>` : ''}${summary}${body}${back}</main>`);
};

S.work = () => {
  const wk = weekStart(TODAY);
  const days = [0, 1, 2, 3, 4].map((i) => addDays(wk, i)).map((d) => { const sh = shiftOn(d); return `<div class="weekrow"><span class="d">${esc(dayName(d).slice(0, 3))}</span><span class="h">${sh ? esc(range12(sh.start, sh.end)) : 'Off'}${sh?.why === 'winter' ? ' <span class="pill paid">Winter Friday</span>' : ''}${sh?.why === 'changed' ? ' <span class="pill due">Changed</span>' : ''}</span><button class="btn2" data-act="changeDay" data-d="${d}">Change</button></div>`; }).join('');
  const weekBtns = PRESETS.map((p) => `<button class="chip" data-act="week" data-id="${p.id}" aria-pressed="${st.weekTpl === p.id}">${esc(range12(p.start, p.end))} · ${esc(daysText(workDays(p)))}</button>`).join('');
  const change = st.changeDay ? `<section class="card stack"><h2>${esc(longDate(st.changeDay))}</h2><p class="muted">Pick hours for this day only. The rest of the week stays.</p>
    <div class="stack">${PRESETS.map((p) => `<button class="chip" data-act="override" data-id="${p.id}">${esc(range12(p.start, p.end))}</button>`).join('')}</div><button class="btn2" data-act="changeDay" data-d="">Cancel</button></section>` : '';
  const blockRows = st.blocks.map((b, i) => `<div class="stack" style="padding:0.6rem 0;border-top:1px solid var(--line)"><div><strong>${esc(b.label)}</strong> · ${Math.floor(b.after / 60)} hr${b.after % 60 ? ' ' + (b.after % 60) + ' min' : ''} after you start · ${b.len} min</div>
    <div class="row"><button class="btn2" data-act="blockMove" data-i="${i}" data-d="-15">15 min earlier</button><button class="btn2" data-act="blockMove" data-i="${i}" data-d="15">15 min later</button></div></div>`).join('');
  return shell('Work', 'briefcase', `<main class="screen">
    ${workCard(TODAY).replace('data-go="work"', '')}
    ${change}
    <section class="card"><p class="label">This week</p>${days}</section>
    <section class="card stack"><p class="label">Which start this week?</p><div class="stack">${weekBtns}</div></section>
    <section class="card stack"><p class="label">Winter Fridays</p><p>${st.winterFridays ? 'On. Fridays use your earliest schedule, 7:00 am – 3:30 pm.' : 'Off. Fridays use the week’s schedule.'} Lifehack asks you when sunset gets early, and again in spring. Nothing changes until you say yes.</p>
      <button class="btn2" data-act="winterToggle">${st.winterFridays ? 'Turn off' : 'Turn on'}</button></section>
    <section class="card"><p class="label">Breaks and lunch</p>${blockRows}<p class="muted small">In the app you can also drag them on the bar.</p></section>
  </main>`, 'more');
};

S.money = () => {
  const bv = billsView();
  const row = (b) => {
    const late = !b.paid && b.due < TODAY;
    const state = b.paid ? `<span class="pill paid">Paid ${esc(shortDate(b.paid))}</span>` : `<span class="pill ${late ? 'late' : 'due'}">Due ${esc(shortDate(b.due))}</span>`;
    return `<div class="billrow"><div class="body"><div class="title">${esc(b.name)}</div><div class="muted money">${b.varies && !b.paid ? 'about ' : ''}${usd0(b.amt)}${b.card ? ' minimum' : ''}${late ? ` · was due ${esc(shortDate(b.due))}` : ''}</div><div>${state}</div></div>
      ${b.paid ? '' : `<button class="btn" data-act="paid" data-id="${b.id}">Mark paid</button>`}</div>`;
  };
  const inWindow = st.bills.filter((b) => b.due < st.pay.next || (b.paid && b.paid >= st.pay.last));
  const later = st.bills.filter((b) => !inWindow.includes(b));
  return shell('Money', 'money', `<main class="screen">
    <section class="card stack"><p class="label">Until payday ${esc(dayName(st.pay.next))} (${daysBetween(TODAY, st.pay.next)} days)</p>
      <div class="kv"><span>Due</span><strong class="money">${usd0(bv.total + bv.paidThis)}</strong></div>
      <div class="kv"><span>Paid</span><strong class="money">${usd0(bv.paidThis)}</strong></div>
      <div class="kv total"><span>Still due</span><span class="money">${usd0(bv.total)}</span></div>
      ${inWindow.sort((a, b) => a.due.localeCompare(b.due)).map(row).join('')}</section>
    <button class="btn main" data-go="paycheck">${icon('money', 24)} I got paid</button>
    <section class="card"><p class="label">After payday</p>${later.map(row).join('')}</section>
    ${payoffHtml()}
    <p class="muted small">These are your own numbers to help you plan, not financial advice.</p>
  </main>`, 'more');
};

// Payoff calculator and which card (sample cards).
const CARDS = [{ name: 'Discover', apr: 24.99 }, { name: 'Visa', apr: 19.99 }, { name: 'Store card', apr: 0, promo: 'March' }];
function payoffHtml() {
  const o = st.payoff, c = CARDS[o.card], n = o.months, bal = o.amt;
  let pay = bal / n, interest = 0;
  if (c.apr > 0) { const r = c.apr / 1200; pay = (bal * r) / (1 - Math.pow(1 + r, -n)); interest = pay * n - bal; }
  const done = addDays(TODAY, Math.round(n * 30.44));
  const promoWarn = c.promo && n > 3;
  const best = n <= 3 ? 'Store card: 0% until March, and you pay it off before then.' : 'Visa: the lowest rate after the store card\'s 0% ends.';
  const chips = (key, list, label) => list.map(([v, l]) => `<button class="chip" data-act="payoff" data-k="${key}" data-v="${v}" aria-pressed="${o[key] === v}">${l}</button>`).join('');
  return `<section class="card stack"><p class="label">Payoff calculator</p>
    <div><strong>How much?</strong><div class="chips" style="margin-top:0.4rem">${chips('amt', [[500, '$500'], [1000, '$1,000'], [2500, '$2,500']])}</div></div>
    <div><strong>On which card?</strong><div class="chips" style="margin-top:0.4rem">${chips('card', CARDS.map((x, i) => [i, `${x.name} · ${x.apr ? x.apr + '%' : '0% until March'}`]))}</div></div>
    <div><strong>Pay it off in</strong><div class="chips" style="margin-top:0.4rem">${chips('months', [3, 6, 12, 18, 24].map((m) => [m, m + ' months']))}</div></div>
    <div class="kv total"><span>${usd(pay)} a month</span><span class="small">paid off about ${esc(shortDate(done))}</span></div>
    <div class="kv"><span>Interest</span><span class="money">${usd(interest)} total</span></div>
    ${promoWarn ? '<div class="note" style="margin:0">0% ends in March. Anything left after that gets charged interest.</div>' : ''}
    <div class="kv"><span>Best card for this</span><strong style="text-align:right">${esc(best)}</strong></div>
    <p class="muted small" style="margin:0">Estimates to help you decide, not financial advice.</p></section>`;
}

S.paycheck = () => {
  const amt = Number(st.pad || st.pay.usual);
  const next2 = addDays(st.pay.next, st.pay.every);
  const bills = spokenFor(st.bills.map((b) => ({ ...b, nextDue: b.due, amount: b.amt, paid: !!b.paid })), TODAY, next2);
  const v = paycheckView(amt, bills.total);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return shell('I got paid', 'money', `<main class="screen">
    <section class="card stack"><p class="label">Take-home pay</p><div class="amount money">${usd(amt)}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      <p class="muted small">Type what you took home. It starts with your last paycheck's amount.</p></section>
    <section class="card"><div class="kv"><span>First tithe (10%)</span><span class="money">${usd(v.first)}</span></div>
      <div class="kv"><span>Second tithe (10%)</span><span class="money">${usd(v.second)}</span></div>
      <div class="kv"><span>Bills due before your next payday (${esc(shortDate(next2))})</span><span class="money">${usd(v.bills)}</span></div>
      <div class="kv total" style="${v.short ? 'color:var(--amber)' : ''}"><span>${v.short ? 'More than this paycheck' : 'Left after tithes and bills'}</span><span class="money">${usd(v.short || v.left)}</span></div></section>
    <button class="btn main" data-act="record">Record both tithes</button>
  </main>`, 'money');
};

S.tithes = () => {
  const tv = titheView(), f = tv.feast;
  const planRows = ['Passover', 'Unleavened Bread', 'Pentecost', 'Trumpets', 'Atonement'].map((k) => {
    const h = holyDays().find((x) => x.name === k);
    return `<div class="kv"><span>${esc(k)} <span class="muted small">${esc(shortDate(h.date))}</span></span><span class="money">${usd0(st.plan[k])}</span></div>`;
  }).join('');
  const feastRows = Object.entries(st.plan.Feast).map(([cat, a]) => {
    const spent = st.tithe.spent.filter((x) => x.cat === cat).reduce((s, x) => s + x.amt, 0);
    return `<div class="stack" style="gap:0.3rem;padding:0.5rem 0"><div class="kv" style="border:0;padding:0"><span>${esc(cat)}</span><span class="money">${usd0(spent)} of ${usd0(a)}</span></div><div class="progress"><span style="width:${Math.min(100, (spent / a) * 100)}%"></span></div></div>`;
  }).join('');
  const planTotal = tv.earlier + tv.feastPlan, over = planTotal - (tv.atFeast + tv.earlier);
  return shell('Tithes', 'tithe', `<main class="screen">
    <section class="card stack"><p class="label">Feast of Tabernacles</p><div class="big">${tv.days} days</div>
      <div class="muted">${esc(shortDate(f.date))} – ${esc(shortDate(f.end))}, 2027 · begins at sunset ${esc(dayName(addDays(f.date, -1)))}</div></section>
    <section class="card"><p class="label">Second tithe</p><div class="amount money" style="text-align:left">${usd(tv.balance)}</div>
      <div class="kv"><span>Carried from last year</span><span class="money">${usd(st.tithe.carried)}</span></div>
      <div class="kv"><span>Saved this year</span><span class="money">${usd(tv.saved)}</span></div>
      <div class="kv"><span>Spent this year</span><span class="money">${usd(tv.spent)}</span></div>
      <p class="muted small">For holy days only. What's left after the Last Great Day carries into next year.</p></section>
    <section class="card"><p class="label">First tithe paid this year</p><div class="big money">${usd(tv.first)}</div><p class="muted small">Tithe year: Oct 4, 2026 to the Last Great Day, Oct 23, 2027.</p></section>
    <section class="card"><p class="label">Holy day plan</p>${planRows}
      <div class="kv total"><span>Feast plan</span><span class="money">${usd0(tv.feastPlan)}</span></div>${feastRows}
      <div class="note">${over > 0 ? `Your plan is ${usd0(over)} more than your second tithe will be.` : `About ${usd0(tv.atFeast)} by the Feast, after ${usd0(tv.earlier)} planned for the earlier holy days.`}</div></section>
    <div class="row"><button class="btn" data-go="paycheck">I got paid</button><button class="btn2" data-act="expOpen">+ Holy day expense</button></div>
    ${st.expOpen ? `<section class="card stack"><p class="label">Add a holy day expense</p><div class="chips">${FEAST_CATS.map((c) => `<button class="chip" data-act="expCat" data-c="${c}" aria-pressed="${st.expCat === c}">${c}</button>`).join('')}</div>
      <label class="stack"><span class="label">Amount ($)</span><input id="expAmt" class="input" inputmode="decimal" placeholder="0.00"></label>
      <div class="row"><button class="btn" data-act="expSave">Add expense</button><button class="btn2" data-act="expOpen">Cancel</button></div></section>` : ''}
  </main>`, 'more');
};

// Health: one toggle at the top for each part, so nothing is buried.
const HTABS = [['sugar', 'drop', 'Blood sugar'], ['meds', 'shield', 'Medications'], ['labs', 'list', 'Lab results'], ['history', 'book', 'History']];
S.health = () => {
  st.htab = st.htab || 'sugar';
  const toggle = `<div class="htabs" role="tablist" aria-label="Health">${HTABS.map(([id, ic, label]) => `<button role="tab" class="chip" data-act="htab" data-t="${id}" aria-selected="${st.htab === id}" aria-pressed="${st.htab === id}">${icon(ic, 24)}${label}</button>`).join('')}</div>`;
  const body = { sugar: sugarHtml, meds: medsHtml, labs: labsHtml, history: historyHtml }[st.htab]();
  return shell('Health', 'heart', `<main class="screen">${toggle}${body}
    <p class="muted small">Lifehack shows your numbers and the ranges printed on your reports. It doesn't give medical advice.</p></main>`);
};

function sugarHtml() {
  const r = st.readings.slice(-14), vals = r.map((x) => x.v), last = r[r.length - 1];
  const W = 340, H = 170, x = (i) => 36 + (i / (r.length - 1)) * (W - 50), y = (v) => 12 + ((180 - Math.min(180, Math.max(60, v))) / 120) * (H - 34);
  const pts = r.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const inRange = vals.filter((v) => v >= 80 && v <= 130).length;
  const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  const chart = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fasting readings, last 14 days, average ${avg}">
    <rect x="36" y="${y(130)}" width="${W - 50}" height="${y(80) - y(130)}" fill="var(--tint-green)"/>
    ${[80, 130, 180].map((v) => `<text x="30" y="${y(v) + 4}" text-anchor="end">${v}</text><line x1="36" x2="${W - 14}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/>`).join('')}
    <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
    ${r.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${i === r.length - 1 ? 5.5 : 4}" fill="${p.v < 80 || p.v > 130 ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
    <text x="36" y="${H - 4}">${esc(shortDate(r[0].date))}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${esc(shortDate(last.date))}</text></svg>`;
  return `<section class="card stack"><div class="row" style="align-items:baseline;flex-wrap:nowrap"><div class="amount" style="text-align:left;flex:0">${last.v}</div><div>mg/dL · fasting, ${last.date === TODAY ? 'this morning' : esc(shortDate(last.date))}</div></div>
      ${chart}<div class="kv"><span>Average, 14 days</span><strong>${avg}</strong></div><div class="kv"><span>In your range</span><strong>${inRange} of ${vals.length}</strong></div>
      <p class="muted small">Sample range 80–130. In the app this comes from your doctor.</p>
      <button class="btn main" data-go="reading">${icon('plus', 24)} Add a reading</button></section>`;
}

function medsHtml() {
  return st.meds.map((m, i) => `<section class="card stack"><div class="title">${esc(m.name)}</div><div class="muted">${esc(m.how)} · last filled ${esc(shortDate(m.last))}</div>
    <div>Runs out about <strong>${esc(shortDate(runsOut(m)))}</strong></div><button class="btn2" data-act="filled" data-i="${i}">Filled today</button></section>`).join('')
    + `<button class="btn2" data-act="print" data-what="your medication list">Print my list</button>
    <p class="muted small">Refill reminders only. They never name the medicine on your lock screen.</p>`;
}

// ---------- lab results (sample numbers; ranges as printed on the report) ----------
const LAB_DATES = ['2025-12-09', '2026-06-10', '2026-11-18'];
const LABS = [
  { test: 'A1C', unit: '%', lo: 4.0, hi: 5.6, v: [6.4, 6.1, 5.9] },
  { test: 'Fasting glucose', unit: 'mg/dL', lo: 70, hi: 99, v: [124, 118, 112] },
  { test: 'LDL cholesterol', unit: 'mg/dL', lo: 0, hi: 99, v: [131, 124, 118] },
  { test: 'HDL cholesterol', unit: 'mg/dL', lo: 40, hi: null, v: [48, 51, 55] },
  { test: 'Triglycerides', unit: 'mg/dL', lo: 0, hi: 149, v: [168, 152, 139] },
  { test: 'TSH (thyroid)', unit: 'mIU/L', lo: 0.45, hi: 4.5, v: [2.1, 2.4, 2.2] },
  { test: 'Creatinine (kidney)', unit: 'mg/dL', lo: 0.57, hi: 1.0, v: [0.9, 0.95, 0.92] },
];
const flag = (t, v) => (t.hi != null && v > t.hi ? 'High' : v < t.lo ? 'Low' : '');
const rangeText = (t) => (t.hi == null ? `${t.lo} or more` : t.lo === 0 ? `under ${t.hi + (t.unit === '%' ? 0.1 : 1)}` : `${t.lo}–${t.hi}`);
const fmtV = (v) => (Number.isInteger(v) ? String(v) : String(v));

function labsHtml() {
  st.labMode = st.labMode || 'date';
  st.labDate = st.labDate ?? 2; st.labA = st.labA ?? 1; st.labB = st.labB ?? 2;
  st.labTests = st.labTests || ['A1C', 'Fasting glucose'];
  const modes = [['date', 'By date'], ['dates', 'Compare 2 dates'], ['tests', 'Compare 2 tests']]
    .map(([id, l]) => `<button class="chip" data-act="labMode" data-m="${id}" aria-pressed="${st.labMode === id}">${l}</button>`).join('');
  const dateChips = (key) => LAB_DATES.map((d, i) => `<button class="chip" data-act="labPick" data-k="${key}" data-i="${i}" aria-pressed="${st[key] === i}">${esc(shortDate(d))}, ${d.slice(0, 4)}</button>`).join('');
  let body = '';
  if (st.labMode === 'date') {
    const i = st.labDate;
    const out = LABS.filter((t) => flag(t, t.v[i]));
    const alert = i > 0 && out.length ? `<div class="note" style="margin-top:0">${esc(out[0].test)} ${fmtV(out[0].v[i])} is above the lab's range. It was ${fmtV(out[0].v[i - 1])} in ${esc(new Date(LAB_DATES[i - 1] + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' }))}.</div>` : '';
    body = `<div class="chips">${dateChips('labDate')}</div>${alert}
      <button class="btn2" data-act="portal" data-who="Dr. Patel">See the full report on Dr. Patel's portal</button>
      <section class="card">${LABS.map((t) => { const f = flag(t, t.v[i]); return `<div class="kv"><span><strong>${esc(t.test)}</strong><br><span class="muted small">Range ${esc(rangeText(t))} ${esc(t.unit)}</span></span>
        <span style="text-align:right"><strong class="money">${fmtV(t.v[i])}</strong> <span class="muted small">${esc(t.unit)}</span>${f ? `<br><span class="pill due">${f}</span>` : ''}</span></div>`; }).join('')}</section>`;
  } else if (st.labMode === 'dates') {
    const a = st.labA, b = st.labB;
    body = `<p class="label" style="margin:0">First date</p><div class="chips">${dateChips('labA')}</div>
      <p class="label" style="margin:0">Second date</p><div class="chips">${dateChips('labB')}</div>
      <section class="card"><div class="kv" style="font-weight:700"><span>Test</span><span>${esc(shortDate(LAB_DATES[a]))} → ${esc(shortDate(LAB_DATES[b]))}</span></div>
      ${LABS.map((t) => { const d = t.v[b] - t.v[a]; const arrow = d > 0 ? '▲' : d < 0 ? '▼' : '='; return `<div class="kv"><span>${esc(t.test)}</span><span class="money">${fmtV(t.v[a])} → <strong>${fmtV(t.v[b])}</strong> ${arrow} ${fmtV(Math.round(Math.abs(d) * 100) / 100)}</span></div>`; }).join('')}</section>`;
  } else {
    const chips = LABS.map((t) => `<button class="chip" data-act="labTest" data-t="${esc(t.test)}" aria-pressed="${st.labTests.includes(t.test)}">${esc(t.test)}</button>`).join('');
    body = `<p class="muted">Pick two tests to see side by side.</p><div class="chips">${chips}</div>
      <div class="grid2">${st.labTests.map((name) => miniChart(LABS.find((t) => t.test === name))).join('')}</div>`;
  }
  return `<div class="chips">${modes}</div>${body}
    <div class="row"><button class="btn2" data-act="soon" data-what="Adding lab results from a photo">+ From a photo</button><button class="btn2" data-act="print" data-what="these lab results">Print</button></div>
    <p class="muted small">Sample numbers. Values outside the range printed on the report are marked High or Low.</p>`;
}

function miniChart(t) {
  const W = 160, H = 110, vals = t.v, lo = Math.min(...vals, t.lo || Infinity, t.hi ?? Infinity), hi = Math.max(...vals, t.hi ?? -Infinity, t.lo);
  const pad = (hi - lo) * 0.15 || 1, min = lo - pad, max = hi + pad;
  const x = (i) => 14 + (i / (vals.length - 1)) * (W - 28), y = (v) => 10 + ((max - v) / (max - min)) * (H - 30);
  const band = t.hi != null ? `<rect x="10" y="${y(t.hi)}" width="${W - 20}" height="${Math.max(0, y(Math.max(t.lo, min)) - y(t.hi))}" fill="var(--tint-green)"/>` : `<rect x="10" y="10" width="${W - 20}" height="${Math.max(0, y(t.lo) - 10)}" fill="var(--tint-green)"/>`;
  return `<section class="card" style="padding:0.8rem"><div class="title">${esc(t.test)}</div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.test)}: ${vals.join(', ')} ${esc(t.unit)}">${band}
      <polyline points="${vals.map((v, i) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      ${vals.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${flag(t, v) ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
      <text x="14" y="${H - 4}">${LAB_DATES[0].slice(2, 7)}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${LAB_DATES[2].slice(2, 7)}</text></svg>
    <div class="small muted">${vals.map(fmtV).join(' → ')} ${esc(t.unit)}</div></section>`;
}

// ---------- medical history ----------
function historyHtml() {
  const visits = [
    ...st.events.filter((e) => e.date < TODAY && CONTACTS[e.who]?.kind === 'Doctor').map((e) => ({ date: e.date, who: e.who, reason: e.reason, note: e.note || '', spent: e.exp.reduce((s, x) => s + x.amt, 0) })),
    { date: '2026-06-10', who: 'Dr. Patel', reason: 'Checkup', note: 'Lab work done the same day.', spent: 25 },
    { date: '2026-03-02', who: 'Dr. Nguyen', reason: 'Eye exam', note: 'New reading glasses.', spent: 40 },
    { date: '2025-12-09', who: 'Dr. Patel', reason: 'Checkup', note: '', spent: 25 },
  ].sort((a, b) => b.date.localeCompare(a.date));
  st.vFilter = st.vFilter || 'All visits';
  const filters = ['All visits', 'Dr. Patel', 'Dr. Nguyen'].map((f) => `<button class="chip" data-act="vFilter" data-f="${f}" aria-pressed="${st.vFilter === f}">${f}</button>`).join('');
  const shown = visits.filter((v) => st.vFilter === 'All visits' || v.who === st.vFilter);
  const procs = st.procs.map((p) => `<div class="kv"><span><strong>${esc(p.what)}</strong><br><span class="muted">${esc(p.who)}</span></span><span>${esc(p.year)}</span></div>`).join('');
  const docs = Object.entries(CONTACTS).filter(([, c]) => c.kind === 'Doctor').sort((a, b) => b[1].uses - a[1].uses).map(([n, c]) => `<div class="item">
      <div class="what">${esc(n)}</div><div class="muted">${esc(c.sub)} · ${esc(c.office)}</div><div class="muted">${esc(c.address)}</div>
      ${c.portal ? `<div class="muted small">${esc(c.portal.label)}: ${esc(c.portal.for)} · <span style="word-break:break-all">${esc(new URL(c.portal.url).hostname)}</span></div>` : ''}
      <div class="acts"><button class="btn2" data-act="contact" data-how="Call" data-who="${esc(n)}">Call</button><button class="btn2" data-act="directions" data-who="${esc(n)}">Map</button>${c.portal ? `<button class="btn2" data-act="portal" data-who="${esc(n)}">Portal</button>` : '<span></span>'}</div></div>`).join('');
  return `<section class="card"><p class="label">My doctors</p>${docs}
      <button class="btn2" style="width:100%;margin-top:0.6rem" data-act="addDoctor">+ Add a doctor</button></section>
    <section class="card"><p class="label">Past surgeries and procedures</p>${procs}
      <button class="btn2" style="width:100%;margin-top:0.6rem" data-act="addProc">+ Add a past surgery or procedure</button></section>
    <section class="card"><p class="label">Visits</p><div class="chips" style="margin-bottom:0.4rem">${filters}</div>
      ${shown.map((v) => `<div class="item"><div class="when">${esc(longDate(v.date))}, ${v.date.slice(0, 4)}</div><div class="what">${esc(v.who)} · ${esc(v.reason)}</div>${v.note ? `<div class="muted">${esc(v.note)}</div>` : ''}${v.spent ? `<div class="muted">Spent ${usd0(v.spent)}</div>` : ''}</div>`).join('')}</section>
    <div class="row"><button class="btn2" data-act="print" data-what="your surgery and procedure history">Print history</button><button class="btn2" data-act="print" data-what="these visits">Print these visits</button></div>
    <p class="muted small">Doctor appointments become visits by themselves once the day passes.</p>`;
}

S.reading = () => {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  const tags = ['Fasting', 'Before meal', 'After meal', 'Bedtime'];
  st.tag = st.tag || 'Fasting';
  return shell('Add a reading', 'heart', `<main class="screen">
    <div class="amount">${esc(st.pad || '–')} <span class="muted" style="font-size:var(--text)">mg/dL</span></div>
    <div class="numpad">${keys.map((k) => k ? `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<span></span>').join('')}</div>
    <div class="chips">${tags.map((t) => `<button class="chip" data-act="tag" data-t="${t}" aria-pressed="${st.tag === t}">${t}</button>`).join('')}</div>
    <button class="btn main" data-act="saveReading" ${st.pad ? '' : 'disabled'}>Save</button></main>`, 'health');
};

// Everything as tiles, the most used first. Settings is last.
S.more = () => shell('More', 'grid', `<main class="screen">
  <div class="tiles">
    ${[['work', 'briefcase', 'Work', 't-teal'], ['money', 'money', 'Money', 't-green'], ['food', 'cart', 'Food', 't-yellow'], ['contacts', 'phone', 'Contacts', 't-teal'],
      ['tithes', 'tithe', 'Tithes', 't-green'], ['bible', 'book', 'Bible study', 't-purple'], ['desserts', 'cake', 'Desserts for next door', 't-purple'], ['birthdays', 'gift', 'Birthdays', 't-yellow']]
    .map(([to, ic, t, tint]) => `<button class="tile ${tint}" data-go="${to}">${icon(ic, 34)}${t}</button>`).join('')}
  </div>
  <button class="tile settingstile" data-go="settings">${icon('gear', 30)}Settings</button>
</main>`);

S.birthdays = () => {
  const next = st.birthdays.map((b) => { let d = `2026-${b.date.slice(5)}`; if (d < TODAY) d = `2027-${b.date.slice(5)}`; return { ...b, d, n: daysBetween(TODAY, d) }; }).sort((a, b) => a.n - b.n);
  return shell('Birthdays', 'gift', `<main class="screen"><section class="card">${next.map((b) => `<div class="kv"><span><strong>${esc(b.name)}</strong><br><span class="muted">${esc(shortDate(b.d))}${b.date.startsWith('0000') ? '' : ` · turns ${Number(b.d.slice(0, 4)) - Number(b.date.slice(0, 4))}`}</span></span><span>in ${b.n} days</span></div>`).join('')}</section>
    ${st.bdayForm ? `<section class="card stack"><p class="label">Add a birthday</p>
      <label class="stack"><span class="label">Name</span><input id="bName" class="input" autocomplete="off"></label>
      <label class="stack"><span class="label">Birthday (the year is optional)</span><input id="bDate" type="date" class="input"></label>
      <div><strong>Remind me</strong><div class="chips" style="margin-top:0.4rem">${[['week', 'A week before'], ['day', 'The day before'], ['morning', 'That morning']].map(([k, l]) => `<button class="chip" data-act="bLead" data-k="${k}" aria-pressed="${st.bdayLead[k]}">${l}</button>`).join('')}</div></div>
      <div class="row"><button class="btn" data-act="bSave">Save birthday</button><button class="btn2" data-act="bForm">Cancel</button></div></section>`
    : '<button class="btn main" data-act="bForm">+ Add a birthday</button>'}
    <p class="muted small">Birthdays show on the calendar every year. Reminders arrive as phone notifications.</p></main>`, 'more');
};

S.desserts = () => {
  const lastMade = (d) => st.deliveries.filter((x) => x.d === d).map((x) => x.date).sort().pop();
  const list = DESSERTS.map((d) => ({ d, last: lastMade(d) })).sort((a, b) => (a.last || '').localeCompare(b.last || ''));
  return shell('Desserts', 'cake', `<main class="screen">
    <button class="btn main" data-act="madeToday">Made one today for Joan</button>
    <button class="btn2" data-act="logDessert">+ Log a dessert delivery</button>
    <section class="card"><p class="label">Haven't made in a while</p>${list.map((x) => `<div class="kv"><span>${esc(x.d)}</span><span class="${!x.last || daysBetween(x.last, TODAY) > 60 ? 'bad' : 'muted'}">${x.last ? esc(shortDate(x.last)) : 'Never made'}</span></div>`).join('')}</section>
    <section class="card"><p class="label">Delivered</p>${st.deliveries.map((x) => `<div class="kv"><span>${esc(x.d)}<br><span class="muted">${esc(x.to)}</span></span><span class="muted">${esc(shortDate(x.date))}</span></div>`).join('')}</section>
    <section class="card stack"><p class="label">Desserts I make</p><p class="muted small" style="margin:0">These are the choices when you log a delivery.</p>
      ${DESSERTS.map((x, i) => `<div class="kv"><span>${esc(x)}</span><button class="link" data-act="dRemove" data-i="${i}">Remove</button></div>`).join('')}
      <div class="row" style="flex-wrap:nowrap"><input id="dNew" class="input" placeholder="New dessert" aria-label="New dessert" autocomplete="off"><button class="btn" style="flex:0" data-act="dAdd">Add</button></div></section>
  </main>`, 'more');
};

// ---------- contacts (Fix 11c) ----------
S.contacts = () => {
  const list = Object.entries(CONTACTS).sort((a, b) => a[0].localeCompare(b[0]));
  return shell('Contacts', 'phone', `<main class="screen">
    <input class="input" type="search" placeholder="Find someone" aria-label="Find someone" data-act="noop">
    <div class="stack">${list.map(([n, c]) => `<button class="icard" data-act="openContact" data-who="${esc(n)}">${icon(c.kind === 'Doctor' ? 'heart' : 'phone', 28)}<div class="body"><div class="title">${esc(n)}</div><div class="muted">${esc([c.sub, c.office].filter(Boolean).join(' · '))}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}</div>
    <button class="btn main" data-act="newContact">${icon('plus', 24)} Add a contact</button></main>`, 'more');
};

S.contact = () => {
  const n = st.who, c = CONTACTS[n];
  const btn = (act, how, ic, label) => `<button class="btn2 linkbtn" data-act="${act}" data-how="${how}" data-who="${esc(n)}">${icon(ic, 22)}<span>${label}</span></button>`;
  const next = st.events.filter((e) => e.who === n && e.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date));
  return shell(n, 'phone', `<main class="screen">
    <section class="card stack"><div class="muted">${esc([c.sub, c.office].filter(Boolean).join(' · '))}</div>
      ${c.phone ? `<div class="line"><span>Phone</span><strong>${esc(c.phone)}</strong></div>` : ''}
      ${c.address ? `<div class="line"><span>Address</span><strong style="text-align:right">${esc(c.address)}</strong></div>` : ''}
      <div class="linkgrid">${c.phone ? btn('contact', 'Call', 'phone', 'Call') : ''}${c.phone && c.canText ? btn('contact', 'Text', 'chat', 'Text') : ''}${c.email ? btn('contact', 'Email', 'mail', 'Email') : ''}${c.address ? btn('directions', '', 'pin', 'Directions') : ''}</div>
      ${c.portal ? `<button class="btn2 linkbtn portal" data-act="portal" data-who="${esc(n)}">${icon('globe', 22)}<span>${esc(c.portal.label)}<span class="host">${esc(portalHost(c.portal.url))}</span></span></button>
        <p class="small muted" style="margin:0">Your portal password stays in Chrome's password manager, never in Lifehack.</p>` : ''}</section>
    ${next.length ? `<section class="card"><p class="label">Coming up</p>${next.map((e) => `<button class="evrow" data-go="calendar" data-sel="${e.date}"><span class="when">${esc(dayName(e.date))}<br>${esc(t12(e.time))}</span><span class="what">${esc(e.reason)}</span><span class="chev">${icon('chevron')}</span></button>`).join('')}</section>` : ''}
    <button class="btn2" data-act="soon" data-what="Changing a contact">Change</button></main>`, 'contacts');
};

// Adding a contact, checked by the app's real rules (contacts.js tidy: https-only links).
S.contactEdit = () => {
  const k = st.ckind || 'doctor';
  const f = (id, label, attrs = '') => `<label class="stack"><span class="label">${label}</span><input id="${id}" class="input" autocomplete="off" ${attrs}></label>`;
  return shell('Add a contact', 'phone', `<main class="screen">
    <section class="card stack"><p class="label">Who is it?</p><div class="grid2">${CONTACT_KINDS.map((x) => `<button class="chip" data-act="ckind" data-k="${x.id}" aria-pressed="${k === x.id}">${esc(x.label)}</button>`).join('')}</div></section>
    ${f('cname', 'Name', `placeholder="${k === 'doctor' ? 'For example Dr. Brooks' : 'For example Ann Carter'}"`)}
    ${k === 'doctor' ? `<label class="stack"><span class="label">Kind of doctor</span><select id="cspec" class="input">${SPECIALTIES.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>` : ''}
    ${k !== 'person' ? f('coffice', 'Office or business name') : ''}
    ${f('cphone', 'Phone', 'type="tel" inputmode="tel"')}
    <label class="row check"><input id="ctext" type="checkbox"> <span>This number takes text messages</span></label>
    ${f('cemail', 'Email', 'type="email"')}
    ${f('caddr', 'Address, for Directions', 'placeholder="Street, city, state, zip"')}
    ${k !== 'person' ? f('curl', 'Website link (patient portal, scheduling)', 'placeholder="For example mychart.example.org" inputmode="url" autocapitalize="off"') : ''}
    ${st.cmsg ? `<p class="bad">${esc(st.cmsg)}</p>` : ''}
    <button class="btn main" data-act="saveContact">Save</button>
    <button class="btn2" data-go="${st.cfrom === 'add' ? 'add' : 'contacts'}">Cancel</button></main>`, null);
};

// ---------- Settings (as on her phone) ----------
S.settings = () => shell('Settings', 'gear', `<main class="screen">
  <label class="stack card"><span class="label">Your first name</span><input id="myname" class="input" value="${esc(st.name)}" placeholder="For Happy Sabbath on Saturdays"></label>
  <button class="icard" data-act="soon" data-what="Changing the pay schedule">${icon('money', 28)}<div class="body"><div class="title">Pay schedule</div><div class="muted">Every 2 weeks · next ${esc(longDate(st.pay.next))}</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-act="soon" data-what="Changing the time zone">${icon('sunset', 28)}<div class="body"><div class="title">Time zone</div><div class="muted">Eastern</div></div><span class="chev">${icon('chevron')}</span></button>
  <section class="card stack"><p class="label">Home, for sunset</p><div>Zip 37363 · Ooltewah, TN</div><button class="btn2" data-act="soon" data-what="Using where you are now">Use where I am now</button></section>
  <section class="card stack"><p class="label">Stop work before sunset by</p><div class="row">${[10, 15, 20, 30, 45].map((m) => `<button class="chip" aria-pressed="${m === BUFFER}" data-act="noop">${m} min</button>`).join('')}</div></section>
  <section class="card stack"><p class="label">Syncing</p><div>Syncing</div><button class="btn2" data-act="soon" data-what="Phones and tablets">Phones and tablets</button></section>
  <button class="icard" data-go="reminders">${icon('bell', 28)}<div class="body"><div class="title">Reminders</div><div class="muted">${st.remindersOn ? 'On for this phone' : 'Off for this phone'}</div></div><span class="chev">${icon('chevron')}</span></button>
  <section class="card stack"><p class="label">Data use</p><div class="line"><span>December so far</span><strong>About 180 KB</strong></div><div class="line"><span>November</span><strong>About 1.1 MB</strong></div>
    <p class="small muted">What this phone sent and got while syncing. Lifehack should use under 2 MB a month.</p></section>
  <section class="card stack"><p class="label">Safety</p>
    <button class="btn2" data-act="soon" data-what="Testing your recovery sheet">Test my recovery sheet</button>
    <button class="btn2" data-act="soon" data-what="Printing a new recovery sheet">Print a new recovery sheet</button>
    <button class="btn2" data-act="soon" data-what="Checking this phone">Check this phone</button>
    <button class="btn" data-go="lock">Lock Lifehack now</button></section>
  <button class="icard" data-go="herPhones">${icon('help', 28)}<div class="body"><div class="title">On Jen's phone: Her phones</div><div class="muted">What Jen sees, to know when something breaks</div></div><span class="chev">${icon('chevron')}</span></button>
</main>`, 'more');

S.reminders = () => shell('Reminders', 'bell', `<main class="screen">
  <section class="card stack"><p class="label">This phone</p><div class="big" style="font-size:var(--text-lg)">${st.remindersOn ? 'Reminders are on' : 'Reminders are off'}</div>
    <p class="muted">${st.remindersOn ? 'This phone shows a reminder before each item that has one, even when Lifehack is closed.' : 'Turn them on to get a reminder before appointments, even when Lifehack is closed.'}</p>
    ${st.remindersOn ? '<button class="btn main" data-act="remindTest">Send me a test reminder</button><button class="btn2" data-act="remindToggle">Turn off on this phone</button>' : '<button class="btn main" data-act="remindToggle">Turn on reminders</button>'}</section>
  <section class="card"><div class="line"><span>Reminders waiting</span><strong>4</strong></div><div class="line"><span>Next one</span><strong>${esc(shortDate('2026-12-06'))}, 8:00 am</strong></div></section>
  <p class="small muted">Reminders say only the kind of item and the time, like "Appointment today at 10:30 am". Open Lifehack to see the rest.</p></main>`, 'settings');

// What the helper's phone shows (Fix 19). Sample numbers.
S.herPhones = () => shell('Her phones', 'phone', `<main class="screen">
  <section class="note small" style="margin:0">This is <strong>Jen's</strong> phone's view. Jen also gets an alert if her phone hasn't synced in 2 days, or a reminder didn't reach it.</section>
  <section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap">${icon('phone', 28)}<h2 style="margin:0;flex:1">Samsung Galaxy S26 FE</h2></div>
    <div class="line"><span>Last synced</span><strong>${esc(shortDate(TODAY))}, 7:42 am</strong></div>
    <div class="line"><span>Lifehack version</span><strong>0.8.0</strong></div>
    <div class="line"><span>Reminders</span><strong>On</strong></div>
    <div><p class="label" style="margin-top:0.4rem">Problems on this phone</p><p class="muted small" style="margin:0">None.</p></div></section>
  <section class="card"><p class="label">Her reminders</p><div class="line"><span>Waiting to send</span><strong>4</strong></div><div class="line"><span>Sent in the last 7 days</span><strong>6</strong></div><div class="line"><span>Didn't arrive, last 7 days</span><strong>0</strong></div></section>
</main>`, 'settings');

const PARENT = { bible: 'more', food: 'more', contacts: 'more', contact: 'more', contactEdit: 'more', settings: 'more', reminders: 'more', herPhones: 'more', work: 'more', money: 'more', tithes: 'more', birthdays: 'more', desserts: 'more', paycheck: 'more', reading: 'health' };
function render() {
  st.parent = PARENT[st.screen];
  const focusKey = document.activeElement?.dataset?.act;
  root.innerHTML = (S[st.screen] || S.today)();
  if (st.undo) root.insertAdjacentHTML('beforeend', `<div class="undo" role="status"><span>${esc(st.undo.text)}</span><button data-act="undo">Undo</button></div>`);
  if (focusKey === 'pad') root.querySelector('[data-act="pad"]')?.focus({ preventScroll: true });
}

root.addEventListener('input', (e) => {
  if (e.target.id === 'myname') { st.name = e.target.value.trim(); return; }
  if (e.target.id === 'rSearch') { st.rSearch = e.target.value; const pos = e.target.selectionStart; render(); const el = document.getElementById('rSearch'); el.focus(); el.setSelectionRange(pos, pos); }
});

// ---------- actions ----------
const addTap = () => { st.add.taps = (st.add.taps || 0) + 1; };
root.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) {
    if (g.dataset.tab) st.htab = g.dataset.tab;
    if (g.dataset.sel) { st.sel = g.dataset.sel; st.calMonth = g.dataset.sel.slice(0, 7); }
    if (g.dataset.go === 'add' && (st.screen !== 'add' || !st.add || st.add.step === 5)) st.add = { step: 0, taps: 1 };
    else if (g.dataset.go === 'add') addTap();
    if (g.dataset.go === 'paycheck' || g.dataset.go === 'reading') st.pad = '';
    return go(g.dataset.go);
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const a = st.add, d = b.dataset;
  switch (d.act) {
    case 'unlock': return go('today', { locked: false });
    case 'help': return toast(`In the app, Jen gets a message: "Mom asked for help on ${document.querySelector('.bar h1')?.textContent || 'Today'}."`);
    case 'soon': return toast(`${d.what} is planned for a later version.`);
    case 'pickDay': st.sel = d.d; return render();
    case 'noop': return;
    case 'comingToggle': st.comingOpen = !st.comingOpen; return render();
    case 'dayFlip': TODAY = TODAY === FRIDAY ? addDays(FRIDAY, 1) : FRIDAY; st.sel = TODAY; return render();
    case 'pinMode': st.pinMode = !!d.on; st.pin = ''; return render();
    case 'pinKey': { if (d.k === '⌫') st.pin = st.pin.slice(0, -1); else st.pin += d.k; if (st.pin.length === 6) { st.pinMode = false; st.pin = ''; return go('today', { locked: false }); } return render(); }
    case 'winterAnswer': st.winterAsked = true; if (d.v === 'yes') { st.winterFridays = true; undoBar('Winter Fridays are on.', () => { st.winterFridays = false; st.winterAsked = false; }); } return render();
    case 'testament': st.bible.testament = d.t; return render();
    case 'bookOpen': st.bible.book = d.b; window.scrollTo(0, 0); return render();
    case 'bookClose': st.bible.book = null; return render();
    case 'chToggle': { const c = Number(d.c), on = !(st.bible.marks[st.bible.book] || []).includes(c); markChapter(st.bible.book, c, on); return render(); }
    case 'bookAll': { const [nm, n] = BOOKS.find(([b]) => b === st.bible.book); st.bible.marks[nm] = range1(n); st.bible.log.push({ date: TODAY, book: nm, ch: n }); toast(`${nm} marked studied.`); return render(); }
    case 'bookClear': st.bible.marks[st.bible.book] = []; st.bible.log = st.bible.log.filter((l) => l.book !== st.bible.book); return render();
    case 'logNext': { const n = nextChapter(); markChapter(n.book, n.ch, true); undoBar(`Logged ${chName(n.book, n.ch)} for today.`, () => markChapter(n.book, n.ch, false)); return render(); }
    case 'foodTab': st.foodTab = d.t; return render();
    case 'gAdd': { const v = document.getElementById('gItem')?.value.trim(); if (v) st.gList.push(v); return render(); }
    case 'gRemove': st.gList.splice(Number(d.i), 1); return render();
    case 'gRule': st.gRules[d.s] = RULES[(RULES.indexOf(st.gRules[d.s]) + 1) % RULES.length]; return render();
    case 'gSearch': st.gSearched = true; return render();
    case 'gFewer': st.gFewer = !st.gFewer; return render();
    case 'recipe': return toast(`In the app, ${d.n} opens with its ingredients and steps, and Add to my list.`);
    case 'payoff': st.payoff[d.k] = Number(d.v); return render();
    case 'expOpen': st.expOpen = !st.expOpen; return render();
    case 'expCat': st.expCat = d.c; return render();
    case 'expSave': { const amt = parseFloat(document.getElementById('expAmt')?.value || ''); if (!(amt > 0)) return toast('Type the amount first.'); st.tithe.spent.push({ cat: st.expCat, amt }); st.expOpen = false; toast(`Added ${usd(amt)} for ${st.expCat}.`); return render(); }
    case 'logDessert': st.add = { step: 1, taps: 1, type: 'Dessert delivered' }; return go('add');
    case 'dRemove': DESSERTS.splice(Number(d.i), 1); return render();
    case 'dAdd': { const v = document.getElementById('dNew')?.value.trim(); if (v && !DESSERTS.includes(v)) DESSERTS.push(v); return render(); }
    case 'bForm': st.bdayForm = !st.bdayForm; return render();
    case 'bLead': st.bdayLead[d.k] = !st.bdayLead[d.k]; return render();
    case 'bSave': { const name = document.getElementById('bName')?.value.trim(), date = document.getElementById('bDate')?.value; if (!name || !date) return toast('Type a name and pick the birthday.'); st.birthdays.push({ name, date }); st.bdayForm = false; toast(`${name}'s birthday is on your calendar every year.`); return render(); }
    case 'addRepeat': a.series = d.r; return render();
    case 'dayNote': { st.dayNotes = st.dayNotes || {}; st.dayNotes[st.sel] = 'Church potluck: bring the pecan pie.'; toast('Added an example. In the app you type a note for the whole day.'); return render(); }
    case 'calView': st.calView = d.v; return render();
    case 'weekNav': st.sel = addDays(st.sel, Number(d.d)); st.calMonth = st.sel.slice(0, 7); return render();
    case 'weekOpen': st.sel = d.d; st.calMonth = d.d.slice(0, 7); st.calView = 'month'; return render();
    case 'mark': {
      const ev = st.events.find((x) => x.id === d.id), before = st.marks[d.id];
      if (d.s === 'planned') delete st.marks[d.id]; else st.marks[d.id] = d.s;
      if (d.s !== 'planned') undoBar(`${ev.who}: ${d.s}.`, () => { if (before) st.marks[d.id] = before; else delete st.marks[d.id]; });
      return render();
    }
    case 'askYes': { const ev = st.events.find((x) => x.id === d.id); st.marks[d.id] = 'done'; st.offerNext = { who: ev.who, reason: ev.reason, time: ev.time }; undoBar(`${ev.who}: done.`, () => { delete st.marks[d.id]; st.offerNext = null; }); return render(); }
    case 'askMoved': { const ev = st.events.find((x) => x.id === d.id); st.moving = ev.id; st.sel = ev.date; st.calMonth = ev.date.slice(0, 7); st.calView = 'month'; return go('calendar'); }
    case 'moveStart': st.moving = d.id; return render();
    case 'moveCancel': st.moving = null; return render();
    case 'moveTo': { const ev = st.events.find((x) => x.id === d.id), from = ev.date; ev.date = d.d; delete st.marks[ev.id]; st.moving = null; st.sel = d.d; st.calMonth = d.d.slice(0, 7); undoBar(`Moved to ${dayName(d.d)}.`, () => { ev.date = from; st.sel = from; }); return render(); }
    case 'offerYes': { const n = st.offerNext; st.offerNext = null; st.add = { step: 3, taps: 1, type: 'Doctor', who: n.who, reason: n.reason, time: n.time, same: true }; return go('add'); }
    case 'offerNo': st.offerNext = null; return render();
    case 'openContact': st.who = d.who; return go('contact');
    case 'newContact': st.cfrom = d.from || 'contacts'; st.ckind = st.cfrom === 'add' && a?.type === 'Doctor' ? 'doctor' : st.cfrom === 'add' ? 'person' : 'doctor'; st.cmsg = ''; return go('contactEdit');
    case 'ckind': st.ckind = d.k; return render();
    case 'saveContact': return saveContact();
    case 'remindToggle': st.remindersOn = !st.remindersOn; toast(st.remindersOn ? 'Reminders are on for this phone.' : 'Reminders are off for this phone.'); return render();
    case 'remindTest': return toast('In the app, a test reminder shows on this phone in a few seconds.');
    case 'month': { const [y, m] = st.calMonth.split('-').map(Number); st.calMonth = toISO(y, m + Number(d.d), 1).slice(0, 7); st.sel = `${st.calMonth}-01`; return render(); }
    case 'contact': { const c = CONTACTS[d.who]; return toast(d.how === 'Call' ? `In the app, this opens your dialer with ${c.phone}.` : d.how === 'Text' ? `In the app, this opens Messages to ${d.who} with "Hi, I have an appointment with you on ${longDate(st.sel)}."` : `In the app, this opens your email to ${c.email}.`); }
    case 'directions': { const c = CONTACTS[d.who]; return toast(`In the app, this opens Google Maps to ${c.address}.`); }
    case 'portal': { const c = CONTACTS[d.who]; return toast(`In the app, this opens ${c.office}'s ${c.portal.label.toLowerCase()} at ${new URL(c.portal.url).hostname}. Your passwords stay in your password manager.`); }
    case 'addDoctor': return toast('In the app: name, kind of doctor (picked from a list), office, phone, address and the portal link. You enter them once.');
    case 'note': return toast('In the app, you type a note once, like "Bring my med list."');
    case 'expense': { const ev = st.events.find((x) => x.id === d.id); ev.exp.push({ cat: 'Copay', amt: 25 }); toast('Added a $25 copay. In the app you pick the kind and type the amount.'); return render(); }
    case 'addType': addTap(); a.type = d.t; a.step = 1; return render();
    case 'ownRepeat': addTap(); a.repeat = d.r; a.title = document.getElementById('ownTitle')?.value || a.title; return render();
    case 'ownNext': a.title = document.getElementById('ownTitle')?.value || 'My item'; a.who = a.title; a.reason = a.repeat || 'One time'; addTap(); a.step = 3; return render();
    case 'addWho': addTap(); a.who = d.w; a.step = 2; return render();
    case 'same': { addTap(); const l = CONTACTS[a.who].last; a.reason = l.reason; a.time = l.time; a.step = 3; a.same = true; return render(); }
    case 'addReason': addTap(); a.reason = d.r; a.step = 3; return render();
    case 'addDay': addTap(); a.day = d.d; if (a.same) return saveAdd(); a.step = 4; return render();
    case 'addTime': addTap(); a.time = d.t; return saveAdd();
    case 'addBack': a.step = a.type === 'Type my own' && a.step === 3 ? 1 : Math.max(0, a.step - 1); a.same = false; return render();
    case 'addAgain': st.add = { step: 0, taps: 1 }; return render();
    case 'seeIt': st.sel = a.day; st.calMonth = a.day.slice(0, 7); return go('calendar');
    case 'week': st.weekTpl = d.id; return render();
    case 'changeDay': st.changeDay = d.d || null; return render();
    case 'override': st.overrides = { ...(st.overrides || {}), [st.changeDay]: d.id }; st.changeDay = null; return render();
    case 'winterToggle': st.winterFridays = !st.winterFridays; return render();
    case 'blockMove': { const blk = st.blocks[Number(d.i)]; blk.after = Math.max(0, blk.after + Number(d.d)); return render(); }
    case 'paid': { const bill = st.bills.find((x) => x.id === d.id); bill.paid = TODAY; st.undo = { text: `${bill.name} marked paid.`, fn: () => { bill.paid = null; } }; clearTimeout(st.undoT); st.undoT = setTimeout(() => { st.undo = null; render(); }, 6000); return render(); }
    case 'undo': st.undo?.fn(); st.undo = null; return render();
    case 'pad': { const k = d.k; if (k === '⌫') st.pad = st.pad.slice(0, -1); else if (st.pad.length < 8 && !(k === '.' && st.pad.includes('.'))) st.pad += k; return render(); }
    case 'record': { const amt = Number(st.pad || st.pay.usual); st.tithe.entries.push([TODAY, amt]); toast(`Recorded ${usd(amt * 0.1)} first tithe and ${usd(amt * 0.1)} second tithe.`); st.pad = ''; return go('tithes'); }
    case 'tag': st.tag = d.t; return render();
    case 'htab': st.htab = d.t; return render();
    case 'labMode': st.labMode = d.m; return render();
    case 'labPick': st[d.k] = Number(d.i); return render();
    case 'labTest': { const t = d.t; st.labTests = st.labTests.includes(t) ? st.labTests : [st.labTests[1], t]; return render(); }
    case 'vFilter': st.vFilter = d.f; return render();
    case 'print': return toast(`In the app, this prints ${d.what} on one page, or saves it as a PDF.`);
    case 'addProc': st.procs.push({ what: 'Cataract surgery, right eye', who: 'Eye surgeon', year: '2012' }); toast('Added an example. In the app you pick or type it once, with the year.'); return render();
    case 'saveReading': { const v = Number(st.pad); st.readings.push({ date: TODAY, time: '08:00', v, tag: st.tag }); st.pad = ''; st.htab = 'sugar'; toast(v > 250 ? `${v} is above the alert your doctor set. Follow the plan your doctor gave you.` : `Saved ${v} mg/dL.`); return go('health'); }
    case 'filled': { const m = st.meds[Number(d.i)]; m.last = TODAY; toast(`${m.name.split(' ')[0]} filled today. Runs out about ${shortDate(runsOut(m))}.`); return render(); }
    case 'madeToday': st.deliveries.unshift({ date: TODAY, d: 'Banana bread', to: 'Joan next door' }); toast('Logged banana bread for Joan today.'); return render();
  }
});

function undoBar(text, fn) {
  st.undo = { text, fn }; clearTimeout(st.undoT); st.undoT = setTimeout(() => { st.undo = null; render(); }, 6000);
}

function saveContact() {
  const v = (id) => document.getElementById(id)?.value || '';
  const k = st.ckind || 'doctor';
  const { contact, problems } = tidy({ ...emptyContact(k), name: v('cname'), specialty: v('cspec'), office: v('coffice'), phone: v('cphone'), canText: !!document.getElementById('ctext')?.checked, email: v('cemail'), address: { street: v('caddr'), city: '', state: '', zip: '' }, portals: v('curl') ? [{ label: 'Patient portal', url: v('curl') }] : [] });
  if (problems.length) { st.cmsg = problems[0]; return render(); }
  const kindMap = { doctor: 'Doctor', pharmacy: 'Errand', person: 'Family', vendor: 'Home upkeep' };
  CONTACTS[contact.name] = { kind: kindMap[k], sub: k === 'doctor' ? contact.specialty : kindLabel(k), office: contact.office, phone: contact.phone, canText: contact.canText, email: contact.email, address: addressText(contact.address), portal: contact.portals[0] ? { ...contact.portals[0], for: 'Schedule, messages and results' } : null, uses: 0, last: { reason: k === 'doctor' ? 'Checkup' : 'Visit', time: '10:00', len: 30 } };
  toast(`${contact.name} is in your contacts.`);
  st.cmsg = '';
  if (st.cfrom === 'add' && st.add) { st.add.who = contact.name; st.add.step = 2; addTap(); return go('add'); }
  st.who = contact.name; return go('contact');
}

function saveAdd() {
  const a = st.add;
  if (a.type === 'Type my own') {
    const rule = { 'Every week': { freq: 'weekly' }, 'Every 2 weeks': { freq: 'weekly', interval: 2 }, 'Every month': { freq: 'monthly' } }[a.repeat] || { freq: 'once' };
    st.own.push({ id: 'o' + Date.now(), title: a.title, rule: { ...rule, anchor: a.day }, time: a.time || '09:00' });
    a.summary = `${a.title} · ${describe(rule)}`;
  } else if (a.type === 'Dessert delivered') {
    st.deliveries.unshift({ date: a.day, d: a.reason, to: a.who });
    a.summary = `${a.reason} for ${a.who}`;
  } else {
    st.events.push({ id: 'n' + Date.now(), date: a.day, time: a.time, who: a.who, reason: a.reason, exp: [] });
    a.summary = `${a.who} · ${a.reason}`;
  }
  a.when = `${longDate(a.day)}${a.time ? ' at ' + t12(a.time) : ''}`;
  a.step = 5; render();
}

render();
