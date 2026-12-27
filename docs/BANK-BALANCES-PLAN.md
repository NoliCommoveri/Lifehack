# Plan: bank and card balances (Phase 9)

**Status:** built Nov 29, 2026 (version 0.15.0), waiting on its pull request. Researched Nov 28, 2026. **Moved before Phase 8 (Friends)** at Jen's request (Nov 29); still before the install (Last). See the roadmap in `PROPOSED-FIXES.md`, Fix 14.

**Decided Nov 29 (Jen):**
- **Step 0 passed:** all but one card connected in SimpleFIN, 13 logins. The one that didn't is a store card ("commodity card"; Comenity is the likely name, to be confirmed by Jen). It waits for Plaid or card alert emails (sections 9 and 10).
- **Balances stay behind the fingerprint**, in Money only (open question 2).
- **Helpers don't see balances** (open question 3). This changed the locking in section 4: no household inbox key; each check is locked separately for each of her own phones, with that phone's own key. A helper's phone gets no copy and the Worker turns it away.
- **"Looks paid" and "Looks like it came" are wanted** (open question 4), by amount or by the name on the bank statement. Still only her tap marks a bill paid (Fix 8).
- **Second tithe account (Jen, Nov 29, version 0.17.0):** she picks one bank account as her second tithe account. Tithes shows how much second tithe to move there, and a matching deposit into it marks that paycheck's move **Paid it by itself**, Jen's choice, the one exception to "only her tap". It's money moved between her own accounts, not a bill, and she can say **Not this one**. Bills are still never marked paid without her tap.
- **Order on Balances (Jen, Nov 29):** her 8 bank accounts include several at $0, so paycheck accounts come first, then the tithe account, then the rest by balance; the others go under labels (Savings, Not in use, her own) that fold away. Cards highest first, no-balance cards folded. Credit limits are typed by her.
- **Show every account, with Hide it** (open question 5).

**Goal:** one screen in Money that shows every bank account and credit card she has, with its balance and its last charge, updated by itself a few times a day. She never types a balance.

**Her accounts:** banks at Wells Fargo, Truist and Chime, and about 10 credit cards across American Express, Discover, Citi, Capital One, Bank of America and others. What matters for cost and limits is the number of **logins**, not cards: two Citi cards under one Citi login count once. Expect 10 to 13 logins.

---

## 1. What we'll use

| | Role | Cost |
| --- | --- | --- |
| **SimpleFIN Bridge** (simplefin.org) | Main source. One subscription connects up to 25 banks and card companies. Gives each account's balance, available balance, when the bank last updated it, and recent charges (up to 90 days back). | $1.50 a month or $15 a year |
| **Plaid** (plaid.com) | Backup, only for logins SimpleFIN can't reach. It can also give card due dates and minimum payments (Plaid "Liabilities"). | Free trial up to 10 logins; paid after that (prices only shown after applying) |
| **Card alert emails** (Cloudflare Email Routing) | Last resort for "last charge" on any card neither one reaches: the card's own "every purchase" alert email goes to a private Lifehack address. | Free |

**Why SimpleFIN first:** it's the cheapest, it has no approval process, and everything Jen does for it happens in a web browser. Lifehack talks to it with one plain web request; there's nothing to install. Plaid's big-bank connections (Chase, Wells Fargo, Capital One) need a company profile and a security questionnaire, and approval has been reported to take weeks to months, so Plaid is kept for gaps only.

**Not chosen:** Teller (unofficial bank access that breaks when a bank changes its site), and ready-made apps like Monarch or Rocket Money (they can't feed Lifehack, and they'd be one more app for her).

**What none of them do:** no provider pushes a balance the moment it changes. Banks update a few times a day at most. Plaid can notify the Worker when new charges arrive, but SimpleFIN can't, so Lifehack checks on a schedule (section 4). For a balance screen that's just as good.

---

## 2. Step 0: test her banks first ($1.50, before any building)

This answers the one unknown, whether every login connects, before we spend time building. **Chime** and **Truist** are the ones I couldn't confirm.

