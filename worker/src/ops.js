// /ops: Jen's page for running Lifehack (the KennelOS pattern). Everything done to
// the Worker's data happens here, in a browser, never in a terminal (CLAUDE.md rule 1).
//
// Access is the OPS_TOKEN Worker secret, typed in once and held in a signed,
// same-origin, HttpOnly cookie. Until the secret is set the page refuses everything
// and says how to set it: it never falls open.
//
// It shows counts and times only, never a household's records, device names or keys.
// New migrations apply by themselves on the first request after a deploy (gate.js,
// the KennelPort pattern). One still pending here means that failed: Apply pending
// runs it again and shows the error.
import { applyPending, migrationStatus } from './migrate.js';
import { schemaReady } from './gate.js';
import { groceryHealth } from './grocery.js';
import { bookHealth } from './book.js';
import { productHealth } from './product.js';
import { coverHealth } from './covers.js';
import { bankHealth, newBankKey } from './bank.js';
import { MIN, HOUR, DAY, timingSafeEqual } from './lib/util.js';

const COOKIE = 'ops_session';
const SESSION_SECONDS = 12 * HOUR / 1000;
const SECRETS = ['OPS_TOKEN', 'SETUP_SECRET', 'ANTHROPIC_API_KEY', 'BANK_KEY'];
const TABLES = ['households', 'devices', 'key_wraps', 'pair_invites', 'records', 'rate_limits', 'sync_usage', 'push_subscriptions', 'reminder_queue', 'helper_alerts', 'help_requests', 'files', 'deals_cache', 'deals_wanted', 'grocery_usage', 'book_cache', 'book_usage', 'product_cache', 'product_usage'];
const enc = new TextEncoder();

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yesNo = (v) => (v ? '<span class="ok">yes</span>' : '<span class="bad">no</span>');

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message))), (b) => b.toString(16).padStart(2, '0')).join('');
}
function readCookie(request, name) {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return null;
}
async function mintCookie(secret) {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return `${expires}.${await hmacHex(secret, `ops:${expires}`)}`;
}
async function cookieValid(secret, value) {
  if (!value) return false;
  const [expiresRaw, sig] = value.split('.');
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || expires * 1000 < Date.now()) return false;
  return timingSafeEqual(sig ?? '', await hmacHex(secret, `ops:${expires}`));
}

