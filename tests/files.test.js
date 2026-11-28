import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);

test('nothing loads from another site at runtime', () => {
  for (const f of ['index.html', 'check.html', 'theme.css']) {
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /(src|href)=["']https?:|url\(["']?https?:/, f);
  }
});

test('until the end of the build, the service worker only shows pushes and caches nothing', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  assert.match(sw, /addEventListener\('push'/);
  assert.doesNotMatch(sw, /addEventListener\('fetch'/);
  assert.doesNotMatch(sw, /caches\.open|cache\.put|cache\.add/);
});

// Every app script must parse, or the app sticks on "Opening…" (a stray apostrophe did once).
test('every app script parses', async () => {
  const { readdirSync, statSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const walk = (dir) => readdirSync(dir).flatMap((n) => {
    const p = dir + '/' + n;
    if (n === 'vendor') return [];
    return statSync(p).isDirectory() ? walk(p) : /\.(m?js)$/.test(n) ? [p] : [];
  });
  const files = [...walk(fileURLToPath(root)), ...walk(fileURLToPath(new URL('../worker/', import.meta.url)))];
  assert.ok(files.length > 10);
  for (const f of files) execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
});
