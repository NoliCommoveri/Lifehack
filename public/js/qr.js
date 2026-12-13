// QR codes: drawn with the vendored qrcode-generator (public/vendor/qrcode.js, MIT),
// read with the camera and Chrome's built-in BarcodeDetector, or the reader Lifehack carries
// (vendor/zxing) on a phone without one. Nothing leaves the phone.

// A QR code as inline SVG. Dark squares on white, with the quiet border scanners need.
export function qrSvg(text, label = 'QR code') {
  const qr = globalThis.qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), m = 4, size = n + m * 2;
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

export const canScan = () => 'BarcodeDetector' in globalThis && !!navigator.mediaDevices?.getUserMedia;

// Book and product barcodes (My Collection, session 5): ISBN-13 is an EAN-13.
export const BARCODES = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
// Whether this phone's camera can read book and product barcodes. Any phone with a camera can:
// one without Chrome's own barcode reader (her Samsung, Jen, Dec 2: Scan only showed the typing
// box) uses the reader Lifehack carries (vendor/zxing), loaded the first time she taps Scan.
export async function canScanBarcodes() {
  return !!navigator.mediaDevices?.getUserMedia;
}
// The phone's own barcode reader when it reads these formats, or else Lifehack's own.
let carried = null;
export async function barcodeReader(formats) {
  if ('BarcodeDetector' in globalThis) {
    try { const f = await globalThis.BarcodeDetector.getSupportedFormats(); if (formats.every((x) => f.includes(x))) return new globalThis.BarcodeDetector({ formats }); } catch { /* use Lifehack's own */ }
  }
  carried ||= import(new URL('../vendor/zxing/barcode-detector.js', import.meta.url).href).then((m) => {
    const wasm = new URL('../vendor/zxing/zxing_reader.wasm', import.meta.url).href;
    m.setZXingModuleOverrides({ locateFile: (path, prefix) => (path.endsWith('.wasm') ? wasm : prefix + path) });
    return m;
  });
  // A failed load (no signal) is tried again on the next tap, not remembered.
  // The reader is loaded now, so a failure shows here and not as a camera that never reads.
  const m = await carried.catch((e) => { carried = null; throw e; });
  const d = new m.BarcodeDetector({ formats });
  try { await m.prepareZXingModule({ fireImmediately: true }); } catch (e) { try { m.purgeZXingModule(); } catch { /* nothing loaded */ } throw e; }
  return d;
}

// Opens the back camera full screen until a code is seen. Resolves with its text, or null if
// she taps Cancel. The camera opens first, straight away; the reader (up to 1 MB the first time,
// on a phone without Chrome's own) loads while she points it (Jen, Dec 13: on her Samsung, Scan
// showed nothing at all). If it can't, it throws an Error whose .why says what went wrong:
// 'blocked' (camera not allowed), 'nocam', 'busy' (another app has it), 'reader' or 'other'.
export async function scanQr(prompt = 'Point the camera at the QR code.', formats = ['qr_code']) {
  const fail = (why, e) => Object.assign(new Error(e?.message || why), { why });
  if (!navigator.mediaDevices?.getUserMedia) throw fail('nocam');
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  } catch (e) {
    const n = e?.name || '';
    throw fail(n === 'NotAllowedError' || n === 'SecurityError' ? 'blocked' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nocam' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'other', e);
  }
  const box = document.createElement('div');
  box.className = 'scanner';
  box.innerHTML = `<video playsinline muted autoplay></video><p>Getting the camera ready…</p><button class="btn2">Cancel</button>`;
  document.body.appendChild(box);
  const video = box.querySelector('video');
  video.srcObject = stream;
  video.play().catch(() => {});
  let done = false, resolveIt;
  const result = new Promise((r) => { resolveIt = r; });
  const finish = (v) => {
    if (done) return;
    done = true;
    stream.getTracks().forEach((t) => t.stop());
    box.remove();
    resolveIt(v);
  };
  box.querySelector('button').addEventListener('click', () => finish(null));
  let detector;
  try { detector = await barcodeReader(formats); } catch (e) {
    if (done) return result;
    finish(null);
    throw fail('reader', e);
  }
  if (done) return result;
  box.querySelector('p').textContent = prompt;
  const look = async () => {
    if (done) return;
    try {
      const found = await detector.detect(video);
      if (found.length) return finish(found[0].rawValue);
    } catch { /* the camera may not be ready yet */ }
    setTimeout(look, 250);
  };
  look();
  return result;
}
