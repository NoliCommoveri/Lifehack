# Money as one connected picture (plan, Nov 29)

Jen's asks (Nov 29), planned here, not built yet:

1. **Checks and pending charges:** a register for each bank account (checks she's written, anything that will come out but hasn't yet), taken off that account's money so she sees what she can really spend.
2. **Envelope history:** each cash envelope keeps every put-in and take-out, with the date, the amount and her note.
3. **A review of everything that touches money** (banks, tithes, bills, cash, paychecks, expenses), looking for places that should be one connected picture instead of separate islands.

Nothing here changes until Jen OKs it. Then it goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3).

---

## 1. Checks and pending charges

### What she sees

- **Balances → tap a bank account** (the row that opens with Recent): a new part, **Not taken out yet**, lists each check or charge she's recorded for that account, newest first: "Check 1042 · Church · $120.00 · written Mon 11/30".
  - Button **+ I wrote a check** (also works for anything else that's coming out, like a bill she paid by mail).
  - Form: **How much** (number pad), **To** (optional, suggests her payees and bills), **Check number** (optional), **Written** (today unless she changes it), **Note** (optional). Save, with Undo.
- Each account row on Balances shows three things once something is pending:
  - "$719.98 at the bank"
  - "$150.00 in checks not taken out yet"
  - **"$569.98 to spend"** (the big number)
- **In the bank** at the top gets the same: the bank total, then **after checks**.
- Money's Balances card says "In the bank $3,012 · $2,862 after checks".

### Clearing

- When her bank shows money going out of that account for the same amount (within a cent), on or after the day she wrote it, the check is marked **Taken out** by itself. If the bank's description has a check number ("CHECK 1042"), that wins over the amount. It works like second tithe's "Paid it": a "Not this one" link undoes a wrong match. Each bank charge is used once.
- She can also tap **It's taken out** or **Cancel this check** (voided or never cashed).
- A check still not taken out after 60 days gets a quiet note: "Check 1042 to Church still hasn't been taken out (written 9/30)."
- Cleared checks drop off the list after 30 days. They stay in the account's history (part 3, "One history per place").

### Where else it's added by itself

- **Mark paid** on a bill or card gets "How did you pay?": **Online or autopay** (as now) or **Check** (asks the number). A check adds a pending line on the account the bill is paid from, so it's never typed twice.
- **First tithe → Sent** gets the same question (her first tithe often goes by check or envelope).

### Records

New table `pending` (encrypted and synced like bills):
`{ acct: bank account id, amount, to, checkNo, written: date, note, status: 'pending' | 'cleared' | 'cancelled', clearedOn, tx (the bank charge it matched), from: { bill | card | firstTithe: id } }`

- The register syncs to all her phones. A helper's phone never sees bank balances, so it shows the list but no "to spend" number. Jen to decide: should a helper's phone see her checks at all? (Bills are visible there today.)
- The math goes in `core/bank.js` (`pendingFor(acct)`, `toSpend(balance, pending)`, `clearHints(snap, pending)`), with tests like the second tithe matching.

---

## 2. Envelope history

### What she sees

- **Money → Cash → tap an envelope** opens its page (today it opens the edit form):
  - The amount in it now, big.
  - Two big buttons: **Put money in** and **Take money out**. Each opens the number pad, with **When** (today unless changed) and **Note** ("Birthday card", "From the ATM").
  - **History**, newest first: "Tue 12/01 · −$25.00 · Birthday card", "Fri 11/27 · +$100.00 · From payday". Tapping one lets her change the note or delete it (with Undo).
  - **I counted it**: she types what's really there, and the difference is added as a line ("Counted: −$3.00"), so the history always adds up.
  - **Change name or second tithe**: today's form, minus the amount.
- A second tithe expense paid with an envelope adds a "Take out" line linked to that expense ("Feast · Food"). Deleting the expense deletes that line, instead of putting the cash back by hand as it does now.
- Cash spent on a calendar item's expense (a copay paid in cash) can come out of an envelope the same way ("Paid with" on the expense form, like second tithe).

### Records

- Each put-in or take-out is its own record, in a new table `cash_moves`: `{ env: envelope id, date, amount (+ in, − out), note, from: { titheExpense | expense: id } | null, counted: true? }`.
  - Separate records, not a list inside the envelope, so two phones adding at the same time can't overwrite each other.
- The envelope record keeps `{ name, tithe }`, and its amount becomes **the sum of its moves**.
- **Moving her current envelopes over:** no database step. The first time the app sees an envelope with an `amount` and no moves, it writes one move: "Starting amount", dated the envelope's first save. Tests cover an old envelope, a new one and two phones.

---

## 3. Review: everything that touches money

What's there today, and where the pieces don't talk to each other. Each point says what it would mean for her. Ordered by how much it helps.

### A. Four kinds of "account" that don't know about each other — make them one list

Today:

- **Paycheck accounts:** Pay schedule → Where it goes. Each has a name, a day and an amount.
- **Bank accounts:** Balances, linked to a paycheck account, to second tithe, or to nothing.
- **Cards:** Money → My bills and cards. Linked to Balances separately.
- **Cash envelopes:** new.
- Bills say "Paid from" a *paycheck account*, not a bank account.

Proposal: **My money places**, one list on Money, where each place is a **bank account, card or envelope**, with what it's for as labels: "Paycheck goes here", "Second tithe", "Bills come out of here", "Gifts". Balances, Pay schedule and bills all point at the same place.

- For her: one place to see and name everything. "Paid from" can pick her real Chime account. An account she marks "Second tithe" in one place is second tithe everywhere.
- Build: keep today's records. Add one small `places` index that each existing record points to, so nothing old breaks. Add one screen.

### B. "To spend" that counts everything, per account

Money already works out the bills due from each paycheck account before its next money comes. Balances knows the real balance, and part 1 adds pending checks. None of them meet.

Proposal: on Money, each account's card leads with **"About $412 to spend until Thursday"**. That's the bank's available balance, minus checks not taken out, minus bills still due from that account before its next deposit, minus second tithe still to move out of it. Tapping it shows the lines that make up the number.

- For her: the one number she actually wants, on her phones. A helper's phone keeps today's bills-only view.

### C. A paycheck is typed in three places — make it one

Today a paycheck gets in through three doors:

- **I got paid:** she types it.
- **"It came"** prompts on Money (now with bank hints).
- **The Tithes calculator:** reads the bank deposits. Its **Sent** saves the paycheck as "tithe due × 10", which is a guess.

Proposal: one paycheck record per payday, **filled from the bank deposits by itself** when they show up (as the calculator already finds them). "I got paid" becomes "Is this right?" with the amounts already in. Money, Tithes and the calculator all read that one record.

- For her: no typing on most paydays, and Tithes and Money never disagree.
- Fixes the "× 10" guess.

### D. Bills and cards matched to the bank charge that paid them

- "Looks paid" finds the charge, but marking paid doesn't remember which charge it was. The same charge could suggest two bills, and the amount she paid has to be typed.
  - Proposal: keep the bank charge on the payment, as second tithe moves already do. "Mark paid" takes the bank's amount.
- **Payoff calculator:** starts from made-up amounts ($500, $1,000…), even though Balances knows exactly what she owes on each card.
  - Proposal: start from the card's real balance when it's matched.
- Card minimum and statement balance: SimpleFIN doesn't send them, so these stay typed.

### E. Money moving between her own places is a "transfer"

These are all the same thing today, handled three different ways:

- Second tithe moved to its account.
- Cash taken out at the ATM into an envelope.
- A Way2Save → checking transfer.

Proposal: one **transfer** idea: from a place, to a place, an amount and a day.

- Second tithe "Paid it" becomes a transfer.
- An ATM withdrawal asks "Put this in an envelope?".
- A bank-to-bank transfer isn't counted as spending or income.
- For her: what moved where is clear, and totals don't double count.

### F. Spending: two kinds of expense that could share one form

There are two kinds of expense:

- On calendar items ("Copay", "Gas"…).
- Second tithe expenses on holy days.

Spending by event already shows both together. Proposal: the same form pieces for both:

- Amount pad.
- **Paid with:** card, bank account or envelope.
- Receipt photo.
- Note.

A second tithe expense paid with a card can then match the bank charge, like bills. A cash one comes out of its envelope. The holy day and event parts stay as they are.

### G. One "Money at a glance" card

At the top of Money, on her phones, one card with:

- **To spend** (after checks and bills)
- **Cash**
- **Owed on cards**
- **Second tithe**
- **First tithe still to pay**
- **Bills before payday**

Each line taps through to its screen. This is the "connected financial profile" she sees. Everything under it already exists or is in parts 1–2 and A–F.

### H. Smaller tidy-ups found on the way

- Amounts are cleaned and rounded in several places, each its own way ("$1,200.50", "1200.5"). One shared helper means typing "$1,200.50" works the same on every screen.
- **Who it's paid to** (payees) is used by bills only. Checks (part 1) and expenses could suggest from the same list.
- Second tithe now uses what's really in her accounts and envelopes (version 0.19.0). The start question then only matters on a helper's phone. With A and E built, the start number could go away for her entirely.
- Gifts from the "Things I have" plan (`THINGS-PLAN.md`) can have a price. Jen to decide whether buying one should also come out of a Gifts envelope.

---

## Order to build (after Jen OKs it)

| Session | Builds | She can then |
|---|---|---|
| 1 | Envelope history (part 2), checks and pending (part 1) | Put money in and take it out of an envelope with notes; write down a check and see what's left to spend in that account |
| 2 | My money places (A) and To spend per account (B), payoff from the real card balance (D) | See all her accounts, cards and envelopes in one list, and "about $412 to spend until Thursday" |
| 3 | One paycheck from the bank (C), bills matched to the bank charge (D), transfers (E) | Have most paydays fill in by themselves; mark a bill paid with the bank's amount already in |
| 4 | Shared Paid with (F), Money at a glance (G) | See her whole money picture at the top of Money |

Each session: prototype first, then the app, tests, and `/ops` counts where something new is worth watching. Any database change is done by the app itself, as the other features are.

## Questions for Jen

1. Should a helper's phone (yours) see her checks? Bills are visible there today; bank balances are not.
2. "To spend": should it also take out second tithe still to move, and first tithe still to pay? (The plan says second tithe yes, first tithe no.)
3. Envelope history: is 2 years enough to keep, or keep everything?
