// Groceries (Phase 7): this week's deals at her stores, and recipes read from a link.
//
// Deals are shared data, never household data. Once a week the Worker asks Claude, with web
// search, for each wanted store's weekly ad near a zip code, checks the answer, and saves the
// deals (deals_cache). Phones fetch them and match their own lists on the phone, so a list
// never reaches this code. Stores are wanted (deals_wanted) when any phone asks for them;
// nothing here says which household asked.
//
// Recipe links (Fix 21): the Worker opens the page the phone sends, reads the recipe the way
// recipe sites publish it for search engines (schema.org JSON-LD), and returns it. Nothing is
// kept. Only public web addresses: http or https on the usual ports, no private or local
// addresses, at most 3 redirects, at most 2 MB and 10 seconds.
import Anthropic from '@anthropic-ai/sdk';
import { pushHelpers } from './alerts.js';

import { MIN, HOUR, DAY } from './lib/util.js';
export const CHAIN_IDS = ['walmart', 'publix', 'foodcity', 'aldi', 'dollargeneral'];
const CHAIN_NAMES = { walmart: 'Walmart', publix: 'Publix', foodcity: 'Food City', aldi: 'Aldi', dollargeneral: 'Dollar General' };
// Where each store's ad is: its own site first, then weekly-ad sites that republish it.
const AD_SITES = ['weeklyads2.com', 'ladysavings.com', 'flipp.com'];
const STORE_SITES = { walmart: ['walmart.com'], publix: ['publix.com', 'iheartpublix.com'], foodcity: ['foodcity.com'], aldi: ['aldi.us'], dollargeneral: ['dollargeneral.com'] };
const STORE_HINT = {
  walmart: 'Walmart has no weekly ad: look for its current Rollbacks and clearance on groceries near this zip code. Tag those Rollback.',
  publix: "Use Publix's weekly ad for this area, including its buy-one-get-one (BOGO) deals.",
  foodcity: "Use Food City's weekly ad for this area.",
  aldi: "Use Aldi's weekly ad for this area. Include Aldi Finds only if they are groceries.",
  dollargeneral: "Use Dollar General's weekly ad. Groceries and household staples only.",
};
const PLACES = { '37363': { city: 'Ooltewah', region: 'Tennessee', words: 'Ooltewah, TN' } };
export const DEFAULT_MODEL = 'claude-haiku-5-5';
// Per million tokens read / written (Anthropic's prices, Nov 2026), and web search at $10 per 1,000.
const PRICES = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10] };
const SEARCH_CENTS = 1;
export const DEFAULT_LIMIT_CENTS = 500;
const WANTED_FOR = 30 * DAY;      // a store nobody asked about in 30 days stops being searched
const RETRY_AFTER = HOUR;         // one retry for a failed search, an hour later
const MAX_ATTEMPTS = 2;
const CREDIT_PAUSE = 12 * HOUR;   // out of credit: don't try again for 12 hours
export const STALE_TITLE = 'Lifehack: grocery deals';
export const STALE_TEXT = "Weekly grocery deals haven't updated. Open /ops to see why.";

// ---------- dates in a time zone ----------
const validZone = (tz) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } };
function localParts(ms, tz) {
  const t = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  const [, date, hour] = /^(\d{4}-\d{2}-\d{2}),? (\d{2})/.exec(t);
  return { date, hour: Number(hour) };
}
const isoAdd = (iso, n) => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + n)).toISOString().slice(0, 10);
const isoDays = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / DAY);
// Most weekly ads start on Wednesday, so a deals week runs Wednesday to Tuesday.
export function weekStartOf(iso) {
  const dow = new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay();
  return isoAdd(iso, -((dow - 3 + 7) % 7));
}
export const weekStartIn = (tz, ms = Date.now()) => weekStartOf(localParts(ms, tz).date);
const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
function nextMonthStart(ms) { const d = new Date(ms); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10); }
export const limitCents = (env) => { const n = Number(env.AI_MONTHLY_LIMIT_CENTS); return Number.isFinite(n) && n >= 0 ? n : DEFAULT_LIMIT_CENTS; };
export const dealsModel = (env) => (/^claude-[a-z0-9-]+$/.test(env.DEALS_MODEL || '') ? env.DEALS_MODEL : DEFAULT_MODEL);

