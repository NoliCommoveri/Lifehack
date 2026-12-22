# Services: Sabbaths and the Feast (plan, Dec 2)

Jen's asks (Dec 2): "If Feast, have a tile/page for services too. Actually for Sabbaths in general, a place for her to mark Went or Missed, with a planned speaker and a reason for missed and notes. Then for the Feast, where we have services every day and twice on some days, a way to see all of it at once. It should tie into her daily How I feel so she doesn't type sickness in two places." Then: "Plan, don't just build." And: "Planned speaker should pull from the same COGWA minister list as Bible study."

**S2 (the Feast's services) built Dec 3 as the planner's P2, version 0.61.0 (`FEAST-PLANNER-PLAN.md`, "P2 as built"); S1 not yet. Jen answered questions 1 to 4 on Dec 2 (below).** Prototype first, then the app, in one pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required, every "done" day can be set to an earlier day, everything can be changed or removed.

## What she'll be able to do

- **Each Sabbath and each holy day** (Jen, Dec 2: all holy days) has a **service**: where (her usual congregation, filled in), the time, the **planned speaker**, and afterwards **Went**, **Watched online** or **Missed**.
- **Planned speaker** is picked from the same list Bible study uses: COGWA's ministers and congregations, plus her own speakers (B1). Typing "Rob" finds them by first or last name; a new name is added to her own speakers there, so it's in both places.
- **Went** asks nothing more (a note if she likes). **Watched online** is its own choice, not counted as went (Jen, Dec 2), with a note if she likes. **Missed** asks **Why?** with chips: **Sick**, **Weather**, **Travel**, **Car trouble**, **Work**, **Other** (her words), and a note (Jen, Dec 2: "those are perfect").
- **Missed because Sick** ties into **How I feel**: it opens the same Sick and symptoms choice How I feel uses, and saves one How I feel check-in for that day (face, sick, symptoms). If she already checked in sick that day, it says "You said you were sick today in How I feel (Headache, Cough)" and uses that, so she never types it twice. A How I feel check-in that's sick on a Sabbath shows on the service as "Sick today (from How I feel)".
- **A reminder the night before** (Jen, Dec 2): a phone reminder the evening before each service, at 7:00 PM unless she changes it in Settings → Reminders, through the same reminder queue as her other reminders (Fix 3). The words stay generic, as all her reminders do: "Lifehack: a service is tomorrow." Tapping it opens the service with the time and speaker. Settings can turn it off.
- **Sermon notes go to Bible study:** after **Went** or **Watched online**, **Add the sermon to Bible study** opens B1's Sermon form with the day, the speaker and the congregation filled in, so the sermon is kept once, in Bible study, and the service shows "Sermon in Bible study: Matthew 5".

## Where she sees it

- **Today:** on a Sabbath or holy day, the service card: "Sabbath service · 2:00 PM · Speaker: Mr. Smith" with **Went**, **Watched online** and **Missed** (from the start time on). Before then, the day before: "Tomorrow: Speaker Mr. Smith."
- **Calendar:** each service on its day, with a small Went or Missed mark afterwards.
- **More → Services** (a new tile): the coming services with their speakers, then **This year**: went 38, watched online 4, missed 6 (sick 4, weather 2), each counted on its own, each opening the list. A print of the year, like the How I feel print.
- **Holy Days → Feast → Services** (a new tile on the Feast page, Jen's "services tile"): **all the Feast's services on one page**, a day per row and both services on the days with two: "Mon 10/18 · 10:00 Mr. Jones (went) · 2:00 Mr. Brown (missed: sick)". Each opens to mark Went, Watched online or Missed or change the speaker. The Feast site's service times can be typed once ("Every day 10:00; also 2:00 on the holy days") and fill every day.

**Dec 3 (Jen):** S2 keeps its Services tile for the whole Feast, and the Feast daily planner (`FEAST-PLANNER-PLAN.md`) shows each day's services too: two doors to the same records. S2 is built as the planner's session P2 (0.61.0), with the night-before reminder saying "your plan for tomorrow" during the Feast. S1 comes after.

## The speaker list

- The planned speaker is often posted ahead (the congregation's schedule, the Feast's speaker list). She or Jen types it in on the service, or **Copy the Feast's speaker list** lets Jen paste the list once and match the names to COGWA's list (each one confirmed, never guessed).
- A Haiku search for the Feast speaker list, like H3's Feast sites, could come later; not in this plan.

## Records (encrypted and synced, one record per thing)

- `services` `{ date, slot: 1 | 2, kind: 'sabbath' | 'holy' | 'feast', time, place (congregation id or her words), speaker (speaker id or her words), status: '' | 'went' | 'online' | 'missed' (online is its own, never counted as went), why, note, feel: check-in id | null, sermon: Bible study entry id | null }`. Id from the date and slot (`svc-2027-10-18-2`), so two phones marking the same service make one record.
- Settings: the night-before reminder's time ('19:00', or '' for off), and her usual congregation and Sabbath service time (filled from Bible study's congregation if she picked one).
- Missed because sick saves a normal How I feel check-in (`feel`) and keeps its id; How I feel is where it's changed. Removing either never removes the other without asking.
- No Worker change, no migration.

## Sessions

| Session | She'll be able to |
| --- | --- |
| **S1** | Sabbaths and holy days: the service on Today and the calendar, the reminder the night before, planned speaker from the COGWA list, Went / Missed with why and a note, sick tied to How I feel, the More → Services page and its print. |
| **S2** | The Feast's services: the Services tile on the Feast page, every day and both services at once, times typed once for the whole Feast, and Add the sermon to Bible study. |

## Jen's answers (Dec 2)

1. **Holy days too?** Yes, all holy days.
2. **Missed reasons:** Sick, Weather, Travel, Car trouble, Work and Other are right. Watched online is its own choice (question 3), not a reason for missing.
3. **Watched online:** doesn't count as went; it's its own choice.
4. **Reminders:** yes, a reminder the night before.

## S1 build plan (Dec 22, version 0.71.0)

**Built Dec 22 (version 0.71.0).** As planned, with these details:
- The screens are `screens/svcview.js` (shared with the prototype) and `screens/services.js` (the app's wiring). A service's own page and marks are still `feastview.js`'s.
- **Add an earlier service** is called **Add a service**: the last three Saturdays as one tap, or any Sabbath or holy day by date. It can add a second service to a day too.
- `kind` is also `passover`. A service not marked yet follows a change to the usual time or place; a marked one keeps its own.
- Today's card says "Services today" and "Tomorrow", and shows the Feast's services too.
- The side-by-side steps are written, not run yet: Jen asks for that check.

Order (question 5): S1 is next (README, "Still to come").

### Step 0: fix the reminder list first (found Dec 22, live since 0.61.0; built Dec 22 as its own update, 0.70.2)

The Worker refuses the whole reminder list if any one is more than 40 days out (`remindersReplace`, `bad_reminder`). The Feast's night-before reminders (`planPushes`) have no 30-day limit, unlike every other kind, and they exist even with no trip saved. So since 0.61.0 every upload has failed, and `remindersChanged` hides the error: new, moved and cancelled items never reach the queue. Confirmed by sending the app's own list to the Worker's code: an appointment alone is accepted (200), the same one with the Feast's is refused (400).

- `planPushes` gets the same `days = 30` limit as the others.
- `uploadReminders` drops anything past 30 days, so one kind can't break the rest again, and logs a refused upload as a problem (`logProblem`).
- A test sends the full list of every kind to the Worker's own check, in December and in October.
- Until it ships: Settings → Reminders → The night before a Feast day → **Turn it off** on her phone makes the list go through.

### What S2 already gives us

The `services` records and ids, Went / Watched online / Missed and Why, sick tied to How I feel, the speaker box, the counts, and the service form. S1 adds the days, the usual times, the congregation, and the places they show.

### The days (`core/services.js`, new; plain rules, tested first)

- `servicesOnDay(iso)` is the one answer to "what services are on this day", for Today, the calendar, the Services page and the reminder:
  - **A Feast day:** the Feast's own times (S2), never the usual ones. No times typed yet means none.
  - **A holy day:** the usual holy day time, and the second one if she has one. A holy day on a Saturday (Trumpets, 10/02/2027) is that holy day, not also a Sabbath.
  - **Passover:** one service, on the evening before its date (04/20/2027 for Passover 04/21), with its own time.
  - **Any other Saturday:** the usual Sabbath time.
- **Usual times** (`svcUsual` in her settings): a list of `{ from, sabbath, holy, holy2, passover, place }`. Changing them adds a line from that day on, so past services keep the time they had.
- Services begin the day she first sets the times. Nothing before that shows as unmarked; **Add an earlier service** covers one she wants to keep.
- Records gain `place` (Bible study's congregation reference) and `placeText`; `kind` is `sabbath`, `holy` or `feast`. A marked service keeps its own time and place. No Worker change, no migration.

### The screens (prototype first, then the app, same pull request)

1. **More → Services** (tile: "Sat 2:00 pm · Mr. Smith", or "Add the service times"). Top: the usual times and congregation, with **Change**. Then the next 8 services with speakers, then **This year**: Went, Watched online, Missed (with why), Not marked, each opening its list. **Print this year**.
2. **Usual times:** Sabbath time, holy day time, second holy day service (optional), Passover time (optional), congregation (Bible study's box).
3. **A service:** S2's form with **Where** added. The speaker box lists that congregation's speakers first. "Sick that day (from How I feel)" shows when it applies.
4. **Today:** the day before, "Tomorrow: Sabbath service · 2:00 pm · Mr. Smith". On the day, the service, with **Went**, **Watched online** and **Missed** from its start. It sits under Happy Sabbath on Saturdays. Before times are set, nothing shows on Today.
5. **Calendar:** a row on its day with its mark afterwards, a **Service** dot in the month, and in Coming up. The Feast's services show here too.
6. **Add the sermon to Bible study** after Went or Watched online, with the day, speaker and congregation filled in.
7. **Settings → Reminders:** "The night before a Feast day" becomes **The night before a service or Feast day**, with the same time and **Turn it off**.

### The reminder

"A service is tomorrow", at her time (7:00 pm), for the next 30 days, tag `svc-20270109`. Not sent on an evening that already has "Your plan for tomorrow". Tapping it opens that day's service (`/#svc=2027-01-09`: `sw.js`, `session.js`, and `app.js`'s Back check beside `#plan=`). Changing a time, a day or **No service this day** sends the list again.

### Watch for

- `cleanFeastSvc`, `svcFind`, `svcForm`'s way back and the note box all assume the Feast; each needs the general day. S2's tests must pass unchanged.
- The prototype build puts every file in one scope and drops `export { … }` lines, so S2's rules stay in `core/feast.js` and `core/services.js` imports them.
- The same record opens from the Feast page, the planner, Today, the calendar and Services; Back returns to where she came from.
- Everything works on a helper's phone too (CLAUDE.md 1b). The phone reminder itself goes to her phones, as all her reminders do today.

### Checks

Tests: each kind of day in 2026 to 2028, a holy day on a Saturday, Passover's evening, a changed usual time leaving the past alone, a Feast Sabbath counted once, two phones marking one service, and the reminder list. Prototype sample: a speaker for Sat 12/05 and a few marked Sabbaths, so **See Saturday** shows the day. Side-by-side steps are written now and run when Jen asks for the pull request.

### Not in S1

Pasting the congregation's speaker schedule (S2's paste is for the Feast's list), and anything from Feast Planner's catalog.

## Jen's answers (Dec 22)

6. **Fridays in winter:** the reminder stays at 7:00 pm all year, Fridays too.
7. **One merge:** the reminder fix (0.70.2) and S1 go in the same pull request.
