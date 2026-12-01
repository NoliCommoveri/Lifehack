# Which card should I use? (plan, Jen, Dec 1)

Today Payoff's "Best card for this" ranks her cards by interest only. Jen asked for a smarter
pick (Dec 1). Card deals are done (version 0.41.0): each special rate says what kind it is
("the rate until then" or "no interest if paid in full by then") and what it covers (new
purchases, a balance moved over, or both), and Payoff counts the interest that comes back when a
paid-in-full deal isn't.

## What she does

**Money → Which card should I use?** (its own tile; Payoff keeps its calculator).

1. She types the amount, and where she's buying (optional, for store discounts).
2. She picks how to pay it off, either way (Jen):
   - **By months:** `−  8 months  +`, one month at a time, shows "about $90 a month".
   - **By amount:** `−  $125 a month  +`, in $25 steps, shows "paid off in about 6 months".
   She never pays only the minimum, and often can't pay in full: her last $700 purchase she paid
   $125–150 a month (minimum $25).
3. Lifehack shows one pick at the top with one plain reason, then every other card with its one
   problem.

## What it checks, for each card

1. **Room:** her limit minus what she owes now (from her bank). A card the purchase would max out
   is ruled out ("only $120 of room left").
2. **The deal:** only one that covers new purchases and hasn't ended. A paid-in-full deal her plan
   doesn't finish in time shows what would come back.
3. **The first payment:** when it's due, and whether the account she pays it from would still
   have **$200** that day (Jen). That counts bills due before then, her paychecks coming in, and
   everyday spending (gas, groceries), which "to spend until" doesn't count today.
4. **Cost:** interest over her plan, less cash back and a store discount.
5. **When to buy:** the statement closes about 25 days before the due date (by law at least 21),
   so "Buy after about the 24th to have until next month's due date." She can type the real
   closing day from her statement on the card; until then it says "about".

Cards that fail room or the $200 are listed last with why; the rest by cost, then the lower rate.
Always "Estimates, not financial advice."

## Rewards and discounts (Jen: yes, per card)

On each card's form: **Cash back (%)**, and **A store discount**: the store and the % (for example
Kohl's, 15%). A store discount counts only when she says she's buying there.

## Everyday spending

Lifehack averages her last 30 days of bank and card charges that aren't bills, card payments or
moves between her own accounts, as a weekly amount she can change. Jen is doubtful (Dec 1),
because bill matching isn't great yet; she can type her own weekly amount instead, and that wins.

## Idea to decide: an occasional Haiku look at her last 90 days (Jen, Dec 1)

Jen asked whether an AI check now and then (Claude Haiku) could read her last 90 days of bank
lines against her listed bills and amounts, and do the matching and the everyday-spending math.

How it could work: once a week, or when she taps **Check my bills against my bank**, her phone
sends the bank lines (date, amount, the bank's words) and her bill names and amounts. Haiku sends
back which line paid which bill, lines that look like a bill she hasn't added, and a weekly
everyday-spending estimate. Lifehack shows each match for her to OK, as Payment found does now;
nothing is marked paid by itself.

What Jen has to decide first:
- **Privacy.** Today only her phones can open her balances; the server can't, and the weekly deal
  search sends nothing of hers. This would send her bank lines and bill names through the Worker
  to Anthropic. It could leave out account numbers and send only the bank's words, amounts and
  dates, but it is still her spending.
- **Cost.** About a cent or two a run for 90 days of lines with Haiku, under the same monthly AI
  limit as the deal search.
- **Who sees it.** Her phones only (like balances), or Jen's helper phone too.

## Order

1. Rewards and discounts on the card form, and the closing day (both app and prototype). **Built Dec 1 (0.43.0).**
2. Which card should I use? in the prototype and the app, same pull request. **Built Dec 1 (0.43.0).**
3. The Haiku check, only if Jen says yes to the privacy question. **On hold (Jen, Dec 1).**

## Decided while building (Jen, Dec 1)

- Payoff's "Best card for this" line is now a link to Which card should I use?
- One store discount per card is enough.
- A card with no paying account (no pay schedule) says the $200 isn't checked, and why.
- Paychecks count her usual amount into each account; the account that gets what's left gives both
  tithes (10% + 10% of the whole paycheck). Bills her bank already shows paid aren't counted twice.
- Everyday spending leaves out bills (by statement name or exact amount), card and other payments,
  moves between her accounts and checks; ATM cash counts. Her own weekly amount wins.
- The page: `public/js/screens/cardview.js` (shared word for word by the app and the prototype),
  the math in `public/js/core/whichcard.js`.