async function usageRow(db, month) {
  return (await db.prepare('SELECT * FROM grocery_usage WHERE month = ?1').bind(month).first()) || { month, ai_searches: 0, ai_tokens_in: 0, ai_tokens_out: 0, ai_cost_cents: 0, recipe_imports: 0, recipe_failures: 0, ai_error: null, ai_error_at: null };
}
async function addUsage(db, month, f) {
  await db.prepare(`INSERT INTO grocery_usage (month, ai_searches, ai_tokens_in, ai_tokens_out, ai_cost_cents, recipe_imports, recipe_failures) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    ON CONFLICT (month) DO UPDATE SET ai_searches = ai_searches + ?2, ai_tokens_in = ai_tokens_in + ?3, ai_tokens_out = ai_tokens_out + ?4,
      ai_cost_cents = ai_cost_cents + ?5, recipe_imports = recipe_imports + ?6, recipe_failures = recipe_failures + ?7`)
    .bind(month, f.searches || 0, f.tokensIn || 0, f.tokensOut || 0, f.cents || 0, f.imports || 0, f.failures || 0).run();
}
async function noteAiError(db, month, kind, now) {
  await addUsage(db, month, {});
  await db.prepare('UPDATE grocery_usage SET ai_error = ?2, ai_error_at = ?3 WHERE month = ?1').bind(month, kind, now).run();
}
export function costCents(model, { searches = 0, tokensIn = 0, tokensOut = 0 }) {
  const [pin, pout] = PRICES[model] || PRICES['claude-sonnet-5-5'];
  return searches * SEARCH_CENTS + ((tokensIn * pin + tokensOut * pout) / 1e6) * 100;
}

// ---------- GET /api/grocery/deals ----------
// ?stores=walmart,publix&zip=37363&tz=America/New_York&matched=walmart:2,publix:1
// This week's saved deals per store. A store with nothing yet this week says 'pending' (the
// phone checks back), 'off' until the ANTHROPIC_API_KEY secret is set, or 'paused' once the
// monthly AI limit is reached.
export async function getDeals(env, url, now = Date.now()) {
  const stores = [...new Set(String(url.searchParams.get('stores') || '').split(',').filter((s) => CHAIN_IDS.includes(s)))];
  const zip = url.searchParams.get('zip') || '37363';
  if (!/^\d{5}$/.test(zip) || !stores.length) return { error: 'missing_fields' };
  const tzIn = url.searchParams.get('tz') || 'America/New_York';
  const tz = validZone(tzIn) ? tzIn : 'America/New_York';
  const matched = Object.fromEntries(String(url.searchParams.get('matched') || '').split(',').map((p) => p.split(':')).filter(([c, n]) => CHAIN_IDS.includes(c) && /^\d{1,3}$/.test(n || '')).map(([c, n]) => [c, Number(n)]));
  const week = weekStartIn(tz, now);
  const usage = await usageRow(env.DB, monthOf(now));
  const paused = usage.ai_cost_cents >= limitCents(env);
  const out = {};
  for (const chain of stores) {
    const key = `${chain}:${zip}`;
    await env.DB.prepare(`INSERT INTO deals_wanted (store_key, last_asked_at, time_zone, matched) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT (store_key) DO UPDATE SET last_asked_at = excluded.last_asked_at, time_zone = excluded.time_zone, matched = CASE WHEN ?5 = 1 THEN excluded.matched ELSE deals_wanted.matched END`)
      .bind(key, now, tz, matched[chain] ?? 0, chain in matched ? 1 : 0).run();
    const row = await env.DB.prepare('SELECT * FROM deals_cache WHERE store_key = ?1 AND week_start = ?2').bind(key, week).first();
    if (row && (row.status === 'ok' || row.status === 'empty' || row.attempts >= MAX_ATTEMPTS)) {
      out[chain] = { status: row.status === 'ok' ? 'ok' : 'empty', validFrom: row.valid_from, validTo: row.valid_to, fetchedAt: row.fetched_at, items: row.status === 'ok' ? JSON.parse(row.items_json) : [] };
    } else if (!env.ANTHROPIC_API_KEY) out[chain] = { status: 'off', items: [] };
    else if (paused) out[chain] = { status: 'paused', until: nextMonthStart(now), items: [] };
    else out[chain] = { status: 'pending', items: [] };
  }
  return { weekStart: week, checkedAt: now, stores: out };
}

