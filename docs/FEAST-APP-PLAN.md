# Feast Planner: a standalone app for families (plan, Dec 4)

Jen's ask (Dec 4): "A whole standalone feast planner app that families could use to function like a shared calendar app but preloaded with feast info. The feast page we built is like a starting point. But this would be multi user. It would allow individuals to track their second tithe wallets, join a family for shared scheduling, and invite friends in other families to join them for activities. We would preload it with speaking schedules, housing, restaurant, and activities from various sites. No cost, encrypted data, easy magic link or 'input this code' for signups and family joins. Write me up a plan document to take to another repo. And plan to let us easily integrate into mom's app for relevant info so she doesn't have to type twice."

**Status: plan only. Nothing is built. Jen answered all 17 questions on Dec 4 (part 11). **Moved Dec 4 to the Feast Planner repo (`NoliCommoveri/Fast-Plannr`, `docs/PLAN.md`), which keeps the up-to-date copy; this one stays as it was for Lifehack's part (part 8, sessions 9 and 10).** The app is **Feast Planner** at **feast.immotus.app**. It's **invite-only at first**: Jen starts the first families, then anyone with a family code or an invitation joins; one switch on `/ops` opens sign-up to everyone later.

How to read it: parts 1 to 3 say what people can do; parts 4 to 7 say how it's built; part 8 is how it joins up with Mom's app; parts 9 and 10 are the order of sessions; part 11 is Jen's answers.

**For Claude, starting the new repo's first session:**
1. This file is the plan. Save it as `docs/PLAN.md` in the new repo if it isn't there yet.
2. Add the **NoliCommoveri/Lifehack** repo to the session (read only). Copy the rules part 4 names from it (`public/js/core/holydays.js`, `dates.js`, the needed parts of `feast.js`, `families.js` and `tithes.js`, the sync and crypto code, `worker/src/gate.js`, `migrate.js`, `ops.js`) and their tests, and its CLAUDE.md as the start of this repo's (part 10 says what changes). Never change Lifehack from that session.
3. Do session 0 (part 10): the prototype first, then the foundations. Jen has no command line: everything she does is a tap on GitHub or in the Cloudflare dashboard, written as click paths in the README.
4. End with the recap for Jen (Lifehack CLAUDE.md section 2), about Feast Planner.

---

## 1. What people can do

**Sign up and get in (no passwords).**
- Type your email, get a link, tap it, you're in. Or, if the email is slow or you'd rather not wait, type the 6-digit code from the same email.
- Then your fingerprint (a passkey) unlocks the app on that phone from then on.
- A second phone or a tablet: on the first phone tap **Add a phone**, and type the 8-character code it shows on the new one (or scan the QR).
- A printable **recovery sheet**, as in Lifehack, for when every phone is lost.

