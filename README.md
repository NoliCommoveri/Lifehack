# Lifehack

One app on her Samsung that answers "what's my day?" the moment it opens. A static web app (no build step) on Cloudflare Pages, a small Worker for sync, and her data encrypted on her own devices.

- Rules for Claude: `CLAUDE.md` (first rule: nothing ever needs a command line)
- Plan: `docs/PROPOSED-FIXES.md` (v0.9 decisions on top of the v0.8 architecture and roadmap)
- Code review fix order: `docs/REVIEW-FIX-ORDER.md` (Nov 28, before Phase 8)
- Status: **Phases 0 (foundations), 1 (Today and Calendar), 2 (Work and time off), 3 (meds, blood sugar, Help and helper edits), 4 (Money), 5 (Tithes and holy days), 6 (records and extras), 7 (groceries and recipes), 9 (bank balances) and the install (home screen and offline) done, and all 5 sessions of the code review fixes.** Phase 9 and the install came before Phase 8 (Jen, Nov 29). Phase 8 (Friends) is next. Bank balances need the `BANK_KEY` secret first ("Bank balances" below).

## What works now

### The install (home screen and offline, version 0.16.0; Jen's icon 0.16.1)

Jen moved this ahead of Phase 8 (Nov 29). The icon is Jen's picture (the spiral calendar with "Lifehack", a coffee mug, a plant and her Bible); the original is `docs/icon-original.png`, and the sizes in `public/icons/` are made from it.