1. Jen opens **bridge.simplefin.org** in a web browser and creates an account.
2. Jen pays for one month ($1.50).
3. For each of her logins, use SimpleFIN's add-a-bank button, search for the bank by name, and sign in with her username and password. The bank may text a code to her phone, so do this with her, in person or on a call.
4. Jen sends Claude a list: which logins connected, which weren't found in the search, and which failed after signing in. No usernames, passwords or numbers.

Claude will confirm the exact button names on SimpleFIN's site when this phase is built. They weren't readable from outside an account during research.

**Outcome:**
- **All connect:** build sections 3–8 with SimpleFIN only.
- **Some don't:** build with SimpleFIN, then add Plaid for the missing ones (section 9), or card alert emails (section 10) if Plaid can't reach them either.

---

## 3. What she sees

**Money → Balances** (a new card at the top of Money, opening its own screen):

> **Balances**
> Updated today 7:02 am
>
> **In the bank · $2,140**
> Wells Fargo checking · $1,385 · Last: $42.17 Kroger, Tue
> Truist savings · $610 · Last: +$1,200 deposit, Fri
> Chime · $145 · Last: $9.99 Netflix, Mon
>
> **Owed on cards · $3,920**
> Discover · $1,210 owed · Last: $63.40 Publix, Tue
> Capital One · $480 owed · Last: $18.22 Walgreens, Mon
> … (each card)
>
> *Lifehack checks your banks every hour from 7 am to 11 pm.*
> **[ Check now ]**

- **Last charge** is the most recent charge or deposit: amount, the bank's description (cleaned up, for example "KROGER #123 OOLTEWAH TN" becomes "Kroger"), and the day. Tap an account to see its last 10.
- **Pending** charges show with "(pending)".
- **Cards show what she owes**, as a positive number with "owed", never a negative balance.
- **Out of date:** if a login hasn't updated in 2 days, its accounts turn amber: "Not updated since Mon. Chime may need you to sign in again." That comes with a **Fix it** button that opens SimpleFIN's site (section 6).
- **Check now** fetches fresh data. It works at most once every 15 minutes, so a day stays well under SimpleFIN's limit (section 4).
- The screen opens with her fingerprint, like the rest of Money (Fix 4).
- The note stays: "These are your own numbers to help you plan, not financial advice."

**Matching to her Lifehack accounts:** the first time a bank account appears, Lifehack asks once: "Which of your accounts is this? Discover ••1234." She picks from what she set up in Phase 4: a bank account from **Where it goes** (her paycheck accounts, Fix 8a, like "Bills account" and "Checking"), or a card from **My bills and cards**. She can also tap **Not one of these** to show it under its bank's name. After that, the balance shows on that account everywhere in Money. A paycheck account's card shows its balance next to "Still due". The payoff calculator can start from a card's real balance.

**Bills don't change.** Fix 8's rule stands: nothing is ever marked paid without her tap. Bank data is for information only. (Open question 4 asks whether a "Looks paid. Mark paid?" hint is wanted.)

---

## 4. How it works (for Claude)

**Connecting (one time).** On her phone (built Nov 29: her phones only, since a helper's phone can't see what it would connect), **Money → Connect my banks** asks for the **setup token** from SimpleFIN (the box accepts a paste). The phone sends it to `POST /api/bank/connect`. The Worker claims it (one POST to the claim address inside the token), which returns the **access address**. The Worker stores that address in D1 for this household, encrypted with the `BANK_KEY` secret (AES-GCM), and never sends it back to any phone. A setup token works only once.

**Checking.** The existing 5-minute cron (`wrangler.jsonc`) gets one more job. For each household with a bank connection, it fetches **every hour from 7 am to 11 pm her time** (Jen, Dec 26), plus any **Check now** taps (at most one per 15 minutes):

`GET {access address}/accounts?version=2&start-date={7 days ago}&pending=1`

That's 17 requests a day plus up to 3 **Check now** taps, under SimpleFIN's limit of 24. Going over gets warnings first and then gets the access disabled, so the Worker keeps a per-household daily count and refuses anything past 20.

