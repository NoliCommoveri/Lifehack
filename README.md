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

`prototype/` is a clickable prototype with sample data, built from the app's own theme, icons and core logic so it never drifts from the real rules. After changing it, run `node prototype/build.mjs`. Once Pages is set up it's at `lifehack.pages.dev/prototype/`.

## Run the tests

```
npm test
```

No installs needed (Node 22+). Tests cover sunset times for Ooltewah against an independent library, repeats (month ends, leap years), the sync clock, encryption, pairing codes, the recovery key, bill math, the Worker's SQL, and that every app file works offline.

## Put it online (Cloudflare Pages)

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick this repo.
2. Project name: **lifehack** (that gives `lifehack.pages.dev`). If Cloudflare says the name is taken, stop and pick the final address now: her fingerprint login is tied to it, and moving later means setting it up again on every device.
3. Production branch: `main`. Build command: *(none)*. Build output directory: `/`.
4. Every other branch gets its own preview address, such as `<branch>.lifehack.pages.dev`. Test there; her real data only ever lives on `lifehack.pages.dev`.

Then on her phone, in **Chrome** (not Samsung Internet):
1. Open `https://lifehack.pages.dev/check.html`, tap **Check this phone** and **Test fingerprint protection**, then **Copy results** and text them to yourself.
2. Open `https://lifehack.pages.dev`, then Chrome menu → **Add to Home screen** (Install).
3. Settings → Apps → Chrome → Battery → **Unrestricted**, so notifications aren't delayed. Do the same on your phone.

## Deploy the sync Worker (when you're ready for sync)

```
cd worker
npx wrangler login
npx wrangler d1 create lifehack            # paste the database_id into wrangler.toml
npx wrangler d1 execute lifehack --remote --file=schema.sql
npx wrangler secret put SETUP_SECRET       # a long random string; this is the invite code
npx wrangler deploy
```

Put the Worker's URL in `js/config.js` (`API_URL`), and send her the setup link as `https://lifehack.pages.dev/#invite=<SETUP_SECRET>`.

## Layout

```
index.html, theme.css        app shell and the whole look (restyle = replace theme.css)
js/app.js                    views
js/check.js                  phone check page
js/core/                     data, sync, encryption, calculations; never touches the page
vendor/                      Dexie and the Atkinson Hyperlegible font (no CDN at runtime)
sw.js, manifest.webmanifest  offline + install
worker/                      Cloudflare Worker API and D1 schema
tests/                       node --test
```
