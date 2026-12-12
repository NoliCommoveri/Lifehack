# Bible study: sermons, FI classes and her own study (plan, Nov 30)

Jen's asks (Nov 30). **Session B1 built Nov 30 (version 0.31.0; FI's instructors added to the speakers in 0.31.1); B2, and B3's verses, FI list and Plan the whole course, built Nov 30 (version 0.32.0)**; B4 built Nov 30 (version 0.33.0); B5 built Nov 30 (version 0.34.0); the last of B3 built Nov 30 (version 0.35.0); **Log whole course completed** added Nov 30 (version 0.36.0). Phase 11 in the roadmap (`PROPOSED-FIXES.md`, Fix 14). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold everywhere: nothing feels required (every question has a No thanks), every "done" date can be set to an earlier day, and everything she sees can be changed or removed.

## What she'll be able to do

- Record each **sermon** she watched: title, speaker, congregation, the day it was given, the day she watched it, a note, and the books or chapters it covered.
- Record each **FI class** (Foundation Institute): the class title, the session number (one class can be several videos), the instructor, the day it was given, the day she watched it, a note, and the books or chapters.
- Record her **independent study**: an optional topic, a note, the books or chapters and the day.
- **Plan** sermons and classes she means to watch, in her own order. The first one is **Next up** on Bible study and on Today's bar, with **I watched it**.
- **Correct anything** later: the dates, the speaker, the congregation, the chapters, or remove an entry.
- **Add several at once** when she's catching up on a stack of past classes.
- **Pick an FI class from FI's own list** and have the title, session, instructor and verses filled in, check and change anything, then log it or plan it (section 7a).
- Record **part of a chapter** by verse ("Exodus 9:19–12:6").
- **Print** her study, laid out by sections of the Bible, choosing Planned, Completed or Both.

---

## 1. Three kinds of study

Every chapter she marks belongs to an entry. There are three kinds, plus one for what was already there:

| Kind | What it asks (all optional except the kind) |
| --- | --- |
| **Sermon** | Title · Speaker · Congregation · Given on (the day it was recorded) · Watched on · Books and chapters · Note |
| **FI class** | Class title · Session (a number; "Session 3 of 8" if she types the total) · Instructor · Given on · Watched on · Books and chapters · Note |
| **Independent study** | Topic · Studied on · Books and chapters · Note |
| **Earlier study** | Made by the app, never added by her: the chapters she marked before this was built (see 4) |

- **Watched on** (or **Studied on**) is the "done" date. It starts on today, can't be later than today, and can be any earlier day. A planned entry has no Watched on yet.
- **Given on** is the day the sermon or class was recorded, which can be years earlier. It is shown, printed and searchable, and never used to mark chapters.
- The FI class's instructor is picked from the same list of ministers as sermon speakers (section 2), but the class form and its rows never show a congregation.
- An FI class with several sessions is one entry per session. Entries with the same class title are grouped together on her list and on the print: "Fundamentals of Belief, sessions 1 to 4".

### Books and chapters

**Add books or chapters** opens a picker with the Old Testament and New Testament toggle she already knows. She taps a book, then:
- **Whole book**, or
- taps its chapters on the chapter grid (the same grid as today).

She can add more than one book. The entry shows them as "Ruth 1–4 · Matthew 5–7".

Chapters are the smallest unit; there are no verses. **Jen (Nov 30): verse level is needed**, because FI classes start and end mid-chapter (Exodus 9:19–12:6). How it shows is open question 3; the verse counts are in `docs/bible-verse-counts.json` and the FI classes in `docs/FI-ONLINE-CLASSES.md`.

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

**Earlier study is read, never copied (no data loss).** The `bible-<book>` records stay exactly where they are and are shown as one Earlier study entry per book. Nothing is converted or rewritten when B1 ships, so two phones can't each make a copy, and nothing she marked can be dropped in a move. Unmarking an Earlier chapter takes that chapter out of its `bible-<book>` record; the record itself is never deleted, only emptied. Merging into a sermon (section 4) writes nothing. New taps after B1 save as `study` entries, never as `bible-<book>`.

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

