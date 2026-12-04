# Birthdays and milestones (plan, Dec 3)

Mom's ask (Dec 3, passed on by Jen): "Can you add anniversaries. Also need a date of death option under the birthday."

Jen's framing (Dec 3): expand Birthdays to cover the major milestone dates of each person she cares about.

**Jen answered Dec 3 (below) and OK'd it. Two sessions, M1 then M2, both built Dec 3 (versions 0.62.1 and 0.62.2).** Each goes prototype first, then the app, in one pull request per session (CLAUDE.md rule 3). Jen's standing rules hold: nothing is required, and everything can be changed or removed.

## What she'll be able to do

- **The day someone passed away, under their birthday.** On a birthday's form, under **Birthday, with the year they were born**, a quiet button **+ The day they passed away** opens a second date. Once it's filled in:
  - Their birthday still comes every year, as **"Would have been 80"** in place of "Turns 80".
  - The day they passed shows every year too, as **"Remembering Dad · 3 years"**.
  - Their page says **"Lived to 79"** under the two dates, and no longer shows Gifts.
  - Families stop counting them as a kid or an adult, and their age stops going up.
- **Anniversaries.** **+ Add an anniversary** with:
  - **What**: Wedding, Baptism, Retirement, Started work, Moved in, or her own words.
  - **Who**: one or two people from her contacts. A wedding has two, and it shows on both their pages.
  - **The day, with the year**, plus the same **Remind me** chips as birthdays.
  - It comes back every year as **"Joe and Beth · 25th wedding anniversary"**. Big ones (25th, 40th, 50th, 60th) get a small star and a reminder a month before, so she has time for a card.
  - If one of the two has passed away: **"Would have been 50 years"**.
- **Each person's dates in one place.** A person's page (from Contacts or from the list) shows **Their milestones**: birthday, anniversaries, and the day they passed if there is one. Tapping a date opens it.
- **The list.** The **Birthdays** tile becomes **Birthdays and milestones**. It shows one list, soonest first, as today. Each line has a tag: **Birthday**, **Anniversary** or **Remembering**. Chips at the top narrow it to one kind.
- **Calendar and Today.** These show on their day like birthdays do now. The calendar's dot key gains **Anniversary**. A remembering day uses a soft gray dot, not the party yellow.
- **Phone reminders.** The text stays generic, never the name: "An anniversary tomorrow", "A day to remember tomorrow".

## Records (encrypted and synced, one record per thing)

- Birthdays gain `died: 'YYYY-MM-DD' | ''` and `rememberRemind: { week, day, morning }`, which is separate so she can choose quieter reminders for that day. Older birthdays read as they are.
- New table `anniversaries`: `{ what, date: 'YYYY-MM-DD', people: [contactId] (1 or 2), names: [text] (for people not in contacts), remind: { week, day, morning, month } }`. `month` is on by default only for the big ones.
- The rules stay as they are, in one place (`core/birthdays.js` grows into `core/specialdays.js`): Feb 29 shows on Feb 28, the years are worked out and never typed, and reminders never name anyone.
- **No Worker change and no migration.** Records are already generic and encrypted, so a new field or table needs nothing on the server. Jen does nothing in Cloudflare.

## Jen's answers (Dec 3)

1. **The tile's name:** **Birthdays and milestones**.
2. **Words:** "passed away" on the form, "Remembering …" on the calendar.
3. **Remembering reminders:** **That morning** only by default; she can change it.
4. **Anniversaries:** Wedding, Baptism, Retirement, Started work, Moved in, or her own words. Mom's own count too, with **Me** as a person.
5. **Gifts:** an anniversary has the same Gifts section as a birthday, for the couple.
6. **Contacts:** someone who passed away shows **In loving memory** and moves below the living in People (M1).

## Sessions

| Session | She'll be able to |
| --- | --- |
| **M1** (small) | Add **the day they passed away** under a birthday. See "Would have been 80" on their birthday and "Remembering Dad · 3 years" on the day every year. See "Lived to 79" on their page. Families stop counting them. Their contact shows **In loving memory**, below the living in People. Reminders for that day (That morning by default). |
| **M2** | Add **anniversaries** (what, one or two people, the day, reminders), with stars and a month-ahead reminder for big ones. The tile becomes **Birthdays and milestones**, with chips for each kind. Calendar and Today show anniversaries, and **Their milestones** appears on each person's page. |

