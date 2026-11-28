// Lab results (Phase 6). Lifehack keeps each test as her lab prints it: the panel, the name,
// the unit and the reference range as text ("3.4 - 10.8", "> 39", ">59", "Not Estab.").
// High and Low come only from that printed range; a test with no range is never marked.
// Lifehack never makes up a range and gives no medical advice.
//
// labs: { date (collected), orderedBy: contactId | null, title, file: null | { id, kind: 'photo' | 'pdf' },
//         results: [{ test, panel, value: number | text, unit, range, note, reportFlag: 'H' | 'L' | '' }] }
// A report kept without numbers has results: [].

// Tests her doctors order, grouped the way her lab's reports group them. `typical` is a wide
// adult range used only to ask "Check this one" when a number read from a photo looks wrong;
// it is never shown as her range and never decides High or Low.
const P = { CBC: 'CBC with differential', CMP: 'Comp. metabolic panel (14)', LIPID: 'Lipid panel with LDL/HDL ratio', A1C: 'Hemoglobin A1c', IRON: 'Iron and TIBC', FERRITIN: 'Ferritin', THYROID: 'Thyroid', VITAMINS: 'Vitamins', MARKERS: 'Tumor markers', OTHER: 'Other tests' };
export const PANELS = Object.values(P);
const t = (panel, name, plain, unit, typical, aliases = []) => ({ panel, name, plain, unit, typical, aliases });
export const TESTS = [
  t(P.CBC, 'WBC', 'White blood cells', 'x10E3/uL', [2, 20], ['White Blood Cell Count', 'White Blood Cells']),
  t(P.CBC, 'RBC', 'Red blood cells', 'x10E6/uL', [2.5, 7], ['Red Blood Cell Count', 'Red Blood Cells']),
  t(P.CBC, 'Hemoglobin', '', 'g/dL', [7, 20], ['HGB']),
  t(P.CBC, 'Hematocrit', '', '%', [20, 60], ['HCT']),
  t(P.CBC, 'MCV', 'Size of red cells', 'fL', [60, 120]),
  t(P.CBC, 'MCH', 'Hemoglobin in each red cell', 'pg', [20, 40]),
  t(P.CBC, 'MCHC', 'Hemoglobin concentration', 'g/dL', [25, 40]),
  t(P.CBC, 'RDW', 'Spread of red cell sizes', '%', [9, 25]),
  t(P.CBC, 'Platelets', '', 'x10E3/uL', [50, 900], ['Platelet Count', 'PLT']),
  t(P.CBC, 'Neutrophils', '', '%', [0, 100]),
  t(P.CBC, 'Lymphs', 'Lymphocytes', '%', [0, 100], ['Lymphocytes']),
  t(P.CBC, 'Monocytes', '', '%', [0, 100]),
  t(P.CBC, 'Eos', 'Eosinophils', '%', [0, 100], ['Eosinophils']),
  t(P.CBC, 'Basos', 'Basophils', '%', [0, 100], ['Basophils']),
  t(P.CBC, 'Neutrophils (Absolute)', '', 'x10E3/uL', [0.3, 20]),
  t(P.CBC, 'Lymphs (Absolute)', '', 'x10E3/uL', [0.1, 10], ['Lymphocytes (Absolute)']),
  t(P.CBC, 'Monocytes (Absolute)', '', 'x10E3/uL', [0, 3], ['Monocytes(Absolute)']),
  t(P.CBC, 'Eos (Absolute)', '', 'x10E3/uL', [0, 2], ['Eosinophils (Absolute)']),
  t(P.CBC, 'Baso (Absolute)', '', 'x10E3/uL', [0, 1], ['Basophils (Absolute)']),
  t(P.CBC, 'Immature Granulocytes', '', '%', [0, 10]),
  t(P.CBC, 'Immature Grans (Abs)', '', 'x10E3/uL', [0, 1], ['Immature Granulocytes (Absolute)']),
  t(P.CBC, 'NRBC', 'Young red cells', '', [0, 5]),
  t(P.CMP, 'Glucose', 'Blood sugar', 'mg/dL', [30, 500]),
  t(P.CMP, 'BUN', 'Kidneys (urea nitrogen)', 'mg/dL', [2, 100]),
  t(P.CMP, 'Creatinine', 'Kidneys', 'mg/dL', [0.2, 10]),
  t(P.CMP, 'eGFR', 'Kidney filtering', 'mL/min/1.73', [5, 150]),
  t(P.CMP, 'BUN/Creatinine Ratio', '', '', [3, 60]),
  t(P.CMP, 'Sodium', '', 'mmol/L', [115, 160]),
  t(P.CMP, 'Potassium', '', 'mmol/L', [2, 7.5]),
  t(P.CMP, 'Chloride', '', 'mmol/L', [80, 125]),
  t(P.CMP, 'Carbon Dioxide, Total', '', 'mmol/L', [10, 45], ['Carbon Dioxide', 'CO2']),
  t(P.CMP, 'Calcium', '', 'mg/dL', [6, 14]),
  t(P.CMP, 'Protein, Total', '', 'g/dL', [3, 11], ['Total Protein']),
  t(P.CMP, 'Albumin', '', 'g/dL', [1.5, 7]),
  t(P.CMP, 'Globulin, Total', '', 'g/dL', [0.5, 7], ['Globulin']),
  t(P.CMP, 'A/G Ratio', '', '', [0.5, 4]),
  t(P.CMP, 'Bilirubin, Total', 'Liver', 'mg/dL', [0, 15], ['Total Bilirubin']),
  t(P.CMP, 'Alkaline Phosphatase', 'Liver and bone', 'IU/L', [10, 1000]),
  t(P.CMP, 'AST (SGOT)', 'Liver', 'IU/L', [0, 1000], ['AST']),
  t(P.CMP, 'ALT (SGPT)', 'Liver', 'IU/L', [0, 1000], ['ALT']),
  t(P.LIPID, 'Cholesterol, Total', '', 'mg/dL', [50, 500], ['Total Cholesterol']),
  t(P.LIPID, 'Triglycerides', '', 'mg/dL', [10, 2000]),
  t(P.LIPID, 'HDL Cholesterol', '"Good" cholesterol', 'mg/dL', [5, 150], ['HDL']),
  t(P.LIPID, 'VLDL Cholesterol Cal', '', 'mg/dL', [0, 200], ['VLDL Cholesterol']),
  t(P.LIPID, 'LDL Chol Calc (NIH)', '"Bad" cholesterol', 'mg/dL', [5, 400], ['LDL Cholesterol', 'LDL']),
  t(P.LIPID, 'LDL/HDL Ratio', '', 'ratio', [0, 15]),
  t(P.A1C, 'Hemoglobin A1c', 'Average blood sugar, 3 months', '%', [3, 18], ['A1c', 'HbA1c', 'Hemoglobin Alc', 'Hemoglobin AIc', 'Hemoglobin A1C']),
  t(P.IRON, 'Iron Bind.Cap.(TIBC)', 'How much iron the blood can carry', 'ug/dL', [100, 700], ['TIBC']),
  t(P.IRON, 'UIBC', '', 'ug/dL', [20, 600]),
  t(P.IRON, 'Iron', '', 'ug/dL', [5, 500]),
  t(P.IRON, 'Iron Saturation', '', '%', [1, 100]),
  t(P.FERRITIN, 'Ferritin', 'Stored iron', 'ng/mL', [1, 3000]),
  t(P.THYROID, 'TSH', 'Thyroid', 'uIU/mL', [0.005, 100]),
  t(P.THYROID, 'T4, Free (Direct)', 'Thyroid', 'ng/dL', [0.1, 8], ['Free T4']),
  t(P.VITAMINS, 'Vitamin D, 25-Hydroxy', '', 'ng/mL', [3, 200], ['Vitamin D']),
  t(P.VITAMINS, 'Vitamin B12', '', 'pg/mL', [50, 3000]),
  t(P.VITAMINS, 'Magnesium', '', 'mg/dL', [0.5, 5]),
  t(P.MARKERS, 'CA 27.29', 'Tumor marker', 'U/mL', [0, 1000]),
  t(P.MARKERS, 'CA 15-3', 'Tumor marker', 'U/mL', [0, 1000]),
  t(P.MARKERS, 'CEA', 'Tumor marker', 'ng/mL', [0, 500]),
  t(P.MARKERS, 'Estradiol', '', 'pg/mL', [0, 1000]),
];
export const testInfo = (name) => TESTS.find((x) => x.name === name) || null;
export const panelOf = (name) => testInfo(name)?.panel || P.OTHER;
const panelIndex = (p) => { const i = PANELS.indexOf(p); return i < 0 ? 99 : i; };
const testIndex = (n) => { const i = TESTS.findIndex((x) => x.name === n); return i < 0 ? 999 : i; };
export const resultOrder = (a, b) => panelIndex(a.panel) - panelIndex(b.panel) || testIndex(a.test) - testIndex(b.test) || a.test.localeCompare(b.test);

