# People (plan, Dec 4)

Mom wants birthdays and anniversaries for basically everyone she has ever known, without clogging up her contacts (Jen, Dec 3). Version 0.62.3 (on the branch, not merged) added a people list behind the scenes. Jen, Dec 4: "I'm wondering if keeping it backend is the right move after all … I'm worried she'll duplicate people records by typing nicknames or something in one place and not the other." So people get their own screens, a duplicate check and a way to combine two into one.

**Jen's answers (Dec 4):** both tiles (Personal contacts and All people); **Also called** for nicknames; First name and an optional Last name, split carefully from her old names; Families, Gifts and the Feast move to people too; two sessions. Families: "Make a family: when the first person is added, it shows all people with the same last name ticked, plus lets her untick or add someone with another last name (or no last name). I'm still Jen's family" (the family's name stays hers to choose).

Jen's standing rules hold: nothing is required, everything can be changed or removed. Each session: prototype first, rebuilt and republished, then the app to match, in one pull request.

## Session P1: the People tile

### More
**People** (the phone icon) takes the place of **Contacts** and **Birthdays and milestones**, so More has one tile fewer.

### People
A page of five tiles, each with a small count:
- **Personal contacts** ("12 people"): her Person contacts, A to Z, those who passed away after the living (as now), with **Find someone** and **+ Add a person**.
- **Business and medical contacts** ("9"): Doctors and offices, Pharmacies, Businesses (as now), with **+ Add a doctor or business** (the form's **Who is it?** without Person).
- **Birthdays and milestones**: as now.
- **Family links** ("2 families"): the families, folded as now, with **Make a family**. (They move off the Contacts list.)
- **All people** ("143 people"): everyone, in her contacts or not.

### All people
**Find someone** (a name or an Also called name) at the top, then everyone A to Z by the name she sees, those who passed away after the living. Each line: their name, and under it what she has for them, like "In your contacts · Birthday Dec 9 · 1 anniversary" (a phone mark when they're in her contacts). **+ Add a person** at the bottom. A tap opens their page.

### A person's page
- The title is their name; under it **Also called Bobby, Bob** if she gave any.
- In her contacts: Call, Text and the rest as on a contact's page, and **More about Bob in your contacts**. Not in her contacts: **+ Add a phone number**, which opens the contact form for them; Save makes them a Person contact, the same person.
- **Their milestones**: birthday (or **+ Add their birthday**), the day to remember them, anniversaries, and **+ Add an anniversary** with them already picked.
- **Change name**, **Same person as…** and **Delete** (only for someone not in her contacts; it deletes their birthday too and takes them off anniversaries, and an anniversary left with no one goes; Undo puts it all back). Someone in her contacts is deleted from Contacts, and their birthday and anniversaries keep them.

### A person's name
- **First name, or what you call them** ("Aunt Ruth"), **Last name (optional)**, **Also called (optional, with commas)**. Shown as "First Last".
- The same three boxes take the place of **Name** on the contact form for a Person; doctors and businesses keep one Name.

### Relationship to you, and Kid or adult (Jen, Dec 4)
Jen: "Give the person table the relationship to you field." Today **Relationship to you** and **Kid or adult?** are on a Person contact (not on the family). They move to the person, so someone with no contact (a grandkid) has them too:
- On **Change name** (the person's form, renamed **Change**) under the name boxes, the same as on the contact form today: Relationship to you (the list, or in her own words) and Kid or adult? ("Adult, 41, from their birthday" when there's a birthday).
- The contact form for a Person shows them as now, and saves them to the person.
- The line under a name (Personal contacts, All people, a family) reads from the person: "Daughter · Adult, 41".
- **Her answers from before move by themselves**, with the names: each Person contact's relationship and kid or adult go to its person. After that the person's are the ones used.
- **Her names from before** move by themselves: a plain name like "Jen Smith" or "Mary Ann Smith" splits at the last space (Jen / Smith; Mary Ann / Smith). A name that starts with Aunt, Uncle, Cousin, Grandma, Grandpa, Nana, Papa, Mom, Dad, Brother, Sister, Dr., Mr., Mrs., Ms., Miss, Pastor or Friend, that has a word in small letters ("Joan next door"), or that has more than three words stays whole in First name. She can fix any on their page.

### No more doubles
- **As she types a new name**, on a birthday, an anniversary's **+ Someone new**, a new person and a new Person contact: "Is this someone already here?" with a chip for each close match (by name or Also called, and close spellings). A tap picks them; nothing new is made.
- **Same person as…** on a person's page: pick the other one, see what happens, and **Make them one person**. The one in her contacts stays (or the page she started on); the other's name goes into Also called; their anniversaries move over; if both had a birthday she picks which to keep, and the other goes. If both are in her contacts: "Both are in your contacts. Delete one of them in Contacts first." Undo puts them back.

### A name is kept in one place (Jen, Dec 4)
Jen: "We should not have names stored in multiple places." A person's name, Relationship to you and Kid or adult are kept on the person, and nowhere else:
- **A Person contact** keeps no name, relationship or kid or adult of its own; they're worked out from its person each time they're shown. Doctors, pharmacies and businesses aren't people, so they keep their own name.
- **A birthday** keeps no name of its own; it's its person's. The **Name** box on a birthday is their name: changing it there changes it everywhere, and picking someone fills it in with theirs.
- **"First Last"** isn't kept either; it's worked out from First name and Last name.
- **Every way of adding a Person makes the person** with the name: the contact form, a birthday's **+ New contact**, a family's **Add someone new**, and adding a friend at the Feast.
- **Her records from before move by themselves** on her phone, as below, and then the old copies are cleared. A birthday that called someone by another name than their contact ("Bobby" for Robert Smith) keeps that name in their **Also called**, so nothing she typed is lost.

### Records
- `people`: `{ first, last, also: [text], relation, kidAdult, contactId }`. The only place a person's name, relationship and kid or adult are kept.
- `contacts` (a Person): no `name`, `relation` or `kidAdult` once its person has them. `birthdays`: `personId`, and no `name` once its person has one.
- **No Worker change and no database migration**: records are encrypted and generic, so the move happens on her phone after it syncs (as in 0.62.3), all on its own. Nothing for Jen to do in Cloudflare.

## Session P2: Families, Gifts and the Feast use people, and everything about a person on their page

- **A person's page shows everything linked to them** (Jen, Dec 4): their contact card, their special days (birthday, the day to remember them, anniversaries), the gifts for them and given to them, the families they're in, and the Feast (going, splitting costs), each with a tap to it, and a way to add the ones they don't have yet.

- **Family links:** a member is a person, in her contacts or not; **Add someone new** in a family makes a person, not a contact. **Make a family**: once the first person is in, everyone with the same last name shows ticked; she unticks anyone and adds others (another last name or none). The family's name is hers ("Jen's family"). Kid or adult from their birthday, or the Kid or adult choice, as now.
- **Gifts:** a name tag in My Collection is for a person, so Gifts, For and Given to work for anyone, and show on their page and their birthday.
- **The Feast:** Going, friends at the Feast and splitting costs by people list everyone in People.
- Old records move by themselves, as in P1.

## P2 in detail (Dec 4, version 0.62.5)

Prototype and app in one pull request (CLAUDE.md rule 3). No Worker change, no migration: her records move on her phone after it syncs, as in P1.

**A person's page**, under Their milestones, in this order:
- **Gifts**: Ready to give, Wish list and Given, as on a birthday, with **+ Add a gift** (their name tag is made the first time).
- **Family**: the family they're in ("Jen's family · 2 adults, 5 kids"), a tap opens it. Not in one: a chip for each family to put them in, and **+ Make a family** with them already in it.
- **The Feast 2027**: "Going · Same site as you" (or the site), a tap opens Friends going; or **+ Add them to Friends going**. Then each shared cost with them ("Hotel · Their share $310 · Owes $310"), and what they paid for her ("Dinner $64 · Paid for you"); a tap opens Shared costs.

**Family links**
- A family's people are people (`families.members: [personId]`). Their line, kid or adult and age come from the person and their birthday.
- **Make a family**: once she ticks the first person, everyone with the same last name who isn't in another family is ticked too, and she unticks anyone. (Someone already in another family isn't moved without her ticking them, which still says "Emma moves from Jen's family".)
- **Add someone new** in a family asks First name and Last name (optional), Relationship to you and Kid or adult, and makes a person, not a contact: "Emma is in People."
- Deleting a contact keeps the person, so they stay in their family.

**Gifts**: a name tag is for a person (`collection_tags.personId`); doctors and businesses keep `contactId`. New tag's suggestions are "From People and your contacts". Gifts on a birthday and an anniversary are their person's, so every birthday has Gifts now (no more "Pick who this is from your contacts").

**The Feast**: Friends going, Shared costs and What someone paid for you pick from everyone in People. A new name typed there makes a person, not a contact (**+ Add Emma to People**), as a family's Add someone new does. Friends going keep `personId`; her Feast people (`feast_trips.people`) are person ids. A shared cost, a payback and a gift keep the key they were saved with (a contact id from before still finds its person).

**Same person as… and Delete** also move or take off: their family, their name tag (two tags become one), Friends going and her Feast people; Same person as… moves their shared costs and gifts at the Feast too. Delete keeps their name on a name tag and on Feast costs, so nothing she gave or paid loses its name. Undo puts it all back.

**Her records from before** move by themselves: a family's contacts, a name tag's contact, a Feast friend's contact and her Feast people become their person.

## Birthday names and Middle name (Dec 4, version 0.62.6)

Jen, after merging P2: "Who is this should be referencing people table not contacts and no add to contacts from birthday screen … we don't WANT contacts for everyone who has a bday", and "she'd like a middle name field … just give me the field and the door".

- **Middle name (optional)**, between First and Last, on a person's form, the contact form for a Person, and the birthday form. Shown as "First Middle Last". Names from before aren't split again: Jen fixes them by hand.
- **The birthday form** asks First, Middle and Last name (their person's, kept in one place). **Who is this?** lists people in People only (no phone marks, no contacts without a person), the same or a close name first; picking someone fills in their name; **No one** un-picks. No one picked: Save adds them to People. **+ New contact** and Their phone are gone: a birthday never adds a contact.
- **The door**: a birthday's page has "{name} in People", a tap to their page, where Change, + Add a phone number, + Add an anniversary, Gifts, Family and the Feast are.
- **Old birthdays** move on her phone or a helper's (Jen, Dec 4: "I'm signed in as helper"), the first time either syncs after the update; two phones moving the same records write the same people, and it isn't in her Activity. Each birthday's name goes to its person (a contact's person, or one of its own); a name that differs from its contact's is kept in Also called.
