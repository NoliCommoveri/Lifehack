# Holy Days: the Feast trip (plan, Nov 30)

Jen's asks (Nov 30), planned here. **H1 built Dec 2 (version 0.49.0); H2 and H3 not built yet.** Phase 13 in the roadmap (`PROPOSED-FIXES.md`, Fix 14), after Car and big purchases (`CAR-AND-PURCHASES-PLAN.md`; Jen moved that ahead, Nov 30). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required, every "done" date can be set to an earlier day, everything can be changed or removed, and tithes are never policed (Jen, Nov 30: Lifehack records what she did; it never decides what she owes).

Feast **money** stays where it is, in Tithes (the Feast plan, second tithe expenses, Second tithe left at the Feast). This plan adds everything else about the trip.

## What she'll be able to do

- Open a new **Holy Days** tile on More: this year's holy days, and the **Feast** trip (other holy days can get their own things later).
- Pick the **Feast site** she plans to go to, from COGWA's list for that year once it's published, or type one in.
- Keep **where she's staying**: the hotel or housing, its dates and cost.
- Keep a list of **places to eat and things to do** (like dino mini golf), and tick them off as she goes.
- Keep track of **shared costs**: what Jen and her sister owe her, and what they paid for her.
- Keep a list of **friends going** to the Feast, and to which site.
- Look back at **past years**.

---

## 1. The Holy Days tile

More gets a **Holy Days** tile (the sunset icon) where the list of tiles has room. Its page:

