# Holy Days: the Feast trip (plan, Nov 30)

**Dec 22 (Jen): Find places with AI and H3 won't be built. Feast Planner's catalog replaces both (its `docs/plan/17-lifehack-build-list.md`, part 2). Their sections below are kept only for reference.**

Jen's asks (Nov 30), planned here. **H1 built Dec 2 (version 0.49.0). More for places to eat and things to do built Dec 2 (version 0.50.0, see "Places to eat and things to do, more"). H2 built Dec 2 (version 0.51.0, see "H2 as built"). Find places with AI planned Dec 2 (see that section), to be version 0.63.0 (after the Feast daily planner, `FEAST-PLANNER-PLAN.md`, Jen, Dec 3), after Feast money (built Dec 3, 0.59.0, `TITHES-OVERVIEW-PLAN.md`). H3 not built yet. Families and relationships (`FAMILIES-PLAN.md`) and Sabbath and Feast services (`SERVICES-PLAN.md`) planned Dec 2; families F1 built Dec 2 (version 0.52.0), so shared costs split by family or by people.** Phase 13 in the roadmap (`PROPOSED-FIXES.md`, Fix 14), after Car and big purchases (`CAR-AND-PURCHASES-PLAN.md`; Jen moved that ahead, Nov 30). Each session goes into the prototype first, then the app, in the same pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing feels required, every "done" date can be set to an earlier day, everything can be changed or removed, and tithes are never policed (Jen, Nov 30: Lifehack records what she did; it never decides what she owes).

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

