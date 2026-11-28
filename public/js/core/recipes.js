// The recipe box (Phase 7): recipes typed in, read from a link (by the Worker, no AI) or from a
// photo (read on her phone, like lab reports), or kept as a photo only (Grandma's cards).
//
// recipe: { title, ingredients: [{ text, name, qty }], steps: [text], servings, time, tags: [],
//           notes, source: { kind: 'link' | 'photo' | 'typed', url }, photoFileIds: [], photoOnly,
//           picture: { id, kind } | null }
import { capitalize, nameKey } from './grocery.js';

const UNITS = ['cups?', 'c', 'tablespoons?', 'tbsps?', 'tbs', 'tbl', 'T', 'teaspoons?', 'tsps?', 't', 'pounds?', 'lbs?', 'ounces?', 'oz', 'fl\\.? ?oz', 'cans?', 'jars?', 'packages?', 'pkgs?', 'packets?', 'envelopes?', 'boxes', 'box', 'bags?', 'sticks?', 'cloves?', 'pinch(?:es)?', 'dash(?:es)?', 'quarts?', 'qts?', 'pints?', 'pts?', 'gallons?', 'gal', 'grams?', 'g', 'kilograms?', 'kg', 'milliliters?', 'ml', 'liters?', 'l', 'slices?', 'pieces?', 'bunch(?:es)?', 'heads?', 'sprigs?', 'stalks?', 'dozen', 'containers?', 'bottles?', 'handfuls?'];
const SIZES = ['large', 'medium', 'small', 'heaping', 'level', 'scant', 'big'];
const FRACTION = '[¼½¾⅓⅔⅛⅜⅝⅞]';
const NUM = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)?(?:\\s*${FRACTION})?|${FRACTION})`;
const QTY_RE = new RegExp(`^((?:about\\s+)?${NUM}(?:\\s*(?:-|–|to|or)\\s*${NUM})?(?:\\s*\\([^)]*\\))?(?:\\s+(?:${SIZES.join('|')}))?(?:\\s*(?:${UNITS.join('|')})\\.?(?=\\s|$))?(?:\\s+(?:${SIZES.join('|')}))?)\\s+(?:of\\s+)?(.+)$`, 'i');
const NO_QTY = new RegExp(`^((?:a\\s+)?(?:pinch|dash|handful)(?:es)?)\\s+(?:of\\s+)?(.+)$`, 'i');

// "2 cups flour" → { qty: '2 cups', name: 'Flour' }; "3 large eggs, beaten" → { qty: '3 large', name: 'Eggs' };
// "Salt and pepper to taste" → { qty: '', name: 'Salt and pepper' }.
export function parseIngredient(line) {
  const text = String(line || '').replace(/^[-•*▢☐□\s]+/, '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  let qty = '', rest = text;
  const m = QTY_RE.exec(text) || NO_QTY.exec(text);
  if (m) { qty = m[1].trim(); rest = m[2]; }
  let name = rest.replace(/\([^)]*\)/g, ' ').split(/,|;| - | – /)[0]
    .replace(/\b(to taste|as needed|if desired|optional|for serving|for garnish|for greasing|for the pan|divided|plus more|at room temperature)\b.*$/i, '')
    .replace(/^(?:(?:very\s+)?ripe|softened|melted|chopped|minced|cold|warm)\s+/i, '')
    .replace(/\s+/g, ' ').trim();
  if (!name) name = rest.trim();
  return { text: text.slice(0, 120), qty: qty.slice(0, 30), name: capitalize(name.slice(0, 60)) };
}

const lines = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((s) => String(s).trim()).filter(Boolean);

export function cleanRecipe(r) {
  const title = String(r.title || '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!title) return { error: 'Give the recipe a title first.' };
  const ingredients = lines(r.ingredients).slice(0, 80).map(parseIngredient).filter(Boolean);
  const steps = lines(r.steps).slice(0, 60).map((s) => s.replace(/^(step\s*)?\d+[.)]\s*/i, '').slice(0, 1000)).filter(Boolean);
  const photoOnly = !!r.photoOnly;
  if (!photoOnly && !ingredients.length && !steps.length) return { error: 'Add the ingredients or the steps first.' };
  const tags = [...new Set(String(Array.isArray(r.tags) ? r.tags.join(',') : r.tags || '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12);
  const kind = ['link', 'photo', 'typed'].includes(r.source?.kind) ? r.source.kind : 'typed';
  const url = kind === 'link' && /^https?:\/\//i.test(r.source?.url || '') ? String(r.source.url).slice(0, 500) : '';
  return { recipe: {
    title, ingredients, steps, photoOnly,
    servings: String(r.servings || '').trim().slice(0, 30), time: String(r.time || '').trim().slice(0, 30),
    tags, notes: String(r.notes || '').trim().slice(0, 1000), source: { kind, url },
    photoFileIds: (r.photoFileIds || []).filter(Boolean).slice(0, 6), picture: r.picture || null,
  } };
}

export const sourceWords = (r) => (r.photoOnly ? 'Photo of the recipe' : r.source?.kind === 'link' ? 'From a link' : r.source?.kind === 'photo' ? 'From a photo' : 'Typed in');

// Search by title, ingredient or tag. Titles that match come first.
export function searchRecipes(recs, q) {
  const s = String(q || '').trim().toLowerCase();
  const list = [...recs].sort((a, b) => a.data.title.localeCompare(b.data.title));
  if (!s) return list;
  const score = (r) => {
    const d = r.data;
    if (d.title.toLowerCase().includes(s)) return 0;
    if ((d.tags || []).some((t) => t.includes(s))) return 1;
    if ((d.ingredients || []).some((i) => i.name.toLowerCase().includes(s) || i.text.toLowerCase().includes(s))) return 2;
    if ((d.notes || '').toLowerCase().includes(s)) return 3;
    return -1;
  };
  return list.map((r) => ({ r, n: score(r) })).filter((x) => x.n >= 0).sort((a, b) => a.n - b.n).map((x) => x.r);
}

// Words read from a photo of a card or a cookbook page → { title, ingredients, steps } for her to check.
const ING_HEAD = /^\s*(ingredients?|you(?:'|’)?ll need|what you need)\s*:?\s*$/i;
const STEP_HEAD = /^\s*(directions?|instructions?|method|preparation|steps?|how to make it|to make)\s*:?\s*$/i;
const looksLikeIngredient = (l) => QTY_RE.test(l) || NO_QTY.test(l) || /^[-•*▢☐□]/.test(l) || /\b(to taste)\b/i.test(l);
export function splitRecipeText(text) {
  const all = String(text || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l && !/^[\W_]+$/.test(l));
  let title = '';
  if (all.length && !ING_HEAD.test(all[0]) && !STEP_HEAD.test(all[0]) && !looksLikeIngredient(all[0])) title = all.shift();
  const ingredients = [], stepLines = [];
  let mode = null;
  for (const l of all) {
    if (ING_HEAD.test(l)) { mode = 'ing'; continue; }
    if (STEP_HEAD.test(l)) { mode = 'steps'; continue; }
    if (mode === 'ing' || (mode === null && looksLikeIngredient(l))) ingredients.push(l);
    else { mode = mode || 'steps'; stepLines.push(l); }
    if (mode === null && !looksLikeIngredient(l)) mode = 'steps';
  }
  // Wrapped lines join into one step; a new step starts at a number or after a full stop.
  const steps = [];
  for (const l of stepLines) {
    const fresh = /^(step\s*)?\d+[.)]\s*/i.test(l) || !steps.length || /[.!?]$/.test(steps[steps.length - 1]);
    if (fresh) steps.push(l.replace(/^(step\s*)?\d+[.)]\s*/i, '')); else steps[steps.length - 1] += ' ' + l;
  }
  return { title: title.slice(0, 100), ingredients, steps };
}

// Add to my list: the ingredients she left checked, minus anything already on the list.
// Returns [{ name, qty }] in the recipe's order, one per name.
export function ingredientsToAdd(recipe, picked, onListNames) {
  const have = new Set(onListNames.map(nameKey));
  const out = [];
  recipe.ingredients.forEach((ing, i) => {
    if (!picked.includes(i)) return;
    const k = nameKey(ing.name);
    if (!k || have.has(k)) return;
    have.add(k); out.push({ name: ing.name, qty: ing.qty });
  });
  return out;
}

// "PT1H30M" (how recipe pages give times) → "1 hr 30 min"
export function isoDuration(s) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i.exec(String(s || '').trim());
  if (!m || !(m[1] || m[2] || m[3])) return '';
  const h = Number(m[1] || 0) * 24 + Number(m[2] || 0), min = Number(m[3] || 0);
  return [h ? `${h} hr` : '', min ? `${min} min` : ''].filter(Boolean).join(' ');
}
