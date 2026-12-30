// Builds the clickable prototype from the real app's theme, icons and core logic
// (dates, sunset, work, repeats, calendar items, contacts, money, tithes, groceries, recipes),
// so the prototype always matches the app. Run: node public/prototype/build.mjs
// Writes prototype/index.html (served at lifehack.pages.dev/prototype/) and
// prototype/artifact.html (the same page without the outer HTML skeleton, for sharing).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url); // the public/ folder
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const strip = (src) => src.split('\n')
  .filter((l) => !/^import /.test(l) && !/^export \{/.test(l))
  .map((l) => l.replace(/^export (const|function|async function|let)/, '$1'))
  .join('\n');

// What each file exports, so `import * as x from './y.js'` becomes an object of y's names.
const exportsOf = (src) => [...src.matchAll(/^export (?:const|function|async function|let) (\w+)/gm)].map((m) => m[1]);
const named = {};
const inline = (f) => {
  const src = read(f);
  named[f.split('/').pop()] = exportsOf(src);
  const spaces = [...src.matchAll(/^import \* as (\w+) from '[^']*\/([\w.-]+)';/gm)].map(([, as, file]) => `const ${as} = { ${(named[file] || []).join(', ')} };`);
  return (spaces.length ? spaces.join('\n') + '\n' : '') + strip(src);
};
// The knowledge-check questions (Q1): every course's bank is built in, as QUIZ_BANKS by course id.
const quizBanks = readdirSync(new URL('js/quiz/', root)).filter((f) => f !== 'index.js' && f.endsWith('.js')).sort().map((f) => 'js/quiz/' + f);
const quizBankList = `const QUIZ_BANKS = { ${quizBanks.map((f) => { const id = f.slice(8, -3); return `'${id}': QUIZ_${id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`; }).join(', ')} };`;
const core = ['js/config.js', 'js/core/dates.js', 'js/core/backspot.js', 'js/core/bible.js', 'js/core/cogwa.js', 'js/core/study.js', 'js/core/fi.js', 'js/core/moves.js', 'js/core/keep.js', 'js/core/sunset.js', 'js/core/work.js', 'js/core/recurrence.js', 'js/core/pay.js', 'js/core/holydays.js', 'js/core/pto.js', 'js/core/tithes.js', 'js/core/events.js', 'js/core/contacts.js', 'js/core/families.js', 'js/core/birthdays.js', 'js/core/anniversaries.js', 'js/core/people.js', 'js/core/payments.js', 'js/core/money.js', 'js/core/whichcard.js', 'js/core/cash.js', 'js/core/checks.js', 'js/core/grocery.js', 'js/core/recipes.js', 'js/core/collection.js', 'js/core/car.js', 'js/core/purchases.js', 'js/core/feast.js', 'js/core/services.js', 'js/core/weight.js', 'js/core/feel.js', 'js/core/leaving.js', 'js/icons.js', 'js/quiz/index.js', ...quizBanks, 'js/core/quiz.js', 'js/screens/quizview.js', 'js/screens/studyview.js', 'js/screens/healthview.js', 'js/screens/workview.js', 'js/screens/carview.js', 'js/screens/buyview.js', 'js/screens/cardview.js', 'js/screens/collview.js', 'js/screens/budgetview.js', 'js/screens/feastview.js', 'js/screens/svcview.js', 'js/screens/contactview.js', 'js/screens/bdayview.js', 'js/screens/peopleview.js']
  .map((f) => `// ---- ${f} ----\n${inline(f)}`).join('\n') + '\n' + quizBankList;
// Core files whose names clash with others: each in its own box, used as box.name (bank.cleanDescription).
const boxed = [['js/core/bank.js', 'bankCore']].map(([f, as]) => {
  const src = inline(f).replace(/\uFFFD/g, '\\uFFFD'); // a lost-character mark in a comment, kept as text
  return `// ---- ${f} (as ${as}) ----\nconst ${as} = (() => {\n${src.split('\n').map((l) => '  ' + l).join('\n')}\n  return { ${named[f.split('/').pop()].join(', ')} };\n})();`;
}).join('\n');
// Everything is built into one scope: a name declared twice would quietly use the wrong one
// (two functions) or fail to load (two consts), so stop here instead.
{
  const seen = new Map();
  for (const [, name] of (core + '\n' + boxed + '\n' + read('prototype/proto.js')).matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)) seen.set(name, (seen.get(name) || 0) + 1);
  const twice = [...seen].filter(([, n]) => n > 1).map(([k]) => k);
  if (twice.length) throw new Error('Declared twice in the prototype: ' + twice.join(', '));
}
const theme = read('theme.css').replace(/@font-face[^\n]*\n/g, '');
const css = read('prototype/proto.css');
const app = read('prototype/proto.js');

const page = `<title>Lifehack Prototype</title>
<meta name="claude:search" content="A clickable phone app prototype with sample data: a daily planner for work hours, bills and money, health, Bible study and quizzes, and church services. Tap through its screens, tiles and forms as on a phone. Also called a mockup or demo of a personal organizer app.">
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
${boxed}
${app}
})();
</script>
`;
writeFileSync(new URL('prototype/artifact.html', root), page);
writeFileSync(new URL('prototype/index.html', root), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n</head>\n<body>\n${page}</body>\n</html>\n`);
console.log('built prototype/index.html and prototype/artifact.html');
