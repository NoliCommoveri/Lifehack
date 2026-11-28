import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';
import { fakeD1 } from './fake-d1.js';
import { applyPending } from '../worker/src/migrate.js';
import { healthCheck } from '../worker/src/ops.js';
import { checkAnswer, runDealSearch, getDeals, groceryHealth, readRecipePage, safeFetch, privateAddress, weekStartOf, importRecipe, costCents } from '../worker/src/grocery.js';

const ORIGIN = 'https://lifehack.immotus.app';
// Wed Dec 2, 2026, 10:00 am in Ooltewah (15:00 UTC).
const WED = Date.UTC(2026, 11, 2, 15, 0);
async function setup(extra = {}) {
  const env = { DB: fakeD1(), SETUP_SECRET: 's3cret', ALLOWED_ORIGIN: ORIGIN, ...extra };
  await applyPending(env.DB);
  const call = async (method, path, { token, body } = {}) => {
    const h = { Origin: ORIGIN, 'Content-Type': 'application/json', 'X-Setup-Secret': 's3cret' };
    if (token) h.Authorization = `Bearer ${token}`;
    const res = await worker.fetch(new Request('https://api.example' + path, { method, headers: h, body }), env);
    const ct = res.headers.get('Content-Type') || '';
    return { status: res.status, type: ct, data: ct.includes('json') ? await res.json() : new Uint8Array(await res.arrayBuffer()) };
  };
  const hh = await call('POST', '/api/households', { body: JSON.stringify({ deviceName: 'Phone', publicKey: 'pk', recoveryWrap: 'rw', recoveryAuth: 'ra-' + Math.random().toString(36).slice(2) }) });
  return { env, call, token: hh.data.token };
}

// A fake Anthropic server: answers each search with the deals given, and records the requests.
function fakeAi(answer, { status = 200, error } = {}) {
  const seen = [];
  const fn = async (url, init) => {
    const body = JSON.parse(init.body);
    seen.push({ url: String(url), body });
    if (status !== 200) return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: error } }), { status, headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({
      id: 'msg_1', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null,
      content: [{ type: 'text', text: JSON.stringify(answer) }],
      usage: { input_tokens: 60000, output_tokens: 2000, server_tool_use: { web_search_requests: 7 } },
    }), { headers: { 'content-type': 'application/json' } });
  };
  return { fn, seen };
}
const ANSWER = { validFrom: '2026-12-02', validTo: '2026-12-08', items: [
  { name: 'Boneless chicken thighs', price: 1.99, unit: '/lb', tag: 'Sale', saves: 1, wording: 'Boneless chicken thighs $1.99 lb', source: 'https://www.foodcity.com/ad' },
  { name: 'Mistake', price: 999, unit: '', tag: 'Sale', saves: 0, wording: '', source: '' },
] };

test('the weekly week starts on Wednesday', () => {
  assert.equal(weekStartOf('2026-12-02'), '2026-12-02');
  assert.equal(weekStartOf('2026-12-08'), '2026-12-02');
  assert.equal(weekStartOf('2026-12-01'), '2026-11-25');
});

test('the AI answer is checked: bad prices and far-off dates are dropped', () => {
  const out = checkAnswer({ validFrom: '2025-01-01', validTo: '2025-01-07', items: [
    { name: 'Eggs', price: 2.99, tag: 'Sale', unit: 'each' }, { name: 'Free', price: 0 }, { name: '', price: 3 }, { name: 'Huge', price: 250 },
    { name: 'Cereal', price: 4.99, tag: 'Two for one?' }, { name: 'Eggs', price: 2.99 },
  ] }, { today: '2026-12-02', week: '2026-12-02' });
  assert.deepEqual(out.items.map((i) => i.name), ['Eggs', 'Cereal']);
  assert.equal(out.items[1].tag, 'Sale');
  assert.equal(out.items[0].unit, '/each');
  assert.deepEqual([out.validFrom, out.validTo], ['2026-12-02', '2026-12-08']);
});

test('without the secret, deals say off and nothing is searched; the list still works', async () => {
  const { call, token, env } = await setup();
  const r = await call('GET', '/api/grocery/deals?stores=walmart,publix&zip=37363&tz=America/New_York', { token });
  assert.equal(r.status, 200);
  assert.equal(r.data.stores.walmart.status, 'off');
  assert.deepEqual(await runDealSearch(env), { skipped: 'no_key' });
  const h = await healthCheck(env);
  assert.equal(h.grocery.keySet, false);
  assert.equal((await call('GET', '/api/grocery/deals?stores=walmart')).status, 401);
  assert.equal((await call('GET', '/api/grocery/deals?stores=kroger', { token })).status, 400);
});

