Vendored libraries, served from this site (no outside CDN). Exact versions:
- dexie.min.js: Dexie (IndexedDB), see DEXIE-LICENSE.txt
- qrcode.js: QR codes, see QRCODE-LICENSE.txt
- pdfjs/: pdfjs-dist 4.10.38 (Mozilla, Apache-2.0). Shows kept PDF reports and reads their text on the phone.
- zxing/: barcode-detector 3.2.5 (MIT, its es/ponyfill.js as barcode-detector.js, and es/zxing-exported.js) and the
  zxing-wasm 3.1.8 reader (zxing_reader.wasm, MIT; ZXing-C++ is Apache-2.0). Reads book and product
  barcodes with the camera on phones without Chrome's own barcode reader. Loaded only when she taps Scan.
- tesseract/: tesseract.js 5.1.1 and tesseract.js-core 5.1.1 (Apache-2.0), with English data from
  @tesseract.js-data/eng 4.0.0_best_int (uncompressed). Reads the numbers from a photo of a lab report,
  on the phone. Loaded only when she taps "Read them from a photo".
