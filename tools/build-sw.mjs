// Keeps public/sw.js's list of app files and its VERSION up to date (Fix 18). Claude runs it
// before each commit that changes anything under public/ (node tools/build-sw.mjs), and
// tests/install.test.js fails if it was forgotten, so a change can never reach her phone without
// its Update.
//
// VERSION is the app's version (public/js/config.js) plus a fingerprint of every file, so any
// change to any file makes a new service worker, which Chrome finds and installs in the
// background; then Lifehack updates before the lock screen, or "Lifehack needs to update" covers
// whatever she's on until she taps Update now (Jen, Dec 1; screens/install.js).
//
// FILES is copied onto her phone at install, so Lifehack opens with no signal.
// BIG are the photo and PDF readers (about 15 MB) and the FI and COGWA lists: copied the first time she uses them, and kept
// through updates until the file itself changes, so an update never downloads them again.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/', import.meta.url));
const SW = join(root, 'sw.js');
const START = '// ---- made by tools/build-sw.mjs: do not edit by hand ----';
const END = '// ---- end of the made part ----';

// Not part of the app on her phone: the prototype, Cloudflare's settings, licenses and notes,
// and the service worker itself.
const SKIP = [/^prototype\//, /^_headers$/, /^\.assetsignore$/, /^sw\.js$/, /\.(txt|md)$/];
// COGWA's ministers and FI's classes are here too (Jen, Nov 30): only a phone that opens a page
// using them ever downloads them.
// The knowledge-check questions (js/quiz/<course>.js) too; the small list of which classes have
// them (js/quiz/index.js) comes with the app.
const BIG = [/^vendor\/pdfjs\//, /^vendor\/tesseract\//, /^vendor\/zxing\//, /^js\/core\/(fi|cogwa)\.js$/, /^js\/quiz\/(?!index\.js$)[\w-]+\.js$/];
// The pages are asked for by their address, as Cloudflare serves them (no .html).
const URL_OF = { 'index.html': '/', 'check.html': '/check' };

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [relative(root, p).split(sep).join('/')];
  });
}
const hash = (buf) => createHash('sha256').update(buf).digest('hex');

export function made() {
  const files = walk(root).filter((f) => !SKIP.some((r) => r.test(f))).sort();
  const all = createHash('sha256');
  for (const f of files) all.update(f + '\0').update(readFileSync(join(root, f))).update('\0');
  const version = /APP_VERSION = '([^']+)'/.exec(readFileSync(join(root, 'js/config.js'), 'utf8'))[1];
  const small = files.filter((f) => !BIG.some((r) => r.test(f))).map((f) => URL_OF[f] || '/' + f);
  const big = Object.fromEntries(files.filter((f) => BIG.some((r) => r.test(f))).map((f) => ['/' + f, hash(readFileSync(join(root, f))).slice(0, 12)]));
  return [START,
    `const VERSION = '${version}-${all.digest('hex').slice(0, 10)}';`,
    `const FILES = ${JSON.stringify(small, null, 1).replace(/\n\s*/g, ' ')};`,
    `const BIG = ${JSON.stringify(big, null, 1).replace(/\n\s*/g, ' ')};`,
    END].join('\n');
}

// sw.js with its made part replaced by what the files are now.
export function current() {
  const src = readFileSync(SW, 'utf8');
  const a = src.indexOf(START), b = src.indexOf(END);
  if (a < 0 || b < 0) throw new Error('sw.js has lost its made part');
  return { src, next: src.slice(0, a) + made() + src.slice(b + END.length) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { src, next } = current();
  if (next === src) console.log('sw.js is up to date');
  else { writeFileSync(SW, next); console.log('sw.js updated: ' + /VERSION = '([^']+)'/.exec(next)[1]); }
}