test('the weekly search: only wanted stores, one at a time, saved and served; usage counted', async () => {
  const ai = fakeAi(ANSWER);
  const { call, token, env } = await setup({ ANTHROPIC_API_KEY: 'test-key' });
  let r = await call('GET', '/api/grocery/deals?stores=foodcity,aldi&zip=37363&tz=America/New_York&matched=aldi:3', { token });
  assert.equal(r.data.stores.foodcity.status, 'pending');
  // Before 5 am on Wednesday the new ads may not be up.
  assert.deepEqual(await runDealSearch(env, { now: Date.UTC(2026, 11, 2, 8), fetchFn: ai.fn }), { searched: null });
  const first = await runDealSearch(env, { now: WED, fetchFn: ai.fn });
  assert.equal(first.searched, 'aldi:37363'); // most matched first
  const second = await runDealSearch(env, { now: WED + 60000, fetchFn: ai.fn });
  assert.equal(second.searched, 'foodcity:37363');
  assert.deepEqual(await runDealSearch(env, { now: WED + 120000, fetchFn: ai.fn }), { searched: null }); // once a week
  assert.equal(ai.seen.length, 2);
  const b = ai.seen[1].body;
  assert.equal(b.model, 'claude-haiku-5-5');
  assert.equal(b.tools[0].type, 'web_search_20250305');
  assert.equal(b.tools[0].max_uses, 10);
  assert.ok(b.tools[0].allowed_domains.includes('foodcity.com'));
  assert.equal(b.tools[0].user_location.city, 'Ooltewah');
  assert.equal(b.output_config.format.type, 'json_schema');
  assert.match(b.messages[0].content, /Food City near Ooltewah, TN 37363/);
  assert.doesNotMatch(JSON.stringify(b), /householdId|Milk|test-key/);
  const served = await getDeals(env, new URL('https://x/?stores=foodcity&zip=37363&tz=America/New_York'), WED + 180000);
  assert.equal(served.stores.foodcity.status, 'ok');
  assert.deepEqual(served.stores.foodcity.items.map((i) => i.name), ['Boneless chicken thighs']);
  const h = { grocery: await groceryHealth(env, WED) };
  assert.equal(h.grocery.searches, 14);
  assert.ok(Math.abs(h.grocery.costCents - 2 * costCents('claude-haiku-5-5', { searches: 7, tokensIn: 60000, tokensOut: 2000 })) < 1e-9);
  assert.equal(h.grocery.stores.length, 2);
});

test('Sonnet uses the newer web search tool when DEALS_MODEL says so', async () => {
  const ai = fakeAi(ANSWER);
  const { call, token, env } = await setup({ ANTHROPIC_API_KEY: 'k', DEALS_MODEL: 'claude-sonnet-5-5' });
  await call('GET', '/api/grocery/deals?stores=publix&zip=37363', { token });
  await runDealSearch(env, { now: WED, fetchFn: ai.fn });
  assert.equal(ai.seen[0].body.model, 'claude-sonnet-5-5');
  assert.equal(ai.seen[0].body.tools[0].type, 'web_search_20260209');
});

test('a failed search retries once an hour later, then says no deals; out of credit shows on /ops', async (t) => {
  t.mock.method(console, 'error', () => {});
  const ai = fakeAi(null, { status: 400, error: 'Your credit balance is too low to access the Anthropic API.' });
  const { call, token, env } = await setup({ ANTHROPIC_API_KEY: 'k' });
  await call('GET', '/api/grocery/deals?stores=aldi&zip=37363', { token });
  assert.equal((await runDealSearch(env, { now: WED, fetchFn: ai.fn })).status, 'failed');
  assert.equal((await groceryHealth(env, WED)).creditOut, true);
  // Out of credit: no retry for 12 hours.
  assert.deepEqual(await runDealSearch(env, { now: WED + 2 * 3600e3, fetchFn: ai.fn }), { skipped: 'credit' });
  const good = fakeAi({ validFrom: '2026-12-02', validTo: '2026-12-08', items: [] });
  assert.equal((await runDealSearch(env, { now: WED + 13 * 3600e3, fetchFn: good.fn })).status, 'empty');
  const r = await getDeals(env, new URL('https://x/?stores=aldi&zip=37363'), WED + 14 * 3600e3);
  assert.equal(r.stores.aldi.status, 'empty');
});

test('the monthly AI limit pauses searches until the 1st', async () => {
  const ai = fakeAi(ANSWER);
  const { call, token, env } = await setup({ ANTHROPIC_API_KEY: 'k', AI_MONTHLY_LIMIT_CENTS: '5' });
  await call('GET', '/api/grocery/deals?stores=aldi,publix&zip=37363', { token });
  await runDealSearch(env, { now: WED, fetchFn: ai.fn });
  assert.deepEqual(await runDealSearch(env, { now: WED + 60000, fetchFn: ai.fn }), { skipped: 'limit' });
  const r = await getDeals(env, new URL('https://x/?stores=publix&zip=37363'), WED + 120000);
  assert.equal(r.stores.publix.status, 'paused');
  assert.equal(r.stores.publix.until, '2027-01-01');
});

