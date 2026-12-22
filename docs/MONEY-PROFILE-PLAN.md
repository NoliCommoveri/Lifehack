# Money as one connected picture (plan, Nov 29)

Jen's asks (Nov 29), planned here, not built yet:

1. **Checks and pending charges:** a register for each bank account (checks she's written, anything that will come out but hasn't yet), taken off that account's money so she sees what she can really spend.
2. **Envelope history:** each cash envelope keeps every put-in and take-out, with the date, the amount and her note.
3. **A review of everything that touches money** (banks, tithes, bills, cash, paychecks, expenses), looking for places that should be one connected picture instead of separate islands.

Jen OK'd it Nov 29 ("fix them all, then start the first one"). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3).

**Fixed Nov 29 after a review** (each is written into the part it belongs to below): a check counted twice while the bank shows it pending; one bank charge claimed by two things; a bill counted twice in "to spend"; old envelopes doubled when two phones move them over; checks needing a bank account for a bill; what `/ops` can and can't count; two checks for the same amount; what a helper's phone shows.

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

- When her bank shows money going out of that account for the same amount (within a cent), on or after the day she wrote it, the check is marked **Taken out** by itself. **A pending charge counts too.** The balance Lifehack shows already takes pending charges off (`partsOf` in `core/bank.js`), so a check still waiting for the charge to post would otherwise come off twice. A check matched to a pending charge says "Taken out (pending at the bank)" and stays matched when the charge posts (same amount, same account; the bank may give the posted charge a new id).
- **Two checks for the same amount:** the oldest one written is matched first.
- **One charge, one thing.** A bank charge matched to a check isn't offered to anything else, and the other way round: a charge that already marked a second tithe move paid (its `tx` is kept) can't clear a check. Bills keep their charge from session 6 (part D); until then a charge that cleared a check isn't offered as "Looks paid" for a bill, unless the check was written for that bill. If the bank's description has a check number ("CHECK 1042"), that wins over the amount. It works like second tithe's "Paid it": a "Not this one" link undoes a wrong match. Each bank charge is used once.
- She can also tap **It's taken out** or **Cancel this check** (voided or never cashed).
- A check still not taken out after 60 days gets a quiet note: "Check 1042 to Church still hasn't been taken out (written 9/30)."
- Cleared checks drop off the list after 30 days. They stay in the account's history (part 3, "One history per place").

### Where else it's added by itself (session 3a)

