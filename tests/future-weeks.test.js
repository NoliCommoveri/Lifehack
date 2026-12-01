// Future work weeks (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md, section 4): This week's
// times and Breaks and lunch go up to 8 weeks ahead; a week she sets shows Set and keeps its own
// schedule; one she hasn't uses her usual schedule; Winter Fridays and breaks carry ahead. Drawn
// with the real section files, saved through the real (fake-database) store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null, scrollIntoView() {} };
globalThis.document ||= { getElementById: () => fakeRoot, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
const ui = await import('../public/js/screens/ui.js');
const { st, today, router } = ui;
const work = await import('../public/js/screens/work.js');
const wv = await import('../public/js/screens/workview.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
const { addDays } = await import('../public/js/core/dates.js');
const { weekStart, isWorkday } = await import('../public/js/core/work.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));

const T = today(), WK = weekStart(T), NEXT = addDays(WK, 7);
const PRESETS = [{ id: 'A', name: 'Schedule A', start: '07:00', end: '15:30', days: [1, 2, 3, 4, 5] }, { id: 'D', name: 'Schedule D', start: '11:00', end: '20:00', days: [1, 2, 3, 4, 5] }];
const tap = (name, data = {}) => work.section.taps[name] ? work.section.taps[name]({ dataset: data }, name) : work.section.act(name, { dataset: data });
async function reset(more = {}) {
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'workWeek', helper: false, editing: false, firstRun: false, settings: { home: { lat: 35.0745, lng: -85.0624, timeZone: 'America/New_York' }, sunsetBuffer: 20, winterFridays: false } });
  await storeM.put('work', { presets: PRESETS, blocks: [{ kind: 'lunch', label: 'Lunch', after: 240, len: 30 }], usualId: 'D', ...more }, { id: 'work-setup' });
  await work.loadWork(); await work.loadPto();
}

test('the arrows go from this week to 8 weeks ahead, no further', async () => {
  await reset();
  let html = work.workWeekHtml();
  assert.match(html, /<h2>This week<span class="muted small wkdates">/);
  assert.doesNotMatch(html, /data-n="-1"/, 'no week before this one');
  for (let i = 0; i < 10; i++) await tap('wkMove', { n: '1' });
  assert.equal(st.wkAt, addDays(WK, 56));
  html = work.workWeekHtml();
  assert.doesNotMatch(html, /data-act="wkMove" data-n="1"/, 'no arrow past 8 weeks');
  assert.equal(wv.wkName(NEXT, WK), 'Next week');
  assert.equal(wv.wkName(addDays(WK, 14), WK), `Week of ${Number(addDays(WK, 14).slice(5, 7))}/${Number(addDays(WK, 14).slice(8, 10))}`);
  assert.ok(!work.section.edits.includes('wkMove'), 'looking ahead changes nothing, so a helper can too');
});

test("a week ahead she hasn't set uses her usual schedule; one she sets shows Set and keeps its own", async () => {
  await reset();
  await tap('wkMove', { n: '1' });
  let html = work.workWeekHtml();
  assert.match(html, /Not set yet, so your usual schedule/);
  assert.match(html, /Which start that week\?/);
  assert.match(html, /data-id="D" data-wk="[^"]+" aria-pressed="true"/);
  assert.equal(work.shiftOn(addDays(NEXT, 1)).start, '11:00', 'Monday next week: her usual D');
  await tap('pickWeek', { id: 'A', wk: NEXT });
  html = work.workWeekHtml();
  assert.match(html, /<span class="pill paid">Set<\/span>/);
  assert.equal(work.shiftOn(addDays(NEXT, 1)).start, '07:00');
  assert.equal(st.work.usualId, 'D', 'a week ahead never changes her usual schedule');
  assert.equal(work.shiftOn(addDays(NEXT, 8)).start, '11:00', 'the week after still uses her usual');
  // Saved under that week's Sunday, and loaded again 8 weeks ahead.
  await tap('pickWeek', { id: 'A', wk: addDays(WK, 56) });
  await work.loadWork();
  assert.equal(st.weeks[addDays(WK, 56)].templateId, 'A');
  assert.ok(work.weekIsSet(NEXT));
  // Time off counts the week she set.
  const wd = (iso) => isWorkday(iso, { templates: PRESETS, weeks: st.weeks, usualId: st.work.usualId, overrides: st.overrides, holidays: [] });
  assert.equal(wd(addDays(NEXT, 1)), true); assert.equal(wd(NEXT), false, 'Sunday');
});

test('Winter Fridays apply to weeks ahead, tagged, unless she changed that Friday', async () => {
  await reset();
  st.settings.winterFridays = true;
  await tap('wkMove', { n: '1' }); await tap('wkMove', { n: '1' });
  const fri = addDays(st.wkAt, 5), thu = addDays(st.wkAt, 4);
  let html = work.workWeekHtml();
  assert.equal(work.shiftOn(fri).start, '07:00');
  assert.equal(work.shiftOn(thu).start, '11:00');
  assert.match(html, /7:00 am – 3:30 pm <span class="pill due">Winter Friday<\/span>/);
  await tap('changeDay', { d: fri }); await tap('dayTo', { id: 'D' });
  html = work.workWeekHtml();
  assert.equal(work.shiftOn(fri).start, '11:00', 'the day she changed wins');
  assert.match(html, /11:00 am – 8:00 pm <span class="pill due">Changed<\/span>/);
  assert.match(st.undo.text, /changed\.$/);
});

test('Breaks and lunch for a day ahead: set ahead, or the last one before it', async () => {
  await reset();
  await tap('wkMove', { n: '1' });
  const mon = addDays(NEXT, 1), tue = addDays(NEXT, 2);
  let html = work.workBreaksHtml();
  assert.match(html, /<h2>Next week/);
  assert.match(html, /<p class="label">Next week<\/p>/);
  assert.match(html, /\(same as before\)/);
  await work.setBreak(mon, 0, { after: 120 });
  assert.equal(work.breaksOn(mon)[0].after, 120);
  assert.equal(work.breaksOn(tue)[0].after, 120, 'Tuesday ahead: Monday ahead’s');
  assert.equal(work.breaksOn(T)[0].after, 240, 'today keeps its own');
  await tap('pickWeek', { id: 'A', wk: NEXT });
  await reset({ dayBreaks: {} });
  for (let i = 0; i < 8; i++) await tap('wkMove', { n: '1' });
  assert.match(work.workBreaksHtml(), /<h2>Week of/);
});

test("a week ahead she hasn't set: her usual, or nothing before she has one", async () => {
  await reset();
  const later = addDays(WK, 35 + 1); // a Monday 5 weeks ahead, never set in these tests
  assert.deepEqual(work.weekFor(later), { templateId: 'D', usual: true });
  assert.equal(work.weekIsSet(weekStart(later)), false);
  st.work.usualId = null;
  assert.equal(work.weekFor(later), null, 'no usual schedule yet: nothing assumed');
  assert.equal(work.shiftOn(later), null);
});
