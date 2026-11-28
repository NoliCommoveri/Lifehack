import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../public/js/core/grocery.js';
import { parseIngredient, cleanRecipe, searchRecipes, splitRecipeText, ingredientsToAdd, isoDuration } from '../public/js/core/recipes.js';

const rec = (name, extra = {}) => ({ id: 'id-' + name, data: { name, qty: '', note: '', status: 'need', timesBought: 0, ...extra } });
const STORES = [
  { chain: 'walmart', rule: 'any', usual: true, order: 0 },
  { chain: 'publix', rule: 'bogo', usual: false, order: 1 },
  { chain: 'foodcity', rule: 'deals', usual: false, order: 2 },
  { chain: 'aldi', rule: 'any', usual: false, order: 3 },
];
const D = (name, price, tag = 'Sale', saves = null, extra = {}) => ({ name, price, unit: '', tag, saves, wording: '', ...extra });
const DEALS = {
  foodcity: [D('Boneless chicken thighs', 1.99, 'Sale', 1.0, { unit: '/lb' }), D('Large eggs, dozen', 2.99, 'Sale', 0.8)],
  publix: [D('Chicken thighs', 2.29, 'Sale', 0.7), D('Cereal', 4.99, 'BOGO', 4.99), D('Pasta sauce', 3.49, 'BOGO', 3.49)],
  walmart: [D('Cereal', 3.48, 'Rollback', 0.5)],
  aldi: [D('Bananas', 0.44, 'Sale', 0.1), D('Pasta sauce', 1.89, 'Sale', 0.4)],
};
const where = (plan) => Object.fromEntries(plan.groups.flatMap((x) => x.items.map((i) => [i.rec.data.name, x.chain])));

test('each item goes to the best deal her rules allow; a BOGO counts as half price', () => {
  const items = ['Chicken thighs', 'Bananas', 'Milk', 'Eggs', 'Cereal', 'Pasta sauce'].map((n) => rec(n));
  const plan = g.storePlan({ items, stores: STORES, deals: DEALS });
  // Publix is BOGO only, so its chicken sale doesn't count; Food City's is cheaper anyway.
  assert.deepEqual(where(plan), { 'Chicken thighs': 'foodcity', Bananas: 'aldi', Milk: 'walmart', Eggs: 'foodcity', Cereal: 'publix', 'Pasta sauce': 'publix' });
  assert.deepEqual(plan.noDeal, ['Milk']);
  assert.equal(plan.usual, 'walmart');
  assert.deepEqual(plan.groups.map((x) => x.chain), ['walmart', 'publix', 'foodcity', 'aldi']); // her stores' order
});

test('BOGO only never takes a plain sale, and no deal anywhere goes to the usual store', () => {
  const stores = STORES.map((s) => (s.chain === 'publix' ? s : { ...s, rule: s.chain === 'walmart' ? 'any' : 'bogo' }));
  const plan = g.storePlan({ items: [rec('Bananas'), rec('Chicken thighs')], stores, deals: DEALS });
  assert.deepEqual(where(plan), { Bananas: 'walmart', 'Chicken thighs': 'walmart' });
  assert.deepEqual(plan.noDeal, ['Bananas', 'Chicken thighs']);
});

test('Fewer stops moves a lone deal saving under $1 to a store she is already going to', () => {
  const items = [rec('Bananas'), rec('Milk'), rec('Cereal')];
  const off = g.storePlan({ items, stores: STORES, deals: DEALS });
  assert.equal(where(off).Bananas, 'aldi');
  const on = g.storePlan({ items, stores: STORES, deals: DEALS, fewerStops: true });
  assert.equal(where(on).Bananas, 'walmart');
  const moved = on.groups.find((x) => x.chain === 'walmart').items.find((i) => i.rec.data.name === 'Bananas');
  assert.equal(moved.moved, true); assert.equal(moved.deal, null);
  // A lone deal saving $1 or more stays.
  const chicken = g.storePlan({ items: [rec('Chicken thighs'), rec('Milk')], stores: STORES, deals: DEALS, fewerStops: true });
  assert.equal(where(chicken)['Chicken thighs'], 'foodcity');
});

test('deal matching: exact, loose (ad wording), and never into a store her rules exclude', () => {
  assert.deepEqual(g.matchDeal('Eggs', D('Large eggs, dozen', 2.99)), { loose: false });
  assert.deepEqual(g.matchDeal('Tomatoes', D('Roma tomato', 1)), { loose: false });
  assert.equal(g.matchDeal('Milk', D('Almond butter', 3)), null);
  assert.deepEqual(g.matchDeal('Cereal', D("Kellogg's Frosted Flakes", 3, 'Sale', null, { wording: 'Kellogg’s cereal, 2 for $6' })), { loose: true });
  const deals = { publix: [D('Bananas', 0.3, 'Sale')] };
  const plan = g.storePlan({ items: [rec('Bananas')], stores: STORES, deals });
  assert.equal(where(plan).Bananas, 'walmart'); // Publix is BOGO only
});

test('the usual store: never a Deals only store, and it moves when hers is removed or changed', () => {
  let s = g.setRule(STORES, 'walmart', 'deals');
  assert.equal(s.find((x) => x.usual).chain, 'publix');
  assert.match(g.makeUsual(STORES, 'foodcity').error, /Deals only/);
  s = g.makeUsual(STORES, 'aldi').stores;
  assert.equal(g.usualStore(s).chain, 'aldi');
  s = g.removeStore(s, 'aldi');
  assert.equal(g.usualStore(s).chain, 'walmart');
  const added = g.addStore(s, 'dollargeneral').stores;
  assert.equal(added.at(-1).chain, 'dollargeneral'); assert.equal(added.at(-1).rule, 'any');
  assert.match(g.addStore(added, 'publix').error, /already/);
});