- **This year's holy days**: each with its date and "in 47 days" (from `core/holydays.js`; "estimated" until COGWA publishes them, as on the calendar). Tapping one opens that day on the calendar.
- **Feast of Tabernacles** card at the top while the Feast is coming or going on: the site, the dates, the countdown, where she's staying, and **Open**. After the Last Great Day it moves under **Past Feasts**.
- A link both ways with Tithes: the Feast card has **Feast money →** (opens Tithes' Feast plan), and Tithes' Feast tile gets **Feast trip →**.
- **Past Feasts**: one row per year ("2026 · Panama City Beach, FL · Hampton Inn"), each opening that year's trip as it was, still changeable.

The Holy Days page is where other days' things go later (a Passover service, Unleavened Bread recipes and so on); nothing for them now.

## 2. The Feast trip page

One page per Feast year (Holy Days → Feast). Each part is a card, and each card is empty with an offer until she uses it ("Would you like to add where you're staying?"), never a demand.

### Where

- **Feast site**: picked from **COGWA's sites for 2027** (section 3), each as "Panama City Beach, Florida", with a search. **Not on the list?** lets her type a city and state (or a country).
- Before COGWA publishes the year's sites, the card says "COGWA hasn't posted the 2027 Feast sites yet. You can type one in for now." When the list comes in, a typed site that matches one moves onto it by itself.
- She can change it any time; the trip remembers only the latest.

### Where she's staying

One or more places (two hotels, or a hotel then a friend's house):
- **Name** (required for the row to show), **Address** (with Directions, as Contacts has), **Phone** (Call), **Check in** and **Check out** days (filled in with the Feast's first day and the day after the Last Great Day; she can change them), **Confirmation number**, **Cost**, **Booked** yes or not yet, **Note**.
- **Show on my calendar** (her choice, off unless she turns it on): check-in and check-out days on the calendar.

### Places to eat and things to do

Two lists on one card, with a toggle **Places to eat · Things to do**:
- Each has a **Name** ("Dino Mini Golf"), an optional **Where** (address or area), **Link**, **Note** and **Plan for** a day of the Feast (optional).
- **We went** ticks it off, asking **When?** (today, or an earlier day). It can be unticked.
- Undone ones show first; done ones fold under "Went (4)".
- **Use last year's list** copies any ones she didn't get to, or all of them, into this year.

### Friends going

- **+ Add a friend** picks from Contacts (as Birthdays' **Who is this?** does), or adds a new contact with the same Save.
- Each friend has **Site**: **Same as me** (the default) or another site from the year's list (or typed), and a **Note** ("staying at the Marriott", "arrives Tuesday").
- The card groups them: **At your site** first, then **Other sites**, by site.

## 3. COGWA's Feast sites each year (the Worker and Haiku)

The Feast sites are public and the same for everyone, so they're fetched once, on the Worker, like grocery deals:

- A new table `feast_sites` (migration `0011_feast_sites.js` (0010 is the movie and game lookup, Dec 2), applied by itself on the next deploy): `{ year, sites_json, found, checked_at, status }`. Shared data, never household data, with no record of who asked.
- **When it checks:** from March 1 each year, once a week, until it finds that year's list; then once a month until the Feast, to catch changes. It stops after the Last Great Day.
- **How:** Claude Haiku 5.5 with web search, kept to COGWA's own sites (cogwa.org and its pages), asked for each Feast site's city, state or country, and (if posted) the meeting hall. The answer is checked before it's kept: at least 3 sites, each with a place, nothing guessed. A failed check tries again in a day, with nothing shown to her.
- **Cost:** a few cents a check, well under $2 a year, counted in the same monthly AI limit the grocery deals use. It uses the same `ANTHROPIC_API_KEY` secret groceries already use, so **there's nothing for Jen to set up**.
- Her phones ask the Worker for the year's list when she opens the site picker, and keep the copy.
- **`/ops`** gets a Feast sites line: "2027: 14 sites, found Apr 12, checked May 3" or "2027: not posted yet, checked Mar 8", and **Check now**.

If COGWA posts its Feast sites only behind the members' sign-in, the search won't find them. Then Claude copies the list in by hand each year from what Jen sends (the same way the holy-day dates are copied in), and the typed site works until then. Session H3 checks this first.

## 4. Shared costs

Jen and her sister go with her every year, so the trip has a **Shared costs** card with two lists.

### "Paid by me" (who owes her)

**+ I paid for something shared**:
- **What** ("Hotel, 8 nights"), **How much**, **Paid on** (today or an earlier day).
- **Split with**: her Feast people (Jen and her sister are remembered from last year's trip; she can add anyone from Contacts). **Split evenly** fills in each share ($1,200 ÷ 3 = $400 each, hers included); she can type different shares.
- **Was this from your second tithe?** **Yes, add it as a Feast expense** · **No thanks**. Yes saves the whole amount as a second tithe expense for the Feast, in a category she picks (Lodging is picked for a hotel), the same as **+ Second tithe expense**. No thanks keeps it here only.

Each person's line shows "Jen owes $400" and **Paid me back**, which asks:
- **When?** (today or an earlier day) and **How much** (their share filled in; less is fine, and the rest stays owed).
- **Put it back with your second tithe?**
  - **Into my second tithe cash**: adds it to her second tithe cash envelope (a put-in with the note "Jen, hotel").
  - **It went to my second tithe account**: nothing more is recorded; her bank balance shows it by itself.
  - **No, it's my own money**: nothing more is recorded.
- Undo is there, and **Change** or **Not paid back yet** takes it back later.

The card's top line: "Owed to you: $650 · Jen $400, her sister $250". When everything is paid back it says "All paid back."

### "Paid for me" (her reference only)

**+ Someone paid for something**: **Who**, **What**, **How much** (optional), **On** (today or an earlier day), **Note**. It never touches her money or her tithes; it's a list so she remembers ("Jen paid for dinner at the Crab Shack, $64"). The card shows "Paid for you: 3 things".

### Records

Encrypted and synced, one record per item so two phones never clash: `feastTrip` (one per year: site, the people she goes with), `feastStay`, `feastPlace`, `feastFriend`, `feastShared` (`{ year, what, amount, paidOn, byMe: true, shares: [{ who, amount, back: [{ amount, on, to: 'cash' | 'account' | 'own' }] }], titheExpense: id | null }`) and `feastGift` (paid for her). A share whose person is removed from Contacts keeps the name.

## 5. Sessions

| Session | She'll be able to | Notes |
| --- | --- | --- |
| **H1** (built, 0.49.0) | Open **Holy Days** on More, see this year's holy days, and plan her Feast trip: a typed site, where she's staying (and on her calendar if she likes), places to eat and things to do with **We went**, and friends going. See past years. | Links with Tithes' Feast plan |
| **H2** | Keep shared costs: what Jen and her sister owe her, **Paid me back** with the second-tithe choice, and what they paid for her. | Uses the second tithe expense and cash envelope from Tithes |
| **H3** | Pick her Feast site from COGWA's list for the year, found by itself once COGWA posts it. | Migration `0011`, the Worker's Haiku check, `/ops` line |

Nothing for Jen to do but merge each pull request: the migration applies itself, and the AI secret is already there for groceries.

## H1 as built (0.49.0)

- The Feast page's parts are four tiles (Where I'm staying, Places to eat, Things to do, Friends going) rather than cards on one page, for Jen's tiles rule (Nov 30): each opens its own page. Places to eat and Things to do are two tiles instead of one card with a toggle.
- Holy Days lists the next eight holy days from today (across the new year), not only this calendar year's, since most of a year's days are past by December.
- Records: `feast_trips` (id `feasttrip-<year>`, so two phones make the same one), `feast_stays`, `feast_places`, `feast_friends`. Screens shared by the app and the prototype in `screens/feastview.js`, rules in `core/feast.js`.
- The site is typed for now; H3 brings COGWA's list.

## Open questions for Jen

1. **Past Feasts before this year.** Should she be able to add trips from earlier years (to look back at where she went), or start with 2027? **Built as yes (H1): Past Feasts has Add an earlier Feast for the five years before. Jen can say if she'd rather not.**
2. **Her Feast people.** Sharing with Jen and her sister is remembered from year to year. Is anyone else usually in on shared costs?
