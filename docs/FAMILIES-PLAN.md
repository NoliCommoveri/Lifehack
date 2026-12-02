# Families, relationships, kids and adults (plan, Dec 2)

Jen's asks (Dec 2): "Find a way to relate contacts to each other. You've got birthdays for contacts, you can calculate which are kids (we have nine kids between my sister and I) or add a kid/adult flag on contacts. This will be important for her to be able to see things against my family vs Ashley's family." And: "Add a relationship flag to person contacts too, for her. Like her contact for Jen should have relationship daughter, not just have it in name."

**Jen answered the questions Dec 2 (below) and picked this as the next build. Two sessions: F1 (built Dec 2, version 0.52.0) and F2 (built Dec 2, version 0.58.0).** Prototype first, then the app, in one pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing is required, everything can be changed or removed.

## What she'll be able to do

- Give each person in Contacts a **relationship to her**: Daughter, Son, Granddaughter, Grandson, Great-grandchild, Son-in-law, Daughter-in-law, Sister, Brother, Niece, Nephew, Cousin, Friend, Neighbor, or her own words. "Jen" is just Jen, with **Daughter** under her name.
- Put people in a **family**: "Jen's family" and "Ashley's family", each with its people (Jen, her husband, her kids). A person is in one family at most. Families are made from Contacts (**+ Make a family** on a person, or **Families** at the top of People).
- See who's a **kid** and who's an **adult**: worked out from their birthday when Birthdays has one (under 18 on the day that matters, like the Feast's first day); otherwise a **Kid / Adult** choice on the contact. A birthday always wins over the choice, so a kid who turns 18 becomes an adult by herself.
- Contacts → People shows each family as a group ("Jen's family · 2 adults, 5 kids"), then everyone else.

## Where it's used

1. **Shared costs (Feast):** **Split with** can pick a whole family: "Jen's family" is one line that owes its share, and its payback is one tap. **Split by people** counts each person, with a kid share she can set (for example kids count as half, or kids free), so "Hotel $1,240 split by people: 4 adults, 9 kids at half" works itself out. Owed to you shows by family: "Jen's family $400, Ashley's family $650".
2. **Places to eat and things to do:** with a family picked ("Going: Ashley's family"), the place's **About how much** works out the cost: "About $112 for Ashley's family (2 adults, 4 kids)", from the adult and kid prices. The list can sort by that.
3. **Who ate what** and **Friends going** offer families and their people as chips.
4. **Birthdays:** each birthday can link to the contact (Who is this?, already there), so the age comes from one place. A birthday's line can say "Ashley's family".
5. Later, anywhere she picks people (Who with? on the calendar, gifts in My Collection), a family can be picked as one.

## Records (encrypted and synced, one record per thing)

- Contacts gain `relation` (one of the list above, or her words; '' for none) and `kidAdult` ('kid' | 'adult' | '', used only when there's no birthday).
- New table `families`: `{ name, members: [contactId], head: contactId | null, note }`. Removing a contact takes it out of its family; removing a family leaves its people as they are.
- Shared costs gain `{ family: familyId }` on a share, and `kidShare` (1, 0.5 or 0) on a split by people. Older shared costs read as they are.
- No Worker change, no migration.

## Jen's answers (Dec 2)

1. **Kid until what age?** Under 18 on the day that matters (today on Contacts; the Feast's first day on a Feast cost). A place's kid price is still whatever she types.
2. **Families: one level or two?** One level: "Jen's family", "Ashley's family", each with its people. A person is in one family at most.
3. **Relationships:** always to Mom (Jen is Daughter, Jen's kids are Grandson or Granddaughter).
4. **Split by family:** both. **Split evenly** gives each line (her, each family, each person) the same share; **Split by people** counts heads, with kids as **Full**, **Half** or **Free**, picked per cost.
5. **Order:** families next, before Find places with AI and services.

## Sessions

| Session | She'll be able to |
| --- | --- |
| **F1** (version 0.52.0) | Contacts: a person's **relationship to you** (from the list or her own words), **Kid or adult?** (or the age from their birthday, which wins), and which **family** they're in. Contacts → People shows each family as a group ("Jen's family · 2 adults, 5 kids"), then everyone else. **Make a family** (name, who's in it, a note, and **Add someone new** right there), change it or remove it. Feast **Shared costs**: **Split with** a whole family as one line; **Split evenly**, **Split by people** (kids Full, Half or Free) or **Different amounts**; "Ashley's family owes $650" with **Paid me back** as for anyone. |
| **F2** | Places to eat and things to do: **Going:** a family, and "About $112 for Ashley's family (2 adults, 4 kids)" from the adult and kid prices, with sorting by it; families and their people as chips in **Who ate what** and **Friends going**; a birthday's line says "Ashley's family". |

## F1 as built (Dec 2, version 0.52.0)

- **The Contacts screens are now one shared file** for the app and the prototype (`screens/contactview.js`), so they can't drift: the list, a contact's page, the form, and the family pages. Where the two had differed, the app's version was kept (the full address with street, city, state and zip; up to 3 website links; Change and Delete one under the other; Find someone once she has more than 6 contacts).
- A person's line under the name: their relationship and kid or adult ("Daughter · Adult", "Grandson · Kid, 9"), or "Person" when neither is set.
- Someone with no birthday and no Kid or adult choice counts as an adult in a split by people, and the family line counts them as "1 not set".
- A family's people show adults A to Z, then kids oldest first, then anyone not set.
- Contacts' kinds that aren't people (doctors, pharmacies, businesses) have no relationship or family.
- Checked side by side with the prototype (`tools/side-by-side.cjs`): 231 checks, no differences, including Contacts, a family, its form, the contact form and shared costs split by family.
- Removing a contact takes them out of their family; Undo puts them back in it. Removing a family leaves its people as they are, with Undo.
- Shared costs: a family's share is one line keyed to the family (`f:<id>`), so its payback is one tap. A split by people keeps each line's adults and kids on the record ("Ashley's family · 2 adults, 4 kids"), so changing a family later doesn't change an old split.
- **I'll cover it** (Jen, Dec 2): on **Paid me back** for any line, a family's or one person's: "Paying it yourself? Then Jen's family won't owe you $900 any more." with **I'll cover it**. The line then reads "You're covering $900 for Jen's family · You won't wait for it back" with **They'll pay me back** to undo it. It's a payback record with `to: 'covered'`: no longer owed, no money moves, and it never counts as second tithe paid back. A cost settled this way folds under All paid back with the rest.
- **Just some of them** (Jen, Dec 2): on a family's Paid me back, a chip per person with their part of the family's share ("Emma $150", by people at the split's kid share, or everyone the same on an even split) and **I'll cover $300 for Emma and Noah**. The rest of the family still owes theirs ("Jen's family owes $600"); people already covered aren't offered again. The record keeps `members` and `names`.
- **Paid for her: a gift, or I'll pay them back** (Jen, Dec 2): each thing someone paid for her is **A gift** unless she picks **I'll pay them back** on the Shared costs list (not on the form). Then "You owe Jen $64" with **Paid them back** (when, and whether it came from her second tithe, which saves a Feast expense through Tithes), and "You owe: $64 · Jen $64" above the list. **Not paid back yet** undoes it (and its second tithe expense). Gifts gain `repay: true` and `paid: { on, titheExpense }`.
- Records: contacts gain `relation` and `kidAdult`; a new `families` table `{ name, members: [contactId], note }`; shared costs gain `split: 'even' | 'people' | 'amounts'` and `kidShare` (1, 0.5 or 0), with each share's `adults` and `kids` on a split by people. No Worker change, no migration.

## F2 in detail (planned Dec 2, version 0.58.0)

The next build. Prototype and app in one pull request (CLAUDE.md rule 3); most of it lands in the screen files the two already share (`screens/feastview.js`, `core/families.js`), so they can't drift there. No Worker change, no migration.

**1. Places to eat and Things to do: Going.**
- At the top of each list, **Going:** with a chip for **Me** and one per family ("Jen's family", "Ashley's family"). She can pick more than one. Nothing is picked from the start, and the lists look as they do now until she picks.
- The pick is kept on the year's Feast trip (`going: ['me', familyId, …]`), so both her phones and a helper's show the same, and next year starts empty.
- With a pick, each place with an adult price gets a line: **"About $112 for Ashley's family (2 adults, 4 kids)"**, or "About $150 for you and Ashley's family (3 adults, 4 kids)" for two picks. Kid or adult is worked out on the Feast's first day (Jen's answer 1). Someone not set counts as an adult, as in F1's splits.
- A place with an adult price but no kid price counts kids at the adult price and says so: "About $150 for Ashley's family (2 adults, 4 kids; kid price not set)". A place with no adult price gets no line.
- **Sort by Cost** sorts by that total when Going is picked (places with no total last, A to Z), and by the adult price otherwise (as now).
- The same line shows on a place's own page, under About how much each?

**2. Who ate what.** The chips gain each family ("Ashley's family"), which adds a row for each of its people not already listed, kids included. Its people are offered as chips too, after Me and before names used before.

**3. Friends going.** **Add a family** next to adding a friend: picks a family and adds each of its people not already on the list, all at the same site. Each stays a person on the list, so one can be removed or moved to another site.

**4. Birthdays.** A birthday tied to a contact (Who is this?) who is in a family says so on its line in the Birthdays list, after the day and age, in the same format: "… · turns 9 · Ashley's family". Birthdays is drawn separately in the app (`screens/records.js`) and the prototype (`proto.js`), so the line is made by one shared helper in `core/families.js` that both call.

**Records.** The Feast trip gains `going` (a list of `'me'` and family ids; family ids whose family is gone are dropped when read). Nothing else changes.

**Tests.** `tests/families.test.js`: the cost for a pick (adults, kids, kid price missing, someone not set, two picks, a removed family); sort by cost with and without Going. `tests/feast.test.js`: Who ate what's family chip adds only people not already there; Add a family on Friends going.

**Side by side.** New steps in `tools/side-by-side.cjs`: Places to eat with Going on Ashley's family, sorted by Cost; a place's page with the line; Things to do with two picks; Who ate what with the family chip; Friends going after Add a family; Birthdays with a family line. Every touched screen checked at phone width, 0 differences, said in the pull request.

## F2 as built (Dec 2, version 0.58.0)

- Built as planned above. The cost is rounded to the dollar. The Going card shows only once she has a family, with "Costs are for Ashley’s family (3 adults, 2 kids)." under the chips (or "Pick who’s going to see about how much each one costs for all of you.").
- The cost line on a place's page follows her typing in Adult and Kid.
- Friends going's **Add a family** is a card of family chips under Add a friend; a second tap says "Everyone in Ashley’s family is on the list already."
- **Contacts (Jen, Dec 2):** each family is folded to its name and count until she taps it; open, its people and **More about Ashley’s family**. A search opens the families with a match.
- **Sticky (Jen, Dec 2), the whole app and the prototype:** Back returns to the spot she was at (`core/backspot.js`, used by both), and a fold she taps (anything that opens and closes, on every screen) stays where it is on her screen while the page redraws.
- Tests: `tests/families.test.js`, `tests/feast.test.js`, `tests/backspot.test.js`. Side-by-side steps added for each touched screen; the check runs when Jen asks (CLAUDE.md rule 3).
