// Session 4 of the review fixes: the screens are split into one file per section under
// public/js/screens/, tied together by the router in public/js/app.js. These tests load the real
// section files (with the in-memory database stand-in) and check how they fit together, so a
// screen, a tap or a section's information can't be left out by accident.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FakeDexie } from './fake-dexie.js';

globalThis.Dexie = FakeDexie;
globalThis.document ||= { getElementById: () => null }; // the screens file draws into #app; none here

const dir = new URL('../public/js/screens/', import.meta.url);
const names = readdirSync(dir).filter((f) => f.endsWith('.js'));
const src = Object.fromEntries(names.map((f) => [f, readFileSync(new URL(f, dir), 'utf8')]));
const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
const all = Object.values(src).join('\n');
const mods = Object.fromEntries(await Promise.all(names.map(async (f) => [f, await import(new URL(f, dir))])));
const sections = Object.entries(mods).filter(([, m]) => m.section).map(([f, m]) => ({ file: f, ...m.section }));
const screens = Object.assign({}, ...sections.map((s) => s.screens));
const taps = Object.assign({}, ...sections.map((s) => s.taps || {}));
const edits = new Set(sections.flatMap((s) => s.edits || []));
// The cases of each section's `act` (its taps that aren't in `taps`).
// One line can name several cases, and an empty case runs on into the next one's code.
function cases(text) {
  const out = []; let waiting = [];
  for (const m of text.matchAll(/^    ((?:case '\w+':\s*)+)([\s\S]*?)(?=^    case '|^    default:|^ {0,2}\}\n)/gm)) {
    const names = [...waiting, ...[...m[1].matchAll(/case '(\w+)'/g)].map((x) => x[1])];
    if (!m[2].trim()) { waiting = names; continue; }
    waiting = [];
    for (const name of names) out.push({ name, body: m[2] });
  }
  return out;
}

test('the router lists every section file, in the order their information loads', () => {
  const list = /const sections = \[([^\]]+)\]/.exec(app);
  assert.ok(list, 'app.js has one list of sections');
  const listed = list[1].split(',').map((x) => x.trim());
  for (const s of sections) assert.ok(listed.includes(s.file.replace('.js', '')), `${s.file} is in the router's list`);
  for (const s of sections) assert.match(app, new RegExp(`import \\{ section as ${s.file.replace('.js', '')} \\} from './screens/${s.file}'`));
  // Settings load first: every other section reads them.
  assert.equal(listed.filter((n) => sections.find((s) => s.file === n + '.js')?.load)[0], 'settings');
});

test('every section loads its information at unlock and again after a sync (Session 1 step 1)', () => {
  // Every loader of her information is some section's `load` (all but the helper's Her phones,
  // which asks the server, and loadAll itself).
  const loaders = [...all.matchAll(/^(?:export )?async function (load[A-Z]\w*)\(\)/gm)].map((m) => m[1]).filter((n) => n !== 'loadHerPhones' && n !== 'loadAll');
  const loads = sections.filter((s) => s.load).map((s) => s.load.toString()).join('\n');
  for (const name of loaders) assert.match(loads, new RegExp(`\\b${name}\\b`), `${name} runs in a section's load`);
  for (const f of ['settings.js', 'work.js', 'calendar.js', 'contacts.js', 'health.js', 'money.js', 'tithes.js', 'records.js', 'food.js']) {
    assert.equal(typeof sections.find((s) => s.file === f)?.load, 'function', `${f} has a load`);
  }
  const body = (fn) => { const i = all.indexOf(fn); return all.slice(i, all.indexOf('\n}\n', i)); };
  assert.match(all, /export const loadAll = \(\) => store\.reload\(async \(\) => \{[^}]*for \(const s of router\.sections\) if \(s\.load\) await s\.load\(\);/);
  assert.match(body('async function afterUnlock'), /await loadAll\(\)/);
  assert.match(body('async function syncOnce'), /if \(pulled\) await loadAll\(\)/);
  const called = [...body('async function syncOnce').matchAll(/\b(load[A-Z]\w*)\(/g)].map((m) => m[1]);
  assert.deepEqual(called, ['loadAll'], 'no hand-kept list of some sections');
});

test('every screen she can be sent to is drawn by a section, and lights one bottom tab', () => {
  const sent = new Set([
    ...[...all.matchAll(/screen: '(\w+)'/g)].map((m) => m[1]),
    ...[...all.matchAll(/data-to="(\w+)"/g)].map((m) => m[1]),
    ...[...all.matchAll(/back(?:To)?: '(\w+)'/g)].map((m) => m[1]),
  ]);
  for (const name of sent) assert.ok(screens[name], `screen ${name} is drawn by a section`);
  for (const [name, s] of Object.entries(screens)) {
    assert.equal(typeof s.draw, 'function', name);
    if (typeof s.tab === 'string') assert.ok(['today', 'calendar', 'add', 'health', 'more'].includes(s.tab), `${name}: ${s.tab}`);
  }
  // No screen is drawn by two sections.
  const seen = {};
  for (const s of sections) for (const name of Object.keys(s.screens)) { assert.ok(!seen[name], `${name} is in ${seen[name]} and ${s.file}`); seen[name] = s.file; }
});

test('every button has a tap that handles it, and no tap is handled twice', () => {
  const ROUTER = ['go', 'print', 'noop', 'soon'];
  const handled = new Set([...ROUTER, ...Object.keys(taps)]);
  const owner = {};
  for (const s of sections) {
    for (const k of Object.keys(s.taps || {})) { assert.ok(!owner[k], `${k}: ${owner[k]} and ${s.file}`); owner[k] = s.file; }
    for (const { name } of cases(src[s.file])) {
      assert.ok(!owner[name] || owner[name] === s.file, `${name}: ${owner[name]} and ${s.file}`);
      owner[name] = s.file; handled.add(name);
    }
    for (const m of src[s.file].matchAll(/act === '(\w+)'/g)) handled.add(m[1]);
  }
  for (const k of ROUTER) assert.ok(!owner[k], `${k} is the router's`);
  // Boxes and lists answered as she types or picks (app.js's input and change listeners).
  for (const m of app.matchAll(/\[data-act="(\w+)"\]/g)) handled.add(m[1]);
  const buttons = new Set([...all.matchAll(/data-act="(\w+)"/g)].map((m) => m[1]));
  for (const name of buttons) assert.ok(handled.has(name), `data-act="${name}" has a tap`);
});

// A helper's phone that's only looking (Fix 7) can't change her information. The router turns
// away every tap in a section's `edits`; this checks the lists are complete.
test("every tap that changes her information is turned away on a helper's phone that's only looking", () => {
  const WRITES = /store\.(put|remove|saveSettings|removeFile)\(|\b(save|put|delete|mark|pay|remove)[A-Z]\w*\(/;
  // Taps that write something but are fine without the check, and why.
  const ALLOWED = {
    undo: 'puts back what a tap on this phone just changed',
    payLater: 'shares its code with paySave (checked); Later saves nothing',
    rPhoto: 'only on a recipe form, opened by a checked tap', rCancel: 'removes the photos of an unsaved recipe form',
    labAttach: 'only on the lab results form, opened by a checked tap', labSrc: 'the same, picking the photo or PDF to read',
    expCancel: 'removes the photo of an unsaved expense form',
    titheYearOk: 'remembers she saw the new tithe year note',
    addFingerprint: "this phone's own unlock, not her information",
    removeDevice: 'her phones (Settings → Phones and tablets): asks first, on her own phone',
    removeSheetGo: 'her phones: needs her recovery sheet',
  };
  const missing = [];
  for (const s of sections) {
    for (const [k, fn] of Object.entries(s.taps || {})) if (WRITES.test(fn.toString()) && !edits.has(k) && !ALLOWED[k]) missing.push(`${s.file} ${k}`);
    for (const { name, body } of cases(src[s.file])) if (WRITES.test(body) && !edits.has(name) && !ALLOWED[name]) missing.push(`${s.file} ${name}`);
  }
  assert.deepEqual(missing, []);
  for (const name of ['labDelete', 'labDeleteAll', 'labDeleteFile', 'labSave', 'labSaveKeep', 'setTz', 'buffer', 'locate', 'paySave', 'billSave', 'saveEvent', 'gAdd']) assert.ok(edits.has(name), name);
  // The router checks before any section sees the tap; the sections keep no lists of their own.
  assert.match(app, /if \(edits\.has\(act\) && !canEdit\(\)\) return toast\(VIEW_ONLY\);\n\s+if \(taps\[act\]\)/);
  assert.doesNotMatch(all, /_EDITS|MUTATING|_SCREENS = /);
});

test('the deposit rows on the pay schedule never catch a tap meant for Today', () => {
  // It used to take any tap starting with "dep" while a pay schedule draft was open, so
  // "Did it come in?" (depositCame) on Today did nothing after leaving the pay schedule unsaved.
  for (const k of ['depSplit', 'depAdd', 'depRemove', 'depWhen', 'depKind']) assert.equal(typeof taps[k], 'function', k);
  assert.equal(taps.depositCame, undefined);
  assert.doesNotMatch(app + all, /startsWith\('dep'\)/);
});

test('code that runs as the page opens is only in app.js', () => {
  for (const [f, text] of Object.entries(src)) {
    const top = text.split('\n').filter((l) => /^(window|document|root|setInterval|setTimeout|start)\b[.(]/.test(l));
    assert.deepEqual(top, [], `${f} runs code as it loads`);
  }
  assert.match(app, /^start\(\);$/m);
  assert.match(app, /document\.addEventListener\('visibilitychange'/);
});