*Rewritten in the B2 review (Nov 30) to fit B1 as built: tiles, never a long page; the two Log buttons stay; there is no one-tap "I studied Psalm 24".*

### Her plan

**My plan** is a tile on Bible study (first in the grid, "3 planned" or "Sermons and classes to watch"), opening its own page, never a list on the front page:

- Her planned entries in order, each a row (title, kind, speaker, chapters) that opens it, with ↑ and ↓ beside it to move it (56 px each).
- **+ Plan a sermon or class** at the top opens the same form as Log FI class or sermon, with **Planned** picked: no Watched on box.
- Empty: "Nothing planned. Plan a sermon or class you'd like to watch, and it shows as Next up." Planning is an offer, never asked for.

The form gets a two-chip toggle under Sermon · FI class: **I watched it** · **Planned**. Opening a planned entry shows the same form with **I watched it** as its main button, plus **Remove this** (Undo).

**Order (two phones).** `order` is a number between its neighbours' (moving one entry writes only that entry, never renumbers the rest), and two entries with the same order sort by when they were saved. Two phones moving entries at once can't lose one; at worst two swap.

### Next up

- On Bible study, Next up goes **inside the Log today's study card**, in place of its "Last:" line, never as a new card (the page is already 2 screens at large text): **Next up: "The Book of Ruth" · Sermon · Mr. Jon Smith**, with a small **I watched it** button. Tapping the words opens the entry (Change, Remove, move in My plan). The two Log buttons stay as they are below it.
- **I watched it** asks **When?** (today, already picked, or an earlier day; never later than today) with **Save** and **Not now**, then saves. The entry leaves My plan, its chapters count as studied, and Undo is offered.
- With nothing planned, the card is B1's: "Last: Hebrews 11" and the two Log buttons.
- **Today's bar** says "Next up: The Book of Ruth (sermon)" when she has a plan and "Last studied Psalm 23" when she doesn't, and opens Bible study either way. Next up is never a reminder or a nag: no push, no "overdue", no count of days.

### Working out the next chapter

The app's rule stays (`core/bible.js`, shared with the prototype since B1): the chapter after the last one she studied, skipping chapters already done, and Revelation goes back to Genesis. "Last studied" is the latest Watched on or Studied on of any done entry. Planned entries never count.

---

## 4. Quick taps, earlier marks and merging

- Tapping a chapter on a book's grid saves as **Independent study** for that day; taps on the same day go into one entry ("Independent study · Mon 11/30 · Psalm 24, 25"). **Log independent study** with no topic or note joins it too. She can open it later and add a topic or note, or change its day. (Built in B1.)
- **Mark entire book** saves the whole book into that day's entry; she can change the day. (Built in B1.)
- **Chapters she marked before** stay marked as **Earlier study**, read from the Phase 6 records. (Built in B1.)
- **Merging is worked out, never written (B2 review: no data loss).** When a done sermon, class or independent study with a topic or note covers a chapter that's also in Earlier study or a quick-tap entry, that chapter is *shown* under the sermon and not under Earlier study or the quick-tap entry. Nothing is moved, copied, emptied or deleted to do it. So:
  - Removing the sermon, moving it back to My plan, or taking a chapter off it shows the chapter back where it was, with its old day. A sermon can never take a chapter with it.
  - Two phones can't disagree about a move, because there isn't one.
  - A quick-tap entry with every chapter shown elsewhere and no topic or note is left out of lists; one with a topic or note always shows. An Earlier study book with every chapter shown elsewhere stops showing in the Earlier study strip.
  - A chapter takes the newest day of the entries that show it, for "Last studied"; a sermon backfilled to March never moves today's next chapter.
  - A sermon or class never hides chapters of another sermon or class; a chapter can belong to two of those.
  - *(This replaces "those chapters move into the new entry and take its date … its `bible-<book>` record is emptied": moving them meant a later Remove or Move back to my plan would leave them marked nowhere.)*
