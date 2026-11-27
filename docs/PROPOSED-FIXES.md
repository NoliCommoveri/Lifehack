# Proposed fixes — Mom's Life Scheduler v0.8 → v0.9

Each fix gives the problem, the proposed replacement text or spec, the data model changes, and the phase it belongs in. Items marked **Decision** need your call before they can go into the doc. Everything else can be pasted in as written.

---

## A. Security and sync (do before Phase 0 ends)

### Fix 1 — Recovery key that survives a re-key

**Problem.** The recovery sheet prints the vault key. Removing a device rotates the vault key, so every printed sheet silently stops working.

**Replace "Recovery sheet" with:**

> **Recovery sheet.** At setup the app makes a separate random 256-bit **recovery key**. It never changes. The server stores the vault key wrapped with the recovery key, alongside the per-device wraps. The printed sheet holds the recovery key and the household ID as a QR code, plus the same key as 12 groups of 4 characters in case the QR won't scan. Whenever the vault key rotates, the app re-wraps the new key for the recovery key too, so the old sheet keeps working. **Settings → Recovery → Test my sheet** scans it and confirms it still opens the vault, without changing anything. Printing a new sheet makes a new recovery key and makes the old sheet stop working; the app says so before it prints.

**Data model.** `vault_keys` (Worker: householdId, wrappedFor = deviceId | "recovery", wrappedKey, keyVersion).

### Fix 2 — Pairing that proves the key, and resists phone scams

**Problem.** A random code only proves both screens reach the same server. Reading codes aloud is also how scams on older people work.

**Replace "Pairing a device" steps with:**

> 1. On the new device, tap **Add this device**. It makes its key pair and sends its public key to the Worker.
> 2. On a paired device, tap **Approve a device**. It downloads the new public key.
> 3. Both screens show a 6-digit code **computed from the new device's public key** (first 20 bits of SHA-256(publicKey ‖ householdId), shown as 6 digits). If a tampered server swapped the key, the codes won't match.
> 4. The approve screen names the device ("Samsung Galaxy Tab, Chrome") and says: **"Only tap Yes if this is your own device, or Ray asked you to just now. Never for someone who called you."**
> 5. On Yes, the paired device wraps the vault key for the new device.
>
> **Every pairing sends a push to all helpers and her other devices:** "A new device was added to Mom's account." A new **helper** device can see Calendar right away, but the vault opens for it only after 24 hours, and she can cancel during that time from Settings → Devices.

### Fix 3 — Reminders without vault details on the server

**Problem.** Refill, bill and tithe reminders are vault data, but the Worker sends the pushes, and the plan doesn't say where the times live. "2 hours before" also can't come from a daily sweep.

**Add to Architecture → Scheduled jobs:**

> **Reminder queue.** The phone works out every upcoming reminder (appointments, refills, bills, birthdays) for the next 30 days and uploads a list of `{fireAt (UTC), text, tag}` entries, replacing the previous list. Text for vault items is generic ("A bill is due tomorrow"). The Worker never learns which bill or drug. A cron job every **5 minutes** sends whatever is due. If a phone hasn't uploaded in 7 days, the queue keeps working from the last list, and the helper gets a stale-sync alert (Fix 19).

**Data model.** `reminder_queue` (Worker: householdId, fireAt, text, tag, sent). Remove "daily reminder sweep" from the parts table; make it "Reminder sender, every 5 minutes."

### Fix 4 — Stop leaking appointment and contact details (**Decision**)

**Problem.** D1 holds readable doctor names, reasons, notes, birthdays and other people's phone numbers. That contradicts the overview, and the two-tier rule ("a note's tier follows its target") is a source of bugs.

**Option A (recommended): encrypt every user record.** Keep record-by-record sync, but each record's body is AES-GCM encrypted with the vault key. D1 sees only `{id, householdId, table, seq, updatedAt, deleted, ciphertext}`. The Worker keeps plaintext only for shared data (holy days, deals cache, recipe imports) and the reminder queue (Fix 3). The "Private vault" as a separate whole-file package goes away, and so does the tier column in every table. Server-side features don't need the data: reminders come from the queue, and deal matching runs on the phone against the shared deals cache.

