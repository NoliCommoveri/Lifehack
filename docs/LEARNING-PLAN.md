# Bible study, part 2: knowledge checks, progress, review time and history (plan, Dec 12)

Jen's asks (Dec 12), after Mom tried the sample Esther quiz ("Esther Class 1 knowledge check" on claude.ai). Phase 16 in the roadmap (`PROPOSED-FIXES.md`). It builds on `BIBLE-STUDY-PLAN.md` (B1 to B5, all built). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Nothing here may work only on Mom's phone (rule 1b): Jen's phone can open, take and print everything the same way. Jen's standing rules hold: nothing feels required, nothing nags, no data loss, tiles rather than long pages.

Jen OK'd the plan on Dec 12, taking Claude's recommendation on each open question (the list at the end). **Q1 built Dec 12 (version 0.64.0)**; see "Q1 as built" after the sessions table. Q2 is next; its build plan is "Q2 build plan" after that.

## What she'll be able to do

**Knowledge checks**
- After she marks an FI class watched, be offered a **knowledge check** of 10 questions on it, and **Not now** is fine. She can take it again any time, with different questions each time.
- Take a **course quiz** of about 30 questions covering the whole course, 2 from each class. A course of more than 15 classes gets a **mid-course quiz** and an **end-of-course quiz**, each covering only its own classes.
- Make a **refresher review** from any classes she has ever finished, in any mix: across courses, a whole course, or a few classes.
- Every question is tap to answer: **Choose one** or **Choose all that apply**, in the four stages she liked (Remember, Understand, Connect, Think deeper). There's no typing.
- See every quiz she has taken, with its date and score, and **print** them: just the scores, or the whole quizzes with her answers.

**Watching part of a class or sermon**
- Mark a sermon or FI class as **started**, type how long the video is, then record which minute she stopped at each time. She sees how far she is: "45% · stopped at 27 min of 61 min".
- **Next up** shows the one she's partway through first, with **Where did I stop?** and **I finished it**.

**Review time**
- Log time spent **reviewing** a class, sermon or study she has finished or started: going over her notes, writing in her Bible, rereading the verses. She logs how long it took and what she did. It never marks any new chapters.

**History**
- Open any chapter, book, class or sermon and see **every date**: each time she studied it, watched it again, reviewed it, or took its knowledge check. Not just the first time or the latest.
- **Watch it again** on a class or sermon she has already finished, keeping both dates.

---

## 1. Questions: where they come from

### Jen sends transcripts, Claude writes the questions

1. Jen uploads a class transcript (the PDF from FI Online) in a message to Claude, as she did with Esther Class 1. She can send several at once, or a whole course.
2. Claude reads it and writes that class's **question bank**: 25 to 30 questions, every one about something the class actually covers. Claude may look online at what other studies of the book bring out, but only to choose among topics the class covered. Nothing comes in from outside the class.
3. The questions are saved in a file Jen can read on GitHub (`docs/quizzes/<course>.md`, one section per class), so she or Mom can check them before merging. A tool (`tools/build-quiz.mjs`, like `tools/build-fi.mjs`) builds the app's copy (`public/js/quiz/<course>.js`).
4. Jen merges the pull request. Those classes now have knowledge checks. There's nothing else to do: no database change, no setting.

**The transcripts are never saved** in the repo or the app. They are FI's material, shown only to signed-in students. Only the questions Claude writes are kept, with short Bible quotes and the teacher's main points in plain words.

**The video's length comes free.** A transcript ends with the class's last timestamp (Esther Class 1 ends at [1:00:44]), so Claude adds each class's length to FI's list at the same time. Section 4 then fills in "How long is the video?" for her.

**Names.** The questions call the instructor what Mom calls him (Dr. Levy). Claude asks Jen once per instructor if it isn't clear.

### What a class's bank holds

About 27 questions, spread over the four stages:

| Stage | About | What it asks |
| --- | --- | --- |
| 1. Remember | 8 | Facts from the class: names, places, dates, words ("What does Pur mean?") |
| 2. Understand | 7 | Why something matters, in the class's own reasoning ("The drinking was not compulsory. What does that show?") |
| 3. Connect | 6 | Links the class made to other scripture or to history ("The same word is used of which other person?") |
| 4. Think deeper | 6 | The teacher's arguments and the lessons he drew ("Why does Dr. Levy doubt that tradition?") |