Each session: change the prototype first, rebuild and republish it, then build the app to match. Add tests (Feb 29, a death before this year's birthday, a couple where one has passed, generic reminder text) and side-by-side steps for each touched screen. The side-by-side check and the pull request wait until Jen asks (rule 3, Dec 2).

## M1 as built (Dec 3, version 0.62.1)

- The rules are in `core/birthdays.js` (`died`, `rememberRemind`, `passedBy`, `nextRemembering`, `livedTo`; `upcoming` and `birthdaysOn` give `kind: 'bday' | 'remember'`), now built into the prototype too.
- What the app and the prototype both draw is in `screens/bdayview.js`, shared word for word: a line in the list, the top of the page, the In loving memory card, the form's turns line and The day they passed away, and the toast.
- Families: `ageGroup(contact, born, day, died)` gives `is: 'passed'` ("In loving memory"), and `groupOf` reads both dates from Birthdays. Family counts and the Feast's family chips leave them out; Contacts lists them after the living.
- The calendar's key shows **Remembering** (a gray dot) only once someone in Birthdays has passed away.
- The prototype's sample has Uncle Walt (born 12/20/1944, passed away 12/12/2023).

## M2 as built (Dec 3, version 0.62.2)

- The rules are in `core/anniversaries.js` (built into the prototype): `nextAnniv`, `annivsOn`, `annivLabel` ("25th wedding anniversary", "3rd work anniversary", "1st anniversary: Moved to Tennessee"), `annivWho` ("Jen and Mike", "You"), `annivPassed`, `cleanAnniv`, `annivReminders` ("A big anniversary in a month", "An anniversary in a week", "tomorrow", "today").
- The record: table `anniversaries`, `{ what, date, people: ['me' | contactId] (one or two), remind: { month, week, day, morning } }`. People are picked from her contacts (or Me); there is no typed name for someone not in Contacts. No Worker change, no migration.
- What both draw is in `screens/bdayview.js`: the list with its chips (`msListB`), a row, the page's top (`annivTopB`), the form (`annivFormB`), the toast, and a person's milestones (`msForB`, through `io.milestonesHtml` on the shared contact page).
- Gifts on an anniversary are the first person's (a couple shares one Gifts card).
- The calendar's key shows **Anniversary** once she has one.
- The prototype's sample: Jen and Mike's wedding (12/15/2001, the 25th this month) and her own baptism (04/06/1985).
- Jen, Dec 3: **Find someone** at the top of Birthdays and milestones filters by name as she types (a birthday's name, or an anniversary's people); only the list under the box redraws (`msRowsB`, `#mslist`), so the box keeps its place. For someone who passed away, their page is **Remembering Uncle Walt** with **Change these days** (and the form's title, Save and Delete say "these days"), since it holds two days.

## People behind birthdays and anniversaries (Jen, Dec 3, version 0.62.3)

Jen (Dec 3): Mom wants birthdays and anniversaries for basically everyone she has ever known, without clogging up her contacts. "Let's build a backend people table that can link to birthdays, anniversaries or contacts … adding a new contact, birthday or anniversary can pull from this table." No card or screen for people: "just logic that adding new on any one of the three creates this record."

- **Table `people`**: `{ name, contactId: string | null }` (`core/people.js`, built into the prototype). A person in her contacts takes the contact's name.
- **Birthdays** point at `personId` (no more `contactId`). No one picked under Who is this? makes the birthday's own person, not a contact; + New contact makes the contact and its person (or gives the birthday's own person that contact). Who is this? (`bdayWhoB`, shared) lists everyone without a birthday yet, contacts with a phone mark.
- **Anniversaries'** `people` are `'me'` or person ids. **+ Someone new** (`annivWhoNew`, a name box) makes a person; with it open, one other can be picked.
- **Save and add another** (`saveMoreB`) on a new birthday or anniversary saves and opens a blank form.
- **Made by:** a new birthday, a new anniversary person, a new Person contact (`tidyPeople` after a contact is saved), and picking a Person contact who has none yet.
- **Moving old records:** `planPeople` works out what to write; her phone (not a helper's) runs it after each sync, or at unlock on a phone that doesn't sync. People made for old records get fixed ids (`pc-<contact>`, `pb-<birthday>`), so two phones moving the same record write the same person. People writes stay out of the helper's activity list.
- **Readers by contact** (Families' kid or adult, the Feast, a contact's Their milestones, a birthday's contact button and Gifts) use `linkBdays`, which gives each birthday its contact through its person, so they work as before.
- No Worker change, no migration.

### Proposed next, waiting on Jen (Dec 3)

Jen: "check the other pages like Feast and Gifts for contact links too so they can pull/build people instead. My 4 year old doesn't really need a contact record. Propose before changing any of that." What still needs a contact today:

1. **Gifts (My Collection):** a person's name tag points at a contact, so Gifts on a birthday only show for someone in her contacts ("Pick who this is from your contacts"). Proposed: name tags point at a person, so Gifts, For and Given to work for anyone in Birthdays and milestones.
2. **Families:** members are contacts. Proposed: a family member can be a person with no contact (a grandkid), kid or adult from their birthday as now.
3. **Feast:** Going, friends at the Feast, and splitting shared costs by people list Person contacts. Proposed: they list people, including ones with no contact.

