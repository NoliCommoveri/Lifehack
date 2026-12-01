// How I feel (Phase 14, docs/WEIGHT-MOOD-FUTURE-WEEKS-PLAN.md): check-ins with a face, whether
// she's feeling sick and which symptoms, and a note. As many a day as she wants; the day's
// overall face is the average of its check-ins, rounded to the nearest face.
//
// A check-in (table 'feel', indexed by date): { date, time, mood (1–5), sick, symptoms: [ids], other, note }
//   other: what she typed for Something else ('' when she didn't pick it).
// Her daily reminder is in the health setup record ('health-setup'): feelRemind ('HH:MM' or '').
// The prototype builds this file in, so every name here starts with `fl` or `FL`.
import { addDays, localToUtc } from './dates.js';
import { wtMonthsBack } from './weight.js';

// The face and its word always go together, on screen and in print.
export const FL_FACES = [[5, '😄', 'Great'], [4, '🙂', 'Good'], [3, '😐', 'Okay'], [2, '🙁', 'Low'], [1, '😢', 'Bad']];
export const flFace = (n) => FL_FACES.find((f) => f[0] === n) || null;
export const FL_SYMPTOMS = [['headache', 'Headache'], ['stomach', 'Stomach'], ['vomiting', 'Vomiting'], ['nose', 'Stuffy / runny nose'], ['cold', 'Cold or flu'], ['tired', 'Tired'], ['dizzy', 'Dizzy'], ['back', 'Back pain'], ['pain', 'Other pain'], ['else', 'Something else']];
export const flSymptomWord = (id) => FL_SYMPTOMS.find((s) => s[0] === id)?.[1] || '';

// What she picked: a face is needed; symptoms only when she said Yes, and Something else
// needs its words.
export function flClean(c, today) {
  const mood = Number(c.mood);
  if (!flFace(mood)) return { error: 'Tap the face that fits how you feel.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c.date || '') || !/^\d{2}:\d{2}$/.test(c.time || '')) return { error: 'Pick the day and time.' };
  if (c.date > today) return { error: 'That day hasn’t happened yet.' };
  const sick = !!c.sick;
  const symptoms = sick ? FL_SYMPTOMS.map((s) => s[0]).filter((id) => (c.symptoms || []).includes(id)) : [];
  const other = symptoms.includes('else') ? flTidy(c.other).slice(0, 60) : '';
  if (symptoms.includes('else') && !other) return { error: 'Type what else is wrong, or tap Something else again to take it off.' };
  return { checkIn: { date: c.date, time: c.time, mood, sick, symptoms, other, note: String(c.note || '').trim().slice(0, 500) } };
}
// Extra spaces taken out: "  sore   throat " → "sore throat".
export const flTidy = (s) => String(s || '').trim().replace(/\s+/g, ' ');
// The same words typed again share a heading, whatever the capitals and spaces.
export const flKey = (s) => flTidy(s).toLowerCase();
// How a Something else shows: the first way she typed it, with a capital first letter.
export const flShow = (s) => { const t = flTidy(s); return t.charAt(0).toUpperCase() + t.slice(1); };

const flByTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
// The day's overall: the average of its check-in numbers, rounded to the nearest face.
export function flDayMood(list) {
  if (!list.length) return null;
  return Math.round(list.reduce((s, c) => s + c.mood, 0) / list.length);
}
// Every symptom she marked in any of the day's check-ins, as words: the chips' order, then each
// Something else (the first way she typed it).
export function flDaySymptoms(list) {
  const ids = new Set(list.flatMap((c) => c.symptoms || []));
  const out = FL_SYMPTOMS.filter(([id]) => id !== 'else' && ids.has(id)).map((s) => s[1]);
  const seen = new Set();
  for (const c of [...list].sort(flByTime)) {
    if (!(c.symptoms || []).includes('else') || !c.other) continue;
    const k = flKey(c.other);
    if (!seen.has(k)) { seen.add(k); out.push(flShow(c.other)); }
  }
  return out;
}
// The symptoms of one check-in, as words.
export const flSymptomsOf = (c) => flDaySymptoms([c]);

// Days with check-ins between from and to (both included), newest first:
// [{ date, mood, symptoms: [words], list: [check-ins, earliest first] }]
export function flDays(all, from, to, { newestFirst = true } = {}) {
  const by = new Map();
  for (const c of all) if (c.date >= from && c.date <= to) (by.get(c.date) || by.set(c.date, []).get(c.date)).push(c);
  const days = [...by].map(([date, list]) => { list.sort(flByTime); return { date, mood: flDayMood(list), symptoms: flDaySymptoms(list), list }; });
  return days.sort((a, b) => (newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
}

// The print, grouped by symptom: a heading for each symptom she marked in the range (none for
// the others), each Something else its own heading; under each, the check-ins that marked it,
// earliest first. [{ word, list: [check-ins] }]
export function flBySymptom(all, from, to) {
  const list = all.filter((c) => c.date >= from && c.date <= to).sort(flByTime);
  const out = FL_SYMPTOMS.filter(([id]) => id !== 'else').map(([id, word]) => ({ word, list: list.filter((c) => (c.symptoms || []).includes(id)) })).filter((g) => g.list.length);
  const other = new Map();
  for (const c of list) {
    if (!(c.symptoms || []).includes('else') || !c.other) continue;
    const k = flKey(c.other);
    if (!other.has(k)) other.set(k, { word: flShow(c.other), list: [] });
    other.get(k).list.push(c);
  }
  return [...out, ...other.values()];
}

// The print's quick picks: [from, to].
export const FL_QUICK = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['3m', 'Last 3 months']];
export function flQuick(key, today) {
  if (key === '3m') return [wtMonthsBack(today, 3), today];
  return [addDays(today, -(Number(key) - 1)), today];
}

// The daily "How are you feeling today?" reminder, for the next `days` days. Never says more.
export function flPushes(time, today, timeZone, now = Date.now(), days = 30) {
  if (!/^\d{2}:\d{2}$/.test(time || '')) return [];
  const out = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(today, i), at = localToUtc(d, time, timeZone);
    if (at >= now) out.push({ at, text: 'How are you feeling today?', tag: `feel-${d.replace(/-/g, '')}` });
  }
  return out;
}