const PAGE = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"Lemon Bars &amp; More","recipeIngredient":["1 cup butter","2 cups flour","4 lemons"],
"recipeInstructions":[{"@type":"HowToSection","name":"Crust","itemListElement":[{"@type":"HowToStep","text":"Mix butter and flour."}]},{"@type":"HowToStep","text":"Add the lemon &#8220;filling&#8221;."}],
"recipeYield":["24","24 bars"],"totalTime":"PT1H5M","image":{"url":"/img/lemon.jpg"}}]}</script></head><body></body></html>`;

test('the recipe page reader reads what recipe sites publish for search engines', () => {
  const r = readRecipePage(PAGE, 'https://recipes.example.com/lemon-bars');
  assert.equal(r.title, 'Lemon Bars & More');
  assert.deepEqual(r.ingredients, ['1 cup butter', '2 cups flour', '4 lemons']);
  assert.deepEqual(r.steps, ['Mix butter and flour.', 'Add the lemon “filling”.']);
  assert.equal(r.servings, '24'); assert.equal(r.time, '1 hr 5 min');
  assert.equal(r.imageUrl, 'https://recipes.example.com/img/lemon.jpg');
  assert.equal(readRecipePage('<html><script type="application/ld+json">{"@type":"Article","name":"x"}</script></html>', 'https://a.example'), null);
  assert.equal(readRecipePage('<p>no data</p>', 'https://a.example'), null);
});

test('Fix 21: recipe links reach only public addresses, with limits on redirects, size and time', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) assert.equal(privateAddress(ip), true, ip);
  for (const ip of ['93.184.216.34', '2606:4700::1111']) assert.equal(privateAddress(ip), false, ip);
  const publicDns = async () => ['93.184.216.34'];
  const ok = (body, headers = {}) => async () => new Response(body, { headers: { 'content-type': 'text/html', ...headers } });
  const bad = async (u) => assert.rejects(safeFetch(u, { fetchFn: ok('x'), resolveFn: publicDns }), /bad_url/);
  await bad('ftp://example.com/x'); await bad('http://localhost/x'); await bad('http://127.0.0.1/'); await bad('https://example.com:8443/');
  await bad('http://intranet/'); await bad('https://user:pw@example.com/'); await bad('http://[::1]/');
  await assert.rejects(safeFetch('https://sneaky.example.com/', { fetchFn: ok('x'), resolveFn: async () => ['10.0.0.5'] }), /bad_url/);
  // A redirect to a private address is refused too, and more than 3 redirects stop.
  const redirect = (to) => async () => new Response(null, { status: 302, headers: { location: to } });
  await assert.rejects(safeFetch('https://a.example.com/', { fetchFn: redirect('http://169.254.169.254/'), resolveFn: publicDns }), /bad_url/);
  await assert.rejects(safeFetch('https://a.example.com/', { fetchFn: redirect('/again'), resolveFn: publicDns }), /too_many_redirects/);
  await assert.rejects(safeFetch('https://a.example.com/', { fetchFn: ok(new Uint8Array(2 * 1024 * 1024 + 1)), resolveFn: publicDns }), /too_large/);
  const slow = async (u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
  await assert.rejects(safeFetch('https://a.example.com/', { fetchFn: slow, resolveFn: publicDns, timeoutMs: 20 }), /too_slow/);
  const got = await safeFetch('https://a.example.com/', { fetchFn: ok('hello'), resolveFn: publicDns });
  assert.equal(new TextDecoder().decode(got.bytes), 'hello');
});

test('POST /api/recipe/import returns the recipe and keeps nothing; a page without one says so', async () => {
  const pages = { 'https://recipes.example.com/lemon-bars': PAGE, 'https://recipes.example.com/blog': '<p>Just a story</p>' };
  const importFetch = async (u) => (pages[u] ? new Response(pages[u], { headers: { 'content-type': 'text/html; charset=utf-8' } })
    : u.endsWith('.jpg') ? new Response(new Uint8Array([255, 216, 255]), { headers: { 'content-type': 'image/jpeg' } }) : new Response('nope', { status: 404 }));
  const { call, token, env } = await setup({ importFetch, importResolve: async () => ['93.184.216.34'] });
  let r = await call('POST', '/api/recipe/import', { token, body: JSON.stringify({ url: 'https://recipes.example.com/lemon-bars' }) });
  assert.equal(r.status, 200); assert.equal(r.data.recipe.title, 'Lemon Bars & More');
  r = await call('POST', '/api/recipe/import', { token, body: JSON.stringify({ url: 'https://recipes.example.com/blog' }) });
  assert.equal(r.status, 422); assert.equal(r.data.error, 'no_recipe');
  r = await call('POST', '/api/recipe/import', { token, body: JSON.stringify({ url: 'http://192.168.0.1/' }) });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/recipe/import', { token, body: JSON.stringify({ imageUrl: 'https://recipes.example.com/img/lemon.jpg' }) });
  assert.equal(r.status, 200); assert.equal(r.type, 'image/jpeg'); assert.deepEqual([...r.data], [255, 216, 255]);
  assert.equal((await call('POST', '/api/recipe/import', { body: '{}' })).status, 401);
  const h = await healthCheck(env);
  assert.equal(h.grocery.recipeImports, 1); assert.equal(h.grocery.recipeFailures, 2);
  assert.equal(typeof importRecipe, 'function');
});
