# My money places (session 3d, plan, Nov 30)

**Status:** Jen OK'd it Nov 30; **built in version 0.25.0**, in the prototype and the app. It's part A of [`MONEY-PROFILE-PLAN.md`](MONEY-PROFILE-PLAN.md), session 3d of its build order.

**Goal:** one list on Money with every bank account, card and cash envelope she has, and what each one is for. She can see everything in one place and change what an account is for from there.

## What she sees

**Money → My money places** is a wide tile under the other Money tiles: "8 accounts · 2 cards · 3 envelopes". It opens one screen with three cards.

**Bank accounts** (her phones, with her banks connected):
- "In the bank" total at the top, the same number as Balances.
- Her paycheck accounts first, in the pay schedule's order, then her second tithe account, then the rest by balance. Accounts she put under a label (Savings, Not in use, Retirement, her own) fold away at the bottom, as on Balances.
- Each row: the bank's name, the balance, and what it's for in green, one per line:
  - **Paycheck goes here**
  - **4 bills come out of here** (the bills and card payments whose Paid from is that paycheck account)
  - **Second tithe**
  - her label, like **Savings**
- A paycheck account with no bank account matched shows under its own name with **Not connected to your bank** in amber.

**Cards:**
- "Owed on cards" total.
- One list of cards. Each shows what she owes from her bank, and **Paid from Wells Fargo checking** when her pay goes to more than one account. A card with no live balance linked says **No live balance linked**, with its rate and due day instead.
- A card her bank found that she hasn't added yet is in the same list, saying **Needs credit limit and due date** (Jen, Nov 30: she shouldn't have to know there are two lists behind it). Tapping it opens **Add credit limit and due date**, with its name and last 4 filled in.

**Cash envelopes:**
- "Cash" total, then each envelope with what's in it, second tithe first, marked **Second tithe**.

At the bottom: **Add a card** and **Add an envelope** (the same forms as today). Bank accounts come from her bank, so there's no "Add" for them.

## What she taps

- **A bank account** opens its page:
  - what's in it, and what's left after checks not taken out yet
  - **What it's for:** the same question Balances asks (Jen, Nov 30): the **What kind of bank account is this?** dropdown with its answer picked, then only what that answer needs (which paycheck account, or **Do you want to add it to a filtered list?**). Every paycheck account is offered; one that already has another bank account says "Wells Fargo checking is on another bank account now. Picking it moves it here." (Fixed Nov 30: the plan first left those out, so she couldn't move one without undoing it first.)
  - **Bills that come out of here** (paycheck accounts), each opening its bill or card. "To move a bill to another account, open it and change Paid from."
  - **See its charges and checks** opens it on Balances.
- **A paycheck account not connected** opens a page with how much of each paycheck goes there and when, a **Change pay schedule** button (fixed Nov 30: it was words only, with no way to get there), **Which bank account is this?** (her bank accounts that aren't a paycheck or second tithe account, as buttons), and its bills.
- **A card** opens its card page (session 3a). Back returns to the list.
- **An envelope** opens its envelope page (session 1). Back returns to the list.
- **A card that needs a credit limit and due date** opens **Add credit limit and due date**.
- On a card's page, **No live balance linked** has **Link live balance** (her banks connected only).

## How it's saved: nothing new

Every label the list shows is already saved somewhere, so the list is put together each time it opens:

| The list shows | Where it's already saved |
|---|---|
| Her paycheck accounts, their amount and day | The pay schedule (Where it goes) |
| Paycheck goes here, Second tithe, her own labels | The bank link for that bank account (the same one Balances writes) |
| Bills come out of here | Each bill's and card's Paid from |
| Her cards, which live balance each one has, and the ones needing a credit limit and due date | Her cards, and the bank link (session 3a) |
| Envelopes, their cash, Second tithe | The envelopes and their history (session 1) |
| Balances | The latest bank check, kept in memory only |

So "What it's for" changed on this screen, on Balances or in the pay schedule changes the one saved answer, and all three show it. They can't disagree. One bank account per paycheck account, as today: picking a new one moves it off the old one.

**No new record, no database change, nothing on `/ops`.** (The first plan had a new `places` index each record pointed to. That would be a second copy of the same facts, and copies drift: Jen's rule from cards, session 3a.)

## Jen's phone (a helper's)

Balances and bank names come from the bank check, which a helper's phone never gets. So on Jen's phone:
- **Bank accounts** shows only her paycheck accounts, by the names in her pay schedule, with Paycheck goes here and the bills that come out of them. "Her other bank accounts and every balance show only on her own phones."
- **Cards** shows what she typed (rate, due day, Paid from), never what she owes.
- **Cash envelopes** shows the envelopes and their cash, as the Cash screen already does there.
- No **What it's for** choices, since those need the bank's accounts.

The prototype has a **See it as Jen's phone** link at the bottom of the screen to show this.

## Left out on purpose

- **Paid from a savings account or a card.** Paid from stays a paycheck account. A savings account or card has no payday, so "bills until its money comes" and "about $412 to spend" would have nothing to count to. A paycheck account already shows its bank's own name (Chime), so she picks the real account by name.
- **Gifts.** An envelope named Gifts is just an envelope. A gift's price in My Collection stays a note and doesn't come out of it (Jen, Nov 30).
- **Transfers between places** (part E) and **Money at a glance** (part G) stay in sessions 6 and 7.

## Gate (she does it alone, on her phone)

Opens My money places, finds her Chime account, her Discover card and her Feast cash in one list, and changes what one account is for there, then sees the same on Balances.

## Questions for Jen

1. Is a wide tile on Money the right door, or should the list replace the Balances card at the top? **Built: a wide tile**; Jen can say otherwise.
2. Should Balances' own "What is this account?" choices stay, now that the list has them too? **Built: they stay** (they're the same saved answer, and Balances is where a new account first appears).
