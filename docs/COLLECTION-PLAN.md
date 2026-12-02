# My Collection (plan, Nov 29)

The name is **My Collection** (Jen, Nov 29). Each thing in it is an **item**.

Jen's ask (Nov 29), planned here, not built yet:

> She buys things she forgets she already has. She needs to put in everything she owns now, by name, with photos and a purchase date. Then, in the store, she starts typing a name and sees a filtered list with photos to check if it's the same one.

Three uses so far:

- **Her kits:** she buys them and forgets which ones she has and which she hasn't done. The kind she does most is **Book Nooks** (Jen, Nov 30). Each has a **finished photo** and an **in the box photo** (both optional) and a **bought** date.
- **Gifts for Jen's kids:** dinosaurs for one, Minecraft things for another, books for a third.
- **Books:** photograph the ISBN barcode, get the title and author, and hear whether she already has it, or add it.

Plus **tags**: names (each kid), Toy, Electronic, Plushy… She can add new ones. The same thing can have several tags, so a noisemaker dinosaur is in both "Dinosaurs" and "Electronic".

**Jen's answers (Nov 30):**
- **Kit is a kind of bucket**, not a tag. Her first one is **Book Nooks**. Because it's a kind, she can make another kit bucket later (another craft she buys and finishes), and its items get Done and the two photos too.
- **Every item has an optional Purchased from** (the store or website), right under Bought.
- **Name tags come from her Contacts**, the same people Birthdays links to. When she adds a tag, Lifehack suggests the names of her contacts; picking one makes a name tag tied to that contact.

**Status:** session 4 is built (version 0.26.0, Nov 30); session 5 is built (version 0.27.0, Nov 30). My Collection's plan is done.