// ---------- the weekly AI search ----------
// Checks the answer before it's saved: prices between $0.01 and $200, ad dates within two weeks
// of today. Anything that fails is dropped.
export function checkAnswer(ans, { today, week }) {
  const date = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || '') && Math.abs(isoDays(today, s)) <= 14 ? s : null);
  let validFrom = date(ans?.validFrom), validTo = date(ans?.validTo);
  if (!validFrom || !validTo || validTo < validFrom) { validFrom = week; validTo = isoAdd(week, 6); }
  const seen = new Set(), items = [];
  for (const it of Array.isArray(ans?.items) ? ans.items : []) {
    const name = String(it?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const price = Math.round(Number(it?.price) * 100) / 100;
    if (!name || !Number.isFinite(price) || price < 0.01 || price > 200) continue;
    const k = name.toLowerCase() + '|' + price;
    if (seen.has(k)) continue;
    seen.add(k);
    const saves = Math.round(Number(it?.saves) * 100) / 100;
    const unit = String(it?.unit || '').trim().replace(/^per\s+/i, '/').slice(0, 12);
    items.push({
      name, price, unit: /^\/?[a-z. ]{1,10}$/i.test(unit) ? (unit.startsWith('/') ? unit : '/' + unit) : '',
      tag: ['Sale', 'BOGO', 'Rollback'].includes(it?.tag) ? it.tag : 'Sale',
      saves: Number.isFinite(saves) && saves > 0 && saves <= 200 ? saves : null,
      wording: String(it?.wording || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      source: /^https:\/\/[^\s]{3,300}$/.test(it?.source || '') ? it.source : '',
    });
    if (items.length >= 150) break;
  }
  return { validFrom, validTo, items };
}

const DEAL_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['validFrom', 'validTo', 'items'],
  properties: {
    validFrom: { type: 'string', description: 'First day the ad is valid, YYYY-MM-DD' },
    validTo: { type: 'string', description: 'Last day the ad is valid, YYYY-MM-DD' },
    items: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'price', 'unit', 'tag', 'saves', 'wording', 'source'], properties: {
      name: { type: 'string', description: 'The item as printed, like "Boneless chicken thighs"' },
      price: { type: 'number', description: 'Sale price in dollars for one (for BOGO, the price of one)' },
      unit: { type: 'string', description: 'Like "/lb" when priced by weight, otherwise empty' },
      tag: { type: 'string', enum: ['Sale', 'BOGO', 'Rollback'] },
      saves: { type: 'number', description: 'Dollars saved, if the ad prints it; otherwise 0' },
      wording: { type: 'string', description: "The ad's own words for this deal" },
      source: { type: 'string', description: 'The page it came from' },
    } } },
  },
};

// One store's search. Returns { answer, usage } or throws. `fetchFn` lets tests use a fake server.
export async function searchStore(env, { chain, zip, tz, today, fetchFn }) {
  const model = dealsModel(env);
  fetchFn ||= env.aiFetch; // a fake AI server in tests and on Claude's local test server
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 3 * MIN, ...(fetchFn ? { fetch: fetchFn } : {}), ...(env.AI_BASE_URL ? { baseURL: env.AI_BASE_URL } : {}) });
  const place = PLACES[zip];
  const where = place ? `${place.words} ${zip}` : `ZIP code ${zip}`;
  const tool = {
    // Haiku takes the basic web search tool; Sonnet the newer one (Claude checked Nov 28).
    type: /haiku/.test(model) ? 'web_search_20250305' : 'web_search_20260209', name: 'web_search', max_uses: 10,
    allowed_domains: [...STORE_SITES[chain], ...AD_SITES],
    user_location: { type: 'approximate', country: 'US', timezone: tz, ...(place ? { city: place.city, region: place.region } : {}) },
  };
  const messages = [{ role: 'user', content: `Find this week's grocery deals at ${CHAIN_NAMES[chain]} near ${where}. Today is ${today}. ${STORE_HINT[chain]}
List each grocery deal as printed: the item's name, the sale price in dollars, the unit when it's priced by weight (like "/lb"), the tag (BOGO for buy-one-get-one, Rollback for Walmart Rollbacks, otherwise Sale), how much it saves if the ad prints it (otherwise 0), the ad's own wording, and the page it came from. Groceries and household staples only, at most 120 items. Give the first and last day the ad is valid.
Report only deals you saw on a page for this week. Never guess a price. If you can't find this week's ad, return an empty items list.` }];
  const usage = { searches: 0, tokensIn: 0, tokensOut: 0 };
  let res;
  for (let turn = 0; turn < 4; turn++) {
    res = await client.messages.create({
      model, max_tokens: 16000, tools: [tool], messages,
      output_config: { format: { type: 'json_schema', schema: DEAL_SCHEMA } },
    });
    usage.tokensIn += res.usage?.input_tokens || 0;
    usage.tokensOut += res.usage?.output_tokens || 0;
    usage.searches += res.usage?.server_tool_use?.web_search_requests || 0;
    if (res.stop_reason !== 'pause_turn') break;
    messages.push({ role: 'assistant', content: res.content }); // a long search turn continues
  }
  if (res.stop_reason === 'refusal') { const e = new Error('refused'); e.usage = usage; throw e; }
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  let answer;
  try { answer = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { const e = new Error('unreadable_answer'); e.usage = usage; throw e; }
  return { answer, usage, model };
}

