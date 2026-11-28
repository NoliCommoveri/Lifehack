import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as labs from '../public/js/core/labs.js';

// Sample numbers only (never her real results), laid out the two ways her reports come.
const PORTAL = `Laboratory Report.pdf
WBC
5.8
Reference range: 3.4 - 10.8 x10E3/uL
Neutrophils
61
Reference range: Not Estab. %
Neutrophils (Absolute)
3.5
Reference range: 1.4 - 7.0 x10E3/uL
NRBC
n/a*
Reference range: N/A
Collected 03/02/2026 9:05 AM
Calcium
10.4 H
Reference range: 8.7 - 10.2 mg/dL
HDL Cholesterol
55
Reference range: > 39 mg/dL
eGFR
83
Reference range: >59 mL/min/1.73
BUN/Creatinine Ratio
18
Reference range: 9 - 23`;
const LABCORP = `Test Current Result and Flag Previous Result and Date Units Reference Interval
WBC 01 5.8 6.1 03/02/2025 x10E3/uL 3.4-10.8
Hemoglobin 01 13.6 g/dL 11.1-15.9
Alkaline Phosphatase 01 47 Low 52 03/02/2025 IU/L 49-135
Hemoglobin A1c 01 6.1 High % 4.8-5.6
Date Collected: 03/02/2026`;

test('ranges are read as printed, and High or Low comes only from them', () => {
  assert.deepEqual(labs.parseRange('3.4 - 10.8'), { lo: 3.4, hi: 10.8 });
  assert.deepEqual(labs.parseRange('> 39'), { lo: 39, loStrict: true });
  assert.deepEqual(labs.parseRange('<5.7'), { hi: 5.7, hiStrict: true });
  assert.equal(labs.parseRange('Not Estab.'), null);
  assert.equal(labs.parseRange('N/A'), null);
  const r = (value, range) => labs.flagOf({ value, range });
  assert.equal(r(10.4, '8.7 - 10.2'), 'High');
  assert.equal(r(10.2, '8.7 - 10.2'), '');
  assert.equal(r(47, '49 - 135'), 'Low');
  assert.equal(r(39, '> 39'), 'Low');
  assert.equal(r(40, '> 39'), '');
  assert.equal(r(66, 'Not Estab.'), ''); // no range on the report: never marked
  assert.equal(r('n/a*', '0 - 1'), '');
  assert.equal(labs.parseValue('1,234'), 1234);
  assert.equal(labs.parseValue('n/a*'), 'n/a*');
});

test('reading the portal’s report: values, ranges, units, the report’s H, and the collected date', () => {
  const out = labs.parseReport(PORTAL);
  assert.equal(out.collected, '2026-03-02');
  const by = Object.fromEntries(out.results.map((x) => [x.test, x]));
  assert.deepEqual([by.WBC.value, by.WBC.range, by.WBC.unit], [5.8, '3.4 - 10.8', 'x10E3/uL']);
  assert.equal(by.Neutrophils.range, 'Not Estab.');
  assert.equal(by['Neutrophils (Absolute)'].value, 3.5); // not mixed up with Neutrophils
  assert.equal(by.NRBC.value, 'n/a*');
  assert.deepEqual([by.Calcium.value, by.Calcium.reportFlag, labs.flagOf(by.Calcium)], [10.4, 'H', 'High']);
  assert.equal(by['HDL Cholesterol'].range, '> 39');
  assert.equal(by.eGFR.range, '> 59');
  assert.equal(by['BUN/Creatinine Ratio'].range, '9 - 23');
  assert.equal(by.WBC.panel, 'CBC with differential');
  assert.equal(by.Calcium.panel, 'Comp. metabolic panel (14)');
  // Panels in the lab's order.
  assert.deepEqual([...new Set(out.results.map((x) => x.panel))], ['CBC with differential', 'Comp. metabolic panel (14)', 'Lipid panel with LDL/HDL ratio']);
});

test('reading a lab’s printed table: the current result, not the previous one', () => {
  const out = labs.parseReport(LABCORP);
  assert.equal(out.collected, '2026-03-02');
  const by = Object.fromEntries(out.results.map((x) => [x.test, x]));
  assert.deepEqual([by.WBC.value, by.WBC.unit, by.WBC.range], [5.8, 'x10E3/uL', '3.4 - 10.8']);
  assert.deepEqual([by['Alkaline Phosphatase'].value, by['Alkaline Phosphatase'].reportFlag], [47, 'L']);
  assert.deepEqual([by['Hemoglobin A1c'].value, by['Hemoglobin A1c'].reportFlag], [6.1, 'H']);
  assert.equal(by.Hemoglobin.value, 13.6); // not taken for "Hemoglobin A1c"
});

