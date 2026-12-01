// The Add screen, one question at a time (Jen, Dec 1, as the prototype): what kind of thing, who,
// what for, which day, what time. No page code here.
//
// What she picks becomes an ordinary calendar item (core/events.js):
//   Doctor, Home upkeep, Errand: an appointment, titled "Dr. Patel · Checkup", with the contact.
//   Family: a Visit or Dinner is an event with Where?; at her house, or a Call, it's a Reminder
//   ("Call Cousin Beth"), shown like one.
//   Reminder: her own item, typed once ("Trash day"), one time or repeating.
// Dessert delivered is a dessert delivery (core/desserts.js); Birthday, Something I bought, Car
// service and Big purchase open their own screens.

export const ADD_TYPES = [
  { name: 'Doctor', icon: 'heart', tint: 't-teal', who: ['doctor'], reasons: ['Checkup', 'Follow-up', 'Lab work', 'Eye exam', 'Shots'] },
  { name: 'Home upkeep', icon: 'home', tint: 't-yellow', who: ['vendor'], reasons: ['Quarterly spray', 'Tune-up', 'Repair', 'Estimate'] },
  { name: 'Errand', icon: 'cart', tint: 't-green', who: ['pharmacy', 'vendor'], reasons: ['Pickup', 'Mail', 'Drop off'] },
  { name: 'Family', icon: 'gift', tint: 't-purple', who: ['person'], reasons: ['Visit', 'Call', 'Dinner'] },
  { name: 'Dessert delivered', icon: 'cake', tint: 't-purple', who: ['person'], reasons: null, act: null },
  { name: 'Birthday', icon: 'gift', tint: 't-yellow', act: 'addBirthday' },
  { name: 'Reminder', icon: 'bell', tint: 't-green', reasons: null },
  { name: 'Something I bought', icon: 'box', tint: 't-teal', act: 'cNew' },
  { name: 'Car service', icon: 'car', tint: 't-green', act: 'carAddService' },
  { name: 'Big purchase', icon: 'washer', tint: 't-yellow', act: 'buyAdd' },
];
export const addType = (name) => ADD_TYPES.find((t) => t.name === name) || null;
export const ADD_STEPS = ['What kind of thing?', 'Who?', 'What for?', 'Which day?', 'What time?'];
// Reasons done at her house: a Reminder, not an appointment (Jen, Nov 29).
export const AT_HOME = ['Call'];
// Reasons that ask "Where?" (Jen, Nov 29).
export const ASK_WHERE = ['Visit', 'Dinner'];
// How often, for her own Reminder; and the repeats offered at the time step.
export const OWN_REPEATS = [['One time', null], ['Every week', { freq: 'weekly', interval: 1 }], ['Every 2 weeks', { freq: 'weekly', interval: 2 }], ['Every month', { freq: 'monthly', interval: 1 }]];
export const TIME_REPEATS = [["Doesn't repeat", null], ['Every 3 months', { freq: 'monthly', interval: 3 }], ['Every 6 months', { freq: 'monthly', interval: 6 }], ['Every year', { freq: 'yearly', interval: 1 }]];

// The contacts for the Who? step: of this type's kinds, most used first, then by name.
export function whoFor(type, contacts, events) {
  const t = addType(type);
  if (!t?.who) return [];
  const n = new Map();
  for (const r of events) { const id = r.data?.contactId; if (id) n.set(id, (n.get(id) || 0) + 1); }
  return contacts.filter((c) => t.who.includes(c.data.kind))
    .sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0) || a.data.name.localeCompare(b.data.name));
}

// "Same as last time": the reason and time of her latest item with this contact, if it had one.
export function lastWith(events, contactId, name) {
  const mine = events.filter((r) => r.data?.contactId === contactId && r.data.kind !== 'item').sort((a, b) => b.data.date.localeCompare(a.data.date));
  for (const r of mine) {
    const reason = reasonOf(r.data.title, name);
    if (reason) return { reason, time: r.data.time || '' };
  }
  return null;
}
// "Dr. Patel · Checkup" → "Checkup". A title that is only the name has no reason.
export function reasonOf(title, name) {
  const t = String(title || '').trim();
  if (name && t.startsWith(name + ' · ')) return t.slice(name.length + 3);
  return t && t !== name ? t : '';
}

// What she picked, as a calendar item (core/events.js), or null when something is missing.
// a = { type, who: { id, name } | null, reason, where, place, day, time, repeat (rule or null), title (Reminder) }
export function itemFrom(a) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(a.day || '')) return null;
  const base = { exceptions: [], marks: {}, date: a.day, time: a.time || '', repeat: a.repeat || null, notes: '', where: null, place: '' };
  if (a.type === 'Reminder') {
    const title = String(a.title || '').trim().slice(0, 80);
    return title ? { ...base, kind: 'item', title, remind: null, contactId: null } : null;
  }
  if (!a.who || !a.reason) return null;
  const home = AT_HOME.includes(a.reason) || a.where === 'home';
  if (home) return { ...base, kind: 'item', title: `${a.reason} ${a.who.name}`, remind: null, contactId: a.who.id };
  const event = a.type === 'Family';
  return { ...base, kind: event ? 'event' : 'appointment', title: `${a.who.name} · ${a.reason}`, remind: 1440, contactId: a.who.id,
    where: event ? a.where || null : null, place: event && a.where === 'other' ? String(a.place || '').trim().slice(0, 80) : '' };
}
