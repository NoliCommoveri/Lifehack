# Feast daily planner and journal (plan, Dec 3)

Jen's asks (Dec 3): "Feast plans. Gonna do a daily planner page. It's gonna be a printable report after and gonna have a journal section. 1) breakfast, lunch, dinner 2) church speaker for services and time 3) church activity for the day 4) other activity. Gonna connect into things to do and places to eat, and it's gonna have an in to log expenses against everything inside the planner. It's going to be the top card of the Feast page with other tiles beneath it." Then: "I don't think calendar would be the right place for this, right? It's less about work and appointments (except service times) and more about open time." And: "Make sure you look for opportunities to tie into other tables and info we keep to reduce typing."

**Status: Jen answered every question on Dec 3 (part 6). P1 built Dec 3 (version 0.60.0, see "P1 as built" at the end); P2 built Dec 3 (version 0.61.0, "P2 as built"); P3 built Dec 3 (version 0.62.0, "P3 as built"); Find places with AI is replaced by Feast Planner's catalog (Jen, Dec 22). Dec 3 (Jen): the journal is a tile as well as Log journal entry on the planner, several entries a day (part 3, Journal).** Then prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required, every "done" day can be set to an earlier day, everything can be changed or removed, tiles rather than long pages, and tithes are never policed.

---

## 1. What she'll be able to do

