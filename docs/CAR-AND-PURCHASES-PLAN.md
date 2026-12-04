# Car and big purchases (plan, Nov 30)

Jen's asks (Nov 30), planned here, not built yet. Phase 12 in the roadmap (`PROPOSED-FIXES.md`, Fix 14), after Bible study and before Holy Days (`HOLY-DAYS-PLAN.md`; Jen moved it ahead, Nov 30). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required (every offer has **No thanks** and never comes back), every "done" date can be set to an earlier day, everything can be changed or removed, and pages stay short (tiles or strips, never a long scroll).

Jen's words: "1) car maintenance records and reminders. 2) major purchase/appliance records: purch date, from, warranty, serial, price. Links to card purchases going forward, optional 'which payment method' for stuff she already owns." And: "We may end up restructuring more tiles under groupings."

**Jen's answers (Nov 30)**, each written into the part it belongs to below:

1. **Grouping:** Car and Big purchases are **their own tiles** on More. No My things group; My Collection stays where it is. **Changed Dec 4 (Jen, version 0.62.8): My Collection, Car and Big purchases now sit under one tile on More, Things I Own.**
2. **Miles:** reminders go **by date only**. She can still type the miles when she logs a service.
3. **Her car:** **one car**. **+ Add a car** stays for later, but every page is built around one.
4. **The big-charge offer:** yes, once, for charges of **$300 or more**.
5. **Big purchases and My Collection** stay **separate**: each has its own search.
6. **Shop appointments** (from the plan review): a car reminder can become a shop appointment on the calendar, and "Did it happen?" leads into the service log.
7. **Costs count as expenses** (from the review): a car service's cost and a big purchase's price are saved as expenses, show in Money → Spending, and take cash out of the envelope she paid from.
8. **Insurance and tags link to her bills** (from the review): the car page shows her existing bills; it doesn't keep its own renewal reminders.
9. **The car's page** (Jen, Nov 30, while C1 was built): **Coming up** stays full width; **Service history**, **About this car**, **Bills** and **Expenses** are tiles.

**C1 built Nov 30 (version 0.37.0). C2 built Dec 1 (version 0.38.0). C3 built Dec 1 (version 0.48.0, see "C3 in detail").**

## What she'll be able to do

- Keep her **car**: what it is, its plate and VIN, its tire size and oil, and the bills that go with it (insurance, tag, a car payment).
- Write down **car service** when it's done (oil change, tires, brakes, a repair): the day, the miles if she likes, the shop, the cost, a receipt photo. The cost shows in her spending.
- Get **reminders** for the next service by date ("every 6 months"), on Today, the calendar and her phone, and turn one into a **shop appointment** in one tap.
- Keep **big purchases** (a fridge, a washer, a TV, a mattress): when and where she bought it, the price, the model and serial number, the warranty, the receipt and manual.
- Be told once, if she likes, when a **warranty is about to end**.
- When she buys something big on a card from now on, keep it as a big purchase **straight from the card charge**, with the date, store, price and card filled in.
- For things she already owns, say **which card or account she paid with**, if she remembers. Nothing asks for it.

---

## 1. Where it lives on More

Two new tiles on More, **Car** (the car icon) and **Big purchases** (the box icon), after My Collection. Each shows a one-line summary ("Oil change in 12 days", "Fridge warranty ends Mar 3"). More has 9 tiles now, 11 with these, 12 once Holy Days comes; at large text that's a little past a screen and a half, which Jen chose over grouping (Nov 30).

A car reminder or a warranty ending also shows on Today and the calendar, so she rarely needs to open the tiles.

## 2. Car

### My car

One car, one page (Jen, Nov 30). **+ Add a car** sits at the bottom for a second car later; with two, the Car tile opens a short list first. Every field is optional except a name ("My Corolla"):