// Finding a test as she types: by its name as printed, another name for it, or plain words
// ("kidney", "thyroid", "sugar"). Her own tests (ones she has had) come first, then the rest
// in the lab's order. `own` is a list of test names she has had, including ones not listed here.
export function searchTests(query, own = [], max = 8) {
  const q = String(query || '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const words = q.split(' ');
  const all = [...own.filter((n) => !testInfo(n)).map((n) => ({ name: n, panel: P.OTHER, plain: '', aliases: [] })), ...TESTS];
  const hay = (t) => [t.name, ...t.aliases, t.plain, t.panel].join(' ').toLowerCase();
  const starts = (t) => [t.name, ...t.aliases].some((n) => n.toLowerCase().startsWith(q));
  const mine = new Set(own);
  return all.filter((t) => words.every((w) => hay(t).includes(w)))
    .sort((a, b) => (mine.has(b.name) - mine.has(a.name)) || (starts(b) - starts(a)) || testIndex(a.name) - testIndex(b.name))
    .slice(0, max).map((t) => ({ name: t.name, panel: t.panel, plain: t.plain, had: mine.has(t.name) }));
}

// ---------- ranges and values ----------
const NUM = /-?\d+(?:\.\d+)?/;
// parseRange('3.4 - 10.8') → { lo: 3.4, hi: 10.8 }; '> 39' → { lo: 39, loStrict: true };
// '<5.7' → { hi: 5.7, hiStrict: true }; 'Not Estab.', 'N/A', '' → null
export function parseRange(text) {
  const s = String(text || '').replace(/–|—/g, '-').trim();
  let m = /^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)/.exec(s);
  if (m) return { lo: Number(m[1]), hi: Number(m[2]) };
  m = /^(>=?|≥|<=?|≤)\s*(-?\d+(?:\.\d+)?)/.exec(s);
  if (m) {
    const v = Number(m[2]);
    if (m[1] === '>') return { lo: v, loStrict: true };
    if (m[1] === '<') return { hi: v, hiStrict: true };
    return m[1] === '>=' || m[1] === '≥' ? { lo: v } : { hi: v };
  }
  return null;
}
export const hasRange = (r) => !!parseRange(r.range);