**Session 5 review and Jen's answers (Nov 30):**
- **Birthdays weren't tied to contacts** anywhere (no screen set it, and Change dropped it), so Gifts had nothing to go through. Now the birthday form has **Who is this?**: her contacts, the same name first, **No one**, and **New contact**, which adds the contact (a Person, with their phone if she types it) and the birthday with one Save, also from Add → Birthday on a day (Jen). Change keeps who it is.
- **A birthday's page** (new): tapping a birthday (on Birthdays or the calendar) opens it on every phone: the day, the age, their contact, **Gifts**, **Change this birthday**. Before, it opened the edit form, and did nothing on a helper's phone.
- **Gifts** lists items with the person's name tag or For them, then **Given** ones (given to them), newest given first. **Add a gift** makes their name tag from the contact the first time, and starts the item For them, tagged with them and Gift.
- **Given** stays a field on the item: `given: { to: person tag | '' (Someone else), on }`. A bucket's **Hide the ones given away** is off unless she turns it on, so a check in the store always finds what she gave away.
- **Saved by its number with no signal:** the item's name is "Book 978…" and `lookup: 'pending'`; the first time My Collection opens with a signal, it's looked up once and filled in, and the item has **Look it up now**.
- **Same book typed in by hand:** a looked-up title and author that match an item with no barcode show it as "You already bought it", with **Save it on …**.
- **Codes:** an ISBN-10 is kept as its ISBN-13, and a 12-digit UPC as the same EAN-13 with a 0 in front, so the same box always matches. Typed numbers are checked (the last digit), with "Check the numbers again" when one is wrong.
- **Year and pages** are saved on the item, shown under its name.
- **Wish list** (Jen, Nov 30, same pull request): any item can be **On my Wish list** (`wish: true`, no Bought, "Where to look" in Purchased from's place), for gifts and for her own things alike. It has its own tile and page, is found by search and Scan ("It's on your Wish list"), is left out of buckets, and **I bought it** moves it in, bought today. A new item with the same name or code asks "Did you find it?". A birthday's Gifts lists them under Wish list.
- **Completed** (Jen, Nov 30): the day a kit was finished, shown only once she marks it Done, and optional (`done: 'yes'` when it's done with no day). Rows and the print page say "Completed 05/02/2026".
- An older app version that saves an item would drop Given; every phone updates by itself (the Update on Today), so this is only for a phone not opened since.

Jen OK'd it Nov 29. Each session goes into the prototype first, then the app, **in the same pull request** (CLAUDE.md rule 3). There is no prototype-only session: Jen reads this plan to OK it, and the prototype and the app are built together.

**Fixed Nov 29 after a review:** photos that might not be on the phone in the store; merging tags while another phone adds an item; what makes something a kit; Given; book covers that redirect; "close enough" names; phones that can't scan; export.

---

## Where it fits

- **More → My Collection** is a new tile.
- **Add → Something I bought** is a shortcut.
- **On a birthday** (More → Birthdays → a person), a **Gifts** line lists the items tagged with that person and **+ Add a gift**. A birthday and a name tag meet through the contact they're both tied to (Jen, Nov 30).
- **Helper phones:** My Collection isn't bank data, so it syncs like everything else. Jen's phone can check "do we already have this dinosaur?" in the store too. With **Make changes** on, Jen can add items too.

## The screens

### My Collection (the main page)

1. **A search box at the top**, ready to type: "Type a name, or scan".
   - Next to it, **Scan** (camera icon) reads a book's ISBN or any barcode.
2. **Buckets as tiles** under it, like More and Tithes, each with its count: "Book Nooks 23", "Dinos (for Kid A) 11", "Minecraft 8", "Books 31", "Electronic 6". Then **+ New bucket**.
3. Typing filters as she types, across her whole collection: by name, author, tag, Purchased from or note. Each row shows:
   - a small photo,
   - the name,
   - its tags as small labels,
   - "Bought 3/12/2026 · Hobby Lobby" (Purchased from, when she typed one),
   - "Done" or "Not done yet" for kits,
   - a big **See photos** button. It opens the photos full screen, swipe between finished and in the box, the same viewer as lab reports.
4. When nothing matches: **"Not in your collection yet." + Add it** (the name she typed is already filled in).

### A bucket

- A tile opens the items in that bucket, newest first, with the same search box. The search is limited to the bucket, with "Search everything" one tap away.
- **What a bucket is:** a name plus one or more tags. It shows everything that has **any** of its tags.
  - "Electronic" shows everything tagged Electronic.
  - "Gifts for Kid A" shows everything tagged Kid A.
  - The noisemaker dinosaur, tagged Dinosaur + Electronic + Kid A, shows in all three tiles, but it's **one item**. Changing it once changes it everywhere.
- **What kind of bucket:** **Plain** or **Kit** (Jen, Nov 30). A Kit bucket's items have **Done?** and the finished photo, and the bucket can show **Not done yet** only, for kits to do. Book Nooks starts as a Kit bucket; **+ New bucket** asks which kind, so she can add another kind of kit later.
- **Change bucket:** name, its kind, its tags, its color, and its order on the page.
- **Print this bucket** (Jen, Nov 30): a button at the bottom of a bucket opens a page made for paper, the same way **Print my list** works for her medicines. **Print or save as PDF** opens the phone's print screen, where Chrome on her Samsung can save it as a PDF to keep or send.
  - At the top: the bucket's name, how many items, and the day it was printed.
  - One block per item, in the bucket's order (newest first): its small picture, the name, its tags, Bought and Purchased from, and whichever she filled in of Done (for kits), Given to, For, Price, Author and Note.
  - What she's looking at is what prints: if she typed in the bucket's search box or turned on **Not done yet**, only those print, and the top says so ("Book Nooks · Not done yet · 9 of 23").
  - It uses the small pictures saved in each item, so it prints with no signal and fits many items to a page.

### Add or change an item

- **Name** (required)
- **Photos** (both optional), each opening the camera or gallery. The labels are Jen's call; the plan's working words are:
  - **Finished photo**
  - **In the box photo**
- **Bought** (date, today unless changed)
- **Purchased from** (optional, on every item, Jen, Nov 30): the store or website. It suggests the places she's typed before, so "Hobby Lobby" is one tap the second time.
- **Tags:**
  - chips for her tags, tap to add;
  - **+ New tag** types a new one inline;
  - opening Add from inside a bucket starts with that bucket's tags.
- For kits: **Done?** with the day she finished. **An item is a kit when it's in a Kit bucket** (it has one of that bucket's tags, like Book Nook), so Done shows only there.
- **Given** (for gifts): **Given to** (a person) and the day. A given item stays in her collection, marked **Given to Kid A 12/25**, so she never buys it again; buckets can hide given ones.
- Optional, under **More**:
  - **For** (a person: their name tag)
  - **Price**
  - **Note**
  - **Barcode / ISBN** (filled when scanned)
- **Save** (with Undo) and **Delete** (with Undo).

Before saving, Lifehack checks for **same name or same barcode**: "*Raptor Roar* is already in your collection (bought 3/12). Add another anyway?", with See photos.

### Scan: books and anything with a barcode

1. **Scan** opens the camera, the same as scanning a recovery sheet's QR code. It reads the ISBN barcode on a book's back (the one starting 978 or 979) and the UPC on a toy's box. If the phone can't scan, she can **type the ISBN** instead. (Chrome on her Samsung can scan. Safari on an iPhone can't, so on an iPhone the Scan button opens the typing box.)
2. **Already have it** (same ISBN or barcode, or for a book the same title and author): a big answer, **"You already bought it"**, with its photo, when she bought it and its buckets.
3. **A book she doesn't have:** Lifehack looks the ISBN up and shows:
   - the cover,
   - the **title**,
   - the **author**,
   - the year,
   - the number of pages.

   Then **"Not in your collection yet." Add it**: the name, author, ISBN and cover are already in, the Book tag is on, and she picks the rest (For Kid A, the Books bucket). The cover is saved as its in the box photo, so it shows offline later.
4. **A toy she doesn't have:** a toy barcode can't be looked up for free reliably, so Lifehack asks her to **name it and take a photo**. The barcode is saved, so the next time she scans the same box it says **"You already bought it"**.
5. **No signal in the store:** scanning still finds things she already has (saved on the phone). Looking up a new book's title waits for a signal; she can save it by its ISBN and the title fills in later.

### Tags

- **More → My Collection → Tags** (and **+ New tag** wherever tags are picked):
  - add,
  - rename (renaming changes it everywhere),
  - merge two ("Dino" into "Dinosaur"),
  - delete (it comes off every item; a bucket left with no tags asks for one).
  - **Merging keeps the old tag as a pointer** (`mergedInto: <tag id>`) instead of deleting it. Another phone may add an item with the old tag before it syncs; everywhere tags are read, a merged tag counts as the one it was merged into, so nothing is lost.
- Starting tags she can keep or delete: Book, Book Nook, Toy, Electronic, Plushy, Dinosaur, Minecraft, Gift.
- **Name tags come from her Contacts** (Jen, Nov 30), the same people Birthdays links to. **+ New tag** suggests her contacts' names as she types (people first, then places); picking one makes a name tag tied to that contact, so renaming the contact renames the tag. She can still type a name that isn't a contact. No name tags are made for her: she picks them, and Claude never guesses names.
- Starting bucket: **Book Nooks**, a Kit bucket showing the Book Nook tag.

## How it's built (for Claude)

### Records

All encrypted and synced, like everything else:

- `collection`: `{ name, tags: [tagId], bought: date, from: text | '' (Purchased from), done: date | null, given: { to: tagId, on: date } | null, photos: { finished: file | null, box: file | null }, preview: small picture | null, isbn, barcode, author, year, pages, forWho: tagId | null, price, note }`
- `collection_tags`: `{ name, kind: 'person' | 'plain', contactId?, mergedInto?: tagId }`. A person tag with a `contactId` shows that contact's name now (renaming the contact renames it); the Gifts line on a birthday finds the tag through the birthday's own `contactId`.
- `collection_buckets`: `{ name, kind: 'plain' | 'kit', tags: [tagId], notDoneOnly, color, order }`. An item is a kit when any Kit bucket shows it.

How they connect:

- Collection items point at tags. Buckets are saved searches of tags. That's what lets one thing show in many tiles. The rest of the app's way of syncing works as is: one record per thing.
- Photos use the photo path that receipts and lab reports already use: shrunk on the phone, locked, stored in R2 and sent on Wi-Fi. They're kept on the phone up to the same 60 MB limit and fetched again when opened. `photos.filesOf` learns the new table, so Undo and Delete keep and remove the right files.
- **Small previews are kept in the item itself**, not as a file: about 160 pixels wide, around 8 KB (a record can be up to 64 KB). They sync with the item, so the list and "You already bought it" always show a picture, offline in the store, even for a photo Jen added on her phone that hasn't gone up over Wi-Fi yet. "See photos" opens the full photos, which need a signal if they aren't on the phone. This preview is new work; nothing else in the app has one yet.
- The math lives in `core/collection.js`:
  - search (accents and case ignored, matching word starts first),
  - "already have it" (same barcode → same ISBN → same title + author → name close enough). **"Close enough"** means: after dropping case, accents, punctuation and the words "the", "a", "an", the names are the same, or one is the other with one letter changed, added or left out (for names of 5 letters or more). Tests list names that must and mustn't match.
  - bucket contents,
  - tag merge.

  Each with tests.
- The print page is drawn from the same bucket contents the screen shows, with the app's print rules (as the medicine list does): no menu, no buttons, items not split across pages.

### Book lookup

- The phone can't reach other sites (the app's security rules allow its own server only), so the lookup goes through the Worker, as recipe import does: `POST /api/book/lookup { isbn }`.
  - The Worker asks **Open Library** (free, no key) for the title, author, year, pages and cover, and **Google Books** if Open Library has nothing. It returns those, plus the cover as an image.
  - It uses the same guard as recipe links (Fix 21: size, time, no private addresses), with one difference: cover images redirect from `covers.openlibrary.org` to `archive.org`, so redirects are followed only between those named sites (and `books.google.com` / `books.googleusercontent.com`), at most 3.
  - Only the ISBN leaves the phone, never her list. A limit of 60 lookups an hour keeps a stuck phone from hammering it. Answers are cached for 30 days by ISBN (books don't change), in the database, with no record of who asked.
- `/ops` shows lookups this month and how many found nothing (counts only).
- Scanning uses the phone's own barcode reader (the one already used for QR codes) with the formats ean_13, ean_8, upc_a and upc_e. A 978/979 code is a book (ISBN-13). ISBN-10 is turned into 13 so both match.

### Export (Phase 8)

When friends' households can save and delete their information (Phase 8), the export includes My Collection's records and photos like the rest.

### Database changes

No Worker table for her things (they're records like the rest). One new Worker table, the ISBN cache, is added the usual way: a new numbered migration that applies itself on the first request after the merge.

## Order to build

Sessions 4 and 5 of the combined order in `MONEY-PROFILE-PLAN.md`:

| Session | Builds | She can then |
|---|---|---|
| 4 (Nov 30, version 0.26.0, built) | Prototype and app together: My Collection, buckets (Plain and Kit), tags, photos with small previews, search, Add and Change, Purchased from, "already in your collection", Print this bucket | Put in her Book Nooks and other things with photos, make buckets, search in the store and see the photos, even with no signal; print a bucket or save it as a PDF |
| 5 (Nov 30, version 0.27.0, built) | Prototype and app together: Scan and book lookup, "You already bought it", Gifts on a birthday's page, Who is this? on birthdays, Given | Scan a book's barcode and know if she has it, or add it with the title already in; see and add gifts on each birthday; mark a gift given |

Questions 1 and 2 are answered (Jen, Nov 30), so session 4 can start.

## Books, Movies and Games, Lent to, Add many at once (Jen, Dec 2, version 0.47.0, built)

Her collections are books, DVDs and board and card games. Jen asked for each to have its own fields, a way to bring in a whole shelf at once, and a Scan that opens the camera on her phone and keeps every barcode.

- **What is it?** (Book, Movie, Game, Something else) on each item, and **What kind of bucket?** (Plain, Kit, Books, Movies, Games). A typed bucket shows every item of its type plus anything with its tags; Books, Movies and Games buckets are added once (fixed ids; her own Books bucket becomes the Books kind).
- Fields (Jen: the same kind of detail on the same line for all three; "make most of those optional, she probably won't know"): only the title is needed. Basics on the form: a book's Author and Category, a movie's Format and Genre, a game's Kind and Players. Under **More details**: maker (Director, Designer), series and volume (Expansion of), Publisher / Studio / Publisher, year, Pages / Running time / Play time, rating (movies), ages (games), ISBN or barcode, summary.
- **Lent to** on all three (and anything else), the only extra Jen picked (no read/watched, no missing pieces).
- **Add many at once** on both phones: Claude makes a JSON list (`[{ type, name, author, year, pages, publisher, minutes, series, volume, category, summary, format, rating, gameKind, players, ages, isbn, barcode, note }]`). It's pasted or picked as a file, checked on the phone (records are locked on the phones, so not even the server can add them), and added in one go, listed as one Activity line on a helper's phone. Rules in `core/collection.js` (`readImport`).
- **Scan**: the phone's own barcode reader if it has one, else the one Lifehack carries (`vendor/zxing`, loaded on the first Scan). When a scan finds nothing, **Is it one you already have?** saves the barcode on the item she picks.
- The form, row, print and import pieces are shared by the app and the prototype (`screens/collview.js`).
- **Scan looks books, movies and games up like her library app** (Jen, Dec 2, "do all three", version 0.48.0): a book also brings publisher, summary, category, series and number (Open Library's fuller record and work, then Google Books for what's still empty; `worker/src/book.js`). A barcode that isn't a book goes to `POST /api/item/lookup` (`worker/src/product.js`): UPCitemdb's free lookup names it and says what kind it is; a movie is then looked up by title on TMDB (the `TMDB_KEY` secret) for year, studio, rating, running time, genre, summary and poster; a game gets its console, maker and box picture. Kept by barcode (found a year, not found 30 days), counts on `/ops`. Scan shows the answer card (`cvScanOutHtml`, shared by the app and the prototype), **Add it** fills every empty field (`applyLooked`), and a movie or game she typed in by hand is found by name with **Save it on …**. The free barcode site allows about 100 a day for everyone on Cloudflare's address; past that Scan says it's busy.
- **Sequels aren't "close enough"** (Jen, Dec 2, the first shelf import): names that differ only in a number (Toy Story 2 and 3, 101 and 102 Dalmatians, Part 1 and Part 2) no longer start unticked as **You have this**, on the import or on Add something.

## Find covers for books and games (Jen, Dec 2, version 0.57.0, built)

Jen, Dec 2: "She needs the video game lookup too. She isn't scanning any barcodes; do it like we did movies." Find covers now looks up every book, movie and game with no picture, by its title, one at a time, with Stop and Undo, the same way it did movies (version 0.54.0).

- **Where each comes from** (`worker/src/covers.js`, POST `/api/item/cover { kind, title, year | author | console }`): movies and TV sets on TMDB (as before); books on Open Library's search by title and author, then Google Books (no key); board, card and other table games on BoardGameGeek (`BGG_TOKEN`); video games on IGDB (`IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`, from a Twitch developer app; the sign-in token is kept in `api_tokens` and renewed when it runs out or is turned down). Puzzles keep their own photos.
- **Small covers only**: Open Library's medium size, Google's thumbnail, BoardGameGeek's thumbnail and IGDB's `cover_big` (264 × 374), never the full picture, so hundreds of them stay as small as the movie posters (w342). The server also refuses any picture over 1 MB.
- **No wrong boxes**: a board or video game is only taken when its name is the same as hers (BoardGameGeek's other names count; expansions don't). Several with her name: her year, else the one most people rated; a video game on her console first ("Wii" is not "Wii U"). The rest she takes a photo of (**See the 47 and take their photos**).
- **Gentle on each site**: the phone waits between lookups (movies and video games about 4 a second, books 1 a second, board games one every 2 seconds); a busy site waits 15 seconds and tries again, up to 3 times. The server allows 3000 an hour per phone.
- **A site not set up** answers `no_key`: the phone skips the rest of that kind and says so ("Board and card games weren't looked up: the board game site isn't set up yet. Ask Jen."), and goes on with the others.
- **/ops** shows each kind's lookups, found, busy and failures this month (`cover_usage`, migration 0012), which are off, and the click paths to turn them on (also in README, "Turn on board and video game covers").

## Questions for Jen

1. Her kits: what are they called, so the words fit? Is "Finished photo" and "In the box photo" right? **Kit is a kind of bucket; her first is Book Nooks; every item gets an optional Purchased from (Jen, Nov 30).** The photo words stay "Finished photo" and "In the box photo" unless Jen says otherwise.
2. Which kids get a name tag, and which birthdays are theirs? **Name tags are suggested from her Contacts, the same people Birthdays uses (Jen, Nov 30).**
3. Should a gift's **price** come out of a Gifts cash envelope (`MONEY-PROFILE-PLAN.md`), or stay a note? **A note; no link to a Gifts envelope for now (Jen, Nov 30).**
4. When she gives a gift away, should it leave the list or stay? **It stays, marked Given; a bucket can hide given ones (off unless she turns it on) (Jen, Nov 30).**
5. How does a birthday know who it is? **Who is this? on the birthday form, from her Contacts, the same name first, with New contact making both at once (Jen, Nov 30).**
