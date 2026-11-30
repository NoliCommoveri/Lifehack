# Bible study: sermons, FI classes and her own study (plan, Nov 30)

Jen's asks (Nov 30), planned here, not built yet. Phase 11 in the roadmap (`PROPOSED-FIXES.md`, Fix 14). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold everywhere: nothing feels required (every question has a No thanks), every "done" date can be set to an earlier day, and everything she sees can be changed or removed.

## What she'll be able to do

- Record each **sermon** she watched: title, speaker, congregation, the day it was given, the day she watched it, a note, and the books or chapters it covered.
- Record each **FI class** (Foundation Institute): the class title, the session number (one class can be several videos), the instructor, the day it was given, the day she watched it, a note, and the books or chapters.
- Record her **own study**: an optional topic, a note, the books or chapters and the day.
- **Plan** sermons and classes she means to watch, in her own order. The first one is **Next up** on Bible study and on Today's bar, with **I watched it**.
- **Correct anything** later: the dates, the speaker, the congregation, the chapters, or remove an entry.
- **Add several at once** when she's catching up on a stack of past classes.
- **Print** her study, laid out by sections of the Bible, choosing Planned, Completed or Both.

---

## 1. Three kinds of study

Every chapter she marks belongs to an entry. There are three kinds, plus one for what was already there:

| Kind | What it asks (all optional except the kind) |
| --- | --- |
| **Sermon** | Title · Speaker · Congregation · Given on (the day it was recorded) · Watched on · Books and chapters · Note |
| **FI class** | Class title · Session (a number; "Session 3 of 8" if she types the total) · Instructor · Given on · Watched on · Books and chapters · Note |
| **My own study** | Topic · Studied on · Books and chapters · Note |
| **Earlier study** | Made by the app, never added by her: the chapters she marked before this was built, or by tapping a chapter on its own (see 4) |

- **Watched on** (or **Studied on**) is the "done" date. It starts on today, can't be later than today, and can be any earlier day. A planned entry has no Watched on yet.
- **Given on** is the day the sermon or class was recorded, which can be years earlier. It is shown, printed and searchable, and never used to mark chapters.
- The FI class's instructor is picked from the same list of ministers as sermon speakers (section 2), but the class form and its rows never show a congregation.
- An FI class with several sessions is one entry per session. Entries with the same class title are grouped together on her list and on the print: "Fundamentals of Belief, sessions 1 to 4".

### Books and chapters

**Add books or chapters** opens a picker with the Old Testament and New Testament toggle she already knows. She taps a book, then:
- **Whole book**, or
- taps its chapters on the chapter grid (the same grid as today).

She can add more than one book. The entry shows them as "Ruth 1–4 · Matthew 5–7".

Chapters are the smallest unit; there are no verses.

### Records

Table `study`, encrypted and synced like everything else, one record per entry, so two phones never fight over one list:

```
{ kind: 'sermon' | 'fi' | 'own' | 'earlier',
  status: 'planned' | 'done',
  title, course (FI class title), session, sessions (optional total),
  topic (own study),
  speaker: { id, name } (the id from her list; the name kept too, so the entry still reads right if the person is removed),
  cong: id | null (sermons only),
  given: date | null, done: date | null,
  passages: [{ book, chapters: [1, 2, …] }],
  note, order (planned entries only: her order), quick: true (made by a quick tap) }
```

**Which chapters are studied** is now worked out: the chapters of every done entry, added together. The `bible-<book>` records from Phase 6 become the Earlier study entries (section 4), so nothing she has marked is lost or has to be moved.

---

## 2. Ministers and congregations

### The list Lifehack starts with

Claude builds the list from COGWA's congregation directory (cogwa.org) and ships it with the app, as public data that's the same for everyone (`core/cogwa.js`). It holds:

- **Congregations**: each one has its city and state kept apart, `{ id, city, state, country }`, like Akron, OH or West Palm Beach, FL. Countries other than the US keep their country and a region instead of a state.
- **People**: `{ id, name, role, congs: [ids] }`. A pastor usually has several congregations, so each person keeps a list. The pastor of a congregation is the person with role Pastor whose list holds it.