- **Unmarking a chapter on the grid** (built in B1): if it's only in Earlier study or a quick-tap entry, it's unmarked, with Undo. If an entry she typed in covers it, it asks: **Psalm 24 is part of "Songs of Ascent" (sermon, 3/12/2026).** **Open it** · **Take Psalm 24 off it** · **No thanks**. Unmarking takes it off every place that holds it, so it really is unmarked.
- **Clear book** works the same way.

---

## 5. Her history, and changing anything

Built in B1 as tiles: **My study** (everything, with Earlier study folded into one strip), **Sermons** and **FI classes** (grouped by class). B2 adds:

- **Search** at the top of My study, Sermons and FI classes: title, speaker, congregation, book or note. It narrows the list on the same page; no new page.
- Each row shows "Watched Mon 11/30 · Given 3/12/2026" (built).
- An entry opens with **Change** and **Remove this** (Undo) (built), and in B2 **Move back to my plan** (Undo) for a done sermon or class (it was the wrong one). It keeps the entry's chapters, speaker and note, and clears only Watched on.
- **Studied in** under a book's chapter grid lists the entries that cover that book (built); B2 makes it use section 4's rule, so Earlier study and quick-tap entries hidden under a sermon aren't listed twice.

### Screens and links (B2)

Every new page has a back arrow to the page she came from, and every row she can see opens to where she can change it.

| Page | Opened from | Back arrow goes to |
| --- | --- | --- |
| My plan (new) | the My plan tile | Bible study |
| A planned entry (the form) | a My plan row, the Next up words | where she tapped it (My plan or Bible study) |
| + Plan a sermon or class (the form) | My plan | My plan |
| When? (a sheet, not a page) | I watched it on Next up or on the form | closes in place |
| A book's chapters | Books, or an Earlier study tile on My study | where she tapped it (Books or My study); B1 always went back to Books |
| Bible study | Today's bar (with or without Next up) | Today |

Each place that opens the form (`sNew`, `sOpen`) passes the page to come back to, including the new `studyPlan`; Save, Remove, Cancel and I watched it all go back there.

---

## 6. Several at once (B4, reviewed Nov 30)

*Rewritten in the B4 review. The first draft was one sheet of rows, each row with every box (kind, title, speaker, congregation, Given on, Watched on, chapters), saved with one Save at the end. Three problems: (1) three rows of eight boxes is several phone screens at large text (tiles rule); (2) nothing was saved until the last Save, so if Android closed Lifehack while she switched apps to look up the next class, everything she had typed was gone (data loss); (3) each row needed its own copy of the speaker box, the Add a speaker sheet, the chapter picker and Pick from FI's list, which the single form already has. So each one is the ordinary form, saved as she goes.*

**+ Add several** is on My study, Sermons, FI classes (each one starts as watched) and My plan (each one starts as planned). It opens the **Add several** page:

- At the top: "Each one is saved as you go, so nothing is lost if you stop partway."
- Nothing added yet: **Add the first one** opens the usual form (Sermon or FI class, as the page she came from; I watched it or Planned, which she can change).
- Once she has added one: the ones added this time, newest first, each a row that opens to change it (the newest three; the rest fold into one strip, "4 more added"). Under them:
  - **Add the next one** (the main button): the form, **filled in from the one above**, with a note saying so and **Start blank instead**. It copies the kind, I watched it or Planned, and Watched on (the same day); for a sermon the speaker and congregation; for an FI class the class title, how many sessions and the instructor, with the **next session number**. If the one above was picked from FI's list, the next class is filled in from FI's list too, verses and summary included. The title, chapters, Given on and note start empty.
  - **Add a different one**: the form, blank.
  - **Done** goes back to the page she came from: "Added 6 to your study." (or "to your plan") with **Undo**, which takes all of them back.
- Saving the form goes back to the Add several page (a short "Saved." note, no Undo there; the row opens to Remove). Cancel on the form goes back too, saving nothing.