// ---------- health: what's set up, and counts only ----------
export async function healthCheck(env) {
  const out = {
    d1: { bound: Boolean(env.DB), reachable: false, error: null },
    secrets: Object.fromEntries(SECRETS.map((s) => [s, Boolean(env[s])])),
    schemaVersion: null, counts: {}, sync: null, usage: [], reminders: null, alerts: null, help: null, files: null, grocery: null, books: null, products: null, filesBound: Boolean(env.FILES),
  };
  if (!env.DB) return out;
  try {
    await env.DB.prepare('SELECT 1').first();
    out.d1.reachable = true;
    const applied = (await migrationStatus(env.DB)).filter((m) => m.state === 'applied');
    out.schemaVersion = applied.length ? applied[applied.length - 1].id : null;
    const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
    const present = new Set(results.map((r) => r.name));
    for (const t of TABLES) out.counts[t] = present.has(t) ? (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`).first())?.n ?? 0 : null;
    if (present.has('devices')) {
      const now = Date.now();
      out.sync = await env.DB.prepare(
        `SELECT
           SUM(CASE WHEN approved_at IS NOT NULL THEN 1 ELSE 0 END) AS active,
           SUM(CASE WHEN approved_at IS NULL THEN 1 ELSE 0 END) AS waiting,
           ${present.has('helper_asks') ? '(SELECT COUNT(*) FROM helper_asks WHERE answer IS NULL AND expires_at > ?1)' : '0'} AS helperAsks,
           SUM(CASE WHEN approved_at IS NOT NULL AND key_available_at <= ?1 AND (last_sync_at IS NULL OR last_sync_at < ?2) THEN 1 ELSE 0 END) AS stale,
           MAX(last_sync_at) AS lastSync
         FROM devices WHERE removed_at IS NULL`).bind(now, now - 48 * HOUR).first();
      // Session 2: devices removed with a new key, and any device left without the newest key
      // (should always be 0: the switch refuses to happen without a copy for every phone; a
      // phone restored from the sheet opens the newest key with the sheet, so isn't counted).
      if (present.has('key_wraps')) {
        Object.assign(out.sync, await env.DB.prepare(
          `SELECT (SELECT COUNT(*) FROM key_wraps WHERE wrapped_for = 'prev') AS rekeys,
             (SELECT COUNT(*) FROM households h WHERE NOT EXISTS (SELECT 1 FROM key_wraps k WHERE k.household_id = h.id AND k.wrapped_for = 'sheetlock')) AS sheetUnchecked,
             (SELECT COUNT(*) FROM devices d WHERE d.removed_at IS NULL AND d.approved_at IS NOT NULL AND d.added_by != 'recovery'
                AND (SELECT MAX(key_version) FROM key_wraps k WHERE k.household_id = d.household_id AND k.wrapped_for = 'recovery') > 1
                AND NOT EXISTS (SELECT 1 FROM key_wraps k WHERE k.household_id = d.household_id AND k.wrapped_for = d.id
                  AND k.key_version = (SELECT MAX(key_version) FROM key_wraps r WHERE r.household_id = d.household_id AND r.wrapped_for = 'recovery'))) AS missingKey`).first());
      }
    }
    if (present.has('reminder_queue') && present.has('push_config')) {
      const now = Date.now(), day = now - DAY;
      out.reminders = await env.DB.prepare(
        `SELECT
           (SELECT COUNT(*) FROM push_subscriptions s JOIN devices d ON d.id = s.device_id WHERE d.kind = 'owner') AS phones,
           (SELECT COUNT(*) FROM push_subscriptions WHERE last_error_at > ?1) AS phonesFailing,
           (SELECT COUNT(*) FROM reminder_queue WHERE sent_at IS NULL) AS queued,
           (SELECT COUNT(*) FROM reminder_queue WHERE sent_at > ?1 AND failed = 0) AS sentDay,
           (SELECT COUNT(*) FROM reminder_queue WHERE sent_at > ?1 AND failed = 1) AS failedDay`).bind(day).first();
      const last = await env.DB.prepare("SELECT v FROM push_config WHERE k = 'lastRun'").first();
      out.reminders.lastRun = last ? JSON.parse(last.v).at : null;
      const hk = await env.DB.prepare("SELECT v FROM push_config WHERE k = 'housekeeping'").first();
      out.reminders.housekeeping = hk ? JSON.parse(hk.v) : null;
    }
    if (present.has('helper_alerts')) {
      const day = Date.now() - DAY;
      out.alerts = await env.DB.prepare(
        `SELECT
           (SELECT COUNT(*) FROM push_subscriptions s JOIN devices d ON d.id = s.device_id WHERE d.kind = 'helper' AND d.removed_at IS NULL) AS helpers,
           (SELECT COUNT(*) FROM helper_alerts WHERE kind = 'stale' AND sent_at > ?1) AS staleDay,
           (SELECT COUNT(*) FROM helper_alerts WHERE kind = 'push' AND sent_at > ?1) AS pushDay,
           (SELECT MAX(sent_at) FROM helper_alerts) AS lastAlert`).bind(day).first();
    }
    if (present.has('help_requests')) {
      const week = Date.now() - 7 * DAY;
      out.help = await env.DB.prepare(
        `SELECT COUNT(*) AS week, SUM(CASE WHEN reached = 0 THEN 1 ELSE 0 END) AS missed,
           (SELECT MAX(at) FROM help_requests) AS last FROM help_requests WHERE at > ?1`).bind(week).first();
    }
    if (present.has('files')) {
      out.files = await env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes, MAX(created_at) AS last FROM files').first();
    }
    if (present.has('deals_cache')) out.grocery = await groceryHealth(env);
    if (present.has('book_usage')) out.books = await bookHealth(env);
    if (present.has('product_usage')) out.products = await productHealth(env);
    if (present.has('cover_usage')) out.covers = await coverHealth(env);
    if (present.has('bank_connections')) out.bank = await bankHealth(env);
    if (present.has('sync_usage')) {
      out.usage = (await env.DB.prepare('SELECT month, syncs, bytes_in, bytes_out FROM sync_usage ORDER BY month DESC LIMIT 3').all()).results;
    }
  } catch (err) {
    out.d1.error = String(err?.message ?? err);
  }
  return out;
}

// ---------- pages ----------
function page(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} — Lifehack ops</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; margin: 0 auto; padding: 1.25rem 1rem; max-width: 46rem; }
  h1 { font-size: 1.3rem; margin: 0 0 .25rem; }
  h2 { font-size: 1.05rem; margin: 2rem 0 .5rem; border-bottom: 1px solid #8884; padding-bottom: .25rem; }
  table { border-collapse: collapse; width: 100%; font-size: .95rem; }
  td, th { text-align: left; padding: .35rem .5rem .35rem 0; vertical-align: top; }
  code, pre { font-family: ui-monospace, monospace; font-size: .85em; }
  pre { overflow-x: auto; background: #8881; padding: .6rem; border-radius: 4px; }
  button { font: inherit; min-height: 48px; padding: .5rem 1rem; border-radius: 8px; border: 1px solid #8886; background: #8881; color: inherit; cursor: pointer; }
  button:disabled { opacity: .5; cursor: default; }
  input { font: inherit; padding: .6rem; width: 100%; box-sizing: border-box; border-radius: 8px; border: 1px solid #8886; background: transparent; color: inherit; }
  form { margin: .5rem 0; }
  .muted { opacity: .65; } .bad { color: #d93025; font-weight: 600; } .ok { color: #1e8e3e; } .pending { font-weight: 600; }
  .note { background: #8881; padding: .6rem .8rem; border-radius: 6px; margin: .75rem 0; }
</style></head><body>${body}</body></html>`, {
    status,
    // No script runs on /ops, so the policy allows none.
    headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
      'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
    },
  });
}