**What's kept, and how it's locked.** The Worker reads the answer for an instant only. From each account it keeps the name, the last 4 digits if the name has them, balance, available balance, balance date, and the last 10 transactions (date, amount, description, pending). It adds any `errlist` messages, then **encrypts the whole snapshot to the household's inbox public key** and stores only that ciphertext, replacing the previous snapshot. Nothing readable is written to D1, logs or `/ops`.

- **Built Nov 29: locked for each of her phones, not a household inbox key.** Jen decided helpers don't see balances, and an inbox key kept as a vault record would reach the helper's phone. Each of her phones already has its own ECDH P-256 key pair (made at setup, the private half never leaves the phone; `devices.public_key`). The Worker locks one copy of each check for each of her own phones (kind `owner`, approved, not removed): a fresh ECDH key pair, HKDF (`lifehack-bank-snapshot:<household>`), AES-GCM with the household id as extra data, stored as `{ epk, iv, ct }` in `bank_snapshots`, one row per phone (`worker/src/bank.js`, `sealFor`; the phone's `openBankSnapshot` in `js/core/crypto.js`). A phone added later gets its copy at the next check. A removed phone's copy is deleted by the 5-minute housekeeping.
- **Kept in memory only.** The phone asks for its copy when Money or Balances opens, at most once an hour (or on Check now), and forgets it when Lifehack locks. Nothing about balances is saved on the phone.
- **Size:** about 13 logins × 10 transactions is a few KB per snapshot. That doesn't change Fix 4's data estimate.

**Matching and descriptions** happen on the phone: a `bankLinks` record for each SimpleFIN account (`{ acct, to: 'dep:<id>' | 'card:<id>' | 'tithe' | 'bank' | 'card', hidden, group, limit, since }`) says which of her paycheck accounts (`deposits`, Fix 8a) or cards it is, her second tithe account, or neither; whether she hid it; the label it folds under (`group`: Savings, Not in use, or hers); and a card's credit limit she typed (`limit`, since SimpleFIN doesn't send one). They sync like any record, so the helper's phone has them, but they hold no names or amounts. Cleaning up descriptions ("KROGER #123" → "Kroger") is a small list of rules in `js/core/bank.js`, with tests.

**"Looks paid" and "Looks like it came"** (Jen, Nov 29) also happen on her phone (`billHints`, `depositHints`). A bill or card due within the week looks paid when, from 10 days before it was due and after it was last paid, her bank shows money going out with its **Name on your bank statement** (a new optional field on bills and cards, `statementName`), or a fixed bill's exact amount; a matched card also counts its own payment. A paycheck deposit looks like it came when the bank account matched to it shows money in from 3 days before it was due: the fixed amount within $1, or within a quarter of last time's. Each charge is used once. The hint fills in the amount; her tap still does the rest.

**New database pieces** (one new numbered migration file, plus its line in `migrations/index.js`; shipped files are never edited):

