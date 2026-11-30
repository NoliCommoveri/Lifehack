// Bible study (Phase 6): which chapters she has studied, book by book, and what's next.
// One record per book she has started, so two phones marking different books never clash.
//
// bible 'bible-<slug>': { book, chapters: [1, 2, …], last: { ch, date, at } }
export const OT = [['Genesis', 50], ['Exodus', 40], ['Leviticus', 27], ['Numbers', 36], ['Deuteronomy', 34], ['Joshua', 24], ['Judges', 21], ['Ruth', 4], ['1 Samuel', 31], ['2 Samuel', 24], ['1 Kings', 22], ['2 Kings', 25], ['1 Chronicles', 29], ['2 Chronicles', 36], ['Ezra', 10], ['Nehemiah', 13], ['Esther', 10], ['Job', 42], ['Psalms', 150], ['Proverbs', 31], ['Ecclesiastes', 12], ['Song of Solomon', 8], ['Isaiah', 66], ['Jeremiah', 52], ['Lamentations', 5], ['Ezekiel', 48], ['Daniel', 12], ['Hosea', 14], ['Joel', 3], ['Amos', 9], ['Obadiah', 1], ['Jonah', 4], ['Micah', 7], ['Nahum', 3], ['Habakkuk', 3], ['Zephaniah', 3], ['Haggai', 2], ['Zechariah', 14], ['Malachi', 4]];
export const NT = [['Matthew', 28], ['Mark', 16], ['Luke', 24], ['John', 21], ['Acts', 28], ['Romans', 16], ['1 Corinthians', 16], ['2 Corinthians', 13], ['Galatians', 6], ['Ephesians', 6], ['Philippians', 4], ['Colossians', 4], ['1 Thessalonians', 5], ['2 Thessalonians', 3], ['1 Timothy', 6], ['2 Timothy', 4], ['Titus', 3], ['Philemon', 1], ['Hebrews', 13], ['James', 5], ['1 Peter', 5], ['2 Peter', 3], ['1 John', 5], ['2 John', 1], ['3 John', 1], ['Jude', 1], ['Revelation', 22]];
export const BOOKS = OT.concat(NT);
// The parts of the Bible, as Bible study's book list and the printed booklet group them.
export const SECTIONS = [
  ['law', 'The Law', 'Genesis', 'Deuteronomy'], ['history', 'History', 'Joshua', 'Esther'], ['poetry', 'Poetry and Wisdom', 'Job', 'Song of Solomon'],
  ['major', 'Major Prophets', 'Isaiah', 'Daniel'], ['minor', 'Minor Prophets', 'Hosea', 'Malachi'],
  ['gospels', 'The Gospels', 'Matthew', 'John'], ['acts', 'Acts', 'Acts', 'Acts'], ['paul', 'Paul’s Letters', 'Romans', 'Philemon'],
  ['general', 'The General Letters', 'Hebrews', 'Jude'], ['revelation', 'Revelation', 'Revelation', 'Revelation'],
].map(([id, name, from, to]) => {
  const all = OT.concat(NT), i = all.findIndex(([b]) => b === from), j = all.findIndex(([b]) => b === to);
  return { id, name, testament: i < OT.length ? 'ot' : 'nt', books: all.slice(i, j + 1) };
});
export const TOTAL_CHAPTERS = BOOKS.reduce((n, [, c]) => n + c, 0); // 1,189

export const bookId = (book) => 'bible-' + book.toLowerCase().replace(/[^a-z0-9]+/g, '-');
export const chapterName = (book, ch) => `${book === 'Psalms' ? 'Psalm' : book} ${ch}`;
export const chaptersOf = (book) => BOOKS.find(([b]) => b === book)?.[1] ?? 0;

// marks: { [book]: data } from the records.
export const doneIn = (marks, book) => (marks[book]?.chapters || []).length;
export const isDone = (marks, book) => doneIn(marks, book) >= chaptersOf(book);

// The chapter she studied most recently: { book, ch, date } or null.
export function lastStudied(marks) {
  let best = null;
  for (const m of Object.values(marks)) if (m?.last && (!best || m.last.at > best.at)) best = { book: m.book, ...m.last };
  return best ? { book: best.book, ch: best.ch, date: best.date } : null;
}

// What comes next: the chapter after the last one she studied, or the next book's first.
// Chapters already studied are skipped; Genesis 1 if she hasn't started.
export function nextChapter(marks) {
  const last = lastStudied(marks);
  let i = last ? BOOKS.findIndex(([b]) => b === last.book) : 0, ch = last ? last.ch + 1 : 1;
  for (let n = 0; n <= TOTAL_CHAPTERS; n++) {
    if (ch > BOOKS[i][1]) { i = (i + 1) % BOOKS.length; ch = 1; continue; }
    if (!(marks[BOOKS[i][0]]?.chapters || []).includes(ch)) return { book: BOOKS[i][0], ch };
    ch++;
  }
  return last ? { book: last.book, ch: last.ch } : { book: 'Genesis', ch: 1 }; // every chapter is studied
}

// Marks or unmarks chapters in one book's record. Returns the new record data.
export function setChapters(data, book, chs, on, date, at = Date.now()) {
  const max = chaptersOf(book);
  const set = new Set(data?.chapters || []);
  for (const c of chs) if (c >= 1 && c <= max) (on ? set.add(c) : set.delete(c));
  const chapters = [...set].sort((a, b) => a - b);
  let last = data?.last || null;
  if (on && chs.length) last = { ch: Math.max(...chs.filter((c) => c >= 1 && c <= max)), date, at };
  if (!on && last && !set.has(last.ch)) last = chapters.length ? { ch: chapters[chapters.length - 1], date: last.date, at: last.at } : null;
  return { book, chapters, last };
}

export function totals(marks) {
  const sum = (list) => list.reduce((n, [b]) => n + doneIn(marks, b), 0);
  return {
    books: BOOKS.filter(([b]) => isDone(marks, b)).length,
    chapters: sum(BOOKS), ot: sum(OT), nt: sum(NT),
    otAll: OT.reduce((n, [, c]) => n + c, 0), ntAll: NT.reduce((n, [, c]) => n + c, 0),
  };
}
