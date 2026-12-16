# Bible study, part 2: knowledge checks, progress, review time and history (plan, Dec 12)

Jen's asks (Dec 12), after Mom tried the sample Esther quiz ("Esther Class 1 knowledge check" on claude.ai). Phase 16 in the roadmap (`PROPOSED-FIXES.md`). It builds on `BIBLE-STUDY-PLAN.md` (B1 to B5, all built). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Nothing here may work only on Mom's phone (rule 1b): Jen's phone can open, take and print everything the same way. Jen's standing rules hold: nothing feels required, nothing nags, no data loss, tiles rather than long pages.

Jen OK'd the plan on Dec 12, taking Claude's recommendation on each open question (the list at the end). **Q1 built Dec 12 (version 0.64.0), Q2 (version 0.65.0) Q3 (version 0.66.0), L1 (version 0.67.0), L2 (version 0.68.0) and L3 (version 0.69.0)**; see "Q1 as built" to "L3 as built" after the sessions table. Every session of this plan is built.

## What she'll be able to do

**Knowledge checks**
- After she marks an FI class watched, be offered a **knowledge check** of 10 questions on it, and **Not now** is fine. She can take it again any time, with different questions each time.
- Take a **course quiz** of about 30 questions covering the whole course, 2 from each class. A course of more than 15 classes gets a **mid-course quiz** and an **end-of-course quiz**, each covering only its own classes.
- Make a **refresher review** from any classes she has ever finished, in any mix: across courses, a whole course, or a few classes.
- Every question is tap to answer: **Choose one** or **Choose all that apply**, in the four stages she liked (Remember, Understand, Connect, Think deeper). There's no typing.
- See every quiz she has taken, with its date and score, and **print** them: just the scores, or the whole quizzes with her answers.
- **Do a quiz on paper** if she likes: print a blank quiz and its answer key as two separate printouts (each can be saved as its own PDF), then enter her answers later for a score, or not (Jen, Dec 12).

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

**The video's length comes free, and always comes with the questions** (Jen, Dec 12: "from now on"). A transcript ends with the class's last timestamp (Esther Class 1 ends at [1:00:44]). Claude writes it as a `Length: 1:00:44` line under the class's heading in `docs/quizzes/<course>.md`, and `tools/build-quiz.mjs` refuses a class without one, so no class gets questions without its length. The tool puts each length (in minutes) in `public/js/quiz/index.js`, and section 4 fills in "How long is the video?" from it. Esther's: 1:00:44, 50:27, 41:41 and 16:08.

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
| **Q3** | **Print** her quizzes: scores only or whole quizzes, by course and dates. **Do a quiz on paper:** print a blank quiz and its answer key as separate printouts, and enter her answers later if she likes. | Prototype first. Like the Bible study booklet (B5). Paper quizzes: Jen, Dec 12. |
| **L1** | Mark a sermon or class **started**, record where she stopped, see the percentage, and keep watching from Next up. | Prototype first. `status: 'started'`, sittings; the "not planned means done" checks fixed. |
| **L2** | Log **review time** with what she did, and see it on the entry, Progress and the booklet. | Prototype first. `studyReview` table. |
| **L3** | See **every date** on a chapter, book, class and sermon, and **watch a class again**. | Prototype first. Worked out when drawn, never written. |

