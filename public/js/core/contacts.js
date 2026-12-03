// Contacts (Phase 1, Fix 11c): her doctors, pharmacy and other people, with Call, Text,
// Email, Directions and portal links. No page code here. Encrypted like every other record.
//
// contact = {
//   kind: 'doctor' | 'pharmacy' | 'person' | 'vendor',
//   name, specialty (doctors: one of SPECIALTIES, or her own words), office,
//   phone, canText (true/false), email,
//   address: { street, city, state, zip },
//   portals: [{ label, url }],     // https only (Fix 11c safety rules)
//   notes
// }
// Events point at a contact with `contactId`. How often she uses one is worked out from
// those, never stored, so picking a doctor doesn't write a second record.

export const CONTACT_KINDS = [
  { id: 'doctor', label: 'Doctor or office', hint: 'Doctor, dentist, eye doctor, lab' },
  { id: 'pharmacy', label: 'Pharmacy', hint: 'Where you fill prescriptions' },
  { id: 'person', label: 'Person', hint: 'Family, friends, neighbors' },
  { id: 'vendor', label: 'Business', hint: 'Pest control, the bank, a repair shop' },
];
// The Contacts list in buckets by kind, People first (Jen, Dec 1), then the rest in the order
// above, A to Z inside each. list: [{ id, data }]; kindOf picks a record's kind id.
export const CONTACT_GROUPS = [['person', 'People'], ['doctor', 'Doctors and offices'], ['pharmacy', 'Pharmacies'], ['vendor', 'Businesses']];
export function groupContacts(list, kindOf = (r) => r.data.kind, nameOf = (r) => r.data.name) {
  const az = (a, b) => String(nameOf(a)).localeCompare(String(nameOf(b)), undefined, { sensitivity: 'base' });
  return CONTACT_GROUPS.map(([kind, label]) => ({ kind, label, list: list.filter((r) => (CONTACT_GROUPS.some(([k]) => k === kindOf(r)) ? kindOf(r) : 'vendor') === kind).sort(az) })).filter((g) => g.list.length);
}
export const kindLabel = (id) => CONTACT_KINDS.find((k) => k.id === id)?.label ?? 'Contact';

// The lookup table for kinds of doctor (Fix 11c). "Other" lets her type her own.
export const SPECIALTIES = [
  'Family medicine', 'Internal medicine', 'Eye doctor', 'Dentist', 'Heart (cardiology)',
  'Diabetes and hormones (endocrinology)', 'Skin (dermatology)', 'Bones and joints (orthopedics)',
  'Stomach (GI)', 'Lab', 'Hospital', 'Pharmacy', 'Other',
];

export const PORTAL_LABELS = ['Patient portal', 'Online scheduling', 'Test results', 'Pay a bill'];

export function emptyContact(kind = 'doctor') {
  return { kind, name: '', specialty: '', office: '', phone: '', canText: kind === 'person', email: '', address: { street: '', city: '', state: '', zip: '' }, portals: [], notes: '' };
}

// ---------- phone numbers ----------
// Keeps the digits (and a leading +). US numbers show as (423) 555-0142.
export function phoneDigits(text) {
  const t = String(text || '').trim();
  const d = t.replace(/\D/g, '');
  if (!d) return '';
  return t.startsWith('+') ? '+' + d : d;
}
export function formatPhone(text) {
  const d = phoneDigits(text);
  const us = d.length === 11 && d[0] === '1' ? d.slice(1) : d.length === 10 ? d : null;
  if (us) return `(${us.slice(0, 3)}) ${us.slice(3, 6)}-${us.slice(6)}`;
  return String(text || '').trim();
}
// A number the phone can dial: 10 US digits get +1 in front.
export function dialable(text) {
  const d = phoneDigits(text);
  if (!d) return '';
  if (d.startsWith('+')) return d;
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d[0] === '1') return '+' + d;
  return d;
}
export const telLink = (c) => (dialable(c.phone) ? 'tel:' + dialable(c.phone) : '');
export const smsLink = (c) => (c.canText && dialable(c.phone) ? 'sms:' + dialable(c.phone) : '');

// ---------- email ----------
export const validEmail = (e) => /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[a-z]{2,}$/i.test(String(e || '').trim());
export const mailLink = (c) => (validEmail(c.email) ? 'mailto:' + encodeURIComponent(c.email.trim()).replace(/%40/g, '@') : '');

