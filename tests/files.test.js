import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);

test('nothing loads from another site at runtime', () => {
  for (const f of ['index.html', 'check.html', 'theme.css']) {
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /(src|href)=["']https?:|url\(["']?https?:/, f);
  }
});

test('the service worker only removes itself until the end of the build', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  assert.match(sw, /unregister\(\)/);
  assert.doesNotMatch(sw, /addEventListener\('fetch'/);
});
