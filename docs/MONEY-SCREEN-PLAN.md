# The Money screen, tidied (plan, Nov 29)

Jen's ask (Nov 29, with a screenshot from her phone): Money is too much scrolling, and with big text some rows break one letter per line. Most of what's below the top card should be tiles, two across, like More and Tithes.

Planned here, waiting on Jen's OK. Then it goes into the prototype and the app together, in one pull request (CLAUDE.md rule 3).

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

What she acts on stays at the top. Everything else becomes a tile.

1. "It came" questions (only on payday): as now.
2. **Balances** card: as now.
3. **Until payday** card(s), with bills and **Mark paid**: as now. A paycheck account whose bills are **all paid** folds to one line: "Chime · all paid until Wed 12/09".
4. **I got paid**: as now.
5. **Tiles, two across:**

| Tile | Shows | Opens |
|---|---|---|
| **Cash** | "$760 in 3 envelopes" | Cash, as now |
| **Next pay period** | "$412 due" | The next pay period's bills (today's Next pay period view), then **After that**, which replaces today's After payday card |
| **My bills and cards** | "9 bills · 3 cards" | Its own page: the list, + Add a bill, + Add a card |
| **Payoff and best card** | "Pay off a card, pick a card" | Its own page: today's payoff calculator |
| **Spending by event** | "Visits, trips, holy days" | As now |
| **Tithes** | "Second tithe $1,267" | Tithes (a shortcut; it stays on More too) |

6. The "not financial advice" line.

A helper's phone gets a **Her checks** tile ("2 not taken out yet") in place of the list card it shows now.

**For her:** Money fits on about one screen at normal text. Bills due before payday, and Mark paid, are still the first thing she sees.

## Big-text fixes in the same session

Seen with big text (150%) on a phone-sized screen:

- **Bill rows:** the bill's name breaks mid-word ("Intern et", "Electri c") next to the pill and **Mark paid**. Fix: with big text, **Mark paid** goes under the bill, full width.
- **The title bar:** "Money" breaks into "Mone y", and "Tithes" into "Tithe s". Fix: titles break only between words, and shrink a little when they're long.
- **Every screen, not only Money:** a pass through each screen of the prototype and the app at 150% text, at 360 pixels wide (her Samsung's size), fixing anything that breaks mid-word or runs off the side. Today's check found the title bar, and buttons in two-across rows ("See a new tithe year" on four lines).
- Already fixed Nov 29 (version 0.20.0): First and Second tithe's amounts broke into "$120.0 0" even at normal text on a 360-pixel phone, and Sent broke into "S en t" with big text.

## How it's built (for Claude)

- `screens/money.js`: the tiles use the same `.tiles` / `.tile` look as More and Tithes, each with an icon, a title and one short line. New screens are `bills` (My bills and cards), `payoff` (the calculator, moved as is) and `nextPeriod` (today's Next pay period view plus After that). Each one's back arrow goes to Money.
- No new records and no database change.
- Prototype: the same tiles and pages in `proto.js`, with sample data, built in the same pull request.
- Tests: the Money screen draws the tiles, a fully paid account folds, and the new pages draw. Screenshots at 150% text for the Money screen and each new page.

## Where it goes in the order

Before money session 2, which adds more to Money (by check, My money places, to spend until payday). The combined order in `MONEY-PROFILE-PLAN.md` moves each later session down by one.

## Questions for Jen

1. "Below the t card": the plan reads this as the top card (Balances). Is that right, or did you mean a different card?
2. Should a **Tithes** tile be on Money (it's already on More)? The plan says yes, so second tithe is part of the money picture.
3. Should the **Until payday** cards become tiles too? The plan keeps them as cards, because Mark paid is the thing she taps most.