// ---------- address and Directions ----------
export function addressText(a) {
  if (!a) return '';
  const cityLine = [a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter((x) => x && x.trim()).join(', ');
  return [a.street, cityLine].map((x) => (x || '').trim()).filter(Boolean).join(', ');
}
// Google Maps search: no key, no cost (Fix 11c).
export const mapsLink = (c) => {
  const q = addressText(c.address);
  return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
};

// Directions to a place she typed ("Cracker Barrel, Ooltewah").
export const placeMapsLink = (place) => (String(place || '').trim() ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(String(place).trim()) : '');

// ---------- portal links (Fix 11c safety rules) ----------
// Only https:// links are kept. Typing "portal.example.com" adds the https:// for her.
// Returns the cleaned link, or '' if it isn't a safe web address.
// A web address never has spaces, so any space or invisible character (a phone keyboard's space
// after "https://", a zero-width mark from a pasted link) is taken out first (Jen, Dec 3).
export function cleanPortalUrl(text) {
  let t = String(text || '').replace(/[\s\u200B-\u200D\u2060\uFEFF\u00AD]+/g, '');
  if (!t) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = 'https://' + t;
  let u;
  try { u = new URL(t); } catch { return ''; }
  if (u.protocol !== 'https:' || !u.hostname.includes('.') || u.username || u.password) return '';
  return u.href;
}
// The site's address, always shown on the button so she can see where it goes.
export function portalHost(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// ---------- checking a contact before it's saved ----------
// Returns { contact, problems: [] }. The contact is tidied: spaces trimmed, phone formatted,
// portal links cleaned. A problem stops the save, in plain words.
export function tidy(c) {
  const problems = [];
  const out = {
    ...emptyContact(c.kind),
    ...c,
    name: (c.name || '').trim(),
    specialty: c.kind === 'doctor' ? (c.specialty || '').trim() : '',
    office: (c.office || '').trim(),
    phone: formatPhone(c.phone),
    email: (c.email || '').trim(),
    notes: (c.notes || '').trim(),
    address: Object.fromEntries(['street', 'city', 'state', 'zip'].map((k) => [k, (c.address?.[k] || '').trim()])),
    portals: [],
  };
  out.canText = !!c.canText && !!dialable(out.phone);
  if (!out.name) problems.push('Type a name first.');
  if (out.phone && !dialable(out.phone)) problems.push("That phone number doesn't look right.");
  if (out.email && !validEmail(out.email)) problems.push("That email address doesn't look right.");
  // A link row left empty (+ Add a link, then nothing typed) is just dropped, not a problem (Jen, Dec 3).
  for (const p of c.portals || []) {
    if (!String(p.url || '').replace(/[\s\u200B-\u200D\u2060\uFEFF\u00AD]+/g, '')) continue;
    const url = cleanPortalUrl(p.url);
    if (!url) { problems.push(`The ${(p.label || '').trim() || 'website'} link doesn’t look right. Check it: it should look like https://mychart.example.org (a secure site).`); continue; }
    out.portals.push({ label: (p.label || '').trim() || 'Website', url });
  }
  return { contact: out, problems };
}

// ---------- lists ----------
// How many calendar items point at each contact.
export function useCounts(events) {
  const n = new Map();
  for (const r of events) {
    const id = r.data?.contactId;
    if (id) n.set(id, (n.get(id) || 0) + 1);
  }
  return n;
}
// For the "Who with?" picker: most used first, then by name. Doctors first for appointments.
export function pickerOrder(contacts, events, kind = 'appointment') {
  const n = useCounts(events);
  const rank = (c) => (kind === 'appointment' && c.data.kind === 'doctor' ? 0 : 1);
  return [...contacts].sort((a, b) => rank(a) - rank(b) || (n.get(b.id) || 0) - (n.get(a.id) || 0) || a.data.name.localeCompare(b.data.name));
}
// For the Contacts screen: by name, optionally filtered by what she typed.
export function search(contacts, text = '') {
  const q = text.trim().toLowerCase();
  const list = q ? contacts.filter((c) => [c.data.name, c.data.office, c.data.specialty].some((x) => (x || '').toLowerCase().includes(q))) : contacts;
  return [...list].sort((a, b) => a.data.name.localeCompare(b.data.name));
}
// One line under the name: "Eye doctor · Clear View Eye Care".
export const subtitle = (c) => [c.kind === 'doctor' ? c.specialty : kindLabel(c.kind), c.office].filter(Boolean).join(' · ');
