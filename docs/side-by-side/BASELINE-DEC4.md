# Side-by-side baseline, Dec 4: where it stopped

Jen asked (Dec 4) for one pull request that: moves every proto.css rule for something the app draws into
theme.css, with a test; makes `tools/side-by-side.cjs` compare what she sees (pixels and every element's
place, size and style, light and dark, 300/360/412, printed pages too) as well as what's behind the screen;
runs the whole check once on every screen and fixes every difference until each line ends ✓; publishes
before-and-after pictures for Jen as a claude.ai page; updates CLAUDE.md rule 3; rebuilds and republishes
the prototype; and ends with the rule 2 recap plus a list of every difference and its fix.

Jen stopped the session before the baseline came out clean ("Obviously this isn't working"). Everything
below is on branch `ccr-dd003abd-izc3t1`. **No pull request yet; nothing is merged.**

## Done (on the branch)

- **theme.css / proto.css:** every proto.css rule for something the app draws is in theme.css (block
  "Moved from prototype/proto.css (Dec 4)" at its end). proto.css keeps only `.demo` and `.demo strong`
  (the yellow "Prototype" line), each with a comment. `tests/proto-css.test.js` fails if proto.css styles
  any class, id or element the app draws, or has a rule without a comment.
- **The check looks:** `tools/look.cjs` (new) and `tools/side-by-side.cjs`. Each step: behind the screen
  (title, back target, page HTML, Undo bar, toasts, nothing wider than the phone) and what she sees (pixel
  comparison with antialiasing tolerated, and every element's box, colors, fonts, borders, corners,
  padding, words and icon), in light and dark at 360, 412 and 300 (printed pages too). Pictures of each
  failing step go to `<out>/look/`, a summary to `<out>/side-by-side.json` after every step.
  `ONLY="..."` still works. Run: start `node tools/dev-server.mjs` (after `npm ci`), then
  `SAVE="dark 360" NODE_PATH=$(npm root -g) node tools/side-by-side.cjs <out>`. Restart the dev server
  before each run. A full run takes about 1½ hours (395 steps × 6 looks).
- **CLAUDE.md rule 3** describes the real check (already committed).
- **Fixes from the baseline** (prototype is the plan unless Jen said otherwise):
  - The prototype didn't light the bottom tab on 70 screens under a tab (Jen, Dec 4: light the tab). `PARENT`
    in proto.js now has every one (the 6 Health pages from `HV_PAGES` were the last).
  - Recovery sheet and Add a phone showed a gray box for the QR code in the prototype: now real QR codes
    (`qrSvg` and the vendored qrcode.js are built into the prototype).
  - A card's page, From your bank, on her phone: "checked today 9:14 AM" and "Last: …, Sun 11/29/2026",
    posted and pending as the prototype (money.js). README notes it.
  - Linked card names: the prototype said "Discover card · Discover" / "Visa card · Citi"; Jen chose her
    phone's "Discover card ••4417" (Dec 4). The prototype's `bankLabel` now does that.
  - App version 0.63.1, sw.js rebuilt. `npm test`: 757 pass.
- **Fixes to the check itself** (not differences she sees): pictures of one part are rounded to whole
  pixels with the outer rim and rounded corners left out, and floating bars/toasts hidden; a stale Undo bar
  from an earlier step runs out on both; ids made during the run (random on her phone, clock-based in the
  prototype) count as the same; the prototype's sample People and recipes go into the app; steps that had
  drifted from People P2 (Caleb's family, Grace's relationship, Add a gift) follow the current screens;
  people's chips are tapped by their names.

## Where it stopped

- Run 1 (`run1-first-200-steps.json`): 200 steps, 93 differed; it died at step 200 (a stale step).
- Run 3 (`run3-all-395-steps.json`): all 395 steps, **13 differed, all from the check, none she sees**:
  11 were ids made during the run (Plan lunch, Eat in, Dino Mini Golf, Same person as…, Bobby, Add a
  birthday, Typing/Picked Bobby, More: People's Food tile), 1 a stale Undo bar (the Crab Shack rated), and
  2 the update popup steps, which pictured the whole Settings page behind the popup. The recipe box step
  also lacked the prototype's recipes on her phone.
- The last commit on the branch scopes the two popup steps to `.popwrap > section` and widens the id rule
  to any attribute (`="p1796…x9s9"` / `="UBKnwy7Du63mbU9F"`). **It was never run.**

## Next session

1. `ONLY=` run on the 13 steps above; then one full run; fix anything left until 395 ✓.
2. Report page for Jen: `make-report.py BEFORE_DIR AFTER_DIR OUT_DIR fixes.json` (before = run 1, after =
   the clean run; pictures are not in the repo, so it needs fresh runs), then publish it with the
   artifacts tools and link it in the pull request.
3. Rebuild the prototype, `npm test`, republish claude.ai "Lifehack Prototype"
   (slug eac7c54c-8e98-44fa-9c75-1e5fe4756807).
4. Pull request (list the moved rules and every difference with its fix), then the rule 2 recap for Jen.

Lessons: test the check's own flow with `ONLY="none"` (runs every tap, compares nothing, minutes not hours)
before a full run; the full runs died twice at steps that had drifted since the check was last run in full
(People P1 and P2 changed screens after it).
