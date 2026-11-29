# My Collection (plan, Nov 29)

The name is **My Collection** (Jen, Nov 29). Each thing in it is an **item**.

Jen's ask (Nov 29), planned here, not built yet:

> She buys things she forgets she already has. She needs to put in everything she owns now, by name, with photos and a purchase date. Then, in the store, she starts typing a name and sees a filtered list with photos to check if it's the same one.

Three uses so far:

- **Her kits** ("book books"): she buys them and forgets which ones she has and which she hasn't done. Each has a **finished photo** and an **in the box photo** (both optional) and a **bought** date.
- **Gifts for Jen's kids:** dinosaurs for one, Minecraft things for another, books for a third.
- **Books:** photograph the ISBN barcode, get the title and author, and hear whether she already has it, or add it.

Plus **tags**: names (each kid), Toy, Electronic, Plushy… She can add new ones. The same thing can have several tags, so a noisemaker dinosaur is in both "Dinosaurs" and "Electronic".

Nothing here changes until Jen OKs it. Then it goes into the prototype first, then the app (CLAUDE.md rule 3).

---

## Where it fits

- **More → My Collection** is a new tile.
- **Add → Something I bought** is a shortcut.
- **On a birthday** (More → Birthdays → a person), a **Gifts** line lists the items tagged with that person's name and **+ Add a gift**. My Collection uses the birthday names, so the kids' tags come from there.
- **Helper phones:** My Collection isn't bank data, so it syncs like everything else. Jen's phone can check "do we already have this dinosaur?" in the store too. With **Make changes** on, Jen can add items too.

## The screens

### My Collection (the main page)

1. **A search box at the top**, ready to type: "Type a name, or scan".
   - Next to it, **Scan** (camera icon) reads a book's ISBN or any barcode.
2. **Buckets as tiles** under it, like More and Tithes, each with its count: "Book books 23", "Dinos (for Kid A) 11", "Minecraft 8", "Books 31", "Electronic 6". Then **+ New bucket**.
3. Typing filters as she types, across her whole collection: by name, author, tag or note. Each row shows:
   - a small photo,
   - the name,
   - its tags as small labels,
   - "Bought 3/12/2026",
   - "Done" or "Not done yet" for kits,
   - a big **See photos** button. It opens the photos full screen, swipe between finished and in the box, the same viewer as lab reports.
4. When nothing matches: **"Not in your collection yet." + Add it** (the name she typed is already filled in).

### A bucket

- A tile opens the items in that bucket, newest first, with the same search box. The search is limited to the bucket, with "Search everything" one tap away.
- **What a bucket is:** a name plus one or more tags. It shows everything that has **any** of its tags.
  - "Electronic" shows everything tagged Electronic.
  - "Gifts for Kid A" shows everything tagged Kid A.
  - The noisemaker dinosaur, tagged Dinosaur + Electronic + Kid A, shows in all three tiles, but it's **one item**. Changing it once changes it everywhere.
- A bucket can also filter **Not done yet**, for kits to do.
- **Change bucket:** name, its tags, its color, and its order on the page.

### Add or change an item

- **Name** (required)
- **Photos** (both optional), each opening the camera or gallery. The labels are Jen's call; the plan's working words are:
  - **Finished photo**
  - **In the box photo**
- **Bought** (date, today unless changed)
- **Tags:**
  - chips for her tags, tap to add;
  - **+ New tag** types a new one inline;
  - opening Add from inside a bucket starts with that bucket's tags.
- For kits: **Done?** with the day she finished.
- Optional, under **More**:
  - **For** (a person: their name tag)
  - **Where** (store)
  - **Price**
  - **Note**
  - **Barcode / ISBN** (filled when scanned)
- **Save** (with Undo) and **Delete** (with Undo).

Before saving, Lifehack checks for **same name or same barcode**: "*Raptor Roar* is already in your collection (bought 3/12). Add another anyway?", with See photos.

### Scan: books and anything with a barcode

1. **Scan** opens the camera, the same as scanning a recovery sheet's QR code. It reads the ISBN barcode on a book's back (the one starting 978 or 979) and the UPC on a toy's box. If the phone can't scan, she can **type the ISBN** instead.
2. **Already have it** (same ISBN or barcode, or for a book the same title and author): a big answer, **"It's in your collection"**, with its photo, when she bought it and its buckets.
3. **A book she doesn't have:** Lifehack looks the ISBN up and shows:
   - the cover,
   - the **title**,
   - the **author**,
   - the year,
   - the number of pages.

   Then **"Not in your collection yet." Add it**: the name, author, ISBN and cover are already in, the Book tag is on, and she picks the rest (For Kid A, the Books bucket). The cover is saved as its in the box photo, so it shows offline later.
