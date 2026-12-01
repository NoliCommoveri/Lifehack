# Weight, How I feel, and future work weeks

Planned Dec 1, 2026, from Mom's message to Jen and Jen's answers. **Built Dec 1 (version 0.42.0)**; README's "What works now" has what she can do. Per CLAUDE.md rule 3, it goes into the prototype (`public/prototype/proto.js`) first and is built into the app in the same pull request.

Mom's words: "I don't see an option to load future schedules and would like that if possible. Also would like in my health to have a weight tracker with a line graph to show progress as well as a mood/sickness tracker. Faces to show mood would be great and of course a place for notes."

## 1. Health tabs

Health gets six short tabs, wrapped three to a line:

- Sugar · Weight · Feel
- Meds · Labs · History

## 2. Weight

- **Add weight:** pounds and the day (today unless she changes it), with an optional note.
- **Line graph** like the Sugar tab's, with ranges **1 month / 3 months / 6 months / 1 year**, and the change across the range ("−6.5 lb since Sep 1").
- An optional **goal weight**, drawn as a line across the graph.
- A list of her weigh-ins underneath. Tap one to edit it; delete has **Undo**.
- Today's Health card shows her latest weight.

## 3. How I feel (the Feel tab)

### Check-ins

- **As many check-ins a day as she wants.** Each one records its **time** and has:
  - **Mood:** five big faces, each with its word.
  - **Feeling sick?** No / Yes. Yes shows the symptom chips.
  - **Note:** her own words for that check-in.
- Each check-in can be opened to edit it; delete has **Undo**.
- An optional daily reminder ("How are you feeling today?") uses the existing reminders.

### Faces

| Face | Word | Number |
|---|---|---|
| 😄 | Great | 5 |
| 🙂 | Good | 4 |
| 😐 | Okay | 3 |
| 🙁 | Low | 2 |
| 😢 | Bad | 1 |

The face and its word always appear together, on screen and in print.

### Symptom chips

Headache · Stomach · Vomiting · Stuffy / runny nose · Cold or flu · Tired · Dizzy · Back pain · Other pain · **Something else** (she types it).

### The day's overall mood

- The **average** of that day's check-in numbers, rounded to the nearest face.
- It updates every time she adds, changes or deletes a check-in that day.
- Past days show the overall face and word, plus a badge for **every symptom she marked in any check-in that day**.

### History

- A month view: each day with a check-in shows its overall face; sick days show their symptom badges.
- Tap a day to see each check-in: time, face and word, symptoms, and note.

### Print how I feel

- **Date range:** first and last day, with quick picks **Last 7 days / Last 30 days / Last 3 months**. The print starts with the range ("12/1/2026 – 12/31/2026").
- **Group by day:** a heading for each day that has check-ins, with the day's overall face and word and its symptom badges. Under it, each check-in: time, face and word, symptoms, note.
- **Group by symptom:** a heading for each symptom she marked in the range, with the date and time of each check-in where she marked it, and that check-in's face word ("Tue 12/2 · 8:15 am · Low"). No notes in this view.
  - A symptom she didn't mark in the range has **no heading and takes no space**.
  - Each **Something else** she typed is its own heading. The same words typed again share it, ignoring capitals and extra spaces ("sore throat" = "Sore throat ").

## 4. Future work weeks

Right now, Work only lets her set the current week. Her job posts her schedule ahead of time, so:

- **This week's times** gets back and forward arrows, up to **8 weeks ahead**. For each week she can pick **Which start this week?** and change single days, as she does for this week now. Weeks she has set show a **Set** marker; weeks she hasn't use her usual schedule, as today.
- **Winter Fridays** apply to future weeks too. While the setting is on, a future Friday uses her earliest schedule with a **Winter Friday** tag, unless she changed that day herself. It stays a single on/off switch. The Sunset almanac and the Friday question already look ahead 8 weeks, so spring gets caught there.
- **Breaks and lunch** gets the same arrows, so she can set a future day's breaks in advance. A day she hasn't set still uses the last one before it ("same as before").
- Future weeks show everywhere a week already shows: the Calendar's Work line, time off's **Work day? Yes / No** and totals, Today, and the holy-day evening question.
- The current saving already stores each week's choice under that week's date (`chooseWeek` in `public/js/screens/work.js`), so this is mostly screen work, not new storage.

## Order of work

1. Prototype: the Health tabs, Weight, Feel and its print, and future weeks on Work. Rebuild it and republish the claude.ai "Lifehack Prototype" page.
2. App, in the same pull request: the same screens. New records sync and encrypt like the Sugar tab's. If the server needs a new table, it goes in a new numbered migration.
3. Tests: the day's average and rounding, symptom badges per day, print grouping (empty symptoms skipped, Something else matched), and future weeks with Winter Fridays and breaks.
4. README's "What works now" updated to match.
