# Lifehack

One app on her Samsung that answers "what's my day?" the moment it opens. A static web app (no build step) on Cloudflare Pages, a small Worker for sync, and her data encrypted on her own devices.

- Plan: `docs/PROPOSED-FIXES.md` (v0.9 decisions on top of the v0.8 architecture and roadmap)
- Status: **Phase 0 (foundations) in progress**

## What works now (Phase 0, first slice)

- Setup on her phone: a 6-digit PIN, then fingerprint unlock (passkey + PRF), then a printable recovery sheet (13 groups of 4 characters).
- Lock screen: fingerprint, PIN (with the wait after 5 wrong tries), or the recovery sheet. Locks after 5 minutes in the background.
- Everything saved on the phone is encrypted (AES-GCM, WebCrypto). Only a date index stays plain, and it never leaves the phone.
- Today: Friday stop time from sunset at home (Ooltewah, TN 37363 by default) minus her buffer.
- More: home location, sunset buffer, print a new recovery sheet, phone check, lock now.
- **Phone check** (`/check.html`): tests her phone against the plan's speed targets, checks fingerprint (PRF) support, storage and notifications, and copies the results to send to Ray.
- Works offline once opened (service worker), with an **Update** button instead of surprise reloads.
- Sync Worker (`worker/`): invite-only household creation, device tokens, encrypted record sync with clock-safe "newer edit wins". Not connected to the app until you deploy it.

Not yet: pairing a second device and the helper phone, restoring on a wiped phone from the server, the reminder queue and push, QR on the recovery sheet. These are the rest of Phase 0.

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

On her phone, in **Chrome** (not Samsung Internet):
1. Open the phone check, tap **Check this phone** and **Test fingerprint protection**, then **Copy results** and text them to yourself. Then delete the "Lifehack phone check" passkey in Google Password Manager.
2. Open the app, then Chrome menu → **Add to Home screen** (Install).
3. Settings → Apps → Chrome → Battery → **Unrestricted**, so notifications aren't delayed. Do the same on your phone.

## Turn on sync (when you're ready)

```
npx wrangler login
npx wrangler d1 create lifehack            # copy the database_id it prints
npx wrangler d1 execute lifehack --remote --file=worker/schema.sql
npx wrangler secret put SETUP_SECRET       # a long random string; this is the invite code
```

Then add the `d1_databases` block shown in `wrangler.jsonc` with that id, push, and send her the setup link as `https://lifehack.meta-suchon66.workers.dev/#invite=<SETUP_SECRET>`.

## Layout

```
wrangler.jsonc                      the Cloudflare Worker: serves public/ and /api/
public/index.html, theme.css        app shell and the whole look (restyle = replace theme.css)
public/js/app.js                    views
public/js/check.js                  phone check page
public/js/core/                     data, sync, encryption, calculations; never touches the page
public/vendor/                      Dexie and the Atkinson Hyperlegible font (no CDN at runtime)
public/sw.js, manifest.webmanifest  offline + install
public/prototype/                   clickable prototype (rebuild: node public/prototype/build.mjs)
worker/                             API code and the D1 schema
tests/                              node --test
```