**Q1 as built (Dec 12, version 0.64.0).** As sections 1 to 3, with these choices made while building (tell Claude to change any):
- Esther class 1 has 27 questions (8, 7, 6 and 6 by stage; 9 of them Choose all that apply), the 12 Mom tried in the sample among them. Classes 2 to 4 came from Jen's transcripts the same day (Q2's pull request): 27, 27 and 25 questions (class 4 is a 16-minute class on chapters 9 and 10), each with 4 representative.
- All 14 Deuteronomy classes came from Jen's transcripts on Dec 15: 27 questions each (8, 7, 6 and 6 by stage), 4 representative, with lengths 59:26, 1:05:46, 1:17:12, 47:48, 1:03:25, 1:10:05, 52:15, 55:28, 58:34, 1:01:47, 1:01:33, 49:11, 53:52 and 37:27. Class 3's transcript also confirmed its verses in FI's list (4:44 to 6:25); the others matched the list as it was. Its course quiz is one part (14 classes, 2 questions from each) and opens once she has watched all 14.
- All 15 Joshua and Judges classes (Mr. Ken Giese) came from Jen's transcripts on Dec 15: 26 to 28 questions each, 4 representative, 9 of them Choose all that apply, with lengths 48:20, 52:52, 50:25, 56:15, 50:24, 55:35, 57:50, 53:19, 55:34, 58:31, 56:39, 53:06, 55:14, 52:37 and 39:06. The transcripts show class 13 runs to Judges 18:6 and class 14 starts at 18:7; FI's list still says chapters 16–17 and 18–19. Its course quiz opens once she has watched all 15.
- All 19 Genesis classes (Dr. Ralph Levy) came from Jen's transcripts on Dec 15: 26 to 30 questions each (532 in all), 4 representative, all Choose one, with lengths 1:00:30, 56:52, 53:41, 1:13:30, 1:06:22, 1:03:39, 1:01:44, 1:09:11, 1:09:28, 1:02:12, 1:03:25, 1:08:11, 1:03:07, 52:42, 1:14:06, 1:07:45, 54:36, 1:06:51 and 43:39. Eight questions (classes 12, 18 and 19) give Dr. Levy's belief about which modern nations descend from which tribes, each starting "Dr. Levy's belief, not a statement in the Bible" (Jen, Dec 15); his links between Esau or Ishmael and peoples today are left out. The transcripts confirm FI's chapters for classes 5 to 16 and 19, but class 17 covers Genesis 43–45 (the list says 42–45) and class 18 covers 46–48 (the list says 45–48); FI's list is unchanged. Its course quiz opens once she has watched all 19.
- All 19 Exodus classes (Dr. Ralph Levy) came from Jen's transcripts on Dec 15: 15 to 31 questions each (522 in all), 4 representative, about a third Choose all that apply, with lengths 46:52, 49:50, 1:01:32, 41:46, 53:28, 1:00:55, 52:01, 15:54, 51:20, 49:48, 44:28, 59:36, 53:19, 44:40, 45:56, 49:50, 43:59, 46:35 and 37:00. Class 8 is a short class (the classroom watched a video for the rest of it), so it has 15 questions. Class 1's transcript gives its range as Exodus 1:1–8, so FI's list no longer marks it as a guess; the other classes match the list (class 9's transcript heading says Exodus 20:1–11, but the class covers chapters 17–19). Its mid-course quiz (classes 1–10) and end-of-course quiz (classes 11–19) open once she has watched their classes.
- All 3 Ruth classes (Dr. Ralph Levy) came from Jen's transcripts and class 1's two handouts (Outline of the Book of Ruth; Steps in the Harvesting Process) on Dec 15: 30, 30 and 28 questions (88 in all), 4 representative, 18 of them Choose all that apply, with lengths 44:30, 50:46 and 42:34. Handout questions name the handout in their Ref; the harvesting handout's questions sit in classes 2 and 3, where Dr. Levy goes through it. Two questions give Dr. Levy's own view (the Jubilee law and World War II; whether Boaz had married before), each starting "Dr. Levy's belief" or "Dr. Levy's reading, not a statement in the Bible". The transcripts match FI's list. Its course quiz (3 classes, so 10 questions spread over them) opens once she has watched all 3.
- All 8 Ezra-Nehemiah classes (Dr. Ralph Levy) came from Jen's transcripts and class 1's two handouts (Outline of Ezra-Nehemiah; Chronological Background) on Dec 15: 24 to 29 questions each (216 in all), 4 representative, 41 of them Choose all that apply, with lengths 46:00, 49:18, 46:58, 56:40, 43:45, 47:15, 41:43 and 32:04. Handout questions name the handout in their Ref. The transcripts match FI's list. Its course quiz (8 classes, 2 questions from each, 16 in all) opens once she has watched all 8.
- All 17 Jeremiah classes (Dr. Ralph Levy) came from Jen's transcripts and seven handouts on Dec 16: 20 to 30 questions each (449 in all), 4 representative, about a third Choose all that apply, with lengths 1:05:10, 1:06:44, 1:23:11, 1:05:00, 57:51, 1:05:27, 54:53, 1:19:07, 1:10:24, 1:12:30, 1:06:10, 1:04:28, 1:02:37, 56:20, 1:17:10, 1:13:27 and 34:42. Some questions draw on the handouts, with the handout named on the question's verse line: the outline, the last kings of Judah, and the prophets and rulers (class 1), Jeremiah's confessions and exile prophecies (classes 5 to 7 and 9), his prison experience (class 12), the chaotic fall of Judah (classes 13 and 14) and a possible chronological order of the book (classes 16 and 17). Class 8's transcript gives its range as Jeremiah 22–25, so FI's list no longer marks it as a guess; the other classes match the list. Class 17 is a short class, so it has 20 questions. Its mid-course quiz (classes 1–9) and end-of-course quiz (classes 10–17) open once she has watched their classes.
- The pages are shared by the app and the prototype (`screens/quizview.js`, `core/quiz.js`), like Bible study's. A course's questions (`js/quiz/<course>.js`) download the first time a quiz on it opens and are then kept for offline; the short list of which classes have questions comes with the app.
- **Quizzes** is the last tile on Bible study ("Check what you've learned", then "3 taken").
- The offer shows on the page she goes back to after saving (Bible study, My plan, My study, FI classes or the course's page), not when adding several at once or with Log whole course completed. Any other page drops it.
- **Removing a class keeps its quizzes** (no data loss): they're about the class, not that one entry, and stay in My quizzes. (Section 5's "removing an entry takes its quizzes with it" is dropped for quizzes.)
- **Refresher review** and **Print** aren't on the Quizzes page yet; they come with Q2 (built) and Q3. The video lengths from the transcripts go into FI's list with L1, where they're first used.
- The activity list names one as "knowledge check Esther, class 1", and a few answers in a row are one line.

### Q2 as built (Dec 12, version 0.65.0)

Jen said "Yes, build" on Dec 12, taking Claude's recommendation on each of the four questions. As sections 2 and 3, with these choices:

