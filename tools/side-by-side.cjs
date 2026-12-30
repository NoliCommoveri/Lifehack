// The prototype and the app, side by side (CLAUDE.md rule 3, "Match exactly", Jen, Dec 1).
// Claude runs this in its own session (Jen never does):
//   node tools/dev-server.mjs &            (the real app, on http://localhost:8787)
//   node public/prototype/build.mjs
//   NODE_PATH=$(npm root -g) node tools/side-by-side.cjs [folder for screenshots]
//   ONLY="Feast,Birthdays" ...   compares only the steps whose names have one of those words (the
//   screens the session touched, CLAUDE.md rule 3); the rest are still tapped through, not compared.
//   FEAST=1 ...   starts at Holy Days and the Feast trip (STUDY=1: at Bible study).
//   UNTIL=collection ...   stops after My Collection. PORT=8788 uses a dev server on that port, so
//   two parts can run at once, each with its own server.
// It opens the prototype and the real app at phone width on the same day with the same sample
// data, taps the same things on both, and compares each screen: its title, the page's HTML (only
// the spacing between tags ignored), the Undo bar and messages, and that nothing is wider than the
// phone. Add steps for each screen a session touches; every line must end ✓.
// The dev server lets a few new households set up, then refuses: restart it between runs.
// Side by side: the prototype and the real app on the same day with the same sample data. Each step
// taps the same thing on both, then compares what the screen shows (title, the page's HTML with only
// the spacing between tags ignored, the Undo bar and any message).
const { chromium } = require('playwright');
// The real app on the dev server: a new household, PIN 111111, set up on the prototype's day
// (Fri 12/04/2026, 8:30 am in New York).
async function openApp(b) {
  const p = await b.newPage({ viewport: { width: 360, height: 860 } });
  await p.clock.install({ time: new Date('2026-12-04T13:30:00Z') });
  p.on('pageerror', (e) => console.log('APP ERR', e.message));
  await p.goto(`http://localhost:${process.env.PORT || 8787}/#invite=dev`); await p.waitForTimeout(800);
  await p.click('[data-act="setupNew"]'); await p.waitForTimeout(300);
  for (let r = 0; r < 2; r++) { for (let i = 0; i < 6; i++) { await p.click('[data-act="key"][data-k="1"]'); await p.waitForTimeout(80); } await p.waitForTimeout(700); }
  await p.waitForTimeout(2500);
  p.sheet = (await p.innerText('.recovery')).split(/\s+/).join(' ');
  await p.click('[data-act="recoveryDone"]'); await p.waitForTimeout(800);
  return p;
}

const FRIDAY = '2026-12-04';
const add = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const w = (back, lb, note = '') => ({ id: 'w' + back, date: add(FRIDAY, -back), lb, note });
const c = (id, back, time, mood, symptoms = [], note = '', other = '') => ({ id, date: add(FRIDAY, -back), time, mood, sick: symptoms.length > 0, symptoms, other, note });
const WEIGHT = [w(122, 191.2), w(108, 190.4), w(94, 189.6), w(80, 188.8, 'After vacation'), w(66, 188.2), w(52, 187), w(38, 186.4), w(24, 185.2), w(17, 184.6), w(10, 183.8), w(3, 183), w(0, 182.4, 'Before breakfast')];
const FEEL = [c('f1', 0, '08:15', 4, [], 'Slept well.'), c('f2', 1, '08:05', 3, ['tired']), c('f3', 1, '19:40', 4, [], 'Dinner with Jen.'), c('f4', 2, '07:50', 2, ['nose', 'cold'], 'Stayed home from work.'), c('f5', 2, '14:30', 2, ['headache', 'else'], '', 'Sore throat'), c('f6', 3, '09:10', 1, ['cold', 'else', 'tired'], 'Called the doctor.', 'sore throat '), c('f7', 3, '20:00', 2, ['cold']), c('f8', 4, '08:30', 3, ['headache']), c('f9', 6, '10:00', 5, [], 'Sabbath services, saw everyone.'), c('f10', 9, '08:00', 4)];