**Families.**
- **Start a family** ("The Carsons") or **Join a family** with a code the family's organizer reads out or texts (or a link that opens the app with the code filled in).
- A family holds its members: people with their own accounts, and people without one (kids, a grandparent who won't use a phone), each just a name and kid or adult, as Lifehack's Families do.
- Everyone in the family sees and changes the family's plans. Each person's own things (wallet, journal, private plans) stay theirs.
- Leave a family, or (for its organizer) remove someone; the family's key changes so they can't read what comes after.

**The Feast, preloaded.**
- Pick your **Feast site** for the year from the list. The site's dates, hall, service times and (once posted) the **speaker schedule** are already there.
- **Where to stay**: the site's hotel list (with any group rate and the booking link), plus other lodging nearby. Tap one to make it your stay; add your check-in, check-out and confirmation.
- **Places to eat** and **Things to do** near the hall, with what others thought, kid and adult prices where known, and clean-food notes ("has turkey bacon", "shellfish on most of the menu"). Save the ones you like to your list; add your own.

**The shared calendar (the planner).**
- Each day of the trip, travel days too: **Breakfast, Lunch, Dinner, Services, Church activity, Other**, as Lifehack's planner has them. Pick from the site's places and activities instead of typing.
- Each item is **Just me**, **My family**, or **Invited** (with friends from other families).
- Services show the speaker from the site's schedule; a change to the schedule shows up for everyone.
- Print a day or the whole trip.

**Invite friends in other families.**
- On any plan, **Invite**: pick friends you've connected with, or send a link or code.
- They answer **Going**, **Maybe** or **Can't**, with how many adults and kids, so the plan shows "About $140 for 3 families (6 adults, 7 kids)".
- Chat-free on purpose: one short note per plan, no message threads (it's a planner, not a group chat).
- **Friends going** to your site (and other sites) show on the Feast page, once both sides agree to be friends.

**Second tithe wallet (each person's own).**
- Your balance, what you put in from each paycheck, and what you've spent, by Feast category (Lodging, Food, Travel, Entertainment, Gifts, Other, plus your own).
- **Log Feast expense** from any plan or place, with a receipt photo.
- **Shared costs**: "I paid dinner for all three families": split even, by people (kids at half), or by amounts; who still owes, paybacks, I'll cover it, and what someone paid for you. The same rules Lifehack has.
- Nobody else sees your wallet, not even your family, unless you choose **Share my Feast budget with my family** (totals only).
- It never polices anyone: going over says so and saves anyway (Lifehack's rule).
- **I track my tithes elsewhere** (Jen, Dec 4): anyone can turn this on in Settings. The wallet, its tile and Log Feast expense go away for them; shared costs still work (what others owe them, what they owe). Mom uses it, because her own app keeps her second tithe; with her apps linked (part 8), a shared cost from Feast Planner shows up in her own app, where one tap logs it as a second tithe expense.

**Works with no signal.** The whole app is kept on the phone, as Lifehack is. Changes sync when signal comes back.

**Kids' version (Jen, Dec 4).** A kid in a family can have their own simpler Feast Planner on their own phone or tablet, run by their parents:
- **Getting in:** a parent taps **Set up Emma's phone** on the kid's name in the family. The kid's phone shows a code; the parent types it (or scans it), both see the same 6 digits, and the parent taps **Yes**. No email, no password, nothing the kid types but a 4-digit PIN (or the phone's fingerprint).
- **What the kid sees:** big buttons, three screens: **Today** (what the family's doing, the service and speaker, where they're eating), **My Feast money**, and **The whole Feast** (the family calendar, day by day).
- **My Feast money:** their own little wallet. Money in from **a parent** ("Dad gave you $40 of Feast money"), **a gift** (Grandma) or **their own** (saved up). They log what they spend (big number pad, a few picture categories: Food, Fun, Gifts, Souvenirs, Other) and see what's left as a jar emptying. Going over says "That's more than you have. Ask a parent." and saves anyway, never blocked.
- **Parents see the kid's wallet**, always; **brothers and sisters don't** (Jen, Dec 4). Each kid's wallet has its own key, locked for that kid and each adult in the family. A parent can add money in, fix an entry or undo one. Money a parent gives a kid comes out of that parent's own wallet as a Feast expense ("Gave Emma Feast money"), so it's typed once.
- **Calendar edit access, locked or unlocked per kid**, by a parent on the kid's name: **Can change the family's plans**, on or off.
  - **Off (the start):** the kid sees everything the family plans and can tap **Ask to add** ("Can we go to Dino Mini Golf on Tuesday?"). Parents get it with **Add it** or **Not this time**, and the kid sees the answer.
  - **On:** the kid adds and changes family plans like anyone in the family. Each change shows who made it.
  - Either way the kid can always keep **their own** plans (Just me), like "Meet Ava at the playground at 3".
- **Invitations** (Jen, Dec 4): a kid with calendar editing on can tap **Invite Ava's family**, but it goes to a parent first, with **Send it** or **Not this time**; nothing reaches another family without a parent's OK. With editing off, it's an **Ask to add** like any other. Invitations from other families come to the parents; the kid sees "Ava's family invited you".
- **Any age** (Jen, Dec 4): no age limit in the app; a parent sets up the kid's phone when they think the kid is ready.
- **A birth date is optional** (Jen, Dec 4): with one, kid or adult (for costs) works itself out and they turn adult at 18, as in Mom's app; without one, a parent picks kid or adult.
- **Grows up by itself:** at 18 (or when a parent taps **Make Emma an adult**), the kid can add an email, and their wallet moves to their own key.

---

## 2. Who sees what

| Thing | Who can read it | Encrypted so the server can't? |
|---|---|---|
| Feast sites, dates, halls, service times, speaker schedules, hotel lists, places, activities, reviews | Anyone (it's public info) | No: it's the shared catalog |
| Your wallet, expenses, receipts, journal, Just-me plans | You (all your phones) | Yes, your own key |
| A kid's wallet | That kid and the family's adults (not brothers and sisters) | Yes, the kid's own wallet key |
| A kid's own plans and asks | The kid and the family's adults | Yes, the family key |
| Family plans, members, stays, saved places, shared costs within the family | Your family's members | Yes, the family key |
| An invited plan | Everyone invited | Yes, that plan's own key |
| Your email | The server, to send sign-in links | Kept for sign-in only; never shown to anyone |
| Your display name and family name | Families and friends you've joined | Yes (inside the family or friend record) |

What the server can always see: that an account exists, its email, which accounts are in which family and invited to which plans (it has to, to pass keys along), sizes and times. Not names, places, plans, money or notes.

---

## 3. What it never does

- No ads, no selling data, no tracking, no fees for users.
- Never asks anyone to type a password.
- No email, sign-up or public profile for kids. A kid is added by a parent, gets in only through a parent's phone, and nothing about them is seen outside their family.
- Never decides what anyone owes in tithes.
- Never shows one family's plans to another unless they were invited.

---

## 4. How it's built (same as Lifehack, on purpose)

Everything Jen already knows how to run, so there's nothing new to learn:

- **One Cloudflare Worker** serves the app and the API from one address (`feast.immotus.app`). Deploys happen when Jen merges a pull request on GitHub.
- **D1** database for accounts, families, encrypted records and the catalog. **R2** for receipt photos (encrypted) and catalog pictures.
- **No build step** app: plain HTML, CSS and JavaScript modules, a service worker for offline, installable to the home screen.
- **Migrations apply themselves** (Lifehack's `worker/src/gate.js` pattern, copied over), and **`/ops`** with the `OPS_TOKEN` secret shows migrations, health and counts.
- **A clickable prototype first**, in the new repo's `public/prototype/`, published on claude.ai, as Lifehack does it.
- **Jen never runs a command** (part 10 carries the new repo's CLAUDE.md).

### Copied from Lifehack, not rewritten

These are plain rules with no screens, already tested, and the same in both apps so Mom's app and Feast Planner agree on every date and dollar:

- `core/holydays.js` (holy-day dates, the Feast's days), `core/dates.js`
- `core/feast.js`'s rules: stays, places (items, menus by weekday, stars, costs for a group), the planner's slots, services, shared costs and paybacks, gifts
- `core/families.js`: kid or adult on a day, heads for a cost
- `core/tithes.js`'s second tithe parts: Feast categories, going over, the tithe year
- Lifehack's sync engine (field-by-field merge, one record per thing, newer edit wins safely) and its encryption helpers (AES-GCM, passkey PRF unlock, recovery sheet)

Copied once, then kept in step: a change to one of these in either repo goes into the other in the same week (a line in each repo's CLAUDE.md says so). A shared package would need a build step or npm, which Jen can't run, so copying is the honest choice.

---

## 5. Sign-in and keys (the hard part, in plain words)

Lifehack has one household and one key. Feast Planner has many people, many families and plans shared across families, so it needs a key for each:

- **Each person** has their own key pair, made on their first phone, never sent anywhere readable. Their phones unlock it with the fingerprint (passkey) or a 6-digit PIN; the recovery sheet holds it too.
- **Each kid's wallet** has its own key, locked for the kid and the family's adults only, so brothers and sisters can't open it.
- **Each family** has a family key. When someone joins, a family member's phone locks the family key for the new person's public key. The server only ever passes it along, locked.
- **Each invited plan** has its own key, locked for each person invited.
- Leaving or being removed makes a new key for what comes next (Lifehack's "Removing a phone locks it out", per family).

**Email sign-in and the keys are two different things.** The link or code proves who you are and lets the server hand you your locked data. Your fingerprint, PIN, another of your phones, or your recovery sheet then unlocks it. So:

- **New phone, old phone still around**: sign in by email, then type the code your old phone shows. Done.
- **Every phone lost, recovery sheet kept**: sign in by email, scan the sheet.
- **Every phone lost, no sheet**: your own wallet and journal are gone (that's what "the server can't read it" means), but your family can let you back in: any family member's phone sees "Sam's new phone wants back in", checks the 6 digits match, and taps **Let them in**. Family plans and shared costs come back. The app says this plainly at sign-up, next to **Print my recovery sheet**.
- Synced passkeys (Google Password Manager on Android, iCloud Keychain on iPhone) carry the unlock to a new phone of the same kind by themselves, where the phone supports it; the code and sheet cover the rest.

**Sending the email.** Cloudflare can't send email to just anyone for free by itself. Plan: **Resend's free tier** (3,000 emails a month, 100 a day) with its key as a secret Jen adds in the Cloudflare dashboard. If that's ever used up, sign-in falls back to **Join with a code** from a phone already signed in, and `/ops` says so in red. (Jen, Dec 4: email link or code, with Resend.)

**Join codes.** 8 characters, no look-alike letters (no 0/O, 1/I), case doesn't matter. A family code works for 7 days and for as many people as the organizer allows (default 10); **New code** turns the old one off. A sign-in code works once, for 15 minutes. Five wrong tries locks that code for an hour. Rate limits per address, as Lifehack has.

---

## 6. Records (one per thing, so two phones never clash)

Same names and fields as Lifehack wherever the thing is the same, so moving data between the apps is a copy, not a translation.

**Server tables (plain):** `accounts` (id, email, created, last seen), `devices` (per account, public key), `families` (id, created), `family_members` (family, account, role: organizer or member, locked family key), `shares` (plan id, account, locked plan key), `friends` (two accounts, agreed both ways), `codes` (sign-in, family join, add a phone; hashed, with expiry and tries), `records` (owner: account, family or share; id; kind; version; encrypted blob), `files` (R2 keys, sizes), and the catalog tables below.

**Inside the encrypted records**, the kinds and their fields, matching Lifehack:

| Kind | Fields | Lifehack's matching record |
|---|---|---|
| `feast_trips` | year, site (a catalog site id or her words), leave, home, going, svc | `feast_trips` |
| `feast_stays` | year, name, address, phone, checkIn, checkOut, confirm, cost, booked, note, **catalogId** | `feast_stays` |
| `feast_places` | year, kind (eat or do), name, cat, costAdult, costKid, items, starsThem, starsUs, ate, did, again, where, link, note, went, **catalogId** | `feast_places` |
| `feast_plans` | year, date, slot, at, place, stay, friend, words, time, until, who, cost, note, **visibility** (me, family, invited) | `feast_plans` |
| `services` | date, slot, kind, time, speaker, speakerText, status, note | `services` |
| `feast_friends` | year, name, site, note, **accountId** (when they're a Feast Planner friend) | `feast_friends` |
| `feast_shared`, `feast_backs`, `feast_gifts` | as Lifehack | the same |
| `wallet_moves` | date, amount, note (money put into second tithe) | Lifehack's paychecks' 10% and `tithe_moves` |
| `wallet_expenses` | date, catId, amount, over, note, place, stay, plan, photos | `tithe_expenses` |
| `wallet_plan` | year, mode, total, cats | `holy_plan`'s `feast` part |
| `feast_journal` | year, date, at, text, photos | `feast_journal` |
| `members` | name, kidAdult, born (optional), accountId (if they have one), **canEdit** (a kid's calendar access, set by a parent) | Lifehack's people in a family |
| `kid_money` | kid (member id), date, kind (in or spent), from (parent, gift, own), cat, amount, over, note, **parentExpense** (the parent's wallet expense it came from) | none (new) |
| `plan_asks` | kid, date, slot, place or words, note, answer (added, not this time, or waiting), plan (the plan made from it) | none (new) |

The new field **catalogId** ties a saved stay or place to the catalog's entry, so when the catalog's hours, phone or menu change, everyone's saved copy can offer the update ("The Crab Shack changed its hours. Update?"), never overwriting their own notes.

---

## 7. The preloaded catalog

Public, plain, read by everyone, cached on phones for offline. One set per Feast site per year.

| What | Where it comes from | How it gets in |
|---|---|---|
| Holy-day dates and Feast days | The holy-day table in `core/holydays.js` (already in Lifehack) | Copied in |
| Feast sites: city, hall, address, service times | COGWA's Feast pages, each year | **Admin page**: Jen pastes the page or list; Claude Haiku reads it into rows; Jen checks each one and taps **Publish**. A scheduled Haiku web search (Lifehack's H3 idea) can find new posts by itself and put them in Jen's queue, never live without her OK. |
| Speaker schedules | Each site's posted schedule | The same admin page, plus a **site helper** role: a trusted person at each site Jen names, who can paste or fix that site's schedule from their phone. Speaker names matched to COGWA's minister list (the same list Lifehack's Bible study uses). |
| Hotels | Each site's housing list (group rates, booking links, cut-off dates) | Admin page, as above |
| Restaurants and activities | **OpenStreetMap** (free; no key) within a set distance of the hall, refreshed weekly | The Worker pulls them by itself; Haiku adds a short clean-food note and a category only when the menu is public |
| Reviews and tips | People using the app | **Suggest a place** and a 1 to 5 star "what we thought" from anyone signed in; shown as "4.6★ from 23 Feast families" once 3 or more rate it. Jen (or the site helper) can hide one. |

**Not copied:** anything behind a members-only sign-in (COGWA's member pages), Google or Yelp reviews (their terms forbid it, and Google's place data costs money). Every catalog entry links back to where it came from.

### Rate these places: a public page (Jen, Dec 4)

A page anyone can open, no app and no sign-in, at **feast.immotus.app/rate** (and `/rate/<site>` for one Feast site), so ratings come in from everyone at the Feast, not only families using Feast Planner.

**Open year-round** (Jen, Dec 4), so places rated after one Feast help plan the next. Each rating keeps its year; ratings over 2 years old count half, and over 5 years old drop off the number (still on the admin page).

**What someone sees**
- The Feast site (picked from COGWA's list, or already picked from the link), then its **Places to eat** and **Things to do** in two tabs, with a search box and the categories as chips (Breakfast, Seafood, Outdoors…).
- Each place: name, category, about how far from the hall, and its rating so far.
- Tap one: **How was it?** 1 to 5 stars, big enough for a thumb. Then, all optional: **Clean food tips** (chips: "Turkey or beef bacon", "Most dishes have shellfish", "Pork in a lot of dishes", "Asked and they'll swap it", and a short line in their own words), **Good for kids?** (Yes / Some / No), **About how much each?** (adult and kid), **Would you go again?** and a short note (200 characters).
- **Send**, then "Thanks! Your rating counts toward 4.6★ from 24 people." and **Rate another**.
- **Not on the list?** lets them type a place's name and town; it goes to Jen's (or the site helper's) queue, never straight onto the list (Jen, Dec 4).
- A line at the bottom: "Plan your whole Feast with your family: Feast Planner" with how to get in (invite-only for now, so: "Ask someone who uses it for a family code").

**Getting it to people:** a QR code card for each site, printable from the admin page ("Rate the places you've been. Scan me."), to share in the site's announcements, a group text or on a table at the hall. Jen prints it from the admin page; nothing to install.

**What's kept, and nothing else**
- The stars and the optional answers, the place, the day.
- No name, email, phone or location. No accounts, no cookies that follow anyone.
- To stop someone rating the same place over and over: the browser remembers what it rated (on that phone only), and the Worker keeps a scrambled code of the address it came from (a one-way hash, with a salt that changes every day, so it can't be turned back into the address or tied together across days). One rating per place per address per day; a second one replaces the first.
- **Cloudflare Turnstile** (free, no puzzles for real people, nothing to install) on Send, so bots can't flood it. Rate limits per address, as the app has.

**Keeping it honest**
- Every public rating is tagged **public** and kept apart from app families' ratings underneath, but **shown as one number** (Jen, Dec 4): "4.6★ from 31 people" counts both; tapping it shows the split ("18 Feast Planner families, 13 others").
- A place shows a public rating only once **3 or more** have come in, so one person can't make or break it.
- Notes and typed clean-food lines are held until Jen or that site's helper taps **OK** on the admin page (stars and chip answers count right away; Jen, Dec 4). A batch of near-identical ratings in a short time (the same few addresses, all 1★ or all 5★) is held for a look and shown on `/ops`.
- **Hide** on any rating, on the admin page. A place owner can't remove ratings, but Jen can.
- Words on the page: "Ratings come from people at the Feast. They're opinions, not checks of the kitchen."

**How it feeds the app**
- Public ratings go into the same public catalog as the app's (part 7), so everyone in Feast Planner and Mom's own app (session 9 of part 10) sees them, with the clean-food tips and kid prices too: nobody types them twice.
- A family in Feast Planner who rates a place in the app counts once, not again on the public page if they use both (the app rating wins for that family).

**Records (public, plain, in the catalog):** `ratings { place, site, year, source: 'public' | 'app', stars, kids, costAdult, costKid, again, tips: [chip], tipText, note, held, hidden, day, who: hashed address or family id }`. Only counts and the held notes ever show on `/ops`.

**Other church groups' sites** (UCG, LCG and others keep the Feast too): the catalog has an `org` field from day one so they can be added later without changes. COGWA only to start (Jen, Dec 4).

---

## 8. Joining up with Mom's app (so nobody types twice)

The rule: **each kind of thing has one home**, and the other app shows it.

| Thing | Its home | The other app |
|---|---|---|
| Her second tithe money (balance, paychecks, bank, tithe moves, Feast expenses) | **Lifehack** (her bank is there) | Mom turns on **I track my tithes elsewhere** in Feast Planner (Jen, Dec 4), so it has no wallet for her |
| Her Feast expenses | **Lifehack** (Log Feast expense) | A shared cost she logs can also go to the family in Feast Planner, so others see what they owe |
| Feast site, dates, services, speakers, hotel list, places to eat, things to do | **Feast Planner's catalog** | Lifehack reads it: no typing |
| The family's plans, invitations, who's going | **Feast Planner** | Lifehack's planner and Friends going show them, tagged "From Feast Planner" |
| Her own stays, places, plans, journal | Either; once linked they're the same records | Kept the same both ways |

### Step 1: Lifehack reads the catalog (no account needed)

The catalog is public, so Lifehack can read it straight from Feast Planner's address:
- **Feast site** (Lifehack's planned H3): pick from Feast Planner's site list instead of building a separate Haiku search in Lifehack.
- **Services**: the speaker schedule fills in each Feast service's planned speaker by itself.
- **Places to eat / Things to do**: **Add from the Feast list** shows the catalog's places near her site; one tap copies one in with `catalogId` set.
- **Where I'm staying**: the site's hotel list, one tap to add.

**Jen, Dec 4: Lifehack waits for this.** Lifehack's planned "Find places with AI" and H3 (Feast site from COGWA's list) aren't built in Lifehack; they come from Feast Planner's catalog in session 9. Lifehack's next session moves on to Sabbath services all year (`SERVICES-PLAN.md` S1).

### Step 2: Link her Feast Planner account (two-way)

- Jen makes Mom's Feast Planner account with her and joins the family. **Mom uses both apps** (Jen, Dec 4): Feast Planner on her phone too, and her own app, with everything the same in both.
- In Lifehack: **Feast → Link Feast Planner**. Lifehack shows the same "add a phone" code screen Feast Planner uses; Feast Planner on any of Mom's family's phones (or Jen's) shows **Let Lifehack in?** with the 6 matching digits. Yes gives Lifehack a device key for Mom's Feast Planner account.
- That link is kept as one encrypted Lifehack record, so **her phones and helper phones both have it** (CLAUDE.md rule 1b: nothing works only on her phone). A helper phone can link, unlink and see what's linked.
- From then on, at each Lifehack sync, Lifehack's phone code also syncs her Feast Planner records, decrypting on the phone (the servers never see them in the clear; neither server talks to the other).
- Each record that came from Feast Planner keeps `fpId` (its Feast Planner id), so a change on either side updates the same one and nothing is ever doubled.
- Changes merge field by field, the way Lifehack's sync already does; a change and a delete at once keep the change.
- **Unlink** stops it; what's already in Lifehack stays.

### What Lifehack needs (later, its own sessions, prototype first)

- A **Feast Planner** line on the Feast page and in Settings (linked or not, last synced).
- **Add from the Feast list** on Places to eat, Things to do and Where I'm staying.
- Speakers filled in on Feast services from the catalog.
- "From Feast Planner" tags on plans, and invited plans with who's going.
- A small `fpclient.js` in Lifehack's phone code (sync and keys for Feast Planner), and `fpId` on the Feast records.
- Feast Planner's API allows Lifehack's address (lifehack.immotus.app) to call it.
- Nothing needs a Lifehack migration: the link and `fpId` are inside her encrypted records.

These go into Lifehack's prototype and the README's roadmap only when Jen says to start them (CLAUDE.md rule 3).

---

## 9. Free, and what "free" can carry

| Part | Free allowance | About how many people |
|---|---|---|
| Cloudflare Workers | 100,000 requests a day | About 2,000 people using it daily if each phone syncs on open, on change and every 5 minutes while open (not every minute as Lifehack does) |
| D1 | 5 GB, 5 million reads a day | Tens of thousands of families |
| R2 | 10 GB | About 20,000 receipt photos at Lifehack's size |
| OpenStreetMap | Free, with fair use | Weekly pull per site is well within it |
| Resend email | 3,000 a month, 100 a day | 100 sign-ins a day; the rest use codes |
| Cloudflare Turnstile | Free | Every public rating |
| Claude Haiku (catalog reading only) | Not free: about a few dollars a year | Uses the Lifehack key or its own |

If it grows past this during the Feast, Cloudflare's paid Workers plan is $5 a month and lifts every limit here far beyond need. `/ops` shows each count against its limit, amber at 70%. Users never pay.

---

## 10. Sessions (each is prototype first, then the app, one pull request)

| Session | What people can do after it | Behind the scenes |
|---|---|---|
| **0. Foundations** | Open the app's address and see the prototype | Repo, Worker, D1, R2, migrations that apply themselves, `/ops`, copied Lifehack rules and tests, CLAUDE.md, README click paths |
| **1. Sign up** | Sign up with an email link or code, set a fingerprint and PIN, print a recovery sheet, add a second phone | Accounts, devices, codes, Resend, rate limits, personal key |
| **2. Families** | Start a family, join with a code or link, add kids and others without accounts, leave or remove | Family keys, key change on leaving, family-recovery (Let them in) |
| **3. Catalog: sites and services** | Pick a Feast site; see its days, hall, service times and speakers | Catalog tables, admin page with Haiku reading, site helper role |
| **4. The family planner** | Plan each day with the family: meals, services, activities; print a day or the trip | Planner records, visibility, family sync |
| **5. Catalog: stays, places, activities** | Browse hotels, places to eat and things to do near the hall; save them; suggest and rate | OSM weekly pull, clean-food notes, catalogId updates |
| **5b. Rate these places** | Anyone, with no app, rates places at their Feast site from a link or QR card; ratings show in Feast Planner (and later Mom's app) | The public `/rate` page, Turnstile, held notes on the admin page, the printable QR card |
| **6. Second tithe wallet** | Set your Feast budget, log money in and expenses with photos, see what's left | Personal records, photos in R2 |
| **7. Friends and invitations** | Connect with friends, invite them to a plan, see Going / Maybe / Can't and the group cost | Friend links, plan keys, shares |
| **7b. Kids** | Set up a kid's phone, give them Feast money, lock or unlock their calendar editing, see and answer their asks | Kid devices with a parent's OK, kid records, the server's edit check |
| **8. Shared costs** | Split a cost across families, track paybacks, I'll cover it, gifts | Copied Lifehack rules, cross-family shares |
| **9. Lifehack reads the catalog** (Lifehack repo; replaces its own Find places with AI and H3) | In Mom's app: pick her site, add places and hotels from the Feast list, speakers filled in | CORS, catalog API, Lifehack prototype first |
| **10. Lifehack link** (both repos) | In Mom's app: her family's plans and invitations show up; what she adds shows in Feast Planner | fpclient, fpId, two-way merge |
| **11. Polish** | Offline everywhere, print the whole trip, the journal | Service worker, print pages |

Sessions 9 and 10 change Lifehack, so they follow Lifehack's CLAUDE.md (prototype and app together, side-by-side check when Jen asks).

### The new repo's CLAUDE.md (to paste in at session 0)

Start from Lifehack's sections 1 (no command line), 1b (adapted: "never gate anything on one person's phone"), 2 (recap for Jen) and 3 (the prototype is the plan, match exactly), with these changes:
- Users are **families**, not Mom. Words in the app say "you", not "her".
- Add: "A kid's calendar lock is checked by the server on every save (with it off, a kid can save only their own plans, asks and wallet entries), never only on the kid's phone."
- Add: "Copied rules (`core/holydays.js`, `core/dates.js`, `core/feast.js`, `core/families.js`, the second tithe parts of `core/tithes.js`, sync and crypto) stay the same as Lifehack's. A change to one goes into Lifehack too, the same week."
- Add: "Nothing is published to the catalog without Jen's or a site helper's OK."
- Add: "Never copy anything from behind a sign-in, and link every catalog entry to its source."

---

## 11. Jen's answers (Dec 4)

1. **Name and address:** Feast Planner, at feast.immotus.app.
2. **Who can sign up:** invite-only at first; a switch on `/ops` opens it later.
3. **Church groups:** COGWA's sites only to start; others can be added later.
4. **Sign-in:** email link or 6-digit code, sent with Resend's free tier (Jen makes the account and adds its key in the Cloudflare dashboard, click path in the new repo's README at session 1).
5. **The catalog:** Jen runs the admin page and can name site helpers who keep their own site's schedule and hotels up to date.
6. **Mom's app:** waits for Feast Planner's catalog rather than building Find places with AI and H3 itself.
7. **Mom:** uses both apps.
8. **Mom's money:** an **I track my tithes elsewhere** option for anyone, which Mom uses; her own app keeps her second tithe.
9. **Ratings:** from all families (once 3 or more rate a place), plus your own family's.
10. **Kids' ages:** a birth date, optional; kid or adult picked by hand without one.
11. **Kids' phones:** any age; a parent decides.
12. **Kids inviting other families:** a kid with editing on can, but a parent OKs it first.
13. **Brothers and sisters:** can't see each other's wallets; only parents can.
14. **Public ratings:** one number counting app families and public raters together, with the split a tap away.
15. **Typed notes and tips on the public page:** shown only after Jen or a site helper OKs them.
16. **Places not on the list:** the public can suggest them, held for an OK.
17. **When the page is open:** year-round; older ratings count less.