function loginPage(message) {
  return page('Sign in', `<h1>Lifehack ops</h1>
${message ? `<p class="bad">${esc(message)}</p>` : ''}
<form method="post" action="/ops/login">
  <p><label>Ops token<br><input type="password" name="token" autocomplete="current-password" autofocus></label></p>
  <button type="submit">Sign in</button>
</form>`);
}

export const size = (n) => (n < 1024 ? `${n} bytes` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);
const ago = (ms) => {
  if (!ms) return 'never';
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} days ago`;
};

async function dashboard(env, flash) {
  // Opening /ops counts as the first request after a deploy: pending updates apply now.
  if (env.DB) await schemaReady(env.DB);
  const h = await healthCheck(env);
  const migrations = h.d1.reachable ? await migrationStatus(env.DB) : [];
  const pending = migrations.filter((m) => m.state === 'pending').length;
  const behind = migrations.some((m) => m.state === 'pending' || m.state === 'drifted');

  const apiState = !h.d1.bound
    ? '<p class="bad">No database yet, so sync is off. See "Turn on sync" in the README.</p>'
    : !h.d1.reachable ? '<p class="bad">The database is not reachable, so the API is answering 503.</p>'
      : behind ? (migrations.some((m) => m.state === 'drifted')
        ? '<p class="bad">Sync is paused: a migration has drifted (see below).</p>'
        : '<p class="bad">Sync is paused. New database updates apply by themselves on the first request after a deploy, so one still pending here failed. Tap Apply pending to run it again and see the error, then tell Claude.</p>')
        : '<p class="ok">Database is up to date. Sync is working.</p>';

  const migrationRows = migrations.map((m) => `<tr><td><code>${esc(m.id)}</code></td><td>${esc(m.name)}</td>
    <td class="${m.state === 'applied' ? 'ok' : m.state === 'pending' ? 'pending' : 'bad'}">${esc(m.state)}</td>
    <td class="muted">${esc(m.applied_at ?? '—')}</td></tr>`).join('');

  const s = h.sync;
  const syncRows = s ? `<tr><td>Devices signed in</td><td>${esc(s.active ?? 0)}</td></tr>
    <tr><td>Waiting for her Yes</td><td>${esc(s.waiting ?? 0)}</td></tr>
    <tr><td>Helper links waiting for her Accept</td><td>${esc(s.helperAsks ?? 0)}</td></tr>
    <tr><td>Not synced in 48 hours</td><td>${s.stale ? `<span class="bad">${esc(s.stale)}</span>` : '<span class="ok">0</span>'}</td></tr>
    <tr><td>Last sync from any device</td><td>${esc(ago(s.lastSync))}</td></tr>
    <tr><td>Devices removed with a new key</td><td>${esc(s.rekeys ?? 0)}</td></tr>
    <tr><td>Recovery sheets not checked yet (her phones ask, Dec 1)</td><td>${s.sheetUnchecked ? `<span class="bad">${esc(s.sheetUnchecked)}</span>` : '<span class="ok">0</span>'}</td></tr>
    <tr><td>Devices without the newest key</td><td>${s.missingKey ? `<span class="bad">${esc(s.missingKey)}</span>` : '<span class="ok">0</span>'}</td></tr>` : '';

  const r = h.reminders;
  const cronLate = r && r.lastRun && Date.now() - r.lastRun > 20 * MIN;
  const reminderRows = r ? `<tr><td>Devices getting reminders</td><td>${esc(r.phones)}</td></tr>
    <tr><td>Devices whose last push failed (24 hours)</td><td>${r.phonesFailing ? `<span class="bad">${esc(r.phonesFailing)}</span>` : '<span class="ok">0</span>'}</td></tr>
    <tr><td>Reminders waiting to send</td><td>${esc(r.queued)}</td></tr>
    <tr><td>Sent / failed in the last 24 hours</td><td>${esc(r.sentDay)} / ${r.failedDay ? `<span class="bad">${esc(r.failedDay)}</span>` : '0'}</td></tr>
    <tr><td>Old rows last cleared (same 5-minute run)</td><td>${r.housekeeping ? `${esc(ago(r.housekeeping.at))}: ${esc(r.housekeeping.rateLimits)} rate limits, ${esc(r.housekeeping.codes)} pairing codes, ${esc(r.housekeeping.help)} Help taps over 90 days old, ${esc(r.housekeeping.restores)} unfinished restores` : '<span class="muted">not yet</span>'}</td></tr>
    <tr><td>Reminder sender last ran</td><td>${r.lastRun ? (cronLate ? `<span class="bad">${esc(ago(r.lastRun))}</span>` : esc(ago(r.lastRun))) : '<span class="muted">not yet</span>'}</td></tr>` : '';
  const a = h.alerts;
  const alertRows = a ? `<tr><td>Helper phones getting alerts</td><td>${a.helpers ? esc(a.helpers) : '<span class="bad">0</span>'}</td></tr>
    <tr><td>Alerts in the last 24 hours: no sync in 2 days / a reminder didn't arrive</td><td>${esc(a.staleDay)} / ${esc(a.pushDay)}</td></tr>
    <tr><td>Last alert sent</td><td>${esc(ago(a.lastAlert))}</td></tr>` : '';
  const hp = h.help;
  const helpRows = hp ? `<tr><td>Help asked for in the last 7 days</td><td>${esc(hp.week ?? 0)}</td></tr>
    <tr><td>Of those, reached no helper phone</td><td>${hp.missed ? `<span class="bad">${esc(hp.missed)}</span>` : '<span class="ok">0</span>'}</td></tr>
    <tr><td>Last time she asked</td><td>${esc(ago(hp.last))}</td></tr>` : '';
  const f = h.files;
  const fileRows = `<tr><td>Photo storage (<code>lifehack-photos</code>) connected</td><td>${yesNo(h.filesBound)}</td></tr>${f ? `
    <tr><td>Photos and reports stored</td><td>${esc(f.n)}</td></tr>
    <tr><td>Space used</td><td>${esc(size(f.bytes))}</td></tr>
    <tr><td>Last one added</td><td>${esc(ago(f.last))}</td></tr>` : ''}`;
  const g = h.grocery;
  const money = (c) => `$${(c / 100).toFixed(2)}`;
  const groceryHtml = g ? `<h2>Weekly grocery deals</h2>
