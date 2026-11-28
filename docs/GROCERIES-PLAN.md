# Plan: groceries and the recipe box (Phase 7)

**Status:** built Nov 28, 2026 (all three steps of section 9), waiting on its pull request. Researched Nov 28, 2026. Comes after Phase 6 (records and extras) and before Phase 8 (Friends). See the roadmap in `PROPOSED-FIXES.md`, Fix 14.

**Goal:** she keeps one shopping list. Lifehack finds this week's deals at her stores, follows her rules for each store, and splits the list into one short list per store. Recipes live in the same place, and one tap puts a recipe's ingredients on the list.

**Her stores (Jen, Nov 28):** **Walmart, Publix, Food City and Aldi.** Dollar General maybe later; she can add it in the app with **Add a store**. She doesn't shop at Kroger, so there's no Kroger connection.

**Gate (she does it alone, on her phone):** adds items to her list, taps **Find this week's deals**, and reads the list grouped by store; checks items off in the store.

**The prototype shows** More → Food with the **Groceries | Recipe box** toggle, the list, her 4 stores with their rules, **Find this week's deals**, **Fewer stops**, and the recipe search. This plan fills in what it doesn't show yet (section 10).

---

## 1. Where the deals come from

None of her stores has a public price service, so all 4 work the same way: **once a week the Worker asks an AI model with web search for that store's weekly ad near Ooltewah, TN**, and saves the deals it finds.

| Store | What the search looks for |
| --- | --- |
| **Walmart** | No weekly ad. Its "Rollbacks" and clearance near her, so expect fewer deals |
| **Publix** | The weekly ad, including BOGO deals |
| **Food City** | The weekly ad |
| **Aldi** | The weekly ad (and "Aldi Finds" only if they're groceries) |

**Her list never leaves her phone for this.** The AI is asked only "what's on sale at Food City near Ooltewah, TN this week". Her phone then matches her list against the saved deals. That's Fix 4's rule: deals are shared data, and matching happens on the phone.

**Only deals have prices.** Lifehack knows what's on sale and for how much (and how much it saves, when the ad prints it), not every store's everyday price. So an item with no deal at any of her stores goes to her **usual store** (Walmart, unless she picks another), with "No deal this week".

**The model (Jen, Nov 28): not Opus.** The search starts on **Claude Haiku 5.5**, with **Claude Sonnet 5.5** as the step up if Haiku misses too many deals. Claude compares both on the same week's ads for her 4 stores (a few cents) once the first live weeks are in (Claude's sessions can't hold the key, so it can't run before the deploy). Haiku stays unless it clearly does worse.

**Built with (checked Nov 28):** the Anthropic SDK 1.8.0 for JavaScript; Haiku 5.5 takes the basic web search tool (`web_search_20250305`), Sonnet 5.5 the newer one (`web_search_20260209`), and the Worker picks by model; structured output through `output_config.format`. The deals week runs Wednesday to Tuesday; the cron searches one store per 5-minute run from 5 am Wednesday her time.

**AI cost (checked Nov 28, Fix 23):** web search costs **$10 per 1,000 searches**, plus the model's tokens. One store's weekly search is about 5–10 searches and around 60,000 tokens read.

| Model | Tokens read / written, per million | Per store per week | Her 4 stores, per month |
| --- | --- | --- | --- |
| **Claude Haiku 5.5** (the start) | $0.10 / $0.50 | about $0.06–$0.11, almost all of it the searches | **about $1–2** |
| Claude Sonnet 5.5 (if needed) | $2 / $10 | about $0.20–$0.25 | about $3.50–4.50 |

The Worker keeps a monthly limit and stops searching once it's reached (section 4).

**Not chosen:**
- **Store apps' digital coupons:** they need her store logins and are often only in the store's own app.
- **Scraping store websites:** breaks whenever a store changes its site, and stores forbid it.
- **Kroger's price service:** free and exact, but she doesn't shop there. If she ever does, it can be added.

---

## 2. Her stores and rules (as in the prototype)

**My stores and rules** lists her stores. Each one has a rule, tapped to change:

