// Desserts' For dropdown (Jen, Dec 1): she picks who she usually makes desserts for, and "Made one
// today for …" and Log a dessert follow it. Drawn and tapped with the real section file and store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
let typed = '';
globalThis.document ||= { getElementById: (id) => (id === 'dForNew' ? { value: typed, focus() {} } : fakeRoot), querySelectorAll: () => [], querySelector: () => null, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {} }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };

const ui = await import('../public/js/screens/ui.js');
const { st, router } = ui;
const rec = await import('../public/js/screens/records.js');
const storeM = await import('../public/js/core/store.js');
const { newHouseholdKey } = await import('../public/js/core/crypto.js');
const { createClock } = await import('../public/js/core/hlc.js');
await storeM.openSession(await newHouseholdKey(), createClock('phone'));
router.tab = () => null;
router.draw = () => '';
test.after(() => clearTimeout(st.undoT));
const tap = (act, data = {}) => rec.recordsAction(act, { dataset: data });

test('Desserts: For is a dropdown; the top button and Log a dessert follow who she picks', async () => {
  Object.assign(st, { screen: 'desserts', helper: false, settings: { home: { timeZone: 'America/New_York' } },
    deliveries: [{ id: 'd1', data: { date: '2026-11-24', dessert: 'Pecan pie', to: 'Joan next door' } }, { id: 'd2', data: { date: '2026-10-01', dessert: 'Pound cake', to: 'Pastor Dan' } }],
    contacts: [{ id: 'c1', data: { kind: 'person', name: 'Cousin Beth' } }, { id: 'c2', data: { kind: 'vendor', name: 'Jiffy Lube' } }] });
  let h = rec.dessertsHtml();
  assert.match(h, /<span class="label">For<\/span><select class="input" id="dFor" aria-label="For"><option value="Joan next door" selected>Joan next door<\/option><option value="Pastor Dan">Pastor Dan<\/option><option value="Cousin Beth">Cousin Beth<\/option><option value="\+">Someone else…<\/option><\/select>/, 'latest first, then People contacts; no businesses');
  assert.match(h, /Made one today for Joan next door/);
  await rec.dessertForPicked('dFor', 'Cousin Beth');
  assert.equal(st.dessertFor, 'Cousin Beth');
  assert.equal((await storeM.get('desserts-list')).data.forWho, 'Cousin Beth', 'kept');
  h = rec.dessertsHtml();
  assert.match(h, /Made one today for Cousin Beth/);
  assert.match(h, /<option value="Cousin Beth" selected>/);
  await tap('dessertLogOpen', { today: '1' });
  assert.equal(st.dlog.to, 'Cousin Beth');
  await rec.dessertForPicked('dFor', '+');
  assert.match(rec.dessertsHtml(), /<option value="\+" selected>Someone else…<\/option>[\s\S]*id="dForNew"[\s\S]*data-act="dessertForUse">Use/);
  typed = '  Mrs.   Lee ';
  await tap('dessertForUse');
  assert.equal(st.dessertFor, 'Mrs. Lee');
  assert.match(rec.dessertsHtml(), /<option value="Mrs\. Lee" selected>[\s\S]*Made one today for Mrs\. Lee/);
});