- See a **planner card at the top of the Feast page**, above the tiles (Where I'm staying, Places to eat, Things to do, Friends going, Shared costs, Feast money).
- Open **any day she's there, travel days included**, and plan it: **Breakfast**, **Lunch**, **Dinner**, the **services** (time and speaker), the **church activity** and **other activities**.
- Pick each meal from **Places to eat** and each activity from **Things to do**, so nothing is typed twice.
- **Log an expense** from anything on the day, with the day, the place and the category already filled in.
- Keep a **journal**: a **Journal** tile on the Feast page, and **Log journal entry** on each day of the planner, as many entries a day as she likes (Jen, Dec 3).
- **Print the Feast** afterwards as a report, one page per day, or save it as a PDF.

## 2. Where it lives

- **The Feast page, top card** (Jen, Dec 3). The tiles stay underneath, as they are now (Feast money still moves to the first tile from 2 days before to 2 days after the Feast).
- **Not on the calendar** (Jen, Dec 3): the planner is about open time, not appointments. The calendar shows only the **service times** (as `SERVICES-PLAN.md` already plans). A meal or activity with a time (a 6:30 dinner reservation) stays in the planner only (Jen, Dec 3: "she may want to plan times or blocks for things, but it's not really a calendar event, just a special little thing for one week out of the year"). Each Feast day on the calendar gets **Open this day's plan** next to **+ Log Feast expense**, and that opens the planner on that day. Meals and activities don't show on the calendar.
- **Later (Jen, Dec 3), not in this plan:** during the Feast, the Feast page gets its own main button in the bottom bar.

### Arriving and leaving (Jen, Dec 3: "all days she's there, travel included")

The trip gets **Leaving home** and **Back home** days, shown at the top of the planner card ("Leaving Thu 10/14 · Back Sun 10/24 · **Change**"). Nothing to type the first time, because they're filled from what she already keeps, the first that has an answer:

1. **Where I'm staying**: the earliest check-in and the latest check-out.
2. **Time off**: her Feast time off (the holy-day Add with **+ Day before** and **+ Day after**).
3. **The Feast itself**: the first day through the Last Great Day.

Once she changes them they're hers and stay put. Changing a stay or her time off afterwards never moves them, but the card says "Your hotel's check-in is Wed 10/13. **Start then?**" when they disagree. Travel days are marked "Travel day" on their page and have the same parts (meals, other activities, journal); services and the church activity show only on Feast days.

### The card

Before the Feast:

> **Your Feast days**
> Leaving Thu 10/14 · Back Sun 10/24 · **Change**
> Thu 10/14 · Fri 10/15 · Sat 10/16 · **Sun 10/17** · … · Sun 10/24 (a row of day chips, travel days in a lighter color; each opens that day)
> 5 of 11 days planned · 3 dinners still open

During the Feast, it shows **today** (and its chips stay underneath):

> **Day 3 · Mon 10/18**
> 10:00 Service · Mr. Jones
> Breakfast · Waffle House
> 12:30 Lunch · open (**Pick a place**)
> 2:00 Seniors' luncheon
> Dinner · Crab Shack · 6:30
> Spent today $112 · $43 left for today (from Feast money's day budget)

After the Feast: "Your Feast journal · 9 days · **Print**", and the card moves with the year under Past Feasts.

## 3. One day's page

Title "Mon 10/18 · Day 3 of 8" ("First holy day" or "Last Great Day" on those days). **‹** and **›** go to the day before and after. Each part is a strip with its own **+**. An empty part offers, never demands ("Would you like to plan lunch?").

### Services (from the services plan)

- The day's services, each with its **time** and **planned speaker**, then **Went**, **Watched online** or **Missed** once it's started.
- **Two doors, one set of records** (Jen, Dec 3): the **Services** tile on the Feast page stays, showing the whole Feast (`SERVICES-PLAN.md` S2); the planner shows one day. Both read and change the same `services` records, so marking Went on the planner shows on the tile and the other way round.
- **Times typed once:** the Feast site's times ("Every day 10:00; also 2:00 on the holy days") fill every day. A day can be changed on its own.
- **Speaker** from COGWA's ministers (as Bible study does): typing "Jon" finds Mr. Jon Smith. A new name goes into her own speakers, so it's in Bible study too.
- **Paste the Feast's speaker list** once, to fill every day; each name is matched and confirmed, never guessed.
- **Missed because Sick** opens How I feel's Sick and symptoms, as the services plan says.
- **Add the sermon to Bible study** after Went or Watched online, with the day, speaker and congregation filled in.

### Breakfast, Lunch, Dinner

Each meal is a strip: **Where**, and if she likes a **time**, **who's going** and a **note**.

**Times and blocks** (Jen, Dec 3), on meals and activities alike: a start time ("6:30") or a block ("1:00 to 4:00, beach"), always optional. The day's page lists timed things in order with the untimed ones under their part, and a block shows its length ("3 hrs"). They never go on the calendar and never make a reminder of their own.

- **Where** is picked, not typed:
  - **Her places to eat**, as chips. The ones that fit come first: places she planned for this day, then places with a menu item they want served on this weekday ("Prime rib today"), then places with that cuisine she tagged as the meal ("Breakfast" cuisine first for breakfast).
  - **At the hotel**, using her stay's name ("Hampton Inn breakfast"), from Where I'm staying.
  - **Eat in** (the room or a friend's), with a recipe from her recipe box if she likes.
  - **With friends**: a friend going, from Friends going ("Dinner at the Millers' condo").
  - **A new place**: just the name and cuisine, saved to Places to eat (as Log Feast expense does).
  - **Find with AI** (once Find places with AI is built, 0.60.0): searches for this meal near her site, clean food only.
- **Who's going** starts with her Feast people and the families going (from the trip), as chips.
- **About how much**: worked out from the place's adult and kid cost and who's going ("About $112"), never typed.
- **The planner takes over a place's Plan for day** (Jen, Dec 3). Picking a place for a day shows on Places to eat as "Mon dinner, Thu breakfast", and the place's own page lists them, with **Plan it** opening the planner. A place can be on any number of days. A place already planned for a day (the one-day field today) shows on that day's planner as "Planned for today: Crab Shack. **Breakfast · Lunch · Dinner**", one tap to put it in a meal; nothing is moved without her.

### Church activity

- **What** ("Family dance", "Seniors' luncheon", "Teen beach day"), **time**, **where**, **cost** if any, **note**.
- Names she used in past Feasts come up as chips, so each year is mostly taps.
- She can put it on several days at once ("Teen activity, every day 1:00").

### Other activities

- One or more per day, picked from **Things to do** as chips (planned for this day first, then by category), or **A new thing to do** (name and category, saved to Things to do), or just words ("Nap", "Pool time").
- Time, who's going (as meals), about how much (from the thing's adult and kid cost), note.
- **Shared with friends**: a friend going from Friends going, as on meals.

### Log expense, on everything

Every meal and activity has **Log expense**. It opens **Log Feast expense** (0.59.0) with the day, the place or thing, and the category (Food, Entertainment) already picked, so she only types the amount and taps **Paid with**. After saving, **How was it?** opens as it does now (stars, who ate what, would go again).

- **Who paid?** (Jen, Dec 3: yes) on the same step, with three choices that each go to a table she already has:
  - **I paid**: a second tithe expense (or My own money), as now.
  - **We split it**: a shared cost (Shared costs), split with who's going, with the second tithe choice as now.
  - **Someone else paid**: a Paid for me entry ("Jen paid for dinner at the Crab Shack"), never touching her money.
- The strip then shows "Spent $64 · planned about $112", or "Jen paid".
- The day's foot: "Spent today $176" with each part, and Feast money's day budget ("$43 left for today").

### The night before (Jen, Dec 3: yes)

From the evening before Leaving home through the evening before Back home, one reminder each night at her services reminder time (7:00 PM unless she changes it): "Lifehack: your plan for tomorrow." It replaces the services reminder on those nights, never adds a second one. Tapping it opens tomorrow's page. Settings → Reminders can turn it off. Like her other reminders, the words never say what's planned.

### Journal (Jen, Dec 3: a tile, and Log journal entry on the planner, several a day)

- **Its own tile on the Feast page:** **Journal**, beside the other tiles ("6 entries · 4 days", or "Write about your Feast"). It opens the whole Feast's journal, newest day first, each day with its entries and **Log journal entry**.
- **On the planner:** each day's page has **Log journal entry** (and the card has it on today). It opens a new entry for that day; the day can be changed to an earlier one.
- **As many entries as she likes on one day** (Jen, Dec 3: "multiple accepted for a single day"): each is its own record with the time it was written ("8:40 pm"), so "after services" and "after dinner" are two entries, and two phones never clash. Each can be changed or removed (Undo).
- An entry: **How was it?** (her words), and **Add a photo**.
- Already known, shown above the day's entries so she doesn't write it twice:
  - her **How I feel** face and symptoms that day (from How I feel, if she checked in),
  - who spoke and the sermon titles (from Services and Bible study),
  - where they ate, stars and who ate what (from How was it?),
  - what they did,
  - what was spent.
- **Add a photo** (Jen, Dec 3: yes, compressed): up to 6 an entry, shrunk on her phone to 1,200 px before they're locked and saved (about 150 KB each, smaller than receipt photos), kept with her records as receipt photos are. Settings → Data use counts them.
- **Later** is fine: an empty journal never nags.

## 4. The report (to print or save as a PDF)

**Print** on the planner card (and under each Past Feast), using the same print page as the Feast report:

- **Cover:** "Feast of Tabernacles 2027 · Panama City Beach, FL", the dates, where she stayed, who went.
- **One page per day:** the day and holy-day name; the services with times, speakers and Went or Missed; each meal with the place, stars and who ate what; the church activity and other activities; what was spent that day and who paid; the journal and its photos.
- **Last page:** the Feast report's money summary (planned and spent per category, paid back by others, second tithe left), so one print covers the whole Feast.
- **A plan to carry** (Jen, Dec 3: yes): before and during the Feast, **Print** gives each day's times and blocks, services and speakers, places with addresses and phone numbers, and where she's staying with its confirmation number. No money and no journal.

## 5. How it ties into what she already keeps

| What's on the planner | Comes from | So she doesn't type |
|---|---|---|
| The days, which are holy days | `holy_days` (the Feast's days) | The dates |
| Service times and speakers | `services` (`SERVICES-PLAN.md`), COGWA's ministers, her own speakers | Speaker names, times each day |
| Missed because sick | How I feel (`feel`) | Symptoms twice |
| Sermon notes | Bible study sermons | The sermon twice |
| Meals and activities | `feast_places` (eat and do) | Names, cuisine, addresses, links |
| Which place fits the day | `feast_places.items` (menu items and the days they're served), `day` | Looking it up |
| About how much | `feast_places.costAdult`, `costKid`, and who's going (`feast_trips`, `families`) | The estimate |
| At the hotel | `feast_stays` | The hotel's name |
| Eat in | recipes | The recipe |
| With friends, who's going | `feast_friends`, Feast people, families, Contacts | Names |
| Log expense | `tithe_expenses` (with `place` and `day` filled in), Paid with | The place, day, category |
| We split it | `feast_shared` | The split |
| Someone else paid | `feast_gifts` | Who and what |
| How was it? | `feast_places` (stars, who ate what, would go again) | Already there |
| Today's budget | Feast money's day budget | The sum |
| Church activity names | Past Feasts' planners | Last year's names |
| Report's money page | The Feast report (0.59.0) | Nothing new |

### New records (encrypted and synced, one record per thing)

- `feast_trips` gains `leave` and `home` (days, or '' to use stays, time off or the Feast's dates).
- `feast_journal`: one per journal entry (Jen, Dec 3: several a day), so two phones never clash: `{ year, date, at (the time written, 'HH:MM'), text, photos: [file ids] }`.
- `feast_plans`: one per planned thing on a day, so two phones never clash: `{ year, date, slot: 'breakfast' | 'lunch' | 'dinner' | 'church' | 'other', place (a `feast_places` id) | stay | friend | recipe | words, time, until (end of a block, or ''), who: [people and families], note }`.
- `tithe_expenses`, `feast_shared` and `feast_gifts` gain `plan` (the `feast_plans` id) so the strip shows what was spent and who paid.
- `services` as `SERVICES-PLAN.md` has them.
- No Worker change and no migration.

---

## 6. Jen's answers (Dec 3)

1. **Which days?** All days she's there, travel included, with arriving and leaving set as part 2 says.
2. **Services:** keep the **Services** tile for the whole Feast; the planner shows one day. Two doors to the same records.
3. **A place's Plan for day:** the planner takes it over; a place can be on several days.
4. **Who paid?** Yes: I paid, We split it, Someone else paid.
5. **Journal photos:** yes, compressed.
6. **A plan to carry:** yes, print it.
7. **The night before:** yes, "your plan for tomorrow", replacing the services reminder those nights.
8. **Order:** before Find places with AI. So the planner is 0.60.0 to 0.62.0, and Find places with AI moves to 0.63.0.

## 7. Sessions

| Session | She'll be able to |
|---|---|
| **P1** (0.60.0) | The planner card at the top of the Feast page, with Leaving home and Back home; each day's page: meals from Places to eat (fitting ones first, about how much), At the hotel, Eat in, With friends, the church activity, other activities from Things to do, times and blocks, Log expense on everything with Who paid?, a place on several days, and Open this day's plan on the calendar. |
| **P2** (0.61.0) | The Feast's services (`SERVICES-PLAN.md` S2): the **Services** tile for the whole Feast and the services on each day's page (the same records), times typed once, speakers from COGWA's list and a pasted speaker list, Went, Watched online or Missed, sick tied to How I feel, Add the sermon to Bible study, and the night-before reminder "your plan for tomorrow". |
| **P3** (0.62.0) | The journal: a **Journal** tile on the Feast page and **Log journal entry** on each day of the planner, as many entries a day as she likes (Jen, Dec 3), with what's already known shown above them and up to 6 photos an entry; the plan to carry, and the Feast print afterwards (cover, a page per day with all its journal entries, the money page). |

Find places with AI is replaced by Feast Planner's catalog (Jen, Dec 22). Sabbath and holy-day services all year (S1) come next, on the same records P2 makes.

## 8. Build and check

- Prototype first (`public/prototype/proto.js`), then the app, with the screens in `screens/feastview.js` (shared word for word by both) and the rules in `core/feast.js`, with tests (`tests/feast.test.js`): which places come first for a meal on a weekday, about how much for who's going, a place on several days, an expense's day and place from a plan, the journal's filled-in lines.
- `tools/side-by-side.cjs` steps for the card (before, during and after the Feast), a day's page (empty, planned, and with spending), each part's form, Log expense from a plan, the journal and the print.
- README's "What works now" and the recap once merged.

## Filling it in: the card and the day's page (Jen, Dec 3: "do it that way")

- **The card** is for looking and one-tap jobs: **‹ ›** flip through the days right on the card, **Pick a place** fills an open meal, and (P2) **Went** marks a service.
- **The day's page** is for planning: **Plan this day** or any line on the card opens it, with the same **‹ ›** at the top and the days as a row of chips under them (travel days lighter) to jump straight to one. Adding, changing and removing, Log expense, and (P3) **Log journal entry** are there.
- **The journal is also a tile** (Jen, Dec 3): the whole Feast's entries in one place.
- The planner is not a tile: tiles open a whole part of the trip (Services and Journal among them); the planner is one day at a time.

## P1 as built (Dec 3, version 0.60.0)

- **The card** (`plannerCardHtml` in `screens/feastview.js`, shared word for word by the app and the prototype): Leaving and Back with **Change**, the hotel's dates offered when hers differ ("Start then?", "End then?"), ‹ day ›, the day in time order (a plan's time, else its part's usual time: breakfast 8, lunch 12, church activity 1, other 2, dinner 6) with each open meal and **Pick a place**, what was spent (with the day's budget on today, from Feast money), **Plan this day**, and "5 of 10 days planned · 3 dinners still open". It opens on today while she's there; before, on the first day with a meal open; after, on the first day.
- **The day's page:** ‹ day › with "Travel day", "First holy day", "Day 3 of 8" or "Last Great Day", the days as chips, places picked for that day the older way ("Planned for this day: The Crab Shack" with **Breakfast · Lunch · Dinner** or **Add it**, and **Not this day**), then Breakfast, Lunch, Dinner, Church activity (Feast days only) and Other activities, each with **Add** (a meal only while it's empty), every plan with its time or block, who's going, about how much, note, what was spent or who paid, and **Log expense**; then what was spent that day.
- **A plan's form:** Which day (chips), What part of the day, then for a meal: her places to eat (planned that day first, then "Prime rib today", then the cuisine named for the meal), **At Hampton Inn**, **Eat in** (with her recipe box), **With Cousin Beth** (friends going), **A new place to eat**, or her words; for an activity the same with Things to do; for a church activity: What (with names from past Feasts as chips), Where, and **Also on** other Feast days. Then Time and Until, Who's going (Me, families, her Feast people and friends going; her trip's Going to start), about how much (a place's prices for who's going, or her own guess) and a note.
- **Log expense** from a plan opens Log Feast expense at **Who paid?**: **I paid** goes on with the day, place and category filled in (Food for a meal, Entertainment for the rest); **We split it** opens Shared costs' form filled in (what, day, who's going) and **Someone else paid** opens Paid for you's form; both come back to the day.
- A place's page lists its planned days with **Plan it**; Places to eat says "Planned Mon dinner, Thu breakfast" and sorts by it. The calendar's Feast days have **Open this day's plan**.
- Records as built: `feast_plans` (as part 5, plus `where` for a church activity), `feast_trips.leave` and `.home` ('' while worked out), and `plan` on `tithe_expenses`, `feast_shared` and `feast_gifts`. Rules in `core/feast.js` (the daily planner section), tests in `tests/planner.test.js`. No server change and no migration.
- Not yet: the Feast's services (P2) and the journal and prints (P3), as planned.


## P2 as built (Dec 3, version 0.61.0)

- **Service times, typed once:** the Feast's **Services** tile (and the planner, while none are set) asks "What time are services?": **Every day** (10:00) and **Also on the holy days** (2:00, optional; the first holy day and the Last Great Day). They fill every Feast day. Kept on the Feast trip (`feast_trips.svc`), so each year has its own.
- **A service** shows its time, its speaker ("Speaker not known yet" until one is picked) and, once it's started, **Went**, **Watched online** or **Missed** (one tap for Went and Watched online, with Undo; Missed asks **Why?**: Sick, Weather, Travel, Car trouble, Work, Other with her words). Tapping it opens the service: its time (a day changed on its own keeps its own), the speaker, what happened, a note, and **No service this day**.
- **Speaker** from COGWA's ministers and her own speakers, as Bible study: typing "Jon" finds Mr. Jon Smith; **Add "Jon Rivers"** puts a new name in her own speakers, so it's in Bible study too.
- **Missed because Sick** shows "You said you were sick that day in How I feel (Headache, Cough)" when she already checked in sick; otherwise it asks the face and the symptoms and saves one How I feel check-in for that day.
- **Add the sermon to Bible study** under a service she went to or watched: Bible study's Sermon form with the day and the speaker filled in, back to the day after saving. The service then shows "Sermon in Bible study: Matthew 5" (a sermon that day by that speaker; for a service with no speaker, that day's other sermon).
- **Paste the speaker list:** one box for the Feast's list as it was sent ("Mon 10/18 10:00 Jon Smith", or a day's line with its services under it). Each line shows the service it goes to and the speakers it could be; one that matches only one speaker is picked already, the rest she picks (or **As typed**, or **Skip**), and **Save** puts them in. Nothing is guessed: a name matching two speakers waits for her.
- **On the planner:** each Feast day's page starts with **Services**; the card lists them in time order with the meals ("10:00 am Service · Mr. Jon Smith") and, once one has started on today, **Went**.
- **The Services tile** shows the whole Feast, a day per row with both services on the holy days, and "Went 5 · Watched online 1 · Missed 1 (sick 1)" after.
- **The night before:** "Your plan for tomorrow", at 7:00 PM, every evening from the night before Leaving home to the night before Back home. Settings → Reminders has **The night before a Feast day** with the time and **Off**. Tapping it opens tomorrow's page on the planner.
- Records as built: `feast_trips.svc` `{ every, holy }`, and `services` `{ date, slot (1 or 2), kind: 'feast', time, speaker (Bible study's speaker reference) | null, speakerText, status, why, whyText, note, feel (a check-in id) | null, off }`, id `svc-2027-10-18-1`; the reminder time in her settings (`svcRemind`, '19:00' unless changed, '' for off). No server change and no migration.
- Not yet: Sabbath and holy-day services all year and on the calendar (`SERVICES-PLAN.md` S1, on the same `services` records).


## P3 as built (Dec 3, version 0.62.0)

- **The Journal tile** on the Feast page, after Services ("3 entries · 2 days", or "Write about your Feast"): the whole Feast, newest day first, each day she's been there (travel days too, nothing after today) with what's already known about it, its entries, and **Log journal entry**. Before she leaves: "Your journal starts Fri 10/15, the day you leave home."
- **Already known** (`journalKnown` in `core/feast.js`), shown small above a day's entries and on the entry's form ("Already kept for this day"): How I feel that day ("How you felt: 🙂 Good · Headache"), each service ("10:00 am service · Mr. Gary Black · Went · Sermon: Living in booths"), each meal and activity planned (with the place's stars and who ate what once they went), places marked went that day and not planned ("Ate at Sunrise Café · 4★"), "Spent $112" and "Jen paid for Dinner at the Crab Shack ($64)".
- **On the planner:** each day's page ends with **Journal** once the day has come (its entries and **Log journal entry**); the card has **Log journal entry** on today, and **Print**. After the Feast the card's last line is "Your Feast journal · 3 entries · 2 days", which opens the journal.
- **An entry:** Which day? (the days she's been there; it can be moved to an earlier one), **How was it?** (her words), "Written 8:40 pm", and up to 6 photos with **Add a photo** (the camera or her photos, shrunk to 1,200 px on her phone, locked and sent like receipt photos), each with See it and Take it off. Words or a photo, either is enough. Tapping an entry changes it; **Remove** and every save have Undo, and a photo taken off is kept until the Undo is gone.
- **Print** (`feastPrint`): **The plan to carry** or **The whole Feast**, picked at the top; the plan to carry before and during the Feast, the whole Feast after. The plan to carry: the Feast and Leaving and Back; where she's staying with the address, phone, check in and out and confirmation number; each day's services and plans in time order with their times or blocks, places' addresses and who's going. No money and no journal. The whole Feast: a cover (site, dates, where she stayed, who went, how many entries), a page per day (what's known, then the journal with its photos), and the Feast report's money last.
- Records as built: `feast_journal` `{ year, date, at, text, photos: [{ id, kind: 'photo' }] }`, one per entry. No server change and no migration.
