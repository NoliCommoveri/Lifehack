# Plan: groceries and the recipe box (Phase 7)

**Status:** planned, not built. Researched Nov 28, 2026. Comes after Phase 6 (records and extras) and before Phase 8 (Friends). See the roadmap in `PROPOSED-FIXES.md`, Fix 14.

**Goal:** she keeps one shopping list. Lifehack checks this week's prices and deals at her stores, follows her rules for each store, and splits the list into one short list per store. Recipes live in the same place, and one tap puts a recipe's ingredients on the list.

**Gate (she does it alone, on her phone):** adds items to her list, taps **Find this week's deals**, and reads the list grouped by store; checks items off in the store.

**The prototype already shows** More → Food with the **Groceries | Recipe box** toggle, the list, **My stores and rules**, **Find this week's deals**, **Fewer stops**, and the recipe search. This plan fills in what it doesn't show yet (section 3). Those screens go into the prototype once Jen answers the questions in section 11.

---

## 1. Where the prices come from

| Store | Source | Cost |
| --- | --- | --- |
| **Kroger** | Kroger's own public API (developer.kroger.com). Gives each product's **regular price and sale price at her store**, its size, and often its aisle. | Free. About 10,000 product lookups a day, far more than she'll use |
| **Publix** | No public API. Once a week the Worker asks an AI model with web search for that store's weekly ad near Ooltewah, and saves the deals it finds. | See below |
| **Walmart** | Same AI search. Walmart has no weekly ad, just "Rollbacks", so expect fewer deals; items without a deal use her rules (section 2). | See below |

**AI cost (checked Nov 28, Fix 23):** web search costs **$10 per 1,000 searches**, plus the model's tokens. One store's weekly search is about 5–10 searches and around 60,000 tokens read. On Claude Opus 5.5 ($4 per million tokens read, $20 per million written) that's about **$0.30–$0.45 per store per week**, so **about $3 a month for Publix and Walmart**. A cheaper model (Claude Sonnet 5.5 or Haiku 5.5) would cost much less, but may find fewer deals or misread more; that's Jen's call (question 3). The Worker keeps a monthly limit and stops searching once it's reached (section 5).

**Her list never goes to the AI.** The AI is asked only "what's on sale at Publix near Ooltewah, TN this week". Her phone then matches her list against the saved deals. That's Fix 4's rule: deals are shared data, and matching happens on the phone.

**Kroger does see item names.** To price "milk" at her Kroger, the word "milk" goes from her phone to the Worker and on to Kroger. The Worker saves Kroger's answer for a day so the next lookup is instant, but it never saves who asked: no household, no device, no list. The privacy note gets one line for this (section 7).

**Not chosen:**
- **Kroger's digital coupons and the weekly ad flyer:** not in Kroger's public API. The sale price the API gives is what the shelf tag says.
- **Sending the list to Kroger's cart for pickup:** possible with Kroger's Cart API, but it needs her Kroger login linked to Lifehack. Left out unless she wants it (question 5).
- **Scraping store websites:** breaks whenever a store changes its site, and stores forbid it.

---

## 2. Her stores and rules (as in the prototype)

**My stores and rules** lists her stores. Each one has a rule, tapped to change:

- **Anything**: buy anything here if it's cheapest here.
- **Deals only**: only items on sale here.
- **BOGO only**: only buy-one-get-one items here.
- **No meat**: anything except meat. (Lifehack guesses meat from the name, like chicken, beef, pork or ground turkey. She can change it on any item: **This is meat** / **Not meat**.)

One store is her **usual store**. An item with no price anywhere, or none her rules allow, goes there: "No price found yet for: Cereal. These go to Kroger."

**Adding a store:** **Add a store** shows Kroger's stores near 37363 (from Kroger's API, nearest first, with the address) and the other chains Lifehack can search (Publix, Walmart; more if Jen adds them, question 1). She taps one.