Claude refreshes the list from the directory now and then (a session task, written in README's "Still to come"), so a pastor who moves shows up right. Her own additions and changes are never overwritten by a refresh.

Elders and deacons aren't in the public directory; she adds them as she meets them.

### Her own additions

Table `people` (encrypted, synced): the people she adds, and her changes to ones from the list, by the same id. Table `congs`: congregations she adds. Hers win over the shipped list.

### Picking a speaker on a sermon

1. **Congregation**: she starts typing ("akr…") and the list narrows by city or state as she types: "Akron, OH", "Akron, OH area (Canton)". Tapping one fills in **Speaker** with that congregation's pastor.
2. **Speaker**: already filled in, and she can change it. Typing narrows her whole list of people by name, with each person's congregations under the name.
3. A name that isn't on the list shows **Add "Jon Smith"**. Tapping it opens a small sheet:
   - **He's a…** Elder · Deacon · Minister · Other (chips; Other lets her type a word, like "Evangelist"). Pastor is a choice too. She can skip it.
   - **Congregations (if you know them)**: the same as-you-type box, as many as she likes, each with an ✕ to take it off. "Don't know" is fine.
   - A congregation that isn't on the list: **Add "Rome, GA"** takes a city and a state (the state from a list).
   - **Save** adds him to her list and puts him on the entry.
4. Her own speakers and congregations sort first in the lists once she's used them.

An FI class's **Instructor** is the same box without the congregation step.

### Changing the list

More → Bible study → **Speakers** lists everyone, hers and COGWA's, by name, with a search. Tapping one shows their role, their congregations and the sermons and classes she has from them, with **Change** (name, role, congregations) and, for people she added, **Remove** (entries keep the name they were saved with). The same page has a **Congregations** toggle to add or fix a congregation.

Keeping city and state apart means later we can show things like "You've heard speakers from 26 states" or "Every sermon from Akron, OH" without changing what's saved.

---

## 3. Planning and Next up

### Her plan

Bible study gets a **My plan** card: her planned entries in order, each with ↑ ↓ to move it and a tap to open it. **+ Plan a sermon or class** adds one, with the same form as a done one, but with no Watched on.

### Next up

- On Bible study, the top card shows the first planned entry: **Next up: "The Book of Ruth" · Sermon · Mr. Jon Smith**, with the chapters it covers, and **I watched it**.
- **I watched it** asks **When?** (today, already picked, or an earlier day) and saves. The entry moves to her done list and its chapters are marked. Undo is there.
- Under it, smaller: **Or mark your own study: I studied Psalm 24**, the one-tap next chapter she has now (it becomes her own study; section 4).
- With nothing planned, the card is the one she has today: **I studied Psalm 24**.
- **Today's bar** says "Next up: The Book of Ruth (sermon)" when she has a plan, and "Last studied Psalm 23" as now when she doesn't.

### Working out the next chapter

The app's rule stays: the chapter after the last one she studied, skipping chapters already done, and Revelation goes back to Genesis. "Last studied" now means the latest Watched on or Studied on of any done entry. The prototype's own copy of this rule doesn't skip done chapters; session B1 makes it use the app's rule (`core/bible.js`) so they can't drift.

---

## 4. Quick taps, earlier marks and merging

- **"I studied Psalm 24"** and tapping a chapter on a book's grid both save as **My own study** for that day. Taps on the same day go into the same entry ("My own study · Mon 11/30 · Psalm 24, 25"), so a morning of taps is one entry, not ten. She can open it later and add a topic or note, or change its day.
- **Mark entire book** saves the whole book as one own-study entry for today; she can change the day.
- **Chapters she marked before** this is built stay marked, as **Earlier study** (one entry per book, from the Phase 6 records, with the day she last marked a chapter in it).
- **Merging (Jen, Nov 30).** When she saves a done sermon, class or own study that covers chapters already in an Earlier study or quick-tap entry, those chapters move into the new entry and take its date. An Earlier study or quick-tap entry left with no chapters goes away. Anything she doesn't enter that way stays as Earlier study. A sermon or class never takes chapters from another sermon or class; a chapter can belong to two of those.
- **Unmarking a chapter on the grid:**
  - If it's only in Earlier study or a quick-tap entry, it's unmarked, with Undo (as now).
  - If a sermon, class or own study with a topic or note covers it, it asks: **Psalm 24 is part of "Songs of Ascent" (sermon, 3/12/2026).** **Open it** · **Take Psalm 24 off it** · **No thanks**.
- **Clear book** works as now, and asks the same way first if a sermon or class covers any of the book.

---

## 5. Her history, and changing anything

Bible study gets a **My study** button (beside the book list) that opens her done entries, newest Watched on first:

- Toggle at the top: **All · Sermons · FI classes · My own · Earlier**.
- Each row: the kind's icon, the title (or topic, or "Psalm 24, 25"), the speaker, the chapters and the day watched: "Watched Mon 11/30 · Given 3/12/2026".
- Search by title, speaker, congregation, book or note.
- Tapping a row opens it with **Change** and **Remove** (Undo). Change opens the same form with everything filled in: either date, the speaker, the congregation, the chapters, the note. Changing the chapters or the day updates what's marked straight away.
- **Move back to my plan** on a done entry (it watched the wrong one).
- On a book's page, under its chapter grid: **Studied in** lists the entries that covered that book, each tappable.

---

## 6. Several at once

**+ Add several** (on My study and on My plan) opens a sheet with rows, starting with three, and **+ Another row**:

- At the top: **These are…** **Done** (each row gets a Watched on) or **Planned** (in this order).
- Each row: the kind (Sermon · FI class · Own), the title, the speaker (or instructor), the congregation (sermons), Given on, Watched on, and **Chapters**. The speaker box works exactly like the single form (section 2), including **Add "…"**.
- **Same as the row above** copies the kind, the class title, the instructor and the next session number, so session 1 to 8 of one class is quick: she changes only the chapters and the day.
- An empty row is skipped. One **Save** adds them all, merging chapters as in section 4, and shows "Added 6 entries" with Undo for all of them.

---

## 7. The print

**Print** on Bible study first asks **What would you like to print?** **Completed** · **Planned** · **Both**, then (optional) **From** and **To** dates, then opens the page Android prints or saves as a PDF (as the visit history and My Collection do).

It is laid out like a small booklet, not a list:

- **Cover block**: "My Bible Study", the dates covered, and a few totals: chapters studied of 1,189, books finished, sermons, FI classes, speakers heard, and states they came from.
- **One section per part of the Bible**, each with a heading band:
  - Old Testament: **The Law** (Genesis to Deuteronomy), **History** (Joshua to Esther), **Poetry and Wisdom** (Job to Song of Solomon), **Major Prophets** (Isaiah to Daniel), **Minor Prophets** (Hosea to Malachi).
  - New Testament: **The Gospels** (Matthew to John), **Acts**, **Paul's Letters** (Romans to Philemon), **The General Letters** (Hebrews to Jude), **Revelation**.
  - The New Testament starts on a new page.
- **Each book that has anything**: its name, "12 of 50 chapters", and a row of small squares, one per chapter, filled for studied (and outlined in a second shade for planned, when printing Both). Under it, the entries that covered it, in order: 🎤 sermon, 🎓 class, 📖 own study, as "Ruth 1–4 · "The Book of Ruth" · Mr. Jon Smith, Akron, OH · given 3/12/2026 · watched 11/30/2026", with the note in smaller type. Planned entries are marked **Planned**.
- Books with nothing are left out of Completed and Planned, and shown as one quiet line per section ("Not yet: Nahum, Habakkuk") on Both.
- **Last page**: the FI classes grouped by class (sessions in order), and the speakers she's heard, with their congregations and how many times.
- Print styles: no app chrome, black on white with one accent colour, sections never split a book across pages, page numbers.

---

## 8. Sessions

| Session | She'll be able to | Notes |
| --- | --- | --- |
| **B1** | Pick from the COGWA list of ministers and congregations (typing narrows it, the pastor fills in), add her own with a label and any number of congregations, and record a done sermon, FI class or her own study with both dates, chapters and a note. Quick taps save as her own study; earlier marks show as Earlier study. | `core/cogwa.js` built from the directory; `study`, `people`, `congs` tables; the prototype's next-chapter rule switched to the app's |
| **B2** | Plan sermons and classes in order, see **Next up** with **I watched it** (any earlier day), see My study, change or remove anything, and have chapters merge from earlier marks. Today's bar shows Next up. | Merging and "Studied in" on a book's page |
| **B3** | Add several sermons or classes at once, with "Same as the row above". | |
| **B4** | Print her study as a booklet by sections of the Bible: Completed, Planned or Both, with dates. | |

No database migration is needed: everything is encrypted records like the rest of her information, and the ministers list ships with the app. Nothing for Jen to do but merge each pull request.

## Open questions for Jen

1. **Bible order on the print.** The sections above use the usual order (Law, History, Poetry, Prophets…). COGWA often teaches the original order (the Law, the Prophets, the Writings, with the General Letters before Paul's). Which should the print use?
2. **Speaker titles.** COGWA writes "Mr. Smith". Should the speaker show as "Mr. Jon Smith", or just "Jon Smith"?
