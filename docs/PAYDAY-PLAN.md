# Paydays from the bank, bills that remember their charge, and transfers (sessions 6a and 6b, plan, Nov 30)

**Status:** written Nov 30; Jen answered every question the same day (at the end). **Session 6a built Nov 30 (version 0.28.0)**, in the prototype and the app together. Tests: `tests/session6a.test.js`. **Session 6b reviewed and built Nov 30 (version 0.29.0)**, in the prototype and the app together. Tests: `tests/session6b.test.js`. Each session goes into the prototype first and then the app, in the same pull request. This is parts C, D (the rest) and E of [`MONEY-PROFILE-PLAN.md`](MONEY-PROFILE-PLAN.md). Session 6 in its build order is split in two here, as session 3 was.

**Nothing is required** (Jen, Nov 30). Lifehack is there to make her life easier, not to stress or frustrate her. Every card or question in this plan can be put away with a no-thanks, and nothing comes back to nag her about it.

**Goal:** on most paydays she doesn't type her paycheck; she checks it with one tap. A bank charge is used for one thing only: one bill, one paycheck, one check, one move. Money moved between her own accounts, or taken out at the ATM into an envelope, is never mistaken for pay or for a bill.

## What's there today (checked against `main`, version 0.27.0)

- **One paycheck record per payday already exists.** Each paycheck account's money is kept on it with its amount, and the total is filled in once every account's money is in ("Still waiting on Thursday's"). Money, Tithes and the calculator all read it.
- **Three ways in:** **I got paid** (typed), the **It came** cards on Today and Money (with "Deposit found" when her bank shows it), and the **Tithes calculator** (its **Sent** saves the paycheck).
- **The calculator's guess:** when she taps **Sent**, the paycheck is saved with a take-home of *the tithe box × 10*, instead of from the deposits the calculator lists right above it. So when she adjusts the box (a deposited check, cash in hand, or a wrong amount showing), the app rewrites her pay to match. Her pay and her tithes should never touch that way.
- **Second tithe that doesn't match:** when what arrives in her second tithe account is within $1 of the tithe due, it's marked by itself (Jen, Nov 29), and that stays. When it's further off, Tithes shows an amber "That's $X less than the tithe due" with **Sent**, but **Sent** records the calculator's number, not what actually landed.
- **Two rules for "is this pay?":** the calculator counts only money her bank calls a direct deposit or a check deposit (session 3b). "Deposit found" goes by the amount alone, so $600 moved in from her savings on a Wednesday could look like Wednesday's $600 paycheck.
- **"It came" is saved as today.** A deposit she marks a few days late is saved with today's date, not the day it came (the backfill rule, Nov 30).
- **Bills:** "Payment found" already fills in the bank's amount when she taps **Mark paid** (since version 0.15.0). But the payment doesn't remember which charge it was, so once one $60 bill is paid, the same $60 charge can be offered for a second $60 bill. And the **Paid on** box starts on today, not on the day the bank shows.
- **Moves between her accounts:** only second tithe is matched both ways (session 3b). Any other move, and cash from the ATM, is just a charge on Balances.

## Session 6a: her paycheck from the bank

### What she sees

**On payday, the It came card fills itself in.** When her bank shows a paycheck in the account it goes to:

