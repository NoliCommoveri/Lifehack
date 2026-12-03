# Tithes overview and Log a Feast expense (plan, Dec 3)

Jen's ask (Dec 3): "A tithes/financials overview: how much money she has in tithes (second tithe bank account plus envelopes marked for second tithe), and progress bars against the Feast plan for how much she's spent in each category. Plus a **Log Feast expense** that asks which account or envelope, asks if it's for one of her listed restaurants or activities or a new one, then collects the place's after info (rating, what we got, and so on). Trace all the tables and connections for the Feast and second tithe. Propose more."

**Status: built Dec 3 (version 0.59.0), in the prototype and the app in the same pull request. See "As built" at the end.** Find places with AI moves to 0.60.0.

---

## 1. What's there now: every table and how they connect

All of these are encrypted records on her phone, synced through the Worker's one `records` table (the Worker never sees inside them). Bank balances come from SimpleFIN through the Worker, locked for her phone only. A helper's phone never gets balances.

### Money coming in

| Table | What one record is | Feeds |
|---|---|---|
| `paychecks` | A paycheck she recorded (Money → I got paid, or the Tithes calculator): `{ payday, total }` | 10% of each is second tithe saved, and 10% is first tithe due |
| `tithe_setup` (one record) | What she had when she started: `{ since, secondNow, firstPaid, counted }` | The running number's starting point; paydays on or before `since` aren't added twice |
| `tithe_first` | First tithe she paid, typed by hand or Sent on the calculator: `{ date, amount, note }` | First tithe paid and still to pay. Starts again at $0 after each Last Great Day |
| `checks` | A check she wrote; one can be `from: { firstTithe }` | First tithe sent by check |
| `tithe_moves` | A paycheck's second tithe moved into her second tithe account: `{ payday, amount, on, auto, tx, undone }` | The **Second tithe account** card (still to move, Paid it, On its way). It doesn't change the balance: it's the same money in its own account |

### Where her second tithe is

| Table | What one record is | Feeds |
|---|---|---|
| `bankLinks` | One per bank account: `to: 'tithe'` marks it her second tithe account (`since` the day she picked it) | Its live balance counts as second tithe |
| `cash` | A cash envelope: `{ name, amount, tithe }`. `tithe: true` marks it second tithe cash | Its cash counts as second tithe |
| `cash_moves` | Each put-in and take-out of an envelope. A take-out with `from: { titheExpense }` was a second tithe expense paid with that cash | The envelope's cash is the sum of its moves |