**Option B (smaller change): move the sensitive fields.** Events keep type, start, end and repeat in the cloud. contactId, reasonId and notes move to the vault. Contacts and birthdays move to the vault.

**Text to replace the overview's privacy sentence (with Option A):**

> The Worker stores her records but can't read them. Everything she enters is encrypted on her device before it syncs. The Worker can read only shared data (holy days and store deals) and the generic text of upcoming reminders.

### Fix 5 — Conflict ordering that doesn't trust the phone's clock

**Replace the "Cloud sync" bullets with:**

> - Every record carries `id` (UUID), `hlc` (hybrid logical clock: wall time + counter + deviceId), and `deleted`.
> - Push changes, then pull everything with a server `seq` above the device's cursor.
> - When the same record changes on two devices, the higher `hlc` wins. An HLC stays ordered even if one phone's clock is minutes off.
> - Tombstones stay 90 days. A device whose cursor is older than the oldest kept tombstone does a **full resync**: it downloads every live record and drops anything local the server doesn't have, after first uploading local changes newer than its cursor.
> - Upload on `visibilitychange` (app hidden), not only after a 10-second wait, so a change isn't stuck if Android closes the tab.

### Fix 6 — PIN that can't be cracked offline (**Decision**)

**Problem.** 10⁶ PINs through PBKDF2 can be tried offline in seconds. The 5-try lockout exists only in the UI.

**Option A (recommended): server-assisted PIN.** The PIN unlock key = HKDF(PBKDF2(PIN), serverShare). The Worker holds `serverShare` per device and releases it only to a valid device token, at most 5 tries per hour and 10 total before it's deleted. Copied phone storage is then useless without the Worker. Cost: no PIN unlock offline; fingerprint (PRF) still works offline.

**Option B: keep the local PIN** and say plainly in the doc that it only protects against a casual person holding the phone, not against someone who copies its storage.

### Fix 7 — Say honestly what the helper can do

**Replace the support door's "She can see it" bullet with:**

> - **What she can see:** Settings → Devices shows your phone and when it last synced. Settings → Activity lists every change the helper made, marked "by Ray." Viewing can't be logged reliably once data is on your phone, so the list shows changes only.
> - **What "read-only" means:** the helper opens in view mode so you don't change things by accident. It's a safety catch, not a lock: a helper device holds the key. Only pair a helper you'd trust with her checkbook.
> - **Removing the helper** re-keys the vault (Fix 1), so the helper can't read anything she adds afterwards.

---

## B. Data model and spec gaps

### Fix 8 — Regular bills and a "Paid" state

**Problem.** Today and the prototype show "Electric due $118" and "Water due," but there's no table for non-card bills, and nothing can be marked paid, so a paid bill stays on Today.

**Add to Money:**

> - **Bills:** Money → Bills lists every regular bill: payee, usual amount (or "varies"), due rule (day of month, or every N months), autopay yes/no, and the account it's paid from. Card payments show up here automatically from each card's due day.
> - **Paid:** each due bill on Today has a **Paid** button. One tap marks this cycle paid, with an undo. Paid bills drop off Today. Autopay bills show as "Autopay · Dec 4" and mark themselves paid on the due date.
> - Bills due, the which-card ranking and pay-week totals all use the unpaid amounts.

**Data model.**

| Table | Key fields |
| --- | --- |
| bills | payeeContactId, name, amount, amountVaries, dueRule (recurrence, Fix 10), autopay, fromAccountId, active |
| bill_payments | billId or accountId, cycleDate, paidOn, amount |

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

### Fix 11 — Sunset and time zone follow where she is

**Add to Work schedule → Friday sunset, and to Settings:**

