// Builds public/js/core/fi.js (Bible study B3): FI Online's courses and classes, each class with
// its verses, from docs/FI-ONLINE-CLASSES.md (gathered from Jen's screenshots). Claude runs this
// in its own session when the list grows; Jen never does. Usage: node tools/build-fi.mjs
// It stops, naming the line, if a verse range can't be read or runs past the end of a chapter.
import { readFileSync, writeFileSync } from 'node:fs';
import { BOOKS, chaptersOf, versesOf } from '../public/js/core/bible.js';
import { addChapters, setVerses, versesIn } from '../public/js/core/study.js';
import { SPEAKERS } from '../public/js/core/cogwa.js';

const root = new URL('../', import.meta.url);
const lines = readFileSync(new URL('docs/FI-ONLINE-CLASSES.md', root), 'utf8').split('\n');
const NAMES = BOOKS.map(([b]) => b).sort((a, b) => b.length - a.length);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function fail(n, why) { throw new Error(`docs/FI-ONLINE-CLASSES.md line ${n + 1}: ${why}`); }

// "Exodus 9:19–12:6; Leviticus 1:1–3", "Luke 1:5–25, 2:1–7", "Revelation 6–18" → passages.
function readVerses(cell, n) {
  let text = cell.replace(/^§[\d–-]+:\s*/, '').replace(/\([^)]*\)/g, '').trim();
  const sure = !/~|\?/.test(text);
  text = text.replace(/~/g, '');
  if (!text || /^none\b/i.test(text) || /^\?/.test(text)) return { passages: [], sure: true };
  let passages = [], book = null;
  for (const piece of text.split(';').map((x) => x.trim()).filter(Boolean)) {
    const name = NAMES.find((b) => piece.startsWith(b + ' ') || piece === b);
    let rest = piece;
    if (name) { book = name; rest = piece.slice(name.length).trim(); }
    if (!book) fail(n, `no book in "${piece}"`);
    for (const ref of rest.split(',').map((x) => x.trim()).filter(Boolean)) {
      const m = ref.match(/^(\d+)(?::(\d+|\?))?(?:[–-](\d+)(?::(\d+|\?))?)?$/);
      if (!m) fail(n, `can't read "${ref}" in ${book}`);
      const c1 = Number(m[1]);
      let v1 = m[2] && m[2] !== '?' ? Number(m[2]) : 1, c2, v2;
      if (m[3] == null) { c2 = c1; v2 = m[2] && m[2] !== '?' ? v1 : versesOf(book, c1); }
      else if (m[2] && m[4] == null) { c2 = c1; v2 = Number(m[3]); } // 1:5–25: verses of one chapter
      else { c2 = Number(m[3]); v2 = m[4] && m[4] !== '?' ? Number(m[4]) : versesOf(book, c2); }
      if (c2 < c1 || c2 > chaptersOf(book) || v1 > versesOf(book, c1) || v2 > versesOf(book, c2)) fail(n, `${book} ${ref} is past the end of a chapter or book`);
      for (let c = c1; c <= c2; c++) {
        const from = c === c1 ? v1 : 1, to = c === c2 ? v2 : versesOf(book, c);
        if (from === 1 && to === versesOf(book, c)) passages = addChapters(passages, book, [c]);
        else passages = setVerses(passages, book, c, [...versesIn(passages, book, c), ...Array.from({ length: to - from + 1 }, (_, i) => from + i)]);
      }
    }
  }
  return { passages, sure };
}

function instructor(name) {
  const [first, ...rest] = name.trim().split(' '), last = rest.join(' ');
  const s = SPEAKERS.find((x) => x.first === first && x.last === last);
  if (!s) throw new Error(`Instructor ${name} isn't on the speaker list (core/cogwa.js)`);
  return { id: s.id, title: s.title, first: s.first, last: s.last };
}

const courses = [];
let cur = null;
lines.forEach((line, n) => {
  const h = line.match(/^## (.+?) \(([^,]+?)(?: \(.*?\))?, .*\)$/);
  if (h && !/^Courses|^Still/.test(h[1])) {
    const title = h[1].replace(/, ".*"$/, '').trim();
    cur = { id: slug(title), title, instructor: instructor(h[2].replace(/ \(.*/, '')), classes: [] };
    courses.push(cur);
    return;
  }
  if (/^## /.test(line)) { cur = null; return; }
  const row = line.match(/^\| (\d+) \| (.*?) \| (.*?) \|\s*$/);
  if (!cur || !row) return;
  const { passages, sure } = readVerses(row[2], n);
  const about = row[3].replace(/\s*…\s*\(cut off\)/, '…').trim();
  cur.classes.push({ n: Number(row[1]), about, passages, ...(sure ? {} : { sure: false }) });
});

const total = courses.reduce((a, c) => a + c.classes.length, 0);
const out = `// FI Online's courses and classes (Bible study B3), built by tools/build-fi.mjs from
// docs/FI-ONLINE-CLASSES.md (Jen's screenshots, Nov 30). Don't edit by hand: change the doc and
// rebuild. ${courses.length} courses, ${total} classes. sure: false means the verses were worked out
// from the class's description, not given by FI, so she's asked to check them.
export const FI_COURSES = [
${courses.map((c) => '  ' + JSON.stringify(c)).join(',\n')},
];
`;
writeFileSync(new URL('public/js/core/fi.js', root), out);
console.log(`core/fi.js: ${courses.length} courses, ${total} classes, ${out.length} bytes`);
