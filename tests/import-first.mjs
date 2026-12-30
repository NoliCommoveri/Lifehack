// Loads one file on its own, before any other, as a page that started there would
// (tests/review-phase2.test.js, P02-006). Run as a worker thread: workerData is the file.
import { workerData, parentPort } from 'node:worker_threads';
import { FakeDexie } from './fake-dexie.js';

const el = { addEventListener() {} };
Object.assign(globalThis, { Dexie: FakeDexie, window: { addEventListener() {}, scrollTo() {} },
  document: { getElementById: () => el, querySelectorAll: () => [], addEventListener() {}, activeElement: null } });
let error = '';
try { await import(workerData); } catch (e) { error = e.message; }
parentPort.postMessage(error);
process.exit(0);
