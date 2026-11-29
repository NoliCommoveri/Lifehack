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

### A. Four kinds of "account" that don't know about each other — make them one list (session 3b, after its own plan)

Today:

- **Paycheck accounts:** Pay schedule → Where it goes. Each has a name, a day and an amount.
- **Bank accounts:** Balances, linked to a paycheck account, to second tithe, or to nothing.
- **Cards:** Money → My bills and cards. Linked to Balances separately.
- **Cash envelopes:** new.
- Bills say "Paid from" a *paycheck account*, not a bank account.

**Not ready to build (review, Nov 29):** before session 3b, this part gets its own write-up and prototype screens for Jen to OK: what the list looks like, what she taps, how labels are set, and how it replaces the two places a paycheck account is linked to a bank account today (Pay schedule and Balances), so they can't drift.

Proposal: **My money places**, one list on Money, where each place is a **bank account, card or envelope**, with what it's for as labels: "Paycheck goes here", "Second tithe", "Bills come out of here", "Gifts". Balances, Pay schedule and bills all point at the same place.

- For her: one place to see and name everything. "Paid from" can pick her real Chime account. An account she marks "Second tithe" in one place is second tithe everywhere.
- Build: keep today's records. Add one small `places` index that each existing record points to, so nothing old breaks. Add one screen.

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

### B. "To spend" that counts everything, per account (session 3b)

Money already works out the bills due from each paycheck account before its next money comes. Balances knows the real balance, and part 1 adds pending checks. None of them meet.

Proposal: on Money, each account's card leads with **"About $412 to spend until Thursday"**. That's the bank's available balance, minus checks not taken out, minus bills still due from that account before its next deposit, minus second tithe still to move out of it. Tapping it shows the lines that make up the number.

- **No bill counted twice:** a bill that "Looks paid" (the bank already shows its charge, pending or posted) isn't counted as still due, because that charge is already off the balance. Neither is a bill paid by a check that's still on the register: the check is counted instead.

- **Paid online, not taken out yet:** a bill she marked paid **Online or autopay** keeps counting until her bank shows a charge for it (pending or posted, by amount or statement name), or for 5 days at most. Otherwise "to spend" would be too high until the bank takes it out.
- **Second tithe comes out of the set-amount account** (Jen, Nov 29): the paycheck account that gets the same amount every paycheck (Pay schedule → Where it goes). If she ever has two set-amount accounts, she picks which one once. It stops counting as soon as that account shows the money going out (see "Money out of one bank, into another" below), even before it arrives at the second tithe account.

#### Money out of one bank, into another (Jen, Nov 29)

Today "Paid it" for second tithe looks only at the money arriving in the second tithe account. Session 3b also finds the other half: the same amount leaving the set-amount account.