- **Year, make, model, color**
- **License plate**, **VIN** (with **Copy**; she can photograph the VIN sticker and keep the photo)
- **Tire size**, **Oil** ("0W-20 synthetic, 4.4 quarts"), **Wipers** sizes, **Battery** (what and when put in)
- **Bought on**, **From**, **Price**, **Paid with** (as in a big purchase, section 3; optional)
- **Insurance company and policy number**, with the agent's phone (**Call**).
- **Mileage**: the miles from her latest service log, with the day ("82,410 on Nov 30"), or nothing. Nothing is worked out from it (Jen: date only).
- **Sold or gone**: moves the car under **Past cars** with its history, still changeable. Never deleted unless she taps **Remove**, which asks first.

The car page is short (Jen, Nov 30): the car's name, year, make, model and latest miles at the top, **Log service**, **Coming up** full width with its reminders and **+ Add a reminder**, then four tiles two across: **Service history** ("3 logged · last 06/08/2026"), **About this car** ("Plate TNX4821"), **Bills** (the ticked bills' names) and **Expenses** ("$1,240 this year"). **Expenses** opens a page with this year's and last year's totals and each cost (tapping one opens its service), and **See all your spending in Money**.

### Bills for the car (Jen, Nov 30)

Insurance, the tag renewal and a car payment are already bills in Money, or should be, so they're kept there once. The car page's **Bills** strip:

- **Which bills are for this car?** lists her bills with a tick each; the ones whose name has "insurance", "tag", "registration", "DMV" or "auto" come first. Ticked bills show on the car page with their next due date and Paid or Due ("Geico · $412 · due Mar 3").
- **+ Add a bill** opens Money's usual bill form with the name filled in ("Car insurance", "Tag renewal") and comes back ticked.
- Tapping a bill opens it in Money, with **Mark paid** as always. Bills still have no reminders (Fix 8); the car page doesn't add any.

### Service history

**+ Log service** (also on Add, as a choice "Car service"):

- **What**: chips for the usual ones (**Oil change**, **Tire rotation**, **New tires**, **Brakes**, **Battery**, **Inspection**, **Car wash**, **Repair**, **Other**), more than one allowed. Typing her own adds it to her chips.
- **When**: today or an earlier day.
- **Miles** (optional; filled in with the last number she typed).
- **Where**: a shop, picked from her Contacts or typed. Shops she's used come first, then her other **Business** contacts (Contacts already has that kind, "a repair shop"). A typed one is offered as a Business contact; **No thanks** keeps it just here.
- **Cost** and **Paid with**: Card or bank, or a cash envelope by name, exactly as on calendar expenses (session 7). A card charge can be linked (section 4).
- **Receipt photo** and a **Note** ("They said the back brakes have about 6 months").
- If the car had a reminder for that service, logging it resets the reminder from this day.

**The cost is an expense** (Jen, Nov 30). Saving a service with a cost saves an expense (kind **Car**) beside it, so it shows in Money → Spending under **Car**, grouped by month. Paid from an envelope, that envelope gets its take-out line ("My Corolla · Oil change"), the same as a calendar expense, and changing or removing the service changes or removes both. A card or bank payment changes nothing in her balances; her bank already shows it.

History shows newest first, 5 at a time, with **Show older**. Each opens to **Change** or **Remove**.

### Reminders (by date, Jen, Nov 30)

**+ Add a reminder** on the car page, or **Remind me next time?** after logging a service:

- **What** (the same chips).
- **Every**: a number of months. Starts from the last time it was logged, or a day she picks.
- **Remind me**: a week before (her choice: the day of, a few days, two weeks).
- Shows in **Coming up** on the car page, on Today's Coming up when it's within its remind-me window, and on the calendar on its due day (as a reminder, like her other reminders).
- **A phone reminder** on the remind-me day, if she turned reminders on (on by default, a switch on the reminder). Its text is generic like every other one: "Something for your car is coming up" (Fix 3).
- Every reminder has **Make an appointment**, **Done** (opens Log service with it picked), **Not now** (asks again in a week), **Change** and **Stop reminding me**.

### Shop appointments (Jen, Nov 30)

