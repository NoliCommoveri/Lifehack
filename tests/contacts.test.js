import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatPhone, dialable, telLink, smsLink, mailLink, mapsLink, addressText, cleanPortalUrl, portalHost, tidy, pickerOrder, search, subtitle, emptyContact } from '../public/js/core/contacts.js';
import { move, contactForTitle, weekOf } from '../public/js/core/events.js';

test('phone numbers show the US way and dial with +1', () => {
  assert.equal(formatPhone('423.555.0142'), '(423) 555-0142');
  assert.equal(formatPhone('1 (423) 555-0142'), '(423) 555-0142');
  assert.equal(dialable('(423) 555-0142'), '+14235550142');
  assert.equal(dialable('+44 20 7946 0958'), '+442079460958');
  assert.equal(dialable(''), '');
  assert.equal(telLink({ phone: '423-555-0142' }), 'tel:+14235550142');
  assert.equal(smsLink({ phone: '423-555-0142', canText: false }), '', 'Text only when the number takes texts');
  assert.equal(smsLink({ phone: '423-555-0142', canText: true }), 'sms:+14235550142');
});

test('email and Directions links', () => {
  assert.equal(mailLink({ email: 'front@clearview.example' }), 'mailto:front@clearview.example');
  assert.equal(mailLink({ email: 'not an email' }), '');
  const a = { street: '123 Main St', city: 'Ooltewah', state: 'TN', zip: '37363' };
  assert.equal(addressText(a), '123 Main St, Ooltewah, TN 37363');
  assert.equal(addressText({ street: '', city: 'Ooltewah', state: '', zip: '' }), 'Ooltewah');
  assert.equal(mapsLink({ address: a }), 'https://www.google.com/maps/search/?api=1&query=123%20Main%20St%2C%20Ooltewah%2C%20TN%2037363');
  assert.equal(mapsLink({ address: { street: '', city: '', state: '', zip: '' } }), '');
});

test('portal links: https only, and the button shows the site', () => {
  assert.equal(cleanPortalUrl('portal.example.com/login'), 'https://portal.example.com/login');
  assert.equal(cleanPortalUrl('https://mychart.example.org'), 'https://mychart.example.org/');
  assert.equal(cleanPortalUrl('http://portal.example.com'), '', 'plain http is refused');
  assert.equal(cleanPortalUrl('javascript:alert(1)'), '');
  assert.equal(cleanPortalUrl('https://user:pw@portal.example.com'), '', 'no passwords in links');
  assert.equal(cleanPortalUrl('localhost'), '');
  assert.equal(portalHost('https://www.mychart.example.org/x'), 'mychart.example.org');
});

test('tidy trims, formats and stops a bad save in plain words', () => {
  const ok = tidy({ ...emptyContact('doctor'), name: ' Dr. Patel ', specialty: 'Eye doctor', phone: '4235550142', canText: true, portals: [{ label: '', url: 'portal.example.com' }, { label: '', url: '' }] });
  assert.deepEqual(ok.problems, []);
  assert.equal(ok.contact.name, 'Dr. Patel');
  assert.equal(ok.contact.phone, '(423) 555-0142');
  assert.deepEqual(ok.contact.portals, [{ label: 'Website', url: 'https://portal.example.com/' }]);
  assert.deepEqual(tidy({ ...emptyContact('person'), name: '' }).problems, ['Type a name first.']);
  assert.match(tidy({ ...emptyContact('doctor'), name: 'X', portals: [{ label: 'Portal', url: 'http://x.example' }] }).problems[0], /https/);
  assert.equal(tidy({ ...emptyContact('person'), name: 'Ann', specialty: 'Dentist' }).contact.specialty, '', 'only doctors have a specialty');
  assert.equal(tidy({ ...emptyContact('person'), name: 'Ann', canText: true }).contact.canText, false, 'no number, no texting');
});