- **A match** is money out of one of her bank accounts and money in to another of her bank accounts, the same amount within a cent, with the money in on the same day or up to 4 days later, whatever the banks. A same-day move is never left out: hers is Chime Checking to Chime Savings, which is instant (Jen, Nov 29). Moves between two banks take 1 to 3 business days. A pending charge counts, as with checks, since the bank's balance already takes it off.
- **Counted by itself only from the set-amount paycheck account into her second tithe account** (Jen, Nov 29). That's the move second tithe always makes.
- **Any other pair asks** (Jen, Nov 29): money between any two of her other accounts (another paycheck account into the tithe account, or the set-amount account into an account that isn't the tithe one) shows on Tithes as "$120.00 moved from Chime Checking to Chime Savings Tue 12/01. Was this for second tithe?" with **Yes, for my 12/01 paycheck** and **No**. Yes counts it as that paycheck's move. No remembers both charges as a move between her own accounts, never asked about again and never counted as spending. Nothing counts as second tithe without her Yes, except the one pair above.
- **Each charge is used once.** Both halves are kept on the move (`tx` for the money in, `txOut` for the money out), so neither is offered as "Looks paid" for a bill, as a check, or as a paycheck.
- **For her:** Tithes says "Moved from Chime Checking to Chime Savings Tue 12/01". Between two banks, while it's on its way: "On its way: left Wells Fargo Tue 12/01." "Not this one" undoes a wrong match on either half.
- Only her two connected banks can be matched. If the set-amount account isn't connected, only the money arriving is found, as today.
- This is the first piece of transfers (part E). The rest of E (ATM into an envelope, any bank-to-bank move) stays in session 6 and uses the same matching.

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
- Gifts in My Collection (`COLLECTION-PLAN.md`) can have a price. Jen to decide whether buying one should also come out of a Gifts envelope.

---

## Order to build (this plan and My Collection together)

One list for both plans, so each session is a size that fits and nothing waits on something built later. Jen can swap the order of sessions 4–5 and 6–7.

| Session | Builds | She can then |
|---|---|---|
| 1 (Nov 29, version 0.20.0, built) | Envelope history (part 2, without part F). Checks and charges not taken out yet (part 1, typed on Balances), cleared by the bank's charge, pending or posted, oldest first, one charge for one thing. "To spend" on each account, on In the bank and on Money's Balances card | Put money in and take it out of an envelope with a note, see its history, count it; write down a check and see what's left to spend in that account; see a check marked taken out by itself |
| 2 (Nov 29, version 0.21.0, built) | The Money screen tidied (`MONEY-SCREEN-PLAN.md`, Jen, Nov 29): the rest as tiles two across above the bills due and Mark paid, big-text fixes | Find everything on Money with far less scrolling, readable with big text |
| 3a (Nov 29, version 0.22.0, built) | Mark paid and First tithe Sent "by check" (part 1's last section). Cards matched to SimpleFIN by their last 4, added in one tap, one page per card, no copied balances (A2). Payoff from the real card balance (D's payoff part only) | Mark a bill or first tithe paid by check without typing it twice; have her cards connect to her bank by themselves, and add one the bank found in one tap; see each card's bank balance on its page; start the payoff calculator from what she really owes |
| 3b | "About $412 to spend until Thursday" (B), with no bill counted twice, bills paid online counted until the bank shows them, and second tithe out of the set-amount account. Money out of one bank matched to money in at the other. My money places (A), once Jen OKs its own plan and prototype screens | See what she can spend until her next payday; see her second tithe leave her set-amount account and arrive at her tithe account by itself, and be asked "Was this for second tithe?" about any other move between her accounts; see all her accounts, cards and envelopes in one list |
| 4 | My Collection, part 1 (`COLLECTION-PLAN.md`): items, buckets, tags, photos with small previews kept on the phone, search, "already in your collection" | Put in her kits with photos, make buckets, and search in the store, even with no signal |
| 5 | My Collection, part 2: Scan and book lookup, the Gifts line on Birthdays, Given | Scan a book and know if she has it, or add it with the title already in; see gifts for each person |
| 6 | One paycheck from the bank (C), bills keep the bank charge that paid them (D, the rest), the rest of transfers (E) | Have most paydays fill in by themselves; mark a bill paid with the bank's amount already in |
| 7 | Shared Paid with (F), Money at a glance (G), the tidy-ups (H) | Pay a copay from an envelope; see her whole money picture at the top of Money |

Each session: prototype first, then the app, in the same pull request, with tests. Any database change is done by the app itself, as the other features are.

**What `/ops` can count.** Her records are locked on her phones before they reach the Worker, and the Worker doesn't know which kind a record is. So `/ops` can't count checks or envelope lines, and the money sessions add nothing there. Things the Worker itself does (My Collection's book lookups) are counted there.

## Questions for Jen

Answered with a default so session 1 could start; each can change:

1. Should a helper's phone (yours) see her checks? **For now: yes, the list only**, like bills; no balances, no "to spend".
2. "To spend": should it also take out first tithe still to pay? **For now: second tithe yes, first tithe no** (session 3b). Second tithe comes out of the set-amount account (Jen, Nov 29).
4. Split session 3 in two? **Yes (Jen, Nov 29):** 3a and 3b, above.
5. Cancelling a check written for a bill: does the bill go back to Due? **Yes (Jen, Nov 29).**
3. How long should envelope history be kept? **For now: for good** (it's small).
