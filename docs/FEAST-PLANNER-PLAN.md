# Feast daily planner and journal (plan, Dec 3)

Jen's asks (Dec 3): "Feast plans. Gonna do a daily planner page. It's gonna be a printable report after and gonna have a journal section. 1) breakfast, lunch, dinner 2) church speaker for services and time 3) church activity for the day 4) other activity. Gonna connect into things to do and places to eat, and it's gonna have an in to log expenses against everything inside the planner. It's going to be the top card of the Feast page with other tiles beneath it." Then: "I don't think calendar would be the right place for this, right? It's less about work and appointments (except service times) and more about open time." And: "Make sure you look for opportunities to tie into other tables and info we keep to reduce typing."

**Status: planned only; nothing built yet, and nothing goes into the prototype or the app until Jen answers the questions in part 6.** Then prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required, every "done" day can be set to an earlier day, everything can be changed or removed, tiles rather than long pages, and tithes are never policed.

---

## 1. What she'll be able to do

- See a **planner card at the top of the Feast page**, above the tiles (Where I'm staying, Places to eat, Things to do, Friends going, Shared costs, Feast money).
- Open **any day of the Feast** and plan it: **Breakfast**, **Lunch**, **Dinner**, the **services** (time and speaker), the **church activity** and **other activities**.
- Pick each meal from **Places to eat** and each activity from **Things to do**, so nothing is typed twice.
- **Log an expense** from anything on the day, with the day, the place and the category already filled in.
- Write a **journal** for each day.
- **Print the Feast** afterwards as a report, one page per day, or save it as a PDF.

## 2. Where it lives

- **The Feast page, top card** (Jen, Dec 3). The tiles stay underneath, as they are now (Feast money still moves to the first tile from 2 days before to 2 days after the Feast).
- **Not on the calendar** (Jen, Dec 3): the planner is about open time, not appointments. The calendar shows only the **service times** (as `SERVICES-PLAN.md` already plans). A meal or activity with a time (a 6:30 dinner reservation) stays in the planner only (Jen, Dec 3: "she may want to plan times or blocks for things, but it's not really a calendar event, just a special little thing for one week out of the year"). Each Feast day on the calendar gets **Open this day's plan** next to **+ Log Feast expense**, and that opens the planner on that day. Meals and activities don't show on the calendar.
- **Later (Jen, Dec 3), not in this plan:** during the Feast, the Feast page gets its own main button in the bottom bar.

### The card

Before the Feast:

> **Your Feast days**
> Fri 10/15 · Sat 10/16 · **Sun 10/17** · … · Sat 10/23 (a row of day chips; each opens that day)
> 5 of 9 days planned · 3 dinners still open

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

- The day's services, each with its **time** and **planned speaker**, then **Went**, **Watched online** or **Missed** once it's started. These are the same `services` records `SERVICES-PLAN.md` S2 plans, not a copy.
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
- Picking a place for a day also counts as the place's **Plan for** day, so Places to eat shows "Planned Mon dinner" without typing it again. A place can be on more than one day (breakfast at the same diner twice).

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

- **Who paid?** on the same step, with three choices that each go to a table she already has:
  - **I paid**: a second tithe expense (or My own money), as now.
  - **We split it**: a shared cost (Shared costs), split with who's going, with the second tithe choice as now.
  - **Someone else paid**: a Paid for me entry ("Jen paid for dinner at the Crab Shack"), never touching her money.
- The strip then shows "Spent $64 · planned about $112", or "Jen paid".
- The day's foot: "Spent today $176" with each part, and Feast money's day budget ("$43 left for today").

### Journal

- A big box for the day, at the bottom: **How was today?**
- Already filled in above it, so she doesn't write it twice:
  - her **How I feel** face and symptoms that day (from How I feel, if she checked in),
  - who spoke and the sermon titles (from Services and Bible study),
  - where they ate, stars and who ate what (from How was it?),
  - what they did,
  - what was spent.
- **Add a photo** (one or a few), kept with her records as receipt photos are.
- **Later** is fine: an empty journal never nags.

## 4. The report (to print or save as a PDF)

**Print** on the planner card (and under each Past Feast), using the same print page as the Feast report:

- **Cover:** "Feast of Tabernacles 2027 · Panama City Beach, FL", the dates, where she stayed, who went.
- **One page per day:** the day and holy-day name; the services with times, speakers and Went or Missed; each meal with the place, stars and who ate what; the church activity and other activities; what was spent that day and who paid; the journal and its photos.
- **Last page:** the Feast report's money summary (planned and spent per category, paid back by others, second tithe left), so one print covers the whole Feast.
- Before the Feast, the same print gives a **plan to carry** (each day's times, places and addresses, no money or journal).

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

- `feast_days`: one per Feast day, id `feastday-2027-10-18` (so two phones make the same one): `{ year, date, journal, photos: [file ids] }`.
- `feast_plans`: one per planned thing on a day, so two phones never clash: `{ year, date, slot: 'breakfast' | 'lunch' | 'dinner' | 'church' | 'other', place (a `feast_places` id) | stay | friend | recipe | words, time, until (end of a block, or ''), who: [people and families], note }`.
- `tithe_expenses`, `feast_shared` and `feast_gifts` gain `plan` (the `feast_plans` id) so the strip shows what was spent and who paid.
- `services` as `SERVICES-PLAN.md` has them.
- No Worker change and no migration.

---

## 6. Questions for Jen

1. **Which days?** Only the Feast's 8 days, or from her check-in day to check-out day (travel days too, as Where I'm staying already knows)? I'd say check-in to check-out.
2. **Services: fold S2 into this?** The services plan has S1 (Sabbaths and holy days all year) and S2 (the Feast's services on their own tile). I'd drop S2's separate tile and put the Feast's services in the planner instead, so there's one place for them. S1 stays as planned.
3. **A place's "Plan for" day:** today a place has one planned day. Should the planner replace it (a place shows every day it's planned, "Mon dinner, Thu breakfast"), with today's planned days moved into the planner? I'd say yes.
4. **Who paid?** Is **I paid / We split it / Someone else paid** on Log expense right, or should Log expense stay as it is?
5. **Journal photos:** yes or no? Each photo counts toward her storage.
6. **A plan to carry before the Feast:** print it too, or only the report afterwards?
7. **The night before:** a reminder ("Lifehack: your plan for tomorrow") with tomorrow's first time? Its words stay generic, like her other reminders. The services plan already has one at 7:00 PM, so this would replace it during the Feast, not add a second.
8. **Order:** after Find places with AI (0.60.0), or before it? Services S1 can come before or after.

## 7. Sessions (once Jen answers)

| Session | She'll be able to |
|---|---|
| **P1** | The planner card at the top of the Feast page and each day's page: meals from Places to eat (with the fitting ones first and about how much), the church activity, other activities from Things to do, services with times typed once and speakers from COGWA's list, Log expense on everything with who paid, and Open this day's plan on the calendar. |
| **P2** | The journal with what's already known filled in above it (and photos, if Jen says yes), and the Feast print: one page per day, the money page, and (if Jen says yes) the plan to carry. |

## 8. Build and check

- Prototype first (`public/prototype/proto.js`), then the app, with the screens in `screens/feastview.js` (shared word for word by both) and the rules in `core/feast.js`, with tests (`tests/feast.test.js`): which places come first for a meal on a weekday, about how much for who's going, a place on several days, an expense's day and place from a plan, the journal's filled-in lines.
- `tools/side-by-side.cjs` steps for the card (before, during and after the Feast), a day's page (empty, planned, and with spending), each part's form, Log expense from a plan, the journal and the print.
- README's "What works now" and the recap once merged.