// New records get random ids on each side; those are left out.
// A tap written as data-go="x" (prototype) or data-act="go" data-to="x" (app) is the same tap; the
// prototype's data-what only words its "In the app, this prints" toast, so it's left out too.
// Ids made on each side (a new place in a chip) are random too.
const norm = (h) => h.replace(/data-v="(?:f\d{13}[a-z0-9]*|(?=[\w-]*[A-Z\d])[\w-]{16})"/g, 'data-v="new"').replace(/data-sit="w[a-z0-9]{8,}"/g, 'data-sit="new"').replace(/data-r="(?!rv\d)[^"]*"/g, 'data-r="new"').replace(/data-go="([^"]*)"/g, 'data-act="go" data-to="$1"').replace(/ data-what="[^"]*"/g, '').replace(/data-id="(?![wf]\d{1,3}")[^"]*"/g, 'data-id="new"').replace(/>\s+</g, '><').replace(/\s+/g, ' ').trim();
async function snap(p) {
  return p.evaluate(() => {
    const main = document.querySelector('#app main');
    return { title: document.querySelector('.bar h1')?.innerText.trim() || '', back: document.querySelector('.bar [data-to], .bar [data-go]')?.dataset.to || document.querySelector('.bar [data-go]')?.dataset.go || '', main: main ? main.outerHTML : '(no page)', undo: document.querySelector('.undo span')?.innerText || '', toast: document.querySelector('.toast')?.innerText || '' };
  });
}
const SHOTS = process.argv[2] || require('node:os').tmpdir();
(async () => {
  const b = await chromium.launch();
  // ---- the app ----
  const app = await openApp(b);
  await app.click('[data-act="payLater"]'); await app.waitForTimeout(500);
  await app.click('[data-act="setTz"] >> text=Eastern'); await app.waitForTimeout(1000);
  await app.evaluate(async ({ WEIGHT, FEEL }) => {
    const store = await import('/js/core/store.js'); const ui = await import('/js/screens/ui.js'); const wl = await import('/js/screens/wellness.js');
    for (const { id, ...d } of WEIGHT) await store.put('weight', d, { id, date: d.date });
    for (const { id, ...d } of FEEL) await store.put('feel', d, { id, date: d.date });
    await store.put('sugar', { date: '2026-12-04', time: '07:05', value: 113, tag: 'Fasting', note: '' }, { date: '2026-12-04' });
    // The prototype's sample readings and range (Jen, Dec 1): 14 fasting mornings and two after a meal.
    const day = (n) => { const d = new Date('2026-12-04T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
    for (let i = 13; i >= 1; i--) await store.put('sugar', { date: day(i), time: '07:05', value: Math.round(116 + 11 * Math.sin(i / 2.1) + ((i * 7) % 9) - 4 - (13 - i) * 0.4), tag: 'Fasting', note: '' }, { date: day(i) });
    for (const [n, time, value] of [[1, '13:10', 162], [3, '18:40', 124]]) await store.put('sugar', { date: day(n), time, value, tag: 'After a meal', note: '' }, { date: day(n) });
    await store.put('health', { range: { lo: 80, hi: 130 }, alert: { lo: 70, hi: 250 }, allergies: '' }, { id: 'health-setup' });
    await (await import('/js/screens/health.js')).loadHealth();
    ui.st.settings.name = 'Mom';
    await wl.hvIo.saveSetup({ goalLb: 170, feelRemind: '' });
    await wl.loadWellness();
    // Work, as the prototype's sample: schedules A to D, this week on D (her usual), breaks on 11/30 and 12/01, time off.
    const PRESETS = [{ id: 'A', name: 'Schedule A', start: '07:00', end: '15:30', days: [1, 2, 3, 4, 5] }, { id: 'B', name: 'Schedule B', start: '08:00', end: '16:30', days: [1, 2, 3, 4, 5] }, { id: 'C', name: 'Schedule C', start: '09:00', end: '17:30', days: [1, 2, 3, 4, 5] }, { id: 'D', name: 'Schedule D', start: '11:00', end: '20:00', days: [1, 2, 3, 4, 5] }];
    const dayBreaks = { '2026-11-30': [{ kind: 'break1', label: 'Break', after: 100, len: 15 }, { kind: 'lunch', label: 'Lunch', after: 120, len: 30 }, { kind: 'break2', label: 'Break', after: 375, len: 15 }], '2026-12-01': [{ kind: 'break1', label: 'Break', after: 60, len: 15 }, { kind: 'lunch', label: 'Lunch', after: 80, len: 30 }, { kind: 'break2', label: 'Break', after: 390, len: 15 }] };
    await store.put('work', { presets: PRESETS, blocks: [{ kind: 'break1', label: 'Break', after: 120, len: 15 }, { kind: 'lunch', label: 'Lunch', after: 240, len: 30 }, { kind: 'break2', label: 'Break', after: 390, len: 15 }], dayBreaks, usualId: 'D' }, { id: 'work-setup' });
    await store.put('work_weeks', { templateId: 'D' }, { id: 'week-2026-11-29', date: '2026-11-29' });
    await store.put('pto', { method: 'paycheck', hoursEach: 308, monthDay: 1, startHours: 4800, startDate: '2026-12-03', fullDayHours: 800, yearEnd: 'reset', carryMax: null, rates: [{ from: '2026-12-03', method: 'paycheck', monthDay: 1, hoursEach: 308 }, { from: '2027-03-01', method: 'paycheck', monthDay: 1, hoursEach: 338 }] }, { id: 'pto-setup' });
    for (const u of [{ date: '2026-11-13', hours: 800, full: true, groupId: 'g0', note: '' }, { date: '2026-12-04', hours: 200, full: false, groupId: 'g1', note: '' }, { date: '2026-12-23', hours: 800, full: true, groupId: 'g2', note: '' }]) await store.put('pto_used', u, { date: u.date });
    for (const h of [{ date: '2026-12-24', name: 'Christmas Eve' }, { date: '2026-12-25', name: 'Christmas Day' }, { date: '2027-01-01', name: "New Year's Day" }, { date: '2027-05-31', name: 'Memorial Day' }]) await store.put('company_holidays', h, { date: h.date });
    const work = await import('/js/screens/work.js'); await work.loadWork(); await work.loadPto();
    ui.render();
  }, { WEIGHT, FEEL });
  // ---- the prototype ----
  const pr = await b.newPage({ viewport: { width: 400, height: 860 } });
  pr.on('pageerror', (e) => console.log('PROTO ERR', e.message));
  await pr.goto(require('node:url').pathToFileURL(require('node:path').join(__dirname, '../public/prototype/index.html')).href); await pr.waitForTimeout(500);
  await pr.click('[data-act="unlock"]'); await pr.waitForTimeout(300);
  await pr.evaluate(() => {}); // the prototype's name is already Mom

  const both = async (fn) => { await fn(app, 'app'); await fn(pr, 'proto'); await app.waitForTimeout(350); await pr.waitForTimeout(350); };
  const tap = (sel) => both(async (p) => { const el = await p.$(sel); if (!el) throw new Error('missing ' + sel); await el.dispatchEvent('click'); });
  const goHealth = () => both(async (p, who) => { await (await p.$(who === 'app' ? '.menu [data-to="health"]' : '.menu [data-go="health"]')).dispatchEvent('click'); });
  const fill = (sel, v) => both(async (p) => { await p.fill(sel, v); });
  let diffs = 0, checked = 0;
  const ONLY = (process.env.ONLY || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
  const want = (name) => !ONLY.length || ONLY.some((x) => name.toLowerCase().includes(x));
  const check = async (name, opts = {}) => {
    if (!want(name)) return;
    const a = await snap(app), q = await snap(pr); checked++;
    // opts.part: only that part of the page (Today's Bible study bar, when the cards around it come from skipped steps).
    if (opts.part) { const pick = (p) => p.evaluate((sel) => document.querySelector(sel)?.outerHTML || '(none)', opts.part); a.main = await pick(app); q.main = await pick(pr); }
    const out = [];
    if (a.title !== q.title) out.push(`title: app "${a.title}" / prototype "${q.title}"`);
    if (norm(a.main) !== norm(q.main)) {
      const x = norm(a.main), y = norm(q.main); let i = 0; while (i < x.length && x[i] === y[i]) i++;
      out.push(`page differs at ${i}:\n   app:   …${x.slice(Math.max(0, i - 120), i + 200)}\n   proto: …${y.slice(Math.max(0, i - 120), i + 200)}`);
    }
    if (a.undo !== q.undo) out.push(`undo: app "${a.undo}" / prototype "${q.undo}"`);
    const wide = await app.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (wide) out.push('the app page is wider than the phone');
    if (opts.toast && a.toast !== q.toast) out.push(`toast: app "${a.toast}" / prototype "${q.toast}"`);
    if (opts.shot) { await app.screenshot({ path: `${SHOTS}/${opts.shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${opts.shot}-proto.png`, fullPage: true }); }
    console.log(out.length ? `✗ ${name}\n  ${out.join('\n  ')}` : `✓ ${name}`); diffs += out.length ? 1 : 0;
  };
  // Today's Health card: the weight line.
  const card = async (p, who) => p.evaluate((who) => document.querySelector(who === 'app' ? '[data-to="health"].icard' : '.icard[data-go="health"]')?.innerText, who);
  { const a = await card(app, 'app'), q = await card(pr, 'proto'); const wa = (a || '').split('\n').find((l) => l.startsWith('Weight')), wq = (q || '').split('\n').find((l) => l.startsWith('Weight')); checked++; console.log(wa && wa === wq ? `✓ Today's Health card: "${wa}"` : `✗ Today's Health card: app "${wa}" / prototype "${wq}"`); if (!(wa && wa === wq)) diffs++; }
  await goHealth();
  { const a = await snap(app), q = await snap(pr); const tabs = (s) => norm(s.main).match(/<div class="htabs six".*?<\/div>/)?.[0]; checked++; console.log(tabs(a) && tabs(a) === tabs(q) ? '✓ tabs on sugar' : '✗ tabs on sugar'); await app.screenshot({ path: `${SHOTS}/sugar-app.png` }); await pr.screenshot({ path: `${SHOTS}/sugar-proto.png` }); }
  // Blood sugar's chart: every reading, fasting on the line, the others hollow; tap a dot for its hint (Jen, Dec 1).
  const chartOf = (p) => p.evaluate(() => { const c = document.querySelector('#app main svg.chart'); return c ? c.outerHTML + c.nextElementSibling.outerHTML : ''; });
  const sameChart = async (name, shot) => { const a = norm(await chartOf(app)), q = norm(await chartOf(pr)); checked++; const ok = a && a === q; console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   ${a.slice(0, 400)}\n   proto: ${q.slice(0, 400)}`); if (!ok) diffs++; await app.screenshot({ path: `${SHOTS}/${shot}-app.png` }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png` }); };
  await sameChart('sugar chart', 'sugar-chart');
  await tap('[data-act="sgTip"][data-k="2026-12-03 13:10"]'); await sameChart('sugar chart, 162 after a meal tapped', 'sugar-tip');
  await tap('[data-act="sgTip"][data-k="2026-12-03 13:10"]'); await sameChart('sugar chart, hint closed', 'sugar-tip-closed');
  await tap('[data-act="htab"][data-t="weight"]'); await check('Weight tab, 3 months', { shot: 'weight' });
  for (const k of ['1m', '6m', '1y']) { await tap(`[data-act="wtRange"][data-k="${k}"]`); await check(`Weight tab, ${k}`); }
  await tap('[data-act="wtMore"]'); await check('Weight tab, See more');
  await tap('[data-act="wtAdd"]'); await check('Add a weigh-in', { shot: 'weighin' });
  await fill('#wtLb', '999'); await tap('[data-act="wtSave"]'); await check('Add a weigh-in, too heavy');
  await fill('#wtLb', '181.6'); await fill('#wtNote', 'After a walk'); await tap('[data-act="wtSave"]'); await check('Weight tab after saving 181.6');
  await tap('[data-act="wtOpen"][data-id="w3"]'); await check('Change weigh-in');
  await tap('[data-act="wtDelete"]'); await check('Weight tab after deleting one');
  await tap('[data-act="wtGoalOpen"]'); await check('Your goal weight');
  await fill('#wtGoal', '175'); await tap('[data-act="wtGoalSave"]'); await check('Weight tab with goal 175', { toast: true });
  await tap('[data-act="htab"][data-t="feel"]'); await check('Feel tab', { shot: 'feel' });
  await tap('[data-act="flMonth"][data-n="-1"]'); await check('Feel tab, November');
  await tap('[data-act="flMonth"][data-n="1"]'); await tap(`[data-act="flDayOpen"][data-d="${add(FRIDAY, -3)}"]`); await check('A day of check-ins', { shot: 'feelday' });
  await tap('[data-act="flOpen"][data-id="f6"]'); await check('Change check-in', { shot: 'feeledit' });
  await tap('[data-act="flMood"][data-n="2"]'); await tap('[data-act="flSave"]'); await check('Back on the day after a change');
  await goHealth(); await tap('[data-act="flAdd"]'); await check('How are you feeling? (new)');
  await tap('[data-act="flMood"][data-n="3"]'); await tap('[data-act="flSick"][data-v="1"]'); await check('Feeling sick: Yes');
  await tap('[data-act="flSym"][data-id="dizzy"]'); await tap('[data-act="flSym"][data-id="else"]'); await check('Something else picked');
  await tap('[data-act="flSave"]'); await check('Something else with no words');
  await fill('#flOther', '  Sore   THROAT'); await fill('#flNote', 'Second cup of tea.'); await tap('[data-act="flSave"]'); await check('Feel tab after a new check-in');
  await tap('[data-act="flPrintOpen"]'); await check('Print how I feel, by day', { shot: 'print' });
  await tap('[data-act="flBy"][data-v="symptom"]'); await check('Print, by symptom', { shot: 'printsym' });
  await tap('[data-act="flQuick"][data-k="7"]'); await check('Print, last 7 days');
  await tap('[data-act="flQuick"][data-k="3m"]'); await check('Print, last 3 months');
  await goHealth(); await tap('[data-act="flRemOpen"]'); await check('Daily reminder, off');
  await tap('[data-act="flRemOn"][data-v="1"]'); await check('Daily reminder, on');
  await tap('[data-act="flRemSave"]'); await check('Feel tab with the reminder on', { toast: true });
  for (const t of ['meds', 'labs', 'history']) { await tap(`[data-act="htab"][data-t="${t}"]`); const a = await snap(app), q = await snap(pr); const tabs = (s) => norm(s.main).match(/<div class="htabs six".*?<\/div>/)?.[0]; checked++; console.log(tabs(a) && tabs(a) === tabs(q) ? `✓ tabs on ${t}` : `✗ tabs on ${t}`); }
  // ---- Work: future weeks ----
  const goWork = (to) => both(async (p, who) => { await p.evaluate(({ who, to }) => { const el = document.createElement('button'); if (who === 'app') { el.dataset.act = 'go'; el.dataset.to = to; } else el.dataset.go = to; document.querySelector('#app').append(el); el.click(); }, { who, to }); });
  // STUDY=1: only the Bible study screens (Quizzes to Every date, then the rest of Bible study):
  // the steps before them are skipped, not tapped through.
  // FEAST=1: starts at Holy Days and the Feast trip (with the bank, bills and cards put in first).
  if (!process.env.STUDY && !process.env.FEAST) {
  await goWork('workWeek'); await check("This week's times", { shot: 'week' });
  await tap('[data-act="wkMove"][data-n="1"]'); await check("Next week's times (not set: usual)", { shot: 'week2' });
  await tap('[data-act="pickWeek"][data-id="B"]'); await check('Next week set to B');
  await tap('[data-act="wkMove"][data-n="1"]'); await tap('[data-act="wkMove"][data-n="1"]'); await check('Week of 12/20 (holidays, time off)');
  await tap(`[data-act="changeDay"][data-d="2026-12-21"]`); await check('Change a day ahead');
  await tap('[data-act="dayTo"][data-id="A"]'); await check('A day ahead changed');
  await tap(`[data-act="changeDay"][data-d="2026-12-22"]`); await fill('#hStart', '10:00'); await fill('#hEnd', '14:00'); await tap('[data-act="hoursSave"]'); await check('Hours typed for a day ahead');
  for (let i = 0; i < 8; i++) await tap('[data-act="wkMove"][data-n="1"]').catch(() => {});
  await check('8 weeks ahead (no arrow past it)');
  await goWork('workSun'); await check('Sunset almanac');
  await both(async (p, who) => { await (await p.$(who === 'app' ? '[data-act="winter"]' : '[data-act="winter"]')).dispatchEvent('click'); });
  await goWork('workWeek'); await check('8 weeks ahead with Winter Fridays');
  for (let i = 0; i < 8; i++) await tap('[data-act="wkMove"][data-n="-1"]').catch(() => {});
  await tap('[data-act="wkMove"][data-n="1"]'); await check('Next week with Winter Fridays');
  await goWork('workBreaks'); await check('Breaks and lunch, next week', { shot: 'breaks2' });
  await tap('[data-act="wkMove"][data-n="-1"]'); await check('Breaks and lunch, this week');
  }
  if (!process.env.STUDY) {
  // ---- Money: Which card should I use? (Phase 15) ----
  // The app gets the prototype's sample: its bank (BANKS, read from proto.js), its cards, bills,
  // pay schedule with two accounts, last paycheck and checks.
  const protoSrc = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/prototype/proto.js'), 'utf8');
  const BANKS = Function(`return ${protoSrc.match(/\nconst BANKS = (\[[\s\S]*?\n\]);/)[1]}`)();
  await app.evaluate(async ({ BANKS }) => {
    const store = await import('/js/core/store.js'); const ui = await import('/js/screens/ui.js'); const money = await import('/js/core/money.js');
    const bal = await import('/js/screens/balances.js'); const ms = await import('/js/screens/money.js'); const bank = await import('/js/core/bank.js');
    ui.st.settings.pay = { frequency: 'biweekly', lastPaid: '2026-11-27', weekend: 'before', days: [1, 15], day: 1, since: '2026-11-01', deposits: [{ id: 'a', name: 'Chime', daysBefore: 2, fixed: 400 }, { id: 'b', name: 'Wells Fargo checking', daysBefore: 1, fixed: null }] };
    await store.saveSettings(ui.st.settings);
    await store.put('paychecks', { payday: '2026-11-27', total: 1200, deposits: { a: { amount: 400, on: '2026-11-25' }, b: { amount: 800, on: '2026-11-26' } } }, { id: 'paycheck-2026-11-27' });
    const bill = (name, amount, nextDue, x = {}) => money.cleanBill({ ...money.emptyBill(nextDue), name, amount: String(amount), nextDue, ...x }).record;
    const bills = [['Internet', 70, '2026-12-03', { accountId: 'a', statementName: 'Comcast' }], ['Electric', 118, '2026-12-07', { accountId: 'a', varies: true, statementName: 'EPB' }], ['Phone', 60, '2026-12-09', { accountId: 'b' }],
      ['Water', 40, '2027-03-03', { accountId: 'b', every: 3, payments: [{ due: '2026-12-03', paidOn: '2026-12-03', amount: 40 }] }], ['Car insurance', 412, '2027-02-14', { accountId: 'b', every: 6, statementName: 'GEICO' }]];
    for (const [n, a, d, x] of bills) { const r = bill(n, a, d, x); r.accountId = x.accountId; await store.put('bills', r, { id: 'bill-' + n }); }
    const card = (id, x) => { const r = money.cleanCard({ minPayment: '25', ...x }, '2026-12-04').record; r.accountId = 'b'; return store.put('accounts', r, { id }); };
    // Not marked paid here: the app logs it from Discover's own payment row, as it does for her.
    await card('b4', { name: 'Discover card', last4: '4417', apr: '24.99', dueDay: 2, nextDue: '2026-12-02', minPayment: '35', limit: '3000', cashBack: '1', closeDay: '7' });
    await card('b6', { name: 'Visa card', last4: '7721', apr: '19.99', dueDay: 21, nextDue: '2026-12-21', minPayment: '40', limit: '2500' });
    await card('b7', { name: "Kohl's card", last4: '2210', apr: '29.99', promoApr: '0', promoEnds: '2027-03-31', promoKind: 'deferred', promoFor: 'purchases', dueDay: 18, nextDue: '2026-12-18', minPayment: '25', limit: '800', storeName: 'Kohl’s', storePct: '15' });
    for (const c of [{ id: 'k1', data: { acct: 'wf', amount: 120, to: 'Church', checkNo: '1042', written: '2026-11-30', note: '', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [] } },
      { id: 'k2', data: { acct: 'wf', amount: 30, to: 'Joan next door', checkNo: '1043', written: '2026-12-02', note: 'Half the yard man', status: 'pending', clearedOn: '', auto: false, tx: null, notTx: [] } },
      { id: 'k3', data: { acct: 'wf', amount: 45, to: 'Bug Busters', checkNo: '1041', written: '2026-11-25', note: 'Quarterly spray', status: 'cleared', clearedOn: '2026-12-02', auto: true, tx: { key: 'wf|6', day: '2026-12-02', pending: false }, notTx: [] } }]) await store.put('checks', c.data, { id: c.id });
    const links = { wf: { to: 'dep:b' }, ch: { to: 'dep:a' }, tr: { to: 'tithe' }, al: { to: 'bank', group: 'Savings' }, rs: { to: 'bank', group: 'Savings' }, ws: { to: 'bank', group: 'Not in use' }, ft: { to: 'bank', group: 'Not in use' }, fd: { to: 'bank', group: 'Retirement' }, dc: { to: 'card:b4', auto: true }, co: { to: 'card', limit: 1000 }, ci: { to: 'card:b6', auto: true }, ax: { to: 'card' }, ko: { to: 'card:b7', auto: true }, tg: { to: 'card' } };
    for (const [acct, l] of Object.entries(links)) await store.put('bankLinks', { acct, hidden: false, ...l }, { id: await bank.linkId(acct) });
    const at = (ago) => Date.UTC(2026, 11, 4 - ago, 17);
    const accounts = BANKS.map((a) => ({ id: a.id, name: a.name, org: a.name.split(' ')[0], conn: 'C' + a.id, balanceDate: Date.now() - (a.stale || 0) * 86400000,
      balance: a.kind === 'card' ? -(a.posted ?? a.bal) : (a.posted ?? a.bal),
      tx: a.tx.map((t, i) => ({ id: String(i), amount: a.kind === 'card' ? -t[1] : t[1], desc: t[2], posted: at(t[0]), ...(t[3] ? { pending: true } : {}) })) }));
    ui.st.bankSnap = { v: 1, fetchedAt: Date.UTC(2026, 11, 4, 12, 2), errors: [...BANKS.filter((a) => a.retry).map((a) => ({ code: 'act.failed', msg: 'Failed to get account information. Try again later.', conn: '', acct: a.id })), ...BANKS.filter((a) => a.signIn).map((a) => ({ code: 'con.auth', msg: a.signIn, conn: 'C' + a.id, acct: '' }))], accounts }; // 7:02 am, the prototype's last check
    ui.st.bankState = { connected: true, ready: true, status: 'ok' }; ui.st.bankAt = Date.now(); ui.st.synced = true;
    await ms.loadMoney(); await bal.loadLinks(); await ms.autoCardPayments();
    // The prototype's sample second tithe move (titheMoves in proto.js): $120 into Truist on 11/14,
    // for the 11/13 paycheck. The app finds the Wells Fargo money out itself, as it does for her.
    const tr = accounts.find((a) => a.id === 'tr'), into = tr.tx.find((t) => t.amount === 120 && new Date(t.posted).toISOString().slice(0, 10) === '2026-11-14');
    if (into) {
      const move = { payday: '2026-11-13', amount: 120, on: '2026-11-14', auto: true, tx: 'tr|' + into.id };
      const out = bal.moveOutFor(move.tx);
      await store.put('tithe_moves', out ? { ...move, txOut: out } : move, { id: 'tithe-move-2026-11-13', date: '2026-11-13' });
      await (await import('/js/screens/tithes.js')).loadTithes();
    }
    ui.render();
  }, { BANKS });
  const shown = (p) => p.evaluate(() => { const m = document.querySelector('#app main'); return m.innerText + '\n' + [...m.querySelectorAll('button, select')].map((x) => x.className + '|' + (x.getAttribute('style') || '') + '|' + (x.getAttribute('aria-pressed') || '')).join('\n'); });
  const checkShown = async (name, shot) => { if (!want(name)) return; const a = await shown(app), q = await shown(pr); checked++; const ok = a === q; let i = 0; while (i < a.length && a[i] === q[i]) i++; console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   …${a.slice(Math.max(0, i - 80), i + 160)}\n   proto: …${q.slice(Math.max(0, i - 80), i + 160)}`); if (!ok) diffs++; await app.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); };
  if (!process.env.FEAST) {
  // ---- Money: Outstanding checks, the purple My money places tile, an account's big number (Jen, Dec 1) ----
  await goWork('money');
  const glanceLine = (p, label) => p.evaluate((label) => [...document.querySelectorAll('#app main .kv')].find((b) => b.querySelector('span')?.innerText === label)?.innerText || '', label);
  for (const label of ['In the bank', 'Regular spending accounts', 'Outstanding checks', 'Retirement']) { const a = await glanceLine(app, label), q = await glanceLine(pr, label); checked++; const ok = a && a === q; console.log(ok ? `✓ Money at a glance: "${a.replace('\n', ' ')}"` : `✗ Money at a glance ${label}: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
  // Each paycheck account's "About $X to spend until …" line (Chime's pending deposit counted; the Discover payment not taken off twice).
  { const spend = (p) => p.evaluate(() => [...document.querySelectorAll('#app main [data-act="spendOpen"]')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
    const a = await spend(app), q = await spend(pr); checked++; const ok = a && a === q; console.log(ok ? `✓ To spend: ${a}` : `✗ To spend: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
  { const order = (p) => p.evaluate(() => [...document.querySelectorAll('#app main .kv > span:first-child')].map((x) => x.innerText).filter((t) => /^(In the bank|Regular spending accounts|Outstanding checks)$/.test(t)).join(' > '));
    const a = await order(app), q = await order(pr); checked++; const ok = a === 'In the bank > Regular spending accounts > Outstanding checks' && a === q; console.log(ok ? `✓ Order: ${a}` : `✗ Order: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
  { const afterGone = !(await glanceLine(app, 'After outstanding checks')) && !(await glanceLine(pr, 'After outstanding checks')); checked++; console.log(afterGone ? '✓ No "After outstanding checks" line' : '✗ "After outstanding checks" still shows'); if (!afterGone) diffs++; }
  const placesTile = (p) => p.evaluate(() => { const t = document.querySelector('#app main .tile[data-to="places"], #app main .tile[data-go="places"]'); const prev = t?.previousElementSibling; return t ? `${t.className} | ${t.innerText.replace(/\n/g, ' ').replace(/ · \d+ envelopes?$/, '')} | top ${Math.round(t.getBoundingClientRect().top - prev.getBoundingClientRect().top)} | after ${prev.innerText.split('\n')[0]}` : ''; });
  { const a = await placesTile(app), q = await placesTile(pr); checked++; const ok = a && a === q && / top 0 \| after Tithes$/.test(a) && /t-purple/.test(a); console.log(ok ? `✓ My money places tile: ${a}` : `✗ My money places tile: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
  await app.screenshot({ path: `${SHOTS}/money-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/money-proto.png`, fullPage: true });
  // Balances, an account's page and the check form name some buttons and boxes differently inside (bankSite/bankFix, bankMatch/placeFor, ckTo/data-ckf):
  // what each shows, word for word, and each button's look, is compared instead.
  // Card names with their bank and last 4, and a card payment her checking doesn't show yet (Jen, Dec 22).
  await tap('[data-act="spendOpen"][data-id="b"]');
  { const lines = (p) => p.evaluate(() => document.querySelector('#app main [data-act="spendOpen"][data-id="b"]').parentElement.innerText.replace(/\s+/g, ' ').trim());
    const a = await lines(app), q = await lines(pr); checked++; const ok = a === q && /Discover card, paid online, not at the bank yet/.test(a); console.log(ok ? `✓ To spend, opened: ${a.slice(0, 260)}` : `✗ To spend, opened\n   app:   ${a}\n   proto: ${q}`); if (!ok) diffs++; }
  await app.screenshot({ path: `${SHOTS}/spend-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/spend-proto.png`, fullPage: true });
  await both(async (p) => { await p.evaluate(() => [...document.querySelectorAll('#app main [data-act="txFind"]')].at(-1).click()); }); await app.waitForTimeout(300);
  await checkShown('Money: Find it for the Discover payment', 'findit');
  for (const [to, name] of [['bills', 'Bills and cards'], ['places', 'My money places']]) { await goWork(to);
    const names = (p) => p.evaluate(() => [...document.querySelectorAll('#app main [data-act="cardPage"], #app main [data-act="cardFromBank"]')].map((x) => x.innerText.split('\n')[0].trim()).join(' | '));
    const a = await names(app), q = await names(pr); checked++; const ok = a && a === q && /Visa card · Citi ••7721/.test(a); console.log(ok ? `✓ ${name}, card names: ${a}` : `✗ ${name}, card names\n   app:   ${a}\n   proto: ${q}`); if (!ok) diffs++;
    await app.screenshot({ path: `${SHOTS}/names-${to}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/names-${to}-proto.png`, fullPage: true }); }
  await goWork('checks'); await check('Outstanding checks', { shot: 'checks' });
  await tap('[data-act="ckAdd"][data-back="checks"]'); await checkShown('Write a new check from Outstanding checks (no account yet)', 'ckadd');
  for (const k of ['2', '5']) await tap(`[data-act="ckPad"][data-k="${k}"]`);
  await tap('[data-act="ckSave"]'); await checkShown('Save with no account picked', 'ckadd-err');
  await tap('[data-act="ckAcct"][data-acct="wf"]'); await checkShown('Wells Fargo checking picked', 'ckadd-wf');
  await tap('[data-act="ckSave"]'); await check('Back on Outstanding checks with the new $25 check', { shot: 'checks1' });
  await tap('[data-act="ckAdd"][data-back="checks"]'); await tap('[data-act="go"][data-to="checks"], [data-go="checks"]'); await check('Cancel comes back to Outstanding checks');
  await tap('[data-act="ckPage"][data-id="k1"]'); await check('A check opened from Outstanding checks');
  await tap('[data-act="ckClear"]'); await check('Back on Outstanding checks after Mark cleared', { shot: 'checks2' });
  await goWork('balances'); await checkShown('Balances, Accounts', 'balances');
  // Capital One couldn't be read this time: a note that clears by itself, no Reconnect (Jen, Dec 4).
  await tap('[data-act="bankTab"][data-k="card"]'); await checkShown('Balances, Cards (Capital One couldn’t update this time)', 'balances-cards');
  await tap('[data-act="bankTab"][data-k="bank"]');
  await goWork('places'); await tap('[data-act="placeBank"][data-id="wf"]'); await checkShown('Wells Fargo checking in My money places', 'placebank');
  await goWork('places'); await tap('[data-act="placeBank"][data-id="tr"]'); await check('Truist savings in My money places (no checks)');
  await goWork('money');
  await tap('[data-act="wcOpen"]'); await check('Which card should I use? (empty)', { shot: 'wc0' });
  await fill('#wcAmt', '700'); await check('Which card: $700 somewhere else', { shot: 'wc1' });
  await tap('[data-act="wcFold"]'); await check('Which card: the first payment, worked out');
  await tap('[data-act="wcStore"][data-v="Kohl’s"]'); await check("Which card: $700 at Kohl's");
  await tap('[data-act="wcStep"][data-n="1"]'); await check('Which card: 9 months');
  await tap('[data-act="wcBy"][data-v="amount"]'); await check('Which card: $125 a month', { shot: 'wc2' });
  for (let i = 0; i < 4; i++) await tap('[data-act="wcStep"][data-n="-1"]');
  await check('Which card: $25 a month (none passes)');
  await tap('[data-act="wcWeeklyEdit"]'); await check('Everyday spending: Change');
  await fill('#wcWeekly', 'lots'); await tap('[data-act="wcWeeklySave"]'); await check('Everyday spending: not a number');
  await fill('#wcWeekly', '150'); await tap('[data-act="wcWeeklySave"]'); await check('Everyday spending: $150 typed', { toast: true });
  await tap('[data-act="wcWeeklyEdit"]'); await tap('[data-act="wcWeeklyClear"]'); await check("Everyday spending: back to Lifehack's", { toast: true });
  // The card page and form: the rewards lines and box.
  const sect = async (p, re) => p.evaluate((src) => { const m = document.querySelector('#app main')?.innerText || ''; return m; }, '');
  await goWork('bills');
  await both(async (p, who) => { const el = await p.$(who === 'app' ? '[data-act="cardPage"][data-id="b4"]' : '[data-act="cardPage"][data-id="b4"]'); if (!el) throw new Error(who + ': no Discover row'); await el.dispatchEvent('click'); });
  { const a = await sect(app), q = await sect(pr); const pick = (t) => t.split('\n').filter((l) => /Cash back|Store discount|Statement closes|^1%|On the 7th/.test(l)).join(' | '); checked++; console.log(pick(a) && pick(a) === pick(q) ? `✓ Discover's page: ${pick(a)}` : `✗ Discover's page: app "${pick(a)}" / prototype "${pick(q)}"`); if (pick(a) !== pick(q)) diffs++; }
  await tap('[data-act="cardEdit"]');
  { const box = (h) => norm(h).match(/<section class="card stack"><p class="label">Rewards \(optional\)<\/p>.*?Buying just after it closes gives you the most time to pay\.<\/p><\/section>/)?.[0]; const a = await snap(app), q = await snap(pr); checked++; console.log(box(a.main) && box(a.main) === box(q.main) ? "✓ Discover's form: Rewards and Statement closes" : `✗ Discover's form:\n   app:   ${box(a.main)}\n   proto: ${box(q.main)}`); if (!(box(a.main) && box(a.main) === box(q.main))) diffs++; await app.screenshot({ path: `${SHOTS}/cardform-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/cardform-proto.png`, fullPage: true }); }
  // ---- Today: the car reminder (Done and Not now side by side) and a warranty ending (one OK) (Jen, Dec 1) ----
  await app.evaluate(async () => {
    const store = await import('/js/core/store.js'); const ui = await import('/js/screens/ui.js'); const car = await import('/js/screens/car.js');
    const pur = await import('/js/screens/purchases.js'); const pc = await import('/js/core/purchases.js'); const cc = await import('/js/core/car.js');
    await store.put('cars', { ...cc.emptyCar(), name: 'My Corolla', year: '2019', make: 'Toyota', model: 'Corolla' }, { id: 'car1' });
    await store.put('car_service', { car: 'car1', what: ['Oil change', 'Tire rotation'], on: '2026-06-08', miles: 78900, where: { text: 'Jiffy Lube' }, cost: 0, env: '', file: null, note: '' }, { id: 'svc1' });
    await store.put('car_reminders', { car: 'car1', what: 'Oil change', months: 6, from: '2025-12-05', notice: 7, push: true, snoozedTo: '', stopped: false }, { id: 'rem1' });
    await store.put('purchases', pc.cleanPurchase({ ...pc.emptyPurchase(), what: 'Dishwasher', kind: 'Appliance', bought: '2024-12-28', warranty: { months: 24 } }, '2026-12-04').purchase, { id: 'bp2' });
    await car.loadCars(); await pur.loadPurchases(); ui.render();
  });
  await goWork('today');
  const todayCard = (p, act) => p.evaluate((act) => document.querySelector(`#app main [data-act="${act}"]`)?.closest('section')?.outerHTML || '', act);
  for (const [name, act] of [['Today: Oil change, Done and Not now side by side', 'carRemDone'], ['Today: dishwasher warranty, one OK', 'buyTold']]) {
    const a = norm(await todayCard(app, act)), q = norm(await todayCard(pr, act)); checked++;
    const ok = a && a === q; console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   ${a.slice(0, 600)}\n   proto: ${q.slice(0, 600)}`); if (!ok) diffs++;
  }
  { const sideBy = await app.evaluate(() => { const b = [...document.querySelectorAll('#app main .pair button')]; return b.length === 2 && b[0].getBoundingClientRect().top === b[1].getBoundingClientRect().top; }); checked++; console.log(sideBy ? '✓ Done and Not now on one line at phone width' : '✗ Done and Not now are not on one line'); if (!sideBy) diffs++; }
  await app.screenshot({ path: `${SHOTS}/today-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/today-proto.png`, fullPage: true });
  await tap('[data-act="buyTold"]');
  { const a = await snap(app), q = await snap(pr), goneA = !(await todayCard(app, 'buyTold')), goneQ = !(await todayCard(pr, 'buyTold')); checked++; const ok = a.undo === q.undo && goneA && goneQ; console.log(ok ? `✓ OK on the warranty: "${a.undo}", card gone` : `✗ OK on the warranty: app "${a.undo}" ${goneA} / prototype "${q.undo}" ${goneQ}`); if (!ok) diffs++; }
  // ---- Car C3: a big purchase or car service straight from a card charge, and the $300 offer ----
  // The app gets the prototype's other big purchases (the fridge keeps its Lowe's charge), the day
  // the offer started, and Jiffy Lube as a contact, as the prototype has.
  await app.evaluate(async () => {
    const store = await import('/js/core/store.js'); const ui = await import('/js/screens/ui.js'); const pur = await import('/js/screens/purchases.js'); const pc = await import('/js/core/purchases.js');
    const put = (id, p) => store.put('purchases', pc.cleanPurchase({ ...pc.emptyPurchase(), ...p }, '2026-12-04').purchase, { id });
    await put('bp1', { what: 'Fridge', kind: 'Appliance', brand: 'Whirlpool', model: 'WRF555SDFZ', serial: 'K91234567', bought: '2025-03-14', from: 'Lowe’s', price: 1299, paidWith: 'Discover card', warranty: { months: 12 }, note: 'Delivered and installed by Lowe’s.', tx: { key: 'dc|2025-03-14', acct: 'dc', amount: -1299, day: '2025-03-14', desc: 'Lowe’s', label: 'Discover ••4417' } });
    await put('bp2', { what: 'Dishwasher', kind: 'Appliance', brand: 'Bosch', model: 'SHE53C85N', serial: 'FD9912 00417', bought: '2024-12-28', from: 'Home Depot', price: 749, paidWith: 'Visa card', warranty: { months: 24 }, told: ['2026-12-28'] });
    await put('bp3', { what: 'Washer', kind: 'Appliance', brand: 'Maytag', serial: 'C70112233', boughtYear: '2019', from: 'Sears' });
    await put('bp4', { what: 'TV', kind: 'Electronics', brand: 'Samsung', model: 'UN55DU7200', serial: '0A1B2C3D4E', bought: '2026-11-20', from: 'Best Buy', price: 429.99, paidWith: 'Discover card', warranty: { months: 12 } });
    ui.st.settings.purchaseOfferSince = '2026-11-20'; await store.saveSettings(ui.st.settings);
    await pur.loadPurchases(); ui.render();
  });
  const section = (p, act) => p.evaluate((act) => document.querySelector(`#app main [data-act="${act}"]`)?.closest('section')?.outerHTML || '', act);
  const sameSection = async (name, act, shot, strip = (h) => h) => { const a = strip(norm(await section(app, act))), q = strip(norm(await section(pr, act))); checked++; const ok = a && a === q; console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   ${a.slice(0, 900)}\n   proto: ${q.slice(0, 900)}`); if (!ok) diffs++; if (shot) { await app.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); } };
  await goWork('today');
  await sameSection("Today: $849.00 at Lowe’s, keep it as a big purchase?", 'buyOfferNo', 'offer');
  await tap('[data-act="buyOfferNo"]');
  { const a = await snap(app), q = await snap(pr); checked++; const ok = a.undo && a.undo === q.undo; console.log(ok ? `✓ No thanks: "${a.undo}"` : `✗ No thanks: app "${a.undo}" / prototype "${q.undo}"`); if (!ok) diffs++; }
  { const goneA = !(await section(app, 'buyOfferNo')), goneQ = !(await section(pr, 'buyOfferNo')); checked++; console.log(goneA && goneQ ? '✓ No thanks: the offer is gone' : `✗ No thanks: app gone ${goneA} / prototype gone ${goneQ}`); if (!(goneA && goneQ)) diffs++; }
  await both(async (p) => { await p.evaluate(() => document.querySelector('.undo button')?.click()); }); await app.waitForTimeout(400); await pr.waitForTimeout(400);
  await sameSection('Undo brings the offer back', 'buyOfferNo');
  // Envelopes are the prototype's sample only (the app has none here): that part of Paid with is left out.
  const noEnv = (h) => h.replace(/<optgroup label="Cash envelope">.*?<\/optgroup>/, '');
  const buying = (h) => noEnv(norm(h)).match(/<section class="card stack"><p class="label" style="margin:0">Buying it \(optional\)<\/p>.*?<\/section>/)?.[0] || '';
  const sameBuying = async (name, shot) => { const a = buying(await app.evaluate(() => document.querySelector('#app main').outerHTML)), q = buying(await pr.evaluate(() => document.querySelector('#app main').outerHTML)); checked++; const ok = a && a === q; console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   ${a.slice(0, 1200)}\n   proto: ${q.slice(0, 1200)}`); if (!ok) diffs++; if (shot) { await app.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); } };
  await tap('[data-act="buyFromTx"][data-b="today"]');
  { const a = await snap(app), q = await snap(pr); checked++; const ok = a.title === 'Add a big purchase' && a.title === q.title; console.log(ok ? '✓ Yes opens Add a big purchase' : `✗ Yes: app "${a.title}" / prototype "${q.title}"`); if (!ok) diffs++; }
  await sameBuying('Filled in from the charge: Bought on, From (her spelling), Price, Paid with, the charge', 'buyfromtx');
  await tap('[data-act="buyTxOff"]'); await sameBuying('Unlink on the form: Find it in my card charges');
  await tap('[data-act="buyFind"]'); await sameBuying('Find it: Which of these was it?', 'buyfind');
  await tap('[data-act="buyTx"][data-k="dc|4"]'); await sameBuying('Picked: the charge is linked again');
  await fill('[data-buyf="what"]', 'Washer'); await both(async (p) => { await p.dispatchEvent('[data-buyf="what"]', 'input'); });
  await tap('[data-act="buySave"]'); await check('The new washer’s page, with its charge', { shot: 'buyitem' });
  await goWork('today');
  { const goneA = !(await section(app, 'buyOfferNo')), goneQ = !(await section(pr, 'buyOfferNo')); checked++; console.log(goneA && goneQ ? '✓ Kept: the offer is gone from Today' : `✗ Kept: app gone ${goneA} / prototype gone ${goneQ}`); if (!(goneA && goneQ)) diffs++; }
  await goWork('balances'); await tap('[data-act="bankTab"][data-k="card"]'); await tap('[data-act="bankOpen"][data-id="dc"]');
  const discover = (p) => p.evaluate(() => { const r = [...document.querySelectorAll('#app main .billrow')].find((x) => x.querySelector('[data-act="bankOpen"][data-id="dc"]')); const recent = r ? [...r.querySelectorAll('.muted.small')].filter((x) => x.style.padding) : []; return recent.map((x) => x.innerText + ' | ' + [...x.querySelectorAll('button')].map((b) => `${b.dataset.act}:${b.dataset.k || (b.dataset.id ? 'id' : '')}:${b.className}:${b.getAttribute('style')}`).join(',')).join('\n'); });
  { const a = await discover(app), q = await discover(pr); checked++; const ok = a && a === q && /Kept: Washer/.test(a) && /svcFromTx/.test(a); console.log(ok ? `✓ Balances, Discover's charges:\n${a}` : `✗ Balances, Discover's charges\n   app:   ${a}\n   proto: ${q}`); if (!ok) diffs++; await app.screenshot({ path: `${SHOTS}/balances-dc-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/balances-dc-proto.png`, fullPage: true }); }
  await tap('[data-act="svcFromTx"][data-k="dc|3"]');
  const paid = (p) => p.evaluate(() => [...document.querySelectorAll('#app main section')].find((x) => x.querySelector('[data-svcsel="pay"]'))?.outerHTML || '');
  { const a = noEnv(norm(await paid(app))), q = noEnv(norm(await paid(pr))), t = await snap(app), u = await snap(pr); checked++; const ok = a && a === q && t.title === 'Log service' && u.title === t.title; console.log(ok ? '✓ Car service: Log service with the Jiffy Lube charge' : `✗ Car service\n   app:   ${t.title} ${a.slice(0, 900)}\n   proto: ${u.title} ${q.slice(0, 900)}`); if (!ok) diffs++; await app.screenshot({ path: `${SHOTS}/svcfromtx-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/svcfromtx-proto.png`, fullPage: true }); }
  await tap('[data-act="svcCancel"]'); { const a = await snap(app), q = await snap(pr); checked++; const ok = a.title === 'Balances' && q.title === 'Balances'; console.log(ok ? '✓ Cancel goes back to Balances' : `✗ Cancel: app "${a.title}" / prototype "${q.title}"`); if (!ok) diffs++; }
  // ---- Check your recovery sheet once (Jen, Dec 1): Today's card, the test with her sheet saved
  // on the phone, the printed copy of the same sheet, and Remove asking for it ----
  await app.evaluate(async () => { globalThis.BarcodeDetector ||= class {}; const ui = await import('/js/screens/ui.js'); ui.st.sheetCheck = true; ui.render(); });
  await goWork('today');
  { const a = norm(await todayCard(app, 'sheetTestOpen')), q = norm(await todayCard(pr, 'sheetTestOpen')); checked++; const ok = a && a === q; console.log(ok ? '✓ Today: Check your recovery sheet once' : `✗ Today: sheet card\n   app:   ${a}\n   proto: ${q}`); if (!ok) diffs++; }
  await app.screenshot({ path: `${SHOTS}/sheetcard-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/sheetcard-proto.png`, fullPage: true });
  await app.evaluate(async () => { const ui = await import('/js/screens/ui.js'); ui.set({ screen: 'removeSheet', removing: { id: 'd2', name: 'Samsung Galaxy Tab' }, rkText: '', msg: '' }); });
  await pr.evaluate(() => { const el = document.createElement('button'); el.dataset.act = 'devRemove'; el.dataset.id = 'd2'; document.querySelector('#app').append(el); });
  await pr.evaluate(() => { window.confirm = () => true; }); await (await pr.$('#app [data-act="devRemove"][data-id="d2"]')).dispatchEvent('click'); await pr.waitForTimeout(350);
  await check('Remove a phone: scan your recovery sheet once', { shot: 'removesheet' });
  await goWork('today');
  await tap('[data-act="sheetTestOpen"]'); await check('Test my recovery sheet', { shot: 'sheettest' });
  await fill('#rk', app.sheet); await tap('[data-act="testSheet"]'); await check('Test my recovery sheet: it works', { shot: 'sheetworks' });
  { const gone = await app.evaluate(async () => !(await import('/js/screens/ui.js')).st.sheetCheck); checked++; console.log(gone ? "✓ Today's card goes once it works" : "✗ Today's card is still on"); if (!gone) diffs++; }
  await tap('[data-act="sheetCopy"]');
  { const strip = (h) => norm(h).replace(/<svg class="qr".*?<\/svg>|<div class="center muted small"[^>]*>QR code for a new phone to scan<\/div>/, '[QR]').replace(/Printed [^.]*\./, 'Printed [date].').replace(/<div class="recovery">.*?<\/div>/, '[the 13 groups]');
    const a = await snap(app), q = await snap(pr); checked++; const ok = strip(a.main) === strip(q.main) && a.main.includes(app.sheet.split(' ')[0]);
    console.log(ok ? '✓ Print this sheet: the same sheet, with Done' : `✗ Print this sheet\n   app:   ${strip(a.main)}\n   proto: ${strip(q.main)}`); if (!ok) diffs++;
    await app.screenshot({ path: `${SHOTS}/sheetcopy-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/sheetcopy-proto.png`, fullPage: true }); }
  await tap('[data-act="sheetCopyDone"]'); { const a = await snap(app), q = await snap(pr); checked++; const ok = a.title === 'Settings' && q.title === 'Settings'; console.log(ok ? '✓ Done goes back to Settings' : `✗ Done: app "${a.title}" / prototype "${q.title}"`); if (!ok) diffs++; }
  // ---- My Collection: Books, Movies and Games, Lent to, Add many at once, Scan's "Is it one you already have?" (Jen, Dec 2) ----
  { const sample = await pr.evaluate(() => protoSample());
    await app.evaluate(async (sample) => {
      const store = await import('/js/core/store.js'); const ui = await import('/js/screens/ui.js'); const coll = await import('/js/screens/collection.js');
      ui.st.settings.collectionStarted = true; ui.st.settings.collectionTypes = true; ui.st.settings.collectionToys = true; await store.saveSettings(ui.st.settings);
      for (const t of await store.all('collection_tags')) await store.remove(t.id);
      for (const b of await store.all('collection_buckets')) await store.remove(b.id);
      for (const t of sample.tags) await store.put('collection_tags', t.data, { id: t.id });
      for (const b of sample.buckets) await store.put('collection_buckets', b.data, { id: b.id });
      for (const i of sample.items) await store.put('collection', i.data, { id: i.id });
      // Lent to and Given to offer her people, so the sample's go in first (the Feast steps put the same ones in again).
      for (const r of sample.feast.contacts) await store.put('contacts', r.data, { id: r.id });
      for (const r of sample.feast.families) await store.put('families', r.data, { id: r.id });
      for (const [i, b] of sample.feast.birthdays.entries()) await store.put('birthdays', { ...b, remind: { week: true, day: true, morning: true } }, { id: 'bday-' + i });
      for (const [i, a] of (sample.feast.anniversaries || []).entries()) await store.put('anniversaries', a, { id: 'anniv-' + i });
      for (const r of sample.feast.people || []) await store.put('people', r.data, { id: r.id });
      await (await import('/js/screens/contacts.js')).loadContacts(); await (await import('/js/screens/records.js')).loadRecords();
      await coll.loadCollection();
    }, sample);
    const part = async (name, sel, shot) => { const get = (p) => p.evaluate((sel) => document.querySelector(sel)?.outerHTML || '', sel); const a = norm(await get(app)), q = norm(await get(pr)); checked++; const ok = a && a === q;
      let i = 0; while (i < a.length && a[i] === q[i]) i++;
      console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   …${a.slice(Math.max(0, i - 100), i + 200)}\n   proto: …${q.slice(Math.max(0, i - 100), i + 200)}`); if (!ok) diffs++;
      if (shot) { await app.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); } };
    await goWork('coll'); await check('My Collection: Books, Movies and Games tiles, Add many at once', { shot: 'coll-types' });
    await tap('[data-act="cBucket"][data-id="cbucket-movies"]'); await check('Movies: a DVD lent to Cousin Beth', { shot: 'coll-movies' });
    await tap('[data-act="cOpen"][data-id="ci9"]'); await check('A movie: What is it?, Title, Format, Genre, Cover, Lent to', { shot: 'coll-movie' });
    await tap('[data-act="cDetails"]'); await check('A movie: More details open', { shot: 'coll-movie-more' });
    await tap('[data-act="cRating"][data-v="G"]'); await tap('[data-act="cLentTo"][data-v=""]'); await check('A movie: Rating G, lent to someone else');
    // A to Z with Jump to, copies on one row, Animated or Live action, video games (Jen, Dec 2).
    await tap('[data-act="cAnim"][data-v="no"]'); await check('A movie: Live action');
    await goWork('coll'); await tap('[data-act="cBucket"][data-id="cbucket-movies"]'); await tap('[data-act="cAnimShow"][data-v="no"]'); await check('Movies: Live action only', { shot: 'coll-live' });
    await tap('[data-act="cAnimShow"][data-v=""]'); await tap('[data-act="cOpen"][data-id="cm0"]'); await check('Aladdin: Copies (2), Open, Add another copy', { shot: 'coll-copies' });
    await tap('[data-act="cCopy"]'); await check('Add another copy: the same title and details, its own format');
    await tap('[data-act="cFormat"][data-v="4K"]'); await tap('[data-act="cSave"]'); await check('Saved the copy: Movies, Aladdin 3 copies', { shot: 'coll-3copies' });
    await goWork('collPrint'); await check('Print Movies: copies on one entry', { shot: 'coll-printmovies' });
    await goWork('coll'); await tap('[data-act="cBucket"][data-id="cbucket-games"]'); await tap('[data-act="cOpen"][data-id="ci11"]'); await check('Carnival Games: Video game, Which console?', { shot: 'coll-videogame' });
    await goWork('coll'); await tap('[data-act="cBucket"][data-id="cbucket-games"]'); await tap('[data-act="cNew"]'); await check('Add to Games: a game, its basics', { shot: 'coll-newgame' });
    await tap('[data-act="cGameKind"][data-v="Card"]'); await fill('[data-itf="name"]', 'Uno'); await tap('[data-act="cSave"]'); await check('Saved Uno: back in Games', { shot: 'coll-games' });
    await goWork('coll'); await tap('[data-act="cNew"]'); await tap('[data-act="cType"][data-v="book"]'); await check('Add something → Book: Title, Author, Category', { shot: 'coll-newbook' });
    await tap('[data-act="cCat"][data-v="Family"]'); await check('Book: tapping a category she used before');
    await goWork('coll'); await tap('[data-act="cBucketNew"]'); await tap('[data-act="cbKind"][data-v="movie"]'); await check('New bucket: Plain, Kit, Books, Movies, Games', { shot: 'coll-bucketkind' });
    await goWork('coll'); await tap('[data-act="cImport"]'); await fill('#cImportText', sample.list); await tap('[data-act="cImportCheck"]'); await check('Add many at once: the list checked, Wonder unticked, the Creeper plushy on her Wish list', { shot: 'coll-import' });
    await tap('[data-act="cImportTick"][data-n="3"]'); await check('Add many at once: Scrabble unticked');
    await tap('[data-act="cImportAdd"]'); await check('Added 3 things (the Wish list one moved in): My Collection, with Undo', { shot: 'coll-imported' });
    await tap('[data-act="cWish"]'); await check('Wish list: the Creeper plushy is off it now', { shot: 'coll-wish-after' });
    await goWork('coll'); await tap('[data-act="cScan"]'); await fill('#cScanText', '088671010603'); await tap('[data-act="cScanType"]');
    await fill('#cScanFind', 'ticket'); await part('Scan, not found: Is it one you already have? Ticket to Ride', 'main section.card:has(#cScanFind)', 'coll-scanfind');
    await tap('[data-act="cScanKeep"][data-id="ci10"]'); { const a = await snap(app), q = await snap(pr); checked++; const ok = a.undo === q.undo && a.undo.includes('Ticket to Ride'); console.log(ok ? `✓ This one: "${a.undo}"` : `✗ This one: app "${a.undo}" / prototype "${q.undo}"`); if (!ok) diffs++; }
    await fill('#cScanText', '088671010603'); await tap('[data-act="cScanType"]'); await part('Scanned again: You already bought it, Ticket to Ride', 'main section.chave');
    // Scan looks up books, movies and games like her library app (Jen, Dec 2). The app's Worker is
    // answered here with the prototype's own samples, so both show the same thing; pictures differ
    // only in where they come from, so their addresses are left out.
    { const samples = await pr.evaluate(() => protoSample());
      const jpeg = await app.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#c96'; x.fillRect(0, 0, 160, 160); return c.toDataURL('image/jpeg').split(',')[1]; });
      await app.route('**/api/item/lookup', async (r) => { const { code } = JSON.parse(r.request().postData()); const k = code.length === 12 ? '0' + code : code; const p = samples.products[k];
        const { type, cover, ...item } = p || {}; void cover;
        await r.fulfill({ contentType: 'application/json', body: JSON.stringify(p ? { found: true, code, kind: type, item: { year: null, minutes: null, rating: '', format: '', gameKind: '', ...item }, cover: jpeg } : { found: false, code }) }); });
      await app.route('**/api/book/lookup', async (r) => { const { isbn } = JSON.parse(r.request().postData()); const b = samples.books[isbn]; const { cover, ...book } = b || {}; void cover;
        await r.fulfill({ contentType: 'application/json', body: JSON.stringify(b ? { found: true, isbn, book, cover: jpeg } : { found: false, isbn }) }); });
      const pics = (h) => norm(h).replace(/src="[^"]*"/g, 'src="[pic]"');
      const picPart = async (name, sel, shot) => { await app.waitForTimeout(400); const get = (p) => p.evaluate((sel) => document.querySelector(sel)?.outerHTML || '', sel); const a = pics(await get(app)), q = pics(await get(pr)); checked++; const ok = a && a === q;
        let i = 0; while (i < a.length && a[i] === q[i]) i++;
        console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   …${a.slice(Math.max(0, i - 100), i + 200)}\n   proto: …${q.slice(Math.max(0, i - 100), i + 200)}`); if (!ok) diffs++;
        if (shot) { await app.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); } };
      for (const [code, what, shot] of [['786936735390', 'a new movie: DVD · 2010 · G · 103 min, Movie details from TMDB', 'coll-scanmovie'], ['045496900434', 'a new video game: Video game · Wii · Nintendo', 'coll-scangame'], ['9780141036144', 'a new book', 'coll-scanbook']]) {
        await goWork('coll'); await tap('[data-act="cScan"]'); await fill('#cScanText', code); await tap('[data-act="cScanType"]');
        await picPart(`Scan ${what}`, 'main > section.card', shot);
        await tap('[data-act="cScanAdd"]'); await both((p) => p.waitForSelector('[data-act="cDetails"]', { timeout: 15000 })); await tap('[data-act="cDetails"]'); await picPart(`Add it: ${what.split(':')[0].replace('a new ', 'the ')}'s form filled in, More details open`, 'main', shot + '-form');
      }
      // A possible match (the Dec 29 review, C3 and C5): a book saved by title alone, then its number
      // scanned; then typed in again with the author, which asks too.
      await goWork('coll'); await tap('[data-act="cNew"]'); await tap('[data-act="cType"][data-v="book"]'); await fill('[data-itf="name"]', 'Nineteen Eighty-Four'); await tap('[data-act="cSave"]');
      await goWork('coll'); await tap('[data-act="cScan"]'); await fill('#cScanText', '9780141036144'); await tap('[data-act="cScanType"]');
      await picPart('Scan: Possible match, no author saved on hers', 'main', 'coll-scanmaybe');
      await goWork('coll'); await tap('[data-act="cNew"]'); await tap('[data-act="cType"][data-v="book"]'); await fill('[data-itf="name"]', 'Nineteen Eighty-Four'); await fill('[data-itf="author"]', 'George Orwell'); await tap('[data-act="cSave"]');
      await picPart('Add something: Possible match, asks first', 'main', 'coll-dupmaybe');
      await goWork('coll'); await tap('[data-act="cScan"]'); await fill('#cScanText', '9780141036144'); await tap('[data-act="cScanType"]'); await tap('main [data-act="cScanKeep"]');
      await picPart("It's the same one: You already bought it", 'main', 'coll-scankept');
      // Find covers for books, movies and games (Jen, Dec 2: "she isn't scanning any barcodes"). The
      // app's Worker answers every title with a picture here, as the prototype's sample covers do.
      await app.route('**/api/item/cover', async (r) => { await r.fulfill({ contentType: 'application/json', body: JSON.stringify({ found: true, cover: jpeg }) }); });
      await goWork('coll'); await tap('[data-act="cCovers"]'); await picPart('Find covers: how many books, movies and games, and where each is looked up', 'main', 'coll-covers');
      await tap('[data-act="cSnapOpen"][data-from="covers"]'); await picPart('Find covers → See them and take their photos: books, movies and games', 'main', 'coll-covers-snap');
      // The app takes a minute or two (each site's pace); the prototype is instant, so it goes second,
      // and both Undo bars are fresh when they're compared.
      await goWork('coll'); await tap('[data-act="cCovers"]'); await (await app.$('[data-act="cCoversGo"]')).dispatchEvent('click');
      await app.waitForFunction(() => /Found \d+ cover/.test(document.querySelector('main')?.innerText || ''), null, { timeout: 120000 });
      await (await pr.$('[data-act="cCoversGo"]')).dispatchEvent('click'); await pr.waitForTimeout(350);
      await picPart('Find covers done: Found them all, every one has a picture', 'main', 'coll-covers-done');
      { const a = await snap(app), q = await snap(pr); checked++; const ok = a.undo && a.undo === q.undo; console.log(ok ? `✓ Find covers: "${a.undo}"` : `✗ Find covers Undo: app "${a.undo}" / prototype "${q.undo}"`); if (!ok) diffs++; }
      await tap('[data-act="undo"]'); await picPart('Find covers, Undo: every cover taken off again', 'main', 'coll-covers-undone');
    }
    await goWork('coll'); await tap('[data-act="cBucket"][data-id="cbucket-books"]'); await goWork('collPrint'); await check('Print Books', { shot: 'coll-print' });
    // Toys and Show in (Jen, Dec 4).
    await goWork('coll'); await check('Toys: the Toys tile on My Collection', { shot: 'toys-coll' });
    await tap('[data-act="cBucket"][data-id="cbucket-toys"]'); await check('Toys: Sort by, For who, What kind, Tag, Not given yet', { shot: 'toys-bucket' });
    await tap('[data-act="cToyShow"][data-k="who"][data-v="ctag-emma"]'); await check('Toys: For Emma', { shot: 'toys-emma' });
    await tap('[data-act="cToyShow"][data-k="notGiven"][data-v="1"]'); await check('Toys: For Emma, Not given yet', { shot: 'toys-emma-notgiven' });
    await tap('[data-act="cToyShow"][data-k="who"][data-v=""]'); await tap('[data-act="cToyShow"][data-k="notGiven"][data-v=""]'); await tap('[data-act="cToyShow"][data-k="tag"][data-v="ctag-xmas26"]'); await tap('[data-act="cToyShow"][data-k="sort"][data-v="price"]'); await check('Toys: Christmas 2026, by Price', { shot: 'toys-xmas-price' });
    await goWork('collPrint'); await check('Toys: Print Toys, Christmas 2026, by Price', { shot: 'toys-print' });
    await goWork('collBucket'); await tap('[data-act="cToyShow"][data-k="tag"][data-v=""]'); await tap('[data-act="cToyShow"][data-k="kind"][data-v="Vehicle"]'); await check('Toys: Vehicle', { shot: 'toys-vehicle' });
    await tap('[data-act="cOpen"][data-id="ct2"]'); await check('Toys: a toy, Show in, Photo, For, Price, Note open', { shot: 'toys-item' });
    await tap('[data-act="cDetails"]'); await check('Toys: More details, What kind of toy?, Brand, Ages, Needs batteries, Barcode', { shot: 'toys-more' });
    await goWork('coll'); await tap('[data-act="cBucket"][data-id="cbucket-toys"]'); await tap('[data-act="cNew"]'); await check('Toys: Add to Toys, a toy, Show in Toys on', { shot: 'toys-new' });
    await goWork('coll'); await tap('[data-act="cNew"]'); await check('Show in: Add something, every bucket off', { shot: 'showin-new' });
    await tap('[data-act="cShowIn"][data-id="cbucket-toys"]'); await tap('[data-act="cShowIn"][data-id="cb-dinos"]'); await check('Show in: Toys and Dinosaurs on, a toy', { shot: 'showin-on' });
    await tap('[data-act="cShowIn"][data-id="cb-dinos"]'); await fill('[data-itf="name"]', 'Bubble Wand'); await tap('[data-act="cSave"]'); await check('Show in: saved Bubble Wand, a toy', { toast: true, shot: 'showin-saved' });
    await goWork('coll'); await tap('[data-act="cBucket"][data-id="cbucket-toys"]'); await check('Toys: Bubble Wand is in Toys', { shot: 'toys-after' });
    await goWork('coll'); await tap('[data-act="cBucketNew"]'); await check('Toys: New bucket, Toys is a kind', { shot: 'toys-bucketkind' });
    // Every genre she's used, A to Z, not just 8, "horror" and "Horror" as one; and "The day you gave it" (Jen, Dec 13 and 27).
    await goWork('coll'); await tap('[data-act="cNew"]'); await tap('[data-act="cType"][data-v="movie"]'); await fill('[data-itf="name"]', 'Genre Sampler');
    await fill('[data-itf="category"]', 'Western, Action, Drama, horror, Romance, War, Mystery, Sci-fi, Anime, Horror'); await tap('[data-act="cSave"]');
    await goWork('coll'); await tap('[data-act="cNew"]'); await tap('[data-act="cType"][data-v="movie"]'); await check('Genres: a new movie, every genre A to Z', { shot: 'genres' });
    { const list = (p) => p.evaluate(() => [...document.querySelectorAll('#app main [data-act="cCat"]')].map((x) => x.innerText.trim()).join(', ')); const x = await list(app), y = await list(pr), n = x.split(', ').length; checked++; const ok = x === y && n > 8 && x.includes('Horror') && !x.includes('horror'); console.log(ok ? `✓ Genres, ${n} of them: ${x}` : `✗ Genres: app "${x}" / prototype "${y}"`); if (!ok) diffs++; }
    await tap('[data-act="cGiven"][data-v="1"]'); await check('Given: The day you gave it', { shot: 'given' });
    await tap('[data-act="cGiven"][data-v=""]'); await tap('[data-act="cLent"][data-v="1"]'); await check('Lent: The day you lent it', { shot: 'lent' });
    await goWork('settings'); }
  }
  if (process.env.UNTIL === 'collection') { console.log(`\n${checked} checks, ${diffs} with differences`); await b.close(); return; }
  // ---- Holy Days and the Feast trip (H1): the prototype's sample trip, its contacts, families and birthdays go into the app ----
  { const sample = await pr.evaluate(() => protoSample().feast);
    await app.evaluate(async (sample) => {
      const store = await import('/js/core/store.js'); const feast = await import('/js/screens/feast.js'); const ui = await import('/js/screens/ui.js');
      for (const r of sample.contacts) await store.put('contacts', r.data, { id: r.id });
      for (const r of sample.families) await store.put('families', r.data, { id: r.id });
      for (const [i, b] of sample.birthdays.entries()) await store.put('birthdays', { ...b, remind: { week: true, day: true, morning: true } }, { id: 'bday-' + i });
      for (const [i, a] of (sample.anniversaries || []).entries()) await store.put('anniversaries', a, { id: 'anniv-' + i });
      for (const r of sample.people || []) await store.put('people', r.data, { id: r.id }); // who the birthdays and anniversaries are (core/people.js)
      await (await import('/js/screens/contacts.js')).loadContacts(); await (await import('/js/screens/records.js')).loadRecords();
      for (const [table, list] of [['feast_trips', sample.trips], ['feast_stays', sample.stays], ['feast_places', sample.places], ['feast_friends', sample.friends], ['feast_shared', sample.shared], ['feast_backs', sample.backs], ['feast_gifts', sample.gifts], ['feast_plans', sample.feastPlans || []], ['services', sample.feastSvcs || []], ['feast_journal', sample.feastJournal || []], ['cash_moves', sample.cashMoves]]) for (const r of list) await store.put(table, r.data, { id: r.id });
      // Shared costs (H2) offer second tithe cash and a Feast expense: the prototype's envelopes and Tithes start go in too.
      for (const e of sample.cash) await store.put('cash', { name: e.name, amount: e.amount, tithe: e.tithe }, { id: e.id });
      await store.put('tithe_setup', sample.titheSetup, { id: 'tithe-setup' });
      // Feast money (0.59.0): the 2027 plan and the hotel deposit.
      for (const [y, pl] of Object.entries(sample.plans || {})) await store.put('holy_plan', pl, { id: 'holy-plan-' + y });
      for (const { id, ...e } of sample.texp || []) await store.put('tithe_expenses', e, { id, date: e.date });
      await (await import('/js/screens/cash.js')).loadCash(); await (await import('/js/screens/tithes.js')).loadTithes();
      await feast.loadFeast();
      ui.st.settings.svcUsual = sample.svcUsual || []; await store.saveSettings(ui.st.settings); // her usual service times (0.71.0)
    }, sample);
    await goWork('more'); { const t = (p) => p.evaluate(() => document.querySelector('[data-go="holy"], [data-to="holy"]')?.innerText.replace(/\s+/g, ' ')); const a = await t(app), q = await t(pr); checked++; const ok = a && a === q; console.log(ok ? `✓ More: the Holy Days tile, "${a}"` : `✗ More's Holy Days tile: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
    await goWork('holy'); await check('Holy Days: the coming Feast and holy days', { shot: 'holy' });
    await tap('[data-act="feastOpen"]'); await check('Feast 2027: no site yet, four tiles', { shot: 'feast' });
    await tap('[data-act="fSite"]'); await check('Feast site form');
    await fill('#fSiteText', 'Branson, Missouri'); await tap('[data-act="fSiteSave"]'); await check('Feast 2027: Branson, Missouri', { toast: true });
    await tap('[data-act="fStays"]'); await check('Where I’m staying: this year’s Hampton Inn');
    await tap('[data-act="fStayNew"]'); await check('Where you’re staying: the form, Feast days filled in', { shot: 'feast-stayform' });
    await fill('[data-ff="name"]', 'Chateau on the Lake'); await fill('[data-ff="cost"]', '980'); await tap('[data-act="fStayBooked"][data-v="1"]'); await tap('[data-act="fStayCal"][data-v="1"]'); await tap('[data-act="fStaySave"]'); await check('Saved: Chateau on the Lake, booked, on the calendar', { toast: true, shot: 'feast-stays' });
    await goWork('feast'); await tap('[data-act="fEat"]'); await check('Places to eat: 1 from 2026 you didn’t get to', { shot: 'feast-eat' });
    await tap('[data-act="fCopyLast"]'); await check('Added 1 from 2026, with Undo');
    await tap('[data-act="fWent"]'); await check('We went: When?');
    await tap('[data-act="fWentSave"]'); await tap('[data-act="fWentFold"]'); await check('Went (1), open, with Undo');
    await tap('[data-act="fPlaceNew"]'); await check('Add a place to eat: the form with the Feast days', { shot: 'feast-placeform' });
    await fill('[data-ff="name"]', 'Mel’s Hard Luck Diner'); await tap('[data-act="fPlaceSave"]'); await check('Saved a place to eat', { toast: true });
    await goWork('feast'); await tap('[data-act="fDo"]'); await check('Things to do: Shell Island from 2026');
    await goWork('feast'); await tap('[data-act="fFriends"]'); await check('Friends going: the offer');
    await tap('[data-act="fFriendNew"]'); await fill('#fFindText', 'Cou'); await check('Add a friend: Cousin Beth to pick, New contact', { shot: 'feast-friendform' });
    await tap('[data-act="fWho"]'); await tap('[data-act="fFriendSite"][data-v=""]'); await fill('[data-ff="site"]', 'Panama City Beach, Florida'); await tap('[data-act="fFriendSave"]'); await check('Friends going: Cousin Beth at Panama City Beach', { shot: 'feast-friends' });
    await goWork('feast'); await check('Feast 2027 with its tiles filled in');
    await goWork('holy'); await tap('[data-act="holyDay"][data-d="2027-10-16"]');
    { const t = (p) => p.evaluate(() => document.querySelector('.evrow[data-act="fStays"]')?.innerText.replace(/\s+/g, ' ')); const a = await t(app), q = await t(pr); checked++; const ok = a && a === q && a.includes('Check in: Chateau on the Lake'); console.log(ok ? `✓ Calendar 10/16/2027: "${a}"` : `✗ Calendar's check in row: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
    await goWork('holy'); await tap('[data-act="feastPast"]'); await check('Past Feasts: 2026, and Add an earlier Feast', { shot: 'feast-past' });
    await tap('[data-act="feastOpen"][data-y="2026"]'); await tap('[data-act="fStays"]'); await check('Feast 2026: Hampton Inn with Directions and Call', { shot: 'feast-2026stay' });
    // Cuisine or category, cost for an adult and a kid, and menu items with their days (Jen, Dec 2)
    await goWork('feast'); await tap('[data-act="fEat"]'); await tap('[data-act="fWentFold"]'); await check('Places to eat 2026: cuisine, cost, menu items, and the finder', { shot: 'feast-eat-find' });
    await tap('[data-act="fFilter"][data-i="item"][data-v="Painkiller"]'); await check('Menu item: Painkiller');
    await tap('[data-act="fFilter"][data-i="item"][data-v="Prime rib"]'); await tap('[data-act="fFilter"][data-i="day"][data-v="5"]'); await check('Prime rib on Fridays: The Crab Shack', { shot: 'feast-eat-primerib' });
    await tap('[data-act="fFilter"][data-i="day"][data-v="1"]'); await check('Prime rib on Mondays: none match');
    await tap('[data-act="fFilterClear"]'); await tap('[data-act="fSort"][data-v="cost"]'); await check('Sorted by cost');
    await tap('[data-act="fSort"][data-v="stars"]'); await check('Sorted by stars');
    await tap('[data-act="fFilter"][data-i="cat"][data-v="Breakfast"]'); await check('Cuisine: Breakfast');
    await tap('[data-act="fFilterClear"]'); await tap('[data-act="fPlaceOpen"][data-id="fp1"]'); await check('The Crab Shack: cuisine, costs and its menu items with their days', { shot: 'feast-placeform-items' });
    await tap('[data-act="fItemAdd"]'); await fill('[data-ff="itemName"][data-i="2"]', 'Key lime pie'); await tap('[data-act="fItemDay"][data-i="2"][data-v="0"]'); await tap('[data-act="fItemDay"][data-i="2"][data-v="3"]'); await check('A new menu item served Sun, Wed');
    await tap('[data-act="fStarsUs"][data-v="4"]'); await tap('[data-act="fStarsThem"][data-v="4"]'); await check('Stars: what we thought 4, others 4', { shot: 'feast-stars' });
    await tap('[data-act="fAteAdd"][data-v=""]'); await fill('[data-ff="ateWho"][data-i="2"]', 'Mom’s sister'); await fill('[data-ff="ateWhat"][data-i="2"]', 'Grouper sandwich'); await check('Who ate what: a third row', { shot: 'feast-ate' });
    await tap('[data-act="fPlaceCat"][data-v="Breakfast"]'); await fill('[data-ff="costKid"]', 'abc'); await tap('[data-act="fPlaceSave"]'); await check('A kid’s cost that isn’t dollars asks again');
    await fill('[data-ff="costKid"]', '11'); await tap('[data-act="fPlaceSave"]'); await check('Saved The Crab Shack', { toast: true });
    await goWork('feast'); await tap('[data-act="fDo"]'); await check('Things to do 2026: category, cost and Dolphin watch on Tue, Thu');
    // Shared costs (H2): what Jen and Ashley owe her, Paid me back, and what they paid for her
    await goWork('feast'); await check('Feast 2026: five tiles, Shared costs owed', { shot: 'feast-2026' });
    await tap('[data-act="fShared"]'); await check('Shared costs: Ashley owes, Jen paid back, paid for you', { shot: 'feast-shared' });
    await tap('[data-act="fbNew"][data-k="c:Ashley"]'); await check('Paid me back: Ashley owes $413.33', { shot: 'feast-back' });
    await fill('[data-ff="amount"]', '500'); await tap('[data-act="fbSave"]'); await check('More than she owes asks again');
    await fill('[data-ff="amount"]', '200'); await tap('[data-act="fbTo"][data-v="cash:c1"]'); await tap('[data-act="fbSave"]'); await check('Ashley paid back $200 into Feast cash, still owes the rest', { toast: true, shot: 'feast-shared-part' });
    await tap('[data-act="fsNew"]'); await check('I paid for something shared: Me, Jen and Ashley picked', { shot: 'feast-sharedform' });
    await fill('[data-ff="what"]', 'Condo deposit'); await fill('[data-ff="amount"]', '300'); await check('Split evenly: $100 each');
    await tap('[data-act="fsSplit"][data-v="amounts"]'); await fill('[data-ff="share"][data-k="pc-c:Jen"]', '150'); await check('Different amounts: $50 too much');
    await tap('[data-act="fsSplit"][data-v="even"]'); await tap('[data-act="fsTithe"][data-v="1"]'); await check('Second tithe: the Feast plan’s parts and Paid with', { shot: 'feast-sharedtithe' });
    await tap('[data-act="fsSave"]'); await check('Saved Condo deposit, added to second tithe', { toast: true });
    await tap('[data-act="fsOpen"]'); await check('Change a shared cost: saved as a second tithe expense');
    await tap('[data-act="fsRemove"]'); await check('Remove asks about the second tithe expense');
    await tap('[data-act="fsRemoveNo"]'); await tap('[data-act="fShared"]');
    await tap('[data-act="fgNew"]'); await check('Someone paid for something: Jen picked', { shot: 'feast-gift' });
    await fill('[data-ff="what"]', 'Mini golf for the kids'); await fill('[data-ff="amount"]', '48'); await tap('[data-act="fgSave"]'); await check('Paid for you: 2 things', { toast: true });
    // Families (F1): a whole family as one line, split evenly or by people with kids at half
    await tap('[data-act="fsNew"]'); await tap('[data-act="fsPerson"][data-v="pc-c:Jen"]'); await tap('[data-act="fsPerson"][data-v="pc-c:Ashley"]'); await tap('[data-act="fsPerson"][data-v="f:fam-jen"]'); await tap('[data-act="fsPerson"][data-v="f:fam-ashley"]');
    await fill('[data-ff="what"]', 'Beach house, 8 nights'); await fill('[data-ff="amount"]', '2400'); await check('Split with the two families: $800 each', { shot: 'fam-split-even' });
    await tap('[data-act="fsSplit"][data-v="people"]'); await check('Split by people: kids full', { shot: 'fam-split-people' });
    await tap('[data-act="fsKids"][data-v="0.5"]'); await check('Split by people: kids at half', { shot: 'fam-split-half' });
    await tap('[data-act="fsSave"]'); await check('Saved: Jen’s family and Ashley’s family owe, split by people', { toast: true, shot: 'fam-shared' });
    await tap('[data-act="fbNew"][data-k="f:fam-ashley"]'); await check('Paid me back: Ashley’s family', { shot: 'fam-back' });
    await tap('[data-act="fbTo"][data-v="own"]'); await tap('[data-act="fbSave"]'); await check('Ashley’s family paid back', { toast: true });
    // I'll cover it (Jen, Dec 2): a family's share she pays herself
    await tap('[data-act="fbNew"][data-k="f:fam-jen"]'); await check('Paid me back: Jen’s family, with I’ll cover it', { shot: 'fam-cover' });
    await tap('[data-act="fbCover"]'); await check('Covering Jen’s family’s share: no longer owed', { toast: true, undo: true, shot: 'fam-covered' });
    await tap('[data-act="fsFold"]'); await check('All paid back (1): the beach house, with You’re covering $900 for Jen’s family', { shot: 'fam-covered-fold' });
    await tap('[data-act="fbUndo"][data-cover="1"]'); await check('They’ll pay me back: Jen’s family owes again', { undo: true });
    // Cover just some of a family; the rest still pay theirs (Jen, Dec 2)
    await tap('[data-act="fbNew"][data-k="f:fam-jen"]'); await tap('[data-act="fbSome"][data-v="pc-c:Emma"]'); await tap('[data-act="fbSome"][data-v="pc-c:Noah"]'); await check('Just some of them: Emma and Noah, $300', { shot: 'fam-cover-some' });
    await tap('[data-act="fbCoverSome"]'); await check('Covering Emma and Noah; Jen’s family still owes $600', { toast: true, undo: true, shot: 'fam-covered-some' });
    await tap('[data-act="fbNew"][data-k="f:fam-jen"]'); await check('Paid me back: Jen’s family $600, Emma and Noah already covered');
    await tap('[data-act="fShared"]');
    // I'll cover it for one person too
    await tap('[data-act="fbNew"][data-k="pc-c:Ashley"]'); await check('Paid me back for one person: I’ll cover it, no some of them');
    await tap('[data-act="fbCover"]'); await check('Covering Ashley’s share', { toast: true, undo: true });
    // Paid for her: a gift, or she'll pay them back, changed on the list (Jen, Dec 2)
    await tap('[data-act="fgRepay"][data-id="fg1"][data-v="1"]'); await check('Dinner at the Crab Shack: I’ll pay them back, You owe Jen $64', { shot: 'gift-owe' });
    await tap('[data-act="fgPay"][data-id="fg1"]'); await check('Paid them back: when, and from your second tithe?', { shot: 'gift-pay' });
    await tap('[data-act="fpTithe"][data-v="1"]'); await check('Paid them back from second tithe: the Feast plan’s parts');
    await tap('[data-act="fgPaySave"]'); await check('You paid Jen back $64, added to your second tithe', { toast: true, undo: true, shot: 'gift-paid' });
    await tap('[data-act="fgUnpay"][data-id="fg1"]'); await check('Not paid back yet: you owe Jen $64 again', { undo: true });
    await tap('[data-act="fgRepay"][data-id="fg1"][data-v=""]'); await check('Back to a gift');
    // Families F2 (Jen, Dec 2): Going on a family, the cost for them and sorting by it, Who ate what and Friends going
    await goWork('feast'); await tap('[data-act="fEat"]'); await check('Places to eat 2026: Going, nothing picked', { shot: 'f2-going' });
    await tap('[data-act="fGoing"][data-v="fam-ashley"]'); await check('Going: Ashley’s family, About $… for them on each place', { shot: 'f2-going-ashley' });
    await tap('[data-act="fSort"][data-v="cost"]'); await check('Sort by Cost: by the total for Ashley’s family', { shot: 'f2-sort' });
    await tap('[data-act="fWentFold"]'); await check('Went, sorted by the cost for Ashley’s family');
    await tap('[data-act="fPlaceOpen"][data-id="fp1"]'); await check('The Crab Shack: About $… for Ashley’s family under the prices, the family chip in Who ate what', { shot: 'f2-place' });
    await fill('[data-ff="costKid"]', ''); await check('No kid price: kid price not set');
    await tap('[data-act="fAteFam"][data-v="fam-ashley"]'); await check('Who ate what: a row for each of Ashley’s family not there yet', { shot: 'f2-ate' });
    await goWork('feast'); await tap('[data-act="fDo"]'); await tap('[data-act="fGoing"][data-v="me"]'); await check('Things to do: you and Ashley’s family', { shot: 'f2-do' });
    await goWork('feast'); await tap('[data-act="fFriends"]'); await check('Friends going: Add a family', { shot: 'f2-friends' });
    await tap('[data-act="fFriendFam"][data-v="fam-jen"]'); await check('Jen’s family added to Friends going, with Undo', { undo: true, shot: 'f2-friends-jen' });
    await tap('[data-act="fFriendFam"][data-v="fam-jen"]'); await check('Jen’s family again: everyone is on the list already');
    // The prototype's sample has reminders on; so does the app for these steps (the list's last line says so).
    await app.evaluate(async () => { (await import('/js/screens/ui.js')).st.remindersOn = true; });
    await goWork('birthdays'); await checkShown('Birthdays: Emma and Caleb name their families', 'f2-bdays');
    // ---- Birthdays and milestones M1 (Jen, Dec 3): Uncle Walt passed away; his page, his form, the calendar, Contacts ----
    await goWork('birthdays'); await checkShown('Birthdays: Remembering Uncle Walt · 3 years, and his birthday would have been 82', 'm1-list');
    await both(async (p, who) => { const el = await p.$(who === 'app' ? '[data-act="bdayOpen"][data-id="bday-6"]' : '[data-act="bdayOpen"][data-id="6"]'); await el.dispatchEvent('click'); });
    await checkShown('Uncle Walt’s birthday: would have been 82, In loving memory, no Gifts', 'm1-page');
    await tap('[data-act="bdayChange"]'); await checkShown('Change Uncle Walt’s birthday: the day he passed away, Remind me on this day', 'm1-form');
    await tap('[data-act="bdayDiedOff"]'); await checkShown('Remove this day: back to + The day they passed away, turns 82', 'm1-form-off');
    await goWork('contacts'); await checkShown('Contacts: Uncle Walt, In loving memory, below the living', 'm1-contacts');
    // ---- Birthdays and milestones M2 (Jen, Dec 3): anniversaries, the chips, a page, the form, Their milestones ----
    const openAnniv = (i) => both(async (p, who) => { const el = await p.$(who === 'app' ? `[data-act="annivOpen"][data-id="anniv-${i}"]` : `[data-act="annivOpen"][data-id="${i}"]`); await el.dispatchEvent('click'); });
    await goWork('birthdays'); await checkShown('Birthdays and milestones: Jen and Mike · 25th wedding anniversary ★ among the birthdays', 'm2-list');
    await tap('[data-act="msFilter"][data-v="anniv"]'); await checkShown('Anniversaries only: Jen and Mike, and your 42nd baptism anniversary', 'm2-anniv-only');
    await tap('[data-act="msFilter"][data-v="remember"]'); await checkShown('Remembering only: Uncle Walt', 'm2-remember-only');
    await tap('[data-act="msFilter"][data-v="all"]');
    await fill('#msSearch', 'walt'); await checkShown('Find someone: walt, only Uncle Walt’s lines, as she types', 'm2-search');
    await fill('#msSearch', 'zzz'); await checkShown('Find someone: zzz, No one by that name', 'm2-search-none');
    await fill('#msSearch', '');
    await openAnniv(0); await checkShown('Jen and Mike: 25th wedding anniversary ★, A big one, Wedding since 12/15/2001, Gifts', 'm2-page');
    await tap('[data-act="annivChange"]'); await checkShown('Change anniversary: Wedding, Jen and Mike, the day, Remind me with a month before', 'm2-form');
    await tap('[data-act="annivWhat"][data-v="+"]'); await checkShown('In your own words: the box for it', 'm2-form-own');
    await tap('[data-act="annivCancel"]');
    await goWork('birthdays'); await tap('[data-act="annivNew"]'); await tap('[data-act="annivSave"]'); await checkShown('Add an anniversary, Save with nothing: Pick what it is', 'm2-new-error');
    await tap('[data-act="annivCancel"]');
    await goWork('contacts'); await both(async (p) => { await p.evaluate(() => { const el = document.createElement('button'); el.dataset.act = 'openContact'; el.dataset.id = 'c:Jen'; document.querySelector('#app').append(el); el.click(); }); });
    await checkShown('Jen: Their milestones, Jen and Mike · 25th wedding anniversary ★', 'm2-jen');
    await app.evaluate(async () => { (await import('/js/screens/ui.js')).st.remindersOn = false; });
    await goWork('feast');
    // ---- Feast money and Log Feast expense (0.59.0, Jen, Dec 3) ----
    await goWork('holy'); await tap('[data-act="feastOpen"]'); await check('Feast money: the sixth tile on Feast 2027', { shot: 'fm-feast' });
    await tap('[data-act="fMoney"]'); await check('Feast money 2027: second tithe by account and envelope, the plan’s bars, the deposit', { shot: 'fm-page' });
    await tap('[data-act="feastLog"]'); await tap('[data-act="fmPad"][data-k="6"]'); await tap('[data-act="fmPad"][data-k="4"]'); await check('Feast money: Log Feast expense, how much', { shot: 'fm-amount' });
    await tap('[data-act="fmNext"]'); await check('Feast money: Log Feast expense, Paid with', { shot: 'fm-paid' });
    await tap('[data-act="fmPaid"][data-v="env:c1"]'); await check('Feast money: Log Feast expense, what was it for', { shot: 'fm-what' });
    await tap('[data-act="fmPlace"][data-id="fp6"]'); await check('Feast money: Log Feast expense, Save with Food picked', { shot: 'fm-save' });
    await tap('[data-act="fmSave"]'); await check('Feast money: How was it? after saving, with Undo', { undo: true, shot: 'fm-how' });
    await tap('[data-act="fhLater"]'); await check('Feast money after the Crab Shack: $64 from Feast cash', { shot: 'fm-after' });
    await goWork('feast'); await tap('[data-act="fEat"]'); await tap('[data-act="fWentFold"]'); await check('Feast money: Places to eat with How was it? and what was spent', { shot: 'fm-eat' });
    await tap('[data-act="fHowOpen"][data-id="fp6"]'); await tap('[data-act="fStarsUs"][data-v="5"]'); await tap('[data-act="fhAgain"][data-v="1"]'); await check('Feast money: How was it? from the place', { shot: 'fm-how2' });
    await tap('[data-act="fhSave"]'); await check('Feast money: the Crab Shack rated, went', { toast: true });
    await goWork('feast'); await tap('[data-act="fStays"]'); await check('Feast money: Where you’re staying, Paid $400 of $1,400 and Paid for it', { shot: 'fm-stays' });
    await tap('[data-act="fStayPay"][data-id="fs2"]'); await check('Feast money: Paid for it, $1,000 still to pay', { shot: 'fm-staypay' });
    await tap('[data-act="fmCancel"]'); await tap('[data-act="fStayOpen"][data-id="fs2"]'); await tap('[data-act="fStayRemove"]'); await check('Feast money: removing the hotel asks about its deposit', { shot: 'fm-stayremove' });
    // ---- The Feast budget and Offering (0.70.0, Jen, Dec 22) ----
    await goWork('feastPlan'); await check('Feast budget: the slider and each category', { shot: 'fb-page' });
    await tap('[data-act="tNoBudget"]'); await check('Feast budget: No budget open, Offering and Donate', { shot: 'fb-none' });
    await tap('[data-act="tCatOpen"][data-c="food"]'); await check('Feast budget: Food by dollar amount', { shot: 'fb-cat' });
    await tap('[data-act="tCatBy"][data-v="pct"]'); await check('Feast budget: Food by percentage', { shot: 'fb-cat-pct' });
    await fill('[data-budbox="total"], [data-budbox="pct"]', '100'); await check('Feast budget: Food at 100 percent, the dollars in step', { shot: 'fb-cat-100' });
    await tap('[data-act="tCatSave"]'); await check('Feast budget: more than the total, said in red and saved', { undo: true, shot: 'fb-short' });
    await tap('[data-act="tCatOpen"][data-c="donate"]'); await check('Feast budget: Donate open', { shot: 'fb-donate' });
    await both(async (p) => { await p.evaluate(() => { window.wasConfirm = window.confirm; window.asked = ''; window.confirm = (t) => { window.asked = t; return true; }; }); });
    await tap('[data-act="tCatRemove"]');
    { const q = (p) => p.evaluate(() => { window.confirm = window.wasConfirm; return window.asked; }); const a = await q(app), b2 = await q(pr); checked++; const ok = a && a === b2; console.log(ok ? `✓ Feast budget: "${a}"` : `✗ Feast budget, Remove asks: app "${a}" / prototype "${b2}"`); if (!ok) diffs++; }
    await check('Feast budget: Donate removed', { undo: true, shot: 'fb-removed' });
    await fill('[data-budbox="total"]', '6000'); await app.waitForTimeout(1200); await check('Feast budget: the total typed as $6,000', { shot: 'fb-6000' });
    await goWork('feastMoney'); await tap('[data-act="feastLog"]'); for (const k of ['9', '0', '0', '0']) await tap(`[data-act="fmPad"][data-k="${k}"]`); await check('Log Feast expense: more than her second tithe', { shot: 'fb-over' });
    await tap('[data-act="fmNext"]'); await tap('[data-act="fmPaid"][data-v="card"]'); await tap('[data-act="fmNone"]'); await tap('[data-act="fmCat"][data-v="offering"]'); await check('Log Feast expense: Offering for', { shot: 'fb-offering' });
    await tap('[data-act="fmSave"]'); await check('Log Feast expense: Offering asks which holy day');
    await tap('[data-act="fmHd"][data-v="lgd"]'); await check('Log Feast expense: Last Great Day picked');
    await tap('[data-act="fmSave"]'); await check('Log Feast expense: an Offering past her second tithe saved, from her own money', { toast: true, undo: true, shot: 'fb-own' });
    await goWork('feastMoney'); await check('Feast money: over budget, Offering · Last Great Day in the list', { shot: 'fb-money' });
    // Tithes itself: the prototype has its two demo buttons and its own paycheck there, so the tiles this reaches are compared.
    const titheShown = async (name) => { const t = (p) => p.evaluate(() => [...document.querySelectorAll('#app main .tile')].map((x) => x.innerText.replace(/\s+/g, ' ')).filter((x) => /^(Second tithe|Holy day plan|Feast of)/.test(x)).join(' / ')); const a = await t(app), q = await t(pr); checked++; const ok = a && a === q; console.log(ok ? `✓ ${name}: "${a}"` : `✗ ${name}: app "${a}" / prototype "${q}"`); if (!ok) diffs++; };
    await goWork('tithes'); await titheShown('Tithes: the Holy day plan tile');
    await goWork('tithePlan'); await checkShown('Tithes: the plan by holy day, Feast budget', 'fb-tplan');
    await goWork('tithes'); await tap('[data-act="texpOpen"]'); await checkShown('Second tithe expense: the form', 'fb-texp');
    await tap('[data-act="texpPick"]'); await tap('[data-act="texpDay"][data-h="2027-tabernacles"]'); await checkShown('Second tithe expense: the Feast, each category', 'fb-texp-feast');
    await tap('[data-act="texpCat"][data-c="offering"]'); await tap('[data-act="texpPad"][data-k="5"]'); await tap('[data-act="texpSave"]'); await checkShown('Second tithe expense: Offering asks which holy day', 'fb-texp-off');
    await tap('[data-act="texpHd"][data-v="first"]'); await tap('[data-act="texpSave"]'); { const u = (p) => p.evaluate(() => document.querySelector('.undo span')?.innerText || ''); const a = await u(app), q = await u(pr); checked++; const ok = a && a === q; console.log(ok ? `✓ Second tithe expense: Offering saved, "${a}"` : `✗ Second tithe expense saved: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
    await titheShown('Tithes after the Offering');
    await goWork('feastMoney'); await tap('[data-act="fmReport"]'); await check('Feast money: the Feast report', { shot: 'fm-report' });
    await goWork('feast');
    // ---- The daily planner (0.60.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P1) ----
    await goWork('holy'); await tap('[data-act="feastOpen"]'); await check('Planner: Your Feast days on top of Feast 2027, leaving and back home, the first day with a meal open', { shot: 'pl-card' });
    await tap('[data-act="fCardDay"][data-v="1"]'); await tap('[data-act="fCardDay"][data-v="1"]'); await tap('[data-act="fCardDay"][data-v="1"]'); await check('Planner: the card on Mon 10/18, day 3 of 8, in time order', { shot: 'pl-card-mon' });
    await tap('#planner .btn.main'); await check('Planner: Mon 10/18, the Crab Shack waiting, breakfast, the luncheon and the beach', { shot: 'pl-day' });
    await tap('[data-act="fWaitPut"][data-id="fp6"][data-slot="dinner"]'); await check('Planner: the Crab Shack put in dinner, with Undo', { undo: true, shot: 'pl-day-dinner' });
    await tap('[data-act="fPlanNew"][data-slot="lunch"]'); await check('Planner: Plan lunch, the places that fit first', { shot: 'pl-form' });
    await tap('[data-act="fpIn"]'); await fill('[data-ff="pWords"]', 'Sandwiches'); await fill('[data-ff="pTime"]', '12:30'); await check('Planner: Eat in, from the recipe box', { shot: 'pl-form-in' });
    await tap('[data-act="fpSave"]'); await check('Planner: lunch saved, with Undo', { undo: true });
    await tap('[data-act="fPlanNew"][data-slot="other"]'); await tap('[data-act="fpPlace"][data-v="fp7"]'); await fill('[data-ff="pTime"]', '15:00'); await fill('[data-ff="pUntil"]', '17:00'); await check('Planner: Dino Mini Golf as a block, about how much', { shot: 'pl-form-do' });
    await tap('[data-act="fpSave"]'); await check('Planner: Mon 10/18 with dinner, lunch and golf', { shot: 'pl-day-full' });
    await tap('[data-act="fPlanPay"]'); await check('Planner: Log expense, Who paid?', { shot: 'pl-who' });
    await tap('[data-act="fmWho"][data-v="gift"]'); await check('Planner: Someone else paid, filled in from the plan', { shot: 'pl-gift' });
    await tap('[data-act="fDayBack"]'); await tap('[data-act="fDayGo"][data-d="2027-10-17"]'); await check('Planner: Sun 10/17, the family dance and mini golf', { shot: 'pl-sun' });
    await tap('[data-act="fDayGo"][data-d="2027-10-15"]'); await check('Planner: Fri 10/15, a travel day with no church activity', { shot: 'pl-travel' });
    await goWork('feastPlaces'); await check('Planner: Places to eat says Planned Mon dinner');
    await goWork('feast'); await tap('[data-act="fTrip"]'); await check('Planner: Leaving and back home', { shot: 'pl-trip' });
    await fill('[data-ff="tLeave"]', '2027-10-14'); await tap('[data-act="fTripSave"]'); await check('Planner: leaving Thu 10/14, the hotel’s check-in offered', { undo: true, shot: 'pl-trip-hint' });
    await tap('[data-act="fTripUse"][data-k="leave"]'); await check('Planner: back to the hotel’s check-in');
    await goWork('feast');
    // ---- The Feast's services (0.61.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P2) ----
    const dayOpen = (y, d) => both(async (p) => { await p.evaluate(({ y, d }) => { const el = document.createElement('button'); el.dataset.act = 'fDayOpen'; el.dataset.y = y; el.dataset.d = d; document.querySelector('#app').append(el); el.click(); }, { y, d }); });
    await check('Services: the Services tile on Feast 2027, times not set yet', { shot: 'sv-feast' });
    await tap('[data-act="fSvcs"]'); await check('Services: the whole Feast, no times yet', { shot: 'sv-tile-empty' });
    await tap('[data-act="svTimes"]'); await check('Services: the times, typed once', { shot: 'sv-times' });
    await tap('[data-act="svTimesSave"]'); await check('Services: every day 10:00, and 2:00 on the holy days', { undo: true, shot: 'sv-tile' });
    await tap('[data-act="svOpen"][data-id="svc-2027-10-23-1"]'); await check('Services: the Last Great Day has an Offering button', { shot: 'fb-svc' });
    await tap('[data-act="feastLog"][data-hd]'); await check('Services: Offering from the service, how much', { shot: 'fb-svc-log' });
    await tap('[data-act="fmCancel"]'); await check('Services: back on the service after Cancel');
    await tap('[data-act="svCancel"]');
    await tap('[data-act="svOpen"][data-id="svc-2027-10-16-1"]'); await check('Services: a service before it starts', { shot: 'sv-form' });
    await app.waitForTimeout(800); await fill('[data-ff="svSp"]', 'gary'); await check('Services: typing finds Mr. Gary Black', { shot: 'sv-find' });
    await tap('[data-act="svSpPick"][data-id="cogwa-21653"]'); await check('Services: Mr. Gary Black picked');
    await tap('[data-act="svSave"]'); await check('Services: saved, with Undo', { undo: true });
    await tap('[data-act="svPaste"]'); await check('Services: Paste the speaker list');
    await fill('[data-ff="svPasteText"]', 'Sun 10/17 10:00 Justin Adkins\nMon 10/18\n10 am – Mr. Jon Smith\nTue 10/19 10:00 Dan Rivers');
    await tap('[data-act="svPasteRead"]'); await check('Services: the pasted list, each name to confirm', { shot: 'sv-paste' });
    await tap('[data-act="svPasteSave"]'); await check('Services: Save says which still need a pick');
    await tap('[data-act="svPastePick"][data-i="1"][data-v="typed"]'); await tap('[data-act="svPastePick"][data-i="2"][data-v="skip"]'); await tap('[data-act="svPasteSave"]'); await check('Services: 2 speakers saved', { undo: true, shot: 'sv-tile-speakers' });
    await tap('[data-act="fBack"]'); await check('Services: the planner card with the day’s services', { shot: 'sv-card' });
    await tap('#planner .btn.main'); await check('Services: first on the day’s page', { shot: 'sv-day' });
    await goWork('feastPast'); await tap('[data-act="feastOpen"][data-y="2026"]'); await check('Services: Feast 2026, the tile with the count');
    await tap('[data-act="fSvcs"]'); await check('Services: Feast 2026, went, watched online and missed', { shot: 'sv-2026' });
    await tap('[data-act="svOpen"][data-id="svc-2026-09-29-1"]'); await tap('[data-act="svStatus"][data-v="missed"]'); await tap('[data-act="svWhy"][data-v="sick"]'); await check('Services: Missed because sick asks how she felt', { shot: 'sv-sick' });
    await tap('[data-act="svFace"][data-v="2"]'); await tap('[data-act="svSym"][data-v="headache"]'); await tap('[data-act="svSave"]'); await check('Services: missed, sick, saved in How I feel too', { undo: true });
    await tap('[data-act="svOpen"][data-id="svc-2026-09-29-1"]'); await check('Services: You said you were sick that day in How I feel', { shot: 'sv-sick-had' });
    await tap('[data-act="svCancel"]'); await dayOpen('2026', '2026-09-30'); await check('Services: Wed 09/30, Went, Watched online or Missed', { shot: 'sv-day-2026' });
    await tap('[data-act="svMark"][data-v="went"]'); await check('Services: Went in one tap', { undo: true });
    await tap('[data-act="svSermon"]'); await check('Services: Add the sermon to Bible study, the day filled in', { shot: 'sv-sermon' });
    await fill('[data-sf="title"]', 'Living in booths'); await tap('[data-act="sSave"]'); await check('Services: Sermon in Bible study, back on the day', { undo: true, shot: 'sv-sermon-done' });
    { const card = (p) => p.evaluate(() => [...document.querySelectorAll('section.card')].find((x) => x.textContent.includes('night before a service or Feast day'))?.outerHTML.replace(/>\s+</g, '><').replace(/\s+/g, ' ') || '');
      await goWork('reminders'); const a = await card(app), q = await card(pr); checked++; const ok = a && a === q; console.log(ok ? '✓ Services: Settings → Reminders, the night before a service or Feast day' : `✗ Reminders card: app "${a.slice(0, 300)}" / prototype "${q.slice(0, 300)}"`); if (!ok) diffs++; }
    await goWork('feast');
    // ---- The journal and the print (0.62.0, Jen, Dec 3, docs/FEAST-PLANNER-PLAN.md P3) ----
    // Photos are left out: the app's come from her phone's camera, the prototype's are samples.
    // A new entry's "Written" time is the time now: the app's clock is held at the prototype's 8:30 am meanwhile.
    const appNow = await app.evaluate(() => Date.now()); await app.clock.setFixedTime(new Date('2026-12-04T13:30:00Z'));
    await goWork('feastPast'); await tap('[data-act="feastOpen"][data-y="2026"]'); await check('Journal: Feast 2026, the Journal tile and Your Feast journal on the card', { shot: 'jr-feast' });
    await tap('[data-act="fJournal"]'); await check('Journal: the whole Feast, newest day first, with what’s already kept', { shot: 'jr-tile' });
    await tap('[data-act="fjNew"][data-d="2026-09-27"]'); await check('Journal: Log journal entry, Sun 09/27, already kept for this day', { shot: 'jr-form' });
    await tap('[data-act="fjSave"]'); await check('Journal: a few words or a photo first');
    await fill('[data-ff="jText"]', 'Pecan pancakes at Sunrise Café.'); await tap('[data-act="fjSave"]'); await check('Journal: saved, with Undo', { undo: true });
    await tap('[data-act="fjOpen"][data-id="je3"]'); await check('Journal: changing an entry, with Remove', { shot: 'jr-change' });
    await tap('[data-act="fjRemove"]'); await check('Journal: removed, with Undo', { undo: true });
    await tap('[data-act="undo"]'); await dayOpen('2026', '2026-09-28'); await check('Journal: on Mon 09/28 of the planner, two entries', { shot: 'jr-day' });
    await tap('[data-act="fBack"]'); await tap('[data-act="fPrint"]'); await check('Print: the whole Feast, a page a day, the money last', { shot: 'jr-print' });
    await tap('[data-act="fprWhat"][data-v="carry"]'); await check('Print: the plan to carry', { shot: 'jr-carry' });
    // ---- Sabbath and holy day services all year (S1, 0.71.0, docs/SERVICES-PLAN.md) ----
    // The clock is still held at Fri 12/04, 8:30 am. Today's card is compared by itself: the cards around it come from other steps.
    { const svcCard = async (name) => { if (!want(name)) return; const card = (p) => p.evaluate(() => [...document.querySelectorAll('#app main section.card')].find((x) => x.querySelector('[data-act="svOpen"]'))?.outerHTML.replace(/>\s+</g, '><').replace(/\s+/g, ' ') || ''); const a = await card(app), q = await card(pr); checked++; const ok = a && a === q; console.log(ok ? `✓ ${name}` : `✗ ${name}: app "${a.slice(0, 400)}" / prototype "${q.slice(0, 400)}"`); if (!ok) diffs++; };
      await goWork('more'); { const t = (p) => p.evaluate(() => document.querySelector('[data-go="services"], [data-to="services"]')?.outerHTML.replace(/data-act="go" data-to=|data-go=/, 'to=').replace(/\s+/g, ' ')); const a = await t(app), q = await t(pr); checked++; const ok = a && a === q; console.log(ok ? '✓ Services all year: More’s tile' : `✗ Services tile: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
      await goWork('services'); await check('Services all year: usual times, the next 8, This year', { shot: 'sy-home' });
      await tap('[data-act="svUsual"]'); await check('Services all year: Service times', { shot: 'sy-usual' });
      await tap('[data-act="svUsCgClear"]'); await fill('[data-ff="svUsCg"]', 'akron'); await check('Services all year: finding the congregation');
      await tap('[data-act="svUsCgPick"]'); await fill('[data-ff="svUsSab"]', ''); await tap('[data-act="svUsSave"]'); await check('Services all year: no Sabbath time');
      await fill('[data-ff="svUsSab"]', '13:30'); await tap('[data-act="svUsSave"]'); await check('Services all year: times changed from today', { undo: true });
      await tap('[data-act="undo"]'); await check('Services all year: times put back');
      await tap('[data-act="svOpen"][data-id="svc-2026-12-12-1"]'); await check('Services all year: a service, the congregation’s speakers first', { shot: 'sy-form' });
      await tap('[data-act="svSpPick"]'); await tap('[data-act="svSave"]'); await check('Services all year: a speaker saved', { undo: true });
      await tap('[data-act="svOpen"][data-id="svc-2026-12-19-1"]'); await tap('[data-act="svOff"]'); await check('Services all year: No service', { undo: true });
      await tap('[data-act="undo"]');
      await tap('[data-act="svAddNew"]'); await check('Services all year: Add a service, which day?', { shot: 'sy-add' });
      await fill('[data-ff="svAddDate"]', '2026-12-02'); await tap('[data-act="svAddGo"]'); await check('Services all year: not a Sabbath');
      await tap('[data-act="svAddDay"][data-d="2026-11-28"]'); await tap('[data-act="svAddGo"]'); await check('Services all year: an earlier Sabbath');
      await tap('[data-act="svCancel"]'); await tap('[data-act="svYearOpen"][data-v="missed"]'); await check('Services all year: the year’s missed', { shot: 'sy-year' });
      await tap('[data-act="svListPick"][data-v="all"]'); await check('Services all year: the whole year');
      await tap('[data-act="svPrintOpen"]'); await check('Services all year: the print', { shot: 'sy-print' });
      await goWork('today'); await svcCard('Services all year: Today, tomorrow’s service');
      await goWork('calendar'); await both(async (p) => { const el = await p.$('[data-d="2026-12-05"]'); if (el) await el.dispatchEvent('click'); });
      { const rows = (p) => p.evaluate(() => [...document.querySelectorAll('#app main [data-act="svOpen"]')].map((x) => x.outerHTML.replace(/>\s+</g, '><').replace(/\s+/g, ' ')).join('')); const a = await rows(app), q = await rows(pr); checked++; const ok = a && a === q; console.log(ok ? '✓ Services all year: the calendar’s rows' : `✗ Services on the calendar: app "${a.slice(0, 300)}" / prototype "${q.slice(0, 300)}"`); if (!ok) diffs++; }
      // Saturday 4:00 pm on both, then back to Friday.
      await app.clock.setFixedTime(new Date('2026-12-05T21:00:00Z')); await goWork('today'); await (await pr.$('[data-act="dayFlip"]')).dispatchEvent('click'); await pr.waitForTimeout(350);
      await svcCard('Services all year: Today on the Sabbath, Went, Watched online or Missed');
      await tap('[data-act="svMark"][data-id="svc-2026-12-05-1"][data-v="went"]'); await svcCard('Services all year: Went in one tap, Add the sermon');
      await tap('[data-act="svSermon"]'); await check('Services all year: the sermon’s form, day, speaker and congregation filled in', { shot: 'sy-sermon' });
      await goWork('today'); await (await pr.$('[data-act="dayFlip"]')).dispatchEvent('click'); await pr.waitForTimeout(350); }
    await app.clock.setSystemTime(new Date(appNow)); await app.clock.resume();
    await goWork('feast');
    await goWork('titheHistory');
    { const row = (p) => p.evaluate(() => [...document.querySelectorAll('.kv')].find((x) => x.textContent.includes('Condo deposit'))?.innerText.replace(/\s+/g, ' ')); const a = await row(app), q = await row(pr); checked++; const ok = a && a === q; console.log(ok ? `✓ Second tithe history: "${a}"` : `✗ Second tithe history's condo deposit: app "${a}" / prototype "${q}"`); if (!ok) diffs++; }
    await goWork('settings'); }
  // ---- Contacts and families (F1, Jen, Dec 2): the shared screens, with the same contacts, families and birthdays ----
  // People (P1, Jen, Dec 4): the contact lists are three tiles on People.
  { await goWork('contacts'); await check('Personal contacts: her Person contacts, A to Z, Uncle Walt last', { shot: 'contacts' });
    await tap('[data-act="contactFold"][data-id="c:Jen"]'); await check('Personal contacts: Jen open, with Call and Text');
    await fill('#csearch', 'gr'); await check('Find someone: “gr” finds Grace');
    await fill('#csearch', ''); await goWork('bizContacts'); await check('Business and medical contacts: doctors, pharmacies, businesses', { shot: 'bizcontacts' });
    await tap('[data-act="contactFold"][data-id="c:Dr. Patel"]'); await check('Business and medical contacts: Dr. Patel open, with her portal');
    await goWork('families'); await check('Family links: the two families', { shot: 'families' });
    await tap('[data-act="famFold"][data-id="fam-jen"]'); await check('Family links: Jen’s family unfolded, with More about Jen’s family', { shot: 'contacts-famopen' });
    await tap('[data-act="famFold"][data-id="fam-ashley"]'); await tap('[data-act="famOpen"][data-id="fam-ashley"]'); await check('Ashley’s family: 3 adults, 1 kid, 1 not set', { shot: 'family' });
    // People P2: a family's people open their page in People.
    await tap('[data-act="personOpen"][data-id="pc-c:Caleb"]'); await check('Caleb’s page: Grandson, Gifts, Ashley’s family, the Feast', { shot: 'person-caleb' });
    await tap('[data-act="famOpen"][data-id="fam-ashley"]'); await check('Ashley’s family, from Caleb’s page');
    await goWork('contacts'); await tap('[data-act="contactFold"][data-id="c:Caleb"]'); await tap('[data-act="openContact"][data-id="c:Caleb"]'); await check('Caleb: Grandson, an adult at 18 from his birthday, in Ashley’s family', { shot: 'contact-caleb' });
    await tap('[data-act="editContact"]'); await check('Change Caleb: relationship, kid or adult from the birthday, family', { shot: 'contact-form' });
    await tap('[data-act="cancelContact"]'); await tap('[data-act="famOpen"]'); await tap('[data-act="famChange"]'); await check('Change the family: who’s in it', { shot: 'family-form' });
    await tap('[data-act="famPick"][data-id="pc-c:Emma"]'); await check('Picking Emma: she moves from Jen’s family');
    await tap('[data-act="famPick"][data-id="pc-c:Emma"]'); await tap('[data-act="famNewOne"]'); await fill('[data-famf="newFirst"]', 'Ruby'); await both(async (p) => { await p.selectOption('[data-famf="newRelation"]', 'Granddaughter'); });
    await tap('[data-act="famNewKid"][data-v="kid"]'); await check('Add someone new: Ruby, Granddaughter, Kid', { shot: 'family-new' });
    await tap('[data-act="famAddNew"]'); await check('Ruby is in People (not a contact) and picked', { toast: true });
    await tap('[data-act="famSave"]'); await check('Saved: Ashley’s family with Ruby', { toast: true });
    await tap('[data-act="openContact"][data-id="c:Grace"]'); await tap('[data-act="editContact"]'); await tap('[data-act="cKidAdult"][data-v="kid"]');
    await both(async (p) => { await p.selectOption('[data-cf="relationPick"]', '+'); }); await fill('[data-cf="relation"]', 'Youngest grandbaby'); await check('Grace: her own words and Kid', { shot: 'contact-own' });
    await tap('[data-act="saveContact"]'); await check('Grace saved: Youngest grandbaby · Kid', { toast: true });
    await goWork('families'); await tap('[data-act="famNew"]'); await check('Make a family: the empty form');
    await tap('[data-act="famSave"]'); await check('A family needs a name');
    await fill('[data-famf="name"]', 'Cousins'); await tap('[data-act="famPick"][data-id="pc-c:Cousin Beth"]'); await tap('[data-act="famSave"]'); await check('Saved: Cousins', { toast: true });
    await tap('[data-act="famRemove"]'); await check('Removed Cousins, with Undo', { undo: true });
    await goWork('contacts'); await tap('[data-act="newContact"]'); await check('Add a person: First name, Last name, Also called, relationship and kid or adult', { shot: 'contact-new' });
    await fill('[data-cf="first"]', 'Jen'); await check('Add a person: “Jen” asks Is this someone already here?');
    await goWork('bizContacts'); await tap('[data-act="newContact"]'); await check('Add a doctor or business: Who is it? without Person', { shot: 'biz-new' });
    await goWork('settings'); }
  // ---- People (P1, Jen, Dec 4): the tile, All people, a person's page and form, Same person as…, Delete ----
  { await goWork('more'); await check('More: People in place of Contacts and Birthdays and milestones', { shot: 'more-people' });
    await goWork('people'); await check('People: five tiles with counts', { shot: 'people' });
    await goWork('allPeople'); await check('All people: everyone, in her contacts or not', { shot: 'allpeople' });
    await fill('#ppSearch', 'ruth'); await check('All people: Find someone “ruth”');
    await fill('#ppSearch', '');
    const openNamed = (name) => both(async (p) => { await p.evaluate((n) => [...document.querySelectorAll('[data-act="personOpen"]')].find((e) => e.textContent.includes(n))?.click(), name); });
    await openNamed('Aunt Ruth'); await check('Aunt Ruth: not in her contacts, her birthday, Add a phone number, Delete', { shot: 'person-ruth' });
    await tap('[data-act="personChange"]'); await check('Change Aunt Ruth: names, Also called, relationship, kid or adult from her birthday', { shot: 'person-form' });
    await fill('[data-pf="also"]', 'Ruthie'); await tap('[data-act="personSave"]'); await check('Aunt Ruth saved: Also called Ruthie', { toast: true });
    // People P2 (Jen, Dec 4): everything linked to her on her page, and a way to add what she doesn't have yet.
    await tap('[data-act="personFam"][data-id="fam-ashley"]'); await check('P2: Aunt Ruth is in Ashley’s family', { toast: true, shot: 'person-ruth-fam' });
    await tap('[data-act="personFeastAdd"]'); await check('P2: Aunt Ruth added to Friends going, with Undo', { undo: true, shot: 'person-ruth-feast' });
    await tap('[data-act="personFeastFriends"]'); await check('P2: Going opens Friends going');
    await tap('[data-act="fFriendNew"]'); await fill('#fFindText', 'ru'); await check('P2: Add a friend finds everyone in People: Aunt Ruth');
    await fill('#fFindText', 'Aunt May'); await check('P2: a new name: Add Aunt May to People');
    await goWork('allPeople'); await openNamed('Friend Carol'); await tap('[data-act="personFamNew"]'); await check('P2: Make a family from Friend Carol’s page, Carol ticked', { shot: 'person-famnew' });
    await tap('[data-act="famCancel"]'); await tap('[data-act="cGift"]'); await check('P2: Add a gift for Friend Carol, her name tag made', { shot: 'person-gift' });
    await goWork('allPeople'); await openNamed('Aunt Ruth');
    await tap('[data-act="personMerge"]'); await check('Same person as…: pick the other one', { shot: 'person-merge' });
    await both(async (p) => { const v = await p.evaluate(() => [...document.querySelectorAll('#mergeOther option')].find((o) => o.textContent === 'Friend Carol')?.value); await p.selectOption('#mergeOther', v); });
    await check('Same person as… Friend Carol: both have a birthday, which one is right?');
    await tap('[data-act="mergeCancel"]'); await tap('[data-act="personDelete"]'); await check('Deleted Aunt Ruth, with her birthday, and Undo', { undo: true });
    await goWork('allPeople'); await openNamed('Jen'); await check('Jen: in her contacts, her card, her anniversary', { shot: 'person-jen' });
    await goWork('allPeople'); await tap('[data-act="personNew"]'); await fill('[data-pf="first"]', 'Bobby'); await check('Add a person: Bobby, a new name', { shot: 'person-new' });
    await tap('[data-act="personSave"]'); await check('Bobby is in People', { toast: true });
    await tap('[data-act="personPhone"]'); await check('Bobby: + Add a phone number opens the contact form with his name');
    // Birthday names (Jen, Dec 4): First, Middle and Last name, Who is this? from People only, and a door to their page.
    await goWork('allPeople'); await openNamed('Bobby'); await tap('[data-act="personChange"]'); await check('Change Bobby: First, Middle name (optional), Last name', { shot: 'person-middle' });
    await goWork('birthdays'); await tap('[data-act="bdayNew"]'); await check('Add a birthday: First, Middle and Last name; Who is this? lists People, no New contact', { shot: 'bday-names' });
    await fill('[data-yf="first"]', 'Bobby'); await check('Typing Bobby: Already in People: Bobby');
    await tap('[data-act="bdayWho"]'); await check('Picked Bobby: his name in the boxes, No one, kept in People');
    await goWork('allPeople'); await openNamed('Friend Carol'); await tap('[data-act="bdayOpen"]'); await check('Friend Carol’s birthday: Friend Carol in People', { shot: 'bday-door' });
    await goWork('settings'); }
  // ---- Leaving (Jen, Dec 2): Lock Lifehack after in Settings, and her phone's Back button ----
  { const lockCard = (p) => p.evaluate(() => [...document.querySelectorAll('section.card')].find((x) => x.querySelector('.label')?.textContent === 'Lock Lifehack after')?.outerHTML || '');
    const cardSame = async (name, shot) => { const a = norm(await lockCard(app)), q = norm(await lockCard(pr)); checked++; const ok = a && a === q; console.log(ok ? `✓ ${name}` : `✗ ${name}\n   app:   ${a}\n   proto: ${q}`); if (!ok) diffs++;
      if (shot) { await app.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); } };
    await cardSame('Settings: Lock Lifehack after, 1 hour to start');
    await tap('[data-act="lockAfter"][data-v="day"]'); await cardSame('Settings: Lock Lifehack after, End of the day', 'lockafter');
    await tap('[data-act="lockAfter"][data-v="60"]'); await cardSame('Settings: Lock Lifehack after, back to 1 hour');
    const back = () => both(async (p) => { await p.evaluate(() => history.back()); });
    const titles = async () => [(await snap(app)).title, (await snap(pr)).title];
    await goWork('today'); const [todayTitle] = await titles(); await goWork('settings');
    const backTo = async (name, want) => { await back(); const [a, q] = await titles(); checked++; const ok = a === want && q === want; console.log(ok ? `✓ ${name}` : `✗ ${name}: app "${a}" / prototype "${q}", wanted "${want}"`); if (!ok) diffs++; };
    await backTo('Back from Settings: More', 'More');
    await backTo('Back from More: Today', todayTitle);
    await backTo('Back on Today: stays on Today, Lifehack still open', todayTitle);
    await goWork('add'); await tap('[data-act="addType"]'); await back(); await check('Back partway through Add: the step before', { shot: 'addback' });
    await backTo('Back on Add\'s first step: Today', todayTitle);
    await goWork('settings'); }
  // ---- A helper asks from their own phone (Jen, Dec 2): Add a phone, then Jen's phone (a fresh
  // phone with its own storage) makes the link, her phone opens it and taps Accept. ----
  await goWork('addDevice'); await check('Add a phone or tablet', { shot: 'adddevice' });
  {
    const ctx = await b.newContext({ viewport: { width: 360, height: 860 } });
    const jen = await ctx.newPage(); await jen.clock.install({ time: new Date('2026-12-04T13:30:00Z') });
    jen.on('pageerror', (e) => console.log('JEN ERR', e.message));
    await jen.goto(`http://localhost:${process.env.PORT || 8787}/`); await jen.waitForTimeout(800);
    await goWork('settings'); await (await pr.$('[data-act="setupStart"]')).dispatchEvent('click'); await pr.waitForTimeout(300);
    const LINK = /https?:\/\/[^<\s"]*#help=[A-Za-z0-9._-]+/g;
    const pair = async (name, shot) => {
      const a = await snap(jen), q = await snap(pr); checked++;
      const x = norm(a.main).replace(LINK, 'LINK'), y = norm(q.main).replace(LINK, 'LINK'); const out = [];
      if (a.title !== q.title) out.push(`title: app "${a.title}" / prototype "${q.title}"`);
      if (x !== y) { let i = 0; while (i < x.length && x[i] === y[i]) i++; out.push(`page differs at ${i}:\n   app:   …${x.slice(Math.max(0, i - 120), i + 200)}\n   proto: …${y.slice(Math.max(0, i - 120), i + 200)}`); }
      if (await jen.evaluate(() => document.documentElement.scrollWidth > innerWidth)) out.push('the app page is wider than the phone');
      if (shot) { await jen.screenshot({ path: `${SHOTS}/${shot}-app.png`, fullPage: true }); await pr.screenshot({ path: `${SHOTS}/${shot}-proto.png`, fullPage: true }); }
      console.log(out.length ? `✗ ${name}\n  ${out.join('\n  ')}` : `✓ ${name}`); diffs += out.length ? 1 : 0;
    };
    const jenTap = async (aSel, qSel) => { await (await jen.$(aSel)).dispatchEvent('click'); await (await pr.$(qSel)).dispatchEvent('click'); await jen.waitForTimeout(600); await pr.waitForTimeout(300); };
    await jenTap('[data-act="go"][data-to="join"]', '[data-act="setupJoin"]'); await pair("Jen's phone: Bring Lifehack to this phone", 'join');
    await jenTap('[data-act="go"][data-to="askStart"]', '[data-go="askStart"]'); await pair("Jen's phone: Ask to be her helper", 'askstart');
    await jen.fill('#askName', 'Jen'); await pr.fill('#askName', 'Jen');
    await jenTap('[data-act="askMake"]', '[data-act="askMake"]'); await jen.waitForTimeout(800); await pair("Jen's phone: Send her your request", 'askwait');
    const link = await jen.evaluate(() => document.querySelector('.note')?.innerText || '');
    await app.evaluate((h) => { location.hash = h; }, new URL(link).hash); await app.waitForTimeout(1200);
    await pr.evaluate(() => { const el = document.createElement('button'); el.dataset.act = 'askSee'; document.querySelector('#app').append(el); el.click(); }); await pr.waitForTimeout(300);
    await check("Her phone: Jen's phone wants to be your helper", { shot: 'helpaccept' });
    await tap('[data-act="helpAccept"]'); await app.waitForTimeout(1500); await check('Her phone: Added', { shot: 'helpadded' });
    await jen.waitForTimeout(6000);
    { const t = await jen.evaluate(() => document.querySelector('h1')?.innerText || ''); checked++; const ok = t === 'Choose a 6-digit PIN';
      console.log(ok ? "✓ Jen's phone moved on by itself to Choose a 6-digit PIN" : `✗ Jen's phone after Accept shows "${t}"`); if (!ok) diffs++; }
    await ctx.close();
    await goWork('settings');
  }
  }
  // ---- Quizzes (Q2): the Quizzes page with Esther's course quiz and Refresher review, Pick classes,
  // the Esther course page with its Course quizzes card, and a refresher's title. The app gets the
  // prototype's four Esther classes (st7 to st10). The questions themselves are shuffled
  // differently on each side, so a quiz under way is compared by its title only. ----
  await app.evaluate(async () => {
    const store = await import('/js/core/store.js'); const s = await import('/js/screens/study.js'); const ui = await import('/js/screens/ui.js');
    for (const [n, chapters, v] of [[1, [1, 2], 'Esther 1–2'], [2, [3, 4, 5], 'Esther 3–5'], [3, [6, 7, 8], 'Esther 6–8'], [4, [9, 10], 'Esther 9–10']])
      await store.put('study', { kind: 'fi', status: 'done', course: 'Esther', session: n, sessions: 4, speaker: { id: 'cogwa-21768', title: 'Dr.', first: 'Ralph', last: 'Levy' }, cong: null, given: null, done: '2026-12-03', passages: [{ book: 'Esther', chapters }], note: '', fi: { course: 'esther', n, v }, at: 4 + n }, { id: 'st' + (6 + n) });
    await s.loadStudy(); ui.render();
  });
  await goWork('studyQuizzes'); await check('Quizzes: Ready for you and Refresher review', { shot: 'qz-quizzes' });
  await tap('[data-act="qzReview"]'); await check('Quizzes: Pick classes', { shot: 'qz-pick' });
  await tap('[data-act="qzrAll"][data-c="esther"]'); await tap('[data-act="qzrSize"][data-n="10"]'); await check('Quizzes: Pick classes, Esther picked, 10 questions', { shot: 'qz-picked' });
  await fill('#qzrSearch', 'ruth'); await check('Quizzes: Pick classes, search finds nothing');
  await fill('#qzrSearch', ''); await tap('[data-act="qzrStart"]');
  if (want('Quizzes')) { const a = await snap(app), q = await snap(pr); checked++; const ok = a.title === 'Refresher review' && q.title === 'Refresher review';
    console.log(ok ? '✓ Quizzes: a refresher review under way (title)' : `✗ refresher title: app "${a.title}" / prototype "${q.title}"`); if (!ok) diffs++; }
  await goWork('studyQuizzes'); await check('Quizzes: Pick up where you left off, the refresher');
  await goWork('studyClasses'); await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200); await tap('[data-act="fiCourse"][data-id="esther"]'); await check('Quizzes: Esther\'s course page with Course quizzes', { shot: 'qz-course' });
  // The course quiz itself: both sides get the same "random" numbers, so the same questions in the same order.
  await both(async (p) => { await p.evaluate(() => { let n = 7; Math.random = () => ((n = (n * 16807) % 2147483647) / 2147483647); }); });
  await tap('[data-act="qzCourse"][data-c="esther"]'); await check('Quizzes: Esther course quiz, question 1', { shot: 'qz-cq1' });
  for (let i = 0; i < 10; i++) {
    const multi = await app.$('[data-act="qzCheck"]');
    await tap('[data-act="qzPick"][data-k="0"]');
    if (multi) { if (i === 1) await check('Quizzes: a choose-all question, one ticked'); await tap('[data-act="qzCheck"]'); }
    if (i === 0) await check('Quizzes: question 1 answered, with why');
    await tap('[data-act="qzNext"]');
  }
  await check('Quizzes: course quiz results', { shot: 'qz-cqdone' });
  await tap('[data-act="qzDone"]'); await check('Quizzes: back on Esther\'s page, Last: score', { shot: 'qz-course-after' });
  await goWork('studyQuizzes'); await check('Quizzes: My quizzes with the course quiz');
  await tap('[data-act="qzOpen"]'); await check('Quizzes: the course quiz as she took it', { shot: 'qz-past' });
  // ---- Print my quizzes and quizzes on paper (Q3): Print this quiz, the chooser, both printouts,
  // Do it on paper from the course page, the blank quiz and its key, Pick up, Enter my answers. ----
  await tap('[data-act="qzPrintOne"]'); await check('Quizzes: Print this quiz', { shot: 'qp-one' });
  await goWork('studyQuizzes'); await tap('[data-act="qzPrint"]'); await check('Quizzes: Print my quizzes', { shot: 'qp-choose' });
  await tap('[data-act="qpShow"]'); await check('Quizzes: the printout, scores only', { shot: 'qp-scores' });
  await tap('[data-act="qpChange"]'); await tap('[data-act="qpWhat"][data-w="whole"]'); await check('Quizzes: Print my quizzes, whole quizzes');
  await tap('[data-act="qpShow"]'); await check('Quizzes: the printout, whole quizzes', { shot: 'qp-whole' });
  await goWork('studyClasses'); await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200); await tap('[data-act="fiCourse"][data-id="esther"]');
  await both(async (p) => { await p.evaluate(() => { let n = 11; Math.random = () => ((n = (n * 16807) % 2147483647) / 2147483647); }); });
  await tap('[data-act="qzPaper"][data-c="esther"][data-n="2"]'); await check('Quizzes: On paper', { shot: 'qp-paper' });
  await tap('[data-act="qzPaperShow"][data-w="quiz"]'); await check('Quizzes: the paper quiz', { shot: 'qp-blank' });
  await goWork('studyQuizPaper'); await tap('[data-act="qzPaperShow"][data-w="key"]'); await check('Quizzes: the answer key', { shot: 'qp-key' });
  await goWork('studyQuizPaper'); await tap('[data-act="qzPaperDone"]'); await check('Quizzes: Esther\'s page with a paper quiz waiting');
  await goWork('studyQuizzes'); await check('Quizzes: Pick up, on paper', { shot: 'qp-pickup' });
  await tap('.card [data-act="qzEnter"]'); await check('Quizzes: Enter my answers', { shot: 'qp-enter' });
  for (let i = 0; i < 10; i++) await tap(`[data-act="qzeLetter"][data-i="${i}"][data-k="${i % 3}"]`);
  await check('Quizzes: Enter my answers, filled in');
  await tap('[data-act="qzeDone"]'); await check('Quizzes: a paper quiz\'s score', { shot: 'qp-score' });
  await tap('[data-act="qzDone"]'); await goWork('studyQuizzes'); await check('Quizzes: My quizzes with one on paper');
  await tap('[data-act="qzReview"]'); await tap('[data-act="qzrAll"][data-c="esther"]'); await check('Quizzes: Pick classes with Do it on paper');
  // ---- Deuteronomy (Jen, Dec 15): its course page (14 classes, none watched), class 3's form with the
  // verses checked against the transcript (no "Please check the verses" note), class 6's form with the
  // video's length filled in, and Pick classes listing Deuteronomy. ----
  await goWork('studyClasses'); await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200);
  await tap('[data-act="fiCourse"][data-id="deuteronomy"]'); await check('Deuteronomy: course page', { shot: 'dt-course' });
  await tap('[data-act="fiPick"][data-n="3"]'); await check('Deuteronomy: class 3 form, verses checked', { shot: 'dt-c3' });
  await tap('[data-act="sCancel"]');
  await goWork('studyClasses'); await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200);
  await tap('[data-act="fiCourse"][data-id="deuteronomy"]'); await tap('[data-act="fiPick"][data-n="6"]'); await check('Deuteronomy: class 6 form with its length', { shot: 'dt-c6' });
  await tap('[data-act="sCancel"]');
  await goWork('studyQuizzes'); await tap('[data-act="qzReview"]'); await check('Deuteronomy: Pick classes', { shot: 'dt-pick' });
  // ---- Joshua and Judges (Jen, Dec 15): its course page (15 classes, none watched), class 13's form
  // with the video's length filled in, and Pick classes listing it. ----
  await goWork('studyClasses'); await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200);
  await tap('[data-act="fiCourse"][data-id="joshua-and-judges"]'); await check('Joshua and Judges: course page', { shot: 'jj-course' });
  await tap('[data-act="fiPick"][data-n="13"]'); await check('Joshua and Judges: class 13 form with its length', { shot: 'jj-c13' });
  await tap('[data-act="sCancel"]');
  await goWork('studyQuizzes'); await tap('[data-act="qzReview"]'); await check('Joshua and Judges: Pick classes', { shot: 'jj-pick' });
  await goWork('settings');
  // ---- Watching part of it (L1): the app gets the prototype's own Bible study sample (its entries and
  // Earlier study, read from proto.js), so Bible study, Keep watching, Where did I stop?, My plan,
  // a course page, a started class's page, I've started on the form and I finished it are compared. ----
  {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/prototype/proto.js'), 'utf8');
    const range1 = (n) => Array.from({ length: n }, (_, i) => i + 1); // eslint-disable-line no-unused-vars
    const recs = [...src.matchAll(/^\s*(\{ id: 'st\d+', data: .*\} \}),\s*$/gm)].map((m) => eval('(' + m[1] + ')'));
    const marks = eval('(' + /^\s*bibleMarks: (.*),\s*$/m.exec(src)[1] + ')');
    // The sample's review times (L2) too, so every page with Exodus class 4 matches from the start.
    const revs = [...src.matchAll(/^\s*(\{ id: 'rv\d+', data: .*\} \}),\s*$/gm)].map((m) => eval('(' + m[1] + ')'));
    await app.evaluate(async ({ recs, marks, revs }) => {
      const store = await import('/js/core/store.js'); const bible = await import('/js/core/bible.js'); const s = await import('/js/screens/study.js'); const ui = await import('/js/screens/ui.js');
      for (const r of await store.all('study')) await store.remove(r.id);
      for (const r of recs) await store.put('study', r.data, { id: r.id });
      for (const [book, m] of Object.entries(marks)) await store.put('bible', m, { id: bible.bookId(book) });
      for (const r of revs) await store.put('studyReview', r.data, { id: r.id });
      await s.loadStudy(); ui.render();
    }, { recs, marks, revs });
  }
  await goWork('bible'); await check('Watching: Bible study, Keep watching', { shot: 'l1-bible' });
  await goWork('today'); await check('Watching: Today, Keep watching on the Bible study bar', { shot: 'l1-today', part: '.biblebar' });
  await goWork('bible'); await tap('[data-act="wStop"][data-id="st11"]'); await check('Watching: Where did I stop?', { shot: 'l1-stop' });
  await fill('[data-wv="at"]', '1:05'); await tap('[data-act="wSave"]'); await check('Watching: past the end, Did you finish it?', { shot: 'l1-end' });
  await tap('[data-act="wEndNo"]'); await check('Watching: Not yet, still started', { undo: true });
  await tap('[data-act="wStop"][data-id="st11"]'); await fill('[data-wv="at"]', '33'); await tap('[data-act="wSave"]'); await check('Watching: saved, stopped at 33 min', { undo: true, shot: 'l1-saved' });
  await goWork('studyPlan'); await check('Watching: My plan with Started', { shot: 'l1-plan' });
  await tap('[data-act="sOpen"][data-id="st11"]'); await app.waitForTimeout(1200); await check('Watching: a started class\'s page', { shot: 'l1-entry' });
  await tap('[data-act="wStop"][data-id="st11"][data-sit="w1"]'); await check('Watching: Change a sitting', { shot: 'l1-change' });
  await tap('[data-act="wClose"]'); await tap('[data-act="sCancel"]');
  await goWork('studyClasses'); await check('Watching: FI classes with one started');
  await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200); await fill('#fiSearch', 'exodus'); await check('Watching: FI\'s list, 1 started');
  await tap('[data-act="fiCourse"][data-id="exodus"]'); await check('Watching: Exodus\'s page, class 6 started', { shot: 'l1-course' });
  await goWork('studyList'); await check('Watching: My study, started first');
  await goWork('bible'); await tap('[data-act="sNew"][data-k="sermon"]'); await app.waitForTimeout(1200); await check('Watching: a new one, Start sermon and Save to my plan', { shot: 'l1-form' });
  await tap('[data-act="sCancel"]');
  await goWork('studyPrint'); await goWork('studyBooklet'); await check('Watching: the booklet with a started class', { shot: 'l1-booklet' });
  await goWork('bible'); await tap('[data-act="wStop"][data-id="st11"]'); await check('Watching: Where did I stop? with I finished');
  await tap('[data-act="wClose"]');
  await goWork('bible'); await tap('[data-act="wFinish"][data-id="st11"]'); await check('Watching: I finished it, When?', { shot: 'l1-finish' });
  await tap('[data-act="wFinSave"]'); await check('Watching: finished, Next up again', { undo: true, shot: 'l1-finished' });
  await tap('[data-act="sStartIt"]'); await check('Watching: Start sermon on Next up, now Keep watching', { undo: true, shot: 'l1-started' });
  await goWork('settings');
  // ---- Review time (L2): the prototype's two reviews on Exodus class 4 (read from proto.js) go into the
  // app too, then Log review time from Bible study, the sheet, Progress, a course page, the class's
  // page with Change, Remove's question and the booklet are compared. ----
  {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/prototype/proto.js'), 'utf8');
    const revs = [...src.matchAll(/^\s*(\{ id: 'rv\d+', data: .*\} \}),\s*$/gm)].map((m) => eval('(' + m[1] + ')'));
    await app.evaluate(async ({ revs }) => {
      const store = await import('/js/core/store.js'); const s = await import('/js/screens/study.js'); const ui = await import('/js/screens/ui.js');
      for (const r of revs) await store.put('studyReview', r.data, { id: r.id });
      await s.loadStudy(); ui.render();
    }, { revs });
  }
  await goWork('bible'); await check('Review time: Bible study with Log review time', { shot: 'l2-bible' });
  await tap('[data-act="rvPick"]'); await check('Review time: What did you review?', { shot: 'l2-pick' });
  await fill('#rvSearch', 'exodus'); await check('Review time: Find another');
  await tap('.card [data-act="rvOpen"][data-id="st5"]'); await check('Review time: the sheet', { shot: 'l2-sheet' });
  await tap('[data-act="rvSave"]'); await check('Review time: Pick how long');
  await tap('[data-act="rvMins"][data-m="other"]'); await tap('[data-act="rvDid"][data-k="other"]'); await check('Review time: Another time and Other', { shot: 'l2-other' });
  await tap('[data-act="rvMins"][data-m="45"]'); await tap('[data-act="rvDid"][data-k="other"]'); await tap('[data-act="rvDid"][data-k="notes"]');
  await tap('[data-act="rvSave"]'); await check('Review time: saved', { undo: true });
  await goWork('bibleProgress'); await check('Review time: Progress, Time reviewing', { shot: 'l2-progress' });
  await goWork('studyClasses'); await check('Review time: FI classes, Reviewed 3 times');
  await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200); await fill('#fiSearch', 'exodus'); await tap('[data-act="fiCourse"][data-id="exodus"]'); await check('Review time: Exodus\'s page', { shot: 'l2-course' });
  await tap('[data-act="fiPick"][data-n="4"]'); await tap('.card [data-act="sOpen"][data-id="st5"]'); await app.waitForTimeout(1200); await check('Review time: the class\'s page', { shot: 'l2-entry' });
  await tap('[data-act="rvOpen"][data-r="rv1"]'); await check('Review time: Change', { shot: 'l2-change' });
  await tap('[data-act="rvClose"]'); await tap('[data-act="sRemove"]'); await check('Review time: Remove asks first', { shot: 'l2-remove' });
  await tap('[data-act="sRmNo"]'); await tap('[data-act="sCancel"]');
  await goWork('studyPrint'); await goWork('studyBooklet'); await check('Review time: the booklet', { shot: 'l2-booklet' });
  await goWork('settings');
  // ---- Every date and Watch it again (L3): the sample's Exodus class 4, watched twice (st5, st12). ----
  await goWork('bible'); await check('Every date: Bible study, Next chapter unmoved, FI classes counted once');
  await goWork('studyClasses'); await tap('[data-act="studyCourse"][data-c="Exodus"]'); await check('Every date: FI classes, one row with both days', { shot: 'l3-classes' });
  await tap('[data-act="fiOpen"]'); await app.waitForTimeout(1200); await fill('#fiSearch', 'exodus'); await tap('[data-act="fiCourse"][data-id="exodus"]'); await check('Every date: Exodus\'s page, its days', { shot: 'l3-course' });
  await tap('[data-act="fiPick"][data-n="4"]'); await check('Every date: This class', { shot: 'l3-thisclass' });
  await tap('.card [data-act="sOpen"][data-id="st5"]'); await app.waitForTimeout(1200); await check('Every date: the first watch\'s page, Every date and no Watch it again', { shot: 'l3-entry' });
  await tap('[data-act="sCancel"]'); await tap('[data-act="sAgain"]'); await check('Every date: Watch it again, the form', { shot: 'l3-again' });
  await tap('[data-act="sCancel"]');
  await goWork('bibleBooks'); await both(async (p) => { await p.evaluate(() => { const el = document.createElement('button'); el.dataset.act = 'bibleBook'; el.dataset.b = 'Exodus'; document.querySelector('#app main').append(el); el.click(); }); });
  await tap('[data-act="bibleCh"][data-c="8"]'); await check('Every date: Exodus, chapter 8\'s dates and History', { shot: 'l3-book' });
  await tap('[data-act="bibleChDates"][data-c="8"]'); await check('Every date: All dates');
  await goWork('studyPrint'); await goWork('studyBooklet'); await check('Every date: the booklet, watched again', { shot: 'l3-booklet' });
  await goWork('settings');
  // ---- Bible study, the rest of its screens (Jen, Dec 12: "all Bible study screens"): Books, a book,
  // My study, Sermons, Speakers, a speaker and a congregation, Progress, Print my study, the forms,
  // Books and chapters, and Add several. The app gets the prototype's own speakers too. ----
  {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../public/prototype/proto.js'), 'utf8');
    const mySpeakers = eval('(' + /^\s*mySpeakers: (\{.*\}),\s*$/m.exec(src)[1] + ')');
    await app.evaluate(async ({ mySpeakers }) => {
      const store = await import('/js/core/store.js'); const s = await import('/js/screens/study.js'); const ui = await import('/js/screens/ui.js');
      for (const [id, d] of Object.entries(mySpeakers)) await store.put('speakers', d, { id });
      await s.loadStudy(); ui.render();
    }, { mySpeakers });
  }
  await goWork('bible'); await check('Bible study: the page', { shot: 'bs-bible' });
  await goWork('bibleBooks'); await check('Bible study: Books, Old Testament', { shot: 'bs-books' });
  await tap('[data-act="bibleSection"][data-s="law"]'); await check('Bible study: Books, The Law open');
  await tap('[data-act="bibleTestament"][data-t="nt"]'); await check('Bible study: Books, New Testament', { shot: 'bs-books-nt' });
  await tap('[data-act="bibleTestament"][data-t="ot"]'); await tap('[data-act="bibleSection"][data-s="law"]'); await tap('[data-act="bibleBook"][data-b="Genesis"]'); await check('Bible study: a book, Genesis', { shot: 'bs-book' });
  await tap('[data-act="bibleCh"][data-c="1"]'); await check('Bible study: a chapter\'s verses and dates', { shot: 'bs-chapter' });
  await goWork('studyList'); await check('Bible study: My study', { shot: 'bs-mystudy' });
  await fill('#sSearch', 'exodus'); await check('Bible study: My study, search');
  await fill('#sSearch', '');
  await goWork('studySermons'); await check('Bible study: Sermons', { shot: 'bs-sermons' });
  await goWork('studyClasses'); await check('Bible study: FI classes', { shot: 'bs-classes' });
  await goWork('studyPlan'); await check('Bible study: My plan', { shot: 'bs-plan' });
  await goWork('studySpeakers'); await check('Bible study: Speakers', { shot: 'bs-speakers' });
  await tap('[data-act="spOpen"]'); await check('Bible study: a speaker', { shot: 'bs-speaker' });
  await tap('[data-act="spCancel"]'); await tap('[data-act="spTab"][data-t="congs"]'); await check('Bible study: Congregations', { shot: 'bs-congs' });
  await tap('[data-act="cgOpen"]'); await check('Bible study: a congregation', { shot: 'bs-cong' });
  await tap('[data-act="cgCancel"]');
  await goWork('bibleProgress'); await check('Bible study: Progress', { shot: 'bs-progress' });
  await tap('[data-act="progPart"][data-s="law"]'); await check('Bible study: Progress, The Law', { shot: 'bs-progress-part' });
  await goWork('studyPrint'); await check('Bible study: Print my study', { shot: 'bs-print' });
  await tap('[data-act="prWhat"][data-w="both"]'); await check('Bible study: Print my study, Both');
  await goWork('studyBooklet'); await check('Bible study: the booklet, Both', { shot: 'bs-booklet-both' });
  await goWork('studyPlan'); await tap('[data-act="sPlanNew"]'); await app.waitForTimeout(800); await check('Bible study: Plan a sermon or class', { shot: 'bs-planform' });
  await tap('[data-act="sCancel"]');
  await goWork('bible'); await tap('[data-act="sNew"][data-k="own"]'); await check('Bible study: Independent study', { shot: 'bs-own' });
  await tap('[data-act="sPickOpen"]'); await check('Bible study: Books and chapters', { shot: 'bs-pick' });
  await goWork('bible'); await goWork('studyList'); await tap('[data-act="bStart"]'); await check('Bible study: Add several', { shot: 'bs-batch' });
  await goWork('settings');
  // ---- The update she can't skip (Jen, Dec 1): Updating Lifehack… and the popup over every screen. Last: it blocks every tap. ----
  await goWork('updating'); await check('Updating Lifehack…', { shot: 'updating' });
  await goWork('settings');
  await app.evaluate(async () => (await import('/js/screens/install.js')).forceUpdate());
  await (await pr.$('[data-act="seeUpdate"]')).dispatchEvent('click'); await pr.waitForTimeout(300);
  { const pop = (p) => p.evaluate(() => document.querySelector('.popwrap')?.outerHTML || ''); const a = norm(await pop(app)), q = norm(await pop(pr)); checked++; const ok = a && a === q;
    console.log(ok ? '✓ Lifehack needs to update (popup)' : `✗ popup\n   app:   ${a}\n   proto: ${q}`); if (!ok) diffs++;
    await app.screenshot({ path: `${SHOTS}/popup-app.png` }); await pr.screenshot({ path: `${SHOTS}/popup-proto.png` }); }
  { await both(async (p) => { await p.evaluate(() => document.querySelector('.menu [data-to="calendar"], .menu [data-go="calendar"]')?.click()); });
    const a = await snap(app), q = await snap(pr); checked++; const ok = a.title === 'Settings' && q.title === 'Settings';
    console.log(ok ? '✓ a tap behind the popup does nothing, on both' : `✗ behind the popup: app "${a.title}" / prototype "${q.title}"`); if (!ok) diffs++; }
  console.log(`\n${checked} checks, ${diffs} with differences`);
  await b.close();
})();
