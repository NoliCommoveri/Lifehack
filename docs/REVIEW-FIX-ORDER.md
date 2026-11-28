# Code review: the order to fix things (Nov 28, 2026)

From the code review of Nov 28 (version 0.14.0, after Phase 7). Four short sessions, done in order, **before Phase 8 (Friends)**. Each one ends in a pull request that Jen merges on github.com. Nothing here needs a command, a dashboard step or a database change from Jen.

Jen approved every screen change in Session 4. **Coming up on Today stays folded into one row** ("5 items over the next seven days"); it is not expanded.

Before Session 1, Jen answers one question: **has her real setup happened on her phone yet?** The answer decides two notes in Session 2.

---

## Session 1: changes never get lost (most important)

She sees no difference, except step 4. Each step gets a test that fails before the fix and passes after it.

1. **Her open phone stops saving old information over newer changes.** After a sync brings in changes, the app reloads every section: settings, Money, Tithes and Food as well as the ones it reloads today. One list of sections, so a new one can't be left out. Only one sync runs at a time.
   *Why:* today a change Jen makes (her pay schedule, a bill marked paid on her other phone, the store rules) is quietly undone the next time Mom saves something on a phone that was already open. (`public/js/app.js` `syncNow`)
2. **An edit is never dropped without a word.** The phone's edit clock starts from the newest edit already on the phone, not from zero. The server sends back the winning version of any edit it turns down, and the phone shows that version. This needs no database change.
   *Why:* with one phone's clock a few minutes fast, her edit can lose to an older one. Her phone shows her edit, the server keeps the other one, and a restore would lose hers. (Reproduced against the real Worker code.) (`app.js` `afterUnlock`, `core/store.js` `sync`, `worker/src/index.js` `sync`)
3. **Sync can't get stuck.** The phone sends changes in batches by size, not just by count. A record that won't open, or one that's too big, is set aside and named under **Her phones** on the helper's phone, and everything else keeps syncing.
   *Why:* today one bad record makes every sync fail from then on, and her later edits stay only on that phone.
4. **A new recovery sheet can't be lost.** The new sheet is kept on her phone until she taps **I printed it or wrote it down**. If the phone closes first, the sheet shows again the next time she opens Lifehack.
   *Why:* the old sheet stops working as soon as the new one is saved, so closing the phone before printing leaves her with no working sheet.
5. **Re-reading a kept lab report** keeps the old report until she taps Save, so Cancel leaves it as it was.
6. **Typing her first name in Settings** isn't wiped by the once-a-minute refresh.

## Session 2: tidy-ups

7. **Photos are cleaned up.** A deleted expense's or recipe's photos are removed once Undo is gone, not kept forever. Deleting a lab report uses **Undo** like every other screen, instead of "Are you sure?".
8. **No reminder twice.** The 5-minute sender claims each reminder before it sends it, so two runs can't both send it.
9. **Locking forgets everything.** Locking clears all of her information from the phone's memory, including the grocery list, recipes and work schedule.
10. **Server housekeeping**, without changing any shipped migration:
    - the 5-minute run clears old rate-limit rows, which today pile up forever;
    - the Worker's copied helpers (time units, base64, the push sender's name) move into one shared file;
    - comments that are no longer true are corrected: tombstones are kept on purpose, and re-keying is still to come.
11. **Outdated notes**, depending on Jen's answer about her real setup:
    - the README line "Don't do her real setup until sync… are built" (sync is built);
    - the migrations note that file 0001 "may still be edited".

## Session 3: split up the screens file

She sees no difference. `public/js/app.js` is 4,400 lines, with one shared state object of 176 fields and 284 actions. It moves into one file per section under `public/js/screens/` (Today, Calendar, Work, Money, Health, Tithes, Records, Food, Settings, Setup). Each file has:
- how it loads its information;
- how it reloads after a sync;
- its screens;
- its taps.

A small router ties them together, and locking throws the whole state away. Tests then check that every section reloads after a sync, so Session 1's first problem can't come back. A full browser run-through of every screen comes before the pull request.

## Session 4: screens (prototype first)

Each change goes into the prototype first and the "Lifehack Prototype" page is republished. Jen looks on her phone, then the app is changed to match.

- **Today:**
  - drop the "Calendar · See the whole month" card (the bottom bar already goes there);
  - show sunset once;
  - fix **Cancelled** spilling out of its button;
  - name the past-due bill ("Phone, $65, was due 11/26") instead of "1 past due".
  - **Coming up stays as one row.**
- **Money:**
  - each bill shows its due date once;
  - Due / Paid / Still due becomes one "$0 of $317 paid" bar;
  - **My bills and cards** folds away instead of repeating the list above it.
- **Health:**
  - the four buttons become one row of tabs that fits;
  - blood sugar readings take one line each, grouped by day and coloured in or out of her range;
  - Delete moves inside a reading.
- **Food:**
  - **Find this week's deals** moves above the stores;
  - the stores fold into one line ("Walmart (usual), Publix, Food City, Aldi");
  - the repeated "found by AI" lines go.
- **Calendar:**
  - the dots are coloured by kind (appointment, bill, birthday, holy day);
  - the chosen day's list shows above the bottom bar, not under it.
- **Setup:** "When was your last paycheck?" becomes a two-week calendar instead of 15 full-width buttons.

## Then

Phase 8 (Friends), as planned.