- About a third of the questions are **Choose all that apply** (3 to 5 choices, at least 2 of them right). The rest are **Choose one** (4 choices).
- Each question has its Bible reference and a one-line **why** shown after she answers, as in the sample.
- **Representative questions:** in each class, Claude marks 4 questions that sum up the class best (at least one from stages 1 and 2 and one from stages 3 and 4). Course quizzes draw 2 of the 4 each time, so a retake isn't the same quiz (Jen, Dec 12).
- There's no "all of the above" or "none of the above", because the choices are shuffled every time she takes it.
- Every question has an id that never changes or gets reused (`esther-1-07`). Fixing a typo keeps the id. Her history keeps its own copy of each question as she saw it (section 3), so a later fix never changes an old quiz.

### Courses with no questions yet

A class with no bank simply shows no knowledge check. Nothing says "missing" or "coming soon" on her pages. Jen can see which classes have questions on the course list in `docs/quizzes/`.

Sermons don't get quizzes for now (Jen, Dec 12). The same banks and screens would work for a sermon if Jen ever sends sermon transcripts.

---

## 2. Taking a quiz

### Knowledge check (one class, 10 questions)

- **Offered after she finishes a class.** When she saves an FI class as watched (I watched it, Check it and save, Log, or I finished it from section 4) and that class has a bank, the note after saving says: **Watched Esther, class 1. Would you like a knowledge check? 10 questions.** with **Start it** and **Not now**. **Not now** just closes the note; it never comes back as a reminder.
- **Any time after.** The class's row on its course page and the entry's page have **Knowledge check** (with "Last: 9 of 10 on 12/10/2026" once she has taken it). It's also on the Quizzes page (below).
- **Which 10.** 3 from Remember, 3 from Understand, 2 from Connect and 2 from Think deeper, in that order, so it builds the way the sample did. Questions she has seen least recently come first, so a retake mostly asks new ones until she has seen the whole bank.

### Course quiz

- **About 30 questions: 2 from each class** (from its 4 representative questions), in stage order. The questions from different classes are mixed together within each stage.
- **15 classes or fewer:** one **Course quiz**.
- **More than 15 classes:** split into parts of no more than 15 classes each, as even as possible. Each part covers only its own classes:
  - 16 to 30 classes: **Mid-course quiz** (the first half) and **End-of-course quiz** (the second half). Genesis (19 classes): classes 1–10 and 11–19.
  - 31 to 45 classes: three parts. FI has two such courses (the Gospels, 38 classes, and the General Epistles, 33), so they get three parts (Jen, Dec 12). Gospels: classes 1–13, 14–26 and 27–38.
  - FI's other long courses: Acts (27) and Romans (21) get mid and end quizzes.
- **Short courses.** 2 per class makes a short quiz (Ruth has 3 classes, Esther 4), so a course quiz is never fewer than 10 questions. It's topped up from the classes' other questions. A one-class course (Philemon) has only its knowledge check.
- **When it's offered:** on the course page once she has finished every class it covers. The note after saving the last one offers it: **That finishes Genesis 1–10. Would you like the mid-course quiz? 20 questions.** It isn't offered before then (Jen, Dec 12): a refresher review covers any classes she has finished so far. Once offered, it stays on the course page for her to take again any time.
- If some of its classes have no bank yet, it uses the ones that do and says so under the button: "Classes 3 and 4 don't have questions yet."

### Refresher review (her own mix)

- **Refresher review** on the Quizzes page opens **Pick classes**: her finished FI classes that have questions, grouped by course as strips (the tiles rule). Each strip has **Whole course**, and opens to its classes, each with a checkbox and the day she finished it. A search box finds a course or a book.
- **How many questions?** **10 · 20 · 30** (20 starts picked), shown with how many classes are picked ("12 classes picked").
- The questions are spread evenly over the classes she picked, representative ones first, then the rest, and put in stage order.
- **Start** begins it. The mix isn't saved as a preset (Jen, Dec 12): the quiz is saved in her history with the classes it covered, and **Take it again** on it asks new questions from the same classes.

