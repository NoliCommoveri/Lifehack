// Things I Own's overview, the car's Paid off, and Pick from My Collection for a gift (Jen, Dec 4).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCar, paidOffText } from '../public/js/core/car.js';
import { totalSpent } from '../public/js/core/purchases.js';
import { asGift, giftChoices } from '../public/js/core/collection.js';
import { ownOverviewHtml } from '../public/js/screens/carview.js';

test('the car: Paid off with an optional day, never after today', () => {
  const t = '2026-12-04';
  assert.deepEqual([cleanCar({ name: 'A', paidOff: true, paidOffOn: '2024-08-15' }, t).car.paidOff, cleanCar({ name: 'A', paidOff: true, paidOffOn: '2024-08-15' }, t).car.paidOffOn], [true, '2024-08-15']);
  assert.equal(cleanCar({ name: 'A', paidOff: false, paidOffOn: '2024-08-15' }, t).car.paidOffOn, '');
  assert.match(cleanCar({ name: 'A', paidOff: true, paidOffOn: '2027-01-01' }, t).error, /paid it off/);
  assert.equal(paidOffText({ paidOff: true, paidOffOn: '2024-08-15' }), 'Paid off 08/15/2024');
  assert.equal(paidOffText({ paidOff: true }), 'Paid off');
  assert.equal(paidOffText({}), 'Not paid off yet');
});

test('big purchases: every price and plan cost, gone ones too', () => {
  const r = (data) => ({ data });
  assert.equal(totalSpent([r({ price: 899.99, plans: [{ cost: 120 }] }), r({ price: '', plans: [] }), r({ price: 1000, gone: '2026-01-01' })]), 2019.99);
});

test('the overview: things, each car, and what big purchases cost', () => {
  const h = ownOverviewHtml({ things: 1203, cars: [{ data: { name: 'My Toy', paidOff: true, paidOffOn: '2024-08-15' } }], spent: 2019.99 });
  assert.match(h, /Overview[\s\S]*My Collection[\s\S]*1,203 things[\s\S]*My Toy[\s\S]*Paid off 08\/15\/2024[\s\S]*Big purchases[\s\S]*\$2,019\.99 spent/);
  assert.match(ownOverviewHtml({ things: 1, cars: [], spent: 0 }), /1 thing<[\s\S]*Car[\s\S]*Not added yet/);
});

test('Pick from My Collection: not the Wish list, not given, not already theirs; becomes For them', () => {
  const tags = [{ id: 'tJ', data: { name: 'Jen', kind: 'person', personId: 'pJ' } }];
  const it = (id, data) => ({ id, data: { name: id, tags: [], ...data } });
  const items = [it('a'), it('wish', { wish: true }), it('given', { given: { to: 'tJ', on: '2026-01-01' } }), it('hers', { forWho: 'tJ', tags: ['tJ'] })];
  assert.deepEqual(giftChoices(items, tags, 'pJ').map((r) => r.id), ['a']);
  const g = asGift({ tags: ['x'] }, 'tJ', 'ctag-gift');
  assert.deepEqual([g.tags, g.forWho], [['x', 'tJ', 'ctag-gift'], 'tJ']);
});

test('Gifts given and Lent out: groups A to Z (Someone else and Not in a bucket last), the newest first in each (Jen, Dec 4)', async () => {
  const { givenLentGroups } = await import('../public/js/core/collection.js');
  const tags = [{ id: 'tZ', data: { name: 'Zed', kind: 'plain' } }, { id: 'tA', data: { name: 'Art', kind: 'plain' } }, { id: 'pB', data: { name: 'Beth', kind: 'person' } }, { id: 'pA', data: { name: 'Al', kind: 'person' } }];
  const buckets = [{ id: 'b1', data: { name: 'Zoo', kind: 'plain', tags: ['tZ'], order: 0 } }, { id: 'b2', data: { name: 'Art box', kind: 'plain', tags: ['tA'], order: 1 } }];
  const it = (id, tag, extra) => ({ id, data: { name: id, tags: tag ? [tag] : [], ...extra } });
  const lent = [it('l1', 'tZ', { lent: { on: '2026-01-01' } }), it('l2', 'tA', { lent: { on: '2026-02-01' } }), it('l3', 'tA', { lent: { on: '2026-05-01' } }), it('l4', '', { lent: { on: '2026-03-01' } })];
  assert.deepEqual(givenLentGroups(lent, buckets, tags, 'lent').map((g) => [g.name, g.items.map((i) => i.id)]), [['Art box', ['l3', 'l2']], ['Zoo', ['l1']], ['Not in a bucket', ['l4']]]);
  const given = [it('g1', '', { given: { to: 'pB', on: '2026-01-01' } }), it('g2', '', { given: { to: '', on: '2026-06-01' } }), it('g3', '', { given: { to: 'pA', on: '2026-02-01' } }), it('g4', '', { given: { to: 'pB', on: '2026-04-01' } })];
  const names = { pA: 'Al', pB: 'Beth' };
  assert.deepEqual(givenLentGroups(given, buckets, tags, 'given', (id) => names[id]).map((g) => [g.name, g.items.map((i) => i.id)]), [['Al', ['g3']], ['Beth', ['g4', 'g1']], ['Someone else', ['g2']]]);
});
