# Car and big purchases (plan, Nov 30)

Jen's asks (Nov 30), planned here, not built yet. Phase 13 in the roadmap (`PROPOSED-FIXES.md`, Fix 14), after Holy Days (`HOLY-DAYS-PLAN.md`). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required (every offer has **No thanks** and never comes back), every "done" date can be set to an earlier day, everything can be changed or removed, and pages stay short (tiles or strips, never a long scroll).

Jen's words: "1) car maintenance records and reminders. 2) major purchase/appliance records: purch date, from, warranty, serial, price. Links to card purchases going forward, optional 'which payment method' for stuff she already owns." And: "We may end up restructuring more tiles under groupings."

## What she'll be able to do

- Keep her **car**: what it is, its plate and VIN, its tire size and oil, and its insurance and tag renewal.
- Write down **car service** when it's done (oil change, tires, brakes, a repair): the day, the miles, the shop, the cost, a receipt photo.
- Get **reminders** for the next service, by date ("every 6 months") and, if she likes, by miles ("every 5,000 miles"), whichever comes first.
- Keep **big purchases** (a fridge, a washer, a TV, a mattress): when and where she bought it, the price, the model and serial number, the warranty, the receipt and manual.
- Be told once, if she likes, when a **warranty is about to end**.
- When she buys something big on a card from now on, keep it as a big purchase **straight from the card charge**, with the date, store, price and card filled in.
- For things she already owns, say **which card or account she paid with**, if she remembers. Nothing asks for it.

---

## 1. Where it lives on More (open question 1)

More has 9 tiles now, and Holy Days makes 10. Two more is 12, which runs past a phone screen and a half with large text. Jen expects more grouping, so this plan suggests the first group:

- **My things** (the box icon) replaces the **My Collection** tile. Its page has three tiles: **My Collection**, **Big purchases**, **Car**. Each shows a one-line summary ("Fridge warranty ends Mar 3", "Oil change in 12 days").
- More stays at 9 tiles (10 with Holy Days).
- A car reminder or a warranty ending also shows on Today and the calendar, so she rarely needs to dig.

