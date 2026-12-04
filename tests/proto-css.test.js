// The prototype's own stylesheet may not style anything the app draws (CLAUDE.md rule 3, Jen, Dec 4).
// public/prototype/proto.css is loaded only by the prototype, after theme.css. A rule there for a
// class or element the app also draws makes the prototype look different from her phone while the
// markup stays the same: Add's "What kind of thing?" tiles were two across in the prototype and one
// long column in the app for weeks that way. Styles for anything the app shows live in theme.css.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const pub = new URL('../public/', import.meta.url).pathname;
const protoCss = readFileSync(join(pub, 'prototype/proto.css'), 'utf8');

// Every file the app's screens are drawn from: public/js/** and the page that loads them.
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : []; });
const appSrc = [...walk(join(pub, 'js')), join(pub, 'index.html')].map((f) => readFileSync(f, 'utf8')).join('\n');

// The classes the app puts on anything it draws: class="…" (with any ${…} inside it),
// className = '…', classList.add/toggle('…'), and the classes of the page itself.
function appClasses(src) {
  const words = new Set();
  const take = (s) => { for (const w of s.match(/[A-Za-z_][\w-]*/g) || []) words.add(w); };
  for (const m of src.matchAll(/class="([^"]*)"/g)) take(m[1]);
  for (const m of src.matchAll(/class='([^']*)'/g)) take(m[1]);
  for (const m of src.matchAll(/className\s*[+]?=\s*(['"`])((?:(?!\1).)*)\1/g)) take(m[2]);
  for (const m of src.matchAll(/classList\.(?:add|toggle|replace)\(([^)]*)\)/g)) for (const s of m[1].matchAll(/(['"`])((?:(?!\1).)*)\1/g)) take(s[2]);
  return words;
}
// The elements it draws: <tag in its markup, plus the page's own html and body.
function appTags(src) {
  const tags = new Set(['html', 'body']);
  for (const m of src.matchAll(/<([a-z][a-z0-9]*)[\s>/]/g)) tags.add(m[1]);
  for (const m of src.matchAll(/createElement\(['"`]([a-z][a-z0-9]*)['"`]\)/g)) tags.add(m[1]);
  return tags;
}

// Each rule in a stylesheet: the comment just before it (if any) and its selector. Rules inside
// @media and the like count too.
function rules(css) {
  const out = [];
  let i = 0, comment = '';
  const skipSpace = () => { while (i < css.length && /\s/.test(css[i])) i++; };
  const block = (depth) => {
    while (i < css.length) {
      skipSpace();
      if (css.startsWith('/*', i)) { const e = css.indexOf('*/', i + 2); comment = css.slice(i + 2, e).trim(); i = e + 2; continue; }
      if (css[i] === '}') { i++; return; }
      if (i >= css.length) return;
      const open = css.indexOf('{', i), semi = css.indexOf(';', i);
      if (css[i] === '@' && semi !== -1 && (open === -1 || semi < open)) { i = semi + 1; continue; }
      const prelude = css.slice(i, open).trim(); i = open + 1;
      if (prelude.startsWith('@')) { block(depth + 1); continue; }
      let d = 1; const start = i; while (i < css.length && d) { if (css[i] === '{') d++; else if (css[i] === '}') d--; i++; }
      out.push({ selector: prelude, body: css.slice(start, i - 1).trim(), comment }); comment = '';
    }
  };
  block(0);
  return out;
}
// What a selector names: its classes, ids and element types (not what's inside [attr] or :is()).
function names(selector) {
  const s = selector.replace(/\[[^\]]*\]/g, '').replace(/::?[a-z-]+(\([^)]*\))?/g, '');
  return {
    classes: [...s.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]),
    ids: [...s.matchAll(/#([A-Za-z_][\w-]*)/g)].map((m) => m[1]),
    tags: [...s.matchAll(/(?:^|[\s>+~,(])([a-z][a-z0-9]*)/g)].map((m) => m[1]),
    universal: /(^|[\s>+~,])\*/.test(s) || /:root/.test(selector),
  };
}

const classes = appClasses(appSrc), tags = appTags(appSrc);
const ids = new Set([...appSrc.matchAll(/id="([^"$]+)"/g)].map((m) => m[1]));

test('proto.css styles nothing the app draws: those styles live in theme.css', () => {
  const bad = [];
  for (const r of rules(protoCss)) {
    for (const part of r.selector.split(',')) {
      // A selector can reach something the app draws unless it also needs a class, id or element
      // the app never draws (like .demo strong: only inside the prototype's own yellow line).
      const n = names(part), used = [...n.classes.map((c) => `.${c}`), ...n.ids.map((x) => `#${x}`), ...n.tags];
      const appOnly = n.classes.every((c) => classes.has(c)) && n.ids.every((x) => ids.has(x)) && n.tags.every((t) => tags.has(t));
      if (appOnly && (used.length || n.universal)) bad.push(`${part.trim()} (the app draws ${used.join(', ') || '*'})`);
    }
  }
  assert.deepEqual(bad, [], 'Move these rules into public/theme.css:\n' + bad.join('\n'));
});

test('every rule left in proto.css says why the app never shows it', () => {
  const bare = rules(protoCss).filter((r) => !r.comment).map((r) => r.selector);
  assert.deepEqual(bare, [], 'Each rule in proto.css needs a comment just before it saying why the app never draws it');
});

test('the check itself: it would catch the Add tiles rule and the like', () => {
  // The rule that hid Add's two-across tiles, and a dozen like it, all name things the app draws.
  for (const sel of ['.typetiles .tile', '.numpad button', '.progress span', '.chart text', '.htabs .chip', '.toast', '.step', 'body::before', '.app', '.menu', 'button.tile.settingstile']) {
    const n = names(sel);
    assert.ok(n.classes.some((c) => classes.has(c)) || n.tags.some((t) => tags.has(t)), `${sel} should count as something the app draws`);
  }
  // The prototype's own yellow line is not.
  assert.ok(!classes.has('demo'), 'the app never draws .demo');
});

test('the prototype is built from theme.css, then proto.css', () => {
  const build = readFileSync(join(pub, 'prototype/build.mjs'), 'utf8');
  assert.match(build, /read\('theme\.css'\)/);
  const page = readFileSync(join(pub, 'prototype/index.html'), 'utf8');
  const theme = readFileSync(join(pub, 'theme.css'), 'utf8').replace(/@font-face[^\n]*\n/g, '');
  assert.ok(page.includes(theme.trim().slice(-400)), 'rebuild the prototype (public/prototype/build.mjs): its copy of theme.css is old');
  assert.ok(page.indexOf(theme.trim().slice(-200)) < page.indexOf(protoCss.trim().slice(0, 80)), 'theme.css comes first, then proto.css');
});