> **Wells Fargo checking: $612.40 came in Fri 12/11.**
> For your Fri 12/11 paycheck · Direct deposit
> **[That's right]**  [Not my paycheck]  [Change it]  [Not now]

- **That's right** saves it with the bank's amount and the bank's day (not today), and remembers that bank deposit. One tap.
- **Change it** opens today's I got paid pad with the amount in, and a **Came on** day box that starts on the bank's day.
- **Not my paycheck** (a tax refund, money from a friend) sets that deposit aside. It's never offered for a paycheck again, and the card goes back to waiting.
- With two paycheck accounts, each fills in on its own day. After the first, the card says "Still waiting on Chime checking (Thu 12/10)". When the last one comes in, she sees the whole paycheck with both tithes, as today.
- **Not now** puts the card away until tomorrow; it never comes back after that payday's tithes are figured. Friday's calculator lists the deposits either way.
- **Nothing is saved without her tap** (Jen, Nov 30: question 1). Until she taps, the paycheck counts nowhere, just like today.
- A deposit she marks without the bank (**Type it**, or an account that isn't connected) gets the same **Came on** box: it starts on today and can go back, never forward.

**The Tithes calculator adds up her deposits; it doesn't police her** (Jen, Nov 30). Her real payday: the set $250 comes into one account Wednesday, the rest into the other Friday, and she sends nothing on Wednesday. On Friday she opens the calculator:

- **It lists that payday's deposits** in both paycheck accounts (Wednesday's and Friday's), plus a check she deposited that period (the bank shows it), each with its 10%, and the total. Its rows have the same **Not my paycheck** as It came.
- **The tithe box starts on 10% of that total.** She changes it only when the amount looks wrong, or when she had income the app can't see (cash in hand). Whatever she types is her tithe; it never changes her pay.
- **First tithe: Sent** records what's in the box, on the day in **Sent on**, as today.
- **Second tithe:** she starts the move at her bank herself. The calculator looks for it in her second tithe account (usually the next day):
  - **Within $1 of the tithe due:** marked by itself, as today.
  - **Further off:** Tithes tells her once: "$100.00 came into Truist savings Sat 12/12. That's $22.48 less than the tithe due. Did you want to add to your second tithe cash?" The amount pad has $22.48 in it, and she can change it. **Add it** puts that in her second tithe envelope (Put money in, on the day she picks, note "Second tithe, 12/11 paycheck") and marks that payday done. **No, it's fine** marks it done with what landed. When more than the tithe due arrives, she sees the difference with only **That's fine**.
  - **Done means done.** Once it's marked by itself, added to or dismissed, she's never asked about that payday again, and nothing else is changed to make the numbers agree. If nothing ever arrives, **Sent** (or Not this time) closes it the same way.
  - What's recorded is what landed (and what she added to the envelope), never the calculator's number.
- **Her pay is her direct deposits, nothing else:** the two deposits into her two paycheck accounts (and a check she deposits, if she says it's pay). The paycheck is saved from them, never from the tithe box.

**Changing it later** (the "everything changeable" rule): **Money → I got paid** shows the latest paycheck with **Change** (the amount, the day, or Not my paycheck) and **Remove this paycheck**. Removing it puts back the It came card.

### Behind it

- **One rule for "is this pay?",** used by both It came and the calculator: money into a bank account matched to that paycheck account, called a direct deposit or a check deposit by the bank, from 2 days before that account's day to 2 days after. A fixed amount still has to be within $1. A changing one no longer has to be within a quarter of last time's: being a direct deposit on the right day is enough, because she taps to confirm anyway.
- **Each deposit is used once.** It's kept on the paycheck (`tx`, as 'account|charge', like a second tithe move), so it can't be offered for another payday, for "Looks paid", or for a check. Not my paycheck is kept too (a short list on her settings), so a set-aside deposit doesn't come back.
- **The take-home is always the sum of the deposits.** Her tithes are their own records and are never checked against the paycheck.
- **Her second tithe available is two balances added together** (Jen, Nov 30): her second tithe account's balance and her second tithe cash envelope, as Tithes already shows on her phones (version 0.19.0). The calculator's number is used only to find the deposit and ask about it, never to track second tithe after that. If she keeps tithe money anywhere else, or puts in less than 10%, that's hers to decide.
- **Before a payday is marked done,** session 3c's "to spend" keeps taking that payday's second tithe off the account it usually leaves from, as today. Once it's done, by any of the three ways, it stops.
- **Paychecks already saved the × 10 way** (marked `fromCalc`) are left as they are; she can change one by hand from I got paid. No database change is needed.
- **A helper's phone** sees the saved paycheck, as today, but no bank deposits and no It came cards (bank information stays on her phones).

### She can then (6a)

Tap **That's right** on payday instead of typing her paycheck; set aside a deposit that isn't pay; fix or remove a paycheck afterwards; on Friday, see her whole payday (Wednesday's and Friday's deposits) with its tithes, adjust the box when she needs to, and have whatever she moves to second tithe recorded as it is, with her pay never changed by it.

## Session 6b: bills that remember their charge, and transfers

**Reviewed Nov 30 against `main` (version 0.28.0) and fixed before building:** a payment to one of her cards is never a move; a charge the bank re-numbers when it posts keeps its match; she can change or remove a bill payment after the Undo is gone; ATM withdrawals go back 10 days (all her bank sends); an older app version saving a bill drops the charge; a move needs transfer wording or the next day; where Not a move sits; where her ATM answers are kept; ATM fees never ask; No thanks stays changeable.

### Bills and cards (the rest of part D)

- **Mark paid keeps the charge.** When **Payment found** is there and she taps **Mark paid**, the payment remembers that charge (`tx: { key, acct, amount, day, pending }` on the payment). That charge is never offered for another bill, a check or a paycheck. A bill paid **by check** doesn't keep it: the check clears by itself, as today.
- **Paid on starts on the bank's day** when a payment was found. She can still change it, never past today; the charge is kept either way.
- **Undo, Change and Remove.** Undo frees the charge, as before. Once Undo is gone, a paid bill on Money has **Change** (the amount and Paid on) and **Remove this payment** (with Undo); removing the latest payment puts the bill back to Due on its date and frees the charge. A bill paid by check says so and sends her to the check on Balances, where cancelling it already takes the payment off.
- Session 3c's "paid online, not taken out yet" search stops searching for a payment that already has its charge. It's just matched, so it can never be counted twice.
- Card minimums and statement balances stay typed (SimpleFIN doesn't send them).

### A charge the bank re-numbers

The bank can give a pending charge a new id once it posts. Every saved match (a bill's charge, a move set aside with Not a move, an ATM withdrawal she answered) keeps the account, amount and day too, and finds the same charge again as checks and second tithe moves already do: the same amount in the same account, from that day to 4 days after, not used by anything else. So nothing asks her twice.

### Moves between her own bank accounts (part E)

**A bank-to-bank move** is money out of one of her connected **bank** accounts and the same amount (to the cent) into another bank account. Cards are never part of a move: a payment from her bank to a card stays a card payment, found by **Payment found**.

- **When the two match:** on the same day or the next, or up to 4 days later when either side's wording says it's a transfer ("TRANSFER", "XFER"). That keeps a $50 paid to someone and an unrelated $50 coming in elsewhere from looking like a move.
- **Never part of a move:** a paycheck (money in her bank calls a direct deposit or check deposit), an ATM withdrawal, money into her second tithe account (that's session 3b's, with its own Paid it and Not this one), and any charge already used by a bill, a check, a paycheck or a second tithe move.
- **What she sees:** in the **Recent** list on Balances (where **My money places → See its charges and checks** goes), both charges say what they were: "Moved to Truist savings" and "Moved from Wells Fargo checking", instead of two unexplained charges. Second tithe moves are labeled the same way.
- **What it changes:** a move is never offered as Payment found, Deposit found, a paycheck or a check.
- **Not a move,** a small link under either labeled charge (her phones only), undoes the pairing, with Undo. It's kept on her settings (the last 60), like Not my paycheck.
- Only her connected banks can be matched. If one side isn't connected, nothing is guessed.

### Cash from the ATM (Jen, Nov 30)

She usually gets cash as cash back at the register, which her bank folds into the store's charge, so Lifehack can't see it; she adds it to an envelope herself, as today. She uses an ATM now and then, usually for a holy day offering or something that has to be paid in cash. When her bank shows an ATM withdrawal (the bank's wording, such as "ATM WITHDRAWAL", "ATM W/D" or "CASH WITHDRAWAL"; never an ATM fee, a balance check or a deposit at the ATM), Money shows a card, like It came:

> **$100.00 cash from the ATM, Tue 12/01** (Wells Fargo checking)
> Would you like to record what it was used for?
> [Put some in envelopes]  [Used it to pay something]  [No thanks]

- **No thanks** closes the card for good. Inside, it's treated as Used it to pay something, with no note, and dropped. Nothing goes into an envelope.
- **Used it to pay something** closes the card the same way, with an optional note ("Holy day offering").
- **Put some in envelopes** shows each envelope with an amount box, empty. She fills in one or several (say $60 in Groceries and $40 in Second tithe). Together they can be less than what she took out but never more. Below them: **Used to pay something: $40.00**, worked out from what's left, with an optional note.
- **Save** adds **Put money in** to each envelope she filled, on the bank's day, with the note "From the ATM", and remembers that withdrawal, so it's never asked about again. Undo takes it all back out.
- It shows for withdrawals in the last 10 days (all her bank sends Lifehack), on her phones only (not a helper's).
- **Where her answers are kept:** No thanks and Used it to pay something on her settings (the last 60), like Not my paycheck; envelope lines remember the withdrawal they came from.
- Each envelope line stays changeable from that envelope's history, as every envelope line is today. Removing all of them brings back the card (while the withdrawal is still in the last 10 days).
- **Changing her mind after No thanks:** she can still put that cash in an envelope from the envelope's **Put money in**, as today. The card doesn't come back to ask.

### Older app versions

An app version from before 6b that saves a bill drops the charge it was paid with (it doesn't know that field), so the charge could be offered again. Every phone updates by itself (the Update on Today), so this is only for a phone not opened since.

### She can then (6b)

Mark a bill paid on the day her bank shows, with that charge never offered for another bill; see "Moved to Truist savings" on her accounts instead of two unexplained charges; split ATM cash across her envelopes, or say she used it to pay something.

## Tests (each session)

- **6a:** a direct deposit fills It came with the bank's amount and day. A transfer of the same amount doesn't. Not my paycheck keeps that deposit away. A deposit used for one payday isn't offered for the next. Wednesday's and Friday's deposits are added up in the calculator for the same payday. Sent saves the paycheck from the deposits; a typed tithe box never changes the take-home. Second tithe within $1 is marked by itself; further off asks once, with the difference in the pad; Add it puts it in the second tithe envelope; No, it's fine closes it; a closed payday is never asked about again; what's recorded is what landed. Came on can't go past today. Removing a paycheck puts the card back.
- **6b:** a payment keeps its charge, and the same charge isn't offered for a second bill of the same amount. Paid on starts on the bank's day. Undo, Change and Remove; removing frees the charge. A charge re-numbered when it posts keeps its match. A move pairs out and in to the cent, the next day, or up to 4 days apart with transfer wording, pending or posted, and is never offered as a bill, a deposit or a check; a card payment, a paycheck and an ATM withdrawal are never moves. Not a move undoes it. ATM fees don't ask. An ATM withdrawal splits across envelopes on the bank's day, never more than was taken out, with the rest as Used to pay something; Used to pay something from the start puts nothing in an envelope; either way it's asked once, and Undo takes it all back out.

Each session: prototype first, then the app, in the same pull request, with tests and a browser run-through at phone width. `/ops` gets nothing new: all of this happens on her phones, and her records are locked before they reach the Worker.

## Questions for Jen

All answered Nov 30. 6a is next, then 6b.

1. **Does a paycheck the bank shows save by itself, or wait for her tap?** **Answered (Jen, Nov 30): her tap** (That's right on It came). The Friday calculator still lists the deposits as soon as the bank shows them.
2. ~~Which number is her pay?~~ **Answered (Jen, Nov 30):** her pay is her direct deposits. The tithe box is for a wrong amount or income the app can't see, and never changes her pay. Second tithe within $1 marks itself; further off, she's asked once whether to add the difference to her second tithe cash, and once she answers or dismisses it, that's the end of it. Her second tithe available is her second tithe account plus her second tithe envelope.
3. **Where moves between her accounts show:** decided, not a question. The label goes on the two charges themselves, wherever charges already show (Balances, and the account's page in My money places). No new screen.
4. **Cash:** **Answered (Jen, Nov 30):** usually cash back at the register (Lifehack can't see it, so nothing changes there). For the odd ATM withdrawal, ask; let her split it across envelopes, put in less than she took out, and say the rest (or all of it, from the start) was used to pay something.
5. **Order:** **Answered (Jen, Nov 30): 6a first**, then 6b, once question 4 is answered.