- A new table `feast_sites` (migration `0013_feast_sites.js` (0010 is the movie and game lookup, 0011 the helper asks and 0012 the covers, Dec 2), applied by itself on the next deploy): `{ year, sites_json, found, checked_at, status }`. Shared data, never household data, with no record of who asked.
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
| **H2** (built Dec 2, 0.51.0) | Keep shared costs: what Jen and her sister owe her, **Paid me back** with the second-tithe choice, and what they paid for her. | Uses the second tithe expense and cash envelope from Tithes |
| **Find places with AI** (replaced by Feast Planner's catalog, Dec 22) | Type what they're after ("restaurants with painkillers") and get places near her Feast site with most things filled in, clean food only. | The Worker's first Haiku web search for the Feast; H3 reuses it |
| **H3** (replaced by Feast Planner's catalog, Dec 22) | Pick her Feast site from COGWA's list for the year, found by itself once COGWA posts it. | Migration `0013`, the Worker's Haiku check, `/ops` line |

Nothing for Jen to do but merge each pull request: the migration applies itself, and the AI secret is already there for groceries.

## H1 as built (0.49.0)

- The Feast page's parts are four tiles (Where I'm staying, Places to eat, Things to do, Friends going) rather than cards on one page, for Jen's tiles rule (Nov 30): each opens its own page. Places to eat and Things to do are two tiles instead of one card with a toggle.
- Holy Days lists the next eight holy days from today (across the new year), not only this calendar year's, since most of a year's days are past by December.
- Records: `feast_trips` (id `feasttrip-<year>`, so two phones make the same one), `feast_stays`, `feast_places`, `feast_friends`. Screens shared by the app and the prototype in `screens/feastview.js`, rules in `core/feast.js`.
- The site is typed for now; H3 brings COGWA's list.

## Places to eat and things to do, more (built Dec 2, version 0.50.0)

Jen's asks (Dec 2): "Cuisine or category (like breakfast or Thai or outdoors), estimated cost adult, estimated cost kid, and a menu item list of things there we want. She likes to know which restaurants have painkillers; I try to find one place with prime rib. So menu items with the days of the week it's served so we can sort or filter on it." Then: "a ratings star system, one for how others rated it, one for what we thought. And a list after we go of who ate what."

- **The form:** **Cuisine** (eat) or **Category** (do), typed or picked from chips (ones she's used, then examples: Breakfast, Seafood, Steakhouse, Mexican, Thai, Italian, BBQ; Outdoors, Beach, Indoors, Shopping, Shows). **About how much each?** with **Adult** and **Kid**. **How others rated it** and **What we thought**, five stars each (tap the same star again to clear). **Menu items we want** (eat) or **Things there we want** (do): each a name and **Served on** (**Every day**, or any of Sun to Sat), up to 20, with names from her other places offered as chips so the same thing is spelled the same. Once **We went** is picked on a place to eat, **Who ate what**: a Who and a What per row, with **Me**, her friends going and names she's used offered as chips.
- **The list:** each place's line has its cuisine, stars ("Others 4.6★ · Us 5★") and cost ("About $28 adult, $12 kid"); under it the menu items ("Prime rib (Fri, Sat)"), and for ones they went to, who ate what. Above the list: **Menu item** chips, **Served on** a weekday, **Cuisine** chips, and **Sort by** Day planned, Name, Cost (cheapest first) or Stars (theirs, then others'). "Showing 1 of 3" and **Show all** while anything is picked. A weekday alone shows places with something they want served that day.
- **Records:** `feast_places` gains `cat`, `costAdult`, `costKid`, `items` `[{ name, days }]`, `starsThem` (to the tenth, as review sites show it), `starsUs` (whole stars) and `ate` `[{ who, what }]` (only once they went; never on things to do). Older places read as empty. No Worker change, no migration.
- Checked side by side with the prototype: 176 checks, no differences.

## Find places with AI (planned Dec 2; replaced by Feast Planner's catalog, Dec 22)

Jen (Dec 2): "I def want to bring an AI search in where we can list the things we want to do and eat. Like hit a button searching for 'restaurants with painkillers' and get most of that stuff filled in." And: "We also don't eat pork or shellfish. So when we do the search it needs to be looking for available clean food options, like turkey or beef bacon on breakfast foods."

**What she'll be able to do**

- On **Places to eat** and **Things to do**, a **Find with AI** button. She types what they're after ("restaurants with painkillers", "prime rib on Friday", "breakfast with turkey bacon", "dolphin cruise") and taps **Search**. It searches near the Feast site (or a place she types, if no site yet).
- Back come up to 6 places, each a card with what it found: name, cuisine or category, about how much for an adult and a kid, how others rated it, address, link, and the menu items that match with their days ("Prime rib · Fri, Sat"). Each says where it found that ("From the restaurant's menu page").
- **Clean food only, always.** Every place-to-eat search looks only for dishes without pork or shellfish, and names the clean options it found ("Turkey bacon or beef bacon instead of pork", "Grilled grouper"). A place whose menu is mostly pork or shellfish (a crab house, a barbecue pork joint) is left out unless it clearly has clean dishes, and then only those are listed. Nothing she sees ever suggests pork or shellfish.
- **Add it** on a card opens the place form filled in, for her to check and **Save**. Nothing is saved by itself. Places already on her list show "On your list".
- A note under the results: "Found by AI. Check menus and days before you go." Prices and days are its best reading of what's online.

**Foods we don't eat** (Settings, or a link on the search): **Pork** and **Shellfish** ticked from the start, with room for more (as chips, plus her own). The search reads this list, so changing it changes every search after.

**How (the Worker and Haiku, like the grocery deals)**

- A new Worker route `POST /api/feast/find` `{ kind, what, near, avoid }`: Claude Haiku 5.5 with web search, asked for JSON (name, cat, costAdult, costKid, starsThem, address, link, items [{ name, days }], cleanNote, source). The answer is checked before it's sent: at most 6 places, each with a name, prices and stars in range, days 0 to 6, and every item checked against the avoid list (a word list for pork and shellfish: ham, bacon unless turkey or beef, sausage unless chicken or turkey, pork, ribs unless beef, shrimp, crab, lobster, oyster, clam, scallop, crawfish, mussel and the rest); an item that fails is dropped, never shown.
- What's sent: only what she typed, the Feast site's city and the avoid list. No names, contacts or anything else of hers. Nothing is kept on the Worker but a count for the monthly limit.
- **Cost:** a few cents a search, counted in the same monthly AI limit as the grocery deals ($5 a month), with "Searches this month: 4" on `/ops`. It uses the same `ANTHROPIC_API_KEY` secret groceries already use, so **there's nothing for Jen to set up**. Over the limit, the button says "The AI search is resting until next month" and typing a place in still works.
- Up to 10 searches a day per household, so a stuck button can't run up the bill.
- Tests run against a fake AI server (as the grocery tests do), so they never spend money: the answer check, the clean-food filter, the limit and the missing secret.
- Helper phones with Make changes can search too.

**Prototype and side by side.** The prototype shows **Find with AI** with sample results (a "painkillers" search near Panama City Beach, and a breakfast search with turkey bacon), Add it filled in, and the resting message. `tools/side-by-side.cjs` gets steps for each.

**Questions for Jen** (built with the choice shown unless she says otherwise):

1. Order: **Find places with AI** next, then shared costs (H2), then COGWA's site list (H3) (planned), or shared costs first?
2. Up to **6** places per search and **10** searches a day (planned)?
3. Should **Foods we don't eat** also mark dishes on recipes and grocery deals later, or stay with the Feast search for now (planned: Feast search only)?

## H2 in detail (planned Dec 2)

What H2 adds, screen by screen, and the choices made where section 4 left room. Prototype first, then the app, in one pull request, version **0.52.0**. No Worker change, no migration (records are one encrypted table keyed by name).

**What's already there.** Tithes' **+ Second tithe expense** (`texpSave` in `screens/tithes.js`) saves a `tithe_expenses` record and, when paid with second tithe cash, takes a line out of that envelope (`cash_moves`, fixed id so Undo can take it back). Cash envelopes add up their `cash_moves`. The Feast page's tiles and forms live in `screens/feastview.js`, shared word for word by the app and the prototype, with the contact picker (`whoListHtml`) Friends going already uses. H2 reuses all of these; it adds no new way of counting money.

**1. The Feast page: a Shared costs tile**

- A fifth tile, **Shared costs** (the tithe icon, its own tint), after Friends going. Its line: "Owed to you: $650", "All paid back", or "Would you like to keep track?" when there's nothing yet.
- **Feast money** stays a button under the tiles, as now (see question 1).

**2. The Shared costs page**

- Top line: "**Owed to you: $650** · Jen $400, her sister $250", or "All paid back."
- **Paid by me**: **+ I paid for something shared**, then one card per thing: "Hotel, 8 nights · $1,200 · 9/25", and under it one line per person (not her): "Jen owes $400" with **Paid me back**, or "Jen paid you back $400 on 10/6 · into your second tithe cash" with **Change**. Her own share shows as "Your share $400". A thing that's all paid back folds under "All paid back (2)".
- **Paid for me**: **+ Someone paid for something**, then one row each: "Jen · Dinner at the Crab Shack · $64 · 9/27". The label says "Paid for you: 3 things".
- Empty, each list is an offer ("Did you pay for something you're sharing, like the hotel? Keep it here and tick off who's paid you back."), never a demand.
- Helper phones see it all, Looking only, with Make changes as everywhere.

**3. I paid for something shared (the form)**

- **What** ("Hotel, 8 nights"; required), **How much** (required), **Paid on** (today, or an earlier day).
- **Split with**: chips of her **Feast people** (Jen and her sister once she's picked them; remembered on next year's trip), plus **+ Someone else** (the same contact picker as Friends going, with New contact). She's always in the split; she can take herself out ("I'm not in this one").
- **Split evenly** is on: $1,200 ÷ 3 = $400 each, and pennies that don't divide go to her share. **Different amounts** shows a box per person, with "Adds up to $1,200" or "$50 left to give someone" in plain words; it saves only when it adds up.
- **Was this from your second tithe?** **No** (picked) · **Yes, add it as a Feast expense**. Yes shows the Feast plan's categories (Lodging picked when What says hotel, motel, inn, condo, cabin or a stay's name; otherwise her last category) and, if she has second tithe cash, **Paid with** (her second tithe cash or not), exactly as Tithes' form does. Saving makes the second tithe expense through the same code as **+ Second tithe expense**, so the over-the-balance part is still "from your own money".
- **Remove** asks: "Also remove the $1,200 second tithe expense?" **Remove both** · **Keep the expense**. Paybacks already put into her cash stay there (the money really came in). Undo brings everything back.

