# Proposed fixes — Lifehack v0.8 → v0.9

Each fix gives the problem, the proposed replacement text or spec, the data model changes, and the phase it belongs in. Everything can be pasted into the doc as written.

**Decisions made (Nov 27):**
- **Name:** the app is **Lifehack**. Use it everywhere the doc says "Mom's Life Scheduler" and the prototype says "My Days."
- **Encryption:** encrypt everything (Fix 4), as long as it stays fast and light on data on a low-cost phone.
- **PIN:** stays on the phone (Fix 6).
- **Second tithe:** rolls over to the next year, and can pay for any holy day, not just the Feast (Fix 13).
- **Platform:** a JavaScript web app, installed from Chrome. No native Android build.
- **Address:** `lifehack.immotus.app` (moved Nov 28 from `lifehack.meta-suchon66.workers.dev`, before her real setup). One Cloudflare Worker serves the app and the sync API at `/api/`, so there's no separate API address or cross-site setup. Her passkey is tied to this address, so moving to a custom domain later means setting up fingerprint unlock again on each device.
- **Her phone:** Samsung Galaxy S26 FE. Jen's phone is also a Samsung.
- **Home:** zip 37363 (Ooltewah, TN), time zone America/New_York.
- **Tithes come from take-home pay.** She types the take-home amount of each paycheck; Lifehack never works out take-home from gross. There's no gross-or-net setting.
- **Pay schedule is part of setup:** she picks how often (every week, every 2 weeks, twice a month, once a month) and taps the date of her last paycheck (or picks the days of the month). Lifehack works out every payday from that. Jen enters the bills, schedules and other data himself.
- **Health layout:** a 4-way toggle at the top of Health: Blood sugar, Medications, Lab results (by date, compare 2 dates, compare 2 tests) and History (past surgeries and procedures, visits). Nothing in Health is more than one tap from the top.
- **Birthdays (Nov 28):** every birthday has the year they were born; it can't be left out. The age they turn is worked out each year ("turns 38"), never typed. A Feb 29 birthday shows on Feb 28 in other years.
- **Adding lab results, three ways (Nov 28):** Health → Lab results → **Add lab results** asks the date and who ordered it, then: **Type them in** (each test with the range from last time; a new test takes the range printed on the report), **Read them from a photo or PDF** (Lifehack reads the numbers on her phone and she checks each one; unclear ones say "Check this one"), or **Just keep the report** (view it later in Lifehack, and read or type the numbers any time). A kept report opens from its date ("View the report"), or from **Reports kept** if no numbers were typed. Reading uses text already in a portal PDF, and on-device text recognition for photos, so her report never goes to an outside service. Keeping the photo or PDF needs file storage (an R2 bucket Jen creates in the Cloudflare dashboard), as receipt photos do.
- **Her lab reports (seen Nov 28):** they come as a PDF in a message on her primary doctor's portal, with **Download**. Tests are grouped in panels as printed (CBC with differential; Comp. metabolic panel (14); Lipid panel with LDL/HDL ratio; Hemoglobin A1c; Iron and TIBC; Ferritin). Each range is printed as text: "3.4 - 10.8", "> 39", ">59", "Not Estab." or "N/A". A test can be cancelled ("n/a*"), and some carry notes (A1c's prediabetes numbers, the LDL goals table). The report marks H or L itself. Lifehack keeps panels, ranges and notes exactly as printed, uses the **Collected** date, never flags a test with no range, and when reading a report shows the report's own H or L next to each number. Her real results are never put in the code or the prototype. Tests her oncologist orders (for example CA 27.29) are added with **A test that's not here**.
- **Phase 6 choices (Nov 28):** More becomes the prototype's tiles (Settings last). Visits filter by doctor or by kind of doctor. A past doctor appointment is a visit unless she marked it cancelled, and the next-morning "Did it happen?" question still comes (Fix 9). Receipt photos and kept lab reports are in Phase 6, stored in an R2 bucket `lifehack-photos` that Jen creates in the dashboard (README); each photo is shrunk and encrypted on the phone first, so R2 only holds locked files.
- **Her grocery stores (Nov 28):** Walmart, Publix, Food City and Aldi; Dollar General maybe later (she adds it in the app). She doesn't shop at Kroger, so there's no Kroger connection: every store's deals come from a weekly AI search of its ad, and her list never leaves her phones (`GROCERIES-PLAN.md`). The search runs on Claude Haiku 5.5, not Opus, with Sonnet 5.5 as the step up if Haiku misses too many deals. Rules are Anything, Deals only and BOGO only (No meat dropped); Walmart is the usual store for items with no deal; no shopping card on Today.
- **Build order (Nov 28):** the home-screen install (manifest, offline service worker, icon) moves to the **end of the build**, after Phase 8. Until then Lifehack is a plain website, so a refresh always shows the latest version (Fix 16, 18). Reminder pushes (Phase 1) need a service worker, so Phase 1 adds one that only receives pushes and caches nothing.
- **Staging is deferred (Nov 28):** no separate staging database for now (Fix 20). Branch previews use the real Worker's database, so Claude tests with the local test server (app + Worker + in-memory database) before pushing, and nobody sets up a household on a preview.
- **Work schedules (Nov 28):** she starts with **Schedule A** and taps **Add a schedule** for more, **up to 10** (A to J). There's no fixed number. Each schedule has its own **workdays** as well as its hours, on the same card: "Schedule A · 8:00 am – 4:45 pm · Mon–Fri". New schedules start as Monday to Friday, and any day can be turned on or off, because other users may not work Monday to Friday. Her saved schedules carry over as they are (Monday to Friday).
- **Time off (PTO), planned (Nov 28):** tracked against her work schedule, with her balance now and by the Feast each year; resets Dec 31 by default (a setting); company holidays separate; the holy-day Add fills in the Feast dates and asks which days are work days; days come off her balance only when they arrive (Fix 25). Planned for Phase 2, not built yet.
- **Time zone (Nov 28):** setup asks for it (starting on the phone's own zone), and More → Settings → Time zone changes it. Today's date, sunset, reminders and every time shown use it, never UTC or the phone's zone by accident (a test checks this).
- **Dates (Nov 28):** every date on screen is mm/dd/yyyy, with the weekday: "Saturday, 11/28/2026", "Sat 11/28/2026".
- **Look:** the ChatGPT mockups set the visual style (teal header bar with Help, line icons, card grid on Today, colored tiles on More, 5-button menu with a round Add). Their content isn't the spec: names, data, Money and Tithes screens, and the Add flow follow this document. Sizes stay at the plan's minimums: 16 px text anywhere, 56 px tap targets.

---

## A. Security and sync (do before Phase 0 ends)

### Fix 1 — Recovery key that survives a re-key

**Problem.** The recovery sheet prints the vault key. Removing a device rotates the vault key, so every printed sheet silently stops working.

**Replace "Recovery sheet" with:**

> **Recovery sheet.** At setup the app makes a separate random 256-bit **recovery key**. It never changes. The server stores the vault key wrapped with the recovery key, alongside the per-device wraps. The printed sheet holds the recovery key and the household ID as a QR code, plus the same key as 13 groups of 4 characters (Crockford base32, so 0/O and 1/I/L can't be confused) in case the QR won't scan. Whenever the vault key rotates, the app re-wraps the new key for the recovery key too, so the old sheet keeps working. **Settings → Recovery → Test my sheet** scans it and confirms it still opens the vault, without changing anything. Printing a new sheet makes a new recovery key and makes the old sheet stop working; the app says so before it prints.

**Data model.** `vault_keys` (Worker: householdId, wrappedFor = deviceId | "recovery", wrappedKey, keyVersion).

### Fix 2 — Pairing that proves the key, and resists phone scams

**Problem.** A random code only proves both screens reach the same server. Reading codes aloud is also how scams on older people work.

**Replace "Pairing a device" steps with:**

> 1. On the new device, tap **Add this device**. It makes its key pair and sends its public key to the Worker.
> 2. On a paired device, tap **Approve a device**. It downloads the new public key.
> 3. Both screens show a 6-digit code **computed from the new device's public key** (first 20 bits of SHA-256(publicKey ‖ householdId), shown as 6 digits). If a tampered server swapped the key, the codes won't match.
> 4. The approve screen names the device ("Samsung Galaxy Tab, Chrome") and says: **"Only tap Yes if this is your own device, or Jen asked you to just now. Never for someone who called you."**
> 5. On Yes, the paired device wraps the vault key for the new device.
>
> **Every pairing sends a push to all helpers and her other devices:** "A new device was added to Mom's account." A new **helper** device can see Calendar right away, but the vault opens for it only after 24 hours, and she can cancel during that time from Settings → Devices.

### Fix 3 — Reminders without vault details on the server

**Problem.** Refill, bill and tithe reminders are vault data, but the Worker sends the pushes, and the plan doesn't say where the times live. "2 hours before" also can't come from a daily sweep.

**Add to Architecture → Scheduled jobs:**

> **Reminder queue.** The phone works out every upcoming reminder (appointments, refills and birthdays; bills have no reminders, Fix 8) for the next 30 days and uploads a list of `{fireAt (UTC), text, tag}` entries, replacing the previous list. Text for vault items is generic ("A refill is coming up"). The Worker never learns which bill or drug. A cron job every **5 minutes** sends whatever is due. If a phone hasn't uploaded in 7 days, the queue keeps working from the last list, and the helper gets a stale-sync alert (Fix 19).

**Built (Nov 28).** Reminder text is generic for every item, not only vault items: "Appointment today at 10:30 am," "Something to do tomorrow." Titles never leave the phone, so the overview's privacy sentence stays true. Choices on each item: no reminder, at the time, 30 minutes, 1 hour, 2 hours (the default for appointments) or the day before (all-day items: 6 pm the day before, otherwise 8 am that day). The Worker's push key pair (VAPID) is made by the Worker the first time it's needed and kept in D1, not as a Worker secret, so Jen never has to make keys with a command (CLAUDE.md rule 1). It can only send pushes to phones that signed up; it can't read anything. Before the install at the end of the build, the service worker only shows pushes and caches nothing.

**Data model.** `reminder_queue` (Worker: householdId, fireAt, text, tag, sent). Remove "daily reminder sweep" from the parts table; make it "Reminder sender, every 5 minutes."

### Fix 4 — Encrypt everything (decided)

**Problem.** D1 holds readable doctor names, reasons, notes, birthdays and other people's phone numbers. That contradicts the overview, and the two-tier rule ("a note's tier follows its target") is a source of bugs.

**Decision: encrypt every user record.** Keep record-by-record sync, but each record (table name included) is AES-GCM encrypted with the household key before it leaves the phone. D1 sees only `{id, householdId, seq, deleted, ciphertext}`, so it can't even tell a blood sugar reading from a grocery item. The Worker keeps plaintext only for shared data (holy days, deals cache, recipe imports) and the generic reminder queue (Fix 3). The whole-file "Private vault" package and the tier column on every table go away. Deal matching runs on the phone against the shared deals cache.

**Replace the overview's privacy sentence with:**

> The Worker stores her records but can't read them. Everything she enters is encrypted on her phone before it syncs. The Worker can read only shared data (holy days and store deals) and the generic text of upcoming reminders.

**Replace the "Sync, privacy and the support door" intro and tier table with:**

> All of her data is encrypted on her devices and syncs record by record. There are no tiers. What changes is which screens ask for her fingerprint:
>
> | Screens | Opens with |
> | --- | --- |
> | Today, Calendar, Groceries, Recipes, Desserts, Bible study | A device key, so they can open without unlocking if she chooses (her setting) |
> | Money, Tithes, Health, Meds, Medical records, Passwords | Fingerprint, face or PIN, every time the app locks |
>
> Both keys come from the same household key on the server side, so sync doesn't care which is which. The device key is stored as a non-extractable WebCrypto key on the phone. It keeps the server and anyone on the network out, but it protects less than the fingerprint if someone gets the phone itself unlocked, which is why money and health always ask.

**Keeping it fast and light on a low-cost phone.** Encryption is not the expensive part. WebCrypto's AES-GCM is built into Chrome and uses the phone's hardware AES support, which almost every Android phone sold in the last several years has. A record is a few hundred bytes, so encrypting or decrypting one takes a fraction of a millisecond. The design rules that keep it that way:

> - **Decrypt only what's on screen.** On the phone, each record is stored encrypted, with a few plain index fields (table, date, updated) that never leave the device. Today reads only today's and the next 7 days' records by date and decrypts those, typically under 50 records. Other screens decrypt their own records when opened.
> - **Batch work off the main thread.** Full decrypts (search, printing a year of visits, a full resync) run in a Web Worker, so taps never stall.
> - **Unlock once per session.** The fingerprint unwraps the key once; it stays in memory until the app locks (5 minutes in the background by default).
> - **Performance gate (every phase):** on a low-cost Android phone (about $100–150, 3–4 GB of RAM), Today appears in under 1.5 seconds from a cold start, unlock takes under 1 second, and a tap answers in under 100 ms. If an older Samsung is in the family, use that as the test phone.

**Mobile data.** Encryption adds about 28 bytes per record, plus about a third more when it's sent as text. What actually uses data is photos and app updates, so the rules are about those:

> - **Sync sends only changes**, never the whole database. A normal day of use (a few appointments, readings and list items) is a few tens of kilobytes. My estimate for everyday use is **under 2 MB a month**, about what one short video clip uses.
> - **Photos (receipts, recipes, lab reports) are shrunk on the phone** to about 1,600 px and 200–300 KB before encrypting.
> - **Settings → Data use → Photos and updates only on Wi-Fi** is on by default. Text records still sync on mobile data, so her calendar stays current.
> - **The app itself** (about 300–400 KB with Dexie and the font) downloads once and is cached by the service worker. Updates download only changed files, on Wi-Fi when that setting is on.
> - **The weekly deals cache** (Phase 7) downloads once a week, a few kilobytes per store.
> - **Settings → Data use** shows this month's sync total, so you can check the estimate against her real use.

### Fix 5 — Conflict ordering that doesn't trust the phone's clock

**Replace the "Cloud sync" bullets with:**

> - Every record carries `id` (UUID), `hlc` (hybrid logical clock: wall time + counter + deviceId), and `deleted`.
> - Push changes, then pull everything with a server `seq` above the device's cursor.
> - When the same record changes on two devices, the higher `hlc` wins. An HLC stays ordered even if one phone's clock is minutes off.
> - Tombstones stay 90 days. A device whose cursor is older than the oldest kept tombstone does a **full resync**: it downloads every live record and drops anything local the server doesn't have, after first uploading local changes newer than its cursor.
> - Upload on `visibilitychange` (app hidden), not only after a 10-second wait, so a change isn't stuck if Android closes the tab.

### Fix 6 — PIN stays on the phone (decided)

**Problem.** 10⁶ PINs through PBKDF2 can be tried offline in seconds by someone who copies the phone's storage. No setting changes that without involving the server.

**Decision:** the PIN works entirely on the phone, including offline. The wait after wrong tries costs nothing to keep, so it stays; it stops someone guessing on the phone itself, which is the real risk.

**Replace the "PIN backup" bullet with:**

> - **PIN backup:** 6 digits, checked on the phone, works with no signal. The PIN is turned into a key with PBKDF2 (WebCrypto, 600,000 rounds) that wraps the household key. After 5 wrong tries the wait starts at 1 minute and doubles each time; after 10, only the fingerprint or the recovery sheet opens it. This stops someone guessing at her phone. It doesn't stop a person who copies the phone's raw storage with special tools, which is why fingerprint is the main lock and the PIN is the backup.

**PBKDF2 rounds on a cheap phone:** 600,000 rounds takes about half a second to a second on a low-cost phone, and runs only when she uses the PIN. Measure it on the test phone in Phase 0 and lower it to keep the PIN under 1.5 seconds.

### Fix 7 — Say honestly what the helper can do

**Replace the support door's "She can see it" bullet with:**

> - **What she can see:** Settings → Devices shows your phone and when it last synced. Settings → Activity lists every change the helper made, marked "by Jen." Viewing can't be logged reliably once data is on your phone, so the list shows changes only.
> - **What "read-only" means:** the helper opens in view mode so you don't change things by accident. It's a safety catch, not a lock: a helper device holds the key. Only pair a helper you'd trust with her checkbook.
> - **Removing the helper** re-keys the vault (Fix 1), so the helper can't read anything she adds afterwards. *(Built Nov 28, review fixes Session 2.)*

---

## B. Data model and spec gaps

### Fix 8 — Bills: next due date, Paid or Due, and what's spoken for (decided)

**Problem.** Today and the prototype show "Electric due $118" and "Water due," but there's no table for non-card bills, and nothing can be marked paid, so a paid bill stays on Today.

**Rules (from her):** every bill is marked paid by hand. No autopay handling and no bill reminders. The app tracks each bill's next due date and whether it's **Paid** or **Due**, and shows how much is due before her next paycheck.

**Add to Money:**

> - **Bills:** Money → Bills lists every regular bill and card payment: name, amount (or "varies"), how often it's due (monthly on a day, every N months), and its **next due date**. Card payments appear automatically from each card's due day and minimum payment.
> - **Paid or Due:** each bill shows one of two states, in words and color:
>   - **Due Dec 4 · $118**: not paid yet. Once the date passes it stays Due and adds "· was due Dec 4" in amber, so it can't be missed.
>   - **Paid Dec 1 · next due Jan 4**: one tap on **Paid** marks it, with an undo. The next due date moves forward by itself.
> - **Amounts that change:** for a bill marked "varies" (electric, water), **Paid** asks for the amount, prefilled from last time. Until then it shows "about $118," from the last payment. For a card, it shows the minimum payment unless she types the amount she plans to pay.
> - **No automatic anything:** nothing is ever marked paid without her tap, and bills send no push notifications. They show on Today and in Money only.
>
> **Until my next paycheck.** At the top of Money → Bills, and as a card on Today:
>
> > **Until payday Fri, Dec 18 (12 days)**
> > Due $193 · Paid $35 · **Still due $158**
> > Discover · Due Dec 2 · $35 → Paid
> > Electric · Due Dec 4 · about $118
> > Water · Due Dec 15 · $40
>
> The window runs from today to the day before her next payday (from `pay_schedule`). Bills that are past due and still unpaid are always included, at the top. Tapping **Next pay period** shows the period after that, so she can look ahead.
>
> **What's spoken for, when she gets paid.** In the tithe calculator, after **I got paid** → her take-home amount, the screen shows the whole paycheck before she records it:
>
> > **Take-home pay $1,200**
> > First tithe (10%) · $120
> > Second tithe (10%) · $120
> > Bills due before your next payday (Jan 1) · $273
> > **Left after tithes and bills · $687**
>
> - "Bills due before your next payday" covers today through the day before the following payday, plus any past-due bills, and counts only bills still marked Due. Tapping the line lists them.
> - If bills and tithes add up to more than the paycheck, the last line turns amber: "$54 more than this paycheck." It's information only; nothing is blocked.
> - **Record both** saves the tithe entries as before. The bills stay Due until she marks each one Paid.
> - These are her own numbers, not advice, and the screen carries the Money note: "Estimates to help you plan."

**Data model.**

| Table | Key fields |
| --- | --- |
| bills | name, payeeContactId (optional), amount, amountVaries, dueRule (recurrence, Fix 10), nextDue, active. Card payments are generated from `accounts` (dueDay, minPayment, plannedPayment) instead of being typed twice. |
| bill_payments | billId or accountId, dueDate (the cycle it paid), paidOn, amount |
| pay_schedule | frequency (weekly, biweekly, semimonthly, monthly), lastPaid (weekly and every 2 weeks: sets the weekday and rhythm), days (twice a month, e.g. 15th and last day), day (monthly), weekend rule (Friday before, Monday after, same day). Paydays are computed (`js/core/pay.js`), never typed. The paycheck screen prefills the last take-home amount she entered. |

Status is worked out, not stored: **Paid** when a `bill_payments` row exists for the current due date, otherwise **Due**. Marking paid adds the row and moves `nextDue` forward. Undo removes the row and moves it back.

*As built (Phase 4):* payments are kept inside each bill or card record (`payments: [{ due, paidOn, amount }]`, the last 36), like a medicine's fills, so a payment and its next due date sync together. Cards live in `accounts` (kind `card`).

### Fix 8a — A paycheck split across accounts (decided Nov 28, built)

**Her case:** payday is Friday, but a flat amount lands in one account on Wednesday and the rest in another on Thursday. Tithes come from the sum of both.

> - **Settings → Pay schedule → Where it goes:** up to 3 accounts. Each has a name, the day its money is there (on payday, or 1 to 3 days before) and how much: **the same each time** (an amount) or **what's left** (exactly one account). Payday stays the stated day; time off and the paycheck go by it, and the deposit days move with it when a weekend or holiday moves payday.
> - **Each bill and card picks its account** ("Paid from"). Money shows one **until its money comes** card per account, from today to the day before that account's next money, with its own Due, Paid and Still due. A bill with no account counts against the "what's left" account.
> - **It came:** on each deposit day, Today and Money ask. A same-each-time account is one tap; "what's left" is typed on a number pad that starts from last time. Only the last 6 days ask, and never about money from before the accounts were set up.
> - **I got paid** shows the whole paycheck once the last deposit is in: each account's amount, the take-home, both tithes from the total, the bills due before the next payday, and what's left. **Record both tithes** saves it.

| Table | Key fields |
| --- | --- |
| settings.pay.deposits | id, name, daysBefore (0–5), fixed (dollars, or null for what's left); `since` (the day they were set up) |
| paychecks | one record per payday (id `paycheck-YYYY-MM-DD`): payday, deposits `{ [accountId]: { amount, on } }`, total and recordedOn once all are in. Phase 5's Tithes screen reads these. |
| bills, accounts | `accountId`: which account pays it |

### Fix 9 — Events can be done, cancelled, or moved

**Add to `events`:** `status` (planned, done, cancelled, rescheduled), `doneAt`, `rescheduledToId`.

**Add to Calendar:**

> Past items ask once, on Today the next morning: **"Did your Dr. Patel checkup happen?" Yes · Moved it · Cancelled.** Yes marks it done, turns it into a visit (Medical history), and offers the next one if the type repeats ("Put the next pest control on Feb 27?"). Moved it opens the date and time pickers with everything else kept.

### Fix 10 — One recurrence model for everything

**Problem.** There are four repeat models: `events.repeat`, `custom_items`, the dessert `seriesId`, and birthdays. The prototype already has two bugs from this: monthly on the 31st skips short months, and "monthly" desserts are +28 days.

**Add a section "Repeats" under Data model:**

> Every repeating thing (events, Type my own items, dessert series, bills, birthdays, holy-day reminders) uses one `recurrence` object:
>
> `{ freq: once|daily|weekly|monthly|yearly, interval: N, byDay?: [MO..SU], byMonthDay?: 1–31 | -1 (last day), anchor: YYYY-MM-DD, until?: date, count?: N }`
>
> plus `recurrence_exceptions` (`seriesId, date, kind: skip | override, overrideRecordId`).
>
> - Monthly on the 29th–31st falls on the month's last day when the month is shorter.
> - "Every 3 months" is monthly with interval 3.
> - Birthdays are yearly. Feb 29 birthdays show on Feb 28 in non-leap years.
> - "Just this one, or every time?" writes an exception, or ends the series and starts a new one from that date.
> - One function, `occurrences(recurrence, from, to)`, generates dates everywhere, with unit tests (Fix 15).

`custom_items` and `dessert_deliveries.seriesId` are replaced by events with a recurrence.

### Fix 11 — Sunset from home only, plus her time zone (decided)

**Decision:** sunset matters only for her work cutoff, and she doesn't work during the Feast, so sunset is always worked out for her home. No travel mode and no location tracking.

**Add to Settings:**

> - Settings holds `homeLat`, `homeLng` and `timeZone` (IANA, such as "America/Chicago"). At setup the app asks once for her location to fill these in, or she types her zip code instead. It never uses her location again.
> - The sunset almanac and the winter Friday question (Fix 11b) all use home.
> - When the evening before a holy day is a workday and her schedule that day ends after sunset minus her buffer, Lifehack asks the same way: "Trumpets begins at sunset Tuesday (6:52). Use your earliest schedule that day?" Yes changes that one day only.
> - On the calendar, holy days just say "begins at sunset" with no time, so nothing is wrong when she's away for the Feast.
> - Server-side reminders (Fix 3) are sent in UTC, worked out on the phone in her home time zone.

### Fix 11b — Winter Fridays use her earliest schedule (decided)

**Rule (from her):** in winter, Fridays don't just get an earlier stop time. They use the **earliest of her preset schedules**, start and end. There's no separate "Winter Friday" schedule to set up.

**Replace the "Friday sunset" and "Winter schedule prompt" bullets in Work schedule with:**

> - **Friday sunset:** sunset is worked out on the phone from her home with the NOAA formula, offline. Her **stop time** is sunset minus a buffer she sets. The stop time is only used to decide when to ask about winter Fridays; Today shows her actual hours.
> - **Winter Fridays:** when the coming Friday's normal schedule ends after the stop time, Today asks: **"Sunset Friday is 5:28. Use your earliest schedule (7:00 am – 3:30 pm) on Fridays?"** Yes means every Friday uses her earliest preset until spring. The rest of the week keeps the week's schedule.
> - **Spring:** once her normal Friday ends before the stop time again, it asks: **"Sunset Friday is 7:58. Go back to your regular Friday hours?"**
> - **Nothing switches without her Yes**, and a Friday she changed by hand keeps her change.
> - **Earliest schedule** means the preset that ends first. If she edits her presets, winter Fridays follow the new earliest one.
> - **If even the earliest ends too late** (a short December Friday with a long buffer), the Friday card says so plainly: "Your earliest schedule ends at 3:30, after your 3:20 stop time." It doesn't invent new hours.
> - The Friday card reads **"Winter Friday · 7:00 am – 3:30 pm"**, with "Sunset 5:28" underneath.

**Data model.** `settings.winterFridays` (on or off) replaces the per-week `work_weeks.isWinter` and the `settings` "winter Friday template". `shift_templates` holds her presets: 1 to 10, named Schedule A to Schedule J, each with start, end and **days** (any of Sunday to Saturday; Monday to Friday when not set). New users start with Schedule A and add more. A week's schedule applies only on its days; a day she changes by hand can be any day. Winter Fridays apply only when the week's schedule works Fridays.

**Built:** `js/core/work.js` (`earliestTemplate`, `shiftFor`, `winterCheck`) with tests in `tests/work.test.js`.

### Fix 11c — Doctors carry specialty, address and their online portal (decided)

**Rule (from you):** every doctor record holds the kind of doctor, the office's address, and a link to whatever website the office uses for scheduling or posting results.

**Replace the `contacts` row in the lookup tables with:**

| Table | Key fields | Feeds |
| --- | --- | --- |
| contacts | kind (doctor, vendor, pharmacy, person), name, **specialty** (picked from `specialties`), **office name**, phone, text-capable (yes/no), email, **address** (street, city, state, zip), **portal links** (0 or more: label such as "Patient portal" or "Online scheduling", URL, what it's for: schedule, messages, results, bills), notes, useCount | Event pickers, med prescriber and pharmacy, visits, labs, dessert recipient |
| specialties | name (Family medicine, Internal medicine, Eye doctor, Dentist, Heart (cardiology), Diabetes and hormones (endocrinology), Skin (dermatology), Bones and joints (orthopedics), Stomach (GI), Lab, Hospital, Pharmacy, Other, or her own) | The specialty picker; visit filters by kind of doctor |

**Where they show:**

> - **Any appointment** with a doctor shows the office name and specialty, and under Call, Text and Email, two more buttons: **Directions** (opens Google Maps to the address, `https://www.google.com/maps/search/?api=1&query=<address>`, no key or cost) and the portal button with its own label, such as **Patient portal**.
> - **Health → History → My doctors** lists every doctor with specialty, office, address and portal, each with Call, Map and Portal buttons. Visits can be filtered by doctor or by kind of doctor.
> - **Lab results** link back to the portal of the doctor who ordered them: "See the full report on Dr. Patel's portal."
> - **Adding a doctor:** name, specialty (picked from the list), office, phone, address, and the portal link. She enters them once; you can also add them from your helper phone.

**Safety rules for portal links:**

> - Only `https://` links are saved, and the button always shows the site's address (for example `portal.example.com`) so she can see where it goes.
> - Links come from the office's own card, paper or email, typed or pasted once by her or by you. Lifehack never fills them in from a search.
> - Lifehack never stores portal passwords. The portal opens in Chrome, where Google Password Manager fills in her login.
> - Like everything else, contacts are encrypted on her phone (Fix 4).

### Fix 25 — Time off (PTO): accrual, balance now, and by the Feast (built, Phase 2)

**Rule (from you, Nov 28):** she sets how her time off builds up, logs days off against her work schedule, and always sees what she has now and what she'll have by the Feast of Tabernacles each year.

**Setting it up (Work → Time off):**

> - **How it builds up**, one of:
>   - **All at once, on Jan 1**
>   - **Every month, on day __** (1–28, or the last day)
>   - **Every paycheck** (uses her pay schedule, so paydays are never typed)
> - **Hours each time:** how many hours she gets each time it builds up (for example 80 once a year, 6.67 a month, or 3.08 a paycheck). Hours keep two decimals.
> - **Hours I have now:** her balance today, from her pay stub or HR. Everything after today counts from this.
> - **A full day off is __ hours** (8 unless she says otherwise).
> - **At the end of the year (Dec 31):** **Unused time off goes away** (the default, from her) or **Unused time off carries over**, with an optional **most it can carry over: __ hours**. A setting she can change. The new year's balance starts Jan 1.
> - **Company holidays:** a list of dates she enters (for example from her employer's holiday calendar). They're days off that never use time off, and they're never counted as workdays.

**Adding time off.** **Add time off** first asks: **For a holy day** or **Other time off**.

> - **For a holy day** → pick it (**Feast of Tabernacles** first, then the other holy days). Lifehack fills in the dates from the holy-day table (Fix 13): for the Feast, the first day of the Feast through the Last Great Day. Buttons on both ends add or remove a day (**+ Day before**, **− First day**, **+ Day after**, **− Last day**), because she usually leaves a couple of days early to travel.
> - **Other time off** → pick the first and last day (one day is fine), then **Full day** or **Some hours** (in half hours, up to a full day) for a single day.
> - **Which days use time off.** Lifehack then lists every day in the range with **Work day? Yes / No** next to each. The answers are filled in from her schedule: the days of the week's schedule when that week is set, otherwise the days of her usual schedule. Days she's scheduled off and company holidays start as **No**. She can flip any day. Only **Yes** days use time off, a full day each (or the hours she chose for a single day). The screen shows the total: "6 work days · 48 hrs."
> - **Nothing is taken off her balance until the day arrives.** Until then those days are **planned**. Planned days can be changed or deleted, with undo. Days already logged show a check, and a second entry on the same day asks first.
> - A day logged ahead of time is **planned**; it counts against what she'll have from the day it falls on. Any entry can be changed or deleted, with undo.
> - **Today** says "Time off today" on a full day off, or "2 hours off today" under her work hours.

**What she sees (Work → Time off, and a line on the Work screen):**

> **Time off · 46 hrs now**
> After your planned days: 30 hrs
> **By the Feast (Fri, Oct 15, 2027): 62 hrs**
> The Feast has 6 workdays (48 hrs)
>
> - **Now:** her starting hours plus everything that has built up through today, minus the days off that have arrived. Planned days don't count yet.
> - **After your planned days:** what's left once every planned day has arrived.
> - **By the Feast:** what she'll have the day before her Feast time off starts: everything that builds up before then, minus the days off before it (planned ones count, since they'll have arrived). If she has already planned her Feast days, it shows what they use: "Feast time off: 6 work days · 48 hrs. Left after: 14 hrs." If she hasn't, it counts the work days from the first day of the Feast through the Last Great Day. If she won't have enough, the line turns amber: "16 hrs short." It's information only. The year-end reset (if on) is counted, so a Feast in a new year starts from that year's balance.
> - **Every year:** the Feast line always shows the coming Feast. The day after the Last Great Day, it moves to next year's.
> - Tapping any number lists what's behind it: each accrual and each day off, by date.

**Data model.**

| Table | Key fields |
| --- | --- |
| pto_setup | method (yearly on Jan 1, monthly, paycheck), hoursEach (hundredths of an hour), monthDay (1–28, -1 = last day), startHours, startDate, fullDayHours, yearEnd (reset or carry), carryMax (hours, optional) |
| pto_used | date, hours (hundredths), full (yes/no), groupId (one Add), holyDayId (for holy-day time off), note |
| company_holidays | date, name |

Balances are computed, never stored: `startHours` + accruals after `startDate` − time off after `startDate` that has arrived, as of a date, with the Dec 31 reset or carry-over cap applied each year. Dates use her time zone (Settings → Time zone). Accrual dates come from `occurrences()` (Fix 10) for yearly and monthly, and from `paydays()` for every paycheck. A core module `pto.js` with tests: month ends, paydays, leap years, a range that spans a weekend, and the Feast balance.

**Built (Nov 28):** `js/core/pto.js` and `js/core/holydays.js`, tests in `tests/pto.test.js`; Work → Time off in the app and the prototype. Notes from building it:
- **After your planned days** is her balance on the day the last planned day arrives, so time off that builds up until then counts (otherwise it could read below zero while the Feast line looked fine).
- Time off logged on the day she typed **Hours I have now** still comes off; accruals count from the next day. Changing the setup starts again from her balance that morning.
- Taken time off folds away under one **Taken** bar, most recent first (Jen, Nov 28).
- Holy days: COGWA's festival calendar lists 2026 to 2028 only, so those are copied in. 2029 on are worked out from the Hebrew calendar (Pentecost counted as 50 days from the Sunday during Unleavened Bread, which matches all three published years) and shown as estimated until COGWA publishes them.

**Answered (Nov 28):**
- [x] Weeks start on Sunday, at work too (Jen, Nov 28).
- [x] Unused time off resets at the end of the year, but it's a setting (reset or carry over, with an optional cap).
- [x] "All at once" is on Jan 1.
- [x] Company holidays are separate from time off: their own list, never counted as workdays.
- [x] She usually takes a couple of days before the Feast to travel: the holy-day Add fills in the Feast dates and lets her add or remove days on either side, and asks which days are work days.

### Fix 12 — Desktop layout

**Add under Module specs:**

> **Desktop (wider than 900 px):** a left sidebar with every switched-on module replaces the bottom menu. Today becomes a two-column dashboard (work timeline across the top, then Coming up, Bills by pay week, Tithes, Blood sugar, Refills and Shopping). Each card is the same component as on the phone, just laid out side by side. Desktop is mainly for the helper and for printing; every feature still works on the phone. Between 600 and 900 px (tablet), the phone layout gets two columns of cards.

### Fix 13 — Second tithe: holy days only, rolls over (decided)

**Rules (from her):** second tithe is spent only on holy days. The Feast of Tabernacles is the biggest, but Passover, Unleavened Bread, Pentecost, Trumpets, Atonement and the Last Great Day can use it too. Whatever's left at the end of the tithe year carries into the next year.

**Replace the Tithes bullets "Running totals," "Second tithe budget," "Feast expenses" and "Saved vs. budget" with:**

> - **Second tithe balance:** one running number that never resets: **Second tithe: $2,880**. Under it: "Carried from last year $310 · Saved this year $2,570 · Spent this year $0." Tap to see every entry and expense behind it.
> - **First tithe** keeps its "paid this tithe year" total, which does start over each tithe year.
> - **Spending it:** only holy days can be paid from second tithe. Every holy day on the calendar gets **+ Second tithe expense** (category → amount → Save). Ordinary events don't offer second tithe at all.
> - **Plan the year's holy days:** Tithes → **Plan** lists the year's holy days in order, each with a planned amount. The Feast splits further into categories (Lodging, Food, Entertainment, Gifts, Travel, Other, or her own), by dollars or percent. A line at the bottom shows **Not planned yet: $340**.
> - **Will I have enough?** The app projects her balance on each holy day: today's balance, plus paydays before that day × her usual second tithe (from `pay_schedule`), minus what she's planned for earlier holy days. The Feast line reads "About $3,240 by the Feast, after $120 planned for Passover and Pentecost." If the plan adds up to more than she'll have, it turns amber: "Your plan is $160 more than your second tithe will be." She can still save it, but it never shows as on track.
> - **At the Feast:** the main number is **Second tithe left: $612**, with each category's spent-of-planned underneath. **Add Feast expense** stays one-handed and works offline.
> - **Going over:** if an expense is more than what's left, she sees "This is $40 more than your second tithe left," and the extra $40 is recorded as **from my own money**, kept out of tithe totals. She can still save the whole expense in one step; the app never blocks it. Money → Spending by event shows it as "Feast 2027 · $40 from my own money."
> - **New tithe year:** her tithe year runs from the end of one Feast to the end of the next, using the COGWA festival calendar. The new year starts the day after the Last Great Day; for example, the 2026–27 tithe year began Sun, Oct 4, 2026 and ends Sat, Oct 23, 2027. So each year's second tithe builds up all year and the Feast at the end spends it. That morning the app shows "A new tithe year started. Your second tithe carried over: $310," and first tithe paid starts again at zero. Nothing is moved or lost; the carry-over is just the balance.
> - **Where the dates come from:** the start date isn't a fixed day of the year, because the Feast moves. It's read from the preloaded COGWA holy-day table (`holy_days`). For years past the end of the table, the app works out the date from the Hebrew calendar built into the browser (Tabernacles always matches it; only Pentecost differs), marks it "estimated," and asks you to confirm it when COGWA publishes that year's calendar.
> - **Expenses on the last days:** a Feast or Last Great Day expense always counts in the tithe year whose Feast it belongs to, even if she logs it a day or two later.
> - **Countdown tile:** "323 days to the Feast · $2,880 second tithe."

**Data model.**
- `tithe_entries`: date, take-home amount, first amount, second amount (no basis field: it's always take-home).
- `feast_budget` → `holy_day_plan` (year, holyDayId, category (Feast only, optional), amount or percent).
- `feast_expenses` → `second_tithe_expenses` (date, holyDayId, category, amount, overAmount, note, receipt photo key).
- **Second tithe balance** is computed, never stored: all second tithe entries − all second tithe expenses (minus overAmount), across every year. Carry-over is the balance on the last day of the previous tithe year.
- No `titheYearStart` setting: each tithe year is computed from `holy_days` as the day after one Last Great Day through the next Last Great Day. Second tithe expenses carry `holyDayId`, which ties late-logged Feast expenses to the right year.
- **Holy-day seed:** `holy_days` ships with every COGWA holy day for **5 years ahead** (2027 through 2031), plus the 2026 Last Great Day (Oct 3, 2026) so the current tithe year has its start date. Dates are copied from COGWA's published festival calendar (members.cogwa.org/calendars/festival-calendar), never calculated, and a unit test checks that Tabernacles in each year matches the Hebrew calendar.
- **Keeping 5 years ahead:** each year after the Feast, the helper's screen shows "Add the 2032 holy days from COGWA's calendar," so the table always runs 5 years ahead. Holy days are shared data, so one update covers every household.
- `event_budgets.paidFrom` drops the "second tithe" option; second tithe is reachable only through `second_tithe_expenses`.

### Fix 14 — Write the roadmap down

**Problem.** The roadmap and architecture diagrams didn't come through in the Markdown, and the text says both "nine phases" and "8 phases." This is rebuilt from the phase references in the doc. Adjust the order to match the original if it differs.

| Phase | Builds | Gate (she does it alone, on her phone) |
| --- | --- | --- |
| 0 — Foundations | Repo, Worker, Dexie, sync (Fix 5), encryption (Fix 4), householdId everywhere, storage persistence (Fix 16), unlock (passkey, check PRF on her Samsung), recovery sheet (Fix 1), restore and pairing (Fix 2, 16), test harness (Fix 15), data-use counter (Fix 4), /ops with migrations that apply by themselves | Opens Lifehack in Chrome with her fingerprint; you test the recovery sheet on a spare device; her phone meets the performance gate (Fix 4). **Done Nov 28.** |
| 1 — Today + Calendar | Today, Add flow, contacts and lookup tables, recurrence (Fix 10), month and week views, notes, Call/Text/Email, reminder queue (Fix 3), done/moved (Fix 9) | Adds a repeat doctor visit in ≤5 taps; gets the reminder push. **Done Nov 28:** Today, Calendar (month and week), Add with Who with?, repeats, done/moved/cancelled, reminder pushes, contacts with Call/Text/Email/Directions/portal (Fix 11c), and Fix 19 helper alerts. A repeat doctor visit is 5 taps. Helper edits wait for Phase 3. |
| 2 — Work | Week template picker, schedules A to J (1 to 10), overrides, timeline with tap and drag, sunset almanac, winter Fridays on her earliest schedule (Fix 11b), time off with accrual and Feast balance (Fix 25) | Sets a week, moves lunch with the buttons, answers the winter prompt, logs a day off and reads her balance by the Feast. **Done Nov 28:** weeks Sunday to Saturday, This week with Change per day, breaks on a bar she can tap or drag, the sunset almanac, time off with accrual, company holidays and the Feast balance (Fix 25). |
| 3 — Meds, health, pairing, helper | Meds, fills, refill reminders, print sheet; blood sugar and alerts; pairing (Fix 2), helper device, Help button, activity log | Logs a fill and a reading, prints her med list, pairs a second device over the phone with you. **Done Nov 28:** Health's 4-way toggle (Lab results and History wait for Phase 6), blood sugar with her doctor's range and alert numbers, medicines with run-out dates, Filled today and refill reminders ("A refill is coming up"), the printed list with allergies, the Help button pushing helper phones, helper phones that open Looking only with Make changes, and Settings → Activity. Re-keying when a device is removed (Fix 7) was done Nov 28 as Session 2 of [`REVIEW-FIX-ORDER.md`](REVIEW-FIX-ORDER.md): Remove makes a new key that the removed phone doesn't have. |
| 4 — Money | Accounts, bills with Paid/Due and next due date (Fix 8), Until my next paycheck, what's spoken for in the tithe calculator, payoff, which-card (bank balances moved to Phase 9) | Enters a paycheck and reads what's left after tithes and bills; marks a bill paid; picks a card for a planned purchase. **Done Nov 28:** bills and cards with Paid/Due and the next due date, a paycheck split across up to 3 accounts on their own days (Fix 8a), each account's bills until its money comes, It came, I got paid with both tithes and what's left, the payoff calculator worked month by month, and Best card for this. Bank balances are Phase 9. |
| 5 — Tithes + holy days | Calculator, second tithe balance with carry-over, holy-day plan and expenses (Fix 13), holy days on the calendar | Records a paycheck; logs a Feast expense one-handed. **Done Nov 28:** Tithes starts from what she has now (second tithe, and first tithe paid this tithe year); each recorded paycheck adds both tithes; the second tithe balance never resets and carries over the day after the Last Great Day, with a notice on Today; the holy-day plan with "about $X by then" from her last 3 paychecks and Not planned yet; the Feast plan by dollars or percent, with her own categories (Other always stays, and a removed category's spending moves to it); second tithe expenses one-handed from Tithes or any holy day on the calendar, with the part over her balance saved as from her own money; Second tithe left at the Feast; and the holy-day evening question (Fix 11). Receipt photos and Money → Spending by event come with Phase 6's event expenses. |
| 6 — Records + extras | Birthdays (year required, age worked out), medical history, visits, labs typed in, read from a photo or PDF, or kept to view, and compares, event expenses, Bible study, desserts | Prints a visit history; marks a chapter studied. **Done Nov 28:** More as tiles; birthdays with the age worked out and reminders; Bible study with one-tap next chapter and the Today bar; Health → History (doctors, past surgeries, visits filtered by doctor or kind, printed); lab results read on the phone from the portal's PDF or a photo, typed by panel, or kept, then by date, compared and printed; expenses with receipt photos on any calendar item and on second tithe expenses (stored locked in R2, `lifehack-photos`); Money → Spending by event; desserts. Opening Bible study and Desserts without unlocking (Fix 4's device key) is still to do. |
| 7 — Groceries + recipes | Stores and rules, list, AI deal search, recipe box. Full plan: [`GROCERIES-PLAN.md`](GROCERIES-PLAN.md) (her stores are Walmart, Publix, Food City and Aldi, no Kroger; deals from a weekly AI search of each store's ad on Claude Haiku 5.5, about $1–2 a month; her list never leaves her phones). | Builds a list grouped by store; checks items off in the store. **Built Nov 28 (pull request):** the list with quantities, notes, suggestions, Buy again, check-off with Got it and the next-morning clear; her stores with Anything / Deals only / BOGO only and the usual store; the weekly AI deal search on Claude Haiku 5.5 with a $5 monthly limit; the store lists with Fewer stops; the recipe box from a link, a photo or typed, with Add to my list; a dessert's recipe. |
| 7½ — Review fixes | The Nov 28 code review, in 5 sessions: changes never get lost (reload after sync, the edit clock, sync never stuck, the recovery sheet, two phones editing at once); removing a phone re-keys her information (Phase 3's open Fix 7); tidy-ups; the screens file split up; and the approved screen changes (prototype first; Coming up stays one row). Full order: [`REVIEW-FIX-ORDER.md`](REVIEW-FIX-ORDER.md). **Session 1 built Nov 28 (version 0.14.1), Session 2 Nov 28 (0.14.2), Session 3 Nov 29 (0.14.3), Session 4 Nov 29 (0.14.5), Session 5 Nov 29 (0.14.7). Done.** | A change made on one phone is never undone by another; a new recovery sheet can't be lost |
| 8 — Friends | Invites, household setup, export and delete, privacy note, compliance check (Fix 24) | One friend sets up her own household without you |
| 9 — Bank balances | Balances and last charge for every bank and card, checked every hour from 7 am to 11 pm through SimpleFIN Bridge, locked so only her phones can read them; Plaid or card alert emails only for banks SimpleFIN can't reach. Full plan: [`BANK-BALANCES-PLAN.md`](BANK-BALANCES-PLAN.md). Starts with a $1.50 test of her banks (its Step 0). **Moved before Phase 8 (Jen, Nov 29). Step 0 passed Nov 29 (13 logins; one store card didn't connect). Built Nov 29 (version 0.15.0): helpers don't see balances, "Looks paid" and "Looks like it came" by amount or statement name, Hide it. The card that didn't connect waits for Plaid or its alert emails. Version 0.17.0 (Nov 29): paycheck accounts on top, the rest by balance, labels (Savings, Not in use, her own) folded away, cards highest first with No balance folded, typed credit limits with a bar, and the second tithe account (Tithes says how much to move; a matching deposit marks it paid).** | Opens Money → Balances and reads each balance and last charge; taps Check now; knows what to do when one turns amber |
| 10 — Money as one picture + My Collection | Envelope history, checks not taken out yet, My money places, to spend until payday, My Collection with photos, tags and book scanning, paydays from the bank, transfers, Money at a glance. Full plans: [`MONEY-PROFILE-PLAN.md`](MONEY-PROFILE-PLAN.md) (its order covers both) and [`COLLECTION-PLAN.md`](COLLECTION-PLAN.md). **OK'd Nov 29; 10 sessions (session 3 split into 3a, 3b, 3c and 3d, Nov 29 and 30), the second being the tidier Money screen ([`MONEY-SCREEN-PLAN.md`](MONEY-SCREEN-PLAN.md)). All built Nov 30 (versions 0.20.0 to 0.30.0).** | Writes down a check and reads what's left to spend; searches her collection in a store with no signal |
| 11 — Bible study, deeper | Sermons, FI classes and her own study, each with its books or chapters and a note; the COGWA ministers and congregations list (city and state kept apart) with her own additions; a plan that drives Next up; merging earlier marks; changing anything; FI classes picked from FI's own list with everything filled in and checked before saving, and verse-level passages; several at once; the printed booklet by sections of the Bible. Full plan: [`BIBLE-STUDY-PLAN.md`](BIBLE-STUDY-PLAN.md). **Planned Nov 30 (Jen); 5 sessions, B1 to B5. B1 built Nov 30 (version 0.31.0); FI's instructors added 0.31.1; B2 and most of B3 (verses, FI's list, Plan the whole course) 0.32.0; B4 (several at once, each filled in from the one above, saved as she goes) 0.33.0; B5 (the printed booklet) 0.34.0; the last of B3 (FI's list now says …, Next: class 6) 0.35.0. All five sessions built.** | Records a sermon by typing its congregation and keeping the minister it fills in; marks the next planned class watched last Tuesday; prints Completed |
| 12 — Car and big purchases | **Car** and **Big purchases** as their own tiles on More; her car's details with its bills (insurance, tag) linked from Money; service history with receipts, the cost counted as an expense and taken out of an envelope; reminders by date on Today, the calendar and her phone, each able to become a shop appointment whose "Did it happen?" opens the service log; big purchases with store, price, model and serial, warranty and plans, photos and manual, and which card or envelope paid; a one-time note when a warranty is ending; keeping a purchase or a car service straight from a card charge, with a one-time offer at $300 or more. Full plan: [`CAR-AND-PURCHASES-PLAN.md`](CAR-AND-PURCHASES-PLAN.md). **Planned Nov 30 (Jen), questions answered Nov 30; moved ahead of Holy Days (Jen, Nov 30); 3 sessions, C1 to C3. C1 built Nov 30 (version 0.37.0): the Car tile and page (Coming up full width, then Service history, About this car, Bills and Expenses tiles, Jen, Nov 30), service with costs as expenses, reminders by date on Today, the calendar and her phone, and bills ticked from Money. C2 built Dec 1 (version 0.38.0): shop appointments from a reminder, and Big purchases with warranty endings. C3 built Dec 1 (version 0.48.0, shipped with Scan's movie and game lookup): a big purchase or car service kept straight from a card charge, Find it in my card charges, and the one-time offer on Today for charges of $300 or more. All three built.** | Logs an oil change with its receipt and sees when the next one is due; books the next one with the shop; adds her fridge with its serial number and warranty; keeps a new card purchase as a big purchase in one tap. |
| 13 — Holy Days | A Holy Days tile on More; the Feast trip: site (from COGWA's list, found each year by a Haiku search on the Worker), where she's staying, places to eat and things to do, friends going, shared costs with Jen and her sister (paid back, into second tithe or not), and past years. Full plan: [`HOLY-DAYS-PLAN.md`](HOLY-DAYS-PLAN.md). **Planned Nov 30 (Jen); after Car and big purchases (Jen, Nov 30); 3 sessions, H1 to H3. H1 built Dec 2 (version 0.49.0): the Holy Days tile, the Feast trip with a typed site, where she's staying, places to eat, things to do, friends going and past Feasts. Version 0.50.0 (Jen, Dec 2): places to eat and things to do get cuisine or category, adult and kid costs, two star ratings, menu items with the days they're served (found and sorted by them) and who ate what. H2 built Dec 2 (version 0.51.0): shared costs, Paid me back with the second tithe choice, and what others paid for her. Families F1 built Dec 2 (version 0.52.0): relationships, kid or adult, families on Contacts, and shared costs split by family or by people (Jen picked families next, Dec 2). Families F2 built Dec 2 (version 0.58.0): Going with a family's cost on places, families in Who ate what and Friends going, and the family on Birthdays. Feast money and Log Feast expense built Dec 3 (version 0.59.0, `TITHES-OVERVIEW-PLAN.md`): a Feast money tile and page with second tithe by account and envelope and the Feast plan's bars, Log Feast expense by place with How was it?, Paid for it on a stay, a day's budget and the Feast report. The Feast daily planner P1 built Dec 3 (version 0.60.0, `FEAST-PLANNER-PLAN.md`): the planner card and each day's page, meals and activities from her places, times and blocks, Log expense with Who paid?. P2 built Dec 3 (version 0.61.0): the Feast's services on a Services tile and on each day, times typed once, speakers from COGWA's list and a pasted list, Went, Watched online or Missed with sick tied to How I feel, Add the sermon to Bible study, and the night-before reminder. P3 built Dec 3 (version 0.62.0): the journal (a Journal tile and Log journal entry on the planner, several a day, with photos and what's already known), the plan to carry and the whole Feast print. The Feast budget, Offering and Donate built Dec 22 (version 0.70.0). Next: Sabbath and holy-day services all year (`SERVICES-PLAN.md` S1). Find places with AI and H3 are replaced by Feast Planner's catalog (Jen, Dec 22).** | Adds the hotel and splits it three ways; marks Jen paid back into her second tithe cash; picks her site from the year's list |
| 14 — Weight, How I feel, future work weeks (Mom asked Dec 1) | Weight tab with a line graph and goal; How I feel tab with face check-ins, symptoms, notes and a print; Work weeks up to 8 ahead. Plan: [`WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md`](WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md). **Built Dec 1 (version 0.42.0), checked side by side with the prototype.** | Logs a weigh-in and a check-in with a face, sets next week's schedule |
| 15 — Which card should I use? (Jen, Dec 1) | Rewards and store discounts per card; the pick by room, deal, the $200 cushion on the first payment, cost and when to buy. Plan: [`WHICH-CARD-PLAN.md`](WHICH-CARD-PLAN.md). **Built Dec 1 (version 0.43.0), checked side by side with the prototype. Payoff links to it; one store discount per card; a card with no paying account says so (Jen, Dec 1). The Haiku bill check is on hold.** Car C3 built Dec 1 (0.48.0); Holy Days H1 built Dec 2 (0.49.0), places to eat and things to do filled out (0.50.0), shared costs H2 (0.51.0); families F1 (0.52.0); next, families F2, Find places with AI and services (Jen, Dec 2). | Checks a $700 purchase and sees which card and why |
| 16 — Bible study, part 2 (Jen, Dec 12) | Knowledge checks after each FI class (10 questions, re-takeable), course quizzes (mid and end for courses over 15 classes), refresher reviews of any classes, quiz history and print, and quizzes on paper with a separate answer key; watching part of a class or sermon with a percentage; review time; every date on a chapter, book, class or sermon, and watch it again. Full plan: [`LEARNING-PLAN.md`](LEARNING-PLAN.md). **Planned Dec 12; Jen OK'd it Dec 12 with Claude's recommendations. 6 sessions, Q1 to Q3 then L1 to L3. Q1 built Dec 12 (version 0.64.0): knowledge checks, with Esther class 1's 27 questions. Q2 built Dec 12 (version 0.65.0): course quizzes and refresher reviews. Q3 built Dec 12 (version 0.66.0): print her quizzes (scores or whole quizzes), and do a quiz on paper with a blank quiz and its answer key printed separately. L1 built Dec 12 (version 0.67.0): watching part of a class or sermon, with Keep watching and its percentage. L2 built Dec 12 (version 0.68.0): review time, on the entry, Progress and the booklet. L3 built Dec 12 (version 0.69.0): every date on a chapter, book, class and sermon, and Watch it again. All built.** | Takes the Esther class 1 check after marking it watched; records she stopped at minute 27; logs 30 minutes writing in her Bible |
| Last — Install | Manifest, offline service worker with app updates (Fix 18), Add to Home screen, the new icon (Fix 16) | Opens Lifehack from the home screen icon, with no signal. **Moved before Phase 8 (Jen, Nov 29). Built Nov 29 (version 0.16.0): the whole app kept on her phone, Add to home screen on Today (once) and in Settings, and New version ready · Update on Today. The icon is Jen's picture (`docs/icon-original.png`), sized in `public/icons/`.** |

Passwords, if built, is an optional add-on after Phase 3.

Phase 9 (bank balances) was built before Phase 8 (Friends), at Jen's request (Nov 29). So was the install (Jen, Nov 29).

---

## C. Engineering and operations (new section: "Running it")

### Fix 15 — Tests for the math (Phase 0)

> Core is plain ES modules with no DOM, so it's tested with `node --test` and no build step. Required before each gate: sunset (NOAA formula against published times for her city, four dates a year), payoff and promo month-by-month, which-card ranking, refill run-out dates, recurrence occurrences (month ends, leap years, DST), the sync merge, and vault encrypt/decrypt round trips. A GitHub Action runs them on every push, and Pages deploys only when they pass.

### Fix 16 — Install at the end, and plan for "my phone forgot everything"

> - **Decided Nov 28: the install comes at the end of the build.** The manifest, offline service worker and **Add to Home screen** come after Phase 8. Until then Lifehack is a plain website in Chrome, so every refresh shows the latest version while it changes often. It still asks Chrome for persistent storage at every start. (An installed app gets persistent storage more reliably and is what Samsung's battery settings treat best, which is why it comes before she relies on it for years.)
> - Reminder pushes (Phase 1) need a service worker. That one only receives pushes and opens Lifehack when she taps one. It has no fetch handler and caches nothing, so it can't serve an old version.
> - **If Chrome's data is cleared,** the app opens to "This phone needs to be set up again" with two choices: **Approve from my other device** (pairing) or **Scan my recovery sheet**. Her data comes back from the server; only unsynced changes are lost.

### Fix 17 — Data versions and migrations (Phase 0)

> Every Dexie schema change is a numbered `db.version(n).upgrade()` step, and never edits a previous one. Encrypted records carry `v` (format version), so an older device that sees a newer format shows "Update the app" instead of misreading it.

### Fix 18 — App updates without a build step (with the install, at the end)

> `sw.js` holds a `VERSION` constant and the list of app files, and is regenerated by a small script before each commit. A new version installs in the background, and the app shows **"New version ready · Update"** at the top of Today. It never reloads by itself while she's in the middle of something.

### Fix 19 — Know when something breaks (Phase 1)

**Built (Nov 28):** devices report their app version when they sync; `worker/src/alerts.js` pushes the helper's phone (generic words, once per problem) when one of her phones hasn't synced in 48 hours or a reminder didn't reach it; her problems log (screen and error only) syncs encrypted to the helper's **Her phones** screen. Her reminders go to her phones only.

> - The helper's screen shows each of her devices with last sync, app version and reminder queue status.
> - If her phone hasn't synced in 48 hours, or a push fails to deliver, your phone gets a push.
> - Errors on her phone go into an on-device log that the helper can view (no data values, just the screen and the error).

### Fix 20 — Staging (deferred, Nov 28)

> **Deferred.** No separate staging database for now. Branch previews (`<branch>-lifehack.….workers.dev`) run the new code against the real database, so nobody sets up a household on a preview, and new database changes stay additive (they apply by themselves on the first request after a deploy, CLAUDE.md). Claude tests every change first on its local test server (`tools/dev-server.mjs`: app + Worker + in-memory database) and in the browser. Revisit before Phase 8 (friends): then every branch other than `main` gets its own D1 database (`lifehack-staging`) with sample data, set up through the dashboard.

### Fix 21 — Worker hardening (Phase 0, with recipe import in Phase 7)

> - Each device gets a token at pairing (random 256-bit, stored hashed in D1) and sends it on every request. The Worker checks the token's householdId against every row and R2 key it touches.
> - Per-device rate limits; CORS limited to the app's own origin; a strict Content-Security-Policy on Pages.
> - **Recipe import** fetches only http/https on ports 80 and 443, refuses private and link-local addresses, follows at most 3 redirects, and stops at 2 MB and 10 seconds.
> - Secrets (VAPID keys, AI keys, bank token key) live in Worker secrets, never in the repo.

### Fix 22 — Self-host the font (Phase 0)

> Atkinson Hyperlegible (SIL Open Font License) is vendored in `/vendor/fonts/` and cached by the service worker. Nothing loads from Google Fonts at runtime.

### Fix 23 — Honest AI cost line

**Replace the grocery AI row in the costs table:**

> | Weekly deal search | Claude with its web search tool, once a week per store, without her list (Workers AI has no web search) | Checked Nov 28: $10 per 1,000 searches plus tokens, so about $0.06–$0.11 per store per week on Claude Haiku 5.5 (Jen: not Opus), about $1–2 a month for her 4 stores; about $3.50–4.50 on Sonnet 5.5 if Haiku misses too many | Cached per store per ad week; monthly limit, $5 by default (`GROCERIES-PLAN.md`) |

---

## D. UX: make the prototype match its own rules

| Rule 4 says | Prototype has | Change |
| --- | --- | --- |
| 56 px targets | `.chip` 48 px, `.link` 44 px, `.act` 48 px | All 56 px minimum, 64 px for the main button |
| 18 px base text | Nav labels 13 px, `.lbl` 14 px, dates 15 px, hints 14 px | 16 px minimum anywhere, 18 px for anything she reads to act on |
| Text scales | Everything in px | Use rem with an 18 px root so Samsung's font size setting applies; test at the largest font and display size |

Also:
- **Winter Friday prompt:** offer her earliest schedule (Fix 11b), and compare the **stop time** (sunset − buffer), not sunset, with her end time, in the prototype's Desktop card as well as the code. Per the spec, it should have asked in early November for a 5:00 end.
- **Help button:** make it work in the next prototype round, even if it only shows "Jen will get a message: Mom asked for help on Today." It's the button she most needs to trust.
- **Name:** "Lifehack" everywhere: lock screen ("Lifehack is locked"), home screen icon, manifest `name` and `short_name`, page titles, print headers and push notifications.

---

## E. Scope, continuity and compliance

### Fix 24 — Add to "Risks, pushback and open questions"

> 8. **Too many modules for one person to build.** Phases 0–2 plus Meds and Bills are the version that changes her day. If she isn't using those every day, stop and fix them before building more.
> 9. **Everything depends on Jen.** Write a one-page "if Jen isn't available" note: who has the Cloudflare and GitHub logins (in a shared password manager), when the domain renews, and a second helper. Once a year, the app prints an **emergency binder**: med list, history, allergies, contacts, accounts (no full numbers) and bills, readable without the app.
> 10. **Friends make it a health-data service.** Once anyone outside the family uses it, the FTC Health Breach Notification Rule for personal health record apps, and state laws such as Washington's My Health My Data Act, may apply. Get that checked before the first invite.
> 11. **Scams.** Any app that holds her balances and can be paired by reading a code aloud will attract scammers. Keep the pairing warning (Fix 2) and the helper delay, and tell her plainly: Jen will never ask her for a code without telling her why first.

### Additions to Open questions

- [x] No reminders to take doses
- [x] Bills: all marked paid by hand, no autopay, no bill reminders; next due date and Paid/Due status; bills against time to her next paycheck, shown with each paycheck (Fix 8)
- [x] Tithe on take-home pay, as she enters it
- [x] Pay schedule: picked in setup (how often, plus last paycheck date or days of the month)
- [x] Doctors: specialty, office, address and portal links on every doctor record (Fix 11c)
- [ ] Which lab tests does she get regularly? (Not sure yet; ask after her next blood work.)
- [x] Winter Fridays: use the earliest of her preset schedules, so there are no separate Winter Friday hours (Fix 11b)
- [x] Feast travel: sunset is only for work, which she doesn't do that week, so sunset always uses home (Fix 11)
- [x] Jen's phone is also a Samsung Android: the Help button and helper alerts use the same Chrome Web Push as hers. Install Lifehack from Chrome on both phones and turn off battery optimization for Chrome on both.
- [x] Tithe year: starts at the end of the Feast of Tabernacles, from the COGWA calendar (Fix 13)
- [x] Tithe year starts the day after the Last Great Day
- [x] COGWA holy days preloaded 5 years ahead (2027–2031), topped up yearly
- [ ] Which low-cost Android phone will be the performance test phone (Fix 4)? Her Galaxy S26 FE passed with room to spare (Nov 28: Today 1 ms, PIN 66 ms, PRF works). Suggest testing a low-cost phone before Phase 8 (friends).
- [ ] Voice (Alexa) for hearing and adding schedule items: research after Phase 1 (see Ideas to research)
- [ ] Email through Resend for invites, device links and backup alerts: decide by Phase 3 (see Ideas to research)
- [x] Spending past her second tithe: the extra is recorded as her own money (Fix 13)
- [x] Encryption: encrypt everything, kept fast and light on a low-cost phone (Fix 4)
- [x] PIN: stays on the phone (Fix 6)
- [x] Second tithe: rolls over each year and pays for any holy day (Fix 13)
- [x] App name: Lifehack

### Ideas to research (added Nov 28)

**Voice, especially Alexa: hear the schedule and add to it.**
- *How an Alexa skill works:* Alexa sends what she says to a web address of ours (the Worker) and reads back whatever text we return. Her Amazon account is linked to her Lifehack household once, through account linking (OAuth).
- *Adding by voice works with encryption.* ("Alexa, tell Lifehack: doctor Tuesday at 2.") The Worker can lock the item with a household public key it can't unlock itself. It sits in an inbox until her phone pulls it, decrypts it and files it on the calendar. The Worker never keeps a readable copy.
- *Reading the schedule aloud does not.* ("Alexa, what's my day?") The Worker would need a readable copy of whatever Alexa can say. That means choosing an opt-in "voice can read this" slice: for example, calendar titles and times only, never Health, Money or Tithes. The Worker could read that slice. Amazon also keeps voice recordings unless she turns that off.
- *Other options to compare:* Google Assistant and Gemini on her Samsung, and Android app shortcuts once Lifehack is installed. A web app gets fewer voice hooks than a native app.
- *When:* after Phase 1, since the calendar has to exist first. Research the Alexa Skills Kit's account linking, Amazon's certification rules for health-related skills, and whether an Echo Show's screen helps her more than spoken answers.

**Email with Resend (magic links and alerts).**
- *What email can't do here:* an emailed sign-in link can't open her data. The household key exists only on her devices and the recovery sheet, so a magic link can't replace the PIN, fingerprint or sheet.
- *Where it could help:*
  1. Sending the first setup link (the invite) by email instead of a text.
  2. Sending an "add a device" link to Jen's own email address, so nobody reads a code aloud (fewer scam openings, Fix 2, 24).
  3. Backup alerts when push fails: new device added, phone hasn't synced in 48 hours (Fix 19).
  4. Friend invites in Phase 8.
- *Costs:* the server would hold email addresses, which is new personal data (list it in the privacy note). Resend needs an API key, kept as a Worker secret. It also needs a sending domain we own, so the custom-domain decision comes first.
- *When:* not needed for Phase 0–1. Decide by Phase 3 (helper alerts) or Phase 8 (friends).

### Changelog entry

| Date | Version | Change |
| --- | --- | --- |
| 2026-12-01 | 0.40.0 | Card payments: Mark paid asks How much did you pay? (Minimum, What you planned, All you owe); a payment her card's own bank account shows that she didn't mark is logged by itself, matched to hers when she did, shown as from your bank (Jen) |
| 2026-12-01 | 0.39.0 | Balances are posted less every pending charge everywhere (My money places shows the split too); 30 days of charges kept, every pending one; a statement name matches by its words; Pick it from your bank charges on the bill and card forms; Find it on Money for a bill paid online the bank doesn't show yet; Balances lists 15 charges, then Show all (Jen) |
| 2026-12-01 | 0.38.2 | Fix: Money at a glance sometimes left out In the bank, Owed on cards and To spend until payday. Money now asks for her bank's latest check itself, instead of only when the glance was empty, so they show on a fresh start without opening Balances first (Jen) |
| 2026-12-01 | 0.38.1 | Contacts in buckets by kind: People first, then Doctors and offices, Pharmacies and Businesses, A to Z in each (Jen) |
| 2026-12-01 | 0.38.0 | Car and big purchases, session C2: Make an appointment from a car reminder (Booked; Did it happen? opens Log service filled in; Is this for your car?), and More → Big purchases (Add → Big purchase) with warranties, plans, photos, the manual, its own search, the price as an expense when new, and a one-time note a month before a warranty ends |
| 2026-11-30 | 0.37.0 | Car, session C1: More → Car, her car's details, Log service (also Add → Car service) with the cost as an expense out of an envelope, reminders by date on Today, the calendar and her phone, bills ticked from Money, Expenses, Sold or gone |
| 2026-11-28 | 0.13.0 | Phase 6 done: More as tiles, birthdays (age worked out), Bible study, medical history and visits with printing, lab results (read from a PDF or photo on the phone, typed, or kept; compared; printed), expenses with receipt photos, Spending by event, and desserts |
| 2026-11-28 | 0.12.0 | Phase 5 done: Tithes with the second tithe balance and carry-over, the holy-day plan with Feast categories by dollars or percent (her own categories too), second tithe expenses with "from my own money", holy days on the calendar, and the holy-day evening question (Fix 11) |
| 2026-11-28 | 0.11.0 | Phase 4 done: bills and cards with Paid/Due and next due dates, a paycheck split across accounts on their own days (Fix 8a), It came, I got paid with both tithes and what's left, the payoff calculator month by month, and Best card for this |
| 2026-11-28 | 0.10.0 | Phase 3 done: blood sugar, medicines with refill reminders and the printed list, the Help button, helper edits and the activity list |
| 2026-11-28 | 0.9.3 | Phase 2 done: weeks start Sunday; a day changed by hand; breaks on a bar she can drag; sunset almanac; time off with accrual, company holidays, the Feast balance, and taken days folded away (Fix 25); COGWA holy days 2026–2028 |
| 2026-11-28 | 0.9.2 | Phase 1 done: contacts with Call/Text/Email/Directions and portal links (Fix 11c), Who with? on Add, the week view, helper alerts and the helper's Her phones screen (Fix 19) |
| 2026-11-28 | 0.9.1 | Home-screen install moves to the end of the build; staging deferred; work schedules start with A and go up to 10; time off with accrual and Feast balance planned (Fix 25); data-use counter built, Phase 0 done |
| 2026-11-27 | 0.9 | Review fixes: stable recovery key; key-bound pairing codes with scam warnings; a reminder queue that hides vault details; everything encrypted on the device, with performance and data-use rules for low-cost phones; PIN stays on the phone; clock-safe sync; bills marked paid by hand with next due date, Paid/Due status, bills until the next paycheck and what's spoken for with each paycheck; no dose or bill reminders; event status; one recurrence model; sunset from home only, with her time zone; winter Fridays use her earliest preset schedule; desktop layout; second tithe as a running balance that rolls over and pays for any holy day, with a holy-day plan and projection; written roadmap; testing, migrations, updates, staging, monitoring and Worker hardening; app named Lifehack; prototype size fixes; continuity and compliance risks |