**Built Nov 29 (version 0.22.0)**, in the prototype and the app together. Tests: `tests/session3a.test.js`. Mark paid opens **Paid** for every bill (a bill that's the same every time shows its amount without the number pad), with **How did you pay?**: Online or autopay, or Check.


- **Mark paid** on a bill or card gets "How did you pay?": **Online or autopay** (as now) or **Check** (asks the number). A check adds a pending line on the account the bill is paid from, so it's never typed twice.
  - A bill is paid from a *paycheck account*, not a bank account. The check goes on the bank account that Balances links to that paycheck account ("Paycheck goes here"). If none is linked (or on a helper's phone, which can't see bank accounts), it asks "Which account is the check from?" with her bank accounts, or saves it with no account until one is picked on her phone.
  - The check remembers the bill. When it clears, that bill isn't offered as "Looks paid" again.
  - **Undo** takes back both: the payment and the check.
  - **Cancel this check** on a check written for a bill puts that bill back to **Due** (Jen, Nov 29). It asks first: "Cancel check 1042? Electric goes back to Due." Undo brings both back.
  - **A helper's phone** can save a check with no account yet (today a check must have one), shown under "Checks with no account" on her phone with **Pick the account**.
- **First tithe → Sent** gets the same question (her first tithe often goes by check or envelope). A tithe isn't paid from a paycheck account, so a check for it always asks **Which account is the check from?**, with the one she used last time already picked.

### Records

Table `checks` (encrypted and synced like bills; built Nov 29, version 0.20.0, `core/checks.js`):
`{ acct: bank account id, amount, to, checkNo, written: date, note, status: 'pending' | 'cleared' | 'cancelled', clearedOn, auto, tx: { key, day, pending } (the bank charge it matched), notTx: [charges she said Not this one to], from: { bill | card | firstTithe: id } | null }`

- The register syncs to all her phones. **A helper's phone shows the list (like bills), with no "to spend" number and no bank account names**, since it never sees bank balances. Adding a check needs her bank accounts, so for now only her phones add them; a helper adding one (saved with no account until her phone picks one) comes with session 3's "by check". Only her phones clear checks (they're the ones that see the bank); a helper's phone shows them as cleared once hers syncs. (Jen can say if she'd rather a helper's phone not see checks.)
- The account a check is on is the SimpleFIN account id. If she reconnects SimpleFIN and an account gets a new id, the check shows under "Checks with no account" on Balances, with **Pick the account**.
- The math is in `core/checks.js` (`cleanCheck`, `matchChecks`, `heldCharges`, `pendingTotal`, `toSpend`, `registerOf`, `oldChecks`), with tests in `tests/checks.test.js`.

---

## 2. Envelope history

### What she sees

- **Money → Cash → tap an envelope** opens its page (today it opens the edit form):
  - The amount in it now, big.
  - Two big buttons: **Put money in** and **Take money out**. Each opens the number pad, with **When** (today unless changed) and **Note** ("Birthday card", "From the ATM").
  - **History**, newest first: "Tue 12/01 · −$25.00 · Birthday card", "Fri 11/27 · +$100.00 · From payday". Tapping one lets her change the note or delete it (with Undo).
  - **I counted it**: she types what's really there, and the difference is added as a line ("Counted: −$3.00"), so the history always adds up.
  - **Change name or second tithe**: today's form, minus the amount.
- A second tithe expense paid with an envelope adds a "Take out" line linked to that expense ("Feast · Food"). Deleting the expense deletes that line (today the app already puts the cash back by itself; it now does it by removing the line, so the history stays right). Undo brings both back.
- Cash spent on a calendar item's expense (a copay paid in cash) can come out of an envelope the same way ("Paid with" on the expense form, like second tithe). That's part F (session 7).

### Records

- Each put-in or take-out is its own record, in a new table `cash_moves`: `{ env: envelope id, date, amount (+ in, − out), note, from: { titheExpense | expense: id } | null, counted: true? }`.
  - Separate records, not a list inside the envelope, so two phones adding at the same time can't overwrite each other.
- The envelope record keeps `{ name, tithe }`, and its amount becomes **the sum of its moves**.
- **Moving her current envelopes over:** no database step. An envelope with an `amount` counts that amount as its "Starting amount". The first time it gets a new move (or her phone opens it), that starting amount is written as a move **with a fixed record id made from the envelope's id** (`start-<envelope id>`). Two phones doing it at the same time write the same record, which sync merges into one, so the cash is never doubled. The envelope's `amount` then stays as it was and is ignored. Tests cover an old envelope, a new one and two phones.
- **History is kept for good.** Each line is a small record; years of envelope lines are a few hundred records.

---

## 3. Review: everything that touches money

What's there today, and where the pieces don't talk to each other. Each point says what it would mean for her. Ordered by how much it helps.

### A. Four kinds of "account" that don't know about each other — make them one list (session 3d, after its own plan)

Today:

- **Paycheck accounts:** Pay schedule → Where it goes. Each has a name, a day and an amount.
- **Bank accounts:** Balances, linked to a paycheck account, to second tithe, or to nothing.
- **Cards:** Money → My bills and cards. Linked to Balances separately.
- **Cash envelopes:** new.
- Bills say "Paid from" a *paycheck account*, not a bank account.

**Its own write-up: [`MONEY-PLACES-PLAN.md`](MONEY-PLACES-PLAN.md)** (Nov 30), Jen OK'd it Nov 30; built in version 0.25.0. The review of Nov 30 changed three things below: no new `places` record (the list is built from what's already saved), "Paid from" stays a paycheck account, and "Gifts" is only an envelope's name.

Proposal: **My money places**, one list on Money, where each place is a **bank account, card or envelope**, with what it's for as labels: "Paycheck goes here", "Second tithe", "Bills come out of here", or her own label (like Savings). Balances, Pay schedule and bills all point at the same place.

- For her: one place to see and name everything. An account she marks "Second tithe" in one place is second tithe everywhere. "Paid from" on a bill stays a paycheck account (which already shows its bank's own name, like Chime): a savings account or a card has no payday, so the bills-until-its-money-comes and "to spend" math has nothing to count to (review, Nov 30).
- Build: keep today's records and add no new one. The list is put together each time it opens from the pay schedule, the bank links, her cards and her envelopes, which already hold every label. A `places` index would be a second copy of the same facts, and copies drift (Jen's rule from cards, session 3a). No database change.

### A2. Cards and SimpleFIN cards, matched better (Jen, Nov 29; session 3a)

**Built Nov 29 (version 0.22.0).** Saying "Not one of my cards", or unmatching a card, is remembered (`notMine` on the link), so matching by the last 4 never undoes her answer. The payoff calculator's **What you owe** is built too (part D).


Today she types each card in Money, and Balances separately asks "Which card is this?" for every card SimpleFIN finds (about 10 questions), even though both sides know the last 4 numbers.

- **Matched by itself on the last 4.** A SimpleFIN card ending 4417 and her card ending 4417 are linked with no question: "Matched to Discover. Not right? Change it." It asks only when the last 4 are missing or two cards share them.
- **Add it to my cards, in one tap,** for a SimpleFIN card she hasn't typed in. The name and last 4 are filled in once, as labels she can change; she adds only the rate, due day and minimum.
- **One card, one page.** A card in My bills and cards shows the bank's balance, last charge and limit next to its rate, due day and minimum, with **Change which bank card this is**.
- **Only cards match cards.** A bank account ending 4417 is never matched to a card ending 4417. If her card has no last 4, or the bank's name doesn't show them, it asks as it does now.
- **A helper's phone** shows a card's page with what she typed only (rate, due day, minimum, limit), never the bank's numbers.
- **Not linked stands out** on both sides: "Not connected to your bank" in Money, "Not one of your cards yet" on Balances.

**No copied balances (Jen: that's how you get drift).** What the bank sends (balance, pending charges, last charge, payments seen) is never saved on the card record; it's read from the latest bank check every time. The card keeps only what the bank doesn't send: rate and 0% offer, due day, minimum, credit limit, notes. The credit limit moves from the bank link onto the card, so a card without SimpleFIN can have one too. A bank card that isn't one of her cards yet keeps its limit on the link, and **Add it to my cards** carries it over. The move happens on her phone the first time it sees the card, the same way envelopes were moved over, so two phones doing it at once can't lose or double it. The payoff calculator starts from the bank's balance for a linked card, and asks "How much?" otherwise (part D). A card with no SimpleFIN link, a friend's or one that won't connect, works on its typed details as it does now.

### B. "To spend" that counts everything, per account (session 3c)

**Built Nov 30 (version 0.24.0)**, in the prototype and the app together. Tests: `tests/session3c.test.js`. It shows as "About $1,267 to spend until Fri 12/11" at the top of each paycheck account's card on Money (and on its folded "all paid" line); tapping it shows the lines. The math is `spendUntil` in `core/money.js`; a bill paid online is looked for with `paymentsSeen` in `core/bank.js`. Found while building it and fixed: a second tithe move whose money out had dropped off the bank's list could take next payday's move of the same amount as its own; it now looks only up to 4 days after.

Money already works out the bills due from each paycheck account before its next money comes. Balances knows the real balance, and part 1 adds pending checks. None of them meet.

Proposal: on Money, each account's card leads with **"About $412 to spend until Thursday"**. That's the bank's available balance, minus checks not taken out, minus bills still due from that account before its next money, minus second tithe still to move out of it. Tapping it shows the lines that make up the number.

**Reviewed Nov 29, with Jen's answers:**

- **"Until"** is the day before that account's next money arrives (Pay schedule → Where it goes), which can be before payday. Bills past due count too.
- **Short:** when the number is below zero it says "**$50 short until Thursday**" (Jen, Nov 29), never "−$50 to spend".
- **Which bank account:** bills are paid from a paycheck account, and Balances links bank accounts to it ("Paycheck goes here"). One bank account is linked to each paycheck account (picking a new one moves the link off the old one, as the app has done since version 0.15.0), and it shows the number. None linked: Money keeps today's bills-only view for that account, with "Connect it on Balances to see what's left." A bank account linked to no paycheck account (savings, the tithe account) keeps today's "balance minus checks".
- **No bill counted twice:** a bill that "Looks paid" (the bank already shows its charge, pending or posted) isn't counted as still due, because that charge is already off the balance. Neither is a bill paid by a check that's still on the register: the check is counted instead.
- **Paid online, not taken out yet:** a bill she marked paid with no check (Online or autopay, and every payment from before version 0.22.0) keeps counting until her bank shows a charge for it, or for 5 days at most. This is its own search, not "Looks paid" (which only looks at bills still due): money out of that bank account from 10 days before the day she marked it paid on (Jen, Nov 30: on first use she marked bills paid that were already out of her balance, and they were counted twice; charges on or after that day are tried first), by the bill's amount within a cent or its statement name. Each charge is used once. A card payment waits for the money to leave her bank too (Jen, Dec 22, version 0.70.1); the card's own account showing it isn't enough.
- **Checks with no account yet** (saved on a helper's phone) aren't taken off any account until she picks one; the breakdown says "1 check with no account yet, not counted".
- **Second tithe still to move** (Jen, Nov 29: nothing about which account funds it is fixed anywhere): it's taken off the account the **last** move to her second tithe account came out of, as Lifehack saw it. Before Lifehack has seen one, it isn't taken off any account; the breakdown shows "Second tithe still to move: $120.00" on its own line instead. It stops counting as soon as the money is seen leaving that account (below), even before it arrives.

#### Money out of one bank, into another (Jen, Nov 29; session 3b)

**Built Nov 30 (version 0.23.0)**, in the prototype and the app together, with the Tithes calculator counting only paychecks (below). Tests: `tests/session3b.test.js`. Split off from "to spend" (Jen, Nov 30) because "to spend" needs to know which account the last move came out of. Found in the browser run-through and fixed: the calculator's Second tithe now takes a deposit into her tithe account that matches the tithe due over an older one; a deposit of a different amount still shows with its warning, but only her **Sent** marks it (Jen: it marks paid by itself only for the right amount); and **Not this one** is under the calculator's Second tithe too, since that paycheck isn't listed again in the card below.

Before 3b, "Paid it" for second tithe looked only at the money arriving in the second tithe account. Session 3b also finds the other half: where it came from.

- **Paid it by itself, as today** (Jen, Nov 29): whenever the right amount arrives in her second tithe account, it marks that paycheck's move paid, wherever it came from. No question is ever asked. "Not this one" undoes a wrong match.
- **Where it came from:** money out of **any** of her paycheck accounts (any bank account linked to a paycheck account), the same amount within a cent, on the same day as the money in or up to 4 days before it. Nothing names one account as "the tithe one" (Jen, Nov 29). A same-day move is never left out: hers is Chime Checking to Chime Savings, which is instant. Moves between two banks take 1 to 3 business days.
- **One rule for both halves:** the same amount within a cent, and a pending charge counts, as with checks (the bank's balance already takes it off). A rounded move within $1 of what was owed still marks it paid, as today, when the money in is found but no money out matches exactly. A half matched while pending stays matched when it posts (same amount, same account; the bank may give it a new id). Two paychecks' worth moved at once still counts, as today.
- **On its way:** money out found, money in not yet: Tithes says "On its way: left Wells Fargo Tue 12/01." If nothing arrives within 4 days, it stops waiting: the note goes, and that paycheck shows **Paid it** as before.
- **Each charge is used once.** Both halves are kept on the move (`tx` for the money in, `txOut` for the money out). Neither is offered as "Looks paid" for a bill, clears a check, or counts as "Looks like it came" for a paycheck.
- **The Tithes calculator counts only paychecks** (Jen, Nov 29). Today it counts any money into a paycheck account within 2 days of payday, so a transfer would add 10% to her tithe due. Since 3b it counts only money her bank names as a **direct deposit** (payroll) or a **check deposited** ("Mobile deposit", "Check deposit", "Remote deposit"); transfers and anything else are never counted, matched or not. If her bank names her paycheck some other way and nothing is counted, the tithe due box still takes what she types, as now. Tests use common bank wordings ("PAYROLL", "DIRECT DEP", "MOBILE DEPOSIT"); the first time her real deposits come through, Claude checks the calculator lists them, and adds her banks' wording if not.
- **For her:** Tithes says "Moved from Chime Checking to Chime Savings Tue 12/01".
- Only her connected banks can be matched. If the account it came from isn't connected, only the money arriving is found, as today.
- This is the first piece of transfers (part E). The rest of E (ATM into an envelope, any bank-to-bank move) stays in session 6 and uses the same matching.

- For her: the one number she actually wants, on her phones. A helper's phone keeps today's bills-only view.

**Gate (she does it alone, on her phone):** reads what she can spend until her next money on each account, taps it to see why, and sees her second tithe marked moved by itself, with where it came from.

### C. A paycheck is typed in three places — make it one

Today a paycheck gets in through three doors:

- **I got paid:** she types it.
- **"It came"** prompts on Money (now with bank hints).
- **The Tithes calculator:** reads the bank deposits. Its **Sent** saves the paycheck as "tithe due × 10", which is a guess.

Proposal: one paycheck record per payday, **filled from the bank deposits by itself** when they show up (as the calculator already finds them). "I got paid" becomes "Is this right?" with the amounts already in. Money, Tithes and the calculator all read that one record.

- For her: no typing on most paydays, and Tithes and Money never disagree.
- Fixes the "× 10" guess.

### D. Bills and cards matched to the bank charge that paid them

- **(Session 6.)** "Looks paid" finds the charge, but marking paid doesn't remember which charge it was. The same charge could suggest two bills, and the amount she paid has to be typed.
  - Proposal: keep the bank charge on the payment, as second tithe moves already do. "Mark paid" takes the bank's amount.
- **Payoff calculator (session 3a):** starts from made-up amounts ($500, $1,000…), even though Balances knows exactly what she owes on each card.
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
- Gifts in My Collection (`COLLECTION-PLAN.md`) can have a price. **It stays a note; it doesn't come out of a Gifts envelope, for now (Jen, Nov 30).**

### Session 7: what it builds (written and built Nov 30, version 0.30.0)

Checked against `main` first. What was there: a calendar item's expense had an amount, a kind, a note and a receipt photo, but no **Paid with**, and only **Delete** (no way to change one). A second tithe expense already had **Paid with** (Card or bank, or a second tithe envelope). The top of Money was a Balances card (In the bank, After outstanding checks, Owed on cards).

**Paid with on a calendar item's expense (F).** The same **Paid with** piece as a second tithe expense, shared by both forms: **Card or bank** (picked to start, so nothing has to be chosen) or one of her envelopes, with "It comes out of Groceries: $60.00 now". An envelope gets a **Take money out** line on the expense's day, named for the item ("Dr. Patel · Copay"), never taking it below $0, as second tithe does. Deleting the expense takes that line off, so the cash is back; Undo brings both back. Card or bank is only a label for now: matching an expense to its bank charge, as bills do, waits for a later session.

**Change on a calendar item's expense** (the "everything changeable" rule). Each expense has **Change** next to Delete. It opens the same form with everything filled in (kind, amount, Paid with, note, photo); Save puts the new one in its place and moves its envelope line to match, with Undo.

**Money at a glance (G).** The card at the top of Money becomes **Money at a glance**, one line each, each a tap to its screen:

- **To spend until payday** (her phones, once her bank is checked): what each paycheck account can spend until its money comes, added up (session 3c's numbers), or how short. Taps to Balances.
- **In the bank** (and **After outstanding checks** when there are some). Taps to Balances.
- **Owed on cards.** Taps to Balances, on Cards.
- **Cash:** all her envelopes. Taps to Cash.
- **Second tithe.** Taps to Tithes.
- **First tithe still to pay** this tithe year (only when there is some). Taps to First tithe.
- **Bills before payday:** what's still due. Taps to My bills and cards.

The reconnect and "new account to set up" notes stay on it. A helper's phone shows the lines it can know (Cash, Second tithe, First tithe, Bills), with no bank lines, as today.

**Tidy-ups (H).**
- One way to read a typed amount ("$1,200.50", "1200.5", " 40 ") shared by the money forms: `readAmount` in `core/money.js`, used by bills, envelopes and calendar expenses.
- A check's **To** suggests her payees from Contacts too (the places bills are paid to), not only her bill names and earlier checks.
- Left as it is: the second tithe start number. A helper's phone still needs it (it can't see her accounts), so it stays.

Nothing here is required: Paid with starts on Card or bank, and every line on the glance card is just a shortcut.

---

## Order to build (this plan and My Collection together)

One list for both plans, so each session is a size that fits and nothing waits on something built later. Jen can swap the order of sessions 4–5 and 6–7, and of 6a and 6b. Session 3d can move later too: nothing after it waits on it.

| Session | Builds | She can then |
|---|---|---|
| 1 (Nov 29, version 0.20.0, built) | Envelope history (part 2, without part F). Checks and charges not taken out yet (part 1, typed on Balances), cleared by the bank's charge, pending or posted, oldest first, one charge for one thing. "To spend" on each account, on In the bank and on Money's Balances card | Put money in and take it out of an envelope with a note, see its history, count it; write down a check and see what's left to spend in that account; see a check marked taken out by itself |
| 2 (Nov 29, version 0.21.0, built) | The Money screen tidied (`MONEY-SCREEN-PLAN.md`, Jen, Nov 29): the rest as tiles two across above the bills due and Mark paid, big-text fixes | Find everything on Money with far less scrolling, readable with big text |
| 3a (Nov 29, version 0.22.0, built) | Mark paid and First tithe Sent "by check" (part 1's last section). Cards matched to SimpleFIN by their last 4, added in one tap, one page per card, no copied balances (A2). Payoff from the real card balance (D's payoff part only) | Mark a bill or first tithe paid by check without typing it twice; have her cards connect to her bank by themselves, and add one the bank found in one tap; see each card's bank balance on its page; start the payoff calculator from what she really owes |
| 3b (Nov 30, version 0.23.0, built) | Money out of one bank matched to money in at the other (where second tithe came from, On its way, each charge used once). The Tithes calculator counts only direct deposits and checks deposited | See her second tithe marked moved by itself, with where it came from, and "On its way" while it's between banks; have the tithe calculator never count money moved between her accounts |
| 3c (Nov 30, version 0.24.0, built) | "About $412 to spend until Thursday" (B), with no bill counted twice, bills paid online counted until the bank shows them, and second tithe still to move | See what she can spend until her next money on each account, or how short she is |
| 3d (Nov 30, version 0.25.0, built) | My money places (A): its own write-up ([`MONEY-PLACES-PLAN.md`](MONEY-PLACES-PLAN.md)), Jen OK'd Nov 30 | See all her accounts, cards and envelopes in one list |
| 4 (Nov 30, version 0.26.0, built) | My Collection, part 1 (`COLLECTION-PLAN.md`): items, buckets (Plain and Kit), tags, photos with small previews kept on the phone, search, Purchased from, "already in your collection", Print this bucket | Put in her Book Nooks with photos, make buckets, search in the store, even with no signal; print a bucket or save it as a PDF |
| 5 (Nov 30, version 0.27.0, built) | My Collection, part 2: Scan and book lookup, Gifts on each birthday's page, Who is this? on birthdays, Given | Scan a book and know if she has it, or add it with the title already in; see gifts for each person |
| 6a (Nov 30, version 0.28.0, built; [`PAYDAY-PLAN.md`](PAYDAY-PLAN.md)) | One paycheck from the bank (C): It came filled in from her bank, That's right / Not my paycheck / Change it, one rule for what counts as pay, each deposit used once, the calculator's Sent saving the paycheck from the deposits (no more × 10); any amount reaching her second tithe account recorded as is | Tap That's right on payday instead of typing; set aside a deposit that isn't pay; fix or remove a paycheck; adjust the tithe without changing her pay |
| 6b (Nov 30, version 0.29.0, built; same write-up) | Bills keep the bank charge that paid them (D, the rest), Paid on starting on the bank's day, Change and Remove a payment; moves between her own bank accounts and ATM cash split across envelopes (E) | Mark a bill paid on the bank's day with that charge never offered for another bill, and change or remove it later; see "Moved to Truist savings"; split ATM cash across envelopes, or say it paid for something |
| 7 (Nov 30, version 0.30.0, built; "Session 7" above) | Shared Paid with (F) on calendar expenses, with Change; Money at a glance (G); the tidy-ups (H) | Pay a copay from an envelope; change an expense; see her whole money picture at the top of Money |

Each session: prototype first, then the app, in the same pull request, with tests. Any database change is done by the app itself, as the other features are.

**What `/ops` can count.** Her records are locked on her phones before they reach the Worker, and the Worker doesn't know which kind a record is. So `/ops` can't count checks or envelope lines, and the money sessions add nothing there. Things the Worker itself does (My Collection's book lookups) are counted there.

## Questions for Jen

Answered with a default so session 1 could start; each can change:

1. Should a helper's phone (yours) see her checks? **For now: yes, the list only**, like bills; no balances, no "to spend".
2. "To spend": should it also take out first tithe still to pay? **For now: second tithe yes, first tithe no** (session 3c). It comes off the account the last move came out of; no account is fixed as the one that funds it (Jen, Nov 29).
4. Split session 3 in two? **Yes (Jen, Nov 29):** 3a and 3b, above.
5. Cancelling a check written for a bill: does the bill go back to Due? **Yes (Jen, Nov 29).**
3. How long should envelope history be kept? **For now: for good** (it's small).
