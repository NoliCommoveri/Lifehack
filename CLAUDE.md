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

## 2. End every session with a recap for Jen.

The last message of each session has two short parts, in plain words, no code or file names:

- **What she can do now.** Only things Mom can actually do in the app today: merged to `main` and deployed at lifehack.immotus.app. Say each as something she does ("Add a doctor visit that repeats every 3 months"), grouped by screen. Leave out anything not merged yet, built but hidden, planned, or behind the scenes (tests, sync code, `/ops`, migrations). If this session's work is waiting on a pull request, say so separately: "Once you merge it, she'll also be able to …".
- **Next session.** What the next planned session should deliver, taken from the roadmap in `docs/PROPOSED-FIXES.md` (Fix 14) and README's "Still to come", again as things she'll be able to do, plus anything Jen has to do first (a merge, a dashboard step).

Check the recap against the code on `main`, not against memory or the plan. Keep README's "What works now" in step with it.