| Table | Columns | Readable by the Worker? |
| --- | --- | --- |
| `bank_connections` | household_id, provider, access_ct (locked with `BANK_KEY`), time_zone, minute (a random minute for the 4 daily checks), created_at, next_check_at, last_check_at, last_ok_at, check_day, checks_today, fails_today, status (`new`, `ok`, `warning`, `failed`, `renew`, `disabled`, `nokey`), alerted_at | Only the access address, using `BANK_KEY` |
| `bank_snapshots` | household_id, device_id (one of her phones), fetched_at, data (locked to that phone's key) | No |

Built as migration `0008_bank.js`.

**API:** `POST /api/bank/connect` (setup token and her time zone), `GET /api/bank` (status, times and this phone's own locked copy), `POST /api/bank/refresh` (Check now, rate limited), `POST /api/bank/disconnect` (deletes the access address and every copy). All are device-authenticated, household-scoped and **her phones only** (`owner_only` for a helper).

**Disconnect:** **Money → Balances → Stop checking my banks** deletes both rows. The page also tells her how to cancel the SimpleFIN subscription on its site, because Lifehack can't do that.

---

## 5. What Jen does (all taps and clicks)

1. **Step 0** above.
2. **Add the `BANK_KEY` secret** once Claude says the code is ready. `/ops` gets a **Bank sync** section that shows a long random value to copy. In the Cloudflare dashboard: **Workers & Pages** → **lifehack** → **Settings** → **Variables and Secrets** → **Add** → Type **Secret**, Variable name `BANK_KEY`, paste the value, **Deploy**. Until it's there, `/ops` says "Bank sync is off: add the BANK_KEY secret" and Balances says "Not set up yet."
3. **Merge the pull request** on github.com.
4. **On bridge.simplefin.org**, use the button that makes a **setup token** for a new app (it's for Lifehack) and copy it.
5. **On her phone** (not a helper's): **Money → Connect my banks**, paste the token, **Connect**. Balances fill in within a minute, and she answers "Which of your accounts is this?" for each one.
6. **Renew SimpleFIN** yearly ($15), or monthly. If it lapses, Balances goes amber with "Your bank connection service needs renewing."

If `BANK_KEY` is ever changed, the stored access address can't be read anymore. `/ops` says so, and steps 4–5 connect again with a new token.

---

## 6. When something goes wrong

- **A bank wants her to sign in again** (common every few months, especially after a password change): SimpleFIN marks it in `errlist`. Balances shows that account amber with **Fix it**, which opens bridge.simplefin.org, where she or Jen signs in to that bank again. The helper's phone also gets a Fix 19 alert: "A bank connection needs attention" (generic text, never the bank's name).
- **SimpleFIN is down or the access is disabled:** Balances shows the last snapshot with its time, plus "Couldn't check your banks. Showing Mon 4:00 pm." After 2 days, a helper alert.
- **Worker in maintenance (503):** the app treats it as offline and shows the last snapshot, as usual.

**On `/ops`** (counts and times only, never names or amounts): households connected, last successful check, checks today, failed checks today, connections with warnings, and whether `BANK_KEY` is set.

---

## 7. Privacy (changes to the privacy note)

This is the one feature where the Worker briefly sees her data in readable form, so the overview's privacy sentence (Fix 4) gets one more line:

> If she connects her banks, the Worker fetches her balances and recent charges a few times a day. It reads them only for the moment it takes to lock them so that only her phones can open them, and never keeps a readable copy. The connection to her banks is stored locked with a separate key. SimpleFIN, and the company behind it (MX), also see this data.

- **Known risk:** in May 2026, an MX bug let up to 39 SimpleFIN users see each other's data (disclosed on SimpleFIN's security page). SimpleFIN can only read; it can't move money.
- **Friends (Phase 8):** each household uses its own SimpleFIN subscription, or none. Bank sync is off unless that household connects.
- **Emergency binder (Fix 24, item 9):** unchanged. It still prints accounts without full numbers, and balances aren't printed.

---

## 8. Tests and the gate

**Tests (GitHub Actions):** snapshot locking and unlocking, both directions; description clean-up rules; matching to accounts; card balance sign (shown as owed); the daily fetch cap and the Check now limit; behavior when `BANK_KEY` is missing; the migration applies cleanly. SimpleFIN is replaced by a fake server in tests, so tests never touch her real banks.

**Gate (she does it alone, on her phone):** opens **Money → Balances** and reads each bank's balance and each card's amount owed, with the last charge; taps **Check now**; and, when one is amber, knows to tap **Fix it** or call Jen.

---

## 9. If needed: Plaid for the gaps

Only if Step 0 finds logins SimpleFIN can't connect.

- Jen signs up at **dashboard.plaid.com** as a new team. New US teams start on Plaid's free **Trial**: up to 10 logins. Removing a login doesn't free its slot.
- In the Plaid dashboard, Jen copies the **client_id** and the **secret** and adds them in Cloudflare the same way as `BANK_KEY`: `PLAID_CLIENT_ID` and `PLAID_SECRET`.
- Her phone shows Plaid's own sign-in window (Plaid Link) for each missing bank. Plaid's script has to be allowed in the app's security headers (`public/_headers`).
- Plaid pings the Worker when new charges arrive (its `SYNC_UPDATES_AVAILABLE` webhook). Balances are fetched when that happens and on the same 4-a-day schedule. Everything is locked the same way, to the inbox key.
- **Extra if Plaid's Liabilities is in her plan:** each card's statement balance, minimum payment and due date could fill in Fix 8's card bills automatically. Bills would still never be marked paid without her tap.
- Big banks behind Plaid's OAuth (Chase, Wells Fargo, Capital One) may need Plaid's company profile and security questionnaire, which can take weeks. Keep that in mind if one of those is the gap.

---

## 10. If needed: card alert emails for "last charge"

For a card neither one can reach. This gives the last charge only, not the balance, unless the bank also sends a daily balance email.

- Jen turns on "every purchase" email alerts in that card's own app or website, sent to a private address like `charges-7f3k9q@immotus.app`. Claude makes the random part.
- In the Cloudflare dashboard: **immotus.app** → **Email** → **Email Routing** → **Routing rules** → **Create address**, with that custom address and the action **Send to a Worker** → **lifehack**. Check first that this doesn't disturb any email immotus.app already receives.
- The Worker's `email()` handler accepts mail only from that bank's sending domain, with passing DKIM. It reads the amount and merchant with a per-bank rule, locks the result to the inbox key, and keeps nothing else, not even the email.
- Bank emails change their wording without warning, so each rule has a test, and a failure turns into "Last charge unknown" rather than a wrong number.

---

## 11. Open questions for Jen

1. **"Trust"** in the request was taken to mean **Truist**. Is that right?
2. **Today screen:** should Today show one line, such as "Checking $1,385"? Or should balances stay in Money only, behind the fingerprint? The plan assumes Money only. **Money only (Jen, Nov 29).**
3. **Helper phones** can open Balances, since they hold the household key. Is that wanted? **No (Jen, Nov 29):** built so they can't.
4. **"Looks paid" hint:** when a charge matches a Due bill ("Electric, $118"), should Money show "Looks paid. Mark paid?" It would still take her tap (Fix 8). The plan leaves it out. **Yes, for bills and paychecks, by amount or the statement name (Jen, Nov 29).** Built.
5. **Savings and other accounts:** show every account SimpleFIN finds, or only ones she picks? The plan shows all and lets her hide one. **Show all, hide any in the app (Jen, Nov 29).** Built.
6. **Which card didn't connect?** Jen said a "commodity card"; probably a Comenity (Bread Financial) store card. Which store is it on? That decides Plaid or the card's alert emails.
7. **Card balances' sign:** SimpleFIN usually reports a card's balance as negative (owed). The app shows "owed" for that and "credit" for a positive one. Check on her first connect that each card shows the amount she owes, not "credit".

---

## 12. Costs and outside risks

- **Running cost:** $15 a year for SimpleFIN. The Worker, D1 and email routing stay on Cloudflare's free plan at this size. Plaid, if needed, is free up to 10 logins.
- **Rules may change:** the CFPB's open-banking rule (Section 1033) is paused by a court and being rewritten, and big banks (JPMorgan first) have started charging aggregators for data. That could raise SimpleFIN's or Plaid's prices, or change which banks they reach. Re-check prices and Step 0 right before building.
- **SimpleFIN is a small company.** If it shuts down, Balances goes amber and the rest of Money keeps working exactly as in Phase 4, typed by hand. Plaid would be the replacement.

**Sources (Nov 28, 2026):** simplefin.org/protocol.html; beta-bridge.simplefin.org (home, developers, security); support.plaid.com ("Can I use Plaid for free?", "Sandbox, Production, Trial plan and Limited Production"); plaid.com/docs (OAuth guide, launch checklist, transactions webhooks); developers.cloudflare.com (Email Workers); openbankingtracker.com (Section 1033 status, data access fees).
