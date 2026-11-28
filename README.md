# Lifehack

One app on her Samsung that answers "what's my day?" the moment it opens. A static web app (no build step) on Cloudflare Pages, a small Worker for sync, and her data encrypted on her own devices.

- Plan: `docs/PROPOSED-FIXES.md` (v0.9 decisions on top of the v0.8 architecture and roadmap)
- Status: **Phase 0 (foundations) in progress**

## What works now (Phase 0)

- Setup on her phone: a 6-digit PIN, then fingerprint unlock (passkey + PRF), then a printable recovery sheet (13 groups of 4 characters, plus a QR code of the same key).
- Lock screen: fingerprint, PIN (with the wait after 5 wrong tries), or the recovery sheet. Locks after 5 minutes in the background.
- Everything saved on the phone is encrypted (AES-GCM, WebCrypto). Only a date index stays plain, and it never leaves the phone.
- Today: Friday stop time from sunset at home (Ooltewah, TN 37363 by default) minus her buffer.
- More → Settings: pay schedule, home location, sunset buffer, phones and tablets, test my recovery sheet, print a new recovery sheet, phone check, lock now.
- **Restore a phone** (Fix 1, 16): on a new or wiped phone, **I already use Lifehack → Use my recovery sheet**, type or scan the sheet, choose a PIN, and everything comes back from the server. A separate secret from the sheet finds her household; the server keeps only its hash.
- **Add a phone or tablet** (Fix 2): on her phone, **Settings → Phones and tablets → Add**. It shows an 8-character code and a QR link (works once, for 15 minutes). The new phone types or scans it, both screens show the same 6 digits (worked out from the new phone's key), and she taps **Yes** under the scam warning. A **helper's** phone (Ray's) gets the key 24 hours later, and she can cancel before then. Helper phones are view-only for now.
- **Test my recovery sheet** checks the sheet against the server without changing anything. **Print a new recovery sheet** saves the new one on the server first, and the old sheet stops working everywhere.
- **Phone check** (`/check.html`): tests her phone against the plan's speed targets, checks fingerprint (PRF) support, storage and notifications, and copies the results to send to Ray.
- No service worker for now: it's a plain website, so a refresh always shows the latest version. Offline use, the home-screen install and the new icon come at the end of the build. `public/sw.js` only removes the service worker phones picked up earlier.
- Sync Worker (`worker/`): invite-only household creation, restore, pairing, device list and removal, encrypted record sync with clock-safe "newer edit wins", and rate limits per device and per address (Fix 21). The app syncs when unlocked, once a minute while open, and when she leaves it. Waiting for the sync database (below).

Not yet in Phase 0: the data-use counter (Fix 4). Removing a device doesn't change the household key yet (that re-key comes with Phase 3), so remove only devices that never got the key, or ones you trust deleted it. The reminder queue and push are Phase 1.

## Try it on your computer

```
npm run dev
```

Opens Lifehack at http://localhost:8787 with the real Worker and a throwaway database. Start a household at http://localhost:8787/#invite=dev, then open a second browser profile (or a private window) to pair or restore. Fingerprint unlock and QR scanning need a phone.

## Prototype to show her

`public/prototype/` is a clickable prototype with sample data, built from the app's own theme, icons and core logic so it never drifts from the real rules. After changing it, run `node public/prototype/build.mjs`. It's online at `/prototype/`.

## Run the tests

```
npm test
```

No installs needed (Node 22+). Tests cover sunset times for Ooltewah against an independent library, repeats (month ends, leap years), the sync clock, encryption, pairing codes, the recovery key, bill math, the Worker's SQL, and that every app file works offline.

## Online

One Cloudflare Worker, **lifehack**, serves the app and the sync API from the same address:

- App: https://lifehack.meta-suchon66.workers.dev
- Phone check: https://lifehack.meta-suchon66.workers.dev/check
- Prototype: https://lifehack.meta-suchon66.workers.dev/prototype/
- API: `/api/health` answers `{"ok":true,"sync":false}` until the sync database is added.

The Worker is connected to this GitHub repo, so every push to `main` deploys it (`npx wrangler deploy`, configured by `wrangler.jsonc`). Other branches get preview addresses like `<branch>-lifehack.meta-suchon66.workers.dev`.

Her fingerprint login is tied to the address. Moving to a custom domain later means setting fingerprint unlock up again on each device, so decide before her real setup.

Her phone check (Galaxy S26 FE, Chrome 158) passed: fingerprint protection (PRF) works, PIN unlock 66 ms, Today 1 ms. Don't do her real setup until sync, pairing and restore are built; until then her data would live only in that phone's Chrome.

## Turn on sync (when you're ready)

```
npx wrangler login
npx wrangler d1 create lifehack            # copy the database_id it prints
npx wrangler d1 execute lifehack --remote --file=worker/schema.sql
npx wrangler secret put SETUP_SECRET       # a long random string; this is the invite code
```

Then add the `d1_databases` block shown in `wrangler.jsonc` with that id (or paste the id to Claude), push, and send her the setup link as `https://lifehack.meta-suchon66.workers.dev/#invite=<SETUP_SECRET>`.

## Layout

```
wrangler.jsonc                      the Cloudflare Worker: serves public/ and /api/
public/index.html, theme.css        app shell and the whole look (restyle = replace theme.css)
public/js/app.js                    views
public/js/check.js                  phone check page
public/js/core/                     data, sync, encryption, calculations; never touches the page
public/vendor/                      Dexie, qrcode-generator and the Atkinson Hyperlegible font (no CDN at runtime)
public/sw.js, manifest.webmanifest  install comes at the end; sw.js removes the old one for now
public/prototype/                   clickable prototype (rebuild: node public/prototype/build.mjs)
worker/                             API code and the D1 schema
tests/                              node --test
tools/dev-server.mjs                local server: app + Worker + in-memory database (npm run dev)
```