// Every 5 minutes (the cron): searches at most one store that still needs this week's deals,
// most useful store first. Nothing runs without the secret, or past the monthly limit.
export async function runDealSearch(env, { now = Date.now(), fetchFn, pushFetch } = {}) {
  if (!env.ANTHROPIC_API_KEY) return { skipped: 'no_key' };
  const month = monthOf(now), usage = await usageRow(env.DB, month);
  if (usage.ai_cost_cents >= limitCents(env)) return { skipped: 'limit' };
  if (usage.ai_error === 'credit' && now - usage.ai_error_at < CREDIT_PAUSE) return { skipped: 'credit' };
  const { results } = await env.DB.prepare('SELECT store_key, time_zone, matched FROM deals_wanted WHERE last_asked_at > ?1 ORDER BY matched DESC, last_asked_at DESC, store_key')
    .bind(now - WANTED_FOR).all();
  for (const w of results) {
    const tz = validZone(w.time_zone) ? w.time_zone : 'America/New_York';
    const { date: today, hour } = localParts(now, tz);
    const week = weekStartOf(today);
    if (today === week && hour < 5) continue; // early Wednesday, once the new ads are up
    const row = await env.DB.prepare('SELECT status, attempts, fetched_at FROM deals_cache WHERE store_key = ?1 AND week_start = ?2').bind(w.store_key, week).first();
    if (row && (row.status !== 'failed' || row.attempts >= MAX_ATTEMPTS || now - row.fetched_at < RETRY_AFTER)) continue;
    const [chain, zip] = w.store_key.split(':');
    if (!CHAIN_IDS.includes(chain) || !/^\d{5}$/.test(zip)) continue;
    let status = 'failed', checked = { validFrom: null, validTo: null, items: [] }, spent = { searches: 0, tokensIn: 0, tokensOut: 0 }, model = dealsModel(env);
    try {
      const r = await searchStore(env, { chain, zip, tz, today, fetchFn });
      spent = r.usage; model = r.model;
      checked = checkAnswer(r.answer, { today, week });
      status = checked.items.length ? 'ok' : 'empty';
    } catch (e) {
      if (e.usage) spent = e.usage;
      const credit = e instanceof Anthropic.APIError && /credit balance/i.test(e.message || '');
      await noteAiError(env.DB, month, credit ? 'credit' : 'other', now);
      console.error(`deals ${chain}: ${credit ? 'out of credit' : e.message}`);
    }
    await addUsage(env.DB, month, { ...spent, cents: costCents(model, spent) });
    await env.DB.prepare(`INSERT INTO deals_cache (store_key, week_start, valid_from, valid_to, fetched_at, status, attempts, items_json) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7)
      ON CONFLICT (store_key, week_start) DO UPDATE SET valid_from = excluded.valid_from, valid_to = excluded.valid_to, fetched_at = excluded.fetched_at,
        status = excluded.status, attempts = deals_cache.attempts + 1, items_json = excluded.items_json`)
      .bind(w.store_key, week, checked.validFrom, checked.validTo, now, status, JSON.stringify(checked.items)).run();
    if (status !== 'ok') await alertIfStale(env, { now, week, fetchFn: pushFetch });
    return { searched: w.store_key, status, deals: checked.items.length };
  }
  return { searched: null };
}

