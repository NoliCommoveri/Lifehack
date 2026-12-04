// Families, relationships, kids and adults (docs/FAMILIES-PLAN.md, session F1, Jen, Dec 2).
// No page code here. Encrypted like every other record.
//
// A person contact gains:
//   relation: one of RELATIONS, or her own words, or '' (always her relationship to Mom: Jen is Daughter)
//   kidAdult: 'kid' | 'adult' | ''   (used only when there's no birthday for them)
// families: { name, members: [personId], note }   one level (Jen, Dec 2); a person is in one family at most.
//   A member is a person (core/people.js, People P2, Jen, Dec 4), in her contacts or not. A family
//   from before had contact ids; they move to their people on her phone (people.planPeople).
// A kid is under KID_AGE on the day that matters (today on Contacts, the Feast's first day on a Feast cost).
// A birthday always wins over the Kid or adult choice, so a kid who turns 18 becomes an adult by herself.

export const KID_AGE = 18;
export const RELATIONS = ['Daughter', 'Son', 'Granddaughter', 'Grandson', 'Great-grandchild', 'Son-in-law', 'Daughter-in-law',
  'Sister', 'Brother', 'Niece', 'Nephew', 'Cousin', 'Friend', 'Neighbor'];

const famText = (v, max = 40) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
export const cleanRelation = (v) => famText(v, 40);
export const cleanKidAdult = (v) => (v === 'kid' || v === 'adult' ? v : '');

// Whole years from a birth date to a day (both 'YYYY-MM-DD').
export function ageOn(born, day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(born || '') || !/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return null;
  let a = Number(day.slice(0, 4)) - Number(born.slice(0, 4));
  if (day.slice(5) < born.slice(5)) a -= 1;
  return a;
}
// The birthday tied to a contact (Birthdays' "Who is this?"): its birth date, or ''.
// birthdays: [{ data: { date, contactId } }]
export const bornOf = (birthdays, contactId) => (contactId && (birthdays || []).find((b) => b.data?.contactId === contactId)?.data.date) || '';
// The day they passed away, from that birthday (Birthdays and milestones M1, Jen, Dec 3), or ''.
export const diedOf = (birthdays, contactId) => (contactId && (birthdays || []).find((b) => b.data?.contactId === contactId)?.data.died) || '';

// Kid or adult on a day: { is: 'kid' | 'adult' | 'passed' | '', age: number | null, from: 'birthday' | 'choice' | 'passed' | '' }.
// Someone who passed away by that day is 'passed', with the age they lived to, and counts as neither.
export function ageGroup(contact, born, day, died = '') {
  if (/^\d{4}-\d{2}-\d{2}$/.test(died || '') && day && died <= day) return { is: 'passed', age: born ? ageOn(born, died) : null, from: 'passed' };
  const age = born ? ageOn(born, day) : null;
  if (age != null && age >= 0) return { is: age < KID_AGE ? 'kid' : 'adult', age, from: 'birthday' };
  const k = cleanKidAdult(contact?.kidAdult);
  return { is: k, age: null, from: k ? 'choice' : '' };
}
// "Kid, 9", "Adult, 41", "Kid", "Adult", "In loving memory", or ''.
export const ageGroupText = (g) => (!g.is ? '' : g.is === 'passed' ? 'In loving memory' : (g.is === 'kid' ? 'Kid' : 'Adult') + (g.age != null ? `, ${g.age}` : ''));
// A contact's group on a day, from the birthday tied to them.
export const groupOf = (contact, birthdays, contactId, day) => ageGroup(contact, bornOf(birthdays, contactId), day, diedOf(birthdays, contactId));
// The line under a person's name: "Daughter · Adult, 41", "Grandson · Kid", or "Person".
export const personLine = (contact, g) => [cleanRelation(contact?.relation), ageGroupText(g)].filter(Boolean).join(' · ') || 'Person';

// ---------- families ----------
// The family a contact is in, or null. families: [{ id, data }]
export const familyOf = (families, contactId) => (contactId && (families || []).find((f) => (f.data.members || []).includes(contactId))) || null;
// The name of a contact's family, or '' (a birthday's line, families F2).
export const familyNameOf = (families, contactId) => familyOf(families, contactId)?.data.name || '';
export const familiesAZ = (families) => [...(families || [])].sort((a, b) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: 'base' }));

