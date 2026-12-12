// Builds public/js/core/cogwa.js (Bible study B1): COGWA's ministers and congregations, from
// the public congregation directory. Claude runs this in its own session now and then (README,
// "Still to come"); Jen never does. Usage: node tools/build-cogwa.mjs <saved congregations page>
// (the page at https://cogwa.org/congregations/, saved with curl first).
// Phone numbers and addresses in the directory are left out: name, role and congregations only.
import { readFileSync, writeFileSync } from 'node:fs';

const STATES = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' };
// US congregations named for an area, with the state in the directory's state field.
const US_AREAS = new Set(['Central New Jersey', 'East Texas', 'West Michigan']);
// Places abroad: the directory gives only the city, so the country is added here by hand.
// A place we can't be sure of is left with no country rather than a wrong one.
const COUNTRY = {
  'Abdijan': "Côte d'Ivoire", 'La Mé': "Côte d'Ivoire", 'Man': "Côte d'Ivoire",
  'Abuja': 'Nigeria', 'Benin City': 'Nigeria', 'Lagos': 'Nigeria',
  'Accra': 'Ghana', 'Akim-Oda': 'Ghana', 'Elmina': 'Ghana', 'Kumasi': 'Ghana', 'Kuntanase': 'Ghana', 'Takoradi': 'Ghana', 'Winnéba': 'Ghana', 'Yeji': 'Ghana',
  'Acapulco': 'Mexico', 'Chihuahua': 'Mexico', 'Chilpancingo': 'Mexico', 'Ciudad Juárez': 'Mexico', 'Ciudad Victoria': 'Mexico', 'Gómez Palacio': 'Mexico', 'Guadalajara': 'Mexico', 'Jalpa de Méndez': 'Mexico', 'León': 'Mexico', 'México City': 'Mexico', 'Monterrey': 'Mexico', 'Navojoa': 'Mexico', 'Reynosa': 'Mexico', 'San Luis Potosí': 'Mexico', 'Tepic': 'Mexico',
  'Arequipa': 'Peru', 'Huaraz': 'Peru', 'Lima': 'Peru', 'Trujillo': 'Peru',
  'Auckland': 'New Zealand', 'Bathurst': 'Australia', 'Brisbane': 'Australia', 'Melbourne': 'Australia', 'Nadi': 'Fiji', 'Suva': 'Fiji', "Nuku'alofa": 'Tonga',
  'Awaruwaunawa': 'Guyana', 'Georgetown': 'Guyana', 'Rupununi': 'Guyana',
  'Bacolod City': 'Philippines', 'Baguio City': 'Philippines', 'Bunawan': 'Philippines', 'Butuan City': 'Philippines', 'Cagayan de Oro': 'Philippines', 'Dagupan': 'Philippines', 'Davao City': 'Philippines', 'Kiara': 'Philippines', 'Manila': 'Philippines', 'Naga': 'Philippines', 'St. Christine': 'Philippines', 'Tacloban': 'Philippines',
  'Bahia Blanca': 'Argentina', 'Buenos Aires': 'Argentina', 'Cafayate': 'Argentina', 'Carlos Paz': 'Argentina',
  'Barillas': 'Guatemala', 'El Estor': 'Guatemala', 'Guatemala City': 'Guatemala', 'Jutiapa': 'Guatemala', 'Quetzaltenango': 'Guatemala',
  'Batam': 'Indonesia', 'Kuala Lumpur': 'Malaysia', 'Singapore': 'Singapore', 'Mt. Lavinia': 'Sri Lanka', 'India': 'India',
  'Blantyre': 'Malawi', 'Bulawayo': 'Zimbabwe', 'Harare': 'Zimbabwe', 'Kasumpa': 'Zambia', 'Lusaka': 'Zambia',
  'Bogota': 'Colombia', 'Cali': 'Colombia', 'Medellín': 'Colombia', 'Cuenca': 'Ecuador', 'Quito': 'Ecuador',
  'Bridgetown': 'Barbados', 'Grenada': 'Grenada', 'Kingston': 'Jamaica', 'Ocho Rios': 'Jamaica', 'Freeport': 'Bahamas', 'Nassau': 'Bahamas', 'Santo Domingo': 'Dominican Republic', 'St. Kitts & Nevis': 'St. Kitts & Nevis', 'St. Lucia': 'St. Lucia', 'Trinidad & Tobago': 'Trinidad & Tobago', 'Ducos': 'Martinique',
  'Cape Town': 'South Africa', 'Durban': 'South Africa', 'Eastern Cape': 'South Africa', 'Johannesburg': 'South Africa',
  'Buzeruko': 'Burundi', 'Ruziba': 'Burundi', 'Muhanga': 'Rwanda', 'Kinshasa': 'DR Congo', 'Lomé': 'Togo', 'Migori': 'Kenya', 'Port-Louis': 'Mauritius',
  'Calgary': 'Canada', 'Edmonton': 'Canada', 'Montreal': 'Canada', 'Toronto': 'Canada',
  'Geneva': 'Switzerland', 'Paris': 'France', 'London': 'United Kingdom',
  'Osorno': 'Chile', 'Santiago': 'Chile', 'Talca': 'Chile', 'Temuco': 'Chile', 'Montevideo': 'Uruguay',
};
const REGION = { Calgary: 'AB', Edmonton: 'AB', Montreal: 'QC', Toronto: 'ON' };

