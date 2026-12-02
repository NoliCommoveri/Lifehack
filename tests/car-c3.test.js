// Car and big purchases, session C3 (docs/CAR-AND-PURCHASES-PLAN.md, "C3 in detail"): a big
// purchase or a car service kept straight from a card charge, Find it in my card charges, and the
// one-time offer on Today for charges of $300 or more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeDexie } from './fake-dexie.js';
import * as kc from '../public/js/core/keep.js';
import * as cc from '../public/js/core/car.js';
import * as pc from '../public/js/core/purchases.js';

globalThis.Dexie = FakeDexie;
const fakeRoot = { innerHTML: '', insertAdjacentHTML() {}, querySelector: () => null };
globalThis.document ||= { getElementById: () => fakeRoot, querySelectorAll: () => [], querySelector: () => null, activeElement: null, createElement: () => ({ setAttribute() {}, remove() {}, style: {}, classList: { add() {}, remove() {} } }), body: { appendChild() {} } };
globalThis.window ||= { scrollTo() {} };
globalThis.confirm = () => true;
const D = '2026-12-04';
const tx = (id, amount, desc, day, pending = false) => ({ id, amount, desc, name: desc, day, pending });
const DC = { id: 'dc', label: 'Discover ••4417', kind: 'card', tx: [tx('0', -63.4, 'Publix', D, true), tx('1', 35, 'Payment, thank you', '2026-12-02'), tx('2', -64.98, 'Jiffy Lube', '2026-12-01'), tx('3', -849, 'Lowes', '2026-12-01'), tx('4', -1200, 'Best Buy', '2026-11-10')] };
const WF = { id: 'wf', label: 'Wells Fargo checking', kind: 'bank', tx: [tx('0', -500, 'Online transfer to Truist', D), tx('1', -400, 'Discover E-Payment', D), tx('2', -320, 'Check 1050', D), tx('3', 800, 'Direct deposit', D)] };

test('the offer: $300 or more, the last 10 days, from the day it started, not a payment, a move or a check, not used, not answered', () => {
  const accts = [DC, WF];
  let list = kc.offersOf(accts, { today: D, since: '2026-11-20' });
  assert.deepEqual(list.map((x) => x.key), ['dc|3'], 'Lowe’s only: Best Buy is too old, the rest aren’t purchases');
  assert.equal(list[0].amount, 849); assert.equal(list[0].label, 'Discover ••4417');
  assert.equal(kc.offersOf(accts, { today: D, since: '' }).length, 0, 'nothing before C3 opened on her phone');
  assert.equal(kc.offersOf(accts, { today: D, since: '2026-12-02' }).length, 0, 'a charge from before that day is never offered');
  assert.equal(kc.offersOf(accts, { today: D, since: '2026-11-20', held: new Set(['dc|3']) }).length, 0, 'kept or used');
  assert.equal(kc.offersOf(accts, { today: D, since: '2026-11-20', seen: [list[0].copy] }).length, 0, 'No thanks');
  assert.equal(kc.offersOf(accts, { today: '2026-12-12', since: '2026-11-20' }).length, 0, 'gone quietly after 10 days');
  // A pending charge she said No thanks to that posts under a new id stays answered.
  const pend = { ...DC, tx: [tx('p9', -849, 'Lowes', '2026-12-01', true)] };
  const seen = kc.offersOf([pend], { today: D, since: '2026-11-20' })[0].copy;
  const posted = { ...DC, tx: [tx('x1', -849, 'Lowes', '2026-12-02')] };
  assert.equal(kc.offersOf([posted], { today: D, since: '2026-11-20', seen: [seen] }).length, 0);
});

test('Find it in my card charges: near Bought on and the price, not used, closest first, at most 4', () => {
  assert.deepEqual(kc.chargesFor(DC, { on: '2026-12-01', price: '849', today: D }).map((c) => c.key), ['dc|3']);
  assert.deepEqual(kc.chargesFor(DC, { on: '2026-12-01', price: '', today: D }).map((c) => c.key), ['dc|2', 'dc|3', 'dc|0'], 'no price: by day, no payments');
  assert.deepEqual(kc.chargesFor(DC, { on: '2026-12-01', price: '849', today: D, held: new Set(['dc|3']) }), []);
  assert.deepEqual(kc.chargesFor(DC, { on: '2026-11-10', price: '1150', today: D }).map((c) => c.key), ['dc|4'], 'within 10%');
});

test('kept charges: one list for Balances, the bills and the offer; a pending one that posts is still found', () => {
  const copy = kc.keepCopy(DC, DC.tx[3], DC.label);
  assert.deepEqual(copy, { key: 'dc|3', acct: 'dc', amount: -849, day: '2026-12-01', desc: 'Lowes', label: 'Discover ••4417' });
  assert.equal(kc.keptLine(copy), 'From your Discover ••4417: 12/01 · Lowes · $849.00');
  const purchases = [{ id: 'p1', data: { what: 'Washer', tx: copy } }];
  const services = [{ id: 's1', data: { what: ['Oil change'], tx: kc.keepCopy(DC, DC.tx[2], DC.label) } }];
  const kept = kc.keptOf(purchases, services);
  const now = kc.keptNow(kept, [DC]);
  assert.equal(kc.keptText(now['dc|3']), 'Kept: Washer'); assert.equal(kc.keptText(now['dc|2']), 'Car service: Oil change');
  assert.deepEqual([...kc.keptKeys(kept, [DC])].sort(), ['dc|2', 'dc|3']);
  const reposted = { ...DC, tx: [tx('z', -849, 'Lowes', '2026-12-02')] };
  assert.deepEqual([...kc.keptKeys(kc.keptOf(purchases, []), [reposted])], ['dc|z']);
  assert.equal(kc.alsoKept([...kept, { tx: copy, kind: 'buy', id: 'p2', what: 'Dryer' }], 'buy', 'p1', copy), 'Also kept as Dryer');
  // Saved with the record, and never refreshed from the bank.
  assert.deepEqual(pc.cleanPurchase({ ...pc.emptyPurchase(), what: 'Washer', tx: copy }, D).purchase.tx, copy);
  assert.equal(pc.cleanPurchase({ ...pc.emptyPurchase(), what: 'Washer', tx: { key: 'x' } }, D).purchase.tx, undefined);
  assert.deepEqual(cc.cleanService({ car: 'c', what: ['Oil change'], on: D, tx: copy }, D).service.tx, copy);
});

