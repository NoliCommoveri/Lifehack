# Birthdays grow into each person's special days (plan, Dec 3)

Mom's ask (Dec 3, passed on by Jen): "Can you add anniversaries. Also need a date of death option under the birthday."

Jen's framing (Dec 3): expand Birthdays to cover the major milestone dates of each person she cares about.

**Plan only. Nothing is built until Jen answers the questions below and OKs it.** Then it goes prototype first, then the app, in one pull request per session (CLAUDE.md rule 3). Jen's standing rules hold: nothing is required, and everything can be changed or removed.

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
- **Each person's dates in one place.** A person's page (from Contacts or from the list) shows **Their special days**: birthday, anniversaries, and the day they passed if there is one. Tapping a date opens it.
- **The list.** The **Birthdays** tile becomes **Special days** (see question 1). It shows one list, soonest first, as today. Each line has a tag: **Birthday**, **Anniversary** or **Remembering**. Chips at the top narrow it to one kind.
- **Calendar and Today.** These show on their day like birthdays do now. The calendar's dot key gains **Anniversary**. A remembering day uses a soft gray dot, not the party yellow.
- **Phone reminders.** The text stays generic, never the name: "An anniversary tomorrow", "A day to remember tomorrow".

## Records (encrypted and synced, one record per thing)

- Birthdays gain `died: 'YYYY-MM-DD' | ''` and `rememberRemind: { week, day, morning }`, which is separate so she can choose quieter reminders for that day. Older birthdays read as they are.
- New table `anniversaries`: `{ what, date: 'YYYY-MM-DD', people: [contactId] (1 or 2), names: [text] (for people not in contacts), remind: { week, day, morning, month } }`. `month` is on by default only for the big ones.
- The rules stay as they are, in one place (`core/birthdays.js` grows into `core/specialdays.js`): Feb 29 shows on Feb 28, the years are worked out and never typed, and reminders never name anyone.
- **No Worker change and no migration.** Records are already generic and encrypted, so a new field or table needs nothing on the server. Jen does nothing in Cloudflare.

## Questions for Jen (each has a suggestion she can just OK)

1. **The tile's name.** Choose between **Special days** (suggested), **Birthdays and anniversaries**, or keeping **Birthdays**.
2. **Words for a death.** The suggestion is **"passed away"** on the form and **"Remembering …"** on the calendar. Would Mom prefer other words, such as "died", "fell asleep" or "in memory of"?
3. **Remembering reminders.** Should the day someone passed remind her at all? The suggestion is **That morning** only, which she can change.
4. **Which anniversaries.** Is the suggested list right: Wedding, Baptism, Retirement, Started work, Moved in, plus her own words? Should Mom's own baptism or wedding count, with "Me" as a person?
5. **Gifts.** The suggestion is that an anniversary gets the same Gifts section as a birthday, for the couple.
6. **Contacts.** For someone who has passed away, should their contact show **"In loving memory"** and move below the living in People, or stay where it is?

## Sessions

| Session | She'll be able to |
| --- | --- |
| **M1** (small) | Add **the day they passed away** under a birthday. See "Would have been 80" on their birthday and "Remembering Dad · 3 years" on the day every year. See "Lived to 79" on their page. Families stop counting them. Set reminders for that day. |
| **M2** | Add **anniversaries** (what, one or two people, the day, reminders), with stars and a month-ahead reminder for big ones. The tile is renamed with chips for each kind. Calendar and Today show anniversaries, and **Their special days** appears on each person's page. |

Each session: change the prototype first, rebuild and republish it, then build the app to match. Add tests (Feb 29, a death before this year's birthday, a couple where one has passed, generic reminder text) and side-by-side steps for each touched screen. The side-by-side check and the pull request wait until Jen asks (rule 3, Dec 2).
