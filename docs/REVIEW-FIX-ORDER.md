# Code review: the order to fix things (Nov 28, 2026)

From the code review of Nov 28 (version 0.14.0, after Phase 7). Four short sessions, done in order, **before Phase 8 (Friends)**. Each one ends in a pull request that Jen merges on github.com. Nothing here needs a command, a dashboard step or a database change from Jen.

Jen approved every screen change the review suggested. **Coming up on Today stays folded into one row** ("5 items over the next seven days"); it is not expanded. Two small setup changes found while checking (step 22) still need her OK.

Before Session 1, Jen answers one question: **has her real setup happened on her phone yet?** The answer decides step 15.

Every finding from the review is listed at the end with the step that covers it.

---

## Session 1: changes never get lost (most important)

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

## Session 2: tidy-ups

8. **Photos are cleaned up.** Each of these photos is removed from storage once its Undo is gone:
   - a deleted expense's or recipe's photos;
   - an expense saved and then undone;
   - a recipe photo replaced by a new one;
   - a photo deleted while it was still uploading.

   Deleting a lab report uses **Undo** like every other screen, instead of "Are you sure?".
9. **Photos opened on a phone don't fill it up.** Every photo or report opened on a phone is kept there forever today. The phone keeps the most recent ones up to a set size, and fetches older ones again when opened; they stay safe on the server.
10. **No reminder twice.** The 5-minute sender claims each reminder before it sends it, so two runs can't both send it.
11. **Locking forgets everything.** Locking clears all of her information from the phone's memory, including the grocery list, recipes and work schedule.
12. **Server housekeeping**, without changing any shipped migration:
    - The 5-minute run clears old rate-limit rows, which today pile up forever, and also used or expired pairing codes and Help rows older than 90 days.
    - The household's change counter only goes up for changes that are actually saved.
    - The Worker's copied helpers (time units, base64, the push sender's name, written out in 2–3 files) move into one shared file.
13. **Comments that are no longer true are corrected:**
    - Tombstones are kept on purpose, so the "for purging old tombstones" note goes.
    - Re-keying is still to come (one comment says Phase 3).
    - The helper-alerts table also holds one "deals" row per household; that is explained where it's written.
14. **A restore that was never finished doesn't leave a phone behind.** The server adds the phone as soon as the sheet is read, before she picks a PIN. A phone added from the sheet that never syncs is removed after a day, so it doesn't sit in Phones and tablets.
15. **Outdated notes**, depending on Jen's answer about her real setup:
    - the README line "Don't do her real setup until sync… are built" (sync is built);
    - the migrations note that file 0001 "may still be edited".

**Left as they are, on purpose (noted so they aren't "fixed" by mistake):**
- Every encryption key is version 1 for now. The version number is there for re-keying (Fix 7, in Still to come).
- The migrations table keeps its times as text while every other table uses milliseconds. Changing it would mean editing a shipped migration.
- Deleted records are never purged. That keeps a phone that was off for months from bringing them back.

## Session 3: split up the screens file

She sees no difference. `public/js/app.js` is 4,400 lines, with one shared state object of 176 fields, 284 actions, and hand-kept lists like `P6_EDITS`. No test reaches it today. It moves into one file per section under `public/js/screens/` (Today, Calendar, Work, Money, Health, Tithes, Records, Food, Settings, Setup). Each file has:
- how it loads its information;
- how it reloads after a sync;
- its screens;
- its taps.

A small router ties them together, and locking throws the whole state away. Tests then check that every section reloads after a sync, so Session 1's first problem can't come back. A full browser run-through of every screen comes before the pull request.

## Session 4: screens (prototype first)

Each change goes into the prototype first and the "Lifehack Prototype" page is republished. Jen looks on her phone, then the app is changed to match.

16. **Today:**
    - drop the "Calendar · See the whole month" card (the bottom bar already goes there);
    - show sunset once;
    - fix **Cancelled** spilling out of its button;
    - name the past-due bill ("Phone, $65, was due 11/26") instead of "1 past due".
    - **Coming up stays as one row.**
17. **Money:**
    - each bill shows its due date once;
    - Due / Paid / Still due becomes one "$0 of $317 paid" bar;
    - **My bills and cards** folds away instead of repeating the list above it.
18. **Health:**
    - the four buttons become one row of tabs that fits;
    - blood sugar readings take one line each, grouped by day and coloured in or out of her range;
    - Delete moves inside a reading.
19. **Food:**
    - **Find this week's deals** moves above the stores;
    - the stores fold into one line ("Walmart (usual), Publix, Food City, Aldi");
    - the repeated "found by AI" lines go.
20. **Calendar:**
    - the dots are coloured by kind (appointment, bill, birthday, holy day);
    - the chosen day's list shows above the bottom bar, not under it.
21. **Setup:** "When was your last paycheck?" becomes a two-week calendar instead of 15 full-width buttons.
22. **Setup (needs Jen's OK):**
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
| Photos of deleted expenses and recipes, undone expenses and replaced recipe photos never removed; one deleted mid-upload stays | 8 |
| Lab delete asks "Are you sure?" instead of Undo | 8 |
| Opened photos kept on the phone forever | 9 |
| A slow reminder run could send a reminder twice | 10 |
| Locking leaves the grocery list, recipes and work schedule in memory | 11 |
| Rate-limit rows, used pairing codes and old Help rows never cleared | 12 |
| Change counter goes up for turned-down edits | 12 |
| Copied helper code in 2–3 Worker files | 12 |
| Untrue comments (tombstone purging, re-keying "with Phase 3"), helper-alerts table holding "deals" rows | 13 |
| An unfinished restore leaves a phone in the list | 14 |
| README "don't do her real setup yet", migrations "0001 may still be edited" | 15 |
| Encryption key version always 1; text times in the migrations table; tombstones kept | Left as is (Session 2 note) |
| `app.js`: 4,400 lines, 176 state fields, 284 actions, hand-kept lists, no tests | Session 3 |
| Today: Calendar card, sunset twice, Cancelled overflow, past-due bill not named | 16 |
| Money: due date twice, three-row tally, list repeated | 17 |
| Health: buttons wrap and spill, readings 3–4 lines each, Delete on every row | 18 |
| Food: deals button below the stores, wordy store rows | 19 |
| Calendar: same dot for everything, day list under the bottom bar | 20 |
| Setup: 15 date buttons for the last paycheck | 21 |
| Setup: bottom bar shown during setup; time zone question lost if closed | 22 |