${g.keySet ? '' : '<p class="bad">Weekly deals are off: add the ANTHROPIC_API_KEY secret (README, Groceries). The list, the store lists and the recipe box work without it.</p>'}
${g.creditOut ? '<p class="bad">The deal search ran out of Anthropic credit. Top up at platform.claude.com → Settings → Billing. Searches try again by themselves.</p>' : ''}
${g.costCents >= g.limitCents ? `<p class="bad">This month's AI limit (${esc(money(g.limitCents))}) is reached, so searches are paused until the 1st.</p>` : ''}
<table>
  <tr><td>Model</td><td><code>${esc(g.model)}</code></td></tr>
  <tr><td>AI searches this month (${esc(g.month)})</td><td>${esc(g.searches)}</td></tr>
  <tr><td>AI cost this month / limit</td><td>${esc(money(g.costCents))} / ${esc(money(g.limitCents))}</td></tr>
  <tr><td>Last AI problem</td><td>${g.lastErrorAt ? `<span class="bad">${esc(g.lastError === 'credit' ? 'out of credit' : 'search failed')}</span>, ${esc(ago(g.lastErrorAt))}` : '<span class="ok">none</span>'}</td></tr>
  <tr><td>Recipe links read this month / couldn't read</td><td>${esc(g.recipeImports)} / ${esc(g.recipeFailures)}</td></tr>