- **Add to home screen:** when Chrome offers it, Today shows **Put Lifehack on your home screen** once, with **Add to home screen** and **Not now**. **More → Settings → Home screen** always has it: the button, or, when Chrome hasn't offered it, "In Chrome, tap the three dots at the top right, then Add to home screen", or "Lifehack is on your home screen" once it's there. It opens on its own, without Chrome's address bar, with the Lifehack icon.
- **Works with no signal:** the whole app is kept on her phone, so it opens and unlocks with no signal, and everything she adds is saved on the phone and syncs when the signal comes back. The photo and PDF readers for lab results are kept after the first time she uses them. Sync, pairing and bank balances always go to the server.
- **Steady on a phone with big text** (version 0.19.0): no screen is ever wider than the phone, so pages don't slide sideways; long names and amounts wrap inside their cards, and the bottom menu fits. A bank name with a lost character ("Way2Save��") shows without it, and the last 4 numbers show once.
- **New version ready · Update** (Fix 18): a new version copies itself in the background, and the bar shows at the top of Today. **Update** reopens Lifehack on the new version (she unlocks again). It never reopens by itself while she's using it; if she just closes Lifehack, the next time she opens it is the new version.
- Behind the scenes: `public/sw.js` holds the version and the list of app files, kept current by `tools/build-sw.mjs` (Claude runs it before each commit; a test fails if it was forgotten, so a change can't reach her phone without its Update). Reminder pushes work as before.

### Phase 0 (foundations)

- Setup on her phone: a 6-digit PIN, then fingerprint unlock (passkey + PRF), then a printable recovery sheet (13 groups of 4 characters, plus a QR code of the same key).
- Lock screen: fingerprint, PIN (with the wait after 5 wrong tries), or the recovery sheet. Locks after 5 minutes in the background.
- Everything saved on the phone is encrypted (AES-GCM, WebCrypto). Only a date index stays plain, and it never leaves the phone.
- Today: Friday stop time from sunset at home (Ooltewah, TN 37363 by default) minus her buffer.
- More → Settings: pay schedule, home location, sunset buffer, phones and tablets, reminders, data use, test my recovery sheet, print a new recovery sheet, phone check, lock now.
- **Time zone:** setup asks for it last (starting on the phone's own, and again if she closed Lifehack before answering), and **More → Settings → Time zone** changes it. Every date and time uses it. Dates show as mm/dd/yyyy.
- **Data use** (Fix 4): More → Settings shows what this phone used syncing this month (and last month). /ops shows the monthly total for all devices.
- **Work schedules:** she starts with Schedule A and taps **Add a schedule** for more, up to 10. Each schedule has its own hours and its own days ("8:00 am – 4:45 pm · Mon–Fri"), set on the same screen.
- **Restore a phone** (Fix 1, 16): on a new or wiped phone, **I already use Lifehack → Use my recovery sheet**, type or scan the sheet, choose a PIN, and everything comes back from the server. A separate secret from the sheet finds her household; the server keeps only its hash.
- **Add a phone or tablet** (Fix 2): on her phone, **Settings → Phones and tablets → Add**. It shows an 8-character code and a QR link (works once, for 15 minutes). The new phone types or scans it, both screens show the same 6 digits (worked out from the new phone's key), and she taps **Yes** under the scam warning. A **helper's** phone (like Jen's) gets the key 24 hours later, and she can cancel before then.
- **Test my recovery sheet** checks the sheet against the server without changing anything. **Print a new recovery sheet** saves the new one on the server first, and the old sheet stops working everywhere. A new sheet (and the one from first setup) shows again each time she opens Lifehack until she taps **I printed it or wrote it down**.
- **Phone check** (`/check.html`): tests her phone against the plan's speed targets, checks fingerprint (PRF) support, storage and notifications, and copies the results to send to Jen.
- Offline use and the home-screen install: see "The install" above.
- Sync Worker (`worker/`): invite-only household creation, restore, pairing, device list and removal with a new key, encrypted record sync with clock-safe "newer edit wins", and rate limits per device and per address (Fix 21). The app syncs when unlocked, once a minute while open, and when she leaves it. Sync is on (the `lifehack` database is connected).
- **Removing a phone locks it out** (review fixes, Session 2, Phase 3's Fix 7): **Settings → Phones and tablets → Remove** asks "Remove Jen's phone? It stops syncing, and anything you add from now on is locked with a new key it doesn't have." Her phone then makes a new household key ("Locking your information with a new key…") and locks it for each phone that stays (a helper in the 24-hour wait too) and for her recovery sheet, and the server switches over in one step: "Removed. Your recovery sheet still works." Her other phones pick up the new key by themselves at their next sync. Everything saved afterwards, photos too, uses the new key; what was saved before stays readable on her phones with the older keys they keep. The sheet keeps working without her scanning it: her phones keep a lock-only copy of its key (it can lock a new key for the sheet but open nothing). If the household was set up before this, the first Remove asks her to scan the sheet once, or she taps **Test my recovery sheet** once beforehand. A helper still in its 24-hour wait never got the key, so **Cancel** just signs it out. /ops shows how many devices were removed with a new key, and any device left without the newest key (should be 0).
- **Screens split up** (review fixes, Session 4): she sees no difference, except two fixes: **Did it come in?** on Today works even after she leaves the pay schedule without saving, and a helper's phone that's only looking can't change her time zone, sunset buffer or home location.
- **Tidy-ups** (review fixes, Session 3): deleting a lab report has **Undo** like every other screen, instead of "Are you sure?". A deleted expense's, second tithe expense's, lab report's or recipe's photos are removed from storage once the Undo is gone (or at the next unlock, if the phone closed first); so is a receipt photo saved and then undone, a recipe photo replaced by a new one, and a photo deleted while it was still uploading. Photos and reports opened on a phone are kept there up to 60 MB, the least recently opened going first, and fetched again when opened. Locking clears all of her information from the phone's memory, the grocery list, recipes and work schedule included. On the server, the 5-minute run claims each reminder before sending it, so two runs never send one twice; it clears old rate-limit rows, used or expired pairing codes and Help taps over 90 days old, and signs out a phone added from the recovery sheet that never synced within a day (an unfinished restore), so it doesn't sit in Phones and tablets. /ops shows when that last ran. The change counter only goes up for changes that are saved.
- **Screens tidied** (review fixes, Session 5): the screen changes Jen approved, matching the prototype. Today, Money, Health, Food, the Calendar and the end of setup are described below as they are now. Setup has no bottom bar until it's finished, and if she closes Lifehack before answering the time zone question, it's the first thing she sees next time.
- **Changes never get lost** (review fixes, Session 1): after a sync brings changes, every screen's information is reloaded, so an open phone never saves old information over newer changes; one sync at a time; an edit the server turns down is replaced by the version it kept; a bill or card marked paid on one phone and changed on another keeps both changes, and so do the work schedules and two different settings; one record that's too big or won't open is set aside (named on the helper's **Her phones**) while everything else keeps syncing; a half-typed name isn't wiped by the once-a-minute sync; re-reading a kept lab report keeps the old one until Save.

### Phase 1 (Today and Calendar)

- **Calendar:** **Month** or **Week** at the top. The month's dots are coloured by kind (appointment, bill, birthday, holy day), with a key under the month. Tapping a day brings its list up into view. The week shows Sunday to Saturday, each day's items and work hours, with a **+** on each day. Tap **Add for today** (or another day) to add on that day.
- **Work on the calendar** (version 0.18.0): tapping the Work line on a day (or in the week) offers **Take time off** (or **Change time off**) and **Edit schedule**, which opens This week's times on that day.
- **Where?** on an Event (a visit, a dinner): **At my house** (shown like a Reminder, no costs), **At their place** (Directions to their address) or **Somewhere else** (she types it, and Directions go there) (Jen, Nov 29).
- **Add:** Appointment, Event or Reminder (things at home, like trash day or calling someone; it was called Something to do, and has its own dot on the month). Recent titles are one tap. **Who with?** picks a contact in one tap (most used first; an empty title takes the name), or **Someone new** adds one without leaving the form. Pick the day, the time (or all day), whether it repeats (every week up to every year), a reminder and notes. A repeat doctor visit is 5 taps: **Add → Appointment → Dr. Patel → Every 6 months → Save**.
- **Contacts** (Fix 11c): **More → Contacts**. Doctors (with the kind of doctor from a list, or her own words), pharmacy, people and businesses, with office, phone, "takes texts", email, address and up to 3 website links (https only, each button shows the site's address). Each contact, and every item with one, shows **Call**, **Text**, **Email**, **Directions** (Google Maps) and the portal buttons. Delete has **Undo**.
- **Done, Change, Note** side by side on each item, above Call and Text (Jen, Nov 29); **Change** opens **Reschedule** and **Cancel it**, and on a repeating item **Stop repeating** (version 0.18.0: none from that day on, the days before stay), and **Note** opens a note box. With **Undo**. **Edit details** changes the title, day or repeat. Moving one of a repeating series moves only that one. Delete just this one, or every one.
- **Today:** sunset's time shows once, at the top (the work bar keeps its orange sunset line). Coming up is one row, "5 items over the next seven days"; tap it to see them. **Next up** shows the next thing on her calendar; tap it for that day. On Saturdays the work card says **Happy Sabbath, [her name]!** and that the Sabbath ends at sunset (her first name is in **More → Settings → Your first name**; without it, just "Happy Sabbath!"). The morning after an appointment it asks "Did this appointment happen?" (Yes · Moved it · Cancelled), and offers to put the next one on the calendar.
- **Reminder pushes** (Fix 3): More → Settings → Reminders → **Turn on reminders**, then **Send me a test reminder**. Her phone sends the next 30 days of reminders to the Worker as generic text only ("Appointment today at 10:30 am"), and the Worker sends each one when it's due (it checks every 5 minutes).

- **Helper's phone** (Fix 19): **More → Settings → Her phones** (and a card on Today) shows each of her phones with last sync, Lifehack version, reminders on or off, the last reminder that didn't arrive, and the problems log; plus her reminders waiting, sent and failed in the last 7 days. **More → Settings → Alerts → Turn on alerts** makes the helper's phone get a push when one of her phones hasn't synced in 2 days, or a reminder didn't reach it (once per problem). Her reminders go to her phones only.
- **Problems log** (Fix 19): errors on her phone are kept as the screen and the error only, never her data, and synced encrypted, so the helper sees them under Her phones.


### Phase 2 (Work and time off)

- **Weeks run Sunday to Saturday**, at work and on the calendar. Work weeks saved earlier under their Monday are read as the week starting the Sunday before.
- **Work, laid out by how often she uses it** (version 0.18.0, Jen, Nov 29, as the prototype): a slim **This week (11/29–12/5)** bar with each set of hours and its days ("M–Th 11:00 am – 8:00 pm", "F 7:00 am – 3:30 pm"); tapping it opens **Which start this week?**, and the one she picks last is her usual schedule. Then today's work, then tiles: **Breaks and lunch**, **This week's times**, **Time off**, **Sunset almanac** and **Your schedules**. Today's work card on Today opens Work.
- **This week's times:** each day, Sunday to Saturday. Tapping a day changes it for that day only, to one of her schedules or to hours she types (5-minute steps); it shows **Changed**, **Use the week's schedule** puts it back, and **Time off this day** goes straight to Add time off.
- **Breaks and lunch, a day at a time** (version 0.18.0): pick a day, then type each start time or drag it along the bar (5-minute steps), and pick how long. Only that day changes; a day she hasn't changed uses the last one before it she did ("same as before"). Today's work card shows that day's.
- **Sunset almanac:** the next 8 Fridays, plus any holy-day evenings among them, with sunset at home and her stop time, and the **Winter Fridays** setting.
- **Your schedules:** each schedule's own screen, and **Add a schedule**.
- **Time off** (Fix 25), **Work → Time off**:
  - **How it builds up:** all at once on Jan 1, every month on a day she picks, or every paycheck (from her pay schedule); hours each time; **Hours I have now**; how long a full day is; at Dec 31 unused time off goes away or carries over (with an optional most); and **company holidays**, which never use time off.
  - **Add time off:** **For a holy day** (the Feast of Tabernacles first, with **+ Day before / − First day / + Day after / − Last day**) or **Other time off** (first and last day; one day can be **Some hours**, in half hours). Every day in the range shows **Work day? Yes / No**, filled in from her schedule, and the total ("7 work days · 56 hrs").
  - **What she sees:** her hours now, after her planned days, and **by the Feast**, with what the Feast uses and what's left (amber when short). Tap either number for each paycheck and day off behind it. **Planned** days can be changed or deleted, with Undo. **Taken** days fold away under one bar, most recent first. Nothing comes off until the day arrives.
  - **Each rate keeps its start day** (version 0.17.0, Jen, Nov 29): changing how time off builds up asks **This rate starts** (today, or the day it really started, like a work anniversary, or a day ahead). Hours before it keep their old rate, and the list of her rates shows in the setup. The count starts again from today only if she types a different **Hours I have now** (to match her pay stub). Also in **Settings → Time off**. At Dec 31 she picks **Resets (lose unused)**, **Carry over some hours** or **Roll over all unused**.
  - **Today** says **Time off today** on a full day off, **2 hours off today** under her hours on a partial one, and names a company holiday. The calendar's week view shows them too.
- **Holy days** come from COGWA's published festival calendar (2026 to 2028). Later years are worked out from the Hebrew calendar and marked "estimated" until COGWA publishes them; the tests check that this gives COGWA's dates for every published year.

### Earlier days (version 0.27.0, Jen, Nov 30)

She can fill in something she did on an earlier day, not only today: **Paid on** when she marks a bill paid (a check is written that day too), **Day** and **Time** on a blood sugar reading, **Filled on another day** under **Filled today** on a medicine, **Sent on** under First and Second tithe (and **Written on** for a check), **Paid on** for moving second tithe to its account, and **Day** on a second tithe expense. Each starts on today (or now), and a day after today can't be picked. Envelope lines, checks, lab results, dessert deliveries, birthdays and My Collection already had their own day.

### Phase 3 (meds, blood sugar, Help and helper edits)

- **Health** opens with one row of four tabs at the top: **Sugar**, **Meds**, **Labs** and **History** (Phase 6).
- **Blood sugar:** **Add a reading** with a big number pad and Fasting, Before a meal, After a meal, Bedtime or Other. It shows her last reading, a 14-day chart, her average and how many were in her range, plus her recent readings: one line each, grouped by day, green inside her range and orange outside it ("162 High"). Tap a reading for **Delete** (with Undo). **Your numbers from your doctor** holds her range and alert numbers, typed in by her or Jen; Lifehack never picks them. A reading past an alert number says so and points her to her doctor's plan.
- **Medications:** **Add a medicine** with its strength, how she takes it, how many a day (½ to 4, or only as needed), how many come in a fill, the day she last filled it, what it's for, the doctor and the pharmacy (from Contacts). Each card shows when it runs out and how many days are left (an early refill adds to what's left), **Refill soon** inside her reminder days, **Filled today** with Undo, and **Change**. **I stopped taking this** keeps it off the list without deleting it.
- **Refill reminders:** 3 to 14 days before one runs out (7 by default), at 9 am, saying only "A refill is coming up". No reminders to take a dose.
- **Print my list:** her medicines with how she takes each, what it's for, who prescribed it, her allergies and pharmacy, on one page (or saved as a PDF).
- **Today's Health card** shows her last reading, and a medicine that needs a refill.
- **Help button** (top right on every screen): on her phone it sends every helper phone with alerts on "She asked for help on Medications. Give her a call when you can." If no helper phone gets it, she's told to call Jen instead. The helper's **Her phones** screen lists when she asked, and /ops counts them.
- **Helper edits** (Fix 7): a helper's phone opens **Looking only**. **Make changes** at the top lets the helper add or change anything for her (calendar, contacts, medicines, readings, work and time off) until **Done** or the phone locks. Her reminders update when her phone syncs.
- **Activity** (More → Settings → Activity): every change made from a helper's phone in the last 90 days, like "Added the medicine “Vitamin D” · by Jen". Looking isn't listed, only changes. The helper sets the name it shows in their own Settings.

### Phase 4 (Money)

- **Money** (More → Money): **Add a bill** with its amount (or "the amount changes each time", like electric), how often (every month, 2, 3 or 6 months, or every year), its next due date, who it's paid to and notes. **Add a card** with its name, only the last 4 numbers, its interest rate, a special rate and the day it ends (like 0% until March), the payment's due day, the minimum and what she plans to pay. A card's payment shows with the bills by itself.
- **Where her paycheck goes** (Settings → Pay schedule → Where it goes): one account on payday, or up to 3 accounts, each with its own day ("2 days before payday") and either the same amount every paycheck or what's left. Payday itself stays her stated day, for time off and tithes. Each bill and card says which account pays it.
- **Which bank account?** (version 0.18.0, Jen, Nov 29): once her banks are connected, each account in Where it goes lists her bank accounts; picking one matches it (as **My paycheck goes here** does on Balances) and names it as the bank does, like "Wells Fargo Everyday Checking ••1234", everywhere it shows, instead of "Account 1". Matching it on Balances names it the same way. If Save finds something missing (an amount), it says so inside Where it goes and scrolls there.
- **Until her money comes:** one card per account, from today to the day before that account's next money: one "$35 of $95 paid" line and bar with what's still due, then each bill as **Due 12/03** (**Was due 12/03** once the date passes, listed first) or **Paid 11/28 · next due 01/07**. **Mark paid** opens **Paid**, with Undo: a bill that changes, or a card, asks how much first (starting from last time, or the minimum), and every bill asks **How did you pay?**: **Online or autopay**, or **Check** (version 0.22.0, with the check number). A check goes on **Outstanding** for the bank account that bill is paid from, so it's never typed twice; **Cancel this check** puts the bill back to Due. The next due date moves forward by itself. An account with every bill paid folds to one line ("All paid until Fri 12/11"); tap it to open it again. No bill is ever marked paid without her tap, and bills send no reminders.
- **It came:** on the day each account's money should be in, Today and Money ask: "Bills account: $400 should be in today" (one tap on **It came**) or "Checking: how much came in today?" (a number pad starting from last time). Once every account's money is in, **I got paid** shows the whole paycheck: each deposit, the take-home, both tithes (10% each, from the total), the bills due before her next payday (tap to list them) and what's left, amber if bills and tithes are more than the paycheck. **Record both tithes** saves it for the Tithes screen (Phase 5).
- **Her paycheck from her bank** (version 0.28.0, Jen, Nov 30): when her bank shows her paycheck, the It came card fills itself in: "Wells Fargo checking: $974.80 came in Fri 12/11." **That's right** saves the bank's amount and day in one tap. **Change it** opens the number pad with **Came on** set to the bank's day. **Not my paycheck** (a tax refund, money from a friend) sets that deposit aside for good. **Not now** puts the card away until tomorrow. Only money her bank calls a direct deposit or a check she deposited counts, near the day it's expected, so money moved in from her savings is never taken for her pay. Each deposit is used for one paycheck only. **Came on** is on the number pad too, for money that came on an earlier day. **I got paid** shows her last paycheck with **Change or remove**: each account's money and the day it came, **Change**, and **Remove this paycheck** (her tithes stay as they are).
- **Bills that remember their charge, moves and ATM cash** (version 0.29.0, Jen, Nov 30, `docs/PAYDAY-PLAN.md` session 6b): **Mark paid** with **Payment found** starts **Paid on** on the day her bank shows, and that bank charge is never offered for another bill. A paid bill on Money has **Change** (amount and day) and **Remove this payment**, which puts it back to Due. On Balances, money moved between her own bank accounts says **Moved to Ally savings** and **Moved from Wells Fargo checking**, with **Not a move** if it wasn't; a move is never taken for a bill, a check or a paycheck. When her bank shows an ATM withdrawal, Money asks once: **Would you like to record what it was used for?** with **Put some in envelopes** (split across envelopes, the rest used to pay something), **Used it to pay something**, or **No thanks**.
- **Payoff calculator** (Money → **Payoff** tile): how much ($500, $1,000, $2,500 or her own amount), which card and how many months (3 to 24) gives the monthly payment, the payoff date and the interest, worked month by month so a special rate that ends partway is counted right, with a note on how much would be left when it ends. **Best card for this** names the card with the least interest and why. A card linked to her bank starts from **What you owe** (version 0.22.0).
- **What she can spend** (version 0.24.0, Jen, Nov 30): on her phones, each paycheck account's card on Money leads with "About $1,267 to spend until Fri 12/11" (or "$50 short until Fri 12/11"): the bank account matched to it, less outstanding checks, bills still due before that account's next money, bills paid online that her bank doesn't show yet (for 5 days at most), and second tithe still to move, taken off the account her last move came out of. A bill her bank already shows paid, or paid by a check still outstanding, isn't taken off twice. Tapping it shows each line. An account not matched on Balances says so; a helper's phone shows the bills only, as before.
- **Money, tidied** (version 0.21.0, Jen, Nov 29): under Balances, tiles two across: **Cash** ("$760 in 3 envelopes"), **Next pay period** ("$87 due", its bills, then **After that**), **Bills and cards** ("6 bills · 2 cards"), **Payoff**, **Spending by event** and **Tithes** (second tithe now). Below them, the bills due before payday with **Mark paid**, then **I got paid**. Money fits on about one screen.
- **My bills and cards** (Money → **Bills and cards**): every bill and card, tap a bill to change it, or **Add a bill** and **+ Add a card**. Saving or deleting a bill comes back to this list.
- **No payment due on a card she owes nothing on** (version 0.24.2, Jen, Nov 30): when her bank says a card's balance is $0 (or a credit), its minimum doesn't show as a bill on Money, the calendar or "to spend", and its page says **No payment due**. Owing less than the minimum, the payment shown is what she owes. A due date that passes while she owes nothing moves to next month by itself, so it never comes back as past due. On a helper's phone, or a card with no live balance linked, the minimum shows as before.
- **Bills she marks paid after the bank already took them out** (version 0.24.2, Jen, Nov 30): "paid online, not at the bank yet" now finds a payment that left her bank up to 10 days before she marked it, so catching up never counts a bill twice in "to spend".
- **My money places** (version 0.25.0, Jen OK'd Nov 30): a wide tile on Money ("5 accounts · 3 cards · 2 envelopes") opens one list of every bank account, card and cash envelope, with what each is for: **Paycheck goes here** and how many bills come out of it, **Second tithe**, or her label (Savings, Not in use…), with **In the bank**, **Owed on cards** and **Cash** totals. A paycheck account with no bank account matched says **Not connected to your bank**; tap it for **Which bank account is this?**, its bills and **Change pay schedule**. Tap a bank account for what's in it, **What kind of bank account is this?** (the same answer Balances and the pay schedule show), the bills that come out of it, and **See its charges and checks**. Tap a card or envelope for its own page; Back comes back to the list. Cards her bank found that she hasn't added say **Needs credit limit and due date**. **Add a card** and **Add an envelope** at the bottom. On Jen's phone: her paycheck accounts, what she typed for her cards, and her envelopes, never a balance.
- **Moving a paycheck account to another bank account** (version 0.25.0): **An account I get paychecks in** lists every paycheck account. One already on another bank account says so, and picking it moves it there (one bank account per paycheck account).
- **Money's words** (version 0.24.1, Jen, Nov 30): plain banking words (Outstanding and Cleared checks, Account, Payment found, Deposit found, Change account type, Link to app record, Reconnect, Count cash, Edit envelope, Collapse), no instructions on what to tap and no explanations of the obvious; one line at the bottom of Money: "Estimates for planning, not financial advice."
- **My bills and cards in two lists** (version 0.24.1, Jen, Nov 30): **Bills** with **Add a bill**, then **Cards** with **Add a card**. With her banks connected, a card her bank found that she hasn't added is in the Cards list, saying **Needs credit limit and due date**. After she adds its details she goes back to the screen she came from (My bills and cards or Balances).
- **One card, one page** (version 0.22.0): tapping a card opens its page: what her bank says (owed, pending, last charge, how much of the limit is used), read from the latest check and never copied onto the card, next to what she typed (rate, due day, minimum, **credit limit**, which now lives on the card). **Change details** and **Change which bank card this is**. With her banks connected, a card with no live balance linked says **No live balance linked** in My bills and cards, and its page has **Link live balance** (version 0.24.1, Jen, Nov 30).
- **Cards matched by their last 4 numbers** (version 0.22.0): a bank card ending 4417 and her card ending 4417 link by themselves, with no question ("Matched to your Discover by its last 4 numbers"). It still asks when the numbers are missing or two cards share them, and never undoes her own answer. A card her bank found that she hasn't added yet says **Needs credit limit and due date** on Balances, with **Add credit limit and due date**: the name and last 4 are filled in, and she adds the credit limit, due day, rate and minimum (version 0.24.1, Jen, Nov 30: she shouldn't have to know the bank's cards and hers are kept apart).
- **Big text** (version 0.21.0): with her phone's text made bigger, tiles on Money, Work, Tithes, More and Today go one under the other as wide rows, side-by-side buttons each get their own line, **Mark paid** goes under its bill, and the title bar, the calendar's month and Work's week fit. No word breaks in the middle anymore.
- **Pay schedule:** her last paycheck is picked on a two-week calendar (Sunday to Saturday, with an arrow for earlier weeks).
- **Today's Bills card** shows what's still due before payday and names each past-due bill ("Phone, $65, was due 11/26"). Bills also show on the calendar on the day they're due, and in Coming up.

### Phase 5 (Tithes and holy days)

- **Tithes** (More → Tithes, and a card on Today): the first time, she types the second tithe she has now and the first tithe paid so far this tithe year. After that, every paycheck she records in **I got paid** adds 10% to her second tithe, which goes into her second tithe account. First tithe she pays herself, so it counts only when she records it (version 0.18.0, Jen, Nov 29).
- **Tithes is tiles** (version 0.18.0): **Second tithe** (what's there, saved and spent this year), **First tithe** (paid, and still to pay) and **Holy day plan** (planned, and how much isn't planned yet), under the Feast countdown and **+ Second tithe expense**, with **I got paid** below.
- **First tithe:** 10% of this tithe year's paychecks, **Paid this year** and **Still to pay**. **I paid first tithe** records an amount, the day and a note; each one can be deleted, with Undo.
- **First tithe by check** (version 0.22.0): at the top of Tithes, for the latest payday, First tithe has **Sent** and **By check**. By check takes the check number and asks which account it's from (the one used last time is already picked), and puts it on that account's **Outstanding** checks. Cancelling the check there puts first tithe back to not sent.
- **Second tithe** is one running number that never resets: what she started with (or carried from last year), saved this year, spent this year and anything from her own money. Tap it for every paycheck and expense behind it; an expense can be deleted, with Undo.
- **Second tithe is what she really has** (version 0.19.0, Jen, Nov 29): once she marks a second tithe account in Balances (she can mark more than one) or adds second tithe cash, Second tithe is the balance of those accounts plus that cash, and tapping it shows each one. The running number is used only where her balances can't be seen (a helper's phone). Where balances can't be seen (a helper's phone, or hers for a moment before her bank check loads), the running number starts from what she typed: a paycheck or holy day expense from before that day is already in it and is never added again (version 0.24.0, Jen, Nov 30), and changing what she started with starts again from that day. The start question says: type what you have today, your latest paycheck's second tithe included.
- **Cash envelopes** (version 0.19.0, Money → Cash): cash she keeps at home for different things (emergency fund, gifts), each with a name and how much is in it, and a total. An envelope marked **For second tithe** counts in her second tithe. A second tithe expense can be **Paid with** that envelope; its cash comes out (and goes back if the expense is deleted), with Undo.
- **Envelope history** (version 0.20.0, Money → Cash → an envelope): each envelope has its own page with how much is in it, **Put money in** and **Take money out** (number pad, **When**, and a **Note** like "Birthday card"), and its **History**, newest first. Tapping a line changes its note or deletes it, with Undo. **Count cash**: she types what's really there, and the difference is added as a line, so the history always adds up. **Edit envelope** is the old form. A second tithe expense paid from an envelope is a line in its history ("Feast · Food"); deleting the expense takes the line off. An envelope from before keeps its amount as its "Starting amount".
- **First tithe paid** starts again at $0 each tithe year (the day after the Last Great Day to the next one, from COGWA's dates). The morning after the Last Great Day, Today says "A new tithe year started. Your second tithe carried over: $…".
- **Holy day plan:** Passover, Unleavened Bread, Pentecost, Trumpets, Atonement and the Feast (with the Last Great Day), each with what she plans to spend, about how much she'll have by then (counting 10% of her last 3 paychecks for each payday still to come), and **Not planned yet**, amber if the plan is more than she'll have. A new tithe year's plan starts as a copy of last year's.
- **Feast plan:** by dollars or by percent of a Feast total (switching keeps her numbers). Lodging, Food, Travel, Entertainment, Gifts and Other, plus her own; rename or remove any but Other. Removing one moves what she spent on it to Other, with Undo.
- **Second tithe expense:** from Tithes, or **+ Second tithe expense** on any holy day on the calendar. The holy day is already picked (the one going on, or this year's Feast), then a Feast category, the amount on a big number pad, and Save, with an optional note. If it's more than she has left, it says so, and the extra is saved as from her own money. It's never blocked.
- **At the Feast** (from 2 days before through the Last Great Day), Tithes shows **Second tithe left** with each category's spent of planned, and Today says "Feast, day 3 · $612 left".
- **Holy days on the calendar:** each holy day, and each day of the Feast and of Unleavened Bread, on the month, the week, the day list and Coming up.
- **Move to your second tithe account** (version 0.17.0, Jen, Nov 29): once she picks her second tithe account in Balances, Tithes shows how much to move there: the second tithe from each paycheck she records (from 2 weeks before she picked it), each with **Paid it** (Undo). When her bank shows a matching deposit come into that account (within $1 of one paycheck's second tithe, or of all that's owed), it's marked paid by itself, with **Not this one** to take that back. Her phone also shows that account's balance there. I got paid says "Move $120.00 to …" too.
- **Where it came from** (version 0.23.0, Jen, Nov 30): when the same amount (within a cent) left either of her paycheck accounts the same day or up to 4 days before it arrived, the move says "Moved from Wells Fargo checking to Chime Savings". No account is set as the one second tithe comes from. While it has left one bank and not reached the other, it says "On its way: left Wells Fargo today" (for up to 4 days). Both halves are used once: neither is offered as "Looks paid" for a bill or clears a check. At the top of Tithes, the latest paycheck's Second tithe is marked paid by itself only when the right amount (within $1 of the tithe due) comes in; a different amount shows with its warning and **Sent**. **Not this one** is there too.
- **The tithe calculator counts only paychecks** (version 0.23.0, Jen, Nov 30): only money her bank calls a direct deposit (payroll) or a check she deposited. Money moved between her own accounts, interest and anything else never count; it says so under the deposits.
- **The tithe calculator doesn't police her** (version 0.28.0, Jen, Nov 30): it lists both deposits of a payday (the set amount midweek and the rest on payday) with the take-home and 10% of it. She changes the tithe box only when the amount looks wrong or she had money the app can't see, like cash, and it never changes her pay: **Sent** saves her paycheck from her deposits. **Not my paycheck** is on each deposit. Second tithe within $1 of the tithe due is marked by itself. When a different amount lands, she's asked once: "That's $22.48 less than the tithe due. Did you want to add to your second tithe cash?" with the difference filled in (**Add it** or **No, it's fine**), or **That's fine** when more came. Either answer closes that payday, keeping what landed. **Not this time** closes it when nothing was sent.
- **Holy-day evenings** (Fix 11): up to a week ahead, if work the evening before a holy day ends after her stop time, Today and Work ask "Use your earliest schedule that day?" Yes changes only that day.

### Phase 6 (records and extras)

- **More** is a page of tiles: Work, Money, Food (coming in Phase 7), Contacts, Tithes, Bible study, Desserts for next door and Birthdays, with Settings last.
- **Birthdays** (More → Birthdays, or Add → Birthday): the name and the day they were born, with the year, which is required. **Who is this?** (version 0.27.0) picks them from her Contacts, the ones with the same name first, or **New contact** adds them to Contacts with the same Save (with their phone if she types it). Tapping a birthday opens its page: when it is, the age they turn, their contact, and **Gifts**: what she has for them in My Collection (tagged with them or For them), then what she's **Given** them, with **Add a gift** and **Change this birthday**. The age they turn is worked out, never typed ("Wed 12/09/2026 · turns 38 · In 11 days"). Each birthday shows on the calendar every year (a Feb 29 birthday on Feb 28 in other years), on the month, the week, the day list and Coming up. Reminders a week before, the day before and that morning, each one her choice, saying only "A birthday tomorrow".
- **Bible study** (More → Bible study, and a bar at the bottom of Today): **I studied Psalm 24** marks the next chapter in one tap, with Undo. Pick a book to tap its chapters, or **Mark entire book** and **Clear book**. It shows the last chapter studied, books finished, chapters studied of 1,189, and each Testament's progress.
- **Health → History:** her doctors (tap one for Call, Directions and the portal; **+ Add a doctor**), **past surgeries and procedures** (what, who did it, where it happened (the clinic, hospital or care facility), the year and, if she knows it, the month, with notes), and **visits**: every doctor appointment whose day has passed, unless she marked it cancelled, newest first, with its notes and what it cost. Filter by doctor or by kind of doctor. **Print these visits** prints what the filter shows; **Print history** prints her allergies, surgeries, doctors and every visit.
- **Health → Lab results**, added three ways from **Add lab results** (the day of the blood work and who ordered it first):
  - **Read them from a PDF or photo:** the PDF she downloads from her doctor's portal, or a photo of the paper. Lifehack reads the tests, numbers, units, ranges and the report's own H or L right on her phone; nothing goes to an outside service. She checks each number before saving; one that looks misread, or whose H or L doesn't match, says **Check this one**.
  - **Type them in:** **Find a test** filters as she types (a name as printed, like A1c, or a word like kidney, thyroid or iron; tests she has had come first); tap one and its box opens under **Adding**, with the range from last time. Nothing found? **Add “…” as a new test**, with its unit and range as printed. Or open the groups the way her lab prints them (CBC with differential, Comp. metabolic panel (14), Lipid panel, Hemoglobin A1c, Iron and TIBC, Ferritin), each with its range from last time.
  - **Just keep the report:** the PDF or photo, to view any time, and have Lifehack read it later.
  Results show **by date**, each panel folded to "All in range" unless something is outside it; **compare 2 dates** with arrows; and **compare 2 tests** as small charts. High and Low come only from the range printed on her report; a test with no range ("Not Estab.") is never marked. **View the report** opens the kept PDF or photo in Lifehack. **Print** prints one date's results. **Delete** on a date that also has its PDF or photo asks **Delete the records stored in the app’s memory as well?**: **Yes, delete them too** removes the report and its results, **No, keep them** removes only the PDF or photo, and both have Undo. A date with no PDF or photo, or a kept report, is deleted straight away, with Undo.
- **Expenses on any calendar item:** open it, **+ Add an expense**: Copay, Prescription, Gas, Parking, Food, Lodging, Gift or Other, the amount on a number pad, a note, and a **receipt photo**. A visit shows what it cost.
- **Receipt photos** on second tithe expenses too. Photos are shrunk and locked on her phone before they're sent, and sent on Wi-Fi.
- **Money → Spending by event:** each item's expenses, and second tithe by holy day ("Feast of Tabernacles 2027 · $1,840.00 · $40.00 from my own money"), with the receipts.
- **Desserts for next door** (More → Desserts, or Add → Dessert delivered): **Made one today for Joan** (whoever she took the last one to) opens the log with today and her filled in; she taps the dessert and Save. **Haven't made in a while** lists her desserts, the longest ago (or never) first, in red after 60 days. **Delivered** lists each one, with Delete and Undo. **Desserts I make** is her own list to add to or remove from.

### Phase 7 (groceries and recipes)

- **More → Food** opens with **Groceries | Recipe box** at the top.
- **Shopping list:** **Add an item** (or press Enter). As she types, things she has bought before show as one-tap suggestions, most often first, with the quantity and note from last time. Tap an item to give it a **quantity** ("2 lb") and a **note** ("the store brand"), or **Take it off the list** (with Undo). Nothing goes on the list twice.
- **Buy again:** her regular items (bought 3 or more times), each with **Add**.
- **My stores and rules:** one line under **Find this week's deals**, "Walmart (usual), Publix, Food City, Aldi" to start; tap it to open the list. Tap a store for its rule (**Anything**, **Deals only**, **BOGO only**), **Make this my usual store** (never a Deals only store) and **Remove** (with Undo). **Add a store** adds Dollar General or any store she removed.
- **Find this week's deals:** her list split into one short list per store. Each item goes to the store with the best deal her rules allow (a BOGO counts as half price), with the tag, price and what it saves. An item with no deal goes to her usual store, with "No deal this week". A loose match shows the ad's own words. **Fewer stops** moves a lone deal saving under $1 to a store she's already going to. **Check deals again** re-matches the list (it never searches again, so it costs nothing).
- **In the store:** tap an item's box when she has it. It moves to **Got it** at the bottom of that store's list, with Undo. **Clear what I got** empties them; anything still checked clears by itself the next morning. The store lists stay on her phone, so they work with no signal.
- **Weekly deals:** each Wednesday the Worker asks Claude Haiku 5.5, with web search, for each store's weekly ad near Ooltewah (Walmart's Rollbacks), one store every 5 minutes, checks the answer (prices $0.01 to $200, ad dates within two weeks) and saves it. Her list never leaves her phones; only the store names and zip code reach the server. A store not searched yet says "Looking for this week's deals"; one with nothing says "No deals found this week". The monthly AI limit is $5 (then "paused until" the 1st).
- **Recipe box:** search by title, ingredient or tag. Add a recipe three ways: **From a link** (Lifehack's server reads the recipe the way recipe sites publish it, with its picture; no AI, nothing kept), **From a photo** (read on her phone; **Just keep the photo** for handwritten cards), or **Type it**. A recipe shows its picture, ingredients, steps, servings, time and **My notes**, with **View the photo**, **Edit** and **Delete** (with Undo).
- **Add to my list:** every ingredient checked; she unchecks what she has, then **Add 6 to my list**. "2 cups flour" goes on as Flour, 2 cups. Things already on the list are greyed out.
- **Desserts for next door:** each dessert in **Desserts I make** can **Link a recipe**, then shows **See the recipe**.
- A helper's phone in **Make changes** can add to her list, change stores and add recipes; each change shows in her Activity.

### My Collection (versions 0.26.0 and 0.27.0, `docs/COLLECTION-PLAN.md`, Jen, Nov 29 and 30)

- **More → My Collection:** everything she owns, by name, with photos, so in the store she can check whether she already has something. It's saved on her phones, so it works with no signal.
- **Search:** type a name at the top and the list narrows as she types, by name, tag, where she bought it or note. Each row has a small picture, its tags, "Bought 03/12/2026 · Hobby Lobby", Done or Not done yet for kits, and **See photos**. Nothing found says **Not in your collection yet** with **Add it**, the name already in.
- **Add something** (also **Add → Something I bought**): a name, a **Finished photo** and an **In the box photo** (camera or gallery, both optional), **Bought** (today unless changed), **Purchased from** (optional, with places she's typed before one tap away), tags, and under **More**: For, Price and Note. Kits also have **Done?** with the day she finished. Saving something with the same or nearly the same name asks first: "Raptor Roar is already in your collection (bought 11/20/2026). Add another anyway?" Save and Delete have Undo.
- **Buckets:** tiles with how many are in each. A bucket shows everything with any of its tags, so one thing can be in several buckets and changing it once changes it everywhere. A bucket is **Plain** or **Kit**; Kit buckets have Done and **Not done yet**. **Book Nooks** is there from the start. **New bucket** and **Change bucket**: name, kind, tags, color, and Move earlier or later.
- **Tags:** Book, Book Nook, Toy, Electronic, Plushy, Dinosaur, Minecraft and Gift to start. **New tag** suggests names from her Contacts; a name tag from a contact follows that contact's name. Rename, merge two, or delete one (it comes off everything).
- **Print this bucket:** what she's looking at in a bucket (Not done yet, or what she searched), one block per thing with its small picture and details, then **Print or save as PDF**.
- **Scan** (version 0.27.0), next to the search box: the camera reads the barcode on a book's back or a toy's box (Chrome on her Samsung; on an iPhone, and anywhere the camera can't, she types the numbers under the barcode). Something she has says **You already bought it**, with its picture and its buckets, with no signal needed. A book she doesn't have is looked up by its number (only the number leaves her phone) and shows its cover, title, author, year and pages, then **Add it** with all of that in, the Book tag on and the cover as its in the box photo. A book she typed in by hand is found by its title and author, with **Save it on …** so the next scan finds it even with no signal. A toy's barcode isn't looked up: she names it and takes a photo, and the barcode is kept. With no signal, **Save it by its number**: the title fills in by itself later, or with **Look it up now**. An older 10-digit ISBN and a 12-digit toy code match the same book or box.
- **Wish list** (version 0.27.0, Jen, Nov 30): things she's looking for and hasn't found yet, for a quick look when she's out. **Add something** has **I bought it** or **On my Wish list** at the top; a Wish list item has no Bought day, and **Where to look** instead of Purchased from. The **Wish list** tile on My Collection shows how many. Search and Scan find them too (Scan says **It's on your Wish list**), and buckets leave them out until she buys one. **I bought it** (with Undo) moves it into her collection, bought today. Adding something that's on the Wish list asks **Did you find it?** with **Yes, I bought it**. On a birthday, Gifts lists what she's looking for for them under **Wish list**.
- **Completed** (version 0.27.0, Jen, Nov 30): when she marks a kit **Done**, an optional **Completed** day (today unless she changes or clears it). The row then says "Bought 03/12/2026 · Completed 05/02/2026", and the print page has it too.
- **Given away?** (version 0.27.0) on every item: **Given**, to which person (or **Someone else**) and the day. It stays in her collection, marked "Given to Cousin Beth 12/25", so she never buys it again. A bucket can **Hide the ones given away**; searching still finds them.

### Phase 9 (bank balances)

Plan: `docs/BANK-BALANCES-PLAN.md`. Needs the `BANK_KEY` secret ("Bank balances" below); until it's there, Balances says "Bank balances aren't set up yet."

- **Money → Connect my banks** (her phone only): she makes a **setup token** at bridge.simplefin.org, pastes it, and taps **Connect**. Her balances come in within a minute.
- **Money → Balances:** **In the bank** and **Owed on cards**, each account with its balance (a card shows what she owes) and its last charge, cleaned up ("KROGER #123 OOLTEWAH TN" shows as Kroger), with "(pending)" on pending ones. Tap an account for its last 10 charges.
- **Accounts or Cards** (version 0.17.0, Jen, Nov 29): two tiles at the top, **Accounts** with what's in the bank and **Cards** with what she owes. The one she taps shows only that kind below (Accounts first). A tile says "1 new to match" when the other kind has a new account to ask about.
- **The order** (version 0.17.0, Jen, Nov 29): the bank accounts her paycheck goes into come first (in her Where it goes order, marked "Paycheck goes here"), then her second tithe account, then the rest by balance, highest first. Accounts she put under a label (**Savings**, **Not in use**, **Retirement**, or one she types with **Yes, a new tag**) fold into one row per label at the bottom, with how many and their total; tap to open. They still count in **In the bank**. Cards go highest owed first; cards with no balance fold into one **No balance** row.
- **Credit limits:** SimpleFIN doesn't send them; she types one with **Add credit limit and due date** or on the card's page. The card then shows a little filled bar, "$1,210.40 of $3,000 · $1,789.60 left" (amber at 90%).
- **What is this account?** asked once for each new bank account, as one dropdown, **What kind of bank account is this?** (version 0.24.1, Jen, Nov 30): **An account I get paychecks in** shows only the paycheck accounts that don't have a bank account yet, with **Add new paycheck account** (Settings → Pay schedule → Where it goes); **An account for my second tithes** and **None; it's a credit card** save straight away; **Another bank account** asks **Do you want to add it to a filtered list?**: **No thanks**, **Yes, tag it Savings**, **Not in use**, **Retirement**, one of her own, or **Yes, a new tag**. A card never asks at the top (Jen, Nov 30): a bank card not linked to one of hers says **Needs credit limit and due date**, and its row has **Add credit limit and due date**, **It's a bank account** and **Hide it**. If one of her cards with no live balance has the same last 4 numbers, **Link to app record: Kohl's card ••2210** links it in one tap; if some have no live balance but none match, **Look for possible matches** lists them right there. A bank account's **Change account type** opens the same dropdown in its row, with today's answer picked.
- **Hide it** takes an account out of the list and the totals; **Hidden → Show it** brings it back.
- **Check now:** at most once every 15 minutes. Lifehack also checks by itself at about 6 am, 11 am, 4 pm and 9 pm her time, never more than 20 times a day (SimpleFIN allows 24).
- **When something's wrong:** an account not updated in 2 days, or one SimpleFIN says needs her to sign in again, turns amber with **Reconnect** (opens SimpleFIN). "Your bank connection service needs renewing" when the subscription lapses; **Connect again** when SimpleFIN turns off the access. A helper phone with alerts on gets "One of her bank connections needs attention" (never a bank's name), at most every 3 days.
- **Payment found** (Money): a bill due within the week whose charge shows in her bank, by the **Name on your bank statement** (a new optional box on each bill and card) or by the bill's exact amount, says "Payment found: $70.00 Xfinity, yesterday." A card counts its own "Payment, thank you" once it's matched. **Mark paid** still takes her tap, and starts with that amount.
- **Deposit found** (Money and Today's paycheck question): money in at the bank account she matched to that paycheck account, from 3 days before it was due: the same-every-time amount (within $1), or within a quarter of last time's. **It came: $1,203.40** starts with that amount.
- **Stop checking my banks** asks first, then deletes the connection and her balances from the server. Her SimpleFIN subscription stays until she cancels it on their site, and Lifehack says so.
- **Outstanding checks** (version 0.20.0): tap a bank account on Balances, then **I wrote a check**: how much (number pad), which account if she has more than one, **To**, **Check number**, **Written** (today unless she changes it) and a **Note**. Anything else that will come out but hasn't yet (a bill paid by mail) goes there too. The account then shows **"$569.98 to spend"** with "$719.98 available · $150.00 in checks written" (wording: Jen, Nov 30); **In the bank** shows **After outstanding checks**, and Money's Balances card shows **After outstanding checks**. When her bank shows the charge (pending or posted, same account, same amount within a cent, on or after the day she wrote it; a check number in the bank's description wins), it's marked **Cleared** by itself and stays under Cleared for 30 days. Tap a check for **Mark cleared**, **Cancel this check**, or **Not this one** if the bank's charge wasn't it. A check still outstanding after 60 days gets a note on Balances. A bank charge that took out a check isn't offered as "Looks paid" for a bill. A helper's phone shows her checks on Money, as a list only.
- **Only her own phones:** a helper's phone has no Balances and no hints, and the server turns it away. Each check is locked separately for each of her phones, with that phone's own key, so the server can't read it either. Balances aren't saved on the phone; they're fetched again (at most once an hour) while Lifehack is unlocked, and forgotten when it locks.

## Still to come

- **Money as one picture, a tidier Money screen, and My Collection, in 10 sessions** (Jen OK'd Nov 29; order in `docs/MONEY-PROFILE-PLAN.md`, details there, in `docs/MONEY-SCREEN-PLAN.md` and in `docs/COLLECTION-PLAN.md`):
  1. Envelope history, and checks not taken out yet with what's left to spend (Nov 29, version 0.20.0).
  2. The Money screen tidied: tiles two across above the bills due and Mark paid, big-text fixes (version 0.21.0).
  3a. Mark a bill or first tithe paid by check; cards matched to her bank by their last 4 numbers, one page per card; payoff from the real card balance (version 0.22.0).
  3b. Second tithe matched as it leaves one bank and arrives at the other; the tithe calculator counts only paychecks (version 0.23.0).
  3c. What she can spend in each account until its next money (version 0.24.0).
  3d. All her accounts, cards and envelopes in one list, with what each is for (version 0.25.0, `docs/MONEY-PLACES-PLAN.md`).
  4. My Collection: items with photos, buckets, tags, search in the store, print a bucket or save it as a PDF (version 0.26.0).
  5. My Collection: scan a book, Given, Gifts on each birthday, and Who is this? on birthdays (version 0.27.0).
  6a. Her paycheck filled in from her bank, her pay from her deposits, and second tithe asked about once (version 0.28.0, `docs/PAYDAY-PLAN.md`).
  6b. Bills remember the bank charge that paid them, with Change and Remove; moves between her own accounts; ATM cash split across envelopes, or used to pay something (version 0.29.0, same write-up).
  7. Paid with on every expense; Money at a glance.
- **Opening Bible study and Desserts without unlocking** (her setting, Fix 4's device key).
- **Haiku or Sonnet for the deal search:** once the first live weeks of deals are in, Claude compares Haiku 5.5 with Sonnet 5.5 on the same week's ads (a few cents) and switches only if Haiku clearly misses deals (`DEALS_MODEL` in `wrangler.jsonc`).
- **The one card that didn't connect** in SimpleFIN's test (Nov 29): Plaid, or that card's alert emails (`docs/BANK-BALANCES-PLAN.md`, sections 9 and 10). Jen to say which card it is.
- **Phase 8 (Friends):** invites, a friend's own household without Jen, export and delete, the privacy note (with the groceries line), the compliance check.
- **Copy in the 2029–2031 holy days** once COGWA publishes them.

## Prototype to show her

`public/prototype/` is a clickable prototype with sample data, built from the app's own theme, icons and core logic so it never drifts from the real rules. It's online at `/prototype/`. On claude.ai it's the "Lifehack Prototype" page: https://claude.ai/artifact/W3gZ9NKgq8v6gqKbSZATNk (updated Nov 30 with version 0.29.0; it shows the prototype on the branch being worked on, before its pull request is merged). Other copies (https://claude.ai/artifact/7suYbfrk5S7EixbXAuvLPc, updated through version 0.26.0, and https://claude.ai/artifact/TG2urWxJq73yr78USavTKo) are in other Claude accounts; Claude updates whichever one the session's account can open. Claude rebuilds it when the app changes.

## Tests

GitHub runs the tests on every push (the **Actions** tab on github.com shows a green check or a red X). They cover:
- sunset times for Ooltewah, checked against an independent library
- repeats (month ends, leap years)
- the sync clock, encryption, pairing codes and the recovery key
- bill math
- calendar repeats, done / moved / cancelled, and reminder times across daylight saving
- push encryption and signing (checked by decrypting the way the phone does) and the 5-minute sender
- work schedules and their days; weeks starting Sunday
- time off: accruals (month ends, leap years, paydays), the Dec 31 reset or carry-over, a range over a weekend, company holidays, the balance by the Feast
- holy days: COGWA's published dates, and the Hebrew-calendar estimate matching them
- contacts: phone numbers, Call/Text/Email/Directions links, https-only portal links, the Who with? order, the week view
- helper alerts: her reminders reach only her phones, a failed reminder or a phone quiet for 48 hours alerts the helper once, app versions
- medicines: run-out days (early refills, half tablets, month ends, leap years), refill reminders with generic words, the list order
- blood sugar: readings, her range and alert numbers, the 14-day average and in-range count
- the Help button (screen name only, to helper phones only), helper edits, and the activity list's words
- tithes: tithe years from the Last Great Day, the balance and carry-over, a Feast expense logged late, "from my own money", the plan in dollars and percent (adding up to the cent, and switching back), categories, the projection by each holy day, the Feast countdown; the holy-day evening question
- birthdays: the age worked out, Feb 29 on Feb 28, the year required, reminders with no name
- Bible study: the next chapter (skipping ones done, the next book, Revelation back to Genesis), books finished, the totals
- visits: past doctor appointments, cancelled ones left out, each repeat its own visit, filters by doctor and kind of doctor; past surgeries
- lab results: ranges as printed ("> 39", "Not Estab."), High and Low only from them, reading the portal's report and a lab's printed table (the current result, not the previous one), a misread photo asking for a look, comparing dates and tests
- expenses and Spending by event, with second tithe from her own money; desserts
- cash envelopes and their history: put in, take out, I counted it, an old envelope's starting amount written once even when two phones do it at the same time; checks not taken out yet: what's left to spend, a pending bank charge taking a check out (so it's never taken off twice), oldest check first, the check number winning, Not this one, a cleared check keeping its charge when the bank gives it a new id, and that charge not offered as Looks paid
- photos: locked with the household key and bound to their id; stored only under her household, sizes only on /ops
- groceries: the store plan (each rule, BOGO at half, the usual store, Fewer stops, no deal anywhere), deal matching (exact, loose, never into a store her rules exclude), no item twice, suggestions and Buy again, check-off, Undo and the next-morning clear
- recipes: quantity and name from ingredient lines, Add to my list, search, splitting words read from a card into ingredients and steps, the recipe page reader, and Fix 21's limits on recipe links (private addresses, redirects, size, time)
- weekly deals: only wanted stores, one at a time, once a week with one retry, the AI answer check, the monthly limit, out of credit, the secret missing, and the request never holding her list (against a fake AI server, so tests never spend money)
- bank balances (against a fake SimpleFIN, so tests never touch a real bank): only SimpleFIN's own addresses, the setup token working once, the access address and every snapshot unreadable in the database, each copy opening only on her phone, a helper's phone turned away and never given a copy, the 15-minute and 20-a-day limits, the 6, 11, 4 and 9 o'clock schedule, renew / turned off / sign in again / a changed `BANK_KEY`, Stop checking, a removed phone's copy cleared, the helper's alert; on the phone, cleaning up descriptions, cards shown as owed, hidden accounts and the totals, and "Looks paid" and "Looks like it came" (by statement name or amount, never before the last payment, each charge used once); the Balances order (paycheck accounts, the tithe account, labels folded, cards highest first and no-balance cards folded), credit limits, and the second tithe to move with a matching deposit marking it paid (one paycheck's, or several at once; never a pending one, never one used before or turned down)
- the Worker's database code, restore and pairing
- sync between two phones through the real Worker code (with an in-memory stand-in for the phone's database): the edit clock after the phone is opened again, an edit the server turns down, a record too big or one that won't open set aside while the rest syncs, batches under 2 MB, one sync at a time, a bill and settings changed on two phones at once, every section reloaded after a sync, a new recovery sheet kept until she says she printed it, a kept lab report's file kept until Save, and no redraw while she types
- tidy-ups (Session 3): photos of deleted, undone and replaced things removed once the Undo is gone (and one deleted mid-upload), opened photos kept on the phone only up to the limit and fetched again, two reminder runs at once sending each reminder once, locking clearing every field but the lock screen's, old rate-limit rows, pairing codes and Help rows cleared, the change counter only counting saved changes, an unfinished restore signed out after a day, and the Worker's helpers written once
- removing a phone (Session 2), with her phones, a helper's phone, a restored phone and the recovery sheet each running their own copy of the phone code against the real Worker code: a removed phone's keys open nothing saved afterwards (records or photos), her other phones and a helper in the 24-hour wait pick up the new key and open everything, a PIN unlock with no network still has it, the recovery sheet opens every key without being scanned, a phone set up before this asks for the sheet once (and refuses an older sheet), two phones removing at once end with one key, and the switch changes nothing if a phone is added or a sheet printed at the same moment

Claude also runs them, plus a full run-through in a browser (setup, schedules, a changed day, dragging lunch, time off for the Feast and a single day, adding and moving calendar items, contacts, the week view, reminders, blood sugar readings, medicines and the printed list, Help, a helper's phone making changes that show in her Activity, starting Tithes, the holy-day and Feast plans, expenses over the balance, the Feast and a new tithe year, holy days on the calendar, the holy-day evening question, birthdays, Bible study, doctors and visits with filters and printing, lab results read from a PDF and from a photo, typed, kept and compared, an expense with a receipt photo, Spending by event, desserts, and groceries: adding items, rules, finding deals, checking off, recipes from a link and typed, Add to my list, and a dessert's recipe; bank balances against the fake SimpleFIN (a wrong token, connecting, matching each account, hiding one, Check now and its 15-minute limit, and "Looks paid" on a bill); a recovery sheet closed before printing coming back, typing in Settings through a sync, and removing a paired phone, then unlocking with the PIN and restoring a phone from the sheet), before pushing.

## Online

One Cloudflare Worker, **lifehack**, serves the app and the sync API from the same address:

- App: https://lifehack.immotus.app
- Phone check: https://lifehack.immotus.app/check
- Prototype: https://lifehack.immotus.app/prototype/
- API: `/api/health` answers `{"ok":true,"sync":true}` when sync is working.

The Worker is connected to this GitHub repo, so merging a pull request into `main` on github.com deploys it. Cloudflare builds it from `wrangler.jsonc`. Other branches get preview addresses on the account's `workers.dev` address (`<branch>-lifehack.….workers.dev`).

Her fingerprint login is tied to `lifehack.immotus.app`. Keep that address for good: changing it means setting fingerprint unlock up again on every device. (It moved there from `lifehack.meta-suchon66.workers.dev` on Nov 28, before her real setup, with its own database in the same Cloudflare account as `immotus.app`.)

Her phone check (Galaxy S26 FE, Chrome 158) passed: fingerprint protection (PRF) works, PIN unlock 66 ms, Today 1 ms. Her real setup is done (Nov 2026), so her information is live: every database update is a new numbered file, and a shipped one is never edited (`worker/src/migrations/index.js`).

## Turn on sync (about 5 minutes, all in the browser)

No commands, anywhere.

**1. Create the database.** At dash.cloudflare.com:
1. In the left menu, open **Storage & databases** → **D1 SQL database**.
2. Tap **Create Database**.
3. Name it `lifehack` and tap **Create**.
4. On the database's page, copy the **Database ID** (a long string of letters, numbers and dashes) and send it to Claude.

**2. Add two secrets.** In the left menu, open **Workers & Pages** → **lifehack** → **Settings** → **Variables and Secrets**. Then, for each of these:
1. Tap **Add**.
2. Set **Type** to **Secret**.
3. Fill in the name and value below.
4. Tap **Deploy**.

The two secrets:
- `SETUP_SECRET`: a long random password (30+ letters and numbers; your password manager's "generate" works). It's her invite code, so save it in your password manager.
- `OPS_TOKEN`: a different long random password. It signs you in to the ops page. Save it too.

**3. Claude connects the database.** Claude adds the ID to `wrangler.jsonc` and opens a pull request. Merge it on github.com.

**4. Check it.** Once it has deployed (a minute or two):
1. Open https://lifehack.immotus.app/ops and sign in with `OPS_TOKEN`.
2. The database tables are built by themselves the first time anything asks, and opening /ops counts. The page should say **Database is up to date. Sync is working.**

**5. Setting up a phone for the first time** needs `SETUP_SECRET`, the setup code. On the phone, in Chrome:
1. Open https://lifehack.immotus.app and tap **Set up Lifehack for the first time**.
2. Type or paste `SETUP_SECRET` into **Enter the setup code** and tap **Continue**. A wrong code stops here, before anything is saved.
3. Choose a PIN, and so on.

(A link with the code on the end, `https://lifehack.immotus.app/#invite=` followed by `SETUP_SECRET`, skips step 2.) Setup only finishes once the server has her household. If the server can't be reached, it says so, saves nothing, and offers **Try again**.

(Cloudflare sometimes renames menus. If a name above doesn't match, look for the closest one, or tell Claude what you see.)

## Storage for photos (Phase 6, about 2 minutes) — done Nov 28

Receipt photos and kept lab reports need a place to live. Each one is shrunk and locked on her phone before it's sent, so this storage only ever holds locked files. The free allowance (10 GB) is far more than she'll use.

At dash.cloudflare.com:
1. In the left menu, open **Storage & databases** → **R2 object storage** → **Overview**.
2. The first time, Cloudflare may ask you to turn on R2 and add a payment method. The free allowance still applies, and this use stays inside it.
3. Tap **Create bucket**.
4. Name it `lifehack-photos`. Leave **Location** on **Automatic** and **Default storage class** on **Standard**.
5. Tap **Create bucket**.

Then tell Claude it's done. There's nothing to copy: Claude connects it by its name in the Phase 6 pull request. Make the bucket **before** merging that pull request, or the deploy stops with an error and the live app stays as it was.

(Cloudflare sometimes renames menus. If a name above doesn't match, look for the closest one, or tell Claude what you see.)

## AI key for weekly grocery deals (Phase 7, about 5 minutes) — done Nov 28

Once a week Lifehack searches each of her stores' ads (Walmart, Publix, Food City and Aldi) for deals, using Claude Haiku 5.5. Her shopping list is never sent; only the store's name and her area are. It costs about $1–2 a month, with a $5 monthly limit. Plan: `docs/GROCERIES-PLAN.md`.

1. At **platform.claude.com**, sign in. **Settings** → **Billing**: add a card, buy $10 of credit, and turn off auto-reload so it can never charge more.
2. **API keys** → **Create key**, named "Lifehack deals". Copy it.
3. At dash.cloudflare.com: **Workers & Pages** → **lifehack** → **Settings** → **Variables and Secrets** → **Add**. Type **Secret**, Variable name `ANTHROPIC_API_KEY`, paste the key, **Deploy**.

Never send the key to Claude. Without it the list, the store lists (everything at her usual store) and the recipe box still work, Groceries says "Weekly deals aren't set up yet", and `/ops` says so in red. Top up the credit when `/ops` says it ran out ($10 lasts about 5 months or more): **Settings** → **Billing** at platform.claude.com. Searches try again by themselves.

## Bank balances (Phase 9, about 5 minutes)

Her balances come from **SimpleFIN Bridge** (bridge.simplefin.org, $15 a year), which you already set up with her 13 logins. Plan: `docs/BANK-BALANCES-PLAN.md`.

1. **Add the bank key.** Open https://lifehack.immotus.app/ops. Under **Bank sync** it says "Bank sync is off" and shows a long line of letters and numbers. Copy that whole line. Then at dash.cloudflare.com: **Workers & Pages** → **lifehack** → **Settings** → **Variables and Secrets** → **Add**. Type **Secret**, Variable name `BANK_KEY`, paste the line, **Deploy**. Reload /ops: the red line is gone. Never change it afterwards: her connection is locked with it, and she'd have to connect again.
2. **Make a setup token.** At bridge.simplefin.org, signed in, make a new **setup token** for an app (name it Lifehack) and copy it. A token works once.
3. **Connect, on her phone** (not yours: a helper's phone has no Balances): **More → Money → Connect my banks**, paste the token, **Connect**. Then answer **What is this account?** for each one. If her paycheck is split between two accounts, set that up first in **Settings → Pay schedule → Where it goes**, so both show as choices.
4. **Optional, on her bills:** in **My bills and cards**, open a bill and fill in **Name on your bank statement** (like EPB), so Money can say when it looks paid. Bills with a fixed amount match by amount without it.

If the subscription lapses, Balances says it needs renewing: renew at bridge.simplefin.org. If a bank wants her to sign in again, its account turns amber with **Reconnect**.

## Helper alerts: turn on once on your phone

Once your phone is added as a helper (her phone: **Settings → Phones and tablets → Add → A helper's phone**, then the 24-hour wait), on your phone open Lifehack, then **More → Settings → Alerts → Turn on alerts**, tap **Allow**, then **Send me a test alert**. Set your phone's **Settings → Apps → Chrome → Battery** to **Unrestricted** too. /ops shows how many helper phones get alerts.

## Reminders: check once after the first deploy

Reminders are sent by a schedule built into the Worker (every 5 minutes, from `wrangler.jsonc`). Cloudflare sets it up by itself when it deploys. After the first deploy with reminders:
1. Wait 10 minutes, then open https://lifehack.immotus.app/ops.
2. Under **Reminders**, **Reminder sender last ran** should say a few minutes ago.
3. If it says **not yet** after 10 minutes, open **Workers & Pages** → **lifehack** → **Settings** → **Trigger Events** in the Cloudflare dashboard. It should list a cron trigger, `*/5 * * * *`. If it doesn't, tell Claude what the page shows.

On her phone: **More → Settings → Reminders → Turn on reminders**, tap **Allow**, then **Send me a test reminder**. For reminders to arrive on time, set her phone's **Settings → Apps → Chrome → Battery** to **Unrestricted**.

## Ops page (/ops)

https://lifehack.immotus.app/ops is your control page. It's the same setup as KennelOS. You sign in with `OPS_TOKEN`, and it runs no scripts.
- **Database updates:** when a new version deploys, its database updates apply by themselves on the first request (all or nothing). /ops lists each one as applied, pending, drifted or orphaned. If one is still **pending**, it failed. Syncing pauses (the app says "being updated") and nothing is lost. Tap **Apply pending** to run it again and see the error, then tell Claude.
- **Health:**
  - whether the database is connected
  - whether each secret is set
  - the database version
  - devices signed in
  - devices waiting for her Yes, and helpers in their 24-hour wait
  - **devices that haven't synced in 48 hours**
  - when any device last synced
  - **Reminders:** devices signed up, reminders waiting, sent and failed in the last 24 hours, and when the 5-minute sender last ran (red if more than 20 minutes ago)
  - **Helper alerts:** helper phones signed up (red if none), alerts sent in the last 24 hours, and when the last one went out
  - **Weekly grocery deals:** whether `ANTHROPIC_API_KEY` is set, the model, AI searches and cost this month against the $5 limit, whether credit ran out, recipe links read and not read, and each store's last weekly search with its status and number of deals (never lists or recipes)
  - **Bank sync:** whether `BANK_KEY` is set (with a value to copy when it isn't), households connected, the last successful check, checks and failed checks today, and connections that need attention (never balances or bank names)
  - **Data use:** sync totals by month, for all devices together

It shows counts only. It can't read her records, because they're encrypted on her phone.

## Layout

```
wrangler.jsonc                      the Cloudflare Worker: serves public/ and /api/
public/index.html, theme.css        app shell and the whole look (restyle = replace theme.css)
public/js/app.js                    the screens' router: draws the screen, sends each tap to its section
public/js/screens/                  one file per section (Today, Calendar, Health, Money, …), shared ui.js and session.js
public/js/check.js                  phone check page
public/js/core/                     data, sync, encryption, calculations; never touches the page
public/vendor/                      Dexie, qrcode-generator and the Atkinson Hyperlegible font (no CDN at runtime)
public/sw.js, manifest.webmanifest  the install: the app's copy on her phone, updates, reminder pushes
tools/build-sw.mjs                  keeps sw.js's file list and version current (Claude runs it before each commit)
public/prototype/                   clickable prototype (Claude rebuilds it with public/prototype/build.mjs)
worker/src/index.js                 the API; worker/src/ops.js is /ops; worker/src/migrations/ the numbered database updates
worker/src/grocery.js               weekly deals (the AI search) and reading a recipe link
package.json                        one package: the Anthropic SDK, for the deal search (Cloudflare installs it when it builds)
tests/                              run by GitHub on every push
tools/dev-server.mjs                Claude's local test server: app + Worker + in-memory database
```