test('the Who with? picker puts doctors and the most used first', () => {
  const c = (id, kind, name) => ({ id, data: { kind, name } });
  const contacts = [c('a', 'person', 'Ann'), c('b', 'doctor', 'Dr. Brown'), c('p', 'doctor', 'Dr. Patel')];
  const events = [{ data: { contactId: 'p' } }, { data: { contactId: 'p' } }, { data: { contactId: 'a' } }];
  assert.deepEqual(pickerOrder(contacts, events, 'appointment').map((x) => x.id), ['p', 'b', 'a']);
  assert.deepEqual(pickerOrder(contacts, events, 'event').map((x) => x.id), ['p', 'a', 'b']);
  assert.deepEqual(search(contacts, 'dr').map((x) => x.id), ['b', 'p']);
  assert.equal(subtitle({ kind: 'doctor', specialty: 'Eye doctor', office: 'Clear View' }), 'Eye doctor · Clear View');
  assert.equal(subtitle({ kind: 'pharmacy', office: '' }), 'Pharmacy');
});

test('a recent title brings its contact; moving one of a series keeps it', () => {
  const ev = (title, date, contactId) => ({ data: { title, date, contactId } });
  const events = [ev('Dr. Patel checkup', '2026-06-01', 'old'), ev('Dr. Patel checkup', '2026-12-01', 'p'), ev('Trash', '2026-12-02')];
  assert.equal(contactForTitle(events, 'Dr. Patel checkup'), 'p');
  assert.equal(contactForTitle(events, 'Dr. Patel checkup', new Set(['old'])), 'old', 'a deleted contact is skipped');
  assert.equal(contactForTitle(events, 'Trash'), null);
  const series = { kind: 'appointment', title: 'Shots', date: '2026-12-01', time: '09:00', repeat: { freq: 'weekly' }, contactId: 'p', exceptions: [], marks: {} };
  assert.equal(move(series, '2026-12-08', '2026-12-09', '10:00', 'n1').created.contactId, 'p');
});

test('the week view runs Sunday to Saturday', () => {
  assert.deepEqual(weekOf('2026-12-02'), ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
  assert.equal(weekOf('2026-11-29')[0], '2026-11-29');
});

test('Contacts in buckets by kind, People first, A to Z in each (Jen, Dec 1)', async () => {
  const { groupContacts } = await import('../public/js/core/contacts.js');
  const r = (id, kind, name) => ({ id, data: { kind, name } });
  const groups = groupContacts([r('1', 'vendor', 'Jiffy Lube'), r('2', 'doctor', 'Dr. Patel'), r('3', 'person', 'joan next door'), r('4', 'person', 'Cousin Beth'), r('5', 'pharmacy', 'CVS'), r('6', 'doctor', 'Dr. Nguyen'), r('7', 'odd', 'Bug Busters')]);
  assert.deepEqual(groups.map((g) => [g.label, g.list.map((x) => x.data.name)]), [
    ['People', ['Cousin Beth', 'joan next door']],
    ['Doctors and offices', ['Dr. Nguyen', 'Dr. Patel']],
    ['Pharmacies', ['CVS']],
    ['Businesses', ['Bug Busters', 'Jiffy Lube']],
  ]);
  assert.deepEqual(groupContacts([r('1', 'doctor', 'Dr. Patel')]).map((g) => g.label), ['Doctors and offices'], 'empty buckets are left out');
});

test('portal links: an empty link row is dropped, and spaces or invisible marks don’t break a good link (Jen, Dec 3)', async () => {
  const c = await import('../public/js/core/contacts.js');
  const { contact, problems } = c.tidy({ kind: 'doctor', name: 'Skin doctor', portals: [{ label: 'Patient portal', url: '' }, { label: 'Patient portal', url: 'https://www.skincancercosmeticsurgery.com' }] });
  assert.deepEqual(problems, []);
  assert.deepEqual(contact.portals, [{ label: 'Patient portal', url: 'https://www.skincancercosmeticsurgery.com/' }]);
  assert.equal(c.cleanPortalUrl('https:// www.example.com'), 'https://www.example.com/');
  assert.equal(c.cleanPortalUrl('​https://www.example.com'), 'https://www.example.com/');
  assert.equal(c.cleanPortalUrl('http://www.example.com'), '');
  assert.equal(c.cleanPortalUrl('javascript:alert(1)'), '');
  assert.match(c.tidy({ kind: 'doctor', name: 'X', portals: [{ label: 'Pay a bill', url: 'http://x.com' }] }).problems[0], /Pay a bill link/);
});