// FI Online instructors who aren't in the directory (Jen, Nov 30): from the FI course list
// (docs/FI-ONLINE-CLASSES.md). No congregation is listed for them, so the role stands alone.
// Richard Thompson taught the Gospels classes and is retired or has died.
export const FI_INSTRUCTORS = [
  { id: 'fi-david-johnson', title: 'Mr.', first: 'David', last: 'Johnson', congs: [], role: 'Minister' },
  { id: 'fi-jim-franks', title: 'Mr.', first: 'Jim', last: 'Franks', congs: [], role: 'Minister' },
  { id: 'fi-richard-thompson', title: 'Mr.', first: 'Richard', last: 'Thompson', congs: [], role: 'Minister' },
];

const html = (s) => s.replace(/&#8217;|&#039;|&rsquo;/g, "'").replace(/&amp;/g, '&');
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function parse(page) {
  const i = page.indexOf('window.locations = ['), j = page.indexOf('];', i);
  if (i < 0 || j < 0) throw new Error('No congregation list on that page');
  const congs = [], people = new Map();
  for (const [, body] of page.slice(i, j).matchAll(/\{([\s\S]*?)\}/g)) {
    const d = Object.fromEntries([...body.matchAll(/(\w+): ['"](.*?)['"],?\n/g)].map(([, k, v]) => [k, html(v.trim())]));
    if (!d.title) continue;
    let city = d.title, state = '', country = '';
    const m = d.title.match(/^(.*), ([^,]+)$/);
    if (m && STATES[m[2]]) { city = m[1]; state = STATES[m[2]]; country = 'US'; }
    else if (m) { city = m[1]; country = COUNTRY[m[1]] || ''; }
    else if (US_AREAS.has(d.title)) { state = d.state; country = 'US'; }
    else { country = COUNTRY[d.title] || ''; state = REGION[d.title] || ''; }
    if (city === country) city = ''; // Singapore, Grenada, India: the country alone
    const id = 'c-' + slug([city, state, country === 'US' ? '' : country].filter(Boolean).join(' '));
    if (congs.some((c) => c.id === id)) continue;
    congs.push({ id, city, state, country });
    const name = (d.person_name || '').trim();
    if (!name) continue;
    const pid = 'cogwa-' + (d.person_id || slug(name));
    const parts = name.split(/\s+/), last = parts.pop(), first = parts.join(' ');
    if (!people.has(pid)) people.set(pid, { id: pid, title: TITLES[pid] || 'Mr.', first, last, congs: [] });
    people.get(pid).congs.push({ id, role: d.person_label === 'Pastor' ? 'Minister' : '' });
  }
  congs.sort((a, b) => (a.country === 'US' ? 0 : 1) - (b.country === 'US' ? 0 : 1) || (a.city || a.country).localeCompare(b.city || b.country));
  for (const p of FI_INSTRUCTORS) if (![...people.values()].some((x) => x.first === p.first && x.last === p.last)) people.set(p.id, p);
  const speakers = [...people.values()].sort((a, b) => a.last.localeCompare(b.last) || a.first.localeCompare(b.first));
  return { congs, speakers };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { congs, speakers } = parse(readFileSync(process.argv[2], 'utf8'));
  const out = `// COGWA's ministers and congregations (Bible study B1), built by tools/build-cogwa.mjs from the
// public congregation directory (cogwa.org/congregations). The same for everyone; her own
// speakers and congregations, and her changes to these, are her records and win over this list.
// Do not edit by hand: run the tool again. Built ${new Date().toISOString().slice(0, 10)}.
// Titles other than Mr. (Jen, Dec 12: it's Dr. Ralph Levy).
const TITLES = { 'cogwa-21768': 'Dr.' };
// Congregation: { id, city, state, country }. Speaker: { id, title, first, last, congs: [{ id, role }] }.
export const BUILT = '${new Date().toISOString().slice(0, 10)}';
export const CONGS = [
${congs.map((c) => '  ' + JSON.stringify(c) + ',').join('\n')}
];
export const SPEAKERS = [
${speakers.map((p) => '  ' + JSON.stringify(p) + ',').join('\n')}
];
`;
  writeFileSync(new URL('../public/js/core/cogwa.js', import.meta.url), out);
  console.log(`${congs.length} congregations, ${speakers.length} speakers`);
}
