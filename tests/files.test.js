import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);

test('nothing loads from another site at runtime', () => {
  for (const f of ['index.html', 'check.html', 'theme.css']) {
    assert.doesNotMatch(readFileSync(new URL(f, root), 'utf8'), /(src|href)=["']https?:|url\(["']?https?:/, f);
  }
});

// The install (Fix 16, 18) replaced the reminders-only worker: it still shows pushes, and its
// copy of the app never holds her information (tests/install.test.js has the rest).
test('the service worker shows pushes, and keeps her information out of its copy', () => {
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /ALWAYS_ONLINE = \/\^\\\/\(api\|ops\|prototype\)/);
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

// Times are shown in her time zone (Settings → Time zone), never the phone's own or UTC by
// accident: every date or time formatting call names its time zone, and nothing reads the
// phone's local clock fields. (Plain calendar dates are formatted as UTC on purpose.)
test('every date and time on screen uses a named time zone', async () => {
  const { readdirSync } = await import('node:fs');
  const files = ['js/app.js', ...readdirSync(new URL('js/screens/', root)).map((f) => 'js/screens/' + f), ...readdirSync(new URL('js/core/', root)).map((f) => 'js/core/' + f)];
  for (const f of files) {
    const src = readFileSync(new URL(f, root), 'utf8');
    src.split('\n').forEach((line, i) => {
      if (/toLocale(Date|Time)?String\(|Intl\.DateTimeFormat\(/.test(line) && !/resolvedOptions/.test(line)) {
        assert.match(line, /timeZone/, `${f}:${i + 1} formats a date without a time zone`);
      }
      assert.doesNotMatch(line, /\.get(Hours|Minutes|Date|Day|Month|FullYear)\(\)/, `${f}:${i + 1} reads the phone's local clock`);
    });
  }
});