### On the quiz screen (as the sample, approved Dec 12)

- The four-stage bar at the top, "3 of 10" in the header, the stage chip, and **Choose one** or **Choose all that apply** beside it.
- **Choose one:** tapping an answer shows right or wrong at once, with the why.
- **Choose all that apply:** tapping ticks boxes, then **Check my answer**. Each choice shows ✓ or ✗, and right ones she missed say "(missed)".
- **Scoring:** a right answer counts 1. A "choose all" with some right and none wrong counts ½ (Jen, Dec 12, as in the sample), and the results say so.
- **Results:** "8½ of 10", a bar for each stage, **To look at again** (the questions she missed, each with its verse), **Try it again**, and **Done**.
- Big type and 56 px buttons, the app's colors, as everywhere.

### Saved as she goes (no data loss)

- Each answer is saved the moment she taps it. A phone call, Android closing Lifehack, or the back arrow loses nothing.
- Leaving partway, the Quizzes page and the class's row show **Pick up where you left off: Esther class 1 · 4 of 10 answered**, with **Keep going** and **Throw it away** (with Undo).
- An unfinished quiz is never counted in scores and never nags.

---

## 3. Quizzes page, history and print

**Quizzes** is a new tile on Bible study (the tiles rule: the front page stays as it is, with one more tile). It shows "3 taken" or "Check what you've learned". The page:

1. **Pick up where you left off** (only when one is unfinished).
2. **Ready for you:** knowledge checks for classes she finished but hasn't checked yet, newest first (the latest 3, then "4 more"), and any course quiz she has unlocked but not taken. It's an offer, never a count of what's "overdue".
3. **Refresher review** (button).
4. **My quizzes:** every finished quiz, newest first: "Esther, class 1 · Knowledge check · 9 of 10 · 12/10/2026". Tapping one opens it as she took it: each question, what she picked, the right answer and the why, with **Take it again** (new questions, same classes) and **Remove this** (with Undo). A search box finds a course or a book.
5. **Print** (button).

**On a class:** its row on the course page shows "Knowledge check: 9 of 10 on 12/10/2026 · 3 times". The class's own page lists every try with its date (section 6).

**Print** opens **Print my quizzes**:
- **What to print:** **Scores only** · **Whole quizzes**.
- **Which quizzes:** all, or chosen courses (chips), and **From** / **To** dates (both optional), as on Print my study.
- **Scores only:** a table: date, quiz (course, class or part), score, and the score in each stage. Then a line for each course: tries, the first score and the latest.
- **Whole quizzes:** each quiz on its own pages, with its date and score at the top. Each question shows its stage, the choices, ✓ beside the right ones, "Her answer" marked, and the why.
- Black on white with the app's teal, page numbers, dates as 12/10/2026, never a question split across pages. It opens on Android's print screen, which prints it or saves it as a PDF.

### Records

Table `quiz`, encrypted and synced like everything else, one record per quiz she starts (merged across two phones, as `study` is):

```
{ kind: 'class' | 'course' | 'review',
  course: 'esther', classes: [1],            // what it covered
  part: { from: 1, to: 10 } | null,          // a mid- or end-of-course quiz
  started: '2026-12-10T…', finished: '2026-12-10' | null,
  items: [{ id: 'esther-1-07', stage: 1, q, ref, o: [...], a: [2], why,   // her own copy, shuffled as she saw it
            picked: [2] | null, score: 1 | 0.5 | 0 | null }],
  score: 8.5, of: 10 }
```

- `items` keep their own copy of each question, so a quiz from two years ago reads and prints exactly as she took it.
- Items merge by id (`core/merge.js` already merges lists of things with ids). Two phones answering the same unfinished quiz both keep their answers.
- No database migration: it's ordinary encrypted records.

---

## 4. Watching part of a class or sermon

### Starting

- The sermon and FI class form's toggle gets a third chip: **I watched it · I've started · Planned**.
- A planned entry (and Next up) gets **I'm starting it** beside I watched it.
- Picking **I've started** shows two boxes:
  - **How long is the video?** Hours and minutes ("1 hr 1 min"). For an FI class whose length Claude got from its transcript, it's already filled in and she can change it. A sermon starts empty.
  - **Where did you stop?** Minutes (she can type 27, or 1:05 for an hour and 5 minutes), and **When?** (today, or an earlier day; never later).