// A person's group on a day, from their birthday (birthdays with personId) or their Kid or adult.
const bdayOfPerson = (birthdays, pid) => (pid && (birthdays || []).find((b) => b.data?.personId === pid)) || null;
export const groupOfPerson = (pdata, birthdays, pid, day) => { const b = bdayOfPerson(birthdays, pid); return ageGroup(pdata, b?.data.date || '', day, b?.data.died || ''); };
// Who's in a family, as people on a day: [{ id, name, contact, group }] (contact: the person's data,
// with relation and kidAdult, for personLine). people: [{ id, data }] with data.name (people.linkPeople).
// Members who are gone are left out.
export function membersOf(fam, people, birthdays, day) {
  const out = [];
  for (const id of fam?.data.members || []) {
    const p = (people || []).find((r) => r.id === id);
    if (!p) continue;
    out.push({ id, name: p.data.name || '', contact: p.data, group: groupOfPerson(p.data, birthdays, id, day) });
  }
  // Adults A to Z, then kids oldest first, then anyone not set, then those who passed away.
  const rank = (m) => (m.group.is === 'adult' ? 0 : m.group.is === 'kid' ? 1 : m.group.is === 'passed' ? 3 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || (a.group.is === 'kid' ? (b.group.age ?? -1) - (a.group.age ?? -1) : 0) || a.name.localeCompare(b.name));
}
// { adults, kids, unset } on a day. Someone not set counts as an adult in a split (see headsOf).
export function familyCounts(fam, people, birthdays, day) {
  const n = { adults: 0, kids: 0, unset: 0 };
  for (const m of membersOf(fam, people, birthdays, day)) if (m.group.is !== 'passed') n[m.group.is === 'kid' ? 'kids' : m.group.is === 'adult' ? 'adults' : 'unset'] += 1;
  return n;
}
const famPlural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// "2 adults, 5 kids", "2 adults, 5 kids, 1 not set", "No one yet".
export function countsText(n) {
  const parts = [n.adults ? famPlural(n.adults, 'adult', 'adults') : '', n.kids ? famPlural(n.kids, 'kid', 'kids') : '', n.unset ? `${n.unset} not set` : ''].filter(Boolean);
  return parts.join(', ') || 'No one yet';
}
// Heads for a split by people: { adults, kids }. Someone not set counts as an adult.
export const headsOfCounts = (n) => ({ adults: n.adults + n.unset, kids: n.kids });
// "2 adults, 4 kids" for a split line (never "not set").
export const headsText = (h) => [h.adults ? famPlural(h.adults, 'adult', 'adults') : '', h.kids ? famPlural(h.kids, 'kid', 'kids') : ''].filter(Boolean).join(', ') || 'No one';

// The family form: { name, members: [personId], note }. Returns { data } or { error }. people: [{ id }].
export function cleanFamily(d, people) {
  const name = famText(d.name, 40);
  if (!name) return { error: 'Type a name for the family, like Jen’s family.' };
  const ids = new Set((people || []).map((r) => r.id));
  const members = [...new Set((d.members || []).filter((id) => ids.has(id)))];
  return { data: { name, members, note: String(d.note || '').trim().slice(0, 300) } };
}
// Others' families after someone joins this one (a person is in one family at most):
// [{ id, data }] of the families that changed.
export function takeOutOfOthers(families, famId, members) {
  const out = [];
  for (const f of families || []) {
    if (f.id === famId) continue;
    const kept = (f.data.members || []).filter((m) => !members.includes(m));
    if (kept.length !== (f.data.members || []).length) out.push({ id: f.id, data: { ...f.data, members: kept } });
  }
  return out;
}
// Someone a family's people are being picked from: everyone in People, A to Z, with the family
// they're in now (if another one). choices: [{ id, name }] (people.personChoices).
// [{ id, name, inOther: family name | '' }]
export function memberChoices(choices, families, famId) {
  return (choices || []).filter((r) => r.name)
    .map((r) => { const f = familyOf(families, r.id); return { id: r.id, name: r.name, inOther: f && f.id !== famId ? f.data.name : '' }; })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}
// Make a family (Jen, Dec 4): once the first person is ticked, everyone with their last name who
// isn't in another family is ticked too. people: [{ id, data: { last } }]. → the members after the tick.
export function tickSameLast(members, picked, people, families, famId) {
  if (members.length) return [...members, picked];
  const last = String((people || []).find((p) => p.id === picked)?.data.last || '').trim().toLowerCase();
  if (!last) return [picked];
  const same = (people || []).filter((p) => p.id !== picked && String(p.data.last || '').trim().toLowerCase() === last && !(familyOf(families, p.id) && familyOf(families, p.id).id !== famId)).map((p) => p.id);
  return [picked, ...same];
}

// ---------- splitting by people ----------
const famCents = (v) => Math.round(Number(v) * 100);
export const KID_SHARES = [{ v: 1, label: 'Full' }, { v: 0.5, label: 'Half' }, { v: 0, label: 'Free' }];
export const cleanKidShare = (v) => (Number(v) === 0.5 ? 0.5 : Number(v) === 0 && v !== '' && v != null ? 0 : 1);
// lines: [{ key, adults, kids }]. Each line pays for its heads, a kid counting as kidShare of an adult.
// Pennies that don't divide go to her line ('me'), else the first. Returns { key: amount }.
export function splitByPeople(amount, lines, kidShare = 1) {
  const total = famCents(amount), w = lines.map((l) => (l.adults || 0) + (l.kids || 0) * kidShare), sum = w.reduce((t, x) => t + x, 0);
  if (!(total > 0) || !(sum > 0)) return Object.fromEntries(lines.map((l) => [l.key, 0]));
  const each = lines.map((l, i) => Math.floor((total * w[i]) / sum));
  const extra = total - each.reduce((t, x) => t + x, 0), who = Math.max(0, lines.findIndex((l) => l.key === 'me'));
  each[who] += extra;
  return Object.fromEntries(lines.map((l, i) => [l.key, each[i] / 100]));
}
// "4 adults, 9 kids at half" for a split by people.
export function peopleSplitText(lines, kidShare) {
  const a = lines.reduce((t, l) => t + (l.adults || 0), 0), k = lines.reduce((t, l) => t + (l.kids || 0), 0);
  return [a ? famPlural(a, 'adult', 'adults') : '', k ? famPlural(k, 'kid', 'kids') + (kidShare === 0.5 ? ' at half' : kidShare === 0 ? ' free' : '') : ''].filter(Boolean).join(', ');
}