**Second tithe left**, on her phone, is what's really there: every second tithe account's balance plus every second tithe envelope's cash (`heldFor`). Only where balances aren't known (a helper's phone) does it use the running number: start + 10% of paychecks − expenses (`titheSummary.ledger`).

### Money going out (second tithe)

| Table | What one record is | Feeds |
|---|---|---|
| `holy_plan` | One per tithe year: dollars for Passover, Unleavened Bread, Pentecost, Trumpets, Atonement, and the **Feast plan** (a total, and up to 12 categories in dollars or percent; Other always stays) | Holy day plan, "Will I have enough?", the Feast's bars |
| `tithe_expenses` | `{ date, holyDayId, catId, amount, over, note, env?, file? }`. `catId` only for the Feast. `over` is the part more than what was left ("from my own money"). `env` when paid with second tithe cash | Spent per holy day and per Feast category (`spentBy`), Second tithe history, Money → Spending by event |

Where a second tithe expense is made today: Tithes → **+ Second tithe expense**, the calendar's holy days (**+ Second tithe expense**), and the Feast's Shared costs ("Was this from your second tithe? Yes").

### The Feast trip (Holy Days → Feast of Tabernacles)

| Table | What one record is | Tied to money? |
|---|---|---|
| `feast_trips` | One per Feast year: site, her Feast people, who's going (me and families) | No |
| `feast_stays` | Where she's staying, with a `cost` | **No.** The hotel's cost isn't a tithe expense unless she types it again |
| `feast_places` | A place to eat (`kind: 'eat'`) or thing to do (`'do'`): cuisine or category, about how much per adult and kid, menu items and days, others' stars, our stars, who ate what, day planned, `went` | **No.** A place's estimate is never compared with what she spent there |
| `feast_friends` | Someone going, at her site or another | No |
| `feast_shared` | A cost she shared, split evenly, by people or by amounts; `titheExpense` points at the second tithe expense saved with it | Yes: one link, to `tithe_expenses` |
| `feast_backs` | One payback (or "I'll cover it"): `to: 'cash' \| 'account' \| 'own' \| 'covered'`, `env` | A payback put back with her second tithe comes off what the Feast plan counts as spent (only her share counts); into cash also adds a `cash_moves` put-in |
| `feast_gifts` | Something someone paid for her | Never touches money |
| `families`, `contacts` | Who's going, heads for costs and splits | Feed `feast_shared` splits and place totals |

### The picture

```
paychecks ──10%──▶ second tithe saved ─┐                       ┌─▶ Feast plan bars (spentBy, at the Feast only)
          ──10%──▶ first tithe due     │                       │
tithe_first ─────▶ first tithe paid    │                       ├─▶ Holy day plan rows
tithe_moves ─────▶ "still to move"     │                       ├─▶ Second tithe history
                                       ▼                       ├─▶ Money → Spending by event
bankLinks(to:'tithe') ─balance─▶ SECOND TITHE LEFT ◀── tithe_expenses ◀── feast_shared (titheExpense)
cash(tithe) + cash_moves ─cash─▶                      │     ▲                   │
                                                      │     └── feast_backs (to cash/account: her share only)
                                                      └─env─▶ cash_moves take-out
holy_plan ───▶ planned per holy day and per Feast category

feast_trips · feast_stays (cost, not linked) · feast_places (estimates, stars, who ate what; not linked) · feast_friends · feast_gifts
```

### Gaps the trace turned up

1. **The category bars only show during the Feast** (Tithes, "See it at the Feast"). The rest of the year she can't see spent against plan per category, though she books ahead (hotel deposits).
2. **A Feast expense doesn't know the place.** Nothing ties "Crab Shack, $64" in Tithes to the Crab Shack on Places to eat, so the place never shows what it really cost, and logging the expense doesn't offer to mark it went, rate it or record who ate what.
3. **Paid with offers only cash envelopes** ("Card or bank" or an envelope). Her second tithe account isn't a choice by name, so nothing records which account paid.
4. **A stay's cost is typed twice**: once on Where you're staying, once as a Lodging expense, with nothing linking them.
5. **A place's "about $25 adult" is never compared** with what was spent.
6. Small drift found while tracing (fixed when this is built): the prototype's Second tithe history lists every year's expenses and always says "What you had when you started"; the app shows only this tithe year and says "Carried from last year" once she's past her first year. The app is right.

---

## 2. What Jen asked for, in detail

### 2a. Feast money: a page of its own, a tile on the Feast trip page (Jen, Dec 3)

Jen (Dec 3): "I want this specific page for her to interact with during the Feast. I don't want it crowding her view the rest of the year. I DO want her to be able to go there and view it other times of year. Do it as a tile on the Feast of Tabernacles page."

So nothing changes at the top of Tithes or on Today. The overview is its own page, **Feast money**, reached from the Feast trip page (Holy Days → Your Feast trip).

**The tile.** A sixth tile on the Feast trip page, **Feast money** (the tithe icon), which makes three rows of two. It replaces today's **Feast money** button under the tiles (that button opened Tithes' Feast plan; the page links there now). The **Feast money** button on the Holy Days page opens this page too, so both lead to the same place. The tile's small line:
- the rest of the year: "Second tithe $1,642 · $1,240 of $3,000 spent";
- during the Feast (2 days before through 2 days after, as Tithes' at-the-Feast card): "$1,578 left · day 3". During those days the tile moves to the first spot, so it's the first thing she sees.

**The page** (title "Feast money 2027"), from top to bottom:

- **+ Log Feast expense**: a big button, first on the page (see 2b).
- **Second tithe** (big): $1,642.18
  - One line per second tithe account: "Truist savings · $1,442.18"
  - One line per second tithe envelope: "Feast cash · $200.00"
  - Each line opens that account's or envelope's page.
  - On a helper's phone (no balances): "About $1,642 from what's recorded", as on Tithes now.
- **Feast plan · Oct 16 to 23, 2027**
  - A bar for the whole Feast: "Spent $1,240 of $3,000", then "$1,760 left to spend · about $2,402 you'll have by then" (before the Feast).
  - A bar per category with anything planned or spent: "Lodging $1,240 of $1,400", "Food $0 of $800", … A category over plan shows its bar full in amber with "$40 over".
  - A payback put back into second tithe still counts only her share (as now).
  - At the Feast: "Day 3 of 8" above the bars.
  - **Change the plan** opens Tithes' Feast plan.
- **Owed to you**: "$650 (Jen $400, Sue $250)", only when something's owed (opens Shared costs).
- **Spent at the Feast**: that Feast's expenses, newest first: "Sat 10/18 · Crab Shack · Food · Feast cash · $64", each opening the expense (Delete as in Tithes). Own-money ones say "my own money".

For a past Feast (opened from Past Feasts), the same page shows that year's plan, bars and expenses, and today's second tithe isn't shown; Log Feast expense shows only through 14 days after it (as late receipts can be logged now).

The Tithes screen keeps everything it has now, including its at-the-Feast card and **+ Second tithe expense**.

### 2b. Log Feast expense

On the Feast money page (**+ Log Feast expense**), and on each Feast day on the calendar. Each step is one screen with big buttons; she can go back to any step. Steps in order:

1. **How much?** The number pad, as now, with "Second tithe left after this".
2. **Paid with** (always asked, one picked to start: the last one she used):
   - each second tithe account by name ("Truist savings"),
   - each second tithe envelope ("Feast cash · $200 in it"), which takes the cash out as now,
   - **Card or another account** (still second tithe; nothing comes out of an envelope),
   - **My own money** (not second tithe: kept as a Feast cost on the place, never comes off her second tithe or the plan).
3. **What was it for?**
   - **Places to eat**: this year's places as chips, planned for today first ("Crab Shack · planned today").
   - **Things to do**: the same for things to do.
   - **A new place to eat** / **A new thing to do**: just the name and cuisine or category, saved to that list.
   - **Not a place** (hotel, gas, groceries, a gift): no place.
   - The category is picked from this: a place to eat picks **Food**, a thing to do picks **Entertainment**, a stay's name picks **Lodging**. She can change it (the category chips, as now).
4. **Save.** The toast: "Saved $64 for Food at Crab Shack from Feast cash. Second tithe left: $1,578.18." with Undo.
5. **How was it?** Right after saving, for a place (skipped for Not a place). Everything optional, with **Later** at the bottom:
   - **Went**: picked as the expense's day.
   - **Our stars**: 1 to 5.
   - **Who ate what** (a place to eat): rows of who and what, with her Feast people's and families' chips, as the place page has now.
   - **What we did** (a thing to do): a short line.
   - **Would go again?** Yes / No.
   - **Note**.
   - Saving fills in the place itself (`went`, `starsUs`, `ate`, `note`), the same fields the place's own page has, so it shows on Places to eat as went.
   - **Later** leaves "How was it?" on the place's row until she fills it in or taps No thanks.

**On the place**: each place on Places to eat and Things to do shows what was really spent there: "Spent $64 on 10/18 · planned about $112", and its page lists each expense (opening one goes to it in Tithes).

**Records**: `tithe_expenses` gains `place` (a `feast_places` id) and `paidFrom` (`{ acct }` for a bank account, the envelope stays as `env`, `{ own: true }` for her own money). An expense paid with **My own money** has `over` equal to its amount, so every count that exists today leaves it out with no new rule. Removing an expense never removes the place or its stars; removing a place keeps its expenses, which say "Crab Shack (removed)". No server or migration change.

---

## 3. More, proposed

Each is a suggestion for Jen to keep, change or drop. None is built unless she says so.

### At the Feast

a. **A day's budget**: "Day 3 of 8 · $480 a day left for the rest", from what's left in the Feast plan's Food and Entertainment and the days left. Turns amber when today's spending is past it.
b. **Today's spending**: on Today during the Feast, a line "Spent today $112 · $368 left for today" that opens Log Feast expense.
c. **Spending by day**: on the Feast plan, a small bar per Feast day, so she sees which days cost the most.
d. **Tip**: an optional tip on step 1 ("+ tip 15% / 18% / 20%"), saved in the amount.

### Before the Feast

e. **Paid for the stay → Lodging expense**: on Where you're staying, **Paid for it** (deposit or the whole thing) saves a Lodging expense linked to the stay, so the hotel is typed once. The stay shows "Paid $400 of $1,240".
f. **Cash to take**: from the Feast plan's categories she pays in cash, "Take out about $600 for Feast cash", with **I took it out** to put it into her second tithe envelope from her second tithe account.
g. **Plan from places**: the Feast plan's Food and Entertainment can be filled from her places' estimates for who's going ("Your 9 places come to about $1,040 for you and Ashley's family"). Use this, or keep her own number.

### After the Feast

h. **Feast report**: one page per Feast, to print or save as a PDF: what she planned and spent per category, each place with stars and who ate what, paid back by others, and what's left. Kept under Past Feasts.
i. **Next year from this year**: when next year's plan is copied, offer "Use what you really spent" as well as last year's plan.
j. **Leftover second tithe**: after the Last Great Day, a note with what's left and what carries over (no advice on what to do with it: tithes are never policed).
k. **Go again**: next year's Places to eat starts with the places she rated 4 or 5 stars (Copy them in), with who ate what as a reminder of what to order.

### All year

l. **Every holy day gets bars**: Passover, Unleavened Bread, Pentecost, Trumpets and Atonement each get a thin bar (spent of planned) on Tithes' Holy day plan, not just the Feast.
m. **A second tithe year chart**: one line through the tithe year: what's in second tithe each month against what the plan needs by the Feast.
n. **First tithe reminder**: when a paycheck's first tithe isn't recorded after 7 days, a gentle line on Today ("First tithe from your 11/13 paycheck: Sent?"), off by default.

---

## 4. Questions for Jen

1. ~~Where the overview goes.~~ **Answered (Jen, Dec 3): its own page, Feast money, a tile on the Feast trip page.** Not on Tithes, so it doesn't crowd her the rest of the year (2a).
2. ~~My own money.~~ **Answered (Jen, Dec 3, "your recs"): keep it.** Paid with offers **My own money**: kept on the place and in Spent at the Feast, never counted in second tithe or the Feast plan.
3. ~~How was it?~~ **Answered: right after saving, with Later.** Later leaves "How was it?" on the place's row until she fills it in or taps No thanks.
4. ~~Which proposals now.~~ **Answered: now (a) a day's budget, (e) Paid for it on a stay, (h) the Feast report.** The rest stay proposals for later.
   - (a) shows on the Feast money page at the Feast, under "Day 3 of 8": "$480 a day left for the rest", from what's left in Food and Entertainment and the days left (today counts). Amber once today's Food and Entertainment spending is past it.
   - (e) on a stay's page: **Paid for it** with how much (the cost, or a deposit), the day and Paid with (as Log Feast expense step 2). It saves a Lodging expense linked to the stay (`tithe_expenses.stay`), and the stay shows "Paid $400 of $1,240". Removing the stay asks "Also remove the $400 Lodging expense?" as Shared costs does.
   - (h) **Feast report** on the Feast money page (and on each Past Feast): one page to print or save as a PDF, with the plan and spent per category, each place with stars and who ate what, paid back by others, and second tithe left.
5. ~~Order.~~ **Answered: this is next, version 0.59.0.** Find places with AI moves to 0.60.0.

## 5. Build and check (once Jen answers)

- Prototype first (`public/prototype/proto.js`), then the app (`public/js/screens/tithes.js`, `public/js/screens/feastview.js` for the place rows), with the overview and Log Feast expense drawn by one shared file (like `feastview.js`) so the two can't drift. New rules in `core/tithes.js` and `core/feast.js` with tests (`tests/tithes.test.js`, `tests/feast.test.js`): Paid with choices, place picking and its category, own money left out of every count, the overview's numbers on her phone and on a helper's.
- `tools/side-by-side.cjs` steps for: the Feast trip page with six tiles (and Feast money first during the Feast), the Feast money page (with accounts and envelopes, with something owed, at the Feast, a past Feast, on a helper's phone), each Log Feast expense step, How was it? and Later, a place showing what was spent.
- The README's "What works now" and the recap once merged.

## As built (Dec 3, version 0.59.0)

- Everything above is in `screens/feastview.js` (shared word for word by the app and the prototype), with the rules in `core/feast.js` (Feast money section) and `core/tithes.js` (`feastExtras`). The app's numbers come from `feastMoneyOf` in `screens/tithes.js`; the prototype's from `feastIo.money`. Tests: `tests/feastmoney.test.js`.
- Records as built: `tithe_expenses` gain `place`, `stay`, `paid` (`'acct'` with `acct`, `'env'` with `env` as before, `'card'`, `'own'`). `feast_places` gain `did`, `again` and `howAsk`. No server change and no migration.
- The Feast money tile's line: "Second tithe $810 · $400 of $3,200 spent" the rest of the year; "$746 left · day 3" around the Feast; "Spent $3,050 of $3,200" once it's over.
- The day's budget says "Food and Entertainment today: $90 · $43 left for today" (amber with "past it" once over).
- Each Feast expense on the page shows the day and amount, then the place or stay, category, how it was paid and the note, with Delete (Undo puts it back, with its envelope line).
- A place's own page shows **Spent here** (each day, amount and how it was paid) and, once they went, **Would go again?** and, for a thing to do, **What we did**. Opening a spent line from there isn't built (Tithes has no page for one expense yet).
- The prototype's banner has **See it at the Feast** on the Feast pages (outside the page, so the side-by-side check compares only what the app shows), for day 3 of the 2027 Feast.
- Fixed while building (part 1, gap 6): the prototype's Second tithe history now lists only this tithe year and says "Carried from last year" as the app does.
