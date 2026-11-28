// Runs Lifehack on this computer: the app from public/ and the real Worker code for /api/,
// with an in-memory database (Node's built-in SQLite). Data is gone when it stops.
//   node tools/dev-server.mjs   → http://localhost:8787 (invite /#invite=dev, /ops token dev)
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