</table>
${g.stores.length ? `<table><tr><th>Store</th><th>Last weekly search</th><th>Status</th><th>Deals</th></tr>${g.stores.map((x) => `<tr><td>${esc(x.store)}</td><td>${esc(ago(x.fetchedAt))}</td><td class="${x.status === 'ok' ? 'ok' : x.status === 'failed' ? 'bad' : ''}">${esc(x.status)}</td><td>${esc(x.deals)}</td></tr>`).join('')}</table>` : '<p class="muted">No phone has asked for deals yet.</p>'}
<p class="muted">Each store is searched once a week (Wednesday, when most ads start), with one retry if it fails. Store names and counts only; shopping lists never reach the server.</p>` : '';
  const bo = h.books;
  const booksHtml = bo ? `<h2>Book lookups (My Collection)</h2>
<table>
  <tr><td>Lookups this month (${esc(bo.month)})</td><td>${esc(bo.lookups)}</td></tr>
  <tr><td>Found nothing</td><td>${esc(bo.notFound)}</td></tr>
  <tr><td>Book sites didn't answer</td><td class="${bo.failures ? 'bad' : ''}">${esc(bo.failures)}</td></tr>
  <tr><td>Books remembered (30 days)</td><td>${esc(bo.cached)}</td></tr>
</table>
<p class="muted">Counts only. Only the book's number reaches the server, never her collection.</p>` : '';
  const pr = h.products;
  const productsHtml = pr ? `<h2>Movie and game lookups (My Collection)</h2>
${pr.keySet ? '' : `<p class="bad">Movie details are off: a scanned DVD comes in with its title only. To turn them on, make a free account at themoviedb.org, then Settings → API → Create → Developer, and copy the <strong>API Key</strong> (the short one). In Cloudflare: Workers &amp; Pages → lifehack → Settings → Variables and Secrets → Add. Type: Secret. Variable name: <code>TMDB_KEY</code>. Value: that key.</p>`}
<table>
  <tr><td>Lookups this month (${esc(pr.month)})</td><td>${esc(pr.lookups)}</td></tr>
  <tr><td>Found nothing</td><td>${esc(pr.notFound)}</td></tr>
  <tr><td>Movies filled in from TMDB</td><td>${esc(pr.movies)}</td></tr>
  <tr><td>Barcode site busy (its free daily limit)</td><td class="${pr.busy ? 'bad' : ''}">${esc(pr.busy)}</td></tr>
  <tr><td>Sites didn't answer</td><td class="${pr.failures ? 'bad' : ''}">${esc(pr.failures)}</td></tr>
  <tr><td>Barcodes remembered</td><td>${esc(pr.cached)}</td></tr>
</table>
<p class="muted">Counts only. Only the barcode reaches the server, never her collection. Movie details come from TMDB (This product uses the TMDB API but is not endorsed or certified by TMDB).</p>` : '';
  const cv = h.covers;
  const SECRET = (name) => `In Cloudflare: Workers &amp; Pages → lifehack → Settings → Variables and Secrets → Add. Type: Secret. Variable name: <code>${name}</code>.`;
  const coversHtml = cv ? `<h2>Find covers (My Collection)</h2>
${cv.keys.boardgame ? '' : `<p class="bad">Board and card game covers are off. To turn them on: sign in at boardgamegeek.com and open boardgamegeek.com/applications (My Applications). If Lifehack isn't listed, tap Create New Application (non-commercial; say it's a family collection app that looks up box pictures one game at a time). While it says pending, BoardGameGeek is still reviewing it. Once it doesn't, tap Lifehack, make a token and copy it. ${SECRET('BGG_TOKEN')} Value: that token. (If the token button is named differently, send Claude a screenshot.)</p>`}
${cv.keys.videogame ? '' : `<p class="bad">Video game covers are off. They come from IGDB, which uses a Twitch sign-in. To turn them on: make a free account at twitch.tv and turn on Two-Factor Authentication (Settings → Security and Privacy). Then at dev.twitch.tv/console tap Register Your Application: Name Lifehack covers, OAuth Redirect URLs <code>http://localhost</code>, Category Application Integration, Client Type Confidential, then Create. Tap Manage on it, copy the Client ID, then tap New Secret and copy the Client Secret. ${SECRET('IGDB_CLIENT_ID')} Value: the Client ID. Then Add again: Variable name <code>IGDB_CLIENT_SECRET</code>, Value: the Client Secret.</p>`}
<table>
  <tr><th></th><th>Looked up (${esc(cv.month)})</th><th>Found</th><th>Sites busy</th><th>Didn't answer</th></tr>
  ${[['movie', 'Movies (TMDB)'], ['book', 'Books (Open Library, Google Books)'], ['boardgame', 'Board and card games (BoardGameGeek)'], ['videogame', 'Video games (IGDB)']].map(([k, w]) => { const r = cv.by[k]; return `<tr><td>${w}${cv.keys[k] ? '' : ' <span class="bad">off</span>'}</td><td>${esc(r.lookups)}</td><td>${esc(r.found)}</td><td class="${r.busy ? 'bad' : ''}">${esc(r.busy)}</td><td class="${r.failures ? 'bad' : ''}">${esc(r.failures)}</td></tr>`; }).join('\n  ')}
