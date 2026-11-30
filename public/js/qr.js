// QR codes: drawn with the vendored qrcode-generator (public/vendor/qrcode.js, MIT),
// read with Chrome's built-in BarcodeDetector and the camera. Nothing leaves the phone.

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
// Whether this phone's camera can read book and product barcodes (Chrome on her Samsung can;
// Safari on an iPhone can't, so My Collection's Scan opens the typing box there).
export async function canScanBarcodes() {
  if (!canScan()) return false;
  try { const f = await globalThis.BarcodeDetector.getSupportedFormats(); return f.includes('ean_13'); } catch { return false; }
}

// Opens the back camera full screen until a QR code is seen. Resolves with its text,
// or null if she taps Cancel.
export async function scanQr(prompt = 'Point the camera at the QR code.', formats = ['qr_code']) {
  const detector = new globalThis.BarcodeDetector({ formats });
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
