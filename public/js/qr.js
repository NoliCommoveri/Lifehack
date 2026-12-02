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
  return new (await carried).BarcodeDetector({ formats });
}

// Opens the back camera full screen until a QR code is seen. Resolves with its text,
// or null if she taps Cancel.
export async function scanQr(prompt = 'Point the camera at the QR code.', formats = ['qr_code']) {
  const detector = await barcodeReader(formats);
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  const box = document.createElement('div');
  box.className = 'scanner';
  box.innerHTML = `<video playsinline muted></video><p>${prompt}</p><button class="btn2">Cancel</button>`;
  document.body.appendChild(box);
  const video = box.querySelector('video');
  video.srcObject = stream;
  await video.play().catch(() => {});
  return new Promise((resolve) => {
    let done = false;
    const finish = (v) => {
      if (done) return;
      done = true;
      stream.getTracks().forEach((t) => t.stop());
      box.remove();
      resolve(v);
    };
    box.querySelector('button').addEventListener('click', () => finish(null));
    const look = async () => {
      if (done) return;
      try {
        const found = await detector.detect(video);
        if (found.length) return finish(found[0].rawValue);
      } catch { /* the camera may not be ready yet */ }
      setTimeout(look, 250);
    };
    look();
  });
}