test('Check this one: a misread number, or a mismatch with the report’s H or L', () => {
  assert.match(labs.checkThis({ test: 'Triglycerides', value: 13900, range: '0 - 149' }), /unusual/);
  assert.equal(labs.checkThis({ test: 'Triglycerides', value: 139, range: '0 - 149' }), '');
  assert.match(labs.checkThis({ test: 'Calcium', value: 9.4, range: '8.7 - 10.2', reportFlag: 'H' }), /report says High/i);
  assert.match(labs.checkThis({ test: 'WBC', value: 'S.8', range: '3.4 - 10.8' }), /isn’t a number/);
  assert.equal(labs.checkThis({ test: 'NRBC', value: 'n/a*', range: 'N/A' }), '');
});

test('saving a report, history across dates, and comparing', () => {
  const today = '2026-11-28';
  assert.ok(labs.cleanReport({ date: '2026-12-01', results: [{ test: 'WBC', value: '5' }] }, today).error);
  assert.ok(labs.cleanReport({ date: '2026-11-19', results: [] }, today).error);
  assert.equal(labs.cleanReport({ date: '2026-11-19', results: [], file: { id: 'f1', kind: 'pdf' } }, today).report.file.kind, 'pdf');
  const a = labs.cleanReport({ date: '2026-03-02', results: [{ test: 'WBC', value: '5.8', range: '3.4 - 10.8' }, { test: 'Calcium', value: '9.6', range: '8.7 - 10.2' }] }, today).report;
  const b = labs.cleanReport({ date: '2026-11-19', results: [{ test: 'Calcium', value: '10.4', range: '8.7 - 10.2' }, { test: 'WBC', value: '6.2', range: '3.4 - 10.8' }, { test: 'CA 27.29', value: '20', unit: 'U/mL', range: '0.0 - 38.6' }] }, today).report;
  assert.deepEqual(b.results.map((x) => x.test), ['WBC', 'Calcium', 'CA 27.29']); // in the lab's order
  const reports = [{ id: 'b', data: b }, { id: 'a', data: a }, { id: 'k', data: { date: '2026-05-01', results: [], file: { id: 'f', kind: 'photo' } } }];
  assert.deepEqual(labs.series(reports, 'Calcium').map((p) => [p.date, p.value, p.flag]), [['2026-03-02', 9.6, ''], ['2026-11-19', 10.4, 'High']]);
  assert.equal(labs.lastKnown(reports)['CA 27.29'].range, '0.0 - 38.6');
  const cmp = labs.compareDates(a, b);
  assert.deepEqual(cmp.find((x) => x.test === 'Calcium'), { test: 'Calcium', panel: 'Comp. metabolic panel (14)', a: 9.6, b: 10.4, change: 0.8, flag: 'High', unit: 'mg/dL' });
  assert.equal(cmp.find((x) => x.test === 'CA 27.29').a, null);
  assert.deepEqual(labs.testsDone(reports).map((x) => x.test), ['WBC', 'Calcium', 'CA 27.29']);
});

test('reading a photo: dropped decimal points and missing ranges ask for a look', () => {
  const OCR = `Date Collected: 03/02/2026
WBC 01 58 X10E3/uL 3.4-10.8
Hemoglobin Alc 01 6.1 High % 4.85.6
Glucose 01 96 mg/dL 70-99`;
  const out = labs.parseReport(OCR, { photo: true });
  const by = Object.fromEntries(out.results.map((x) => [x.test, x]));
  assert.match(by.WBC.check, /unusual/); // 58 read for 5.8
  assert.equal(by['Hemoglobin A1c'].value, 6.1); // "Alc" read for "A1c"
  assert.ok(by['Hemoglobin A1c'].check); // its range couldn't be read
  assert.equal(by.Glucose.check, '');
  // The same text from a PDF trusts the text.
  assert.equal(labs.parseReport('WBC 01 5.8 x10E3/uL 3.4-10.8').results[0].check, '');
});

test('finding a test as she types: names, other names and plain words, hers first', () => {
  const names = (q, own) => labs.searchTests(q, own).map((t) => t.name);
  assert.deepEqual(names(''), []);
  assert.equal(names('a1')[0], 'Hemoglobin A1c');
  assert.ok(names('kidney').includes('Creatinine'));
  assert.ok(names('thyroid').includes('TSH'));
  assert.ok(names('hemo').includes('Hemoglobin'));
  assert.deepEqual(names('ca').slice(0, 4), ['Carbon Dioxide, Total', 'Calcium', 'CA 27.29', 'CA 15-3']); // ones starting with it, in the lab's order
  assert.equal(names('ca', ['Calcium'])[0], 'Calcium'); // one she has had comes first
  assert.deepEqual(names('eye pressure', ['Eye pressure, right']), ['Eye pressure, right']); // her own test not in the list
  assert.ok(names('iron sat').includes('Iron Saturation')); // every word counts
  assert.ok(labs.searchTests('e').length <= 8);
});