**4. Paid me back**

- **When?** (today, or an earlier day) and **How much** (their share, or what's still owed, filled in; less is fine and the rest stays owed; more than they owe asks "That's more than Jen owes. Save it anyway?").
- **Put it back with your second tithe?** **Into my second tithe cash** (only when she has a second tithe envelope; one choice per envelope if she has two) · **It went to my second tithe account** · **No, it's my own money**.
- Cash adds a put-in to that envelope with the note "Jen, Hotel, 8 nights" (fixed id, so Undo and Not paid back yet take exactly that line out again).
- Each payback is its own record, so two paybacks from one person (half now, half later) both show, and **Not paid back yet** removes one with Undo.

**5. Someone paid for something (paid for me)**

- **Who** (her Feast people as chips, or the contact picker), **What**, **How much** (optional), **On** (today or earlier), **Note**. Never touches her money or her tithes.

**6. How it counts (see question 2)**

- On her phone her second tithe is what's really there (her second tithe account plus her second tithe cash), so a payback into either already shows in "Second tithe left" with nothing more.
- Planned: a payback put back with her second tithe also comes off what the Feast plan says she **spent** in that category, so Lodging reads $400 of $1,400 (her share), not $1,200. The second tithe expense itself keeps the full $1,200 (what she really paid), with "Jen and her sister paid back $800" under it in Tithes' history. The running number on helper phones adds the payback back the same way.
- A payback she calls her own money changes nothing in Tithes.

**7. Records** (encrypted and synced, one record per item, so two phones never clash)

- `feast_shared` `{ year, what, amount, paidOn, shares: [{ who: contactId | null, name, amount, me?: true }], titheExpense: id | null }`.
- `feast_backs` `{ shared: id, who, name, amount, on, to: 'cash' | 'account' | 'own', env?: id, move?: id }` (one per payback, rather than inside `shares`, so two phones marking paybacks at once both keep theirs).
- `feast_gifts` `{ year, who, name, what, amount | null, on, note }` (paid for her).
- `feast_trips` gains `people: [contactId]`, her Feast people for that year, filled in from the year before.
- A person removed from Contacts keeps the name on every record. Activity (Settings) gets a line per table: "shared Feast cost", "Feast payback", "paid for you".

**Data-loss checks.** Removing a shared cost never removes a payback's cash line without asking, and Undo brings back the cost, its expense and its paybacks. A tithe expense deleted from Tithes leaves the shared cost with "No longer a second tithe expense" and **Add it again**. Two phones editing one shared cost keep whichever saved last, with paybacks untouched (their own records).

**Prototype and side by side.** Sample data gains Jen and her sister as Feast people, the 2026 Hampton Inn split three ways ($1,240, a second tithe expense in Lodging) with Jen paid back into second tithe cash and her sister still owing, and "Jen · Dinner at the Crab Shack · $64" paid for her. `tools/side-by-side.cjs` gets steps for: the Feast page with five tiles, Shared costs (owed and all paid back), the form with Split evenly and Different amounts, the second tithe question, Paid me back with each of the three choices, Someone paid for something, and Tithes' Feast plan after a payback.

**What she'll be able to do (the recap, once merged):** keep a cost she shared on the Feast trip and split it evenly or her own way; save it as a second tithe expense at the same time; tick off when Jen or her sister paid her back, and put it back with her second tithe cash or account; keep a list of what they paid for her.

**Questions for Jen** (H2 is built with the choice shown unless she says otherwise):

1. A fifth tile leaves one alone on its row. Keep **Feast money** as a button under the tiles (planned), or make it a sixth tile so they're three rows of two?
2. When Jen or her sister pays her back into her second tithe, should the Feast plan count only her share as spent (planned: Lodging $400 of $1,400), or the whole $1,200 she paid?
3. Anyone besides Jen and her sister who's usually in on shared costs? (They can always be added from Contacts.)

## H2 as built (Dec 2, version 0.51.0)

Built as "H2 in detail" says, with these choices (Jen said "go ahead", Dec 2, so each question was built with its first choice):

- **Feast money** stays a button under the tiles; Shared costs is the fifth tile (question 1).
- **Paid back into second tithe counts only her share as spent** in the Feast plan and Tithes (question 2). Money → Spending by event still shows what she paid (her own record of what things cost).
- **Her Feast people** can be contacts or names she types; the sample uses Jen and Ashley. They're kept on the year's trip and offered the next year.
- **Paid me back** more than they owe asks her to type that or less, rather than "Save it anyway?".
- A shared cost already saved as a second tithe expense shows "Saved as a second tithe expense: Lodging, $1,240" and isn't changed from here (delete it in Tithes, then pick Yes again). Remove asks "Also remove the second tithe expense?" with **Remove both** and **Keep the expense**.
- Records as section 4 and "H2 in detail" say, with `feast_backs` keyed by the person (`key`: a contact id or `n:<name>`). The Second tithe history shows "$800 paid back into second tithe" under the expense.
- Checked side by side with the prototype: 191 checks, no differences.

Families (Jen, Dec 2, `FAMILIES-PLAN.md`) will let **Split with** pick a whole family and count kids and adults.

## Open questions for Jen

1. **Past Feasts before this year.** Should she be able to add trips from earlier years (to look back at where she went), or start with 2027? **Built as yes (H1): Past Feasts has Add an earlier Feast for the five years before. Jen can say if she'd rather not.**
2. **Her Feast people.** Sharing with Jen and her sister is remembered from year to year. Is anyone else usually in on shared costs? (Asked again with H2's questions above.)