**Fewer stops** (the prototype's switch): moves an item that's alone at a store to a store she's already going to, if it costs under $1 more there.

---

## 3. What she sees

### Groceries (More → Food → Groceries)

> **Shopping list**
> [ Add an item          ] **Add**
> Chicken thighs · 2 lb
> Bananas
> Milk
> Eggs
> …
>
> **[ Find this week's deals ]**
>
> **Kroger · 4 items**
> ☐ Chicken thighs  Sale  $1.99/lb · Aisle 12
> ☐ Bananas  Sale  $0.49/lb
> ☐ Milk  Regular  $2.99
> ☐ Eggs  Sale  $3.49
>
> **Publix · 2 items**
> ☐ Cereal  BOGO  $4.99
> ☐ Pasta sauce  BOGO  $3.49
>
> Checked Wed 12/02/2026. Kroger from Kroger; Publix and Walmart from their weekly ads, found by AI. Check prices at the store.

- **Add an item** suggests as she types, from things she has bought before (most often first), the way **Find a test** works in Lab results. A suggestion keeps the item's quantity, note and meat setting from last time. Each item can have a **quantity** ("2 lb", "1 dozen") and a **note** ("the store brand").
- **In the store** she taps an item's box to check it off. It moves to **Got it** at the bottom of that store's list, with **Undo**. **Clear what I got** empties them; anything still checked the next morning clears by itself.
- **Buy again** lists her regular items (bought 3 or more times), each with **Add**.
- The store lists stay as they were last checked, even without a signal in the store. **Check deals again** refreshes them.
- A deal Lifehack isn't sure about ("Cereal" against "Kellogg's Frosted Flakes, 2 for $6") shows the store's own words under it, so she can judge. Matching is a word rule on her phone, with tests; it never guesses an item into a store her rules don't allow.
- **Helper phones** in Make changes can add to the list, so Jen can add something from her own phone.

### Recipe box (More → Food → Recipe box)

As in the prototype: a search box (**Title, ingredient or tag**), her recipes, and three ways to add one.

- **From a link:** she pastes a recipe page's address. The Worker fetches the page and reads the recipe the way most recipe sites publish it for search engines (title, ingredients, steps, servings, time, picture). No AI. She checks it and taps **Save**. If a page has no recipe the Worker can read: "Couldn't read a recipe on that page. Type it in, or take a photo."
- **From a photo:** a recipe card, a cookbook page or a magazine. Lifehack reads printed words on her phone, as it does for lab reports, and splits them into ingredients and steps for her to check. Handwriting (Grandma's cards) usually can't be read, so **Just keep the photo** saves the card as a photo with its title and tags, to read on screen. She can type it in later.
- **Type it:** title, ingredients (one per line), steps, servings, tags.

**A recipe** opens with its picture or photo, ingredients, steps, servings and time, and her own **notes** ("Use less sugar"). Buttons:

- **Add to my list**: every ingredient with a box, all checked, so she unchecks what she already has, then **Add 6 to my list**. "2 cups flour" goes on the list as **Flour**, with "2 cups" as its quantity. Something already on the list isn't added twice.
- **Edit**, **Delete** (with Undo), and **View the photo** for a photo recipe.

**Desserts for next door:** a dessert in **Desserts I make** can link to its recipe, and opening it shows **See the recipe**.

---

## 4. How it works (for Claude)

**Her records are encrypted like everything else (Fix 4):** list items, stores and rules, settings and recipes are vault records. Recipe photos and saved recipe pictures are shrunk and locked on the phone and stored in R2 (`lifehack-photos`), like receipts. New record kinds in `js/core/`:

| Record | Fields |
| --- | --- |
| `grocery_item` | name, qty, note, meat (guessed or set), status (`need`, `got`), gotAt, timesBought, lastBought, fromRecipeId |
| `grocery_store` | chain (`kroger`, `publix`, `walmart`), name, address, krogerLocationId, rule, usual, order |
| `grocery_settings` | fewerStops |
| `recipe` | title, ingredients[] (text, plus parsed name and qty), steps[], servings, time, tags[], notes, source (`link` with its address, `photo`, `typed`), photoFileIds[] |

**New logic in `js/core/`, with tests:** `grocery.js` (the store plan: rules, cheapest allowed price, usual store, Fewer stops, the meat guess, deal matching, the next-morning clear) and `recipes.js` (splitting "2 cups flour" into quantity and name, search, splitting read text into ingredients and steps). The prototype's `groceryPlan()` moves into `grocery.js`, and the prototype uses the real one, as it does for the other screens.

**Shared data the Worker keeps in plain form** (not household data). One new numbered migration file, `0007_groceries.js`, plus its line in `migrations/index.js`:

| Table | Columns | Notes |
| --- | --- | --- |
| `deals_cache` | store_key (`publix:37363`), week_start, valid_from, valid_to, fetched_at, status (`ok`, `empty`, `failed`), items_json | One row per store per ad week. Items: name as printed, price, unit, tag (`Sale`, `BOGO`), and the ad's own wording |
| `kroger_cache` | location_id, term, fetched_at, results_json | One day only; old rows deleted by the cron. No household or device |
| `grocery_usage` | day, kroger_calls, ai_searches, ai_tokens_in, ai_tokens_out, ai_cost_cents | Counts only, for limits and `/ops` |

**API** (device-authenticated and rate-limited, like sync):

- `GET /api/grocery/stores?zip=37363`: Kroger's Locations API, nearest Kroger stores.
- `GET /api/grocery/kroger?location=…&terms=milk,eggs,…`: up to 25 terms at once; each one is answered from the day's cache or one Products API call (`filter.term`, `filter.locationId`, `filter.limit=10`). Returns name, size, regular price, sale price and aisle.
- `GET /api/grocery/deals?store=publix&zip=37363`: this week's saved deals. If there are none yet and the limit allows, the Worker starts the search and the phone checks back.
- `POST /api/recipe/import`: `{url}` → the recipe read from the page. Nothing saved. Follows Fix 21: http/https on ports 80 and 443 only, no private or link-local addresses, at most 3 redirects, stops at 2 MB and 10 seconds. Reads `application/ld+json` with `@type: Recipe`. If the page has a picture, the phone fetches it through the same route, shrinks and locks it before upload.

**Kroger sign-in for the Worker:** the client credentials grant with the `product.compact` scope, using the `KROGER_CLIENT_ID` and `KROGER_CLIENT_SECRET` secrets. The token lasts about 30 minutes and is kept in memory. Store lookups use the Locations API (`filter.zipCode.near`, `filter.chain=Kroger`).

**The weekly AI search:** the existing 5-minute cron (`wrangler.jsonc`) gets one more job. Early each Wednesday her time (Publix's ad week starts Wednesday; Claude confirms this at build time), it searches each store key any household used in the last 30 days, one at a time. The call uses the official Anthropic SDK (`@anthropic-ai/sdk`, the first package the Worker depends on; Cloudflare's build installs it by itself) with the `ANTHROPIC_API_KEY` secret:

- model `claude-opus-5-5` (unless Jen picks another, question 3), low effort, web search with `max_uses: 10`, limited to the store's own site and a few weekly-ad sites, `user_location` Ooltewah, TN;
- structured output (`output_config.format`): `{validFrom, validTo, items: [{name, price, unit, tag, wording, source}]}`;
- the answer is checked before it's saved (prices between $0.01 and $200, dates inside two weeks of today), and anything that fails is dropped. A run with no usable deals saves `empty`, and the phone says "No deals found for Walmart this week."

**Limits:** at most 1 search per store per week, plus one retry if it fails. A monthly AI limit (Worker variable `AI_MONTHLY_LIMIT_CENTS`, default $5) stops all searches once reached until the 1st; the app then says "Deals for Publix are paused until 12/01." Kroger lookups stop at 8,000 a day (Kroger's limit is about 10,000).

**Offline:** the phone keeps the last store lists and deals in its own database, so a list checked at home still works in a store with no signal.

---

## 5. What Jen does (all taps and clicks)

1. **Kroger developer account** (about 5 minutes): open **developer.kroger.com**, sign in or create an account, and register a new app named "Lifehack" for the public **Product** and **Location** APIs, in production. Copy its **Client ID** and **Client Secret**. (Kroger's site only shows its buttons after sign-in, so Claude will check the exact button names before this phase is built.)
2. **Anthropic API key** (about 5 minutes): open **platform.claude.com**, sign in, **Settings** → **Billing**: add a card and buy $10 of credit, and turn off auto-reload so it can never charge more. Then **API keys** → **Create key**, named "Lifehack deals", and copy it.
3. **Add the 3 secrets** in Cloudflare: **Workers & Pages** → **lifehack** → **Settings** → **Variables and Secrets** → **Add** → Type **Secret**. Add `KROGER_CLIENT_ID`, `KROGER_CLIENT_SECRET` and `ANTHROPIC_API_KEY`, pasting each value, then **Deploy**. Until they're there, `/ops` says which one is missing, and Groceries says "Kroger prices aren't set up yet" or "Weekly deals aren't set up yet". The list itself works without them.
4. **Merge the pull request** on github.com.

Never paste these values to Claude or into the chat. They go straight into Cloudflare.

---

## 6. When something goes wrong

- **Kroger is down or says no:** the Kroger list shows the last prices with their date ("Prices from Tue"). After 2 failed days, a helper alert (Fix 19): "Grocery prices haven't updated" (no store or item names).
- **The AI search fails or finds nothing:** that store shows "No deals found this week", and its items follow her rules as if nothing were on sale.
- **The AI misreads a price:** the note under every list stays: "Check prices at the store." The ad's own wording is shown for any deal matched loosely.
- **Monthly AI limit reached:** searches pause until the 1st; `/ops` shows it.
- **A recipe link fails:** "Couldn't read a recipe on that page. Type it in, or take a photo." Nothing is saved.
- **Worker in maintenance (503):** treated as offline, as usual; the list and the last store lists still work.

**On `/ops`** (counts and times only, never items, recipes or stores she picked): Kroger lookups today and failures; for each store key, the last weekly search, its status and number of deals; AI searches and cost this month against the limit; recipe imports today and failures; which of the 3 secrets are set.

---

## 7. Privacy (one line added to the privacy note)

> To check Kroger's prices, the names of items on your list are sent to Kroger, without your name or anything else about you. Lifehack keeps Kroger's answer for a day so it doesn't have to ask again. Weekly deals for other stores are found without your list, by searching the stores' ads. Recipe links you add are opened by Lifehack's server to read the recipe; it doesn't keep them.

- Kroger's API terms are part of the compliance check before friends join (Fix 24, item 10).
- **Friends (Phase 8):** deals are cached per store and zip, so friends near her share the same weekly searches and the cost doesn't grow per household.

---

## 8. Tests (GitHub Actions)

Store plan rules (each rule, usual store, Fewer stops, no price found); the meat guess; deal matching (exact, loose, never into a disallowed store); the next-morning clear; quantity and name from ingredient lines; splitting read text into ingredients and steps; recipe search; the recipe page reader against saved sample pages; Fix 21's import limits (private addresses, redirects, size, time); the AI answer check (bad prices and dates dropped); the weekly schedule and monthly limit; behavior with each secret missing; the migration applies cleanly. Kroger and the AI are replaced by fake servers in tests, so tests never spend money.

---

## 9. Build order inside the phase

Each step is usable by itself, so it can merge on its own if wanted.

1. **The list and the recipe box** (no outside services): Add an item with suggestions, check off, Buy again, recipes typed, from a photo or kept as a photo, Add to my list, the dessert link.
2. **Recipe from a link** (the Worker's import route).
3. **Kroger prices** (needs Jen's steps 1 and 3): Add a store, prices, aisles, the store lists.
4. **Weekly deals for Publix and Walmart** (needs step 2 and 3), the rules, Fewer stops, `/ops`.

---

## 10. Prototype changes to make first (CLAUDE.md rule 3)

Kept: everything the Food screen shows now. Added, once section 11 is answered:

- quantities and notes on list items, suggestions as she types, check-off with **Got it** and **Undo**, **Buy again**;
- **Add a store** and a store's rule screen with **Make this my usual store**;
- the meat setting on an item;
- a recipe screen (in place of today's "In the app…" message) with **Add to my list**, and the three add flows (link, photo with **Just keep the photo**, typed) in place of "coming soon";
- **See the recipe** on a dessert.

---

## 11. Open questions for Jen

1. **Her stores:** the prototype has Kroger, Publix and Walmart. Does she also shop at Food City, Aldi, Sam's Club or Costco? Each extra store costs about $1.50 a month in AI searches.
2. **Her Kroger:** which one does she use? (She can also pick it in the app.)
3. **AI model:** Claude Opus 5.5 at about $3 a month for 2 stores, or a cheaper model (Claude Sonnet 5.5 or Haiku 5.5) that may find fewer deals? And is a $5 monthly limit right?
4. **Today:** should Today show "Shopping list · 6 items" when the list isn't empty? The plan leaves it off Today.
5. **Kroger pickup:** does she ever order Kroger pickup or delivery? If so, "Send my Kroger list to the Kroger app" could come later, with her Kroger login linked once.
6. **"No meat":** does that mean "don't buy meat at this store"? That's how the prototype works.

---

## 12. Costs and outside risks

- **Running cost:** about $3 a month in AI for 2 stores (question 3); Kroger is free. The Worker and D1 stay on Cloudflare's free plan at this size.
- **Kroger may change its API or its terms.** If it stops working, Kroger falls back to the AI weekly search like the other stores.
- **AI-found deals can be wrong or late.** That's why every list says to check prices at the store, and why the deal's own wording is shown when the match is loose.

**Sources (Nov 28, 2026):** platform.claude.com/docs (web search tool: "$10 USD per 1,000 searches, plus standard token costs"); Anthropic model pricing (Claude Opus 5.5 $4 / $20 per million tokens); copies of Kroger's Products API 1.2.4 documentation (price with `regular` and `promo` for a `locationId`, about 10,000 calls a day; Locations about 1,600 a day; client credentials with `product.compact`). developer.kroger.com itself didn't load from outside a browser, so Claude will confirm these numbers and the terms there before building.
