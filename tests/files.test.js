import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const files = JSON.parse('[' + /const FILES = \[([\s\S]*?)\];/.exec(sw)[1].replace(/'/g, '"').replace(/,\s*$/, '') + ']');

test('every file the service worker caches exists', () => {
  for (const f of files) {
    const file = f === './' ? 'index.html' : /\.[a-z0-9]+$/.test(f) ? f : f + '.html';
    assert.ok(existsSync(new URL(file, root)), `missing ${f}`);
  }
});

test('every app script is in the service worker list (so it works offline)', () => {
  const js = ['js', 'js/core'].flatMap((d) => readdirSync(new URL(d, root)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`));
  for (const f of js) assert.ok(files.includes(f), `${f} is not in sw.js FILES`);
});

test('nothing loads from another site at runtime', () => {
  for (const f of ['index.html', 'check.html', 'theme.css']) {
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /(src|href)=["']https?:|url\(["']?https?:/, f);
  }
});