- **Save** keeps it as **Started**: off My plan, on Next up, with no Watched on date yet.

### Each time she watches more

- **Where did I stop?** (on Next up, the entry, and the class's row on the course page) asks the minute and the day, and saves it as a **sitting**.
- She sees "Started · 45% · stopped at 27 min of 61 min" on the entry, its row and Next up. The percentage is the furthest minute she has reached over the video's length, rounded, never over 100%.
- A minute at or past the end (within a minute) asks **Did you finish it?** with **Yes, I watched it all** (Watched on that day) and **Not yet**.
- **I finished it** marks it watched at any point and asks **When?**, just like I watched it. Then the knowledge check is offered (section 2).
- The entry's page lists the sittings: "12/08/2026 to 15 min · 12/10/2026 to 27 min". Each sitting can be changed or removed (with Undo).

### Next up

- A started entry comes first on Next up, before her plan: **Keep watching: Esther, class 2 · 45% · from 27 min**, with **Where did I stop?** and **I finished it**.
- More than one started: the one she watched most recently. The rest show on My plan, above her planned ones, under **Started**.
- Today's bar says "Keep watching: Esther, class 2 (45%)".

### Chapters

A started class's chapters **don't count as studied until she finishes it** (Jen, Dec 12). The entry shows its verses with "When you finish it, these count as studied."

### Records

The `study` entry gets `status: 'started'`, `len` (the video's length in minutes) and `sittings: [{ id, day, to }]`. Sittings merge by id, so a sitting saved on each phone keeps both. **Watched on** stays empty until she finishes.

**A code check comes with this:** several pages treat "not planned" as done (for example the counts on Bible study's tiles and Studied in). Each of those checks becomes "done" in the same session, so a started class never counts as watched. Until Jen's phone has updated, it would show a started class as watched; it doesn't change the record.

---

## 5. Review time

### Logging it

- **Log review time** on the page of any sermon, FI class or independent study she has **finished or started**, and on a class's row on its course page.
- On Bible study's front page, a smaller **Log review time** button under the two Log buttons asks **What did you review?**: her recent sermons and classes first (the last 5 finished or started), then a search. It sits inside the same card, not as a new card.
- The sheet asks:
  - **When?** Today, or an earlier day.
  - **How long?** Chips: **15 min · 30 min · 45 min · 1 hr**, or **Another time** (hours and minutes).
  - **What did you do?** (as many as she likes, all optional): **Went over my notes** · **Wrote in my Bible** · **Reread the verses** · **Looked up other verses** · **Other** (her own words).
  - **Note** (optional).
  - **Save** ("Saved 30 min of review." with Undo).
- It never marks chapters, never moves the next chapter, and never changes the entry's dates.

### Where it shows

- **The entry's page:** "Reviewed 3 times · 1 hr 40 min", with each review listed (day, time, what she did) and **Change** or **Remove** (with Undo).
- **The entry's row** in My study, Sermons and FI classes: "Reviewed 3 times".
- **Progress:** **Time reviewing** this month and this year, and the total.
- **The printed booklet** (Print my study): each entry's line gets "Reviewed 12/02/2026, 12/09/2026 (1 hr 40 min)".

### Records

Table `studyReview`, one record per review: `{ entry: '<study id>', day, mins, did: ['notes', 'bible', 'reread', 'other'], other: 'her words', note }`. Each review is its own record, so two phones never fight over one.

**Removing an entry** takes its reviews and quizzes with it, and its one Undo brings them all back. The question says so first: "This has 3 reviews and 2 knowledge checks. They'll go too."

---

## 6. History: every date

### Watch it again

- A finished sermon or class gets **Watch it again**. It makes a new entry copied from the old one (kind, title, class, speaker, verses), as **Planned**, **I've started** or **I watched it** (with When?). The old entry and its date stay as they were.
- Counts count each class once: "Exodus · 4 of 19 watched" doesn't go up for a second watch, and chapters aren't counted twice.
- A second watch doesn't move **Next chapter** (Jen, Dec 12), so re-watching Exodus class 4 doesn't suggest Exodus 10.

### Where she sees the dates

- **A class** (its row on the course page, and FI classes): "Watched 11/24/2026 · again 12/10/2026 · reviewed twice · knowledge check 9 of 10". Tapping it opens **This class**: every watch (with its sittings), every review and every knowledge check, oldest first, each with its date, each opening to change it.
- **A sermon:** its page shows the same list.
- **A book** (Books → the book): **Studied in** becomes **History**. At the top: "First studied 03/12/2026 · Last 12/10/2026 · 6 times". Then every entry and review that covers the book, newest first, with its date. Earlier study (marked before Bible study had dates) shows as "Marked before, no date".
- **A chapter:** tapping a studied chapter on the book's grid opens its verses, as now, plus a short line under them: "Studied 03/12/2026 (sermon "Songs of Ascent") · 11/24/2026 (Exodus class 4) · reviewed 12/02/2026", with **All dates** when there are more than 3.
- **A course** (its FI page): the first and last day she watched any of its classes, and its quizzes with dates.

This is all worked out from the entries, reviews and quizzes she already has. Nothing new is saved for it.

---

## 7. Screens and links

| Page | Opened from | Back arrow goes to |
| --- | --- | --- |
| Quizzes (new tile) | Bible study | Bible study |
| A quiz (taking it) | Start it (after saving a class), Knowledge check, a course quiz, Refresher review, Keep going | where she started it |
| Results | the last question | the same as the quiz |
| Pick classes (refresher) | Refresher review | Quizzes |
| One quiz from history | My quizzes, a class's history | where she tapped it |
| Print my quizzes, then the printout | Print on Quizzes | Quizzes, then Print my quizzes |
| This class (its history) | a class row on a course page, FI classes, an entry | where she tapped it |
| Where did I stop? (a sheet) | Next up, a started entry, a class row | closes in place |
| Log review time (a sheet) | an entry, a class row, Bible study | closes in place |

---

## 8. Sessions

| Session | She'll be able to | Notes |
| --- | --- | --- |
| **Q1** | Take a 10-question **knowledge check** after finishing an FI class (offered once, Not now is fine) and again any time from the class or the Quizzes tile; pick up an unfinished one; see every quiz she's taken. | Prototype first. `quiz` table; `tools/build-quiz.mjs`; the Esther banks (Class 1 from the sample's 12 questions, grown to about 27; classes 2 to 4 once Jen sends their transcripts); video lengths into FI's list. |
| **Q2** | Take **course quizzes** (mid and end for courses over 15 classes) and a **refresher review** of any classes she picks. | Prototype first. Needs Q1. |
| **Q3** | **Print** her quizzes: scores only or whole quizzes, by course and dates. | Prototype first. Like the Bible study booklet (B5). |
| **L1** | Mark a sermon or class **started**, record where she stopped, see the percentage, and keep watching from Next up. | Prototype first. `status: 'started'`, sittings; the "not planned means done" checks fixed. |
| **L2** | Log **review time** with what she did, and see it on the entry, Progress and the booklet. | Prototype first. `studyReview` table. |
| **L3** | See **every date** on a chapter, book, class and sermon, and **watch a class again**. | Prototype first. Worked out when drawn, never written. |

**Q1 as built (Dec 12, version 0.64.0).** As sections 1 to 3, with these choices made while building (tell Claude to change any):
- Esther class 1 has 27 questions (8, 7, 6 and 6 by stage; 9 of them Choose all that apply), the 12 Mom tried in the sample among them. Classes 2 to 4 follow when Jen sends their transcripts.
- The pages are shared by the app and the prototype (`screens/quizview.js`, `core/quiz.js`), like Bible study's. A course's questions (`js/quiz/<course>.js`) download the first time a quiz on it opens and are then kept for offline; the short list of which classes have questions comes with the app.
- **Quizzes** is the last tile on Bible study ("Check what you've learned", then "3 taken").
- The offer shows on the page she goes back to after saving (Bible study, My plan, My study, FI classes or the course's page), not when adding several at once or with Log whole course completed. Any other page drops it.
- **Removing a class keeps its quizzes** (no data loss): they're about the class, not that one entry, and stay in My quizzes. (Section 5's "removing an entry takes its quizzes with it" is dropped for quizzes.)
- **Refresher review** and **Print** aren't on the Quizzes page yet; they come with Q2 and Q3. The video lengths from the transcripts go into FI's list with L1, where they're first used.
- The activity list names one as "knowledge check Esther, class 1", and a few answers in a row are one line.

### Q2 build plan (Dec 12, waiting on Jen's go-ahead)

**What Mom gets:** course quizzes (one per course, or mid and end, or three parts) and a refresher review of any finished classes she picks. Version 0.65.0. Sections 2 and 3 above are the spec; this is how it's built, and what Jen is asked first (at the end).

**First, Esther's other classes.** Only Esther class 1 has questions today, and a course quiz drawn from one class is just its knowledge check again. Before or during Q2, Jen sends the transcripts for **Esther classes 2, 3 and 4** in a message to Claude; Claude writes their banks (about 27 questions each, 4 marked `rep`) into `docs/quizzes/esther.md` in the same pull request. Q2 can be built without them, but Mom wouldn't see a course quiz until they come.

**Order of work (prototype first, rule 3):**

1. **The rules, in `core/quiz.js`** (plain functions, shared by the app and the prototype, tested first):
   - `partsOf(total)`: 15 classes or fewer → one part; more → `ceil(total / 15)` parts, as even as possible, earlier parts taking the extra class (Genesis 19 → 1–10, 11–19; Gospels 38 → 1–13, 14–26, 27–38; General Epistles 33 → 1–11, 12–22, 23–33).
   - `partName`: one part → **Course quiz**; two → **Mid-course quiz** and **End-of-course quiz**; three → **Part 1 quiz**, **Part 2 quiz**, **End-of-course quiz** (question 2 below).
   - `pickCourse(bank, classes, seen)`: 2 of each class's 4 `rep` questions, the ones she saw least recently first; topped up to 10 from the classes' other questions when the course is short (Ruth, Esther); stage order, classes mixed within a stage; each question shuffled as she sees it (`itemOf`, already built).
   - `pickReview(banks, picked, size, seen)`: 10, 20 or 30 spread evenly over the picked classes (the remainder to the ones she saw least recently), `rep` questions first, then the rest; with more classes than questions, one each from the classes she was quizzed on least recently. Stage order.
   - `watchedInCourse(entries, course)`: which classes of a course she has finished, **whether or not they have questions**, so a part unlocks only when every class in it is watched.
   - `unlockedParts(entries, quizzes, index)`: parts whose classes are all watched and at least 2 of them have questions (question 1). Feeds **Ready for you** and the offer.
   - `quizName` and `quizKind` grow: "Esther · Course quiz", "Genesis, classes 1–10 · Mid-course quiz", "Refresher review · Esther, Ruth (6 classes)" (more than 3 courses: "… and 2 more").
   - Records follow section 3: `kind: 'course'` with `classes` and `part: { from, to, of }`; `kind: 'review'` with `covers: [{ course, title, classes: [..] }]` (a refresher can mix courses). Old class quizzes read unchanged. Still no migration.

2. **The index learns each course's size.** `tools/build-quiz.mjs` adds `total` (the course's class count, from FI's list) to `QUIZ_INDEX`, so parts are worked out without loading FI's whole list. `tests/quiz.test.js` checks it stays in step.

3. **Screens, in `screens/quizview.js`** (one file, used by both the app and the prototype, as Q1):
   - **The course page** (FI classes → a course) gets a **Course quizzes** card under the course's top card, **only once a part is unlocked**: each unlocked part's button with its size ("Mid-course quiz · 20 questions") and her latest score; a part whose classes lack questions says "Classes 3 and 4 don't have questions yet." Locked parts aren't shown at all (nothing to nag).
   - **The offer after saving** the last class of a part: one note, **Watched Genesis, class 10. That finishes Genesis 1–10.** with **Knowledge check** (when the class has questions), **Mid-course quiz** and **Not now** (question 3). Same rules as Q1's offer: once, on the page she goes back to, gone on any other page.
   - **Quizzes page:** **Ready for you** adds unlocked course quizzes she hasn't taken; **Refresher review** button under it (only when she has finished at least one class with questions); **My quizzes** rows name each kind.
   - **Pick classes** (new page, `studyQuizPick`, back to Quizzes): a search box; one strip per course of her finished classes with questions, newest course first, each with **Whole course** and a count ("2 of 4 picked"); tapping the strip opens its classes, each a checkbox with the day she finished it; **How many questions? 10 · 20 · 30** (20 picked) with "6 classes picked"; **Start** (greyed until a class is picked). The picks live only on the screen (not saved as a preset, Jen's answer 7).
   - **The quiz, results and past quiz** pages take their header from the kind ("Course quiz", "Mid-course quiz", "Refresher review") instead of always "Knowledge check"; results' line says "You know this course well" for a course or review. **Take it again** on a course quiz or refresher asks new questions from the same classes.
   - A class row's knowledge-check line is unchanged; course scores show only on the Course quizzes card and in My quizzes.

4. **The prototype** picks all of this up through the shared files; its sample data gets Esther classes 1–4 watched (so the Course quiz card and offer show) and one finished refresher in My quizzes. Rebuild with `build.mjs`, click through, republish "Lifehack Prototype".

5. **Tests:** `tests/quiz.test.js` for every rule above (parts for 1, 4, 15, 16, 19, 27, 33, 38 classes; picks never repeat a question, always stage order, prefer least-seen, top up short courses; unlock needs every class watched; names; old records still read); screen tests for the card, the offer, Pick classes and the kind headers; merge of a course quiz across two phones. Then `tools/side-by-side.cjs` steps for every screen touched (course page with the card, the offer, Quizzes with a course quiz ready, Pick classes with a course open, a course quiz mid-way, its results, a past refresher), run only when Jen asks for the pull request (rule 3, Dec 2).

6. **Docs:** README's "What works now" and "Still to come", the roadmap line in `PROPOSED-FIXES.md`, and "Q2 as built" here.

**Not in Q2:** printing (Q3), and course quizzes for sermons (Jen's answer 6).

**Questions for Jen (Claude's recommendation first):**

1. **A course quiz needs at least 2 of its classes to have questions.** With only 1, it would be that class's knowledge check again, so it waits. *(Recommended.)* Or: offer it as soon as the classes are watched, using whatever questions there are.
2. **Names for three-part courses** (the Gospels, the General Epistles): **Part 1 quiz · Part 2 quiz · End-of-course quiz**. *(Recommended.)* Or: **First third · Second third · Last third**.
3. **The offer after the last class of a part:** one note with both **Knowledge check** and **Mid-course quiz** buttons, plus Not now. *(Recommended: she picks, nothing is offered twice.)* Or: offer only the course quiz.
4. **Esther classes 2–4:** send their transcripts now, so Q2 lands with a real Esther course quiz.

Adding questions for more classes isn't a session of its own: whenever Jen sends transcripts, Claude writes their banks in that session's pull request.

**Order (Jen, Dec 12):** Q1, Q2, Q3, then L1, L2, L3, because Mom has seen the sample and Jen is already sending transcripts.

No database migration in any of these: everything is encrypted records, and the questions ship with the app. Nothing for Jen to do but send transcripts and merge each pull request.

---

## Jen's answers (Dec 12: "plan your recommendations")

Jen took Claude's recommendation on each question:

1. ~~Order.~~ Quizzes first: Q1, Q2, Q3, then L1, L2, L3.
2. ~~Course quiz before the end.~~ Offered only once she has finished every class it covers. A refresher review covers the classes she has finished so far.
3. ~~Representative questions.~~ 4 marked per class, 2 drawn each time, so a retaken course quiz varies.
4. ~~Courses over 30 classes.~~ Three parts of at most 15 classes (the Gospels and the General Epistles).
5. ~~Half credit.~~ Yes: ½ for a "choose all" with some right and none wrong.
6. ~~Sermons.~~ FI classes only for now.
7. ~~Saved refresher mixes.~~ No. **Take it again** on a past refresher covers it.
8. ~~Started classes' chapters.~~ They count as studied only when she finishes.
9. ~~Watching again.~~ A re-watch leaves Next chapter where it is.
10. ~~Scores on rows.~~ Her latest score on rows; her best on the class's own page.