// After 2 weeks in a row with no deals for every store, helper phones get one alert (Fix 19),
// with no store or item names.
async function alertIfStale(env, { now, week, fetchFn = fetch }) {
  const { results: wanted } = await env.DB.prepare('SELECT store_key FROM deals_wanted WHERE last_asked_at > ?1').bind(now - WANTED_FOR).all();
  if (!wanted.length) return 0;
  for (const w of wanted) {
    const { results } = await env.DB.prepare('SELECT status, attempts FROM deals_cache WHERE store_key = ?1 AND week_start IN (?2, ?3)').bind(w.store_key, week, isoAdd(week, -7)).all();
    if (results.length < 2 || results.some((r) => r.status === 'ok' || (r.status === 'failed' && r.attempts < MAX_ATTEMPTS))) return 0;
  }
  const { results: homes } = await env.DB.prepare(`SELECT DISTINCT s.household_id FROM push_subscriptions s JOIN devices d ON d.id = s.device_id
    WHERE d.kind = 'helper' AND d.removed_at IS NULL`).all();
  const since = Date.UTC(+week.slice(0, 4), +week.slice(5, 7) - 1, +week.slice(8, 10)) - DAY;
  let sent = 0;
  for (const h of homes) {
    // helper_alerts is keyed by device, but this alert is about the household's stores, not a
    // phone: it keeps one row per household under the made-up device id 'deals:<household>'
    // (kind 'deals'), so each household is alerted once per stale stretch. No migration needed.
    const id = 'deals:' + h.household_id;
    const last = await env.DB.prepare("SELECT sent_at FROM helper_alerts WHERE device_id = ?1 AND kind = 'deals'").bind(id).first();
    if (last && last.sent_at > since) continue;
    await pushHelpers(env, h.household_id, { title: STALE_TITLE, body: STALE_TEXT, tag: 'alert-deals' }, { fetchFn });
    await env.DB.prepare(`INSERT INTO helper_alerts (device_id, kind, household_id, sent_at) VALUES (?1, 'deals', ?2, ?3)
      ON CONFLICT (device_id, kind) DO UPDATE SET sent_at = excluded.sent_at`).bind(id, h.household_id, now).run();
    sent++;
  }
  return sent;
}

// ---------- reading a recipe page (no AI) ----------
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…' };
export function plainText(s) {
  return String(s ?? '').replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()] ?? m))
    .replace(/\s+/g, ' ').trim();
}
const isRecipe = (n) => n && typeof n === 'object' && [].concat(n['@type'] || []).some((t) => String(t).toLowerCase() === 'recipe');
function findRecipe(node, depth = 0) {
  if (!node || depth > 6) return null;
  if (Array.isArray(node)) { for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; } return null; }
  if (typeof node !== 'object') return null;
  if (isRecipe(node)) return node;
  return findRecipe(node['@graph'], depth + 1) || findRecipe(node.mainEntity, depth + 1) || findRecipe(node.mainEntityOfPage, depth + 1);
}
function stepsOf(v, out = []) {
  if (!v) return out;
  if (typeof v === 'string') { for (const l of plainText(v.replace(/<\/(p|li|br)\s*>|<br\s*\/?>/gi, '\n')).split(/\n|(?<=\.)\s{2,}/)) if (l.trim()) out.push(l.trim()); return out; }
  if (Array.isArray(v)) { for (const x of v) stepsOf(x, out); return out; }
  if (typeof v === 'object') {
    if (v.itemListElement) return stepsOf(v.itemListElement, out);
    const t = plainText(v.text || v.name || '');
    if (t) out.push(t);
  }
  return out;
}
const firstText = (v) => plainText(Array.isArray(v) ? v.find((x) => typeof x === 'string' || typeof x === 'number') ?? v[0] : v);
const imageOf = (v) => (typeof v === 'string' ? v : Array.isArray(v) ? imageOf(v[0]) : v && typeof v === 'object' ? (v.url || v.contentUrl || '') : '');
function durationText(s) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i.exec(String(s || '').trim());
  if (!m || !(m[1] || m[2] || m[3])) return '';
  const h = Number(m[1] || 0) * 24 + Number(m[2] || 0), min = Number(m[3] || 0);
  return [h ? `${h} hr` : '', min ? `${min} min` : ''].filter(Boolean).join(' ');
}
// The recipe on a page: { title, ingredients, steps, servings, time, imageUrl }, or null.
export function readRecipePage(html, pageUrl) {
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) {
    let data;
    try { data = JSON.parse(m[1].trim().replace(/^<!--|-->$/g, '')); } catch { continue; }
    const r = findRecipe(data);
    if (!r) continue;
    const ingredients = [].concat(r.recipeIngredient || r.ingredients || []).map(plainText).filter(Boolean).slice(0, 80);
    const steps = stepsOf(r.recipeInstructions).slice(0, 60);
    const title = plainText(r.name || r.headline).slice(0, 100);
    if (!title || (!ingredients.length && !steps.length)) continue;
    let imageUrl = '';
    try { const u = new URL(imageOf(r.image), pageUrl); if (u.protocol === 'https:' || u.protocol === 'http:') imageUrl = u.href; } catch { /* no picture */ }
    return { title, ingredients, steps, servings: firstText(r.recipeYield).slice(0, 30), time: durationText(r.totalTime || r.cookTime || r.prepTime), imageUrl };
  }
  return null;
}