**No data loss.**
- Each one is saved the moment she taps Save, as its own record, exactly as the single form saves it. Stopping partway (a phone call, Android closing the app, the back arrow) loses nothing; only the "added this time" list is forgotten.
- **Undo** after Done takes back only what this sitting saved and nothing since: an entry changed afterwards (on this phone through its row, which counts as part of the sitting, or on another phone) is kept as it is, and the Undo note says "Kept 1 you changed since." A planned one goes to the end of My plan in the order she added them (`order` after the last), so nothing else in her plan is renumbered.
- No database change: they are ordinary `study` records.

| Page | Opened from | Back arrow goes to |
| --- | --- | --- |
| Add several | + Add several on My study, Sermons, FI classes, My plan | where she tapped it |
| The form (filled in from the one above, or blank) | Add the first one, Add the next one, Add a different one, a row on Add several | Add several |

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

## 7a. FI classes filled in for her, and verses (Jen, Nov 30)

Jen: "she can plan or log an FI class and get everything filled out, with the ability to review and update anything incorrect or missing before marking done", and "you will need verse level".

### FI's class list ships with the app

`docs/FI-ONLINE-CLASSES.md` holds FI Online's course list, gathered from Jen's screenshots (the site shows it only to signed-in students): 26 courses, about 400 classes, each with its instructor, its verses and a one-line summary. `tools/build-fi.mjs` turns it into `core/fi.js`, the same for everyone, like `core/cogwa.js`:

```
FI_COURSES = [{ id: 'exodus', title: 'Exodus', instructor: 'cogwa-…' | 'fi-david-johnson' | …,
  classes: [{ n: 5, about: 'The last three plagues; preparing for the Passover',
    passages: [{ book: 'Exodus', from: [9, 19], to: [12, 6] }], sure: true }] }]
```

