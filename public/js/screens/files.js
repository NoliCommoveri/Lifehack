// Photos and PDFs: picked, shrunk, locked, sent, opened and read.
// Part of the screens (public/js/app.js is the router).
import * as store from '../core/store.js';
import { API_URL } from '../config.js';
import { icon } from '../icons.js';
import { esc, render, set, st, toast } from './ui.js';
import { logProblem } from './settings.js';
import { withMenu } from './ui.js';
// ---- files: a photo or a PDF, locked on the phone, sent when it can (Wi-Fi only by default) ----
export function pickFile(accept, capture) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept;
    if (capture) input.setAttribute('capture', 'environment');
    input.addEventListener('change', () => resolve(input.files?.[0] || null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}
// Photos are shrunk to about 1,600 px before locking (Fix 4), so one is a few hundred KB; Feast
// journal photos to 1,200 px (0.62.0), about 150 KB.
export async function shrinkPhoto(file, max = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close?.();
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.72));
  return new Uint8Array(await blob.arrayBuffer());
}
const MAX_PDF = 10 * 1024 * 1024;
// Asks for a photo (camera or gallery) or a PDF, locks it, and returns { id, kind } or null.
// kind: 'camera' opens the camera; 'pdf' a PDF; anything else lets her pick (the camera or her gallery).
export async function addFile(kind, max = 1600) {
  const file = await pickFile(kind === 'pdf' ? 'application/pdf' : 'image/*', kind === 'camera');
  if (!file) return null;
  if (kind === 'pdf' || file.type === 'application/pdf') {
    if (file.size > MAX_PDF) { toast('That PDF is too big to keep (over 10 MB).'); return null; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { id: await store.putFile(bytes), kind: 'pdf', bytes };
  }
  const bytes = await shrinkPhoto(file, max);
  return { id: await store.putFile(bytes), kind: 'photo', bytes, original: file };
}
export async function sendFilesNow(token) {
  const wifiOnly = st.settings?.photosWifiOnly !== false;
  if (wifiOnly && navigator.connection?.type === 'cellular') return;
  try { await store.sendFiles(API_URL, token, { helperEdit: st.helper }); }
  catch (e) { if (!/^Failed to fetch|NetworkError|Load failed/.test(e.message)) logProblem('Photos: ' + e.message); }
}
export async function openFile(file, back, title = '') {
  if (!file) return;
  st.fileView = { ...file, back, title, url: null, pages: null, error: '' };
  set({ screen: 'fileView' });
  try {
    const bytes = await store.getFile(file.id, API_URL, await store.getMeta('token'));
    if (!bytes) { st.fileView.error = "This one hasn't reached this phone yet. Try again on Wi-Fi."; return render(); }
    st.fileView.bytes = bytes; // for Share; gone when Lifehack locks, with the rest of st
    if (file.kind === 'pdf') { st.fileView.pages = await pdfPages(bytes); }
    else st.fileView.url = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
  } catch (e) { st.fileView.error = 'This one can’t be opened: ' + e.message; }
  if (st.screen === 'fileView') render();
}
let pdfjsLib = null;
async function pdfLib() {
  if (!pdfjsLib) {
    pdfjsLib = await import('/vendor/pdfjs/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
  }
  return pdfjsLib;
}
// Each page drawn to a picture, so any phone can show it without a PDF viewer.
async function pdfPages(bytes) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, 20); i++) {
    const page = await doc.getPage(i), vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    out.push(canvas.toDataURL('image/png'));
  }
  return out;
}
// The text of a PDF, line by line (pieces on the same line joined left to right).
export async function pdfText(bytes) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const lines = [];
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    const { items } = await (await doc.getPage(i)).getTextContent();
    const rows = new Map();
    for (const it of items) { if (!it.str.trim()) continue; const y = Math.round(it.transform[5] / 3); (rows.get(y) || rows.set(y, []).get(y)).push(it); }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) lines.push(rows.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((x) => x.str).join(' '));
  }
  return lines.join('\n');
}
// Her recovery sheet saved in this phone's files (Jen, Dec 1): a PDF saved from Print, or a
// picture of it. Reads the QR code with Chrome's BarcodeDetector; a PDF's own letters and numbers
// are the fallback. Resolves with what the sheet holds; nothing leaves the phone.
export async function sheetInFile(file) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
  const detector = 'BarcodeDetector' in globalThis ? new globalThis.BarcodeDetector({ formats: ['qr_code'] }) : null;
  const qr = async (pic) => { try { return (await detector.detect(pic)).find((h) => h.rawValue)?.rawValue || ''; } catch { return ''; } };
  if (!isPdf) {
    if (!detector) throw new Error('NO_QR');
    const hit = await qr(await createImageBitmap(file));
    if (hit) return hit;
    throw new Error('NO_QR');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (detector) {
    const lib = await pdfLib();
    const doc = await lib.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
    for (let i = 1; i <= Math.min(doc.numPages, 3); i++) {
      const page = await doc.getPage(i), vp = page.getViewport({ scale: 3 });
      const canvas = document.createElement('canvas');
      canvas.width = vp.width; canvas.height = vp.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
      const hit = await qr(canvas);
      if (hit) return hit;
    }
  }
  const words = (await pdfText(bytes)).toUpperCase().match(/\b[0-9A-Z]{4}\b/g) || [];
  for (let i = 0; i + 13 <= words.length; i++) {
    const t = words.slice(i, i + 13).join(' ');
    if (/^([0-9A-HJKMNP-TV-Z]{4} ){12}[0-9A-HJKMNP-TV-Z]{4}$/.test(t)) return t;
  }
  throw new Error('NO_QR');
}
// Reads a photo's words on the phone (tesseract.js, loaded only now).
export async function photoText(blob) {
  const mod = await import('/vendor/tesseract/tesseract.esm.min.js'), createWorker = mod.createWorker || mod.default.createWorker;
  const worker = await createWorker('eng', 1, { workerPath: '/vendor/tesseract/worker.min.js', corePath: '/vendor/tesseract', langPath: '/vendor/tesseract', gzip: false, workerBlobURL: false, cacheMethod: 'none' });
  try { return (await worker.recognize(blob)).data.text; } finally { await worker.terminate(); }
}
// Share a report or photo (Jen, Dec 1, as the prototype): the phone's own share sheet, so she
// picks who gets it (email, Messages, Drive). Only where the phone can share files.
const shareFileOf = (f) => (f?.bytes ? new File([f.bytes], `${(f.title || 'Lifehack').replace(/[^\w .,-]+/g, '').trim() || 'Lifehack'}.${f.kind === 'pdf' ? 'pdf' : 'jpg'}`, { type: f.kind === 'pdf' ? 'application/pdf' : 'image/jpeg' }) : null);
const canShareFile = (f) => { try { const x = shareFileOf(f); return !!x && !!navigator.canShare?.({ files: [x] }); } catch { return false; } };
export function fileViewHtml() {
  const f = st.fileView;
  const body = f.error ? `<section class="card"><p class="bad" style="margin:0">${esc(f.error)}</p></section>`
    : f.url ? `<img class="docimg" src="${esc(f.url)}" alt="${esc(f.title || 'Photo')}">`
    : f.pages ? f.pages.map((src, i) => `<img class="docimg" src="${src}" alt="Page ${i + 1}">`).join('')
    : '<section class="card"><p class="muted" style="margin:0">Opening…</p></section>';
  return `<main class="screen">${f.title ? `<p class="muted small" style="margin:0">${esc(f.title)}${f.pages ? ` · ${f.pages.length} page${f.pages.length === 1 ? '' : 's'}` : ''}. Pinch to zoom.</p>` : ''}${body}
    ${f.url || f.pages ? `<div class="row noprint"><button class="btn2" data-act="print">Print</button>${canShareFile(f) ? '<button class="btn2" data-act="fileShare">Share</button>' : ''}</div>` : ''}</main>`;
}
export const fileBtn = (file, back, title, label = 'View it') => file ? `<button class="btn2 linkbtn" data-act="fileOpen" data-id="${esc(file.id)}" data-k="${esc(file.kind)}" data-back="${esc(back)}" data-title="${esc(title)}">${icon(file.kind === 'pdf' ? 'list' : 'camera', 22)}<span>${esc(label)}</span></button>` : '';

export const section = {
  taps: {
    fileShare: async () => {
      const x = shareFileOf(st.fileView);
      if (!x) return;
      try { await navigator.share({ files: [x], title: st.fileView.title || 'From Lifehack' }); }
      catch (e) { if (e?.name !== 'AbortError') toast('This phone couldn’t share it. Try Print, then Save as PDF.'); }
    },
  },
  screens: {
    fileView: { tab: () => ({ health: 'health', event: 'calendar', spending: 'more', recipe: 'more' })[st.fileView?.back] ?? null, draw: () => withMenu(st.fileView?.kind === 'pdf' ? 'Report' : 'Photo', 'list', fileViewHtml(), st.fileView?.back || 'today') },
  },
};
