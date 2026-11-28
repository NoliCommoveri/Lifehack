# Lifehack: rules for Claude

## 1. Ray has no command line. Nothing may require one.

Ray (the owner) has no terminal, CLI or Node install. Nothing in building, deploying or running Lifehack may require him to run a command. That covers `npm`, `npx`, `wrangler`, `git`, `node`, `curl` and any shell.

- **Everything Ray does is a tap or a click** on his phone or in a web browser: the Cloudflare dashboard, GitHub's website, the Lifehack app, or a message to Claude.
- **Claude runs commands, Ray doesn't.** Tests, builds, the local dev server and scripts run in Claude's own sessions or in GitHub Actions. Never end a step with "run this command".
- **Deploys happen by merging on GitHub.** Cloudflare builds the Worker from the repo on every push to `main`. Ray merges pull requests on github.com.
- **Database changes apply themselves** (the KennelPort pattern, `worker/src/gate.js`). The first request after a deploy applies any pending migration, all or nothing. The API answers 503 `maintenance` only while that runs or if it fails, and the app treats that as offline. A drifted migration is never touched automatically. Never ask Ray to paste SQL. Add a new numbered file in `worker/src/migrations/` plus a line in its `index.js`, and never edit a shipped one.
- **`/ops` is the fallback** (the KennelOS pattern): a page on the Worker, signed in with the `OPS_TOKEN` secret, with no scripts. It shows each migration as applied, pending, drifted or orphaned. A pending one there means applying it failed, and **Apply pending** re-runs it and shows the error.
- **Health is on `/ops` too.** It shows counts and times only, never her records, device names or keys. New things worth watching go there, not in a log Ray would need a terminal to read.
- **Cloudflare settings Ray must make himself** (creating the database, adding a secret) are written as dashboard click paths, with the exact names of menus and buttons, in the README. If Ray needs to send Claude a value (like a database ID), say exactly where on the page to find it. Claude then puts it in `wrangler.jsonc` and pushes.
- **Before writing any instructions for Ray, check them for commands.** If a step seems to need one, find the dashboard or GitHub way, or have the Worker or a GitHub Action do it.
