# Code review: the order to fix things (Nov 28, 2026)

From the code review of Nov 28 (version 0.14.0, after Phase 7). Five short sessions, done in order, **before Phase 8 (Friends)**. Each one ends in a pull request that Jen merges on github.com. Nothing here needs a command, a dashboard step or a database change from Jen.

Jen approved every screen change the review suggested. **Coming up on Today stays folded into one row** ("5 items over the next seven days"); it is not expanded. Two small setup changes found while checking (step 27) were OK'd on Nov 29.

Before Session 1, Jen answers one question: **has her real setup happened on her phone yet?** The answer decides steps 9 and 20. **Answered Nov 29 (Session 3): yes, it's done.** So her household was set up before the lock-only sheet key existed: the first Remove asks her to scan the sheet once, unless she taps **Test my recovery sheet** once beforehand (step 9). **Dec 1:** that check hadn't been done and Lifehack was on several phones by then (nothing at risk: syncing and restoring don't need it). Version 0.45.1 makes Today on her phones ask for it once, and lets the test read a sheet saved as a file on the phone, since hers was saved, not printed.

Every finding from the review is listed at the end with the step that covers it.

---

## Session 1: changes never get lost (most important)

**Built Nov 28 (version 0.14.1).** Tests: `tests/sync.test.js` (two phones syncing through the real Worker code, steps 1–3 and 7), `tests/merge.test.js` and `tests/session1.test.js` (steps 1 and 3–6). Each fails on the code before this session, except two that check old behaviour still works (a turned-down edit already in the pull, and settings saved as one record by an earlier version). How it was done:
- Step 1: one list of sections in `app.js` (`SECTIONS`; since Session 4, the router's list of section files), loaded at unlock and after every sync that brings changes; only one sync runs at a time, in the app and in `store.sync`.
- Step 2: `store.openSession` starts the clock after the newest edit on the phone. The Worker's sync answer lists the version it kept for each change it turned down (`rejected`), and the phone keeps that version.
- Step 3: batches of up to 1.5 MB or 500 changes. A record over 64 KB, or one the Worker refuses (`refused`), stays on the phone, set aside; a pulled record that won't open is kept locked under its own table (`_held`) and tried again each sync (Session 2 relies on this). What's set aside goes in the phone's problems record and shows on the helper's **Her phones** as **Not syncing from this phone**. The Worker refuses a bad change on its own instead of failing the whole request.
- Step 4: the new sheet is kept on the phone, locked with the household key, before it's uploaded, and shown at the next unlock if the server has it. The sheet from first setup is kept the same way, and setup goes on to the pay schedule once she taps the button. The sheet also says "If you close Lifehack before printing, this sheet shows again the next time you open it" (in the prototype too).
- Step 5: the lab draft remembers the kept report's file; it's removed only after Save.
- Step 6: a sync never redraws a screen while she's typing in a box on it (`core/redraw.js`).
- Step 7: bills, cards and the work setup send the version they were changed from (`base`); the Worker keeps a change only if that's still the stored one, else sends back the one it kept, and the phone merges the two (`core/merge.js`: payments from both, the later next due date, whatever only one side changed) and sends it again. Each setting is its own record (`settings-p-pay`, …); the old single record still opens underneath, and each setting moves out of it the first time it changes. No database change.

She sees no difference, except step 4. Each step gets a test that fails before the fix and passes after it.

1. **Her open phone stops saving old information over newer changes.** After a sync brings in changes, the app reloads every section: settings, Money, Tithes and Food as well as the ones it reloads today. One list of sections, so a new one can't be left out. Only one sync runs at a time.
   *Why:* today a change Jen makes (her pay schedule, a bill marked paid on her other phone, the store rules) is quietly undone the next time Mom saves something on a phone that was already open. Her reminder list is rebuilt from what's on the phone, so it also stops going out of date. (`public/js/app.js` `syncNow`)
2. **An edit is never dropped without a word.** The phone's edit clock starts from the newest edit already on the phone, not from zero. The server sends back the winning version of any edit it turns down, and the phone shows that version. This needs no database change.
   *Why:* with one phone's clock a few minutes fast, her edit can lose to an older one. Her phone shows her edit, the server keeps the other one, and a restore would lose hers. (Reproduced against the real Worker code.) (`app.js` `afterUnlock`, `core/store.js` `sync`, `worker/src/index.js` `sync`)
3. **Sync can't get stuck.** The phone sends changes in batches by size, not just by count, staying under the server's 2 MB limit. A record that won't open, or one over 64 KB, is set aside and named under **Her phones** on the helper's phone, and everything else keeps syncing.
   *Why:* today one bad record makes every sync fail from then on, and her later edits stay only on that phone.
4. **A new recovery sheet can't be lost.** The new sheet is kept on her phone until she taps **I printed it or wrote it down**. If the phone closes first, the sheet shows again the next time she opens Lifehack.
   *Why:* the old sheet stops working as soon as the new one is saved, so closing the phone before printing leaves her with no working sheet.
5. **Re-reading a kept lab report** keeps the old report until she taps Save, so Cancel leaves it as it was.
6. **Typing her first name in Settings** isn't wiped by the once-a-minute refresh.
7. **Two phones changing the same thing at once both count.**
   - A bill's payments are merged, not replaced, when two phones save the same bill.
   - Settings are kept in separate parts (pay, home, name, and so on), so a pay change and a home change made on two phones at once don't overwrite each other.
   - Existing records still open as they are; the phone moves them to the new form by itself.

   *Why:* each bill, the settings and the work setup are each saved as one whole record, so the later save replaces the earlier one in full.

## Session 2: removing a phone locks it out (the open Phase 3 item)

Phase 3's one open item is Fix 7: **removing a phone re-keys her information**, so a removed phone can't read anything she adds afterwards.

**Built Nov 28 (version 0.14.2).** Tests: `tests/rekey.test.js` (her phones, a helper's phone, a restored phone and the sheet, each with its own copy of the phone code, against the real Worker code). No database change: `key_wraps` already had `key_version`. How it was done:
- Step 8: a record locked with key n > 1 is written `k<n>.…` (key 1 stays `v1.…`), a file has format byte 2 and the key number, and the number is bound in. The key chain (`key_wraps` rows `prev`: key n locks key n-1) lets the newest key open every older one; each phone keeps it (`keyChain`), plus the newest key locked with the key her PIN and fingerprint open (`newestKey`), so a PIN unlock needs no network (`core/keyring.js`). The household's current key is the highest `recovery` row.
- Step 9: the sheet's 32 bytes also give an X25519 key pair (`crypto.js sheetLockKeys`). The server keeps the public half (`sheetlock` row) with a seal made with the key it goes with, tied to the sheet's wrap; a phone uses it only if the seal opens with its newest key. Saved at setup, a new sheet, a restore and **Test my recovery sheet**, and sealed again at each re-key. **Jen hasn't said yet whether her real setup happened**, so both paths are built: a household set up from now on has it from the start; one set up before asks her to scan the sheet the first time she removes a phone (or she taps Test my recovery sheet once).
- Step 10: `POST /api/devices/rekey`, one D1 batch, every statement tied to this request's own `recovery` row. A second re-key from the same key gets `new_key`; a phone approved or a sheet printed in between undoes the batch (`try_again`), and the phone starts again from the newest key. Plain `POST /api/devices/remove` now only cancels a phone that never got the key (a helper in its 24-hour wait); otherwise it answers `rekey_needed`. Approving a phone and printing a sheet send the key number and are refused (`new_key`) if it's old; the phone fetches the new key and tries again.
- Step 11: every sync answer has `keyVersion`; a phone behind fetches `GET /api/keys` (its own copy, locked to its device key), checks the chain leads back to the keys it has, locks again any change or photo still waiting to go, and opens what it had set aside.
- Step 12: the words are in the prototype (Settings → Phones and tablets) and the app. /ops shows "Devices removed with a new key" and "Devices without the newest key" (should be 0). The Worker comment "re-keying comes with Phase 3" is gone (Session 3 step 18).

**Why it goes here:**
- **It needs Session 1 first.** Right after a re-key, her other phones meet records locked with a key they don't have yet. Session 1 step 3 makes them set those aside instead of stopping sync, and open them once the key arrives.
- **It touches the same code as Session 1:** the recovery sheet (step 4) and the sync code (steps 2 and 3).
- **It doesn't need the screens file split up.** The work is in the encryption, sync and server code, plus one confirmation on the Remove button.
- **It must be in place before Phase 8,** when other people's phones and helpers join.
- **Session 3 depends on it.** Its comment fixes and its "left as they are" list assume re-keying exists.

She sees almost no difference: Remove gets clearer words, and then her information is quietly locked with a new key.

8. **Each record says which key locked it.** Saved records carry the key's number. Records saved before this open as key 1. Each of her phones keeps every key it has had, on the phone only, so old records still open.
9. **Her recovery sheet keeps working after a re-key, without her scanning it.** The phone keeps a "lock-only" copy of the sheet's key. It can lock a new key for the sheet but can't open anything. It's saved:
   - at setup;
   - when she prints a new sheet (Session 1 step 4);
   - when she taps **Test my recovery sheet**.

   **If her real setup hasn't happened yet** (Jen's answer), every phone has this from the start. If it has, she taps **Test my recovery sheet** once, or Remove asks her to scan the sheet the first time.
10. **Remove re-keys.** Her phone:
    - makes a new key;
    - locks it for each phone that stays, including a helper still in the 24-hour wait, and for the recovery sheet;
    - sends it all to the server, which switches over in one step.

    If another phone re-keyed at the same moment, the server refuses the second one, and that phone picks up the newer key and tries again. From then on every save, including photos, uses the new key. Records saved earlier stay on the old key; the removed phone had already seen them.
11. **Her other phones pick up the new key by themselves.** The server tells each phone the current key number when it syncs. The phone fetches its own copy, locked to its own device key, and opens anything it had set aside.
12. **Remove says what it does.** "Remove Jen's phone? It stops syncing, and anything you add from now on is locked with a new key it doesn't have." While it works: "Locking your information with a new key…". Then: "Removed. Your recovery sheet still works." These words go into the prototype first.
    - **Tests:** a removed phone's key can't open anything saved afterwards. Her other phones, a helper in the 24-hour wait and the recovery sheet open everything. Two phones removing at once end with one key.
    - **Then:** Fix 7 is marked done in the roadmap, and the README's "until then" warning goes.

## Session 3: tidy-ups

**Built Nov 29 (version 0.14.3).** Tests: `tests/session3.test.js` (her phone's real photo code against the real Worker and a fake R2, two sender runs at once, the housekeeping, the change counter, a restore left unfinished). The two server behaviours (a reminder sent twice, the counter going up for a turned-down edit) were checked failing on the code before this session. A browser run-through of setup, keeping and deleting a lab report (Undo, then the photo gone), and lock and unlock. How it was done:
- Step 13: `offerUndo(text, fn, { files })` (`app.js`, now `screens/ui.js`): the photos stay until the Undo bar goes (it times out, another replaces it, or the phone locks), then `store.releaseFiles` removes them; tapping Undo keeps them. They're listed on the phone (`filesHeld`) meanwhile, and the next unlock removes any left by a phone closed during an Undo. `core/photos.js` says which files a record uses (`filesOf`) and which an edit dropped (`droppedFiles`, for a replaced recipe photo). A file removed while it's uploading stays marked to delete, and goes at the next send. Leaving a lab or second tithe expense form with a new photo unsaved removes that photo the next time the form opens. The prototype's lab report Delete has Undo too.
- Step 14: each kept file has its size and when it was last opened; past 60 MB (`FILE_CACHE_BYTES`) the least recently opened that are already on the server are let go (`store.trimFiles`), never one still to send. Opening one again fetches it.
- Step 15: `sendDue` claims each reminder (`UPDATE … WHERE sent_at IS NULL RETURNING id`) before sending; only the run whose claim changed the row sends it.
- Step 16: `lockNow` deletes every field of the screen state except the lock screen's own (`KEEP_ON_LOCK`), so a section added later can't be left in memory.
- Step 17: `housekeeping` in `index.js`, in the 5-minute run; its counts are kept in `push_config` ('housekeeping') and shown on /ops under Reminders. The record takes the next number and the household's counter catches up only if the change was saved. `worker/src/lib/util.js` holds the time units, base64url, the constant-time compare and the push sender's name.
- Step 18: the tombstone note is in `sync` (0001's own comment can't change: it's shipped); the 'deals' rows are explained in `grocery.js` and `alerts.js`. The Phase 3 re-keying comment went in Session 2.
- Step 19: a phone added from the sheet (`added_by = 'recovery'`) that never synced in a day is signed out by the housekeeping, with its key copies and push address gone.
- Step 20: README's "don't do her real setup yet" became "her real setup is done"; the migrations note now says every file is shipped and never edited.

13. **Photos are cleaned up.** Each of these photos is removed from storage once its Undo is gone:
   - a deleted expense's or recipe's photos;
   - an expense saved and then undone;
   - a recipe photo replaced by a new one;
   - a photo deleted while it was still uploading.

   Deleting a lab report uses **Undo** like every other screen, instead of "Are you sure?".
14. **Photos opened on a phone don't fill it up.** Every photo or report opened on a phone is kept there forever today. The phone keeps the most recent ones up to a set size, and fetches older ones again when opened; they stay safe on the server.
15. **No reminder twice.** The 5-minute sender claims each reminder before it sends it, so two runs can't both send it.
16. **Locking forgets everything.** Locking clears all of her information from the phone's memory, including the grocery list, recipes and work schedule.
17. **Server housekeeping**, without changing any shipped migration:
    - The 5-minute run clears old rate-limit rows, which today pile up forever, and also used or expired pairing codes and Help rows older than 90 days.
    - The household's change counter only goes up for changes that are actually saved.
    - The Worker's copied helpers (time units, base64, the push sender's name, written out in 2–3 files) move into one shared file.
18. **Comments that are no longer true are corrected:**
    - Tombstones are kept on purpose, so the "for purging old tombstones" note goes.
    - Re-keying is built in Session 2 (one comment says it comes with Phase 3).
    - The helper-alerts table also holds one "deals" row per household; that is explained where it's written.
19. **A restore that was never finished doesn't leave a phone behind.** The server adds the phone as soon as the sheet is read, before she picks a PIN. A phone added from the sheet that never syncs is removed after a day, so it doesn't sit in Phones and tablets.
20. **Outdated notes**, depending on Jen's answer about her real setup:
    - the README line "Don't do her real setup until sync… are built" (sync is built);
    - the migrations note that file 0001 "may still be edited".

**Left as they are, on purpose (noted so they aren't "fixed" by mistake):**
- Records saved before a re-key stay on the old key. Session 2 locks only new saves with the new key; the removed phone had already seen the old ones, so re-locking them all would add nothing.
- The migrations table keeps its times as text while every other table uses milliseconds. Changing it would mean editing a shipped migration.
- Deleted records are never purged. That keeps a phone that was off for months from bringing them back.

## Session 4: split up the screens file

**Built Nov 29 (version 0.14.5).** Tests: `tests/screens.test.js` loads the real section files and checks that every section's information is loaded at unlock and after a sync, every screen she can be sent to is drawn by one section and lights one bottom tab, every button has exactly one tap that handles it, every tap that changes her information is turned away on a helper's phone that's only looking (with a written reason for each one that isn't), and nothing runs as a section file loads. Each check was seen failing on a deliberate mistake. How it was done:
- The move was done by a script in two steps, each checked in a browser against the code before it: a crawler opened all 224 screens reachable without changing anything (and 41 more after Save, Delete, Undo, locking and unlocking) on the old and new code, with the same records, and the pages matched exactly (the only difference: the clock on the Time zone screen).
- `public/js/screens/`: `setup`, `today`, `work`, `calendar`, `contacts`, `health`, `money`, `tithes`, `records`, `food`, `settings` and `files` (photos and PDFs), plus `ui.js` (the state, drawing, the bar and menu, toasts, Undo, who may change things) and `session.js` (opening, unlocking, loading, sync, locking). Contacts got their own file; Health now also holds History and Lab results (they were with Records).
- Each section ends with `section = { load, screens, taps, act, edits }` (described at the top of `ui.js`). `app.js` is the router: it draws the screen from the sections' `screens`, finds each tap in their `taps` or `act`, and checks `edits` once for all of them. The hand-kept lists (`P6_EDITS`, `P7_EDITS`, `WORK_EDITS`, the screen lists for the bottom tabs, `SECTIONS`) are gone; loading after a sync goes through every section's `load`.
- Locking still throws the whole state away (Session 3 step 16). Code that runs as the page opens (listeners, the once-a-minute sync) is all in `app.js`.
- Found on the way and fixed: any tap starting with "dep" was taken by the pay schedule while a pay schedule draft was open, so **Did it come in?** on Today did nothing after she left the pay schedule without saving; the time zone, sunset buffer and home location could be changed from a helper's phone that was only looking (their check came after they were handled); **Just keep the report** wasn't on the list of taps that change things (its screen couldn't be opened from such a phone, so it couldn't happen). A tap that fails now always shows "Something went wrong" and is logged, the same for every tap.

The plan:
- how it loads its information;
- how it reloads after a sync;
- its screens;
- its taps.

A small router ties them together, and locking throws the whole state away. Tests then check that every section reloads after a sync, so Session 1's first problem can't come back. A full browser run-through of every screen comes before the pull request.

## Session 5: screens (prototype first)

Each change goes into the prototype first and the "Lifehack Prototype" page is republished. Jen looks on her phone, then the app is changed to match.

**Built Nov 29 (version 0.14.7), prototype first.** Tests: `tests/session5.test.js` (each step drawn with the real section files; every one fails on the code before this session). A browser run-through of the real app against the dev server at phone width (360 px): setup, closing before the time zone question and opening again, Today, Money, Health (Delete inside a reading, then Undo), Calendar and Food.

**Prototype done Nov 29 (steps 21–27).** Jen OK'd step 27 and the short Health tab names (Sugar, Meds, Labs, History) the same day. Notes for the app:
- The prototype never had Today's "Calendar · See the whole month" card; its place in the app is now the prototype's **Next up** card (the next thing on her calendar).
- Sunset shows only in the chip at the top of Today. The work card keeps the orange mark on its bar, with "The orange line is sunset."
- Three choices in a row (Yes or Done, Moved it, Cancelled): the first gets its own full-width row. The CSS for this, the coloured dots, the readings list and the paid bar is in `theme.css` under "Session 5", shared by the app and the prototype.
- Tapping a calendar day scrolls its list into view above the bottom bar.
- The last-paycheck calendar shows this week and last week, Sunday to Saturday, with an Earlier arrow; days after today can't be picked.
- The prototype now has the end of first-time setup (pay schedule, then time zone, from the lock screen or Settings), with the bottom bar hidden and the time zone question coming back after a close. In the app, the phone keeps which question she's on (`setupLeft`, this phone only, never synced) until she answers the time zone, and the next unlock opens it.
- Today's Friday question no longer gives sunset's time: "Your schedule ends at 8:00 pm on Friday, too close to sunset." In spring: "Your regular Friday hours end before sunset again. Go back to them?"

21. **Today:**
    - drop the "Calendar · See the whole month" card (the bottom bar already goes there);
    - show sunset once;
    - fix **Cancelled** spilling out of its button;
    - name the past-due bill ("Phone, $65, was due 11/26") instead of "1 past due".
    - **Coming up stays as one row.**
22. **Money:**
    - each bill shows its due date once;
    - Due / Paid / Still due becomes one "$0 of $317 paid" bar;
    - **My bills and cards** folds away instead of repeating the list above it.
23. **Health:**
    - the four buttons become one row of tabs that fits;
    - blood sugar readings take one line each, grouped by day and coloured in or out of her range;
    - Delete moves inside a reading.
24. **Food:**
    - **Find this week's deals** moves above the stores;
    - the stores fold into one line ("Walmart (usual), Publix, Food City, Aldi");
    - the repeated "found by AI" lines go.
25. **Calendar:**
    - the dots are coloured by kind (appointment, bill, birthday, holy day);
    - the chosen day's list shows above the bottom bar, not under it.
26. **Setup:** "When was your last paycheck?" becomes a two-week calendar instead of 15 full-width buttons.
27. **Setup (Jen OK'd, Nov 29):**
    - the bottom bar is hidden until setup is finished, so she can't tap away halfway;
    - the time zone question is asked again if she closed Lifehack before answering it.

## Then

Phase 8 (Friends), as planned.

---

## Every finding, and the step that covers it

| Finding from the review | Step |
| --- | --- |
| Settings, Money, Tithes and Food not reloaded after a sync, so old information is saved over newer | 1 |
| Two syncs at once | 1 |
| Reminder list built from out-of-date information | 1 |
| Edit clock starts from zero; an edit the server turns down is never reported | 2 |
| One unreadable record, one over 64 KB, or a batch over 2 MB stops all syncing | 3 |
| New recovery sheet lost if the phone closes before printing | 4 |
| Kept lab report's file deleted before Save | 5 |
| Settings redraw wipes a half-typed name | 6 |
| Whole-record saves (bills with payments, settings, work setup): the later of two edits wins | 7 |
| Photos of deleted expenses and recipes, undone expenses and replaced recipe photos never removed; one deleted mid-upload stays | 13 |
| Lab delete asks "Are you sure?" instead of Undo | 13 |
| Opened photos kept on the phone forever | 14 |
| A slow reminder run could send a reminder twice | 15 |
| Locking leaves the grocery list, recipes and work schedule in memory | 16 |
| Rate-limit rows, used pairing codes and old Help rows never cleared | 17 |
| Change counter goes up for turned-down edits | 17 |
| Copied helper code in 2–3 Worker files | 17 |
| Untrue comments (tombstone purging, re-keying "with Phase 3"), helper-alerts table holding "deals" rows | 18 |
| An unfinished restore leaves a phone in the list | 19 |
| README "don't do her real setup yet", migrations "0001 may still be edited" | 20 |
| Open Phase 3 item (Fix 7): removing a phone doesn't re-key | 8–12 |
| Text times in the migrations table; tombstones kept | Left as is (Session 3 note) |
| `app.js`: 4,400 lines, 176 state fields, 284 actions, hand-kept lists, no tests | Session 4 |
| Today: Calendar card, sunset twice, Cancelled overflow, past-due bill not named | 21 |
| Money: due date twice, three-row tally, list repeated | 22 |
| Health: buttons wrap and spill, readings 3–4 lines each, Delete on every row | 23 |
| Food: deals button below the stores, wordy store rows | 24 |
| Calendar: same dot for everything, day list under the bottom bar | 25 |
| Setup: 15 date buttons for the last paycheck | 26 |
| Setup: bottom bar shown during setup; time zone question lost if closed | 27 |
