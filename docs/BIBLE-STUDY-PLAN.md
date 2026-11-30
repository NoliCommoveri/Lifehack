# Bible study: sermons, FI classes and her own study (plan, Nov 30)

Jen's asks (Nov 30). **Session B1 built Nov 30 (version 0.31.0), B2 built Nov 30 (version 0.32.0)**; B3 and B4 planned. Phase 11 in the roadmap (`PROPOSED-FIXES.md`, Fix 14). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold everywhere: nothing feels required (every question has a No thanks), every "done" date can be set to an earlier day, and everything she sees can be changed or removed.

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
  speaker: { id, title, first, last } (the id from her list; the name kept too, so the entry still reads right if the speaker is removed or a list refresh drops him),
  cong: { id, city, state, country } | null (sermons only; kept whole for the same reason, so removing a congregation or a refresh never blanks an entry),
  given: date | null, done: date | null,
  passages: [{ book, chapters: [1, 2, …] }],
  note, order (planned entries only: her order), quick: true (made by a quick tap) }
```

**Which chapters are studied** is now worked out: the chapters of every done entry, added together, plus the chapters still in the Phase 6 `bible-<book>` records.

**Earlier study is read, never copied (no data loss).** The `bible-<book>` records stay exactly where they are and are shown as one Earlier study entry per book. Nothing is converted or rewritten when B1 ships, so two phones can't each make a copy, and nothing she marked can be dropped in a move. Unmarking an Earlier chapter, or merging it into a sermon (section 4), takes that chapter out of its `bible-<book>` record; the record itself is never deleted, only emptied. New taps after B1 save as `study` entries, never as `bible-<book>`.

**Two phones changing the same entry (no data loss).** A quick-tap entry gathers a whole day's taps, so Jen's phone and Mom's can both add to it at once. `study` and `bible` join `speakers` on the merged list (`core/merge.js`, as bills are): chapters are merged book by book against the version each phone started from, so a chapter added on one phone and a chapter taken off on the other are both kept, and any other field changed on only one phone is kept. Only a field both phones changed differently falls back to the later edit.

**"Last studied"** is the done entry with the latest Watched on or Studied on; on the same day, the one saved last. A sermon backfilled to March never moves today's next chapter.

---

## 2. Speakers and congregations

### The list Lifehack starts with

Claude builds the list from COGWA's congregation directory (cogwa.org) and ships it with the app, as public data that's the same for everyone (`core/cogwa.js`). It holds:

- **Congregations**: each one has its city and state kept apart, `{ id, city, state, country }`, like Akron, OH or West Palm Beach, FL. Countries other than the US keep their country and a region instead of a state.
- **Speakers**: `{ id, title: 'Mr.', first, last, congs: [{ id, role }], role }` (the last `role` only for a speaker with no congregation).

**Speakers and congregations are many to many (Jen, Nov 30).** A minister usually serves several congregations, and one congregation has several speakers: its minister, sometimes an associate minister, and elders and deacons. So the role belongs to the link, not the person: each speaker's `congs` lists each congregation with his role there (Minister, Associate minister, Elder, Deacon, or her own word). "Speakers at Akron, OH" is everyone whose list holds Akron; its minister is the one whose role there is Minister.

**Minister, not pastor (Jen, Nov 30).** The two words mean the same here, so Lifehack only ever says **Minister**. The directory's "Pastor" is saved as Minister.

What the directory gives (checked Nov 30): 227 congregations and 78 ministers (the directory calls them pastors), one per congregation. 150 of them have no state field, so city and state are read from the name ("Bedford, Pennsylvania" → Bedford, PA), and places abroad give only a city ("Abuja"), so their country is added by hand. The directory lists ministers' phone numbers; the shipped list leaves them out (name, role and congregations only).

Claude refreshes the list from the directory now and then (a session task, written in README's "Still to come"), so a minister who moves shows up right. Her own additions and changes are never overwritten by a refresh.

Elders and deacons aren't in the public directory; she adds them as she meets them.

**Names (Jen, Nov 30).** A speaker shows as **Mr. First Last** everywhere ("Mr. Jon Smith"). The title is kept on its own, so she can change it for anyone. Typing in any speaker box matches the start of the first name or the last name: "jon" and "smi" both find Mr. Jon Smith.

### Her own additions

Table `speakers` (encrypted, synced): the speakers she adds, and her changes to ones from the list, by the same id. Table `congs`: congregations she adds. Hers win over the shipped list.

### Picking a speaker on a sermon

She can start with either box (Jen, Nov 30).

**Congregation first**
1. **Congregation**: she starts typing ("akr…") and the list narrows by city or state as she types: "Akron, OH". Tapping one fills in **Speaker** with that congregation's minister.
2. **Speaker**: already filled in, and she can change it. Tapping the box first lists that congregation's other speakers (associate minister, elders, deacons, each with his role), then everyone else as she types. With two ministers (or none), nothing is filled in and the congregation's speakers are listed for her to pick.

**Speaker first**
1. **Speaker**: she types a first or last name and the list narrows, each speaker with his congregations under the name: "Mr. Jon Smith · Akron, OH · Canton, OH".
2. Tapping one asks **Which congregation?** with his congregations as chips and **Another one** (the as-you-type box) and **Not sure** (no congregation is fine). With only one congregation it is filled in, and she can change it. With none, the Congregation box stays empty for her to fill or leave.

**Either way**
3. A name that isn't on the list shows **Add "Jon Smith"**. Tapping it opens a small sheet:
   - **Congregations (if you know them)**: the same as-you-type box, as many as she likes, each with an ✕ to take it off. "Don't know" is fine. The congregation on the sermon she's recording is already there.
   - **He's a…** for each congregation: Minister · Associate minister · Elder · Deacon · Other (chips; Other lets her type a word, like "Evangelist"). She can skip it. With no congregation, the role is kept on its own.
   - A congregation that isn't on the list: **Add "Rome, GA"** takes a city and a state (the state from a list).
   - She types the name as First Last; the title starts as Mr. and she can change it.
   - **Save** adds him to her list and puts him on the entry.
4. Her own speakers and congregations sort first in the lists once she's used them.

An FI class's **Instructor** is the same box without the congregation step.

### Changing the list

More → Bible study → **Speakers** lists everyone, hers and COGWA's, by name, with a search. Tapping one shows their congregations with the role at each and the sermons and classes she has from them, with **Change** (title, first and last name, his congregations and his role at each) and, for speakers she added, **Remove** (entries keep the name they were saved with). The same page has a **Congregations** toggle to add or fix a congregation, where tapping one lists all its speakers with their roles; removing one she added leaves entries showing the city and state they were saved with.

Keeping city and state apart means later we can show things like "You've heard speakers from 26 states" or "Every sermon from Akron, OH" without changing what's saved.

---

## 3. Planning and Next up

### Her plan

Bible study gets a **My plan** card: her planned entries in order, each with ↑ ↓ to move it and a tap to open it. **+ Plan a sermon or class** adds one, with the same form as a done one, but with no Watched on.

### Next up

- On Bible study, the top card shows the first planned entry: **Next up: "The Book of Ruth" · Sermon · Mr. Jon Smith**, with the chapters it covers, and **I watched it**.
- **I watched it** asks **When?** (today, already picked, or an earlier day) and saves. The entry moves to her done list and its chapters are marked. Undo is there.
- **As built (B2):** Next up is its own card above **Log today's study** (the two Log buttons from B1 stay as they are; there's no one-tap "I studied Psalm 24"), with **I watched it**, which opens **When?** (a date box on today, Save and Not now), and **My plan · 2 planned**. With nothing planned, one strip under the Log card: **My plan**, "Plan sermons and classes to watch next".
- **Today's bar** says "Next up: The Book of Ruth (sermon)" when she has a plan, and "Last studied Psalm 23" as now when she doesn't.

### Working out the next chapter

The app's rule stays: the chapter after the last one she studied, skipping chapters already done, and Revelation goes back to Genesis. "Last studied" now means the latest Watched on or Studied on of any done entry. The prototype's own copy of this rule doesn't skip done chapters; session B1 makes it use the app's rule (`core/bible.js`) so they can't drift.

---

## 4. Quick taps, earlier marks and merging

- **"I studied Psalm 24"** and tapping a chapter on a book's grid both save as **My own study** for that day. Taps on the same day go into the same entry ("My own study · Mon 11/30 · Psalm 24, 25"), so a morning of taps is one entry, not ten. She can open it later and add a topic or note, or change its day.
- **Mark entire book** saves the whole book as one own-study entry for today; she can change the day.
- **Chapters she marked before** this is built stay marked, as **Earlier study** (one entry per book, from the Phase 6 records, with the day she last marked a chapter in it).
- **Merging (Jen, Nov 30).** When she saves a done sermon, class or own study that covers chapters already in an Earlier study or quick-tap entry, those chapters move into the new entry and take its date. A quick-tap entry left with no chapters goes away only if it has no topic or note; one with a topic or note stays, so nothing she typed is lost. An Earlier study book left with no chapters stops showing; its `bible-<book>` record is emptied, never deleted. Anything she doesn't enter that way stays as Earlier study. A sermon or class never takes chapters from another sermon or class; a chapter can belong to two of those.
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
| **B1** (built, 0.31.0) | Pick from the COGWA list of speakers and congregations, starting with either (a congregation fills in its minister; a speaker asks which congregation), shown as Mr. First Last and found by first or last name, add her own with a label and any number of congregations, and record a done sermon, FI class or her own study with both dates, chapters and a note. Quick taps save as her own study; earlier marks show as Earlier study. | Prototype first. `core/cogwa.js` built from the directory (states read from names, no phone numbers); `study`, `speakers`, `congs` tables; `study`, `bible` and `speakers` on the merged list; Earlier study read from the Phase 6 records, never copied; Activity wording for the new tables; the prototype's next-chapter rule switched to the app's (`build.mjs` adds `core/bible.js`, and the prototype's own `BOOKS` and `nextChapter` are deleted) |
| **B2** (built, 0.32.0) | Plan sermons and classes in order, see **Next up** with **I watched it** (any earlier day), see My study, change or remove anything, and have chapters merge from earlier marks. Today's bar shows Next up. | Merging and "Studied in" on a book's page |
| **B3** | Add several sermons or classes at once, with "Same as the row above". | |
| **B4** | Print her study as a booklet by sections of the Bible: Completed, Planned or Both, with dates. | |

**B1 as built, with Jen's changes (Nov 30).** *Tiles, never a long page:* Bible study opens with **Log FI class or sermon** and **Log independent study**, one under the other (the one-tap "I studied Psalm 24" is gone: everything is one of the three kinds; Log independent study starts with the next chapter already picked), then tiles: **Books** (the parts of the Bible as strips, a part's books as tiles), **My study**, **Speakers**, **Progress**, and at the bottom **Sermons** and **FI classes** (Jen: her watched sermons, and her classes grouped by class with their sessions; section 5's My study filters come as these tiles). "My own study" is called **Independent study** everywhere. The chapter picker on the form is its own page; Given on and the note fold under **Add a note or the day it was given**. Speakers and Congregations list only the ones she has used or added until she types. A page with more than one section that doesn't read in about 1.5 phone screens is split this way (Jen's rule).
Also as built: The pages and taps live in one file both the app and the prototype use (`public/js/screens/studyview.js`), so they can't drift; the app keeps her records (`screens/study.js`), the prototype keeps sample ones in memory. `prototype/build.mjs` now stops if a name is declared twice in the built prototype. Bible study shows **Recently recorded** (her last three, each opening to Change or Remove) so what she records is always reachable before B2's My study. The FI class form has no congregation. A name typed in small letters gets capitals ("jon smith" → Jon Smith). Thirteen directory places abroad whose country couldn't be confirmed show the city alone.

**B2 as built (Nov 30).** **My plan** is its own page (from Next up or the My plan strip): **+ Plan a sermon or class** (Sermon or FI class; the form has no Watched on), her planned entries with ↑ ↓, the first marked Next up. Tapping one opens Change (with Remove). A done sermon or class has **Move back to my plan** (it goes first). Merging (section 4) runs when she saves a done sermon, class or independent study with a topic or note, and on I watched it; the entry keeps what it took in (`merged`: where each chapter came from and its day), so **Remove**, taking a chapter off it, or Move back to my plan gives those chapters back to Earlier study or that day's taps (no data loss), and Undo puts everything back. My study's search (section 5) shows once there are more than three entries; My study and Sermons each keep their own. "Studied in" on a book's page was built in B1.

No database migration is needed: everything is encrypted records like the rest of her information, and the ministers list ships with the app. Nothing for Jen to do but merge each pull request.

## Open questions for Jen

1. **Bible order on the print.** The sections above use the usual order (Law, History, Poetry, Prophets…). COGWA often teaches the original order (the Law, the Prophets, the Writings, with the General Letters before Paul's). Which should the print use?
2. ~~Speaker titles.~~ Answered (Jen, Nov 30): Mr. First Last, found by first or last name (section 2).
