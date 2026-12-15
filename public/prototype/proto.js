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
// usd and usd2 come from the app's money core: usd2 always shows cents.
const usd0 = (v) => usd2(v).replace('.00', '');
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
  'Jiffy Lube': { kind: 'Home upkeep', sub: 'Oil and tires', phone: '(423) 555-0128', address: '9415 Lee Hwy, Ooltewah, TN 37363', uses: 2, last: { reason: 'Oil change', time: '09:00', len: 45 } },
  'Cool Air': { kind: 'Home upkeep', sub: 'Heating and air', phone: '(423) 555-0163', uses: 2, last: { reason: 'Tune-up', time: '13:00', len: 60 } },
  Pharmacy: { kind: 'Errand', sub: 'Pickup', phone: '(423) 555-0174', uses: 7, last: { reason: 'Pickup', time: '11:00', len: 15 } },
  'Post office': { kind: 'Errand', sub: 'Mail', uses: 2, last: { reason: 'Mail', time: '10:00', len: 15 } },
  'Cousin Beth': { kind: 'Family', sub: 'Cousin', relation: 'Cousin', phone: '(423) 555-0100', canText: true, uses: 5, last: { reason: 'Visit', time: '18:00', len: 120 } },
  'Joan next door': { kind: 'Family', sub: 'Neighbor', relation: 'Neighbor', phone: '(423) 555-0131', canText: true, uses: 8, last: { reason: 'Visit', time: '15:00', len: 60 } },
  // Someone who passed away (Birthdays and milestones M1, Jen, Dec 3): In loving memory, below the living.
  'Uncle Walt': { kind: 'Family', sub: '', relation: 'Uncle', uses: 0 },
  // Her two families (F1, Jen, Dec 2): each person's relationship is to her; kids from a birthday or the Kid or adult choice.
  Jen: { kind: 'Family', sub: '', relation: 'Daughter', kidAdult: 'adult', phone: '(423) 555-0110', canText: true, uses: 0 },
  Mike: { kind: 'Family', sub: '', relation: 'Son-in-law', kidAdult: 'adult', uses: 0 },
  Emma: { kind: 'Family', sub: '', relation: 'Granddaughter', uses: 0 },
  Noah: { kind: 'Family', sub: '', relation: 'Grandson', kidAdult: 'kid', uses: 0 },
  Ashley: { kind: 'Family', sub: '', relation: 'Daughter', kidAdult: 'adult', phone: '(423) 555-0122', canText: true, uses: 0 },
  David: { kind: 'Family', sub: '', relation: 'Son-in-law', kidAdult: 'adult', uses: 0 },
  Caleb: { kind: 'Family', sub: '', relation: 'Grandson', uses: 0 },
  Lily: { kind: 'Family', sub: '', relation: 'Granddaughter', kidAdult: 'kid', uses: 0 },
  Grace: { kind: 'Family', sub: '', relation: 'Granddaughter', uses: 0 },
};
// Reasons she does at home, so they're Reminders, not appointments (Jen, Nov 29).
const AT_HOME = ['Call'];
// Reasons that ask "Where?" (Jen, Nov 29): at her house (a Reminder), at their place, or
// somewhere else she types (Directions go there).
const ASK_WHERE = ['Visit', 'Dinner'];
// WHERE (the three answers) comes from the app's core/events.js.
const pWhereText = (e) => (e.where === 'home' ? 'At my house' : e.where === 'theirs' ? `At ${e.who.split(' ')[0]}'s` : e.where === 'other' && e.place ? `At ${e.place}` : '');
const TYPES = [
  { name: 'Doctor', ic: 'heart', tint: 't-teal', reasons: ['Checkup', 'Follow-up', 'Lab work', 'Eye exam', 'Shots'] },
  { name: 'Home upkeep', ic: 'home', tint: 't-yellow', reasons: ['Quarterly spray', 'Tune-up', 'Repair', 'Estimate'] },
  { name: 'Errand', ic: 'cart', tint: 't-green', reasons: ['Pickup', 'Mail', 'Drop off'] },
  { name: 'Family', ic: 'gift', tint: 't-purple', reasons: ['Visit', 'Call', 'Dinner'] },
  { name: 'Dessert delivered', ic: 'cake', tint: 't-purple', reasons: null },
  { name: 'Birthday', ic: 'gift', tint: 't-yellow', reasons: null, act: 'addBirthday' },
  { name: 'Reminder', ic: 'bell', tint: 't-green', reasons: null }, // things at home she types once: Trash day, Call Beth
  { name: 'Something I bought', ic: 'box', tint: 't-teal', reasons: null, act: 'cNew' }, // My Collection (session 4)
  { name: 'Car service', ic: 'car', tint: 't-green', reasons: null, act: 'carAddService' }, // Car (session C1)
  { name: 'Big purchase', ic: 'washer', tint: 't-yellow', reasons: null, act: 'buyAdd' }, // Big purchases (session C2)
];
// Bible study: the books, chapters and next-chapter rule are the app's own (js/core/bible.js, built in).
const range1 = (n) => Array.from({ length: n }, (_, i) => i + 1);
// Groceries: a sample week of deals from each store's weekly ad, as the Worker saves them.
// There are no regular prices: an item with no deal goes to her usual store.
const SD = (name, price, tag, saves, unit = '', wording = '') => ({ name, price, tag, saves, unit, wording });
const SAMPLE_DEALS = {
  foodcity: [SD('Boneless chicken thighs', 1.99, 'Sale', 1.0, '/lb'), SD('Large eggs, dozen', 2.99, 'Sale', 0.8)],
  publix: [SD('Chicken thighs', 2.29, 'Sale', 0.7, '/lb'), SD("Kellogg's Frosted Flakes", 4.99, 'BOGO', 4.99, '', "Kellogg's cereal, select varieties, buy 1 get 1 free"), SD('Pasta sauce', 3.49, 'BOGO', 3.49)],
  walmart: [SD('Cereal', 3.48, 'Rollback', 0.5)],
  aldi: [SD('Bananas', 0.44, 'Sale', 0.1, '/lb'), SD('Pasta sauce', 1.89, 'Sale', 0.4)],
};
const gRec = (name, x = {}) => ({ id: 'g-' + name.toLowerCase().replace(/\W+/g, '-'), data: { name, qty: '', note: '', status: 'need', gotAt: 0, gotDay: '', timesBought: 0, lastBought: '', fromRecipeId: null, ...x } });
const rRec = (id, r) => ({ id, data: cleanRecipe(r).recipe });
const SAMPLE_RECIPES = [
  rRec('r1', { title: "Grandma's pound cake", photoOnly: true, tags: 'cake, dessert', source: { kind: 'photo' } }),
  rRec('r2', { title: 'Lemon bars', tags: 'dessert', source: { kind: 'link', url: 'https://recipes.example.com/lemon-bars' }, servings: '24', time: '1 hr 5 min', ingredients: '1 cup butter, softened\n2 cups flour\n½ cup powdered sugar\n4 eggs\n1 ½ cups sugar\n4 lemons', steps: 'Heat the oven to 350°.\nMix the butter, flour and powdered sugar. Press into a 9×13 pan and bake 20 minutes.\nBeat the eggs, sugar and lemon juice. Pour over the crust and bake 25 minutes more.\nCool, then dust with powdered sugar.' }),
  rRec('r3', { title: 'Banana bread', tags: 'bread, dessert, bananas', ingredients: '3 ripe bananas\n⅓ cup butter, melted\n¾ cup sugar\n1 egg\n1 tsp vanilla\n1 tsp baking soda\nPinch of salt\n1 ½ cups flour', steps: 'Heat the oven to 350°.\nMash the bananas and stir in the butter.\nMix in the sugar, egg, vanilla, baking soda and salt, then the flour.\nBake in a loaf pan for about an hour.', servings: '1 loaf', notes: 'Use less sugar.' }),
  rRec('r4', { title: 'Chicken and rice', tags: 'supper, chicken', source: { kind: 'link', url: 'https://recipes.example.com/chicken-rice' }, ingredients: '2 lb chicken thighs\n1 cup rice\n1 can cream of chicken soup\n1 onion, chopped\nSalt and pepper to taste', steps: 'Heat the oven to 350°.\nSpread the rice in a baking dish, then the soup mixed with 2 cups of water.\nLay the chicken on top, season, and bake covered for an hour.', servings: '4' }),
  rRec('r5', { title: 'Peach cobbler', tags: 'dessert, peaches', source: { kind: 'photo' }, ingredients: '4 cups sliced peaches\n1 cup sugar\n1 cup flour\n1 cup milk\n½ cup butter', steps: 'Melt the butter in a baking dish in the oven.\nMix the flour, sugar and milk and pour over the butter.\nSpoon the peaches on top and bake at 350° for 45 minutes.' }),
];
// A sample recipe page and a sample recipe card, for From a link and From a photo.
const SAMPLE_PAGE = { title: 'Lemon Bars', ingredients: ['1 cup butter, softened', '2 cups flour', '½ cup powdered sugar', '4 eggs', '1 ½ cups sugar', '4 lemons'], steps: ['Heat the oven to 350°.', 'Press the crust into a 9×13 pan and bake 20 minutes.', 'Pour the lemon filling over the crust and bake 25 minutes more.'], servings: '24', time: '1 hr 5 min' };
const SAMPLE_CARD = "Aunt Ruth's Sweet Potato Pie\nIngredients\n2 cups mashed sweet potatoes\n1 cup sugar\n2 eggs\n½ cup milk\n1 tsp cinnamon\n1 pie crust\nDirections\n1. Mix everything but the crust until\nsmooth.\n2. Pour into the crust and bake at 350 for 1 hour.";
const FEAST_CATS = ['Lodging', 'Food', 'Travel', 'Entertainment', 'Gifts', 'Other'];
const DESSERTS = ['Pecan pie', 'Banana bread', 'Lemon bars', 'Peach cobbler', 'Coconut cake', 'Pound cake', 'Sweet potato pie'];

const st = {
  // The install (Fix 16, 18): a new version waiting on Today, and Add to home screen.
  updateReady: true, onHome: false, installLater: false,
  screen: 'lock', locked: true,
  lockAfter: LOCK_DEFAULT, // Settings → Lock Lifehack after (Jen, Dec 2)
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
  // Each birthday can be tied to a contact (Who is this?, session 5); Gifts on its page come through it.
  birthdays: [{ name: 'Cousin Beth', date: '1988-12-09', contactId: 'c:Cousin Beth' }, { name: 'Joan next door', date: '1949-12-02', contactId: 'c:Joan next door' }, { name: 'Aunt Ruth', date: '1950-01-14', contactId: null }, { name: 'Friend Carol', date: '1961-02-21', contactId: null },
    { name: 'Emma', date: '2016-03-14', contactId: 'c:Emma' }, { name: 'Caleb', date: '2008-11-02', contactId: 'c:Caleb' },
    // The day he passed away comes every year to remember him, and his birthday says "would have been" (Jen, Dec 3).
    { name: 'Uncle Walt', date: '1944-12-20', contactId: 'c:Uncle Walt', died: '2023-12-12', rememberRemind: { week: false, day: false, morning: true } }],
  // Anniversaries (Birthdays and milestones M2, Jen, Dec 3): Jen and Mike's 25th this month is a big one; her own baptism.
  anniversaries: [{ what: 'Wedding', date: '2001-12-15', people: ['c:Jen', 'c:Mike'], remind: { month: true, week: true, day: true, morning: true } },
    { what: 'Baptism', date: '1985-04-06', people: ['me'], remind: { month: true, week: false, day: false, morning: true } }],
  // Families (F1): one level, a person in one family at most.
  families: [{ id: 'fam-jen', data: { name: 'Jen’s family', members: ['c:Jen', 'c:Mike', 'c:Emma', 'c:Noah'], note: '' } }, { id: 'fam-ashley', data: { name: 'Ashley’s family', members: ['c:Ashley', 'c:David', 'c:Caleb', 'c:Lily', 'c:Grace'], note: 'Grace is the baby.' } }],
  deliveries: [
    { date: '2026-11-24', d: 'Pecan pie', to: 'Joan next door' }, { date: '2026-11-15', d: 'Banana bread', to: 'Joan next door' },
    { date: '2026-11-03', d: 'Lemon bars', to: 'Joan next door' }, { date: '2026-10-06', d: 'Pound cake', to: 'Joan next door' },
    { date: '2026-07-28', d: 'Peach cobbler', to: 'Joan next door' },
  ],
  bills: [
    { id: 'b1', name: 'Internet', due: '2026-12-03', amt: 70, paid: null, acct: 'a', every: 'Every month', stmt: 'Comcast' },
    { id: 'b2', name: 'Electric', due: '2026-12-07', amt: 118, varies: true, paid: null, acct: 'a', every: 'Every month', stmt: 'EPB' },
    { id: 'b3', name: 'Phone', due: '2026-12-09', amt: 60, paid: null, acct: 'b', every: 'Every month' },
    // Not marked by her: Lifehack logged it from Discover's own "Payment, thank you" row (Jen, Dec 1).
    { id: 'b4', name: 'Discover card', due: '2026-12-02', amt: 35, card: true, paid: '2026-12-02', paidAmt: 35, auto: true, next: '2027-01-02', acct: 'b', last4: '4417', limit: 3000, cashBack: 1, closeDay: 7 },
    // Paid online yesterday; her bank took $41.12 under a name Lifehack doesn't know, so Money shows Find it (Jen, Dec 1).
    { id: 'b5', name: 'Water', due: '2026-12-03', amt: 40, paid: '2026-12-03', next: '2027-03-03', acct: 'b', every: 'Every 3 months' },
    { id: 'b6', name: 'Visa card', due: '2026-12-21', amt: 40, card: true, paid: null, acct: 'b', last4: '7721', limit: 2500 },
    // Typed in, not linked to her bank yet: Balances offers "Link to app record" on the Kohl's card ending 2210.
    // Car insurance (session C1): ticked on My Corolla's page.
    { id: 'b8', name: 'Car insurance', due: '2027-02-14', amt: 412, paid: null, acct: 'b', every: 'Every 6 months', stmt: 'GEICO' },
    // Phase 15: Discover gives 1% cash back and its statement closes on the 7th; Kohl's gives 15% off at Kohl's.
    { id: 'b7', name: "Kohl's card", due: '2026-12-18', amt: 25, card: true, paid: null, acct: 'b', last4: '2210', limit: 800, storeName: 'Kohl’s', storePct: 15 },
  ],
  pay: { usual: 1200, next: '2026-12-11', every: 14, last: '2026-11-27' },
  // Where the paycheck goes (Phase 4): a flat amount Wednesday, what's left Thursday. Payday stays Friday.
  // Matched to her bank accounts, so each shows the bank's own name (Jen, Nov 29).
  deposits: [{ id: 'a', name: 'Chime', acct: 'ch', before: 2, fixed: 400 }, { id: 'b', name: 'Wells Fargo checking', acct: 'wf', before: 1, fixed: null }],
  got: {}, depNot: {}, depLater: {}, notMove: [], atmDone: [], atm: null, payEdit: null, pcFrom: null, paidOpen: {}, depPreview: false, bpay: null, bdraft: null, kdraft: null,
  // Bank balances (Phase 9): connected, which of her accounts each one is, and the one still to ask about.
  // Each: { to: a paycheck account's name | 'tithe' | 'bank' | a card's name | 'card', group (a label it folds under), limit (a card's, typed) }
  // (Jen, Nov 29: she has 8 bank accounts, several at $0; two get her paycheck, one is her second tithe account.)
  bankOn: true, bankLink: {
    wf: { to: 'Wells Fargo checking' }, ch: { to: 'Chime' }, tr: { to: 'tithe' }, al: { to: 'bank', group: 'Savings' }, rs: { to: 'bank', group: 'Savings' },
    ws: { to: 'bank', group: 'Not in use' }, ft: { to: 'bank', group: 'Not in use' }, fd: { to: 'bank', group: 'Retirement' },
    // Her cards matched by their last 4 numbers (session 3a); their limits are on the cards now. Capital One isn't one of her cards yet.
    dc: { to: 'Discover card', auto: true }, co: { to: 'card', limit: 1000 }, ci: { to: 'Visa card', auto: true }, ax: { to: 'card' }, ko: { to: "Kohl's card", auto: true }, tg: { to: 'card' },
  }, bankHidden: {}, bankToken: '', bankFolds: {}, bankAsk: null, bankGroupFor: null, bankGroupText: '', bankLimitText: null,
  // Second tithe moved to its account: by her tap, or when her bank shows it come in (Jen, Nov 29).
  // Session 3b: where it came from, when her bank shows the same amount leave a paycheck account.
  titheMoves: { '2026-11-13': { amount: 120, on: '2026-11-14', auto: true, from: 'wf' } },
  // Tithes (Phase 5): what she had when she started, her recorded paychecks, the plan and expenses.
  titheSetup: { since: '2026-10-10', secondNow: 310, firstPaid: 0, counted: [] },
  paychecks: [{ payday: '2026-10-16', total: 1200 }, { payday: '2026-10-30', total: 1200 }, { payday: '2026-11-13', total: 1200 }, { payday: '2026-11-27', total: 1200 }],
  plans: { 2027: { year: 2027, amounts: { passover: 40, ub1: 60, pentecost: 60, trumpets: 40, atonement: 20 }, feast: { mode: 'dollars', total: 0, cats: [['lodging', 'Lodging', 1400], ['food', 'Food', 900], ['travel', 'Travel', 400], ['fun', 'Entertainment', 250], ['gifts', 'Gifts', 150], ['other', 'Other', 100]].map(([id, name, amount]) => ({ id, name, amount, percent: 0 })) } } },
  // First tithe she paid, recorded by hand (Jen, Nov 29).
  titheFirst: [{ date: '2026-11-15', amount: 160, note: 'Mailed to the church' }], tfirst: null,
  texpList: [{ id: 'tx1', date: '2026-11-20', holyDayId: '2027-tabernacles', catId: 'lodging', amount: 400, over: 0, note: 'Deposit', stay: 'fs2', paid: 'acct', acct: 'tr' }], texp: null, tamt: null, tcat: null, feastDemo: false, yearNotice: false,
  // Cash envelopes (Jen, Nov 29): cash she keeps for different things. One for second tithe counts in it.
  cash: [{ id: 'c1', name: 'Feast cash', amount: 200, tithe: true }, { id: 'c2', name: 'Emergency fund', amount: 500, tithe: false }, { id: 'c3', name: 'Gifts', amount: 60, tithe: false }],
  // Envelope history (Nov 29): every put-in and take-out, with the date and her note.
  cashMoves: [
    { id: 'start-c1', data: { env: 'c1', date: '2026-11-01', at: 0, amount: 150, note: 'Starting amount', start: true } },
    { id: 'm1', data: { env: 'c1', date: '2026-11-27', at: 1, amount: 50, note: 'From payday' } },
    { id: 'start-c2', data: { env: 'c2', date: '2026-11-01', at: 0, amount: 500, note: 'Starting amount', start: true } },
    { id: 'start-c3', data: { env: 'c3', date: '2026-11-01', at: 0, amount: 100, note: 'Starting amount', start: true } },
    { id: 'm2', data: { env: 'c3', date: '2026-11-22', at: 1, amount: -15, note: 'Birthday card' } },
    { id: 'm3', data: { env: 'c3', date: '2026-12-01', at: 1, amount: -25, note: 'Book for Kid A' } },
  ],
  envId: null, envMv: null, envLineId: null,
  // Checks and charges not taken out yet (Nov 29), on Wells Fargo checking.
  checks: [
    { id: 'k1', data: { acct: 'wf', amount: 120, to: 'Church', checkNo: '1042', written: '2026-11-30', note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [] } },
    { id: 'k2', data: { acct: 'wf', amount: 30, to: 'Joan next door', checkNo: '1043', written: '2026-12-02', note: 'Half the yard man', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [] } },
    { id: 'k3', data: { acct: 'wf', amount: 45, to: 'Bug Busters', checkNo: '1041', written: '2026-11-25', note: 'Quarterly spray', status: 'cleared', clearedOn: '2026-12-02', auto: true, tx: { key: 'wf|6', day: '2026-12-02', pending: false }, notTx: [] } },
  ],
  ckDraft: null, ckId: null,
  envDraft: null, cashBack: 'money', tstart: null,
  // Tithes calculator: the tithe due she typed, and First tithe sent for this payday.
  tcDue: null, tcFirst: null,
  readings: [],
  pto: {
    setup: { method: 'paycheck', hoursEach: 308, monthDay: 1, startHours: 4800, startDate: '2026-12-03', fullDayHours: 800, yearEnd: 'reset', carryMax: null,
      // Each rate with the day it starts (Jen, Nov 29): a raise at her work anniversary in March.
      rates: [{ from: '2026-12-03', method: 'paycheck', monthDay: 1, hoursEach: 308 }, { from: '2027-03-01', method: 'paycheck', monthDay: 1, hoursEach: 338 }] },
    used: [
      { id: 'p0', date: '2026-11-13', hours: 800, full: true, groupId: 'g0', note: '' },
      { id: 'p1', date: '2026-12-04', hours: 200, full: false, groupId: 'g1', note: '' },
      { id: 'p2', date: '2026-12-23', hours: 800, full: true, groupId: 'g2', note: '' },
    ],
    holidays: [{ date: '2026-12-24', name: 'Christmas Eve' }, { date: '2026-12-25', name: 'Christmas Day' }, { date: '2027-01-01', name: "New Year's Day" }, { date: '2027-05-31', name: 'Memorial Day' }],
  },
  ptoAdd: null, ptoDetail: null,
  meds: [
    { name: 'Vitamin D 2000 IU', how: '1 a day', last: '2026-10-16', qty: 60, perDay: 1 },
    { name: 'Allergy tablet 10 mg', generic: 'Claritin', how: '1 at bedtime', last: '2026-11-04', qty: 34, perDay: 1, for: 'Allergies', from: 'Dr. Patel', pharmacy: 'Pharmacy' },
    { name: 'Fish oil 1000 mg', how: '2 a day', last: '2026-11-07', qty: 140, perDay: 2 },
  ],
  procs: [{ what: 'Colonoscopy', who: 'GI doctor', where: 'Memorial Endoscopy Center', when: '2022-03' }, { what: 'Gallbladder removal', who: 'General surgeon', where: 'Erlanger Hospital', when: '2019' }, { what: 'Knee scope, left', who: 'Orthopedic surgeon', where: '', when: '2015' }],
  winterFridays: false, winterAsked: false, weekTpl: 'D', pWeeks: {}, wkAt: null,
  // Bible study (B1): her Phase 6 marks (shown as Earlier study), and a few things she recorded.
  bibleMarks: Object.fromEntries([['Genesis', 50, '2026-10-02'], ['Ruth', 4, '2026-10-20'], ['Jonah', 4, '2026-10-24'], ['Mark', 16, '2026-11-08'], ['James', 5, '2026-11-12'], ['John', 10, '2026-11-20'], ['Proverbs', 5, '2026-12-01']].map(([b, n, date]) => [b, { book: b, chapters: range1(n), last: { ch: n, date, at: Date.parse(date) } }])),
  study: [
    { id: 'st1', data: { kind: 'sermon', status: 'done', title: 'Songs of Ascent', speaker: { id: 'cogwa-21795', title: 'Mr.', first: 'Chad', last: 'Messerly' }, cong: { id: 'c-akron-canton-oh', city: 'Akron-Canton', state: 'OH', country: 'US' }, given: '2026-03-12', done: '2026-11-28', passages: [{ book: 'Psalms', chapters: range1(23) }], note: 'Psalms 1 to 23 as songs for the journey.', at: 1 } },
    { id: 'st2', data: { kind: 'fi', status: 'done', course: 'Fundamentals of Belief', session: 3, sessions: 8, speaker: { id: 'cogwa-21694', title: 'Mr.', first: 'Eric', last: 'Evans' }, cong: null, given: '2025-09-04', done: '2026-12-02', passages: [{ book: 'Hebrews', chapters: [11] }], note: '', at: 2 } },
    // B3: two Exodus classes picked from FI's list. Class 5 was picked when the list said 9:19–12:5; it now says 12:6, so its row on the course page offers Use these verses or Keep mine.
    { id: 'st5', data: { kind: 'fi', status: 'done', course: 'Exodus', session: 4, sessions: 19, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-11-24', passages: [{ book: 'Exodus', chapters: [7, 8], parts: [{ ch: 9, from: 1, to: 18 }] }], note: '', fi: { course: 'exodus', n: 4, v: 'Exodus 7:1–9:18' }, at: 3 } },
    { id: 'st6', data: { kind: 'fi', status: 'done', course: 'Exodus', session: 5, sessions: 19, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-11-26', passages: [{ book: 'Exodus', chapters: [10, 11], parts: [{ ch: 9, from: 19, to: 35 }, { ch: 12, from: 1, to: 5 }] }], note: '', fi: { course: 'exodus', n: 5, v: 'Exodus 9:19–12:5' }, at: 4 } },
    // L3: Exodus class 4, watched again on 12/03/2026 (Watch it again), so This class has every date; Next chapter stays where it was.
    { id: 'st12', data: { kind: 'fi', status: 'done', course: 'Exodus', session: 4, sessions: 19, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-12-03', passages: [{ book: 'Exodus', chapters: [7, 8], parts: [{ ch: 9, from: 1, to: 18 }] }], note: '', fi: { course: 'exodus', n: 4, v: 'Exodus 7:1–9:18' }, again: 'st5', at: 6 } },
    // L1: Exodus class 6, started: she stopped at 15 minutes, then at 27 of 47, so it's Keep watching on Bible study.
    { id: 'st11', data: { kind: 'fi', status: 'started', course: 'Exodus', session: 6, sessions: 19, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: null, passages: [{ book: 'Exodus', chapters: [13], parts: [{ ch: 12, from: 7, to: 51 }] }], note: '', fi: { course: 'exodus', n: 6, v: 'Exodus 12:7–13:22' }, len: 47, sittings: [{ id: 'w1', day: '2026-11-30', to: 15 }, { id: 'w2', day: '2026-12-02', to: 27 }], at: 5 } },
    // Q1: an Esther class picked from FI's list, with knowledge-check questions.
    { id: 'st7', data: { kind: 'fi', status: 'done', course: 'Esther', session: 1, sessions: 4, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-12-03', passages: [{ book: 'Esther', chapters: [1, 2] }], note: '', fi: { course: 'esther', n: 1, v: 'Esther 1–2' }, at: 5 } },
    // Q2: the rest of Esther, watched the same day, so Esther's course quiz is open (Jen's transcripts, Dec 12).
    { id: 'st8', data: { kind: 'fi', status: 'done', course: 'Esther', session: 2, sessions: 4, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-12-03', passages: [{ book: 'Esther', chapters: [3, 4, 5] }], note: '', fi: { course: 'esther', n: 2, v: 'Esther 3–5' }, at: 6 } },
    { id: 'st9', data: { kind: 'fi', status: 'done', course: 'Esther', session: 3, sessions: 4, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-12-03', passages: [{ book: 'Esther', chapters: [6, 7, 8] }], note: '', fi: { course: 'esther', n: 3, v: 'Esther 6–8' }, at: 7 } },
    { id: 'st10', data: { kind: 'fi', status: 'done', course: 'Esther', session: 4, sessions: 4, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-12-03', passages: [{ book: 'Esther', chapters: [9, 10] }], note: '', fi: { course: 'esther', n: 4, v: 'Esther 9–10' }, at: 8 } },
    // B2: her plan, in her order. Ruth's chapters are in her Earlier study, so I watched it takes them in.
    { id: 'st3', data: { kind: 'sermon', status: 'planned', order: 1, title: 'The Book of Ruth', speaker: { id: 's-tom-baker', title: 'Mr.', first: 'Tom', last: 'Baker' }, cong: { id: 'c-akron-canton-oh', city: 'Akron-Canton', state: 'OH', country: 'US' }, given: '2024-05-18', done: null, passages: [{ book: 'Ruth', chapters: range1(4) }], note: '', at: 3 } },
    { id: 'st4', data: { kind: 'fi', status: 'planned', order: 2, course: 'Fundamentals of Belief', session: 4, sessions: 8, speaker: { id: 'cogwa-21694', title: 'Mr.', first: 'Eric', last: 'Evans' }, cong: null, given: '2025-09-11', done: null, passages: [{ book: 'Hebrews', chapters: [12] }], note: '', at: 4 } },
  ],
  // Q1 and Q2: her quizzes. Esther's four classes are watched and have questions, so their knowledge checks and the course quiz are Ready for you.
  // L2: review time on Exodus class 4 (twice: 30 min, then 1 hr 10 min).
  reviews: [
    { id: 'rv1', data: { entry: 'st5', title: 'Exodus, session 4 of 19', day: '2026-11-26', mins: 30, did: ['notes', 'bible'], other: '', note: '', at: 1 } },
    { id: 'rv2', data: { entry: 'st5', title: 'Exodus, session 4 of 19', day: '2026-12-02', mins: 70, did: ['reread'], other: '', note: 'The plagues and Pharaoh’s heart.', at: 2 } },
  ], rv: null, rvp: null,
  quizzes: [], qz: null, qzp: null, qzv: {}, qOffer: null, qzr: null, qpr: null, qpp: null, qze: null,
  mySpeakers: { 's-tom-baker': { title: 'Mr.', first: 'Tom', last: 'Baker', congs: [{ id: 'c-akron-canton-oh', role: 'Elder' }], role: '', mine: true } },
  myCongs: {},
  sv: { testament: 'ot', book: null, ask: null }, sForm: null, sSpk: null, sCong: null, sMsg: '', spv: { tab: 'speakers', q: '' },
  foodTab: 'groc', gText: '', gSearched: false, gFewer: false, rSearch: '', gItemId: null, gStoreId: null, recipeId: null, rPicked: [], rDraft: null,
  gItems: [gRec('Chicken thighs', { qty: '2 lb', timesBought: 4 }), gRec('Bananas', { timesBought: 6 }), gRec('Milk', { qty: '1 gallon', timesBought: 9 }), gRec('Eggs', { qty: '1 dozen', timesBought: 5 }), gRec('Cereal', { note: 'the store brand' }), gRec('Pasta sauce'),
    gRec('Bread', { status: 'past', timesBought: 7, lastBought: '2026-11-27' }), gRec('Coffee', { status: 'past', timesBought: 4, qty: '1 can' }), gRec('Butter', { status: 'past', timesBought: 3 }), gRec('Mustard', { status: 'past', timesBought: 1 })],
  gStores: [{ chain: 'walmart', rule: 'any', usual: true, order: 0 }, { chain: 'publix', rule: 'bogo', usual: false, order: 1 }, { chain: 'foodcity', rule: 'deals', usual: false, order: 2 }, { chain: 'aldi', rule: 'any', usual: false, order: 3 }],
  recipes: SAMPLE_RECIPES, dessertRecipes: { 'Lemon bars': 'r2', 'Banana bread': 'r3', 'Peach cobbler': 'r5', 'Pound cake': 'r1' },
  payoff: { amt: 'owed', card: 0, months: 6 }, bpHow: 'online', bpAcct: '', cardRelink: false,
  devices: [{ id: 'd1', name: 'Samsung SM-S731U', me: true }, { id: 'd2', name: 'Samsung Galaxy Tab', seen: 'Last synced Fri 12/04/2026, 6:12 pm' },
    { id: 'd3', name: "Jen's phone", helper: true, seen: 'Last synced Fri 12/04/2026, 8:03 pm' }],
  sheetLock: false, removing: null,
  name: 'Mom', comingOpen: false, pinMode: false, pin: '',
  blocks: DEFAULT_BLOCKS.map((b) => ({ ...b })),
  // Breaks and lunch move every day (Jen, Nov 29): Monday lunch at 1:00, Tuesday at 12:20.
  dayBreaks: {
    '2026-11-30': [{ kind: 'break1', label: 'Break', after: 100, len: 15 }, { kind: 'lunch', label: 'Lunch', after: 120, len: 30 }, { kind: 'break2', label: 'Break', after: 375, len: 15 }],
    '2026-12-01': [{ kind: 'break1', label: 'Break', after: 60, len: 15 }, { kind: 'lunch', label: 'Lunch', after: 80, len: 30 }, { kind: 'break2', label: 'Break', after: 390, len: 15 }],
  },
  brDay: null, weekOpen: false, hoursDraft: null,
  sel: TODAY, calMonth: '2026-12', calView: 'month', marks: {}, moving: null, offerNext: null, remindersOn: true,
  // A note for the whole day (Jen, Dec 1).
  dayNotes: { '2026-12-05': 'Church potluck: bring the pecan pie.' },
  add: null, pad: '', undo: null, noteFor: null,
};
for (let i = 13; i >= 0; i--) { // sample fasting readings
  const v = Math.round(116 + 11 * Math.sin(i / 2.1) + ((i * 7) % 9) - 4 - (13 - i) * 0.4);
  st.readings.push({ date: addDays(TODAY, -i), time: '07:05', v: i === 0 ? 113 : v, tag: 'Fasting' });
}
// A few after-meal readings, so Recent readings shows more than one on a day.
st.readings.push({ date: addDays(TODAY, -1), time: '13:10', v: 162, tag: 'After a meal' }, { date: addDays(TODAY, -3), time: '18:40', v: 124, tag: 'After a meal' });
st.readings.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

// ---------- helpers ----------
let toastTimer;
// A day for something she did earlier (Jen, Nov 30): today unless she picks an earlier day.
const pDay = (id) => { const v = document.getElementById(id)?.value ?? st[id]; return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && v <= TODAY ? v : TODAY; };
const pDayBox = (id, label, hint = 'for one you did earlier') => `<label class="stack"><span class="label">${label}</span><input class="input" type="date" id="${id}" value="${esc(st[id] || TODAY)}" max="${TODAY}"><span class="muted small">Today unless you change it, ${hint}.</span></label>`;
function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = text;
  document.body.appendChild(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 3800);
}
const backMemoP = [];
function go(screen, patch = {}) { const from = st.screen, y = window.scrollY || 0; Object.assign(st, patch); const moved = screen !== st.screen; st.screen = screen; render(); if (moved) window.scrollTo(0, backSpot(backMemoP, from, screen, y)); }
const sunset = (iso) => sunsetLocal(iso, HOME.lat, HOME.lng, HOME.timeZone);
// This week uses weekTpl, her usual schedule; a week ahead she set has its own (pWeeks, Jen, Dec 1).
const shiftOn = (iso) => shiftFor(iso, { templates: PRESETS, week: { templateId: st.pWeeks?.[weekStart(iso)] || st.weekTpl }, overrides: st.overrides || {}, winterFridays: st.winterFridays });
function greeting() { return 'Good morning!'; }
function runsOut(m) { return addDays(m.last, Math.floor(m.qty / m.perDay)); }

// Birthdays always have the year she was born, so the age is worked out, never typed. The rules
// (Feb 29 on Feb 28, "Would have been 80", the day to remember someone) are the app's core/birthdays.js.
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const bdRecs = () => st.birthdays.map((b, i) => ({ id: String(i), data: b }));
const anRecs = () => st.anniversaries.map((a, i) => ({ id: String(i), data: a }));
// People behind Birthdays and milestones (core/people.js, Jen, Dec 3): no screen of their own. The
// sample's birthdays and anniversaries, tied to contacts, move to people as the app moves hers;
// a new Person contact gets its person the same way.
function tidyPeopleP() {
  st.people ||= [];
  const plan = planPeople({ contacts: cRecsP(), bdays: bdRecs(), annivs: anRecs(), people: st.people, families: st.families || [], tags: st.cTags || [], friends: st.feastFriends || [], trips: st.feastTrips || [] });
  for (const p of plan.people) { const i = st.people.findIndex((x) => x.id === p.id); if (i >= 0) st.people[i] = p; else st.people.push(p); }
  for (const b of plan.bdays) st.birthdays[Number(b.id)] = b.data; // no name of its own: it's its person's (one place, Jen, Dec 4)
  for (const a of plan.annivs) st.anniversaries[Number(a.id)] = a.data;
  // People P2: a family's contacts, a name tag's, a Feast friend's and her Feast people move to their person.
  for (const o of plan.other) putOtherP(o.table, o.id, o.data);
}
// The records a person is linked to beyond birthdays and anniversaries (People P2), each table's list in st.
const OTHER_P = { families: 'families', collection_tags: 'cTags', collection_buckets: 'cBuckets', feast_friends: 'feastFriends', feast_trips: 'feastTrips', feast_shared: 'feastShared', feast_backs: 'feastBacks', feast_gifts: 'feastGifts' };
function putOtherP(table, id, data) { const k = OTHER_P[table]; if (!st[k]) return; const r = st[k].find((x) => x.id === id); if (r) r.data = data; else st[k].push({ id, data }); }
const linkedP = () => ({ families: st.families || [], tags: st.cTags || [], buckets: st.cBuckets || [], friends: st.feastFriends || [], trips: st.feastTrips || [], shared: st.feastShared || [], backs: st.feastBacks || [], fgifts: st.feastGifts || [] });
// Writes, and an undo that puts back what was there.
function applyOtherP(puts = [], removes = []) {
  const before = Object.fromEntries(Object.values(OTHER_P).map((k) => [k, (st[k] || []).map((r) => ({ id: r.id, data: r.data }))]));
  for (const x of puts) putOtherP(x.table, x.id, x.data);
  for (const x of removes) st[OTHER_P[x.table]] = (st[OTHER_P[x.table]] || []).filter((r) => r.id !== x.id);
  return () => Object.assign(st, before);
}
const personP = (id) => (st.people || []).find((p) => p.id === id) || null;
const putPersonP = (id, data) => { const r = { id, data: personStored(data) }; st.people = st.people.some((p) => p.id === id) ? st.people.map((p) => (p.id === id ? r : p)) : [...st.people, r]; };
// A pick on a form, as a person id (a contact with no person yet gets one now).
function personForP(id) {
  if (id === 'me') return id;
  const p = personIdFor(st.people, cRecsP(), id);
  if (p.add) putPersonP(p.id, p.add);
  return p.id;
}
const newPersonIdP = () => 'p' + Date.now() + Math.random().toString(36).slice(2, 6);
// What the shared Birthdays and milestones parts (screens/bdayview.js) draw from.
const mxP = () => ({ today: TODAY, bdays: bdayRecsP(), annivs: anRecs(), nameOf: (id) => personName(st.people, cRecsP(), id), personOf: (cid) => personOfContact(st.people, cid)?.id || '',
  famName: (id) => familyNameOf(st.families, id), openB: (id) => `data-id="${id}"`, openA: (id) => `data-id="${id}"`, canEdit: true });
function itemsOn(iso) {
  const out = [];
  const sh = shiftOn(iso), off = ptoOn(iso), hol = holidayOn(iso);
  if (hol) out.push({ time: '', title: hol.name, sub: 'Company holiday', kind: 'work', iso });
  else if (off.some((u) => u.full)) out.push({ time: '', title: 'Time off', sub: hrs(off.reduce((s, u) => s + u.hours, 0)), kind: 'work', iso });
  else if (sh) out.push({ time: sh.start, title: sh.why === 'winter' ? 'Work (winter Friday)' : 'Work', sub: `until ${t12(sh.end)}${off.length ? ` · ${hrs(off.reduce((s, u) => s + u.hours, 0))} off` : ''}`, kind: 'work', iso });
  for (const e of st.events.filter((e) => e.date === iso && st.marks[e.id] !== 'cancelled')) out.push({ time: e.time, title: e.home ? `${e.reason} ${e.who}` : e.who, sub: [e.home ? 'Reminder' : e.reason, pWhereText(e), e.car ? 'For ' + (st.cars.find((c) => c.id === e.car)?.data.name || 'your car') : ''].filter(Boolean).join(' · '), ev: e, kind: 'event', rem: !!e.home, status: st.marks[e.id] || 'planned' });
  for (const o of st.own) if (occurrences(o.rule, iso, iso).length && !(o.swaps || []).includes(iso) && !(o.skips || []).includes(iso)) out.push({ time: o.time, title: o.title, sub: describe(o.rule), kind: 'own', own: o, iso });
  for (const x of birthdaysOn(bdRecs(), iso)) out.push(x.kind === 'bday' ? { time: '', title: `${x.name}'s birthday`, sub: turnsText(x.turns, x.passed), kind: 'bday', who: x.name, bi: Number(x.id), passed: x.passed }
    : { time: '', title: `Remembering ${x.name}`, sub: yearsText(x.years), kind: 'remember', who: x.name, bi: Number(x.id) });
  for (const x of annivsOn(anRecs(), iso)) { const a = st.anniversaries[Number(x.id)]; out.push({ time: '', title: annivWhoB(mxP(), a), sub: annivLineB(mxP(), a, x).replace(/^\w/, (ch) => ch.toUpperCase()), kind: 'anniv', ai: Number(x.id), passed: annivPassed(a, bdRecs(), iso) }); }
  for (const b of st.bills) if (!b.paid && !owesNothing(b) && b.due === iso) out.push({ time: '', title: `${b.name} due`, sub: usd0(b.amt), kind: 'bill', bill: b });
  for (const d of st.deliveries) if (d.date === iso) out.push({ time: '', title: `Dessert: ${d.d}`, sub: `For ${d.to}`, kind: 'dessert', del: d });
  for (const h of holyOnP(iso)) out.push({ time: '', title: h.title, sub: h.sub, kind: 'holy', hid: h.id, iso });
  { const cx = carCx(carIo); for (const x of carDueOn(cx, iso)) out.push({ time: '', title: `${x.rem.what} due`, sub: carById(cx, x.rem.car)?.data.name || 'Car', kind: 'car', carRow: carEvRowHtml(cx, x) }); }
  for (const html of feastRowsOn(feastIo, iso)) out.push({ time: '', title: 'Feast', sub: '', kind: 'car', carRow: html });
  return out.sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
}

// Holy days from the app's core table (COGWA's published dates; later years estimated).
const HD_SHORT = { passover: 'Passover', ub1: 'Unleavened Bread', pentecost: 'Pentecost', trumpets: 'Trumpets', atonement: 'Atonement', tabernacles: 'Feast of Tabernacles', lgd: 'Last Great Day' };
let HD;
function holyDays() {
  if (HD) return HD;
  HD = holyDaysOf(2027).filter((h) => HD_SHORT[h.key]).map((h) => ({ ...h, name: HD_SHORT[h.key], end: h.key === 'ub1' ? addDays(h.date, 6) : h.end }));
  return HD;
}

// ---------- time off (Fix 25): sample setup, every paycheck ----------
const PTO_PAY = { frequency: 'biweekly', lastPaid: '2026-11-27' };
const ptoWeeks = () => ({ ...Object.fromEntries(Object.entries(st.pWeeks || {}).map(([k, id]) => [k, { templateId: id }])), [weekStart(TODAY)]: { templateId: st.weekTpl } });
const ptoWork = (iso) => isWorkday(iso, { templates: PRESETS, weeks: ptoWeeks(), usualId: st.weekTpl, overrides: st.overrides || {}, holidays: st.pto.holidays.map((h) => h.date) });
const ptoOn = (iso) => st.pto.used.filter((u) => u.date === iso);
const holidayOn = (iso) => st.pto.holidays.find((h) => h.date === iso);
const ptoSummary = () => summary(st.pto.setup, { pay: PTO_PAY, used: st.pto.used, today: TODAY, isWorkday: ptoWork });

// Bills (Fix 8)
// Each account's money comes before payday; its window ends the day before its next money.
const depDay = (payday, d) => addDays(payday, -d.before);
function acctWindow(d, ahead = false) {
  const nextMoney = depDay(st.pay.next, d), lastMoney = depDay(st.pay.last, d);
  if (!ahead) return { from: TODAY, end: addDays(nextMoney, -1), arrive: nextMoney, since: lastMoney };
  const after = depDay(addDays(st.pay.next, st.pay.every), d);
  return { from: nextMoney, end: addDays(after, -1), arrive: after, since: null };
}
// A card her bank says she owes nothing on has no payment due (Jen, Nov 30: no minimum on a $0 balance).
const owesNothing = (b) => { const a = b.card && !b.paid ? cardBank(b) : null; return !!a && a.bal < 0.01; };
function acctView(d, ahead = false) {
  const w = acctWindow(d, ahead), mine = st.bills.filter((b) => b.acct === d.id && !owesNothing(b));
  const rows = [];
  for (const b of mine) {
    if (!ahead && b.paid && b.paid >= w.since) rows.push({ b, state: 'paid', date: b.paid });
    else if (!b.paid && b.due <= w.end && (ahead ? b.due >= w.from : true)) rows.push({ b, state: b.due < TODAY && !ahead ? 'late' : 'due', date: b.due });
  }
  rows.sort((x, y) => (x.state === 'late' ? 0 : 1) - (y.state === 'late' ? 0 : 1) || x.date.localeCompare(y.date));
  const still = rows.filter((r) => r.state !== 'paid').reduce((t, r) => t + r.b.amt, 0), paid = rows.filter((r) => r.state === 'paid').reduce((t, r) => t + r.b.amt, 0);
  return { d, ...w, rows, still, paid, due: still + paid };
}
function billsView() {
  const views = st.deposits.map((d) => acctView(d));
  const lateRows = views.flatMap((v) => v.rows).filter((r) => r.state === 'late').sort((x, y) => x.b.due.localeCompare(y.b.due));
  return { views, total: views.reduce((t, v) => t + v.still, 0), late: lateRows.length, lateRows };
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
    <div class="demo"><strong>Prototype</strong> with sample data. Nothing you tap is saved. <button class="link" style="min-height:0;padding:0 0.3rem" data-act="dayFlip">${TODAY === FRIDAY ? 'See Saturday' : 'Back to Friday'}</button>${/^feast(Money|Log|How|Report|Day|PlanEdit|Svcs|Svc|Journal|JournalEdit|Print)?$/.test(st.screen) ? `<button class="link" style="min-height:0;padding:0 0.3rem" data-act="feastDemo">${st.feastDemo ? 'Back to today' : 'See it at the Feast'}</button>` : ''}</div>
    ${inner}
    ${st.firstRun ? '' : `<nav class="menu" aria-label="Main">${tab('today', 'Today', 'home')}${tab('calendar', 'Calendar', 'calendar')}${tab('add', 'Add')}${tab('health', 'Health', 'heart')}${tab('more', 'More', 'grid')}</nav>`}`;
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
  <button class="link" data-act="pinMode" data-on="1">Use my PIN instead</button>`}
  <button class="link" data-act="lockSheet">Use my recovery sheet</button>
  ${st.firstRun ? '' : '<button class="link" data-act="setupStart">Prototype: see first-time setup</button><button class="link" data-act="seeUpdating">Prototype: see Updating Lifehack…</button>'}</main>`;

// Unlock with the recovery sheet, from the lock screen (as the app).
S.recoverEnter = () => `<main class="screen"><h1>Use your recovery sheet</h1>
  <p>Type the 13 groups of letters and numbers from your sheet. Spaces don't matter.</p>
  <textarea class="input" rows="4" style="min-height:7rem;padding:0.6rem" autocapitalize="characters" spellcheck="false" aria-label="Recovery key"></textarea>
  <button class="btn2" data-act="scanSheet">Scan the QR code on my sheet</button>
  <button class="btn main" data-act="recover">Unlock</button><button class="btn2" data-go="lock">Back</button></main>`;
S.today = () => {
  const sun = sunset(TODAY), bv = billsView();
  // Next up, as the app (Jen, Dec 1): the next item, her own reminders too, with what it's for.
  const nextEv = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].flatMap((i) => itemsOn(addDays(TODAY, i)).filter((x) => ['event', 'own'].includes(x.kind) && x.status !== 'cancelled').map((x) => ({ ...x, date: addDays(TODAY, i) })))[0];
  const nextTitle = nextEv ? (nextEv.kind === 'event' ? [nextEv.title, nextEv.sub.split(' · ')[0]].filter(Boolean).join(' · ') : nextEv.title) : '';
  // A medicine to refill shows on the Health card, which turns orange (as the app).
  const refill = st.meds.map((m) => ({ m, left: daysBetween(TODAY, runsOut(m)) })).sort((x, y) => x.left - y.left).find((x) => x.left <= 7);
  const last = st.readings[st.readings.length - 1];
  return shell('Lifehack', 'home', `<main class="screen">
    ${updateBar()}
    <section class="greet"><div><h2>${greeting()}</h2><div class="muted">${esc(longDate(TODAY))}</div></div>
      <div class="sunchip">${icon('sunset', 28)}<span>Sunset</span><span>${esc(t12(sun))}</span></div></section>
    ${installCard()}
    ${sheetCheckCard()}
    ${askCard()}
    ${carTodayHtml(carCx(carIo))}
    ${buyTodayHtml(buyIo)}
    ${buyOfferHtml(buyIo)}
    ${depositPrompts()}
    ${winterAsk()}
    ${workCard(TODAY)}
    ${comingUp()}
    <div class="grid2">
      <button class="icard" data-go="calendar" data-sel="${nextEv.date}">${icon('calendar', 28)}<div class="title">Next up</div><div>${esc(nextTitle)}</div><div class="muted">${esc(dayName(nextEv.date))} · ${esc(nextEv.time ? t12(nextEv.time) : 'All day')}</div></button>
      <button class="icard ${bv.late ? 'warn' : ''}" data-go="money">${icon('bill', 28)}<div class="title">Bills</div><div><strong class="money">${usd0(bv.total)}</strong> still due</div><div class="muted">before payday ${esc(mdyShort(st.pay.next))}</div>${bv.lateRows.slice(0, 2).map((r) => `<div class="bad">${esc(r.b.name)}, ${usd0(r.b.amt)}, was due ${esc(mdyShort(r.b.due))}</div>`).join('')}${bv.late > 2 ? `<div class="bad">and ${bv.late - 2} more past due</div>` : ''}</button>
      <button class="icard ${refill ? 'warn' : ''}" data-go="health" ${refill ? 'data-tab="meds"' : ''}>${icon('drop', 28)}<div class="title">Health</div><div><strong>${last.v}</strong> mg/dL</div><div class="muted">${last.date === TODAY ? 'Today' : last.date === addDays(TODAY, -1) ? 'Yesterday' : shortDate(last.date)}, ${esc(t12(last.time))}</div>${wtTodayLine(hvIoP)}${refill ? `<div class="${refill.left <= 0 ? 'bad' : ''}">${refill.left <= 0 ? 'Out: ' : 'Refill soon: '}${esc(refill.m.name)}</div>` : ''}</button>
      ${titheCard()}
    </div>
    ${bibleBar()}
  </main>`);
};

// The install (Fix 16, 18). Since Dec 1 (Jen) there's no "New version ready" bar she can leave:
// an update she can't skip. Before the lock screen, "Updating Lifehack…"; while she's using it,
// "Lifehack needs to update" covers every screen with one button. (In the app, an older Lifehack
// never keeps running, because it could drop what a newer one saved.)
function updateBar() { return ''; }
S.updating = () => `<main class="screen center"><p class="big">Lifehack</p><h1>Updating Lifehack…</h1>
  <p>There's a new version. It takes a moment, then you unlock Lifehack as usual.</p>
  ${st.updateStuck ? `<p class="bad">Lifehack can't update right now. Check your Wi-Fi or signal.</p>
  <button class="btn main" data-act="appUpdate">Try again</button>` : ''}</main>`;
const updatePopup = () => `<div class="popwrap" role="dialog" aria-modal="true" aria-labelledby="updTitle"><section class="card stack">
  <h2 id="updTitle" style="margin:0">Lifehack needs to update</h2>
  <p style="margin:0">A new version is ready. Lifehack reopens, and you unlock it again. Everything you saved stays.</p>
  ${st.updateStuck ? '<p class="bad" style="margin:0">Lifehack can\'t update right now. Check your Wi-Fi or signal.</p>' : ''}
  <button class="btn main" data-act="appUpdate">Update now</button></section></div>`;
// Lifehack's home screen icon (Jen's picture, 96 px).
const APP_ICON = 'data:image/png;base64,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';
// Once, until she adds it or taps Not now (shown only when Chrome offers it). Settings keeps it.
// Check your recovery sheet once (Jen, Dec 1): her household was set up before the sheet's
// lock-only copy existed, so Today asks, on her phones only, until any one of them has checked it.
function sheetCheckCard() {
  if (st.sheetLock) return '';
  return `<section class="card note stack"><strong>Check your recovery sheet once</strong>
    <div>If every phone is lost, it's the only way back to your information. Checking it once keeps it working when you remove a phone.</div>
    <button class="btn main" data-act="sheetTestOpen">Check my sheet</button></section>`;
}
function installCard() {
  if (st.onHome || st.installLater) return '';
  return `<section class="card stack installcard"><div class="row" style="align-items:center;flex-wrap:nowrap;gap:0.6rem"><img src="${APP_ICON}" alt="" width="48" height="48" style="flex:none;width:48px;height:48px">
      <div><strong>Put Lifehack on your home screen</strong><div class="muted">It opens with one tap, even with no signal.</div></div></div>
    <div class="row"><button class="btn" data-act="installApp">Add to home screen</button><button class="btn2" data-act="installLater">Not now</button></div></section>`;
}

// "Did this appointment happen?" the morning after (Fix 9), and the offer to book the next one.
function askCard() {
  const past = st.events.filter((e) => e.date < TODAY && e.date >= addDays(TODAY, -14) && (CONTACTS[e.who]?.kind === 'Doctor' || e.car) && !st.marks[e.id]);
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
  return `<section class="card note stack" style="margin-top:0">${icon('sunset', 28)}<div><strong>Your schedule ends at ${esc(t12(PRESETS.find((p) => p.id === st.weekTpl).end))} on Friday, too close to sunset.</strong> Use your earliest schedule (${esc(range12(PRESETS[0].start, PRESETS[0].end))}) on Fridays?</div>
    <div class="row"><button class="btn" data-act="winterAnswer" data-v="yes">Yes</button><button class="btn2" data-act="winterAnswer" data-v="no">Not now</button></div></section>`;
}

// ---------- Bible study ----------
// The pages and taps are the app's own (js/screens/studyview.js, built in); this is where
// the prototype keeps what she saves, in memory.
const studyIo = {
  st, entries: () => st.study, marks: () => st.bibleMarks, mySpeakers: () => st.mySpeakers, myCongs: () => st.myCongs, quizzes: () => st.quizzes, reviews: () => st.reviews,
  async save(table, id, data) {
    id = id || table[0] + Date.now() + Math.random().toString(36).slice(2, 6);
    if (table === 'study') { const e = st.study.find((x) => x.id === id); if (e) e.data = data; else st.study.push({ id, data }); }
    if (table === 'speakers') st.mySpeakers[id] = data;
    if (table === 'congs') st.myCongs[id] = data;
    if (table === 'quiz') { const e = st.quizzes.find((x) => x.id === id); if (e) e.data = data; else st.quizzes.push({ id, data }); }
    if (table === 'studyReview') { const e = st.reviews.find((x) => x.id === id); if (e) e.data = data; else st.reviews.push({ id, data }); }
    return id;
  },
  async remove(table, id) {
    if (table === 'study') st.study = st.study.filter((x) => x.id !== id);
    if (table === 'speakers') delete st.mySpeakers[id];
    if (table === 'congs') delete st.myCongs[id];
    if (table === 'quiz') st.quizzes = st.quizzes.filter((x) => x.id !== id);
    if (table === 'studyReview') st.reviews = st.reviews.filter((x) => x.id !== id);
  },
  async saveMark(book, data) { st.bibleMarks[book] = data; },
  // The prototype has both lists built in; the app fetches them the first time they're needed.
  load: async (name, id) => (name === 'quiz' ? QUIZ_BANKS[id] : name === 'fi' ? { FI_COURSES } : { CONGS, SPEAKERS }),
  go: (screen) => go(screen), render: () => render(), toast: (t) => toast(t), undo: (t, fn) => { undoBar(t, fn); render(); },
  today: () => TODAY, dayLabel: (iso) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : dayName(iso)), canEdit: () => true,
};
const bibleBar = () => bibleBarHtml(studyCx(studyIo));
S.bible = () => shell('Bible study', 'book', bibleHtml(st.sv, studyCx(studyIo)), 'more');
S.bibleBooks = () => shell('Books', 'book', booksHtml({ ...st.sv, book: null }, studyCx(studyIo)), 'bible');
S.bibleBook = () => shell(st.sv.book || 'Books', 'book', booksHtml(st.sv, studyCx(studyIo)), st.sv.bookBack || 'bibleBooks');
S.studyList = () => shell('My study', 'list', studyListHtml({ ...st.sv, kind: null }, studyCx(studyIo)), 'bible');
S.studySermons = () => shell('Sermons', 'mic', studyListHtml({ ...st.sv, kind: 'sermon' }, studyCx(studyIo)), 'bible');
S.studyClasses = () => shell('FI classes', 'cap', studyListHtml({ ...st.sv, kind: 'fi' }, studyCx(studyIo)), 'bible');
S.studyFi = () => shell('FI’s classes', 'cap', fiListHtml(st.fiv || {}, studyCx(studyIo)), { form: 'studyEdit', plan: 'studyPlan' }[st.fiv?.from] || 'studyClasses');
S.studyFiCourse = () => shell('FI course', 'cap', fiCourseHtml(st.fiv || {}, studyCx(studyIo)), st.fiv?.back || 'studyFi');
S.studyPlan = () => shell('My plan', 'list', planHtml(st.sv, studyCx(studyIo)), 'bible');
S.studyBatch = () => shell('Add several', 'list', batchHtml(st.batch, studyCx(studyIo)), st.batch?.back || 'bible');
S.studyHistory = () => shell(studyHistoryTitle(st.hv, studyCx(studyIo)), 'book', studyHistoryHtml(st.hv, studyCx(studyIo)), st.hv?.back || 'bible');
S.bibleProgress = () => shell('Progress', 'check', progressHtml(studyCx(studyIo), studyIo.st.sv || {}), 'bible');
S.studyPrint = () => shell('Print my study', 'print', printChoiceHtml(st.prv ||= {}, studyCx(studyIo)), 'bible');
S.studyBooklet = () => shell('My Bible Study', 'print', bookletHtml(st.prv ||= {}, studyCx(studyIo)), 'studyPrint');
S.studyEdit = () => shell(st.sForm?.id ? 'Change' : st.sForm?.status === 'planned' ? 'Plan a sermon or class' : st.sForm?.kind === 'own' ? 'Independent study' : 'FI class or sermon', 'book', studyFormHtml(st.sForm, studyCx(studyIo), st.sMsg), st.sForm?.back || 'bible');
S.studyPick = () => shell('Books and chapters', 'book', pickHtml(st.sForm), 'studyEdit');
S.studySpeaker = () => shell(st.sSpk?.id ? 'Speaker' : 'Add a speaker', 'book', speakerFormHtml(st.sSpk, studyCx(studyIo), st.sMsg), st.sSpk?.back || 'studySpeakers');
S.studyCong = () => shell(st.sCong?.id ? 'Congregation' : 'Add a congregation', 'book', congFormHtml(st.sCong, studyCx(studyIo), st.sMsg), st.sCong?.back || 'studySpeakers');
S.studyQuizzes = () => shell('Quizzes', 'help', quizzesHtml(quizCx(studyIo), st.qzv), 'bible');
S.studyQuiz = () => shell(quizTitle(st.quizzes, st.qz?.id), 'help', quizHtml(quizCx(studyIo), st), st.qz?.back || 'studyQuizzes');
S.studyQuizPast = () => shell(quizTitle(st.quizzes, st.qzp?.id), 'help', quizPastHtml(quizCx(studyIo), st), st.qzp?.back || 'studyQuizzes');
S.studyQuizPick = () => (st.qzr ? shell('Pick classes', 'help', quizPickHtml(quizCx(studyIo), st.qzr), 'studyQuizzes') : S.studyQuizzes());
S.studyQuizPrint = () => shell('Print my quizzes', 'print', quizPrintHtml(quizCx(studyIo), st.qpr ||= { what: 'scores', courses: [], from: '', to: '' }), 'studyQuizzes');
S.studyQuizPrintout = () => shell('My Quizzes', 'print', quizPrintoutHtml(quizCx(studyIo), st.qpr ||= { what: 'scores', courses: [], from: '', to: '' }), st.qpr.one ? 'studyQuizPast' : 'studyQuizPrint');
S.studyQuizPaper = () => shell('On paper', 'print', quizPaperHtml(quizCx(studyIo), st), st.qpp?.back || 'studyQuizzes');
S.studyQuizPaperOut = () => shell(quizPaperOutTitle(st), 'print', quizPaperOutHtml(quizCx(studyIo), st), 'studyQuizPaper');
S.studyQuizEnter = () => shell('Enter my answers', 'help', quizEnterHtml(quizCx(studyIo), st), st.qze?.back || 'studyQuizzes');
S.studySpeakers = () => shell('Speakers', 'book', speakersHtml(st.spv, studyCx(studyIo)), 'bible');

// ---------- Weight and How I feel (Phase 14) ----------
// The pages and taps are the app's own (js/screens/healthview.js, built in); this is where the
// prototype keeps what she saves, in memory. Sample: weigh-ins since August, a goal of 170, and
// a week of check-ins with a cold midweek.
{
  const w = (back, lb, note = '') => ({ id: 'w' + back, date: addDays(FRIDAY, -back), lb, note });
  const c = (id, back, time, mood, symptoms = [], note = '', other = '') => ({ id, date: addDays(FRIDAY, -back), time, mood, sick: symptoms.length > 0, symptoms, other, note });
  Object.assign(st, {
    pWeight: [w(122, 191.2), w(108, 190.4), w(94, 189.6), w(80, 188.8, 'After vacation'), w(66, 188.2), w(52, 187), w(38, 186.4), w(24, 185.2), w(17, 184.6), w(10, 183.8), w(3, 183), w(0, 182.4, 'Before breakfast')],
    pFeel: [
      c('f1', 0, '08:15', 4, [], 'Slept well.'),
      c('f2', 1, '08:05', 3, ['tired']), c('f3', 1, '19:40', 4, [], 'Dinner with Jen.'),
      c('f4', 2, '07:50', 2, ['nose', 'cold'], 'Stayed home from work.'), c('f5', 2, '14:30', 2, ['headache', 'else'], '', 'Sore throat'),
      c('f6', 3, '09:10', 1, ['cold', 'else', 'tired'], 'Called the doctor.', 'sore throat '), c('f7', 3, '20:00', 2, ['cold']),
      c('f8', 4, '08:30', 3, ['headache']), c('f9', 6, '10:00', 5, [], 'Sabbath services, saw everyone.'), c('f10', 9, '08:00', 4),
    ],
    pHealth: { goalLb: 170, feelRemind: '' },
  });
}
const hvTableP = { weight: 'pWeight', feel: 'pFeel' };
const hvIoP = {
  st, weights: () => st.pWeight, checkIns: () => st.pFeel, setup: () => st.pHealth,
  async saveSetup(patch) { Object.assign(st.pHealth, patch); },
  async save(table, id, data) { const k = hvTableP[table]; id = id || table[0] + Date.now() + Math.random().toString(36).slice(2, 6); st[k] = [...st[k].filter((x) => x.id !== id), { id, ...data }]; return id; },
  async remove(table, id) { const k = hvTableP[table]; st[k] = st[k].filter((x) => x.id !== id); },
  go: (screen) => go(screen), render: () => render(), toast: (t) => toast(t), undo: (t, fn) => { undoBar(t, async () => { await fn(); render(); }); render(); },
  confirm: (t) => confirm(t), today: () => TODAY, now: () => '08:30', canEdit: () => true, name: () => st.name || '', changed: () => {},
};
for (const [name, [title, ic, draw]] of Object.entries(HV_PAGES)) S[name] = () => shell(title(st), ic, draw(hvIoP), hvBack(name, st));

// ---------- Car (Phase 12, session C1) ----------
// The pages and taps are the app's own (js/screens/carview.js, built in); this is where the
// prototype keeps what she saves, in memory. Sample: a 2019 Corolla whose oil change is due in
// 4 days, so Today shows the reminder.
Object.assign(st, {
  cars: [{ id: 'car1', data: { ...emptyCar(), name: 'My Corolla', year: '2019', make: 'Toyota', model: 'Corolla', color: 'Silver', plate: 'TNX4821', vin: '2T1BURHE5KC123456', tires: '205/55R16', oil: '0W-20 synthetic, 4.4 quarts', wipers: '26 and 14 inch', battery: 'Interstate, put in 03/2025', bought: '2021-05-14', from: 'Mountain View Toyota', price: 18500, paidWith: '', paidOff: true, paidOffOn: '2024-08-15', insurer: { company: 'Geico', policy: '4410-22-118', phone: '(423) 555-0155' }, billIds: ['b8'] } }],
  carService: [
    { id: 'svc1', data: { car: 'car1', what: ['Oil change', 'Tire rotation'], on: '2026-06-08', miles: 78900, where: { contactId: 'Jiffy Lube' }, cost: 64.98, env: '', file: { id: 'r1', kind: 'photo' }, note: 'They said the back brakes have about 6 months.' } },
    { id: 'svc2', data: { car: 'car1', what: ['Inspection'], on: '2026-03-02', miles: 77310, where: { text: 'Lee Hwy Auto' }, cost: 25, env: '', file: null, note: '' } },
    { id: 'svc3', data: { car: 'car1', what: ['Oil change'], on: '2025-12-05', miles: 75200, where: { contactId: 'Jiffy Lube' }, cost: 49.99, env: '', file: null, note: '' } },
  ],
  carRems: [
    { id: 'rem1', data: { car: 'car1', what: 'Oil change', months: 6, from: '2025-12-05', notice: 7, push: true, snoozedTo: '', stopped: false } },
    { id: 'rem2', data: { car: 'car1', what: 'Tire rotation', months: 12, from: '2026-06-08', notice: 7, push: true, snoozedTo: '', stopped: false } },
  ],
});
st.carExp = st.carService.filter((r) => r.data.cost).map((r) => ({ id: carExpenseId(r.id), data: serviceExpense(r.id, r.data, 'My Corolla') }));
const carTable = { cars: 'cars', car_service: 'carService', car_reminders: 'carRems' };
const carIo = {
  st, cars: () => st.cars, services: () => st.carService, reminders: () => st.carRems, expenses: () => st.carExp,
  bills: () => st.bills.filter((b) => !b.card).map((b) => ({ id: b.id, name: b.name, amount: b.amt, nextDue: b.paid ? b.next || b.due : b.due, paidOn: b.paid || '' })),
  envelopes: () => st.cash.map((e) => ({ id: e.id, name: e.name, amount: envAmt(e) })),
  // Her accounts and cards from her bank (the sample BANKS), as the app: not hidden, not tagged.
  bankAccounts: () => (st.bankOn ? bankShown() : []).filter((a) => !st.bankLink[a.id]?.group)
    .map((a) => ({ id: a.id, label: a.name, charges: a.tx.map((t, i) => ({ key: `${a.id}|${i}`, day: addDays(TODAY, -t[0]), amount: a.kind === 'card' ? t[1] : -t[1], desc: bankCore.cleanDescription(t[2]), pending: !!t[3] })) })),
  held: () => heldP(),
  payWith: () => [...st.bills.filter((b) => b.card).map((b) => b.name), ...st.cash.map((e) => e.name)],
  shops: () => Object.entries(CONTACTS).filter(([, c]) => c.kind === 'Home upkeep').map(([n]) => ({ id: n, name: n })),
  contactName: (id) => (CONTACTS[id] ? id : ''),
  async save(table, id, data) {
    const list = st[carTable[table]]; id = id || table[0] + Date.now() + Math.random().toString(36).slice(2, 6);
    const r = list.find((x) => x.id === id); if (r) r.data = data; else list.push({ id, data });
    return id;
  },
  async remove(table, id) { st[carTable[table]] = st[carTable[table]].filter((x) => x.id !== id); },
  // A cost is an expense, and paid from an envelope it takes the cash out (as calendar expenses do).
  async setExpense(serviceId, data) {
    const id = carExpenseId(serviceId), lid = 'exp-' + id, was = st.carExp.find((r) => r.id === id), oldLine = dropLine(lid);
    st.carExp = st.carExp.filter((r) => r.id !== id);
    if (data) {
      st.carExp.push({ id, data });
      const env = data.env && st.cash.find((e) => e.id === data.env), used = env ? Math.min(data.amount, Math.max(0, envAmt(env))) : 0;
      if (used) addLine(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: data.title.slice(0, 60), from: { expense: id } }, lid);
    }
    return async () => { dropLine(lid); st.carExp = st.carExp.filter((r) => r.id !== id); if (was) st.carExp.push(was); if (oldLine) st.cashMoves.push(oldLine); };
  },
  async addContact(name) { CONTACTS[name] = { kind: 'Home upkeep', sub: 'Car service', uses: 0, last: { reason: 'Repair', time: '09:00', len: 60 } }; return name; },
  async photo() { toast('In the app this opens the camera. Here, a sample receipt is added.'); return { id: 'p' + Date.now(), kind: 'photo' }; },
  fileHtml: () => '<button class="link" data-act="receiptView" data-what="Car service">See it</button>',
  dropFile: () => {},
  newBill(name, carId) { st.bdraft = { name, amt: '', every: name === 'Tag renewal' ? 'Every year' : name === 'Car insurance' ? 'Every 6 months' : 'Every month', due: TODAY, acct: 'b', back: 'car', forCar: carId }; go('billEdit'); },
  openBill(id) { const b = st.bills.find((x) => x.id === id); if (b) { st.bdraft = { ...b, back: 'car' }; go('billEdit'); } },
  openSpending: () => go('spending', { spendOpen: 'car:' + (currentCar(carIo, carCx(carIo))?.id || '') }),
  // Shop appointments (C2): the prototype's calendar items for the car, and its Add steps.
  appts: () => st.events.filter((e) => e.car).map((e) => ({ id: e.id, date: e.date, time: e.time, status: st.marks[e.id] || 'planned', car: e.car, carReminder: e.carReminder || '', contactId: e.who })),
  newAppt({ title, contactId, date, car, carReminder }) {
    st.add = { step: contactId ? (title ? 3 : 2) : 1, type: 'Home upkeep', who: contactId || '', reason: title, day: date, car, carReminder, taps: 1 };
    go('add');
  },
  openAppt(id, date) { st.sel = date; st.calMonth = date.slice(0, 7); st.calView = 'month'; go('calendar'); },
  async linkAppt(id, car, carReminder) { const e = st.events.find((x) => x.id === id); if (e) { e.car = car; e.carReminder = carReminder; } },
  copy: () => toast('Copied.'),
  go: (screen) => go(screen), render: () => render(), toast: (t) => toast(t), undo: (t, fn) => { undoBar(t, fn); render(); },
  confirm: (t) => confirm(t), today: () => TODAY, dayLabel: (iso) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, 1) ? 'Tomorrow' : dayName(iso)), canEdit: () => true, changed: () => {},
};
const carNameP = () => currentCar(carIo, carCx(carIo))?.data.name || 'Car';
S.car = () => shell(carNameP(), 'car', carPageHtml(carIo, carCx(carIo)), 'own');
S.carAbout = () => shell('About this car', 'car', carAboutHtml(carIo, carCx(carIo)), 'car');
S.carEdit = () => shell(st.carForm?.id ? 'Change the car' : 'Add your car', 'car', carEditHtml(carIo), st.carForm?.back || 'car');
S.carHistory = () => shell('Service history', 'car', carHistoryHtml(carIo, carCx(carIo)), 'car');
S.carSvc = () => shell(st.svcForm?.id ? 'Change service' : 'Log service', 'car', svcEditHtml(carIo), st.svcForm?.back || 'car');
S.carSpent = () => shell('Expenses', 'car', carSpentHtml(carIo, carCx(carIo)), 'car');
S.carRem = () => shell('Reminder', 'car', carRemHtml(carIo, carCx(carIo)), 'car');
S.carRemEdit = () => shell(st.remForm?.id ? 'Change reminder' : 'Add a reminder', 'car', remEditHtml(carIo), st.remForm?.back || 'car');
S.carBills = () => shell('Bills for the car', 'car', carBillsHtml(carIo, carCx(carIo)), 'car');
// "For My Corolla · Oil change" on a car appointment (C2).
// A car appointment that happened opens Log service, filled in (C2).
// ---- Holy Days and the Feast trip (H1, docs/HOLY-DAYS-PLAN.md): the shared screens, with sample
// records: last year's Feast (2026) as she kept it, and 2027 not planned yet.
Object.assign(st, {
  feastTrips: [{ id: 'feasttrip-2026', data: { year: 2026, site: 'Panama City Beach, Florida', people: ['c:Jen', 'c:Ashley'], svc: { every: '10:00', holy: '14:00' } } }],
  feastStays: [{ id: 'fs2', data: { year: 2027, name: 'Hampton Inn', address: '15525 Front Beach Rd, Panama City Beach, FL 32413', phone: '(850) 555-0175', checkIn: '2027-10-15', checkOut: '2027-10-24', confirm: 'HX7730', cost: 1400, booked: true, note: '', onCal: false } },
    { id: 'fs1', data: { year: 2026, name: 'Hampton Inn', address: '15525 Front Beach Rd, Panama City Beach, FL 32413', phone: '(850) 555-0175', checkIn: '2026-09-25', checkOut: '2026-10-04', confirm: 'HX4821', cost: 1240, booked: true, note: 'Ocean view, third floor.', onCal: false } }],
  feastPlaces: [
    { id: 'fp6', data: { year: 2027, kind: 'eat', name: 'The Crab Shack', cat: 'Seafood', costAdult: 28, costKid: 12, items: [{ name: 'Prime rib', days: [5, 6] }], starsThem: 4.6, starsUs: null, ate: [], where: 'Front Beach Rd', link: '', note: '', day: '2027-10-18', went: '' } },
    { id: 'fp7', data: { year: 2027, kind: 'do', name: 'Dino Mini Golf', cat: 'Outdoors', costAdult: 12, costKid: 10, items: [], starsThem: 4.5, starsUs: null, ate: [], where: 'Thomas Dr', link: '', note: '', day: '', went: '' } },
    { id: 'fp1', data: { year: 2026, kind: 'eat', name: 'The Crab Shack', cat: 'Seafood', costAdult: 28, costKid: 12, items: [{ name: 'Painkiller', days: [] }, { name: 'Prime rib', days: [5, 6] }], starsThem: 4.6, starsUs: 5, ate: [{ who: 'Me', what: 'Prime rib' }, { who: 'Jen', what: 'Fish tacos' }], where: 'Front Beach Rd', link: '', note: 'Get there before 5.', day: '', went: '2026-09-28' } },
    { id: 'fp2', data: { year: 2026, kind: 'eat', name: 'Pineapple Willy’s', cat: 'Bar and grill', costAdult: 22, costKid: 10, items: [{ name: 'Painkiller', days: [] }], starsThem: 4.2, starsUs: null, ate: [], where: 'On the pier', link: '', note: '', day: '2026-09-30', went: '' } },
    { id: 'fp5', data: { year: 2026, kind: 'eat', name: 'Sunrise Café', cat: 'Breakfast', costAdult: 14, costKid: 8, items: [], starsThem: 4.4, starsUs: 4, ate: [{ who: 'Me', what: 'Pecan pancakes' }], where: 'Thomas Dr', link: '', note: '', day: '', went: '2026-09-27' } },
    { id: 'fp3', data: { year: 2026, kind: 'do', name: 'Dino Mini Golf', cat: 'Outdoors', costAdult: 12, costKid: 10, items: [], starsThem: 4.5, starsUs: 5, ate: [], where: 'Thomas Dr', link: '', note: 'With Jen.', day: '2026-09-29', went: '2026-09-29' } },
    { id: 'fp4', data: { year: 2026, kind: 'do', name: 'Shell Island boat tour', cat: 'Outdoors', costAdult: 30, costKid: 18, items: [{ name: 'Dolphin watch', days: [2, 4] }], starsThem: 4.8, starsUs: null, ate: [], where: '', link: '', note: '', day: '', went: '' } },
  ],
  // Feast money (0.59.0): this year's hotel with a deposit paid from her second tithe account, and two places.
  feastFriends: [{ id: 'ff1', data: { year: 2026, contactId: 'c:Cousin Beth', name: 'Cousin Beth', site: '', note: 'Staying at the Marriott.' } }],
  // Shared costs (H2): the hotel split three ways with Jen and Ashley, Jen paid back into the Feast cash.
  feastShared: [{ id: 'fsh1', data: { year: 2026, what: 'Hampton Inn, 9 nights', amount: 1240, paidOn: '2026-09-20', even: true, titheExpense: null,
    shares: [{ key: 'me', who: null, name: 'Me', amount: 413.34, me: true }, { key: 'c:Jen', who: 'c:Jen', name: 'Jen', amount: 413.33 }, { key: 'c:Ashley', who: 'c:Ashley', name: 'Ashley', amount: 413.33 }] } }],
  feastBacks: [{ id: 'fb1', data: { shared: 'fsh1', key: 'c:Jen', name: 'Jen', amount: 413.33, on: '2026-10-05', to: 'account' } }],
  // The daily planner (0.60.0): the first days of 2027 partly planned (Mon 10/18 is day 3, the banner's See it at the Feast), and a church activity from 2026.
  feastPlans: [
    { id: 'pl1', data: { year: 2027, date: '2027-10-16', slot: 'breakfast', at: 'stay', place: '', stay: 'fs2', friend: '', recipe: '', words: '', time: '08:00', until: '', who: ['me'], cost: null, where: '', note: '' } },
    { id: 'pl2', data: { year: 2027, date: '2027-10-17', slot: 'church', at: 'words', place: '', stay: '', friend: '', recipe: '', words: 'Family dance', time: '19:00', until: '21:00', who: ['me'], cost: null, where: 'Convention center', note: '' } },
    { id: 'pl3', data: { year: 2027, date: '2027-10-17', slot: 'other', at: 'place', place: 'fp7', stay: '', friend: '', recipe: '', words: '', time: '13:00', until: '15:00', who: ['me', 'c:Jen'], cost: null, where: '', note: '' } },
    { id: 'pl4', data: { year: 2027, date: '2027-10-18', slot: 'breakfast', at: 'words', place: '', stay: '', friend: '', recipe: '', words: 'Waffle House', time: '', until: '', who: ['me'], cost: 15, where: '', note: '' } },
    { id: 'pl5', data: { year: 2027, date: '2027-10-18', slot: 'church', at: 'words', place: '', stay: '', friend: '', recipe: '', words: 'Seniors’ luncheon', time: '12:00', until: '', who: ['me'], cost: null, where: '', note: '' } },
    { id: 'pl6', data: { year: 2027, date: '2027-10-18', slot: 'other', at: 'words', place: '', stay: '', friend: '', recipe: '', words: 'Beach', time: '13:00', until: '16:00', who: ['me'], cost: null, where: '', note: 'Bring the umbrella.' } },
    { id: 'pl0', data: { year: 2026, date: '2026-09-28', slot: 'church', at: 'words', place: '', stay: '', friend: '', recipe: '', words: 'Teen beach day', time: '', until: '', who: ['me'], cost: null, where: '', note: '' } },
  ],
  // The Feast's services (0.61.0): 2026's, marked (2027 has no times yet, so the planner asks for them).
  feastSvcs: [
    { id: 'svc-2026-09-26-1', data: { date: '2026-09-26', slot: 1, kind: 'feast', time: '', speaker: { id: 'cogwa-21653', title: 'Mr.', first: 'Gary', last: 'Black' }, speakerText: '', status: 'went', why: '', whyText: '', note: '', feel: null, off: false } },
    { id: 'svc-2026-09-26-2', data: { date: '2026-09-26', slot: 2, kind: 'feast', time: '', speaker: { id: 'cogwa-21631', title: 'Mr.', first: 'Justin', last: 'Adkins' }, speakerText: '', status: 'went', why: '', whyText: '', note: '', feel: null, off: false } },
    { id: 'svc-2026-09-27-1', data: { date: '2026-09-27', slot: 1, kind: 'feast', time: '', speaker: null, speakerText: 'Mr. Dan Rivers', status: 'online', why: '', whyText: '', note: 'Watched from the hotel.', feel: null, off: false } },
    { id: 'svc-2026-09-28-1', data: { date: '2026-09-28', slot: 1, kind: 'feast', time: '', speaker: null, speakerText: '', status: 'missed', why: 'weather', whyText: '', note: '', feel: null, off: false } },
  ],
  svcRemind: '19:00',
  // The journal (0.62.0): last year's Feast, two entries on one day. Add a photo adds a sample picture here.
  feastJournal: [
    { id: 'je1', data: { year: 2026, date: '2026-09-26', at: '21:10', text: 'First holy day. Mr. Black spoke on living in booths, and Mr. Adkins in the afternoon. Dinner with Jen and Ashley after.', photos: [] } },
    { id: 'je2', data: { year: 2026, date: '2026-09-28', at: '09:15', text: 'Rain all morning, so we stayed in.', photos: [] } },
    { id: 'je3', data: { year: 2026, date: '2026-09-28', at: '21:40', text: 'The Crab Shack tonight. Jen paid! The prime rib was worth the wait.', photos: [] } },
  ],
  feastGifts: [{ id: 'fg1', data: { year: 2026, key: 'c:Jen', who: 'c:Jen', name: 'Jen', what: 'Dinner at the Crab Shack', amount: 64, on: '2026-09-28', note: '' } }],
});
const feastTable = { feast_trips: 'feastTrips', feast_stays: 'feastStays', feast_places: 'feastPlaces', feast_friends: 'feastFriends', feast_shared: 'feastShared', feast_backs: 'feastBacks', feast_gifts: 'feastGifts', feast_plans: 'feastPlans', services: 'feastSvcs', feast_journal: 'feastJournal' };
const feastIo = {
  st, trips: () => st.feastTrips, stays: () => st.feastStays, places: () => st.feastPlaces, friends: () => st.feastFriends,
  shared: () => st.feastShared, backs: () => st.feastBacks, gifts: () => st.feastGifts,
  // The daily planner (0.60.0): its plans, her Feast time off and her recipe box.
  plans: () => st.feastPlans, timeOff: (year) => (st.pto.used || []).filter((u) => u.holyDayId === `${year}-tabernacles`).map((u) => u.date),
  recipes: () => st.recipes.map((r) => ({ id: r.id, title: r.data.title })),
  // The Feast's services (0.61.0): How I feel, Bible study and COGWA's ministers are the prototype's own.
  services: () => st.feastSvcs, checkIns: () => st.pFeel, saveFeel: (data) => hvIoP.save('feel', null, data), removeFeel: (id) => hvIoP.remove('feel', id),
  studyEntries: () => st.study, mySpeakers: () => st.mySpeakers, saveSpeaker: (id, data) => studyIo.save('speakers', id, data), loadCogwa: async () => ({ CONGS, SPEAKERS }),
  now: () => '08:30', svcRemind: () => st.svcRemind, setSvcRemind: async (v) => { st.svcRemind = v; },
  titheReady: () => !!st.titheSetup,
  feastCats: (year) => tPlan(year).feast.cats.map((c) => ({ id: c.id, name: c.name })),
  titheCash: () => st.cash.filter((e) => e.tithe).map((e) => ({ id: e.id, name: e.name })),
  async addTitheExpense({ date, holyDayId, catId, amount, note, env, place, stay, paid, acct, plan }) {
    const { record, error } = cleanExpense({ date, holyDayId, catId, amount, note }, tSum().balance);
    if (error) return { error };
    record.id = 'tx' + Date.now() + Math.random().toString(36).slice(2, 5);
    Object.assign(record, feastExtras({ place, stay, paid, acct, plan }, record));
    const e = env && paid !== 'own' ? st.cash.find((x) => x.id === env) : null;
    if (e) { record.env = e.id; const used = spendFrom({ amount: envAmt(e) }, record.amount).used; if (used) addLine(e, { env: e.id, date: record.date, at: Date.now(), amount: -used, note: `${tHolyName(record.holyDayId)}${record.catId ? ' · ' + tCatName(tPlan(Number(record.holyDayId.slice(0, 4))), record.catId) : ''}`, from: { titheExpense: record.id } }, 'texp-' + record.id); }
    st.texpList.push(record);
    return { id: record.id };
  },
  titheExpense: (id) => { const e = st.texpList.find((x) => x.id === id); return e ? { amount: e.amount, catName: e.catId ? tCatName(tPlan(Number(e.holyDayId.slice(0, 4))), e.catId) : tHolyName(e.holyDayId) } : null; },
  async removeTitheExpense(id) { const e = st.texpList.find((x) => x.id === id); if (!e) return null; st.texpList = st.texpList.filter((x) => x !== e); const line = dropLine('texp-' + id); return async () => { st.texpList.push(e); if (line) st.cashMoves.push(line); }; },
  async cashIn(envId, { date, amount, note }, id) { const e = st.cash.find((x) => x.id === envId); if (e) addLine(e, { env: e.id, date, at: Date.now(), amount, note, from: { feastBack: id } }, id); },
  async cashDrop(id) { const m = dropLine(id); return m ? async () => { st.cashMoves.push(m); } : null; },
  // Everyone in People (People P2, Jen, Dec 4), and a name for a person id or (saved before) a contact id.
  people: () => personChoices(st.people, cLinkedP()),
  contactName: (id) => personName(st.people || [], cLinkedP(), id),
  // Families (F1).
  families: () => st.families, peopleAll: () => linkPeople(st.people || []), birthdays: () => bdayRecsP(),
  async save(table, id, data) {
    const list = st[feastTable[table]]; id = id || 'f' + Date.now() + Math.random().toString(36).slice(2, 6);
    const r = list.find((x) => x.id === id); if (r) r.data = data; else list.push({ id, data });
    return id;
  },
  async remove(table, id) { st[feastTable[table]] = st[feastTable[table]].filter((x) => x.id !== id); },
  async addPerson(name) { const id = newPersonIdP(); putPersonP(id, personRecord(name)); return id; }, // someone new in People, not a contact (People P2)
  go: (screen) => go(screen), render: () => render(), toast: (t) => toast(t), undo: (t, fn) => { undoBar(t, fn); render(); },
  today: () => tToday(), canEdit: () => true,
  openDay: (iso) => { st.sel = iso; st.calMonth = iso.slice(0, 7); st.calView = 'month'; go('calendar'); },
  // Feast money (0.59.0), as the app's tithes.js feastMoneyOf.
  money(year) {
    if (!st.titheSetup) return { ready: false, held: null, balance: 0, plan: tPlan(year), counted: [], expenses: [], have: null, accounts: [], envs: [] };
    const sum = tSum(), plan = tPlan(year), accts = titheAccts(), envs = st.cash.filter((e) => e.tithe).map((e) => ({ id: e.id, name: e.name, amount: envAmt(e) }));
    const held = sum.held ? { accounts: st.bankOn ? accts.map((a) => ({ id: a.id, name: a.name, balance: a.bal })) : [], cash: envs, total: sum.held.total } : null;
    const pr = year === sum.year ? tProj(sum, plan) : null;
    return { ready: true, held, balance: sum.balance, plan, counted: tExp(), expenses: st.texpList.map((e) => ({ id: e.id, data: e })), have: pr?.feast && !pr.feast.past ? pr.feast.have : null,
      accounts: accts.map((a) => ({ id: a.id, name: a.name })), envs };
  },
  openTithes: () => go('tithes'),
  openFeastPlan: () => go('feastPlan'),
  openAccount: (id) => { st.bankTab = 'bank'; st.bankOpen = id; go('balances'); },
  openEnvelope: (id) => { st.envId = id; st.envMv = null; st.envBack = 'feastMoney'; go('envPage'); },
  // The journal (0.62.0): Add a photo keeps a sample picture here.
  journal: () => st.feastJournal,
  async photo() { toast('In the app this opens the camera or your photos. Here, a sample photo is added.'); return { id: 'jp' + Date.now(), kind: 'photo' }; },
  fileHtml: (file, title) => `<button class="link" data-act="receiptView" data-what="${esc(title)}">See it</button>`,
  dropFile: () => {},
  photoUrl: (file) => (file?.id ? samplePic('Feast', 195) : ''),
};
S.holy = () => shell('Holy Days', 'sunset', holyHtml(feastIo), 'more');
S.feast = () => shell(feastTitle(feastIo), 'sunset', feastHtml(feastIo), 'holy');
S.feastSite = () => shell('Feast site', 'sunset', feastSiteHtml(feastIo), 'feast');
S.feastStays = () => shell('Where I’m staying', 'sunset', staysHtml(feastIo), 'feast');
S.feastStay = () => shell(st.fStay?.id ? 'Change where you’re staying' : 'Where you’re staying', 'sunset', stayEditHtml(feastIo), 'feastStays');
S.feastPlaces = () => shell(placesTitle(feastIo), 'sunset', placesHtml(feastIo), 'feast');
S.feastPlace = () => shell(st.fPlace?.id ? 'Change it' : placesTitle(feastIo), 'sunset', placeEditHtml(feastIo), 'feastPlaces');
S.feastFriends = () => shell('Friends going', 'sunset', friendsHtml(feastIo), 'feast');
S.feastFriend = () => shell(st.fFriend?.id ? 'Change a friend' : 'Add a friend', 'sunset', friendEditHtml(feastIo), 'feastFriends');
S.feastPast = () => shell('Past Feasts', 'sunset', pastHtml(feastIo), 'holy');
S.feastShared = () => shell('Shared costs', 'sunset', sharedHtml(feastIo), 'feast');
// Feast money (0.59.0). The banner's See it at the Feast (on the Feast pages) shows day 3 of the 2027 Feast.
S.feastMoney = () => shell(feastMoneyTitle(feastIo), 'sunset', feastMoneyHtml(feastIo), 'feast');
S.feastLog = () => shell(feastLogTitle(feastIo), 'sunset', feastLogHtml(feastIo), st.fLog?.back || 'feastMoney');
S.feastHow = () => shell('How was it?', 'sunset', feastHowHtml(feastIo), st.fHowBack || 'feastPlaces');
S.feastReport = () => shell('Feast report', 'sunset', feastReportHtml(feastIo), 'feastMoney');
// The daily planner (0.60.0): a day's page, a plan's form, and Leaving and back home.
S.feastDay = () => shell(feastDayTitle(feastIo), 'sunset', feastDayHtml(feastIo), 'feast');
S.feastPlanEdit = () => shell(planEditTitle(feastIo), 'sunset', planEditHtml(feastIo), st.fPlanBack || 'feastDay');
S.feastTripEdit = () => shell('Leaving and back home', 'sunset', tripEditHtml(feastIo), 'feast');
// The Feast's services (0.61.0): the Services tile, a service, the times and Paste the speaker list.
S.feastSvcs = () => shell(svcsTitle(feastIo), 'sunset', svcsHtml(feastIo), 'feast');
S.feastSvc = () => shell(svcTitle(feastIo), 'sunset', svcHtml(feastIo), st.fSvc?.back || 'feastSvcs');
S.feastSvcTimes = () => shell('Service times', 'sunset', svcTimesHtml(feastIo), st.fSvcT?.back || 'feastSvcs');
S.feastSvcPaste = () => shell('Paste the speaker list', 'sunset', svcPasteHtml(feastIo), 'feastSvcs');
// The journal and the print (0.62.0).
S.feastJournal = () => shell(journalTitle(feastIo), 'sunset', journalHtml(feastIo), 'feast');
S.feastJournalEdit = () => shell(journalEditTitle(feastIo), 'sunset', journalEditHtml(feastIo), st.fJour?.back || 'feastJournal');
S.feastPrint = () => shell(feastPrintTitle(feastIo), 'sunset', feastPrintHtml(feastIo), st.fPrint?.back || 'feast');
S.feastSharedEdit = () => shell(sharedEditTitle(feastIo), 'sunset', sharedEditHtml(feastIo), 'feastShared');
S.feastBack = () => shell('Paid me back', 'sunset', backHtml(feastIo), 'feastShared');
S.feastGift = () => shell(giftTitle(feastIo), 'sunset', giftHtml(feastIo), 'feastShared');
S.feastGiftPay = () => shell('Paid them back', 'sunset', giftPayHtml(feastIo), 'feastShared');
const carApptDoneP = (e) => carApptLog(carIo, { id: e.id, date: e.date, car: e.car, carReminder: e.carReminder || '', contactId: e.who });

// ---------- Big purchases (Phase 12, session C2) ----------
// The pages and taps are the app's own (js/screens/buyview.js, built in); this is where the
// prototype keeps what she saves, in memory. Sample: a fridge with a protection plan, a
// dishwasher whose warranty ends this month (so Today and the page ask), an old washer with no
// day, and a TV bought last month on her Discover card (so it's in her spending).
const buyRec = (id, p) => ({ id, data: cleanPurchase({ ...emptyPurchase(), ...p }, TODAY).purchase });
st.purchases = [
  buyRec('bp1', { what: 'Fridge', kind: 'Appliance', brand: 'Whirlpool', model: 'WRF555SDFZ', serial: 'K91234567', bought: '2025-03-14', from: 'Lowe’s', price: 1299, paidWith: 'Discover card', warranty: { months: 12 }, plans: [{ id: 'pl1', company: 'Allstate Protection', number: 'AP-559102', phone: '(877) 555-0142', ends: '2028-03-14', cost: 179 }], photos: [{ id: 'f1', kind: 'photo', what: 'item' }, { id: 'f2', kind: 'photo', what: 'label' }], manual: { url: 'https://manuals.example.com/whirlpool-wrf555' }, note: 'Delivered and installed by Lowe’s.',
    tx: { key: 'dc|2025-03-14', acct: 'dc', amount: -1299, day: '2025-03-14', desc: 'Lowe’s', label: 'Discover ••4417' } }), // kept from its card charge (C3)
  buyRec('bp2', { what: 'Dishwasher', kind: 'Appliance', brand: 'Bosch', model: 'SHE53C85N', serial: 'FD9912 00417', bought: '2024-12-28', from: 'Home Depot', price: 749, paidWith: 'Visa card', warranty: { months: 24 }, photos: [{ id: 'f3', kind: 'photo', what: 'receipt' }] }),
  buyRec('bp3', { what: 'Washer', kind: 'Appliance', brand: 'Maytag', serial: 'C70112233', boughtYear: '2019', from: 'Sears' }),
  buyRec('bp4', { what: 'TV', kind: 'Electronics', brand: 'Samsung', model: 'UN55DU7200', serial: '0A1B2C3D4E', bought: '2026-11-20', from: 'Best Buy', price: 429.99, paidWith: 'Discover card', warranty: { months: 12 }, photos: [{ id: 'f4', kind: 'photo', what: 'receipt' }] }),
];
st.buyExp = st.purchases.map((r) => ({ id: buyExpenseId(r.id), data: purchaseExpense(r.id, r.data, TODAY) })).filter((x) => x.data);
const buyIo = {
  st, purchases: () => st.purchases, expenses: () => st.buyExp,
  envelopes: () => st.cash.map((e) => ({ id: e.id, name: e.name, amount: envAmt(e) })),
  payWith: () => [...st.bills.filter((b) => b.card).map((b) => b.name), 'Bank account'],
  async save(id, data) {
    id = id || 'bp' + Date.now() + Math.random().toString(36).slice(2, 6);
    const r = st.purchases.find((x) => x.id === id); if (r) r.data = data; else st.purchases.push({ id, data });
    return id;
  },
  async remove(id) { st.purchases = st.purchases.filter((x) => x.id !== id); },
  // A new purchase's price is an expense, and paid from an envelope it takes the cash out (as car service does).
  async setExpense(purchaseId, data) {
    const id = buyExpenseId(purchaseId), lid = 'exp-' + id, was = st.buyExp.find((r) => r.id === id), oldLine = dropLine(lid);
    st.buyExp = st.buyExp.filter((r) => r.id !== id);
    if (data) {
      st.buyExp.push({ id, data });
      const env = data.env && st.cash.find((e) => e.id === data.env), used = env ? Math.min(data.amount, Math.max(0, envAmt(env))) : 0;
      if (used) addLine(env, { env: env.id, date: data.date, at: Date.now(), amount: -used, note: data.title.slice(0, 60), from: { expense: id } }, lid);
    }
    return async () => { dropLine(lid); st.buyExp = st.buyExp.filter((r) => r.id !== id); if (was) st.buyExp.push(was); if (oldLine) st.cashMoves.push(oldLine); };
  },
  async photo(kind) { toast(kind === 'pdf' ? 'In the app this picks the PDF. Here, a sample manual is kept.' : 'In the app this opens the camera. Here, a sample photo is added.'); return { id: 'p' + Date.now(), kind: kind === 'pdf' ? 'pdf' : 'photo' }; },
  fileHtml: (file, title) => `<button class="link" data-act="receiptView" data-what="${esc(title)}">See it</button>`,
  dropFile: () => {},
  copy: () => toast('Copied.'),
  go: (screen) => go(screen), render: () => render(), toast: (t) => toast(t), undo: (t, fn) => { undoBar(t, fn); render(); },
  confirm: (t) => confirm(t), today: () => TODAY, canEdit: () => true, changed: () => {},
  // From a card charge (C3): the sample BANKS, as the app reads her bank.
  bankTx: () => (st.bankOn ? bankShown() : []).map((a) => ({ id: a.id, label: a.name, kind: a.kind, group: st.bankLink[a.id]?.group || '',
    tx: a.tx.map((t, i) => ({ id: String(i), amount: a.kind === 'card' ? -t[1] : t[1], desc: t[2], name: bankCore.cleanDescription(t[2]), day: addDays(TODAY, -t[0]), pending: !!t[3] })) })),
  held: () => heldP(),
  seen: () => st.offerSeen,
  async saveSeen(tx) { const id = 'os' + Date.now() + Math.random().toString(36).slice(2, 6); st.offerSeen.push({ id, data: { tx } }); return id; },
  async removeSeen(id) { st.offerSeen = st.offerSeen.filter((r) => r.id !== id); },
  offerSince: () => st.offerSince,
  services: () => st.carService,
  hasCar: () => st.cars.some((r) => !r.data.gone),
  carShops: () => shopsUsed(st.carService).map((w) => (w.contactId ? carIo.contactName(w.contactId) : w.text)).filter(Boolean),
  logService: (c, back) => { if (!svcFromCharge(carIo, c, back)) toast('Add your car first, on More → Car.'); },
  openService: (id) => carAct('svcOpen', { id }, carIo),
};
// Today's $300 offer (C3) starts the day C3 first opened on her phone; here, before the sample's Lowe's charge.
st.offerSince = '2026-11-20'; st.offerSeen = [];
S.buy = () => shell('Big purchases', 'washer', buyListHtml(buyIo), 'own');
S.buyItem = () => shell(st.purchases.find((r) => r.id === st.buyId)?.data.what || 'Big purchase', 'washer', buyItemHtml(buyIo), 'buy');
S.buyEdit = () => shell(st.buyForm?.id ? 'Change' : 'Add a big purchase', 'washer', buyEditHtml(buyIo), st.buyForm?.back || 'buy');

// ---------- Food: Groceries | Recipe box (a toggle at the top, like Health) ----------
// The store plan, matching, the list rules and the recipe parsing are the app's own
// (js/core/grocery.js and recipes.js), so the prototype can't drift from the real rules.
S.food = () => {
  const toggle = `<div class="htabs" role="tablist" aria-label="Food">${[['groc', 'cart', 'Groceries'], ['recipes', 'book', 'Recipe box']].map(([id, ic, l]) => `<button role="tab" class="chip" data-act="foodTab" data-t="${id}" aria-selected="${st.foodTab === id}" aria-pressed="${st.foodTab === id}">${icon(ic, 24)}${l}</button>`).join('')}</div>`;
  return shell('Food', 'cart', `<main class="screen">${toggle}${st.foodTab === 'groc' ? groceriesHtml() : recipesHtml()}</main>`, 'more');
};
const gList = () => onList(st.gItems);
const gPlan = () => storePlan({ items: gList(), stores: st.gStores, deals: SAMPLE_DEALS, fewerStops: st.gFewer });
const qtyNote = (dta) => [dta.qty, dta.note].filter(Boolean).join(' · ');
function gSuggestHtml() {
  const list = suggestions(st.gItems, st.gText);
  return list.length ? `<div class="chips" style="margin-top:0.4rem">${list.map((r) => `<button class="chip" data-act="gSuggest" data-id="${esc(r.id)}">${esc(r.data.name)}${r.data.qty ? ` · ${esc(r.data.qty)}` : ''}</button>`).join('')}</div>` : '';
}
function groceriesHtml() {
  const list = gList(), usual = usualStore(st.gStores), again = buyAgain(st.gItems);
  const tag = (t) => (t === 'BOGO' ? '<span class="pill due">BOGO</span>' : `<span class="pill paid">${esc(t)}</span>`);
  const row = (it) => {
    const dta = it.rec.data, got = dta.status === 'got';
    return `<div class="gitem ${got ? 'got' : ''}"><button class="gbox" data-act="gCheck" data-id="${esc(it.rec.id)}" role="checkbox" aria-checked="${got}" aria-label="${got ? 'Got' : 'Get'} ${esc(dta.name)}">${got ? icon('check', 22) : ''}</button>
      <span class="gname"><strong>${esc(dta.name)}</strong>${qtyNote(dta) ? ` <span class="muted small">${esc(qtyNote(dta))}</span>` : ''}
        <span class="small">${it.deal ? `${tag(it.deal.tag)} <span class="money">${esc(priceText(it.deal))}</span>${it.deal.saves ? ` <span class="muted">saves $${it.deal.saves.toFixed(2)}</span>` : ''}` : `<span class="muted">${st.gDealsOff ? '' : 'No deal this week'}</span>`}</span>
        ${it.loose && it.deal.wording ? `<span class="muted small">The ad says: “${esc(it.deal.wording)}”</span>` : ''}${it.moved ? '<span class="muted small">Moved here: Fewer stops</span>' : ''}</span></div>`;
  };
  const plan = gPlan();
  const lists = plan.groups.map((grp) => {
    const need = grp.items.filter((i) => i.rec.data.status !== 'got'), got = grp.items.filter((i) => i.rec.data.status === 'got');
    return `<section class="card"><p class="label" style="margin:0">${esc(chainName(grp.chain))} · ${need.length} item${need.length === 1 ? '' : 's'}${got.length ? `, ${got.length} got` : ''}</p>
      ${need.map(row).join('')}${got.length ? `<p class="label" style="margin:0.6rem 0 0">Got it</p>${got.map(row).join('')}` : ''}</section>`;
  }).join('');
  const anyGot = list.some((r) => r.data.status === 'got');
  return `<section class="card stack"><p class="label">Shopping list</p>
      <div class="row" style="flex-wrap:nowrap"><input id="gItem" class="input" placeholder="Add an item" aria-label="Add an item" autocomplete="off" value="${esc(st.gText)}"><button class="btn" style="flex:0" data-act="gAdd">Add</button></div>
      <div id="gSuggest">${gSuggestHtml()}</div>
      ${list.length ? list.map((r) => `<button class="evrow" data-act="gItemOpen" data-id="${esc(r.id)}"><span class="what">${esc(r.data.name)}${r.data.status === 'got' ? ' <span class="pill paid">Got it</span>' : ''}${qtyNote(r.data) ? `<div class="muted small" style="font-weight:400">${esc(qtyNote(r.data))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">Nothing on the list.</p>'}
      <p class="muted small" style="margin:0">Tap an item to add a quantity ("2 lb") or a note ("the store brand").</p></section>
    ${again.length ? `<section class="card"><p class="label">Buy again</p>${again.map((r) => `<div class="kv"><span>${esc(r.data.name)}<br><span class="muted small">Bought ${r.data.timesBought} times</span></span><button class="btn2" style="flex:0;min-width:5rem" data-act="gAgain" data-id="${esc(r.id)}">Add</button></div>`).join('')}</section>` : ''}
    <button class="btn main" data-act="gSearch">${st.gSearched ? 'Check deals again' : "Find this week's deals"}</button>
    ${st.gSearched ? `<section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap"><div><strong>Fewer stops</strong><div class="muted small">A lone deal that saves under $1 is bought at a store you're already going to.</div></div><button class="chip" style="flex:0" data-act="gFewer" aria-pressed="${st.gFewer}">${st.gFewer ? 'On' : 'Off'}</button></div>
      ${plan.noDeal.length ? `<div class="note" style="margin:0">No deal this week for: ${esc(plan.noDeal.join(', '))}. These go to your usual store, ${esc(chainName(plan.usual))}.</div>` : ''}</section>
      <p class="muted small" style="margin:0">In the store, tap a box when you have it. It moves to Got it.</p>
      ${lists}
      ${anyGot ? '<button class="btn2" data-act="gClear">Clear what I got</button><p class="muted small" style="margin:0">Anything still checked clears by itself the next morning.</p>' : ''}
      <p class="muted small" style="margin:0">Checked ${esc(shortDate('2026-12-02'))}. Deals from each store's weekly ad (Walmart's Rollbacks), found by a weekly AI search and saved until the ads change. Your list isn't sent anywhere. Check prices at the store.</p>` : ''}
    <section class="card"><button class="foldrow" data-act="gStoresFold" aria-expanded="${!!st.gStoresOpen}"><span><span class="label" style="display:block;margin:0">My stores and rules</span><strong>${esc(sortStores(st.gStores).map((x) => chainName(x.chain) + (usual?.chain === x.chain ? ' (usual)' : '')).join(', '))}</strong></span><span class="chev ${st.gStoresOpen ? 'up' : ''}">${icon('chevron')}</span></button>
      ${st.gStoresOpen ? `${sortStores(st.gStores).map((x) => `<button class="evrow" data-act="gStoreOpen" data-c="${x.chain}"><span class="what">${esc(chainName(x.chain))}${usual?.chain === x.chain ? ' · usual store' : ''}</span><span class="pill paid">${esc(ruleLabel(x.rule))}</span><span class="chev">${icon('chevron')}</span></button>`).join('')}
      <button class="btn2" data-act="gAddStoreOpen">+ Add a store</button>` : ''}</section>`;
}
S.gItem = () => {
  const r = st.gItems.find((x) => x.id === st.gItemId);
  if (!r) return S.food();
  return shell(r.data.name, 'cart', `<main class="screen">
    <label class="stack"><span class="label">How much</span><input class="input" id="gQty" value="${esc(r.data.qty)}" placeholder="For example 2 lb, or 1 dozen" autocomplete="off"></label>
    <label class="stack"><span class="label">Note</span><input class="input" id="gNote" value="${esc(r.data.note)}" placeholder="For example the store brand" autocomplete="off"></label>
    <button class="btn main" data-act="gItemSave">Save</button>
    <button class="btn2" data-act="gItemRemove">Take it off the list</button></main>`, 'food');
};
S.gStore = () => {
  const s = st.gStores.find((x) => x.chain === st.gStoreId), usual = usualStore(st.gStores);
  if (!s) return S.food();
  return shell(chainName(s.chain), 'cart', `<main class="screen">
    <section class="card stack"><p class="label">Rule</p>${RULES.map((r) => `<button class="evrow" data-act="gRule" data-r="${r.id}" aria-pressed="${s.rule === r.id}"><span class="what">${esc(r.label)}<div class="muted small" style="font-weight:400">${esc(r.text)}</div></span>${s.rule === r.id ? `<span class="pill paid">${icon('check', 18)}</span>` : ''}</button>`).join('')}
      <p class="muted small" style="margin:0">Each item goes to the store with the best deal your rules allow. A BOGO counts as half price.</p></section>
    ${usual?.chain === s.chain ? `<div class="note" style="margin:0">${esc(chainName(s.chain))} is your usual store. Items with no deal anywhere go here.</div>` : `<button class="btn2" data-act="gUsual">Make this my usual store</button>`}
    <button class="btn2" data-act="gStoreRemove">Remove ${esc(chainName(s.chain))}</button></main>`, 'food');
};
S.gAddStore = () => {
  const left = CHAINS.filter((c) => !st.gStores.some((s) => s.chain === c.id));
  return shell('Add a store', 'cart', `<main class="screen">
    <section class="card">${left.length ? left.map((c) => `<div class="kv"><span>${esc(c.name)}<br><span class="muted small">Deals from its ${esc(c.src)}</span></span><button class="btn2" style="flex:0;min-width:5rem" data-act="gStoreAdd" data-c="${c.id}">Add</button></div>`).join('') : '<p class="muted" style="margin:0">Every store Lifehack can search is already yours.</p>'}</section>
    <p class="muted small">A new store is searched next Wednesday, or right away if this month's AI limit allows. Ask Jen if your store isn't here.</p></main>`, 'food');
};
function recipesHtml() {
  const list = searchRecipes(st.recipes, st.rSearch);
  return `<input id="rSearch" class="input" type="search" placeholder="Title, ingredient or tag" aria-label="Find a recipe" value="${esc(st.rSearch)}">
    <section class="card">${list.map((r) => `<button class="evrow" data-act="recipe" data-id="${esc(r.id)}"><span class="what">${esc(r.data.title)}<div class="muted small" style="font-weight:400">${esc(sourceWords(r.data))}${r.data.tags.length ? ' · ' + esc(r.data.tags.join(', ')) : ''}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('') || '<p class="muted">No recipe by that name.</p>'}</section>
    <p class="label" style="margin:0">Add a recipe</p>
    <div class="row"><button class="btn2" data-act="rAdd" data-m="link">From a link</button><button class="btn2" data-act="rAdd" data-m="photo">From a photo</button><button class="btn2" data-act="rAdd" data-m="type">Type it</button></div>`;
}
const recipeById = (id) => st.recipes.find((r) => r.id === id);
function putG(id, data) { const r = id && st.gItems.find((x) => x.id === id); if (r) r.data = data; else st.gItems.push({ id: 'g' + Date.now() + Math.random().toString(36).slice(2, 6), data }); }
S.recipe = () => {
  const r = recipeById(st.recipeId);
  if (!r) return S.food();
  const x = r.data;
  return shell(x.title, 'book', `<main class="screen">
    ${x.photoOnly || x.photo ? `<div class="recipeimg" role="img" aria-label="Photo of the recipe">${icon('camera', 40)}<span class="muted small">${x.photoOnly ? 'The card, as a photo' : 'The picture from the page'}</span></div>` : ''}
    <p class="muted small" style="margin:0">${esc([sourceWords(x), x.servings && `Serves ${x.servings}`, x.time].filter(Boolean).join(' · '))}${x.source.url ? `<br>${esc(new URL(x.source.url).hostname)}` : ''}</p>
    ${x.ingredients.length ? `<button class="btn main" data-act="rToList">Add to my list</button>` : ''}
    ${x.photoOnly ? '<button class="btn main" data-act="soon" data-what="Opening the photo full screen">View the photo</button><p class="muted small" style="margin:0">Kept as a photo. Tap Edit to type it in when you want.</p>' : ''}
    ${x.ingredients.length ? `<section class="card"><p class="label">Ingredients</p>${x.ingredients.map((i) => `<div class="kv"><span>${esc(i.text)}</span></div>`).join('')}</section>` : ''}
    ${x.steps.length ? `<section class="card stack"><p class="label">Steps</p><ol class="steps">${x.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></section>` : ''}
    <section class="card stack"><p class="label">My notes</p><textarea id="rNotes" class="input" rows="3" placeholder="For example Use less sugar">${esc(x.notes || '')}</textarea><button class="btn2" data-act="rNotesSave">Save my notes</button></section>
    <div class="row"><button class="btn2" data-act="rEdit">Edit</button><button class="btn2" data-act="rDelete">Delete</button></div></main>`, 'food');
};
S.recipeList = () => {
  const r = recipeById(st.recipeId), have = gList().map((i) => nameKey(i.data.name));
  const n = ingredientsToAdd(r.data, st.rPicked, gList().map((i) => i.data.name)).length;
  return shell('Add to my list', 'cart', `<main class="screen"><p style="margin:0">Uncheck what you already have.</p>
    <section class="card">${r.data.ingredients.map((ing, i) => {
      const on = have.includes(nameKey(ing.name));
      return `<button class="kv gpick" data-act="rPick" data-i="${i}" ${on ? 'disabled' : ''} aria-pressed="${!on && st.rPicked.includes(i)}"><span><span class="gbox ${!on && st.rPicked.includes(i) ? 'on' : ''}">${!on && st.rPicked.includes(i) ? icon('check', 20) : ''}</span> <strong>${esc(ing.name)}</strong>${ing.qty ? ` <span class="muted small">${esc(ing.qty)}</span>` : ''}${on ? ' <span class="muted small">already on your list</span>' : ''}</span></button>`;
    }).join('')}</section>
    <button class="btn main" data-act="rListSave" ${n ? '' : 'disabled'}>Add ${n} to my list</button><button class="btn2" data-go="recipe">Cancel</button></main>`, 'recipe');
};
S.recipeAdd = () => {
  const x = st.rDraft;
  const head = { link: 'From a link', photo: 'From a photo', type: 'Type it' }[x.mode];
  let top = '';
  if (x.mode === 'link' && !x.read) top = `<label class="stack"><span class="label">The recipe page's address</span><input class="input" id="rUrl" inputmode="url" placeholder="Paste it here" value="${esc(x.url)}" autocomplete="off"></label>
    <button class="btn main" data-act="rRead">Read the recipe</button>
    <p class="muted small" style="margin:0">Lifehack opens the page and reads the recipe the way most recipe sites publish it. Try “https://recipes.example.com/lemon-bars”, or anything else to see what happens when a page has no recipe.</p>${x.msg ? `<p class="bad">${esc(x.msg)}</p>` : ''}`;
  if (x.mode === 'photo' && !x.read) top = `<div class="row"><button class="btn2" data-act="rPhoto" data-k="camera">${icon('camera', 22)} Take a photo</button><button class="btn2" data-act="rPhoto" data-k="card">Choose a photo</button></div>
    <p class="muted small" style="margin:0">A recipe card, a cookbook page or a magazine. Lifehack reads printed words right on your phone; nothing goes to an outside service. Handwriting usually can't be read: then tap <strong>Just keep the photo</strong>.</p>`;
  const form = x.read ? `${x.mode === 'photo' ? `<div class="note" style="margin:0">Read from the photo. Check each line before you save.${x.photoOnly ? '' : ' <button class="link" data-act="rKeepPhoto">Just keep the photo</button>'}</div>` : ''}
    ${x.mode === 'link' ? `<div class="note" style="margin:0">Read from ${esc(x.host)}. Check it, then Save.</div>` : ''}
    <label class="stack"><span class="label">Title</span><input class="input" data-rf="title" value="${esc(x.title)}" autocomplete="off"></label>
    ${x.photoOnly ? '<p class="muted small" style="margin:0">Kept as a photo, with its title and tags, to read on screen. You can type it in later.</p>' : `<label class="stack"><span class="label">Ingredients, one per line</span><textarea class="input" rows="6" data-rf="ingredients">${esc(x.ingredients)}</textarea></label>
    <label class="stack"><span class="label">Steps, one per line</span><textarea class="input" rows="6" data-rf="steps">${esc(x.steps)}</textarea></label>
    <div class="row"><label class="stack" style="flex:1"><span class="label">Serves</span><input class="input" data-rf="servings" value="${esc(x.servings)}" autocomplete="off"></label><label class="stack" style="flex:1"><span class="label">Time</span><input class="input" data-rf="time" value="${esc(x.time)}" placeholder="1 hr" autocomplete="off"></label></div>`}
    <label class="stack"><span class="label">Tags</span><input class="input" data-rf="tags" value="${esc(x.tags)}" placeholder="For example dessert, cake" autocomplete="off"></label>
    ${x.msg ? `<p class="bad">${esc(x.msg)}</p>` : ''}
    <button class="btn main" data-act="rSave">Save</button>` : '';
  return shell(x.id ? 'Edit recipe' : head, 'book', `<main class="screen">${top}${form}<button class="btn2" data-act="rCancel">Cancel</button></main>`, x.id ? 'recipe' : 'food');
};

// The next 7 days on Today.
function comingUp() {
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDays(TODAY, i);
    // As the app: bills due and holy days count too (Jen, Dec 1).
    for (const it of itemsOn(iso)) if (['event', 'own', 'bday', 'remember', 'anniv', 'car', 'bill', 'holy'].includes(it.kind) && it.status !== 'cancelled') rows.push({ iso, it });
  }
  const label = (iso) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, 1) ? 'Tomorrow' : dayName(iso));
  const count = rows.length ? `${rows.length} item${rows.length === 1 ? '' : 's'} over the next seven days` : 'Nothing over the next seven days';
  const head = `<button class="foldrow" data-act="comingToggle" aria-expanded="${st.comingOpen}"><span><span class="label" style="display:block;margin:0">Coming up</span><strong>${count}</strong></span><span class="chev ${st.comingOpen ? 'up' : ''}">${icon('chevron')}</span></button>`;
  if (!st.comingOpen) return `<section class="card">${head}</section>`;
  return `<section class="card">${head}${rows.slice(0, 8).map(({ iso, it }) => `<button class="evrow ${it.status || ''}" data-go="calendar" data-sel="${iso}">
      <span class="when">${esc(label(iso))}<br>${esc(it.time ? t12(it.time) : 'All day')}</span><span class="what">${esc(it.title)}<div class="muted small" style="font-weight:400">${esc(it.sub)}</div></span>${it.status === 'done' ? '<span class="pill paid">Done</span>' : ''}<span class="chev">${icon('chevron')}</span></button>`).join('')}
    ${rows.length > 8 ? `<p class="muted small">And ${rows.length - 8} more on the calendar.</p>` : ''}
    <div class="row" style="margin-top:0.6rem"><button class="btn2" data-go="calendar">See the month</button><button class="btn2" data-go="add">Add</button></div></section>`;
}

const breaksOn = (iso) => blocksOn(iso, st.dayBreaks, st.blocks);
// "Break 1:00 pm · Lunch 1:00 pm – 1:30 pm · Break 6:15 pm"
const breaksText = (sh, bl) => dayBlocks(sh, bl).map((b) => `${b.label} ${b.len >= 30 ? range12(b.start, b.end) : t12(b.start)}`).join(' · ');
// Today's work: on Today it opens Work; on Work itself it's the same card with no arrow.
function workCard(iso, link = true) {
  if (weekday(iso) === 6) return `<section class="card sabbath">${icon('sunset', 30)}<div><div class="big" style="font-size:var(--text-lg)">Happy Sabbath${st.name ? ', ' + esc(st.name) : ''}!</div><div class="muted">The Sabbath ends at sunset.</div></div></section>`;
  const sh = shiftOn(iso), off = ptoOn(iso), hol = holidayOn(iso), offH = off.reduce((s, u) => s + u.hours, 0);
  if (hol) return `<section class="card workcard"><div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div><div class="title">Company holiday</div><div class="big" style="font-size:var(--text-lg)">${esc(hol.name)}</div><div class="muted">No work, and it doesn't use time off.</div></div></div></section>`;
  if (off.some((u) => u.full)) return `<section class="card workcard"><div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div><div class="title">Time off today</div><div class="big" style="font-size:var(--text-lg)">Enjoy your day!</div><div class="muted">${esc(hrs(offH))} of time off.</div></div></div></section>`;
  if (!sh) return `<section class="card"><div class="title">Off today</div></section>`;
  const blocks = dayBlocks(sh, breaksOn(iso));
  const sun = sunset(iso), sunAt = barPosition(sh, sun);
  const times = blocks.map((b) => `<div class="line"><span>${esc(b.label)}</span><strong>${esc(b.len >= 30 ? range12(b.start, b.end) : t12(b.start))}</strong></div>`).join('');
  return `<${link ? 'button' : 'section'} class="card workcard" ${link ? 'data-go="work" style="text-align:left;font:inherit;color:inherit;cursor:pointer;width:100%"' : ''}>
    <div class="row" style="align-items:center;gap:0.6rem;flex-wrap:nowrap">${icon('briefcase', 28)}<div style="flex:1"><div class="title">${sh.why === 'changed' ? 'Work today (changed)' : 'Work today'}</div>
    <div class="big" style="font-size:var(--text-lg)">${esc(range12(sh.start, sh.end))}</div>${offH ? `<div><span class="pill due">${esc(hrs(offH).replace('hr', 'hour'))} off today</span></div>` : ''}</div>${link ? `<span class="chev">${icon('chevron')}</span>` : ''}</div>
    <div class="shiftbar" aria-hidden="true">${blocks.map((b) => `<span class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" style="left:${b.left.toFixed(2)}%;width:${b.width.toFixed(2)}%"></span>`).join('')}${sunAt != null ? `<span class="sunline" style="left:${sunAt.toFixed(2)}%"></span>` : ''}</div>
    <div class="ticks" aria-hidden="true"><span>${esc(t12(sh.start))}</span><span>${esc(t12(sh.end))}</span></div>
    <div class="blocktimes">${times}</div>
    ${sunAt != null ? `<div class="muted small" style="margin-top:0.4rem"><span class="sunkey" aria-hidden="true"></span> The orange line is sunset.</div>` : ''}
</${link ? 'button' : 'section'}>`;
}

const viewToggle = () => `<div class="row" role="group" aria-label="Show">${[['month', 'Month'], ['week', 'Week']].map(([id, l]) => `<button class="chip" data-act="calView" data-v="${id}" aria-pressed="${st.calView === id}">${l}</button>`).join('')}</div>`;

// One item on a day: Call, Text, Directions and the portal; Done, Moved it, Cancelled.
function itemHtml(it) {
  const c = it.ev ? CONTACTS[it.ev.who] : (it.kind === 'bday' && !it.passed ? CONTACTS[it.who] : null);
  const who2 = it.ev?.who || it.who;
  const when = it.time ? t12(it.time) : 'All day';
  const btn = (act, how, ic, label) => `<button class="btn2 linkbtn" data-act="${act}" data-how="${how}" data-who="${esc(who2)}">${icon(ic, 22)}<span>${label}</span></button>`;
  const links = c ? `<div class="linkgrid">${c.phone ? btn('contact', 'Call', 'phone', 'Call') : ''}${c.phone && c.canText ? btn('contact', 'Text', 'chat', 'Text') : ''}${c.email ? btn('contact', 'Email', 'mail', 'Email') : ''}${it.ev?.where === 'home' ? '' : it.ev?.where === 'other' && it.ev.place ? `<button class="btn2 linkbtn" data-act="directions" data-place="${esc(it.ev.place)}">${icon('pin', 22)}<span>Directions</span></button>` : c.address ? btn('directions', '', 'pin', 'Directions') : ''}</div>
    ${c.portal ? `<button class="btn2 linkbtn portal" data-act="portal" data-who="${esc(who2)}">${icon('globe', 22)}<span>${esc(c.portal.label)}<span class="host">${esc(portalHost(c.portal.url))}</span></span></button>` : ''}` : '';
  const note = it.ev?.note ? `<div class="note" style="margin-top:0">${icon('list', 20)} ${esc(it.ev.note)}</div>` : '';
  const exp = it.ev?.exp?.length ? `<div class="muted">Spent ${usd0(it.ev.exp.reduce((s, x) => s + x.amt, 0))} · ${it.ev.exp.map((x, i) => `${x.cat} ${usd0(x.amt)}${x.env ? ` from ${esc(st.cash.find((e) => e.id === x.env)?.name || 'cash')}` : ''} <button class="link" style="min-height:0;padding:0" data-act="expChange" data-id="${it.ev.id}" data-i="${i}">Change</button> <button class="link" style="min-height:0;padding:0" data-act="expDel" data-id="${it.ev.id}" data-i="${i}">Delete</button>`).join(', ')}</div>${it.ev.exp.some((x) => x.receipt) ? `<button class="link" data-act="receiptView" data-what="${esc(it.title)}">See the receipt</button>` : ''}` : '';
  const remind = it.ev?.remind ? `<div class="muted small">${icon('bell', 18)} Reminder ${esc(it.ev.remind)}</div>` : '';
  let status = '';
  if (it.ev) {
    const id = it.ev.id;
    if (st.moving === id) {
      // A date and time picker, as in the app (Jen, Nov 29).
      status = `<div class="stack"><p class="label" style="margin:0">Move it to</p><div class="stack" style="gap:0.5rem"><input id="movedate" type="date" class="input" value="${it.ev.date}" aria-label="New day"><input id="movetime" type="time" step="300" class="input" value="${esc(it.ev.time || '')}" aria-label="New time"></div>
        <div class="row"><button class="btn" data-act="moveTo" data-id="${id}">Move it</button><button class="btn2" data-act="moveCancel">Cancel</button></div></div>`;
    } else if (it.status === 'planned') {
      // Done, Change and Note side by side, above Call and Text (Jen, Nov 29). Change opens Reschedule and Cancel it.
      status = `<div class="acts3"><button class="btn" data-act="mark" data-s="done" data-id="${id}">Done</button><button class="btn2" data-act="itemChange" data-id="${id}" aria-expanded="${st.changing === id}">Change</button><button class="btn2" data-act="note" data-id="${id}">Note</button></div>
        ${st.changing === id ? `<div class="acts3 wrap"><button class="btn2" data-act="moveStart" data-id="${id}">Re&shy;schedule</button><button class="btn2" data-act="mark" data-s="cancelled" data-id="${id}">Cancel it</button><button class="btn2" data-act="editDetails">Edit details</button></div>` : ''}`;
    } else {
      status = `<div><span class="pill ${it.status === 'done' ? 'paid' : 'due'}">${it.status === 'done' ? 'Done' : 'Cancelled'}</span> <button class="link" data-act="mark" data-s="planned" data-id="${id}">Undo</button></div>`;
    }
  }
  if (it.kind === 'work') return workItemHtml(it);
  if (it.kind === 'own') return ownItemHtml(it);
  if (it.kind === 'car') return it.carRow;
  if (it.kind === 'holy') return `<div class="item"><div class="when">Holy day</div><div class="what">${esc(it.title)}</div><div class="muted">${esc(it.sub)}</div>${/-(tabernacles|lgd)$/.test(it.hid) ? `<button class="btn2" style="margin-top:0.4rem" data-act="feastLog" data-y="${esc(it.hid.slice(0, 4))}" data-d="${esc(it.iso)}" data-back="calendar">+ Log Feast expense</button><button class="btn2" style="margin-top:0.4rem" data-act="fDayOpen" data-y="${esc(it.hid.slice(0, 4))}" data-d="${esc(it.iso)}">Open this day’s plan</button>` : `<button class="btn2" style="margin-top:0.4rem" data-act="texpOpen" data-h="${esc(it.hid)}">+ Second tithe expense</button>`}</div>`;
  // Nothing on the calendar she can't change (Jen, Nov 29): bills, birthdays and desserts too.
  const more = it.ev && !it.rem ? `<button class="link" style="align-self:flex-start;min-height:2.6rem" data-act="expense" data-id="${it.ev.id}">+ Add an expense</button>`
    : it.bill ? `<button class="btn2" data-act="billEdit" data-id="${it.bill.id}">Change</button>`
    : it.kind === 'anniv' ? `<button class="btn2" data-act="annivOpen" data-i="${it.ai}">${it.passed ? 'Open' : 'Gifts and Change'}</button>`
    : it.kind === 'bday' || it.kind === 'remember' ? `<button class="btn2" data-act="bdayOpen" data-i="${it.bi}">${it.passed || it.kind === 'remember' ? 'Open' : 'Gifts and Change'}</button>`
    : it.del ? `<button class="btn2" data-act="delRemove" data-i="${st.deliveries.indexOf(it.del)}">Remove</button>` : '';
  return `<div class="item"><div class="when">${esc(when)}</div><div class="what" style="${it.status === 'cancelled' ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(it.title)}</div><div class="muted">${esc(it.sub)}${it.ev?.repeat ? ' · ' + esc(it.ev.repeat) : ''}</div>${c?.office ? `<div class="muted">${esc(c.office)} · ${esc(c.sub)}</div>` : ''}${remind}${note}${exp}${status}${links}${more}</div>`;
}

// Work on the calendar (Jen, Nov 29): tap it for Take time off or Edit schedule, both on Work's screens.
function workItemHtml(it) {
  const open = st.workTap === it.iso, hol = it.sub === 'Company holiday';
  const first = hol ? '' : it.title === 'Time off' ? `<button class="btn" data-go="timeoff">Change time off</button>` : `<button class="btn" data-act="ptoStart" data-d="${it.iso}">Take time off</button>`;
  const acts = open ? `<div class="acts">${first}<button class="btn2" data-act="workEdit" data-d="${it.iso}">Edit schedule</button><button class="btn2" data-act="workTap" data-d="">Close</button></div>` : '';
  return `<div class="item"><button class="tapline" data-act="workTap" data-d="${open ? '' : it.iso}" aria-expanded="${open}"><span><span class="when">${esc(it.time ? t12(it.time) : 'All day')}</span><span class="what">${esc(it.title)}</span><span class="muted">${esc(it.sub)}</span></span><span class="chev">${icon('chevron')}</span></button>${acts}</div>`;
}

// Something she added herself, like Trash day (Jen, Nov 29: she should never have something she
// can't change). The same buttons as every calendar item, as in the app: Done, Change and Note;
// Change opens Reschedule, Cancel it and Edit details, and on a repeating one Stop repeating
// (this day and after; the days before stay). Cancel it takes just that day off, with Undo.
function ownItemHtml(it) {
  const o = it.own, repeats = o.rule.freq !== 'once', key = `${o.id}@${it.iso}`, done = (o.done || []).includes(it.iso);
  let acts;
  if (done) acts = `<div><span class="pill paid">Done</span> <button class="link" data-act="ownDone" data-id="${o.id}" data-d="${it.iso}">Undo</button></div>`;
  else if (st.moving === key) acts = `<div class="stack"><p class="label" style="margin:0">Move it to</p><div class="stack" style="gap:0.5rem"><input id="movedate" type="date" class="input" value="${it.iso}" aria-label="New day"><input id="movetime" type="time" step="300" class="input" value="${esc(o.time || '')}" aria-label="New time"></div>
      ${repeats ? '<p class="small muted" style="margin:0">Only this one moves. The rest stay as they are.</p>' : ''}
      <div class="row"><button class="btn" data-act="ownMove" data-id="${o.id}" data-d="${it.iso}">Move it</button><button class="btn2" data-act="moveCancel">Cancel</button></div></div>`;
  else acts = `<div class="acts3"><button class="btn" data-act="ownDone" data-id="${o.id}" data-d="${it.iso}">Done</button><button class="btn2" data-act="itemChange" data-id="${key}" aria-expanded="${st.changing === key}">Change</button><button class="btn2" data-act="note">Note</button></div>
      ${st.changing === key ? `<div class="acts3 wrap"><button class="btn2" data-act="moveStart" data-id="${key}">Re&shy;schedule</button><button class="btn2" data-act="ownSkip" data-id="${o.id}" data-d="${it.iso}">Cancel it</button><button class="btn2" data-act="editDetails">Edit details</button></div>
      ${repeats ? `<button class="btn2" data-act="ownStop" data-id="${o.id}" data-d="${it.iso}">Stop repeating</button>` : ''}` : ''}`;
  return `<div class="item"><div class="when">${esc(it.time ? t12(it.time) : 'All day')}</div><div class="what">${esc(it.title)}</div><div class="muted">${esc(it.sub)}</div>${acts}</div>`;
}

// The week, Sunday to Saturday like the month grid, with work hours on each day.
function weekHtml() {
  const days = weekOf(st.sel);
  const rows = days.map((iso) => {
    const items = itemsOn(iso), work = items.find((x) => x.kind === 'work'), rest = items.filter((x) => x.kind !== 'work');
    // As the app (Jen, Dec 1): "Work 11:00 am – 8:00 pm", Yesterday / Today / Tomorrow before the
    // day, and "Repeats" under a repeating item.
    const lbl = iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : iso === addDays(TODAY, 1) ? 'Tomorrow' : '';
    const sh = shiftOn(iso), workLine = !work ? '' : work.time ? `Work ${range12(sh.start, sh.end)}${work.sub.includes(' · ') ? ' · ' + work.sub.split(' · ')[1] : ''}` : `${work.title} · ${work.sub}`;
    const what = (it) => (it.kind === 'event' ? `${it.title} · ${it.sub}` : it.title);
    const under = (it) => (it.kind === 'own' ? 'Repeats' : it.kind === 'event' ? '' : it.sub);
    return `<section class="card ${iso === TODAY ? 'weekday today' : 'weekday'}"><div class="wkhead"><div><strong>${esc(lbl ? lbl + ' · ' + dayName(iso) : dayName(iso))}</strong>
        ${work ? `<button class="link muted small" style="min-height:0;padding:0;text-align:left" data-act="weekWork" data-d="${iso}">${esc(workLine)}</button>` : ''}</div><button class="btn2 wkadd" data-go="add" aria-label="Add on ${esc(longDate(iso))}">${icon('plus', 22)}</button></div>
      ${rest.length ? rest.map((it) => `<button class="evrow ${it.status || ''}" data-act="weekOpen" data-d="${iso}"><span class="when">${esc(it.time ? t12(it.time) : 'All day')}</span><span class="what">${esc(what(it))}${under(it) ? `<div class="muted small" style="font-weight:400">${esc(under(it))}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted small" style="margin:0.3rem 0 0">Nothing</p>'}</section>`;
  }).join('');
  return shell('Calendar', 'calendar', `<main class="screen">${viewToggle()}
    <section class="card"><div class="monthnav"><button class="btn2" data-act="weekNav" data-d="-7" aria-label="Previous week">${icon('back')}</button><h2>${esc(dayName(days[0]).slice(4, 9))} – ${esc(dayName(days[6]).slice(4, 9))}</h2><button class="btn2" data-act="weekNav" data-d="7" aria-label="Next week">${icon('chevron')}</button></div>
      ${days.includes(TODAY) ? '' : `<button class="btn2" style="width:100%;margin-top:0.6rem" data-act="weekNav" data-d="${daysBetween(days[0], weekStart(TODAY))}">Back to this week</button>`}</section>
    ${rows}</main>`);
}

// Month dots, coloured by kind. A day shows one dot for each kind it has.
// Remembering (Jen, Dec 3) is a soft gray dot, and in the key only once someone has passed away.
const DOT_KINDS = [{ id: 'appt', label: 'Appointment' }, { id: 'rem', label: 'Reminder' }, { id: 'bill', label: 'Bill' }, { id: 'bday', label: 'Birthday' }, { id: 'anniv', label: 'Anniversary' }, { id: 'remember', label: 'Remembering' }, { id: 'holy', label: 'Holy day' }];
const DOT_OF = { car: 'rem', event: 'appt', own: 'rem', dessert: 'appt', bill: 'bill', bday: 'bday', anniv: 'anniv', remember: 'remember', holy: 'holy' };
// Anniversary (M2) is in the key once she has one.
const dotKeyKinds = () => DOT_KINDS.filter((k) => (k.id !== 'remember' || st.birthdays.some((b) => b.died)) && (k.id !== 'anniv' || st.anniversaries.length));
S.calendar = () => {
  if (st.calView === 'week') return weekHtml();
  const [y, m] = st.calMonth.split('-').map(Number);
  const first = `${st.calMonth}-01`, pad = weekday(first), n = daysInMonth(y, m);
  const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="dow">${d.slice(0, 2)}</div>`);
  for (let i = 0; i < pad; i++) cells.push('<span class="blank"></span>');
  for (let d = 1; d <= n; d++) {
    const iso = toISO(y, m, d), kinds = DOT_KINDS.filter((k) => itemsOn(iso).some((x) => (x.rem ? 'rem' : DOT_OF[x.kind]) === k.id));
    cells.push(`<button class="${iso === TODAY ? 'today' : ''}" aria-pressed="${iso === st.sel}" data-act="pickDay" data-d="${iso}" aria-label="${esc(longDate(iso))}${kinds.length ? ': ' + kinds.map((k) => k.label.toLowerCase()).join(', ') : ''}">${d}<span class="dots3">${kinds.map((k) => `<span class="dot ${k.id}"></span>`).join('') || '<span class="dot" style="visibility:hidden"></span>'}</span></button>`);
  }
  const monthName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const items = itemsOn(st.sel).map(itemHtml).join('') || '<p class="muted">Nothing on this day.</p>';
  return shell('Calendar', 'calendar', `<main class="screen">${viewToggle()}
    <section class="card stack">
      <div class="monthnav"><button class="btn2" data-act="month" data-d="-1" aria-label="Previous month">${icon('back')}</button>
        <h2>${esc(monthName)}</h2><button class="btn2" data-act="month" data-d="1" aria-label="Next month">${icon('chevron')}</button></div>
      <div class="month">${cells.join('')}</div>
      <div class="dotkey">${dotKeyKinds().map((k) => `<span><span class="dot ${k.id}"></span>${esc(k.label)}</span>`).join('')}</div></section>
    <section class="card" id="dayList"><div class="row" style="align-items:center;flex-wrap:nowrap"><h2 style="margin:0">${esc(longDate(st.sel))}</h2>${st.dayNoteOpen ? '' : `<button class="btn2" style="flex:0;white-space:nowrap" data-act="dayNote">${st.dayNotes?.[st.sel] ? 'Change note' : '+ Day note'}</button>`}</div>
      ${st.dayNoteOpen ? `<div class="stack" style="margin:0.5rem 0"><textarea id="dayNoteIn" class="input" rows="2" placeholder="For example Church potluck: bring the pecan pie">${esc(st.dayNotes?.[st.sel] || '')}</textarea><div class="row"><button class="btn" data-act="dayNoteSave">Save</button><button class="btn2" data-act="dayNoteCancel">Cancel</button></div></div>`
        : st.dayNotes?.[st.sel] ? `<div class="note">${icon('list', 20)} ${esc(st.dayNotes[st.sel])}</div>` : ''}${items}</section>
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
    body = `<div class="typetiles">${TYPES.map((t) => `<button class="tile ${t.tint}" data-act="${t.act || 'addType'}" data-t="${esc(t.name)}">${icon(t.ic, 32)}${esc(t.name)}</button>`).join('')}</div>`;
  } else if (a.step === 1) {
    if (a.type === 'Reminder') {
      body = `<label class="stack"><span class="label">What is it?</span><input id="ownTitle" class="input" value="${esc(a.title || '')}" placeholder="Trash day, Call Beth…"></label>
        <p class="muted small">You type it once. After that it's a choice in the list.</p>
        <span class="label">How often?</span><div class="chips">${['One time', 'Every week', 'Every 2 weeks', 'Every month'].map((r) => `<button class="chip" data-act="ownRepeat" data-r="${r}" aria-pressed="${a.repeat === r}">${r}</button>`).join('')}</div>
        <button class="btn main" data-act="ownNext">Next</button>`;
    } else {
      const kind = a.type === 'Dessert delivered' ? 'Family' : a.type;
      const who = Object.entries(CONTACTS).filter(([, c]) => c.kind === kind).sort((x, y) => y[1].uses - x[1].uses);
      body = `<div class="stack">${who.map(([n, c]) => `<button class="icard" data-act="addWho" data-w="${esc(n)}">${icon('phone', 26)}<div class="body"><div class="title">${esc(n)}</div><div class="muted">${esc(pSub(n, c))}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
        <button class="btn2" data-act="newContact" data-from="add">+ Someone new</button></div><p class="muted small">Most used first.</p>`;
    }
  } else if (a.step === 2) {
    const c = CONTACTS[a.who];
    const reasons = a.type === 'Dessert delivered' ? DESSERTS : a.car ? CAR_WHATS.filter((w) => w !== 'Other') : TYPES.find((t) => t.name === a.type).reasons;
    body = `${c?.last && a.type !== 'Dessert delivered' && !a.car ? `<button class="btn main" data-act="same">Same as last time: ${esc(c.last.reason)}, ${esc(t12(c.last.time))}</button><p class="muted" style="text-align:center">or pick</p>` : ''}
      <div class="chips">${reasons.map((r) => `<button class="chip" data-act="addReason" data-r="${esc(r)}" aria-pressed="${a.reason === r}">${esc(r)}</button>`).join('')}</div>
      ${a.askWhere ? `<p class="label" style="margin:0.4rem 0 0">Where?</p><div class="chips">${WHERE.map(([v, l]) => `<button class="chip" data-act="addWhere" data-v="${v}" aria-pressed="${a.where === v}">${l}</button>`).join('')}</div>
        ${a.where === 'other' ? `<label class="stack"><span class="label">Where are you meeting?</span><input class="input" id="addPlace" value="${esc(a.place || '')}" placeholder="For example Cracker Barrel, Ooltewah"></label><button class="btn main" data-act="addPlaceNext">Next</button>` : ''}` : ''}`;
  } else if (a.step === 3) {
    // A date picker (Jen, Nov 29), with Today and Tomorrow one tap away.
    // A dessert was taken already: today or a day before (as the app).
    const past = a.type === 'Dessert delivered';
    body = `<div class="chips">${(past ? [[TODAY, 'Today'], [addDays(TODAY, -1), 'Yesterday']] : [[TODAY, 'Today'], [addDays(TODAY, 1), 'Tomorrow']]).map(([d, l]) => `<button class="chip" data-act="addDay" data-d="${d}" aria-pressed="${a.day === d}">${l}</button>`).join('')}</div>
      <label class="stack"><span class="label">Or pick a day</span><input class="input" type="date" id="addDate" ${past ? `max="${TODAY}"` : `min="${TODAY}"`} value="${esc(a.day || '')}"></label>
      <button class="btn main" data-act="addDayPick">Next</button>`;
  } else if (a.step === 4) {
    body = `<p class="label" style="margin:0">Does it repeat?</p><div class="chips">${["Doesn't repeat", 'Every 3 months', 'Every 6 months', 'Every year'].map((r) => `<button class="chip" data-act="addRepeat" data-r="${r}" aria-pressed="${(a.series || "Doesn't repeat") === r}">${r}</button>`).join('')}</div>
      <label class="stack" style="margin-top:0.4rem"><span class="label">What time?</span><input class="input" type="time" step="300" id="addTimeIn" value="${esc(a.time || CONTACTS[a.who]?.last?.time || '09:00')}"></label>
      <button class="btn main" data-act="addTimeSave">Save</button>`;
  } else {
    body = `<section class="card empty">${icon('calendar', 44)}<h2>Saved</h2><p><strong>${esc(a.summary)}</strong></p><p>${esc(a.when)}</p>
      ${(() => { const rep = a.type === 'Reminder' ? (a.repeat && a.repeat !== 'One time' ? a.repeat + '. ' : '') : a.series && a.series !== "Doesn't repeat" ? a.series + '. ' : '';
        const rem = ['Reminder', 'Dessert delivered'].includes(a.type) || a.home ? '' : 'Reminder: the day before.';
        return rep || rem ? `<p class="muted">${esc(rep + rem)}</p>` : ''; })()}
      </section>
      ${carLinkAskHtml(carIo)}
      ${a.type === 'Dessert delivered' ? '<button class="btn main" data-go="desserts">See it in Desserts</button>' : '<button class="btn main" data-act="seeIt">See it on the calendar</button>'}<button class="btn2" data-act="addAgain">Add something else</button>`;
  }
  const summary = a.step > 0 && a.step < 5 ? `<p class="muted">${esc([a.car ? 'For ' + (st.cars.find((c) => c.id === a.car)?.data.name || 'your car') : a.type, a.who, a.reason, a.day && dayName(a.day)].filter(Boolean).join(' · '))}</p>` : '';
  return shell('Add', 'plus', `<main class="screen">${a.step < 5 ? `<p class="step">Step ${a.step + 1} of 5</p><h2>${steps[a.step]}</h2>` : ''}${summary}${body}${back}</main>`);
};

// Work (Jen, Nov 29): what she uses most is on top. A slim bar for this week's start (a dropdown),
// today's work, then tiles: Breaks and lunch (daily), This week's times, Time off, Sunset almanac,
// Your schedules (set once).
const presetText = (p) => `${range12(p.start, p.end)} · ${daysText(workDays(p))}`;
const md = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
// Short day names for the week bar: "M–Th", "F", "M, W".
const SHORT_DAY = ['Su', 'M', 'Tu', 'W', 'Th', 'F', 'Sa'];
function shortDays(days) {
  const runs = [];
  for (const d of [...days].sort()) { const r = runs[runs.length - 1]; if (r && d === r[r.length - 1] + 1) r.push(d); else runs.push([d]); }
  return runs.map((r) => (r.length >= 3 ? `${SHORT_DAY[r[0]]}–${SHORT_DAY[r[r.length - 1]]}` : r.map((d) => SHORT_DAY[d]).join(', '))).join(', ');
}
const weekDays = () => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(weekStart(TODAY), i));
S.work = () => {
  const wk = weekStart(TODAY), tpl = PRESETS.find((p) => p.id === st.weekTpl) || PRESETS[0];
  // Each set of hours this week, with its days in front, one line each: "M–Th 11:00 am – 8:00 pm",
  // "F 7:00 am – 3:30 pm" (a Winter Friday, or a changed day, shows its own hours; no tags).
  const byHours = [];
  for (const d of weekDays()) { const sh = shiftOn(d); if (!sh) continue; const k = sh.start + sh.end; const g = byHours.find((x) => x.k === k); if (g) g.days.push(weekday(d)); else byHours.push({ k, sh, days: [weekday(d)] }); }
  const lines = byHours.map((g) => `<span style="display:flex;gap:0.6rem;white-space:nowrap"><span style="min-width:2.6rem">${esc(shortDays(g.days))}</span><strong>${esc(range12(g.sh.start, g.sh.end))}</strong></span>`).join('');
  const bar = `<section class="card weekbar"><button class="foldrow" data-act="workWeekBar" aria-expanded="${st.weekOpen}"><span class="stack" style="gap:0.25rem"><span class="label" style="margin:0">This week (${md(wk)}–${md(addDays(wk, 6))})</span>${lines || '<span>Off all week</span>'}</span><span class="chev ${st.weekOpen ? 'up' : ''}">${icon('chevron')}</span></button>
    ${st.weekOpen ? `<div class="stack" style="margin-top:0.5rem"><p class="label" style="margin:0">Which start this week?</p>${PRESETS.map((p) => `<button class="chip" data-act="week" data-id="${p.id}" aria-pressed="${st.weekTpl === p.id}">${esc(presetText(p))}</button>`).join('')}</div>` : ''}</section>`;
  const sh = shiftOn(TODAY), changed = weekDays().filter((d) => (st.overrides || {})[d]).length;
  const sm = ptoSummary(), fri = addDays(TODAY, (5 - weekday(TODAY) + 7) % 7);
  const tile = (to, ic, title, sub, wide) => `<button class="tile ${wide ? 't-teal' : 't-green'}" data-go="${to}" ${wide ? 'style="grid-column:1/-1"' : ''}>${icon(ic, 30)}<span>${title}</span><span class="small">${sub}</span></button>`;
  return shell('Work', 'briefcase', `<main class="screen">
    ${bar}
    ${winterAsk()}
    ${workCard(TODAY, false)}
    <div class="tiles worktiles">
      ${tile('workBreaks', 'cup', 'Breaks and lunch', sh ? 'Change today’s, or see the week' : 'See the week', true)}
      ${tile('workWeek', 'clock', 'This week’s times', changed ? `${changed} day${changed === 1 ? '' : 's'} changed` : 'Change a day')}
      ${tile('timeoff', 'calendar', 'Time off', `${esc(hrs(sm.now))} now`)}
      ${tile('workSun', 'sunset', 'Sunset almanac', `Fri ${esc(t12(sunset(fri)))}`)}
      ${tile('workPresets', 'gear', 'Your schedules', `${PRESETS.length} schedules`)}
    </div>
  </main>`, 'more');
};

// Breaks and lunch, one day at a time (Jen, Nov 29). Type a time, or drag it along the bar
// (5-minute steps). A day she hasn't changed uses the day before's.
S.workBreaks = () => {
  const wk = viewWkP(), thisWk = weekStart(TODAY), days = wkDays(wk).filter((d) => shiftOn(d));
  const nav = `<section class="card stack">${wkNavHtml(wk, thisWk, { set: !!st.pWeeks[wk] })}</section>`;
  if (!days.length) return shell('Breaks and lunch', 'cup', `<main class="screen">${nav}<section class="card"><p style="margin:0">${wk === thisWk ? 'No work this week, so no breaks to set. Pick this week\'s schedule on Work first.' : 'No work that week, so no breaks to set.'}</p></section></main>`, 'work');
  const day = days.includes(st.brDay) ? st.brDay : days.includes(TODAY) ? TODAY : days[0];
  const sh = shiftOn(day), bl = breaksOn(day), placed = dayBlocks(sh, bl), span = hhmmToMinutes(sh.end) - hhmmToMinutes(sh.start);
  const from = st.dayBreaks[day] ? null : Object.keys(st.dayBreaks).filter((d) => d < day).sort().pop();
  const rows = bl.map((b, i) => { const at = placed.find((x) => x.kind === b.kind);
    return `<div class="kv" style="align-items:center"><strong>${esc(b.label)}</strong><span class="row" style="flex:0 0 auto;flex-wrap:nowrap;gap:0.4rem">
      <input class="input" type="time" step="300" data-bt="${i}" data-day="${day}" value="${at ? at.start : ''}" aria-label="${esc(b.label)} starts" style="width:7.4rem;padding:0 0.4rem;font-size:var(--text)" >
      <select class="input" data-bl="${i}" data-day="${day}" aria-label="How long" style="width:5.6rem;padding:0 0.3rem;font-size:var(--text)" >${[5, 10, 15, 20, 30, 45, 60].map((m) => `<option value="${m}" ${b.len === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></span></div>`; }).join('');
  const week = days.map((d) => `<button class="evrow" data-act="brDay" data-d="${d}" ${d === day ? 'style="background:var(--accent-soft)"' : ''}><span class="when">${esc(DAY_SHORT[weekday(d)])} ${md(d)}</span><span class="what" style="font-weight:400">${esc(breaksText(shiftOn(d), breaksOn(d)))}${st.dayBreaks[d] ? '' : ' <span class="muted small">(same as before)</span>'}</span></button>`).join('');
  return shell('Breaks and lunch', 'cup', `<main class="screen">${nav}
    <div class="chips">${days.map((d) => `<button class="chip" data-act="brDay" data-d="${d}" aria-pressed="${d === day}">${d === TODAY ? 'Today' : esc(DAY_SHORT[weekday(d)]) + ' ' + md(d)}</button>`).join('')}</div>
    <section class="card"><p class="label">${esc(shortDate(day))} · ${esc(range12(sh.start, sh.end))}</p>
      <div class="dragbar" data-span="${span}" data-day="${day}">${placed.map((b) => { const i = bl.findIndex((x) => x.kind === b.kind); return `<button class="blk ${b.kind === 'lunch' ? 'lunch' : ''}" data-drag="${i}" style="left:${(b.left + b.width / 2).toFixed(2)}%" aria-label="${esc(b.label)} at ${esc(t12(b.start))}"><span>${esc(b.label)}</span></button>`; }).join('')}</div>
      <div class="ticks" aria-hidden="true"><span>${esc(t12(sh.start))}</span><span>${esc(t12(sh.end))}</span></div>
      ${rows}
      <p class="muted small" style="margin:0.5rem 0 0">Type a time, or drag one along the bar. ${from ? `Using ${esc(DAY_SHORT[weekday(from)])}’s times until you change one.` : 'Only this day changes.'}</p></section>
    <section class="card"><p class="label">${esc(wkName(wk, thisWk))}</p>${week}</section>
  </main>`, 'work');
};
// The week This week's times and Breaks and lunch show (Jen, Dec 1): this one, or up to 8 ahead.
const viewWkP = () => wkClamp(st.wkAt, weekStart(TODAY));

// This week's times: each day, and Change for that day only (a schedule, or her own hours).
S.workWeek = () => {
  const wk = viewWkP(), thisWk = weekStart(TODAY);
  // Up to 8 weeks ahead (Jen, Dec 1): the arrows, Set, and which schedule that week starts.
  const top = `<section class="card stack">${wkNavHtml(wk, thisWk, { set: !!st.pWeeks[wk] })}${wkPickHtml(wk, thisWk, PRESETS.map((p) => ({ id: p.id, text: presetText(p) })), st.pWeeks[wk] || st.weekTpl)}</section>`;
  const days = wkDays(wk).map((d) => {
    const sh = shiftOn(d), off = ptoOn(d), hol = holidayOn(d), full = off.some((u) => u.full);
    const hours = hol ? esc(hol.name) : full ? 'Time off' : sh ? esc(range12(sh.start, sh.end)) : 'Off';
    const pills = hol || full ? '' : wkPills(sh, off.length ? hrs(off.reduce((s, u) => s + u.hours, 0)) : '');
    return `<button class="evrow" data-act="changeDay" data-d="${d === st.changeDay ? '' : d}" ${d === st.changeDay ? 'style="background:var(--accent-soft)"' : ''} aria-label="Change ${esc(longDate(d))}"><span class="when" style="width:3rem;${d === TODAY ? 'color:var(--accent)' : ''}">${esc(DAY_SHORT[weekday(d)])}</span><span class="what" style="font-weight:400">${hours}${pills}</span><span class="muted">${icon('edit', 20)}</span></button>`;
  }).join('');
  const cd = st.changeDay, cur = cd && (st.overrides || {})[cd], h = st.hoursDraft || {};
  const change = cd ? `<section class="card stack" id="changeday"><h2>${esc(longDate(cd))}</h2><p class="muted" style="margin:0">This day only. The rest of the week stays.</p>
    <div class="stack">${PRESETS.map((p) => `<button class="chip" data-act="dayTo" data-id="${p.id}" aria-pressed="${cur === p.id}">${esc(range12(p.start, p.end))}</button>`).join('')}</div>
    <p class="label" style="margin:0">Or type the hours</p>
    <div class="row" style="flex-wrap:nowrap"><label class="stack" style="gap:0.2rem"><span class="small">Starts</span><input class="input" type="time" step="300" id="hStart" value="${esc(h.start || shiftOn(cd)?.start || '')}"></label>
      <label class="stack" style="gap:0.2rem"><span class="small">Ends</span><input class="input" type="time" step="300" id="hEnd" value="${esc(h.end || shiftOn(cd)?.end || '')}"></label></div>
    <button class="btn" data-act="hoursSave">Save these hours</button>
    ${cur ? `<button class="link" data-act="dayTo" data-id="">Use the week’s schedule</button>` : ''}
    <div class="row"><button class="btn2" data-act="ptoStart" data-d="${cd}">Time off this day</button><button class="btn2" data-act="changeDay" data-d="">Cancel</button></div></section>` : '';
  return shell('This week’s times', 'clock', `<main class="screen">${top}${change}<section class="card">${days}</section><p class="muted small" style="margin:0">Tap a day to change it. Only that day changes.</p></main>`, 'work');
};

// Sunset almanac, with Winter Fridays.
S.workSun = () => {
  const early = earliestTemplate(PRESETS);
  const alm = almanac(TODAY, 8, { sunsetFor: sunset, bufferMinutes: BUFFER, holyEves: holyDaysBetween(TODAY, addDays(TODAY, 70)) }).map((r) => `<div class="kv"><span>${esc(r.what === 'Friday' ? dayName(r.date) : r.what)}${r.what === 'Friday' ? '' : `<br><span class="muted small">${esc(dayName(r.date))}</span>`}</span><span style="text-align:right"><strong>Sunset ${esc(t12(r.sunset))}</strong><br><span class="muted small">Stop by ${esc(t12(r.stopBy))}</span></span></div>`).join('');
  return shell('Sunset almanac', 'sunset', `<main class="screen">
    <section class="card"><p class="muted small" style="margin-top:0">Sunset at home, and your stop time (${BUFFER} min before).</p>${alm}</section>
    <section class="card stack"><p class="label">Winter Fridays</p>
      <p style="margin:0">${st.winterFridays ? `On. Fridays use your earliest schedule (${esc(range12(early.start, early.end))}).` : 'Off. Fridays use the week’s schedule.'} Lifehack asks when sunset gets early, and again in spring.</p>
      <button class="btn2" data-act="winter" data-v="${st.winterFridays ? 'spring' : 'yes'}">${st.winterFridays ? 'Turn off now' : 'Turn on now'}</button></section>
  </main>`, 'work');
};

// Your schedules: set once.
S.workPresets = () => shell('Your schedules', 'gear', `<main class="screen">
  ${PRESETS.map((p) => `<button class="icard" data-act="editPreset" data-id="${p.id}">${icon('briefcase', 26)}<div class="body"><div class="title">${esc(p.name)}</div><div class="muted">${esc(presetText(p))}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}
  <button class="btn2" data-act="addPreset">${icon('plus', 24)} Add a schedule</button></main>`, 'work');

// One work schedule (the app's preset screen): start, end and days.
S.preset = () => {
  const p = PRESETS.find((x) => x.id === st.editPreset) || PRESETS[0];
  return shell(p.name, 'briefcase', `<main class="screen">
    <label class="stack"><span class="label">Starts at</span><input class="input" type="time" step="300" value="${esc(p.start || '')}"></label>
    <label class="stack"><span class="label">Ends at</span><input class="input" type="time" step="300" value="${esc(p.end || '')}"></label>
    <section class="card stack"><p class="label">Which days?</p>
      <div class="days7">${[0, 1, 2, 3, 4, 5, 6].map((d) => `<button class="chip" data-act="presetDay" data-d="${d}" aria-pressed="${workDays(p).includes(d)}">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]}</button>`).join('')}</div>
      <div><strong>${esc(daysText(workDays(p)))}</strong></div></section>
    <button class="btn main" data-go="workPresets">Done</button>
    <button class="btn2" data-act="deletePreset">Delete this schedule</button>
  </main>`, 'workPresets');
};

// ---------- Work → Time off (Fix 25) ----------
S.timeoff = () => {
  const sm = ptoSummary(), f = sm.feast, s = st.pto.setup;
  const groups = {};
  for (const u of st.pto.used) (groups[u.groupId] ||= []).push(u);
  const groupRow = (list) => {
    const first = list[0].date, last = list[list.length - 1].date, h = list.reduce((a, u) => a + u.hours, 0), done = last <= TODAY;
    const label = list[0].holyDayId ? holyDayById(list[0].holyDayId)?.name : '';
    return `<div class="billrow"><div class="body"><div class="title">${done ? '✓ ' : ''}${esc(first === last ? dayName(first) : `${dayName(first)} – ${dayName(last).slice(4)}`)}</div><div class="muted">${label ? esc(label) + ' · ' : ''}${list.length} work day${list.length === 1 ? '' : 's'} · ${esc(hrs(h))}${list.length === 1 && !list[0].full ? ' (some hours)' : ''}</div><div><span class="pill ${done ? 'paid' : 'due'}">${done ? 'Taken' : 'Planned'}</span></div></div>
      <button class="btn2" data-act="ptoDelete" data-g="${list[0].groupId}">Delete</button></div>`;
  };
  const sorted = Object.values(groups).map((l) => l.sort((a, b) => a.date.localeCompare(b.date))).sort((a, b) => a[0].date.localeCompare(b[0].date));
  // Planned: soonest first. Taken: folded away under one bar, most recent first.
  const planned = sorted.filter((l) => l[l.length - 1].date > TODAY), taken = sorted.filter((l) => l[l.length - 1].date <= TODAY).reverse();
  const detail = st.ptoDetail ? `<section class="card"><p class="label">${st.ptoDetail === 'feast' ? 'Up to the Feast' : 'Up to today'}</p>${ledger(s, { pay: PTO_PAY, used: st.pto.used, to: st.ptoDetail === 'feast' ? addDays(f.firstDay, -1) : TODAY }).map((r) => `<div class="kv"><span>${esc(dayName(r.date))}<br><span class="muted small">${{ start: 'What you had', accrual: s.method === 'paycheck' ? 'Paycheck' : 'Built up', yearEnd: 'Dec 31: unused time off goes away', used: 'Time off' }[r.kind]}</span></span><span style="text-align:right"><strong>${r.kind === 'start' ? '' : r.hours > 0 ? '+' : '−'}${esc(hrs(Math.abs(r.hours)))}</strong><br><span class="muted small">${esc(hrs(r.balance))}</span></span></div>`).join('')}
    <button class="btn2" data-act="ptoDetail" data-k="">Close</button></section>` : '';
  return shell('Time off', 'calendar', `<main class="screen">
    <button class="btn main" data-act="ptoStart">${icon('plus', 24)} Add time off</button>
    <section class="card stack"><button class="foldrow" data-act="ptoDetail" data-k="now"><span><span class="label" style="display:block;margin:0">Available hours</span><span class="big">${esc(hrs(sm.now))} now</span></span><span class="chev">${icon('chevron')}</span></button>
      <div class="kv"><span>After your planned days</span><strong>${esc(hrs(sm.afterPlanned))}</strong></div>
      <button class="foldrow" data-act="ptoDetail" data-k="feast" style="border-top:1px solid var(--line)"><span><strong>By the Feast (${esc(dayName(f.firstDay))}): ${esc(hrs(f.before))}</strong>
        <div class="muted">${f.planned ? `Feast time off: ${f.workDays} work days · ${esc(hrs(f.uses))}. Left after: ${esc(hrs(f.left))}.` : `The Feast has ${f.workDays} work days (${esc(hrs(f.uses))}).`}</div>
        ${f.short ? `<div class="note" style="margin:0.4rem 0 0">${esc(hrs(f.short))} short.</div>` : ''}${f.estimated ? '<div class="muted small">Feast dates estimated until COGWA publishes them.</div>' : ''}</span><span class="chev">${icon('chevron')}</span></button></section>
    ${detail}
    <section class="card"><p class="label">Planned</p>${planned.length ? planned.map(groupRow).join('') : '<p class="muted">None planned.</p>'}<p class="muted small">Nothing comes off your hours until the day arrives.</p></section>
    ${taken.length ? `<section class="card"><button class="foldrow" data-act="takenToggle" aria-expanded="${!!st.takenOpen}"><span><span class="label" style="display:block;margin:0">Taken</span><strong>${taken.length} time${taken.length === 1 ? '' : 's'} · ${esc(hrs(taken.flat().reduce((a, u) => a + u.hours, 0)))}</strong></span><span class="chev ${st.takenOpen ? 'up' : ''}">${icon('chevron')}</span></button>${st.takenOpen ? taken.map(groupRow).join('') : ''}</section>` : ''}
    <section class="card stack"><p class="label">How it builds up</p><div><strong>${esc(ptoRateText(rateOn(s, TODAY)))}</strong>${ratesOf(s).length > 1 ? `<span class="muted"> since ${esc(mdy(rateOn(s, TODAY).from))}</span>` : ''}</div>
      <div class="muted">A full day off is ${esc(hrs(s.fullDayHours))}. ${esc({ reset: 'Dec 31: resets, unused time off goes away.', cap: `Dec 31: carries over up to ${hrs(s.carryMax)}.`, all: 'Dec 31: all unused time off rolls over.' }[yearEndOf(s)])}</div>
      <div class="muted">${st.pto.holidays.length ? `${st.pto.holidays.length} company holiday${st.pto.holidays.length === 1 ? '' : 's'}` : 'No company holidays yet'}</div><button class="btn2" data-act="ptoSetupFrom" data-back="timeoff">Change</button></section>
  </main>`, 'work');
};

// Dec 31: resets, carries over up to some hours, or rolls over all of it (Jen, Nov 29).
// "3.08 hrs each paycheck", "6.67 hrs on day 15 of each month", "80 hrs each Jan 1"
const ptoRateText = (r) => `${hrs(r.hoursEach)} ${r.method === 'paycheck' ? 'each paycheck' : r.method === 'monthly' ? (r.monthDay === -1 ? 'on the last day of each month' : `on day ${r.monthDay || 1} of each month`) : 'each Jan 1'}`;
const yearEndOf = (s) => (s.yearEnd !== 'carry' ? 'reset' : s.carryMax != null ? 'cap' : 'all');
S.ptoSetup = () => {
  const s = st.pto.setup;
  const chip = (k, v, l) => `<button class="chip" data-act="ptoSet" data-k="${k}" data-v="${v}" aria-pressed="${String(s[k]) === String(v)}">${l}</button>`;
  return shell('How time off builds up', 'calendar', `<main class="screen">
    <section class="card stack"><p class="label">How it builds up</p><div class="stack">${METHODS.map((m) => chip('method', m.id, m.label)).join('')}</div>
      ${s.method === 'monthly' ? `<label class="stack"><span>On day</span><select class="input" id="ptoDay">${[...range1(28).map((d) => [d, String(d)]), [-1, 'The last day']].map(([v, l]) => `<option value="${v}" ${s.monthDay === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      ${s.method === 'paycheck' ? '<p class="muted small" style="margin:0">Uses your pay schedule (every 2 weeks on Friday), so you never type paydays.</p>' : ''}</section>
    <section class="card stack"><label class="stack"><span class="label">Hours each time</span><input class="input" id="ptoEach" inputmode="decimal" value="${s.hoursEach / 100}"><span class="muted small">For example 80 once a year, 6.67 a month, or 3.08 a paycheck.</span></label>
      <label class="stack"><span class="label">This rate starts</span><input class="input" type="date" id="ptoFrom" value="${TODAY}" min="${s.startDate}"><span class="muted small">Today, unless it changed on another day, like a work anniversary. Hours before it keep their old rate.</span></label>
      ${ratesOf(s).length > 1 ? `<div class="stack" style="gap:0.2rem"><span class="label" style="margin:0">Your rates</span>${ratesOf(s).map((r) => `<span class="small">${esc(ptoRateText(r))}, from ${esc(mdy(r.from))}</span>`).join('')}</div>` : ''}
      <label class="stack"><span class="label">Hours I have now</span><input class="input" id="ptoNow" inputmode="decimal" value="${(ptoSummary().now + ptoOn(TODAY).reduce((a, u) => a + u.hours, 0)) / 100}"><span class="muted small">Change this only to match your pay stub. Then Lifehack counts from today, from your number.</span></label>
      <label class="stack"><span class="label">A full day off is (hours)</span><input class="input" id="ptoFull" inputmode="decimal" value="${s.fullDayHours / 100}"></label></section>
    <section class="card stack"><p class="label">At the end of the year (Dec 31)</p>
      <div class="stack">${[['reset', 'Resets (lose unused)'], ['cap', 'Carry over some hours'], ['all', 'Roll over all unused']].map(([v, l]) => `<button class="chip" data-act="ptoYearEnd" data-v="${v}" aria-pressed="${yearEndOf(s) === v}">${l}</button>`).join('')}</div>
      ${yearEndOf(s) === 'cap' ? `<label class="stack"><span>Carry over up to (hours)</span><input class="input" id="ptoMax" inputmode="decimal" value="${s.carryMax / 100}"></label>` : ''}</section>
    <section class="card stack"><p class="label">Company holidays</p><p class="muted small" style="margin:0">Days off that never use time off, from your employer's holiday calendar.</p>
      ${st.pto.holidays.map((h, i) => `<div class="kv"><span>${esc(h.name)}<br><span class="muted small">${esc(dayName(h.date))}</span></span><button class="btn2" data-act="holRemove" data-i="${i}">Remove</button></div>`).join('')}
      <input class="input" id="holName" placeholder="Name, like Labor Day"><input class="input" id="holDate" type="date"><button class="btn2" data-act="holAdd">${icon('plus', 22)} Add a holiday</button></section>
    <button class="btn main" data-act="ptoSave">Save</button>
  </main>`, st.ptoBack || 'timeoff');
};

S.ptoAdd = () => {
  const a = st.ptoAdd, s = st.pto.setup;
  let body = '';
  if (a.step === 'kind') {
    body = `<h2>What is it for?</h2><button class="btn main" data-act="ptoKind" data-k="holy">For a holy day</button><button class="btn2" data-act="ptoKind" data-k="other">Other time off</button>`;
  } else if (a.step === 'holy') {
    const f = comingFeast(TODAY);
    const list = holyDaysBetween(TODAY, addDays(TODAY, 400)).filter((h) => h.key !== 'tabernacles' || h.id === f.id);
    const feastFirst = [list.find((h) => h.id === f.id), ...list.filter((h) => h.id !== f.id && h.key !== 'lgd')].filter(Boolean);
    body = `<h2>Which holy day?</h2>${feastFirst.map((h) => `<button class="${h.key === 'tabernacles' ? 'btn main' : 'btn2'}" data-act="ptoHoly" data-id="${h.id}">${esc(h.key === 'tabernacles' ? 'Feast of Tabernacles and the Last Great Day' : h.name)}<span class="muted small" style="display:block">${esc(dayName(h.date))}${h.key === 'tabernacles' ? ' – ' + esc(dayName(f.end).slice(4)) : ''}</span></button>`).join('')}`;
  } else if (a.step === 'other') {
    body = `<h2>Which days?</h2><label class="stack"><span class="label">First day</span><input class="input" type="date" id="ptoFirst" value="${a.first || ''}"></label>
      <label class="stack"><span class="label">Last day</span><input class="input" type="date" id="ptoLast" value="${a.last || ''}"><span class="muted small">Leave it empty for one day.</span></label><button class="btn main" data-act="ptoRange">Next</button>`;
  } else {
    const one = a.days.length === 1, t = planTotal(a.days, s.fullDayHours, one && a.some ? a.someHours : null);
    const ends = a.holyId?.endsWith('tabernacles') ? `<div class="row"><button class="btn2" data-act="ptoEnd" data-k="before" data-d="1">+ Day before</button><button class="btn2" data-act="ptoEnd" data-k="before" data-d="-1">− First day</button></div>
      <div class="row"><button class="btn2" data-act="ptoEnd" data-k="after" data-d="1">+ Day after</button><button class="btn2" data-act="ptoEnd" data-k="after" data-d="-1">− Last day</button></div>` : '';
    const someRow = one ? `<div class="row" role="group">${[['full', 'Full day'], ['some', 'Some hours']].map(([k, l]) => `<button class="chip" data-act="ptoSome" data-k="${k}" aria-pressed="${(k === 'some') === !!a.some}">${l}</button>`).join('')}</div>
      ${a.some ? `<div class="row" style="align-items:center"><button class="btn2" data-act="ptoHalf" data-d="-50" aria-label="Half an hour less">−</button><strong class="big">${esc(hrs(a.someHours))}</strong><button class="btn2" data-act="ptoHalf" data-d="50" aria-label="Half an hour more">+</button></div>` : ''}` : '';
    const twice = a.days.filter((d) => d.work && ptoOn(d.date).some((u) => u.groupId !== a.groupId));
    body = `<h2>Which days use time off?</h2>${ends}${someRow}
      <section class="card">${a.days.map((d, i) => { const hol = holidayOn(d.date); return `<div class="kv"><span>${esc(dayName(d.date))}${hol ? `<br><span class="muted small">${esc(hol.name)}</span>` : ''}</span><span class="row" style="flex-wrap:nowrap" role="group" aria-label="Work day?"><button class="chip" data-act="ptoFlip" data-i="${i}" data-v="1" aria-pressed="${d.work}">Yes</button><button class="chip" data-act="ptoFlip" data-i="${i}" data-v="0" aria-pressed="${!d.work}">No</button></span></div>`; }).join('')}
      <p class="muted small">Work day? Filled in from your schedule. Days you're off and company holidays start as No.</p></section>
      <div class="big">${esc(t.text)}</div>${twice.length ? `<div class="note">You already have time off on ${esc(twice.map((d) => dayName(d.date)).join(', '))}. Saving adds more.</div>` : ''}
      <button class="btn main" data-act="ptoAddSave">Save</button>`;
  }
  return shell('Add time off', 'plus', `<main class="screen">${body}<button class="btn2" data-act="ptoBack">${a.step === 'kind' ? 'Cancel' : 'Back'}</button></main>`, 'timeoff');
};

// "It came": on the day each account's money should be in. The sample is Friday, so
// Settings → Pay schedule → Preview shows what she sees on Wednesday and Thursday.
function depositPrompts() {
  if (!st.depPreview) return '';
  return st.deposits.filter((d) => st.got[d.id] == null && !st.depLater[d.id]).map((d) => {
    const h = depHint(d), day = shortDate(depDay(st.pay.next, d)), wait = st.deposits.filter((x) => x.id !== d.id && st.got[x.id] == null);
    const later = `<button class="btn2" data-act="depLater" data-d="${d.id}">Not now</button>`;
    if (h) return `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${esc(h.bank)}: ${usd2(h.amt)} came in ${esc(shortDate(addDays(TODAY, -h.ago)).slice(0, 9))}.</strong>
      <div class="small">For your ${esc(shortDate(st.pay.next))} paycheck · ${esc(bankCore.cleanDescription(h.desc))}${h.pending ? ' (pending)' : ''}${wait.length ? ` · still waiting on ${esc(wait.map((x) => x.name).join(' and '))}` : ''}</div></div>
      <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="depRight" data-d="${d.id}" data-amt="${h.amt}" data-k="${h.key}" data-ago="${h.ago}">That's right</button><button class="btn2" data-act="depChange" data-d="${d.id}" data-amt="${h.amt}" data-ago="${h.ago}" data-k="${h.key}">Change it</button></div>
      <div class="row" style="flex-wrap:wrap"><button class="btn2" data-act="depNotPay" data-k="${h.key}">Not my paycheck</button>${later}</div></section>`;
    return `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${d.fixed != null ? `${esc(d.name)}: ${usd0(d.fixed)} should be in ${esc(day)}.` : `${esc(d.name)}: how much came in?`}</strong><div class="small">For your ${esc(shortDate(st.pay.next))} paycheck · preview of ${esc(dayName(depDay(st.pay.next, d)))}</div></div>
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="depCame" data-d="${d.id}">${d.fixed != null ? 'It came' : 'Type it'}</button>${later}</div></section>`;
  }).join('');
}

// One line and one bar for an account: "$35 of $95 paid", and what's still due.
const paidBar = (v) => `<div class="paidbar"><div class="kv" style="border:0;padding:0"><span><strong class="money">${usd0(v.paid)}</strong> of <span class="money">${usd0(v.due)}</span> paid</span>${v.still ? `<span class="money">${usd0(v.still)} still due</span>` : '<span class="pill paid">All paid</span>'}</div>
  <div class="progress" role="img" aria-label="${usd0(v.paid)} of ${usd0(v.due)} paid"><span style="width:${v.due ? Math.round((v.paid / v.due) * 100) : 100}%"></span></div></div>`;
// One bill row: Mark paid on this pay period; on the next one it only shows.
function billRowP(r, ahead = false) {
  const b = r.b, late = r.state === 'late';
  const state = r.state === 'paid' ? `<span class="pill paid">Paid ${esc(mdyShort(r.date))}</span> <span class="muted small">next due ${esc(mdyShort(b.next || addDays(b.due, 30)))}</span>${b.auto ? `<div class="muted small">${usd2(b.paidAmt ?? b.amt)} from your bank</div>` : ''}` : `<span class="pill ${late ? 'late' : 'due'}">${late ? 'Was due' : 'Due'} ${esc(mdyShort(b.due))}</span>`;
  const h = r.state === 'paid' || ahead ? null : billHint(b);
  return `<div class="billrow"><div class="body"><div class="title">${esc(b.name)}</div><div class="muted money">${b.varies && r.state !== 'paid' ? 'about ' : ''}${usd0(b.amt)}${b.card && r.state !== 'paid' ? ' minimum' : ''}</div><div>${state}</div>
    ${h ? `<div class="small" style="margin-top:0.3rem"><strong>Payment found:</strong> ${usd2(h.amt)} ${esc(bankCore.cleanDescription(h.desc))}, ${esc(agoDay(h.ago))}.</div>` : ''}</div>
    ${r.state === 'paid' || ahead ? '' : `<button class="btn" data-act="paid" data-id="${b.id}" ${h ? `data-amt="${h.amt}" data-k="${h.key}" data-ago="${h.ago}"` : ''}>Mark paid</button>`}
    ${r.state === 'paid' && !ahead && b.paid ? `<button class="btn2" data-act="payChange" data-id="${b.id}">Change</button>` : ''}</div>`;
}
// "About $412 to spend until Thursday" (session 3c): the bank account her paycheck account is
// matched to, less checks not taken out yet, bills still due before its money comes (not one the
// bank already shows paid), bills paid online the bank doesn't show yet (5 days at most), and
// second tithe still to leave this account (the one the last move came out of).
function spendP(v) {
  const a = st.bankOn ? BANKS.find((x) => x.id === v.d.acct && !st.bankHidden[x.id]) : null;
  if (!a) return null;
  const bills = v.rows.filter((r) => r.state !== 'paid' && !billHint(r.b)).map((r) => ({ name: r.b.name, amount: r.b.amt, date: shortDate(r.b.due).slice(0, 9) }));
  for (const b of st.bills.filter((x) => x.acct === v.d.id && x.paid && !x.check && !x.tx && x.paid >= addDays(TODAY, -5))) {
    const own = b.card ? cardBank(b) : null, days = daysBetween(b.paid, TODAY);
    const seen = (own && own.tx.some((x) => x[1] > 0 && x[0] <= days)) || a.tx.some((x) => x[1] < 0 && x[0] <= days && (-x[1] === b.amt || (b.stmt && nameMatchP(b.stmt, x[2]))));
    if (!seen) bills.push({ name: b.name, amount: b.amt, online: true, ref: { id: b.id } });
  }
  const last = Object.values(st.titheMoves).filter((m) => m.from).sort((x, y) => y.on.localeCompare(x.on))[0];
  const tithe = last?.from === a.id ? titheOwed().filter((p) => !onItsWay(p)).reduce((t, p) => t + p.amount, 0) : 0;
  return { a, ...spendUntil({ inBank: a.bal, checks: ckOn(a.id), bills, tithe }), untilDay: shortDate(v.arrive).slice(0, 9) };
}
function spendHtml(v) {
  const s = spendP(v);
  if (!s) return st.bankOn ? '<p class="muted small" style="margin:0">Match this account on Balances to see what you can spend.</p>' : '';
  const open = st.spendOpen?.[v.d.id];
  return `<button class="foldrow" data-act="spendOpen" data-id="${v.d.id}" aria-expanded="${!!open}"><span><strong class="big money">${s.short ? usd0(Math.round(s.short)) : 'About ' + usd0(Math.round(s.left))}</strong> ${s.short ? 'short' : 'to spend'} until ${esc(s.untilDay)}</span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>
    ${open ? `<div>${s.lines.map((l) => `<div class="kv small"${l.ref ? ' style="align-items:flex-start;flex-wrap:nowrap"' : ''}><span>${l.bank ? `In ${esc(s.a.name)}` : esc(l.text)}${l.ref ? `<button class="link small" data-act="txFind" data-id="${l.ref.id}" style="display:block;padding:0">Find it</button>` : ''}</span><span class="money">${l.amount < 0 ? '−' : ''}${usd2(Math.abs(l.amount))}</span></div>`).join('')}<div class="kv total"><span>${s.short ? 'Short' : 'To spend'}</span><span class="money">${usd2(s.short || s.left)}</span></div></div>` : ''}`;
}
const payBanksP = () => bankShown().filter((a) => a.kind === 'bank' && depOf(a));
// Money at a glance (session 7, part G): her whole money picture in one card at the top of
// Money, each line a tap to its screen. The bank's lines only once her banks are connected.
function glanceP(views) {
  const bk = bankTotals(), sum = tSum(), sps = st.bankOn ? views.map((v) => spendP(v)).filter(Boolean) : [];
  const left = sps.reduce((t, sp) => t + (sp.short ? -sp.short : sp.left), 0), newAccts = BANKS.filter((a) => !linkTo(a) && !st.bankHidden[a.id]).length;
  const line = (attrs, label, value) => `<button class="kv" ${attrs} style="width:100%;background:none;border:0;border-top:1px solid var(--line);font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:var(--tap)"><span>${label}</span><strong class="money">${value}</strong></button>`;
  const rows = [
    sps.length ? line('data-act="glanceGo" data-to="balances" data-tab="bank"', 'To spend until payday', left < 0 ? `${usd0(Math.round(-left))} short` : `about ${usd0(Math.round(left))}`) : '',
    st.bankOn ? line('data-act="glanceGo" data-to="balances" data-tab="bank"', 'In the bank', usd0(bk.bank)) : '',
    // Regular spending accounts (Jen, Dec 1): only her paycheck accounts, added up.
    st.bankOn && payBanksP().length ? line('data-act="glanceGo" data-to="balances" data-tab="bank"', 'Regular spending accounts', usd0(payBanksP().reduce((t, a) => t + a.bal, 0))) : '',
    st.bankOn && pendingTotal(st.checks) >= 0.01 ? line('data-go="checks"', 'Outstanding checks', usd0(pendingTotal(st.checks))) : '',
    st.bankOn ? line('data-act="glanceGo" data-to="balances" data-tab="card"', 'Owed on cards', usd0(bk.owed)) : '',
    st.bankOn && bk.retire != null ? line('data-act="glanceGo" data-to="balances" data-tab="bank"', 'Retirement', usd0(bk.retire)) : '',
    st.cash.length ? line('data-act="cashOpen" data-back="money"', 'Cash', usd0(cashTotalP())) : '',
    line('data-go="tithes"', 'Second tithe', usd0(sum.balance)),
    sum.firstLeft >= 0.01 ? line('data-go="titheFirst"', 'First tithe still to pay', usd0(sum.firstLeft)) : '',
    line('data-go="bills"', 'Bills before payday', `${usd0(views.reduce((t, v) => t + v.still, 0))} due`),
  ].filter(Boolean);
  return `<section class="card stack" style="gap:0"><p class="label">Money at a glance${st.bankOn ? ` · checked ${esc(shortDate(TODAY))}, ${BANK_TIME}` : ''}</p>${rows.join('')}
    ${st.bankOn && bk.stale ? `<div class="note">${bk.stale} account needs reconnecting.</div>` : ''}${st.bankOn && newAccts ? `<button class="note" data-go="balances" style="border:0;width:100%;text-align:left;font:inherit;cursor:pointer">${newAccts} new account${newAccts === 1 ? '' : 's'} to set up</button>` : ''}</section>`;
}
// Money's tiles (Jen, Nov 29): two across, or one under the other as wide rows with big text.
const mTile = (attrs, ic, title, sub, cls = 't-green') => `<button class="tile ${cls}" ${attrs}>${icon(ic, 28)}<span class="tt">${title}</span><span class="small">${sub}</span></button>`;
// Money, tidied (Jen, Nov 29): Balances, then tiles, then each account's bills with Mark paid.
S.money = () => {
  const views = st.deposits.map((d) => acctView(d));
  const next = st.deposits.map((d) => acctView(d, true));
  const cards = views.map((v) => {
    const title = `${esc(v.d.name)} · until its money comes ${esc(dayName(v.arrive))} (${daysBetween(TODAY, v.arrive)} days)`;
    const allPaid = v.rows.length && !v.still;
    const sp = spendP(v);
    if (allPaid && !st.paidOpen[v.d.id]) return `<button class="card foldrow paidfold" data-act="paidFold" data-id="${v.d.id}" aria-expanded="false"><span><strong>${esc(v.d.name)}</strong> · all paid until ${esc(shortDate(v.arrive))}${sp ? ` · ${sp.short ? `${usd0(Math.round(sp.short))} short` : `about ${usd0(Math.round(sp.left))} to spend`}` : ''}</span><span class="chev">${icon('chevron')}</span></button>`;
    return `<section class="card stack"><p class="label">${title}</p>
      ${spendHtml(v)}
      ${paidBar(v)}
      ${v.rows.length ? v.rows.map((r) => billRowP(r)).join('') : '<p class="muted" style="margin:0">No bills due.</p>'}
      ${allPaid ? `<button class="btn2" data-act="paidFold" data-id="${v.d.id}">Collapse</button>` : ''}</section>`;
  }).join('');
  const bk = bankTotals(), nb = st.bills.filter((b) => !b.card).length, nc = st.bills.length - nb;
  const sum = tSum();
  return shell('Money', 'money', `<main class="screen">
    ${depositPrompts()}
    ${atmCardsP()}
    ${glanceP(views)}
    ${st.bankOn ? '' : `<button class="icard" data-go="balances">${icon('money', 28)}<div class="body"><div class="title">Connect my banks</div><div class="muted">Bank and card balances, updated automatically</div></div><span class="chev">${icon('chevron')}</span></button>`}
    <div class="tiles moneytiles">
      ${mTile('data-act="cashOpen" data-back="money"', 'money', 'Cash', st.cash.length ? `<span class="money">${usd2(cashTotalP())}</span> in ${st.cash.length} envelope${st.cash.length === 1 ? '' : 's'}` : 'Add your cash', 't-teal')}
      ${mTile('data-go="nextPeriod"', 'calendar', 'Next pay period', `<span class="money">${usd0(next.reduce((t, v) => t + v.due, 0))}</span> due`)}
      ${mTile('data-go="bills"', 'bill', 'Bills and cards', `${nb} bill${nb === 1 ? '' : 's'} · ${nc} card${nc === 1 ? '' : 's'}`, 't-yellow')}
      ${mTile('data-go="payoff"', 'card', 'Payoff', 'Months and interest', 't-purple')}
      ${wcTileHtml()}
      ${mTile('data-go="spending"', 'list', 'Spending by event', 'Visits, trips, holy days', 't-teal')}
      ${mTile('data-go="tithes"', 'tithe', 'Tithes', `Second tithe <span class="money">${usd0(sum.balance)}</span>`)}
      ${mTile('data-go="places"', 'list', 'My money places', placesSub(), 't-purple')}
    </div>
    ${cards}
    <button class="btn main" data-act="gotPaid">${icon('money', 24)} I got paid</button>
    <p class="muted small">Estimates for planning, not financial advice.</p>
  </main>`, 'more');
};

// My money places (session 3d, docs/MONEY-PLACES-PLAN.md, Jen OK'd Nov 30): every bank account,
// card and envelope in one list, with what each one is for. Built each time from what's already
// saved (the pay schedule, the bank links, her cards, her envelopes). Nothing is copied into a new
// list, so it can't drift: "Paycheck goes here" set here, on Balances or on the pay schedule is
// the same one saved answer.
const placePill = (t, warn = false) => `<span class="small" style="display:block;font-weight:700;color:${warn ? 'var(--amber)' : 'var(--accent-deep)'}">${esc(t)}</span>`;
const placeHer = () => !st.placesHelper;
const placeBanks = () => (placeHer() && st.bankOn ? bankShown().filter((a) => a.kind === 'bank') : []);
const depOf = (a) => st.deposits.find((d) => d.name === linkTo(a));
const billsFrom = (depId) => st.bills.filter((b) => b.acct === depId).sort((x, y) => x.name.localeCompare(y.name));
const billsPill = (depId) => { const n = billsFrom(depId).length; return n ? placePill(`${n} bill${n === 1 ? '' : 's'} come${n === 1 ? 's' : ''} out of here`) : ''; };
function bankPills(a) {
  const dep = depOf(a), g = st.bankLink[a.id]?.group;
  return (dep ? placePill('Paycheck goes here') + billsPill(dep.id) : '') + (linkTo(a) === 'tithe' ? placePill('Second tithe') : '') + (g ? placePill(g) : '');
}
// The tile counts what the list shows: bank accounts (and paycheck accounts not connected), every card, envelopes.
function placesSub() {
  const banks = placeBanks(), notCon = st.deposits.filter((d) => !banks.some((x) => linkTo(x) === d.name));
  const n = banks.length + notCon.length, c = st.bills.filter((b) => b.card).length + (placeHer() && st.bankOn ? bankShown().filter((a) => a.kind === 'card' && !herCard(a)).length : 0), e = st.cash.length;
  return `${n} account${n === 1 ? '' : 's'} · ${c} card${c === 1 ? '' : 's'} · ${e} envelope${e === 1 ? '' : 's'}`;
}
const placeRow = (attrs, name, pills, right = '', sub = '') => `<button class="evrow" ${attrs}><span class="what" style="flex:1;min-width:0">${esc(name)}${sub ? `<div class="muted small" style="font-weight:400">${sub}</div>` : ''}${pills ? `<div style="margin-top:0.15rem">${pills}</div>` : ''}</span>${right ? `<span class="money" style="text-align:right">${right}</span>` : ''}<span class="chev">${icon('chevron')}</span></button>`;
S.places = () => {
  const her = placeHer(), bankOn = her && st.bankOn, banks = placeBanks();
  const byBal = (x, y) => y.bal - x.bal || x.name.localeCompare(y.name);
  const bankRow = (a) => placeRow(`data-act="placeBank" data-id="${a.id}"`, bankLabel(a), bankPills(a), usd2(a.bal));
  // Bank accounts: her paycheck accounts first (pay schedule order), then second tithe, then the rest by
  // balance. Ones put under a label fold away at the bottom, as on Balances.
  const payRows = st.deposits.map((d) => { const a = banks.find((x) => linkTo(x) === d.name);
    return a ? bankRow(a) : placeRow(`data-act="placeDep" data-id="${d.id}"`, d.name, placePill('Paycheck goes here') + billsPill(d.id) + (bankOn ? placePill('Not connected to your bank', true) : ''));
  }).join('');
  const rest = [...banks.filter((a) => linkTo(a) === 'tithe'), ...banks.filter((a) => !depOf(a) && linkTo(a) !== 'tithe' && !st.bankLink[a.id]?.group).sort(byBal)].map(bankRow).join('');
  const groups = bankGroups().map((g) => [g, banks.filter((a) => !depOf(a) && linkTo(a) !== 'tithe' && st.bankLink[a.id]?.group === g).sort(byBal)]).filter(([, l]) => l.length).map(([g, l]) => {
    const open = !!st.bankFolds['p:' + g];
    return `<button class="foldrow" data-act="bankFold" data-k="p:${esc(g)}" aria-expanded="${open}"><span><span class="title">${esc(g)}</span><div class="muted small">${l.length} account${l.length === 1 ? '' : 's'} · ${usd2(l.reduce((t, a) => t + a.bal, 0))}</div></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>${open ? l.map(bankRow).join('') : ''}`;
  }).join('');
  const bk = bankTotals();
  // Cards: hers, with what she owes from her bank (her phone) or what she typed (Jen's phone).
  const many = st.deposits.length > 1;
  const cardRows = st.bills.filter((b) => b.card).sort((x, y) => x.name.localeCompare(y.name)).map((b) => { const a = bankOn ? cardBank(b) : null;
    return placeRow(`data-act="cardPage" data-id="${b.id}" data-back="places"`, b.name + (b.last4 ? ` ••${b.last4}` : ''),
      (many ? placePill(`Paid from ${st.deposits.find((d) => d.id === b.acct)?.name || ''}`) : '') + (bankOn && !a ? placePill('No live balance linked', true) : ''),
      a ? `${usd2(a.bal)}<div class="muted small" style="font-weight:400">owed</div>` : '', a ? '' : `${esc(cardRate(b))} · due on the ${ordP(Number(b.due.slice(8)))}`);
  }).join('');
  // Cards her bank found that she hasn't added yet sit in the same list: to her it's one list of cards.
  const others = bankOn ? bankShown().filter((a) => a.kind === 'card' && !herCard(a)).sort(byBal) : [];
  const otherRows = others.map((a) => placeRow(`data-act="cardFromBank" data-id="${a.id}"`, a.name, placePill('Needs credit limit and due date', true), usd2(a.bal))).join('');
  // Cash envelopes, second tithe first.
  const envRows = [...st.cash].sort((a, b) => (b.tithe ? 1 : 0) - (a.tithe ? 1 : 0) || a.name.localeCompare(b.name)).map((e) => placeRow(`data-act="envPage" data-id="${e.id}" data-back="places"`, e.name, e.tithe ? placePill('Second tithe') : '', usd2(envAmt(e)))).join('');
  const total = (label, v) => `<div class="kv total"><span>${label}</span><span class="money">${usd2(v)}</span></div>`;
  return shell('My money places', 'money', `<main class="screen">
    <p style="margin:0">${her ? 'Every account, card and envelope you have, and what each one is for.' : 'Her paycheck accounts, cards and envelopes, and what each one is for.'}</p>
    <section class="card"><p class="label">Bank accounts</p>${bankOn ? total('In the bank', bk.bank) : ''}${payRows}${rest}${groups}
      ${her ? (st.bankOn ? '' : `<p class="muted small" style="margin:0.4rem 0 0">Connect your banks to see every account here with its balance.</p><button class="btn2" data-go="balances" style="margin-top:0.4rem">Connect my banks</button>`) : '<p class="muted small" style="margin:0.4rem 0 0">Her other bank accounts and every balance show only on her own phones.</p>'}</section>
    <section class="card"><p class="label">Cards</p>${bankOn ? total('Owed on cards', bk.owed) : ''}${cardRows || '<p class="muted" style="margin:0">No cards yet.</p>'}${otherRows}</section>
    <section class="card"><p class="label">Cash envelopes</p>${st.cash.length ? total('Cash', cashTotalP()) : ''}${envRows || '<p class="muted" style="margin:0">No envelopes yet.</p>'}</section>
    ${her ? `<div class="row"><button class="btn2" style="flex:1" data-act="cardNew" data-back="places">${icon('plus', 20)} Add a card</button><button class="btn2" style="flex:1" data-act="envOpen" data-back="places">${icon('plus', 20)} Add an envelope</button></div>` : ''}
    <p class="muted small" style="margin:0">${her ? 'What each place is for is saved once. Change it here, on Balances or in your pay schedule, and it changes everywhere. ' : ''}Which account a bill is paid from is on the bill.</p>
    <p class="muted small" style="margin:0">Prototype: <button class="link" style="min-height:0;padding:0 0.3rem" data-act="placesHelper">${her ? "See it as Jen's phone" : 'See it as her phone'}</button></p>
    <button class="btn2" data-go="money">Back</button>
  </main>`, 'money');
};
// The big number on an account's page is what's left after her checks, with how it got there
// underneath (Jen, Dec 1): posted, after pending (charges and deposits, Jen, Dec 13), after checks.
function placeBigP(a) {
  const owe = ckOn(a.id), posted = a.posted ?? a.bal, line = (k, v) => `<div class="muted small">${k}: ${usd2(v)}</div>`;
  return `<section class="card stack" style="text-align:center"><p class="label" style="margin:0">${owe >= 0.01 ? 'To spend' : 'In it now'} · checked ${esc(shortDate(TODAY))}, ${st.bankChecked ? 'just now' : BANK_TIME}</p><div class="amount money">${usd2(toSpend(a.bal, owe))}</div>
      ${line('Currently posted', posted)}${Math.abs(posted - a.bal) >= 0.01 ? line('After pending', a.bal) : ''}${owe >= 0.01 ? line('After checks', toSpend(a.bal, owe)) : ''}</section>`;
}
// One bank account in My money places: what's in it, what it's for, the bills that come out of it.
S.placeBank = () => {
  const a = BANKS.find((x) => x.id === st.placeId);
  if (!a) return shell('My money places', 'money', '<main class="screen"><p>That account is gone.</p></main>', 'places');
  const dep = depOf(a), bills = dep ? billsFrom(dep.id) : [], g = st.bankLink[a.id]?.group || '';
  const on = (v, gg = '') => linkTo(a) === v && g === gg;
  const chip = (v, l, gg = '') => `<button class="chip" data-act="placeFor" data-id="${a.id}" data-v="${esc(v)}" data-g="${esc(gg)}" aria-pressed="${on(v, gg)}">${esc(l)}</button>`;
  return shell(bankLabel(a), 'money', `<main class="screen">
    ${placeBigP(a)}
    <section class="card stack"><p class="label" style="margin:0">What it's for</p>${kindAsk(a)}
      <p class="muted small" style="margin:0">Balances and your pay schedule show the same answer.</p></section>
    ${dep ? `<section class="card"><p class="label">Bills that come out of here</p>${bills.length ? bills.map((b) => `<button class="evrow" data-act="${b.card ? 'cardPage' : 'billEdit'}" data-id="${b.id}" data-back="placeBank"><span class="what">${esc(b.name)}<div class="muted small" style="font-weight:400">${esc(b.card ? 'Card payment' : b.every || '')}</div></span><span class="money">${b.varies ? 'About ' : ''}${usd0(b.amt)}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">None yet.</p>'}
      <p class="muted small" style="margin:0.4rem 0 0">To move a bill to another account, open it and change Paid from.</p></section>` : ''}
    <button class="btn2" data-act="placeBal" data-id="${a.id}">See its charges and checks</button>
    <button class="btn2" data-go="places">Back</button></main>`, 'places');
};
// A paycheck account no bank account is connected to yet (or any paycheck account on Jen's phone).
S.placeDep = () => {
  const d = st.deposits.find((x) => x.id === st.placeDepId);
  if (!d) return shell('My money places', 'money', '<main class="screen"><p>That account is gone.</p></main>', 'places');
  const bills = billsFrom(d.id), her = placeHer();
  const free = her && st.bankOn ? bankShown().filter((a) => a.kind === 'bank' && !depOf(a) && linkTo(a) !== 'tithe') : [];
  return shell(d.name, 'money', `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">Paycheck goes here</p>
      <div>${d.fixed != null ? `${usd0(d.fixed)} of each paycheck` : 'What\'s left of each paycheck'}${d.before ? `, ${d.before} day${d.before === 1 ? '' : 's'} before payday` : ', on payday'}</div>
      <button class="btn2" data-go="paySetup">Change pay schedule</button></section>
    ${her ? (st.bankOn ? `<section class="card note stack"><strong>Which bank account is this?</strong><span class="small">Pick it, so Money can show what you have to spend until its money comes.</span>
      <div class="chips">${free.map((a) => `<button class="chip" data-act="placeFor" data-id="${a.id}" data-v="${esc(d.name)}" data-g="">${esc(a.name)}</button>`).join('') || '<span class="small">None of your bank accounts are free to pick.</span>'}</div></section>`
      : `<section class="card stack"><span>Connect your banks to see what's in it.</span><button class="btn2" data-go="balances">Connect my banks</button></section>`)
      : '<p class="muted small" style="margin:0">Its balance shows only on her own phones.</p>'}
    <section class="card"><p class="label">Bills that come out of here</p>${bills.length ? bills.map((b) => `<button class="evrow" data-act="${b.card ? 'cardPage' : 'billEdit'}" data-id="${b.id}" data-back="placeDep"><span class="what">${esc(b.name)}<div class="muted small" style="font-weight:400">${esc(b.card ? 'Card payment' : b.every || '')}</div></span><span class="money">${b.varies ? 'About ' : ''}${usd0(b.amt)}</span><span class="chev">${icon('chevron')}</span></button>`).join('') : '<p class="muted" style="margin:0">None yet.</p>'}</section>
    <button class="btn2" data-go="places">Back</button></main>`, 'places');
};

// Money → Next pay period: each account's bills in the next pay period, then After that.
S.nextPeriod = () => {
  const next = st.deposits.map((d) => acctView(d, true));
  const shown = new Set([...st.deposits.map((d) => acctView(d)), ...next].flatMap((v) => v.rows.map((r) => r.b.id)));
  const later = st.bills.filter((b) => !shown.has(b.id) && !b.paid && !owesNothing(b)).sort((x, y) => x.due.localeCompare(y.due));
  return shell('Next pay period', 'calendar', `<main class="screen">
    ${next.map((v) => `<section class="card stack"><p class="label">${esc(v.d.name)} · until its money comes ${esc(dayName(v.arrive))}</p>
      <div class="muted small">${esc(dayName(v.from))} to ${esc(dayName(v.end))}</div>
      <div class="kv total"><span>Due</span><span class="money">${usd0(v.due)}</span></div>
      ${v.rows.length ? v.rows.map((r) => billRowP(r, true)).join('') : '<p class="muted" style="margin:0">No bills due.</p>'}</section>`).join('')}
    ${later.length ? `<section class="card"><p class="label">After that</p>${later.map((b) => billRowP({ b, state: 'due' }, true)).join('')}</section>` : ''}
    <button class="btn2" data-go="money">Back to Money</button></main>`, 'money');
};

// Money → Bills and cards: every bill and card, to change, or add one.
S.bills = () => {
  // Bills and cards in two lists (Jen, Nov 30). Cards her bank found that she hasn't added are with
  // the cards, needing a credit limit and due date.
  const row = (b) => `<button class="evrow" data-act="${b.card ? 'cardPage' : 'billEdit'}" data-id="${b.id}"><span class="what">${esc(b.name)}${b.last4 ? ` ···${esc(b.last4)}` : ''}<div class="muted small" style="font-weight:400">${b.card ? `${esc(cardRate(b))}${cardBank(b) ? ` · <span class="money">${usd(cardBank(b).bal)}</span> owed` : ''}` : `${b.varies ? 'About ' : ''}${usd0(b.amt)} · ${esc(b.every)}`} · ${esc(st.deposits.find((d) => d.id === b.acct).name)}</div>${b.card && st.bankOn && !cardBank(b) ? '<div class="small" style="color:var(--amber);font-weight:400">No live balance linked</div>' : ''}</span><span class="chev">${icon('chevron')}</span></button>`;
  const by = (x, y) => x.name.localeCompare(y.name);
  const need = st.bankOn ? bankShown().filter((a) => a.kind === 'card' && !herCard(a)).sort((x, y) => y.bal - x.bal) : [];
  const needRows = need.map((a) => `<button class="evrow" data-act="cardFromBank" data-id="${a.id}" data-back="bills"><span class="what">${esc(a.name)}<div class="small" style="color:var(--amber);font-weight:400">Needs credit limit and due date</div></span><span class="money">${usd(a.bal)}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return shell('My bills and cards', 'bill', `<main class="screen">
    <section class="card"><p class="label">Bills</p>${st.bills.filter((b) => !b.card).sort(by).map(row).join('') || '<p class="muted" style="margin:0">No bills yet.</p>'}
      <button class="btn2" data-act="billNew" style="margin-top:0.6rem;width:100%">${icon('plus', 20)} Add a bill</button></section>
    <section class="card"><p class="label">Cards</p>${st.bills.filter((b) => b.card).sort(by).map(row).join('') + needRows || '<p class="muted" style="margin:0">No cards yet.</p>'}
      <button class="btn2" data-act="cardNew" style="margin-top:0.6rem;width:100%">${icon('plus', 20)} Add a card</button></section></main>`, 'money');
};

// Money → Payoff: the calculator and which card, on its own page.
S.payoff = () => shell('Payoff', 'card', `<main class="screen">${payoffHtml()}</main>`, 'money');

// Mark paid on a bill that changes, or a card: how much, starting from last time or the minimum.
// Mark paid (session 3a): how much (asked for a bill that changes, or a card), and "How did you
// pay?": online or autopay, or by check. A check goes on the bank account that bill is paid from,
// under Not taken out yet, so it's never typed twice.
S.billPay = () => {
  const b = st.bills.find((x) => x.id === st.bpay), pad = b.varies || b.card, check = st.bpHow === 'check';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'], accts = st.bankOn ? checkAccts() : [];
  const how = (v, l) => `<button class="chip" data-act="bpHow" data-v="${v}" aria-pressed="${st.bpHow === v}">${l}</button>`;
  const nothing = b.card && st.pad !== '' && Number(st.pad) === 0; // Owed nothing (Jen, Dec 15)
  return shell('Paid', 'bill', `<main class="screen"><section class="card stack"><p class="label">${esc(b.name)} · due ${esc(dayName(b.due))}</p>
      ${b.card ? '<p style="margin:0;font-weight:700">How much did you pay?</p>' : ''}
      <div class="amount money">${usd2(Number(st.pad || (b.card ? 0 : b.amt)))}</div>
      ${pad ? `<div class="numpad">${keys.map((k) => `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>
      ${b.card ? ((owed) => `<div class="chips">${[['Minimum', b.amt], ...(owed ? [['All you owe', owed]] : [])].map(([l, v]) => `<button class="chip" data-act="bpAmt" data-v="${v}" aria-pressed="${Number(st.pad) === v}">${l} ${usd2(v)}</button>`).join('')}<button class="chip" data-act="bpAmt" data-v="0" aria-pressed="${nothing}">Owed nothing</button></div>
      <p class="muted small" style="margin:0">Type what you paid, or tap one.</p>`)(cardBank(b)?.bal || 0) : '<p class="muted small" style="margin:0">Amount paid</p>'}` : ''}</section>
    ${nothing ? `<section class="card note"><p style="margin:0">Nothing owed this time. It moves to its next due date, ${esc(dayName(addMonths(b.due, 1)))}.</p></section>` : `<section class="card stack"><p class="label" style="margin:0">How did you pay?</p><div class="chips">${how('online', 'Online or autopay')}${how('check', 'Check')}</div>
      ${check ? `<label class="stack"><span class="label">Check number (optional)</span><input class="input" id="bpNo" inputmode="numeric" maxlength="8" placeholder="For example 1044" value="${esc(st.bpNo || '')}"></label>
        ${accts.length ? `<div class="stack" style="gap:0.3rem"><span class="label" style="margin:0">Account</span><div class="chips">${accts.map((a) => `<button class="chip" data-act="bpAcct" data-v="${a.id}" aria-pressed="${st.bpAcct === a.id}">${esc(bankLabel(a))}</button>`).join('')}</div></div>` : ''}
        <p class="muted small" style="margin:0">Added to this account's outstanding checks. It clears when your bank shows it.</p>` : ''}</section>
    ${pDayBox('bpOn', 'Paid on')}`}
    <button class="btn main" data-act="bpSave" ${b.card && !(st.pad !== '' && Number(st.pad) >= 0) ? 'disabled' : ''}>Save</button><button class="btn2" data-go="money">Cancel</button></main>`, 'money');
};

// Change a payment (session 6b): the amount and Paid on, or Remove this payment. One paid by check
// is changed from the check on Balances.
S.payEdit = () => {
  const b = st.bills.find((x) => x.id === st.payEdit);
  if (!b?.paid) return shell('Change payment', 'bill', '<main class="screen"><p>This payment was removed.</p><button class="btn2" data-go="money">Back to Money</button></main>', 'money');
  const t = b.tx && (([id, i]) => BANKS.find((a) => a.id === id)?.tx[Number(i)])(b.tx.split('|'));
  const head = `<section class="card stack"><p class="label" style="margin:0">${esc(b.name)} · due ${esc(shortDate(b.due))}</p><div class="kv"><span>Paid ${esc(shortDate(b.paid).slice(0, 9))}</span><strong class="money">${usd2(b.amt)}</strong></div>
    ${t ? `<p class="muted small" style="margin:0">Matched to your bank: ${usd2(Math.abs(t[1]))}, ${esc(agoDay(t[0]))}.</p>` : ''}</section>`;
  if (b.check) return shell('Change payment', 'bill', `<main class="screen">${head}<p>Paid by check. To change it, open the check on Balances; cancelling the check takes this payment off.</p>
    <button class="btn main" data-go="balances">Open Balances</button><button class="btn2" data-go="money">Back to Money</button></main>`, 'money');
  return shell('Change payment', 'bill', `<main class="screen">${head}
    <label class="stack"><span class="label">Amount paid</span><input class="input" id="peAmt" inputmode="decimal" value="${b.amt}"></label>
    ${pDayBox('peOn', 'Paid on')}
    <button class="btn main" data-act="payEditSave">Save</button>
    <button class="btn2" data-act="payRemove">Remove this payment</button>
    <button class="btn2" data-go="money">Cancel</button></main>`, 'money');
};
// Cash from the ATM (session 6b, Jen Nov 30): Put some in envelopes, or Used it to pay something.
S.atm = () => {
  const a = st.atm;
  if (!a) return shell('Cash from the ATM', 'money', '<main class="screen"><p>Nothing to record.</p><button class="btn2" data-go="money">Back to Money</button></main>', 'money');
  const x = a.ask, envs = [...st.cash].sort((p, q) => (q.tithe ? 1 : 0) - (p.tithe ? 1 : 0) || p.name.localeCompare(q.name));
  const note = (label) => `<label class="stack"><span class="label">${label}</span><input class="input" id="atmNote" maxlength="60" placeholder="For example Holy day offering" value="${esc(a.note)}"></label>`;
  const body = a.mode === 'used' ? note('What was it for? (optional)') : `<section class="card stack"><p class="label" style="margin:0">How much went in each envelope?</p>
      ${envs.map((e) => `<label class="kv" style="gap:0.6rem"><span>${esc(e.name)}<div class="muted small">${usd2(envAmt(e))} now</div></span><input class="input" style="max-width:8rem" data-atmf="${e.id}" inputmode="decimal" placeholder="$0" value="${esc(a.amounts[e.id] || '')}"></label>`).join('')}
      <p style="margin:0" id="atmRest" aria-live="polite">${atmRestP()}</p></section>${note('What was the rest for? (optional)')}`;
  return shell('Cash from the ATM', 'money', `<main class="screen"><section class="card stack"><div class="amount money">${usd2(x.amount)}</div><p class="muted small" style="margin:0">From the ATM ${esc(shortDate(x.day).slice(0, 9))} · ${esc(bankLabel(BANKS.find((y) => y.id === x.acct)))}</p></section>
    ${body}${a.msg ? `<p class="bad">${esc(a.msg)}</p>` : ''}
    <button class="btn main" data-act="atmSave">Save</button><button class="btn2" data-go="money">Cancel</button></main>`, 'money');
};

S.billEdit = () => {
  const d = st.bdraft;
  return shell(d.id ? 'Change bill' : 'Add a bill', 'bill', `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" id="bName" value="${esc(d.name)}" placeholder="For example Electric"></label>
    <label class="stack"><span class="label">${d.varies ? 'About how much' : 'How much'}</span><input class="input" id="bAmt" inputmode="decimal" value="${d.amt || ''}" placeholder="For example 118"></label>
    <label class="row check"><input type="checkbox" data-act="bVaries" ${d.varies ? 'checked' : ''}> <span>Amount varies</span></label>
    <section class="card stack"><p class="label">How often</p><div class="chips">${['Every month', 'Every 2 months', 'Every 3 months', 'Every 6 months', 'Every year'].map((e) => `<button class="chip" data-act="bEvery" data-v="${e}" aria-pressed="${d.every === e}">${e}</button>`).join('')}</div></section>
    <section class="card stack"><p class="label">Next due</p><input type="date" class="input" id="bDue" value="${d.due}"></section>
    <section class="card stack"><p class="label">Paid from</p><div class="chips">${st.deposits.map((x) => `<button class="chip" data-act="bAcct" data-v="${x.id}" aria-pressed="${d.acct === x.id}">${esc(x.name)}</button>`).join('')}</div></section>
    <label class="stack"><span class="label">Who it's paid to (optional)</span><select class="input"><option>None</option><option>City Power</option></select></label>
    <label class="stack"><span class="label">Name on your bank statement (optional)</span><input class="input" id="bStmt" value="${esc(d.stmt || '')}" placeholder="For example EPB"></label>
    ${st.bankOn ? '<button class="btn2" data-act="stmtPick" data-f="b" style="margin-top:-0.4rem">Pick it from your bank charges</button>' : ''}
    <label class="stack"><span class="label">Notes</span><textarea class="input" rows="2" placeholder="For example Pay online or by phone"></textarea></label>
    <button class="btn main" data-act="billSave">Save</button>${d.id ? '<button class="btn2" data-act="billSave">Delete</button>' : ''}<button class="btn2" data-go="${d.back || 'bills'}">Cancel</button></main>`, d.back || 'bills');
};

// One card, one page (session 3a): what the bank says (read from the latest check, never copied
// onto the card) next to what she typed: rate, due day, minimum, credit limit.
const cardRate = (b) => CARDS.find((c) => b.name.startsWith(c.name))?.rate || `${b.apr ?? 24.99}%`;
const ordP = (n) => n + ([, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');
S.cardPage = () => {
  const b = st.bills.find((x) => x.id === st.cardId);
  if (!b) return shell('Card', 'bill', '<main class="screen"><p>Deleted.</p></main>', 'bills');
  const a = cardBank(b), lim = b.limit;
  const kv = (k, v) => `<div class="kv"><span>${k}</span><span style="text-align:right">${v}</span></div>`;
  const free = BANKS.filter((x) => x.kind === 'card' && !st.bankHidden[x.id] && !herCard(x));
  const pick = `<div class="chips">${free.map((x) => `<button class="chip" data-act="cardLink" data-a="${x.id}">${esc(x.name)}</button>`).join('')}${a ? '<button class="chip" data-act="cardLink" data-a="">Not connected</button>' : ''}</div>`;
  return shell(b.name, 'bill', `<main class="screen">
    ${a ? `<section class="card stack"><p class="label" style="margin:0">From your bank · checked today ${st.bankChecked || BANK_TIME}</p>
      <div class="kv total" style="border:0;padding:0"><span>Owed</span><span class="money">${usd2(a.bal)}</span></div>
      ${a.bal < 0.01 ? '<div class="small">No payment due.</div>' : ''}
      ${a.posted ? `<div class="muted small">${usd(a.posted)} posted · ${usd(Math.abs(a.posted - a.bal))} pending</div>` : ''}
      <div class="muted small">${a.tx.length ? `Last: ${txLine(a.tx[0], 'card')}` : 'No charges in the last 30 days'}</div>
      ${lim ? `<div class="progress"><span style="width:${Math.min(100, Math.round((a.bal / lim) * 100))}%"></span></div><div class="muted small">${usd(a.bal)} of ${usd0(lim)} · ${usd(lim - a.bal)} left</div>` : ''}
      <span class="muted small">${esc(a.name)}${st.bankLink[a.id]?.auto ? ', matched by its last 4 numbers' : ''}.</span></section>`
    : st.bankOn ? `<section class="card note stack"><strong>No live balance linked</strong>${st.cardRelink ? pick : '<button class="btn2" data-act="cardRelink" aria-expanded="false">Link live balance</button>'}</section>` : ''}
    <section class="card"><p class="label">Your details</p>
      ${kv('Interest rate', esc(cardRate(b)))}${kv('Payment due', `on the ${ordP(Number(b.due.slice(8)))}`)}${kv('Minimum', usd0(b.amt))}${kv('Credit limit', lim ? usd0(lim) : '<span class="muted">Not typed in</span>')}${wcDetailLines(b)}${kv('Paid from', esc(st.deposits.find((d) => d.id === b.acct).name))}</section>
    <button class="btn main" data-act="cardEdit" data-id="${b.id}">Change details</button>
    ${a ? `<button class="btn2" data-act="cardRelink" aria-expanded="${st.cardRelink}">Change which bank card this is</button>${st.cardRelink ? pick : ''}` : ''}
    <button class="btn2" data-go="${st.cardBack || 'bills'}">Back</button></main>`, st.cardBack || 'bills');
};

// Pick the charge (Jen, Dec 1): her bank's money out, to fill in a statement name from the bill or
// card form, or to match a bill paid online that Lifehack couldn't find (Find it on Money).
S.txPick = () => {
  const x = st.tpick, form = x?.form, b = !form && st.bills.find((y) => y.id === x?.id);
  const back = form === 'k' ? 'cardEdit' : form ? 'billEdit' : 'money';
  const name = form ? ((form === 'k' ? st.kdraft : st.bdraft)?.name || (form === 'k' ? 'this card' : 'this bill')) : b?.name;
  const max = form ? 30 : daysBetween(b.paid, TODAY) + 10, used = new Set([...protoUsed(), ...matchedTx()]);
  const list = BANKS.filter((a) => a.kind === 'bank' && !st.bankHidden[a.id]).flatMap((a) => a.tx.map((t, i) => ({ a, t, key: `${a.id}|${i}` })))
    .filter(({ t, key }) => t[1] < 0 && t[0] <= max && !used.has(key)).sort((p, q) => p.t[0] - q.t[0]);
  const rows = list.map(({ a, t, key }) => `<button class="evrow" data-act="tpickUse" data-k="${key}"><span class="what">${esc(t[2])}<div class="muted small" style="font-weight:400;word-break:break-word">${esc(t[2].toUpperCase())}</div><div class="muted small" style="font-weight:400">${esc(bankLabel(a))} · ${esc(t[0] === 0 ? 'today' : shortDate(addDays(TODAY, -t[0])).slice(0, 9))}${t[3] ? ' (pending)' : ''}</div></span><span class="money">${usd2(-t[1])}</span></button>`).join('');
  return shell('Pick the charge', 'bill', `<main class="screen">
    <p>${form ? `Tap the charge that paid ${esc(name)}. Lifehack looks for its words on your bank statement from then on.` : `Tap the charge that paid ${esc(name)} (${usd2(b.amt)}, marked paid ${esc(shortDate(b.paid).slice(0, 9))}).`}</p>
    <section class="card">${rows || '<p class="muted" style="margin:0">No money out of your bank that isn\'t matched already.</p>'}</section>
    <p class="muted small">Lifehack sees the last 30 days of your bank's charges.</p>
    <button class="btn2" data-go="${back}">Cancel</button></main>`, back);
};

S.cardEdit = () => {
  const c = st.kdraft;
  return shell(c.id ? 'Change card' : c.fromBank ? 'Add credit limit and due date' : 'Add a card', 'money', `<main class="screen">
    <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Card name</span><input class="input" id="kName" value="${esc(c.name)}" placeholder="For example Discover"></label><label class="stack" style="max-width:8rem"><span class="label">Last 4 numbers</span><input class="input" id="kLast4" inputmode="numeric" maxlength="4" value="${esc(c.last4 || '')}"></label></div>
    <label class="stack"><span class="label">Interest rate (APR %)</span><input class="input" inputmode="decimal" value="${c.apr ?? ''}" placeholder="For example 24.99"></label>
    <section class="card stack"><p class="label">A special rate (optional)</p><p class="small muted" style="margin:0">e.g. 0% for 12 months</p>
      <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Rate %</span><input class="input" inputmode="decimal" value="${c.promo ? '0' : ''}"></label><label class="stack" style="flex:2"><span class="label">Ends</span><input type="date" class="input" value="${c.promo ? '2027-03-31' : ''}"></label></div>
      ${(() => { const chip = (k, v, label) => `<button class="chip" data-act="kPromoP" data-k="${k}" data-v="${v}" aria-pressed="${(c[k] || (k === 'promoKind' ? 'plain' : 'purchases')) === v}">${label}</button>`;
        return `<p class="label" style="margin:0.4rem 0 0">What kind of deal is it?</p>
      <div class="stack">${chip('promoKind', 'plain', 'The rate until then; regular interest only after')}${chip('promoKind', 'deferred', 'No interest if paid in full by then')}</div>
      <p class="small muted" style="margin:0">Store cards (Home Depot, Lowe’s) are usually the second kind: if any is left on that day, they charge all the interest back to the day you bought it.</p>
      <p class="label" style="margin:0.4rem 0 0">What does it cover?</p>
      <div class="chips">${chip('promoFor', 'purchases', 'New purchases')}${chip('promoFor', 'transfers', 'A balance I moved over')}${chip('promoFor', 'both', 'Both')}</div>`; })()}</section>
    <section class="card stack"><p class="label">Payment due each month on</p><select class="input"><option>The ${c.dueDay || 2}${[, 'st', 'nd', 'rd'][c.dueDay || 2] || 'th'}</option></select></section>
    <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Minimum payment</span><input class="input" inputmode="decimal" value="${c.min ?? ''}"></label><label class="stack" style="flex:1"><span class="label">I plan to pay (optional)</span><input class="input" inputmode="decimal"></label></div>
    <label class="stack"><span class="label">Credit limit (optional)</span><input class="input" id="kLimit" inputmode="decimal" value="${c.limit ?? ''}" placeholder="For example 5000"></label>
    ${wcFormHtml(c)}
    <section class="card stack"><p class="label">Paid from</p><div class="chips">${st.deposits.map((x) => `<button class="chip" data-act="kAcct" data-v="${x.id}" aria-pressed="${(c.acct || 'b') === x.id}">${esc(x.name)}</button>`).join('')}</div></section>
    <label class="stack"><span class="label">Name on your bank statement (optional)</span><input class="input" id="kStmt" value="${esc(c.stmt || '')}" placeholder="For example DISCOVER E-PAYMENT"></label>
    ${st.bankOn ? '<button class="btn2" data-act="stmtPick" data-f="k" style="margin-top:-0.4rem">Pick it from your bank charges</button>' : ''}
    <button class="btn main" data-act="kSave">Save</button>${c.id ? '<button class="btn2" data-act="kSave">Delete</button>' : ''}<button class="btn2" data-go="${c.id ? 'cardPage' : c.back || (c.fromBank ? 'balances' : 'bills')}">Cancel</button></main>`, c.id ? 'cardPage' : 'bills');
};

// Bank and card balances (Phase 9, docs/BANK-BALANCES-PLAN.md): sample data, checked by SimpleFIN about 4 times a day.
const BANK_TIME = '7:02 am';
const BANKS = [
  { id: 'wf', name: 'Wells Fargo checking', kind: 'bank', bal: 1307.39, posted: 1427.39, tx: [[0, -120, 'Online transfer to Truist', true], [0, -42.17, 'Kroger'], [1, -41.12, 'City of Chatt Wtr Web Pmt'], [1, -70, 'Comcast'], [1, -60, 'AT&T'], [1, -100, 'ATM withdrawal 1234 Main St'], [2, -45, 'Check 1041'], [3, 800, 'Direct deposit'], [3, 200, 'Transfer from Ally savings'], [4, -23.5, 'Shell'], [20, -120, 'Online transfer to Truist']] },
  // stale: SimpleFIN hasn't sent new numbers for 4 days; Chime is OK there, so no Reconnect (Jen, Dec 4).
  { id: 'ch', name: 'Chime', kind: 'bank', bal: 145.08, stale: 4, tx: [[0, 400, 'Direct deposit', true], [4, -9.99, 'Netflix']] },
  { id: 'tr', name: 'Truist savings', kind: 'bank', bal: 610, tx: [[20, 120, 'Transfer from Wells Fargo']] },
  { id: 'al', name: 'Ally savings', kind: 'bank', bal: 250, tx: [[3, -200, 'Transfer to Wells Fargo checking'], [6, 0.21, 'Interest']] },
  { id: 'rs', name: 'Regions savings', kind: 'bank', bal: 0, tx: [] },
  { id: 'ws', name: 'Wells Fargo savings', kind: 'bank', bal: 0, tx: [] },
  { id: 'ft', name: 'Fifth Third checking', kind: 'bank', bal: 0, tx: [] },
  { id: 'pn', name: 'PNC checking', kind: 'bank', bal: 0, tx: [] },
  { id: 'fd', name: 'Fidelity 401(k)', kind: 'bank', bal: 18450.22, tx: [] },
  { id: 'dc', name: 'Discover ••4417', kind: 'card', bal: 1210.4, posted: 1147, tx: [[0, 63.4, 'Publix', true], [2, 35, 'Payment, thank you'], [2, 18.75, 'Cracker Barrel'], [3, 64.98, 'Jiffy Lube'], [3, 849, 'LOWES #01907 OOLTEWAH TN']] },
  // retry: SimpleFIN couldn't read it this time; it clears by itself, so no Reconnect (Jen, Dec 4).
  { id: 'co', name: 'Capital One ••0932', kind: 'card', bal: 480.15, retry: true, tx: [[1, 18.22, 'Walgreens']] },
  // signIn: SimpleFIN's own words when a bank wants her to sign in again; only these say Reconnect.
  { id: 'ax', name: 'American Express ••1008', kind: 'card', bal: 912.6, signIn: 'The answer or answers provided were incorrect.', tx: [[2, 54.1, 'Amazon']] },
  { id: 'ci', name: 'Citi ••7721', kind: 'card', bal: 1317.03, tx: [[5, 12.49, 'Spotify']] },
  { id: 'ko', name: "Kohl's ••2210", kind: 'card', bal: 0, tx: [] },
  { id: 'tg', name: 'Target ••5531', kind: 'card', bal: 0, tx: [] },
];
const bankShown = () => BANKS.filter((a) => !st.bankHidden[a.id]);
// Checks not taken out yet (Nov 29): taken off that account's money, so she sees what she can spend.
const ckOn = (id) => pendingTotal(st.checks, id);
// Outstanding checks (Jen, Dec 1): the sum of every check she has out, a tap to the list of them.
const ckLineP = () => (pendingTotal(st.checks) >= 0.01 ? `<button class="kv" data-go="checks" style="width:100%;background:none;border:0;border-top:1px solid var(--line);font:inherit;color:inherit;text-align:left;cursor:pointer;min-height:var(--tap)"><span>Outstanding checks</span><strong class="money">${usd2(pendingTotal(st.checks))}</strong></button>` : '');
// Every check she has out, under the account it's written from, then the cleared ones by date.
const ckLine = (c, sub) => `<button class="evrow" data-act="ckPage" data-id="${c.id}" data-back="checks"><span class="what">${esc(checkTitle(c.data))}<div class="muted small" style="font-weight:400">${sub}</div></span><span class="money">${usd2(c.data.amount)}</span></button>`;
S.checks = () => {
  const p = checksPage(st.checks), acctName = (id) => { const a = BANKS.find((x) => x.id === id); return a ? bankLabel(a) : 'No account yet'; };
  return shell('Outstanding checks', 'money', `<main class="screen">
    <button class="btn main" data-act="ckAdd" data-back="checks">${icon('plus', 24)} Write a new check</button>
    <section class="card"><div class="kv total"><span>Outstanding</span><span class="money">${usd2(p.total)}</span></div>
      ${p.groups.map((g) => `<p class="label" style="margin:0.6rem 0 0.3rem">${esc(acctName(g.acct))} · ${usd2(g.total)}</p>${g.list.map((c) => ckLine(c, `Written ${esc(shortDate(c.data.written))}${c.data.note ? ' · ' + esc(c.data.note) : ''}`)).join('')}`).join('') || '<p class="muted" style="margin:0">No checks out.</p>'}</section>
    <section class="card"><p class="label">Cleared checks</p>${p.cleared.map((c) => ckLine(c, `Cleared ${esc(shortDate(c.data.clearedOn))} · ${esc(acctName(c.data.acct))}`)).join('') || '<p class="muted" style="margin:0">None yet.</p>'}</section>
    <p class="muted small" style="margin:0">A check clears when your bank shows it taken out.</p>
    <button class="btn2" data-go="money">Back</button></main>`, 'money');
};
const ckRow = (c) => { const x = c.data, done = x.status === 'cleared';
  return `<button class="evrow" data-act="ckPage" data-id="${c.id}"><span class="what">${esc(checkTitle(x))}<div class="muted small" style="font-weight:400">${done ? `Cleared ${esc(x.clearedOn === TODAY ? 'today' : x.clearedOn === addDays(TODAY, -1) ? 'yesterday' : shortDate(x.clearedOn))}${x.tx?.pending ? ' (pending)' : ''}` : `Written ${esc(lineDay(x.written))}${x.note ? ' · ' + esc(x.note) : ''}`}</div></span><span class="money">${usd2(x.amount)}</span></button>`; };
const ckRegister = (a) => { const r = registerOf(st.checks, TODAY, a.id);
  return `<p class="label" style="margin:0.6rem 0 0.3rem">Outstanding</p>${r.open.length ? r.open.map(ckRow).join('') : '<div class="muted small">None</div>'}
    <button class="btn2" data-act="ckAdd" data-acct="${a.id}" style="margin-top:0.4rem">${icon('plus', 20)} I wrote a check</button>
    ${r.cleared.length ? `<p class="label" style="margin:0.6rem 0 0.3rem">Cleared</p>${r.cleared.map(ckRow).join('')}` : ''}`; };
// Accounts under Retirement aren't money she can spend, so In the bank leaves them out; they have
// their own line on Money at a glance (Jen, Dec 1).
const retireP = (a) => a.kind === 'bank' && st.bankLink[a.id]?.group === 'Retirement';
function bankTotals() {
  const sum = (k) => bankShown().filter((a) => a.kind === k && !retireP(a)).reduce((t, a) => t + a.bal, 0);
  const rt = bankShown().filter(retireP);
  return { bank: sum('bank'), owed: sum('card'), retire: rt.length ? rt.reduce((t, a) => t + a.bal, 0) : null, stale: bankShown().filter((a) => a.signIn).length };
}
// "Which of your accounts is this?": her paycheck accounts and her cards, or neither.
const BANK_GROUPS = ['Savings', 'Not in use', 'Retirement']; // Retirement: Jen, Nov 30
const bankGroups = () => [...BANK_GROUPS, ...[...new Set(Object.values(st.bankLink).map((l) => l.group).filter((g) => g && !BANK_GROUPS.includes(g)))].sort()];
const linkTo = (a) => st.bankLink[a.id]?.to || '';
// The bank's own name. A paycheck account takes it too, so it never shows "Account 1" (Jen, Nov 29).
const bankLabel = (a) => { const l = linkTo(a); return !l || ['bank', 'card', 'tithe'].includes(l) || st.deposits.some((d) => d.name === l) ? a.name : `${l} · ${a.name.replace(/ ••\d+$/, '')}`; };
const bankRole = (a) => (st.deposits.some((d) => d.name === linkTo(a)) ? 'pay' : linkTo(a) === 'tithe' ? 'tithe' : '');
const titheAcct = () => BANKS.find((a) => linkTo(a) === 'tithe' && !st.bankHidden[a.id]);
// Session 3a: her card for a bank card, and the bank card for one of hers (matched by their last 4
// numbers, or by her pick). The bank's numbers are read from the bank each time, never copied.
const herCard = (a) => (a?.kind === 'card' ? st.bills.find((b) => b.card && b.name === linkTo(a)) : null);
const cardBank = (b) => (st.bankOn ? BANKS.find((a) => a.kind === 'card' && linkTo(a) === b.name && !st.bankHidden[a.id]) : null);
const limitOf = (a) => herCard(a)?.limit ?? st.bankLink[a.id]?.limit;
const depBank = (depId) => BANKS.find((a) => a.id === st.deposits.find((x) => x.id === depId)?.acct);
const checkAccts = () => bankShown().filter((a) => a.kind === 'bank' && !st.bankLink[a.id]?.group);
const withCard = (n) => (/card$/i.test(n) ? n : n + ' card');
// Second tithe still to move: each paycheck since she picked the account, not yet Paid it.
const titheOwed = () => (titheAcct() ? st.paychecks.filter((p) => p.payday >= '2026-11-01' && !st.titheMoves[p.payday]).map((p) => ({ payday: p.payday, amount: titheOf(p.total) })) : []);
// "Looks paid": a charge in her bank with the bill's statement name, or its exact amount (Jen, Nov 29).
// A statement name matches by its words, in any order (Jen, Dec 1), as core/bank.js nameMatches.
const sqP = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const nameMatchP = (name, desc) => sqP(name).length >= 3 && String(name).toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean).every((w) => sqP(desc).includes(w));
const matchedTx = () => new Set(st.bills.filter((b) => b.tx).map((b) => b.tx));
function billHint(b) {
  if (!st.bankOn || b.paid) return null;
  const used = protoUsed();
  for (const a of BANKS.filter((x) => x.kind === 'bank')) for (const t of a.tx) {
    const key = `${a.id}|${a.tx.indexOf(t)}`;
    if (t[1] >= 0 || t[0] > 10 || used.has(key)) continue; // a charge used by a check, another bill, a move or the ATM isn't offered for a bill
    if ((b.stmt && nameMatchP(b.stmt, t[2])) || (!b.varies && !b.card && -t[1] === b.amt)) return { amt: -t[1], desc: t[2], ago: t[0], key };
  }
  return null;
}
// "Looks like it came": money in to the bank account matched to that paycheck account.
// Session 6a: one rule for "is this pay?" (as the Tithes calculator): money her bank calls a
// direct deposit or a check deposit, near the day it's expected, a fixed amount within $1, and
// not one she set aside with Not my paycheck. Money moved in from her savings never counts.
const PAY_IN = /^(Direct deposit|Check deposit)$/;
function depHint(d) {
  if (!st.bankOn) return null;
  const a = BANKS.find((x) => linkTo(x) === d.name);
  const i = a ? a.tx.findIndex((x, j) => x[1] > 0 && x[0] <= 3 && PAY_IN.test(x[2]) && !st.depNot[`${a.id}|${j}`] && (d.fixed == null || Math.abs(x[1] - d.fixed) <= 1)) : -1;
  if (i < 0) return null;
  const t = a.tx[i];
  return { amt: t[1], ago: t[0], pending: t[3], desc: t[2], bank: a.name, key: `${a.id}|${i}` };
}
const agoDay = (n) => (n === 0 ? 'today' : n === 1 ? 'yesterday' : shortDate(addDays(TODAY, -n)).slice(0, 3));
// Session 6b (docs/PAYDAY-PLAN.md): the sample's charges as core/moves.js reads them, the charges
// already used (a cleared check, a bill's payment, an ATM withdrawal), and the moves between her
// own bank accounts. The same rules as the app.
const protoAccts = () => BANKS.filter((a) => !st.bankHidden[a.id]).map((a) => ({ id: a.id, kind: a.kind, tx: a.tx.map((t, i) => ({ id: String(i), amount: a.kind === 'card' ? -t[1] : t[1], desc: t[2], day: addDays(TODAY, -t[0]), pending: !!t[3] })) }));
function protoBase() {
  const out = new Set(st.checks.filter((c) => c.data.status === 'cleared' && c.data.tx?.key).map((c) => c.data.tx.key));
  for (const b of st.bills) if (b.paid && b.tx) out.add(b.tx);
  for (const a of protoAccts()) if (a.kind === 'bank') for (const t of a.tx) if (isAtm(t.desc, t.amount)) out.add(a.id + '|' + t.id);
  // A big purchase or car service kept from a charge (C3): never a bill's payment, a check or a move.
  for (const k of keptKeys(keptOf(st.purchases, st.carService), protoAccts(), out)) out.add(k);
  return out;
}
const protoMoves = () => (st.bankOn ? findMoves(protoAccts(), { held: protoBase(), notMove: new Set(st.notMove), noIn: titheAcct() ? [titheAcct().id] : [], isPay: (d) => PAY_IN.test(d) }) : {});
const protoUsed = () => new Set([...protoBase(), ...Object.keys(protoMoves())]);
// Every charge already used (C3), as the app's heldNow: the above, and second tithe's money in and out.
const heldP = () => { const out = protoUsed(); for (const k of Object.keys(moveLabelsP())) out.add(k); return out; };
// What a charge says it was: "Moved to Truist savings" (a move, or second tithe's), with Not a move.
function moveLabelsP() {
  const out = {}, name = (id) => bankLabel(BANKS.find((a) => a.id === id));
  for (const [k, m] of Object.entries(protoMoves())) out[k] = { text: `Moved ${m.dir} ${name(m.acct)}`, undo: true };
  const ta = titheAcct();
  for (const m of Object.values(st.titheMoves)) {
    if (!ta || !m.from) continue;
    const i = ta.tx.findIndex((t) => t[1] === m.amount && addDays(TODAY, -t[0]) === m.on), f = BANKS.find((a) => a.id === m.from);
    const j = f ? f.tx.findIndex((t) => t[1] === -m.amount && addDays(TODAY, -t[0]) <= m.on && addDays(TODAY, -t[0]) >= addDays(m.on, -4)) : -1;
    if (i >= 0) out[`${ta.id}|${i}`] = { text: `Moved from ${name(m.from)}` };
    if (j >= 0) out[`${f.id}|${j}`] = { text: `Moved to ${name(ta.id)}` };
  }
  return out;
}
const moveNoteP = (labels, a, i) => { const l = labels[`${a.id}|${i}`]; return l ? `<div class="small" style="font-weight:700">${esc(l.text)}${l.undo ? ` · <button class="link" style="min-height:0;padding:0" data-act="notMove" data-k="${a.id}|${i}">Not a move</button>` : ''}</div>` : ''; };
// ATM withdrawals still to ask about: not answered with No thanks, Used it to pay something, or an envelope line.
const atmAsksP = () => (st.bankOn ? atmAsks(protoAccts(), { today: TODAY, answered: [...st.atmDone.filter((x) => !x.split), ...st.cashMoves.map((m) => m.data.atm).filter(Boolean)] }) : []);
function atmCardsP() {
  return atmAsksP().slice(0, 2).map((x) => `<section class="card note stack" style="margin-top:0">${icon('money', 28)}<div><strong>${usd2(x.amount)} cash from the ATM, ${esc(shortDate(x.day))}</strong>
      <div class="small">${esc(bankLabel(BANKS.find((a) => a.id === x.acct)))}${x.pending ? ' · pending' : ''}</div></div>
    <p style="margin:0">Would you like to record what it was used for?</p>
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="atmOpen" data-k="${x.key}" data-v="split">Put some in envelopes</button><button class="btn2" data-act="atmOpen" data-k="${x.key}" data-v="used">Used it to pay something</button></div>
    <div class="row"><button class="btn2" data-act="atmNo" data-k="${x.key}">No thanks</button></div></section>`).join('');
}
const atmRestP = () => { const a = st.atm; if (!a) return ''; const rest = Math.round((a.ask.amount - Object.values(a.amounts).reduce((t, v) => t + (Number(String(v || '').replace(/[$,\s]/g, '')) || 0), 0)) * 100) / 100;
  return rest < -0.004 ? `<span class="bad">That's ${usd2(-rest)} more than you took out.</span>` : `Used to pay something: <strong class="money">${usd2(Math.max(0, rest))}</strong>`; };
const txLine = (t, kind) => {
  const [ago, amt, desc, pending] = t, plus = kind === 'bank' ? amt > 0 : amt < 0;
  // As the app (Jen, Dec 1): cents, the bank's words tidied, and the day in full.
  return `${plus ? '+' : ''}${usd2(Math.abs(amt))} ${esc(bankCore.cleanDescription(desc))}${pending ? ' (pending)' : ''}, ${esc(ago === 0 ? 'today' : ago === 1 ? 'yesterday' : shortDate(addDays(TODAY, -ago)))}`;
};
// "What kind of bank account is this?" (Jen, Nov 30): one dropdown, then only what that answer
// needs. Every paycheck account is offered (session 3d): one already on another bank account says
// so, and picking it moves it here (one bank account per paycheck account). Used on Balances
// for a new account and on an account's page in My money places (with its answer picked).
const ACCT_KINDS = [['pay', 'An account I get paychecks in'], ['tithe', 'An account for my second tithes'], ['bank', 'Another bank account'], ['card', "None; it's a credit card"]];
const kindNow = (a) => (depOf(a) ? 'pay' : linkTo(a) === 'tithe' ? 'tithe' : linkTo(a) === 'bank' ? 'bank' : '');
function kindAsk(a) {
  const kind = st.bankKind?.acct === a.id ? st.bankKind.v : kindNow(a), g = st.bankLink[a.id]?.group || '', naming = st.bankGroupFor === a.id;
  const opt = (v, l, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(l)}</option>`;
  const moving = st.deposits.filter((d) => BANKS.some((x) => x.id !== a.id && linkTo(x) === d.name && !st.bankHidden[x.id]));
  const tagged = kind === kindNow(a) && kind === 'bank';
  return `<label class="stack" style="gap:0.3rem"><span>What kind of bank account is this?</span>
      <select class="input" id="bankKind" data-id="${a.id}">${opt('', 'Pick one', !kind)}${ACCT_KINDS.map(([v, l]) => opt(v, l, kind === v)).join('')}</select></label>
    ${kind === 'pay' ? `<span>Which paycheck account?</span><div class="chips">${st.deposits.map((d) => `<button class="chip" data-act="placeFor" data-id="${a.id}" data-v="${esc(d.name)}" data-g="" aria-pressed="${linkTo(a) === d.name}">${esc(d.name)}</button>`).join('')}</div>
      ${moving.length ? `<span class="small">${esc(moving.map((d) => d.name).join(' and '))} ${moving.length === 1 ? 'is' : 'are'} on another bank account now. Picking ${moving.length === 1 ? 'it' : 'one'} moves it here.</span>` : ''}
      <button class="btn2" data-act="kindNewPay">${icon('plus', 20)} Add new paycheck account</button>` : ''}
    ${kind === 'bank' ? `<label class="stack" style="gap:0.3rem"><span>Do you want to add it to a filtered list?</span>
      <select class="input" id="bankTag" data-id="${a.id}">${opt('', 'Pick one', !tagged && !naming)}${opt('-', 'No thanks', tagged && !g && !naming)}${bankGroups().map((x) => opt(x, `Yes, tag it ${x}`, tagged && g === x && !naming)).join('')}${opt('+', 'Yes, a new tag', naming)}</select></label>
      ${naming ? `<div class="row"><input class="input" id="bankGroupName" maxlength="24" placeholder="For example Old accounts" value="${esc(st.bankGroupText)}" style="flex:1"><button class="btn" data-act="bankGroupSave" data-id="${a.id}">Save</button></div>` : ''}` : ''}`;
}
// A bank card not linked to one of her cards (Jen, Nov 30), right in its row:
// one of her cards with no live balance has the same last 4 -> "Link to app record: Kohl's card ••2210", one tap;
// some have no live balance but none match -> Add, and "Look for possible matches" lists them here;
// none -> Add credit limit and due date. Always "It's a bank account" and Hide it.
function cardTools(a) {
  const free = st.bills.filter((b) => b.card && !cardBank(b)), l4 = (/(\d{4})$/.exec(a.name) || [])[1];
  const same = l4 ? free.filter((b) => b.last4 === l4) : [];
  const link = (b, cls) => `<button class="${cls}" data-act="cardLinkBank" data-id="${a.id}" data-c="${b.id}" style="margin-top:0.5rem;width:100%">Link to app record: ${esc(b.name)}${b.last4 ? ` ••${esc(b.last4)}` : ''}</button>`;
  return `${same.map((b) => link(b, 'btn')).join('')}
    <button class="${same.length ? 'btn2' : 'btn'}" data-act="cardFromBank" data-id="${a.id}" style="margin-top:0.5rem;width:100%">${icon('plus', 20)} Add credit limit and due date</button>
    ${free.length && !same.length ? (st.cardLook === a.id ? `<p class="label" style="margin:0.6rem 0 0.3rem">Possible matches</p>${free.map((b) => link(b, 'btn2')).join('')}`
      : `<button class="btn2" data-act="cardLook" data-id="${a.id}" style="margin-top:0.5rem;width:100%">Look for possible matches</button>`) : ''}
    <div class="row" style="margin-top:0.5rem"><button class="btn2" data-act="bankMatch" data-id="${a.id}" data-v="bank" data-g="">It's a bank account</button><button class="btn2" data-act="bankHide" data-id="${a.id}">Hide it</button></div>`;
}
S.balances = () => {
  // Not connected yet: paste the setup token from SimpleFIN. On her phone only; a helper's
  // phone has no Balances at all (Jen, Nov 29), so Money there shows bills only.
  if (!st.bankOn) return shell('Connect my banks', 'money', `<main class="screen">
    <p>Lifehack can show every bank balance and what you owe on each card, with the last charge, and check them by itself about 4 times a day.</p>
    <section class="card stack"><p class="label">1. On SimpleFIN</p><p style="margin:0">Sign in at <strong>bridge.simplefin.org</strong>, make a <strong>setup token</strong> for a new app (for Lifehack), and copy it.</p>
      <button class="btn2" data-act="bankSite">Open SimpleFIN</button></section>
    <section class="card stack"><p class="label">2. Here</p><label class="stack"><span>Paste the setup token</span><textarea class="input" id="bankToken" rows="3" placeholder="A long line of letters and numbers">${esc(st.bankToken)}</textarea></label>
      <button class="btn main" data-act="bankConnect">Connect</button></section>
    <p class="muted small">Only your own phones can open your balances. Helpers' phones don't see them. Lifehack can only look; it can't move money.</p>
    <button class="btn2" data-go="money">Cancel</button></main>`, 'money');
  // Accounts or Cards (Jen, Nov 29): two tiles at the top, and only that kind below.
  const tab = st.bankTab === 'card' ? 'card' : 'bank', mine = (a) => a.kind === tab;
  const ask = tab === 'card' ? null : BANKS.find((a) => a.id === st.bankAsk && !linkTo(a) && mine(a)) || BANKS.find((a) => !linkTo(a) && !st.bankHidden[a.id] && mine(a));
  const toMatch = (k) => BANKS.filter((a) => a.kind === k && !linkTo(a) && !st.bankHidden[a.id]).length;
  const bk = bankTotals();
  const byBal = (x, y) => y.bal - x.bal || x.name.localeCompare(y.name);
  // A card's limit (she types it; SimpleFIN doesn't send one): a little bar of how much is used.
  const bar = (a) => { const lim = limitOf(a); if (a.kind !== 'card' || !lim) return ''; const pct = Math.min(100, Math.round((a.bal / lim) * 100));
    return `<div class="stack" style="gap:0.2rem;margin-top:0.3rem"><div class="progress"><span style="width:${pct}%;${pct >= 90 ? 'background:var(--amber)' : ''}"></span></div><div class="muted small">${usd2(a.bal)} of ${usd0(lim)} · ${usd2(lim - a.bal)} left</div></div>`; };
  const roleText = (a) => (bankRole(a) === 'pay' ? 'Paycheck goes here' : bankRole(a) === 'tithe' ? 'Second tithe account' : '');
  const row = (a) => {
    const open = st.bankOpen === a.id, lim = st.bankLink[a.id]?.limit, mineC = herCard(a);
    return `<div class="billrow" style="flex-direction:column;align-items:stretch"><button data-act="bankOpen" data-id="${a.id}" style="all:unset;cursor:pointer;display:block;min-height:56px" aria-expanded="${open}">
      <div class="kv" style="border:0;padding:0"><span class="title">${esc(bankLabel(a))}${roleText(a) ? `<div class="muted small" style="font-weight:400">${roleText(a)}</div>` : ''}</span><strong class="money">${a.kind === 'bank' && ckOn(a.id) >= 0.01 ? `${usd2(toSpend(a.bal, ckOn(a.id)))}<div class="muted small" style="font-weight:400;text-align:right">to spend</div>` : `${usd2(a.bal)}${a.kind === 'card' ? ' owed' : ''}`}</strong></div>
      ${a.kind === 'bank' && ckOn(a.id) >= 0.01 ? `<div class="muted small">${usd2(a.bal)} available · ${usd2(ckOn(a.id))} in checks written</div>` : ''}
      ${a.posted ? `<div class="muted small">${usd2(a.posted)} posted · ${usd2(Math.abs(a.posted - a.bal))} pending</div>` : ''}
      <div class="muted small">${a.tx.length ? `Last: ${txLine(a.tx[0], a.kind)}` : 'No charges in the last 30 days'}</div>${bar(a)}
      ${a.kind === 'card' && !mineC ? '<div class="small" style="color:var(--amber)">Needs credit limit and due date</div>' : ''}</button>
      ${a.signIn ? `<div class="note" style="margin:0.3rem 0 0">${esc(a.signIn)}
      <button class="btn2" data-act="bankFix" style="margin-top:0.4rem;display:block;width:100%">Reconnect</button></div>` : a.stale ? `<div class="note" style="margin:0.3rem 0 0">Not updated since ${esc(shortDate(addDays(TODAY, -a.stale)).slice(0, 3))}. Your bank hasn’t sent new numbers yet.</div>` : a.retry ? '<div class="note" style="margin:0.3rem 0 0">Couldn’t update this time. Lifehack tries again at the next check.</div>' : ''}
      ${open ? `<div style="padding-top:0.3rem">${a.kind === 'bank' ? ckRegister(a) : ''}<p class="label" style="margin:0.6rem 0 0.3rem">Recent</p>${a.tx.length ? ((labels, kx) => (st.bankAllTx?.[a.id] ? a.tx : a.tx.slice(0, 15)).map((t, i) => `<div class="muted small" style="padding:0.25rem 0">${txLine(t, a.kind)}${moveNoteP(labels, a, i)}${chargeKeepHtml(buyIo, kx, a.id, { id: String(i), amount: a.kind === 'card' ? -t[1] : t[1], desc: t[2] })}</div>`).join(''))(moveLabelsP(), keepCx(buyIo)) : '<div class="muted small">None in the last 30 days.</div>'}
      ${a.tx.length > 15 && !st.bankAllTx?.[a.id] ? `<button class="link small" data-act="bankAllTx" data-id="${a.id}">Show all ${a.tx.length}</button>` : ''}
        ${a.kind === 'card' && mineC ? `<div class="row" style="margin-top:0.5rem"><button class="btn2" data-act="cardPage" data-id="${mineC.id}">Open ${esc(mineC.name)}</button><button class="btn2" data-act="bankHide" data-id="${a.id}">Hide it</button></div>`
        : a.kind === 'card' ? cardTools(a)
        : `${st.kindOpen === a.id ? `<div class="stack" style="margin-top:0.5rem">${kindAsk(a)}</div>` : ''}<div class="row" style="margin-top:0.5rem"><button class="btn2" data-act="bankRelink" data-id="${a.id}" aria-expanded="${st.kindOpen === a.id}">Change account type</button><button class="btn2" data-act="bankHide" data-id="${a.id}">Hide it</button></div>`}</div>` : ''}</div>`;
  };
  const foldRow = (key, title, list, kind) => { const open = !!st.bankFolds[key];
    return `<button class="foldrow" data-act="bankFold" data-k="${esc(key)}" aria-expanded="${open}"><span><span class="title">${esc(title)}</span><div class="muted small">${list.length} ${kind}${list.length === 1 ? '' : 's'}${kind === 'account' ? ` · ${usd2(list.reduce((t, a) => t + a.bal, 0))}` : ''}</div></span><span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></button>${open ? list.map(row).join('') : ''}`; };
  const banks = bankShown().filter((a) => a.kind === 'bank');
  const topBanks = [...st.deposits.map((d) => banks.find((a) => linkTo(a) === d.name)).filter(Boolean), ...banks.filter((a) => linkTo(a) === 'tithe'), ...banks.filter((a) => !bankRole(a) && !st.bankLink[a.id]?.group).sort(byBal)];
  const groupRows = bankGroups().map((g) => [g, banks.filter((a) => !bankRole(a) && st.bankLink[a.id]?.group === g).sort(byBal)]).filter(([, l]) => l.length).map(([g, l]) => foldRow('g:' + g, g, l, 'account')).join('');
  const cardsShown = bankShown().filter((a) => a.kind === 'card').sort(byBal), zero = cardsShown.filter((a) => !a.bal);
  const hidden = BANKS.filter((a) => st.bankHidden[a.id] && mine(a));
  const tile = (k, ic, title, total, owed) => `<button class="tile ${k === 'card' ? 't-yellow' : 't-green'}" data-act="bankTab" data-k="${k}" aria-pressed="${tab === k}">${icon(ic, 30)}<span>${title}</span>
    <span class="money">${usd2(total)}${owed ? ' owed' : ''}</span>${toMatch(k) && tab !== k ? `<span class="small" style="font-weight:400">${toMatch(k)} new to set up</span>` : ''}</button>`;
  const chip = (id, v, l, g = '') => `<button class="chip" data-act="bankMatch" data-id="${id}" data-v="${esc(v)}" data-g="${esc(g)}">${esc(l)}</button>`;
  const askCard = !ask ? '' : ask.kind === 'card' ? `<section class="card note stack"><strong>Link to app record: ${esc(ask.name)}</strong>
      <div class="chips">${st.bills.filter((b) => b.card && !cardBank(b)).map((b) => chip(ask.id, b.name, b.name)).join('')}<button class="chip" data-act="cardFromBank" data-id="${ask.id}">+ Add credit limit and due date</button>${chip(ask.id, 'card', 'Not one of my cards')}${chip(ask.id, 'bank', "It's a bank account")}</div></section>`
    : `<section class="card note stack"><strong>What is this account? ${esc(ask.name)}</strong>${kindAsk(ask)}</section>`;
  return shell('Balances', 'money', `<main class="screen">
    <div class="tiles banktiles">${tile('bank', 'money', 'Accounts', bk.bank)}${tile('card', 'bill', 'Cards', bk.owed, true)}</div>
    ${askCard}
    <p class="muted" style="margin:0">Checked ${esc(shortDate(TODAY))}, ${st.bankChecked ? 'just now' : BANK_TIME}</p>
    ${tab === 'bank' ? `<section class="card"><div class="kv total"><span>In the bank</span><span class="money">${usd2(bk.bank)}</span></div>${ckLineP()}${topBanks.map(row).join('')}${groupRows}</section>`
    : `<section class="card"><div class="kv total"><span>Owed on cards</span><span class="money">${usd2(bk.owed)}</span></div>${cardsShown.filter((a) => a.bal).map(row).join('')}${zero.length ? foldRow('zero', 'No balance', zero, 'card') : ''}</section>`}
    ${hidden.length ? `<section class="card stack"><p class="label">Hidden</p>${hidden.map((a) => `<div class="kv"><span>${esc(a.name)}</span><button class="btn2" data-act="bankShow" data-id="${a.id}">Show it</button></div>`).join('')}<p class="muted small" style="margin:0">Not counted in totals.</p></section>` : ''}
    <p class="muted small" style="margin:0">Updated about 4 times a day.</p>
    <button class="btn main" data-act="bankCheck">Check now</button>
    <button class="btn2" data-act="bankStop">Stop checking my banks</button>
  </main>`, 'money');
};

// Write down a check (Nov 29): how much, which account, to, number, when, a note.
S.ckAdd = () => {
  const x = st.ckDraft, accts = bankShown().filter((a) => a.kind === 'bank' && (!st.bankLink[a.id]?.group || a.id === x.acct));
  const names = [...new Set([...st.bills.map((b) => b.name), ...st.checks.map((c) => c.data.to).filter(Boolean)])].sort();
  return shell('I wrote a check', 'money', `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">How much</p><div class="amount money" aria-live="polite">${usd2(Number(x.pad || 0))}</div>${tPad('ckPad')}</section>
    <section class="card stack"><p class="label" style="margin:0">Account</p><div class="chips">${accts.map((a) => `<button class="chip" data-act="ckAcct" data-acct="${a.id}" aria-pressed="${x.acct === a.id}">${esc(bankLabel(a))}</button>`).join('')}</div></section>
    <label class="stack"><span class="label">To (optional)</span><input class="input" id="ckTo" list="ckNames" maxlength="40" placeholder="For example Church" value="${esc(x.to)}"><datalist id="ckNames">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist></label>
    <label class="stack"><span class="label">Check number (optional)</span><input class="input" id="ckNo" inputmode="numeric" maxlength="8" placeholder="For example 1042" value="${esc(x.checkNo)}"></label>
    <label class="stack"><span class="label">Written</span><input class="input" type="date" id="ckWritten" value="${esc(x.written)}" max="${TODAY}"></label>
    <label class="stack"><span class="label">Note (optional)</span><input class="input" id="ckNote" maxlength="60" value="${esc(x.note)}"></label>
    <p class="muted small" style="margin:0">Also for other payments that haven't cleared, like a bill paid by mail.</p>
    ${x.msg ? `<p class="bad">${esc(x.msg)}</p>` : ''}
    <button class="btn main" data-act="ckSave" ${Number(x.pad || 0) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-go="${st.ckAddBack || 'balances'}">Cancel</button></main>`, st.ckAddBack || 'balances');
};
S.ckPage = () => {
  const c = st.checks.find((x) => x.id === st.ckId);
  if (!c) return shell('Check', 'money', '<main class="screen"><p>Deleted.</p></main>', st.ckBack || 'balances');
  const x = c.data, a = BANKS.find((y) => y.id === x.acct);
  const kv = (k, v) => (v ? `<div class="kv"><span>${k}</span><span>${esc(v)}</span></div>` : '');
  return shell('Check', 'money', `<main class="screen">
    <section class="card"><div class="kv total"><span>${esc(checkTitle(x))}</span><span class="money">${usd2(x.amount)}</span></div>
      ${kv('Written', shortDate(x.written))}${kv('Account', a ? bankLabel(a) : 'No account yet')}${kv('Paid', x.from?.bill ? st.bills.find((b) => b.id === x.from.bill)?.name : x.from?.firstTithe ? 'First tithe' : '')}${kv('Note', x.note)}
      ${x.status === 'cleared' ? `${kv('Cleared', shortDate(x.clearedOn))}${x.auto ? `<p class="muted small" style="margin:0.4rem 0 0">Your bank shows it${x.tx?.pending ? ' (pending)' : ''}, so Lifehack marked it.</p>` : ''}` : ''}</section>
    ${x.status === 'pending' ? `<button class="btn main" data-act="ckClear">Mark cleared</button><button class="btn2" data-act="ckCancel">Cancel this check</button><p class="muted small" style="margin:0">${x.from?.bill ? ` ${esc(st.bills.find((b) => b.id === x.from.bill)?.name || 'The bill')} goes back to Due.` : x.from?.firstTithe ? ' Your first tithe goes back to not sent.' : ''}</p>`
      : x.auto ? '<button class="btn2" data-act="ckNot">Not this one</button>'
      : '<button class="btn2" data-act="ckNot">Mark outstanding</button>'}
    <button class="btn2" data-go="${st.ckBack || 'balances'}">Back</button></main>`, st.ckBack || 'balances');
};

// Payoff calculator and which card (sample cards), with the app's month-by-month math.
// Her cards, named as on her bills and cards list (Jen, Dec 1: as the app). Kohl's has 0% until March.
const CARDS = [{ id: 'd', name: 'Discover card', apr: 24.99, promoApr: null, promoEnds: '', rate: '24.99%' }, { id: 'v', name: 'Visa card', apr: 19.99, promoApr: null, promoEnds: '', rate: '19.99%' }, { id: 's', name: "Kohl's card", apr: 29.99, promoApr: 0, promoEnds: '2027-03-31', promoKind: 'deferred', promoFor: 'purchases', rate: 'No interest if paid in full by March 2027, then 29.99%' }];
// Session 3a: a card matched to her bank starts from what she really owes on it.
const owedOn = (c) => { const b = st.bills.find((x) => x.card && x.name === withCard(c.name)), a = b && cardBank(b); return a && a.bal > 0 ? a.bal : null; };
function payoffHtml() {
  const o = st.payoff, n = o.months, owed = owedOn(CARDS[o.card]);
  if (o.amt === 'owed' && owed == null) o.amt = 1000;
  const bal = o.amt === 'owed' ? owed : o.amt;
  const ranked = rankCards(CARDS, bal, n, TODAY), pick = ranked.find((r) => r.card === CARDS[o.card]) || ranked[0], p = pick.plan, c = pick.card;
  const promoWarn = c.promoApr != null && !pick.covered;
  const chips = (key, list) => list.map(([v, l]) => `<button class="chip" data-act="payoff" data-k="${key}" data-v="${v}" aria-pressed="${o[key] === v}">${l}</button>`).join('');
  return `<section class="card stack"><p class="label">Payoff calculator</p>
    <div><strong>On which card?</strong><div class="chips" style="margin-top:0.4rem">${chips('card', CARDS.map((x, i) => [i, `${x.name} · ${x.rate}`]))}</div></div>
    <div><strong>How much?</strong><div class="chips" style="margin-top:0.4rem">${chips('amt', [...(owed != null ? [['owed', `What you owe · ${usd(owed)}`]] : []), [500, '$500'], [1000, '$1,000'], [2500, '$2,500']])}</div>
      <input class="input" inputmode="decimal" placeholder="Or type an amount" style="margin-top:0.4rem">
      ${owed != null && o.amt === 'owed' ? `<p class="muted small" style="margin:0.3rem 0 0">What your bank shows you owe on ${esc(CARDS[o.card].name)}, checked ${esc(shortDate(TODAY))}, ${BANK_TIME}.</p>` : ''}</div>
    <div><strong>Pay it off in</strong><div class="chips" style="margin-top:0.4rem">${chips('months', [3, 6, 12, 18, 24].map((m) => [m, m + ' months']))}</div></div>
    <div class="kv total"><span>${usd2(p.payment)} a month</span><span class="small">paid off about ${esc(mdyShort(p.doneOn))}</span></div>
    <div class="kv"><span>Interest</span><span class="money">${usd2(p.interest)} total</span></div>
    ${promoWarn ? `<div class="note" style="margin:0">${c.promoKind === 'deferred' ? `${esc(c.name)}'s deal ends ${esc(shortDate(c.promoEnds))}. About ${usd0(Math.round(p.promoLeft || 0))} would be left then, so they'd charge back about ${usd0(Math.round(p.backInterest || 0))} of interest from the day you bought it.` : `${esc(c.name)}'s 0% ends ${esc(shortDate(c.promoEnds))}. About ${usd0(Math.round(p.promoLeft || 0))} would be left then, and that gets charged interest.`}</div>` : ''}
    ${wcLinkHtml()}
    <p class="muted small" style="margin:0">Estimates, not financial advice.</p></section>`;
}

// ---------- Which card should I use? (Phase 15, docs/WHICH-CARD-PLAN.md) ----------
// The page and its taps are the app's own (js/screens/cardview.js, built in); this is what they
// read, from the sample cards, bills, paychecks and bank, by the app's rules (screens/money.js wcAccounts).
const WC_EVERY = { 'Every month': 1, 'Every 2 months': 2, 'Every 3 months': 3, 'Every 6 months': 6, 'Every year': 12 };
function wcAccountsP(to) {
  const fixed = st.deposits.reduce((t, d) => t + (d.fixed ?? 0), 0), last = st.paychecks[st.paychecks.length - 1];
  const usual = (d) => (d.fixed != null ? d.fixed : last ? last.total - fixed : null);
  const total = st.deposits.reduce((t, d) => t + (usual(d) ?? 0), 0), tithes = 2 * titheOf(total);
  const amountOf = (b) => { const a = b.card ? cardBank(b) : null; return a ? Math.min(b.amt, Math.round(a.bal * 100) / 100) : b.amt; };
  const mine = st.bills.filter((b) => !(b.card && cardBank(b) && cardBank(b).bal < 0.01));
  const names = mine.map((b) => b.stmt).filter(Boolean), amounts = mine.map(amountOf), used = protoUsed();
  const out = {};
  for (const d of st.deposits) {
    const a = st.bankOn ? BANKS.find((x) => x.id === d.acct && !st.bankHidden[x.id]) : null;
    const why = !st.bankOn ? 'The $200 isn’t checked yet: your bank balances come at the next check.' : !a ? `The $200 isn’t checked for ${d.name}: match it on Balances.` : '';
    const bills = [];
    for (const b of mine.filter((x) => x.acct === d.id)) {
      const first = b.paid ? b.next || addDays(b.due, 30) : b.due, step = b.card ? 1 : WC_EVERY[b.every] || 1, hint = billHint(b);
      for (let i = 0, day = first; day <= to && i < 60; i++, day = addMonths(first, i * step)) if (!(day === first && hint)) bills.push({ name: b.name, amount: amountOf(b), date: day });
    }
    const amt = usual(d), rest = d.fixed == null, pay = [];
    if (amt != null) for (let k = -1; k < 12; k++) {
      const day = depDay(addDays(st.pay.next, k * st.pay.every), d);
      if (day > TODAY && day <= to) pay.push({ date: day, amount: rest ? Math.round((amt - tithes) * 100) / 100 : amt, text: rest ? `Paycheck ${wcDay(day)}, after both tithes` : `Paycheck ${wcDay(day)}` });
    }
    const lines = a ? a.tx.map((t, i) => ({ t, key: `${a.id}|${i}` })).filter(({ t, key }) => t[1] < 0 && t[0] <= 30 && (!used.has(key) || isAtm(t[2], t[1]))).map(({ t }) => ({ amount: -t[1], desc: t[2] })) : null;
    const estimate = lines ? everydayWeekly(lines, { names, amounts }) : 0, typed = st.everyday?.[d.id];
    out[d.id] = { id: d.id, name: d.name, why, inBank: a ? a.bal : 0, checks: a ? ckOn(a.id) : 0, bills, pay, weekly: typed ?? estimate, typed: typed != null, estimate };
  }
  return out;
}
const wcIoP = {
  st,
  cards: () => st.bills.filter((b) => b.card).map((b) => {
    const c = CARDS.find((x) => b.name.startsWith(x.name)) || { apr: b.apr ?? 24.99, promoApr: null, promoEnds: '' }, a = cardBank(b);
    return { id: b.id, name: b.name, apr: c.apr, promoApr: c.promoApr ?? null, promoEnds: c.promoEnds || '', promoKind: c.promoKind, promoFor: c.promoFor, dueDay: Number((b.next && b.paid ? b.next : b.due).slice(8)), limit: b.limit, owed: a ? a.bal : null, from: b.acct, cashBack: b.cashBack, storeName: b.storeName, storePct: b.storePct, closeDay: b.closeDay };
  }),
  accounts: (to) => wcAccountsP(to),
  saveWeekly: async (id, v) => { st.everyday = { ...(st.everyday || {}) }; if (v == null) delete st.everyday[id]; else st.everyday[id] = v; },
  today: () => TODAY, canEdit: () => true, render: () => render(), toast: (t) => toast(t), go: (screen) => go(screen),
};
S.whichCard = () => shell('Which card should I use?', 'card', wcPageHtml(wcIoP), 'money');

// I got paid: Wednesday's flat amount is one tap; Thursday's "what's left" is typed. Once both
// are in, she sees the whole paycheck and records both tithes from the total.
S.paycheck = () => {
  const typing = st.deposits.find((d) => d.id === st.pcFrom?.d) || st.deposits.find((d) => d.fixed == null);
  const amt = (d) => (d.id === typing.id ? Number(st.pad || (d.fixed ?? 800)) : st.got[d.id] ?? d.fixed ?? 800);
  const last = st.paychecks[st.paychecks.length - 1];
  const total = st.deposits.reduce((t, d) => t + amt(d), 0);
  const next2 = addDays(st.pay.next, st.pay.every);
  const bills = billsView().total;
  const v = paycheckView(total, bills);
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  return shell('I got paid', 'money', `<main class="screen">
    <section class="card stack"><p class="label">${esc(typing.name)}: how much came in?</p><div class="amount money">${usd2(amt(typing))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    <section class="card"><p class="label">Your ${esc(shortDate(st.pay.next))} paycheck</p>
      ${st.deposits.map((d) => `<div class="kv"><span>${esc(d.name)}${d.fixed != null ? ` <span class="muted small">· came ${esc(dayName(depDay(st.pay.next, d)))}</span>` : ''}</span><span class="money">${usd2(amt(d))}</span></div>`).join('')}
      <div class="kv total"><span>Take-home pay</span><span class="money">${usd2(total)}</span></div>
      <div class="kv"><span>Second tithe (10%)<br><span class="muted small">Counted by itself${titheAcct() ? ', to move to your tithe account' : ''}</span></span><span class="money">${usd2(v.second)}</span></div>
      <div class="kv"><span>First tithe (10%)<br><span class="muted small">To pay. Record it in Tithes when you do.</span></span><span class="money">${usd2(v.first)}</span></div>
      <div class="kv"><span>Bills due before your next payday (${esc(mdyShort(next2))})</span><span class="money">${usd2(v.bills)}</span></div>
      <div class="kv total" style="${v.short ? 'color:var(--amber)' : ''}"><span>${v.short ? 'More than this paycheck' : 'Left after tithes and bills'}</span><span class="money">${usd2(v.short || v.left)}</span></div></section>
    ${pDayBox('pcOn', 'Came on', 'for money that came earlier')}
    ${st.pcFrom?.k ? `<button class="link" style="align-self:flex-start" data-act="depNotPay" data-k="${st.pcFrom.k}" data-back="1">Not my paycheck</button>` : ''}
    <button class="btn main" data-act="record">Save this paycheck</button>
    <button class="btn2" data-go="money">Cancel</button>
    ${last ? `<button class="btn2" data-act="pcSavedOpen">Your ${esc(shortDate(last.payday))} paycheck: ${usd2(last.total)} · Change or remove</button>` : ''}
  </main>`, 'money');
};
// A saved paycheck (session 6a, "everything changeable"): each account's money with Change, and
// Remove this paycheck, which puts back its It came cards.
S.paycheckSaved = () => {
  const p = st.paychecks[st.paychecks.length - 1];
  if (!p) return shell('Your paycheck', 'money', '<main class="screen"><p>No paycheck saved yet.</p></main>', 'money');
  const parts = p.parts || st.deposits.map((d) => ({ d: d.id, amount: d.fixed ?? p.total - st.deposits.reduce((t, x) => t + (x.fixed ?? 0), 0), on: depDay(p.payday, d) }));
  return shell('Your paycheck', 'money', `<main class="screen">
    <section class="card"><p class="label">Your ${esc(shortDate(p.payday))} paycheck</p>
      ${parts.map((x) => { const d = st.deposits.find((y) => y.id === x.d); return `<div class="kv"><span>${esc(d.name)}<br><span class="muted small">Came ${esc(shortDate(x.on).slice(0, 9))}</span></span><span style="text-align:right"><span class="money">${usd2(x.amount)}</span><br><button class="link" style="min-height:0" data-act="pcSavedChange" data-d="${d.id}" data-amt="${x.amount}">Change</button></span></div>`; }).join('')}
      <div class="kv total"><span>Take-home pay</span><span class="money">${usd2(p.total)}</span></div>
      <div class="kv"><span>Each tithe (10%)</span><span class="money">${usd2(titheOf(p.total))}</span></div></section>
    <p class="muted small" style="margin:0">Your tithes are kept on their own. Changing your paycheck never changes what you sent.</p>
    <button class="btn2" data-act="pcRemove">Remove this paycheck</button>
    <button class="btn2" data-act="go" data-to="money">Back to Money</button></main>`, 'money');
};

// "When was your last paycheck?": two weeks, Sunday to Saturday, as a calendar (setup and Settings).
// Earlier goes back a week at a time; days after today can't be picked.
function lastPayHtml() {
  const back = st.payBack || 0, start = addDays(weekStart(TODAY), -7 * (back + 1)), pick = st.payPick ?? st.pay.last;
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const mon = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long' });
  const title = mon(days[0]) === mon(days[13]) ? mon(days[0]) : `${mon(days[0])} – ${mon(days[13])}`;
  const cells = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((x) => `<div class="dow">${x}</div>`).concat(days.map((iso) => {
    const later = iso > TODAY;
    return `<button class="${iso === TODAY ? 'today' : ''}" aria-pressed="${iso === pick}" data-act="payPick" data-d="${iso}" ${later ? 'disabled' : ''} aria-label="${esc(longDate(iso))}"><span class="num">${Number(iso.slice(8))}</span></button>`;
  }));
  return `<section class="card stack"><p class="label">When was your last paycheck?</p>
    <div class="row" style="align-items:center;flex-wrap:nowrap"><button class="btn2" style="flex:0" data-act="payBack" data-d="1" aria-label="Earlier">${icon('back')}</button><h2 style="text-align:center;margin:0;flex:1;font-size:var(--text)">${esc(title)}</h2><button class="btn2" style="flex:0" data-act="payBack" data-d="-1" aria-label="Later" ${back ? '' : 'disabled'}>${icon('chevron')}</button></div>
    <div class="month paymonth">${cells.join('')}</div>
    ${pick ? `<p style="margin:0">Last paycheck: <strong>${esc(longDate(pick))}</strong></p>` : '<p class="muted small" style="margin:0">Paid before these days? Tap the left arrow for earlier weeks.</p>'}</section>`;
}
function nextPayFrom(last) { let n = addDays(last, 14); while (n <= TODAY) n = addDays(n, 14); return n; }

// The end of first-time setup (after her PIN and recovery sheet): pay schedule, then time zone.
// The bottom bar stays hidden until she answers the time zone question, so she can't tap away halfway.
// If she closes Lifehack before answering it, the question is the first thing she sees next time.
const SETUP_ZONES = [['America/New_York', 'Eastern'], ['America/Chicago', 'Central'], ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona (no daylight saving)'], ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'], ['Pacific/Honolulu', 'Hawaii']];
S.setupPay = () => shell('Pay schedule', 'money', `<main class="screen">
  <p style="margin:0">One more thing: when do you get paid? Lifehack uses this to show which bills are due before payday.</p>
  <section class="card stack"><p class="label">How often do you get paid?</p><div class="stack">${['Every week', 'Every 2 weeks', 'Twice a month', 'Once a month'].map((f) => `<button class="chip" aria-pressed="${f === 'Every 2 weeks'}" data-act="noop">${f}</button>`).join('')}</div></section>
  ${lastPayHtml()}
  <section class="card stack"><p class="label">Where it goes</p><p style="margin:0">All in one account, on payday.</p><button class="btn2" data-act="setupMulti">It goes to more than one account</button></section>
  ${st.payPick ? `<section class="card"><div class="title">Every 2 weeks on ${esc(new Date(st.payPick + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' }))}</div><div class="big" style="font-size:var(--text-lg)">Next payday: ${esc(longDate(nextPayFrom(st.payPick)))}</div></section>` : ''}
  <button class="btn main" data-act="setupPayNext" ${st.payPick ? '' : 'disabled'}>Save</button>
  <button class="btn2" data-act="setupPayNext">Set this up later</button>
  <p class="small muted">When you get paid, you'll type your take-home amount, and Lifehack works out your tithes from that.</p></main>`);
S.setupTz = () => {
  const now = (tz) => new Date().toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  return shell('Time zone', 'gear', `<main class="screen">
  <p style="margin:0">Last thing: which time zone do you live in? Lifehack uses it for today's date, sunset, and when reminders arrive.</p>
  <div class="stack tzlist">${SETUP_ZONES.map(([z, l]) => `<button class="chip" data-act="setupTz" data-l="${esc(l)}" aria-pressed="${z === HOME.timeZone}" style="display:flex;justify-content:space-between;align-items:center;text-align:left"><span>${esc(l)}${z === HOME.timeZone ? ' <span class="muted small">(this phone)</span>' : ''}</span><span>${esc(now(z))}</span></button>`).join('')}</div>
  <button class="btn main" data-act="setupTz" data-l="Eastern">Keep Eastern</button>
  <button class="link" data-act="setupClose">Prototype: close Lifehack before answering</button></main>`);
};

// Settings → Pay schedule, with where the paycheck goes.
S.paySetup = () => shell('Pay schedule', 'money', `<main class="screen">
  <section class="card stack"><p class="label">How often do you get paid?</p><div class="stack">${['Every week', 'Every 2 weeks', 'Twice a month', 'Once a month'].map((f) => `<button class="chip" aria-pressed="${f === 'Every 2 weeks'}" data-act="noop">${f}</button>`).join('')}</div></section>
  ${lastPayHtml()}
  <section class="card"><div class="title">Every 2 weeks on ${esc(new Date((st.payPick ?? st.pay.last) + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long' }))}</div><div class="big" style="font-size:var(--text-lg)">Next payday: ${esc(longDate(nextPayFrom(st.payPick ?? st.pay.last)))}</div></section>
  <section class="card stack"><p class="label">Where it goes</p><p class="small muted" style="margin:0">Each account's money, and the day it's there. Payday stays Friday, for time off and your tithes.</p>
    ${st.deposits.map((d) => `<div class="stack" style="border-top:1px solid var(--line);padding-top:0.6rem">
      <div><strong>Which bank account?</strong><div class="chips" style="margin-top:0.4rem">${BANKS.filter((a) => a.kind === 'bank' && !st.bankHidden[a.id] && linkTo(a) !== 'tithe').slice(0, 4).map((a) => `<button class="chip" data-act="depBank" data-id="${d.id}" data-v="${a.id}" aria-pressed="${d.acct === a.id}">${esc(a.name)}</button>`).join('')}</div></div>
      ${d.acct ? '' : `<label class="stack"><span class="label">Account name</span><input class="input" value="${esc(d.name)}"></label>`}
      <div><strong>Money is there</strong><div class="chips" style="margin-top:0.4rem">${[0, 1, 2, 3].map((n) => `<button class="chip" data-act="noop" aria-pressed="${d.before === n}">${n ? `${n} day${n > 1 ? 's' : ''} before payday` : 'On payday'}</button>`).join('')}</div></div>
      <div><strong>How much</strong><div class="chips" style="margin-top:0.4rem"><button class="chip" data-act="noop" aria-pressed="${d.fixed != null}">The same each time</button><button class="chip" data-act="noop" aria-pressed="${d.fixed == null}">What's left</button></div>
        ${d.fixed != null ? `<input class="input" inputmode="decimal" value="${d.fixed}" style="margin-top:0.4rem">` : ''}</div></div>`).join('')}
    <button class="btn2" data-act="noop">+ Add another account</button></section>
  <section class="card stack"><p class="label">Preview</p><p class="small muted" style="margin:0">Today is Friday in this sample. See the "It came" questions she gets on Wednesday and Thursday, on Today and in Money.</p>
    <button class="chip" data-act="depPreview" aria-pressed="${st.depPreview}">${st.depPreview ? 'Showing them' : 'Show them'}</button></section>
  <button class="btn main" data-go="settings">Save</button>
</main>`, 'settings');

// ---------- Tithes and holy days (Phase 5, Fix 13), from the app's core tithes.js ----------
const mdyShort = (iso) => shortDate(iso).slice(4, 9);
// A Feast shared cost paid back into her second tithe comes off what it counts as spent (H2).
const tExp = () => { const back = titheBacks(st.feastShared, st.feastBacks); return st.texpList.map((e) => netExpense(e, back[e.id])); };
// What she holds for second tithe (Jen, Nov 29): every account marked second tithe, plus her
// second tithe cash envelopes. That's her second tithe; the running number is only for a phone
// that can't see her balances (a helper's).
const titheAccts = () => BANKS.filter((a) => linkTo(a) === 'tithe' && !st.bankHidden[a.id]);
const tHeld = () => heldFor({ accounts: st.bankOn ? titheAccts().map((a) => ({ label: a.name, balance: a.bal })) : [], cash: st.cash.filter((e) => e.tithe).map((e) => ({ ...e, amount: envAmt(e) })) });
const tSum = () => titheSummary({ today: tToday(), setup: st.titheSetup, paychecks: st.paychecks, expenses: tExp(), firstPayments: st.titheFirst, held: tHeld() });
const tHeldText = (h) => {
  const c = h.cash.length ? usd2(h.cash.reduce((t, e) => t + e.amount, 0)) : '';
  if (!h.accounts.length) return `${c} in cash`;
  const parts = [...h.accounts.map((a) => a.label), ...(c ? [`${c} cash`] : [])];
  return 'In ' + (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]);
};
// "See it at the Feast" on the Tithes screen pretends it's day 3 of the Feast.
const tToday = () => (st.feastDemo ? '2027-10-18' : TODAY);
const tPlan = (y = titheYearOf(tToday()).year) => planFor(y, st.plans);
const tProj = (sum = tSum(), plan = tPlan(sum.year)) => projectPlan({ today: tToday(), balance: sum.balance + (sum.held ? titheOwed().reduce((t, p) => t + p.amount, 0) : 0), plan, expenses: tExp(), pay: { frequency: 'biweekly', lastPaid: st.pay.last }, usual: usualSecond(st.paychecks), recorded: st.paychecks.map((p) => p.payday) });
const tHolyName = (id) => { const h = holyDayById(id); return h ? PLAN_NAMES[groupKey(h.key)] || h.name : 'Holy day'; };
const tCatName = (plan, id) => plan.feast.cats.find((c) => c.id === id)?.name || 'Other';
const TKEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
const tPad = (act) => `<div class="numpad">${TKEYS.map((k) => `<button data-act="${act}" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div>`;
function savePlanP(plan) { const p = structuredClone(plan); delete p.copied; st.plans[p.year] = p; }

// Holy days on the calendar: each annual holy day, and the other days of the Feast and of
// Unleavened Bread, each with + Second tithe expense.
function holyOnP(iso) {
  const out = holyDaysBetween(iso, iso).map((h) => ({ id: h.id, title: h.name, sub: h.key === 'passover' ? 'Passover service the evening before' : 'Holy day · begins at sunset the evening before' }));
  for (const g of planDays(Number(iso.slice(0, 4)))) {
    if (!['ub1', 'tabernacles'].includes(g.key) || iso <= g.date || iso >= g.end) continue;
    out.push({ id: g.id, title: `${g.key === 'ub1' ? 'Days of Unleavened Bread' : 'Feast of Tabernacles'}, day ${daysBetween(g.date, iso) + 1}`, sub: g.estimated ? 'Dates estimated until COGWA publishes them' : 'Holy day season' });
  }
  return out;
}

function titheCard() {
  const c = feastCountdown(TODAY), sum = titheSummary({ today: TODAY, setup: st.titheSetup, paychecks: st.paychecks, expenses: tExp(), held: tHeld() });
  return `<button class="icard" data-go="tithes">${icon('tithe', 28)}<div class="title">Tithes</div><div><strong>${c.days}</strong> days to the Feast</div><div class="muted">Second tithe <span class="money">${usd0(sum.balance)}</span></div></button>`;
}

// Moving second tithe to its own account (Jen, Nov 29): once she picks her second tithe account
// in Balances, each paycheck's second tithe shows here until she taps Paid it, or her bank shows
// the money come into that account (then it's marked paid by itself, and she can say Not this one).
function titheMoveCard() {
  const a = titheAcct();
  if (!a) return '';
  // Like the app: the calculator above shows the latest paycheck, so it isn't listed again here.
  const owed = titheOwed().filter((p) => p.payday !== TC_P), total = owed.reduce((t, p) => t + p.amount, 0);
  const done = Object.entries(st.titheMoves).filter(([, m]) => !m.skipped && m.on >= addDays(TODAY, -14)).sort((x, y) => y[0].localeCompare(x[0])).slice(0, 3).map(([p, m]) => `<div class="kv small"><span>Paid ${usd2(m.amount)} from your ${esc(shortDate(p))} paycheck<br><span class="muted">${m.auto ? (m.from ? `Moved from ${esc(BANKS.find((x) => x.id === m.from).name)} to ${esc(a.name)} ${esc(shortDate(m.on))}` : `Your bank showed it come in ${esc(shortDate(m.on))}`) : m.tx ? `Came in ${esc(shortDate(m.on))}${m.added ? `, and you added ${usd2(m.added)} to your second tithe cash` : ''}` : 'You marked it today'}</span></span>${m.auto ? `<button class="link" style="white-space:nowrap" data-act="tMoveNot" data-p="${p}">Not this one</button>` : ''}</div>`).join('');
  const bal = `<p class="muted small" style="margin:0">${esc(a.name)} has <span class="money">${usd2(a.bal)}</span> now.</p>`;
  if (!owed.length && titheOwed().length) return done ? `<section class="card stack"><p class="label">Moved to ${esc(a.name)}</p>${done}${bal}</section>` : '';
  if (!owed.length) return `<section class="card stack"><p class="label">Second tithe account</p><p style="margin:0">All moved to ${esc(a.name)}. Nothing to move right now.</p>${done}${bal}</section>`;
  return `<section class="card stack"><p class="label">Move to ${esc(a.name)}</p><div class="amount money" style="text-align:left">${usd2(total)}</div>
    ${owed.map((p) => `<div class="kv"><span>Second tithe from your ${esc(shortDate(p.payday))} paycheck${onItsWay(p) ? `<br><span class="muted small">${esc(onItsWay(p))}</span>` : ''}</span><span style="text-align:right"><span class="money">${usd2(p.amount)}</span><br><button class="btn2 small" style="white-space:nowrap" data-act="tMovePaid" data-p="${p.payday}" data-amt="${p.amount}">Paid it</button></span></div>`).join('')}
    ${pDayBox('tMoveOn', 'Paid on')}
    ${done}${bal}<p class="muted small" style="margin:0">When your bank shows the money come into ${esc(a.name)}, Lifehack marks it paid by itself.</p></section>`;
}
// On its way (session 3b): the amount left one of her paycheck accounts in the last 4 days, and
// hasn't come into her second tithe account yet.
function onItsWay(p) {
  if (TODAY !== FRIDAY) return ''; // the sample money arrives Saturday
  for (const d of st.deposits) { const a = BANKS.find((x) => x.id === d.acct);
    const t = a?.tx.find((x) => x[1] < 0 && x[0] <= 4 && Math.abs(-x[1] - p.amount) <= 1);
    if (t) return `On its way: left ${a.name} ${agoDay(t[0])}${t[3] ? ' (pending)' : ''}.`; }
  return '';
}
// The Tithes calculator (as the app, Jen Nov 29): what came into each paycheck account for the
// latest payday with its 10%, the tithe due (she can change it), then First and Second tithe side
// by side, each with Sent. Sample: her 11/27 paycheck.
const TC_P = '2026-11-27';
const TC_EVENTS = [{ desc: 'Direct deposit', day: '2026-11-25', bank: 'Chime', amount: 400 }, { desc: 'Direct deposit', day: '2026-11-26', bank: 'Wells Fargo checking', amount: 800 }];
// Session 6a (Jen, Nov 30): it adds up her deposits and doesn't police her. The box only changes
// her tithe, never her pay. Second tithe within $1 of it is marked by itself; further off, she's
// asked once, and whatever she answers closes that payday.
const TC_LANDED = 120; // the sample: $120 came into her second tithe account Saturday
function titheCalc() {
  const evs = TC_EVENTS.map((e, i) => ({ ...e, i })).filter((e) => !st.tcNotPay?.[e.i]);
  const from = evs.reduce((t, e) => t + titheOf(e.amount), 0), due = st.tcDue != null ? Number(st.tcDue) || 0 : from;
  const md = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;
  const move = st.titheMoves[TC_P], a = titheAccts()[0];
  const landed = !move && TODAY !== FRIDAY && a && !st.tcNot ? TC_LANDED : null, off = landed != null ? Math.round((landed - due) * 100) / 100 : 0;
  const near = landed != null && Math.abs(off) <= 1, env = st.cash.find((e) => e.tithe);
  const second = move
    ? `<div class="big money">${usd2(move.amount)}</div><span class="pill paid" style="align-self:flex-start">${move.skipped ? 'Not this time' : move.tx ? `Came in ${esc(shortDate(move.on))}` : `Sent ${esc(shortDate(move.on))}`}</span>${move.added ? `<span class="small">${usd2(move.added)} added to ${esc(env?.name || 'your second tithe cash')}</span>` : ''}<button class="link" style="min-height:0;align-self:flex-start" data-act="tcSecondUndo">Undo</button>`
    : landed != null
      ? `<div class="big money">${usd2(landed)}</div><span class="small">Moved from Wells Fargo checking to ${esc(a.name)} ${esc(shortDate(TODAY))}</span>${near ? '<span class="pill paid" style="align-self:flex-start">Matches</span>' : ''}<button class="link" style="min-height:0;align-self:flex-start" data-act="tcNotThis">Not this one</button>`
      : `<div class="big money">${usd2(due)}</div>${onItsWay({ amount: due }) ? `<span class="small">${esc(onItsWay({ amount: due }))}</span>` : a ? `<span class="small muted">To ${esc(a.name)}</span>` : ''}<button class="btn" style="margin-top:auto" data-act="tMovePaid" data-p="${TC_P}" data-amt="${due}">Sent</button><button class="btn2" data-act="tcSkip">Not this time</button>`;
  const ask = landed != null && !near
    ? off < 0
      ? `<section class="card stack"><p style="margin:0">${usd2(landed)} came into ${esc(a.name)} ${esc(shortDate(TODAY).slice(0, 9))}. That's ${usd2(-off)} less than the tithe due, ${usd2(due)}.${env ? ' Did you want to add to your second tithe cash?' : ''}</p>
        ${env ? `<label class="stack" style="gap:0.3rem"><span class="label" style="margin:0">Add to ${esc(env.name)}</span><input class="input money" id="tcAdd" inputmode="decimal" value="${(-off).toFixed(2)}"></label>${pDayBox('tcAddOn', 'Added on')}<button class="btn" data-act="tcAddCash" data-landed="${landed}">Add it</button>` : ''}
        <button class="btn2" data-act="tcFine" data-landed="${landed}">No, it's fine</button></section>`
      : `<section class="card stack"><p style="margin:0">${usd2(landed)} came into ${esc(a.name)} ${esc(shortDate(TODAY).slice(0, 9))}. That's ${usd2(off)} more than the tithe due, ${usd2(due)}.</p><button class="btn2" data-act="tcFine" data-landed="${landed}">That's fine</button></section>`
    : '';
  return `<section class="card stack"><p style="margin:0"><strong>For ${md(TC_P)} payday, your direct deposit events appeared.</strong></p>
      ${evs.map((e) => `<div class="kv"><span>${esc(e.desc)}<br><span class="muted small">${esc(shortDate(e.day))} · ${esc(e.bank)}</span><br><button class="link" style="min-height:0;padding:0" data-act="tcNotPay" data-i="${e.i}">Not my paycheck</button></span><span style="text-align:right"><span class="money">+${usd2(e.amount)}</span><br><span class="muted small money">10%: ${usd2(titheOf(e.amount))}</span></span></div>`).join('')}
      <div class="kv total"><span>Take-home</span><span class="money">${usd2(evs.reduce((t, e) => t + e.amount, 0))}</span></div>
      <p class="muted small" style="margin:0">Only direct deposits and checks you deposit count. Money moved between your accounts doesn't.</p>
      <label class="stack" style="gap:0.3rem"><span class="label" style="margin:0">Tithe due (10% each)</span><input class="input money" id="tcDue" inputmode="decimal" value="${esc(st.tcDue ?? from.toFixed(2))}"><span class="muted small">Change it if it looks wrong, or for money that came another way, like cash. It doesn't change your pay.</span></label></section>
    <div class="grid2 tithepair">
      <section class="card stack"><p class="label" style="margin:0">First tithe</p>${st.tcFirst ? `<div class="big money">${usd2(st.tcFirst)}</div><span class="pill paid" style="align-self:flex-start">Sent ${esc(shortDate(TODAY))}</span><button class="link" style="min-height:0;align-self:flex-start" data-act="tcFirstUndo">Undo</button>` : `<div class="big money">${usd2(due)}</div><button class="btn" style="margin-top:auto" data-act="tcFirstSent" data-amt="${due}">Sent</button><button class="btn2" data-act="tcFirstCheck" data-amt="${due}">By check</button>`}</section>
      <section class="card stack"><p class="label" style="margin:0">Second tithe</p>${second}</section>
    </div>
    ${ask}
    ${st.tcFirst && (move || landed != null) ? '' : pDayBox('tcOn', 'Sent on')}`;
}
// First tithe Sent by check (session 3a): it always asks which account, starting on the last one used.
S.tcCheck = () => {
  const x = st.tcCheck, accts = st.bankOn ? checkAccts() : [];
  return shell('First tithe by check', 'tithe', `<main class="screen">
    <section class="card stack"><p class="label" style="margin:0">First tithe</p><div class="amount money">${usd2(x.amount)}</div></section>
    <label class="stack"><span class="label">Check number (optional)</span><input class="input" id="tcNo" inputmode="numeric" maxlength="8" placeholder="For example 1044" value="${esc(x.checkNo)}"></label>
    ${accts.length ? `<section class="card stack"><p class="label" style="margin:0">Which account is the check from?</p><div class="chips">${accts.map((a) => `<button class="chip" data-act="tcCkAcct" data-v="${a.id}" aria-pressed="${x.acct === a.id}">${esc(bankLabel(a))}</button>`).join('')}</div></section>` : ''}
    <p class="muted small" style="margin:0">Added to this account's outstanding checks. It clears when your bank shows it.</p>
    ${pDayBox('tcCkOn', 'Written on')}
    <button class="btn main" data-act="tcCkSave">Save</button><button class="btn2" data-go="tithes">Cancel</button></main>`, 'tithes');
};
S.tithes = () => {
  const sum = tSum(), ty = sum.ty, plan = tPlan(sum.year), pr = tProj(sum, plan), c = feastCountdown(tToday()), f = pr.feast;
  const { byCat } = spentBy(tExp(), c.feast.year);
  const top = c.at ? `<section class="card stack"><p class="label">Feast of Tabernacles${c.day ? ` · day ${c.day}` : ''}</p>
      <div class="muted">Second tithe left</div><div class="amount money" style="text-align:left">${usd2(sum.balance)}</div>
      ${catDollars(tPlan(c.feast.year).feast).filter((x) => x.dollars || byCat[x.id]).map((x) => { const sp = byCat[x.id] || 0; return `<div class="stack" style="gap:0.3rem;padding:0.4rem 0"><div class="kv" style="border:0;padding:0"><span>${esc(x.name)}</span><span class="money">${usd(sp)} of ${usd(x.dollars)}</span></div><div class="progress"><span style="width:${x.dollars ? Math.min(100, (sp / x.dollars) * 100) : 100}%"></span></div></div>`; }).join('')}</section>` : '';
  return shell('Tithes', 'tithe', `<main class="screen">
    <div class="row"><button class="btn2" data-act="feastDemo">${st.feastDemo ? 'Back to today' : 'See it at the Feast'}</button><button class="btn2" data-act="tYearNotice">See a new tithe year</button></div>
    ${titheCalc()}
    ${st.yearNotice ? `<section class="card note stack" style="margin-top:0">${icon('tithe', 28)}<div><strong>A new tithe year started.</strong> Your second tithe carried over: <span class="money">$310.00</span>. First tithe paid starts again at $0.</div><p class="muted small" style="margin:0">Shown on Today the morning after the Last Great Day.</p><div class="row"><button class="btn" data-act="tYearNotice">OK</button></div></section>` : ''}
    ${top}
    <div class="tiles worktiles">
      ${tTile('data-go="titheHistory"', 'tithe', 'Second tithe', usd2(sum.balance), sum.held ? esc(tHeldText(sum.held)) : `Saved ${esc(usd2(sum.saved))} · spent ${esc(usd2(sum.spent))} this year`, 't-teal', true)}
      ${tTile('data-go="titheFirst"', 'list', 'First tithe', usd2(sum.firstPaid), sum.firstLeft ? `paid · ${esc(usd2(sum.firstLeft))} to pay` : 'paid this year')}
      ${tTile('data-go="tithePlan"', 'calendar', 'Holy day plan', usd(holyPlanTotal(plan)), !f || f.past ? 'Tap to change it' : pr.notPlanned < 0 ? `${esc(usd(-pr.notPlanned))} more than you’ll have` : `${esc(usd(pr.notPlanned))} not planned yet`)}
      ${c.at ? '' : tTile('data-go="feastPlan"', 'sunset', 'Feast of Tabernacles', `${c.days} days`, `${esc(mdyShort(c.feast.date))} to ${esc(mdyShort(c.feast.end))}`)}
      <button class="tile t-yellow" data-act="texpOpen">${icon('plus', 28)}<span>Second tithe expense</span><span class="small">For a holy day</span></button>
      <button class="tile t-yellow" data-go="paycheck">${icon('money', 28)}<span>I got paid</span><span class="small">Another paycheck</span></button>
    </div>
    ${titheMoveCard()}
    <p class="muted small">Tithe year: ${esc(shortDate(ty.start))} to the Last Great Day, ${esc(shortDate(ty.end))}. Each paycheck adds 10% to your second tithe, for holy days only; what's left after the Last Great Day carries into next year. First tithe counts when you send it.</p>
    <p class="muted small">The first time she opens Tithes, she types the second tithe she has now and the first tithe paid so far this tithe year (Change what I started with, on Second tithe, shows that screen).</p>
  </main>`, 'more');
};

// Cash envelopes (Jen, Nov 29): cash she keeps at home for different things, each with how much
// is in it. One marked For second tithe counts in her second tithe.
const envRec = (e) => ({ id: e.id, data: e });
const envAmt = (e) => amountOf(envRec(e), st.cashMoves);
const cashTotalP = () => st.cash.reduce((t, e) => t + envAmt(e), 0);
// Adds a line to an envelope; its first line also writes its "Starting amount".
function addLine(e, data, id = 'm' + Date.now() + Math.random().toString(36).slice(2, 6)) {
  const s0 = startMove(envRec(e), st.cashMoves, TODAY);
  if (s0) st.cashMoves.push(s0);
  st.cashMoves.push({ id, data }); return id;
}
const dropLine = (id) => { const m = st.cashMoves.find((x) => x.id === id); st.cashMoves = st.cashMoves.filter((x) => x.id !== id); return m; };
const lineDay = (iso) => shortDate(iso).slice(0, 9);
S.cash = () => {
  const list = [...st.cash].sort((a, b) => (b.tithe ? 1 : 0) - (a.tithe ? 1 : 0) || a.name.localeCompare(b.name));
  const rows = list.map((e) => `<button class="evrow" data-act="envPage" data-id="${e.id}"><span class="what">${esc(e.name)}${e.tithe ? '<div class="muted small" style="font-weight:400">For second tithe</div>' : ''}</span><span class="money">${usd2(envAmt(e))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return shell('Cash', 'money', `<main class="screen">
    <section class="card">${rows ? `${rows}<div class="kv total"><span>Cash</span><span class="money">${usd2(cashTotalP())}</span></div>` : '<p class="muted" style="margin:0">No envelopes yet.</p>'}</section>
    ${st.cash.length < 12 ? `<button class="btn main" data-act="envOpen">${icon('plus', 24)} Add an envelope</button>` : ''}
    <p class="muted small">Envelopes marked For second tithe count toward your second tithe.</p></main>`, st.cashBack);
};
S.envEdit = () => {
  const d = st.envDraft;
  return shell(d.id ? 'Change envelope' : 'Add an envelope', 'money', `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" id="envName" maxlength="30" placeholder="For example Emergency fund" value="${esc(d.name)}"></label>
    ${d.id ? '' : `<label class="stack"><span class="label">How much cash is in it now</span><input class="input money" id="envAmt" inputmode="decimal" placeholder="For example 200" value="${esc(d.amount)}"></label>`}
    <section class="card stack"><p class="label" style="margin:0">Is it for second tithe?</p>
      <div class="row seg"><button class="chip" data-act="envTithe" data-v="1" aria-pressed="${!!d.tithe}">Yes, second tithe</button><button class="chip" data-act="envTithe" data-v="" aria-pressed="${!d.tithe}">No</button></div></section>
    ${d.msg ? `<p class="bad">${esc(d.msg)}</p>` : ''}
    <button class="btn main" data-act="envSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="envRemove">Remove this envelope</button>' : ''}
    <button class="btn2" ${d.id ? `data-act="envPage" data-id="${d.id}"` : `data-go="${d.back || 'cash'}"`}>Cancel</button></main>`, d.id ? 'envPage' : d.back || 'cash');
};
// One envelope (Nov 29): how much is in it, Put money in, Take money out, and its history.
S.envPage = () => {
  const e = st.cash.find((x) => x.id === st.envId);
  if (!e) return shell('Cash', 'money', '<main class="screen"><p>Deleted.</p></main>', 'cash');
  const lines = movesOf(e.id, st.cashMoves).filter((m) => !(m.data.start && !m.data.amount));
  const row = (m) => `<button class="evrow" data-act="envLine" data-id="${m.id}"><span class="what">${esc(lineDay(m.data.date))}<div class="muted small" style="font-weight:400">${esc(m.data.note || (m.data.amount > 0 ? 'Put in' : 'Took out'))}</div></span><span class="money">${m.data.amount > 0 ? '+' : '−'}${usd2(Math.abs(m.data.amount))}</span></button>`;
  return shell(e.name, 'money', `<main class="screen">
    <section class="card stack" style="text-align:center"><p class="label" style="margin:0">${e.tithe ? 'For second tithe' : 'In it now'}</p><div class="amount money">${usd2(envAmt(e))}</div></section>
    <div class="row"><button class="btn main" style="flex:1" data-act="envMove" data-dir="in">${icon('plus', 22)} Put money in</button><button class="btn main" style="flex:1" data-act="envMove" data-dir="out">Take money out</button></div>
    <section class="card"><p class="label">History</p>${lines.length ? lines.map(row).join('') : '<p class="muted" style="margin:0">No activity</p>'}</section>
    <button class="btn2" data-act="envCount">Count cash</button>
    <button class="btn2" data-act="envOpen" data-id="${e.id}">Edit envelope</button>
    <button class="btn2" data-go="${st.envBack || 'cash'}">Back</button></main>`, st.envBack || 'cash');
};
S.envMove = () => {
  const x = st.envMv, e = st.cash.find((y) => y.id === x.env);
  return shell(x.dir === 'in' ? 'Put money in' : 'Take money out', 'money', `<main class="screen">
    <section class="card stack"><div class="amount money" aria-live="polite">${usd2(Number(x.pad || 0))}</div>${tPad('envPad')}
      <p class="muted small" style="margin:0">${esc(e.name)}: ${usd2(envAmt(e))} now.</p></section>
    <label class="stack"><span class="label">When</span><input class="input" type="date" id="mvDate" value="${esc(x.date)}" max="${TODAY}"></label>
    <label class="stack"><span class="label">Note (optional)</span><input class="input" id="mvNote" maxlength="60" placeholder="${x.dir === 'in' ? 'For example From payday' : 'For example Birthday card'}" value="${esc(x.note)}"></label>
    ${x.msg ? `<p class="bad">${esc(x.msg)}</p>` : ''}
    <button class="btn main" data-act="envMoveSave" ${Number(x.pad || 0) > 0 ? '' : 'disabled'}>Save</button>
    <button class="btn2" data-act="envPage" data-id="${x.env}">Cancel</button></main>`, 'envPage');
};
S.envCount = () => {
  const x = st.envMv, e = st.cash.find((y) => y.id === x.env);
  return shell('Count cash', 'money', `<main class="screen">
    <p>How much is in ${esc(e.name)} now? The difference is added to the history.</p>
    <section class="card stack"><div class="amount money" aria-live="polite">${usd2(Number(x.pad || 0))}</div>${tPad('envPad')}
      <p class="muted small" style="margin:0">Lifehack has ${usd2(envAmt(e))}.</p></section>
    ${x.msg ? `<p class="bad">${esc(x.msg)}</p>` : ''}
    <button class="btn main" data-act="envCountSave">Save</button>
    <button class="btn2" data-act="envPage" data-id="${x.env}">Cancel</button></main>`, 'envPage');
};
S.envLine = () => {
  const m = st.cashMoves.find((x) => x.id === st.envLineId), e = m && st.cash.find((y) => y.id === m.data.env);
  if (!m) return shell('Cash', 'money', '<main class="screen"><p>This line was deleted.</p></main>', 'cash');
  return shell(e?.name || 'Envelope', 'money', `<main class="screen">
    <section class="card"><div class="kv"><span>${esc(lineDay(m.data.date))}</span><strong class="money">${m.data.amount > 0 ? '+' : '−'}${usd2(Math.abs(m.data.amount))}</strong></div></section>
    ${m.data.start ? '<p class="muted">This is how much was in it when its history started. To correct it, use Count cash.</p>'
    : `<label class="stack"><span class="label">Note</span><input class="input" id="mvNote" maxlength="60" value="${esc(m.data.note)}"></label>
    <button class="btn main" data-act="envLineSave">Save</button>
    ${m.data.from ? '<p class="muted small">This came from a second tithe expense. To put the cash back, delete that expense on Tithes.</p>' : '<button class="btn2" data-act="envLineDelete">Delete this line</button>'}`}
    <button class="btn2" data-act="envPage" data-id="${m.data.env}">Back</button></main>`, 'envPage');
};

// Tithes as tiles, like Work (Jen, Nov 29).
const tTile = (attrs, ic, title, big, sub, cls = 't-green', wide = false) => `<button class="tile ${cls}" ${attrs} ${wide ? 'style="grid-column:1/-1"' : ''}>${icon(ic, 28)}<span>${title}</span><span class="big money" style="font-size:var(--text-lg)">${big}</span><span class="small">${sub}</span></button>`;

// First tithe (Jen, Nov 29): she pays it herself, so it counts only when she records it.
S.titheFirst = () => {
  const sum = tSum(), ty = sum.ty, d = st.tfirst;
  const list = st.titheFirst.map((x, i) => ({ ...x, i })).filter((x) => x.date >= ty.start && x.date <= ty.end).sort((a, b) => b.date.localeCompare(a.date));
  const form = d ? `<section class="card stack"><p class="label">I paid first tithe</p>
      <label class="stack"><span class="small">How much</span><input class="input money" id="tfAmt" inputmode="decimal" placeholder="For example ${esc(usd2(sum.firstLeft || 120).replace('$', ''))}"></label>
      <label class="stack"><span class="small">When</span><input class="input" id="tfDate" type="date" value="${tToday()}"></label>
      <label class="stack"><span class="small">Note (optional)</span><input class="input" id="tfNote" placeholder="For example Mailed to the church"></label>
      <div class="row"><button class="btn" data-act="tfSave">Save</button><button class="btn2" data-act="tfOpen" data-off="1">Cancel</button></div></section>` : '';
  return shell('First tithe', 'tithe', `<main class="screen">
    <section class="card"><p class="label">First tithe · ${esc(titheYearName(sum.year))} tithe year</p>
      <div class="kv"><span>10% of this year's paychecks</span><span class="money">${esc(usd2(sum.firstDue))}</span></div>
      <div class="kv"><span>Paid this year</span><span class="money">${esc(usd2(sum.firstPaid))}</span></div>
      <div class="kv total"><span>Still to pay</span><span class="money">${esc(usd2(sum.firstLeft))}</span></div></section>
    ${form || `<button class="btn main" data-act="tfOpen">${icon('plus', 24)} I paid first tithe</button>`}
    <section class="card"><p class="label">Paid</p>${list.length ? list.map((x) => `<div class="kv"><span>${esc(shortDate(x.date))}${x.note ? `<br><span class="muted small">${esc(x.note)}</span>` : ''}</span><span style="text-align:right"><span class="money">${esc(usd2(x.amount))}</span><br><button class="link" data-act="tfDelete" data-i="${x.i}">Delete</button></span></div>`).join('') : '<p class="muted" style="margin:0">Nothing recorded yet this tithe year.</p>'}</section>
    <p class="muted small">It starts again at $0 after each Last Great Day.</p></main>`, 'tithes');
};

S.titheExp = () => {
  const x = st.texp, h = holyDayById(x.holyDayId), feast = x.holyDayId.endsWith('-tabernacles'), plan = tPlan(Number(x.holyDayId.slice(0, 4)));
  const sum = tSum(), amt = Number(x.pad || 0), sp = splitExpense(amt, sum.balance);
  // Paid with second tithe cash (Jen, Nov 29): it comes out of that envelope.
  const envs = st.cash.filter((e) => e.tithe);
  const picker = x.picking ? `<section class="card stack"><p class="label">Which holy day?</p>${expenseChoices(tToday()).map((g) => `<button class="chip" data-act="texpDay" data-h="${esc(g.id)}" aria-pressed="${g.id === x.holyDayId}">${esc(g.name)} · ${esc(mdyShort(g.date))}</button>`).join('')}</section>` : '';
  return shell('Second tithe expense', 'tithe', `<main class="screen">
    <section class="card"><button class="foldrow" data-act="texpPick"><span><span class="label" style="display:block;margin:0">For</span><strong>${esc(tHolyName(x.holyDayId))}</strong> <span class="muted">${esc(h ? mdyShort(h.date) + ' ' + h.year : '')}</span></span><span class="muted">Change</span></button></section>
    ${picker}
    ${feast ? `<div class="chips">${plan.feast.cats.map((c) => `<button class="chip" data-act="texpCat" data-c="${esc(c.id)}" aria-pressed="${x.catId === c.id}">${esc(c.name)}</button>`).join('')}</div>` : ''}
    ${paidWithP(envs, x.env, amt, 'texpEnv')}
    <section class="card stack"><div class="amount money">${esc(usd2(amt))}</div>${tPad('texpPad')}
      ${sp.over ? `<p class="note" style="margin:0;color:var(--amber)">This is ${esc(usd2(sp.over))} more than your second tithe left. That ${esc(usd2(sp.over))} is saved as from your own money.</p>`
        : `<p class="muted small" style="margin:0">Second tithe left after this: <span class="money">${esc(usd2(amt ? sp.leftAfter : sum.balance))}</span></p>`}</section>
    ${x.noting ? `<label class="stack"><span class="label">Note (optional)</span><input class="input" id="texpNote" value="${esc(x.note || '')}" placeholder="For example Hotel deposit"></label>` : ''}
    ${pDayBox('texpOn', 'Day')}
    <button class="btn main" data-act="texpSave" ${amt > 0 ? '' : 'disabled'}>Save</button>
    ${x.noting ? '' : '<button class="link" data-act="texpNote">+ Add a note</button>'}
    ${x.receipt ? '<p class="ok" style="margin:0">Receipt photo added.</p>' : `<button class="btn2 linkbtn" data-act="texpReceipt">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <button class="btn2" data-go="${esc(x.back)}">Cancel</button></main>`, x.back);
};

S.titheHistory = () => {
  const sum = tSum(), ty = sum.ty, tBacks = titheBacks(st.feastShared, st.feastBacks);
  const rows = [
    ...st.paychecks.filter((p) => p.payday >= ty.start && p.payday <= ty.end).map((p) => ({ date: p.payday, html: `<div class="kv"><span>${esc(shortDate(p.payday))}<br><span class="muted small">Paycheck ${esc(usd2(p.total))}</span></span><span class="money">+${esc(usd2(titheOf(p.total)))}</span></div>` })),
    ...st.texpList.map((e, i) => ({ e, i })).filter(({ e }) => Number(e.holyDayId.slice(0, 4)) >= sum.year || e.date >= ty.start).map(({ e, i }) => ({ date: e.date, html: `<div class="kv"><span>${esc(shortDate(e.date))}<br><span class="muted small">${esc(tHolyName(e.holyDayId))}${e.catId ? ' · ' + esc(tCatName(tPlan(Number(e.holyDayId.slice(0, 4))), e.catId)) : ''}${Number(e.holyDayId.slice(0, 4)) !== sum.year ? ' ' + e.holyDayId.slice(0, 4) : ''}${e.note ? ' · ' + esc(e.note) : ''}</span>${e.over ? `<br><span class="small" style="color:var(--amber)">${esc(usd2(e.over))} from my own money</span>` : ''}${tBacks[e.id] ? `<br><span class="muted small">${esc(usd2(tBacks[e.id]))} paid back into second tithe</span>` : ''}</span><span style="text-align:right"><span class="money">−${esc(usd2(e.amount - (e.over || 0)))}</span><br><button class="link" data-act="texpDelete" data-i="${i}">Delete</button></span></div>` })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const h = sum.held;
  const where = h ? `<section class="card"><p class="label">Second tithe now</p>
      ${h.accounts.map((a) => `<div class="kv"><span>${esc(a.label)}<br><span class="muted small">Second tithe account</span></span><span class="money">${esc(usd2(a.balance))}</span></div>`).join('')}
      ${h.cash.map((e) => `<div class="kv"><span>${esc(e.name)}<br><span class="muted small">Cash</span></span><span class="money">${esc(usd2(e.amount))}</span></div>`).join('')}
      <div class="kv total"><span>Second tithe</span><span class="money">${esc(usd2(h.total))}</span></div></section>` : '';
  return shell('Second tithe', 'tithe', `<main class="screen">${where}<section class="card"><p class="label">${h ? 'What you recorded' : 'Second tithe'} · ${esc(titheYearName(sum.year))} tithe year</p>
    ${h ? '' : `<div class="kv total"><span>Now</span><span class="money">${esc(usd2(sum.balance))}</span></div>`}${rows.map((r) => r.html).join('')}
    ${sum.started != null ? `<div class="kv"><span>${esc(shortDate(sum.since))}<br><span class="muted small">What you had when you started</span></span><span class="money">${esc(usd2(sum.started))}</span></div>` : `<div class="kv"><span>${esc(shortDate(ty.start))}<br><span class="muted small">Carried from last year</span></span><span class="money">${esc(usd2(sum.carried))}</span></div>`}</section>
    <button class="btn2" data-act="cashOpen" data-back="titheHistory">${h?.cash.length ? 'Cash envelopes' : 'Add second tithe cash'}</button>
    <button class="btn2" data-act="titheStart">Change what I started with</button>
    ${h ? '' : `<p class="muted small">Once you mark your second tithe account in Balances, or add second tithe cash, this shows what's really there.</p>`}</main>`, 'tithes');
};

// What she had when she started: second tithe now, and first tithe paid this tithe year.
S.titheStart = () => {
  const d = st.tstart, ty = titheYearOf(tToday());
  return shell('Start your tithes', 'tithe', `<main class="screen">
    <section class="card stack"><label class="stack"><span class="label">How much second tithe do you have now?</span>
      <input class="input money" id="tsSecond" inputmode="decimal" value="${esc(d.second)}" placeholder="For example 310"></label>
      <p class="muted small" style="margin:0">Count all of it, including any paychecks you already recorded in Lifehack.</p>
      <p class="note" style="margin:0">Type what you have today, your latest paycheck's second tithe included. Lifehack adds only paychecks after today.</p></section>
    <section class="card stack"><label class="stack"><span class="label">First tithe paid since ${esc(shortDate(ty.start))}</span>
      <input class="input money" id="tsFirst" inputmode="decimal" value="${esc(d.first)}" placeholder="0"></label>
      <p class="muted small" style="margin:0">Optional. It starts again at $0 after each Last Great Day.</p></section>
    <button class="btn main" data-act="titheStartSave">Save</button>
    <button class="btn2" data-go="titheHistory">Cancel</button></main>`, 'titheHistory');
};

S.tithePlan = () => {
  const sum = tSum(), plan = tPlan(sum.year), pr = tProj(sum, plan), f = pr.feast;
  const rows = pr.rows.map((r) => `<button class="evrow" ${r.key === 'tabernacles' ? 'data-go="feastPlan"' : `data-act="tAmtOpen" data-k="${r.key}"`}><span class="what">${esc(r.name)}<div class="muted small" style="font-weight:400">${esc(shortDate(r.date))}${r.spent ? ` · spent ${esc(usd(r.spent))}` : ''}${!r.past && r.have != null && r.key !== 'tabernacles' ? ` · about ${esc(usd(r.have))} by then` : ''}</div></span><span class="money">${esc(usd(r.planned))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return shell('Holy day plan', 'tithe', `<main class="screen"><p class="muted" style="margin:0">${esc(titheYearName(sum.year))} tithe year. Tap one to change what you plan to spend.</p>
    ${plan.copied ? '<p class="note" style="margin:0">Copied from last year. Change anything.</p>' : ''}
    <section class="card">${rows}<div class="kv total"><span>Planned</span><span class="money">${esc(usd(holyPlanTotal(plan)))}</span></div>
      ${f && !f.past ? `<div class="kv"><span>About by the Feast</span><span class="money">${esc(usd(f.have + f.earlier))}</span></div>
      <div class="kv total" style="${pr.notPlanned < 0 ? 'color:var(--amber)' : ''}"><span>${pr.notPlanned < 0 ? 'More than you’ll have' : 'Not planned yet'}</span><span class="money">${esc(usd(Math.abs(pr.notPlanned)))}</span></div>` : ''}</section>
    ${f && pr.notPlanned < 0 ? `<p class="note" style="color:var(--amber);margin:0">Your plan is ${esc(usd(-pr.notPlanned))} more than your second tithe will be. You can still keep it.</p>` : ''}
    <p class="muted small">“By then” counts about ${esc(usd(pr.usual || 0))} from each paycheck still to come, and what’s planned for the holy days before it.</p></main>`, 'tithes');
};

S.feastPlan = () => {
  const sum = tSum(), plan = tPlan(sum.year), f = plan.feast, pct = f.mode === 'percent', left = percentLeft(f), { byCat } = spentBy(tExp(), sum.year);
  const rows = catDollars(f).map((c) => `<button class="evrow" data-act="tCatOpen" data-c="${esc(c.id)}"><span class="what">${esc(c.name)}<div class="muted small" style="font-weight:400">${byCat[c.id] ? `Spent ${esc(usd(byCat[c.id]))}` : 'Nothing spent yet'}</div></span><span class="money" style="text-align:right">${pct ? `${esc(pctText(c.percent))}<br><span class="muted small">${esc(usd(c.dollars))}</span>` : esc(usd(c.dollars))}</span><span class="chev">${icon('chevron')}</span></button>`).join('');
  return shell('Feast plan', 'tithe', `<main class="screen">
    <div class="row seg"><button class="chip" data-act="tMode" data-v="dollars" aria-pressed="${!pct}">By dollars</button><button class="chip" data-act="tMode" data-v="percent" aria-pressed="${pct}">By percent</button></div>
    ${pct ? `<button class="card kv" data-act="tAmtOpen" data-k="feastTotal" style="width:100%"><span><span class="label" style="display:block;margin:0">Feast total</span>Tap to change</span><span class="big money">${esc(usd(f.total))}</span></button>` : ''}
    <section class="card">${rows}<div class="kv total"><span>Feast plan</span><span class="money">${esc(usd(feastPlanned(f)))}</span></div>
      ${pct && left ? `<p class="note" style="margin:0.4rem 0 0">${left > 0 ? `${esc(pctText(left))} not given to a category yet.` : `That's ${esc(pctText(-left))} more than 100%.`}</p>` : ''}</section>
    ${f.cats.length < MAX_CATS ? '<button class="btn2" data-act="tCatOpen" data-c="">+ Add a category</button>' : ''}
    <p class="muted small">${pct ? 'Each category is a share of the Feast total.' : 'The Feast plan is the categories added up.'} Feast includes the Last Great Day.</p>
    <button class="btn2" data-act="feastOpen" data-y="${sum.year}">${icon('sunset', 20)} Feast trip</button></main>`, 'tithePlan');
};

S.titheAmt = () => shell('Plan', 'tithe', `<main class="screen"><section class="card stack"><p class="label">${esc(st.tamt.k === 'feastTotal' ? 'Feast total' : PLAN_NAMES[st.tamt.k])}: how much do you plan to spend?</p>
  <div class="amount money">${esc(usd2(Number(st.tamt.pad || 0)))}</div>${tPad('tAmtPad')}</section>
  <button class="btn main" data-act="tAmtSave">Save</button><button class="btn2" data-go="${st.tamt.k === 'feastTotal' ? 'feastPlan' : 'tithePlan'}">Cancel</button></main>`, st.tamt.k === 'feastTotal' ? 'feastPlan' : 'tithePlan');

S.catEdit = () => {
  const x = st.tcat, plan = tPlan(), pct = plan.feast.mode === 'percent', val = Number(x.pad || 0);
  return shell(x.id ? 'Change category' : 'Add a category', 'tithe', `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" id="tcatName" value="${esc(x.name)}" placeholder="For example Offering" maxlength="30"></label>
    <section class="card stack"><p class="label">${pct ? 'Share of the Feast total' : 'How much you plan to spend'}</p>
      <div class="amount money">${pct ? `${esc(String(val))}%` : esc(usd2(val))}</div>
      ${pct ? `<p class="muted small" style="margin:0;text-align:center">${esc(usd(Math.round(plan.feast.total * val) / 100))} of ${esc(usd(plan.feast.total))}</p>` : ''}${tPad('tCatPad')}</section>
    ${x.msg ? `<p class="bad">${esc(x.msg)}</p>` : ''}
    <button class="btn main" data-act="tCatSave">Save</button>
    ${x.id && x.id !== OTHER ? '<button class="btn2" data-act="tCatRemove">Remove this category</button>' : ''}
    <button class="btn2" data-go="feastPlan">Cancel</button></main>`, 'feastPlan');
};

function texpOpen(holyDayId, back) {
  const id = groupId(holyDayId || defaultHolyDay(tToday()));
  st.texp = { holyDayId: id, catId: id.endsWith('-tabernacles') ? 'food' : '', pad: '', note: '', back };
  go('titheExp');
}
// Returns true when it handled the tap.
const keepEnv = () => { if (st.envDraft) { st.envDraft.name = document.getElementById('envName')?.value ?? st.envDraft.name; st.envDraft.amount = document.getElementById('envAmt')?.value ?? st.envDraft.amount; } };
function titheAct(act, d) {
  const keep = () => { if (st.texp) st.texp.note = document.getElementById('texpNote')?.value ?? st.texp.note; if (st.tcat) st.tcat.name = document.getElementById('tcatName')?.value ?? st.tcat.name; };
  keep();
  switch (act) {
    case 'feastDemo': st.feastDemo = !st.feastDemo; render(); return true;
    case 'tYearNotice': st.yearNotice = !st.yearNotice; render(); return true;
    case 'texpOpen': texpOpen(d.h || '', d.h ? 'calendar' : 'tithes'); return true;
    case 'texpPick': st.texp.picking = !st.texp.picking; render(); return true;
    case 'texpDay': st.texp.holyDayId = d.h; st.texp.picking = false; st.texp.catId = d.h.endsWith('-tabernacles') ? 'food' : ''; render(); return true;
    case 'texpCat': st.texp.catId = d.c; render(); return true;
    case 'texpEnv': st.texp.env = d.e || ''; render(); return true;
    case 'tcFirstSent': { const a = Number(d.amt); st.tcFirst = a; st.titheFirst.push({ date: pDay('tcOn'), amount: a, note: 'For your 11/27 paycheck' }); undoBar(`First tithe: ${usd2(a)} sent.`, () => { st.tcFirst = null; st.titheFirst.pop(); }); render(); return true; }
    case 'tcFirstUndo': st.tcFirst = null; st.titheFirst.pop(); st.checks = st.checks.filter((c) => !c.data.from?.firstTithe); render(); return true;
    case 'tcFirstCheck': { const last = [...st.checks].reverse().find((c) => c.data.from?.firstTithe && c.data.acct); st.tcCkOn = pDay('tcOn'); st.tcCheck = { amount: Number(d.amt), checkNo: '', acct: last?.data.acct || 'wf' }; go('tcCheck'); return true; }
    case 'tcCkAcct': st.tcCheck.checkNo = document.getElementById('tcNo')?.value ?? st.tcCheck.checkNo; st.tcCheck.acct = d.v; render(); return true;
    case 'tcCkSave': {
      const x = st.tcCheck, no = document.getElementById('tcNo')?.value ?? x.checkNo, fid = 'tf' + Date.now(), on = pDay('tcCkOn');
      const { data } = cleanCheck({ acct: x.acct, amount: x.amount, to: 'First tithe', checkNo: no, written: on, from: { firstTithe: fid } }, TODAY, { noAcct: true });
      const rec = { id: 'k' + Date.now(), data }; st.checks.push(rec);
      const tf = { id: fid, date: on, amount: x.amount, note: `By ${checkTitle(data).split(' · ')[0].toLowerCase()}`, check: rec.id }; st.titheFirst.push(tf); st.tcFirst = x.amount; st.tcCheck = null;
      undoBar(`First tithe: ${usd2(x.amount)} sent by check.`, () => { st.tcFirst = null; st.titheFirst = st.titheFirst.filter((t) => t !== tf); st.checks = st.checks.filter((c) => c !== rec); });
      go('tithes'); return true;
    }
    case 'titheStart': st.tstart = { second: String(st.titheSetup.secondNow), first: st.titheSetup.firstPaid ? String(st.titheSetup.firstPaid) : '' }; go('titheStart'); return true;
    case 'titheStartSave': {
      const n = (id) => Number(String(document.getElementById(id)?.value || '').replace(/[$,\s]/g, '')) || 0;
      st.titheSetup = { ...st.titheSetup, secondNow: n('tsSecond'), firstPaid: n('tsFirst') };
      toast(`Saved. Your second tithe: ${usd2(tSum().balance)}.`); go('titheHistory'); return true;
    }
    case 'cashOpen': st.cashBack = d.back || 'money'; go('cash'); return true;
    case 'envOpen': { const e = st.cash.find((x) => x.id === d.id); st.envDraft = e ? { id: e.id, name: e.name, amount: String(envAmt(e)), tithe: e.tithe } : { id: null, name: '', amount: '', tithe: false, back: d.back || 'cash' }; go('envEdit'); return true; }
    // Checks not taken out yet (Nov 29).
    // From Balances an account is picked already; from Outstanding checks she picks it (Jen, Dec 1).
    case 'ckAdd': st.ckDraft = { acct: d.acct || '', pad: '', to: '', checkNo: '', written: TODAY, note: '' }; st.ckAddBack = d.back || 'balances'; go('ckAdd'); return true;
    case 'ckPad': case 'ckAcct': { const x = st.ckDraft, v = (id, k) => { x[k] = document.getElementById(id)?.value ?? x[k]; };
      v('ckTo', 'to'); v('ckNo', 'checkNo'); v('ckWritten', 'written'); v('ckNote', 'note');
      if (act === 'ckPad') x.pad = padPress(x.pad || '', d.k); else x.acct = d.acct; render(); return true; }
    case 'ckSave': {
      const x = st.ckDraft, v = (id) => document.getElementById(id)?.value;
      const { data, error } = cleanCheck({ acct: x.acct, amount: x.pad, to: v('ckTo'), checkNo: v('ckNo'), written: v('ckWritten'), note: v('ckNote') }, TODAY);
      if (error) { x.msg = error; render(); return true; }
      const rec = { id: 'k' + Date.now(), data }; st.checks.push(rec); st.ckDraft = null; st.bankOpen = data.acct;
      undoBar(`Saved ${checkTitle(data)}: ${usd2(data.amount)}.`, () => { st.checks = st.checks.filter((c) => c !== rec); });
      go(st.ckAddBack || 'balances'); return true;
    }
    case 'ckPage': st.ckId = d.id; st.ckBack = d.back || 'balances'; go('ckPage'); return true;
    case 'ckClear': case 'ckCancel': case 'ckNot': {
      const c = st.checks.find((x) => x.id === st.ckId), was = c.data;
      // Cancelling a check written for a bill puts the bill back to Due (Jen, Nov 29); for first tithe, it's not sent any more.
      if (act === 'ckCancel' && was.from) {
        const bill = was.from.bill && st.bills.find((b) => b.id === was.from.bill), tf = was.from.firstTithe && st.titheFirst.find((t) => t.id === was.from.firstTithe);
        if (!confirm(`Cancel ${checkTitle(was).split(' · ')[0].toLowerCase()}? ${bill ? `${bill.name} goes back to Due.` : 'Your first tithe goes back to not sent.'}`)) return true;
        const bWas = bill && { paid: bill.paid, check: bill.check }, tcWas = st.tcFirst;
        c.data = { ...was, status: 'cancelled' };
        if (bill) { bill.paid = null; bill.check = null; }
        if (tf) { st.titheFirst = st.titheFirst.filter((t) => t !== tf); st.tcFirst = null; }
        undoBar(`${checkTitle(was)}: Cancelled. ${bill ? `${bill.name} is Due again.` : 'First tithe not sent.'}`, () => { c.data = was; if (bill) Object.assign(bill, bWas); if (tf) { st.titheFirst.push(tf); st.tcFirst = tcWas; } });
        go(st.ckBack || 'balances'); return true;
      }
      c.data = act === 'ckClear' ? { ...was, status: 'cleared', clearedOn: TODAY, auto: false, tx: null } : act === 'ckCancel' ? { ...was, status: 'cancelled' } : { ...was, status: 'pending', clearedOn: '', auto: false, tx: null, notTx: was.tx ? [...was.notTx, was.tx.key] : was.notTx };
      st.bankOpen = was.acct;
      undoBar(`${checkTitle(was)}: ${{ ckClear: 'Marked cleared.', ckCancel: 'Cancelled.', ckNot: 'Marked outstanding.' }[act]}`, () => { c.data = was; });
      go(st.ckBack || 'balances'); return true;
    }
    // Envelope history (Nov 29).
    case 'envPage': st.envId = d.id; st.envMv = null; st.envBack = d.back || (/^env/.test(st.screen) ? st.envBack : 'cash'); go('envPage'); return true;
    case 'envMove': st.envMv = { env: st.envId, dir: d.dir, pad: '', date: TODAY, note: '' }; go('envMove'); return true;
    case 'envCount': st.envMv = { env: st.envId, pad: '' }; go('envCount'); return true;
    case 'envPad': { const x = st.envMv; x.note = document.getElementById('mvNote')?.value ?? x.note; x.date = document.getElementById('mvDate')?.value || x.date; x.pad = padPress(x.pad || '', d.k); render(); return true; }
    case 'envMoveSave': {
      const x = st.envMv, e = st.cash.find((y) => y.id === x.env);
      const { data, error } = cleanMove({ env: e.id, dir: x.dir, amount: x.pad, date: document.getElementById('mvDate')?.value || x.date, note: document.getElementById('mvNote')?.value ?? x.note }, envAmt(e));
      if (error) { x.msg = error; render(); return true; }
      const id = addLine(e, data); st.envMv = null;
      undoBar(`${data.amount > 0 ? 'Put' : 'Took'} ${usd2(Math.abs(data.amount))} ${data.amount > 0 ? 'in' : 'out of'} ${e.name}. ${usd2(envAmt(e))} in it now.`, () => dropLine(id));
      go('envPage'); return true;
    }
    case 'envCountSave': {
      const x = st.envMv, e = st.cash.find((y) => y.id === x.env), c = countedMove({ env: e.id, counted: x.pad, date: TODAY }, envAmt(e));
      if (c.error) { x.msg = c.error; render(); return true; }
      st.envMv = null;
      if (c.same) { toast(`That's right: ${usd2(envAmt(e))}.`); go('envPage'); return true; }
      const id = addLine(e, c.data);
      undoBar(`Counted: ${c.data.amount > 0 ? '+' : '−'}${usd2(Math.abs(c.data.amount))}. ${usd2(envAmt(e))} in it now.`, () => dropLine(id));
      go('envPage'); return true;
    }
    case 'envLine': st.envLineId = d.id; go('envLine'); return true;
    case 'envLineSave': { const m = st.cashMoves.find((x) => x.id === st.envLineId); m.data = { ...m.data, note: (document.getElementById('mvNote')?.value || '').trim().slice(0, 60) }; st.envId = m.data.env; toast('Saved.'); go('envPage'); return true; }
    case 'envLineDelete': { const m = dropLine(st.envLineId); st.envId = m.data.env; undoBar(`Deleted the ${usd2(Math.abs(m.data.amount))} line.`, () => st.cashMoves.push(m)); go('envPage'); return true; }
    case 'envTithe': keepEnv(); st.envDraft.tithe = !!d.v; render(); return true;
    case 'envSave': {
      keepEnv(); const x = st.envDraft, others = st.cash.filter((e) => e.id !== x.id);
      const name = x.name.trim().replace(/\s+/g, ' ').slice(0, 30), amount = x.amount.trim() === '' ? 0 : Number(x.amount.replace(/[$,\s]/g, ''));
      if (!name) { x.msg = 'Type a name for it first, like Emergency fund.'; render(); return true; }
      if (others.some((e) => e.name.toLowerCase() === name.toLowerCase())) { x.msg = `You already have ${name}.`; render(); return true; }
      if (!Number.isFinite(amount) || amount < 0) { x.msg = 'Type how much cash is in it, like 200.'; render(); return true; }
      const was = st.cash.find((e) => e.id === x.id), rec = { id: x.id || 'c' + Date.now(), name, amount: was ? envAmt(was) : Math.round(amount * 100) / 100, tithe: !!x.tithe };
      st.cash = [...others, rec]; st.envDraft = null;
      if (!was && rec.amount) st.cashMoves.push(startMove(envRec(rec), st.cashMoves, TODAY)); // a new envelope's history starts with what she typed
      undoBar(`Saved ${name}${was ? '' : `: ${usd2(rec.amount)}`}.`, () => { st.cash = was ? st.cash.map((e) => (e.id === rec.id ? was : e)) : st.cash.filter((e) => e !== rec); });
      if (was) { st.envId = rec.id; go('envPage'); } else go(x.back || 'cash'); return true;
    }
    case 'envRemove': { const e = st.cash.find((x) => x.id === st.envDraft.id), gone = st.cashMoves.filter((m) => m.data.env === e.id); st.cash = st.cash.filter((x) => x !== e); st.cashMoves = st.cashMoves.filter((m) => m.data.env !== e.id); st.envDraft = null; undoBar(`Removed ${e.name}.`, () => { st.cash.push(e); st.cashMoves.push(...gone); }); go('cash'); return true; }
    case 'texpNote': st.texp.noting = true; render(); return true;
    case 'texpReceipt': st.texp.receipt = true; toast('In the app, the camera opens. The photo is shrunk and locked on her phone, then sent on Wi-Fi.'); render(); return true;
    case 'texpPad': st.texp.pad = padPress(st.texp.pad, d.k); render(); return true;
    case 'texpSave': {
      const x = st.texp, { record } = cleanExpense({ date: pDay('texpOn') === TODAY ? tToday() : pDay('texpOn'), holyDayId: x.holyDayId, catId: x.catId, amount: x.pad, note: x.note }, tSum().balance);
      // Paid with second tithe cash: a line comes out of that envelope (never below $0).
      const env = x.env ? st.cash.find((e) => e.id === x.env) : null;
      const plan = tPlan(Number(record.holyDayId.slice(0, 4)));
      record.id = 'tx' + Date.now();
      if (env) { record.env = env.id; const used = spendFrom({ amount: envAmt(env) }, record.amount).used; if (used) addLine(env, { env: env.id, date: record.date, at: Date.now(), amount: -used, note: `${tHolyName(record.holyDayId)}${record.catId ? ' · ' + tCatName(plan, record.catId) : ''}`, from: { titheExpense: record.id } }, 'texp-' + record.id); }
      st.texpList.push(record); const back = x.back; st.texp = null;
      undoBar(`Saved ${usd2(record.amount)}${record.catId ? ' for ' + tCatName(plan, record.catId) : ''}${env ? ` from ${env.name}` : ''}.${record.over ? ` ${usd2(record.over)} is from your own money.` : ` Second tithe left: ${usd2(tSum().balance)}.`}`, () => { st.texpList = st.texpList.filter((e) => e !== record); dropLine('texp-' + record.id); });
      go(back); return true;
    }
    case 'texpDelete': {
      const e = st.texpList.splice(Number(d.i), 1)[0], env = e.env ? st.cash.find((x) => x.id === e.env) : null;
      const line = dropLine('texp-' + e.id); // its line comes off the envelope, so the cash is back in it
      undoBar(`Deleted the ${usd2(e.amount)} expense.${env && line ? ` ${usd2(Math.abs(line.data.amount))} went back in ${env.name}.` : ''}`, () => { st.texpList.push(e); if (line) st.cashMoves.push(line); }); render(); return true;
    }
    case 'tAmtOpen': { const p = tPlan(); st.tamt = { k: d.k, pad: String((d.k === 'feastTotal' ? p.feast.total : p.amounts[d.k]) || '') }; go('titheAmt'); return true; }
    case 'tAmtPad': st.tamt.pad = padPress(st.tamt.pad, d.k); render(); return true;
    case 'tAmtSave': { const p = structuredClone(tPlan()), v = Number(st.tamt.pad || 0); if (st.tamt.k === 'feastTotal') p.feast.total = v; else p.amounts[st.tamt.k] = v; savePlanP(p); go(st.tamt.k === 'feastTotal' ? 'feastPlan' : 'tithePlan'); return true; }
    case 'tMode': savePlanP(setMode(tPlan(), d.v).plan); render(); return true;
    case 'tCatOpen': { const p = tPlan(), c = p.feast.cats.find((y) => y.id === d.c), v = c ? (p.feast.mode === 'percent' ? Math.round(c.percent * 10) / 10 : c.amount) : 0; st.tcat = { id: c?.id || null, name: c?.name || '', pad: v ? String(v) : '' }; go('catEdit'); return true; }
    case 'tCatPad': st.tcat.pad = padPress(st.tcat.pad, d.k); render(); return true;
    case 'tCatSave': {
      const x = st.tcat; let p = tPlan();
      const r = x.id ? renameCat(p, x.id, x.name) : addCat(p, x.name);
      if (r.error) { x.msg = r.error; render(); return true; }
      p = setCat(r.plan, x.id || r.id, Number(x.pad || 0)).plan; savePlanP(p); go('feastPlan'); return true;
    }
    case 'tCatRemove': {
      const x = st.tcat, before = tPlan(), name = tCatName(before, x.id);
      const moved = st.texpList.filter((e) => e.catId === x.id), spent = moved.reduce((s, e) => s + e.amount - (e.over || 0), 0);
      if (!confirm(spent ? `Remove ${name}? The ${usd2(spent)} you spent on it moves to Other.` : `Remove ${name}?`)) return true;
      savePlanP(removeCat(before, x.id).plan); moved.forEach((e) => { e.catId = OTHER; });
      undoBar(`Removed ${name}.`, () => { savePlanP(before); moved.forEach((e) => { e.catId = x.id; }); });
      go('feastPlan'); return true;
    }
  }
  return false;
}

// Health: one toggle at the top for each part, so nothing is buried.
// Six tabs, three to a line (Jen, Dec 1); the tabs, Weight and Feel are the app's own
// (js/screens/healthview.js, built in).
S.health = () => {
  st.htab = st.htab || 'sugar';
  const toggle = hvTabsHtml(st.htab);
  const body = { sugar: sugarHtml, weight: () => weightTabHtml(hvIoP), feel: () => feelTabHtml(hvIoP), meds: medsHtml, labs: labsHtml, history: historyHtml }[st.htab]();
  return shell('Health', 'heart', `<main class="screen">${toggle}${body}
    <p class="muted small">Lifehack shows your numbers and the ranges printed on your reports. It doesn't give medical advice.</p></main>`);
};

function sugarHtml() {
  const r = st.readings.filter((x) => x.tag === 'Fasting').slice(-14), vals = r.map((x) => x.v), last = r[r.length - 1];
  // Every reading of the last 14 days on the chart, fasting ones on the line, the others hollow;
  // tap a dot for its day, time and kind (Jen, Dec 1). Drawn by the app's own hvSugarChart.
  const inRange = vals.filter((v) => v >= SUGAR_LO && v <= SUGAR_HI).length;
  const avg = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  const shown = st.readings.filter((x) => x.date >= addDays(TODAY, -13) && x.date <= TODAY).map((x) => ({ date: x.date, time: x.time, value: x.v, tag: x.tag }));
  const chart = hvSugarChart(shown, { lo: SUGAR_LO, hi: SUGAR_HI }, st.sgTip);
  return `<section class="card stack"><div class="row" style="align-items:baseline;flex-wrap:nowrap"><div class="amount" style="text-align:left;flex:0">${last.v}</div><div>mg/dL · fasting, ${last.date === TODAY ? 'this morning' : esc(shortDate(last.date))}</div></div>
      ${chart}<div class="kv"><span>Average, 14 days</span><strong>${avg}</strong></div><div class="kv"><span>In your range</span><strong>${inRange} of ${vals.length}</strong></div>
      <button class="btn main" data-go="reading">${icon('plus', 24)} Add a reading</button></section>
    ${readingsHtml()}
    <button class="icard" data-act="sugarNumbers">${icon('drop', 28)}<div class="body"><div class="title">Your numbers from your doctor</div><div class="muted">Range 80–130 · alert under 70 or over 250</div></div><span class="chev">${icon('chevron')}</span></button>`;
}

// Recent readings: one line each, grouped by day, coloured in or out of her range. Tap one for Delete.
const SUGAR_LO = 80, SUGAR_HI = 130;
function readingsHtml() {
  const sorted = st.readings.map((r, i) => ({ r, i })).sort((a, b) => (b.r.date + b.r.time).localeCompare(a.r.date + a.r.time));
  // The last 5 show; See more shows the rest (Jen, Dec 1).
  const rows = st.rdgMore ? sorted.slice(0, 30) : sorted.slice(0, 5);
  const more = sorted.length > 5 ? `<button class="link" data-act="rdgMore">${st.rdgMore ? 'See fewer' : `See more (${Math.min(sorted.length, 30) - 5})`}</button>` : '';
  const days = [...new Set(rows.map((x) => x.r.date))];
  const dayLabel = (iso) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : dayName(iso));
  const line = ({ r, i }) => {
    const word = r.v > SUGAR_HI ? 'High' : r.v < SUGAR_LO ? 'Low' : '', open = st.rdgOpen === i;
    return `<button class="rdg" data-act="rdgOpen" data-i="${i}" aria-expanded="${open}"><span>${esc(t12(r.time))}</span><span class="muted">${esc(r.tag)}</span><span class="rval ${word ? 'out' : 'in'}">${r.v}${word ? ` ${word}` : ''}</span></button>
      ${open ? `<div class="rdgopen"><span>${r.v} mg/dL, ${word ? `${word === 'High' ? 'above' : 'below'} your range` : 'in your range'} (${SUGAR_LO}–${SUGAR_HI})</span><button class="btn2" data-act="rdgDel" data-i="${i}">Delete</button></div>` : ''}`;
  };
  return `<section class="card"><p class="label">Recent readings</p>${days.map((d) => `<p class="rday">${esc(dayLabel(d))}</p>${rows.filter((x) => x.r.date === d).map(line).join('')}`).join('')}${more}
    <p class="muted small" style="margin:0.5rem 0 0">Green is in your range, orange is outside it. Tap a reading to delete it.</p></section>`;
}

function medsHtml() {
  const rows = st.meds.map((m, i) => ({ m, i, out: runsOut(m) })).sort((a, b) => a.out.localeCompare(b.out));
  // As the app: folded to its name and "Generic for …"; the chevron opens the rest (Jen, Dec 1).
  return `<button class="btn main" data-act="medAdd">${icon('plus', 24)} Add a medicine</button>`
    + rows.map(({ m, i, out }) => { const left = daysBetween(TODAY, out), soon = left <= 7, open = (st.medOpen || []).includes(i);
      const head = `<button class="foldrow" data-act="medFold" data-i="${i}" aria-expanded="${open}"><span><span class="title" style="display:block">${esc(m.name)}</span>${m.generic ? `<span class="muted">Generic for ${esc(m.generic)}</span>` : ''}</span><span class="row" style="flex:0;flex-wrap:nowrap;align-items:center;gap:0.4rem">${soon ? '<span class="pill due">Refill soon</span>' : ''}<span class="chev ${open ? 'up' : ''}">${icon('chevron')}</span></span></button>`;
      if (!open) return `<section class="card">${head}</section>`;
      const who = [m.from && 'From ' + m.from, m.pharmacy].filter(Boolean).join(' · ');
      return `<section class="card stack">${head}
    <div class="muted">${esc(m.how)}${m.for ? ' · for ' + esc(m.for) : ''}</div>
    <div>Runs out about <strong>${esc(shortDate(out))}</strong> · ${left} ${left === 1 ? 'day' : 'days'} left</div>
    <div class="muted small">Last filled ${esc(shortDate(m.last))}, ${m.qty}</div>
    ${who ? `<div class="muted small">${esc(who)}</div>` : ''}
    <div class="row"><button class="btn2" data-act="filled" data-i="${i}">Filled today</button><button class="btn2" data-act="medChange" data-i="${i}">Change</button></div>
    ${st.fillFor === i ? `<div class="row" style="flex-wrap:nowrap;align-items:flex-end"><label class="stack"><span class="label">Filled on</span><input class="input" type="date" id="fillDate" max="${TODAY}" value="${TODAY}"></label><button class="btn" style="flex:0" data-act="filled" data-i="${i}" data-pick="1">Save</button></div>`
      : `<button class="link" style="align-self:flex-start;min-height:2.6rem;padding:0" data-act="fillOther" data-i="${i}">Filled on another day</button>`}</section>`; }).join('')
    + `<section class="card"><div class="kv"><span>Allergies</span><strong>Penicillin</strong></div></section>
    <button class="btn2" data-act="print" data-what="your medicine list, with your allergies, what each is for, who prescribed it and your pharmacy">Print my list</button>
    <p class="muted small">Refill reminders only, never reminders to take a dose. They say just "A refill is coming up", so the medicine's name never shows on your lock screen.</p>`;
}

// ---------- lab results (sample numbers; tests, units and ranges laid out the way her lab prints them) ----------
// Her lab's report (through her doctor's portal) groups tests into panels, prints each range
// as text ("0 - 40", ">59", "Not Estab."), marks H or L itself, and can cancel one ("n/a*").
// Lifehack keeps the range exactly as printed, and flags High or Low only from that range.
const LAB_DATES = ['2025-12-09', '2026-06-10', '2026-11-18'];
const T = (panel, test, plain, unit, range, lo, hi, v, note = '') => ({ panel, test, plain, unit, range, lo, hi, v, note });
// Panel names as her lab prints them.
const CBC = 'CBC with differential', CMP = 'Comp. metabolic panel (14)', LIP = 'Lipid panel with LDL/HDL ratio', A1C = 'Hemoglobin A1c', IRON = 'Iron and TIBC', FER = 'Ferritin';
const LABS = [
  T(CBC, 'WBC', 'White blood cells', 'x10E3/uL', '3.4 - 10.8', 3.4, 10.8, [5.8, 6.5, 5.9]),
  T(CBC, 'RBC', 'Red blood cells', 'x10E6/uL', '3.77 - 5.28', 3.77, 5.28, [4.71, 4.85, 4.8]),
  T(CBC, 'Hemoglobin', '', 'g/dL', '11.1 - 15.9', 11.1, 15.9, [13.6, 13.9, 13.8]),
  T(CBC, 'Hematocrit', '', '%', '34.0 - 46.6', 34, 46.6, [41.2, 42, 41.5]),
  T(CBC, 'MCV', 'Size of red cells', 'fL', '79 - 97', 79, 97, [88, 87, 86]),
  T(CBC, 'MCH', 'Hemoglobin in each red cell', 'pg', '26.6 - 33.0', 26.6, 33, [28.9, 28.7, 28.8]),
  T(CBC, 'MCHC', 'Hemoglobin concentration', 'g/dL', '31.5 - 35.7', 31.5, 35.7, [33, 33.1, 33.3]),
  T(CBC, 'RDW', 'Spread of red cell sizes', '%', '11.7 - 15.4', 11.7, 15.4, [13.1, 13.4, 13.2]),
  T(CBC, 'Platelets', '', 'x10E3/uL', '150 - 450', 150, 450, [212, 198, 205]),
  T(CBC, 'Neutrophils', '', '%', 'Not Estab.', null, null, [62, 64, 60]),
  T(CBC, 'Lymphs', 'Lymphocytes', '%', 'Not Estab.', null, null, [28, 27, 30]),
  T(CBC, 'Monocytes', '', '%', 'Not Estab.', null, null, [7, 6, 7]),
  T(CBC, 'Eos', 'Eosinophils', '%', 'Not Estab.', null, null, [2, 2, 2]),
  T(CBC, 'Basos', 'Basophils', '%', 'Not Estab.', null, null, [1, 1, 1]),
  T(CBC, 'Neutrophils (Absolute)', '', 'x10E3/uL', '1.4 - 7.0', 1.4, 7, [3.6, 4.2, 3.5]),
  T(CBC, 'Lymphs (Absolute)', '', 'x10E3/uL', '0.7 - 3.1', 0.7, 3.1, [1.6, 1.8, 1.8]),
  T(CBC, 'Monocytes (Absolute)', '', 'x10E3/uL', '0.1 - 0.9', 0.1, 0.9, [0.4, 0.4, 0.4]),
  T(CBC, 'Eos (Absolute)', '', 'x10E3/uL', '0.0 - 0.4', 0, 0.4, [0.1, 0.1, 0.1]),
  T(CBC, 'Baso (Absolute)', '', 'x10E3/uL', '0.0 - 0.2', 0, 0.2, [0.1, 0.1, 0]),
  T(CBC, 'Immature Granulocytes', '', '%', 'Not Estab.', null, null, [0, 0, 0]),
  T(CBC, 'NRBC', 'Young red cells', '', 'N/A', null, null, [0, 0, 'Not done'], 'Results cancelled due to non-performance.'),
  T(CMP, 'Glucose', 'Blood sugar', 'mg/dL', '70 - 99', 70, 99, [96, 104, 92]),
  T(CMP, 'BUN', 'Kidneys (urea nitrogen)', 'mg/dL', '6 - 24', 6, 24, [15, 17, 14]),
  T(CMP, 'Creatinine', 'Kidneys', 'mg/dL', '0.57 - 1.00', 0.57, 1, [0.84, 0.88, 0.82]),
  T(CMP, 'eGFR', 'Kidney filtering', 'mL/min/1.73', '>59', 60, null, [80, 77, 83]),
  T(CMP, 'BUN/Creatinine Ratio', '', '', '9 - 23', 9, 23, [18, 19, 17]),
  T(CMP, 'Sodium', '', 'mmol/L', '134 - 144', 134, 144, [140, 139, 141]),
  T(CMP, 'Potassium', '', 'mmol/L', '3.5 - 5.2', 3.5, 5.2, [4.4, 4.6, 4.3]),
  T(CMP, 'Chloride', '', 'mmol/L', '96 - 106', 96, 106, [101, 100, 102]),
  T(CMP, 'Carbon Dioxide, Total', '', 'mmol/L', '20 - 29', 20, 29, [24, 26, 25]),
  T(CMP, 'Calcium', '', 'mg/dL', '8.7 - 10.2', 8.7, 10.2, [9.6, 9.9, 10.4]),
  T(CMP, 'Protein, Total', '', 'g/dL', '6.0 - 8.5', 6, 8.5, [7.1, 7.3, 7]),
  T(CMP, 'Albumin', '', 'g/dL', '3.8 - 4.9', 3.8, 4.9, [4.5, 4.6, 4.4]),
  T(CMP, 'Globulin, Total', '', 'g/dL', '1.5 - 4.5', 1.5, 4.5, [2.6, 2.7, 2.6]),
  T(CMP, 'Bilirubin, Total', 'Liver', 'mg/dL', '0.0 - 1.2', 0, 1.2, [0.7, 0.8, 0.6]),
  T(CMP, 'Alkaline Phosphatase', 'Liver and bone', 'IU/L', '49 - 135', 49, 135, [58, 52, 47]),
  T(CMP, 'AST (SGOT)', 'Liver', 'IU/L', '0 - 40', 0, 40, [21, 24, 22]),
  T(CMP, 'ALT (SGPT)', 'Liver', 'IU/L', '0 - 32', 0, 32, [18, 20, 19]),
  T(LIP, 'Cholesterol, Total', '', 'mg/dL', '100 - 199', 100, 199, [214, 201, 192]),
  T(LIP, 'Triglycerides', '', 'mg/dL', '0 - 149', 0, 149, [168, 152, 139]),
  T(LIP, 'HDL Cholesterol', '"Good" cholesterol', 'mg/dL', '> 39', 40, null, [48, 51, 55]),
  T(LIP, 'VLDL Cholesterol Cal', '', 'mg/dL', '5 - 40', 5, 40, [31, 28, 26]),
  T(LIP, 'LDL Chol Calc (NIH)', '"Bad" cholesterol', 'mg/dL', '0 - 99', 0, 99, [131, 124, 118], 'The report adds a table of LDL goals by heart-risk group.'),
  T(LIP, 'LDL/HDL Ratio', '', 'ratio', '0.0 - 3.2', 0, 3.2, [2.7, 2.4, 2.1], 'The report adds average-risk ratios for men and women.'),
  T(A1C, 'Hemoglobin A1c', 'Average blood sugar, 3 months', '%', '4.8 - 5.6', 4.8, 5.6, [6.4, 6.1, 5.9], 'Prediabetes: 5.7 - 6.4. Diabetes: >6.4. Glycemic control for adults with diabetes: <7.0'),
  T(IRON, 'Iron Bind.Cap.(TIBC)', 'How much iron the blood can carry', 'ug/dL', '250 - 450', 250, 450, [340, 352, 347]),
  T(IRON, 'UIBC', '', 'ug/dL', '131 - 425', 131, 425, [262, 270, 268]),
  T(IRON, 'Iron', '', 'ug/dL', '27 - 159', 27, 159, [78, 82, 79]),
  T(IRON, 'Iron Saturation', '', '%', '15 - 55', 15, 55, [23, 23, 23]),
  T(FER, 'Ferritin', 'Stored iron', 'ng/mL', '30 - 327', 30, 327, [120, 131, 128]),
];
// The report itself, kept with the results (a photo of the paper, or the PDF from the portal).
const LAB_DOCS = { 1: { kind: 'Photo', who: 'Dr. Patel' }, 2: { kind: 'PDF', who: 'Dr. Patel' } };
// Kept without typing the numbers in: she can view it, or have Lifehack read it later.
const LAB_KEPT = [{ date: '2026-09-02', what: 'Eye pressure test', who: 'Dr. Nguyen', kind: 'Photo' }];
const PANELS = [...new Set(LABS.map((t) => t.panel))];
const isNum = (v) => typeof v === 'number';
const hasRange = (t) => t.lo != null || t.hi != null;
const flag = (t, v) => (!isNum(v) || !hasRange(t) ? '' : t.hi != null && v > t.hi ? 'High' : t.lo != null && v < t.lo ? 'Low' : '');
const rangeText = (t) => (hasRange(t) ? t.range : 'No range on the report');
const fmtV = (v) => (v == null ? '–' : String(v));
const testName = (t) => `<strong>${esc(t.test)}</strong>${t.plain ? `<span class="muted small"> · ${esc(t.plain)}</span>` : ''}`;
const valText = (t, v) => (isNum(v) ? `<strong class="money">${fmtV(v)}</strong> <span class="muted small">${esc(t.unit)}</span>` : `<span class="muted">${esc(v)}</span>`);

function labsHtml() {
  st.labMode = st.labMode || 'date';
  const lastI = LAB_DATES.length - 1;
  st.labDate = Math.min(st.labDate ?? lastI, lastI); st.labA = Math.min(st.labA ?? lastI - 1, lastI); st.labB = Math.min(st.labB ?? lastI, lastI);
  if (LAB_DATES.length < 2) st.labMode = 'date'; // comparing needs two dates
  st.labTests = st.labTests || ['Hemoglobin A1c', 'Glucose'];
  st.labOpen = st.labOpen || {};
  // A dropdown of her dates, the most recent first (Jen, Dec 1: no rows of chips).
  const dateSel = (key, label) => `<select class="input" id="${key}" aria-label="${label}">${LAB_DATES.map((d, i) => [d, i]).reverse().map(([d, i]) => `<option value="${i}"${st[key] === i ? ' selected' : ''}>${esc(mdy(d))}</option>`).join('')}</select>`;
  let body = '';
  if (!LAB_DATES.length) {
    body = '<section class="card"><p class="muted" style="margin:0">No lab results yet. Add them from the PDF on your doctor’s portal, a photo of the paper, or by typing the numbers.</p></section>';
  } else if (st.labMode === 'date') {
    const i = st.labDate;
    const out = LABS.filter((t) => flag(t, t.v[i]));
    const alert = out.length ? `<div class="note" style="margin-top:0">${out.length} outside the range on the report: ${out.map((t) => `${esc(t.test)} ${fmtV(t.v[i])} ${flag(t, t.v[i])}`).join(', ')}.</div>` : '';
    // One card per panel. A panel with something High or Low opens by itself; the rest fold to one row.
    const panels = PANELS.map((p) => {
      const tests = LABS.filter((t) => t.panel === p && t.v[i] != null), flagged = tests.filter((t) => flag(t, t.v[i]));
      const open = st.labOpen[p] ?? flagged.length > 0;
      const rows = tests.map((t) => { const f = flag(t, t.v[i]); return `<div class="kv"><span>${testName(t)}<br><span class="muted small">Range ${esc(rangeText(t))} ${hasRange(t) ? esc(t.unit) : ''}</span>${t.note ? `<br><span class="muted small">On the report: ${esc(t.note)}</span>` : ''}</span>
        <span style="text-align:right">${valText(t, t.v[i])}${f ? `<br><span class="pill due">${f}</span>` : ''}</span></div>`; }).join('');
      return `<section class="card"><button class="foldrow" data-act="labFold" data-p="${esc(p)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(p)}</span><strong>${flagged.length ? `${flagged.length} outside the range` : 'All in range'}</strong> <span class="muted small">· ${tests.length} tests</span></span><span class="chev">${icon('chevron')}</span></button>${open ? rows : ''}</section>`;
    }).join('');
    body = `<div class="row" style="flex-wrap:nowrap">${dateSel('labDate', 'Results from')}${LAB_DATES.length >= 2 ? '<button class="btn2" style="flex:0 0 auto" data-act="labCompare">Compare</button>' : ''}</div>${alert}
      ${LAB_DOCS[i] ? `<button class="btn2 linkbtn" data-act="labView" data-i="${i}">${icon('list', 22)}<span>View the report (${LAB_DOCS[i].kind === 'PDF' ? 'PDF' : 'photo'})</span></button>` : ''}
      <button class="btn2" data-act="portal" data-who="Dr. Patel">See the full report on Dr. Patel's portal</button>${panels}
      ${st.labAsk === i ? labAskHtml(i) : `<div class="row"><button class="btn2" data-act="print" data-what="these lab results">Print</button><button class="btn2" data-act="labDocDelete" data-i="${i}">Delete</button></div>`}`;
  } else if (st.labMode === 'dates') {
    const a = st.labA, b = st.labB;
    const rows = (p) => LABS.filter((t) => t.panel === p).map((t) => { const x = t.v[a], y = t.v[b];
      const d = isNum(x) && isNum(y) ? Math.round((y - x) * 100) / 100 : null;
      return `<div class="kv"><span>${esc(t.test)}</span><span class="money">${fmtV(isNum(x) ? x : null)} → <strong>${fmtV(isNum(y) ? y : null)}</strong>${d == null ? '' : ` ${d > 0 ? '▲' : d < 0 ? '▼' : '='} ${Math.abs(d)}`}${flag(t, y) ? ` <span class="pill due">${flag(t, y)}</span>` : ''}</span></div>`; }).join('');
    body = `<label class="stack"><span class="label">First date</span>${dateSel('labA', 'First date')}</label><label class="stack"><span class="label">Second date</span>${dateSel('labB', 'Second date')}</label>
      ${PANELS.map((p) => `<section class="card"><p class="label">${esc(p)}</p><div class="kv" style="font-weight:700"><span>Test</span><span>${esc(shortDate(LAB_DATES[a]).slice(4, 9))} → ${esc(shortDate(LAB_DATES[b]).slice(4, 9))}</span></div>${rows(p)}</section>`).join('')}`;
  } else {
    // Test trend (Jen, Dec 1): one test over all her dates, picked from a dropdown.
    const one = LABS.find((t) => t.test === st.labTrend) || LABS.find((t) => t.test === 'Hemoglobin A1c');
    body = `<label class="stack"><span class="label">Which test?</span><select class="input" id="labTrend" aria-label="Which test?">${PANELS.map((p) => `<optgroup label="${esc(p)}">${LABS.filter((t) => t.panel === p && hasRange(t)).map((t) => `<option value="${esc(t.test)}"${one.test === t.test ? ' selected' : ''}>${esc(t.test)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      ${miniChart(one)}`;
  }
  const kept = LAB_KEPT.length ? `<section class="card"><p class="label">Reports kept, numbers not typed in</p>${LAB_KEPT.map((k, j) => `<div class="item"><div class="when">${esc(mdy(k.date))}</div><div class="what">${esc(k.what)} · ${esc(k.who)}</div>
      <div class="row" style="margin-top:0.4rem"><button class="btn2" data-act="labView" data-k="${j}">View it</button><button class="btn2" data-act="labReadKept" data-k="${j}">Read the numbers</button></div></div>`).join('')}</section>` : '';
  return `<button class="btn main" data-act="labAddOpen">${icon('plus', 24)} Add lab results</button>
    ${st.labMode !== 'date' ? '<div class="row"><button class="btn2" data-act="labCompare">Compare something else</button><button class="btn2" data-act="labMode" data-m="date">Done comparing</button></div>' : ''}${body}${kept}${st.labPop ? labPopHtml() : ''}
    ${st.labMode !== 'date' ? '<div class="row"><button class="btn2" data-act="print" data-what="these lab results">Print</button></div>' : ''}
    <p class="muted small">Sample numbers. Values outside the range printed on the report are marked High or Low. A test the report gives no range for is never marked.</p>`;
}

// Compare's popup: which kind of compare (Jen, Dec 1).
const labPopHtml = () => `<div class="popwrap" role="dialog" aria-modal="true" aria-label="Compare"><section class="card stack">
    <p style="margin:0"><strong>What would you like to compare?</strong></p>
    <button class="btn2" data-act="labMode" data-m="dates">Two test dates</button>
    <button class="btn2" data-act="labMode" data-m="trend">Test trend</button>
    <button class="link" data-act="labPopNo">Cancel</button></section></div>`;
// Deleting a report that has its PDF or photo and saved results: she says whether the results go too.
const labAskHtml = (i) => `<section class="card stack"><p style="margin:0"><strong>Delete the records stored in the app’s memory as well?</strong></p>
    <p class="muted small" style="margin:0">The ${LAB_DOCS[i].kind === 'PDF' ? 'PDF' : 'photo'} of the report from ${esc(mdy(LAB_DATES[i]))} will be deleted. Its ${LABS.filter((t) => t.v[i] != null).length} results stay in Lifehack unless you tap Yes.</p>
    <div class="row"><button class="btn2" data-act="labDeleteAll" data-i="${i}">Yes, delete them too</button><button class="btn2" data-act="labDeleteFile" data-i="${i}">No, keep them</button></div>
    <button class="link" data-act="labAskNo">Cancel</button></section>`;

// One date's results go (and its report). Gives back a function that puts it all back, for Undo.
function labDropDate(i) {
  const snap = { dates: [...LAB_DATES], vs: LABS.map((t) => [...t.v]), docs: { ...LAB_DOCS }, sel: [st.labDate, st.labA, st.labB] };
  const docs = {};
  for (const [k, x] of Object.entries(LAB_DOCS)) { const n = Number(k); if (n !== i) docs[n > i ? n - 1 : n] = x; }
  const setDocs = (o) => { for (const k of Object.keys(LAB_DOCS)) delete LAB_DOCS[k]; Object.assign(LAB_DOCS, o); };
  LAB_DATES.splice(i, 1); LABS.forEach((t) => t.v.splice(i, 1)); setDocs(docs);
  const last = LAB_DATES.length - 1; st.labDate = last; st.labA = last - 1; st.labB = last;
  return () => { LAB_DATES.splice(0, LAB_DATES.length, ...snap.dates); LABS.forEach((t, j) => { t.v = snap.vs[j]; }); setDocs(snap.docs); [st.labDate, st.labA, st.labB] = snap.sel; };
}

function miniChart(t) {
  const W = 160, H = 110, pts = t.v.map((v, i) => [i, v]).filter(([, v]) => isNum(v)), vals = pts.map(([, v]) => v);
  const lo = Math.min(...vals, t.lo ?? Infinity, t.hi ?? Infinity), hi = Math.max(...vals, t.hi ?? -Infinity, t.lo ?? -Infinity);
  const pad = (hi - lo) * 0.15 || 1, min = lo - pad, max = hi + pad;
  const x = (i) => 14 + (i / (t.v.length - 1)) * (W - 28), y = (v) => 10 + ((max - v) / (max - min)) * (H - 30);
  const top = t.hi != null ? y(t.hi) : 10, bottom = t.lo != null ? y(Math.max(t.lo, min)) : H - 20;
  const band = hasRange(t) ? `<rect x="10" y="${top}" width="${W - 20}" height="${Math.max(0, bottom - top)}" fill="var(--tint-green)"/>` : '';
  return `<section class="card" style="padding:0.8rem"><div class="title">${esc(t.test)}</div>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t.test)}: ${vals.join(', ')} ${esc(t.unit)}">${band}
      <polyline points="${pts.map(([i, v]) => `${x(i)},${y(v)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
      ${pts.map(([i, v]) => `<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${flag(t, v) ? 'var(--amber)' : 'var(--accent)'}"/>`).join('')}
      <text x="14" y="${H - 4}">${shortDate(LAB_DATES[0]).slice(4, 9)}</text><text x="${W - 14}" y="${H - 4}" text-anchor="end">${shortDate(LAB_DATES[LAB_DATES.length - 1]).slice(4, 9)}</text></svg>
    <div class="small muted">${vals.map(fmtV).join(' → ')} ${esc(t.unit)}</div></section>`;
}

// ---------- medical history ----------
function historyHtml() {
  const visits = [
    ...st.events.filter((e) => e.date < TODAY && CONTACTS[e.who]?.kind === 'Doctor' && st.marks[e.id] !== 'cancelled').map((e) => ({ date: e.date, who: e.who, reason: e.reason, note: e.note || '', spent: e.exp.reduce((s, x) => s + x.amt, 0) })),
    { date: '2026-06-10', who: 'Dr. Patel', reason: 'Checkup', note: 'Lab work done the same day.', spent: 25 },
    { date: '2026-03-02', who: 'Dr. Nguyen', reason: 'Eye exam', note: 'New reading glasses.', spent: 40 },
    { date: '2025-12-09', who: 'Dr. Patel', reason: 'Checkup', note: '', spent: 25 },
  ].sort((a, b) => b.date.localeCompare(a.date));
  // As the app (Jen, Dec 1): the 3 most recent visits on top, then colored tiles for My doctors,
  // Past surgeries and procedures, and All visits; each tile opens its own list (st.hview).
  const visitRow = (v) => `<button class="evrow" data-go="calendar" data-sel="${v.date}"><span class="what"><span class="muted small" style="font-weight:400">${esc(shortDate(v.date))}</span><br>${esc(v.who)} · ${esc(v.reason)}${v.note ? `<div class="muted small" style="font-weight:400">${esc(v.note)}</div>` : ''}${v.spent ? `<div class="muted small" style="font-weight:400">Spent ${usd2(v.spent)}</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>`;
  const back = '<button class="btn2" style="align-self:flex-start" data-act="hview" data-v="">‹ History</button>';
  const note = '<p class="muted small">Doctor appointments become visits by themselves once the day passes, unless you marked them cancelled. Lifehack still asks the next morning if it happened.</p>';
  const docs = Object.entries(CONTACTS).filter(([, c]) => c.kind === 'Doctor').sort((a, b) => a[0].localeCompare(b[0]));
  if (st.hview === 'doctors') return `${back}<section class="card"><p class="label">My doctors</p>
      ${docs.map(([n, c]) => `<button class="evrow" data-act="openContact" data-who="${esc(n)}"><span class="what">${esc(n)}<div class="muted small" style="font-weight:400">${esc([c.sub, c.office].filter(Boolean).join(' · '))}</div></span><span class="chev">${icon('chevron')}</span></button>`).join('')}
      <button class="btn2" style="width:100%;margin-top:0.6rem" data-act="addDoctor">+ Add a doctor</button></section>`;
  if (st.hview === 'procs') return `${back}<section class="card"><p class="label">Past surgeries and procedures</p>
      ${st.procs.map((p) => `<button class="evrow" data-act="addProc"><span class="what">${esc(p.what)}${p.who || p.where ? `<div class="muted small" style="font-weight:400">${esc([p.who, p.where].filter(Boolean).join(' · '))}</div>` : ''}</span><span class="muted">${esc(procWhen(p.when))}</span><span class="chev">${icon('chevron')}</span></button>`).join('')}
      <button class="btn2" style="width:100%;margin-top:0.6rem" data-act="addProc">+ Add a past surgery or procedure</button></section>
    <button class="btn2" data-act="print" data-what="your surgery and procedure history">Print history</button>`;
  if (st.hview === 'visits') {
    // Filter by doctor, or by kind of doctor (their specialty). One filter at a time.
    st.vFilter = st.vFilter || 'All visits';
    const seen = [...new Set(visits.map((v) => v.who))], kinds = [...new Set(seen.map((w) => CONTACTS[w]?.sub).filter(Boolean))];
    // Two dropdowns, each with All (Jen, Dec 1). One filter at a time: picking a doctor sets the kind back to All.
    const sel = (id, label, allLabel, opts) => `<label class="stack"><span class="label">${label}</span><select class="input" id="${id}" aria-label="${label}"><option value="">${allLabel}</option>${opts.map((o) => `<option value="${esc(o)}"${st.vFilter === o ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    const filters = `${sel('vfDoctor', 'Doctor', 'All doctors', seen)}
      ${sel('vfKind', 'Kind of doctor', 'All kinds', kinds)}`;
    const shown = visits.filter((v) => st.vFilter === 'All visits' || v.who === st.vFilter || CONTACTS[v.who]?.sub === st.vFilter);
    return `${back}<section class="card"><p class="label">All visits</p><div class="stack" style="margin-bottom:0.4rem">${filters}</div>
      ${shown.map(visitRow).join('')}</section>
    <button class="btn2" data-act="print" data-what="the visits you see, with the filter you picked">Print these visits</button>${note}`;
  }
  const tile = (v, ic, tint, title, sub) => `<button class="tile ${tint}" data-act="hview" data-v="${v}">${icon(ic, 30)}<span>${title}</span><span class="small" style="font-weight:400">${sub}</span></button>`;
  return `<section class="card"><p class="label">Recent visits</p>${visits.slice(0, 3).map(visitRow).join('')}</section>
    <div class="tiles">
      ${tile('doctors', 'heart', 't-teal', 'My doctors', `${docs.length} doctor${docs.length === 1 ? '' : 's'}`)}
      ${tile('procs', 'list', 't-purple', 'Past surgeries and procedures', st.procs.length ? `${st.procs.length} written down` : 'None yet')}
      ${tile('visits', 'calendar', 't-green', 'All visits', `${visits.length} visit${visits.length === 1 ? '' : 's'}`)}
    </div>${note}`;
}

// Adding lab results, three ways: type them in, read them from a photo or PDF, or just keep the report.
const LAB_WAYS = [
  ['type', 'edit', 'Type them in', 'Pick each test and type the number. The range comes from last time.'],
  ['read', 'camera', 'Read them from a PDF or photo', 'Pick the PDF from your doctor’s portal, or take a photo of the paper. Lifehack reads the numbers on this phone, and you check each one.'],
  ['keep', 'list', 'Just keep the report', 'Save the PDF or photo to look at later. You can read or type the numbers any time.'],
];
// Find a test as she types: every letter filters the list. Tap one to add it.
function labFound() {
  const q = (st.labAdd.search || '').trim().toLowerCase();
  if (!q) return '<p class="muted small" style="margin:0">Type a few letters of the test’s name as it’s printed, or a word like kidney, thyroid or iron.</p>';
  const found = LABS.filter((t) => q.split(/\s+/).every((w) => `${t.test} ${t.plain} ${t.panel}`.toLowerCase().includes(w))).slice(0, 8);
  return `<div class="stack" style="gap:0.4rem">${found.map((t) => `<button class="evrow" data-act="labAddTest" data-t="${esc(t.test)}"><span class="what">${esc(t.test)}<div class="muted small" style="font-weight:400">${esc([t.plain, t.panel].filter(Boolean).join(' · '))} · you’ve had this</div></span><span class="${st.labAdd.added?.includes(t.test) ? 'ok' : 'muted'}">${st.labAdd.added?.includes(t.test) ? 'Added' : icon('plus', 22)}</span></button>`).join('')}
    ${found.some((t) => t.test.toLowerCase() === q) ? '' : `<button class="btn2" data-act="labAddTest" data-t="${esc(st.labAdd.search.trim())}">+ Add “${esc(st.labAdd.search.trim())}” as a new test</button>`}</div>`;
}
S.labAdd = () => {
  const x = st.labAdd;
  const docs = Object.entries(CONTACTS).filter(([, c]) => c.kind === 'Doctor').map(([n]) => n);
  const head = `<section class="card stack"><label class="stack"><span class="label">Date of the blood work</span><input class="input" type="date" value="${esc(x.date)}"></label>
      <div><span class="label">Ordered by</span><div class="chips" style="margin-top:0.3rem">${docs.map((n) => `<button class="chip" data-act="labWho" data-w="${esc(n)}" aria-pressed="${x.who === n}">${esc(n)}</button>`).join('')}</div></div></section>`;
  const source = (verb) => `<div class="stack"><button class="btn main" data-act="labSrc" data-s="pdf">${icon('list', 24)} Pick the PDF from the portal</button>
      <button class="btn2" data-act="labSrc" data-s="photo">${icon('camera', 22)} Take a photo of the paper</button>
      <button class="btn2" data-act="labSrc" data-s="photo">Pick a photo I already took</button>
      <p class="muted small" style="margin:0">${verb} It’s locked on this phone before it’s saved, like everything else.</p></div>
      <section class="note small" style="margin:0">From your doctor’s portal: open the message with the report, tap <strong>Download</strong>, then come back here and tap <strong>Pick the PDF from the portal</strong>.</section>`;
  let body;
  if (!x.how) {
    body = `${head}<p class="label" style="margin:0">How do you want to add them?</p>
      ${LAB_WAYS.map(([id, ic, t, sub]) => `<button class="icard" data-act="labHow" data-h="${id}">${icon(ic, 28)}<div class="body"><div class="title">${esc(t)}</div><div class="muted">${esc(sub)}</div></div><span class="chev">${icon('chevron')}</span></button>`).join('')}`;
  } else if (x.how === 'type') {
    const last = LAB_DATES.length - 1;
    x.open = x.open || {};
    const panel = (p) => { const tests = LABS.filter((t) => t.panel === p), open = !!x.open[p];
      return `<section class="card"><button class="foldrow" data-act="labTypeFold" data-p="${esc(p)}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(p)}</span><strong>${tests.length} tests</strong> <span class="muted small">· tap to type them</span></span><span class="chev">${icon('chevron')}</span></button>
      ${open ? tests.map((t) => `<div class="stack" style="padding:0.5rem 0;border-top:1px solid var(--line)"><div class="row" style="align-items:center;flex-wrap:nowrap"><span style="flex:1">${testName(t)}</span>
        <input class="input" style="flex:0 0 6.5rem" inputmode="decimal" aria-label="${esc(t.test)}" placeholder="${isNum(t.v[last]) ? fmtV(t.v[last]) : ''}"><span class="muted small" style="min-width:3.2rem">${esc(t.unit)}</span></div>
        <div class="muted small">Range ${esc(t.range)} ${hasRange(t) ? esc(t.unit) : ''}, from last time · <button class="link" style="min-height:0;padding:0" data-act="labRange">Change</button></div></div>`).join('') : ''}</section>`; };
    x.added = x.added || [];
    const addedRows = x.added.map((n) => { const t = LABS.find((y) => y.test === n); return t ? `<div class="stack" style="padding:0.5rem 0;border-top:1px solid var(--line)"><div class="row" style="align-items:center;flex-wrap:nowrap"><span style="flex:1">${testName(t)}</span><input class="input" style="flex:0 0 6.5rem" inputmode="decimal" aria-label="${esc(t.test)}"><span class="muted small" style="min-width:3.2rem">${esc(t.unit)}</span></div><div class="muted small">Range ${esc(t.range)} ${hasRange(t) ? esc(t.unit) : ''}, from last time</div></div>`
      : `<div class="stack" style="padding:0.5rem 0;border-top:1px solid var(--line)"><strong>${esc(n)}</strong><div class="row" style="flex-wrap:nowrap"><input class="input" inputmode="decimal" placeholder="Number" aria-label="Number"><input class="input" placeholder="Unit" aria-label="Unit"></div><input class="input" placeholder="Range as printed, like 10 - 21" aria-label="Range"></div>`; }).join('');
    body = `${head}<p class="label" style="margin:0">Type the numbers from the report</p>
      <section class="card stack"><label class="stack"><span class="label">Find a test</span><input id="labSearch" class="input" type="search" value="${esc(x.search || '')}" placeholder="Start typing, like A1c or kidney" autocomplete="off"></label><div id="labFound">${labFound()}</div></section>
      ${x.added.length ? `<section class="card"><p class="label">Adding</p>${addedRows}</section>` : ''}
      <p class="muted small" style="margin:0">Or open the parts your report has. Leave a test empty if it wasn’t done.</p>
      ${PANELS.map(panel).join('')}
      <button class="btn2" data-act="labNewTest">+ A test that’s not here</button>
      ${x.newTest ? `<section class="card stack" style="margin:0"><label class="stack"><span class="label">Test name, as printed</span><input class="input" placeholder="For example CA 27.29"></label>
        <div class="row" style="flex-wrap:nowrap"><label class="stack" style="flex:1"><span class="label">Number</span><input class="input" inputmode="decimal"></label><label class="stack" style="flex:1"><span class="label">Unit</span><input class="input" placeholder="U/mL"></label></div>
        <label class="stack"><span class="label">Reference range, as printed</span><input class="input" placeholder="For example 0.0 - 38.6, or >59, or Not Estab."></label>
        </section>` : ''}
      <p class="muted small" style="margin:0">Copy each range from the report. Lifehack never makes one up, and a test with no range is never marked High or Low.</p>
      <button class="btn2" data-act="labAttach">Also keep the PDF or a photo of the report</button>
      <button class="btn main" data-act="labSave">Save these results</button>`;
  } else if (x.how === 'read') {
    const last = LAB_DATES.length - 1;
    const row = (t) => { const v = t.v[last], unsure = t.test === 'Triglycerides', said = flag(t, v) ? flag(t, v)[0] : '';
      return `<div class="row" style="align-items:center;flex-wrap:nowrap;padding:0.4rem 0;border-top:1px solid var(--line)"><span style="flex:1">${testName(t)}<br><span class="muted small">Range ${esc(t.range)} ${hasRange(t) ? esc(t.unit) : ''}</span>${unsure ? '<br><span class="pill due">Check this one</span>' : ''}${said ? `<br><span class="pill due">Report says ${said}</span>` : ''}</span>
        <input class="input" style="flex:0 0 6.5rem" aria-label="${esc(t.test)}" value="${unsure ? '13' : esc(fmtV(v))}"></div>`; };
    body = !x.got ? `${head}${source('Lifehack reads the numbers right on this phone.')}`
      : `${head}<section class="card stack"><p class="label">Here's what Lifehack read</p><p class="muted small" style="margin:0">Collected ${esc(shortDate(x.date))}, as printed on the report. Check each number against it before you save. Tap a number to fix it.</p>
      ${PANELS.map((p) => `<p class="label" style="margin:0.5rem 0 0">${esc(p)}</p>${LABS.filter((t) => t.panel === p).map(row).join('')}`).join('')}
      <p class="muted small" style="margin:0">It found ${LABS.length} tests. Missing one? <button class="link" style="min-height:0;padding:0" data-act="labHow" data-h="type">Type it in</button></p></section>
      <label class="row check"><input type="checkbox" checked> <span>Keep the ${x.got === 'pdf' ? 'PDF' : 'photo'} with these results</span></label>
      <button class="btn main" data-act="labSave">Save these results</button>`;
  } else {
    body = !x.got ? `${head}<label class="stack card"><span class="label">What is it? (optional)</span><input class="input" placeholder="For example Blood work, Eye pressure test"></label>${source('You can have Lifehack read the numbers later.')}`
      : `${head}<section class="card stack">${icon('list', 34)}<strong>${x.got === 'pdf' ? 'PDF' : 'Photo'} ready to keep.</strong><p class="muted small" style="margin:0">It shows under Lab results → Reports kept. Tap it any time to view it, or to have Lifehack read the numbers.</p></section>
      <button class="btn main" data-act="labSave">Keep this report</button>`;
  }
  return shell('Add lab results', 'heart', `<main class="screen">${x.how ? `<button class="btn2" style="align-self:flex-start" data-act="labHow" data-h="">‹ Another way</button>` : ''}${body}</main>`, 'health');
};

// Viewing a kept report, right in Lifehack. A drawn stand-in for the photo or PDF.
S.labDoc = () => {
  const v = st.labDoc, kept = v.k != null ? LAB_KEPT[v.k] : null;
  const date = kept ? kept.date : LAB_DATES[v.i], who = kept ? kept.who : LAB_DOCS[v.i].who, kind = kept ? kept.kind : LAB_DOCS[v.i].kind;
  const c = CONTACTS[who];
  const rows = kept ? '<div class="kv"><span>Eye pressure, right</span><span>16 mmHg</span></div><div class="kv"><span>Eye pressure, left</span><span>17 mmHg</span></div>'
    : PANELS.map((p) => `<div style="font-weight:700;margin-top:0.5rem">${esc(p.toUpperCase())}</div>${LABS.filter((t) => t.panel === p).map((t) => { const f = flag(t, t.v[v.i]); return `<div class="kv"><span>${esc(t.test)}</span><span${f ? ' style="color:#b42318;font-weight:700"' : ''}>${fmtV(t.v[v.i])}${f ? ' ' + f[0] : ''} ${esc(t.unit)} <span class="small" style="color:#666">(${esc(t.range)})</span></span></div>`; }).join('')}`).join('');
  return shell('Lab report', 'heart', `<main class="screen">
    <p class="muted small" style="margin:0">${kind === 'PDF' ? 'PDF' : 'Photo'} kept ${esc(shortDate(date))}. Pinch to zoom.</p>
    <section class="card" style="background:#fff;color:#222;font-family:Georgia,serif;border:1px solid var(--line)">
      <div style="font-weight:700">${esc(c?.office || who)}</div><div class="small">${esc(c?.address || '')}</div>
      <div style="margin:0.6rem 0;border-top:2px solid #222;padding-top:0.4rem"><strong>${kept ? esc(kept.what) : 'Laboratory report'}</strong> · Collected ${esc(longDate(date))}<br><span class="small">Ordered by ${esc(who)}</span></div>${rows}</section>
    <div class="row">${kept ? '<button class="btn2" data-act="labReadKept" data-k="' + v.k + '">Read the numbers</button>' : ''}<button class="btn2" data-act="print" data-what="this report">Print</button><button class="btn2" data-act="soon" data-what="Sharing a report">Share</button></div>
    <button class="link" data-act="labDocDelete">Delete this report</button></main>`, 'health');
};

// Paid with (session 7, shared by a second tithe expense and a calendar item's expense): Card or
// bank (picked to start), or an envelope, which a line then comes out of. back: cash this same
// expense already took out of it (when changing one).
function paidWithP(envs, picked, amt, act, back = 0) {
  if (!envs.length) return '';
  const env = envs.find((e) => e.id === picked) || null, have = env ? envAmt(env) + back : 0;
  return `<section class="card stack"><p class="label" style="margin:0">Paid with</p><div class="chips" role="group" aria-label="Paid with"><button class="chip" data-act="${act}" data-e="" aria-pressed="${!env}">Card or bank</button>${envs.map((e) => `<button class="chip" data-act="${act}" data-e="${e.id}" aria-pressed="${env?.id === e.id}">${esc(e.name)}</button>`).join('')}</div>
    ${env ? `<p class="muted small" style="margin:0">It comes out of ${esc(env.name)}: ${usd2(have)} now.${amt > have + 0.004 ? ` That's ${usd2(amt - have)} more than is in it.` : ''}</p>` : ''}</section>`;
}
// An expense on a calendar item: what kind, how much, Paid with, and a receipt photo.
const EXP_KINDS = ['Copay', 'Prescription', 'Gas', 'Parking', 'Food', 'Lodging', 'Gift', 'Other'];
S.expAdd = () => {
  const x = st.expDraft, ev = st.events.find((e) => e.id === x.id), keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  const line = x.i != null ? st.cashMoves.find((m) => m.id === `exp-${ev.exp[x.i]?.id}`) : null, back = line && line.data.env === x.env ? Math.abs(line.data.amount) : 0;
  return shell(x.i != null ? 'Change expense' : 'Add an expense', 'money', `<main class="screen"><p class="muted" style="margin:0">${esc(ev.who)} · ${esc(ev.reason)} · ${esc(dayName(ev.date))}</p>
    <div class="chips">${EXP_KINDS.map((k) => `<button class="chip" data-act="expKind" data-k="${k}" aria-pressed="${x.kind === k}">${k}</button>`).join('')}</div>
    <section class="card stack"><div class="amount money">${usd2(Number(x.pad || 0))}</div>
      <div class="numpad">${keys.map((k) => `<button data-act="expPad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>`).join('')}</div></section>
    ${paidWithP([...st.cash].sort((a, b) => (b.tithe ? 1 : 0) - (a.tithe ? 1 : 0) || a.name.localeCompare(b.name)), x.env, Number(x.pad || 0), 'expEnv', back)}
    ${x.receipt ? '<p class="ok" style="margin:0">Receipt photo added.</p>' : `<button class="btn2 linkbtn" data-act="expReceipt">${icon('camera', 22)}<span>Add a receipt photo</span></button>`}
    <label class="stack"><span class="label">Note (optional)</span><input class="input" placeholder="For example Paid at the front desk"></label>
    <button class="btn main" data-act="expSave" ${Number(x.pad) > 0 ? '' : 'disabled'}>Save</button><button class="btn2" data-go="${x.back}">Cancel</button></main>`, x.back);
};
// Money → Spending by event: each item's expenses, and second tithe by holy day.
S.spending = () => {
  const groups = [
    ...st.events.filter((e) => e.exp.length).map((e) => ({ key: e.id, title: `${e.who} · ${e.reason}`, last: e.date, total: e.exp.reduce((s, x) => s + x.amt, 0), own: 0, items: e.exp.map((x) => ({ date: e.date, kind: x.cat, amt: x.amt, receipt: x.receipt })) })),
    { key: 'feast', title: 'Feast of Tabernacles 2026', last: '2026-10-03', total: 1840, own: 40, items: [{ date: '2026-09-26', kind: 'Lodging', amt: 1100, receipt: true }, { date: '2026-09-28', kind: 'Food', amt: 620 }, { date: '2026-10-01', kind: 'Gifts', amt: 120, own: 40 }] },
    ...st.cars.map((c) => { const items = st.carExp.filter((r) => r.data.carId === c.id).map((r) => ({ date: r.data.date, kind: r.data.title.split(' · ').slice(1).join(' · '), amt: r.data.amount, receipt: !!r.data.file })).sort((a, b) => b.date.localeCompare(a.date)); return items.length ? { key: 'car:' + c.id, title: c.data.name, last: items[0].date, total: items.reduce((t, i) => t + i.amt, 0), own: 0, items } : null; }).filter(Boolean),
    ...(st.buyExp.length ? [(() => { const items = st.buyExp.map((r) => ({ date: r.data.date, kind: r.data.title, amt: r.data.amount, receipt: !!r.data.file })).sort((a, b) => b.date.localeCompare(a.date)); return { key: 'buy', title: 'Big purchases', last: items[0].date, total: items.reduce((t, i) => t + i.amt, 0), own: 0, items }; })()] : []),
    { key: 'trip', title: 'Trip to see Cousin Beth', last: '2026-08-14', total: 86, own: 0, items: [{ date: '2026-08-14', kind: 'Gas', amt: 46 }, { date: '2026-08-14', kind: 'Food', amt: 40 }] },
  ].sort((a, b) => b.last.localeCompare(a.last));
  return shell('Spending by event', 'money', `<main class="screen">${groups.map((g) => { const open = st.spendOpen === g.key;
    return `<section class="card"><button class="foldrow" data-act="spendFold" data-k="${g.key}" aria-expanded="${open}"><span><span class="label" style="display:block;margin:0">${esc(dayName(g.last))}</span><strong>${esc(g.title)}</strong> · <span class="money">${usd2(g.total)}</span>${g.own ? `<div class="small" style="color:var(--amber)">${usd2(g.own)} from my own money</div>` : ''}</span><span class="chev">${icon('chevron')}</span></button>
      ${open ? g.items.map((i) => `<div class="kv"><span>${esc(dayName(i.date))}<br><span class="muted small">${esc(i.kind)}</span>${i.own ? `<br><span class="small" style="color:var(--amber)">${usd2(i.own)} from my own money</span>` : ''}${i.receipt ? `<br><button class="link" data-act="receiptView" data-what="${esc(g.title)}">Receipt</button>` : ''}</span><span class="money">${usd2(i.amt)}</span></div>`).join('') : ''}</section>`; }).join('')}
    <p class="muted small">Your own record of what things cost, not financial advice.</p></main>`, 'money');
};
// A receipt photo, shown right in Lifehack. A drawn stand-in for the photo.
S.receipt = () => shell('Photo', 'list', `<main class="screen"><p class="muted small" style="margin:0">Receipt · ${esc(st.receiptOf || '')}. Pinch to zoom.</p>
  <section class="card" style="background:#fff;color:#222;font-family:monospace;border:1px solid var(--line);max-width:18rem;margin:0 auto">
    <div style="text-align:center;font-weight:700">RECEIPT</div><div class="kv"><span>Office visit copay</span><span>$25.00</span></div><div class="kv"><span>Paid, card ···1234</span><span>$25.00</span></div><div style="text-align:center">Thank you</div></section>
  <button class="btn2" data-act="print" data-what="this receipt">Print</button></main>`, 'money');
// A past surgery or procedure, typed once. When: the year, and the month if she knows it.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const procWhen = (w) => (!w ? '' : w.length === 7 ? `${w.slice(5)}/${w.slice(0, 4)}` : w);
S.procEdit = () => shell('Add a past surgery', 'heart', `<main class="screen">
  <label class="stack"><span class="label">What was it?</span><input class="input" id="prWhat" placeholder="For example Gallbladder removal"></label>
  <label class="stack"><span class="label">Who did it (optional)</span><input class="input" id="prWho" placeholder="For example Dr. Lee"></label>
  <label class="stack"><span class="label">Where it happened (optional)</span><input class="input" id="prWhere" placeholder="The clinic, hospital or care facility"></label>
  <div class="stack"><span class="label">When (optional)</span><div class="row" style="flex-wrap:nowrap"><select class="input" id="prMonth" style="flex:1" aria-label="Month"><option value="">Month</option>${MONTHS.map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}">${m}</option>`).join('')}</select><input class="input" id="prYear" style="flex:0 0 6.5rem" inputmode="numeric" maxlength="4" placeholder="Year" aria-label="Year"></div></div>
  <label class="stack"><span class="label">Notes (optional)</span><textarea class="input" rows="3"></textarea></label>
  <button class="btn main" data-act="procSave">Save</button><button class="btn2" data-go="health">Cancel</button></main>`, 'health');

// Add a medicine, or Change one: the app's own form (Jen, Dec 1), with Generic for.
S.medEdit = () => {
  const m = st.medI != null ? st.meds[st.medI] : null;
  const chip = (v, on) => `<button class="chip" data-act="noop" aria-pressed="${on}">${esc(v)}</button>`;
  const f = (label, v = '', ph = '') => `<label class="stack"><span class="label">${label}</span><input class="input" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  const docs = Object.entries(CONTACTS).filter(([, c]) => c.kind === 'Doctor').map(([n]) => n), pharm = Object.entries(CONTACTS).filter(([n]) => n === 'Pharmacy').map(([n]) => n);
  const pick = (label, list, cur) => `<label class="stack"><span class="label">${label}</span><select class="input"><option value="">None</option>${list.map((n) => `<option ${n === cur ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  return shell(m ? 'Change medicine' : 'Add a medicine', 'heart', `<main class="screen">
    ${f('Name and strength', m?.name, 'For example Allergy tablet 10 mg')}
    ${f('Generic for (optional)', m?.generic, 'For example Claritin')}
    <section class="card stack"><p class="label">How you take it</p><div class="chips">${['1 a day', '2 a day', '1 in the morning', '1 at bedtime', '1 with each meal', 'As needed'].map((h) => chip(h, (m?.how || '1 a day') === h)).join('')}</div>
      ${f('Or in your own words', '', 'For example 1 every other day')}</section>
    <section class="card stack"><p class="label">How many a day</p><div class="chips">${['½', '1', '2', '3', '4'].map((n) => chip(n, String(m?.perDay || 1) === n)).join('')}</div></section>
    <section class="card stack"><p class="label">How many come in a fill</p><div class="chips">${['30', '60', '90'].map((n) => chip(n, String(m?.qty || 30) === n)).join('')}</div>
      ${f('Or type it', m?.qty)}</section>
    <section class="card stack"><p class="label">Last filled</p><input type="date" class="input" value="${esc(m?.last || TODAY)}" max="${TODAY}" aria-label="Last filled">
      <p class="small muted" style="margin:0">With ${esc(m?.qty || 30)} in it. After this, tap <strong>Filled today</strong> each time you pick it up.</p></section>
    <section class="card stack"><p class="label">Remind me before it runs out</p><div class="chips">${[3, 5, 7, 10, 14].map((n) => chip(`${n} days`, n === 7)).join('')}${chip('No reminder', false)}</div></section>
    ${f('What it’s for (optional)', m?.for, 'For example Allergies')}
    ${pick('Prescribed by', docs, m?.from)}
    ${pick('Pharmacy', pharm, m?.pharmacy)}
    <label class="stack"><span class="label">Notes</span><textarea class="input" rows="2"></textarea></label>
    <label class="row check"><input type="checkbox"> <span>Only as needed (no run-out date)</span></label>
    ${m ? '<label class="row check"><input type="checkbox"> <span>I stopped taking this</span></label>' : ''}
    <button class="btn main" data-act="medSaveP">Save</button>
    ${m ? '<button class="btn2" data-act="medSaveP" data-del="1">Delete</button>' : ''}
    <button class="btn2" data-go="health">Cancel</button></main>`, 'health');
};
// Your numbers from your doctor: the app's own form (Jen, Dec 1).
S.healthSetup = () => {
  const num = (label, v) => `<label class="stack" style="flex:1"><span class="label">${label}</span><input class="input" value="${esc(v)}" inputmode="numeric" maxlength="3" autocomplete="off"></label>`;
  return shell('Your numbers', 'drop', `<main class="screen">
    <p>Type the numbers your doctor gave you. Lifehack uses them to mark readings, and never picks them for you.</p>
    <section class="card stack"><p class="label">Your range</p><p class="small muted" style="margin:0">Readings inside it count as "in your range."</p>
      <div class="row" style="flex-wrap:nowrap">${num('From', SUGAR_LO)}${num('To', SUGAR_HI)}</div></section>
    <section class="card stack"><p class="label">Alert numbers</p><p class="small muted" style="margin:0">A reading past these shows a note to follow your doctor's plan.</p>
      <div class="row" style="flex-wrap:nowrap">${num('Under', 70)}${num('Over', 250)}</div></section>
    <label class="stack card"><span class="label">Allergies, for your printed medicine list</span><input class="input" value="Penicillin" placeholder="For example Penicillin" autocomplete="off"></label>
    <button class="btn main" data-act="medSaveP">Save</button>
    <button class="btn2" data-go="health">Cancel</button></main>`, 'health');
};
// Edit details on a calendar item: the app's whole item on one page (Jen, Dec 1).
S.evEdit = () => {
  const e = st.events.find((x) => x.id === st.editId), o = !e && st.own.find((x) => String(st.editId).startsWith(x.id));
  const title = e ? (e.home ? `${e.reason} ${e.who}` : `${e.who} · ${e.reason}`) : o?.title || '';
  const date = e?.date || o?.rule.anchor || TODAY, time = e?.time || o?.time || '', series = !!o;
  const kind = e ? (e.home ? 'Reminder' : CONTACTS[e.who]?.kind === 'Family' ? 'Event' : 'Appointment') : 'Reminder';
  const days = [[TODAY, 'Today'], [addDays(TODAY, 1), 'Tomorrow']].map(([x, l]) => `<button class="chip" data-act="noop" aria-pressed="${date === x}">${l}</button>`).join('');
  const reps = ["Doesn't repeat", 'Every week', 'Every 2 weeks', 'Every month', 'Every 3 months', 'Every 6 months', 'Every year'].map((r) => `<button class="chip" data-act="noop" aria-pressed="${(series ? describe(o.rule) : "Doesn't repeat") === r}">${r}</button>`).join('');
  const who = Object.entries(CONTACTS).sort((a, b) => b[1].uses - a[1].uses).slice(0, 6).map(([n]) => `<button class="chip" data-act="noop" aria-pressed="${e?.who === n}">${esc(n)}</button>`).join('');
  return shell('Change', 'plus', `<main class="screen">
    <label class="stack"><span class="label">What is it?</span><input class="input" value="${esc(title)}" autocomplete="off"></label>
    <section class="card stack"><p class="label">${series ? 'First day' : 'Which day?'}</p><div class="row">${days}</div>
      <input type="date" class="input" value="${esc(date)}" aria-label="Pick another day"><div><strong>${esc(longDate(date))}</strong></div></section>
    <section class="card stack"><p class="label">Who with?${kind === 'Appointment' ? '' : ' (if anyone)'}</p><div class="chips">${who}${e ? '<button class="chip" data-act="noop">No one</button>' : ''}</div>
      <button class="btn2" data-act="newContact" data-from="add">${icon('plus', 22)} Someone new</button></section>
    ${kind === 'Event' ? `<section class="card stack"><p class="label">Where?</p><div class="chips">${WHERE.map(([v, l]) => `<button class="chip" data-act="noop" aria-pressed="${e.where === v}">${l}</button>`).join('')}</div></section>` : ''}
    <section class="card stack"><p class="label">What time?</p><div class="row" style="flex-wrap:nowrap;align-items:center"><input type="time" step="300" class="input" value="${esc(time)}" aria-label="What time"><button class="chip" style="flex:0 0 auto" data-act="noop" aria-pressed="${!time}">All day</button></div></section>
    <section class="card stack"><p class="label">Does it repeat?</p><div class="grid2">${reps}</div></section>
    <label class="stack"><span class="label">Remind me</span><select class="input">${['No reminder', 'At the time', '30 minutes before', '1 hour before', '2 hours before', time ? 'The day before, same time' : 'The day before, at 6 pm'].map((r, i) => `<option ${(kind === 'Appointment' ? i === 5 : i === 0) ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <label class="stack"><span class="label">Notes</span><textarea class="input" rows="3"></textarea></label>
    ${series ? '<p class="small muted">Changes here apply to every time it repeats.</p>' : ''}
    <button class="btn main" data-act="medSaveP" data-to="calendar">Save</button>
    <button class="btn2" data-go="calendar">Cancel</button>
    ${series ? '<div class="row"><button class="btn2" data-act="noop">Delete just this one</button><button class="btn2" data-act="noop">Delete every one</button></div>' : '<button class="btn2" data-act="noop">Delete</button>'}</main>`, 'calendar');
};
S.reading = () => {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'];
  const tags = ['Fasting', 'Before meal', 'After meal', 'Bedtime'];
  st.tag = st.tag || 'Fasting';
  return shell('Add a reading', 'heart', `<main class="screen">
    <div class="amount">${esc(st.pad || '–')} <span class="muted" style="font-size:var(--text)">mg/dL</span></div>
    <div class="numpad">${keys.map((k) => k ? `<button data-act="pad" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<span></span>').join('')}</div>
    <div class="chips">${tags.map((t) => `<button class="chip" data-act="tag" data-t="${t}" aria-pressed="${st.tag === t}">${t}</button>`).join('')}</div>
    <div class="row"><label class="stack"><span class="label">Day</span><input class="input" type="date" id="readDate" value="${esc(st.readDate || TODAY)}" max="${TODAY}"></label>
      <label class="stack"><span class="label">Time</span><input class="input" type="time" id="readTime" value="${esc(st.readTime || '08:00')}"></label></div>
    <span class="muted small" style="margin-top:-0.4rem">Now unless you change it, for a reading you took earlier.</span>
    <button class="btn main" data-act="saveReading" ${st.pad ? '' : 'disabled'}>Save</button></main>`, 'health');
};

// Everything as tiles, the most used first. Settings is last.
S.more = () => shell('More', 'grid', `<main class="screen">
  <div class="tiles">
    ${[['work', 'briefcase', 'Work', 't-teal'], ['money', 'money', 'Money', 't-green'], ['food', 'cart', 'Food', 't-yellow'], ['people', 'phone', 'People', 't-teal'],
      ['tithes', 'tithe', 'Tithes', 't-green'], ['bible', 'book', 'Bible study', 't-purple'], ['desserts', 'cake', 'Desserts for next door', 't-purple'], ['own', 'home', 'Things I Own', 't-green']]
    .map(([to, ic, t, tint]) => `<button class="tile ${tint}" data-go="${to}">${icon(ic, 34)}${t}</button>`).join('')}
    <button class="tile t-purple" data-go="holy">${icon('sunset', 34)}Holy Days<span class="small" style="font-weight:400">${esc(holyTileText(feastIo))}</span></button>
  </div>
  <button class="tile settingstile" data-go="settings">${icon('gear', 30)}Settings</button>
</main>`);

// Things I Own (Jen, Dec 4): My Collection, Car and Big purchases under one tile on More, with an
// overview above them: how many things, the car paid off or not, and what big purchases cost.
S.own = () => shell('Things I Own', 'home', `<main class="screen">
  ${ownOverviewHtml({ things: st.cItems.filter((i) => !i.data.wish).length, cars: liveCars(st.cars), spent: totalSpent(st.purchases) })}
  <div class="tiles">
    <button class="tile t-green" data-go="coll">${icon('box', 34)}My Collection</button>
    <button class="tile t-teal" data-go="car">${icon('car', 34)}Car<span class="small" style="font-weight:400">${esc(carTileText(carCx(carIo)))}</span></button>
    <button class="tile t-yellow" data-go="buy">${icon('washer', 34)}Big purchases<span class="small" style="font-weight:400">${esc(buyTile(buyIo))}</span></button>
  </div>
</main>`, 'more');

// Birthdays and milestones (M2, Jen, Dec 3): birthdays, days to remember and anniversaries, soonest first.
S.birthdays = () => shell('Birthdays and milestones', 'gift', msListB(mxP(), st.msFilter, msHintB(st.remindersOn), st.msSearch), 'people');
// An anniversary's page: when, which one, who, and gifts for them.
S.anniv = () => {
  const a = st.anniversaries[st.annivI]; if (!a) return S.birthdays();
  // Who's in her contacts gets a button to their contact; gifts are the first one's (a couple shares them).
  const mx = mxP(), people = (a.people || []).filter((id) => id !== 'me').map((id) => personContact(personP(id), cRecsP()) || cRecsP().find((c) => c.id === id)).filter(Boolean);
  const btns = people.map((k) => `<button class="btn2" data-act="openContact" data-who="${esc(k.data.name)}">${icon('phone', 20)} ${esc(k.data.name)} in your contacts</button>`).join('');
  // Gifts are for the first one, in her contacts or not (People P2).
  const pids = (a.people || []).filter((id) => id !== 'me').map((id) => (personP(id) ? id : personOfContact(st.people, id)?.id)).filter(Boolean);
  return shell(annivWhoB(mx, a), 'gift', `<main class="screen">
    ${annivTopB(mx, a, btns)}
    ${pids.length && !annivPassed(a, bdRecs(), TODAY) ? cGiftsHtml(pids[0], 'anniv') : ''}
    <button class="btn2" data-act="annivChange">Change this anniversary</button>
    <button class="btn2" data-go="birthdays">Back</button></main>`, 'birthdays');
};
const annivPeopleP = () => personChoices(st.people, cRecsP());
const newAnnivP = (back) => ({ id: null, what: '', own: false, people: [], newOpen: false, newName: '', date: '', remind: { ...ANNIV_REMIND }, msg: '', back });
const aKeep = () => { if (st.anniv) for (const el of document.querySelectorAll('[data-nf]')) st.anniv[el.dataset.nf] = el.value; };
S.annivEdit = () => shell(st.anniv?.id != null ? 'Change anniversary' : 'Add an anniversary', 'gift', annivFormB(st.anniv, mxP(), annivPeopleP()), st.anniv?.back || 'birthdays');
// A birthday's own page (session 5): when it is, who it is, and the gifts she keeps for them.
S.bday = () => {
  const b = bdayRecsP()[st.bdayI]?.data; if (!b) return S.birthdays();
  return shell(bdayTitleB(b), 'gift', `<main class="screen">
    ${bdayTopB(b, TODAY, bdayPersonB(personP(b.personId) ? b.personId : '', b.name))}
    ${rememberCardB(b, TODAY)}
    ${b.died ? '' : cGiftsHtml(b.personId)}
    <button class="btn2" data-act="bdayChange">${esc(bdayChangeB(b))}</button>
    <button class="btn2" data-go="birthdays">Back</button></main>`, 'birthdays');
};
// "Who is this?" (Jen, Dec 4): everyone in People, the same name first; no one picked adds them to People.
const newBdayP = (back) => ({ i: null, first: '', middle: '', last: '', date: '', pick: null, ownPid: null, remind: { week: true, day: true, morning: true }, died: '', diedOpen: false, rememberRemind: { ...REMEMBER_REMIND }, back });
// What she typed on the birthday form (the date box isn't caught as she types).
const bKeep = () => { if (st.bday) for (const el of document.querySelectorAll('[data-yf]')) st.bday[el.dataset.yf] = el.value; };
// Everyone in People who doesn't have a birthday yet (screens/bdayview.js draws it).
function bdayWhoP() {
  const d = st.bday, taken = st.birthdays.filter((b, i) => i !== d.i).map((b) => b.personId || b.contactId).filter(Boolean);
  return bdayWhoB(d, personChoices(st.people, cRecsP(), taken).filter((x) => personP(x.id)));
}
const bdayNamesP = (p) => ({ first: p.first ?? p.name ?? '', middle: p.middle || '', last: p.last || '' });
S.bdayEdit = () => {
  const d = st.bday;
  return shell(bdayFormTitleB(d, d.i == null), 'gift', `<main class="screen">
    ${bdayNameB(d)}
    <section class="card stack"><p class="label" style="margin:0">Who is this?</p><div id="bdayWho" class="stack">${bdayWhoP()}</div></section>
    <label class="stack"><span class="label">Birthday, with the year they were born</span><input class="input" type="date" data-yf="date" value="${esc(d.date)}" max="${TODAY}">
      <span class="muted small">Lifehack works out how old they turn each year.</span></label>
    ${bdayPreviewB(d, TODAY)}
    ${bdayDiedB(d, TODAY)}
    <section class="card stack"><p class="label">Remind me</p><div class="stack">${LEADS.map((l) => `<button class="chip" data-act="bLead" data-k="${l.id}" aria-pressed="${!!d.remind[l.id]}">${esc(l.label)}</button>`).join('')}</div></section>
    ${st.cMsg ? `<p class="bad">${esc(st.cMsg)}</p>` : ''}
    <button class="btn main" data-act="bSave">${esc(bdaySaveB(d))}</button>
    ${d.i != null ? '' : saveMoreB('bSaveMore')}
    ${d.i != null ? `<button class="btn2" data-act="bDelete">${esc(bdayDeleteB(d))}</button>` : ''}
    <button class="btn2" data-go="${esc(d.back || 'birthdays')}">Cancel</button></main>`, d.back || 'birthdays');
};

S.desserts = () => {
  const lastMade = (d) => st.deliveries.filter((x) => x.d === d).map((x) => x.date).sort().pop();
  const list = DESSERTS.map((d) => ({ d, last: lastMade(d) })).sort((a, b) => (a.last || '').localeCompare(b.last || ''));
  // Who she usually makes desserts for (Jen, Dec 1): a dropdown of people she's made them for, then
  // her People contacts A to Z, and Someone else… to type a name. The top button follows it.
  const who = st.dFor || 'Joan next door';
  const people = [...new Set([who, ...st.deliveries.map((x) => x.to), ...Object.keys(CONTACTS).filter((n) => CONTACTS[n].kind === 'Family').sort((a, b) => a.localeCompare(b))])];
  return shell('Desserts', 'cake', `<main class="screen">
    <label class="stack"><span class="label">For</span><select class="input" id="dFor" aria-label="For">${people.map((n) => `<option value="${esc(n)}"${!st.dForTyping && n === who ? ' selected' : ''}>${esc(n)}</option>`).join('')}<option value="+"${st.dForTyping ? ' selected' : ''}>Someone else…</option></select></label>
    ${st.dForTyping ? `<div class="row" style="flex-wrap:nowrap"><input id="dForNew" class="input" placeholder="For example Joan next door" aria-label="Their name" autocomplete="off"><button class="btn" style="flex:0 0 auto" data-act="dessertForUse">Use</button></div>` : ''}
    <button class="btn main" data-act="madeToday">Made one today for ${esc(who)}</button>
    <section class="card"><p class="label">Haven’t made in a while</p>${list.map((x) => `<div class="kv"><span>${esc(x.d)}</span><span class="${!x.last || daysBetween(x.last, TODAY) > 60 ? 'bad' : 'muted'}">${x.last ? esc(shortDate(x.last)) : 'Never made'}</span></div>`).join('')}</section>
    <section class="card"><p class="label">Delivered</p>${st.deliveries.map((x, i) => `<div class="kv"><span>${esc(x.d)}<br><span class="muted">${esc(x.to)}</span></span><span style="text-align:right"><span class="muted">${esc(shortDate(x.date))}</span><br><button class="link" data-act="dessertDeliveryDelete" data-i="${i}">Delete</button></span></div>`).join('') || '<p class="muted" style="margin:0">None yet.</p>'}</section>
    <section class="card stack"><p class="label">Desserts I make</p><p class="muted small" style="margin:0">These are the choices when you log a delivery.</p>
      ${DESSERTS.map((x, i) => `<div class="kv"><span>${esc(x)}${st.dessertRecipes[x] ? `<br><button class="link" style="min-height:0;padding:0" data-act="recipe" data-id="${st.dessertRecipes[x]}">See the recipe</button>` : `<br><button class="link" style="min-height:0;padding:0" data-act="dLink" data-n="${esc(x)}">Link a recipe</button>`}</span><button class="link" data-act="dRemove" data-i="${i}">Remove</button></div>`).join('')}
      <div class="row" style="flex-wrap:nowrap"><input id="dNew" class="input" placeholder="New dessert" aria-label="New dessert" autocomplete="off"><button class="btn" style="flex:0" data-act="dAdd">Add</button></div></section>
  </main>`, 'more');
};

// ---------- My Collection (session 4, docs/COLLECTION-PLAN.md) ----------
// Everything she owns, by name, with photos, so in the store she can type a name and see whether
// she already has it. Buckets are saved searches of tags; Kit is a kind of bucket (Book Nooks is
// the first, Jen, Nov 30). The math (search, "already in your collection", buckets, tags) is the
// app's own core/collection.js.
const samplePic = (label, hue) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="hsl(${hue},45%,78%)"/><rect x="34" y="40" width="92" height="80" rx="8" fill="hsl(${hue},40%,58%)"/><text x="80" y="92" font-family="sans-serif" font-size="30" font-weight="700" text-anchor="middle" fill="#fff">${label}</text></svg>`);
Object.assign(st, {
  cTags: [...STARTING_TAGS.map((t) => ({ id: t.id, data: { ...t.data } })), { id: 'ctag-beth', data: { name: 'Cousin Beth', kind: 'person', contactId: 'c:Cousin Beth' } },
    // Toys (Jen, Dec 4): her grandkids' name tags, and her occasions as tags.
    { id: 'ctag-emma', data: { name: 'Emma', kind: 'person', contactId: 'c:Emma' } }, { id: 'ctag-noah', data: { name: 'Noah', kind: 'person', contactId: 'c:Noah' } },
    { id: 'ctag-xmas26', data: { name: 'Christmas 2026', kind: 'plain' } }, { id: 'ctag-bday', data: { name: 'Birthday', kind: 'plain' } }],
  cBuckets: [...STARTING_BUCKETS.map((b) => ({ id: b.id, data: { ...b.data, tags: [...b.data.tags] } })),
    { id: 'cb-dinos', data: { name: 'Dinosaurs', kind: 'plain', tags: ['ctag-dinosaur'], notDoneOnly: false, color: 't-green', order: 1 } },
    { id: 'cb-beth', data: { name: 'Gifts for Cousin Beth', kind: 'plain', tags: ['ctag-beth'], notDoneOnly: false, color: 't-teal', order: 2 } },
    // Books, Movies, Games and Toys (Jen, Dec 2 and 4): added once to every collection, as the app.
    ...TYPE_BUCKETS.map((b, n) => ({ id: b.id, data: { ...b.data, tags: [...b.data.tags], order: 3 + n } }))],
  cItems: [
    { id: 'ci1', data: { ...emptyItem('2026-03-12'), name: 'Sunny Town Book Nook', tags: ['ctag-book-nook'], from: 'Hobby Lobby', barcode: '0036000291452', done: '2026-05-02', price: 39.99, preview: samplePic('ST', 40), photos: { finished: { id: 's1', kind: 'photo' }, box: { id: 's2', kind: 'photo' } } } },
    { id: 'ci2', data: { ...emptyItem('2026-10-18'), name: 'Magic Bookstore', tags: ['ctag-book-nook'], from: 'Amazon', preview: samplePic('MB', 270), photos: { finished: null, box: { id: 's3', kind: 'photo' } } } },
    { id: 'ci3', data: { ...emptyItem('2026-11-02'), name: 'Cat Café Corner', tags: ['ctag-book-nook'], from: 'Hobby Lobby', preview: samplePic('CC', 15), photos: { finished: null, box: { id: 's4', kind: 'photo' } } } },
    { id: 'ci4', data: { ...emptyItem('2026-11-20'), name: 'Raptor Roar', tags: ['ctag-dinosaur', 'ctag-electronic', 'ctag-gift', 'ctag-beth'], from: 'Target', note: 'Makes a loud roar', forWho: 'ctag-beth', preview: samplePic('RR', 120), photos: { finished: null, box: { id: 's5', kind: 'photo' } } } },
    { id: 'ci6', data: { ...emptyItem('2026-06-14'), type: 'toy', toyKind: 'Arts & crafts', name: 'Dino Dig Kit', tags: ['ctag-dinosaur', 'ctag-toy', 'ctag-beth'], from: 'Walmart', given: { to: 'ctag-beth', on: '2026-07-04' }, preview: samplePic('DD', 90), photos: { finished: null, box: { id: 's7', kind: 'photo' } } } },
    // Toys for the grandkids (Jen, Dec 4): For who, What kind, occasions as tags.
    { id: 'ct1', data: { ...emptyItem('2026-11-28'), type: 'toy', toyKind: 'Building set', name: 'LEGO Classic Brick Box', publisher: 'LEGO', ages: '4+', tags: ['ctag-toy', 'ctag-emma', 'ctag-xmas26'], forWho: 'ctag-emma', from: 'Target', price: 34.99 } },
    { id: 'ct2', data: { ...emptyItem('2026-11-15'), type: 'toy', toyKind: 'Vehicle', name: 'Rescue Fire Truck', publisher: 'Melissa & Doug', ages: '3+', batteries: 'AA ×3', tags: ['ctag-toy', 'ctag-noah', 'ctag-xmas26'], forWho: 'ctag-noah', from: 'Walmart', price: 29.99 } },
    { id: 'ct3', data: { ...emptyItem('2026-08-30'), type: 'toy', toyKind: 'Plush', name: 'Rainbow Unicorn', ages: '3+', tags: ['ctag-toy', 'ctag-emma', 'ctag-bday'], forWho: 'ctag-emma', from: 'Hobby Lobby', price: 14.99, given: { to: 'ctag-emma', on: '2026-09-12' } } },
    { id: 'ci7', data: { ...emptyItem(''), wish: true, name: 'Enchanted Library Book Nook', tags: ['ctag-book-nook'], from: 'Hobby Lobby or Amazon', note: 'The one with the green lamp' } },
    { id: 'ci8', data: { ...emptyItem(''), wish: true, name: 'Minecraft Creeper plushy', tags: ['ctag-minecraft', 'ctag-plushy', 'ctag-beth'], forWho: 'ctag-beth' } },
    { id: 'ci5', data: { ...emptyItem('2026-08-30'), type: 'book', name: 'Wonder', author: 'R. J. Palacio', isbn: '9780375869020', year: 2012, pages: 320, category: 'Family', publisher: 'Knopf', tags: ['ctag-book'], from: 'Books-A-Million', preview: samplePic('W', 200), photos: { finished: null, box: { id: 's6', kind: 'photo' } } } },
    { id: 'ci9', data: { ...emptyItem('2025-12-20'), type: 'movie', name: 'The Princess Bride', format: 'DVD', year: 1987, rating: 'PG', minutes: 98, category: 'Comedy', barcode: '0794043478027', animated: false, lent: { to: 'ctag-beth', on: '2026-11-15' } } },
    // Some of her movies (Jen, Dec 2): A to Z with Jump to, copies on one row, Animated or Live action.
    ...[['Aladdin', 1992, 'Blu-ray', true, 'Diamond Edition'], ['Aladdin', 1992, 'DVD', true, 'Special Edition'], ['Bambi', 1942, 'Blu-ray', true], ['Cars', 2006, 'DVD', true, 'Full Screen'], ['Cars', 2006, 'Blu-ray', true],
      ['Epic', 2013, 'DVD', true], ['Frozen', 2013, 'DVD', true], ['The Lion King', 1994, 'DVD', true, 'Special Edition'], ['Mary Poppins', 1964, 'Blu-ray', false, '50th Anniversary Edition'], ['Moana', 2016, 'Blu-ray', true],
      ['The Sound of Music', 1965, 'DVD', false, '40th Anniversary Edition'], ['Toy Story', 1995, 'Blu-ray', true], ['Up', 2009, 'DVD', true], ['Zootopia', 2016, 'Blu-ray', true]]
      .map(([name, year, format, animated, note], n) => ({ id: 'cm' + n, data: { ...emptyItem('2024-06-01'), type: 'movie', name, year, format, animated, note: note || '', category: animated ? 'Animated' : 'Musical' } })),
    { id: 'ci11', data: { ...emptyItem('2024-06-01'), type: 'game', name: 'Carnival Games', gameKind: 'Video game', format: 'Wii', players: '1-4', year: 2007, publisher: '2K Play' } },
    { id: 'ci12', data: { ...emptyItem('2024-06-01'), type: 'game', name: 'Crash Team Rumble', gameKind: 'Video game', format: 'PlayStation 5', year: 2023, publisher: 'Activision' } },
    { id: 'ci13', data: { ...emptyItem('2024-06-01'), type: 'game', name: 'Monster Hunter: World', gameKind: 'Video game', format: 'PlayStation 4', year: 2018, publisher: 'Capcom' } },
    { id: 'ci10', data: { ...emptyItem('2026-02-14'), type: 'game', name: 'Ticket to Ride', gameKind: 'Board', players: '2 to 5', ages: '8+', minutes: 60, publisher: 'Days of Wonder', from: 'Target' } },
  ],
  cSearch: '', cbSearch: '', cNotDone: false,
});
// Who a name tag can be for (People P2, Jen, Dec 4): everyone in People, then her contacts.
const cContacts = () => [...linkPeople(st.people || []).map((p) => ({ id: p.id, data: { ...p.data, kind: 'person' } })), ...Object.entries(CONTACTS).map(([name, c]) => ({ id: 'c:' + name, data: { name, kind: c.kind === 'Family' ? 'person' : 'other' } }))];
// New tag's suggestions: People, then her doctors and businesses (a Person contact is in People).
const cTagChoices = () => cContacts().filter((x) => !x.id.startsWith('c:') || x.data.kind !== 'person');
const cIsPersonId = (id) => !!personP(id);
const cTag = (id) => st.cTags.find((t) => t.id === tagRoot(st.cTags, id));
const cTagName = (id) => tagName(cTag(id), cContacts());
const cBucket = () => st.cBuckets.find((b) => b.id === st.cBucketId);
const cDay = (iso) => mdy(iso);
// "Bought 03/12/2026 · Completed 05/02/2026 · Hobby Lobby", or "On your Wish list · Hobby Lobby".
// Completed shows only on a kit she marked done with a day (the day is optional, Jen, Nov 30).
const cWhenLine = (d, kit) => [d.wish ? 'On your Wish list' : `Bought ${cDay(d.bought)}`, kit && /^\d{4}-/.test(d.done || '') ? `Completed ${cDay(d.done)}` : '', d.from].filter(Boolean).join(' · ');
// "Given to Cousin Beth 7/04" (the year only when it isn't this year).
const cGivenText = (g) => { const [y, m, dd] = String(g.on || '').split('-'); return `Given${g.to ? ` to ${cTagName(g.to)}` : ''}${y ? ` ${m}/${dd}${y === TODAY.slice(0, 4) ? '' : '/' + y}` : ''}`; };
// One row: its picture, name, tags, Bought · Purchased from, Done or Not done yet for kits, See photos.
// copies: every copy she has of it (Jen, Dec 2), shown as "2 copies" and what they are.
function cRow(r, back, copies = [r]) {
  const d = r.data, kit = isKit(r, st.cBuckets, st.cTags), has = d.photos?.finished || d.photos?.box;
  const tags = cvCopiesTag(copies) + itemTagIds(r, st.cTags).map((id) => `<span class="ctag">${esc(cTagName(id))}</span>`).join('') + (d.given ? `<span class="ctag given">${esc(cGivenText(d.given))}</span>` : '') + cvLentTag(d, cTagName, TODAY.slice(0, 4));
  return `<div class="citem"><button class="open" data-act="cOpen" data-id="${r.id}" data-back="${back}">${d.preview ? `<img class="cpic" src="${esc(d.preview)}" alt="">` : `<span class="cpic">${icon(cvIconName(d), 28)}</span>`}
    <span class="what"><span class="name">${esc(d.name)}</span>${tags ? `<span class="ctags">${tags}${kit ? `<span class="ctag ${d.done ? '' : 'todo'}">${d.done ? 'Done' : 'Not done yet'}</span>` : ''}</span>` : ''}
      ${cvRowLine(d, copies)}${cvCopiesLine(copies)}<span class="muted small">${esc(cWhenLine(d, kit))}</span></span></button>
    ${d.wish ? `<button class="btn2" data-act="cBought" data-id="${r.id}">${icon('check', 20)} I bought it</button>` : ''}
    ${has ? `<button class="btn2" data-act="cPhotos" data-id="${r.id}" data-back="${back}">${icon('camera', 20)} See photos</button>` : ''}</div>`;
}
const cFound = () => {
  const q = st.cSearch.trim(), list = searchItems(st.cItems, q, { tags: st.cTags, contacts: cContacts() });
  if (!q) return '';
  return `<section class="card"><p class="label">${list.length ? `${list.length} in your collection` : 'Search'}</p>${list.length ? cvListHtml(list, (r, cp) => cRow(r, 'coll', cp), { search: true }) : ''}
    ${list.length ? '' : `<p style="margin:0 0 0.6rem"><strong>Not in your collection yet.</strong></p>`}<button class="btn2" data-act="cNew" data-name="${esc(q)}" style="width:100%">${icon('plus', 20)} Add ${list.length ? 'another' : 'it'}</button></section>`;
};
// Given to and Lent to pick from everyone in People (Jen, Dec 4); a pick gets their name tag.
const cWhoChoicesP = () => personChoices(st.people, cLinkedP());
const cWhoRootP = (w) => { const to = w === 'lent' ? st.cDraft?.lent?.to : st.cDraft?.given?.to; return to ? tagRoot(st.cTags, to) : ''; };
const cWhoListP = (w) => cvWhoList(w, cWhoChoicesP(), st.cTags, st.cWhoQ?.[w] || '', cWhoRootP(w));
const cWhoHtmlP = (w) => { const root = cWhoRootP(w), t = st.cTags.find((x) => x.id === root); return cvWhoHtml(w, root, t ? tagName(t, cContacts()) : '', st.cWhoQ?.[w] || '', cWhoListP(w)); };
// Gifts given (by who) and Lent out (by bucket) (Jen, Dec 4); a tap opens the thing.
const cGlNameP = (id) => { const t = st.cTags.find((x) => x.id === id), k = t && cContacts().find((x) => x.id === tagRef(t)); return k?.data.name || tagName(t, cContacts()); };
S.collGL = () => shell(GL_TITLE[st.cGL] || 'Gifts given', st.cGL === 'lent' ? 'list' : 'gift', cvGivenLentPage(st.cGL, givenLentGroups(st.cItems, st.cBuckets, st.cTags, st.cGL, cGlNameP), (r) => cRow(r, 'collGL')), 'coll');
S.coll = () => {
  const tiles = sortBuckets(st.cBuckets).map((b) => { const n = bucketItems(st.cItems, b, st.cTags, { notDone: false }).length, todo = b.data.kind === 'kit' ? bucketItems(st.cItems, b, st.cTags, { notDone: true }).length : 0;
    return `<button class="tile ${b.data.color}" data-act="cBucket" data-id="${b.id}">${icon(cvBucketIcon(b.data.kind), 28)}<span class="tt">${esc(b.data.name)}</span><span class="small">${n}${todo ? ` · ${todo} not done` : ''}</span></button>`; }).join('');
  return shell('My Collection', 'box', `<main class="screen">
    ${cvGivenLentCard(givenOnes(st.cItems).length, lentOnes(st.cItems).length)}
    <div class="searchrow"><input id="cSearch" class="input" type="search" placeholder="Type a name" aria-label="Type a name" autocomplete="off" value="${esc(st.cSearch)}"><button class="btn2 scanbtn" data-act="cScan">${icon('camera', 22)} Scan</button></div>
    <div id="cFound">${cFound()}</div>
    <div class="tiles ctiles"><button class="tile t-yellow" data-act="cWish">${icon('list', 28)}<span class="tt">Wish list</span><span class="small">${wishList(st.cItems).length}</span></button>${tiles}<button class="tile" style="background:var(--surface);border:2px dashed var(--line-strong)" data-act="cBucketNew">${icon('plus', 28)}<span class="tt">New bucket</span></button></div>
    <button class="btn main" data-act="cNew">${icon('plus', 24)} Add something</button>
    <button class="btn2" data-act="cImport">${icon('list', 20)} Add many at once</button>
    ${cvCoversButton(st.cItems)}
    <button class="btn2" data-act="cGoTags">${icon('tag', 20)} Tags</button>
    <p class="muted small" style="margin:0">${st.cItems.filter((i) => !i.data.wish).length} thing${st.cItems.filter((i) => !i.data.wish).length === 1 ? '' : 's'} in your collection. It's saved on your phone, so searching works in the store with no signal.</p>
  </main>`, 'own');
};
S.collBucket = () => {
  const b = cBucket(); if (!b) return S.coll();
  const kit = b.data.kind === 'kit', notDone = kit && (st.cNotDone || b.data.notDoneOnly);
  const all = bucketItems(st.cItems, b, st.cTags, { notDone }), list = st.cbSearch.trim() ? searchItems(all, st.cbSearch, { tags: st.cTags, contacts: cContacts() }) : all;
  const toyNow = { ...(st.cToy || {}), tags: st.cTags, skip: b.data.tags, nameOf: cTagName };
  return shell(b.data.name, 'box', `<main class="screen">
    <div class="searchrow"><input id="cbSearch" class="input" type="search" placeholder="Search ${esc(b.data.name)}" aria-label="Search ${esc(b.data.name)}" autocomplete="off" value="${esc(st.cbSearch)}"></div>
    <button class="link" style="min-height:0;align-self:flex-start;padding:0" data-act="cEverything">Search everything</button>
    ${kit ? `<div class="chips"><button class="chip" data-act="cNotDone" data-v="" aria-pressed="${!notDone}">All</button><button class="chip" data-act="cNotDone" data-v="1" aria-pressed="${notDone}">Not done yet</button></div>` : ''}
    <section class="card" id="cbList">${list.length ? cvListHtml(list, (r, cp) => cRow(r, 'collBucket', cp), { search: !!st.cbSearch.trim(), empty: 'Nothing here is marked that way.', anim: b.data.kind === 'movie' ? { now: st.cAnim || '' } : null, game: b.data.kind === 'game' ? { kind: st.cGameKind || '', console: st.cConsole || '' } : null, toy: b.data.kind === 'toy' ? toyNow : null }) : `<p class="muted" style="margin:0">${st.cbSearch.trim() ? 'Nothing in this bucket matches.' : notDone && bucketItems(st.cItems, b, st.cTags, { notDone: false }).length ? 'Every one is done.' : 'Nothing here yet.'}</p>`}</section>
    <button class="btn main" data-act="cNew" data-bucket="${b.id}">${icon('plus', 24)} Add to ${esc(b.data.name)}</button>
    ${bucketItems(st.cItems, b, st.cTags, { notDone: false }).length ? cvSnapButton(b.id) : ''}
    <div class="row"><button class="btn2" data-act="cBucketEdit">Change bucket</button><button class="btn2" data-go="collPrint">${icon('print', 20)} Print this bucket</button></div>
  </main>`, 'coll');
};
// Add photos (Jen, Dec 2): a bucket's things, or the movies with no picture, each with a camera.
const cSnapPool = () => { const s = st.cSnap, bk = st.cBuckets.find((x) => x.id === s?.from); return cvSnapPool(st.cItems, s, bk ? bucketItems(st.cItems, bk, st.cTags, { notDone: false }) : []); };
const cSnapBack = () => (st.cSnap?.from === 'covers' ? ['collCovers', 'Back to Find covers'] : ['collBucket', `Back to ${st.cBuckets.find((x) => x.id === st.cSnap?.from)?.data.name || 'the bucket'}`]);
S.collSnap = () => { const [back, backWords] = cSnapBack(); return shell('Add photos', 'camera', cvSnapHtml(cSnapPool(), st.cSnap, { back, backWords, canEdit: true }), back); };
// Add or change an item.
S.collItem = () => {
  const d = st.cDraft, kit = isKit({ data: d }, st.cBuckets, st.cTags);
  const tags = liveTags(st.cTags), stores = pastStores(st.cItems).filter((s) => s !== d.from).slice(0, 5);
  const photo = (k, label) => { const f = d.photos[k]; return `<div class="cphotobox"><button class="cphoto" data-act="cPhoto" data-k="${k}" data-src="camera">${f ? `<img src="${esc(f.pic || d.preview)}" alt="">${esc(label)} · Take a new one` : `${icon('camera', 30)}${esc(label)}<span class="muted small" style="font-weight:400">Opens the camera</span>`}</button><button class="link small cgallery" data-act="cPhoto" data-k="${k}" data-src="gallery">Or pick one from the gallery</button></div>`; };
  const dup = st.cDup;
  const wish = !!d.wish;
  return shell(d.id ? 'Change' : 'Add something', 'box', `<main class="screen">
    <div class="chips"><button class="chip" data-act="cWishSet" data-v="" aria-pressed="${!wish}">I bought it</button><button class="chip" data-act="cWishSet" data-v="1" aria-pressed="${wish}">On my Wish list</button></div>
    ${cvTypeHtml(d)}
    <label class="stack"><span class="label">${cvNameLabel(d)}</span><input class="input" data-itf="name" value="${esc(d.name)}" placeholder="${cvNameExample(d)}" autocomplete="off" maxlength="${MAX_NAME}"></label>
    ${cvShowInHtml(d, st.cBuckets, st.cTags)}
    ${d.lookup === 'pending' ? `<section class="card note stack"><span>Saved by its number (${esc(d.isbn)}). The title fills in by itself when there's a signal.</span><button class="btn2" data-act="cLookNow">Look it up now</button></section>` : ''}
    ${!itemType(d) && (d.author || d.year || d.pages) ? `<p class="muted" style="margin:0">${esc([d.author, d.year, d.pages ? `${d.pages} pages` : ''].filter(Boolean).join(' · '))}</p>` : ''}
    ${cvBasicsHtml(d, pastCategories(st.cItems, itemType(d)))}
    ${cvCopiesHtml(d, d.id ? copiesOf(st.cItems, { id: d.id, data: st.cItems.find((r) => r.id === d.id)?.data || d }) : [], { canEdit: true, back: d.back || 'coll', day: cDay })}
    <div class="cphotos">${cvPhotoSlots(d).map(([k, l]) => photo(k, l)).join('')}</div>
    ${wish ? '' : `<label class="stack"><span class="label">Bought</span><input class="input" type="date" data-itf="bought" value="${esc(d.bought)}" max="${TODAY}"></label>`}
    <label class="stack"><span class="label">${wish ? 'Where to look (optional)' : 'Purchased from (optional)'}</span><input class="input" data-itf="from" value="${esc(d.from)}" placeholder="For example Hobby Lobby" autocomplete="off" maxlength="60"></label>
    ${stores.length ? `<div class="chips">${stores.map((s) => `<button class="chip" data-act="cFrom" data-v="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
    <section class="card stack"><p class="label" style="margin:0">Tags</p><div class="chips">${tags.map((t) => `<button class="chip" data-act="cTagPick" data-id="${t.id}" aria-pressed="${d.tags.some((x) => tagRoot(st.cTags, x) === t.id)}">${esc(tagName(t, cContacts()))}</button>`).join('')}</div>
      ${cNewTagHtml('item')}</section>
    ${kit ? `<section class="card stack"><p class="label" style="margin:0">Done?</p><div class="chips"><button class="chip" data-act="cDone" data-v="" aria-pressed="${!d.done}">Not done yet</button><button class="chip" data-act="cDone" data-v="1" aria-pressed="${!!d.done}">Done</button></div>
      ${d.done ? `<label class="stack"><span class="label">Completed (optional)</span><input class="input" type="date" data-itf="doneOn" value="${esc(/^\d{4}-/.test(d.done) ? d.done : '')}" max="${TODAY}"></label>` : ''}</section>` : ''}
    ${wish ? '' : `<section class="card stack"><p class="label" style="margin:0">Given away?</p><div class="chips"><button class="chip" data-act="cGiven" data-v="" aria-pressed="${!d.given}">Not given</button><button class="chip" data-act="cGiven" data-v="1" aria-pressed="${!!d.given}">Given</button></div>
      ${d.given ? `${cWhoHtmlP('given')}
      <label class="stack"><span class="label">The day she gave it</span><input class="input" type="date" data-itf="givenOn" value="${esc(d.given.on)}" max="${TODAY}"></label>
      <span class="muted small">It stays in your collection, marked given, so you never buy it again.</span>` : ''}</section>`}
    ${cvLentHtml(d, d.lent ? cWhoHtmlP('lent') : '', TODAY)}
    ${cvMoreHtml(d, st.cDetails)}
    <button class="foldrow" data-act="cMore" aria-expanded="${!!st.cMore}"><span><strong>More</strong> <span class="muted small">For, Price, Note</span></span><span class="chev ${st.cMore ? 'up' : ''}">${icon('chevron')}</span></button>
    ${st.cMore ? `<section class="card stack"><p class="label" style="margin:0">For (optional)</p><div class="chips"><button class="chip" data-act="cFor" data-v="" aria-pressed="${!d.forWho}">No one</button>${tags.filter((t) => t.data.kind === 'person').map((t) => `<button class="chip" data-act="cFor" data-v="${t.id}" aria-pressed="${d.forWho === t.id}">${esc(tagName(t, cContacts()))}</button>`).join('')}</div>
      <label class="stack"><span class="label">Price (optional)</span><input class="input" data-itf="price" inputmode="decimal" value="${esc(d.price ?? '')}" placeholder="For example 24.99"></label>
      <label class="stack"><span class="label">Note (optional)</span><textarea class="input" data-itf="note" rows="2" maxlength="500">${esc(d.note)}</textarea></label></section>` : ''}
    ${dup?.wish && !wish ? `<section class="card note stack"><strong>${esc(dup.name)} is on your Wish list. Did you find it?</strong>
      <div class="row"><button class="btn" data-act="cBought" data-id="${dup.id}" data-done="1">Yes, I bought it</button><button class="btn2" data-act="cSave" data-anyway="1">Add another</button></div></section>`
    : dup ? `<section class="card note stack"><strong>${esc(dup.name)} is ${dup.wish ? 'already on your Wish list' : `already in your collection (bought ${esc(cDay(dup.bought))})`}. Add another anyway?</strong>
      <div class="row"><button class="btn" data-act="cSave" data-anyway="1">Add another</button><button class="btn2" data-act="cPhotos" data-id="${dup.id}" data-back="collItem">See photos</button></div></section>` : ''}
    ${st.cMsg ? `<p class="bad" role="alert">${esc(st.cMsg)}</p>` : ''}
    <button class="btn main" data-act="cSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="cDelete">Delete</button>' : ''}
    <button class="btn2" data-act="cCancel">Cancel</button>
  </main>`, d.back || 'coll');
};
// + New tag, typed inline, with her contacts' names suggested (Jen, Nov 30).
function cNewTagHtml(where) {
  if (st.cTagNew !== where) return `<button class="btn2" data-act="cTagNew" data-w="${where}">${icon('plus', 20)} New tag</button>`;
  return `<div class="stack" style="gap:0.5rem"><div class="row" style="flex-wrap:nowrap"><input id="cTagText" class="input" maxlength="30" placeholder="A name or a kind, like Plushy" value="${esc(st.cTagText)}" autocomplete="off"><button class="btn" style="flex:0" data-act="cTagAdd" data-w="${where}">Add</button></div>
    <div id="cTagSug">${cTagSug(where)}</div></div>`;
}
function cTagSug(where) {
  const sug = contactSuggestions(cTagChoices(), st.cTags, st.cTagText);
  return sug.length ? `<span class="muted small">From People and your contacts:</span><div class="chips" style="margin-top:0.3rem">${sug.map((c) => `<button class="chip" data-act="cTagContact" data-id="${esc(c.id)}" data-w="${where}">${icon('phone', 18)} ${esc(c.name)}</button>`).join('')}</div>` : '';
}
// Photos, big: swipe between finished and in the box (one after the other here).
S.collPhotos = () => {
  const r = st.cItems.find((x) => x.id === st.cPhotoId) || (st.cDraft?.id === st.cPhotoId ? { data: st.cDraft } : null);
  if (!r) return S.coll();
  const ph = [['finished', 'Finished photo'], ['box', 'In the box photo']].filter(([k]) => r.data.photos?.[k]);
  return shell(r.data.name, 'camera', `<main class="screen">${ph.map(([k, l]) => `<figure style="margin:0"><img class="docimg" src="${esc(r.data.photos[k].pic || r.data.preview)}" alt="${esc(l)}"><figcaption class="muted small">${esc(l)}</figcaption></figure>`).join('') || '<p class="muted">No photos yet.</p>'}
    <p class="muted small" style="margin:0">In the app the full photos open here; with no signal, the small one shows until they come.</p>
    <button class="btn2" data-go="${st.cPhotoBack || 'coll'}">Back</button></main>`, st.cPhotoBack || 'coll');
};
// A bucket: its name, Plain or Kit, its tags, its color, its place on the page.
S.collBucketEdit = () => {
  const d = st.cbDraft, tags = liveTags(st.cTags);
  return shell(d.id ? 'Change bucket' : 'New bucket', 'box', `<main class="screen">
    <label class="stack"><span class="label">Name</span><input class="input" data-bkf="name" value="${esc(d.name)}" placeholder="For example Book Nooks" autocomplete="off" maxlength="30"></label>
    <section class="card stack"><p class="label" style="margin:0">What kind of bucket?</p>${cvBucketKindHtml(d)}
      ${d.kind === 'kit' ? `<label class="row check"><input type="checkbox" data-act="cbNotDone" ${d.notDoneOnly ? 'checked' : ''}> <span>Show only the ones not done yet</span></label>` : ''}
      <label class="row check"><input type="checkbox" data-act="cbHideGiven" ${d.hideGiven ? 'checked' : ''}> <span>Hide the ones given away</span></label>
      <span class="muted small">Searching everything still finds them.</span></section>
    <section class="card stack"><p class="label" style="margin:0">${ITEM_KINDS.includes(d.kind) ? 'Also shows everything tagged (optional)' : 'Shows everything tagged'}</p><div class="chips">${tags.map((t) => `<button class="chip" data-act="cbTag" data-id="${t.id}" aria-pressed="${d.tags.includes(t.id)}">${esc(tagName(t, cContacts()))}</button>`).join('')}</div>${cNewTagHtml('bucket')}</section>
    <section class="card stack"><p class="label" style="margin:0">Color</p><div class="chips">${COLORS.map((c) => `<button class="chip ${c}" style="min-width:3.2rem" data-act="cbColor" data-v="${c}" aria-pressed="${d.color === c}" aria-label="${c.slice(2)}">${d.color === c ? icon('check', 20) : ''}</button>`).join('')}</div></section>
    ${d.id ? `<div class="row"><button class="btn2" data-act="cbMove" data-v="-1">Move earlier</button><button class="btn2" data-act="cbMove" data-v="1">Move later</button></div>` : ''}
    ${st.cMsg ? `<p class="bad" role="alert">${esc(st.cMsg)}</p>` : ''}
    <button class="btn main" data-act="cbSave">Save</button>
    ${d.id ? '<button class="btn2" data-act="cbDelete">Delete bucket</button><p class="muted small" style="margin:0">Deleting a bucket keeps everything in it.</p>' : ''}
    <button class="btn2" data-go="${d.id ? 'collBucket' : 'coll'}">Cancel</button>
  </main>`, d.id ? 'collBucket' : 'coll');
};
// Tags: add, rename, merge two, delete.
S.collTags = () => {
  const tags = liveTags(st.cTags), t = st.cTagOpen && tags.find((x) => x.id === st.cTagOpen);
  const count = (id) => st.cItems.filter((i) => itemTagIds(i, st.cTags).includes(id)).length;
  return shell('Tags', 'tag', `<main class="screen">
    <section class="card">${tags.map((x) => `<button class="evrow" data-act="cTagOpen" data-id="${x.id}"><span class="what">${esc(tagName(x, cContacts()))}<div class="muted small" style="font-weight:400">${count(x.id)} thing${count(x.id) === 1 ? '' : 's'}${x.data.personId ? ' · from People' : x.data.contactId ? ' · from your contacts' : ''}</div></span><span class="chev">${icon('chevron')}</span></button>
      ${t && t.id === x.id ? `<div class="stack" style="padding:0 0 0.8rem">
        ${x.data.personId && cIsPersonId(x.data.personId) ? '<span class="muted small">Its name is their name. Change it on their page in People.</span>' : x.data.contactId ? '<span class="muted small">Its name is the contact’s name. Change it in Contacts.</span>' : `<div class="row" style="flex-wrap:nowrap"><input id="cTagRename" class="input" maxlength="30" value="${esc(x.data.name)}" aria-label="New name"><button class="btn" style="flex:0" data-act="cTagRename" data-id="${x.id}">Rename</button></div>`}
        <label class="stack"><span class="label">Merge into another tag</span><select class="input" id="cTagMerge" data-id="${x.id}"><option value="">Pick a tag</option>${tags.filter((y) => y.id !== x.id).map((y) => `<option value="${y.id}">${esc(tagName(y, cContacts()))}</option>`).join('')}</select></label>
        <button class="btn2" data-act="cTagDelete" data-id="${x.id}">Delete tag</button></div>` : ''}`).join('')}</section>
    ${cNewTagHtml('tags')}
    <button class="btn2" data-go="coll">Back</button></main>`, 'coll');
};
// Print this bucket (Jen, Nov 30): what she's looking at, for paper or a PDF.
S.collPrint = () => {
  const b = cBucket(); if (!b) return S.coll();
  const notDone = b.data.kind === 'kit' && (st.cNotDone || b.data.notDoneOnly), all = bucketItems(st.cItems, b, st.cTags, { notDone: false });
  const f = { anim: st.cAnim, gameKind: st.cGameKind, console: st.cConsole, toy: st.cToy || {} };
  const shown = bucketItems(st.cItems, b, st.cTags, { notDone }), list = bucketFilter(st.cbSearch.trim() ? searchItems(shown, st.cbSearch, { tags: st.cTags, contacts: cContacts() }) : shown, b.data.kind, f, st.cTags);
  const head = [b.data.name, notDone ? 'Not done yet' : '', ...filterWords(b.data.kind, f, cTagName), st.cbSearch.trim() ? `“${st.cbSearch.trim()}”` : '', list.length === all.length ? `${all.length} thing${all.length === 1 ? '' : 's'}` : `${list.length} of ${all.length}`].filter(Boolean).join(' · ');
  return shell('Print ' + b.data.name, 'print', `<main class="screen">
    <div class="noprint stack"><button class="btn main" data-act="print">Print or save as PDF</button><p class="small muted">Your phone's print screen can also save it as a PDF to keep or send.</p></div>
    <section class="card stack cprint"><h2 style="margin:0">${esc(head)}</h2><div class="muted">Printed ${esc(longDate(TODAY))}</div>
      ${groupCopies(st.cbSearch.trim() ? list : b.data.kind === 'toy' ? toySort(list, st.cToy?.sort, cTagName) : byName(list)).map((g) => cPrintRow(g.item, g.copies)).join('') || '<p class="muted">Nothing to print.</p>'}
      <p class="small muted" style="margin:0">From Lifehack.</p></section>
    <button class="btn2 noprint" data-go="collBucket">Back</button></main>`, 'collBucket');
};
function cPrintRow(r, copies = [r]) {
  const d = r.data, kit = isKit(r, st.cBuckets, st.cTags), line = (k, v) => (v ? `<div><strong>${k}:</strong> ${esc(v)}</div>` : '');
  return `<div class="pitem">${d.preview ? `<img class="cpic" src="${esc(d.preview)}" alt="">` : `<span class="cpic">${icon(cvIconName(d), 32)}</span>`}<div class="lines"><strong style="font-size:var(--text)">${esc(d.name)}</strong>
    ${line('Tags', itemTagIds(r, st.cTags).map(cTagName).join(', '))}${line('Bought', cDay(d.bought))}${line('Purchased from', d.from)}${kit ? line(d.done ? 'Completed' : 'Done', d.done ? (/^\d{4}-/.test(d.done) ? cDay(d.done) : 'Yes') : 'Not done yet') : ''}
    ${line('For', d.forWho ? cTagName(d.forWho) : '')}${line('Price', d.price != null && d.price !== '' ? usd2(Number(d.price)) : '')}${itemType(d) ? cvPrintLines(d) : line('Author', d.author)}${d.given ? `<div>${esc(cGivenText(d.given))}</div>` : ''}${d.lent ? `<div>${esc(cvLentText(d.lent, cTagName, TODAY.slice(0, 4)))}</div>` : ''}${line('Note', d.note)}${copies.length > 1 ? line('Copies', `${copies.length} (${copies.map((x, n) => copyLine(x.data) || `copy ${n + 1}`).join(', ')})`) : ''}</div></div>`;
}
// ---- Scan (session 5) ----
// The prototype can't reach the book sites, so a few sample books stand in for the Worker's lookup.
const SAMPLE_BOOKS = {
  '9780141036144': { title: 'Nineteen Eighty-Four', author: 'George Orwell', year: 2008, pages: 355, cover: samplePic('1984', 0) },
  '9780545582889': { title: 'Harry Potter and the Sorcerer’s Stone', author: 'J. K. Rowling', year: 2013, pages: 309, cover: samplePic('HP', 350) },
  '9780375869020': { title: 'Wonder', author: 'R. J. Palacio', year: 2012, pages: 320, cover: samplePic('W', 200) },
};
// Jen, Dec 2: books come in with the rest of her library app's fields; movies and games are looked
// up by their barcode too. Samples stand in for the Worker here as well.
Object.assign(SAMPLE_BOOKS['9780141036144'], { publisher: 'Penguin', category: 'Fiction', series: 'Penguin Modern Classics', summary: 'Winston Smith works for the Ministry of Truth in London, rewriting history.' });
Object.assign(SAMPLE_BOOKS['9780545582889'], { publisher: 'Scholastic', category: 'Juvenile Fiction', series: 'Harry Potter', volume: '1', summary: 'Harry Potter learns on his eleventh birthday that he is a wizard.' });
const SAMPLE_PRODUCTS = {
  '0786936735390': { type: 'movie', title: 'Toy Story 3', year: 2010, publisher: 'Pixar', minutes: 103, category: 'Animation', format: 'DVD', rating: 'G', summary: 'Woody, Buzz and the rest of the toys are dumped in a daycare after Andy leaves for college.', cover: samplePic('TS3', 30) },
  '0045496900434': { type: 'game', title: 'Wii Fit', publisher: 'Nintendo', category: 'Video game · Wii', gameKind: 'Other', summary: 'Yoga, strength, aerobics and balance games with the Wii Balance Board.', cover: samplePic('Wii', 120) },
};
// ---- Add many at once (Jen, Dec 2) ----
// The prototype starts with a sample of the list Claude would send.
const SAMPLE_IMPORT = JSON.stringify([
  { type: 'book', name: 'Wonder', author: 'R. J. Palacio', year: 2012, pages: 320, isbn: '9780375869020' },
  { type: 'book', name: 'Little House on the Prairie', author: 'Laura Ingalls Wilder', year: 1935, pages: 335, category: 'Classics', publisher: 'HarperCollins', isbn: '9780060264451' },
  { type: 'movie', name: 'Anne of Green Gables', format: 'DVD', year: 1985, rating: 'G', minutes: 199, category: 'Family', publisher: 'Sullivan Entertainment' },
  { type: 'game', name: 'Scrabble', gameKind: 'Board', players: '2 to 4', ages: '8+', minutes: 90, publisher: 'Hasbro' },
  { name: 'Minecraft Creeper Plushy', note: 'Found it at Target' },
], null, 1);
S.collImport = () => shell('Add many at once', 'list', cvImportHtml(st.cImp, true), 'coll');
S.collCovers = () => shell('Find covers', 'camera', cvCoversHtml(st.cCov, st.cItems.filter(cvNeedsCover)), 'coll');

// ---- Wish list (Jen, Nov 30) ----
S.collWish = () => {
  const list = wishList(st.cItems);
  return shell('Wish list', 'list', `<main class="screen">
    <section class="card">${list.map((r) => cRow(r, 'collWish')).join('') || '<p class="muted" style="margin:0">Nothing on your Wish list yet. Add things you\'re looking for, and check here when you\'re out.</p>'}</section>
    <button class="btn main" data-act="cNew" data-wish="1">${icon('plus', 24)} Add to my Wish list</button>
    <p class="muted small" style="margin:0">When you find one, tap I bought it, and it moves into your collection. Searching and Scan find these too.</p>
    <button class="btn2" data-go="coll">Back</button></main>`, 'coll');
};
const cBucketNames = (r) => sortBuckets(st.cBuckets).filter((b) => inBucket(r, b, st.cTags)).map((b) => b.data.name);
S.collScan = () => {
  const s = st.cScan || { typed: '', status: '' };
  const have = (list) => list.map((r) => `${cRow(r, 'collScan')}${cBucketNames(r).length ? `<p class="muted small" style="margin:-0.3rem 0 0.6rem">In ${esc(cBucketNames(r).join(', '))}</p>` : ''}`).join('');
  const out = cvScanOutHtml(s, { haveHtml: have, canEdit: true, coverSrc: s.looked?.cover || '' });
  const findIt = ['book', 'found', 'none', 'toy', 'offline'].includes(s.status) ? cvScanFindHtml(st.cScanFind, cScanFound(), true) : '';
  return shell('Scan', 'camera', `<main class="screen">
    ${cvScanCamHtml(s.cam, 'lifehack.immotus.app')}
    ${out}
    ${findIt}
    ${s.code ? `<button class="btn2" data-act="cScan">${icon('camera', 20)} Scan another</button>` : ''}
    <section class="card stack"><p class="label" style="margin:0">Try a sample scan</p><p class="muted small" style="margin:0">In the app, Scan opens the camera and reads the barcode on the back.</p>
      <div class="chips"><button class="chip" data-act="cScanTry" data-v="9780375869020">A book you have</button><button class="chip" data-act="cScanTry" data-v="9780141036144">A new book</button><button class="chip" data-act="cScanTry" data-v="036000291452">A Book Nook box you have</button><button class="chip" data-act="cScanTry" data-v="786936735390">A new movie</button><button class="chip" data-act="cScanTry" data-v="045496900434">A new video game</button><button class="chip" data-act="cScanTry" data-v="4006381333931">A new toy</button><button class="chip" data-act="cScanTry" data-v="088671010603">A game you have (barcode not saved)</button><button class="chip" data-act="cScanTry" data-v="9780545582889" data-off="1">A new book, no signal</button><button class="chip" data-act="cScanCam" data-v="blocked">Camera not allowed</button><button class="chip" data-act="cScanCam" data-v="reader">Reader didn’t load, no signal</button></div></section>
    <section class="card stack"><label class="stack"><span class="label">Or type the numbers under the barcode</span><input id="cScanText" class="input" inputmode="numeric" autocomplete="off" placeholder="For example 9780141036144" value="${esc(s.typed || '')}"></label>
      ${s.error ? `<p class="bad" role="alert" style="margin:0">${esc(s.error)}</p>` : ''}
      <button class="btn2" data-act="cScanType">Check it</button></section>
    <button class="btn2" data-go="coll">Back</button></main>`, 'coll');
};
// Scan's "Is it one you already have?" (Jen, Dec 2): what she typed, matched by name.
const cScanFound = () => (String(st.cScanFind || '').trim() ? searchItems(st.cItems.filter((i) => !i.data.wish), st.cScanFind, { tags: st.cTags, contacts: cContacts() }) : []);
function cCheckCode(raw, offline) {
  st.cScanFind = '';
  const code = readCode(raw);
  if (code.error) { st.cScan = { ...(st.cScan || {}), typed: raw, error: code.error, status: '' }; return render(); }
  const s = st.cScan = { typed: raw, code, status: '', error: '' };
  const all = findByCode(st.cItems, code), have = all.filter((i) => !i.data.wish);
  if (have.length) { s.status = 'have'; s.have = have; return render(); }
  if (all.length) { s.status = 'wish'; s.have = all; return render(); }
  if (!code.isbn) {
    const p = SAMPLE_PRODUCTS[code.barcode];
    if (!p) { s.status = 'toy'; return render(); }
    s.looked = p;
    const same = sameLooked(st.cItems, p);
    if (same.length) { s.status = same.some((i) => !i.data.wish) ? 'have' : 'wish'; s.have = s.status === 'have' ? same.filter((i) => !i.data.wish) : same; s.noCode = withoutCode(s.have); return render(); }
    s.status = 'found'; return render();
  }
  if (offline) { s.status = 'offline'; return render(); }
  const b = SAMPLE_BOOKS[code.isbn];
  if (!b) { s.status = 'none'; return render(); }
  s.book = b; s.looked = { ...b, type: 'book' };
  const same = alreadyHave(st.cItems, { name: b.title, author: b.author }).filter((x) => x.why === 'title').map((x) => x.item);
  if (same.length) { s.status = same.some((i) => !i.data.wish) ? 'have' : 'wish'; s.have = s.status === 'have' ? same.filter((i) => !i.data.wish) : same; s.noCode = s.status === 'have' ? sameBookNoCode(s.have, b) : []; return render(); }
  s.status = 'book'; render();
}
// ---- gifts on a birthday (session 5) ----
function cGiftsHtml(personId, back = 'bday') {
  if (!personId) return '';
  const g = giftsFor(st.cItems, st.cTags, personId, personP(personId)?.data.contactId);
  return `<section class="card stack"><p class="label" style="margin:0">Gifts</p>
    ${g.toGive.length ? `<p class="label" style="margin:0.4rem 0 0">Ready to give</p>${g.toGive.map((r) => cRow(r, back)).join('')}` : g.given.length || g.wish.length ? '' : '<p class="muted" style="margin:0">No gifts for them yet.</p>'}
    ${g.wish.length ? `<p class="label" style="margin:0.4rem 0 0">Wish list</p>${g.wish.map((r) => cRow(r, back)).join('')}` : ''}
    ${g.given.length ? `<p class="label" style="margin:0.4rem 0 0">Given</p>${g.given.map((r) => cRow(r, back)).join('')}` : ''}
    <button class="btn2" data-act="cGiftFrom" data-contact="${esc(personId)}" data-back="${esc(back)}">${icon('plus', 20)} Add a gift</button></section>`;
}
// Add a gift (Jen, Dec 4): From My Collection or Something new; then her things that could be a gift
// for them, searched as she types.
const cGiftRowsP = () => { const p = personP(st.cGiftFor?.id); if (!p) return ''; const opts = { tags: st.cTags, contacts: cContacts() }; return cvGiftRows(st.cGiftFor.lend ? lendChoices(st.cItems, st.cGiftQ, opts) : giftChoices(st.cItems, st.cTags, p.id, p.data.contactId, st.cGiftQ, opts), st.cGiftQ); };
S.collGift = () => { const p = personP(st.cGiftFor?.id), f = st.cGiftFor; return shell(askTitle(f), 'gift', !p ? '<main class="screen"></main>' : f.list ? cvGiftPickHtml(personName(st.people, cRecsP(), p.id), st.cGiftQ || '', cGiftRowsP(), f.lend) : cvGiftAskHtml(p.id, f.back, f.lend), f?.back || 'more'); };
// Lent to them on a person's page (Jen, Dec 4), with Lend something.
const cLentHtmlP = (pid, back = 'person') => { const p = personP(pid); return p ? cvLentCardHtml(lentTo(st.cItems, st.cTags, p.id, p.data.contactId), (r) => cRow(r, back), p.id, back, true) : ''; };
// ref: the person (or doctor or business) a name tag is for: a person's id or a contact's.
function cAddTag(name, ref) {
  const { name: n, error } = ref ? { name } : cleanTag(name, st.cTags, cContacts());
  if (error) { toast(error); return null; }
  const id = 'ct' + Date.now();
  st.cTags.push({ id, data: { name: n, kind: ref ? 'person' : 'plain', ...(ref ? (cIsPersonId(ref) ? { personId: ref } : { contactId: ref }) : {}) } });
  st.cTagText = ''; st.cTagNew = null;
  return id;
}
function collAct(act, d) {
  const keep = () => { for (const el of document.querySelectorAll('[data-itf]')) { if (el.dataset.itf === 'givenOn') { if (st.cDraft.given) st.cDraft.given.on = el.value; } else if (el.dataset.itf === 'lentOn') { if (st.cDraft.lent) st.cDraft.lent.on = el.value; } else if (el.dataset.itf === 'doneOn') { if (st.cDraft.done) st.cDraft.done = el.value || 'yes'; } else st.cDraft[el.dataset.itf] = el.value; } };
  const keepB = () => { for (const el of document.querySelectorAll('[data-bkf]')) st.cbDraft[el.dataset.bkf] = el.value; };
  switch (act) {
    case 'cBucket': st.cBucketId = d.id; st.cbSearch = ''; st.cNotDone = false; st.cAnim = ''; st.cToy = {}; go('collBucket'); return true;
    case 'cAnimShow': st.cAnim = d.v || ''; render(); return true;
    case 'cGameShow': st.cGameKind = d.v || ''; st.cConsole = ''; render(); return true;
    // Toys: Sort by, For who, What kind, Tag, Not given yet (Jen, Dec 4).
    case 'cToyShow': st.cToy = { ...(st.cToy || {}), [d.k]: d.k === 'notGiven' ? !!d.v : d.v || '' }; render(); return true;
    case 'cConsoleShow': st.cConsole = d.v || ''; render(); return true;
    case 'cJump': cvJump(d.v); return true;
    case 'cCopy': { keep(); const x = st.cDraft; st.cDraft = { ...cvNewCopy(x, TODAY), back: x.back || 'coll' }; st.cMsg = ''; st.cDup = null; st.cDetails = false; st.cTagNew = null; go('collItem'); toast(`A new copy of ${x.name}. Pick its format, and Save.`); return true; }
    case 'cAnim': { keep(); const v = d.v === 'yes'; st.cDraft.animated = st.cDraft.animated === v ? null : v; render(); return true; }
    case 'cEverything': st.cSearch = st.cbSearch; go('coll'); return true;
    case 'cNotDone': st.cNotDone = !!d.v; render(); return true;
    case 'cGoTags': st.cTagOpen = null; st.cTagNew = null; go('collTags'); return true;
    case 'cNew': {
      const b = d.bucket ? st.cBuckets.find((x) => x.id === d.bucket) : null;
      st.cDraft = { ...emptyItem(TODAY, b ? b.data.tags : []), id: null, name: d.name || '', back: d.wish ? 'collWish' : b ? 'collBucket' : 'coll', wish: !!d.wish, type: ITEM_KINDS.includes(b?.data.kind) ? b.data.kind : '' };
      st.cMsg = ''; st.cDup = null; st.cMore = b?.data.kind === 'toy'; st.cDetails = false; st.cTagNew = null; go('collItem'); return true;
    }
    case 'cOpen': { const r = st.cItems.find((x) => x.id === d.id); st.cDraft = { ...structuredClone(r.data), id: r.id, price: r.data.price ?? '', back: d.back || 'coll' }; if (itemType(r.data) === 'game') Object.assign(st.cDraft, videoGame(r.data) || {}); st.cMsg = ''; st.cDup = null; st.cMore = itemType(r.data) === 'toy' || !!(r.data.forWho || r.data.price != null || r.data.note); st.cDetails = false; st.cTagNew = null; go('collItem'); return true; }
    case 'cPhotos': st.cPhotoId = d.id; st.cPhotoBack = d.back || 'coll'; go('collPhotos'); return true;
    case 'cPhoto': { keep(); const pic = samplePic(st.cDraft.name ? st.cDraft.name.slice(0, 2).toUpperCase() : '📷', Math.floor(Math.random() * 360)); st.cDraft.photos[d.k] = { id: 'p' + Date.now(), kind: 'photo', pic }; if (!st.cDraft.preview || d.k === 'finished') st.cDraft.preview = pic; toast(d.src === 'gallery' ? 'In the app this opens her gallery to pick a photo already on the phone. It is shrunk and locked, and a small copy is kept with the item.' : 'In the app this opens her camera straight away. She takes the photo, taps OK, and it lands here: shrunk and locked on the phone, with a small copy kept with the item.'); render(); return true; }
    case 'cFrom': keep(); st.cDraft.from = d.v; render(); return true;
    case 'cTagPick': { keep(); const t = st.cDraft.tags, on = t.some((x) => tagRoot(st.cTags, x) === d.id); st.cDraft.tags = on ? t.filter((x) => tagRoot(st.cTags, x) !== d.id) : [...t, d.id]; render(); return true; }
    case 'cDone': keep(); st.cDraft.done = d.v ? (st.cDraft.done || TODAY) : ''; render(); return true;
    case 'cMore': keep(); st.cMore = !st.cMore; render(); return true;
    case 'cCancel': { const back = st.cDraft?.back || 'coll'; st.cDraft = null; st.cDup = null; go(back); return true; } // as the app (its photos not saved go)
    // Books, Movies and Games (Jen, Dec 2)
    case 'cType': keep(); st.cDraft.type = d.v; if (d.v === 'toy') st.cMore = true; render(); return true;
    // Show in (Jen, Dec 4): put it in a bucket, or take it out. A toy opens For, Price, Note.
    case 'cShowIn': {
      keep();
      const bk = st.cBuckets.find((x) => x.id === d.id), x = st.cDraft;
      if (!bk) return true;
      const on = !inBucket({ data: { ...x, wish: false } }, bk, st.cTags);
      Object.assign(x, showIn(x, bk, st.cTags, on));
      if (on && x.type === 'toy') st.cMore = true;
      render(); return true;
    }
    case 'cToyKind': keep(); st.cDraft.toyKind = st.cDraft.toyKind === d.v ? '' : d.v; render(); return true;
    case 'cCat': keep(); st.cDraft.category = toggleCategory(st.cDraft.category, d.v); render(); return true;
    case 'cFormat': keep(); st.cDraft.format = st.cDraft.format === d.v ? '' : d.v; render(); return true;
    case 'cGameKind': keep(); st.cDraft.gameKind = st.cDraft.gameKind === d.v ? '' : d.v; render(); return true;
    case 'cRating': keep(); st.cDraft.rating = st.cDraft.rating === d.v ? '' : d.v; render(); return true;
    case 'cDetails': keep(); st.cDetails = !st.cDetails; render(); return true;
    case 'cLent': keep(); st.cDraft.lent = d.v ? (st.cDraft.lent || { to: '', on: TODAY }) : null; render(); return true;
    case 'cLentTo':
      keep();
      { const key = act === 'cLentTo' ? 'lent' : 'given'; if (!st.cDraft[key]) return true;
        let v = d.v || '';
        if (d.p) {
          const x = cWhoChoicesP().find((y) => y.id === d.p); if (!x) return true;
          v = personTag(st.cTags, x.id, personP(x.id)?.data.contactId)?.id || cAddTag(x.name, x.id); if (!v) return true;
        }
        st.cDraft[key].to = v; st.cWhoQ = { ...(st.cWhoQ || {}), [key]: '' }; render(); return true; }
    // Add many at once (Jen, Dec 2)
    case 'cImport': st.cImp = { text: SAMPLE_IMPORT }; toast('Prototype: a sample of the list Claude sends is pasted in for you.'); go('collImport'); return true;
    case 'cImportCheck': cImportText(d.text ?? document.getElementById('cImportText')?.value ?? st.cImp.text); return true;
    case 'cImportTick': { const r = st.cImp.rows[Number(d.n)]; const box = document.querySelector(`[data-act="cImportTick"][data-n="${d.n}"]`); r.on = box ? box.checked : !r.on; if (!cvImportTicked(st.cImp)) render(); return true; }
    case 'cImportAll': cvImportAll(st.cImp, !!d.v); render(); return true;
    case 'cImportMode': cvImportMode(st.cImp, d.v); render(); return true;
    case 'cImportBack': st.cImp = { text: st.cImp.text }; render(); return true;
    case 'cImportAdd': {
      const add = st.cImp.rows.filter((r) => r.on), found = [], ids = [], mode = st.cImp.mode === 'replace' ? 'replace' : 'fill';
      let updated = 0;
      add.forEach((r, n) => {
        const w = r.wish && st.cItems.find((y) => y.id === r.wish.id);
        if (w) { found.push({ id: w.id, was: structuredClone(w.data) }); w.data = importFound(w.data, r.data, TODAY); return; }
        const h = r.have && st.cItems.find((y) => y.id === r.have.id);
        if (r.have) { if (h) { found.push({ id: h.id, was: structuredClone(h.data) }); h.data = importChanges(h.data, r.data, mode).data; updated++; } return; }
        const id = 'cim' + Date.now() + n; st.cItems.push({ id, data: structuredClone(r.data) }); ids.push(id);
      });
      st.cImp = null; st.cSearch = '';
      undoBar(cvImportDoneWords(add.length - updated, updated), () => { st.cItems = st.cItems.filter((r) => !ids.includes(r.id)); for (const f of found) { const y = st.cItems.find((x) => x.id === f.id); if (y) y.data = f.was; } });
      go('coll'); return true;
    }
    // Find covers (Jen, Dec 2): in the app each cover comes from The Movie Database, Open Library,
    // BoardGameGeek or IGDB by its title; sample covers here.
    case 'cCovers': st.cCov = null; go('collCovers'); return true;
    case 'cCoversStop': if (st.cCov) st.cCov.stop = true; return true;
    case 'cCoversGo': {
      const list = st.cItems.filter(cvNeedsCover), cv = st.cCov = { running: false, done: true, n: list.length, total: list.length, found: 0, missed: 0 }, changed = [];
      for (const it of list) { const pic = samplePic(it.data.name.slice(0, 3), (it.data.name.length * 37) % 360); changed.push({ it, was: structuredClone(it.data) }); it.data.photos = { ...it.data.photos, box: { id: 'p' + Date.now() + cv.found, kind: 'photo', pic } }; it.data.preview ||= pic; cv.found++; }
      if (cv.found) undoBar(`Found ${cv.found} cover${cv.found === 1 ? '' : 's'}.`, () => { for (const ch of changed) ch.it.data = ch.was; });
      render();
      return true;
    }
    // Add photos (Jen, Dec 2): in the app a row's camera opens the camera, and the photo is saved on it right away.
    case 'cSnapOpen': st.cSnap = { from: d.from === 'covers' ? 'covers' : d.from, all: false, done: [] }; if (d.from !== 'covers') st.cBucketId = d.from; go('collSnap'); return true;
    case 'cSnapShow': if (st.cSnap) st.cSnap.all = !!d.v; render(); return true;
    case 'cSnap': {
      const r = st.cItems.find((y) => y.id === d.id); if (!r) return true;
      const was = structuredClone(r.data), k = cvSnapSlot(was), pic = samplePic(was.name.slice(0, 2).toUpperCase(), (was.name.length * 53) % 360);
      r.data = { ...was, photos: { ...(was.photos || {}), [k]: { id: 'p' + Date.now(), kind: 'photo', pic } }, preview: k === 'finished' || !was.photos?.finished ? pic : was.preview };
      const s = st.cSnap, first = s && !s.done.includes(r.id);
      if (first) s.done = [...s.done, r.id];
      undoBar(`Saved a photo of ${r.data.name}.`, () => { r.data = was; if (first && st.cSnap) st.cSnap.done = st.cSnap.done.filter((x) => x !== r.id); });
      render(); return true;
    }
    case 'cWishSet': keep(); st.cDraft.wish = !!d.v; if (d.v) { st.cDraft.done = ''; st.cDraft.given = null; } else st.cDraft.bought ||= TODAY; render(); return true;
    case 'cWish': go('collWish'); return true;
    case 'cBought': {
      const r = st.cItems.find((y) => y.id === d.id); if (!r?.data.wish) return true;
      const was = structuredClone(r.data); r.data = boughtNow(r.data, TODAY);
      undoBar(`${r.data.name} is in your collection now, bought today.`, () => { r.data = was; });
      if (d.done) { st.cDraft = null; st.cDup = null; go('coll'); } else render(); return true;
    }
    case 'cGiven': keep(); st.cDraft.given = d.v ? (st.cDraft.given || { to: st.cDraft.forWho || '', on: TODAY }) : null; render(); return true;
    case 'cGivenTo':
      keep();
      { const key = act === 'cLentTo' ? 'lent' : 'given'; if (!st.cDraft[key]) return true;
        let v = d.v || '';
        if (d.p) {
          const x = cWhoChoicesP().find((y) => y.id === d.p); if (!x) return true;
          v = personTag(st.cTags, x.id, personP(x.id)?.data.contactId)?.id || cAddTag(x.name, x.id); if (!v) return true;
        }
        st.cDraft[key].to = v; st.cWhoQ = { ...(st.cWhoQ || {}), [key]: '' }; render(); return true; }
    case 'cLookNow': { keep(); const b = SAMPLE_BOOKS[st.cDraft.isbn]; if (!b) { toast('Neither book site knows that number. Type the name yourself.'); return true; } applyLooked(st.cDraft, { ...b, type: 'book' }); if (!st.cDraft.photos.box) { st.cDraft.photos.box = { id: 'p' + Date.now(), kind: 'photo', pic: b.cover }; st.cDraft.preview ||= b.cover; } toast(`Found it: ${b.title}.`); render(); return true; }
    case 'cScan': st.cScan = { typed: '', status: '' }; go('collScan'); toast('In the app the camera opens here and reads the barcode. Try a sample below.'); return true;
    case 'cScanTry': cCheckCode(d.v, !!d.off); return true;
    case 'cScanCam': st.cScan = { typed: '', status: '', cam: d.v }; render(); return true;
    case 'cScanType': cCheckCode(document.getElementById('cScanText')?.value || ''); return true;
    case 'cScanAdd': {
      const s = st.cScan, x = { ...emptyItem(TODAY, s.code.isbn ? ['ctag-book'] : []), id: null, back: 'coll', type: s.code.isbn ? 'book' : '' };
      if (s.code.isbn) { x.isbn = s.code.isbn; if (s.status === 'book') { applyLooked(x, s.looked); x.preview = s.book.cover; x.photos.box = { id: 'p' + Date.now(), kind: 'photo', pic: s.book.cover }; } else if (s.status === 'offline') { x.name = pendingName(s.code.isbn); x.lookup = 'pending'; } }
      else { x.barcode = s.code.barcode; if (s.looked) { applyLooked(x, s.looked); if (s.looked.cover) { x.preview = s.looked.cover; x.photos.box = { id: 'p' + Date.now(), kind: 'photo', pic: s.looked.cover }; } } }
      st.cDraft = x; st.cMsg = ''; st.cDup = null; st.cMore = false; st.cDetails = false; st.cTagNew = null; st.cScan = null; go('collItem'); return true;
    }
    case 'cScanKeep': { const s = st.cScan, r = st.cItems.find((y) => y.id === d.id); const was = structuredClone(r.data); Object.assign(r.data, { isbn: s.code.isbn || r.data.isbn, barcode: s.code.barcode || r.data.barcode }); applyLooked(r.data, s.looked ? { ...s.looked, title: '' } : null); s.noCode = (s.noCode || []).filter((y) => y.id !== r.id); st.cScanFind = ''; undoBar(`Saved the barcode on ${r.data.name}.`, () => { r.data = was; }); render(); return true; }
    case 'cGift': {
      const p = personP(d.contact); if (!p) return true;
      const t = personTag(st.cTags, p.id, p.data.contactId)?.id || cAddTag(personName(st.people, cRecsP(), p.id), p.id);
      st.cDraft = { ...emptyItem(TODAY, [t, 'ctag-gift']), id: null, forWho: t, back: d.back || 'bday' }; st.cMsg = ''; st.cDup = null; st.cMore = true; st.cTagNew = null; go('collItem'); return true;
    }
    case 'cGiftFrom': case 'cLendFrom': st.cGiftFor = { id: d.contact, back: d.back || 'bday', lend: act === 'cLendFrom' }; st.cGiftQ = ''; go('collGift'); return true;
    case 'cLendNew': {
      const p = personP(d.contact); if (!p) return true;
      const t = personTag(st.cTags, p.id, p.data.contactId)?.id || cAddTag(personName(st.people, cRecsP(), p.id), p.id);
      st.cDraft = { ...emptyItem(TODAY, []), id: null, lent: { to: t, on: TODAY }, back: d.back || 'person' }; st.cGiftFor = null; st.cMsg = ''; st.cDup = null; st.cMore = false; st.cTagNew = null; go('collItem'); return true;
    }
    case 'cGiftList': if (st.cGiftFor) st.cGiftFor.list = true; st.cGiftQ = ''; render(); return true;
    case 'cGiftCancel': { const back = st.cGiftFor?.back || 'bday'; st.cGiftFor = null; st.cGiftQ = ''; go(back); return true; }
    case 'cGiftPick': {
      const p = personP(st.cGiftFor?.id), r = st.cItems.find((y) => y.id === d.id); if (!p || !r) return true;
      const name = personName(st.people, cRecsP(), p.id), t = personTag(st.cTags, p.id, p.data.contactId)?.id || cAddTag(name, p.id);
      const was = structuredClone(r.data), lend = st.cGiftFor.lend; r.data = lend ? asLent(r.data, t, TODAY) : asGift(r.data, t, 'ctag-gift');
      const back = st.cGiftFor.back; st.cGiftFor = null; st.cGiftQ = '';
      undoBar(lend ? `${r.data.name} is lent to ${name} now.` : `${r.data.name} is a gift for ${name} now.`, () => { r.data = was; }); go(back); return true;
    }
    case 'cShowGL': st.cGL = d.v === 'lent' ? 'lent' : 'given'; go('collGL'); return true;
    case 'cFor': keep(); st.cDraft.forWho = d.v; if (d.v && !st.cDraft.tags.includes(d.v)) st.cDraft.tags.push(d.v); render(); return true;
    case 'cTagNew': if (st.screen === 'collItem') keep(); if (st.screen === 'collBucketEdit') keepB(); st.cTagNew = d.w; st.cTagText = ''; render(); document.getElementById('cTagText')?.focus(); return true;
    case 'cTagAdd': case 'cTagContact': {
      if (st.screen === 'collItem') keep(); if (st.screen === 'collBucketEdit') keepB();
      const c = act === 'cTagContact' ? cContacts().find((x) => x.id === d.id) : null;
      const id = cAddTag(c ? c.data.name : document.getElementById('cTagText')?.value || st.cTagText, c?.id);
      if (!id) return true;
      if (d.w === 'item') st.cDraft.tags.push(id); if (d.w === 'bucket') st.cbDraft.tags.push(id);
      toast(`Tag added: ${cTagName(id)}.`); render(); return true;
    }
    case 'cSave': {
      keep();
      const x = st.cDraft, { data, error } = cleanCollItem(x, TODAY);
      if (error) { st.cMsg = error; render(); return true; }
      data.photos = x.photos; // the prototype keeps its sample pictures
      const dup = alreadyHave(st.cItems, data, x.id)[0];
      if (dup && !d.anyway && !x.id && !x.copy) { st.cDup = { id: dup.item.id, name: dup.item.data.name, bought: dup.item.data.bought, wish: !!dup.item.data.wish }; st.cMsg = ''; render(); return true; }
      const was = x.id ? st.cItems.find((r) => r.id === x.id) : null, id = x.id || 'ci' + Date.now();
      if (was) was.data = data; else st.cItems.push({ id, data });
      st.cDup = null; st.cDraft = null;
      undoBar(`Saved ${data.name}.`, () => { if (was) { st.cItems = st.cItems.map((r) => (r.id === id ? { id, data: structuredClone(was.data) } : r)); } else st.cItems = st.cItems.filter((r) => r.id !== id); });
      go(x.back || 'coll'); return true;
    }
    case 'cDelete': {
      const x = st.cDraft, r = st.cItems.find((y) => y.id === x.id);
      if (!confirm(`Delete ${r.data.name} and its photos?`)) return true;
      st.cItems = st.cItems.filter((y) => y !== r); st.cDraft = null;
      undoBar(`Deleted ${r.data.name}.`, () => { st.cItems.push(r); }); go(x.back || 'coll'); return true;
    }
    case 'cBucketNew': st.cbDraft = { id: null, name: '', kind: 'plain', tags: [], notDoneOnly: false, color: COLORS[st.cBuckets.length % COLORS.length], order: st.cBuckets.length }; st.cMsg = ''; st.cTagNew = null; go('collBucketEdit'); return true;
    case 'cBucketEdit': { const b = cBucket(); st.cbDraft = { id: b.id, ...structuredClone(b.data) }; st.cMsg = ''; st.cTagNew = null; go('collBucketEdit'); return true; }
    case 'cbKind': keepB(); st.cbDraft.kind = d.v; render(); return true;
    case 'cbNotDone': keepB(); st.cbDraft.notDoneOnly = !st.cbDraft.notDoneOnly; render(); return true;
    case 'cbHideGiven': keepB(); st.cbDraft.hideGiven = !st.cbDraft.hideGiven; render(); return true;
    case 'cbTag': keepB(); st.cbDraft.tags = st.cbDraft.tags.includes(d.id) ? st.cbDraft.tags.filter((x) => x !== d.id) : [...st.cbDraft.tags, d.id]; render(); return true;
    case 'cbColor': keepB(); st.cbDraft.color = d.v; render(); return true;
    case 'cbMove': {
      keepB(); const list = sortBuckets(st.cBuckets), i = list.findIndex((b) => b.id === st.cbDraft.id), j = i + Number(d.v);
      if (j < 0 || j >= list.length) return true;
      [list[i], list[j]] = [list[j], list[i]]; list.forEach((b, n) => { b.data.order = n; }); st.cbDraft.order = list[j].data.order;
      toast(`Moved ${Number(d.v) < 0 ? 'earlier' : 'later'} on My Collection.`); return true;
    }
    case 'cbSave': {
      keepB(); const x = st.cbDraft, { data, error } = cleanBucket(x, st.cBuckets.filter((b) => b.id !== x.id));
      if (error) { st.cMsg = error; render(); return true; }
      const was = st.cBuckets.find((b) => b.id === x.id);
      if (was) was.data = data; else { const id = 'cb' + Date.now(); st.cBuckets.push({ id, data }); st.cBucketId = id; }
      toast(`Saved ${data.name}.`); st.cbSearch = ''; go('collBucket'); return true;
    }
    case 'cbDelete': {
      const b = cBucket(); if (!confirm(`Delete the ${b.data.name} bucket? Everything in it stays in your collection.`)) return true;
      st.cBuckets = st.cBuckets.filter((x) => x !== b); undoBar(`Deleted the ${b.data.name} bucket.`, () => st.cBuckets.push(b)); go('coll'); return true;
    }
    case 'cTagOpen': st.cTagOpen = st.cTagOpen === d.id ? null : d.id; render(); return true;
    case 'cTagRename': {
      const t = st.cTags.find((x) => x.id === d.id), { name, error } = cleanTag(document.getElementById('cTagRename')?.value, st.cTags.filter((x) => x.id !== d.id), cContacts());
      if (error) { toast(error); return true; }
      t.data.name = name; st.cTagOpen = null; toast(`Renamed: ${name}. It changed everywhere.`); render(); return true;
    }
    case 'cTagDelete': {
      const t = st.cTags.find((x) => x.id === d.id), n = tagName(t, cContacts());
      if (!confirm(`Delete the ${n} tag? It comes off everything that has it.`)) return true;
      const out = dropTag(st.cItems, st.cBuckets, st.cTags, d.id);
      for (const x of out.items) st.cItems.find((i) => i.id === x.id).data = x.data;
      for (const x of out.buckets) st.cBuckets.find((b) => b.id === x.id).data = x.data;
      st.cTags = st.cTags.filter((x) => x.id !== d.id); st.cTagOpen = null;
      if (out.empty.length) { st.cBucketId = out.empty[0]; const b = cBucket(); st.cbDraft = { id: b.id, ...structuredClone(b.data) }; st.cMsg = `${b.data.name} has no tags now. Pick one for it.`; go('collBucketEdit'); return true; }
      toast(`Deleted the ${n} tag.`); render(); return true;
    }
  }
  return false;
}
// Merge into another tag: the dropdown on the Tags page.
function collMergePicked(from, into) {
  if (!into) return;
  const a = tagName(st.cTags.find((x) => x.id === from), cContacts()), b = tagName(st.cTags.find((x) => x.id === into), cContacts());
  if (!confirm(`Merge ${a} into ${b}? Everything tagged ${a} is tagged ${b} instead.`)) return render();
  const m = mergeTag(st.cTags, st.cBuckets, from, into);
  st.cTags.find((x) => x.id === from).data = m.tag;
  for (const x of m.buckets) st.cBuckets.find((y) => y.id === x.id).data = x.data;
  st.cTagOpen = null; toast(`Merged ${a} into ${b}.`); render();
}

// ---------- contacts (Fix 11c) and families (F1) ----------
// The screens are the app's own (screens/contactview.js); her contacts here are the sample CONTACTS,
// kept by name, read as the app's records ({ id: 'c:<name>', data }).
// The line under a contact's name in Add's Who? list, as the app's contacts.subtitle (Jen, Dec 1).
const pSub = (n, c) => (c.kind === 'Doctor' ? [c.sub, c.office] : c.kind === 'Family' ? ['Person'] : n === 'Pharmacy' ? ['Pharmacy', c.office] : ['Business', c.office || c.sub]).filter(Boolean).join(' · ');
const kindOfCP = (n, c) => (c.kind === 'Doctor' ? 'doctor' : c.kind === 'Family' ? 'person' : n === 'Pharmacy' ? 'pharmacy' : 'vendor');
function cRecP(n, c) {
  const kind = kindOfCP(n, c);
  return { id: 'c:' + n, data: { kind, name: n, specialty: kind === 'doctor' ? c.sub || '' : '', office: kind === 'vendor' ? c.office || c.sub || '' : kind === 'person' ? '' : c.office || '',
    phone: c.phone || '', canText: !!c.canText, email: c.email || '', address: { street: c.address || '', city: '', state: '', zip: '' },
    portals: c.portal ? [{ label: c.portal.label, url: c.portal.url }] : [], notes: c.notes || '', ...(kind === 'person' ? { relation: c.relation || '', kidAdult: c.kidAdult || '' } : {}) } };
}
const cRecsP = () => Object.entries(CONTACTS).map(([n, c]) => cRecP(n, c));
// Birthdays with the contact each one is, through its person (Families, the Feast, Contacts read these).
const bdayRecsP = () => linkBdays(bdRecs(), st.people);
// A Person's name, Relationship to you and Kid or adult are their person's (one place, Jen, Dec 4).
const cLinkedP = () => linkContacts(cRecsP(), st.people || []);
const contactIoP = {
  st, contacts: cLinkedP, personOf: (cid) => personOfContact(st.people, cid), choices: () => personChoices(st.people, cLinkedP()), milestonesHtml: (id) => msForB(mxP(), id), families: () => st.families, birthdays: bdayRecsP, today: () => TODAY, canEdit: () => true, viewOnly: '',
  comingHtml: (id) => st.events.filter((e) => 'c:' + e.who === id && e.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date)).map((e) => `<button class="evrow" data-go="calendar" data-sel="${e.date}"><span class="when">${esc(dayName(e.date))}<br>${esc(t12(e.time))}</span><span class="what">${esc(e.reason)}</span><span class="chev">${icon('chevron')}</span></button>`).join(''),
  async saveFamily(id, data) { id = id || 'fam' + Date.now() + Math.random().toString(36).slice(2, 5); const r = st.families.find((f) => f.id === id); if (r) r.data = data; else st.families.push({ id, data }); return id; },
  async removeFamily(id) { st.families = st.families.filter((f) => f.id !== id); },
  people: () => linkPeople(st.people || []),
  async addPersonOnly(person) { const id = newPersonIdP(); putPersonP(id, { also: [], relation: '', kidAdult: '', ...person, contactId: null }); return id; }, // someone new in People, not a contact (People P2)
  go: (screen) => go(screen), render: () => render(), toast: (t) => toast(t), undo: (t, fn) => { undoBar(t, async () => { await fn(); render(); }); render(); },
};
// The three contact lists on People (Jen, Dec 4).
S.contacts = () => shell(CONTACT_MODES.person, 'phone', contactsK(contactIoP, 'person'), 'people');
S.bizContacts = () => shell(CONTACT_MODES.biz, 'heart', contactsK(contactIoP, 'biz'), 'people');
S.families = () => shell(CONTACT_MODES.fam, 'home', contactsK(contactIoP, 'fam'), 'people');
const cListOfP = (n) => (CONTACTS[n] && kindOfCP(n, CONTACTS[n]) !== 'person' ? 'bizContacts' : 'contacts');
S.contact = () => shell(st.who, 'phone', contactK({ ...contactIoP, st: Object.assign(st, { contactId: 'c:' + st.who }) }), st.contactBackP || cListOfP(st.who));
S.contactEdit = () => shell(contactFormTitleK(contactIoP), 'phone', contactFormK(contactIoP), null);
S.family = () => shell(familyTitleK(contactIoP), 'home', familyK(contactIoP), 'families');
S.familyEdit = () => shell(familyFormTitleK(contactIoP), 'home', familyFormK(contactIoP), null);

// ---------- People (docs/PEOPLE-PLAN.md, P1, Jen, Dec 4): the app's own screens (screens/peopleview.js) ----------
const peopleIoP = {
  st, people: () => linkPeople(st.people || []), contacts: cLinkedP, bdays: () => bdayRecsP(), annivs: anRecs, families: () => st.families, today: () => TODAY, canEdit: () => true, viewOnly: '',
  goAttr: (to) => `data-go="${esc(to)}"`, contactAttr: (c) => `data-act="openContact" data-who="${esc(c?.data.name || '')}"`,
  cardHtml: (c, opts) => contactCardK(contactIoP, c, opts), milestonesHtml: (pid) => msForPersonB(mxP(), pid),
  giftsHtml: (pid) => cGiftsHtml(pid, 'person'), lentHtml: (pid) => cLentHtmlP(pid, 'person'), feast: (pid) => feastOfP(pid),
};
// The coming Feast, for a person's page.
const feastOfP = (pid) => personFeast({ friends: st.feastFriends || [], shared: st.feastShared || [], backs: st.feastBacks || [], gifts: st.feastGifts || [] }, [pid, personP(pid)?.data.contactId].filter(Boolean), feastYearNow(TODAY));
const mergePlanP = () => (st.merge?.other ? planMerge({ people: peopleIoP.people(), contacts: cLinkedP(), bdays: bdayRecsP(), annivs: anRecs(), ...linkedP() }, st.merge.id, st.merge.other, st.merge.keepBday) : null);
S.people = () => shell('People', 'phone', peopleHubPv(peopleIoP), 'more');
S.allPeople = () => shell('All people', 'list', allPeoplePv(peopleIoP), 'people');
S.person = () => shell(personTitlePv(peopleIoP), 'phone', personPagePv(peopleIoP), st.personBack || 'allPeople');
S.personEdit = () => shell(personFormTitlePv(peopleIoP), 'phone', personFormPv(peopleIoP), null);
S.personMerge = () => shell('Same person as…', 'phone', mergePv(peopleIoP, mergePlanP()), 'person');
const openPersonP = (id, back) => { st.personId = id; if (back) st.personBack = back; go('person'); };
// A person's name changed: here their contact is kept by name, so it takes the new one.
function renameContactP(cid, name) {
  const old = String(cid || '').slice(2);
  if (!CONTACTS[old] || old === name || !name) return;
  CONTACTS[name] = CONTACTS[old]; delete CONTACTS[old];
  const nid = 'c:' + name;
  for (const f of st.families) f.data.members = f.data.members.map((m) => (m === cid ? nid : m));
  for (const p of st.people || []) if (p.data.contactId === cid) p.data = { ...p.data, contactId: nid };
  if (st.who === old) st.who = name;
}
// Taps on People, as the app's (screens/people.js). True when it was one.
function peopleTapP(act, d) {
  switch (act) {
    case 'personOpen': openPersonP(d.id, st.screen === 'person' ? st.personBack : st.screen === 'allPeople' ? 'allPeople' : st.screen); return true;
    case 'personNew': st.pdraft = personDraftPv(null, 'allPeople'); st.pmsg = ''; go('personEdit'); return true;
    case 'personChange': st.pdraft = personDraftPv(personP(st.personId), 'person'); st.pmsg = ''; go('personEdit'); return true;
    case 'pKidAdult': { const x = st.pdraft; x.kidAdult = x.kidAdult === d.v ? '' : d.v; render(); return true; }
    case 'personCancel': { const back = st.pdraft?.back || 'allPeople'; st.pdraft = null; go(back); return true; }
    case 'personDup': st.pdraft = null; openPersonP(d.id, 'allPeople'); return true;
    case 'cDup': { st.cdraft = null; if (personP(d.id)) openPersonP(d.id, 'contacts'); else { st.who = String(d.id).replace(/^c:/, ''); go('contact'); } return true; }
    case 'personSave': {
      const x = st.pdraft, { person, error } = cleanPerson(x);
      if (error) { st.pmsg = error; render(); return true; }
      const was = x.id ? personP(x.id) : null, id = x.id || newPersonIdP();
      putPersonP(id, { ...(was?.data || {}), ...person, contactId: was?.data.contactId || null });
      if (was?.data.contactId) renameContactP(was.data.contactId, pName(person));
      st.pdraft = null; st.pmsg = '';
      toast(personSavedPv(pName(person), !x.id));
      openPersonP(id, x.id ? undefined : 'allPeople'); return true;
    }
    case 'personPhone': {
      const p = personP(st.personId); if (!p) return true;
      st.cdraft = { ...newDraftK(contactIoP, 'person'), first: p.data.first || '', middle: p.data.middle || '', last: p.data.last || '', also: alsoText(p.data.also), relation: p.data.relation || '', kidAdult: p.data.kidAdult || '', forPerson: p.id };
      st.cfrom = 'person'; st.msg = ''; go('contactEdit'); return true;
    }
    case 'personBday': { st.bday = { ...newBdayP('person'), ...bdayNamesP(personP(st.personId).data), pick: st.personId }; st.cMsg = ''; go('bdayEdit'); return true; }
    case 'personAnniv': st.anniv = { ...newAnnivP('person'), people: [st.personId] }; go('annivEdit'); return true;
    case 'personDelete': {
      const p = personP(st.personId); if (!p) return true;
      // Delete is there for everyone (Jen, Dec 4): someone in her contacts leaves her contacts too.
      const ck = personContact(p, cRecsP())?.data.name, cWas = ck ? CONTACTS[ck] : null;
      if (ck) delete CONTACTS[ck];
      const name = personName(st.people, cLinkedP(), p.id), plan = planDeletePerson({ bdays: bdRecs(), annivs: anRecs(), ...linkedP() }, p.id, name);
      const before = { people: [...st.people], birthdays: [...st.birthdays], anniversaries: st.anniversaries.map((a) => ({ ...a })) }, otherBack = applyOtherP(plan.puts);
      for (const a of plan.putAnnivs) st.anniversaries[Number(a.id)] = a.data;
      st.birthdays = st.birthdays.filter((b, i) => !plan.removeBdays.includes(String(i)));
      st.anniversaries = st.anniversaries.filter((a, i) => !plan.removeAnnivs.includes(String(i)));
      st.people = st.people.filter((r) => r.id !== p.id);
      undoBar(personDeletedPv(name), () => { Object.assign(st, before); if (ck) CONTACTS[ck] = cWas; otherBack(); });
      go('allPeople'); return true;
    }
    // Everything linked to them (People P2, Jen, Dec 4): a family, the Feast.
    case 'personFam': {
      const f = st.families.find((x) => x.id === d.id); if (!f || !personP(st.personId)) return true;
      setFamilyK(contactIoP, st.personId, f.id).then(() => { toast(personFamPv(personName(st.people, cLinkedP(), st.personId), f.data.name)); render(); }); return true;
    }
    case 'personFamNew': st.famDraft = { id: null, name: '', members: tickSameLast([], st.personId, st.people, st.families, null), note: '', newOne: null, back: 'person' }; st.famMsg = ''; go('familyEdit'); return true;
    case 'personFeastFriends': st.feastYear = feastOfP(st.personId).year; st.fFriend = null; st.fMsg = ''; st.fFamMsg = ''; go('feastFriends'); return true;
    case 'personFeastShared': st.feastYear = feastOfP(st.personId).year; st.fShared = null; st.fBack = null; st.fGift = null; st.fMsg = ''; go('feastShared'); return true;
    case 'personFeastAdd': {
      const pid = st.personId, name = personName(st.people, cLinkedP(), pid), year = feastOfP(pid).year, id = 'ff' + Date.now();
      if (!name) return true;
      st.feastFriends.push({ id, data: { year, personId: pid, name, site: '', note: '' } });
      undoBar(personFeastAddedPv(name, year), () => { st.feastFriends = st.feastFriends.filter((r) => r.id !== id); });
      render(); return true;
    }
    case 'personMerge': st.merge = { id: st.personId, other: '', keepBday: '' }; go('personMerge'); return true;
    case 'mergePick': Object.assign(st.merge, { other: d.id, keepBday: '' }); render(); return true;
    case 'mergeBday': st.merge.keepBday = d.id; render(); return true;
    case 'mergeCancel': st.merge = null; go('person'); return true;
    case 'mergeSave': {
      const plan = mergePlanP(); if (!plan || plan.error || plan.needBday) return true;
      const before = { people: [...st.people], birthdays: [...st.birthdays], anniversaries: [...st.anniversaries] };
      putPersonP(plan.person.id, plan.person.data);
      for (const r of plan.putBdays) st.birthdays[Number(r.id)] = bdayStored(r.data, null);
      for (const r of plan.putAnnivs) st.anniversaries[Number(r.id)] = r.data;
      st.birthdays = st.birthdays.filter((b, i) => !plan.removeBdays.includes(String(i)));
      st.people = st.people.filter((r) => !plan.removePeople.includes(r.id));
      const otherBack = applyOtherP(plan.puts, plan.removes);
      const text = mergeDonePv(peopleIoP, plan);
      st.merge = null; undoBar(text, () => { Object.assign(st, before); otherBack(); });
      openPersonP(plan.keep); return true;
    }
  }
  return false;
}

// ---------- Settings (as on her phone) ----------
S.settings = () => shell('Settings', 'gear', `<main class="screen">
  <button class="icard" data-go="paySetup">${icon('money', 28)}<div class="body"><div class="title">Pay schedule</div><div class="muted">Every 2 weeks on Friday · next ${esc(longDate(st.pay.next))}</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-act="ptoSetupFrom" data-back="settings">${icon('calendar', 28)}<div class="body"><div class="title">Time off</div><div class="muted">${esc(ptoRateText(rateOn(st.pto.setup, TODAY)))} · ${esc({ reset: 'Dec 31: resets, unused time off goes away.', cap: `Dec 31: carries over up to ${hrs(st.pto.setup.carryMax)}.`, all: 'Dec 31: all unused time off rolls over.' }[yearEndOf(st.pto.setup)])}</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-go="tz">${icon('sunset', 28)}<div class="body"><div class="title">Time zone</div><div class="muted">${esc(st.tzName || 'Eastern')}</div></div><span class="chev">${icon('chevron')}</span></button>
  <label class="stack card"><span class="label">Your first name</span><input id="myname" class="input" value="${esc(st.name)}" placeholder="For Happy Sabbath on Saturdays"></label>
  <section class="card stack"><p class="label">Home, for sunset</p><div>Zip 37363 · ${HOME.lat.toFixed(3)}, ${HOME.lng.toFixed(3)}</div><button class="btn2" data-act="locate">Use where I am now</button>
    <p class="small muted">Lifehack asks for your location only when you tap this, and never tracks you.</p></section>
  <section class="card stack"><p class="label">Stop work before sunset by</p><div class="row">${[10, 15, 20, 30, 45].map((m) => `<button class="chip" aria-pressed="${m === BUFFER}" data-act="noop">${m} min</button>`).join('')}</div></section>
  <section class="card stack"><p class="label">Syncing</p><div>Syncing</div><button class="btn2" data-go="devices">Phones and tablets</button></section>
  <button class="icard" data-go="activity">${icon('list', 28)}<div class="body"><div class="title">Activity</div><div class="muted">Every change made from a helper’s phone</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-go="reminders">${icon('bell', 28)}<div class="body"><div class="title">Reminders</div><div class="muted">${st.remindersOn ? 'On for this phone' : 'Off for this phone'}</div></div><span class="chev">${icon('chevron')}</span></button>
  <section class="card stack"><p class="label">Home screen</p>${st.onHome ? '<div>Lifehack is on your home screen.</div><p class="small muted">It opens from there with one tap, even with no signal.</p>' : '<button class="btn2" data-act="installApp">Add to home screen</button><p class="small muted">Then Lifehack opens with one tap, even with no signal. (If Chrome doesn\'t offer it, this says: In Chrome, tap the three dots at the top right, then Add to home screen.)</p>'}</section>
  <section class="card stack"><p class="label">Data use</p><div class="line"><span>December so far</span><strong>About 180 KB</strong></div><div class="line"><span>November</span><strong>About 1.1 MB</strong></div>
    <p class="small muted">What this phone sent and got while syncing, on Wi-Fi and mobile data together. Lifehack should use under 2 MB a month.</p></section>
  <section class="card stack"><p class="label">Lock Lifehack after</p><div class="row">${LOCK_CHOICES.map(([v, w]) => `<button class="chip" data-act="lockAfter" data-v="${v}" aria-pressed="${st.lockAfter === v}">${w}</button>`).join('')}</div>
    <p class="small muted">How long Lifehack stays open on this phone after you leave it. Lock Lifehack now locks it right away.</p></section>
  <section class="card stack"><p class="label">Safety</p>
    <button class="btn2" data-act="sheetTestOpen">Test my recovery sheet</button>
    <button class="btn2" data-go="sheet">Print a new recovery sheet</button>
    <button class="btn2" data-act="phoneCheck">Check this phone</button>
    <button class="btn" data-go="lock">Lock Lifehack now</button></section>
  <p class="small muted">Lifehack ${APP_VERSION}</p>
  <button class="btn2" data-act="setupStart">Prototype: see first-time setup</button>
  <button class="btn2" data-act="seeUpdate">Prototype: see the update she can't skip</button>
  <button class="btn2" data-act="askSee">Prototype: see Jen's helper link open on her phone</button>
  <button class="icard" data-go="herPhones">${icon('help', 28)}<div class="body"><div class="title">On Jen's phone: Her phones</div><div class="muted">What Jen sees, to know when something breaks</div></div><span class="chev">${icon('chevron')}</span></button>
</main>`, 'more');

// The recovery sheet (Session 1 step 4): it shows again each time she opens Lifehack until she
// taps "I printed it or wrote it down", because her old sheet stopped working when this one was made.
// First-time setup, as the app (Jen, Dec 1): Welcome, a 6-digit PIN twice, fingerprint, the
// recovery sheet, then the pay schedule and time zone.
S.welcome = () => `<main class="screen center"><h1>Welcome to Lifehack</h1>
  <p>Your day, your appointments, bills and more, in one place. Everything you add is locked so only your phones can read it.</p>
  <button class="btn main" data-act="setupPin">Set up Lifehack for the first time</button>
  <button class="btn2" data-act="setupJoin">I already use Lifehack</button></main>`;
S.pinNew = () => `<main class="screen center"><h1>${st.pinStep === 2 ? 'Enter the same PIN again' : 'Choose a 6-digit PIN'}</h1>
  <p class="muted">You'll use this if your fingerprint doesn't work.</p>
  <div class="dots">${[0, 1, 2, 3, 4, 5].map((i) => `<span class="${i < st.pin.length ? 'on' : ''}"></span>`).join('')}</div>
  <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => k ? `<button data-act="setupKey" data-k="${k}" aria-label="${k === '⌫' ? 'Delete' : k}">${k}</button>` : '<button class="blank" tabindex="-1" aria-hidden="true"></button>').join('')}</div></main>`;
S.fingerprint = () => `<main class="screen center"><h1>Open Lifehack with your fingerprint?</h1>
  <p>You'll use the same fingerprint or face you use to open your phone.</p>
  <button class="btn main" data-act="setupSheet">Yes, use my fingerprint</button>
  <button class="btn2" data-act="setupSheet">Not now, I'll use my PIN</button></main>`;
S.sheet = () => `<main class="screen"><h1>Your recovery sheet</h1>
  <div class="card stack"><p class="label">Lifehack recovery key</p>
    <div class="recovery">${'K7M2 9QXP 4RTV H8NC 2WFJ 6YBD Q3SA M5EG 7KPX R9VT 1NHC 8DJW 4ZQF'.split(' ').map((g) => `<span>${g}</span>`).join('')}</div>
    <div class="center muted small" style="border:2px dashed var(--line);border-radius:12px;padding:2.5rem 0">QR code for a new phone to scan</div>
    <p class="small center">A new phone can scan this QR code instead of typing the letters.</p>
    <p class="small">Printed ${esc(longDate(TODAY))}. If you lose every phone, this is the only way to get your money and health records back. Keep it in your file drawer, and give Jen a copy. Never read it to anyone on the phone.</p></div>
  ${st.sheetCopy ? '' : '<p class="small muted noprint">If you close Lifehack before printing, this sheet shows again the next time you open it.</p>'}
  <button class="btn main noprint" data-act="print" data-what="your recovery sheet">Print this sheet</button>
  ${st.sheetCopy ? '<button class="btn2 noprint" data-act="sheetCopyDone">Done</button>' : '<button class="btn2 noprint" data-act="sheetDone">I printed it or wrote it down</button>'}</main>`;

// Settings → Phones and tablets (review fixes, Session 2). Remove locks her information with a
// new key the removed phone doesn't have. No 24-hour wait for a helper any more (Jen, Dec 2).
// The first time on a phone that has no lock-only copy of her recovery sheet's key, Remove asks
// her to scan the sheet once (removeSheet). Sample phones.
S.devices = () => shell('Phones and tablets', 'phone', `<main class="screen">
  <section class="card">${st.devices.map((d) => `<div class="device">${icon('phone', 28)}<div class="body"><div class="title">${esc(d.name)}</div>
    <div class="muted">${d.helper ? 'Helper' : 'Yours'} · ${esc(d.me ? 'This phone' : d.seen)}</div></div>
    ${d.me ? '' : `<button class="btn2" data-act="devRemove" data-id="${d.id}">Remove</button>`}</div>`).join('')}</section>
  <button class="btn main" data-go="addDevice">Add a phone or tablet</button></main>`, 'settings');
// Add a phone or tablet, Test my recovery sheet and Time zone: the app's own screens (Jen, Dec 1).
S.addDevice = () => shell('Add a phone or tablet', 'phone', `<main class="screen"><h2>Whose is it?</h2>
  <button class="icard" data-act="invite" data-kind="owner">${icon('phone', 28)}<div class="body"><div class="title">Mine</div><div class="muted">Another phone or a tablet of yours</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-act="invite" data-kind="helper">${icon('help', 28)}<div class="body"><div class="title">A helper's phone, like Jen's</div><div class="muted">It can see your information as soon as you say Yes. You can remove it any time.</div></div><span class="chev">${icon('chevron')}</span></button>
    <p class="small muted">Or Jen can send you a link from her phone, and you just tap Accept.</p>
  </main>`, 'devices');
// A helper asks from their own phone (Jen, Dec 2): Jen's phone makes a link and texts it to her;
// her phone opens it and she taps Accept. Sample link.
const ASK_LINK = 'https://lifehack.immotus.app/#help=K7M29QXP.f3Qa8LwZ0pYc1RtE';
S.join = () => `<main class="screen"><h1>Bring Lifehack to this phone</h1>
  <p>Your information comes back from your other phone or your recovery sheet. You'll choose a PIN for this phone after.</p>
  <button class="icard" data-act="go" data-to="joinCode">${icon('phone', 28)}<div class="body"><div class="title">My other phone is here</div><div class="muted">It shows a code. Type it here, or scan its QR code.</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-act="go" data-to="restoreSheet">${icon('shield', 28)}<div class="body"><div class="title">Use my recovery sheet</div><div class="muted">If you don't have your other phone, or it was lost or reset.</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="icard" data-go="askStart">${icon('help', 28)}<div class="body"><div class="title">I'm her helper</div><div class="muted">Text her a link from this phone. She taps Accept.</div></div><span class="chev">${icon('chevron')}</span></button>
  <button class="btn2" data-go="welcome">Back</button></main>`;
S.askStart = () => `<main class="screen"><h1>Ask to be her helper</h1>
  <p>Lifehack makes a link for you to text her. She taps it, then taps <strong>Accept</strong>. Nothing to type on her phone.</p>
  <label class="stack card"><span class="label">Your first name</span><input id="askName" class="input" autocomplete="given-name" maxlength="40" placeholder="For example Jen" value="${esc(st.askName || '')}"></label>
  <button class="btn main" data-act="askMake">Make my link</button>
  <button class="btn2" data-go="join">Back</button></main>`;
S.askWait = () => `<main class="screen"><h1>Send her your request</h1>
  <section class="card stack"><p>Text this link to her. When she taps it, Lifehack opens on her phone and she taps <strong>Accept</strong>.</p>
    <div class="note small" style="margin:0;overflow-wrap:anywhere">${esc(ASK_LINK)}</div>
    <p class="small muted">Works for 3 days. Waiting for her to tap Accept… This screen moves on by itself.</p></section>
  <button class="btn main" data-act="askSend">Send it to her</button>
  <button class="btn2" data-act="askCopy">Copy the link</button>
  <button class="btn2" data-act="pairCancel">Cancel</button></main>`;
S.helpAccept = () => shell('A helper', 'help', `<main class="screen">
  <section class="card stack"><h2 style="margin:0">${esc(st.askWho)} wants to be your helper</h2>
    <p>It can see your information, so it can help you. It changes things only when the helper taps <strong>Make changes</strong>, and every change shows in your <strong>Activity</strong>. You can remove it any time in <strong>Phones and tablets</strong>.</p></section>
  <section class="note stack"><strong>Only tap Accept if Jen sent you this link.</strong>
    <span>Never for someone who called you or a message you weren't expecting.</span></section>
  <button class="btn main" data-act="helpAccept">Accept</button>
  <button class="btn2" data-act="helpDecline">No thanks</button></main>`, 'today');
S.approved = () => shell('Added', 'phone', `<main class="screen"><section class="card stack">
    <p><strong>${esc(st.askWho)}</strong> is added. It's finishing setting up now.</p>
    <p class="small muted">You can remove it any time in <strong>Phones and tablets</strong>.</p></section>
  <button class="btn main" data-act="devices">Done</button></main>`, null);
S.invite = () => shell('Add a phone or tablet', 'phone', `<main class="screen">
  <section class="card stack"><p class="label">On the other phone</p>
    <p>Scan this QR code using its camera or a dedicated QR app, and tap the link. Or open Chrome, go to <strong>lifehack.immotus.app</strong>, tap <strong>I already use Lifehack</strong>, then <strong>My other phone is here</strong>, and type the code.</p>
    <div class="center muted small" style="border:2px dashed var(--line);border-radius:12px;padding:2.5rem 0">QR code for the other phone</div>
    <div class="bigcode">K7M2 9QXP</div>
    <p class="small muted">Works once, for 15 minutes. Waiting for the other phone…</p></section>
  <button class="btn2" data-go="devices">Cancel</button></main>`, 'devices');
// Her sheet may be only a file on her phone, never printed (Jen, Dec 1): it opens from this phone's
// files or from another device's screen; once it works she's offered a printed copy of the same
// sheet. Can't find it: a new sheet.
const sheetBox = () => `<textarea id="rk" class="input" rows="4" style="min-height:7rem;padding:0.6rem" autocapitalize="characters" spellcheck="false" aria-label="Recovery key"></textarea>
  <button class="btn2" data-act="scan" data-for="rk">Scan the QR code on my sheet</button>
  <button class="btn2" data-act="sheetFile">Open my sheet saved on this phone</button>
  <p class="small muted">Saved on another phone or a computer? Open it there, and scan its QR code with this phone.</p>`;
S.testSheet = () => shell('Test my recovery sheet', 'shield', st.sheetWorks ? `<main class="screen"><section class="card stack"><p class="ok" style="margin:0"><strong>Your sheet works.</strong></p>
    <p>Print a copy for your file drawer, and give Jen a copy. A sheet saved only on this phone is lost if the phone is.</p>
    <p class="small muted">It's the same sheet, so the one you saved still works.</p></section>
    <button class="btn main" data-act="sheetCopy">Print this sheet</button>
    <button class="btn2" data-go="settings">Done</button></main>`
  : `<main class="screen"><p>This checks that your sheet still opens Lifehack. It doesn't change anything.</p>
  ${sheetBox()}
  <button class="btn main" data-act="testSheet">Test my sheet</button>
  <p class="small muted">Can't find your sheet? Print a new one. Your old sheet stops working.</p>
  <button class="btn2" data-act="newRecovery">Print a new recovery sheet</button></main>`, 'settings');
S.tz = () => {
  const now = (tz) => new Date().toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  return shell('Time zone', 'gear', `<main class="screen">
  <p>Lifehack uses it for today's date, sunset, and when reminders arrive.</p>
  <div class="stack tzlist">${SETUP_ZONES.map(([z, l]) => `<button class="chip" data-act="setTz" data-l="${esc(l)}" aria-pressed="${l === (st.tzName || 'Eastern')}" style="display:flex;justify-content:space-between;align-items:center;text-align:left"><span>${esc(l)}${z === HOME.timeZone ? ' <span class="muted small">(this phone)</span>' : ''}</span><span>${esc(now(z))}</span></button>`).join('')}</div>
  </main>`, 'settings');
};
S.removeSheet = () => {
  const d = st.devices.find((x) => x.id === st.removing);
  return shell('Remove a phone', 'phone', `<main class="screen"><h2>Scan your recovery sheet once</h2>
    <p>Removing ${esc(d.name)} locks your information with a new key. Your recovery sheet has to open the new key too, so scan it now. You only do this once.</p>
    ${sheetBox()}
    <button class="btn main" data-act="removeSheetGo">Remove ${esc(d.name)}</button>
    <button class="btn2" data-go="devices">Cancel</button></main>`, 'devices');
};
S.rekeying = () => `<main class="screen center" style="min-height:100dvh"><p class="big">Lifehack</p><p>Locking your information with a new key…</p></main>`;
function removeDevice(d) {
  go('rekeying');
  setTimeout(() => { st.devices = st.devices.filter((x) => x !== d); st.sheetLock = true; go('devices'); toast('Removed. Your recovery sheet still works.'); }, 1400);
}

S.reminders = () => shell('Reminders', 'bell', `<main class="screen">
  <section class="card stack"><p class="label">This phone</p><div class="big" style="font-size:var(--text-lg)">${st.remindersOn ? 'Reminders are on' : 'Reminders are off'}</div>
    <p class="muted">${st.remindersOn ? 'This phone shows a reminder before each item that has one, even when Lifehack is closed.' : 'Turn them on to get a reminder before appointments, even when Lifehack is closed.'}</p>
    ${st.remindersOn ? '<button class="btn main" data-act="remindTest">Send me a test reminder</button><button class="btn2" data-act="remindToggle">Turn off on this phone</button>' : '<button class="btn main" data-act="remindToggle">Turn on reminders</button>'}</section>
  <section class="card"><div class="line"><span>Reminders waiting</span><strong>4</strong></div><div class="line"><span>Next one</span><strong>${esc(shortDate('2026-12-06'))}, 8:00 am</strong></div></section>
  ${svcRemindHtml(feastIo)}
  <p class="small muted">Reminders say only the kind of item and the time, like "Appointment today at 10:30 am" or "A refill is coming up", because they pass through Lifehack's server. Open Lifehack to see the rest.</p></main>`, 'settings');

// Settings → Activity: changes made from a helper's phone (Fix 7). Sample entries.
S.activity = () => shell('Activity', 'list', `<main class="screen">
  <p>Every change made from a helper's phone, like Jen's, in the last 90 days. Changes you make yourself aren't listed.</p>
  <section class="card">${[['Added the calendar item “Dr. Nguyen eye exam”', '12/01/2026, 7:12 pm'], ['Changed the medicine “Fish oil 1000 mg”', '12/01/2026, 7:05 pm'], ['Added the contact “Walgreens”', '11/29/2026, 4:40 pm']]
    .map(([w, t]) => `<div class="kv"><span>${esc(w)}<br><span class="muted small">by Jen · ${esc(t)}</span></span></div>`).join('')}</section>
  <p class="small muted">Looking at your information isn't listed, only changes. A helper phone opens looking only, so it doesn't change things by accident.</p></main>`, 'settings');

// What the helper's phone shows (Fix 19). Sample numbers.
S.herPhones = () => shell('Her phones', 'phone', `${st.helperEditing ? `<div class="helperbar on"><span>Making changes for her. Each one shows in her Activity.</span><button class="btn2" data-act="editMode">Done</button></div>` : `<div class="helperbar"><span>Looking only</span><button class="btn2" data-act="editMode">Make changes</button></div>`}<main class="screen">
  <section class="note small" style="margin:0">This is <strong>Jen's</strong> phone's view. Jen's phone opens looking only (the bar above); <strong>Make changes</strong> lets Jen add or change anything for her. Jen also gets an alert when she taps <strong>Help</strong>, if her phone hasn't synced in 2 days, or if a reminder didn't reach it. If a change on her phone can't sync (too big, or one it can't open yet), it's named here under <strong>Not syncing from this phone</strong>, and everything else keeps syncing.</section>
  <section class="card stack"><div class="row" style="align-items:center;flex-wrap:nowrap">${icon('phone', 28)}<h2 style="margin:0;flex:1">Samsung Galaxy S26 FE</h2></div>
    <div class="line"><span>Last synced</span><strong>${esc(shortDate(TODAY))}, 7:42 am</strong></div>
    <div class="line"><span>Lifehack version</span><strong>0.9.0</strong></div>
    <div class="line"><span>Reminders</span><strong>On</strong></div>
    <div><p class="label" style="margin-top:0.4rem">Problems on this phone</p><p class="muted small" style="margin:0">None.</p></div></section>
  <section class="card"><p class="label">Her outstanding checks</p>${registerOf(st.checks, TODAY).open.map((c) => `<div class="kv"><span>${esc(checkTitle(c.data))}<div class="muted small">Written ${esc(lineDay(c.data.written))}</div></span><span class="money">${usd2(c.data.amount)}</span></div>`).join('') || '<p class="muted small" style="margin:0">None.</p>'}
    <p class="muted small" style="margin:0">On Jen's phone this is a Her checks tile on Money. Jen's phone never sees her balances, so it shows the list only; her own phones take these off what she can spend.</p></section>
  <section class="card"><p class="label">When she asked for help</p><div class="line"><span>${esc(shortDate(TODAY))}, 9:14 am · Medications</span><strong>Reached you</strong></div></section>
  <section class="card"><p class="label">Her reminders</p><div class="line"><span>Waiting to send</span><strong>4</strong></div><div class="line"><span>Sent in the last 7 days</span><strong>6</strong></div><div class="line"><span>Didn't arrive, last 7 days</span><strong>0</strong></div></section>
  <section class="card"><p class="label">Holy days</p><p class="small" style="margin:0">Lifehack has COGWA's published dates through ${PUBLISHED_THROUGH}. Later years are worked out and marked "estimated". When COGWA publishes ${PUBLISHED_THROUGH + 1}, ask Claude to copy them in.</p></section>
</main>`, 'settings');

const PARENT = { own: 'more', collGift: 'more', collGL: 'more', medEdit: 'health', healthSetup: 'health', evEdit: 'calendar', addDevice: 'more', invite: 'more', testSheet: 'more', tz: 'more', devices: 'more', car: 'more', carAbout: 'more', carEdit: 'more', carHistory: 'more', carSpent: 'more', carSvc: 'more', carRem: 'more', carRemEdit: 'more', carBills: 'more', payEdit: 'more', atm: 'more', collWish: 'more', collScan: 'more', bday: 'more', bdayEdit: 'more', anniv: 'more', annivEdit: 'more', coll: 'more', collBucket: 'more', collItem: 'more', collPhotos: 'more', collBucketEdit: 'more', collTags: 'more', collPrint: 'more', collImport: 'more', collSnap: 'more', labAdd: 'health', labDoc: 'health', procEdit: 'health', expAdd: 'calendar', spending: 'more', receipt: 'more', bible: 'more', bibleBooks: 'more', bibleBook: 'more', studyList: 'more', studySermons: 'more', studyClasses: 'more', studyPlan: 'more', studyBatch: 'more', studyFi: 'more', studyFiCourse: 'more', studyHistory: 'more', bibleProgress: 'more', studyPrint: 'more', studyBooklet: 'more', studyEdit: 'more', studyPick: 'more', studySpeaker: 'more', studyCong: 'more', studySpeakers: 'more', studyQuizzes: 'more', studyQuiz: 'more', studyQuizPast: 'more', studyQuizPick: 'more', studyQuizPrint: 'more', studyQuizPrintout: 'more', studyQuizPaper: 'more', studyQuizPaperOut: 'more', studyQuizEnter: 'more', food: 'more', gItem: 'more', gStore: 'more', gAddStore: 'more', recipe: 'more', recipeList: 'more', recipeAdd: 'more', contacts: 'more', contact: 'more', contactEdit: 'more', family: 'more', familyEdit: 'more', settings: 'more', reminders: 'more', herPhones: 'more', activity: 'more', work: 'more', timeoff: 'more', ptoSetup: 'more', ptoAdd: 'more', money: 'more', bills: 'more', payoff: 'more', whichCard: 'more', nextPeriod: 'more', balances: 'more', envPage: 'more', envMove: 'more', envCount: 'more', envLine: 'more', ckAdd: 'more', ckPage: 'more', checks: 'more', tithes: 'more', titheExp: 'more', titheHistory: 'more', tithePlan: 'more', feastPlan: 'more', titheAmt: 'more', catEdit: 'more', birthdays: 'more', desserts: 'more', paycheck: 'more', billPay: 'more', billEdit: 'more', cardEdit: 'more', txPick: 'more', paySetup: 'more', reading: 'health', preset: 'more', workBreaks: 'more', workWeek: 'more', workSun: 'more', workPresets: 'more' };
function render() {
  st.parent = PARENT[st.screen];
  const focusKey = document.activeElement?.dataset?.act;
  root.innerHTML = (S[st.screen] || S.today)() + (st.mustUpdate && st.screen !== 'updating' ? updatePopup() : '');
  if (st.undo) root.insertAdjacentHTML('beforeend', `<div class="undo" role="status"><span>${esc(st.undo.text)}</span><button data-act="undo">Undo</button></div>`);
  if (focusKey === 'pad') root.querySelector('[data-act="pad"]')?.focus({ preventScroll: true });
  // Her phone's Back button (Jen, Dec 2), as the app: while she's in, one extra history step
  // brings Back here; locked, it's taken away so Back leaves, as before.
  if (st.screen === 'lock' || st.locked) { if (history.state?.lhBack) history.back(); }
  else if (!history.state?.lhBack) history.pushState({ lhBack: 1 }, '');
}
window.addEventListener('popstate', () => {
  if (st.screen === 'lock' || st.locked) return;
  backTap(root, st.screen)?.click();
  if (!history.state?.lhBack) history.pushState({ lhBack: 1 }, '');
});

root.addEventListener('input', (e) => {
  if (studyInput(e, studyIo)) return;
  if (quizInput(e, studyIo)) return;
  if (carInput(e, carIo)) return;
  if (feastInput(e, feastIo)) return;
  if (contactViewInput(e, contactIoP)) return;
  if (hvInput(e, hvIoP)) return;
  if (buyInput(e, buyIo)) return;
  if (wcInput(e, wcIoP)) return;
  if (e.target.dataset.kf && st.kdraft && e.target.tagName !== 'SELECT') { st.kdraft[e.target.dataset.kf] = e.target.value; return; }
  if (e.target.id === 'myname') { st.name = e.target.value.trim(); return; }
  if (['bpOn', 'tcOn', 'tcCkOn', 'tMoveOn', 'texpOn', 'readDate', 'readTime'].includes(e.target.id)) { st[e.target.id] = e.target.value; return; }
  // People: Find someone, and a person's form (as the app's screens/people.js).
  if (e.target.id === 'ppSearch') { st.ppSearch = e.target.value; const el = document.getElementById('pplist'); if (el) el.innerHTML = allRowsPv(peopleIoP, e.target.value); return; }
  if (e.target.dataset.pf && st.pdraft && e.target.tagName !== 'SELECT') {
    personFieldPv(peopleIoP, e.target.dataset.pf, e.target.value);
    if (['first', 'middle', 'last'].includes(e.target.dataset.pf)) { const el = document.getElementById('ppDup'); if (el) el.innerHTML = personDupPv(peopleIoP); }
    return;
  }
  if (e.target.id === 'msSearch') { st.msSearch = e.target.value; const el = document.getElementById('mslist'); if (el) el.innerHTML = msRowsB(mxP(), st.msFilter, st.msSearch); return; }
  if (e.target.dataset.nf && st.anniv && e.target.type !== 'date') { st.anniv[e.target.dataset.nf] = e.target.value; if (e.target.dataset.nf === 'newName') { const box = document.getElementById('annivDup'); if (box) box.innerHTML = annivDupB(st.anniv, annivPeopleP()); } return; }
  if (e.target.dataset.yf && st.bday && e.target.type !== 'date') { st.bday[e.target.dataset.yf] = e.target.value; if (['first', 'middle', 'last'].includes(e.target.dataset.yf)) { const box = document.getElementById('bdayWho'); if (box) box.innerHTML = bdayWhoP(); } return; }
  if (e.target.id === 'cImportText' && st.cImp) { st.cImp.text = e.target.value; return; }
  if (e.target.id === 'cScanFind') { st.cScanFind = e.target.value; const box = document.getElementById('cScanFound'); if (box) box.innerHTML = cvScanFoundHtml(st.cScanFind, cScanFound(), true); return; }
  if (e.target.id === 'cWhoGiven' || e.target.id === 'cWhoLent') { const w = e.target.id === 'cWhoLent' ? 'lent' : 'given'; st.cWhoQ = { ...(st.cWhoQ || {}), [w]: e.target.value }; const box = document.getElementById(e.target.id + 'List'); if (box) box.innerHTML = cWhoListP(w); return; }
  if (e.target.id === 'cGiftFind') { st.cGiftQ = e.target.value; const box = document.getElementById('cGiftList'); if (box) box.innerHTML = cGiftRowsP(); return; }
  if (e.target.id === 'cSearch') { st.cSearch = e.target.value; const box = document.getElementById('cFound'); if (box) box.innerHTML = cFound(); return; }
  if (e.target.id === 'cbSearch') { st.cbSearch = e.target.value; const pos = e.target.selectionStart; render(); const el = document.getElementById('cbSearch'); el.focus(); el.setSelectionRange(pos, pos); return; }
  if (e.target.id === 'cTagText') { st.cTagText = e.target.value; const box = document.getElementById('cTagSug'); if (box) box.innerHTML = cTagSug(st.cTagNew); return; }
  if (e.target.id === 'bankGroupName') { st.bankGroupText = e.target.value; return; }
  if (e.target.id === 'tcDue') { st.tcDue = e.target.value; return; }
  if (e.target.dataset.atmf && st.atm) { st.atm.amounts[e.target.dataset.atmf] = e.target.value; const box = document.getElementById('atmRest'); if (box) box.innerHTML = atmRestP(); return; }
  if (e.target.id === 'atmNote' && st.atm) { st.atm.note = e.target.value; return; }
  if (e.target.id === 'peOn') { st.peOn = e.target.value; return; } // Tithes calculator: her own tithe due
  if (e.target.id === 'bankLimit') { st.bankLimitText = e.target.value; return; }
  if (e.target.id === 'labSearch' && st.labAdd) { st.labAdd.search = e.target.value; const box = document.getElementById('labFound'); if (box) box.innerHTML = labFound(); return; }
  if (e.target.id === 'gItem') { st.gText = e.target.value; const box = document.getElementById('gSuggest'); if (box) box.innerHTML = gSuggestHtml(); return; }
  if (e.target.id === 'rUrl' && st.rDraft) { st.rDraft.url = e.target.value; return; }
  if (e.target.dataset.rf && st.rDraft) { st.rDraft[e.target.dataset.rf] = e.target.value; return; }
  if (e.target.id === 'rSearch') { st.rSearch = e.target.value; const pos = e.target.selectionStart; render(); const el = document.getElementById('rSearch'); el.focus(); el.setSelectionRange(pos, pos); }
});

// ---------- actions ----------
const addTap = () => { st.add.taps = (st.add.taps || 0) + 1; };
holdFolds(root, () => st.screen);
root.addEventListener('click', (e) => {
  // The app's real links (Call, Text, Email, Directions, her websites): here they say what the app does.
  const ln = e.target.closest('a[href]');
  if (ln && !st.mustUpdate) {
    const h = ln.getAttribute('href');
    const say = h.startsWith('tel:') ? `In the app, this opens your dialer with ${h.slice(4)}.` : h.startsWith('sms:') ? `In the app, this opens Messages to ${h.slice(4)}.` : h.startsWith('mailto:') ? `In the app, this opens your email to ${decodeURIComponent(h.slice(7))}.`
      : /google\.com\/maps/.test(h) ? `In the app, this opens Google Maps to ${decodeURIComponent((h.split('query=')[1] || '').replace(/\+/g, ' '))}.` : /^https:/.test(h) ? `In the app, this opens ${new URL(h).hostname} in Chrome. Your passwords stay in your password manager.` : '';
    if (say) { e.preventDefault(); return toast(say); }
  }
  // Only Update now, until the new version is in (Jen, Dec 1).
  if (st.mustUpdate && !e.target.closest('[data-act="appUpdate"]')) return;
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
  if (titheAct(d.act, d)) return;
  if (studyTapNames.includes(d.act)) { studyAct(d.act, d, studyIo); return; }
  if (quizTapNames.includes(d.act)) { quizAct(d.act, d, studyIo); return; }
  if (carTapNames.includes(d.act)) { carAct(d.act, d, carIo); return; }
  if (feastTapNames.includes(d.act)) { feastAct(d.act, d, feastIo); return; }
  if (feastMoneyTapNames.includes(d.act)) { feastMoneyAct(d.act, d, feastIo); return; }
  if (plannerTapNames.includes(d.act)) { plannerAct(d.act, d, feastIo); return; }
  if (svcTapNames.includes(d.act)) { svcAct(d.act, d, feastIo); return; }
  if (journalTapNames.includes(d.act)) { journalAct(d.act, d, feastIo); return; }
  if (contactViewTaps.includes(d.act)) { contactViewAct(d.act, d, contactIoP); return; }
  if (hvTapNames.includes(d.act)) { hvAct(d.act, d, hvIoP); return; }
  if (buyTapNames.includes(d.act)) { buyAct(d.act, d, buyIo); return; }
  if (wcTapNames.includes(d.act)) { wcAct(d.act, d, wcIoP); return; }
  if (collAct(d.act, d)) return;
  if (peopleTapP(d.act, d)) return;
  switch (d.act) {
    case 'go': if (d.to === 'joinCode' || d.to === 'restoreSheet') return toast('In the app: bring Lifehack from your other phone with its code, or from your recovery sheet.');
      return go(d.to); // a shared screen's data-act="go" (collview.js)
    case 'unlock': return go(st.firstRun ? st.setupAt : 'today', { locked: false });
    case 'lockAfter': st.lockAfter = lockChoice(d.v === 'day' ? 'day' : Number(d.v)); return render();
    case 'setupStart': st.pin = ''; st.pinStep = 1; return go('welcome', { locked: false, firstRun: true, setupAt: 'welcome' });
    case 'setupPin': st.pin = ''; st.pinStep = 1; return go('pinNew');
    case 'setupJoin': return go('join');
    case 'askMake': st.askName = document.getElementById('askName')?.value || ''; return go('askWait');
    case 'askSend': return toast('In the app this opens your phone\'s Share menu (or Messages), with the link in a text for her.');
    case 'askCopy': return toast('Copied.');
    case 'pairCancel': return go('welcome');
    case 'devices': return go('devices');
    case 'askSee': return go('helpAccept', { locked: false, firstRun: false, setupAt: null, askWho: "Jen's phone" });
    case 'helpAccept': if (!st.devices.some((x) => x.name === st.askWho && x.id === 'd5')) st.devices.push({ id: 'd5', name: st.askWho, helper: true, seen: 'Not synced yet' }); return go('approved');
    case 'helpDecline': toast('Not added.'); return go('today');
    case 'setupKey': { if (d.k === '⌫') st.pin = st.pin.slice(0, -1); else st.pin += d.k; if (st.pin.length === 6) { st.pin = ''; if (st.pinStep === 1) { st.pinStep = 2; return render(); } return go('fingerprint'); } return render(); }
    case 'setupSheet': st.sheetFirst = true; return go('sheet');
    case 'sheetDone': if (st.sheetFirst) { st.sheetFirst = false; return go('setupPay', { setupAt: 'setupPay', payPick: null, payBack: 0 }); } return go('settings');
    case 'setupDemo': return go('setupPay', { locked: false, firstRun: true, setupAt: 'setupPay', payPick: null, payBack: 0 });
    case 'setupPayNext': return go('setupTz', { setupAt: 'setupTz' });
    case 'setupClose': toast('Closed. Unlock to open Lifehack again.'); return go('lock', { locked: true });
    case 'setupTz': st.firstRun = false; st.setupAt = null; toast(`Time zone: ${d.l}.`); return go('today');
    case 'help': return toast(`Sent. Jen will get a message: you asked for help on ${st.screen === 'health' ? HV_TAB_WORDS[st.htab] : document.querySelector('.bar h1')?.textContent || 'Today'}.`);
    case 'medAdd': st.medI = null; return go('medEdit');
    case 'medChange': st.medI = Number(d.i); return go('medEdit');
    case 'medSaveP': toast(d.del ? 'Deleted.' : 'Saved.'); return go(d.to || 'health');
    case 'medFold': { const o = new Set(st.medOpen || []), i = Number(d.i); if (o.has(i)) o.delete(i); else o.add(i); st.medOpen = [...o]; return render(); }
    case 'rNotesSave': { const r = recipeById(st.recipeId); if (r) r.data.notes = document.getElementById('rNotes').value.trim(); return toast('Saved your notes.'); }
    case 'locate': return toast('Home set to where you are now.');
    case 'phoneCheck': return toast('In the app, this opens the phone check page, which tests this phone and copies the results to send to Jen.');
    case 'invite': return go('invite');
    case 'testSheet': return go('testSheet', { sheetWorks: true, sheetLock: true });
    case 'sheetTestOpen': return go('testSheet', { sheetWorks: false });
    case 'scan': return toast('In the app the camera opens and reads the QR code on your sheet.');
    case 'sheetFile': return toast("In the app this opens your phone's files. Pick the PDF or picture of your sheet, and Lifehack reads it.");
    case 'sheetCopy': return go('sheet', { sheetCopy: true });
    case 'sheetCopyDone': return go('settings', { sheetCopy: false, sheetWorks: false });
    case 'newRecovery': if (!confirm('Printing a new sheet makes your old sheet stop working. Continue?')) return; return go('sheet', { sheetCopy: false, sheetLock: true });
    case 'setTz': st.tzName = d.l; toast(`Time zone: ${d.l}.`); return go('settings');
    case 'setupMulti': return toast('In Settings → Pay schedule you can see the accounts it goes to.');
    case 'labAttach': return toast('In the app this picks the PDF or takes a photo. It’s kept with these results.');
    case 'lockSheet': return go('recoverEnter');
    case 'recover': return go(st.firstRun ? st.setupAt : 'today', { locked: false });
    case 'dessertDeliveryDelete': { const x = st.deliveries.splice(Number(d.i), 1)[0]; undoBar(`Deleted ${x.d.toLowerCase()} on ${shortDate(x.date)}.`, () => { st.deliveries.splice(Number(d.i), 0, x); }); return render(); }
    case 'kPromoP': st.kdraft[d.k] = d.v; return render();
    case 'rdgMore': st.rdgMore = !st.rdgMore; return render();
    case 'sgTip': st.sgTip = st.sgTip === d.k ? null : d.k; return render();
    case 'sugarNumbers': return go('healthSetup');
    case 'editMode': st.helperEditing = !st.helperEditing; return render();
    case 'devRemove': {
      const dv = st.devices.find((x) => x.id === d.id);
      if (!confirm(`Remove ${dv.name}? It stops syncing, and anything you add from now on is locked with a new key it doesn't have.`)) return;
      if (!st.sheetLock) return go('removeSheet', { removing: dv.id });
      return removeDevice(dv);
    }
    case 'removeSheetGo': return removeDevice(st.devices.find((x) => x.id === st.removing));
    case 'soon': return toast(`${d.what} is planned for a later version.`);
    case 'pickDay': st.sel = d.d; render(); document.getElementById('dayList')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
    case 'noop': return;
    case 'comingToggle': st.comingOpen = !st.comingOpen; return render();
    case 'gStoresFold': st.gStoresOpen = !st.gStoresOpen; return render();
    case 'payPick': st.payPick = d.d; return render();
    case 'payBack': st.payBack = Math.max(0, (st.payBack || 0) + Number(d.d)); return render();
    case 'dayFlip': TODAY = TODAY === FRIDAY ? addDays(FRIDAY, 1) : FRIDAY; st.sel = TODAY; return render();
    case 'pinMode': st.pinMode = !!d.on; st.pin = ''; return render();
    case 'pinKey': { if (d.k === '⌫') st.pin = st.pin.slice(0, -1); else st.pin += d.k; if (st.pin.length === 6) { st.pinMode = false; st.pin = ''; return go(st.firstRun ? st.setupAt : 'today', { locked: false }); } return render(); }
    case 'winterAnswer': st.winterAsked = true; if (d.v === 'yes') { st.winterFridays = true; undoBar('Winter Fridays are on.', () => { st.winterFridays = false; st.winterAsked = false; }); } return render();
    case 'foodTab': st.foodTab = d.t; return render();
    case 'gAdd': {
      const out = addToList(st.gItems, { name: document.getElementById('gItem')?.value });
      if (out.error) return toast(out.error);
      if (out.already) return toast(`${out.already.data.name} is already on your list.`);
      putG(out.id, out.data); st.gText = ''; return render();
    }
    case 'gSuggest':
    case 'gAgain': {
      const r = st.gItems.find((x) => x.id === d.id);
      const out = addToList(st.gItems, { name: r.data.name, qty: r.data.qty, note: r.data.note });
      if (out.data) putG(out.id, out.data);
      st.gText = ''; return render();
    }
    case 'gItemOpen': return go('gItem', { gItemId: d.id });
    case 'gItemSave': { const r = st.gItems.find((x) => x.id === st.gItemId); r.data = { ...r.data, qty: document.getElementById('gQty').value.trim().slice(0, 30), note: document.getElementById('gNote').value.trim().slice(0, 80) }; return go('food'); }
    case 'gItemRemove': { const r = st.gItems.find((x) => x.id === st.gItemId), before = r.data; r.data = cleared(before); undoBar(`Took ${before.name} off the list.`, () => { r.data = before; }); return go('food'); }
    case 'gCheck': {
      const r = st.gItems.find((x) => x.id === d.id), before = r.data;
      if (before.status === 'got') { r.data = uncheck(before); return render(); }
      r.data = checkOff(before, Date.now(), TODAY);
      undoBar(`Got ${before.name}.`, () => { r.data = before; });
      return render();
    }
    case 'gClear': { const was = st.gItems.map((r) => ({ r, data: r.data })); for (const r of st.gItems) if (r.data.status === 'got') r.data = cleared(r.data); undoBar('Cleared what you got.', () => was.forEach((w) => { w.r.data = w.data; })); return render(); }
    case 'gStoreOpen': return go('gStore', { gStoreId: d.c });
    case 'gRule': st.gStores = setRule(st.gStores, st.gStoreId, d.r); return render();
    case 'gUsual': { const out = makeUsual(st.gStores, st.gStoreId); if (out.error) return toast(out.error); st.gStores = out.stores; toast(`${chainName(st.gStoreId)} is now your usual store.`); return render(); }
    case 'gStoreRemove': { const before = st.gStores, name = chainName(st.gStoreId); st.gStores = removeStore(st.gStores, st.gStoreId); undoBar(`Removed ${name}.`, () => { st.gStores = before; }); return go('food'); }
    case 'gAddStoreOpen': return go('gAddStore');
    case 'gStoreAdd': { const out = addStore(st.gStores, d.c); if (out.error) return toast(out.error); st.gStores = out.stores; toast(`Added ${chainName(d.c)}. Its deals come with the next search.`); return go('food'); }
    case 'gSearch': if (st.gSearched) toast('Checked your list against this week\'s deals again.'); st.gSearched = true; return render();
    case 'gFewer': st.gFewer = !st.gFewer; return render();
    case 'recipe': return go('recipe', { recipeId: d.id });
    case 'rToList': { const r = recipeById(st.recipeId); st.rPicked = r.data.ingredients.map((_, i) => i); return go('recipeList'); }
    case 'rPick': { const i = Number(d.i); st.rPicked = st.rPicked.includes(i) ? st.rPicked.filter((x) => x !== i) : [...st.rPicked, i]; return render(); }
    case 'rListSave': {
      const r = recipeById(st.recipeId), add = ingredientsToAdd(r.data, st.rPicked, gList().map((x) => x.data.name));
      for (const a of add) { const out = addToList(st.gItems, { ...a, fromRecipeId: r.id }); if (out.data) putG(out.id, out.data); }
      toast(`Added ${add.length} to your list.`); st.foodTab = 'groc'; return go('food');
    }
    case 'rAdd': return go('recipeAdd', { rDraft: { mode: d.m, read: d.m === 'type', url: '', title: '', ingredients: '', steps: '', servings: '', time: '', tags: '', photoOnly: false, msg: '' } });
    case 'rRead': {
      const x = st.rDraft;
      if (!/^https?:\/\/[^\s.]+\.[^\s]+/.test(x.url.trim())) { x.msg = 'Paste the whole address, starting with https://'; return render(); }
      if (!/lemon/.test(x.url)) { x.msg = "Couldn't read a recipe on that page. Type it in, or take a photo."; return render(); }
      Object.assign(x, { read: true, msg: '', host: new URL(x.url.trim()).hostname, title: SAMPLE_PAGE.title, ingredients: SAMPLE_PAGE.ingredients.join('\n'), steps: SAMPLE_PAGE.steps.join('\n'), servings: SAMPLE_PAGE.servings, time: SAMPLE_PAGE.time, tags: 'dessert' });
      return render();
    }
    case 'rPhoto': {
      const x = st.rDraft, t = splitRecipeText(SAMPLE_CARD);
      Object.assign(x, { read: true, title: t.title, ingredients: t.ingredients.join('\n'), steps: t.steps.join('\n'), tags: 'pie, dessert' });
      toast('Read the sample card on the phone. Check each line.'); return render();
    }
    case 'rKeepPhoto': st.rDraft.photoOnly = true; return render();
    case 'rCancel': { const back = st.rDraft?.id ? 'recipe' : 'food'; st.rDraft = null; return go(back); }
    case 'rEdit': { const r = recipeById(st.recipeId).data; return go('recipeAdd', { rDraft: { id: st.recipeId, mode: r.source.kind === 'link' ? 'link' : r.source.kind === 'photo' ? 'photo' : 'type', read: true, url: r.source.url, host: r.source.url ? new URL(r.source.url).hostname : '', title: r.title, ingredients: r.ingredients.map((i) => i.text).join('\n'), steps: r.steps.join('\n'), servings: r.servings, time: r.time, tags: r.tags.join(', '), photoOnly: r.photoOnly && !r.ingredients.length, notes: r.notes, msg: '' } }); }
    case 'rSave': {
      const x = st.rDraft;
      const { recipe, error } = cleanRecipe({ ...x, photoOnly: x.photoOnly, source: { kind: x.mode === 'type' ? 'typed' : x.mode, url: x.url }, notes: x.notes || '' });
      if (error) { x.msg = error; return render(); }
      if (x.id) { recipeById(x.id).data = recipe; st.rDraft = null; toast('Saved.'); return go('recipe'); }
      const id = 'r' + Date.now(); st.recipes.push({ id, data: recipe }); st.rDraft = null; st.foodTab = 'recipes';
      toast(`Saved ${recipe.title}.`); return go('recipe', { recipeId: id });
    }
    case 'rDelete': { const r = recipeById(st.recipeId); st.recipes = st.recipes.filter((x) => x !== r); undoBar(`Deleted ${r.data.title}.`, () => st.recipes.push(r)); st.foodTab = 'recipes'; return go('food'); }
    case 'dLink': { const r = searchRecipes(st.recipes, d.n.split(' ')[0])[0]; if (!r) return toast(`No recipe like ${d.n} in your recipe box yet. In the app you pick one from your recipes.`); st.dessertRecipes[d.n] = r.id; toast(`Linked ${d.n} to ${r.data.title}.`); return render(); }
    case 'payoff': st.payoff[d.k] = d.v === 'owed' ? 'owed' : Number(d.v); if (d.k === 'card') st.payoff.amt = 'owed'; return render();
    case 'logDessert': st.add = { step: 1, taps: 1, type: 'Dessert delivered' }; return go('add');
    case 'dRemove': DESSERTS.splice(Number(d.i), 1); return render();
    case 'dAdd': { const v = document.getElementById('dNew')?.value.trim(); if (v && !DESSERTS.includes(v)) DESSERTS.push(v); return render(); }
    case 'bdayOpen': st.bdayI = Number(d.i ?? d.id); return go('bday');
    // Anniversaries (M2, Jen, Dec 3)
    case 'msFilter': st.msFilter = d.v; return render();
    case 'annivOpen': st.annivI = Number(d.i ?? d.id); return go('anniv');
    case 'annivNew': st.anniv = newAnnivP('birthdays'); return go('annivEdit');
    case 'annivChange': { const a = st.anniversaries[st.annivI]; st.anniv = { ...newAnnivP('anniv'), id: st.annivI, what: a.what, own: !ANNIV_KINDS.some((k) => k.id === a.what), people: [...a.people], date: a.date, remind: { ...ANNIV_REMIND, ...a.remind } }; return go('annivEdit'); }
    case 'annivWhat': aKeep(); if (d.v === '+') { if (!st.anniv.own) Object.assign(st.anniv, { own: true, what: '' }); } else Object.assign(st.anniv, { own: false, what: d.v }); return render();
    case 'annivWho': { aKeep(); const x = st.anniv; x.people = x.people.includes(d.id) ? x.people.filter((p) => p !== d.id) : [...x.people, d.id].slice(x.newOpen ? -1 : -2); return render(); }
    // + Someone new (Jen, Dec 3): a name for someone she has nowhere else yet; with one picked, that's two.
    case 'annivDup': { aKeep(); const x = st.anniv; Object.assign(x, { newOpen: false, newName: '', msg: '' }); if (!x.people.includes(d.id)) x.people = [...x.people, d.id].slice(-2); return render(); }
    case 'annivWhoNew': { aKeep(); const x = st.anniv; x.newOpen = !x.newOpen; if (x.newOpen) x.people = x.people.slice(-1); else x.newName = ''; return render(); }
    case 'annivLead': aKeep(); st.anniv.remind[d.k] = !st.anniv.remind[d.k]; return render();
    case 'annivCancel': { const back = st.anniv?.back || 'birthdays'; st.anniv = null; return go(back); }
    case 'annivSave': case 'annivSaveMore': {
      aKeep(); const x = st.anniv, typed = x.newOpen ? String(x.newName || '').trim().replace(/\s+/g, ' ').slice(0, 60) : '';
      if (x.newOpen && !typed) { x.msg = 'Type their name, or tap + Someone new again to leave it out.'; return render(); }
      const NEW = '+new', { anniversary, error } = cleanAnniv({ ...x, people: [...x.people, ...(typed ? [NEW] : [])] }, TODAY);
      if (error) { x.msg = error; return render(); }
      // Someone new is a person of their own, not a contact.
      if (typed) { const pid = newPersonIdP(); putPersonP(pid, personRecord(typed)); anniversary.people = anniversary.people.map((p) => (p === NEW ? pid : p)); }
      anniversary.people = anniversary.people.map(personForP);
      if (x.id != null) st.anniversaries[x.id] = anniversary; else st.anniversaries.push(anniversary);
      toast(annivSavedB(mxP(), anniversary));
      if (d.act === 'annivSaveMore') { st.anniv = newAnnivP(x.back); return go('annivEdit'); }
      st.annivI = x.id != null ? x.id : st.anniversaries.length - 1; st.anniv = null;
      return go('anniv');
    }
    case 'annivDelete': { const i = st.anniv.id, a = st.anniversaries[i], who = annivWhoB(mxP(), a); st.anniversaries.splice(i, 1); st.anniv = null; undoBar(`Deleted the anniversary for ${who}.`, () => st.anniversaries.splice(i, 0, a)); return go('birthdays'); }
    case 'bdayNew': st.bday = newBdayP('birthdays'); st.cMsg = ''; return go('bdayEdit');
    case 'bdayChange': { const b = bdayRecsP()[st.bdayI].data, ownPid = b.personId || personOfContact(st.people, b.contactId)?.id || null; st.bday = { i: st.bdayI, ...bdayNamesP(personP(ownPid)?.data || personRecord(b.name)), date: b.date, pick: personP(ownPid) ? ownPid : b.contactId || null, ownPid, remind: { week: true, day: true, morning: true, ...b.remind }, died: b.died || '', diedOpen: !!b.died, rememberRemind: { ...REMEMBER_REMIND, ...b.rememberRemind }, back: 'bday' }; st.cMsg = ''; return go('bdayEdit'); }
    case 'bdayDiedOn': bKeep(); st.bday.diedOpen = true; return render();
    case 'bdayDiedOff': bKeep(); Object.assign(st.bday, { diedOpen: false, died: '' }); return render();
    case 'bdayRLead': bKeep(); st.bday.rememberRemind[d.k] = !st.bday.rememberRemind[d.k]; return render();
    case 'bdayWho': { bKeep(); const x = st.bday; x.pick = d.id || null; if (d.id && personP(d.id)) Object.assign(x, bdayNamesP(personP(d.id).data)); return render(); } // picking someone is their name (one place, Jen, Dec 4)
    case 'bLead': bKeep(); st.bday.remind[d.k] = !st.bday.remind[d.k]; return render();
    case 'bSave': case 'bSaveMore': {
      bKeep(); const x = st.bday, names = { first: x.first, middle: x.middle, last: x.last };
      const { birthday: rec, error } = cleanBirthday({ ...x, name: joinName(x.first, x.middle, x.last), died: x.diedOpen ? x.died : '' }, TODAY);
      if (error) { st.cMsg = error; return render(); }
      delete rec.contactId; // who it is goes through its person (core/people.js, Jen, Dec 3)
      // Someone picked in People, or no one: they're added to People (never to her contacts, Jen, Dec 4).
      const own = personP(x.ownPid), pid = x.pick ? personForP(x.pick) : own && !own.data.contactId && x.i != null ? own.id : newPersonIdP(), was = personP(pid);
      // The boxes are their name, kept on the person (one place, Jen, Dec 4); their contact takes it too.
      const next = withNames(was?.data || personRecord(''), names);
      if (!was || ['first', 'middle', 'last'].some((k) => (was.data[k] || '') !== next[k])) { putPersonP(pid, next); if (next.contactId) renameContactP(next.contactId, pName(next)); }
      rec.personId = pid;
      const kept = bdayStored(rec, personP(pid).data); // no name of its own (one place, Jen, Dec 4)
      if (x.i != null) st.birthdays[x.i] = kept; else st.birthdays.push(kept);
      toast(bdaySavedB({ ...rec, name: pName(next) }, TODAY));
      if (d.act === 'bSaveMore') { st.bday = newBdayP(x.back); st.cMsg = ''; return go('bdayEdit'); }
      st.bdayI = x.i != null ? x.i : st.birthdays.length - 1; st.bday = null;
      return go('bday');
    }
    case 'bDelete': { const i = st.bday.i, b = st.birthdays[i], shown = bdayRecsP()[i].data; st.birthdays.splice(i, 1); st.bday = null; undoBar(bdayDeletedB(shown), () => st.birthdays.splice(i, 0, b)); return go('birthdays'); }
    case 'addRepeat': a.series = d.r; return render();
    case 'dayNote': st.dayNoteOpen = true; render(); return document.getElementById('dayNoteIn')?.focus();
    case 'dayNoteCancel': st.dayNoteOpen = false; return render();
    case 'dayNoteSave': { const v = (document.getElementById('dayNoteIn')?.value || '').trim(); st.dayNotes = st.dayNotes || {}; if (v) st.dayNotes[st.sel] = v; else delete st.dayNotes[st.sel]; st.dayNoteOpen = false; toast(v ? 'Note saved.' : 'Note taken off.'); return render(); }
    case 'calView': st.calView = d.v; return render();
    case 'weekNav': st.sel = addDays(st.sel, Number(d.d)); st.calMonth = st.sel.slice(0, 7); return render();
    case 'weekOpen': st.sel = d.d; st.calMonth = d.d.slice(0, 7); st.calView = 'month'; return render();
    case 'weekWork': st.sel = d.d; st.calMonth = d.d.slice(0, 7); st.calView = 'month'; st.workTap = d.d; render(); document.getElementById('dayList')?.scrollIntoView({ block: 'start' }); return;
    case 'workTap': st.workTap = d.d || null; return render();
    case 'workEdit': st.workTap = null; return go('workWeek', { changeDay: d.d, hoursDraft: null });
    case 'ownSkip': { const o = st.own.find((x) => x.id === d.id); o.skips = [...(o.skips || []), d.d]; st.changing = null; undoBar(`${o.title}: cancelled for ${dayName(d.d)}.`, () => { o.skips = o.skips.filter((x) => x !== d.d); }); return render(); }
    case 'ownDone': { const o = st.own.find((x) => x.id === d.id), has = (o.done || []).includes(d.d); o.done = has ? o.done.filter((x) => x !== d.d) : [...(o.done || []), d.d]; if (!has) undoBar(`${o.title}: done.`, () => { o.done = o.done.filter((x) => x !== d.d); }); return render(); }
    case 'ownMove': {
      const o = st.own.find((x) => x.id === d.id), nd = document.getElementById('movedate')?.value, nt = document.getElementById('movetime')?.value, before = st.own.map((x) => ({ ...x }));
      if (!nd) return toast('Pick the new day first.');
      const time = nt ? minutesToHHMM(Math.round(hhmmToMinutes(nt) / 5) * 5) : o.time;
      if (o.rule.freq === 'once') { o.rule = { ...o.rule, anchor: nd }; o.time = time; }
      else { o.swaps = [...(o.swaps || []), d.d]; st.own.push({ id: 'o' + Date.now(), title: o.title, time, rule: { freq: 'once', anchor: nd } }); }
      st.moving = null; st.changing = null; st.sel = nd; st.calMonth = nd.slice(0, 7);
      undoBar(`Moved to ${dayName(nd)}.`, () => { st.own = before; st.sel = d.d; st.calMonth = d.d.slice(0, 7); }); return render();
    }
    case 'ownStop': {
      const o = st.own.find((x) => x.id === d.id), before = st.own.slice(), rule = { ...o.rule };
      if (d.d <= o.rule.anchor) st.own = st.own.filter((x) => x !== o); else o.rule = { ...o.rule, until: addDays(d.d, -1) };
      st.changing = null;
      undoBar(`${o.title} stopped. Days before ${dayName(d.d)} stay.`, () => { st.own = before; o.rule = rule; });
      return render();
    }
    case 'delRemove': { const before = st.deliveries.slice(), x = st.deliveries[Number(d.i)]; st.deliveries.splice(Number(d.i), 1); undoBar(`Removed ${x.d} for ${x.to}.`, () => { st.deliveries = before; }); return render(); }
    case 'mark': {
      const ev = st.events.find((x) => x.id === d.id), before = st.marks[d.id];
      if (d.s === 'planned') delete st.marks[d.id]; else st.marks[d.id] = d.s;
      if (d.s !== 'planned') undoBar(`${ev.who}: ${d.s}.`, () => { if (before) st.marks[d.id] = before; else delete st.marks[d.id]; });
      if (d.s === 'done' && ev.car) { carApptDoneP(ev); return; } // Log service, filled in (C2)
      return render();
    }
    case 'askYes': { const ev = st.events.find((x) => x.id === d.id); st.marks[d.id] = 'done';
      if (ev.car) { undoBar(`${ev.who}: done.`, () => { delete st.marks[d.id]; }); carApptDoneP(ev); return; } // Log service, filled in (C2)
      st.offerNext = { who: ev.who, reason: ev.reason, time: ev.time }; undoBar(`${ev.who}: done.`, () => { delete st.marks[d.id]; st.offerNext = null; }); return render(); }
    case 'askMoved': { const ev = st.events.find((x) => x.id === d.id); st.moving = ev.id; st.sel = ev.date; st.calMonth = ev.date.slice(0, 7); st.calView = 'month'; return go('calendar'); }
    case 'moveStart': st.moving = d.id; return render();
    case 'moveCancel': st.moving = null; return render();
    case 'moveTo': { const ev = st.events.find((x) => x.id === d.id), from = ev.date, fromT = ev.time, nd = document.getElementById('movedate')?.value, nt = document.getElementById('movetime')?.value;
      if (!nd) return toast('Pick the new day first.');
      ev.date = nd; if (nt) ev.time = minutesToHHMM(Math.round(hhmmToMinutes(nt) / 5) * 5); delete st.marks[ev.id]; st.moving = null; st.changing = null; st.sel = nd; st.calMonth = nd.slice(0, 7);
      undoBar(`Moved to ${dayName(nd)}.`, () => { ev.date = from; ev.time = fromT; st.sel = from; st.calMonth = from.slice(0, 7); }); return render(); }
    case 'offerYes': { const n = st.offerNext; st.offerNext = null; st.add = { step: 3, taps: 1, type: 'Doctor', who: n.who, reason: n.reason, time: n.time, same: true }; return go('add'); }
    case 'offerNo': st.offerNext = null; return render();
    case 'openContact': st.who = d.who || String(d.id || '').replace(/^c:/, ''); st.contactBackP = ['event', 'health', 'bday', 'person', 'allPeople', 'families', 'family'].includes(st.screen) ? st.screen : cListOfP(st.who); return go('contact');
    case 'editContact': { st.cfrom = 'contact'; st.cdraft = newDraftK(contactIoP, cRecP(st.who, CONTACTS[st.who]).data.kind, cRecP(st.who, CONTACTS[st.who])); st.msg = ''; return go('contactEdit'); }
    case 'deleteContact': {
      // As the app: out of her contacts, with Undo. Their person stays in People, with their birthday,
      // anniversaries and family (People P2).
      const n = st.who, was = CONTACTS[n];
      delete CONTACTS[n];
      undoBar(`Deleted ${n}.`, () => { CONTACTS[n] = was; render(); });
      return go(was.kind === 'Family' ? 'contacts' : 'bizContacts');
    }
    case 'cancelContact': { const back = st.cfrom; st.cdraft = null; return go(['add', 'contact', 'health', 'person', 'bizContacts'].includes(back) ? back : 'contacts'); }
    // From Personal contacts a Person; from Business and medical contacts a doctor, pharmacy or business.
    case 'newContact': st.cfrom = d.from || (st.screen === 'bizContacts' ? 'bizContacts' : 'contacts'); st.cdraft = newDraftK(contactIoP, st.cfrom === 'add' ? (a?.type === 'Doctor' ? 'doctor' : 'person') : d.k || 'doctor'); st.msg = ''; return go('contactEdit');
    case 'cKind': kindChangeK(st.cdraft, d.k); return render();
    case 'cPortalAdd': st.cdraft.portals.push({ label: PORTAL_LABELS[0], url: '' }); return render();
    case 'cPortalRemove': st.cdraft.portals.splice(Number(d.i), 1); return render();
    case 'saveContact': return saveContact();
    case 'appUpdate': st.mustUpdate = false; st.updateStuck = false; toast('Prototype: Lifehack reopens with the new version, still open (Settings → Lock Lifehack after).'); return go('today', { locked: false, pinMode: false });
    case 'seeUpdate': return go(st.screen, { mustUpdate: true });
    case 'seeUpdating': return go('updating');
    case 'installApp': st.onHome = true; toast('Lifehack is on your home screen.'); return render();
    case 'installLater': st.installLater = true; return render();
    case 'remindToggle': st.remindersOn = !st.remindersOn; toast(st.remindersOn ? 'Reminders are on for this phone.' : 'Reminders are off for this phone.'); return render();
    case 'remindTest': return toast('In the app, a test reminder shows on this phone in a few seconds.');
    case 'month': { const [y, m] = st.calMonth.split('-').map(Number); st.calMonth = toISO(y, m + Number(d.d), 1).slice(0, 7); st.sel = `${st.calMonth}-01`; return render(); }
    case 'contact': { const c = CONTACTS[d.who]; return toast(d.how === 'Call' ? `In the app, this opens your dialer with ${c.phone}.` : d.how === 'Text' ? `In the app, this opens Messages to ${d.who}.` : `In the app, this opens your email to ${c.email}.`); }
    case 'directions': { if (d.place) return toast(`In the app, this opens Google Maps to ${d.place}.`); const c = CONTACTS[d.who]; return toast(`In the app, this opens Google Maps to ${c.address}.`); }
    case 'portal': { const c = CONTACTS[d.who]; return toast(`In the app, this opens ${c.office}'s ${c.portal.label.toLowerCase()} at ${new URL(c.portal.url).hostname}. Your passwords stay in your password manager.`); }
    case 'addDoctor': st.cfrom = 'health'; st.cdraft = newDraftK(contactIoP, 'doctor'); st.msg = ''; return go('contactEdit');
    case 'editDetails': st.editId = st.changing; return go('evEdit');
    case 'itemChange': st.changing = st.changing === d.id ? null : d.id; return render();
    case 'note': return toast('In the app, you type a note once, like "Bring my med list."');
    case 'expense': st.expDraft = { id: d.id, kind: 'Copay', pad: '', receipt: false, back: st.screen }; return go('expAdd');
    case 'expKind': st.expDraft.kind = d.k; return render();
    case 'expPad': { const x = st.expDraft; if (d.k === '⌫') x.pad = x.pad.slice(0, -1); else if (d.k === '.') { if (!x.pad.includes('.')) x.pad = (x.pad || '0') + '.'; } else if (!/\.\d\d$/.test(x.pad)) x.pad += d.k; return render(); }
    case 'expReceipt': st.expDraft.receipt = true; toast('In the app, the camera opens. The photo is shrunk and locked on her phone, then sent on Wi-Fi.'); return render();
    case 'expEnv': st.expDraft.env = d.e || ''; return render();
    case 'glanceGo': st.bankTab = d.tab === 'card' ? 'card' : 'bank'; return go(d.to);
    case 'expDel': { const ev = st.events.find((e) => e.id === d.id), i = Number(d.i), was = ev.exp[i], line = dropLine(`exp-${was.id}`);
      ev.exp.splice(i, 1);
      undoBar(`Deleted the ${usd2(was.amt)} ${was.cat.toLowerCase()}.${line ? ` ${usd2(Math.abs(line.data.amount))} went back in ${st.cash.find((e) => e.id === line.data.env)?.name}.` : ''}`, () => { ev.exp.splice(i, 0, was); if (line) st.cashMoves.push(line); });
      return render(); }
    // Change an expense (session 7): the same form, filled in.
    case 'expChange': { const ev = st.events.find((e) => e.id === d.id), e = ev.exp[Number(d.i)]; st.expDraft = { id: ev.id, i: Number(d.i), kind: e.cat, pad: String(e.amt), receipt: !!e.receipt, env: e.env || '', back: st.screen }; return go('expAdd'); }
    // Paid with an envelope (session 7): a take-out line on the item's day, never below $0; changing one replaces its line.
    case 'expSave': { const x = st.expDraft, ev = st.events.find((e) => e.id === x.id), i = x.i != null ? x.i : ev.exp.length;
      const was = ev.exp[i] ? { ...ev.exp[i] } : null, eid = was?.id || 'x' + Date.now(), lid = `exp-${eid}`, oldLine = dropLine(lid), item = { id: eid, cat: x.kind, amt: Number(x.pad), receipt: x.receipt, ...(x.env ? { env: x.env } : {}) };
      ev.exp[i] = item;
      const env = x.env && st.cash.find((e) => e.id === x.env), used = env ? Math.min(item.amt, Math.max(0, envAmt(env))) : 0;
      if (used) addLine(env, { env: env.id, date: ev.date, at: Date.now(), amount: -used, note: `${ev.who} · ${ev.reason} · ${x.kind}`.slice(0, 60), from: { expense: ev.id } }, lid);
      st.expDraft = null;
      undoBar(`${was ? 'Changed to' : 'Saved'} ${usd2(item.amt)} ${item.cat.toLowerCase()}${env ? ` from ${env.name}` : ''}.`, () => { dropLine(lid); if (oldLine) st.cashMoves.push(oldLine); if (was) ev.exp[i] = was; else ev.exp.splice(i, 1); });
      return go(x.back); }
    case 'receiptView': return go('receipt', { receiptOf: d.what });
    case 'spendFold': st.spendOpen = st.spendOpen === d.k ? null : d.k; return render();
    case 'procSave': { const v = (id) => document.getElementById(id)?.value.trim(); if (!v('prWhat')) return toast('Type what it was first.'); if (v('prYear') && !/^\d{4}$/.test(v('prYear'))) return toast('Type the year, like 2019.'); if (v('prMonth') && !v('prYear')) return toast('Type the year too, or leave the month empty.'); st.procs.unshift({ what: v('prWhat'), who: v('prWho') || '', where: v('prWhere') || '', when: v('prYear') ? v('prYear') + (v('prMonth') ? '-' + v('prMonth') : '') : '' }); st.htab = 'history'; toast('Saved.'); return go('health'); }
    case 'addBirthday': st.bday = newBdayP('add'); st.cMsg = ''; return go('bdayEdit'); // Add's Birthday tile, as the app
    case 'addType': if (d.t === 'Birthday') { st.bday = newBdayP('add'); st.cMsg = ''; return go('bdayEdit'); } if (d.t === 'Something I bought') { collAct('cNew', {}); return; } if (d.t === 'Car service') { carAct('carAddService', {}, carIo); return; } if (d.t === 'Big purchase') { buyAct('buyAdd', {}, buyIo); return; } addTap(); a.type = d.t; a.step = 1; return render();
    case 'ownRepeat': addTap(); a.repeat = d.r; a.title = document.getElementById('ownTitle')?.value || a.title; return render();
    case 'ownNext': a.title = document.getElementById('ownTitle')?.value || 'My item'; a.who = a.title; a.reason = a.repeat || 'One time'; addTap(); a.step = 3; return render();
    case 'addWho': addTap(); a.who = d.w; a.step = 2; return render();
    case 'same': { addTap(); const l = CONTACTS[a.who].last; a.reason = l.reason; a.time = l.time; a.step = 3; a.same = true; return render(); }
    case 'addReason': addTap(); a.reason = d.r; a.where = null; a.place = ''; if (ASK_WHERE.includes(d.r)) { a.askWhere = true; return render(); } a.askWhere = false; a.step = 3; return render();
    case 'addWhere': addTap(); a.where = d.v; if (d.v === 'other') return render(); a.step = 3; return render();
    case 'addPlaceNext': { const v = (document.getElementById('addPlace')?.value || '').trim(); if (!v) return toast('Type where you are meeting first.'); a.place = v.slice(0, 80); a.step = 3; return render(); }
    case 'addDayPick': { const v = document.getElementById('addDate')?.value; if (!v) return toast('Pick a day first.'); addTap(); a.day = v; if (a.same || a.type === 'Dessert delivered') return saveAdd(); a.step = 4; return render(); }
    case 'addDay': addTap(); a.day = d.d; if (a.same || a.type === 'Dessert delivered') return saveAdd(); a.step = 4; return render();
    case 'addTime': addTap(); a.time = d.t; return saveAdd();
    case 'addTimeSave': { const v = document.getElementById('addTimeIn')?.value; if (!v) return toast('Pick a time first.'); addTap(); a.time = minutesToHHMM(Math.round(hhmmToMinutes(v) / 5) * 5); return saveAdd(); }
    case 'addBack': a.step = a.type === 'Reminder' && a.step === 3 ? 1 : Math.max(0, a.step - 1); a.same = false; return render();
    case 'addAgain': st.add = { step: 0, taps: 1 }; return render();
    case 'seeIt': st.sel = a.day; st.calMonth = a.day.slice(0, 7); return go('calendar');
    case 'week': st.weekTpl = d.id; st.weekOpen = false; return render();
    case 'changeDay': st.changeDay = d.d || null; st.hoursDraft = null; render(); if (st.changeDay) document.getElementById('changeday')?.scrollIntoView({ block: 'start' }); return;
    // A day changed to one of her schedules, or back to the week's (as the app, with Undo).
    case 'dayTo': {
      const iso = st.changeDay, before = (st.overrides || {})[iso], o = { ...(st.overrides || {}) };
      if (d.id) o[iso] = d.id; else delete o[iso];
      st.overrides = o; st.changeDay = null;
      undoBar(d.id ? `${shortDate(iso)} changed.` : `${shortDate(iso)} uses the week’s schedule again.`, () => { const x = { ...st.overrides }; if (before) x[iso] = before; else delete x[iso]; st.overrides = x; });
      return render();
    }
    // Which start a week uses, on This week's times (Jen, Dec 1): this week is her usual one.
    case 'pickWeek': if (!d.wk || d.wk === weekStart(TODAY)) st.weekTpl = d.id; else st.pWeeks = { ...st.pWeeks, [d.wk]: d.id }; return render();
    case 'wkMove': st.wkAt = wkClamp(addDays(viewWkP(), 7 * Number(d.n)), weekStart(TODAY)); st.changeDay = null; st.hoursDraft = null; st.brDay = null; return render();
    case 'ptoDetail': st.ptoDetail = d.k || null; return render();
    case 'takenToggle': st.takenOpen = !st.takenOpen; return render();
    case 'ptoStart': st.changeDay = null; st.ptoAdd = d.d ? ptoDaysStep({ first: d.d, last: d.d }) : { step: 'kind' }; return go('ptoAdd');
    case 'ptoKind': st.ptoAdd = { step: d.k }; return render();
    case 'ptoBack': { const a = st.ptoAdd; if (a.step === 'kind' || a.fromDay) return go(a.fromDay ? 'work' : 'timeoff'); st.ptoAdd = { step: a.step === 'days' ? (a.holyId ? 'holy' : 'other') : 'kind' }; return render(); }
    case 'ptoHoly': {
      const h = holyDayById(d.id), f = comingFeast(TODAY);
      const r = h.key === 'tabernacles' ? { first: f.start, last: f.end } : { first: h.date, last: h.date };
      st.ptoAdd = ptoDaysStep({ ...r, holyId: h.id, before: 0, after: 0 }); return render();
    }
    case 'ptoEnd': { const a = st.ptoAdd, f = comingFeast(TODAY); a[d.k] += Number(d.d); const r = feastRange(f, { before: a.before, after: a.after }); if (r.first > r.last) { a[d.k] -= Number(d.d); return; } st.ptoAdd = ptoDaysStep({ ...a, ...r }); return render(); }
    case 'ptoRange': {
      const first = document.getElementById('ptoFirst')?.value, last = document.getElementById('ptoLast')?.value || first;
      if (!first) return toast('Pick the first day.');
      if (last < first) return toast('The last day needs to be on or after the first day.');
      st.ptoAdd = ptoDaysStep({ first, last }); return render();
    }
    case 'ptoFlip': st.ptoAdd.days[Number(d.i)].work = d.v === '1'; return render();
    case 'ptoSome': st.ptoAdd.some = d.k === 'some'; st.ptoAdd.someHours ||= 200; return render();
    case 'ptoHalf': { const a = st.ptoAdd; a.someHours = Math.min(st.pto.setup.fullDayHours, Math.max(50, a.someHours + Number(d.d))); return render(); }
    case 'ptoAddSave': {
      const a = st.ptoAdd, s0 = st.pto.setup, g = 'g' + Date.now(), one = a.days.length === 1;
      const add = a.days.filter((x) => x.work).map((x, i) => ({ id: g + i, date: x.date, hours: one && a.some ? a.someHours : s0.fullDayHours, full: !(one && a.some), groupId: g, holyDayId: a.holyId || null }));
      if (!add.length) return toast('No work days picked, so nothing to save.');
      st.pto.used.push(...add);
      undoBar(`Saved ${planTotal(a.days, s0.fullDayHours, one && a.some ? a.someHours : null).text}.`, () => { st.pto.used = st.pto.used.filter((u) => u.groupId !== g); });
      st.ptoAdd = null; return go('timeoff');
    }
    case 'ptoDelete': { const before = st.pto.used; st.pto.used = before.filter((u) => u.groupId !== d.g); undoBar('Deleted that time off.', () => { st.pto.used = before; }); return render(); }
    case 'ptoSetupFrom': st.ptoBack = d.back; return go('ptoSetup');
    case 'ptoYearEnd': { const p = st.pto.setup; p.yearEnd = d.v === 'reset' ? 'reset' : 'carry'; p.carryMax = d.v === 'cap' ? p.carryMax ?? 4000 : null; return render(); }
    case 'ptoSet': { const v = d.v; st.pto.setup[d.k] = v; return render(); }
    case 'ptoSave': {
      const s0 = st.pto.setup, val = (id) => document.getElementById(id)?.value;
      const each = parseHours(val('ptoEach')), now = parseHours(val('ptoNow')), full = parseHours(val('ptoFull'));
      if (each == null || now == null || !full) return toast('Type the hours as a number, like 6.67.');
      let carryMax = null;
      if (yearEndOf(s0) === 'cap') { carryMax = parseHours(val('ptoMax') || ''); if (!(carryMax > 0)) return toast('Type how many hours can carry over, like 40.'); }
      const nowWas = ptoSummary().now + ptoOn(TODAY).reduce((a, u) => a + u.hours, 0);
      const r = saveSetup(s0, { method: s0.method, monthDay: s0.method === 'monthly' ? Number(val('ptoDay')) : s0.monthDay, hoursEach: each, from: val('ptoFrom'), nowHours: now, nowWas, fullDayHours: full, yearEnd: s0.yearEnd, carryMax }, TODAY);
      if (r.error) return toast(r.error);
      st.pto.setup = r.setup;
      toast(r.restart ? 'Saved. Your hours count from today.' : 'Saved.'); return go(st.ptoBack === 'settings' ? 'settings' : 'timeoff');
    }
    case 'holAdd': { const name = document.getElementById('holName')?.value.trim(), date = document.getElementById('holDate')?.value; if (!name || !date) return toast('Type the name and pick the day.'); st.pto.holidays.push({ name, date }); st.pto.holidays.sort((a, b) => a.date.localeCompare(b.date)); return render(); }
    case 'holRemove': st.pto.holidays.splice(Number(d.i), 1); return render();
    case 'winter': st.winterFridays = d.v === 'yes'; st.winterAsked = true; return render(); // as the app: asked this Friday
    case 'editPreset': st.editPreset = d.id; return go('preset');
    case 'addPreset': return toast('This adds Schedule E. (Sample only.)');
    case 'presetDay': { const p = PRESETS.find((x) => x.id === st.editPreset); const set = new Set(workDays(p)); const n = Number(d.d); if (set.has(n)) set.delete(n); else set.add(n); p.days = [...set].sort(); return render(); }
    case 'deletePreset': return toast('Deleted. A week that used it asks again. (Sample only.)');
    case 'workWeekBar': st.weekOpen = !st.weekOpen; return render();
    case 'brDay': st.brDay = d.d; return render();
    case 'hoursSave': { const r = cleanHours(document.getElementById('hStart')?.value, document.getElementById('hEnd')?.value);
      if (r.error) { st.hoursDraft = { start: document.getElementById('hStart')?.value, end: document.getElementById('hEnd')?.value }; return toast(r.error); }
      const iso = st.changeDay, before = (st.overrides || {})[iso];
      st.overrides = { ...(st.overrides || {}), [iso]: { name: 'Changed', start: r.start, end: r.end } }; st.changeDay = null; st.hoursDraft = null;
      undoBar(`${shortDate(iso)}: ${range12(r.start, r.end)}.`, () => { const x = { ...st.overrides }; if (before) x[iso] = before; else delete x[iso]; st.overrides = x; });
      return render(); }
    // Mark paid (session 3a): every bill opens Paid, with "How did you pay?" (online or by check).
    // Session 6b: with Payment found, Paid on starts on the bank's day and the payment keeps that charge.
    case 'paid': { const bill = st.bills.find((x) => x.id === d.id); st.bpay = bill.id; st.pad = d.amt || ''; st.bpHow = 'online'; st.bpNo = ''; st.bpAcct = depBank(bill.acct)?.id || ''; st.bpTx = d.k || null; st.bpOn = d.ago != null ? addDays(TODAY, -Number(d.ago)) : ''; return go('billPay'); }
    case 'bpHow': case 'bpAcct': st.bpNo = document.getElementById('bpNo')?.value ?? st.bpNo; if (d.act === 'bpHow') st.bpHow = d.v; else st.bpAcct = d.v; return render();
    case 'bpAmt': st.pad = String(Number(d.v)); return render();
    case 'bpSave': {
      const bill = st.bills.find((x) => x.id === st.bpay), before = { amt: bill.amt, paid: bill.paid, check: bill.check, tx: bill.tx, paidAmt: bill.paidAmt, auto: bill.auto }, amt = Number(st.pad || (bill.card ? 0 : bill.amt)), on = pDay('bpOn'); st.bpOn = '';
      if (bill.card && !(st.pad !== '' && amt >= 0)) return toast('Type how much you paid.');
      // Owed nothing (Jen, Dec 15): the card moves to its next due date, with no payment kept.
      if (bill.card && amt === 0) { const due = bill.due; bill.due = addMonths(due, 1); st.pad = ''; st.bpTx = null; undoBar(`Nothing owed on ${bill.name}. Next due ${dayName(bill.due)}.`, () => { bill.due = due; }); return go('money'); }
      let rec = null;
      if (st.bpHow === 'check') {
        const no = document.getElementById('bpNo')?.value ?? st.bpNo;
        const { data } = cleanCheck({ acct: st.bpAcct, amount: amt, to: bill.name.replace(/ card$/, ''), checkNo: no, written: on, from: { bill: bill.id } }, TODAY, { noAcct: true });
        rec = { id: 'k' + Date.now(), data }; st.checks.push(rec);
      }
      // A card keeps its minimum; what she paid is kept as the payment (Jen, Dec 1).
      bill.paid = on; if (!bill.card) bill.amt = amt; bill.paidAmt = amt; bill.auto = false; bill.check = rec?.id || null; bill.tx = rec ? null : st.bpTx || null; st.pad = ''; st.bpTx = null;
      const a = rec && BANKS.find((x) => x.id === rec.data.acct);
      undoBar(rec ? `${bill.name} paid by ${checkTitle(rec.data).split(' · ')[0].toLowerCase()}${a ? `. It's outstanding on ${bankLabel(a)}` : ''}.` : `${bill.name} paid.`, () => { Object.assign(bill, before); if (rec) st.checks = st.checks.filter((c) => c !== rec); });
      return go('money');
    }
    case 'payChange': { const b = st.bills.find((x) => x.id === d.id); st.payEdit = b.id; st.peOn = b.paid; return go('payEdit'); }
    case 'payEditSave': case 'payRemove': {
      const b = st.bills.find((x) => x.id === st.payEdit), before = { amt: b.amt, paid: b.paid, check: b.check, tx: b.tx };
      if (d.act === 'payRemove') { b.paid = null; b.check = null; b.tx = null; undoBar(`Removed. ${b.name} is due ${dayName(b.due)}.`, () => Object.assign(b, before)); return go('money'); }
      const amt = Number(String(document.getElementById('peAmt')?.value || '').replace(/[$,\s]/g, ''));
      if (!(amt >= 0)) return toast('Type how much you paid.');
      b.amt = amt; b.paid = pDay('peOn'); undoBar(`${b.name}: payment changed.`, () => Object.assign(b, before)); return go('money');
    }
    // Not a move (session 6b): kept with the charge's amount and day, as the app keeps it.
    case 'notMove': { const before = st.notMove, beforeSaved = st.notMoveSaved, m = protoMoves()[d.k]; if (!m) return render();
      const sv = (k) => { const a = protoAccts().find((x) => k.startsWith(x.id + '|')), t = a?.tx.find((y) => a.id + '|' + y.id === k); return t ? savedCharge(a.id, t) : null; };
      st.notMoveSaved = [d.k, m.other].reduce((l, k) => (sv(k) ? keepSaved(l, sv(k)) : l), st.notMoveSaved || []);
      st.notMove = st.notMoveSaved.map((x) => x.key); undoBar("OK. It won't be shown as a move.", () => { st.notMove = before; st.notMoveSaved = beforeSaved; }); return render(); }
    case 'atmOpen': { const x = atmAsksP().find((y) => y.key === d.k); if (!x) return render(); st.atm = { ask: x, mode: d.v === 'used' ? 'used' : 'split', amounts: {}, note: '' }; return go('atm'); }
    case 'atmNo': case 'atmSave': {
      const x = d.act === 'atmNo' ? atmAsksP().find((y) => y.key === d.k) : st.atm?.ask; if (!x) return go('money');
      const before = st.atmDone, note = d.act === 'atmNo' ? '' : (document.getElementById('atmNote')?.value || '').trim();
      if (d.act === 'atmSave' && st.atm.mode === 'split') {
        const sp = splitAtm(x.amount, st.atm.amounts);
        if (sp.error) { st.atm.msg = sp.error; return render(); }
        const ids = sp.lines.map((l) => addLine(st.cash.find((e) => e.id === l.env), { env: l.env, date: x.day, at: Date.now(), amount: l.amount, note: 'From the ATM', atm: x.saved }));
        if (sp.rest >= 0.01 && note) st.atmDone = keepSaved(before, { ...x.saved, split: true, note });
        undoBar(`Put in ${ids.length} envelope${ids.length === 1 ? '' : 's'}${sp.rest >= 0.01 ? `, and ${usd2(sp.rest)} used to pay something` : ''}.`, () => { ids.forEach(dropLine); st.atmDone = before; });
      } else {
        st.atmDone = keepSaved(before, { ...x.saved, used: true, ...(note ? { note } : {}) });
        undoBar(d.act === 'atmNo' ? 'OK.' : 'Saved as used to pay something.', () => { st.atmDone = before; });
      }
      st.atm = null; return go('money');
    }
    case 'paidFold': st.paidOpen[d.id] = !st.paidOpen[d.id]; return render();
    case 'depPreview': st.depPreview = !st.depPreview; st.got = {}; st.depLater = {}; st.depNot = {}; return render();
    case 'depCame': { const dep = st.deposits.find((x) => x.id === d.d); if (dep.fixed != null && st.deposits.some((x) => x.id !== dep.id && st.got[x.id] == null)) { st.got[dep.id] = dep.fixed; undoBar(`${dep.name}: ${usd0(dep.fixed)} came in.`, () => { delete st.got[dep.id]; }); return render(); } st.pad = d.amt || ''; st.pcFrom = { d: dep.id }; st.pcOn = TODAY; return go('paycheck'); }
    // Session 6a: the It came card filled in from her bank. That's right saves the bank's amount
    // and day; the last one in shows the whole paycheck with both tithes.
    case 'depRight': {
      const dep = st.deposits.find((x) => x.id === d.d), amt = Number(d.amt);
      st.got[dep.id] = amt; st.depUsed = { ...(st.depUsed || {}), [d.k]: true };
      const open = st.deposits.filter((x) => st.got[x.id] == null);
      if (open.length) { undoBar(`${dep.name}: ${usd2(amt)} came in. Still waiting on ${open.map((x) => x.name).join(' and ')}.`, () => { delete st.got[dep.id]; }); return render(); }
      const total = st.deposits.reduce((t, x) => t + st.got[x.id], 0);
      st.paychecks.push({ payday: st.pay.next, total, parts: st.deposits.map((x) => ({ d: x.id, amount: st.got[x.id], on: depDay(st.pay.next, x) })) }); const was = { ...st.got }; st.got = {};
      undoBar(`Saved. ${usd2(total)} take-home: ${usd2(titheOf(total))} each tithe.`, () => { st.paychecks.pop(); st.got = was; }); return render();
    }
    case 'depChange': st.pad = d.amt; st.pcFrom = { d: d.d, k: d.k }; st.pcOn = addDays(TODAY, -Number(d.ago || 0)); return go('paycheck');
    case 'depNotPay': st.depNot[d.k] = true; undoBar("Set aside. It won't be offered for a paycheck again.", () => { delete st.depNot[d.k]; }); if (d.back) { st.pcFrom = null; return go('money'); } return render();
    case 'depLater': st.depLater[d.d] = true; undoBar("OK. It's put away until tomorrow.", () => { delete st.depLater[d.d]; }); return render();
    case 'gotPaid': st.pad = ''; st.pcFrom = null; st.pcOn = TODAY; return go('paycheck');
    case 'pcSavedOpen': return go('paycheckSaved');
    case 'pcSavedChange': st.pad = d.amt; st.pcFrom = { d: d.d }; st.pcOn = TODAY; st.pcEdit = true; return go('paycheck');
    case 'pcRemove': { const p = st.paychecks.pop(); undoBar(`Removed your ${shortDate(p.payday)} paycheck. Its It came cards are back.`, () => { st.paychecks.push(p); }); return go('money'); }
    case 'billNew': st.bdraft = { name: '', amt: '', every: 'Every month', due: TODAY, acct: 'b', back: d.back || 'bills' }; return go('billEdit');
    case 'billEdit': st.bdraft = { ...st.bills.find((x) => x.id === d.id), back: d.back || 'bills' }; return go('billEdit');
    case 'bVaries': st.bdraft.varies = !st.bdraft.varies; return render();
    case 'bEvery': st.bdraft.every = d.v; return render();
    case 'bAcct': st.bdraft.acct = d.v; return render();
    case 'billSave': {
      // From the car's "+ Car insurance" (session C1): the new bill is kept and comes back ticked.
      const x = st.bdraft, v = (id) => document.getElementById(id)?.value || '';
      if (x?.forCar && !x.id) {
        if (!v('bName').trim() || !(Number(v('bAmt')) > 0)) return toast('Type the name and how much it is.');
        const b = { id: 'b' + Date.now(), name: v('bName').trim(), due: v('bDue') || TODAY, amt: Number(v('bAmt')), paid: null, acct: x.acct || 'b', every: x.every };
        st.bills.push(b); carBillSaved(carIo, x.forCar, b.id); toast(`${b.name} saved.`); return go('car');
      }
      toast('Saved. (Sample only.)'); return go(x?.back || 'bills'); }
    case 'cardNew': st.kdraft = { name: '', acct: 'b', back: d.back || 'bills' }; return go('cardEdit');
    case 'cardEdit': { const b = st.bills.find((x) => x.id === d.id), c = CARDS.find((x) => b.name.startsWith(x.name)); st.kdraft = { id: b.id, promoKind: c?.promoKind, promoFor: c?.promoFor, name: c?.name || b.name.replace(/ card$/, ''), apr: c?.apr ?? b.apr, promo: c?.promoApr != null, min: b.amt, dueDay: Number(b.due.slice(8)), acct: b.acct, last4: b.last4 || '', limit: b.limit, cashBack: b.cashBack == null ? '' : String(b.cashBack), storeName: b.storeName || '', storePct: b.storePct == null ? '' : String(b.storePct), closeDay: b.closeDay == null ? '' : String(b.closeDay) }; return go('cardEdit'); }
    // One card, one page (session 3a).
    case 'cardPage': st.cardId = d.id; st.cardRelink = false; st.cardBack = d.back || 'bills'; return go('cardPage');
    case 'cardRelink': st.cardRelink = !st.cardRelink; return render();
    // My money places (session 3d): the same saved answers as Balances and the pay schedule.
    case 'placesHelper': st.placesHelper = !st.placesHelper; return render();
    case 'placeBank': st.placeId = d.id; st.bankGroupFor = null; return go('placeBank');
    case 'placeDep': st.placeDepId = d.id; return go('placeDep');
    case 'placeBal': { const a = BANKS.find((x) => x.id === d.id); st.bankTab = a.kind; st.bankOpen = a.id; return go('balances'); }
    case 'kindNewPay': st.bankKind = null; return go('paySetup');
    case 'placeFor': {
      st.bankAsk = null; st.bankKind = null; st.kindOpen = null;
      if (st.deposits.some((x) => x.name === d.v)) for (const [id, l] of Object.entries(st.bankLink)) if (id !== d.id && l.to === d.v) st.bankLink[id] = { to: 'bank' };
      st.bankLink[d.id] = { ...(st.bankLink[d.id] || {}), to: d.v, group: d.g || undefined }; st.bankGroupFor = null;
      const dep = st.deposits.find((x) => x.name === d.v); if (dep) dep.acct = d.id;
      toast(d.v === 'tithe' ? 'Saved. It counts in your second tithe now.' : d.g ? `Saved under ${d.g}.` : dep ? `Saved. Your ${dep.name} paycheck goes here.` : 'Saved.');
      if (st.screen === 'placeDep') { st.placeId = d.id; return go('placeBank'); } return render();
    }
    case 'cardLink': {
      const b = st.bills.find((x) => x.id === st.cardId), was = cardBank(b);
      if (was) st.bankLink[was.id] = { to: 'card' };
      if (d.a) st.bankLink[d.a] = { to: b.name };
      st.cardRelink = false; toast(d.a ? `Connected to ${BANKS.find((x) => x.id === d.a).name}.` : 'No live balance linked now.'); return render();
    }
    // Add it to my cards (session 3a): the bank's name and last 4 filled in, its limit carried over.
    case 'cardFromBank': { const a = BANKS.find((x) => x.id === d.id); st.kdraft = { name: a.name.replace(/\s*••\d{4}$/, ''), last4: (/(\d{4})$/.exec(a.name) || [])[1] || '', limit: st.bankLink[a.id]?.limit, acct: 'b', fromBank: a.id, back: d.back || (st.screen === 'places' ? 'places' : 'balances') }; return go('cardEdit'); }
    case 'kAcct': st.kdraft.acct = d.v; return render();
    case 'kSave': {
      const k = st.kdraft;
      if (k.fromBank) {
        const name = withCard((document.getElementById('kName')?.value || k.name).trim()), lim = Number(String(document.getElementById('kLimit')?.value ?? '').replace(/[$,\s]/g, '')) || undefined;
        const b = { id: 'b' + Date.now(), name, due: '2026-12-15', amt: 25, card: true, paid: null, acct: k.acct || 'b', last4: document.getElementById('kLast4')?.value || k.last4, limit: lim, apr: 24.99 };
        st.bills.push(b); st.bankLink[k.fromBank] = { to: name }; st.kdraft = null;
        toast(`${name} added and connected to your bank. Its payment shows with your bills.`); return go(k.back || 'balances'); // back where she came from (Jen, Nov 30)
      }
      // Rewards and the closing day (Phase 15) are kept on the sample card, so Which card? uses them.
      const rw = cleanRewards(k);
      if (rw.error) return toast(rw.error);
      const kb = k.id && st.bills.find((x) => x.id === k.id);
      if (kb) { kb.cashBack = rw.cashBack ?? undefined; kb.storeName = rw.storeName || undefined; kb.storePct = rw.storePct ?? undefined; kb.closeDay = rw.closeDay ?? undefined; }
      toast('Saved. (Sample only.)'); return go(k.id ? 'cardPage' : k.back || 'bills');
    }
    case 'stmtPick': {
      // Keep what she typed on the form while she picks.
      const v = (id) => document.getElementById(id)?.value;
      if (d.f === 'k') { if (v('kName') != null) st.kdraft.name = v('kName'); }
      else { for (const [k, id] of [['name', 'bName'], ['amt', 'bAmt'], ['due', 'bDue']]) if (v(id) != null) st.bdraft[k] = v(id); }
      return go('txPick', { tpick: { form: d.f === 'k' ? 'k' : 'b' } });
    }
    case 'txFind': return go('txPick', { tpick: { id: d.id } });
    case 'tpickUse': {
      const [aid, i] = d.k.split('|'), t = BANKS.find((a) => a.id === aid)?.tx[Number(i)], x = st.tpick;
      if (!t) return go('money');
      const words = t[2].toUpperCase().replace(/\b(POS|DEBIT|WEB|ACH|PPD|\d+)\b/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (x.form) { (x.form === 'k' ? st.kdraft : st.bdraft).stmt = words; return go(x.form === 'k' ? 'cardEdit' : 'billEdit', { tpick: null }); }
      const b = st.bills.find((y) => y.id === x.id), had = b.stmt;
      b.tx = d.k; if (!b.stmt) b.stmt = words;
      toast(`${b.name} matched to ${t[2]}.${had ? '' : ` From now on Lifehack looks for “${words}”.`}`);
      return go('money', { tpick: null });
    }
    case 'bankAllTx': (st.bankAllTx ||= {})[d.id] = true; return render();
    case 'bankOpen': st.bankOpen = st.bankOpen === d.id ? null : d.id; st.bankLimitText = null; return render();
    case 'bankCheck': if (st.bankChecked) return toast('Checked a minute ago. You can check again in 15 minutes.'); st.bankChecked = 'just now'; toast('Checked your banks. Everything is up to date.'); return render();
    case 'bankFix': return toast('This opens SimpleFIN, where you sign in to that bank again.');
    case 'bankSite': return toast('This opens bridge.simplefin.org.');
    // Where it goes: picking her bank account names it as the bank does, and matches it on Balances.
    case 'depBank': {
      const dep = st.deposits.find((x) => x.id === d.id), a = BANKS.find((x) => x.id === d.v);
      if (dep.acct === a.id) { dep.acct = ''; return render(); }
      for (const [id, l] of Object.entries(st.bankLink)) if (l.to === dep.name) st.bankLink[id] = { to: 'bank' };
      st.deposits.forEach((x) => { if (x.acct === a.id) x.acct = ''; });
      dep.acct = a.id; dep.name = a.name; st.bankLink[a.id] = { to: a.name }; return render();
    }
    case 'bankConnect': st.bankToken = ''; st.bankOn = true; st.bankHidden = {}; st.bankLink = { al: { to: 'bank', group: 'Savings' }, co: { to: 'card' } }; toast('Connected. Your balances are in. Tell Lifehack which account each one is.'); return render();
    case 'bankMatch': {
      st.bankLink[d.id] = { ...(st.bankLink[d.id] || {}), to: d.v, group: d.g || undefined }; st.bankGroupFor = null; st.bankAsk = null; st.kindOpen = null; st.cardLook = null;
      toast(d.v === 'tithe' ? 'Saved. It counts in your second tithe now.' : d.g ? `Saved under ${d.g}.` : 'Saved.'); return render();
    }
    case 'bankGroupNew': st.bankGroupFor = st.bankGroupFor === d.id ? null : d.id; st.bankGroupText = ''; return render();
    case 'bankGroupSave': { st.bankKind = null; const g = st.bankGroupText.trim(); if (!g) return toast('Type a name for the label first, like Old accounts.'); st.bankLink[d.id] = { to: 'bank', group: g.slice(0, 24) }; st.bankGroupFor = null; st.bankAsk = null; toast(`Saved under ${g}.`); return render(); }
    case 'bankTab': st.bankTab = d.k; st.bankOpen = null; st.bankLimitText = null; return render();
    case 'bankFold': st.bankFolds[d.k] = !st.bankFolds[d.k]; return render();
    case 'bankLimit': { const t = String(st.bankLimitText ?? document.getElementById('bankLimit')?.value ?? '').replace(/[$,\s]/g, ''); const n = Number(t);
      if (t && !(n > 0)) return toast('Type the credit limit in dollars, like 5000.');
      st.bankLink[d.id] = { ...(st.bankLink[d.id] || { to: 'card' }), limit: t ? n : undefined }; st.bankLimitText = null; toast(t ? `Limit saved: ${usd0(n)}.` : 'Limit taken off.'); return render(); }
    // Change account type (Jen, Nov 30): the question opens right in the account's row.
    case 'bankRelink': st.kindOpen = st.kindOpen === d.id ? null : d.id; st.bankKind = null; st.bankGroupFor = null; return render();
    case 'cardLook': st.cardLook = d.id; return render();
    case 'cardLinkBank': { const b = st.bills.find((x) => x.id === d.c); st.bankLink[d.id] = { to: b.name }; st.cardLook = null; toast(`Linked to ${b.name}.`); return render(); }
    case 'tMovePaid': st.titheMoves[d.p] = { amount: Number(d.amt), on: pDay(document.getElementById('tMoveOn') ? 'tMoveOn' : 'tcOn'), auto: false }; undoBar(`Marked ${usd2(Number(d.amt))} paid.`, () => { delete st.titheMoves[d.p]; }); return render();
    case 'spendOpen': (st.spendOpen ||= {})[d.id] = !st.spendOpen[d.id]; return render();
    case 'tcNotPay': (st.tcNotPay ||= {})[d.i] = true; undoBar("Set aside. It won't be counted as pay.", () => { delete st.tcNotPay[d.i]; }); return render();
    case 'tcSkip': st.titheMoves[TC_P] = { amount: 0, on: TODAY, skipped: true }; undoBar('OK. Nothing more about this paycheck.', () => { delete st.titheMoves[TC_P]; }); return render();
    case 'tcSecondUndo': { const m = st.titheMoves[TC_P]; delete st.titheMoves[TC_P]; if (m?.line) dropLine(m.line); undoBar('Second tithe: back to not sent.', () => { st.titheMoves[TC_P] = m; }); return render(); }
    case 'tcFine': st.titheMoves[TC_P] = { amount: Number(d.landed), on: TODAY, tx: 'tr|sat' }; undoBar(`OK. ${usd2(Number(d.landed))} counted as your second tithe.`, () => { delete st.titheMoves[TC_P]; }); return render();
    case 'tcAddCash': {
      const env = st.cash.find((e) => e.tithe), amt = Math.round(Number(document.getElementById('tcAdd')?.value.replace(/[$,\s]/g, '')) * 100) / 100;
      if (!(amt > 0)) { toast('Type how much to add, or tap No, it’s fine.'); return true; }
      const on = pDay('tcAddOn'), line = addLine(env, { env: env.id, date: on, at: Date.now(), amount: amt, note: `Second tithe, ${shortDate(TC_P).slice(0, 9)} paycheck` });
      st.titheMoves[TC_P] = { amount: Number(d.landed), on: TODAY, tx: 'tr|sat', added: amt, line };
      undoBar(`Added ${usd2(amt)} to ${env.name}.`, () => { delete st.titheMoves[TC_P]; dropLine(line); }); return render();
    }
    case 'tcNotThis': st.tcNot = true; undoBar('OK. It shows as still to move.', () => { st.tcNot = false; }); return render();
    case 'tMoveNot': { const m = st.titheMoves[d.p]; delete st.titheMoves[d.p]; undoBar('OK. It shows as still to move.', () => { st.titheMoves[d.p] = m; }); return render(); }
    case 'bankHide': st.bankHidden[d.id] = true; st.bankOpen = null; toast('Hidden. It\'s at the bottom if you want it back.'); return render();
    case 'bankShow': delete st.bankHidden[d.id]; return render();
    case 'bankStop': if (!confirm('Stop checking your banks? Lifehack forgets the connection and your balances. Your SimpleFIN subscription stays until you cancel it on their site.')) return; st.bankOn = false; toast('Stopped. To stop paying SimpleFIN too, cancel it at bridge.simplefin.org, under your account.'); return go('money');
    case 'undo': st.undo?.fn(); st.undo = null; return render();
    case 'pad': { const k = d.k; if (k === '⌫') st.pad = st.pad.slice(0, -1); else if (st.pad.length < 8 && !(k === '.' && st.pad.includes('.'))) st.pad += k; return render(); }
    case 'tfOpen': st.tfirst = d.off ? null : {}; return render();
    case 'tfSave': {
      const c = cleanFirstPayment(document.getElementById('tfAmt')?.value);
      if (c.error) return toast(c.error);
      const x = { date: document.getElementById('tfDate')?.value || tToday(), amount: c.amount, note: document.getElementById('tfNote')?.value.trim() || '' };
      st.titheFirst.push(x); st.tfirst = null; undoBar(`Recorded ${usd2(c.amount)} first tithe.`, () => { st.titheFirst = st.titheFirst.filter((y) => y !== x); }); return render();
    }
    case 'tfDelete': { const before = st.titheFirst.slice(), x = st.titheFirst[Number(d.i)]; st.titheFirst.splice(Number(d.i), 1); undoBar(`Deleted ${usd2(x.amount)} first tithe.`, () => { st.titheFirst = before; }); return render(); }
    case 'record': {
      const typing = st.deposits.find((x) => x.id === st.pcFrom?.d) || st.deposits.find((x) => x.fixed == null);
      const got = { ...st.got, [typing.id]: Number(st.pad || (typing.fixed ?? 800)) };
      if (st.pcEdit) { const p = st.paychecks[st.paychecks.length - 1], parts = (p.parts || st.deposits.map((x) => ({ d: x.id, amount: x.fixed ?? p.total - 400, on: depDay(p.payday, x) }))).map((x) => (x.d === typing.id ? { ...x, amount: got[typing.id], on: pDay('pcOn') } : x));
        p.parts = parts; p.total = parts.reduce((t, x) => t + x.amount, 0); st.pcEdit = false; st.pcFrom = null; toast(`Changed. Take-home ${usd2(p.total)}.`); return go('paycheckSaved'); }
      const open = st.deposits.filter((x) => got[x.id] == null && x.fixed == null);
      if (open.length) { st.got = got; st.pcFrom = null; toast(`Saved. Still waiting on ${open.map((x) => x.name).join(' and ')}.`); return go('money'); }
      const parts = st.deposits.map((x) => ({ d: x.id, amount: got[x.id] ?? x.fixed, on: x.id === typing.id ? pDay('pcOn') : depDay(st.pay.next, x) })), amt = parts.reduce((t, x) => t + x.amount, 0);
      st.got = {}; st.pcFrom = null; st.paychecks.push({ payday: st.pay.next, total: amt, parts }); toast(`Saved. ${usd2(titheOf(amt))} second tithe counted, and ${usd2(titheOf(amt))} first tithe to pay.`); st.pad = ''; return go('tithes'); }
    case 'tag': st.tag = d.t; return render();
    case 'htab': st.htab = d.t; st.hview = null; return render();
    case 'rdgOpen': st.rdgOpen = st.rdgOpen === Number(d.i) ? null : Number(d.i); return render();
    case 'rdgDel': { const i = Number(d.i), r = st.readings[i]; st.readings.splice(i, 1); st.rdgOpen = null; undoBar(`Deleted ${r.v} from ${t12(r.time)}.`, () => st.readings.splice(i, 0, r)); return render(); }
    case 'labMode': st.labMode = d.m; st.labPop = false; return render();
    case 'labCompare': st.labPop = true; return render();
    case 'labPopNo': st.labPop = false; return render();
    case 'labFold': { const p = d.p, i = st.labDate, auto = LABS.some((t) => t.panel === p && flag(t, t.v[i])); st.labOpen[p] = !(st.labOpen[p] ?? auto); return render(); }
    case 'labAddTest': { const x = st.labAdd; x.added = x.added || []; if (!x.added.includes(d.t)) x.added.push(d.t); x.search = ''; return render(); }
    case 'labTypeFold': st.labAdd.open[d.p] = !st.labAdd.open[d.p]; return render();
    case 'labAddOpen': return go('labAdd', { labAdd: { how: null, got: null, date: TODAY, who: 'Dr. Patel' } });
    case 'labHow': st.labAdd.how = d.h || null; st.labAdd.got = null; return render();
    case 'labWho': st.labAdd.who = d.w; return render();
    case 'labSrc': st.labAdd.got = d.s; if (st.labAdd.how === 'read') toast(d.s === 'pdf' ? 'Read the PDF.' : 'Read the photo.'); return render();
    case 'labNewTest': st.labAdd.newTest = !st.labAdd.newTest; return render();
    case 'labRange': return toast('In the app you type the range printed on this report. It is used from then on.');
    case 'labSave': { const how = st.labAdd.how; st.htab = 'labs'; toast(how === 'keep' ? 'Kept. Find it under Reports kept.' : 'Saved. Values outside the range on the report are marked High or Low.'); return go('health'); }
    case 'labView': return go('labDoc', { labDoc: d.k != null ? { k: Number(d.k) } : { i: Number(d.i) } });
    case 'labReadKept': return go('labAdd', { labAdd: { how: 'read', got: 'photo', date: LAB_KEPT[Number(d.k)].date, who: LAB_KEPT[Number(d.k)].who } });
    // Delete has Undo, like every other screen (review fixes, Session 3), instead of "Are you sure?".
    // A report with its PDF or photo and saved results asks first whether the results go too (labAskHtml).
    case 'labDocDelete': {
      const v = d.i != null ? { i: Number(d.i) } : st.labDoc; st.htab = 'labs';
      if (v.k != null) { const k = LAB_KEPT.splice(v.k, 1)[0]; undoBar(`Deleted the lab report from ${shortDate(k.date)}.`, () => LAB_KEPT.splice(v.k, 0, k)); }
      else if (LAB_DOCS[v.i]) return go('health', { labAsk: v.i, labDate: v.i, labMode: 'date' });
      else { const day = mdy(LAB_DATES[v.i]); undoBar(`Deleted the lab results from ${day}.`, labDropDate(v.i)); }
      return go('health');
    }
    case 'labDeleteAll': { const i = Number(d.i), day = mdy(LAB_DATES[i]); st.labAsk = null; undoBar(`Deleted the lab report from ${day} and its records.`, labDropDate(i)); return render(); }
    case 'labDeleteFile': {
      const i = Number(d.i), doc = LAB_DOCS[i]; st.labAsk = null; delete LAB_DOCS[i];
      undoBar(`Deleted the ${doc.kind === 'PDF' ? 'PDF' : 'photo'} of the lab report from ${mdy(LAB_DATES[i])}. Its results are kept.`, () => { LAB_DOCS[i] = doc; });
      return render();
    }
    case 'labAskNo': st.labAsk = null; return render();
    case 'labPick': st[d.k] = Number(d.i); st.labAsk = null; return render();
    case 'labTest': { const t = d.t; st.labTests = st.labTests.includes(t) ? st.labTests : [st.labTests[1], t]; return render(); }
    case 'vFilter': st.vFilter = d.f; return render();
    case 'hview': st.hview = d.v || null; st.vFilter = null; render(); return window.scrollTo(0, 0);
    case 'print': return toast(`In the app, this prints ${d.what || 'this page'}, or saves it as a PDF.`);
    case 'addProc': return go('procEdit');
    case 'saveReading': { const v = Number(st.pad); st.readings.push({ date: pDay('readDate'), time: document.getElementById('readTime')?.value || st.readTime || '08:00', v, tag: st.tag }); st.readDate = ''; st.readTime = ''; st.pad = ''; st.htab = 'sugar'; toast(v > 250 ? `${v} is above the alert your doctor set. Follow the plan your doctor gave you.` : `Saved ${v} mg/dL.`); return go('health'); }
    case 'fillOther': st.fillFor = st.fillFor === Number(d.i) ? null : Number(d.i); return render();
    case 'filled': { const m = st.meds[Number(d.i)], on = d.pick ? pDay('fillDate') : TODAY; m.last = on; st.fillFor = null; toast(`${m.name.split(' ')[0]} filled ${on === TODAY ? 'today' : shortDate(on)}. Runs out about ${shortDate(runsOut(m))}.`); return render(); }
    case 'madeToday': { const who = st.dFor || 'Joan next door'; st.add = { step: 2, taps: 1, type: 'Dessert delivered', who, day: TODAY }; toast(`${who} and today are filled in. Tap which dessert.`); return go('add'); }
    case 'dessertForUse': { const v = String(document.getElementById('dForNew')?.value || '').replace(/\s+/g, ' ').trim().slice(0, 60); if (!v) return; st.dForTyping = false; st.dFor = v; return render(); }
  }
});

// The "which days use time off" step, filled in from her schedule.
function ptoDaysStep(a) {
  const fromDay = a.fromDay ?? (st.screen !== 'ptoAdd');
  return { ...a, fromDay, step: 'days', days: guessDays(a.first, a.last, ptoWork), someHours: a.someHours || 200 };
}

// Breaks and lunch: tap one to pick it, or drag it along the bar (5-minute steps).
let drag = null;
root.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('[data-drag]'); if (!b) return;
  const bar = b.parentElement, i = Number(b.dataset.drag);
  const bl = breaksOn(bar.dataset.day);
  drag = { b, i, day: bar.dataset.day, bl, x: e.clientX, w: bar.getBoundingClientRect().width, span: Number(bar.dataset.span), after: bl[i].after, moved: false };
  b.setPointerCapture(e.pointerId);
});
root.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) drag.moved = true;
  if (!drag.moved) return;
  const blk = drag.bl[drag.i], after = Math.max(0, Math.min(drag.span - blk.len, Math.round((drag.after + (dx / drag.w) * drag.span) / 5) * 5));
  drag.now = after; drag.b.style.left = `${((after + blk.len / 2) / drag.span) * 100}%`;
});
root.addEventListener('pointerup', () => {
  if (!drag) return;
  const d0 = drag; drag = null;
  if (d0.moved && d0.now != null) setBreak(d0.day, d0.i, { after: d0.now });
  render();
});

// Changing one block on one day: that day keeps its own copy (Monday's lunch stays put).
function setBreak(day, i, patch) {
  const bl = breaksOn(day).map((b) => ({ ...b }));
  Object.assign(bl[i], patch);
  st.dayBreaks = { ...st.dayBreaks, [day]: bl };
}
// Typed times (5-minute steps) and lengths on Breaks and lunch.
root.addEventListener('change', (e) => {
  const ds = e.target.dataset;
  if (contactViewChange(e, contactIoP)) return;
  if (ds.kf && st.kdraft && e.target.tagName === 'SELECT') { st.kdraft[ds.kf] = e.target.value; return render(); }
  // Labs' dropdowns: the date shown, the two dates, the two tests.
  if (['labDate', 'labA', 'labB'].includes(e.target.id)) { st[e.target.id] = Number(e.target.value); st.labAsk = null; return render(); }
  if (e.target.id === 'labTrend') { st.labTrend = e.target.value; return render(); }
  if (e.target.id === 'dFor') { if (e.target.value === '+') { st.dForTyping = true; render(); return document.getElementById('dForNew')?.focus(); } st.dForTyping = false; st.dFor = e.target.value; return render(); }
  if (e.target.id === 'vfDoctor' || e.target.id === 'vfKind') { st.vFilter = e.target.value || 'All visits'; return render(); }
  if (e.target.id === 'cTagMerge') return collMergePicked(ds.id, e.target.value);
  // A birthday's dates, as the app: the "turns" line under them follows at once.
  if (e.target.type === 'date' && ds.yf && st.bday) { bKeep(); return render(); }
  if (e.target.dataset.pf === 'relationPick' && st.pdraft) { personFieldPv(peopleIoP, 'relationPick', e.target.value); return render(); }
  if (e.target.id === 'mergeOther' && st.merge && e.target.value) { Object.assign(st.merge, { other: e.target.value, keepBday: '' }); return render(); }
  if (e.target.id === 'annivWhoMore' && st.anniv && e.target.value) { aKeep(); const x = st.anniv; if (!x.people.includes(e.target.value)) x.people = [...x.people, e.target.value].slice(x.newOpen ? -1 : -2); return render(); }
  if (e.target.type === 'date' && ds.nf && st.anniv) { aKeep(); return render(); }
  if (e.target.id === 'bdayWhoMore' && st.bday && e.target.value) { bKeep(); st.bday.pick = e.target.value; if (personP(e.target.value)) Object.assign(st.bday, bdayNamesP(personP(e.target.value).data)); return render(); }
  // What kind of bank account is this? Second tithe and credit card save at once (Jen, Nov 30).
  if (e.target.id === 'bankKind') {
    const v = e.target.value, a = BANKS.find((x) => x.id === ds.id); st.bankGroupFor = null;
    if (v === 'tithe' || v === 'card') { st.bankKind = null; st.bankAsk = null; st.kindOpen = null; st.bankLink[a.id] = { to: v }; toast(v === 'tithe' ? 'Saved. It counts in your second tithe now.' : 'Saved. It shows with your cards.'); return render(); }
    st.bankKind = v ? { acct: a.id, v } : null; return render();
  }
  if (e.target.id === 'bankTag') {
    const v = e.target.value;
    if (v === '+') { st.bankGroupFor = ds.id; st.bankGroupText = ''; return render(); }
    st.bankGroupFor = null; if (!v) return render();
    st.bankKind = null; st.bankAsk = null; st.kindOpen = null; st.bankLink[ds.id] = { to: 'bank', group: v === '-' ? undefined : v };
    toast(v === '-' ? 'Saved.' : `Saved. Tagged ${v}.`); return render();
  }
  if (ds.bt != null) {
    const bl = breaksOn(ds.day), after = afterAt(shiftOn(ds.day), e.target.value, bl[Number(ds.bt)].len);
    if (after == null) { toast('That time is outside work that day.'); return render(); }
    setBreak(ds.day, Number(ds.bt), { after }); return render();
  }
  if (ds.bl != null) { setBreak(ds.day, Number(ds.bl), { len: Number(e.target.value) }); return render(); }
});

function undoBar(text, fn) {
  st.undo = { text, fn }; clearTimeout(st.undoT); st.undoT = setTimeout(() => { st.undo = null; render(); }, 7000); // as the app (offerUndo)
}

async function saveContact() {
  const forPerson = st.cdraft.forPerson, { id, draft, family, names } = draftForSaveK(st.cdraft);
  delete draft.forPerson;
  const { contact, problems } = tidy(draft);
  if (problems.length) { st.msg = problems[0]; return render(); }
  const k = contact.kind, kindMap = { doctor: 'Doctor', pharmacy: 'Errand', person: 'Family', vendor: 'Home upkeep' };
  const was = id ? CONTACTS[id.slice(2)] : null, oldName = id ? id.slice(2) : null;
  CONTACTS[contact.name] = { kind: kindMap[k], sub: k === 'doctor' ? contact.specialty : kindLabel(k), office: contact.office, phone: contact.phone, canText: contact.canText, email: contact.email, address: addressText(contact.address), notes: contact.notes, portal: contact.portals[0] ? { ...contact.portals[0], for: 'Schedule, messages and results' } : null, uses: 0, last: { reason: k === 'doctor' ? 'Checkup' : 'Visit', time: '10:00', len: 30 } };
  if (was) {
    Object.assign(CONTACTS[contact.name], { uses: was.uses, last: was.last, sub: k === 'doctor' ? contact.specialty || was.sub : was.sub });
    // A new name is a new key here: her families and people follow it.
    if (oldName !== contact.name) {
      delete CONTACTS[oldName];
      for (const f of st.families) f.data.members = f.data.members.map((m) => (m === id ? 'c:' + contact.name : m));
      for (const p of st.people || []) if (p.data.contactId === id) p.data = { ...p.data, contactId: 'c:' + contact.name };
    }
  }
  const newId = 'c:' + contact.name;
  // A Person's names, Relationship to you and Kid or adult are kept on their person: the one she
  // added a phone number for, or theirs (one place, Jen, Dec 4).
  if (k === 'person') {
    const p = (forPerson && personP(forPerson)) || personOfContact(st.people, newId), base = p?.data || personRecord(contact.name, newId);
    putPersonP(p?.id || personForContactId(newId), { ...base, ...(names || { ...splitPersonName(contact.name), middle: '' }), relation: cleanRelation(contact.relation), kidAdult: cleanKidAdult(contact.kidAdult), contactId: newId });
  }
  if (k === 'person') await setFamilyK(contactIoP, personOfContact(st.people, newId)?.id, family); // a family's people are people (People P2)
  tidyPeopleP();
  toast(was ? 'Saved.' : `${contact.name} is in your contacts.`);
  const back = st.cfrom;
  st.msg = ''; st.cdraft = null;
  if (back === 'health') { st.htab = 'history'; st.hview = 'doctors'; return go('health'); }
  if (back === 'add' && st.add) { st.add.who = contact.name; st.add.step = 2; addTap(); return go('add'); }
  if (back === 'person' && forPerson) return go('person');
  st.contactBackP = back === 'contact' ? st.contactBackP || cListOfP(contact.name) : cListOfP(contact.name);
  st.who = contact.name; return go('contact');
}

function saveAdd() {
  const a = st.add;
  if (a.type === 'Reminder') {
    const rule = { 'Every week': { freq: 'weekly' }, 'Every 2 weeks': { freq: 'weekly', interval: 2 }, 'Every month': { freq: 'monthly' } }[a.repeat] || { freq: 'once' };
    st.own.push({ id: 'o' + Date.now(), title: a.title, rule: { ...rule, anchor: a.day }, time: a.time || '09:00' });
    a.summary = a.title;
  } else if (a.type === 'Dessert delivered') {
    st.deliveries.unshift({ date: a.day, d: a.reason, to: a.who });
    a.summary = `${a.reason} for ${a.who}`;
  } else {
    const home = AT_HOME.includes(a.reason) || a.where === 'home';
    const id = 'n' + Date.now();
    st.events.push({ id, date: a.day, time: a.time, who: a.who, reason: a.reason, exp: [], home, where: a.where || null, place: a.place || '', ...(a.car ? { car: a.car, carReminder: a.carReminder || '' } : {}) });
    a.summary = home ? `${a.reason} ${a.who}` : `${a.who} · ${a.reason}`; a.home = home;
    // "Is this for your car?" once, for an appointment with a shop she's had car service from (C2).
    const car = !a.car && !home ? carLinkWanted(carIo, a.who) : null;
    st.carLinkAsk = car ? { id, car } : null;
  }
  a.when = `${longDate(a.day)}${a.time ? ' at ' + t12(a.time) : ''}`;
  a.step = 5; render();
}

tidyPeopleP();
render();

// Add many at once: the list checked, from the box or the file Claude sent (as the app).
function cImportText(text) {
  const r = readImport(text, st.cItems, TODAY, { liveTagIds: liveTags(st.cTags).map((t) => t.id) });
  st.cImp = r.error ? { text, error: r.error } : { text, rows: r.rows.map((x) => ({ ...x, on: importStartsOn(x) })), mode: 'fill', skipped: r.skipped };
  window.scrollTo(0, 0); render();
}
// Pasting the list: taken straight into the box, as the app (a phone's own paste of thousands of
// short lines freezes it; Jen, Dec 2).
root.addEventListener('paste', (e) => {
  if (e.target.id !== 'cImportText' || !st.cImp) return;
  const text = e.clipboardData?.getData('text');
  if (!text) return;
  e.preventDefault();
  e.target.value = text; st.cImp.text = text;
});
// The file box is listened to from the moment she taps it, so a redraw while the phone's file
// picker is open can't lose the file; a file that can't be read says so (Jen, Dec 2).
root.addEventListener('click', (e) => {
  const f = e.target.id === 'cImportFile' ? e.target : null;
  if (!f || f.dataset.hooked) return;
  f.dataset.hooked = '1';
  f.addEventListener('change', async () => {
    const file = f.files?.[0];
    if (!file) return;
    toast('Reading the file…');
    let text;
    try { text = await file.text(); } catch { return toast('That file couldn’t be opened. Copy the list from Claude and paste it instead.'); }
    cImportText(text);
  });
});
// For tools/side-by-side.cjs: the same sample collection goes into the app.
globalThis.protoSample = () => ({ tags: st.cTags, buckets: st.cBuckets, items: st.cItems, list: SAMPLE_IMPORT, books: SAMPLE_BOOKS, products: SAMPLE_PRODUCTS, feast: { trips: st.feastTrips, stays: st.feastStays, places: st.feastPlaces, friends: st.feastFriends, shared: st.feastShared, backs: st.feastBacks, gifts: st.feastGifts, feastPlans: st.feastPlans, feastSvcs: st.feastSvcs, feastJournal: st.feastJournal, cash: st.cash, cashMoves: st.cashMoves, titheSetup: st.titheSetup, plans: st.plans, texp: st.texpList, contacts: cRecsP(), families: st.families, birthdays: st.birthdays, anniversaries: st.anniversaries, people: st.people } });
