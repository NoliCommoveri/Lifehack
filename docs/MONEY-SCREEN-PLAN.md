# The Money screen, tidied (plan, Nov 29)

Jen's ask (Nov 29, with a screenshot from her phone): Money is too much scrolling, and with big text some rows break one letter per line. Most of what's below the top card should be tiles, two across, like More and Tithes.

**Jen OK'd it Nov 29**, with the tiles moved above the Until payday cards and the review points below. Built Nov 29 (version 0.21.0) in the prototype and the app together, in one pull request (CLAUDE.md rule 3). Tests: `tests/money-screen.test.js`. Checked in a browser at 360 pixels wide at 100%, 125% and 150% text: no word breaks mid-word and nothing runs off the side on Today, Calendar, Health, More, Money and its pages, Cash, Balances, Tithes, Work, Food, Contacts, Settings, Birthdays and Bible study (a dash, as in "80–130", may still start a new line).

**Already fixed (Nov 29, version 0.20.0):** the rows that broke one letter per line ("$1 76. 52 a mo nth", "B e s t c a r d"). A label and its value now share a line when they fit; when the value is long text, it moves under the label, on the right. This was last session's big-text rule letting the label shrink to nothing (`theme.css`, `.kv`).

---

## Money today, top to bottom

1. "It came" questions (only on payday)
2. **Balances** card (In the bank, After checks, Owed on cards)
3. **Cash** card
4. One **Until payday** card per paycheck account, each with its bills and **Mark paid**
5. **Next pay period** button
6. **I got paid** button
7. **After payday** card (bills after this pay period)
8. **Payoff calculator** (about a screen and a half with big text)
9. **Spending by event**
10. **My bills and cards** (folded)
11. The "not financial advice" line

## Money after the cleanup

What she acts on stays near the top. Everything else becomes a tile, **above the Until payday cards** (Jen, Nov 29).

1. "It came" questions (only on payday): as now.
2. **Balances** card (or **Connect my banks**): as now.
3. **Set your pay schedule**, only until it's set: as now.
4. **Tiles, two across** (one under the other, as wide rows, with big text):

| Tile | Shows | Opens |
|---|---|---|
| **Cash** | "$760 in 3 envelopes", or "Add your cash" | Cash, as now |
| **Next pay period** | "$412 due" (every account's bills in the next pay period, added together). Only once her pay schedule is set | The next pay period's bills, then **After that** (bills after it), which replaces today's After payday card |
| **Bills and cards** | "9 bills · 3 cards", or "None yet" | **My bills and cards**: the list, + Add a bill, + Add a card |
| **Payoff** | "Best card to use". Only once she has a card | Today's payoff calculator, on its own page |
| **Spending by event** | "Visits, trips, holy days" | As now |
| **Tithes** | "Second tithe $1,267", or "Start your second tithe" | Tithes (a shortcut; it stays on More too) |

5. **Until payday** card(s), with bills and **Mark paid**: as now. A paycheck account whose bills are **all paid** folds to one line, "Chime · all paid until Wed 12/09"; tapping it opens the card again.
6. **I got paid**: as now.
7. The "not financial advice" line.

A helper's phone gets a **Her checks** tile ("2 not taken out yet") in place of the list card it shows now. It opens the list. Its Tithes tile shows the same number as Tithes on that phone (the running number; it can't see her banks).

**Where each tap goes back to:** saving, deleting or cancelling a bill or card goes back to **My bills and cards**, not Money. Mark paid goes back to wherever she tapped it. The new pages' back arrows go to Money, and leaving Next pay period always leaves Money on this pay period.

**For her:** Money fits on about one screen at normal text, and the bills due before payday, with Mark paid, are right under the tiles.

## Big-text fixes in the same session

Seen with big text (150%) on a phone-sized screen:

- **Bill rows:** the bill's name breaks mid-word ("Intern et", "Electri c") next to the pill and **Mark paid**. Fix: with big text, **Mark paid** goes under the bill, full width.
- **Every screen, not only Money:** a pass through the main screens (Today, Calendar, Work, Money and its new pages, Cash, Balances, Tithes, Health, Food, Contacts, More, Settings) of the prototype and the app at 150% text, at 360 pixels wide (her Samsung's size). It fixes only words breaking mid-word and things running off the side; anything bigger is written down for later. Today's check found buttons in two-across rows ("See a new tithe year" on four lines).
- Already fixed Nov 29 (version 0.20.0), in the app and the prototype: the title bar ("Mone y", "Tithe s") breaks only between words; First and Second tithe's amounts broke into "$120.0 0" even at normal text on a 360-pixel phone, and Sent broke into "S en t" with big text.

## How it's built (for Claude)

- `screens/money.js`: the tiles use the same `.tiles` / `.tile` look as More and Tithes, each with an icon, a title and one short line. New screens are `bills` (My bills and cards), `payoff` (the calculator, moved as is) and `nextPeriod` (today's Next pay period view plus After that). Each one's back arrow goes to Money. `st.billBack` remembers where the bill and card forms go back to. Two across or one under the other is a container query on the tiles (`.moneytiles`), so it follows her text size, not the screen.
- No new records and no database change.
- Prototype: the same tiles and pages in `proto.js`, with sample data, built in the same pull request.
- Tests: the Money screen draws the tiles, a fully paid account folds, and the new pages draw. Screenshots at 150% text for the Money screen and each new page.

## Where it goes in the order

Before money session 2, which adds more to Money (by check, My money places, to spend until payday). The combined order in `MONEY-PROFILE-PLAN.md` moves each later session down by one.

## Jen's answers (Nov 29)

1. "Below the t card" meant the Balances card. Yes.
2. A Tithes tile on Money as well as More. Yes.
3. The Until payday cards stay cards (Mark paid is what she taps most), **below the tiles**.
4. The review points (where taps go back to, big-text tiles, empty tiles, the helper's Tithes tile, the paid fold opening again, a limit on the big-text pass). All yes.