**Make an appointment** on a reminder (or **+ Shop appointment** on the car page) opens the calendar's usual Appointment form, filled in: the title ("Oil change"), the shop she used last time as **Who with?** (so Call and Directions work), the day the reminder is due, and the usual 2 hours' phone reminder. She picks the time and saves. The appointment remembers the car and what's due.

- While it's booked, the car reminder says "Booked: Tue 3/2 at 9:00 am" and doesn't nag on Today.
- **Did it happen?** the next morning (Fix 9) asks as for any appointment. **Yes** opens Log service filled in (the car, the shop, the day, what was due) for the miles, cost and receipt; saving it resets the reminder. **No thanks** on that form still marks the appointment done, and the reminder stays due.
- Cancelling or moving the appointment puts the reminder back to due, or moves "Booked" with it.
- An appointment made straight on the calendar with a Business contact she's had car service from offers, once, **Is this for your car?**, which links it the same way.

## 3. Big purchases

**+ Add a big purchase** (on its page, and on Add as "Big purchase"):

- **What** ("Fridge"), and an optional **Kind** chip: **Appliance**, **Electronics**, **Furniture**, **Tools**, **Other** (used for grouping, never required).
- **Brand and model**, **Serial number** (each with **Copy**; a photo of the label works too).
- **Bought on** (any earlier day; "I don't remember" is fine and keeps just a year, or nothing).
- **From** (the store, typed; stores she's used before come up as she types).
- **Price**.
- **Paid with** (optional): a chip list of her cards and accounts (from My money places), each **cash envelope** by name, **Check**, and **Don't remember**. For something bought from now on on a card, the card charge fills this in (section 4). This matters for warranties: some cards add a year to the maker's warranty, so knowing the card can help a claim.
- **Warranty**: **Maker's warranty** (months or years from Bought on, or an end date), and **+ Extended warranty or protection plan** (company, plan number, phone with **Call**, end date, cost). Each shows "Covered until Mar 3, 2028" or "Warranty ended".
- **Photos**: the item, the receipt, the serial label (any or none). **Manual**: a link, or a PDF kept with it (the same file storage as Health's lab PDFs).
- **Note** ("Delivered by Lowe's, installed by Tim").

**The price is an expense** (Jen, Nov 30), for things bought from now on: a purchase with a price and a Bought on day within the last 60 days saves an expense (kind **Big purchase**) beside it, shown in Money → Spending under **Big purchases**, and paid from an envelope it takes the cash out, as in section 2. Older things she already owns are records only, so adding her old fridge doesn't change this year's spending or an envelope. A protection plan's cost counts the same way.

The **Big purchases** page: a search box (its own; My Collection's search doesn't show big purchases, Jen, Nov 30), then the list grouped by Kind (only kinds she's used), newest first, each row "Fridge · Lowe's · Mar 2025 · covered until Mar 2027". A strip at the top shows only when something needs her: "Dishwasher warranty ends in 30 days". **Gone** (sold, broke, given away, with a day) moves an item under **Gone**, still changeable; **Remove** asks first.

**Warranty ending.** 30 days before a warranty or plan ends: "Your dishwasher's warranty ends Mar 3. Anything you'd like looked at before then?" with one **OK** button. Once only, on Today and as a phone reminder if she turned reminders on for it (on by default, a switch on the item; the text says only "A warranty is ending soon").

**Things she already owns.** She'll add many old things at once, so the form starts small: **What**, **Bought on** (or "I don't remember"), **Serial number**, then **More details** opens the rest. **Save and add another** keeps her on the form.

## 4. From a card charge (going forward)

Bank balances (Phase 9) already give her phones each account's last 10 charges, and bills already remember the charge that paid them (6b). This uses the same charges:

- **On a card's or account's page**, each charge gets **Keep as big purchase** (and **Car service**, when the charge looks like a car place: the store name matches a shop in her service history, or words like "auto", "tire", "jiffy lube", "oil"). Tapping it opens the form with **Bought on**, **From** (the cleaned-up store name), **Price** and **Paid with** filled in.
- **An offer, once, for big charges** (Jen, Nov 30: $300): a new charge on a card or account of $300 or more shows once on Today: "$849 at Lowe's on your Discover. Would you like to keep it as a big purchase?" **Yes** opens the filled-in form; **No thanks** never asks about that charge again. Charges already matched to a bill, a transfer between her accounts, a tithe, a paycheck or a car service are skipped.
- **From the form**: **Find it in my card charges** lists recent charges within a week of Bought on and close to the price; picking one links it.
- **Used once.** A linked charge is claimed the way a bill's is (6b): it's never offered as "Looks paid" for a bill, as a second tithe move or for another purchase or service. **Unlink** frees it.
- **What's kept.** The bank keeps only the last 10 charges, so the purchase saves its own copy of the charge (day, amount, store name, which card) when it's linked, and the link never breaks when the charge scrolls off. **Unlink** takes it back; nothing else changes.
- A linked charge never changes her balances: it only records where the purchase came from. The purchase's own expense (section 3) is what shows in Spending; envelopes and tithes stay as they are.

## 5. Records

Encrypted and synced like her other records, one record per item so two phones never clash, and no Worker change, migration or setup:

- `cars` `{ name, year, make, model, color, plate, vin, tires, oil, wipers, battery, bought, from, price, paidWith, insurer: { company, policy, phone }, billIds: [..], gone }`
- `car_service` `{ car, what: [..], on, miles, where: { contactId } | { text }, cost, env, file, note }` (C2 added `apptId`, C3 adds `tx`). The car's mileage is the latest service's miles; no separate mileage records (Jen: date only).
- `car_reminders` `{ car, what, months, from, notice, push, snoozedTo, stopped }` ("Booked" is worked out from the calendar, so it has no `apptId`)
- `purchases` (built in C2, see "C2 in detail"; C3 adds `tx`)
- **Expenses**: a car service or purchase with a cost saves an `expenses` record `{ kind: 'Car' | 'Big purchase', date, title, amount, env?, from: { carService | purchase: id } }` with no `eventId`; Spending groups these by kind and month instead of by calendar item. Its envelope line uses `expMoveId` as calendar expenses do. A service logged from a shop appointment also sets `eventId` and `date`, so it shows under that appointment's day too, counted once.
- **Appointments** made from a reminder are ordinary calendar `events` (kind `appointment`) with `car` and `carReminder: id`; the reminder itself stores nothing about it.
- `tx` is the saved copy of the linked charge: `{ key, day, amount, name, account }`, and its `key` is claimed like a bill payment's (6b). The "never ask again" list for the $300 offer is its own record per charge (`purchaseOfferSeen { key }`), so two phones agree.

**Data-loss rules.** Removing a car asks first and says how many services go with it; **Gone** is offered first. Removing a service or purchase removes its expense and envelope line with it, with Undo. Each service and reminder is its own record, so adding them on two phones at once never loses one. A purchase's photos and plans are merged when two phones save the same purchase, the way a bill's payments are (Phase 7½, step 7), so a photo added on one phone isn't dropped by a change on the other. The bank copy on a purchase is never refreshed from the bank after it's saved.

## 6. Sessions

| Session | She'll be able to | Notes |
| --- | --- | --- |
| **C1** (built, 0.37.0) | Open **Car** on More, add her car and its details, tick the bills that go with it, log service with a receipt photo (the cost in her spending and out of an envelope), and get dated reminders for the next service on Today, the calendar and her phone. | Uses calendar expenses (session 7) and Money's bills |
| **C2** (built, 0.38.0) | Make a shop appointment from a reminder, with "Did it happen?" opening Log service filled in. Keep big purchases: date, store, price, model and serial, warranty and plans, photos and manual, which card or envelope she paid with; search them; be told once when a warranty is ending. | Reuses My Collection's photos and Health's PDFs |
| **C3** (built, 0.48.0) | Keep a big purchase or a car service straight from a card charge, and get a one-time offer for charges of $300 or more. | Uses Phase 9's charges, like bills (6b) |

Nothing for Jen to do but merge each pull request.

## C2 in detail (planned and built Dec 1)

What C2 adds, screen by screen, and the choices made where the plan above left room. Built into the prototype and the app in the same pull request (#45, with C1).

**Shop appointments**

- A reminder's page gets **Make an appointment** (above **Done: log it**). The car page's Coming up gets **+ Shop appointment** beside **+ Add a reminder**.
- It opens the calendar's usual Appointment form (the app's form; the prototype's Add steps), filled in: what's due as the title, the shop she used last as **Who with?** (a typed shop she never added to Contacts is left for her to pick), the due day (today if it's past due), the usual 2 hours' reminder. She picks the time and saves.
- While it's booked, the reminder shows **Booked: Tue 12/08 at 9:00 am** on the car page and on its own page (with **See the appointment**), and it isn't on Today, isn't a due row on the calendar (the appointment is) and sends no phone reminder of its own. More's Car tile says "Oil change booked Tue 12/08".
- **Booked** is worked out from the calendar, never stored twice: an appointment that points at the reminder and isn't done or cancelled. So moving it moves "Booked"; cancelling or deleting it puts the reminder back to due. (The reminder record needs no `apptId`; the appointment carries `car` and `carReminder`.)
- **Did it happen? Yes** (on Today the next morning) or **Done** on the appointment's page marks it done and opens **Log service** filled in: the car, the shop, the appointment's day, what was due. Saving resets the reminder and the cost shows on the appointment's page too (counted once in Spending, under the car). **Cancel** on that form leaves the appointment done and the reminder due. "Put the next one on your calendar?" isn't offered for car appointments: the reminder does that.
- **Is this for your car?** Right after she saves an appointment with a shop from her service history (not one made from a reminder), a card asks once: her car's reminders that aren't booked as choices ("Oil change", "Tire rotation"), **Something else** (or **Yes** when there are none) and **No thanks**. Picking one links it as if it had been made from that reminder.

**Big purchases**

- **More → Big purchases** (its own tile after Car, a new appliance icon, since My Collection has the box). The tile says what needs her ("Dishwasher warranty ends in 30 days"), or how many she keeps.
- **Add → Big purchase** opens the same form.
- **The page:** a strip only when a warranty is ending, **+ Add a big purchase**, a search box (its own), then her things grouped by Kind (only kinds she's used, "Other" for none), newest first: "Fridge · Lowe's · 03/2025 · covered until 03/2027". **Gone** ones fold under **Gone** at the bottom.
- **The form starts small:** What, Bought on (or **I don't remember**, which keeps just a year, or nothing), Serial number, then **More details**: Kind, Brand, Model, From (stores she's used come up as she types), Price, Paid with (her cards and accounts, each envelope, Check, Don't remember), Maker's warranty (1, 2 or 3 years, or an end date), **+ Extended warranty or protection plan** (company, plan number, phone, end date, cost; more than one), photos (the item, the receipt, the label; any number), the manual (a link, or a PDF kept with it), a note, and **Tell me before a warranty ends** (on). **Save** and **Save and add another**.
- **Its page:** everything she typed, with **Copy** on model and serial, **Call** on a plan's phone, each photo and the manual with **See it**, "Covered until 03/03/2028" or "Warranty ended". **Change**, **Gone** (sold, broke, given away; the day) or **I still have it**, and **Remove** (asks first).
- **The price is an expense** when she bought it in the last 60 days (with a full date): kind **Big purchase**, in Money → Spending under **Big purchases**, and out of the envelope she paid from. A plan's cost is added to it. Older things are records only.
- **Warranty ending:** from 30 days before the maker's warranty or a plan ends, Today shows "Your dishwasher's warranty ends 03/03/2027. Anything you'd like looked at before then?" with one **OK** button, once for each end date. A phone reminder at 9 am that day says only "A warranty is ending soon".
- **Two phones:** each purchase is one record; its photos and plans are merged item by item when two phones change it at once, as a bill's payments are.

**Records added or changed in C2** (encrypted and synced, no Worker change or migration):

- `purchases` `{ what, kind, brand, model, serial, bought, boughtYear, from, price, paidWith, env, warranty: { months } | { ends } | null, plans: [{ id, company, number, phone, ends, cost }], photos: [{ id, kind, what }], manual: { url } | { file } | null, note, remind, told: [date], gone, goneHow }`
- `car_service` gains `apptId` (the appointment it came from); its expense then also has `eventId`.
- Calendar `events` made for the car have `car` and `carReminder` (a reminder id, or '' for "Just the car").
- Expenses from a purchase: `{ purchase: id, date, title, kind: 'Big purchase', amount, env? }`.

## C3 in detail (planned and built Dec 1)

**As built (0.48.0):** everything below, with the three questions at the end built as planned. Charges that look like car work are offered both ways; an unanswered offer goes after 10 days; bank accounts count. The store name uses the bank's tidied name (bank.cleanDescription), and her own spelling when she's bought there before. Kept charges join Balances' one list of used charges (`heldNow`), and Today, Find it and Which of these was it? all read it.

What C3 adds, screen by screen, and the choices made where sections 4 and 5 left room. Prototype first, then the app, in one pull request, version **0.48.0** (shipped together with Scan's movie and game lookup). Only on her phones that check her banks (helper phones never see charges, as today); with no bank connection every screen looks as it does now.

**What's already there.** Log service's **Paid with** already asks "Which of these was it?" and fills in the cost from the charge she taps, but it doesn't keep the charge. Bills, checks, moves, ATM cash and second tithe already claim charges through one list (`held()` on Balances), and ATM cash already has a "once, on Today" ask that copes with a pending charge getting a new id when it posts (`moves.atmAsks`, `savedCharge`, `heldBy`). C3 reuses all three; it adds no new way of matching.

**1. Balances: a charge she can keep**

- An open account's charges list (Money → Balances, or My money places → **See its charges and checks**): each money-out charge that nothing has claimed gets a small link under it, **Keep as big purchase**. A charge that looks like car work (the shop names in her service history, or the words Log service already uses: lube, oil, tire, auto, Jiffy, Valvoline and the rest) gets **Car service** beside it.
- A charge she kept says what it became, in bold like "Moved to Truist savings" does: **Kept: Fridge** or **Car service: Oil change**, and tapping it opens that page.
- Tapping **Keep as big purchase** opens the big purchase form with **More details** open and filled in: Bought on (the charge's day), From (the store name, cleaned up), Price, Paid with (that card or account) and the charge linked. **Car service** opens Log service the same way, with what was done left for her to pick.

**2. Today: the $300 offer**

- A money-out charge of **$300 or more** from the last 10 days, on any of her cards or bank accounts, that nothing has claimed (a bill, a check, a move, ATM cash, second tithe, a paycheck, a purchase or a service) shows one card on Today: "**$849.00 at Lowe's** on your Discover ••4417, 11/28. Would you like to keep it as a big purchase?" with **Yes** and **No thanks**. A charge that looks like car work asks "Would you like to keep it?" with **Big purchase**, **Car service** and **No thanks**.
- One card at a time, oldest first; the next shows once she answers.
- **Yes** opens the filled-in form; **Save** keeps it and the card is gone. **Cancel** on the form leaves the card on Today.
- **No thanks**, or 10 days passing without an answer, puts the charge on the "never ask again" list (`purchaseOfferSeen`) and it never comes back, on either phone. Nothing reminds her and no phone notification is sent.
- It starts on the day C3 is first opened on her phone: charges from before then are never offered (otherwise her first morning would bring a pile of cards).

**3. The big purchase form: Find it in my card charges**

- **Paid with** lists her bank cards and accounts by name ("Discover ••4417") as well as envelopes, Check and Don't remember, the same as Log service's dropdown (C2's chips stay for typed names she saved before).
- With a bank card or account picked, **Find it in my card charges** lists that account's charges from 7 days before Bought on to 7 days after (not past today), within 10% of the price when there is one, that nothing has claimed. Best first, at most 4, then **None of these**. Tapping one links it and fills in an empty price.
- Once linked: "**From your Discover ••4417:** 11/28 · LOWES #1907 · $849.00" with **Unlink**.
- The purchase's page shows the same line, with **Unlink** (asks first: "The charge stays in your bank list. Nothing else changes.").
- Unlinking takes away only the link and the copy: the price, the expense and the envelope stay as they are.

**4. Log service keeps the charge it found**

- The charge she taps in "Which of these was it?" is now kept with the service, and the service's page shows it ("From your Visa ••0912: 11/21 · JIFFY LUBE 1234 · $64.99") with **Unlink**.
- "Which of these was it?" leaves out charges already kept for a purchase or another service, and charges a bill or check already holds. Changing a service keeps its charge unless she unlinks it or picks another account.

**5. Used once**

- Every kept charge joins the one claimed list, so it's never offered as "Looks paid" for a bill, as a cleared check, as a move or second tithe, for the $300 offer, or for another purchase or service. Unlinking or removing the purchase or service frees it.
- A kept charge changes no balance, envelope or tithe: the purchase's or service's own expense is what counts in Spending (C1, C2).

**6. The store name, cleaned up**

"LOWES #01907 OOLTEWAH TN" becomes "Lowe's"; "SQ *BOBS TIRE" becomes "Bobs Tire"; "POS DEBIT 11/28 WAL-MART #1234" becomes "Walmart". Bank noise is dropped (POS, DEBIT, PURCHASE, SQ *, TST*, card and store numbers, the date, a city and state at the end), the rest is put in ordinary capitals, and a store she has typed before on a purchase wins when it matches ("Lowe's" with her apostrophe). It's only a starting point; she can change it. A small list of tests covers her real banks' lines from the Phase 9 test.

**7. Records** (encrypted and synced, no Worker change, no migration, no new database version: records are one table keyed by name)

- `purchases` and `car_service` gain `tx`, the copy kept when linked: `{ key, acct, amount, day, pending?, desc, label }` (the shape bills already use, `moves.savedCharge`, plus the bank's line and the account's name so the page reads right after the charge scrolls off the bank's last 10). It's never refreshed from the bank, and a pending charge that posts under a new id is still found (`heldBy`).
- `purchaseOfferSeen` `{ tx }`: one record per charge answered or let go, so two phones agree and a No thanks on one is gone from both.
- A setting, `purchaseOfferSince` (the day C3 first opened), so older charges are never offered.

**Data-loss checks.** Linking or unlinking never removes or changes anything she typed. Removing a purchase or service frees its charge with its Undo (C1, C2). Two phones keeping the same charge at once each keep their own record; nothing is lost, and the second shows "Also kept as Fridge" on its page so she can unlink one. A purchase changed on two phones keeps `tx` from whichever phone linked last, with its photos and plans merged as before.

**Prototype and side by side.** Sample data gains an $849.00 Lowe's charge on the Discover (the Today offer and Keep as big purchase), a $64.99 Jiffy Lube charge on the Visa (Car service on Balances and Which of these was it?), and a kept charge on the sample fridge. `tools/side-by-side.cjs` gets steps for: Today with the offer, Balances with an account open, the purchase form with Find it, a purchase's page with its charge, and a service's page with its charge.

**What she'll be able to do (the recap, once merged):** keep a big purchase or a car service straight from a card charge, with the day, store, price and card filled in; say yes or no once to big charges of $300 or more on Today; find the charge for a purchase she's adding; and see which charge each one came from.

**Questions for Jen** (C3 is built with the choice shown unless she says otherwise):

1. A car-looking charge of $300 or more: offer **Big purchase** and **Car service** on the one card (planned), or big purchase only, as section 4 first said?
2. An offer she doesn't answer: gone quietly after **10 days** (planned, the same as ATM cash), or stays until she taps?
3. Charges on her **bank accounts** (her debit card), not only her credit cards: included (planned). Her debit cards get their own place later; this doesn't wait for that.

## Open questions for Jen

C3's three are just above. The rest were all answered Nov 30 (top of this page). Still welcome any time: the car's year, make and model, so Claude can offer its usual service schedule as suggested reminders she can take or leave.