If Jen would rather have Car and Big purchases as their own tiles on More, or a different grouping (for example **Home** with Big purchases and Contacts' service people), only the More page changes; nothing below depends on it.

## 2. Car

### My car

One page per car (most people have one; a second car is **+ Add a car**). Every field is optional except a name ("My Corolla"):

- **Year, make, model, color**
- **License plate**, **VIN** (with **Copy**; she can photograph the VIN sticker and keep the photo)
- **Tire size**, **Oil** ("0W-20 synthetic, 4.4 quarts"), **Wipers** sizes, **Battery** (what and when put in)
- **Bought on**, **From**, **Price**, **Paid with** (as in a big purchase, section 3; optional)
- **Insurance**: company, policy number, phone (**Call**), renews on. **Tag renewal** due date. Each can become a reminder (below).
- **Mileage now**: the last number she typed, with the day ("82,410 on Nov 30"). Updated whenever she logs a service, or with **Update mileage**.
- **Sold or gone**: moves the car under **Past cars** with its history, still changeable. Never deleted unless she taps **Remove**, which asks first.

The car page is short: the car's name and mileage at the top, then strips: **Coming up**, **Service history**, **About this car** (the details above), **Papers** (insurance, tag).

### Service history

**+ Log service** (also on Add, as a choice "Car service"):

- **What**: chips for the usual ones (**Oil change**, **Tire rotation**, **New tires**, **Brakes**, **Battery**, **Inspection**, **Car wash**, **Repair**, **Other**), more than one allowed. Typing her own adds it to her chips.
- **When**: today or an earlier day.
- **Miles** (optional; filled in with the last number she typed).
- **Where**: a shop, picked from her Contacts or typed (a typed one is offered as a contact, **No thanks** keeps it just here).
- **Cost** and **Paid with** (Card or bank, or an envelope, as calendar expenses have since session 7). A card charge can be linked (section 4).
- **Receipt photo** and a **Note** ("They said the back brakes have about 6 months").
- If the car had a reminder for that service, logging it resets the reminder from this day and these miles.

History shows newest first, 5 at a time, with **Show older**. Each opens to **Change** or **Remove**.

### Reminders

**+ Add a reminder** on the car page, or **Remind me next time?** after logging a service:

- **What** (the same chips).
- **Every**: a number of months, and/or a number of miles. Starts from the last time it was logged, or a day she picks.
- **Remind me**: a week before (her choice: the day of, a few days, two weeks).
- Shows in **Coming up** on the car page, on Today's Coming up when it's within its remind-me window, and on the calendar on its due day (as a reminder, like her other reminders).
- Every reminder has **Done** (opens Log service with it picked), **Not now** (asks again in a week), **Change** and **Stop reminding me**.

**Miles.** Lifehack can't read her odometer, so a miles reminder works from the number she gives and how far she drives. After two mileage numbers at least a month apart it works out her usual miles a month and estimates the due day ("about Feb 10"). Before then it uses the date part only. It **never asks** for her mileage on its own; when a miles reminder is getting close it shows **Update mileage** on the reminder, which she can ignore. Open question 2 asks whether to have miles at all.

Insurance renewal and tag renewal are plain dated reminders that repeat yearly (or every 6 months for insurance, her choice), with the same buttons.

## 3. Big purchases

**+ Add a big purchase** (on its page, and on Add as "Big purchase"):

- **What** ("Fridge"), and an optional **Kind** chip: **Appliance**, **Electronics**, **Furniture**, **Tools**, **Other** (used for grouping, never required).
- **Brand and model**, **Serial number** (each with **Copy**; a photo of the label works too).
- **Bought on** (any earlier day; "I don't remember" is fine and keeps just a year, or nothing).
- **From** (the store, typed; stores she's used before come up as she types).
- **Price**.
- **Paid with** (optional): a chip list of her cards and accounts (from My money places) and **Cash**, **Check**, **Don't remember**. For something bought from now on on a card, the card charge fills this in (section 4). This matters for warranties: some cards add a year to the maker's warranty, so knowing the card can help a claim.
- **Warranty**: **Maker's warranty** (months or years from Bought on, or an end date), and **+ Extended warranty or protection plan** (company, plan number, phone with **Call**, end date, cost). Each shows "Covered until Mar 3, 2028" or "Warranty ended".
- **Photos**: the item, the receipt, the serial label (any or none). **Manual**: a link, or a PDF kept with it (the same file storage as Health's lab PDFs).
- **Note** ("Delivered by Lowe's, installed by Tim").

The **Big purchases** page: a search box, then the list grouped by Kind (only kinds she's used), newest first, each row "Fridge · Lowe's · Mar 2025 · covered until Mar 2027". A strip at the top shows only when something needs her: "Dishwasher warranty ends in 30 days". **Gone** (sold, broke, given away, with a day) moves an item under **Gone**, still changeable; **Remove** asks first.

**Warranty ending.** 30 days before a warranty or plan ends: "Your dishwasher's warranty ends Mar 3. Anything you'd like looked at before then?" with **OK** and **No thanks**. Once only, on Today and as a phone reminder if she turned reminders on for it (on by default, a switch on the item).

**Things she already owns.** She'll add many old things at once, so the form starts small: **What**, **Bought on** (or "I don't remember"), **Serial number**, then **More details** opens the rest. **Save and add another** keeps her on the form.

## 4. From a card charge (going forward)

Bank balances (Phase 9) already give her phones each account's last 10 charges, and bills already remember the charge that paid them (6b). This uses the same charges:

- **On a card's or account's page**, each charge gets **Keep as big purchase** (and **Car service**, when the charge looks like a car place: the store name matches a shop in her service history, or words like "auto", "tire", "jiffy lube", "oil"). Tapping it opens the form with **Bought on**, **From** (the cleaned-up store name), **Price** and **Paid with** filled in.
- **An offer, once, for big charges**: a new charge on a card or account of $300 or more (Jen can change the number in Settings, open question 4) shows once on Today: "$849 at Lowe's on your Discover. Would you like to keep it as a big purchase?" **Yes** opens the filled-in form; **No thanks** never asks about that charge again. Charges already matched to a bill, a transfer between her accounts, a tithe, a paycheck or a car service are skipped.
- **From the form**: **Find it in my card charges** lists recent charges within a week of Bought on and close to the price; picking one links it.
- **What's kept.** The bank keeps only the last 10 charges, so the purchase saves its own copy of the charge (day, amount, store name, which card) when it's linked, and the link never breaks when the charge scrolls off. **Unlink** takes it back; nothing else changes.
- A linked charge never changes her money: it only records where the purchase came from. Spending, envelopes and tithes stay as they are.

## 5. Records

Encrypted and synced like her other records, one record per item so two phones never clash, and no Worker change, migration or setup:

- `car` `{ name, year, make, model, color, plate, vin, tires, oil, wipers, battery, bought, from, price, paidWith, insurance: { company, policy, phone, renews }, tagDue, gone }`
- `carMiles` `{ car, miles, on }` (one per number she types, so two phones adding mileage both keep theirs; the latest by day is "now")
- `carService` `{ car, what: [..], on, miles, where, cost, paidWith, tx, photo, note }`
- `carReminder` `{ car, what, months, miles, from, fromMiles, notice, snoozedTo, stopped }`
- `purchase` `{ what, kind, brand, model, serial, bought, boughtYearOnly, from, price, paidWith, tx, warranty: { months | ends }, plans: [{ company, number, phone, ends, cost }], photos, manual, note, remind, gone }`
- `tx` is the saved copy of the linked charge: `{ key, day, amount, name, account }`. The "never ask again" list for the $300 offer is its own record per charge (`purchaseOfferSeen { key }`), so two phones agree.

**Data-loss rules.** Removing a car asks first and says how many services go with it; **Gone** is offered first. Each service, mileage number and reminder is its own record, so adding them on two phones at once never loses one. A purchase's photos and plans are merged when two phones save the same purchase, the way a bill's payments are (Phase 7½, step 7), so a photo added on one phone isn't dropped by a change on the other. The bank copy on a purchase is never refreshed from the bank after it's saved.

## 6. Sessions

| Session | She'll be able to | Notes |
| --- | --- | --- |
| **C1** | Open **My things** on More (with My Collection in it), add her car and its details, log service with a receipt photo, and get dated reminders for the next one, insurance and tag renewal, on Today and the calendar. | More's grouping (open question 1) |
| **C2** | Keep big purchases: date, store, price, model and serial, warranty and plans, photos and manual, which card she paid with; search them; be told once when a warranty is ending. | Reuses My Collection's photos and Health's PDFs |
| **C3** | Keep a big purchase or a car service straight from a card charge, and get a one-time offer for charges over $300. Miles reminders with **Update mileage**. | Uses Phase 9's charges, like bills (6b) |

Nothing for Jen to do but merge each pull request.

## Open questions for Jen

1. **Grouping.** A **My things** tile holding My Collection, Big purchases and Car (my suggestion)? Or Car and Big purchases as their own tiles on More, or a different group?
2. **Miles.** Does she know her mileage, or would she rather have reminders by date only ("oil change every 6 months")? Date-only drops the mileage parts and is simpler.
3. **Her car(s).** One car? If you send the year, make and model, Claude can fill in the usual service schedule as suggested reminders she can take or leave.
4. **The big-charge offer.** Is $300 the right "big purchase" line, or should it never offer and only use **Keep as big purchase** on the card's page?
5. **Big purchase or My Collection?** My Collection already keeps things she owns with photos and a bought date, for "do I already have this?" in a store. Big purchases are for warranties and serial numbers. They're planned as separate lists. Should a big purchase also show in My Collection's search, so "fridge" finds it in either place?