</table>
<p class="muted">Counts only. Only a title reaches the server (with its year, author or console), never her collection. Powered by BGG. Video game covers from IGDB.</p>` : '';
  const bk = h.bank;
  const bankHtml = bk ? `<h2>Bank sync</h2>
${bk.keySet ? '' : `<p class="bad">Bank sync is off: add the BANK_KEY secret. In Cloudflare: Workers &amp; Pages → lifehack → Settings → Variables and Secrets → Add. Type: Secret. Variable name: <code>BANK_KEY</code>. Value: copy this whole line (it's new each time this page opens; any one of them works):</p>
<pre style="white-space:pre-wrap;word-break:break-all;user-select:all">${esc(newBankKey())}</pre><p class="muted">Then tap Deploy. Once it's saved, never change it: her bank connection is locked with it, and she'd have to connect again.</p>`}
${bk.nokey ? '<p class="bad">A bank connection can\'t be opened with this BANK_KEY (it was changed). She connects again on her phone, in Money, Balances, with a new setup token from SimpleFIN.</p>' : ''}
<table>
  <tr><td>Households connected</td><td>${esc(bk.connected)}</td></tr>
  <tr><td>Last successful check</td><td>${esc(ago(bk.lastOk))}</td></tr>
  <tr><td>Checks today (UTC) / failed</td><td>${esc(bk.checksToday)} / ${bk.failsToday ? `<span class="bad">${esc(bk.failsToday)}</span>` : '<span class="ok">0</span>'}</td></tr>
  <tr><td>Connections that need attention</td><td>${bk.attention ? `<span class="bad">${esc(bk.attention)}</span>` : '<span class="ok">0</span>'}</td></tr>
  <tr><td>Accounts in SimpleFIN's last answer</td><td>${bk.lastAccounts == null ? '<span class="muted">not checked since this was added</span>' : bk.lastAccounts === 0 && bk.keptAccounts > 0 ? `<span class="bad">0 (her last ${esc(bk.keptAccounts)} kept)</span>` : esc(bk.lastAccounts)}</td></tr>
  <tr><td>SimpleFIN's messages in the last answer</td><td>${bk.lastCodes ? esc(bk.lastCodes) : '<span class="ok">none</span>'}</td></tr>
