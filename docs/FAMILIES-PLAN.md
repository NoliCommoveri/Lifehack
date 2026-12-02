# Families, relationships, kids and adults (plan, Dec 2)

Jen's asks (Dec 2): "Find a way to relate contacts to each other. You've got birthdays for contacts, you can calculate which are kids (we have nine kids between my sister and I) or add a kid/adult flag on contacts. This will be important for her to be able to see things against my family vs Ashley's family." And: "Add a relationship flag to person contacts too, for her. Like her contact for Jen should have relationship daughter, not just have it in name."

**Planned only; nothing built yet.** Prototype first, then the app, in one pull request (CLAUDE.md rule 3). Jen's standing rules hold: nothing is required, everything can be changed or removed.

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

## Questions for Jen

1. **Kid until what age?** 18 (planned), or a different age (restaurants often charge kids prices only to 12)? It can be different for prices than for "kid" on Contacts.
2. **Families: one level or two?** "Jen's family" holding Jen, her husband and kids (planned), or should Mom's whole family be the top with Jen's and Ashley's under it?
3. **Relationships her way or the family's?** The relationship is always **to Mom** (Jen is Daughter, Jen's kids are Grandchildren) (planned). Should each family also show "Jen's son" and so on?
4. **Split by family:** when a hotel is split by family, does each family pay the same (planned as the first choice), or by how many people are in it?
5. **Order:** this before or after Find places with AI? It changes shared costs, so it fits best right after them (planned: next).
