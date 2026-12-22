// Copies the text recogniser and its language data next to the app (public/ocr/), so that
// reading a frame never contacts another host. Runs before `dev` and `build`.
import { copyFileSync, mkdirSync } from 'node:fs';
const out = new URL('../public/ocr/', import.meta.url);
const from = (p) => new URL(`../node_modules/${p}`, import.meta.url);
mkdirSync(out, { recursive: true });
const files = [
  ['tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ...['', '-simd', '-relaxedsimd'].map((v) => [`tesseract.js-core/tesseract-core${v}-lstm.wasm.js`, `tesseract-core${v}-lstm.wasm.js`]),
  ['@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'spa.traineddata.gz'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
];
for (const [src, name] of files) copyFileSync(from(src), new URL(name, out));
console.log(`OCR files ready in public/ocr (${files.length})`);
