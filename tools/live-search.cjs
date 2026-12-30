// What comes in by itself never disturbs what she's typing, in a real browser (the Dec 29 review,
// P02-001 and P02-002). Claude runs this in its own session (Jen never does):
//   PORT=8791 node tools/dev-server.mjs &
//   PORT=8791 NODE_PATH=$(npm root -g) node tools/live-search.cjs
// Two phones: the real app at phone width, and a second copy of the phone's own store on another
// page, syncing through the real Worker. Every line must end ✓.
const { chromium } = require('playwright');
const BASE = `http://localhost:${process.env.PORT || 8787}`;
let bad = 0;
const check = (name, ok, more = '') => { console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : ' ' + more}`); if (!ok) bad++; };
const book = (name, x = {}) => ({ name, tags: [], bought: '2026-12-01', photos: { finished: null, box: null }, type: 'book', ...x });
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 390, height: 850 }, serviceWorkers: 'block' });
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  let release = null; // a book lookup, held until a check lets it go
  await p.route('**/api/book/lookup', async (r) => { await new Promise((ok) => { release = ok; }); await r.fulfill({ json: { found: true, book: { title: 'Recovered title', author: 'A. Writer' }, cover: '' } }); });
  await p.goto(BASE + '/#invite=dev'); await p.click('[data-act="setupNew"]');
  for (let r = 0; r < 2; r++) { await p.waitForSelector('[data-act="key"][data-k="1"]'); for (let i = 0; i < 6; i++) await p.click('[data-act="key"][data-k="1"]'); await p.waitForTimeout(600); }
  await p.click('[data-act="recoveryDone"]'); await p.waitForTimeout(500);
  const app = (fn, arg) => p.evaluate(`(async (arg) => { const store = await import('/js/core/store.js'), ui = await import('/js/screens/ui.js'), session = await import('/js/screens/session.js'), st = ui.st; return (${fn})(arg); })(${JSON.stringify(arg ?? null)})`);
  await app(async () => { st.firstRun = false; await store.saveSettings({ ...st.settings, home: st.settings?.home || { timeZone: 'America/New_York', lat: 40, lng: -75, label: 'Home' } }); await session.loadAll(); ui.set({ screen: 'today', msg: '' }); });
  await app(async () => session.syncNow());
  // The other phone: another copy of the store, with its own database and clock, and her key.
  await p.evaluate(async () => {
    const main = await import('/js/core/store.js'), D = window.Dexie;
    window.Dexie = class extends D { constructor(n, o) { super(n + '-other', o); } };
    const other = await import('/js/core/store.js?other'); window.Dexie = D;
    const { createClock } = await import('/js/core/hlc.js');
    await other.openSession(main.sessionRing(), createClock('phoneB', () => Date.now() + 1000));
    const token = await main.getMeta('token');
    window.other = { put: async (t, d, id) => { await other.put(t, d, { id }); await other.sync('', token); }, remove: async (id) => { await other.sync('', token); await other.remove(id); await other.sync('', token); } };
  });
  const far = (how, ...a) => p.evaluate(([h, x]) => window.other[h](...x), [how, a]);
  const pull = () => app(async () => session.syncNow());
  const go = (screen) => app(async (s) => { ui.set({ screen: s, msg: '' }); }, screen);
  const text = (s) => p.innerText(s);
  const caret = () => p.evaluate(() => { const a = document.activeElement; return [a.id || a.dataset.itf || a.tagName, a.value, a.selectionStart]; });

  // P02-002: a search already on screen
  await go('coll'); await p.waitForTimeout(500);
  await p.fill('#cSearch', 'Orchid');
  check('nothing of hers yet', /Not in your collection yet/.test(await text('#cFound')));
  await p.focus('#cSearch'); await p.evaluate(() => document.querySelector('#cSearch').setSelectionRange(3, 3));
  await far('put', 'collection', book('Orchid'), 'book-orchid1'); await pull();
  check('a focused search finds what the other phone added', /1 in your collection/i.test(await text('#cFound')) && !/Not in your/.test(await text('#cFound')), await text('#cFound'));
  check('her cursor and words stay', JSON.stringify(await caret()) === '["cSearch","Orchid",3]', JSON.stringify(await caret()));
  check('the count at the bottom follows', /1 thing in your collection/.test(await text('main')));
  check('the Books tile follows', /Books\s*1/.test(await text('.ctiles')), await text('.ctiles'));
  await p.evaluate(() => document.activeElement.blur());
  await far('remove', 'book-orchid1'); await pull();
  check('an unfocused one follows a delete', /Not in your collection yet/.test(await text('#cFound')));
  await p.evaluate(() => { window.scrollTo(0, 120); }); const y = await p.evaluate(() => scrollY);
  await far('put', 'collection', book('Orchid'), 'book-orchid2'); await pull();
  check('and an add, without moving the page', /1 in your collection/i.test(await text('#cFound')) && (await p.evaluate(() => scrollY)) === y);
  await p.evaluate(() => { scrollTo(0, 0); }); await p.click('.ctiles [data-act="cBucket"]:has-text("Books")');
  await p.focus('#cbSearch'); await p.keyboard.type('Or');
  await far('put', 'collection', book('Origami'), 'book-origami'); await pull();
  check('a bucket she\'s searching follows, and she goes on typing', /Origami/.test(await text('#cbList')) && JSON.stringify(await caret()) === '["cbSearch","Or",2]');
  await go('collWish'); await far('put', 'collection', book('Lantern', { wish: true, bought: '' }), 'book-lantern'); await pull();
  check('the Wish list follows', /Lantern/.test(await text('main')));

  // P02-001: a book's title that comes in late
  await p.evaluate(async () => window.other.put('collection', { name: (await import('/js/core/collection.js')).pendingName('9780141036144'), isbn: '9780141036144', lookup: 'pending', tags: [], bought: '2026-12-01', photos: { finished: null, box: null }, type: 'book' }, 'book-wait01'));
  await pull(); await go('coll');
  for (let i = 0; i < 50 && !release; i++) await p.waitForTimeout(50);
  check('the lookup is on its way', !!release);
  await p.click('main [data-act="cNew"].main'); await p.focus('[data-itf="name"]'); await p.keyboard.type('Unrelated draft');
  await p.evaluate(() => document.activeElement.setSelectionRange(4, 4));
  release(); await p.waitForSelector('.toast:has-text("Recovered title")');
  check('her words, box and cursor stay when it lands', JSON.stringify(await caret()) === '["name","Unrelated draft",4]', JSON.stringify(await caret()));
  // A photo arriving draws the form again, around her.
  await app(async () => { const c = await import('/js/screens/collection.js'); st.cPics = {}; const id = st.cItems.find((r) => r.data.name === 'Orchid').id; st.keepDraft = st.cDraft; await c.section.act('cOpen', { dataset: { id } }); });
  await p.focus('[data-itf="from"]'); await p.keyboard.type('Hobby Lob'); await p.waitForTimeout(400);
  check('nor when an item\'s photos finish loading', JSON.stringify(await caret()) === '["from","Hobby Lob",9]', JSON.stringify(await caret()));
  await app(async () => { st.cDraft = st.keepDraft; ui.set({ screen: 'collItem', msg: '' }); });
  await p.click('[data-act="cSave"]'); await p.waitForTimeout(400);
  const names = await app(async () => (await store.all('collection')).map((r) => r.data.name).sort());
  check('both books are saved', names.includes('Unrelated draft') && names.includes('Recovered title'), names.join(', '));
  check('no errors on the page', !errors.length, errors.join('; '));
  await b.close();
  console.log(bad ? `${bad} to fix` : 'All ✓'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