test('the store name: her own spelling wins; car work by its words or her shops', () => {
  assert.equal(kc.storeName('Lowes', ['Best Buy', 'Lowe’s']), 'Lowe’s');
  assert.equal(kc.storeName('Bobs Tire', ['Lowe’s']), 'Bobs Tire');
  assert.ok(cc.looksLikeCar('JIFFY LUBE #1234')); assert.ok(cc.looksLikeCar('Bobs Tire'));
  assert.ok(cc.looksLikeCar('SMITH BROS', ['Smith Bros'])); assert.ok(!cc.looksLikeCar('LOWES #01907'));
  assert.deepEqual(cc.serviceCharges([{ key: 'a|1', day: D, amount: 50, desc: 'Jiffy Lube' }], { on: D, today: D, skip: new Set(['a|1']) }), [], 'a kept charge isn’t offered again');
});

test('the screens: Today’s offer, Keep from a charge, Find it, Unlink, and No thanks with Undo', async () => {
  const ui = await import('../public/js/screens/ui.js');
  const storeM = await import('../public/js/core/store.js');
  await storeM.openSession(await (await import('../public/js/core/crypto.js')).newHouseholdKey(), (await import('../public/js/core/hlc.js')).createClock('phone'));
  ui.router.tab = () => null; ui.router.draw = () => '';
  const buy = await import('../public/js/screens/purchases.js');
  const bv = await import('../public/js/screens/buyview.js');
  const st = ui.st;
  clearTimeout(st.undoT);
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, { screen: 'today', helper: false, synced: true, settings: { home: { timeZone: 'America/New_York' }, purchaseOfferSince: '2026-11-20' }, cars: [], carService: [], purchases: [], expenses: [], cash: [], cashMoves: [], bills: [], cards: [], checks: [], contacts: [], offerSeen: [], bankLinks: {} });
  const io = { ...buy.buyIo, bankTx: () => [DC], held: () => new Set(kc.keptKeys(kc.keptOf(st.purchases, []), [DC])), today: () => D, st };
  let h = bv.buyOfferHtml(io);
  assert.match(h, /\$849\.00 at Lowes[\s\S]*On your Discover ••4417, 12\/01[\s\S]*keep it as a big purchase\?[\s\S]*data-act="buyFromTx" data-k="dc\|3" data-b="today">Yes[\s\S]*No thanks/);
  await bv.buyAct('buyFromTx', { k: 'dc|3', b: 'today' }, io);
  const f = st.buyForm;
  assert.equal(st.screen, 'buyEdit');
  assert.deepEqual([f.bought, f.from, f.price, f.paidWith, f.acct, f.tx.key, f.back], ['2026-12-01', 'Lowes', '849.00', 'Discover ••4417', 'dc', 'dc|3', 'today']);
  assert.match(bv.buyEditHtml(io), /From your Discover ••4417: 12\/01 · Lowes · \$849\.00[\s\S]*data-act="buyTxOff"/);
  await bv.buyAct('buyTxOff', {}, io);
  assert.match(bv.buyEditHtml(io), /Find it in my card charges/);
  await bv.buyAct('buyFind', {}, io);
  assert.match(bv.buyEditHtml(io), /Which of these was it\?[\s\S]*data-k="dc\|3"/);
  await bv.buyAct('buyTx', { k: 'dc|3' }, io);
  f.what = 'Washer';
  await bv.buyAct('buySave', {}, io);
  const r = st.purchases[0];
  assert.equal(r.data.tx.key, 'dc|3');
  assert.equal(bv.buyOfferHtml(io), '', 'kept: the offer is gone');
  // Balances: what it was kept as, and Keep as big purchase or Car service on the others.
  const cx = { ...bv.keepCx(io), car: true, shops: [] };
  assert.match(bv.chargeKeepHtml(io, cx, 'dc', DC.tx[3]), /data-act="keptOpen" data-t="buy"[^>]*>Kept: Washer/);
  assert.match(bv.chargeKeepHtml(io, cx, 'dc', DC.tx[2]), /Keep as big purchase[\s\S]*data-act="svcFromTx"[^>]*>Car service/);
  assert.equal(bv.chargeKeepHtml(io, cx, 'dc', DC.tx[1]), '', 'a payment');
  // Unlink on its page frees the charge, and the offer comes back (it's still within 10 days).
  st.buyId = r.id;
  await bv.buyAct('buyUnlink', {}, io);
  assert.equal(st.purchases[0].data.tx, undefined);
  assert.match(bv.buyOfferHtml(io), /Lowes/);
  // No thanks: never again, on either phone; Undo puts it back.
  await bv.buyAct('buyOfferNo', { k: 'dc|3' }, io);
  assert.equal(st.offerSeen.length, 1);
  assert.equal(bv.buyOfferHtml(io), '');
  clearTimeout(st.undoT);
});