- **Anything**: any deal here counts.
- **Deals only**: same for deals; it also means this store is never her usual store.
- **BOGO only**: only buy-one-get-one deals here.

Each item goes to the store with the best deal her rules allow; a BOGO counts as half price. **Usual store:** one store is marked **usual store**, and items with no deal go there: "No deal this week for: Milk. These go to your usual store, Walmart."

**Add a store** lists the chains Lifehack can search (Walmart, Publix, Food City, Aldi, Dollar General, and others if Jen asks), plus **Remove** on each of hers. A new chain starts being searched the next Wednesday, or right away if the monthly limit allows.

**Fewer stops** (the prototype's switch): a deal that's alone at a store and saves under $1 is bought at a store she's already going to instead.

---

## 3. What she sees

### Groceries (More → Food → Groceries)

> **Shopping list**
> [ Add an item          ] **Add**
> Chicken thighs · 2 lb
> Bananas
> Milk
> …
>
> **[ Find this week's deals ]**
>
> **Walmart · 1 item**
> ☐ Milk  No deal this week
>
> **Publix · 2 items**
> ☐ Cereal  BOGO  $4.99
> ☐ Pasta sauce  BOGO  $3.49
>
> **Food City · 2 items**
> ☐ Chicken thighs  Sale  $1.99/lb
> ☐ Eggs  Sale  $2.99
>
> Checked Wed 12/02/2026. Deals from each store's weekly ad (Walmart's Rollbacks), found by a weekly AI search. Check prices at the store.

- **Add an item** suggests as she types, from things she has bought before (most often first), the way **Find a test** works in Lab results. A suggestion keeps the item's quantity and note from last time. Each item can have a **quantity** ("2 lb", "1 dozen") and a **note** ("the store brand").
- **In the store** she taps an item's box to check it off. It moves to **Got it** at the bottom of that store's list, with **Undo**. **Clear what I got** empties them; anything still checked the next morning clears by itself.
- **Buy again** lists her regular items (bought 3 or more times), each with **Add**.
- The store lists stay as they were last checked, even without a signal in the store. **Check deals again** re-matches her list against this week's saved deals (it doesn't search again, so it costs nothing).
- A deal Lifehack isn't sure about ("Cereal" against "Kellogg's Frosted Flakes, 2 for $6") shows the ad's own words under it, so she can judge. Matching is a word rule on her phone, with tests; it never puts an item at a store her rules don't allow.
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
| `grocery_item` | name, qty, note, status (`need`, `got`), gotAt, timesBought, lastBought, fromRecipeId |
| `grocery_store` | chain (`walmart`, `publix`, `foodcity`, `aldi`, `dollargeneral`), rule, usual, order |
| `grocery_settings` | fewerStops |
| `recipe` | title, ingredients[] (text, plus parsed name and qty), steps[], servings, time, tags[], notes, source (`link` with its address, `photo`, `typed`), photoFileIds[] |

**New logic in `js/core/`, with tests:** `grocery.js` (the store plan: rules, best allowed deal, BOGO at half, usual store, Fewer stops, deal matching, the next-morning clear) and `recipes.js` (splitting "2 cups flour" into quantity and name, search, splitting read text into ingredients and steps). The prototype's `groceryPlan()` moves into `grocery.js`, and the prototype uses the real one, as it does for the other screens.

**Shared data the Worker keeps in plain form** (not household data). One new numbered migration file, `0007_groceries.js`, plus its line in `migrations/index.js`:

| Table | Columns | Notes |
| --- | --- | --- |
| `deals_cache` | store_key (`foodcity:37363`), week_start, valid_from, valid_to, fetched_at, status (`ok`, `empty`, `failed`), items_json | One row per store per ad week. Items: name as printed, price, unit, tag (`Sale`, `BOGO`, `Rollback`), saves (if printed), and the ad's own wording |
| `deals_wanted` | store_key, last_asked_at | Which stores any household has, so only those are searched. No household id |
| `grocery_usage` | month, ai_searches, ai_tokens_in, ai_tokens_out, ai_cost_cents, recipe_imports, recipe_failures | Counts only, for the limit and `/ops` |

**API** (device-authenticated and rate-limited, like sync):