// A typed or read value: a number when it is one ("6.2", "1,234"), otherwise the text ("n/a*").
export function parseValue(text) {
  const s = String(text ?? '').trim().replace(/,/g, '');
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  if (/^-?\.\d+$/.test(s)) return Number(s);
  return s;
}
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// 'High', 'Low' or '' from the printed range.
export function flagOf(r) {
  if (!isNum(r.value)) return '';
  const g = parseRange(r.range);
  if (!g) return '';
  if (g.hi != null && (r.value > g.hi || (g.hiStrict && r.value >= g.hi))) return 'High';
  if (g.lo != null && (r.value < g.lo || (g.loStrict && r.value <= g.lo))) return 'Low';
  return '';
}

// Should she look at this one again before saving? Only a hint, never a verdict.
// `photo`: read from a photo, where a dropped decimal point ("58" for 5.8) is common, so any
// number outside the wide usual span, or a missing range, asks for a look.
export function checkThis(r, { photo = false } = {}) {
  if (r.value === '' || r.value == null) return '';
  const info = testInfo(r.test);
  if (info && !isNum(r.value) && !/^n\/?a\*?$|not done|cancel/i.test(String(r.value))) return 'This isn’t a number.';
  if (r.reportFlag && ((r.reportFlag === 'H' && flagOf(r) !== 'High') || (r.reportFlag === 'L' && flagOf(r) !== 'Low'))) return `The report says ${r.reportFlag === 'H' ? 'High' : 'Low'}. Check the number and range.`;
  if (info && isNum(r.value) && (r.value < info.typical[0] / 3 || r.value > info.typical[1] * 3)) return 'This number looks unusual. Check it against the report.';
  if (photo && info && isNum(r.value) && (r.value < info.typical[0] || r.value > info.typical[1])) return 'This number looks unusual. Check it against the report.';
  if (photo && isNum(r.value) && !r.range) return 'No range was read. Type it from the report.';
  return '';
}