4. **A toy she doesn't have:** a toy barcode can't be looked up for free reliably, so Lifehack asks her to **name it and take a photo**. The barcode is saved, so the next time she scans the same box it says **"It's in your collection"**.
5. **No signal in the store:** scanning still finds things she already has (saved on the phone). Looking up a new book's title waits for a signal; she can save it by its ISBN and the title fills in later.

### Tags

- **More → My Collection → Tags** (and **+ New tag** wherever tags are picked):
  - add,
  - rename (renaming changes it everywhere),
  - merge two ("Dino" into "Dinosaur"),
  - delete (it comes off every item; a bucket left with no tags asks for one).
- Starting tags she can keep or delete: Book, Kit, Toy, Electronic, Plushy, Dinosaur, Minecraft, Gift. **The kids' names come from Birthdays.** Jen tells Claude which birthdays to start with; Claude never guesses names.

## How it's built (for Claude)

### Records

All encrypted and synced, like everything else:

- `collection`: `{ name, tags: [tagId], bought: date, done: date | null, photos: { finished: file | null, box: file | null }, isbn, barcode, author, year, pages, forWho: tagId | null, store, price, note }`
- `collection_tags`: `{ name, kind: 'person' | 'plain', birthdayId? }`
- `collection_buckets`: `{ name, tags: [tagId], notDoneOnly, color, order }`

How they connect:

- Collection items point at tags. Buckets are saved searches of tags. That's what lets one thing show in many tiles. The rest of the app's way of syncing works as is: one record per thing.
- Photos use the photo path that receipts and lab reports already use: shrunk on the phone, locked, stored in R2 and sent on Wi-Fi. They're kept on the phone up to the same 60 MB limit and fetched again when opened. Thumbnails are a small extra copy, so a list of 100 items doesn't download 100 full photos.
- The math lives in `core/collection.js`:
  - search (accents and case ignored, matching word starts first),
  - "already have it" (same barcode → same ISBN → same title + author → name close enough),
  - bucket contents,
  - tag merge.

  Each with tests.

### Book lookup

- The phone can't reach other sites (the app's security rules allow its own server only), so the lookup goes through the Worker, as recipe import does: `POST /api/book/lookup { isbn }`.
  - The Worker asks **Open Library** (free, no key) for the title, author, year, pages and cover, and **Google Books** if Open Library has nothing. It returns those, plus the cover as an image.
  - Only the ISBN leaves the phone, never her list. A limit of 60 lookups an hour keeps a stuck phone from hammering it. Answers are cached for 30 days by ISBN (books don't change), in the database, with no record of who asked.
- `/ops` shows lookups this month and how many found nothing (counts only).
- Scanning uses the phone's own barcode reader (the one already used for QR codes) with the formats ean_13, ean_8, upc_a and upc_e. A 978/979 code is a book (ISBN-13). ISBN-10 is turned into 13 so both match.

### Database changes

No Worker table for her things (they're records like the rest). One new Worker table, the ISBN cache, is added the usual way: a new numbered migration that applies itself on the first request after the merge.

## Order to build (after Jen OKs it)

| Session | Builds | She can then |
|---|---|---|
| 1 | Prototype of all the screens above; Jen clicks through | (Jen sees it on her phone first) |
| 2 | My Collection, buckets, tags, photos, search, Add and Change | Put in her kits with photos, make buckets, search in the store and see the photos |
| 3 | Scan and book lookup, "It's in your collection", the Gifts line on Birthdays | Scan a book's barcode and know if she has it, or add it with the title already in |

## Questions for Jen

1. Her kits ("book books"): what are they called, so the words fit? Is "Finished photo" and "In the box photo" right?
2. Which kids get a name tag, and which birthdays are theirs?
3. Should a gift's **price** come out of a Gifts cash envelope (`MONEY-PROFILE-PLAN.md`), or stay a note?
4. When she gives a gift away, should it leave the list ("Given to Kid A, 12/25") or stay so she remembers she gave it? The plan suggests: it stays, marked **Given**, so she never buys it again.