// ---------- fetching a public page safely (Fix 21) ----------
export const IMPORT_MAX = 2 * 1024 * 1024;
const blocked = (why) => Object.assign(new Error(why), { blocked: true });
export function privateAddress(ip) {
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 192 && b === 0 && Number(v4[3]) === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const s = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!s.includes(':')) return true; // not an address we understand
  const mapped = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (mapped) return privateAddress(mapped[1]);
  return s === '::' || s === '::1' || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s) || s.startsWith('64:ff9b:') || s.startsWith('2001:db8');
}
// Looks a name up over DNS-over-HTTPS (the Worker can't resolve names itself).
async function resolveHost(host, fetchFn) {
  const out = [];
  for (const type of ['A', 'AAAA']) {
    const res = await fetchFn(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: 'application/dns-json' } });
    if (!res.ok) throw new Error('dns_failed');
    const j = await res.json();
    for (const a of j.Answer || []) if (a.type === 1 || a.type === 28) out.push(String(a.data));
  }
  return out;
}
async function checkUrl(raw, fetchFn, resolveFn, hosts) {
  let u;
  try { u = new URL(raw); } catch { throw blocked('bad_url'); }
  // Only these named sites (and their subdomains), when given: book covers (book.js).
  if (hosts && !hosts.some((h) => u.hostname.toLowerCase() === h || u.hostname.toLowerCase().endsWith('.' + h))) throw blocked('bad_url');
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw blocked('bad_url');
  if (u.username || u.password) throw blocked('bad_url');
  if (u.port && !((u.protocol === 'https:' && u.port === '443') || (u.protocol === 'http:' && u.port === '80'))) throw blocked('bad_url');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(host) || host.startsWith('[')) { if (privateAddress(host)) throw blocked('bad_url'); return u; }
  if (!host.includes('.') || /(^|\.)(localhost|local|internal|lan|home\.arpa|intranet|corp)$/.test(host)) throw blocked('bad_url');
  const addrs = await (resolveFn ? resolveFn(host) : resolveHost(host, fetchFn));
  if (!addrs.length || addrs.some(privateAddress)) throw blocked('bad_url');
  return u;
}
// GET a public address: checked, at most 3 redirects (each checked), 2 MB and 10 seconds.
// hosts: when given, every hop must be one of these sites.
// method, body and headers (Find covers: IGDB is asked by POST, with its keys in headers) are only
// for the first hop; a redirect is always followed with a plain GET.
export async function safeFetch(raw, { fetchFn = fetch, resolveFn, maxBytes = IMPORT_MAX, timeoutMs = 10000, accept = 'text/html', hosts = null, method = 'GET', body, headers = {} } = {}) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    let url = raw;
    for (let hop = 0; hop <= 3; hop++) {
      const u = await checkUrl(url, fetchFn, resolveFn, hosts);
      const first = hop === 0 && method !== 'GET';
      const res = await fetchFn(u.href, { redirect: 'manual', signal: ctl.signal, ...(first ? { method, body } : {}),
        headers: { accept, 'user-agent': 'Mozilla/5.0 (compatible; LifehackRecipeReader/1.0)', ...(hop === 0 ? headers : {}) } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        if (hop === 3) throw new Error('too_many_redirects');
        url = new URL(res.headers.get('location'), u).href; continue;
      }
      if (!res.ok) throw new Error('http_' + res.status);
      if (Number(res.headers.get('content-length') || 0) > maxBytes) throw new Error('too_large');
      const reader = res.body.getReader(), parts = [];
      let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        n += value.byteLength;
        if (n > maxBytes) { await reader.cancel().catch(() => {}); throw new Error('too_large'); }
        parts.push(value);
      }
      const bytes = new Uint8Array(n); let i = 0;
      for (const p of parts) { bytes.set(p, i); i += p.byteLength; }
      return { url: u.href, type: res.headers.get('content-type') || '', bytes };
    }
    throw new Error('too_many_redirects');
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('too_slow');
    throw e;
  } finally { clearTimeout(timer); }
}

