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

## Still open

5. **Order:** where does this go: after families and Find places with AI (planned), or sooner?
