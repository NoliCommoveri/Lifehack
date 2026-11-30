// Builds the clickable prototype from the real app's theme, icons and core logic
// (dates, sunset, work, repeats, calendar items, contacts, money, tithes, groceries, recipes),
// so the prototype always matches the app. Run: node public/prototype/build.mjs
// Writes prototype/index.html (served at lifehack.pages.dev/prototype/) and
// prototype/artifact.html (the same page without the outer HTML skeleton, for sharing).
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url); // the public/ folder
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const strip = (src) => src.split('\n')
  .filter((l) => !/^import /.test(l) && !/^export \{/.test(l))
  .map((l) => l.replace(/^export (const|function|async function|let)/, '$1'))
  .join('\n');

const core = ['js/core/dates.js', 'js/core/moves.js', 'js/core/sunset.js', 'js/core/work.js', 'js/core/recurrence.js', 'js/core/pay.js', 'js/core/holydays.js', 'js/core/pto.js', 'js/core/tithes.js', 'js/core/events.js', 'js/core/contacts.js', 'js/core/money.js', 'js/core/cash.js', 'js/core/checks.js', 'js/core/grocery.js', 'js/core/recipes.js', 'js/core/collection.js', 'js/icons.js']
  .map((f) => `// ---- ${f} ----\n${strip(read(f))}`).join('\n');
const theme = read('theme.css').replace(/@font-face[^\n]*\n/g, '');
const css = read('prototype/proto.css');
const app = read('prototype/proto.js');

const page = `<title>Lifehack Prototype</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap">
<style>
${theme}
${css}
</style>
<div id="app" class="app"></div>
<script>
(() => {
${core}
${app}
})();
</script>
`;
writeFileSync(new URL('prototype/artifact.html', root), page);
writeFileSync(new URL('prototype/index.html', root), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n${page}</body>\n</html>\n`);
console.log('built prototype/index.html and prototype/artifact.html');