- `sure: false` for the ranges marked "~" in the doc (worked out from the description, not given by FI). Background and topic classes have no passages.
- The instructors are on the speaker list: Mr. David Johnson, Mr. Jim Franks and Mr. Richard Thompson were added Nov 30 (version 0.31.1, no congregation, role Minister) beside Dr. Ralph Levy (Dr., Jen, Dec 12), Mr. Ken Giese, Mr. Joel Meeker and Mr. Doug Johnson, who come from the directory.
- About 60 KB, loaded only when she opens an FI class (the rest of the app doesn't wait for it), and kept offline like the rest of the app.
- Still to add when Jen sends them: Pastoral Epistles, Fundamental Beliefs, Modern Church History, and the few checks listed at the end of the doc. Claude adds them by rebuilding `core/fi.js`; nothing for Jen to do but merge.

### Logging or planning an FI class

1. **Log FI class or sermon** → **FI class** (or **+ Plan a sermon or class** → FI class). The form's first box is **Which class?** with **Pick from FI's list** and **Type it myself** (today's form). Nothing has to come from the list.
2. **Pick from FI's list** opens its own page (tiles rule): the courses as strips by part of the Bible (the same parts as Books), each with how many of its classes she has watched ("Exodus · 4 of 19"). Tapping one lists its classes, each one row: "Class 5 · Exodus 9:19–12:6 · The last three plagues", a ✓ on the ones she has watched and **Next** on the first one she hasn't. A search box finds a course by name or a book ("Romans", "Psalms").
3. Tapping a class fills in the form: class title, session and how many, instructor, the verses, and the summary as a starting note she can keep or clear. Watched on starts on today (or is empty when planning). At the top: **Filled in from FI's list. Check it and change anything that's wrong or missing.** A range FI didn't give says under it: **Worked out from the class description. Please check the verses.**
4. She changes anything she likes (every box stays editable, chapters and verses included) and taps **Save** (logged) or **Save to my plan** (planned).

**Plan a whole course** on a course's page puts all its classes she hasn't watched into My plan, in order, each filled in. One Undo takes them all back. It is offered, never asked.

### Reviewing before it's marked done

**I watched it**, on Next up or on a planned entry, doesn't save straight away. It opens **Check it and save**: the same form, filled in, with **When?** at the top (today, or an earlier day; never later) and **Save as watched** at the bottom. If anything is missing (no instructor, no verses on a class that has them, no session number), it is shown, not demanded: "No verses yet. Would you like to add them?" with **Add** and **No thanks**. Saving with gaps is fine.

Her entry keeps its own copy of everything. A later fix to FI's list never changes what she saved, and nothing she saved is lost. If a rebuilt list has different verses for a class she logged, that class's row on the course page shows "FI's list now says …" with **Use these verses** and **Keep mine**, once.

### Verses

A passage can now be part of a chapter:

```
passages: [{ book, chapters: [whole chapters], parts: [{ ch, from, to }] }]
```

- Old entries have no `parts` and read exactly as before: no copying, no conversion, nothing for two phones to fight over. `parts` merge across two phones like chapters (`core/merge.js`), so a part added on one phone and a part taken off on the other are both kept.
- `core/bible.js` gets the verse count of every chapter (`docs/bible-verse-counts.json`, KJV numbering, which FI uses: 1,189 chapters, 31,102 verses).
- **A chapter counts as studied** when one entry has it whole, or when her done entries' parts together cover every verse. A chapter with only some verses shows half-filled on the grid ("Exodus 9 · 17 of 35 verses") and doesn't count toward chapters studied until it's full. The next-chapter rule skips only full chapters.
- Shown as "Exodus 9:19–12:6"; a part that runs to the chapter's end and the whole chapters after it are joined into one range.
- **Picking verses (Jen, Nov 30, replacing From and To boxes):** on the chapter grid (a book's page in Books, and the picker on the form), tapping a chapter with nothing marks it whole (highlighted) and opens its verses **directly under the row that chapter is on**, every verse already highlighted. Tapping a verse takes it off or puts it back; **Every verse** and **Take Ruth 2 off** sit under the verses. Tapping a chapter that already has something just opens or closes its verses, so nothing is unmarked by a stray tap. A chapter with only some verses is half-filled. The grid packs densely (`grid-auto-flow: dense`), so the chapters after the tapped one fill out its row and the verses sit under that row at any text size.
- **Verses off a chapter marked before:** the Phase 6 record holds whole chapters, so taking a verse off one takes the chapter out of the record (emptied, never deleted) and keeps the other verses in a chapter-tap entry on the day the book was last marked. Undo puts it back.
- Unmarking and Clear book work on whole chapters as now. Unmarking a half-filled chapter asks the same way (**Open it** · **Take Exodus 9 off it** · **No thanks**).
- The print (B5) shows a half-filled square for a part-studied chapter, and the verses in each entry's line.

### Screens and links

| Page | Opened from | Back arrow goes to |
| --- | --- | --- |
| FI's class list (courses) | Pick from FI's list on the form | the form |
| A course's classes | a course strip; **Next: class 6** on the FI classes tile's course strip | FI's class list, or the FI classes page |
| Check it and save | I watched it (Next up, a planned entry) | where she tapped it |
| Only some verses | a book's page in the picker | that book's page |

---

## 8. Sessions

| Session | She'll be able to | Notes |
| --- | --- | --- |
| **B1** (built, 0.31.0) | Pick from the COGWA list of speakers and congregations, starting with either (a congregation fills in its minister; a speaker asks which congregation), shown as Mr. First Last and found by first or last name, add her own with a label and any number of congregations, and record a done sermon, FI class or her own study with both dates, chapters and a note. Quick taps save as her own study; earlier marks show as Earlier study. | Prototype first. `core/cogwa.js` built from the directory (states read from names, no phone numbers); `study`, `speakers`, `congs` tables; `study`, `bible` and `speakers` on the merged list; Earlier study read from the Phase 6 records, never copied; Activity wording for the new tables; the prototype's next-chapter rule switched to the app's (`build.mjs` adds `core/bible.js`, and the prototype's own `BOOKS` and `nextChapter` are deleted) |
| **B2** (built, 0.32.0) | Plan sermons and classes in order on the **My plan** tile, see **Next up** inside the Log card with **I watched it** (any earlier day), find anything in My study, Sermons and FI classes by typing, move a watched one back to her plan, and see earlier marks shown under a sermon that covers them. Today's bar shows Next up. | Prototype first. Merging is worked out when drawn, never written (section 4). `order` between neighbours. `studyPlan` and the back targets in the section 5 table. No database change. |
| **B3** (Jen, Nov 30; most built 0.32.0) | Pick an FI class from FI's list and have everything filled in (title, session, instructor, verses), check and change it, then log it or put it in her plan; **Plan a whole course**; **I watched it** opens **Check it and save**; record part of a chapter by verse, with part-studied chapters half-filled. | Prototype first. `core/fi.js` from `docs/FI-ONLINE-CLASSES.md` (`tools/build-fi.mjs`), loaded only on the FI pages; verse counts in `core/bible.js`; `parts` on passages, merged like chapters; old entries untouched. No database change. |
| **B4** (reviewed Nov 30) | Add several sermons or classes in a row, each filled in from the one above (the next session of a class, the next class from FI's list, the same speaker and congregation), each saved as she goes, with one Undo for all. | Prototype first. One new page (`studyBatch`) using the ordinary form; no rows of boxes (section 6 review). No database change. |
| **B5** (built, 0.34.0) | Print her study as a booklet by sections of the Bible: Completed, Planned or Both, with dates. | Prototype and app in one go (the pages are in `studyview.js`). `booklet()` in `core/study.js` works it out when drawn, never written. Two pages: `studyPrint` (the choice) and `studyBooklet`. No database change. |

**B1 as built, with Jen's changes (Nov 30).** *Tiles, never a long page:* Bible study opens with **Log FI class or sermon** and **Log independent study**, one under the other (the one-tap "I studied Psalm 24" is gone: everything is one of the three kinds; Log independent study starts with the next chapter already picked), then tiles: **Books** (the parts of the Bible as strips, a part's books as tiles), **My study**, **Speakers**, **Progress**, and at the bottom **Sermons** and **FI classes** (Jen: her watched sermons, and her classes grouped by class with their sessions; section 5's My study filters come as these tiles). "My own study" is called **Independent study** everywhere. The chapter picker on the form is its own page; Given on and the note fold under **Add a note or the day it was given**. Speakers and Congregations list only the ones she has used or added until she types. A page with more than one section that doesn't read in about 1.5 phone screens is split this way (Jen's rule).
Also as built: The pages and taps live in one file both the app and the prototype use (`public/js/screens/studyview.js`), so they can't drift; the app keeps her records (`screens/study.js`), the prototype keeps sample ones in memory. `prototype/build.mjs` now stops if a name is declared twice in the built prototype. The FI class form has no congregation. A name typed in small letters gets capitals ("jon smith" → Jon Smith). Thirteen directory places abroad whose country couldn't be confirmed show the city alone.

**B2 and B3 as built (Nov 30, version 0.32.0).** B2 as section 3 and the review say: My plan first in the tiles; Next up inside the Log card with **I watched it**; the form's **I watched it · Planned** toggle; ↑ ↓ writing only the moved entry (an order between its neighbours); merging worked out when drawn (`shownEntries`), never written; search on My study, Sermons and FI classes; Move back to my plan; back arrows as the section 5 table. From B3: verses (above), **FI's class list** (`core/fi.js`, built by `tools/build-fi.mjs` from `docs/FI-ONLINE-CLASSES.md`: 26 courses, 375 classes, every range checked against the verse counts), **Pick from FI's list** on the FI class form (fills in the class, session of how many, instructor, verses and the summary as a note, with the "Filled in from FI's list" and "Please check the verses" notes), **I watched it** opening **Check it and save** (When? at the top, what's missing shown, never demanded), and **Plan the whole course** (Jen, Nov 30: "plan a whole class at a time and all sessions within it go on in order") on each course's page and from **Plan a whole FI course** on My plan. A course's classes next to each other on My plan fold into one strip ("Exodus · 19 classes planned · sessions 1 to 19") that opens to them (tiles rule). FI's list (about 16 KB sent) and COGWA's ministers (about 7 KB) load only when a page needs them (Jen, Nov 30): FI's on its pages, COGWA's on the sermon and class forms and Speakers; Bible study, Books, My plan and Today never download them. The phone keeps each one after its first use (`sw.js`, like the photo readers). With no signal that first time, the page says so once, with **Try again**; saved entries keep the speaker's and congregation's names, so they read right either way. The last of B3 built Nov 30 (version 0.35.0): **"FI's list now says …"** and **"Next: class 6"** (below).

**The last of B3 as built (Nov 30, version 0.35.0).**
- A class picked from FI's list now remembers the verses FI's list gave when she picked it (`fi.v`). On the course's page, a class she watched or planned whose verses differ from FI's list *because the list changed* shows "FI's list now says **Exodus 9:19–12:6** for this class. Yours says Exodus 9:19–12:5." with **Use these verses** (with Undo) and **Keep mine** (remembered as `fi.kept`, so it isn't asked again unless the list changes again). Verses she changed herself are never asked about. Classes picked before 0.35.0 don't know what the list said, so a difference on one of those is asked about once. A helper's phone that's only looking isn't asked. Typed-in classes (not picked from the list) are never asked.
- **Next: class 6** sits under each course on the FI classes page when it's one of FI's courses (picked from the list, or typed with the same title) and she hasn't watched every class. "Next" is the first class she hasn't watched, as on the course's page. It opens that course; its back arrow goes to FI classes. FI's list now also loads for the FI classes page; until it has loaded (or with no signal the first time) the button simply isn't there.

**B5 as built (Nov 30, version 0.34.0).** As section 7, with these choices made while building (tell Claude to change any):
- **Print** is a tile on Bible study (tiles rule). It opens **Print my study**: three choices (Completed starts picked), and **Which days?** with From and To, both optional, hidden for Planned (planned entries have no day). **Show my booklet** opens the booklet with **Print or save as PDF** and **Change what's printed**.
- From and To are the Watched on / Studied on days; Given on never picks. Earlier study (chapters marked before B1) has no day of its own, so it is in only when there is no From day. From after To is turned round.
- Under each book, the entries oldest first, then her plan in order. Earlier study and quick taps show only what no sermon, class or typed study already shows (the same merging as My study). A whole book reads "Ruth 1–4". Dates print as 03/12/2026, as everywhere in the app.
- On Planned, the book line reads "5 of 50 chapters planned"; on Both, "12 of 50 chapters · 5 more planned". A part with no books in Completed or Planned is left out; on Both a part with nothing says "Not yet: all of Major Prophets".
- A sermon or class with no chapters still prints, under **No chapters given** after Revelation, so nothing is left off.
- Speakers on the last page: from her watched sermons and classes, most heard first; congregations only from sermons. "States they came from" counts the sermons' congregations' states (a country abroad counts as one).
- Page numbers ("Page 2") come from the print styles; Android's Chrome prints them. The squares and bands print in the app's teal even when her phone is in dark mode.

No database migration is needed: everything is encrypted records like the rest of her information, and the ministers list ships with the app. Nothing for Jen to do but merge each pull request.

## Open questions for Jen

1. ~~Bible order on the print.~~ Answered (Jen, Nov 30): the usual order (Law, History, Poetry and Wisdom, Major Prophets, Minor Prophets; Gospels, Acts, Paul's Letters, General Letters, Revelation), as section 7 has it.
2. ~~Speaker titles.~~ Answered (Jen, Nov 30): Mr. First Last, found by first or last name (section 2).
3. ~~Verses.~~ Answered (Jen, Nov 30): verse level is needed; planned in section 7a (session B3).