// POST /api/recipe/import: { url } → { recipe }, or { imageUrl } → the picture's bytes.
export async function importRecipe(env, b, { fetchFn = env.importFetch || fetch, resolveFn = env.importResolve, now = Date.now() } = {}) {
  const month = monthOf(now);
  if (typeof b.imageUrl === 'string' && b.imageUrl.length <= 2000) {
    try {
      const got = await safeFetch(b.imageUrl, { fetchFn, resolveFn, accept: 'image/*' });
      if (!/^image\/(jpeg|png|webp|gif)/i.test(got.type)) return { status: 422, error: 'no_picture' };
      return { status: 200, bytes: got.bytes, type: got.type.split(';')[0] };
    } catch (e) { return { status: e.blocked ? 400 : 422, error: e.blocked ? 'bad_url' : 'no_picture' }; }
  }
  if (typeof b.url !== 'string' || b.url.length > 2000) return { status: 400, error: 'missing_fields' };
  try {
    const got = await safeFetch(b.url.trim(), { fetchFn, resolveFn });
    const recipe = /html|xml|text\/plain/i.test(got.type) || !got.type ? readRecipePage(new TextDecoder().decode(got.bytes), got.url) : null;
    await addUsage(env.DB, month, recipe ? { imports: 1 } : { failures: 1 });
    return recipe ? { status: 200, recipe } : { status: 422, error: 'no_recipe' };
  } catch (e) {
    await addUsage(env.DB, month, { failures: 1 });
    return { status: e.blocked ? 400 : 422, error: e.blocked ? 'bad_url' : 'no_recipe' };
  }
}

// For /ops: counts and times only, never items, lists or recipes.
export async function groceryHealth(env, now = Date.now()) {
  const month = monthOf(now), u = await usageRow(env.DB, month);
  const { results: stores } = await env.DB.prepare(`SELECT w.store_key, w.last_asked_at,
      (SELECT c.fetched_at FROM deals_cache c WHERE c.store_key = w.store_key ORDER BY c.week_start DESC LIMIT 1) AS fetched_at,
      (SELECT c.status FROM deals_cache c WHERE c.store_key = w.store_key ORDER BY c.week_start DESC LIMIT 1) AS status,
      (SELECT c.items_json FROM deals_cache c WHERE c.store_key = w.store_key ORDER BY c.week_start DESC LIMIT 1) AS items_json
    FROM deals_wanted w WHERE w.last_asked_at > ?1 ORDER BY w.store_key`).bind(now - WANTED_FOR).all();
  return {
    keySet: !!env.ANTHROPIC_API_KEY, model: dealsModel(env), limitCents: limitCents(env), month,
    searches: u.ai_searches, tokensIn: u.ai_tokens_in, tokensOut: u.ai_tokens_out, costCents: u.ai_cost_cents,
    recipeImports: u.recipe_imports, recipeFailures: u.recipe_failures,
    creditOut: u.ai_error === 'credit' && now - u.ai_error_at < 7 * DAY, lastError: u.ai_error, lastErrorAt: u.ai_error_at,
    stores: stores.map((s) => ({ store: CHAIN_NAMES[s.store_key.split(':')[0]] || s.store_key.split(':')[0], fetchedAt: s.fetched_at, status: s.status || 'not yet', deals: s.items_json ? JSON.parse(s.items_json).length : 0 })),
  };
}