> - Settings holds `homeLat`, `homeLng` and `timeZone` (IANA, such as "America/Chicago"), set from the phone at setup.
> - Any event can carry its own location. During an event that has a location, such as the Feast, sunset for Fridays and holy days is worked out for that place. Today shows "Sunset here (Branson) 6:31."
> - **I'm traveling** in Settings uses the phone's current location for sunset until she turns it off. It asks permission once and never tracks in the background.
> - Server-side reminders (Fix 3) are already in UTC, worked out on the phone in her time zone.

### Fix 12 — Desktop layout

**Add under Module specs:**

> **Desktop (wider than 900 px):** a left sidebar with every switched-on module replaces the bottom menu. Today becomes a two-column dashboard (work timeline across the top, then Coming up, Bills by pay week, Tithes, Blood sugar, Refills and Shopping). Each card is the same component as on the phone, just laid out side by side. Desktop is mainly for the helper and for printing; every feature still works on the phone. Between 600 and 900 px (tablet), the phone layout gets two columns of cards.

### Fix 13 — Feast budget is limited to second tithe

**Replace the Tithes bullets "Second tithe budget," "Feast expenses" and "Saved vs. budget" with:**

> - **Feast money:** what she can spend at the Feast is her second tithe, nothing else. The Tithes screen shows **Saved $2,880 · about $3,240 by the Feast**. The projection is paydays left before the Feast × her usual second tithe, from `pay_schedule`.
> - **Plan the Feast:** she splits her Feast money across categories (Lodging, Food, Entertainment, Gifts, Travel, Other, or her own), by dollars or by percent, and a line shows **Not planned yet: $340**. If the plan adds up to more than she'll have, the total turns amber: "Your plan is $160 more than your second tithe." Nothing stops her saving it, but it never shows as on track.
> - **Feast expenses:** **Add Feast expense** → category → amount → Save. Every Feast expense comes out of second tithe. The Feast event has no "paid from" choice.
> - **At the Feast:** the main number is **Second tithe left: $612**, with each category's spent-of-planned underneath.
> - **Going over:** if an expense is more than what's left, she sees "This is $40 more than your second tithe left," and the extra $40 is recorded as **from my own money**, kept separate from tithe totals.
> - **After the Feast:** leftover second tithe follows her setting (see the open questions: carry into next year, or record where it went).
> - **Countdown tile:** "323 days to the Feast · $2,880 saved."

**Data model.**
- `feast_budget` → `feast_plan` (vault: year, category, amount or percent).
- `feast_expenses` gains `overAmount` (the part paid from her own money).
- Add a computed second tithe balance: second tithe entries − Feast expenses (excluding overAmount), per tithe year.
- `event_budgets.paidFrom` can't be "second tithe" for any event except the Feast (and other holy days, if she says so).

### Fix 14 — Write the roadmap down

**Problem.** The roadmap and architecture diagrams didn't come through in the Markdown, and the text says both "nine phases" and "8 phases." This is rebuilt from the phase references in the doc. Adjust the order to match the original if it differs.

