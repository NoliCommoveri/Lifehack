# Lifehack: rules for Claude

Who's who: **Mom** ("her" everywhere in the code and docs) uses Lifehack on her Samsung. **Jen** builds and runs it, and is the only helper. Ray is not involved: don't name him in the app, the docs or the code.

## 1. Jen has no command line. Nothing may require one.

Jen (the owner, who runs Lifehack and is Mom's only helper) has no terminal, CLI or Node install. Nothing in building, deploying or running Lifehack may require Jen to run a command. That covers `npm`, `npx`, `wrangler`, `git`, `node`, `curl` and any shell.

- **Everything Jen does is a tap or a click** on a phone or in a web browser: the Cloudflare dashboard, GitHub's website, the Lifehack app, or a message to Claude.
- **Claude runs commands, Jen doesn't.** Tests, builds, the local dev server and scripts run in Claude's own sessions or in GitHub Actions. Never end a step with "run this command".
- **Deploys happen by merging on GitHub.** Cloudflare builds the Worker from the repo on every push to `main`. Jen merges pull requests on github.com.
- **Database changes apply themselves** (the KennelPort pattern, `worker/src/gate.js`). The first request after a deploy applies any pending migration, all or nothing. The API answers 503 `maintenance` only while that runs or if it fails, and the app treats that as offline. A drifted migration is never touched automatically. Never ask Jen to paste SQL. Add a new numbered file in `worker/src/migrations/` plus a line in its `index.js`, and never edit a shipped one.
- **`/ops` is the fallback** (the KennelOS pattern): a page on the Worker, signed in with the `OPS_TOKEN` secret, with no scripts. It shows each migration as applied, pending, drifted or orphaned. A pending one there means applying it failed, and **Apply pending** re-runs it and shows the error.
- **Health is on `/ops` too.** It shows counts and times only, never her records, device names or keys. New things worth watching go there, not in a log Jen would need a terminal to read.
- **Cloudflare settings Jen must make** (creating the database, adding a secret) are written as dashboard click paths, with the exact names of menus and buttons, in the README. If Jen needs to send Claude a value (like a database ID), say exactly where on the page to find it. Claude then puts it in `wrangler.jsonc` and pushes.
- **Before writing any instructions for Jen, check them for commands.** If a step seems to need one, find the dashboard or GitHub way, or have the Worker or a GitHub Action do it.

## 1b. Never gate Jen on a helper phone (Jen, Dec 4).

Jen signs in on a helper phone. Unless Jen explicitly says so, nothing may work only on Mom's phone or skip a helper's phone: no feature, record move, check, screen or button. If you think something should be limited to her phone, propose it to Jen with the reason and wait for her OK; don't build it first.

## 2. End every session with a recap for Jen.

The last message of each session has two short parts, in plain words, no code or file names:

- **What she can do now.** Only things Mom can actually do in the app today: merged to `main` and deployed at lifehack.immotus.app. Say each as something she does ("Add a doctor visit that repeats every 3 months"), grouped by screen. Leave out anything not merged yet, built but hidden, planned, or behind the scenes (tests, sync code, `/ops`, migrations). If this session's work is waiting on a pull request, say so separately: "Once you merge it, she'll also be able to …".
- **Next session.** What the next planned session should deliver, taken from the roadmap in `docs/PROPOSED-FIXES.md` (Fix 14) and README's "Still to come", again as things she'll be able to do, plus anything Jen has to do first (a merge, a dashboard step).

Check the recap against the code on `main`, not against memory or the plan. Keep README's "What works now" in step with it.

## 3. The prototype is the plan. Check it every session.

The clickable prototype (`public/prototype/`, online at `/prototype/` and on claude.ai as "Lifehack Prototype") shows what Lifehack should look like and do.

- **Before building anything, open the prototype** and build the app to match its screens, words and flow. If the app and the prototype disagree, ask Jen which is right before changing either.
- **Every new request goes into the prototype too.** A change Jen asks for (a screen, a button, wording, a layout) is made in `public/prototype/proto.js` as well as, or before, the app, so the prototype always shows the full plan, built or not.
- Rebuild it with `public/prototype/build.mjs` after changing it, click through it in a browser, and republish the claude.ai "Lifehack Prototype" page so Jen sees the same version on her phone.
- **The app and the prototype never drift.** Every change goes into both, in the same pull request: a screen, a button or wording changed in the prototype is built into the app in that same session, and a change to the app is shown in the prototype. Never write "the app follows once Jen OKs it"; if Jen hasn't OK'd a change, it doesn't go into either one. Before the pull request, open the prototype and the app side by side on every screen the session touched and check they match.
- **Match exactly (Jen, Dec 1).** Before the pull request, each screen the session touched must match between the prototype and the app exactly: the same words, buttons, tabs, order, icons, colors, tags, numbers and formats (dates, times, money), and the same empty states, toasts and printed pages. The only allowed difference is the spacing between lines. Jen once had to fix 56 differences by hand; that must not happen again.
- **How it's checked (Jen, Dec 4).** `tools/side-by-side.cjs` opens both with the same sample data, day and clock, taps the same things on both, and checks every step two ways:
  - **What's behind the screen:** the title, the back target, the page's HTML, the Undo bar, toasts and messages, and that nothing is wider than the phone.
  - **What she sees** (`tools/look.cjs`): the two screenshots compared pixel by pixel (only font antialiasing tolerated), and the position, size, colors, fonts, borders, corners, padding, words and icon of every element shown, in light and dark, at 300, 360 (her phone) and 412 px, printed too for pages she prints. Each difference is told in words and drawn side by side in red.
  - A screen counts as checked only when both parts pass, every line ending ✓ for both themes and all three widths. Never say a screen matches from its HTML alone. Add steps to the tool for each screen you touch (including its empty states, toasts, open menus and dialogs), fix every difference in the same pull request, and say in the pull request that the check was done and found nothing left.
- **Styles for anything the app shows live in `public/theme.css`, never in `proto.css`.** Both load theme.css; only the prototype loads `public/prototype/proto.css`, so a rule there for something the app draws makes the two look different while their HTML is the same (Add's tiles were two across in the prototype and one long column on her phone for weeks). proto.css holds only the prototype's own frame (its yellow "Prototype" line), each rule with a comment saying why the app never shows it; `tests/proto-css.test.js` fails otherwise.
- **Only what the session touched, and only when Jen asks (Jen, Dec 2).** The side-by-side check covers the screens built or changed in this session, not the whole app (`ONLY="..."`); the full baseline of every screen was done on Dec 4. Don't run it, and don't open the pull request, until Jen asks: she may have more requests after the first one, and those go into the same session's work first. Tests and the prototype rebuild still run as Claude goes.
- Nothing in the prototype may be dropped by accident. When rebuilding a screen, keep everything it already shows unless Jen asked for it to go.
