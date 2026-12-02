import { deflateSync } from 'node:zlib';
// Runs Lifehack on this computer: the app from public/ and the real Worker code for /api/,
// with an in-memory database (Node's built-in SQLite). Data is gone when it stops.
//   node tools/dev-server.mjs   → http://localhost:8787 (invite /#invite=dev, /ops token dev)
//   FAKE_AI=1 node tools/dev-server.mjs   → weekly deals from a fake AI (never the real one, never
//   costs anything), searched every 10 seconds, a fake recipe site at recipes.example.com, and a
//   fake Open Library that knows one book (ISBN 9780141036144).
// Node 22+. Same security headers as Cloudflare (public/_headers).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import worker from '../worker/src/index.js';
import { fakeD1 } from '../tests/fake-d1.js';
import { fakeR2 } from '../tests/fake-r2.js';

const PORT = Number(process.env.PORT || 8787);
const root = new URL('../public/', import.meta.url).pathname;
// The database starts empty; the Worker builds it on the first request, as on Cloudflare.
const env = { DB: fakeD1(), FILES: fakeR2(), SETUP_SECRET: process.env.SETUP_SECRET || 'dev', OPS_TOKEN: process.env.OPS_TOKEN || 'dev', ALLOWED_ORIGIN: `http://localhost:${PORT}` };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain', '.wasm': 'application/wasm', '.gz': 'application/gzip' };

// The "/*" block of public/_headers applies to every response.
const headersFile = await readFile(join(root, '_headers'), 'utf8');
const common = {};
for (const line of headersFile.split('\n').slice(1)) {
  if (!/^\s/.test(line)) break;
  const i = line.indexOf(':');
  common[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}

// FAKE_BANK=1: bank balances from a fake SimpleFIN (tools/fake-simplefin.mjs). Paste the token
// it prints on Money, Balances, Connect my banks. FAKE_BANK=savings adds a savings account;
// FAKE_BANK=proto serves the prototype's sample banks instead.
if (process.env.FAKE_BANK) {
  const { fakeSimplefin, SAMPLE_TOKEN } = await import('./fake-simplefin.mjs');
  env.BANK_KEY = 'dev-bank-key-dev-bank-key-dev-bank-key';
  env.bankFetch = fakeSimplefin({ savings: process.env.FAKE_BANK === 'savings', proto: process.env.FAKE_BANK === 'proto' }).fn;
  console.log('Fake SimpleFIN setup token:', SAMPLE_TOKEN);
}

if (process.env.FAKE_AI) {
  const SAMPLE = {
    walmart: [{ name: 'Cereal', price: 3.48, unit: '', tag: 'Rollback', saves: 0.5, wording: 'Great Value cereal Rollback', source: '' }],
    publix: [{ name: 'Chicken thighs', price: 2.29, unit: '/lb', tag: 'Sale', saves: 0.7, wording: '', source: '' }, { name: "Kellogg's Frosted Flakes", price: 4.99, unit: '', tag: 'BOGO', saves: 4.99, wording: "Kellogg's cereal, select varieties, buy 1 get 1 free", source: '' }, { name: 'Pasta sauce', price: 3.49, unit: '', tag: 'BOGO', saves: 3.49, wording: '', source: '' }],
    foodcity: [{ name: 'Boneless chicken thighs', price: 1.99, unit: '/lb', tag: 'Sale', saves: 1, wording: '', source: '' }, { name: 'Large eggs, dozen', price: 2.99, unit: '', tag: 'Sale', saves: 0.8, wording: '', source: '' }],
    aldi: [{ name: 'Bananas', price: 0.44, unit: '/lb', tag: 'Sale', saves: 0.1, wording: '', source: '' }, { name: 'Pasta sauce', price: 1.89, unit: '', tag: 'Sale', saves: 0.4, wording: '', source: '' }],
  };
  env.ANTHROPIC_API_KEY = 'fake';
  env.aiFetch = async (url, init) => {
    const body = JSON.parse(init.body), chain = Object.keys(SAMPLE).find((c) => body.tools[0].allowed_domains[0].startsWith(c)) || 'walmart';
    const today = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify({ id: 'msg_fake', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null,
      content: [{ type: 'text', text: JSON.stringify({ validFrom: today, validTo: today, items: SAMPLE[chain] || [] }) }],
      usage: { input_tokens: 60000, output_tokens: 2000, server_tool_use: { web_search_requests: 7 } } }), { headers: { 'content-type': 'application/json' } });
  };
  const PAGE = `<html><script type="application/ld+json">{"@type":"Recipe","name":"Lemon Bars","recipeIngredient":["1 cup butter, softened","2 cups flour","4 eggs","1 1/2 cups sugar","4 lemons"],"recipeInstructions":[{"@type":"HowToStep","text":"Heat the oven to 350."},{"@type":"HowToStep","text":"Press the crust into a pan and bake 20 minutes."}],"recipeYield":"24","totalTime":"PT1H5M"}</script></html>`;
  env.importResolve = async () => ['93.184.216.34'];
  // Book lookups (My Collection): a fake Open Library that knows one book, 9780141036144.
  const BOOK = JSON.stringify({ 'ISBN:9780141036144': { title: 'Nineteen Eighty-Four', authors: [{ name: 'George Orwell' }], publish_date: '2008', number_of_pages: 355 } });
  // Find covers: a fake TMDB that has a poster for every title but "Nothing…" (a small striped PNG).
  env.TMDB_KEY ||= 'dev';
  const POSTER = (() => {
    const w = 60, h = 90, raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = (x * 7 + y * 3) & 255; raw[o + 1] = (y * 11) & 255; raw[o + 2] = (x * y) & 255; }
    const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return ~c >>> 0; };
    const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 0 })), chunk('IEND', Buffer.alloc(0))]);
  })();
  const tmdbFake = (u) => (/themoviedb\.org\/3\/search/.test(u) ? new Response(JSON.stringify({ results: /query=Nothing/.test(u) ? [] : [{ id: 1, title: decodeURIComponent(/query=([^&]*)/.exec(u)[1]), name: decodeURIComponent(/query=([^&]*)/.exec(u)[1]), poster_path: '/p.png' }] }), { headers: { 'content-type': 'application/json' } })
    : /image\.tmdb\.org/.test(u) ? new Response(POSTER, { headers: { 'content-type': 'image/png' } }) : null);
  env.importFetch = async (u) => tmdbFake(String(u)) || (/openlibrary\.org\/api\/books/.test(u) ? new Response(/9780141036144/.test(u) ? BOOK : '{}', { headers: { 'content-type': 'application/json' } })
    : /googleapis\.com/.test(u) ? new Response('{"totalItems":0}', { headers: { 'content-type': 'application/json' } })
    : /recipes\.example\.com\/lemon/.test(u) ? new Response(PAGE, { headers: { 'content-type': 'text/html' } }) : new Response('<p>No recipe here</p>', { headers: { 'content-type': 'text/html' } }));
  setInterval(() => worker.scheduled({}, env, { waitUntil: (p) => p.catch((e) => console.error(e)) }), 10000);
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname.startsWith('/api/') || url.pathname === '/ops' || url.pathname.startsWith('/ops/')) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : body }), env);
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  let path = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  if (!extname(path)) path += '.html'; // /check → check.html, as Cloudflare does
  try {
    const data = await readFile(join(root, path));
    res.writeHead(200, { ...common, 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  } catch {
    res.writeHead(404, common); res.end('Not found');
  }
}).listen(PORT, () => console.log(`Lifehack on http://localhost:${PORT}  (new household: http://localhost:${PORT}/#invite=${env.SETUP_SECRET})`));