| Phase | Builds | Gate (she does it alone, on her phone) |
| --- | --- | --- |
| 0 — Foundations | Repo, Pages + Worker, Dexie, sync (Fix 5), encryption (Fix 4), householdId everywhere, **installed PWA + storage persistence (Fix 16)**, unlock (passkey, check PRF on her Samsung), recovery sheet (Fix 1), test harness (Fix 21) | Opens the app from the home screen icon with her fingerprint; you test the recovery sheet on a spare device |
| 1 — Today + Calendar | Today, Add flow, contacts and lookup tables, recurrence (Fix 10), month and week views, notes, Call/Text/Email, reminder queue (Fix 3), done/moved (Fix 9) | Adds a repeat doctor visit in ≤5 taps; gets the reminder push |
| 2 — Work | Week template picker, overrides, timeline with tap and drag, sunset cutoff, almanac, Winter Friday prompt | Sets a week, moves lunch with the buttons, answers the winter prompt |
| 3 — Meds, health, pairing, helper | Meds, fills, refill reminders, print sheet; blood sugar and alerts; pairing (Fix 2), helper device, Help button, activity log | Logs a fill and a reading, prints her med list, pairs a second device over the phone with you |
| 4 — Money | Accounts, bills and Paid (Fix 8), bills by pay week, payoff, which-card; optional bank sync at the end | Marks a bill paid; picks a card for a planned purchase |
| 5 — Tithes + holy days | Calculator, totals, Feast plan and expenses (Fix 13), holy days on the calendar | Records a paycheck; logs a Feast expense one-handed |
| 6 — Records + extras | Birthdays, medical history, visits, labs and compares, event expenses, Bible study, desserts | Prints a visit history; marks a chapter studied |
| 7 — Groceries + recipes | Stores and rules, list, Kroger API, AI deal search, recipe box | Builds a list grouped by store |
| 8 — Friends | Invites, household setup, export and delete, privacy note, compliance check (Fix 24) | One friend sets up her own household without you |

Passwords, if built, is an optional add-on after Phase 3.

---

## C. Engineering and operations (new section: "Running it")

### Fix 15 — Tests for the math (Phase 0)

> Core is plain ES modules with no DOM, so it's tested with `node --test` and no build step. Required before each gate: sunset (NOAA formula against published times for her city, four dates a year), payoff and promo month-by-month, which-card ranking, refill run-out dates, recurrence occurrences (month ends, leap years, DST), the sync merge, and vault encrypt/decrypt round trips. A GitHub Action runs them on every push, and Pages deploys only when they pass.

### Fix 16 — Install early, and plan for "my phone forgot everything" (Phase 0)

> - The manifest, service worker and **Add to Home screen** come in Phase 0, not the last phase. An installed app gets persistent storage more reliably, survives lost tabs, and is what Samsung's battery settings treat best.
> - **If Chrome's data is cleared,** the app opens to "This phone needs to be set up again" with two choices: **Approve from my other device** (pairing) or **Scan my recovery sheet**. Her data comes back from the server; only unsynced changes are lost.

### Fix 17 — Data versions and migrations (Phase 0)

> Every Dexie schema change is a numbered `db.version(n).upgrade()` step, and never edits a previous one. Encrypted records carry `v` (format version), so an older device that sees a newer format shows "Update the app" instead of misreading it.

### Fix 18 — App updates without a build step (Phase 0)

> `sw.js` holds a `VERSION` constant and the list of app files, and is regenerated by a small script before each commit. A new version installs in the background, and the app shows **"New version ready · Update"** at the top of Today. It never reloads by itself while she's in the middle of something.

### Fix 19 — Know when something breaks (Phase 1)

> - The helper's screen shows each of her devices with last sync, app version and reminder queue status.
> - If her phone hasn't synced in 48 hours, or a push fails to deliver, your phone gets a push.
> - Errors on her phone go into an on-device log that the helper can view (no data values, just the screen and the error).

### Fix 20 — Staging (Phase 0)

> Every branch other than `main` deploys to a Pages preview with its own Worker and D1 database (`staging`), using sample data. Her real household exists only in production.

### Fix 21 — Worker hardening (Phase 0, with recipe import in Phase 7)

> - Each device gets a token at pairing (random 256-bit, stored hashed in D1) and sends it on every request. The Worker checks the token's householdId against every row and R2 key it touches.
> - Per-device rate limits; CORS limited to the app's own origin; a strict Content-Security-Policy on Pages.
> - **Recipe import** fetches only http/https on ports 80 and 443, refuses private and link-local addresses, follows at most 3 redirects, and stops at 2 MB and 10 seconds.
> - Secrets (VAPID keys, AI keys, bank token key) live in Worker secrets, never in the repo.

### Fix 22 — Self-host the font (Phase 0)

> Atkinson Hyperlegible (SIL Open Font License) is vendored in `/vendor/fonts/` and cached by the service worker. Nothing loads from Google Fonts at runtime.