export function cleanResult({ test, value, unit, range, note, reportFlag, panel }) {
  const name = String(test || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  const v = parseValue(value);
  if (!name || v === '') return null;
  const info = testInfo(name);
  return { test: name, panel: panel || info?.panel || P.OTHER, value: v, unit: String(unit ?? info?.unit ?? '').trim().slice(0, 20), range: String(range || '').trim().slice(0, 40), note: String(note || '').trim().slice(0, 400), reportFlag: reportFlag === 'H' || reportFlag === 'L' ? reportFlag : '' };
}

export function cleanReport({ date, orderedBy, title, results, file }, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { error: 'Pick the day of the blood work.' };
  if (date > today) return { error: 'That day hasn’t happened yet. Pick the day of the blood work.' };
  const list = (results || []).map(cleanResult).filter(Boolean).sort(resultOrder);
  if (!list.length && !file) return { error: 'Type at least one number, or keep the report.' };
  return { report: { date, orderedBy: orderedBy || null, title: String(title || '').trim().slice(0, 60), file: file ? { id: file.id, kind: file.kind === 'pdf' ? 'pdf' : 'photo' } : null, results: list } };
}

// ---------- history ----------
// Reports with numbers, oldest first.
export const withNumbers = (reports) => reports.filter((r) => r.data.results.length).sort((a, b) => a.data.date.localeCompare(b.data.date));
// The newest range and unit she has for each test, for typing the next report.
export function lastKnown(reports) {
  const out = {};
  for (const r of withNumbers(reports)) for (const x of r.data.results) out[x.test] = { unit: x.unit, range: x.range, panel: x.panel };
  return out;
}
// One test across reports: [{ date, value, flag, range, unit }], oldest first.
export function series(reports, test) {
  const out = [];
  for (const r of withNumbers(reports)) { const x = r.data.results.find((y) => y.test === test); if (x) out.push({ date: r.data.date, value: x.value, flag: flagOf(x), range: x.range, unit: x.unit }); }
  return out;
}
// Tests that have been done, in report order.
export function testsDone(reports) {
  const m = new Map();
  for (const r of withNumbers(reports)) for (const x of r.data.results) m.set(x.test, { test: x.test, panel: x.panel });
  return [...m.values()].sort(resultOrder);
}
// Two dates side by side: [{ test, panel, a, b, change, flag }].
export function compareDates(ra, rb) {
  const names = [...new Map([...ra.results, ...rb.results].map((x) => [x.test, x])).values()].sort(resultOrder);
  return names.map((n) => {
    const a = ra.results.find((x) => x.test === n.test), b = rb.results.find((x) => x.test === n.test);
    const change = a && b && isNum(a.value) && isNum(b.value) ? Math.round((b.value - a.value) * 1000) / 1000 : null;
    return { test: n.test, panel: n.panel, a: a?.value ?? null, b: b?.value ?? null, change, flag: b ? flagOf(b) : '', unit: (b || a).unit };
  });
}

// ---------- reading a report (PDF text or a photo) ----------
// Names to look for, longest first so "Neutrophils (Absolute)" wins over "Neutrophils".
const NAMES = TESTS.flatMap((x) => [x.name, ...x.aliases].map((n) => ({ n, test: x }))).sort((a, b) => b.n.length - a.n.length);
const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').replace(/\s*\(\s*/g, '(').replace(/\s*\)/g, ')').trim();
const NAMES_N = NAMES.map((x) => ({ ...x, k: norm(x.n) }));
function nameAt(line) {
  const l = norm(line);
  for (const x of NAMES_N) {
    if (l.startsWith(x.k)) {
      const rest = l.slice(x.k.length);
      if (rest === '' || /^[\s:]/.test(rest) || /^[\d<>-]/.test(rest)) return { test: x.test, rest: line.trim().slice(approxLen(line.trim(), x.k)) };
    }
  }
  return null;
}
// Where the matched name ends in the original line (spacing may differ).
function approxLen(line, key) {
  let i = 0, k = 0;
  while (i < line.length && k < key.length) {
    const c = line[i].toLowerCase();
    if (c === key[k]) { i++; k++; } else if (/\s/.test(c)) i++; else if (/\s/.test(key[k])) k++; else break;
  }
  return i;
}
const RANGE_RE = /(-?\d+(?:\.\d+)?\s*-\s*-?\d+(?:\.\d+)?|[<>]=?\s*-?\d+(?:\.\d+)?|Not Estab\.?|N\/A)/i;

// Reads the rest of a line after the test name: value, flag, unit and range.
function readRest(rest) {
  let s = rest.replace(/^[\s:]+/, '').replace(/^0\d\s+/, ''); // Labcorp prints a lab code ("01") after the name
  const out = { value: '', reportFlag: '', unit: '', range: '' };
  const v = /^(-?\d[\d,]*(?:\.\d+)?|-?\.\d+|n\/a\*?|not done)\s*/i.exec(s);
  if (!v) return null;
  out.value = v[1]; s = s.slice(v[0].length);
  const f = /^(High|Low|H|L)\b\s*/i.exec(s);
  if (f) { out.reportFlag = f[1][0].toUpperCase(); s = s.slice(f[0].length); }
  const rr = /reference range:?\s*(.*)$/i.exec(s);
  if (rr) Object.assign(out, splitRange(rr[1]));
  else {
    // "x10E3/uL 3.4-10.8", or "3.4 - 10.8 x10E3/uL"; a previous result and its date may sit between.
    const m = s.match(new RegExp(RANGE_RE.source, 'ig'));
    if (m) { const last = m[m.length - 1]; out.range = tidyRange(last); const after = s.slice(s.lastIndexOf(last) + last.length).trim(); const before = s.slice(0, s.lastIndexOf(last)).trim(); out.unit = unitFrom(after) || unitFrom(before.split(/\s+/).pop() || ''); }
    else out.unit = unitFrom(s);
  }
  return out;
}
const tidyRange = (r) => r.replace(/\s*-\s*/, ' - ').replace(/^([<>]=?)\s*/, '$1 ').replace(/^Not Estab$/i, 'Not Estab.').trim();
const unitFrom = (s) => { const m = /^(x10E\d\/uL|[a-zA-Z%][\w/.%]*(?:\/[\w.]+)*)/.exec(String(s).trim().replace(/^x*x10E/i, 'x10E')); return m && !/^(H|L|High|Low|Final)$/i.test(m[1]) ? m[1] : ''; };
function splitRange(text) {
  const s = String(text).trim();
  const m = RANGE_RE.exec(s);
  if (!m) return { range: '', unit: '' };
  return { range: tidyRange(m[1]), unit: unitFrom(s.slice(m.index + m[1].length)) };
}

// parseReport(text) → { collected: 'YYYY-MM-DD' | null, results: [...] } with each result's
// `check` hint. Unknown tests are left for her to add by hand.
export function parseReport(text, { photo = false } = {}) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const found = new Map();
  for (let i = 0; i < lines.length; i++) {
    const hit = nameAt(lines[i]);
    if (!hit || found.has(hit.test.name)) continue;
    // The value and range may be on the same line, or (like the portal's viewer) on the next ones.
    let rest = hit.rest;
    if (!/\d|n\/a|not done/i.test(rest)) {
      const next = [lines[i + 1] || '', lines[i + 2] || ''];
      if (nameAt(next[0])) continue;
      rest = next[0] + (/reference range/i.test(next[1]) ? ' ' + next[1] : '');
    } else if (!/reference range|\d\s*-\s*\d|[<>]\s*\d|not estab/i.test(rest) && /reference range/i.test(lines[i + 1] || '')) rest += ' ' + lines[i + 1];
    const r = readRest(rest);
    if (!r) continue;
    const res = cleanResult({ test: hit.test.name, value: r.value, unit: r.unit || hit.test.unit, range: r.range, reportFlag: r.reportFlag });
    if (res) found.set(res.test, { ...res, check: checkThis(res, { photo }) });
  }
  return { collected: collectedDate(lines.join('\n')), results: [...found.values()].sort(resultOrder) };
}
export function collectedDate(text) {
  const m = /(?:date\s+)?collected:?\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i.exec(text);
  if (!m) return null;
  return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

// Re-reading a kept report (Session 1 step 5). The draft remembers the kept report's own file
// (`kept`). Choosing a different file removes only a file this draft added, never the kept
// one, so Cancel leaves the report as it was; the kept file goes once the new one is saved.
export const fileToRemoveOnSwap = (draft) => (draft?.file && draft.file.id !== draft.kept ? draft.file.id : null);
export const fileToRemoveOnSave = (draft) => (draft?.kept && draft.file?.id !== draft.kept ? draft.kept : null);