</table>
<p class="muted">Message codes: <code>con.auth</code> or <code>gen.auth</code>, a bank wants her to sign in again; <code>act.failed</code> or <code>act.missingdata</code>, one account couldn't be read this time and is tried again at the next check.</p>
<p class="muted">Counts and times only. Balances are locked on the server for her own phones; this page can't read them.</p>` : '';
  const usageRows = h.usage.map((u) => `<tr><td>${esc(u.month)}</td><td>${esc(u.syncs)}</td><td>${esc(size(u.bytes_in))}</td><td>${esc(size(u.bytes_out))}</td></tr>`).join('');
  const countRows = Object.entries(h.counts).map(([t, n]) => `<tr><td><code>${esc(t)}</code></td><td>${n === null ? '<span class="muted">no table</span>' : esc(n)}</td></tr>`).join('');

  return page('Ops', `<h1>Lifehack ops</h1>
<form method="post" action="/ops/logout"><button type="submit">Sign out</button></form>
${flash ?? ''}
${apiState}

<h2>Database updates (migrations)</h2>
${h.d1.reachable
    ? `<table><tr><th>id</th><th>name</th><th>state</th><th>applied</th></tr>${migrationRows}</table>
<form method="post" action="/ops/migrate"><button type="submit"${pending ? '' : ' disabled'}>Apply pending (${pending})</button></form>
${migrations.some((m) => m.state === 'drifted') ? '<p class="bad">A migration has drifted: its file no longer matches what was applied. The API stays paused until the file is put back. Tell Claude.</p>' : ''}
${migrations.some((m) => m.state === 'orphaned') ? '<p class="bad">A migration is orphaned: it was applied, but this version doesn\'t include it (the Worker was rolled back). Sync still works. Deploy a version that includes it again.</p>' : ''}`
    : `<pre>${esc(h.d1.error ?? 'No DB binding.')}</pre>`}

<h2>Health</h2>
<table>
  <tr><td>Database connected / reachable</td><td>${yesNo(h.d1.bound)} / ${yesNo(h.d1.reachable)}</td></tr>
  ${SECRETS.map((k) => `<tr><td>Secret <code>${k}</code> set</td><td>${yesNo(h.secrets[k])}</td></tr>`).join('')}
  <tr><td>Database version</td><td>${esc(h.schemaVersion ?? 'none')}</td></tr>
</table>
${syncRows && !behind ? `<h2>Sync</h2><table>${syncRows}</table>` : ''}
${reminderRows ? `<h2>Reminders</h2><table>${reminderRows}</table>
<p class="muted">The sender runs every 5 minutes. If it hasn't run in 20 minutes it shows in red: check <strong>Workers &amp; Pages → lifehack → Settings → Trigger Events</strong> in the Cloudflare dashboard for the 5-minute schedule.</p>` : ''}
${alertRows ? `<h2>Helper alerts</h2><table>${alertRows}</table>
<p class="muted">A helper phone turns these on in Lifehack: <strong>More → Settings → Alerts → Turn on alerts</strong>. Zero helper phones means nobody hears when her phone stops syncing.</p>` : ''}
${helpRows ? `<h2>Help button</h2><table>${helpRows}</table>
<p class="muted">Each time she taps Help, every helper phone with alerts on gets a push naming the screen she was on. One that reached no helper phone shows in red: turn alerts on on the helper phone.</p>` : ''}
<h2>Photos and reports</h2><table>${fileRows}</table>
${bankHtml}
<p class="muted">Receipt photos and kept lab reports, locked on her phone before they're sent. Sizes and counts only. If storage shows <strong>no</strong>, the <code>lifehack-photos</code> bucket is missing from the Cloudflare dashboard (README, Storage for photos).</p>
${groceryHtml}
${booksHtml}
${productsHtml}
${coversHtml}
${usageRows ? `<h2>Data use (sync)</h2><table><tr><th>Month (UTC)</th><th>Syncs</th><th>Devices sent</th><th>Devices got</th></tr>${usageRows}</table>
<p class="muted">All devices together, before compression, so the real mobile data is a bit less. The plan's estimate is under 2 MB a month for her phone. Her phone shows its own total in More → Settings → Data use.</p>` : ''}
${countRows ? `<h2>Rows</h2><table>${countRows}</table><p class="muted">Counts only. Records are encrypted on her phone; this page can't read them.</p>` : ''}`);
}

// ---------- routing ----------
export async function handleOps(request, env) {
  try {
    return await route(request, env);
  } catch (err) {
    return page('Something went wrong', `<h1>Something went wrong</h1><div class="note">The action did not complete. This is what the database reported:</div>
<pre>${esc(String(err?.message ?? err))}</pre><p><a href="/ops">Back to ops</a></p>`, 500);
  }
}

async function route(request, env) {
  const url = new URL(request.url);
  if (!env.OPS_TOKEN) {
    return page('Not set up', `<h1>Lifehack ops</h1><div class="note"><strong>OPS_TOKEN is not set.</strong>
      In the Cloudflare dashboard open <strong>Workers &amp; Pages → lifehack → Settings → Variables and Secrets</strong>,
      tap <strong>Add</strong>, and add <code>OPS_TOKEN</code> as a <em>Secret</em>. This page stays closed until it is set.</div>`, 503);
  }

  if (url.pathname === '/ops/login' && request.method === 'POST') {
    const form = await request.formData();
    if (!timingSafeEqual(String(form.get('token') ?? ''), env.OPS_TOKEN)) return loginPage('That token did not match.');
    return new Response(null, { status: 303, headers: {
      location: '/ops',
      'set-cookie': `${COOKIE}=${await mintCookie(env.OPS_TOKEN)}; Path=/ops; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_SECONDS}`,
    } });
  }

  if (!(await cookieValid(env.OPS_TOKEN, readCookie(request, COOKIE)))) return loginPage(null);

  if (url.pathname === '/ops/logout' && request.method === 'POST') {
    return new Response(null, { status: 303, headers: { location: '/ops', 'set-cookie': `${COOKIE}=; Path=/ops; HttpOnly; Secure; SameSite=Strict; Max-Age=0` } });
  }
  if (url.pathname === '/ops' && request.method === 'GET') return dashboard(env, null);
  if (url.pathname === '/ops/migrate' && request.method === 'POST') {
    if (!env.DB) return dashboard(env, '<p class="bad">No database yet.</p>');
    const { log, halted } = await applyPending(env.DB);
    if (!log.length) return dashboard(env, '<p>Nothing pending.</p>');
    const flash = log.map((e) => e.ok
      ? `<p class="ok">Applied <code>${esc(e.id)}</code> ${esc(e.name)}: ${esc(e.statements)} statements.</p>`
      : `<p class="bad">Failed on <code>${esc(e.id)}</code> ${esc(e.name)}. Nothing from this migration was applied. Tell Claude what it says below.</p>
         <pre>${esc(e.error)}</pre>
         <details><summary>${esc(e.statements)} statements in this migration</summary><pre>${esc(e.statementList.map((s, i) => `${String(i + 1).padStart(3)}  ${s};`).join('\n\n'))}</pre></details>`).join('');
    return dashboard(env, flash + (halted ? '<p class="bad">Stopped. Later migrations were not tried.</p>' : ''));
  }
  return page('Not found', '<h1>Not found</h1><p><a href="/ops">Back to ops</a></p>', 404);
}