test('the list: no item twice, history kept, suggestions most bought first, Buy again', () => {
  const recs = [rec('Milk', { status: 'past', timesBought: 5, qty: '1 gallon' }), rec('Mustard', { status: 'past', timesBought: 1 }), rec('Bread')];
  assert.ok(g.addToList(recs, { name: 'bread' }).already);
  const back = g.addToList(recs, { name: 'milk', qty: '1 gallon' });
  assert.equal(back.id, 'id-Milk'); assert.equal(back.data.status, 'need'); assert.equal(back.data.timesBought, 5); assert.equal(back.data.name, 'Milk');
  const fresh = g.addToList(recs, { name: '  chicken   thighs ', qty: '2 lb', note: 'the store brand' });
  assert.equal(fresh.data.name, 'Chicken thighs'); assert.equal(fresh.data.qty, '2 lb'); assert.equal(fresh.id, undefined);
  assert.deepEqual(g.suggestions(recs, 'm').map((r) => r.data.name), ['Milk', 'Mustard']);
  assert.deepEqual(g.suggestions(recs, 'br'), []); // Bread is on the list already
  assert.deepEqual(g.buyAgain(recs).map((r) => r.data.name), ['Milk']);
});

test('checking off, Undo, and the next-morning clear', () => {
  const d = rec('Milk', { timesBought: 2, lastBought: '2026-11-01' }).data;
  const got = g.checkOff(d, 1000, '2026-12-02');
  assert.equal(got.status, 'got'); assert.equal(got.timesBought, 3); assert.equal(got.lastBought, '2026-12-02');
  assert.deepEqual(g.uncheck(got, d), { ...d, status: 'need', gotAt: 0, gotDay: '' });
  const recs = [{ id: 'a', data: got }, { id: 'b', data: g.checkOff(d, 2000, '2026-12-03') }];
  assert.deepEqual(g.toClearByMorning(recs, '2026-12-03').map((r) => r.id), ['a']);
  assert.equal(g.cleared(got).status, 'past');
  assert.equal(g.priceText(D('x', 1.99, 'Sale', null, { unit: '/lb' })), '$1.99/lb');
});

test('ingredient lines become a list item and its quantity', () => {
  assert.deepEqual(parseIngredient('2 cups flour'), { text: '2 cups flour', qty: '2 cups', name: 'Flour' });
  assert.equal(parseIngredient('1 1/2 tsp baking soda').qty, '1 1/2 tsp');
  assert.equal(parseIngredient('3 large eggs, beaten').name, 'Eggs');
  assert.deepEqual(parseIngredient('Salt and pepper to taste'), { text: 'Salt and pepper to taste', qty: '', name: 'Salt and pepper' });
  assert.equal(parseIngredient('1 (14 oz) can diced tomatoes').name, 'Diced tomatoes');
  assert.equal(parseIngredient('½ cup sugar').qty, '½ cup');
});

test('Add to my list skips what she unchecked and what is already on the list', () => {
  const { recipe } = cleanRecipe({ title: 'Banana bread', ingredients: '3 ripe bananas\n2 cups flour\n1 cup sugar\n2 eggs\n1 cup flour, sifted' });
  const add = ingredientsToAdd(recipe, [0, 1, 2, 4], ['Sugar']);
  assert.deepEqual(add, [{ name: 'Bananas', qty: '3' }, { name: 'Flour', qty: '2 cups' }]);
});

test('recipes: typed ones are checked, photo-only ones need just a title, search finds tags and ingredients', () => {
  assert.match(cleanRecipe({ title: '' }).error, /title/);
  assert.match(cleanRecipe({ title: 'Cake' }).error, /ingredients/);
  assert.ok(cleanRecipe({ title: "Grandma's pound cake", photoOnly: true, tags: 'Cake, dessert, cake' }).recipe);
  assert.deepEqual(cleanRecipe({ title: 'x', steps: '1. Mix', tags: 'Cake, dessert, cake' }).recipe.tags, ['cake', 'dessert']);
  const recs = [['Lemon bars', 'dessert', 'lemons'], ['Chicken and rice', 'supper', 'chicken thighs'], ['Banana bread', 'bread', 'bananas']]
    .map(([title, tags, ing], i) => ({ id: String(i), data: cleanRecipe({ title, tags, ingredients: ing }).recipe }));
  assert.deepEqual(searchRecipes(recs, 'dessert').map((r) => r.data.title), ['Lemon bars']);
  assert.deepEqual(searchRecipes(recs, 'chicken').map((r) => r.data.title), ['Chicken and rice']);
  assert.deepEqual(searchRecipes(recs, 'banana').map((r) => r.data.title), ['Banana bread']);
  assert.equal(searchRecipes(recs, '').length, 3);
});

test('words read from a recipe card split into title, ingredients and steps', () => {
  const r = splitRecipeText("Grandma's Pound Cake\nIngredients\n2 cups flour\n1 cup butter\n5 eggs\nDirections\n1. Cream butter and sugar until\nlight and fluffy.\n2. Add eggs one at a time.");
  assert.equal(r.title, "Grandma's Pound Cake");
  assert.deepEqual(r.ingredients, ['2 cups flour', '1 cup butter', '5 eggs']);
  assert.deepEqual(r.steps, ['Cream butter and sugar until light and fluffy.', 'Add eggs one at a time.']);
  const plain = splitRecipeText('Banana Bread\n3 bananas\n1 cup sugar\nMix it all and bake\nat 350 for 1 hour.');
  assert.deepEqual(plain.ingredients, ['3 bananas', '1 cup sugar']);
  assert.deepEqual(plain.steps, ['Mix it all and bake at 350 for 1 hour.']);
  assert.equal(isoDuration('PT1H30M'), '1 hr 30 min');
});