- `GET /api/grocery/deals?stores=walmart,publix,foodcity,aldi&zip=37363`: this week's saved deals for each store, and marks those stores as wanted. A store with nothing yet this week says `pending`, and the phone checks back.
- `POST /api/recipe/import`: `{url}` → the recipe read from the page. Nothing saved. Follows Fix 21: http/https on ports 80 and 443 only, no private or link-local addresses, at most 3 redirects, stops at 2 MB and 10 seconds. Reads `application/ld+json` with `@type: Recipe`. If the page has a picture, the phone fetches it through the same route, then shrinks and locks it before upload.

**The weekly AI search:** the existing 5-minute cron (`wrangler.jsonc`) gets one more job. Early each Wednesday her time (Publix, Food City and Aldi ads start Wednesday in most places; Claude confirms each at build time, and the job uses the dates the ad itself gives), it searches each wanted store, one at a time. The call uses the official Anthropic SDK (`@anthropic-ai/sdk`, the first package the Worker depends on; Cloudflare's build installs it by itself) with the `ANTHROPIC_API_KEY` secret:

- model `claude-haiku-5-5` (or `claude-sonnet-5-5` if the comparison in section 1 says so), set in one place, the `DEALS_MODEL` variable in `wrangler.jsonc`, so switching is a one-line change Claude pushes; web search with `max_uses: 10` (the newest web search version the model takes; Claude checks which at build time), limited to the store's own site and a few weekly-ad sites, `user_location` Ooltewah, TN;
- structured output (`output_config.format`): `{validFrom, validTo, items: [{name, price, unit, tag, saves, wording, source}]}`;
- the answer is checked before it's saved (prices between $0.01 and $200, dates inside two weeks of today), and anything that fails is dropped. A run with no usable deals saves `empty`, and the phone says "No deals found for Walmart this week."

**Limits:** at most 1 search per store per week, plus one retry if it fails. A monthly AI limit (Worker variable `AI_MONTHLY_LIMIT_CENTS`, default $5) stops all searches once reached until the 1st; the app then says "Deals for Aldi are paused until 01/01." Stores are searched in order of how many items matched last week, so the most useful ones run first if the limit is close.

**Offline:** the phone keeps this week's deals and the last store lists in its own database, so a list checked at home still works in a store with no signal.

---

## 5. What Jen does (all taps and clicks)

**Steps 1 and 2 done Nov 28:** the key is made and the `ANTHROPIC_API_KEY` secret is in Cloudflare.

1. **Anthropic API key** (about 5 minutes): open **platform.claude.com**, sign in, **Settings** → **Billing**: add a card and buy $10 of credit, and turn off auto-reload so it can never charge more. Then **API keys** → **Create key**, named "Lifehack deals", and copy it. (Claude will check these button names again right before this part is built.)
2. **Add the secret** in Cloudflare: **Workers & Pages** → **lifehack** → **Settings** → **Variables and Secrets** → **Add** → Type **Secret**, Variable name `ANTHROPIC_API_KEY`, paste the key, **Deploy**. Until it's there, `/ops` says "Weekly deals are off: add the ANTHROPIC_API_KEY secret", and Groceries says "Weekly deals aren't set up yet". The list, the store lists by usual store, and the recipe box all work without it.
3. **Merge the pull request** on github.com.
4. **Top up credit** when `/ops` says it's running low (on Haiku, $10 lasts about 5 months or more).

Never paste the key to Claude or into the chat. It goes straight into Cloudflare.

---

## 6. When something goes wrong

- **The AI search fails or finds nothing:** that store shows "No deals found this week", and her items follow her rules as if nothing were on sale there. After 2 failed weeks in a row for every store, a helper alert (Fix 19): "Weekly grocery deals haven't updated" (no store or item names).
- **The AI misreads a price:** the note under every list stays: "Check prices at the store." The ad's own wording is shown for any deal matched loosely.
- **Monthly AI limit reached, or credit used up:** searches pause; `/ops` shows which.
- **A recipe link fails:** "Couldn't read a recipe on that page. Type it in, or take a photo." Nothing is saved.
- **Worker in maintenance (503):** treated as offline, as usual; the list and the last store lists still work.

**On `/ops`** (counts and times only, never items or recipes): for each searched store, the last weekly search, its status and number of deals; AI searches and cost this month against the limit; whether credit ran out; recipe imports this month and failures; whether `ANTHROPIC_API_KEY` is set.

---

## 7. Privacy (one line added to the privacy note)

> Your shopping list stays on your phones. Weekly deals are found by searching each store's ad, without your list, and your phone matches them to your list. Recipe links you add are opened by Lifehack's server to read the recipe; it doesn't keep them.

- **Friends (Phase 8):** deals are cached per store and zip, so friends near her share the same weekly searches and the cost doesn't grow per household.

---

## 8. Tests (GitHub Actions)

Store plan rules (each rule, BOGO at half, usual store, Fewer stops, no deal anywhere); deal matching (exact, loose, never into a disallowed store); the next-morning clear; quantity and name from ingredient lines; splitting read text into ingredients and steps; recipe search; the recipe page reader against saved sample pages; Fix 21's import limits (private addresses, redirects, size, time); the AI answer check (bad prices and dates dropped); the weekly schedule, only wanted stores, and the monthly limit; behavior with the secret missing; the migration applies cleanly. The AI is replaced by a fake server in tests, so tests never spend money.

---

## 9. Build order inside the phase

Each step is usable by itself, so it can merge on its own if wanted.

1. **The list and the recipe box** (no outside services): Add an item with suggestions, check off, Buy again, her 4 stores with rules and the usual store, recipes typed, from a photo or kept as a photo, Add to my list, the dessert link.
2. **Recipe from a link** (the Worker's import route).
3. **Weekly deals** (needs Jen's steps 1 and 2): the AI search, the store lists with deals, Fewer stops, `/ops`.

---

## 10. Prototype changes to make first (CLAUDE.md rule 3)

**All done Nov 28** (the list below was added to the prototype before the app). **Done earlier Nov 28:** her 4 stores (Walmart as usual store, Publix, Food City, Aldi), deals only from the weekly ads, "No deal this week" items going to the usual store, Fewer stops for deals saving under $1, and the note that her list isn't sent anywhere.

Still to add before building (everything the Food screen shows now stays):

- quantities and notes on list items, suggestions as she types, check-off with **Got it** and **Undo**, **Buy again**;
- **Add a store** (with Dollar General), **Remove**, and a store's rule screen with **Make this my usual store**;
- a recipe screen (in place of today's "In the app…" message) with **Add to my list**, and the three add flows (link, photo with **Just keep the photo**, typed) in place of "coming soon";
- **See the recipe** on a dessert.

---

## 11. Questions for Jen (all answered Nov 28)

1. ~~AI model~~ **Answered Nov 28:** not Opus. Haiku 5.5 first, Sonnet 5.5 if Haiku misses too many (section 1). The monthly limit is $5.
2. ~~Usual store~~ **Answered Nov 28:** Walmart is where items with no deal go.
3. ~~Today~~ **Answered Nov 28:** no shopping card on Today. The list lives in More → Food.
4. ~~"No meat"~~ **Answered Nov 28:** dropped at Jen's request (it meant "I don't buy meat there"). The rules are Anything, Deals only and BOGO only.

---

## 12. Costs and outside risks

- **Running cost:** about $1–2 a month in AI for 4 stores on Claude Haiku 5.5 (about $3.50–4.50 on Sonnet 5.5); Dollar General would add about a quarter of that. The Worker and D1 stay on Cloudflare's free plan at this size.
- **AI-found deals can be wrong or late,** and Walmart's Rollbacks are hard to find without an ad. That's why every list says to check prices at the store, and why the ad's own wording is shown when the match is loose.
- **A store may block searches of its site.** Then the search uses weekly-ad sites that republish it, or that store shows "No deals found this week".

**Sources (Nov 28, 2026):** platform.claude.com/docs (web search tool: "$10 USD per 1,000 searches, plus standard token costs"); Anthropic model pricing (Claude Haiku 5.5 $0.10 / $0.50 and Claude Sonnet 5.5 $2 / $10 per million tokens).