### Fix 23 — Honest AI cost line

**Replace the grocery AI row in the costs table:**

> | Weekly deal search | A paid API model with a web search tool (Workers AI has none) | About $0.50–$2 a month for 2–3 stores, my estimate; check current per-search and token pricing before Phase 7 | Cached per store per ad week; daily cap |

---

## D. UX: make the prototype match its own rules

| Rule 4 says | Prototype has | Change |
| --- | --- | --- |
| 56 px targets | `.chip` 48 px, `.link` 44 px, `.act` 48 px | All 56 px minimum, 64 px for the main button |
| 18 px base text | Nav labels 13 px, `.lbl` 14 px, dates 15 px, hints 14 px | 16 px minimum anywhere, 18 px for anything she reads to act on |
| Text scales | Everything in px | Use rem with an 18 px root so Samsung's font size setting applies; test at the largest font and display size |

Also:
- **Winter Friday prompt:** compare the **cutoff** (sunset − buffer), not sunset, with her end time, in the prototype's Desktop card as well as the code. Per the spec, it should have asked in early November for a 5:00 end.
- **Help button:** make it work in the next prototype round, even if it only shows "Ray will get a message: Mom asked for help on Today." It's the button she most needs to trust.
- **Name:** pick one, "My Days" (the prototype) or "Life Scheduler" (the doc), and use it on the lock screen, icon and print headers.

---

## E. Scope, continuity and compliance

### Fix 24 — Add to "Risks, pushback and open questions"

> 8. **Too many modules for one person to build.** Phases 0–2 plus Meds and Bills are the version that changes her day. If she isn't using those every day, stop and fix them before building more.
> 9. **Everything depends on Ray.** Write a one-page "if Ray isn't available" note: who has the Cloudflare and GitHub logins (in a shared password manager), when the domain renews, and a second helper. Once a year, the app prints an **emergency binder**: med list, history, allergies, contacts, accounts (no full numbers) and bills, readable without the app.
> 10. **Friends make it a health-data service.** Once anyone outside the family uses it, the FTC Health Breach Notification Rule for personal health record apps, and state laws such as Washington's My Health My Data Act, may apply. Get that checked before the first invite, alongside the Kroger API terms.
> 11. **Scams.** Any app that holds her balances and can be paired by reading a code aloud will attract scammers. Keep the pairing warning (Fix 2) and the helper delay, and tell her plainly: Ray will never ask her for a code he didn't just tell her he needs.

### Additions to Open questions

- [ ] Does she need reminders to **take** doses, or only to refill?
- [ ] Which bills are on autopay, and which does she pay by hand?
- [ ] Does she travel for the Feast every year, and to where (Fix 11)?
- [ ] Is your phone an iPhone? Web Push on iOS works only for an installed PWA, which affects the Help button.
- [ ] Can second tithe also pay for other holy days (a Passover or Pentecost meal), or only the Feast of Tabernacles?
- [ ] What happens to second tithe left over after the Feast: carried into next year, or given or recorded elsewhere?
- [ ] If she spends past her second tithe, should the app record the extra as her own money (Fix 13's default), or not let her log it?
- [ ] Fix 4: encrypt everything (A) or move only the sensitive fields (B)?
- [ ] Fix 6: server-assisted PIN (A) or a local-only PIN with the stated limits (B)?
- [ ] App name: "My Days" or "Life Scheduler"?

### Changelog entry

| Date | Version | Change |
| --- | --- | --- |
| 2026-11-27 | 0.9 | Review fixes: stable recovery key; key-bound pairing codes with scam warnings; a reminder queue that hides vault details; record-level encryption (proposed); clock-safe sync; bills with a Paid state; event status; one recurrence model; sunset by location; desktop layout; Feast budget limited to second tithe; written roadmap; testing, migrations, updates, staging, monitoring and Worker hardening; prototype size fixes; continuity and compliance risks |