- **Parts:** 15 classes or fewer is one **Course quiz**; more split into parts of at most 15, as even as possible, the earlier parts taking the extra class. Two parts are **Mid-course quiz** and **End-of-course quiz**; three are **Part 1 quiz**, **Part 2 quiz** and **End-of-course quiz** (Genesis 1–10 and 11–19; Acts 1–14 and 15–27; the General Epistles 1–11, 12–22 and 23–33; the Gospels 1–13, 14–26 and 27–38). A one-class course (Philemon) has only its knowledge check.
- **When a part opens:** every class in it is watched (planned doesn't count) **and at least 2 of its classes have questions**. With only one it would be that class's knowledge check again. Jen sent the transcripts for Esther classes 2 to 4 the same day, so all four have questions and **Esther's course quiz** (10 questions, 2 or 3 from each class) opens once she has watched all four. The prototype's sample has all four watched.
- **The offer** after saving the last class of a part, the first time she watches it: one note, "Watched Esther, class 4. That finishes Esther. Would you like a quiz?", with **Knowledge check · 10 questions** (when the class has questions), **Course quiz · 10 questions** and **Not now**. Watching a class again doesn't offer it again.
- **A course's page** gets a **Course quizzes** card under its top card, once a part opens: "Classes 1–10 · 20 questions · Last: 18 of 20 on 12/10/2026 · 2 times", which classes don't have questions yet, and the part's button (or **Keep going**). Locked parts don't show.
- **Questions:** 2 of each class's 4 representative questions, the ones she saw least recently first, topped up to 10 for a short course; stage order, classes mixed. Each question says which class it's from ("Esther 3:7 · class 2").
- **Refresher review:** a button on the Quizzes page (once she has finished a class with questions) opens **Pick classes**: a search box, a strip per course with "2 of 4 picked" and **Whole course**, opening to its classes with the day she finished each (one course opens by itself); **How many questions? 10 · 20 · 30** (20 to start); "3 classes picked"; **Start**. The questions are spread evenly, the classes she saw least recently taking any extra, the representative ones first. Each says its course and class unless the review is of one class.
- **Names:** "Esther · Course quiz", "Genesis, classes 1–10 · Mid-course quiz", "Esther, Ruth (6 classes) · Refresher review" (more than 3 courses: "… and 2 more"). The quiz's page is titled with its kind. Results say "You know this course well" (or "these classes"). **Take it again** asks new questions from the same classes, and a refresher keeps its size.
- The activity list calls them all "quiz" ("Added the quiz “Esther, class 1”").
- Each course's size comes from FI's list when the questions are built, so nothing new loads to work out parts.

### Doing a quiz on paper (Jen, Dec 12; planned for Q3)

Jen asked for an offline choice: print a blank quiz and its answer key as **separate printouts**, if Mom wants to do one on paper. It comes with Q3, which builds the quiz printouts.

- **Do it on paper** sits beside every way to start a quiz: the offer after saving a class (as a third button), a class's **Knowledge check**, the Course quizzes card, Ready for you, and Pick classes (beside **Start**).
- It picks the questions as usual (her least-seen first) and keeps the quiz as **On paper**, so the key always matches the questions she printed.
- Then a page with two buttons, each opening Android's print screen on its own, so **Save as PDF** makes two separate files:
  - **Print the quiz:** the name, kind and date at the top, a line for the day she does it, then each question numbered with its stage, its verse, **Choose one** or **Choose all that apply**, and its choices lettered A to D with a ○ (choose one) or □ (choose all) to mark. No answers anywhere. A question is never split across pages.
  - **Print the answer key:** the same numbers, each with the right letters, the answer in words, and the why. Separate pages, headed "Answer key".
- The paper quiz waits under **Pick up where you left off** as "On paper: Esther, class 1", with **Print again**, **Enter my answers** and **Throw it away** (with Undo).
- **Enter my answers** (optional): a page with each question's number and its letters to tap, to score it and keep it in My quizzes like any other, marked "On paper". Not entering them is fine; it never nags.
- It works the same on Jen's phone (rule 1b).

**Jen's answers (Dec 12: "use your recs for both"):**
1. ~~Kept or print only.~~ The paper quiz is kept in the app, so she can **Enter my answers** for a score later (optional).
2. ~~What the key gives.~~ The answer key gives the right letters, **the answer in words and the why**.

### Q3 build plan (Dec 12; Jen: "Use your recs and build")

**What Mom gets:** **Print** on the Quizzes page (scores only, or whole quizzes, by course and dates), and **Do it on paper**: a blank quiz and its answer key printed separately, then her answers entered later for a score if she likes. Version 0.66.0. Section 3's Print and "Doing a quiz on paper" above are the spec; this is how it's built, and what Jen is asked first (at the end).

**The printouts, as they'll look.** These are real printed pages: made from Esther's actual questions with the app's own quiz code and its colors and font, printed to PDF by Chrome on US Letter paper. The layout and wording are what Q3 builds; tell Claude anything to change.

1. **Scores only** (1 page here): every quiz with its date, score and the score in each stage, then **Each quiz over time** (question 1).
   ![Scores only](../shots/q3/1-scores-p1.png)
2. **Whole quizzes** (6 pages here, 2 quizzes): each quiz starts a new page with its score and stage scores; each question shows its stage, its choices lettered, ✓ **Right answer**, ✓ or ✗ **Your answer** (question 2), and the why. A question is never split across pages.
   ![Whole quizzes, page 1](../shots/q3/2-whole-quizzes-p1.png)
   ![Whole quizzes, page 2: a missed one](../shots/q3/2-whole-quizzes-p2.png)
   ![Whole quizzes, page 4: the next quiz, with a half-right answer](../shots/q3/2-whole-quizzes-p4.png)
   Pages 3, 5 and 6: [3](../shots/q3/2-whole-quizzes-p3.png) · [5](../shots/q3/2-whole-quizzes-p5.png) · [6](../shots/q3/2-whole-quizzes-p6.png).
3. **The paper quiz** (3 pages): name, kind and date, a line for the day she does it and her score, how to mark (○ fill one circle, □ tick every right box), then each question with its verse (question 3) and no answers anywhere. The last line says the answers are on a separate printout.
   ![Paper quiz, page 1](../shots/q3/3-paper-quiz-p1.png)
   ![Paper quiz, page 2: choose-all questions get boxes](../shots/q3/3-paper-quiz-p2.png)
   Page 3: [3](../shots/q3/3-paper-quiz-p3.png).
4. **The answer key** (2 pages): headed **Answer key**, "For the quiz printed 12/12/2026", how to score it (½ for a choose-all with some right and none wrong), then each number with its right letters, the answer in words, and the why with its verse.
   ![Answer key, page 1](../shots/q3/4-answer-key-p1.png)
   Page 2: [2](../shots/q3/4-answer-key-p2.png).

Every page: black on white with the app's teal, Atkinson Hyperlegible at 12 pt, "Page 1 of 3" at the bottom, dates as 12/10/2026. Saving as a PDF names the file after the page ("Esther class 2 quiz", "Esther class 2 answer key"), so the two are separate files.

**Order of work (prototype first, rule 3):**

1. **The rules, in `core/quiz.js`** (plain, shared, tested first):
   - `printList(quizzes, { courses, from, to })`: her finished quizzes in the chosen courses and dates, newest first. A refresher that mixes courses is in when any of its courses is picked.
   - `overTime(list)`: a line per quiz (each class's knowledge check, each course part, each refresher by its classes): times taken, the first score and date, the latest score and date.
   - `newPaper(quiz)`: the same questions a quiz would ask (knowledge check, course quiz or refresher), kept with `paper: { printed: 'YYYY-MM-DD' }` and no answers yet. `lastSeen` counts a paper quiz's questions as seen from the day it was printed (question 4), so the next quiz asks others.
   - `enterAnswers(quiz, picks, day)`: scores each question with `scoreOf` (½ as always), sets `finished` to the day she did it, and keeps `paper`, so My quizzes says "On paper".
   - Still no migration: a paper quiz is an ordinary `quiz` record with one more field. Old records read unchanged.

2. **Screens, in `screens/quizview.js`** (one file, used by the app and the prototype):
   - **Quizzes page:** **Print** button under My quizzes (once she has a finished quiz). **Pick up where you left off** shows a paper one as **On paper: Esther, class 2 · printed 12/12/2026**, with **Print again**, **Enter my answers** and **Throw it away** (with Undo).
   - **Print my quizzes** (new page, back to Quizzes): **What to print?** **Scores only** · **Whole quizzes** (chips, as Print my study); **Which courses?** **All** and a chip per course she has quizzes in; **From** / **To** (optional, "Empty prints everything"); a line "6 quizzes"; **Show my printout**.
   - **The printout** (new page, back to Print my quizzes): **Print or save as PDF** and **Change what's printed** at the top (not printed), then the pages above. The same as the booklet.
   - **Do it on paper:** a second button wherever a quiz starts: the offer after saving a class (Start it · Do it on paper · Not now), a class's **Knowledge check**, the Course quizzes card, and Pick classes beside **Start**. Ready for you rows stay one tap (question 5).
   - **On paper** (new page, back to where she started): "Esther, class 2 · Knowledge check · 10 questions", **Print the quiz** and **Print the answer key**, each opening its printout with **Print or save as PDF**, and "Print each one by itself, so they're two separate pages or PDFs."
   - **Enter my answers** (new page): **When did you do it?** (today, or an earlier day), then one row per question: its number, the start of the question, and letter buttons **A B C D** (one for Choose one, as many as she likes for Choose all), 56 px tall. Nothing is required; **See my score** scores what she entered (an unanswered one counts 0) and opens the usual results page. It's saved as she taps, like any quiz.
   - **My quizzes** rows and a past quiz's page say "On paper" beside the date for a paper one.
   - **Print one quiz:** a past quiz's page gets **Print this quiz** (question 6), the whole-quiz printout of just that one.

3. **Print styles, in `theme.css`:** a `.qprint` block beside the booklet's, black on white, the teal kept (`print-color-adjust: exact`), a question never split (`break-inside: avoid`), each whole quiz on a new page, "Page 1 of 3" at the bottom. Made with plain blocks, not a grid: the mock-up showed Chrome leaves a blank page between quizzes when the page is a grid.

4. **The prototype** picks this up through the shared files. Its sample gets a few finished Esther quizzes (one with a half-right answer) so the printouts have something to show, and a paper quiz waiting under Pick up. Rebuild with `build.mjs`, click through, republish "Lifehack Prototype".

5. **Tests:** `tests/quiz.test.js` for the print list (courses, dates, a mixed refresher), over-time lines, a paper quiz's questions counted as seen, entering answers (½, unanswered, the day), merging a paper quiz entered on two phones; screen tests for the Print chooser, each printout (no answers anywhere on the blank quiz; the key's letters match the quiz's shuffled choices), the On paper page and Enter my answers. Then `tools/side-by-side.cjs` steps for every screen touched, including each printout, run only when Jen asks for the pull request (rule 3, Dec 2).

6. **Docs:** README's "What works now" and "Still to come", the roadmap line, and "Q3 as built" here.

**Works the same on Jen's phone** (rule 1b): printing, paper quizzes and entering answers, as everything else.

**Not in Q3:** printing a sermon's or class's history (L3), and review time on the printouts (L2).

**Jen's answers (Dec 12: "Use your recs and build"):** all six recommendations, struck through below.

1. ~~Scores only's summary:~~ a line for **each quiz** (Esther class 1's check, Esther's course quiz), with times, first and latest, as in the picture. *(Recommended: a 10-question check and a 30-question course quiz don't compare.)* Or: one line per course, as section 3 first said.
2. ~~"Your answer"~~ on the printouts, since she prints them for herself. *(Recommended.)* Or: "Her answer", as the plan first said.
3. ~~The verse on the paper quiz:~~ keep it under each question, so she can look it up in her Bible as she goes. *(Recommended: it's study, not a test.)* Or: leave the verses off the quiz and only on the answer key.
4. ~~A printed quiz counts as seen~~, so her next quiz asks different questions even if she never enters her answers. *(Recommended.)* Or: only once she enters them.
5. ~~Ready for you~~ rows stay one tap, straight into the quiz; **Do it on paper** is on the offer, the class's row, the Course quizzes card and Pick classes. *(Recommended: no extra button on every row.)* Or: a **Do it on paper** button on each Ready for you row too.
6. ~~Print this quiz~~ on one quiz from My quizzes, as well as Print on the Quizzes page. *(Recommended: one tap for a single quiz.)* Or: only through Print my quizzes.

### Q3 as built (Dec 12, version 0.66.0)

As the build plan above, with Jen's six answers, and these choices made while building (tell Claude to change any):

- **Print my quizzes** lists her finished quizzes newest first, as My quizzes and the pictures (the plan's "oldest first" is dropped). **Which courses?** shows only once she has quizzes in more than one course. A line under the days says how many quizzes it will print ("6 quizzes").
- **Scores only** has a section per course, then **Refresher reviews** (a refresher can mix courses), each with its table and **Each quiz over time**. The cover counts quizzes and courses.
- **Do it on paper** is beside Start it in the note after saving a class (Start it · Do it on paper · Not now), under a class's **Knowledge check**, under each part's button on the **Course quizzes** card (one above the other, so the words fit a phone), and on **Pick classes** under **Start**. The note after the last class of a part (knowledge check and course quiz) doesn't get it, so it isn't five buttons; the course's card has it.
- **On paper** (the page after it) has **Print the quiz**, **Print the answer key**, a note that entering answers is optional, and **Done** back to where she started. Each printout is its own page with **Print or save as PDF**; the PDF is named after the quiz ("Esther, class 2 quiz", "Esther, class 2 answer key").
- A paper quiz waiting shows under **Pick up where you left off** and on its class's row or course card: "On paper · printed 12/12/2026" with **Print again** and **Enter my answers** (Pick up also has **Throw it away**, with Undo).
- **Enter my answers:** **When did you do it?** (today to start), then each question's number, its first words and its letters (one for Choose one, tapping it again clears it; any number for Choose all), saved as she taps, "3 of 10 entered. Any you leave count 0." **See my score** (once one is entered) finishes it on that day and opens the usual results, then My quizzes says "On paper".
- **Print**, **Print again** and **Print this quiz** work on a phone that's only looking; making a paper quiz and entering answers need a phone that can change things, as taking a quiz does.
- The prototype starts with no quizzes, as before: take one there and Print shows it. The click-through compared all 19 Q3 screens between the prototype and the app with the same questions on both, and they matched.

Adding questions for more classes isn't a session of its own: whenever Jen sends transcripts, Claude writes their banks in that session's pull request.

### L1 build plan (Dec 12; Jen: "use your recs", built as 0.67.0)

**What Mom gets:** mark a sermon or FI class **started**, say where she stopped each time she watches more, see how far along she is ("45%"), and pick it up again from **Keep watching** at the top of Bible study. Version 0.67.0. Section 4 above is the spec; this is how it's built, and what Jen is asked first (at the end).

**Order of work (prototype first, rule 3):**

1. **The rules, in `core/study.js`** (plain, shared, tested first):
   - A study entry's `status` can be `'started'` as well as `'done'` and `'planned'`, with `len` (the video's minutes, optional) and `sittings: [{ id, day, to }]` (`to` is the minute she stopped at). **Watched on** stays empty until she finishes.
   - `isDone(e)` (status is `'done'`) replaces every "not planned means done" check: 10 in `core/study.js` (My study, Studied in, the chapters she's studied, the booklet, Speakers), about 20 in `screens/studyview.js` (the tiles' counts, Sermons, FI classes, a course's "4 of 19 watched", Next chapter) and 1 in `screens/study.js`. The quiz code already checks for `'done'`, so a started class never opens a knowledge check or a course quiz.
   - `startedEntries(entries)`: the started ones, the one with the latest sitting first.
   - `progress(e)`: `{ at, len, pct }`, the furthest minute she has reached, and the percentage of the length (rounded, never over 100%); no percentage when the length is empty.
   - `addSitting`, `changeSitting`, `removeSitting` (removing keeps the record for Undo), and `finish(e, day)`: status `'done'`, Watched on that day, the sittings kept.
   - `minutesOf('27')` = 27, `minutesOf('1:05')` = 65, and the length's hours and minutes boxes.
   - Two phones: the `study` table is already merged item by item, and sittings have ids, so a sitting saved on each phone keeps both. No migration: a started entry is an ordinary `study` record with more fields; old records read unchanged.

2. **Video lengths, in `core/fi.js`:** an optional `len` on each class in FI's list. Esther class 4 is 16 minutes (from its transcript); classes 1 to 3 go in once Jen sends their lengths (question 1). Any other class starts empty, and the length she types is kept on her entry.

3. **Screens, in `screens/studyview.js`** (shared by the app and the prototype):
   - **The form** (Log FI class or sermon, and a planned entry's page): the toggle becomes **I watched it · I've started · Planned**. **I've started** shows **How long is the video?** (hours, minutes), **Where did you stop?** (minutes, or 1:05) and **When?** (today or an earlier day, never later). **Save** says "Saved. You're 45% through." Independent study keeps its two choices (question 3).
   - **A planned entry and a class's row** get **I'm starting it** beside **I watched it**.
   - **Bible study's Log today's study card:** a started one comes first: **Keep watching: Esther, class 2 · 45% · from 27 min**, with **Where did I stop?** and **I finished it**. Otherwise Next up from her plan, as now.
   - **Today's Bible study bar:** "Keep watching: Esther, class 2 (45%)" in place of Next up when something is started.
   - **My plan:** a **Started** group above her planned ones (the rest of the started ones; the latest is on Keep watching).
   - **Where did I stop?** (a sheet, closes in place): the minute and **When?**. A minute at the end or past it (within a minute) asks **Did you finish it?** with **Yes, I watched it all** (Watched on that day) and **Not yet**.
   - **I finished it** asks **When?** like I watched it, then saves it as watched. The knowledge check is offered then, the same as after I watched it.
   - **The entry's page:** "Started · 45% · stopped at 27 min of 61 min", its verses with "When you finish it, these count as studied.", and the sittings ("12/08/2026 to 15 min · 12/10/2026 to 27 min"), each with **Change** and **Remove** (with Undo).
   - **A course's page and FI classes:** a started class's row says "Started · 45%" with **Where did I stop?**; the count says "4 of 19 watched · 1 started". **Log whole course completed** marks started ones watched too, with their sittings kept.
   - **Sermons and My study:** a started one shows with "Started · 45%" and isn't counted as watched.
   - **The activity list:** "Started Esther, class 2", "Stopped at 27 min of Esther, class 2", "Finished Esther, class 2".
   - **Print my study** (the booklet): a started one is listed as "Started 12/08/2026 · 45%", and its chapters aren't shaded (question 4).

4. **The prototype** picks this up through the shared files. Its sample gets one started Esther class (stopped at 27 of 61 min, two sittings) so Keep watching shows. Rebuild with `build.mjs`, click through, republish "Lifehack Prototype".

5. **Tests:** `tests/study.test.js` for the rules (a started class doesn't count as studied, watched, in Next chapter, in Speakers or in a course quiz; progress with and without a length, never over 100%; 1:05; the finish prompt at the end; sittings merged from two phones; Undo of a removed sitting; Log whole course completed with a started class), and screen tests for the form, Keep watching, the sheet and the entry page. Then `tools/side-by-side.cjs` steps for every screen touched, run only when Jen asks for the pull request (rule 3, Dec 2).

6. **Docs:** README's "What works now" and "Still to come", the roadmap line, and "L1 as built" here.

**Works the same on Jen's phone** (rule 1b). Until Jen's phone has the new version, it shows a started class as watched; it doesn't change the record, and both phones update the next time they open.

**Not in L1:** review time (L2), every date and Watch it again (L3), and question banks for more classes (whenever Jen sends transcripts).

**Jen's answers (Dec 12: "use your recs"):** all five recommendations, and Esther's lengths (1:00:44, 50:27, 41:41, 16:08). The lengths live with the questions (`docs/quizzes/`), not in FI's list, so every transcript's length goes in with its questions.

**The questions as asked (Claude's recommendation first):**

1. **Esther's video lengths.** Send the lengths of Esther classes 1 to 3 (on each class's video page, under the player), so they're filled in for her. *(Recommended.)* Or: leave them empty and she types each once.
2. **The length is optional.** Without it she sees "Started · stopped at 27 min" and no percentage. *(Recommended: nothing feels required.)* Or: ask for it before Save.
3. **Independent study** keeps I studied it and Planned only, with no Started. *(Recommended: it's a chapter, not a video.)* Or: give it Started too, by chapter.
4. **The booklet** lists a started one with its percentage and doesn't shade its chapters. *(Recommended.)* Or: leave started ones off the booklet until they're finished.
5. **More than one started:** only the latest is on Keep watching; the rest are under **Started** on My plan. *(Recommended: one clear next step.)* Or: all of them on Bible study's card.

### L1 as built (Dec 12, version 0.67.0)

As the build plan above, with Jen's five answers, and these choices made while building (tell Claude to change any):

- **Start class, not a choice (Jen, Dec 12: "I don't like having I watched / I started side by side").** A new sermon or FI class is always started: the form has no I watched it · I've started · Planned chips. Its main button is **Start class** (**Start sermon** for a sermon), with **Save to my plan** under it (a new one from My plan has them the other way round). From a started one's page or Keep watching she either saves the minute she stopped on (**Where did I stop?**) or taps **I finished**, which asks the day, today filled in (Jen chose this over no question). Next up and a planned one's page have one **Start class** button that moves it straight to Keep watching (Undo), with no form. A class picked from FI's list opens as Start class too. Add several still logs ones already watched, with their days, as before. There's no play icon: she doesn't watch in Lifehack.

- **The lengths** are in the question files, one `Length:` line per class, and the builder refuses a class without one (so it can't be forgotten). A class without questions yet has no length to fill in; she types it once and it's kept on her entry.
- **The form:** I've started shows **How long is the video? (optional)** as Hours and Minutes ("Filled in from the class. You can change it." for an Esther class), **Where did you stop? (optional)** and **When?**. Save says "Started: Esther, session 3 of 4. You're 50% through."
- **Keep watching** replaces Next up at the top of Bible study's card ("Keep watching · Exodus, session 6 of 19 · FI class · Dr. Ralph Levy · 57% · from 27 min") with **Where did I stop?** and **I finished**. Today's Bible study bar says "Keep watching: Exodus, session 6 of 19 (57%)".
- **My plan** has a **Started** card at the top with every started one (the first marked Keep watching), each with its two buttons. The My plan tile says "2 planned · 1 started".
- **Where did I stop?** and **I finished** open as a card at the top of the page she's on, and close when she does anything else. The Where did I stop? card also has **I finished** under Save (Jen, Dec 12): it marks it watched on the card's day, keeping a minute she typed. A minute at the end (or past it) asks "47 min is the end of it. Did you finish it?" with **Yes, I watched it all** and **Not yet** (Not yet keeps the minute she typed).
- **A started one's page** shows "Started · 57% · stopped at 27 min of 47 min", each time she watched it ("12/02/2026 · to 27 min") with **Change** and **Remove** (Undo), the two buttons, then the length boxes. Its verses say "When you finish it, these count as studied."
- **A course's page:** "Class 6 Started · 57%" with the two buttons; FI's list says "2 of 19 watched · 1 started"; Plan the whole course leaves started ones out; **Log whole course completed** marks started ones watched, keeping where she stopped.
- **My study, Sermons and FI classes** list started ones first. **The booklet** lists one as "Started … started 11/30/2026 · 57%", its chapters unshaded, and the cover counts "1 started".
- **The activity list** still says "Changed the Bible study entry …" for a sitting; it isn't worded per sitting.
- The prototype's sample has Exodus class 6 started (stopped at 15, then 27 of 47 minutes).

### L2 build plan (Dec 12; Jen: "use your recs", built as 0.68.0)

**What Mom gets:** log **review time** on anything she has watched, started or studied: when, how long, and what she did (went over her notes, wrote in her Bible, reread the verses, looked up other verses, or her own words). She sees it on the entry ("Reviewed 3 times · 1 hr 40 min"), on its row, on Progress (this month, this year, in all) and in the printed booklet. Version 0.68.0. Section 5 above is the spec; this is how it's built, and what Jen is asked first (at the end).

**Order of work (prototype first, rule 3):**

1. **The rules, in `core/study.js`** (plain, shared, tested first):
   - A new table, **`studyReview`**, one record per review: `{ entry, title, day, mins, did: ['notes', 'bible', 'reread', 'lookup', 'other'], other, note, at }`. `title` is a copy of the entry's name for the activity list, which only sees the record. Each review is its own record, so two phones never fight over one; it doesn't need item-by-item merging (`merge.js` unchanged). No migration and nothing on the Worker: records are encrypted and the server stores any table.
   - `REVIEW_DID`: the five choices in order, with their words.
   - `reviewsOf(reviews, entryId)`: an entry's reviews, oldest first.
   - `reviewSummary(list)`: "Reviewed 3 times · 1 hr 40 min" ("Reviewed once · 30 min", "Reviewed twice · 1 hr"); `reviewRowText(list)`: "Reviewed 3 times", for rows.
   - `reviewTotals(reviews, today)`: minutes this month, this year and in all, by the review's day.
   - `recentToReview(entries)`: the last 5 finished or started sermons, classes and independent study, newest first (by Watched on, or the latest sitting).
   - `cleanReview(form, today)`: the day (today or earlier, never later), the minutes from a chip or Another time (hours and minutes, using `lenOf`), what she did, her own words for Other (kept only with Other ticked), the note. Says what's wrong in plain words ("Pick how long." see question 1).
   - `isKept(e)` also keeps a quick-tap independent study entry that has reviews, so taking its last chapter off doesn't quietly drop the entry its reviews hang on.

2. **The sheet, in `screens/studyview.js`** (shared by the app and the prototype). Like **Where did I stop?**, it opens as a card at the top of the page she's on and closes in place:
   - **Log review time** with the entry's name, then **When?** (today filled in; today or an earlier day), **How long?** chips **15 min · 30 min · 45 min · 1 hr · Another time** (Another time shows Hours and Minutes boxes), **What did you do?** (optional, as many as she likes) **Went over my notes · Wrote in my Bible · Reread the verses · Looked up other verses · Other** (Other shows a box for her words), **Note (optional)**, then **Save** and **Cancel**.
   - **Save** says "Saved 30 min of review." with Undo. It never marks chapters, moves Next chapter, or changes the entry's dates or status.
   - **Change** on a review opens the same card filled in, with **Save** and **Remove** ("Removed 30 min of review." with Undo).

3. **Where she logs it:**
   - **An entry's page** (a sermon, FI class or independent study that is watched, studied or started): a **Log review time** button under the entry's main buttons (after the knowledge check on a watched FI class).
   - **A class's row on its course page**, watched or started: a **Log review time** button with the row's other buttons.
   - **Bible study's front page:** a smaller **Log review time** button under the two Log buttons, inside the Log today's study card. It opens **What did you review?**: her 5 most recent finished or started ones as rows, then **Find another** (a search over all her finished and started ones, like My study's). Tapping one opens the card. Shown only once she has something finished or started (question 2).

4. **Where she sees it:**
   - **The entry's page:** a **Review time** card, "Reviewed 3 times · 1 hr 40 min", then each review, oldest first: "12/02/2026 · 30 min · Went over my notes, Wrote in my Bible" (her note under it), each with **Change**. A planned one moved back to My plan keeps its reviews and still shows them.
   - **The entry's row** in My study, Sermons, FI classes and a course's page: "Reviewed 3 times" on its dates line ("Watched 11/24/2026 · Reviewed 3 times").
   - **Progress:** a **Time reviewing** card under the chapters card: This month, This year, In all ("1 hr 40 min"), or "None yet. Log review time on anything you've watched or studied." when there's none.
   - **The booklet (Print my study):** each entry's line ends "reviewed 12/02/2026, 12/09/2026 (1 hr 40 min)", and the cover adds "1 hr 40 min of review" (question 4).
   - **The activity list:** "Added the review time Esther, class 2", like every other record (the generic wording; not worded per review).

5. **Removing an entry that has reviews** asks first: "This has 3 reviews. They'll go too." with **Remove it and its reviews** and **Cancel**; its one Undo brings them all back (question 3). An entry with no reviews is removed as now, with Undo and no question. Its knowledge checks stay either way (as Q1 decided).

6. **Wiring:** `screens/study.js` loads `studyReview` into `st.reviews` and saves and removes it (as with `quiz`); `proto.js` does the same, and its sample gets two reviews on Exodus class 4 (12/02/2026, 30 min, Went over my notes and Wrote in my Bible; 12/09/2026, 1 hr 10 min, Reread the verses) so the entry, its row, Progress and the booklet show them. `core/activity.js` gets `studyReview: { thing: 'review time', name: (d) => d.title }`. Rebuild with `build.mjs`, click through, republish "Lifehack Prototype".

7. **Tests:** `tests/study-l2.test.js`: the totals by month and year (a review on Dec 31 isn't this month on Jan 1), the summary words (once, twice, 3 times; 1 hr 40 min), Another time in hours and minutes, never a later day, Other's words kept only with Other ticked, the recent 5 (finished and started, never planned or Marked earlier), Save not touching the entry or Next chapter, Change and Remove with Undo, removing an entry asks and Undo brings back the entry and all its reviews, a quick-tap entry with reviews kept, and the sheet on each page. Then `tools/side-by-side.cjs` steps for the sheet, the entry page, a course page row, What did you review?, Progress and the booklet, run only when Jen asks for the pull request (rule 3, Dec 2).

8. **Docs:** README's "What works now" and "Still to come", the roadmap line, and "L2 as built" here.

**Works the same on Jen's phone** (rule 1b): she can log, change and remove review time for Mom. Until Jen's phone has the new version, it just doesn't show reviews; nothing is lost.

**Not in L2:** every date on a chapter, book, class and sermon, **This class**, and **Watch it again** (L3). A review doesn't show on the book's or chapter's history until L3 builds History.

**Jen's answers (Dec 12: "use your recs and build"):** all four recommendations.

**The questions as asked (Claude's recommendation first):**

1. **How long is needed to save.** She taps one chip (15 min, 30 min, 45 min, 1 hr or Another time) before Save; it's one tap, and it's the point of review time. *(Recommended.)* Or: How long is optional too, and a review without a time counts as a review but adds nothing to the totals.
2. **The button on Bible study's front page** shows only once she has watched, started or studied something, since there's nothing to review before that. *(Recommended: nothing to tap that leads nowhere.)* Or: always there, saying "Nothing to review yet" when tapped.
3. **Removing an entry with reviews** asks first and takes its reviews with it, one Undo bringing everything back (the plan's section 5). *(Recommended: a review is about that entry and has nowhere else to show.)* Or: the reviews stay and still count on Progress, like knowledge checks do.
4. **The booklet** lists each entry's review days and time, and the cover gives the total review time. *(Recommended.)* Or: review days on the entries only, nothing on the cover.

### L2 as built (Dec 12, version 0.68.0)

As the build plan above, with Jen's four answers, and these choices made while building (tell Claude to change any):

- **What can have review time:** a sermon, FI class or independent study she typed in, watched, studied or started. A day's quick chapter taps on a book's page (no topic or note) can't: they're marks, not something she'd review. So `isKept` is unchanged; instead, taking chapters off never drops an entry that has reviews.
- **The sheet** opens as a card at the top of the page she's on (like Where did I stop?) and closes when she does anything else. Its chips wrap to a second line on a phone. Change shows **Change review time** with **Save**, **Remove** and **Cancel**.
- **What did you review?** lists her 5 most recent, then **Find another**, a search over everything that can have review time.
- **The entry's page:** with no reviews yet, just the **Log review time** button; with some, a **Review time** card with the summary, each one ("12/02/2026 · 1 hr 10 min · Reread the verses", her note under it) with **Change**, and the button. It sits under the knowledge check and above Move back to my plan. A planned one keeps showing its reviews, without the button.
- **A course's page:** "Reviewed twice" under a watched or started class, and **Log review time** after its other buttons.
- **Progress:** **Time reviewing** comes right after the chapters card.
- **The booklet:** "reviewed 11/26/2026, 12/02/2026 (1 hr 40 min)" at the end of each entry's line, only the reviews on the days printed; the cover adds "2 hr 45 min / of review" (not on a Planned printout).
- **Removing one with reviews:** "This has 3 reviews. They'll go too." with **Remove it and its reviews** and **Cancel**; Undo says "Removed Exodus, session 4 of 19 and its 3 reviews." and brings back everything.
- The prototype's sample has two reviews on Exodus class 4 (11/26/2026, 30 min, notes and Bible; 12/02/2026, 1 hr 10 min, Reread the verses, with a note).

### L3 as built (Dec 12, version 0.69.0; Jen: "Do L3")

Section 6 above is the spec. Built with these choices (tell Claude to change any):

- **Which watches are the same:** an FI class by FI's list (or its title and session); a sermon by the first time she watched it (`again` on the copy). Nothing else is saved: every date is worked out from her entries, reviews and quizzes when drawn.
- **Watch it again** is on a watched sermon's or class's page and on This class. It opens the form filled in from the first one (title, class, speaker, congregation, verses, length) with "Watching it again: the first time you watched it stays as it was, and Next chapter stays where it is." Like L1, a new one is **Start class** (or Start sermon) with **Save to my plan** under it, with no "I watched it" choice (Jen, Dec 12, L1). To log a past second watch, she starts it, then taps I finished and picks the day. If a second watch is already started or planned, Watch it again opens that one instead.
- **Counted once:** the Sermons and FI classes tiles, FI's list ("4 of 19 watched"), a course's page, My study's count and the booklet's cover count a class or sermon once. My study, Sermons and FI classes show one row for it, the latest, with every day on it: "Watched 11/24/2026 · again 12/10/2026 · Reviewed twice · Knowledge check 9 of 10". A second watch never moves Next chapter. Its chapters were already studied, so nothing is counted twice.
- **This class** (This sermon for a sermon) opens from a watched or started class's row on its course page (a class not watched yet still opens the form, as before) and from **Every date** on a sermon's or class's page. It shows the line of dates, **Watch it again** (or Where did I stop? and I finished on a second watch under way), **Log review time**, then **Every date**, oldest first: each watch (with the times she watched part of it), each review and each knowledge check, each opening to change it. *The plan had a sermon's list on its own page; it's one tap away on This sermon instead, so the page doesn't repeat its review card.*
- **A course's page:** "Watched 11/24/2026 to 12/03/2026" under its title, and each watched class's dates under its row (its knowledge check stays on its own line, as before).
- **A book:** **History** in place of Studied in: "First studied 11/24/2026 · Last 12/03/2026 · 5 times", then every entry and review covering the book, newest first ("12/02/2026 · Reviewed Exodus, session 4 of 19"; a second watch ends ", again"), then "Marked before, no date" for Earlier study. Quick chapter taps are in it too, as Independent study.
- **A chapter:** under its verses, "Studied 11/24/2026 (Exodus class 4) · reviewed 11/26/2026 · reviewed 12/02/2026", the first 3, with **All dates (4)** for the rest.
- **The booklet:** a second watch is its own line, "watched again 12/03/2026".
- The prototype's sample has Exodus class 4 watched again on 12/03/2026.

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
